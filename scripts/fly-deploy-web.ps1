# Deploy the Circle Expo web export to Fly.io (config: client/fly.toml, Dockerfile: client/Dockerfile.web).
# Prerequisite: `fly auth login` once, or set FLY_API_TOKEN in the environment.
#
# If Fly/Depot keeps reusing a stale image (old AppEntry-*.js), force a full rebuild:
#   $env:FLY_WEB_DEPLOY_NO_CACHE = '1'; npm run deploy:fly:web
$ErrorActionPreference = 'Stop'
$clientDir = Join-Path (Split-Path $PSScriptRoot -Parent) 'client'
Set-Location $clientDir
Write-Host "Fly: publishing ONLY the Expo web bundle (client/fly.toml + Dockerfile.web). API server is a separate app (server/fly.toml); not deployed by this script."
Write-Host "Deploying from: $clientDir"

$flyAuthOk = $false
try {
  & fly auth whoami 2>&1 | Out-Host
  if ($LASTEXITCODE -eq 0) { $flyAuthOk = $true }
} catch {
  $flyAuthOk = $false
}
if (-not $flyAuthOk) {
  Write-Host ""
  Write-Host "Fly.io: not logged in (or token expired). In an interactive terminal run:"
  Write-Host "  cd `"$clientDir`""
  Write-Host "  fly auth login"
  Write-Host ""
  Write-Host "If the app name in client/fly.toml is taken:"
  Write-Host "  fly apps create your-unique-name"
  Write-Host "  # then set app = `"your-unique-name`" in client/fly.toml"
  Write-Host ""
  Write-Host "After deploy, allow browser calls from these origins on the API (Fly app that hosts the Node server):"
  Write-Host "  cd server"
  Write-Host "  fly secrets set CORS_ORIGINS=`"https://circle-expo-web.fly.dev,http://localhost:8003,...,existing-origins`""
  Write-Host ""
  exit 1
}

$flyExtra = @()
if ($env:FLY_WEB_DEPLOY_NO_CACHE -eq '1') {
  $flyExtra += '--no-cache'
  Write-Host 'FLY_WEB_DEPLOY_NO_CACHE=1: building with --no-cache'
}
fly deploy --ha=false @flyExtra
