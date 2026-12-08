/* ------------------------------------------------------------------
   engine.js — mode registry + the helper context every mode receives.

   A mode is:
     GG.registerMode({
       id: 'bands', name: 'Bands',
       params: [ {key, label, type:'range'|'int'|'select'|'bool', min, max, step, options, def} ],
       build(C) { return [ ...nodes ] }   // C = context below
     });

   Seamless loops: everything animated is driven by phase phi ∈ [0,1).
   Use only integer cycles (C.osc, C.shift, C.glitch already do) and the
   first and last frame will match exactly.
------------------------------------------------------------------- */
(function (GG) {
  'use strict';

  GG.modes = {};
  GG.modeOrder = [];
  GG.registerMode = function (m) {
    GG.modes[m.id] = m;
    GG.modeOrder.push(m.id);
  };

  GG.modeDefaults = function (id) {
    const o = {};
    for (const p of GG.modes[id].params) o[p.key] = p.def;
    return o;
  };

  // logical canvas: width is always 1000 units, height follows the aspect
  GG.LOGICAL_W = 1000;

  /**
   * Build the context passed to a mode.
   * g = global state, p = this mode's params, phi = loop phase 0..1
   */
  GG.makeContext = function (g, p, phi, W, H) {
    const pal = GG.makePalette(g.palette, g.interp);
    const seed = g.seed | 0;
    const mc = g.motionCycles | 0;
    const C = {
      W, H, p, g, phi, pal, seed,
      P: pal.P,
      ink: g.ink,
      paper: g.paper,
      bg: g.bg,
      motion: g.motion,
      mc,
      // palette offset that loops seamlessly: integer number of full trips
      shift: phi * pal.P * (g.colorCycles | 0),
      col: (x) => pal.col(x),
      stops: (a, b) => GG.gradStops(pal, a, b, g.steps | 0),
      lin(x1, y1, x2, y2, a, b) {
        return { t: 'lin', x1, y1, x2, y2, stops: GG.gradStops(pal, a, b, g.steps | 0) };
      },
      rad(cx, cy, rx, ry, a, b) {
        return { t: 'rad', cx, cy, rx, ry, stops: GG.gradStops(pal, a, b, g.steps | 0) };
      },
      // seamless oscillator in [-1,1]; k = phase offset in cycles
      osc(k) {
        if (!mc) return 0;
        return Math.sin(GG.TAU * (phi * mc + (k || 0)));
      },
      // seeded random for layout (same every frame)
      rand(...salt) {
        return GG.rng(GG.hash(seed, ...salt));
      },
      /**
       * Glitch displacement for an element, in [-1,1] (mostly 0).
       * Changes `glitchSteps` times per loop; amount sets probability & size.
       */
      glitch(...salt) {
        const amt = g.glitch || 0;
        const steps = Math.max(1, g.glitchSteps | 0);
        if (amt <= 0) return 0;
        const step = Math.floor(phi * steps) % steps;
        const r = GG.rng(GG.hash(seed, 777, step, ...salt));
        if (r() > amt * 0.55) return 0;
        return (r() * 2 - 1) * (0.25 + amt * 0.75);
      },
    };
    return C;
  };

  GG.buildScene = function (g, phi, W, H) {
    const mode = GG.modes[g.mode] || GG.modes[GG.modeOrder[0]];
    const p = Object.assign(GG.modeDefaults(mode.id), (g.modes && g.modes[mode.id]) || {});
    const C = GG.makeContext(g, p, phi, W, H);
    const nodes = mode.build(C);
    if (g.text && g.text.enabled && GG.textLayer) nodes.push(...GG.textLayer(C, g.text));
    return { w: W, h: H, bg: g.bg, nodes };
  };

  /* ---------- small shape helpers shared by modes ---------- */

  // ellipse drawn as a pixel staircase (q = step size)
  GG.steppedEllipse = function (cx, cy, rx, ry, q) {
    if (q <= 1) return { t: 'ellipse', cx, cy, rx, ry };
    const rows = Math.max(1, Math.round((2 * ry) / q));
    const top = cy - (rows * q) / 2;
    const right = [];
    const left = [];
    for (let r = 0; r < rows; r++) {
      const y0 = top + r * q;
      const y1 = y0 + q;
      const t = (y0 + q / 2 - cy) / ry;
      let hw = Math.abs(t) < 1 ? rx * Math.sqrt(1 - t * t) : 0;
      hw = Math.max(q, Math.round(hw / q) * q);
      right.push([cx + hw, y0], [cx + hw, y1]);
      left.push([cx - hw, y0], [cx - hw, y1]);
    }
    return { t: 'poly', pts: right.concat(left.reverse()) };
  };

  // recursive split of a rect into n tiles
  GG.splitTiles = function (rand, x, y, w, h, n) {
    const tiles = [{ x, y, w, h }];
    let guard = 0;
    while (tiles.length < n && guard++ < 500) {
      tiles.sort((a, b) => b.w * b.h - a.w * a.h);
      const t = tiles.shift();
      const f = 0.3 + rand() * 0.4;
      if (t.w > t.h * (0.7 + rand() * 0.6)) {
        tiles.push({ x: t.x, y: t.y, w: t.w * f, h: t.h }, { x: t.x + t.w * f, y: t.y, w: t.w * (1 - f), h: t.h });
      } else {
        tiles.push({ x: t.x, y: t.y, w: t.w, h: t.h * f }, { x: t.x, y: t.y + t.h * f, w: t.w, h: t.h * (1 - f) });
      }
    }
    return tiles;
  };

  // horizontally wrapping strip: content spans [0,W]; returns nodes clipped to the row
  GG.wrapRow = function (content, y, h, W, offset) {
    const o = GG.mod(offset, W);
    const kids = o < 0.01 ? [{ t: 'group', children: content }] : [
      { t: 'group', tx: o, children: content },
      { t: 'group', tx: o - W, children: content },
    ];
    return { t: 'group', clip: { t: 'rect', x: 0, y: y, w: W, h: h + 0.6 }, children: kids };
  };
})(window.GG);
