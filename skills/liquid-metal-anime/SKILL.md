---
name: liquid-metal-anime
description: Turn a photo of a thing, or a word, into liquid metal with an anime finish - chrome grows out of the object's own outline in curved spikes and droplets, and whatever it passes over becomes cel-shaded colour with ink lines. Makes PNG/JPG images, looping WebM video and draggable web pages from one command, with no image model and no dependencies. Use this whenever the user wants liquid metal, molten or dripping chrome, Y2K or tribal chrome, chrome type or a chrome logo, a metallic sticker or cover, a product photo that looks like anime or manga, or "make this photo look like anime" for an object. Also for「液態金屬」「金屬液體」「鍍鉻字」「鉻金屬」「金屬字」「二次元風格」「動漫風」「賽璐璐」「漫畫感」「集中線」, or /liquid-metal-anime. Not for photorealistic metal materials in Blender or CAD, for redrawing people as anime characters, or for generating a new picture from text alone.
---

# Liquid metal, anime finish

`scripts/render.mjs` takes a photo or a word and draws the picture in the user's own Chrome or Edge. Nothing is uploaded. Your job is the part a script cannot do: look at the photo, make sure the object is cut out correctly, choose a metal and background that suit it, and choose the best shape.

Answer the user in their own language. Below, `$R` is shorthand for `node <this skill's folder>/scripts/render.mjs`. Write it out in full in every command.

## Steps

1. **Look at the photo.** Know what the object is and which of its edges are close in colour to the background. If the user attached an image but there is no file path you can read, ask for the path.

2. **Check the cutout before anything else.** The metal follows the outline, so a bad cutout ruins every later step.

   ```sh
   $R photo.jpg --check -o check.png
   ```

   Open `check.png`. The left half is the photo with a grid from 0 to 1, the right half is what was kept, on magenta. Look for lost parts (white parts on white), leftover background inside handles, and shadows. The printed percentage only says that the cut follows real edges, not that it follows the right ones, so trust your eyes.

   If it is wrong, read coordinates off the grid and try again:

   | Problem | Fix |
   | --- | --- |
   | Wrong object, busy background, or large parts missing | `--outline "[[0.2,0.1],[0.8,0.1],[0.7,0.9]]"` a rough ring just outside the object, 8 to 30 points. The tool pulls it in to the real edge. For more points, save the array to a file: `--outline ring.json` |
   | Background shows inside a frame or handle | Add a second ring for the hole: `--outline "[[outer…],[hole…]]"` |
   | One part missing | `--keep "0.42,0.55,0.03"` a spot on it: x, y, radius. It spreads to nearby pixels of the same colour |
   | Shadow or one patch left over | `--drop "0.6,0.9,0.04"` |

   A PNG that already has a transparent background is used as it is. Two or three rounds are normal for a hard photo.

3. **Choose the metal and background from the object.** The cel colours come from the photo, so choose a metal that differs from it.

   | `--look` | Good for | `--backdrop` that suits it |
   | --- | --- | --- |
   | `silver` | Colourful objects, logos, stickers | `white`, `tone`, `none` |
   | `iris` | Dark or plain objects, music, night | `black`, `sky` |
   | `sky` | Warm colours, cute things | `sky`, `white` |
   | `copper` | White, blue or green objects, heavy type | `burst`, `black` |
   | `gold` | Dark or red objects, luxury, awards, New Year | `black`, `tone` |

   `burst` is manga speed lines, `tone` is screentone, `none` is transparent for use in other designs.

4. **Compare shapes.** Every seed grows different spikes, and some hide the best part of the object:

   ```sh
   $R photo.jpg --look iris --backdrop black --sheet 6 -o sheet.png
   ```

   Open it and pick the number where the object is still easy to recognise, the spikes spread to both sides, and nothing important is covered. If all of them hide too much, lower `--cover` or change `--from`. The metal has a minimum thickness, so thin or openwork objects (jewellery, frames, keys, glasses) lose their detail first: start those at `--cover 0 --growth 0.5` and a larger `--fill 0.7`.

5. **Render, look at it, and hand it over.** The extension chooses the format:

   ```sh
   $R photo.jpg --look iris --backdrop black --seed 4 -o metal.png     # 2048 px, or --size up to 4096
   $R photo.jpg --look iris --backdrop black --seed 4 -o metal.webm    # loops
   $R photo.jpg --look iris --backdrop sky --seed 4 -o metal.html      # one file, drag to move the metal
   ```

   `--dip 0.5` stops halfway: photo on one side, anime on the other, a ribbon of metal between them. It is the clearest single picture of the effect, so offer it for posts and covers.

   Tell the user which seed and options you used so they can ask for changes, and give the files. Delete `check.png` and `sheet.png` if you made them and the user has not asked for them.

## Words and logos

`--text "金屬"` makes metal letters. Heavy fonts work, thin ones break up: `--font "900 300px Georgia"` uses a font installed on this computer. Use `\n` for a second line, and keep it under about 8 letters per line. For a logo, use a PNG with a transparent background and `--cover 1`.

## In a web page

Copy `assets/liquid-metal.global.js` next to the page:

```html
<script src="liquid-metal.global.js" defer></script>
<liquid-metal src="mug.jpg" look="sky" backdrop="sky" seed="3" play="once" drag label="Mug in liquid metal"></liquid-metal>
```

Attributes, events, brushing, export and limits are in `references/component.md`. Read it before you build a page with upload or controls. Two things break most often: a page opened from disk (`file://`) cannot read image files, so use the `.html` output or a local server; and browsers allow only about 16 WebGL canvases per page, so use rendered images for galleries.

## Know the limits

- Things with a clear outline work best. Hair, glass, wire and leaves lose detail.
- It is not a character generator. A photo of a person gets flat colours and lines, not an anime face. Say so before doing it, and only use photos the user has the right to use.
- The metal reflects an imaginary sky, not the room in the photo.
- If neither Chrome nor Edge is installed the script says so. `CHROME_PATH` points it to another Chromium browser.
