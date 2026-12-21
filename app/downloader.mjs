/**
 * 统一下载器（所有联网下载都走这里）
 * - 多源回退 + 源测速缓存（10 分钟）
 * - 断点续传（.part）
 * - SHA1 / SHA512 校验，失败重下
 * - 并发限流（全局 16，单源 16，可配）
 * - 16 线程分段下载（沿用原 kernel 的分段思路，改为落盘可续传）
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { once } from 'node:events'
import { Readable } from 'node:stream'
import { Agent, fetch as undiciFetch } from 'undici'
import { ROOT } from './paths.mjs'

const UA = 'DLW-Launcher/0.2.0'
// 统一用独立连接池：允许高并发长连接复用，开启 IPv4/IPv6 快速回退，避免默认池/慢双栈拖尾
const HTTP_AGENT = new Agent({
  connections: 128,
  pipelining: 0,
  keepAliveTimeout: 60000,
  keepAliveMaxTimeout: 300000,
  connect: { timeout: 8000, autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 300 },
})
function netFetch(url, init = {}) {
  return undiciFetch(url, { ...init, dispatcher: HTTP_AGENT })
}
/** 退出/销毁时主动关闭独立连接池，释放所有 Keep-Alive socket，避免句柄拖住进程退出 */
export async function closeDownloader({ destroy = false } = {}) {
  try {
    if (destroy) {
      if (typeof HTTP_AGENT.destroy === 'function') await HTTP_AGENT.destroy()
      else if (typeof HTTP_AGENT.close === 'function') await HTTP_AGENT.close()
    } else if (typeof HTTP_AGENT.close === 'function') {
      await HTTP_AGENT.close()
    }
  } catch {}
}

/* ============================ 下载统计 / 源健康 ============================ */
const dlStats = {
  attempts: 0, ok: 0, failed: 0, retries: 0, sourceSwitches: 0,
  timeouts: 0, slowAborts: 0, rateSkipped: 0,
  connectTimeouts: 0, firstByteTimeouts: 0, idleTimeouts: 0, rateLimit429: 0,
  metaCacheHits: 0, metaCacheMisses: 0, metaCacheRevalidated: 0, metaCacheStaleFallback: 0,
  metaCacheCorrupt: 0, metaCacheWrites: 0,
}
const CLASS_FIELDS = {
  connect_timeout: 'connectTimeouts',
  first_byte_timeout: 'firstByteTimeouts',
  idle_timeout: 'idleTimeouts',
  rate_429: 'rateLimit429',
}
const classByHost = new Map()
const classByStage = new Map()
const emptyClassCounts = () => ({ connectTimeouts: 0, firstByteTimeouts: 0, idleTimeouts: 0, rateLimit429: 0 })

function classifyNetError(e, { phase = '', timeout = 0, url = '', stage = '' } = {}) {
  let err = e
  if (!(err instanceof Error)) {
    const wrapped = new Error(String(err))
    wrapped.cause = e
    err = wrapped
  }
  if (!err.dlwStage && stage) err.dlwStage = stage
  if (err.dlwKind) return err
  const msg = String(err.message ?? '')
  const cause = err.cause || {}
  const causeText = `${cause.code || ''} ${cause.message || ''} ${cause.name || ''}`
  const all = `${msg} ${err.code || ''} ${causeText}`
  if (err.status === 429 || /HTTP 429/.test(msg)) {
    err.dlwKind = 'rate_429'
  } else if (/UND_ERR_CONNECT_TIMEOUT|CONNECT_TIMEOUT|ETIMEDOUT/i.test(all) || /连接超时|镜像无响应/.test(msg)) {
    err.dlwKind = 'connect_timeout'
  } else if (/首字节超时|UND_ERR_HEADERS_TIMEOUT/i.test(all)) {
    err.dlwKind = 'first_byte_timeout'
  } else if (/空闲超时|长时间没有数据|下载超时|UND_ERR_BODY_TIMEOUT/i.test(msg)) {
    err.dlwKind = 'idle_timeout'
  } else if (err.name === 'TimeoutError' || /operation was aborted|TimeoutError/i.test(msg)) {
    err.dlwKind = phase === 'idle' ? 'idle_timeout' : phase === 'connect' ? 'connect_timeout' : 'first_byte_timeout'
  }
  if (err.dlwKind === 'connect_timeout' || err.dlwKind === 'first_byte_timeout' || err.dlwKind === 'idle_timeout') {
    const sec = timeout > 0 ? `${Math.max(1, Math.round(timeout / 1000))}s ` : ''
    if (err.dlwKind === 'connect_timeout' && !/超时/.test(msg)) err.message = `连接超时${sec ? `（${sec.trim()}）` : ''}`
    if (err.dlwKind === 'first_byte_timeout' && !/超时/.test(msg)) err.message = `首字节超时${sec ? `（${sec.trim()}无响应）` : ''}`
    if (err.dlwKind === 'idle_timeout' && !/超时/.test(msg)) err.message = `空闲超时${sec ? `（${sec.trim()}无数据）` : ''}`
  } else if (err.dlwKind === 'rate_429') {
    err.message = 'HTTP 429 限流'
  }
  return err
}

function recordClassFailure(e, url, stage = 'download') {
  if (!e || typeof e !== 'object') return
  const field = CLASS_FIELDS[e.dlwKind]
  if (!field || e._dlwCounted) return
  e._dlwCounted = true
  dlStats[field] = (Number(dlStats[field]) || 0) + 1
  if (e.dlwKind === 'connect_timeout' || e.dlwKind === 'first_byte_timeout' || e.dlwKind === 'idle_timeout') dlStats.timeouts++
  const host = hostOf(url)
  const st = String(e.dlwStage || stage || 'download')
  for (const [map, key] of [[classByHost, host], [classByStage, st]]) {
    let row = map.get(key)
    if (!row) { row = emptyClassCounts(); map.set(key, row) }
    row[field]++
  }
}

function isTransientMetaErr(e) {
  if (!e) return false
  if (e.dlwKind) return true
  if (e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) return false
  return true
}

/* 源失败/回退事件环形缓冲：调用方（kernel）可定时 drain 进启动器日志，失败源、文件、原因一目了然 */
const sourceEvents = []
const SOURCE_EVENT_LIMIT = 300
function pushSourceEvent(ev) {
  sourceEvents.push({ at: Date.now(), ...ev })
  if (sourceEvents.length > SOURCE_EVENT_LIMIT) sourceEvents.splice(0, sourceEvents.length - SOURCE_EVENT_LIMIT)
}
/** 取出并清空自上次调用以来记录的源失败/回退事件 */
export function drainSourceEvents() {
  return sourceEvents.splice(0, sourceEvents.length)
}

export function getDownloadStats(reset = false) {
  const out = { ...dlStats }
  out.hosts = [...hostHealth.entries()].map(([host, h]) => ({ host, ...h }))
  out.byHost = [...classByHost.entries()].map(([host, v]) => ({ host, ...v }))
  out.byStage = [...classByStage.entries()].map(([stage, v]) => ({ stage, ...v }))
  out.sourceEvents = sourceEvents.slice(-40)
  if (reset) {
    for (const k of Object.keys(dlStats)) dlStats[k] = 0
    classByHost.clear()
    classByStage.clear()
    sourceEvents.length = 0
  }
  return out
}

/* ============================ 元数据磁盘缓存（ETag + TTL） ============================ */
let META_CACHE_DIR = path.join(ROOT, 'dlw-cache', 'metadata')
/** 切换游戏根目录后刷新缓存目录（每个根目录独立缓存） */
export function refreshDownloaderRoot() {
  META_CACHE_DIR = path.join(ROOT, 'dlw-cache', 'metadata')
}
const META_CACHE_SCHEMA = 1
const META_CACHE_DEFAULT_TTL = 10 * 60 * 1000
const META_CACHE_MAX_BYTES = 32 * 1024 * 1024

function metaCachePath(key) {
  return path.join(META_CACHE_DIR, crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 40) + '.json')
}

function removeCacheFile(file) {
  try { fs.rmSync(file, { force: true }) } catch {}
}

function readMetaCache(key) {
  const file = metaCachePath(key)
  let raw
  try { raw = fs.readFileSync(file, 'utf8') } catch { return null }
  try {
    if (raw.length > META_CACHE_MAX_BYTES) throw new Error('cache too large')
    const rec = JSON.parse(raw)
    if (!rec || rec.schema !== META_CACHE_SCHEMA || rec.key !== key || typeof rec.bodyText !== 'string' || typeof rec.sha256 !== 'string') {
      throw new Error('bad cache record')
    }
    const hash = crypto.createHash('sha256').update(rec.bodyText).digest('hex')
    if (hash !== rec.sha256) throw new Error('cache hash mismatch')
    const data = JSON.parse(rec.bodyText)
    const expiresAt = Number(rec.expiresAt) || 0
    const storedAt = Number(rec.storedAt) || 0
    return { rec, data, fresh: Date.now() < expiresAt, expiresAt, storedAt }
  } catch {
    dlStats.metaCacheCorrupt++
    removeCacheFile(file)
    return null
  }
}

function writeMetaCache(key, url, bodyText, etag, ttlMs) {
  const file = metaCachePath(key)
  const tmp = `${file}.${process.pid}.${Math.random().toString(36).slice(2, 8)}.tmp`
  try {
    if (typeof bodyText !== 'string' || !bodyText.length) return
    const now = Date.now()
    const rec = {
      schema: META_CACHE_SCHEMA,
      key,
      url: String(url || ''),
      etag: String(etag || ''),
      storedAt: now,
      expiresAt: now + Math.max(10, Number(ttlMs) || META_CACHE_DEFAULT_TTL),
      sha256: crypto.createHash('sha256').update(bodyText).digest('hex'),
      bodyText,
    }
    fs.mkdirSync(META_CACHE_DIR, { recursive: true })
    fs.writeFileSync(tmp, JSON.stringify(rec), 'utf8')
    fs.renameSync(tmp, file)
    dlStats.metaCacheWrites++
  } catch {
    try { fs.rmSync(tmp, { force: true }) } catch {}
  }
}
export const MAX_PARALLEL_BYTES = 2048 * 1048576
const SEG_MIN = 1048576
const SEG_HDD_MIN = 4 * 1048576
const SEG_MAX = 4 * 1048576
/** 分段大小自适应：SSD 小文件 1MB 起，HDD 统一 4MB 大段减少随机寻道（约 64–128 段封顶） */
function segSizeFor(size) {
  const base = diskThreadCap > 0 ? SEG_HDD_MIN : SEG_MIN
  const perSeg = Math.ceil(size / (diskThreadCap > 0 ? 64 : 128))
  return Math.min(SEG_MAX, Math.max(base, perSeg))
}
const SOURCE_CACHE_MS = 10 * 60 * 1000
export const DEFAULT_THREADS = 16

/* ============================ 并发限流 ============================ */

class Limiter {
  constructor(max) {
    this.max = Math.max(1, max | 0)
    this.active = 0
    this.queue = []
  }
  setMax(n) {
    const next = Math.max(1, Number(n) | 0)
    this.max = next
    this.drain()
  }
  acquire(signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(abortError(signal))
      const item = { resolve, reject, signal, onAbort: null }
      if (signal) {
        item.onAbort = () => {
          const i = this.queue.indexOf(item)
          if (i >= 0) this.queue.splice(i, 1)
          reject(abortError(signal))
        }
        signal.addEventListener('abort', item.onAbort, { once: true })
      }
      this.queue.push(item)
      this.drain()
    })
  }
  drain() {
    while (this.active < this.max && this.queue.length) {
      const item = this.queue.shift()
      if (item.signal && item.onAbort) item.signal.removeEventListener('abort', item.onAbort)
      this.active++
      let released = false
      const release = () => {
        if (released) return
        released = true
        this.active = Math.max(0, this.active - 1)
        this.drain()
      }
      item.resolve(release)
    }
  }
}

const globalLimiter = new Limiter(DEFAULT_THREADS)
const hostLimiters = new Map()
let configuredThreadLimit = DEFAULT_THREADS
let diskThreadCap = 0

function applyThreadLimits() {
  const effective = diskThreadCap > 0 ? Math.min(configuredThreadLimit, diskThreadCap) : configuredThreadLimit
  globalLimiter.setMax(effective)
  for (const limiter of hostLimiters.values()) limiter.setMax(effective)
}

function hostLimiter(url) {
  let host = ''
  try { host = new URL(url).host } catch {}
  if (!hostLimiters.has(host)) hostLimiters.set(host, new Limiter(globalLimiter.max))
  return hostLimiters.get(host)
}

/** 全局并发上限（来自 config.downloadThreads） */
export function setThreadLimit(n) {
  configuredThreadLimit = Math.max(1, Number(n) | 0)
  applyThreadLimits()
}

/** 按游戏目录磁盘类型限制并发：HDD 给较低上限，SSD/未知传 0 表示不额外限制 */
export function setDiskThreadCap(n) {
  diskThreadCap = Math.max(0, Number(n) | 0)
  applyThreadLimits()
}

/** 给调用方明确指定的并发数套上磁盘上限（小文件池/加载器下载等不走全局限流时需要） */
export function diskThreadLimit(n) {
  const v = Math.max(1, Number(n) | 0)
  return diskThreadCap > 0 ? Math.min(v, diskThreadCap) : v
}

/** 按文件大小/磁盘类型给出大文件分段线程数；小文件保持 1，避免为小文件增加请求开销 */
export function segmentThreadsFor(size) {
  const s = Math.max(0, Number(size) || 0)
  if (diskThreadCap > 0) return s >= 8 * 1048576 ? Math.min(4, diskThreadCap) : 1
  if (s >= 16 * 1048576) return 6
  if (s >= 4 * 1048576) return 4
  return 1
}

function abortError(signal) {
  const reason = signal?.reason
  if (reason instanceof Error) return reason
  const e = new Error('下载已取消')
  e.name = 'AbortError'
  return e
}

class HashMismatchError extends Error {
  constructor(algo, expected, actual) {
    super(`校验失败（${algo} 不一致）`)
    this.name = 'HashMismatchError'
    this.algo = algo
    this.expected = expected
    this.actual = actual
  }
}

/* ============================ 源解析 ============================ */

const BMCLAPI_ORIGIN = 'https://bmclapi2.bangbang93.com'
const BMCLAPI_MAVEN = BMCLAPI_ORIGIN + '/maven/'
const MAVEN_MIRROR_HOSTS = new Set([
  'maven.minecraftforge.net',
  'libraries.minecraft.net',
  'maven.fabricmc.net',
  'maven.quiltmc.org',
  'maven.neoforged.net',
])
// 按文件类型整理的兜底源：Mojang 元数据/客户端 jar → BMCLAPI 同路径；资源文件 → BMCLAPI /assets/
const MOJANG_MIRROR_HOSTS = new Set([
  'piston-meta.mojang.com',
  'piston-data.mojang.com',
  'launchermeta.mojang.com',
  'launcher.mojang.com',
])

/** 给已知的官方源补一个 BMCLAPI 镜像候选（Maven 依赖 → /maven/；Mojang 元数据/客户端 → 同路径；资源文件 → /assets/） */
export function mirrorUrls(input) {
  const urls = (Array.isArray(input) ? input : [input]).filter(Boolean)
  const out = [...new Set(urls)]
  for (const u of urls) {
    try {
      const x = new URL(u)
      let m = ''
      if (MAVEN_MIRROR_HOSTS.has(x.hostname)) {
        const p = x.pathname.replace(/^\/releases\//, '/').replace(/^\/+/, '')
        m = BMCLAPI_MAVEN + p
      } else if (MOJANG_MIRROR_HOSTS.has(x.hostname)) {
        m = BMCLAPI_ORIGIN + x.pathname + x.search
      } else if (x.hostname === 'resources.download.minecraft.net') {
        m = `${BMCLAPI_ORIGIN}/assets${x.pathname}`
      }
      if (m && !out.includes(m)) out.push(m)
    } catch {}
  }
  return out
}

const sourceCache = new Map()
const sourceInFlight = new Map()
const hostHealth = new Map()

/** 测速实际读取的字节数：256KB 足够拉开吞吐差距，又不至于浪费流量 */
const PROBE_BYTES = 256 * 1024

function sourceHostKey(urls) {
  return [...new Set(urls.map(hostOf))].sort().join('|')
}

function markHostFailure(url) {
  const host = hostOf(url)
  if (!host) return
  const h = hostHealth.get(host) ?? {}
  h.failAt = Date.now()
  h.consecutiveFails = (Number(h.consecutiveFails) || 0) + 1
  hostHealth.set(host, h)
}

function markHostSuccess(url) {
  const host = hostOf(url)
  if (!host) return
  const h = hostHealth.get(host) ?? {}
  h.failAt = 0
  h.consecutiveFails = 0
  h.okAt = Date.now()
  hostHealth.set(host, h)
}

function markHostSlow(url, bps = 0) {
  const host = hostOf(url)
  if (!host) return
  const h = hostHealth.get(host) ?? {}
  const now = Date.now()
  // 单次小文件涓流不代表整个源不可用；60 秒内累计两次涓流才把该源短暂降级，避免误杀官方 CDN
  if (h.slowProbeAt && now - h.slowProbeAt < 60000) h.slowStrikes = (Number(h.slowStrikes) || 0) + 1
  else h.slowStrikes = 1
  h.slowProbeAt = now
  if (h.slowStrikes >= 2) {
    h.slowAt = now
    h.slowBps = Math.max(0, Math.round(Number(bps) || 0))
  }
  hostHealth.set(host, h)
}

function isHostSlow(host) {
  const h = hostHealth.get(host)
  return !!(h?.slowAt && Date.now() - h.slowAt < 2 * 60 * 1000)
}

/** 连续失败 2 次或近期实测持续低速，视为坏源（10 分钟惩罚；官方源失败会走兜底重试） */
function isHostPenalized(host) {
  const h = hostHealth.get(host)
  const failed = !!((Number(h?.consecutiveFails) || 0) >= 2 && h.failAt && h.failAt > (h.okAt || 0) && Date.now() - h.failAt < 5 * 60 * 1000)
  return failed || isHostSlow(host)
}

/** 已知限流源令牌桶（按主机共用；BMCLAPI 短期配额 10 次 / 60 秒，不并发猛冲） */
const HOST_RATE_RULES = {
  'bmclapi2.bangbang93.com': { capacity: 10, windowMs: 60000 },
}
const hostBuckets = new Map()

function bucketState(url) {
  const host = hostOf(url)
  const rule = HOST_RATE_RULES[host]
  if (!rule) return null
  let b = hostBuckets.get(host)
  if (!b) {
    b = { tokens: rule.capacity, at: Date.now() }
    hostBuckets.set(host, b)
  }
  const now = Date.now()
  const elapsed = now - b.at
  if (elapsed > 0) {
    b.tokens = Math.min(rule.capacity, b.tokens + (elapsed / rule.windowMs) * rule.capacity)
    b.at = now
  }
  return { b, rule }
}

/** 不消耗令牌的可用性检查，用于源排序/跳过已耗尽的限流源 */
function hostBudgetAvailable(url) {
  const s = bucketState(url)
  return !s || s.b.tokens >= 1
}

/** 真正发起请求前扣 1 个令牌；没有令牌返回 false，由调用方决定跳过或等待恢复 */
function acquireHostBudget(url, countSkip = true) {
  const s = bucketState(url)
  if (!s) return true
  if (s.b.tokens < 1) {
    if (countSkip) dlStats.rateSkipped++
    return false
  }
  s.b.tokens -= 1
  return true
}

/** 备用限流源额度耗尽时短暂等待令牌恢复，避免主源一次抖动就直接下载失败 */
async function waitHostBudget(url, maxWaitMs = 12000, signal) {
  const deadline = Date.now() + maxWaitMs
  for (;;) {
    if (acquireHostBudget(url, false)) return true
    const s = bucketState(url)
    if (!s) return true
    const remain = deadline - Date.now()
    if (remain <= 0) return false
    const needMs = Math.ceil(((1 - s.b.tokens) / s.rule.capacity) * s.rule.windowMs)
    await sleep(Math.min(remain, Math.max(150, Math.min(needMs, 3000))), signal)
  }
}

/** 按缓存的主机顺序加上近期失败惩罚排序；近期失败的主机自动沉底，下一次直接先试别的源 */
function orderByHostHealth(urls, order = []) {
  const rank = new Map(order.map((h, i) => [h, i]))
  return urls
    .map((url, idx) => ({ url, idx, host: hostOf(url) }))
    .sort((a, b) => {
      const pa = isHostPenalized(a.host) ? 1 : 0
      const pb = isHostPenalized(b.host) ? 1 : 0
      if (pa !== pb) return pa - pb
      const ra = rank.has(a.host) ? rank.get(a.host) : 1e6
      const rb = rank.has(b.host) ? rank.get(b.host) : 1e6
      if (ra !== rb) return ra - rb
      return a.idx - b.idx
    })
    .map((x) => x.url)
}

/**
 * 多个候选源按主机组合只测速一次：每个主机组合并发测 256KB，快的排前面并缓存 10 分钟；
 * 同一时间多个文件同时命中未缓存的主机组合时共用一次测速，不会几千个资源各测一轮。
 */
export async function resolveSource(input, { timeout = 4000, signal } = {}) {
  const urls = [...new Set((Array.isArray(input) ? input : [input]).filter(Boolean))]
  if (signal?.aborted) throw abortError(signal)
  if (urls.length <= 1) return urls
  const key = sourceHostKey(urls)
  const now = Date.now()
  const hit = sourceCache.get(key)
  if (hit && now - hit.at < SOURCE_CACHE_MS) return orderByHostHealth(urls, hit.order)
  if (sourceInFlight.has(key)) {
    const waitJob = sourceInFlight.get(key)
    const order = await new Promise((resolve, reject) => {
      if (!signal) return waitJob.then(resolve, reject)
      if (signal.aborted) return reject(abortError(signal))
      const onAbort = () => reject(abortError(signal))
      signal.addEventListener('abort', onAbort, { once: true })
      waitJob.then(
        (v) => { signal.removeEventListener('abort', onAbort); resolve(v) },
        (e) => { signal.removeEventListener('abort', onAbort); reject(e) },
      )
    })
    return orderByHostHealth(urls, order)
  }
  const job = (async () => {
    const probes = await Promise.all(urls.map(async (url) => {
      const host = hostOf(url)
      const t0 = Date.now()
      try {
        if (signal?.aborted) throw abortError(signal)
        if (!acquireHostBudget(url)) {
          markHostFailure(url)
          return { url, host, bps: -1 }
        }
        const sig = signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout)
        const res = await netFetch(url, {
          headers: { 'user-agent': UA, 'accept-encoding': 'identity', range: `bytes=0-${PROBE_BYTES - 1}` },
          signal: sig,
          method: 'GET',
        })
        if (signal?.aborted) {
          try { await res.body?.cancel() } catch {}
          throw abortError(signal)
        }
        // 429/503 只是被限流，源本身可达，保留下来靠退避重试
        if (res.status === 429 || res.status === 503) {
          try { await res.body?.cancel() } catch {}
          markHostFailure(url)
          return { url, host, bps: -1 }
        }
        if (!res.ok && res.status !== 206) {
          try { await res.body?.cancel() } catch {}
          markHostFailure(url)
          return null
        }
        // 读满 256KB 计时（含建连/首字节延迟）：总耗时高 = 真实吞吐好，而不只是握手快
        const reader = res.body.getReader()
        let got = 0
        try {
          while (got < PROBE_BYTES) {
            if (signal?.aborted) throw abortError(signal)
            const { done, value } = await reader.read()
            if (done) break
            got += value.byteLength
          }
        } finally {
          try { await reader.cancel() } catch {}
        }
        if (signal?.aborted) throw abortError(signal)
        if (!got) { markHostFailure(url); return null }
        const ms = Math.max(1, Date.now() - t0)
        const bps = got / ms
        hostHealth.set(host, { bps, okAt: Date.now(), failAt: 0 })
        return { url, host, bps }
      } catch (e) {
        if (signal?.aborted) throw abortError(signal)
        markHostFailure(url)
        return null
      }
    }))
    if (signal?.aborted) throw abortError(signal)
    const ok = probes.filter((p) => p && p.bps > 0).sort((a, b) => b.bps - a.bps)
    const throttled = probes.filter((p) => p && p.bps === -1)
    // 可达源排前面，被限流的排其后；探测失败的源也保留为兜底，避免唯一可用源中途挂起时无路可退
    const order = []
    for (const p of [...ok, ...throttled]) if (!order.includes(p.host)) order.push(p.host)
    for (const u of urls) {
      const h = hostOf(u)
      if (!order.includes(h)) order.push(h)
    }
    sourceCache.set(key, { at: Date.now(), order })
    return order
  })()
  sourceInFlight.set(key, job)
  // 调用方取消时不要把等待中的探测留在后台占着连接
  job.catch(() => {})
  try {
    const order = await new Promise((resolve, reject) => {
      if (!signal) return job.then(resolve, reject)
      if (signal.aborted) return reject(abortError(signal))
      const onAbort = () => reject(abortError(signal))
      signal.addEventListener('abort', onAbort, { once: true })
      job.then(
        (v) => { signal.removeEventListener('abort', onAbort); resolve(v) },
        (e) => { signal.removeEventListener('abort', onAbort); reject(e) },
      )
    })
    return orderByHostHealth(urls, order)
  } finally {
    sourceInFlight.delete(key)
  }
}

/* ============================ 基础工具 ============================ */

function fileHash(file, algo) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash(algo)
    const s = fs.createReadStream(file)
    s.on('data', (c) => h.update(c))
    s.on('end', () => resolve(h.digest('hex')))
    s.on('error', reject)
  })
}

async function verifyFile(file, { sha1, sha512 } = {}) {
  if (sha1) {
    const got = await fileHash(file, 'sha1')
    if (got.toLowerCase() !== String(sha1).toLowerCase()) throw new HashMismatchError('sha1', sha1, got)
  }
  if (sha512) {
    const got = await fileHash(file, 'sha512')
    if (got.toLowerCase() !== String(sha512).toLowerCase()) throw new HashMismatchError('sha512', sha512, got)
  }
}

function unlinkQuiet(...files) {
  for (const f of files) { try { fs.rmSync(f, { force: true }) } catch {} }
}

async function sleep(ms, signal) {
  if (signal?.aborted) throw abortError(signal)
  await new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    const onAbort = () => { clearTimeout(t); reject(abortError(signal)) }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** 取文件总大小：HEAD 请求，不做正文往返（分段/单连接请求本身都会带回 range 信息）；不支持时返回 0 */
export async function probeSize(url, headers = {}) {
  try {
    const res = await netFetch(url, {
      method: 'HEAD',
      headers: { 'user-agent': UA, ...headers },
      signal: AbortSignal.timeout(8000),
    })
    const len = Number(res.headers.get('content-length') ?? 0)
    try { await res.body?.cancel() } catch {}
    if (len > 0) return len
    // 个别镜像 HEAD 不给长度：退回 0，让单连接自己从 206 响应取
    return 0
  } catch {
    return 0
  }
}

/* ============================ 单连接（可续传） ============================ */

async function downloadSingle(url, target, opts = {}) {
  const { onProgress, signal, idle = 20000, connectTimeout = 6000, firstByteTimeout, headers = {} } = opts
  const part = target + '.part'
  const stage = String(opts.stage || 'download')
  fs.mkdirSync(path.dirname(target), { recursive: true })

  let existing = 0
  try { existing = fs.statSync(part).size } catch {}

  const ctrl = new AbortController()
  let timer = null
  let rejectIdle = null
  let phase = 'connect'
  // 即使底层 fetch / reader 在 abort 后没有及时 settle，也能靠这个 Promise 卡住超时，避免一个连接永远挂起
  const idlePromise = new Promise((_, reject) => { rejectIdle = reject })
  idlePromise.catch(() => {})
  const abortNow = (err) => {
    try { rejectIdle?.(err) } catch {}
    try { ctrl.abort(err) } catch {}
  }
  const timeoutErr = (kind, message) => {
    const err = new Error(message)
    err.name = 'TimeoutError'
    err.dlwKind = kind
    err.dlwStage = stage
    return err
  }
  const kick = (ms, kind, message) => {
    clearTimeout(timer)
    timer = setTimeout(() => abortNow(timeoutErr(kind, message)), Math.max(1, ms))
  }
  const combined = signal ? AbortSignal.any([signal, ctrl.signal]) : ctrl.signal
  // 建连阶段用更短的超时，避免镜像挂起时长时间卡住
  timer = setTimeout(() => abortNow(timeoutErr('connect_timeout', '连接超时（镜像无响应）')), connectTimeout)

  let res
  try {
    res = await Promise.race([
      netFetch(url, {
        redirect: 'follow',
        headers: {
          'user-agent': UA,
          'accept-encoding': 'identity',
          ...headers,
          ...(existing > 0 ? { range: `bytes=${existing}-` } : {}),
        },
        signal: combined,
      }),
      idlePromise,
    ])
    clearTimeout(timer)
    if (signal?.aborted) throw abortError(signal)
    phase = 'first_byte'
    kick(Math.max(1000, Number(firstByteTimeout) || idle), 'first_byte_timeout', '首字节超时（服务器未返回数据）')
  } catch (e) {
    clearTimeout(timer)
    if (signal?.aborted) throw abortError(signal)
    if (!e?.dlwKind && ctrl.signal?.reason?.dlwKind) e = ctrl.signal.reason
    throw classifyNetError(e, { phase, timeout: phase === 'connect' ? connectTimeout : (firstByteTimeout || idle), stage })
  }

  if (res.status === 416 && existing > 0) {
    clearTimeout(timer)
    try { await res.body?.cancel() } catch {}
    // 服务器认为范围越界：.part 可能已完整，直接校验
    try {
      await verifyFile(part, opts)
      fs.renameSync(part, target)
      return fs.statSync(target).size
    } catch (e) {
      unlinkQuiet(part)
      throw e
    }
  }
  if (!res.ok) {
    clearTimeout(timer)
    const retryAfter = Math.max(1000, Math.min(30000, Number(res.headers.get('retry-after-short') || res.headers.get('retry-after') || 10) * 1000))
    try { await res.body?.cancel() } catch {}
    const err = new Error(res.status === 429 ? 'HTTP 429 限流' : `下载失败 HTTP ${res.status}`)
    err.status = res.status
    err.retryAfter = retryAfter
    if (res.status === 429) err.dlwKind = 'rate_429'
    throw err
  }

  let append = false
  let base = 0
  if (existing > 0 && res.status === 206) { append = true; base = existing }
  else if (existing > 0) { append = false; base = 0 }   // 服务器不支持续传，从头来

  const contentLen = Number(res.headers.get('content-length') ?? 0)
  let total = contentLen ? base + contentLen : 0
  if (!total) {
    const cr = res.headers.get('content-range') ?? ''
    const m = /\/(\d+)\s*$/.exec(cr)
    if (m) total = Number(m[1])
  }

  const ws = fs.createWriteStream(part, { flags: append ? 'a' : 'w' })
  let received = base
  let gotChunk = false
  const reader = res.body.getReader()
  try {
    while (true) {
      const { done: eof, value: chunk } = await Promise.race([reader.read(), idlePromise])
      if (eof) break
      if (!chunk?.byteLength) continue
      if (!gotChunk) {
        gotChunk = true
        phase = 'idle'
        kick(idle, 'idle_timeout', '空闲超时（下载长时间没有数据）')
      } else {
        kick(idle, 'idle_timeout', '空闲超时（下载长时间没有数据）')
      }
      received += chunk.length

      if (!ws.write(chunk)) await once(ws, 'drain')
      if (onProgress) onProgress({ received, total: total || received })
    }
    await new Promise((resolve, reject) => ws.end((err) => (err ? reject(err) : resolve())))
  } catch (e) {
    clearTimeout(timer)
    try { await reader.cancel() } catch {}
    try { ws.destroy() } catch {}
    if (signal?.aborted) throw abortError(signal)
    if (!e?.dlwKind && ctrl.signal?.reason?.dlwKind) e = ctrl.signal.reason
    throw classifyNetError(e, { phase, timeout: idle, stage })
  }
  clearTimeout(timer)

  if (!received) { unlinkQuiet(part); throw new Error('下载内容为空') }

  await verifyFile(part, opts)
  fs.renameSync(part, target)
  return received
}

/* ============================ 分段并行（可续传） ============================ */

function statePathOf(part) { return part + '.json' }

function readState(part) {
  try { return JSON.parse(fs.readFileSync(statePathOf(part), 'utf8')) } catch { return null }
}

function writeState(part, state) {
  const f = statePathOf(part)
  const tmp = f + '.tmp'
  try {
    fs.writeFileSync(tmp, JSON.stringify(state), 'utf8')
    fs.renameSync(tmp, f)
  } catch {}
}

async function downloadSegmented(url, target, opts, size) {
  const { onProgress, signal, threads = DEFAULT_THREADS } = opts
  // 分段超时是“空闲超时”：连接或读取期间只要持续有数据就重置，不再给整段设总时限
  const segIdle = Math.max(4000, Math.min(30000, Number(opts.segmentTimeout) || 12000))
  const part = target + '.part'
  const segSize = segSizeFor(size)
  const segCount = Math.ceil(size / segSize)
  fs.mkdirSync(path.dirname(target), { recursive: true })

  let state = readState(part)
  if (!state || state.size !== size || state.segSize !== segSize || !Array.isArray(state.done)) {
    const fd0 = fs.openSync(part, 'w')
    try { fs.ftruncateSync(fd0, size) } finally { fs.closeSync(fd0) }
    state = { size, segSize, done: [] }
    writeState(part, state)
  }

  const done = new Set(state.done.filter((i) => Number.isInteger(i) && i >= 0 && i < segCount))
  const todo = []
  for (let i = 0; i < segCount; i++) if (!done.has(i)) todo.push(i)
  const already = done.size * segSize
  let received = Math.min(already, size)

  if (!todo.length) {
    try {
      await verifyFile(part, opts)
      fs.renameSync(part, target)
      unlinkQuiet(statePathOf(part))
      return fs.statSync(target).size
    } catch (e) {
      unlinkQuiet(part, statePathOf(part))
      if (e instanceof HashMismatchError) throw e
      throw e
    }
  }

  const fd = fs.openSync(part, 'r+')
  let cursor = 0
  let failure = null
  let lastSave = 0
  const saveState = () => { state.done = [...done]; writeState(part, state); lastSave = Date.now() }
  const writeAll = (buf, pos) => {
    let off = 0
    while (off < buf.byteLength) {
      const written = fs.writeSync(fd, buf, off, buf.byteLength - off, pos + off)
      if (!(written > 0)) throw new Error('写入分段失败')
      off += written
    }
  }

  const fetchSeg = async (idx) => {
    const start = idx * segSize
    const end = Math.min(start + segSize - 1, size - 1)
    const expect = end - start + 1
    const stage = String(opts.stage || 'download')
    let lastErr
    for (let attempt = 1; attempt <= 2; attempt++) {
      if (signal?.aborted) throw abortError(signal)
      let releaseG = null
      let releaseH = null
      let timer = null
      let reader = null
      let phase = 'connect'
      let ctrl = null
      try {
        releaseG = await globalLimiter.acquire(signal)
        releaseH = await hostLimiter(url).acquire(signal)
        ctrl = new AbortController()
        let rejectIdle = null
        const idlePromise = new Promise((_, reject) => { rejectIdle = reject })
        idlePromise.catch(() => {})
        const abortNow = (err) => {
          try { rejectIdle?.(err) } catch {}
          try { ctrl.abort(err) } catch {}
        }
        const timeoutErr = (kind, message) => {
          const err = new Error(message)
          err.name = 'TimeoutError'
          err.dlwKind = kind
          err.dlwStage = stage
          return err
        }
        const kick = (ms, kind, message) => {
          clearTimeout(timer)
          timer = setTimeout(() => abortNow(timeoutErr(kind, message)), Math.max(1, ms))
        }
        const combined = signal ? AbortSignal.any([signal, ctrl.signal]) : ctrl.signal
        const segConnect = Math.max(1000, Math.min(segIdle, Number(opts.connectTimeout) > 0 ? Number(opts.connectTimeout) : 8000))
        timer = setTimeout(() => abortNow(timeoutErr('connect_timeout', '连接超时（分段请求无响应）')), segConnect)
        const res = await Promise.race([
          netFetch(url, {
            redirect: 'follow',
            headers: {
              'user-agent': UA,
              'accept-encoding': 'identity',
              ...(opts.headers ?? {}),
              range: `bytes=${start}-${end}`,
            },
            signal: combined,
          }),
          idlePromise,
        ])
        clearTimeout(timer)
        if (signal?.aborted) throw abortError(signal)
        if (res.status === 200) {
          try { await res.body?.cancel() } catch {}
          const err = new Error('源不支持分段下载')
          err.code = 'RANGE_UNSUPPORTED'
          throw err
        }
        if (res.status !== 206) {
          const retryAfter = Math.max(1000, Math.min(30000, Number(res.headers.get('retry-after-short') || res.headers.get('retry-after') || 10) * 1000))
          try { await res.body?.cancel() } catch {}
          const err = new Error(res.status === 429 ? 'HTTP 429 限流' : `HTTP ${res.status}`)
          err.status = res.status
          err.retryAfter = retryAfter
          if (res.status === 429) err.dlwKind = 'rate_429'
          throw err
        }
        phase = 'first_byte'
        kick(segIdle, 'first_byte_timeout', '首字节超时（分段未返回数据）')
        reader = res.body.getReader()
        let got = 0
        let lastReport = 0
        try {
          while (true) {
            const { done: eof, value } = await Promise.race([reader.read(), idlePromise])
            if (eof) break
            if (!value?.byteLength) continue
            if (!got) phase = 'idle'
            kick(segIdle, 'idle_timeout', '空闲超时（分段长时间没有数据）')
            if (got + value.byteLength > expect) {
              try { await reader.cancel() } catch {}
              throw new Error(`分段长度超出 ${got + value.byteLength}/${expect}`)
            }
            writeAll(value, start + got)
            got += value.byteLength

            const nowReport = Date.now()
            if (onProgress && nowReport - lastReport >= 200) {
              lastReport = nowReport
              onProgress({ received: Math.min(size, received + got), total: size })
            }
          }
        } finally {
          clearTimeout(timer)
        }
        if (got !== expect) throw new Error(`分段长度不符 ${got}/${expect}`)
        received += expect
        done.add(idx)
        if (Date.now() - lastSave > 800) saveState()
        onProgress?.({ received, total: size })
        return
      } catch (e) {
        clearTimeout(timer)
        let err = e
        try { await reader?.cancel() } catch {}
        if (signal?.aborted) throw abortError(signal)
        if (!err?.dlwKind && ctrl?.signal?.reason?.dlwKind) err = ctrl.signal.reason
        if (err?.code !== 'RANGE_UNSUPPORTED' && err?.dlwKind !== 'rate_429') {
          err = classifyNetError(err, { phase, timeout: segIdle, stage })
        }
        lastErr = err
        if (err.dlwKind) recordClassFailure(err, url, stage)
        if (err?.code === 'RANGE_UNSUPPORTED') break
        if (attempt < 2) {
          if (err?.status === 429) await sleep(Math.min(Number(err.retryAfter) || 5000, 8000), signal).catch(() => {})
          else await sleep(300, signal).catch(() => {})
        }
      } finally {
        clearTimeout(timer)
        releaseH?.()
        releaseG?.()
      }
    }
    throw lastErr
  }

  const worker = async () => {
    while (!failure && cursor < todo.length) {
      const idx = todo[cursor++]
      try {
        await fetchSeg(idx)
      } catch (e) {
        failure = failure ?? e
      }
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(threads, todo.length) }, worker))
  } finally {
    try { fs.closeSync(fd) } catch {}
    if (!failure) saveState()
  }
  if (failure) {
    // 保留 .part + 分段状态，下次直接按进度续传，不从头再来
    throw failure
  }

  try {
    await verifyFile(part, opts)
  } catch (e) {
    unlinkQuiet(part, statePathOf(part))
    throw e
  }
  fs.renameSync(part, target)
  unlinkQuiet(statePathOf(part))
  return size
}

/* ============================ 单个源 ============================ */

function headersFor(url) {
  return {}
}

async function downloadFromSource(url, target, opts) {
  const threads = Math.max(1, Number(opts.threads ?? DEFAULT_THREADS) | 0)
  const part = target + '.part'
  const cleanupSegState = () => unlinkQuiet(part, statePathOf(part), statePathOf(part) + '.tmp')
  const oldState = readState(part)
  // 之前的分段下载中断过：直接按原分段状态续
  if (oldState && oldState.size && threads > 1) {
    try {
      return await downloadSegmented(url, target, { ...opts, threads }, oldState.size)
    } catch (e) {
      if (e instanceof HashMismatchError) throw e
      if (e?.code === 'RANGE_UNSUPPORTED') {
        cleanupSegState()
        return await downloadSingle(url, target, opts)
      }
      // 分段续传失败：保留 .part 与分段状态，留给下次续传；只把内存状态清干净
      throw e
    }
  }
  // 单线程小文件不需要 HEAD 探测大小，直接 GET，省掉每个资源文件一次请求往返
  if (threads <= 1) return await downloadSingle(url, target, opts)
  const size = Number(opts.size) > 0 ? Number(opts.size) : await probeSize(url, headersFor(url))
  if (size > 0 && size <= MAX_PARALLEL_BYTES) {
    try {
      return await downloadSegmented(url, target, { ...opts, threads }, size)
    } catch (e) {
      if (e instanceof HashMismatchError) throw e
      if (e?.code === 'RANGE_UNSUPPORTED') {
        cleanupSegState()
        return await downloadSingle(url, target, opts)
      }
      // 分段失败（限流/超时）：保留 .part 续传进度，立刻换下一个源试；
      // 新源会读取同一份分段状态接着传（下载的是同一目标文件）。
      throw e
    }
  }
  return await downloadSingle(url, target, opts)
}

/**
 * 统一下载入口。
 * @param {string|string[]} input 一个或多个候选 URL
 * @param {string} target 目标文件
 * @param {{onProgress?:Function, sha1?:string, sha512?:string, threads?:number, signal?:AbortSignal, idle?:number, onSourceChange?:Function}} opts
 */
async function downloadFileInner(input, target, opts = {}) {
  const { sha1, sha512, signal, onSourceChange } = opts
  const stage = String(opts.stage || 'download')
  if (signal?.aborted) throw abortError(signal)

  // 目标已存在且哈希正确：直接复用
  if (fs.existsSync(target) && (sha1 || sha512)) {
    try {
      await verifyFile(target, { sha1, sha512 })
      return fs.statSync(target).size
    } catch {}
  }

  const candidates = mirrorUrls(input)
  let sources
  if (candidates.length <= 1) {
    sources = candidates
  } else if (opts.preferPrimary) {
    // 官方主源优先保证吞吐；但官方主源连续失败被标坏后，后续文件直接先走健康备用源，
    // 避免每个文件都先在坏源上重复等连接/首字节超时。备用源仍受 BMCLAPI 令牌桶约束。
    const primaryHost = hostOf(candidates[0])
    const primary = candidates.filter((u) => hostOf(u) === primaryHost)
    const rest = candidates.filter((u) => hostOf(u) !== primaryHost)
    const orderedRest = orderByHostHealth(rest)
    // 只有显式开启 preferHealthyPrimary（加载器 Maven 依赖预下载）才在坏主源时切到前列；
    // 普通资源下载仍保留主源优先，避免限流备用源耗尽时把健康主源排后导致直接失败。
    sources = (opts.preferHealthyPrimary && isHostPenalized(primaryHost)) ? [...orderedRest, ...primary] : [...primary, ...orderedRest]
  } else if (opts.skipResolve) {
    sources = orderByHostHealth(candidates)
  } else {
    sources = await resolveSource(candidates, { signal })
    if (signal?.aborted) throw abortError(signal)
  }
  let lastErr = null
  const triedSources = []
  const sourceErrors = new Map()

  for (let si = 0; si < sources.length; si++) {
    const url = sources[si]
    onSourceChange?.(url)
    triedSources.push(url)
    if (si > 0) dlStats.sourceSwitches++
    let sourceThrottles = 0
    for (let round = 1; round <= 2;) {
      if (signal?.aborted) {
        unlinkQuiet(target + '.part', statePathOf(target + '.part'), statePathOf(target + '.part') + '.tmp')
        throw abortError(signal)
      }
      try {
        if (!acquireHostBudget(url, false)) {
          const ok = si > 0 ? await waitHostBudget(url, 1200, signal) : false
          if (!ok) {
            dlStats.rateSkipped++
            lastErr = new Error('源限流额度已用完，已跳过')
            break
          }
        }
        dlStats.attempts++
        const bytes = await downloadFromSource(url, target, opts)
        dlStats.ok++
        markHostSuccess(url)
        if (si > 0) {
          pushSourceEvent({
            level: 'info', kind: 'fallback_ok', stage, file: path.basename(String(target || '')),
            host: hostOf(url), url,
            from: triedSources.slice(0, si).map(hostOf),
            reason: `前 ${si} 个源失败后改用 ${hostOf(url)} 成功`,
          })
        }
        return bytes
      } catch (e) {
        if (signal?.aborted) {
          // 用户主动取消：清理半成品/分段状态，避免取消后残留 .part 或下次误用（取消清理契约）
          unlinkQuiet(target + '.part', statePathOf(target + '.part'), statePathOf(target + '.part') + '.tmp')
          throw abortError(signal)
        }
        dlStats.failed++
        let err = e
        if (!(err instanceof HashMismatchError)) err = classifyNetError(err, { phase: 'download', stage })
        if (err?.dlwKind) recordClassFailure(err, url, stage)
        lastErr = err
        // 429/503 限流：短暂退避后重试同一源，次数用完立刻换源（避免长时间卡在一个镜像上）
        if ((err?.status === 429 || err?.status === 503 || /HTTP (429|503)/.test(String(err?.message))) && sourceThrottles < 1) {
          sourceThrottles++
          dlStats.retries++
          const wait = Math.min(Number(err.retryAfter) || 4000, 8000)
          try { await sleep(wait, signal) } catch (se) {
            if (signal?.aborted) {
              unlinkQuiet(target + '.part', statePathOf(target + '.part'), statePathOf(target + '.part') + '.tmp')
              throw abortError(signal)
            }
          }
          continue
        }
        if (err instanceof HashMismatchError) {
          // 校验失败：清掉半成品，重下一次
          unlinkQuiet(target, target + '.part', statePathOf(target + '.part'))
          if (round === 2) { markHostFailure(url); lastErr = new Error(`校验失败，已重新下载仍未通过（${err.message}）`); break }
          round++
          dlStats.retries++
          continue
        }
        // 首选源偶尔卡住/断连时先给它一次快速重试，不立刻切到更慢的备用源；
        // 连续两次失败才标记健康并换源，避免单个慢请求把正常源换走。
        if (si === 0 && round === 1 && !(err?.status >= 400 && err?.status < 500)) {
          // 这一次失败也计入主机连续失败；重试成功会清零，重试仍失败则两次即把坏主源沉底
          markHostFailure(url)
          round++
          dlStats.retries++
          try { await sleep(150, signal) } catch (se) {
            if (signal?.aborted) {
              unlinkQuiet(target + '.part', statePathOf(target + '.part'), statePathOf(target + '.part') + '.tmp')
              throw abortError(signal)
            }
          }
          continue
        }
        markHostFailure(url)
        break   // 网络错误：换下一个源
      }
    }
    sourceErrors.set(url, lastErr?.message ?? String(lastErr ?? '未知错误'))
    pushSourceEvent({
      level: 'warn', kind: lastErr?.dlwKind || (lastErr?.status ? `http_${lastErr.status}` : 'error'),
      stage, file: path.basename(String(target || '')), host: hostOf(url), url,
      reason: sourceErrors.get(url), sourceIndex: si,
    })
  }
  // 所有源都失败：清理半成品，避免 .part / 分段状态残留被下次误用
  unlinkQuiet(target + '.part', statePathOf(target + '.part'), statePathOf(target + '.part') + '.tmp')
  const errList = triedSources.map((u) => {
    let host = u
    try { host = new URL(u).host } catch {}
    return `${host}：${sourceErrors.get(u) || lastErr?.message || lastErr}`
  }).join('；')
  const finalMsg = `下载失败（已尝试 ${triedSources.length} 个源）— ${errList}`
  pushSourceEvent({
    level: 'error', kind: 'all_failed', stage, file: path.basename(String(target || '')),
    tried: triedSources.map((u) => ({ host: hostOf(u), url: u, reason: sourceErrors.get(u) || lastErr?.message || String(lastErr || '未知错误') })),
    reason: finalMsg,
  })
  throw new Error(finalMsg)
}

/**
 * 带单文件总时长预算的下载包装：到预算强制中止并清理 .part/分段状态，避免上游挂起时一个文件无限拖延。
 * 用户取消仍然优先返回取消错误；预算只作用于单文件，不改变并发/分段/限流逻辑，也不是低速熔断。
 */
export async function downloadFile(input, target, opts = {}) {
  const budgetMs = Math.max(0, Number(opts.totalTimeoutMs) || 0)
  if (!budgetMs) return downloadFileInner(input, target, opts)
  if (opts.signal?.aborted) throw abortError(opts.signal)
  const ac = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    const reason = new Error(`单文件下载超时（已用 ${Math.round(budgetMs / 1000)}s 预算）`)
    reason.name = 'TimeoutError'
    try { ac.abort(reason) } catch {}
  }, budgetMs)
  const combined = opts.signal ? AbortSignal.any([opts.signal, ac.signal]) : ac.signal
  try {
    return await downloadFileInner(input, target, { ...opts, signal: combined })
  } catch (e) {
    if (opts.signal?.aborted) throw abortError(opts.signal)
    if (timedOut) {
      const part = target + '.part'
      unlinkQuiet(part, statePathOf(part), statePathOf(part) + '.tmp')
      const err = new Error(`单文件下载超时（已用 ${Math.round(budgetMs / 1000)}s 预算），已清理半成品`)
      err.dlwKind = 'file_budget_timeout'
      throw err
    }
    throw e
  } finally {
    clearTimeout(timer)
  }
}

/* ============================ JSON 请求 ============================ */

function hostOf(url) {
  try { return new URL(url).host } catch { return String(url) }
}

/** 把底层网络异常翻译成人能看懂的原因（AbortSignal.timeout 的原文只有 "This operation was aborted"） */
function describeNetErr(e, timeout) {
  const kind = e?.dlwKind
  if (kind === 'rate_429') return e?.message || 'HTTP 429 限流'
  if (kind === 'connect_timeout') return e?.message || `连接超时（${Math.max(1, Math.round(timeout / 1000))}s 无响应）`
  if (kind === 'first_byte_timeout') return e?.message || `首字节超时（${Math.max(1, Math.round(timeout / 1000))}s 无响应）`
  if (kind === 'idle_timeout') return e?.message || `空闲超时（${Math.max(1, Math.round(timeout / 1000))}s 无数据）`
  const msg = String(e?.message ?? e)
  if (e?.name === 'TimeoutError' || /operation was aborted|TimeoutError/i.test(msg)) return `请求超时（${Math.round(timeout / 1000)}s 无响应）`
  if (e?.status === 429) return 'HTTP 429 限流'
  if (e?.status) return `HTTP ${e.status}`
  if (/ENOTFOUND|EAI_AGAIN/i.test(msg)) return 'DNS 解析失败'
  if (/ECONNRESET|socket hang up/i.test(msg)) return '连接被重置'
  if (/ECONNREFUSED/i.test(msg)) return '连接被拒绝'
  if (/ETIMEDOUT|CONNECT_TIMEOUT/i.test(msg)) return '连接超时'
  return msg
}

export async function fetchJson(input, opts = {}) {
  const urls = [...new Set((Array.isArray(input) ? input : [input]).filter(Boolean))]
  const {
    timeout = 20000, headers = {}, signal,
    stage = 'metadata', cache = false, cacheKey, cacheTtlMs = META_CACHE_DEFAULT_TTL,
    connectTimeout = 0,
    ...rest
  } = opts
  const stageName = String(stage || 'metadata')
  const cacheOn = !!(cache && urls.length)
  const ckey = cacheKey || urls[0]
  const ttl = Math.max(10, Number(cacheTtlMs) || META_CACHE_DEFAULT_TTL)
  if (signal?.aborted) throw abortError(signal)

  let cached = null
  if (cacheOn) {
    cached = readMetaCache(ckey)
    if (cached && cached.fresh) {
      dlStats.metaCacheHits++
      return cached.data
    }
    // 过期或不存在（损坏时 readMetaCache 已自动删除并记 metaCacheCorrupt）
    dlStats.metaCacheMisses++
  }

  const fetchOne = async (url, outerSignal) => {
    let lastErr
    for (let attempt = 1; attempt <= 2; attempt++) {
      const ctrl = new AbortController()
      let timer = null
      let rejectTimer = null
      const timerPromise = new Promise((_, reject) => { rejectTimer = reject })
      timerPromise.catch(() => {})
      let phase = 'headers'
      const abortWith = (kind, message) => {
        const err = new Error(message)
        err.name = 'TimeoutError'
        err.dlwKind = kind
        err.dlwStage = stageName
        try { rejectTimer(err) } catch {}
        try { ctrl.abort(err) } catch {}
      }
      const arm = (ms, kind, message) => {
        clearTimeout(timer)
        timer = setTimeout(() => abortWith(kind, message), Math.max(1, ms))
      }
      const combined = outerSignal ? AbortSignal.any([outerSignal, ctrl.signal]) : ctrl.signal
      try {
        if (outerSignal?.aborted) throw abortError(outerSignal)
        if (Number(connectTimeout) > 0) arm(Math.min(timeout, Number(connectTimeout)), 'connect_timeout', '连接超时（元数据源无响应）')
        else arm(timeout, 'first_byte_timeout', '首字节超时（元数据源未返回响应头）')
        const reqHeaders = {
          'user-agent': UA,
          accept: 'application/json',
          // 国内部分线路对 gzip 大 JSON 会截断，强制 identity 拿完整正文
          'accept-encoding': 'identity',
          'cache-control': 'no-cache',
          ...headers,
        }
        if (cached?.rec?.etag) reqHeaders['if-none-match'] = cached.rec.etag
        const res = await Promise.race([
          netFetch(url, { ...rest, headers: reqHeaders, signal: combined }),
          timerPromise,
        ])
        clearTimeout(timer)
        if (outerSignal?.aborted) {
          try { await res.body?.cancel() } catch {}
          throw abortError(outerSignal)
        }
        if (res.status === 304 && cached) {
          try { await res.body?.cancel() } catch {}
          return { notModified: true, etag: res.headers.get('etag') || cached.rec.etag || '', url }
        }
        if (!res.ok) {
          let retryAfter = 800
          const ra = res.headers.get('retry-after')
          if (ra != null && String(ra).trim() !== '') {
            const n = Number(ra)
            if (Number.isFinite(n) && n >= 0) retryAfter = n * 1000
          }
          try { await res.body?.cancel() } catch {}
          const err = new Error(res.status === 429 ? 'HTTP 429 限流' : `HTTP ${res.status}`)
          err.status = res.status
          if (res.status === 429) {
            err.dlwKind = 'rate_429'
            err.retryAfter = retryAfter
          }
          throw err
        }
        phase = 'idle'
        arm(timeout, 'idle_timeout', '空闲超时（读取元数据超时）')
        const text = await Promise.race([res.text(), timerPromise])
        clearTimeout(timer)
        if (outerSignal?.aborted) throw abortError(outerSignal)
        if (!text || !text.trim()) throw new Error('响应内容为空')
        let data
        try {
          data = JSON.parse(text)
        } catch {
          throw new Error(`返回内容不是完整 JSON（${text.length} 字节）`)
        }
        return { data, text, etag: res.headers.get('etag') || '', url }
      } catch (e) {
        clearTimeout(timer)
        if (outerSignal?.aborted) throw abortError(outerSignal)
        let err = e
        if (!err?.dlwKind && ctrl.signal?.reason?.dlwKind) err = ctrl.signal.reason
        // 竞速已选出胜者后主动中止的落败源：不计失败、不重试
        if (err?.name === 'AbortError' && !err?.dlwKind) throw err
        err = classifyNetError(err, {
          phase,
          timeout: phase === 'headers' ? (Number(connectTimeout) > 0 && err?.dlwKind === 'connect_timeout' ? Number(connectTimeout) : timeout) : timeout,
          stage: stageName,
          url,
        })
        if (err?.dlwKind) recordClassFailure(err, url, stageName)
        lastErr = err
        // 4xx（除 408/429）重试也不会变，直接换下一个源
        if (err?.status >= 400 && err?.status < 500 && err.status !== 408 && err.status !== 429) {
          pushSourceEvent({ level: 'warn', kind: `http_${err.status}`, stage: stageName, host: hostOf(url), url, reason: describeNetErr(err, timeout) })
          break
        }
        if (attempt === 1) {
          const wait = err?.status === 429
            ? Math.min(Math.max(Number(err.retryAfter) || 800, 100), 1500)
            : 250
          try { await sleep(wait, outerSignal) } catch (se) {
            if (outerSignal?.aborted) throw abortError(outerSignal)
            throw se
          }
        }
      }
    }
    pushSourceEvent({
      level: 'warn', kind: lastErr?.dlwKind || (lastErr?.status ? `http_${lastErr.status}` : 'error'),
      stage: stageName, host: hostOf(url), url, reason: describeNetErr(lastErr, timeout),
    })
    throw lastErr
  }

  const applyCache = (r) => {
    if (!cacheOn) return r.data
    if (r.notModified) {
      if (!cached) return r.data
      dlStats.metaCacheRevalidated++
      writeMetaCache(ckey, r.url || urls[0], cached.rec.bodyText, r.etag || cached.rec.etag, ttl)
      return cached.data
    }
    writeMetaCache(ckey, r.url, r.text, r.etag, ttl)
    return r.data
  }

  if (urls.length === 1) {
    try {
      const r = await fetchOne(urls[0], signal)
      return applyCache(r)
    } catch (e) {
      if (signal?.aborted) throw abortError(signal)
      // 源暂时不可用但本地有未过期的有效缓存（哈希已校验）：有限次重试后降级复用，不让安装直接失败
      if (cacheOn && cached && isTransientMetaErr(e)) {
        dlStats.metaCacheStaleFallback++
        return cached.data
      }
      throw new Error(`${describeNetErr(e, timeout)}（${hostOf(urls[0])}）`)
    }
  }
  // 多源并发竞速：哪个源先返回完整 JSON 就用哪个，避免一个镜像超时拖慢整个安装
  const raceCtrl = new AbortController()
  const raceSignal = signal ? AbortSignal.any([signal, raceCtrl.signal]) : raceCtrl.signal
  let winner
  try {
    winner = await new Promise((resolve, reject) => {
      let pending = urls.length
      let settled = false
      const fails = []
      let allTransient = true
      for (const url of urls) {
        fetchOne(url, raceSignal).then(
          (value) => {
            if (settled) return
            settled = true
            raceCtrl.abort()
            resolve(value)
          },
          (err) => {
            // 外部取消时立刻结束，不再等其它源/不把取消伪装成网络失败
            if (signal?.aborted) {
              if (!settled) { settled = true; raceCtrl.abort(); reject(abortError(signal)) }
              return
            }
            if (settled) return
            if (!isTransientMetaErr(err)) allTransient = false
            fails.push(`${hostOf(url)}：${describeNetErr(err, timeout)}`)
            pending--
            // 全部源都失败时给出每个源的具体原因，避免 UI 只看到一句无上下文的报错
            if (pending === 0) {
              const agg = new Error(fails.join('；'))
              agg.transient = allTransient
              reject(agg)
            }
          },
        )
      }
    })
  } catch (e) {
    if (signal?.aborted) throw abortError(signal)
    if (cacheOn && cached && e?.transient) {
      dlStats.metaCacheStaleFallback++
      return cached.data
    }
    throw e
  }
  return applyCache(winner)
}
/* ============================ 兼容旧接口 ============================ */

/** 旧接口：单连接下载（不探测大小） */
export async function downloadTo(url, target, onProgress, opts = {}) {
  return downloadSingle(url, target, { ...opts, onProgress })
}

/** 旧接口：优先分段并行，失败退回单连接 */
export async function downloadParallel(url, target, onProgress, threads = DEFAULT_THREADS) {
  try {
    return await downloadFromSource(url, target, { onProgress, threads })
  } catch (e) {
    if (e instanceof HashMismatchError) throw e
    return downloadSingle(url, target, { onProgress })
  }
}

/** 旧接口：带重试 + 校验 + 多源 */
export async function downloadWithRetry(url, target, onProgress, opts = {}) {
  return downloadFile(url, target, { ...opts, onProgress })
}