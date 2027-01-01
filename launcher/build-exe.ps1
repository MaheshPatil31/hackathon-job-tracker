param(
  [switch]$SkipShortcuts
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$projectDir = (Resolve-Path "$PSScriptRoot\..").Path
$exePath = Join-Path $projectDir "TrackForge.exe"
$icoPath = Join-Path $PSScriptRoot "trackforge.ico"
$csPath = Join-Path $PSScriptRoot "TrackForgeLauncher.cs"
$runtimeDir = Join-Path $PSScriptRoot "runtime"
$vendorDir = Join-Path $PSScriptRoot "vendor"

Write-Host "[1/6] Generating TrackForge icon & favicon..." -ForegroundColor Cyan
& "$PSScriptRoot\generate-icon.ps1" -OutIco $icoPath -OutPng (Join-Path $projectDir "src\app\icon.png")
Copy-Item -Force $icoPath (Join-Path $projectDir "src\app\favicon.ico")

Write-Host "[2/6] Ensuring Microsoft.Web.WebView2 runtime DLLs..." -ForegroundColor Cyan
$wvCoreDll = Join-Path $runtimeDir "Microsoft.Web.WebView2.Core.dll"
$wvWinFormsDll = Join-Path $runtimeDir "Microsoft.Web.WebView2.WinForms.dll"
$wvLoaderDll = Join-Path $runtimeDir "WebView2Loader.dll"

if (-not ((Test-Path $wvCoreDll) -and (Test-Path $wvWinFormsDll) -and (Test-Path $wvLoaderDll))) {
  New-Item -ItemType Directory -Path $runtimeDir -Force | Out-Null
  New-Item -ItemType Directory -Path $vendorDir -Force | Out-Null

  $nupkgZip = Join-Path $vendorDir "Microsoft.Web.WebView2.zip"
  $extractDir = Join-Path $vendorDir "webview2-extract"

  if (-not (Test-Path $nupkgZip)) {
    Write-Host "  Downloading Microsoft.Web.WebView2 from NuGet..." -ForegroundColor DarkCyan
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -Uri "https://www.nuget.org/api/v2/package/Microsoft.Web.WebView2" -OutFile $nupkgZip -UseBasicParsing
  }

  if (Test-Path $extractDir) { Remove-Item -Recurse -Force $extractDir }
  Expand-Archive -Path $nupkgZip -DestinationPath $extractDir -Force

  $coreSrc = Get-ChildItem -Path (Join-Path $extractDir "lib") -Recurse -Filter "Microsoft.Web.WebView2.Core.dll" |
    Where-Object { $_.FullName -match "net462|net45" } | Select-Object -First 1 -ExpandProperty FullName
  $winFormsSrc = Get-ChildItem -Path (Join-Path $extractDir "lib") -Recurse -Filter "Microsoft.Web.WebView2.WinForms.dll" |
    Where-Object { $_.FullName -match "net462|net45" } | Select-Object -First 1 -ExpandProperty FullName
  $loaderSrc = Join-Path $extractDir "runtimes\win-x64\native\WebView2Loader.dll"

  if (-not ($coreSrc -and $winFormsSrc -and (Test-Path $loaderSrc))) {
    throw "Could not locate required WebView2 net462/win-x64 DLLs inside NuGet package."
  }

  Copy-Item -Force $coreSrc $wvCoreDll
  Copy-Item -Force $winFormsSrc $wvWinFormsDll
  Copy-Item -Force $loaderSrc $wvLoaderDll
  Write-Host "  Prepared WebView2 runtime DLLs in launcher\runtime\" -ForegroundColor Green
}

Write-Host "[3/6] Building Next.js standalone production bundle..." -ForegroundColor Cyan
Push-Location $projectDir
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }
} finally {
  Pop-Location
}

Write-Host "[4/6] Syncing static assets into .next\standalone..." -ForegroundColor Cyan
$standaloneDir = Join-Path $projectDir ".next\standalone"
$standaloneNextDir = Join-Path $standaloneDir ".next"
$staticSrc = Join-Path $projectDir ".next\static"
$staticDst = Join-Path $standaloneNextDir "static"

if (-not (Test-Path $standaloneNextDir)) { New-Item -ItemType Directory -Path $standaloneNextDir -Force | Out-Null }
if (Test-Path $staticDst) { Remove-Item -Recurse -Force $staticDst }
Copy-Item -Recurse -Force $staticSrc $staticDst

$publicSrc = Join-Path $projectDir "public"
$publicDst = Join-Path $standaloneDir "public"
if (Test-Path $publicSrc) {
  if (Test-Path $publicDst) { Remove-Item -Recurse -Force $publicDst }
  Copy-Item -Recurse -Force $publicSrc $publicDst
}

Write-Host "[5/6] Compiling native WebView2 TrackForge.exe..." -ForegroundColor Cyan
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
  $csc = Get-ChildItem "C:\Windows\Microsoft.NET\Framework64" -Recurse -Filter "csc.exe" |
    Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $csc) { throw "Could not locate Windows C# compiler (csc.exe)." }

& $csc /nologo /target:winexe /optimize+ /platform:x64 `
  "/out:$exePath" `
  "/win32icon:$icoPath" `
  /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll `
  "/r:$wvCoreDll" "/r:$wvWinFormsDll" `
  $csPath

if ($LASTEXITCODE -ne 0) { throw "C# compilation failed." }

if (-not $SkipShortcuts) {
  Write-Host "[6/6] Creating Desktop and Start Menu shortcuts..." -ForegroundColor Cyan
  $wsh = New-Object -ComObject WScript.Shell

  $desktopDir = [Environment]::GetFolderPath("Desktop")
  $startMenuDir = [Environment]::GetFolderPath("Programs")

  $targets = @(
    (Join-Path $desktopDir "TrackForge.lnk"),
    (Join-Path $startMenuDir "TrackForge.lnk")
  )

  foreach ($lnkPath in $targets) {
    $shortcut = $wsh.CreateShortcut($lnkPath)
    $shortcut.TargetPath = $exePath
    $shortcut.WorkingDirectory = $projectDir
    $shortcut.IconLocation = "$exePath,0"
    $shortcut.Description = "TrackForge — Personal Hackathon & Job Tracker"
    $shortcut.Save()
    Write-Host "  Created shortcut: $lnkPath" -ForegroundColor Green
  }
}

Write-Host "Done! Native WebView2 TrackForge.exe ready at: $exePath" -ForegroundColor Green
