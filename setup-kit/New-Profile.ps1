#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$WidgetPath,
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$')][string]$Slug,
    [Parameter(Mandatory)][string]$ProfileDirectory,
    [string]$DisplayName,
    [ValidatePattern('^#[0-9a-fA-F]{6}$')][string]$Accent = '#B8C6FF',
    [string]$CompletionText = 'Zvolte Spustit na TV nebo otevřete aplikaci z nabídky Apps.',
    [string]$LogoPath,
    [string]$CompletionTextEn
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib/Widget.ps1')
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.IO.Compression.FileSystem
$widget = (Resolve-Path -LiteralPath $WidgetPath).Path
$manifest = Read-WidgetManifest -WidgetPath $widget
if (!$DisplayName) { $DisplayName = $manifest.displayName }
if ([string]::IsNullOrWhiteSpace($DisplayName)) { throw 'Zadejte název pomocí -DisplayName.' }

function Write-BrandImages([Drawing.Image]$image, [string]$folder) {
    foreach ($size in 512,256) {
        $bitmap = [Drawing.Bitmap]::new($size,$size)
        try {
            $g = [Drawing.Graphics]::FromImage($bitmap)
            try {
                $g.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $scale = [Math]::Min($size / $image.Width, $size / $image.Height)
                $w = [Math]::Max(1, [int]($image.Width * $scale))
                $h = [Math]::Max(1, [int]($image.Height * $scale))
                $g.DrawImage($image, [Drawing.Rectangle]::new([int](($size-$w)/2),[int](($size-$h)/2),$w,$h))
            } finally { $g.Dispose() }
            if ($size -eq 512) {
                $bitmap.Save((Join-Path $folder 'logo.png'),[Drawing.Imaging.ImageFormat]::Png)
            } else {
                # ICO permits a PNG image. Zero width and height in ICONDIRENTRY mean 256.
                $png = [IO.MemoryStream]::new()
                try {
                    $bitmap.Save($png,[Drawing.Imaging.ImageFormat]::Png)
                    $writer = [IO.BinaryWriter]::new([IO.File]::Create((Join-Path $folder 'app.ico')))
                    try {
                        $writer.Write([byte[]](0,0,1,0,1,0,0,0,0,0,1,0,32,0))
                        $writer.Write([uint32]$png.Length)
                        $writer.Write([uint32]22)
                        $writer.Write($png.ToArray())
                    } finally { $writer.Dispose() }
                } finally { $png.Dispose() }
            }
        } finally { $bitmap.Dispose() }
    }
}

$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ProfileDirectory).TrimEnd('\')
if (Test-Path -LiteralPath $target) { throw 'Vyberte novou složku pro profil.' }
$parent = [IO.Path]::GetDirectoryName($target)
[IO.Directory]::CreateDirectory($parent) | Out-Null
$stage = Join-Path $parent ('tizen-profile-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($stage) | Out-Null
try {
    $archive = $null
    try {
        if ($LogoPath) {
            $stream = [IO.File]::OpenRead((Resolve-Path -LiteralPath $LogoPath).Path)
        } else {
            $archive = [IO.Compression.ZipFile]::OpenRead($widget)
            $entry = if ($manifest.icon) { $archive.GetEntry($manifest.icon) }
            if (!$entry) { throw 'Ikona z manifestu ve WGT chybí. Předejte ji pomocí -LogoPath.' }
            $stream = $entry.Open()
        }
        try {
            $img = [Drawing.Image]::FromStream($stream)
            try { Write-BrandImages $img $stage } finally { $img.Dispose() }
        } finally { $stream.Dispose() }
    } finally { if ($archive) { $archive.Dispose() } }
    $profile = [ordered]@{
        displayName=$DisplayName; slug=$Slug; version=$manifest.version; appId=$manifest.appId
        packageId=$manifest.packageId; minTizen=$manifest.minTizen; accent=$Accent
        completionText=$CompletionText; widgetSha256=$manifest.widgetSha256
        authorCertificateSha256=$manifest.authorCertificateSha256
    }
    if ($CompletionTextEn) { $profile.completionTextEn = $CompletionTextEn }
    [IO.File]::WriteAllText((Join-Path $stage 'profile.json'),($profile | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
    if ([IO.Path]::GetDirectoryName($stage) -ne $parent -or [IO.Path]::GetDirectoryName($target) -ne $parent) {
        throw 'Cesta nového profilu je neplatná.'
    }
    [IO.Directory]::Move($stage,$target)
    Write-Output (Join-Path $target 'profile.json')
} finally {
    if ([IO.Path]::GetDirectoryName($stage) -eq $parent -and (Test-Path -LiteralPath $stage)) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
