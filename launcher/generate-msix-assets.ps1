param(
  [string]$OutDir = "$PSScriptRoot\msix-assets",
  [string]$StoreListingIconOut = ""
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

if (-not (Test-Path $OutDir)) {
  New-Item -ItemType Directory -Path $OutDir -Force | Out-Null
}

function Draw-TrackForgeBadge([System.Drawing.Graphics]$g, [float]$x, [float]$y, [float]$Size) {
  $pad = [float]($Size * 0.06)
  $w = [float]($Size - 2 * $pad)
  $r = [float]($Size * 0.24)
  $d = $r * 2

  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc($x + $pad, $y + $pad, $d, $d, 180, 90)
  $path.AddArc($x + $pad + $w - $d, $y + $pad, $d, $d, 270, 90)
  $path.AddArc($x + $pad + $w - $d, $y + $pad + $w - $d, $d, $d, 0, 90)
  $path.AddArc($x + $pad, $y + $pad + $w - $d, $d, $d, 90, 90)
  $path.CloseFigure()

  $rect = New-Object System.Drawing.RectangleF(($x + $pad), ($y + $pad), $w, $w)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 15, 23, 42),
    [System.Drawing.Color]::FromArgb(255, 49, 46, 129),
    45.0
  )
  $g.FillPath($bgBrush, $path)

  $penWidth = [Math]::Max(1.0, [float]($Size * 0.025))
  $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(90, 165, 180, 252), $penWidth)
  $g.DrawPath($borderPen, $path)

  $pts = @(
    (New-Object System.Drawing.PointF(($x + [float]($Size * 0.56)), ($y + [float]($Size * 0.19)))),
    (New-Object System.Drawing.PointF(($x + [float]($Size * 0.28)), ($y + [float]($Size * 0.54)))),
    (New-Object System.Drawing.PointF(($x + [float]($Size * 0.49)), ($y + [float]($Size * 0.54)))),
    (New-Object System.Drawing.PointF(($x + [float]($Size * 0.44)), ($y + [float]($Size * 0.82)))),
    (New-Object System.Drawing.PointF(($x + [float]($Size * 0.72)), ($y + [float]($Size * 0.46)))),
    (New-Object System.Drawing.PointF(($x + [float]($Size * 0.51)), ($y + [float]($Size * 0.46))))
  )

  $boltBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 253, 224, 71),
    [System.Drawing.Color]::FromArgb(255, 245, 158, 11),
    90.0
  )
  $g.FillPolygon($boltBrush, $pts)

  $boltBrush.Dispose()
  $borderPen.Dispose()
  $bgBrush.Dispose()
  $path.Dispose()
}

function Save-SquareAsset([string]$FileName, [int]$Size, [float]$BadgeScale = 0.88, [bool]$FillBg = $false) {
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

  if ($FillBg) {
    $g.Clear([System.Drawing.Color]::FromArgb(255, 15, 23, 42))
  } else {
    $g.Clear([System.Drawing.Color]::Transparent)
  }

  $badgeSize = [float]($Size * $BadgeScale)
  $offset = [float](($Size - $badgeSize) / 2.0)
  Draw-TrackForgeBadge $g $offset $offset $badgeSize

  $outPath = Join-Path $OutDir $FileName
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

function Save-WideAsset([string]$FileName, [int]$Width, [int]$Height) {
  $bmp = New-Object System.Drawing.Bitmap($Width, $Height, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(255, 15, 23, 42))

  $badgeSize = [float]([Math]::Min($Width, $Height) * 0.62)
  $x = [float](($Width - $badgeSize) / 2.0)
  $y = [float](($Height - $badgeSize) / 2.0)
  Draw-TrackForgeBadge $g $x $y $badgeSize

  $outPath = Join-Path $OutDir $FileName
  $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

# Unqualified base visual assets (no resources.pri required by makeappx.exe / Store)
Save-SquareAsset "StoreLogo.png" 50 1.0 $false
Save-SquareAsset "Square44x44Logo.png" 44 1.0 $false
Save-SquareAsset "Square150x150Logo.png" 150 0.72 $false
Save-SquareAsset "Square310x310Logo.png" 310 0.60 $false
Save-WideAsset "Wide310x150Logo.png" 310 150
Save-WideAsset "SplashScreen.png" 620 300

# Optional 300x300 Store listing icon for Partner Center upload (kept outside MSIX payload)
if (-not [string]::IsNullOrWhiteSpace($StoreListingIconOut)) {
  $listingDir = Split-Path -Parent $StoreListingIconOut
  if ($listingDir -and -not (Test-Path $listingDir)) {
    New-Item -ItemType Directory -Path $listingDir -Force | Out-Null
  }
  $bmp = New-Object System.Drawing.Bitmap(300, 300, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::FromArgb(255, 15, 23, 42))
  Draw-TrackForgeBadge $g 30 30 240
  $bmp.Save($StoreListingIconOut, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

Write-Host "Generated MSIX visual assets in $OutDir" -ForegroundColor Green
