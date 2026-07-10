# Build Circle Admin NSIS installer from portable dist folder
$ErrorActionPreference = 'Stop'

$installerRoot = $PSScriptRoot
$nativeRoot = Split-Path -Parent $installerRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $nativeRoot)
$distRoot = Join-Path $nativeRoot 'out\CircleAdmin'
$stagingDir = Join-Path $nativeRoot 'installer\staging'
$releaseDir = Join-Path $nativeRoot 'release'
$nsiScript = Join-Path $PSScriptRoot 'circle-admin.nsi'

function Resolve-Makensis {
  if ($env:CIRCLE_NSIS -and (Test-Path -LiteralPath $env:CIRCLE_NSIS)) {
    return $env:CIRCLE_NSIS
  }
  $cmd = Get-Command makensis -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = @(
    'C:\Program Files (x86)\NSIS\makensis.exe',
    'C:\Program Files\NSIS\makensis.exe'
  )
  foreach ($p in $candidates) {
    if (Test-Path -LiteralPath $p) { return $p }
  }
  throw 'makensis not found. Install NSIS (https://nsis.sourceforge.io/) or set CIRCLE_NSIS.'
}

function Read-AppVersion {
  $pkgPath = Join-Path $repoRoot 'package.json'
  $pkg = Get-Content -LiteralPath $pkgPath -Raw | ConvertFrom-Json
  return [string]$pkg.version
}

if (-not (Test-Path -LiteralPath (Join-Path $distRoot 'CircleAdmin.exe'))) {
  Write-Host '[admin-native:installer] Portable dist missing — running admin:native:dist first...' -ForegroundColor Cyan
  Set-Location -LiteralPath $repoRoot
  & (Join-Path $nativeRoot 'scripts\build.ps1') -Mode dist
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

if (-not (Test-Path -LiteralPath (Join-Path $distRoot 'resources\web\index.html'))) {
  Write-Host '[admin-native:installer] Missing bundled web at out/CircleAdmin/resources/web' -ForegroundColor Red
  exit 1
}

$iconSrc = Join-Path $nativeRoot 'resources\icon.ico'
if (-not (Test-Path -LiteralPath $iconSrc)) {
  & (Join-Path $nativeRoot 'scripts\prepare-icon.ps1')
}

if (Test-Path -LiteralPath $stagingDir) {
  Remove-Item -LiteralPath $stagingDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $stagingDir | Out-Null

Copy-Item -LiteralPath (Join-Path $distRoot 'CircleAdmin.exe') -Destination $stagingDir -Force
Copy-Item -LiteralPath (Join-Path $distRoot 'resources') -Destination $stagingDir -Recurse -Force
if (Test-Path -LiteralPath $iconSrc) {
  Copy-Item -LiteralPath $iconSrc -Destination (Join-Path $stagingDir 'icon.ico') -Force
}

$version = Read-AppVersion
$outName = "CircleAdmin-Setup-$version-x64.exe"
New-Item -ItemType Directory -Force -Path $releaseDir | Out-Null
$outFile = Join-Path $releaseDir $outName

$makensis = Resolve-Makensis
Write-Host "[admin-native:installer] Using makensis: $makensis" -ForegroundColor DarkGray
Write-Host "[admin-native:installer] Building $outName ..." -ForegroundColor Cyan

& $makensis `
  "/DAPP_VERSION=$version" `
  "/DSTAGING_DIR=$stagingDir" `
  "/DOUT_FILE=$outFile" `
  $nsiScript

if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "[admin-native:installer] Installer ready: $outFile" -ForegroundColor Green
