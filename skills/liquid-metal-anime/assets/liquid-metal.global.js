// 由 npm run build 產生，請改原本的 .js。用法：<script src="…" defer></script>，函式在 window.LiquidMetalKit
(() => {
// <liquid-metal>：照片裡的東西被液態金屬包住，流過的地方變成二次元畫風
// 形狀在 CPU 算一次（去背、長刺、距離場、膨脹），每一格畫面在 GPU 畫。沒有相依套件。

const GRID = 640 // 形狀網格的短邊
const UNIT = 100 // 網格 100 px = 1 單位，讓半精度浮點數夠用

// ───────────────────────── 金屬配色
// 由下往上是反射到的「環境」，同一個位置寫兩次就是一條硬邊。賽璐珞的金屬感全靠這些硬邊
const LOOKS = {
  silver: { ink: '#14151f', tint: 0.1, fringe: 0.010, stops: [[0, '#f4f6ff'], [0.1, '#c3c9dd'], [0.1, '#1a1c2b'], [0.22, '#3a3f58'], [0.22, '#8d93ad'], [0.35, '#e3e7f4'], [0.35, '#ffffff'], [0.47, '#ffffff'], [0.47, '#0e0f1a'], [0.58, '#2a2d44'], [0.58, '#7b82a4'], [0.73, '#cfd4e8'], [0.73, '#ffffff'], [0.87, '#eef1ff'], [0.87, '#a9b0cc'], [1, '#5a607f']] },
  iris: { ink: '#07060f', tint: 0.08, fringe: 0.018, stops: [[0, '#e6f2ff'], [0.1, '#8fc4dd'], [0.1, '#0a0b18'], [0.24, '#221c5c'], [0.24, '#5b4ddb'], [0.37, '#c0b1ff'], [0.37, '#ffffff'], [0.45, '#f3f7ff'], [0.45, '#06060d'], [0.57, '#10263e'], [0.57, '#2f8aa6'], [0.69, '#c4f5ee'], [0.69, '#fbfffe'], [0.79, '#ddd2ff'], [0.79, '#8468f5'], [0.91, '#2e2080'], [0.91, '#ff9d52'], [1, '#ffd9a8']] },
  sky: { ink: '#1b2447', tint: 0.12, fringe: 0.010, stops: [[0, '#ffe3ec'], [0.14, '#f2a7c3'], [0.14, '#26366a'], [0.28, '#4468ab'], [0.28, '#8fb4e6'], [0.4, '#e2f1ff'], [0.4, '#ffffff'], [0.49, '#ffffff'], [0.49, '#16213f'], [0.6, '#32508c'], [0.6, '#76a4e2'], [0.75, '#d5e9ff'], [0.75, '#ffffff'], [0.87, '#ffe7ef'], [0.87, '#f7b6cc'], [1, '#c985b0']] },
  copper: { ink: '#160804', tint: 0.08, fringe: 0.012, stops: [[0, '#ffeccb'], [0.12, '#eba651'], [0.12, '#1a0a05'], [0.27, '#53200a'], [0.27, '#b9581b'], [0.39, '#ffc874'], [0.39, '#fff8e6'], [0.47, '#fffdf6'], [0.47, '#120705'], [0.59, '#40180a'], [0.59, '#93502a'], [0.73, '#ffdba3'], [0.73, '#fffdf5'], [0.84, '#f6d9b8'], [0.84, '#75625c'], [1, '#2a2422']] },
  gold: { ink: '#2a1603', tint: 0.08, fringe: 0.008, stops: [[0, '#fff3c4'], [0.12, '#e8b93c'], [0.12, '#3a2203'], [0.27, '#8a5a0c'], [0.27, '#d99a1e'], [0.4, '#ffe28a'], [0.4, '#fffdf0'], [0.49, '#fff6d8'], [0.49, '#2a1603'], [0.62, '#a8701a'], [0.62, '#f3c955'], [0.82, '#fff4cc'], [0.82, '#b87a1c'], [1, '#ffe9a6']] },
}
const BACKDROPS = ['none', 'black', 'white', 'sky', 'burst', 'tone']

// ───────────────────────── 小工具
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) })
const ctxOf = (c) => c.getContext('2d', { willReadFrequently: true })
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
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
/** 把高度順著斜率往外延伸幾格（變成負的），邊緣的斜率才是連續的 */
function extend(u, a, sd, w, h, rings = 4) {
  const out = Float32Array.from(u), at = new Int8Array(w * h); let layer = []
  for (let i = 0; i < a.length; i++) at[i] = a[i] > 0.5 ? 1 : 0
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (at[i]) continue; let v = 0, n = 0; for (const s of [-1, 1, -w, w]) if (at[i + s] === 1) { const t = clamp(cross(sd, i + s, i), 0.2, 1), u1 = u[i + s], u2 = at[i + 2 * s] === 1 ? u[i + 2 * s] : 0, k = u2 > u1 ? Math.max(u1 / t, u2 - u1) : u1 / t; v -= k * (1 - t); n++ } if (n) { out[i] = v / n; layer.push(i) } }
  for (let k = 2; k <= rings + 1; k++) {
    for (const i of layer) at[i] = k
    const next = new Set(); for (const i of layer) for (const s of [-1, 1, -w, w]) { const j = i + s, x = j % w; if (!at[j] && x > 1 && x < w - 2 && j > 2 * w && j < (h - 2) * w) next.add(j) }
    layer = [...next]; for (const j of layer) { let v = 0, n = 0; for (const s of [-1, 1, -w, w]) if (at[j + s] === k) { v += 2 * out[j + s] - out[j + 2 * s]; n++ } out[j] = Math.min(0, v / n) }
  }
  return out
}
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
const contour = (sd, w, h) => contours(sd, w, h)[0] ?? []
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

// ───────────────────────── 長出金屬
/**
 * mask：東西的遮罩（0..1）。回傳金屬的遮罩和亮點位置
 * cover 0..1 泡進去多深，from 從哪個方向泡（度，90 是下面），growth 0..1 刺多大，seed 換一種長法，web 表面張力
 */
function grow(mask, w, h, { cover = 0.4, growth = 0.6, seed = 1, from = 90, web = 0.03, thorns = 1, edgeWidth = 0.026 } = {}) {
  const rnd = random(seed), S = Math.max(w, h), sd = distance(blur(mask, w, h, 1, 2), w, h), lines = contours(sd, w, h), line = lines.flat(), N = line.length, many = lines.length > 1
  const c = canvasOf(w, h), g = ctxOf(c), tips = []
  if (!N) return { metal: new Float32Array(w * h), sd, tips }
  const part = [], first = []; lines.forEach((l, k) => { first.push(part.length); for (let i = 0; i < l.length; i++) part.push(k) })
  const wrap = (i) => ((Math.round(i) % N) + N) % N, at = (i) => line[wrap(i)], near = (i, o) => { const k = part[wrap(i)], n = lines[k].length; return lines[k][(((wrap(i) - first[k] + o) % n) + n) % n] }
  const normal = (i) => { const a = near(i, -7), b = near(i, 7), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] }
  let cx = 0, cy = 0; for (const p of line) { cx += p[0] / N; cy += p[1] / N }
  const size = Math.sqrt(sd.reduce((n, d) => n + (d > 0), 0)), rim = size * edgeWidth
  // l：沿著浸泡方向的深度，0 是最先碰到金屬的地方，1 是最遠的地方；q 是橫向
  const dx = Math.cos(from * Math.PI / 180), dy = Math.sin(from * Math.PI / 180), P = line.map((p) => p[0] * dx + p[1] * dy), hi = Math.max(...P), lo = Math.min(...P), span = hi - lo
  const Q = line.map((p) => -p[0] * dy + p[1] * dx), q0 = Math.min(...Q), q1 = Math.max(...Q)
  const level = (x, y) => (hi - (x * dx + y * dy)) / span, point = (l, q) => { const p = hi - l * span; return [p * dx - q * dy, p * dy + q * dx] }
  const put = (test) => { const im = g.createImageData(w, h); for (let i = 0; i < sd.length; i++) { im.data[i * 4] = 255; im.data[i * 4 + 3] = 255 * test(sd[i], i) } const t = canvasOf(w, h); ctxOf(t).putImageData(im, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(t, 0, 0) }

  // 外殼：貼著輪廓一圈，外側用大小不一的圓挖掉，圓和圓之間就剩下往外翹的尖角。越遠離金屬面越薄
  const shell = size * 0.17 * growth * thorns, wet = (l) => clamp(1.12 - (l - cover) * 1.5, 0, 1)
  put((d, i) => { const t = shell * wet(level(i % w, (i / w) | 0)); return clamp(d + (t < rim ? 0 : t) + 0.5) })
  g.globalCompositeOperation = 'destination-out'
  for (let i = rnd() * 40; i < N;) {
    const r = size * (0.09 + 0.2 * rnd() ** 1.4) * (0.55 + 0.75 * growth), [x, y] = at(i), [nx, ny] = normal(i)
    g.beginPath(); g.arc(x + nx * (r + rim * 0.5), y + ny * (r + rim * 0.5), r, 0, 7); g.fill(); i += r * (1.35 + 0.35 * rnd())
  }
  put((d) => clamp(d + 0.5)) // 其他分開的筆畫不要被挖掉
  // 液面：液面以上清空，邊緣用一排直立的橢圓挖，剩下一根一根往上爬的舌頭
  g.globalCompositeOperation = 'destination-out'
  if (cover < 0.99) {
    const top = [], cut = canvasOf(w, h), k = ctxOf(cut), ang = Math.atan2(dy, dx)
    const hole = (l, q, a, b) => { const [x, y] = point(l, q); k.beginPath(); k.ellipse(x, y, a, b, ang, 0, 7); k.fill() }
    for (let q = q0 - size * 0.1 * rnd(); q < q1 + size * 0.1;) { const b = size * (0.055 + 0.13 * rnd() ** 1.3), a = b * (1.5 + 1.3 * rnd()), l = cover + 0.05 * Math.sin(q / size * 5 + seed) + 0.05 * (rnd() - 0.5); top.push([l, q + b, a, b]); q += b * (1.72 + 0.2 * rnd()) }
    k.fillStyle = '#fff'; for (const [l, q, a, b] of top) hole(l + a / span, q, a, b)
    // 每兩個橢圓之間的舌頭高度不同
    k.beginPath(); const tall = (i) => top[i][0] + top[i][2] / span * (0.75 + 0.55 * rnd()); let first = true
    for (let i = 0; i < top.length; i++) { const [, q, , b] = top[i], l = tall(i); for (const s of [-0.9, 0, 0.9]) { const p = point(l, q + b * s); first ? k.moveTo(...p) : k.lineTo(...p); first = false } }
    k.lineTo(...point(3, q1 + S)); k.lineTo(...point(3, q0 - S)); k.closePath(); k.fill()
    // 液面以下幾個氣泡
    const n = cover > 0.3 ? 1 + (rnd() > 0.5) : 0, used = []
    for (let i = 0, t = 0; i < n && t < 300; t++) { const p = at(rnd() * N), u = rnd(), x = p[0] + (cx - p[0]) * u, y = p[1] + (cy - p[1]) * u, l = level(x, y), j = Math.round(y) * w + Math.round(x), r = Math.min(sd[j] - rim * 1.5, (cover - l) * span * 0.5, size * 0.085); if (r < size * 0.04 || used.some((o) => Math.hypot(o[0] - x, o[1] - y) < o[2] + r + rim)) continue; used.push([x, y, r]); k.beginPath(); k.ellipse(x, y, r * 1.2, r, ang, 0, 7); k.fill(); i++ }
    // 只在東西裡面挖，外殼的刺留著
    const inside = canvasOf(w, h), im = k.createImageData(w, h); for (let i = 0; i < sd.length; i++) im.data[i * 4 + 3] = 255 * clamp(sd[i] - rim * 0.55 + 0.5); ctxOf(inside).putImageData(im, 0, 0)
    k.globalCompositeOperation = 'destination-in'; k.drawImage(inside, 0, 0); g.drawImage(cut, 0, 0)
  }
  put((d, i) => { const t = rim * (0.5 + 0.35 * wet(level(i % w, (i / w) | 0))); return clamp(t - Math.abs(d) + 0.5) })

  // 刺：像彎刀一樣往外甩，轉彎越來越急，外側岔出倒鉤
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'
  const drops = [], m = S * 0.045, fits = (x, y, a, len, turn) => { for (let i = 0; i <= 60; i++) { const s = i / 60; a += turn * (0.35 + 2.2 * s ** 1.6) / 40; x += Math.cos(a) * len / 60; y += Math.sin(a) * len / 60; if (x < m || x > w - m || y < m || y > h - m) return false } return true }
  const blade = (x, y, a, len, width, turn, depth = 0) => {
    for (let i = 0; i < 9 && !fits(x, y, a, len, turn); i++) { len *= 0.86; turn *= 1.06; width *= 0.96 }
    const n = 60, L = [], R = [], ds = len / n, side = Math.sign(turn), x0 = x, y0 = y
    for (let i = 0; i <= n; i++) {
      const s = i / n, half = width * (1 - s) ** 1.25 * (1 + 0.9 * Math.sin(Math.PI * Math.min(1, s * 1.7))), px = -Math.sin(a), py = Math.cos(a)
      L.push([x + px * half * (side > 0 ? 0.6 : 1.4), y + py * half * (side > 0 ? 0.6 : 1.4)]); R.push([x - px * half * (side > 0 ? 1.4 : 0.6), y - py * half * (side > 0 ? 1.4 : 0.6)])
      if (depth < 1 && len > size * 0.3 && i === 24) blade(x - side * px * half * 0.5, y - side * py * half * 0.5, a - side * (0.55 + 0.25 * rnd()), len * (0.34 + 0.1 * rnd()), half * 0.7, side * 1.5, 1)
      a += side * Math.abs(turn) * (0.35 + 2.2 * s ** 1.6) / n * 1.5; x += Math.cos(a) * ds; y += Math.sin(a) * ds
    }
    g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); R.reverse().forEach((p) => g.lineTo(...p)); g.closePath(); g.fill()
    if (!depth) {
      tips.push([x, y, len]) // 甩出去的水滴
      for (let i = 0, r = width * (0.42 + 0.3 * rnd()), q = r * 2.4; i < 2 && r > 3.2; i++, r *= 0.5, q += r * 6) { const X = x + Math.cos(a) * q, Y = y + Math.sin(a) * q; if (len > size * 0.35 && X > m && X < w - m && Y > m && Y < h - m) drops.push([X, Y, r]) }
    }
  }
  const wide = blur(mask, w, h, size * 0.16), count = Math.round(3 + 6 * growth), gap = N / count * 0.6, chosen = []
  const cand = Array.from({ length: Math.ceil(N / 4) }, (_, i) => { const [x, y] = at(i * 4); return [i * 4, 0.75 - wide[clamp(Math.round(y), 0, h - 1) * w + clamp(Math.round(x), 0, w - 1)] + rnd() * 0.3 + 0.35 * wet(level(x, y))] }).sort((a, b) => b[1] - a[1])
  // 好幾塊（一排字）：每次挑離已經有刺的地方最遠的，刺才不會擠在同一個字上
  if (many) while (chosen.length < count && cand.length) { let b = 0, v = -9; cand.forEach(([i, s], k) => { const p = at(i), d = Math.min(...chosen.map((j) => Math.hypot(at(j)[0] - p[0], at(j)[1] - p[1])), S), q = s + Math.min(d / size, 1.6) * 0.8; if (q > v) { v = q; b = k } }); chosen.push(cand.splice(b, 1)[0][0]) }
  else for (const [i] of cand) { if (chosen.length >= count) break; if (chosen.every((j) => Math.min(Math.abs(i - j), N - Math.abs(i - j)) > gap)) chosen.push(i) }
  chosen.forEach((i, k) => {
    const [x, y] = at(i), [nx, ny] = normal(i), side = (x < cx ? -1 : 1) * (y < cy + size * 0.2 ? -1 : 1), big = k < 3 ? 1 : 0.55
    blade(x - nx * rim * 1.5, y - ny * rim * 1.5, Math.atan2(ny, nx) - side * (0.5 + 0.4 * rnd()), size * (0.62 + 0.5 * rnd()) * (0.4 + growth) * (big + 0.05), size * (0.05 + 0.025 * rnd()) * (0.5 + 0.8 * growth) * (0.35 + 0.65 * big), side * (0.8 + 0.7 * rnd()))
  })
  const im = g.getImageData(0, 0, w, h).data, raw = new Float32Array(w * h)
  for (let i = 0; i < raw.length; i++) raw[i] = im[i * 4 + 3] / 255
  const metal = webbing(raw, w, h, size * web), round = new Uint8Array(w * h)
  if (web > 0.015) fillHoles(metal, w, h, size * size * 0.011)
  g.clearRect(0, 0, w, h); for (const d of drops) { g.beginPath(); g.arc(...d, 0, 7); g.fill() }
  const di = g.getImageData(0, 0, w, h).data; for (let i = 0; i < metal.length; i++) if (di[i * 4 + 3]) { metal[i] = Math.max(metal[i], di[i * 4 + 3] / 255); round[i] = 1 }
  return { metal, sd, tips, round }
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
out vec2 uv; uniform float flip; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = vec2(p.x, mix(p.y, 1.-p.y, flip)); gl_Position = vec4(p*2.-1.,0,1); }`
const HEAD = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;
float lum(vec3 c){ return dot(c, vec3(.299,.587,.114)); }`
/** 保留邊緣的平滑（Kuwahara）：照片的雜訊和質感變成一塊一塊的顏色 */
const PAINT = `${HEAD}
uniform sampler2D src; uniform vec2 px; uniform float rad;
void main(){ vec3 m[8]; float s[8]; float n[8]; for(int k=0;k<8;k++){ m[k]=vec3(0); s[k]=0.; n[k]=0.; }
  int R=int(rad); for(int y=-R;y<=R;y++) for(int x=-R;x<=R;x++){ vec2 d=vec2(x,y); float r=length(d); if(r>rad) continue; vec3 c=texture(src,uv+d*px).rgb; float l=lum(c);
    float a=(atan(d.y,d.x)/6.2831853+.5)*8.; for(int k=0;k<8;k++){ float q=abs(mod(a-float(k)+4.,8.)-4.); float w=r<.5?1.:max(0.,1.-q)*exp(-r*r/(rad*rad*.5)); m[k]+=c*w; s[k]+=l*l*w; n[k]+=w; } }
  vec3 t=vec3(0); float W=0.; for(int k=0;k<8;k++){ vec3 c=m[k]/n[k]; float v=max(0.,s[k]/n[k]-lum(c)*lum(c)); float w=1./(1.+pow(v*2600.,3.)); t+=c*w; W+=w; } o=vec4(t/W,1.); }`
const TENSOR = `${HEAD}
uniform sampler2D src; uniform vec2 px; float l(vec2 d){ return lum(texture(src,uv+d*px).rgb); }
void main(){ float a=l(vec2(-1,-1)),b=l(vec2(0,-1)),c=l(vec2(1,-1)),d=l(vec2(-1,0)),e=l(vec2(1,0)),f=l(vec2(-1,1)),g=l(vec2(0,1)),h=l(vec2(1,1)); float x=(c+2.*e+h-a-2.*d-f)/4., y=(f+2.*g+h-a-2.*b-c)/4.; o=vec4(x*x,y*y,x*y,1.); }`
const SMOOTH = `${HEAD}
uniform sampler2D src; uniform vec2 px; void main(){ vec4 s=vec4(0); float W=0.; for(int y=-5;y<=5;y++) for(int x=-5;x<=5;x++){ float w=exp(-float(x*x+y*y)/14.); s+=texture(src,uv+vec2(x,y)*px*1.5)*w; W+=w; } o=s/W; }`
/** 順著輪廓方向找線（FDoG）：斷掉的邊會接成一筆 */
const INK = `${HEAD}
uniform sampler2D src, flow; uniform vec2 px; uniform float wide;
vec2 tang(vec2 p){ vec3 t=texture(flow,p).xyz; float l=.5*(t.x+t.y+sqrt((t.x-t.y)*(t.x-t.y)+4.*t.z*t.z)); vec2 v=vec2(l-t.x,-t.z); return length(v)>1e-7?normalize(v):vec2(0,1); }
float dog(vec2 p){ vec2 t=tang(p), n=vec2(t.y,-t.x); float a=0.,b=0.,A=0.,B=0.; for(int i=-8;i<=8;i++){ float x=float(i)*.75; float l=lum(texture(src,p+n*x*px).rgb); float w1=exp(-x*x/(2.*wide*wide)), w2=exp(-x*x/(2.*wide*wide*2.56)); a+=l*w1; A+=w1; b+=l*w2; B+=w2; } return a/A-.985*b/B; }
void main(){ float s=dog(uv), W=1.; for(int k=0;k<2;k++){ vec2 p=uv; vec2 d=tang(p)*(k==0?1.:-1.); for(int i=1;i<=9;i++){ p+=d*px; float w=exp(-float(i*i)/32.); s+=dog(p)*w; W+=w; vec2 t=tang(p); d=dot(t,d)<0.?-t:t; } } s/=W; o=vec4(vec3(1.-smoothstep(-.012,.002,s)),1.); }`
/** 賽璐珞上色：亮度壓成幾階，暗部偏藍紫，顏色拉飽 */
const CEL = `${HEAD}
uniform sampler2D src, ink; uniform vec2 px; uniform float lo, hi;
vec4 smoother(sampler2D t){ vec2 p=uv/px-.5, f=fract(p); p-=f; vec2 f2=f*f, f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., d=f3/6., c=1.-a-b-d, s0=a+b, s1=c+d, q0=(p-.5+b/s0)*px, q1=(p+1.5+d/s1)*px; return (texture(t,q0)*s0.x+texture(t,vec2(q1.x,q0.y))*s1.x)*s0.y+(texture(t,vec2(q0.x,q1.y))*s0.x+texture(t,q1)*s1.x)*s1.y; }
void main(){ vec3 c=smoother(src).rgb; float l=clamp((lum(c)-lo)/max(.05,hi-lo),0.,1.); float q=l*4.; float f=floor(q); float s=f+smoothstep(.42,.58,q-f); float t=mix(.16,1.,pow(s/4.,.85));
  vec3 h=c/max(.02,lum(c)); h=mix(vec3(1.),h,1.32); vec3 r=clamp(h*t,0.,1.); r=mix(r*vec3(.80,.80,1.10)+vec3(.05,.02,.12),r,smoothstep(.12,.72,t)); r=mix(r,vec3(1.),smoothstep(.93,.99,l)*.85);
  o=vec4(clamp(r,0.,1.), smoothstep(.22,.78,smoother(ink).r)); }`
const MAIN = `${HEAD}
uniform sampler2D field, body, photo, cel, lut; uniform vec2 grid, res; uniform float time, dip, fringe, tint, wob, lineW, live, edge; uniform vec3 ink; uniform int back, view; uniform vec4 stars[8]; uniform vec4 frame;
const float PI=3.14159265;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
// 三次內插：反射會把雙線性的折角放大成一格一格
vec4 cubic(sampler2D t, vec2 u){ vec2 p=u*grid-.5, f=fract(p); p-=f; vec2 f2=f*f,f3=f2*f, a=(1.-3.*f+3.*f2-f3)/6., b=(4.-6.*f2+3.*f3)/6., d=f3/6., c=1.-a-b-d; vec2 s0=a+b,s1=c+d, t0=p-.5+b/s0+0., t1=p+1.5+d/s1; t0=(t0+.0)/grid+0.*u; t1=(t1)/grid; t0+=0.; vec2 o0=(p-1.+b/s0+.5)/grid, o1=(p+1.+d/s1+.5)/grid; return (texture(t,vec2(o0.x,o0.y))*s0.x+texture(t,vec2(o1.x,o0.y))*s1.x)*s0.y+(texture(t,vec2(o0.x,o1.y))*s0.x+texture(t,vec2(o1.x,o1.y))*s1.x)*s1.y; }
// 配色表是積分過的，兩點相減就是這一段的平均色：硬邊不會有鋸齒
vec3 lutAt(float x){ x=clamp(x,0.,1.)*1023.; float i=floor(x); return mix(texelFetch(lut,ivec2(int(i),0),0).rgb, texelFetch(lut,ivec2(min(int(i)+1,1023),0),0).rgb, x-i); }
vec3 band(float t, float w){ w=clamp(w,.0015,.45); t=clamp(t,w,1.-w); return (lutAt(t+w)-lutAt(t-w))/max(1e-5,min(1.,t+w)-max(0.,t-w)); }
vec2 swirl(vec2 g){ vec2 q=g*.0105; float t=time*.55; for(int i=0;i<4;i++){ float k=float(i); q+=.62*vec2(sin(q.y*1.55+t*(.6+.1*k)+k*1.7), cos(q.x*1.35-t*(.5+.08*k)+k*2.3)); } return vec2(sin(q.x*1.2), cos(q.y*1.2)); }
vec3 chrome(vec3 n, vec2 g, float thick, vec3 near){
  n=normalize(vec3(n.xy+swirl(g)*(.10+.20*smoothstep(.0,.35,thick)), n.z)); vec3 r=vec3(2.*n.z*n.xy, 2.*n.z*n.z-1.);
  float t=.5+.5*clamp(-r.y*.9+r.x*.28,-1.,1.); t+=.05*sin(r.x*3.+g.x*.008); float w=max(fwidth(t)*.75,.0015); w=min(w,.12);
  vec3 c=vec3(band(t+fringe,w).r, band(t,w).g, band(t-fringe,w).b); float l=lum(c);
  c=mix(c, c*(.35+1.1*near), tint*4.*(1.-l)*l*2.); return c; }
float front(vec2 p){ return (p.x*.94+(p.y-.5)*.28+.03*sin(p.y*7.+time*.7)+.018*sin(p.y*17.-time*1.1)) - (dip*1.5-.25); }
float dots(vec2 g, float s, float v){ vec2 q=mat2(.7071,-.7071,.7071,.7071)*g/s; vec2 f=fract(q)-.5; float r=sqrt(clamp(v,0.,1.)/PI)*1.18; float d=length(f)-r; return 1.-smoothstep(-.7,.7,d/max(1e-4,fwidth(q.x))); }
vec4 over(vec4 a, vec4 b){ return vec4(b.rgb+a.rgb*(1.-b.a), b.a+a.a*(1.-b.a)); } // 預乘
vec4 pre(vec3 c, float a){ return vec4(c*a,a); }
vec3 sky(vec2 p){ float asp=grid.x/grid.y; vec3 c=mix(vec3(.36,.56,.92),vec3(.98,.74,.84),smoothstep(-.1,1.05,p.y)); c=mix(c,vec3(1.,.93,.86),smoothstep(.72,1.1,p.y)*.7);
  float y=p.y; p.x*=asp; float f=fbm(vec2(p.x*2.6+time*.008,y*4.6))+ .28*fbm(p*11.); float d=f-(.92-.42*smoothstep(.25,1.,y)); float e=fbm(vec2(p.x*2.6+.045,y*4.6-.12))+.28*fbm(p*11.+.4)-(.92-.42*smoothstep(.25,1.,y));
  float a=smoothstep(0.,.012,d); vec3 k=mix(vec3(.80,.74,.93),vec3(1.,.985,.97),smoothstep(-.01,.02,d-e+.02)); return mix(c,k,a*.95); }
void main(){
  vec2 g=uv*grid, p=uv; float pxl=grid.x/res.x; // 一個螢幕像素等於幾個網格 px
  float fr=front(p), two=1.-smoothstep(-.001,.001,fr); float seam=(dip>.001&&dip<.999)?1.:0.;
  vec2 warp=swirl(g*.4+40.)*wob/grid; vec4 bd0=texture(body,uv); warp*=smoothstep(0.,60.,-bd0.x*${UNIT}.)+.12;
  vec4 f=cubic(field,uv+warp); vec4 bd=cubic(body,uv+warp*.12); float dS=bd.x*${UNIT}., dM=f.w*${UNIT}.;
  // 背景
  vec4 c=vec4(0);
  if(back==1){ float v=vn(g*.7)*.5+vn(g*2.3)*.5; vec3 b=vec3(.028,.027,.036)+.02*v; vec2 q=vec2(g.x*.9+g.y*.35,g.y-g.x*.35); b+=.10*step(.9975,vn(vec2(q.x*.016,q.y*.9)))*vn(q*.05); c=vec4(b,1.); }
  if(back==2) c=vec4(vec3(.965,.968,.985),1.);
  if(back==3) c=vec4(sky(p),1.);
  if(back==4||back==5){ c=vec4(.98,.98,.99,1.); }
  if(back==4&&view==0){ vec2 d=p-.5; d.x*=grid.x/grid.y; float a=atan(d.y,d.x)*42., k=floor(a), r=length(d); float h=hash(vec2(k,3.)); float e=abs(fract(a)-.5)*2.; float L=.34+.16*h+.05*step(.6,fract(h*7.)); float th=smoothstep(L,L+.42,r)*(.35+.65*hash(vec2(k,9.))); float ln=1.-smoothstep(th-.04,th+.04,e); c.rgb=mix(c.rgb,ink,ln*step(L,r)); }
  if(view>0) c=vec4(0);
  if(back==5&&view==0){ float v=smoothstep(.05,1.15,p.y+.25*(p.x-.5)); c.rgb=mix(c.rgb,mix(ink,vec3(.55,.6,.9),.35),dots(g,9.,v*.62)); }
  // 真實的那一側：原本的照片
  vec4 ph=texture(photo,uv); float inF=step(frame.x,uv.x)*step(uv.x,frame.z)*step(frame.y,uv.y)*step(uv.y,frame.w);
  vec4 A=over(c,pre(ph.rgb,ph.a*inF));
  if(view==4){ o=pre(ph.rgb,ph.a*inF); return; }
  if(view==1){ float k=smoothstep(-1.,1.,dS); o=pre(ph.rgb,ph.a*inF*k); return; }
  if(view==2){ o=pre(ink,smoothstep(-1.,1.,dM)); return; }
  // 二次元的那一側
  float aa=pxl*.75; vec4 B=c; float on=smoothstep(-aa,aa,dS);
  vec4 ce=texture(cel,uv); vec3 toon=ce.rgb;
  float sh=texture(field,uv-vec2(9.,13.)/grid).w*${UNIT}.; if(view==0) toon=mix(toon,toon*vec3(.52,.50,.74),smoothstep(-aa,aa,sh)); // 金屬落在東西上的影子，硬邊
  toon=mix(toon,ink,ce.a*smoothstep(.5,3.5,dS)*.92);
  float lw=lineW*(.75+.55*vn(g*.02+3.)); 
  B=over(B,pre(ink,smoothstep(-lw-aa,-lw+aa,dS))); B=over(B,pre(toon,on)); if(view==3){ o=B; return; }
  // 金屬
  float m=smoothstep(-aa,aa,dM); float uu=max(f.x,1e-5); vec3 n=normalize(vec3(-f.yz, 2.*sqrt(uu)+1e-3));
  vec2 gd=cubic(body,uv+warp).zw; n=normalize(mix(n,normalize(vec3(-gd*1.15,1.)),edge*bd.y*step(.0005,uu)*(1.-smoothstep(.10,.24,sqrt(uu))))); vec3 near=texture(cel,clamp(uv+n.xy*-.06,0.,1.)).rgb*step(-60.,dS)+vec3(.5)*step(dS,-60.);
  float dir=.8+.7*smoothstep(-.6,.8,-(gd.x*.5+gd.y)); float mw=lineW*dir*(.8+.4*vn(g*.03));
  B=over(B,pre(ink,smoothstep(-mw-aa,-mw+aa,dM)));
  vec3 mc=chrome(n,g,sqrt(uu),near); float sp=smoothstep(.93,.96,dot(n,normalize(vec3(-.42,-.62,.66)))); mc=mix(mc,vec3(1.),sp*m);
  B=over(B,pre(mc,m));
  // 亮點
  for(int i=0;i<8;i++){ vec4 s=stars[i]; if(s.z<=0.) continue; float tw=live>.5?pow(max(0.,sin(time*1.3+s.w)),6.):.75; vec2 d=abs(g-s.xy)/(s.z*(.35+.65*tw)+1e-3); float q=pow(d.x,.52)+pow(d.y,.52); float w=fwidth(q); B=over(B,pre(ink,(1.-smoothstep(1.16-w,1.16+w,q))*step(.04,tw)*(back==1||back==3?0.:1.))); B=over(B,pre(vec3(1.),(1.-smoothstep(1.-w,1.+w,q))*step(.04,tw))); }
  vec4 R=mix(A,B,two);
  // 交界：一條流動的金屬
  if(seam>.5){ float e=.75; float half_=(15.+9.*sin(p.y*9.+time*.9)+6.*sin(p.y*23.-time*1.7))*smoothstep(0.,.12,dip)*smoothstep(1.,.88,dip); float x=fr*grid.x; float dx=(front(p+vec2(1./grid.x,0.))-fr)*grid.x, dy=(front(p+vec2(0.,1./grid.y))-fr)*grid.x; float d=(half_-abs(x));
    float us=max(1e-3,(half_*half_-x*x)*2.); vec3 ns=normalize(vec3(4.*x*vec2(dx,dy), 2.*sqrt(us))); R=over(R,pre(ink,smoothstep(-lineW-aa,-lineW+aa,d))); R=over(R,pre(chrome(ns,g,sqrt(us)/${UNIT}.,vec3(.6)),smoothstep(-aa,aa,d))); }
  o=R; }`

// ───────────────────────── 畫布
class Metal {
  constructor(canvas = document.createElement('canvas')) {
    this.canvas = canvas
    const gl = this.gl = canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('This browser has no WebGL2')
    gl.getExtension('EXT_color_buffer_float'); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    const shader = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
    const program = (frag) => { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return { p, loc: {} } }
    this.prog = Object.fromEntries(Object.entries({ PAINT, TENSOR, SMOOTH, INK, CEL, MAIN }).map(([k, s]) => [k, program(s)]))
    gl.bindVertexArray(gl.createVertexArray())
    this.tex = {}; this.state = { look: 'silver', backdrop: 'none', dip: 1, cover: 0.4, growth: 0.6, seed: 1, from: 90, web: 0.03, line: 2.4, wobble: 5, edge: 0.35 }
  }
  texture(name, w, h, data, { float = false, linear = true } = {}) {
    const gl = this.gl; if (this.tex[name]) gl.deleteTexture(this.tex[name].t)
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t)
    if (data instanceof HTMLCanvasElement) { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, data) }
    else gl.texImage2D(gl.TEXTURE_2D, 0, float === 32 ? gl.RGBA32F : float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, float ? gl.FLOAT : gl.UNSIGNED_BYTE, data ?? null)
    for (const k of ['MIN', 'MAG']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}_FILTER`], linear ? gl.LINEAR : gl.NEAREST)
    for (const k of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_WRAP_${k}`], gl.CLAMP_TO_EDGE)
    return (this.tex[name] = { t, w, h })
  }
  draw(name, uniforms, target) {
    const gl = this.gl, prog = this.prog[name]; gl.useProgram(prog.p); let unit = 0
    for (const [k, v] of Object.entries({ ...uniforms, flip: target ? 0 : 1 })) {
      const l = prog.loc[k] ??= gl.getUniformLocation(prog.p, k)
      if (v?.t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.t); gl.uniform1i(l, unit++) } else if (k === 'back' || k === 'view') gl.uniform1i(l, v)
      else if (k === 'stars') gl.uniform4fv(l, v); else if (Array.isArray(v)) gl[`uniform${v.length}f`](l, ...v); else gl.uniform1f(l, v)
    }
    this.fbo ??= gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, target ? this.fbo : null)
    if (target) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.t, 0)
    gl.viewport(0, 0, target?.w ?? this.canvas.width, target?.h ?? this.canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  /** photo：畫布，mask：同尺寸的畫布（alpha 是東西） */
  load(photo, mask, { ratio = 1, fill = 0.56 } = {}) {
    ratio = clamp(ratio, 0.5, 2); const w = Math.round(ratio >= 1 ? GRID * ratio : GRID), h = Math.round(ratio >= 1 ? GRID : GRID / ratio)
    const md = ctxOf(mask).getImageData(0, 0, mask.width, mask.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1
    for (let y = 0, i = 3; y < mask.height; y++) for (let x = 0; x < mask.width; x++, i += 4) if (md[i] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    if (x1 < 0) throw new Error('Nothing to dip: the mask is empty')
    const s = Math.min(w * fill / (x1 - x0 + 1), h * fill / (y1 - y0 + 1)), ox = w / 2 - (x0 + x1 + 1) / 2 * s, oy = h / 2 - (y0 + y1 + 1) / 2 * s
    const place = (src, k) => { const c = canvasOf(w * k, h * k), g = ctxOf(c); g.imageSmoothingQuality = 'high'; g.drawImage(src, ox * k, oy * k, mask.width * s * k, mask.height * s * k); return c }
    this.place = { w, h, ox, oy, dw: mask.width * s, dh: mask.height * s }; this.grid = [w, h]; this.frame = [ox / w, oy / h, (ox + mask.width * s) / w, (oy + mask.height * s) / h].map((v) => clamp(v))
    const m = ctxOf(place(mask, 1)).getImageData(0, 0, w, h).data; this.mask = new Float32Array(w * h); for (let i = 0; i < this.mask.length; i++) this.mask[i] = m[i * 4 + 3] / 255
    this.paint(place(photo, 1.5)); this.shape(); return this
  }
  /** 照片 → 賽璐珞 */
  paint(photo) {
    const w = photo.width, h = photo.height, px = [1 / w, 1 / h], d = ctxOf(photo).getImageData(0, 0, w, h).data, hist = new Uint32Array(256); let n = 0
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) if (this.mask[Math.min(this.grid[1] - 1, (y / 1.5) | 0) * this.grid[0] + Math.min(this.grid[0] - 1, (x / 1.5) | 0)] > 0.5) { hist[(d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0]++; n++ }
    const pct = (q) => { let s = 0; for (let i = 0; i < 256; i++) { s += hist[i]; if (s >= n * q) return i / 255 } return 1 }
    // 透明的地方先鋪上東西的平均色，免得邊緣畫出一圈假的線
    const base = canvasOf(w, h), g = ctxOf(base); g.fillStyle = '#b8b8c0'; g.fillRect(0, 0, w, h); g.drawImage(photo, 0, 0)
    const src = this.texture('photo', w, h, photo), full = this.texture('base', w, h, base), t = (k, f) => this.texture(k, w, h, null, { float: f })
    const a = t('p1'), b = t('p2'), k = t('k1', true), k2 = t('k2', true), ink = t('ink'), cel = this.texture('cel', w * 2, h * 2, null) // 分階在兩倍大的地方做，色塊的邊才銳利
    this.draw('PAINT', { src: full, px, rad: 6 }, a); this.draw('PAINT', { src: a, px, rad: 5 }, b)
    this.draw('TENSOR', { src: b, px }, k); this.draw('SMOOTH', { src: k, px }, k2); this.draw('INK', { src: b, flow: k2, px, wide: 1.25 }, ink)
    this.draw('CEL', { src: b, ink, px, lo: pct(0.02), hi: pct(0.97) }, cel); return src
  }
  /** 遮罩 → 金屬的立體形狀 */
  shape() {
    const [w, h] = this.grid, { metal, sd: raw, tips, round } = grow(this.mask, w, h, this.state), dM = blur(distance(metal, w, h), w, h, 1, 1), sd = blur(raw, w, h, 1, 1), solid = dM.map((d) => clamp(d + 0.5))
    const u = blur(extend(inflate(solid, w, h, dM), solid, dM, w, h), w, h, 1, 2)
    const slope = blur(dM, w, h, 1, 2), f = new Float32Array(w * h * 4), b = new Float32Array(w * h * 4), K = UNIT * UNIT
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const l = u[i - (x > 0)], r = u[i + (x < w - 1)], t = u[y ? i - w : i], d = u[y < h - 1 ? i + w : i]
      f[i * 4] = u[i] / K; f[i * 4 + 1] = (r - l) / 2 / UNIT; f[i * 4 + 2] = (d - t) / 2 / UNIT; f[i * 4 + 3] = dM[i] / UNIT; b[i * 4] = sd[i] / UNIT; b[i * 4 + 1] = round?.[i] ? 0 : 1
      b[i * 4 + 2] = (slope[i + (x < w - 1)] - slope[i - (x > 0)]) / 2; b[i * 4 + 3] = (slope[y < h - 1 ? i + w : i] - slope[y ? i - w : i]) / 2
    }
    this.texture('field', w, h, f, { float: true }); this.texture('body', w, h, b, { float: true })
    const rnd = random(this.state.seed + 77); this.stars = new Float32Array(32)
    tips.sort((a, b) => b[2] - a[2]).slice(0, 3).forEach(([x, y, l], i) => this.stars.set([x, y, clamp(l * 0.16, 14, 44), rnd() * 6.28], i * 4)); this.metal = metal; this.tips = tips
  }
  lut(look) {
    if (this.lutName === look) return
    const { stops } = LOOKS[look], N = 1024, d = new Float32Array(N * 4); let s = [0, 0, 0]
    for (let i = 0; i < N; i++) { const t = i / (N - 1); let k = stops.findLastIndex((p) => p[0] <= t); k = Math.min(k, stops.length - 2); const [a, ca] = stops[k], [b, cb] = stops[k + 1], q = b > a ? (t - a) / (b - a) : 1, A = rgb(ca), B = rgb(cb); s = s.map((v, j) => v + (A[j] + (B[j] - A[j]) * q) / (N - 1)); d.set([...s, 1], i * 4) }
    this.texture('lut', N, 1, d, { float: 32, linear: false }); this.lutName = look
  }
  render(time = 0, { live = true, view = 0 } = {}) {
    const s = this.state, L = LOOKS[s.look] ?? LOOKS.silver, { field, body, photo, cel } = this.tex; this.lut(LOOKS[s.look] ? s.look : 'silver')
    const gl = this.gl; gl.clearColor(0, 0, 0, 0)
    this.draw('MAIN', { field, body, photo, cel, lut: this.tex.lut, grid: this.grid, res: [this.canvas.width, this.canvas.height], time, dip: s.dip, fringe: L.fringe, tint: L.tint, wob: s.wobble, lineW: s.line, edge: s.edge, ink: rgb(L.ink), back: Math.max(0, BACKDROPS.indexOf(s.backdrop)), stars: this.stars, frame: this.frame, live: +live, view })
  }
}

/** 文字也可以丟進去 */
function textMask(text, font = '900 300px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif') {
  const m = ctxOf(canvasOf(1, 1)); m.font = font; const lines = text.split('\n'), size = +font.match(/(\d+)px/)[1], w = Math.max(...lines.map((l) => m.measureText(l).width)) + 40, c = canvasOf(w, size * 1.12 * lines.length + 60), g = ctxOf(c)
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#c9cde0'; lines.forEach((l, i) => g.fillText(l, c.width / 2, 30 + size * 1.12 * (i + 0.5))); return c
}

// ───────────────────────── <liquid-metal>
const loadImage = async (src) => { if (globalThis.location?.protocol === 'file:' && !/^(data|blob):/.test(src)) throw new Error('A page opened from disk cannot read image files. Embed the photo as a data: URL or use a local server'); const i = new Image(); if (!/^(data|blob):/.test(src)) i.crossOrigin = 'anonymous'; i.src = src; await i.decode(); const k = Math.min(1, 2400 / Math.max(i.naturalWidth, i.naturalHeight)), c = canvasOf(i.naturalWidth * k, i.naturalHeight * k); ctxOf(c).drawImage(i, 0, 0, c.width, c.height); return c }
const Base = globalThis.HTMLElement ?? class {}
const NUM = { cover: 0.4, growth: 0.6, seed: 1, from: 90, dip: 1, line: 2.4 }

/**
 * <liquid-metal src="duck.jpg" look="iris" backdrop="black" cover="0.4" play="once"></liquid-metal>
 * 事件：ready（detail 有 kind、sure、share）、error
 */
class LiquidMetal extends Base {
  static observedAttributes = ['src', 'text', 'look', 'backdrop', 'cover', 'growth', 'seed', 'from', 'dip', 'line', 'outline', 'keep', 'drop', 'fill', 'label', 'drag']
  #time = 0; #last = 0; #raf = 0; #seen = false; #job = 0; #start = null; #image = null; #mask = null; #hints = { keep: [], drop: [] }
  constructor() {
    super(); const root = this.attachShadow({ mode: 'open' })
    root.innerHTML = '<style>:host{display:block;aspect-ratio:1;position:relative;contain:layout paint}canvas{display:block;width:100%;height:100%}</style><canvas></canvas>'
    this.canvas = root.querySelector('canvas'); this.setAttributeOnce = (k, v) => this.hasAttribute(k) || this.setAttribute(k, v)
  }
  get still() { return matchMedia('(prefers-reduced-motion: reduce)').matches }
  #num(k) { const v = parseFloat(this.getAttribute(k)); return Number.isFinite(v) ? v : NUM[k] }
  connectedCallback() {
    this.setAttributeOnce('role', 'img'); this.#grab()
    try { this.metal ??= new Metal(this.canvas) } catch (e) { this.failed = e; this.#plain(); this.dispatchEvent(new CustomEvent('error', { detail: e })); return }
    this.io = new IntersectionObserver(([e]) => { this.#seen = e.isIntersecting; if (this.#seen) this.#tick() }, { rootMargin: '80px' }); this.io.observe(this)
    this.ro = new ResizeObserver(() => { clearTimeout(this.wait); this.wait = setTimeout(() => this.#resize(), this.ready ? 160 : 0) }); this.ro.observe(this)
  }
  /** 做不出來的時候放原本的照片或文字 */
  #plain() {
    this.plain?.remove()
    const src = this.getAttribute('src'), text = this.getAttribute('text'), el = document.createElement(text ? 'b' : 'img')
    if (text) el.textContent = text; else el.src = src ?? ''
    el.alt = ''; el.style.cssText = 'position:absolute;inset:0;margin:auto;max-width:100%;max-height:100%;width:fit-content;height:fit-content;font-size:3em'; el.onerror = () => el.remove(); this.plain = el; this.shadowRoot.append(el)
    this.setAttribute('aria-label', this.getAttribute('label') ?? text ?? '')
  }
  /** drag 屬性：在圖上左右拖，直接移動照片和二次元的分界 */
  #grab() {
    if (this.grabbed || !this.hasAttribute('drag')) return
    this.grabbed = true; this.style.touchAction = 'pan-y'; this.style.cursor = 'ew-resize'; let on = false
    const move = (e) => { const r = this.getBoundingClientRect(); this.dip = this.dipAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height) }
    this.addEventListener('pointerdown', (e) => { if (!this.hasAttribute('drag')) return; on = true; this.setPointerCapture(e.pointerId); move(e) })
    this.addEventListener('pointermove', (e) => on && move(e)); for (const k of ['pointerup', 'pointercancel']) this.addEventListener(k, () => { on = false })
  }
  disconnectedCallback() { this.io?.disconnect(); this.ro?.disconnect(); cancelAnimationFrame(this.#raf); this.#raf = 0 }
  attributeChangedCallback(k, a, b) {
    if (a === b || !this.metal) return
    if (['src', 'text', 'outline', 'keep', 'drop'].includes(k)) { if (k === 'src' || k === 'text') this.#hints = { keep: [], drop: [] }; this.#open() } else if (k === 'drag') this.#grab(); else if (k === 'fill') this.#place()
    else { const s = this.#sync(); if (this.ready && (k === 'cover' || k === 'growth' || k === 'seed' || k === 'from') && s) { clearTimeout(this.again); this.again = setTimeout(() => { this.metal.shape(); this.#paint(); this.dispatchEvent(new Event('shape')) }, 30) } else this.#paint() }
  }
  #sync() {
    const s = this.metal.state, text = !!this.getAttribute('text')
    for (const k in NUM) if (k !== 'dip' || this.#start === null) s[k] = this.#num(k)
    s.look = this.getAttribute('look') ?? 'silver'; s.backdrop = this.getAttribute('backdrop') ?? 'none'
    if (text && !this.hasAttribute('cover')) s.cover = 1
    Object.assign(s, text ? { web: 0.006, thorns: 0, edgeWidth: 0.01 } : { web: 0.03, thorns: 1, edgeWidth: 0.026 }); return true
  }
  #resize() {
    const r = this.getBoundingClientRect(); if (!r.width || !r.height) return
    const k = Math.min(devicePixelRatio || 1, 2, 1700 / Math.max(r.width, r.height)), w = Math.round(r.width * k), h = Math.round(r.height * k), ratio = r.width / r.height
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h }
    if (!this.#image) { if (!this.#job) this.#open() } else if (Math.abs(ratio - this.ratio) > 0.02) this.#place(); else this.#paint()
  }
  async #open() {
    const job = ++this.#job, text = this.getAttribute('text'), src = this.getAttribute('src'); if (!text && !src) return
    try {
      let info
      if (text) { await document.fonts?.ready; this.#image = this.#mask = textMask(text.replaceAll('\\n', '\n'), this.getAttribute('font') ?? undefined); info = { kind: 'text', sure: 1 } } else {
        const image = await loadImage(src); if (job !== this.#job) return
        await new Promise((r) => setTimeout(r)); const list = (k) => JSON.parse(this.getAttribute(k) || '[]'), o = list('outline'), cut = cutout(image, { keep: [...list('keep'), ...this.#hints.keep], drop: [...list('drop'), ...this.#hints.drop], outline: o.length ? o : undefined }); this.#image = image; this.#mask = cut.mask; info = cut
      }
      if (job !== this.#job) return
      this.info = info; this.setAttribute('aria-label', this.getAttribute('label') ?? text ?? ''); this.#place(); this.ready = true; this.plain?.remove(); this.plain = null; this.play(); this.dispatchEvent(new CustomEvent('ready', { detail: info }))
    } catch (e) { if (job !== this.#job) return; if (!this.ready) this.#plain(); this.dispatchEvent(new CustomEvent('error', { detail: e })) }
  }
  #place() {
    if (!this.#mask) return
    const r = this.getBoundingClientRect(); this.ratio = r.width / r.height || 1; this.#sync(); const f = parseFloat(this.getAttribute('fill'))
    this.metal.load(this.#image, this.#mask, { ratio: this.ratio, fill: Number.isFinite(f) ? f : this.getAttribute('text') ? 0.66 : 0.56 }); this.#paint(); this.dispatchEvent(new Event('shape'))
  }
  /** 從照片流到二次元，跑一次 */
  play() {
    const mode = this.getAttribute('play'); if (!mode || mode === 'none' || this.still) { this.#start = null; this.metal.state.dip = this.#num('dip'); return this.#paint() }
    this.#start = this.#time; this.metal.state.dip = 0; this.#tick()
  }
  /** 直接指定流到哪裡，會停掉自動播放 */
  set dip(v) { this.#start = null; this.metal.state.dip = clamp(v); this.#paint() }
  get dip() { return this.metal?.state.dip ?? 1 }
  /** 畫布上某一點（0..1）對應的 dip */
  dipAt(x, y) { return clamp((x * 0.94 + (y - 0.5) * 0.28 + 0.25) / 1.5) }
  /** 去背不準時：在那個位置刷一下。x、y、r 是畫布上的 0..1 */
  hint(kind, x, y, r = 0.03) {
    const f = this.metal.place; if (!f) return
    const p = [(x * f.w - f.ox) / f.dw, (y * f.h - f.oy) / f.dh, r * Math.max(f.w, f.h) / Math.max(f.dw, f.dh)], H = this.#hints, other = kind === 'drop' ? 'keep' : 'drop'
    H[other] = H[other].filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) > p[2]) // 後塗的蓋掉先塗的
    H[kind === 'drop' ? 'drop' : 'keep'].push(p)
  }
  recut() { return this.#open() }
  /** 步驟圖：1 剪下來 2 金屬的形狀 3 上色描線 4 原本的照片 */
  snapshot(view = 0) { const c = canvasOf(this.canvas.width, this.canvas.height); const d = this.metal.state.dip; this.metal.state.dip = 1; this.metal.render(this.#time, { live: false, view }); ctxOf(c).drawImage(this.canvas, 0, 0); this.metal.state.dip = d; this.#paint(); return c }
  #paint() { if (this.metal?.tex.field) this.metal.render(this.#time, { live: !this.still }) }
  #tick() {
    if (this.#raf || !this.#seen || !this.metal?.tex.field) return
    if (this.still) return this.#paint()
    this.#last = performance.now(); const step = (now) => {
      this.#raf = 0; if (!this.#seen || !this.isConnected) return
      this.#time += Math.min(0.05, (now - this.#last) / 1000); this.#last = now
      if (this.#start !== null) { const t = (this.#time - this.#start - 0.5) / 2.8, e = clamp(t); this.metal.state.dip = this.#num('dip') * (e * e * (3 - 2 * e)); if (t >= 1) { if (this.getAttribute('play') === 'loop' && t > 2.4) this.#start = this.#time; else if (this.getAttribute('play') !== 'loop') this.#start = null } }
      this.#paint(); this.#raf = requestAnimationFrame(step)
    }; this.#raf = requestAnimationFrame(step)
  }
  /** 輸出 PNG。size 是長邊，transparent 去掉背景 */
  async png({ size = 2048, transparent = false } = {}) {
    const { canvas: c, metal: m } = this, { width, height } = c, k = size / Math.max(width, height), b = m.state.backdrop, d = m.state.dip
    c.width = Math.round(width * k); c.height = Math.round(height * k); if (transparent) { m.state.backdrop = 'none'; m.state.dip = 1 }
    m.render(this.#time, { live: false }); const blob = await new Promise((r) => c.toBlob(r, 'image/png'))
    Object.assign(m.state, { backdrop: b, dip: d }); c.width = width; c.height = height; this.#paint(); return blob
  }
  /** 錄一段會循環的 WebM */
  async video({ seconds = 4, size = 1080, bits = 12e6 } = {}) {
    const { canvas: c, metal: m } = this, { width, height } = c, k = size / Math.max(width, height), on = this.#seen; this.#seen = false; cancelAnimationFrame(this.#raf); this.#raf = 0
    c.width = Math.round(width * k / 2) * 2; c.height = Math.round(height * k / 2) * 2; const t0 = this.#time, dip = m.state.dip
    const type = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)), parts = []
    // 第一次錄影編碼器還沒醒，會拿到空的檔案，再錄一次就好
    for (let go = 0; go < 3 && !parts.length; go++) {
      const rec = new MediaRecorder(c.captureStream(60), { mimeType: type, videoBitsPerSecond: bits }); rec.ondataavailable = (e) => e.data.size && parts.push(e.data); m.render(t0, {}); rec.start(200); const s = performance.now()
    await new Promise((done) => { const f = () => { const q = (performance.now() - s) / 1000 / seconds; if (q >= 1) return done(); m.render(t0 + (0.5 - 0.5 * Math.cos(q * 6.2832)) * seconds * 0.5, {}); requestAnimationFrame(f) }; f() })
    await new Promise((r) => { rec.onstop = r; rec.stop() }) }
    m.state.dip = dip; c.width = width; c.height = height; this.#seen = on; this.#paint(); this.#tick(); return new Blob(parts, { type })
  }
}
if (globalThis.customElements && !customElements.get('liquid-metal')) customElements.define('liquid-metal', LiquidMetal)

window.LiquidMetalKit = { LOOKS, BACKDROPS, random, distance, webbing, inflate, contours, contour, grow, cutout, Metal, textMask, LiquidMetal }
})()
