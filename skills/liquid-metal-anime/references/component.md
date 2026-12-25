# `<liquid-metal>`

One file, no dependencies. `liquid-metal.global.js` is for a plain `<script defer>` and puts everything on `window.LiquidMetalKit`. `liquid-metal.js` is the same code as an ES module, for projects with a bundler or a dev server.

## Attributes

| Attribute | Values | Default |
| --- | --- | --- |
| `src` | Image URL, `data:` or `blob:` URL. Other sites must send CORS headers | |
| `text` | Letters instead of a photo, `\n` for a new line | |
| `font` | CSS font for `text`, size in px, for example `400 300px "Reggae One"`. A web font must be declared on the page | heavy system font |
| `look` | `iris` `silver` `sky` `copper` `gold` | `iris` |
| `backdrop` | `white` `black` `sky` `none` | `white` |
| `object` | `photo`, or `clay` for a white model | `photo` |
| `cover` | 0 to 1, how much of the object the metal wraps | 0.35, text 1 |
| `growth` | 0 to 1, how far the branches swing out | 0.6 |
| `ribbon` | `on` or `off`, the stroke that winds around the object | on, text off |
| `seed` | Any number | 1 |
| `from` | Degrees. 90 below, 180 left, 270 above, 0 right | 90 |
| `props` | 0 to 6 white shapes floating around | 6, with `none` 0 |
| `cursors` | 0 to 4 pixel cursors | 3, with `none` 0 |
| `turn` | `sway`, `spin` or `none` | `sway` |
| `yaw` `pitch` | Starting angle in degrees | 0 |
| `fill` | Share of the frame the object takes | 0.54, text 0.7 |
| `puff` | 0.03 to 0.4, how thick the object is | depends on the object |
| `shiftx` `shifty` | Moves the object, as a share of the frame height. 0.2 is right or up | 0 |
| `play` | `once` grows the metal when ready, `loop` repeats | off |
| `drag` | Drag or arrow keys turn the object. It returns to the front by itself | off |
| `outline` `keep` `drop` | JSON, coordinates 0 to 1 in the photo. Outline: a ring `[[x,y],…]` or several rings. Keep and drop: `[[x,y,radius],…]` | |
| `label` | Text for screen readers. Always set it for a photo | |

Give the element a size with CSS. It is square unless you set `aspect-ratio`, and any shape works, including a full screen: `width:100%; height:100svh; aspect-ratio:auto`. In a wide frame the shapes spread to both sides, so text can sit on the left with `shiftx="0.15"`.

## Methods and events

```js
const el = document.querySelector('liquid-metal')
el.addEventListener('ready', (e) => e.detail)   // { kind: 'auto' | 'outline' | 'alpha' | 'text', sure, share }
el.addEventListener('shape', () => {})          // the metal has a new shape
el.addEventListener('error', (e) => e.detail)   // an Error. The plain photo stays visible

el.play()                                       // grows the metal again

// All of these return a Blob. ratio is width divided by height, and defaults to the element's own
await el.png({ size: 2048, transparent: true })                          // type: 'image/jpeg' or 'image/webp' also work
await el.video({ seconds: 4, flow: true, progress: (share) => {} })      // MP4, or WebM if the browser cannot make MP4
await el.webp({ size: 512, ratio: 1, seconds: 3, transparent: true })    // animated WebP

await el.snapshot('clay', { size: 620 })        // canvas: 'cut', 'clay', 'metal' or 'full', always transparent

el.hint('keep', x, y, radius)                   // a brush dab, 0 to 1 in the photo. 'drop' removes
await el.recut()                                // cut again with all dabs
el.source                                       // { photo, mask }, two canvases for drawing your own brush screen
```

For an upload field, pass `URL.createObjectURL(file)` to `src`. The photo never leaves the browser.

`sure` is the share of the cut that lies on a visible edge in the photo. Below 0.9, or when `share` (object size) is under 0.03, show the brush controls.

Video and animated WebP loop without a jump, because every movement has the same length. Exports use the same element, so it stands still until they are finished.

## Your own metal

```js
const { LOOKS } = LiquidMetalKit // or: import { LOOKS } from './liquid-metal.js'
LOOKS.rose = { tint: [1, 0.8, 0.84], gels: [[0.5, 0.12, 0.3], [0.16, 0.06, 0.14], [1, 0.6, 0.5]], film: 0.1, split: 0.03 }
el.setAttribute('look', 'rose')
```

`tint` is the metal itself. `gels` are the three coloured sheets in the studio it reflects: the large one, the second one, and a small accent. `film` is the rainbow of a thin layer, 0 to about 0.3. `split` is the colour fringe on edges, 0 to about 0.06. All colours are linear light from 0 to 1, so dark numbers look brighter than you expect.

`cutout(canvas, { outline, keep, drop })` and `class Chrome`, the renderer without the element, are exported too.

## Behaviour to rely on

- It draws only while it is on screen, and lowers its own resolution when the computer cannot keep up. With reduced motion on, it shows the finished object and stands still. It can still be turned.
- Without WebGL2 it shows the original photo and fires `error`.
- The first picture takes one to three seconds: the browser has to prepare the drawing program, and the cutout takes about a second. The floating shapes may appear a moment after the object.
- A new photo blocks the page for about a second. A new `seed` or `cover` takes a few hundredths of a second.
- Every element is a live 3D scene. Use one or two per page, and pictures or video for the rest.
