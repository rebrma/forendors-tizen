#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Profile,
    [Parameter(Mandatory)][string]$WidgetPath,
    [Parameter(Mandatory)][string]$OutputDirectory,
    [string]$BuildDirectory = [IO.Path]::GetTempPath()
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib/Widget.ps1')
$profilePath = (Resolve-Path -LiteralPath $Profile).Path
$profileDir = [IO.Path]::GetDirectoryName($profilePath)
$config = Get-Content -Raw -Encoding UTF8 -LiteralPath $profilePath | ConvertFrom-Json
foreach ($key in 'displayName','slug','version','appId','packageId','minTizen','accent','completionText','widgetSha256') {
    if ($config.$key -isnot [string] -or [string]::IsNullOrWhiteSpace($config.$key)) { throw "Required profile string: $key" }
}
if ($config.slug -cnotmatch '^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$' -or
    $config.slug -match '^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(\.|$)' -or $config.slug.EndsWith('.')) { throw 'Invalid Windows file slug.' }
if ($config.version -notmatch '^\d{1,3}\.\d{1,3}\.\d{1,5}$' -or [version]$config.version -gt [version]'255.255.65535' -or
    [version]::Parse($config.version).Minor -gt 255 -or [version]::Parse($config.version).Build -gt 65535) { throw 'Invalid widget version.' }
if ($config.minTizen -notmatch '^\d{1,3}\.\d{1,3}(?:\.\d{1,3})?$') { throw 'Invalid minimum Tizen version.' }
if ($config.packageId -notmatch '^[a-zA-Z0-9][a-zA-Z0-9._-]*$' -or $config.appId -notmatch '^[a-zA-Z0-9][a-zA-Z0-9._-]*$') { throw 'Invalid Tizen identity.' }
if ($config.accent -notmatch '^#[a-fA-F0-9]{6}$') { throw 'Accent must use #RRGGBB.' }
if ($config.widgetSha256 -notmatch '^[a-fA-F0-9]{64}$') { throw 'Invalid WGT SHA-256.' }
$completionEn = $config.PSObject.Properties['completionTextEn']
if ($completionEn -and ($completionEn.Value -isnot [string] -or [string]::IsNullOrWhiteSpace($completionEn.Value))) {
    throw 'Optional completionTextEn must be a non-empty string.'
}
$authorPin = $config.PSObject.Properties['authorCertificateSha256']
if ($authorPin -and $authorPin.Value -notmatch '^[a-fA-F0-9]{64}$') { throw 'Invalid author certificate SHA-256.' }

$widget = (Resolve-Path -LiteralPath $WidgetPath).Path
$info = Read-WidgetManifest $widget
foreach ($key in 'version','minTizen','appId','packageId') {
    if ($info.$key -cne $config.$key) { throw "Widget does not match profile field $key." }
}
if ($info.widgetSha256 -ne $config.widgetSha256 -or ($authorPin -and $authorPin.Value -ne $info.authorCertificateSha256)) {
    throw 'Widget SHA-256 or author certificate does not match the profile.'
}
foreach ($asset in 'logo.png','app.ico') {
    if (!(Test-Path -LiteralPath (Join-Path $profileDir $asset) -PathType Leaf)) { throw "Missing profile asset: $asset" }
}

$source = Join-Path $PSScriptRoot 'src'
$base = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($BuildDirectory)
$output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
$stage = Join-Path $base ('TizenSetup-' + [Guid]::NewGuid().ToString('N'))
$brand = Join-Path $stage 'Brand'
$publish = Join-Path $stage 'publish'
$finalName = $config.slug + '-' + $config.version + '-Setup.exe'
[IO.Directory]::CreateDirectory($brand) | Out-Null
$pending = $null
try {
    # All builds have their own compiler inputs, assets, NuGet intermediates and report.
    foreach ($item in (Get-ChildItem -LiteralPath $source)) {
        if ($item.PSIsContainer -and $item.Name -notin 'Assets','docs') { continue }
        if (!$item.PSIsContainer -and $item.Extension -ne '.cs' -and
            $item.Name -notin 'TizenSetupKit.csproj','global.json','packages.lock.json','THIRD-PARTY.txt') { continue }
        Copy-Item -LiteralPath $item.FullName -Destination $stage -Recurse
    }
    foreach ($asset in 'logo.png','app.ico','install.png','completion.png','install.en.png','completion.en.png') {
        $path = Join-Path $profileDir $asset
        if (Test-Path -LiteralPath $path -PathType Leaf) { Copy-Item -LiteralPath $path -Destination $brand }
    }
    [IO.File]::Copy($widget,(Join-Path $brand 'package.wgt'))
    $public = [ordered]@{}
    foreach ($key in 'displayName','slug','version','appId','packageId','minTizen','accent','completionText','widgetSha256') {
        $public[$key] = $config.$key
    }
    if ($completionEn) { $public.completionTextEn = $completionEn.Value }
    if ($authorPin) { $public.authorCertificateSha256 = $authorPin.Value }
    [IO.File]::WriteAllText((Join-Path $brand 'app.json'), ($public | ConvertTo-Json), [Text.UTF8Encoding]::new($false))
    # A C# string literal keeps arbitrary product names out of the MSBuild evaluator.
    $literal = -join ($config.displayName.ToCharArray() | ForEach-Object { '\u' + ([int]$_).ToString('X4') })
    $product = '[assembly: System.Reflection.AssemblyProductAttribute("' + $literal + '")]'
    [IO.File]::WriteAllText((Join-Path $brand 'Product.cs'),$product)
    $props = '<Project><PropertyGroup><SetupVersion>' + $config.version + '</SetupVersion></PropertyGroup></Project>'
    Set-Content -LiteralPath (Join-Path $brand 'Build.props') -Value $props -Encoding UTF8
    Push-Location -LiteralPath $stage
    try {
        $project = 'TizenSetupKit.csproj'
        & dotnet restore $project --locked-mode --source https://api.nuget.org/v3/index.json
        if ($LASTEXITCODE) { throw 'Locked restore failed.' }
        & dotnet publish $project --no-restore -c Release -o $publish
        if ($LASTEXITCODE) { throw 'Publishing failed.' }
    } finally { Pop-Location }

    $exe = Join-Path $publish 'TizenSetup.exe'
    foreach ($language in "cs","en") {
        $report = Join-Path $stage ("self-test-" + $language + ".txt")
        $check = Start-Process -FilePath $exe -ArgumentList @('--lang',$language,'--self-test',('"' + $report + '"')) -WindowStyle Hidden -PassThru -Wait
        if ($check.ExitCode -ne 0 -or !(Test-Path -LiteralPath $report -PathType Leaf)) {
            if (Test-Path -LiteralPath $report) { Write-Warning (Get-Content $report -Raw) }
            throw "Installer self-test failed ($($check.ExitCode))."
        }
        Get-Content -LiteralPath $report
    }
    [IO.Directory]::CreateDirectory($output) | Out-Null
    $target = Join-Path $output $finalName
    $pending = Join-Path $output ('.TizenSetup-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    [IO.File]::Copy($exe,$pending)
    if ([IO.File]::Exists($target)) { [IO.File]::Replace($pending,$target,[System.Management.Automation.Language.NullString]::Value) }
    else { [IO.File]::Move($pending,$target) }
    $stream = [IO.File]::OpenRead($target)
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try {
        $digest = [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-','')
        [pscustomobject]@{ Algorithm='SHA256'; Hash=$digest; Path=$target }
    } finally { $algorithm.Dispose(); $stream.Dispose() }
} finally {
    if ($pending -and [IO.File]::Exists($pending)) { [IO.File]::Delete($pending) }
    if ((Test-Path -LiteralPath $stage) -and [IO.Path]::GetDirectoryName((Resolve-Path -LiteralPath $stage).Path) -eq $base.TrimEnd('\')) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}



