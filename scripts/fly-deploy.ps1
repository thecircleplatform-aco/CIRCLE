# Deploy the Circle API to Fly.io (fly.toml at repo root).
# Prerequisite: `fly auth login` once, or set FLY_API_TOKEN in the environment.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
Write-Host "Deploying from: $root"
fly auth whoami
fly deploy --ha=false
