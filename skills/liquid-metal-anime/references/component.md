# `<liquid-metal>`

One file, no dependencies. `liquid-metal.global.js` is for a plain `<script defer>` and puts everything on `window.LiquidMetalKit`. `liquid-metal.js` is the same code as an ES module, for projects with a bundler or a dev server.

## Attributes

| Attribute | Values | Default |
| --- | --- | --- |
| `src` | Image URL, `data:` or `blob:` URL. Other sites must send CORS headers | |
| `text` | Letters instead of a photo, `\n` for a new line | |
| `font` | CSS font for `text`, for example `900 300px Georgia`. Load web fonts first | heavy system font |
| `look` | `silver` `iris` `sky` `copper` `gold` | `silver` |
| `backdrop` | `none` `black` `white` `sky` `burst` `tone` | `none` |
| `cover` | 0 to 1, how deep it is dipped | 0.4, text 1 |
| `growth` | 0 to 1, spike size | 0.6 |
| `seed` | Any number | 1 |
| `from` | Degrees. 90 below, 180 left, 270 above, 0 right | 90 |
| `dip` | 0 photo, 1 anime | 1 |
| `fill` | Share of the frame the object takes | 0.56, text 0.66 |
| `line` | Ink line width | 2.4 |
| `play` | `once` flows from photo to anime when ready, `loop` repeats | off |
| `drag` | Drag sideways to move the boundary | off |
| `outline` `keep` `drop` | JSON, coordinates 0 to 1 in the photo. Outline: a ring `[[x,y],…]` or several rings. Keep and drop: `[[x,y,radius],…]` | |
| `label` | Text for screen readers. Always set it for a photo | |

Give the element a size with CSS. It is square unless you set `aspect-ratio`, and works from 1:2 to 2:1.

## Methods and events

```js
const el = document.querySelector('liquid-metal')
el.addEventListener('ready', (e) => e.detail)   // { kind: 'auto' | 'outline' | 'alpha' | 'text', sure, share }
el.addEventListener('error', (e) => e.detail)   // an Error. The plain photo stays visible

el.dip = 0.5                                    // stops the animation and moves the boundary
el.play()                                       // runs it again
await el.png({ size: 2048, transparent: true }) // Blob
await el.video({ seconds: 4, size: 1080 })      // Blob, WebM or MP4 depending on the browser

el.hint('keep', x, y, radius)                   // a brush dab, 0 to 1 on the canvas
await el.recut()                                // cut again with all dabs
el.snapshot(1)                                  // canvas: 1 cutout, 2 metal shape, 3 cel and ink, 4 photo
```

For an upload field, pass `URL.createObjectURL(file)` to `src`. The photo never leaves the browser.

`sure` is the share of the cut that lies on a visible edge in the photo. Below 0.9, or when `share` (object size) is under 0.03, show the brush controls.

## Lower level

`cutout(canvas, { outline, keep, drop })`, `grow(mask, w, h, options)` and `class Metal` are exported for other uses, for example your own metal colours:

```js
const { LOOKS } = LiquidMetalKit // or: import { LOOKS } from './liquid-metal.js'
LOOKS.rose = { ink: '#2b0a1c', tint: 0.1, fringe: 0.01, stops: [[0, '#fff0f4'], [0.12, '#f0a5bd'], [0.12, '#3a0f28'], [0.27, '#8c3a5e'], [0.27, '#dd7f9f'], [0.4, '#ffd3df'], [0.4, '#ffffff'], [0.49, '#fff5f8'], [0.49, '#2b0a1c'], [0.62, '#a34d70'], [0.62, '#f6b3c8'], [0.82, '#fff0f4'], [0.82, '#c4688a'], [1, '#ffdce6']] }
el.setAttribute('look', 'rose')
```

`ink` is the line colour, `tint` how much of the photo's colour the metal picks up, `fringe` the rainbow edge. `stops` is the reflected world from straight down (0) to straight up (1). Two stops at the same position make a hard edge, and the hard edges are what makes it look drawn.

## Behaviour to rely on

- Animation runs only while the element is on screen. With reduced motion on, it shows the finished picture and stands still.
- Without WebGL2 it shows the original photo and fires `error`.
- Cutting out takes about a second for a new photo, and a new shape about a quarter of a second. Both block the page, so do not change `seed` or `cover` on every frame.
- Browsers keep about 16 WebGL canvases per page. The oldest one goes blank after that.
