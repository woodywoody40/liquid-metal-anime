<a href="https://woodywoody40.github.io/liquid-metal-anime/en.html"><img src="assets/hero.webp" width="100%" alt="A rubber duck dipped in iridescent liquid metal sways left and right, with white clay shapes and pixel cursors floating around it"></a>

# liquid-metal-anime

A Claude Code skill. Attach a photo, and the object in it becomes 3D and gets dipped in flowing iridescent chrome.

**[Open the demo and drop in your own photo](https://woodywoody40.github.io/liquid-metal-anime/en.html)**　[中文](README.md)

## Install

Paste these into Claude Code, one after the other:

```
/plugin marketplace add woodywoody40/liquid-metal-anime
```

```
/plugin install liquid-metal-anime@liquid-metal-anime
```

Then attach a photo and say what you want, for example "dip these shoes in liquid metal, on white, as a looping video".

## How it works

<img src="assets/steps.jpg" width="100%" alt="Four pictures: the duck cut out, puffed into a white model, with metal poured over it, and lit">

1. **Cut**: colours and edges separate the object from the background. A PNG that is already cut out is used as it is.
2. **Puff**: the further from the edge, the thicker it gets. One flat photo now has a front and a back.
3. **Pour**: metal wraps the object from below, throws out branches, then winds from front to back. Hollows are rounded the way surface tension does it.
4. **Light**: it reflects a white photo studio with a violet, a green and an orange sheet in it, under a thin film.

There is no image model. Everything is computed in the browser on your computer, and this tool does not upload the photo (Claude does see a photo you attach to it). The same settings always give the same picture.

## Five metals

<img src="assets/looks.jpg" width="100%" alt="The same mug dipped in five metals: iris, silver, sky, copper and gold">

`iris`, `silver`, `sky`, `copper` and `gold`. Backgrounds are white, black, sky and transparent. The object can also become a white clay model.

## Without Claude

You need Node.js 20 or newer, and Chrome or Edge. The file extension picks the format:

```sh
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg -o mug.png
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --sheet 6 -o sheet.png            # six shapes to choose from
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --ratio 16:9 --flow -o mug.mp4    # a looping video
node skills/liquid-metal-anime/scripts/render.mjs mug.jpg --backdrop none -o mug.webp       # a transparent moving sticker
node skills/liquid-metal-anime/scripts/render.mjs --text "METAL" --look gold -o word.html   # a page you can turn, opens with a double click
```

All options: `--help`.

In your own page it is one file, [`liquid-metal.global.js`](skills/liquid-metal-anime/assets/liquid-metal.global.js), with no dependencies:

```html
<script src="liquid-metal.global.js" defer></script>
<liquid-metal src="mug.jpg" look="iris" play="once" drag label="Mug"></liquid-metal>
```

[Attributes and methods](skills/liquid-metal-anime/references/component.md)

## When it goes wrong

- If the object and the background have similar colours, the cutout can be wrong. In the demo, press "Bad cutout?" and paint over it. With the command, look at it with `--check` and circle the object with `--outline`.
- The 3D shape is a guess from one photo. The front is right, the back is a mirror of the front, and the side is only a rounded edge.
- Hair, glass, wire and leaves turn to mush.

## Development

```sh
npm start      # http://127.0.0.1:3430
npm test
npm run build  # rebuilds the pages and liquid-metal.global.js
```

The sample photos are computed by [`scripts/samples.html`](scripts/samples.html), so no one else's images are used. The title fonts are Reggae One and Molle (SIL OFL). MIT licence.
