# Create NEW Fly.io apps (API + Expo web), sync secrets from server/.env, deploy both.
# Prerequisite: fly auth login, Fly billing current, Docker OR Fly remote builders.
#
# Usage (from repo root):
#   .\scripts\fly-new-project.ps1
#   .\scripts\fly-new-project.ps1 -ApiAppName "my-circle-api" -WebAppName "my-circle-web"
#   $env:FLY_DEPLOY_LOCAL = '1'   # use local Docker instead of Depot remote builder
#
# If Fly reports overdue invoices: https://fly.io/dashboard/circle-598/billing

param(
  [string]$ApiAppName = '',
  [string]$WebAppName = '',
  [switch]$SkipDeploy,
  [switch]$SkipSecrets
)

$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot -Parent
$serverDir = Join-Path $root 'server'
$clientDir = Join-Path $root 'client'
$envFile = Join-Path $serverDir '.env'

function Write-Step($msg) { Write-Host "`n=== $msg ===" -ForegroundColor Cyan }

function Invoke-Fly {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = & fly @args 2>&1
    $code = $LASTEXITCODE
    $out | ForEach-Object { if ($_ -is [string]) { $_ } else { $_.ToString() } } | Out-Host
    return @{ Out = ($out | Out-String); Code = $code }
  } finally {
    $ErrorActionPreference = $prev
  }
}

function Assert-FlyAuth {
  $r = Invoke-Fly auth whoami
  if ($r.Code -ne 0) {
    Write-Host 'Run: fly auth login' -ForegroundColor Yellow
    exit 1
  }
}

function New-FlyAppName {
  param([string]$Hint)
  $r = Invoke-Fly apps create --generate-name
  $out = $r.Out.Trim()
  if ($r.Code -ne 0) { throw $out }
  if ($out -match 'New app created:\s*(\S+)') { return $Matches[1] }
  if ($out -match '(\S+)\s+created') { return $Matches[1] }
  throw "Could not parse new app name from: $out"
}

function Set-FlyTomlApp {
  param([string]$Path, [string]$AppName)
  $text = Get-Content $Path -Raw
  $text = $text -replace '(?m)^app\s*=\s*".*"$', "app = `"$AppName`""
  Set-Content -Path $Path -Value $text -NoNewline
}

function Set-ClientApiUrl {
  param([string]$ApiAppName)
  $path = Join-Path $clientDir 'fly.toml'
  $apiHost = if ($ApiAppName -match '\.fly\.dev$') { $ApiAppName } else { "$ApiAppName.fly.dev" }
  $url = "https://$apiHost"
  $text = Get-Content $path -Raw
  if ($text -match 'EXPO_PUBLIC_CIRCLE_API_URL\s*=') {
    $text = $text -replace 'EXPO_PUBLIC_CIRCLE_API_URL\s*=\s*"[^"]*"', "EXPO_PUBLIC_CIRCLE_API_URL = `"$url`""
  }
  Set-Content -Path $path -Value $text -NoNewline
  Write-Host "client/fly.toml EXPO_PUBLIC_CIRCLE_API_URL -> $url"
}

function Read-DotEnv {
  param([string]$Path)
  $map = @{}
  if (-not (Test-Path $Path)) { return $map }
  Get-Content $Path | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith('#')) { return }
    $eq = $line.IndexOf('=')
    if ($eq -lt 1) { return }
    $k = $line.Substring(0, $eq).Trim()
    $v = $line.Substring($eq + 1).Trim()
    if (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'"))) {
      $v = $v.Substring(1, $v.Length - 2)
    }
    $map[$k] = $v
  }
  return $map
}

function Push-ApiSecrets {
  param([string]$App, [string]$WebOrigin, [hashtable]$Env)
  $apiUrl = "https://$App.fly.dev"
  $cors = $Env['CORS_ORIGINS']
  if ($cors) {
    if ($cors -notmatch [regex]::Escape($WebOrigin)) {
      $cors = "$cors,$WebOrigin"
    }
  } else {
    $cors = "$WebOrigin,http://localhost:8005"
  }

  $pairs = @(
    "NODE_ENV=production",
    "PORT=8080",
    "FORCE_HTTPS=true",
    "PUBLIC_APP_URL=$apiUrl",
    "PUBLIC_API_URL=$apiUrl",
    "CORS_ORIGINS=$cors"
  )

  foreach ($key in @(
    'DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET', 'CIRCLE_JWT_SECRET',
    'R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_PUBLIC_BASE_URL',
    'DEEPSEEK_API_KEY', 'DEEPSEEK_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GEMINI_API_KEY',
    'GEMINI_MODEL', 'GEMINI_TIMEOUT_MS', 'DEEPSEEK_TRANSLATE_MODEL', 'DEEPSEEK_COMPANION_MODEL',
    'REALTIME_VOICE_WORKER_URL', 'EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL',
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM',
    'ADMIN_EMAIL_ALLOWLIST', 'PAYHERE_MERCHANT_ID', 'PAYHERE_MERCHANT_SECRET'
  )) {
    if ($Env[$key] -and $Env[$key].Trim()) {
      $pairs += "$key=$($Env[$key].Trim())"
    }
  }
  if (-not ($pairs | Where-Object { $_ -like 'JWT_SECRET=*' })) {
    Write-Host 'WARNING: JWT_SECRET missing in server/.env — set before production traffic.' -ForegroundColor Yellow
  }
  if (-not ($pairs | Where-Object { $_ -like 'DATABASE_URL=*' })) {
    Write-Host 'WARNING: DATABASE_URL missing in server/.env' -ForegroundColor Yellow
  }

  $argList = @('secrets', 'set', '--app', $App) + $pairs
  Write-Host "Setting $($pairs.Count) secrets on $App ..."
  $r = Invoke-Fly @argList
  if ($r.Code -ne 0) { throw 'fly secrets set failed' }
}

function Invoke-DeployWebPrebuilt {
  param([string]$Dir, [string]$App)
  Push-Location $Dir
  try {
    $env:FLY_WEB_PRODUCTION_BUILD = '1'
    $env:EXPO_PUBLIC_FORCE_LOCAL_API = 'false'
    $toml = Get-Content (Join-Path $Dir 'fly.toml') -Raw
    if ($toml -match 'EXPO_PUBLIC_CIRCLE_API_URL\s*=\s*"([^"]+)"') {
      $env:EXPO_PUBLIC_CIRCLE_API_URL = $Matches[1]
    }
    Write-Host "Building Expo web export locally..."
    npm run build:web:pwa
    if ($LASTEXITCODE -ne 0) { throw 'build:web:pwa failed' }
    $extra = @(
      '--ha=false', '--app', $App,
      '--dockerfile', 'Dockerfile.web.prebuilt',
      '--ignorefile', '.dockerignore.prebuilt'
    )
    if ($env:FLY_DEPLOY_LOCAL -eq '1') { $extra += '--local-only' }
    Write-Host "Deploying Web ($App) from $Dir (prebuilt dist/) ..."
    $r = Invoke-Fly deploy @extra
    if ($r.Code -ne 0) { throw 'deploy failed: Web' }
  } finally {
    Pop-Location
  }
}

function Invoke-Deploy {
  param([string]$Dir, [string]$App, [string]$Label)
  if ($Label -eq 'Web') {
    Invoke-DeployWebPrebuilt -Dir $Dir -App $App
    return
  }
  Push-Location $Dir
  try {
    $extra = @('--ha=false', '--app', $App)
    if ($env:FLY_DEPLOY_LOCAL -eq '1') { $extra += '--local-only' }
    Write-Host "Deploying $Label ($App) from $Dir ..."
    $r = Invoke-Fly deploy @extra
    if ($r.Code -ne 0) { throw "deploy failed: $Label" }
  } finally {
    Pop-Location
  }
}

Assert-FlyAuth

Write-Step 'Create Fly apps (API + web)'
if (-not $ApiAppName) {
  Write-Host 'Generating API app name...'
  $ApiAppName = New-FlyAppName -Hint 'api'
}
else {
  $r = Invoke-Fly apps create $ApiAppName
  if ($r.Code -ne 0 -and $r.Code -ne 1) { exit $r.Code }
}

if (-not $WebAppName) {
  Write-Host 'Generating web app name...'
  $WebAppName = New-FlyAppName -Hint 'web'
}
else {
  $r = Invoke-Fly apps create $WebAppName
  if ($r.Code -ne 0 -and $r.Code -ne 1) { exit $r.Code }
}

Write-Host "API app:  $ApiAppName  -> https://$ApiAppName.fly.dev"
Write-Host "Web app:  $WebAppName  -> https://$WebAppName.fly.dev"

Write-Step 'Update fly.toml'
Set-FlyTomlApp (Join-Path $serverDir 'fly.toml') $ApiAppName
Set-FlyTomlApp (Join-Path $clientDir 'fly.toml') $WebAppName
Set-ClientApiUrl $ApiAppName

$webOrigin = "https://$WebAppName.fly.dev"
if (-not $SkipSecrets) {
  Write-Step 'Sync secrets to API app'
  $envMap = Read-DotEnv $envFile
  Push-ApiSecrets -App $ApiAppName -WebOrigin $webOrigin -Env $envMap
}

if ($SkipDeploy) {
  Write-Host "`nSkipDeploy: done (apps + config + secrets only)." -ForegroundColor Green
  exit 0
}

Write-Step 'Deploy API (migrations run via release_command)'
Invoke-Deploy -Dir $serverDir -App $ApiAppName -Label 'API'

Write-Step 'Deploy Expo web'
Invoke-Deploy -Dir $clientDir -App $WebAppName -Label 'Web'

Write-Step 'Done'
Write-Host "API:  https://$ApiAppName.fly.dev/health"
Write-Host "Web:  $webOrigin"
Write-Host "Open the web app in a browser; voice transcription needs GEMINI + DEEPSEEK secrets on the API app."
