param(
  [string]$OutIco = "$PSScriptRoot\trackforge.ico",
  [string]$OutPng = "$PSScriptRoot\..\src\app\icon.png"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

function New-TrackForgeBitmap([int]$Size) {
  $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  # Rounded square background with slate-to-indigo gradient
  $pad = [float]($Size * 0.06)
  $w = [float]($Size - 2 * $pad)
  $r = [float]($Size * 0.24)
  $d = $r * 2

  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddArc($pad, $pad, $d, $d, 180, 90)
  $path.AddArc($pad + $w - $d, $pad, $d, $d, 270, 90)
  $path.AddArc($pad + $w - $d, $pad + $w - $d, $d, $d, 0, 90)
  $path.AddArc($pad, $pad + $w - $d, $d, $d, 90, 90)
  $path.CloseFigure()

  $rect = New-Object System.Drawing.RectangleF($pad, $pad, $w, $w)
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    $rect,
    [System.Drawing.Color]::FromArgb(255, 15, 23, 42),
    [System.Drawing.Color]::FromArgb(255, 49, 46, 129),
    45.0
  )
  $g.FillPath($bgBrush, $path)

  # Subtle top highlight border
  $penWidth = [Math]::Max(1.0, [float]($Size * 0.025))
  $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(90, 165, 180, 252), $penWidth)
  $g.DrawPath($borderPen, $path)

  # Crisp lightning bolt polygon (matching TrackForge Zap icon)
  $pts = @(
    (New-Object System.Drawing.PointF(([float]($Size * 0.56)), ([float]($Size * 0.19)))),
    (New-Object System.Drawing.PointF(([float]($Size * 0.28)), ([float]($Size * 0.54)))),
    (New-Object System.Drawing.PointF(([float]($Size * 0.49)), ([float]($Size * 0.54)))),
    (New-Object System.Drawing.PointF(([float]($Size * 0.44)), ([float]($Size * 0.82)))),
    (New-Object System.Drawing.PointF(([float]($Size * 0.72)), ([float]($Size * 0.46)))),
    (New-Object System.Drawing.PointF(([float]($Size * 0.51)), ([float]($Size * 0.46))))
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
  $g.Dispose()
  return $bmp
}

# Save 256x256 PNG for Next.js app favicon/icon
$pngDir = Split-Path -Parent $OutPng
if (-not (Test-Path $pngDir)) { New-Item -ItemType Directory -Path $pngDir -Force | Out-Null }
$bmp256 = New-TrackForgeBitmap 256
$bmp256.Save($OutPng, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp256.Dispose()

# Build multi-resolution PNG-compressed .ico (16, 32, 48, 64, 256)
$sizes = @(16, 32, 48, 64, 256)
$pngBlobs = @()
foreach ($sz in $sizes) {
  $b = New-TrackForgeBitmap $sz
  $ms = New-Object System.IO.MemoryStream
  $b.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $pngBlobs += ,($ms.ToArray())
  $ms.Dispose()
  $b.Dispose()
}

$icoDir = Split-Path -Parent $OutIco
if (-not (Test-Path $icoDir)) { New-Item -ItemType Directory -Path $icoDir -Force | Out-Null }

$fs = [System.IO.File]::Open($OutIco, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
$bw = New-Object System.IO.BinaryWriter($fs)

# ICONDIR header
$bw.Write([UInt16]0)             # Reserved
$bw.Write([UInt16]1)             # Type = 1 (ICO)
$bw.Write([UInt16]$sizes.Count)  # Count

$offset = 6 + (16 * $sizes.Count)
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $sz = $sizes[$i]
  $bytes = $pngBlobs[$i]
  $dimByte = if ($sz -ge 256) { [Byte]0 } else { [Byte]$sz }
  $bw.Write($dimByte)            # Width
  $bw.Write($dimByte)            # Height
  $bw.Write([Byte]0)             # ColorCount
  $bw.Write([Byte]0)             # Reserved
  $bw.Write([UInt16]1)           # Planes
  $bw.Write([UInt16]32)          # BitCount
  $bw.Write([UInt32]$bytes.Length)
  $bw.Write([UInt32]$offset)
  $offset += $bytes.Length
}

foreach ($bytes in $pngBlobs) {
  $bw.Write($bytes)
}

$bw.Flush()
$bw.Dispose()
$fs.Dispose()

Write-Output "Generated icon: $OutIco and $OutPng"
