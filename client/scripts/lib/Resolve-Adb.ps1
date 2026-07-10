# Resolves adb.exe on Windows when Android SDK platform-tools is not on PATH.

function Unescape-GradlePropertyPath([string]$Raw) {
  if (-not $Raw) { return $null }
  # local.properties uses Java escapes, e.g. sdk.dir=C\:\\Users\\Dell\\AppData\\Local\\Android\\Sdk
  $s = [regex]::Replace($Raw.Trim(), '\\(.)', { param($m) $m.Groups[1].Value })
  if ($s -match '^[A-Za-z]:[\\/]') {
    return $s
  }
  return $null
}

function Get-AndroidSdkDirFromLocalProperties([string]$ClientRoot) {
  $propsPath = Join-Path $ClientRoot 'android\local.properties'
  if (-not (Test-Path -LiteralPath $propsPath)) { return $null }
  foreach ($line in Get-Content -LiteralPath $propsPath) {
    if ($line -match '^\s*sdk\.dir\s*=\s*(.+)\s*$') {
      return Unescape-GradlePropertyPath -Raw $Matches[1]
    }
  }
  return $null
}

function Resolve-AdbPath([string]$ClientRoot) {
  if ($env:CIRCLE_ADB -and (Test-Path -LiteralPath $env:CIRCLE_ADB)) {
    return (Resolve-Path -LiteralPath $env:CIRCLE_ADB).Path
  }

  $cmd = Get-Command adb -ErrorAction SilentlyContinue
  if ($cmd -and $cmd.Source) {
    return $cmd.Source
  }

  $sdkRoots = @()
  foreach ($key in @('ANDROID_HOME', 'ANDROID_SDK_ROOT', 'ANDROID_SDK')) {
    $v = [Environment]::GetEnvironmentVariable($key)
    if ($v) { $sdkRoots += $v }
  }
  if ($ClientRoot) {
    $fromProps = Get-AndroidSdkDirFromLocalProperties -ClientRoot $ClientRoot
    if ($fromProps) { $sdkRoots += $fromProps }
  }
  if ($env:LOCALAPPDATA) {
    $sdkRoots += Join-Path $env:LOCALAPPDATA 'Android\Sdk'
  }

  foreach ($sdk in ($sdkRoots | Select-Object -Unique)) {
    if (-not $sdk) { continue }
    if (-not (Test-Path -LiteralPath $sdk)) { continue }
    $candidate = Join-Path $sdk 'platform-tools\adb.exe'
    if (Test-Path -LiteralPath $candidate) {
      return (Resolve-Path -LiteralPath $candidate).Path
    }
  }

  return $null
}

function Initialize-AdbEnvironment([string]$ClientRoot) {
  $adb = Resolve-AdbPath -ClientRoot $ClientRoot
  if (-not $adb) {
    $hint = @(
      'adb (Android Debug Bridge) was not found on PATH or in common SDK locations.',
      '',
      'Fix (pick one):',
      '  1. Android Studio -> SDK Manager -> install "Android SDK Platform-Tools"',
      '  2. Add to PATH:  %LOCALAPPDATA%\Android\Sdk\platform-tools',
      '  3. Set env ANDROID_HOME to your SDK folder (contains platform-tools\adb.exe)',
      '  4. Set env CIRCLE_ADB to the full path of adb.exe',
      '',
      'Then run:  npm run android:connect   then:  npm run android:refresh'
    ) -join [Environment]::NewLine
    throw $hint
  }

  $adbDir = Split-Path -Parent $adb
  $pathParts = $env:PATH -split ';' | Where-Object { $_ }
  if ($pathParts -notcontains $adbDir) {
    $env:PATH = "$adbDir;$env:PATH"
  }
  Start-AdbServerQuiet
  return $adb
}

function Start-AdbServerQuiet {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & adb start-server 2>&1 | Out-Null
  } finally {
    $ErrorActionPreference = $prev
  }
}

function Invoke-AdbOutput {
  param(
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$Arguments
  )
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    return @(& adb @Arguments 2>&1 | ForEach-Object { [string]$_ })
  } finally {
    $ErrorActionPreference = $prev
  }
}
