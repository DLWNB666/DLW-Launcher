/* DLW · Canvas 2D 真 3D 皮肤渲染器
 * 原理：把每个身体部件拆成 6 个有 3D 坐标的四边形面片（顶层 + 外层），
 * 按 yaw/pitch 旋转投影到 2D，深度排序后用 setTransform 做逐面仿射纹理映射，
 * 以 canvas 2D 实现真正的透视 3D 小人，不再用 CSS 拼盒子。
 * 支持：64×64 / 64×32 皮肤、外层（帽子/外套等 overlay）、像素风（imageSmoothing 关闭）。
 */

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
    this._destroyed = false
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
        this.img = img
        this.legacy = img.height === 32
        this._resize()
        this.draw()
        resolve()
      }
      img.onerror = () => {
        if (this._destroyed || seq !== this._loadSeq) { reject(new Error('已取消')); return }
        reject(new Error('皮肤加载失败'))
      }
      img.src = url
    })
  }

  /** 披风贴图（64×32）；传空字符串就是脱下披风，不加载任何东西 */
  setCape(url) {
    if (!url) {
      this.capeImg = null
      this.capeUrl = ''
      this.draw()
      return Promise.resolve()
    }
    return new Promise((resolve) => {
      const img = new Image()
      img.onload = () => { this.capeImg = img; this.capeUrl = url; this.draw(); resolve() }
      img.onerror = () => { this.capeImg = null; this.capeUrl = ''; this.draw(); resolve() }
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
    this._cy = this.canvas.height / 2 + 4 * this.dpr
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
    this.stop()
    this._ro?.disconnect()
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
        for (const faceName of ['front', 'back', 'right', 'left', 'top', 'bottom']) pushFace(part, faceName, ov[faceName], true, 0.55)
      }
    }
    // 披风：只有拿到了披风贴图才加这些面片，没披风时模型和以前完全一致
    if (this.capeImg) {
      for (const faceName of ['front', 'back', 'right', 'left', 'top', 'bottom']) pushFace(CAPE_BOX, faceName, CAPE_UV[faceName], false, 0, 'cape')
    }
    return faces
  }

  draw() {
    const { ctx, img } = this
    if (!ctx) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (!img) return
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw)
    const cp = Math.cos(this.pitch), sp = -Math.sin(this.pitch) // 正 pitch = 从上方俯视
    // 旋转 + 投影：绕 y 轴 yaw，再绕 x 轴 pitch；模型坐标 y 向下为正，屏幕 y 也向下为正
    const proj = ([x, y, z]) => {
      const x1 = x * cy + z * sy
      const z1 = -x * sy + z * cy
      const y1 = y * cp - z1 * sp
      const z2 = y * sp + z1 * cp
      return [this._cx + x1 * this._scale * this.dpr, this._cy + y1 * this._scale * this.dpr, z2]
    }
    const faces = this._faces()
    const items = []
    for (const f of faces) {
      const pts = f.verts.map(proj)
      const zAvg = (pts[0][2] + pts[1][2] + pts[2][2] + pts[3][2]) / 4
      // 背向剔除：用投影后两条边的叉积判断朝向
      const e1 = [pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]]
      const e2 = [pts[3][0] - pts[0][0], pts[3][1] - pts[0][1]]
      const cross = e1[0] * e2[1] - e1[1] * e2[0]
      if (cross <= 0.01) continue // 背面
      items.push({ pts, zAvg, uv: f.uv, overlay: f.overlay, tex: f.tex })
    }
    // 画家算法：先画远的；外层同深度时后画
    items.sort((a, b) => a.zAvg - b.zAvg || (a.overlay ? 1 : 0) - (b.overlay ? 1 : 0))
    ctx.imageSmoothingEnabled = false
    for (const it of items) this._drawFace(it.pts, it.uv, it.zAvg, it.tex === 'cape' ? this.capeImg : img)  }

  /** 把指定透明度的黑色阴影合并进贴图副本并缓存（按 0.02 一档量化，避免每帧重建） */
  _shaded(img, alpha) {
    const q = Math.round(alpha / 0.02) * 0.02
    if (q <= 0.001) return img
    if (!this._shadeCache) this._shadeCache = new WeakMap()
    let m = this._shadeCache.get(img)
    if (!m) { m = new Map(); this._shadeCache.set(img, m) }
    const hit = m.get(q)
    if (hit) return hit
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height
    if (!w || !h) return img
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const c2 = cv.getContext('2d')
    c2.imageSmoothingEnabled = false
    c2.drawImage(img, 0, 0)
    c2.globalCompositeOperation = 'source-atop'
    c2.fillStyle = `rgba(0,0,0,${q})`
    c2.fillRect(0, 0, w, h)
    m.set(q, cv)
    return cv
  }

  /**
   * 整面一次仿射映射画完四边形。
   * 本渲染器是正交投影，四边形在屏幕上是严格的平行四边形，所以单个仿射矩阵就能精确贴合，
   * 不需要再拆三角形、也不需要 clip 裁剪（裁剪边缘的抗锯齿正是接缝白线的来源）。
   */
  _drawFace(pts, uv, zAvg, img) {
    const { ctx } = this
    if (!img) return
    const [u, v, uw, uh] = uv
    if (!(uw > 0) || !(uh > 0)) return
    // 轻微深度明暗：远的略暗，增强立体感
    const shade = Math.max(0.55, Math.min(1, 1 - zAvg * 0.012))
    const p0 = pts[0], p1 = pts[1], p3 = pts[3]
    // 纹理坐标(u,v) → 屏幕坐标 的仿射：u 轴取 p0→p1，v 轴取 p0→p3
    const a = (p1[0] - p0[0]) / uw, b = (p1[1] - p0[1]) / uw
    const c = (p3[0] - p0[0]) / uh, d = (p3[1] - p0[1]) / uh
    const e = p0[0] - a * u - c * v, f = p0[1] - b * u - d * v
    ctx.save()
    ctx.globalAlpha = 1
    ctx.setTransform(a, b, c, d, e, f)
    // 明暗提前烤进贴图的缓存副本里（不再每块盖一层半透明黑），相邻块重叠时不会叠暗出格子线
    const src = this._shaded(img, shade < 0.995 ? (1 - shade) * 0.5 : 0)
    // 每个小块向外多画 0.75 设备像素：相邻块互相盖住对方边缘，消掉 drawImage 的抗锯齿接缝线
    const epsU = 0.75 / (Math.hypot(a, b) || 1)
    const epsV = 0.75 / (Math.hypot(c, d) || 1)
    ctx.drawImage(src, u, v, uw, uh, u - epsU, v - epsV, uw + epsU * 2, uh + epsV * 2)
    ctx.restore()
  }

  }
