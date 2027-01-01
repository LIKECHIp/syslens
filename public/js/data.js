// SysLens Shared Utilities, Palette, Cross-OS Profiles & Software Catalog

export const CATEGORY_META = {
  video:   { label: 'Video & Media',    color: '#92929c', soft: '#b4b4bc' },
  archive: { label: 'Archives & ISOs',  color: '#787882', soft: '#9898a2' },
  app:     { label: 'Apps & Games',     color: '#b0b0b8', soft: '#d4d4d8' },
  system:  { label: 'System & Logs',    color: '#202026', soft: '#2e2e34' },
  image:   { label: 'Images & Design',  color: '#505059', soft: '#686872' },
  audio:   { label: 'Audio & Music',    color: '#42424a', soft: '#585861' },
  code:    { label: 'Code & Dev',       color: '#36363e', soft: '#4a4a52' },
  doc:     { label: 'Documents',        color: '#5b5b64', soft: '#767680' },
  other:   { label: 'Other / Mixed',    color: '#2a2a30', soft: '#3c3c44' },
};

export function formatBytes(bytes, decimals = 1) {
  const b = Number(bytes) || 0;
  if (b <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
  const val = b / Math.pow(1024, i);
  const d = i === 0 ? 0 : (val >= 100 ? 0 : decimals);
  return `${val.toFixed(d)} ${units[i]}`;
}

export function formatSpeed(bps) {
  const b = Number(bps) || 0;
  if (b < 1024) return `${b.toFixed(0)} B/s`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB/s`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB/s`;
}

export function formatUptime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

// XSS-safe DOM helper: never parses raw untrusted strings as HTML
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = String(v);
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset' && typeof v === 'object') Object.assign(node.dataset, v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  const list = Array.isArray(children) ? children : [children];
  for (const ch of list) {
    if (ch === null || ch === undefined || ch === false) continue;
    node.appendChild(typeof ch === 'string' || typeof ch === 'number' ? document.createTextNode(String(ch)) : ch);
  }
  return node;
}

export function clearEl(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

// Reference profiles for side-by-side Windows vs macOS Comparison
export const REFERENCE_PROFILES = [
  {
    id: 'mbp-m4-pro',
    name: 'MacBook Pro 14" (M4 Pro)',
    platform: 'macos',
    osName: 'macOS Sequoia 15',
    cpuName: 'Apple M4 Pro (12-Core)',
    cpuCores: 12,
    ramGB: 24,
    ramType: 'Unified LPDDR5X',
    vramGB: 18, // unified pool usable by Metal
    virtualRamGB: 6,
    diskTotalGB: 1000,
    diskFreeGB: 540,
    diskFS: 'APFS',
    gpuName: 'Apple M4 Pro GPU (16-Core)',
    idleProcs: 410,
    idleRamGB: 7.4,
    scores: { cpu: 90, memory: 86, gpu: 82, storage: 91, efficiency: 96, gaming: 58 },
  },
  {
    id: 'mba-m3',
    name: 'MacBook Air 13" (M3)',
    platform: 'macos',
    osName: 'macOS Sequoia 15',
    cpuName: 'Apple M3 (8-Core)',
    cpuCores: 8,
    ramGB: 16,
    ramType: 'Unified LPDDR5',
    vramGB: 11,
    virtualRamGB: 4,
    diskTotalGB: 512,
    diskFreeGB: 268,
    diskFS: 'APFS',
    gpuName: 'Apple M3 GPU (10-Core)',
    idleProcs: 380,
    idleRamGB: 6.2,
    scores: { cpu: 72, memory: 70, gpu: 56, storage: 80, efficiency: 98, gaming: 38 },
  },
  {
    id: 'win11-gaming',
    name: 'Windows 11 Gaming Rig (RTX 4070)',
    platform: 'windows',
    osName: 'Windows 11 Pro 24H2',
    cpuName: 'AMD Ryzen 7 7800X3D',
    cpuCores: 16,
    ramGB: 32,
    ramType: 'DDR5-6000',
    vramGB: 12,
    virtualRamGB: 16,
    diskTotalGB: 2000,
    diskFreeGB: 860,
    diskFS: 'NTFS',
    gpuName: 'NVIDIA GeForce RTX 4070',
    idleProcs: 165,
    idleRamGB: 5.8,
    scores: { cpu: 94, memory: 90, gpu: 95, storage: 93, efficiency: 60, gaming: 97 },
  },
  {
    id: 'win11-laptop',
    name: 'Windows 11 Ultrabook (Core Ultra 7)',
    platform: 'windows',
    osName: 'Windows 11 Home 24H2',
    cpuName: 'Intel Core Ultra 7 155H',
    cpuCores: 22,
    ramGB: 16,
    ramType: 'LPDDR5X-7467',
    vramGB: 8,
    virtualRamGB: 12,
    diskTotalGB: 512,
    diskFreeGB: 210,
    diskFS: 'NTFS',
    gpuName: 'Intel Arc Graphics',
    idleProcs: 185,
    idleRamGB: 5.4,
    scores: { cpu: 78, memory: 68, gpu: 52, storage: 76, efficiency: 78, gaming: 46 },
  },
];

export const OS_ARCHITECTURE_MATRIX = [
  { area: 'Process & Task Monitor', win: 'Task Manager / System Informer', mac: 'Activity Monitor / Stats' },
  { area: 'Disk Space Visualizer', win: 'WizTree (MFT scan) / WinDirStat', mac: 'DaisyDisk (APFS clones)' },
  { area: 'Memory Architecture', win: 'System RAM + Discrete GPU VRAM', mac: 'Unified Memory shared CPU/GPU' },
  { area: 'Virtual RAM / Swap', win: 'pagefile.sys (Commit Limit)', mac: 'Dynamic APFS vm.swapfile*' },
  { area: 'Config Database', win: 'Windows Registry (HKCU / HKLM)', mac: 'Property Lists (.plist / defaults)' },
  { area: 'Package Manager', win: 'winget / Scoop / Chocolatey', mac: 'Homebrew (brew / brew --cask)' },
  { area: 'Filesystem Overhead', win: 'NTFS (Master File Table, C:\\)', mac: 'APFS (Snapshots, Clones, /)' },
  { area: 'Gaming Pipeline', win: 'DirectX 12 + Game Mode + HAGS', mac: 'Metal 3 + macOS Game Mode' },
  { area: 'Force Uninstaller', win: 'BCUninstaller / Revo / Geek', mac: 'AppCleaner / Pearcleaner' },
  { area: 'System Maintenance', win: 'WinUtil / ISLC / Process Lasso', mac: 'OnyX / CleanMyMac' },
];

// Curated Cross-Platform App Catalog (Windows winget + macOS brew + official download fallbacks)
export const SOFTWARE_CATALOG = [
  // System & Monitoring
  { id: 'wiztree', name: 'WizTree', cat: 'System Tools', desc: 'Ultra-fast NTFS treemap disk analyzer', winget: 'AntibodySoftware.WizTree', brew: '', url: 'https://diskanalyzer.com/download', presets: ['essentials', 'power'] },
  { id: 'sysinformer', name: 'System Informer', cat: 'System Tools', desc: 'Next-gen Task Manager (ex-Process Hacker)', winget: 'WinsiderSS.SystemInformer', brew: '', url: 'https://systeminformer.sourceforge.io/downloads', presets: ['power'] },
  { id: 'hwinfo', name: 'HWiNFO', cat: 'System Tools', desc: 'Deep sensors, clocks, temps & VRAM readout', winget: 'REALiX.HWiNFO', brew: '', url: 'https://www.hwinfo.com/download/', presets: ['gamer', 'power'] },
  { id: 'cpuz', name: 'CPU-Z', cat: 'System Tools', desc: 'Instant CPU, RAM timings & motherboard ID', winget: 'CPUID.CPU-Z', brew: '', url: 'https://www.cpuid.com/softwares/cpu-z.html', presets: ['power'] },
  { id: 'gpuz', name: 'GPU-Z', cat: 'System Tools', desc: 'Live GPU clocks, VRAM & PCIe bus readout', winget: 'TechPowerUp.GPU-Z', brew: '', url: 'https://www.techpowerup.com/gpuz/', presets: ['gamer', 'power'] },
  { id: 'cdi', name: 'CrystalDiskInfo', cat: 'System Tools', desc: 'SSD/HDD SMART health & temperature monitor', winget: 'CrystalDewWorld.CrystalDiskInfo', brew: '', url: 'https://crystalmark.info/en/software/crystaldiskinfo/', presets: ['power'] },
  { id: 'bcuninstaller', name: 'BCUninstaller', cat: 'System Tools', desc: 'Open-source bulk & force uninstaller', winget: 'Klocman.BulkCrapUninstaller', brew: '', url: 'https://www.bcuninstaller.com/', presets: ['power'] },
  { id: 'bleachbit', name: 'BleachBit', cat: 'System Tools', desc: 'Open-source deep junk & cache cleaner', winget: 'BleachBit.BleachBit', brew: '', url: 'https://www.bleachbit.org/download', presets: ['power'] },
  { id: 'revo', name: 'Revo Uninstaller Free', cat: 'System Tools', desc: 'Deep leftover scanner & uninstaller', winget: 'RevoUninstaller.RevoUninstaller', brew: '', url: 'https://www.revouninstaller.com/', presets: ['essentials'] },
  { id: 'stats-mac', name: 'Stats (macOS Menu Bar)', cat: 'System Tools', desc: 'Open-source iStat Menus alternative for Mac', winget: '', brew: '--cask stats', url: 'https://mac-stats.com/', presets: ['essentials', 'power'] },
  { id: 'pearcleaner', name: 'Pearcleaner (macOS)', cat: 'System Tools', desc: 'Open-source Mac app & leftover cleaner', winget: '', brew: '--cask pearcleaner', url: 'https://github.com/alienator88/Pearcleaner', presets: ['power'] },
  { id: 'powertoys', name: 'Microsoft PowerToys', cat: 'System Tools', desc: 'FancyZones, PowerRun, Text Extractor & more', winget: 'Microsoft.PowerToys', brew: '', url: 'https://github.com/microsoft/PowerToys/releases', presets: ['essentials', 'power'] },
  { id: 'everything', name: 'Voidtools Everything', cat: 'System Tools', desc: 'Instant filename search across NTFS drives', winget: 'voidtools.Everything', brew: '', url: 'https://www.voidtools.com/', presets: ['essentials', 'power'] },
  { id: 'rufus', name: 'Rufus', cat: 'System Tools', desc: 'Bootable Windows/Linux USB creator', winget: 'Rufus.Rufus', brew: '', url: 'https://rufus.ie/', presets: ['power'] },

  // AI & Local LLM Tools
  { id: 'ollama', name: 'Ollama', cat: 'AI & Local LLM', desc: 'One-command local LLMs (Qwen, Llama, DeepSeek)', winget: 'Ollama.Ollama', brew: 'ollama', url: 'https://ollama.com/download', presets: ['ai', 'dev'] },
  { id: 'lmstudio', name: 'LM Studio', cat: 'AI & Local LLM', desc: 'GUI desktop hub for GGUF local AI models', winget: 'ElementLabs.LMStudio', brew: '--cask lm-studio', url: 'https://lmstudio.ai/', presets: ['ai'] },
  { id: 'jan', name: 'Jan AI', cat: 'AI & Local LLM', desc: 'Open-source offline ChatGPT alternative', winget: 'Jan.Jan', brew: '--cask jan', url: 'https://jan.ai/', presets: ['ai'] },
  { id: 'anythingllm', name: 'AnythingLLM', cat: 'AI & Local LLM', desc: 'All-in-one RAG chat & AI agent workspace', winget: 'MintplexLabs.AnythingLLM', brew: '--cask anythingllm', url: 'https://anythingllm.com/', presets: ['ai'] },

  // Browsers
  { id: 'chrome', name: 'Google Chrome', cat: 'Browsers', desc: 'Fast browser with full DevTools suite', winget: 'Google.Chrome', brew: '--cask google-chrome', url: 'https://www.google.com/chrome/', presets: ['essentials', 'dev'] },
  { id: 'firefox', name: 'Mozilla Firefox', cat: 'Browsers', desc: 'Privacy-first open-source browser', winget: 'Mozilla.Firefox', brew: '--cask firefox', url: 'https://www.mozilla.org/firefox/', presets: ['dev'] },
  { id: 'brave', name: 'Brave Browser', cat: 'Browsers', desc: 'Chromium with built-in ad/tracker blocker', winget: 'Brave.Brave', brew: '--cask brave-browser', url: 'https://brave.com/download/', presets: ['gamer'] },
  { id: 'zen', name: 'Zen Browser', cat: 'Browsers', desc: 'Sleek vertical-tab Firefox fork', winget: 'Zen-Team.Zen-Browser', brew: '--cask zen-browser', url: 'https://zen-browser.app/', presets: ['power'] },

  // Gaming
  { id: 'steam', name: 'Steam', cat: 'Gaming', desc: 'PC & Mac gaming storefront + shader cache', winget: 'Valve.Steam', brew: '--cask steam', url: 'https://store.steampowered.com/about/', presets: ['gamer'] },
  { id: 'epic', name: 'Epic Games Launcher', cat: 'Gaming', desc: 'Storefront + Unreal Engine hub', winget: 'EpicGames.EpicGamesLauncher', brew: '--cask epic-games', url: 'https://store.epicgames.com/download', presets: ['gamer'] },
  { id: 'heroic', name: 'Heroic Games Launcher', cat: 'Gaming', desc: 'Open-source Epic, GOG & Amazon launcher', winget: 'HeroicGamesLauncher.HeroicGamesLauncher', brew: '--cask heroic', url: 'https://heroicgameslauncher.com/', presets: ['gamer'] },
  { id: 'discord', name: 'Discord', cat: 'Gaming', desc: 'Voice, screen-share & gaming communities', winget: 'Discord.Discord', brew: '--cask discord', url: 'https://discord.com/download', presets: ['gamer', 'essentials'] },
  { id: 'obs', name: 'OBS Studio', cat: 'Gaming', desc: 'Zero-bloat recording & live streaming', winget: 'OBSProject.OBSStudio', brew: '--cask obs', url: 'https://obsproject.com/download', presets: ['gamer', 'creator'] },
  { id: 'afterburner', name: 'MSI Afterburner', cat: 'Gaming', desc: 'GPU tuning, FPS OSD & fan curves', winget: 'Guru3D.Afterburner', brew: '', url: 'https://www.msi.com/Landing/afterburner', presets: ['gamer'] },
  { id: 'playnite', name: 'Playnite', cat: 'Gaming', desc: 'Unified launcher for Steam/Epic/GOG/Xbox', winget: 'Playnite.Playnite', brew: '', url: 'https://playnite.link/', presets: ['gamer'] },

  // Dev & Terminals
  { id: 'vscode', name: 'Visual Studio Code', cat: 'Development', desc: 'Lightweight extensible code editor', winget: 'Microsoft.VisualStudioCode', brew: '--cask visual-studio-code', url: 'https://code.visualstudio.com/', presets: ['dev', 'ai'] },
  { id: 'git', name: 'Git', cat: 'Development', desc: 'Distributed version control CLI', winget: 'Git.Git', brew: 'git', url: 'https://git-scm.com/downloads', presets: ['dev', 'ai'] },
  { id: 'nodejs', name: 'Node.js LTS', cat: 'Development', desc: 'JavaScript runtime & npm toolchain', winget: 'OpenJS.NodeJS.LTS', brew: 'node', url: 'https://nodejs.org/', presets: ['dev'] },
  { id: 'python', name: 'Python 3.12', cat: 'Development', desc: 'Scripting, automation & AI runtime', winget: 'Python.Python.3.12', brew: 'python', url: 'https://www.python.org/downloads/', presets: ['dev', 'ai'] },
  { id: 'winterm', name: 'Windows Terminal', cat: 'Development', desc: 'Modern tabbed GPU-rendered terminal', winget: 'Microsoft.WindowsTerminal', brew: '--cask iterm2', url: 'https://aka.ms/terminal', presets: ['dev', 'power'] },
  { id: 'docker', name: 'Docker Desktop', cat: 'Development', desc: 'Local containers & dev stacks', winget: 'Docker.DockerDesktop', brew: '--cask docker', url: 'https://www.docker.com/products/docker-desktop/', presets: ['dev'] },
  { id: 'postman', name: 'Postman', cat: 'Development', desc: 'REST/AI API tester & collections', winget: 'Postman.Postman', brew: '--cask postman', url: 'https://www.postman.com/downloads/', presets: ['dev'] },
  { id: 'dbeaver', name: 'DBeaver Community', cat: 'Development', desc: 'Universal SQL database GUI client', winget: 'dbeaver.dbeaver', brew: '--cask dbeaver-community', url: 'https://dbeaver.io/download/', presets: ['dev'] },
  { id: 'githubcli', name: 'GitHub CLI', cat: 'Development', desc: 'PRs, issues & repos straight from terminal', winget: 'GitHub.cli', brew: 'gh', url: 'https://cli.github.com/', presets: ['dev'] },
  { id: 'autohotkey', name: 'AutoHotkey v2', cat: 'Development', desc: 'Custom Windows automation & hotkeys', winget: 'AutoHotkey.AutoHotkey', brew: '', url: 'https://www.autohotkey.com/', presets: ['power'] },

  // Runtimes & Gaming Dependencies
  { id: 'vcredist', name: 'VC++ Redist (2015–2022)', cat: 'Runtimes', desc: 'Fixes missing MSVCP140/VCRUNTIME DLL errors', winget: 'Microsoft.VCRedist.2015+.x64', brew: '', url: 'https://learn.microsoft.com/en-us/cpp/windows/latest-supported-vc-redist', presets: ['gamer', 'essentials'] },
  { id: 'dotnet8', name: '.NET 8 Desktop Runtime', cat: 'Runtimes', desc: 'Required by modern Windows utilities & tools', winget: 'Microsoft.DotNet.DesktopRuntime.8', brew: '', url: 'https://dotnet.microsoft.com/download/dotnet/8.0', presets: ['essentials'] },
  { id: 'directx', name: 'DirectX End-User Runtime', cat: 'Runtimes', desc: 'Legacy DX9/DX10 DLLs for older games', winget: 'Microsoft.DirectX', brew: '', url: 'https://www.microsoft.com/en-us/download/details.aspx?id=35', presets: ['gamer'] },

  // Media & Creative
  { id: 'vlc', name: 'VLC Media Player', cat: 'Media & Creative', desc: 'Plays any video/audio codec cleanly', winget: 'VideoLAN.VLC', brew: '--cask vlc', url: 'https://www.videolan.org/vlc/', presets: ['essentials', 'creator'] },
  { id: 'blender', name: 'Blender', cat: 'Media & Creative', desc: 'Open-source 3D modeling & rendering', winget: 'BlenderFoundation.Blender', brew: '--cask blender', url: 'https://www.blender.org/download/', presets: ['creator'] },
  { id: 'gimp', name: 'GIMP', cat: 'Media & Creative', desc: 'Free advanced raster image editor', winget: 'GIMP.GIMP', brew: '--cask gimp', url: 'https://www.gimp.org/downloads/', presets: ['creator'] },
  { id: 'audacity', name: 'Audacity', cat: 'Media & Creative', desc: 'Free multitrack audio editor & recorder', winget: 'Audacity.Audacity', brew: '--cask audacity', url: 'https://www.audacityteam.org/', presets: ['creator'] },
  { id: 'handbrake', name: 'HandBrake', cat: 'Media & Creative', desc: 'Fast video transcoder & compressor', winget: 'HandBrake.HandBrake', brew: '--cask handbrake', url: 'https://handbrake.fr/', presets: ['creator'] },
  { id: 'sharex', name: 'ShareX', cat: 'Media & Creative', desc: 'Pro screenshots, GIFs, OCR & screen capture', winget: 'ShareX.ShareX', brew: '', url: 'https://getsharex.com/', presets: ['power', 'creator'] },
  { id: 'spotify', name: 'Spotify', cat: 'Media & Creative', desc: 'Music & podcast streaming client', winget: 'Spotify.Spotify', brew: '--cask spotify', url: 'https://www.spotify.com/download/', presets: ['essentials'] },

  // Utilities & Security
  { id: '7zip', name: '7-Zip / Keka', cat: 'Utilities', desc: 'High-ratio archive compression tool', winget: '7zip.7zip', brew: '--cask keka', url: 'https://www.7-zip.org/', presets: ['essentials', 'power'] },
  { id: 'notepadpp', name: 'Notepad++ / CotEditor', cat: 'Utilities', desc: 'Instant lightweight text/log editor', winget: 'Notepad++.Notepad++', brew: '--cask coteditor', url: 'https://notepad-plus-plus.org/downloads/', presets: ['essentials', 'dev'] },
  { id: 'obsidian', name: 'Obsidian', cat: 'Utilities', desc: 'Local-first Markdown second brain & notes', winget: 'Obsidian.Obsidian', brew: '--cask obsidian', url: 'https://obsidian.md/download', presets: ['dev', 'power'] },
  { id: 'telegram', name: 'Telegram Desktop', cat: 'Utilities', desc: 'Fast cross-platform messaging', winget: 'Telegram.TelegramDesktop', brew: '--cask telegram', url: 'https://desktop.telegram.org/', presets: ['essentials'] },
  { id: 'bitwarden', name: 'Bitwarden', cat: 'Utilities', desc: 'Open-source password vault', winget: 'Bitwarden.Bitwarden', brew: '--cask bitwarden', url: 'https://bitwarden.com/download/', presets: ['essentials'] },
  { id: 'tailscale', name: 'Tailscale', cat: 'Utilities', desc: 'Zero-config private WireGuard mesh VPN', winget: 'tailscale.tailscale', brew: '--cask tailscale', url: 'https://tailscale.com/download', presets: ['dev', 'power'] },
  { id: 'localsend', name: 'LocalSend', cat: 'Utilities', desc: 'AirDrop-like LAN transfer across Win & Mac', winget: 'LocalSend.LocalSend', brew: '--cask localsend', url: 'https://localsend.org/', presets: ['essentials', 'power'] },
];

export const INSTALL_PRESETS = [
  { id: 'essentials', label: 'Essentials' },
  { id: 'gamer', label: 'Gamer Pack' },
  { id: 'dev', label: 'Coder Pack' },
  { id: 'ai', label: 'AI Builder' },
  { id: 'creator', label: 'Creator' },
  { id: 'power', label: 'Power User' },
];

export const CREATOR_CONFIG = {
  creatorName: 'Opal',
  githubUser: 'LIKECHIp',
  repoUrl: 'https://github.com/LIKECHIp/syslens',
  webUrl: 'https://syslens-opal.vercel.app/',
  cloudflareUrl: 'https://syslens-opal.opal-apps.workers.dev/',
  pagesUrl: 'https://likechip.github.io/syslens/',
  zipUrl: 'https://github.com/LIKECHIp/syslens/archive/refs/heads/main.zip',
  issuesUrl: 'https://github.com/LIKECHIp/syslens/issues/new',
  // Add your own live links below to display direct support buttons automatically:
  buyMeACoffee: '',
  kofi: '',
  githubSponsors: '',
  upiId: '',
};
