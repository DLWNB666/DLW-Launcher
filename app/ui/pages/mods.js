/* DLW Launcher · 页面模块：mods（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createModsPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, bindModalEsc, clearModalEsc, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, recGroupTip, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render, cancelRecInstall, bindAssetRowControls, assetSelOf } = h

  let updatesInflight = null
  let fileListSeq = 0
  const newTaskToken = () => `ui_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`

function isInstalledCurrent(rec) {
  if (!rec || typeof rec !== 'object' || rec.kind === 'modpack') return false
  return !rec.instance || rec.instance === S.st?.selectedVersion
}

function updatesForCurrent() {
  if (!S.updates || S.updates.vid !== S.st?.selectedVersion) return []
  return S.updates.list ?? []
}

function updatesBanner() {
  const list = updatesForCurrent()
  if (!S.updating && !list.length) return ''
  const loading = S.updatesLoading
  if (S.updating) {
    return `<div class="update-bar"><div class="ub-text"><b>正在更新已安装的资源…</b><span id="upd-msg">${esc(S.updMsg || '请稍候，更新完成前不要关闭启动器')}</span></div></div>`
  }
  const names = list.slice(0, 3).map((u) => esc(u.title)).join('、') + (list.length > 3 ? ` 等 ${list.length} 项` : '')
  return `<div class="update-bar">
    <div class="ub-text"><b>有 ${list.length} 项可更新</b><span>${names}</span></div>
    <button class="btn sm primary" id="upd-all" ${loading ? 'disabled' : ''}>${loading ? '检查中…' : '全部更新'}</button>
    <button class="btn sm ghost" id="upd-check" ${loading ? 'disabled' : ''}>重新检查</button>
  </div>`
}

async function loadModScan(force = false) {
  const vid = S.st?.selectedVersion
  if (!vid) return
  if (!force && S.modScan && S.modScan.vid === vid && S.modScan.at && Date.now() - S.modScan.at < 15000) return
  if (S.modScan?.loading) return
  S.modScan = { ...(S.modScan ?? {}), vid, loading: true, err: '' }
  try {
    const r = await K.modScan(vid)
    S.modScan = { vid, items: r.items ?? [], duplicates: r.duplicates ?? [], conflicts: r.conflicts ?? [], loading: false, err: '', at: Date.now() }
  } catch (e) {
    S.modScan = { vid, items: [], duplicates: [], conflicts: [], loading: false, err: String(e.message ?? e), at: Date.now() }
  }
  if (S.page === 'mods' && (S.modsTab ?? 'mod') === 'mod') render()
}

function conflictBanner() {
  const scan = S.modScan
  if (!scan || scan.vid !== S.st?.selectedVersion) return ''
  const list = scan.conflicts ?? []
  if (!list.length) return ''
  const breaks = list.filter((c) => c.type === 'breaks')
  const verLow = list.filter((c) => c.type === 'version')
  const missing = list.filter((c) => c.type === 'missing')
  const sum = [
    breaks.length ? `${breaks.length} 处互相不兼容` : '',
    verLow.length ? `${verLow.length} 处前置版本过低` : '',
    missing.length ? `${missing.length} 处缺少前置` : '',
  ].filter(Boolean).join(' · ')
  const acts = (file) => `<span class="dup-file-acts"><button class="btn xs ghost" data-asset="${esc(file)}" data-asset-kind="mod">禁用</button><button class="btn xs danger" data-asset-del="${esc(file)}" data-asset-kind="mod">删除</button></span>`
  const actsWithInstall = (file, key) => `<span class="dup-file-acts"><button class="btn xs primary" data-missing-key="${esc(key)}">去更新前置</button><button class="btn xs ghost" data-asset="${esc(file)}" data-asset-kind="mod">禁用</button><button class="btn xs danger" data-asset-del="${esc(file)}" data-asset-kind="mod">删除</button></span>`
  return `<div class="dup-bar conflict-bar">
    <div class="dup-head"><b>发现 ${list.length} 处依赖冲突</b><span>${esc(sum)}；互斥或缺少前置的模组同时启用时，加载器可能直接崩溃或跳过加载，建议禁用其中一个或补上缺少的前置。</span></div>
    ${breaks.map((c) => `<div class="dup-group">
      <span class="chip conflict">不兼容</span>
      <div class="dup-files"><div class="cf-pair"><span class="dup-file"><b>${esc(c.a.file)}</b><em>${esc(c.a.name)} ${esc(c.a.version)}</em>${acts(c.a.file)}</span><span class="cf-x">✕</span><span class="dup-file"><b>${esc(c.b.file)}</b><em>${esc(c.b.name)} ${esc(c.b.version)}</em>${acts(c.b.file)}</span></div></div>
    </div>`).join('')}
    ${verLow.map((c) => `<div class="dup-group">
      <span class="chip conflict">前置版本过低</span>
      <div class="dup-files"><span class="dup-file"><b>${esc(c.a.file)}</b><em>${esc(c.a.name)} 需要 <code>${esc(c.key)} ${esc(c.range)}</code>，当前装的是 ${esc(c.b?.version || '未知版本')}</em>${actsWithInstall(c.a.file, c.key)}</span></div>
    </div>`).join('')}
    ${missing.map((c) => `<div class="dup-group">
      <span class="chip conflict">缺少前置</span>
      <div class="dup-files"><span class="dup-file"><b>${esc(c.a.file)}</b><em>${esc(c.a.name)} 需要 <code>${esc(c.key)}</code>${c.key === 'fabric-api' ? '（Fabric API）' : ''}，当前 mods 里没有启用它的文件</em><span class="dup-file-acts"><button class="btn xs primary" data-missing-key="${esc(c.key)}">去安装</button></span></span></div>
    </div>`).join('')}
  </div>`
}

function duplicateBanner() {
  const scan = S.modScan
  if (!scan || scan.vid !== S.st?.selectedVersion) return ''
  const dups = scan.duplicates ?? []
  if (!dups.length) return ''
  return `<div class="dup-bar">
    <div class="dup-head"><b>发现 ${dups.length} 组重复 Mod</b><span>同一个 Mod 存在多个文件（含已禁用），加载器会报 Duplicate mods，建议只保留一个版本</span></div>
    ${dups.map((d) => `<div class="dup-group">
      <span class="chip warn">${d.type === 'id' ? `Mod ID：${esc(d.key)}` : '文件完全相同'}</span>
      <div class="dup-files">${(d.files ?? []).map((f) => `<span class="dup-file"><b>${esc(f.file)}</b><em>${esc(f.version || f.name)} · ${fmtSize(f.size)} · ${f.enabled ? '启用' : '已禁用'}</em><span class="dup-file-acts"><button class="btn xs ghost" data-asset="${esc(f.file)}" data-asset-kind="mod">${f.enabled ? '禁用' : '启用'}</button><button class="btn xs danger" data-asset-del="${esc(f.file)}" data-asset-kind="mod">删除</button></span></span>`).join('')}</div>
    </div>`).join('')}
  </div>`
}

function openSnapshotModal() {
  const root = $('#modal-root')
  const close = () => { clearModalEsc(); root.innerHTML = '' }
  const draw = () => {
    const snaps = S.st?.snapshots ?? []
    const dlg = S.snapDlg
    const confirmHtml = (s) => dlg && dlg.id === s.id
      ? `<div class="snap-confirm">
          <span>${dlg.type === 'restore' ? '回滚会先自动备份当前状态，再把 mods / config / options.txt 恢复成此快照，多出的文件会删除。' : '删除这个快照？'}</span>
          <button class="btn sm ${dlg.type === 'restore' ? 'primary' : 'danger'}" data-snap-do="${dlg.type}" data-snap-id="${esc(s.id)}">${dlg.type === 'restore' ? '确认回滚' : '确认删除'}</button>
          <button class="btn sm ghost" data-snap-cancel="1">取消</button>
        </div>`
      : `<button class="btn sm primary" data-snap-restore="${esc(s.id)}">回滚</button>
         <button class="btn sm ghost" data-snap-del="${esc(s.id)}">删除</button>`
    root.innerHTML = `
      <div class="modal-mask">
        <div class="modal modal-wide">
          <div class="modal-head"><h3>实例快照</h3><button class="icon-btn modal-x" id="snap-x" type="button" title="关闭" aria-label="关闭">×</button></div>
          <p>记录 mods/、config/、options.txt、resourcepacks.txt 的清单与哈希；回滚前会自动备份当前状态。快照按来源独立保留：手动/维修/回滚前自动各保留最近 ${Number(S.st?.config?.snapshotKeep) || 5} 个，启动前自动保留最近 ${Number(S.st?.config?.autoSnapshotKeep) || 5} 个，单资源更新保留最近 3 个。</p>
          <div class="snap-create">
            <input class="field" id="snap-note" placeholder="备注（可选，例如：装光影前）" maxlength="60">
            <button class="btn sm primary" id="snap-create">立即创建快照</button>
          </div>
          ${snaps.length ? `<div class="snap-list">${snaps.map((s) => `
            <div class="snap-item">
              <div class="grow">
                <b>${esc(fmtDateTime(s.createdAt))}${s.note ? ` · ${esc(s.note)}` : ''}</b>
                <span>${s.count} 个文件 · ${fmtSize(s.size)}</span>
              </div>
              <div class="snap-acts">${confirmHtml(s)}</div>
            </div>`).join('')}</div>`
            : `<div class="empty" style="padding:18px 0"><b>还没有快照</b><span>点上方「立即创建快照」，之后装坏或删错文件可以一键回滚。</span></div>`}
          <div class="acts"><button class="btn primary" id="modal-ok">关闭</button></div>
        </div>
      </div>`
    root.querySelector('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) close() })
    root.querySelector('#modal-ok').onclick = close
    const snapX = root.querySelector('#snap-x')
    if (snapX) snapX.onclick = close
    const createBtn = root.querySelector('#snap-create')
    if (createBtn) createBtn.onclick = async () => {
      const note = root.querySelector('#snap-note')?.value?.trim() || ''
      createBtn.disabled = true
      try {
        const r = await K.createSnapshot(S.st.selectedVersion, { note: note || '手动备份' })
        S.snapDlg = null
        await refreshState()
        if (S.page === 'mods' || S.page === 'saves') render()
        draw()
        toast(`快照已创建（${r.count} 个文件）`, 'ok')
      } catch (e) { toast('创建快照失败：' + String(e.message ?? e), 'err'); createBtn.disabled = false }
    }
    $$('[data-snap-restore]', root).forEach((b) => (b.onclick = () => { S.snapDlg = { type: 'restore', id: b.dataset.snapRestore }; draw() }))
    $$('[data-snap-del]', root).forEach((b) => (b.onclick = () => { S.snapDlg = { type: 'delete', id: b.dataset.snapDel }; draw() }))
    $$('[data-snap-cancel]', root).forEach((b) => (b.onclick = () => { S.snapDlg = null; draw() }))
    $$('[data-snap-do]', root).forEach((b) => (b.onclick = async () => {
      const id = b.dataset.snapId
      const type = b.dataset.snapDo
      b.disabled = true
      try {
        if (type === 'restore') {
          const r = await K.restoreSnapshot(S.st.selectedVersion, id)
          toast(`已回滚：恢复 ${r.restored} 个文件，删除 ${r.removed} 个多出文件${r.backupId ? `（回滚前快照 ${r.backupId}）` : ''}`, 'ok')
        } else {
          await K.deleteSnapshot(S.st.selectedVersion, id)
          toast('快照已删除', 'ok')
        }
        S.snapDlg = null
        await refreshState()
        if (S.page === 'mods' || S.page === 'saves') render()
        draw()
      } catch (e) { toast((type === 'restore' ? '回滚失败：' : '删除失败：') + String(e.message ?? e), 'err'); b.disabled = false }
    }))
  }
  bindModalEsc(close)
  draw()
}

function recBarHtml() {
  const v = currentVersion()
  if (!v) return ''
  const loader = String(v.loader || 'vanilla').toLowerCase()
  const mc = v.mcVersion || currentMcVersion()
  if (!isModLoader(loader)) {
    return `<section class="glass card rec-bar">
      <div class="rec-bar-info"><b>推荐模组需要模组加载器</b><span>当前 ${esc(mc)} 是原版；可以直接给这个版本补装 Fabric / Quilt / Forge / NeoForge，已装好的原版本体会被复用，不会重新下载。</span></div>
      <div class="rec-bar-acts"><button class="btn sm primary" id="rec-go-download">给当前版本装加载器</button></div>
    </section>`
  }
  const busy = !!S.recBusy
  const tipPerf = recGroupTip('performance', loader, mc)
  const tipExp = recGroupTip('experience', loader, mc)
  const tipShader = recGroupTip('shader', loader, mc)
  const tipShaderpack = recGroupTip('shaderpack', loader, mc)
  const tipAll = '依次安装当前加载器下可用的全部推荐组：性能优化（提升帧率与加载速度）+ 基础体验（配方查询、小地图、方块信息）+ 光影加载器（Iris / Oculus）+ 推荐光影包；已安装、重复或冲突的模组会自动跳过，同项目依赖只保留一个版本。'
  return `<section class="glass card rec-bar compact">
    <div class="rec-bar-info">
      <b>推荐模组与光影</b>
      <span>为 ${esc(mc)} / ${esc(loaderName[loader] ?? loader)} 一键补装优化、配方、小地图与推荐光影；已安装或冲突会自动跳过。</span>
      ${busy ? `<div class="rec-busy"><span class="dot ok"></span><span id="rec-busy-msg">${esc(S.recBusy.msg || (S.recBusy.label + '…'))}</span></div>` : ''}
    </div>
    <div class="rec-bar-acts">
      <button class="btn sm primary" data-rec-quick="all" title="${esc(tipAll)}" ${busy ? 'disabled' : ''}>一键安装全部推荐</button>
      <button class="btn sm ghost" id="rec-more" aria-expanded="${!!S.recOpen}" title="按需选择优化、基础体验或光影前置">${S.recOpen ? '收起自选' : '自选推荐'}</button>
      ${busy ? `<button class="btn sm ghost ihud-cancel" data-rec-cancel="1" id="rec-cancel-btn" ${S.recCancelSent ? 'disabled' : ''}>${S.recCancelSent ? '正在取消…' : '取消安装'}</button>` : ''}
    </div>
  </section>
  ${S.recOpen ? `<section class="glass card rec-more-panel">
    <div class="rec-bar-acts">
      <button class="btn sm" data-rec-quick="performance" title="${esc(tipPerf)}" ${busy ? 'disabled' : ''}>安装性能优化</button>
      <button class="btn sm" data-rec-quick="experience" title="${esc(tipExp)}" ${busy ? 'disabled' : ''}>安装基础体验</button>
      <button class="btn sm ghost" data-rec-quick="shader" title="${esc(tipShader)}" ${busy ? 'disabled' : ''}>安装光影前置（Iris / Oculus）</button>
      <button class="btn sm ghost" data-rec-quick="shaderpack" title="${esc(tipShaderpack)}" ${busy ? 'disabled' : ''}>安装推荐光影</button>
    </div>
    <div class="hint" style="margin-top:8px">性能优化：帧率与加载速度；基础体验：配方查询、小地图、方块信息；光影前置：Fabric / Quilt 用 Iris，Forge / NeoForge 用 Oculus；推荐光影：自动安装光影列表第一个并设为当前光影。</div>
  </section>` : ''}`
}

function pageMods() {
  const tab = S.modsTab ?? 'mod'
  const curV = currentVersion()
  const curLoader = String(curV?.loader || 'vanilla').toLowerCase()
  const loaderReady = !!curV && isModLoader(curLoader)
  const assets = S.st.assets ?? { mod: [], shader: [], pack: [] }
  const packs = S.st.modpacks ?? []
  const counts = { mod: assets.mod.length, shader: assets.shader.length, pack: assets.pack.length, modpack: packs.length }
  const tabs = [['mod', '模组'], ['shader', '光影'], ['pack', '材质包'], ['modpack', '整合包'], ['online', '在线资源']]
  const irisOn = (assets.mod ?? []).some((m) => /iris|oculus/i.test(m.name))
  const updList = updatesForCurrent()
  const instRecs = Object.entries(S.st.mrInstalled ?? {}).filter(([, r]) => isInstalledCurrent(r))
  const hints = {
    mod: loaderReady
      ? `当前实例是 ${curV.id}（${loaderName[curLoader] ?? curLoader}），mods 里的 jar 会由加载器加载；模组要匹配 MC ${esc(curV.mcVersion || currentMcVersion())} 和加载器。`
      : `模组要能加载，版本上得有 Fabric / Quilt / Forge / NeoForge；当前${curV ? `是原版 ${esc(curV.mcVersion || currentMcVersion())}` : '还没有安装版本'}，原版进游戏会忽略 mods 里的 jar。`,
    shader: irisOn ? '已检测到 Iris / Oculus，选中的光影片会在进游戏后自动生效。' : '光影需要 Iris（Fabric）或 Oculus（Forge），原版进游戏不认光影；这里只做文件管理和单选。',
    pack: '开关会直接改 options.txt 里的 resourcePacks，这是原版认的开关；已开着的游戏需要重启才吃到。',
    modpack: '支持 .zip（含 CurseForge 整合包）、.mrpack（Modrinth）。解压带进度，CF 清单在启用 CurseForge 在线源后会自动下载；「一键应用并建实例」会自动补齐缺少的 MC 版本和加载器，把 mods / config / 材质光影铺入并设为当前版本。',
    online: '直接从 Modrinth 搜索安装，装到本机后就是上面几类里的一个文件；模组要对应加载器才生效。',
  }

  const dupFiles = new Set()
  if (tab === 'mod' && S.modScan && S.modScan.vid === S.st?.selectedVersion) {
    for (const d of S.modScan.duplicates ?? []) for (const f of d.files ?? []) dupFiles.add(f.file)
  }
  const FILE_ROW_CHUNK = 60
  // 大列表分批渲染：首帧只插入前 60 行，其余按 rAF 分块追加并补绑事件，避免一次 innerHTML 卡住切页
  // 容器在首次 rAF 锁定并检查 isConnected，防止旧渲染的尾批追加到重渲染后的新容器造成重复行
  const appendRemainingRows = (listId, chunks) => {
    let ci = 0
    let box = null
    const step = () => {
      if (!box) box = document.querySelector(`[data-chunk-list="${listId}"]`)
      if (!box || !box.isConnected) return
      const tpl = document.createElement('template')
      tpl.innerHTML = chunks[ci++]
      const frag = tpl.content
      try { bindAssetRowControls?.(frag) } catch {}
      box.appendChild(frag)
      if (ci < chunks.length) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  const fileList = (items, kind) => {
    if (!items.length) {
      return `<div class="empty"><div class="big"><svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7l9-5zM12 22V12M3 7l9 5 9-5"/></svg></div>
      <b>${tab === 'mod' ? '还没有模组' : tab === 'shader' ? '还没有光影包' : '还没有材质包'}</b>
      <span>点右上角「导入 ${tab === 'mod' ? '.jar' : '.zip'}」，或把文件丢进文件夹。</span>
      <button class="btn sm ghost" data-asset-open="${kind}">打开文件夹</button></div>`
    }
    // 标签筛选：只影响当前列表显示，不改变文件与台账
    const allTags = h.allTagsOf(kind)
    const curTag = h.tagFilterOf(kind)
    const tagBar = allTags.length
      ? `<div class="tag-filter-bar"><span class="tag-filter-label">标签</span><button type="button" class="tag-filter-btn${curTag ? '' : ' on'}" data-tag-filter-kind="${kind}" data-tag-filter="">全部</button>${allTags.map((t) => `<button type="button" class="tag-filter-btn${curTag === t ? ' on' : ''}" data-tag-filter-kind="${kind}" data-tag-filter="${esc(t)}">${esc(t)}</button>`).join('')}</div>`
      : ''
    const visibleItems = curTag ? items.filter((m) => h.tagsOf(kind, m.name).includes(curTag)) : items
    if (!visibleItems.length) {
      return `${tagBar}<div class="empty"><div class="big"><svg viewBox="0 0 24 24"><path d="M3 12V4h8l9 9-8 8-9-9z"/></svg></div>
      <b>没有带「${esc(curTag)}」标签的项目</b>
      <span>点上面的「全部」或「清除筛选」可返回完整列表。</span>
      <button class="btn sm ghost" data-tag-filter-kind="${kind}" data-tag-filter="${esc(curTag)}">清除标签筛选</button></div>`
    }
    const favSet = new Set(S.st.favorites?.[kind] ?? [])
    const selSet = new Set(assetSelOf(kind))
    // 收藏的资源置顶显示，其余保持 kernel 返回的原顺序
    const sorted = visibleItems.map((m, i) => ({ m, i }))
      .sort((a, b) => (Number(favSet.has(b.m.name)) - Number(favSet.has(a.m.name))) || (a.i - b.i))
      .map((x) => x.m)
    const updOf = (m) => updList.find((u) => u.kind === kind && (u.file === m.name || u.file === m.file || u.file === m.name + '.disabled'))
    const selN = sorted.filter((m) => selSet.has(m.name)).length
    const selUpd = sorted.some((m) => selSet.has(m.name) && !!updOf(m))
    const batchBar = `<div class="batch-bar" data-batch-bar="${kind}">
      <label class="batch-all"><input type="checkbox" class="asset-check" data-batch-all="${kind}" ${sorted.length && selN === sorted.length ? 'checked' : ''}> 全选</label>
      <span class="batch-count" id="batch-count-${kind}">${selN ? `已选 <b>${selN}</b> / ${sorted.length} 项` : `已选 0 / ${sorted.length} 项`}</span>
      <button class="btn sm ghost" data-batch-action="enable" data-batch-kind="${kind}" ${selN ? '' : 'disabled'}>批量启用</button>
      <button class="btn sm ghost" data-batch-action="disable" data-batch-kind="${kind}" ${selN ? '' : 'disabled'}>批量禁用</button>
      <button class="btn sm primary" data-batch-action="update" data-batch-kind="${kind}" ${selUpd ? '' : 'disabled'}>更新选中</button>
      <button class="btn sm danger" data-batch-action="delete" data-batch-kind="${kind}" ${selN ? '' : 'disabled'}>批量删除</button>
    </div>`
    const rows = sorted.map((m) => {
      const rec = instRecs.find(([, r]) => (r.kind || 'mod') === kind && (r.file === m.name || r.file === m.file))
      const upd = updOf(m)
      const isDup = kind === 'mod' && dupFiles.has(m.file || m.name)
      const cfHere = kind === 'mod' ? (S.modScan?.conflicts ?? []).filter((c) => c.a?.file === m.name || c.b?.file === m.name || c.a?.file === m.file || c.b?.file === m.file) : []
      const cfBreaks = cfHere.filter((c) => c.type === 'breaks')
      const cfLow = cfHere.filter((c) => c.type === 'version')
      const cfMissing = cfHere.filter((c) => c.type === 'missing')
      const fav = favSet.has(m.name)
      const picked = selSet.has(m.name)
      const rowCls = `${isDup || cfHere.length ? ` dup-row${cfHere.length ? ' conflict-row' : ''}` : ''}${picked ? ' sel-row' : ''}${S.modsFocus && S.modsFocus === m.name ? ' focus-row' : ''}`
      return `
    <div class="row${rowCls}" data-row-file="${esc(m.name)}">
      <input type="checkbox" class="asset-check" data-sel-file="${esc(m.name)}" data-sel-kind="${kind}" ${picked ? 'checked' : ''} title="勾选用于批量操作">
      <div class="ico ${m.enabled ? 'green' : 'gray'}"><svg viewBox="0 0 24 24">${kind === 'shader'
        ? '<path d="M12 3v2M12 19v2M3 12h2M19 12h2M6 6l1.5 1.5M16.5 16.5L18 18M18 6l-1.5 1.5M7.5 16.5L6 18"/><circle cx="12" cy="12" r="4"/>'
        : kind === 'pack' ? '<path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M4 7l8 4 8-4M12 11v10"/>'
        : '<path d="M12 2l9 5v10l-9 5-9-5V7l9-5zM12 22V12M3 7l9 5 9-5"/>'}</svg></div>
      <div class="grow">
        <div class="name">${esc(m.name)}</div>
        <div class="meta">${rec ? '<span class="chip current">已安装</span>' : ''}${upd ? '<span class="chip update">有新版</span>' : ''}${isDup ? '<span class="chip conflict">同名重复</span>' : ''}${cfBreaks.length ? `<span class="chip conflict">不兼容 ${esc(cfBreaks.map((c) => (c.a.file === m.name ? c.b?.name || c.key : c.a?.name || c.key)).join(' / '))}</span>` : ''}${cfLow.length ? `<span class="chip conflict">前置版本过低 ${esc(cfLow.map((c) => `${c.key} ${c.range}`).join(' / '))}</span>` : ''}${cfMissing.length ? `<span class="chip conflict">缺少前置 ${esc(cfMissing.map((c) => c.key).join(' / '))}</span>` : ''}${h.tagsOf(kind, m.name).map((t) => `<span class="chip tag-chip">${esc(t)}</span>`).join('')}<span>${fmtSize(m.size)} · ${m.enabled ? '已启用' : '已禁用'}${kind === 'shader' && S.st.activeShader ? ` · 当前：${esc(S.st.activeShader)}` : ''}${upd ? ` · 可更新到 ${esc(upd.latestVersion || '最新版')}` : ''}</span></div>
      </div>
      ${upd ? `<button class="btn sm primary" data-upd-one="${esc(upd.projectId)}" ${S.updating ? 'disabled' : ''}>更新</button>` : ''}
      <button class="icon-btn tag-edit" data-tag-edit data-tag-edit-kind="${kind}" data-tag-edit-key="${esc(m.name)}" data-tag-edit-label="${esc(m.name)}" title="编辑标签" aria-label="编辑标签"><svg viewBox="0 0 24 24"><path d="M3 12V4h8l9 9-8 8-9-9z"/><circle cx="7.5" cy="8" r="1.2" fill="currentColor" stroke="none"/></svg></button>
      <button class="icon-btn fav${fav ? ' on' : ''}" data-fav-kind="${kind}" data-fav-key="${esc(m.name)}" title="${fav ? '取消收藏置顶' : '收藏并置顶'}" aria-pressed="${fav}"><svg viewBox="0 0 24 24"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9L12 3z"/></svg></button>
      <button class="switch" role="switch" aria-checked="${m.enabled}" data-asset="${esc(m.file)}" data-asset-kind="${kind}"></button>
      <button class="icon-btn danger" data-asset-del="${esc(m.file)}" data-asset-kind="${kind}" title="删除"><svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>
    </div>`
    })
    const first = rows.slice(0, FILE_ROW_CHUNK)
    const rest = rows.slice(FILE_ROW_CHUNK)
    if (rest.length) {
      const listId = `fl${++fileListSeq}`
      const chunks = []
      for (let i = 0; i < rest.length; i += FILE_ROW_CHUNK) chunks.push(rest.slice(i, i + FILE_ROW_CHUNK).join(''))
      // render() 同步替换 DOM 后下一帧再取容器；如果用户已切页/重渲染，取不到容器则自动停止
      appendRemainingRows(listId, chunks)
      return `${tagBar}${batchBar}<div class="list scroll" data-chunk-list="${listId}">${first.join('')}</div>`
    }
    return `${tagBar}${batchBar}<div class="list scroll">${first.join('')}</div>`
  }

  const packGrid = (items) => (items.length ? `<div class="pack-grid">${items.map((p) => `
    <div class="pack-card">
      <div class="pc-top"><b title="${esc(p.title)}">${esc(p.title)}</b><span class="chip">${p.loader ? esc(p.loader.split(' ')[0]) : '原版'}</span>${(p.appliedVersions ?? []).length ? `<span class="chip pack-chip" title="独立实例：${esc((p.appliedVersions ?? []).join('、'))}">独立实例</span>` : ''}</div>
      <div class="pc-meta">${p.mc ? `MC ${esc(p.mc)}` : '版本未标注'} · 模组 ${p.mods} · 材质 ${p.packs} · 光影 ${p.shaders}</div>
      <div class="pc-meta dim">${fmtSize(p.size)}${p.failed ? ` · ${p.failed} 个文件下载失败` : ''}${p.cf ? ` · CF 清单 ${p.cf} 个文件未下载` : ''}${p.mc ? ` · ${p.loader ? '自动补齐 ' + esc(p.loader) : '原版实例'}` : ''}</div>
      <div class="pc-acts">
        <button class="btn sm primary" data-pack-apply="${esc(p.name)}">${(p.appliedVersions ?? []).length ? '重新写入实例' : '一键应用并建实例'}</button>
        <button class="btn sm ghost" data-pack-open="${esc(p.name)}">打开</button>
        <button class="icon-btn danger" data-pack-del="${esc(p.name)}" title="删除整合包"><svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>
      </div>
    </div>`).join('')}</div>` : `<div class="empty"><div class="big"><svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5-9 5-9-5zM3 13l9 5 9-5"/></svg></div>
      <b>还没有整合包</b><span>支持 .zip 整合包，以及从 Modrinth 下的 .mrpack（会按清单自动下载模组）。</span>
      <button class="btn sm primary" id="pack-import2">导入整合包</button></div>`)

  return `
  <div class="page">
    <div class="page-head">
      <h1>模组与内容</h1><span class="sub">${counts.mod} 模组 · ${counts.shader} 光影 · ${counts.pack} 材质 · ${counts.modpack} 整合包</span>
      <div class="right">
        ${tab === 'online' ? '' : (() => {
          const updList = updatesForCurrent()
          const hasRecs = Object.values(S.st.mrInstalled ?? {}).some((r) => isInstalledCurrent(r))
          const txt = S.updating ? '更新中…'
            : S.updatesLoading ? '检查中…'
            : S.updatesErr ? '更新检查失败 · 重试'
            : updList.length ? `可更新 ${updList.length} 项`
            : hasRecs ? '已是最新 · 检查更新' : '检查更新'
          return `<button class="btn sm ghost upd-head-check${S.updatesErr ? ' err' : ''}" id="upd-head-check" title="${S.updatesErr ? esc(S.updatesErr) : '检查已安装资源更新'}">${txt}</button>`
        })()}
        ${tab === 'online'
          ? '<button class="btn sm ghost" id="mr-reload">重新搜索</button>'
          : tab === 'modpack'
            ? '<button class="btn sm primary" id="pack-import">导入整合包</button>'
            : `<button class="btn sm primary" id="asset-import" data-kind="${tab}">导入 ${tab === 'mod' ? '.jar' : '.zip'}</button>`}
        ${tab === 'online' ? '' : `<button class="btn sm ghost" id="asset-open-now" data-kind="${tab}">打开文件夹</button>`}
        <button class="btn sm ghost" id="open-snapshots" title="${currentVersion() ? '实例快照与回滚' : '还没有安装版本，装好版本后才能创建快照'}" ${currentVersion() ? '' : 'disabled'}>快照${S.st.snapshots?.length ? ` ${S.st.snapshots.length}` : ''}</button>
      </div>
    </div>
    ${recBarHtml()}
    <div class="tabs">${tabs.map(([k, label]) => `<button data-atab="${k}" aria-selected="${k === tab}">${label}${counts[k] ? ` ${counts[k]}` : ''}</button>`).join('')}</div>
    ${tab === 'online' ? '' : updatesBanner()}
    ${tab === 'mod' ? duplicateBanner() : ''}
    ${tab === 'mod' ? conflictBanner() : ''}
    <section class="glass card">
      <div class="card-head">
        <div class="card-title">${tabs.find((t) => t[0] === tab)[1]}</div>
        <span class="hint">${hints[tab]}</span>
      </div>
      ${tab === 'online' ? mrBody() : tab === 'modpack' ? packGrid(packs) : fileList(assets[tab] ?? [], tab)}
    </section>
  </div>`
}

function mrBody() {
  const mr = ensureMr()
  if (!mr) return '<div class="empty"><b>在线资源面板初始化失败</b><span>刷新页签或重启启动器后再试。</span></div>'
  if (!Array.isArray(mr.results)) mr.results = []
  if (!mr.installing || typeof mr.installing !== 'object') mr.installing = {}
  const types = [['mod', '模组'], ['shader', '光影'], ['pack', '材质包'], ['modpack', '整合包']]
  const loaders = [['fabric', 'Fabric'], ['forge', 'Forge'], ['neoforge', 'NeoForge'], ['quilt', 'Quilt']]
  const ver = currentMcVersion()
  const curLoader = curLoaderKey()
  const needLoader = mr.type === 'mod' || mr.type === 'modpack'
  const effLoader = needLoader ? mrEffectiveLoader(mr) : ''
  const loaderLabel = effLoader ? (loaderName[effLoader] ?? effLoader) : ''
  const typeLabel = types.find(([k]) => k === mr.type)?.[1] ?? mr.type
  const instAll = S.st.mrInstalled ?? {}
  const installed = Object.fromEntries(Object.entries(instAll).filter(([, r]) => isInstalledCurrent(r) && (r.kind || 'mod') === mr.type))
  const updList = updatesForCurrent()
  const filterText = [ver ? `版本 ${ver}` : '未装版本', needLoader ? (effLoader ? `加载器 ${loaderLabel}` : '未选加载器') : ''].filter(Boolean).join(' / ')
  const overridden = needLoader && mr.loaderOverride && mr.loaderOverride !== (isModLoader(curLoader) ? curLoader : '')
  const sorts = [['relevance', '相关度'], ['downloads', '下载量'], ['follows', '关注数'], ['newest', '最新']]
  const sortLabel = sorts.find(([k]) => k === mr.sort)?.[1] ?? '相关度'
  const shownN = mr.results.length
  const hasMore = shownN < mr.total
  const isCjkQ = /[\u4e00-\u9fff]/.test(String(mr.q || ''))
  const suggests = ['sodium', 'iris', 'create', 'jei', 'xaero minimap']
  const suggestChips = `<div class="mr-suggests"><span>试试：</span>${suggests.map((k) => `<button type="button" class="chip mr-suggest" data-mr-suggest="${esc(k)}">${esc(k)}</button>`).join('')}</div>`
  return `
  <div class="mr-toolbar">
    <div class="seg" id="mr-source" title="在线资源来源">
      <button data-mrsource="modrinth" aria-pressed="${mr.source !== 'curseforge'}">Modrinth</button>
      <button data-mrsource="curseforge" aria-pressed="${mr.source === 'curseforge'}">CurseForge</button>
    </div>
    <input class="mr-input" id="mr-q" placeholder="${mr.source === 'curseforge' ? '搜索 CurseForge（需先在设置里启用 API Key）' : '搜索 Modrinth：sodium / iris / complementary / bettermc'}" value="${esc(mr.q)}">
    <button class="btn sm primary" id="mr-go">搜索</button>
    <div class="seg" id="mr-type">${types.map(([k, l]) => `<button data-mrtype="${k}" aria-pressed="${mr.type === k}">${l}</button>`).join('')}</div>
  </div>
  <div class="mr-filter-row">
    <div class="mr-filter-chips">
      <span class="mr-filter-label">当前筛选</span>
      <span class="chip ${ver ? 'current' : 'warn'}">${ver ? `MC ${esc(ver)}` : '未安装版本'}</span>
      ${needLoader ? `<span class="chip ${effLoader ? (loaderName[effLoader] ?? effLoader) : 'warn'}">${effLoader ? `加载器 ${esc(loaderLabel)}` : '未选加载器'}</span>` : '<span class="chip">光影 / 材质仅看版本</span>'}
      <span class="chip ${mr.allVersions ? 'warn' : 'release'}">${mr.allVersions ? '显示全部版本' : '仅兼容版本'}</span>
      ${overridden ? `<span class="chip warn">手动筛选：当前实例是 ${esc(loaderName[curLoader] ?? curLoader)}</span><button class="btn sm ghost" id="mr-follow-cur">恢复跟随当前</button>` : ''}
    </div>
    <div class="mr-filter-acts">
      <div class="seg" id="mr-sort" title="搜索结果排序">${sorts.map(([k, l]) => `<button data-mrsort="${k}" aria-pressed="${mr.sort === k}">${l}</button>`).join('')}</div>
      ${needLoader ? `<div class="seg" id="mr-loader">${loaders.map(([k, l]) => `<button data-mrloader="${k}" aria-pressed="${effLoader === k}">${l}</button>`).join('')}</div>` : ''}
      <button class="btn sm ${mr.allVersions ? 'primary' : 'ghost'}" id="mr-allver" aria-pressed="${mr.allVersions}">${mr.allVersions ? '显示全部版本：开' : '显示全部版本：关'}</button>
      <button class="btn sm ghost" id="mr-goto-download">切换版本</button>
    </div>
  </div>
  <div class="mr-note">${mr.allVersions
    ? '显示全部版本：只按当前类型搜索，不兼容当前版本/加载器的结果会标出警告并禁止直接安装。'
    : `仅显示兼容 ${esc(filterText || '当前条件')} 的资源，默认安装最新稳定版（release 优先，其次 beta / alpha）。`}${mr.sort && mr.sort !== 'relevance' ? ` 当前按「${esc(sortLabel)}」排序。` : ''}</div>
  ${(mr.translated ?? []).length ? `<div class="mr-alias-note">中文别名已转换：${mr.translated.map((t) => `${esc(t.from)} → <b>${esc(t.to)}</b>`).join(' · ')}<span>（实际搜索词：${esc(mr.searchQuery || '')}）</span></div>` : ''}
  ${mr.loading ? '<div class="empty"><b>搜索中…</b></div>'
    : mr.err ? `<div class="empty"><b>搜索失败</b><span>${esc(mr.err)}</span><button class="btn sm ghost" id="mr-go2">重试</button></div>`
    : mr.emptyKind === 'no-version' ? `<div class="empty">
        <b>还没有安装游戏版本</b>
        <span>先去「下载」装一个版本（新手推荐 1.20.1 + Fabric，本体和加载器一次装好），装好后这里会按版本和加载器自动筛选。</span>
        <div class="acts"><button class="btn sm primary" data-mr-goto="download" data-mr-tab="remote">去下载页安装版本</button></div>
      </div>`
    : mr.emptyKind === 'no-loader' ? `<div class="empty">
        <b>当前 ${esc(ver || '版本')} 没有模组加载器</b>
        <span>模组 / 整合包需要 Fabric、Quilt、Forge 或 NeoForge；先装加载器，或在上方手动选一个加载器临时浏览（安装仍会被拦下）。</span>
        <div class="acts"><button class="btn sm primary" data-mr-goto="download" data-mr-tab="remote">去下载页装加载器</button></div>
      </div>`
    : !mr.searched ? `<div class="empty"><b>输入关键词搜一下</b><span>${mr.source === 'curseforge' ? 'CurseForge 需要在「设置 → CurseForge 在线源」填写已批准的 API Key 并确认条款后才会发起请求。' : 'Modrinth 上有几万个模组、光影包、材质包和整合包；默认只显示当前版本与加载器兼容的资源。'}</span>${suggestChips}</div>`
    : !mr.results.length ? `<div class="empty">
        <b>${mr.q.trim() ? `没有找到匹配「${esc(mr.q.trim())}」的${esc(typeLabel)}` : `没有兼容 ${esc(filterText || '当前条件')} 的${esc(typeLabel)}`}</b>
        <span>可以切换当前版本或加载器，或打开「显示全部版本」查看不兼容资源（会标出警告，不能误装）。</span>
        ${isCjkQ && !(mr.translated ?? []).length ? '<div class="mr-alias-tip">Modrinth 以英文标题为主，中文关键词可能搜不到：换成英文名或常用译名再试（本地别名示例：钠 → sodium、光影 → shaders、机械动力 → create、小地图 → minimap）。</div>' : ''}
        ${suggestChips}
        <div class="acts">
          <button class="btn sm primary" data-mr-goto="download" data-mr-tab="remote">切换版本 / 加载器</button>
          <button class="btn sm ghost" id="mr-allver2">显示全部版本</button>
        </div>
      </div>`
    : `<div class="mr-grid scroll">${mr.results.map((h) => {
        const done = installed[h.id]
        const upd = updList.find((u) => u.projectId === h.id)
        const busy = mr.installing[h.id]
        const issues = hitCompatIssues(h, mr, effLoader)
        const blocked = issues.length > 0
        return `<div class="mr-card ${blocked ? 'incompatible' : ''}">
          <div class="mr-ico">${h.icon ? `<img src="${esc(h.icon)}" alt="" loading="lazy">` : '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7l9-5z"/></svg>'}</div>
          <div class="mr-main">
            <div class="mr-title">${esc(h.title)}<span class="mr-author">${esc(h.author)}</span></div>
            <div class="mr-desc">${esc(h.description)}</div>
            <div class="mr-meta"><span>↓ ${fmtNum(h.downloads)}</span>${done ? '<span class="chip current">已安装</span>' : ''}${upd && !blocked ? `<span class="chip update">有新版 ${esc(upd.latestVersion || '')}</span>` : ''}${h.categories.slice(0, 3).map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
            ${blocked ? `<div class="mr-warn">⚠ ${esc(issues.join('；'))}，已禁止直接安装</div>` : ''}
          </div>
          <div class="mr-acts">
            <button class="btn sm ghost" data-mr-detail="${esc(h.id)}">详情</button>
            ${blocked
              ? `<button class="btn sm ghost" disabled title="${esc(issues.join('；'))}">不兼容</button>`
              : upd
                ? `<button class="btn sm primary" data-mr-update="${esc(h.id)}" ${busy || S.updating ? 'disabled' : ''}>${busy ? esc(String(busy)) : '更新'}</button>`
                : `<button class="btn sm ${done ? 'ghost' : 'primary'}" data-mr-install="${esc(h.id)}" data-mr-title="${esc(h.title)}" ${busy ? 'disabled' : ''}>${busy ? esc(String(busy)) : done ? '重新安装' : '安装'}</button>`}
          </div>
        </div>`
      }).join('')}</div>
      <div class="mr-foot">共 ${mr.total} 个结果 · 已显示 ${shownN} 条 · 排序：${esc(sortLabel)} · 当前筛选：${esc(filterText || '无')}${mr.allVersions ? ' · 已显示全部版本' : ''}</div>
      ${hasMore ? `<div class="mr-more-wrap">
        ${mr.moreErr ? `<span class="mr-more-err">加载更多失败：${esc(mr.moreErr)}</span>` : ''}
        <button class="btn sm" id="mr-more" ${mr.loadingMore ? 'disabled' : ''}>${mr.loadingMore ? '加载中…' : `加载更多（还有 ${Math.max(0, mr.total - shownN)} 条）`}</button>
      </div>` : (shownN ? '<div class="mr-more-wrap mr-more-end">已经到底了，没有更多结果</div>' : '')}`}`
}

function autoMrRefresh() {
  if (S.page !== 'mods' || (S.modsTab ?? 'mod') !== 'online') return
  if (!S.st) return
  const mr = ensureMr()
  if (mr.loading) return
  mrSearch()
}

async function mrSearch(opts = {}) {
  const mr = ensureMr()
  const more = !!opts.more
  if (more && (mr.loading || mr.loadingMore)) return
  if (!more) {
    // 「加载更多」沿用当前关键词；新搜索才从输入框读取
    const qEl = $('#mr-q')
    if (qEl) mr.q = qEl.value
  }
  const ver = currentMcVersion()
  const needLoader = mr.type === 'mod' || mr.type === 'modpack'
  const effLoader = needLoader ? mrEffectiveLoader(mr) : ''
  if (needLoader && !effLoader) {
    if (more) return
    mr.results = []
    mr.total = 0
    mr.loading = false
    mr.loadingMore = false
    mr.err = ''
    mr.applied = null
    mr.translated = []
    // 一个版本都没装，和「装了原版但没有加载器」是两件事，别让新手去换加载器
    mr.emptyKind = ver ? 'no-loader' : 'no-version'
    mr.searched = true
    render()
    return
  }
  if (more && !mr.results.length) return
  const offset = more ? mr.results.length : 0
  const seq = (mr.reqSeq = (mr.reqSeq ?? 0) + 1)
  if (more) { mr.loadingMore = true; mr.moreErr = '' }
  else { mr.loading = true; mr.loadingMore = false; mr.moreErr = '' }
  mr.err = ''
  if (!more) mr.emptyKind = ''
  mr.searched = true
  render()
  try {
    const isCf = mr.source === 'curseforge'
    const r = isCf ? await K.curseforgeSearch({
      query: mr.q,
      type: mr.type,
      loader: effLoader,
      gameVersion: mr.allVersions ? '' : ver,
      allVersions: !!mr.allVersions,
      sort: mr.sort || 'relevance',
      offset,
      limit: 20,
    }) : await K.mrSearch({
      query: mr.q,
      type: mr.type,
      loader: effLoader,
      gameVersion: ver,
      allVersions: !!mr.allVersions,
      sort: mr.sort || 'relevance',
      offset,
      limit: 20,
    })
    if (seq !== mr.reqSeq) return
    const hits = Array.isArray(r?.hits) ? r.hits : []
    if (more) {
      const seen = new Set(mr.results.map((h) => h.id))
      mr.results = [...mr.results, ...hits.filter((h) => !seen.has(h.id))]
    } else {
      mr.results = hits
    }
    mr.total = Number(r?.total) || 0
    mr.applied = r?.applied ?? null
    mr.translated = Array.isArray(r?.applied?.translated) ? r.applied.translated : []
    mr.searchQuery = r?.applied?.searchQuery || mr.q
  } catch (e) {
    if (seq !== mr.reqSeq) return
    if (more) {
      mr.moreErr = String(e?.message ?? e)
    } else {
      mr.err = String(e?.message ?? e)
      mr.results = []
      mr.total = 0
      mr.translated = []
    }
  } finally {
    if (seq === mr.reqSeq) { mr.loading = false; mr.loadingMore = false; render() }
  }
}

/** 安装结果明细：本体 / 一并装的前置 / 自动补全 / 没装上的 */
function showInstallDetail(r, title) {
  const ins = r.installed ?? []
  const main = ins[0]
  const deps = ins.slice(1)
  const filled = r.depsFilled ?? []
  const problems = r.problems ?? []
  let html = `<div class="rec-res-block ok"><b>本体</b><div class="rec-res-names">${esc(main?.file || r.file || '')}${main?.version ? ` · ${esc(main.version)}` : ''}</div></div>`
  if (deps.length) {
    html += `<div class="rec-res-block ok"><b>一并安装的前置 ${deps.length} 个</b><ul class="rec-res-list">${deps.map((d) => `<li><b>${esc(d.title || d.projectId || '前置')}</b>${d.version ? `：${esc(d.version)}` : ''}</li>`).join('')}</ul></div>`
  }
  if (filled.length) {
    html += `<div class="rec-res-block ok"><b>按 jar 元数据补全 ${filled.length} 个</b><ul class="rec-res-list">${filled.map((d) => `<li><b>${esc(d.title || d.file || '前置')}</b>${d.reason ? `：${esc(d.reason)}` : ''}</li>`).join('')}</ul></div>`
  }
  if (problems.length) {
    html += `<div class="rec-res-block fail"><b>${problems.length} 个前置没装上</b><ul class="rec-res-list">${problems.map((p) => `<li><b>${esc(p.projectId || '前置')}</b>：${esc(p.reason || '失败原因未知')}</li>`).join('')}</ul></div>`
  }
  modal({ title: `${title} · 安装明细`, desc: html, confirmText: '知道了', hideCancel: true })
}

let mrDetailSeq = 0

/** 把 Markdown 简介/更新日志转成可读纯文本；渲染时仍走 esc，绝不直接注入 HTML */
function mdLite(src) {
  let t = String(src || '').replace(/\r\n?/g, '\n')
  t = t.replace(/```[\s\S]*?```/g, (m) => m.replace(/```[^\n]*\n?/g, ''))
  t = t.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '$1')
  t = t.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
  t = t.replace(/<[^>]+>/g, '')
  t = t.replace(/^#{1,6}\s+/gm, '')
  t = t.replace(/(\*\*|__)(.*?)\1/g, '$2')
  t = t.replace(/[*_`~]/g, '')
  t = t.replace(/\n{3,}/g, '\n\n')
  return t.trim()
}

function safeImgUrl(u) {
  const s = String(u || '').trim()
  return /^https?:\/\//i.test(s) ? s : ''
}

/** 画廊图片加载失败时显示占位文案，避免破图图标 */
function bindGalleryFallback(root) {
  root.querySelectorAll('.mr-gallery-main img, .mr-gallery-thumb img').forEach((img) => {
    const host = img.closest('.mr-gallery-main, .mr-gallery-thumb')
    if (!host) return
    const bad = () => {
      if (img.classList.contains('is-broken')) return
      img.classList.add('is-broken')
      if (!host.querySelector('.mr-img-fallback')) {
        const span = document.createElement('span')
        span.className = 'mr-img-fallback'
        span.textContent = host.classList.contains('mr-gallery-main') ? '截图加载失败' : '失败'
        host.appendChild(span)
      }
    }
    img.addEventListener('error', bad, { once: true })
    if (img.complete && !img.naturalWidth) bad()
  })
}

function versionTypeLabel(t) {
  const k = String(t || '').toLowerCase()
  if (k === 'release') return '正式版'
  if (k === 'beta') return 'Beta'
  if (k === 'alpha') return 'Alpha'
  return k || '未知类型'
}

/** 应用内在线资源详情：简介/截图/版本列表/更新日志/安装指定版本 */
function openMrDetail(projectId) {
  const mr = ensureMr()
  const hit = (mr.results ?? []).find((x) => String(x.id) === String(projectId))
  if (!hit) { toast('没有找到这个资源的详情，请重新搜索', 'err'); return }
  const root = $('#modal-root')
  if (!root) return
  const seq = ++mrDetailSeq
  clearModalEsc()
  const needLoader = mr.type === 'mod' || mr.type === 'modpack'
  const effLoader = needLoader ? mrEffectiveLoader(mr) : ''
  const ctx = {
    id: String(hit.id),
    title: hit.title || hit.id,
    author: hit.author || '',
    icon: hit.icon || '',
    description: hit.description || '',
    downloads: hit.downloads || 0,
    categories: Array.isArray(hit.categories) ? hit.categories : [],
    source: mr.source === 'curseforge' ? 'curseforge' : 'modrinth',
    kind: mr.type || 'mod',
    needLoader,
    gameVersion: currentMcVersion(),
    loader: effLoader,
    instanceId: S.st?.selectedVersion || '',
    blockedIssues: hitCompatIssues(hit, mr, effLoader),
    cfConfigured: S.cfStatus?.configured === true,
  }
  const st = {
    loading: true, detail: null, detailErr: '',
    versions: [], total: 0, versionsErr: '', moreErr: '',
    versionsLoadingMore: false, selectedId: '', galleryIdx: 0,
  }
  const alive = () => seq === mrDetailSeq && !!root.querySelector('.mr-detail-modal')
  const close = () => {
    if (seq !== mrDetailSeq) return
    clearModalEsc()
    root.innerHTML = ''
  }

  function draw() {
    if (seq !== mrDetailSeq) return
    const detail = st.detail
    const iconUrl = safeImgUrl(ctx.icon) || safeImgUrl(detail?.icon)
    const author = ctx.author || detail?.author || ''
    const followers = detail?.followers
    const cats = (detail?.categories?.length ? detail.categories : ctx.categories) || []
    const blocked = ctx.blockedIssues.length > 0
    const gallery = (detail?.gallery ?? []).map((g) => ({ ...g, url: safeImgUrl(g.url) })).filter((g) => g.url)
    if (st.galleryIdx >= gallery.length) st.galleryIdx = 0
    const sel = st.versions.find((v) => v.id === st.selectedId) || null
    const versionFilter = [ctx.gameVersion ? `MC ${ctx.gameVersion}` : '未安装版本', needLoader ? (ctx.loader ? `加载器 ${loaderName[ctx.loader] ?? ctx.loader}` : '未选择加载器') : ''].filter(Boolean).join(' / ')
    const installedRec = S.st?.mrInstalled?.[ctx.id]
    const summary = ctx.description ? `<p class="mr-detail-summary">${esc(ctx.description)}</p>` : ''

    let bodyHtml = ''
    if (ctx.source === 'curseforge') {
      bodyHtml = `<div class="mr-detail-note">${ctx.cfConfigured
        ? 'CurseForge 在线详情和版本列表暂未接入；请关闭弹窗后在列表直接安装最新兼容版。Modrinth 资源可在这里选择具体版本。'
        : 'CurseForge 在线源尚未配置 API Key 或未确认条款，无法获取详情和版本列表；请到「设置 → CurseForge 在线源」配置后再试。'}</div>`
    } else {
      const bodyText = mdLite(detail?.body || '')
      if (st.detailErr) {
        bodyHtml += `<div class="mr-detail-note err">完整简介加载失败：${esc(st.detailErr)}<button class="btn xs ghost" id="mr-detail-retry" type="button">重试</button></div>`
      } else if (st.loading && !detail) {
        bodyHtml += '<div class="mr-detail-note">正在加载详情…</div>'
      } else if (bodyText) {
        bodyHtml += `<div class="mr-detail-section"><div class="mr-detail-subhead"><b>完整简介</b></div><div class="mr-detail-body">${esc(bodyText)}</div></div>`
      }

      if (gallery.length) {
        const cur = gallery[st.galleryIdx] || gallery[0]
        bodyHtml += `<div class="mr-detail-section"><div class="mr-detail-subhead"><b>截图画廊</b><span class="hint">${st.galleryIdx + 1} / ${gallery.length}</span></div>
          <div class="mr-gallery-main"><img src="${esc(cur.url)}" alt="${esc(cur.title || ctx.title)}" loading="lazy"></div>
          ${cur.title || cur.description ? `<div class="mr-gallery-cap">${esc(cur.title || '')}${cur.title && cur.description ? ' · ' : ''}${esc(cur.description || '')}</div>` : ''}
          <div class="mr-gallery-thumbs">${gallery.map((g, i) => `<button type="button" class="mr-gallery-thumb ${i === st.galleryIdx ? 'on' : ''}" data-mr-gal="${i}" title="${esc(g.title || `截图 ${i + 1}`)}"><img src="${esc(g.url)}" alt="" loading="lazy"></button>`).join('')}</div>
        </div>`
      } else if (detail && !st.loading) {
        bodyHtml += '<div class="mr-detail-note">作者未上传项目截图</div>'
      }

      let verHtml = ''
      if (st.versionsErr && !st.versions.length) {
        verHtml = `<div class="mr-detail-note err">${esc(st.versionsErr)}<button class="btn xs ghost" id="mr-detail-retry" type="button">重试</button></div>`
      } else if (st.loading && !st.versions.length) {
        verHtml = '<div class="mr-detail-note">正在加载兼容版本…</div>'
      } else if (!st.versions.length) {
        verHtml = '<div class="mr-detail-note">当前版本/加载器暂时没有可列出的兼容版本。</div>'
      } else {
        verHtml = `<div class="mr-ver-list">${st.versions.map((v) => {
          const active = sel && sel.id === v.id
          const installedSame = !!installedRec && isInstalledCurrent(installedRec) && String(installedRec.versionId || '') === String(v.id) && (installedRec.kind || 'mod') === ctx.kind
          const gv = Array.isArray(v.gameVersions) ? v.gameVersions : []
          const mcList = gv.slice(0, 4).join(', ') + (gv.length > 4 ? '…' : '')
          const ldList = Array.isArray(v.loaders) ? v.loaders.join(' / ') : ''
          return `<div class="mr-ver-row ${active ? 'on' : ''}" data-mr-ver-pick="${esc(v.id)}">
            <div class="mr-ver-main">
              <div class="mr-ver-title"><b>${esc(v.version || v.name || v.id)}</b><span class="chip ${v.versionType === 'release' ? 'release' : ''}">${esc(versionTypeLabel(v.versionType))}</span>${installedSame ? '<span class="chip current">已安装此版本</span>' : ''}</div>
              <div class="mr-ver-meta">${mcList ? `<span>MC ${esc(mcList)}</span>` : ''}${ldList ? `<span>${esc(ldList)}</span>` : ''}${v.file ? `<span>${esc(v.file)}</span>` : ''}${v.size ? `<span>${fmtSize(v.size)}</span>` : ''}${v.date ? `<span>${esc(fmtDate(v.date))}</span>` : ''}<span>↓ ${fmtNum(v.downloads || 0)}</span></div>
            </div>
            <button class="btn sm ${active ? 'primary' : 'ghost'}" type="button" data-mr-install="${esc(ctx.id)}" data-mr-title="${esc(ctx.title)}" data-mr-target-version="${esc(v.id)}" ${blocked || mr.installing[ctx.id] ? 'disabled' : ''} title="${blocked ? esc(ctx.blockedIssues.join('；')) : '安装这个指定版本'}">${installedSame ? '重新安装此版本' : '安装此版本'}</button>
          </div>`
        }).join('')}</div>`
        if (st.moreErr) verHtml += `<div class="mr-detail-note err">${esc(st.moreErr)}</div>`
        if (st.versions.length < st.total) {
          verHtml += `<div class="mr-more-wrap"><button class="btn sm" id="mr-detail-more" type="button" ${st.versionsLoadingMore ? 'disabled' : ''}>${st.versionsLoadingMore ? '加载中…' : `加载更多版本（还有 ${Math.max(0, st.total - st.versions.length)} 个）`}</button></div>`
        } else if (st.total > 30) {
          verHtml += '<div class="mr-more-wrap mr-more-end">已经到底了，没有更多版本</div>'
        }
        if (sel) {
          const log = mdLite(sel.changelog || '')
          verHtml += `<div class="mr-detail-section"><div class="mr-detail-subhead"><b>更新日志 · ${esc(sel.version || sel.name || sel.id)}</b><span class="hint">点上方版本可切换</span></div><div class="mr-changelog">${log ? esc(log) : '<span class="hint">这个版本没有填写更新日志</span>'}</div></div>`
        }
      }
      bodyHtml += `<div class="mr-detail-section"><div class="mr-detail-subhead"><b>兼容版本${st.total ? `（共 ${st.total} 个）` : ''}</b><span class="hint">${esc(versionFilter)}</span></div>${verHtml}</div>`
    }

    root.innerHTML = `<div class="modal-mask">
      <div class="modal modal-wide mr-detail-modal">
        <div class="modal-head"><h3>${esc(ctx.title)}</h3><button class="icon-btn modal-x" id="mr-detail-x" type="button" title="关闭" aria-label="关闭">×</button></div>
        <div class="mr-detail-top">
          <div class="mr-detail-ico">${iconUrl ? `<img src="${esc(iconUrl)}" alt="" loading="lazy">` : '<svg viewBox="0 0 24 24"><path d="M12 2l9 5v10l-9 5-9-5V7l9-5z"/></svg>'}</div>
          <div class="mr-detail-info">
            <div class="mr-detail-by">${esc(author || '未知作者')} · ${ctx.source === 'curseforge' ? 'CurseForge' : 'Modrinth'}</div>
            <div class="mr-detail-stats"><span>↓ ${fmtNum(ctx.downloads || 0)} 次下载</span>${followers != null ? `<span>${fmtNum(followers)} 人关注</span>` : ''}</div>
            <div class="mr-detail-cats">${cats.slice(0, 8).map((c) => `<span class="chip">${esc(c)}</span>`).join('')}</div>
            ${blocked ? `<div class="mr-warn">⚠ ${esc(ctx.blockedIssues.join('；'))}，不能在当前实例安装</div>` : ''}
          </div>
        </div>
        ${summary}
        ${bodyHtml}
        <div class="acts"><button class="btn primary" id="mr-detail-close2" type="button">关闭</button></div>
      </div>
    </div>`

    const x1 = root.querySelector('#mr-detail-x'); if (x1) x1.onclick = close
    const x2 = root.querySelector('#mr-detail-close2'); if (x2) x2.onclick = close
    const mask = root.querySelector('.modal-mask'); if (mask) mask.onclick = (e) => { if (e.target === mask) close() }
    bindModalEsc(close)
    bindGalleryFallback(root)
    root.querySelectorAll('[data-mr-gal]').forEach((el) => (el.onclick = () => { st.galleryIdx = Number(el.dataset.mrGal) || 0; draw() }))
    root.querySelectorAll('[data-mr-ver-pick]').forEach((el) => (el.onclick = (e) => {
      if (e.target.closest('[data-mr-install]')) return
      st.selectedId = el.dataset.mrVerPick
      draw()
    }))
    root.querySelectorAll('[data-mr-ver-pick] [data-mr-install]').forEach((btn) => (btn.onclick = async (e) => {
      e.stopPropagation()
      if (btn.disabled || mr.installing[ctx.id]) return
      btn.disabled = true
      btn.textContent = '处理中…'
      await mrInstall(btn)
      if (alive()) draw()
    }))
    const more = root.querySelector('#mr-detail-more'); if (more) more.onclick = () => loadMore()
    const retry = root.querySelector('#mr-detail-retry'); if (retry) retry.onclick = () => loadAll(true)
  }

  async function loadMore() {
    if (st.versionsLoadingMore || st.versions.length >= st.total) return
    st.versionsLoadingMore = true
    st.moreErr = ''
    draw()
    try {
      const r = await K.mrVersions(ctx.id, { gameVersion: ctx.gameVersion, loader: ctx.loader, kind: ctx.kind, offset: st.versions.length, limit: 30 })
      if (!alive()) return
      const seen = new Set(st.versions.map((v) => v.id))
      const add = Array.isArray(r?.versions) ? r.versions.filter((v) => !seen.has(v.id)) : []
      st.versions = [...st.versions, ...add]
      st.total = Number(r?.total) || st.total
    } catch (e) {
      if (alive()) st.moreErr = '加载更多版本失败：' + String(e?.message ?? e)
    } finally {
      st.versionsLoadingMore = false
      if (alive()) draw()
    }
  }

  async function loadAll(force = false) {
    if (st.loading && !force) return
    st.loading = true
    st.detailErr = ''
    st.versionsErr = ''
    st.moreErr = ''
    if (!force) { st.versions = []; st.total = 0; st.selectedId = '' }
    draw()
    if (ctx.source === 'curseforge') {
      st.loading = false
      if (alive()) draw()
      return
    }
    const lackLoader = needLoader && !ctx.loader
    const pJob = K.mrProject(ctx.id)
    const vJob = lackLoader ? Promise.resolve(null) : K.mrVersions(ctx.id, { gameVersion: ctx.gameVersion, loader: ctx.loader, kind: ctx.kind, offset: 0, limit: 30 })
    const [pRes, vRes] = await Promise.allSettled([pJob, vJob])
    if (!alive()) return
    st.loading = false
    if (pRes.status === 'fulfilled') st.detail = pRes.value
    else st.detailErr = String(pRes.reason?.message ?? pRes.reason ?? '加载失败')
    if (lackLoader) {
      st.versions = []
      st.total = 0
      st.versionsErr = '当前没有可用加载器，无法列出兼容版本'
    } else if (vRes.status === 'fulfilled') {
      const r = vRes.value || {}
      st.versions = Array.isArray(r.versions) ? r.versions : []
      st.total = Number(r.total) || st.versions.length
      if (!st.versions.some((v) => v.id === st.selectedId)) st.selectedId = st.versions[0]?.id || ''
    } else {
      st.versions = []
      st.total = 0
      st.versionsErr = String(vRes.reason?.message ?? vRes.reason ?? '加载失败')
    }
    if (alive()) draw()
  }

  draw()
  loadAll(true)
}

async function mrInstall(btn) {
  const mr = S.mr
  if (!mr) return
  const id = btn.dataset.mrInstall
  const title = btn.dataset.mrTitle || id
  const targetVersionId = btn.dataset.mrTargetVersion || ''
  // 点击时就锁定实例：排队/预检期间切版本，不能把旧条件选出的资源写进新当前实例。
  const instanceId = S.st?.selectedVersion || ''
  const ver = currentMcVersion()
  const needLoader = mr.type === 'mod' || mr.type === 'modpack'
  const effLoader = needLoader ? mrEffectiveLoader(mr) : ''
  if (needLoader && !effLoader) { toast('当前版本没有加载器，先安装 Fabric / Quilt / Forge / NeoForge', 'err'); return }

  // 安装前预检：这个模组会带哪些前置、有没有前置根本装不了（CurseForge 走自身依赖字段）
  if (mr.type === 'mod' && mr.source !== 'curseforge') {
    mr.installing[id] = '检查前置…'
    render()
    let pv = null
    try {
      pv = await K.mrPreview({ projectId: id, kind: 'mod', gameVersion: ver, loader: effLoader, targetVersionId })
    } catch (e) {
      pv = null
      toast('前置检查失败，将直接尝试安装：' + String(e?.message ?? e), 'err')
    } finally {
      mr.installing[id] = false
      render()
    }
    if (pv && pv.ok === false && !pv.required?.length) {
      toast(`装不了：${pv.reason || '没有兼容版本'}`, 'err')
      return
    }
    if (pv?.blocked?.length) {
      showIssueModal({
        title: `「${title}」暂时装不了`,
        desc: `有 ${pv.blocked.length} 个必需前置找不到兼容版本。只装本体进游戏会直接崩，所以先拦下：`,
        issues: pv.blocked.map((b) => ({
          level: 'warn',
          title: b.title || b.projectId || '前置',
          cause: b.reason || '没有兼容版本',
          advice: '换一个适配当前游戏版本的模组版本，或先手动安装这个前置再回来装。',
          fix: 'openLogs',
        })),
        confirmText: '知道了',
      })
      return
    }
    if (pv?.toInstall?.length) {
      const names = pv.toInstall.map((x) => x.title).slice(0, 8).join('、')
      const more = pv.toInstall.length > 8 ? ` 等 ${pv.toInstall.length} 个` : ''
      modal({
        title: `安装「${title}」`,
        desc: `这个模组需要 <b>${pv.toInstall.length}</b> 个前置，会一并安装：<b>${esc(names + more)}</b>${pv.installedCount ? `<br>另有 ${pv.installedCount} 个前置已经装好，不会重复下载。` : ''}`,
        confirmText: '一并安装',
        onConfirm: () => { void runInstall() },
      })
      return
    }
  }

  async function runInstall() {
  const taskToken = newTaskToken()
  mr.installing[id] = '0%'
  render()
  const label = (txt) => {
    const b = document.querySelector(`.mr-detail-modal [data-mr-install="${id}"]`) || document.querySelector(`[data-mr-install="${id}"]`)
    if (b) b.textContent = txt
  }
  const off = api.on('kernel:progress', (p) => {
    if (!p || p.taskToken !== taskToken) return
    if (p.percent != null) label(p.percent + '%')
    else if (p.stage === 'files' && p.total) label(`${p.done}/${p.total}`)
    else if (p.stage === 'extract') label('解压中…')
    else if (p.stage === 'dependency') label('前置…')
  })
  try {
    const isCf = mr.source === 'curseforge'
    const r = isCf ? await K.curseforgeInstall({
      projectId: id,
      kind: mr.type,
      gameVersion: ver,
      loader: needLoader ? effLoader : '',
      title,
      versionId: instanceId,
    }, taskToken) : await K.mrInstall({
      projectId: id,
      kind: mr.type,
      gameVersion: ver,
      loader: needLoader ? effLoader : '',
      title,
      versionId: instanceId,
      targetVersionId,
    }, taskToken)
    await refreshState()
    const skipN = (r.problems ?? []).length
    const fillN = (r.depsFilled ?? []).length
    const msg = r.kind === 'modpack'
      ? (r.directPlay !== false
        ? `整合包「${r.name}」已安装并创建独立实例${r.versionId ? `「${r.versionId}」` : ''}，现在可以直接开始游戏`
        : `整合包「${r.name}」已导入，但没能直接创建实例：${r.pendingReason || '请到下载页版本管理里重试应用'}`)
      : isCf
        ? `已装好 ${r.file || title}${(r.installed ?? []).length > 1 ? `，并补全 ${r.installed.length - 1} 个前置` : ''}${skipN ? `，但有 ${skipN} 个必需前置没装上` : ''}`
        : r.depsInstalled || fillN
          ? `已装好 ${title} 与 ${r.depsInstalled ?? 0} 个前置${fillN ? `，另补 ${fillN} 个` : ''}${skipN ? `，${skipN} 个前置没装上` : ''}`
          : `已装好 ${r.file}${skipN ? `，${skipN} 个前置没装上` : ''}`
    if (r.kind === 'modpack') {
      toast(msg, r.directPlay !== false ? 'ok' : 'err')
      if (r.directPlay !== false) {
        await refreshState()
        clearModalEsc()
        const mroot = $('#modal-root')
        if (mroot) mroot.innerHTML = ''
        nav('home')
      }
    } else {
      toast(msg, skipN ? 'err' : 'ok', {
        action: '查看明细', duration: skipN ? 10000 : 7000,
        onAction: () => showInstallDetail(r, title),
      })
    }
    if (r.kind !== 'modpack') {
      if (mr.type === 'mod') loadModScan(true)
      loadUpdates(true)
    }
  } catch (e) {
    toast('安装失败：' + String(e.message ?? e), 'err')
  } finally {
    off?.()
    mr.installing[id] = false
    render()
  }
  }

  runInstall()
}

async function loadUpdates(force = false) {
  if (!S.st?.selectedVersion) return
  if (S.updating) return
  const vid = S.st.selectedVersion
  if (!force && S.updates && S.updates.vid === vid && Date.now() - S.updates.at < 20000) return
  if (updatesInflight) return updatesInflight
  S.updatesLoading = true
  S.updatesErr = ''
  if (S.page === 'mods') render()
  updatesInflight = (async () => {
    try {
      const checked = await K.checkUpdates(vid)
      const list = Array.isArray(checked) ? checked : (checked?.updates ?? [])
      const errors = Array.isArray(checked?.errors) ? checked.errors : []
      S.updates = { list, errors, at: Date.now(), vid }
      S.updatesErr = errors.length ? errors.map((e) => `${e.title || e.projectId}：${e.error}`).join('；') : ''
    } catch (e) {
      S.updatesErr = String(e.message ?? e)
    } finally {
      S.updatesLoading = false
      updatesInflight = null
      if (S.page === 'mods') {
        render()
        if (S.st?.selectedVersion !== vid) loadUpdates(true)
      }
    }
  })()
  return updatesInflight
}

async function updateOne(projectId) {
  if (!projectId || S.updating) return
  const instanceId = S.st?.selectedVersion || ''
  const taskToken = newTaskToken()
  S.updating = true
  S.updMsg = '正在更新…'
  render()
  const off = api.on('kernel:progress', (p) => {
    if (p?.taskToken === taskToken && p?.stage === 'update') {
      S.updMsg = p.message || S.updMsg
      const el = $('#upd-msg')
      if (el) el.textContent = S.updMsg
      else {
        const b = document.querySelector(`[data-upd-one="${projectId}"], [data-mr-update="${projectId}"]`)
        if (b && p.percent != null) b.textContent = p.percent + '%'
      }
    }
  })
  try {
    const r = await K.updateProject(projectId, { instance: instanceId }, taskToken)
    toast(r.alreadyLatest ? '已经是最新版本' : `已更新 ${r.title || projectId} → ${r.version || '最新版'}`, 'ok')
  } catch (e) {
    toast('更新失败：' + String(e.message ?? e), 'err')
  } finally {
    off?.()
    S.updating = false
    S.updMsg = ''
    await refreshState()
    await loadUpdates(true)
    loadModScan(true)
    render()
  }
}

async function updateAll() {
  if (S.updating) return
  const instanceId = S.st?.selectedVersion || ''
  const taskToken = newTaskToken()
  S.updating = true
  S.updMsg = '准备更新…'
  render()
  const off = api.on('kernel:progress', (p) => {
    if (p?.taskToken === taskToken && (p?.stage === 'update' || p?.stage === 'snapshot')) {
      S.updMsg = p.message || S.updMsg
      const el = $('#upd-msg')
      if (el) el.textContent = S.updMsg
    }
  })
  try {
    const r = await K.updateAll(instanceId, undefined, taskToken)
    if (!r.total) toast('已是最新，没有可更新的项目', 'ok')
    else if (r.failed) toast(`更新完成：成功 ${r.updated} 项，失败 ${r.failed} 项${r.snapshot ? ` · 更新前快照 ${r.snapshot}` : ''}`, 'err')
    else toast(`已更新 ${r.updated} 项${r.snapshot ? `（更新前已自动创建快照 ${r.snapshot}）` : ''}`, 'ok')
    const fails = (r.results ?? []).filter((x) => !x.ok)
    if (fails.length) {
      showIssueModal({
        title: '部分项目更新失败',
        desc: `已成功 ${r.updated} 项，以下 ${fails.length} 项已跳过，旧文件保留不动：`,
        issues: fails.map((f) => ({ level: 'warn', title: f.title || f.projectId, cause: f.error || '未知错误', advice: '稍后重试，或到日志页查看详情 / 生成求助包。' })),
        confirmText: '知道了',
        hideCancel: true,
      })
    }
  } catch (e) {
    toast('全部更新失败：' + String(e.message ?? e), 'err')
  } finally {
    off?.()
    S.updating = false
    S.updMsg = ''
    await refreshState()
    await loadUpdates(true)
    loadModScan(true)
    render()
  }
}

  return { isInstalledCurrent, updatesForCurrent, updatesBanner, loadModScan, conflictBanner, duplicateBanner, openSnapshotModal, openMrDetail, recGroupTip, recBarHtml, pageMods, mrBody, autoMrRefresh, mrSearch, mrInstall, loadUpdates, updateOne, updateAll }
}
