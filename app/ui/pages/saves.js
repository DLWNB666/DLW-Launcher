/* DLW Launcher · 页面模块：saves（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createSavesPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

function saveScanResultHtml(r) {
  const imported = r.imported ?? []
  const skipped = r.skipped ?? []
  let html = ''
  if (imported.length) {
    html += `<div class="rec-res-block ok"><b>已导入 ${imported.length} 个存档</b><ul class="rec-res-list">${imported.slice(0, 40).map((x) => `<li><b>${esc(x.world)}</b> → ${esc(x.targetLabel || x.targetVersionId)}（MC ${esc(x.mcVersion)} · 来自${esc(x.source || '本机')}）</li>`).join('')}${imported.length > 40 ? `<li>……还有 ${imported.length - 40} 个</li>` : ''}</ul></div>`
  }
  if (skipped.length) {
    html += `<div class="rec-res-block skip"><b>跳过 ${skipped.length} 个</b><ul class="rec-res-list">${skipped.slice(0, 40).map((x) => `<li><b>${esc(x.world || '存档')}</b>${x.mcVersion ? `（MC ${esc(x.mcVersion)}）` : ''}：${esc(x.reason || '已跳过')}</li>`).join('')}${skipped.length > 40 ? `<li>……还有 ${skipped.length - 40} 个</li>` : ''}</ul></div>`
  }
  if (!html) {
    html = `<div class="rec-res-block"><b>没有检测到可导入的存档</b><div class="rec-res-names">已扫描 DLW 启动器目录、官方启动器 %APPDATA%\\.minecraft、常见第三方启动器实例目录，以及桌面 / 文档 / 下载。</div></div>`
  }
  html = `<div class="save-scan-tip">说明：检测只扫描常见位置，存档如果藏得太深可能扫描不到；建议把存档文件夹直接拖到桌面，再点一次「一键检测并导入存档」。</div>` + html
  return html
}

function showSaveScanResult(r) {
  const ins = r.imported?.length ?? 0
  const sk = r.skipped?.length ?? 0
  const found = r.found ?? 0
  const title = ins ? `已导入 ${ins} 个存档` : (found ? '检测到存档，但没有新的可导入项' : '未检测到本机存档')
  if (ins) toast(`检测完成：找到 ${found} 个，导入 ${ins} 个${sk ? `，跳过 ${sk} 个` : ''}`, 'ok')
  else toast(`检测完成：找到 ${found} 个，导入 0 个${sk ? `，跳过 ${sk} 个` : ''}`, found ? 'ok' : 'err')
  modal({ title, desc: saveScanResultHtml(r), confirmText: '知道了', hideCancel: true })
}

function pageSaves() {
  const saves = S.st.saves
  const backups = S.st.saveBackups ?? []
  const cfg = S.st.config || {}
  const autoOn = cfg.saveAutoBackup !== false
  const keepN = Math.min(20, Math.max(3, Math.round(Number(cfg.saveAutoBackupKeep) || 8)))
  const intervalM = Math.min(240, Math.max(5, Math.round(Number(cfg.saveAutoBackupIntervalMin) || 30)))
  const filter = S.saveBackupFilter ?? 'all'
  const visibleBackups = backups.filter((b) => filter === 'all' || (filter === 'auto' ? b.source === 'auto' : b.source !== 'auto'))
  const autoCount = backups.filter((b) => b.source === 'auto').length
  const manualCount = backups.length - autoCount
  const triggerLabel = (b) => b.trigger === 'exit' ? '退出游戏后自动备份' : b.trigger === 'interval' ? '运行中定时自动备份' : b.trigger === 'manual-all' ? '手动触发全部备份' : '手动备份'
  const keepOpts = [...new Set([5, 8, 10, keepN])].sort((a, b) => a - b)
  const intOpts = [...new Set([15, 30, 60, intervalM])].sort((a, b) => a - b)
  return `
  <div class="page">
    <div class="page-head">
      <h1>存档</h1><span class="sub">${saves.length} 个世界 · ${backups.length} 份备份${autoCount ? `（自动 ${autoCount}）` : ''}</span>
      <div class="right"><button class="btn sm ghost" id="refresh-saves" title="重新扫描当前实例的存档和备份">刷新</button><button class="btn sm primary" id="scan-import-saves" ${S.saveScanning ? 'disabled' : ''} title="扫描本机官方启动器、DLW、PCL/HMCL/Prism 等常见目录里的存档，读取 level.dat 记录的 MC 版本，自动导入到已安装的对应版本（已存在或已导入过的会跳过）">${S.saveScanning ? '正在检测本机存档…' : '一键检测并导入存档'}</button><button class="btn sm ghost" id="open-backups">打开备份文件夹</button><button class="btn sm ghost" id="open-saves">打开文件夹</button></div>
    </div>
    <div class="save-scan-note"><b>提示：</b>导入存档只扫描常见位置，存档如果藏得太深可能扫描不到；尽量把存档文件夹拖到桌面（包含 <span class="mono">level.dat</span> 的那一层）后再点「一键检测并导入存档」。</div>
    <section class="glass card" id="save-auto-card">
      <div class="card-head"><div class="card-title">自动备份</div><span class="hint">退出游戏后自动备份有改动的存档 · 运行中按间隔增量备份</span></div>
      <div class="setting">
        <div class="info"><b>自动备份存档</b><span>每次游戏退出后，把当前实例中新增或改动的世界打包到 backups/saves；未改动的世界不会重复备份。游戏运行中每 ${intervalM} 分钟检查一次有改动的存档</span></div>
        <div class="ctrl"><button class="switch" id="sw-autosave" role="switch" aria-checked="${autoOn}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>保留策略</b><span>每个世界只自动保留最近几份自动备份，更早的自动备份自动清理；手动备份永远不会被自动清理</span></div>
        <div class="ctrl save-auto-opts">
          <label>保留 <select class="field narrow" id="save-auto-keep">${keepOpts.map((n) => `<option value="${n}" ${n === keepN ? 'selected' : ''}>${n} 份</option>`).join('')}</select></label>
          <label>运行中每 <select class="field narrow" id="save-auto-interval">${intOpts.map((n) => `<option value="${n}" ${n === intervalM ? 'selected' : ''}>${n} 分钟</option>`).join('')}</select> 检查</label>
          <button class="btn sm primary" id="save-backup-all" ${saves.length ? '' : 'disabled'} title="忽略自动备份开关和未改动跳过，把当前实例的全部存档立即备份一份">立即备份全部存档</button>
        </div>
      </div>
    </section>
    <section class="glass card">
      <div class="card-head"><div class="card-title">单人存档</div><span class="hint">按最后修改时间排序 · 备份会打包成 zip 存到 backups/saves</span></div>
      ${saves.length ? `<div class="list scroll">${saves.map((s) => `
        <div class="row">
          <div class="ico"><svg viewBox="0 0 24 24"><path d="M4 6h6l2 2h8v11H4z"/></svg></div>
          <div class="grow">
            <div class="name">${esc(s.name)}</div>
            <div class="meta">${fmtSize(s.size)} · 最后修改 ${fmtDate(s.mtime)}</div>
          </div>
          <button class="btn sm primary" data-backup-save="${esc(s.name)}">备份</button>
          <button class="btn sm ghost" data-open-save="${esc(s.name)}">打开</button>
        </div>`).join('')}</div>`
      : `<div class="empty"><div class="big"><svg viewBox="0 0 24 24"><path d="M4 6h6l2 2h8v11H4z"/></svg></div><b>还没有存档</b><span>进游戏创建一个世界后，这里就会出现。</span></div>`}
    </section>
    <section class="glass card">
      <div class="card-head">
        <div class="card-title">备份时间线</div>
        <div class="seg save-backup-filter">
          ${[['all', `全部 ${backups.length}`], ['auto', `自动 ${autoCount}`], ['manual', `手动 ${manualCount}`]].map(([k, l]) => `<button type="button" data-backup-filter="${k}" aria-pressed="${filter === k}">${l}</button>`).join('')}
        </div>
      </div>
      ${visibleBackups.length ? `<div class="save-timeline">${visibleBackups.map((b) => `
        <div class="timeline-item ${b.source === 'auto' ? 'auto' : 'manual'}">
          <div class="timeline-dot"></div>
          <div class="timeline-main">
            <div class="timeline-head">
              <b>${esc(b.world)}</b>
              <span class="chip ${b.source === 'auto' ? 'ok' : ''}">${b.source === 'auto' ? '自动备份' : '手动备份'}</span>
              ${b.versionId ? `<span class="chip">${esc(b.versionId)}</span>` : ''}
            </div>
            <div class="meta">${fmtDateTime(b.createdAt || b.mtime)} · ${fmtSize(b.size)} · ${esc(triggerLabel(b))}</div>
            <div class="meta mono timeline-file">${esc(b.file)}</div>
          </div>
          <div class="timeline-acts">
            <button class="btn sm primary" data-restore-backup="${esc(b.file)}" data-restore-version="${esc(b.versionId || '')}">还原</button>
            <button class="icon-btn danger" data-del-backup="${esc(b.file)}" title="删除备份"><svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2M7 7l1 13h8l1-13"/></svg></button>
          </div>
        </div>`).join('')}</div>`
      : `<div class="empty" style="padding:18px 0"><b>${filter === 'all' ? '还没有存档备份' : filter === 'auto' ? '还没有自动备份' : '还没有手动备份'}</b><span>${saves.length ? (filter === 'auto' ? '开启自动备份后，退出游戏或运行中到达间隔会自动备份有改动的存档。' : '点上面的「备份」把世界打包成 zip，删档或坏档时可以直接还原。') : '进游戏创建世界并备份后，备份文件会出现在这里，删档或坏档时可以直接还原。'}</span></div>`}
    </section>
  </div>`
}

  return { saveScanResultHtml, showSaveScanResult, pageSaves }
}
