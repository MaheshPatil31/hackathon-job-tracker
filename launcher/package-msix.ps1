param(
  [string]$Version = "",
  [string]$PackageName = "MaheshPateel.TrackForge-HackathonJobTracker",
  [string]$Publisher = "CN=DCC0D2AC-FB55-4C0B-922D-165143AD3314",
  [string]$PublisherDisplayName = "Mahesh Pateel",
  [string]$DisplayName = "TrackForge - Hackathon & Job Tracker",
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

# Microsoft Store MSIX requires 4-part version with 4th segment = 0 (Major.Minor.Build.0)
$parts = $Version.Split(".")
while ($parts.Count -lt 3) { $parts += "0" }
$msixVersion = "$($parts[0]).$($parts[1]).$($parts[2]).0"

if ([string]::IsNullOrWhiteSpace($OutDir)) {
  $OutDir = Join-Path $projectDir "dist\msix"
}

if (-not $SkipBuild) {
  Write-Host "[1/6] Building TrackForge standalone bundle & TrackForge.exe..." -ForegroundColor Cyan
  & "$PSScriptRoot\build-exe.ps1" -SkipShortcuts
} else {
  Write-Host "[1/6] Skipping build (-SkipBuild)." -ForegroundColor DarkCyan
}

Write-Host "[2/6] Locating Node.js runtime & Windows SDK makeappx.exe..." -ForegroundColor Cyan
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
  throw "Node.js not found on PATH. Install Node.js 24+ to package MSIX."
}
$nodeExe = $nodeCmd.Source
$nodeVer = (& $nodeExe -v).Trim()
Write-Host "  Bundling Node.js $nodeVer from $nodeExe" -ForegroundColor Green

$makeAppx = $null
$makeAppxCmd = Get-Command makeappx.exe -ErrorAction SilentlyContinue
if ($makeAppxCmd) {
  $makeAppx = $makeAppxCmd.Source
} else {
  $kitsRoot = "C:\Program Files (x86)\Windows Kits\10\bin"
  if (Test-Path $kitsRoot) {
    $makeAppx = Get-ChildItem -Path $kitsRoot -Recurse -Filter "makeappx.exe" -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match "\\x64\\makeappx\.exe$" } |
      Sort-Object FullName -Descending |
      Select-Object -First 1 -ExpandProperty FullName
  }
}
if (-not $makeAppx) {
  throw "makeappx.exe not found. Install Windows 10/11 SDK or run this build in GitHub Actions (windows-latest)."
}
Write-Host "  Using makeappx.exe: $makeAppx" -ForegroundColor Green

$stageRoot = Join-Path $OutDir "stage"
$assetsDir = Join-Path $stageRoot "Assets"
$msixName = "TrackForge-v$Version-win-x64.msix"
$msixPath = Join-Path $OutDir $msixName
$storeIconPath = Join-Path $OutDir "StoreListing-300x300.png"

Write-Host "[3/6] Staging MSIX payload at $stageRoot..." -ForegroundColor Cyan
if (Test-Path $stageRoot) { Remove-Item -Recurse -Force $stageRoot }
if (Test-Path $msixPath) { Remove-Item -Force $msixPath }

New-Item -ItemType Directory -Path $stageRoot -Force | Out-Null
New-Item -ItemType Directory -Path $assetsDir -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageRoot "launcher\runtime") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageRoot "runtime\node") -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $stageRoot ".next") -Force | Out-Null

# 1. Native WebView2 launcher
Copy-Item -Force (Join-Path $projectDir "TrackForge.exe") (Join-Path $stageRoot "TrackForge.exe")

# 2. WebView2 runtime DLLs
foreach ($dll in @("Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll")) {
  $srcDll = Join-Path $projectDir "launcher\runtime\$dll"
  if (-not (Test-Path $srcDll)) { throw "Missing WebView2 DLL: $srcDll" }
  Copy-Item -Force $srcDll (Join-Path $stageRoot "launcher\runtime\$dll")
}

# 3. Bundled Node.js runtime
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

# 5. License
$licenseSrc = Join-Path $projectDir "LICENSE"
if (Test-Path $licenseSrc) { Copy-Item -Force $licenseSrc (Join-Path $stageRoot "LICENSE") }

Write-Host "[4/6] Generating Microsoft Store visual assets..." -ForegroundColor Cyan
& "$PSScriptRoot\generate-msix-assets.ps1" -OutDir $assetsDir -StoreListingIconOut $storeIconPath

Write-Host "[5/6] Writing AppxManifest.xml (Version $msixVersion)..." -ForegroundColor Cyan
$escPackageName = [System.Security.SecurityElement]::Escape($PackageName)
$escPublisher = [System.Security.SecurityElement]::Escape($Publisher)
$escPublisherDisplayName = [System.Security.SecurityElement]::Escape($PublisherDisplayName)
$escDisplayName = [System.Security.SecurityElement]::Escape($DisplayName)

$manifestXml = @"
<?xml version="1.0" encoding="utf-8"?>
<Package
  xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
  xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
  xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
  IgnorableNamespaces="uap rescap">

  <Identity
    Name="$escPackageName"
    Publisher="$escPublisher"
    Version="$msixVersion"
    ProcessorArchitecture="x64" />

  <Properties>
    <DisplayName>$escDisplayName</DisplayName>
    <PublisherDisplayName>$escPublisherDisplayName</PublisherDisplayName>
    <Logo>Assets\StoreLogo.png</Logo>
  </Properties>

  <Dependencies>
    <TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0" />
  </Dependencies>

  <Resources>
    <Resource Language="en-us" />
  </Resources>

  <Applications>
    <Application
      Id="TrackForge"
      Executable="TrackForge.exe"
      EntryPoint="Windows.FullTrustApplication">
      <uap:VisualElements
        DisplayName="$escDisplayName"
        Description="Local-first personal Hackathon and Job Application Tracker with hybrid URL/AI extraction."
        BackgroundColor="#0F172A"
        Square150x150Logo="Assets\Square150x150Logo.png"
        Square44x44Logo="Assets\Square44x44Logo.png">
        <uap:DefaultTile
          Wide310x150Logo="Assets\Wide310x150Logo.png"
          Square310x310Logo="Assets\Square310x310Logo.png" />
        <uap:SplashScreen Image="Assets\SplashScreen.png" BackgroundColor="#0F172A" />
      </uap:VisualElements>
    </Application>
  </Applications>

  <Capabilities>
    <Capability Name="internetClient" />
    <rescap:Capability Name="runFullTrust" />
  </Capabilities>
</Package>
"@

$manifestPath = Join-Path $stageRoot "AppxManifest.xml"
[System.IO.File]::WriteAllText($manifestPath, $manifestXml, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "[6/6] Packing MSIX with makeappx.exe..." -ForegroundColor Cyan
& $makeAppx pack /o /d $stageRoot /p $msixPath
if ($LASTEXITCODE -ne 0) {
  throw "makeappx.exe failed with exit code $LASTEXITCODE."
}

$sizeMb = [Math]::Round((Get-Item $msixPath).Length / 1MB, 2)
Write-Host "Done! Created Microsoft Store MSIX package: $msixPath ($sizeMb MB)" -ForegroundColor Green
Write-Host "Store listing icon: $storeIconPath" -ForegroundColor Green
Write-Host "Upload the .msix directly to Microsoft Partner Center (Microsoft signs it automatically on certification)." -ForegroundColor DarkCyan
