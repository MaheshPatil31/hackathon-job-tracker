param(
  [string]$Version = "",
  [switch]$SkipBuild,
  [string]$OutDir = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectDir = (Resolve-Path "$PSScriptRoot\..").Path
$pkgJson = Get-Content (Join-Path $projectDir "package.json") -Raw | ConvertFrom-Json

if ([string]::IsNullOrWhiteSpace($Version)) {
  $Version = $pkgJson.version
}
$Version = $Version.TrimStart("v")

if ([string]::IsNullOrWhiteSpace($OutDir)) {
  $OutDir = Join-Path $projectDir "dist"
}

if (-not $SkipBuild) {
  Write-Host "[1/5] Building TrackForge standalone bundle & TrackForge.exe..." -ForegroundColor Cyan
  & "$PSScriptRoot\build-exe.ps1" -SkipShortcuts
} else {
  Write-Host "[1/5] Skipping build (-SkipBuild)." -ForegroundColor DarkCyan
}

Write-Host "[2/5] Locating Node.js runtime to bundle..." -ForegroundColor Cyan
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  throw "Node.js not found on PATH. Install Node.js 24+ to package the portable bundle."
}
$nodeExe = $nodeCmd.Source
$nodeVer = (& $nodeExe -v).Trim()
Write-Host "  Bundling Node.js $nodeVer from $nodeExe" -ForegroundColor Green

$stageRoot = Join-Path $OutDir "TrackForge"
$zipName = "TrackForge-v$Version-win-x64.zip"
$zipPath = Join-Path $OutDir $zipName
$shaPath = "$zipPath.sha256"

Write-Host "[3/5] Staging portable folder at $stageRoot..." -ForegroundColor Cyan
if (Test-Path $stageRoot) { Remove-Item -Recurse -Force $stageRoot }
if (Test-Path $zipPath) { Remove-Item -Force $zipPath }
if (Test-Path $shaPath) { Remove-Item -Force $shaPath }

New-Item -ItemType Directory -Path $stageRoot -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageRoot "launcher\runtime") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageRoot "runtime\node") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageRoot ".next") -Force | Out-Null

# 1. Native launcher + signed-Node fallback launcher + icon
Copy-Item -Force (Join-Path $projectDir "TrackForge.exe") (Join-Path $stageRoot "TrackForge.exe")
Copy-Item -Force (Join-Path $PSScriptRoot "start-standalone.mjs") (Join-Path $stageRoot "launcher\start-standalone.mjs")
$icoSrc = Join-Path $PSScriptRoot "trackforge.ico"
if (Test-Path $icoSrc) { Copy-Item -Force $icoSrc (Join-Path $stageRoot "launcher\trackforge.ico") }

# 2. WebView2 runtime DLLs
foreach ($dll in @("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll")) {
  $srcDll = Join-Path $projectDir "launcher\runtime\$dll"
  if (-not (Test-Path $srcDll)) { throw "Missing WebView2 DLL: $srcDll" }
  Copy-Item -Force $srcDll (Join-Path $stageRoot "launcher\runtime\$dll")
}

# 3. Bundled Node.js binary (self-contained on Windows)
Copy-Item -Force $nodeExe (Join-Path $stageRoot "runtime\node\node.exe")

# 4. Next.js standalone server + static assets (scrubbing any local data/env files)
$standaloneSrc = Join-Path $projectDir ".next\standalone"
$standaloneDst = Join-Path $stageRoot ".next\standalone"
if (-not (Test-Path (Join-Path $standaloneSrc "server.js"))) {
  throw "Missing .next\standalone\server.js. Run without -SkipBuild."
}
Copy-Item -Recurse -Force $standaloneSrc $standaloneDst

$leakedData = Join-Path $standaloneDst "data"
if (Test-Path $leakedData) { Remove-Item -Recurse -Force $leakedData }
Get-ChildItem -Path $standaloneDst -Force -Filter ".env*" -ErrorAction SilentlyContinue |
  Where-Object { $_.Name -ne ".env.local.example" } |
  Remove-Item -Force

# 5. License & optional env example
$licenseSrc = Join-Path $projectDir "LICENSE"
if (Test-Path $licenseSrc) { Copy-Item -Force $licenseSrc (Join-Path $stageRoot "LICENSE") }

$envExampleSrc = Join-Path $projectDir ".env.local.example"
if (Test-Path $envExampleSrc) { Copy-Item -Force $envExampleSrc (Join-Path $stageRoot ".env.local.example") }

# 6. Signed-Node fallback launcher & helper scripts for Desktop / Start Menu shortcuts
$browserLauncherCmd = @'
@echo off
setlocal
title TrackForge
set "TF_DIR=%~dp0"
if not exist "%TF_DIR%runtime\node\node.exe" (
  echo Bundled Node.js runtime not found. Please extract the entire TrackForge ZIP first.
  pause
  exit /b 1
)
"%TF_DIR%runtime\node\node.exe" "%TF_DIR%launcher\start-standalone.mjs" %*
if errorlevel 1 pause
'@
Set-Content -Path (Join-Path $stageRoot "Start-TrackForge-Browser.cmd") -Value $browserLauncherCmd -Encoding ASCII

$createShortcutBat = @'
@echo off
setlocal
set "TF_DIR=%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$dir = $env:TF_DIR.TrimEnd('\');" ^
  "$exe = Join-Path $dir 'TrackForge.exe';" ^
  "if (-not (Test-Path $exe)) { Write-Error 'TrackForge.exe not found next to this script.'; exit 1 };" ^
  "$wsh = New-Object -ComObject WScript.Shell;" ^
  "$targets = @((Join-Path ([Environment]::GetFolderPath('Desktop')) 'TrackForge.lnk'), (Join-Path ([Environment]::GetFolderPath('Programs')) 'TrackForge.lnk'));" ^
  "foreach ($t in $targets) { $s = $wsh.CreateShortcut($t); $s.TargetPath = $exe; $s.WorkingDirectory = $dir; $s.IconLocation = \"$exe,0\"; $s.Description = 'TrackForge - Personal Hackathon & Job Tracker'; $s.Save(); Write-Host \"Created: $t\" }"
echo.
echo TrackForge shortcuts created on your Desktop and in the Start Menu.
pause
'@
Set-Content -Path (Join-Path $stageRoot "Create-Desktop-Shortcut.bat") -Value $createShortcutBat -Encoding ASCII

$removeShortcutBat = @'
@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$targets = @((Join-Path ([Environment]::GetFolderPath('Desktop')) 'TrackForge.lnk'), (Join-Path ([Environment]::GetFolderPath('Programs')) 'TrackForge.lnk'));" ^
  "$removed = 0;" ^
  "foreach ($t in $targets) { if (Test-Path $t) { Remove-Item -Force $t; Write-Host \"Removed: $t\"; $removed++ } };" ^
  "if ($removed -eq 0) { Write-Host 'No TrackForge shortcuts found.' }"
echo.
echo Done. You can now delete this folder to uninstall TrackForge.
pause
'@
Set-Content -Path (Join-Path $stageRoot "Remove-Shortcuts.bat") -Value $removeShortcutBat -Encoding ASCII

$quickstartTxt = @"
TrackForge v$Version (Portable Windows Edition)
=============================================

1. INSTALL & RUN (No Node.js installation needed)
   - Extract this entire folder to a permanent location, e.g. C:\Apps\TrackForge
     (Do not run directly from inside the ZIP preview.)
   - Double-click TrackForge.exe to launch.
   - Optional: Double-click Create-Desktop-Shortcut.bat to add Desktop & Start Menu
     shortcuts (or right-click the TrackForge system tray icon -> Shortcuts).

   Note on Windows SmartScreen & Windows 11 Smart App Control:
   - Easiest fix (zero warnings + automatic updates): Install TrackForge from
     the Microsoft Store (signed directly by Microsoft):
     https://apps.microsoft.com/store/detail/9P2707RF0CG8?cid=DevShareMCLPCS
   - SmartScreen ("Windows protected your PC"):
     Click "More info" -> "Run anyway".
   - Windows 11 Smart App Control ("Smart App Control blocked an app that may be unsafe"):
     Smart App Control blocks unsigned .exe files with no "Run anyway" button.
     Do NOT disable Smart App Control. Instead, launch TrackForge using the
     digitally signed Node.js runtime bundled in this folder:
       Option A: Right-click the downloaded ZIP -> Properties -> check "Unblock"
                 before extracting, then double-click Start-TrackForge-Browser.cmd.
       Option B: Open PowerShell inside this TrackForge folder and run:
                 .\runtime\node\node.exe .\launcher\start-standalone.mjs
                 (Optional Desktop/Start Menu shortcut that works with Smart App Control:
                 .\runtime\node\node.exe .\launcher\start-standalone.mjs --create-shortcuts)
     This opens TrackForge in a standalone Edge/Chrome app window with zero
     security settings changed.

2. WHERE YOUR DATA IS STORED
   - Database (entries, statuses, AI settings):
       %APPDATA%\TrackForge\tracker.db
   - App logs & embedded WebView2 browser profile:
       %LOCALAPPDATA%\TrackForge\
   - Shortcuts (if created):
       %USERPROFILE%\Desktop\TrackForge.lnk
       %APPDATA%\Microsoft\Windows\Start Menu\Programs\TrackForge.lnk

   Tip: Right-click the TrackForge tray icon -> "Open Data Folder" to back up
   or copy tracker.db at any time.

3. UNINSTALL
   - Right-click the TrackForge icon in the Windows system tray -> "Quit TrackForge".
   - Run Remove-Shortcuts.bat (if you created shortcuts).
   - Delete this TrackForge folder.
   - Optional (removes all your saved entries & settings permanently):
       Delete %APPDATA%\TrackForge
       Delete %LOCALAPPDATA%\TrackForge

Source & documentation:
https://github.com/MaheshPatil31/hackathon-job-tracker
"@
Set-Content -Path (Join-Path $stageRoot "QUICKSTART.txt") -Value $quickstartTxt -Encoding UTF8

Write-Host "[4/5] Compressing portable archive $zipPath..." -ForegroundColor Cyan
Compress-Archive -Path $stageRoot -DestinationPath $zipPath -CompressionLevel Optimal -Force

Write-Host "[5/5] Generating SHA-256 checksum..." -ForegroundColor Cyan
$hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -Path $shaPath -Value "$hash  $zipName" -Encoding ASCII

$sizeMb = [Math]::Round((Get-Item $zipPath).Length / 1MB, 2)
Write-Host "Done! Created $zipPath ($sizeMb MB)" -ForegroundColor Green
Write-Host "SHA256: $hash" -ForegroundColor Green
