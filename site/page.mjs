const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export const SITE = 'https://woodywoody40.github.io/liquid-metal-anime/', REPO = 'https://github.com/woodywoody40/liquid-metal-anime'
export const COMMANDS = ['/plugin marketplace add woodywoody40/liquid-metal-anime', '/plugin install liquid-metal-anime@liquid-metal-anime']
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
<link rel="icon" href="assets/icon.png">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@500;700&family=WDXL+Lubrifont+TC&display=swap">
<link rel="stylesheet" href="site/site.css">
<script type="module" src="site/site.js"></script>
</head>
<body>
<main>
<section class="top" id="top" data-back="white">
  <div class="stage">
  <liquid-metal id="metal" src="assets/duck.jpg" look="iris" backdrop="white" cover="0.35" growth="0.6" seed="2" play="once" drag label="${esc(t.stage)}"></liquid-metal>
  <nav><a href="${t.other[0]}" lang="${t.other[2]}" hreflang="${t.other[2]}">${t.other[1]}</a><a href="${REPO}">GitHub</a></nav>
  <header><h1><img src="assets/title${t.lang === 'en' ? '-en' : ''}.webp" width="1600" height="1455" alt="${esc(t.h1)}"></h1><p>${esc(t.lead)}</p></header>
  <span class="turn" aria-hidden="true">${esc(t.turn)}</span>
  </div>
  <form class="desk" id="desk">
    <div class="in">
      <label class="file"><input type="file" id="file" accept="image/*"><span>${esc(t.upload)}</span></label>
      <div class="word"><label for="word">${esc(t.type)}</label><input id="word" maxlength="14" autocomplete="off" placeholder="${esc(t.typeHint)}"><button id="go">${esc(t.go)}</button></div>
      <small>${esc(t.privacy)}</small>
    </div>
    <div class="how">
      <fieldset class="looks"><legend>${esc(t.look)}</legend>${radios('look', t.looks, 'iris', (k, v) => `<img src="assets/drop-${k}.webp" width="168" height="168" alt="">${esc(v)}`)}</fieldset>
      <fieldset class="chips"><legend>${esc(t.back)}</legend>${radios('backdrop', t.backs, 'white')}</fieldset>
      <fieldset class="chips"><legend>${esc(t.object)}</legend>${radios('object', t.objects, 'photo')}</fieldset>
    </div>
    <div class="grow">
      <label>${esc(t.cover)}<input type="range" name="cover" min="0.1" max="1" step="0.01" value="0.35"></label>
      <label>${esc(t.growth)}<input type="range" name="growth" min="0" max="1" step="0.05" value="0.6"></label>
      <div><button type="button" id="again">${esc(t.again)}</button><button type="button" id="fix">${esc(t.fix)}</button></div>
    </div>
    <fieldset class="save"><legend>${esc(t.save)}</legend>${['png', 'cut', 'film', 'sticker'].map((k) => `<button type="button" data-save="${k}">${esc(t[k])}</button>`).join('')}</fieldset>
    <p id="msg" role="status"></p>
  </form>
</section>

<section class="steps">
  <h2>${esc(t.stepsH)}</h2>
  <ol>${t.steps.map(([a, b], i) => `<li><canvas data-step="${['cut', 'clay', 'metal', 'full'][i]}" width="620" height="620"></canvas><h3>${esc(a)}</h3><p>${esc(b)}</p></li>`).join('')}</ol>
</section>

<section class="works">
  <h2>${esc(t.worksH)}</h2>
  <div>${t.works.map((w, i) => `<article><video src="assets/${w.file}.mp4" poster="assets/${w.file}.jpg" width="720" height="720" muted loop playsinline preload="none" aria-label="${esc(w.ask)}"></video><blockquote>${esc(w.ask)}</blockquote><button type="button" data-work="${i}">${esc(t.try)}</button></article>`).join('')}</div>
</section>

<section class="use" id="install">
  <div><h2>${esc(t.useH)}</h2><p>${esc(t.useP)}</p></div>
  <div>${COMMANDS.map((c) => `<div class="cmd"><code>${esc(c)}</code><button type="button" data-copy="${esc(c)}">${esc(t.copy)}</button></div>`).join('')}</div>
</section>
</main>
<footer><span>${esc(t.foot)}</span><span>${esc(t.licence)}</span><a href="${REPO}">GitHub</a><a href="https://xn--hrrs16bo6z.com">${esc(t.by)}</a></footer>
<dialog id="fixer" aria-labelledby="fixh">
  <h2 id="fixh">${esc(t.fixH)}</h2><p>${esc(t.fixP)}</p>
  <canvas id="paint" width="10" height="10"></canvas>
  <div><button type="button" data-brush="keep" aria-pressed="true">${esc(t.keep)}</button><button type="button" data-brush="drop" aria-pressed="false">${esc(t.drop)}</button><button type="button" id="fixed">${esc(t.done)}</button></div>
</dialog>
<script type="application/json" id="t">${JSON.stringify({ works: t.works, unsure: t.unsure, busy: t.busy, failed: t.failed, nogl: t.nogl, copied: t.copied, manual: t.manual }).replace(/</g, '\\u003c')}</script>
</body>
</html>
`
