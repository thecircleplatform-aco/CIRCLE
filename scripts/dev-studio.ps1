# Local Circle Studio stack: sandbox API + bridge/preview + real workspace editor.
$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path $PSScriptRoot -Parent

function Stop-ListenersOnPort([int]$Port) {
  $lines = netstat -ano 2>$null | Select-String ":$Port\s"
  foreach ($line in $lines) {
    if ($line -match '\s+(\d+)\s*$') {
      $procId = [int]$Matches[1]
      if ($procId -gt 0) {
        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
      }
    }
  }
}

Write-Host '[dev:studio] Freeing ports 3010, 3012, 5180, 5181...' -ForegroundColor Cyan
Stop-ListenersOnPort 3010
Stop-ListenersOnPort 3012
Stop-ListenersOnPort 5180
Stop-ListenersOnPort 5181
Start-Sleep -Seconds 2

$env:PORT = '3010'
$env:STUDIO_SANDBOX = '1'
$env:DATABASE_URL = "sqlite:$repoRoot/Studio/.data/sandbox.db"
$env:JWT_SECRET = 'studio-sandbox-dev-only-not-for-production'
$env:EXPO_PUBLIC_FORCE_LOCAL_API = 'false'
$env:EXPO_PUBLIC_CIRCLE_API_URL = 'http://localhost:3010'
$env:EXPO_PUBLIC_SOCKET_URL = 'http://localhost:3010'

Set-Location -LiteralPath $repoRoot

Write-Host ''
Write-Host '=== Circle Studio (real editor) ===' -ForegroundColor Green
Write-Host '  Editor:      http://localhost:5180/workspace/index.html'
Write-Host '  Sandbox API: http://localhost:3010/api/studio/health'
Write-Host '  Bridge:      http://localhost:3012/health'
Write-Host '  Preview:     http://localhost:5181'
Write-Host '  Dev Portal:  npm run studio:portal  (submissions/review on :5183)'
Write-Host '  Desktop IDE: npm run studio  (native shell + AI panel)'
Write-Host '  Demo login:  demo@circle.local / studio-demo  (reviewer: admin@circle.local)'
Write-Host ''

npx concurrently -k -n services,editor -c magenta,green `
  "node ./Studio/runtime/nativeHost.mjs" `
  "node ./Studio/runtime/uiServer.mjs"
