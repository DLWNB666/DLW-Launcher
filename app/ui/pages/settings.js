/* DLW Launcher · 页面模块：settings（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createSettingsPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, isTranslated, TRANSLATED_LANGS, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

const JAVA_BODY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h2.5a2.5 2.5 0 0 1 0 5H16M8 5c0-1 1-1.5 1-2.5M12 5c0-1 1-1.5 1-2.5M3 21h16"/></svg>'

function pageSettings() {
  const st = S.st
  const cfg = st.config
  const java = st.java
  const mi = st.memoryInfo ?? { total: java.systemMemory, max: java.systemMemory, reserve: 2048, free: 0, cores: 0, autoCeiling: 8192 }
  const maxMemLimit = Math.max(2048, mi.max)
  const jstat = S.javaStatus ?? []
  const jneedMissing = jstat.filter((x) => !x.ready)
  const jmissing = jstat.filter((x) => !x.ready && x.downloadable)
  const jMissingNames = jneedMissing.map((x) => `Java ${x.major}`).join('、')
  const jTitle = jneedMissing.length ? '补齐缺失的 Java' : (jstat.length ? 'Java 运行库' : 'Java 按需匹配')
  const jDesc = jneedMissing.length
    ? (jmissing.length
      ? `缺少 ${jMissingNames}；点右侧按钮按需下载并绑定，只补缺失的运行时`
      : `缺少 ${jMissingNames}；暂无可用下载源，请在下方「本机 Java」手动添加并绑定`)
    : (jstat.length
      ? `当前已装版本需要的 ${jstat.map((x) => `Java ${x.major}`).join(' / ')} 已就绪，启动时按版本自动匹配，无需手动设置`
      : '还没有安装游戏版本；安装后会自动检测所需 Java，缺失时可在本页按需下载并绑定')
  const jDeckOpen = !!S.javaDeckOpen
  const jTop = [...jstat].reverse().find((x) => x.ready) ?? jstat[jstat.length - 1] ?? null
  const javaCardHtml = (x, isTop = false) => {
    if (!x) return ''
    const ready = !!x.ready
    const sub = ready
      ? `${x.source || '已检测'} · ${x.path}`
      : (x.downloadable ? '未安装 · 可点上方按钮下载补齐' : '未安装 · 暂无下载源，需手动添加')
    const needCount = (x.usedBy ?? []).length
    return `<div class="account-row java-card ${ready ? 'ready' : 'missing'}${isTop ? ' java-deck-top acc-deck-top' : ''}">
      <div class="java-face">${JAVA_BODY_ICON}</div>
      <div class="who">
        <b>Java ${x.major ?? '?'}</b>
        <span title="${esc(sub)}">${esc(sub)}</span>
      </div>
      <div class="acts">
        ${needCount ? `<span class="hint">${needCount} 个已装版本需要</span>` : ''}
        <span class="chip ${ready ? 'current' : ''}">${ready ? '已就绪' : '缺失'}</span>
      </div>
    </div>`
  }
  const jvmVid = st.selectedVersion || ''
  const jvmMem = cfg.autoMemory ? st.autoMemory : cfg.maxMemory
  const gcPreset = ['default', 'g1gc', 'zgc'].includes(String(cfg.gcPresetByVersion?.[jvmVid] || 'default')) ? String(cfg.gcPresetByVersion?.[jvmVid] || 'default') : 'default'
  const hiddenNav = new Set(Array.isArray(cfg.hiddenNav) ? cfg.hiddenNav : [])
  const gameRoots = st.roots?.roots ?? []
  const rootQueueBusy = (S.tasks || []).some((t) => t.status === 'running' || t.status === 'queued' || t.status === 'paused')
  const rootChangeBlocked = !!st.running || rootQueueBusy
  const curPrio = ['normal', 'belowNormal', 'aboveNormal', 'high'].includes(cfg.gamePriority) ? cfg.gamePriority : 'normal'
  const jvmRaw = cfg.jvmArgsByVersion?.[jvmVid]
  const jvmCustom = Array.isArray(jvmRaw) ? jvmRaw.join(' ') : String(jvmRaw || '')
  const zgcOk = Number(jvmMem) > 8192
  const up = S.appUpdateInfo || null
  const curAppVer = up?.currentVersion || '0.1.0'
  const upPackaged = up ? !!up.packaged : false
  const upInstalled = up ? !!up.installed : false
  const uck = S.appUpdateCheck || null
  const uPending = up?.pending || null
  const uLast = up?.lastResult || null
  const uBusy = S.appUpdateBusy || ''
  const uErr = S.appUpdateError || ''
  const uMsg = S.appUpdateMsg || ''
  const uPendingMatch = !!(uPending && uck?.hasUpdate && String(uPending.version) === String(uck.latestVersion))
  const uCanApply = !!(uPending && (!uck || uPendingMatch))
  let uStatus = '启动器启动时会自动检查更新；也可以在这里手动检查。下载后校验 SHA256，通过才替换，且不会覆盖 .minecraft 用户数据。'
  if (uBusy === 'download' && uMsg) uStatus = uMsg
  else if (uBusy === 'check') uStatus = '正在获取更新清单…'
  else if (uBusy === 'apply') uStatus = uMsg || '正在启动替换脚本并退出…'
  else if (!uErr && uck) uStatus = uck.hasUpdate ? `发现新版本 v${uck.latestVersion}（当前 v${curAppVer}）${uck.notes ? ' · ' + uck.notes : ''}` : `已是最新版本 v${curAppVer}（清单 v${uck.latestVersion}）`
  else if (!uErr && uPending && !uck) uStatus = `已下载 v${uPending.version} 更新包并校验通过，可直接重启并更新`

  // 语言下拉分组：常用（固定 10）/ 已翻译 / 更多，每个 locale 只出现一次，共 145
  const COMMON_LANGS = ['zh_cn', 'zh_tw', 'zh_hk', 'en_us', 'ja_jp', 'ko_kr', 'de_de', 'fr_fr', 'es_es', 'ru_ru']
  const commonSet = new Set(COMMON_LANGS)
  const curLang = cfg.lang || 'zh_cn'
  const untransTag = (code) => isTranslated(code) ? '' : (curLang === 'zh_cn' ? '（未翻译）' : (curLang === 'zh_tw' || curLang === 'zh_hk' ? '（未翻譯）' : ' (untranslated)'))
  const langOpt = (code) => `<option value="${code}" ${curLang === code ? 'selected' : ''}>${esc(langLabel(code, curLang))} · ${code}${untransTag(code)}</option>`
  const langGroupHtml = `<optgroup label="常用">${COMMON_LANGS.map(langOpt).join('')}</optgroup>
      <optgroup label="已翻译">${MC_LANGUAGES.filter((c) => isTranslated(c) && !commonSet.has(c)).map(langOpt).join('')}</optgroup>
      <optgroup label="更多">${MC_LANGUAGES.filter((c) => !isTranslated(c)).map(langOpt).join('')}</optgroup>`

  return `
  <div class="page settings-page">
    <div class="page-head"><h1>设置</h1><span class="sub">改动即时保存</span></div>
    <div class="set-nav glass" id="set-nav" role="navigation" aria-label="设置分组">
      <button type="button" class="set-nav-item on" data-set-jump="set-shortcut">快捷方式</button>
      <button type="button" class="set-nav-item" data-set-jump="set-lang">界面与语言</button>
      <button type="button" class="set-nav-item" data-set-jump="set-guide">新手引导</button>
      <button type="button" class="set-nav-item" data-set-jump="set-java">Java 与性能</button>
      <button type="button" class="set-nav-item" data-set-jump="set-network">下载与网络</button>
      <button type="button" class="set-nav-item" data-set-jump="set-game">游戏行为</button>
      <button type="button" class="set-nav-item" data-set-jump="set-update">关于与更新</button>
    </div>

    <section class="glass card" id="set-shortcut">
      <div class="card-head">
        <div class="card-title">快捷方式</div>
        <span class="hint">在桌面生成启动器快捷方式</span>
      </div>
      <div class="setting">
        <div class="info"><b>桌面快捷方式</b><span>在桌面生成 DLW 快捷方式，之后双击即可打开启动器（已存在会直接更新）</span></div>
        <div class="ctrl"><button class="btn sm primary" id="create-shortcut" type="button">一键创建</button></div>
      </div>
    </section>

    <section class="glass card" id="set-lang">
      <div class="card-head">
        <div class="card-title">界面语言</div>
        <span class="hint">跟随 Minecraft Java 版语言列表（${MC_LANGUAGES.length} 种，其中 ${TRANSLATED_LANGS.size} 种已完成翻译）</span>
      </div>
      <div class="setting">
        <div class="info"><b>显示语言</b><span>切换后立即生效并保存；下次启动游戏会自动同步为同一种 Minecraft 语言。标「未翻译」的语言会先显示英文界面</span></div>
        <div class="ctrl">
          <select class="field" id="lang-select" data-no-i18n style="min-width:220px">
            ${langGroupHtml}
          </select>
        </div>
      </div>
      <div class="setting">
        <div class="info"><b>低配模式</b><span>关闭背景视频播放（降级为静态图）、玻璃模糊与界面动画，并降低后台轮询频率（状态 3s→9s、资源监控 2.5s→8s）；窗口最小化到后台时自动暂停轮询</span></div>
        <div class="ctrl"><button class="switch" id="sw-lowspec" role="switch" aria-checked="${cfg.lowSpec === true}"></button></div>
      </div>
    </section>

    <section class="glass card" id="set-guide">
      <div class="card-head"><div class="card-title">新手引导</div><span class="hint">新手模式与教程入口</span></div>
      <div class="setting">
        <div class="info"><b>新手模式</b><span>开启后侧栏「新手教程」入口始终显示；关闭后仍可随时进入教程页查看。</span></div>
        <div class="ctrl"><button class="switch" id="sw-beginner-settings" data-beginner-toggle role="switch" aria-checked="${cfg.beginnerMode !== false}" aria-label="新手模式"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>新手教程</b><span>教程页包含当前进度、完成度清单、版本与模组/光影/存档等帮助，以及常见问题。</span></div>
        <div class="ctrl">
          <button class="btn sm ghost" id="open-guide" type="button">查看新手教程</button>
        </div>
      </div>
    </section>

    <section class="glass card" id="set-sidebar">
      <div class="card-head"><div class="card-title">侧栏入口</div><span class="hint">隐藏不常用入口 · 主页与设置固定显示</span></div>
      <div class="setting">
        <div class="info"><b>显示在左侧栏的入口</b><span>点下方按钮切换显示 / 隐藏；只影响侧栏显示，页面功能不受影响；改动即时保存、重启后保留。新手模式开启时「新手教程」始终显示，避免新手找不到入口。</span></div>
        <div class="ctrl"><button class="btn sm ghost" id="nav-reset">恢复默认</button></div>
      </div>
      <div class="nav-vis-grid">
        ${NAV.filter((n) => h.NAV_HIDEABLE.includes(n.id)).map((n) => {
          const shown = !hiddenNav.has(n.id) || (n.id === 'guide' && cfg.beginnerMode !== false)
          const locked = n.id === 'guide' && cfg.beginnerMode !== false
          return `<button type="button" class="nav-vis-item${shown ? ' on' : ''}" data-nav-toggle="${n.id}" role="switch" aria-checked="${shown}" ${locked ? 'disabled title="新手模式开启中，教程入口始终显示"' : `title="点击${shown ? '隐藏' : '显示'}「${esc(n.label)}」入口"`}>
            <svg viewBox="0 0 24 24" aria-hidden="true">${n.icon}</svg><span>${esc(n.label)}</span><i class="nav-vis-dot"></i>
          </button>`
        }).join('')}
      </div>
    </section>

    <section class="glass card" id="set-java">
      <div class="card-head">
        <div class="card-title">Java 设置</div>
        <span class="hint">按需检测本机 Java · 缺失可一键下载绑定</span>
      </div>
      <div class="setting java-now">
        <div class="info">
          <b>${jTitle}</b>
          <span>${jDesc}</span>
        </div>
        <div class="ctrl">
          <span class="chip current">自动匹配</span>
          ${jmissing.length ? `<button class="btn sm primary" id="java-fix">下载缺失的 Java（${jmissing.length} 个）</button>` : ''}
        </div>
      </div>
      ${jstat.length ? `<div class="java-deck-wrap">
        <div class="acc-deck java-deck ${jDeckOpen ? 'is-open' : (jstat.length > 1 ? 'is-stack' : '')}" id="java-deck" role="button" tabindex="0" aria-expanded="${jDeckOpen}">
          ${!jDeckOpen && jstat.length > 1 ? '<div class="acc-deck-layer l2"></div><div class="acc-deck-layer l1"></div>' : ''}
          ${jDeckOpen ? jstat.map((x) => javaCardHtml(x)).join('') : javaCardHtml(jTop, true)}
        </div>
        <div class="acc-deck-bar"><span class="hint">${jDeckOpen ? `已展开 ${jstat.length} 个 Java 运行时 · 点击卡片收起` : (jstat.length > 1 ? `已叠放 ${jstat.length} 个 Java 运行时 · 点击卡片展开` : '点击卡片查看详情')}</span></div>
      </div>` : ''}
      <button class="java-list-toggle" id="java-list-toggle" aria-expanded="${!!S.javaListOpen}">
        <span class="jlt-main"><b>本机 Java 路径与绑定</b><span class="hint">高级 · ${java.list.length} 个可用 · 手动添加 / 重新检测</span></span>
        <span class="vh-act">${S.javaListOpen ? '收起列表' : '查看列表'}</span>
      </button>
      ${S.javaListOpen ? `<div class="java-list-body">
        <div class="java-list-bar"><span class="hint">手动添加其它 Java；版本单独绑定在「下载 → 版本管理」里设置</span><button class="btn sm ghost" id="java-refresh">重新检测</button><button class="btn sm ghost" id="java-add">+ 添加 Java</button></div>
        <div class="list">
          ${java.list.map((j) => {
            const usedBy = j.usedBy ?? []
            return `<div class="row">
              <div class="ico ${j.source === '内置' ? 'green' : 'gray'}"><svg viewBox="0 0 24 24"><path d="M5 9h14v10H5zM8 9V6a4 4 0 0 1 8 0v3"/></svg></div>
              <div class="grow">
                <div class="name">Java ${j.major ?? '?'}${j.bits ? ` · ${j.bits} 位` : ''} <span class="chip">${esc(j.source)}</span></div>
                <div class="meta"><span class="mono" style="word-break:break-all">${esc(j.path)}</span></div>
                <div class="meta">${usedBy.length ? `被 ${usedBy.map((x) => esc(x)).join('、')} 绑定` : '未被单独绑定'}</div>
              </div>
              <div class="acts">
                ${j.source === '手动指定' ? `<button class="btn sm ghost" data-java-remove="${esc(j.path)}">删除</button>` : ''}
              </div>
            </div>`
          }).join('') || '<div class="empty"><span>没有检测到 Java</span></div>'}
        </div>
      </div>` : ''}
    </section>

    <section class="glass card" id="set-memory">
      <div class="card-head"><div class="card-title">内存设置</div><span class="hint">系统内存 ${fmtMB(mi.total)}${mi.cores ? ` · ${mi.cores} 线程` : ''}</span></div>
      <div class="setting">
        <div class="info"><b>自动分配内存</b><span>${cfg.autoMemory
          ? `按物理内存 / 可用内存（${fmtMB(mi.free)}）/ CPU 动态计算，给系统留 ${fmtMB(mi.reserve)} 余量 → 当前 ${fmtMB(st.autoMemory)}`
          : '已关闭，用下面的「最大内存」手动值；打开后按物理内存、可用内存和 CPU 动态计算，并给系统留余量'}</span></div>
        <div class="ctrl"><button class="switch" id="sw-automem" role="switch" aria-checked="${cfg.autoMemory}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>最大内存</b><span id="mem-label">${fmtMB(cfg.autoMemory ? st.autoMemory : cfg.maxMemory)}</span><span class="hint">上限按本机物理内存放开（${fmtMB(maxMemLimit)}）；分太满可能让系统卡顿，自动分配会留余量</span></div>
        <div class="ctrl"><input class="range" type="range" id="mem-range" min="1024" max="${maxMemLimit}" step="512" value="${cfg.autoMemory ? st.autoMemory : cfg.maxMemory}" ${cfg.autoMemory ? 'disabled' : ''}></div>
      </div>
      <div class="setting">
        <div class="info"><b>下载线程数</b><span id="dl-threads-label">${Math.min(32, Math.max(4, Number(cfg.downloadThreads) || 16))} 线程</span><span class="hint">同时下载的并发连接数；改动即时生效，正在排队的下载任务会自动按新上限放行</span></div>
        <div class="ctrl"><input class="range" type="range" id="dl-threads" min="4" max="32" step="1" value="${Math.min(32, Math.max(4, Number(cfg.downloadThreads) || 16))}"></div>
      </div>
      <div class="setting">
        <div class="info"><b>下载中心并发任务</b><span id="task-concurrency-label">${Math.min(4, Math.max(1, Number(cfg.taskConcurrency) || 2))} 个任务</span><span class="hint">同时执行几个下载任务（1–4，默认 2）；正在运行的任务也可在下载中心直接暂停/继续</span></div>
        <div class="ctrl"><input class="range" type="range" id="task-concurrency" min="1" max="4" step="1" value="${Math.min(4, Math.max(1, Number(cfg.taskConcurrency) || 2))}"></div>
      </div>
    </section>

    <section class="glass card" id="set-network">
      <div class="card-head"><div class="card-title">下载网络</div><span class="hint">代理与下载源</span></div>
      <div class="setting">
        <div class="info"><b>HTTP(S) 代理</b><span id="network-proxy-hint">${cfg.networkProxy ? `当前已启用：${esc(cfg.networkProxy)}` : '留空 = 直连；支持 http:// 或 https:// 代理，如 http://127.0.0.1:7890'}</span></div>
        <div class="ctrl">
          <input class="field" id="network-proxy" style="min-width:260px" placeholder="http://127.0.0.1:7890" value="${esc(cfg.networkProxy || '')}" spellcheck="false" autocomplete="off">
          <button class="btn sm ghost" id="network-proxy-save">保存代理</button>
        </div>
      </div>
      <div class="setting">
        <div class="info"><b>下载源偏好</b><span>自动：多源测速择优；镜像优先：优先走 BMCLAPI 国内镜像；仅官方：只用官方源（适合海外网络）</span></div>
        <div class="ctrl"><div class="seg" id="seg-dl-source">
          ${[['auto', '自动'], ['mirror', '镜像优先'], ['official', '仅官方']].map(([id, label]) => `<button type="button" data-dl-source="${id}" aria-pressed="${(cfg.downloadSource || 'auto') === id}">${label}</button>`).join('')}
        </div></div>
      </div>
    </section>

    <section class="glass card" id="set-curseforge">
      <div class="card-head"><div class="card-title">CurseForge 在线源</div><span class="hint">有已批准的 API Key 并确认条款后自动启用；Key 加密保存</span></div>
      <div class="setting">
        <div class="info"><b>API Key</b><span>填写后即可搜索 CurseForge 并在导入 CurseForge 整合包时自动下载清单文件；已保存的 Key 不会回显，留空表示保持不变</span></div>
        <div class="ctrl"><input class="field" id="cf-api-key" type="password" style="min-width:300px" placeholder="CurseForge API Key" spellcheck="false" autocomplete="new-password"></div>
      </div>
      <div class="setting">
        <div class="info"><b>API 条款与限流确认</b><span>我确认遵守 CurseForge API 条款、署名要求与限流规则；未勾选时不会发起任何 CurseForge 网络请求</span></div>
        <div class="ctrl"><input type="checkbox" id="cf-terms" ${S.cfStatus?.termsAccepted ? 'checked' : ''}></div>
      </div>
      <div class="setting">
        <div class="info"><b>启用状态</b><span id="cf-status">${S.cfStatus ? (S.cfStatus.configured ? '已启用：可以搜索并下载 CurseForge 资源' : `未启用：${esc(S.cfStatus.reason || '等待配置')}`) : '保存后显示当前状态'}</span></div>
        <div class="ctrl"><button class="btn sm primary" id="cf-save">保存 CurseForge 设置</button></div>
      </div>
    </section>

    <section class="glass card" id="set-game">
      <div class="card-head"><div class="card-title">游戏设置</div><span class="hint">启动参数</span></div>
      <div class="setting">
        <div class="info"><b>窗口大小</b><span>${cfg.width} × ${cfg.height}</span></div>
        <div class="ctrl">
          <input class="field narrow" id="win-w" type="number" min="640" max="3840" step="2" value="${cfg.width}">
          <span class="muted">×</span>
          <input class="field narrow" id="win-h" type="number" min="480" max="2160" step="2" value="${cfg.height}">
        </div>
      </div>
      <div class="setting">
        <div class="info"><b>常用分辨率</b><span>点一下套用</span></div>
        <div class="ctrl"><div class="seg" id="res-seg">
          ${[[854, 480], [1280, 720], [1600, 900], [1920, 1080], [2560, 1440]].map(([w, h]) =>
            `<button data-res="${w}x${h}" aria-pressed="${cfg.width === w && cfg.height === h}">${w}×${h}</button>`).join('')}
        </div></div>
      </div>
      <div class="setting">
        <div class="info"><b>全屏启动</b><span>忽略窗口大小，直接全屏</span></div>
        <div class="ctrl"><button class="switch" id="sw-fullscreen" role="switch" aria-checked="${cfg.fullscreen}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>启动游戏自动切换英文输入法</b><span>游戏窗口聚焦时切英文防 WASD / 空格键位冲突，启动器输入框聚焦或游戏失焦时恢复中文；退出 / 崩溃 / 取消启动 / 启动器退出都会恢复原布局（默认开启）</span></div>
        <div class="ctrl"><button class="switch" id="sw-imefix" role="switch" aria-checked="${cfg.imeFix !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>游戏进程优先级</b><span>启动游戏后自动给 Java 进程设置 CPU 优先级；游戏运行中切换会立即对当前游戏生效，不运行则下次启动生效</span></div>
        <div class="ctrl"><div class="seg" id="seg-game-prio">
          ${[['belowNormal', '低于正常'], ['normal', '正常'], ['aboveNormal', '高于正常'], ['high', '高']].map(([id, label]) =>
            `<button type="button" data-game-priority="${id}" aria-pressed="${curPrio === id}">${label}</button>`).join('')}
        </div></div>
      </div>
      <div class="setting">
        <div class="info"><b>游戏窗口置顶</b><span>游戏窗口出现后保持在最前，不被浏览器 / 聊天窗口遮挡；开关随时可关，关掉后如果游戏正在运行会立即取消置顶</span></div>
        <div class="ctrl"><button class="switch" id="sw-gametop" role="switch" aria-checked="${cfg.gameAlwaysOnTop === true}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>游戏时性能模式</b><span>检测到游戏运行后，自动暂停背景视频、关闭界面模糊与动画，并把资源监控轮询降到 12 秒、状态轮询降到 9 秒；游戏退出后自动恢复正常效果</span></div>
        <div class="ctrl"><button class="switch" id="sw-gameperf" role="switch" aria-checked="${cfg.gamePerfMode !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>启动前自动快照</b><span>每次启动游戏前自动记录当前实例的 mods / config / options.txt 快照，保留最近 ${Number(cfg.autoSnapshotKeep) || 5} 份；装坏模组时可在「模组 → 实例快照」一键回滚</span></div>
        <div class="ctrl"><button class="switch" id="sw-autosnap" role="switch" aria-checked="${cfg.autoSnapshotBeforeLaunch !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>退出游戏后显示会话摘要</b><span>每次退出游戏后弹出本次游玩时长、退出状态、错误日志数、新增截图数和自动备份结果，可直接跳日志或生成求助包</span></div>
        <div class="ctrl"><button class="switch" id="sw-sessionsum" role="switch" aria-checked="${cfg.sessionSummary !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>系统托盘图标</b><span>启动器运行时在任务栏右下角显示 DLW 托盘图标，点一下可重新显示主窗口；关闭开关后不显示</span></div>
        <div class="ctrl"><button class="switch" id="sw-tray" role="switch" aria-checked="${cfg.tray !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>最小化到托盘</b><span>${cfg.tray === false ? '系统托盘图标已关闭，此功能不可用' : '点最小化时隐藏到托盘继续驻留；点右上角 × 仍然是退出启动器（正在运行的游戏不受影响）'}</span></div>
        <div class="ctrl"><button class="switch" id="sw-mintray" role="switch" aria-checked="${!!cfg.minimizeToTray}" ${cfg.tray === false ? 'disabled title="系统托盘图标已关闭"' : ''}></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>开机自启</b><span>登录 Windows 后自动启动 DLW 启动器（写入当前用户的启动项，可随时在这里关掉）</span></div>
        <div class="ctrl"><button class="switch" id="sw-autostart" role="switch" aria-checked="${!!cfg.autoStart}"></button></div>
      </div>
    </section>

    <button type="button" class="glass set-adv-btn" id="set-advanced-toggle" aria-expanded="${!!S.setAdvancedOpen}">
      <span class="sab-main"><b>高级设置</b><span class="hint">JVM 高级 · 版本隔离 · 启动动画 · 关于与更新</span></span>
      <span class="vh-act">${S.setAdvancedOpen ? '收起' : '展开'}</span>
    </button>

    <div class="set-advanced" id="set-advanced" ${S.setAdvancedOpen ? '' : 'hidden'}>
    <section class="glass card" id="set-roots">
      <div class="card-head"><div class="card-title">多游戏根目录</div><span class="hint">已绑定 ${gameRoots.length} 个 · 当前 <span class="mono">${esc(st.root)}</span></span></div>
      <div class="setting">
        <div class="info"><b>切换启动器使用的游戏根目录</b><span>每个根目录各自独立保存版本、存档、模组和配置；切换只改变启动器读写哪个目录，<b>不会移动或删除磁盘上的任何文件</b>。正在运行游戏或安装时不能切换；「默认目录」是启动器自己的 .minecraft，不能移除。</span></div>
        <div class="ctrl">
          <button class="btn sm ghost" id="root-open">打开当前目录</button>
          <button class="btn sm primary" id="root-add">+ 绑定根目录</button>
        </div>
      </div>
      <div class="list root-list">
        ${gameRoots.map((r) => `<div class="row${r.active ? ' active' : ''}">
          <div class="ico ${r.active ? 'green' : 'gray'}"><svg viewBox="0 0 24 24"><path d="M4 6h6l2 2h8v11H4z"/></svg></div>
          <div class="grow">
            <div class="name">${esc(r.name)} ${r.active ? '<span class="chip current">当前</span>' : ''}${r.isDefault ? '<span class="chip">默认</span>' : ''}${r.exists ? '' : '<span class="chip conflict">目录不存在</span>'}</div>
            <div class="meta"><span class="mono" style="word-break:break-all">${esc(r.path)}</span></div>
          </div>
          <div class="acts">
            ${r.active ? '' : `<button class="btn sm ghost" data-root-switch="${esc(r.id)}" ${rootChangeBlocked || !r.exists ? 'disabled' : ''} title="${!r.exists ? '目录不存在，无法切换' : rootChangeBlocked ? '游戏运行或还有后台任务时不能切换根目录' : '切换到这个根目录'}">切换</button>`}
            ${r.isDefault ? '' : `<button class="btn sm danger" data-root-remove="${esc(r.id)}" ${rootChangeBlocked ? 'disabled' : ''} title="${rootChangeBlocked ? '游戏运行或还有后台任务时不能移除根目录' : '只从列表移除，不删除磁盘文件'}">移除</button>`}
          </div>
        </div>`).join('')}
      </div>
    </section>

    <section class="glass card" id="set-jvm">
      <div class="card-head"><div class="card-title">JVM 高级</div><span class="hint">按当前版本生效 · ${esc(jvmVid || '未选择版本')}</span></div>
      <div class="setting">
        <div class="info"><b>GC 预设</b><span>默认跟随 Java 自动选择；G1GC 优化使用 Aikar 风格参数降低卡顿；ZGC 适合大内存（需大于 8G）减少停顿</span></div>
        <div class="ctrl"><div class="seg" id="seg-gc">
          <button data-gc="default" aria-pressed="${gcPreset === 'default'}">默认</button>
          <button data-gc="g1gc" aria-pressed="${gcPreset === 'g1gc'}">G1GC 优化</button>
          <button data-gc="zgc" aria-pressed="${gcPreset === 'zgc'}" ${zgcOk ? '' : `disabled title="需要最大内存大于 8G（8192 MB），当前分配 ${fmtMB(jvmMem)}；可先到内存设置手动调高"`}>ZGC（需 &gt;8G）</button>
        </div></div>
      </div>
      ${(gcPreset === 'zgc' && !zgcOk) ? `<div class="jvm-warn">当前分配内存 ${fmtMB(jvmMem)} 不超过 8G，ZGC 启动时会自动回退默认 GC；把内存调到 8G 以上后生效。</div>` : ''}
      <div class="setting">
        <div class="info"><b>自定义 JVM 参数</b><span>空格或换行分隔，仅对当前版本生效，追加在预设参数之后；不要填 -Xmx / -Xms（由内存设置统一管理）</span></div>
        <textarea class="field" id="jvm-args" rows="3" spellcheck="false" placeholder="-XX:+UseG1GC -XX:MaxGCPauseMillis=200">${esc(jvmCustom)}</textarea>
      </div>
      <div class="setting">
        <div class="info"><b>生效方式</b><span id="jvm-args-hint">${jvmCustom ? `已保存 ${jvmCustom.length} 个字符，保存后下次启动生效` : '未填写自定义参数，只使用上面的 GC 预设'}</span></div>
        <div class="ctrl">
          <button class="btn sm ghost" id="jvm-args-clear" ${jvmCustom ? '' : 'disabled'}>清空</button>
          <button class="btn sm primary" id="jvm-args-save">保存参数</button>
        </div>
      </div>
    </section>

    <section class="glass card" id="set-isolation">
      <div class="card-head"><div class="card-title">版本隔离</div><span class="hint">${st.instance?.isolation ? '当前：每个版本用独立实例目录' : '当前：所有版本共享根目录'}</span></div>
      <div class="setting">
        <div class="info">
          <b>每个版本独立的 mods / 存档 / 配置</b>
          <span>开启隔离后，原有资源留在根目录，可手动迁移。当前版本目录：<span class="mono">${esc(st.instance?.dir ?? st.root)}</span></span>
        </div>
        <div class="ctrl">
          <button class="btn sm ghost" id="migrate-root" ${st.instance?.isolation ? '' : 'disabled'}>复制根目录资源进来</button>
          <button class="switch" id="sw-isolation" role="switch" aria-checked="${cfg.isolation !== false}"></button>
        </div>
      </div>
    </section>

    <section class="glass card" id="set-splash">
      <div class="card-head"><div class="card-title">启动动画</div><span class="hint">桌面正中透明浮窗，只显示 DLW logo</span></div>
      <div class="setting">
        <div class="info"><b>显示启动 Splash</b><span>淡入 + 轻放大，辉光跟随个性化主题色；点击可跳过，低配机（&lt;4GB 内存或 ≤2 核）自动跳过</span></div>
        <div class="ctrl"><button class="switch" id="sw-splash" role="switch" aria-checked="${cfg.splash !== false}"></button></div>
      </div>
    </section>

    <section class="glass card" id="set-update">
      <div class="card-head">
        <div class="card-title">关于与更新</div>
        <span class="hint">当前版本 <span class="mono">v${esc(curAppVer)}</span>${upInstalled ? ' · 安装版（支持自动替换）' : upPackaged ? ' · 免安装版（支持自动替换）' : ' · 开发模式（可检查/下载，替换需安装版 exe）'}</span>
      </div>
      <div class="setting">
        <div class="info">
          <b>检查更新</b>
          <span id="update-status">${esc(uStatus)}</span>
          ${uErr ? `<span id="update-error" style="color:#ff7b7b;word-break:break-all">${esc(uErr)}</span>` : ''}
        </div>
        <div class="ctrl">
          <button class="btn sm ghost" id="update-check" ${uBusy ? 'disabled' : ''}>${uBusy === 'check' ? '检查中…' : '检查更新'}</button>
          ${uck?.hasUpdate && !uCanApply ? `<button class="btn sm primary" id="update-download" ${uBusy ? 'disabled' : ''}>${uBusy === 'download' ? '下载中…' : `下载更新包 v${esc(uck.latestVersion)}`}</button>` : ''}
          ${uCanApply ? `<button class="btn sm primary" id="update-apply" ${uBusy ? 'disabled' : ''}>${uBusy === 'apply' ? '正在重启…' : `重启并更新到 v${esc(uPending.version)}`}</button>` : ''}
        </div>
      </div>
      ${uPending ? `<div class="setting"><div class="info"><b>已下载更新包</b><span>v${esc(uPending.version)} · <span class="mono">${esc(uPending.file)}</span></span></div></div>` : ''}
      ${uLast ? `<div class="setting"><div class="info"><b>上次更新结果</b><span style="color:${uLast.ok ? 'inherit' : '#ff7b7b'};word-break:break-all">${uLast.ok ? '成功' : '失败'}：${esc(uLast.message)}${uLast.at ? `（${esc(uLast.at)}）` : ''}</span></div></div>` : ''}
    </section>
    </div>

  </div>`
}

  return { pageSettings }
}
