# Repair USB ADB link only (no Metro). Run before android:refresh when phone shows offline/unauthorized.
$ErrorActionPreference = 'Continue'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$clientRoot = Split-Path -Parent $scriptDir
. (Join-Path $scriptDir 'lib\Resolve-Adb.ps1')
$script:AdbExe = Initialize-AdbEnvironment -ClientRoot $clientRoot
Write-Host "[android-connect] Using adb: $script:AdbExe" -ForegroundColor DarkGray

function Write-Step([string]$Message) {
  Write-Host "[android-connect] $Message" -ForegroundColor Cyan
}

function Write-WarnStep([string]$Message) {
  Write-Host "[android-connect] $Message" -ForegroundColor Yellow
}

function Get-Snapshot {
  return @(adb devices 2>$null | ForEach-Object { [string]$_ })
}

Write-Step 'Starting ADB...'
adb start-server 2>$null | Out-Null

$snap = Get-Snapshot
if ($snap | Select-String -Pattern '\s+offline\s*$') {
  Write-WarnStep 'Offline - run: adb reconnect offline / adb usb'
  & adb reconnect offline 2>&1 | Out-Null
  & adb reconnect 2>&1 | Out-Null
  & adb usb 2>&1 | Out-Null
  Start-Sleep -Seconds 2
}

$snap = Get-Snapshot
if ($snap | Select-String -Pattern '\s+unauthorized\s*$') {
  Write-WarnStep 'Unauthorized - unlock phone and tap Allow on USB debugging.'
}

$ready = $false
for ($i = 0; $i -lt 30; $i++) {
  $snap = Get-Snapshot
  $device = @($snap | Select-String -Pattern '^\s*(\S+)\s+device\s*$')
  if ($device.Count -gt 0) {
    $serial = $device[0].Matches[1].Value
    Write-Host ''
    Write-Host "=== USB ready: $serial ===" -ForegroundColor Green
    adb -s $serial reverse --list 2>$null
    Write-Host ''
    Write-Host 'Next: npm run android:refresh  (or replug USB if android:usb-watch is running)' -ForegroundColor Green
    $ready = $true
    exit 0
  }

  if ($snap | Select-String -Pattern '\s+unauthorized\s*$') {
    if ($i -eq 0) {
      Write-WarnStep 'Waiting for you to tap Allow on the phone...'
    }
  } elseif ($snap | Select-String -Pattern '\s+offline\s*$') {
    if (($i % 6) -eq 5) {
      Write-WarnStep 'Still offline - replug USB cable (data port), File transfer mode.'
      & adb reconnect offline 2>&1 | Out-Null
      & adb usb 2>&1 | Out-Null
    }
  } elseif ($i -eq 10) {
    Write-WarnStep 'No device — trying one ADB server restart...'
    & adb kill-server 2>&1 | Out-Null
    Start-Sleep -Seconds 2
    & adb start-server 2>&1 | Out-Null
    & adb reconnect 2>&1 | Out-Null
  }

  Start-Sleep -Seconds 1
}

Write-Host ''
if ($snap) { Write-Host ($snap -join "`n") -ForegroundColor DarkGray }
Write-Host 'Could not get a device in "device" state.' -ForegroundColor Red
Write-Host '  1. Unplug USB, wait 3s, replug (data cable).' -ForegroundColor Yellow
Write-Host '  2. Developer options -> USB debugging ON; USB = File transfer.' -ForegroundColor Yellow
Write-Host '  3. Unlock phone -> Allow RSA prompt.' -ForegroundColor Yellow
Write-Host '  4. Optional: Revoke USB debugging authorizations, then replug.' -ForegroundColor Yellow
Write-Host '  5. Run this script again, then npm run android:refresh' -ForegroundColor Yellow
exit 1
