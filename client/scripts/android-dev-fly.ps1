[CmdletBinding()]
param(
  [string]$ApiUrl = 'https://cool-cherry-4806.fly.dev',
  [switch]$SkipFlyDeploy,
  [switch]$SkipInstall
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
  Write-Host "[circle-android-fly] $Message" -ForegroundColor Cyan
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$clientRoot = Split-Path -Parent $scriptDir
$repoRoot = Split-Path -Parent $clientRoot
. (Join-Path $scriptDir 'lib\Resolve-Adb.ps1')
Initialize-AdbEnvironment -ClientRoot $clientRoot | Out-Null
$apkPath = Join-Path $clientRoot 'android\app\build\outputs\apk\debug\app-debug.apk'
$envFly = Join-Path $clientRoot '.env.fly'
$envLocal = Join-Path $clientRoot '.env'

$apiUrl = $apiUrl.Trim().TrimEnd('/')
$socketUrl = $apiUrl

Write-Step "Production API: $apiUrl"

if (-not $SkipFlyDeploy) {
  Write-Step "Deploying Circle API to Fly.io (server/)"
  & (Join-Path $repoRoot 'scripts\fly-deploy.ps1')
  if ($LASTEXITCODE -ne 0) {
    throw "Fly API deploy failed (exit $LASTEXITCODE). Fix auth/billing then retry, or use -SkipFlyDeploy."
  }
}

Write-Step "Applying client/.env.fly for APK bake-in"
if (Test-Path -LiteralPath $envFly) {
  Copy-Item -LiteralPath $envFly -Destination $envLocal -Force
} else {
  @(
    "EXPO_PUBLIC_CIRCLE_API_URL=$apiUrl"
    "EXPO_PUBLIC_SOCKET_URL=$socketUrl"
  ) | Set-Content -LiteralPath $envLocal -Encoding utf8
}

$env:EXPO_PUBLIC_CIRCLE_API_URL = $apiUrl
$env:EXPO_PUBLIC_SOCKET_URL = $socketUrl

Set-Location -LiteralPath $clientRoot
Write-Step "Building debug dev-client APK (Gradle assembleDebug; may take 15-40 min)"
node ./scripts/android-assemble-dev.mjs
if ($LASTEXITCODE -ne 0) { throw "Gradle assembleDebug failed." }

if (-not (Test-Path -LiteralPath $apkPath)) {
  throw "APK not found at $apkPath"
}

if (-not $SkipInstall) {
  $devices = @(adb devices 2>$null | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^\S+\s+device\s*$' })
  if ($devices.Count -eq 0) {
    Write-Host "[circle-android-fly] No device - APK ready: $apkPath" -ForegroundColor Yellow
    exit 0
  }
  Write-Step "Installing $apkPath"
  adb install -r $apkPath
  if ($LASTEXITCODE -ne 0) {
    throw "adb install failed."
  }
  Write-Step "Launching com.anonymous.circle"
  adb shell monkey -p com.anonymous.circle -c android.intent.category.LAUNCHER 1 | Out-Null
}

Write-Host ""
Write-Host "=== Dev APK (Fly API) ready ===" -ForegroundColor Green
Write-Host "APK: $apkPath"
Write-Host "API: $apiUrl"
Write-Host 'Note: Dev client loads JS from Metro when developing. API calls use the Fly URL above.'
