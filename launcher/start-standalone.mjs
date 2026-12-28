import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appDir = path.resolve(__dirname, "..");
const standaloneDir = path.join(appDir, ".next", "standalone");
const serverEntry = path.join(standaloneDir, "server.js");

const isWindows = process.platform === "win32";
const dataDir =
  process.env.TRACKFORGE_DATA_DIR ||
  (isWindows && process.env.APPDATA
    ? path.join(process.env.APPDATA, "TrackForge")
    : path.join(appDir, "data"));
const localDir =
  isWindows && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "TrackForge")
    : path.join(os.tmpdir(), "TrackForge");
const portFile = path.join(localDir, "active-port.txt");
const logPath = path.join(localDir, "server.log");
const edgeProfileDir = path.join(localDir, "EdgeAppProfile");

function loadDotEnv(dir) {
  const envFile = path.join(dir, ".env.local");
  const loaded = {};
  if (!fs.existsSync(envFile)) return loaded;

  try {
    const content = fs.readFileSync(envFile, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      const val = line
        .slice(eq + 1)
        .trim()
        .replace(/^["']|["']$/g, "");
      if (key) loaded[key] = val;
    }
  } catch {
    // Ignore unreadable .env.local
  }
  return loaded;
}

function checkServerAlive(port) {
  return new Promise((resolve) => {
    const req = http.get(
      {
        hostname: "127.0.0.1",
        port,
        path: "/api/settings",
        timeout: 1000,
      },
      (res) => {
        res.resume();
        resolve(res.statusCode >= 200 && res.statusCode < 500);
      }
    );
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });
}

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once("error", () => resolve(false));
    server.listen({ host: "127.0.0.1", port }, () => {
      server.close(() => resolve(true));
    });
  });
}

async function pickAvailablePort(preferred = 3847) {
  if (await isPortAvailable(preferred)) return preferred;

  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once("error", reject);
    server.listen({ host: "127.0.0.1", port: 0 }, () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : preferred;
      server.close(() => resolve(port));
    });
  });
}

function findChromiumBrowser() {
  if (!isWindows) return null;

  const candidates = [
    path.join(process.env["ProgramFiles(x86)"] || "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.ProgramFiles || "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.ProgramFiles || "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env["ProgramFiles(x86)"] || "", "Google", "Chrome", "Application", "chrome.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe"),
  ];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function openTrackForgeWindow(url) {
  const browser = findChromiumBrowser();
  if (browser) {
    try {
      fs.mkdirSync(edgeProfileDir, { recursive: true });
      const child = spawn(
        browser,
        [
          `--app=${url}`,
          `--user-data-dir=${edgeProfileDir}`,
          "--window-size=1280,820",
        ],
        {
          detached: true,
          stdio: "ignore",
          windowsHide: false,
        }
      );
      child.unref();
      return "app-window";
    } catch {
      // Fall back to default browser below
    }
  }

  try {
    if (isWindows) {
      const child = spawn("cmd.exe", ["/c", "start", "", url], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      });
      child.unref();
    } else if (process.platform === "darwin") {
      const child = spawn("open", [url], { detached: true, stdio: "ignore" });
      child.unref();
    } else {
      const child = spawn("xdg-open", [url], { detached: true, stdio: "ignore" });
      child.unref();
    }
  } catch {
    // User can still open the printed URL manually
  }
  return "browser";
}

async function waitForServerReady(port, child, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) return false;
    if (await checkServerAlive(port)) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

async function createBrowserModeShortcuts() {
  if (!isWindows) {
    console.log("Shortcuts are only supported on Windows.");
    return;
  }

  const icoPath = path.join(appDir, "launcher", "trackforge.ico");
  const psScript = [
    "$wsh = New-Object -ComObject WScript.Shell;",
    "$targets = @(",
    "  (Join-Path ([Environment]::GetFolderPath('Desktop')) 'TrackForge.lnk'),",
    "  (Join-Path ([Environment]::GetFolderPath('Programs')) 'TrackForge.lnk')",
    ");",
    "foreach ($t in $targets) {",
    "  $s = $wsh.CreateShortcut($t);",
    "  $s.TargetPath = $env:TF_NODE;",
    "  $s.Arguments = '\"' + $env:TF_SCRIPT + '\"';",
    "  $s.WorkingDirectory = $env:TF_DIR;",
    "  if (Test-Path $env:TF_ICO) { $s.IconLocation = $env:TF_ICO + ',0' };",
    "  $s.Description = 'TrackForge - Personal Hackathon & Job Tracker';",
    "  $s.Save();",
    "  Write-Host ('Created: ' + $t);",
    "}",
  ].join(" ");

  await new Promise((resolve, reject) => {
    const child = spawn("powershell.exe", ["-NoProfile", "-Command", psScript], {
      stdio: "inherit",
      env: {
        ...process.env,
        TF_NODE: process.execPath,
        TF_SCRIPT: __filename,
        TF_DIR: appDir,
        TF_ICO: icoPath,
      },
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`PowerShell exited with code ${code}`));
    });
  });
}

async function main() {
  if (process.argv.includes("--create-shortcuts")) {
    await createBrowserModeShortcuts();
    return;
  }

  if (!fs.existsSync(serverEntry)) {
    console.error("TrackForge standalone server was not found at:");
    console.error("  " + serverEntry);
    console.error("\nMake sure you extracted the entire TrackForge ZIP before running.");
    process.exit(1);
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(localDir, { recursive: true });

  // Reuse already-running TrackForge instance if active
  if (fs.existsSync(portFile)) {
    try {
      const existingPort = Number.parseInt(fs.readFileSync(portFile, "utf8").trim(), 10);
      if (Number.isInteger(existingPort) && existingPort > 0 && (await checkServerAlive(existingPort))) {
        const existingUrl = `http://127.0.0.1:${existingPort}`;
        console.log(`TrackForge is already running at ${existingUrl}`);
        if (process.env.TRACKFORGE_NO_OPEN !== "1") {
          console.log("Opening TrackForge window...");
          openTrackForgeWindow(existingUrl);
        }
        return;
      }
    } catch {
      // Ignore stale port file
    }
  }

  const port = await pickAvailablePort(3847);
  const url = `http://127.0.0.1:${port}`;
  const dotEnv = loadDotEnv(appDir);

  fs.writeFileSync(portFile, String(port), "utf8");
  const logStream = fs.createWriteStream(logPath, { flags: "w" });
  logStream.write(`[${new Date().toISOString()}] Starting TrackForge (Browser Mode) on ${url}\n`);

  console.log("====================================================");
  console.log("  TrackForge - Local Hackathon & Job Tracker");
  console.log("====================================================");
  console.log("Starting local server...");

  const child = spawn(process.execPath, ["server.js"], {
    cwd: standaloneDir,
    env: {
      ...process.env,
      ...dotEnv,
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NODE_ENV: "production",
      TRACKFORGE_DATA_DIR: dataDir,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout?.on("data", (chunk) => logStream.write(chunk));
  child.stderr?.on("data", (chunk) => logStream.write(chunk));

  let shuttingDown = false;
  const cleanup = () => {
    if (shuttingDown) return;
    shuttingDown = true;

    if (child.exitCode === null) {
      try {
        child.kill();
      } catch {
        // Ignore
      }
    }
    try {
      if (fs.existsSync(portFile)) fs.unlinkSync(portFile);
    } catch {
      // Ignore
    }
    try {
      logStream.end();
    } catch {
      // Ignore
    }
  };

  process.on("SIGINT", () => {
    console.log("\nStopping TrackForge...");
    cleanup();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(0);
  });
  process.on("exit", cleanup);

  const ready = await waitForServerReady(port, child, 15000);
  if (!ready) {
    console.error("\nTrackForge server failed to start in time.");
    console.error(`Check log file: ${logPath}`);
    cleanup();
    process.exit(1);
  }

  const mode = process.env.TRACKFORGE_NO_OPEN === "1" ? "headless" : openTrackForgeWindow(url);
  console.log("");
  console.log(`  App URL     : ${url}`);
  console.log(`  Data Folder : ${dataDir}`);
  console.log(
    `  Window Mode : ${
      mode === "app-window"
        ? "Desktop App Window (Edge/Chrome)"
        : mode === "headless"
        ? "Headless (TRACKFORGE_NO_OPEN=1)"
        : "Default Browser"
    }`
  );
  console.log("");
  console.log("  Keep this window open while using TrackForge.");
  console.log("  Press Ctrl+C or close this window to quit.");
  console.log("====================================================");

  child.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(`\nTrackForge server exited unexpectedly (code ${code ?? "unknown"}).`);
      console.error(`Check log file: ${logPath}`);
      cleanup();
      process.exit(code ?? 1);
    }
  });
}

main().catch((err) => {
  console.error("Failed to start TrackForge:", err);
  process.exit(1);
});
