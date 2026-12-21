import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

/**
 * 游戏数据根目录（独立实例目录）。
 * 开发模式（electron .）：工程根 .minecraft；
 * 打包后的免安装版：exe 同级的 .minecraft，整个文件夹拷走存档和 Mod 都还在；
 * 安装版（安装器在 resources 下写入 install-mode.flag）：%APPDATA%\DLW，
 * 卸载程序文件时不删除数据，重装或更新也不会覆盖存档与配置。
 */
function detectPackaged() {
  try {
    const e = require('electron')
    if (e && typeof e === 'object' && e.app && e.app.isPackaged === true) return true
  } catch {}
  // 兜底：Electron 打包版的 resources 目录不在 node_modules 下
  const resPath = String(process.resourcesPath || '')
  return Boolean(process.versions?.electron && resPath && !/[\\/]node_modules[\\/]/i.test(resPath))
}
const PACKAGED = detectPackaged()
const PACKAGED_EXE_DIR = PACKAGED ? path.dirname(process.execPath) : ''
const RESOURCES_PATH = String(process.resourcesPath || '')
const PROJECT_ROOT = path.resolve(__dirname, '..')
const INSTALLED_MODE = Boolean(PACKAGED && RESOURCES_PATH && fs.existsSync(path.join(RESOURCES_PATH, 'install-mode.flag')))
export const INSTALLED = INSTALLED_MODE
/** 启动时探测到的默认游戏根目录（多根目录切换时作为内置的「默认目录」） */
export const DEFAULT_ROOT = !PACKAGED
  ? path.join(PROJECT_ROOT, '.minecraft')
  : INSTALLED_MODE
    ? path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'DLW')
    : path.join(PACKAGED_EXE_DIR, '.minecraft')
/** 当前游戏根目录：可在运行中通过 setRootPath 切换（ESM live binding，其它模块读到新值） */
export let ROOT = DEFAULT_ROOT
export function setRootPath(next) {
  if (typeof next !== 'string' || !next.trim()) throw new Error('根目录路径不能为空')
  ROOT = path.resolve(next)
  return ROOT
}

/**
 * Java 运行库目录（默认不随包预置；仅在显式设置 DLW_BUNDLE_JAVA=1 打包时才存在 resources/java）。
 * 开发模式仍扫描工程根 vendor/java，保留本地开发/离线兜底能力，不影响开发启动与 Java 自动选择。
 */
export const BUNDLED_JAVA_DIR = PACKAGED
  ? path.join(RESOURCES_PATH, 'java')
  : path.join(PROJECT_ROOT, 'vendor', 'java')

/** 实例目录 Schema 版本；加字段先升版本 */
export const SCHEMA_VERSION = 1

/** 隔离实例下的标准子目录 */
export const INSTANCE_DIRS = ['mods', 'resourcepacks', 'shaderpacks', 'saves', 'config', 'logs']

/** 隔离实例下的标准文件 */
export const INSTANCE_FILES = ['options.txt', 'servers.dat', 'dlw-installed.json']

export function versionsDir(root = ROOT) {
  return path.join(root, 'versions')
}

export function versionDir(versionId, root = ROOT) {
  return path.join(versionsDir(root), versionId)
}

/** 每个版本的独立实例目录：versions/<v>/dlw-instance */
export function instanceRoot(versionId, root = ROOT) {
  return path.join(versionDir(versionId, root), 'dlw-instance')
}

function mapPaths(base, list) {
  const out = {}
  for (const name of list) out[name] = path.join(base, name)
  return out
}

export function instanceDirs(versionId, root = ROOT) {
  return mapPaths(instanceRoot(versionId, root), INSTANCE_DIRS)
}

export function instanceFiles(versionId, root = ROOT) {
  return mapPaths(instanceRoot(versionId, root), INSTANCE_FILES)
}

export function ensureInstanceDirs(versionId, root = ROOT) {
  const base = instanceRoot(versionId, root)
  for (const dir of [base, ...Object.values(instanceDirs(versionId, root))]) {
    fs.mkdirSync(dir, { recursive: true })
  }
  return base
}

/** 默认开启版本隔离；配置显式 isolation === false 才关闭 */
export function isolationEnabled(cfg) {
  return !cfg || cfg.isolation !== false
}

/**
 * 根据配置解析「当前版本的资源根目录」。
 * 隔离开：versions/<v>/dlw-instance；隔离关：共享根目录。
 */
export function resolveGameRoot(versionId, cfg, root = ROOT) {
  if (versionId && isolationEnabled(cfg)) return instanceRoot(versionId, root)
  return root
}