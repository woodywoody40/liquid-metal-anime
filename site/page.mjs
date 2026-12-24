import { LOOKS } from '../skills/liquid-metal-anime/assets/liquid-metal.js'

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export const SITE = 'https://woodywoody40.github.io/liquid-metal-anime/', REPO = 'https://github.com/woodywoody40/liquid-metal-anime'
export const COMMANDS = ['/plugin marketplace add woodywoody40/liquid-metal-anime', '/plugin install liquid-metal-anime@liquid-metal-anime']
// 色票就是配色表本身
const swatch = (k) => `linear-gradient(0deg, ${LOOKS[k].stops.map(([p, c]) => `${c} ${+(p * 100).toFixed(1)}%`).join(', ')})`
const attrs = (o) => Object.entries(o).filter(([k]) => k !== 'ask').map(([k, v]) => ` ${k}="${esc(v)}"`).join('')
const radios = (name, list, on, inner = (k, v) => esc(v)) => Object.entries(list).map(([k, v]) => `<label><input type="radio" name="${name}" value="${k}"${k === on ? ' checked' : ''}><span>${inner(k, v)}</span></label>`).join('')

export const page = (t) => `<!doctype html>
<!-- 這個檔案由 npm run build 產生，請改 site/page.mjs 和 site/strings.mjs -->
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(t.title)}</title>
<meta name="description" content="${esc(t.desc)}">
<meta property="og:title" content="${esc(t.title)}">
<meta property="og:description" content="${esc(t.desc)}">
<meta property="og:image" content="${SITE}assets/cover${t.lang === 'en' ? '-en' : ''}.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="${SITE}${t.lang === 'en' ? 'en.html' : ''}">
<link rel="alternate" hreflang="zh-Hant" href="${SITE}"><link rel="alternate" hreflang="en" href="${SITE}en.html">
<link rel="icon" href="assets/icon.svg">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dela+Gothic+One&${t.lang === 'en' ? 'family=Noto+Sans:wght@400;700&' : ''}family=Noto+Sans+TC:wght@400;700&display=swap">
<link rel="stylesheet" href="site/site.css">
<script type="module" src="site/site.js"></script>
</head>
<body>
<main>
<section class="top">
  <header class="name">
    <h1><span>${esc(t.h1[0])}</span><span>${esc(t.h1[1])}</span></h1>
    <p>${esc(t.lead)}</p>
    <nav><a href="${t.other[0]}" lang="${t.other[2]}" hreflang="${t.other[2]}">${t.other[1]}</a><a href="${REPO}">GitHub</a></nav>
  </header>
  <div class="stage" id="stage">
    <liquid-metal id="metal" src="assets/duck.jpg" look="iris" backdrop="sky" cover="0.38" growth="0.7" seed="5" from="90" fill="0.52" play="once" label="${esc(t.stage)}"></liquid-metal>
    <canvas id="paint" hidden></canvas>
    <label class="dip"><span>${esc(t.real)}</span><input type="range" id="dip" min="0" max="1" step="0.001" value="0" aria-label="${esc(t.dip)}"><span>${esc(t.anime)}</span></label>
  </div>
  <form class="desk" id="desk">
    <div class="in">
      <label class="file"><input type="file" id="file" accept="image/*"><span>${esc(t.upload)}</span></label>
      <small>${esc(t.privacy)}</small>
      <div class="word"><label for="word">${esc(t.type)}</label><div><input id="word" maxlength="12" autocomplete="off" placeholder="${esc(t.typeHint)}"><button id="go">${esc(t.go)}</button></div></div>
    </div>
    <fieldset class="looks"><legend>${esc(t.look)}</legend>${radios('look', t.looks, 'iris', (k, v) => `<i style="background:${swatch(k)}"></i>${esc(v)}`)}</fieldset>
    <fieldset class="chips"><legend>${esc(t.back)}</legend>${radios('backdrop', t.backs, 'sky')}</fieldset>
    <div class="sliders">
      <label>${esc(t.cover)}<input type="range" name="cover" min="0.1" max="1" step="0.02" value="0.38"></label>
      <label>${esc(t.growth)}<input type="range" name="growth" min="0" max="1" step="0.05" value="0.7"></label>
    </div>
    <fieldset class="chips"><legend>${esc(t.from)}</legend>${['90', '180', '270', '0'].map((k) => `<label><input type="radio" name="from" value="${k}"${k === '90' ? ' checked' : ''}><span>${esc(t.sides[k])}</span></label>`).join('')}<button type="button" id="again">${esc(t.again)}</button></fieldset>
    <fieldset class="chips"><legend>${esc(t.brush)}</legend><button type="button" data-brush="keep" aria-pressed="false">${esc(t.keep)}</button><button type="button" data-brush="drop" aria-pressed="false">${esc(t.drop)}</button></fieldset>
    <fieldset class="chips save"><legend>${esc(t.save)}</legend><button type="button" data-save="png">${esc(t.png)}</button><button type="button" data-save="cut">${esc(t.cut)}</button><button type="button" data-save="film">${esc(t.film)}</button></fieldset>
    <p id="msg" role="status"></p>
  </form>
</section>

<section class="strip" aria-label="${esc(t.stepsLabel)}">
${t.steps.map(([a, b], i) => `  <figure><div class="frame"><canvas data-step="${i}" width="10" height="10"></canvas></div><figcaption><b>${i + 1}</b><h2>${esc(a)}</h2><p>${esc(b)}</p></figcaption></figure>`).join('\n')}
</section>

<section class="works">
  <h2>${esc(t.worksH)}</h2>
${t.works.map((w, i) => `  <article><div class="frame"><liquid-metal${attrs(w)} label="${esc(w.ask)}"></liquid-metal></div><blockquote>${esc(w.ask)}</blockquote><button type="button" data-work="${i}">${esc(t.try)}</button></article>`).join('\n')}
</section>

<section class="use" id="install">
  <div><h2>${esc(t.useH)}</h2><p>${esc(t.useP)}</p></div>
  <div>${COMMANDS.map((c) => `<div class="cmd"><code>${esc(c)}</code><button type="button" data-copy="${esc(c)}">${esc(t.copy)}</button></div>`).join('')}</div>
</section>
</main>
<footer><span>${esc(t.foot)}</span><span>${esc(t.licence)}</span><a href="${REPO}">GitHub</a><a href="https://xn--hrrs16bo6z.com">${esc(t.by)}</a></footer>
<script type="application/json" id="t">${JSON.stringify({ works: t.works, brushing: t.brushing, unsure: t.unsure, busy: t.busy, failed: t.failed, nogl: t.nogl, copied: t.copied, manual: t.manual }).replace(/</g, '\\u003c')}</script>
</body>
</html>
`
