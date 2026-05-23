# Launch branded Circle.exe (correct taskbar icon). Raw `electron .` keeps Electron's logo on Windows.
$ErrorActionPreference = 'Stop'
$desktopRoot = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $desktopRoot 'release\win-unpacked\Circle.exe'

Set-Location -LiteralPath $desktopRoot

if (-not (Test-Path -LiteralPath $exe)) {
  Write-Host '[circle-desktop] First run: building Circle.exe with your icon (about 5-15 min)...' -ForegroundColor Cyan
  npm run pack
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  if (-not (Test-Path -LiteralPath $exe)) {
    Write-Host "[circle-desktop] Expected exe not found: $exe" -ForegroundColor Red
    exit 1
  }
}

Write-Host "[circle-desktop] Starting $exe" -ForegroundColor Green
Start-Process -FilePath $exe
