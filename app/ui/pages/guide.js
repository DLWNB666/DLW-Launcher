/* DLW Launcher · 页面模块：guide（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createGuidePage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, RECOMMENDED, installRecommended, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

const HELP_FAQ = [
  ['第一次用启动器，怎么开始？', `打开「下载 → 在线下载」，点最上面的「按推荐安装」（${RECOMMENDED.label}），或自己选正式版 + Fabric 加载器再点安装；装好后回主页点「启动游戏」。启动器会自动检测本机 Java，缺失时可在设置里按需下载并绑定，不用另外手动安装。`],
  ['需要自己装 Java 吗？', '不需要手动装。启动器会检测本机 Java；启动所需 Java 缺失时，可在「设置 → Java 设置」按需下载并绑定，检测到合适版本会直接自动匹配。也可以在「设置 → Java 设置 → 本机 Java」里管理本机已装的 Java，或给某个版本单独绑定。'],
  ['模组装了为什么没生效？', '模组必须匹配当前 MC 版本和加载器；原版不加载 mods 里的 jar。装完要重启游戏，并到「模组 → 模组」确认开关是启用状态。'],
  ['光影怎么开？', 'Fabric / Quilt 需要 Iris，Forge / NeoForge 需要 Oculus（推荐配置里可以一键装）。把光影 zip 导入「模组 → 光影」后点选启用，一次只生效一个。'],
  ['材质包怎么用？', '在「模组 → 材质包」导入 zip 后打开开关，会写入 options.txt；游戏开着时修改，需要重启游戏才生效。'],
  ['微软正版怎么登录？', '主页点「微软登录」，按弹窗提示在浏览器打开链接并输入设备码；登录令牌只加密保存在本机，不会写进配置文件。'],
  ['这个版本支持离线账户吗？', '不支持。这个版本只提供 Microsoft 正版账户登录，不提供离线账户；单人游戏也使用已登录的 Microsoft 正版账户启动。'],
  ['整合包怎么导入？', '「模组 → 整合包 → 导入整合包」选 .zip 或 .mrpack，等进度走完后点「应用到实例」；也可以直接把整合包文件拖进启动器窗口。'],
  ['关了启动器，游戏会跟着关吗？', '不会，游戏独立运行。想停游戏在主页点「停止游戏」，会先弹窗确认防误触；启动器里的「停止游戏」同样不会误杀正在保存的进度。'],
  ['版本隔离是什么意思？', '默认开启：每个版本有独立的 mods / 存档 / 配置，互不污染。关掉只是切换成共用目录显示，原来隔离目录里的文件不会丢。'],
  ['内存分多少合适？', '默认自动分配（按系统内存与可用内存计算，封顶 8 GB）。玩大型整合包可在「设置 → 内存设置」关掉自动分配后手动调到 4–8 GB，不要超过本机物理内存。'],
  ['游戏崩溃了怎么办？', '非正常退出会自动分析日志并弹出可能原因；也可以到「目录与日志」看日志、点「分析崩溃」或「生成求助包」（自动隐藏 token / 邮箱 / 用户名路径），crash-reports 文件夹里有完整报告。'],
]

function pageGuide() {
  const cur = currentVersion()
  const ld = cur?.loader || 'vanilla'
  const ready = !!cur && isModLoader(ld)
  const forgeLike = ld === 'forge' || ld === 'neoforge'
  const perfMods = forgeLike ? ['Embeddium', 'FerriteCore', 'ImmediatelyFast', 'Oculus'] : ['Sodium', 'Lithium', 'FerriteCore', 'ImmediatelyFast', 'Iris']
  const state = !cur
    ? { title: '还没有安装版本', chip: '未安装', desc: '先在「下载 → 在线下载」安装一个游戏版本；新手推荐正式版 + Fabric，游戏本体和加载器会一起装好。', btn: '<button class="btn sm primary" data-guide-nav="download-remote">去下载页安装</button>' }
    : !ready
      ? { title: '原版已经装好，可以启动玩了', desc: `当前 ${cur.id} 是原版，直接回主页就能启动游戏；想让模组和光影生效，可以给这个版本补装加载器，会直接复用已装好的原版文件，不会重新下载本体。`, btn: '<button class="btn sm primary" data-go="home">去主页启动</button><button class="btn sm ghost" data-guide-nav="install-loader">去装加载器</button>' }
      : { title: '已经弄好，可以玩了！', desc: `当前 ${cur.id} 已装好 ${loaderName[ld] ?? ld} 加载器，直接回主页点「启动游戏」就行。想更流畅可以顺手装推荐优化，不装也能玩。`, btn: '<button class="btn sm primary" data-go="home">去主页启动</button><button class="btn sm ghost" data-guide-nav="mods">装推荐优化</button>' }
  const modsOn = (S.st.mods ?? []).filter((m) => m.enabled).length
  const javaRes = cur ? resolveJavaForUi(cur) : null
  const javaLabel = javaRes
    ? (javaRes.ok ? (javaRes.label || `Java ${javaRes.need} 已就绪`) : `缺 Java ${javaRes.need} · 需下载或绑定`)
    : (S.st.java?.ready ? 'Java 已就绪' : '未检测到 Java')
  const javaReady = javaRes ? javaRes.ok : !!S.st.java?.ready
  const beginnerOn = S.st.config.beginnerMode !== false
  const hasContent = (S.st.modpacks?.length ?? 0) > 0 || (S.st.mods ?? []).length > 0 || (S.st.assets?.shader ?? []).length > 0 || (S.st.assets?.pack ?? []).length > 0
  const checks = [
    { done: (S.st.versions?.length ?? 0) > 0, label: '安装至少一个游戏版本', hint: `下载 → 在线下载，点「按推荐安装」（${RECOMMENDED.label}）`, act: '<button class="btn sm ghost" data-guide-nav="download-remote">去下载</button>' },
    { done: javaReady, label: 'Java 就绪', hint: '按版本自动检测本机 Java，缺失时可在设置页按需下载并绑定', act: '<button class="btn sm ghost" data-guide-nav="settings-java">去设置</button>' },
    { done: !!cur && isModLoader(ld), label: '当前版本带模组加载器', hint: '原版也能玩；想装模组和光影才需要 Fabric / Forge / Quilt / NeoForge', act: '<button class="btn sm ghost" data-guide-nav="install-loader">去装加载器</button>' },
    { done: hasContent, label: '装过至少一个模组 / 光影 / 材质 / 整合包', hint: '模组页顶部可以一键安装推荐优化', act: '<button class="btn sm ghost" data-guide-nav="mods">去模组页</button>' },
    { done: (S.st.stats ?? []).length > 0, label: '成功启动过一次游戏', hint: '回主页点「启动游戏」，看到主菜单即算完成；启动耗时和游玩时长会记到游玩统计里', act: '<button class="btn sm ghost" data-go="home">去主页</button>' },
  ]
  const doneCount = checks.filter((c) => c.done).length
  return `
  <div class="page guide-page">
    <div class="page-head">
      <h1>新手教程</h1><span class="sub">从安装到启动 · 配置好会提示你开玩</span>
      <div class="right"><label class="guide-switch" title="开启后主页显示新手提示条；教程页的完成度清单和帮助中心始终可看"><span>新手模式</span><button class="switch" id="sw-beginner" role="switch" aria-checked="${beginnerOn}"></button></label><button class="btn sm ghost" id="guide-replay">重新播放引导</button></div>
    </div>

    <section class="glass card">
      <div class="card-head"><div class="card-title">当前进度</div><span class="hint">${cur ? esc(cur.id) : '还没有安装版本'}</span></div>
      ${cur ? `
      <div class="guide-ready ${ready ? 'ok' : ''}">
        <div class="gr-ico">${ready ? '✓' : '▶'}</div>
        <div class="gr-main">
          <div class="gr-title">${esc(state.title)}</div>
          <div class="gr-desc">${esc(state.desc)}</div>
          <div class="guide-ready-tags">
            <span class="chip">版本 ${esc(cur.id)}</span>
            <span class="chip">${esc(loaderName[ld] ?? ld)}</span>
            <span class="chip">${esc(javaLabel)}</span>
            ${modsOn ? `<span class="chip">已启用模组 ${modsOn} 个</span>` : ''}
          </div>
        </div>
        <div class="gr-acts">${state.btn}</div>
      </div>` : `<div class="guide-block">
        <h4>${esc(state.title)} <span class="chip warn">${esc(state.chip)}</span></h4>
        <div class="guide-list">${esc(state.desc)}</div>
        <div class="guide-shortcut-row">${state.btn}<button class="btn sm ghost" data-guide-nav="settings-java">查看 Java 设置</button></div>
      </div>`}
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">完成度清单 <span class="small">${doneCount} / ${checks.length}</span></div><span class="hint">${doneCount === checks.length ? '全部完成，可以直接开玩了' : '五项都打勾就可以直接开玩'}</span></div>
      <div class="guide-check">
        ${checks.map((c) => `<div class="gc-item ${c.done ? 'done' : ''}">
          <span class="gc-mark">${c.done ? '✓' : '○'}</span>
          <div class="gc-main"><b>${esc(c.label)}</b><span>${esc(c.hint)}</span></div>
          ${c.done ? '<span class="chip current">已完成</span>' : c.act}
        </div>`).join('')}
      </div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">四步开玩</div><span class="hint">顺序完成即可进入游戏</span></div>
      <div class="guide-cards">
        <div class="guide-card">
          <div class="gcd"><b>① 安装版本和加载器</b><span class="chip">下载</span></div>
          <span>进入「下载 → 在线下载」，点最上面的「按推荐安装」（${esc(RECOMMENDED.label)}），本体和加载器一次装好；也可以自己选正式版，再选一起安装的加载器。</span>
          <button class="guide-search" data-guide-nav="download-remote">去下载页 →</button>
        </div>
        <div class="guide-card">
          <div class="gcd"><b>② 装优化和模组</b><span class="chip">模组</span></div>
          <span>模组页顶部可以「一键安装全部推荐」，也可以去「在线资源」自己搜。装完自动生效，重复或冲突的模组会自动跳过。</span>
          <button class="guide-search" data-guide-nav="mods">去模组页 →</button>
        </div>
        <div class="guide-card">
          <div class="gcd"><b>③ 存档和联机</b><span class="chip">联机</span></div>
          <span>「存档」页可以备份、还原和扫描导入本机存档；「联机」页添加服务器地址后点「进入」，启动游戏会自动连过去。</span>
          <button class="guide-search" data-go="multiplayer">打开联机 →</button>
        </div>
        <div class="guide-card">
          <div class="gcd"><b>④ 启动游戏</b><span class="chip">主页</span></div>
          <span>都准备好后回到「主页」点「启动游戏」。启动器会自动检测并匹配 Java，缺失时按需下载绑定；启动前体检会提示 Java、内存、模组前置等问题。</span>
          <button class="guide-search" data-go="home">打开主页 →</button>
        </div>
      </div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">版本和加载器怎么选</div><span class="hint">新手记住「正式版 + Fabric」</span></div>
      <div class="guide-block">
        <div class="guide-list">
          <b>原版：</b>只装游戏本体，不能装模组和光影，材质包可以用。<br>
          <b>Fabric：</b>轻量、更新快，优化模组首选，新手推荐；光影加载器用 Iris。<br>
          <b>Quilt：</b>从 Fabric 分出来的加载器，大多数 Fabric 模组可以通用。<br>
          <b>Forge：</b>老牌加载器，大型模组和整合包多；光影加载器用 Oculus。<br>
          <b>NeoForge：</b>较新的 Forge 分支，适合新版本模组和部分新整合包。<br>
          <b>版本隔离：</b>默认开启，每个版本拥有独立的 mods / 存档 / 配置，升级或测试其他版本不会互相污染。
        </div>
      </div>
      <div class="guide-note">不确定选什么就选 <b>正式版 + Fabric</b>。下载页的「版本怎么选？」里也有同一份说明。</div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">模组、光影和材质包</div><span class="hint">装之前先看加载器和版本是否匹配</span></div>
      <div class="guide-block">
        <h4>模组</h4>
        <div class="guide-list">模组必须和当前 MC 版本、加载器匹配。在「模组 → 在线资源」搜索安装，缺失的前置会自动补全；不兼容的结果会标出原因并禁止安装。装完后可在「模组 → 模组」里开关或删除。</div>
      </div>
      <div class="guide-block">
        <h4>推荐优化 <span class="chip">${forgeLike ? 'Forge / NeoForge' : 'Fabric / Quilt'}</span></h4>
        <div class="guide-list">性能优化优先装：${forgeLike ? 'Embeddium 替代 Sodium，Oculus 提供光影支持' : 'Sodium 提升渲染帧率，Lithium 优化逻辑'}；FerriteCore 降低内存占用，ImmediatelyFast 优化界面和实体渲染。</div>
        <div class="guide-tags">${perfMods.map((n) => `<span class="chip">${esc(n)}</span>`).join('')}</div>
        <button class="guide-search" data-guide-nav="mods">去模组页一键安装推荐 →</button>
      </div>
      <div class="guide-block">
        <h4>光影</h4>
        <div class="guide-list">光影需要先有 Iris（Fabric / Quilt）或 Oculus（Forge / NeoForge）。可以在推荐配置里一键装好，也可以到「在线资源」把类型切到「光影」搜索；装好后到「模组 → 光影」点选启用，一次只生效一个。</div>
      </div>
      <div class="guide-block">
        <h4>材质包</h4>
        <div class="guide-list">材质包原版也能用。在「模组 → 材质包」里打开开关会写入 options.txt；游戏运行中修改开关，需要重启游戏才生效。</div>
      </div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">账户与皮肤</div><span class="hint">正版服需要微软账户</span></div>
      <div class="guide-list">
        <b>微软账户：</b>这个版本只支持 Microsoft 正版账户登录；点「微软登录」后按弹窗提示打开浏览器并输入代码。<br>
        <b>切换账户：</b>点主页叠放的当前账号卡片，打开右侧抽屉后点选账户（或「点击切换」），下次启动生效。<br>
        <b>更换皮肤：</b>支持本地 PNG（64×64 或 64×32，小于 2MB），也可以输入正版玩家名拉取皮肤预览；微软正版账户的皮肤会同步到游戏内。
      </div>
      <div class="guide-shortcut-row"><button class="btn sm ghost" data-guide-nav="accounts">查看主页账户</button></div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">Java、内存和启动设置</div><span class="hint">改完即时保存</span></div>
      <div class="guide-block">
        <h4>Java</h4>
        <div class="guide-list">设置里的 Java 固定按游戏版本自动匹配，不能关闭。启动器会检测本机 Java；缺失时在设置页按需下载并绑定，只补当前已装版本需要的 Java，不预置整套运行时。需要指定其它 Java 时，点击 Java 叠卡展开查看，或展开「本机 Java」管理路径和位数。</div>
      </div>
      <div class="guide-block">
        <h4>内存</h4>
        <div class="guide-list">默认自动分配内存（系统内存 60%，上限 8 GB）。玩大型整合包时可以关闭「自动分配内存」，再拖动滑块手动调大；不要超过系统实际可用内存。</div>
      </div>
      <div class="guide-block">
        <h4>窗口与启动</h4>
        <div class="guide-list">窗口大小、常用分辨率、全屏、启动动画和自动切换英文输入法都在「设置」里，修改后立即保存。版本隔离的资源也可以通过「复制根目录资源进来」手动迁移。</div>
      </div>
      <div class="guide-shortcut-row">
        <button class="btn sm ghost" data-guide-nav="settings-java">打开 Java 设置</button>
        <button class="btn sm ghost" data-guide-nav="settings-memory">打开内存设置</button>
      </div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">存档、联机和出问题怎么办</div><span class="hint">排错入口都在这一块</span></div>
      <div class="guide-block">
        <h4>存档</h4>
        <div class="guide-list">「存档」页每行点「备份」会打包成 zip；「还原」会覆盖同名存档，建议先关闭游戏。页面右上角还能一键检测并导入本机官方启动器、DLW、PCL / HMCL 等常见目录里的存档。</div>
      </div>
      <div class="guide-block">
        <h4>联机</h4>
        <div class="guide-list">「联机」页添加服务器地址（不写端口默认 25565），在服务器行点「进入」启动时会自动连接。进入服务器需要版本一致；正版验证服务器还要求使用 Microsoft 正版账户登录。</div>
      </div>
      <div class="guide-block">
        <h4>出问题</h4>
        <div class="guide-list">启动前体检会先拦下明显问题；启动失败或崩溃后会自动分析最近的日志和崩溃报告。也可以到侧栏「目录与日志」→「查看」打开日志页，用「仅错误」筛选、点「分析崩溃」或「生成求助包」。求助包会自动隐藏 token、邮箱和用户名路径，还能勾选隐藏服务器 IP。</div>
      </div>
      <div class="guide-note">快捷键：按 <b>Ctrl + K</b> 打开命令面板，可以快速切换页面、启动游戏或刷新状态。</div>
      <div class="guide-shortcut-row">
        <button class="btn sm ghost" data-go="saves">打开存档页</button>
        <button class="btn sm ghost" data-guide-nav="logs">打开日志页</button>
      </div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">帮助中心 <span class="small">${HELP_FAQ.length} 条常见问题</span></div><span class="hint">点开看答案</span></div>
      <div class="help-list">
        ${HELP_FAQ.map(([q, a], i) => `<details class="help-item"><summary><span class="help-idx">${String(i + 1).padStart(2, '0')}</span><b>${esc(q)}</b></summary><div class="help-ans">${esc(a)}</div></details>`).join('')}
      </div>
    </section>
  </div>`
}

  return { HELP_FAQ, pageGuide }
}
