/* DLW Launcher · 页面模块：download（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createDownloadPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, RECOMMENDED, installRecommended, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, viewedVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, recGroupTip, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

function pageDownload() {
  const st = S.st
  const versions = st.versions
  const curId = st.selectedVersion
  const v = viewedVersion()
  const viewId = v?.id || curId
  const verFav = new Set(st.favorites?.versions ?? [])
  // 收藏的版本置顶，其余保持原顺序
  const sortedVersions = versions.map((x, i) => ({ x, i }))
    .sort((a, b) => (Number(verFav.has(b.x.id)) - Number(verFav.has(a.x.id))) || (a.i - b.i))
    .map((o) => o.x)
  const installedList = versions.length ? (() => {
    // 版本标签筛选：按标签过滤显示，不改动任何版本文件
    const allVerTags = h.allTagsOf('versions')
    const curVerTag = h.tagFilterOf('versions')
    const verTagBar = allVerTags.length
      ? `<div class="tag-filter-bar"><span class="tag-filter-label">标签</span><button type="button" class="tag-filter-btn${curVerTag ? '' : ' on'}" data-tag-filter-kind="versions" data-tag-filter="">全部</button>${allVerTags.map((t) => `<button type="button" class="tag-filter-btn${curVerTag === t ? ' on' : ''}" data-tag-filter-kind="versions" data-tag-filter="${esc(t)}">${esc(t)}</button>`).join('')}</div>`
      : ''
    const shownVersions = curVerTag ? sortedVersions.filter((x) => h.tagsOf('versions', x.id).includes(curVerTag)) : sortedVersions
    if (!shownVersions.length) {
      return `${verTagBar}<div class="empty"><b>没有带「${esc(curVerTag)}」标签的版本</b><span>点上面的「全部」或「清除筛选」可返回完整列表。</span><button class="btn sm ghost" data-tag-filter-kind="versions" data-tag-filter="${esc(curVerTag)}">清除标签筛选</button></div>`
    }
    return `${verTagBar}${shownVersions.map((x) => `
    <div class="row ${x.id === viewId ? 'active' : ''}" data-view-version="${esc(x.id)}" title="点击查看 ${esc(x.id)} 的版本信息">
      <div class="ico"><svg viewBox="0 0 24 24"><path d="M4 7l8-4 8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4"/></svg></div>
      <div class="grow">
        <div class="name">${esc(x.packTitle || x.packName || x.id)}</div>
        ${(x.packTitle || x.packName) ? `<div class="ver-pack-line" title="来源整合包：${esc(x.packTitle || x.packName)} · 版本 ${esc(x.id)}"><span class="chip pack-chip">整合包</span><span class="hint">独立实例${x.packName && x.packTitle && x.packName !== x.packTitle ? ` · 目录 ${esc(x.packName)}` : ''}${x.id !== (x.packTitle || x.packName) ? ` · 版本 ${esc(x.id)}` : ''}</span></div>` : ''}
        <div class="meta">
          <span class="chip ${x.loader}">${loaderName[x.loader] ?? x.loader}</span>
          <span class="chip ${x.type === 'release' ? 'release' : ''}">${x.type === 'release' ? '正式版' : '自定义'}</span>
          ${h.tagsOf('versions', x.id).map((t) => `<span class="chip tag-chip">${esc(t)}</span>`).join('')}
          <span>安装于 ${fmtDate(x.installedAt)}</span>
        </div>
      </div>
      <div class="acts">
        ${x.id === curId ? '<span class="chip current">当前</span>' : `<button class="btn sm ghost" data-select="${esc(x.id)}">设为当前</button>`}
        <button class="icon-btn tag-edit" data-tag-edit data-tag-edit-kind="versions" data-tag-edit-key="${esc(x.id)}" data-tag-edit-label="${esc(x.id)}" title="编辑标签" aria-label="编辑标签"><svg viewBox="0 0 24 24"><path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="8" r="1.2" fill="currentColor" stroke="none"/></svg></button>
        <button class="icon-btn fav${verFav.has(x.id) ? ' on' : ''}" data-fav-kind="versions" data-fav-key="${esc(x.id)}" title="${verFav.has(x.id) ? '取消收藏置顶' : '收藏并置顶'}" aria-pressed="${verFav.has(x.id)}"><svg viewBox="0 0 24 24"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/></svg></button>
        <button class="btn sm danger" data-delete="${esc(x.id)}" ${st.running?.version === x.id ? 'disabled title="这个游戏正在运行，先关掉游戏再删除"' : ''}>删除</button>
      </div>
    </div>`).join('')}`
  })()
    : `<div class="empty"><div class="big"><svg viewBox="0 0 24 24"><path d="M12 3v11M7 9l5 5 5-5M4 20h16"/></svg></div><b>没有已安装版本</b><span>在「在线下载」里挑一个版本点安装。</span></div>`

  const packs = st.modpacks ?? []
  // 已应用整合包与对应版本实例合并展示，只在版本列表出现一次；这里仅列出还没有实例的待应用整合包
  const pendingPacks = packs.filter((p) => !(p.appliedVersions ?? []).length)
  const packRowsHtml = pendingPacks.map((p) => {
    return `<div class="row pack-row">
      <div class="ico"><svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5-9 5-9-5zM3 13l9 5 9-5"/></svg></div>
      <div class="grow">
        <div class="name">${esc(p.title || p.name)} <span class="chip pack-chip">整合包</span></div>
        <div class="meta">
          <span>${esc(p.name)}</span>
          ${p.mc ? `<span>MC ${esc(p.mc)}</span>` : '<span>版本未标注</span>'}
          ${p.loader ? `<span class="chip">${esc(p.loader)}</span>` : '<span class="chip">原版</span>'}
          <span>模组 ${p.mods} · ${fmtSize(p.size)}</span>
          <span>待应用（将创建独立实例）</span>
          ${p.failed ? `<span class="chip warn">${p.failed} 个文件下载失败</span>` : ''}
          ${p.cf ? `<span class="chip warn">CF 清单 ${p.cf} 个未下载</span>` : ''}
        </div>
      </div>
      <div class="acts">
        <button class="btn sm primary" data-pack-apply="${esc(p.name)}" ${S.busy ? 'disabled' : ''} title="自动补齐缺失的 MC 版本/加载器，创建独立实例并设为当前">应用并建实例</button>
        <button class="btn sm ghost" data-pack-open="${esc(p.name)}">打开</button>
      </div>
    </div>`
  }).join('')

  const pinnedBar = versions.length ? `
    <div class="ver-pinned" aria-label="已装与当前版本">
      <span class="vp-label">已装 / 当前</span>
      <div class="vp-list">${versions.map((x) => {
        const cur = x.id === st.selectedVersion
        return `<button type="button" class="vp-item ${cur ? 'on' : ''}" data-ver-find="${esc(x.id)}" title="${cur ? '当前版本' : '点击查找这个版本'}">
          <span class="vp-name">${esc(x.id)}</span>${cur ? '<span class="chip current">当前</span>' : ''}
        </button>`
      }).join('')}</div>
      <button type="button" class="btn sm ghost vp-manage" data-tab="installed">管理</button>
    </div>` : ''

  let remoteBody
  if (S.remoteLoading) {
    remoteBody = `<div class="empty"><span>正在拉取 Mojang 版本清单…</span></div>`
  } else if (S.remoteError) {
    remoteBody = `<div class="empty"><b>清单加载失败</b><span>${esc(S.remoteError)}</span><button class="btn sm" id="load-remote">重试</button></div>`
  } else if (!S.remote) {
    remoteBody = `<div class="empty">
        <div class="big"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg></div>
        <b>尚未加载</b><span>从 Mojang 官方清单拉取（piston-meta，BMCLAPI 兜底）</span>
        <button class="btn sm primary" id="load-remote">加载版本列表</button>
      </div>`
  } else {
    const kw = S.search.trim().toLowerCase()
    const typeFilter = S.filter === 'all' ? null : S.filter
    const list = S.remote.versions.filter((v) => (typeFilter ? (v.type || '') === typeFilter : true) && (!kw || v.id.toLowerCase().includes(kw)))
    const shownN = Number(S.remoteShown) || 80
    const totalN = list.length
    const visible = list.slice(0, shownN)
    const FILT = [['release', '正式版'], ['snapshot', '快照'], ['old_beta', '旧快照'], ['old_alpha', '旧测试'], ['all', '全部']]
    const loaders = st.loaders ?? [{ id: 'vanilla', label: '原版' }]
    remoteBody = `
      ${!versions.length ? `<div class="rec-first">
        <div class="grow"><b>新手推荐：${esc(RECOMMENDED.label)}</b><span>正式版 + Fabric，本体和加载器一次装好，还能顺手勾选性能优化模组；想玩别的版本在下面自己挑。</span></div>
        <button class="btn sm primary" id="rec-install">一键下载基础模组推荐版本</button>
      </div>` : ''}
      <div class="dl-search-row">
        <input class="field" id="ver-search" placeholder="搜索版本，例如 1.20" value="${esc(S.search)}" style="flex:1;min-width:140px">
        <div class="seg" id="ver-filter">
          ${FILT.map(([f, l]) => `<button data-f="${f}" aria-pressed="${S.filter === f}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="dl-loader-row">
        <span class="hint">一起安装的加载器</span>
        <div class="seg dl-loader-seg" id="loader-seg">
          ${loaders.map((l) => `<button data-loader="${esc(l.id)}" aria-pressed="${S.loader === l.id}" title="${l.id === 'vanilla' ? '只装游戏本体，不安装加载器' : '游戏本体和加载器一起装好'}">${l.id === 'vanilla' ? '原版（只装本体）' : esc(l.label)}</button>`).join('')}
        </div>
      </div>
      <div class="list scroll">
        ${visible.map((v) => {
          const has = versions.some((x) => x.id === v.id)
          const dup = S.loader !== 'vanilla' && versions.some((x) => matchesLoader(x, v.id, S.loader))
          const acts = S.busy
            ? '<button class="btn sm" disabled>安装</button>'
            : S.loader === 'vanilla'
              ? (has ? '<span class="chip current">已安装</span>' : `<button class="btn sm" data-install="${esc(v.id)}">安装</button>`)
              : `${dup ? '<span class="chip current">已有</span>' : ''}<button class="btn sm" data-pick-loader="${esc(v.id)}">安装</button>`
          return `<div class="row">
            <div class="ico ${has || dup ? 'green' : 'gray'}"><svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 20h16"/></svg></div>
            <div class="grow">
              <div class="name">${esc(v.id)}</div>
              <div class="meta"><span class="chip ${v.type === 'release' ? 'release' : ''}">${v.type === 'release' ? '正式版' : v.type}</span><span>${fmtDate(v.releaseTime)}</span></div>
            </div>
            <div class="acts">${acts}</div>
          </div>`
        }).join('') || '<div class="empty"><span>没有匹配的版本</span></div>'}
      </div>
      ${totalN ? `<div class="dl-more-row"><span class="hint">已显示 ${Math.min(shownN, totalN)} / 共 ${totalN}</span>${shownN < totalN ? '<button class="btn sm ghost" id="remote-more">加载更多</button>' : ''}</div>` : ''}`
  }

  const verHelpDetails = `
    <div class="ver-help-grid">
      <div class="ver-help-col">
        <div class="ver-help-h">游戏版本类型</div>
        <div class="ver-help-row"><b>正式版</b><span>官方稳定发布版，适合绝大多数玩家和新手。</span></div>
        <div class="ver-help-row"><b>快照 / 测试版</b><span>更新快、内容新，但可能不稳定、可用模组少，适合尝鲜。</span></div>
        <div class="ver-help-row"><b>旧版本</b><span>玩老整合包、老模组，或服务器要求指定版本时选。</span></div>
      </div>
      <div class="ver-help-col">
        <div class="ver-help-h">一起安装的加载器</div>
        <div class="ver-help-note">选好版本和加载器后点一次「安装」，游戏本体和加载器会一起装好，不用分两次。</div>
        <div class="ver-help-row"><b>原版</b><span>不装加载器，只装游戏本体；不能装模组和光影，材质包可以用。</span></div>
        <div class="ver-help-row"><b>Fabric</b><span>最轻量、更新快，优化模组首选；新手推荐。</span></div>
        <div class="ver-help-row"><b>Quilt</b><span>从 Fabric 分出来的加载器，兼容大部分 Fabric 模组。</span></div>
        <div class="ver-help-row"><b>Forge</b><span>老牌加载器，大型模组和整合包多，适合玩大型 Mod。</span></div>
        <div class="ver-help-row"><b>NeoForge</b><span>较新的 Forge 分支；26.4 可选择 NeoForge Beta（界面会标注测试版）；1.20.4 等旧版需要 Java 17。</span></div>
      </div>
    </div>
    <div class="ver-help-tip">不确定怎么选：<b>正式版 + Fabric</b>，点一次安装即可把本体和加载器一起装好。</div>`

  const verHelpOverlay = S.verHelpOpen ? `<div class="modal-mask ver-help-mask">
    <div class="modal ver-help-modal">
      <div class="pending-head">
        <div class="grow"><h3>版本怎么选</h3><p>不确定就选 <b>正式版 + Fabric</b>，本体和加载器一起装好。</p></div>
        <button class="icon-btn" id="ver-help-close" title="关闭">×</button>
      </div>
      ${verHelpDetails}
    </div>
  </div>` : ''

  const pendingOverlay = S.pendingLoader ? (() => {
    const pl = S.pendingLoader
    if (!pl.rec) pl.rec = defaultRecSel(pl.loader, pl.mc)
    const groups = recGroupsForLoader(pl.loader, pl.mc)
    const recLoadingHtml = `<div class="rec-box">
      <div class="rec-head"><b>推荐模组</b><span class="hint">正在检查 ${esc(pl.mc)} / ${esc(loaderName[pl.loader] ?? pl.loader)} 的兼容性…</span></div>
      <div class="rec-preview">正在筛选与当前版本兼容的模组，不兼容的项目不会出现在列表里；检查完成后可直接勾选并安装。</div>
    </div>`
    const recHtml = pl.recChecking ? recLoadingHtml : groups.length ? `
      <div class="rec-box">
        <div class="rec-head">
          <b>推荐模组</b>
          <span class="hint">默认勾选，可取消勾选单个模组；按 ${esc(pl.mc)} / ${esc(loaderName[pl.loader] ?? pl.loader)} 自动匹配 Modrinth 最新稳定版并补全前置${pl.recCheckFailed ? '；兼容性预检暂时失败，安装时会再次检查并自动跳过不兼容项' : ''}</span>
        </div>
        <div class="rec-groups">${groups.map((g) => {
          const on = pl.rec.groups[g.id] !== false
          const doneChoice = new Set()
          const items = []
          for (const it of g.items) {
            if (it.choiceGroup) {
              if (doneChoice.has(it.choiceGroup)) continue
              doneChoice.add(it.choiceGroup)
              const opts = g.items.filter((x) => x.choiceGroup === it.choiceGroup)
              const val = pl.rec.choices[it.choiceGroup] ?? ''
              const label = it.choiceGroup === 'recipe_viewer' ? '物品配方查询' : it.choiceGroup
              items.push(`<label class="rec-item rec-choice">${esc(label)}：
                <select class="field" data-rec-choice="${esc(it.choiceGroup)}" ${on ? '' : 'disabled'}>
                  ${opts.map((o) => `<option value="${esc(o.key)}" ${val === o.key ? 'selected' : ''}>${esc(o.title)}</option>`).join('')}
                  <option value="none" ${val === 'none' ? 'selected' : ''}>不安装</option>
                </select></label>`)
            } else {
              const checked = pl.rec.items[it.key] !== false
              items.push(`<label class="rec-item"><input type="checkbox" data-rec-item="${esc(it.key)}" ${checked ? 'checked' : ''} ${on ? '' : 'disabled'}> ${esc(it.title)}</label>`)
            }
          }
          return `<div class="rec-group ${on ? '' : 'off'}">
            <label class="rec-group-head" title="${esc(recGroupTip(g.id, pl.loader, pl.mc))}"> <input type="checkbox" data-rec-group="${esc(g.id)}" ${on ? 'checked' : ''}> <b>${esc(g.title)}</b><span class="hint">${esc(g.description || '')}</span></label>
            <div class="rec-items">${items.join('')}</div>
          </div>`
        }).join('')}</div>
        <div class="rec-preview">安装前提示：${(() => {
          const titles = recSelectedTitles(pl)
          return titles.length ? `将安装 ${titles.length} 项推荐模组（缺失前置会自动补全，实际安装数量可能更多）：${esc(titles.join('、'))}` : '未选择推荐模组（只安装加载器）'
        })()}</div>
      </div>` : `<div class="hint" style="margin-top:8px">这个加载器没有本地推荐配置，本次只安装加载器。</div>`
    const baseInstalled = versions.some((x) => x.id === pl.mc || (x.loader === 'vanilla' && (x.mcVersion || x.id) === pl.mc))
    return `<div class="modal-mask pending-mask">
      <div class="modal modal-wide pending-modal">
        <div class="pending-head">
          <div class="grow">
            <h3>${baseInstalled ? `给 ${esc(pl.mc)} 补装 ${esc(loaderName[pl.loader] ?? pl.loader)} 加载器` : `安装 ${esc(pl.mc)} · ${esc(loaderName[pl.loader] ?? pl.loader)}`}</h3>
            <p>${baseInstalled ? `检测到原版 ${esc(pl.mc)} 已经装好，这里只补装加载器，不会重新下载游戏本体；下面的推荐模组可以按需勾选。` : '选择加载器版本后确认，游戏本体和加载器会一起装好。'}</p>
          </div>
          <button class="icon-btn" id="loader-cancel" ${S.busy ? 'disabled' : ''} title="取消">×</button>
        </div>
        <div class="pending-row">
          <span class="hint">加载器版本</span>
          <select class="field" id="loader-ver-sel" ${S.busy ? 'disabled' : ''} style="flex:1;min-width:160px">
            ${pl.list.map((v) => `<option value="${esc(v.version)}" ${pl.ver === v.version ? 'selected' : ''}>${esc(v.version)}${v.stable ? '' : '（测试版）'}</option>`).join('')}
          </select>
          <button class="btn sm primary" id="loader-go" ${S.busy || pl.recChecking ? 'disabled' : ''}>${pl.recChecking ? '检查兼容性…' : '确认安装'}</button>
        </div>
        ${recHtml}
      </div>
    </div>`
  })() : ''

  const confirmOverlay = S.confirmInstall ? `
    <div class="modal-mask pending-mask">
      <div class="modal pending-modal">
        <div class="pending-head">
          <div class="grow">
            <h3>安装 ${esc(S.confirmInstall)} · 原版</h3>
            <p>只装游戏本体，不装加载器；装好后想玩模组还需要再补 Fabric / Forge。</p>
          </div>
          <button class="icon-btn" id="ci-cancel-x" title="取消">×</button>
        </div>
        <div class="ci-list">
          <p><b>会下载什么</b>：客户端、依赖库、资源文件。装的过程中进度卡上会显示已下载量、总量和速度。</p>
          <p><b>中途能停</b>：开始后随时点进度卡上的「取消安装」，这次新建的版本文件会自动清掉，不留半成品。</p>
          <p><b>想玩模组</b>：回上一页把加载器切成 Fabric（新手推荐），再点安装，本体和加载器一次装好。</p>
        </div>
        <div class="pending-row" style="justify-content:flex-end">
          <button class="btn ghost" id="ci-cancel">取消</button>
          <button class="btn primary" id="ci-go">开始安装</button>
        </div>
      </div>
    </div>` : ''

  return `
  <div class="page">
    <div class="page-head">
      <h1>下载</h1><span class="sub">选择版本和加载器，一次装好</span>
      ${S.tab === 'remote' ? `<div class="right"><button class="btn sm ghost ver-help-btn" id="ver-help-toggle" aria-expanded="${S.verHelpOpen}" title="查看版本类型和加载器说明">版本怎么选？</button></div>` : ''}
    </div>

    <div class="tabs">
      <button data-tab="remote" aria-selected="${S.tab === 'remote'}">在线下载${S.remote && !S.remoteLoading ? `（${S.remote.versions.length}）` : ''}</button>
      <button data-tab="installed" aria-selected="${S.tab === 'installed'}">版本管理（${versions.length}）</button>
    </div>

    ${S.installError ? `<div class="install-error-banner" role="alert">
      <div class="grow"><b>安装失败</b><span>${esc(S.installError)}</span></div>
      ${S.lastInstall ? '<button class="btn sm" id="retry-install">重试</button>' : ''}
      <button class="btn sm ghost" data-go="files">去日志</button>
      <button class="btn sm ghost" id="dismiss-install-error">关闭</button>
    </div>` : ''}

    <section class="glass card">
      ${S.tab === 'installed' ? `
        <div class="card-head"><div class="card-title">已安装版本</div><span class="hint">删除前会列出实例内容；公共资源库共用</span></div>
        <div class="list">${installedList}</div>
        ${pendingPacks.length ? `
        <div class="card-head ver-pack-head"><div class="card-title">待应用整合包 <span class="small">${pendingPacks.length}</span></div><span class="hint">还没有独立实例的整合包；点应用会自动补齐版本/加载器并建实例。已应用整合包只在上面版本列表显示一次</span></div>
        <div class="list">${packRowsHtml}</div>` : ''}
      ` : `${pinnedBar}${remoteBody}`}
    </section>

    ${S.tab === 'installed' && v ? `
      <section class="glass card">
        <div class="card-head"><div class="card-title">版本信息</div><span style="display:inline-flex;align-items:center;gap:6px"><span class="hint">${esc(v.id)}${v.id === curId ? ' · 当前启动版本' : ' · 正在查看'}</span>${v.id === curId ? '' : `<button class="btn sm primary" id="set-current-viewed" data-version="${esc(v.id)}" title="把这个版本设为启动默认版本">设为当前</button>`}<button class="btn sm ghost" id="dup-instance" data-version="${esc(v.id)}" title="连同实例目录与模组台账复制一份，可改存档单独玩">复制</button><button class="btn sm ghost" id="rename-instance" data-version="${esc(v.id)}" title="改版本名，同步目录、台账和配置引用">重命名</button><button class="btn sm ghost" id="export-instance" data-export-version="${esc(v.id)}" title="把 mods / config / 材质光影 / options.txt 打成整合包 zip，可再被 DLW 导入">导出整合包</button></span></div>
        <div class="kv">
          ${(v.packTitle || v.packName) ? `<div class="kv-row"><div class="grow"><b>来源整合包</b><span>${esc(v.packTitle || v.packName)}${v.packName && v.packTitle && v.packName !== v.packTitle ? `（${esc(v.packName)}）` : ''}${v.packMc ? ` · MC ${esc(v.packMc)}` : ''}${v.packLoader ? ` · ${esc(v.packLoader)}` : ''}</span></div><span class="chip pack-chip">整合包</span></div>` : ''}
          <div class="kv-row"><div class="grow"><b>加载器</b><span>${loaderName[v.loader] ?? v.loader} · ${v.type === 'release' ? '正式版' : v.type}</span></div><span class="chip ${v.type === 'release' ? 'release' : ''}">${v.type === 'release' ? '正式版' : '自定义'}</span></div>
          ${(() => { const j = resolveJavaForUi(v); return `<div class="kv-row"><div class="grow"><b>Java 需求</b><span>这个版本要 Java ${j.need}；当前 ${esc(j.label)}</span></div><span class="chip ${j.ok ? 'release' : ''}">${j.ok ? '就绪' : '缺失'}</span></div>` })()}
          <div class="kv-row">
            <div class="grow"><b>Java 绑定</b><span>${(st.java.bindings ?? {})[v.id] ? '已绑定：' + esc(st.java.bindings[v.id]) : '未绑定 · 启动时按版本自动匹配'}</span></div>
            <select class="field" data-java-bind="${esc(v.id)}" style="max-width:280px">
              <option value="">自动匹配</option>
              ${st.java.list.map((j) => `<option value="${esc(j.path)}" ${(st.java.bindings ?? {})[v.id] === j.path ? 'selected' : ''}>${esc(j.label)} · ${esc(j.source)}</option>`).join('')}
            </select>
          </div>
          <div class="kv-row"><div class="grow"><b>版本目录</b><span class="mono">${esc(st.root)}\\versions\\${esc(v.id)}</span></div><button class="btn sm ghost" id="open-versions2">打开</button></div>
          <div class="kv-row"><div class="grow"><b>资源目录</b><span class="mono">${esc(st.root)}\\assets</span></div><button class="btn sm ghost" id="open-root2">打开</button></div>
        </div>
      </section>` : ''}
    ${pendingOverlay}
    ${confirmOverlay}
    ${verHelpOverlay}
  </div>`
}

  return { pageDownload }
}
