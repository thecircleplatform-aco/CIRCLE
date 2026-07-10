[CmdletBinding()]
param(
  [int]$Port = 0,
  [int]$ApiPort = 0,
  [switch]$CleanMetro,
  [switch]$NoReload,
  [switch]$SkipAdbRestart,
  [switch]$RestartAdb,
  # Set when dev-mobile.ps1 already started Metro - prevents killing/restarting a server that is still booting.
  [switch]$SkipMetroStart,
  # Skip 30MB bundle pre-warm + shorten launch waits (faster iteration; phone may load JS a few sec later).
  [switch]$Fast,
  # USB reconnect path: no force-stop, no attach wait, single reload (use with -SkipMetroStart).
  [switch]$Instant,
  # Warm Metro Android bundle only, then exit (no device required).
  [switch]$WarmBundleOnly,
  [string]$DeviceSerial = ''
)

$ErrorActionPreference = "Stop"

if ($Instant) {
  $Fast = $true
  $SkipMetroStart = $true
  $SkipAdbRestart = $true
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRootEarly = Split-Path -Parent $scriptDir
. (Join-Path $scriptDir 'lib\Resolve-Adb.ps1')
$script:AdbExe = Initialize-AdbEnvironment -ClientRoot $projectRootEarly
Write-Host "[circle-refresh] Using adb: $script:AdbExe" -ForegroundColor DarkGray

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
    $lines = @(Invoke-AdbOutput devices)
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
  return @(Invoke-AdbOutput devices)
}

function Repair-AdbUsbConnection([switch]$HardRestart) {
  Start-AdbServerQuiet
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
    $prevEap = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
      adb kill-server 2>&1 | Out-Null
      Start-Sleep -Seconds 2
      adb start-server 2>&1 | Out-Null
      adb reconnect 2>&1 | Out-Null
    } finally {
      $ErrorActionPreference = $prevEap
    }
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

function Test-MetroServesBundle([int]$TargetPort) {
  if (-not (Test-MetroReady -TargetPort $TargetPort)) { return $false }
  $uri = "http://127.0.0.1:$TargetPort/index.bundle?platform=android&dev=true&minify=false"
  try {
    $request = [System.Net.HttpWebRequest]::Create($uri)
    $request.Method = 'GET'
    $request.Timeout = 30000
    $request.ReadWriteTimeout = 30000
    $response = $request.GetResponse()
    $stream = $response.GetResponseStream()
    $buffer = New-Object byte[] 8192
    $read = $stream.Read($buffer, 0, $buffer.Length)
    $stream.Close()
    $response.Close()
    if ($read -lt 64) { return $false }
    $head = [Text.Encoding]::UTF8.GetString($buffer, 0, $read)
    if ($head -match 'InternalError|Failed to start watch|DebugServerException') { return $false }
    return $true
  } catch {
    return $false
  }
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

function Get-AndroidBundleUrls([int]$TargetPort) {
  $q = 'platform=android&dev=true&minify=false'
  return @(
    "http://127.0.0.1:$TargetPort/.expo/.virtual-metro-entry.bundle?$q",
    "http://127.0.0.1:$TargetPort/index.bundle?$q",
    "http://127.0.0.1:$TargetPort/index.js.bundle?$q"
  )
}

function Get-BundleWarmMarkerPath([string]$ProjectRoot) {
  Join-Path $ProjectRoot '.metro-android-warm.json'
}

function Test-MetroBundleRecentlyWarmed([string]$ProjectRoot, [int]$TargetPort, [int]$MaxAgeMinutes = 20) {
  $path = Get-BundleWarmMarkerPath $ProjectRoot
  if (-not (Test-Path -LiteralPath $path)) { return $false }
  try {
    $meta = Get-Content -LiteralPath $path -Raw | ConvertFrom-Json
    if ([int]$meta.port -ne $TargetPort) { return $false }
    if ([long]$meta.bytes -lt 5000000) { return $false }
    $warmedAt = [DateTime]::Parse([string]$meta.warmedAt)
    if (((Get-Date) - $warmedAt).TotalMinutes -gt $MaxAgeMinutes) { return $false }
    return (Test-MetroServesBundle -TargetPort $TargetPort)
  } catch {
    return $false
  }
}

function Set-MetroBundleWarmMarker([string]$ProjectRoot, [int]$TargetPort, [string]$BundleUrl, [long]$Bytes) {
  $path = Get-BundleWarmMarkerPath $ProjectRoot
  @{
    port = $TargetPort
    warmedAt = (Get-Date).ToString('o')
    bundleUrl = $BundleUrl
    bytes = $Bytes
  } | ConvertTo-Json | Set-Content -LiteralPath $path -Encoding UTF8
}

function Invoke-StreamBundleDownload([string]$Uri, [int]$TimeoutSec = 1200) {
  $request = [System.Net.HttpWebRequest]::Create($Uri)
  $request.Method = 'GET'
  $request.Timeout = $TimeoutSec * 1000
  $request.ReadWriteTimeout = $TimeoutSec * 1000
  $response = $request.GetResponse()
  try {
    $stream = $response.GetResponseStream()
    $buffer = New-Object byte[] 131072
    $total = 0L
    $lastLog = 0L
    while ($true) {
      $read = $stream.Read($buffer, 0, $buffer.Length)
      if ($read -le 0) { break }
      $total += $read
      if ($total - $lastLog -ge 5242880) {
        Write-Host ("  ... bundle {0} MB" -f [math]::Round($total / 1MB, 1)) -ForegroundColor DarkGray
        $lastLog = $total
      }
    }
    $stream.Close()
    return $total
  } finally {
    $response.Close()
  }
}

function Wait-ForMetroBundleWarm([string]$ProjectRoot, [int]$TargetPort, [int]$TimeoutSec = 1200) {
  if (Test-MetroBundleRecentlyWarmed -ProjectRoot $ProjectRoot -TargetPort $TargetPort) {
    Write-Step 'Android bundle still warm in Metro cache (skipping full pre-build)'
    return $true
  }

  $bundleUrls = Get-AndroidBundleUrls -TargetPort $TargetPort
  Write-Step 'Pre-building Android JS bundle on PC (avoids phone SocketTimeout)...'
  $deadline = (Get-Date).AddSeconds($TimeoutSec)
  while ((Get-Date) -lt $deadline) {
    if (-not (Test-MetroReady -TargetPort $TargetPort)) {
      Start-Sleep -Seconds 2
      continue
    }
    foreach ($uri in $bundleUrls) {
      try {
        $bytes = Invoke-StreamBundleDownload -Uri $uri -TimeoutSec ([Math]::Min(1200, [int]($deadline - (Get-Date)).TotalSeconds + 60))
        if ($bytes -gt 5000000) {
          Write-Step "Bundle ready ($([math]::Round($bytes / 1KB)) KB)"
          Set-MetroBundleWarmMarker -ProjectRoot $ProjectRoot -TargetPort $TargetPort -BundleUrl $uri -Bytes $bytes
          return $true
        }
      } catch {
        Write-WarnStep "Bundle attempt failed: $uri ($($_.Exception.Message))"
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

$projectRoot = $projectRootEarly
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
} elseif (-not $SkipAdbRestart) {
  Repair-AdbUsbConnection
}

if ($CleanMetro -and -not $SkipMetroStart) {
  Remove-ProjectExpoStarts -ProjectRoot $projectRoot
  $warmMarker = Get-BundleWarmMarkerPath $projectRoot
  if (Test-Path -LiteralPath $warmMarker) {
    Remove-Item -LiteralPath $warmMarker -Force -ErrorAction SilentlyContinue
  }
}

if ($SkipMetroStart) {
  Write-Step "Reusing Metro on $primaryPort (started by dev:mobile - will not kill or restart)"
  if (-not (Wait-ForMetro -TargetPort $primaryPort -TimeoutSec 240)) {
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
  if (Test-MetroServesBundle -TargetPort $primaryPort) {
    Write-Step "Metro already listening on $primaryPort (reusing - do not start a second server)"
  } else {
    Write-WarnStep "Metro on $primaryPort responds but cannot serve bundles - restarting"
    Remove-ProjectExpoStarts -ProjectRoot $projectRoot
    $portLine = netstat -ano 2>$null | Select-String "LISTENING" | Select-String "[:\.]$primaryPort\s" | Select-Object -First 1
    if ($portLine -match '\s+(\d+)\s*$') {
      Stop-Process -Id ([int]$Matches[1]) -Force -ErrorAction SilentlyContinue
    }
    Start-Sleep -Seconds 2
    $metroReady = $false
  }
}
if (-not (Test-PortListening -PortToCheck $primaryPort -and $metroReady -and -not $CleanMetro)) {
  if (Test-PortListening -PortToCheck $primaryPort) {
    Write-WarnStep "Metro on $primaryPort not responding or -CleanMetro set - restarting"
    Remove-ProjectExpoStarts -ProjectRoot $projectRoot
    Start-Sleep -Seconds 2
  }
  Write-Step "Starting Expo on $primaryPort (localhost + USB adb reverse)."
  $metroArgs = if ($CleanMetro) { "-c" } else { "" }
  $maxWorkers = [Math]::Max(2, [Math]::Min(6, ([Environment]::ProcessorCount - 1)))
  $env:REACT_NATIVE_MAX_METRO_WORKERS = [string]$maxWorkers
  $metroStartCmd = (
    'cd /d "{0}" && node ./scripts/ensure-chat-assets.mjs && powershell -NoProfile -ExecutionPolicy Bypass -File ./scripts/patch-metro-watch-timeout.ps1 && ' +
    'set REACT_NATIVE_MAX_METRO_WORKERS={3}&& set CHOKIDAR_USEPOLLING=1&& set CHOKIDAR_INTERVAL=1000&& set EXPO_NO_METRO_WORKSPACE_ROOT=1&& ' +
    'npx expo start {1} --dev-client --port {2} --host localhost'
  ) -f $projectRoot, $metroArgs.Trim(), $primaryPort, $maxWorkers
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $metroStartCmd
  if (-not (Wait-ForMetro -TargetPort $primaryPort -TimeoutSec 240)) {
    Fail "Metro did not become ready on port $primaryPort. Run 'npm run dev:mobile' from repo root and retry."
  }
}

}

$bundleWarmNeeded = (-not $NoReload) -or $WarmBundleOnly
if ($bundleWarmNeeded -and -not $Fast) {
  if (-not (Test-MetroBundleRecentlyWarmed -ProjectRoot $projectRoot -TargetPort $primaryPort)) {
    Write-Step 'Warming Android bundle on PC before phone launch...'
    if (-not (Wait-ForMetroBundleWarm -ProjectRoot $projectRoot -TargetPort $primaryPort -TimeoutSec 1200)) {
      Fail "Metro bundle pre-build failed on port $primaryPort. Keep Metro running and retry."
    }
  } else {
    Write-Step 'Android bundle already warm (cached)'
  }
} elseif ($bundleWarmNeeded -and $Fast) {
  if (-not (Test-MetroBundleRecentlyWarmed -ProjectRoot $projectRoot -TargetPort $primaryPort)) {
    Write-WarnStep 'Fast mode but bundle not warm - pre-building anyway (prevents SocketTimeout)'
    if (-not (Wait-ForMetroBundleWarm -ProjectRoot $projectRoot -TargetPort $primaryPort -TimeoutSec 1200)) {
      Fail "Metro bundle pre-build failed. Run: npm run android:refresh (without :fast)"
    }
  } else {
    Write-Step 'Fast refresh - reusing warm bundle cache'
  }
}

if ($WarmBundleOnly) {
  Write-Step 'Bundle warm complete'
  exit 0
}

$connectAttempts = if ($Instant) { 8 } else { 24 }
$connectDelayMs = if ($Instant) { 350 } else { 1500 }
$connected = Get-ConnectedAdbDevices -Attempts $connectAttempts -DelayMs $connectDelayMs -AllowUnauthorizedWait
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
$deviceId = if ($DeviceSerial) { $DeviceSerial } else { $connected[0] }
Write-Step "Active device: $deviceId"

$onlineAttempts = if ($Instant) { 8 } else { 25 }
$onlineDelayMs = if ($Instant) { 300 } else { 1200 }
if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts $onlineAttempts -DelayMs $onlineDelayMs)) {
  Fail "Device $deviceId not online. Unplug USB, replug, unlock phone, tap Allow USB debugging, then run again."
}

# Metro + bundle warm already completed above.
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

if (-not $Instant) {
  Write-Step "Resetting ADB reverse (device $deviceId)"
  Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd reverse, '--remove-all'
}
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
  if (-not $Instant) {
    if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 10 -DelayMs 1000)) {
      Repair-AdbUsbConnection -HardRestart
      if (-not (Wait-AdbDeviceOnline -Serial $deviceId -Attempts 12 -DelayMs 1200)) {
        Fail "Device $deviceId offline before launch. Run npm run android:connect, tap Allow on phone, retry."
      }
    }
  }

  $metroHost = 'localhost'
  $metroUrl = [Uri]::EscapeDataString("http://${metroHost}:$primaryPort")

  if ($Instant) {
    Write-Step 'USB reconnect - instant reload'
    Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, broadcast, '-a', 'com.facebook.react.RELOAD'
    Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, start, '-a', 'android.intent.action.VIEW', '-d', "exp+circle://expo-development-client/?url=$metroUrl"
    Start-Sleep -Milliseconds 500
    if (Test-MetroReady -TargetPort $primaryPort) {
      Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, broadcast, '-a', 'com.facebook.react.RELOAD'
    }
  } else {
    if ($Fast) {
      Write-Step 'Fast refresh - shorter attach wait (bundle already warm)'
    }
    Write-Step "Force-stopping app so dev-client URL is applied"
    Invoke-AdbDevice -Serial $deviceId -Cmd shell, am, force-stop, $androidPackage
    Start-Sleep -Milliseconds 500
    Write-Step "Launching app (dev server http://${metroHost}:$primaryPort via adb reverse)"
    Invoke-AdbDevice -Serial $deviceId -Cmd shell, am, start, '-a', 'android.intent.action.VIEW', '-d', "exp+circle://expo-development-client/?url=$metroUrl"
    $attachWaitSec = if ($Fast) { 4 } else { 8 }
    Write-Step "Waiting for dev client to attach ($attachWaitSec sec)..."
    Start-Sleep -Seconds $attachWaitSec
    if (Test-MetroReady -TargetPort $primaryPort) {
      Write-Step "Reloading JS bundle (after runtime is up)"
      Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, broadcast, '-a', 'com.facebook.react.RELOAD'
      if (-not $Fast) {
        Start-Sleep -Seconds 3
        Invoke-AdbDevice -Serial $deviceId -AllowFail -Cmd shell, am, broadcast, '-a', 'com.facebook.react.RELOAD'
      }
    } else {
      Write-WarnStep "Skipped RELOAD - Metro not responding on $primaryPort"
    }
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
