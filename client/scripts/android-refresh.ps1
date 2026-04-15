[CmdletBinding()]
param(
  [int]$Port = 0,
  [int]$ApiPort = 0,
  [switch]$CleanMetro,
  [switch]$NoReload,
  [switch]$SkipAdbRestart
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

function Get-ConnectedAdbDevices([int]$Attempts = 8, [int]$DelayMs = 1200) {
  for ($i = 0; $i -lt $Attempts; $i++) {
    $adbLines = @(adb devices 2>$null | ForEach-Object { [string]$_ })
    $unauthorized = @($adbLines | Select-String -Pattern "unauthorized")
    if ($unauthorized.Count -gt 0) {
      Fail "Device is unauthorized. Reconnect USB and accept the RSA prompt, then run this command again."
    }

    $connected = @()
    foreach ($line in $adbLines) {
      if ($line -match "^\s*([A-Za-z0-9:_\.-]+)\s+device\s*$") {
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
  if (-not (Test-Path -LiteralPath $PackageJsonPath)) { return 8003 }
  $raw = Get-Content -LiteralPath $PackageJsonPath -Raw
  $obj = $raw | ConvertFrom-Json
  $startScript = [string]$obj.scripts.start
  if ($startScript -match "--port\s+(\d+)") {
    return [int]$Matches[1]
  }
  return 8003
}

function Test-PortListening([int]$PortToCheck) {
  $out = netstat -ano | Select-String -Pattern "LISTENING" | Select-String -Pattern "[:\.]$PortToCheck\s"
  return ($null -ne $out -and $out.Count -gt 0)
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

function Get-ApiPortFromClientEnv([string]$EnvPath) {
  if (-not (Test-Path -LiteralPath $EnvPath)) { return 3004 }
  $line = Get-Content -LiteralPath $EnvPath | Where-Object {
    $_ -match "^\s*EXPO_PUBLIC_CIRCLE_API_URL\s*="
  } | Select-Object -First 1
  if (-not $line) { return 3004 }
  $value = ($line -split "=", 2)[1].Trim().Trim("'`"")
  if (-not $value) { return 3004 }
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
    return 3004
  } catch {
    Write-WarnStep "Could not parse EXPO_PUBLIC_CIRCLE_API_URL in .env. Using API port 3004."
  }
  return 3004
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
$extraPorts = @(@(8081, 8003, 19000, 19001) + @($apiPort)) | Where-Object { $_ -gt 0 -and $_ -ne $primaryPort } | Select-Object -Unique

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

if (-not $SkipAdbRestart) {
  Write-Step "Restarting ADB server"
  adb kill-server | Out-Null
  adb start-server | Out-Null
}

$connected = Get-ConnectedAdbDevices -Attempts 8 -DelayMs 1200
if ($connected.Count -eq 0 -and -not $SkipAdbRestart) {
  Write-WarnStep "Device not visible after ADB restart. Retrying detection without restart..."
  $connected = Get-ConnectedAdbDevices -Attempts 6 -DelayMs 1200
}
if ($connected.Count -eq 0) {
  Fail "No Android device detected. Enable USB debugging and run 'adb devices'."
}
$deviceId = $connected[0]
Write-Step "Active device: $deviceId"

if ($CleanMetro) {
  Remove-ProjectExpoStarts -ProjectRoot $projectRoot
}

if (-not (Test-PortListening -PortToCheck $primaryPort)) {
  Write-Step "Metro not listening on $primaryPort. Starting clean Metro."
  Start-Process -FilePath "cmd.exe" -ArgumentList "/c", "cd /d `"$projectRoot`" && npx expo start -c --dev-client --port $primaryPort --host localhost"
  if (-not (Wait-ForPort -TargetPort $primaryPort -TimeoutSec 45)) {
    Fail "Metro did not come up on port $primaryPort."
  }
}

Write-Step "Resetting ADB reverse rules"
adb reverse --remove-all | Out-Null
adb reverse "tcp:$primaryPort" "tcp:$primaryPort" | Out-Null
foreach ($p in $extraPorts) {
  $revOut = adb reverse "tcp:$p" "tcp:$p" 2>&1
  if ($LASTEXITCODE -ne 0) {
    Write-WarnStep "ADB reverse tcp:$p failed: $revOut"
  }
}

if ($apiPort -gt 0 -and -not (Test-PortListening -PortToCheck $apiPort)) {
  Write-WarnStep "No local API detected on port $apiPort. Start the server from /server (npm start)."
}

if (-not $NoReload) {
  Write-Step "Triggering JS reload and launching app"
  adb shell am broadcast -a com.facebook.react.RELOAD | Out-Null
  adb shell am start -n "$androidPackage/.MainActivity" | Out-Null
}

Write-Host ""
Write-Host "=== Circle mobile refresh complete ===" -ForegroundColor Green
Write-Host "Device: $deviceId"
Write-Host "Primary Metro Port: $primaryPort"
Write-Host "API Port: $(if ($apiPort -gt 0) { $apiPort } else { 'remote' })"
Write-Host "Reversed Ports: $($primaryPort), $($extraPorts -join ', ')"
Write-Host "Reload Triggered: $([bool](-not $NoReload))"
