# Local admin stack: API 3009 + standalone admin web 5175.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent

function Stop-ListenersOnPort([int]$Port) {
  $lines = netstat -ano 2>$null | Select-String ":$Port\s"
  foreach ($line in $lines) {
    if ($line -match '\s+(\d+)\s*$') {
      $procId = [int]$Matches[1]
      if ($procId -gt 0) {
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
      }
    }
  }
}

Write-Host '[dev:admin] Freeing ports 3009 and 5175...' -ForegroundColor Cyan
Stop-ListenersOnPort 3009
Stop-ListenersOnPort 5175
Start-Sleep -Seconds 2

$env:PORT = '3009'
$env:ADMIN_DEV_MODE = 'true'
$env:EXPO_PUBLIC_FORCE_LOCAL_API = 'false'
$env:EXPO_PUBLIC_CIRCLE_API_URL = 'http://localhost:3009'
$env:EXPO_PUBLIC_SOCKET_URL = 'http://localhost:3009'
$env:EXPO_PUBLIC_ADMIN_APP = '1'
$env:EXPO_PUBLIC_ADMIN_WEB_URL = 'http://localhost:5175'

Set-Location -LiteralPath $repoRoot

Write-Host ''
Write-Host '=== Circle Admin (ports 3009 + 5175) ===' -ForegroundColor Green
Write-Host '  Admin UI: http://localhost:5175/admin'
Write-Host '  API:      http://localhost:3009'
Write-Host '  Dev mode: ADMIN_DEV_MODE=true (any signed-in user is superadmin)'
Write-Host ''

npx concurrently -k -n api,admin -c blue,yellow `
  "npm --prefix server run start" `
  "npm --prefix client run admin:web"
