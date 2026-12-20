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

export function issuesHtml(issues) {
  return `<div class="issue-list">${(issues ?? []).map((i) => {
    const fix = FIX_ACTIONS[i.fix]
    return `<div class="issue-card ${esc(i.level || 'warn')}">
      <div class="issue-head"><span class="issue-tag">${esc(ISSUE_LEVEL_LABEL[i.level] ?? '提示')}</span><b>${esc(i.title ?? '问题')}</b></div>
      ${i.cause ? `<div class="issue-cause">${esc(i.cause)}</div>` : ''}
      ${i.advice ? `<div class="issue-advice">${esc(i.advice)}</div>` : ''}
      ${Array.isArray(i.evidence) && i.evidence.length ? `<div class="issue-ev">${i.evidence.map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}
      ${fix ? `<div class="issue-acts"><button class="btn sm ghost issue-fix" data-fix="${esc(i.fix)}">${esc(fix[1])}</button></div>` : ''}
    </div>`
  }).join('')}</div>`
}