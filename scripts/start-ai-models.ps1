# Start Circle AI models sidecar (local)
$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$modelsDir = Join-Path $repoRoot "circle-ai-models"
Set-Location $modelsDir

if (-not (Test-Path ".\.venv\Scripts\python.exe")) {
  Write-Host "Run first: npm run ai:models:install" -ForegroundColor Yellow
  exit 1
}

& .\.venv\Scripts\python.exe main.py
