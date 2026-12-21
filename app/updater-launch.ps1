param(
  [Parameter(Mandatory=$true)][string]$CommandLine
)
# DLW Launcher self-update launcher (keep this file ASCII-only).
# Creates the helper process through WMI (Win32_Process.Create) so it is NOT a
# child of the launcher process tree. This keeps the updater alive after the
# launcher exits, even when the launcher runs inside a restricted job object.
try {
  $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $CommandLine }
  if ($r -and $r.ReturnValue -eq 0) {
    Write-Output ('OK ' + $r.ProcessId)
    exit 0
  }
  $code = 0
  if ($r) { $code = $r.ReturnValue }
  Write-Output ("FAIL Win32_Process.Create returned $code")
  exit 1
} catch {
  Write-Output ("ERR " + $_.Exception.Message)
  exit 2
}