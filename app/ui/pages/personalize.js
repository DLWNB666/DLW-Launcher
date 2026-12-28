/* DLW Launcher · 页面模块：personalize（按页拆分自 ui.js，渲染/页面逻辑，共享上下文由 ui.js 注入） */
export function createPersonalizePage(h) {
  const { S, api, K, $, $$, esc, fmtMB, fmtSize, fmtDate, fmtDateTime, fmtNum, loaderName, FIX_ACTIONS, ISSUE_LEVEL_LABEL, issuesHtml, MC_LANGUAGES, langLabel, setUiLang, translateDom, MOD_LOADERS, isModLoader, GUIDE_VERSION, bgFileUrl, NAV, SKIN_PARTS, SKIN_PX, toast, modal, flashFixTarget, openModsOnlineSearch, openIrisInstall, showIssueModal, openLoaderInstallForCurrent, guideLoader, markGuideSeen, openTutorial, applyTheme, bgStillFallback, applyBackground, captureBgPoster, refreshState, currentAccount, avatarHtml, currentVersion, currentMcVersion, resolveJavaForUi, recGroupsForLoader, defaultRecSel, recSelectedKeys, recSelectedTitles, ensureMr, curLoaderKey, mrEffectiveLoader, hitCompatIssues, nav, jumpFromEl, renderNav, renderStatusbar, elapsedText, renderDock, skinFigure, startSkinLoop, skinModalHtml, importAssets, importPack, classifyDroppedFiles, handleDroppedFiles, setupDropImport, applyPack, matchesLoader, pickLoader, recResultSummaryHtml, showRecResult, recQuickInstall, installWithLoader, offerSwitchVersion, install, confirmDelete, launch, doLaunch, stopGame, loadRemote, loadCommands, cmdFilter, closePalette, paintPalette, execUiResult, runPaletteIdx, openPalette, togglePalette, paintInstallHud, render } = h

  const THEMES = [
    { id: 'clear', name: '通透质感', desc: '0px 零模糊，近乎无底色，六档中最通透' },
    { id: 'crystal', name: '水晶玻璃', desc: '3px 轻模糊，透亮折射，透明度次之' },
    { id: 'liquid', name: '液态玻璃', desc: '6px 中模糊 + 158% 饱和，半透水感' },
    { id: 'haze', name: '雾面玻璃', desc: '9px 重模糊，乳雾遮罩逐级加厚' },
    { id: 'frost', name: '冰霜磨砂', desc: '12px 重模糊 + 冰晶高光，仍透出背景' },
    { id: 'solid', name: '磨砂纯色', desc: '零模糊全不透明，六档中最厚实' },
  ]

function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l)
  const f = (n) => {
    const k = (n + h / 30) % 12
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * c).toString(16).padStart(2, '0')
  }
  return ('#' + f(0) + f(8) + f(4)).toUpperCase()
}

function hexToHue(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return 0
  const num = parseInt(m[1], 16)
  const r = ((num >> 16) & 255) / 255, g = ((num >> 8) & 255) / 255, b = (num & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  if (!d) return 0
  const h = max === r ? ((g - b) / d + (g < b ? 6 : 0)) : max === g ? ((b - r) / d + 2) : ((r - g) / d + 4)
  return Math.round(h * 60) % 360
}

// 24 色环：每 15° 一档，固定饱和度/亮度，跟主色调保持同一风格
const HUE24 = Array.from({ length: 24 }, (_, i) => {
  const hue = i * 15
  return { index: i, hue, hex: hslToHex(hue, 0.74, 0.56) }
})
// 背景颜色 12 色环：拉开色相与饱和度的可区分色盘（与 kernel 的 BG_COLOR_PALETTE 保持一致）
const BG_PALETTE_HEXES = ['#F29592','#F5BB8E','#F4DE85','#BFE486','#84DC9B','#85E0D4','#84C5F0','#95A7EF','#B59EEB','#DEA1E8','#EDA1CF','#EF9FB1']
const BG_PALETTE_HUES = [2, 26, 48, 84, 136, 172, 204, 228, 258, 292, 324, 346]
const BG_HUES = BG_PALETTE_HEXES.map((hex, i) => ({ index: i, hue: BG_PALETTE_HUES[i], hex }))
const BG_COLOR_DEFAULT = '#84C5F0'
function nearestHueIndex(hex, count = 24) {
  const step = 360 / count
  return Math.round(hexToHue(hex) / step) % count
}
function nearestPaletteHueIndex(hex, palette) {
  const h = hexToHue(hex)
  let best = 0, bestDist = Infinity
  for (let i = 0; i < palette.length; i++) {
    const diff = Math.abs(((h - palette[i].hue + 540) % 360) - 180)
    if (diff < bestDist) { bestDist = diff; best = i }
  }
  return best
}

function pagePersonalize() {
  const cfg = S.st.config
  const layoutMode = cfg.layoutMode === 'simple' ? 'simple' : 'rich'
  const mode = cfg.mode === 'light' ? 'light' : 'dark'
  const brightness = Number.isFinite(Number(cfg.brightness))
    ? Math.max(0, Math.min(100, Math.round(Number(cfg.brightness))))
    : (mode === 'light' ? 100 : 0)
  const accentHex = String(cfg.accent || '#3CB8E2').toUpperCase()
  const priority = cfg.themePriority === 'brightness' ? 'brightness' : 'color'
  const accentFlow = cfg.accentFlow === 'trbl' || cfg.accentFlow === 'full' ? cfg.accentFlow : 'tlbr'
  const accentFlowHint = accentFlow === 'full'
    ? '全色系覆盖，不递减'
    : accentFlow === 'trbl'
      ? '右上→左下递减，右上角有主色'
      : '左上→右下递减，左上角有主色'
  const ringIdx = nearestHueIndex(cfg.accent)
  const ringHandleDeg = ringIdx * 15
  const bgColorHex = /^#[0-9a-f]{6}$/i.test(String(cfg.bgColor || '')) ? String(cfg.bgColor).toUpperCase() : BG_COLOR_DEFAULT
  const bgRingIdx = nearestPaletteHueIndex(bgColorHex, BG_HUES)
  const bgHandleDeg = bgRingIdx * 30
  const ringGradient = `conic-gradient(from -7.5deg, ${HUE24.map((c, i) => `${c.hex} ${i * 15}deg ${(i + 1) * 15}deg`).join(', ')})`
  const bgRingGradient = `conic-gradient(from -15deg, ${BG_HUES.map((c, i) => `${c.hex} ${i * 30}deg ${(i + 1) * 30}deg`).join(', ')})`
  const bg = S.st.background ?? { type: 'default', requestedType: 'default', hasImage: false, hasVideo: false, hasPoster: false }
  const bgType = bg.type || 'default'
  const isVideoBg = bgType === 'video'
  const bgMissing = (bg.requestedType === 'image' && !bg.hasImage) || (bg.requestedType === 'video' && !bg.hasVideo)
  const bgSummary = bgMissing
    ? `原背景文件已丢失，已回退为${bgType === 'default' ? '内置默认背景' : '可用背景'}`
    : bgType === 'image'
      ? `当前：自定义图片${bg.image ? ` · ${bg.image}` : ''}`
      : bgType === 'video'
        ? `当前：自定义视频${bg.video ? ` · ${bg.video}` : ''}${bg.hasPoster ? ' · 静态封面已就绪' : (cfg.bgMotion === false ? ' · 性能模式（降级静态图）' : ' · 静态封面生成中')}`
        : `当前：内置背景色 ${esc(bgColorHex)} · 明暗 ${brightness}% · ${priority === 'brightness' ? '明暗优先' : '背景色优先'} + DLW logo`
  return `
  <div class="page">
    <div class="page-head">
      <h1>个性化</h1><span class="sub">即时生效并写入配置</span>
      <div class="right"><button class="btn sm ghost" id="reset-look" title="还原为初始外观（只重置外观）">恢复默认外观</button></div>
    </div>

    <section class="glass card hm-layout-setting" id="set-layout-mode">
      <div class="setting">
        <div class="info">
          <b>界面布局</b>
          <span>简洁版只保留核心启动块，繁华版显示完整主页信息；切换立即生效，不重置主题、账户和教程进度</span>
        </div>
        <div class="ctrl">
          <div class="seg" id="seg-layout-mode" role="group" aria-label="主页布局模式">
            <button type="button" data-v="simple" aria-pressed="${layoutMode === 'simple'}" title="只保留 3D 皮肤、当前版本、启动按钮和左下叠卡">简洁版</button>
            <button type="button" data-v="rich" aria-pressed="${layoutMode === 'rich'}" title="完整主页：已安装版本、场景准备、最近联机、资源监控、预设皮肤与账号卡">繁华版</button>
          </div>
        </div>
      </div>
    </section>

    <section class="glass card">
      <div class="card-head">
        <div class="card-title">主题外观</div>
      </div>
      <div class="theme-adjust-row" id="adjust-brightness">
        <div class="info">
          <div class="theme-adjust-head">
            <b>明暗调节</b>
            <div class="seg theme-priority-seg" id="theme-priority" role="group" aria-label="底色调节优先级">
              <button type="button" data-priority="color" aria-pressed="${priority === 'color'}">背景色优先</button>
              <button type="button" data-priority="brightness" aria-pressed="${priority === 'brightness'}">明暗优先</button>
            </div>
          </div>
          <span>${priority === 'brightness'
            ? '明暗优先 · 滑块决定底色深浅，12 色环为底色叠加一层同色相淡染'
            : '背景色优先 · 12 色环决定色相，明暗滑块只调节该色的深浅'}</span>
        </div>
        <div class="ctrl"><div class="mode-slider">
          <span class="mode-end">暗色</span>
          <input type="range" id="brightness-range" min="0" max="100" step="1" value="${brightness}" aria-label="明暗模式" style="--pct:${brightness}%">
          <span class="mode-end">亮色</span>
          <output id="brightness-value" for="brightness-range">${brightness}%</output>
        </div></div>
      </div>
      <div class="theme-adjust-row" id="adjust-bgcolor">
        <div class="info"><b>背景颜色 · 12 色环</b><span>选择背景色相（12 色清晰可区分），再配合上方明暗滑块调节深浅</span></div>
        <div class="ctrl"><div class="hue-wheel hue-wheel-12" id="bg-hue-wheel" role="slider" tabindex="0" aria-label="背景颜色 12 色环" aria-valuemin="0" aria-valuemax="11" aria-valuenow="${bgRingIdx}" aria-valuetext="${esc(bgColorHex)}" style="background:${bgRingGradient}">
          <div class="hue-wheel-center">
            <i class="hue-wheel-dot" id="bg-hue-dot" style="background:${esc(bgColorHex)}"></i>
            <span id="bg-hue-value">${esc(bgColorHex)}</span>
          </div>
          <div class="hue-wheel-handle" id="bg-hue-handle" style="transform: rotate(${bgHandleDeg}deg) translateY(-55px)"></div>
        </div></div>
      </div>
      <div class="theme-cards">
        ${THEMES.map((t) => `
          <button class="theme-card" data-theme="${t.id}" aria-pressed="${cfg.theme === t.id}">
            <div class="theme-preview ${t.id}"></div>
            <b>${t.name}</b><span>${t.desc}</span>
          </button>`).join('')}
      </div>
      <div class="setting theme-accent-setting">
        <div class="info"><b>主色调 · 24 色环</b><span>点击或拖动 24 个色块调整强调色（按钮、高亮、选中态）；渗色方向：${accentFlowHint}</span></div>
        <div class="ctrl accent-ctrl">
          <div class="accent-flow-box">
            <span class="accent-flow-cap">渗色方向</span>
            <div class="seg accent-flow-seg" id="accent-flow" role="group" aria-label="主色调渗色方向">
              <button type="button" data-flow="tlbr" aria-pressed="${accentFlow === 'tlbr'}" title="左上角有主色，向右下角逐渐递减">左上→右下</button>
              <button type="button" data-flow="trbl" aria-pressed="${accentFlow === 'trbl'}" title="右上角有主色，向左下角逐渐递减">右上→左下</button>
              <button type="button" data-flow="full" aria-pressed="${accentFlow === 'full'}" title="不递减，全色系均匀覆盖">全色系</button>
            </div>
          </div>
          <div class="hue-wheel hue-wheel-24" id="hue-wheel" role="slider" tabindex="0" aria-label="主色调 24 色环" aria-valuemin="0" aria-valuemax="23" aria-valuenow="${ringIdx}" aria-valuetext="${esc(accentHex)}" aria-disabled="false" style="background:${ringGradient}">
            <div class="hue-wheel-center">
              <i class="hue-wheel-dot" id="hue-dot" style="background:${esc(accentHex)}"></i>
              <span id="hue-value">${esc(accentHex)}</span>
            </div>
            <div class="hue-wheel-handle" id="hue-handle" style="transform: rotate(${ringHandleDeg}deg) translateY(-55px)"></div>
          </div>
        </div>
      </div>
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">背景</div><span class="hint">图片 / 视频 · 切换即时生效</span></div>
      <div class="setting">
        <div class="info"><b>背景来源</b><span id="bg-summary">${esc(bgSummary)}</span></div>
        <div class="ctrl"><div class="seg" id="seg-bgtype">
          <button data-bgt="default" aria-pressed="${bgType === 'default'}">内置默认</button>
          <button data-bgt="image" aria-pressed="${bgType === 'image'}" ${bg.hasImage ? '' : 'disabled'}>图片</button>
          <button data-bgt="video" aria-pressed="${bgType === 'video'}" ${bg.hasVideo ? '' : 'disabled'}>视频</button>
        </div></div>
      </div>
      <div class="setting">
        <div class="info">
          <b>自定义素材</b>
          <span>图片：${bg.hasImage ? esc(bg.image) : '未选择'}（jpg / png / webp / gif / bmp，≤30MB）</span>
          <span>视频：${bg.hasVideo ? esc(bg.video) : '未选择'}（mp4 / webm / mov，≤300MB）${bg.hasVideo ? (bg.hasPoster ? ' · 已生成静态封面' : ' · 无封面时降级内置灰底 logo') : ''}</span>
        </div>
        <div class="ctrl bg-ctrl">
          <button class="btn sm" id="bg-pick-image">选择图片…</button>
          <button class="btn sm" id="bg-pick-video">选择视频…</button>
          <button class="btn sm ghost" id="bg-reset" ${bg.hasImage || bg.hasVideo || bg.hasPoster || bgType !== 'default' ? '' : 'disabled'}>清除自定义</button>
        </div>
      </div>
      ${isVideoBg ? `
      <div class="setting">
        <div class="info"><b>视频静音</b><span>背景视频默认静音播放；若系统拦截有声自动播放，会自动保持静音</span></div>
        <div class="ctrl"><button class="switch" id="sw-bgmute" role="switch" aria-checked="${cfg.bgMuted !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>视频循环</b><span>视频播放到结尾后自动重播</span></div>
        <div class="ctrl"><button class="switch" id="sw-bgloop" role="switch" aria-checked="${cfg.bgLoop !== false}"></button></div>
      </div>
      <div class="setting">
        <div class="info"><b>性能模式</b><span>暂停视频背景解码，改用静态图（自定义视频优先用自动封面，其次自定义图片 / 内置灰底 logo）</span></div>
        <div class="ctrl"><button class="switch" id="sw-bgperf" role="switch" aria-checked="${cfg.bgMotion === false}"></button></div>
      </div>` : `<div class="hint" style="padding-top:8px">选择「视频」作为背景后，可设置静音、循环和性能模式。</div>`}
    </section>

    <section class="glass card">
      <div class="card-head"><div class="card-title">界面</div></div>
      <div class="setting">
        <div class="info"><b>圆角风格</b><span>卡片、按钮、控件的圆角</span></div>
        <div class="ctrl"><div class="seg" id="seg-radius">
          <button data-v="sharp" aria-pressed="${cfg.radius === 'sharp'}">直角</button>
          <button data-v="standard" aria-pressed="${cfg.radius === 'standard'}">标准</button>
          <button data-v="large" aria-pressed="${cfg.radius === 'large'}">大圆角</button>
        </div></div>
      </div>
      <div class="setting">
        <div class="info"><b>界面字体大小</b><span>小 / 标准 / 大</span></div>
        <div class="ctrl"><div class="seg" id="seg-fs">
          <button data-v="small" aria-pressed="${cfg.fontScale === 'small'}">小</button>
          <button data-v="normal" aria-pressed="${cfg.fontScale === 'normal'}">标准</button>
          <button data-v="large" aria-pressed="${cfg.fontScale === 'large'}">大</button>
        </div></div>
      </div>
      <div class="setting">
        <div class="info"><b>侧栏宽度</b><span>左侧导航宽度</span></div>
        <div class="ctrl"><div class="seg" id="seg-sidebar">
          <button data-v="narrow" aria-pressed="${cfg.sidebar === 'narrow'}">窄</button>
          <button data-v="standard" aria-pressed="${cfg.sidebar === 'standard'}">标准</button>
          <button data-v="wide" aria-pressed="${cfg.sidebar === 'wide'}">宽</button>
        </div></div>
      </div>
      <div class="setting">
        <div class="info"><b>标题栏高度</b><span>顶部拖动条高度</span></div>
        <div class="ctrl"><div class="seg" id="seg-titlebar">
          <button data-v="compact" aria-pressed="${cfg.titlebar === 'compact'}">紧凑</button>
          <button data-v="standard" aria-pressed="${cfg.titlebar === 'standard'}">标准</button>
          <button data-v="loose" aria-pressed="${cfg.titlebar === 'loose'}">宽松</button>
        </div></div>
      </div>
    </section>

    <section class="glass card" id="set-theme-pack">
      <div class="card-head"><div class="card-title">主题包</div><span class="hint">JSON · 只含外观配置，不含自定义背景素材</span></div>
      <div class="setting">
        <div class="info"><b>导出 / 导入主题包</b><span>把当前主色、背景色、明暗、玻璃质感、圆角、字号、侧栏与标题栏导出成一个 JSON 文件分享给朋友；导入后立即套用，可用右上角「恢复默认外观」还原。自定义背景图片 / 视频不会被打包进主题包。</span></div>
        <div class="ctrl">
          <button type="button" class="btn sm ghost" id="theme-export">导出主题包</button>
          <button type="button" class="btn sm primary" id="theme-import">导入主题包</button>
        </div>
      </div>
    </section>
  </div>`
}

  return { hslToHex, hexToHue, HUE24, BG_HUES, nearestHueIndex, pagePersonalize }
}
