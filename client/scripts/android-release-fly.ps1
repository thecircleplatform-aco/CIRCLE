[CmdletBinding()]
param(
  [string]$ApiUrl = 'https://cool-cherry-4806.fly.dev',
  [switch]$SkipFlyDeploy,
  [switch]$SkipInstall,
  [switch]$SkipWebDeploy
)

$ErrorActionPreference = 'Stop'

function Write-Step([string]$Message) {
  Write-Host "[circle-release-fly] $Message" -ForegroundColor Cyan
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$clientRoot = Split-Path -Parent $scriptDir
$repoRoot = Split-Path -Parent $clientRoot
. (Join-Path $scriptDir 'lib\Resolve-Adb.ps1')
Initialize-AdbEnvironment -ClientRoot $clientRoot | Out-Null
$releasesDir = Join-Path $clientRoot 'releases'
$apkRelease = Join-Path $clientRoot 'android\app\build\outputs\apk\release\app-release.apk'
$envFly = Join-Path $clientRoot '.env.fly'
$envDev = Join-Path $clientRoot '.env.dev'
$envLocal = Join-Path $clientRoot '.env'
$envBackup = Join-Path $clientRoot '.env.pre-release.bak'

$apiUrl = $ApiUrl.Trim().TrimEnd('/')
$socketUrl = $apiUrl

Write-Step "Production API: $apiUrl"

if (-not $SkipFlyDeploy) {
  Write-Step "Deploying Circle API to Fly.io (server/)"
  & (Join-Path $repoRoot 'scripts\fly-deploy.ps1')
  if ($LASTEXITCODE -ne 0) {
    throw "Fly API deploy failed (exit $LASTEXITCODE). Run fly auth login, then retry or use -SkipFlyDeploy."
  }
  try {
    $health = Invoke-RestMethod -Uri "$apiUrl/health" -TimeoutSec 30
    Write-Step "API health OK (port $($health.port))"
  } catch {
    Write-Warning "Could not reach $apiUrl/health yet - deploy may still be rolling out."
  }
}

if (-not $SkipWebDeploy) {
  Write-Step "Deploying Expo web to Fly.io (client/)"
  & (Join-Path $repoRoot 'scripts\fly-deploy-web.ps1')
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Web deploy failed (exit $LASTEXITCODE). API APK can still work; retry web later."
  }
}

if (Test-Path -LiteralPath $envLocal) {
  Copy-Item -LiteralPath $envLocal -Destination $envBackup -Force
}

Write-Step "Applying client/.env.fly for release APK (Fly URLs baked into bundle)"
if (Test-Path -LiteralPath $envFly) {
  Copy-Item -LiteralPath $envFly -Destination $envLocal -Force
} else {
  @(
    'EXPO_PUBLIC_FORCE_LOCAL_API=false',
    "EXPO_PUBLIC_CIRCLE_API_URL=$apiUrl",
    "EXPO_PUBLIC_SOCKET_URL=$socketUrl",
    'EXPO_PUBLIC_REVENUECAT_DISABLED=true'
  ) | Set-Content -LiteralPath $envLocal -Encoding utf8
}

$env:EXPO_PUBLIC_FORCE_LOCAL_API = 'false'
$env:EXPO_PUBLIC_CIRCLE_API_URL = $apiUrl
$env:EXPO_PUBLIC_SOCKET_URL = $socketUrl
if (-not $env:EXPO_PUBLIC_REVENUECAT_DISABLED) {
  $env:EXPO_PUBLIC_REVENUECAT_DISABLED = 'true'
}

Set-Location -LiteralPath $clientRoot

if (-not (Test-Path -LiteralPath (Join-Path $clientRoot 'android\gradlew.bat'))) {
  Write-Step "Running expo prebuild (android/)"
  npx expo prebuild --platform android --no-install
  if ($LASTEXITCODE -ne 0) { throw 'expo prebuild failed.' }
}

Write-Step 'Building release APK (Gradle clean assembleRelease; may take 15 to 40 min)'
node ./scripts/android-assemble-release.mjs --clean
if ($LASTEXITCODE -ne 0) { throw 'Gradle assembleRelease failed.' }

if (-not (Test-Path -LiteralPath $apkRelease)) {
  $alt = Get-ChildItem -Path (Join-Path $clientRoot 'android\app\build\outputs\apk\release') -Filter '*.apk' -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $alt) { throw "Release APK not found under android/app/build/outputs/apk/release/" }
  $apkRelease = $alt.FullName
}

if (-not (Test-Path -LiteralPath $releasesDir)) {
  New-Item -ItemType Directory -Path $releasesDir | Out-Null
}
$version = '2.0.0'
try {
  $appJson = Get-Content (Join-Path $clientRoot 'app.json') -Raw | ConvertFrom-Json
  if ($appJson.expo.version) { $version = [string]$appJson.expo.version }
} catch { }
$stamp = Get-Date -Format 'yyyyMMdd-HHmm'
$outApk = Join-Path $releasesDir "circle-$version-fly-$stamp.apk"
Copy-Item -LiteralPath $apkRelease -Destination $outApk -Force

if (-not $SkipInstall) {
  $devices = @(adb devices 2>$null | ForEach-Object { [string]$_ } | Where-Object { $_ -match '^\S+\s+device\s*$' })
  if ($devices.Count -eq 0) {
    Write-Host "[circle-release-fly] No device - install manually: $outApk" -ForegroundColor Yellow
  } else {
    Write-Step "Installing $outApk"
    adb install -r $outApk
    if ($LASTEXITCODE -ne 0) { throw 'adb install failed.' }
    adb shell monkey -p com.anonymous.circle -c android.intent.category.LAUNCHER 1 | Out-Null
  }
}

Write-Host ''
Write-Host '=== Circle release APK (Fly backend) ready ===' -ForegroundColor Green
Write-Host "APK (build): $apkRelease"
Write-Host "APK (copy):  $outApk"
Write-Host "API:         $apiUrl"
Write-Host 'This is a standalone release build - no Metro required on the phone.'

if (Test-Path -LiteralPath $envDev) {
  Copy-Item -LiteralPath $envDev -Destination $envLocal -Force
  Write-Step 'Restored client/.env.dev for local Metro/USB dev'
} elseif (Test-Path -LiteralPath $envBackup) {
  Copy-Item -LiteralPath $envBackup -Destination $envLocal -Force
  Write-Step 'Restored client/.env from pre-release backup'
}
