// 由 npm run build 產生，請改原本的 .js。用法：<script src="…" defer></script>，函式在 window.LiquidMetalKit
(() => {
// <liquid-metal>：東西變成立體，液態金屬從底部包上來，再從前面和後面繞過去
// 去背和立體形狀在 CPU 算一次，金屬的距離場、攝影棚和每一格畫面在 GPU 算。沒有相依套件。

const G = 640 // 東西的貼圖有幾格
const S = 0.95 // 貼圖蓋住 [-0.95, 0.95]
const BOX = [1.35, 1.35, 0.75], VOX = [232, 232, 128] // 金屬的距離場：多大、幾格

// ───────────────────────── 金屬
// tint 是金屬本身的顏色，gels 是攝影棚裡的三張色片（大面積、第二色、點綴），film 是薄膜虹彩，split 是邊緣分色
const LOOKS = {
  iris: { tint: [1, 1, 1], gels: [[0.34, 0.24, 0.56], [0.10, 0.42, 0.12], [1.0, 0.45, 0.12]], film: 0.22, split: 0.05 },
  silver: { tint: [0.98, 0.985, 1], gels: [[0.30, 0.31, 0.35], [0.12, 0.13, 0.16], [0.75, 0.78, 0.85]], film: 0, split: 0.012 },
  sky: { tint: [0.93, 0.96, 1], gels: [[0.22, 0.34, 0.62], [0.10, 0.16, 0.34], [1.0, 0.62, 0.72]], film: 0.08, split: 0.03 },
  copper: { tint: [1, 0.66, 0.42], gels: [[0.30, 0.12, 0.06], [0.06, 0.05, 0.06], [1.0, 0.55, 0.2]], film: 0.05, split: 0.02 },
  gold: { tint: [1, 0.80, 0.42], gels: [[0.36, 0.22, 0.07], [0.12, 0.07, 0.02], [1.0, 0.7, 0.3]], film: 0.04, split: 0.02 },
}
const BACKDROPS = ['white', 'black', 'sky', 'none']

// ───────────────────────── 小工具
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
const ctxOf = (c) => c.getContext('2d', { willReadFrequently: true })

/** 同一個 seed 永遠長出同一個形狀 */
function random(seed) {
  let a = (seed * 2654435761) >>> 0 || 1
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ───────────────────────── 距離場
const INF = 1e12
function edt1(f, d, v, z, n) {
  let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF
  for (let q = 1; q < n; q++) {
    let s
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2 } while (s <= z[k] && --k > -1)
    k++; v[k] = q; z[k] = s; z[k + 1] = INF
  }
  for (let q = 0, i = 0; q < n; q++) { while (z[i + 1] < q) i++; const r = v[i]; d[q] = f[r] + (q - r) * (q - r) }
}
function edt(g, w, h) {
  const n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1)
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; edt1(f, d, v, z, h); for (let y = 0; y < h; y++) g[y * w + x] = d[y] }
  for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) f[x] = g[o + x]; edt1(f, d, v, z, w); for (let x = 0; x < w; x++) g[o + x] = d[x] }
}
/** 0..1 的遮罩 → 有正負號的距離，裡面是正的 */
function distance(a, w, h) {
  const out = new Float64Array(w * h), inn = new Float64Array(w * h), sd = new Float32Array(w * h)
  for (let i = 0; i < a.length; i++) {
    const v = a[i]
    if (v >= 1) { inn[i] = INF } else if (v <= 0) { out[i] = INF } else { const d = 0.5 - v; if (d > 0) out[i] = d * d; else inn[i] = d * d }
  }
  edt(out, w, h); edt(inn, w, h)
  for (let i = 0; i < sd.length; i++) sd[i] = Math.sqrt(inn[i]) - Math.sqrt(out[i])
  return sd
}
/** 先長胖 r 再縮回來：凹角被表面張力填圓，尖端保持尖的。液態金屬的蹼就是這樣來的 */
function webbing(a, w, h, r) {
  const grown = distance(a, w, h).map((d) => clamp(d + r + 0.5))
  return distance(grown, w, h).map((d) => clamp(d - r + 0.5))
}
/** 把平面形狀吹成立體：解 ∇²u = -4，√u 就是高度，圓形會剛好變成半球 */
function inflate(a, w, h, sd = distance(a, w, h)) {
  const levels = [[a, w, h]]
  while (Math.min(levels.at(-1)[1], levels.at(-1)[2]) > 60) {
    const [m, W, H] = levels.at(-1), W2 = W >> 1, H2 = H >> 1, o = new Float32Array(W2 * H2)
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = y * 2 * W + x * 2; o[y * W2 + x] = (m[i] + m[i + 1] + m[i + W] + m[i + W + 1]) / 4 }
    levels.push([o, W2, H2])
  }
  let u = null, pw = 0, ph = 0
  for (let l = levels.length - 1; l >= 0; l--) {
    const [m, W, H] = levels[l], s = 2 ** l, rhs = 4 * s * s, n = new Float32Array(W * H)
    if (u) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x] > 0.5) n[y * W + x] = u[Math.min(ph - 1, y >> 1) * pw + Math.min(pw - 1, x >> 1)]
    const sweeps = l === levels.length - 1 ? 400 : l ? 60 : 36, om = l === levels.length - 1 ? 1.9 : 1.75
    // 最細的一層：邊緣在兩個格子中間的哪裡，照真的位置算，不然反光會一節一節的
    const slot = l ? null : new Int32Array(W * H), arm = [0]
    if (!l) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (m[i] <= 0.5) continue; const t = [i - 1, i + 1, i - W, i + W].map((j) => (m[j] > 0.5 ? 1 : clamp(cross(sd, i, j), 0.2, 1))); if (Math.min(...t) < 1) { slot[i] = arm.length; const [L, R, T, B] = t; arm.push(2 / (L * (L + R)), 2 / (R * (L + R)), 2 / (T * (T + B)), 2 / (B * (T + B)), 2 / (L * R) + 2 / (T * B)) } }
    for (let k = 0; k < sweeps; k++) for (let c = 0; c < 2; c++) for (let y = 1; y < H - 1; y++) for (let x = 1 + ((y + c) & 1); x < W - 1; x += 2) {
      const i = y * W + x
      if (m[i] <= 0.5) continue
      const s = slot && slot[i]
      if (s) n[i] += 1.2 * ((n[i - 1] * arm[s] + n[i + 1] * arm[s + 1] + n[i - W] * arm[s + 2] + n[i + W] * arm[s + 3] + 4) / arm[s + 4] - n[i])
      else n[i] += om * ((n[i - 1] + n[i + 1] + n[i - W] + n[i + W] + rhs) / 4 - n[i])
    }
    u = n; pw = W; ph = H
  }
  return u
}

/** 從裡面的 i 走到外面的 j，走多遠會碰到邊 */
const cross = (sd, i, j) => { const a = Math.max(sd[i], 1e-3), b = Math.min(sd[j], -1e-3); return a / (a - b) }

function blur(a, w, h, r, times = 2) {
  let src = Float32Array.from(a), dst = new Float32Array(w * h); r = Math.max(1, Math.round(r))
  for (let k = 0; k < times; k++) for (const [n, m, sx, sy] of [[h, w, 1, w], [w, h, w, 1]]) {
    for (let j = 0; j < n; j++) {
      const o = j * sy; let sum = src[o] * (r + 1)
      for (let i = 0; i < r; i++) sum += src[o + Math.min(m - 1, i) * sx]
      for (let i = 0; i < m; i++) { sum += src[o + Math.min(m - 1, i + r) * sx] - src[o + Math.max(0, i - r - 1) * sx]; dst[o + i * sx] = sum / (2 * r + 1) }
    }
    [src, dst] = [dst, src]
  }
  return src
}

// ───────────────────────── 輪廓
/** 每一塊的外輪廓，順時針，大的在前。比最大塊的 least 倍還小的不算 */
function contours(sd, w, h, least = 0.12) {
  const label = new Int32Array(w * h), stack = [], parts = []; let id = 0
  for (let i = 0; i < sd.length; i++) if (sd[i] > 0 && !label[i]) {
    id++; let n = 0; stack.push(i); label[i] = id
    while (stack.length) { const j = stack.pop(), x = j % w; n++; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < sd.length && sd[k] > 0 && !label[k]) { label[k] = id; stack.push(k) } }
    parts.push([n, id, i])
  }
  parts.sort((a, b) => b[0] - a[0]); return parts.filter(([n]) => n >= parts[0][0] * least).map(([, best, start]) => trace(label, w, h, best, start))
}

function trace(label, w, h, best, start) {
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], pts = [], sx = start % w, sy = (start / w) | 0
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === best
  let x = sx, y = sy, dir = 7
  for (let n = 0; n < 40000; n++) {
    pts.push([x, y]); let k = (dir + 6) % 8, i = 0
    for (; i < 8; i++, k = (k + 1) % 8) if (inside(x + D[k][0], y + D[k][1])) break
    if (i === 8) break
    dir = k; x += D[k][0]; y += D[k][1]
    if (x === sx && y === sy) break
  }
  const N = pts.length, R = 6
  return pts.map((_, i) => { let a = 0, b = 0; for (let j = -R; j <= R; j++) { const p = pts[(i + j + N * 2) % N]; a += p[0]; b += p[1] } return [a / (2 * R + 1), b / (2 * R + 1)] })
}

/** 太小的洞補起來，不然看起來像破掉 */
function fillHoles(a, w, h, least) {
  const seen = new Uint8Array(w * h), stack = []
  for (let s = 0; s < a.length; s++) if (a[s] <= 0.5 && !seen[s]) {
    const all = []; stack.push(s); seen[s] = 1
    while (stack.length) { const j = stack.pop(), x = j % w; all.push(j); for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < a.length && a[k] <= 0.5 && !seen[k]) { seen[k] = 1; stack.push(k) } }
    if (all.length < least) for (const j of all) { a[j] = 1; if (a[j + 1] > 0.5) a[j + 1] = 1; if (a[j - 1] > 0.5) a[j - 1] = 1; if (a[j + w] > 0.5) a[j + w] = 1; if (a[j - w] > 0.5) a[j - w] = 1 }
  }
}

// ───────────────────────── 去背
const lab = (r, g, b) => { const f = (v) => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92 }, k = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 0.138); r = f(r); g = f(g); b = f(b); const x = k((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = k(0.2126 * r + 0.7152 * g + 0.0722 * b), z = k((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)] }
/** 導引濾波：讓粗的遮罩貼齊照片的邊 */
function guided(p, I, w, h, r, eps) {
  const mul = (a, b) => a.map((v, i) => v * b[i]), box = (a) => blur(a, w, h, r, 1), mI = box(I), mp = box(p), cov = box(mul(I, p)), va = box(mul(I, I)), a = new Float32Array(w * h), b = new Float32Array(w * h)
  for (let i = 0; i < a.length; i++) { a[i] = (cov[i] - mI[i] * mp[i]) / (va[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i] }
  const A = box(a), B = box(b); return p.map((_, i) => clamp(A[i] * I[i] + B[i]))
}
/**
 * 照片 → 遮罩（alpha 是東西）。已經去背的圖直接用它的透明度
 * outline：[[x, y], …] 大概圈一下，可以給好幾圈（圈中圈是洞）；keep／drop：[[x, y, r], …] 一定要留／去掉的地方。全部是 0..1
 */
function cutout(image, { outline, keep = [], drop = [] } = {}) {
  const k0 = Math.min(1, 1100 / Math.max(image.width, image.height)), W = Math.round(image.width * k0), H = Math.round(image.height * k0), big = canvasOf(W, H), bg = ctxOf(big); bg.imageSmoothingQuality = 'high'; bg.drawImage(image, 0, 0, W, H)
  const px = bg.getImageData(0, 0, W, H), D = px.data, mask = canvasOf(W, H), mg = ctxOf(mask); let clear = 0
  for (let i = 3; i < D.length; i += 4) clear += D[i] < 128
  if (clear > W * H * 0.02 && !outline) { mg.drawImage(big, 0, 0); return { mask, kind: 'alpha', sure: 1, share: 1 - clear / (W * H) } }
  const s = Math.min(1, 300 / Math.max(W, H)), w = Math.round(W * s), h = Math.round(H * s), sc = canvasOf(w, h), sg = ctxOf(sc); sg.imageSmoothingQuality = 'high'; sg.drawImage(big, 0, 0, w, h)
  const d = sg.getImageData(0, 0, w, h).data, n = w * h, L = new Float32Array(n * 3); for (let i = 0; i < n; i++) L.set(lab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]), i * 3)
  const diff = (i, j) => Math.hypot(L[i * 3] - L[j * 3], L[i * 3 + 1] - L[j * 3 + 1], L[i * 3 + 2] - L[j * 3 + 2])
  // 使用者的提示
  const hint = new Int8Array(n), area = new Float32Array(n)
  if (outline) {
    const c = canvasOf(w, h), g = ctxOf(c); g.beginPath(); for (const ring of Array.isArray(outline[0][0]) ? outline : [outline]) { ring.forEach(([x, y], i) => (i ? g.lineTo(x * w, y * h) : g.moveTo(x * w, y * h))); g.closePath() } g.fill('evenodd')
    const a = g.getImageData(0, 0, w, h).data, sd = distance(Float32Array.from({ length: n }, (_, i) => a[i * 4 + 3] / 255), w, h), slack = Math.max(w, h) * 0.022
    for (let i = 0; i < n; i++) { area[i] = clamp(sd[i] / slack, -1, 1); if (sd[i] < -slack) hint[i] = -1; else if (sd[i] > slack * 1.6) hint[i] = 1 }
  } else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.min(x, y, w - 1 - x, h - 1 - y) < Math.max(1.5, 0.012 * Math.max(w, h))) hint[y * w + x] = -1
  // 從背景走過去要跨過多少邊：平滑的漸層和影子很便宜，物體的輪廓很貴
  const reach = new Float32Array(n).fill(1e9); for (let i = 0; i < n; i++) if (hint[i] < 0) reach[i] = 0
  for (let pass = 0; pass < 5; pass++) { const f = pass % 2 === 0; for (let a = 0; a < n; a++) { const i = f ? a : n - 1 - a, x = i % w, y = (i / w) | 0, o = f ? -1 : 1; for (const [ex, ey] of [[o, 0], [0, o], [o, o], [-o, o]]) { const X = x + ex, Y = y + ey; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X, e = diff(i, j), v = reach[j] + Math.max(0, e - 1.2) ** 1.25 + 0.012; if (v < reach[i]) reach[i] = v } } }
  for (let i = 0; i < n; i++) reach[i] = Math.log1p(reach[i]) // 對數：條紋和花樣不會把門檻拉走
  const order = Float32Array.from(reach).sort(), top = order[(n * 0.97) | 0] || 1, cutAt = (() => { const B = 64, hi = new Float64Array(B); for (const v of reach) hi[Math.min(B - 1, (v / top * B) | 0)]++; let sum = 0, all = 0, wB = 0, sB = 0, best = 0, at = 1; hi.forEach((c, i) => { sum += c * i; all += c }); for (let i = 0; i < B - 1; i++) { wB += hi[i]; sB += hi[i] * i; const wF = all - wB; if (!wB || !wF) continue; const v = wB * wF * (sB / wB - (sum - sB) / wF) ** 2; if (v > best) { best = v; at = i + 1 } } return at / B * top })()
  // 顏色分布 + 鄰居要一致，來回幾次
  const Q = 20, bin = (i) => Math.min(Q - 1, (L[i * 3] / 100 * Q) | 0) * Q * Q + clamp(((L[i * 3 + 1] + 90) / 180 * Q) | 0, 0, Q - 1) * Q + clamp(((L[i * 3 + 2] + 90) / 180 * Q) | 0, 0, Q - 1), bins = Int32Array.from({ length: n }, (_, i) => bin(i))
  const soften = (H3) => { for (const st of [1, Q, Q * Q]) { const o = H3.slice(); for (let i = 0; i < o.length; i++) H3[i] = o[i] * 0.5 + 0.25 * ((o[i - st] ?? 0) + (o[i + st] ?? 0)) } return H3 }
  // 顏色和外面的背景一樣，就算被東西圍住（把手、耳機中間）也是背景
  const outer = new Float32Array(Q ** 3); let nO = 1; for (let i = 0; i < n; i++) if (reach[i] < cutAt * 0.6 && hint[i] <= 0) { outer[bins[i]]++; nO++ } soften(outer)
  const same = Float32Array.from(bins, (b) => { const q = outer[b] / nO; return q / (q + 0.004) })
  // 影子：色相和背景一樣，只是比較暗。背景越有顏色越有把握
  const mean = [0, 0, 0]; for (let i = 0; i < n; i++) if (reach[i] < cutAt * 0.6 && hint[i] <= 0) for (let c = 0; c < 3; c++) mean[c] += L[i * 3 + c] / nO
  const C0 = Math.hypot(mean[1], mean[2]), vivid = clamp((C0 - 4) / 18)
  const shade = Float32Array.from({ length: n }, (_, i) => { const [l, x, y] = [L[i * 3], L[i * 3 + 1], L[i * 3 + 2]], C = Math.hypot(x, y); return l > mean[0] + 2 || C < C0 * 0.35 ? 0 : clamp(((x * mean[1] + y * mean[2]) / (C * C0 + 1e-3) - 0.8) * 10) * vivid })
  let p = Float32Array.from({ length: n }, (_, i) => (hint[i] ? +(hint[i] > 0) : outline ? 0.5 + area[i] * 0.45 : clamp(0.5 + (reach[i] - cutAt) * 0.6 * (1 - same[i]) - 0.4 * same[i] - 0.45 * shade[i])))
  let beta = 0; for (let i = 0; i < n - w; i++) beta += diff(i, i + w) ** 2; beta = 1 / (2 * beta / n + 1e-3)
  const near = [[1, 0], [0, 1], [1, 1], [-1, 1]].map(([ex, ey]) => { const e = new Float32Array(n), st = ey * w + ex; for (let y = 0; y < h - ey; y++) for (let x = Math.max(0, -ex); x < w - Math.max(0, ex); x++) { const i = y * w + x; e[i] = Math.exp(-beta * diff(i, i + st) ** 2) / Math.hypot(ex, ey) } return [st, e] })
  for (let round = 0; round < 4; round++) {
    const F = new Float32Array(Q ** 3), B = new Float32Array(Q ** 3); let nF = 1, nB = 1; for (let i = 0; i < n; i++) { F[bins[i]] += p[i]; nF += p[i]; B[bins[i]] += 1 - p[i]; nB += 1 - p[i] } soften(F); soften(B)
    const U = new Float32Array(n); for (let i = 0; i < n; i++) U[i] = hint[i] ? hint[i] * 40 : clamp(Math.log((F[bins[i]] / nF + 2e-6) / (B[bins[i]] / nB + 2e-6)), -4, 4) * 0.72 + (outline ? area[i] * 1.8 : clamp((reach[i] - cutAt) * 2.2, -2.4, 2.4) * (1 - same[i]) - same[i] - 4 * shade[i])
    for (let it = 0; it < 16; it++) { const m = new Float32Array(n); for (const [st, e] of near) for (let i = 0; i < n; i++) if (e[i]) { m[i] += e[i] * (2 * p[i + st] - 1); m[i + st] += e[i] * (2 * p[i] - 1) } for (let i = 0; i < n; i++) p[i] = 1 / (1 + Math.exp(-(U[i] + 1.5 * m[i]))) }
  }
  // 只留大塊的
  const sdBin = p.map((v) => (v > 0.5 ? 1 : 0)), lab2 = new Int32Array(n), areas = [0], st = []
  for (let i = 0; i < n; i++) if (sdBin[i] && !lab2[i]) { let a = 0; st.push(i); lab2[i] = areas.length; while (st.length) { const j = st.pop(), x = j % w; a++; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < n && sdBin[k] && !lab2[k]) { lab2[k] = areas.length; st.push(k) } } areas.push(a) }
  const biggest = Math.max(...areas); for (let i = 0; i < n; i++) if (areas[lab2[i]] < biggest * 0.12 && hint[i] <= 0) p[i] = 0
  // 掛在旁邊、邊緣糊掉的一塊，是影子不是東西
  { const on = p.map((v) => (v > 0.5 ? 1 : 0)), core = distance(on, w, h), id = new Int32Array(n), size = [0], kept = [true]; let q = []
    for (let i = 0; i < n; i++) if (core[i] > 1.8 && !id[i]) { let a = 0, k = size.length, hold = false; q.push(i); id[i] = k; while (q.length) { const j = q.pop(); a++; hold ||= hint[j] > 0 && !outline; for (const m of [j - 1, j + 1, j - w, j + w]) if (core[m] > 1.8 && !id[m]) { id[m] = k; q.push(m) } } size.push(a); kept.push(hold) }
    for (let t = 0; t < 5; t++) { const next = []; for (let i = w; i < n - w; i++) if (on[i] && !id[i]) { const k = id[i - 1] || id[i + 1] || id[i - w] || id[i + w]; if (k) next.push([i, k]) } for (const [i, k] of next) id[i] = k }
    const all = size.map(() => 0), hard = size.map(() => 0); for (const s of [1, w]) for (let i = s; i < n - 2 * s; i++) if (on[i] !== on[i + s]) { const k = id[on[i] ? i : i + s]; all[k]++; hard[k] += clamp((diff(i - s, i + 2 * s) - 4) / 10) }
    const main = Math.max(...size); for (let i = 0; i < n; i++) { const k = id[i]; if (k && !kept[k] && size[k] < main * 0.95 && hard[k] < all[k] * 0.5) p[i] = 0 } }
  fillHoles(p, w, h, n * 0.0012)
  const solid = Float32Array.from(p, (v) => +(v > 0.5)), R = Math.sqrt(biggest) * 0.085, closed = webbing(solid, w, h, R), gap = new Uint8Array(n)
  for (let i = 0; i < n; i++) if (closed[i] > 0.5 && !solid[i] && hint[i] >= 0 && !gap[i]) {
    const all = []; let wall = 0, open = 0; st.push(i); gap[i] = 1
    while (st.length) { const j = st.pop(), x = j % w; all.push(j); for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) { if (k < 0 || k >= n) continue; if (solid[k]) wall++; else if (closed[k] > 0.5) { if (!gap[k]) { gap[k] = 1; st.push(k) } } else open++ } }
    let bg = 0; for (const j of all) bg += Math.max(same[j], shade[j])
    if (wall > open * 3.2 && bg < all.length * 0.45) for (const j of all) p[j] = 1
  }
  // 塗過的地方蓋掉自動的結果，再往旁邊顏色一樣的地方多走一點
  for (const [list, v] of [[keep, 1], [drop, 0]]) {
    const org = new Int32Array(n).fill(-1), walk = [], far = 2.5 * Math.max(w, h) * Math.max(0, ...list.map((q) => q[2] ?? 0.03))
    for (const [x, y, r = 0.03] of list) { const R = r * Math.max(w, h); for (let j = Math.max(0, (y * h - R) | 0); j < Math.min(h, y * h + R); j++) for (let i = Math.max(0, (x * w - R) | 0); i < Math.min(w, x * w + R); i++) if (Math.hypot(i - x * w, j - y * h) <= R && org[j * w + i] < 0) { org[j * w + i] = j * w + i; walk.push(j * w + i) } }
    for (let q = 0; q < walk.length; q++) { const j = walk[q], x = j % w, o = org[j]; p[j] = v; for (const k of [x ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (k >= 0 && k < n && org[k] < 0 && Math.hypot(k % w - o % w, ((k / w) | 0) - ((o / w) | 0)) <= far && diff(k, o) < 7) { org[k] = o; walk.push(k) } }
  }
  // 把握：剪出來的邊有多少真的落在照片的邊緣上
  let edge = 0, firm = 0; for (const st of [1, w]) for (let i = st; i < n - 2 * st; i++) if ((p[i] > 0.5) !== (p[i + st] > 0.5) && Math.abs((i - st) % w - (i + 2 * st) % w) < 4) { edge++; firm += clamp((diff(i - st, i + 2 * st) - 4) / 10) }
  const share = p.reduce((a, v) => a + (v > 0.5), 0) / n, sure = share < 0.01 || share > 0.92 || !edge ? 0 : Math.round(firm / edge * 100) / 100
  // 放大後貼齊邊緣
  const pc = canvasOf(w, h), pg = ctxOf(pc), pi = pg.createImageData(w, h); for (let i = 0; i < n; i++) pi.data[i * 4 + 3] = p[i] * 255; pg.putImageData(pi, 0, 0); mg.imageSmoothingQuality = 'high'; mg.drawImage(pc, 0, 0, W, H)
  const mi = mg.getImageData(0, 0, W, H), P = new Float32Array(W * H); for (let i = 0; i < P.length; i++) P[i] = mi.data[i * 4 + 3] / 255
  let out = P; for (const c of [0, 1, 2]) { const G = Float32Array.from(P, (_, i) => D[i * 4 + c] / 255), q = guided(P, G, W, H, Math.round(Math.max(W, H) * 0.008), 4e-4); out = c ? out.map((v, i) => v + q[i] / 3) : q.map((v) => v / 3) }
  out = blur(out, W, H, 1, 1); for (let i = 0; i < P.length; i++) { const t = clamp((out[i] - 0.38) / 0.24); mi.data[i * 4 + 3] = t * t * (3 - 2 * t) * 255 } mg.putImageData(mi, 0, 0)
  return { mask, kind: outline ? 'outline' : 'auto', sure, share }
}

// ───────────────────────── 著色器
const VERT = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp samplerCube;
const float PI=3.14159265, S=${S.toFixed(3)};
float hash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
const vec3 SUN=normalize(vec3(-.45,.75,.62));
vec3 gamma(vec3 c){ return pow(clamp(c,0.,1.),vec3(1./2.2)); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*h*k/6.; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
// 膨脹過的東西：r 平面距離（裡面是正的） g 高度平方 b 高度平方的斜率
uniform sampler2D body, skin; // skin 是 body 抹平過的，金屬包在上面才會滑
float puffy(vec4 b, float sd, float z){ float far=sqrt(min(sd,0.)*min(sd,0.)+z*z), near=(z*z-b.g)/sqrt(4.*z*z+b.b*b.b+1e-5); return mix(near,far,smoothstep(.05,.09,-sd)); }
float solid(sampler2D t, vec3 p){ vec4 b=texture(t,clamp(p.xy/S*.5+.5,.002,.998)); return puffy(b,b.r-length(max(abs(p.xy)-S*.995,0.)),p.z); }
`
/** 金屬的枝條和包覆層 → 立體的距離場，一層一層畫。r 枝條 g 什麼時候長出來 b 包到哪裡 a 包多厚 */
const BAKE = `${HEAD}
uniform sampler2D segs; uniform int count; uniform float z, level, thick, seed, calm; uniform vec2 dir, size; uniform vec3 box; out vec4 o;
void main(){ vec3 p=vec3(gl_FragCoord.xy/size*2.-1.,z)*box; float k=.034, sum=0., cur=1e9, first=0., id=-1., bs=0.;
  for(int i=0;i<count;i++){ vec4 a=texelFetch(segs,ivec2(i,0),0), b=texelFetch(segs,ivec2(i,1),0), m=texelFetch(segs,ivec2(i,2),0);
    if(m.x!=id){ if(id>=0.){ float e=exp(-cur/k); sum+=e; bs+=e*first; } id=m.x; cur=1e9; }
    vec3 ba=b.xyz-a.xyz, pa=p-a.xyz; float t=clamp(dot(pa,ba)/max(1e-8,dot(ba,ba)),0.,1.), d=length(pa-ba*t)-mix(a.w,b.w,t); if(d<cur){ cur=d; first=mix(m.y,m.z,t); } }
  if(id>=0.){ float e=exp(-cur/k); sum+=e; bs+=e*first; }
  float branch=-k*log(max(sum,1e-30)), birth=bs/max(sum,1e-30);
  // 包覆層的邊緣一條一條往下流
  float along=dot(p.xy,vec2(-dir.y,dir.x)), down=dot(p.xy,dir);
  float lobes=.10*sin(along*7.+seed*1.7+2.*vn(vec3(along*3.,p.z*2.,seed)))+.13*(vn(vec3(along*5.5+seed,p.z*3.,3.))-.5)+.05*sin(p.z*9.+along*5.);
  float region=(level+(abs(level)>5.?0.:1.)*lobes-down)*.72, t=thick*(.55+1.5*vn(vec3(p.xy*2.6+.5*sin(p.yx*4.+seed),p.z*2.+seed))*calm+.75*(1.-calm));
  o=vec4(branch,birth,clamp(region,-1.,1.),t+thick*.9*exp(-pow((region+.05)/.045,2.))); }`
/** 攝影棚：大片柔光、黑旗、色片。金屬好不好看全看它照到什麼 */
const ENV = `${HEAD}
uniform int face; uniform float size, dark; uniform vec3 g0,g1,g2,back; out vec4 o;
float lum3(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float lamp(vec3 d, vec3 c, vec3 u, vec2 s, float e){ vec3 v=normalize(cross(c,u)); u=cross(v,c); float w=dot(d,c); if(w<=0.) return 0.; vec2 q=abs(vec2(dot(d,v),dot(d,u))/w)-s; return smoothstep(e,-e,max(q.x,q.y)); }
void main(){ vec2 c=gl_FragCoord.xy/size*2.-1.; vec3 d=face==0?vec3(1,-c.y,-c.x):face==1?vec3(-1,-c.y,c.x):face==2?vec3(c.x,1,c.y):face==3?vec3(c.x,-1,-c.y):face==4?vec3(c.x,-c.y,1):vec3(-c.x,-c.y,-1); d=normalize(d);
  vec3 w=normalize(d+.16*sin(d.yzx*vec3(3.1,3.7,2.9)+vec3(1.3,.4,2.1))+.07*sin(d.zxy*vec3(7.,6.,8.)+vec3(.3,2.4,1.1)));
  float a=acos(clamp(w.z,-1.,1.)), th=atan(w.y,w.x);
  vec3 low=mix(vec3(.012,.012,.022),mix(g0,vec3(lum3(g0)),.25)*1.05,smoothstep(.15,.95,.5+.5*sin(w.x*3.4+w.z*4.6+2.*w.y+1.2))), col=mix(low,vec3(1.),smoothstep(-.42,.30,w.y+.25*sin(w.x*4.+1.))); col=mix(col,vec3(.012,.012,.018),dark);
  // 正面（鏡頭後面）是暗的，帶色片
  float r=a+.22*sin(th*2.+.7)+.10*sin(th*5.+2.), sw=sin(a*7.+3.*sin(th+.6)+2.*w.x);
  vec3 dusk=mix(g0*.10,g0*1.15,smoothstep(-.7,.8,sw*.75+w.y+.4*w.x)); dusk=mix(dusk,vec3(1.5),smoothstep(.94,.99,sin(a*5.2+2.*sin(th*2.+.4)))*.8);
  dusk=mix(dusk,g1*1.5,smoothstep(.10,.30,sin(th*1.5+1.2)*sin(a*3.4)-.42+.3*w.x)); col=mix(dusk,col,smoothstep(.62,.80,r));
  // 黑旗：讓反光有硬的明暗交界
  col=mix(col,vec3(.006,.006,.012),smoothstep(.70,.76,r)*(1.-smoothstep(.92,1.06,r+.10*sin(th*3.)))*.97);
  col=mix(col,vec3(.01),smoothstep(.05,.0,abs(w.y+.16+.10*sin(w.x*3.))-.045)*smoothstep(1.1,1.4,a)*.9*(1.-dark));
  // 柔光箱
  col=mix(col,vec3(4.6),lamp(w,normalize(vec3(-.55,.72,.62)),vec3(0,1,0),vec2(.42,.20),.03)); col=mix(col,vec3(3.4),lamp(w,normalize(vec3(.86,.30,.40)),vec3(0,1,0),vec2(.10,.62),.025));
  col=mix(col,vec3(2.6)*mix(vec3(1),g2,.55),lamp(w,normalize(vec3(.25,-.80,.50)),vec3(1,0,0),vec2(.10,.55),.04));
  col=mix(col,g2*2.2,lamp(w,normalize(vec3(-.92,-.18,.30)),vec3(0,1,.2),vec2(.05,.5),.05)*.9); col=mix(col,g1*2.4,lamp(w,normalize(vec3(.62,-.42,-.15)),vec3(.3,1,0),vec2(.13,.30),.05)*.85);
  col+=dark*(g0*1.7*smoothstep(.55,.95,vn(w*2.3+4.))+vec3(.5,.75,.85)*1.5*smoothstep(.62,.9,vn(w*2.1+11.)));
  // 貼近輪廓的地方：一圈黑，裡面有地板的反光，最外面照到背景
  float rim=smoothstep(2.02,2.12,a)*(1.-smoothstep(2.80,2.90,a)), floor_=smoothstep(.15,.75,sin(a*9.+1.6*sin(th*2.+1.)+.8*w.x)); vec3 edge=mix(vec3(.02,.02,.03),mix(g0,vec3(.5),.25)*1.1,floor_*.75);
  col=mix(col,edge,rim*(1.-.6*dark)); col=mix(col,back*.9,smoothstep(2.86,2.98,a)); o=vec4(col,1.); }`
/** 飄在旁邊的白模：軟泥、結晶、滾花環、漏斗、鐵絲球、粗胚方塊。a 是離鏡頭多遠，和主角比前後用 */
const PROPS = `${HEAD}
uniform vec4 pp[6], pq[6]; uniform int props; uniform vec2 res, jit, off; uniform float half_; out vec4 o;
vec3 turn(vec4 k, vec3 v){ return v+2.*cross(k.xyz,cross(k.xyz,v)+k.w*v); }
float seg2(vec2 p, vec2 a, vec2 b){ vec2 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.)); }
float shapeOf(vec3 p, int k){
  if(k==0){ float d=length((p-vec3(-.08,.04,0.))*vec3(.9,1.1,1.))-.36; d=smin(d,length(p-vec3(.40,.16,.05))-.24,.60); d=smin(d,length(p-vec3(-.52,-.22,.1))-.15,.62); d=smin(d,length(p-vec3(.20,-.44,-.05))-.12,.62); d=smin(d,length(p-vec3(-.30,.50,-.1))-.10,.62); d=smin(d,length(p-vec3(.72,-.10,.1))-.10,.58);
    d=smax(d,-(length((p.xy-vec2(.02,.10)))-.13),.20); return smax(d,-(length((p.xy-vec2(.47,.16))*vec2(1.,1.3))-.085),.16)*.8; }
  if(k==1){ vec3 q=abs(p); float h=max(q.x*.866+q.z*.5,q.z); return max(h-.30,(h*.62+(q.y-.78)*.5))*.9-.012; }
  if(k==2){ float a=atan(p.z,p.x), R=length(p.xz); vec2 q=abs(vec2(R-.52,p.y))-vec2(.21,.17); float d=length(max(q,0.))+min(max(q.x,q.y),0.)-.035; return (d+.010*cos(a*52.)*smoothstep(.70,.74,R))*.85; }
  if(k==3){ vec2 q=vec2(length(p.xz),p.y); float d=min(seg2(q,vec2(.17,-.74),vec2(.17,-.12)),seg2(q,vec2(.17,-.12),vec2(.60,.60)))-.045; d=smin(d,length(vec2(q.x-.62,q.y-.62))-.055,.05); return smin(d,length(vec2(q.x-.19,q.y+.74))-.05,.04); }
  if(k==4){ float d=1e9; for(int i=0;i<4;i++){ float a=float(i)*.785398; vec3 q=vec3(cos(a)*p.x+sin(a)*p.z,p.y,-sin(a)*p.x+cos(a)*p.z); d=min(d,length(vec2(length(q.xy)-.72,q.z))-.022); } for(int i=-1;i<2;i++){ float y=float(i)*.36; d=min(d,length(vec2(length(p.xz)-sqrt(.5184-y*y),p.y-y))-.022); } return d; }
  float n=vn(p*2.6+3.)*.5+vn(p*6.+1.)*.16; vec3 q=abs(p)-vec3(.46,.36,.40); return (length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.12-(n-.34)*.22)*.7; }
void main(){ vec2 q=(gl_FragCoord.xy+jit-.5*res)/res.y*2.-off; vec3 ro=vec3(0,0,6.), rd=normalize(vec3(q*half_,-6.)); vec4 best=vec4(0,0,0,1e4);
  for(int i=0;i<props;i++){ vec4 c=pp[i]; float s=fract(c.w)*2.; int kind=int(floor(c.w)); vec3 oc=ro-c.xyz; float b=dot(oc,rd), h=b*b-dot(oc,oc)+s*s*1.05; if(h<0.) continue; h=sqrt(h); float t=-b-h; if(t>best.w) continue;
    vec4 iq=vec4(-pq[i].xyz,pq[i].w); vec3 o1=turn(iq,oc)/s, d1=turn(iq,rd); float u=t/s, end=min(-b+h,best.w)/s; bool ok=false; for(int j=0;j<70;j++){ float d=shapeOf(o1+d1*u,kind); if(d<.0012){ ok=true; break; } u+=d*.92; if(u>end) break; } if(!ok) continue;
    vec3 p=o1+d1*u; vec2 e=vec2(1,-1)*.004; vec3 n=normalize(e.xyy*shapeOf(p+e.xyy,kind)+e.yyx*shapeOf(p+e.yyx,kind)+e.yxy*shapeOf(p+e.yxy,kind)+e.xxx*shapeOf(p+e.xxx,kind)), N=turn(pq[i],n), l=turn(iq,SUN);
    float ao=0.; for(int j=1;j<=4;j++){ float g=.07*float(j); ao+=(g-shapeOf(p+n*g,kind))/float(j); } ao=clamp(1.-1.1*ao,0.,1.);
    float sh=1., q=.06; for(int j=0;j<12;j++){ float d=shapeOf(p+n*.02+l*q,kind); sh=min(sh,.5+5.*d/q*.5); q+=clamp(d,.04,.2); if(sh<.05||q>1.6) break; } sh=smoothstep(0.,1.,clamp(sh,0.,1.));
    best=vec4(vec3(.90,.90,.91)*(.60+.14*N.y+.14*N.z+.36*smoothstep(-.25,1.,dot(N,SUN))*mix(.3,1.,sh))*mix(vec3(.46,.46,.52),vec3(1.),ao),u*s); } o=vec4(gamma(best.rgb),best.w-6.); }`
const MAIN = `${HEAD}
uniform sampler3D vol; uniform sampler2D photo, around; uniform samplerCube env; uniform vec3 box, vox, tint, back; uniform vec2 res, jit, off; uniform float fine, neck, half_, level, film, split, time, grow, clay, bump, wob; uniform mat3 rot; uniform int sky, matte; out vec4 o;
// 三次內插：法線才會平滑，反光才像液體
vec4 cubic(sampler2D t, vec2 uv){ vec2 n=vec2(textureSize(t,0)), p=uv*n-.5, f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., d=f3/6., c=1.-a-b-d, s0=a+b, s1=c+d, q0=(p-.5+b/s0)/n, q1=(p+1.5+d/s1)/n;
  return (texture(t,q0)*s0.x+texture(t,vec2(q1.x,q0.y))*s1.x)*s0.y+(texture(t,vec2(q0.x,q1.y))*s0.x+texture(t,q1)*s1.x)*s1.y; }
vec4 cubic3(vec3 u){ u=u*vox-.5; vec3 f=fract(u); u-=f; vec3 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., d=f3/6., c=1.-a-b-d, s0=a+b, s1=c+d, p=(u-.5+b/s0)/vox, q=(u+1.5+d/s1)/vox;
  #define T(X,Y,Z) texture(vol,vec3(X,Y,Z))
  return mix(mix(mix(T(p.x,p.y,p.z),T(q.x,p.y,p.z),s1.x),mix(T(p.x,q.y,p.z),T(q.x,q.y,p.z),s1.x),s1.y),mix(mix(T(p.x,p.y,q.z),T(q.x,p.y,q.z),s1.x),mix(T(p.x,q.y,q.z),T(q.x,q.y,q.z),s1.x),s1.y),s1.z); }
vec3 toUv(vec3 p){ return p/box*.5+.5; }
vec2 bodyUv(vec3 p){ return p.xy/S*.5+.5; }
// 金屬 = 枝條 + 包覆層，接的地方像表面張力那樣填圓
float join(vec4 v, float so){ return smin(v.r+max(0.,v.g-grow)*.35, smax(so-v.a, v.b+max(0.,.5-grow)*2., .05*min(1.,neck*16.)), neck); }
vec3 flow(vec3 p){ return p+wob*vec3(sin(p.y*5.+time)+sin(p.z*7.-time),sin(p.x*4.6-time)+sin(p.z*6.+time),sin(p.x*5.2+p.y*4.+time)); }
float metal(vec3 p){ p=flow(p); return join(texture(vol,clamp(toUv(p),.004,.996)),solid(skin,p))+length(max(abs(p)-box*.985,0.)); }
float metalC(vec3 p){ vec4 b=cubic(skin,clamp(bodyUv(p),.004,.996)); return join(cubic3(toUv(p)),puffy(b,b.r,p.z)); }
vec3 metalN(vec3 p){ p=flow(p); vec2 e=vec2(1,-1)*fine; return normalize(e.xyy*metalC(p+e.xyy)+e.yyx*metalC(p+e.yyx)+e.yxy*metalC(p+e.yxy)+e.xxx*metalC(p+e.xxx)); }
vec3 metalFast(vec3 p){ vec2 e=vec2(1,-1)*.014; return normalize(e.xyy*metal(p+e.xyy)+e.yyx*metal(p+e.yyx)+e.yxy*metal(p+e.yxy)+e.xxx*metal(p+e.xxx)); }
vec3 bodyN(vec3 p){ vec2 e=vec2(.004,0.), u=bodyUv(p); float dx=(cubic(body,u+e.xy).g-cubic(body,u-e.xy).g)/(4.*S*e.x), dy=(cubic(body,u+e.yx).g-cubic(body,u-e.yx).g)/(4.*S*e.x); return normalize(vec3(-dx,-dy,2.*p.z+sign(p.z)*1e-3)); }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float occAll(vec3 p, vec3 n){ float s=0., w=1.; for(int i=1;i<=5;i++){ float h=.022*float(i*i)*.55+.012; s+=(h-min(metal(p+n*h),solid(body,p+n*h)))*w; w*=.72; } return clamp(1.-1.9*s,0.,1.); }
float occMetal(vec3 p, vec3 n){ float s=0., w=1.; for(int i=1;i<=5;i++){ float h=.03*float(i); s+=max(0.,h-metal(p+n*h))*w; w*=.75; } return clamp(1.-2.4*s,0.,1.); }
float shadow(vec3 p, vec3 l){ float t=.03,r=1.; for(int i=0;i<18;i++){ float d=metal(p+l*t); r=min(r,.5+7.*d/t*.5); if(r<.02) break; t+=clamp(d,.02,.09); if(t>1.1) break; } return smoothstep(0.,1.,clamp(r,0.,1.)); }
vec3 E(vec3 d, float l){ return textureLod(env,d,l).rgb; }
vec3 plaster(vec3 n, float sh, float ao){ return vec3(.90,.90,.91)*(.57+.14*n.y+.17*n.z+.42*smoothstep(-.25,1.,dot(n,SUN))*mix(.35,1.,sh)-.10)*mix(vec3(.30,.29,.36),vec3(1.),ao); }
/** 東西：照片原本的顏色，或白模 */
vec3 object(vec3 p, vec3 v, bool cheap){ vec3 n=bodyN(p); vec2 u=bodyUv(p); vec3 a=texture(photo,u).rgb; a*=a;
  float g=lum(a), gb=lum(textureLod(photo,u,5.).rgb); gb*=gb; float carve=clamp(pow((g+.02)/(gb+.02),.28),.62,1.12); // 白模保留照片的明暗細節
  if(cheap) return mix(a*1.05,plaster(n,1.,1.)*carve,clay);
  float ao=occMetal(p,n), sh=shadow(p+n*.012,SUN), nl=max(dot(n,SUN),0.); vec3 real=mix(a*1.04,a*(.70+.36*nl*sh+.10*n.z),.75)*mix(vec3(.30,.29,.36),vec3(1.),ao);
  float f=pow(1.-max(dot(n,v),0.),5.); return mix(real,plaster(n,sh,ao)*carve,clay)*mix(.72,1.,sh)+E(reflect(-v,n),4.5)*(.02+.10*f)*(1.-.5*clay)*ao; }
vec3 thinFilm(float c, float th){ float x=2.*1.35*th*sqrt(1.-(1.-c*c)/1.82); return .5+.5*cos(2.*PI*x/vec3(.650,.532,.450)); }
vec3 backdrop(vec2 q){ if(sky==0) return max(back,0.); float y=q.y*.5+.5, n=0., a=.5; vec3 c=mix(vec3(.93,.70,.80),vec3(.42,.58,.88),smoothstep(.12,.92,y)), s=vec3(q.x*1.1,q.y*2.6,2.); for(int i=0;i<5;i++){ n+=a*vn(s); s=s*2.1+3.; a*=.5; } c=mix(c,vec3(1.,.90,.93),smoothstep(.48,.80,n)*.75); return c*c; }
vec3 tone(vec3 c){ c=c*(1.+c/14.)/(1.+c*.55)*1.42; c=pow(clamp(c,0.,1.),vec3(1./2.2)); return mix(c,c*c*(3.-2.*c),.55); }
/** 像素游標，永遠在最上面 */
uniform vec4 px[4]; uniform int props, cursors;
const uint ARROW[16]=uint[16](1u,3u,5u,9u,17u,33u,65u,129u,257u,993u,73u,149u,147u,289u,288u,192u);
vec4 cursor(vec2 q){ for(int i=0;i<cursors;i++){ vec2 d=q-px[i].xy; float a=px[i].w; d=vec2(cos(a)*d.x+sin(a)*d.y,-sin(a)*d.x+cos(a)*d.y)/px[i].z; ivec2 g=ivec2(floor(vec2(d.x*16.+5.,8.-d.y*16.))); if(g.x<0||g.y<0||g.x>10||g.y>15) continue;
    uint row=ARROW[g.y], bit=1u<<uint(g.x); if((row&bit)!=0u) return vec4(.03,.03,.04,1.); if((row&(bit-1u))!=0u&&row>bit) return vec4(1.); } return vec4(0); }
void main(){ vec2 q=(gl_FragCoord.xy+jit-.5*res)/res.y*2.-off; vec3 ro=vec3(0,0,6.), rd=normalize(vec3(q*half_,-6.)), vro=rot*ro, vrd=rot*rd;
  vec4 cu=cursor(q*half_); if(cu.a>0.){ o=vec4(gamma(cu.rgb),1.); return; }
  vec3 inv=1./vrd, t0=(-box-vro)*inv, t1=(box-vro)*inv, mn=min(t0,t1), mx=max(t0,t1); float t=max(max(mn.x,mn.y),mn.z), end=min(min(mx.x,mx.y),mx.z); int hit=0;
  if(t<end) for(int i=0;i<110;i++){ vec3 p=vro+vrd*t; float dm=metal(p), ds=solid(body,p), d=min(dm,ds); if(d<.0016){ hit=dm<ds+.001?1:2; break; } t+=d*.86; if(t>end) break; }
  if(hit>0) for(int i=0;i<2;i++){ vec3 p=vro+vrd*t; float dm=metal(p), ds=solid(body,p); t+=min(dm,ds)*.9; hit=dm<ds?1:2; }
  if(props>0){ vec4 pr=texelFetch(around,ivec2(gl_FragCoord.xy),0); if(pr.a<(hit>0?t-6.:99.)){ o=vec4(pr.rgb,1.); return; } }
  if(hit==0){ o=back.x<0.?vec4(0):vec4(gamma(backdrop(q+off)),1.); return; }
  vec3 p=vro+vrd*t, v=-vrd; if(hit==2){ o=vec4(gamma(object(p,v,false)),1.); return; }
  for(int i=0;i<3;i++) t+=metalC(flow(vro+vrd*t))*.8; p=vro+vrd*t; vec3 n=metalN(p);
  if(matte==1){ o=vec4(gamma(plaster(n,shadow(p+n*.02,SUN),occAll(p,n))*vec3(.62,.64,.70)),1.); return; }
  // 薄薄蓋住的地方，下面的細節會透出來
  float near=smoothstep(.05,.02,solid(body,p))*bump; if(near>.01){ vec2 u=bodyUv(p), e=vec2(.0035,0.); vec2 g=vec2(lum(textureLod(photo,u+e.xy,2.2).rgb)-lum(textureLod(photo,u-e.xy,2.2).rgb),lum(textureLod(photo,u+e.yx,2.2).rgb)-lum(textureLod(photo,u-e.yx,2.2).rgb)); n=normalize(n-near*vec3(g,0.)*2.2); }
  n=normalize(n*vec3(level,level,1.)); if(dot(n,v)<0.) n=normalize(n-v*dot(n,v)*1.02); // 細的東西把正面攤平一點，深色才看得到
  // 反射的光線再走一次：照到自己、照到東西
  vec3 r=reflect(-v,n); float tr=.02, nv=max(dot(n,v),0.); int h2=0; for(int i=0;i<34;i++){ vec3 s=p+n*.012+r*tr; float dm=metal(s), ds=solid(body,s), d=min(dm,ds); if(d<.004){ h2=dm<ds?1:2; break; } tr+=max(d*.95,.006); if(tr>1.6) break; }
  mat3 out3=transpose(rot); vec3 cr=out3*r, cn=out3*n, s=p+n*.012+r*tr; float lod=clamp(log2(max(length(dFdx(cr)),length(dFdy(cr)))*320.+1e-4),0.,6.);
  vec3 c=vec3(E(normalize(cr+cn*split),lod).r,E(cr,lod).g,E(normalize(cr-cn*split),lod).b);
  if(h2>0) c=mix(c,h2==1?E(out3*reflect(r,metalFast(s)),max(lod,1.5))*tint*mix(.55,.95,smoothstep(0.,.5,tr)):object(s,-r,true)*.95,smoothstep(.02,.09,tr)); // 貼太近的不算，接縫才乾淨
  c*=mix(vec3(1.),thinFilm(nv,.36+.22*vn(p*2.2+3.)+.10*p.y)*1.75,film*(1.-.5*nv)); c*=(tint+(1.-tint)*pow(1.-nv,5.))*mix(.45,1.,occAll(p,n));
  o=vec4(tone(c),1.); }`
const COPY = `${HEAD}
uniform sampler2D acc; out vec4 o; void main(){ o=texelFetch(acc,ivec2(gl_FragCoord.xy),0); }`

// ───────────────────────── 畫
const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
const times = (p, q) => [p[3] * q[0] + p[0] * q[3] + p[1] * q[2] - p[2] * q[1], p[3] * q[1] - p[0] * q[2] + p[1] * q[3] + p[2] * q[0], p[3] * q[2] + p[0] * q[1] - p[1] * q[0] + p[2] * q[3], p[3] * q[3] - p[0] * q[0] - p[1] * q[1] - p[2] * q[2]] // 四元數
const SIDES = [-1, 1, -G, G], AROUND = [...SIDES, -G - 1, -G + 1, G - 1, G + 1]
const inner = (i) => { const x = i % G; return x > 0 && x < G - 1 && i >= G && i < G * (G - 1) }

class Chrome {
  constructor(canvas = document.createElement('canvas')) {
    this.canvas = canvas; const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false, powerPreference: 'high-performance' })
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This browser has no WebGL2')
    this.fine = !!gl.getExtension('OES_texture_float_linear'); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    // 五支程式同時編譯，不用一支等一支
    const make = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); return x }
    this.prog = Object.fromEntries(Object.entries({ BAKE, ENV, MAIN, COPY, PROPS }).map(([k, s]) => { const p = gl.createProgram(), f = make(gl.FRAGMENT_SHADER, s); gl.attachShader(p, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, f); gl.linkProgram(p); return [k, { p, f, loc: {} }] }))
    this.later = gl.getExtension('KHR_parallel_shader_compile')
    gl.bindVertexArray(gl.createVertexArray()); this.fbo = gl.createFramebuffer()
    this.vol = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this.vol); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, ...VOX)
    for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_${k}`], gl.LINEAR)
    for (const k of ['S', 'T', 'R']) gl.texParameteri(gl.TEXTURE_3D, gl[`TEXTURE_WRAP_${k}`], gl.CLAMP_TO_EDGE)
    this.env = gl.createTexture(); gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.env); gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 10, gl.RGBA16F, 512, 512)
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  }
  /** 等著色器編譯好。先等再用，網頁才不會卡住。白模那支最慢，主角可以先出場 */
  async compiled(names = Object.keys(this.prog)) {
    const gl = this.gl, all = names.map((k) => this.prog[k])
    if (this.later) while (!gl.isContextLost() && all.some(({ p }) => !gl.getProgramParameter(p, this.later.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 12))
    for (const { p, f } of all) if (!gl.isContextLost() && !gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p))
    for (const k of names) this.prog[k].ready = true
  }
  use(name, uniforms) {
    const gl = this.gl, { p, loc } = this.prog[name]; let unit = 0; gl.useProgram(p)
    for (const [k, v] of Object.entries(uniforms)) {
      const l = loc[k] ??= gl.getUniformLocation(p, k); if (!l) continue
      if (v?.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.kind, v.tex); gl.uniform1i(l, unit++) } else if (v?.int !== undefined) gl.uniform1i(l, v.int)
      else if (v?.m3) gl.uniformMatrix3fv(l, false, v.m3); else if (v?.v4) gl.uniform4fv(l, v.v4); else if (Array.isArray(v)) gl[`uniform${v.length}f`](l, ...v); else gl.uniform1f(l, v)
    }
  }
  texture(name, w, h, kind, data, { mip = false, nearest = false } = {}) {
    const gl = this.gl, old = this[name]; if (old) gl.deleteTexture(old.tex)
    const tex = gl.createTexture(), [inside, type] = { f32: [gl.RGBA32F, gl.FLOAT], f16: [gl.RGBA16F, gl.FLOAT], u8: [gl.RGBA8, gl.UNSIGNED_BYTE] }[kind]; gl.bindTexture(gl.TEXTURE_2D, tex)
    if (data instanceof HTMLCanvasElement) { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, inside, gl.RGBA, type, data); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false) } else gl.texImage2D(gl.TEXTURE_2D, 0, inside, w, h, 0, gl.RGBA, type, data)
    if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR)
    for (const k of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_WRAP_${k}`], gl.CLAMP_TO_EDGE)
    return (this[name] = { tex, kind: gl.TEXTURE_2D, w, h })
  }
  draw() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3) }

  // ───────── 平面 → 立體
  /** photo、mask 是同一個畫面的畫布，mask 的 alpha 是東西。puff 鼓多高，round 把細的筆畫磨圓；不給就看東西粗細決定 */
  load(photo, mask, { fill, puff, round } = {}) {
    const md = ctxOf(mask).getImageData(0, 0, mask.width, mask.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
    for (let y = 0, i = 3; y < mask.height; y++) for (let x = 0; x < mask.width; x++, i += 4) if (md[i] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    if (x1 < 0) throw new Error('Nothing to work with: the mask is empty')
    const un = 2 * S / G, long = Math.max(x1 - x0, y1 - y0) + 1
    // 東西有多細：從中間到邊緣有多遠，和整個東西比
    const slim = (() => { const k = 160 / long, w = Math.ceil((x1 - x0 + 1) * k) + 4, h = Math.ceil((y1 - y0 + 1) * k) + 4, c = canvasOf(w, h), g = ctxOf(c); g.drawImage(mask, 2 - x0 * k, 2 - y0 * k, mask.width * k, mask.height * k); const d = g.getImageData(0, 0, w, h).data, s = distance(Float32Array.from({ length: w * h }, (_, i) => d[i * 4 + 3] / 255), w, h).filter((v) => v > 0).sort(); return (s[s.length * 0.85 | 0] ?? 0) / 80 })()
    this.slim = slim; fill ??= slim < 0.16 ? 0.78 : 0.62; puff ??= mix(0.07, 0.22, smooth(0.09, 0.22, slim)); round ??= slim < 0.16 ? 1 : 0
    const k = 2 * fill / long / un, ox = G / 2 - (x0 + x1 + 1) / 2 * k, oy = G / 2 - (y0 + y1 + 1) / 2 * k
    this.place = { x: ox / G, y: oy / G, w: mask.width * k / G, h: mask.height * k / G }; this.half = [(x1 - x0) * k * un / 2, (y1 - y0) * k * un / 2]
    const place = (src, m) => { const c = canvasOf(G * m, G * m), g = ctxOf(c); g.imageSmoothingQuality = 'high'; g.drawImage(src, ox * m, oy * m, mask.width * k * m, mask.height * k * m); return c }
    const d = ctxOf(place(mask, 1)).getImageData(0, 0, G, G).data; let a = Float32Array.from({ length: G * G }, (_, i) => d[i * 4 + 3] / 255)
    if (round) { const t = blur(distance(a, G, G).map((v) => clamp(v / (round * 2) + 0.5)), G, G, round, 3); a = t.map((v) => clamp((v - 0.46) * round * 2 + 0.5)) }
    const sd = this.sd = distance(a, G, G), U = this.#mound(sd, puff); this.high = U.map((v) => Math.sqrt(Math.max(0, v)))
    this.#pack('body', sd, U); const r = slim < 0.16 ? 2 : 4; this.#pack('skin', blur(sd, G, G, r, 3), blur(U, G, G, r, 3))
    this.#colour(photo, mask, place); return this
  }
  /** 平面距離 → 高度的平方。輪廓外面順著斜率延伸成負的，立體的邊緣才會平滑 */
  #mound(sd, puff) {
    const un = 2 * S / G, u = inflate(sd.map((v) => clamp(v + 0.5)), G, G, sd), U = new Float32Array(G * G), slope = new Float32Array(G * G), rim = [], out = []
    for (let i = 0; i < U.length; i++) {
      if (sd[i] > 0) { const q = puff * Math.tanh(Math.sqrt(Math.max(0, u[i])) * un * 0.9 / puff); U[i] = q * q; if (sd[i] > 0.8 && sd[i] < 3.2) slope[i] = Math.max(0.03, U[i] / (sd[i] * un)); else if (sd[i] <= 0.8 && inner(i)) rim.push(i) } else if (sd[i] > -34 && inner(i)) out.push(i)
    }
    const from = (i) => { let v = 0, n = 0; for (const s of AROUND) if (slope[i + s] > 0 && sd[i + s] > sd[i]) { v += slope[i + s]; n++ } return n ? v / n : 0 }, high = (a, b) => sd[b] - sd[a]
    for (const i of rim.sort(high)) slope[i] = from(i) || 0.02
    for (const i of out.sort(high)) slope[i] = from(i) || 0.03
    for (let k = 0; k < 10; k++) { const t = Float32Array.from(slope); for (const i of out) { let v = t[i] * 2, n = 2; for (const s of SIDES) if (t[i + s] > 0) { v += t[i + s]; n++ } slope[i] = v / n } }
    for (let i = 0; i < U.length; i++) if (sd[i] <= 0) U[i] = (sd[i] > -34 ? slope[i] || 0.03 : 0.1) * sd[i] * un
    for (let k = 0; k < 6; k++) { const t = Float32Array.from(U); for (let i = G + 1; i < U.length - G - 1; i++) U[i] = (t[i] * 4 + 2 * (t[i - 1] + t[i + 1] + t[i - G] + t[i + G]) + t[i - G - 1] + t[i - G + 1] + t[i + G - 1] + t[i + G + 1]) / 16 }
    return U
  }
  #pack(name, sd, U) {
    const un = 2 * S / G, f = new Float32Array(G * G * 4)
    for (let i = 0; i < U.length; i++) { const j = ((G - 1 - ((i / G) | 0)) * G + i % G) * 4; f[j] = sd[i] * un; f[j + 1] = U[i]; f[j + 2] = inner(i) ? Math.hypot(U[i + 1] - U[i - 1], U[i + G] - U[i - G]) / (2 * un) : 0.1 }
    this.texture(name, G, G, this.fine ? 'f32' : 'f16', f)
  }
  /** 照片的顏色往輪廓外面補，背景色才不會滲進來 */
  #colour(photo, mask, place) {
    const m = 2, W = G * m, big = place(photo, m), g = ctxOf(big), im = g.getImageData(0, 0, W, W), D = im.data, P = ctxOf(place(mask, m)).getImageData(0, 0, W, W).data, levels = [{ w: W, c: new Float32Array(W * W * 4) }]
    for (let i = 0, c = levels[0].c; i < W * W; i++) { const q = this.sd[((i / W) >> 1) * G + ((i % W) >> 1)] > 2.5 ? P[i * 4 + 3] / 255 : 0; for (let e = 0; e < 3; e++) c[i * 4 + e] = D[i * 4 + e] * q; c[i * 4 + 3] = q }
    while (levels.at(-1).w > 4) { const p = levels.at(-1), w = p.w >> 1, c = new Float32Array(w * w * 4), r = p.w * 4; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) for (let e = 0; e < 4; e++) { const j = y * 2 * r + x * 8 + e; c[(y * w + x) * 4 + e] = (p.c[j] + p.c[j + 4] + p.c[j + r] + p.c[j + r + 4]) / 4 } levels.push({ w, c }) }
    for (let l = levels.length - 2; l >= 0; l--) { const p = levels[l + 1], q = levels[l]; for (let y = 0; y < q.w; y++) for (let x = 0; x < q.w; x++) { const i = (y * q.w + x) * 4, j = (Math.min(p.w - 1, y >> 1) * p.w + Math.min(p.w - 1, x >> 1)) * 4, w = q.c[i + 3], t = p.c[j + 3]; if (w < 1 && t > 0) { for (let e = 0; e < 3; e++) q.c[i + e] += p.c[j + e] / t * (1 - w); q.c[i + 3] = 1 } } }
    for (let i = 0, c = levels[0].c; i < W * W; i++) { for (let e = 0; e < 3; e++) D[i * 4 + e] = c[i * 4 + e]; D[i * 4 + 3] = 255 } g.putImageData(im, 0, 0); this.texture('photo', W, W, 'u8', big, { mip: true })
  }

  // ───────── 長出金屬
  #at(a, x, y) { return a[(clamp((0.5 - y / S * 0.5) * G, 0, G - 1) | 0) * G + (clamp((x / S * 0.5 + 0.5) * G, 0, G - 1) | 0)] }
  /** cover 0..1 包住多少，from 從哪邊包上來（度，90 是下面），growth 0..1 甩出去多遠，ribbon 有沒有繞著東西走的那一筆，seed 換一種長法 */
  shape({ seed = 1, cover = 0.35, growth = 0.6, from = 90, ribbon = true } = {}) {
    // 東西有多厚：細的東西配細的枝
    const { gl, sd, high } = this, deep = []; for (let i = 0; i < G * G; i += 3) if (sd[i] > 0) deep.push(high[i]); deep.sort((a, b) => a - b)
    const fat = this.fat = clamp((deep[deep.length * 0.7 | 0] ?? 0.1) / 0.15, 0.3, 1), low = smooth(0.15, 0.5, this.half[1]), R = random(seed * 7919 + 13), rr = (a, b) => a + (b - a) * R(), segs = []; let id = 0
    const add = (pts, b0, b1) => { const n = pts.length - 1; for (let i = 0; i < n; i++) segs.push([...pts[i], ...pts[i + 1], id, mix(b0, b1, i / n), mix(b0, b1, (i + 1) / n), 0]); id++ }
    const ring = contours(sd, G, G).flat().map(([x, y]) => [(x / G * 2 - 1) * S, (1 - y / G * 2) * S]), N = ring.length
    const outward = (x, y) => { const e = 0.02, gx = this.#at(sd, x + e, y) - this.#at(sd, x - e, y), gy = this.#at(sd, x, y + e) - this.#at(sd, x, y - e), l = Math.hypot(gx, gy) || 1; return [-gx / l, -gy / l] }
    const [ex, ey] = this.half.map((v) => Math.max(v, 0.02)), ang = from * Math.PI / 180, dir = [Math.cos(ang), -Math.sin(ang)], sense = R() < 0.5 ? 1 : -1, tips = [], thin = 0.0125
    /** 一條枝走過的地方：越甩越彎，快到邊界就轉回來 */
    const trail = ([x, y], d, L, curl) => { const n = 26, ds = L / n, out = []; let a = Math.atan2(d[1], d[0]); for (let i = 0; i <= n; i++) { const t = i / n; out.push([x, y, a]); a += curl * (0.35 + 2.6 * t * t) * ds / 0.42; if (Math.max(Math.abs(x), Math.abs(y)) > 1.05) a += curl * 0.16; x += Math.cos(a) * ds; y += Math.sin(a) * ds } return out }
    const blocks = (way) => way.reduce((n, [x, y], i) => n + (i > 7 && this.#at(sd, x, y) > -5) + (Math.max(Math.abs(x), Math.abs(y)) > 1.2), 0) // 擋到東西幾格
    const whip = (p, d, L, r0, { curl = 1, z = 0, vz = 0, bulb = 0, b0 = 0.2, depth = 0 }) => {
      let zz = z; const pts = trail(p, d, L, curl).map(([x, y], i, { length }) => { const t = i / (length - 1), q = [x, y, zz, Math.max(thin, r0 * ((1 - t) ** 1.25 * 0.86 + Math.exp(-(((t - 0.42) / 0.2) ** 2)) * 0.3) + bulb * Math.exp(-(((t - 0.97) / 0.055) ** 2)))]; zz += vz * Math.cos(t * 3.1) * L / (length - 1); return q })
      add(pts, b0, b0 + 0.75); tips.push([...pts.at(-1), Math.atan2(pts.at(-1)[1] - pts.at(-2)[1], pts.at(-1)[0] - pts.at(-2)[0])])
      for (let c = 0; c < depth; c++) { const i = 5 + ((R() * 9) | 0), q = pts[i], w = Math.atan2(pts[i + 1][1] - q[1], pts[i + 1][0] - q[0]) - curl * rr(0.35, 0.75); whip([q[0], q[1]], [Math.cos(w), Math.sin(w)], L * rr(0.28, 0.6), q[3] * rr(0.6, 0.9), { curl: curl * rr(0.9, 1.9) * (R() < 0.75 ? 1 : -1), z: q[2], vz: vz * rr(-1, 1), b0: b0 + 0.3 }) }
    }
    const many = growth > 0 ? Math.round(3 + growth * 6) : 0, off = R(), last = []
    for (let k = 0; k < many && N; k++) {
      let best = null
      for (let c = 0; c < 26; c++) { const i = ((off + (k + R() * 0.9) / many) * N) % N | 0, [x, y] = ring[i], [nx, ny] = outward(x, y); let s = Math.hypot(x / ex, y / ey) * 0.9 + 0.5 * (x * dir[0] + y * dir[1]) + 0.3 * R(); for (const q of last) s -= Math.max(0, 0.4 - Math.hypot(q[0] - x, q[1] - y)) * 5; if (!best || s > best.s) best = { s, x, y, nx, ny } }
      const { x, y, nx, ny } = best, big = [1, 0.68, 0.45][k % 3], root = [x - nx * 0.05 * fat, y - ny * 0.05 * fat]; last.push([x, y]); let way = null
      for (let c = 0; c < 7 && !(way?.cost === 0); c++) { const side = c % 2 ? -sense : sense, d = [nx - ny * side * rr(0.2, 0.75), ny + nx * side * rr(0.2, 0.75)], L = (0.42 + 0.62 * growth) * big * rr(0.85, 1.15) * mix(0.55, 1, low) * 0.92 ** c, curl = side * rr(0.7, 1.25) * (R() < 0.8 ? 1 : -1), cost = blocks(trail(root, d, L, curl)); if (!way || cost < way.cost) way = { cost, d, L, curl } }
      if (way.cost > 5) continue // 怎麼甩都會擋到東西，就不長
      whip(root, way.d, way.L, (0.062 + 0.045 * growth) * (0.55 + 0.45 * big) * fat ** 0.7, { curl: way.curl, z: rr(-0.03, 0.05) * fat, vz: rr(-0.5, 0.6), bulb: R() < 0.35 ? 0.018 : 0, b0: rr(0.1, 0.3), depth: big > 0.9 ? (R() * 2.6) | 0 : big > 0.6 ? (R() * 1.6) | 0 : 0 })
    }
    // 繞著東西走的一筆：前面壓過去，後面藏起來，粗細像書法
    if (ribbon) {
      const pts = [], A = Math.min(1.02, ex + 0.2), t0 = rr(2.5, 2.9), t1 = t0 + rr(4.6, 5.4) * sense, tilt = rr(0.25, 0.5) * (R() < 0.5 ? 1 : -1), y0 = dir[1] * ey * rr(0.2, 0.45), ph = rr(0, 6), n = 92
      for (let i = 0; i <= n; i++) {
        const t = i / n, w = mix(t0, t1, t), x = A * (1 + 0.24 * Math.abs(t - 0.5)) * Math.cos(w), y = y0 + tilt * x + ey * 0.22 * Math.sin(w * 2 + ph) + 0.09 * Math.sin(w * 3 + ph)
        const r = Math.max(thin, (0.022 + 0.062 * Math.abs(Math.sin(w * 1.5 + ph)) ** 1.3) * (0.7 + 0.5 * growth) * fat ** 0.7 * Math.min(1, Math.min(t, 1 - t) / 0.16) ** 0.8), h = this.#at(high, x, y), z = 0.46 * 0.8 * Math.sin(w); pts.push([x, y, z > 0 ? Math.max(z, h + r * 0.7 + 0.01) : Math.min(z, -h - r * 0.6), r])
      }
      for (let s = 0; s < 6; s++) for (let i = 1; i < pts.length - 1; i++) pts[i][2] = (pts[i - 1][2] + 2 * pts[i][2] + pts[i + 1][2]) / 4
      add(pts, 0.28, 1); tips.push([...pts[0], 0], [...pts.at(-1), 0])
    }
    // 甩出去的水滴，離其他金屬太近的不要
    const body = segs.length, crowd = (x, y, z, r) => { for (let i = 0; i < body; i++) if (Math.hypot(segs[i][0] - x, segs[i][1] - y, segs[i][2] - z) < segs[i][3] + r + 0.045) return true; return this.#at(sd, x, y) * 2 * S / G > -r - 0.05 }
    for (const [x, y, z, , a] of tips) if (R() < 0.6) { let px = x, py = y, w = a; for (let k = 0, m = 1 + (R() * 1.8 | 0); k < m; k++) { w += rr(-0.5, 0.5); const g = rr(0.1, 0.16), r = rr(0.018, 0.042) * (1 - k * 0.3); px += Math.cos(w) * g; py += Math.sin(w) * g; if (Math.max(Math.abs(px), Math.abs(py)) < 1.24 && !crowd(px, py, z, r)) add([[px, py, z, r], [px + Math.cos(w) * r * 0.7, py + Math.sin(w) * r * 0.7, z, r * 0.86]], 0.9, 0.95) } }
    const n = this.count = Math.max(1, segs.length), s = new Float32Array(n * 12).fill(9); segs.forEach((q, i) => { s.set(q.slice(0, 4), i * 4); s.set(q.slice(4, 8), (n + i) * 4); s.set([q[8], q[9], q[10], 0], (2 * n + i) * 4) }); if (!segs.length) for (const i of [3, 7]) s[i] = 0
    this.texture('segs', n, 3, 'f32', s, { nearest: true })
    // 包住多少：沿著 from 的方向，從底部往上算
    const downs = []; for (let y = 0; y < G; y += 4) for (let x = 0; x < G; x += 4) if (sd[y * G + x] > 0) downs.push((x / G * 2 - 1) * S * dir[0] + (1 - y / G * 2) * S * dir[1])
    const level = cover <= 0 ? 9 : cover >= 1 ? -9 : downs.sort((a, b) => b - a)[Math.floor(clamp(cover) * (downs.length - 1))]
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, VOX[0], VOX[1]); gl.disable(gl.BLEND)
    for (let z = 0; z < VOX[2]; z++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.vol, 0, z); const at = (z + 0.5) / VOX[2] * 2 - 1
      if (!z) this.use('BAKE', { segs: this.segs, count: { int: n }, level, thick: 0.004 + 0.018 * fat ** 1.5, calm: fat > 0.55 ? 1 : 0, seed: seed % 17, dir, box: BOX, size: [VOX[0], VOX[1]], z: at }); else gl.uniform1f(this.prog.BAKE.loc.z, at)
      this.draw()
    }
    return this
  }

  // ───────── 攝影棚和畫面
  look(look = 'iris', backdrop = 'white') {
    const gl = this.gl, L = this.metal = LOOKS[look] ?? LOOKS.iris, back = { white: [0.98, 0.98, 0.985], black: [0.006, 0.006, 0.008], sky: [0.62, 0.62, 0.86] }[backdrop] ?? [0.95, 0.95, 0.96]; this.backdrop = backdrop
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, 512, 512); gl.disable(gl.BLEND)
    for (let f = 0; f < 6; f++) { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.env, 0); this.use('ENV', { face: { int: f }, size: 512, dark: +(backdrop === 'black'), g0: L.gels[0], g1: L.gels[1], g2: L.gels[2], back }); this.draw() }
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.env); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); return this
  }
  /** 白模和游標的位置：繞在外圈，大小前後都不一樣 */
  #around(seed, view, asp, time, yaw) {
    const R = random(seed * 31 + 5), pp = [], pq = [], px = [], kinds = [0, 3, 1, 2, 4, 5].map((k) => [R(), k]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), hx = view * asp, hy = view, k = Math.min(hx, hy), wide = this.half[0] / hx > 0.58 // 東西很寬的時候，白模讓到上下兩排
    const [slots, size] = wide && asp > 1.25 ? [[[-0.8, 0.76], [0.82, 0.72], [-0.84, -0.76], [0.78, -0.8], [-0.22, 0.86], [0.16, -0.9]], 0.23] : asp > 1.25 ? [[[-0.7, 0.54], [0.71, 0.52], [-0.71, -0.4], [0.7, -0.47], [-0.31, 0.76], [0.27, -0.78]], 0.31] : asp < 0.8 ? [[[-0.5, 0.74], [0.56, 0.62], [-0.56, -0.6], [0.5, -0.76], [0.08, 0.93], [-0.1, -0.93]], 0.27] : [[[-0.74, 0.72], [0.76, 0.69], [-0.76, -0.69], [0.74, -0.74], [0, 0.9], [0.09, -0.92]], 0.2]
    for (let i = 0; i < 6; i++) {
      const s = k * size * (0.8 + R() * 0.5) * (i > 3 ? 0.7 : 1), z = i % 2 ? -0.5 : 0.25, [x, y] = slots[i]
      pp.push(x * hx + (R() - 0.5) * 0.14 * k + z * yaw * 0.3, y * hy + (R() - 0.5) * 0.12 * k + Math.sin(time + i * 2) * 0.02 * k, z, kinds[i] + s / 2)
      const a = (R() - 0.5) * 1.5 + 0.22 * Math.sin(time + i * 1.7) - yaw * 0.5, b = (R() - 0.5) * 1.3 + 0.4, c = (R() - 0.5) * 1.2
      pq.push(...times([Math.sin(b / 2), 0, 0, Math.cos(b / 2)], times([0, Math.sin(a / 2), 0, Math.cos(a / 2)], [0, 0, Math.sin(c / 2), Math.cos(c / 2)])))
    }
    for (const [x, y] of wide && asp > 1.25 ? [[0.3, 0.74], [-0.46, -0.72], [-0.52, 0.66], [0.5, -0.66]] : asp > 1.25 ? [[-0.5, 0.42], [0.38, 0.78], [-0.36, -0.76], [0.52, 0.02]] : asp < 0.8 ? [[-0.72, 0.42], [0.62, -0.46], [0.74, 0.86], [-0.7, -0.84]] : [[-0.5, 0.86], [0.9, 0.28], [-0.86, -0.3], [0.42, -0.84]]) px.push((x + (R() - 0.5) * 0.08) * hx, (y + (R() - 0.5) * 0.08) * hy, k * (0.15 + R() * 0.07), (R() - 0.5) * 1.4)
    return { 'pp[0]': { v4: pp }, 'pq[0]': { v4: pq }, 'px[0]': { v4: px } }
  }
  /** 畫面要拉多近，東西才會剛好占 share 那麼大 */
  zoom(share, asp) { const [x, y] = this.half; return Math.max(x / (asp * share), y / share, (y + 0.36) / Math.max(1, asp), 0.55) }
  #uniforms({ yaw = 0, pitch = 0, time = 0, grow = 2, clay = 0, bump = 0.35, wob = 0.004, share = 0.52, view, props = 0, cursors = 0, seed = 1, off = [0, 0], matte = false, flat } = {}) {
    const gl = this.gl, { width: w, height: h } = this.canvas, asp = w / h, cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch); view ??= this.zoom(share, asp)
    return {
      body: this.body, skin: this.skin, photo: this.photo, vol: { tex: this.vol, kind: gl.TEXTURE_3D }, env: { tex: this.env, kind: gl.TEXTURE_CUBE_MAP }, box: BOX, vox: VOX, res: [w, h], half_: view, off, rot: { m3: [cy, 0, -sy, sy * sx, cx, cy * sx, sy * cx, -sx, cy * cx] },
      tint: this.metal.tint, film: this.metal.film, split: this.metal.split, back: { white: [1, 1, 1], black: [0, 0, 0], sky: [1, 1, 1] }[this.backdrop] ?? [-1, 0, 0], sky: { int: +(this.backdrop === 'sky') }, matte: { int: +matte },
      neck: 0.022 + 0.053 * this.fat ** 1.3, fine: 0.006 + 0.010 * this.fat, level: flat ?? mix(0.62, 1, smooth(0.3, 0.7, this.fat)), bump: bump * smooth(0.45, 0.85, this.fat), time, grow, clay, wob, props: { int: this.prog.PROPS.ready ? props : 0 }, cursors: { int: cursors }, ...this.#around(seed, view, asp, time, yaw),
    }
  }
  /** 畫到跟畫布一樣大的貼圖上 */
  #onto(name) {
    const gl = this.gl, { width: w, height: h } = this.canvas; if (this[name]?.w !== w || this[name]?.h !== h) this.texture(name, w, h, 'f16', null, { nearest: true })
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this[name].tex, 0); gl.viewport(0, 0, w, h)
  }
  #begin() { const gl = this.gl; this.#onto('sum'); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) }
  /** 先畫白模，主角再跟它比前後 */
  #others(u) { if (!u.props.int) return u; this.gl.disable(this.gl.BLEND); this.#onto('around'); this.use('PROPS', u); this.draw(); return { ...u, around: this.around } }
  #add(u, i, samples) {
    const gl = this.gl; u = this.#others({ ...u, jit: [((i + 0.5) * 0.7548776662) % 1 - 0.5, ((i + 0.5) * 0.5698402910) % 1 - 0.5] })
    this.#onto('sum'); gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE); gl.blendColor(0, 0, 0, 1 / samples); this.use('MAIN', u); this.draw()
  }
  #end() { const gl = this.gl; gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.use('COPY', { acc: this.sum }); this.draw() }
  /** 畫一格。samples 越多邊緣越細 */
  render({ samples = 1, ...o } = {}) {
    const gl = this.gl, u = this.#uniforms(o)
    if (samples === 1) { const v = this.#others({ ...u, jit: [0, 0] }); gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.use('MAIN', v); return this.draw() }
    this.#begin(); for (let i = 0; i < samples; i++) this.#add(u, i, samples); this.#end()
  }
  /** 存檔用：切成小塊慢慢畫，慢的顯示卡也不會當掉 */
  async develop({ samples = 16, ...o } = {}) {
    if (o.props) await this.compiled(['PROPS'])
    const gl = this.gl, u = this.#uniforms(o), { width: w, height: h } = this.canvas, T = 512, px = new Uint8Array(4); this.#begin(); gl.enable(gl.SCISSOR_TEST)
    try {
      for (let i = 0; i < samples; i++) for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) {
        gl.scissor(x, y, T, T); this.#add(u, i, samples)
        if (x + T >= w) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(4)); await pause() }
      }
    } finally { gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND) }
    if (gl.isContextLost()) throw new Error('The graphics card stopped'); this.#end(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
  }
}
/** 讓瀏覽器喘口氣。setTimeout 在背景分頁會變慢，用訊息比較準 */
const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r() }; c.port2.postMessage(0) })

// ───────────────────────── 文字和檔案
/** 中日韓的字筆畫多，細一點、尖一點才看得清楚 */
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/
/** 文字也可以丟進去 */
function textMask(text, font = `${CJK.test(text) ? 700 : 900} 300px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`) {
  const m = ctxOf(canvasOf(1, 1)); m.font = font; const lines = text.split('\n'), size = +font.match(/(\d+)px/)[1], w = Math.max(...lines.map((l) => m.measureText(l).width)) + size, c = canvasOf(w, size * 1.12 * lines.length + size * 0.6), g = ctxOf(c)
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c9cde0'; lines.forEach((l, i) => g.fillText(l, c.width / 2, size * 0.3 + size * 1.12 * (i + 0.5))); return c
}
const bytes = (...parts) => { const b = parts.flat(9).map((p) => (p instanceof Uint8Array ? p : typeof p === 'string' ? Uint8Array.from(p, (c) => c.charCodeAt(0)) : Uint8Array.of(p))), out = new Uint8Array(b.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of b) { out.set(p, at); at += p.length } return out }
const le = (v, n) => Uint8Array.from({ length: n }, (_, i) => v / 256 ** i), be = (v, n) => le(v, n).reverse()

/** 一格一格的 WebP → 會動的 WebP，可以透明。frames 是 canvas.toBlob 出來的 WebP */
function animate(frames, { width, height, fps }) {
  const chunk = (id, ...d) => { const b = bytes(...d); return bytes(id, le(b.length, 4), b, b.length % 2 ? 0 : []) }
  const pics = frames.map((f) => { const keep = [], v = new DataView(f.buffer, f.byteOffset, f.length); for (let i = 12; i + 8 <= f.length;) { const n = v.getUint32(i + 4, true), id = String.fromCharCode(...f.subarray(i, i + 4)), end = i + 8 + n + n % 2; if (['ALPH', 'VP8 ', 'VP8L'].includes(id)) keep.push(f.subarray(i, end)); i = end } return bytes(...keep) })
  const body = bytes('WEBP', chunk('VP8X', 0x12, 0, 0, 0, le(width - 1, 3), le(height - 1, 3)), chunk('ANIM', 0, 0, 0, 0, 0, 0), ...pics.map((p, i) => chunk('ANMF', le(0, 6), le(width - 1, 3), le(height - 1, 3), le(Math.round((i + 1) * 1000 / fps) - Math.round(i * 1000 / fps), 3), 3, p)))
  return new Blob([bytes('RIFF', le(body.length, 4), body)], { type: 'image/webp' })
}
/** 編碼好的畫面 → WebM */
function webm(list, { width, height, fps }) {
  const el = (id, ...d) => { const b = bytes(...d); return bytes(be(id, id > 0xffffff ? 4 : id > 0xffff ? 3 : id > 0xff ? 2 : 1), 0x01, be(b.length, 7), b) }, ms = (i) => Math.round(i * 1000 / fps), f64 = (v) => new Uint8Array(new Float64Array([v]).buffer).reverse(), groups = []
  list.forEach((c, i) => { if (c.key || !groups.length) groups.push([]); groups.at(-1).push([i, c]) })
  return new Blob([el(0x1A45DFA3, el(0x4286, 1), el(0x42F7, 1), el(0x42F2, 4), el(0x42F3, 8), el(0x4282, 'webm'), el(0x4287, 4), el(0x4285, 2)), el(0x18538067,
    el(0x1549A966, el(0x2AD7B1, be(1e6, 4)), el(0x4489, f64(ms(list.length))), el(0x4D80, 'liquid-metal'), el(0x5741, 'liquid-metal')),
    el(0x1654AE6B, el(0xAE, el(0xD7, 1), el(0x73C5, 1), el(0x83, 1), el(0x86, 'V_VP9'), el(0x23E383, be(Math.round(1e9 / fps), 4)), el(0xE0, el(0xB0, be(width, 2)), el(0xBA, be(height, 2))))),
    ...groups.map((q) => el(0x1F43B675, el(0xE7, be(ms(q[0][0]), 4)), ...q.map(([i, c]) => el(0xA3, 0x81, be(ms(i) - ms(q[0][0]), 2), c.key ? 0x80 : 0, c.data)))))], { type: 'video/webm' })
}
/** 編碼好的畫面 → MP4 */
function mp4(list, { width, height, fps }, config) {
  const box = (id, ...d) => { const b = bytes(...d); return bytes(be(b.length + 8, 4), id, b) }, u32 = (...v) => v.map((n) => be(n, 4)), u16 = (...v) => v.map((n) => be(n, 2)), n = list.length, unit = u32(65536, 0, 0, 0, 65536, 0, 0, 0, 0x40000000), cs = config.colorSpace ?? {}
  const colr = box('colr', 'nclx', u16(1, { 'iec61966-2-1': 13 }[cs.transfer] ?? 1, { bt709: 1, smpte170m: 6, bt470bg: 5 }[cs.matrix] ?? 1), cs.fullRange ? 0x80 : 0), avcC = box('avcC', new Uint8Array(config.description))
  const head = box('ftyp', 'isom', u32(512), 'isomiso2avc1mp41'), size = list.reduce((s, c) => s + c.data.length, 0)
  const moov = (at) => box('moov', box('mvhd', u32(0, 0, 0, fps, n, 65536), u16(256, 0), u32(0, 0), unit, u32(0, 0, 0, 0, 0, 0, 2)),
    box('trak', box('tkhd', u32(3, 0, 0, 1, 0, n, 0, 0), u16(0, 0, 0, 0), unit, u32(width * 65536, height * 65536)),
      box('mdia', box('mdhd', u32(0, 0, 0, fps, n), u16(0x55c4, 0)), box('hdlr', u32(0, 0), 'vide', u32(0, 0, 0), 'video\0'),
        box('minf', box('vmhd', u32(1, 0, 0)), box('dinf', box('dref', u32(0, 1), box('url ', u32(1)))),
          box('stbl', box('stsd', u32(0, 1), box('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff), avcC, colr)),
            box('stts', u32(0, 1, n, 1)), box('stss', u32(0, list.filter((c) => c.key).length, ...list.flatMap((c, i) => (c.key ? [i + 1] : [])))), box('stsc', u32(0, 1, 1, n, 1)), box('stsz', u32(0, 0, n, ...list.map((c) => c.data.length))), box('stco', u32(0, 1, at)))))))
  return new Blob([head, moov(head.length + moov(0).length + 8), be(size + 8, 4), bytes('mdat'), ...list.map((c) => c.data)], { type: 'video/mp4' })
}
/** 一格一格畫、一格一格存，電腦慢也不會掉格。draw(i) 把第 i 格畫到 canvas 上 */
async function film(canvas, { count, fps, type, bits, draw }) {
  if (!globalThis.VideoEncoder) throw new Error('This browser cannot save video')
  const { width, height } = canvas, size = { width, height, bitrate: bits, framerate: fps }, tries = [['video/mp4', { codec: 'avc1.640033', avc: { format: 'avc' }, ...size }], ['video/webm', { codec: 'vp09.00.51.08', ...size }]].filter(([t]) => !type || t === type); let pick
  for (const [t, c] of tries) if (!pick && (await VideoEncoder.isConfigSupported(c).catch(() => null))?.supported) pick = [t, c]
  if (!pick) throw new Error(`This browser cannot encode ${type ?? 'video'}`)
  const list = []; let config, broke; const enc = new VideoEncoder({ output: (c, m) => { config ??= m?.decoderConfig; const data = new Uint8Array(c.byteLength); c.copyTo(data); list.push({ data, key: c.type === 'key' }) }, error: (e) => { broke = e } }); enc.configure(pick[1])
  for (let i = 0; i < count && !broke; i++) { await draw(i); const f = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i % fps === 0 }); f.close(); while (enc.encodeQueueSize > 4 && !broke) await pause() }
  if (!broke) await enc.flush(); if (broke) throw broke; enc.close(); return pick[0] === 'video/mp4' ? mp4(list, { width, height, fps }, config) : webm(list, { width, height, fps })
}

// ───────────────────────── <liquid-metal>
const loadImage = async (src) => { if (globalThis.location?.protocol === 'file:' && !/^(data|blob):/.test(src)) throw new Error('A page opened from disk cannot read image files. Embed the photo as a data: URL or use a local server'); const i = new Image(); if (!/^(data|blob):/.test(src)) i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); const k = Math.min(1, 1800 / Math.max(i.naturalWidth, i.naturalHeight)), c = canvasOf(i.naturalWidth * k, i.naturalHeight * k); ctxOf(c).drawImage(i, 0, 0, c.width, c.height); return c }
const Base = globalThis.HTMLElement ?? class {}
const NUM = { cover: 0.35, growth: 0.6, seed: 1, from: 90, yaw: 0, pitch: 0, props: 6, cursors: 3, fill: NaN, puff: NaN, shiftx: 0, shifty: 0 }
const SHAPE = ['cover', 'growth', 'seed', 'from', 'ribbon'], OPEN = ['src', 'text', 'font', 'outline', 'keep', 'drop']
const LADDER = [[4, 1], [3, 1], [2, 1], [1, 1], [1, 0.8], [1, 0.64], [1, 0.5], [1, 0.4]] // 畫不動就往後退：先少取樣，再縮小
/** 循環裡的第 q 段（0..1），金屬長到哪裡：長出來、停一下、流回去 */
const BARE = -0.35, tide = (q) => BARE + smooth(0.02, 0.42, q) * (1 - smooth(0.8, 0.98, q)) * (1.2 - BARE)

/**
 * <liquid-metal src="duck.jpg" look="iris" cover="0.35" play="once" drag label="橡皮鴨"></liquid-metal>
 * 事件：ready（detail 有 kind、sure、share）、shape、error
 */
class LiquidMetal extends Base {
  static observedAttributes = [...OPEN, ...SHAPE, 'look', 'backdrop', 'object', 'props', 'cursors', 'turn', 'yaw', 'pitch', 'fill', 'puff', 'shiftx', 'shifty', 'play', 'drag', 'label']
  #clock = 0; #last = 0; #raf = 0; #seen = false; #job = 0; #start = null; #photo = null; #mask = null; #hints = { keep: [], drop: [] }; #busy = 0; #step = 2; #pace = 16; #calm = 0; #turned = [0, 0]; #speed = [0, 0]; #held = false; #left = 0; #rest = 0
  constructor() {
    super(); const root = this.attachShadow({ mode: 'open' })
    root.innerHTML = '<style>:host{display:block;aspect-ratio:1;position:relative;contain:layout paint}:host([drag]){cursor:grab;touch-action:pan-y}:host([drag]:active){cursor:grabbing}canvas{display:block;width:100%;height:100%}</style><canvas></canvas>'
    this.canvas = root.querySelector('canvas')
  }
  get still() { return matchMedia('(prefers-reduced-motion: reduce)').matches }
  #num(k) { const v = parseFloat(this.getAttribute(k)); return Number.isFinite(v) ? v : NUM[k] }
  get #text() { return this.getAttribute('text')?.replaceAll('\\n', '\n') || null }
  connectedCallback() {
    if (!this.hasAttribute('role')) this.setAttribute('role', 'img'); this.#grab()
    if (!this.chrome) {
      try { this.chrome = new Chrome(this.canvas) } catch (e) { return this.#fail(e) }
      this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ready = false; cancelAnimationFrame(this.#raf); this.#raf = 0 })
      this.canvas.addEventListener('webglcontextrestored', () => { this.chrome = new Chrome(this.canvas); this.#compile(); this.#open() })
      this.#compile()
    }
    this.io = new IntersectionObserver(([e]) => { this.#seen = e.isIntersecting; if (this.#seen) this.#wake() }, { rootMargin: '80px' }); this.io.observe(this)
    this.ro = new ResizeObserver(() => { clearTimeout(this.wait); this.wait = setTimeout(() => this.#resize(), this.ready ? 120 : 0) }); this.ro.observe(this)
  }
  #compiled = null
  #compile() { this.#compiled = this.chrome.compiled(['BAKE', 'ENV', 'MAIN', 'COPY']); this.#compiled.then(() => this.chrome.compiled()).then(() => { this.#rest = 0; this.#wake() }).catch(() => {}) }
  disconnectedCallback() { this.io?.disconnect(); this.ro?.disconnect(); cancelAnimationFrame(this.#raf); this.#raf = 0; this.#seen = false }
  /** 做不出來的時候放原本的照片或文字 */
  #fail(e) {
    this.failed = e; if (!this.ready) {
      this.plain?.remove(); const src = this.getAttribute('src'), text = this.#text, el = this.plain = document.createElement(text ? 'b' : 'img'); if (text) el.textContent = text; else { el.src = src ?? ''; el.alt = '' }
      el.style.cssText = 'position:absolute;inset:0;margin:auto;max-width:100%;max-height:100%;width:fit-content;height:fit-content;font-size:3em'; el.onerror = () => el.remove(); this.shadowRoot.append(el); this.#name()
    }
    this.dispatchEvent(new CustomEvent('error', { detail: e }))
  }
  #name() { this.setAttribute('aria-label', this.getAttribute('label') ?? this.#text ?? '') }
  /** drag 屬性：按住轉，放開會再滑一下。鍵盤用方向鍵 */
  #grab() {
    if (!this.hasAttribute('drag')) return
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0
    if (this.grabbed) return
    this.grabbed = true; let at = null; const turn = (dx, dy) => { this.#turned = [this.#turned[0] + dx, clamp(this.#turned[1] + dy, -1.1, 1.1)]; this.#left = performance.now(); this.#rest = 0; this.#wake() }
    this.addEventListener('pointerdown', (e) => { if (!this.hasAttribute('drag') || e.button) return; at = [e.clientX, e.clientY]; this.#held = true; this.#speed = [0, 0]; this.setPointerCapture(e.pointerId) })
    this.addEventListener('pointermove', (e) => { if (!at) return; const k = 4.2 / Math.max(300, this.clientWidth), d = [(e.clientX - at[0]) * k, (e.clientY - at[1]) * k]; at = [e.clientX, e.clientY]; this.#speed = d; turn(...d) })
    for (const k of ['pointerup', 'pointercancel']) this.addEventListener(k, () => { at = null; this.#held = false; this.#wake() })
    this.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-0.16, 0], ArrowRight: [0.16, 0], ArrowUp: [0, -0.12], ArrowDown: [0, 0.12] }[e.key]; if (d && this.hasAttribute('drag')) { e.preventDefault(); turn(...d) } })
  }
  attributeChangedCallback(k, a, b) {
    if (a === b || !this.chrome) return
    if (k === 'drag') return this.#grab(); if (k === 'label') return this.#name(); if (k === 'play') return
    if (OPEN.includes(k)) { if (k === 'src' || k === 'text') this.#hints = { keep: [], drop: [] }; clearTimeout(this.soon); this.soon = setTimeout(() => this.#open()); return } // 一次改好幾個屬性，只重做一次
    if (!this.ready) return
    if (k === 'puff') return this.#place()
    if (SHAPE.includes(k)) this.dirty = true; else if (k === 'look' || k === 'backdrop') this.relit = true
    this.#wake()
  }
  /** 現在的設定 */
  get #settings() {
    const text = !!this.#text, n = (k) => this.#num(k), clear = this.#backdrop === 'none', fill = n('fill'), scene = (k) => (clear && !this.hasAttribute(k) ? 0 : clamp(Math.round(n(k)), 0, k === 'props' ? 6 : 4))
    return { share: clamp(Number.isFinite(fill) ? fill : text ? 0.7 : 0.54, 0.05, 1), clay: this.getAttribute('object') === 'clay' ? 1 : 0, props: scene('props'), cursors: scene('cursors'), seed: n('seed'), off: [n('shiftx') * 2, n('shifty') * 2] }
  }
  get #backdrop() { const b = this.getAttribute('backdrop'); return BACKDROPS.includes(b) ? b : 'white' }
  #form() { const text = !!this.#text, n = (k) => this.#num(k); return { cover: text && !this.hasAttribute('cover') ? 1 : n('cover'), growth: n('growth'), seed: n('seed'), from: n('from'), ribbon: this.hasAttribute('ribbon') ? this.getAttribute('ribbon') !== 'off' : !text } }
  #resize() {
    const r = this.getBoundingClientRect(); if (!r.width || !r.height) return
    const k = Math.min(devicePixelRatio || 1, 1.5, 2000 / Math.max(r.width, r.height)); this.full = [Math.round(r.width * k), Math.round(r.height * k)]; this.#rest = 0
    if (!this.#photo) { if (!this.#job) this.#open() } else this.#wake()
  }
  async #open() {
    const job = ++this.#job, text = this.#text, src = this.getAttribute('src'); if (!text && !src) return
    try {
      let info, photo, mask
      if (text) { const font = this.getAttribute('font') ?? undefined; if (font) await document.fonts?.load(font, text).catch(() => {}); photo = mask = textMask(text, font); info = { kind: 'text', sure: 1 } } else {
        photo = await loadImage(src); if (job !== this.#job) return
        await pause(); const list = (k) => JSON.parse(this.getAttribute(k) || '[]'), o = list('outline'); info = cutout(photo, { keep: [...list('keep'), ...this.#hints.keep], drop: [...list('drop'), ...this.#hints.drop], outline: o.length ? o : undefined }); mask = info.mask
      }
      await pause(); await this.#compiled; if (job !== this.#job) return
      this.#photo = photo; this.#mask = mask; this.info = info; this.failed = null; this.full ??= [600, 600]; this.#place(); this.ready = true; this.plain?.remove(); this.plain = null; this.#name(); this.play(); this.dispatchEvent(new CustomEvent('ready', { detail: info }))
    } catch (e) { if (job === this.#job) this.#fail(e) }
  }
  #place() {
    if (!this.#mask) return
    const puff = this.#num('puff'); this.chrome.load(this.#photo, this.#mask, { ...(this.#text ? { fill: 0.8, ...(CJK.test(this.#text) ? { round: 1.2, puff: 0.07 } : { round: 2.4, puff: 0.11 }) } : {}), ...(Number.isFinite(puff) ? { puff } : {}) }); this.dirty = this.relit = true; this.#wake()
  }
  /** 金屬從底部重新長一次 */
  play() { const mode = this.getAttribute('play'); this.#start = this.still || !['once', 'loop'].includes(mode) ? null : this.#clock; this.#rest = 0; this.#wake() }
  /** 某個時間點的姿勢。q 是循環走到哪（0..1），影片和網頁共用，所以影片首尾一定接得起來 */
  #pose(q) {
    const mode = this.still ? 'none' : this.getAttribute('turn') ?? 'sway', a = q * Math.PI * 2, r = Math.PI / 180
    return { yaw: this.#num('yaw') * r + this.#turned[0] + (mode === 'spin' ? a : mode === 'sway' ? 0.42 * Math.sin(a) : 0), pitch: this.#num('pitch') * r + this.#turned[1] + (mode === 'sway' ? 0.1 * Math.sin(a * 2 + 0.6) : 0), time: a }
  }
  get #grow() {
    if (this.#start === null) return 2
    const t = this.#clock - this.#start; if (this.getAttribute('play') === 'loop') return tide(t / 6 % 1)
    if (t > 2.8) { this.#start = null; return 2 } return BARE + smooth(0, 1, t / 2.8) * (1.2 - BARE)
  }
  #renew() { const c = this.chrome; if (this.dirty) { c.shape(this.#form()); this.dirty = false; this.dispatchEvent(new Event('shape')) } if (this.relit) { c.look(this.getAttribute('look') ?? 'iris', this.#backdrop); this.relit = false } }
  #size(k) { const [w, h] = this.full.map((v) => Math.max(1, Math.round(v * k))); if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h } }
  #paint(samples, k) { this.#renew(); this.#size(k); this.chrome.render({ ...this.#settings, ...this.#pose(this.#clock / 8 % 1), grow: this.#grow, samples }) }
  #wake() {
    if (this.#raf || this.#busy || !this.#seen || !this.ready || !this.full) return
    this.#last = 0; this.#rest = 0; this.#raf = requestAnimationFrame((t) => this.#tick(t))
  }
  #tick(now) {
    this.#raf = 0; if (!this.#seen || !this.isConnected || this.#busy || !this.ready) return
    const dt = this.#last ? now - this.#last : 16; this.#last = now
    const moves = !this.still && ((this.getAttribute('turn') ?? 'sway') !== 'none' || this.#start !== null) // 沒有在動就不用一直畫
    if (moves) this.#clock += Math.min(0.05, dt / 1000)
    if (!this.#held) { this.#speed = this.#speed.map((v) => v * 0.94); if (Math.hypot(...this.#speed) > 0.0006 && !this.still) { this.#turned = [this.#turned[0] + this.#speed[0], clamp(this.#turned[1] + this.#speed[1], -1.1, 1.1)]; this.#rest = 0 } }
    // 東西是從一張照片鼓起來的，側面沒有東西可看：放開之後慢慢轉回最近的正面（或背面）
    if (!this.#held && !this.still && now - this.#left > 1400) { const [a, b] = this.#turned, f = Math.round(a / Math.PI) * Math.PI, k = Math.min(1, dt / 1000 * 1.1); if (Math.abs(a - f) + Math.abs(b) > 0.002) { this.#turned = [a + (f - a) * k, b - b * k]; this.#rest = 0 } }
    // 量一格要多久，決定畫多細
    if (dt < 400) { this.#pace += (dt - this.#pace) * 0.12; if (++this.#calm > 14 && this.#pace > 27 && this.#step < LADDER.length - 1) { this.#step++; this.#calm = 0; this.#pace = 20 } else if (this.#calm > 120 && this.#pace < 18.5 && this.#step > 1) { this.#step--; this.#calm = -240 } }
    const idle = !moves && !this.#held && ++this.#rest > 3; this.#paint(...(idle ? [8, 1] : LADDER[this.#step]))
    if (!idle) this.#raf = requestAnimationFrame((t) => this.#tick(t))
  }

  // ───────── 存檔
  /** 借畫布來存檔，存完還原 */
  async #lend(w, h, clear, work) {
    if (!this.ready) throw new Error('Not ready yet'); while (this.#busy) await new Promise((r) => setTimeout(r, 50))
    this.#busy = 1; cancelAnimationFrame(this.#raf); this.#raf = 0; const c = this.canvas; this.#renew(); if (clear) this.chrome.look(this.getAttribute('look') ?? 'iris', 'none')
    try { c.width = w; c.height = h; const s = this.#settings; return await work({ ...s, off: [0, 0], ...(clear ? { props: 0, cursors: 0 } : {}) }) } finally { if (clear) this.relit = true; this.#busy = 0; this.#size(1); this.#paint(2, 1); this.#wake() }
  }
  #frame(size, ratio) { ratio ??= this.full[0] / this.full[1]; return ratio >= 1 ? [size, Math.round(size / ratio)] : [Math.round(size * ratio), size] }
  /** 圖片。size 是長邊，ratio 是寬除以高，transparent 只留東西和金屬 */
  png({ size = 2048, ratio, transparent = false, samples = 16, type = 'image/png' } = {}) {
    return this.#lend(...this.#frame(size, ratio), transparent, async (s) => { await this.chrome.develop({ ...s, ...this.#pose(this.#clock / 8 % 1), samples }); return new Promise((ok, no) => this.canvas.toBlob((b) => (b ? ok(b) : no(new Error('The picture is too large'))), type, 0.93)) })
  }
  #loop(count, samples, flow, s, done) { return async (i) => { await this.chrome.develop({ ...s, ...this.#pose(i / count), grow: flow ? tide(i / count) : 2, samples }); done?.((i + 1) / count) } }
  /** 首尾相接的影片，短邊大約 1080。flow：金屬長出來再流回去。type 不給就先試 MP4 */
  video({ seconds = 4, size, ratio, fps = 30, type, bits = 16e6, samples = 8, flow = this.getAttribute('play') === 'loop', progress } = {}) {
    ratio ??= this.full[0] / this.full[1]; const [w, h] = this.#frame(size ?? (ratio > 1.2 || ratio < 0.84 ? 1920 : 1080), ratio).map((v) => Math.round(v / 2) * 2), count = Math.round(seconds * fps)
    return this.#lend(w, h, false, (s) => film(this.canvas, { count, fps, type, bits, draw: this.#loop(count, samples, flow, s, progress) }))
  }
  /** 首尾相接的動態 WebP。README、貼圖用，可以透明 */
  webp({ seconds = 4, size = 640, ratio, fps = 20, transparent = false, quality = 0.82, samples = 8, flow = this.getAttribute('play') === 'loop', progress } = {}) {
    const [w, h] = this.#frame(size, ratio), count = Math.round(seconds * fps)
    return this.#lend(w, h, transparent, async (s) => { const draw = this.#loop(count, samples, flow, s, progress), all = []; for (let i = 0; i < count; i++) { await draw(i); const b = await new Promise((r) => this.canvas.toBlob(r, 'image/webp', quality)); if (b?.type !== 'image/webp') throw new Error('This browser cannot save WebP'); all.push(new Uint8Array(await b.arrayBuffer())) } return animate(all, { width: w, height: h, fps }) })
  }
  /** 步驟圖：cut 剪下來，clay 鼓起來的白模，metal 還沒反光的金屬，full 完成 */
  async snapshot(step = 'full', { size = 620, ratio = 1 } = {}) {
    const [w, h] = this.#frame(size, ratio), c = canvasOf(w, h), g = ctxOf(c), m = this.#mask
    if (step === 'cut') { const p = this.chrome.place, v = this.chrome.zoom(this.#settings.share, ratio), k = h / (2 * v) * 2 * S, x = w / 2 - k / 2, y = h / 2 - k / 2; g.imageSmoothingQuality = 'high'; g.drawImage(m, x + p.x * k, y + p.y * k, p.w * k, p.h * k); g.globalCompositeOperation = 'source-in'; g.drawImage(this.#photo, x + p.x * k, y + p.y * k, p.w * k, p.h * k); return c }
    await this.#lend(w, h, true, async (s) => { await this.chrome.develop({ ...s, yaw: -0.32, pitch: 0.12, time: 0, samples: 8, ...{ clay: { clay: 1, grow: -3 }, metal: { clay: 1, matte: true } }[step] }); g.drawImage(this.canvas, 0, 0) }); return c
  }
  /** 去背不準時：在照片的那個位置刷一下。x、y、r 是照片上的 0..1 */
  hint(kind, x, y, r = 0.03) { const H = this.#hints, other = kind === 'drop' ? 'keep' : 'drop'; H[other] = H[other].filter((q) => Math.hypot(q[0] - x, q[1] - y) > r); H[kind === 'drop' ? 'drop' : 'keep'].push([x, y, r]) } // 後塗的蓋掉先塗的
  recut() { return this.#open() }
  /** 照片和剪下來的遮罩，畫塗抹介面用 */
  get source() { return { photo: this.#photo, mask: this.#mask } }
}
if (globalThis.customElements && !customElements.get('liquid-metal')) customElements.define('liquid-metal', LiquidMetal)

window.LiquidMetalKit = { LOOKS, BACKDROPS, random, distance, webbing, inflate, contours, cutout, Chrome, textMask, animate, LiquidMetal }
})()
