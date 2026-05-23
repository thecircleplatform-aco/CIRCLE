# Deploy API (server/) then Expo web (client/) to Fly.io.
# Prerequisite: fly auth login, billing current on Fly (org circle-598), OR Docker Desktop for --local-only.
#
# If Fly returns "overdue invoices" but you paid: wait ~30m, contact Fly support, or use local Docker:
#   $env:FLY_DEPLOY_LOCAL = '1'
#   npm run deploy:fly:all
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$localFlag = @()
if ($env:FLY_DEPLOY_LOCAL -eq '1') {
  $localFlag = @('--local-only')
  Write-Host 'FLY_DEPLOY_LOCAL=1: using local Docker (install Docker Desktop first).'
}

if ($localFlag.Count) { $env:FLY_DEPLOY_LOCAL = '1' }

Write-Host "=== 1/2 API (see server/fly.toml app name) ==="
& (Join-Path $PSScriptRoot 'fly-deploy.ps1')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "=== 2/2 Web (white-surf-6007 - client/fly.toml) ==="
& (Join-Path $PSScriptRoot 'fly-deploy-web.ps1')
exit $LASTEXITCODE
