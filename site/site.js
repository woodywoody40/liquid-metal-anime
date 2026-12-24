import '../skills/liquid-metal-anime/assets/liquid-metal.js'

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)], t = JSON.parse($('#t').textContent)
const metal = $('#metal'), stage = $('#stage'), dip = $('#dip'), desk = $('#desk'), paint = $('#paint'), msg = $('#msg')
const say = (s = '') => { msg.textContent = s }
let brush = null, url = null

// ── 照片進來
function open(file) {
  if (!file) return
  if (!file.type.startsWith('image/')) return say(t.failed)
  if (url) URL.revokeObjectURL(url)
  url = URL.createObjectURL(file); say(); stopBrush()
  metal.removeAttribute('text'); metal.setAttribute('label', file.name); metal.setAttribute('play', 'once')
  if (+desk.cover.value > 0.9) set('cover', '0.4')
  metal.setAttribute('src', url)
}
$('#file').addEventListener('change', (e) => { open(e.target.files[0]); e.target.value = '' })
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', (e) => { e.preventDefault(); open(e.dataTransfer.files[0]) })
addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) open(f) })
desk.addEventListener('submit', (e) => {
  e.preventDefault(); const w = $('#word').value.trim(); if (!w) return $('#word').focus()
  say(); stopBrush(); metal.setAttribute('play', 'once'); metal.setAttribute('label', w); set('cover', '1'); metal.setAttribute('text', w)
})
metal.addEventListener('ready', (e) => { if (e.detail.kind === 'auto' && (!e.detail.sure || e.detail.share < 0.015)) say(t.unsure); if (brush) shade() })
metal.addEventListener('error', (e) => { say(/WebGL2/.test(e.detail?.message) ? t.nogl : /mask is empty/.test(e.detail?.message) ? t.unsure : t.failed) })

if (metal.failed) say(t.nogl)

// ── 控制
function set(name, value) { metal.setAttribute(name, value); const f = desk.elements[name]; if (f) f.value = value }
desk.addEventListener('input', (e) => { const { name, value } = e.target; if (['look', 'backdrop', 'cover', 'growth', 'from'].includes(name)) metal.setAttribute(name, value) })
$('#again').addEventListener('click', () => metal.setAttribute('seed', 1 + Math.floor(Math.random() * 9999)))
dip.addEventListener('input', () => { metal.dip = +dip.value })
const follow = () => { if (document.activeElement !== dip || !dip.matches(':active')) dip.value = metal.dip; requestAnimationFrame(follow) }; follow()
let drag = false
const at = (e) => { const r = stage.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }
stage.addEventListener('pointerdown', (e) => { if (e.target.closest('.dip')) return; drag = true; stage.setPointerCapture(e.pointerId); move(e) })
stage.addEventListener('pointermove', (e) => drag && move(e))
stage.addEventListener('pointercancel', () => { drag = false })
stage.addEventListener('pointerup', async () => { if (!drag) return; drag = false; if (brush) { await metal.recut(); shade() } })
function move(e) { const [x, y] = at(e); if (!brush) { metal.dip = metal.dipAt(x, y); return } metal.hint(brush, x, y, 0.028); const g = paint.getContext('2d'); g.fillStyle = brush === 'keep' ? '#5b8fe8cc' : '#ff5c8dcc'; g.beginPath(); g.arc(x * paint.width, y * paint.height, 0.028 * Math.max(paint.width, paint.height), 0, 7); g.fill() }

// ── 去背用塗的
function shade() { const c = metal.snapshot(1), g = Object.assign(paint, { width: c.width, height: c.height }).getContext('2d'); g.fillStyle = '#14151fb8'; g.fillRect(0, 0, c.width, c.height); g.drawImage(c, 0, 0) }
function stopBrush() { if (!brush) return; brush = null; paint.hidden = true; stage.classList.remove('brush'); $$('[data-brush]').forEach((b) => b.setAttribute('aria-pressed', 'false')); metal.setAttribute('dip', '1'); metal.setAttribute('play', 'once'); say() }
$$('[data-brush]').forEach((b) => b.addEventListener('click', () => {
  if (brush === b.dataset.brush) { stopBrush(); return metal.play() }
  if (metal.hasAttribute('text')) return
  brush = b.dataset.brush; $$('[data-brush]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); metal.removeAttribute('play'); metal.setAttribute('dip', '0'); metal.dip = 0
  stage.classList.add('brush'); paint.hidden = false; shade(); say(t.brushing)
}))

// ── 分鏡：用現在這張圖畫
let later
metal.addEventListener('shape', () => { clearTimeout(later); later = setTimeout(() => $$('[data-step]').forEach((c) => {
  const i = +c.dataset.step, s = metal.snapshot(i === 0 ? 4 : i), k = Math.min(s.width, s.height), g = Object.assign(c, { width: 620, height: Math.round(620 / 1.12) }).getContext('2d'), h = k * 1.02, w = h * 1.12
  g.drawImage(s, (s.width - w) / 2, (s.height - h) / 2, w, h, 0, 0, c.width, c.height)
}), 120) })

// ── 範例
$$('[data-work]').forEach((b) => b.addEventListener('click', () => {
  const { ask, src, text, ...o } = t.works[b.dataset.work]; stopBrush(); say(); metal.setAttribute('play', 'once'); metal.setAttribute('label', ask)
  for (const [k, v] of Object.entries(o)) set(k, v)
  if (text) { metal.setAttribute('text', text); $('#word').value = text } else { metal.removeAttribute('text'); metal.setAttribute('src', src) }
  stage.scrollIntoView({ block: 'center' })
}))

// ── 存檔、複製
const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
$$('[data-save]').forEach((b) => b.addEventListener('click', async () => {
  const k = b.dataset.save, label = b.textContent; b.disabled = true
  try { if (k === 'film') { b.textContent = t.busy; const v = await metal.video(); save(v, `liquid-metal.${v.type.includes('mp4') ? 'mp4' : 'webm'}`) } else save(await metal.png({ transparent: k === 'cut' }), `liquid-metal${k === 'cut' ? '-cutout' : ''}.png`) } catch (e) { say(String(e.message ?? e)) }
  b.textContent = label; b.disabled = false
}))
$$('[data-copy]').forEach((b) => b.addEventListener('click', async () => { const label = b.dataset.label ??= b.textContent; try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = t.copied } catch { b.textContent = t.manual } setTimeout(() => { b.textContent = label }, 1600) }))
