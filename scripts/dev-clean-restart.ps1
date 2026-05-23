# Clean local dev: free ports 3004 (API) and 8005 (Expo web), optional Metro cache clear, start both.
# Usage (repo root):
#   npm run dev:clean
#   npm run dev:clean -- -ClearExpoCache
param(
  [switch]$ClearExpoCache
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$clientExpo = Join-Path $repoRoot 'client\.expo'

function Stop-ListenersOnPort([int]$Port) {
  $pids = @()
  $lines = netstat -ano 2>$null | Select-String ":$Port\s"
  foreach ($line in $lines) {
    if ($line -match '\s+(\d+)\s*$') {
      $pids += [int]$Matches[1]
    }
  }
  foreach ($procId in ($pids | Sort-Object -Unique)) {
    if ($procId -le 0) { continue }
    try {
      $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
      if ($proc) {
        Write-Host "[dev:clean] Stopping PID $procId ($($proc.ProcessName)) on port $Port" -ForegroundColor Yellow
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
      }
    } catch {
      Write-Host "[dev:clean] Could not stop PID $procId on port $Port" -ForegroundColor DarkYellow
    }
  }
}

Write-Host '[dev:clean] Freeing ports 3004 (API) and 8005 (Expo web)...' -ForegroundColor Cyan
Stop-ListenersOnPort 3004
Stop-ListenersOnPort 8005
Start-Sleep -Seconds 2

if ($ClearExpoCache -and (Test-Path -LiteralPath $clientExpo)) {
  Write-Host "[dev:clean] Removing $clientExpo" -ForegroundColor Cyan
  Remove-Item -LiteralPath $clientExpo -Recurse -Force
}

Set-Location -LiteralPath $repoRoot

Write-Host ''
Write-Host '=== Circle local dev ===' -ForegroundColor Green
Write-Host '  Web UI:  http://localhost:8005  (NOT your Fly/production URL)'
Write-Host '  API:     http://localhost:3004'
Write-Host '  Tip:     Ctrl+Shift+R in the browser after big UI changes'
Write-Host '  Mobile:  npx expo start --dev-client --port 8005 --host lan  (from client/)'
Write-Host ''

npx concurrently -k -n api,web -c blue,magenta `
  "npm --prefix server run start" `
  "npm --prefix client run web:clean"
