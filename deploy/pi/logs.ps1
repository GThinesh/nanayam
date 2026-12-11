#!/usr/bin/env pwsh
<#
.SYNOPSIS
  View the Nanayam HTTP access log on the Raspberry Pi.

.DESCRIPTION
  Prints the newest access log file, or the one for a given date, over SSH.
  Use -Follow to stream new requests until you press Ctrl+C.

.EXAMPLE
  ./logs.ps1
  ./logs.ps1 -Follow
  ./logs.ps1 -Date 2026-12-10 -Lines 300
  ./logs.ps1 -List
#>
[CmdletBinding()]
param(
    [string]$PiHost = "pi",
    [string]$RemoteDir = "/home/thinesh/nanayam",
    [string]$Date,
    [ValidateRange(1, 100000)]
    [int]$Lines = 50,
    [switch]$Follow,
    [switch]$List
)

$ErrorActionPreference = "Stop"
$sshOptions = @("-o", "BatchMode=yes", "-o", "ConnectTimeout=15")

if ($RemoteDir -notmatch '^/[A-Za-z0-9._/-]+$') {
    throw "RemoteDir must be an absolute path with no spaces or shell characters"
}
if ($Date -and $Date -notmatch '^\d{4}-\d{2}-\d{2}$') {
    throw "Date must use yyyy-MM-dd"
}

$logDir = "$RemoteDir/logs"

if ($List) {
    $remote = "ls -lh '$logDir'/access.*.log 2>/dev/null || echo 'No access log files in $logDir'"
} else {
    if ($Date) {
        $findFile = "f='$logDir/access.$Date.log'"
        $missing = "No access log for $Date in $logDir"
        $guard = '[ -e "$f" ]'
    } else {
        $findFile = "f=`$(ls -1t '$logDir'/access.*.log 2>/dev/null | head -n 1)"
        $missing = "No access log files in $logDir"
        $guard = '[ -n "$f" ]'
    }
    $followFlag = if ($Follow) { "-F" } else { "" }
    $remote = @"
$findFile
$guard || { echo '$missing'; exit 1; }
tail -n $Lines $followFlag "`$f"
"@
}

& ssh @sshOptions $PiHost $remote
if (-not $Follow -and $LASTEXITCODE -ne 0) {
    throw "SSH failed with exit code $LASTEXITCODE"
}
