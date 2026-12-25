---
name: liquid-metal-anime
description: Turn a photo of a thing, or a word, into a 3D object dipped in flowing iridescent liquid chrome, on clean white with floating white clay shapes and pixel cursors. One command makes PNG/JPG pictures, looping MP4/WebM video, transparent animated WebP stickers and web pages the viewer can turn by dragging, with no image model and no dependencies. Use this whenever the user wants liquid metal, liquid or molten chrome, chrome type or a chrome logo, Y2K or acid graphics, holographic or iridescent metal, a metallic 3D sticker, cover, poster or hero section, or wants a flat product photo to look 3D and shiny. Also for「液態金屬」「液態金屬二次元」「金屬液體」「鍍鉻字」「金屬字」「虹光金屬」「酸性設計」「Y2K」, or /liquid-metal-anime. Not for exact 3D models or CAD files, physically accurate product renders, comic or cel-shaded drawings, or making a new picture from a text prompt alone.
---

# Liquid metal

`scripts/render.mjs` takes a photo or a word and draws the picture in the user's own Chrome or Edge. The object is cut out, puffed into 3D, and covered from below by liquid chrome that throws out branches and winds around it. This tool uploads nothing. Your job is the part a script cannot do: look at the photo, make sure the object is cut out correctly, choose a metal and background that suit it, and choose the best shape.

Answer the user in their own language. Below, `$R` is shorthand for `node <this skill's folder>/scripts/render.mjs`. Write it out in full in every command.

## Steps

1. **Look at the photo.** Know what the object is and which of its edges are close in colour to the background. If the user attached an image but there is no file path you can read, ask for the path.

2. **Check the cutout before anything else.** The 3D shape and the metal both follow the outline, so a bad cutout ruins every later step.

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

3. **Choose the metal and background.** Start from `iris` on `white`: that is the look people usually mean by liquid metal, with violet, green and orange light running over bright chrome. Change it when the object asks for it.

   | `--look` | Good for | `--backdrop` that suits it |
   | --- | --- | --- |
   | `iris` | Almost everything. Strongest on yellow, black and white objects | `white`, `black` |
   | `silver` | Colourful objects, logos, stickers for other designs | `white`, `none` |
   | `sky` | Warm colours, cute things | `sky`, `white` |
   | `copper` | White, blue or green objects, clay models | `white`, `black` |
   | `gold` | Words, awards, New Year, dark or red objects | `black` |

   `none` is transparent and leaves out the floating shapes. `--object clay` turns the object itself into a white model, which is useful when the photo is poor or its colours fight with the metal.

4. **Compare shapes.** Every seed grows a different shape, and some hide the best part of the object:

   ```sh
   $R photo.jpg --look iris --sheet 6 -o sheet.png
   ```

   Open it and pick the number where the object is easy to recognise, the branches spread to both sides, and the ribbon does not cross a face, a logo or a label. If all of them hide too much, lower `--cover`, or use `--ribbon off`. Thin or openwork objects (glasses, frames, keys, jewellery) lose their detail first: start those at `--cover 0.2 --fill 0.7`.

5. **Render, look at it, and hand it over.** The extension chooses the format:

   ```sh
   $R photo.jpg --look iris --seed 4 -o metal.png                    # 2048 px, or --size up to 4096
   $R photo.jpg --look iris --seed 4 --ratio 16:9 -o metal.mp4       # loops, sways left and right
   $R photo.jpg --look iris --seed 4 --backdrop none -o metal.webp   # moving sticker, transparent
   $R photo.jpg --look iris --seed 4 -o metal.html                   # one file, drag to turn it
   ```

   In video, `--flow` makes the metal climb up and run back down. Moving WebP works in chats, web pages and GitHub READMEs, but sticker uploads on LINE and Discord do not take it. If the user wants one of those, say that the file still has to be converted to APNG, and use `--size 320 --seconds 2` to keep it small. Tell the user which seed and options you used so they can ask for changes, and give the files. Delete `check.png` and `sheet.png` if you made them and the user has not asked for them.

## Words and logos

`--text "METAL"` makes metal letters. The words sit on one line unless you add `\n`. Up to about 8 letters or 2 Chinese characters per line stay easy to read, so split longer text: `--text "液態\n金屬"`. `--font "400 300px Georgia"` uses a font installed on this computer. Script and brush fonts look best with Latin letters, and medium weights are clearer than black ones for Chinese, because the strokes need room between them. For a logo, use a PNG with a transparent background and `--cover 1 --ribbon off`.

## In a web page

Copy `assets/liquid-metal.global.js` next to the page:

```html
<script src="liquid-metal.global.js" defer></script>
<liquid-metal src="mug.jpg" look="iris" seed="3" play="once" drag label="Mug dipped in liquid metal"></liquid-metal>
```

Attributes, events, brushing, export and limits are in `references/component.md`. Read it before you build a page with upload or controls. Two things break most often: a page opened from disk (`file://`) cannot read image files, so use the `.html` output or a local server; and every element is a live 3D scene, so use one or two per page and show the rest as pictures or video.

The style is mostly empty space. Around it, use a plain white page, black text, one or two flat colours taken from the metal (violet, green, orange), and let the object be the only thing that shines. Gradients, glows and glass cards next to it make the chrome look cheap.

## Know the limits

- The 3D shape comes from one photo. The front is right, the back is a mirror of the front, and the side is only a rounded edge. Up to about 45 degrees looks natural, so prefer `--turn sway` to `spin` for photos.
- Things with a clear outline work best. Hair, glass, wire and leaves lose detail.
- A person can be used if the user has the right to the photo, but the face goes soft when it is puffed up. Say so first, and suggest an object, a pet or a word instead.
- The metal reflects an imaginary white studio, not the room in the photo.
- If neither Chrome nor Edge is installed the script says so. `CHROME_PATH` points it to another Chromium browser.
