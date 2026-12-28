/**
 * DLW Launcher · 正版登录（T03，设备码流程）
 * - 设备码：POST /consumers/oauth2/v2.0/devicecode → 用户在 microsoft.com/link 输码
 * - 轮询：POST /consumers/oauth2/v2.0/token (grant_type=urn:ietf:params:oauth:grant-type:device_code)
 * - 换 Minecraft 令牌：@xmcl/user MicrosoftAuthenticator（XboxLive → XSTS → Minecraft）
 * - 刷新：refresh_token 重新走一遍 Xbox → Minecraft
 * clientId 使用本应用自有的 Azure 应用客户端 ID，不从用户配置文件读取，也不回退公共客户端 ID。
 */
import { MicrosoftAuthenticator } from '@xmcl/user'

/** 本应用自有的 Microsoft OAuth Client ID（Azure 应用注册的公共客户端标识，不是密钥） */
export const MS_CLIENT_ID = 'ac80edd2-b80a-43fe-95e9-c7f3b1c7f6a1'
const MS_CLIENT_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const AUTHORITY = 'https://login.microsoftonline.com/consumers/oauth2/v2.0'
const SCOPE = 'XboxLive.signin offline_access'

export function resolveMsClientId() {
  const id = MS_CLIENT_ID.trim()
  if (!MS_CLIENT_ID_RE.test(id)) {
    throw new Error('当前构建设置的 Microsoft Client ID 格式无效，应为 Azure 应用的 GUID（8-4-4-4-12）。')
  }
  return id
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function postForm(url, params, signal) {
  let res
  const timeout = AbortSignal.timeout(20000)
  let reqSignal = timeout
  if (signal) {
    try { reqSignal = typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal } catch { reqSignal = signal }
  }
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(params),
      signal: reqSignal,
    })
  } catch (e) {
    if (signal?.aborted) return { ok: false, status: 0, json: { error: 'aborted', error_description: '已取消登录' } }
    return { ok: false, status: 0, json: { error: 'network_error', error_description: e?.message ?? String(e) } }
  }
  let json = {}
  try { json = await res.json() } catch {}
  return { ok: res.ok, status: res.status, json }
}

// 查询授权的同时预热后面串行要用到的 Xbox / Minecraft 认证域名（DNS + TCP + TLS），
// 令牌一回来就能直接复用连接，省掉几个来回的建连时间。请求失败或超时都静默忽略。
const AUTH_PREWARM_URLS = [
  'https://user.auth.xboxlive.com/user/authenticate',
  'https://xsts.auth.xboxlive.com/xsts/authorize',
  'https://api.minecraftservices.com/minecraft/profile',
]
let authPrewarmAt = 0
export function prewarmMsAuthHosts() {
  const now = Date.now()
  if (now - authPrewarmAt < 2500) return
  authPrewarmAt = now
  for (const url of AUTH_PREWARM_URLS) {
    fetch(url, { method: 'GET', signal: AbortSignal.timeout(4000) })
      .then((r) => r.arrayBuffer())
      .catch(() => {})
  }
}


/** 申请设备码，返回 { deviceCode, userCode, verificationUri, interval, expiresIn, message } */
export async function requestDeviceCode(clientId, scope = SCOPE) {
  const r = await postForm(`${AUTHORITY}/devicecode`, { client_id: clientId, scope })
  if (!r.ok || !r.json?.device_code) {
    const hint = r.status === 0 ? `网络不通（${r.json?.error_description || '请求失败'}）` : (r.json?.error_description || r.json?.error || `HTTP ${r.status}`)
    throw new Error(`请求正版登录码失败：${hint}`)
  }
  return {
    deviceCode: r.json.device_code,
    userCode: r.json.user_code,
    verificationUri: r.json.verification_uri || 'https://www.microsoft.com/link',
    interval: Math.max(1, Number(r.json.interval) || 5),
    expiresIn: Number(r.json.expires_in) || 900,
    message: r.json.message || '',
  }
}

const deviceTokenInflight = new Map()
const deviceTokenSuccess = new Map()

/** 单次查询设备码是否已授权（供后台轮询和界面「登录完成」按钮共用） */
async function fetchDeviceTokenOnce(clientId, deviceCode, signal) {
  const r = await postForm(`${AUTHORITY}/token`, {
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    client_id: clientId,
    device_code: deviceCode,
  }, signal)
  if (r.ok && r.json?.access_token) return { status: 'success', token: r.json }
  const err = r.json?.error
  if (err === 'aborted' || signal?.aborted) return { status: 'aborted' }
  if (err === 'authorization_pending') return { status: 'pending' }
  if (err === 'slow_down') return { status: 'slow_down' }
  if (err === 'expired_token') return { status: 'expired' }
  if (err === 'authorization_declined' || err === 'access_denied') return { status: 'declined' }
  if (r.status === 0 || r.status >= 500 || r.status === 429) return { status: 'transient' }
  return { status: 'error', message: `正版登录失败：${r.json?.error_description || err || `HTTP ${r.status}`}` }
}

/**
 * 同一 device_code 的 token 兑换必须单飞：微软端设备码只能兑换成功一次。
 * 后台轮询和界面「登录完成」同时触发时，共享同一个在途请求/成功结果，
 * 避免后到的请求拿到 AADSTS70000: device_code has already been redeemed。
 */
export async function requestDeviceToken(clientId, deviceCode, signal, { fresh = false } = {}) {
  const key = `${clientId}:${deviceCode}`
  let wantFresh = !!fresh
  while (true) {
    if (deviceTokenSuccess.has(key)) return { status: 'success', token: deviceTokenSuccess.get(key) }
    const inflight = deviceTokenInflight.get(key)
    if (inflight) {
      const res = await inflight
      if (res.status === 'success' || !wantFresh) return res
      if (res.status === 'aborted' || signal?.aborted) return { status: 'aborted' }
      // 用户主动点「登录完成」或切回启动器时，如果刚好撞上之前发出的旧查询且它返回待授权，
      // 再补发一次新查询；只补一次，后到的并发调用会共享这次结果。
      wantFresh = false
      continue
    }
    const p = (async () => {
      const res = await fetchDeviceTokenOnce(clientId, deviceCode, signal)
      if (res.status === 'success') {
        deviceTokenSuccess.set(key, res.token)
        const timer = setTimeout(() => deviceTokenSuccess.delete(key), 20 * 60 * 1000)
        try { timer.unref?.() } catch {}
      }
      return res
    })()
    deviceTokenInflight.set(key, p)
    try {
      return await p
    } finally {
      if (deviceTokenInflight.get(key) === p) deviceTokenInflight.delete(key)
    }
  }
}

/** 轮询设备码直到用户完成授权，返回 token 响应（access_token / refresh_token / expires_in） */
export async function pollDeviceCode(clientId, deviceCode, { interval = 5, expiresAt = Date.now() + 900000, signal } = {}) {
  let wait = interval
  let first = true
  while (Date.now() < expiresAt) {
    if (signal?.aborted) throw new Error('已取消登录')
    // 首查只等 0.8 秒：用户点完「允许」不用再白等一整个轮询周期；之后按微软给的 interval 走
    await sleep(first ? 800 : wait * 1000)
    first = false
    if (signal?.aborted) throw new Error('已取消登录')
    const res = await requestDeviceToken(clientId, deviceCode, signal)
    if (res.status === 'success') return res.token
    if (res.status === 'aborted') throw new Error('已取消登录')
    if (res.status === 'pending' || res.status === 'transient') continue
    if (res.status === 'slow_down') { wait += 5; continue }
    if (res.status === 'expired') throw new Error('登录码已过期，请重新发起登录')
    if (res.status === 'declined') throw new Error('你拒绝了授权')
    throw new Error(res.message || '正版登录失败')
  }
  throw new Error('登录码已过期，请重新发起登录')
}

/** 用 refresh_token 换新的微软 access_token（invalid_grant 时抛出带 needLogin 标记的错误） */
export async function refreshMsToken(clientId, refreshToken) {
  const r = await postForm(`${AUTHORITY}/token`, {
    grant_type: 'refresh_token',
    client_id: clientId,
    refresh_token: refreshToken,
    scope: SCOPE,
  })
  if (r.ok && r.json?.access_token) return r.json
  const err = new Error(r.json?.error_description || r.json?.error || `HTTP ${r.status}`)
  err.needLogin = r.json?.error === 'invalid_grant' || r.status === 400 || r.status === 401
  throw err
}


/** 读取正版角色的皮肤与披风（需要 Minecraft access token）。401 统一翻成人话 */
export async function fetchMcProfile(mcAccessToken) {
  const r = await fetch('https://api.minecraftservices.com/minecraft/profile', {
    headers: { Authorization: `Bearer ${mcAccessToken}` },
    signal: AbortSignal.timeout(15000),
  })
  if (r.status === 401) throw new Error('正版登录已过期，请重新登录后再试')
  if (!r.ok) throw new Error(`读取正版外观失败（HTTP ${r.status}）`)
  const j = await r.json()
  const skins = Array.isArray(j?.skins) ? j.skins : []
  const capes = Array.isArray(j?.capes) ? j.capes : []
  const skin = skins.find((s) => s.state === 'ACTIVE') ?? skins[0] ?? null
  return { skinUrl: skin?.url ?? '', skinVariant: skin?.variant ?? '', capes, skins }
}

/** 把本地 PNG 真正上传到微软账号（游戏内生效） */
export async function uploadMcSkin(mcAccessToken, buf, variant = 'classic') {
  const form = new FormData()
  form.append('variant', variant === 'slim' ? 'slim' : 'classic')
  form.append('file', new Blob([buf], { type: 'image/png' }), 'skin.png')
  // 和切披风一样，POST/PUT 卡在空闲连接上不会被自动重试，这里自己兜 20 秒
  let timer = null
  let r
  try {
    r = await Promise.race([
      fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
        method: 'POST',
        headers: { Authorization: `Bearer ${mcAccessToken}` },
        body: form,
      }),
      new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('上传皮肤请求超时，请重试')), 20000) }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
  if (r.status === 401) throw new Error('正版登录已过期，请重新登录后再试')
  if (r.status === 400) throw new Error('这个皮肤文件被官方拒绝（尺寸或格式不对，需要 64×64 或 64×32 PNG）')
  if (!r.ok) {
    const txt = await r.text().catch(() => '')
    throw new Error(`上传皮肤失败（HTTP ${r.status}）${txt ? '：' + txt.slice(0, 160) : ''}`)
  }
  return true
}

/** 切换账号当前使用的披风（必须是自己已拥有的披风 id）
 * PUT 不会被底层自动重试：万一复用到被服务端关掉的空闲连接，请求会一直挂着等，所以自己加超时 + 重试一次 */
export async function setActiveCape(mcAccessToken, capeId) {
  const body = JSON.stringify({ capeId: String(capeId ?? '') })
  const headers = { Authorization: `Bearer ${mcAccessToken}`, 'Content-Type': 'application/json' }
  let lastErr = null
  for (const ms of [5000, 12000]) {
    let timer = null
    try {
      const guard = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('切换披风请求超时，请重试')), ms) })
      const r = await Promise.race([
        fetch('https://api.minecraftservices.com/minecraft/profile/capes/active', { method: 'PUT', headers, body }),
        guard,
      ])
      if (r.status === 401) throw new Error('正版登录已过期，请重新登录后再试')
      if (r.status === 400 || r.status === 403) throw new Error('这个账号没有这件披风，或官方接口不接受这次请求')
      if (!r.ok) throw new Error(`切换披风失败（HTTP ${r.status}）`)
      return true
    } catch (e) {
      lastErr = e
      const msg = String(e?.message ?? e)
      // 业务性失败不重试，直接报给界面
      if (/正版登录已过期|没有这件披风|HTTP 4\d\d/.test(msg)) break
      await new Promise((r2) => setTimeout(r2, 300))
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  throw lastErr || new Error('切换披风失败，请重试')
}

/** 脱下当前披风：官方接口是 DELETE /minecraft/profile/capes/active（不是 PUT 空 capeId）
 * 和切换披风一样自己加超时 + 重试一次，避免复用到被服务端关掉的空闲连接时一直挂着 */
export async function clearActiveCape(mcAccessToken) {
  const headers = { Authorization: `Bearer ${mcAccessToken}` }
  let lastErr = null
  for (const ms of [5000, 12000]) {
    let timer = null
    try {
      const guard = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('脱下披风请求超时，请重试')), ms) })
      const r = await Promise.race([
        fetch('https://api.minecraftservices.com/minecraft/profile/capes/active', { method: 'DELETE', headers }),
        guard,
      ])
      if (r.status === 401) throw new Error('正版登录已过期，请重新登录后再试')
      if (r.status === 400 || r.status === 403) throw new Error(`官方接口不接受卸下披风请求（HTTP ${r.status}）`)
      if (!r.ok) throw new Error(`脱下披风失败（HTTP ${r.status}）`)
      return true
    } catch (e) {
      lastErr = e
      const msg = String(e?.message ?? e)
      // 业务性失败不重试，直接报给界面
      if (/正版登录已过期|不接受卸下披风|HTTP 4\d\d/.test(msg)) break
      await new Promise((r2) => setTimeout(r2, 300))
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  throw lastErr || new Error('脱下披风失败，请重试')
}

function explainXboxError(e) {
  const msg = String(e?.message ?? e ?? '')
  if (msg.includes('2148916233')) return '这个微软账号还没开通 Xbox 档案，请先到 xbox.com 登录一次创建档案'
  if (msg.includes('2148916235')) return '这个账号所在的地区不支持 Xbox Live'
  if (msg.includes('2148916238')) return '这是未成年人账号，需要由家长账号加入家庭组后才能登录'
  return msg
}

/**
 * 用微软 access_token 换 Minecraft 正版令牌 + 角色信息
 * 返回 { accessToken, expiresIn, name, uuid }
 */
export async function minecraftLoginFromMs(msAccessToken, { onStep } = {}) {
  const auth = new MicrosoftAuthenticator()
  const step = (name, message) => { try { onStep?.(name, message) } catch {} }
  let xbl, xsts
  step('xbox', '正在验证 Xbox Live 账号…')
  try {
    xbl = await auth.authenticateXboxLive(msAccessToken)
  } catch (e) {
    throw new Error(`Xbox Live 认证失败：${explainXboxError(e)}`)
  }
  step('xsts', '正在通过 Xbox 授权（XSTS）…')
  try {
    xsts = await auth.authorizeXboxLive(xbl.Token, 'rp://api.minecraftservices.com/')
  } catch (e) {
    throw new Error(`XSTS 授权失败：${explainXboxError(e)}`)
  }
  const uhs = xsts?.DisplayClaims?.xui?.[0]?.uhs ?? xbl?.DisplayClaims?.xui?.[0]?.uhs
  if (!uhs) throw new Error('Xbox 认证返回里缺少用户标识（uhs）')
  let mc
  step('minecraft', '正在换取 Minecraft 正版令牌…')
  try {
    mc = await auth.loginMinecraftWithXBox(uhs, xsts.Token)
  } catch (e) {
    const status = e?.status
    const body = e?.body ? String(e.body).trim() : ''
    const detail = body || e?.message || String(e)
    throw new Error(`Minecraft 登录失败${status ? `（HTTP ${status}）` : ''}：${detail}`)
  }
  const mcToken = mc?.access_token
  if (!mcToken) throw new Error('Minecraft 登录返回里没有 access_token')

  step('profile', '正在读取 Minecraft 角色信息…')
  const headers = { Authorization: `Bearer ${mcToken}` }
  // 权益校验和角色信息互不依赖，两条一起发，省掉一个网络来回
  let entErr = null
  const entJob = (async () => {
    try {
      const ent = await fetch('https://api.minecraftservices.com/entitlements/mcstore', { headers, signal: AbortSignal.timeout(15000) })
      if (!ent.ok) return
      const ej = await ent.json()
      if (Array.isArray(ej?.items) && ej.items.length === 0) throw new Error('这个微软账号没有购买 Minecraft Java 版')
    } catch (e) {
      if (String(e?.message ?? '').includes('没有购买')) throw e
      // 网络抖动不拦，交给 profile 判断
    }
  })().catch((e) => { entErr = e })
  const pr = await fetch('https://api.minecraftservices.com/minecraft/profile', { headers, signal: AbortSignal.timeout(15000) })
  if (pr.status === 404) throw new Error('这个微软账号还没有创建 Minecraft 角色（或没买 Java 版）')
  if (!pr.ok) throw new Error(`获取 Minecraft 角色失败（HTTP ${pr.status}）`)
  const profile = await pr.json()
  if (!profile?.id || !profile?.name) throw new Error('Minecraft 角色信息不完整')
  await entJob
  if (entErr) throw entErr
  const skin = (Array.isArray(profile.skins) ? profile.skins : []).find((s) => s.state === 'ACTIVE') ?? (Array.isArray(profile.skins) ? profile.skins[0] : null)
  const capes = Array.isArray(profile.capes) ? profile.capes : []
  return {
    accessToken: mcToken,
    expiresIn: Number(mc.expires_in) || 86400,
    name: profile.name,
    uuid: profile.id,
    skinUrl: skin?.url ?? '',
    skinVariant: skin?.variant ?? '',
    capes,
  }
}