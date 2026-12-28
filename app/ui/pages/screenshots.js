/* DLW Launcher · 页面模块：screenshots（截图画廊） */
export function createScreenshotsPage(h) {
  const { S, K, $, esc, fmtSize, fmtDateTime, render, renderNav } = h

  function shotState() {
    return S.gallery ?? (S.gallery = { vid: '', items: [], loading: false, loaded: false, err: '', sel: new Set() })
  }

  async function loadScreenshots(force = false) {
    const g = shotState()
    const vid = S.st?.selectedVersion || ''
    if (!force && g.loaded && g.vid === vid) return
    g.vid = vid
    g.loading = true
    g.err = ''
    if (S.page === 'screenshots') render()
    try {
      const r = await K.screenshots(vid)
      if (g.vid !== vid) return
      g.items = Array.isArray(r?.items) ? r.items : []
      const names = new Set(g.items.map((x) => x.name))
      g.sel = new Set([...g.sel].filter((n) => names.has(n)))
      g.loaded = true
    } catch (e) {
      g.items = []
      g.sel = new Set()
      g.err = String(e?.message ?? e)
      g.loaded = true
    } finally {
      g.loading = false
      if (S.page === 'screenshots') { render(); renderNav() }
    }
  }

  function pageScreenshots() {
    const g = shotState()
    const vid = S.st?.selectedVersion || ''
    // 切换实例后清空旧列表，避免短暂显示上一实例的截图（异步加载由 nav 触发）
    if (g.loaded && g.vid !== vid) { g.vid = vid; g.items = []; g.sel = new Set(); g.loaded = false }
    const items = g.items
    const selCount = g.sel?.size || 0
    return `
  <div class="page">
    <div class="page-head">
      <h1>截图</h1><span class="sub">${vid ? esc(vid) : '未选择版本'} · ${items.length} 张游戏截图</span>
      <div class="right">
        <button class="btn sm ghost" id="shots-refresh">刷新</button>
        <button class="btn sm ghost" id="shots-open-dir">打开文件夹</button>
        <button class="btn sm ghost" id="shots-select-all" ${items.length ? '' : 'disabled'}>${items.length && selCount === items.length ? '取消全选' : '全选'}</button>
        <button class="btn sm danger" id="shots-del-sel" ${selCount ? '' : 'disabled'}>删除所选${selCount ? `（${selCount}）` : ''}</button>
      </div>
    </div>
    <section class="glass card shots-card">
      <div class="card-head"><div class="card-title">游戏截图</div><span class="hint">游戏里按 F2 保存到当前实例的 screenshots 目录；点击图片可预览、复制、定位或删除</span></div>
      ${g.loading && !items.length ? `<div class="empty" style="padding:30px 0"><b>正在读取截图…</b><span>扫描当前实例的 screenshots 目录</span></div>`
        : g.err ? `<div class="empty" style="padding:30px 0"><b>读取截图失败</b><span>${esc(g.err)}</span></div>`
        : items.length ? `<div class="shot-grid">${items.map((it) => `
          <div class="shot-card${g.sel.has(it.name) ? ' sel' : ''}" data-shot-name="${esc(it.name)}" tabindex="0" role="button" title="点击预览 ${esc(it.name)}">
            <label class="shot-check" title="选择这张截图"><input type="checkbox" data-shot-check="${esc(it.name)}" ${g.sel.has(it.name) ? 'checked' : ''}></label>
            <div class="shot-thumb"><img src="${esc(it.url)}" alt="${esc(it.name)}" loading="lazy" draggable="false"></div>
            <div class="shot-info"><b title="${esc(it.name)}">${esc(it.name)}</b><span>${fmtSize(it.size)} · ${fmtDateTime(it.mtime)}</span></div>
            <button class="icon-btn danger shot-del" data-shot-del="${esc(it.name)}" title="删除这张截图"><svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>
          </div>`).join('')}</div>`
        : `<div class="empty" style="padding:30px 0"><div class="big"><svg viewBox="0 0 24 24"><path d="M4 8h3l2-3h6l2 3h3v12H4z"/><circle cx="12" cy="13" r="3.5"/></svg></div><b>还没有游戏截图</b><span>${vid ? '进入游戏后按 F2 截图，图片会自动出现在这里。' : '先在主页选择一个已安装版本，再进游戏按 F2 截图。'}</span></div>`}
    </section>
  </div>`
  }

  return { pageScreenshots, loadScreenshots, shotState }
}