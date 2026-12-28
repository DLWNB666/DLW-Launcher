/* DLW Launcher · 页面模块：multiplayer（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createMultiplayerPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

let pingSeq = 0

async function loadServerPings(force = false) {
  const servers = S.st?.servers ?? []
  const mc = currentMcVersion()
  const key = servers.map((s) => s.id).sort().join(',') + '|' + mc
  if (!servers.length) {
    S.pings = { key, at: Date.now(), loading: false, map: {}, err: '' }
    if (S.page === 'multiplayer') render()
    return
  }
  if (!force && S.pings && S.pings.key === key && S.pings.at && Date.now() - S.pings.at < 15000) return
  if (S.pings?.loading && S.pings?.key === key) return
  const mySeq = ++pingSeq
  S.pings = { key, at: S.pings?.at ?? 0, loading: true, map: S.pings?.key === key ? (S.pings.map ?? {}) : {}, err: '' }
  if (S.page === 'multiplayer') render()
  try {
    const r = await K.serverPings(mc, { timeout: 6000 })
    if (mySeq !== pingSeq) return
    const map = {}
    for (const item of r.servers ?? []) map[item.id] = item
    S.pings = { key, at: Date.now(), loading: false, map, err: '' }
  } catch (e) {
    if (mySeq !== pingSeq) return
    S.pings = { key, at: Date.now(), loading: false, map: {}, err: String(e.message ?? e) }
  }
  if (S.page === 'multiplayer') render()
}

function serverPingRow(s) {
  const p = S.pings?.map?.[s.id] ?? null
  const pending = !p && S.pings?.loading
  const icon = p?.online && p.favicon
    ? `<div class="ico srv-fav"><img src="${esc(p.favicon)}" alt=""></div>`
    : `<div class="ico ${p?.online ? 'green' : (p && !p.online ? 'gray' : (s.lastPlayed ? 'green' : 'gray'))}"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg></div>`
  let status = ''
  if (!p) {
    status = `<span class="chip">${pending ? '检测中…' : '等待检测'}</span>`
  } else if (p.online) {
    const verLabel = p.version?.name ? esc(p.version.name) : ''
    const verChip = verLabel
      ? (p.compatible === false
        ? `<span class="chip warn" title="当前实例是 ${esc(currentMcVersion() || '未知')}，版本不一致可能进不去">${verLabel} · 版本不一致</span>`
        : `<span class="chip">${verLabel}</span>`)
      : ''
    status = `<span class="chip release">${fmtNum(p.latency)} ms</span><span class="chip">${fmtNum(p.players?.online ?? 0)}/${fmtNum(p.players?.max ?? 0)} 在线</span>${verChip}`
  } else {
    status = `<span class="chip warn">离线</span><span>${esc(p.error || '无法连接')}</span>`
  }
  const srvTip = p?.srv ? ` title="SRV → ${esc(p.srv.target)}:${p.srv.port}"` : ''
  return `
    <div class="row">
      ${icon}
      <div class="grow">
        <div class="name"${srvTip}>${esc(s.addr)}</div>
        <div class="meta">${status}</div>
        <div class="meta"><span class="chip ${s.lastPlayed ? 'release' : ''}">${s.lastPlayed ? '已进入过' : '未进入'}</span><span>${s.lastPlayed ? fmtDate(s.lastPlayed) : '添加于 ' + fmtDate(s.addedAt)}</span></div>
        ${p?.online && p.motd ? `<div class="srv-motd">${esc(p.motd)}</div>` : ''}
      </div>
      <div class="acts">
        <button class="btn sm" data-join="${s.id}" ${S.st?.running || !currentVersion() ? 'disabled' : ''} title="${S.st?.running ? '游戏正在运行，先停止再进入服务器' : !currentVersion() ? '还没有安装版本，先到「下载」安装一个' : '启动游戏并直接连到这个服务器'}">进入</button>
        <button class="btn sm ghost" data-srv-remove="${s.id}">删除</button>
      </div>
    </div>`
}

function pageMultiplayer() {
  const st = S.st
  const v = currentVersion()
  const servers = (st.servers ?? []).slice().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0))
  const pingLoading = !!S.pings?.loading
  return `
  <div class="page">
    <div class="page-head">
      <h1>联机</h1><span class="sub">${servers.length} 个服务器 · 启动时自动连接</span>
      ${servers.length ? `<div class="right">
        <button class="btn sm ghost" id="refresh-pings" ${pingLoading ? 'disabled' : ''}>${pingLoading ? '检测中…' : '刷新状态'}</button>
        <button class="btn sm primary" id="add-server">+ 添加服务器</button>
      </div>` : ''}
    </div>

    <section class="glass card">
        <div class="card-head"><div class="card-title">服务器列表</div><span class="hint">当前 ${v ? esc(v.id) : '未安装版本'} · ${esc(currentAccount()?.name ?? '未登录')} · 正版服需正版登录；离线服不要求正版账户，但仍需协议版本兼容</span></div>
        ${servers.length ? `<div class="list scroll">${servers.map((s) => serverPingRow(s)).join('')}</div>`
        : `<div class="empty"><div class="big"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg></div><b>还没有服务器</b><span>添加地址后点「进入」，启动游戏会自动连过去。正版服需正版登录；离线服不要求正版账户，但仍需协议版本兼容（跨版本插件除外）。</span><button class="btn sm primary" id="add-server2">添加服务器</button></div>`}
        ${S.pings?.err ? `<div class="hint" style="padding:6px 2px 0">状态检测失败：${esc(S.pings.err)}</div>` : ''}
        ${servers.length && !v ? `<div class="hint" style="padding:6px 2px 0">还没有安装版本，「进入」暂时不可用；先到「下载 → 在线下载」安装一个游戏版本。</div>` : ''}
      </section>
  </div>`
}

function openAddServer() {
  modal({
    title: '添加服务器',
    desc: '填服务器地址，可带端口（默认 25565）。添加后点「进入」会启动游戏并自动直连服务器。',
    input: { placeholder: '例如 mc.example.com:25565', maxlength: 90 },
    confirmText: '添加',
    onConfirm: async (addr) => {
      await K.serverAdd(addr)
      await refreshState(); render()
      loadServerPings(true)
      toast('服务器已添加', 'ok')
    },
  })
}

  return { loadServerPings, serverPingRow, pageMultiplayer, openAddServer }
}
