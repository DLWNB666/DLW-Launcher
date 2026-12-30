/**
 * T10 日志读取 + 求助包生成（统一脱敏，绝不写明文 token）。
 */
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import { spawn } from 'node:child_process'
import { redact } from './redact.mjs'

export const MAX_LOG_BYTES = 1200 * 1024

function runTarAsync(args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    const proc = spawn('tar', args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = '', settled = false, timer = null
    const finish = (err) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      if (err) reject(err)
      else resolve()
    }
    timer = setTimeout(() => {
      try { proc.kill() } catch {}
      finish(new Error(`tar 超时（${Math.round(timeoutMs / 1000)} 秒）`))
    }, timeoutMs)
    proc.stderr?.on('data', (d) => { if (stderr.length < 8192) stderr += d.toString() })
    proc.on('error', (e) => finish(e))
    proc.on('close', (code) => {
      if (code === 0) finish(null)
      else finish(new Error(String(stderr || ('tar 退出码 ' + code)).trim()))
    })
  })
}

export function readTextTail(file, max = MAX_LOG_BYTES) {
  const stat = fs.statSync(file)
  if (stat.size <= max) return { text: fs.readFileSync(file, 'utf8'), truncated: false, size: stat.size }
  const fd = fs.openSync(file, 'r')
  try {
    const buf = Buffer.alloc(max)
    fs.readSync(fd, buf, 0, max, stat.size - max)
    return { text: buf.toString('utf8'), truncated: true, size: stat.size }
  } finally { try { fs.closeSync(fd) } catch {} }
}

/** 找到最新的游戏 latest.log：根目录 或 各版本隔离实例目录（取修改时间最新的一份） */
export function findGameLatest(root) {
  const cands = [path.join(root, 'logs', 'latest.log')]
  try {
    for (const v of fs.readdirSync(path.join(root, 'versions'))) {
      cands.push(path.join(root, 'versions', v, 'dlw-instance', 'logs', 'latest.log'))
    }
  } catch {}
  let best = ''
  let bestM = -1
  for (const p of cands) {
    try {
      const st = fs.statSync(p)
      if (st.isFile() && st.mtimeMs > bestM) { best = p; bestM = st.mtimeMs }
    } catch {}
  }
  return best
}

export function listLogSources(root) {
  const out = []
  const launcher = path.join(root, 'logs', 'launcher.log')
  out.push({ key: 'launcher', label: '启动器日志', path: launcher })
  const gameLatest = findGameLatest(root)
  if (gameLatest) out.push({ key: 'game', label: '游戏 latest.log', path: gameLatest })
  const crashes = []
  const scanCrashes = (dir) => {
    if (!fs.existsSync(dir)) return
    for (const f of fs.readdirSync(dir)) {
      if (!/\.txt$/i.test(f)) continue
      const full = path.join(dir, f)
      try { const st = fs.statSync(full); if (st.isFile()) crashes.push({ path: full, mtime: st.mtimeMs, size: st.size }) } catch {}
    }
  }
  scanCrashes(path.join(root, 'crash-reports'))
  const versionsDir = path.join(root, 'versions')
  if (fs.existsSync(versionsDir)) {
    for (const v of fs.readdirSync(versionsDir)) scanCrashes(path.join(versionsDir, v, 'dlw-instance', 'crash-reports'))
  }
  crashes.sort((a, b) => b.mtime - a.mtime).slice(0, 3).forEach((c, i) => {
    out.push({ key: `crash:${c.path}`, label: `崩溃报告${i === 0 ? '（最新）' : ` #${i + 1}`} · ${path.basename(c.path)}`, path: c.path })
  })
  return out.map((s) => {
    try { const st = fs.statSync(s.path); return { ...s, size: st.size, mtime: st.mtimeMs } } catch { return { ...s, size: 0, mtime: 0 } }
  })
}

/** 异步版日志读取：供主进程 IPC 使用，避免 1.2MB 日志读取阻塞 Electron 主线程 */
export async function readTextTailAsync(file, max = MAX_LOG_BYTES) {
  const stat = await fsp.stat(file)
  if (stat.size <= max) {
    return { text: await fsp.readFile(file, 'utf8'), truncated: false, size: stat.size }
  }
  const fh = await fsp.open(file, 'r')
  try {
    const buf = Buffer.alloc(max)
    await fh.read(buf, 0, max, stat.size - max)
    return { text: buf.toString('utf8'), truncated: true, size: stat.size }
  } finally { try { await fh.close() } catch {} }
}

export async function findGameLatestAsync(root) {
  const cands = [path.join(root, 'logs', 'latest.log')]
  try {
    const vs = await fsp.readdir(path.join(root, 'versions'))
    for (const v of vs) cands.push(path.join(root, 'versions', v, 'dlw-instance', 'logs', 'latest.log'))
  } catch {}
  let best = ''
  let bestM = -1
  for (const p of cands) {
    try {
      const st = await fsp.stat(p)
      if (st.isFile() && st.mtimeMs > bestM) { best = p; bestM = st.mtimeMs }
    } catch {}
  }
  return best
}

export async function listLogSourcesAsync(root) {
  const out = []
  const launcher = path.join(root, 'logs', 'launcher.log')
  out.push({ key: 'launcher', label: '启动器日志', path: launcher })
  const gameLatest = await findGameLatestAsync(root)
  if (gameLatest) out.push({ key: 'game', label: '游戏 latest.log', path: gameLatest })
  const crashes = []
  const scanCrashes = async (dir) => {
    let files = []
    try { files = await fsp.readdir(dir) } catch { return }
    for (const f of files) {
      if (!/\.txt$/i.test(f)) continue
      const full = path.join(dir, f)
      try { const st = await fsp.stat(full); if (st.isFile()) crashes.push({ path: full, mtime: st.mtimeMs, size: st.size }) } catch {}
    }
  }
  await scanCrashes(path.join(root, 'crash-reports'))
  const versionsDir = path.join(root, 'versions')
  let versions = []
  try { versions = await fsp.readdir(versionsDir) } catch {}
  for (const v of versions) await scanCrashes(path.join(versionsDir, v, 'dlw-instance', 'crash-reports'))
  crashes.sort((a, b) => b.mtime - a.mtime).slice(0, 3).forEach((c, i) => {
    out.push({ key: `crash:${c.path}`, label: `崩溃报告${i === 0 ? '（最新）' : ` #${i + 1}`} · ${path.basename(c.path)}`, path: c.path })
  })
  const result = []
  for (const s of out) {
    try { const st = await fsp.stat(s.path); result.push({ ...s, size: st.size, mtime: st.mtimeMs }) }
    catch { result.push({ ...s, size: 0, mtime: 0 }) }
  }
  return result
}

/**
 * 解析并校验崩溃报告路径：只允许游戏根目录或隔离实例 crash-reports 下的 .txt 文件。
 * 返回解析后的绝对路径；不合法返回 null。用于 log-read / log-clear，防止借助 crash: key 读写其它文件。
 */
export function resolveCrashReportPath(root, rawPath) {
  if (!rawPath) return null
  const rootResolved = path.resolve(root)
  const candidate = path.resolve(String(rawPath))
  const rel = path.relative(rootResolved, candidate)
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel) || rel.includes('\0')) return null
  const segs = rel.split(path.sep).filter(Boolean)
  const ok = (segs.length === 2 && segs[0].toLowerCase() === 'crash-reports' && /\.txt$/i.test(segs[1]))
    || (segs.length === 5 && segs[0].toLowerCase() === 'versions' && segs[2].toLowerCase() === 'dlw-instance' && segs[3].toLowerCase() === 'crash-reports' && /\.txt$/i.test(segs[4]))
  if (!ok) return null
  try {
    if (fs.existsSync(candidate)) {
      const realRoot = fs.realpathSync(rootResolved)
      const realFile = fs.realpathSync(candidate)
      const rr = path.relative(realRoot, realFile)
      if (!rr || rr.startsWith('..') || path.isAbsolute(rr)) return null
    }
  } catch { return null }
  return candidate
}

export async function readLogSourceAsync(root, key, fallbackLines = []) {
  let file = ''
  if (key === 'launcher') file = path.join(root, 'logs', 'launcher.log')
  else if (key === 'game') file = await findGameLatestAsync(root) || path.join(root, 'logs', 'latest.log')
  else if (String(key).startsWith('crash:')) {
    file = resolveCrashReportPath(root, String(key).slice(6)) || ''
    if (!file) throw new Error('不允许读取崩溃报告以外的文件')
  }
  if (!file) {
    if (key === 'launcher') return { key, path: '', text: fallbackLines.join('\n'), truncated: false, size: 0 }
    throw new Error('日志文件不存在')
  }
  const resolved = path.resolve(file)
  if (!resolved.startsWith(path.resolve(root) + path.sep)) throw new Error('不允许读取游戏目录以外的文件')
  try { await fsp.access(resolved) } catch {
    if (key === 'launcher') return { key, path: '', text: fallbackLines.join('\n'), truncated: false, size: 0 }
    throw new Error('日志文件不存在')
  }
  const r = await readTextTailAsync(resolved)
  return { key, path: resolved, ...r }
}

/** 隐藏服务器地址时，结构化清掉配置里保存的联机地址（域名、IP、[IPv6] 都覆盖） */
function sanitizeConfigForBundle(config, hide) {
  let cloned
  try { cloned = JSON.parse(JSON.stringify(config ?? {})) } catch { cloned = {} }
  if (!hide || !cloned || typeof cloned !== 'object') return cloned
  const scrubServer = (srv) => {
    if (!srv || typeof srv !== 'object') return srv
    for (const k of ['addr', 'address', 'host', 'hostname', 'server', 'ip']) {
      if (typeof srv[k] === 'string' && srv[k].trim()) srv[k] = '[服务器地址已隐藏]'
    }
    if ('port' in srv && srv.port !== '' && srv.port != null) srv.port = '[已隐藏]'
    return srv
  }
  for (const key of ['servers', 'recentServers', 'serverList']) {
    if (Array.isArray(cloned[key])) cloned[key] = cloned[key].map(scrubServer)
    else if (cloned[key] && typeof cloned[key] === 'object') cloned[key] = Object.fromEntries(Object.entries(cloned[key]).map(([k, v]) => [k, scrubServer(v)]))
  }
  for (const key of ['lastServer', 'lastServerAddr', 'serverHost', 'serverIp']) {
    if (typeof cloned[key] === 'string' && cloned[key].trim()) cloned[key] = '[服务器地址已隐藏]'
  }
  if (cloned.lastServer && typeof cloned.lastServer === 'object') scrubServer(cloned.lastServer)
  return cloned
}

/**
 * 把日志 / 崩溃报告 / 脱敏配置 / 系统信息打成一个 zip。
 * @returns {{path:string, files:string[], bytes:number}}
 */
export async function collectSupportBundle({ root, logs = [], state = {}, appInfo = {}, opts = {}, outPath }) {
  if (!outPath) throw new Error('缺少保存路径')
  const hide = !!opts.hideServerIps
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dlw-bundle-'))
  const files = []
  const put = (name, content) => {
    fs.writeFileSync(path.join(tmp, name), redact(content, { hideServers: hide }), 'utf8')
    files.push(name)
  }
  try {
    const lp = path.join(root, 'logs', 'launcher.log')
    put('launcher.log', fs.existsSync(lp) ? readTextTail(lp).text : logs.join('\n'))
    const gl = findGameLatest(root) || path.join(root, 'logs', 'latest.log')
    if (fs.existsSync(gl)) put('game-latest.log', readTextTail(gl).text)
    const crash = listLogSources(root).find((s) => String(s.key).startsWith('crash:'))
    if (crash) put('crash-report.txt', readTextTail(crash.path).text)
    put('config.json', JSON.stringify(sanitizeConfigForBundle(state.config ?? {}, hide), null, 2))
    const sys = [
      'DLW 启动器求助包',
      `生成时间: ${new Date().toISOString()}`,
      `平台: ${process.platform} ${process.arch} / ${os.release()}`,
      `Electron: ${appInfo.electron ? appInfo.electron : '-'}  Node: ${process.versions.node}`,
      `打包模式: ${appInfo.packaged ? '是' : '否'}`,
      `游戏目录: ${root}`,
      `当前版本: ${state.selectedVersion || '未安装'}`,
      `已装版本: ${(state.versions ?? []).map((v) => `${v.id}(${v.loader}${v.mcVersion ? `/${v.mcVersion}` : ''})`).join(', ') || '无'}`,
      `Java: ${(state.java?.list ?? []).map((j) => `Java ${j.major ?? '?'} ${j.bits ? j.bits + '位' : ''} ${j.path}`).join(' | ') || '未检测到'}`,
      `账户: ${(state.accounts ?? []).map((a) => `${a.name}(${a.type})`).join(', ') || '无'}`,
      `正在运行: ${state.running ? `${state.running.version} pid=${state.running.pid}` : '否'}`,
      `隐藏服务器 IP: ${hide ? '是' : '否'}`,
    ].join('\n')
    put('system.txt', sys)
    put('README.txt', '这是 DLW 启动器的求助包，已自动脱敏 token、邮箱、本机用户名路径'
      + (hide ? '和服务器 IP' : '（未隐藏服务器 IP）')
      + '。\n包含：launcher.log（启动器日志）、game-latest.log（游戏最新日志）、crash-report.txt（最新崩溃报告，如有）、config.json（脱敏配置）、system.txt（环境信息）。')
    fs.mkdirSync(path.dirname(outPath), { recursive: true })
    try {
      await runTarAsync(['-a', '-cf', outPath, '-C', tmp, ...files], 60000)
    } catch (e) {
      throw new Error('打包求助包失败：' + String(e?.message ?? e))
    }
    return { path: outPath, files, bytes: fs.statSync(outPath).size }
  } finally {
    try { fs.rmSync(tmp, { recursive: true, force: true }) } catch {}
  }
}
