# Start WAYORA Backend (FastAPI) and Frontend (Vite)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

# Pick a free API port: prefer 8000, fall back to 8010/8020 if occupied by another service.
function Test-PortFree($port) {
    $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    return ($null -eq $conn)
}

$apiPort = $null
foreach ($port in @(8000, 8010, 8020)) {
    if (Test-PortFree $port) { $apiPort = $port; break }
}
if ($null -eq $apiPort) {
    Write-Host "No free port found for the WAYORA API (tried 8000, 8010, 8020)." -ForegroundColor Red
    exit 1
}
$apiUrl = "http://127.0.0.1:$apiPort"

if ($apiPort -ne 8000) {
    Write-Host "Port 8000 is occupied by another service — using $apiUrl for the WAYORA API." -ForegroundColor Yellow
}

Write-Host "Starting WAYORA FastAPI backend on $apiUrl ..."
$backend = Start-Process -FilePath "$root\backend\.venv\Scripts\python.exe" `
  -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "$apiPort" `
  -WorkingDirectory "$root\backend" -PassThru

# Point the Vite dev-server proxy at the chosen API port.
$env:WAYORA_API_URL = $apiUrl

Write-Host "Starting WAYORA Vite frontend on http://127.0.0.1:5173 ..."
$frontend = Start-Process -FilePath "npm" `
  -ArgumentList "--prefix", "$root\frontend", "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173" `
  -WorkingDirectory "$root" -PassThru

Write-Host "WAYORA running -> http://127.0.0.1:5173 (API: $apiUrl, Backend PID: $($backend.Id), Frontend PID: $($frontend.Id))"
