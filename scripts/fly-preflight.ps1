# Quick Fly + production URL checks before deploy.
$ErrorActionPreference = 'Continue'

function Test-Url($label, $url) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 15
    Write-Host "[OK] $label HTTP $($r.StatusCode)" -ForegroundColor Green
    return $true
  } catch {
    $code = $_.Exception.Response.StatusCode.value__
    if ($code) {
      Write-Host "[FAIL] $label HTTP $code" -ForegroundColor Red
    } else {
      Write-Host "[FAIL] $label $($_.Exception.Message)" -ForegroundColor Red
    }
    return $false
  }
}

Write-Host ""
Write-Host "=== Fly account ===" -ForegroundColor Cyan
& fly auth whoami 2>&1 | Out-Host
& fly apps list 2>&1 | Out-Host

Write-Host ""
Write-Host "=== Production endpoints (may be another Fly org) ===" -ForegroundColor Cyan
[void](Test-Url 'API /health' 'https://status.thecircleplatform.org/health')
[void](Test-Url 'API fly.dev' 'https://silent-frost-6804.fly.dev/health')
[void](Test-Url 'Expo web /health' 'https://circle-expo-web.fly.dev/health')
[void](Test-Url 'Personal API (often suspended)' 'https://cool-cherry-4806.fly.dev/health')
[void](Test-Url 'Personal web (often suspended)' 'https://white-surf-6007.fly.dev/health')

Write-Host ""
Write-Host "If deploy fails with trial has ended, add a card: https://fly.io/trial" -ForegroundColor Yellow
Write-Host "Production apps may use a different Fly login than personal trial apps."
Write-Host ""
