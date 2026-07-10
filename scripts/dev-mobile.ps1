# Fast mobile dev: one API + one Metro + USB refresh (avoids duplicate Metro / stuck dev-client %).
# Usage (repo root): npm run dev:mobile
#   npm run dev:mobile -- -CleanMetro   # clear Metro cache once (slower first load)
param(
  [switch]$CleanMetro,
  [switch]$SkipRefresh
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$clientRoot = Join-Path $repoRoot 'client'
$clientEnv = Join-Path $clientRoot '.env'
$metroPort = 8005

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

function Get-ApiPortFromClientEnv([string]$EnvPath) {
  $defaultPort = 3009
  if (-not (Test-Path -LiteralPath $EnvPath)) { return $defaultPort }
  $line = Get-Content -LiteralPath $EnvPath | Where-Object {
    $_ -match '^\s*EXPO_PUBLIC_CIRCLE_API_URL\s*='
  } | Select-Object -First 1
  if (-not $line) { return $defaultPort }
  $value = ($line -split '=', 2)[1].Trim().Trim("'`"")
  try {
    $uri = [Uri]$value
    if ($uri.Port -gt 0 -and -not $uri.IsDefaultPort) { return [int]$uri.Port }
    return $defaultPort
  } catch {
    return $defaultPort
  }
}

function Test-PortListening([int]$PortToCheck) {
  $out = netstat -ano | Select-String -Pattern 'LISTENING' | Select-String -Pattern "[:\.]$PortToCheck\s"
  return ($null -ne $out -and $out.Count -gt 0)
}

function Remove-ProjectExpoStarts([string]$ProjectRoot) {
  $escapedRoot = [Regex]::Escape($ProjectRoot)
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
    $_.CommandLine -match $escapedRoot -and $_.CommandLine -match "expo\\bin\\cli""?\s+start"
  } | ForEach-Object {
    Write-Host "[dev:mobile] Stopping Expo PID $($_.ProcessId)" -ForegroundColor Cyan
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

function Test-MetroReady([int]$TargetPort) {
  if (-not (Test-PortListening -PortToCheck $TargetPort)) { return $false }
  foreach ($uri in @("http://127.0.0.1:$TargetPort/status", "http://127.0.0.1:$TargetPort/")) {
    try {
      $resp = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 8
      if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) { return $true }
    } catch { continue }
  }
  return $false
}

function Wait-ForMetro([int]$TargetPort, [int]$TimeoutSec = 120) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-MetroReady -TargetPort $TargetPort) { return $true }
    Start-Sleep -Milliseconds 900
  }
  return $false
}

function Get-PrimaryLanIPv4 {
  try {
    $addr = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {
      $_.IPAddress -match '^\d+\.\d+\.\d+\.\d+$' -and
      $_.IPAddress -notmatch '^127\.' -and
      $_.PrefixOrigin -ne 'WellKnown'
    } | Sort-Object InterfaceMetric | Select-Object -First 1
    if ($addr) { return [string]$addr.IPAddress }
  } catch { }
  return $null
}

function Wait-ForPort([int]$TargetPort, [int]$TimeoutSec = 90) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-PortListening -PortToCheck $TargetPort) { return $true }
    Start-Sleep -Milliseconds 700
  }
  return $false
}

$apiPort = Get-ApiPortFromClientEnv -EnvPath $clientEnv
$maxWorkers = [Math]::Max(2, [Math]::Min(6, ([Environment]::ProcessorCount - 1)))

Write-Host '[dev:mobile] Stopping old API/Metro on ports' $apiPort 'and' $metroPort '...' -ForegroundColor Cyan
Remove-ProjectExpoStarts -ProjectRoot $clientRoot
Stop-ListenersOnPort $apiPort
Stop-ListenersOnPort $metroPort
Start-Sleep -Seconds 2

$env:PORT = [string]$apiPort
$env:REACT_NATIVE_MAX_METRO_WORKERS = [string]$maxWorkers

Set-Location -LiteralPath $repoRoot

Write-Host ''
Write-Host '=== Circle mobile dev (fast) ===' -ForegroundColor Green
$lanIp = Get-PrimaryLanIPv4
Write-Host "  Metro:  http://localhost:$metroPort  (save files = Fast Refresh)"
if ($lanIp) {
  Write-Host "  Metro (Wi-Fi): http://${lanIp}:$metroPort"
}
Write-Host "  API:    http://127.0.0.1:$apiPort  (USB + adb reverse tcp:$apiPort)"
if ($lanIp) {
  Write-Host "  API (Wi-Fi): http://${lanIp}:$apiPort  (set in client/.env if no USB)"
}
Write-Host '  Phone:  USB auto-refresh on reconnect (npm run android:usb-watch)'
Write-Host ''

Write-Host '[dev:mobile] Starting API...' -ForegroundColor Cyan
Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "cd /d `"$repoRoot`" && set PORT=$apiPort&& npm --prefix server run start" -WindowStyle Minimized

$metroClean = if ($CleanMetro) { '-c' } else { '' }
Write-Host '[dev:mobile] Starting Metro...' -ForegroundColor Cyan
Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "cd /d `"$clientRoot`" && node ./scripts/ensure-chat-assets.mjs && powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/patch-metro-watch-timeout.ps1 && set REACT_NATIVE_MAX_METRO_WORKERS=$maxWorkers&& set CHOKIDAR_USEPOLLING=1&& set CHOKIDAR_INTERVAL=1000&& set EXPO_NO_METRO_WORKSPACE_ROOT=1&& npx expo start $metroClean --dev-client --port $metroPort --host localhost" -WindowStyle Minimized

if (-not (Wait-ForPort -TargetPort $apiPort -TimeoutSec 90)) {
  Write-Host "[dev:mobile] WARN: API not listening on $apiPort yet - check server/.env" -ForegroundColor Yellow
}
if (-not (Wait-ForMetro -TargetPort $metroPort -TimeoutSec 180)) {
  throw "[dev:mobile] Metro did not respond on port $metroPort (duplicate Metro processes can cause timeouts - retry once)"
}

if (-not $SkipRefresh) {
  Write-Host '[dev:mobile] Warming Android bundle (prevents phone SocketTimeout)...' -ForegroundColor Cyan
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $clientRoot 'scripts\android-refresh.ps1') -WarmBundleOnly -SkipMetroStart -SkipAdbRestart

  Write-Host '[dev:mobile] Connecting phone (adb reverse + reload)...' -ForegroundColor Cyan
  $refreshArgs = @('-SkipMetroStart', '-Instant')
  if ($CleanMetro) { $refreshArgs += '-CleanMetro' }
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $clientRoot 'scripts\android-refresh.ps1') @refreshArgs
}

$watchScript = Join-Path $clientRoot 'scripts\android-usb-watch.ps1'
Start-Process -FilePath 'powershell.exe' -ArgumentList @(
  '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $watchScript, '-SkipInitial'
) -WindowStyle Minimized
Write-Host '[dev:mobile] USB auto-refresh watcher started (replug = instant reload)' -ForegroundColor Green

Write-Host ''
Write-Host 'Keep the minimized API + Metro windows running.' -ForegroundColor Green
Write-Host "Edit files under client/ - save to hot-reload on the phone." -ForegroundColor Green
Write-Host 'Stuck on loading percent? Run: npm run android:refresh' -ForegroundColor Green
