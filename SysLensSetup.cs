using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

namespace SysLensSetup
{
    static class Program
    {
        private const string APP_NAME = "SysLens";
        private const string APP_VERSION = "5.0.0";
        private const string PUBLISHER = "Opal";

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            string installDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs", "SysLens"
            );
            string exeDest = Path.Combine(installDir, "SysLens.exe");
            string uninstallBat = Path.Combine(installDir, "Uninstall-SysLens.bat");
            string desktopDir = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string startMenuDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "Microsoft", "Windows", "Start Menu", "Programs", "SysLens"
            );

            DialogResult confirm = MessageBox.Show(
                "Install SysLens Community Edition v" + APP_VERSION + "?\n\n" +
                "Install folder:\n" + installDir + "\n\n" +
                "This will:\n" +
                "  • Install SysLens.exe (no background bloat, no admin needed)\n" +
                "  • Create a Desktop shortcut & Start Menu shortcut\n" +
                "  • Register a clean Uninstaller in Windows Apps\n\n" +
                "Click Yes to install and launch SysLens.",
                "SysLens Setup (Community Edition)",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Information
            );
            if (confirm != DialogResult.Yes) return;

            try
            {
                Directory.CreateDirectory(installDir);
                Directory.CreateDirectory(startMenuDir);

                // Extract embedded Community executable ONLY
                using (Stream res = Assembly.GetExecutingAssembly().GetManifestResourceStream("SysLens-Community.exe"))
                {
                    if (res == null) throw new InvalidOperationException("Embedded SysLens-Community.exe payload missing.");
                    using (var fs = File.Create(exeDest))
                    {
                        res.CopyTo(fs);
                    }
                }

                // Create clean per-user Uninstaller script
                string bat =
                    "@echo off\r\n" +
                    "echo Removing SysLens Community Edition...\r\n" +
                    "del /f /q \"" + Path.Combine(desktopDir, "SysLens.lnk") + "\" >nul 2>&1\r\n" +
                    "rmdir /s /q \"" + startMenuDir + "\" >nul 2>&1\r\n" +
                    "reg delete \"HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\SysLens\" /f >nul 2>&1\r\n" +
                    "start /b \"\" cmd /c \"timeout /t 2 >nul & rmdir /s /q \\\"" + installDir + "\\\"\"\r\n" +
                    "echo SysLens uninstalled cleanly.\r\n";
                File.WriteAllText(uninstallBat, bat);

                // Create Desktop + Start Menu shortcuts via WScript.Shell COM (zero dependencies)
                CreateShortcut(Path.Combine(desktopDir, "SysLens.lnk"), exeDest, installDir, "SysLens System Monitor & Optimizer");
                CreateShortcut(Path.Combine(startMenuDir, "SysLens.lnk"), exeDest, installDir, "SysLens System Monitor & Optimizer");

                // Register per-user Uninstall entry (HKCU — no Admin required)
                using (var key = Microsoft.Win32.Registry.CurrentUser.CreateSubKey(@"Software\Microsoft\Windows\CurrentVersion\Uninstall\SysLens"))
                {
                    if (key != null)
                    {
                        key.SetValue("DisplayName", "SysLens Community Edition");
                        key.SetValue("DisplayVersion", APP_VERSION);
                        key.SetValue("Publisher", PUBLISHER);
                        key.SetValue("InstallLocation", installDir);
                        key.SetValue("DisplayIcon", exeDest + ",0");
                        key.SetValue("UninstallString", "\"" + uninstallBat + "\"");
                        key.SetValue("NoModify", 1, Microsoft.Win32.RegistryValueKind.DWord);
                        key.SetValue("NoRepair", 1, Microsoft.Win32.RegistryValueKind.DWord);
                    }
                }

                // Launch SysLens right away!
                Process.Start(new ProcessStartInfo
                {
                    FileName = exeDest,
                    WorkingDirectory = installDir,
                    UseShellExecute = true
                });
            }
            catch (Exception ex)
            {
                MessageBox.Show("Installation failed:\n" + ex.Message, "SysLens Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        private static void CreateShortcut(string linkPath, string targetPath, string workDir, string desc)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) return;
            object shell = Activator.CreateInstance(shellType);
            object shortcut = shellType.InvokeMember("CreateShortcut", BindingFlags.InvokeMethod, null, shell, new object[] { linkPath });
            Type scType = shortcut.GetType();
            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath });
            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { workDir });
            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { desc });
            scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { targetPath + ",0" });
            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
        }
    }
}
