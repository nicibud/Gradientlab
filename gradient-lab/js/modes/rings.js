/* Rings — concentric ellipses sliced into horizontal rows; each slice of each
   ring gets its own gradient or an ink/paper checker cell, and every row can
   glitch-shift sideways. (Ref: CVD Poster Kombat bottom half) */
(function (GG) {
  'use strict';

  GG.registerMode({
    id: 'rings',
    name: 'Rings',
    params: [
      { key: 'rings', label: 'Rings', type: 'int', min: 2, max: 24, def: 9 },
      { key: 'rows', label: 'Row slices', type: 'int', min: 6, max: 160, def: 56 },
      { key: 'size', label: 'Size', type: 'range', min: 0.2, max: 1.6, step: 0.01, def: 0.95 },
      { key: 'aspect', label: 'Aspect (height / width)', type: 'range', min: 0.2, max: 2, step: 0.01, def: 0.78 },
      { key: 'cx', label: 'Centre X', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5 },
      { key: 'cy', label: 'Centre Y', type: 'range', min: 0, max: 1, step: 0.01, def: 0.68 },
      { key: 'core', label: 'Core size', type: 'range', min: 0, max: 0.9, step: 0.01, def: 0.5 },
      { key: 'ringStep', label: 'Colour step / ring', type: 'range', min: 0, max: 2, step: 0.05, def: 0.55 },
      { key: 'rowStep', label: 'Colour step / row', type: 'range', min: 0, max: 1, step: 0.01, def: 0.18 },
      { key: 'spread', label: 'Gradient spread', type: 'range', min: 0, max: 3, step: 0.05, def: 0.9 },
      { key: 'checker', label: 'Ink/paper cells', type: 'range', min: 0, max: 1, step: 0.01, def: 0.55 },
      { key: 'ripple', label: 'Ripple (uses Motion)', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6 },
      { key: 'background', label: 'Background', type: 'select', options: ['rows', 'gradient', 'solid'], def: 'rows' },
    ],

    build(C) {
      const { W, H, p } = C;
      const nodes = [];
      const Rx = (W / 2) * p.size;
      const cx = W * p.cx;
      const cy = H * p.cy;
      const N = p.rings;
      const rowH = H / p.rows;
      const sh = -C.shift;

      if (p.background === 'gradient') {
        nodes.push({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.lin(0, 0, 0, H, sh, sh + 2) });
      }

      // ring radii (shared by all rows) — ripple travels outward
      const radii = [];
      for (let i = 0; i <= N; i++) {
        const f = 1 - ((1 - p.core) * i) / N;
        const b = 1 + C.motion * 0.08 * p.ripple * C.osc(i / (N + 1));
        radii.push(Rx * f * b);
      }

      for (let j = 0; j < p.rows; j++) {
        const y0 = j * rowH;
        const off = C.glitch(j, 2) * W * 0.12;
        const kids = [];

        if (p.background === 'rows') {
          const a = sh + j * 0.11;
          kids.push({ t: 'rect', x: -W, y: y0, w: W * 3, h: rowH + 0.6, fill: C.lin(0, 0, W, 0, a, a + 0.8) });
        }

        for (let i = 0; i <= N; i++) {
          const rx = radii[i];
          const ry = rx * p.aspect;
          if (y0 > cy + ry || y0 + rowH < cy - ry) continue;
          let fill;
          if (i === N) {
            // core: soft horizontal bands
            const a = sh + 2 + j * 0.09;
            fill = C.lin(cx - rx, 0, cx + rx, 0, a, a + 0.6);
          } else {
            const r = C.rand(31, i, j)();
            if ((i + j) % 2 === 0 && r < p.checker) {
              fill = (((i + j) >> 1) + i) % 2 ? C.ink : C.paper;
            } else {
              const a = sh + i * p.ringStep + j * p.rowStep;
              fill = C.lin(cx - rx, 0, cx + rx, 0, a, a + p.spread);
            }
          }
          kids.push({ t: 'ellipse', cx, cy, rx, ry, fill });
        }

        if (kids.length) {
          nodes.push({
            t: 'group',
            clip: { t: 'rect', x: 0, y: y0, w: W, h: rowH + 0.6 },
            children: [{ t: 'group', tx: off, children: kids }],
          });
        }
      }
      return nodes;
    },
  });
})(window.GG);
