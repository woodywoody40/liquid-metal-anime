#!/usr/bin/env node
// 照片或文字 → 液態金屬的圖、影片或網頁。借用電腦裡的 Chrome 或 Edge 來畫，沒有相依套件
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const KIT = fileURLToPath(new URL('../assets/liquid-metal.js', import.meta.url))
const zh = /^zh/i.test([process.env.LIQUID_METAL_LANG, process.env.LC_ALL, process.env.LANG, Intl.DateTimeFormat().resolvedOptions().locale].find((l) => /^[a-z]{2}/i.test(l ?? '')))
const say = (a, b) => (zh ? a : b)
const LOOKS = ['silver', 'iris', 'sky', 'copper', 'gold'], BACKDROPS = ['none', 'black', 'white', 'sky', 'burst', 'tone']
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml' }
export const HELP = say(`用法：node render.mjs 照片.jpg -o 結果.png [選項]
      node render.mjs --text "金屬" -o 結果.png [選項]

輸出看副檔名：.png .jpg 圖片，.webm 會循環的影片，.html 可以拖的網頁（點兩下就能開）

  --look      ${LOOKS.join(' | ')}（預設 iris）
  --backdrop  ${BACKDROPS.join(' | ')}（預設 black，none 是透明）
  --cover     泡多深 0 到 1（照片預設 0.4，文字 1）
  --growth    刺多大 0 到 1（預設 0.6）
  --seed      換一種長法，任何數字（預設 1）
  --from      從哪邊泡：90 下、180 左、270 上、0 右
  --dip       0 是照片，1 是二次元，0.5 是一半一半（預設 1）
  --fill      東西占畫面多少（預設 0.56）
  --size      長邊幾像素（預設 2048）　--ratio 寬:高（預設 1:1）　--seconds 影片長度（預設 4）
  --font      文字的字型，例如 "900 300px Georgia"
  --sheet 6   一次畫 6 種長法排在一起，挑 seed 用
  --check     不畫金屬，只看去背剪得準不準，附座標格線
  --outline   大概圈一下東西 [[x,y],…]，座標 0 到 1。圈裡再圈一個就是洞 [[[x,y],…],[[x,y],…]]。點很多就存成檔案，寫 --outline 圈.json
  --keep、--drop  一定要留、一定要去掉的地方 "x,y,半徑 x,y,半徑"`, `Usage: node render.mjs photo.jpg -o out.png [options]
       node render.mjs --text "METAL" -o out.png [options]

The file extension picks the output: .png .jpg image, .webm looping video, .html draggable page that opens with a double click

  --look      ${LOOKS.join(' | ')} (default iris)
  --backdrop  ${BACKDROPS.join(' | ')} (default black, none is transparent)
  --cover     dip depth, 0 to 1 (default 0.4 for photos, 1 for text)
  --growth    spike size, 0 to 1 (default 0.6)
  --seed      any number, grows a different shape (default 1)
  --from      side the metal comes from: 90 below, 180 left, 270 above, 0 right
  --dip       0 is the photo, 1 is anime, 0.5 is half and half (default 1)
  --fill      how much of the frame the object takes (default 0.56)
  --size      long side in pixels (default 2048)   --ratio w:h (default 1:1)   --seconds video length (default 4)
  --font      font for text, for example "900 300px Georgia"
  --sheet 6   draw 6 shapes side by side to choose a seed
  --check     no metal, only show how good the cutout is, with a coordinate grid
  --outline   rough outline of the object [[x,y],…], coordinates 0 to 1. A ring inside a ring is a hole [[[x,y],…],[[x,y],…]]. For many points save a file: --outline ring.json
  --keep, --drop  spots that must stay or go "x,y,radius x,y,radius"`)

class Usage extends Error {}
const number = (v, name, lo, hi) => { const n = Number(v); if (v === '' || !Number.isFinite(n) || n < lo || n > hi) throw new Usage(say(`--${name} 要是 ${lo} 到 ${hi} 的數字，收到 ${v}`, `--${name} must be a number from ${lo} to ${hi}, got ${v}`)); return n }
const oneOf = (v, name, list) => { if (!list.includes(v)) throw new Usage(say(`--${name} 只能是 ${list.join('、')}，收到 ${v}`, `--${name} must be one of ${list.join(', ')}, got ${v}`)); return v }
const spots = (v, name) => v.trim().split(/\s+/).map((s) => { const p = s.split(',').map(Number); if (p.length < 2 || p.length > 3 || p.some((n) => !(n >= 0 && n <= 1))) throw new Usage(say(`--${name} 要寫成 "x,y,半徑"，都是 0 到 1，收到 ${s}`, `--${name} takes "x,y,radius", all from 0 to 1, got ${s}`)); return p })
const point = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && n >= 0 && n <= 1)

/** 指令 → 要做的事。寫錯會丟出 Usage */
export function parse(argv) {
  const s = (o = {}) => ({ type: 'string', ...o }); let a
  try { a = parseArgs({ args: argv, allowPositionals: true, options: { out: s({ short: 'o' }), text: s(), look: s(), backdrop: s(), cover: s(), growth: s(), seed: s(), from: s(), dip: s(), fill: s(), size: s(), ratio: s(), seconds: s(), font: s(), sheet: s(), check: { type: 'boolean' }, outline: s(), keep: s(), drop: s(), help: { type: 'boolean', short: 'h' } } }) } catch (e) { throw new Usage(e.message) }
  const v = a.values, photo = a.positionals[0]
  if (v.help) return { help: true }
  if (!photo && !v.text) throw new Usage(say('要給一張照片，或用 --text 給文字', 'Give a photo, or text with --text'))
  if (a.positionals.length > 1) throw new Usage(say(`一次一張照片，多了 ${a.positionals.slice(1).join(' ')}`, `One photo at a time, extra: ${a.positionals.slice(1).join(' ')}`))
  if (photo && v.text) throw new Usage(say('照片和 --text 只能選一個', 'Use either a photo or --text, not both'))
  if (v.check && v.text) throw new Usage(say('文字不用去背，--check 是給照片用的', 'Text needs no cutout, --check is for photos'))
  if (photo && !existsSync(photo)) throw new Usage(say(`找不到 ${photo}`, `Cannot find ${photo}`))
  const type = photo && MIME[extname(photo).toLowerCase()]
  if (photo && !type) throw new Usage(say(`瀏覽器讀不了 ${extname(photo) || photo}，請先轉成 JPG 或 PNG`, `Browsers cannot read ${extname(photo) || photo}, convert it to JPG or PNG first`))
  const out = resolve(v.out ?? (v.check ? 'check.png' : 'liquid-metal.png')), kind = extname(out).toLowerCase()
  oneOf(kind, 'out', ['.png', '.jpg', '.webm', '.html'])
  if (photo && resolve(photo) === out) throw new Usage(say('輸出和原本的照片是同一個檔案，換個名字', 'The output would overwrite the photo, use another name'))
  if ((v.check || v.sheet) && !['.png', '.jpg'].includes(kind)) throw new Usage(say('--check 和 --sheet 只能存成 .png 或 .jpg', '--check and --sheet can only be saved as .png or .jpg'))
  const ratio = (v.ratio ?? '1:1').match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/); if (!ratio || !(ratio[1] / ratio[2] >= 0.5 && ratio[1] / ratio[2] <= 2)) throw new Usage(say('--ratio 要像 16:9，寬高差兩倍以內', '--ratio looks like 16:9, up to twice as wide or tall'))
  let outline
  if (v.outline) { try { outline = JSON.parse(/\.json$/i.test(v.outline) ? readFileSync(v.outline, 'utf8') : v.outline) } catch { outline = null } const rings = point(outline?.[0]) ? [outline] : outline; if (!Array.isArray(rings) || !rings.length || !rings.every((r) => Array.isArray(r) && r.length > 2 && r.every(point))) throw new Usage(say('--outline 要像 [[0.2,0.1],[0.8,0.1],[0.5,0.9]]，至少三個點，都是 0 到 1', '--outline looks like [[0.2,0.1],[0.8,0.1],[0.5,0.9]], at least three points, all from 0 to 1')) }
  const attrs = { look: oneOf(v.look ?? 'iris', 'look', LOOKS), backdrop: oneOf(v.backdrop ?? 'black', 'backdrop', BACKDROPS), growth: number(v.growth ?? 0.6, 'growth', 0, 1), seed: number(v.seed ?? 1, 'seed', 0, 1e9), from: number(v.from ?? 90, 'from', -360, 360), dip: number(v.dip ?? 1, 'dip', 0, 1) }
  if (v.cover !== undefined) attrs.cover = number(v.cover, 'cover', 0, 1)
  if (v.fill !== undefined) attrs.fill = number(v.fill, 'fill', 0.1, 1)
  if (v.text) { attrs.text = v.text; if (v.font) attrs.font = v.font }
  if (outline) attrs.outline = JSON.stringify(outline)
  for (const k of ['keep', 'drop']) if (v[k]) attrs[k] = JSON.stringify(spots(v[k], k))
  return { photo, type, out, kind, attrs, check: !!v.check, sheet: v.sheet === undefined ? 0 : Math.round(number(v.sheet, 'sheet', 2, 12)), size: Math.round(number(v.size ?? (kind === '.webm' ? 1080 : 2048), 'size', 200, 4096)), ratio: ratio[1] / ratio[2], seconds: number(v.seconds ?? 4, 'seconds', 1, 20) }
}

export function findBrowser() {
  const e = process.env, win = [e.PROGRAMFILES, e['PROGRAMFILES(X86)'], e.LOCALAPPDATA].filter(Boolean)
  const list = [e.CHROME_PATH, ...(process.platform === 'win32' ? win.flatMap((d) => [join(d, 'Google/Chrome/Application/chrome.exe'), join(d, 'Microsoft/Edge/Application/msedge.exe')])
    : process.platform === 'darwin' ? ['Google Chrome', 'Microsoft Edge', 'Chromium', 'Brave Browser'].map((n) => `/Applications/${n}.app/Contents/MacOS/${n}`)
      : (e.PATH ?? '').split(':').flatMap((d) => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map((n) => join(d, n))))]
  return list.find((p) => p && existsSync(p))
}

const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const markup = (attrs) => Object.entries(attrs).map(([k, v]) => ` ${k}="${escape(v)}"`).join('')
/** 單一檔案的網頁：元件和照片都包在裡面 */
export function html({ photo, type, attrs }) {
  const src = photo ? { src: `data:${type};base64,${readFileSync(photo).toString('base64')}` } : {}, dark = attrs.backdrop === 'black'
  const label = attrs.text ?? basename(photo, extname(photo)), code = readFileSync(KIT, 'utf8').replace(/<\/script/gi, '<\\/script')
  return `<!doctype html>\n<html lang="${zh ? 'zh-Hant' : 'en'}">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${escape(label)}</title>\n<style>html,body{height:100%;margin:0;background:${dark ? '#08080a' : '#f6f6fa'}}body{display:grid;place-items:center}liquid-metal{width:min(100vw,200vh);height:min(100vh,200vw);aspect-ratio:auto}</style>\n<liquid-metal${markup({ ...attrs, ...src, label, play: 'once', drag: '' })}></liquid-metal>\n<script type="module">\n${code}\n</script>\n</html>\n`
}

/** 在瀏覽器裡跑的部分：畫好之後把檔案送回來 */
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>addEventListener('error', (e) => fetch('fail', { method: 'POST', body: e.message || 'script error' }), true)</script><script type="module">
import './kit.js'
const post = (path, body, info) => fetch(path, { method: 'POST', body, headers: info ? { 'x-info': encodeURIComponent(JSON.stringify(info)) } : {} })
const once = (el, name) => new Promise((ok, no) => { el.addEventListener(name, (e) => ok(e.detail), { once: true }); el.addEventListener('error', (e) => no(e.detail), { once: true }) })
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), blob = (c, t) => new Promise((r) => c.toBlob(r, t, 0.93))
try {
  const job = await (await fetch('job.json')).json(), el = document.createElement('liquid-metal'), w = job.ratio >= 1 ? 900 : 900 * job.ratio
  el.style.cssText = 'width:' + w + 'px;height:' + w / job.ratio + 'px'; for (const [k, v] of Object.entries(job.attrs)) el.setAttribute(k, v); if (job.photo) el.setAttribute('src', 'photo')
  if (job.check) { el.setAttribute('dip', 1); el.setAttribute('cover', 0.4) }
  const ready = once(el, 'ready'); document.body.append(el); const info = await ready, jpg = job.kind === '.jpg' ? 'image/jpeg' : 'image/png'
  let out
  if (job.check) {
    const i = new Image(); i.src = 'photo'; await i.decode(); const k = 1000 / Math.max(i.naturalWidth, i.naturalHeight), W = Math.round(i.naturalWidth * k), H = Math.round(i.naturalHeight * k), c = canvas(W * 2 + 20, H), g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, H); g.drawImage(i, 0, 0, W, H); g.font = 'bold 17px sans-serif'; g.lineWidth = 3
    for (let n = 1; n < 10; n++) { g.fillStyle = '#ffffff90'; g.fillRect(W * n / 10, 0, 1, H); g.fillRect(0, H * n / 10, W, 1); g.fillStyle = '#00000070'; g.fillRect(W * n / 10 + 1, 0, 1, H); g.fillRect(0, H * n / 10 + 1, W, 1); for (const [x, y] of [[W * n / 10 + 4, 18], [4, H * n / 10 - 5]]) { g.strokeStyle = '#000'; g.strokeText('.' + n, x, y); g.fillStyle = '#fff'; g.fillText('.' + n, x, y) } }
    const cut = canvas(W, H), q = cut.getContext('2d'); q.drawImage(info.mask, 0, 0, W, H); q.globalCompositeOperation = 'source-in'; q.drawImage(i, 0, 0, W, H); g.fillStyle = '#ff00ff'; g.fillRect(W + 20, 0, W, H); g.drawImage(cut, W + 20, 0); out = await blob(c, jpg)
  } else if (job.sheet) {
    const cols = Math.ceil(Math.sqrt(job.sheet * 1.4)), cw = 520, ch = Math.round(cw / job.ratio), c = canvas(cols * cw, Math.ceil(job.sheet / cols) * ch), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    for (let n = 0; n < job.sheet; n++) { if (n) { const shape = once(el, 'shape'); el.setAttribute('seed', job.attrs.seed + n); await shape } const x = n % cols * cw, y = Math.floor(n / cols) * ch; g.drawImage(await createImageBitmap(await el.png({ size: 1040 })), x, y, cw, ch); g.font = 'bold 22px sans-serif'; g.fillStyle = '#000'; g.fillRect(x, y, g.measureText(job.attrs.seed + n).width + 20, 34); g.fillStyle = '#fff'; g.fillText(job.attrs.seed + n, x + 10, y + 25) }
    out = await blob(c, jpg)
  } else if (job.kind === '.webm') out = await el.video({ seconds: job.seconds, size: job.size })
  else {
    out = await el.png({ size: job.size }); if (job.kind === '.jpg') { const i = await createImageBitmap(out), c = canvas(i.width, i.height), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0); out = await blob(c, jpg) }
  }
  if (!out?.size) throw new Error('empty result')
  await post('done', out, { kind: info.kind, sure: info.sure, share: info.share })
} catch (e) { await post('fail', String(e?.message ?? e)) }
</script>`

export async function render(job, { browser = findBrowser(), timeout = 45_000 + job.seconds * 4000 } = {}) {
  if (!browser) throw new Error(say('找不到 Chrome 或 Edge。裝一個，或用 CHROME_PATH 指定位置', 'Chrome or Edge was not found. Install one, or set CHROME_PATH'))
  const token = randomBytes(16).toString('hex'), profile = mkdtempSync(join(tmpdir(), 'liquid-metal-')); let child, timer
  try {
    return await new Promise((ok, no) => {
      const files = { '': [PAGE, 'text/html; charset=utf-8'], 'kit.js': [readFileSync(KIT), 'text/javascript; charset=utf-8'], 'job.json': [JSON.stringify(job), 'application/json'], ...(job.photo ? { photo: [readFileSync(job.photo), job.type] } : {}) }
      const server = createServer((q, a) => {
        const path = q.url.startsWith(`/${token}/`) ? q.url.slice(token.length + 2) : null
        if (q.method === 'POST' && (path === 'done' || path === 'fail')) { const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => { a.end(); server.close(); server.closeAllConnections?.(); const body = Buffer.concat(parts); path === 'done' ? ok({ body, info: JSON.parse(decodeURIComponent(q.headers['x-info'])) }) : no(new Error(body.toString())) }); return }
        const f = files[path]; if (!f) { a.writeHead(404); return a.end() }
        a.writeHead(200, { 'content-type': f[1], 'cache-control': 'no-store' }); a.end(f[0])
      }).listen(0, '127.0.0.1', () => {
        child = spawn(browser, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--force-color-profile=srgb', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--window-size=1000,2000', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), `http://127.0.0.1:${server.address().port}/${token}/`], { stdio: 'ignore' })
        child.on('error', (e) => { server.close(); no(e) })
        timer = setTimeout(() => { server.close(); server.closeAllConnections?.(); no(new Error(say(`等了 ${timeout / 1000} 秒還沒畫完`, `Not finished after ${timeout / 1000} seconds`))) }, timeout)
      })
    })
  } finally { clearTimeout(timer); child?.kill(); await new Promise((r) => setTimeout(r, 300)); try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) } catch { /* 暫存資料夾，系統會自己清 */ } }
}

const MESSAGES = [[/WebGL2/, '這個瀏覽器的 WebGL2 不能用，換一個瀏覽器，用 CHROME_PATH 指定'], [/mask is empty/, '沒有找到東西。用 --check 看照片，再用 --outline 大概圈一下'], [/decode|source image/i, '這張圖打不開，請先轉成 JPG 或 PNG']]
const EN = [[/mask is empty/, 'No object found. Look at the photo with --check, then circle the object roughly with --outline'], [/decode|source image/i, 'That image would not open, convert it to JPG or PNG first']]
export async function main(argv) {
  let job
  try { job = parse(argv) } catch (e) { if (!(e instanceof Usage)) throw e; console.error(e.message); console.error(say('所有選項：node render.mjs --help', 'All options: node render.mjs --help')); return 2 }
  if (job.help) { console.log(HELP); return 0 }
  try {
    mkdirSync(dirname(job.out), { recursive: true })
    if (job.kind === '.html') { writeFileSync(job.out, html(job)); console.log(say(`寫好了 ${job.out}`, `Wrote ${job.out}`)); return 0 }
    const { body, info } = await render(job); writeFileSync(job.out, body); console.log(say(`寫好了 ${job.out}`, `Wrote ${job.out}`))
    if (info.kind === 'auto' || info.kind === 'outline') {
      console.log(say(`去背：邊緣把握 ${Math.round(info.sure * 100)}%，東西占照片 ${Math.round(info.share * 100)}%`, `Cutout: ${Math.round(info.sure * 100)}% of the edge is on a real edge, the object is ${Math.round(info.share * 100)}% of the photo`))
      if (!job.check) console.log(info.sure < 0.9 || info.share < 0.03 ? say('可能剪得不準。加 --check 看一下，再用 --outline 或 --keep、--drop 修', 'The cutout may be off. Look at it with --check, then fix it with --outline, --keep or --drop') : say('加 --check 可以看剪得準不準', 'Add --check to see the cutout'))
    }
    return 0
  } catch (e) { const hit = (zh ? MESSAGES : EN).find(([r]) => r.test(e.message)); console.error(hit?.[1] ?? e.message); return 1 }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2))
