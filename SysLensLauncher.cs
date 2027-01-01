using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

namespace SysLensDesktop
{
    static class Program
    {
        private const string APP_TITLE = "SysLens";
        private const string APP_DIR_NAME = "SysLensDesktop";
        private const int DEFAULT_PORT = 47890;

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            Process serverProc = null;
            string runtimeDir = null;
            try
            {
                string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
                string baseDir = Path.Combine(localApp, APP_DIR_NAME);
                string profileDir = Path.Combine(baseDir, "window-profile");
                string buildId = Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N").Substring(0, 10);
                runtimeDir = Path.Combine(baseDir, "runtime-" + buildId);

                ExtractEmbeddedPayload(runtimeDir);

                int port = PickFreePort(DEFAULT_PORT);
                string serverScript = Path.Combine(runtimeDir, "server.ps1");
                if (!File.Exists(serverScript))
                {
                    MessageBox.Show("SysLens runtime payload missing server.ps1.", APP_TITLE, MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }

                var psi = new ProcessStartInfo
                {
                    FileName = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), @"WindowsPowerShell\v1.0\powershell.exe"),
                    Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"" + serverScript + "\" -Port " + port + " -NoBrowser",
                    WorkingDirectory = runtimeDir,
                    UseShellExecute = false,
                    CreateNoWindow = true,
                    WindowStyle = ProcessWindowStyle.Hidden
                };
                serverProc = Process.Start(psi);

                string url = "http://127.0.0.1:" + port + "/";
                if (!WaitForServer(url + "api/info", 14000))
                {
                    MessageBox.Show("SysLens backend did not respond in time on " + url, APP_TITLE, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    return;
                }

                Directory.CreateDirectory(profileDir);
                string browserExe = FindAppModeBrowser();
                if (!string.IsNullOrEmpty(browserExe))
                {
                    var winPsi = new ProcessStartInfo
                    {
                        FileName = browserExe,
                        Arguments = "--app=" + url + " --window-size=1360,860 --no-first-run --no-default-browser-check --disable-features=Translate --user-data-dir=\"" + profileDir + "\"",
                        UseShellExecute = false
                    };
                    var winProc = Process.Start(winPsi);
                    if (winProc != null)
                    {
                        winProc.WaitForExit();
                    }
                }
                else
                {
                    Process.Start(new ProcessStartInfo { FileName = url, UseShellExecute = true });
                    MessageBox.Show("SysLens is running locally at " + url + "\nClick OK to stop SysLens and release memory.", APP_TITLE, MessageBoxButtons.OK, MessageBoxIcon.Information);
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show("SysLens failed to start:\n" + ex.Message, APP_TITLE, MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                try
                {
                    if (serverProc != null && !serverProc.HasExited)
                    {
                        serverProc.Kill();
                        serverProc.WaitForExit(1500);
                    }
                }
                catch { }
            }
        }

        private static void ExtractEmbeddedPayload(string targetDir)
        {
            string marker = Path.Combine(targetDir, ".ready");
            if (File.Exists(marker)) return;

            Directory.CreateDirectory(targetDir);
            var asm = Assembly.GetExecutingAssembly();
            using (Stream res = asm.GetManifestResourceStream("syslens_payload.zip"))
            {
                if (res == null) throw new InvalidOperationException("Embedded payload missing.");
                string tmpZip = Path.Combine(targetDir, "payload.tmp.zip");
                using (var fs = File.Create(tmpZip))
                {
                    res.CopyTo(fs);
                }
                using (var zip = ZipFile.OpenRead(tmpZip))
                {
                    foreach (var entry in zip.Entries)
                    {
                        string destPath = Path.GetFullPath(Path.Combine(targetDir, entry.FullName));
                        if (!destPath.StartsWith(Path.GetFullPath(targetDir), StringComparison.OrdinalIgnoreCase)) continue;
                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(destPath);
                        }
                        else
                        {
                            Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                            entry.ExtractToFile(destPath, true);
                        }
                    }
                }
                try { File.Delete(tmpZip); } catch { }
            }
            File.WriteAllText(marker, DateTime.UtcNow.ToString("o"));
        }

        private static int PickFreePort(int preferred)
        {
            for (int p = preferred; p < preferred + 20; p++)
            {
                try
                {
                    var l = new TcpListener(IPAddress.Loopback, p);
                    l.Start();
                    l.Stop();
                    return p;
                }
                catch { }
            }
            var any = new TcpListener(IPAddress.Loopback, 0);
            any.Start();
            int picked = ((IPEndPoint)any.LocalEndpoint).Port;
            any.Stop();
            return picked;
        }

        private static bool WaitForServer(string healthUrl, int timeoutMs)
        {
            var sw = Stopwatch.StartNew();
            while (sw.ElapsedMilliseconds < timeoutMs)
            {
                try
                {
                    var req = (HttpWebRequest)WebRequest.Create(healthUrl);
                    req.Timeout = 800;
                    req.Method = "GET";
                    using (var resp = (HttpWebResponse)req.GetResponse())
                    {
                        if ((int)resp.StatusCode == 200) return true;
                    }
                }
                catch { }
                Thread.Sleep(220);
            }
            return false;
        }

        private static string FindAppModeBrowser()
        {
            string[] candidates = new string[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Google\Chrome\Application\chrome.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Google\Chrome\Application\chrome.exe"),
            };
            foreach (string c in candidates)
            {
                if (File.Exists(c)) return c;
            }
            return null;
        }
    }
}
