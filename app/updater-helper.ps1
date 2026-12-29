param(
  [Parameter(Mandatory=$true)][int]$ParentPid,
  [Parameter(Mandatory=$true)][string]$ZipPath,
  [Parameter(Mandatory=$true)][string]$InstallDir,
  [Parameter(Mandatory=$true)][string]$ExeName,
  [Parameter(Mandatory=$true)][string]$ResultPath,
  [int]$WaitSeconds = 90
)
# DLW Launcher self-update helper (keep this file ASCII-only).
# Waits for the running launcher to exit, extracts the verified update zip,
# backs up the current program files (excluding .minecraft user data),
# copies the new files over, relaunches DLW.exe and writes ResultPath JSON.
# On failure it restores the backup (when copy already started) and writes
# ok=false with the concrete error.

$ErrorActionPreference = 'Stop'

function Write-Result {
  param([bool]$Ok, [string]$Message)
  $obj = @{
    ok = $Ok
    message = $Message
    at = (Get-Date).ToUniversalTime().ToString('o')
    parentPid = $ParentPid
    installDir = $InstallDir
  }
  try {
    $dir = Split-Path -Parent $ResultPath
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $json = $obj | ConvertTo-Json -Depth 4
    Set-Content -LiteralPath $ResultPath -Value $json -Encoding UTF8
  } catch {}
}

function Invoke-Robocopy {
  param([string]$From, [string]$To, [string[]]$ExtraArgs, [switch]$Mirror)
  $mode = '/E'
  if ($Mirror) { $mode = '/MIR' }
  $argsList = @($From, $To, $mode, '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:2', '/W:1') + $ExtraArgs
  $p = Start-Process -FilePath 'robocopy.exe' -ArgumentList $argsList -Wait -PassThru -WindowStyle Hidden
  return $p.ExitCode
}

function Get-ErrMessage {
  param($ErrRecord)
  $m = ''
  try { $m = [string]$ErrRecord.Exception.Message } catch {}
  if ((-not $m) -and $ErrRecord.Exception.InnerException) {
    try { $m = [string]$ErrRecord.Exception.InnerException.Message } catch {}
  }
  if (-not $m) { try { $m = [string]$ErrRecord } catch {} }
  if (-not $m) { try { $m = [string]$ErrRecord.FullyQualifiedErrorId } catch {} }
  return $m
}

$script:stage = $null
$script:backup = $null
$copyStarted = $false

try {
  $deadline = (Get-Date).AddSeconds($WaitSeconds)
  while ((Get-Date) -lt $deadline) {
    $proc = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
    if (-not $proc) { break }
    Start-Sleep -Milliseconds 400
  }
  # Timed out waiting is not permission to overwrite a running launcher:
  # re-check after the deadline (and after the settle sleep) and abort cleanly.
  $proc = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
  if ($proc) { throw "launcher still running after $WaitSeconds seconds (pid $ParentPid); update aborted, installed files untouched" }
  Start-Sleep -Milliseconds 900
  $proc = Get-Process -Id $ParentPid -ErrorAction SilentlyContinue
  if ($proc) { throw "launcher still running after $WaitSeconds seconds (pid $ParentPid); update aborted, installed files untouched" }

  if (-not (Test-Path -LiteralPath $ZipPath)) { throw "update zip not found: $ZipPath" }
  if (-not (Test-Path -LiteralPath (Join-Path $InstallDir $ExeName))) { throw "installed exe not found in $InstallDir" }

  # Guardrails before any /MIR copy: the mirror deletes files that are not in
  # the update package, so refuse obviously unsafe install dirs (drive root,
  # temp root) instead of mirroring over them.
  $installFull = [IO.Path]::GetFullPath($InstallDir).TrimEnd('\')
  $installParent = [IO.Path]::GetDirectoryName($installFull)
  if (-not $installParent -or $installFull.Length -le 3) { throw "unsafe install dir: $InstallDir" }
  $tempFull = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
  if ($installFull -eq $tempFull) { throw "unsafe install dir (temp root): $InstallDir" }

  $tmpRoot = [IO.Path]::GetTempPath()
  $script:stage = Join-Path $tmpRoot ('dlw-update-stage-' + [Guid]::NewGuid().ToString('N'))
  $script:backup = Join-Path $tmpRoot ('dlw-update-backup-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $script:stage | Out-Null
  New-Item -ItemType Directory -Force -Path $script:backup | Out-Null

  try {
    Expand-Archive -LiteralPath $ZipPath -DestinationPath $script:stage -Force
  } catch {
    throw ('extract failed: ' + (Get-ErrMessage $_))
  }

  $src = Join-Path $script:stage 'DLW-win-x64'
  if (-not (Test-Path -LiteralPath $src)) {
    $cand = Get-ChildItem -LiteralPath $script:stage -Directory | Select-Object -First 1
    if ($cand) { $src = $cand.FullName }
  }
  if (-not (Test-Path -LiteralPath (Join-Path $src $ExeName))) {
    throw 'update package structure invalid: missing DLW-win-x64/DLW.exe'
  }
  $srcFull = [IO.Path]::GetFullPath($src).TrimEnd('\')
  if ($srcFull -eq $installFull) { throw 'update source equals install dir; aborting' }

  # backup current program files, excluding user data inside .minecraft
  $excludeUser = Join-Path $InstallDir '.minecraft'
  $excludeArgs = @('/XD', '.minecraft', $excludeUser)
  $rcBackup = Invoke-Robocopy -From $InstallDir -To $script:backup -ExtraArgs $excludeArgs
  if ($rcBackup -ge 8) { throw "backup failed (robocopy exit $rcBackup); installed files untouched" }

  # copy new program files with mirror so obsolete files from the old version are removed too (never touches .minecraft)
  $copyStarted = $true
  $rcCopy = Invoke-Robocopy -From $src -To $InstallDir -ExtraArgs $excludeArgs -Mirror
  if ($rcCopy -ge 8) {
    $rcRollback = Invoke-Robocopy -From $script:backup -To $InstallDir -ExtraArgs $excludeArgs -Mirror
    throw "copy failed (robocopy exit $rcCopy); rolled back to previous version (rollback exit $rcRollback)"
  }

  Write-Result -Ok $true -Message 'update applied'
  try { Remove-Item -LiteralPath $ZipPath -Force -ErrorAction SilentlyContinue } catch {}
  Start-Process -FilePath (Join-Path $InstallDir $ExeName) -WorkingDirectory $InstallDir
} catch {
  $msg = Get-ErrMessage $_
  Write-Result -Ok $false -Message $msg
} finally {
  if ($script:stage -and (Test-Path -LiteralPath $script:stage)) { Remove-Item -LiteralPath $script:stage -Recurse -Force -ErrorAction SilentlyContinue }
  if ($script:backup -and (Test-Path -LiteralPath $script:backup)) { Remove-Item -LiteralPath $script:backup -Recurse -Force -ErrorAction SilentlyContinue }
}