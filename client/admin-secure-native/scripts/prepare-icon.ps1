$ErrorActionPreference = 'Stop'
$scriptRoot = Split-Path -Parent $PSScriptRoot
$repoClient = Split-Path -Parent $scriptRoot
$desktopIco = Join-Path $repoClient 'desktop\icon.ico'
$outIco = Join-Path $scriptRoot 'resources\icon.ico'

New-Item -ItemType Directory -Force -Path (Join-Path $scriptRoot 'resources') | Out-Null
if (Test-Path -LiteralPath $desktopIco) {
  Copy-Item -LiteralPath $desktopIco -Destination $outIco -Force
  Write-Host "[admin-secure-native:icon] copied $desktopIco -> $outIco"
}
