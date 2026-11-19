Add-Type -AssemblyName System.Drawing

$assetRoot = $PSScriptRoot
$sourceRoot = Join-Path $assetRoot 'source'
$outputRoot = Join-Path $assetRoot 'de-DE\APP_IPHONE_65'
$canvasWidth = 1242
$canvasHeight = 2688

New-Item -ItemType Directory -Path $outputRoot -Force | Out-Null

function New-RoundedPath {
    param(
        [System.Drawing.RectangleF]$Rectangle,
        [single]$Radius
    )

    $diameter = $Radius * 2
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddArc($Rectangle.X, $Rectangle.Y, $diameter, $diameter, 180, 90)
    $path.AddArc($Rectangle.Right - $diameter, $Rectangle.Y, $diameter, $diameter, 270, 90)
    $path.AddArc($Rectangle.Right - $diameter, $Rectangle.Bottom - $diameter, $diameter, $diameter, 0, 90)
    $path.AddArc($Rectangle.X, $Rectangle.Bottom - $diameter, $diameter, $diameter, 90, 90)
    $path.CloseFigure()
    return $path
}

function Draw-CoverImage {
    param(
        [System.Drawing.Graphics]$Graphics,
        [System.Drawing.Image]$Image,
        [System.Drawing.RectangleF]$Destination
    )

    $scale = [Math]::Max($Destination.Width / $Image.Width, $Destination.Height / $Image.Height)
    $sourceWidth = $Destination.Width / $scale
    $sourceHeight = $Destination.Height / $scale
    $sourceX = ($Image.Width - $sourceWidth) / 2
    $sourceY = ($Image.Height - $sourceHeight) / 2
    $source = [System.Drawing.RectangleF]::new($sourceX, $sourceY, $sourceWidth, $sourceHeight)
    $Graphics.DrawImage($Image, $Destination, $source, [System.Drawing.GraphicsUnit]::Pixel)
}

function Draw-AppStoreImage {
    param(
        [string]$ScreenshotPath,
        [string[]]$TitleLines,
        [string]$Subtitle,
        [string]$OutputName
    )

    $background = [System.Drawing.Image]::FromFile((Join-Path $sourceRoot 'smoked-glass-background.png'))
    $wordmark = [System.Drawing.Image]::FromFile((Join-Path $sourceRoot 'zaymax-wordmark.png'))
    $screenshot = [System.Drawing.Image]::FromFile($ScreenshotPath)
    $bitmap = [System.Drawing.Bitmap]::new($canvasWidth, $canvasHeight, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)

    try {
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

        $graphics.Clear([System.Drawing.Color]::FromArgb(255, 5, 5, 5))
        $canvas = [System.Drawing.RectangleF]::new(0, 0, $canvasWidth, $canvasHeight)
        Draw-CoverImage -Graphics $graphics -Image $background -Destination $canvas

        $darkOverlay = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(56, 0, 0, 0))
        $graphics.FillRectangle($darkOverlay, $canvas)
        $darkOverlay.Dispose()

        $wordmarkWidth = 250
        $wordmarkHeight = [single]($wordmark.Height * ($wordmarkWidth / $wordmark.Width))
        $graphics.DrawImage($wordmark, 80, 88, $wordmarkWidth, $wordmarkHeight)

        $titleFont = [System.Drawing.Font]::new('Arial', 82, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
        $subtitleFont = [System.Drawing.Font]::new('Arial', 31, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
        $titleBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 249, 249, 249))
        $subtitleBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 174, 174, 180))

        $titleY = 185
        foreach ($line in $TitleLines) {
            $graphics.DrawString($line, $titleFont, $titleBrush, 80, $titleY)
            $titleY += 91
        }

        $graphics.DrawString($Subtitle, $subtitleFont, $subtitleBrush, 84, 408)
        $accentBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(205, 242, 242, 245))
        $graphics.FillRectangle($accentBrush, 84, 472, 72, 4)
        $accentBrush.Dispose()

        $screenRectangle = [System.Drawing.RectangleF]::new(156, 600, 930, 2022)
        for ($layer = 10; $layer -ge 1; $layer--) {
            $spread = $layer * 3
            $shadowRectangle = [System.Drawing.RectangleF]::new(
                $screenRectangle.X - $spread,
                $screenRectangle.Y + 24 - $spread,
                $screenRectangle.Width + ($spread * 2),
                $screenRectangle.Height + ($spread * 2)
            )
            $shadowPath = New-RoundedPath -Rectangle $shadowRectangle -Radius (72 + $spread)
            $shadowBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(7, 0, 0, 0))
            $graphics.FillPath($shadowBrush, $shadowPath)
            $shadowBrush.Dispose()
            $shadowPath.Dispose()
        }

        $screenPath = New-RoundedPath -Rectangle $screenRectangle -Radius 72
        $savedState = $graphics.Save()
        $graphics.SetClip($screenPath)
        $graphics.DrawImage($screenshot, $screenRectangle)
        $graphics.Restore($savedState)

        $borderPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(82, 255, 255, 255), 3)
        $graphics.DrawPath($borderPen, $screenPath)
        $borderPen.Dispose()

        $reflectionPen = [System.Drawing.Pen]::new([System.Drawing.Color]::FromArgb(118, 255, 255, 255), 2)
        $graphics.DrawLine($reflectionPen, 228, 601, 1014, 601)
        $reflectionPen.Dispose()
        $screenPath.Dispose()

        $outputPath = Join-Path $outputRoot $OutputName
        $bitmap.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)

        $titleFont.Dispose()
        $subtitleFont.Dispose()
        $titleBrush.Dispose()
        $subtitleBrush.Dispose()
    }
    finally {
        $graphics.Dispose()
        $bitmap.Dispose()
        $screenshot.Dispose()
        $wordmark.Dispose()
        $background.Dispose()
    }
}

$items = @(
    @{
        Screenshot = Join-Path $sourceRoot 'home.jpeg'
        Title = @('DEIN TRAINING.', 'DEINE REGELN.')
        Subtitle = 'Workouts erstellen. Direkt loslegen.'
        Output = '01-dein-training.png'
    },
    @{
        Screenshot = Join-Path $sourceRoot 'steps.jpeg'
        Title = @('SCHRITTE.', 'KLAR IM BLICK.')
        Subtitle = 'Dein Tag und deine Woche auf einen Blick.'
        Output = '02-schritte-im-blick.png'
    },
    @{
        Screenshot = Join-Path $sourceRoot 'diary.jpeg'
        Title = @('MEHR ALS', 'NUR TRAINING.')
        Subtitle = 'Tagebuch, Trainingstage und BMI.'
        Output = '03-mehr-als-training.png'
    }
)

foreach ($item in $items) {
    Draw-AppStoreImage -ScreenshotPath $item.Screenshot -TitleLines $item.Title -Subtitle $item.Subtitle -OutputName $item.Output
}

Get-ChildItem -LiteralPath $outputRoot -File |
    Select-Object Name, Length |
    Format-Table -AutoSize
