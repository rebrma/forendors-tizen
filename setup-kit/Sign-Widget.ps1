#requires -Version 5.1
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$WidgetPath,
    [Parameter(Mandatory)][string]$SigningDirectory,
    [Parameter(Mandatory)][string]$OutputFile,
    [string]$CliArchive
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
. (Join-Path $PSScriptRoot 'lib/Widget.ps1')
$inputFile = (Resolve-Path -LiteralPath $WidgetPath).Path
$state = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($SigningDirectory).TrimEnd('\')
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputFile)
$comparison = [StringComparison]::OrdinalIgnoreCase
if (($state+'\').StartsWith($PSScriptRoot.TrimEnd('\')+'\',$comparison) -or $target.StartsWith($state+'\',$comparison)) {
    throw 'Uložte soukromý adresář podpisového profilu mimo framework a odděleně od výstupů.'
}
if ($target -eq $inputFile -or [IO.Path]::GetExtension($target) -ne '.wgt' -or (Test-Path -LiteralPath $target)) {
    throw 'Pro podepsanou kopii zadejte novou cestu s příponou .wgt.'
}
$hash = '286FC1FCD3C82A3F39A0CFF90C5699818300ADD981BBC44B77E2D1A04289B351'
$asset = 'https://github.com/Apps2Samsung/Apps2Samsung/releases/download/v3.3.1/Apps2Samsung.Cli-v3.3.1-win-x64.zip'
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
$stage = Join-Path $tempRoot ('TizenSetupSign-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($stage) | Out-Null
try {
    if (!$CliArchive) {
        $CliArchive = Join-Path $stage 'cli.zip'
        & curl.exe -fsSL --retry 2 -o $CliArchive $asset
        if ($LASTEXITCODE) { throw 'Stažení Apps2Samsung CLI selhalo.' }
    }
    $archive = (Resolve-Path -LiteralPath $CliArchive).Path
    if ((Get-FileHash -LiteralPath $archive).Hash -ne $hash) { throw 'Kontrolní součet Apps2Samsung CLI nesouhlasí.' }
    $tool = Join-Path $stage 'tool'
    [IO.Compression.ZipFile]::ExtractToDirectory($archive,$tool)
    $cli = @(Get-ChildItem -LiteralPath $tool -Recurse -Filter 'apps2samsung-cli.exe' -File)
    if ($cli.Count -ne 1) { throw 'Apps2Samsung CLI v archivu chybí.' }
    $signed = Join-Path $stage 'signed.wgt'
    & $cli[0].FullName sign $inputFile -o $signed --tizen-cert public --tizen-chain legacy --data-dir $state
    if ($LASTEXITCODE) { throw 'Apps2Samsung nedokončilo podpis.' }
    $manifest = Read-WidgetManifest -WidgetPath $signed
    [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
    [IO.File]::Copy($signed,$target,$false)
    Write-Output "$($manifest.displayName) $($manifest.version) | SHA-256 $($manifest.widgetSha256)"
} finally {
    if ([IO.Path]::GetDirectoryName($stage) -eq $tempRoot -and (Test-Path -LiteralPath $stage)) {
        Remove-Item -LiteralPath $stage -Recurse -Force
    }
}
