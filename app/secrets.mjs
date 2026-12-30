/**
 * 账号 token 等敏感信息的加密存储。
 * 优先 Electron safeStorage（Windows 走 DPAPI）；不可用时回退 AES-256-GCM 机派生密钥（不落盘明文密钥）。
 * 兼容旧版 aes: 密文 + dlw-secrets.key：首次读写时自动迁移到当前加密方式并清理旧密钥文件。
 * 禁止把 token 明文写进 dlw-config.json 或日志。
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { ROOT } from './paths.mjs'

const require = createRequire(import.meta.url)
let SECRETS_FILE = path.join(ROOT, 'dlw-secrets.json')
let KEY_FILE = path.join(ROOT, 'dlw-secrets.key')
let legacyChecked = false

/** 切换游戏根目录后重新绑定密钥/凭据存储路径（每个根目录独立一份） */
export function refreshSecretsRoot() {
  SECRETS_FILE = path.join(ROOT, 'dlw-secrets.json')
  KEY_FILE = path.join(ROOT, 'dlw-secrets.key')
  legacyChecked = false
}

function safeStorage() {
  try {
    const e = require('electron')
    if (e && typeof e === 'object' && e.safeStorage) return e.safeStorage
  } catch {}
  return null
}

function readStore() {
  try {
    const data = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'))
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

function readStoreChecked() {
  try {
    if (!fs.existsSync(SECRETS_FILE)) return { ok: true, store: {} }
    const data = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'))
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, store: {} }
    return { ok: true, store: data }
  } catch {
    return { ok: false, store: {} }
  }
}

function writeStore(store) {
  fs.mkdirSync(ROOT, { recursive: true })
  const tmp = SECRETS_FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 })
  fs.renameSync(tmp, SECRETS_FILE)
}

function secretMaterial() {
  try {
    return `${os.hostname()}|${os.userInfo().username}|${ROOT}`
  } catch {
    return `${os.hostname()}|${process.env.USERNAME || process.env.USER || ''}|${ROOT}`
  }
}

function deriveKey(tag) {
  return crypto.scryptSync(secretMaterial(), tag, 32)
}

// 新回退密钥只由机器信息 + 当前根目录派生，使用独立盐值区分旧版，不落盘。
function localKey() {
  return deriveKey('dlw-launcher-secrets-v2')
}

function legacyDerivedKey() {
  return deriveKey('dlw-launcher-secrets-v1')
}

function readLegacyKeyFile() {
  try {
    const raw = fs.readFileSync(KEY_FILE, 'utf8').trim()
    if (!raw) return null
    const buf = Buffer.from(raw, 'base64')
    return buf.length === 32 ? buf : null
  } catch {
    return null
  }
}

function parseAesPayload(raw) {
  const [scheme, ivB64, tagB64, dataB64] = String(raw || '').split(':')
  if ((scheme !== 'aes' && scheme !== 'aes2') || !ivB64 || !tagB64 || !dataB64) return null
  return { scheme, ivB64, tagB64, dataB64 }
}

function decryptAesPayload(raw, key) {
  const p = parseAesPayload(raw)
  if (!p) throw new Error('invalid aes payload')
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(p.ivB64, 'base64'))
  decipher.setAuthTag(Buffer.from(p.tagB64, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(p.dataB64, 'base64')), decipher.final()]).toString('utf8')
}

function decryptLegacyAes(raw) {
  const tries = []
  const legacyFileKey = readLegacyKeyFile()
  if (legacyFileKey) tries.push(legacyFileKey)
  tries.push(legacyDerivedKey())
  for (const key of tries) {
    try { return decryptAesPayload(raw, key) } catch {}
  }
  throw new Error('legacy aes key unavailable')
}

function writeLegacyKeyFileCleanup() {
  try { fs.rmSync(KEY_FILE, { force: true }) } catch {}
}

/**
 * 旧版回退路径会把明文 AES 密钥写到 dlw-secrets.key。
 * 首次读写当前根目录时：
 * - 若没有任何 aes: 密文依赖它，直接清理残留 key 文件；
 * - 若仍有 aes: 密文，先用旧 key 解密并重新加密为当前首选方式（safeStorage/DPAPI/aes2:），
 *   全部成功后再删除旧 key 文件；解密失败的条目保留原样，避免丢 token。
 */
function migrateLegacySecrets() {
  if (legacyChecked) return
  legacyChecked = true
  const loaded = readStoreChecked()
  if (!loaded.ok) return
  const store = loaded.store
  const aesKeys = Object.keys(store).filter((k) => typeof store[k] === 'string' && store[k].startsWith('aes:'))
  if (!aesKeys.length) {
    if (fs.existsSync(KEY_FILE)) writeLegacyKeyFileCleanup()
    return
  }
  let changed = false
  let failed = 0
  for (const k of aesKeys) {
    try {
      const plain = decryptLegacyAes(store[k])
      store[k] = encryptPreferred(plain)
      changed = true
    } catch {
      failed++
    }
  }
  if (!changed) return
  try {
    writeStore(store)
    if (failed === 0) writeLegacyKeyFileCleanup()
  } catch {}
}

/* ---------- 回退方案 1：Windows DPAPI（系统凭据保护，仅当前用户可解密） ---------- */
const DPAPI_PS = `
Add-Type -AssemblyName System.Security -ErrorAction SilentlyContinue
$in = $env:DLW_DPAPI_IN
$b = [Convert]::FromBase64String($in)
$p = [System.Security.Cryptography.ProtectedData]::Protect($b, $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser)
[Console]::Out.Write([Convert]::ToBase64String($p))
`.trim()

function dpapiRun(inputB64, decrypt = false) {
  if (process.platform !== 'win32') return null
  const ps = decrypt
    ? DPAPI_PS.replace('ProtectedData]::Protect', 'ProtectedData]::Unprotect')
    : DPAPI_PS
  try {
    const r = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      env: { ...process.env, DLW_DPAPI_IN: inputB64 },
      encoding: 'utf8', windowsHide: true, timeout: 15000,
    })
    if (r.status === 0 && r.stdout && r.stdout.trim()) return r.stdout.trim()
  } catch {}
  return null
}

function encryptLocal(plain) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', localKey(), iv)
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `aes2:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`
}

function encryptPreferred(plain) {
  const ss = safeStorage()
  if (ss && ss.isEncryptionAvailable()) {
    return `ss:${ss.encryptString(plain).toString('base64')}`
  }
  const dp = dpapiEncrypt(plain)
  return dp ? `dpapi:${dp}` : encryptLocal(plain)
}

function dpapiEncrypt(plain) {
  return dpapiRun(Buffer.from(plain, 'utf8').toString('base64'), false)
}

function dpapiDecrypt(payload) {
  const out = dpapiRun(payload, true)
  return out ? Buffer.from(out, 'base64').toString('utf8') : null
}

/* 回退方案 2（DPAPI 也不可用时，如非 Windows）：AES-256-GCM + 机器派生密钥（不落盘） */
function decryptLocal(payload) {
  return decryptAesPayload(payload, localKey())
}

export function setSecret(key, value) {
  migrateLegacySecrets()
  const store = readStore()
  const plain = String(value ?? '')
  store[key] = encryptPreferred(plain)
  writeStore(store)
  return true
}

export function getSecret(key) {
  migrateLegacySecrets()
  const raw = readStore()[key]
  if (!raw) return null
  try {
    if (raw.startsWith('ss:')) {
      const ss = safeStorage()
      if (!ss || !ss.isEncryptionAvailable()) return null
      return ss.decryptString(Buffer.from(raw.slice(3), 'base64'))
    }
    if (raw.startsWith('dpapi:')) return dpapiDecrypt(raw.slice(6))
    if (raw.startsWith('aes2:')) return decryptLocal(raw)
    if (raw.startsWith('aes:')) return decryptLegacyAes(raw)
  } catch {}
  return null
}

export function deleteSecret(key) {
  migrateLegacySecrets()
  const store = readStore()
  if (!(key in store)) return false
  delete store[key]
  writeStore(store)
  return true
}

/* 账号 token 的语义封装：一个账号一条记录 */
export function saveAccountToken(accountId, payload) {
  return setSecret(`account:${accountId}`, JSON.stringify(payload ?? {}))
}

export function readAccountToken(accountId) {
  const raw = getSecret(`account:${accountId}`)
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export function clearAccountToken(accountId) {
  return deleteSecret(`account:${accountId}`)
}