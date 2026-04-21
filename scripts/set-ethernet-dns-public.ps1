# Fix NXDOMAIN in Chrome/curl while nslookup 8.8.8.8 works: your Ethernet DNS is the router
# (192.168.x.1), which may cache NXDOMAIN or not forward correctly.
#
# Run ONCE: Right-click PowerShell -> Run as administrator, then:
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
#   & "C:\Users\Dell\CIRCLE-EXPO\scripts\set-ethernet-dns-public.ps1"

$ErrorActionPreference = 'Stop'
$dns = @('1.1.1.1', '8.8.8.8')

$eth = Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.Name -eq 'Ethernet' -and $_.Status -eq 'Up' }
if (-not $eth) {
  Write-Host "No active adapter named 'Ethernet'. Adapters:"
  Get-NetAdapter | Where-Object Status -eq 'Up' | Format-Table Name, InterfaceDescription -AutoSize
  exit 1
}

Set-DnsClientServerAddress -InterfaceAlias 'Ethernet' -ServerAddresses $dns
Write-Host "Ethernet DNS set to: $($dns -join ', ')"
ipconfig /flushdns | Out-Host
Write-Host "Flushed resolver cache. Try: https://status.thecircleplatform.org/health"
