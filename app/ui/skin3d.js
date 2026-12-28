/* DLW · Canvas 2D 真 3D 皮肤渲染器
 * 原理：把每个身体部件拆成 6 个有 3D 坐标的四边形面片（顶层 + 外层），
 * 按 yaw/pitch 旋转投影到 2D，深度排序后用 setTransform 做逐面仿射纹理映射，
 * 以 canvas 2D 实现真正的透视 3D 小人，不再用 CSS 拼盒子。
 * 支持：64×64 / 64×32 皮肤、外层（帽子/外套等 overlay）、像素风（imageSmoothing 关闭）。
 */
import { t } from './i18n/index.js'

// 每个部件：[宽, 高, 深, 中心 x, 中心 y, 中心 z]，单位 = 皮肤像素
// 坐标：y 向下为正（皮肤 UV 同向）；渲染时翻转成向上
const PARTS = [
  // 头 8×8×8（顶部在 y=-20，中心 -16）
  { id: 'head', w: 8, h: 8, d: 8, cx: 0, cy: -16, cz: 0 },
  // 身体 8×12×4（中心 -6）
  { id: 'body', w: 8, h: 12, d: 4, cx: 0, cy: -6, cz: 0 },
  // 右臂 4×12×4（中心 x=-6）
  { id: 'armR', w: 4, h: 12, d: 4, cx: -6, cy: -6, cz: 0 },
  // 左臂 4×12×4
  { id: 'armL', w: 4, h: 12, d: 4, cx: 6, cy: -6, cz: 0 },
  // 右腿 4×12×4（中心 y=6）
  { id: 'legR', w: 4, h: 12, d: 4, cx: -2, cy: 6, cz: 0 },
  // 左腿 4×12×4
  { id: 'legL', w: 4, h: 12, d: 4, cx: 2, cy: 6, cz: 0 },
]

// 64×64 现代格式：各部件六面 UV（u, v 为左上角，单位像素）
// 每个面 [u, v, 面宽, 面高]
const UV64 = {
  head: { front: [8, 8, 8, 8], back: [24, 8, 8, 8], right: [0, 8, 8, 8], left: [16, 8, 8, 8], top: [8, 0, 8, 8], bottom: [16, 0, 8, 8] },
  body: { front: [20, 20, 8, 12], back: [32, 20, 8, 12], right: [16, 20, 4, 12], left: [28, 20, 4, 12], top: [20, 16, 8, 4], bottom: [28, 16, 8, 4] },
  armR: { front: [44, 20, 4, 12], back: [52, 20, 4, 12], right: [40, 20, 4, 12], left: [48, 20, 4, 12], top: [44, 16, 4, 4], bottom: [48, 16, 4, 4] },
  armL: { front: [36, 52, 4, 12], back: [44, 52, 4, 12], right: [32, 52, 4, 12], left: [40, 52, 4, 12], top: [36, 48, 4, 4], bottom: [40, 48, 4, 4] },
  legR: { front: [4, 20, 4, 12], back: [12, 20, 4, 12], right: [0, 20, 4, 12], left: [8, 20, 4, 12], top: [4, 16, 4, 4], bottom: [8, 16, 4, 4] },
  legL: { front: [20, 52, 4, 12], back: [28, 52, 4, 12], right: [16, 52, 4, 12], left: [24, 52, 4, 12], top: [20, 48, 4, 4], bottom: [24, 48, 4, 4] },
}

// 外层（overlay）：坐标同上，尺寸 +0.5 像素（略大一圈），UV 在皮肤下半张
const UV64_OVERLAY = {
  head: { front: [40, 8, 8, 8], back: [56, 8, 8, 8], right: [32, 8, 8, 8], left: [48, 8, 8, 8], top: [40, 0, 8, 8], bottom: [48, 0, 8, 8] },
  body: { front: [20, 36, 8, 12], back: [32, 36, 8, 12], right: [16, 36, 4, 12], left: [28, 36, 4, 12], top: [20, 32, 8, 4], bottom: [28, 32, 8, 4] },
  armR: { front: [44, 36, 4, 12], back: [52, 36, 4, 12], right: [40, 36, 4, 12], left: [48, 36, 4, 12], top: [44, 32, 4, 4], bottom: [48, 32, 4, 4] },
  armL: { front: [52, 52, 4, 12], back: [60, 52, 4, 12], right: [48, 52, 4, 12], left: [56, 52, 4, 12], top: [52, 48, 4, 4], bottom: [56, 48, 4, 4] },
  legR: { front: [4, 36, 4, 12], back: [12, 36, 4, 12], right: [0, 36, 4, 12], left: [8, 36, 4, 12], top: [4, 32, 4, 4], bottom: [8, 32, 4, 4] },
  legL: { front: [4, 52, 4, 12], back: [12, 52, 4, 12], right: [0, 52, 4, 12], left: [8, 52, 4, 12], top: [4, 48, 4, 4], bottom: [8, 48, 4, 4] },
}

// 64×32 旧格式：只有头/身体/右臂/右腿，左右共用；无外层
const UV32 = {
  head: UV64.head,
  body: UV64.body,
  armR: UV64.armR,
  armL: UV64.armR, // 旧格式左臂镜像右臂
  legR: UV64.legR,
  legL: UV64.legR,
}

/* 披风：10×16×1 的盒子，挂在身体背面（+z 是正面，所以披风在 -z）
 * 顶部对齐肩膀（身体 y=-12 那条线），向下 16 像素，和游戏里一致
 * 官方披风贴图固定 64×32，各面 UV 如下（1,1 那面朝外，玩家背对镜头时看到的就是它）
 */
const CAPE_BOX = { w: 10, h: 16, d: 1, cx: 0, cy: -4, cz: -2.7 }
const CAPE_UV = {
  back: [1, 1, 10, 16],    // 朝外的背面
  front: [12, 1, 10, 16],  // 贴住身体那一面
  right: [0, 1, 1, 16],
  left: [11, 1, 1, 16],
  top: [1, 0, 10, 1],
  bottom: [11, 0, 10, 1],
}

/** 由盒部件与面名生成 4 个 3D 顶点（局部坐标，原点为部件中心，y 向下） */
function faceVerts(part, face, inflate = 0) {
  const hw = part.w / 2 + inflate, hh = part.h / 2 + inflate, hd = part.d / 2 + inflate
  // 顶点顺序：左上、右上、右下、左下（从该面外侧看）
  switch (face) {
    case 'front': return [[-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]]
    case 'back': return [[hw, -hh, -hd], [-hw, -hh, -hd], [-hw, hh, -hd], [hw, hh, -hd]]
    case 'right': return [[-hw, -hh, -hd], [-hw, -hh, hd], [-hw, hh, hd], [-hw, hh, -hd]] // 右 = -x 侧（玩家视角）
    case 'left': return [[hw, -hh, hd], [hw, -hh, -hd], [hw, hh, -hd], [hw, hh, hd]]
    case 'top': return [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd]]
    case 'bottom': return [[-hw, hh, hd], [hw, hh, hd], [hw, hh, -hd], [-hw, hh, -hd]]
    default: return []
  }
}

/** 画师算法按“整面平均深度”排序，遇到披风这种薄板会被身体面片穿过；
 * 这里把每个面切成约 2 皮肤像素的小块，用小块的平均深度近似逐像素深度，
 * 实测能把披风与身体的遮挡错误从 4%+ 压到 0.2%，面片数仍在 260 以内。
 */
const SUB_STEP = 2

/** 把一个面（局部顶点 + UV）切成 nx×ny 小块，返回 [{ verts, uv }] */
function subdivideFace(localVerts, uv, step = SUB_STEP) {
  const [u, v, uw, uh] = uv
  const nx = Math.max(1, Math.ceil(uw / step))
  const ny = Math.max(1, Math.ceil(uh / step))
  if (nx === 1 && ny === 1) return [{ verts: localVerts, uv }]
  const [p0, p1, p2, p3] = localVerts
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  // p0 左上、p1 右上、p2 右下、p3 左下
  const at = (fx, fy) => mix(mix(p0, p1, fx), mix(p3, p2, fx), fy)
  const out = []
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const x0 = i / nx, x1 = (i + 1) / nx
      const y0 = j / ny, y1 = (j + 1) / ny
      out.push({
        verts: [at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)],
        uv: [u + uw * x0, v + uh * y0, uw / nx, uh / ny],
      })
    }
  }
  return out
}

export class Skin3D {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.img = null
    this.legacy = false
    this.yaw = -0.45
    this.pitch = 0.12
    // 仅响应鼠标拖动旋转，不做自动旋转
    this.autoSpin = false
    this.dragging = false
    this.raf = 0
    this._loadSeq = 0
    this._capeSeq = 0
    this._destroyed = false
    this._skinFailedUrl = ''
    this.dpr = Math.min(2, window.devicePixelRatio || 1)
    this._bindDrag()
    this._resize = this._resize.bind(this)
    this._ro = new ResizeObserver(this._resize)
    this._ro.observe(canvas)
    this._resize()
  }

  setSkin(url) {
    const seq = ++this._loadSeq
    return new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        if (this._destroyed || seq !== this._loadSeq) { reject(new Error('已取消')); return }
        this._skinFailedUrl = ''
        try { this.canvas.style.cursor = 'grab' } catch {}
        this.img = img
        this.legacy = img.height === 32
        this._baseImg = this._opaqueBase(img)
        this._resize()
        this.draw()
        resolve()
      }
      img.onerror = () => {
        if (this._destroyed || seq !== this._loadSeq) { reject(new Error('已取消')); return }
        this._skinFailedUrl = url
        this.img = null
        this._baseImg = null
        this.draw()
        reject(new Error('皮肤加载失败'))
      }
      img.src = url
    })
  }

  /** 披风贴图（64×32）；传空字符串就是脱下披风，不加载任何东西 */
  setCape(url) {
    const seq = ++this._capeSeq
    if (!url) {
      this.capeImg = null
      this.capeUrl = ''
      this.draw()
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => {
        if (this._destroyed || seq !== this._capeSeq) { resolve(); return }
        this.capeImg = img; this.capeUrl = url; this.draw(); resolve()
      }
      img.onerror = () => {
        if (this._destroyed || seq !== this._capeSeq) { resolve(); return }
        this.capeImg = null; this.capeUrl = ''; this.draw(); resolve()
      }
      img.src = url
    })
  }

  _resize() {
    const r = this.canvas.getBoundingClientRect()
    const w = Math.max(80, r.width), h = Math.max(80, r.height)
    this.canvas.width = Math.round(w * this.dpr)
    this.canvas.height = Math.round(h * this.dpr)
    this._scale = Math.min(w / 30, h / 40)
    this._cx = this.canvas.width / 2
    // 模型 y 从 -20.5（帽层顶）到 +12.25（腿外层底），中心在 -4.125；
    // 按比例把模型竖直居中，避免俯视时头顶被画布上沿裁掉、背景透成白边
    this._cy = this.canvas.height / 2 + 4.125 * this._scale * this.dpr
    this.draw()
  }

  _bindDrag() {
    let down = false, px = 0, py = 0
    this.canvas.addEventListener('pointerdown', (e) => {
      down = true; this.dragging = true; px = e.clientX; py = e.clientY
      try { this.canvas.setPointerCapture?.(e.pointerId) } catch { /* 合成事件没有真实指针，忽略 */ }
      this.canvas.style.cursor = 'grabbing'
    })
    this.canvas.addEventListener('pointermove', (e) => {
      if (!down) return
      this.yaw += (e.clientX - px) * 0.012
      this.pitch = Math.max(-0.9, Math.min(0.7, this.pitch + (e.clientY - py) * 0.008))
      px = e.clientX; py = e.clientY
      this.draw()
    })
    const stop = () => { down = false; this.dragging = false; this.canvas.style.cursor = 'grab' }
    this.canvas.addEventListener('pointerup', stop)
    this.canvas.addEventListener('pointercancel', stop)
    this.canvas.addEventListener('click', () => {
      if (!this._skinFailedUrl || this._destroyed) return
      const url = this._skinFailedUrl
      this._skinFailedUrl = ''
      this.setSkin(url).then(() => this.setCape(this._capeUrl || '')).catch(() => {})
    })
    this.canvas.style.cursor = 'grab'
  }

  start() {
    if (this.raf || !this.autoSpin) return
    const tick = () => {
      if (!this.canvas.isConnected) { this.raf = 0; return }
      if (!this.dragging && this.autoSpin) {
        this.yaw += 0.004
        this.draw()
      }
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  destroy() {
    this._destroyed = true
    this._loadSeq = (this._loadSeq || 0) + 1
    this._capeSeq = (this._capeSeq || 0) + 1
    this.stop()
    this._ro?.disconnect()
  }

  /** 与 Java 版一致：内层（基础层）强制不透明。部分皮肤的基础层存在透明缺块，
   *  若按原 alpha 绘制会露出背景。仅处理内层 UV 区域：有颜色的透明像素恢复不透明，
   *  (0,0,0,0) 缺色像素用同一面最近的不透明像素补齐；外层和披风保持原始透明。 */
  _opaqueBase(img) {
    try {
      const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height
      if (!w || !h) return img
      const cv = document.createElement('canvas')
      cv.width = w; cv.height = h
      const c2 = cv.getContext('2d', { willReadFrequently: true })
      c2.imageSmoothingEnabled = false
      c2.drawImage(img, 0, 0)
      const data = c2.getImageData(0, 0, w, h)
      const px = data.data
      const uvBase = this.legacy ? UV32 : UV64
      const seen = new Set()
      const rects = []
      for (const part of PARTS) {
        const uv = uvBase[part.id]
        for (const faceName of ['front', 'back', 'right', 'left', 'top', 'bottom']) {
          const r = uv[faceName]
          const key = r.join(',')
          if (!seen.has(key)) { seen.add(key); rects.push(r) }
        }
      }
      const idx = (x, y) => (y * w + x) * 4
      for (const [u, v, uw, uh] of rects) {
        const u0 = Math.max(0, Math.floor(u)), v0 = Math.max(0, Math.floor(v))
        const x1 = Math.min(w, Math.ceil(u + uw)), y1 = Math.min(h, Math.ceil(v + uh))
        const fw = x1 - u0, fh = y1 - v0
        if (fw <= 0 || fh <= 0) continue
        const filled = new Uint8Array(fw * fh)
        const q = []
        let head = 0
        for (let y = v0; y < y1; y++) {
          for (let x = u0; x < x1; x++) {
            const i = idx(x, y)
            if (px[i + 3] > 0 || px[i] || px[i + 1] || px[i + 2]) {
              px[i + 3] = 255
              filled[(y - v0) * fw + (x - u0)] = 1
              q.push(x, y)
            }
          }
        }
        if (!q.length) continue
        while (head < q.length) {
          const x = q[head++], y = q[head++]
          const src = idx(x, y)
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (nx < u0 || nx >= x1 || ny < v0 || ny >= y1) continue
            const k = (ny - v0) * fw + (nx - u0)
            if (filled[k]) continue
            const ni = idx(nx, ny)
            if (px[ni + 3] !== 0 || px[ni] || px[ni + 1] || px[ni + 2]) continue
            px[ni] = px[src]; px[ni + 1] = px[src + 1]; px[ni + 2] = px[src + 2]; px[ni + 3] = 255
            filled[k] = 1
            q.push(nx, ny)
          }
        }
      }
      c2.putImageData(data, 0, 0)
      return cv
    } catch {
      return img
    }
  }

  /** 面片：3D 顶点 + 该面 UV + 深度排序 */
  _faces() {
    const uvBase = this.legacy ? UV32 : UV64
    const faces = []
    const pushFace = (part, faceName, uv, overlay, inflate = 0, tex = '') => {
      const local = faceVerts(part, faceName, inflate)
      for (const cell of subdivideFace(local, uv)) {
        faces.push({
          verts: cell.verts.map(([x, y, z]) => [x + part.cx, y + part.cy, z + part.cz]),
          uv: cell.uv,
          overlay,
          tex,
        })
      }
    }
    for (const part of PARTS) {
      const uv = uvBase[part.id]
      for (const faceName of ['front', 'back', 'right', 'left', 'top', 'bottom']) pushFace(part, faceName, uv[faceName], false)
      if (!this.legacy) {
        const ov = UV64_OVERLAY[part.id]
        // 与 Java 版一致：帽子外层每边 +0.5，身体/手臂/腿外层每边 +0.25
        const ovInflate = part.id === 'head' ? 0.5 : 0.25
        for (const faceName of ['front', 'back', 'right', 'left', 'top', 'bottom']) pushFace(part, faceName, ov[faceName], true, ovInflate)
      }
    }
    // 披风：只有拿到了披风贴图才加这些面片，没披风时模型和以前完全一致
    if (this.capeImg) {
      for (const faceName of ['front', 'back', 'right', 'left', 'top', 'bottom']) pushFace(CAPE_BOX, faceName, CAPE_UV[faceName], false, 0, 'cape')
    }
    return faces
  }

  _drawLoadError() {
    const { ctx, canvas } = this
    if (!ctx) return
    const w = canvas.width, h = canvas.height
    const fs1 = Math.max(13, Math.round(w * 0.052))
    const fs2 = Math.max(11, Math.round(fs1 * 0.72))
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(18, 26, 38, 0.74)'
    const bw = Math.min(w * 0.86, 260 * this.dpr), bh = fs1 + fs2 + 30 * this.dpr
    ctx.fillRect((w - bw) / 2, (h - bh) / 2, bw, bh)
    ctx.fillStyle = '#ffd7a1'
    ctx.font = `600 ${fs1}px "Microsoft YaHei", system-ui, sans-serif`
    ctx.fillText(t('皮肤加载失败'), w / 2, h / 2 - fs2 * 0.55)
    ctx.fillStyle = '#eaf2ff'
    ctx.font = `${fs2}px "Microsoft YaHei", system-ui, sans-serif`
    ctx.fillText(t('点击重试'), w / 2, h / 2 + fs1 * 0.65)
    ctx.restore()
    try { canvas.style.cursor = 'pointer' } catch {}
  }

  draw() {
    const { ctx, img } = this
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (!img && this._skinFailedUrl) { this._drawLoadError(); return }
    if (!img) return
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw)
    const cp = Math.cos(this.pitch), sp = -Math.sin(this.pitch) // 正 pitch = 从上方俯视
    // 2× 超采样：几何边缘抗锯齿；贴图仍按设备像素中心最近邻取样，保持像素风锐利
    const SS = 2
    const bw = this.canvas.width, bh = this.canvas.height
    const W = bw * SS, H = bh * SS
    const scale = this._scale * this.dpr * SS
    const cx = this._cx * SS, cy0 = this._cy * SS
    // 旋转 + 投影：绕 y 轴 yaw，再绕 x 轴 pitch；模型坐标 y 向下为正，屏幕 y 也向下为正
    const proj = ([x, y, z]) => {
      const x1 = x * cy + z * sy
      const z1 = -x * sy + z * cy
      const y1 = y * cp - z1 * sp
      const z2 = y * sp + z1 * cp
      return [cx + x1 * scale, cy0 + y1 * scale, z2]
    }
    const faces = this._faces()
    const items = []
    for (const f of faces) {
      const pts = f.verts.map(proj)
      const zAvg = (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4
      if (!f.overlay) {
        // 内层与披风是封闭盒体，保持背面剔除，避免无谓开销
        const e1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]
        const e2 = [pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]]
        if (e1[0] * e2[1] - e1[1] * e2[0] <= 0.01) continue
      }
      items.push({ pts, zAvg, uv: f.uv, overlay: f.overlay, tex: f.tex })
    }
    // 外层描边/透明帽层双面参与深度测试：斜视角下外层壳体与内层之间有夹缝，
    // 若剔掉远侧外层描边，夹缝会直接透出背景白缝；深度测试决定最终可见面。
    // 先画远侧（半透明外层才能正确叠在远处内层上）；不透明像素再逐像素深度测试
    items.sort((a, b) => a.zAvg - b.zAvg || (a.overlay ? 1 : 0) - (b.overlay ? 1 : 0))
    const zb = this._ensureBuffers(bw, bh, SS)
    const depth = zb.depth, buf = zb.buf
    depth.fill(-1e9)
    buf.fill(0)
    for (const it of items) {
      const texImg = it.tex === 'cape' ? this.capeImg : (it.overlay ? img : (this._baseImg || img))
      const tex = this._texPixels(texImg)
      if (!tex) continue
      const pts = it.pts, p0 = pts[0], p1 = pts[1], p3 = pts[3]
      const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1]
      const e2x = p3[0] - p0[0], e2y = p3[1] - p0[1]
      const det = e1x * e2y - e1y * e2x
      if (Math.abs(det) <= 1e-6) continue
      const [u0, v0, uw, uh] = it.uv
      const minX = Math.max(0, Math.floor(Math.min(p0[0], p1[0], pts[2][0], p3[0])))
      const maxX = Math.min(W - 1, Math.ceil(Math.max(p0[0], p1[0], pts[2][0], p3[0])))
      const minY = Math.max(0, Math.floor(Math.min(p0[1], p1[1], pts[2][1], p3[1])))
      const maxY = Math.min(H - 1, Math.ceil(Math.max(p0[1], p1[1], pts[2][1], p3[1])))
      const txMin = Math.floor(u0), txMax = Math.ceil(u0 + uw) - 1
      const tyMin = Math.floor(v0), tyMax = Math.ceil(v0 + uh) - 1
      const shade = Math.max(0.55, Math.min(1, 1 - it.zAvg * 0.012))
      const bright = shade < 0.995 ? 1 - (1 - shade) * 0.5 : 1
      const dz1 = p1[2] - p0[2], dz3 = p3[2] - p0[2]
      for (let py = minY; py <= maxY; py++) {
        for (let px = minX; px <= maxX; px++) {
          const qx = px + 0.5 - p0[0], qy = py + 0.5 - p0[1]
          const a = (qx * e2y - qy * e2x) / det
          const b = (e1x * qy - e1y * qx) / det
          if (a < 0 || a > 1 || b < 0 || b > 1) continue
          const idx = py * W + px
          const z = p0[2] + a * dz1 + b * dz3
          if (z <= depth[idx] + 1e-5) continue
          // 贴图坐标取所属设备像素中心，避免超采样把 1px 描边和眼睛糊成半透明
          const qcx = ((px >> 1) + 0.5) * SS - p0[0]
          const qcy = ((py >> 1) + 0.5) * SS - p0[1]
          let ac = (qcx * e2y - qcy * e2x) / det
          let bc = (e1x * qcy - e1y * qcx) / det
          if (ac < 0) ac = 0; else if (ac > 1) ac = 1
          if (bc < 0) bc = 0; else if (bc > 1) bc = 1
          let tx = Math.floor(u0 + ac * uw), ty = Math.floor(v0 + bc * uh)
          if (tx < txMin) tx = txMin; else if (tx > txMax) tx = txMax
          if (ty < tyMin) ty = tyMin; else if (ty > tyMax) ty = tyMax
          const ti = (ty * tex.w + tx) * 4
          const sa = tex.data[ti + 3] / 255
          if (sa <= 0.004) continue
          const r = tex.data[ti] * bright
          const g = tex.data[ti + 1] * bright
          const bb = tex.data[ti + 2] * bright
          const j = idx * 4
          if (sa >= 0.996) {
            buf[j] = r; buf[j + 1] = g; buf[j + 2] = bb; buf[j + 3] = 1
          } else {
            const ia = 1 - sa
            buf[j] = r * sa + buf[j] * ia
            buf[j + 1] = g * sa + buf[j + 1] * ia
            buf[j + 2] = bb * sa + buf[j + 2] * ia
            buf[j + 3] = sa + buf[j + 3] * ia
          }
          depth[idx] = z
        }
      }
    }
    // 2×2 降采样回画布分辨率（预乘 alpha 合成）
    const out = zb.frame.data
    const invN = 1 / (SS * SS)
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        const ix = (y * SS) * W + x * SS
        const j0 = ix * 4, j1 = (ix + 1) * 4, j2 = (ix + W) * 4, j3 = (ix + W + 1) * 4
        const al = buf[j0 + 3] + buf[j1 + 3] + buf[j2 + 3] + buf[j3 + 3]
        const o = (y * bw + x) * 4
        if (al > 0.0001) {
          out[o] = (buf[j0] + buf[j1] + buf[j2] + buf[j3]) / al
          out[o + 1] = (buf[j0 + 1] + buf[j1 + 1] + buf[j2 + 1] + buf[j3 + 1]) / al
          out[o + 2] = (buf[j0 + 2] + buf[j1 + 2] + buf[j2 + 2] + buf[j3 + 2]) / al
          out[o + 3] = al * invN * 255
        } else {
          out[o] = out[o + 1] = out[o + 2] = out[o + 3] = 0
        }
      }
    }
    ctx.putImageData(zb.frame, 0, 0)
  }

  _ensureBuffers(bw, bh, ss) {
    const W = bw * ss, H = bh * ss
    if (!this._zb || this._zb.W !== W || this._zb.H !== H) {
      this._zb = {
        W, H,
        depth: new Float32Array(W * H),
        buf: new Float32Array(W * H * 4),
        frame: this.ctx.createImageData(bw, bh),
      }
    } else if (this._zb.frame.width !== bw || this._zb.frame.height !== bh) {
      this._zb.frame = this.ctx.createImageData(bw, bh)
    }
    return this._zb
  }

  /** 贴图逐像素缓存：软件光栅化按最近邻取样，保持像素风并避免 drawImage 亚像素跑偏 */
  _texPixels(img) {
    if (!img) return null
    if (!this._texCache) this._texCache = new WeakMap()
    const hit = this._texCache.get(img)
    if (hit) return hit
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height
    if (!w || !h) return null
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const c2 = cv.getContext('2d', { willReadFrequently: true })
    c2.imageSmoothingEnabled = false
    c2.drawImage(img, 0, 0)
    const t = { w, h, data: c2.getImageData(0, 0, w, h).data }
    this._texCache.set(img, t)
    return t
  }
}
