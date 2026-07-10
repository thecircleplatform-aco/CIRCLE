# Deploy the Circle API to Fly.io (config: server/fly.toml, Dockerfile: server/Dockerfile).
# Prerequisite: `fly auth login` once, or set FLY_API_TOKEN in the environment.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent
$serverDir = Join-Path $repoRoot 'server'
Set-Location $repoRoot
Write-Host "Syncing brand assets for status page..."
npm run brand:sync
Set-Location $serverDir
Write-Host "Deploying from: $serverDir"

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
  Write-Host "  cd `"$serverDir`""
  Write-Host "  fly auth login"
  Write-Host ""
  Write-Host "New account / new app name (if app name in fly.toml is taken or you want a fresh name):"
  Write-Host "  fly apps create --generate-name --save -y"
  Write-Host ""
  Write-Host "Required secrets before the app will stay healthy (see server/DEPLOY_FLY.md):"
  Write-Host "  fly secrets set DATABASE_URL=`"postgresql://...`" JWT_SECRET=`"16+ chars`" CORS_ORIGINS=`"https://...`""
  Write-Host "  fly secrets set FORCE_HTTPS=true PUBLIC_APP_URL=`"https://<your-app>.fly.dev`""
  Write-Host ""
  Write-Host "Then run this script again, or: fly deploy --ha=false"
  exit 1
}

$extra = @()
if ($env:FLY_DEPLOY_LOCAL -eq '1') { $extra += '--local-only' }
fly deploy --ha=false @extra
