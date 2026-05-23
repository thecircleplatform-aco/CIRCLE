# Fresh local stack on alternate ports: API 3009, Expo web 8009.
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

Write-Host '[dev:3009+8009] Freeing ports 3009 and 8009...' -ForegroundColor Cyan
Stop-ListenersOnPort 3009
Stop-ListenersOnPort 8009
Start-Sleep -Seconds 2

$env:PORT = '3009'
$env:EXPO_PUBLIC_FORCE_LOCAL_API = 'false'
$env:EXPO_PUBLIC_CIRCLE_API_URL = 'http://localhost:3009'
$env:EXPO_PUBLIC_SOCKET_URL = 'http://localhost:3009'

Set-Location -LiteralPath $repoRoot

Write-Host ''
Write-Host '=== Circle (ports 3009 + 8009) ===' -ForegroundColor Green
Write-Host '  Web UI:  http://localhost:8009'
Write-Host '  API:     http://localhost:3009'
Write-Host ''

npx concurrently -k -n api,web -c blue,magenta `
  "npm --prefix server run start" `
  "npm --prefix client run web:8009"
