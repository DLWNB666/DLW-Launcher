/** 工具页卡片注册表：[{ id, title, entry }]（T14c 填充） */
const entries = []

export function registerTool(item) {
  if (!item?.id) throw new Error('tool 需要 id')
  if (entries.some((e) => e.id === item.id)) return false
  entries.push(item)
  return true
}

export function unregisterTool(id) {
  const i = entries.findIndex((e) => e.id === id)
  if (i < 0) return false
  entries.splice(i, 1)
  return true
}

export function listTools() {
  return entries.slice()
}

export default entries