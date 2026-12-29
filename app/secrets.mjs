/**
 * 账号 token 等敏感信息的加密存储。
 * 优先 Electron safeStorage（Windows 走 DPAPI）；不可用时回退 AES-256-GCM 机器派生密钥（不落盘明文密钥）。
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

/** 切换游戏根目录后重新绑定密钥/凭据存储路径（每个根目录独立一份） */
export function refreshSecretsRoot() {
  SECRETS_FILE = path.join(ROOT, 'dlw-secrets.json')
  KEY_FILE = path.join(ROOT, 'dlw-secrets.key')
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

function writeStore(store) {
  fs.mkdirSync(ROOT, { recursive: true })
  const tmp = SECRETS_FILE + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 })
  fs.renameSync(tmp, SECRETS_FILE)
}

function localKey() {
  // 回退密钥只由机器信息派生、每次现算，不再把明文密钥写进 dlw-secrets.key：
  // 旧实现把密钥 base64 明文放在密文 dlw-secrets.json 旁边，拷贝整个数据目录
  // 就能直接解出账号 token。派生材料本身仍可预测，这只是纵深防御；
  // 真正的保护靠 safeStorage/DPAPI（见文件头），回退路径不要当强加密用。
  const material = `${os.hostname()}|${os.userInfo().username}|${ROOT}`
  const derived = crypto.scryptSync(material, 'dlw-launcher-secrets-v1', 32)
  try {
    const existing = Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'base64')
    if (existing.length === 32) {
      if (crypto.timingSafeEqual(existing, derived)) {
        // 旧版本落盘的正是这把派生密钥：删掉明文文件，现有密文解密不受影响
        try { fs.rmSync(KEY_FILE, { force: true }) } catch {}
      } else {
        // 旧密钥与派生值不同（来源未知）：保留并继续用它，避免已存 token 解不开
        return existing
      }
    }
  } catch {}
  return derived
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
  return `aes:${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`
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
  const [, ivB64, tagB64, dataB64] = payload.split(':')
  const decipher = crypto.createDecipheriv('aes-256-gcm', localKey(), Buffer.from(ivB64, 'base64'))
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'))
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8')
}

export function setSecret(key, value) {
  const store = readStore()
  const plain = String(value ?? '')
  const ss = safeStorage()
  if (ss && ss.isEncryptionAvailable()) {
    store[key] = `ss:${ss.encryptString(plain).toString('base64')}`
  } else {
    const dp = dpapiEncrypt(plain)
    store[key] = dp ? `dpapi:${dp}` : encryptLocal(plain)
  }
  writeStore(store)
  return true
}

export function getSecret(key) {
  const raw = readStore()[key]
  if (!raw) return null
  try {
    if (raw.startsWith('ss:')) {
      const ss = safeStorage()
      if (!ss || !ss.isEncryptionAvailable()) return null
      return ss.decryptString(Buffer.from(raw.slice(3), 'base64'))
    }
    if (raw.startsWith('dpapi:')) return dpapiDecrypt(raw.slice(6))
    if (raw.startsWith('aes:')) return decryptLocal(raw)
  } catch {}
  return null
}

export function deleteSecret(key) {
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