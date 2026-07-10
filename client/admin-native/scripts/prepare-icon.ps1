# Copy or generate icon.ico for Circle Admin native Windows app
$ErrorActionPreference = 'Stop'
$scriptRoot = Split-Path -Parent $PSScriptRoot
$repoClient = Split-Path -Parent $scriptRoot
$assetsIcon = Join-Path $repoClient 'assets\icon.png'
$outIco = Join-Path $scriptRoot 'resources\icon.ico'
$desktopIco = Join-Path $repoClient 'desktop\icon.ico'

New-Item -ItemType Directory -Force -Path (Join-Path $scriptRoot 'resources') | Out-Null

if (Test-Path -LiteralPath $desktopIco) {
  Copy-Item -LiteralPath $desktopIco -Destination $outIco -Force
  Write-Host "[admin-native:icon] copied $desktopIco -> $outIco"
  exit 0
}

if (-not (Test-Path -LiteralPath $assetsIcon)) {
  Write-Host "[admin-native:icon] Missing $assetsIcon - run npm run desktop:install first or add icon.png" -ForegroundColor Yellow
  exit 0
}

$desktopDir = Join-Path $repoClient 'desktop'
if (Test-Path (Join-Path $desktopDir 'scripts\prepare-icon.mjs')) {
  Push-Location $desktopDir
  try {
    node ./scripts/prepare-icon.mjs
    if (Test-Path -LiteralPath $desktopIco) {
      Copy-Item -LiteralPath $desktopIco -Destination $outIco -Force
      Write-Host "[admin-native:icon] generated via desktop script -> $outIco"
    }
  } finally {
    Pop-Location
  }
}

if (-not (Test-Path -LiteralPath $outIco)) {
  Write-Warning '[admin-native:icon] No icon.ico produced; build may use default Windows icon'
}
