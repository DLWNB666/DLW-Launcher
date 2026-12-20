/** Ctrl+K 命令注册表：[{ id, title, keywords, run }]（T14c 填充） */
const entries = []

export function registerCommand(item) {
  if (!item?.id || typeof item.run !== 'function') throw new Error('command 需要 id 和 run')
  if (entries.some((e) => e.id === item.id)) return false
  entries.push({ keywords: [], ...item })
  return true
}

export function listCommands() {
  return entries.slice()
}

/** 内置命令：run 返回 { ui: '<动作>' }，由主进程转回界面执行 */
const BUILTIN = [
  { id: 'nav.home', title: '打开主页', keywords: ['主页', '首页', 'home', '导航'], run: () => ({ ui: 'nav:home' }) },
  { id: 'nav.download', title: '打开下载', keywords: ['下载', '安装', 'download', 'install'], run: () => ({ ui: 'nav:download' }) },
  { id: 'nav.multiplayer', title: '打开联机', keywords: ['联机', '服务器', 'multiplayer', 'server'], run: () => ({ ui: 'nav:multiplayer' }) },
  { id: 'nav.mods', title: '打开模组', keywords: ['模组', '光影', '材质', 'mods', 'shader'], run: () => ({ ui: 'nav:mods' }) },
  { id: 'nav.saves', title: '打开存档', keywords: ['存档', '备份', 'saves', 'backup'], run: () => ({ ui: 'nav:saves' }) },
  { id: 'nav.settings', title: '打开设置', keywords: ['设置', '配置', 'settings'], run: () => ({ ui: 'nav:settings' }) },
  { id: 'nav.files', title: '打开目录与日志', keywords: ['目录', '日志', '求助包', '快捷方式', 'files', 'logs'], run: () => ({ ui: 'nav:files' }) },
  { id: 'nav.personalize', title: '打开个性化', keywords: ['个性化', '主题', '背景', '外观', 'theme', 'personalize'], run: () => ({ ui: 'nav:personalize' }) },
  { id: 'nav.guide', title: '打开新手教程', keywords: ['新手', '教程', '引导', 'guide', 'tutorial'], run: () => ({ ui: 'nav:guide' }) },
  { id: 'game.launch', title: '启动当前实例', keywords: ['启动', '开始', 'launch', 'run', 'play'], run: () => ({ ui: 'launch' }) },
  { id: 'game.stop', title: '停止游戏', keywords: ['停止', '结束', '关闭游戏', 'stop'], run: () => ({ ui: 'stop' }) },
  { id: 'app.refresh', title: '刷新状态', keywords: ['刷新', '重载', 'refresh', 'reload'], run: () => ({ ui: 'refresh' }) },
]
for (const c of BUILTIN) registerCommand(c)

export default entries