@echo off
setlocal
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$s=[IO.File]::ReadAllText('%~f0',[Text.Encoding]::UTF8); $m='#PS'+'START#'; $i=$s.IndexOf($m); Invoke-Expression $s.Substring($i+$m.Length)"
set "RC=%errorlevel%"
if not "%RC%"=="0" echo.
if /i not "%DLW_NO_PAUSE%"=="1" pause
exit /b %RC%
#PSSTART#
$ErrorActionPreference = 'Stop'
$script:exitCode = 0
try {
  $Version = '0.1.0'
  $Url = 'https://dlwnb666.github.io/DLW-Launcher/DLW-0.1.0-win-x64.7z'
  $File = 'DLW-0.1.0-win-x64.7z'
  $Size = [int64]103681898
  $Sha = '3ea11305fd78b3408fbe385c95c71506c8c06ed2597bd5ac21f99422f8e322ae'
  $Threads = 8
  $outDir = $env:DLW_DL_OUTDIR
  if ([string]::IsNullOrWhiteSpace($outDir)) {
    try { $outDir = (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path } catch {}
    if ([string]::IsNullOrWhiteSpace($outDir)) { $outDir = Join-Path $env:USERPROFILE 'Downloads' }
  }
  if (-not (Test-Path -LiteralPath $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
  $out = Join-Path $outDir $File
  $curl = (Get-Command curl.exe -ErrorAction SilentlyContinue).Source
  if (-not $curl) { throw '未找到 Windows 自带的 curl.exe，请使用 Windows 10 1803 或更高版本。' }
  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('DLW-fast-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  $chunk = [int64][math]::Ceiling($Size / $Threads)
  $parts = @(); $script:starts = @(); $script:ends = @()
  Write-Host ''
  Write-Host 'DLW 启动器 V0.1.0 多线程加速下载' -ForegroundColor Cyan
  Write-Host "官方直链：$Url"
  Write-Host "线程数：$Threads    保存位置：$out"
  Write-Host '正在分段下载，请保持窗口打开...'
  for ($i = 0; $i -lt $Threads; $i++) {
    $start = $i * $chunk; $end = [math]::Min($Size - 1, $start + $chunk - 1)
    if ($start -ge $Size) { break }
    $part = Join-Path $tmp ('part{0:D2}' -f $i); $parts += $part
    $script:starts += $start; $script:ends += $end
  }
  $script:curlPath = $curl; $script:dlUrl = $Url
  function Start-Range([int]$idx) {
    $cargs = @('--silent', '--show-error', '--fail', '--location', '--retry', '3', '--retry-delay', '1', '--connect-timeout', '20', '--max-time', '1200', '--range', "$($script:starts[$idx])-$($script:ends[$idx])", '--output', $parts[$idx], $script:dlUrl)
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $script:curlPath; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
    $psi.Arguments = ($cargs | ForEach-Object { if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ } }) -join ' '
    return [System.Diagnostics.Process]::Start($psi)
  }
  $pending = @(0..($parts.Count - 1))
  $sw = [System.Diagnostics.Stopwatch]::StartNew(); $lastDraw = 0
  for ($round = 1; $round -le 3 -and $pending.Count -gt 0; $round++) {
    $procs = @()
    foreach ($idx in $pending) {
      if ($round -gt 1 -and (Test-Path -LiteralPath $parts[$idx])) { Remove-Item -LiteralPath $parts[$idx] -Force -ErrorAction SilentlyContinue }
      $procs += Start-Range $idx
    }
    while (@($procs | Where-Object { -not $_.HasExited }).Count -gt 0) {
      $got = 0; foreach ($p in $parts) { if (Test-Path -LiteralPath $p) { $got += (Get-Item -LiteralPath $p).Length } }
      $pct = [math]::Min(100, [math]::Floor($got * 100 / $Size)); $sec = [math]::Max(0.1, $sw.Elapsed.TotalSeconds); $mbps = $got / 1MB / $sec
      if ($lastDraw -eq 0 -or $sw.ElapsedMilliseconds - $lastDraw -ge 300) {
        Write-Host ("`r正在下载：{0,3}%  {1,6:N1} / {2:N1} MB  {3:N2} MB/s   " -f $pct, ($got / 1MB), ($Size / 1MB), $mbps) -NoNewline
        $lastDraw = $sw.ElapsedMilliseconds
      }
      Start-Sleep -Milliseconds 250
    }
    $next = @(); for ($k = 0; $k -lt $procs.Count; $k++) { $procs[$k].WaitForExit(); if ($procs[$k].ExitCode -ne 0) { $next += $pending[$k] } }
    $pending = $next
    if ($pending.Count -gt 0 -and $round -lt 3) {
      Write-Host ''; Write-Host ("第 {0} 轮有 {1} 个分段未完成，正在重试..." -f $round, $pending.Count) -ForegroundColor Yellow
      Start-Sleep -Seconds 1
    }
  }
  Write-Host ''
  if ($pending.Count -gt 0) { throw ("分段下载失败（线程: {0}），已重试 3 轮。请重新运行脚本，或改用官网普通下载。" -f ($pending -join ',')) }
  Write-Host '下载完成，正在合并并校验 SHA-256...'
  $merged = $out + '.partial'
  if (Test-Path -LiteralPath $merged) { Remove-Item -LiteralPath $merged -Force }
  $fs = [IO.File]::Open($merged, [IO.FileMode]::CreateNew)
  try {
    foreach ($p in $parts) { $in = [IO.File]::OpenRead($p); try { $in.CopyTo($fs) } finally { $in.Close() } }
  } finally { $fs.Close() }
  $fi = Get-Item -LiteralPath $merged
  if ($fi.Length -ne $Size) { throw ("文件大小不匹配：{0} 字节，应为 {1} 字节。" -f $fi.Length, $Size) }
  $shaAlg = [Security.Cryptography.SHA256]::Create()
  $stream = [IO.File]::OpenRead($merged)
  try { $h = ([BitConverter]::ToString($shaAlg.ComputeHash($stream))).Replace('-', '').ToLower() } finally { $stream.Close(); $shaAlg.Dispose() }
  if ($h -ne $Sha) { Remove-Item -LiteralPath $merged -Force -ErrorAction SilentlyContinue; throw ('SHA-256 校验失败，已删除下载文件。期望 ' + $Sha + '，实际 ' + $h) }
  Move-Item -LiteralPath $merged -Destination $out -Force
  $sw.Stop()
  Write-Host ("SHA-256 校验通过：{0}" -f $h) -ForegroundColor Green
  Write-Host ("用时 {0:N1} 秒，平均 {1:N2} MB/s" -f $sw.Elapsed.TotalSeconds, ($Size / 1MB / $sw.Elapsed.TotalSeconds)) -ForegroundColor Green
  Write-Host "保存位置：$out"
  Write-Host '请解压到除 C 盘以外的位置，再双击 DLW.exe。'
  if (-not $env:DLW_NO_OPEN) { try { Start-Process explorer.exe -ArgumentList ('/select,"' + $out + '"') } catch {} }
  $script:exitCode = 0
} catch {
  Write-Host ''
  Write-Host ('下载失败：' + $_.Exception.Message) -ForegroundColor Red
  Write-Host '请关闭窗口后重新运行脚本，或回到官网点击“下载 V0.1.0 免安装包”使用浏览器直链下载。'
  $script:exitCode = 1
} finally {
  if ($tmp -and (Test-Path -LiteralPath $tmp)) { Remove-Item -LiteralPath $tmp -Recurse -Force -ErrorAction SilentlyContinue }
  if ($merged -and $script:exitCode -ne 0 -and (Test-Path -LiteralPath $merged)) { Remove-Item -LiteralPath $merged -Force -ErrorAction SilentlyContinue }
}
if ($script:exitCode -ne 0) { exit 1 }