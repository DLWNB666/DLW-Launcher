/* DLW Launcher · 页面模块：files（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createFilesPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

function pageFiles() {
  const st = S.st
  const drives = Array.isArray(st?.drives) ? st.drives : []
  if (!(S.localDriveSel instanceof Set)) S.localDriveSel = new Set()
  const job = S.localDriveJob && typeof S.localDriveJob === 'object' ? S.localDriveJob : {}
  const phase = String(job.phase || '')
  const busy = phase === 'scanning' || phase === 'importing'
  const scanning = phase === 'scanning'
  const importing = phase === 'importing'
  const prog = job.progress && typeof job.progress === 'object' ? job.progress : {}
  const scan = job.scan && typeof job.scan === 'object' ? job.scan : null
  const selectedWorldIds = job.selectedWorlds instanceof Set ? job.selectedWorlds : new Set()
  const selectedDriveCount = drives.filter((d) => S.localDriveSel.has(d.letter)).length
  const curVer = st.selectedVersion || ''

  const driveListHtml = drives.length
    ? drives.map((d) => {
        const checked = S.localDriveSel.has(d.letter)
        const cap = d.total > 0 ? `可用 ${fmtSize(d.free)} / 共 ${fmtSize(d.total)}` : '容量未知'
        return `<label class="drive-pick-item${checked ? ' on' : ''}"><input type="checkbox" data-drive-check="${esc(d.letter)}" ${checked ? 'checked' : ''} ${busy ? 'disabled' : ''}><span class="drive-pick-main"><b>${esc(d.letter)} 盘</b><span class="hint">${esc(cap)}</span></span></label>`
      }).join('')
    : '<div class="hint" style="margin-top:7px">没有检测到可扫描的磁盘</div>'

  const progressTitle = scanning
    ? `正在扫描 ${prog.driveLabel || '所选磁盘'}${prog.driveCount ? `（${prog.driveIndex || 1}/${prog.driveCount}）` : ''}`
    : importing
      ? `正在导入（${Number(prog.completed || 0)}/${Number(prog.total || 0)}）`
      : ''
  const progressDetail = scanning
    ? `已扫描目录 ${Number(prog.visitedDirs || 0).toLocaleString()} 个 · 找到世界 ${Number(prog.foundWorlds || 0)} 个、模组 ${Number(prog.foundMods || 0)} 个、光影 ${Number(prog.foundShaders || 0)} 个、材质包 ${Number(prog.foundPacks || 0)} 个`
    : String(prog.message || '准备导入…')
  const pctNum = Number(prog.percent)
  const pctKnown = importing && Number.isFinite(pctNum)
  const pct = pctKnown ? Math.max(0, Math.min(100, Math.round(pctNum))) : 0
  const indeterminate = scanning || !pctKnown
  const progressHtml = busy ? `
      <div class="setting">
        <div class="info">
          <div class="local-progress-box" id="local-scan-progress" data-phase="${esc(phase)}">
            <div class="local-progress-head"><b id="local-progress-title">${esc(progressTitle)}</b><span id="local-progress-pct">${indeterminate ? '扫描中' : `${pct}%`}</span></div>
            <div class="progress-track"><div class="progress-fill${indeterminate ? ' indeterminate' : ''}" id="local-progress-fill" style="width:${indeterminate ? 38 : pct}%"></div></div>
            <div class="local-progress-foot">
              <span class="local-progress-path" id="local-progress-detail">${esc(progressDetail)}</span>
              <button class="btn sm ghost" type="button" id="local-scan-cancel" ${job.cancelling ? 'disabled' : ''}>${job.cancelling ? '正在取消…' : importing ? '取消导入' : '取消扫描'}</button>
            </div>
          </div>
        </div>
      </div>` : ''

  const scanWorlds = scan && Array.isArray(scan.worlds) ? scan.worlds : []
  const modsFound = Number(scan?.mods?.found || 0)
  const shadersFound = Number(scan?.shaders?.found || 0)
  const packsFound = Number(scan?.packs?.found || 0)
  const assetsFound = modsFound + shadersFound + packsFound
  const targetVersionId = String(scan?.mods?.targetVersionId || curVer || '')
  const selectedWorldCount = scanWorlds.filter((w) => selectedWorldIds.has(w.id)).length
  const seenHashes = new Set()
  const worldRows = scanWorlds.map((w) => {
    const dup = Boolean(w.hash && seenHashes.has(w.hash))
    if (w.hash) seenHashes.add(w.hash)
    const checked = selectedWorldIds.has(w.id)
    const title = w.levelName || w.folder || '未命名世界'
    const metaParts = [`MC ${w.mcVersion || '未知版本'}`]
    if (w.source) metaParts.push(`来自 ${w.source}`)
    if (w.path) metaParts.push(w.path)
    return `<label class="world-pick-item${checked ? ' on' : ''}" title="${esc(w.path || '')}">
      <input type="checkbox" data-world-check="${esc(w.id)}" ${checked ? 'checked' : ''}>
      <span class="world-pick-main"><b>${esc(title)}${dup ? ' <em class="world-dup-tag">重复副本</em>' : ''}</b><span class="hint">${esc(metaParts.join(' · '))}</span></span>
    </label>`
  }).join('')
  const scanLabels = Array.isArray(scan?.driveLabels) ? scan.driveLabels : []
  const scanVisited = Number(scan?.scan?.visitedDirs || 0)
  const scanSummary = scan ? `${scanLabels.length ? scanLabels.join('、') : '所选磁盘'}${scanVisited ? ` · 已扫描目录 ${scanVisited.toLocaleString()} 个` : ''}${Number(scan?.durationMs || 0) ? ` · 耗时 ${(Number(scan.durationMs) / 1000).toFixed(1)} 秒` : ''}${scan?.scan?.truncated ? ' · 已达到扫描目录上限，部分目录可能未扫到' : ''}` : ''
  const importBtnDisabled = (!selectedWorldCount && !assetsFound) || busy
  const importBtnText = `导入选中内容（已选 ${selectedWorldCount} 个世界）`

  const resultsHtml = scan && !busy ? `
    <section class="glass card" id="local-scan-results">
      <div class="card-head"><div class="card-title">选择世界并导入模组 / 光影 / 材质包</div><span class="hint">只复制到 DLW，不改动原文件；同名重复副本默认只勾 1 个，想留 2 份可再勾一个</span></div>
      <div class="setting">
        <div class="info">
          <b>扫描完成：发现 ${scanWorlds.length} 个世界存档、${modsFound} 个模组、${shadersFound} 个光影、${packsFound} 个材质包</b>
          <span>${esc(scanSummary)}</span>
          <div class="world-pick-list">${worldRows || '<div class="hint">没有找到世界存档</div>'}</div>
        </div>
      </div>
      <div class="setting">
        <div class="info">
          <b>模组导入</b>
          <span>扫描到的 ${modsFound} 个模组会同时复制到当前实例${targetVersionId ? `「${esc(targetVersionId)}」` : ''}；原版实例、重复、加载器或 MC 版本不匹配的会自动跳过。取消导入会清理本次已复制的文件。</span>
        </div>
        <div class="ctrl"><button class="btn sm primary" type="button" id="local-import-selected" ${importBtnDisabled ? 'disabled' : ''}>${esc(importBtnText)}</button></div>
      </div>
      <div class="setting">
        <div class="info">
          <b>光影与材质包导入</b>
          <span>扫描到的 ${shadersFound} 个光影会复制到当前实例${targetVersionId ? `「${esc(targetVersionId)}」` : ''}的 shaderpacks，${packsFound} 个材质包会复制到 resourcepacks；同名项自动跳过，取消导入会清理本次已复制的文件。</span>
        </div>
      </div>
    </section>` : ''

  return `
  <div class="page">
    <div class="page-head"><h1>目录与日志</h1><span class="sub">扫描旧世界 · 游戏目录 · 运行日志 · 求助包</span></div>
    <section class="glass card" id="local-scan-card">
      <div class="card-head"><div class="card-title">扫描电脑中的我的世界</div><span class="hint">只读深度扫描所选磁盘；先扫描，勾选世界后再复制导入</span></div>
      <div class="setting">
        <div class="info">
          <b>选择要扫描的磁盘</b>
          <span>深度查找所选磁盘中含 level.dat 的世界存档，以及我的世界实例 mods、shaderpacks、resourcepacks 目录里的模组、光影包和材质包；可以同时选择多个磁盘。</span>
          <div class="drive-pick-list">${driveListHtml}</div>
        </div>
      </div>
      <div class="setting">
        <div class="info">
          <b>扫描所选磁盘</b>
          <span>扫描所选磁盘（<span id="local-drive-summary">${selectedDriveCount ? `已选 ${selectedDriveCount} 个盘` : '请先勾选磁盘'}</span>）；扫描结果会列在下方，由你勾选要导入的世界，模组、光影包和材质包复制到当前实例${curVer ? `「${esc(curVer)}」` : ''}。</span>
        </div>
        <div class="ctrl"><button class="btn sm primary" type="button" id="local-import-all" ${(!selectedDriveCount || busy) ? 'disabled' : ''}>${scanning ? '正在扫描…' : '扫描所选磁盘'}</button></div>
      </div>
      ${progressHtml}
    </section>
    ${resultsHtml}
    <section class="glass card">
      <div class="card-head"><div class="card-title">目录与日志</div></div>
      <div class="setting">
        <div class="info"><b>游戏目录</b><span class="mono">${esc(st.root)}</span></div>
        <div class="ctrl"><button class="btn sm ghost" id="open-root">打开</button></div>
      </div>
      <div class="setting">
        <div class="info"><b>运行日志</b><span>查看启动器与游戏日志，ERROR 高亮 + 关键词过滤</span></div>
        <div class="ctrl"><button class="btn sm ghost" data-go="logs">查看</button></div>
      </div>
      <div class="setting">
        <div class="info"><b>游戏截图</b><span>游戏里按 F2 保存的截图（当前实例 dlw-instance\\screenshots）</span></div>
        <div class="ctrl"><button class="btn sm ghost" data-open-dir="screenshots">打开 screenshots</button></div>
      </div>
      <div class="setting">
        <div class="info"><b>崩溃报告</b><span>游戏崩溃时生成的 crash-reports，排查崩因时先看这里</span></div>
        <div class="ctrl"><button class="btn sm ghost" data-open-dir="crashReports">打开 crash-reports</button></div>
      </div>
      <div class="setting">
        <div class="info"><b>求助包</b><span>打包日志、崩溃报告和配置，自动隐藏 token / 邮箱 / 用户名路径</span></div>
        <div class="ctrl"><button class="btn sm ghost" id="bundle-btn-settings">生成求助包</button></div>
      </div>
    </section>
  </div>`
}

  return { pageFiles }
}