# Windows: large client/ graphs can exceed Metro's default 4 min watch startup deadline.
$ErrorActionPreference = 'Stop'
$watcher = Join-Path $PSScriptRoot '..\node_modules\@expo\metro\node_modules\metro-file-map\src\Watcher.js'
if (-not (Test-Path -LiteralPath $watcher)) { exit 0 }
$content = Get-Content -LiteralPath $watcher -Raw
if ($content -match 'const MAX_WAIT_TIME = 900000;') { exit 0 }
$content = $content -replace 'const MAX_WAIT_TIME = 240000;', 'const MAX_WAIT_TIME = 900000;'
Set-Content -LiteralPath $watcher -Value $content -Encoding UTF8
Write-Host '[patch-metro] Extended Metro watch timeout to 15 min (Windows large repo)'
