# Launch Circle Admin Secure (instant bundled load — no Python startup wait).
param(
  [switch]$Metro
)

$ErrorActionPreference = 'Stop'
$nativeRoot = Split-Path -Parent $PSScriptRoot

Get-Process -Name 'CircleAdminSecure' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 150

$exeCandidates = @(
  (Join-Path $nativeRoot 'out\CircleAdminSecure\CircleAdminSecure.exe'),
  (Join-Path $nativeRoot 'out\CircleAdminSecure.exe')
)

$exe = $exeCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
if (-not $exe) {
  Write-Host '[admin-secure-native] CircleAdminSecure.exe not found. Build first: npm run admin-secure:native:build' -ForegroundColor Yellow
  exit 1
}

Remove-Item Env:CIRCLE_ADMIN_SECURE_EXTERNAL_SERVER -ErrorAction SilentlyContinue
Remove-Item Env:CIRCLE_ADMIN_SECURE_URL -ErrorAction SilentlyContinue

if ($Metro) {
  $env:CIRCLE_ADMIN_SECURE_DEV = '1'
  Write-Host '[admin-secure-native] Metro dev mode' -ForegroundColor DarkGray
} else {
  Remove-Item Env:CIRCLE_ADMIN_SECURE_DEV -ErrorAction SilentlyContinue
}

Write-Host "[admin-secure-native] Launching $exe" -ForegroundColor Green
Start-Process -FilePath $exe
