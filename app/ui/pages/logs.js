/* DLW Launcher · 页面模块：logs（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createLogsPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render, bindModalEsc, clearModalEsc } = h

  // 带上下文的日志分级：WARN 日志头及其堆栈续行只算非致命警告，不再把 “Exception / Error loading class”
  // 误算成错误；只有真正的 ERROR/FATAL、未捕获异常、崩溃报告才计入“错误”行数。
  function createLogClassifier() {
    let current = ''
    const headerRe = /\[[^\[\]]*\/(WARN|WARNING|ERROR|FATAL)\]\s*:?/i
    const infoRe = /\[[^\[\]]*\/(INFO|DEBUG|TRACE)\]\s*:?/i
    const contRe = /^\s+(?:at |\.\.\.\s)|^\s*Caused by:|^\s*(?:[a-z_$][\w$]*\.)+[A-Z][\w$]*(?:Exception|Error)\b/
    return {
      reset(state = '') { current = state || '' },
      get state() { return current },
      classify(line) {
        const h = headerRe.exec(line)
        if (h) {
          const k = h[1].toUpperCase()
          current = (k === 'WARN' || k === 'WARNING') ? 'warn' : 'error'
          return { level: current, count: true }
        }
        if (infoRe.test(line)) { current = ''; return { level: '', count: false } }
        if (/^\s*Exception in thread/i.test(line) || /Crash report/i.test(line)) {
          current = 'error'
          return { level: 'error', count: true }
        }
        if (contRe.test(line)) return { level: current === 'warn' ? 'warn' : 'error', count: false }
        if (/\b(ERROR|FATAL)\b/i.test(line)) { current = 'error'; return { level: 'error', count: true } }
        if (/\bWARN(?:ING)?\b/i.test(line)) { current = 'warn'; return { level: 'warn', count: true } }
        return { level: '', count: false }
      },
    }
  }
  const matchLogLevel = (level, filter) => {
    if (filter === 'error') return level === 'error'
    if (filter === 'warn') return level === 'warn' || level === 'error'
    return true
  }

function logState() {
  return S.logView ?? (S.logView = { source: 'launcher', sources: [], level: 'all', query: '', text: '', path: '', label: '', size: 0, truncated: false, loadedKey: '', loading: false, err: '' })
}

let logLoadSeq = 0

async function loadLogView(key) {
  const lv = logState()
  if (key) lv.source = key
  const seq = ++logLoadSeq
  lv.loading = true; lv.err = ''
  lv.text = ''; lv.path = ''; lv.label = ''; lv.size = 0; lv.truncated = false; lv.loadedKey = ''
  try {
    const list = await K.logSources()
    if (seq !== logLoadSeq) return
    lv.sources = list && list.length ? list : [{ key: 'launcher', label: '启动器日志' }]
    if (!lv.sources.some((s) => s.key === lv.source)) lv.source = lv.sources.some((s) => s.key === 'game') ? 'game' : lv.sources[0].key
    lv.label = lv.sources.find((s) => s.key === lv.source)?.label ?? ''
    const r = await K.logRead(lv.source)
    if (seq !== logLoadSeq) return
    lv.text = r.text ?? ''
    lv.path = r.path ?? ''
    lv.truncated = !!r.truncated
    lv.size = r.size ?? 0
    lv.loadedKey = lv.source
  } catch (e) {
    if (seq !== logLoadSeq) return
    lv.err = String(e.message ?? e)
    lv.text = ''
    lv.loadedKey = lv.source
  }
  lv.loading = false
}

let logPaintSeq = 0
const LOG_PAINT_CHUNK = 250
const logLineClass = (level) => level === 'error' ? ' log-err' : (level === 'warn' ? ' log-warn' : '')
const logLineHtml = (item) => `<div class="log-line${logLineClass(item.level)}">${esc(item.line) || '&nbsp;'}</div>`

function paintLogConsole() {
  const el = $('#log-console')
  if (!el) return
  const lv = logState()
  const stats = $('#log-stats')
  if (lv.loading) {
    el._dlwPaint = null
    el.innerHTML = '<div class="log-line dim">读取日志中…</div>'
    if (stats) stats.textContent = '读取中…'
    return
  }
  if (lv.err) {
    el._dlwPaint = null
    el.innerHTML = `<div class="log-line log-err">${esc(lv.err)}</div>`
    if (stats) stats.textContent = '读取失败'
    return
  }
  const rawText = String(lv.text ?? '')
  const lines = rawText.trim() ? rawText.replace(/\r?\n$/, '').split(/\r?\n/) : []
  if (!lines.length) {
    el._dlwPaint = null
    el.innerHTML = '<div class="log-line dim">（暂无日志）</div>'
    if (stats) stats.textContent = `${lv.label ? lv.label + ' · ' : ''}暂无日志${lv.path ? ' · ' + lv.path : ''}`
    return
  }
  const filterLevel = lv.level === 'all' ? null : lv.level
  const q = lv.query.trim().toLowerCase()
  const passes = (line, level) => (!filterLevel || matchLogLevel(level, filterLevel)) && (!q || line.toLowerCase().includes(q))
  const statsText = (errCount, shownN, pickedN) => `${lv.label ? lv.label + ' · ' : ''}共 ${lines.length} 行，错误 ${errCount} 行 · 显示 ${shownN} / ${pickedN} 行`
    + `${lv.truncated ? '（文件过大，只读取末尾 1.2 MB）' : ''}${lv.path ? ' · ' + lv.path : ''}`
  const key = `${lv.source}|${lv.level}|${q}|${lv.loadedKey}`
  const prev = el._dlwPaint
  // 状态完全没变时直接返回，避免 render() 因外壳缓存被跳过而重绘控制台时整段重排
  if (prev && prev.key === key && prev.text === rawText) return

  // 日志追加（同一来源/筛选条件、仅尾部新增行）：只追加新行并裁剪到 1500 行窗口，不整段重写
  if (prev && prev.building) { el._dlwDirty = true; return }
  if (prev && prev.key === key && rawText.length > prev.text.length && rawText.startsWith(prev.text)
      && rawText[prev.text.length] === '\n') {
    const newLines = lines.slice(prev.lineCount)
    if (newLines.length) {
      let addErr = 0
      const pass = []
      const tracker = createLogClassifier()
      tracker.reset(prev.levelState || '')
      for (const line of newLines) {
        const cls = tracker.classify(line)
        if (cls.count && cls.level === 'error') addErr++
        if (passes(line, cls.level)) pass.push({ line, level: cls.level })
      }
      if (pass.length > 120) { el._dlwPaint = null; paintLogConsole(); return }
      if (prev.shownCount === 0 && pass.length) el.textContent = ''
      const stickBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 48
      if (pass.length) {
        const frag = document.createElement('template')
        frag.innerHTML = pass.map(logLineHtml).join('')
        el.appendChild(frag.content)
        const maxLines = 1500
        while (el.children.length > maxLines) el.removeChild(el.firstElementChild)
      }
      prev.errCount += addErr
      prev.pickedTotal += pass.length
      prev.shownCount = Math.min(1500, prev.shownCount + pass.length)
      prev.levelState = tracker.state
      prev.lineCount = lines.length
      prev.text = rawText
      if (stats) stats.textContent = statsText(prev.errCount, prev.shownCount, prev.pickedTotal)
      if (stickBottom) el.scrollTop = el.scrollHeight
      return
    }
  }

  let errCount = 0
  const picked = []
  const tracker = createLogClassifier()
  for (const line of lines) {
    const cls = tracker.classify(line)
    if (cls.count && cls.level === 'error') errCount++
    if (passes(line, cls.level)) picked.push({ line, level: cls.level })
  }
  const shown = picked.slice(-1500)
  if (stats) stats.textContent = statsText(errCount, shown.length, picked.length)
  // 首次打开 / 切筛选条件：清空后按 rAF 分批插入（每帧约 250 行），避免 1500 行一次性 innerHTML 阻塞主线程
  const seq = ++logPaintSeq
  el.textContent = ''
  el._dlwPaint = {
    key, text: rawText, lineCount: lines.length, errCount,
    pickedTotal: picked.length, shownCount: shown.length, building: true,
    levelState: tracker.state,
  }
  el._dlwDirty = false
  if (!shown.length) {
    el.innerHTML = '<div class="log-line dim">没有匹配的日志行</div>'
    el._dlwPaint.building = false
    return
  }
  let idx = 0
  const step = () => {
    if (seq !== logPaintSeq || !el.isConnected) return
    const stickBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 48
    const chunk = shown.slice(idx, idx + LOG_PAINT_CHUNK)
    idx += chunk.length
    const tpl = document.createElement('template')
    tpl.innerHTML = chunk.map(logLineHtml).join('')
    el.appendChild(tpl.content)
    if (stickBottom) el.scrollTop = el.scrollHeight
    if (idx < shown.length) {
      requestAnimationFrame(step)
    } else {
      el._dlwPaint.building = false
      if (el._dlwDirty) { el._dlwDirty = false; paintLogConsole() }
    }
  }
  step()
}

function makeSupportBundle() {
  modal({
    title: '生成求助包',
    desc: '会把启动器日志、游戏最新日志、最新崩溃报告（如有）、脱敏后的配置和环境信息打成一个 zip。<br>token、邮箱、本机用户名路径会自动隐藏。<br><br><label style="display:flex;align-items:center;gap:7px"><input type="checkbox" id="bundle-hide-ip"> 同时隐藏服务器 IP（联机地址）</label>',
    confirmText: '生成并保存…',
    onConfirm: async () => {
      const hide = !!$('#bundle-hide-ip')?.checked
      const res = await K.supportBundle({ hideServerIps: hide })
      if (!res) return
      setTimeout(() => {
        modal({
          title: '求助包已生成',
          desc: `<span class="mono" style="word-break:break-all">${esc(res.path)}</span><br><br>${res.files.length} 个文件 · ${fmtSize(res.bytes)}，已自动脱敏。发给别人前可以先打开确认。`,
          confirmText: '打开所在文件夹',
          onConfirm: async () => { await K.reveal(res.path) },
        })
      }, 250)
      toast('求助包已生成', 'ok')
    },
  })
}

function openCrashLogs(r) {
  const lv = logState()
  lv.source = r?.crashFile ? `crash:${r.crashFile}` : 'game'
  lv.loadedKey = ''
  lv.loading = true
  lv.text = ''
  lv.path = ''
  lv.label = ''
  lv.err = ''
  lv.size = 0
  lv.truncated = false
  lv.query = ''
  lv.level = 'all'
  nav('logs')
}

function sessionDurationText(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? `${h} 小时 ${m} 分` : (m ? `${m} 分 ${r} 秒` : `${r} 秒`)
}

function sessionSummaryLine(s) {
  if (!s) return ''
  const status = s.stoppedByUser ? '手动停止' : s.crashed ? '异常退出' : '正常退出'
  const parts = [`本次游玩 ${sessionDurationText(s.playedSec)}`, status]
  if (typeof s.errorLines === 'number') parts.push(`错误日志 ${s.errorLines} 行`)
  if (s.screenshotsAdded) parts.push(`新增截图 ${s.screenshotsAdded} 张`)
  if (s.saveBackups) parts.push(`自动备份存档 ${s.saveBackups} 个`)
  return parts.join(' · ')
}

function sessionRowHtml(s) {
  const status = s.stoppedByUser ? '手动停止' : s.crashed ? '异常退出' : '正常退出'
  const cls = s.stoppedByUser ? '' : s.crashed ? 'bad' : 'ok'
  return `<div class="sess-row">
    <div class="sess-main">
      <div class="sess-head"><b>${esc(fmtDateTime(s.endedAt || s.startedAt))}</b><span class="chip ${cls}">${status}</span><span class="chip">${esc(s.versionId || '')}</span>${s.crashMatches?.length ? `<span class="chip bad">命中 ${s.crashMatches.length} 条崩溃特征</span>` : ''}</div>
      <div class="meta">${sessionSummaryLine(s)}${s.exitCode !== 0 && s.exitCode !== null && s.exitCode !== undefined ? ` · 退出码 ${s.exitCode}` : ''}</div>
      ${s.saveBackupError ? `<div class="meta sess-err">自动备份失败：${esc(s.saveBackupError)}</div>` : ''}
    </div>
  </div>`
}

async function openSessionHistory() {
  let list = []
  try { list = await K.sessions() } catch (e) { toast('读取会话记录失败：' + String(e?.message ?? e), 'err'); return }
  const root = $('#modal-root')
  const close = () => { clearModalEsc(); root.innerHTML = ''; }
  root.innerHTML = `
    <div class="modal-mask">
      <div class="modal modal-wide">
        <div class="modal-head"><h3>最近会话</h3><button class="icon-btn modal-x" id="sess-x" type="button" title="关闭" aria-label="关闭">×</button></div>
        <p>每次退出游戏后会在本地记录一条摘要（最多保留 40 条）；只保存在这台电脑上，不上传。</p>
        ${list.length ? `<div class="sess-list">${list.map(sessionRowHtml).join('')}</div>`
          : `<div class="empty" style="padding:18px 0"><b>还没有会话记录</b><span>启动一次游戏并退出后，这里就会出现本次游玩摘要。</span></div>`}
        <div class="acts"><button class="btn primary" id="modal-ok">关闭</button></div>
      </div>
    </div>`
  root.querySelector('.modal-mask').addEventListener('click', (e) => { if (e.target.classList.contains('modal-mask')) close() })
  root.querySelector('#modal-ok').onclick = close
  root.querySelector('#sess-x').onclick = close
  bindModalEsc(close)
}

function presentCrashAnalysis(r, exitInfo = null) {
  const matches = r?.matches ?? []
  const exitLine = exitInfo && exitInfo.code !== undefined
    ? `游戏进程退出代码 ${exitInfo.code}。`
    : ''
  const sessLine = exitInfo?.session ? `本次游玩 ${sessionDurationText(exitInfo.session.playedSec)}。` : ''
  const sessDetail = exitInfo?.session ? `<br><span class="muted">${esc(sessionSummaryLine(exitInfo.session))}</span>` : ''
  if (!matches.length) {
    const noCrashEvidence = r?.crashed === false
    showIssueModal({
      title: noCrashEvidence ? '未发现崩溃迹象' : '未发现已知崩溃特征',
      desc: noCrashEvidence
        ? `${sessLine}${exitLine}已检查最近日志${r?.crashFile ? '和崩溃报告' : ''}，没有发现 FATAL、崩溃报告或异常退出特征；普通 WARN 和可选模组的 ClassNotFoundException 不会被判成崩溃。${sessDetail}`
        : `${sessLine}${exitLine}已检查最近日志${r?.crashFile ? '和崩溃报告' : ''}，没有命中规则表里的常见问题。可以查看日志末尾，或生成求助包发给别人帮忙看。${sessDetail}`,
      issues: [],
      confirmText: '查看日志',
      cancelText: '生成求助包',
      hideCancel: false,
      onConfirm: () => openCrashLogs(r),
      onCancel: () => makeSupportBundle(),
    })
    return
  }
  showIssueModal({
    title: '崩溃分析结果',
    desc: `${sessLine}${exitLine}在最近日志/崩溃报告里找到 ${matches.length} 个可能原因${r.crashFile ? `（崩溃报告：${String(r.crashFile).split(/[\\/]/).pop()}）` : ''}：${sessDetail}`,
    issues: matches.map((m) => ({ ...m, level: 'hit' })),
    versionId: r?.versionId || S.st?.selectedVersion || currentVersion()?.id || '',
    confirmText: '查看日志',
    cancelText: '生成求助包',
    hideCancel: false,
    onConfirm: () => openCrashLogs(r),
    onCancel: () => makeSupportBundle(),
  })
}

function pageLogs() {
  const lv = logState()
  const sources = lv.sources.length ? lv.sources : [{ key: 'launcher', label: '启动器日志' }]
  return `
  <div class="page">
    <div class="page-head">
      <h1>日志</h1><span class="sub">启动器与游戏输出 · ERROR 高亮，可分析崩溃并生成脱敏求助包</span>
      <div class="right">
        <button class="btn sm ghost" id="session-history-btn" title="查看最近每次游戏退出后的本地摘要">最近会话</button>
        <button class="btn sm ghost" id="analyze-btn">分析崩溃</button>
        <button class="btn sm primary" id="bundle-btn">生成求助包</button>
        <button class="btn sm ghost" id="log-refresh">刷新</button>
        <button class="btn sm ghost" id="clear-logs">清空日志</button>
      </div>
    </div>
    <section class="glass card" style="padding:12px">
      <div class="mr-toolbar log-toolbar">
        <input class="mr-input" id="log-query" placeholder="搜索关键词，例如 error / fabric / java" value="${esc(lv.query)}">
        <div class="seg" id="log-sources">${sources.map((s) => `<button data-log-src="${esc(s.key)}" aria-pressed="${lv.source === s.key}" title="${esc(s.label)}">${esc(s.label)}</button>`).join('')}</div>
        <div class="seg" id="log-level">
          ${[['all', '全部'], ['error', '仅错误'], ['warn', '警告+错误']].map(([k, l]) => `<button data-log-level="${k}" aria-pressed="${lv.level === k}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="log-stats" id="log-stats"></div>
      <pre class="console" id="log-console"></pre>
    </section>
  </div>`
}

  return { logState, loadLogView, paintLogConsole, makeSupportBundle, openCrashLogs, presentCrashAnalysis, pageLogs, openSessionHistory }
}
