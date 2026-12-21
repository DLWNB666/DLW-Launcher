/* DLW Launcher · 页面模块：home（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createHomePage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtNum, loaderName, RECOMMENDED, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinFaceUrl, skinModalHtml, presetModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

function pageHome() {
  const st = S.st
  const v = currentVersion()
  const acc = currentAccount()
  const prof = S.recProfile
  const pcfg = S.presetsCache?.presets ?? {}
  const curLoader = String(v?.loader || 'vanilla').toLowerCase()
  const presetItemsFor = (key) => {
    const list = pcfg[key]?.items ?? []
    return isModLoader(curLoader) ? list.filter((it) => !Array.isArray(it.loaders) || !it.loaders.length || it.loaders.includes(curLoader)) : list
  }
  // 场景卡片状态：装了哪些 / 还差几项 / 有没有被禁用的；没有加载器或版本时退回原来的项数文案
  const sceneState = (key, id) => {
    const allItems = presetItemsFor(key)
    if (!isModLoader(curLoader)) return { text: id === 'server' ? '联机向' : `${allItems.length} 项`, cls: '', tip: '' }
    const compatKey = `${v?.id || ''}|${curLoader}`
    const compat = S.presetCompat?.key === compatKey ? S.presetCompat : null
    const incompatible = new Set(compat?.incompatible ?? [])
    const items = compat ? allItems.filter((it) => !incompatible.has(it.projectId)) : allItems
    const noCompat = compat ? allItems.length - items.length : 0
    const recs = S.st.mrInstalled ?? {}
    const mods = S.st.mods ?? []
    let disabled = 0, missing = 0
    for (const it of items) {
      const rec = recs[it.projectId]
      if (!rec || !rec.file) { missing++; continue }
      const hit = mods.find((m) => m.file === rec.file || m.file === `${rec.file}.disabled`)
      if (!hit) missing++
      else if (!hit.enabled) disabled++
    }
    const installed = Math.max(0, items.length - missing - disabled)
    const tip = `当前版本：已装 ${installed} · 未装 ${missing}${disabled ? ` · 禁用 ${disabled}` : ''}${noCompat ? ` · 当前版本暂无兼容 ${noCompat} 项` : ''}`
    if (!missing && !disabled) return { text: '已就绪', cls: ' ready', tip }
    if (!missing && disabled) return { text: `${disabled} 项已禁用`, cls: ' warn', tip }
    return { text: `还差 ${missing} 项`, cls: '', tip }
  }
  const sceneList = [
    { id: 'optimize', title: pcfg.optimize?.title || '流畅优化', desc: pcfg.optimize?.desc || '帧率与加载优化，按当前版本/加载器自动配', state: sceneState('optimize', 'optimize'),
      icon: '<svg viewBox="0 0 24 24"><path d="M13 3L5 13h6l-1 8 8-11h-6l1-7z"/></svg>' },
    { id: 'shader', title: pcfg.shader?.title || '光影支持', desc: pcfg.shader?.desc || '优化底子 + Iris / Oculus 光影加载器', state: sceneState('shader', 'shader'),
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1"/></svg>' },
    { id: 'server', title: pcfg.server?.title || '联机稳定', desc: pcfg.server?.desc || '进别人服务器也稳，少装渲染类模组减少冲突', state: sceneState('server', 'server'),
      icon: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z"/></svg>' },
  ]
  const skinSource = st.skin.source === 'premium'
    ? `正版皮肤${st.skin.premiumName ? ' · ' + esc(st.skin.premiumName) : ''}`
    : ((st.skin.source === 'custom' || st.skin.imported) ? '自定义皮肤' : '默认皮肤')
  const presetList = Array.isArray(st.presetSkins) ? st.presetSkins : []
  // 首页只展示最近用过的和最近添加的皮肤：使用中优先，其次按最近使用 / 添加时间倒序
  const recentScore = (p) => {
    if (p.active) return Number.MAX_SAFE_INTEGER
    return Math.max(Number(p.usedAt) || 0, Number(p.addedAt) || 0, 0)
  }
  const presetRecent = [...presetList].sort((a, b) => recentScore(b) - recentScore(a))
  // 首页固定展示 6 个头像；进入全部预设皮肤的入口只保留卡片底部那个「更多皮肤」按钮
  const presetShown = presetRecent.slice(0, 6)
  const verFav = new Set(st.favorites?.versions ?? [])
  // 首页已安装版本列表：收藏置顶 → 当前版本 → 其余保持安装时间倒序；超过 6 个时旧版本自动折叠
  const verSorted = st.versions.map((x, i) => ({ x, i }))
    .sort((a, b) => {
      const fa = Number(verFav.has(a.x.id)), fb = Number(verFav.has(b.x.id))
      if (fa !== fb) return fb - fa
      const ca = Number(a.x.id === st.selectedVersion), cb = Number(b.x.id === st.selectedVersion)
      if (ca !== cb) return cb - ca
      return a.i - b.i
    })
    .map((o) => o.x)
  const VER_FOLD_LIMIT = 5
  const verCanFold = verSorted.length > VER_FOLD_LIMIT + 1
  const verExpanded = !!S.verExpanded
  const verFoldCount = verCanFold ? verSorted.length - VER_FOLD_LIMIT : 0
  const verShown = verCanFold && !verExpanded ? verSorted.slice(0, VER_FOLD_LIMIT) : verSorted
  const verRowHtml = (x) => {
    const isCur = x.id === st.selectedVersion
    const tag = isCur ? 'div' : 'button'
    const attrs = isCur ? 'role="group" aria-current="true"' : `type="button" data-select="${esc(x.id)}" title="点击切换到 ${esc(x.id)}"`
    const tags = h.tagsOf('versions', x.id)
    return `<${tag} class="row hm-ver-row${isCur ? ' active is-current' : ''}" ${attrs}>
      <div class="ico ${x.loader === 'vanilla' ? '' : 'green'}"><svg viewBox="0 0 24 24"><path d="M4 7l8-4 8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4"/></svg></div>
      <div class="grow hm-ver-main">
        <div class="name">${esc(x.id)}</div>
        <div class="meta">
          <span class="chip ${x.loader}">${loaderName[x.loader] ?? x.loader}</span>
          <span class="chip ${x.type === 'release' ? 'release' : ''}">${x.type === 'release' ? '正式版' : '自定义'}</span>
          ${verFav.has(x.id) ? '<span class="chip update">置顶</span>' : ''}
          ${tags.map((t) => `<span class="chip tag-chip">${esc(t)}</span>`).join('')}
          <span class="hm-ver-date">${fmtDate(x.releaseTime)}</span>
        </div>
      </div>
      <div class="acts">${isCur ? '<span class="chip current">当前</span>' : '<span class="btn sm ghost hm-ver-go">切换</span>'}</div>
    </${tag}>`
  }
  const presetTiles = presetShown.length
    ? presetShown.map((p) => {
      const face = skinFaceUrl(p.url)
      const style = face
        ? `background-image:url('${face}');background-size:cover;background-position:center`
        : `background-image:url('${p.url}');background-size:cover;background-position:center`
      return `<button type="button" class="hm-ps-tile hm-ps-apply${p.active ? ' is-active' : ''}" data-preset-id="${esc(p.id)}" title="点击切换为「${esc(p.name)}」" aria-label="切换为${esc(p.name)}">
      <span class="hm-ps-face skin-pic${face ? ' skin-face-ready' : ''}" data-skin-src="${esc(p.url)}" style="${style}"></span>
    </button>`
    }).join('')
    : `<button type="button" class="hm-ps-tile hm-ps-more" id="home-preset-add" title="添加本地 PNG 皮肤" aria-label="添加本地皮肤" style="grid-column:1 / -1"><b>+</b><span>添加本地皮肤</span></button>`

  return `
  <div class="page home-v2">
    <div class="hm-top">
      <h1>主页</h1>
      <div class="hm-top-right">
        <div class="hm-match">${prof ? `本机${esc(prof.tierLabel)} · 推荐 <b>${esc(prof.profileTitle)}</b>` : '正在读取硬件档位…'}</div>
        ${st.config.beginnerMode !== false ? '<button class="hm-top-btn" type="button" data-go="guide">新手教程</button>' : ''}
      </div>
    </div>

    ${st.config.beginnerMode !== false ? `<button class="hm-beginner-tip" id="beginner-tip-btn" type="button" title="点击查看新手模式说明">
      <span class="hm-bt-tag">新手模式</span>
      <span class="hm-bt-text">四步开玩：装版本 → 装模组 → 存档联机 → 启动游戏</span>
      <span class="hm-bt-more">查看说明 ›</span>
    </button>` : ''}

    <div class="hm-cards">
      <section class="glass card hm-card hm-installed">
        <div class="card-head hm-card-head">
          <div class="card-title">已安装版本 <span class="small">${st.versions.length}</span></div>
          <div class="hm-ver-actions">
            ${st.versions.length > 4 ? '<span class="hm-ver-scroll-tip" title="在列表内上下滑动查看更多版本">上下滑动</span>' : ''}
            <button class="btn sm ghost hm-link" data-go="download" data-go-tab="installed">管理</button>
          </div>
        </div>
        ${st.versions.length ? `<div class="hm-ver-deck">
          <div class="hm-ver-list" aria-label="已安装版本，点击切换${verShown.length > 4 ? '，上下滑动查看更多' : ''}">${verShown.map((x) => verRowHtml(x)).join('')}${verCanFold ? `<button type="button" class="hm-ver-more" id="hm-ver-more" aria-expanded="${verExpanded}">${verExpanded ? `收起旧版本（${verFoldCount} 个）` : `展开其余 ${verFoldCount} 个旧版本`}</button>` : ''}</div>
        </div>`
        : `<div class="empty hm-empty"><div class="big"><svg viewBox="0 0 24 24"><path d="M4 7l8-4 8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4"/></svg></div><b>还没有版本</b><span>去「下载」点「按推荐安装」（${esc(RECOMMENDED.label)}，本体和加载器一次装好），也可以自己挑任意正式版。</span><button class="btn sm primary" data-go="download" data-go-tab="remote">去下载</button></div>`}
      </section>

      <section class="glass card hm-card hm-scene">
        <div class="card-head hm-card-head">
          <div class="card-title">按场景一键准备</div>
        </div>
        <div class="scene-grid hm-scene-list" id="scene-entries">
          ${sceneList.map((s) => `<button type="button" class="scene-btn" data-scene="${s.id}" title="${esc('点击直接下载并准备：' + s.desc + (s.state.tip ? `（${s.state.tip}）` : ''))}" ${st.running || S.busy ? 'disabled' : ''}>
            <span class="scene-ico">${s.icon}</span>
            <span class="scene-txt"><b>${esc(s.title)}${prof?.profileId === s.id ? ' <span class="chip current">推荐</span>' : ''}</b><span>${esc(s.desc)}</span></span>
            <span class="scene-n${s.state.cls}">${esc(s.state.text)}</span>
          </button>`).join('')}
        </div>
      </section>

      <section class="glass card hm-card hm-online">
        <div class="card-head hm-card-head">
          <div class="card-title">最近联机 <span class="small">${(st.servers ?? []).length}</span></div>
          <button class="btn sm ghost hm-link" data-go="multiplayer"${(st.servers ?? []).length ? '' : ' data-go-then="add-server"'}>${(st.servers ?? []).length ? '全部' : '添加'}</button>
        </div>
        ${(st.servers ?? []).length ? `<div class="list hm-server-list">${st.servers.slice().sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).slice(0, 4).map((s) => `
          <div class="row">
            <div class="ico ${s.lastPlayed ? 'green' : 'gray'}"><svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></svg></div>
            <div class="grow">
              <div class="name">${esc(s.addr)}</div>
              <div class="meta">${s.lastPlayed ? '上次进入 ' + fmtDate(s.lastPlayed) : '还没进过'}</div>
            </div>
            <button class="btn sm" data-join="${s.id}" ${st.running || !v ? 'disabled' : ''}>进入</button>
          </div>`).join('')}</div>`
        : `<div class="hm-online-empty"><b>暂无记录</b><span>添加后自动进入</span></div>`}
      </section>
    </div>

    <div class="hm-stage">
      <div class="hm-side-cards">
      <section class="glass card hm-resource-card" id="home-resource" aria-label="资源监控">
        <div class="hm-res-head">
          <div class="card-title hm-res-title">资源监控</div>
          <span class="hm-res-live"><i></i>实时</span>
        </div>
        <div class="hm-res-rings">
          <div class="hm-res-ring-col">
            <div class="hm-res-ring">
              <svg viewBox="0 0 96 96" aria-hidden="true">
                <circle class="hm-res-ring-bg" cx="48" cy="48" r="38"></circle>
                <circle class="hm-res-ring-fg" id="res-mem-arc" cx="48" cy="48" r="38"></circle>
              </svg>
              <div class="hm-res-ring-txt"><b id="res-mem-pct">--</b><span>内存余量</span></div>
            </div>
            <div class="hm-res-ring-sub"><span class="hm-res-sub-cap">可用</span><span id="res-mem-sub">-- / --</span></div>
          </div>
          <div class="hm-res-ring-col">
            <div class="hm-res-ring">
              <svg viewBox="0 0 96 96" aria-hidden="true">
                <circle class="hm-res-ring-bg" cx="48" cy="48" r="38"></circle>
                <circle class="hm-res-ring-fg" id="res-disk-arc" cx="48" cy="48" r="38"></circle>
              </svg>
              <div class="hm-res-ring-txt"><b id="res-disk-pct">--</b><span>磁盘余量</span></div>
            </div>
            <div class="hm-res-ring-sub"><span class="hm-res-sub-cap"><span id="res-disk-drive">--</span> · 剩余</span><span id="res-disk-sub">-- / --</span></div>
          </div>
        </div>
        <div class="hm-res-specs">
          <div class="hm-res-spec"><span>CPU</span><b id="res-cpu">正在读取…</b></div>
          <div class="hm-res-spec"><span>显卡</span><b id="res-gpu">正在读取…</b></div>
          <div class="hm-res-spec"><span>内存</span><b id="res-mem">正在读取…</b></div>
          <div class="hm-res-spec"><span>游戏盘</span><b id="res-root">正在读取…</b></div>
        </div>
      </section>
      <section class="glass card hm-preset-card" id="home-presets" aria-label="预设皮肤">
        <div class="hm-res-head">
          <div class="card-title hm-res-title">预设皮肤</div>
          <span class="hm-ps-count">${presetList.length} 个</span>
        </div>
        <div class="hm-ps-grid">${presetTiles}</div>
        <div class="hm-ps-foot"><span>${presetList.length ? '点击头像立即切换' : '不内置预设，仅加载本地 PNG'}</span><button type="button" class="hm-ps-open" id="home-preset-more" title="打开皮肤管理">${presetList.length ? '更多皮肤 ›' : '添加 / 管理 ›'}</button></div>
      </section>
      <section class="glass card hm-account-card" id="home-accounts">
        <div class="card-head hm-card-head">
          <div class="card-title">账号管理和游戏启动 <span class="small">${st.accounts.length} 个</span></div>
          <div class="hm-acc-actions">
            <button class="btn sm primary hm-link" id="add-ms">+ 微软登录</button>
          </div>
        </div>
        <div class="home-acc-head"><b>当前账号</b><span class="hint">点下面这块叠放的账号打开切换抽屉，选好后自动收起</span></div>
        ${acc ? `<div class="acc-deck hm-acc-deck ${st.accounts.length > 1 ? 'is-stack' : ''}" id="home-acc-deck" role="button" tabindex="0" title="点击切换账号" aria-label="切换账号">
          ${st.accounts.length > 1 ? '<div class="acc-deck-layer l2"></div><div class="acc-deck-layer l1"></div>' : ''}
          <div class="account-row home-acc-row acc-deck-top active">
            ${avatarHtml(acc, 'face')}
            <div class="who">
              <b>${esc(acc.name)}</b>
              <span>微软账户 · ${esc(String(acc.uuid || '').slice(0, 8))}…</span>
            </div>
            <div class="acts">
              <span class="chip current">点击切换账号</span>
            </div>
          </div>
        </div>
        <div class="acc-deck-bar">
          <span class="hint">${st.accounts.length > 1 ? `已叠放 ${st.accounts.length} 个账户 · 点击切换` : '当前只有 1 个账户 · 点击可添加或管理'}</span>
        </div>` : '<div class="empty hm-empty"><span>还没有登录账户，请先点「+ 微软登录」。</span></div>'}
        <div class="hint sk-note">切换账户后下次启动生效；所有账户默认显示皮肤头部头像，微软正版账户可在账户弹窗里更换自定义头像。</div>

        <div class="launch-block hm-launch-block">
          <button class="launch-cta hm-launch-cta ${st.running ? 'running' : ''}" id="orb" ${(!v || S.busy) ? 'disabled' : ''} title="${st.running ? '停止游戏' : '启动游戏'}">
            ${st.running
              ? '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="1.8"/></svg>'
              : '<svg viewBox="0 0 24 24"><path d="M8 5l11 7-11 7z"/></svg>'}
            <span>${st.running ? '停止游戏' : (S.busy === 'launch' ? '启动中…' : '启动游戏')}</span>
            ${!st.running && v ? `<span class="launch-ver-tag">${esc(v.id)}</span>` : ''}
          </button>
          ${!v ? '<div class="launch-hint">还没有安装版本，先到「下载」安装一个</div>' : ''}
        </div>
      </section>
      </div>

      <div class="hm-figure">
        <div class="sk-stage hm-sk-stage" id="sk-stage">
          <div class="sk-halo"></div>
          ${skinFigure(st.skin.url, st.skin.cape?.url)}
          <div class="sk-shadow"></div>
        </div>
        <button class="btn sm hm-skin-btn" id="skin-change" ${acc ? '' : 'disabled'}>${acc?.type === 'microsoft' ? '更换外观' : '更换皮肤'}</button>
        <div class="hm-skin-who">
          <span>${acc ? '微软账户' : '未登录'} · ${skinSource}</span>
        </div>
      </div>
    </div>
    ${skinModalHtml()}
    ${presetModalHtml()}
  </div>`
}

  return { pageHome }
}