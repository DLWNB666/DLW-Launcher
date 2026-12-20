/** 首页场景入口注册表：[{ id, title, icon, presetId, action }]（T06 填充） */
const entries = []

export function registerScenario(item) {
  if (!item?.id) throw new Error('scenario 需要 id')
  if (entries.some((e) => e.id === item.id)) return false
  entries.push(item)
  return true
}

export function unregisterScenario(id) {
  const i = entries.findIndex((e) => e.id === id)
  if (i < 0) return false
  entries.splice(i, 1)
  return true
}

export function listScenarios() {
  return entries.slice()
}

export default entries