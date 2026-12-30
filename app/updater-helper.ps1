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
# overlays the new files, removes only obsolete files listed by the old
# build-manifest.json (never mirrors/wipes the install directory),
# relaunches DLW.exe and writes ResultPath JSON.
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
  param([string]$From, [string]$To, [string[]]$ExtraArgs)
  $argsList = @($From, $To, '/E', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', '/R:2', '/W:1') + $ExtraArgs
  $quoted = @($argsList | ForEach-Object {
    $s = [string]$_
    if ($s -match '\s') { '"' + $s + '"' } else { $s }
  })
  $p = Start-Process -FilePath 'robocopy.exe' -ArgumentList ($quoted -join ' ') -Wait -PassThru -WindowStyle Hidden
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

function Test-ProcessAlive {
  param([int]$Id)
  return $null -ne (Get-Process -Id $Id -ErrorAction SilentlyContinue)
}

function Normalize-DirPath {
  param([string]$Path, [string]$Label)
  if (-not $Path -or -not $Path.Trim()) { throw "$Label is empty" }
  $full = [IO.Path]::GetFullPath($Path)
  $root = [IO.Path]::GetPathRoot($full)
  if (-not $root) { throw "$Label is not an absolute path: $Path" }
  $trimmed = $full.TrimEnd('\')
  if (-not $trimmed) { $trimmed = $root.TrimEnd('\') }
  return $trimmed
}

function Test-SameOrInside {
  param([string]$Child, [string]$Parent)
  $c = $Child.TrimEnd('\') + '\'
  $p = $Parent.TrimEnd('\') + '\'
  return $c.StartsWith($p, [StringComparison]::OrdinalIgnoreCase)
}

function Test-ZipEntriesSafe {
  param([string]$ZipFile, [string]$DestRoot)
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $destFull = [IO.Path]::GetFullPath($DestRoot)
  $zip = [System.IO.Compression.ZipFile]::OpenRead($ZipFile)
  try {
    foreach ($entry in $zip.Entries) {
      $name = [string]$entry.FullName
      if (-not $name) { continue }
      $norm = $name.Replace('\', '/')
      if ($norm.Contains("`0")) { throw "unsafe zip entry (nul): $name" }
      if ($norm.StartsWith('/')) { throw "unsafe zip entry (absolute): $name" }
      if ($norm -match '^[A-Za-z]:') { throw "unsafe zip entry (drive): $name" }
      foreach ($seg in $norm.Split('/')) {
        if ($seg -eq '..') { throw "unsafe zip entry (traversal): $name" }
        if ($seg.Contains(':')) { throw "unsafe zip entry (stream): $name" }
      }
      # Reject symlink entries before extraction (file type bits live in the high 16 bits of ExternalAttributes).
      $rawAttrs = [long]$entry.ExternalAttributes -band 0xFFFFFFFFL
      $unixMode = ($rawAttrs -shr 16) -band 0xF000
      if ($unixMode -eq 0xA000) { throw "unsafe zip entry (symlink): $name" }
      $target = [IO.Path]::GetFullPath((Join-Path $destFull $norm))
      if (-not (Test-SameOrInside $target $destFull)) { throw "unsafe zip entry (outside stage): $name" }
    }
  } finally {
    $zip.Dispose()
  }
}

function Read-ManifestSet {
  param([string]$ManifestPath)
  try {
    if (-not (Test-Path -LiteralPath $ManifestPath -PathType Leaf)) { return $null }
    $m = Get-Content -LiteralPath $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if (-not $m -or -not $m.files) { return $null }
    if ([string]$m.name -ne 'dlw-launcher') { return $null }
    $set = @{}
    foreach ($f in $m.files) {
      if (-not $f) { continue }
      $rel = ([string]$f.file).Replace('/', '\').TrimStart('\')
      if (-not $rel) { continue }
      if ([IO.Path]::IsPathRooted($rel)) { continue }
      if ($rel -eq '.minecraft' -or $rel.StartsWith('.minecraft\', [StringComparison]::OrdinalIgnoreCase)) { continue }
      if ($rel -match '(^|\\)\.\.(\\|$)') { continue }
      $set[$rel.ToLowerInvariant()] = $true
    }
    return [pscustomobject]@{ Files = $set }
  } catch { return $null }
}

function Remove-ManifestFiles {
  param([string]$RootFull, [object[]]$RelativeFiles)
  if (-not $RelativeFiles) { return }
  foreach ($rel in $RelativeFiles) {
    if (-not $rel) { continue }
    $text = [string]$rel
    if ($text -eq '.minecraft' -or $text.StartsWith('.minecraft\', [StringComparison]::OrdinalIgnoreCase)) { continue }
    try {
      $full = [IO.Path]::GetFullPath((Join-Path $RootFull $text))
    } catch { continue }
    if (-not (Test-SameOrInside $full $RootFull)) { continue }
    if ($full -ieq $RootFull) { continue }
    if (Test-Path -LiteralPath $full -PathType Leaf) {
      try { Remove-Item -LiteralPath $full -Force -ErrorAction SilentlyContinue } catch {}
    }
  }
}

$script:stage = $null
$script:backup = $null
$copyStarted = $false

try {
  $installFull = Normalize-DirPath $InstallDir 'InstallDir'
  $installRoot = [IO.Path]::GetPathRoot($installFull).TrimEnd('\')
  if ($installFull -ieq $installRoot) { throw "unsafe install dir (drive root): $InstallDir" }
  $tmpRoot = [IO.Path]::GetTempPath()
  $tmpFull = Normalize-DirPath $tmpRoot 'temp dir'
  if ($installFull -ieq $tmpFull) { throw "unsafe install dir (temp root): $InstallDir" }
  if (-not (Test-Path -LiteralPath $installFull -PathType Container)) { throw "install dir not found: $InstallDir" }
  if (-not (Test-Path -LiteralPath (Join-Path $installFull $ExeName) -PathType Leaf)) { throw "installed exe not found in $InstallDir" }
  $resourcesApp = Join-Path (Join-Path $installFull 'resources') 'app'
  if (-not (Test-Path -LiteralPath $resourcesApp -PathType Container)) { throw "unexpected install dir layout (missing resources\app): $InstallDir" }
  if (-not (Test-Path -LiteralPath $ZipPath -PathType Leaf)) { throw "update zip not found: $ZipPath" }
  $zipFull = [IO.Path]::GetFullPath($ZipPath)

  $deadline = (Get-Date).AddSeconds($WaitSeconds)
  while (Test-ProcessAlive -Id $ParentPid) {
    if ((Get-Date) -ge $deadline) {
      throw "launcher still running after $WaitSeconds seconds (pid $ParentPid); update aborted, installed files untouched"
    }
    Start-Sleep -Milliseconds 400
  }
  Start-Sleep -Milliseconds 900
  if (Test-ProcessAlive -Id $ParentPid) {
    throw "launcher still running after $WaitSeconds seconds (pid $ParentPid); update aborted, installed files untouched"
  }

  $script:stage = Join-Path $tmpRoot ('dlw-update-stage-' + [Guid]::NewGuid().ToString('N'))
  $script:backup = Join-Path $tmpRoot ('dlw-update-backup-' + [Guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Force -Path $script:stage | Out-Null
  New-Item -ItemType Directory -Force -Path $script:backup | Out-Null

  try {
    Test-ZipEntriesSafe -ZipFile $zipFull -DestRoot $script:stage
  } catch {
    throw ('update zip validation failed: ' + (Get-ErrMessage $_))
  }
  try {
    Expand-Archive -LiteralPath $zipFull -DestinationPath $script:stage -Force
  } catch {
    throw ('extract failed: ' + (Get-ErrMessage $_))
  }

  $src = Join-Path $script:stage 'DLW-win-x64'
  if (-not (Test-Path -LiteralPath $src -PathType Container)) {
    $cand = Get-ChildItem -LiteralPath $script:stage -Directory | Select-Object -First 1
    if ($cand) { $src = $cand.FullName }
  }
  $srcFull = Normalize-DirPath $src 'update source'
  if (-not (Test-Path -LiteralPath (Join-Path $srcFull $ExeName) -PathType Leaf)) {
    throw 'update package structure invalid: missing DLW-win-x64/DLW.exe'
  }
  $stageFull = Normalize-DirPath $script:stage 'stage dir'
  if ((Test-SameOrInside $srcFull $installFull) -or (Test-SameOrInside $installFull $srcFull) -or (Test-SameOrInside $installFull $stageFull)) {
    throw 'update source overlaps install dir; aborting'
  }
  $newManifest = Read-ManifestSet -ManifestPath (Join-Path $srcFull 'build-manifest.json')
  if (-not $newManifest) { throw 'update package missing valid build-manifest.json' }
  if (-not $newManifest.Files.ContainsKey($ExeName.ToLowerInvariant())) {
    throw "update manifest does not list $ExeName"
  }
  $oldManifest = Read-ManifestSet -ManifestPath (Join-Path $installFull 'build-manifest.json')

  # backup current program files, excluding user data inside .minecraft
  $excludeUser = Join-Path $installFull '.minecraft'
  $excludeArgs = @('/XD', '.minecraft', $excludeUser)
  $rcBackup = Invoke-Robocopy -From $installFull -To $script:backup -ExtraArgs $excludeArgs
  if ($rcBackup -ge 8) { throw "backup failed (robocopy exit $rcBackup); installed files untouched" }

  # overlay new program files with /E (never /MIR: user files outside the manifest must not be wiped)
  $copyStarted = $true
  $rcCopy = Invoke-Robocopy -From $srcFull -To $installFull -ExtraArgs $excludeArgs
  if ($rcCopy -ge 8) {
    if ($oldManifest) {
      $addedKeys = @($newManifest.Files.Keys | Where-Object { -not $oldManifest.Files.ContainsKey($_) })
      Remove-ManifestFiles -RootFull $installFull -RelativeFiles $addedKeys
    }
    $rcRollback = Invoke-Robocopy -From $script:backup -To $installFull -ExtraArgs $excludeArgs
    throw "copy failed (robocopy exit $rcCopy); rolled back to previous version (rollback exit $rcRollback)"
  }

  # remove only files that the old build-manifest listed as program files and the new package no longer contains
  if ($oldManifest) {
    $obsoleteKeys = @($oldManifest.Files.Keys | Where-Object { -not $newManifest.Files.ContainsKey($_) })
    Remove-ManifestFiles -RootFull $installFull -RelativeFiles $obsoleteKeys
  }

  Write-Result -Ok $true -Message 'update applied'
  try { Remove-Item -LiteralPath $zipFull -Force -ErrorAction SilentlyContinue } catch {}
  Start-Process -FilePath (Join-Path $installFull $ExeName) -WorkingDirectory $installFull
} catch {
  $msg = Get-ErrMessage $_
  Write-Result -Ok $false -Message $msg
} finally {
  if ($script:stage -and (Test-Path -LiteralPath $script:stage)) { Remove-Item -LiteralPath $script:stage -Recurse -Force -ErrorAction SilentlyContinue }
  if ($script:backup -and (Test-Path -LiteralPath $script:backup)) { Remove-Item -LiteralPath $script:backup -Recurse -Force -ErrorAction SilentlyContinue }
}