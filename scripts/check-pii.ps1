# Scans a folder for common personal-data shapes before sharing it.
# Usage: pwsh -NoProfile -File .\scripts\check-pii.ps1 [-Path <folder>]
[CmdletBinding()]
param(
    [string]$Path = (Split-Path -Parent $PSScriptRoot)
)

$ErrorActionPreference = 'Stop'

$root = (Resolve-Path -LiteralPath $Path).Path
$profileRoot = if ($env:USERPROFILE) { $env:USERPROFILE } elseif ($HOME) { $HOME } else { '' }
$userName = if ($profileRoot) { Split-Path -Leaf $profileRoot } else { '' }
$envUserName = $env:USERNAME
$computerName = $env:COMPUTERNAME

$skipExtensions = @('.zip', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.map', '.exe', '.dll', '.node', '.asar')
$skipDirectories = @('node_modules', '.git', '.hg', '.svn', '__pycache__')

$checks = [ordered]@{}
if ($userName) { $checks['user name'] = [regex]::Escape($userName) }
if ($envUserName -and $envUserName -ne $userName) { $checks['account name'] = [regex]::Escape($envUserName) }
if ($computerName) { $checks['computer name'] = [regex]::Escape($computerName) }
$checks['Windows user path'] = '[A-Za-z]:[\\/]Users[\\/][^\\/\s"'')]+'
$checks['Unix home path'] = '/(?:home|Users)/[^/\s"'')]+'
$checks['e-mail address'] = '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}'
$checks['API token'] = 'sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}'
$checks['bearer token'] = '(?i)Bearer\s+[A-Za-z0-9._-]{20,}'
$checks['private key'] = '-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'
$checks['IPv4 address'] = '\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b'

$allowedPathLeaves = @('<user>', '<name>', '<username>', 'USERNAME', 'user', 'username', 'your-user', 'your-name', 'me')
$allowedIpv4 = @('127.0.0.1', '0.0.0.0')

$files = Get-ChildItem -LiteralPath $root -Recurse -File -Force -ErrorAction SilentlyContinue |
    Where-Object {
        $relative = $_.FullName.Substring($root.Length).TrimStart('\', '/')
        $segments = $relative -split '[\\/]'
        $skip = $false
        foreach ($segment in $segments) { if ($skipDirectories -contains $segment) { $skip = $true } }
        (-not $skip) -and ($skipExtensions -notcontains $_.Extension.ToLowerInvariant())
    }

$hits = 0
$scanned = 0
foreach ($file in $files) {
    $relative = $file.FullName.Substring($root.Length).TrimStart('\', '/')
    $scanned += 1
    $lineNumber = 0
    foreach ($line in Get-Content -LiteralPath $file.FullName -ErrorAction SilentlyContinue) {
        $lineNumber += 1
        foreach ($label in $checks.Keys) {
            $pattern = $checks[$label]
            foreach ($match in [regex]::Matches($line, $pattern)) {
                $value = $match.Value
                if ($label -eq 'Windows user path') {
                    $leaf = ($value -split '[\\/]')[-1]
                    if ($allowedPathLeaves -contains $leaf -or $leaf.StartsWith('<') -or $leaf.StartsWith('%') -or $leaf.StartsWith('$')) { continue }
                }
                if ($label -eq 'Unix home path') {
                    $leaf = ($value -split '/')[-1]
                    if ($allowedPathLeaves -contains $leaf -or $leaf.StartsWith('<') -or $leaf.StartsWith('%') -or $leaf.StartsWith('$')) { continue }
                }
                if ($label -eq 'IPv4 address') {
                    if ($allowedIpv4 -contains $value) { continue }
                    $octets = $value -split '\.'
                    if ([int]$octets[0] -eq 127) { continue }
                }
                Write-Host ("{0}:{1}: {2}: {3}" -f $relative, $lineNumber, $label, $value)
                $hits += 1
            }
        }
    }
}

Write-Host ''
if ($hits -gt 0) {
    Write-Host ("FAIL: {0} potential personal-data hit(s) in {1} scanned file(s) under {2}" -f $hits, $scanned, $root)
    exit 1
}
Write-Host ("OK: no personal-data pattern found in {0} scanned file(s) under {1}" -f $scanned, $root)
exit 0
