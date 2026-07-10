# Install Python venv + deps for circle-ai-models
$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = Split-Path -Parent $scriptDir
$modelsDir = Join-Path $repoRoot "circle-ai-models"
Set-Location $modelsDir

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
  Write-Host "Python 3.10+ required. Install from python.org" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path ".\.venv")) {
  python -m venv .venv
}

& .\.venv\Scripts\python.exe -m pip install --upgrade pip
& .\.venv\Scripts\pip.exe install -r requirements.txt
Write-Host "Done. Start with: npm run ai:models" -ForegroundColor Green
