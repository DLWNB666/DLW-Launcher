// DLW UI 公共格式化工具（T15 从 ui.js 拆出）
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const fmtMB = (mb) => (mb >= 1024 ? (mb / 1024).toFixed(1).replace(/\.0$/, '') + ' GB' : mb + ' MB')
export const fmtSize = (n) => {
  const v = Math.max(0, Number(n) || 0)
  if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB'
  if (v >= 1024) return (v / 1024).toFixed(0) + ' KB'
  return `${Math.round(v)} B`
}
export const fmtDate = (t) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const fmtDateTime = (t) => {
  const d = new Date(t)
  return `${fmtDate(t)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
export const loaderName = { vanilla: '原版', fabric: 'Fabric', forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' }

/** 新手推荐目标：下载页横幅、主页空状态、新手教程共用这一处，避免三处口径各说一套 */
export const RECOMMENDED = { mc: '1.20.1', loader: 'fabric', label: '1.20.1 + Fabric' }
export function fmtNum(n) {
  if (n >= 1e8) return (n / 1e8).toFixed(1) + '亿'
  if (n >= 1e4) return (n / 1e4).toFixed(1) + '万'
  return String(n ?? 0)
}