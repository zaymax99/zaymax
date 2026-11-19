# Deterministic layout based on the existing ZAYMAX Store template.
# Original screenshot pixels are cropped/scaled, never redrawn or retouched.
# Source files remain at their user-provided location; private diary data is not copied.
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$assetRoot = $PSScriptRoot
$outputRoot = Join-Path $assetRoot 'de-DE/APP_IPHONE_65'
$sourceRoot = 'C:/Users/zayko/Downloads/WhatsApp Unknown 2026-09-29 at 01.15.16'
$oldDesignRoot = Join-Path $assetRoot '../1.0.2/source'
$canvasWidth = 1242
$canvasHeight = 2688
New-Item -ItemType Directory -Path $outputRoot -Force | Out-Null

function New-RoundedPath([System.Drawing.RectangleF]$Rect, [single]$Radius) {
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $d = $Radius * 2
    $path.AddArc($Rect.X, $Rect.Y, $d, $d, 180, 90)
    $path.AddArc($Rect.Right - $d, $Rect.Y, $d, $d, 270, 90)
    $path.AddArc($Rect.Right - $d, $Rect.Bottom - $d, $d, $d, 0, 90)
    $path.AddArc($Rect.X, $Rect.Bottom - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    return $path
}

function Draw-Text($Graphics, [string]$Text, [single]$X, [single]$Y, [single]$Size, [string]$Color, [switch]$Bold) {
    $style = if ($Bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
    $font = [System.Drawing.Font]::new('Arial', $Size, $style, [System.Drawing.GraphicsUnit]::Pixel)
    $brush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($Color))
    $format = [System.Drawing.StringFormat]::GenericTypographic.Clone()
    try { $Graphics.DrawString($Text, $font, $brush, $X, $Y, $format) }
    finally { $format.Dispose(); $brush.Dispose(); $font.Dispose() }
}

function Draw-Screenshot($Graphics, $Image, [System.Drawing.RectangleF]$Source, [single]$X, [single]$Y, [single]$Width, [single]$Radius = 44) {
    # Same factor for both axes: no distortion. Clipping is confined to the frame corners.
    $height = $Source.Height * $Width / $Source.Width
    $rect = [System.Drawing.RectangleF]::new($X, $Y, $Width, $height)
    for ($i=9; $i -ge 1; $i--) {
        $spread = $i * 2
        $shadow = New-RoundedPath ([System.Drawing.RectangleF]::new($X-$spread, $Y+12-$spread, $Width+2*$spread, $height+2*$spread)) ($Radius+$spread)
        $brush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(8,0,0,0))
        $Graphics.FillPath($brush,$shadow)
        $brush.Dispose(); $shadow.Dispose()
    }
    $path = New-RoundedPath $rect $Radius
    $state = $Graphics.Save()
    try { $Graphics.SetClip($path); $Graphics.DrawImage($Image, $rect, $Source, [System.Drawing.GraphicsUnit]::Pixel) }
    finally { $Graphics.Restore($state) }
    $border = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(62,255,255,255), 1.5)
    $Graphics.DrawPath($border,$path)
    $border.Dispose(); $path.Dispose()
}

$items = @(
    @{ File='WhatsApp Image 2026-09-29 at 01.14.57.jpeg'; Output='01-dein-training.png'; Title=@('Dein Training.','Dein Rhythmus.'); Subtitle='Eigene Pläne. Schnell startklar.'; Crop=@(0,108,736,1290); Width=1040; Top=590; Footer='Planen. Starten. Dranbleiben.' },
    @{ File='WhatsApp Image 2026-09-29 at 01.14.58.jpeg'; Output='02-jeder-satz.png'; Title=@('Jeder Satz.','Im Fokus.'); Subtitle='Werte eintragen. Sätze abhaken. Pause im Blick.'; Crop=@(0,108,736,1444); Width=990; Top=570; Footer='' },
    @{ File='WhatsApp Image 2026-09-29 at 01.14.58 (1).jpeg'; Output='03-dein-fortschritt.png'; Title=@('Dein Fortschritt.','Auf einen Blick.'); Subtitle='Historie. Bestleistungen. Entwicklung.'; Crop=@(0,108,736,1415); Width=1010; Top=580; Footer='' },
    @{ File='WhatsApp Image 2026-09-29 at 01.14.57 (1).jpeg'; Output='04-dein-tagebuch.png'; Title=@('Deine Woche.','Dein Tagebuch.'); Subtitle='Trainingstage planen. Gedanken festhalten.'; Diary=$true; Footer='Deine Routine. Deine Notizen.' }
)

$number = 0
foreach ($item in $items) {
    $number++
    $image = [System.Drawing.Image]::FromFile((Join-Path $sourceRoot $item.File))
    if ($image.Width -ne 736 -or $image.Height -ne 1600) { $image.Dispose(); throw 'Source size changed; review crop coordinates first.' }
    $background = [System.Drawing.Image]::FromFile((Join-Path $oldDesignRoot 'smoked-glass-background.png'))
    $wordmark = [System.Drawing.Image]::FromFile((Join-Path $oldDesignRoot 'zaymax-wordmark.png'))
    # Opaque RGB is deliberate: Apple does not accept an alpha channel here.
    $bitmap = [System.Drawing.Bitmap]::new($canvasWidth,$canvasHeight,[System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    try {
        $graphics.Clear([System.Drawing.Color]::FromArgb(7,7,7))
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
        $graphics.DrawImage($background,0,0,$canvasWidth,$canvasHeight)
        $veil = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(150,7,7,7))
        $graphics.FillRectangle($veil,0,0,$canvasWidth,$canvasHeight); $veil.Dispose()
        $wordmarkWidth = 270
        $graphics.DrawImage($wordmark,[single]96,[single]84,[single]$wordmarkWidth,[single]($wordmark.Height*$wordmarkWidth/$wordmark.Width))
        $gold = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(183,159,109))
        $graphics.FillRectangle($gold,98,172,60,3)
        Draw-Text $graphics $item.Title[0] 92 218 90 '#F5F5F7' -Bold
        Draw-Text $graphics $item.Title[1] 92 320 90 '#F5F5F7' -Bold
        Draw-Text $graphics $item.Subtitle 96 450 35 '#A6A6AD'

        if ($item.Diary) {
            Draw-Text $graphics 'FÜR DEINE ROUTINE' 110 645 24 '#B79F6D'
            # The source's BMI/body/birthday section ends at y=879.
            # Only the entire training-week card and a note-entry detail are used.
            Draw-Screenshot $graphics $image ([System.Drawing.RectangleF]::new(26,899,684,369)) 108 708 1026 44
            Draw-Text $graphics 'FÜR DEINE GEDANKEN' 110 1375 24 '#B79F6D'
            Draw-Screenshot $graphics $image ([System.Drawing.RectangleF]::new(27,1285,682,161)) 108 1438 1026 38
            Draw-Text $graphics 'Trainingstage festlegen.' 108 1870 46 '#F5F5F7'
            Draw-Text $graphics 'Gedanken aufschreiben.' 108 1944 46 '#F5F5F7'
            Draw-Text $graphics 'Eine Notiz im Sperrbildschirm.' 108 2018 46 '#F5F5F7'
            Draw-Text $graphics 'Lokal gespeichert. Für dich.' 110 2160 32 '#A6A6AD'
        } else {
            $source = [System.Drawing.RectangleF]::new($item.Crop[0],$item.Crop[1],$item.Crop[2],$item.Crop[3])
            Draw-Screenshot $graphics $image $source (($canvasWidth-$item.Width)/2) $item.Top $item.Width 54
        }
        if ($item.Footer) { Draw-Text $graphics $item.Footer 108 2450 30 '#A6A6AD' }
        Draw-Text $graphics 'ZAYMAX' 96 2587 23 '#87878D'
        Draw-Text $graphics ('{0:00} / 04' -f $number) 1014 2584 26 '#A6A6AD'
        $graphics.FillRectangle($gold,1116,2599,30,2); $gold.Dispose()
        $bitmap.Save((Join-Path $outputRoot $item.Output),[System.Drawing.Imaging.ImageFormat]::Png)
    } finally { $graphics.Dispose();$bitmap.Dispose();$image.Dispose();$background.Dispose();$wordmark.Dispose() }
}

# Compact review sheet; not an App Store upload asset.
$sheet = [System.Drawing.Bitmap]::new(1282,739,[System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$sg = [System.Drawing.Graphics]::FromImage($sheet)
try {
    $sg.Clear([System.Drawing.Color]::FromArgb(25,25,27))
    $sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $index = 0
    foreach ($item in $items) {
        $tile = [System.Drawing.Image]::FromFile((Join-Path $outputRoot $item.Output))
        try { $sg.DrawImage($tile,(16+$index*316),16,302,654); Draw-Text $sg ('{0:00}' -f ($index+1)) (16+$index*316) 692 22 '#CCCCD2' }
        finally { $tile.Dispose() }
        $index++
    }
    $sheet.Save((Join-Path $assetRoot 'screenshots-review.jpg'),[System.Drawing.Imaging.ImageFormat]::Jpeg)
} finally { $sg.Dispose();$sheet.Dispose() }
Get-ChildItem -LiteralPath $outputRoot -File | Select-Object Name,Length
