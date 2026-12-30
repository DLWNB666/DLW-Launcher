/**
 * 第三方外置登录（Yggdrasil / authlib-injector）网络与协议层。
 *
 * 安全约束：
 * - 远程地址只允许 HTTPS；仅本机回环地址允许 HTTP（隔离测试用）。
 * - 不跟随登录/刷新 POST 的重定向，避免把账号密码或令牌发给另一台主机。
 * - 元数据响应限制大小并校验 JSON 结构；皮肤地址必须落在元数据声明的 skinDomains 内。
 * - 本模块不读写磁盘，不保存密码；令牌由 kernel 的 secrets.mjs 加密落地。
 */
import crypto from 'node:crypto'
import { netFetch } from './downloader.mjs'

export const AUTHLIB_INJECTOR = Object.freeze({
  version: '1.2.8',
  build: 56,
  jarName: 'authlib-injector-1.2.8.jar',
  size: 349681,
  sha256: '9c7f4343e6c82034958ffb48c14a2cb0c85928be7283103ce17da00c6d5a7b10',
  downloadUrls: Object.freeze([
    'https://authlib-injector.yushi.moe/artifact/56/authlib-injector-1.2.8.jar',
    'https://bmclapi2.bangbang93.com/mirrors/authlib-injector/artifact/56/authlib-injector-1.2.8.jar',
  ]),
  license: 'AGPL-3.0-or-later (with authlib-injector exception)',
  source: 'https://github.com/yushijinhun/authlib-injector',
})

export class YggdrasilError extends Error {
  constructor(message, code = 'YGG_ERROR', extra = {}) {
    super(message)
    this.name = 'YggdrasilError'
    this.code = code
    for (const [k, v] of Object.entries(extra)) {
      if (v !== undefined) this[k] = v
    }
  }
}

const MAX_JSON_BYTES = 1024 * 1024
const MAX_ERROR_BYTES = 64 * 1024
const REQUEST_TIMEOUT_MS = 15000
const MAX_ALI_HOPS = 3
const UA = 'DLW-Launcher'

function isLoopbackHost(hostname) {
  const h = String(hostname || '').toLowerCase()
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1'
}

function parseSafeUrl(raw, { allowLoopbackHttp = true } = {}) {
  let u
  try {
    u = new URL(String(raw ?? '').trim())
  } catch {
    throw new YggdrasilError('认证服务器地址格式无效', 'INVALID_URL')
  }
  const https = u.protocol === 'https:'
  const loopbackHttp = allowLoopbackHttp && u.protocol === 'http:' && isLoopbackHost(u.hostname)
  if (!https && !loopbackHttp) {
    throw new YggdrasilError('认证服务器地址必须使用 HTTPS（仅本机测试地址允许 HTTP）', 'UNSAFE_URL')
  }
  if (u.username || u.password) {
    throw new YggdrasilError('认证服务器地址里不能包含账号或密码', 'INVALID_URL')
  }
  return u
}

/** 规范化用户填写的服务器地址：无协议时补 https://，去掉末尾斜杠，拒绝查询串/片段/凭据。 */
export function normalizeServerInput(raw) {
  const s = String(raw ?? '').trim()
  if (!s) throw new YggdrasilError('请填写认证服务器地址', 'INVALID_URL')
  if (s.length > 2048) throw new YggdrasilError('认证服务器地址过长', 'INVALID_URL')
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`
  const u = parseSafeUrl(withScheme)
  if (u.search || u.hash) throw new YggdrasilError('认证服务器地址不能带查询参数或 # 片段', 'INVALID_URL')
  const pathname = u.pathname.replace(/\/+$/, '')
  return `${u.protocol}//${u.host}${pathname}`
}

function normalizeDomain(raw) {
  const d = String(raw ?? '').trim().toLowerCase().replace(/^\*?\./, '')
  if (!d || d.length > 253) return ''
  if (!/^[a-z0-9.-]+$/.test(d) || d.startsWith('.') || d.endsWith('.') || d.includes('..')) return ''
  return d
}

/** 只允许 HTTPS（本机回环可 HTTP）且主机属于元数据声明的 skinDomains。 */
export function isAllowedSkinUrl(raw, skinDomains) {
  let u
  try {
    u = parseSafeUrl(raw)
  } catch {
    return false
  }
  const domains = (Array.isArray(skinDomains) ? skinDomains : []).map(normalizeDomain).filter(Boolean)
  const host = u.hostname.toLowerCase()
  return domains.some((d) => host === d || host.endsWith(`.${d}`))
}

function describeNetworkError(e) {
  if (e instanceof YggdrasilError) return e
  const msg = String(e?.message ?? e ?? '')
  if (e?.dlwKind === 'rate_429' || e?.status === 429) return new YggdrasilError('认证服务器请求过于频繁，请稍后再试', 'RATE_LIMITED')
  if (e?.name === 'TimeoutError' || /operation was aborted|TimeoutError|超时/i.test(msg)) {
    return new YggdrasilError('认证服务器响应超时，请检查网络或服务器地址', 'TIMEOUT')
  }
  if (/ENOTFOUND|EAI_AGAIN/i.test(msg)) return new YggdrasilError('无法解析认证服务器域名，请检查地址是否正确', 'NETWORK')
  if (/ECONNREFUSED/i.test(msg)) return new YggdrasilError('认证服务器拒绝连接', 'NETWORK')
  if (/ECONNRESET|socket hang up/i.test(msg)) return new YggdrasilError('与认证服务器的连接被重置，请重试', 'NETWORK')
  if (/certificate|CERT_|SSL|TLS/i.test(msg)) return new YggdrasilError('认证服务器 HTTPS 证书校验失败', 'TLS_ERROR')
  return new YggdrasilError('无法连接认证服务器，请检查网络或服务器地址', 'NETWORK')
}

async function readBodyLimited(res, maxBytes) {
  const len = Number(res.headers.get('content-length') || 0)
  if (Number.isFinite(len) && len > maxBytes) {
    try { await res.body?.cancel() } catch {}
    throw new YggdrasilError('认证服务器响应数据过大', 'RESPONSE_TOO_LARGE')
  }
  if (!res.body) return Buffer.alloc(0)
  const reader = res.body.getReader()
  const chunks = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (!value) continue
      total += value.byteLength
      if (total > maxBytes) {
        try { await reader.cancel() } catch {}
        throw new YggdrasilError('认证服务器响应数据过大', 'RESPONSE_TOO_LARGE')
      }
      chunks.push(Buffer.from(value))
    }
  } finally {
    try { reader.releaseLock() } catch {}
  }
  return Buffer.concat(chunks, total)
}

/**
 * GET 元数据时最多跟随 3 次安全重定向；POST 登录时 redirects=0。
 * 返回最终 URL 与响应原始字节（供 prefetched Base64 使用，避免二次序列化改变内容）。
 */
async function requestRaw(url, {
  method = 'GET',
  headers = {},
  body,
  signal,
  maxBytes = MAX_JSON_BYTES,
  redirects = 0,
  timeout = REQUEST_TIMEOUT_MS,
} = {}) {
  let current = parseSafeUrl(url)
  const seen = new Set()
  for (let hop = 0; hop <= redirects; hop++) {
    if (signal?.aborted) throw new YggdrasilError('已取消登录', 'CANCELLED')
    const ctrl = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      try { ctrl.abort() } catch {}
    }, Math.max(1000, Number(timeout) || REQUEST_TIMEOUT_MS))
    const combined = signal ? AbortSignal.any([signal, ctrl.signal]) : ctrl.signal
    let res
    try {
      res = await netFetch(current.href, {
        method,
        headers: {
          'user-agent': UA,
          accept: 'application/json',
          ...headers,
        },
        body,
        redirect: 'manual',
        signal: combined,
      })
    } catch (e) {
      clearTimeout(timer)
      if (signal?.aborted) throw new YggdrasilError('已取消登录', 'CANCELLED')
      if (timedOut) throw new YggdrasilError('认证服务器响应超时，请检查网络或服务器地址', 'TIMEOUT')
      throw describeNetworkError(e)
    }
    try {
      if (res.status >= 300 && res.status < 400) {
        let location = res.headers.get('location') || ''
        try { await res.body?.cancel() } catch {}
        if (method !== 'GET' && !location) {
          throw new YggdrasilError('认证服务器返回了异常重定向，已停止请求', 'UNSAFE_REDIRECT')
        }
        if (hop >= redirects) {
          throw new YggdrasilError(method === 'GET' ? '认证服务器重定向次数过多' : '认证服务器返回了重定向，已拒绝发送登录凭据', method === 'GET' ? 'TOO_MANY_REDIRECTS' : 'UNSAFE_REDIRECT')
        }
        if (!location) throw new YggdrasilError('认证服务器返回了无目标的重定向', 'UNSAFE_REDIRECT')
        let next
        try { next = new URL(location, current.href) } catch { throw new YggdrasilError('认证服务器重定向地址无效', 'UNSAFE_REDIRECT') }
        const safeNext = parseSafeUrl(next.href)
        if (seen.has(safeNext.href)) throw new YggdrasilError('认证服务器重定向出现循环', 'TOO_MANY_REDIRECTS')
        seen.add(current.href)
        current = safeNext
        continue
      }
      const buf = await readBodyLimited(res, res.ok ? maxBytes : Math.min(maxBytes, MAX_ERROR_BYTES))
      return { status: res.status, ok: res.ok, headers: res.headers, buf, finalUrl: current.href }
    } catch (e) {
      if (e instanceof YggdrasilError) throw e
      if (signal?.aborted) throw new YggdrasilError('已取消登录', 'CANCELLED')
      if (timedOut) throw new YggdrasilError('认证服务器响应超时，请检查网络或服务器地址', 'TIMEOUT')
      throw describeNetworkError(e)
    } finally {
      clearTimeout(timer)
    }
  }
  throw new YggdrasilError('认证服务器重定向次数过多', 'TOO_MANY_REDIRECTS')
}

function parseJsonBuffer(buf, code = 'INVALID_RESPONSE') {
  try {
    const text = buf.toString('utf8').replace(/^\uFEFF/, '').trim()
    if (!text) return null
    return JSON.parse(text)
  } catch {
    throw new YggdrasilError('认证服务器返回的不是有效 JSON', code)
  }
}

function httpErrorFor(status, data, mode) {
  const serverMsg = String(data?.errorMessage || data?.error || '').replace(/\s+/g, ' ').trim().slice(0, 180)
  if (mode === 'login' && (status === 401 || status === 403)) {
    return new YggdrasilError('邮箱/用户名或密码错误，或账号被限制登录', 'INVALID_CREDENTIALS', { status })
  }
  if (mode === 'refresh' && (status === 401 || status === 403)) {
    return new YggdrasilError('外置登录已失效，请重新登录', 'TOKEN_INVALID', { status, needLogin: true })
  }
  if (status === 429) return new YggdrasilError('认证服务器请求过于频繁，请稍后再试', 'RATE_LIMITED', { status })
  if (status === 404) return new YggdrasilError('认证服务器不支持该接口，请检查 API 根地址', 'HTTP_ERROR', { status })
  if (status >= 500) return new YggdrasilError(`认证服务器暂时不可用（HTTP ${status}）`, 'HTTP_ERROR', { status })
  if (status === 400) {
    return new YggdrasilError(`认证服务器拒绝了请求${serverMsg ? `：${serverMsg}` : ''}`, 'HTTP_ERROR', { status })
  }
  return new YggdrasilError(`认证服务器返回错误（HTTP ${status}）`, 'HTTP_ERROR', { status })
}

function normalizeProfile(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id ?? '').trim()
  const name = String(raw.name ?? '').trim()
  if (!id || !name) return null
  if (id.length > 64 || name.length > 64) return null
  const properties = Array.isArray(raw.properties)
    ? raw.properties
      .filter((p) => p && typeof p === 'object' && typeof p.name === 'string' && typeof p.value === 'string')
      .map((p) => ({ name: p.name, value: p.value }))
    : []
  return { id, name, properties }
}

function normalizeAuthResponse(data, sentClientToken, fallbackProfile = null) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new YggdrasilError('认证服务器返回的数据格式不正确', 'INVALID_RESPONSE')
  }
  const accessToken = String(data.accessToken ?? '')
  if (!accessToken) throw new YggdrasilError('认证服务器没有返回访问令牌', 'INVALID_RESPONSE')
  const clientToken = String(data.clientToken || sentClientToken || '')
  const profiles = (Array.isArray(data.availableProfiles) ? data.availableProfiles : [])
    .map(normalizeProfile)
    .filter(Boolean)
  const selectedRaw = normalizeProfile(data.selectedProfile)
  const selectedProfile = selectedRaw || fallbackProfile || null
  if (selectedProfile && !profiles.some((p) => String(p.id).toLowerCase() === String(selectedProfile.id).toLowerCase())) {
    profiles.push(selectedProfile)
  }
  return {
    accessToken,
    clientToken,
    availableProfiles: profiles,
    selectedProfile,
  }
}

/** 发现并解析 authlib-injector 服务器元数据，返回 API 根、服务器名与预取 Base64。 */
export async function resolveServer(input, { signal } = {}) {
  let current = normalizeServerInput(input)
  const seen = new Set()
  for (let hop = 0; hop <= MAX_ALI_HOPS; hop++) {
    const res = await requestRaw(current, { method: 'GET', signal, redirects: 3 })
    if (!res.ok) {
      const data = (() => { try { return parseJsonBuffer(res.buf) } catch { return null } })()
      throw httpErrorFor(res.status, data, 'metadata')
    }
    const ali = res.headers.get('x-authlib-injector-api-location')
    if (ali) {
      let nextRaw
      try { nextRaw = new URL(ali.trim(), res.finalUrl).href } catch {
        throw new YggdrasilError('认证服务器返回的 API 地址无效', 'INVALID_RESPONSE')
      }
      const next = normalizeServerInput(nextRaw)
      if (next !== normalizeServerInput(res.finalUrl)) {
        if (seen.has(next)) throw new YggdrasilError('认证服务器 API 地址出现循环', 'INVALID_RESPONSE')
        seen.add(current)
        seen.add(normalizeServerInput(res.finalUrl))
        current = next
        continue
      }
    }
    let meta
    try { meta = parseJsonBuffer(res.buf) } catch {
      throw new YggdrasilError('该地址不是有效的 Yggdrasil 认证服务器（未返回元数据 JSON）', 'INVALID_METADATA')
    }
    if (!meta || typeof meta !== 'object' || Array.isArray(meta) || !meta.meta || typeof meta.meta !== 'object') {
      throw new YggdrasilError('该地址不是有效的 Yggdrasil 认证服务器（缺少 meta 元数据）', 'INVALID_METADATA')
    }
    const finalRoot = normalizeServerInput(res.finalUrl)
    const host = (() => { try { return new URL(finalRoot).hostname } catch { return finalRoot } })()
    const serverName = String(meta.meta.serverName || host).trim().slice(0, 80) || host
    const skinDomains = [...new Set((Array.isArray(meta.skinDomains) ? meta.skinDomains : []).map(normalizeDomain).filter(Boolean))]
    return {
      apiRoot: finalRoot,
      serverName,
      prefetched: res.buf.toString('base64'),
      skinDomains,
      metadata: meta,
    }
  }
  throw new YggdrasilError('认证服务器 API 地址发现次数过多', 'INVALID_METADATA')
}

function endpoint(apiRoot, p) {
  return `${String(apiRoot || '').replace(/\/+$/, '')}${p}`
}

async function postJson(url, payload, { mode, signal, timeout = REQUEST_TIMEOUT_MS } = {}) {
  const res = await requestRaw(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
    redirects: 0,
    timeout,
  })
  if (res.status >= 300 && res.status < 400) {
    throw new YggdrasilError('认证服务器返回了重定向，已拒绝发送登录凭据', 'UNSAFE_REDIRECT')
  }
  let data = null
  try { data = parseJsonBuffer(res.buf) } catch {
    if (!res.ok) throw httpErrorFor(res.status, null, mode)
    throw new YggdrasilError('认证服务器返回的不是有效 JSON', 'INVALID_RESPONSE')
  }
  if (!res.ok) throw httpErrorFor(res.status, data, mode)
  return data
}

/** 使用邮箱或用户名 + 密码登录，返回令牌与可用角色列表。密码只用于本次请求。 */
export async function authenticateYggdrasil({ apiRoot, username, password, clientToken = '', signal } = {}) {
  const root = normalizeServerInput(apiRoot)
  const user = String(username ?? '').trim()
  const pass = String(password ?? '')
  if (!user) throw new YggdrasilError('请填写邮箱或用户名', 'INVALID_ARGUMENT')
  if (!pass) throw new YggdrasilError('请填写密码', 'INVALID_ARGUMENT')
  if (user.length > 256 || pass.length > 1024) throw new YggdrasilError('账号或密码过长', 'INVALID_ARGUMENT')
  const ct = String(clientToken || '').trim() || crypto.randomUUID()
  const data = await postJson(endpoint(root, '/authserver/authenticate'), {
    agent: { name: 'Minecraft', version: 1 },
    username: user,
    password: pass,
    clientToken: ct,
    requestUser: false,
  }, { mode: 'login', signal })
  return normalizeAuthResponse(data, ct)
}

/** 刷新/续期外置登录令牌；传入 selectedProfile 时同时把登录绑定到该角色。 */
export async function refreshYggdrasil({ apiRoot, accessToken, clientToken, selectedProfile = null, signal } = {}) {
  const root = normalizeServerInput(apiRoot)
  const at = String(accessToken ?? '').trim()
  const ct = String(clientToken ?? '').trim()
  if (!at || !ct) throw new YggdrasilError('外置登录缺少令牌，请重新登录', 'TOKEN_INVALID', { needLogin: true })
  const payload = { accessToken: at, clientToken: ct, requestUser: false }
  let fallback = null
  if (selectedProfile && typeof selectedProfile === 'object') {
    const id = String(selectedProfile.id ?? '').trim()
    const name = String(selectedProfile.name ?? '').trim()
    if (id) {
      payload.selectedProfile = name ? { id, name } : { id }
      fallback = normalizeProfile({ id, name: name || id })
    }
  }
  const data = await postJson(endpoint(root, '/authserver/refresh'), payload, { mode: 'refresh', signal })
  return normalizeAuthResponse(data, ct, fallback)
}

/**
 * 从认证服务器的会话服务器读取角色完整信息（含 textures 皮肤属性）。
 * 登录接口返回的 selectedProfile 通常只有 id/name，需要这一步才能拿到皮肤地址。
 */
export async function fetchYggdrasilProfile({ apiRoot, profileId, timeout = REQUEST_TIMEOUT_MS } = {}) {
  const root = normalizeServerInput(apiRoot)
  const id = String(profileId ?? '').trim().replace(/-/g, '')
  if (!/^[0-9a-fA-F]{32}$/.test(id)) throw new YggdrasilError('角色 UUID 格式无效', 'INVALID_ARGUMENT')
  const res = await requestRaw(endpoint(root, `/sessionserver/session/minecraft/profile/${id}`), {
    method: 'GET',
    redirects: 2,
    timeout,
  })
  if (res.status === 204) return null
  let data
  try { data = parseJsonBuffer(res.buf) } catch {
    if (!res.ok) throw httpErrorFor(res.status, null, 'profile')
    throw new YggdrasilError('认证服务器返回的不是有效 JSON', 'INVALID_RESPONSE')
  }
  if (!res.ok) throw httpErrorFor(res.status, data, 'profile')
  const profile = normalizeProfile(data)
  if (!profile) throw new YggdrasilError('认证服务器返回的角色信息格式不正确', 'INVALID_RESPONSE')
  return profile
}

/** 从角色 properties 里的 textures 字段解析皮肤 URL 与模型，不校验域名（调用方须用 skinDomains 校验）。 */
export function decodeProfileTextures(profile) {
  const props = Array.isArray(profile?.properties) ? profile.properties : []
  const prop = props.find((p) => p && p.name === 'textures' && typeof p.value === 'string')
  if (!prop) return { skinUrl: '', capeUrl: '', model: '' }
  try {
    const json = JSON.parse(Buffer.from(prop.value.replace(/\s+/g, ''), 'base64').toString('utf8'))
    const skin = json?.textures?.SKIN
    const cape = json?.textures?.CAPE
    return {
      skinUrl: typeof skin?.url === 'string' ? skin.url : '',
      capeUrl: typeof cape?.url === 'string' ? cape.url : '',
      model: String(skin?.metadata?.model || ''),
    }
  } catch {
    return { skinUrl: '', capeUrl: '', model: '' }
  }
}

export { parseSafeUrl }