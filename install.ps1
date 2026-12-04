# Downloads the latest single-package dsh-native-video release and unpacks it.
# It does not modify the DSH profile: after it runs, add the printed folder in
# Settings -> Plugins -> Add plugin -> Local directory.
[CmdletBinding()]
param(
    [string]$Destination = (Join-Path $HOME 'dsh-plugins\dsh-native-video'),
    [switch]$Force
)

$ErrorActionPreference = 'Stop'
$repo = 'hgrh6268-lgtm/dsh-native-video'
$url = "https://github.com/$repo/releases/latest/download/dsh-native-video.zip"

try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 -bor [Net.ServicePointManager]::SecurityProtocol
} catch {
    # Windows PowerShell 5.1 may already be on a modern default.
}

$work = Join-Path ([IO.Path]::GetTempPath()) ('dsh-native-video-' + [guid]::NewGuid().ToString('N'))
$zip = Join-Path $work 'dsh-native-video.zip'
$unpacked = Join-Path $work 'unpacked'
New-Item -ItemType Directory -Path $work, $unpacked -Force | Out-Null

try {
    Write-Host "Downloading $url"
    Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
    Expand-Archive -LiteralPath $zip -DestinationPath $unpacked -Force
    $source = Join-Path $unpacked 'dsh-native-video'
    if (-not (Test-Path -LiteralPath (Join-Path $source 'package.json'))) {
        throw 'The release archive does not contain dsh-native-video/package.json.'
    }

    if (Test-Path -LiteralPath $Destination) {
        if (-not $Force) {
            throw "Destination already exists: $Destination. Re-run with -Force to replace it."
        }
        Remove-Item -LiteralPath $Destination -Recurse -Force
    }
    New-Item -ItemType Directory -Path (Split-Path -Parent $Destination) -Force | Out-Null
    Move-Item -LiteralPath $source -Destination $Destination

    Write-Host ''
    Write-Host "Installed to: $Destination" -ForegroundColor Green
    Write-Host 'Next: DSH -> Settings -> Plugins -> Add plugin -> Local directory'
    Write-Host "      and pick: $Destination"
    Write-Host 'Then restart DSH.'
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
