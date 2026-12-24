<a href="https://woodywoody40.github.io/liquid-metal-anime/en.html"><img src="assets/cover-en.jpg" width="100%" alt="A photo of a rubber duck. Iridescent liquid metal has covered the left half and turned it into anime colours and ink lines"></a>

# liquid-metal-anime

A Claude Code skill. Attach a photo of a thing, and liquid metal grows from its outline. Everything the metal passes over turns into anime cel colours and ink lines.

**[Open the demo and upload your own photo](https://woodywoody40.github.io/liquid-metal-anime/en.html)**　[中文](README.md)

## Install

Paste these into Claude Code, one after the other:

```
/plugin marketplace add woodywoody40/liquid-metal-anime
```

```
/plugin install liquid-metal-anime@liquid-metal-anime
```

Then attach a photo and say what you want, for example "dip these shoes in silver liquid metal, with manga speed lines behind them".

## What it does

<img src="assets/steps.jpg" width="100%" alt="Four panels: photo, cutout, metal shape, colours and ink">

1. **Cut**: colours and edges separate the object from the background. A PNG with no background is used as it is.
2. **Grow**: spikes swing out from the object's own outline, and hollows are rounded the way surface tension does it.
3. **Ink**: colours drop to four steps, shadows turn violet, and the edges get a line.
4. **Reflect**: the metal mirrors a drawn sky with hard steps between light and dark, which is why it looks like anime.

There is no image model. Everything is computed in the browser on your computer, and this tool does not upload the photo (Claude does see a photo you attach to it). The same settings always give the same picture.

## Five metals

<img src="assets/looks.jpg" width="100%" alt="The same mug in silver on white, iris on black, sky on an anime sky, copper on speed lines and gold on screentone">

`silver`, `iris`, `sky`, `copper` and `gold`. Backgrounds are black, white, sky, speed lines, screentone and transparent.

## Without Claude

You need Node.js 20 or newer, and Chrome or Edge. The file extension picks the format:

```sh
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --look sky --backdrop sky -o mug.png
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --sheet 6 -o sheet.png     # six shapes to choose from
node skills/liquid-metal-anime/scripts/render.mjs --text "METAL" --look copper -o word.webm
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg -o mug.html                # a draggable page, opens with a double click
```

All options: `--help`.

In your own page it is one file, [`liquid-metal.global.js`](skills/liquid-metal-anime/assets/liquid-metal.global.js), with no dependencies:

```html
<script src="liquid-metal.global.js" defer></script>
<liquid-metal src="mug.jpg" look="sky" backdrop="sky" play="once" drag label="Mug"></liquid-metal>
```

[Attributes and methods](skills/liquid-metal-anime/references/component.md)

## When it goes wrong

- If the object and the background have similar colours, the cutout can be wrong. Paint over it in the demo, or look at it with `--check` and circle the object with `--outline`.
- Hair, glass, wire and leaves turn to mush.
- It does not redraw people as anime characters. It only flattens the colours and adds lines.

## Development

```sh
npm start      # http://127.0.0.1:3430
npm test
npm run build  # rebuilds the pages and liquid-metal.global.js
```

The sample photos are computed by [`scripts/samples.html`](scripts/samples.html), so no one else's images are used. MIT licence.
