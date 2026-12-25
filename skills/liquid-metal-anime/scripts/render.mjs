#!/usr/bin/env node
// 照片或文字 → 液態金屬的圖、影片、動態貼圖或網頁。借用電腦裡的 Chrome 或 Edge 來畫，沒有相依套件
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
const LOOKS = ['iris', 'silver', 'sky', 'copper', 'gold'], BACKDROPS = ['white', 'black', 'sky', 'none'], KINDS = ['.png', '.jpg', '.mp4', '.webm', '.webp', '.html']
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml' }
export const HELP = say(`用法：node render.mjs 照片.jpg -o 結果.png [選項]
      node render.mjs --text "金屬" -o 結果.png [選項]

輸出看副檔名：.png .jpg 圖片，.mp4 .webm 首尾相接的影片，.webp 會動的圖（可以透明），.html 可以轉的網頁（點兩下就能開）

  --look      ${LOOKS.join(' | ')}（預設 iris）
  --backdrop  ${BACKDROPS.join(' | ')}（預設 white，none 是透明）
  --object    photo 照片原色 | clay 變成白模（預設 photo）
  --cover     金屬包住多少 0 到 1（照片預設 0.35，文字 1）
  --growth    枝條甩多遠 0 到 1（預設 0.6，0 是沒有枝條）
  --seed      換一種長法，任何數字（預設 1）
  --from      從哪邊包上來：90 下、180 左、270 上、0 右
  --ribbon    on | off 繞著東西走的那一筆（照片預設 on，文字 off）
  --props 6   旁邊飄幾個白模，0 到 6　--cursors 3  幾個像素游標，0 到 4（透明背景預設都是 0）
  --yaw、--pitch  轉幾度（預設 0）　--turn sway | spin | none  影片怎麼轉（預設 sway）
  --flow      影片裡金屬從底部長出來，再流回去
  --fill      東西占畫面多少（照片預設 0.54，文字 0.7）　--puff 鼓多厚 0.03 到 0.4（預設看東西粗細）
  --size      長邊幾像素（圖 2048，影片 1080 或 1920，webp 640）　--ratio 寬:高（預設 1:1）　--seconds 影片長度（預設 4）
  --font      文字的字型，例如 "900 300px Georgia"
  --sheet 6   一次畫 6 種長法排在一起，挑 seed 用
  --check     不畫金屬，只看去背剪得準不準，附座標格線
  --outline   大概圈一下東西 [[x,y],…]，座標 0 到 1。圈裡再圈一個就是洞 [[[x,y],…],[[x,y],…]]。點很多就存成檔案，寫 --outline 圈.json
  --keep、--drop  一定要留、一定要去掉的地方 "x,y,半徑 x,y,半徑"`, `Usage: node render.mjs photo.jpg -o out.png [options]
       node render.mjs --text "METAL" -o out.png [options]

The file extension picks the output: .png .jpg image, .mp4 .webm looping video, .webp animated picture (can be transparent), .html page you can turn, opens with a double click

  --look      ${LOOKS.join(' | ')} (default iris)
  --backdrop  ${BACKDROPS.join(' | ')} (default white, none is transparent)
  --object    photo keeps the photo's colours | clay turns the object into a white model (default photo)
  --cover     how much metal covers, 0 to 1 (default 0.35 for photos, 1 for text)
  --growth    how far the branches swing out, 0 to 1 (default 0.6, 0 for none)
  --seed      any number, grows a different shape (default 1)
  --from      side the metal climbs from: 90 below, 180 left, 270 above, 0 right
  --ribbon    on | off, the stroke that winds around the object (default on for photos, off for text)
  --props 6   white clay shapes floating around, 0 to 6   --cursors 3  pixel cursors, 0 to 4 (both 0 on a transparent background)
  --yaw, --pitch  turn it, in degrees (default 0)   --turn sway | spin | none  movement in video (default sway)
  --flow      in video, the metal grows from below and flows back
  --fill      how much of the frame the object takes (default 0.54 for photos, 0.7 for text)   --puff  how thick it is, 0.03 to 0.4 (default depends on the object)
  --size      long side in pixels (images 2048, video 1080 or 1920, webp 640)   --ratio w:h (default 1:1)   --seconds video length (default 4)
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
const RANGE = { cover: [0, 1], growth: [0, 1], seed: [0, 1e9], from: [-360, 360], props: [0, 6], cursors: [0, 4], yaw: [-360, 360], pitch: [-60, 60], fill: [0.1, 1], puff: [0.03, 0.4] }
const CHOICE = { look: LOOKS, backdrop: BACKDROPS, object: ['photo', 'clay'], ribbon: ['on', 'off'], turn: ['sway', 'spin', 'none'] }

/** 指令 → 要做的事。寫錯會丟出 Usage */
export function parse(argv) {
  const s = (o = {}) => ({ type: 'string', ...o }), b = (o = {}) => ({ type: 'boolean', ...o }); let a
  try { a = parseArgs({ args: argv, allowPositionals: true, options: { out: s({ short: 'o' }), text: s(), ...Object.fromEntries([...Object.keys(RANGE), ...Object.keys(CHOICE), 'size', 'ratio', 'seconds', 'font', 'sheet', 'outline', 'keep', 'drop'].map((k) => [k, s()])), flow: b(), check: b(), help: b({ short: 'h' }) } }) } catch (e) { throw new Usage(e.message) }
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
  oneOf(kind, 'out', KINDS)
  if (photo && resolve(photo) === out) throw new Usage(say('輸出和原本的照片是同一個檔案，換個名字', 'The output would overwrite the photo, use another name'))
  if ((v.check || v.sheet) && !['.png', '.jpg'].includes(kind)) throw new Usage(say('--check 和 --sheet 只能存成 .png 或 .jpg', '--check and --sheet can only be saved as .png or .jpg'))
  const ratio = (v.ratio ?? '1:1').match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/), wide = ratio && ratio[1] / ratio[2]; if (!(wide >= 0.4 && wide <= 2.5)) throw new Usage(say('--ratio 要像 16:9，寬高差兩倍半以內', '--ratio looks like 16:9, up to 2.5 times as wide or tall'))
  let outline
  if (v.outline) { try { outline = JSON.parse(/\.json$/i.test(v.outline) ? readFileSync(v.outline, 'utf8') : v.outline) } catch { outline = null } const rings = point(outline?.[0]) ? [outline] : outline; if (!Array.isArray(rings) || !rings.length || !rings.every((r) => Array.isArray(r) && r.length > 2 && r.every(point))) throw new Usage(say('--outline 要像 [[0.2,0.1],[0.8,0.1],[0.5,0.9]]，至少三個點，都是 0 到 1', '--outline looks like [[0.2,0.1],[0.8,0.1],[0.5,0.9]], at least three points, all from 0 to 1')) }
  const attrs = { look: 'iris', backdrop: 'white', seed: 1 }
  for (const [k, list] of Object.entries(CHOICE)) if (v[k] !== undefined) attrs[k] = oneOf(v[k], k, list)
  for (const [k, [lo, hi]] of Object.entries(RANGE)) if (v[k] !== undefined) attrs[k] = number(v[k], k, lo, hi)
  if (attrs.backdrop === 'none' && ['.mp4', '.webm', '.jpg'].includes(kind)) throw new Usage(say(`${kind} 不能透明，靜態用 .png，會動的用 .webp`, `${kind} cannot be transparent. Use .png for a still, .webp for a moving picture`))
  if (v.text) { attrs.text = v.text; if (v.font) attrs.font = v.font }
  if (outline) attrs.outline = JSON.stringify(outline)
  for (const k of ['keep', 'drop']) if (v[k]) attrs[k] = JSON.stringify(spots(v[k], k))
  const usual = kind === '.webp' ? 640 : ['.mp4', '.webm'].includes(kind) ? (wide > 1.2 || wide < 0.84 ? 1920 : 1080) : 2048
  return { photo, type, out, kind, attrs, flow: !!v.flow, check: !!v.check, sheet: v.sheet === undefined ? 0 : Math.round(number(v.sheet, 'sheet', 2, 12)), size: Math.round(number(v.size ?? usual, 'size', 200, 4096)), ratio: wide, seconds: number(v.seconds ?? 4, 'seconds', 1, 20) }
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
export function html({ photo, type, attrs, flow }) {
  const src = photo ? { src: `data:${type};base64,${readFileSync(photo).toString('base64')}` } : {}, back = { black: '#000', sky: '#8f9fd6' }[attrs.backdrop] ?? '#fff'
  const label = attrs.text ?? basename(photo, extname(photo)), code = readFileSync(KIT, 'utf8').replace(/<\/script/gi, '<\\/script')
  return `<!doctype html>\n<html lang="${zh ? 'zh-Hant' : 'en'}">\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${escape(label)}</title>\n<style>html,body{height:100%;margin:0;background:${back}}liquid-metal{width:100%;height:100%;aspect-ratio:auto}</style>\n<liquid-metal${markup({ ...attrs, ...src, label, play: flow ? 'loop' : 'once', drag: '' })}></liquid-metal>\n<script type="module">\n${code}\n</script>\n</html>\n`
}

/** 在瀏覽器裡跑的部分：畫好之後把檔案送回來 */
const PAGE = `<!doctype html><meta charset="utf-8"><body style="margin:0"><script>addEventListener('error', (e) => fetch('fail', { method: 'POST', body: e.message || 'script error' }), true)</script><script type="module">
import './kit.js'
const post = (path, body, info) => fetch(path, { method: 'POST', body, headers: info ? { 'x-info': encodeURIComponent(JSON.stringify(info)) } : {} })
const once = (el, name) => new Promise((ok, no) => { el.addEventListener(name, (e) => ok(e.detail), { once: true }); el.addEventListener('error', (e) => no(e.detail), { once: true }) })
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), blob = (c, t) => new Promise((r) => c.toBlob(r, t, 0.93))
try {
  const job = await (await fetch('job.json')).json(), el = document.createElement('liquid-metal'), w = job.ratio >= 1 ? 600 : 600 * job.ratio, { size, ratio, seconds, flow } = job, jpg = job.kind === '.jpg' ? 'image/jpeg' : 'image/png'
  el.style.cssText = 'width:' + w + 'px;height:' + w / job.ratio + 'px'; for (const [k, v] of Object.entries(job.attrs)) if (job.kind.match(/mp4|webm|webp/) || k !== 'turn') el.setAttribute(k, v); if (job.photo) el.setAttribute('src', 'photo')
  if (!job.kind.match(/mp4|webm|webp/)) el.setAttribute('turn', 'none')
  const ready = once(el, 'ready'); document.body.append(el); const info = await ready; let out, told = 0; const progress = (q) => { if (q - told > 0.04) { told = q; post('alive', '') } }; post('alive', '')
  if (job.check) {
    const i = new Image(); i.src = 'photo'; await i.decode(); const k = 1000 / Math.max(i.naturalWidth, i.naturalHeight), W = Math.round(i.naturalWidth * k), H = Math.round(i.naturalHeight * k), c = canvas(W * 2 + 20, H), g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, H); g.drawImage(i, 0, 0, W, H); g.font = 'bold 17px sans-serif'; g.lineWidth = 3
    for (let n = 1; n < 10; n++) { g.fillStyle = '#ffffff90'; g.fillRect(W * n / 10, 0, 1, H); g.fillRect(0, H * n / 10, W, 1); g.fillStyle = '#00000070'; g.fillRect(W * n / 10 + 1, 0, 1, H); g.fillRect(0, H * n / 10 + 1, W, 1); for (const [x, y] of [[W * n / 10 + 4, 18], [4, H * n / 10 - 5]]) { g.strokeStyle = '#000'; g.strokeText('.' + n, x, y); g.fillStyle = '#fff'; g.fillText('.' + n, x, y) } }
    const cut = canvas(W, H), q = cut.getContext('2d'); q.drawImage(info.mask, 0, 0, W, H); q.globalCompositeOperation = 'source-in'; q.drawImage(i, 0, 0, W, H); g.fillStyle = '#ff00ff'; g.fillRect(W + 20, 0, W, H); g.drawImage(cut, W + 20, 0); out = await blob(c, jpg)
  } else if (job.sheet) {
    const cols = Math.ceil(Math.sqrt(job.sheet * 1.4)), cw = 520, ch = Math.round(cw / ratio), c = canvas(cols * cw, Math.ceil(job.sheet / cols) * ch), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    for (let n = 0; n < job.sheet; n++) { el.setAttribute('seed', job.attrs.seed + n); const x = n % cols * cw, y = Math.floor(n / cols) * ch; g.drawImage(await createImageBitmap(await el.png({ size: 1040, ratio, samples: 6 })), x, y, cw, ch); g.font = 'bold 22px sans-serif'; g.fillStyle = '#000'; g.fillRect(x, y, g.measureText(job.attrs.seed + n).width + 20, 34); g.fillStyle = '#fff'; g.fillText(job.attrs.seed + n, x + 10, y + 25); post('alive', '') }
    out = await blob(c, jpg)
  } else if (job.kind === '.webp') out = await el.webp({ seconds, size, ratio, flow, progress })
  else if (job.kind === '.mp4' || job.kind === '.webm') out = await el.video({ seconds, size, ratio, flow, progress, type: 'video/' + job.kind.slice(1) })
  else out = await el.png({ size, ratio, type: jpg })
  if (!out?.size) throw new Error('empty result')
  await post('done', out, { kind: info.kind, sure: info.sure, share: info.share })
} catch (e) { await post('fail', String(e?.message ?? e)) }
</script>`

export async function render(job, { browser = findBrowser(), timeout = 90_000 } = {}) {
  if (!browser) throw new Error(say('找不到 Chrome 或 Edge。裝一個，或用 CHROME_PATH 指定位置', 'Chrome or Edge was not found. Install one, or set CHROME_PATH'))
  const token = randomBytes(16).toString('hex'), profile = mkdtempSync(join(tmpdir(), 'liquid-metal-')); let child, timer
  try {
    return await new Promise((ok, no) => {
      const files = { '': [PAGE, 'text/html; charset=utf-8'], 'kit.js': [readFileSync(KIT), 'text/javascript; charset=utf-8'], 'job.json': [JSON.stringify(job), 'application/json'], ...(job.photo ? { photo: [readFileSync(job.photo), job.type] } : {}) }
      const close = () => { server.close(); server.closeAllConnections?.() }
      // 還在動就繼續等，太久沒消息才放棄
      const wait = () => { clearTimeout(timer); timer = setTimeout(() => { close(); no(new Error(say(`${timeout / 1000} 秒沒有進度，停下來了。把 --size 調小再試`, `No progress for ${timeout / 1000} seconds, so it was stopped. Try a smaller --size`))) }, timeout) }
      const server = createServer((q, a) => {
        const path = q.url.startsWith(`/${token}/`) ? q.url.slice(token.length + 2) : null
        if (q.method === 'POST' && path === 'alive') { q.resume(); a.end(); return wait() }
        if (q.method === 'POST' && (path === 'done' || path === 'fail')) { const parts = []; q.on('data', (d) => parts.push(d)); q.on('end', () => { a.end(); close(); const body = Buffer.concat(parts); path === 'done' ? ok({ body, info: JSON.parse(decodeURIComponent(q.headers['x-info'])) }) : no(new Error(body.toString())) }); return }
        const f = files[path]; if (!f) { a.writeHead(404); return a.end() }
        a.writeHead(200, { 'content-type': f[1], 'cache-control': 'no-store' }); a.end(f[0])
      }).listen(0, '127.0.0.1', () => {
        child = spawn(browser, ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--hide-scrollbars', '--force-color-profile=srgb', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--window-size=700,700', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), `http://127.0.0.1:${server.address().port}/${token}/`], { stdio: 'ignore' })
        child.on('error', (e) => { close(); no(e) }); wait()
      })
    })
  } finally { clearTimeout(timer); child?.kill(); await new Promise((r) => setTimeout(r, 300)); try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }) } catch { /* 暫存資料夾，系統會自己清 */ } }
}

const MESSAGES = [[/WebGL2/, '這個瀏覽器的 WebGL2 不能用，換一個瀏覽器，用 CHROME_PATH 指定', 'This browser has no working WebGL2. Point CHROME_PATH to another one'], [/mask is empty/, '沒有找到東西。用 --check 看照片，再用 --outline 大概圈一下', 'No object found. Look at the photo with --check, then circle the object roughly with --outline'], [/decode|source image/i, '這張圖打不開，請先轉成 JPG 或 PNG', 'That image would not open, convert it to JPG or PNG first'],
  [/cannot encode video\/mp4/, '這個瀏覽器不能存 MP4，改存 .webm，或用 CHROME_PATH 指定 Chrome、Edge', 'This browser cannot save MP4. Save a .webm, or point CHROME_PATH to Chrome or Edge'], [/graphics card stopped/, '顯示卡中途停了，把 --size 調小再試', 'The graphics card stopped, try a smaller --size']]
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
  } catch (e) { const hit = MESSAGES.find(([r]) => r.test(e.message)); console.error(hit?.[zh ? 1 : 2] ?? e.message); return 1 }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = await main(process.argv.slice(2))
