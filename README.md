# Gradient Lab

Animated gradient generator — glitch bands, sliced rings, soft blooms and stepped op-art.
Plain HTML + JavaScript, no build step, no dependencies.

## Run

- **Quickest:** double-click `index.html` (works from `file://`).
- **From VS Code:** install the recommended *Live Server* extension (VS Code will offer it),
  then right-click `index.html` → *Open with Live Server*. The page reloads every time you save.
- Or in a terminal: `npx serve .` and open the printed URL.

Chrome / Edge recommended (best video recording support, including MP4).

**Hosting:** it is a static site, so it runs as-is on GitHub Pages (Settings → Pages → deploy from the main branch) or Vercel.

## Using it

| Section | What it does |
|---|---|
| **Look** | Built-in looks, new seed, save / load settings as `.json` |
| **Mode** | Bands · Rings · Bloom · Op stepped, plus output format (A-poster, 1:1, 4:5, 9:16, 16:9, custom) |
| **Colour** | Palette (click to edit, drag to reorder, × to remove, + to add), presets, paste/copy hex, background / ink / paper, blend space (OKLab, RGB, hard), gradient steps (posterise) |
| **Structure** | Parameters of the current mode (Bands can also run vertically) |
| **Text** | Text layer over any mode — grid, scrolling rows or positioned block (see below) |
| **Animation** | Scrub, loop length, colour flow, motion, glitch |
| **Grain** | Film grain, also exportable into the SVG as a noise filter |
| **Export** | PNG (any width up to ~16k), SVG, video (MP4/WebM), PNG sequence ZIP |

### Text layer

Tick **Show text**, type your text and pick a layout:

- **grid** — one column per character, repeated in rows. Glyphs are stretched to their cells and filled
  with palette gradients that step per column and row; *Cell blocks* adds the black fades behind
  some cells, *Crop glyphs* clips oversized glyphs to their cell, and the glitch swaps or shifts glyphs.
- **rows** — the text repeated across full-width rows that scroll in alternating directions.
- **block** — free-positioned lines (titles, credits). Use new lines in the text box.

Fonts: Sans / Serif / Mono / Condensed / Heavy system stacks, any font installed on your
computer (*Installed font…* → type its family name), or *Loaded font file* (.ttf/.otf/.woff).
In SVG the text stays live and editable; a loaded font file is embedded into the SVG.
Try the looks **Type grid**, **Flow type rows** and **Kombat credits**.

Keys: `space` play/pause · `←/→` step one frame · `R` new seed · `P` PNG · `S` SVG.
Click a slider's value to type an exact number; double-click its label to reset it.

**Seamless loops:** every animation runs a whole number of cycles per loop, so frame 0 follows the
last frame perfectly.

## Exports

- **PNG** — the current frame at the chosen width (height follows the format).
- **SVG** — the current frame as true vector: rects, ellipses and polygons with real
  `linearGradient` / `radialGradient` fills. Grain becomes an `feTurbulence` filter
  (untick *Include grain in SVG* for Illustrator, which ignores blend modes).
- **Video** — recorded in real time with `MediaRecorder`; MP4 where the browser supports it, else WebM.
- **PNG sequence** — frame-exact, one loop, zipped together with the settings JSON.
  Turn it into video with ffmpeg:

```bash
# ProRes 422 HQ (for editing / AV playback)
ffmpeg -framerate 30 -i frame_%04d.png -c:v prores_ks -profile:v 3 -pix_fmt yuv422p10le loop.mov
# H.264, looped 4 times
ffmpeg -stream_loop 3 -framerate 30 -i frame_%04d.png -c:v libx264 -crf 14 -pix_fmt yuv420p loop.mp4
# GIF
ffmpeg -framerate 30 -i frame_%04d.png -vf "scale=800:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse" loop.gif
```

## Code map

```
index.html          markup + script order
css/app.css         UI styling
js/util.js          seeded random, OKLab colour, palette ramps, gradient stops, ZIP writer
js/scene.js         vector scene graph → Canvas renderer + SVG serialiser
js/engine.js        mode registry, the helper context modes receive, shape helpers
js/modes/*.js       one file per mode
js/text.js          text layer: layouts, font handling, measuring
js/presets.js       palettes and looks — add your own here
js/app.js           state, panel UI, preview loop, grain, exporters
```

### Adding a mode

Create `js/modes/mymode.js`, add a `<script>` tag for it in `index.html`, and register it:

```js
GG.registerMode({
  id: 'stripes',
  name: 'Stripes',
  params: [
    { key: 'count', label: 'Count', type: 'int', min: 2, max: 60, def: 12 },
    { key: 'tilt',  label: 'Spread', type: 'range', min: 0, max: 2, step: 0.01, def: 0.5 },
  ],
  build(C) {
    const { W, H, p } = C;              // logical size: W is always 1000
    const nodes = [];
    for (let i = 0; i < p.count; i++) {
      const y = (i * H) / p.count, h = H / p.count;
      const a = i * p.tilt - C.shift;   // palette position; C.shift = looping colour flow
      const off = C.glitch(i) * W * 0.2; // stepped random displacement (mostly 0)
      nodes.push({ t: 'rect', x: off, y, w: W, h: h + 0.6, fill: C.lin(0, 0, W, 0, a, a + 1) });
    }
    return nodes;
  },
});
```

The panel builds its controls from `params` automatically. Useful helpers on `C`:
`col(x)`, `lin(...)`, `rad(...)`, `osc(k)` (seamless −1…1 oscillator), `glitch(...salt)`,
`rand(...salt)` (seeded RNG), `ink`, `paper`, `bg`, `motion`, `phi` (loop phase 0…1).
Anything you return renders identically in preview, PNG, video and SVG.

In the browser console, `GG.app.state` holds the live settings and `GG.app.set({...})` changes them.
