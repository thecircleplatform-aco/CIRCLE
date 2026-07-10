# Bundle Expo web + CMake Release build for Circle native desktop
param(
  [ValidateSet('build', 'dist')]
  [string]$Mode = 'build'
)

$ErrorActionPreference = 'Stop'
$nativeRoot = Split-Path -Parent $PSScriptRoot
$repoRoot = Split-Path -Parent (Split-Path -Parent $nativeRoot)

function Resolve-CMakeExe {
  if ($env:CIRCLE_CMAKE -and (Test-Path -LiteralPath $env:CIRCLE_CMAKE)) {
    return $env:CIRCLE_CMAKE
  }
  $cmd = Get-Command cmake -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = @(
    'C:\Program Files\CMake\bin\cmake.exe',
    'C:\Program Files\Microsoft Visual Studio\18\Insiders\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe',
    'C:\Program Files\Microsoft Visual Studio\2022\Community\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe',
    'C:\Program Files\Microsoft Visual Studio\2022\BuildTools\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe',
    'C:\Program Files (x86)\Microsoft Visual Studio\2019\BuildTools\Common7\IDE\CommonExtensions\Microsoft\CMake\CMake\bin\cmake.exe'
  )
  foreach ($p in $candidates) {
    if (Test-Path -LiteralPath $p) { return $p }
  }
  throw 'cmake not found. Install Visual Studio C++ workload or set CIRCLE_CMAKE.'
}

function Resolve-CMakeGenerator {
  $cmake = Resolve-CMakeExe
  $help = & $cmake --help 2>&1 | Out-String
  foreach ($gen in @('Visual Studio 18 2026', 'Visual Studio 17 2022', 'Visual Studio 16 2019')) {
    if ($help -match [regex]::Escape($gen)) { return $gen }
  }
  throw 'No supported Visual Studio CMake generator found.'
}

$cmakeExe = Resolve-CMakeExe
$cmakeGen = Resolve-CMakeGenerator
Write-Host "[desktop-native] Using cmake: $cmakeExe" -ForegroundColor DarkGray
Write-Host "[desktop-native] Using generator: $cmakeGen" -ForegroundColor DarkGray

Set-Location -LiteralPath $repoRoot

Write-Host '[desktop-native] Bundling Expo web export...' -ForegroundColor Cyan
node ./scripts/build-desktop-web-bundle.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Set-Location -LiteralPath $nativeRoot
& (Join-Path $PSScriptRoot 'prepare-icon.ps1')

$buildDir = Join-Path $nativeRoot 'build'
New-Item -ItemType Directory -Force -Path $buildDir | Out-Null

Write-Host '[desktop-native] Configuring CMake...' -ForegroundColor Cyan
& $cmakeExe -S . -B $buildDir -G $cmakeGen -A x64
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '[desktop-native] Building Release...' -ForegroundColor Cyan
& $cmakeExe --build $buildDir --config Release
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

$exeSrc = Join-Path $nativeRoot 'out\Circle.exe'
if (-not (Test-Path -LiteralPath $exeSrc)) {
  $exeSrc = Join-Path $nativeRoot 'out\Release\Circle.exe'
}
if (-not (Test-Path -LiteralPath $exeSrc)) {
  Write-Host "[desktop-native] Circle.exe not found under out/" -ForegroundColor Red
  exit 1
}
$webSrc = Join-Path $nativeRoot 'resources\web'
$distRoot = Join-Path $nativeRoot 'out\Circle'

if ($Mode -eq 'dist') {
  Write-Host '[desktop-native] Packaging portable folder...' -ForegroundColor Cyan
  if (Test-Path -LiteralPath $distRoot) {
    Remove-Item -LiteralPath $distRoot -Recurse -Force
  }
  New-Item -ItemType Directory -Force -Path $distRoot | Out-Null
  Copy-Item -LiteralPath $exeSrc -Destination (Join-Path $distRoot 'Circle.exe') -Force
  $distWeb = Join-Path $distRoot 'resources\web'
  New-Item -ItemType Directory -Force -Path (Split-Path $distWeb) | Out-Null
  Copy-Item -LiteralPath $webSrc -Destination $distWeb -Recurse -Force
  Write-Host "[desktop-native] Portable app: $distRoot\Circle.exe" -ForegroundColor Green
} else {
  # Ensure web bundle sits next to exe for direct out/Circle.exe runs
  $outWeb = Join-Path (Split-Path $exeSrc) 'resources\web'
  if ((Resolve-Path $webSrc).Path -ne (Resolve-Path $outWeb -ErrorAction SilentlyContinue).Path) {
    if (Test-Path -LiteralPath $outWeb) { Remove-Item -LiteralPath $outWeb -Recurse -Force }
    New-Item -ItemType Directory -Force -Path (Split-Path $outWeb) | Out-Null
    Copy-Item -LiteralPath $webSrc -Destination $outWeb -Recurse -Force
  }
  Write-Host "[desktop-native] Built: $exeSrc" -ForegroundColor Green
}
