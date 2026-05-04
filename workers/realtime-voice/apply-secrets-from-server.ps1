# Syncs Worker secrets from server/.env (gitignored). Does not print secret values.
# Optional: set $env:CF_API_TOKEN before running to push Cloudflare API token (RealtimeKit REST).
# Requires: wrangler logged in (npx wrangler login).

$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent (Split-Path -Parent $here)
$serverEnv = Join-Path $repoRoot 'server\.env'
if (-not (Test-Path -LiteralPath $serverEnv)) {
  Write-Error "Missing server/.env - copy from server/.env.example and fill values."
}

$map = @{}
Get-Content -LiteralPath $serverEnv | ForEach-Object {
  $line = $_.Trim()
  if ($line -match '^\s*#' -or $line -eq '') { return }
  if ($line -match '^([A-Za-z0-9_]+)\s*=\s*(.*)$') {
    $map[$matches[1]] = $matches[2].Trim()
  }
}

function Set-WranglerSecret([string]$Name, [string]$Value) {
  if ([string]::IsNullOrWhiteSpace($Value)) {
    Write-Warning "Skip $Name (empty)."
    return
  }
  $Value | npx wrangler secret put $Name
  if ($LASTEXITCODE -ne 0) { throw "wrangler secret put $Name failed" }
}

Push-Location $here
try {
  if ($map['JWT_SECRET']) { Set-WranglerSecret 'JWT_SECRET' $map['JWT_SECRET'] }
  if ($map['DATABASE_URL']) { Set-WranglerSecret 'NEON_DATABASE_URL' $map['DATABASE_URL'] }
  if ($map['JWT_SECRET']) { Set-WranglerSecret 'ADMIN_JWT_SECRET' $map['JWT_SECRET'] }
  if ($env:CF_API_TOKEN) {
    Set-WranglerSecret 'CF_API_TOKEN' $env:CF_API_TOKEN.Trim()
  } else {
    Write-Host "Tip: set CF_API_TOKEN in Cloudflare (Realtime Kit), then:" -ForegroundColor Cyan
    Write-Host "  `$env:CF_API_TOKEN = '...'; .\apply-secrets-from-server.ps1" -ForegroundColor Cyan
  }
} finally {
  Pop-Location
}

Write-Host "Done. Add REALTIMEKIT_APP_ID in wrangler.toml, then: npx wrangler deploy" -ForegroundColor Green
