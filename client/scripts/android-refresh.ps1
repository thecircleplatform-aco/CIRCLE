[CmdletBinding()]
param(
  [int]$Port = 0,
  [int]$ApiPort = 0,
  [switch]$CleanMetro,
  [switch]$NoReload,
  [switch]$SkipAdbRestart,
  [switch]$RestartAdb,
  # Set when dev-mobile.ps1 already started Metro - prevents killing/restarting a server that is still booting.
  [switch]$SkipMetroStart
)

$ErrorActionPreference = "Stop"

function Write-Step([string]$Message) {
  Write-Host "[circle-refresh] $Message" -ForegroundColor Cyan
}

function Write-WarnStep([string]$Message) {
  Write-Host "[circle-refresh] $Message" -ForegroundColor Yellow
}

function Fail([string]$Message) {
  throw "[circle-refresh] $Message"
}

function Invoke-AdbDevice {
  param(
    [Parameter(Mandatory = $true)][string]$Serial,
    [Parameter(Mandatory = $true, ValueFromRemainingArguments = $true)][string[]]$Cmd,
    [switch]$AllowFail
  )
  if (-not $Serial) { Fail 'No ADB device serial.' }
  & adb -s $Serial @Cmd
  if (-not $AllowFail -and $LASTEXITCODE -ne 0) {
    Fail ("adb -s {0} {1} failed (exit {2})" -f $Serial, ($Cmd -join ' '), $LASTEXITCODE)
  }
}

function Wait-AdbDeviceOnline([string]$Serial, [int]$Attempts = 20, [int]$DelayMs = 1500) {
  for ($i = 0; $i -lt $Attempts; $i++) {
    $lines = @(adb devices 2>$null | ForEach-Object { [string]$_ })
    foreach ($line in $lines) {
      if ($line -match ('^\s*' + [regex]::Escape($Serial) + '\s+device\s*$')) {
        return $true
      }
    }
    if ($i -eq 0) {
      Write-WarnStep "Waiting for $Serial to be online (unlock phone, tap Allow USB debugging)..."
    }
    Start-Sleep -Milliseconds $DelayMs
  }
  return $false
}

function Get-AdbDeviceSnapshot {
  return @(adb devices 2>$null | ForEach-Object { [string]$_ })
}

function Repair-AdbUsbConnection([switch]$HardRestart) {
  adb start-server 2>$null | Out-Null
  $snap = Get-AdbDeviceSnapshot
  $hasOffline = @($snap | Select-String -Pattern '\s+offline\s*$').Count -gt 0
  $hasUnauthorized = @($snap | Select-String -Pattern '\s+unauthorized\s*$').Count -gt 0

  if ($hasOffline) {
    Write-WarnStep 'Device offline - replug USB (File transfer mode), unlock phone, then waiting for ADB...'
    & adb reconnect offline 2>&1 | Out-Null
    Start-Sleep -Milliseconds 800
    & adb reconnect 2>&1 | Out-Null
    & adb usb 2>&1 | Out-Null
    Start-Sleep -Milliseconds 1200
  }

  if ($hasUnauthorized) {
    Write-WarnStep 'Device unauthorized - unlock phone and tap Allow on the USB debugging RSA prompt.'
  }

  if ($HardRestart) {
    Write-WarnStep 'Restarting ADB server (you may need to tap Allow again on the phone)...'
    adb kill-server 2>$null | Out-Null
    Start-Sleep -Seconds 2
    adb start-server 2>$null | Out-Null
    adb reconnect 2>$null | Out-Null
    Start-Sleep -Milliseconds 1500
  }
}

function Get-ConnectedAdbDevices([int]$Attempts = 8, [int]$DelayMs = 1200, [switch]$AllowUnauthorizedWait) {
  for ($i = 0; $i -lt $Attempts; $i++) {
    $adbLines = Get-AdbDeviceSnapshot
    $unauthorized = @($adbLines | Select-String -Pattern "unauthorized")
    if ($unauthorized.Count -gt 0) {
      if ($AllowUnauthorizedWait -and $i -lt ($Attempts - 1)) {
        if ($i -eq 0) {
          Write-WarnStep "Device unauthorized - unlock phone and tap Allow on USB debugging prompt (waiting...)"
        }
        Start-Sleep -Milliseconds $DelayMs
        continue
      }
      Fail "Device is unauthorized. Unlock the phone and tap Allow on the USB debugging prompt, then run again."
    }

    $offline = @($adbLines | Select-String -Pattern "offline")
    if ($offline.Count -gt 0 -and $AllowUnauthorizedWait -and $i -lt ($Attempts - 1)) {
      if ($i -eq 0 -or ($i % 4) -eq 0) {
        Write-WarnStep 'Device offline - replug USB, File transfer mode, phone unlocked (retrying ADB)...'
      }
      if (($i % 5) -eq 4) {
        Repair-AdbUsbConnection
      } else {
        & adb reconnect offline 2>&1 | Out-Null
        & adb reconnect 2>&1 | Out-Null
        & adb usb 2>&1 | Out-Null
      }
      Start-Sleep -Milliseconds $DelayMs
      continue
    }

    $connected = @()
    foreach ($line in $adbLines) {
      if ($line -match '^\s*(\S+)\s+device\s*$') {
        $connected += $Matches[1]
      }
    }
    if ($connected.Count -gt 0) {
      return , @($connected)
    }
    if ($i -lt ($Attempts - 1)) {
      Start-Sleep -Milliseconds $DelayMs
    }
  }
  return @()
}

function Get-PackageScriptPort([string]$PackageJsonPath) {
  if (-not (Test-Path -LiteralPath $PackageJsonPath)) { return 8005 }
  $raw = Get-Content -LiteralPath $PackageJsonPath -Raw
  $obj = $raw | ConvertFrom-Json
  $startScript = [string]$obj.scripts.start
  if ($startScript -match "--port\s+(\d+)") {
    return [int]$Matches[1]
  }
  return 8005
}

function Test-PortListening([int]$PortToCheck) {
  $out = netstat -ano | Select-String -Pattern "LISTENING" | Select-String -Pattern "[:\.]$PortToCheck\s"
  return ($null -ne $out -and $out.Count -gt 0)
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

function Remove-ProjectExpoStarts([string]$ProjectRoot) {
  Write-Step "Cleaning existing Expo/Metro processes for this project"
  $escapedRoot = [Regex]::Escape($ProjectRoot)
  $procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object {
    $_.CommandLine -match $escapedRoot -and $_.CommandLine -match "expo\\bin\\cli""?\s+start"
  }
  foreach ($proc in $procs) {
    Write-Step "Stopping PID $($proc.ProcessId)"
    Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

function Wait-ForPort([int]$TargetPort, [int]$TimeoutSec = 30) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-PortListening -PortToCheck $TargetPort) {
      return $true
    }
    Start-Sleep -Milliseconds 700
  }
  return $false
}

function Test-MetroReady([int]$TargetPort) {
  if (-not (Test-PortListening -PortToCheck $TargetPort)) {
    return $false
  }
  # Port open is enough to avoid spawning a second Metro (duplicate servers stall dev-client %).
  foreach ($uri in @(
      "http://127.0.0.1:$TargetPort/status",
      "http://127.0.0.1:$TargetPort/"
    )) {
    try {
      $resp = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 8
      if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
        return $true
      }
    } catch {
      continue
    }
  }
  return $false
}

function Wait-ForMetro([int]$TargetPort, [int]$TimeoutSec = 60) {
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (Test-MetroReady -TargetPort $TargetPort) {
      return $true
    }
    Start-Sleep -Milliseconds 900
  }
  return $false
}

function Wait-ForMetroBundleWarm([int]$TargetPort, [int]$TimeoutSec = 300) {
  $bundleUrls = @(
    "http://127.0.0.1:$TargetPort/index.bundle?platform=android&dev=true&minify=false",
    "http://127.0.0.1:$TargetPort/node_modules/expo/AppEntry.bundle?platform=android&dev=true&minify=false"
  )
  Write-Step "Pre-building Android JS bundle on PC (avoids phone SocketTimeout)..."
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (-not (Test-MetroReady -TargetPort $TargetPort)) {
      Start-Sleep -Seconds 2
      continue
    }
    foreach ($uri in $bundleUrls) {
      try {
        $resp = Invoke-WebRequest -Uri $uri -UseBasicParsing -TimeoutSec 240
        if ($resp.StatusCode -ge 200 -and $resp.RawContentLength -gt 5000) {
          Write-Step "Bundle ready ($([math]::Round($resp.RawContentLength / 1KB)) KB)"
          return $true
        }
      } catch {
        continue
      }
    }
    Start-Sleep -Seconds 3
  }
  return $false
}

function Get-ApiPortFromClientEnv([string]$EnvPath) {
  $defaultPort = 3009
  if (-not (Test-Path -LiteralPath $EnvPath)) { return $defaultPort }
  $line = Get-Content -LiteralPath $EnvPath | Where-Object {
    $_ -match "^\s*EXPO_PUBLIC_CIRCLE_API_URL\s*="
  } | Select-Object -First 1
  if (-not $line) { return $defaultPort }
  $value = ($line -split "=", 2)[1].Trim().Trim("'`"")
  if (-not $value) { return $defaultPort }
  try {
    $uri = [Uri]$value
    $hostName = [string]$uri.Host
    $isLoopback = $hostName -eq 'localhost' -or $hostName -eq '127.0.0.1' -or $hostName -eq '10.0.2.2'
    if (-not $isLoopback) {
      return 0
    }
    if ($uri.Port -gt 0 -and -not $uri.IsDefaultPort) {
      return [int]$uri.Port
    }
    return $defaultPort
  } catch {
    Write-WarnStep "Could not parse EXPO_PUBLIC_CIRCLE_API_URL in .env. Using API port $defaultPort."
  }
  return $defaultPort
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Split-Path -Parent $scriptDir
$packageJson = Join-Path $projectRoot "package.json"
$appJson = Join-Path $projectRoot "app.json"
$clientEnv = Join-Path $projectRoot ".env"

Set-Location -LiteralPath $projectRoot

$defaultPort = Get-PackageScriptPort -PackageJsonPath $packageJson
$primaryPort = if ($Port -gt 0) { $Port } else { $defaultPort }
$apiPort = if ($ApiPort -gt 0) { $ApiPort } else { Get-ApiPortFromClientEnv -EnvPath $clientEnv }
$rnDefaultPort = 8081
$extraPorts = @(@(8005, 8097, 19000, 19001) + @($apiPort)) | Where-Object { $_ -gt 0 -and $_ -ne $primaryPort } | Select-Object -Unique

$androidPackage = "com.anonymous.circle"
if (Test-Path -LiteralPath $appJson) {
  try {
    $app = (Get-Content -LiteralPath $appJson -Raw) | ConvertFrom-Json
    if ($app.expo.android.package) {
      $androidPackage = [string]$app.expo.android.package
    }
  } catch {
    Write-WarnStep "Could not parse app.json, using package $androidPackage"
  }
}

Write-Step "Using primary Metro port $primaryPort"
if ($apiPort -gt 0) {
  Write-Step "Using local API port $apiPort (ADB reverse)"
} else {
  Write-Step "Using remote API URL from .env (no API port ADB reverse)"
}

if ($RestartAdb -and -not $SkipAdbRestart) {
  Repair-AdbUsbConnection -HardRestart
} else {
  Repair-AdbUsbConnection
}

$connected = Get-ConnectedAdbDevices -Attempts 24 -DelayMs 1500 -AllowUnauthorizedWait
if ($connected.Count -eq 0) {
  $snap = Get-AdbDeviceSnapshot
  $stillOffline = @($snap | Select-String -Pattern '\s+offline\s*$').Count -gt 0
  if ($stillOffline -and -not $RestartAdb) {
    Write-WarnStep 'Still offline - one hard ADB restart, then retry detection...'
    Repair-AdbUsbConnection -HardRestart
    $connected = Get-ConnectedAdbDevices -Attempts 16 -DelayMs 1500 -AllowUnauthorizedWait
  }
}
if ($connected.Count -eq 0 -and $RestartAdb) {
  Write-WarnStep 'Device not visible after ADB restart. Retrying detection...'
  $connected = Get-ConnectedAdbDevices -Attempts 12 -DelayMs 1500 -AllowUnauthorizedWait
}
if ($connected.Count -eq 0) {
  $lan = Get-PrimaryLanIPv4
  Write-Host ""
  $adbSnap = (adb devices 2>$null | Out-String).Trim()
  if ($adbSnap) { Write-Host $adbSnap -ForegroundColor DarkGray }
  Write-Host "No Android device over USB (need status 'device', not offline/unauthorized)." -ForegroundColor Yellow
  Write-Host "  1. Unplug USB, wait 3s, replug (use a data cable, not charge-only)." -ForegroundColor Yellow
  Write-Host "  2. Phone: Developer options -> USB debugging ON; USB mode = File transfer." -ForegroundColor Yellow
  Write-Host "  3. Unlock phone -> tap Allow on RSA prompt (or revoke USB auth and replug)." -ForegroundColor Yellow
  Write-Host "  4. Run: npm run android:connect   then: npm run android:refresh" -ForegroundColor Yellow
  if ($lan) {
    Write-Host "  Wi-Fi only: npm run dev:mobile, then open on phone:" -ForegroundColor Yellow
    Write-Host "    http://${lan}:$primaryPort" -ForegroundColor Yellow
    Write-Host "    API in client/.env: http://${lan}:$apiPort" -ForegroundColor Yellow
  }
  Fail "No Android device detected. Enable USB debugging and run 'npm run android:connect'."
}
$deviceId = $connected[0]
Write-Step "Active device: $deviceId"

if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 25 -DelayMs 1200)) {
  Fail "Device $deviceId not online. Unplug USB, replug, unlock phone, tap Allow USB debugging, then run again."
}

if ($CleanMetro -and -not $SkipMetroStart) {
  Remove-ProjectExpoStarts -ProjectRoot $projectRoot
}

if ($SkipMetroStart) {
  Write-Step "Reusing Metro on $primaryPort (started by dev:mobile - will not kill or restart)"
  if (-not (Wait-ForMetro -TargetPort $primaryPort -TimeoutSec 120)) {
    Fail "Metro not ready on $primaryPort. Run: npm run dev:mobile"
  }
} else {

$metroReady = Test-MetroReady -TargetPort $primaryPort
if (Test-PortListening -PortToCheck $primaryPort -and -not $metroReady) {
  Write-WarnStep "Port $primaryPort is open but Metro is not responding (stale or duplicate server) - restarting"
  Remove-ProjectExpoStarts -ProjectRoot $projectRoot
  $portLine = netstat -ano 2>$null | Select-String "LISTENING" | Select-String "[:\.]$primaryPort\s" | Select-Object -First 1
  if ($portLine -match '\s+(\d+)\s*$') {
    Stop-Process -Id ([int]$Matches[1]) -Force -ErrorAction SilentlyContinue
  }
  Start-Sleep -Seconds 2
  $metroReady = $false
}
if (Test-PortListening -PortToCheck $primaryPort -and $metroReady -and -not $CleanMetro) {
  Write-Step "Metro already listening on $primaryPort (reusing - do not start a second server)"
} else {
  if (Test-PortListening -PortToCheck $primaryPort) {
    Write-WarnStep "Metro on $primaryPort not responding or -CleanMetro set - restarting"
    Remove-ProjectExpoStarts -ProjectRoot $projectRoot
    Start-Sleep -Seconds 2
  }
  Write-Step "Starting Expo on $primaryPort (localhost + USB adb reverse)."
  $metroArgs = if ($CleanMetro) { "-c" } else { "" }
  $env:REACT_NATIVE_MAX_METRO_WORKERS = [string]([Math]::Max(2, [Math]::Min(6, ([Environment]::ProcessorCount - 1))))
  $metroStartCmd = 'cd /d "{0}" && npx expo start {1} --dev-client --port {2} --host localhost' -f $projectRoot, $metroArgs.Trim(), $primaryPort
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $metroStartCmd
  if (-not (Wait-ForMetro -TargetPort $primaryPort -TimeoutSec 120)) {
    Fail "Metro did not become ready on port $primaryPort. Run 'npm run dev:mobile' from repo root and retry."
  }
}

}

# Metro startup can disturb USB; re-verify device before reverse/launch.
if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 8 -DelayMs 1000)) {
  Write-WarnStep "Device $deviceId dropped during Metro boot - repairing USB..."
  Repair-AdbUsbConnection
  $reconnected = Get-ConnectedAdbDevices -Attempts 12 -DelayMs 1500 -AllowUnauthorizedWait
  if ($reconnected.Count -gt 0) {
    $deviceId = $reconnected[0]
    Write-Step "Active device (reconnected): $deviceId"
  }
}

if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 15 -DelayMs 1000)) {
  $lan = Get-PrimaryLanIPv4
  if ($lan) {
    Write-WarnStep "USB unstable - launching over Wi-Fi (http://${lan}:$primaryPort)"
    if (-not $NoReload) {
      Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, force-stop, $androidPackage
      $metroUrl = [Uri]::EscapeDataString("http://${lan}:$primaryPort")
      Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, start, '-a', 'android.intent.action.VIEW', '-d', "exp+circle://expo-development-client/?url=$metroUrl"
    }
    Write-Host ""
    Write-Host "=== Circle mobile refresh (Wi-Fi) ===" -ForegroundColor Green
    Write-Host "Open on phone: http://${lan}:$primaryPort"
    exit 0
  }
  Fail "Device $deviceId offline. Replug USB, tap Allow, or use Wi-Fi URL above."
}

Write-Step "Resetting ADB reverse (device $deviceId)"
Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd reverse, '--remove-all'
Write-Step "Setting ADB reverse rules (device $deviceId)"
foreach ($rev in @(
  @($primaryPort, $primaryPort),
  $(if ($rnDefaultPort -ne $primaryPort) { @($rnDefaultPort, $primaryPort) } else { $null }),
  $(foreach ($p in $extraPorts) { @($p, $p) }),
  $(if ($apiPort -gt 0) { @($apiPort, $apiPort) } else { $null })
)) {
  if (-not $rev) { continue }
  $from = $rev[0]; $to = $rev[1]
  if ($from -ne $primaryPort -or $to -ne $primaryPort) {
    Write-Step "ADB reverse tcp:$from -> tcp:$to"
  }
  Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd reverse, "tcp:$from", "tcp:$to"
}

if ($apiPort -gt 0 -and -not (Test-PortListening -PortToCheck $apiPort)) {
  Write-WarnStep "No local API detected on port $apiPort. Start the server from /server (npm start)."
}

$launchOk = $true

if (-not $NoReload) {
  if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 10 -DelayMs 1000)) {
    Repair-AdbUsbConnection -HardRestart
    if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 12 -DelayMs 1200)) {
      Fail "Device $deviceId offline before launch. Run npm run android:connect, tap Allow on phone, retry."
    }
  }

  if (-not (Wait-ForMetroBundleWarm -TargetPort $primaryPort -TimeoutSec 300)) {
    Write-WarnStep "Bundle pre-build slow or failed - phone may still timeout on first open"
  }
  Write-Step "Force-stopping app so dev-client URL is applied"
  Invoke-AdbDevice -Serial $deviceId -Cmd shell, am, force-stop, $androidPackage
  Start-Sleep -Milliseconds 500
  # USB + adb reverse: localhost reaches this PC reliably (LAN IP fails on mobile data).
  $metroHost = 'localhost'
  Write-Step "Launching app (dev server http://${metroHost}:$primaryPort via adb reverse)"
  $metroUrl = [Uri]::EscapeDataString("http://${metroHost}:$primaryPort")
  Invoke-AdbDevice -Serial $deviceId -Cmd shell, am, start, '-a', 'android.intent.action.VIEW', '-d', "exp+circle://expo-development-client/?url=$metroUrl"
  Write-Step "Waiting for dev client to attach..."
  Start-Sleep -Seconds 8
  if (Test-MetroReady -TargetPort $primaryPort) {
    Write-Step "Reloading JS bundle (after runtime is up)"
    Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, broadcast, '-a', 'com.facebook.react.RELOAD'
    Start-Sleep -Seconds 3
    Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, broadcast, '-a', 'com.facebook.react.RELOAD'
  } else {
    Write-WarnStep "Skipped RELOAD - Metro not responding on $primaryPort"
  }
}

if (-not $NoReload) {
  $finalSnap = Get-AdbDeviceSnapshot
  if (-not ($finalSnap | Select-String -Pattern ('^\s*' + [regex]::Escape($deviceId) + '\s+device\s*$'))) {
    $launchOk = $false
    Write-WarnStep "Device not in 'device' state after launch. Run npm run android:connect and retry."
  }
}

Write-Host ""
Write-Host "=== Circle mobile refresh complete ===" -ForegroundColor Green
Write-Host "Device: $deviceId"
Write-Host "Primary Metro Port: $primaryPort"
$apiPortLabel = if ($apiPort -gt 0) { [string]$apiPort } else { 'remote' }
Write-Host "API Port: $apiPortLabel"
$reverseSummary = @(('tcp:{0} -> tcp:{0}' -f $primaryPort))
if ($rnDefaultPort -ne $primaryPort) {
  $reverseSummary += ('tcp:{0} -> tcp:{1} (RN default)' -f $rnDefaultPort, $primaryPort)
}
$reverseSummary += $extraPorts | ForEach-Object { ('tcp:{0} -> tcp:{0}' -f $_) }
Write-Host ('ADB reverse: ' + ($reverseSummary -join '; '))
Write-Host ('Reload Triggered: ' + [bool](-not $NoReload))
if (-not $launchOk) {
  exit 1
}
