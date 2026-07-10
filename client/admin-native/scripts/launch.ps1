# Stop any running Circle Admin, then launch the built exe.
param(
  [switch]$Metro
)

$ErrorActionPreference = 'Stop'
$nativeRoot = Split-Path -Parent $PSScriptRoot

Get-Process -Name 'CircleAdmin' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 300

$exeCandidates = @(
  (Join-Path $nativeRoot 'out\CircleAdmin\CircleAdmin.exe'),
  (Join-Path $nativeRoot 'out\CircleAdmin.exe')
)

$exe = $exeCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $exe) {
  Write-Host '[admin-native] CircleAdmin.exe not found. Build first: npm run admin:native:build' -ForegroundColor Yellow
  exit 1
}

if ($Metro) {
  $env:CIRCLE_ADMIN_DEV = '1'
  Write-Host '[admin-native] Metro dev mode (localhost:5175) — run npm run dev:admin in another terminal' -ForegroundColor DarkGray
} else {
  Remove-Item Env:CIRCLE_ADMIN_DEV -ErrorAction SilentlyContinue
}

Write-Host "[admin-native] Launching $exe" -ForegroundColor Green
Start-Process -FilePath $exe
