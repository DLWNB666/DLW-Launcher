/* DLW Launcher · Minecraft 版前端（纯原生，无框架） */
import { esc, fmtMB, fmtSize, fmtDate, fmtDateTime, loaderName, fmtNum, RECOMMENDED } from './format.js'
import { FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml } from './issue-view.js'
import { MC_LANGUAGES, langLabel, setUiLang, translateDom, isTranslated, TRANSLATED_LANGS } from './i18n/index.js'
import { createHomePage } from './pages/home.js'
import { createDownloadPage } from './pages/download.js'
import { createMultiplayerPage } from './pages/multiplayer.js'
import { createModsPage } from './pages/mods.js'
import { createSavesPage } from './pages/saves.js'
import { createSettingsPage } from './pages/settings.js'
import { createFilesPage } from './pages/files.js'
import { createLogsPage } from './pages/logs.js'
import { createPersonalizePage } from './pages/personalize.js'
import { createGuidePage } from './pages/guide.js'
import { createScreenshotsPage } from './pages/screenshots.js'
import { Skin3D } from './skin3d.js'

const api = window.dlw
const K = api.kernel

const S = {
  page: 'home',
  st: null,
  tab: 'remote',          // 下载页：remote | installed（默认先看在线下载）
  viewVersion: '',        // 版本管理里正在查看的版本（与当前启动版本分开）
  filter: 'release',
  verHelpOpen: false,     // 下载页「版本怎么选」默认收起，避免页面杂乱
  recOpen: false,         // 模组页推荐方案默认只显示「一键全部」，自选按钮折叠
  search: '',
  busy: null,            // install | launch
  progress: null,
  installStartedAt: 0,   // 当前安装/修复任务开始时间，用于 HUD 已用时间
  instVersion: '',
  logs: [],
  remote: null,
  javaStatus: null,      // 设置页：所需 Java 就绪状态
  remoteLoading: false,
  remoteError: '',
  loader: 'vanilla',     // 在线下载时附带的加载器
  pendingLoader: null,   // { mc, loader, list, ver }
  confirmInstall: null,  // 待确认的原版安装版本 id
  installCancelSent: false, // 已发出取消，等内核收尾
  lastInstall: null,     // 上一次安装，用于失败后重试
  skinOpen: false,       // 首页「更换皮肤」弹窗
  presetOpen: false,     // 首页「预设皮肤」弹窗
  presetCompat: null,    // 场景预设当前版本兼容项缓存 { key, incompatible: string[] }
  presetCompatLoading: '', // 正在检查场景兼容性的 key
  presetSel: '',         // 预设皮肤弹窗当前选中的预设 id
  presetView: null,      // 预设皮肤 3D 预览记住的视角
  javaListOpen: false,   // 设置页「本机 Java」列表默认折叠
  javaDeckOpen: false,   // 设置页 Java 运行时叠卡默认收起，点卡片展开
  setAdvancedOpen: false, // 设置页「高级设置」折叠区
  now: Date.now(),
  updates: null,         // { list, at, vid }
  updatesLoading: false,
  updatesErr: '',
  updating: false,
  updMsg: '',
  modScan: null,         // { vid, items, duplicates, loading, err, at }
  pings: null,           // { key, at, loading, map: { [serverId]: pingResult }, err }
  snapDlg: null,         // 快照弹窗内的二次确认 { type, id }
  recConfig: null,       // 本地 recommended.json
  recCompat: {},         // 推荐模组兼容性缓存：`${mc}|${loader}` -> { at, map, error? }
  recCompatLoading: {},  // 正在预检的 key -> Promise
  recBusy: null,         // { label, msg } 模组页一键安装推荐进行中
  recProfile: null,      // 硬件选档推荐（T06 recommendProfile）
  presetsCache: null,    // 场景预设配置（T06 presets.json / 远程覆盖）
  pendingPreset: null,   // 待确认的场景预设安装任务
  appUpdateInfo: null,   // 设置页：自动更新状态（版本号/地址/上次结果）
  appUpdateCheck: null,  // 最近一次检查更新结果
  appUpdateBusy: '',     // check | download | apply
  appUpdateError: '',
  appUpdateMsg: '',
  sysStats: null,        // 首页「资源监控」最近一次采样
  verExpanded: false,    // 首页已安装版本：旧版本是否展开（默认折叠）
  tagFilter: {},         // 标签筛选：{ versions: 'tag', mod: 'tag', pack: '', shader: '' }
  tasks: [],             // 下载任务中心：当前排队/运行/历史任务
  gallery: null,         // 截图画廊：{ vid, items, loading, loaded, err, sel:Set }
  saveBackupFilter: 'all', // 存档备份时间线筛选：all | auto | manual
  _lastRenderKey: '',    // 上一次实际写入 DOM 的页面快照（相同则跳过整页重绘）
}

const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
// 去掉 Electron IPC 报错前缀（Error invoking remote method 'x': Error: ），给用户看具体原因
const errText = (e) => String(e?.message ?? e).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '')

/* ---------------- Toast / Modal ---------------- */
let modalEscHandler = null
function clearModalEsc() {
  if (modalEscHandler) {
    document.removeEventListener('keydown', modalEscHandler)
    modalEscHandler = null
  }
}
function bindModalEsc(close) {
  clearModalEsc()
  modalEscHandler = (e) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    clearModalEsc()
    close()
  }
  document.addEventListener('keydown', modalEscHandler)
}

function toast(msg, kind = '', opts = {}) {
  const el = document.createElement('div')
  el.className = 'toast ' + kind
  const text = document.createElement('span')
  text.className = 'toast-msg'
  text.textContent = msg
  el.appendChild(text)
  const close = () => {
    if (el._timer) clearTimeout(el._timer)
    el.remove()
  }
  if (opts.action && typeof opts.onAction === 'function') {
    const btn = document.createElement('button')
    btn.className = 'toast-action'
    btn.type = 'button'
    btn.textContent = opts.action
    btn.onclick = async () => {
      close()
      try { await opts.onAction() } catch (e) { toast(String(e?.message ?? e), 'err') }
    }
    el.appendChild(btn)
  }
  if (kind === 'err' || opts.closable) {
    const btn = document.createElement('button')
    btn.className = 'toast-close'
    btn.type = 'button'
    btn.title = '关闭'
    btn.setAttribute('aria-label', '关闭')
    btn.textContent = '×'
    btn.onclick = close
    el.appendChild(btn)
  }
  $('#toasts').appendChild(el)
  const life = Number(opts.duration) > 0 ? Number(opts.duration) : (kind === 'err' ? 9500 : 4200)
  el._timer = setTimeout(close, life)
  el.onmouseenter = () => { if (el._timer) { clearTimeout(el._timer); el._timer = null } }
  el.onmouseleave = () => { if (!el._timer) el._timer = setTimeout(close, 2200) }
}

function modal({ title, desc, input = null, confirmText = '确定', cancelText = '取消', altText = '', onAlt = null, danger = false, onConfirm = null, hideCancel = false, closable = null }) {
  const root = $('#modal-root')
  const canDismiss = closable == null ? !danger : !!closable
  root.innerHTML = `
    <div class="modal-mask">
      <div class="modal">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          ${canDismiss ? '<button class="icon-btn modal-x" id="modal-x" type="button" title="关闭" aria-label="关闭">×</button>' : ''}
        </div>
        ${desc ? `<p>${desc}</p>` : ''}
        ${input ? `<div class="row-input"><input class="field" id="modal-input" placeholder="${esc(input.placeholder ?? '')}" value="${esc(input.value ?? '')}" maxlength="${input.maxlength ?? 64}"></div>` : ''}
        <div class="err" id="modal-err"></div>
        <div class="acts">
          ${hideCancel ? '' : `<button class="btn ghost" id="modal-cancel">${esc(cancelText)}</button>`}
          ${altText ? `<button class="btn ghost" id="modal-alt">${esc(altText)}</button>` : ''}
          <button class="btn ${danger ? 'danger' : 'primary'}" id="modal-ok">${esc(confirmText)}</button>
        </div>
      </div>
    </div>`
  let settled = false
  const close = () => {
    if (settled) return
    settled = true
    clearModalEsc()
    root.innerHTML = ''
  }
  const cancelBtn = $('#modal-cancel')
  if (cancelBtn) cancelBtn.onclick = close
  const xBtn = $('#modal-x')
  if (xBtn) xBtn.onclick = close
  const altBtn = $('#modal-alt')
  if (altBtn) altBtn.onclick = async () => {
    close()
    if (onAlt) { try { await onAlt() } catch (e) { toast(String(e?.message ?? e), 'err') } }
  }
  if (canDismiss) {
    $('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) close() })
    bindModalEsc(close)
  }
  const inputEl = $('#modal-input')
  if (inputEl) setTimeout(() => inputEl.focus(), 30)
  const ok = async () => {
    try {
      if (onConfirm) await onConfirm(inputEl ? inputEl.value : null)
      close()
    } catch (e) {
      $('#modal-err').textContent = e?.message ?? String(e)
    }
  }
  $('#modal-ok').onclick = ok
  if (inputEl) inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok() })
}

/* ---------------- 体检 / 崩溃分析 问题卡片弹窗 ---------------- */
function flashFixTarget(el) {
  if (!el) return
  el.classList.remove('fix-flash')
  void el.offsetWidth
  el.classList.add('fix-flash')
  setTimeout(() => el.classList.remove('fix-flash'), 2300)
}

/** 从问题卡片直跳「模组 → 在线资源」并按关键词搜 */
function openModsOnlineSearch(query = '', type = 'mod') {
  const mr = ensureMr()
  S.modsTab = 'online'
  mr.q = query
  mr.type = type
  mr.results = []
  mr.total = 0
  mr.err = ''
  mr.emptyKind = ''
  mr.searched = false
  mr.loadingMore = false
  mr.moreErr = ''
  mr.translated = []
  mr.searchQuery = ''
  nav('mods')
}

/** 光影缺 Iris/Oculus：原版先装加载器；已有加载器则带关键词去在线资源搜对应模组 */
function openIrisInstall() {
  const ld = curLoaderKey()
  if (!isModLoader(ld)) { openLoaderInstallForCurrent(); return }
  const q = ld === 'forge' || ld === 'neoforge' ? 'oculus' : 'iris'
  openModsOnlineSearch(q, 'mod')
}

/** P1-5：从崩溃分析卡片跳到「模组」页并高亮定位到具体文件（重渲染期间由 S.modsFocus 保持高亮） */
let modsFocusTimer = null
function locateModFile(fileName) {
  const name = String(fileName || '').trim()
  if (!name) return
  S.modsTab = 'mod'
  S.modsFocus = name
  nav('mods')
  let n = 0
  const tryFlash = () => {
    const rows = $$('[data-row-file]')
    const el = rows.find((r) => r.dataset.rowFile === name)
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' })
      flashFixTarget(el)
      return
    }
    if (n++ < 40) requestAnimationFrame(tryFlash)
  }
  requestAnimationFrame(tryFlash)
  clearTimeout(modsFocusTimer)
  modsFocusTimer = setTimeout(() => {
    if (S.modsFocus !== name) return
    S.modsFocus = ''
    if (S.page === 'mods' && (S.modsTab ?? 'mod') === 'mod') render()
  }, 3200)
}

/* ---------------- 一键修复（P1）：可逆、先快照、失败回滚 ---------------- */

async function undoRepairTx(txId) {
  if (S.busy) { toast('当前有任务进行中，请稍后再撤销', 'warn'); return }
  try {
    const r = await K.repairUndo(txId)
    await refreshState()
    render()
    toast(r?.message || '已撤销本次修复', 'ok')
  } catch (e) {
    toast('撤销失败：' + String(e?.message ?? e), 'err')
  }
}

function showRepairResult(r) {
  if (!r) return
  if (!r.changed) { toast(r.message || '检查完成，无需修复', 'ok'); return }
  const parts = []
  if (r.kind === 'version-files') {
    parts.push(`已校验并补齐 ${r.fixed || 0} 个版本文件（客户端 jar / 依赖库 / 资源索引 / 资源对象 / 日志配置）。`)
  } else if (r.kind === 'memory') {
    parts.push(`内存：${r.before?.used ?? '?'} MB → ${r.after?.used ?? '?'} MB${r.after?.autoMemory ? '（自动分配）' : ''}。`)
  } else if (r.kind === 'java') {
    parts.push(`Java ${r.major ?? ''}：${r.action === 'install' ? '已按需下载并绑定' : '已绑定本机 Java'}${r.javaPath ? `<br><span class="mono" style="word-break:break-all">${esc(r.javaPath)}</span>` : ''}。`)
  }
  parts.push('修复前已自动创建实例快照，失败会自动回滚；点「撤销本次修复」可还原本次改动。')
  modal({
    title: r.title || '修复完成',
    desc: parts.join('<br>'),
    confirmText: '保留修复',
    hideCancel: true,
    altText: r.txId ? '撤销本次修复' : '',
    onAlt: r.txId ? async () => { await undoRepairTx(r.txId) } : null,
  })
}

async function runRepairTask(label, fn) {
  if (S.busy) { toast('当前有任务进行中，请稍候', 'warn'); return null }
  S.installError = null
  S.busy = 'install'
  S.instVersion = label
  S.installPct = 0
  S.installCancelSent = false
  S.progress = { stage: 'repair', percent: 0, message: `准备${label}…` }
  render()
  let result = null, error = null
  try {
    result = await fn()
  } catch (e) {
    error = e
  } finally {
    S.busy = null
    S.installCancelSent = false
    S.instVersion = ''
    S.progress = null
    S.installPct = 0
    try { await refreshState() } catch {}
    render()
    paintInstallHud()
  }
  if (error) {
    const msg = String(error?.message ?? error)
    if (/已取消/.test(msg)) {
      const clean = msg.replace(/^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/, '')
      toast(clean, 'ok')
    } else toast(`${label}失败：${msg}`, 'err')
    return null
  }
  showRepairResult(result)
  return result
}

function confirmRepairJava(versionId) {
  if (!versionId) { toast('缺少版本信息，请关闭弹窗后重试', 'err'); return }
  modal({
    title: '确认修复 Java',
    desc: `将检查版本 ${versionId} 所需的 Java：本机已有匹配版本时会绑定给这个版本；没有时会按需下载 Java 运行时并绑定。修改前会自动创建实例快照，完成后可撤销。`,
    confirmText: '确认修复',
    cancelText: '取消',
    hideCancel: false,
    onConfirm: () => { runRepairTask('修复 Java', () => K.repairJava(versionId, { confirm: true })) },
  })
}

function confirmRepairMemory(versionId, issue) {
  if (!versionId) { toast('缺少版本信息，请关闭弹窗后重试', 'err'); return }
  const mode = issue?.id === 'oom' ? 'oom' : 'over'
  const desc = mode === 'oom'
    ? '将尝试把最大内存提高到物理内存安全上限（70% 以内）；如果已经在安全上限则不会改动。修改前会自动创建实例快照，完成后可撤销。'
    : '当前分配的内存超过物理内存安全范围，将开启自动内存分配或把最大内存降到物理内存 70% 以内。修改前会自动创建实例快照，完成后可撤销。'
  modal({
    title: '确认调整内存',
    desc,
    confirmText: '确认调整',
    cancelText: '取消',
    hideCancel: false,
    onConfirm: () => { runRepairTask('修复内存', () => K.repairMemory(versionId, { confirm: true, mode })) },
  })
}

function handleRepairAction(key, versionId, issue) {
  if (key === 'repairVersionFiles') {
    if (!versionId) { toast('缺少版本信息，请关闭弹窗后重试', 'err'); return true }
    runRepairTask('修复版本文件', () => K.repairVersionFiles(versionId))
    return true
  }
  if (key === 'installJava' && versionId) { confirmRepairJava(versionId); return true }
  if (key === 'fixMemory' && versionId) { confirmRepairMemory(versionId, issue); return true }
  return false
}

function showIssueModal({ title, desc = '', issues = [], versionId = '', confirmText = '知道了', cancelText = '取消', hideCancel = true, onConfirm = null, onCancel = null, danger = false }) {
  const root = $('#modal-root')
  const canDismiss = !danger
  root.innerHTML = `
    <div class="modal-mask">
      <div class="modal modal-wide">
        <div class="modal-head">
          <h3>${esc(title)}</h3>
          ${canDismiss ? '<button class="icon-btn modal-x" id="modal-x" type="button" title="关闭" aria-label="关闭">×</button>' : ''}
        </div>
        ${desc ? `<p>${esc(desc)}</p>` : ''}
        ${issues.length ? issuesHtml(issues) : ''}
        <div class="acts">
          ${hideCancel ? '' : `<button class="btn ghost" id="modal-cancel">${esc(cancelText)}</button>`}
          <button class="btn primary" id="modal-ok">${esc(confirmText)}</button>
        </div>
      </div>
    </div>`
  const close = () => { clearModalEsc(); root.innerHTML = '' }
  const xBtn = $('#modal-x')
  if (xBtn) xBtn.onclick = close
  if (canDismiss) {
    $('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) close() })
    bindModalEsc(close)
  }
  const cancelBtn = $('#modal-cancel')
  if (cancelBtn) cancelBtn.onclick = () => { close(); if (onCancel) onCancel() }
  $$('[data-fix]', root).forEach((b) => (b.onclick = () => {
    const key = b.dataset.fix
    const fix = FIX_ACTIONS[key]
    const issue = (issues || []).find((x) => x.fix === key) || null
    close()
    if (!fix) return
    if (handleRepairAction(key, versionId, issue)) return
    if (key === 'openLoader') { openLoaderInstallForCurrent(); return }
    if (key === 'fixIris') { openIrisInstall(); return }
    nav(fix[0])
    const anchor = { installJava: 'set-java', fixMemory: 'set-memory', openJvm: 'set-jvm', openAccounts: 'home-accounts' }[key]
    const target = anchor && document.getElementById(anchor)
    if (target) {
      target.scrollIntoView({ block: 'start' })
      flashFixTarget(target)
      if (key === 'installJava') {
        const jf = document.getElementById('java-fix')
        if (jf && !jf.disabled) flashFixTarget(jf)
      }
    }
  }))
  // P1-5：崩溃定位 —— 已安装的 Mod → 模组页定位高亮；缺失的前置 → 在线资源按名字搜索
  $$('[data-locate-file]', root).forEach((b) => (b.onclick = () => {
    const file = b.dataset.locateFile
    close()
    locateModFile(file)
  }))
  $$('[data-search-mod]', root).forEach((b) => (b.onclick = () => {
    const q = b.dataset.searchMod
    close()
    openModsOnlineSearch(q, 'mod')
  }))
  $('#modal-ok').onclick = () => { close(); if (onConfirm) onConfirm() }
}

/* ---------------- 新手教程 ---------------- */
const GUIDE_VERSION = 1

/** 当前只有原版时：直接进入「给当前 MC 版本补装加载器」的确认弹窗（复用已装原版，不重新下载本体） */
function openLoaderInstallForCurrent() {
  const cur = currentVersion()
  if (!cur) {
    S.tab = 'remote'
    nav('download')
    return
  }
  const mc = cur.mcVersion || cur.id
  S.tab = 'remote'
  if (!S.loader || S.loader === 'vanilla') S.loader = 'fabric'
  S.search = mc
  nav('download')
  pickLoader(mc)
}

function guideLoader() {
  const ld = currentVersion()?.loader
  return ['fabric', 'forge', 'neoforge', 'quilt'].includes(ld) ? ld : 'fabric'
}

function markGuideSeen() {
  if (S.st?.config) S.st.config.guideVersion = GUIDE_VERSION
  try {
    K.config({ guideVersion: GUIDE_VERSION })
      .then((cfg) => { if (cfg && S.st) S.st.config = cfg })
      .catch(() => {})
  } catch {}
}

function openTutorial() {
  const root = $('#modal-root')
  if (!root) return
  clearModalEsc()
  const cur = currentVersion()
  const ld = cur?.loader || 'vanilla'
  const ready = !!cur && isModLoader(ld)
  const needLoader = !!cur && !ready
  const totalSteps = 3
  const forgeLike = ld === 'forge' || ld === 'neoforge'
  const verLine = cur
    ? `${esc(cur.id)} · ${esc(loaderName[ld] ?? ld)} · MC ${esc(cur.mcVersion || '')}`
    : '还没有安装版本，可以先到「下载 → 在线下载」安装一个'
  const recs = forgeLike ? [
    { name: 'Embeddium', query: 'Embeddium', tag: '帧率', desc: '渲染优化，帧率提升最明显；Forge / NeoForge 替代 Sodium 的选择。' },
    { name: 'FerriteCore', query: 'FerriteCore', tag: '内存', desc: '降低内存占用，模组装得多时更稳。' },
    { name: 'ImmediatelyFast', query: 'ImmediatelyFast', tag: '帧率', desc: '优化界面、文字和实体渲染。' },
    { name: 'Oculus', query: 'Oculus', tag: '光影', desc: '光影加载器；搭配 Embeddium 使用。' },
  ] : [
    { name: 'Sodium', query: 'Sodium', tag: '帧率', desc: '渲染优化，帧率提升最明显；Fabric / Quilt 首选。Forge / NeoForge 用 Embeddium 或 Rubidium 替代。' },
    { name: 'Lithium', query: 'Lithium', tag: 'CPU', desc: '优化物理、AI 与区块逻辑，降低 CPU 占用。' },
    { name: 'FerriteCore', query: 'FerriteCore', tag: '内存', desc: '降低内存占用，模组装得多时更稳。' },
    { name: 'ImmediatelyFast', query: 'ImmediatelyFast', tag: '帧率', desc: '优化界面、文字和实体渲染。' },
    { name: 'Iris', query: 'Iris', tag: '光影', desc: '光影加载器，配合 Sodium 使用；Forge 可用 Oculus。' },
    { name: 'Sodium Extra', query: 'Sodium Extra', tag: '可选', desc: 'Sodium 的画面选项扩展，按需安装。' },
  ]
  const utils = forgeLike ? [
    { name: 'Jade', query: 'Jade', tag: '信息', desc: '准星指向方块或实体时显示名称和信息。' },
    { name: 'JEI', query: 'JEI', tag: '配方', desc: '查看物品、合成配方和用途，整合包常用。' },
    { name: "Xaero's Minimap", query: "Xaero's Minimap", tag: '可选', desc: '小地图与路径点，按需安装。' },
  ] : [
    { name: 'Mod Menu', query: 'Mod Menu', tag: 'Fabric', desc: '游戏内查看已装模组并提供配置入口。' },
    { name: 'Jade', query: 'Jade', tag: '信息', desc: '准星指向方块或实体时显示名称和信息。' },
    { name: 'JEI', query: 'JEI', tag: '配方', desc: '查看物品、合成配方和用途，整合包常用。' },
    { name: "Xaero's Minimap", query: "Xaero's Minimap", tag: '可选', desc: '小地图与路径点，按需安装。' },
  ]
  let step = 0
  let keyHandler = null
  const closeGuide = (seen = true) => {
    if (seen) markGuideSeen()
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null }
    root.innerHTML = ''
  }
  const goOnline = (query = '') => {
    closeGuide(true)
    const mr = S.mr ?? (S.mr = { q: '', type: 'mod', loader: 'fabric', results: [], total: 0, loading: false, err: '', installing: {} })
    S.modsTab = 'online'
    mr.q = query
    mr.type = 'mod'
    mr.loader = guideLoader()
    mr.results = []
    mr.total = 0
    mr.err = ''
    nav('mods')
  }
  const cardHtml = (items) => `<div class="guide-cards">${items.map((x) => `
    <div class="guide-card">
      <div class="gcd"><b>${esc(x.name)}</b><span class="chip">${esc(x.tag)}</span></div>
      <span>${esc(x.desc)}</span>
      <button class="guide-search" data-guide-search="${esc(x.query)}">去搜索 →</button>
    </div>`).join('')}</div>`
  const installCard = `<div class="guide-cards">
          <div class="guide-card"><div class="gcd"><b>① 安装版本</b><span class="chip">下载</span></div><span>在「下载」选游戏版本和加载器（新手推荐 Fabric），装完会自动出现在首页。</span></div>
        </div>`
  const stepHtml = () => {
    if (step === 0) {
      if (!ready) return `
      <div class="guide-step">
        <div class="guide-kicker">第 1 步 / 共 ${totalSteps} 步${cur ? ' · 还没装加载器' : ''}</div>
        <h3>${cur ? '当前版本还没有加载器' : '先安装一个游戏版本'}</h3>
        <p class="guide-lead">${cur ? '现在也能直接启动原版；要装模组或光影，需要先给这个版本装 Fabric、Forge、NeoForge 或 Quilt。' : '装好版本和加载器后就能启动游戏；模组和光影可以之后再按需添加。'}</p>
        ${installCard}
        <div class="guide-block"><h4>${cur ? `当前实例 <span class="chip ${esc(ld)}">${esc(loaderName[ld] ?? ld)}</span>` : '安装提示'}</h4><div class="guide-list">
          ${cur ? `<b>${verLine}</b><br>当前是原版，Mods 里的 jar 不会被加载；请先安装 Fabric / Forge 等加载器版本。` : `<b>${verLine}</b><br>新手推荐直接选 Fabric；主要玩 Forge 模组也可以选 Forge / NeoForge。`}
        </div></div>
      </div>`
      return `
      <div class="guide-step">
        <div class="guide-kicker">第 1 步 / 共 3 步</div>
        <h3>先装版本，再装优化</h3>
        <p class="guide-lead">三步就能开玩；想提升帧率或加玩法，照着后面的推荐装就行。</p>
        <div class="guide-ready ok">
          <div class="gr-ico">✓</div>
          <div class="gr-main">
            <div class="gr-title">已经弄好，可以玩了！</div>
            <div class="gr-desc">${verLine} 已准备就绪，直接回主页点「启动游戏」即可；想更流畅可以接着看后面的推荐优化。</div>
          </div>
          <div class="gr-acts"><button class="btn sm primary" data-guide-home>去主页启动</button></div>
        </div>
        <div class="guide-cards">
          <div class="guide-card"><div class="gcd"><b>① 安装版本</b><span class="chip">下载</span></div><span>在「下载」选游戏版本和加载器（新手推荐 Fabric），装完会自动出现在首页。</span></div>
          <div class="guide-card"><div class="gcd"><b>② 安装模组</b><span class="chip">在线资源</span></div><span>在「模组 → 在线资源」搜索并安装；模组必须对应版本和加载器，装完自动生效。</span></div>
          <div class="guide-card"><div class="gcd"><b>版本隔离</b><span class="chip">推荐</span></div><span>每个版本独立的 Mods / 存档 / 配置，升级版本不互相污染（设置里默认开启）。</span></div>
          <div class="guide-card"><div class="gcd"><b>③ 启动游戏</b><span class="chip">首页</span></div><span>首页选择实例点「启动」。启动前体检会提示 Java、内存、缺少前置等问题。</span></div>
        </div>
        <div class="guide-block"><h4>当前实例 <span class="chip ${esc(ld)}">${esc(loaderName[ld] ?? ld)}</span></h4><div class="guide-list"><b>${verLine}</b></div></div>
      </div>`
    }
    if (step === 1) return `
      <div class="guide-step">
        <div class="guide-kicker">第 2 步 / 共 3 步</div>
        <h3>先装这几个优化</h3>
        <p class="guide-lead">以下是常用的客户端优化组合，按你当前的加载器选；不确定就先从 Fabric 那套开始。</p>
        ${cardHtml(recs)}
        <p class="guide-note"><b>Fabric / Quilt：</b>优先 Sodium + Lithium + FerriteCore + ImmediatelyFast；要光影再加 Iris + Sodium Extra。<br><b>Forge / NeoForge：</b>用 Embeddium 或 Rubidium 替代 Sodium、Oculus 替代 Iris，不要和 Sodium 混装；只装对应加载器的版本。</p>
      </div>`
    return `
      <div class="guide-step">
        <div class="guide-kicker">第 3 步 / 共 3 步</div>
        <h3>顺手装几个实用模组</h3>
        <p class="guide-lead">这些不提升帧率，但日常玩起来更顺手；不需要就跳过。</p>
        ${cardHtml(utils)}
        <div class="guide-block"><h4>安装时注意</h4><div class="guide-list">
          <b>看加载器：</b>在线资源页顶部选对 Fabric / Forge / NeoForge / Quilt，搜到的 Mod 才会匹配当前实例。<br>
          <b>看版本：</b>搜索默认按当前游戏版本过滤，别装错版本；装错时启动体检会提示。<br>
          <b>光影：</b>「在线资源」把类型切到「光影」搜，例如 Complementary / BSL；需要先装 Iris 或 Oculus。<br>
          <b>出问题：</b>去「日志」看 ERROR 高亮，或一键分析崩溃 / 生成脱敏求助包。
        </div></div>
      </div>`
  }
  const dots = () => totalSteps > 1 ? `<div class="guide-dots">${[0, 1, 2].map((i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>` : ''
  const stepLabels = ['准备版本', '优化模组', '实用模组']
  const stepNav = () => `<div class="guide-step-nav" role="tablist" aria-label="引导步骤">${stepLabels.map((label, i) =>
    `<button type="button" role="tab" data-guide-step="${i}" aria-selected="${i === step}" class="${i === step ? 'on' : ''}"><b>${i + 1}</b><span>${label}</span></button>`).join('')}</div>`
  const guideNextLabel = () => !cur && step === 0
    ? '去下载页安装版本'
    : needLoader && step === 0
      ? '给当前版本装加载器'
      : step === totalSteps - 1 ? '去在线资源挑模组' : '下一步'
  const renderGuide = () => {
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal modal-guide">
          <div class="guide-top">
            <span class="guide-kicker">DLW 新手引导 · 第 ${step + 1} / ${totalSteps} 步</span>
            <div class="guide-top-right">${dots()}<button class="icon-btn modal-x" id="guide-close" type="button" title="关闭" aria-label="关闭">×</button></div>
          </div>
          ${stepNav()}
          ${stepHtml()}
          <div class="guide-foot">
            <span class="guide-swipe-hint">点右上角 × 或向右滑动卡片可跳过 →</span>
            <span class="spacer"></span>
            ${step > 0 ? '<button class="btn ghost" id="guide-prev">上一步</button>' : ''}
            <button class="btn primary" id="guide-next">${guideNextLabel()}</button>
          </div>
        </div>
      </div>`
    root.querySelector('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) closeGuide(true) })
    const guideClose = root.querySelector('#guide-close')
    if (guideClose) guideClose.onclick = () => closeGuide(true)
    const guideHome = root.querySelector('[data-guide-home]')
    if (guideHome) guideHome.onclick = () => { closeGuide(true); nav('home') }
    $$('[data-guide-step]', root).forEach((b) => (b.onclick = () => {
      const next = Number(b.dataset.guideStep)
      if (Number.isInteger(next) && next >= 0 && next < totalSteps && next !== step) { step = next; renderGuide() }
    }))
    // 跳过改为在教程卡片上向右滑动，避免误触底部按钮
    const guideEl = root.querySelector('.modal-guide')
    if (guideEl) {
      let sx = 0, sy = 0, dragging = false
      const resetDrag = () => {
        dragging = false
        guideEl.classList.remove('swiping')
        guideEl.style.transform = ''
        guideEl.style.opacity = ''
      }
      guideEl.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return
        dragging = true
        sx = e.clientX
        sy = e.clientY
        guideEl.classList.add('swiping')
      })
      guideEl.addEventListener('pointermove', (e) => {
        if (!dragging) return
        const dx = e.clientX - sx
        const dy = e.clientY - sy
        if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 24) { resetDrag(); return }
        if (dx > 0) {
          guideEl.style.transform = `translateX(${Math.min(dx * 0.55, 130)}px)`
          guideEl.style.opacity = String(Math.max(0.45, 1 - dx / 360))
        }
      })
      const finishDrag = (e) => {
        if (!dragging) return
        const dx = e.clientX - sx
        const dy = e.clientY - sy
        const ok = dx >= 88 && dx > Math.abs(dy) * 1.4
        resetDrag()
        if (ok) closeGuide(true)
      }
      guideEl.addEventListener('pointerup', finishDrag)
      guideEl.addEventListener('pointercancel', resetDrag)
    }
    const prev = root.querySelector('#guide-prev')
    if (prev) prev.onclick = () => { if (step > 0) { step--; renderGuide() } }
    root.querySelector('#guide-next').onclick = () => {
      if (step === 0 && !ready) {
        closeGuide(true)
        if (cur) openLoaderInstallForCurrent()
        else { S.tab = 'remote'; nav('download') }
        return
      }
      if (step < totalSteps - 1) { step++; renderGuide() }
      else goOnline('')
    }
    $$('[data-guide-search]', root).forEach((b) => (b.onclick = () => goOnline(b.dataset.guideSearch)))
  }
  keyHandler = (e) => {
    if (e.key === 'Escape') closeGuide(true)
    else if (e.key === 'ArrowRight' && step < totalSteps - 1) { step++; renderGuide() }
    else if (e.key === 'ArrowLeft' && step > 0) { step--; renderGuide() }
  }
  document.addEventListener('keydown', keyHandler)
  renderGuide()
}

/* ---------------- 主题 / 背景 ---------------- */
// 明暗滑动条：0 = 原暗色主题，100 = 原亮色主题；玻璃质感完全沿用主题本身（保持通透，不额外盖不透明底）
const TONE_VARS = ['--bg','--bg-default','--fg','--fg-muted','--fg-subtle','--ok','--warn','--danger','--border','--border-strong','--surface','--surface-2','--shadow','--inset']
const BG_COLOR_DEFAULT = '#84C5F0'
const ACCENT_DEFAULT = '#7F3CE2'

function normalizeAccentHex(v) {
  const s = String(v || '').trim()
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : ACCENT_DEFAULT
}
function hexToRgb(hex) {
  const s = String(hex || '').replace('#', '')
  return [parseInt(s.slice(0, 2), 16) || 0, parseInt(s.slice(2, 4), 16) || 0, parseInt(s.slice(4, 6), 16) || 0]
}
function rgbToHex(rgb) {
  return '#' + rgb.slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase()
}
function srgbLinear(v) {
  const c = v / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
function rgbLum(rgb) {
  return 0.2126 * srgbLinear(rgb[0]) + 0.7152 * srgbLinear(rgb[1]) + 0.0722 * srgbLinear(rgb[2])
}
function rgbContrast(a, b) {
  const la = rgbLum(a), lb = rgbLum(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}
function rgbMix(a, b, t) {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t)
}
// 主色调作为文字/图标色时，按当前明暗底面自动调到可读对比度（保留原色相）
function adaptAccentInk(accentHex, mode, extraSurfaces = []) {
  const accent = hexToRgb(accentHex)
  const card = hexToRgb(mode === 'light' ? '#F5F7FB' : '#1B2232')
  const soft = rgbMix(card, accent, 0.22)
  const surfaces = [card, soft, ...extraSurfaces]
  const min = 4.7
  if (surfaces.every((s) => rgbContrast(accent, s) >= min)) return rgbToHex(accent)
  const target = rgbLum(card) > 0.45 ? [0, 0, 0] : [255, 255, 255]
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    const c = rgbMix(accent, target, mid)
    if (surfaces.every((s) => rgbContrast(c, s) >= min)) hi = mid
    else lo = mid
  }
  return rgbToHex(rgbMix(accent, target, hi))
}
// 主色调填充按钮/选中态：按主色调明度自动挑前景，并把渐变两端压到可读范围，保证按钮文字始终清晰
function pickAccentPalette(accentHex) {
  const accent = hexToRgb(accentHex)
  const white = [255, 255, 255], dark = [11, 18, 32]
  if (rgbLum(accent) < 0.34) {
    const fgRgb = white
    let fill = accent
    if (rgbContrast(fgRgb, accent) < 4.9) {
      let lo = 0, hi = 1
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2
        if (rgbContrast(fgRgb, rgbMix(accent, [0, 0, 0], mid)) >= 4.9) hi = mid
        else lo = mid
      }
      fill = rgbMix(accent, [0, 0, 0], hi)
    }
    let tTop = 0
    if (rgbContrast(fgRgb, fill) > 4.55) {
      let lo = 0, hi = 0.20
      for (let i = 0; i < 24; i++) {
        const mid = (lo + hi) / 2
        if (rgbContrast(fgRgb, rgbMix(fill, white, mid)) >= 4.55) lo = mid
        else hi = mid
      }
      tTop = lo
    }
    return {
      fg: '#FFFFFF',
      fill: rgbToHex(fill),
      top: rgbToHex(rgbMix(fill, white, tTop)),
      deep: rgbToHex(rgbMix(fill, [0, 0, 0], 0.28)),
      shadow: '0 1px 2px rgba(0, 0, 0, 0.32)',
    }
  }
  const fgRgb = dark
  const fill = accent
  const top = rgbMix(fill, white, 0.28)
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (rgbContrast(fgRgb, rgbMix(fill, [0, 0, 0], mid)) >= 4.8) lo = mid
    else hi = mid
  }
  const deep = rgbMix(fill, [0, 0, 0], Math.min(0.26, lo))
  return {
    fg: '#0B1220',
    fill: rgbToHex(fill),
    top: rgbToHex(top),
    deep: rgbToHex(deep),
    shadow: '0 1px 1px rgba(255, 255, 255, 0.22)',
  }
}
function logoBackdropRgb(mode, brightness, useBgColor, bgColor) {
  if (useBgColor) return hexToRgb(bgColor)
  if (mode === 'dark') {
    if (brightness <= 0) return [74, 74, 74]
    return rgbMix([74, 74, 74], [94, 94, 94], Math.min(1, brightness / 50))
  }
  if (brightness >= 100) return [255, 255, 255]
  return rgbMix([146, 146, 146], [255, 255, 255], Math.max(0, Math.min(1, (brightness - 50) / 50)))
}
function applyAdaptiveColors(cfg, mode, useBgColor, bgColor, brightness) {
  const root = document.documentElement
  const accent = normalizeAccentHex(cfg?.accent)
  const ink = adaptAccentInk(accent, mode, useBgColor ? [hexToRgb(bgColor)] : [])
  const onAccent = pickAccentPalette(accent)
  root.style.setProperty('--accent', accent)
  root.style.setProperty('--accent-ink', ink)
  root.style.setProperty('--accent-fg', onAccent.fg)
  root.style.setProperty('--accent-fill', onAccent.fill)
  root.style.setProperty('--accent-fill-2', onAccent.top)
  root.style.setProperty('--accent-fill-deep', onAccent.deep)
  root.style.setProperty('--accent-fg-shadow', onAccent.shadow)
  // Logo 随当前底色明暗自动切换石墨深色 / 银白亮色，避免在浅底或彩底上发灰看不清
  const backdrop = logoBackdropRgb(mode, brightness, useBgColor, bgColor)
  const darkLogo = rgbContrast([24, 32, 48], backdrop) >= rgbContrast([255, 255, 255], backdrop)
  if (darkLogo) {
    root.style.setProperty('--logo-mark-filter', 'brightness(0.32) contrast(1.28) saturate(0.42) drop-shadow(0 1px 1px rgba(255, 255, 255, 0.5))')
    root.style.setProperty('--logo-watermark-filter', 'brightness(0.30) contrast(1.18) saturate(0.42) drop-shadow(0 8px 24px rgba(20, 30, 50, 0.10))')
  } else {
    root.style.setProperty('--logo-mark-filter', 'brightness(1.06) saturate(0.72) drop-shadow(0 2px 8px rgba(0, 0, 0, 0.42))')
    root.style.setProperty('--logo-watermark-filter', 'brightness(1.04) saturate(0.72) drop-shadow(0 8px 24px rgba(0, 0, 0, 0.24))')
  }
  root.style.setProperty('--logo-watermark-opacity', darkLogo ? '0.13' : '0.18')
}

function normalizeBrightness(cfg) {
  const n = Number(cfg?.brightness)
  if (Number.isFinite(n)) return Math.max(0, Math.min(100, Math.round(n)))
  return cfg?.mode === 'dark' ? 0 : 100
}
function normalizeBgColor(v) {
  const s = String(v || '').trim()
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : BG_COLOR_DEFAULT
}
function toneRgb(c) { return `rgb(${c[0]}, ${c[1]}, ${c[2]})` }
function toneRgba(c, a = c[3] ?? 1) { return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})` }
function mixToneColor(a, b, t) {
  const out = [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t))
  const aa = a[3] ?? 1, ba = b[3] ?? 1
  out.push(Math.round((aa + (ba - aa) * t) * 1000) / 1000)
  return out
}
function adaptDarkInkOnBg(baseHex, bgHex, minContrast) {
  const base = hexToRgb(baseHex), bg = hexToRgb(bgHex)
  if (rgbContrast(base, bg) >= minContrast) return rgbToHex(base)
  let lo = 0, hi = 1
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (rgbContrast(rgbMix(base, [0, 0, 0], mid), bg) >= minContrast) hi = mid
    else lo = mid
  }
  return rgbToHex(rgbMix(base, [0, 0, 0], hi))
}
function applyBrightnessVars(b, brightness, bgOverride = '') {
  // 背景色环模式：清掉明暗模式留下的内联色板，只把底色换成所选颜色；前景/玻璃仍跟随明暗 palette
  if (bgOverride) {
    for (const p of TONE_VARS) b.style.removeProperty(p)
    b.style.setProperty('--bg', bgOverride)
    b.style.setProperty('--bg-default', bgOverride)
    // 背景色均为明度足够的彩底：沿用亮色玻璃，文字按当前底色自动压深到可读对比度
    b.style.setProperty('--fg', adaptDarkInkOnBg('#182030', bgOverride, 7.0))
    b.style.setProperty('--fg-muted', adaptDarkInkOnBg('#3A465E', bgOverride, 4.8))
    b.style.setProperty('--fg-subtle', adaptDarkInkOnBg('#43506A', bgOverride, 4.6))
    return
  }
  if (brightness <= 0 || brightness >= 100) {
    for (const p of TONE_VARS) b.style.removeProperty(p)
    return
  }
  const t = brightness / 100
  const lightSide = t >= 0.5
  // 暗色半段先把底提亮到深灰；过 50 后整页抬到浅色再渐变到白（只升不降）
  const bg = lightSide
    ? mixToneColor([146, 146, 146], [255, 255, 255], (t - 0.5) / 0.5)
    : mixToneColor([11, 14, 20], [58, 61, 68], t / 0.5)
  const bgDef = lightSide
    ? mixToneColor([148, 148, 148], [255, 255, 255], (t - 0.5) / 0.5)
    : mixToneColor([74, 74, 74], [94, 94, 94], t / 0.5)
  const pal = lightSide
    ? {
        fg: [24, 32, 48], muted: [82, 93, 114], subtle: [123, 133, 153],
        ok: [23, 148, 94], warn: [178, 106, 0], danger: [214, 69, 69],
        border: [22, 32, 52, 0.14], borderStrong: [22, 32, 52, 0.26],
        surface: [22, 32, 52, 0.055], surface2: [22, 32, 52, 0.095],
        shadow: '0 18px 46px rgba(28, 40, 66, 0.16)',
        inset: 'inset 0 1px 0 rgba(255, 255, 255, 0.95), inset 0 -1px 0 rgba(22, 32, 52, 0.08)',
      }
    : {
        fg: [233, 238, 248], muted: [154, 166, 189], subtle: [102, 113, 138],
        ok: [61, 220, 151], warn: [255, 184, 77], danger: [255, 107, 107],
        border: [255, 255, 255, 0.11], borderStrong: [255, 255, 255, 0.22],
        surface: [255, 255, 255, 0.06], surface2: [255, 255, 255, 0.10],
        shadow: '0 18px 46px rgba(0, 0, 0, 0.38)',
        inset: 'inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 rgba(0, 0, 0, 0.32)',
      }
  b.style.setProperty('--bg', toneRgb(bg))
  b.style.setProperty('--bg-default', toneRgb(bgDef))
  b.style.setProperty('--fg', toneRgb(pal.fg))
  b.style.setProperty('--fg-muted', toneRgb(pal.muted))
  b.style.setProperty('--fg-subtle', toneRgb(pal.subtle))
  b.style.setProperty('--ok', toneRgb(pal.ok))
  b.style.setProperty('--warn', toneRgb(pal.warn))
  b.style.setProperty('--danger', toneRgb(pal.danger))
  b.style.setProperty('--border', toneRgba(pal.border))
  b.style.setProperty('--border-strong', toneRgba(pal.borderStrong))
  b.style.setProperty('--surface', toneRgba(pal.surface))
  b.style.setProperty('--surface-2', toneRgba(pal.surface2))
  b.style.setProperty('--shadow', pal.shadow)
  b.style.setProperty('--inset', pal.inset)
}

function applyTheme(cfg) {
  const b = document.body
  const brightness = normalizeBrightness(cfg)
  const useBgColor = cfg?.themeAdjust === 'wheel'
  const bgColor = normalizeBgColor(cfg?.bgColor)
  // 背景色环的 12 色为明度足够的可区分彩底：沿用亮色玻璃，文字/标志按当前底色自动适配
  const mode = useBgColor ? 'light' : (brightness >= 50 ? 'light' : 'dark')
  b.dataset.mode = mode
  b.dataset.brightness = String(brightness)
  b.dataset.adjust = useBgColor ? 'bgcolor' : 'brightness'
  b.dataset.theme = cfg.theme
  b.dataset.radius = cfg.radius
  b.dataset.fs = cfg.fontScale
  b.dataset.sidebar = cfg.sidebar
  b.dataset.titlebar = cfg.titlebar
  b.dataset.lowSpec = cfg.lowSpec === true ? '1' : '0'
  b.dataset.gamePerf = (S.st?.running && cfg.gamePerfMode !== false) ? '1' : '0'
  applyBrightnessVars(b, brightness, useBgColor ? bgColor : '')
  applyAdaptiveColors(cfg, mode, useBgColor, bgColor, brightness)
  applyBackground(cfg)
}

const bgFileUrl = (name) => '/__bg/' + encodeURIComponent(name)

/** 视频降级静态图：优先自动封面，其次自定义图片；都没有则回退内置纯灰 + logo */
function bgStillFallback(info) {
  if (info?.poster) return bgFileUrl(info.poster)
  if (info?.image) return bgFileUrl(info.image)
  return ''
}

/** T16 背景：内置默认（纯灰 + 居中 logo）/ 自定义图片 / 自定义视频；性能模式或视频异常时降级静态图 */
function applyBackground(cfg = S.st?.config ?? {}) {
  const bg = $('#bg'), v = $('#bg-video'), img = $('#bg-still')
  if (!bg || !v || !img) return
  const info = S.st?.background ?? {}
  // 低配模式或游戏运行时性能模式：视频背景降级为静态图，不再轮播解码
  const gamePerf = !!S.st?.running && cfg.gamePerfMode !== false
  const motion = cfg.bgMotion !== false && cfg.lowSpec !== true && !gamePerf
  const type = info.type || 'default'
  let mode = 'default'
  let videoSrc = ''
  let stillSrc = ''

  if (type === 'image' && info.image) {
    mode = 'still'
    stillSrc = bgFileUrl(info.image)
  } else if (type === 'video' && info.video) {
    videoSrc = bgFileUrl(info.video)
    stillSrc = bgStillFallback(info)
    if (motion) mode = 'video'
    else if (stillSrc) mode = 'still'
  }

  if (stillSrc) {
    if (img.dataset.src !== stillSrc) {
      img.dataset.src = stillSrc
      img.src = stillSrc
    }
  } else if (img.dataset.src) {
    img.removeAttribute('src')
    img.dataset.src = ''
  }
  bg.dataset.mode = mode

  if (mode === 'video') {
    v.muted = cfg.bgMuted !== false
    v.loop = cfg.bgLoop !== false
    if (v.dataset.src !== videoSrc) {
      v.dataset.src = videoSrc
      v.poster = stillSrc || ''
      v.src = videoSrc
      try { v.load() } catch {}
    } else if ((v.poster || '') !== (stillSrc || '')) {
      v.poster = stillSrc || ''
    }
    if (!v.ended) {
      try {
        const p = v.play()
        if (p && p.catch) p.catch(() => {
          if (!v.muted) { v.muted = true; v.play().catch(() => {}) }
        })
      } catch {}
    }
  } else {
    try { v.pause() } catch {}
    if (v.dataset.src) {
      v.removeAttribute('src')
      v.dataset.src = ''
      try { v.load() } catch {}
    }
  }
}

/** 从自定义视频第一帧生成静态封面，供性能模式降级 */
async function captureBgPoster(videoName) {
  if (!videoName) return
  const v = document.createElement('video')
  v.muted = true
  v.playsInline = true
  v.preload = 'auto'
  let done = false
  let timer = null
  const finish = (ok) => {
    if (done) return
    done = true
    if (timer) clearTimeout(timer)
    try { v.removeAttribute('src'); v.load() } catch {}
    if (!ok) console.warn('[DLW] 背景视频封面生成失败', videoName)
  }
  timer = setTimeout(() => finish(false), 15000)
  const capture = async () => {
    if (done) return
    try {
      const vw = v.videoWidth || 0
      const vh = v.videoHeight || 0
      if (!vw || !vh) throw new Error('视频没有可用画面')
      const scale = Math.min(1, 1280 / Math.max(vw, vh))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(vw * scale))
      canvas.height = Math.max(1, Math.round(vh * scale))
      const ctx = canvas.getContext('2d')
      ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.86)
      const res = await K.bgPoster(videoName, dataUrl)
      finish(true)
      if (res) {
        await refreshState()
        if (S.page === 'personalize') render()
      }
    } catch (e) {
      finish(false)
    }
  }
  v.addEventListener('loadeddata', () => {
    let fired = false
    const go = () => { if (fired) return; fired = true; capture() }
    v.addEventListener('seeked', go, { once: true })
    try { v.currentTime = Math.min(0.2, (v.duration || 1) * 0.05) } catch {}
    setTimeout(go, 700)
  }, { once: true })
  v.addEventListener('error', () => finish(false), { once: true })
  v.src = bgFileUrl(videoName)
}

/* ---------------- 状态 ---------------- */
let stateRefreshSeq = 0
async function refreshState() {
  const seq = ++stateRefreshSeq
  const st = await K.state()
  if (seq !== stateRefreshSeq) return false
  S.st = st
  if (S.page === 'settings' || !S.javaStatus) {
    try { S.javaStatus = await K.javaStatus() } catch { S.javaStatus = null }
    if (seq !== stateRefreshSeq) return false
  }
  applyTheme(S.st.config)
  renderNav()
  renderStatusbar()
  renderDock()
  return true
}

/* ---------------- 首页「场景一键准备」兼容性 ---------------- */
function presetCompatKey(v = currentVersion()) {
  const loader = String(v?.loader || '').toLowerCase()
  if (!v?.id || !isModLoader(loader)) return ''
  return `${v.id}|${loader}`
}
async function loadPresetCompat(force = false) {
  const v = currentVersion()
  const key = presetCompatKey(v)
  if (!key) { S.presetCompat = null; return false }
  if (!force && S.presetCompat?.key === key) return false
  if (S.presetCompatLoading === key) return false
  S.presetCompatLoading = key
  try {
    if (typeof K.presetCompat !== 'function') {
      if (presetCompatKey() === key) S.presetCompat = { key, incompatible: [] }
      return false
    }
    const r = await K.presetCompat({ versionId: v.id, mcVersion: v.mcVersion || currentMcVersion(), loader: v.loader })
    if (presetCompatKey() !== key) return false
    S.presetCompat = { key, incompatible: Array.isArray(r?.incompatible) ? r.incompatible : [] }
    return true
  } catch {
    if (presetCompatKey() === key && S.presetCompat?.key !== key) S.presetCompat = { key, incompatible: [] }
    return false
  } finally {
    if (S.presetCompatLoading === key) S.presetCompatLoading = ''
  }
}

/* ---------------- 首页「资源监控」 ---------------- */
const RES_RING_R = 38
let sysStatsInflight = false
let sysStatsTimer = 0
let sysStatsQuickTimer = 0

function fmtGB(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '--'
  const gb = n / 1073741824
  const digits = gb >= 100 ? 0 : gb >= 10 ? 1 : 2
  return `${Number(gb.toFixed(digits))}\u00a0GB`
}
function resSetText(id, text, title = null) {
  const el = document.getElementById(id)
  if (!el) return
  el.textContent = text
  if (title != null) el.title = title
}
function resSetRing(pctId, arcId, pct) {
  const pctEl = document.getElementById(pctId)
  const arc = document.getElementById(arcId)
  const valid = typeof pct === 'number' && Number.isFinite(pct)
  if (pctEl) pctEl.textContent = valid ? `${Math.round(pct)}%` : '--'
  if (!arc) return
  const r = Number(arc.r?.baseVal?.value) || RES_RING_R
  const c = 2 * Math.PI * r
  const v = valid ? Math.max(0, Math.min(100, pct)) : 0
  arc.style.strokeDasharray = `${c}`
  arc.style.strokeDashoffset = `${c * (1 - v / 100)}`
}
function paintSysStats() {
  if (S.page !== 'home' || !document.getElementById('home-resource')) return
  const d = S.sysStats
  const mem = d?.memory
  const disk = d?.disk

  if (mem?.ok && mem.totalBytes > 0) {
    resSetRing('res-mem-pct', 'res-mem-arc', (mem.availableBytes / mem.totalBytes) * 100)
    resSetText('res-mem-sub', `${fmtGB(mem.availableBytes)} / ${fmtGB(mem.totalBytes)}`)
  } else {
    resSetRing('res-mem-pct', 'res-mem-arc', NaN)
    resSetText('res-mem-sub', d ? '读取失败' : '-- / --')
  }

  const rootPath = String(disk?.path || d?.root || S.st?.root || '')
  const drive = String(disk?.drive || '').replace(/[\\/]+$/, '') || '--'
  const lastSeg = rootPath.split(/[\\/]/).filter(Boolean).pop() || ''
  if (disk?.ok && disk.totalBytes > 0) {
    resSetRing('res-disk-pct', 'res-disk-arc', (disk.freeBytes / disk.totalBytes) * 100)
    resSetText('res-disk-drive', drive)
    resSetText('res-disk-sub', `${fmtGB(disk.freeBytes)} / ${fmtGB(disk.totalBytes)}`)
  } else {
    resSetRing('res-disk-pct', 'res-disk-arc', NaN)
    resSetText('res-disk-drive', drive)
    resSetText('res-disk-sub', d ? '读取失败' : '-- / --')
  }
  if (d) resSetText('res-root', lastSeg ? `${drive} · ${lastSeg}` : (rootPath || '--'), rootPath || '')

  if (d?.cpu) {
    const model = d.cpu.model || '未知处理器'
    const pct = d.cpu.percent
    const pctTxt = pct == null ? '采样中…' : `${pct}%`
    const threadTxt = d.cpu.threads ? ` · ${d.cpu.threads} 线程` : ''
    resSetText('res-cpu', `${pctTxt} · ${model}`, `${model}${threadTxt}${pct == null ? '' : ` · 使用率 ${pct}%`}`)
  } else {
    resSetText('res-cpu', '正在读取…')
  }

  if (d?.gpu) {
    const g = d.gpu
    const gpuName = g.detected && g.name ? `${g.name}${g.integrated ? ' · 核显' : ''}` : '未识别到显卡'
    const pct = g.percent
    const pctTxt = typeof pct === 'number' && Number.isFinite(pct) ? `${Math.round(pct)}% · ` : ''
    resSetText('res-gpu', `${pctTxt}${gpuName}`, `${g.name || ''}${typeof pct === 'number' && Number.isFinite(pct) ? ` · 占用率 ${Math.round(pct)}%` : ''}`)
  } else {
    resSetText('res-gpu', '正在读取…')
  }

  if (d) {
    const totalBytes = mem?.ok ? mem.totalBytes : 0
    const javaMb = Number(S.st?.memoryInfo?.used ?? S.st?.autoMemory ?? 0)
    const totalTxt = totalBytes > 0 ? fmtGB(totalBytes) : '--'
    const javaTxt = javaMb > 0 ? ` · Java ${fmtMB(javaMb)}` : ''
    resSetText('res-mem', `${totalTxt}${javaTxt}`)
  }
}

async function loadSysStats() {
  if (S.page !== 'home' || document.hidden) return
  if (sysStatsInflight || typeof K.sysStats !== 'function') return
  sysStatsInflight = true
  try {
    const d = await K.sysStats()
    if (d) {
      S.sysStats = d
      paintSysStats()
    }
    // 首次调用只负责建立 CPU 采样基线，隔 0.8 秒补一次拿到真实占用率
    if (d?.cpu?.percent == null && !sysStatsQuickTimer && S.page === 'home' && !document.hidden) {
      sysStatsQuickTimer = setTimeout(() => {
        sysStatsQuickTimer = 0
        loadSysStats()
      }, 800)
    }
  } catch {
    // 资源监控失败保持上一次数据 / 占位，不弹 toast 打扰
  } finally {
    sysStatsInflight = false
  }
}

function sysStatsPollDelay() {
  // 低配模式：资源监控采样从 2.5s 放宽到 8s；游戏运行中性能模式放宽到 12s
  if (S.st?.config?.lowSpec === true) return 8000
  if (S.st?.running && S.st?.config?.gamePerfMode !== false) return 12000
  return 2500
}
function ensureSysStatsTimer() {
  if (sysStatsTimer) return
  const tick = () => {
    sysStatsTimer = 0
    if (S.page !== 'home') return
    if (!document.hidden) loadSysStats()
    ensureSysStatsTimer()
  }
  if (S.page === 'home') sysStatsTimer = setTimeout(tick, sysStatsPollDelay())
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.page === 'home') { loadSysStats(); ensureSysStatsTimer() }
  })
}

function currentAccount() {
  const st = S.st
  return st.accounts.find((a) => a.id === st.selectedAccountId) ?? st.accounts[0]
}
/** 账户头像：所有账户默认皮肤头部渲染图；微软正版账户可切换为自定义头像，离线账户只有皮肤头像 */
const skinFaceCache = new Map()
function paintSkinFaces(src, dataUrl) {
  document.querySelectorAll('.skin-pic').forEach((el) => {
    if (el.dataset.skinSrc !== src) return
    el.style.backgroundImage = `url("${dataUrl}")`
    el.style.backgroundSize = 'cover'
    el.style.backgroundPosition = 'center'
    el.classList.add('skin-face-ready')
  })
}
/** 把 64×64 皮肤贴图裁成「头正面 + 帽子层」渲染图（64×64 画布，像素风），不再直接铺整张平面图 */
function skinFaceUrl(src) {
  if (!src) return ''
  if (skinFaceCache.has(src)) return skinFaceCache.get(src) || ''
  skinFaceCache.set(src, '')
  const img = new Image()
  img.onload = () => {
    try {
      const w = img.naturalWidth || img.width
      const h = img.naturalHeight || img.height
      if (w < 16 || h < 16) { skinFaceCache.delete(src); return }
      const canvas = document.createElement('canvas')
      canvas.width = 64
      canvas.height = 64
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingEnabled = false
      ctx.clearRect(0, 0, 64, 64)
      ctx.drawImage(img, 8, 8, 8, 8, 0, 0, 64, 64)
      if (w >= 64 && h >= 64) ctx.drawImage(img, 40, 8, 8, 8, 0, 0, 64, 64)
      const dataUrl = canvas.toDataURL('image/png')
      skinFaceCache.set(src, dataUrl)
      paintSkinFaces(src, dataUrl)
    } catch {
      skinFaceCache.delete(src)
    }
  }
  img.onerror = () => { skinFaceCache.delete(src) }
  img.src = src
  return ''
}
function avatarHtml(acc, cls = 'avatar') {
  const av = acc?.avatar
  const letter = esc((acc?.name ?? '?').slice(0, 1).toUpperCase())
  if (acc && av) {
    const useCustom = acc.type === 'microsoft' && av.mode === 'custom' && av.custom
    if (useCustom) return `<div class="${cls} has-img custom-pic" style="background-image:url('${av.custom}');background-size:cover;background-position:center"></div>`
    if (av.skin) {
      const face = skinFaceUrl(av.skin)
      const style = face
        ? `background-image:url('${face}');background-size:cover;background-position:center`
        : `background-image:url('${av.skin}')`
      return `<div class="${cls} has-img skin-pic${face ? ' skin-face-ready' : ''}" data-skin-src="${esc(av.skin)}" style="${style}"></div>`
    }
  }
  return `<div class="${cls}">${letter}</div>`
}

let lastAvatarSyncAt = 0
let avatarSyncPromise = null
/** 启动/打开账户抽屉时向正版接口核对最新皮肤（自定义头像不受影响）；有变化才重绘 */
async function syncMicrosoftAvatars(force = false) {
  if (!K.avatarSync) return false
  if (avatarSyncPromise) return avatarSyncPromise
  if (force && Date.now() - lastAvatarSyncAt < 15000) return false
  lastAvatarSyncAt = Date.now()
  avatarSyncPromise = K.avatarSync(force).then(async (changed) => {
    if (changed) {
      await refreshState()
      try { applyTheme(S.st.config) } catch {}
      renderNav(); renderStatusbar(); renderDock(); render()
    }
    return changed
  }).finally(() => { avatarSyncPromise = null })
  return avatarSyncPromise
}

/* ---------------- 账户抽屉：叠放当前账号，点「切换账号」滑出抽屉，切换后自动收起 ---------------- */
let accDrawerKeyHandler = null
let accDrawerTimer = 0

function closeAccountDrawer(immediate = false) {
  if (accDrawerKeyHandler) { document.removeEventListener('keydown', accDrawerKeyHandler); accDrawerKeyHandler = null }
  if (accDrawerTimer) { clearTimeout(accDrawerTimer); accDrawerTimer = 0 }
  const root = document.getElementById('acc-drawer-root')
  if (!root) return
  const mask = root.querySelector('.acc-drawer-mask')
  if (immediate || !mask || !mask.classList.contains('open')) { root.innerHTML = ''; return }
  mask.classList.remove('open')
  accDrawerTimer = setTimeout(() => { root.innerHTML = ''; accDrawerTimer = 0 }, 230)
}

function openAccountDrawer(instant = false) {
  const root = document.getElementById('acc-drawer-root')
  const st = S.st
  if (!root || !st) return
  if (accDrawerTimer) { clearTimeout(accDrawerTimer); accDrawerTimer = 0 }
  const accounts = st.accounts || []
  const cur = currentAccount()
  root.innerHTML = `
    <div class="acc-drawer-mask" id="acc-drawer-mask">
      <div class="acc-drawer" role="dialog" aria-modal="true" aria-label="切换账号">
        <div class="acc-drawer-head">
          <div>
            <h3>切换账号</h3>
            <span class="hint">共 ${accounts.length} 个账户，点击账户即可切换并自动收起</span>
          </div>
          <button class="icon-btn modal-x" id="acc-drawer-close" type="button" title="关闭" aria-label="关闭">×</button>
        </div>
        <div class="acc-drawer-list">
          ${accounts.map((a) => {
            const active = a.id === cur?.id
            return `<div class="account-row acc-drawer-item ${active ? 'active' : ''}" data-drawer-pick="${esc(a.id)}" role="button" tabindex="0" aria-current="${active ? 'true' : 'false'}">
              ${avatarHtml(a, 'face')}
              <div class="who">
                <b>${esc(a.name)}</b>
                <span>微软账户 · ${esc(String(a.uuid || '').slice(0, 8))}…</span>
                ${a.type === 'microsoft' ? `<div class="avatar-ctl">
                  <div class="seg avatar-seg" title="头像显示方式">
                    <button type="button" data-drawer-avatar="skin" data-acc-id="${esc(a.id)}" aria-pressed="${a.avatar?.mode !== 'custom'}">皮肤头像</button>
                    <button type="button" data-drawer-avatar="custom" data-acc-id="${esc(a.id)}" aria-pressed="${a.avatar?.mode === 'custom'}">自定义头像</button>
                  </div>
                  <button type="button" class="avatar-pick-link" data-drawer-avatar-pick="${esc(a.id)}">${a.avatar?.hasCustom ? '更换图片' : '选择图片'}</button>
                </div>` : ''}
              </div>
              <div class="acts">
                ${active ? '<span class="chip current">当前</span>' : `<button class="btn sm primary acc-drawer-go" type="button" data-drawer-switch="${esc(a.id)}">点击切换</button>`}
                <button class="btn sm ghost acc-drawer-del" type="button" data-drawer-remove="${esc(a.id)}">删除</button>
              </div>
            </div>`
          }).join('')}
        </div>
        <div class="acc-drawer-foot">
          <button class="btn sm primary" id="acc-drawer-add-ms" type="button">微软登录</button>
        </div>
      </div>
    </div>`
  const mask = root.querySelector('#acc-drawer-mask')
  // 用 rAF 触发滑入过渡；窗口被遮挡/最小化时 rAF 可能被节流，追加一个定时器兜底，避免点了没反应
  const showMask = () => { if (mask.isConnected) mask.classList.add('open') }
  if (instant) showMask()
  else { requestAnimationFrame(showMask); setTimeout(showMask, 60) }
  const close = () => closeAccountDrawer()
  root.querySelector('#acc-drawer-close').onclick = close
  mask.addEventListener('click', (e) => { if (e.target === mask) close() })
  root.querySelector('#acc-drawer-add-ms').onclick = () => { closeAccountDrawer(true); document.querySelector('#add-ms')?.click() }
  root.querySelectorAll('[data-drawer-pick]').forEach((row) => {
    const pick = async () => {
      const id = row.dataset.drawerPick
      if (!id || id === cur?.id) { close(); return }
      try {
        await K.accountSelect(id)
        await refreshState()
        closeAccountDrawer()
        renderNav(); renderStatusbar(); renderDock(); render()
        const a = (S.st?.accounts || []).find((x) => x.id === id)
        toast('已切换到 ' + (a?.name || '账户'), 'ok')
      } catch (e) { toast(String(e?.message ?? e), 'err') }
    }
    row.onclick = (e) => { if (e.target.closest('button')) return; pick() }
    const switchBtn = row.querySelector('[data-drawer-switch]')
    if (switchBtn) switchBtn.onclick = (e) => { e.stopPropagation(); pick() }
    row.onkeydown = (e) => {
      if (e.target.closest('button')) return
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() }
    }
  })
  const pickCustomAvatar = async (targetId) => {
    const res = await K.avatarImport(targetId)
    if (!res) return false
    await refreshState(); render()
    if (document.querySelector('#acc-drawer-mask.open')) openAccountDrawer(true)
    toast('自定义头像已更新', 'ok')
    return true
  }
  root.querySelectorAll('[data-drawer-avatar]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation()
      try {
        const targetId = btn.dataset.accId
        const mode = btn.dataset.drawerAvatar
        const accNow = (S.st.accounts || []).find((x) => x.id === targetId)
        if (mode === 'custom' && !accNow?.avatar?.hasCustom) {
          await pickCustomAvatar(targetId)
          return
        }
        await K.avatarMode(targetId, mode)
        if (mode === 'skin' && !accNow?.avatar?.hasSkin && accNow?.type === 'microsoft') {
          try { await K.avatarSync?.(true) } catch {}
          lastAvatarSyncAt = Date.now()
        }
        await refreshState(); render()
        if (document.querySelector('#acc-drawer-mask.open')) openAccountDrawer(true)
      } catch (err) { toast(String(err?.message ?? err), 'err') }
    }
  })
  root.querySelectorAll('[data-drawer-avatar-pick]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation()
      try { await pickCustomAvatar(btn.dataset.drawerAvatarPick) }
      catch (err) { toast(String(err?.message ?? err), 'err') }
    }
  })
  root.querySelectorAll('[data-drawer-remove]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation()
      const id = btn.dataset.drawerRemove
      const a = (S.st.accounts || []).find((x) => x.id === id)
      if (!a) return
      modal({
        title: '删除账户',
        desc: `确定删除「${a.name}」这个账户吗？`,
        confirmText: '删除',
        danger: true,
        onConfirm: async () => {
          await K.accountRemove(id)
          await refreshState(); render()
          if ((S.st.accounts || []).length) openAccountDrawer(true)
          else closeAccountDrawer(true)
          toast('账户已删除', 'ok')
        },
      })
    }
  })
  // 打开抽屉时顺手核对一次正版皮肤（30 秒内不重复请求；换了皮肤后自动刷新头像与 3D 预览）
  if (K.avatarSync && Date.now() - lastAvatarSyncAt > 30000 && accounts.some((a) => a.type === 'microsoft')) {
    syncMicrosoftAvatars(true).then((changed) => {
      if (changed && document.querySelector('#acc-drawer-mask.open')) openAccountDrawer(true)
    }).catch(() => {})
  }
  if (accDrawerKeyHandler) document.removeEventListener('keydown', accDrawerKeyHandler)
  accDrawerKeyHandler = (e) => {
    if (e.key !== 'Escape') return
    if (document.querySelector('#modal-root .modal')) return
    e.stopPropagation()
    close()
  }
  document.addEventListener('keydown', accDrawerKeyHandler)
}
function currentVersion() {
  const st = S.st
  return st.versions.find((v) => v.id === st.selectedVersion) ?? null
}

/** 版本管理里正在查看的版本：优先点击选中的，找不到时回退到当前启动版本 */
function viewedVersion() {
  const st = S.st
  const versions = st?.versions ?? []
  const picked = S.viewVersion ? versions.find((v) => v.id === S.viewVersion) : null
  if (picked) return picked
  return currentVersion() ?? versions[0] ?? null
}

/** 当前实例对应的基础 Minecraft 版本（如 1.20.1-fabric-0.20.1 → 1.20.1），Modrinth 过滤必须用它 */
function currentMcVersion() {
  const v = currentVersion()
  return v?.mcVersion || S.st?.selectedVersion || ''
}

/** 解析某版本实际会用到的 Java（与 kernel/java.mjs resolveJavaFor 规则一致）：绑定 → 全局手动 → 自动匹配 */
function resolveJavaForUi(v) {
  const java = S.st?.java ?? {}
  const list = java.list ?? []
  const need = Number(v?.javaMajor) || Number(java.recommended) || 21
  const norm = (p) => String(p ?? '').replace(/\//g, '\\').toLowerCase()
  const find = (p) => list.find((j) => norm(j.path) === norm(p))
  const compatible = (j) => !!j && (need === 8 ? j.major === 8 : j.major >= need) && !(need >= 17 && j.bits === 32)
  const bound = (java.bindings ?? {})[v?.id]
  if (bound) {
    const hit = find(bound)
    const ok = compatible(hit)
    return { need, ok, label: hit ? `${hit.label}（已绑定）` : '未配置 · 绑定的 Java 不可用' }
  }
  const usable = list.filter((j) => j.major && !(need >= 17 && j.bits === 32))
  const exact = usable.filter((j) => j.major === need)
  if (exact.length) {
    const pick = exact.find((j) => j.source === '内置') ?? exact.find((j) => j.bits !== 32) ?? exact[0]
    return { need, ok: true, label: `${pick.label}（自动匹配）` }
  }
  const newer = need >= 17 ? usable.filter((j) => j.major > need).sort((a, b) => a.major - b.major)[0] : null
  if (newer) return { need, ok: true, label: `${newer.label}（自动匹配）` }
  return { need, ok: false, label: '未配置 / 启动时将自动选择' }
}

const MOD_LOADERS = ['fabric', 'quilt', 'forge', 'neoforge']
const isModLoader = (l) => MOD_LOADERS.includes(String(l || '').toLowerCase())

/* ---------------- 推荐模组（本地配置） ---------------- */
const REC_COMPAT_TTL = 10 * 60 * 1000
function recCompatKey(mc, loader) { return `${String(mc || '').trim()}|${String(loader || '').toLowerCase()}` }
function recCompatMap(mc, loader) {
  if (!mc || !S.recCompat) return null
  const e = S.recCompat[recCompatKey(mc, loader)]
  if (!e || Date.now() - e.at > REC_COMPAT_TTL) return null
  return e.map
}
async function ensureRecCompat(mc, loader) {
  const mcv = String(mc || '').trim()
  const l = String(loader || '').toLowerCase()
  if (!mcv || !isModLoader(l) || typeof K.recCompatCheck !== 'function') return null
  const cached = recCompatMap(mcv, l)
  if (cached) return (S.recCompat?.[recCompatKey(mcv, l)]?.error ? null : cached)
  const key = recCompatKey(mcv, l)
  ;(S.recCompatLoading ??= {})
  if (S.recCompatLoading[key]) return S.recCompatLoading[key]
  const p = (async () => {
    try {
      const r = await K.recCompatCheck({ mcVersion: mcv, loader: l })
      const map = {}
      for (const it of r?.items ?? []) map[it.key] = { status: it.status || 'error', reason: it.reason || '', version: it.version || '' }
      ;(S.recCompat ??= {})[key] = { at: Date.now(), map }
      return map
    } catch {
      ;(S.recCompat ??= {})[key] = { at: Date.now(), map: {}, error: true }
      return null
    } finally {
      delete S.recCompatLoading[key]
    }
  })()
  S.recCompatLoading[key] = p
  return p
}
function recGroupsForLoader(loader, mc = '') {
  const groups = S.recConfig?.groups ?? []
  const compat = mc ? recCompatMap(mc, loader) : null
  return groups.map((g) => ({
    ...g,
    items: (g.items ?? []).filter((it) => (it.loaders ?? []).includes(loader) && (!compat || compat[it.key]?.status !== 'incompatible')),
  })).filter((g) => g.items.length)
}

function recGroupTip(groupId, loader, mc = '') {
  const groups = loader ? recGroupsForLoader(loader, mc) : (S.recConfig?.groups ?? [])
  const g = groups.find((x) => x.id === groupId)
  const lead = {
    performance: '性能优化：提升帧率、减少卡顿和加载时间。包含 ',
    experience: '基础体验：让查配方、看地图和看方块信息更方便。包含 ',
    shader: '光影加载器：用于加载光影包（Fabric/Quilt 用 Iris，Forge/NeoForge 用 Oculus）。包含 ',
  }[groupId] || ''
  if (!g) return lead ? lead + '已安装或冲突项会自动跳过。' : ''
  const seen = new Set()
  const names = []
  for (const it of g.items) {
    if (it.choiceGroup) {
      if (seen.has(it.choiceGroup)) continue
      seen.add(it.choiceGroup)
      const opts = g.items.filter((x) => x.choiceGroup === it.choiceGroup).map((x) => String(x.title || x.key).replace(/（.*?）/g, ''))
      const def = g.items.find((x) => x.choiceGroup === it.choiceGroup && x.defaultChoice) || it
      const defName = String(def.title || def.key).replace(/（.*?）/g, '')
      const pickHint = opts.length > 1 ? `${opts.length === 2 ? '二' : opts.length === 3 ? '三' : String(opts.length)}选一，` : ''
      names.push(`物品配方查询（${opts.join(' / ')} ${pickHint}默认 ${defName}）`)
    } else {
      names.push(it.title || it.key)
    }
  }
  const extra = groupId === 'performance'
    ? '；已安装、重复或与 OptiFine 冲突的模组会自动跳过。'
    : groupId === 'shader'
      ? '；和 OptiFine 冲突时会自动跳过，已有 Iris/Oculus 不重复安装。'
      : '；配方查询类只装一个，已有同类模组会自动跳过。'
  return `${lead}${names.join('、')}${extra}`
}

function defaultRecSel(loader, mc = '') {
  const rec = { groups: {}, items: {}, choices: {} }
  const groups = recGroupsForLoader(loader, mc)
  for (const g of groups) {
    rec.groups[g.id] = g.default !== false
    for (const it of g.items) {
      if (it.choiceGroup) {
        if (it.defaultChoice && rec.choices[it.choiceGroup] == null) rec.choices[it.choiceGroup] = it.key
      } else {
        rec.items[it.key] = it.default !== false
      }
    }
  }
  for (const g of groups) {
    for (const it of g.items) {
      if (it.choiceGroup && rec.choices[it.choiceGroup] == null) rec.choices[it.choiceGroup] = it.key
    }
  }
  return rec
}

function recSelectedKeys(pl) {
  if (!pl?.rec) return []
  const keys = []
  for (const g of recGroupsForLoader(pl.loader, pl.mc)) {
    if (!pl.rec.groups[g.id]) continue
    for (const it of g.items) {
      if (it.choiceGroup) {
        if (pl.rec.choices[it.choiceGroup] === it.key) keys.push(it.key)
      } else if (pl.rec.items[it.key] !== false) {
        keys.push(it.key)
      }
    }
  }
  return keys
}

function recSelectedTitles(pl) {
  const keys = recSelectedKeys(pl)
  const map = new Map()
  for (const g of recGroupsForLoader(pl.loader, pl.mc)) for (const it of g.items) map.set(it.key, it.title)
  return keys.map((k) => map.get(k) || k)
}

/* ---------------- 在线资源筛选状态 ---------------- */
function ensureMr() {
  if (!S.mr) {
    S.mr = {
      q: '', type: 'mod', loaderOverride: '', autoKey: '', allVersions: false, searched: false,
      results: [], total: 0, loading: false, err: '', installing: {}, applied: null, emptyKind: '', reqSeq: 0,
      sort: 'relevance', loadingMore: false, moreErr: '', translated: [], searchQuery: '',
    }
  }
  const mr = S.mr
  const curLoader = String(currentVersion()?.loader || 'vanilla').toLowerCase()
  const key = `${S.st?.selectedVersion ?? ''}|${curLoader}`
  if (mr.autoKey !== key) {
    mr.autoKey = key
    mr.loaderOverride = ''
    mr.results = []
    mr.total = 0
    mr.applied = null
    mr.err = ''
    mr.emptyKind = ''
    mr.searched = false
    mr.loadingMore = false
    mr.moreErr = ''
    mr.translated = []
    mr.searchQuery = ''
  }
  if (typeof mr.allVersions !== 'boolean') mr.allVersions = false
  if (typeof mr.searched !== 'boolean') mr.searched = false
  if (!['relevance', 'downloads', 'follows', 'newest', 'updated'].includes(mr.sort)) mr.sort = 'relevance'
  if (typeof mr.loadingMore !== 'boolean') mr.loadingMore = false
  if (typeof mr.moreErr !== 'string') mr.moreErr = ''
  if (!Array.isArray(mr.translated)) mr.translated = []
  if (typeof mr.searchQuery !== 'string') mr.searchQuery = ''
  if (!mr.installing) mr.installing = {}
  return mr
}

function curLoaderKey() {
  return String(currentVersion()?.loader || 'vanilla').toLowerCase()
}

function mrEffectiveLoader(mr) {
  if (mr.loaderOverride) return mr.loaderOverride
  const cur = curLoaderKey()
  return isModLoader(cur) ? cur : ''
}

function hitCompatIssues(h, mr, effLoader) {
  const issues = []
  const ver = currentMcVersion()
  const curLoader = curLoaderKey()
  const cats = (h.categories ?? []).map((c) => String(c).toLowerCase())
  if (mr.type === 'mod' || mr.type === 'modpack') {
    if (!effLoader) issues.push('当前版本没有加载器')
    else {
      const loaderOk = cats.includes(effLoader) || (effLoader === 'quilt' && cats.includes('fabric'))
      if (!loaderOk) issues.push(`加载器不匹配（需要 ${effLoader}）`)
      if (!isModLoader(curLoader)) issues.push('当前实例是原版，需要先装加载器')
      else if (effLoader !== curLoader) issues.push(`与当前实例加载器 ${curLoader} 不一致`)
    }
  }
  if (ver && (h.versions ?? []).length && !h.versions.includes(ver)) issues.push(`不兼容当前版本 ${ver}`)
  return issues
}

function nav(page) {
  closeAccountDrawer(true)
  if (page === 'accounts') page = 'home'
  if (page === 'settings') S.javaDeckOpen = false
  S.page = page
  renderNav()
  render()
  const pane = $('#pane')
  if (pane) pane.scrollTop = 0
  // 回到「模组 → 在线资源」时自动按当前条件刷新一次
  if (page === 'mods') {
    loadModScan(false)
    loadUpdates(true)
    if ((S.modsTab ?? 'mod') === 'online') autoMrRefresh()
  }
  if (page === 'saves') {
    refreshState().then(() => { if (S.page === 'saves') render() }).catch(() => {})
  }
  if (page === 'multiplayer') loadServerPings(false)
  if (page === 'screenshots') loadScreenshots(true)
  if (page === 'download' && S.tab === 'remote' && !S.remote && !S.remoteLoading) loadRemote()
  if (page === 'home') { ensureSysStatsTimer(); loadSysStats() }
}
function jumpFromEl(el) {
  const ds = el.dataset
  if (ds.goTab) S.tab = ds.goTab
  nav(ds.go)
  if (ds.goAnchor) {
    const target = document.getElementById(ds.goAnchor)
    if (target) target.scrollIntoView({ block: 'start' })
  }
  // 跳转后直接打开对应弹窗，省掉「进页面再点一次」
  if (ds.goThen === 'add-server') openAddServer()
}
window.__goto = (p) => nav(p)

/* ---------------- 侧栏 ---------------- */
const NAV = [
  { id: 'home', label: '主页', icon: '<path d="M4 11l8-7 8 7v9H4z"/>' },
  { id: 'download', label: '下载', icon: '<path d="M12 3v11M7 9l5 5 5-5M4 20h16"/>' },
  { id: 'multiplayer', label: '联机', icon: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/>' },
  { id: 'mods', label: '模组', icon: '<path d="M12 2l9 5v10l-9 5-9-5V7l9-5zM12 22V12M3 7l9 5 9-5"/>' },
  { id: 'saves', label: '存档', icon: '<path d="M4 6h6l2 2h8v11H4z"/>' },
  { id: 'screenshots', label: '截图', icon: '<path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/>' },
  { id: 'settings', label: '设置', icon: '<circle cx="12" cy="12" r="3.2"/><path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"/>' },
  { id: 'personalize', label: '个性化', icon: '<path d="M12 3a9 9 0 100 18c1.4 0 2-.9 2-1.8 0-1.6-1.8-1.6-1.8-3 0-1 .8-1.8 1.8-1.8h1.6A3.4 3.4 0 0021 11 8.8 8.8 0 0012 3z"/><circle cx="8" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="12" cy="7.6" r="1.1" fill="currentColor" stroke="none"/><circle cx="16" cy="10" r="1.1" fill="currentColor" stroke="none"/>' },
  { id: 'guide', label: '新手教程', icon: '<path d="M3 5.5c3-1.2 6-1.2 9 .5 3-1.7 6-1.7 9-.5v13c-3-1.2-6-1.2-9 .5-3-1.7-6-1.7-9-.5z"/><path d="M12 6v13"/>' },
  { id: 'files', label: '目录与日志', icon: '<path d="M4 7a2 2 0 012-2h3.6l2 2H18a2 2 0 012 2v8a2 2 0 01-2 2H6a2 2 0 01-2-2z"/><path d="M8 13h8M8 16h5"/>' },
]

const NAV_HIDEABLE = ['download', 'multiplayer', 'mods', 'saves', 'screenshots', 'personalize', 'guide', 'files']
const NAV_FIXED = ['home', 'settings']
const GAME_PRIORITY_LABELS = { normal: '正常', belowNormal: '低于正常', aboveNormal: '高于正常', high: '高' }

function navVisibleIds(st = S.st) {
  const cfg = st?.config ?? {}
  const hidden = new Set(Array.isArray(cfg.hiddenNav) ? cfg.hiddenNav : [])
  const beginner = cfg.beginnerMode !== false
  return new Set(NAV.filter((n) => !NAV_HIDEABLE.includes(n.id) || !hidden.has(n.id) || (n.id === 'guide' && beginner)).map((n) => n.id))
}

function renderNav() {
  const st = S.st
  if (!st) return
  const counts = {
    download: st.versions.length,
    multiplayer: (st.servers ?? []).length,
    mods: st.mods.filter((m) => m.enabled).length,
    saves: st.saves.length,
    screenshots: Number(S.gallery?.vid === st.selectedVersion ? S.gallery.items.length : 0) || 0,
  }
  const visible = navVisibleIds(st)
  $('#nav').innerHTML = NAV.filter((n) => visible.has(n.id)).map((n) => `
    <button class="nav-item" data-page="${n.id}" aria-selected="${S.page === n.id}">
      <svg viewBox="0 0 24 24">${n.icon}</svg>
      <span class="label">${n.label}</span>
      ${counts[n.id] ? `<span class="count">${counts[n.id]}</span>` : ''}
    </button>`).join('')
  $$('.nav-item').forEach((b) => (b.onclick = () => nav(b.dataset.page)))

  const railVer = currentVersion()
  const railJava = railVer ? resolveJavaForUi(railVer) : null
  const railJavaOk = railJava ? railJava.ok : st.java.list.length > 0
  const dot = $('#rail-dot')
  dot.className = 'dot ' + (railJavaOk ? 'ok' : 'warn')
  $('#rail-version').textContent = (railJavaOk ? 'Java 就绪' : 'Java 未配置') + ' · DLW 0.2.0'
  translateDom($('#nav'))
}

/* ---------------- 状态栏 ---------------- */
function renderStatusbar() {
  const st = S.st
  if (!st) return
  const v = currentVersion()
  const running = st.running
  const javaRes = v ? resolveJavaForUi(v) : null
  const javaLabel = javaRes ? javaRes.label : (st.java.list[0]?.label ?? '')
  const javaOk = javaRes ? javaRes.ok : st.java.list.length > 0
  const tail = st.root.split('\\').slice(-2).join('\\')
  $('#statusbar').innerHTML = `
    <div class="item clickable" data-go="download" data-go-tab="installed"><b>${v ? esc(v.id) : '未选择版本'}</b></div>
    <div class="item clickable" data-go="settings" data-go-anchor="set-java" title="点击查看 Java 设置"><span class="dot ${javaOk ? 'ok' : 'warn'}"></span>${javaLabel ? esc(javaLabel) : 'Java 未配置'}</div>
    <div class="item clickable" data-go="settings" data-go-anchor="set-memory" title="点击查看内存设置"><b>内存</b> ${fmtMB(st.autoMemory)}</div>
    <div class="item clickable" data-go="settings" data-go-anchor="set-game" title="点击查看游戏设置"><b>分辨率</b> ${st.config.fullscreen ? '全屏' : `${st.config.width}×${st.config.height}`}</div>
    <div class="item clickable" data-open-root title="点击打开游戏目录"><b>目录</b> ${esc(tail)}</div>
    <div class="spacer"></div>
    <div class="item clickable task-center-btn" id="task-center-open" title="打开下载任务中心：查看排队/进行中/历史任务，支持暂停、继续、取消、重试">
      <span class="dot ${taskActiveCount() ? 'ok' : ''}"></span><b>任务中心</b>${taskActiveCount() ? `<span class="task-count">${taskActiveCount()}</span>` : ''}
    </div>
    <div class="item state ${running ? 'run' : ''}"><span class="dot ${running ? 'ok' : ''}"></span>${running ? `运行中 · ${esc(running.version)}${running.server ? ' → ' + esc(running.server) : ''}` : '待机中'}</div>`
  $$('#statusbar [data-go]').forEach((el) => (el.onclick = () => jumpFromEl(el)))
  $$('#statusbar [data-open-root]').forEach((el) => (el.onclick = () => K.open('root')))
  const tBtn = $('#task-center-open')
  if (tBtn) tBtn.onclick = () => openTaskCenter()
}

/* ---------------- 下载任务中心 ---------------- */
function taskActiveCount() {
  return (S.tasks || []).filter((t) => t.status === 'running' || t.status === 'queued').length
}
function taskStatusLabel(t) {
  return ({ running: '进行中', queued: '排队中', paused: '已暂停', success: '已完成', error: '失败', cancelled: '已取消', interrupted: '已中断' })[t.status] || t.status
}
function taskActionsHtml(t) {
  const acts = []
  if (t.status === 'running') acts.push(['cancel', '取消', 'danger'])
  if (t.canPause || t.status === 'queued') acts.push(['pause', '暂停', 'ghost'])
  if (t.canResume || t.status === 'paused') acts.push(['resume', '继续', 'primary'])
  if (t.canRetry) acts.push(['retry', '重试', 'primary'])
  return acts.map(([act, label, cls]) => `<button class="btn sm ${cls}" data-task-act="${act}" data-task-id="${esc(t.id)}">${label}</button>`).join('')
}
function taskRowHtml(t) {
  const pct = Number.isFinite(t.percent) ? Math.max(0, Math.min(100, t.percent)) : null
  const active = t.status === 'running' || t.status === 'queued' || t.status === 'paused'
  const time = t.endedAt ? fmtDateTime(t.endedAt) : fmtDateTime(t.createdAt)
  return `<div class="task-row status-${esc(t.status)}">
    <div class="task-main">
      <div class="task-head"><b>${esc(t.title)}</b><span class="chip ${t.status === 'success' ? 'ok' : (t.status === 'error' || t.status === 'interrupted') ? 'bad' : ''}">${taskStatusLabel(t)}</span>${t.percent != null && active ? `<span class="task-pct">${pct}%</span>` : ''}</div>
      <div class="meta">${esc(t.message || '')}${t.detail ? ` · ${esc(t.detail)}` : ''} · ${esc(time)}</div>
      ${active ? `<div class="progress task-progress"><div class="progress-fill" style="width:${pct == null ? 0 : pct}%"></div></div>` : ''}
      ${t.summary ? `<div class="meta task-summary">${esc(t.summary)}</div>` : ''}
      ${t.error && t.status !== 'cancelled' ? `<div class="meta task-err">${esc(t.error)}</div>` : ''}
    </div>
    <div class="task-acts">${taskActionsHtml(t)}</div>
  </div>`
}
function openTaskCenter() {
  const root = $('#modal-root')
  const close = () => { clearModalEsc(); S._taskDraw = null; S.taskCenterOpen = false; root.innerHTML = '' }
  const draw = () => {
    const list = S.tasks || []
    const active = list.filter((t) => t.status === 'running' || t.status === 'queued' || t.status === 'paused' || t.status === 'interrupted')
    const history = list.filter((t) => !active.includes(t))
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal modal-wide">
          <div class="modal-head"><h3>下载任务中心</h3><button class="icon-btn modal-x" id="task-x" type="button" title="关闭" aria-label="关闭">×</button></div>
          <p>安装版本、补装加载器、在线资源、整合包导入、批量更新等下载任务都会进入统一队列（同一时间只执行一个，避免抢占带宽和文件锁）。切到别的页面后任务仍在后台继续；排队中的任务可暂停/继续，失败或中断的任务可重试。</p>
          <div class="task-list">
            ${active.length ? active.map(taskRowHtml).join('') : `<div class="empty" style="padding:16px 0"><b>当前没有进行中的任务</b><span>开始安装版本、安装资源或导入整合包后，任务会出现在这里。</span></div>`}
          </div>
          ${history.length ? `<div class="task-history-head"><b>最近历史</b><button class="btn sm ghost" id="task-clear">清空已完成</button></div><div class="task-list task-history">${history.slice(0, 15).map(taskRowHtml).join('')}</div>` : ''}
          <div class="acts"><button class="btn primary" id="modal-ok">关闭</button></div>
        </div>
      </div>`
    root.querySelector('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) close() })
    root.querySelector('#modal-ok').onclick = close
    root.querySelector('#task-x').onclick = close
    const clearBtn = root.querySelector('#task-clear')
    if (clearBtn) clearBtn.onclick = async () => {
      try { S.tasks = await K.taskClear(); draw(); renderStatusbar(); toast('已清空已完成任务', 'ok') }
      catch (e) { toast('清空失败：' + errText(e), 'err') }
    }
    $$('[data-task-act]', root).forEach((btn) => (btn.onclick = async () => {
      const id = btn.dataset.taskId, act = btn.dataset.taskAct
      btn.disabled = true
      try {
        if (act === 'pause') await K.taskPause(id)
        else if (act === 'resume') await K.taskResume(id)
        else if (act === 'cancel') await K.taskCancel(id)
        else if (act === 'retry') { await K.taskRetry(id); toast('已重新加入任务队列', 'ok') }
        S.tasks = await K.tasks()
        renderStatusbar()
        draw()
      } catch (e) {
        toast('任务操作失败：' + errText(e), 'err')
        btn.disabled = false
        try { S.tasks = await K.tasks(); draw() } catch {}
      }
    }))
  }
  S.taskCenterOpen = true
  S._taskDraw = draw
  bindModalEsc(close)
  draw()
}

/* ---------------- 游戏进程浮层 ---------------- */
function elapsedText(startedAt) {
  const s = Math.max(0, Math.floor((S.now - startedAt) / 1000))
  const m = Math.floor(s / 60)
  const r = s % 60
  return m ? `${m} 分 ${String(r).padStart(2, '0')} 秒` : `${r} 秒`
}
function sessionDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? `${h} 小时 ${m} 分` : (m ? `${m} 分 ${r} 秒` : `${r} 秒`)
}
function showSessionSummary(s) {
  if (!s) return
  const stopped = !!s.stoppedByUser
  const crashed = !stopped && !!s.crashed
  const statusTxt = stopped ? '手动停止游戏' : crashed ? '异常退出' : '正常退出'
  const statusCls = stopped ? '' : crashed ? 'bad' : 'ok'
  const rows = [
    ['游玩时长', sessionDuration(s.playedSec)],
    ['退出状态', statusTxt],
    ['退出码', s.exitCode === null || s.exitCode === undefined ? '—' : String(s.exitCode)],
    ['错误日志', `${s.errorLines ?? 0} 行`],
    ['新增截图', `${s.screenshotsAdded ?? 0} 张`],
    ['自动备份存档', s.saveBackupError ? `失败：${esc(s.saveBackupError)}` : `${s.saveBackups ?? 0} 个`],
  ]
  modal({
    title: '本次游戏会话',
    desc: `<div class="sess-summary">
      <div class="sess-sum-top"><span class="chip ${statusCls}">${statusTxt}</span><b>${esc(s.versionId || '')}</b></div>
      <div class="sess-sum-grid">${rows.map(([k, v]) => `<div class="sess-sum-item"><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      ${s.crashMatches?.length ? `<div class="sess-err">命中 ${s.crashMatches.length} 条崩溃特征：${s.crashMatches.map((m) => esc(m.title)).join('、')}</div>` : ''}
    </div>`,
    confirmText: '查看日志',
    altText: '生成求助包',
    cancelText: '关闭',
    onConfirm: () => openCrashLogs(null),
    onAlt: () => makeSupportBundle(),
  })
}

function renderDock() {
  const st = S.st
  const dock = $('#process-dock')
  if (!st?.running) { dock.innerHTML = ''; return }
  dock.innerHTML = `<div class="dock">
      <div class="dock-head"><span class="dot ok"></span><b>游戏进程（1）</b><button class="x" id="dock-hide">×</button></div>
      <div class="dock-row">
        <div class="row" style="padding:0;background:transparent;border:none">
          <div class="ico green"><svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg></div>
          <div class="grow"><div class="name">${esc(st.running.version)}</div><div class="sub" id="dock-time">运行 ${elapsedText(st.running.startedAt)}</div></div>
        </div>
        <button class="btn sm danger" id="dock-stop">关闭</button>
      </div>
    </div>`
  $('#dock-stop').onclick = () => stopGame()
  $('#dock-hide').onclick = () => { dock.innerHTML = '' }
}

setInterval(() => {
  S.now = Date.now()
  const el = $('#dock-time')
  if (el && S.st?.running) el.textContent = '运行 ' + elapsedText(S.st.running.startedAt)
  if (S.busy === 'install') paintInstallHud()
}, 1000)

/* ---------------- 皮肤 3D 预览（canvas 真 3D 渲染） ---------------- */
// 旧 CSS 盒子渲染保留作常量不再使用；skinFigure 改为输出 canvas 占位节点
const SKIN_PARTS = [
  { w: 8, h: 8, d: 8, x: 0, y: -100, uv: { front: [8, 8], back: [24, 8], right: [0, 8], left: [16, 8], top: [8, 0], bottom: [16, 0] } },
  { w: 8, h: 12, d: 4, x: 0, y: 0, uv: { front: [20, 20], back: [32, 20], right: [16, 20], left: [28, 20], top: [20, 16], bottom: [28, 16] } },
  { w: 4, h: 12, d: 4, x: -60, y: 0, uv: { front: [44, 20], back: [52, 20], right: [40, 20], left: [48, 20], top: [44, 16], bottom: [48, 16] } },
  { w: 4, h: 12, d: 4, x: 60, y: 0, uv: { front: [36, 52], back: [44, 52], right: [32, 52], left: [40, 52], top: [36, 48], bottom: [40, 48] } },
  { w: 4, h: 12, d: 4, x: -20, y: 120, uv: { front: [4, 20], back: [12, 20], right: [0, 20], left: [8, 20], top: [4, 16], bottom: [8, 16] } },
  { w: 4, h: 12, d: 4, x: 20, y: 120, uv: { front: [20, 52], back: [28, 52], right: [16, 52], left: [24, 52], top: [20, 48], bottom: [24, 48] } },
]
const SKIN_PX = 10 // 每个皮肤像素 = 10px

function skinFigure(url, capeUrl) {
  // url 由 startSkinLoop 从 S.st.skin 读取；这里只放 canvas 节点（披风地址通过 data-cape 带过去）
  return `<canvas class="sk-canvas" id="sk-canvas" data-skin="${esc(url)}" data-cape="${esc(capeUrl || '')}" style="width:100%;height:100%;display:block;touch-action:none"></canvas>`
}

let skRAF = 0
let skInstance = null
function startSkinLoop() {
  const canvas = $('#sk-canvas')
  if (!canvas) return
  // 换肤 / 换披风 / 换页：销毁旧实例重建
  const url = canvas.dataset.skin || S.st?.skin?.url || ''
  const capeUrl = canvas.dataset.cape || ''
  if (skInstance) {
    if (skInstance.canvas === canvas && skInstance._skinUrl === url && skInstance._capeUrl === capeUrl) { skInstance.start(); return }
    skInstance.destroy()
    skInstance = null
  }
  const s3d = new Skin3D(canvas)
  s3d._skinUrl = url
  s3d._capeUrl = capeUrl
  skInstance = s3d
  // 恢复上次拖拽视角（若有）
  if (S.skinView) { s3d.yaw = (S.skinView.y ?? -24) * Math.PI / 180; s3d.pitch = (S.skinView.x ?? 0) * Math.PI / 180 }
  s3d.setSkin(url).then(() => s3d.setCape(capeUrl)).then(() => s3d.start()).catch(() => {})
  // 把 canvas 的视角变化同步回 S.skinView，翻页回来保持朝向
  canvas.addEventListener('pointerup', () => {
    S.skinView = { x: s3d.pitch * 180 / Math.PI, y: s3d.yaw * 180 / Math.PI, drag: false }
  })
}

/** 弹窗里的 3D 预览（正版才有）：跟首页那个 canvas 各用各的实例 */
let skModal = null
function startModalSkin() {
  const canvas = $('#sk-modal-canvas')
  if (!canvas) {
    if (skModal) { skModal.destroy(); skModal = null }
    return
  }
  const url = canvas.dataset.skin || ''
  const capeUrl = canvas.dataset.cape || ''
  if (skModal && skModal.canvas !== canvas) { skModal.destroy(); skModal = null }
  if (skModal && skModal._skinUrl === url && skModal._capeUrl === capeUrl) { skModal.start(); return }
  if (!skModal) {
    const inst = new Skin3D(canvas)
    skModal = inst
    // 弹窗起始角度略偏，能同时看到正面和一点侧面，披风转一下就能看清
    const v = S.skinModalView || S.skinView
    inst.yaw = (v?.y ?? 24) * Math.PI / 180
    inst.pitch = (v?.x ?? 0) * Math.PI / 180
    // 记住弹窗里转到的角度：切换披风后重渲染不会把视角弹回原点
    canvas.addEventListener('pointerup', () => {
      S.skinModalView = { x: inst.pitch * 180 / Math.PI, y: inst.yaw * 180 / Math.PI }
    })
  }
  skModal._skinUrl = url
  skModal._capeUrl = capeUrl
  skModal.setSkin(url).then(() => skModal.setCape(capeUrl)).then(() => skModal.start()).catch(() => {})
}

function skinModalHtml() {
  if (!S.skinOpen) return ''
  const st = S.st
  const acc = currentAccount()
  const skin = st.skin
  const isMs = acc?.type === 'microsoft'
  const statusText = skin.source === 'premium'
    ? `正版皮肤${skin.premiumName ? ' · ' + esc(skin.premiumName) : ''}`
    : ((skin.source === 'custom' || skin.imported)
      ? `自定义皮肤${skin.imported && skin.premiumName ? ' · ' + esc(skin.premiumName) : ''}`
      : '默认皮肤')
  const lookupName = isMs ? (skin.imported ? (acc?.premiumSkin?.name || '') : '') : (skin.premiumName || acc?.premiumSkin?.name || '')
  // 正版账户的 premiumName 平时就是自己名字，只有预览了别人时才和名字不同
  const foreignPreview = isMs && !!skin.premiumName && skin.premiumName !== (acc?.name || '')
  const canReset = isMs ? (skin.imported || foreignPreview) : (skin.source === 'premium' || skin.source === 'custom')

  /* 未登录占位：此提交版仅支持 Microsoft 正版账户，正常登录后不会进入下面分支 */
  if (!isMs) {
    return `<div class="modal-mask skin-mask">
    <div class="modal skin-modal">
      <div class="pending-head">
        <div class="grow">
          <h3>更换皮肤</h3>
          <p>${esc(acc?.name ?? '未登录')} · 当前：${statusText}</p>
        </div>
        <button class="icon-btn" id="skin-cancel" title="关闭">×</button>
      </div>
      <div class="skin-dlg-section">
        <div class="skin-dlg-title"><b>本地 PNG</b><span class="hint">64×64 或 64×32，小于 2MB</span></div>
        <div class="skin-dlg-actions">
          <button class="btn sm primary" id="skin-import" ${acc ? '' : 'disabled'}>导入 PNG</button>
          <button class="btn sm ghost" id="skin-reset" ${canReset ? '' : 'disabled'}>恢复默认</button>
        </div>
      </div>
      <div class="skin-dlg-section">
        <div class="skin-dlg-title"><b>正版玩家皮肤</b><span class="hint">输入正版玩家名拉取皮肤，并渲染为头像</span></div>
        <div class="sk-premium-row">
          <input class="field" id="premium-skin-name" type="text" maxlength="16" placeholder="例如 Notch" value="${esc(lookupName)}" spellcheck="false" autocomplete="off">
          <button class="btn sm primary" id="premium-skin-get">使用正版皮肤</button>
        </div>
      </div>
      <div class="hint sk-dlg-note">请先登录 Microsoft 正版账户；登录后可在「更换外观」里同步正版皮肤与披风。</div>
      <div class="skin-dlg-foot"><button class="btn sm" id="skin-done">完成</button></div>
    </div>
  </div>`
  }

  /* 正版账户：皮肤 + 披风合并成一个「更换外观」入口 */
  const capes = skin.capes || []
  const activeCape = capes.find((c) => c.active) || null
  const busy = !!S.capeBusy
  const clearing = S.capeBusy === '__clear__'
  const capeCards = capes.length
    ? capes.map((c) => {
      const switching = S.capeBusy === c.id
      return `<button class="cape-card${c.active ? ' on' : ''}" data-cape-apply="${esc(c.id)}" ${c.active || busy ? 'disabled' : ''}>
          <span class="cape-thumb"><img src="${esc(c.url)}" alt="" loading="lazy"></span>
          <span class="cape-name">${esc(c.alias || '未命名披风')}</span>
          ${switching ? '<span class="cape-badge">切换中…</span>' : (clearing && c.active) ? '<span class="cape-badge">脱下中…</span>' : c.active ? '<span class="cape-badge">正在使用</span>' : '<span class="cape-badge ghost">点击切换</span>'}
        </button>`
    }).join('')
    : '<div class="cape-empty">这个账号目前没有可用披风。Mojang 只给部分活动/迁移账号发放披风，没有的话这里就是空的。</div>'
  return `<div class="modal-mask skin-mask">
    <div class="modal skin-modal wide">
      <div class="pending-head">
        <div class="grow">
          <h3>更换外观</h3>
          <p>${esc(acc?.name ?? '未登录')} · 微软账户 · 当前：${statusText}</p>
        </div>
        <button class="icon-btn" id="skin-cancel" title="关闭">×</button>
      </div>
      <div class="skin-appear">
        <div class="sk-stage sm"><canvas class="sk-canvas" id="sk-modal-canvas" data-skin="${esc(skin.url)}" data-cape="${esc(skin.cape?.url || '')}" style="width:100%;height:100%;display:block"></canvas></div>
        <div class="sk-appear-info">
          <div class="sk-line"><span>皮肤</span><b>${statusText}</b></div>
          <div class="sk-line"><span>披风</span><b>${activeCape ? esc(activeCape.alias || '已佩戴') : '未佩戴'}</b></div>
          <button class="btn sm ghost" id="appearance-refresh">刷新外观</button>
          <div class="sk-view-btns">
            <button class="btn sm ghost" id="sk-face-front">看正面</button>
            <button class="btn sm ghost" id="sk-face-back">看背面</button>
          </div>
          <span class="hint">从微软账号重新拉取皮肤与披风；拖动左边小人也能自由旋转</span>
        </div>
      </div>
      <div class="skin-dlg-section">
        <div class="skin-dlg-title"><b>游戏内皮肤</b><span class="hint">上传后服务器里的其他玩家看到的也是它</span></div>
        <div class="skin-dlg-actions">
          <select class="field sm" id="skin-variant">
            <option value="classic">经典模型（4 像素手臂）</option>
            <option value="slim">纤细模型（3 像素手臂）</option>
          </select>
          <button class="btn sm primary" id="skin-upload-btn" ${acc ? '' : 'disabled'}>上传 PNG 到账号</button>
          <button class="btn sm ghost" id="skin-reset" ${canReset ? '' : 'disabled'}>恢复官方皮肤</button>
        </div>
        <div class="hint">上传前请确认模型：纤细皮肤传到经典模型上手臂会错位。</div>
      </div>
      <div class="skin-dlg-section">
        <div class="skin-dlg-title"><b>仅启动器预览</b><span class="hint">64×64 或 64×32，小于 2MB，不影响游戏内</span></div>
        <div class="skin-dlg-actions">
          <button class="btn sm ghost" id="skin-import" ${acc ? '' : 'disabled'}>导入本地 PNG</button>
        </div>
        <div class="sk-premium-row">
          <input class="field" id="premium-skin-name" type="text" maxlength="16" placeholder="例如 Notch" value="${esc(lookupName)}" spellcheck="false" autocomplete="off">
          <button class="btn sm ghost" id="premium-skin-get">预览正版玩家皮肤</button>
        </div>
      </div>
      <div class="skin-dlg-section">
        <div class="skin-dlg-title cape-title">
          <b>披风</b>
          <span class="hint">${activeCape ? '正在使用：' + esc(activeCape.alias || '已佩戴') : '当前未佩戴披风'}</span>
          <button class="btn sm ghost" id="cape-clear" type="button" ${!activeCape || busy ? 'disabled' : ''}>${clearing ? '脱下中…' : '脱下披风'}</button>
        </div>
        <div class="cape-grid">${capeCards}</div>
      </div>
      <div class="hint sk-dlg-note">皮肤与披风都会真正写到微软账号：正版服务器和其它玩家看到的就是你换后的样子；离线服务器（online-mode=false）不显示这两样。</div>
      <div class="skin-dlg-foot"><button class="btn sm" id="skin-done">完成</button></div>
    </div>
  </div>`
}

/* ---------------- 预设皮肤：首页卡片 + 弹窗 3D 预览 + 可拖动滑块 ---------------- */
let psPreview = null
let psPreviewUrl = ''
let psScrollCleanup = null
let psApplySeq = 0
let psApplyingId = ''
let homePresetApplying = ''
function stopPresetPreview() {
  if (psPreview) { psPreview.destroy(); psPreview = null }
  psPreviewUrl = ''
}
function cleanupPresetScrollbar() {
  if (psScrollCleanup) {
    try { psScrollCleanup() } catch {}
    psScrollCleanup = null
  }
}
function presetModalHtml() {
  if (!S.presetOpen) return ''
  const list = Array.isArray(S.st?.presetSkins) ? S.st.presetSkins : []
  if (!list.length) S.presetSel = ''
  else if (!list.some((p) => p.id === S.presetSel)) S.presetSel = list[0].id
  const sel = list.length ? (list.find((p) => p.id === S.presetSel) || list[0]) : null
  const items = list.length ? list.map((p) => {
    const face = skinFaceUrl(p.url)
    const style = face
      ? `background-image:url('${face}');background-size:cover;background-position:center`
      : `background-image:url('${p.url}');background-size:cover;background-position:center`
    const applying = psApplyingId === p.id
    return `<div class="ps-item${p.id === sel.id ? ' on' : ''}${p.active ? ' using' : ''}${applying ? ' applying' : ''}" data-ps-id="${esc(p.id)}" role="button" tabindex="0" title="${esc(p.name)}">
      <span class="ps-face skin-pic${face ? ' skin-face-ready' : ''}" data-skin-src="${esc(p.url)}" style="${style}"></span>
      <span class="ps-item-txt"><b>${esc(p.name)}</b><span>自定义皮肤</span></span>
      ${p.active ? '<span class="ps-using">使用中</span>' : (applying ? '<span class="ps-using ps-switching">切换中…</span>' : '')}
      <button class="ps-item-del" type="button" data-ps-del="${esc(p.id)}" title="删除自定义皮肤" aria-label="删除自定义皮肤">×</button>
    </div>`
  }).join('') : `<div class="hint" style="padding:18px 12px;text-align:center;line-height:1.7">还没有本地皮肤<br>点击下方「+ 添加皮肤」导入 PNG</div>`
  const right = sel ? `
        <div class="ps-right">
          <div class="ps-stage"><canvas class="sk-canvas" id="ps-canvas" data-skin="${esc(sel.url)}" style="width:100%;height:100%;display:block;touch-action:none"></canvas></div>
          <div class="ps-info">
            <div class="ps-meta"><b id="ps-sel-name">${esc(sel.name)}</b><span class="hint" id="ps-sel-kind">自定义皮肤</span></div>
            <div class="ps-actions">
              <span class="ps-current${sel.active ? ' is-on' : ''}" id="ps-current">${sel.active ? '当前正在使用此皮肤' : '点击左侧皮肤立即切换'}</span>
              <button class="btn sm ghost" id="ps-del" type="button">删除皮肤</button>
              <span class="hint ps-drag-tip">点击左侧即切换 · 拖动右侧模型可旋转</span>
            </div>
          </div>
        </div>` : `
        <div class="ps-right">
          <div class="ps-stage" style="display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:var(--fg-muted);font-size:11.5px;line-height:1.7">添加本地 PNG 皮肤后<br>会在这里显示 3D 预览</div>
          <div class="ps-info"><div class="hint" style="font-size:10px;line-height:1.5">支持 64×64 或 64×32 PNG，小于 2MB；皮肤文件只保存在本机。</div></div>
        </div>`
  return `<div class="modal-mask preset-mask">
    <div class="modal preset-modal" role="dialog" aria-modal="true" aria-label="预设皮肤">
      <div class="pending-head ps-head">
        <div class="grow">
          <div class="ps-title-row">
            <h3>预设皮肤</h3>
            <button class="ps-export-btn" id="ps-export" type="button" title="把当前正在使用的皮肤 PNG 导出到桌面">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14"/></svg>
              <span id="ps-export-txt">导出当前皮肤到桌面</span>
            </button>
          </div>
          <p>${list.length ? `共 ${list.length} 个自定义皮肤 · 最近使用 / 添加的排在前面 · 点击左侧立即切换` : '仅加载你自行导入的本地 PNG 皮肤，不内置任何预设皮肤'}</p>
        </div>
        <button class="icon-btn" id="ps-close" type="button" title="关闭" aria-label="关闭">×</button>
      </div>
      <div class="ps-body">
        <div class="ps-left">
          <div class="ps-list-wrap">
            <div class="ps-list" id="ps-list">${items}</div>
            <div class="ps-scrollbar" id="ps-scrollbar" aria-hidden="true"><div class="ps-scroll-thumb" id="ps-scroll-thumb"></div></div>
          </div>
          <div class="ps-list-foot">
            <button class="btn sm primary" id="ps-add" type="button">+ 添加皮肤</button>
            <span class="hint">支持 PNG · 64×64 或 64×32 · 小于 2MB</span>
          </div>
        </div>${right}
      </div>
    </div>
  </div>`
}
function startPresetPreview(urlOverride = '') {
  const canvas = $('#ps-canvas')
  if (!canvas) { stopPresetPreview(); return }
  const list = Array.isArray(S.st?.presetSkins) ? S.st.presetSkins : []
  const sel = list.find((p) => p.id === S.presetSel) || list[0]
  const url = urlOverride || sel?.url || ''
  if (!url) { stopPresetPreview(); return }
  if (!psPreview || psPreview.canvas !== canvas) {
    stopPresetPreview()
    const inst = new Skin3D(canvas)
    psPreview = inst
    const v = S.presetView
    inst.yaw = (v?.y ?? 24) * Math.PI / 180
    inst.pitch = (v?.x ?? 0) * Math.PI / 180
    canvas.addEventListener('pointerup', () => {
      if (psPreview === inst) S.presetView = { x: inst.pitch * 180 / Math.PI, y: inst.yaw * 180 / Math.PI }
    })
  }
  if (psPreviewUrl === url) { psPreview.draw(); return }
  psPreviewUrl = url
  psPreview.setSkin(url).then(() => { if (psPreview && psPreview.canvas === canvas) psPreview.start() }).catch(() => {})
}
function selectPresetItem(id) {
  const list = Array.isArray(S.st?.presetSkins) ? S.st.presetSkins : []
  const p = list.find((x) => x.id === id)
  if (!p) return
  S.presetSel = id
  $$('.ps-item').forEach((el) => el.classList.toggle('on', el.dataset.psId === id))
  const nm = $('#ps-sel-name'); if (nm) nm.textContent = p.name
  const kd = $('#ps-sel-kind'); if (kd) kd.textContent = '自定义皮肤'
  const cur = $('#ps-current')
  if (cur) {
    cur.classList.toggle('is-on', !!p.active)
    cur.textContent = p.active ? '当前正在使用此皮肤' : '点击左侧皮肤立即切换'
  }
  const del = $('#ps-del')
  if (del) {
    del.style.display = ''
    del.textContent = '删除皮肤'
    del.disabled = false
    delete del.dataset.armed
  }
  startPresetPreview(p.url)
}
async function applyPresetItem(id) {
  const list = Array.isArray(S.st?.presetSkins) ? S.st.presetSkins : []
  const p = list.find((x) => x.id === id)
  if (!p) return
  selectPresetItem(id)
  if (p.active && !psApplyingId) return
  const seq = ++psApplySeq
  psApplyingId = id
  $$('.ps-item').forEach((el) => el.classList.toggle('applying', el.dataset.psId === id))
  const cur = $('#ps-current')
  if (cur) { cur.classList.remove('is-on'); cur.textContent = '正在切换…' }
  try {
    await K.presetSkinApply(id)
    if (seq !== psApplySeq) return
    const top = $('#ps-list')?.scrollTop || 0
    await refreshState()
    if (seq !== psApplySeq) return
    psApplyingId = ''
    render()
    const box = $('#ps-list')
    if (box) {
      box.scrollTop = top
      requestAnimationFrame(() => { if (box.isConnected) box.scrollTop = top })
    }
    toast(`已切换为「${p.name}」`, 'ok')
  } catch (e) {
    if (seq !== psApplySeq) return
    psApplyingId = ''
    $$('.ps-item.applying').forEach((el) => el.classList.remove('applying'))
    if (cur) cur.textContent = '点击左侧皮肤立即切换'
    toast('切换失败：' + errText(e), 'err')
  }
}
async function applyHomePreset(id) {
  const list = Array.isArray(S.st?.presetSkins) ? S.st.presetSkins : []
  const p = list.find((x) => x.id === id)
  if (!p || homePresetApplying) return
  if (p.active) { toast(`当前已是「${p.name}」`, 'ok'); return }
  homePresetApplying = id
  $$('.hm-ps-apply').forEach((el) => {
    el.disabled = true
    el.classList.toggle('applying', el.dataset.presetId === id)
  })
  try {
    await K.presetSkinApply(id)
    await refreshState()
    S.presetSel = id
    homePresetApplying = ''
    render()
    toast(`已切换为「${p.name}」`, 'ok')
  } catch (e) {
    homePresetApplying = ''
    $$('.hm-ps-apply').forEach((el) => {
      el.disabled = false
      el.classList.remove('applying')
    })
    toast('切换失败：' + errText(e), 'err')
  }
}
function setupPresetScrollbar() {
  cleanupPresetScrollbar()
  const list = $('#ps-list')
  const bar = $('#ps-scrollbar')
  const thumb = $('#ps-scroll-thumb')
  if (!list || !bar || !thumb) return
  const sync = () => {
    const trackH = bar.clientHeight
    const maxScroll = list.scrollHeight - list.clientHeight
    if (maxScroll <= 1 || trackH <= 0) {
      bar.classList.add('off')
      thumb.style.height = '100%'
      thumb.style.transform = 'translateY(0)'
      return
    }
    bar.classList.remove('off')
    const th = Math.min(trackH, Math.max(34, Math.round(trackH * list.clientHeight / list.scrollHeight)))
    const maxTop = Math.max(0, trackH - th)
    thumb.style.height = `${th}px`
    const top = maxTop > 0 ? (list.scrollTop / maxScroll) * maxTop : 0
    thumb.style.transform = `translateY(${top}px)`
  }
  list.addEventListener('scroll', sync, { passive: true })
  const ro = new ResizeObserver(sync)
  ro.observe(list)
  let dragging = false, startY = 0, startTop = 0
  const onDown = (e) => {
    if (bar.classList.contains('off')) return
    e.preventDefault()
    e.stopPropagation()
    dragging = true
    startY = e.clientY
    startTop = list.scrollTop
    thumb.classList.add('dragging')
    try { thumb.setPointerCapture(e.pointerId) } catch {}
  }
  const onMove = (e) => {
    if (!dragging) return
    const trackH = bar.clientHeight
    const th = thumb.offsetHeight
    const maxTop = trackH - th
    const maxScroll = list.scrollHeight - list.clientHeight
    if (maxTop <= 0 || maxScroll <= 0) return
    list.scrollTop = startTop + ((e.clientY - startY) / maxTop) * maxScroll
    sync()
  }
  const onUp = (e) => {
    if (!dragging) return
    dragging = false
    thumb.classList.remove('dragging')
    try { thumb.releasePointerCapture(e.pointerId) } catch {}
  }
  const onBarDown = (e) => {
    if (e.target === thumb || bar.classList.contains('off')) return
    const rect = bar.getBoundingClientRect()
    const th = thumb.offsetHeight
    const maxTop = rect.height - th
    const maxScroll = list.scrollHeight - list.clientHeight
    if (maxTop <= 0 || maxScroll <= 0) return
    const y = Math.max(0, Math.min(maxTop, e.clientY - rect.top - th / 2))
    list.scrollTop = (y / maxTop) * maxScroll
    sync()
  }
  thumb.addEventListener('pointerdown', onDown)
  thumb.addEventListener('pointermove', onMove)
  thumb.addEventListener('pointerup', onUp)
  thumb.addEventListener('pointercancel', onUp)
  bar.addEventListener('pointerdown', onBarDown)
  requestAnimationFrame(sync)
  psScrollCleanup = () => {
    ro.disconnect()
    list.removeEventListener('scroll', sync)
    thumb.removeEventListener('pointerdown', onDown)
    thumb.removeEventListener('pointermove', onMove)
    thumb.removeEventListener('pointerup', onUp)
    thumb.removeEventListener('pointercancel', onUp)
    bar.removeEventListener('pointerdown', onBarDown)
  }
}
function openPresetModal() {
  const list = Array.isArray(S.st?.presetSkins) ? S.st.presetSkins : []
  const active = list.find((p) => p.active)
  if (active) S.presetSel = active.id
  else if (!list.length) S.presetSel = ''
  else if (!list.some((p) => p.id === S.presetSel)) S.presetSel = list[0].id
  S.presetOpen = true
  render()
}
function closePresetModal() {
  if (!S.presetOpen) return
  S.presetOpen = false
  psApplyingId = ''
  cleanupPresetScrollbar()
  stopPresetPreview()
  render()
}
function deletePresetSkinFlow(id) {
  const p = (S.st?.presetSkins || []).find((x) => x.id === id)
  if (!p) return
  modal({
    title: '删除自定义皮肤',
    desc: `确定从预设皮肤里删除「${esc(p.name)}」吗？删除后可以重新添加，不会影响当前已经使用的皮肤。`,
    confirmText: '删除',
    cancelText: '取消',
    danger: true,
    onConfirm: async () => {
      await K.presetSkinDelete(p.id)
      await refreshState()
      const list = S.st?.presetSkins || []
      if (!list.some((x) => x.id === S.presetSel)) S.presetSel = list[0]?.id || ''
      render()
      toast(`已删除自定义皮肤「${p.name}」`, 'ok')
    },
  })
}

/* ---------------- 渲染 ---------------- */
let PAGES

function paintInstallHud() {
  const hud = $('#install-hud')
  if (!hud) return
  const on = S.busy === 'install'
  hud.classList.toggle('on', on)
  if (!on) {
    S.installStartedAt = 0
    if (hud.innerHTML) { hud.innerHTML = ''; delete hud.dataset.ready }
    return
  }
  if (!S.installStartedAt) S.installStartedAt = Date.now()
  const p = S.progress || {}
  const hasPct = typeof p.percent === 'number' && Number.isFinite(p.percent)
  // 进度条只增不减；阶段切换暂时没给百分比时沿用上一个百分比，避免横条来回乱跳
  // 只有显式 done 才显示 100%；仍在下载依赖/文件时最多显示 99%，避免提前变成“已完成”
  const rawPct = p.done ? 100 : hasPct ? Math.min(99, Math.max(0, Math.round(p.percent))) : null
  if (rawPct != null) S.installPct = Math.max(Number(S.installPct) || 0, Math.min(99, rawPct))
  const pct = p.done ? 100 : Math.max(0, Math.min(100, Math.round(Number(S.installPct) || 0)))
  const stage = p.stage === 'recommended' ? '安装推荐模组'
    : p.stage === 'preset' ? '安装场景预设'
    : p.stage === 'java' ? '准备 Java'
    : p.stage === 'loader' ? '安装加载器'
    : p.stage === 'manifest' ? '获取版本清单'
    : p.stage === 'retry' ? '重试中'
    : p.stage === 'extract' ? '解压中'
    : p.stage === 'download' ? '下载中'
    : p.stage === 'repair' ? '修复中'
    : '安装游戏中'
  const title = S.instVersion || '安装'
  const msg = p.message || '准备中…'
  const b = p.bytes
  const mb = (n) => `${(Number(n || 0) / 1048576).toFixed(n >= 104857600 ? 0 : 1)} MB`
  const elapsedSec = Math.max(0, Math.floor((Date.now() - (S.installStartedAt || Date.now())) / 1000))
  const etaSec = !p.done && b && b.total > 0 && b.speed > 0 && b.done < b.total
    ? Math.max(1, Math.ceil((b.total - b.done) / b.speed))
    : 0
  const bytesBits = []
  if (b && b.total > 0) {
    bytesBits.push(`已下载 ${mb(b.done)} / ${mb(b.total)}`)
    if (b.speed > 0) bytesBits.push(`${(b.speed / 1048576).toFixed(1)} MB/s`)
    if (etaSec) bytesBits.push(`预计剩余 ${etaSec} 秒`)
  }
  bytesBits.push(`已用 ${elapsedSec} 秒`)
  const bytesText = bytesBits.join(' · ')
  // P2：下载/加载器/推荐模组/场景预设/修复全阶段都可以取消（内核已贯穿清理，取消不弹红错）
  const canCancel = !S.installCancelSent
  // 骨架只建一次，后续只改文本/宽度/按钮状态，不再整段重写 innerHTML，避免高频进度回调引发布局抖动
  if (hud.dataset.ready !== '1' || !hud.querySelector('.ihud-title b')) {
    hud.innerHTML = `
      <div class="ihud-head">
        <span class="ihud-title"><span class="ihud-stage"></span> <b class="ihud-ver"></b></span>
        <span class="ihud-pct"></span>
      </div>
      <div class="progress-track"><div class="progress-fill"></div></div>
      <div class="ihud-foot">
        <div class="ihud-msg"><span class="ihud-msg-text"></span><span class="ihud-bytes"></span></div>
        <button type="button" class="btn sm ghost ihud-cancel" id="ihud-cancel"></button>
      </div>`
    hud.dataset.ready = '1'
  }
  const el = {
    stage: hud.querySelector('.ihud-stage'),
    ver: hud.querySelector('.ihud-ver'),
    pct: hud.querySelector('.ihud-pct'),
    fill: hud.querySelector('.progress-fill'),
    msg: hud.querySelector('.ihud-msg-text'),
    bytes: hud.querySelector('.ihud-bytes'),
    btn: hud.querySelector('#ihud-cancel'),
  }
  if (el.stage) el.stage.textContent = stage
  if (el.ver) el.ver.textContent = title
  if (el.pct) el.pct.textContent = `${pct}%`
  if (el.fill) el.fill.style.width = `${Math.max(2, pct)}%`
  if (el.msg) el.msg.textContent = msg
  if (el.bytes) {
    el.bytes.textContent = bytesText
    el.bytes.style.display = bytesText ? '' : 'none'
  }
  if (el.btn) {
    el.btn.style.display = ''
    el.btn.disabled = !canCancel
    el.btn.textContent = S.installCancelSent ? '正在取消…' : '取消安装'
    el.btn.onclick = async () => {
      if (S.installCancelSent) return
      S.installCancelSent = true
      el.btn.disabled = true
      el.btn.textContent = '正在取消…'
      try { await K.installCancel() } catch (e) { toast('取消失败：' + String(e?.message ?? e), 'err'); S.installCancelSent = false }
      paintInstallHud()
    }
  }
}

function render() {
  if (!S.st) return
  if (S.page !== 'home' && S.presetOpen) {
    S.presetOpen = false
    cleanupPresetScrollbar()
    stopPresetPreview()
  }
  const verScroll = S.page === 'home' ? ($('.hm-ver-list')?.scrollTop || 0) : 0
  const html = PAGES[S.page]?.()
  if (html == null) return
  // 懒加载①：页面快照与上次完全一致时跳过整页 innerHTML 重建与重新绑定
  const renderKey = S.page + '\u0000' + html
  if (S._lastRenderKey === renderKey) {
    if (S.page === 'home') paintSysStats()
    // 日志页外壳 HTML 不含控制台正文/加载态：命中缓存时也要重绘控制台，否则刷新/切换来源后进度永远停在“读取日志中…”。
    if (S.page === 'logs' && S.logView) paintLogConsole()
    paintInstallHud()
    return
  }
  S._lastRenderKey = renderKey
  $('#pane').innerHTML = html
  bind()
  if (verScroll) { const vl = $('.hm-ver-list'); if (vl) vl.scrollTop = verScroll }
  if (S.page === 'home') paintSysStats()
  translateDom($('#pane'))
  paintInstallHud()
  const c = $('#log-console')
  if (c) c.scrollTop = c.scrollHeight
  // 懒加载②：次要的兼容性预检放到空闲帧执行，不阻塞首屏绘制
  if (S.page === 'home') {
    const v = currentVersion()
    const key = presetCompatKey(v)
    if (key && S.presetCompat?.key !== key && S.presetCompatLoading !== key) {
      whenIdle(() => {
        loadPresetCompat().then((changed) => {
          if (changed && S.page === 'home' && presetCompatKey() === key) render()
        })
      })
    }
  }
  if (S.page === 'mods') {
    const v = currentVersion()
    const loader = String(v?.loader || '').toLowerCase()
    const mc = v?.mcVersion || currentMcVersion()
    if (v && mc && isModLoader(loader) && typeof K.recCompatCheck === 'function') {
      const key = recCompatKey(mc, loader)
      const ent = S.recCompat?.[key]
      const fresh = ent && Date.now() - ent.at <= REC_COMPAT_TTL
      if (!fresh && !S.recCompatLoading?.[key]) {
        whenIdle(() => {
          ensureRecCompat(mc, loader).then((map) => {
            if (!map || S.page !== 'mods') return
            const v2 = currentVersion()
            const mc2 = v2?.mcVersion || currentMcVersion()
            if (mc2 === mc && String(v2?.loader || '').toLowerCase() === loader) render()
          })
        })
      }
    }
  }
}

/** 空闲帧执行（浏览器支持 requestIdleCallback 时最多 800ms 也会触发） */
function whenIdle(fn) {
  if (typeof window.requestIdleCallback === 'function') return window.requestIdleCallback(() => fn(), { timeout: 800 })
  return setTimeout(fn, 60)
}

async function importAssets(kind) {
  try {
    const r = await K.assetImport(kind)
    if (!r) return
    await refreshState(); render()
    if (kind === 'mod') loadModScan(true)
    const label = kind === 'mod' ? '模组' : kind === 'shader' ? '光影包' : '材质包'
    toast(`已导入 ${r.imported.length} 个${label}${r.skipped.length ? `，跳过 ${r.skipped.length} 个（格式不对）` : ''}`, 'ok')
  } catch (e) { toast('导入失败：' + String(e.message ?? e), 'err') }
}

async function importPack(preFile = '') {
  if (S.packBusy) return
  S.packBusy = true
  const root = $('#modal-root')
  let off = null
  const paint = (msg, pct) => {
    if (!root) return
    const hasPct = typeof pct === 'number' && !Number.isNaN(pct)
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal">
          <h3>导入整合包</h3>
          <p id="pack-step">${esc(msg)}</p>
          <div class="progress-wrap" style="max-width:none;margin-top:8px">
            <div class="progress-label"><span class="msg" id="pack-pmsg">${esc(msg)}</span><span id="pack-ppct">${hasPct ? `${Math.round(pct)}%` : ''}</span></div>
            <div class="progress-track"><div class="progress-fill ${hasPct ? '' : 'indeterminate'}" id="pack-pfill" style="${hasPct ? `width:${Math.max(0, Math.min(100, Math.round(pct)))}%` : ''}"></div></div>
          </div>
          <div class="hint" style="margin-top:8px">大整合包解压需要一点时间，进度会实时刷新。</div>
        </div>
      </div>`
  }
  paint(preFile ? `正在读取 ${String(preFile).split(/[\\/]/).pop()}…` : '请选择整合包文件…', null)
  off = K.on?.('kernel:progress', (p) => {
    if (!p || !root) return
    const pmsg = root.querySelector('#pack-pmsg')
    const ppct = root.querySelector('#pack-ppct')
    const pfill = root.querySelector('#pack-pfill')
    const step = root.querySelector('#pack-step')
    if (!pmsg) return
    if (p.stage === 'extract') {
      const pct = typeof p.percent === 'number' ? p.percent : null
      const msg = p.message || (pct != null ? `正在解压整合包 ${pct}%` : '正在解压整合包…')
      pmsg.textContent = msg
      if (step) step.textContent = msg
      if (ppct) ppct.textContent = pct != null ? `${Math.round(pct)}%` : ''
      if (pfill) {
        pfill.classList.toggle('indeterminate', pct == null)
        if (pct != null) pfill.style.width = `${Math.max(0, Math.min(100, Math.round(pct)))}%`
      }
    } else if (p.stage === 'files') {
      const msg = p.message || `下载整合包文件 ${p.done ?? 0}/${p.total ?? 0}`
      pmsg.textContent = msg
      if (step) step.textContent = msg
      if (ppct) ppct.textContent = p.total ? `${p.done}/${p.total}` : ''
      if (pfill) { pfill.classList.remove('indeterminate'); if (p.total) pfill.style.width = `${Math.round(((p.done || 0) / p.total) * 100)}%` }
    } else if (p.message) {
      pmsg.textContent = p.message
      if (step) step.textContent = p.message
    }
  })
  try {
    const r = preFile ? await K.modpackImportFile(preFile) : await K.modpackImport()
    if (!r) { if (root) root.innerHTML = ''; return }
    if (root) root.innerHTML = ''
    S.modsTab = 'modpack'
    await refreshState(); render()
    const cf = r.cfFiles?.length ? `，CurseForge 清单 ${r.cfFiles.length} 个模组需自行补齐` : ''
    const extra = r.failed ? `，${r.failed} 个文件下载失败（可重试导入）` : ''
    toast(`「${r.name}」已导入：模组 ${r.mods}${r.mc ? ` · MC ${r.mc}` : ''}${r.loader ? ` · ${r.loader}` : ''}${extra}${cf}`, 'ok')
  } catch (e) {
    if (root) root.innerHTML = ''
    toast('导入整合包失败：' + String(e.message ?? e), 'err')
  } finally {
    off?.()
    S.packBusy = false
  }
}

/* ---------------- 拖入安装（T14c） ---------------- */
// 拖入分类：.jar 模组；.zip / .mrpack 由主进程读压缩包结构判断整合包 / 材质包 / 光影包；
// 识别不了的直接拒绝，不往任何目录写文件
function classifyDroppedFiles(files) {
  const jars = [], packs = [], other = []
  for (const f of files) {
    const name = f?.name || ''
    if (!name) continue
    const p = (api.pathForFile ? api.pathForFile(f) : (f.path || '')) || ''
    const rec = { path: p, name }
    if (/\.jar$/i.test(name)) jars.push(rec)
    else if (/\.(zip|mrpack)$/i.test(name)) packs.push(rec)
    else other.push(rec)
  }
  return { jars, packs, other }
}

async function classifyDroppedPaths(files) {
  const recs = files.map((f) => {
    const name = f?.name || ''
    const p = (api.pathForFile ? api.pathForFile(f) : (f.path || '')) || ''
    return { path: p, name }
  })
  const withPath = recs.filter((r) => r.path)
  const noPath = recs.filter((r) => !r.path).map((r) => ({ ...r, type: 'unknown', reason: '读取文件路径失败' }))
  if (!withPath.length) return noPath
  try {
    const res = await K.dropClassify(withPath.map((r) => r.path))
    return [...(Array.isArray(res) ? res : []), ...noPath]
  } catch (e) {
    return recs.map((r) => ({ ...r, type: 'unknown', reason: String(e?.message ?? e) }))
  }
}

async function handleDroppedFiles(files) {
  const list = await classifyDroppedPaths(files)
  const by = (t) => list.filter((x) => x.type === t)
  const mods = by('mod'), packs = by('pack'), shaders = by('shader'), modpacks = by('modpack'), unknown = by('unknown')
  if (!mods.length && !packs.length && !shaders.length && !modpacks.length) {
    const first = unknown[0]
    toast(`拖入的文件无法安装：${first ? `${first.name}（${first.reason}）` : '不是支持的文件'}`, 'err')
    return
  }
  const done = []
  if (mods.length) {
    try {
      const r = await K.assetImportPaths('mod', mods.map((j) => j.path).filter(Boolean))
      done.push(`模组 ${r.imported.length} 个`)
    } catch (e) { toast('拖入模组失败：' + String(e?.message ?? e), 'err') }
  }
  if (packs.length) {
    try {
      const r = await K.assetImportPaths('pack', packs.map((x) => x.path), { activate: true })
      done.push(`材质包 ${r.imported.length} 个（已启用）`)
    } catch (e) { toast('拖入材质包失败：' + String(e?.message ?? e), 'err') }
  }
  if (shaders.length) {
    try {
      const r = await K.assetImportPaths('shader', shaders.map((x) => x.path), { activate: true })
      done.push(`光影包 ${r.imported.length} 个（已设为当前光影）`)
    } catch (e) { toast('拖入光影包失败：' + String(e?.message ?? e), 'err') }
  }
  if (mods.length || packs.length || shaders.length) {
    await refreshState()
    if (S.page === 'mods') { if (mods.length) loadModScan(true); render() }
    if (done.length) toast(`拖入安装完成：${done.join('，')}`, 'ok')
  }
  if (unknown.length) {
    const names = unknown.slice(0, 3).map((o) => `${o.name}（${o.reason}）`).join('、')
    toast(`已忽略 ${unknown.length} 个不支持的文件：${names}${unknown.length > 3 ? ' 等' : ''}`, 'err')
  }
  for (const p of modpacks) {
    if (modpacks.length > 1) toast(`开始导入整合包：${p.name}`, 'ok')
    await importPack(p.path)
  }
}

function dropDetectText(dt) {
  const items = dt?.items ? [...dt.items].filter((i) => i.kind === 'file') : []
  if (!items.length) return '.jar 模组 → mods · .zip 自动识别：整合包 / 材质包 / 光影包'
  let jars = 0, zips = 0, others = 0
  for (const it of items) {
    let name = ''
    try { const f = it.getAsFile?.(); if (f?.name) name = f.name } catch {}
    const t = String(it.type || '')
    if (/\.jar$/i.test(name) || /java-archive/i.test(t)) jars++
    else if (/\.(zip|mrpack)$/i.test(name) || /zip|compressed/i.test(t)) zips++
    else others++
  }
  const parts = []
  if (jars) parts.push(`${jars} 个 .jar → 模组`)
  if (zips) parts.push(`${zips} 个压缩包 → 自动识别整合包 / 材质包 / 光影包`)
  if (others) parts.push(`${others} 个文件 → 不支持，将忽略`)
  return parts.length ? `松开后：${parts.join(' · ')}` : '.jar 模组 → mods · .zip 自动识别：整合包 / 材质包 / 光影包'
}

function setupDropImport() {
  if ($('#drop-mask')) return
  const mask = document.createElement('div')
  mask.id = 'drop-mask'
  mask.innerHTML = `<div class="drop-card"><div class="drop-ico">↓</div><b>松开鼠标即可安装</b><span id="drop-detect">.jar 模组 → mods · .zip 自动识别：整合包 / 材质包 / 光影包</span></div>`
  document.body.appendChild(mask)
  let depth = 0
  const hasFiles = (e) => {
    const t = e.dataTransfer?.types
    return !!t && [...t].includes('Files')
  }
  const hide = () => { depth = 0; mask.classList.remove('show') }
  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    depth++
    mask.classList.add('show')
  })
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    e.dataTransfer.dropEffect = 'copy'
    mask.classList.add('show')
    const detect = mask.querySelector('#drop-detect')
    if (detect) detect.textContent = dropDetectText(e.dataTransfer)
  })
  window.addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    depth = Math.max(0, depth - 1)
    if (!depth) mask.classList.remove('show')
  })
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return
    e.preventDefault()
    hide()
    const files = [...(e.dataTransfer?.files || [])]
    if (!files.length) return
    if (S.packBusy) { toast('正在导入整合包，请等这次导入完成再拖入', 'err'); return }
    handleDroppedFiles(files)
  })
  window.addEventListener('blur', hide)
  document.addEventListener('dragend', hide)
}

async function applyPack(name) {
  try {
    toast('正在把整合包铺到实例…', 'ok')
    const r = await K.modpackApply(name)
    await refreshState(); render()
    loadModScan(true)
    const loaderWarn = '；如果它要 Fabric/Forge，得先装对应加载器才会加载这些模组'
    toast(`已写入 ${r.copied} 个文件，mods ${r.mods} 个${loaderWarn}`, 'ok')
  } catch (e) { toast('应用失败：' + String(e.message ?? e), 'err') }
}

/* ---------------- 在线资源库（Modrinth） ---------------- */
/** 资源批量选择的已勾选文件名列表（按分类 mod / pack / shader 分开，切页或切版本时清空） */
function assetSelOf(kind) {
  if (!S.assetSel || typeof S.assetSel !== 'object') S.assetSel = {}
  if (!Array.isArray(S.assetSel[kind])) S.assetSel[kind] = []
  return S.assetSel[kind]
}

/** 同步批量操作条的计数、全选框与按钮可用状态；同时剔除页面上已不存在的已选项 */
function syncBatchBar(kind) {
  if (!['mod', 'shader', 'pack'].includes(kind)) return
  const sel = assetSelOf(kind)
  const boxes = Array.from(document.querySelectorAll(`input[data-sel-file][data-sel-kind="${kind}"]`))
  if (boxes.length) {
    const alive = new Set(boxes.map((b) => b.dataset.selFile))
    for (let i = sel.length - 1; i >= 0; i--) if (!alive.has(sel[i])) sel.splice(i, 1)
  }
  const cnt = document.getElementById(`batch-count-${kind}`)
  if (cnt) cnt.innerHTML = sel.length ? `已选 <b>${sel.length}</b> / ${boxes.length} 项` : `已选 0 / ${boxes.length} 项`
  const all = document.querySelector(`input[data-batch-all="${kind}"]`)
  if (all) {
    all.checked = boxes.length > 0 && boxes.every((b) => b.checked)
    all.indeterminate = sel.length > 0 && sel.length < boxes.length
  }
  const updList = S.st?.updates && S.st.updates.vid === S.st?.selectedVersion ? (S.st.updates.list ?? []) : []
  document.querySelectorAll(`[data-batch-action][data-batch-kind="${kind}"]`).forEach((b) => {
    const act = b.dataset.batchAction
    let can = sel.length > 0
    if (act === 'update') can = sel.some((n) => updList.some((u) => (u.kind || 'mod') === kind && (u.file === n || u.file === n + '.disabled')))
    b.disabled = !can || !!S.updating
  })
}

/** 批量启用 / 禁用 / 删除 / 更新选中资源；删除前走确认弹窗 */
function batchAssetAct(kind, action) {
  const sel = assetSelOf(kind).slice()
  if (!sel.length) { toast('先勾选要处理的文件', 'err'); return }
  if (S.updating) { toast('正在更新中，请稍候', 'err'); return }
  if (action === 'update') {
    const updList = updatesForCurrent()
    const ids = [...new Set(sel.map((n) => updList.find((u) => (u.kind || 'mod') === kind && (u.file === n || u.file === n + '.disabled'))?.projectId).filter(Boolean))]
    if (!ids.length) { toast('选中的项目都已是最新版本', 'ok'); return }
    const runUpdate = async () => {
      S.updating = true
      S.updMsg = `准备更新选中的 ${ids.length} 项…`
      render()
      const off = K.on?.('kernel:progress', (p) => {
        if (p?.stage === 'update' || p?.stage === 'snapshot') {
          S.updMsg = p.message || S.updMsg
          const el = $('#upd-msg')
          if (el) el.textContent = S.updMsg
        }
      })
      try {
        const r = await K.updateProjects(ids, S.st.selectedVersion)
        if (!r.total) toast('选中的项目都已是最新，没有可更新的内容', 'ok')
        else if (r.failed) toast(`更新完成：成功 ${r.updated} 项，失败 ${r.failed} 项${r.snapshot ? ` · 更新前快照 ${r.snapshot}` : ''}`, 'err')
        else toast(`已更新 ${r.updated} 项${r.snapshot ? `（更新前已自动创建快照 ${r.snapshot}）` : ''}`, 'ok')
        const fails = (r.results ?? []).filter((x) => !x.ok)
        if (fails.length) {
          showIssueModal({
            title: '部分项目更新失败',
            desc: `已成功 ${r.updated} 项，以下 ${fails.length} 项已跳过，旧文件保留不动：`,
            issues: fails.map((f) => ({ level: 'warn', title: f.title || f.projectId, cause: f.error || '未知错误', advice: '稍后重试，或到日志页查看详情 / 生成求助包。' })),
            confirmText: '知道了',
            hideCancel: true,
          })
        }
      } catch (e) {
        toast('批量更新失败：' + String(e.message ?? e), 'err')
      } finally {
        off?.()
        S.updating = false
        S.updMsg = ''
        await refreshState()
        await loadUpdates(true)
        loadModScan(true)
        render()
      }
    }
    runUpdate()
    return
  }
  const done = async () => {
    try {
      const r = await K.assetBatch(kind, sel, action)
      if (action === 'delete') {
        const keep = new Set((r.items ?? []).map((x) => x.name))
        const arr = assetSelOf(kind)
        for (let i = arr.length - 1; i >= 0; i--) if (!keep.has(arr[i])) arr.splice(i, 1)
      }
      await refreshState()
      if (kind === 'mod') loadModScan(true)
      render()
      syncBatchBar(kind)
      const verb = action === 'enable' ? '启用' : action === 'disable' ? '禁用' : '删除'
      if (r.failed?.length) toast(`批量${verb}完成：成功 ${r.ok.length} 项，失败 ${r.failed.length} 项`, 'err')
      else toast(`已批量${verb} ${r.ok.length} 项`, 'ok')
    } catch (e) {
      toast('批量操作失败：' + String(e.message ?? e), 'err')
    }
  }
  if (action === 'delete') {
    modal({
      title: '批量删除',
      desc: `确定删除选中的 <b>${sel.length}</b> 个文件吗？删掉后要重新下载才能恢复。`,
      confirmText: `删除 ${sel.length} 项`,
      danger: true,
      onConfirm: done,
    })
    return
  }
  done()
}

/* ---------------- 版本 / 资源标签 ---------------- */
function tagsOf(kind, key) {
  const t = S.st?.tags?.[kind]
  const arr = t && typeof t === 'object' ? t[key] : null
  return Array.isArray(arr) ? arr : []
}
function allTagsOf(kind) {
  const t = S.st?.tags?.[kind]
  const set = new Set()
  if (t && typeof t === 'object') for (const arr of Object.values(t)) for (const x of arr || []) set.add(x)
  return [...set].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'))
}
function tagFilterOf(kind) { return (S.tagFilter && S.tagFilter[kind]) || '' }
function setTagFilter(kind, tag) { S.tagFilter = { ...(S.tagFilter || {}), [kind]: tag || '' }; render() }

function openTagEditor(kind, key, label) {
  const cur = tagsOf(kind, key)
  const root = $('#modal-root')
  let list = [...cur]
  root.innerHTML = `<div class="modal-mask"><div class="modal tag-modal">
    <div class="modal-head"><h3>编辑标签</h3><button class="icon-btn modal-x" id="tag-x" type="button" title="关闭" aria-label="关闭">×</button></div>
    <p class="tag-target">${esc(label || key)}</p>
    <div class="tag-edit-list" id="tag-edit-list"></div>
    <div class="row-input"><input class="field" id="tag-input" placeholder="输入标签，多个用逗号或空格分隔（最多 12 个）" maxlength="120"></div>
    <div class="err" id="tag-err"></div>
    <div class="acts"><button class="btn ghost" id="tag-cancel">取消</button><button class="btn primary" id="tag-save">保存</button></div>
  </div></div>`
  const paint = () => {
    const box = root.querySelector('#tag-edit-list')
    if (!box) return
    box.innerHTML = list.length
      ? list.map((t) => `<span class="tag-chip on">${esc(t)}<button type="button" class="tag-del" data-tag-del="${esc(t)}" title="移除这个标签" aria-label="移除这个标签">×</button></span>`).join('')
      : '<span class="hint">还没有标签</span>'
    box.querySelectorAll('[data-tag-del]').forEach((b) => (b.onclick = () => { list = list.filter((x) => x !== b.dataset.tagDel); paint() }))
  }
  paint()
  const close = () => { clearModalEsc(); root.innerHTML = '' }
  root.querySelector('#tag-x').onclick = close
  root.querySelector('#tag-cancel').onclick = close
  root.querySelector('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) close() })
  bindModalEsc(close)
  const save = async () => {
    const raw = (root.querySelector('#tag-input')?.value || '').trim()
    const extra = raw ? raw.split(/[,，、\s]+/).map((x) => x.trim().replace(/^#+/, '')).filter(Boolean) : []
    const merged = [...list]
    for (const t of extra) if (!merged.some((x) => x.toLowerCase() === t.toLowerCase())) merged.push(t)
    try {
      const r = await K.setTags(kind, key, merged)
      const saved = Array.isArray(r?.tags) ? r.tags : merged
      const dropped = Math.max(0, merged.length - saved.length)
      close()
      await refreshState(); render()
      if (dropped > 0) toast(`已保存 ${saved.length} 个标签：${saved.join('、')}（最多 12 个，另有 ${dropped} 个未保存）`, 'ok')
      else toast(saved.length ? `已保存标签：${saved.join('、')}` : '已清空标签', 'ok')
    } catch (e) {
      const err = root.querySelector('#tag-err')
      if (err) err.textContent = errText(e)
    }
  }
  root.querySelector('#tag-save').onclick = save
  root.querySelector('#tag-input').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); save() } }
  setTimeout(() => root.querySelector('#tag-input')?.focus(), 30)
}

/** 绑定资源行/更新按钮；首屏整页绑定与长列表 rAF 分批追加后共用，避免重复逻辑 */
function bindAssetRowControls(root = document) {
  root.querySelectorAll('[data-asset]').forEach((el) => (el.onclick = async () => {
    try { await K.assetToggle(el.dataset.assetKind, el.dataset.asset); await refreshState(); if (el.dataset.assetKind === 'mod') loadModScan(true); render() }
    catch (e) { toast(String(e.message ?? e), 'err') }
  }))
  root.querySelectorAll('[data-asset-del]').forEach((el) => (el.onclick = () => modal({
    title: '删除文件',
    desc: `删除 ${el.dataset.assetDel} ？删掉后要重新下载才能恢复。`,
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      await K.assetDelete(el.dataset.assetKind, el.dataset.assetDel)
      const arr = assetSelOf(el.dataset.assetKind)
      const idx = arr.indexOf(el.dataset.assetDel)
      if (idx >= 0) arr.splice(idx, 1)
      await refreshState(); if (el.dataset.assetKind === 'mod') loadModScan(true); render(); toast('已删除', 'ok')
    },
  })))
  root.querySelectorAll('[data-asset-open]').forEach((el) => (el.onclick = () => K.assetOpen(el.dataset.assetOpen)))
  root.querySelectorAll('[data-upd-one]').forEach((el) => (el.onclick = () => updateOne(el.dataset.updOne)))
  root.querySelectorAll('[data-mr-update]').forEach((el) => (el.onclick = () => updateOne(el.dataset.mrUpdate)))
  // 收藏 / 置顶（资源与版本通用）
  root.querySelectorAll('[data-fav-kind]').forEach((el) => (el.onclick = async (e) => {
    e.preventDefault(); e.stopPropagation()
    try {
      const r = await K.favoriteToggle(el.dataset.favKind, el.dataset.favKey)
      await refreshState(); render()
      toast(r.favorite ? `已收藏并置顶：${el.dataset.favKey}` : `已取消置顶：${el.dataset.favKey}`, 'ok')
    } catch (err) { toast('收藏失败：' + String(err.message ?? err), 'err') }
  }))
  // 批量勾选
  root.querySelectorAll('input[data-sel-file][data-sel-kind]').forEach((el) => (el.onchange = () => {
    const kind = el.dataset.selKind
    const sel = assetSelOf(kind)
    const name = el.dataset.selFile
    const idx = sel.indexOf(name)
    if (el.checked && idx < 0) sel.push(name)
    if (!el.checked && idx >= 0) sel.splice(idx, 1)
    el.closest('.row')?.classList.toggle('sel-row', el.checked)
    syncBatchBar(kind)
  }))
  root.querySelectorAll('input[data-batch-all]').forEach((el) => (el.onchange = () => {
    const kind = el.dataset.batchAll
    const sel = assetSelOf(kind)
    sel.length = 0
    document.querySelectorAll(`input[data-sel-file][data-sel-kind="${kind}"]`).forEach((b) => {
      b.checked = el.checked
      if (el.checked) sel.push(b.dataset.selFile)
      b.closest('.row')?.classList.toggle('sel-row', el.checked)
    })
    syncBatchBar(kind)
  }))
  root.querySelectorAll('[data-batch-action][data-batch-kind]').forEach((el) => (el.onclick = () => batchAssetAct(el.dataset.batchKind, el.dataset.batchAction)))
  // 标签：编辑 / 按标签筛选
  root.querySelectorAll('[data-tag-edit]').forEach((el) => (el.onclick = (e) => {
    e.preventDefault(); e.stopPropagation()
    openTagEditor(el.dataset.tagEditKind, el.dataset.tagEditKey, el.dataset.tagEditLabel || '')
  }))
  root.querySelectorAll('[data-tag-filter]').forEach((el) => (el.onclick = (e) => {
    e.preventDefault(); e.stopPropagation()
    const kind = el.dataset.tagFilterKind
    const tag = el.dataset.tagFilter || ''
    setTagFilter(kind, tagFilterOf(kind) === tag ? '' : tag)
  }))
}

function bind() {
  const dismissErr = $('#dismiss-install-error')
  if (dismissErr) dismissErr.onclick = () => { S.installError = null; render() }
  const retryInstall = $('#retry-install')
  if (retryInstall) retryInstall.onclick = () => {
    const last = S.lastInstall
    if (!last || S.busy) return
    if (last.kind === 'loader') { S.pendingLoader = null; installWithLoader(last.mcVersion, last.loader, last.loaderVersion, last.recKeys ?? []) }
    else install(last.versionId)
  }
  const ciGo = $('#ci-go')
  if (ciGo) ciGo.onclick = () => startInstall(S.confirmInstall)
  const ciCancel = $('#ci-cancel')
  if (ciCancel) ciCancel.onclick = () => { S.confirmInstall = null; render() }
  const ciX = $('#ci-cancel-x')
  if (ciX) ciX.onclick = () => { S.confirmInstall = null; render() }
  const recInstall = $('#rec-install')
  if (recInstall) recInstall.onclick = () => installRecommended()
  $$('[data-go]').forEach((el) => (el.onclick = () => jumpFromEl(el)))
  $$('[data-select]').forEach((el) => (el.onclick = async () => {
    try {
      await K.setCurrentVersion(el.dataset.select)
      S.viewVersion = el.dataset.select
      S.updates = null
      S.modScan = null
      S.assetSel = {}
      await refreshState()
      render()
      toast('已切换到 ' + el.dataset.select, 'ok')
      if (S.page === 'mods') { loadUpdates(true); loadModScan(true) }
    } catch (e) { toast('切换版本失败：' + String(e.message ?? e), 'err') }
  }))
  $$('[data-launch]').forEach((el) => (el.onclick = () => launch(el.dataset.launch)))
  $$('[data-join]').forEach((el) => (el.onclick = () => {
    const srv = (S.st.servers ?? []).find((s) => s.id === el.dataset.join)
    if (srv) launch(S.st.selectedVersion, srv)
  }))
  $$('[data-srv-remove]').forEach((el) => (el.onclick = () => {
    const srv = (S.st.servers ?? []).find((s) => s.id === el.dataset.srvRemove)
    if (!srv) return
    modal({
      title: '删除服务器',
      desc: `确定从列表移除 <b>${esc(srv.addr || srv.host)}</b> 吗？只删除启动器保存的服务器条目，不会影响服务器本身。`,
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        try { await K.serverRemove(srv.id); await refreshState(); render(); loadServerPings(true); toast('已删除服务器 ' + (srv.addr || srv.host), 'ok') }
        catch (e) { toast('删除服务器失败：' + errText(e), 'err') }
      },
    })
  }))
  const refreshPings = $('#refresh-pings')
  if (refreshPings) refreshPings.onclick = () => loadServerPings(true)
  const as1 = $('#add-server'); if (as1) as1.onclick = openAddServer
  const as2 = $('#add-server2'); if (as2) as2.onclick = openAddServer
  $$('[data-delete]').forEach((el) => (el.onclick = () => confirmDelete(el.dataset.delete)))
  $$('[data-install]').forEach((el) => (el.onclick = () => install(el.dataset.install)))
  $$('[data-act]').forEach((el) => (el.onclick = () => (el.dataset.act === 'stop' ? stopGame() : launch(S.st.selectedVersion))))
  $$('[data-mod]').forEach((el) => (el.onclick = async () => {
    try { await K.toggleMod(el.dataset.mod); await refreshState(); render() }
    catch (e) { toast(String(e.message ?? e), 'err') }
  }))

  // 模组 / 光影 / 材质包 / 整合包
  $$('[data-atab]').forEach((el) => (el.onclick = () => {
    S.modsTab = el.dataset.atab
    S.assetSel = {}
    render()
    loadUpdates(false)
    loadModScan(false)
    if (S.modsTab === 'online') autoMrRefresh()
  }))
  bindAssetRowControls(document)
  if (S.page === 'mods') syncBatchBar(S.modsTab ?? 'mod')
  const aio = $('#asset-open-now'); if (aio) aio.onclick = () => K.assetOpen(aio.dataset.kind)
  const ai = $('#asset-import'); if (ai) ai.onclick = () => importAssets(ai.dataset.kind)
  const osn = $('#open-snapshots'); if (osn) osn.onclick = () => openSnapshotModal()
  const pi = $('#pack-import'); if (pi) pi.onclick = () => importPack()
  const pi2 = $('#pack-import2'); if (pi2) pi2.onclick = () => importPack()
  $$('[data-pack-apply]').forEach((el) => (el.onclick = () => applyPack(el.dataset.packApply)))

  // 推荐模组：模组页一键安装
  $$('[data-rec-quick]').forEach((el) => (el.onclick = () => recQuickInstall(el.dataset.recQuick)))
  $$('[data-rec-cancel]').forEach((el) => (el.onclick = () => cancelRecInstall()))
  $$('[data-scene]').forEach((el) => (el.onclick = () => {
    // 场景卡片没有可选中状态：点一下就直接下载并准备，同时清掉鼠标聚焦留下的框
    try { el.blur() } catch {}
    openPresetScene(el.dataset.scene)
  }))
  const recMore = $('#rec-more')
  if (recMore) recMore.onclick = () => { S.recOpen = !S.recOpen; render() }
  const recDl = $('#rec-go-download')
  if (recDl) recDl.onclick = () => openLoaderInstallForCurrent()

  // 在线资源库
  $$('[data-mrtype]').forEach((el) => (el.onclick = () => {
    const mr = ensureMr()
    mr.type = el.dataset.mrtype
    mr.results = []; mr.total = 0; mr.searched = false; mr.emptyKind = ''; mr.err = ''; mr.loadingMore = false; mr.moreErr = ''
    render(); mrSearch()
  }))
  $$('[data-mrloader]').forEach((el) => (el.onclick = () => {
    const mr = ensureMr()
    const k = el.dataset.mrloader
    const cur = curLoaderKey()
    mr.loaderOverride = (isModLoader(cur) && k === cur) ? '' : k
    mr.results = []; mr.total = 0; mr.searched = false; mr.emptyKind = ''
    render(); mrSearch()
  }))
  const mrFollow = $('#mr-follow-cur')
  if (mrFollow) mrFollow.onclick = () => {
    const mr = ensureMr()
    mr.loaderOverride = ''
    mr.results = []; mr.total = 0; mr.searched = false; mr.emptyKind = ''
    render(); mrSearch()
  }
  const toggleAllVer = () => {
    const mr = ensureMr()
    mr.allVersions = !mr.allVersions
    mr.results = []; mr.total = 0; mr.searched = false; mr.emptyKind = ''
    render(); mrSearch()
  }
  const allVer1 = $('#mr-allver'); if (allVer1) allVer1.onclick = toggleAllVer
  const allVer2 = $('#mr-allver2'); if (allVer2) allVer2.onclick = toggleAllVer
  $$('[data-mr-goto]').forEach((el) => (el.onclick = () => {
    const tab = el.dataset.mrTab || (el.dataset.mrGoto === 'download' ? 'installed' : '')
    if (tab) S.tab = tab
    if (el.dataset.mrGoto === 'download' && tab === 'remote' && S.loader === 'vanilla') S.loader = 'fabric'
    nav(el.dataset.mrGoto)
  }))
  const mrGoto = $('#mr-goto-download')
  if (mrGoto) mrGoto.onclick = () => { S.tab = 'installed'; nav('download') }
  const mrg = $('#mr-go'); if (mrg) mrg.onclick = () => mrSearch()
  const mrg2 = $('#mr-go2'); if (mrg2) mrg2.onclick = () => mrSearch()
  const mrr = $('#mr-reload'); if (mrr) mrr.onclick = () => mrSearch()
  const mrMore = $('#mr-more'); if (mrMore) mrMore.onclick = () => mrSearch({ more: true })
  $$('[data-mrsort]').forEach((el) => (el.onclick = () => {
    const mr = ensureMr()
    if (mr.sort === el.dataset.mrsort) return
    mr.sort = el.dataset.mrsort
    mr.results = []; mr.total = 0; mr.searched = false; mr.emptyKind = ''; mr.err = ''; mr.loadingMore = false; mr.moreErr = ''
    render(); mrSearch()
  }))
  $$('[data-mr-suggest]').forEach((el) => (el.onclick = () => {
    const mr = ensureMr()
    mr.q = el.dataset.mrSuggest
    const input = $('#mr-q')
    if (input) input.value = mr.q
    mr.results = []; mr.total = 0; mr.searched = false; mr.emptyKind = ''; mr.err = ''
    render(); mrSearch()
  }))
  const mrq = $('#mr-q')
  if (mrq) {
    mrq.oninput = () => { if (S.mr) S.mr.q = mrq.value }
    mrq.onkeydown = (e) => { if (e.key === 'Enter') mrSearch() }
  }
  $$('[data-mr-install]').forEach((el) => (el.onclick = () => mrInstall(el)))
  const updAll = $('#upd-all'); if (updAll) updAll.onclick = () => updateAll()
  const updCheck = $('#upd-check'); if (updCheck) updCheck.onclick = () => loadUpdates(true)
  const updHeadCheck = $('#upd-head-check'); if (updHeadCheck) updHeadCheck.onclick = () => loadUpdates(true)
  $$('[data-pack-open]').forEach((el) => (el.onclick = () => K.modpackOpen(el.dataset.packOpen)))
  $$('[data-pack-del]').forEach((el) => (el.onclick = () => modal({
    title: '删除整合包',
    desc: `删除「${el.dataset.packDel}」整个目录？已经铺到实例里的文件不会被删。`,
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      await K.modpackDelete(el.dataset.packDel)
      await refreshState(); render(); toast('整合包已删除', 'ok')
    },
  })))
  const accDeck = $('#home-acc-deck')
  if (accDeck) {
    accDeck.onclick = () => openAccountDrawer()
    accDeck.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAccountDrawer() } }
  }

  const beginnerTipBtn = $('#beginner-tip-btn')
  if (beginnerTipBtn) beginnerTipBtn.onclick = () => modal({
    title: '新手模式 · 四步开玩',
    desc: `<div class="beginner-modal-body">
      <p>跟着下面的顺序，第一次也能把游戏开起来：</p>
      <div class="bm-step"><b>1. 装版本</b><span>到「下载 → 在线下载」安装一个正式版，最新版或 1.20.1 都可以。</span></div>
      <div class="bm-step"><b>2. 装模组</b><span>想加优化或光影，先在「下载」给版本补装 Fabric / Forge 加载器，再到「模组 → 在线资源」搜索安装。</span></div>
      <div class="bm-step"><b>3. 存档联机</b><span>「存档」管理本地世界；「联机」添加服务器地址，启动时会自动进入。</span></div>
      <div class="bm-step"><b>4. 启动游戏</b><span>回到主页点「启动游戏」，首次启动会自动补齐缺失文件。</span></div>
      <p class="hint">教程页里有完成度清单和 12 条常见问题；关闭新手模式后，主页不再显示这条提示。</p>
    </div>`,
    altText: '打开新手教程',
    onAlt: () => openTutorial(),
    confirmText: '知道了',
    hideCancel: true,
  })

  const orb = $('#orb')
  if (orb) orb.onclick = () => (S.st.running ? stopGame() : launch(S.st.selectedVersion))
  const q = $('#quick-open')
  if (q) q.onclick = () => K.open('root')

  // 皮肤预览：canvas 真 3D 渲染；拖拽旋转逻辑在 Skin3D 内部处理
  const stage = $('#sk-stage')
  if (stage) {
    startSkinLoop()
  }
  startModalSkin()
  if (S.presetOpen) { startPresetPreview(); setupPresetScrollbar() } else { cleanupPresetScrollbar(); stopPresetPreview() }
  const presetCard = $('#home-presets')
  if (presetCard) {
    const openMore = (e) => { e.preventDefault(); openPresetModal() }
    const moreBtn = $('#home-preset-more')
    if (moreBtn) moreBtn.onclick = openMore
    const addBtn = $('#home-preset-add')
    if (addBtn) addBtn.onclick = openMore
    $$('.hm-ps-apply').forEach((el) => {
      el.onclick = () => applyHomePreset(el.dataset.presetId)
    })
  }
  const psClose = $('#ps-close')
  if (psClose) psClose.onclick = closePresetModal
  const psMask = $('.preset-mask')
  if (psMask) psMask.onclick = (e) => { if (e.target === psMask) closePresetModal() }
  $$('.ps-item').forEach((el) => {
    const pick = () => applyPresetItem(el.dataset.psId)
    el.onclick = pick
    el.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() }
    }
  })
  $$('.ps-item-del').forEach((btn) => {
    const remove = (e) => {
      e.preventDefault()
      e.stopPropagation()
      deletePresetSkinFlow(btn.dataset.psDel)
    }
    btn.onclick = remove
    btn.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') remove(e)
    }
  })
  const psExport = $('#ps-export')
  if (psExport) psExport.onclick = async () => {
    const txt = $('#ps-export-txt')
    const old = txt ? txt.textContent : ''
    psExport.disabled = true
    if (txt) txt.textContent = '导出中…'
    try {
      const r = await K.presetSkinExport()
      toast(`已导出到桌面：${r.name}`, 'ok')
    } catch (e) {
      toast('导出失败：' + errText(e), 'err')
    } finally {
      if (psExport.isConnected) {
        psExport.disabled = false
        if (txt) txt.textContent = old
      }
    }
  }
  const psAdd = $('#ps-add')
  if (psAdd) psAdd.onclick = async () => {
    psAdd.disabled = true
    const old = psAdd.textContent
    psAdd.textContent = '添加中…'
    try {
      const r = await K.presetSkinAdd()
      if (!r) { psAdd.disabled = false; psAdd.textContent = old; return }
      await refreshState()
      const ids = r.ids || []
      if (r.added && ids.length) S.presetSel = ids[ids.length - 1]
      render()
      if (r.failed) toast(r.added ? `已添加 ${r.added} 个，${r.failed} 个失败：${r.error}` : `添加失败：${r.error}`, r.added ? 'ok' : 'err')
      else if (r.added) toast(`已添加 ${r.added} 个预设皮肤`, 'ok')
      requestAnimationFrame(() => {
        const hit = [...document.querySelectorAll('.ps-item')].find((el) => el.dataset.psId === S.presetSel)
        hit?.scrollIntoView({ block: 'nearest' })
      })
    } catch (e) {
      psAdd.disabled = false
      psAdd.textContent = old
      toast('添加失败：' + errText(e), 'err')
    }
  }
  const psDel = $('#ps-del')
  if (psDel) psDel.onclick = () => { if (S.presetSel) deletePresetSkinFlow(S.presetSel) }
  const closeSkin = () => { if (!S.skinOpen) return; S.skinOpen = false; S.capeBusy = ''; if (skModal) { skModal.destroy(); skModal = null } render() }
  const sch = $('#skin-change')
  if (sch) sch.onclick = () => { S.skinOpen = true; S.capeBusy = ''; render() }
  const scancel = $('#skin-cancel')
  if (scancel) scancel.onclick = closeSkin
  const sdone = $('#skin-done')
  if (sdone) sdone.onclick = closeSkin
  const smask = $('.skin-mask')
  if (smask) smask.onclick = (e) => { if (e.target === smask) closeSkin() }
  const si = $('#skin-import')
  if (si) si.onclick = async () => {
    if (!currentAccount()) { toast('请先添加账户', 'err'); return }
    try {
      const r = await K.skinImport()
      if (!r) return
      await refreshState(); render()
      toast('皮肤已导入，引擎里立即生效预览', 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  const sr = $('#skin-reset')
  if (sr) sr.onclick = async () => {
    const accNow = currentAccount()
    if (!accNow) { toast('请先添加账户', 'err'); return }
    if (accNow.type === 'microsoft' && !S.st.skin.imported && !(S.st.skin.premiumName && S.st.skin.premiumName !== accNow.name)) return
    if (accNow.type !== 'microsoft' && S.st.skin.source === 'default') return
    try {
      await K.skinReset()
      // 正版：清掉本地缓存后再从账号拉一次官方皮肤，保证预览立刻回到官方外观
      if (accNow.type === 'microsoft') { try { await K.appearanceRefresh() } catch {} }
      await refreshState(); render()
      toast(accNow.type === 'microsoft' ? '已恢复官方皮肤' : '已恢复默认皮肤', 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  /* 正版专属：把 PNG 真正上传到微软账号（游戏内生效） */
  const suBtn = $('#skin-upload-btn')
  if (suBtn) suBtn.onclick = async () => {
    const variant = $('#skin-variant')?.value === 'slim' ? 'slim' : 'classic'
    suBtn.disabled = true
    const old = suBtn.textContent
    suBtn.textContent = '上传中…'
    try {
      const r = await K.skinUpload(variant)
      if (r) { await refreshState(); render(); toast('已上传到微软账号，进入正版服务器就能看到', 'ok') }
      else { suBtn.disabled = false; suBtn.textContent = old }
    } catch (e) {
      suBtn.disabled = false
      suBtn.textContent = old
      toast(String(e.message ?? e), 'err')
    }
  }
  /* 正版专属：重新从账号拉皮肤与披风 */
  const arBtn = $('#appearance-refresh')
  if (arBtn) arBtn.onclick = async () => {
    arBtn.disabled = true
    arBtn.textContent = '刷新中…'
    try {
      const st2 = await K.appearanceRefresh()
      await refreshState(); render()
      toast(`已刷新：${st2?.capes?.length ?? 0} 个披风${st2?.cape?.has ? '，当前已佩戴' : ''}`, 'ok')
    } catch (e) {
      arBtn.disabled = false
      arBtn.textContent = '刷新外观'
      toast(String(e.message ?? e), 'err')
    }
  }
  /* 弹窗预览：正面 / 背面 快速切换 */
  const faceFront = $('#sk-face-front')
  if (faceFront) faceFront.onclick = () => { if (skModal) { skModal.yaw = 0; skModal.pitch = 0.08; skModal.draw() } }
  const faceBack = $('#sk-face-back')
  if (faceBack) faceBack.onclick = () => { if (skModal) { skModal.yaw = Math.PI; skModal.pitch = 0.08; skModal.draw() } }
  /* 正版专属：脱下当前披风，同样点一下直接生效，失败/超时给出明确提示，并留撤销兜底 */
  const capeClearBtn = $('#cape-clear')
  if (capeClearBtn) capeClearBtn.onclick = async () => {
    if (capeClearBtn.disabled || S.capeBusy) return
    const before = (S.st?.skin?.capes || []).find((c) => c.active)?.id || ''
    if (!before) return
    S.capeBusy = '__clear__'
    try { render() } catch {}
    try {
      const st2 = await Promise.race([
        K.capeApply(''),
        new Promise((_, rej) => setTimeout(() => rej(new Error('脱下披风超时，请重试')), 20000)),
      ])
      S.capeBusy = ''
      S.st = { ...S.st, skin: st2 }
      render()
      toast('已脱下披风', 'ok', {
        action: '撤销',
        duration: 8000,
        onAction: async () => {
          try {
            const back = await K.capeApply(before)
            S.capeBusy = ''
            S.st = { ...S.st, skin: back }
            render()
            toast('已撤销，披风换回原来那件', 'ok')
          } catch (e) {
            S.capeBusy = ''
            try { render() } catch {}
            toast(String(e.message ?? e), 'err')
          }
        },
      })
    } catch (e) {
      S.capeBusy = ''
      try { render() } catch {}
      toast(String(e.message ?? e), 'err')
    } finally {
      if (S.capeBusy) { S.capeBusy = ''; try { render() } catch {} }
    }
  }
  /* 正版专属：点披风卡片直接切（不再弹确认条），切完给一个「撤销」兜底 */
  $$('[data-cape-apply]').forEach((el) => (el.onclick = async () => {
    if (el.disabled || S.capeBusy) return
    const id = el.dataset.capeApply
    const before = (S.st?.skin?.capes || []).find((c) => c.active)?.id || ''
    if (!id || id === before) return
    S.capeBusy = id
    try { render() } catch {}
    try {
      // 兜底：万一跨进程调用卡住，20 秒后也会给出结果，不至于「切换中…」一直转
      const st2 = await Promise.race([
        K.capeApply(id),
        new Promise((_, rej) => setTimeout(() => rej(new Error('切换披风超时，请重试')), 20000)),
      ])
      S.capeBusy = ''
      S.st = { ...S.st, skin: st2 }
      render()
      const name = (st2?.capes || []).find((c) => c.active)?.alias || '新披风'
      toast(`已切换到「${name}」`, 'ok', before
        ? {
            action: '撤销',
            duration: 8000,
            onAction: async () => {
              const back = await K.capeApply(before)
              S.capeBusy = ''
              S.st = { ...S.st, skin: back }
              render()
              toast('已撤销，披风换回原来那件', 'ok')
            },
          }
        : {})
    } catch (e) {
      S.capeBusy = ''
      try { render() } catch {}
      toast(String(e.message ?? e), 'err')
    } finally {
      // 无论成功失败都清掉「切换中」，避免卡片一直点不动
      if (S.capeBusy) { S.capeBusy = ''; try { render() } catch {} }
    }
  }))
  const pn = $('#premium-skin-name')
  const pg = $('#premium-skin-get')
  if (pn && pg) {
    const submitPremium = async () => {
      const name = pn.value.trim()
      if (!name) { toast('请输入正版玩家名', 'err'); pn.focus(); return }
      pg.disabled = true
      const oldLabel = pg.textContent
      pg.textContent = '获取中…'
      try {
        await K.skinPremium(name)
        await refreshState(); render()
        toast(`已使用 ${name} 的正版皮肤预览与头像`, 'ok')
      } catch (e) {
        toast(String(e.message ?? e), 'err')
        pg.disabled = false
        pg.textContent = oldLabel
      }
    }
    pg.onclick = submitPremium
    pn.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submitPremium() } }
  }

  $$('[data-tab]').forEach((el) => (el.onclick = () => {
    S.tab = el.dataset.tab
    render()
    if (S.tab === 'remote' && !S.remote && !S.remoteLoading) loadRemote()
  }))
  $$('#ver-filter button').forEach((b) => (b.onclick = () => { S.filter = b.dataset.f; render() }))
  $$('#loader-seg button').forEach((b) => (b.onclick = () => {
    S.loader = b.dataset.loader
    S.pendingLoader = null
    render()
  }))
  $$('[data-pick-loader]').forEach((el) => (el.onclick = () => pickLoader(el.dataset.pickLoader)))
  $$('[data-view-version]').forEach((el) => (el.onclick = (e) => {
    if (e.target.closest('button, select, input, a')) return
    S.viewVersion = el.dataset.viewVersion
    render()
  }))
  $$('[data-ver-find]').forEach((el) => (el.onclick = () => {
    const id = el.dataset.verFind
    const remoteList = S.remote?.versions ?? []
    const installed = S.st.versions?.find((x) => x.id === id)
    const kw = remoteList.some((v) => v.id === id) ? id : (installed?.mcVersion || '')
    if (S.tab === 'remote' && kw && remoteList.some((v) => v.id.includes(kw))) {
      S.search = kw
      S.filter = 'all'
      render()
      return
    }
    S.tab = 'installed'
    S.viewVersion = id
    render()
    toast(`已切到版本管理查看 ${id}`, 'ok')
  }))
  const vhToggle = $('#ver-help-toggle')
  if (vhToggle) vhToggle.onclick = () => { S.verHelpOpen = !S.verHelpOpen; render() }
  const vhClose = $('#ver-help-close')
  if (vhClose) vhClose.onclick = () => { S.verHelpOpen = false; render() }
  const vhMask = $('.ver-help-mask')
  if (vhMask) vhMask.onclick = (e) => { if (e.target === vhMask) { S.verHelpOpen = false; render() } }
  const lvs = $('#loader-ver-sel')
  if (lvs) lvs.onchange = () => { if (S.pendingLoader) S.pendingLoader.ver = lvs.value }
  // 推荐模组勾选：分组 / 单个模组 / 物品配方查询三选一
  $$('[data-rec-group]').forEach((el) => (el.onchange = () => {
    const pl = S.pendingLoader
    if (!pl?.rec) return
    pl.rec.groups[el.dataset.recGroup] = el.checked
    render()
  }))
  $$('[data-rec-item]').forEach((el) => (el.onchange = () => {
    const pl = S.pendingLoader
    if (!pl?.rec) return
    pl.rec.items[el.dataset.recItem] = el.checked
    render()
  }))
  $$('[data-rec-choice]').forEach((el) => (el.onchange = () => {
    const pl = S.pendingLoader
    if (!pl?.rec) return
    pl.rec.choices[el.dataset.recChoice] = el.value
    render()
  }))
  const lgo = $('#loader-go')
  if (lgo) lgo.onclick = () => {
    const pl = S.pendingLoader
    if (!pl) return
    const sel = $('#loader-ver-sel')
    if (sel) pl.ver = sel.value
    if (!pl.ver) { toast('先选一个加载器版本', 'err'); return }
    installWithLoader(pl.mc, pl.loader, pl.ver)
  }
  const lcancel = $('#loader-cancel')
  if (lcancel) lcancel.onclick = () => {
    if (S.busy) return
    S.pendingLoader = null
    render()
  }
  const pmask = $('.pending-mask')
  if (pmask) pmask.addEventListener('click', (e) => {
    if (e.target.classList.contains('pending-mask') && !S.busy) {
      S.pendingLoader = null
      render()
    }
  })
  const sInput = $('#ver-search')
  if (sInput) {
    sInput.oninput = () => {
      S.search = sInput.value
      render()
      const again = $('#ver-search')
      if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length) }
    }
  }
  const lr = $('#load-remote')
  if (lr) lr.onclick = () => loadRemote()

  const ov = $('#open-versions'); if (ov) ov.onclick = () => K.open('versions')
  const setCurViewBtn = $('#set-current-viewed')
  if (setCurViewBtn) setCurViewBtn.onclick = async () => {
    const id = setCurViewBtn.dataset.version
    if (!id) return
    setCurViewBtn.disabled = true
    try {
      await K.setCurrentVersion(id)
      S.viewVersion = id
      S.updates = null; S.modScan = null
      await refreshState(); render()
      toast('已切换到 ' + id, 'ok')
      if (S.page === 'mods') { loadUpdates(true); loadModScan(true) }
    } catch (e) {
      setCurViewBtn.disabled = false
      toast('切换版本失败：' + errText(e), 'err')
    }
  }
  const dupBtn = $('#dup-instance')
  if (dupBtn) dupBtn.onclick = () => {
    const src = dupBtn.dataset.version
    modal({
      title: '复制实例',
      desc: `复制 <b>${esc(src)}</b> 的版本文件和实例目录（mods / config / 存档 / 材质光影），并同步模组台账。`,
      input: { placeholder: '新版本名称，例如 1.20.1-copy', value: `${src}-copy`, maxlength: 64 },
      confirmText: '复制',
      onConfirm: async (val) => {
        const r = await K.duplicateVersion(src, val)
        S.viewVersion = r.id
        await refreshState(); render()
        toast(`已复制为 ${r.id}${r.mods ? `（含 ${r.mods} 条模组台账）` : ''}`, 'ok')
      },
    })
  }
  const renBtn = $('#rename-instance')
  if (renBtn) renBtn.onclick = () => {
    const src = renBtn.dataset.version
    modal({
      title: '重命名实例',
      desc: `把 <b>${esc(src)}</b> 改成新名称，会同步改版本目录名、模组台账和配置引用。`,
      input: { placeholder: '新的版本名称', value: src, maxlength: 64 },
      confirmText: '重命名',
      onConfirm: async (val) => {
        const r = await K.renameVersion(src, val)
        if (S.viewVersion === src) S.viewVersion = r.id
        S.updates = null; S.modScan = null; S.mr = null
        await refreshState(); render()
        toast(`已重命名为 ${r.id}`, 'ok')
      },
    })
  }
  const expBtn = $('#export-instance')
  if (expBtn) expBtn.onclick = async () => {
    if (expBtn.disabled) return
    expBtn.disabled = true
    try {
      const r = await K.instanceExport(expBtn.dataset.exportVersion)
      if (!r) return
      const parts = [`${r.mods} 模组`, `${r.packs} 材质`, `${r.shaders} 光影`]
      if (r.options) parts.push('options.txt')
      toast(`已导出整合包：${r.name}（${parts.join(' · ')}）`, 'ok')
      try { await K.reveal(r.path) } catch {}
    } catch (e) {
      toast('导出整合包失败：' + String(e.message ?? e), 'err')
    } finally { expBtn.disabled = false }
  }
  const ov2 = $('#open-versions2'); if (ov2) ov2.onclick = () => K.open('versions')
  const or2 = $('#open-root2'); if (or2) or2.onclick = () => K.open('root')
  const om = $('#open-mods'); if (om) om.onclick = () => K.open('mods')
  const om2 = $('#open-mods2'); if (om2) om2.onclick = () => K.open('mods')
  const osv = $('#open-saves'); if (osv) osv.onclick = () => K.open('saves')
  const obk = $('#open-backups'); if (obk) obk.onclick = () => K.open('backups')
  const oroot = $('#open-root'); if (oroot) oroot.onclick = () => K.open('root')
  $$('#pane [data-open-dir]').forEach((b) => (b.onclick = () => K.open(b.dataset.openDir)))
  const csc = $('#create-shortcut')
  if (csc) csc.onclick = async () => {
    csc.disabled = true
    try {
      const r = await K.createShortcut()
      toast(r.replaced ? '桌面快捷方式已更新' : '桌面快捷方式已创建', 'ok')
    } catch (e) { toast('创建快捷方式失败：' + String(e.message ?? e), 'err') }
    finally { csc.disabled = false }
  }
  $$('[data-open-save]').forEach((el) => (el.onclick = async () => {
    try { await K.saveOpen(el.dataset.openSave) }
    catch (e) { toast('打开存档文件夹失败：' + String(e.message ?? e), 'err') }
  }))
  $$('[data-backup-save]').forEach((el) => (el.onclick = async () => {
    const name = el.dataset.backupSave
    el.disabled = true
    try {
      const r = await K.backupSave(name, S.st.selectedVersion)
      await refreshState(); render()
      toast(`已备份 ${name}（${fmtSize(r.size)}）`, 'ok')
    } catch (e) { toast('备份失败：' + String(e.message ?? e), 'err'); el.disabled = false }
  }))
  const swAutoSave = $('#sw-autosave')
  if (swAutoSave) swAutoSave.onclick = async () => {
    const next = S.st.config.saveAutoBackup === false
    await K.config({ saveAutoBackup: next })
    await refreshState(); render()
    toast(next ? '已开启自动备份存档：退出游戏后自动备份有改动的世界' : '已关闭自动备份存档', 'ok')
  }
  const saveKeepSel = $('#save-auto-keep')
  if (saveKeepSel) saveKeepSel.onchange = async () => {
    await K.config({ saveAutoBackupKeep: Number(saveKeepSel.value) || 8 })
    await refreshState(); render()
    toast(`每个世界保留最近 ${S.st.config.saveAutoBackupKeep} 份自动备份`, 'ok')
  }
  const saveIntSel = $('#save-auto-interval')
  if (saveIntSel) saveIntSel.onchange = async () => {
    await K.config({ saveAutoBackupIntervalMin: Number(saveIntSel.value) || 30 })
    await refreshState(); render()
    toast(`游戏运行中每 ${S.st.config.saveAutoBackupIntervalMin} 分钟检查并备份有改动的存档`, 'ok')
  }
  const saveBackupAll = $('#save-backup-all')
  if (saveBackupAll) saveBackupAll.onclick = async () => {
    if (saveBackupAll.disabled) return
    saveBackupAll.disabled = true
    const old = saveBackupAll.textContent
    saveBackupAll.textContent = '正在备份全部存档…'
    try {
      const r = await K.backupAllSaves(S.st.selectedVersion)
      await refreshState()
      if (S.page === 'saves') render()
      const n = r?.backedUp?.length ?? 0
      const failed = r?.failed?.length ?? 0
      if (failed) toast(`已备份 ${n} 个存档，失败 ${failed} 个`, 'err')
      else if (n) toast(`已备份全部存档：${n} 个（${r.backedUp.map((x) => x.world).join('、')}）`, 'ok')
      else toast('当前实例还没有可备份的存档', 'err')
    } catch (e) {
      toast('备份全部存档失败：' + errText(e), 'err')
      if (saveBackupAll.isConnected) { saveBackupAll.disabled = false; saveBackupAll.textContent = old }
    }
  }
  $$('[data-backup-filter]').forEach((el) => (el.onclick = () => {
    S.saveBackupFilter = el.dataset.backupFilter || 'all'
    render()
  }))
  const refreshSaves = $('#refresh-saves')
  if (refreshSaves) refreshSaves.onclick = async () => {
    if (refreshSaves.disabled) return
    refreshSaves.disabled = true
    try {
      await refreshState()
      if (S.page === 'saves') render()
      toast('存档列表已刷新', 'ok')
    } catch (e) {
      toast('刷新存档失败：' + String(e.message ?? e), 'err')
      refreshSaves.disabled = false
    }
  }
  const scanSaves = $('#scan-import-saves')
  if (scanSaves) scanSaves.onclick = async () => {
    if (S.saveScanning) return
    S.saveScanning = true
    render()
    try {
      const r = await K.scanImportSaves()
      await refreshState()
      S.saveScanning = false
      render()
      showSaveScanResult(r)
    } catch (e) {
      S.saveScanning = false
      render()
      toast('检测存档失败：' + String(e.message ?? e), 'err')
    }
  }
  $$('[data-restore-backup]').forEach((el) => (el.onclick = () => {
    const file = el.dataset.restoreBackup
    const targetVid = el.dataset.restoreVersion || S.st.selectedVersion
    modal({
      title: '还原存档备份',
      desc: `用「${esc(file)}」覆盖版本 <b>${esc(targetVid)}</b> 的当前同名存档？建议先关闭游戏，现有存档会被备份内容替换。`,
      confirmText: '还原',
      onConfirm: async () => {
        const r = await K.restoreSaveBackup(file, targetVid || S.st.selectedVersion)
        await refreshState(); render()
        toast(`存档「${r.world}」已还原`, 'ok')
      },
    })
  }))
  $$('[data-del-backup]').forEach((el) => (el.onclick = () => modal({
    title: '删除存档备份',
    desc: `删除备份「${el.dataset.delBackup}」？删除后无法恢复。`,
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      await K.deleteSaveBackup(el.dataset.delBackup)
      await refreshState(); render()
      toast('备份已删除', 'ok')
    },
  })))

  /* 截图画廊 */
  const shotItems = () => S.gallery?.items ?? []
  const openShotPreview = (it) => {
    if (!it) return
    modal({
      title: it.name,
      desc: `<img class="shot-preview-img" src="${esc(it.url)}" alt="${esc(it.name)}"><div class="shot-preview-meta">${fmtSize(it.size)} · ${fmtDateTime(it.mtime)}</div>`,
      confirmText: '复制图片',
      altText: '在文件夹中显示',
      cancelText: '关闭',
      onConfirm: async () => { await K.screenshotCopy(it.name, S.gallery?.vid || S.st.selectedVersion); toast('图片已复制到剪贴板', 'ok') },
      onAlt: async () => { await K.screenshotReveal(it.name, S.gallery?.vid || S.st.selectedVersion) },
    })
  }
  const shots = $('#shots-refresh')
  if (shots) shots.onclick = async () => {
    if (shots.disabled) return
    shots.disabled = true
    try { await loadScreenshots(true); toast('截图已刷新', 'ok') } catch (e) { toast('刷新截图失败：' + errText(e), 'err') } finally { if (shots.isConnected) shots.disabled = false }
  }
  const shotsOpenDir = $('#shots-open-dir')
  if (shotsOpenDir) shotsOpenDir.onclick = () => K.open('screenshots')
  const shotsSelAll = $('#shots-select-all')
  if (shotsSelAll) shotsSelAll.onclick = () => {
    const g = S.gallery; if (!g) return
    if (g.sel.size === g.items.length && g.items.length) g.sel = new Set()
    else g.sel = new Set(g.items.map((x) => x.name))
    render()
  }
  const shotsDelSel = $('#shots-del-sel')
  if (shotsDelSel) shotsDelSel.onclick = () => {
    const g = S.gallery; if (!g || !g.sel.size) return
    const names = [...g.sel]
    modal({
      title: '删除所选截图',
      desc: `确定删除选中的 ${names.length} 张截图吗？删除后无法恢复，只会删除当前实例 screenshots 目录里的图片。`,
      confirmText: `删除 ${names.length} 张`,
      danger: true,
      onConfirm: async () => {
        const r = await K.screenshotsDeleteBatch(names, g.vid || S.st.selectedVersion)
        await loadScreenshots(true)
        const failed = r?.failed?.length ?? 0
        toast(failed ? `已删除 ${r.deleted?.length ?? 0} 张，失败 ${failed} 张` : `已删除 ${names.length} 张截图`, failed ? 'err' : 'ok')
      },
    })
  }
  $$('.shot-card').forEach((el) => {
    el.onclick = (e) => { if (e.target.closest('[data-shot-del],.shot-check')) return; openShotPreview(shotItems().find((x) => x.name === el.dataset.shotName)) }
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openShotPreview(shotItems().find((x) => x.name === el.dataset.shotName)) } }
  })
  $$('[data-shot-check]').forEach((cb) => (cb.onclick = (e) => e.stopPropagation()))
  $$('[data-shot-check]').forEach((cb) => (cb.onchange = () => {
    const g = S.gallery; if (!g) return
    if (cb.checked) g.sel.add(cb.dataset.shotCheck); else g.sel.delete(cb.dataset.shotCheck)
    render()
  }))
  $$('[data-shot-del]').forEach((btn) => (btn.onclick = (e) => {
    e.stopPropagation()
    const name = btn.dataset.shotDel
    modal({
      title: '删除截图',
      desc: `确定删除截图「${esc(name)}」吗？删除后无法恢复。`,
      confirmText: '删除',
      danger: true,
      onConfirm: async () => {
        await K.screenshotDelete(name, S.gallery?.vid || S.st.selectedVersion)
        await loadScreenshots(true)
        toast('截图已删除', 'ok')
      },
    })
  }))

  let msBgTimer = null
  let msAvatarTimer = null
  const stopMsBgWatch = () => {
    if (msBgTimer) clearInterval(msBgTimer)
    msBgTimer = null
  }
  const applyMsLoginSuccess = async (loggedId) => {
    await refreshState()
    try { applyTheme(S.st.config) } catch {}
    renderNav(); renderStatusbar(); renderDock(); render()
    toast('微软账户登录成功', 'ok')
    // 头像在后台下载，不影响登录成功；轮询到新头像后刷新账号叠卡与抽屉
    if (loggedId) {
      if (msAvatarTimer) clearInterval(msAvatarTimer)
      setTimeout(() => { try { K.avatarSync?.().catch(() => {}) } catch {} }, 500)
      const beforeAt = (S.st?.accounts || []).find((a) => a.id === loggedId)?.avatarAt || 0
      let tries = 0
      msAvatarTimer = setInterval(async () => {
        tries++
        try {
          const next = await K.state()
          const a = (next.accounts || []).find((x) => x.id === loggedId)
          if (!a) { clearInterval(msAvatarTimer); msAvatarTimer = null; return }
          if ((a.avatarAt || 0) !== beforeAt) {
            clearInterval(msAvatarTimer); msAvatarTimer = null
            S.st = next
            try { applyTheme(S.st.config) } catch {}
            renderNav(); renderStatusbar(); renderDock(); render()
          } else if (tries >= 12) { clearInterval(msAvatarTimer); msAvatarTimer = null }
        } catch { clearInterval(msAvatarTimer); msAvatarTimer = null }
      }, 800)
    }
  }
  const startMsBgWatch = () => {
    if (msBgTimer) return
    msBgTimer = setInterval(async () => {
      try {
        const st = await K.msLoginStatus()
        if (st.status === 'success') {
          stopMsBgWatch()
          await applyMsLoginSuccess(st.accountId)
        } else if (st.status === 'error') {
          stopMsBgWatch()
          toast('微软登录失败：' + (st.error || '请取消后重试'), 'err')
        } else if (st.status === 'idle') {
          stopMsBgWatch()
        }
      } catch {}
    }, 800)
  }
  const addMsFn = async () => {
    const root = $('#modal-root')
    let timer = null
    let r
    try { r = await K.msLoginStart() }
    catch (e) { toast('发起微软登录失败：' + String(e.message ?? e), 'err'); return }
    stopMsBgWatch()
    const cleanupModal = () => {
      if (timer) clearInterval(timer)
      timer = null
      clearModalEsc()
      root.innerHTML = ''
    }
    const refreshUi = () => refreshState().then(() => { renderNav(); renderStatusbar(); renderDock(); render() }).catch(() => {})
    const cancel = () => {
      cleanupModal()
      stopMsBgWatch()
      try { K.msLoginCancel() } catch {}
      refreshUi()
    }
    const hide = async () => {
      cleanupModal()
      try {
        const st = await K.msLoginStatus()
        if (st.status === 'success') { await applyMsLoginSuccess(st.accountId); return }
        if (st.status === 'pending') {
          startMsBgWatch()
          toast('登录授权会在后台继续，完成后自动显示账户', 'ok', { duration: 4000 })
        }
      } catch {}
      refreshUi()
    }
    let currentCode = r.userCode
    let currentUri = r.verificationUri || 'https://www.microsoft.com/link'
    let deadline = r.expiresAt || (Date.now() + (r.expiresIn || 900) * 1000)
    const initialHint = r.phase === 'exchanging'
      ? '微软网页授权已完成，正在获取 Minecraft 正版令牌…'
      : '在浏览器里输入登录码并点「允许」后，可点「登录完成」，等待时也会自动检测…'
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal">
          <div class="modal-head">
            <h3>微软正版登录</h3>
            <button class="icon-btn modal-x" id="ms-x" type="button" title="关闭" aria-label="关闭">×</button>
          </div>
          <p id="ms-desc">在浏览器打开 <b>${esc(currentUri)}</b>，输入下面这串代码并确认授权：</p>
          <div style="display:flex;align-items:center;gap:10px;margin:10px 0 6px">
            <span id="ms-code" style="font-size:28px;font-weight:700;letter-spacing:4px;font-family:var(--mono,monospace)">${esc(r.userCode)}</span>
            <button class="btn sm ghost" id="ms-copy">复制</button>
          </div>
          <div class="hint" id="ms-hint">${esc(initialHint)}</div>
          <div class="hint" id="ms-countdown"></div>
          <div class="err" id="modal-err"></div>
          <div class="acts">
            <button class="btn ghost" id="modal-cancel">取消</button>
            <button class="btn ghost" id="ms-open">打开浏览器</button>
            <button class="btn primary" id="ms-complete">登录完成</button>
          </div>
        </div>
      </div>`
    const hintEl = root.querySelector('#ms-hint')
    const countEl = root.querySelector('#ms-countdown')
    const errEl = root.querySelector('#modal-err')
    const completeBtn = root.querySelector('#ms-complete')
    const paintCountdown = () => {
      if (!countEl) return
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      if (left <= 0) { countEl.textContent = '登录码已过期，请取消后重新发起'; return }
      const mm = String(Math.floor(left / 60)).padStart(2, '0')
      const ss = String(left % 60).padStart(2, '0')
      countEl.textContent = `登录码剩余 ${mm}:${ss}`
    }
    paintCountdown()
    if (r.phase === 'exchanging') { completeBtn.disabled = true; completeBtn.textContent = '正在登录…' }
    root.querySelector('#modal-cancel').onclick = cancel
    root.querySelector('#ms-x').onclick = hide
    bindModalEsc(hide)
    root.querySelector('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) hide() })
    root.querySelector('#ms-copy').onclick = () => {
      try { navigator.clipboard.writeText(currentCode); toast('已复制登录码', 'ok') } catch {}
    }
    root.querySelector('#ms-open').onclick = async () => {
      try { await K.openExternal(currentUri) }
      catch (e) { toast('打开浏览器失败：' + String(e.message ?? e), 'err') }
    }
    completeBtn.onclick = async () => {
      if (completeBtn.disabled) return
      completeBtn.disabled = true
      completeBtn.textContent = '检测中…'
      if (errEl) errEl.textContent = ''
      if (hintEl) hintEl.textContent = '正在向微软确认是否已完成授权…'
      try {
        const st = await K.msLoginCheckNow()
        if (!root.querySelector('#ms-hint')) return
        if (st.expiresAt) { deadline = st.expiresAt; paintCountdown() }
        if (st.status === 'success') {
          cleanupModal()
          await applyMsLoginSuccess(st.accountId)
          return
        }
        if (st.status === 'error' || st.status === 'idle') {
          if (errEl) errEl.textContent = st.error || (st.status === 'idle' ? '本次登录已取消，请重新发起' : '登录失败')
          if (hintEl) hintEl.textContent = '登录没有完成，可取消后重新发起'
          completeBtn.textContent = '登录完成'
          return
        }
        if (hintEl) hintEl.textContent = st.message || '还没检测到授权完成，请先在浏览器里输入登录码并点「允许」'
        completeBtn.textContent = '登录完成'
        completeBtn.disabled = false
      } catch (e) {
        if (errEl) errEl.textContent = '检测失败：' + String(e.message ?? e)
        if (hintEl) hintEl.textContent = '可以再点一次「登录完成」重试'
        completeBtn.textContent = '登录完成'
        completeBtn.disabled = false
      }
    }
    timer = setInterval(async () => {
      paintCountdown()
      try {
        const st = await K.msLoginStatus()
        const hint = root.querySelector('#ms-hint')
        if (!hint) { clearInterval(timer); timer = null; return }
        if (st.expiresAt) deadline = st.expiresAt
        if (st.userCode && st.userCode !== currentCode) {
          currentCode = st.userCode
          if (st.verificationUri) currentUri = st.verificationUri
          const codeEl = root.querySelector('#ms-code')
          if (codeEl) codeEl.textContent = currentCode
        }
        if (st.phase === 'exchanging') {
          hint.textContent = st.message || '微软网页授权已完成，正在获取 Minecraft 正版令牌…'
          completeBtn.disabled = true
          completeBtn.textContent = '正在登录…'
        } else if (st.status === 'pending' && st.checking) {
          completeBtn.disabled = true
          completeBtn.textContent = '检测中…'
        }
        if (st.status === 'success') {
          cleanupModal()
          await applyMsLoginSuccess(st.accountId)
        } else if (st.status === 'error') {
          clearInterval(timer); timer = null
          const err = root.querySelector('#modal-err')
          if (err) err.textContent = st.error || '登录失败'
          if (hint) hint.textContent = '登录失败，可取消后重试'
          completeBtn.disabled = true
        } else if (st.status === 'idle') {
          clearInterval(timer); timer = null
        }
      } catch {}
      // 500ms 查一次：后端一拿到令牌就能马上报成功，不用再等 2 秒的轮询空档
    }, 500)
  }
  const addMs = $('#add-ms')
  if (addMs) addMs.onclick = addMsFn
  const addMs3 = $('#add-ms3')
  if (addMs3) addMs3.onclick = addMsFn

  const javaToggle = $('#java-list-toggle')
  if (javaToggle) javaToggle.onclick = () => {
    S.javaListOpen = !S.javaListOpen
    render()
  }
  const javaDeck = $('#java-deck')
  if (javaDeck) {
    // 重渲染会重建这张卡，键盘操作后要把焦点还回去，否则 Space 展开后 Enter 就收不起来了
    const toggleDeck = () => {
      S.javaDeckOpen = !S.javaDeckOpen
      render()
      const next = $('#java-deck')
      if (next) { try { next.focus({ preventScroll: true }) } catch { next.focus() } }
    }
    javaDeck.onclick = toggleDeck
    javaDeck.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleDeck() }
    }
  }
  const jr = $('#java-refresh')
  if (jr) jr.onclick = async () => {
    try {
      const jl = await K.javaList(true)
      S.st.java = { ...S.st.java, ...jl, ready: jl.list.length > 0 }
      S.javaStatus = await K.javaStatus()
      render()
      toast('Java 已重新检测', 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  const jfix = $('#java-fix')
  if (jfix) jfix.onclick = async () => {
    if (S.busy) return
    S.installError = null
    S.busy = 'install'
    S.installPct = 0
    S.instVersion = 'Java 运行时'
    S.progress = { stage: 'java', percent: 0, message: '检查缺失的 Java…' }
    render()
    try {
      const r = await K.javaInstallMissing()
      const failed = r?.failed ?? []
      const ok = r?.installed ?? []
      if (failed.length) {
        const msg = failed.map((f) => `Java ${f.major}：${f.error}`).join('；')
        S.installError = msg
        toast('Java 下载失败 — ' + msg, 'err')
      } else {
        toast(ok.length ? `已补齐 Java ${ok.map((x) => x.major).join('、')}` : '需要的 Java 都已就绪', 'ok')
      }
    } catch (e) {
      const msg = String(e?.message ?? e)
      S.installError = msg
      toast('Java 下载失败：' + msg, 'err')
    } finally {
      S.busy = null
      S.progress = null
      S.instVersion = ''
      S.javaStatus = null
      await refreshState()
      render()
    }
  }
  const ja = $('#java-add')
  if (ja) ja.onclick = async () => {
    try {
      const r = await K.javaAdd()
      if (!r) return
      await refreshState(); render()
      toast(`已添加 Java ${r.major ?? ''}`, 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  $$('[data-java-remove]').forEach((el) => (el.onclick = async () => {
    try {
      await K.javaRemove(el.dataset.javaRemove)
      await refreshState(); render()
      toast('已从列表移除', 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }))
  $$('[data-java-bind]').forEach((el) => (el.onchange = async () => {
    const vid = el.dataset.javaBind
    try {
      if (el.value) await K.javaBind(vid, el.value)
      else await K.javaUnbind(vid)
      await refreshState(); render()
      toast(el.value ? `已为 ${vid} 绑定 Java` : `已解除 ${vid} 的 Java 绑定`, 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err'); render() }
  }))
  const langSel = $('#lang-select')
  if (langSel) langSel.onchange = async () => {
    const v = langSel.value
    try {
      await K.config({ lang: v })
      await refreshState()
      await setUiLang(v)
      // 切回 zh_cn 时词典为空、不会再把旧语言的文本翻回来，所以导航/状态栏/托盘也要重建
      renderNav(); renderStatusbar(); renderDock(); render()
      toast(`界面语言已切换：${langLabel(v, v)}`, 'ok')
    } catch (e) {
      toast('切换界面语言失败：' + String(e.message ?? e), 'err')
      await refreshState(); render()
    }
  }
  const swIso = $('#sw-isolation')
  if (swIso) swIso.onclick = () => {
    const cur = S.st.config.isolation !== false
    const next = !cur
    modal({
      title: next ? '开启版本隔离？' : '关闭版本隔离？',
      desc: next
        ? '开启后，每个版本按自己的目录（versions/<版本>/）查看模组、存档和配置。根目录里原有的 Mods / 存档不会丢，只是不再和这个版本共用；切换后看到的是另一套目录。确定开启吗？'
        : '关闭后，所有版本共用根目录的 mods / 存档 / 配置。原来隔离目录里的内容还在，不是丢了，只是切换后界面按共用目录显示。确定关闭吗？',
      confirmText: next ? '开启隔离' : '关闭隔离',
      danger: !next,
      onConfirm: async () => {
        await K.config({ isolation: next })
        S.modScan = null
        S.updates = null
        await refreshState(); render()
        toast(next ? '已开启版本隔离' : '已关闭版本隔离', 'ok')
      },
    })
  }
  const swSplash = $('#sw-splash')
  if (swSplash) swSplash.onclick = async () => {
    await K.config({ splash: S.st.config.splash === false })
    await refreshState(); render()
  }
  const appUpdSaveBtn = $('#update-url-save')
  const updUrlInput = $('#update-url')
  const updUrlErr = $('#update-url-err')
  const setUpdUrlError = (msg) => {
    if (updUrlInput) { updUrlInput.classList.toggle('invalid', !!msg); updUrlInput.setAttribute('aria-invalid', msg ? 'true' : 'false') }
    if (updUrlErr) updUrlErr.textContent = msg || ''
  }
  if (updUrlInput) updUrlInput.oninput = () => setUpdUrlError('')
  if (appUpdSaveBtn) appUpdSaveBtn.onclick = async () => {
    setUpdUrlError('')
    try {
      const raw = String($('#update-url')?.value || '').trim()
      const v = await K.appUpdateValidateUrl(raw)
      await K.config({ updateUrl: v })
      await refreshState()
      S.appUpdateInfo = await K.appUpdateInfo().catch(() => S.appUpdateInfo)
      S.appUpdateCheck = null; S.appUpdateError = ''; S.appUpdateMsg = ''
      render()
      toast(v ? '更新清单地址已保存' : '已清空更新清单地址', 'ok')
    } catch (e) {
      const msg = errText(e)
      setUpdUrlError(msg)
      updUrlInput?.focus()
      toast('保存更新地址失败：' + msg, 'err')
    }
  }
  const appUpdCheckBtn = $('#update-check')
  if (appUpdCheckBtn) appUpdCheckBtn.onclick = async () => {
    if (S.appUpdateBusy) return
    S.appUpdateBusy = 'check'; S.appUpdateError = ''; S.appUpdateMsg = ''
    render()
    try {
      const r = await K.appUpdateCheck()
      S.appUpdateCheck = r
      S.appUpdateInfo = await K.appUpdateInfo().catch(() => S.appUpdateInfo)
      toast(r.hasUpdate ? `发现新版本 v${r.latestVersion}` : `已是最新版本 v${r.currentVersion}`, 'ok')
    } catch (e) {
      S.appUpdateError = errText(e)
      S.appUpdateCheck = null
      toast(S.appUpdateError, 'err')
    } finally {
      S.appUpdateBusy = ''
      render()
    }
  }
  const appUpdDownloadBtn = $('#update-download')
  if (appUpdDownloadBtn) appUpdDownloadBtn.onclick = async () => {
    if (S.appUpdateBusy || !S.appUpdateCheck) return
    S.appUpdateBusy = 'download'; S.appUpdateError = ''; S.appUpdateMsg = '准备下载更新包…'
    render()
    try {
      const r = await K.appUpdateDownload(S.appUpdateCheck)
      S.appUpdateMsg = `更新包 v${r.version} 下载完成并校验通过（${(r.size / 1048576).toFixed(1)} MB）`
      S.appUpdateInfo = await K.appUpdateInfo().catch(() => S.appUpdateInfo)
      toast(`更新包 v${r.version} 已下载并通过 SHA256 校验`, 'ok')
    } catch (e) {
      S.appUpdateError = errText(e)
      S.appUpdateMsg = ''
      toast(S.appUpdateError, 'err')
    } finally {
      S.appUpdateBusy = ''
      render()
    }
  }
  const appUpdApplyBtn = $('#update-apply')
  if (appUpdApplyBtn) appUpdApplyBtn.onclick = () => {
    if (S.appUpdateBusy) return
    const pend = S.appUpdateInfo?.pending
    if (!pend) { toast('没有已下载的更新包，请先检查更新并下载', 'err'); return }
    modal({
      title: `重启并更新到 v${pend.version}？`,
      desc: `启动器会先退出，再由更新脚本把程序文件替换为 v${pend.version}。不会覆盖 .minecraft 里的存档、模组和配置；替换失败会自动回滚并保留旧版本。`,
      confirmText: '重启并更新',
      onConfirm: async () => {
        S.appUpdateBusy = 'apply'; S.appUpdateError = ''; S.appUpdateMsg = '正在启动替换脚本，启动器即将退出…'
        render()
        try {
          await K.appUpdateApply({ version: pend.version })
          toast('更新脚本已启动，启动器即将退出并重启', 'ok')
        } catch (e) {
          S.appUpdateBusy = ''
          S.appUpdateError = errText(e)
          S.appUpdateMsg = ''
          render()
          toast(S.appUpdateError, 'err')
        }
      },
    })
  }
  const swIme = $('#sw-imefix')
  if (swIme) swIme.onclick = async () => {
    await K.config({ imeFix: S.st.config.imeFix === false })
    await refreshState(); render()
  }
  const swGamePerf = $('#sw-gameperf')
  if (swGamePerf) swGamePerf.onclick = async () => {
    try {
      const next = S.st.config.gamePerfMode === false
      await K.config({ gamePerfMode: next })
      await refreshState(); render()
      toast(next ? '已开启游戏时性能模式：游戏运行时暂停背景视频并降低轮询与动效' : '已关闭游戏时性能模式', 'ok')
    } catch (e) { toast('设置失败：' + String(e.message ?? e), 'err') }
  }
  const swAutoSnap = $('#sw-autosnap')
  if (swAutoSnap) swAutoSnap.onclick = async () => {
    try {
      const next = S.st.config.autoSnapshotBeforeLaunch === false
      await K.config({ autoSnapshotBeforeLaunch: next })
      await refreshState(); render()
      toast(next ? '已开启启动前自动快照' : '已关闭启动前自动快照', 'ok')
    } catch (e) { toast('设置失败：' + String(e.message ?? e), 'err') }
  }
  const swSessionSum = $('#sw-sessionsum')
  if (swSessionSum) swSessionSum.onclick = async () => {
    try {
      const next = S.st.config.sessionSummary === false
      await K.config({ sessionSummary: next })
      await refreshState(); render()
      toast(next ? '已开启退出游戏后显示会话摘要' : '已关闭退出游戏后的会话摘要弹窗（仍会本地记录）', 'ok')
    } catch (e) { toast('设置失败：' + String(e.message ?? e), 'err') }
  }
  const swTray = $('#sw-tray')
  if (swTray) swTray.onclick = async () => {
    try {
      await K.config({ tray: S.st.config.tray === false })
      await refreshState(); render()
      toast(S.st.config.tray === false ? '托盘图标已关闭' : '托盘图标已显示', 'ok')
    } catch (e) { toast('设置失败：' + String(e.message ?? e), 'err') }
  }
  const swMinTray = $('#sw-mintray')
  if (swMinTray) swMinTray.onclick = async () => {
    try {
      await K.config({ minimizeToTray: !S.st.config.minimizeToTray })
      await refreshState(); render()
    } catch (e) { toast('设置失败：' + String(e.message ?? e), 'err') }
  }
  const swAuto = $('#sw-autostart')
  if (swAuto) swAuto.onclick = async () => {
    try {
      await K.config({ autoStart: !S.st.config.autoStart })
      await refreshState(); render()
      toast(S.st.config.autoStart ? '已开启开机自启' : '已关闭开机自启', 'ok')
    } catch (e) { toast('设置开机自启失败：' + String(e.message ?? e), 'err') }
  }
  const swBeginner = $('#sw-beginner')
  if (swBeginner) swBeginner.onclick = async () => {
    try {
      await K.config({ beginnerMode: S.st.config.beginnerMode === false })
      await refreshState(); render()
      toast(S.st.config.beginnerMode !== false ? '新手模式已开启' : '新手模式已关闭，主页不再显示新手提示', 'ok')
    } catch (e) { toast('设置失败：' + String(e.message ?? e), 'err') }
  }
  const setAdv = $('#set-advanced')
  const setAdvBtn = $('#set-advanced-toggle')
  const syncSetAdv = () => {
    if (!setAdv || !setAdvBtn) return
    const open = !!S.setAdvancedOpen
    setAdv.hidden = !open
    setAdvBtn.setAttribute('aria-expanded', open ? 'true' : 'false')
    const act = setAdvBtn.querySelector('.vh-act')
    if (act) act.textContent = open ? '收起' : '展开'
  }
  if (setAdvBtn) setAdvBtn.onclick = () => {
    S.setAdvancedOpen = !S.setAdvancedOpen
    syncSetAdv()
  }
  $$('[data-set-jump]').forEach((btn) => (btn.onclick = () => {
    const id = btn.dataset.setJump
    let target = id ? document.getElementById(id) : null
    if (!target) return
    if (target.closest('#set-advanced') && !S.setAdvancedOpen) { S.setAdvancedOpen = true; syncSetAdv() }
    $$('[data-set-jump]').forEach((b) => b.classList.toggle('on', b === btn))
    target = document.getElementById(id)
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }))
  const mig = $('#migrate-root')
  if (mig) mig.onclick = async () => {
    try {
      const r = await K.instanceMigrate(S.st.selectedVersion || undefined)
      await refreshState(); render()
      const copied = r?.copied ?? 0
      toast(copied > 0
        ? `已复制 ${copied} 个文件到当前实例`
        : '已复制 0 个文件：根目录没有新增资源，或当前实例已经同步', copied > 0 ? 'ok' : '')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  const swAutoMem = $('#sw-automem')
  if (swAutoMem) swAutoMem.onclick = async () => {
    // 关闭自动分配时沿用当前自动值，避免滑块从自动值突然跳回旧的手动值
    const turningOff = !!S.st.config.autoMemory
    const keepMem = Math.max(1024, Math.round(Number(S.st.autoMemory) || Number(S.st.config.maxMemory) || 4096))
    await K.config(turningOff ? { autoMemory: false, maxMemory: keepMem } : { autoMemory: true })
    await refreshState(); render()
  }
  const memRange = $('#mem-range')
  if (memRange) {
    memRange.oninput = () => { $('#mem-label').textContent = fmtMB(Number(memRange.value)) }
    memRange.onchange = async () => {
      await K.config({ maxMemory: Number(memRange.value), autoMemory: false })
      await refreshState(); render()
    }
  }
  // A9：下载线程数滑块（4–32，改动即时生效）
  const dlThreads = $('#dl-threads')
  if (dlThreads) {
    dlThreads.oninput = () => { $('#dl-threads-label').textContent = dlThreads.value + ' 线程' }
    dlThreads.onchange = async () => {
      await K.config({ downloadThreads: Number(dlThreads.value) })
      await refreshState(); render()
      toast(`下载线程数已设为 ${dlThreads.value}`, 'ok')
    }
  }
  // JVM 高级（T20）：按实例 GC 预设 + 自定义参数
  $$('#seg-gc button').forEach((b) => (b.onclick = async () => {
    if (b.disabled) return
    const vid = S.st.selectedVersion
    if (!vid) return toast('先安装并选择一个版本', 'err')
    const map = { ...(S.st.config.gcPresetByVersion || {}), [vid]: b.dataset.gc }
    try {
      await K.config({ gcPresetByVersion: map })
      await refreshState(); render()
      toast(`已为 ${vid} 设置 GC 预设：${b.textContent.trim()}`, 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }))
  const jvmSave = $('#jvm-args-save')
  if (jvmSave) jvmSave.onclick = async () => {
    const vid = S.st.selectedVersion
    if (!vid) return toast('先安装并选择一个版本', 'err')
    const raw = String($('#jvm-args')?.value || '').replace(/\s+/g, ' ').trim()
    const memOverrides = raw.split(/\s+/).filter((a) => /^-Xm[sx]/i.test(a))
    if (memOverrides.length) {
      const msg = `不要填写 ${memOverrides.join('、')}：最大/最小内存由「内存设置」统一管理`
      const hint = $('#jvm-args-hint')
      if (hint) { hint.textContent = msg; hint.style.color = '#d45a5a' }
      toast(msg, 'err')
      return
    }
    const map = { ...(S.st.config.jvmArgsByVersion || {}) }
    if (raw) map[vid] = raw; else delete map[vid]
    try {
      await K.config({ jvmArgsByVersion: map })
      await refreshState(); render()
      toast(raw ? `已保存 ${vid} 的自定义 JVM 参数` : `已清空 ${vid} 的自定义 JVM 参数`, 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  const jvmClear = $('#jvm-args-clear')
  if (jvmClear) jvmClear.onclick = async () => {
    const vid = S.st.selectedVersion
    if (!vid) return
    const map = { ...(S.st.config.jvmArgsByVersion || {}) }
    delete map[vid]
    try {
      await K.config({ jvmArgsByVersion: map })
      await refreshState(); render()
      toast(`已清空 ${vid} 的自定义 JVM 参数`, 'ok')
    } catch (e) { toast(String(e.message ?? e), 'err') }
  }
  const wEl = $('#win-w')
  const hEl = $('#win-h')
  if (wEl && hEl) {
    const save = async () => {
      const w = Math.min(3840, Math.max(640, Number(wEl.value) || 854))
      const h = Math.min(2160, Math.max(480, Number(hEl.value) || 480))
      await K.config({ width: w, height: h })
      await refreshState(); render()
    }
    wEl.onchange = save
    hEl.onchange = save
  }
  $$('#res-seg button').forEach((b) => (b.onclick = async () => {
    const [w, h] = b.dataset.res.split('x').map(Number)
    await K.config({ width: w, height: h })
    await refreshState(); render()
  }))
  const swFs = $('#sw-fullscreen')
  if (swFs) swFs.onclick = async () => {
    await K.config({ fullscreen: !S.st.config.fullscreen })
    await refreshState(); render()
  }
  const cl = $('#clear-logs')
  if (cl) cl.onclick = () => {
    const lv = logState()
    const label = lv.label || (lv.source === 'launcher' ? '启动器日志' : lv.source === 'game' ? '游戏 latest.log' : '当前日志')
    const clearNow = async (scope) => {
      try {
        const r = await K.logClear({ scope, key: lv.source || 'launcher' })
        S.logs = []
        lv.text = ''
        lv.err = ''
        lv.loadedKey = ''
        lv.loading = false
        await loadLogView(lv.source)
        if (S.page === 'logs') render()
        const n = r?.cleared?.length ?? 0
        if (scope === 'all') toast(`已清空全部日志与崩溃报告（${n} 个文件）`, 'ok')
        else toast(`已清空当前来源：${label}`, 'ok')
      } catch (e) { toast('清空日志失败：' + errText(e), 'err') }
    }
    modal({
      title: '清空日志',
      desc: `当前来源：<b>${esc(label)}</b><br>「清空当前来源」只清空这一份；「清空全部」会同时清空启动器日志、游戏 latest.log 和崩溃报告。日志内容会清空，文件保留。`,
      cancelText: '取消',
      confirmText: '清空当前来源',
      altText: '清空全部',
      onConfirm: () => clearNow('current'),
      onAlt: () => clearNow('all'),
      danger: true,
    })
  }

  // 日志页
  if ($('#log-console')) {
    const lv = logState()
    paintLogConsole()
    const lq = $('#log-query')
    if (lq) lq.oninput = () => { lv.query = lq.value; paintLogConsole() }
    $$('[data-log-src]').forEach((b) => (b.onclick = () => {
      const next = b.dataset.logSrc
      if (lv.source === next) return
      lv.source = next
      lv.loadedKey = ''
      lv.loading = true
      lv.text = ''
      lv.path = ''
      lv.label = ''
      lv.size = 0
      lv.truncated = false
      lv.err = ''
      render()
    }))
    $$('[data-log-level]').forEach((b) => (b.onclick = () => {
      lv.level = b.dataset.logLevel
      render()
    }))
    const lr = $('#log-refresh')
    if (lr) lr.onclick = async () => {
      lv.loadedKey = ''
      lv.loading = true
      lv.text = ''
      lv.path = ''
      lv.err = ''
      paintLogConsole()
      await loadLogView(lv.source)
      if (S.page === 'logs') { render(); paintLogConsole() }
    }
    const bb = $('#bundle-btn')
    if (bb) bb.onclick = () => makeSupportBundle()
    const shBtn = $('#session-history-btn')
    if (shBtn) shBtn.onclick = () => openSessionHistory()
    const ab = $('#analyze-btn')
    if (ab) ab.onclick = async () => {
      try { presentCrashAnalysis(await K.analyzeCrash()) } catch (e) { toast('分析失败：' + String(e.message ?? e), 'err') }
    }
    if (lv.loadedKey !== lv.source || !lv.sources.length) {
      loadLogView(lv.source).then(() => { if (S.page === 'logs') { render(); paintLogConsole() } })
    }
  }
  const bbs = $('#bundle-btn-settings')
  if (bbs) bbs.onclick = () => makeSupportBundle()
  const guideBtn = $('#open-guide')
  if (guideBtn) guideBtn.onclick = () => nav('guide')
  const guideReplay = $('#guide-replay')
  if (guideReplay) guideReplay.onclick = () => openTutorial()
  $$('[data-guide-nav]').forEach((el) => (el.onclick = () => {
    const k = el.dataset.guideNav
    if (k === 'download-remote') {
      S.tab = 'remote'
      if (S.loader === 'vanilla') S.loader = 'fabric'
      nav('download')
    } else if (k === 'install-loader') {
      openLoaderInstallForCurrent()
    } else if (k === 'mods') {
      S.modsTab = 'mod'
      nav('mods')
    } else if (k === 'mods-online') {
      S.modsTab = 'online'
      nav('mods')
    } else if (k === 'settings-java') {
      nav('settings')
      document.getElementById('set-java')?.scrollIntoView({ block: 'start' })
    } else if (k === 'settings-memory') {
      nav('settings')
      document.getElementById('set-memory')?.scrollIntoView({ block: 'start' })
    } else if (k === 'logs') {
      nav('logs')
    } else if (k === 'accounts') {
      nav('home')
      document.getElementById('home-accounts')?.scrollIntoView({ block: 'start' })
    }
  }))

  // T16 背景自定义
  $$('#seg-bgtype button').forEach((b) => (b.onclick = async () => {
    if (b.disabled) return
    await K.config({ bgType: b.dataset.bgt })
    await refreshState(); render()
  }))
  const pickBg = async (kind) => {
    try {
      const r = await K.bgImport(kind)
      if (!r) return
      await refreshState(); render()
      if (kind === 'video') {
        toast('背景视频已设置，正在生成静态封面…', 'ok')
        if (r.video) captureBgPoster(r.video)
      } else {
        toast('背景图片已设置', 'ok')
      }
    } catch (e) {
      toast('设置背景失败：' + String(e.message ?? e), 'err')
    }
  }
  const pickBgImg = $('#bg-pick-image')
  if (pickBgImg) pickBgImg.onclick = () => pickBg('image')
  const pickBgVid = $('#bg-pick-video')
  if (pickBgVid) pickBgVid.onclick = () => pickBg('video')
  const resetBg = $('#bg-reset')
  if (resetBg) resetBg.onclick = () => {
    modal({
      title: '清除自定义背景',
      desc: '会删除启动器保存的自定义图片 / 视频 / 静态封面，并恢复内置默认背景（暗色为灰色 / 亮色为白色）+ DLW logo。原文件不受影响。',
      confirmText: '清除并恢复',
      danger: true,
      onConfirm: async () => {
        await K.bgReset()
        await refreshState(); render()
        toast('已恢复内置背景', 'ok')
      },
    })
  }
  const swBgMute = $('#sw-bgmute')
  if (swBgMute) swBgMute.onclick = async () => {
    await K.config({ bgMuted: S.st.config.bgMuted === false })
    await refreshState(); render()
  }
  const swBgLoop = $('#sw-bgloop')
  if (swBgLoop) swBgLoop.onclick = async () => {
    await K.config({ bgLoop: S.st.config.bgLoop === false })
    await refreshState(); render()
  }
  const swBgPerf = $('#sw-bgperf')
  if (swBgPerf) swBgPerf.onclick = async () => {
    const motionOn = S.st.config.bgMotion !== false
    await K.config({ bgMotion: !motionOn })
    await refreshState(); render()
  }

  $$('.theme-card').forEach((el) => (el.onclick = async () => {
    await K.config({ theme: el.dataset.theme })
    await refreshState(); render()
  }))
  $$('#theme-adjust button').forEach((b) => (b.onclick = async () => {
    const target = b.dataset.adjust === 'wheel' ? 'wheel' : 'brightness'
    const cur = S.st.config.themeAdjust === 'wheel' ? 'wheel' : 'brightness'
    if (target === cur) return
    await K.config({ themeAdjust: target })
    await refreshState(); render()
  }))
  const bindHueWheel = ({ wheelSel, handleSel, dotSel, valueSel, enabled, palette, getHex, patchKey, previewCfg }) => {
    const wheel = $(wheelSel)
    if (!wheel) return
    const handle = $(handleSel)
    const dot = $(dotSel)
    const value = $(valueSel)
    const count = palette.length
    const step = 360 / count
    const hueOf = (hex) => {
      const r = hexToRgb(hex), mx = Math.max(...r) / 255, mn = Math.min(...r) / 255, d = mx - mn
      if (!d) return 0
      const rr = r[0] / 255, gg = r[1] / 255, bb = r[2] / 255
      const h = mx === rr ? ((gg - bb) / d + (gg < bb ? 6 : 0)) : mx === gg ? ((bb - rr) / d + 2) : ((rr - gg) / d + 4)
      return (h * 60) % 360
    }
    const nearestIdx = (hex) => {
      if (!palette.every((p) => typeof p.hue === 'number')) return nearestHueIndex(hex, count)
      const h = hueOf(hex)
      let best = 0, bestDist = Infinity
      for (let i = 0; i < count; i++) {
        const diff = Math.abs(((h - palette[i].hue + 540) % 360) - 180)
        if (diff < bestDist) { bestDist = diff; best = i }
      }
      return best
    }
    let idx = nearestIdx(getHex())
    let dragging = false
    let pending = null
    const preview = (i) => {
      idx = ((i % count) + count) % count
      const c = palette[idx]
      if (handle) handle.style.transform = `rotate(${idx * step}deg) translateY(-55px)`
      if (dot) dot.style.background = c.hex
      if (value) value.textContent = c.hex
      wheel.setAttribute('aria-valuenow', String(idx))
      wheel.setAttribute('aria-valuetext', c.hex)
      pending = c.hex
      applyTheme(previewCfg(c.hex))
    }
    const commit = async (rerender = true) => {
      if (!pending) return
      const hex = pending
      pending = null
      await K.config({ [patchKey]: hex })
      await refreshState()
      if (rerender) render()
    }
    const setFromEvent = (e) => {
      const r = wheel.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      const dist = Math.hypot(dx, dy)
      if (dist < 30 || dist > r.width / 2 + 16) return
      const deg = ((Math.atan2(dx, -dy) * 180 / Math.PI) % 360 + 360) % 360
      preview(Math.round(deg / step) % count)
    }
    wheel.onpointerdown = (e) => {
      if (!enabled) return
      const r = wheel.getBoundingClientRect()
      const dx = e.clientX - (r.left + r.width / 2)
      const dy = e.clientY - (r.top + r.height / 2)
      const dist = Math.hypot(dx, dy)
      if (dist < 30 || dist > r.width / 2 + 16) return
      e.preventDefault()
      dragging = true
      try { wheel.setPointerCapture(e.pointerId) } catch {}
      setFromEvent(e)
    }
    wheel.onpointermove = (e) => { if (enabled && dragging) setFromEvent(e) }
    const endDrag = async (e) => {
      if (!dragging) return
      dragging = false
      try { wheel.releasePointerCapture(e.pointerId) } catch {}
      await commit()
    }
    wheel.onpointerup = endDrag
    wheel.onpointercancel = endDrag
    wheel.onkeydown = (e) => {
      if (!enabled) return
      let d = 0
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') d = 1
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') d = -1
      else return
      e.preventDefault()
      preview(idx + d)
      clearTimeout(wheel._saveTimer)
      wheel._saveTimer = setTimeout(() => commit(false), 220)
    }
  }
  // 主色调色环：始终可用，24 色，只写 accent
  bindHueWheel({
    wheelSel: '#hue-wheel', handleSel: '#hue-handle', dotSel: '#hue-dot', valueSel: '#hue-value',
    enabled: true,
    palette: HUE24,
    getHex: () => S.st.config.accent,
    patchKey: 'accent',
    previewCfg: (hex) => ({ ...S.st.config, accent: hex }),
  })
  // 背景颜色色环：仅「背景色环」模式可用，12 色柔光浅色，只写 bgColor，与明暗互不覆盖
  bindHueWheel({
    wheelSel: '#bg-hue-wheel', handleSel: '#bg-hue-handle', dotSel: '#bg-hue-dot', valueSel: '#bg-hue-value',
    enabled: S.st.config.themeAdjust === 'wheel',
    palette: BG_HUES,
    getHex: () => normalizeBgColor(S.st.config.bgColor),
    patchKey: 'bgColor',
    previewCfg: (hex) => ({ ...S.st.config, bgColor: hex }),
  })
  const bindSeg = (sel2, key) => {
    const el = $(sel2)
    if (!el) return
    $$('button', el).forEach((b) => (b.onclick = async () => {
      await K.config({ [key]: b.dataset.v })
      await refreshState(); render()
    }))
  }
  const br = $('#brightness-range')
  if (br) {
    const out = $('#brightness-value')
    const paint = (v) => {
      br.value = String(v)
      br.style.setProperty('--pct', v + '%')
      if (out) out.textContent = v + '%'
    }
    const preview = (raw) => {
      const val = Math.max(0, Math.min(100, Math.round(Number(raw) || 0)))
      const cfg = S.st.config
      cfg.brightness = val
      cfg.mode = val < 50 ? 'dark' : 'light'
      applyTheme(cfg)
      paint(val)
      const bgSum = $('#bg-summary')
      if (bgSum && bgSum.textContent.includes('DLW logo')) bgSum.textContent = `当前：内置${val >= 50 ? '白色' : '灰色'}背景 + DLW logo`
    }
    br.oninput = () => preview(br.value)
    br.onchange = async () => {
      const val = Math.max(0, Math.min(100, Math.round(Number(br.value) || 0)))
      preview(val)
      await K.config({ brightness: val, mode: val < 50 ? 'dark' : 'light' })
      await refreshState(); render()
    }
  }
  bindSeg('#seg-radius', 'radius')
  bindSeg('#seg-fs', 'fontScale')
  bindSeg('#seg-sidebar', 'sidebar')
  bindSeg('#seg-titlebar', 'titlebar')
  const reset = $('#reset-look')
  if (reset) reset.onclick = () => modal({
    title: '恢复默认外观？',
    desc: '会重置明暗、背景色、玻璃质感、主色调、圆角、字号、侧栏和标题栏样式；自定义背景图片 / 视频会保留。<br>当前外观配置会被覆盖，恢复后无法自动撤销。',
    confirmText: '恢复默认',
    cancelText: '取消',
    danger: true,
    onConfirm: async () => {
      await K.config({ brightness: 100, mode: 'light', themeAdjust: 'brightness', bgColor: BG_COLOR_DEFAULT, theme: 'liquid', accent: '#7F3CE2', radius: 'standard', fontScale: 'normal', sidebar: 'standard', titlebar: 'standard' })
      await refreshState(); render()
      toast('外观已还原', 'ok')
    },
  })

  // 首页：旧版本折叠 / 展开
  const hmMore = $('#hm-ver-more')
  if (hmMore) hmMore.onclick = () => { S.verExpanded = !S.verExpanded; render() }

  // 低配模式开关
  const swLowSpec = $('#sw-lowspec')
  if (swLowSpec) swLowSpec.onclick = async () => {
    try {
      await K.config({ lowSpec: S.st.config.lowSpec !== true })
      await refreshState()
      renderNav(); renderStatusbar(); renderDock(); render()
      toast(S.st.config.lowSpec === true ? '低配模式已开启：背景视频改静态图、关闭模糊与动画、降低轮询频率' : '低配模式已关闭', 'ok')
    } catch (e) { toast('设置失败：' + errText(e), 'err') }
  }

  // 游戏进程优先级 / 游戏窗口置顶
  $$('[data-game-priority]').forEach((el) => (el.onclick = async () => {
    try {
      const pr = el.dataset.gamePriority
      const r = await K.gameTune({ priority: pr })
      await refreshState(); render()
      toast(`游戏进程优先级：${GAME_PRIORITY_LABELS[pr] ?? pr}${r.applied ? '（已对运行中的游戏生效）' : '（下次启动生效）'}`, 'ok')
    } catch (e) { toast('保存失败：' + errText(e), 'err') }
  }))
  const swGameTop = $('#sw-gametop')
  if (swGameTop) swGameTop.onclick = async () => {
    try {
      const next = S.st.config.gameAlwaysOnTop !== true
      const r = await K.gameTune({ alwaysOnTop: next })
      await refreshState(); render()
      toast(next ? `游戏窗口置顶已开启${r.applied ? '（已对运行中的游戏生效）' : '（下次启动生效）'}` : `游戏窗口置顶已关闭${r.applied ? '（已对运行中的游戏取消置顶）' : ''}`, 'ok')
    } catch (e) { toast('保存失败：' + errText(e), 'err') }
  }

  // 侧栏入口显隐 / 恢复默认
  $$('[data-nav-toggle]').forEach((el) => (el.onclick = async () => {
    const id = el.dataset.navToggle
    if (!NAV_HIDEABLE.includes(id)) return
    if (id === 'guide' && S.st.config.beginnerMode !== false) { toast('新手模式开启中，新手教程入口始终显示', 'err'); return }
    const cur = new Set(Array.isArray(S.st.config.hiddenNav) ? S.st.config.hiddenNav : [])
    if (cur.has(id)) cur.delete(id); else cur.add(id)
    try {
      await K.config({ hiddenNav: [...cur] })
      await refreshState()
      if (!navVisibleIds(S.st).has(S.page)) S.page = 'home'
      renderNav(); render()
      const label = NAV.find((n) => n.id === id)?.label || id
      toast(cur.has(id) ? `已隐藏侧栏入口：${label}` : `已显示侧栏入口：${label}`, 'ok')
    } catch (e) { toast('保存失败：' + errText(e), 'err') }
  }))
  const navReset = $('#nav-reset')
  if (navReset) navReset.onclick = async () => {
    try { await K.config({ hiddenNav: [] }); await refreshState(); renderNav(); render(); toast('侧栏入口已恢复默认', 'ok') }
    catch (e) { toast('恢复失败：' + errText(e), 'err') }
  }

  // 主题包 JSON 导出 / 导入
  const themeExportBtn = $('#theme-export')
  if (themeExportBtn) themeExportBtn.onclick = async () => {
    try {
      const r = await K.themeExport()
      if (!r) return
      toast(`主题包已导出：${r.name}（仅含外观配置，不含背景素材）`, 'ok')
    } catch (e) { toast('导出主题包失败：' + errText(e), 'err') }
  }
  const themeImportBtn = $('#theme-import')
  if (themeImportBtn) themeImportBtn.onclick = async () => {
    try {
      const r = await K.themeImport()
      if (!r) return
      await refreshState()
      renderNav(); renderStatusbar(); renderDock(); render()
      const warn = r.warnings?.length ? `；${r.warnings.join('；')}` : ''
      toast(`已导入主题包${r.name ? '「' + r.name + '」' : ''}${warn}`, 'ok')
    } catch (e) { toast('导入主题包失败：' + errText(e), 'err') }
  }

  // 多游戏根目录绑定与切换
  const rootAddBtn = $('#root-add')
  if (rootAddBtn) rootAddBtn.onclick = async () => {
    try {
      const r = await K.rootAdd()
      if (!r) return
      await refreshState(); render()
      toast('已绑定游戏根目录（不会移动磁盘上的任何文件）', 'ok')
    } catch (e) { toast('添加根目录失败：' + errText(e), 'err') }
  }
  const rootOpenBtn = $('#root-open')
  if (rootOpenBtn) rootOpenBtn.onclick = () => K.open('root')
  $$('[data-root-switch]').forEach((el) => (el.onclick = async () => {
    if (S.busy) { toast('安装/启动进行中，稍后再切换根目录', 'err'); return }
    try {
      await K.rootSwitch(el.dataset.rootSwitch)
      // 清空旧根目录的列表/筛选/远程缓存，重新拉取新根目录状态
      S.viewVersion = ''; S.updates = null; S.modScan = null; S.remote = null; S.pings = null
      S.assetSel = {}; S.tagFilter = {}; S._lastRenderKey = ''; S.verExpanded = false
      await refreshState()
      applyTheme(S.st.config)
      renderNav(); renderStatusbar(); renderDock(); render()
      if (S.page === 'mods') { loadModScan(true); loadUpdates(true) }
      toast(`已切换游戏根目录：${S.st.root}`, 'ok')
    } catch (e) { toast('切换根目录失败：' + errText(e), 'err') }
  }))
  $$('[data-root-remove]').forEach((el) => (el.onclick = () => modal({
    title: '从列表移除这个根目录？',
    desc: '只会把该目录从启动器的根目录列表里移除，<b>不会删除磁盘上的任何存档或文件</b>。',
    confirmText: '移除',
    danger: true,
    onConfirm: async () => {
      await K.rootRemove(el.dataset.rootRemove)
      await refreshState(); renderNav(); render()
      toast('已从列表移除（磁盘文件未删除）', 'ok')
    },
  })))
}

/* ---------------- 行为 ---------------- */
function matchesLoader(x, mc, loader) {
  if (x.loader !== loader) return false
  return x.id === mc || x.id.startsWith(mc + '-') || x.id.endsWith('-' + mc)
}

async function pickLoader(mc) {
  if (S.busy) return
  if (!S.recConfig) { try { S.recConfig = await K.recConfig() } catch {} }
  const loader = S.loader
  S.pendingLoader = null
  if (loader === 'neoforge' && String(mc).trim() === '26.4') {
    toast('26.4 的 NeoForge 目前只有 Beta，暂不支持一键安装，请改用 Fabric 或 Forge', 'err')
    return
  }
  try {
    const list = await K.loaderVersions(mc, loader)
    if (!list || !list.length) {
      const label = loaderName[loader] ?? loader
      toast(`${mc} 这个版本暂时没有可用的 ${label}，可以换 Fabric 或 Forge 再试`, 'err')
      return
    }
    const pl = { mc, loader, list, ver: list[0].version, rec: defaultRecSel(loader), recChecking: true, recCheckFailed: false }
    S.pendingLoader = pl
    render()
    const compat = await ensureRecCompat(mc, loader)
    if (S.pendingLoader !== pl) return
    pl.recChecking = false
    pl.recCheckFailed = compat == null
    pl.rec = defaultRecSel(loader, mc)
    render()
  } catch (e) {
    toast('获取加载器版本失败：' + String(e.message ?? e), 'err')
  }
}

function recResultSummaryHtml(r) {
  const installed = r.installed ?? []
  const skipped = r.skipped ?? []
  const failed = r.failed ?? []
  const filled = r.depsFilled ?? []
  let html = ''
  if (installed.length) {
    const mains = installed.filter((x) => !x.reason)
    const names = [...new Set((mains.length ? mains : installed).map((x) => x.title || x.key || x.file).filter(Boolean))]
    html += `<div class="rec-res-block ok"><b>已安装 ${installed.length} 项</b><div class="rec-res-names">${esc(names.join('、'))}</div></div>`
  }
  if (filled.length) {
    html += `<div class="rec-res-block ok"><b>自动补全前置 ${filled.length} 项</b><ul class="rec-res-list">${filled.map((x) => `<li><b>${esc(x.title || x.file || '前置')}</b>${x.reason ? `：${esc(x.reason)}` : ''}</li>`).join('')}</ul></div>`
  }
  if (skipped.length) {
    html += `<div class="rec-res-block skip"><b>已跳过 ${skipped.length} 项</b><ul class="rec-res-list">${skipped.map((s) => `<li><b>${esc(s.title || s.key || '模组')}</b>${s.reason ? `：${esc(s.reason)}` : ''}</li>`).join('')}</ul></div>`
  }
  if (failed.length) {
    html += `<div class="rec-res-block fail"><b>安装失败 ${failed.length} 项</b><ul class="rec-res-list">${failed.map((f) => `<li><b>${esc(f.title || f.key || '模组')}</b>：${esc(f.error || '安装失败')}</li>`).join('')}</ul></div>`
  }
  return html
}

function showRecResult(r, label) {
  if (!r) return
  const ins = r.installed?.length ?? 0
  const sk = r.skipped?.length ?? 0
  const fl = r.failed?.length ?? 0
  const parts = []
  if (ins) parts.push(`已安装 ${ins} 项`)
  if (sk) parts.push(`跳过 ${sk} 项`)
  if (fl) parts.push(`失败 ${fl} 项`)
  if (fl) {
    toast(`${label}：${parts.join('，')}`, 'err', {
      action: '查看失败项', duration: 9500,
      onAction: () => showIssueModal({
        title: `${label}：${fl} 个模组未安装`,
        desc: `已安装 ${ins} 项，跳过 ${sk} 项，失败 ${fl} 项。单个模组失败不影响其它模组；失败项已跳过并写入日志，可以稍后重试。`,
        issues: (r.failed ?? []).map((f) => ({
          level: 'warn', title: f.title || f.key || '模组',
          cause: f.error || '安装失败', advice: '可稍后在模组页重新点击一键安装，或到在线资源里单独安装。', fix: 'openLogs',
        })),
        confirmText: '知道了', hideCancel: true,
      }),
    })
  } else if (sk) {
    toast(`${label}：${parts.join('，')}`, 'ok', {
      action: '查看结果', duration: 7000,
      onAction: () => modal({
        title: `${label}结果`,
        desc: recResultSummaryHtml(r),
        confirmText: '知道了', hideCancel: true,
      }),
    })
  } else {
    toast(`${label}：${parts.join('，') || '没有需要安装的项'}`, 'ok')
  }
}

/* ---------------- 场景组合预设（T06）：首页三个场景入口 ---------------- */
function presetResultHtml(r) {
  const sts = r.items ?? []
  const ico = { installed: '✓', skipped: '⏭', failed: '✕' }
  const ins = sts.filter((s) => s.status === 'installed').length
  const sk = sts.filter((s) => s.status === 'skipped').length
  const fl = sts.filter((s) => s.status === 'failed').length
  const depNote = [
    r.depsInstalled ? `自动补前置 ${r.depsInstalled} 个` : '',
    r.depsFilled?.length ? `补全缺失前置 ${r.depsFilled.length} 个` : '',
  ].filter(Boolean).join('，')
  const shaderNote = r.presetId === 'shader'
    ? '<div class="hint">这里装的是光影加载器（Iris / Oculus），还没有光影包；到「模组 → 光影」导入一个光影包，进游戏后就会生效。</div>'
    : ''
  return `<div class="preset-res">
    <div class="preset-res-sum">预设项：安装 <b>${ins}</b> 项 · 跳过 <b>${sk}</b> 项 · 失败 <b>${fl}</b> 项${depNote ? ` · ${esc(depNote)}` : ''}</div>
    ${shaderNote}
    ${sts.map((s) => `<div class="preset-st ${esc(s.status)}"><span class="ps-ico">${ico[s.status] || '·'}</span><b>${esc(s.title || s.projectId)}</b><span class="ps-msg">${esc(s.reason || (s.status === 'installed' ? '已安装' : s.status === 'skipped' ? '已跳过' : '安装失败'))}</span></div>`).join('')}
  </div>`
}

async function openPresetScene(presetId) {
  if (S.busy) return
  const v = currentVersion()
  if (!v) { toast('先安装一个版本，再按场景一键准备', 'err'); nav('download'); return }
  const loader = String(v.loader || 'vanilla').toLowerCase()
  let pc = null
  try { pc = await K.presetsConfig(); S.presetsCache = pc; S.recProfile = S.recProfile || await K.recommendProfile().catch(() => null) } catch (e) { toast('读取场景预设失败：' + String(e?.message ?? e), 'err'); return }
  const preset = pc?.presets?.[presetId]
  if (!preset) { toast(`预设配置里找不到 ${presetId}`, 'err'); return }
  // 只保留当前加载器适用的条目（未标 loaders 的按全加载器处理）；原版保留全部，好弹出「需要加载器」提示
  const allItems = preset.items ?? []
  const items = isModLoader(loader) ? allItems.filter((it) => !Array.isArray(it.loaders) || !it.loaders.length || it.loaders.includes(loader)) : allItems
  if (!items.length) { toast(`「${preset.title}」不需要安装模组`, 'ok'); return }
  if (!isModLoader(loader)) {
    showIssueModal({
      title: `「${preset.title}」需要模组加载器`,
      desc: `当前版本 ${v.id} 是原版（没有 Fabric / Forge / Quilt / NeoForge），没法直接装模组。先给这个版本补装 Fabric（推荐）或其它加载器，装完再回来点场景入口。${pc.remoteError ? `（远程清单读取失败：${pc.remoteError}，已用本地清单）` : ''}`,
      issues: [{ level: 'warn', title: '当前版本没有加载器', cause: `版本 ${v.id} 类型：原版`, advice: '到下载页给原版补装加载器（Fabric / Forge / Quilt / NeoForge），或新建一个带加载器的版本。', fix: 'openLoader' }],
      confirmText: '知道了', hideCancel: true,
    })
    return
  }
  // 点场景直接开始安装，不再弹二次确认；进度看安装 HUD，结果明细在通知的「查看结果」里
  const job = { presetId, versionId: v.id, mcVersion: v.mcVersion || currentMcVersion(), loader, title: preset.title }
  runPresetInstall(job)
}

async function runPresetInstall(job) {
  if (!job || S.busy) return
  S.busy = 'install'
  S.instVersion = `${job.title}`
  S.progress = { stage: 'preset', message: `准备「${job.title}」…` }
  S.installError = ''
  S.installPct = 0
  S.installCancelSent = false
  render()
  try {
    const r = await K.presetInstall({ presetId: job.presetId, versionId: job.versionId, mcVersion: job.mcVersion, loader: job.loader })
    await refreshState()
    render()
    if (isModLoader(job.loader)) { try { loadModScan(true) } catch {} }
    try { loadUpdates(true) } catch {}
    const sts = r.items ?? []
    const ins = sts.filter((s) => s.status === 'installed').length
    const sk = sts.filter((s) => s.status === 'skipped').length
    const fl = sts.filter((s) => s.status === 'failed').length
    const depNote = [
      r.depsInstalled ? `自动补前置 ${r.depsInstalled} 个` : '',
      r.depsFilled?.length ? `补全缺失前置 ${r.depsFilled.length} 个` : '',
    ].filter(Boolean).join('，')
    toast(`「${job.title}」完成：安装 ${ins} 项，跳过 ${sk} 项，失败 ${fl} 项${depNote ? `（${depNote}）` : ''}`, fl ? 'err' : 'ok', {
      action: '查看结果', duration: fl ? 9500 : 7000,
      onAction: () => modal({ title: `「${job.title}」安装结果`, desc: presetResultHtml(r), confirmText: '知道了', hideCancel: true }),
    })
  } catch (e) {
    const msg = String(e?.message ?? e)
    if (/已取消/.test(msg)) {
      toast('已取消场景预设安装，没留下半成品', 'ok')
    } else {
      toast('场景预设安装失败：' + msg, 'err', {
        action: '查看详情', duration: 9500,
        onAction: () => modal({ title: '场景预设安装失败', desc: `<div class="preset-res"><div class="preset-st failed"><span class="ps-ico">✕</span><b>${esc(job.title)}</b><span class="ps-msg">${esc(msg)}</span></div></div>`, confirmText: '知道了', hideCancel: true }),
      })
    }
  } finally {
    S.busy = null
    S.progress = null
    S.installPct = 0
    S.instVersion = ''
    S.installCancelSent = false
    render()
    paintInstallHud()
  }
}

async function recQuickInstall(groupId) {
  if (S.recBusy) return
  const v = currentVersion()
  if (!v) { toast('先安装一个版本', 'err'); return }
  const loader = String(v.loader || 'vanilla').toLowerCase()
  if (!isModLoader(loader)) { toast('当前版本是原版，先安装加载器', 'err'); return }
  const labels = { all: '全部推荐', performance: '推荐优化', experience: '基础体验', shader: '光影加载器' }
  const label = labels[groupId] || groupId
  const groups = groupId === 'all' ? ['performance', 'experience', 'shader'] : [groupId]
  S.recBusy = { label, msg: `正在为 ${v.mcVersion || currentMcVersion()} / ${loaderName[loader] ?? loader} 准备安装${label}…` }
  S.recCancelSent = false
  render()
  const off = K.on?.('kernel:progress', (p) => {
    if (!p) return
    if (['recommended', 'download', 'dependency', 'files', 'preset'].includes(p.stage)) {
      if (p.message) S.recBusy && (S.recBusy.msg = p.message)
      const el = $('#rec-busy-msg')
      if (el) el.textContent = p.message || S.recBusy?.msg || ''
      else if (S.page === 'mods') {
        const box = $('.rec-busy span:last-child')
        if (box && p.message) box.textContent = p.message
      }
    }
  })
  try {
    const r = await K.recInstall({
      versionId: S.st.selectedVersion,
      mcVersion: v.mcVersion || currentMcVersion(),
      loader,
      groups,
    })
    if (S.recCancelSent) throw new Error('已取消安装')
    await refreshState()
    loadModScan(true)
    loadUpdates(true)
    showRecResult(r, `一键安装${label}`)
  } catch (e) {
    const msg = String(e?.message ?? e)
    if (S.recCancelSent || /已取消/.test(msg)) {
      toast('已取消推荐模组安装，没留下半成品', 'ok')
    } else {
      toast(`一键安装${label}失败：` + msg, 'err')
    }
  } finally {
    off?.()
    S.recBusy = null
    S.recCancelSent = false
    if (S.page === 'mods') render()
  }
}

async function cancelRecInstall() {
  if (!S.recBusy || S.recCancelSent) return
  S.recCancelSent = true
  const btn = $('#rec-cancel-btn')
  if (btn) { btn.disabled = true; btn.textContent = '正在取消…' }
  try { await K.installCancel() } catch (e) {
    S.recCancelSent = false
    if (btn) { btn.disabled = false; btn.textContent = '取消安装' }
    toast('取消失败：' + String(e?.message ?? e), 'err')
  }
}

async function installWithLoader(mcVersion, loader, loaderVersion, retryRecKeys = null) {
  if (S.busy) return
  const pending = S.pendingLoader
  if (pending?.recChecking) return
  S.installError = null
  const pl = S.pendingLoader
  const recKeys = Array.isArray(retryRecKeys) ? retryRecKeys : (pl ? recSelectedKeys(pl) : [])
  S.pendingLoader = null
  const label = `${mcVersion} · ${loaderName[loader] ?? loader} ${loaderVersion}`
  S.busy = 'install'
  S.installPct = 0
  S.installCancelSent = false
  S.lastInstall = { kind: 'loader', mcVersion, loader, loaderVersion, recKeys }
  S.instVersion = label
  S.progress = { stage: 'install', percent: 0, message: '准备安装 ' + label + '…' }
  render()
  let recResult = null
  let recErr = ''
  let recCancelled = false
  let installedId = ''
  try {
    const r = await K.loaderInstall({ mcVersion, loader, loaderVersion })
    installedId = r.versionId
    if (S.installCancelSent) throw new Error('已取消安装')
    if (recKeys.length) {
      S.instVersion = `${r.versionId} · 推荐模组`
      // 加载器阶段已到 100%，进入推荐模组是新阶段，进度条归零重算
      S.installPct = 0
      S.progress = { stage: 'recommended', percent: 0, message: `安装 ${r.versionId} 的推荐模组…` }
      render()
      try {
        recResult = await K.recInstall({ versionId: r.versionId, mcVersion, loader, keys: recKeys })
        if (S.installCancelSent) recCancelled = true
      } catch (e) {
        const em = String(e?.message ?? e)
        if (S.installCancelSent || /已取消/.test(em)) recCancelled = true
        else recErr = em
      }
    }
    S.pendingLoader = null
    if (recCancelled) toast(`${r.versionId} 加载器已安装；已取消推荐模组，没留下半成品`, 'ok')
    else if (recErr) toast(`${r.versionId} 加载器已安装，但推荐模组安装失败：${recErr}`, 'err')
    else if (recResult) showRecResult(recResult, '推荐模组')
    else toast(`${r.versionId} 安装完成`, 'ok')
  } catch (e) {
    const msg = String(e?.message ?? e)
    if (/已取消安装/.test(msg)) {
      S.installError = null
      toast('已取消安装，没留下半成品', 'ok')
    } else {
      S.installError = msg
      toast('安装失败：' + msg, 'err')
    }
  } finally {
    // 失败/结束都必须停掉进度条与忙碌态
    S.busy = null
    S.progress = null
    S.instVersion = ''
    S.installCancelSent = false
    await refreshState()
    render()
  }
  if (installedId) offerSwitchVersion(installedId)
}

/** 安装完成后不偷切当前版本：用可收起的 toast 提供「设为当前」，不打断下一步操作 */
function offerSwitchVersion(versionId) {
  const st = S.st
  if (!st || !st.versions?.some((v) => v.id === versionId)) return
  if (st.selectedVersion === versionId) return
  const switchTo = async () => {
    try {
      await K.setCurrentVersion(versionId)
      S.viewVersion = versionId
      S.updates = null
      S.modScan = null
      await refreshState()
      render()
      toast('已切换到 ' + versionId, 'ok')
      if (S.page === 'mods') { loadUpdates(true); loadModScan(true) }
    } catch (e) { toast('切换版本失败：' + String(e.message ?? e), 'err') }
  }
  if ($('#modal-root')?.innerHTML.trim()) {
    toast(`${versionId} 安装完成，可在「版本管理」里设为当前`, 'ok', { duration: 6500 })
    return
  }
  toast(`${versionId} 安装完成${st.selectedVersion ? `，当前仍使用 ${st.selectedVersion}` : ''}`, 'ok', {
    action: '设为当前', duration: 9000, onAction: switchTo,
  })
}

/** 点「安装」只打开确认弹窗，不直接开始下载（误触一次要白下两三百 MB） */
/** 新手推荐：1.20.1 + Fabric，直接进加载器安装弹窗（含推荐模组勾选） */
function installRecommended() {
  if (S.busy) return
  S.loader = RECOMMENDED.loader
  S.tab = 'remote'
  render()
  pickLoader(RECOMMENDED.mc)
}

function install(versionId) {
  if (S.busy || !versionId) return
  S.confirmInstall = versionId
  render()
}

/** 确认弹窗里点「开始安装」才真正跑安装 */
async function startInstall(versionId) {
  if (S.busy || !versionId) return
  S.confirmInstall = null
  S.installCancelSent = false
  S.lastInstall = { kind: 'vanilla', versionId }
  S.installError = null
  S.busy = 'install'
  S.installPct = 0
  S.instVersion = versionId
  S.progress = { stage: 'install', percent: 0, message: '准备安装 ' + versionId + '…' }
  render()
  let ok = false
  try {
    await K.install(versionId)
    ok = true
    toast(versionId + ' 安装完成', 'ok')
  } catch (e) {
    const msg = String(e?.message ?? e)
    if (/已取消安装/.test(msg)) {
      S.installError = null
      toast('已取消安装，这次新建的版本文件已经清理', 'ok')
    } else {
      S.installError = msg
      toast('安装失败：' + msg, 'err')
    }
  } finally {
    S.busy = null
    S.progress = null
    S.instVersion = ''
    S.installCancelSent = false
    await refreshState()
    render()
  }
  if (ok) offerSwitchVersion(versionId)
}

async function confirmDelete(versionId) {
  if (S.st?.running?.version === versionId) {
    toast('这个游戏正在运行，请先关掉游戏再删除版本', 'err')
    return
  }
  let u = null
  try { u = await K.versionUsage(versionId) }
  catch (e) { toast('读取版本内容失败：' + String(e?.message ?? e), 'err'); return }
  if (u.dependents?.length) {
    modal({
      title: '无法删除版本',
      desc: `<b>${esc(versionId)}</b> 正被 <b>${esc(u.dependents.join('、'))}</b> 依赖，请先删除依赖它的版本。`,
      confirmText: '知道了',
      hideCancel: true,
    })
    return
  }
  const parts = []
  if (u.mods) parts.push(`${u.mods} 个模组`)
  if (u.packs) parts.push(`${u.packs} 个材质包`)
  if (u.shaders) parts.push(`${u.shaders} 个光影包`)
  parts.push(`${u.worlds} 个世界`)
  if (u.hasConfig) parts.push('配置与选项')
  const scope = u.isolated
    ? `会连同该版本的 ${parts.join('、')}一起删除，共 ${fmtSize(u.totalBytes)}，<b>不可恢复</b>。`
    : `只删除版本本体文件，共 ${fmtSize(u.totalBytes)}；该版本没有独立实例目录。`
  modal({
    title: '删除版本',
    desc: `确定删除 <b>${esc(versionId)}</b> 吗？<br>${scope}<br>共享的 libraries / assets 会保留。`,
    confirmText: '删除',
    danger: true,
    onConfirm: async () => {
      try {
        await K.uninstall(versionId)
        if (S.viewVersion === versionId) S.viewVersion = ''
        await refreshState(); render()
        toast('已删除 ' + versionId, 'ok')
      } catch (e) { toast('删除版本失败：' + String(e.message ?? e), 'err') }
    },
  })
}

async function launch(versionId, server) {
  if (!versionId) { toast('先安装一个版本', 'err'); return }
  if (S.busy) return
  // 启动前体检：先查 Java / 内存 / Mod / 光影 / 磁盘 / 路径，再决定是否放行
  let check = null
  S.busy = 'check'
  try { check = await K.preflight(versionId) } catch (e) {
    toast('启动前体检出错，已继续尝试启动：' + String(e.message ?? e), '')
  } finally { S.busy = null }
  const issues = check?.issues ?? []
  if (issues.some((i) => i.level === 'error')) {
    showIssueModal({
      title: '启动体检未通过',
      desc: `启动 ${versionId} 前发现以下问题，已拦下启动：`,
      issues,
      versionId,
      confirmText: '知道了',
      hideCancel: true,
    })
    return
  }
  if (issues.length) {
    showIssueModal({
      title: '启动前体检提示',
      desc: `启动 ${versionId} 前发现以下情况，可能影响游戏，但可以继续启动：`,
      issues,
      versionId,
      confirmText: '仍然启动',
      cancelText: '取消',
      hideCancel: false,
      onConfirm: () => doLaunch(versionId, server),
    })
    return
  }
  await doLaunch(versionId, server)
}

async function doLaunch(versionId, server) {
  if (!versionId) { toast('先安装一个版本', 'err'); return }
  if (S.busy) return
  S.busy = 'launch'
  S.progress = { stage: 'launch', message: server ? `准备连接 ${server.addr}…` : '准备启动…' }
  render()
  try {
    await K.launch(versionId, server ? { server } : {})
    toast(server ? `游戏已启动，正在连接 ${server.addr}` : '游戏已启动，窗口几秒后弹出', 'ok')
  } catch (e) {
    toast('启动失败：' + String(e.message ?? e), 'err')
  } finally {
    S.busy = null
    S.progress = null
    // 首次启动可能自动下载了内置 Java；清掉设置页缓存，重新读取 Java 状态
    S.javaStatus = null
    await refreshState()
    render()
  }
}

function stopGame() {
  if (!S.st?.running) return
  modal({
    title: '停止游戏？',
    desc: '游戏还在运行，停止会丢失未保存的进度，确定停止吗？',
    confirmText: '停止游戏',
    danger: true,
    onConfirm: async () => {
      try { await K.stop(); toast('已发送关闭信号', 'ok') } catch (e) { toast(String(e.message ?? e), 'err') }
      setTimeout(async () => { await refreshState(); render() }, 900)
    },
  })
}

async function loadRemote() {
  S.remoteLoading = true
  S.remoteError = ''
  render()
  try {
    S.remote = await K.remoteVersions()
  } catch (e) {
    S.remoteError = String(e.message ?? e)
  } finally {
    S.remoteLoading = false
    render()
  }
}

/* ---------------- Ctrl+K 命令面板（T14c） ---------------- */
let cmdAll = null
let cmdState = null

async function loadCommands() {
  if (cmdAll) return cmdAll
  try { cmdAll = (await api.commands?.()) ?? [] } catch { cmdAll = [] }
  return cmdAll
}

function cmdFilter(q) {
  const s = String(q ?? '').trim().toLowerCase()
  const all = cmdAll ?? []
  if (!s) return all
  const parts = s.split(/\s+/).filter(Boolean)
  return all.filter((c) => {
    const hay = `${c.id} ${c.title ?? ''} ${(c.keywords ?? []).join(' ')}`.toLowerCase()
    return parts.every((p) => hay.includes(p))
  })
}

function closePalette() {
  cmdState = null
  const el = $('#cmdk-mask')
  if (el) el.remove()
}

function paintPalette() {
  const mask = $('#cmdk-mask')
  if (!mask || !cmdState) return
  const list = cmdFilter(cmdState.q)
  cmdState.list = list
  if (cmdState.idx >= list.length) cmdState.idx = Math.max(0, list.length - 1)
  const box = $('#cmdk-list', mask)
  box.innerHTML = list.length
    ? list.map((c, i) => `
      <button class="cmdk-item ${i === cmdState.idx ? 'on' : ''}" data-i="${i}">
        <span class="cmdk-title">${esc(c.title ?? c.id)}</span>
        <span class="cmdk-id">${esc(c.id)}</span>
      </button>`).join('')
    : `<div class="cmdk-empty">没有匹配的命令</div>`
  $$('.cmdk-item', box).forEach((b) => {
    b.onmouseenter = () => { cmdState.idx = Number(b.dataset.i); paintPalette() }
    b.onclick = () => runPaletteIdx(Number(b.dataset.i))
  })
  const on = $('.cmdk-item.on', box)
  if (on) on.scrollIntoView({ block: 'nearest' })
  translateDom(mask)
}

function execUiResult(r) {
  const act = r?.ui
  if (!act) return
  if (act === 'launch') {
    const v = currentVersion()
    if (!v) { toast('还没有可用版本，先去下载一个', 'err'); S.tab = 'remote'; nav('download'); return }
    launch(v.id)
  } else if (act === 'stop') {
    stopGame()
  } else if (act === 'refresh') {
    refreshState().then(() => { renderNav(); renderStatusbar(); renderDock(); render(); toast('已刷新', 'ok') }).catch((e) => toast(String(e?.message ?? e), 'err'))
  } else if (act.startsWith('nav:')) {
    nav(act.slice(4))
  }
}

async function runPaletteIdx(i) {
  const c = cmdState?.list?.[i]
  if (!c) return
  closePalette()
  try {
    const r = await api.runCommand(c.id)
    execUiResult(r)
  } catch (e) { toast(String(e?.message ?? e), 'err') }
}

async function openPalette() {
  if (cmdState) return
  await loadCommands()
  cmdState = { q: '', idx: 0, list: [] }
  const host = document.createElement('div')
  host.id = 'cmdk-mask'
  host.className = 'cmdk-mask'
  host.innerHTML = `
    <div class="cmdk" role="dialog" aria-label="命令面板">
      <div class="cmdk-head">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        <input id="cmdk-input" class="cmdk-input" placeholder="输入命令或页面名…" autocomplete="off" spellcheck="false">
        <kbd>Esc</kbd>
      </div>
      <div class="cmdk-list" id="cmdk-list"></div>
      <div class="cmdk-foot"><span>↑ ↓ 选择</span><span>Enter 执行</span><span>Ctrl + K 打开</span></div>
    </div>`
  document.body.appendChild(host)
  host.addEventListener('mousedown', (e) => { if (e.target === host) closePalette() })
  const input = $('#cmdk-input', host)
  input.addEventListener('input', () => { cmdState.q = input.value; cmdState.idx = 0; paintPalette() })
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closePalette() }
    else if (e.key === 'ArrowDown') { e.preventDefault(); if (cmdState.list.length) { cmdState.idx = (cmdState.idx + 1) % cmdState.list.length; paintPalette() } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (cmdState.list.length) { cmdState.idx = (cmdState.idx - 1 + cmdState.list.length) % cmdState.list.length; paintPalette() } }
    else if (e.key === 'Enter') { e.preventDefault(); runPaletteIdx(cmdState.idx) }
  })
  paintPalette()
  translateDom(host)
  setTimeout(() => input.focus(), 20)
}

function togglePalette() {
  if (cmdState) closePalette()
  else openPalette()
}

/* ---------------- 启动 ---------------- */
async function boot() {
  $$('.win-btn').forEach((b) => (b.onclick = () => api.window(b.dataset.win)))
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && String(e.key).toLowerCase() === 'k') {
      e.preventDefault()
      togglePalette()
    } else if (e.key === 'Escape' && S.verHelpOpen) {
      S.verHelpOpen = false
      render()
    } else if (e.key === 'Escape' && S.skinOpen) {
      S.skinOpen = false
      S.capeBusy = ''
      if (skModal) { skModal.destroy(); skModal = null }
      render()
    } else if (e.key === 'Escape' && S.presetOpen) {
      closePresetModal()
    } else if (e.key === 'Escape' && cmdState) {
      closePalette()
    }
  })

  // 拖入安装：.jar 模组 / .zip·.mrpack 整合包
  setupDropImport()

  // 背景素材加载失败兜底：图片/视频错误时回退内置纯灰 + logo
  const bgImg = $('#bg-still')
  if (bgImg) bgImg.addEventListener('error', () => {
    if (bgImg.dataset.src && bgImg.dataset.src.startsWith('/__bg/')) {
      const root = $('#bg')
      const info = S.st?.background
      const fallback = bgStillFallback(info)
      if (fallback && fallback !== bgImg.dataset.src) {
        bgImg.dataset.src = fallback
        bgImg.src = fallback
      } else if (root) {
        bgImg.removeAttribute('src')
        bgImg.dataset.src = ''
        root.dataset.mode = 'default'
      }
      toast('自定义背景图片无法读取，已自动回退', 'err')
    }
  })
  const bgVideo = $('#bg-video')
  if (bgVideo) bgVideo.addEventListener('error', () => {
    const root = $('#bg')
    if (!root || root.dataset.mode !== 'video') return
    const info = S.st?.background
    const fallback = bgStillFallback(info || {})
    try { bgVideo.pause() } catch {}
    if (fallback) {
      if (bgImg) { bgImg.dataset.src = fallback; bgImg.src = fallback }
      root.dataset.mode = 'still'
    } else {
      root.dataset.mode = 'default'
    }
    if (info?.type === 'video') toast('自定义视频无法播放，已降级', 'err')
  })

  api.on('kernel:progress', (p) => {
    S.progress = p
    if (S.busy === 'install') paintInstallHud()
  })
  // 启动器日志高频到达时合并刷新，最多约 8 次/秒，避免每条日志都重排日志面板
  let logPaintTimer = null
  const scheduleLogPaint = () => {
    if (logPaintTimer) return
    logPaintTimer = setTimeout(() => {
      logPaintTimer = null
      if (S.page === 'logs') paintLogConsole()
    }, 120)
  }
  api.on('kernel:log', (line) => {
    S.logs.push(line)
    if (S.logs.length > 3000) S.logs = S.logs.slice(-2000)
    const lv = S.logView
    if (S.page === 'logs' && lv && lv.source === 'launcher' && !lv.loading) {
      lv.text += (lv.text ? '\n' : '') + line
      scheduleLogPaint()
    }
  })
  // 每个 IPC 调用点都会在自己的 catch 里给出具体提示，这里不再全局弹 toast，
  // 避免同一个错误同时出现“内联提示 + 横幅 + 全局 toast”三份。
  api.on('kernel:error', (msg) => console.warn('[kernel]', msg))
  // 下载任务中心：主进程推送最新任务列表
  api.on('kernel:tasks', (list) => {
    S.tasks = Array.isArray(list) ? list : []
    try { renderStatusbar() } catch {}
    if (S._taskDraw) { try { S._taskDraw() } catch {} }
  })
  // 游戏退出：刷新状态与本地会话记录；有明确崩溃特征时展示崩溃分析，否则按配置展示本次会话摘要
  api.on('kernel:game-exit', async (info) => {
    try { await refreshState() } catch {}
    if (!info) return
    if (info.analysis?.matches?.length) {
      setTimeout(() => presentCrashAnalysis(info.analysis, info), 200)
      return
    }
    if (info.session && S.st?.config?.sessionSummary !== false) {
      setTimeout(() => showSessionSummary(info.session), 300)
    }
  })

  await refreshState()
  await setUiLang(S.st?.config?.lang || 'zh_cn')
  try { S.recConfig = await K.recConfig() } catch { S.recConfig = { groups: [] } }
  try { S.logs = await K.logs() } catch {}
  try { S.tasks = await K.tasks() } catch { S.tasks = [] }
  try { renderStatusbar() } catch {}

  // 微软账户启动时后台核对一次最新皮肤/头像（不阻塞界面，皮肤变了才重绘）
  if (K.avatarSync && (S.st.accounts || []).some((a) => a.type === 'microsoft')) {
    syncMicrosoftAvatars(true).catch(() => {})
  }

  // 游戏启动/退出时同步一次状态：轮询降级 —— 窗口隐藏时暂停，低配模式 9s；游戏运行时性能模式也降到 9s
  const statePollDelay = () => ((S.st?.config?.lowSpec === true || (S.st?.running && S.st?.config?.gamePerfMode !== false)) ? 9000 : 3000)
  const pollStateOnce = async () => {
    if (!S.busy && !document.hidden) {
      try {
        const st = await K.state()
        const changed = (!!st.running !== !!S.st?.running) || st.versions.length !== S.st?.versions.length
        if (changed) {
          S.st = st
          applyTheme(st.config)
          renderNav(); renderStatusbar(); renderDock(); render()
        }
      } catch {}
    }
    setTimeout(pollStateOnce, statePollDelay())
  }
  setTimeout(pollStateOnce, statePollDelay())
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !S.st) return
    K.state().then((st) => {
      S.st = st
      applyTheme(st.config)
      renderNav(); renderStatusbar(); renderDock()
    }).catch(() => {})
  })

  // 首次启动：新手教程（看过的版本不再自动弹；设置里可随时重看）
  const cfgBoot = S.st?.config || {}
  if ((cfgBoot.guideVersion ?? 0) < GUIDE_VERSION) {
    setTimeout(() => openTutorial(), 250)
  }

  // 场景组合预设（T06）：硬件选档 + 预设清单（本地/远程缓存）在首屏渲染前就绪
  try { S.recProfile = await K.recommendProfile() } catch { S.recProfile = null }
  try { S.presetsCache = await K.presetsConfig() } catch { S.presetsCache = null }
  try { S.appUpdateInfo = await K.appUpdateInfo() } catch { S.appUpdateInfo = null }

  nav('home')
}

/* ---------------- 页面模块装配（ui/pages/*.js） ---------------- */
const PAGE_CTX = {
  S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, RECOMMENDED, installRecommended, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, isTranslated, TRANSLATED_LANGS, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, viewedVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, recGroupTip, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinFaceUrl, skinModalHtml, presetModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, cancelRecInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render,
  bindAssetRowControls, assetSelOf, syncBatchBar, batchAssetAct, bindModalEsc, clearModalEsc,
  tagsOf, allTagsOf, tagFilterOf, setTagFilter, openTagEditor, whenIdle, navVisibleIds, NAV_HIDEABLE, NAV_FIXED,
}
const homePageApi = createHomePage(PAGE_CTX)
const { pageHome } = homePageApi
const { pageDownload } = createDownloadPage(PAGE_CTX)
const multiplayerApi = createMultiplayerPage(PAGE_CTX)
const { pageMultiplayer, loadServerPings, serverPingRow, openAddServer } = multiplayerApi
const modsPageApi = createModsPage(PAGE_CTX)
const { pageMods, isInstalledCurrent, updatesForCurrent, updatesBanner, loadModScan, conflictBanner, duplicateBanner, openSnapshotModal, recBarHtml, mrBody, autoMrRefresh, mrSearch, mrInstall, loadUpdates, updateOne, updateAll } = modsPageApi
const { pageSaves , showSaveScanResult } = createSavesPage(PAGE_CTX)
const { pageSettings } = createSettingsPage(PAGE_CTX)
const { pageFiles } = createFilesPage(PAGE_CTX)
const logsPageApi = createLogsPage(PAGE_CTX)
const { pageLogs, logState, loadLogView, paintLogConsole, makeSupportBundle, openCrashLogs, presentCrashAnalysis, openSessionHistory } = logsPageApi
const screenshotPageApi = createScreenshotsPage(PAGE_CTX)
const { pageScreenshots, loadScreenshots } = screenshotPageApi
const personalizePageApi = createPersonalizePage(PAGE_CTX)
const { pagePersonalize, hslToHex, hexToHue, HUE24, BG_HUES, nearestHueIndex } = personalizePageApi
const { pageGuide } = createGuidePage(PAGE_CTX)
PAGES = { home: pageHome, download: pageDownload, multiplayer: pageMultiplayer, mods: pageMods, saves: pageSaves, screenshots: pageScreenshots, settings: pageSettings, files: pageFiles, guide: pageGuide, logs: pageLogs, personalize: pagePersonalize }

boot()
