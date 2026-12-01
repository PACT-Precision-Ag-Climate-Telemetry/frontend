# Build the PACT images, tagged with each package.json version.
# PowerShell 7+ or Windows PowerShell 5.1; needs only docker.
#
#   .\scripts\build-images.ps1          build only
#   .\scripts\build-images.ps1 -Push    build, then push to ghcr.io
#
# Optional env passed through to the frontend build:
#   VITE_GOOGLE_CLIENT_ID, VITE_SATELLITE_TILE_URL, VITE_SATELLITE_LABELS_TILE_URL
[CmdletBinding()]
param(
    [switch]$Push
)

$ErrorActionPreference = 'Stop'

$Registry    = 'ghcr.io/pact-precision-ag-climate-telemetry'
$FrontendUrl = 'https://www.pact.in.th'
$ApiUrl      = 'https://mock-server.pact.in.th'

$Root = Split-Path -Parent $PSScriptRoot

function Get-PackageVersion([string]$Dir) {
    $pkg = Get-Content -Raw -Path (Join-Path $Dir 'package.json') | ConvertFrom-Json
    if (-not $pkg.version) { throw "no version found in $Dir\package.json" }
    return $pkg.version
}

# Native commands don't throw on failure; check the exit code after each one.
function Invoke-Docker {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw "docker $($args[0]) failed (exit $LASTEXITCODE)" }
}

$FrontendDir = Join-Path $Root 'frontend'
$MockDir     = Join-Path $Root 'mock-server'

$FrontendImage = "$Registry/frontend:$(Get-PackageVersion $FrontendDir)"
$MockImage     = "$Registry/mock-server:$(Get-PackageVersion $MockDir)"

Write-Host "==> $MockImage  ($ApiUrl)"
Invoke-Docker build `
    --build-arg "BETTER_AUTH_URL=$ApiUrl" `
    --build-arg "CORS_ORIGIN=$FrontendUrl" `
    -t $MockImage `
    $MockDir

Write-Host "==> $FrontendImage  ($FrontendUrl)"
Invoke-Docker build `
    --build-arg "VITE_API_BASE_URL=$ApiUrl/v1" `
    --build-arg "VITE_AUTH_BASE_URL=$ApiUrl" `
    --build-arg "VITE_GOOGLE_CLIENT_ID=$env:VITE_GOOGLE_CLIENT_ID" `
    --build-arg "VITE_SATELLITE_TILE_URL=$env:VITE_SATELLITE_TILE_URL" `
    --build-arg "VITE_SATELLITE_LABELS_TILE_URL=$env:VITE_SATELLITE_LABELS_TILE_URL" `
    -t $FrontendImage `
    $FrontendDir

if ($Push) {
    Invoke-Docker push $MockImage
    Invoke-Docker push $FrontendImage
}

Write-Host ''
Write-Host 'Built:'
Write-Host "  $FrontendImage"
Write-Host "  $MockImage"
