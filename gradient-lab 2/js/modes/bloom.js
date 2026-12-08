/* Bloom — soft radial / lens / bar gradients that pulse and flow, alone or
   tiled into a grid or collage. (Ref: Flow Festival 2024 posters) */
(function (GG) {
  'use strict';

  const SHAPES = ['circle', 'ellipse', 'lens', 'hbars', 'vbars'];

  GG.registerMode({
    id: 'bloom',
    name: 'Bloom',
    params: [
      { key: 'layout', label: 'Layout', type: 'select', options: ['single', 'grid', 'collage'], def: 'single' },
      { key: 'shape', label: 'Shape', type: 'select', options: SHAPES.concat(['mixed']), def: 'circle' },
      { key: 'repeats', label: 'Colour repeats', type: 'range', min: 0.25, max: 8, step: 0.05, def: 1.6 },
      { key: 'scale', label: 'Scale', type: 'range', min: 0.2, max: 2.5, step: 0.01, def: 0.85 },
      { key: 'aspect', label: 'Aspect (ellipse / lens)', type: 'range', min: 0.1, max: 3, step: 0.01, def: 0.55 },
      { key: 'cx', label: 'Centre X', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
      { key: 'cy', label: 'Centre Y', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
      { key: 'cols', label: 'Grid columns', type: 'int', min: 1, max: 8, def: 2 },
      { key: 'gridRows', label: 'Grid rows', type: 'int', min: 1, max: 10, def: 4 },
      { key: 'tiles', label: 'Collage tiles', type: 'int', min: 2, max: 30, def: 9 },
      { key: 'gap', label: 'Gap', type: 'range', min: 0, max: 0.05, step: 0.001, def: 0.008 },
      { key: 'pulse', label: 'Pulse (uses Motion)', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
    ],

    build(C) {
      const { W, H, p } = C;
      const nodes = [];
      let tiles;
      if (p.layout === 'grid') {
        tiles = [];
        for (let r = 0; r < p.gridRows; r++)
          for (let c = 0; c < p.cols; c++)
            tiles.push({ x: (c * W) / p.cols, y: (r * H) / p.gridRows, w: W / p.cols, h: H / p.gridRows });
      } else if (p.layout === 'collage') {
        tiles = GG.splitTiles(C.rand(41), 0, 0, W, H, p.tiles);
        tiles.sort((a, b) => a.y - b.y || a.x - b.x);
      } else {
        tiles = [{ x: 0, y: 0, w: W, h: H }];
      }

      const gap = p.gap * W;
      const single = p.layout === 'single';

      tiles.forEach((t, ti) => {
        const R = C.rand(51, ti);
        const x = t.x + gap / 2, y = t.y + gap / 2;
        const w = Math.max(1, t.w - gap), h = Math.max(1, t.h - gap);
        const shape = p.shape === 'mixed' ? SHAPES[Math.floor(R() * SHAPES.length)] : p.shape;
        const base = (single ? 0 : Math.floor(R() * C.P * 2) / 2) - C.shift;
        const pulse = 1 + C.motion * 0.18 * p.pulse * C.osc(ti * 0.13);
        const cx = single ? W * p.cx : x + w * (0.3 + R() * 0.4);
        const cy = single ? H * p.cy : y + h * (0.3 + R() * 0.4);
        const rep = p.repeats * (single ? 1 : 0.6 + R() * 0.8);
        const r = Math.max(w, h) * 0.75 * p.scale * pulse;
        let fill;
        if (shape === 'circle') fill = C.rad(cx, cy, r, r, base, base + rep);
        else if (shape === 'ellipse') fill = C.rad(cx, cy, r, r * p.aspect, base, base + rep);
        else if (shape === 'lens') fill = C.rad(cx, cy, w * 1.1 * p.scale * pulse, h * 0.3 * p.aspect * pulse, base, base + rep);
        else if (shape === 'hbars') {
          const hh = h * p.scale * pulse;
          fill = C.lin(0, cy - hh / 2, 0, cy + hh / 2, base, base + rep);
        } else {
          const ww = w * p.scale * pulse;
          fill = C.lin(cx - ww / 2, 0, cx + ww / 2, 0, base, base + rep);
        }
        nodes.push({ t: 'rect', x, y, w, h, fill });
      });
      return nodes;
    },
  });
})(window.GG);
