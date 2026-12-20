import { MC_LANGUAGES, langLabel, isRtl, isTranslated, TRANSLATED_LANGS } from './languages.js'
import EXTRA from './extra.js'
import EXTRA2 from './extra-more.js'
import EXTRA3 from './extra-settings.js'
import EXTRA4 from './extra-appearance.js'
import EXTRA5 from './extra-mods.js'
import EXTRA6 from './extra-status.js'
import EXTRA7 from './extra-library.js'
import EXTRA8 from './extra-tools.js'
import EXTRA9 from './extra-updates.js'
import EXTRA10 from './extra-launch.js'
import EXTRA11 from './extra-manage.js'
import EXTRA12 from './extra-account.js'
import EXTRA13 from './extra-appearance2.js'
import EXTRA14 from './extra-mods2.js'
import EXTRA15 from './extra-misc.js'
import EXTRA16 from './extra-ping.js'
import EXTRA17 from './extra-guide.js'
import EXTRA18 from './extra-fill.js'
import EXTRA19 from './extra-fill2.js'

export { MC_LANGUAGES, langLabel, isRtl, isTranslated, TRANSLATED_LANGS }

let current = 'zh_cn'
let dict = {}
let patterns = []
let observer = null
let scheduled = false

/* 模板词条：key 里含 {0} {1} 这类占位符时编译成正则（非贪婪捕获），
 * 命中的文本节点按占位符替换；捕获到的内容如果本身在词典里也会一并翻译。
 * 用于「7 项」「24 线程」「在线下载（936）」这类带运行时数字的句子。 */
function buildPatterns(d) {
  patterns = []
  for (const [k, v] of Object.entries(d)) {
    if (!/\{\d+\}/.test(k)) continue
    const parts = k.split(/\{(\d+)\}/)
    let src = ''
    const order = []
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 0) src += parts[i].replace(/[.*+?^$()|[\]\\]/g, '\\$&')
      else { src += '([\\s\\S]+?)'; order.push(Number(parts[i])) }
    }
    try { patterns.push({ re: new RegExp('^' + src + '$'), v, order }) } catch {}
  }
}

/** 查词：精确命中 → 空白归一化后命中 → 模板匹配 */
function lookup(text) {
  if (!text) return null
  const exact = dict[text]
  if (exact && exact !== text) return exact
  const norm = text.replace(/\s+/g, ' ')
  if (norm !== text) {
    const hit = dict[norm]
    if (hit && hit !== norm) return hit
  }
  if (!patterns.length) return null
  for (const p of patterns) {
    const m = p.re.exec(norm)
    if (!m) continue
    const val = p.v.replace(/\{(\d+)\}/g, (_, n) => {
      const idx = p.order.indexOf(Number(n))
      if (idx < 0) return m[0]
      const cap = m[idx + 1]
      const hit = dict[cap]
      return hit && hit !== cap ? hit : cap
    })
    return val !== text ? val : null
  }
  return null
}

export function t(text) {
  if (!text) return text
  return lookup(text) ?? text
}

const ATTRS = ['placeholder', 'title', 'aria-label']
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE'])

function skipEl(el) {
  if (!el || el.nodeType !== 1) return false
  if (SKIP_TAGS.has(el.tagName)) return true
  return !!el.closest?.('[data-no-i18n]')
}

let changedTick = 0

function translateTextNode(node) {
  if (!node.nodeValue) return
  const parent = node.parentElement
  if (parent && skipEl(parent)) return
  const raw = node.nodeValue
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw)
  if (!m) return
  const core = m[2]
  if (!core) return
  const hit = lookup(core)
  if (hit && hit !== core) { node.__dlwSrc = raw; node.nodeValue = m[1] + hit + m[3]; changedTick++ }
}

function translateElement(el) {
  if (!el || skipEl(el)) return
  for (const attr of ATTRS) {
    const v = el.getAttribute?.(attr)
    if (!v) continue
    const hit = lookup(v)
    if (hit && hit !== v) {
      if (!el.__dlwAttr) el.__dlwAttr = {}
      el.__dlwAttr[attr] = v
      el.setAttribute(attr, hit)
      changedTick++
    }
  }
}

/* 翻译前记住原文，切回中文或跨语言直切时先把常驻节点（拖拽遮罩、提示条等）还原成原文再翻 */
function restoreTree(root) {
  if (!root) return
  if (root.nodeType === 3) {
    if (root.__dlwSrc !== undefined && root.nodeValue !== root.__dlwSrc) root.nodeValue = root.__dlwSrc
    return
  }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  let n = walker.currentNode
  while (n) {
    if (n.nodeType === 3) {
      if (n.__dlwSrc !== undefined && n.nodeValue !== n.__dlwSrc) n.nodeValue = n.__dlwSrc
    } else if (n.nodeType === 1 && n.__dlwAttr) {
      for (const attr of ATTRS) {
        if (n.__dlwAttr[attr] !== undefined && n.getAttribute(attr) !== n.__dlwAttr[attr]) n.setAttribute(attr, n.__dlwAttr[attr])
      }
    }
    n = walker.nextNode()
  }
}

function translateTree(root) {
  if (!root) return
  if (root.nodeType === 3) { translateTextNode(root); return }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(n) {
      if (n.nodeType === 1 && skipEl(n)) return NodeFilter.FILTER_REJECT
      if (n.nodeType === 1 && SKIP_TAGS.has(n.tagName)) return NodeFilter.FILTER_REJECT
      return NodeFilter.FILTER_ACCEPT
    },
  })
  let n = walker.currentNode
  while (n) {
    if (n.nodeType === 3) translateTextNode(n)
    else if (n.nodeType === 1) translateElement(n)
    n = walker.nextNode()
  }
}

function runTranslate(root = document.body) {
  if (!root) return
  const before = changedTick
  if (observer) observer.disconnect()
  try { translateTree(root) } catch {}
  if (observer) observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS })
  // 局部 translateDom 会 disconnect 并丢弃其它节点刚入队的变更（如侧栏版本号），
  // 局部翻译后再排一次全量翻译把漏掉的补回来（body 级不会再排，避免死循环）
  if (root !== document.body) scheduleTranslate()
}

function scheduleTranslate() {
  if (scheduled) return
  scheduled = true
  requestAnimationFrame(() => {
    scheduled = false
    runTranslate(document.body)
  })
}

function ensureObserver() {
  if (observer) return
  observer = new MutationObserver(() => scheduleTranslate())
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS })
}

async function importLocale(code) {
  try {
    return (await import(`./locales/${code}.js`)).default ?? {}
  } catch {
    return null
  }
}

async function loadDict(lang) {
  if (lang === 'zh_cn') return {}
  const ex = (code) => ({ ...(EXTRA[code] ?? {}), ...(EXTRA2[code] ?? {}), ...(EXTRA3[code] ?? {}), ...(EXTRA4[code] ?? {}), ...(EXTRA5[code] ?? {}), ...(EXTRA6[code] ?? {}), ...(EXTRA7[code] ?? {}), ...(EXTRA8[code] ?? {}), ...(EXTRA9[code] ?? {}), ...(EXTRA10[code] ?? {}), ...(EXTRA11[code] ?? {}), ...(EXTRA12[code] ?? {}), ...(EXTRA13[code] ?? {}), ...(EXTRA14[code] ?? {}), ...(EXTRA15[code] ?? {}), ...(EXTRA16[code] ?? {}), ...(EXTRA17[code] ?? {}), ...(EXTRA18[code] ?? {}), ...(EXTRA19[code] ?? {}) })
  // 中文变体不能回退到英文，否则会出现中文和英文混杂
  if (lang === 'zh_tw' || lang === 'zh_hk') {
    const tw = (await importLocale('zh_tw')) ?? {}
    if (lang === 'zh_tw') return { ...tw, ...ex('zh_tw') }
    const hk = (await importLocale('zh_hk')) ?? {}
    return { ...tw, ...ex('zh_tw'), ...hk, ...ex('zh_hk') }
  }
  if (lang === 'en_us') return { ...((await importLocale('en_us')) ?? {}), ...ex('en_us') }
  let base = {}
  try { base = (await import('./locales/en_us.js')).default ?? {} } catch {}
  const loc = await importLocale(lang)
  return { ...base, ...ex('en_us'), ...(loc ?? {}), ...ex(lang) }
}

export async function setUiLang(lang) {
  current = MC_LANGUAGES.includes(lang) ? lang : 'zh_cn'
  dict = await loadDict(current)
  buildPatterns(dict)
  const html = document.documentElement
  html.lang = current.replace('_', '-')
  html.dir = isRtl(current) ? 'rtl' : 'ltr'
  document.body.dataset.lang = current
  ensureObserver()
  // 先把之前翻过的常驻节点还原成原文，再按新语言翻一遍（切回 zh_cn 或 en→zh_tw 跨语言直切都靠这一步）
  if (observer) observer.disconnect()
  try { restoreTree(document.body) } catch {}
  if (observer) observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS })
  runTranslate(document.body)
  return current
}

export function translateDom(root = document.body) {
  runTranslate(root)
}