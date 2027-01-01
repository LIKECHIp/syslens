<#
.SYNOPSIS
  SysLens Local Server for Windows (Zero-dependency PowerShell 5.1 + C# TcpListener)
  Provides real-time OS telemetry, fast C# treemap disk scanner, process controls,
  memory/virtual RAM inspection, safe registry optimization with backup/revert,
  gaming readiness tweaks, force uninstaller, software installer, and clean shutdown.
#>
param(
  [int]$Port = 47890,
  [switch]$NoBrowser,
  [switch]$BindAnyPort
)

$ErrorActionPreference = 'Stop'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PublicDir = Join-Path $ScriptDir 'public'
$BackupDir = Join-Path $ScriptDir 'backups'
$SnapshotDir = Join-Path $ScriptDir 'snapshots'
if (-not (Test-Path $BackupDir)) { New-Item -ItemType Directory -Path $BackupDir -Force | Out-Null }
if (-not (Test-Path $SnapshotDir)) { New-Item -ItemType Directory -Path $SnapshotDir -Force | Out-Null }

# Per-session CSRF token injected into index.html
$SessionToken = [guid]::NewGuid().ToString('N')

# Compile fast native helpers (Win32 telemetry + rapid disk scanner + HTTP framing)
$NativeCode = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;

namespace SysLensNative {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Auto)]
    public class MEMORYSTATUSEX {
        public uint dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
        public uint dwMemoryLoad;
        public ulong ullTotalPhys;
        public ulong ullAvailPhys;
        public ulong ullTotalPageFile;
        public ulong ullAvailPageFile;
        public ulong ullTotalVirtual;
        public ulong ullAvailVirtual;
        public ulong ullAvailExtendedVirtual;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct PERFORMANCE_INFORMATION {
        public uint cb;
        public IntPtr CommitTotal;
        public IntPtr CommitLimit;
        public IntPtr CommitPeak;
        public IntPtr PhysicalTotal;
        public IntPtr PhysicalAvailable;
        public IntPtr SystemCache;
        public IntPtr KernelTotal;
        public IntPtr KernelPaged;
        public IntPtr KernelNonpaged;
        public IntPtr PageSize;
        public uint HandleCount;
        public uint ProcessCount;
        public uint ThreadCount;
    }

    public static class Win32 {
        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        public static extern bool GlobalMemoryStatusEx([In, Out] MEMORYSTATUSEX lpBuffer);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool GetSystemTimes(out long idleTime, out long kernelTime, out long userTime);

        [DllImport("psapi.dll", SetLastError = true)]
        public static extern bool GetPerformanceInfo(out PERFORMANCE_INFORMATION p, uint cb);

        [DllImport("kernel32.dll")]
        public static extern ulong GetTickCount64();

        [DllImport("ntdll.dll", SetLastError = true)]
        public static extern int NtSuspendProcess(IntPtr processHandle);

        [DllImport("ntdll.dll", SetLastError = true)]
        public static extern int NtResumeProcess(IntPtr processHandle);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, int dwProcessId);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CloseHandle(IntPtr hObject);

        private static long _lastIdle = 0;
        private static long _lastKernel = 0;
        private static long _lastUser = 0;

        public static double GetCpuUsagePercent() {
            long idle, kernel, user;
            if (!GetSystemTimes(out idle, out kernel, out user)) return 0;
            if (_lastKernel == 0 && _lastUser == 0) {
                _lastIdle = idle; _lastKernel = kernel; _lastUser = user;
                System.Threading.Thread.Sleep(150);
                if (!GetSystemTimes(out idle, out kernel, out user)) return 0;
            }
            long idleDiff = idle - _lastIdle;
            long kernelDiff = kernel - _lastKernel;
            long userDiff = user - _lastUser;
            _lastIdle = idle; _lastKernel = kernel; _lastUser = user;
            long total = kernelDiff + userDiff;
            if (total <= 0) return 0;
            double busy = (double)(total - idleDiff) / (double)total * 100.0;
            if (busy < 0) busy = 0;
            if (busy > 100) busy = 100;
            return Math.Round(busy, 1);
        }

        public static MEMORYSTATUSEX ReadMemory() {
            var m = new MEMORYSTATUSEX();
            GlobalMemoryStatusEx(m);
            return m;
        }

        public static PERFORMANCE_INFORMATION ReadPerf() {
            var pi = new PERFORMANCE_INFORMATION();
            GetPerformanceInfo(out pi, (uint)Marshal.SizeOf(typeof(PERFORMANCE_INFORMATION)));
            return pi;
        }

        public static bool SetProcessSuspended(int pid, bool suspend) {
            const uint PROCESS_SUSPEND_RESUME = 0x0800;
            IntPtr h = OpenProcess(PROCESS_SUSPEND_RESUME, false, pid);
            if (h == IntPtr.Zero) return false;
            try {
                int st = suspend ? NtSuspendProcess(h) : NtResumeProcess(h);
                return st == 0;
            } finally {
                CloseHandle(h);
            }
        }
    }

    public class ScanNode {
        public string name;
        public string path;
        public long size;
        public bool isDir;
        public int fileCount;
        public string ext;
        public string category;
        public long mtime;
        public List<ScanNode> children;
    }

    public static class DiskScanner {
        private static readonly HashSet<string> VideoExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".mp4",".mkv",".avi",".mov",".wmv",".flv",".webm",".m4v",".mpg",".mpeg",".ts" };
        private static readonly HashSet<string> AudioExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".mp3",".wav",".flac",".aac",".ogg",".m4a",".wma",".opus" };
        private static readonly HashSet<string> ImageExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".jpg",".jpeg",".png",".gif",".webp",".bmp",".svg",".heic",".raw",".cr2",".nef",".psd",".tiff",".ico" };
        private static readonly HashSet<string> ArchiveExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".zip",".rar",".7z",".tar",".gz",".bz2",".xz",".iso",".img",".dmg",".cab",".msi",".esd",".wim",".vhd",".vhdx" };
        private static readonly HashSet<string> AppExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".exe",".dll",".so",".dylib",".app",".pak",".bin",".dat",".bundle",".jar",".apk",".msix" };
        private static readonly HashSet<string> SystemExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".sys",".drv",".cat",".inf",".mui",".etl",".evtx",".log",".tmp",".dmp",".bak",".pf",".regtrans-ms" };
        private static readonly HashSet<string> CodeExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".js",".ts",".jsx",".tsx",".py",".cs",".cpp",".c",".h",".java",".go",".rs",".html",".css",".json",".xml",".yml",".yaml",".sql",".md",".ps1",".sh",".bat",".map" };
        private static readonly HashSet<string> DocExt = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".pdf",".doc",".docx",".xls",".xlsx",".ppt",".pptx",".txt",".csv",".rtf",".odt",".epub" };

        public static string Categorize(string ext) {
            if (string.IsNullOrEmpty(ext)) return "other";
            if (VideoExt.Contains(ext)) return "video";
            if (ArchiveExt.Contains(ext)) return "archive";
            if (AppExt.Contains(ext)) return "app";
            if (SystemExt.Contains(ext)) return "system";
            if (ImageExt.Contains(ext)) return "image";
            if (AudioExt.Contains(ext)) return "audio";
            if (CodeExt.Contains(ext)) return "code";
            if (DocExt.Contains(ext)) return "doc";
            return "other";
        }

        private static long ToUnixMs(DateTime dt) {
            var epoch = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
            return (long)(dt.ToUniversalTime() - epoch).TotalMilliseconds;
        }

        public static string ScanToJson(string rootPath, int maxDepth, int maxChildren, int maxFiles) {
            if (string.IsNullOrWhiteSpace(rootPath) || !Directory.Exists(rootPath)) {
                return "{\"error\":\"Directory not found\"}";
            }
            var sw = System.Diagnostics.Stopwatch.StartNew();
            var topFiles = new List<ScanNode>();
            var catBytes = new Dictionary<string, long>(StringComparer.OrdinalIgnoreCase);
            var catCounts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            int totalFiles = 0;
            int totalDirs = 0;
            int skipped = 0;
            bool truncated = false;

            Func<string, int, ScanNode> walk = null;
            walk = (dirPath, depth) => {
                DirectoryInfo info = null;
                string safeName = dirPath;
                string safeFull = dirPath;
                try {
                    info = new DirectoryInfo(dirPath);
                    safeName = string.IsNullOrEmpty(info.Name) ? dirPath : info.Name;
                    safeFull = info.FullName;
                } catch {
                    skipped++;
                    return new ScanNode { name = dirPath, path = dirPath, isDir = true, size = 0, fileCount = 0 };
                }
                var node = new ScanNode {
                    name = safeName,
                    path = safeFull,
                    isDir = true,
                    size = 0,
                    fileCount = 0,
                    mtime = 0,
                    children = depth < maxDepth ? new List<ScanNode>() : null
                };
                try {
                    if ((info.Attributes & FileAttributes.ReparsePoint) != 0 && depth > 0) {
                        return node;
                    }
                    node.mtime = ToUnixMs(info.LastWriteTimeUtc);
                } catch { }

                totalDirs++;
                if (totalFiles >= maxFiles) { truncated = true; return node; }

                FileInfo[] files = null;
                try { files = info.GetFiles(); } catch { skipped++; }
                if (files != null) {
                    foreach (var f in files) {
                        if (totalFiles >= maxFiles) { truncated = true; break; }
                        long len = 0;
                        long mt = 0;
                        string fname = "";
                        string ffull = "";
                        string ext = "";
                        try {
                            fname = f.Name;
                            ffull = f.FullName;
                            len = f.Length;
                            mt = ToUnixMs(f.LastWriteTimeUtc);
                            ext = f.Extension ?? "";
                        } catch { skipped++; continue; }
                        string cat = Categorize(ext);
                        totalFiles++;
                        node.fileCount++;
                        node.size += len;

                        long prevB; catBytes.TryGetValue(cat, out prevB); catBytes[cat] = prevB + len;
                        int prevC; catCounts.TryGetValue(cat, out prevC); catCounts[cat] = prevC + 1;

                        var fn = new ScanNode {
                            name = fname,
                            path = ffull,
                            size = len,
                            isDir = false,
                            fileCount = 1,
                            ext = ext.ToLowerInvariant(),
                            category = cat,
                            mtime = mt
                        };

                        if (topFiles.Count < 60) {
                            topFiles.Add(fn);
                            topFiles.Sort((a, b) => b.size.CompareTo(a.size));
                        } else if (len > topFiles[topFiles.Count - 1].size) {
                            topFiles[topFiles.Count - 1] = fn;
                            topFiles.Sort((a, b) => b.size.CompareTo(a.size));
                        }

                        if (node.children != null && len > 0) {
                            node.children.Add(fn);
                        }
                    }
                }

                DirectoryInfo[] subDirs = null;
                try { subDirs = info.GetDirectories(); } catch { skipped++; }
                if (subDirs != null) {
                    foreach (var sd in subDirs) {
                        if (totalFiles >= maxFiles) { truncated = true; break; }
                        string sdFull = null;
                        try {
                            if ((sd.Attributes & FileAttributes.ReparsePoint) != 0) continue;
                            sdFull = sd.FullName;
                        } catch { skipped++; continue; }
                        if (string.IsNullOrEmpty(sdFull)) continue;
                        var child = walk(sdFull, depth + 1);
                        node.size += child.size;
                        node.fileCount += child.fileCount;
                        if (node.children != null && child.size > 0) {
                            node.children.Add(child);
                        }
                    }
                }

                if (node.children != null && node.children.Count > 0) {
                    node.children.Sort((a, b) => b.size.CompareTo(a.size));
                    if (node.children.Count > maxChildren) {
                        long otherSize = 0;
                        int otherFiles = 0;
                        for (int i = maxChildren; i < node.children.Count; i++) {
                            otherSize += node.children[i].size;
                            otherFiles += node.children[i].fileCount;
                        }
                        node.children.RemoveRange(maxChildren, node.children.Count - maxChildren);
                        if (otherSize > 0) {
                            node.children.Add(new ScanNode {
                                name = "Other smaller items (" + otherFiles + " files)",
                                path = dirPath,
                                size = otherSize,
                                isDir = false,
                                fileCount = otherFiles,
                                ext = "",
                                category = "other",
                                mtime = node.mtime
                            });
                        }
                    }
                }
                return node;
            };

            var root = walk(rootPath, 0);
            sw.Stop();

            long driveTotal = 0, driveFree = 0;
            try {
                var di = new DriveInfo(Path.GetPathRoot(rootPath));
                if (di.IsReady) { driveTotal = di.TotalSize; driveFree = di.AvailableFreeSpace; }
            } catch { }

            var sb = new StringBuilder(65536);
            sb.Append("{\"rootPath\":").Append(J(rootPath));
            sb.Append(",\"scanMs\":").Append(sw.ElapsedMilliseconds);
            sb.Append(",\"totalFiles\":").Append(totalFiles);
            sb.Append(",\"totalDirs\":").Append(totalDirs);
            sb.Append(",\"skipped\":").Append(skipped);
            sb.Append(",\"truncated\":").Append(truncated ? "true" : "false");
            sb.Append(",\"driveTotal\":").Append(driveTotal);
            sb.Append(",\"driveFree\":").Append(driveFree);
            sb.Append(",\"categories\":{");
            bool first = true;
            foreach (var kv in catBytes.OrderByDescending(k => k.Value)) {
                if (!first) sb.Append(',');
                first = false;
                sb.Append(J(kv.Key)).Append(":{\"bytes\":").Append(kv.Value).Append(",\"count\":").Append(catCounts[kv.Key]).Append('}');
            }
            sb.Append("},\"topFiles\":[");
            for (int i = 0; i < Math.Min(40, topFiles.Count); i++) {
                if (i > 0) sb.Append(',');
                AppendNode(sb, topFiles[i], false);
            }
            sb.Append("],\"tree\":");
            AppendNode(sb, root, true);
            sb.Append('}');
            return sb.ToString();
        }

        private static void AppendNode(StringBuilder sb, ScanNode n, bool includeChildren) {
            sb.Append("{\"name\":").Append(J(n.name));
            sb.Append(",\"path\":").Append(J(n.path));
            sb.Append(",\"size\":").Append(n.size);
            sb.Append(",\"isDir\":").Append(n.isDir ? "true" : "false");
            sb.Append(",\"fileCount\":").Append(n.fileCount);
            if (!n.isDir) {
                sb.Append(",\"ext\":").Append(J(n.ext ?? ""));
                sb.Append(",\"category\":").Append(J(n.category ?? "other"));
            }
            sb.Append(",\"mtime\":").Append(n.mtime);
            if (includeChildren && n.children != null && n.children.Count > 0) {
                sb.Append(",\"children\":[");
                for (int i = 0; i < n.children.Count; i++) {
                    if (i > 0) sb.Append(',');
                    AppendNode(sb, n.children[i], true);
                }
                sb.Append(']');
            }
            sb.Append('}');
        }

        public static string J(string s) {
            if (s == null) return "null";
            var sb = new StringBuilder(s.Length + 2);
            sb.Append('"');
            foreach (char c in s) {
                switch (c) {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 32) sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }
    }
}
'@

Add-Type -TypeDefinition $NativeCode -Language CSharp -ReferencedAssemblies System.Core
Add-Type -AssemblyName Microsoft.VisualBasic
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

# Network delta tracking
$script:PrevNetBytesRx = 0L
$script:PrevNetBytesTx = 0L
$script:PrevNetTime = [DateTime]::UtcNow

# Curated Windows Registry & Gaming Tweaks (real keys, safe descriptions, explicit scope & backup)
$script:TweakCatalog = @(
  @{
    id = 'game_mode'; category = 'Gaming'; safety = 'Safe'; scope = 'HKCU'
    title = 'Windows Game Mode'
    description = 'Prevents Windows Update driver installs and background notifications during fullscreen gaming.'
    path = 'HKCU:\Software\Microsoft\GameBar'; name = 'AutoGameModeEnabled'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'macOS Game Mode (automatic in fullscreen since Sonoma 14+)'
  },
  @{
    id = 'hags'; category = 'Gaming'; safety = 'Safe'; scope = 'HKLM'
    title = 'Hardware-Accelerated GPU Scheduling (HAGS)'
    description = 'Lets the GPU scheduler manage its own VRAM queue, lowering CPU overhead and enabling DLSS Frame Gen. Reboot required.'
    path = 'HKLM:\SYSTEM\CurrentControlSet\Control\GraphicsDrivers'; name = 'HwSchMode'; type = 'DWord'
    target = 2; default = 1; macEquiv = 'Metal GPU command buffers (always hardware-scheduled)'
  },
  @{
    id = 'game_dvr'; category = 'Gaming'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Background Game DVR Recording'
    description = 'Stops silent screen/replay buffering by Xbox Game Bar to reclaim GPU encoder headroom and RAM.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\GameDVR'; name = 'AppCaptureEnabled'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'No always-on screen replay daemon by default'
  },
  @{
    id = 'mouse_accel'; category = 'Gaming'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Mouse Acceleration (1:1 Raw Aim)'
    description = 'Sets Enhance Pointer Precision off so cursor distance matches physical mouse movement consistently.'
    path = 'HKCU:\Control Panel\Mouse'; name = 'MouseSpeed'; type = 'String'
    target = '0'; default = '1'; macEquiv = 'defaults write .GlobalPreferences com.apple.mouse.scaling -1'
  },
  @{
    id = 'net_throttle'; category = 'Network'; safety = 'Caution'; scope = 'HKLM'
    title = 'Disable Network Throttling Index'
    description = 'Removes Windows multimedia packet throttling (0xFFFFFFFF) for steadier latency during gaming/streaming.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile'; name = 'NetworkThrottlingIndex'; type = 'DWord'
    target = 4294967295; default = 10; macEquiv = 'BSD network stack uses adaptive fq_codel without throttling'
  },
  @{
    id = 'mmcss_resp'; category = 'Gaming'; safety = 'Caution'; scope = 'HKLM'
    title = 'Multimedia System Responsiveness = 10%'
    description = 'Reserves less CPU time (10% instead of 20%) for low-priority background tasks when media or games run.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile'; name = 'SystemResponsiveness'; type = 'DWord'
    target = 10; default = 20; macEquiv = 'QoS thread classes prioritize User-Interactive tasks natively'
  },
  @{
    id = 'menu_delay'; category = 'Performance'; safety = 'Safe'; scope = 'HKCU'
    title = 'Instant Menu Show Delay (10ms)'
    description = 'Reduces classic popup/context menu delay from 400ms down to 10ms for snappier desktop feel.'
    path = 'HKCU:\Control Panel\Desktop'; name = 'MenuShowDelay'; type = 'String'
    target = '10'; default = '400'; macEquiv = 'defaults write com.apple.dock autohide-delay -float 0'
  },
  @{
    id = 'transparency'; category = 'Performance'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Acrylic / Transparency Effects'
    description = 'Cuts DWM compositor GPU blur passes to save battery and VRAM on laptops or integrated GPUs.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Themes\Personalize'; name = 'EnableTransparency'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'System Settings > Accessibility > Display > Reduce transparency'
  },
  @{
    id = 'bing_search'; category = 'Privacy'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Start Menu Bing Web Search'
    description = 'Keeps Start Menu search strictly local and fast without sending keystrokes to Bing.'
    path = 'HKCU:\SOFTWARE\Policies\Microsoft\Windows\Explorer'; name = 'DisableSearchBoxSuggestions'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Spotlight > uncheck Siri Suggestions & Web'
  },
  @{
    id = 'advertising_id'; category = 'Privacy'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Windows Advertising ID'
    description = 'Prevents apps from reading a persistent cross-app advertising identifier.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\AdvertisingInfo'; name = 'Enabled'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Privacy & Security > Apple Advertising > Personalized Ads Off'
  },
  @{
    id = 'telemetry_level'; category = 'Privacy'; safety = 'Caution'; scope = 'HKLM'
    title = 'Limit Telemetry to Required (Security/Basic)'
    description = 'Sets AllowTelemetry to 1 (Required only) reducing DiagTrack background uploads.'
    path = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DataCollection'; name = 'AllowTelemetry'; type = 'DWord'
    target = 1; default = 3; macEquiv = 'Privacy & Security > Analytics & Improvements Off'
  },
  @{
    id = 'file_ext'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Always Show File Extensions'
    description = 'Displays full extensions (.exe, .pdf, .zip) in File Explorer so risky disguised files are obvious.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; name = 'HideFileExt'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'defaults write NSGlobalDomain AppleShowAllExtensions -bool true'
  },
  @{
    id = 'hidden_files'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Show Hidden Files & Folders'
    description = 'Makes AppData, caches, and hidden dotfiles visible during cleanup and debugging.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; name = 'Hidden'; type = 'DWord'
    target = 1; default = 2; macEquiv = 'defaults write com.apple.finder AppleShowAllFiles -bool true'
  },
  @{
    id = 'end_task_bar'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Enable "End Task" on Taskbar Right-Click'
    description = 'Windows 11 developer toggle adding instant End Task right onto taskbar app menus.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Advanced\TaskbarDeveloperSettings'; name = 'TaskbarEndTask'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Option + Right-Click Dock icon > Force Quit (built-in)'
  },
  @{
    id = 'fso_disable'; category = 'Gaming'; safety = 'Advanced'; scope = 'HKCU'
    title = 'Disable Fullscreen Optimizations Globally'
    description = 'Forces legacy exclusive fullscreen behavior on older DX9/DX11 titles that stutter under borderless.'
    path = 'HKCU:\System\GameConfigStore'; name = 'GameDVR_FSEBehaviorMode'; type = 'DWord'
    target = 2; default = 0; macEquiv = 'Automatic Metal direct display scanout'
  },
  @{
    id = 'gamedvr_global'; category = 'Gaming'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable GameDVR Core Flag'
    description = 'Turns off the GameDVR_Enabled flag to prevent Xbox overlay hooks from stalling frame pacing.'
    path = 'HKCU:\System\GameConfigStore'; name = 'GameDVR_Enabled'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'No Xbox capture hook'
  },
  @{
    id = 'win32_prio'; category = 'Gaming'; safety = 'Advanced'; scope = 'HKLM'
    title = 'Win32 Priority Separation (0x26 Esports)'
    description = 'Favors short, fixed foreground CPU quanta (decimal 38) for snappier game input and frame pacing.'
    path = 'HKLM:\SYSTEM\CurrentControlSet\Control\PriorityControl'; name = 'Win32PrioritySeparation'; type = 'DWord'
    target = 38; default = 2; macEquiv = 'macOS App Nap + User-Interactive QoS scheduler'
  },
  @{
    id = 'games_gpu_prio'; category = 'Gaming'; safety = 'Caution'; scope = 'HKLM'
    title = 'MMCSS Games Task: GPU Priority = 8'
    description = 'Raises the Windows Multimedia scheduler GPU priority for detected game threads to max (8).'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games'; name = 'GPU Priority'; type = 'DWord'
    target = 8; default = 8; macEquiv = 'Metal real-time command queue priority'
  },
  @{
    id = 'games_cpu_prio'; category = 'Gaming'; safety = 'Caution'; scope = 'HKLM'
    title = 'MMCSS Games Task: CPU Priority = 6'
    description = 'Sets game thread scheduling priority to High (6) inside MMCSS.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games'; name = 'Priority'; type = 'DWord'
    target = 6; default = 2; macEquiv = 'macOS Game Mode P-core affinity'
  },
  @{
    id = 'games_sched_cat'; category = 'Gaming'; safety = 'Caution'; scope = 'HKLM'
    title = 'MMCSS Games Task: Scheduling Category = High'
    description = 'Places game processes into the High Multimedia scheduling tier.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Multimedia\SystemProfile\Tasks\Games'; name = 'Scheduling Category'; type = 'String'
    target = 'High'; default = 'Medium'; macEquiv = 'Thread time-constraint policy'
  },
  @{
    id = 'disable_mpo'; category = 'Gaming'; safety = 'Advanced'; scope = 'HKLM'
    title = 'Disable Multi-Plane Overlay (MPO Fix)'
    description = 'Fixes alt-tab black screens, flicker, and driver micro-stutters on some dual-monitor GPU setups. Reboot required.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows\Dwm'; name = 'OverlayTestMode'; type = 'DWord'
    target = 5; default = 0; macEquiv = 'WindowServer hardware compositor'
  },
  @{
    id = 'sticky_keys'; category = 'Gaming'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Sticky Keys Shift Popup'
    description = 'Prevents rapid Shift taps during games from interrupting with the Sticky Keys dialog.'
    path = 'HKCU:\Control Panel\Accessibility\StickyKeys'; name = 'Flags'; type = 'String'
    target = '506'; default = '510'; macEquiv = 'Accessibility > Keyboard > Sticky Keys Off'
  },
  @{
    id = 'do_p2p'; category = 'Network'; safety = 'Safe'; scope = 'HKLM'
    title = 'Stop Delivery Optimization P2P Uploads'
    description = 'Prevents Windows from using your bandwidth to upload updates to other PCs.'
    path = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\DeliveryOptimization'; name = 'DODownloadMode'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'System Settings > General > Sharing > Content Caching Off'
  },
  @{
    id = 'disable_copilot'; category = 'Privacy'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Windows Copilot Policy'
    description = 'Hides background Copilot taskbar sidebar integration to reduce RAM/WebView2 usage.'
    path = 'HKCU:\Software\Policies\Microsoft\Windows\WindowsCopilot'; name = 'TurnOffWindowsCopilot'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Apple Intelligence / Siri toggle in System Settings'
  },
  @{
    id = 'disable_tips'; category = 'Privacy'; safety = 'Safe'; scope = 'HKCU'
    title = 'Disable Windows Tips & Lock-Screen Ads'
    description = 'Stops Windows suggestions and promotional popups from ContentDeliveryManager.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\ContentDeliveryManager'; name = 'SubscribedContent-338389Enabled'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'No OS promotional tips'
  },
  @{
    id = 'disable_widgets'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Hide Taskbar Widgets / News Feed'
    description = 'Removes MSN News/Weather Widgets feed and its idle WebView2 memory footprint.'
    path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; name = 'TaskbarDa'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Desktop Widgets toggle in System Settings'
  },
  @{
    id = 'long_paths'; category = 'Performance'; safety = 'Safe'; scope = 'HKLM'
    title = 'Enable Win32 Long Paths (>260 chars)'
    description = 'Essential for coders using Node.js, Rust, Python, or deep Git repositories on Windows.'
    path = 'HKLM:\SYSTEM\CurrentControlSet\Control\FileSystem'; name = 'LongPathsEnabled'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'APFS supports 1024-byte paths natively'
  },
  @{
    id = 'fast_startup'; category = 'Power & Storage'; safety = 'Caution'; scope = 'HKLM'
    title = 'Disable Fast Startup (Clean Kernel Boot)'
    description = 'Ensures full driver/kernel reset on shutdown instead of hibernating kernel state.'
    path = 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Power'; name = 'HiberbootEnabled'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Clean cold boot every shutdown'
  },
  @{
    id = 'verbose_status'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKLM'
    title = 'Enable Verbose Boot / Shutdown Status'
    description = 'Shows exact service/update steps during boot and shutdown instead of vague spinning dots.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System'; name = 'VerboseStatus'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Hold Cmd+V (Intel) or log stream'
  },
  # ---- Audited additions merged from ChrisTitusTech/winutil ----
  @{
    id = 'wu_activity_feed'; category = 'Privacy'; safety = 'Safe'; scope = 'HKLM'
    title = 'Disable Activity History Feed (WinUtil)'
    description = 'Stops Windows Timeline from collecting your app/file usage history locally.'
    path = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System'; name = 'EnableActivityFeed'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'System Settings > Privacy > Analytics Off'
  },
  @{
    id = 'wu_publish_activity'; category = 'Privacy'; safety = 'Safe'; scope = 'HKLM'
    title = 'Stop Publishing User Activities (WinUtil)'
    description = 'Prevents Windows from syncing activity telemetry to Microsoft cloud.'
    path = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System'; name = 'PublishUserActivities'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'No cloud timeline sync'
  },
  @{
    id = 'wu_location'; category = 'Privacy'; safety = 'Safe'; scope = 'HKLM'
    title = 'Disable OS Location Tracking (WinUtil)'
    description = 'Denies system-level location access across Windows apps and telemetry services.'
    path = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\location'; name = 'Value'; type = 'String'
    target = 'Deny'; default = 'Allow'; macEquiv = 'System Settings > Privacy & Security > Location Services'
  },
  @{
    id = 'wu_bg_apps'; category = 'Performance'; safety = 'Caution'; scope = 'HKCU'
    title = 'Disable Background UWP Apps (WinUtil)'
    description = 'Stops Store/UWP apps from running silently in the background, saving RAM and CPU.'
    path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\BackgroundAccessApplications'; name = 'GlobalUserDisabled'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'System Settings > General > Login Items'
  },
  @{
    id = 'wu_bsod_detail'; category = 'Performance'; safety = 'Safe'; scope = 'HKLM'
    title = 'Detailed BSoD Stop-Code Parameters (WinUtil)'
    description = 'Shows real hex crash parameters on blue screens instead of hiding debug info.'
    path = 'HKLM:\SYSTEM\CurrentControlSet\Control\CrashControl'; name = 'DisplayParameters'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'macOS panic log reports automatically'
  },
  @{
    id = 'wu_numlock'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Enable Num Lock on Startup (WinUtil)'
    description = 'Turns Num Lock on automatically every time Windows boots/signs in.'
    path = 'HKCU:\Control Panel\Keyboard'; name = 'InitialKeyboardIndicators'; type = 'String'
    target = '2'; default = '0'; macEquiv = 'Mac numeric keypads stay always on'
  },
  @{
    id = 'wu_login_blur'; category = 'Performance'; safety = 'Safe'; scope = 'HKLM'
    title = 'Disable Logon Screen Acrylic Blur (WinUtil)'
    description = 'Removes lock/sign-in background blur for faster, crisp sign-in rendering.'
    path = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\System'; name = 'DisableAcrylicBackgroundOnLogon'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Reduce transparency toggle'
  },
  @{
    id = 'wu_settings_home'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Hide Settings "Home" Promo Page (WinUtil)'
    description = 'Hides the Windows 11 Settings Home upsell page (OneDrive/M365 banners).'
    path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Policies\Explorer'; name = 'SettingsPageVisibility'; type = 'String'
    target = 'hide:home'; default = 'show:home'; macEquiv = 'No promo Home page in System Settings'
  },
  @{
    id = 'wu_scrollbars'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Always Show Full Scrollbars (WinUtil)'
    description = 'Disables auto-hiding scrollbars in Windows apps for faster visual navigation.'
    path = 'HKCU:\Control Panel\Accessibility'; name = 'DynamicScrollbars'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Appearance > Show scroll bars: Always'
  },
  @{
    id = 'wu_taskbar_left'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Align Taskbar Icons Left (WinUtil)'
    description = 'Moves Windows 11 taskbar icons to the classic bottom-left position.'
    path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; name = 'TaskbarAl'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Dock position: Left/Bottom/Right'
  },
  @{
    id = 'wu_taskbar_search'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Hide Taskbar Search Bar (WinUtil)'
    description = 'Reclaims horizontal taskbar space — press Win key anytime to search.'
    path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Search'; name = 'SearchboxTaskbarMode'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Spotlight Cmd+Space'
  },
  @{
    id = 'wu_task_view'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Hide Task View Button (WinUtil)'
    description = 'Hides the duplicate Task View icon — Win+Tab still opens it instantly.'
    path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; name = 'ShowTaskViewButton'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'Mission Control Ctrl+Up'
  },
  @{
    id = 'wu_battery_pct'; category = 'UI & Explorer'; safety = 'Safe'; scope = 'HKCU'
    title = 'Show Tray Battery Percentage (WinUtil)'
    description = 'Displays exact battery percentage right inside the Windows system tray.'
    path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'; name = 'IsBatteryPercentageEnabled'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Control Center > Battery > Show Percentage'
  },
  @{
    id = 'wu_no_lockscreen'; category = 'Performance'; safety = 'Caution'; scope = 'HKLM'
    title = 'Skip Lock Screen Before Login (WinUtil)'
    description = 'Goes straight to the password/PIN box without swiping away the lock screen.'
    path = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\Personalization'; name = 'NoLockScreen'; type = 'DWord'
    target = 1; default = 0; macEquiv = 'Direct password box on wake'
  },
  @{
    id = 'wu_disable_hiber'; category = 'Power & Storage'; safety = 'Advanced'; scope = 'HKLM'
    title = 'Disable Hibernation / hiberfil.sys (WinUtil)'
    description = 'Frees gigabytes of SSD space (note: disables Hibernate & Fast Startup on laptops).'
    path = 'HKLM:\System\CurrentControlSet\Control\Session Manager\Power'; name = 'HibernateEnabled'; type = 'DWord'
    target = 0; default = 1; macEquiv = 'pmset -a hibernatemode 0'
  },
  @{
    id = 'wu_prefer_ipv4'; category = 'Network'; safety = 'Caution'; scope = 'HKLM'
    title = 'Prefer IPv4 Over Broken IPv6 (WinUtil)'
    description = 'Sets DisabledComponents=32 so DNS/game lobbies prefer IPv4 when ISP IPv6 is slow.'
    path = 'HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip6\Parameters'; name = 'DisabledComponents'; type = 'DWord'
    target = 32; default = 0; macEquiv = 'Network > TCP/IP > Configure IPv6'
  }
)

function Test-IsAdmin {
  $id = [Security.Principal.WindowsIdentity]::GetCurrent()
  return ([Security.Principal.WindowsPrincipal]$id).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
}

function ConvertTo-JsonSafe {
  param($Obj, [int]$Depth = 8)
  return ($Obj | ConvertTo-Json -Depth $Depth -Compress)
}

function ConvertTo-JsonArrayField {
  param([string]$Key, $Items, [int]$Depth = 6)
  $arr = @($Items)
  if ($arr.Count -eq 0) { return "{`"$Key`":[]}" }
  $parts = @()
  foreach ($x in $arr) {
    $parts += ($x | ConvertTo-Json -Depth $Depth -Compress)
  }
  return "{`"$Key`":[" + ($parts -join ',') + "]}"
}

function Get-RegistryRawValue {
  param([string]$RegPath, [string]$ValueName)
  try {
    $props = Get-ItemProperty -Path $RegPath -Name $ValueName -ErrorAction Stop
    return $props.$ValueName
  } catch {
    return $null
  }
}

function Get-OsInfo {
  $cv = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -ErrorAction SilentlyContinue
  $cpuName = (Get-ItemProperty 'HKLM:\HARDWARE\DESCRIPTION\System\CentralProcessor\0' -ErrorAction SilentlyContinue).ProcessorNameString
  if ($cpuName) { $cpuName = $cpuName.Trim() } else { $cpuName = 'Unknown Processor' }
  $mhz = (Get-ItemProperty 'HKLM:\HARDWARE\DESCRIPTION\System\CentralProcessor\0' -ErrorAction SilentlyContinue).'~MHz'

  $build = 0
  if ($cv.CurrentBuildNumber) { [int]::TryParse($cv.CurrentBuildNumber, [ref]$build) | Out-Null }
  $displayName = if ($build -ge 22000) { 'Windows 11' } elseif ($cv.ProductName) { $cv.ProductName } else { 'Windows' }
  if ($cv.EditionID) { $displayName = "$displayName $($cv.EditionID)" }
  if ($cv.DisplayVersion) { $displayName = "$displayName ($($cv.DisplayVersion))" }

  $arch = if ($env:PROCESSOR_ARCHITECTURE) { $env:PROCESSOR_ARCHITECTURE } else { '64-bit' }
  $gpus = @()
  Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' -ErrorAction SilentlyContinue |
    Where-Object { $_.PSChildName -match '^\d{4}$' } | ForEach-Object {
      $p = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
      if ($p.DriverDesc) {
        $vramBytes = 0L
        if ($null -ne $p.'HardwareInformation.qwMemorySize') {
          $vramBytes = [long]$p.'HardwareInformation.qwMemorySize'
        } elseif ($null -ne $p.'HardwareInformation.MemorySize') {
          $raw = $p.'HardwareInformation.MemorySize'
          if ($raw -is [byte[]] -and $raw.Length -ge 4) {
            $vramBytes = [BitConverter]::ToUInt32($raw, 0)
          } elseif ($raw -is [int] -or $raw -is [long] -or $raw -is [uint32]) {
            $vramBytes = [long]$raw
          }
        }
        $gpus += @{
          name = [string]$p.DriverDesc
          driver = [string]$p.DriverVersion
          vramBytes = $vramBytes
          dedicatedMB = [math]::Round($vramBytes / 1MB, 0)
        }
      }
    }

  $pagefiles = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\Memory Management' -ErrorAction SilentlyContinue).PagingFiles
  if ($null -eq $pagefiles) { $pagefiles = @() }
  elseif ($pagefiles -is [string]) { $pagefiles = @($pagefiles) }

  $hasWinget = [bool](Get-Command winget -ErrorAction SilentlyContinue)
  $uptimeSec = [math]::Floor([SysLensNative.Win32]::GetTickCount64() / 1000.0)

  $powerPlan = 'Unknown'
  try {
    if (Get-Command powercfg -ErrorAction SilentlyContinue) {
      $prevEap = $ErrorActionPreference
      try {
        $ErrorActionPreference = 'SilentlyContinue'
        $global:LASTEXITCODE = 0
        $ppRaw = & powercfg /getactivescheme 2>$null
        $ppExit = $LASTEXITCODE
      } finally {
        $ErrorActionPreference = $prevEap
      }
      if ($ppExit -eq 0 -and $null -ne $ppRaw) {
        $ppOut = ($ppRaw | Out-String).Trim()
        if ($ppOut -match '\((.+)\)\s*$') {
          $ppName = $Matches[1].Trim()
          if ($ppName) { $powerPlan = $ppName }
        }
      }
    }
  } catch {
    $powerPlan = 'Unknown'
  }

  $battery = @{
    present = $false
    percent = 0
    charging = $false
    lineStatus = 'Unknown'
  }
  try {
    Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
    $ps = [System.Windows.Forms.SystemInformation]::PowerStatus
    if ($null -ne $ps) {
      $status = $ps.BatteryChargeStatus
      $lineStatus = [string]$ps.PowerLineStatus
      if (-not $lineStatus) { $lineStatus = 'Unknown' }
      $noBattery = ($status -eq [System.Windows.Forms.BatteryChargeStatus]::Unknown) -or
        (($status -band [System.Windows.Forms.BatteryChargeStatus]::NoSystemBattery) -ne 0)
      if ($noBattery) {
        $battery = @{
          present = $false
          percent = 0
          charging = $false
          lineStatus = $lineStatus
        }
      } else {
        $rawPct = [double]$ps.BatteryLifePercent
        $pct = if ([double]::IsNaN($rawPct) -or [double]::IsInfinity($rawPct)) { 0 } else { [int][math]::Round($rawPct * 100.0) }
        if ($pct -lt 0) { $pct = 0 } elseif ($pct -gt 100) { $pct = 100 }
        $isCharging = [bool](($status -band [System.Windows.Forms.BatteryChargeStatus]::Charging) -ne 0)
        $battery = @{
          present = $true
          percent = $pct
          charging = $isCharging
          lineStatus = $lineStatus
        }
      }
    }
  } catch {
    $battery = @{
      present = $false
      percent = 0
      charging = $false
      lineStatus = 'Unknown'
    }
  }

  return @{
    platform = 'windows'
    osName = $displayName
    build = "$($cv.CurrentBuildNumber).$($cv.UBR)"
    arch = $arch
    hostname = $env:COMPUTERNAME
    user = $env:USERNAME
    isAdmin = (Test-IsAdmin)
    cpuName = $cpuName
    cpuCores = [Environment]::ProcessorCount
    cpuBaseMhz = if ($mhz) { [int]$mhz } else { 0 }
    gpus = $gpus
    pagefiles = @($pagefiles)
    hasWinget = $hasWinget
    hasBrew = $false
    uptimeSec = $uptimeSec
    psVersion = $PSVersionTable.PSVersion.ToString()
    powerPlan = $powerPlan
    battery = $battery
  }
}

function Get-TelemetrySnapshot {
  $cpuPct = [SysLensNative.Win32]::GetCpuUsagePercent()
  $mem = [SysLensNative.Win32]::ReadMemory()
  $perf = [SysLensNative.Win32]::ReadPerf()
  $pageSize = [long]$perf.PageSize
  if ($pageSize -le 0) { $pageSize = 4096L }

  $totalPhys = [long]$mem.ullTotalPhys
  $availPhys = [long]$mem.ullAvailPhys
  $usedPhys = [math]::Max(0L, $totalPhys - $availPhys)
  $commitLimit = [long]$mem.ullTotalPageFile
  $commitAvail = [long]$mem.ullAvailPageFile
  $commitUsed = [math]::Max(0L, $commitLimit - $commitAvail)
  $virtualPagefileMax = [math]::Max(0L, $commitLimit - $totalPhys)
  $commitPeak = [long]$perf.CommitPeak.ToInt64() * $pageSize
  $sysCache = [long]$perf.SystemCache.ToInt64() * $pageSize
  $kernelPaged = [long]$perf.KernelPaged.ToInt64() * $pageSize
  $kernelNonpaged = [long]$perf.KernelNonpaged.ToInt64() * $pageSize

  # Drives
  $drives = @()
  [System.IO.DriveInfo]::GetDrives() | ForEach-Object {
    try {
      if ($_.IsReady) {
        $total = [long]$_.TotalSize
        $free = [long]$_.AvailableFreeSpace
        $drives += @{
          id = $_.Name
          label = if ($_.VolumeLabel) { $_.VolumeLabel } else { "Local Disk ($($_.Name.TrimEnd('\')))" }
          fs = $_.DriveFormat
          type = $_.DriveType.ToString()
          totalBytes = $total
          freeBytes = $free
          usedBytes = [math]::Max(0L, $total - $free)
          usedPct = if ($total -gt 0) { [math]::Round((($total - $free) / $total) * 100.0, 1) } else { 0 }
        }
      }
    } catch {}
  }

  # Network throughput delta
  $rxNow = 0L; $txNow = 0L; $linkMbps = 0; $ifaceName = 'Offline'; $ifaceType = 'None'
  try {
    $nics = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
      Where-Object { $_.OperationalStatus -eq 'Up' -and $_.NetworkInterfaceType -ne 'Loopback' }
    foreach ($n in $nics) {
      $st = $n.GetIPv4Statistics()
      $rxNow += $st.BytesReceived
      $txNow += $st.BytesSent
      if ($linkMbps -eq 0 -and $n.Speed -gt 0) {
        $linkMbps = [math]::Round($n.Speed / 1e6, 0)
        $ifaceName = $n.Name
        $ifaceType = $n.NetworkInterfaceType.ToString()
      }
    }
  } catch {}
  $now = [DateTime]::UtcNow
  $dtSec = ($now - $script:PrevNetTime).TotalSeconds
  $rxBps = 0L; $txBps = 0L
  if ($script:PrevNetBytesRx -gt 0 -and $dtSec -gt 0.2) {
    $rxBps = [math]::Max(0L, [long](($rxNow - $script:PrevNetBytesRx) / $dtSec))
    $txBps = [math]::Max(0L, [long](($txNow - $script:PrevNetBytesTx) / $dtSec))
  }
  $script:PrevNetBytesRx = $rxNow
  $script:PrevNetBytesTx = $txNow
  $script:PrevNetTime = $now

  # Top 6 memory consumers for quick "what's pulling your RAM" insight
  $topPullers = @(Get-Process -ErrorAction SilentlyContinue | Sort-Object WorkingSet64 -Descending | Select-Object -First 8 | ForEach-Object {
    @{
      pid = $_.Id
      name = $_.ProcessName
      wsBytes = [long]$_.WorkingSet64
      privateBytes = [long]$_.PrivateMemorySize64
      cpuSec = if ($null -ne $_.CPU) { [math]::Round($_.CPU, 1) } else { 0 }
      handles = $_.HandleCount
      threads = $_.Threads.Count
    }
  })

  # Try optional GPU utilization counter (fast non-blocking check omitted if unsupported)
  $gpuLoadPct = $null
  $sharedVramEst = [math]::Round($totalPhys * 0.5)

  return @{
    timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
    uptimeSec = [math]::Floor([SysLensNative.Win32]::GetTickCount64() / 1000.0)
    cpu = @{
      usagePct = $cpuPct
      cores = [Environment]::ProcessorCount
    }
    memory = @{
      loadPct = [int]$mem.dwMemoryLoad
      totalBytes = $totalPhys
      usedBytes = $usedPhys
      availBytes = $availPhys
      commitTotalBytes = $commitUsed
      commitLimitBytes = $commitLimit
      commitPeakBytes = $commitPeak
      virtualPagefileBytes = $virtualPagefileMax
      systemCacheBytes = $sysCache
      kernelPagedBytes = $kernelPaged
      kernelNonpagedBytes = $kernelNonpaged
    }
    gpu = @{
      usagePct = $gpuLoadPct
      sharedAvailBytes = $sharedVramEst
    }
    counts = @{
      processes = [int]$perf.ProcessCount
      threads = [int]$perf.ThreadCount
      handles = [int]$perf.HandleCount
    }
    drives = $drives
    network = @{
      iface = $ifaceName
      type = $ifaceType
      linkMbps = $linkMbps
      rxBps = $rxBps
      txBps = $txBps
      rxTotalBytes = $rxNow
      txTotalBytes = $txNow
    }
    topPullers = $topPullers
  }
}

function Get-ProcessList {
  $totalMem = [long]([SysLensNative.Win32]::ReadMemory().ullTotalPhys)
  $list = @()
  Get-Process -ErrorAction SilentlyContinue | ForEach-Object {
    $path = ''
    $start = ''
    $prio = 'Normal'
    $desc = ''
    try { $path = [string]$_.Path } catch {}
    try { $prio = [string]$_.PriorityClass } catch {}
    try { if ($_.StartTime) { $start = $_.StartTime.ToString('HH:mm:ss') } } catch {}
    try { if ($_.MainModule.FileVersionInfo.FileDescription) { $desc = [string]$_.MainModule.FileVersionInfo.FileDescription } } catch {}
    $ws = [long]$_.WorkingSet64
    $priv = [long]$_.PrivateMemorySize64
    $virt = [long]$_.VirtualMemorySize64
    $memPct = if ($totalMem -gt 0) { [math]::Round(($ws / $totalMem) * 100.0, 2) } else { 0 }
    $list += @{
      pid = $_.Id
      name = $_.ProcessName
      title = [string]$_.MainWindowTitle
      desc = $desc
      path = $path
      wsBytes = $ws
      privateBytes = $priv
      virtualBytes = $virt
      memPct = $memPct
      cpuSec = if ($null -ne $_.CPU) { [math]::Round($_.CPU, 2) } else { 0 }
      handles = $_.HandleCount
      threads = $_.Threads.Count
      priority = $prio
      responding = [bool]$_.Responding
      startTime = $start
      isSystem = ($_.Id -le 4 -or $_.SessionId -eq 0 -or $_.ProcessName -in @('System','Idle','Registry','smss','csrss','wininit','services','lsass','winlogon','dwm','svchost','fontdrvhost','Memory Compression'))
    }
  }
  return @{ totalMemoryBytes = $totalMem; processes = @($list | Sort-Object wsBytes -Descending) }
}

function Get-StartupApps {
  $items = @()
  $keys = @(
    @{ path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run'; scope = 'User (HKCU)' },
    @{ path = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run'; scope = 'System (HKLM)' },
    @{ path = 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run'; scope = 'System 32-bit' }
  )
  foreach ($k in $keys) {
    if (Test-Path $k.path) {
      $props = Get-ItemProperty -Path $k.path -ErrorAction SilentlyContinue
      if ($props) {
        $props.PSObject.Properties | Where-Object { $_.Name -notmatch '^PS' } | ForEach-Object {
          $items += @{
            name = $_.Name
            command = [string]$_.Value
            location = $k.path
            scope = $k.scope
          }
        }
      }
    }
  }
  return $items
}

function Get-TweaksState {
  $out = @()
  foreach ($t in $script:TweakCatalog) {
    $cur = Get-RegistryRawValue -RegPath $t.path -ValueName $t.name
    $curStr = if ($null -eq $cur) { $null } else { [string]$cur }
    $applied = ($null -ne $cur) -and ($curStr -eq [string]$t.target)
    $out += @{
      id = $t.id
      category = $t.category
      safety = $t.safety
      scope = $t.scope
      title = $t.title
      description = $t.description
      path = $t.path
      name = $t.name
      type = $t.type
      currentValue = $curStr
      targetValue = [string]$t.target
      defaultValue = [string]$t.default
      applied = $applied
      macEquiv = $t.macEquiv
      needsAdmin = ($t.scope -eq 'HKLM' -and -not (Test-IsAdmin))
      requiresPermission = ($t.safety -ne 'Safe' -or $t.scope -eq 'HKLM')
    }
  }
  return $out
}

function Save-TweakBackup {
  param([string]$TweakId, [string]$RegPath, [string]$Name, $OldValue, [string]$Type)
  $file = Join-Path $BackupDir ("tweak-$TweakId-$(Get-Date -Format 'yyyyMMdd-HHmmss').json")
  $rec = @{
    id = $TweakId; path = $RegPath; name = $Name; type = $Type
    existed = ($null -ne $OldValue)
    oldValue = if ($null -eq $OldValue) { $null } else { [string]$OldValue }
    createdAt = (Get-Date).ToString('o')
  }
  ConvertTo-JsonSafe $rec | Set-Content -Path $file -Encoding UTF8
  return $file
}

function Set-TweakValue {
  param([string]$TweakId, [bool]$Revert = $false)
  $t = $script:TweakCatalog | Where-Object { $_.id -eq $TweakId } | Select-Object -First 1
  if (-not $t) { return @{ ok = $false; error = 'Unknown tweak id' } }
  if ($t.scope -eq 'HKLM' -and -not (Test-IsAdmin)) {
    return @{ ok = $false; error = 'Administrator privileges required for HKLM key. Use Copy Script or restart SysLens as Admin.' }
  }
  $oldVal = Get-RegistryRawValue -RegPath $t.path -ValueName $t.name
  $backupFile = Save-TweakBackup -TweakId $t.id -RegPath $t.path -Name $t.name -OldValue $oldVal -Type $t.type
  $desired = if ($Revert) { $t.default } else { $t.target }
  try {
    if (-not (Test-Path $t.path)) {
      New-Item -Path $t.path -Force | Out-Null
    }
    $valType = if ($t.type -eq 'DWord') { 'DWord' } else { 'String' }
    $castVal = if ($valType -eq 'DWord') { [uint32]$desired } else { [string]$desired }
    Set-ItemProperty -Path $t.path -Name $t.name -Value $castVal -Type $valType -Force
    return @{
      ok = $true
      id = $t.id
      newValue = [string]$desired
      backup = (Split-Path -Leaf $backupFile)
    }
  } catch {
    return @{ ok = $false; error = $_.Exception.Message }
  }
}

function Get-InstalledApps {
  $roots = @(
    @{ path = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'; scope = 'System (64-bit)' },
    @{ path = 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'; scope = 'System (32-bit)' },
    @{ path = 'HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*'; scope = 'Current User' }
  )
  $seen = @{}
  $apps = @()
  foreach ($r in $roots) {
    Get-ItemProperty $r.path -ErrorAction SilentlyContinue | Where-Object {
      $_.DisplayName -and $_.SystemComponent -ne 1 -and $_.ReleaseType -ne 'Security Update'
    } | ForEach-Object {
      $key = "$($_.DisplayName)|$($_.DisplayVersion)".ToLower()
      if ($seen.ContainsKey($key)) { return }
      $seen[$key] = $true
      $estBytes = 0L
      if ($_.EstimatedSize) { $estBytes = [long]$_.EstimatedSize * 1024L }
      $apps += @{
        id = [guid]::NewGuid().ToString('N').Substring(0, 10)
        name = [string]$_.DisplayName
        publisher = [string]$_.Publisher
        version = [string]$_.DisplayVersion
        installDate = [string]$_.InstallDate
        installLocation = [string]$_.InstallLocation
        uninstallString = [string]$_.UninstallString
        quietUninstall = [string]$_.QuietUninstallString
        sizeBytes = $estBytes
        regPath = [string]$_.PSPath
        scope = $r.scope
      }
    }
  }
  return @($apps | Sort-Object name)
}

function Find-AppLeftovers {
  param([string]$AppName, [string]$InstallLocation)
  $results = @()
  $cleanName = ($AppName -replace '\s*\(.*?\)|\s+\d+(\.\d+)*$', '').Trim()
  if ($cleanName.Length -lt 3) { return $results }
  $searchRoots = @(
    $env:APPDATA,
    $env:LOCALAPPDATA,
    (Join-Path $env:LOCALAPPDATA 'Programs'),
    $env:PROGRAMDATA
  ) | Where-Object { $_ -and (Test-Path $_) }
  $seenPaths = @{}
  foreach ($sr in $searchRoots) {
    Get-ChildItem -Path $sr -Directory -ErrorAction SilentlyContinue | Where-Object {
      $_.Name -like "*$cleanName*" -and $_.Name.Length -ge 3
    } | Select-Object -First 6 | ForEach-Object {
      if ($seenPaths.ContainsKey($_.FullName.ToLower())) { return }
      $seenPaths[$_.FullName.ToLower()] = $true
      $sz = 0L
      try {
        $measure = Get-ChildItem -Path $_.FullName -File -Recurse -ErrorAction SilentlyContinue | Select-Object -First 500 | Measure-Object -Property Length -Sum
        if ($measure.Sum) { $sz = [long]$measure.Sum }
      } catch {}
      $results += @{ path = $_.FullName; sizeBytes = $sz; kind = (Split-Path -Leaf $sr) }
    }
  }
  # Matching shortcuts on Desktop & Start Menu
  $scRoots = @(
    (Join-Path $env:USERPROFILE 'Desktop'),
    (Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs')
  ) | Where-Object { $_ -and (Test-Path $_) }
  foreach ($scr in $scRoots) {
    Get-ChildItem -Path $scr -Filter "*$cleanName*.lnk" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 4 | ForEach-Object {
      $results += @{ path = $_.FullName; sizeBytes = [long]$_.Length; kind = 'Shortcut' }
    }
  }
  if ($InstallLocation -and (Test-Path $InstallLocation) -and -not $seenPaths.ContainsKey($InstallLocation.ToLower())) {
    $sz = 0L
    try {
      $measure = Get-ChildItem -Path $InstallLocation -File -Recurse -ErrorAction SilentlyContinue | Select-Object -First 500 | Measure-Object -Property Length -Sum
      if ($measure.Sum) { $sz = [long]$measure.Sum }
    } catch {}
    $results += @{ path = $InstallLocation; sizeBytes = $sz; kind = 'Install Dir' }
  }
  return $results
}

function Get-JunkSummary {
  $targets = @(
    @{ id = 'user_temp'; name = 'User Temp Folder'; path = $env:TEMP; cat = 'System'; desc = 'App installers, extracted temp files, and scratch caches.' },
    @{ id = 'win_temp'; name = 'Windows Temp'; path = 'C:\Windows\Temp'; cat = 'System'; desc = 'System-wide temporary setup files.' },
    @{ id = 'shader_dx'; name = 'DirectX Shader Cache'; path = (Join-Path $env:LOCALAPPDATA 'D3DSCache'); cat = 'Gaming'; desc = 'Compiled DirectX shader cache (rebuilt automatically on launch).' },
    @{ id = 'crash_dumps'; name = 'Crash Dumps'; path = (Join-Path $env:LOCALAPPDATA 'CrashDumps'); cat = 'System'; desc = 'Post-mortem application crash memory dump files.' },
    @{ id = 'thumb_cache'; name = 'Explorer Thumbnail Cache'; path = (Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Explorer'); cat = 'UI'; desc = 'Preview thumbnail databases (auto-regenerated by File Explorer).' },
    @{ id = 'inet_cache'; name = 'WinINet / Legacy Cache'; path = (Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\INetCache'); cat = 'Browser'; desc = 'Legacy web cache files stored locally.' },
    @{ id = 'chrome_cache'; name = 'Google Chrome Cache'; path = (Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data\Default\Cache'); cat = 'Browser'; desc = 'Cached images/scripts for Chrome (keeps logins & bookmarks intact).' },
    @{ id = 'edge_cache'; name = 'Microsoft Edge Cache'; path = (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Cache'); cat = 'Browser'; desc = 'Cached images/scripts for Edge (keeps logins & bookmarks intact).' },
    @{ id = 'npm_cache'; name = 'npm Dev Cache'; path = (Join-Path $env:LOCALAPPDATA 'npm-cache'); cat = 'Dev'; desc = 'Downloaded Node.js package tarballs.' },
    @{ id = 'pip_cache'; name = 'pip Python Cache'; path = (Join-Path $env:LOCALAPPDATA 'pip\Cache'); cat = 'Dev'; desc = 'Cached Python wheel downloads.' },
    @{ id = 'nuget_cache'; name = 'NuGet Package Cache'; path = (Join-Path $env:USERPROFILE '.nuget\packages'); cat = 'Dev'; desc = 'Cached .NET packages (redownloaded on build if cleared).' },
    @{ id = 'delivery_opt'; name = 'Delivery Optimization'; path = 'C:\Windows\ServiceProfiles\NetworkService\AppData\Local\Microsoft\Windows\DeliveryOptimization\Cache'; cat = 'Windows'; desc = 'Windows Update P2P download cache (use Delete-DeliveryOptimizationCache or Storage Settings).' },
    @{ id = 'win_update'; name = 'Windows Update Cache'; path = 'C:\Windows\SoftwareDistribution\Download'; cat = 'Windows'; desc = 'Downloaded Windows update packages (manage via cleanmgr / Disk Cleanup).' }
  )
  $out = @()
  foreach ($t in $targets) {
    $bytes = 0L; $count = 0; $exists = $false
    if ($t.path -and (Test-Path $t.path)) {
      $exists = $true
      try {
        $files = if ($t.id -eq 'thumb_cache') {
          Get-ChildItem -Path $t.path -Filter 'thumbcache_*.db' -File -ErrorAction SilentlyContinue
        } else {
          Get-ChildItem -Path $t.path -File -Recurse -ErrorAction SilentlyContinue | Select-Object -First 2000
        }
        foreach ($f in $files) { $bytes += $f.Length; $count++ }
      } catch {}
    }
    $out += @{
      id = $t.id; name = $t.name; path = $t.path; desc = $t.desc; cat = $t.cat
      exists = $exists; sizeBytes = $bytes; fileCount = $count
    }
  }
  return $out
}

function Build-InstallBundle {
  param($Apps, [string]$Format)
  $safeApps = @()
  foreach ($a in @($Apps)) {
    $wg = [string]$a.winget
    $br = [string]$a.brew
    $nm = ([string]$a.name) -replace '["\r\n\\]', ''
    $url = ([string]$a.url) -replace '["\r\n\\]', ''
    if ($wg -and ($wg -notmatch '^[A-Za-z0-9._+-]+$')) { continue }
    $safeApps += @{ name = $nm; winget = $wg; brew = $br; url = $url }
  }
  if ($safeApps.Count -eq 0) { throw 'No valid software items selected' }

  $psLines = @('# SysLens One-Click Windows Software Bundle', 'Write-Host "=== SysLens Installer Bundle ===" -ForegroundColor Cyan')
  $batLines = @('@echo off', 'title SysLens Software Bundle Installer', 'color 0B', 'echo === SysLens One-Click Software Installer ===', 'echo.')
  $shLines = @('#!/bin/bash', '# SysLens One-Click macOS Software Bundle', 'echo "=== SysLens Homebrew Bundle ==="')

  foreach ($a in $safeApps) {
    if ($a.winget) {
      $psLines += "Write-Host `"Installing $($a.name)...`" -ForegroundColor Green"
      $psLines += "if (Get-Command winget -ErrorAction SilentlyContinue) { winget install --id $($a.winget) -e --accept-source-agreements --accept-package-agreements } else { Write-Host `"winget missing! Opening $($a.url)`" -ForegroundColor Yellow; if (`"$($a.url)`") { Start-Process `"$($a.url)`" } }"
      $batLines += "echo Installing $($a.name)..."
      $batLines += "where winget >nul 2>nul && winget install --id $($a.winget) -e --accept-source-agreements --accept-package-agreements || (if not `"$($a.url)`"==`"`" start `"`" `"$($a.url)`")"
    }
    if ($a.brew) {
      $shLines += "echo `"Installing $($a.name)...`""
      $shLines += "brew install $($a.brew)"
    }
  }
  $psLines += 'Write-Host "`nAll selected tasks finished!" -ForegroundColor Cyan; Read-Host "Press Enter to exit"'
  $batLines += 'echo.', 'echo All selected tasks finished!', 'pause'
  $shLines += 'echo "Done!"'

  if ($Format -eq 'exe') {
    $csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    if (-not (Test-Path $csc)) { throw 'Built-in C# compiler (csc.exe) not found — use ZIP bundle instead.' }
    $tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("syslens-bnd-" + [guid]::NewGuid().ToString('N').Substring(0,8))
    New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null
    try {
      $entries = @()
      foreach ($a in $safeApps) {
        if (-not $a.winget) { continue }
        $en = $a.name.Replace('"','\"')
        $ew = $a.winget
        $eu = $a.url.Replace('"','\"')
        $entries += "new AppEntry { Name = `"$en`", WingetId = `"$ew`", Url = `"$eu`" }"
      }
      $cs = @"
using System;
using System.Diagnostics;
class AppEntry { public string Name; public string WingetId; public string Url; }
class Program {
    static void Main() {
        Console.Title = "SysLens One-Click Software Installer";
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine("================================================");
        Console.WriteLine("  SYSLENS // ONE-CLICK SOFTWARE BUNDLE LAUNCHER");
        Console.WriteLine("================================================");
        Console.ResetColor();
        AppEntry[] apps = new AppEntry[] { $($entries -join ", ") };
        Console.WriteLine("\nSelected software (" + apps.Length + "):");
        for (int i = 0; i < apps.Length; i++) Console.WriteLine("  [" + (i+1) + "] " + apps[i].Name + "  (" + apps[i].WingetId + ")");
        Console.Write("\nProceed to download & install via winget? [Y/N]: ");
        string ans = (Console.ReadLine() ?? "").Trim().ToUpperInvariant();
        if (ans != "Y" && ans != "YES") { Console.WriteLine("Cancelled."); return; }
        bool hasWinget = false;
        try {
            var chk = Process.Start(new ProcessStartInfo("where", "winget") { RedirectStandardOutput = true, UseShellExecute = false, CreateNoWindow = true });
            chk.WaitForExit();
            hasWinget = chk.ExitCode == 0;
        } catch { }
        foreach (var app in apps) {
            Console.ForegroundColor = ConsoleColor.Green;
            Console.WriteLine("\n>> Installing " + app.Name + "...");
            Console.ResetColor();
            if (hasWinget) {
                var p = Process.Start(new ProcessStartInfo("winget", "install --id " + app.WingetId + " -e --accept-source-agreements --accept-package-agreements") { UseShellExecute = false });
                p.WaitForExit();
            } else if (!string.IsNullOrEmpty(app.Url)) {
                Console.ForegroundColor = ConsoleColor.Yellow;
                Console.WriteLine("winget not found — opening official download page: " + app.Url);
                Console.ResetColor();
                Process.Start(new ProcessStartInfo(app.Url) { UseShellExecute = true });
            } else {
                Console.WriteLine("winget not found for " + app.WingetId);
            }
        }
        Console.ForegroundColor = ConsoleColor.Cyan;
        Console.WriteLine("\nFinished! Press any key to close...");
        Console.ResetColor();
        Console.ReadKey();
    }
}
"@
      $csPath = Join-Path $tmpDir 'Bundle.cs'
      $exePath = Join-Path $tmpDir 'SysLens-Installer-Bundle.exe'
      [System.IO.File]::WriteAllText($csPath, $cs, [System.Text.Encoding]::UTF8)
      $compileOut = & $csc /nologo /target:exe /optimize+ "/out:$exePath" $csPath 2>&1
      if (-not (Test-Path $exePath)) { throw "Compile failed: $($compileOut -join ' ')" }
      return @{ bytes = [System.IO.File]::ReadAllBytes($exePath); mime = 'application/octet-stream'; filename = 'SysLens-Installer-Bundle.exe' }
    } finally {
      Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
  } else {
    $ms = New-Object System.IO.MemoryStream
    $zip = New-Object System.IO.Compression.ZipArchive($ms, [System.IO.Compression.ZipArchiveMode]::Create, $true)
    $addTxt = {
      param([string]$Name, [string]$Text)
      $entry = $zip.CreateEntry($Name)
      $sw = New-Object System.IO.StreamWriter($entry.Open(), [System.Text.Encoding]::UTF8)
      $sw.Write($Text)
      $sw.Dispose()
    }
    & $addTxt 'Install-All-Windows.bat' ($batLines -join "`r`n")
    & $addTxt 'Install-All-Windows.ps1' ($psLines -join "`r`n")
    & $addTxt 'install-all-macos.sh' ($shLines -join "`n")
    & $addTxt 'selected-apps.json' (ConvertTo-JsonSafe $safeApps)
    & $addTxt 'README.txt' "SysLens One-Click Bundle`r`n`r`nWindows: Double-click Install-All-Windows.bat`r`nmacOS: Run bash install-all-macos.sh`r`n`r`nAll packages are pulled directly from official Microsoft winget / Homebrew / vendor URLs."
    $zip.Dispose()
    return @{ bytes = $ms.ToArray(); mime = 'application/zip'; filename = 'SysLens-Software-Bundle.zip' }
  }
}

function Test-SafeDeletePath {
  param([string]$TargetPath)
  if ([string]::IsNullOrWhiteSpace($TargetPath)) { return $false }
  try {
    $full = [System.IO.Path]::GetFullPath($TargetPath).TrimEnd('\')
  } catch { return $false }
  # Block root drives & core OS directories
  if ($full -match '^[A-Za-z]:$') { return $false }
  $blocked = @(
    'C:\Windows', 'C:\Windows\System32', 'C:\Windows\SysWOW64', 'C:\Windows\WinSxS',
    'C:\Program Files', 'C:\Program Files (x86)', 'C:\Users', 'C:\ProgramData'
  )
  foreach ($b in $blocked) {
    if ($full.Equals($b, [System.StringComparison]::OrdinalIgnoreCase)) { return $false }
  }
  return (Test-Path -LiteralPath $full)
}

function Remove-SafePath {
  param([string]$TargetPath, [bool]$Permanent = $false)
  if (-not (Test-SafeDeletePath $TargetPath)) {
    return @{ ok = $false; error = "Protected or invalid path blocked for safety: $TargetPath" }
  }
  try {
    $isDir = Test-Path -LiteralPath $TargetPath -PathType Container
    if ($Permanent) {
      Remove-Item -LiteralPath $TargetPath -Recurse -Force -ErrorAction Stop
    } else {
      if ($isDir) {
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteDirectory($TargetPath, 'OnlyErrorDialogs', 'SendToRecycleBin')
      } else {
        [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile($TargetPath, 'OnlyErrorDialogs', 'SendToRecycleBin')
      }
    }
    return @{ ok = $true; path = $TargetPath; mode = if ($Permanent) { 'permanent' } else { 'recycle-bin' } }
  } catch {
    return @{ ok = $false; error = $_.Exception.Message }
  }
}

function Get-MimeType {
  param([string]$FilePath)
  $ext = [System.IO.Path]::GetExtension($FilePath).ToLowerInvariant()
  switch ($ext) {
    '.html' { 'text/html; charset=utf-8' }
    '.css'  { 'text/css; charset=utf-8' }
    '.js'   { 'application/javascript; charset=utf-8' }
    '.mjs'  { 'application/javascript; charset=utf-8' }
    '.json' { 'application/json; charset=utf-8' }
    '.svg'  { 'image/svg+xml' }
    '.png'  { 'image/png' }
    '.jpg'  { 'image/jpeg' }
    '.ico'  { 'image/x-icon' }
    '.woff2'{ 'font/woff2' }
    default { 'application/octet-stream' }
  }
}

function Send-HttpResponse {
  param($Stream, [int]$Status, [string]$Reason, [string]$ContentType, [byte[]]$Body, [string]$ExtraHeaders = '')
  $hdr = "HTTP/1.1 $Status $Reason`r`n" +
         "Content-Type: $ContentType`r`n" +
         "Content-Length: $($Body.Length)`r`n" +
         "Cache-Control: no-store`r`n" +
         "X-Content-Type-Options: nosniff`r`n" +
         "Connection: close`r`n" +
         $ExtraHeaders +
         "`r`n"
  $hdrBytes = [System.Text.Encoding]::ASCII.GetBytes($hdr)
  $Stream.Write($hdrBytes, 0, $hdrBytes.Length)
  if ($Body.Length -gt 0) { $Stream.Write($Body, 0, $Body.Length) }
  $Stream.Flush()
}

function Send-Json {
  param($Stream, [int]$Status, [string]$Json)
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($Json)
  $reason = switch ($Status) { 200 { 'OK' } 400 { 'Bad Request' } 403 { 'Forbidden' } 404 { 'Not Found' } 500 { 'Server Error' } default { 'OK' } }
  Send-HttpResponse -Stream $Stream -Status $Status -Reason $reason -ContentType 'application/json; charset=utf-8' -Body $bytes
}

function Read-HttpRequest {
  param($Stream)
  $buf = New-Object byte[] 65536
  $ms = New-Object System.IO.MemoryStream
  $headerEnd = -1
  $Stream.ReadTimeout = 5000
  while ($true) {
    $n = $Stream.Read($buf, 0, $buf.Length)
    if ($n -le 0) { break }
    $ms.Write($buf, 0, $n)
    $arr = $ms.ToArray()
    for ($i = [math]::Max(0, $arr.Length - $n - 4); $i -le $arr.Length - 4; $i++) {
      if ($arr[$i] -eq 13 -and $arr[$i+1] -eq 10 -and $arr[$i+2] -eq 13 -and $arr[$i+3] -eq 10) {
        $headerEnd = $i + 4
        break
      }
    }
    if ($headerEnd -ge 0 -or $ms.Length -gt 1048576) { break }
  }
  if ($headerEnd -lt 0) { return $null }
  $allBytes = $ms.ToArray()
  $headerText = [System.Text.Encoding]::ASCII.GetString($allBytes, 0, $headerEnd)
  $lines = $headerText -split "`r`n"
  $reqParts = $lines[0] -split ' '
  if ($reqParts.Length -lt 2) { return $null }
  $headers = @{}
  for ($i = 1; $i -lt $lines.Length; $i++) {
    $idx = $lines[$i].IndexOf(':')
    if ($idx -gt 0) {
      $headers[$lines[$i].Substring(0, $idx).Trim().ToLowerInvariant()] = $lines[$i].Substring($idx + 1).Trim()
    }
  }
  $contentLen = 0
  if ($headers.ContainsKey('content-length')) { [int]::TryParse($headers['content-length'], [ref]$contentLen) | Out-Null }
  if ($contentLen -gt 10485760) { return $null }
  $bodyHave = $allBytes.Length - $headerEnd
  if ($bodyHave -lt $contentLen) {
    $remain = $contentLen - $bodyHave
    while ($remain -gt 0) {
      $toRead = [math]::Min($buf.Length, $remain)
      $n = $Stream.Read($buf, 0, $toRead)
      if ($n -le 0) { break }
      $ms.Write($buf, 0, $n)
      $remain -= $n
    }
    $allBytes = $ms.ToArray()
  }
  $bodyStr = if ($contentLen -gt 0 -and ($allBytes.Length -ge ($headerEnd + $contentLen))) {
    [System.Text.Encoding]::UTF8.GetString($allBytes, $headerEnd, $contentLen)
  } else { '' }

  return @{
    method = $reqParts[0].ToUpperInvariant()
    rawUrl = $reqParts[1]
    headers = $headers
    body = $bodyStr
  }
}

function Parse-QueryString {
  param([string]$RawUrl)
  $path = $RawUrl
  $query = @{}
  $qIdx = $RawUrl.IndexOf('?')
  if ($qIdx -ge 0) {
    $path = $RawUrl.Substring(0, $qIdx)
    $qs = $RawUrl.Substring($qIdx + 1)
    foreach ($pair in ($qs -split '&')) {
      if (-not $pair) { continue }
      $kv = $pair -split '=', 2
      $k = [System.Uri]::UnescapeDataString(($kv[0] -replace '\+', ' '))
      $v = if ($kv.Length -gt 1) { [System.Uri]::UnescapeDataString(($kv[1] -replace '\+', ' ')) } else { '' }
      $query[$k] = $v
    }
  }
  return @{ path = $path; query = $query }
}

# Bind TcpListener strictly on Loopback (127.0.0.1)
$listener = $null
$boundPort = $Port
foreach ($tryPort in @($Port, ($Port+1), ($Port+2), ($Port+3), 0)) {
  try {
    $p = if ($BindAnyPort) { 0 } else { $tryPort }
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $p)
    $listener.Start()
    $boundPort = $listener.LocalEndpoint.Port
    break
  } catch {
    if ($listener) { try { $listener.Stop() } catch {} }
    $listener = $null
  }
}
if (-not $listener) {
  Write-Error "Could not bind local server socket on 127.0.0.1."
  exit 1
}

$AppUrl = "http://127.0.0.1:$boundPort/"
Write-Host ""
Write-Host "  SysLens Local Telemetry Server running at: $AppUrl" -ForegroundColor Cyan
Write-Host "  OS: Windows $(if (Test-IsAdmin) { '[ADMIN]' } else { '[STANDARD]' }) | Zero external dependencies" -ForegroundColor DarkGray
Write-Host "  Click 'Power Off' in the web app or press Ctrl+C here to stop." -ForegroundColor DarkGray
Write-Host ""

if (-not $NoBrowser) {
  Start-Process $AppUrl | Out-Null
}

$script:Running = $true

# Prime network stats
$null = Get-TelemetrySnapshot

try {
  while ($script:Running) {
    if (-not $listener.Pending()) {
      Start-Sleep -Milliseconds 35
      continue
    }
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $req = Read-HttpRequest -Stream $stream
      if (-not $req) { continue }

      # Basic Host validation against DNS rebinding
      $hostHdr = if ($req.headers.ContainsKey('host')) { $req.headers['host'] } else { '' }
      if ($hostHdr -and ($hostHdr -notmatch '^(127\.0\.0\.1|localhost)(:\d+)?$')) {
        Send-Json -Stream $stream -Status 403 -Json '{"error":"Invalid host header"}'
        continue
      }

      $parsed = Parse-QueryString $req.rawUrl
      $route = $parsed.path
      $q = $parsed.query
      $method = $req.method

      # CSRF check on all POST mutations
      if ($method -eq 'POST' -and $route.StartsWith('/api/')) {
        $tok = if ($req.headers.ContainsKey('x-syslens-token')) { $req.headers['x-syslens-token'] } else { '' }
        if ($tok -ne $SessionToken) {
          Send-Json -Stream $stream -Status 403 -Json '{"error":"Invalid or missing session token"}'
          continue
        }
      }

      $bodyObj = $null
      if ($method -eq 'POST' -and $req.body) {
        try { $bodyObj = $req.body | ConvertFrom-Json } catch {}
      }

      # API routes
      if ($route -eq '/api/info' -and $method -eq 'GET') {
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe (Get-OsInfo))
      }
      elseif ($route -eq '/api/telemetry' -and $method -eq 'GET') {
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe (Get-TelemetrySnapshot))
      }
      elseif ($route -eq '/api/processes' -and $method -eq 'GET') {
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe (Get-ProcessList))
      }
      elseif ($route -eq '/api/startup' -and $method -eq 'GET') {
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonArrayField 'items' (Get-StartupApps))
      }
      elseif ($route -eq '/api/scan' -and $method -eq 'GET') {
        $scanPath = if ($q['path']) { $q['path'] } else { 'C:\' }
        $depth = 4; if ($q['depth']) { [int]::TryParse($q['depth'], [ref]$depth) | Out-Null }
        $depth = [math]::Max(2, [math]::Min(6, $depth))
        $maxFiles = 40000; if ($q['maxFiles']) { [int]::TryParse($q['maxFiles'], [ref]$maxFiles) | Out-Null }
        $maxFiles = [math]::Max(2000, [math]::Min(120000, $maxFiles))
        $json = [SysLensNative.DiskScanner]::ScanToJson($scanPath, $depth, 36, $maxFiles)
        Send-Json -Stream $stream -Status 200 -Json $json
      }
      elseif ($route -eq '/api/delete' -and $method -eq 'POST') {
        $res = Remove-SafePath -TargetPath ([string]$bodyObj.path) -Permanent ([bool]$bodyObj.permanent)
        $code = if ($res.ok) { 200 } else { 400 }
        Send-Json -Stream $stream -Status $code -Json (ConvertTo-JsonSafe $res)
      }
      elseif ($route -eq '/api/reveal' -and $method -eq 'POST') {
        $p = [string]$bodyObj.path
        if ($p -and (Test-Path -LiteralPath $p)) {
          if (Test-Path -LiteralPath $p -PathType Container) { Start-Process explorer.exe -ArgumentList "`"$p`"" }
          else { Start-Process explorer.exe -ArgumentList "/select,`"$p`"" }
          Send-Json -Stream $stream -Status 200 -Json '{"ok":true}'
        } else {
          Send-Json -Stream $stream -Status 404 -Json '{"ok":false,"error":"Path not found"}'
        }
      }
      elseif ($route -eq '/api/process/kill' -and $method -eq 'POST') {
        $pidNum = [int]$bodyObj.pid
        if ($pidNum -le 4) {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Core system PID cannot be terminated"}'
        } else {
          try {
            Stop-Process -Id $pidNum -Force -ErrorAction Stop
            Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; pid = $pidNum })
          } catch {
            Send-Json -Stream $stream -Status 400 -Json (ConvertTo-JsonSafe @{ ok = $false; error = $_.Exception.Message })
          }
        }
      }
      elseif ($route -eq '/api/process/priority' -and $method -eq 'POST') {
        $pidNum = [int]$bodyObj.pid
        $prio = [string]$bodyObj.priority
        $allowed = @('Idle','BelowNormal','Normal','AboveNormal','High')
        if ($prio -notin $allowed) {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Invalid priority level"}'
        } else {
          try {
            $proc = Get-Process -Id $pidNum -ErrorAction Stop
            $proc.PriorityClass = $prio
            Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; pid = $pidNum; priority = $prio })
          } catch {
            Send-Json -Stream $stream -Status 400 -Json (ConvertTo-JsonSafe @{ ok = $false; error = $_.Exception.Message })
          }
        }
      }
      elseif ($route -eq '/api/process/suspend' -and $method -eq 'POST') {
        $pidNum = [int]$bodyObj.pid
        $suspend = [bool]$bodyObj.suspend
        $ok = [SysLensNative.Win32]::SetProcessSuspended($pidNum, $suspend)
        $code = if ($ok) { 200 } else { 400 }
        Send-Json -Stream $stream -Status $code -Json (ConvertTo-JsonSafe @{ ok = $ok; pid = $pidNum; suspended = $suspend; error = if ($ok) { $null } else { 'Access denied or process exited' } })
      }
      elseif ($route -eq '/api/tweaks' -and $method -eq 'GET') {
        $backups = @(Get-ChildItem -Path $BackupDir -Filter 'tweak-*.json' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 20 | ForEach-Object { $_.Name })
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ isAdmin = (Test-IsAdmin); tweaks = (Get-TweaksState); backups = $backups })
      }
      elseif ($route -eq '/api/tweaks/apply' -and $method -eq 'POST') {
        $res = Set-TweakValue -TweakId ([string]$bodyObj.id) -Revert ([bool]$bodyObj.revert)
        $code = if ($res.ok) { 200 } else { 400 }
        Send-Json -Stream $stream -Status $code -Json (ConvertTo-JsonSafe $res)
      }
      elseif ($route -eq '/api/network/flush' -and $method -eq 'POST') {
        try {
          $out = (ipconfig /flushdns 2>&1) -join ' '
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; output = $out })
        } catch {
          Send-Json -Stream $stream -Status 400 -Json (ConvertTo-JsonSafe @{ ok = $false; error = $_.Exception.Message })
        }
      }
      elseif ($route -eq '/api/dns/benchmark' -and $method -eq 'GET') {
        $servers = @(
          @{ id = 'Cloudflare'; name = 'Cloudflare Fast'; ip = '1.1.1.1'; sec = '1.0.0.1' },
          @{ id = 'Google'; name = 'Google Public DNS'; ip = '8.8.8.8'; sec = '8.8.4.4' },
          @{ id = 'Quad9'; name = 'Quad9 Security'; ip = '9.9.9.9'; sec = '149.112.112.112' },
          @{ id = 'Open_DNS'; name = 'OpenDNS'; ip = '208.67.222.222'; sec = '208.67.220.220' },
          @{ id = 'AdGuard_Ads_Trackers'; name = 'AdGuard AdBlock'; ip = '94.140.14.14'; sec = '94.140.15.15' }
        )
        $results = @()
        $ping = New-Object System.Net.NetworkInformation.Ping
        foreach ($s in $servers) {
          $ms = -1
          try {
            $rep = $ping.Send($s.ip, 800)
            if ($rep.Status -eq 'Success') { $ms = [int]$rep.RoundtripTime }
          } catch {}
          $results += @{ id = $s.id; name = $s.name; primary = $s.ip; secondary = $s.sec; latencyMs = $ms }
        }
        $ping.Dispose()
        $sorted = @($results | Sort-Object { if ($_.latencyMs -ge 0) { $_.latencyMs } else { 9999 } })
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonArrayField 'results' $sorted)
      }
      elseif ($route -eq '/api/dns/set' -and $method -eq 'POST') {
        $pIp = [string]$bodyObj.primary
        $sIp = [string]$bodyObj.secondary
        if ($pIp -notmatch '^\d{1,3}(\.\d{1,3}){3}$' -or $sIp -notmatch '^\d{1,3}(\.\d{1,3}){3}$') {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Invalid DNS IP address"}'
        } elseif (-not (Test-IsAdmin)) {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Administrator required to switch adapter DNS"}'
        } else {
          try {
            $nic = Get-NetAdapter -ErrorAction Stop | Where-Object { $_.Status -eq 'Up' } | Select-Object -First 1
            if (-not $nic) { throw 'No active network adapter found' }
            Set-DnsClientServerAddress -InterfaceIndex $nic.InterfaceIndex -ServerAddresses @($pIp, $sIp) -ErrorAction Stop
            $null = ipconfig /flushdns 2>&1
            Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; adapter = $nic.Name; dns = "$pIp, $sIp" })
          } catch {
            Send-Json -Stream $stream -Status 400 -Json (ConvertTo-JsonSafe @{ ok = $false; error = $_.Exception.Message })
          }
        }
      }
      elseif ($route -eq '/api/junk' -and $method -eq 'GET') {
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ items = (Get-JunkSummary) })
      }
      elseif ($route -eq '/api/tweaks/backups' -and $method -eq 'GET') {
        $baks = @(Get-ChildItem -Path $BackupDir -Filter 'tweak-*.json' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 30 | ForEach-Object {
          @{ file = $_.Name; time = $_.LastWriteTime.ToString('yyyy-MM-dd HH:mm:ss'); size = $_.Length }
        })
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonArrayField 'backups' $baks)
      }
      elseif ($route -eq '/api/tweaks/restore' -and $method -eq 'POST') {
        $fname = [System.IO.Path]::GetFileName([string]$bodyObj.file)
        $fullBak = Join-Path $BackupDir $fname
        if (-not $fname -or -not (Test-Path -LiteralPath $fullBak)) {
          Send-Json -Stream $stream -Status 404 -Json '{"ok":false,"error":"Backup file not found"}'
        } else {
          $rec = Get-Content -LiteralPath $fullBak -Raw | ConvertFrom-Json
          if (-not $rec.existed) {
            Remove-ItemProperty -Path $rec.path -Name $rec.name -ErrorAction SilentlyContinue
            Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; restored = 'removed'; id = $rec.id })
          } else {
            $vt = if ($rec.type -eq 'DWord') { 'DWord' } else { 'String' }
            $cv = if ($vt -eq 'DWord') { [uint32]$rec.oldValue } else { [string]$rec.oldValue }
            Set-ItemProperty -Path $rec.path -Name $rec.name -Value $cv -Type $vt -Force
            Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; restored = [string]$rec.oldValue; id = $rec.id })
          }
        }
      }
      elseif ($route -eq '/api/recycle/empty' -and $method -eq 'POST') {
        try {
          Clear-RecycleBin -Force -ErrorAction Stop
          Send-Json -Stream $stream -Status 200 -Json '{"ok":true,"message":"Recycle Bin emptied"}'
        } catch {
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; message = 'Recycle Bin already empty or restricted' })
        }
      }
      elseif ($route -eq '/api/install/bundle' -and $method -eq 'POST') {
        $fmt = if ([string]$bodyObj.format -eq 'exe') { 'exe' } else { 'zip' }
        $bnd = Build-InstallBundle -Apps $bodyObj.apps -Format $fmt
        Send-HttpResponse -Stream $stream -Status 200 -Reason 'OK' -ContentType $bnd.mime -Body $bnd.bytes -ExtraHeaders "Content-Disposition: attachment; filename=`"$($bnd.filename)`"`r`n"
      }
      elseif ($route -eq '/api/junk/clean' -and $method -eq 'POST') {
        $id = [string]$bodyObj.id
        $allowedMap = @{
          'user_temp'    = $env:TEMP
          'win_temp'     = 'C:\Windows\Temp'
          'shader_dx'    = (Join-Path $env:LOCALAPPDATA 'D3DSCache')
          'crash_dumps'  = (Join-Path $env:LOCALAPPDATA 'CrashDumps')
          'thumb_cache'  = (Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\Explorer')
          'inet_cache'   = (Join-Path $env:LOCALAPPDATA 'Microsoft\Windows\INetCache')
          'chrome_cache' = (Join-Path $env:LOCALAPPDATA 'Google\Chrome\User Data\Default\Cache')
          'edge_cache'   = (Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Cache')
          'npm_cache'    = (Join-Path $env:LOCALAPPDATA 'npm-cache')
          'pip_cache'    = (Join-Path $env:LOCALAPPDATA 'pip\Cache')
          'nuget_cache'  = (Join-Path $env:USERPROFILE '.nuget\packages')
        }
        if ($id -eq 'delivery_opt') {
          try {
            if (Get-Command Delete-DeliveryOptimizationCache -ErrorAction SilentlyContinue) {
              Delete-DeliveryOptimizationCache -Force -ErrorAction SilentlyContinue | Out-Null
            }
            Send-Json -Stream $stream -Status 200 -Json '{"ok":true,"id":"delivery_opt","removed":1,"freedBytes":0,"skippedInUse":0}'
          } catch {
            Send-Json -Stream $stream -Status 400 -Json (ConvertTo-JsonSafe @{ ok = $false; error = $_.Exception.Message })
          }
        } elseif (-not $allowedMap.ContainsKey($id)) {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Unknown or manual-only cleanup target"}'
        } else {
          $dir = $allowedMap[$id]
          $removed = 0; $freed = 0L; $skipped = 0
          if (Test-Path $dir) {
            $list = if ($id -eq 'thumb_cache') {
              Get-ChildItem -Path $dir -Filter 'thumbcache_*.db' -Force -ErrorAction SilentlyContinue
            } else {
              Get-ChildItem -Path $dir -Force -ErrorAction SilentlyContinue
            }
            $list | ForEach-Object {
              try {
                $sz = if ($_.PSIsContainer) { 0L } else { $_.Length }
                Remove-Item -LiteralPath $_.FullName -Recurse -Force -ErrorAction Stop
                $removed++; $freed += $sz
              } catch { $skipped++ }
            }
          }
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; id = $id; removed = $removed; freedBytes = $freed; skippedInUse = $skipped })
        }
      }
      elseif ($route -eq '/api/apps' -and $method -eq 'GET') {
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ apps = (Get-InstalledApps) })
      }
      elseif ($route -eq '/api/apps/leftovers' -and $method -eq 'GET') {
        $items = Find-AppLeftovers -AppName ([string]$q['name']) -InstallLocation ([string]$q['dir'])
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ items = @($items) })
      }
      elseif ($route -eq '/api/apps/uninstall' -and $method -eq 'POST') {
        $cmd = [string]$bodyObj.uninstallString
        $force = [bool]$bodyObj.force
        $regPath = [string]$bodyObj.regPath
        $leftovers = @($bodyObj.leftovers)
        $results = @()
        if ($cmd -and -not $force) {
          try {
            Start-Process cmd.exe -ArgumentList "/c $cmd" | Out-Null
            Send-Json -Stream $stream -Status 200 -Json '{"ok":true,"mode":"standard","message":"Uninstaller launched"}'
          } catch {
            Send-Json -Stream $stream -Status 400 -Json (ConvertTo-JsonSafe @{ ok = $false; error = $_.Exception.Message })
          }
        } else {
          if ($regPath -and (Test-Path $regPath)) {
            try {
              $bakFile = Join-Path $BackupDir ("uninstall-$(Get-Date -Format 'yyyyMMdd-HHmmss').json")
              Get-ItemProperty $regPath -ErrorAction SilentlyContinue | ConvertTo-Json -Depth 3 | Set-Content $bakFile -Encoding UTF8
              Remove-Item -Path $regPath -Recurse -Force -ErrorAction Stop
              $results += "Removed registry key (backed up to $(Split-Path -Leaf $bakFile))"
            } catch {
              $results += "Registry remove failed: $($_.Exception.Message)"
            }
          }
          foreach ($lp in $leftovers) {
            $del = Remove-SafePath -TargetPath ([string]$lp) -Permanent $false
            $results += if ($del.ok) { "Recycled: $lp" } else { "Skipped: $lp ($($del.error))" }
          }
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; mode = 'force'; log = $results })
        }
      }
      elseif ($route -eq '/api/install' -and $method -eq 'POST') {
        $ids = @($bodyObj.ids) | Where-Object { $_ -match '^[A-Za-z0-9._+-]+$' }
        if ($ids.Count -eq 0) {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"No valid package IDs"}'
        } elseif (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
          $cmds = ($ids | ForEach-Object { "winget install --id $_ -e --accept-source-agreements --accept-package-agreements" }) -join "`n"
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $false; wingetMissing = $true; script = $cmds; error = 'winget is not available in PATH on this machine. Copy or download the install script.' })
        } else {
          $scriptLines = ($ids | ForEach-Object { "winget install --id $_ -e --accept-source-agreements --accept-package-agreements" }) -join '; '
          Start-Process powershell.exe -ArgumentList "-NoExit -Command `"$scriptLines`"" | Out-Null
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; count = $ids.Count; message = 'Launched winget installer window' })
        }
      }
      elseif ($route -eq '/api/power' -and $method -eq 'GET') {
        $plans = @()
        $activeName = ''
        $rawList = & powercfg /list 2>$null
        foreach ($ln in $rawList) {
          if ($ln -match 'GUID:\s*([0-9a-fA-F-]{36})\s+\(([^)]+)\)(\s*\*)?') {
            $isAct = [bool]$Matches[3]
            if ($isAct) { $activeName = $Matches[2] }
            $plans += @{ guid = $Matches[1]; name = $Matches[2]; active = $isAct }
          }
        }
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ plans = $plans; activeName = $activeName })
      }
      elseif ($route -eq '/api/power/set' -and $method -eq 'POST') {
        $guid = ([string]$bodyObj.guid).Trim()
        if ($guid -notmatch '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$') {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Invalid power scheme GUID"}'
        } else {
          if ($bodyObj.duplicateUltimate) {
            $dup = (& powercfg -duplicatescheme $guid 2>&1) | Out-String
            if ($dup -match 'GUID:\s*([0-9a-fA-F-]{36})') { $guid = $Matches[1] }
          }
          & powercfg /setactive $guid 2>&1 | Out-Null
          $ok = ($LASTEXITCODE -eq 0)
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $ok; guid = $guid; error = if ($ok) { '' } else { 'powercfg failed' } })
        }
      }
      elseif ($route -eq '/api/security' -and $method -eq 'GET') {
        # Strictly read-only security & driver health audit (never disables Defender or AV)
        $def = @{ available = $false; realTime = $false; avEnabled = $false; sigAge = -1 }
        try {
          $mp = Get-MpComputerStatus -ErrorAction Stop
          $def = @{
            available = $true
            realTime = [bool]$mp.RealTimeProtectionEnabled
            avEnabled = [bool]$mp.AntivirusEnabled
            behavior = [bool]$mp.BehaviorMonitorEnabled
            sigAge = [int]$mp.AntivirusSignatureAge
          }
        } catch {}
        $fw = @()
        try {
          foreach ($f in (Get-NetFirewallProfile -ErrorAction Stop)) {
            $fw += @{ name = [string]$f.Name; enabled = [bool]$f.Enabled; inbound = [string]$f.DefaultInboundAction }
          }
        } catch {}
        $uacVal = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name EnableLUA -ErrorAction SilentlyContinue).EnableLUA
        $ssVal = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Explorer' -Name SmartScreenEnabled -ErrorAction SilentlyContinue).SmartScreenEnabled
        $badDev = @()
        try {
          foreach ($dv in (Get-PnpDevice -ErrorAction Stop | Where-Object { $_.Status -ne 'OK' -and $_.Status -ne 'Unknown' } | Select-Object -First 15)) {
            $badDev += @{ name = [string]$dv.FriendlyName; class = [string]$dv.Class; status = [string]$dv.Status }
          }
        } catch {}
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{
          defender = $def
          firewall = $fw
          uacEnabled = ($uacVal -eq 1)
          smartScreen = if ($ssVal) { [string]$ssVal } else { 'Default' }
          problemDevices = $badDev
        })
      }
      elseif ($route -eq '/api/updates' -and $method -eq 'GET') {
        $wg = Get-Command winget -ErrorAction SilentlyContinue
        if (-not $wg) {
          Send-Json -Stream $stream -Status 200 -Json '{"available":false,"updates":[],"message":"winget is not installed on this machine."}'
        } else {
          $lines = (& winget upgrade --accept-source-agreements 2>$null) | Where-Object { $_ -and $_.Trim().Length -gt 5 } | Select-Object -First 40
          $items = @()
          foreach ($ln in $lines) { $items += @{ raw = $ln.Trim(); name = $ln.Trim(); version = '' } }
          Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ available = $true; updates = $items })
        }
      }
      elseif ($route -eq '/api/bloatware/remove' -and $method -eq 'POST') {
        $safeAllow = @(
          'Microsoft.3DBuilder','Microsoft.Microsoft3DViewer','Microsoft.WindowsFeedbackHub','Microsoft.GetHelp',
          'Microsoft.Getstarted','Microsoft.BingNews','Microsoft.BingWeather','Microsoft.BingSearch',
          'Microsoft.WindowsMaps','Microsoft.People','Microsoft.MicrosoftSolitaireCollection','Microsoft.Todos',
          'Microsoft.PowerAutomateDesktop','Clipchamp.Clipchamp','Microsoft.ZuneVideo','Microsoft.ZuneMusic'
        )
        $reqIds = @($bodyObj.ids | ForEach-Object { [string]$_ })
        $removed = 0
        foreach ($id in $reqIds) {
          if ($safeAllow -contains $id) {
            try {
              Get-AppxPackage -Name $id -ErrorAction SilentlyContinue | Remove-AppxPackage -ErrorAction SilentlyContinue
              $removed++
            } catch {}
          }
        }
        Send-Json -Stream $stream -Status 200 -Json (ConvertTo-JsonSafe @{ ok = $true; removed = $removed })
      }
      elseif ($route -eq '/api/suggestions' -and $method -eq 'POST') {
        $cat = ([string]$bodyObj.category).Trim()
        $ttl = ([string]$bodyObj.title).Trim()
        $det = ([string]$bodyObj.details).Trim()
        if (-not $ttl -and -not $det) {
          Send-Json -Stream $stream -Status 400 -Json '{"ok":false,"error":"Empty suggestion"}'
        } else {
          $entry = @{
            ts = (Get-Date).ToString('o')
            category = $cat
            title = $ttl
            details = $det
          }
          $line = ConvertTo-JsonSafe $entry
          Add-Content -Path (Join-Path $ScriptDir 'suggestions.jsonl') -Value $line -Encoding UTF8
          Send-Json -Stream $stream -Status 200 -Json '{"ok":true}'
        }
      }
      elseif ($route -eq '/api/shutdown' -and $method -eq 'POST') {
        Send-Json -Stream $stream -Status 200 -Json '{"ok":true,"message":"SysLens server shutting down"}'
        $script:Running = $false
      }
      elseif ($method -eq 'GET') {
        # Static file serving with strict traversal guard
        $rel = if ($route -eq '/' -or $route -eq '') { 'index.html' } else { $route.TrimStart('/') }
        $rel = $rel -replace '/', '\'
        $fullPublic = [System.IO.Path]::GetFullPath($PublicDir)
        $targetFile = [System.IO.Path]::GetFullPath((Join-Path $fullPublic $rel))
        if (-not $targetFile.StartsWith($fullPublic, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path -LiteralPath $targetFile -PathType Leaf)) {
          $targetFile = Join-Path $fullPublic 'index.html'
        }
        $mime = Get-MimeType $targetFile
        if ($targetFile.EndsWith('index.html', [System.StringComparison]::OrdinalIgnoreCase)) {
          $html = [System.IO.File]::ReadAllText($targetFile, [System.Text.Encoding]::UTF8)
          $html = $html.Replace('__SYSLENS_TOKEN__', $SessionToken)
          $bytes = [System.Text.Encoding]::UTF8.GetBytes($html)
          Send-HttpResponse -Stream $stream -Status 200 -Reason 'OK' -ContentType $mime -Body $bytes
        } else {
          $bytes = [System.IO.File]::ReadAllBytes($targetFile)
          Send-HttpResponse -Stream $stream -Status 200 -Reason 'OK' -ContentType $mime -Body $bytes
        }
      }
      else {
        Send-Json -Stream $stream -Status 404 -Json '{"error":"Not found"}'
      }
    } catch {
      try { Send-Json -Stream $stream -Status 500 -Json (ConvertTo-JsonSafe @{ error = $_.Exception.Message }) } catch {}
    } finally {
      try { $client.Close() } catch {}
    }
  }
} finally {
  $listener.Stop()
  Write-Host "  SysLens server stopped cleanly." -ForegroundColor Yellow
}
