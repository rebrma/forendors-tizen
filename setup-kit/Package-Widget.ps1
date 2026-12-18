#requires -Version 5.1
[CmdletBinding()]
param([Parameter(Mandatory)][string]$OutputFile)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$app = Join-Path (Split-Path -Parent $PSScriptRoot) 'app'
$files = @(Get-Content -LiteralPath (Join-Path $PSScriptRoot 'app-files.txt') -Encoding UTF8)
$target = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputFile)
if (([IO.Path]::GetExtension($target) -ne '.wgt') -or [IO.File]::Exists($target)) { throw 'Choose a new .wgt output file.' }
$directory = [IO.Path]::GetDirectoryName($target)
[IO.Directory]::CreateDirectory($directory) | Out-Null
$temp = Join-Path $directory ([guid]::NewGuid().ToString('N')+'.tmp')
try {
    $archive = [IO.Compression.ZipFile]::Open($temp,'Create')
    try {
        $seen = @{}
        foreach ($name in $files) {
            if ($name -notmatch '^[A-Za-z0-9][A-Za-z0-9._-]*(/[A-Za-z0-9][A-Za-z0-9._-]*)*$' -or
                $seen.ContainsKey($name) -or $name -in @('author-signature.xml','signature1.xml')) { throw "Invalid package entry: $name" }
            $seen[$name] = $true
            $entry = $archive.CreateEntry($name)
            $entry.LastWriteTime = [DateTimeOffset]::new(2000,1,1,0,0,0,[TimeSpan]::Zero)
            $source = [IO.File]::OpenRead((Join-Path $app $name))
            try {
                $destination = $entry.Open()
                try { $source.CopyTo($destination) } finally { $destination.Dispose() }
            } finally { $source.Dispose() }
        }
    } finally { $archive.Dispose() }
    [IO.File]::Move($temp,$target)
} finally { if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) } }
