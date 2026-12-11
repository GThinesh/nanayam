#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Manually update the Nanayam stack on the Pi from the published GHCR image.

.DESCRIPTION
  Pulls the image tag and recreates the app container, then checks health on
  port 8098. No build happens here; GitHub Actions publishes the image on push
  to main. The data volume and the Pi's .env are untouched.

.EXAMPLE
  ./update.ps1
  ./update.ps1 -Tag 3f2a9c1
#>
[CmdletBinding()]
param(
    [string]$PiHost = "pi",
    [string]$RemoteDir = "/home/thinesh/nanayam",
    [string]$Tag = "latest"
)

$ErrorActionPreference = "Stop"
$sshOptions = @("-o", "BatchMode=yes", "-o", "ConnectTimeout=15")

function Step([string]$message) {
    Write-Host "==> $message" -ForegroundColor Cyan
}

function Assert-LastExit([string]$what) {
    if ($LASTEXITCODE -ne 0) {
        throw "$what failed with exit code $LASTEXITCODE"
    }
}

Step "Updating ${PiHost} to image tag: $Tag"

& ssh @sshOptions $PiHost "cd $RemoteDir && NANAYAM_TAG=$Tag docker compose -f compose.registry.yaml pull --quiet app && NANAYAM_TAG=$Tag docker compose -f compose.registry.yaml up -d --remove-orphans"
Assert-LastExit "compose update"

Step "Health check"
$healthy = $false
for ($attempt = 0; $attempt -lt 30; $attempt++) {
    & ssh @sshOptions $PiHost "curl -fsS http://127.0.0.1:8098/api/health" 2>$null
    if ($LASTEXITCODE -eq 0) {
        $healthy = $true
        break
    }
    Start-Sleep -Seconds 2
}
if (-not $healthy) {
    throw "Health check failed after 60 seconds"
}

Step "Running image"
& ssh @sshOptions $PiHost "docker inspect -f '{{.Config.Image}} {{.State.Status}}' nanayam-app"
Assert-LastExit "inspect"

Write-Host ""
Write-Host "Updated. Open the Pi on the LAN or your Cloudflare hostname." -ForegroundColor Green
