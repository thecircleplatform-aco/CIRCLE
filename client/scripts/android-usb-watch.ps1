# Auto-refresh Circle on USB plug/reconnect (adb track-devices — no polling delay).
# Run alongside dev:mobile, or: npm run android:usb-watch
param(
  [switch]$SkipInitial
)

$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$clientRoot = Split-Path -Parent $scriptDir
$refreshScript = Join-Path $scriptDir 'android-refresh.ps1'

. (Join-Path $scriptDir 'lib\Resolve-Adb.ps1')
$null = Initialize-AdbEnvironment -ClientRoot $clientRoot

function Write-Watch([string]$Message, [string]$Color = 'Cyan') {
  Write-Host "[usb-watch] $Message" -ForegroundColor $Color
}

function Read-AdbDeviceSnapshot([System.IO.StreamReader]$Reader) {
  $devices = @{}
  while ($true) {
    $line = $Reader.ReadLine()
    if ($null -eq $line) { return $null }
    if ([string]::IsNullOrWhiteSpace($line)) { break }
    if ($line -match '^\s*(\S+)\s+(device|offline|unauthorized)\s*$' -and $Matches[1] -ne 'List') {
      $devices[$Matches[1]] = $Matches[2]
    }
  }
  return $devices
}

function Invoke-UsbAutoRefresh([string]$Serial) {
  Write-Watch "USB connected: $Serial - instant refresh" 'Green'
  & powershell -NoProfile -ExecutionPolicy Bypass -File $refreshScript `
    -SkipMetroStart -Instant -SkipAdbRestart -DeviceSerial $Serial
}

function Watch-AdbDevicesOnce([switch]$RunInitialRefresh) {
  Start-AdbServerQuiet

  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = 'adb'
  $psi.Arguments = 'track-devices'
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.CreateNoWindow = $true

  $proc = [System.Diagnostics.Process]::Start($psi)
  if (-not $proc) { return $false }
  $reader = $proc.StandardOutput

  try {
    $prev = Read-AdbDeviceSnapshot $reader
    if ($null -eq $prev) { return $false }

    if ($RunInitialRefresh) {
      foreach ($serial in $prev.Keys) {
        if ($prev[$serial] -eq 'device') {
          Invoke-UsbAutoRefresh -Serial $serial
          $script:lastRefreshAt[$serial] = Get-Date
          break
        }
      }
    }

    while (-not $reader.EndOfStream) {
      $curr = Read-AdbDeviceSnapshot $reader
      if ($null -eq $curr) { break }

      foreach ($serial in $curr.Keys) {
        $nowDevice = $curr[$serial] -eq 'device'
        $wasDevice = $prev.ContainsKey($serial) -and $prev[$serial] -eq 'device'
        if (-not $nowDevice -or $wasDevice) { continue }

        $last = $script:lastRefreshAt[$serial]
        if ($last -and ((Get-Date) - $last).TotalSeconds -lt $script:debounceSec) { continue }
        if ($script:refreshing) { continue }

        $script:refreshing = $true
        try {
          Invoke-UsbAutoRefresh -Serial $serial
          $script:lastRefreshAt[$serial] = Get-Date
        } finally {
          $script:refreshing = $false
        }
      }

      $prev = $curr
    }
  } finally {
    if (-not $proc.HasExited) {
      try { $proc.Kill() } catch { }
    }
    $reader.Close()
  }

  return $false
}

$script:refreshing = $false
$script:lastRefreshAt = @{}
$script:debounceSec = 3

Write-Watch 'Watching USB (replug cable = auto reload). Ctrl+C to stop.'

$initial = -not $SkipInitial
while ($true) {
  $ok = Watch-AdbDevicesOnce -RunInitialRefresh:$initial
  $initial = $false
  if ($ok) { break }
  Write-Watch 'ADB track-devices ended (ADB restart?) — reconnecting watcher in 2s...' 'Yellow'
  Start-Sleep -Seconds 2
}
