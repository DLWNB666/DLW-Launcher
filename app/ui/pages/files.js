/* DLW Launcher · 页面模块：files（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createFilesPage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

function pageFiles() {
  const st = S.st
  return `
  <div class="page">
    <div class="page-head"><h1>目录与日志</h1><span class="sub">游戏目录 · 运行日志 · 求助包</span></div>
    <section class="glass card">
      <div class="card-head"><div class="card-title">目录与日志</div></div>
      <div class="setting">
        <div class="info"><b>桌面快捷方式</b><span>在桌面生成 DLW 快捷方式，之后双击即可打开启动器（已存在会直接更新）</span></div>
        <div class="ctrl"><button class="btn sm primary" id="create-shortcut">一键创建</button></div>
      </div>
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
