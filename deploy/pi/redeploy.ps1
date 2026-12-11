#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Build Nanayam on this PC and redeploy the backend and frontend to the Raspberry Pi.

.DESCRIPTION
  Runs the Maven package and Vite build, stages the jar, dist, Compose file, and
  container files, copies them to the Pi over SSH, and restarts the Docker stack.
  The Pi's .env and data volume are left untouched.

.EXAMPLE
  ./redeploy.ps1
  ./redeploy.ps1 -RunTests
  ./redeploy.ps1 -PiHost thinesh-pi.local
#>
[CmdletBinding()]
param(
    [string]$PiHost = "pi",
    [string]$RemoteDir = "/home/thinesh/nanayam",
    [switch]$RunTests
)

$ErrorActionPreference = "Stop"

function Step([string]$message) {
    Write-Host "==> $message" -ForegroundColor Cyan
}

function Assert-LastExit([string]$what) {
    if ($LASTEXITCODE -ne 0) {
        throw "$what failed with exit code $LASTEXITCODE"
    }
}

$root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$sshOptions = @("-o", "BatchMode=yes", "-o", "ConnectTimeout=15")
$jar = Join-Path $root "backend\target\nanayam-backend-0.1.0.jar"
$dist = Join-Path $root "frontend\dist"
$dockerDir = Join-Path $root "deploy\pi\docker"

Step "Repository: $root"
Step "Target: ${PiHost}:$RemoteDir"

Step "Building frontend"
& npm --prefix (Join-Path $root "frontend") run build
Assert-LastExit "Frontend build"

Step "Building backend"
$mavenArgs = @("-f", (Join-Path $root "backend\pom.xml"), "-q", "package")
if (-not $RunTests) { $mavenArgs += "-DskipTests" }
& mvn @mavenArgs
Assert-LastExit "Backend build"

if (-not (Test-Path $jar)) { throw "Missing jar: $jar" }

Step "Staging artifacts"
$stage = Join-Path $env:TEMP "nanayam-deploy"
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force $stage | Out-Null
Copy-Item $jar (Join-Path $stage "app.jar")
Copy-Item (Join-Path $dockerDir "*") $stage

$tgz = Join-Path $env:TEMP "nanayam-deploy.tgz"
if (Test-Path $tgz) { Remove-Item -Force $tgz }
tar -C $stage -czf $tgz .
Assert-LastExit "Archive"

Step "Copying to the Pi"
& ssh @sshOptions $PiHost "mkdir -p $RemoteDir"
Assert-LastExit "ssh mkdir"
& scp @sshOptions $tgz "${PiHost}:${RemoteDir}-deploy.tgz"
Assert-LastExit "scp"
& ssh @sshOptions $PiHost "tar -xzf ${RemoteDir}-deploy.tgz -C $RemoteDir && rm ${RemoteDir}-deploy.tgz"
Assert-LastExit "remote extract"

Step "Restarting the stack"
& ssh @sshOptions $PiHost "cd $RemoteDir && docker compose up -d --build --remove-orphans"
Assert-LastExit "compose up"
& ssh @sshOptions $PiHost "cd $RemoteDir && docker compose ps"
Assert-LastExit "compose ps"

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

Write-Host ""
Write-Host "Deployed. Open the Pi on the LAN, or your Cloudflare hostname." -ForegroundColor Green
