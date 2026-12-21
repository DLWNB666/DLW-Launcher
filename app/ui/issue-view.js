// 体检 / 崩溃分析问题卡片渲染（T15 从 ui.js 拆出）
import { esc } from './format.js'

export const FIX_ACTIONS = {
  openSettings: ['settings', '打开设置'],
  installJava: ['settings', '确认修复 Java'],
  fixMemory: ['settings', '确认调整内存'],
  repairVersionFiles: ['download', '一键修复版本文件'],
  openJvm: ['settings', '去 JVM 高级设置'],
  openMods: ['mods', '打开模组页'],
  fixIris: ['mods', '去装 Iris / Oculus'],
  openLoader: ['download', '去装加载器'],
  openLogs: ['logs', '查看日志'],
  openDownload: ['download', '打开下载页'],
  openAccounts: ['accounts', '账户管理'],
}
export const ISSUE_LEVEL_LABEL = { error: '阻断', warn: '提示', hit: '崩溃特征' }

/** P1-5：定位到的具体 Mod / 文件（已安装 → 跳模组页定位；缺失依赖 → 去在线资源搜；mixin 配置 → 静态展示） */
export function targetsHtml(i) {
  const raw = Array.isArray(i?.targets) ? i.targets.filter((t) => t && t.name) : []
  if (!raw.length) return ''
  // 同一张卡片里 mixin 配置 / mod id / 类名可能都对应同一个 jar，按展示内容去重，避免重复 chip
  const seen = new Set()
  const ts = []
  for (const t of raw) {
    const key = (t.file && t.installed !== false && t.type !== 'info') ? `file:${t.file}` : `${t.type}:${t.name}`
    if (seen.has(key)) continue
    seen.add(key)
    ts.push(t)
  }
  const chips = ts.map((t) => {
    if (t.file && t.installed !== false && t.type !== 'info') {
      const disabled = t.enabled === false
      const extra = t.modId && !String(t.file).toLowerCase().includes(String(t.modId).toLowerCase()) ? `（${t.modId}）` : ''
      const text = `${t.file}${extra}${disabled ? ' · 已禁用' : ''}`
      return `<button class="issue-target" data-locate-file="${esc(t.file)}" title="到模组页定位这个文件">${esc(text)}</button>`
    }
    if (t.type === 'mod') {
      const label = t.modName && t.modName.toLowerCase() !== String(t.name).toLowerCase() ? `${t.modName}（${t.name}）` : t.name
      return `<button class="issue-target missing" data-search-mod="${esc(t.name)}" title="到在线资源搜索这个模组">${esc(label)} · 未找到已安装文件，去搜索</button>`
    }
    if (t.type === 'file') return `<span class="issue-target static" title="日志里提到的文件">${esc(t.name)}</span>`
    if (t.type === 'config') return `<span class="issue-target static" title="Mixin 配置文件">${esc(t.name)}</span>`
    if (t.type === 'class') return `<span class="issue-target static" title="日志里的类名">${esc(t.name)}</span>`
    return `<span class="issue-target static">${esc(t.name)}</span>`
  }).join('')
  return `<div class="issue-targets"><span class="issue-targets-label">定位到</span>${chips}</div>`
}

export function issuesHtml(issues) {
  return `<div class="issue-list">${(issues ?? []).map((i) => {
    const fix = FIX_ACTIONS[i.fix]
    return `<div class="issue-card ${esc(i.level || 'warn')}">
      <div class="issue-head"><span class="issue-tag">${esc(ISSUE_LEVEL_LABEL[i.level] ?? '提示')}</span><b>${esc(i.title ?? '问题')}</b></div>
      ${i.cause ? `<div class="issue-cause">${esc(i.cause)}</div>` : ''}
      ${i.advice ? `<div class="issue-advice">${esc(i.advice)}</div>` : ''}
      ${targetsHtml(i)}
      ${Array.isArray(i.evidence) && i.evidence.length ? `<div class="issue-ev">${i.evidence.map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}
      ${fix ? `<div class="issue-acts"><button class="btn sm ghost issue-fix" data-fix="${esc(i.fix)}">${esc(fix[1])}</button></div>` : ''}
    </div>`
  }).join('')}</div>`
}