import '../skills/liquid-metal-anime/assets/liquid-metal.js'

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], t = JSON.parse($('#t').textContent)
const metal = $('#metal'), top = $('#top'), desk = $('#desk'), msg = $('#msg'), fixer = $('#fixer'), paint = $('#paint'), calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 900px)')
const say = (s = '') => { msg.textContent = s }
let url = null

// ── 主角站哪裡：寬螢幕讓到右邊，手機在中間。字很寬，標題先退場
const stand = () => { const text = metal.hasAttribute('text'); top.classList.toggle('word-on', text); for (const [k, v] of Object.entries(narrow.matches ? { shiftx: 0, fill: text ? 0.7 : 0.62, props: 5 } : text ? { shiftx: 0, fill: 0.66, props: 6 } : { shiftx: 0.14, fill: 0.52, props: 6 })) metal.setAttribute(k, v) }
narrow.addEventListener('change', stand); stand()
const show = ({ text, src, label }) => { metal.setAttribute('label', label); if (text) metal.setAttribute('text', text); else { metal.removeAttribute('text'); metal.setAttribute('src', src) } stand() }

// ── 照片進來
function set(name, value) { metal.setAttribute(name, value); const f = desk.elements[name]; if (f) f.value = value; if (name === 'backdrop') top.dataset.back = value }
function open(file) {
  if (!file) return
  if (!file.type.startsWith('image/')) return say(t.failed)
  if (url) URL.revokeObjectURL(url)
  url = URL.createObjectURL(file); say(); if (+desk.cover.value > 0.9) set('cover', '0.35')
  show({ src: url, label: file.name })
}
$('#file').addEventListener('change', (e) => { open(e.target.files[0]); e.target.value = '' })
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]) })
addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) open(f) })
desk.addEventListener('submit', (e) => { e.preventDefault(); const w = $('#word').value.trim(); if (!w) return $('#word').focus(); say(); set('cover', '1'); show({ text: w, label: w }) })
metal.addEventListener('ready', ({ detail: d }) => { $('#fix').disabled = d.kind === 'text'; if (d.kind === 'auto' && (d.sure < 0.8 || d.share < 0.015)) say(t.unsure); if (fixer.open) shade() })
metal.addEventListener('error', ({ detail: e }) => say(/WebGL2/.test(e?.message) ? t.nogl : /mask is empty/.test(e?.message) ? t.unsure : t.failed))
if (metal.failed) say(t.nogl)

// ── 控制
desk.addEventListener('input', ({ target: { name, value } }) => { if (name) set(name, value) })
$('#again').addEventListener('click', () => { metal.setAttribute('seed', 1 + Math.floor(Math.random() * 9999)); metal.play() })
metal.addEventListener('pointerdown', () => top.classList.add('turned'), { once: true })

// ── 剪歪了：在照片上塗
let brush = 'keep', down = false
function shade() {
  const { photo, mask } = metal.source; if (!photo) return
  const k = Math.min(1, 1100 / Math.max(photo.width, photo.height)), w = paint.width = Math.round(photo.width * k), h = paint.height = Math.round(photo.height * k), g = paint.getContext('2d'), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), q = c.getContext('2d')
  g.drawImage(photo, 0, 0, w, h); g.fillStyle = '#160b2ec4'; g.fillRect(0, 0, w, h); q.drawImage(mask, 0, 0, w, h); q.globalCompositeOperation = 'source-in'; q.drawImage(photo, 0, 0, w, h); g.drawImage(c, 0, 0)
}
const dab = (e) => { const r = paint.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, g = paint.getContext('2d'); metal.hint(brush, x, y, 0.028); g.fillStyle = brush === 'keep' ? '#43e07dcc' : '#ff5a1fcc'; g.beginPath(); g.arc(x * paint.width, y * paint.height, 0.028 * Math.max(paint.width, paint.height), 0, 7); g.fill() }
paint.addEventListener('pointerdown', (e) => { down = true; paint.setPointerCapture(e.pointerId); dab(e) })
paint.addEventListener('pointermove', (e) => down && dab(e))
for (const k of ['pointerup', 'pointercancel']) paint.addEventListener(k, () => { if (down) { down = false; metal.recut() } })
$$('[data-brush]').forEach((b) => b.addEventListener('click', () => { brush = b.dataset.brush; $$('[data-brush]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))) }))
$('#fix').addEventListener('click', () => { if (!metal.ready) return; say(); shade(); fixer.showModal() })
$('#fixed').addEventListener('click', () => fixer.close())

// ── 步驟圖：捲到的時候，用現在這個東西畫
let stale = true, near = false
async function steps() { if (!stale || !near || !metal.ready) return; stale = false; for (const c of $$('[data-step]')) { const s = await metal.snapshot(c.dataset.step), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(s, 0, 0) } }
metal.addEventListener('shape', () => { stale = true; steps() })
new IntersectionObserver(([e]) => { near = e.isIntersecting; steps() }, { rootMargin: '200px' }).observe($('.steps'))

// ── 範例
const seen = new IntersectionObserver((l) => l.forEach(({ target: v, isIntersecting: on }) => (on && !calm.matches ? v.play().catch(() => {}) : v.pause())), { rootMargin: '100px' }); $$('video').forEach((v) => seen.observe(v))
$$('[data-work]').forEach((b) => b.addEventListener('click', () => {
  const { ask, src, text, file, ...o } = t.works[b.dataset.work]; say(); for (const [k, v] of Object.entries(o)) set(k, v)
  show({ text, src, label: ask }); if (text) $('#word').value = text
  top.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' })
}))

// ── 存檔、複製
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
const SAVE = {
  png: async () => [await metal.png(), 'liquid-metal.png'], cut: async () => [await metal.png({ transparent: true, ratio: 1 }), 'liquid-metal-cutout.png'],
  film: async (progress) => { const v = await metal.video({ progress }); return [v, `liquid-metal.${v.type.includes('mp4') ? 'mp4' : 'webm'}`] }, sticker: async (progress) => [await metal.webp({ size: 512, ratio: 1, seconds: 3, fps: 15, transparent: true, progress }), 'liquid-metal-sticker.webp'],
}
$$('[data-save]').forEach((b) => b.addEventListener('click', async () => {
  if (!metal.ready) return
  const label = b.textContent, all = $$('[data-save]'); all.forEach((x) => { x.disabled = true }); b.textContent = t.busy; say()
  try { save(...await SAVE[b.dataset.save]((q) => { b.textContent = `${Math.round(q * 100)}%` })) } catch (e) { say(String(e.message ?? e)) }
  b.textContent = label; all.forEach((x) => { x.disabled = false })
}))
$$('[data-copy]').forEach((b) => b.addEventListener('click', async () => { const label = b.dataset.label ??= b.textContent; try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = t.copied } catch { b.textContent = t.manual } setTimeout(() => { b.textContent = label }, 1600) }))
