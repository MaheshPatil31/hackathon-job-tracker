using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Pipes;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace TrackForgeLauncher
{
    internal static class NativeMethods
    {
        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        internal static extern bool SetDllDirectory(string lpPathName);

        [DllImport("user32.dll")]
        internal static extern bool SetProcessDPIAware();

        [DllImport("user32.dll")]
        internal static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("dwmapi.dll")]
        internal static extern int DwmSetWindowAttribute(
            IntPtr hwnd,
            int dwAttribute,
            ref int pvAttribute,
            int cbAttribute
        );

        internal const int DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1 = 19;
        internal const int DWMWA_USE_IMMERSIVE_DARK_MODE = 20;
    }

    static class Program
    {
        private const string MutexName = "Local\\TrackForge_PersonalTracker_SingleInstance_v2";
        private const string PipeName = "TrackForge_PersonalTracker_IPC_v2";

        [STAThread]
        static void Main(string[] args)
        {
            ConfigureRuntimePaths();

            try
            {
                NativeMethods.SetProcessDPIAware();
            }
            catch { }

            bool createdNew;
            using (Mutex mutex = new Mutex(true, MutexName, out createdNew))
            {
                if (!createdNew)
                {
                    SignalExistingInstance();
                    return;
                }

                RunApplication();
            }
        }

        private static void ConfigureRuntimePaths()
        {
            string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            string runtimeDir = Path.Combine(appDir, "launcher", "runtime");

            if (Directory.Exists(runtimeDir))
            {
                try
                {
                    NativeMethods.SetDllDirectory(runtimeDir);
                }
                catch { }

                AppDomain.CurrentDomain.AssemblyResolve += (sender, eventArgs) =>
                {
                    try
                    {
                        string simpleName = new AssemblyName(eventArgs.Name).Name;
                        string candidate = Path.Combine(runtimeDir, simpleName + ".dll");
                        if (File.Exists(candidate))
                        {
                            return Assembly.LoadFrom(candidate);
                        }
                    }
                    catch { }
                    return null;
                };
            }
        }

        [MethodImpl(MethodImplOptions.NoInlining)]
        private static void RunApplication()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);

            using (var ctx = new TrackForgeContext())
            {
                if (ctx.Start())
                {
                    Application.Run(ctx);
                }
            }
        }

        private static void SignalExistingInstance()
        {
            for (int attempt = 0; attempt < 3; attempt++)
            {
                try
                {
                    using (var client = new NamedPipeClientStream(".", PipeName, PipeDirection.Out))
                    {
                        client.Connect(1500);
                        byte[] msg = Encoding.UTF8.GetBytes("OPEN");
                        client.Write(msg, 0, msg.Length);
                        client.Flush();
                        return;
                    }
                }
                catch
                {
                    Thread.Sleep(200);
                }
            }
        }
    }

    sealed class TrackForgeWindow : Form
    {
        private readonly string _userDataFolder;
        private readonly Func<bool> _isShuttingDown;
        private readonly Action<string> _onWebMessage;
        private WebView2 _webView;
        private string _targetUrl;
        private bool _initialized;

        public TrackForgeWindow(Icon appIcon, string userDataFolder, Func<bool> isShuttingDown, Action<string> onWebMessage)
        {
            _userDataFolder = userDataFolder;
            _isShuttingDown = isShuttingDown;
            _onWebMessage = onWebMessage;

            Text = "TrackForge — Hackathon & Job Tracker";
            Icon = appIcon ?? SystemIcons.Application;
            MinimumSize = new Size(920, 600);
            StartPosition = FormStartPosition.Manual;

            bool systemDark = IsSystemDarkMode();
            BackColor = systemDark ? Color.FromArgb(9, 9, 11) : Color.FromArgb(248, 249, 251);

            SizeAndCenterToWorkingArea();

            _webView = new WebView2
            {
                Dock = DockStyle.Fill,
                DefaultBackgroundColor = BackColor
            };
            Controls.Add(_webView);

            HandleCreated += (s, e) => ApplyTitleBarTheme(systemDark);
            Shown += OnWindowShown;
            FormClosing += OnWindowClosing;
        }

        private void SizeAndCenterToWorkingArea()
        {
            Rectangle workArea = Screen.PrimaryScreen.WorkingArea;
            int maxW = Math.Max(920, workArea.Width - 24);
            int maxH = Math.Max(600, workArea.Height - 24);
            int width = Math.Min(maxW, Math.Max(1024, (int)(workArea.Width * 0.88)));
            int height = Math.Min(maxH, Math.Max(640, (int)(workArea.Height * 0.88)));
            int posX = workArea.Left + Math.Max(0, (workArea.Width - width) / 2);
            int posY = workArea.Top + Math.Max(0, (workArea.Height - height) / 2);

            Bounds = new Rectangle(posX, posY, width, height);
        }

        private static bool IsSystemDarkMode()
        {
            try
            {
                object val = Registry.GetValue(
                    @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize",
                    "AppsUseLightTheme",
                    1
                );
                if (val is int) return ((int)val) == 0;
            }
            catch { }
            return false;
        }

        private void ApplyTitleBarTheme(bool dark)
        {
            try
            {
                int useDark = dark ? 1 : 0;
                NativeMethods.DwmSetWindowAttribute(
                    Handle,
                    NativeMethods.DWMWA_USE_IMMERSIVE_DARK_MODE,
                    ref useDark,
                    sizeof(int)
                );
                NativeMethods.DwmSetWindowAttribute(
                    Handle,
                    NativeMethods.DWMWA_USE_IMMERSIVE_DARK_MODE_BEFORE_20H1,
                    ref useDark,
                    sizeof(int)
                );
            }
            catch { }
        }

        public void NavigateTo(string url)
        {
            _targetUrl = url;
            if (_initialized && _webView != null && _webView.CoreWebView2 != null)
            {
                _webView.CoreWebView2.Navigate(url);
            }
        }

        public void ShowAndFocus()
        {
            if (IsDisposed) return;

            if (!Visible)
            {
                Show();
            }

            if (WindowState == FormWindowState.Minimized)
            {
                WindowState = FormWindowState.Normal;
            }

            bool prevTop = TopMost;
            TopMost = true;
            BringToFront();
            Activate();
            try
            {
                NativeMethods.SetForegroundWindow(Handle);
            }
            catch { }
            TopMost = prevTop;
        }

        private async void OnWindowShown(object sender, EventArgs e)
        {
            if (_initialized) return;
            _initialized = true;

            try
            {
                Directory.CreateDirectory(_userDataFolder);
                var env = await CoreWebView2Environment.CreateAsync(null, _userDataFolder);
                await _webView.EnsureCoreWebView2Async(env);

                var core = _webView.CoreWebView2;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.AreDefaultContextMenusEnabled = true;
                core.Settings.AreDevToolsEnabled = true;

                core.NewWindowRequested += (s, args) =>
                {
                    if (!string.IsNullOrEmpty(args.Uri))
                    {
                        args.Handled = true;
                        OpenExternalUrl(args.Uri);
                    }
                };

                core.NavigationStarting += (s, args) =>
                {
                    if (!string.IsNullOrEmpty(args.Uri) && !IsLocalAppUrl(args.Uri))
                    {
                        args.Cancel = true;
                        OpenExternalUrl(args.Uri);
                    }
                };

                core.WebMessageReceived += (s, args) =>
                {
                    try
                    {
                        string msg = args.TryGetWebMessageAsString();
                        if (!string.IsNullOrEmpty(msg) && _onWebMessage != null)
                        {
                            _onWebMessage(msg);
                        }
                    }
                    catch { }
                };

                if (!string.IsNullOrEmpty(_targetUrl))
                {
                    core.Navigate(_targetUrl);
                }
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Could not initialize embedded WebView2 window:\n" + ex.Message +
                    "\n\nOpening TrackForge in your default browser instead.",
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Warning
                );
                if (!string.IsNullOrEmpty(_targetUrl))
                {
                    OpenExternalUrl(_targetUrl);
                }
            }
        }

        private bool IsLocalAppUrl(string uriString)
        {
            try
            {
                var uri = new Uri(uriString);
                if (uri.Scheme == "blob" || uri.Scheme == "data" || uri.Scheme == "about") return true;
                return (uri.Host == "127.0.0.1" || uri.Host == "localhost");
            }
            catch
            {
                return false;
            }
        }

        private static void OpenExternalUrl(string url)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch { }
        }

        private void OnWindowClosing(object sender, FormClosingEventArgs e)
        {
            if (!_isShuttingDown() && e.CloseReason == CloseReason.UserClosing)
            {
                // Hide to system tray for instant reopen instead of quitting
                e.Cancel = true;
                Hide();
            }
        }
    }

    sealed class TrackForgeContext : ApplicationContext
    {
        private const string PipeName = "TrackForge_PersonalTracker_IPC_v2";
        private const int PreferredPort = 3847;

        private readonly string _appDir;
        private readonly string _standaloneDir;
        private readonly string _serverScript;
        private readonly string _dataDir;
        private readonly string _localStateDir;
        private readonly string _webViewProfileDir;
        private readonly string _logPath;
        private readonly string _portFile;
        private readonly string _notifiedFile;

        private NotifyIcon _trayIcon;
        private TrackForgeWindow _mainWindow;
        private Process _serverProcess;
        private int _port;
        private volatile bool _shuttingDown;
        private Thread _ipcThread;
        private System.Windows.Forms.Timer _reminderTimer;
        private string _lastReminderUrl;
        private bool _firstReminderDone;

        public TrackForgeContext()
        {
            _appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
            _standaloneDir = Path.Combine(_appDir, ".next", "standalone");
            _serverScript = Path.Combine(_standaloneDir, "server.js");
            _dataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "TrackForge"
            );
            _localStateDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "TrackForge"
            );
            _webViewProfileDir = Path.Combine(_localStateDir, "WebView2Profile");
            _logPath = Path.Combine(_localStateDir, "server.log");
            _portFile = Path.Combine(_localStateDir, "active-port.txt");
            _notifiedFile = Path.Combine(_localStateDir, "notified-reminders.txt");
        }

        public bool Start()
        {
            if (!File.Exists(_serverScript))
            {
                MessageBox.Show(
                    "TrackForge production build not found at:\n" + _serverScript +
                    "\n\nKeep TrackForge.exe inside the project folder (use the Desktop or Start Menu shortcut to launch it), or run 'npm run build:exe' to rebuild.",
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return false;
            }

            string nodeExe = FindNodeExecutable(_appDir);
            if (string.IsNullOrEmpty(nodeExe))
            {
                MessageBox.Show(
                    "Node.js was not found (checked bundled runtime and system PATH).\n" +
                    "Please install Node.js 24+ (or 22.5+) or re-download the TrackForge Portable ZIP release.",
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return false;
            }

            Directory.CreateDirectory(_dataDir);
            Directory.CreateDirectory(_localStateDir);

            Icon appIcon = ExtractAppIcon();
            SetupTrayIcon(appIcon);

            if (!StartServerProcess(nodeExe))
            {
                Cleanup();
                return false;
            }

            _mainWindow = new TrackForgeWindow(appIcon, _webViewProfileDir, () => _shuttingDown, HandleWebMessage);
            _mainWindow.NavigateTo("http://127.0.0.1:" + _port);

            StartIpcListener();
            StartReminderPolling();
            _mainWindow.ShowAndFocus();
            return true;
        }

        private void HandleWebMessage(string msg)
        {
            if (msg == "TEST_REMINDER")
            {
                SendTestReminder();
            }
            else if (msg == "CHECK_REMINDERS")
            {
                CheckRemindersAsync(true);
            }
        }

        private static Icon ExtractAppIcon()
        {
            try
            {
                return Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            }
            catch
            {
                return SystemIcons.Application;
            }
        }

        private void SetupTrayIcon(Icon exeIcon)
        {
            var menu = new ContextMenuStrip();

            var openItem = new ToolStripMenuItem("Open TrackForge");
            openItem.Font = new Font(openItem.Font, FontStyle.Bold);
            openItem.Click += (s, e) => FocusMainWindow();

            var browserItem = new ToolStripMenuItem("Open in Default Browser");
            browserItem.Click += (s, e) => OpenInDefaultBrowser();

            var dataItem = new ToolStripMenuItem("Open Data Folder");
            dataItem.Click += (s, e) =>
            {
                try { Process.Start("explorer.exe", _dataDir); } catch { }
            };

            var shortcutsMenu = new ToolStripMenuItem("Shortcuts");
            var createShortcutsItem = new ToolStripMenuItem("Create Desktop & Start Menu Shortcuts");
            createShortcutsItem.Click += (s, e) => CreateShortcuts();
            var removeShortcutsItem = new ToolStripMenuItem("Remove Desktop & Start Menu Shortcuts");
            removeShortcutsItem.Click += (s, e) => RemoveShortcuts();
            shortcutsMenu.DropDownItems.Add(createShortcutsItem);
            shortcutsMenu.DropDownItems.Add(removeShortcutsItem);

            var checkRemindersItem = new ToolStripMenuItem("Check Deadlines Now");
            checkRemindersItem.Click += (s, e) => CheckRemindersAsync(true);

            var testReminderItem = new ToolStripMenuItem("Send Test Reminder");
            testReminderItem.Click += (s, e) => SendTestReminder();

            var restartItem = new ToolStripMenuItem("Restart Local Server");
            restartItem.Click += (s, e) => RestartServer();

            var quitItem = new ToolStripMenuItem("Quit TrackForge");
            quitItem.Click += (s, e) => QuitApplication();

            menu.Items.Add(openItem);
            menu.Items.Add(browserItem);
            menu.Items.Add(dataItem);
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(checkRemindersItem);
            menu.Items.Add(testReminderItem);
            if (!IsRunningPackagedMsix())
            {
                menu.Items.Add(shortcutsMenu);
            }
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add(restartItem);
            menu.Items.Add(quitItem);

            _trayIcon = new NotifyIcon
            {
                Icon = exeIcon ?? SystemIcons.Application,
                Text = "TrackForge — Starting...",
                ContextMenuStrip = menu,
                Visible = true
            };

            _trayIcon.DoubleClick += (s, e) => FocusMainWindow();
            _trayIcon.BalloonTipClicked += (s, e) => OpenLastReminderTarget();
        }

        private void StartReminderPolling()
        {
            _reminderTimer = new System.Windows.Forms.Timer();
            // First check 12s after startup, then every 4 hours
            _reminderTimer.Interval = 12000;
            _reminderTimer.Tick += (s, e) =>
            {
                if (!_firstReminderDone)
                {
                    _firstReminderDone = true;
                    _reminderTimer.Interval = 4 * 60 * 60 * 1000;
                }
                CheckRemindersAsync(false);
            };
            _reminderTimer.Start();
        }

        private void SendTestReminder()
        {
            _lastReminderUrl = "http://127.0.0.1:" + _port + "/deadlines";
            ShowTrayBalloon(
                "TrackForge Reminders Active",
                "You'll be alerted here when hackathon deadlines or job OAs/interviews are due. Click to open Deadlines.",
                ToolTipIcon.Info
            );
        }

        private void CheckRemindersAsync(bool manualTrigger)
        {
            if (_shuttingDown || _port <= 0) return;

            ThreadPool.QueueUserWorkItem(_ =>
            {
                try
                {
                    string url = "http://127.0.0.1:" + _port + "/api/reminders";
                    var req = (HttpWebRequest)WebRequest.Create(url);
                    req.Method = "GET";
                    req.Timeout = 5000;

                    string json;
                    using (var resp = (HttpWebResponse)req.GetResponse())
                    using (var reader = new StreamReader(resp.GetResponseStream(), Encoding.UTF8))
                    {
                        json = reader.ReadToEnd();
                    }

                    var serializer = new JavaScriptSerializer();
                    var root = serializer.DeserializeObject(json) as Dictionary<string, object>;
                    if (root == null) return;

                    bool enabled = true;
                    if (root.ContainsKey("settings") && root["settings"] is Dictionary<string, object>)
                    {
                        var settings = (Dictionary<string, object>)root["settings"];
                        if (settings.ContainsKey("enabled") && settings["enabled"] is bool)
                        {
                            enabled = (bool)settings["enabled"];
                        }
                    }

                    if (!enabled && !manualTrigger) return;

                    var rawList = root.ContainsKey("reminders") ? root["reminders"] as object[] : null;
                    if (rawList == null || rawList.Length == 0)
                    {
                        if (manualTrigger)
                        {
                            _lastReminderUrl = "http://127.0.0.1:" + _port + "/deadlines";
                            ShowTrayBalloon(
                                "TrackForge — All Clear",
                                "No active hackathon deadlines or job OA/interviews due inside your alert window.",
                                ToolTipIcon.Info
                            );
                        }
                        return;
                    }

                    string todayKey = DateTime.Now.ToString("yyyy-MM-dd");
                    HashSet<string> alreadyNotified = LoadNotifiedKeys(todayKey);
                    var freshItems = new List<Dictionary<string, object>>();

                    foreach (object itemObj in rawList)
                    {
                        var item = itemObj as Dictionary<string, object>;
                        if (item == null) continue;
                        string entryId = item.ContainsKey("entryId") ? Convert.ToString(item["entryId"]) : "";
                        if (string.IsNullOrEmpty(entryId)) continue;
                        if (manualTrigger || !alreadyNotified.Contains(entryId))
                        {
                            freshItems.Add(item);
                        }
                    }

                    if (freshItems.Count == 0) return;

                    if (freshItems.Count == 1)
                    {
                        var first = freshItems[0];
                        string entryId = Convert.ToString(first["entryId"]);
                        string title = Convert.ToString(first["title"]);
                        string urgency = Convert.ToString(first["urgencyLabel"]);
                        string entryType = Convert.ToString(first["type"]);
                        string prefix = entryType == "job" ? "Job OA / Interview" : "Hackathon Deadline";

                        _lastReminderUrl = "http://127.0.0.1:" + _port + "/entries/" + entryId;
                        ShowTrayBalloon(
                            prefix + " — " + urgency,
                            title + " (click to open)",
                            ToolTipIcon.Info
                        );
                    }
                    else
                    {
                        var first = freshItems[0];
                        string firstTitle = Convert.ToString(first["title"]);
                        string firstUrgency = Convert.ToString(first["urgencyLabel"]);

                        _lastReminderUrl = "http://127.0.0.1:" + _port + "/deadlines";
                        ShowTrayBalloon(
                            "TrackForge — " + freshItems.Count + " Upcoming Deadlines",
                            firstTitle + " (" + firstUrgency + ") + " + (freshItems.Count - 1) + " more. Click to view schedule.",
                            ToolTipIcon.Info
                        );
                    }

                    foreach (var item in freshItems)
                    {
                        string entryId = Convert.ToString(item["entryId"]);
                        if (!string.IsNullOrEmpty(entryId))
                        {
                            alreadyNotified.Add(entryId);
                        }
                    }
                    SaveNotifiedKeys(todayKey, alreadyNotified);
                }
                catch { }
            });
        }

        private HashSet<string> LoadNotifiedKeys(string todayKey)
        {
            var set = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            try
            {
                if (!File.Exists(_notifiedFile)) return set;
                foreach (string line in File.ReadAllLines(_notifiedFile))
                {
                    int sep = line.IndexOf('|');
                    if (sep <= 0) continue;
                    string day = line.Substring(0, sep);
                    string id = line.Substring(sep + 1).Trim();
                    if (day == todayKey && !string.IsNullOrEmpty(id))
                    {
                        set.Add(id);
                    }
                }
            }
            catch { }
            return set;
        }

        private void SaveNotifiedKeys(string todayKey, HashSet<string> ids)
        {
            try
            {
                var lines = new List<string>();
                foreach (string id in ids)
                {
                    lines.Add(todayKey + "|" + id);
                }
                File.WriteAllLines(_notifiedFile, lines.ToArray());
            }
            catch { }
        }

        private void ShowTrayBalloon(string title, string body, ToolTipIcon icon)
        {
            if (_trayIcon == null || _shuttingDown) return;
            Action show = () =>
            {
                try
                {
                    if (_trayIcon != null)
                    {
                        _trayIcon.BalloonTipTitle = title;
                        _trayIcon.BalloonTipText = body;
                        _trayIcon.BalloonTipIcon = icon;
                        _trayIcon.ShowBalloonTip(8000);
                    }
                }
                catch { }
            };

            if (_mainWindow != null && !_mainWindow.IsDisposed && _mainWindow.InvokeRequired)
            {
                try { _mainWindow.BeginInvoke(show); } catch { }
            }
            else
            {
                show();
            }
        }

        private void OpenLastReminderTarget()
        {
            if (_mainWindow == null || _mainWindow.IsDisposed) return;
            string target = string.IsNullOrEmpty(_lastReminderUrl)
                ? "http://127.0.0.1:" + _port + "/deadlines"
                : _lastReminderUrl;

            Action go = () =>
            {
                _mainWindow.NavigateTo(target);
                _mainWindow.ShowAndFocus();
            };

            if (_mainWindow.InvokeRequired)
            {
                try { _mainWindow.BeginInvoke(go); } catch { }
            }
            else
            {
                go();
            }
        }

        private bool StartServerProcess(string nodeExe)
        {
            _port = PickAvailablePort(PreferredPort);

            try
            {
                File.WriteAllText(_portFile, _port.ToString());
            }
            catch { }

            var psi = new ProcessStartInfo
            {
                FileName = nodeExe,
                Arguments = "\"server.js\"",
                WorkingDirectory = _standaloneDir,
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };

            psi.EnvironmentVariables["PORT"] = _port.ToString();
            psi.EnvironmentVariables["HOSTNAME"] = "127.0.0.1";
            psi.EnvironmentVariables["NODE_ENV"] = "production";
            psi.EnvironmentVariables["TRACKFORGE_DATA_DIR"] = _dataDir;
            LoadDotEnv(_appDir, psi);

            try
            {
                File.WriteAllText(
                    _logPath,
                    string.Format("[{0:u}] Starting TrackForge on 127.0.0.1:{1}\r\n", DateTime.UtcNow, _port)
                );
            }
            catch { }

            _serverProcess = new Process { StartInfo = psi, EnableRaisingEvents = true };
            _serverProcess.OutputDataReceived += (s, e) => AppendLog(e.Data);
            _serverProcess.ErrorDataReceived += (s, e) => AppendLog(e.Data);

            try
            {
                _serverProcess.Start();
                _serverProcess.BeginOutputReadLine();
                _serverProcess.BeginErrorReadLine();
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Failed to start local TrackForge server:\n" + ex.Message,
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return false;
            }

            bool ready = WaitForServerReady(_port, 15000);
            if (!ready)
            {
                MessageBox.Show(
                    "TrackForge server did not become ready in time.\nCheck log: " + _logPath,
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
                return false;
            }

            if (_trayIcon != null)
            {
                _trayIcon.Text = "TrackForge (localhost:" + _port + ")";
            }
            return true;
        }

        private void RestartServer()
        {
            StopServerProcess();
            string nodeExe = FindNodeExecutable(_appDir);
            if (!string.IsNullOrEmpty(nodeExe) && StartServerProcess(nodeExe))
            {
                if (_mainWindow != null && !_mainWindow.IsDisposed)
                {
                    _mainWindow.NavigateTo("http://127.0.0.1:" + _port);
                }
                FocusMainWindow();
            }
        }

        private void CreateShortcuts()
        {
            try
            {
                string exePath = Application.ExecutablePath;
                string[] targets = new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "TrackForge.lnk"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "TrackForge.lnk")
                };

                Type shellType = Type.GetTypeFromProgID("WScript.Shell");
                if (shellType == null)
                {
                    throw new InvalidOperationException("Windows Script Host (WScript.Shell) is unavailable.");
                }

                object shell = Activator.CreateInstance(shellType);
                try
                {
                    foreach (string lnkPath in targets)
                    {
                        object shortcut = shellType.InvokeMember(
                            "CreateShortcut",
                            BindingFlags.InvokeMethod,
                            null,
                            shell,
                            new object[] { lnkPath }
                        );
                        try
                        {
                            Type scType = shortcut.GetType();
                            scType.InvokeMember("TargetPath", BindingFlags.SetProperty, null, shortcut, new object[] { exePath });
                            scType.InvokeMember("WorkingDirectory", BindingFlags.SetProperty, null, shortcut, new object[] { _appDir });
                            scType.InvokeMember("IconLocation", BindingFlags.SetProperty, null, shortcut, new object[] { exePath + ",0" });
                            scType.InvokeMember("Description", BindingFlags.SetProperty, null, shortcut, new object[] { "TrackForge — Personal Hackathon & Job Tracker" });
                            scType.InvokeMember("Save", BindingFlags.InvokeMethod, null, shortcut, null);
                        }
                        finally
                        {
                            if (shortcut != null && Marshal.IsComObject(shortcut))
                            {
                                Marshal.FinalReleaseComObject(shortcut);
                            }
                        }
                    }
                }
                finally
                {
                    if (shell != null && Marshal.IsComObject(shell))
                    {
                        Marshal.FinalReleaseComObject(shell);
                    }
                }

                MessageBox.Show(
                    "Created TrackForge shortcuts on your Desktop and in the Start Menu.",
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Could not create shortcuts:\n" + ex.Message,
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }

        private void RemoveShortcuts()
        {
            try
            {
                string[] targets = new[]
                {
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "TrackForge.lnk"),
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "TrackForge.lnk")
                };

                int removed = 0;
                foreach (string lnkPath in targets)
                {
                    if (File.Exists(lnkPath))
                    {
                        File.Delete(lnkPath);
                        removed++;
                    }
                }

                MessageBox.Show(
                    removed > 0
                        ? "Removed TrackForge shortcuts from your Desktop and Start Menu."
                        : "No TrackForge shortcuts were found on your Desktop or Start Menu.",
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information
                );
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    "Could not remove shortcuts:\n" + ex.Message,
                    "TrackForge",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error
                );
            }
        }

        private void StartIpcListener()
        {
            _ipcThread = new Thread(() =>
            {
                while (!_shuttingDown)
                {
                    try
                    {
                        using (var server = new NamedPipeServerStream(PipeName, PipeDirection.In))
                        {
                            server.WaitForConnection();
                            if (_shuttingDown) break;
                            byte[] buffer = new byte[64];
                            int read = server.Read(buffer, 0, buffer.Length);
                            string cmd = Encoding.UTF8.GetString(buffer, 0, read).Trim();
                            if (cmd == "OPEN")
                            {
                                FocusMainWindow();
                            }
                        }
                    }
                    catch
                    {
                        if (!_shuttingDown) Thread.Sleep(250);
                    }
                }
            });
            _ipcThread.IsBackground = true;
            _ipcThread.Start();
        }

        private void FocusMainWindow()
        {
            if (_mainWindow == null || _mainWindow.IsDisposed) return;

            if (_mainWindow.InvokeRequired)
            {
                try
                {
                    _mainWindow.BeginInvoke((Action)(() => _mainWindow.ShowAndFocus()));
                }
                catch { }
            }
            else
            {
                _mainWindow.ShowAndFocus();
            }
        }

        private void OpenInDefaultBrowser()
        {
            if (_port <= 0) return;
            try
            {
                Process.Start(new ProcessStartInfo("http://127.0.0.1:" + _port) { UseShellExecute = true });
            }
            catch { }
        }

        private static bool IsRunningPackagedMsix()
        {
            try
            {
                string exePath = Application.ExecutablePath ?? "";
                return exePath.IndexOf(@"\WindowsApps\", StringComparison.OrdinalIgnoreCase) >= 0;
            }
            catch
            {
                return false;
            }
        }

        private static string FindNodeExecutable(string appDir)
        {
            if (!string.IsNullOrEmpty(appDir))
            {
                string[] bundledCandidates = new[]
                {
                    Path.Combine(appDir, "runtime", "node", "node.exe"),
                    Path.Combine(appDir, "launcher", "runtime", "node", "node.exe")
                };
                foreach (string candidate in bundledCandidates)
                {
                    if (File.Exists(candidate)) return candidate;
                }
            }

            string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
            foreach (string dir in pathEnv.Split(';'))
            {
                if (string.IsNullOrWhiteSpace(dir)) continue;
                try
                {
                    string candidate = Path.Combine(dir.Trim(), "node.exe");
                    if (File.Exists(candidate)) return candidate;
                }
                catch { }
            }

            string[] fallbacks = new[]
            {
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"nodejs\node.exe"),
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\nodejs\node.exe")
            };

            foreach (string f in fallbacks)
            {
                if (File.Exists(f)) return f;
            }
            return null;
        }

        private static int PickAvailablePort(int preferred)
        {
            if (IsPortAvailable(preferred)) return preferred;

            TcpListener listener = new TcpListener(IPAddress.Loopback, 0);
            listener.Start();
            int freePort = ((IPEndPoint)listener.LocalEndpoint).Port;
            listener.Stop();
            return freePort;
        }

        private static bool IsPortAvailable(int port)
        {
            try
            {
                TcpListener listener = new TcpListener(IPAddress.Loopback, port);
                listener.Start();
                listener.Stop();
                return true;
            }
            catch
            {
                return false;
            }
        }

        private bool WaitForServerReady(int port, int timeoutMs)
        {
            var sw = Stopwatch.StartNew();
            string url = "http://127.0.0.1:" + port + "/api/settings";

            while (sw.ElapsedMilliseconds < timeoutMs)
            {
                if (_serverProcess != null && _serverProcess.HasExited)
                {
                    return false;
                }

                try
                {
                    var req = (HttpWebRequest)WebRequest.Create(url);
                    req.Method = "GET";
                    req.Timeout = 1000;
                    using (var resp = (HttpWebResponse)req.GetResponse())
                    {
                        if ((int)resp.StatusCode >= 200 && (int)resp.StatusCode < 500)
                        {
                            return true;
                        }
                    }
                }
                catch
                {
                    Thread.Sleep(150);
                }
            }
            return false;
        }

        private static void LoadDotEnv(string dir, ProcessStartInfo psi)
        {
            string envFile = Path.Combine(dir, ".env.local");
            if (!File.Exists(envFile)) return;
            try
            {
                foreach (string raw in File.ReadAllLines(envFile))
                {
                    string line = raw.Trim();
                    if (string.IsNullOrEmpty(line) || line.StartsWith("#")) continue;
                    int eq = line.IndexOf('=');
                    if (eq <= 0) continue;
                    string key = line.Substring(0, eq).Trim();
                    string val = line.Substring(eq + 1).Trim().Trim('"').Trim('\'');
                    if (!string.IsNullOrEmpty(key))
                    {
                        psi.EnvironmentVariables[key] = val;
                    }
                }
            }
            catch { }
        }

        private void AppendLog(string line)
        {
            if (string.IsNullOrEmpty(line)) return;
            try
            {
                File.AppendAllText(_logPath, line + "\r\n");
            }
            catch { }
        }

        private void StopServerProcess()
        {
            if (_serverProcess == null) return;
            try
            {
                if (!_serverProcess.HasExited)
                {
                    int pid = _serverProcess.Id;
                    try
                    {
                        var killer = Process.Start(new ProcessStartInfo
                        {
                            FileName = "taskkill.exe",
                            Arguments = "/PID " + pid + " /T /F",
                            CreateNoWindow = true,
                            UseShellExecute = false
                        });
                        if (killer != null) killer.WaitForExit(3000);
                    }
                    catch
                    {
                        try { _serverProcess.Kill(); } catch { }
                    }
                }
            }
            catch { }
            finally
            {
                try { _serverProcess.Dispose(); } catch { }
                _serverProcess = null;
            }
        }

        private void Cleanup()
        {
            _shuttingDown = true;

            if (_reminderTimer != null)
            {
                try
                {
                    _reminderTimer.Stop();
                    _reminderTimer.Dispose();
                }
                catch { }
                _reminderTimer = null;
            }

            if (_mainWindow != null && !_mainWindow.IsDisposed)
            {
                try
                {
                    _mainWindow.Close();
                    _mainWindow.Dispose();
                }
                catch { }
                _mainWindow = null;
            }

            StopServerProcess();
            try { if (File.Exists(_portFile)) File.Delete(_portFile); } catch { }

            if (_trayIcon != null)
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
                _trayIcon = null;
            }
        }

        private void QuitApplication()
        {
            Cleanup();
            ExitThread();
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                Cleanup();
            }
            base.Dispose(disposing);
        }
    }
}
