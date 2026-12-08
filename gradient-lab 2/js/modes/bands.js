/* Bands — stacked horizontal strips of gradient segments, checker rows and
   gradient "combs". Each row can scroll sideways and glitch-shift.
   (Ref: CVD Poster Kombat header) */
(function (GG) {
  'use strict';

  GG.registerMode({
    id: 'bands',
    name: 'Bands',
    params: [
      { key: 'rows', label: 'Rows', type: 'int', min: 3, max: 80, def: 18 },
      { key: 'variance', label: 'Row height variance', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
      { key: 'segments', label: 'Max segments / row', type: 'int', min: 1, max: 12, def: 4 },
      { key: 'checker', label: 'Checker rows', type: 'range', min: 0, max: 1, step: 0.01, def: 0.18 },
      { key: 'comb', label: 'Comb rows', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 },
      { key: 'vertical', label: 'Vertical fades (tall rows)', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
      { key: 'spread', label: 'Colour spread', type: 'range', min: 0.1, max: 3, step: 0.05, def: 1 },
      { key: 'orientation', label: 'Orientation', type: 'select', options: ['horizontal', 'vertical'], def: 'horizontal' },
      { key: 'scroll', label: 'Scroll speed (×width / loop)', type: 'int', min: 0, max: 4, def: 1 },
    ],

    build(C) {
      if (C.p.orientation === 'vertical') {
        // build as rows on a transposed canvas, then flip x/y back
        const T = Object.assign({}, C, { W: C.H, H: C.W, p: Object.assign({}, C.p, { orientation: 'horizontal' }) });
        return [{ t: 'group', m: [0, 1, 1, 0, 0, 0], children: this.build(T) }];
      }
      const { W, H, p } = C;
      const R = C.rand(11);
      const nodes = [];
      const n = p.rows;

      const ws = [];
      for (let i = 0; i < n; i++) ws.push(1 + p.variance * Math.pow(R(), 3) * 14);
      const sum = ws.reduce((a, b) => a + b, 0);

      let y = 0;
      for (let i = 0; i < n; i++) {
        const h = (ws[i] / sum) * H;
        const r = C.rand(21, i);
        const kind = r();
        const base = Math.floor(r() * C.P * 4) / 4 - C.shift;
        const spread = p.spread * (r() < 0.5 ? -1 : 1) * (0.5 + r());
        const content = [];

        if (kind < p.checker) {
          // checker: 1–3 sub-rows of alternating cells
          const sub = h > 18 ? 3 : h > 9 ? 2 : 1;
          const sh = h / sub;
          const count = Math.max(4, Math.round(W / (sh * (1 + r() * 1.5))));
          const cw = W / count;
          const colored = r() < 0.4;
          for (let s = 0; s < sub; s++) {
            for (let c = 0; c < count; c++) {
              const on = (c + s) % 2 === 0;
              const x = c * cw;
              let fill;
              if (colored) {
                const a = base + (on ? 0 : C.P / 2);
                fill = C.lin(x, 0, x + cw, 0, a, a + spread * 0.5);
              } else fill = on ? C.ink : C.paper;
              content.push({ t: 'rect', x, y: y + s * sh, w: cw + 0.4, h: sh + 0.4, fill });
            }
          }
        } else if (kind < p.checker + p.comb) {
          // comb: repeated narrow fades, optionally only over part of the row
          const from = r() < 0.5 ? 0 : Math.floor(r() * 3) / 4 * W;
          const sw = Math.max(4, h * (0.3 + r() * 0.9));
          const count = Math.max(1, Math.round((W - from) / sw));
          const cw = (W - from) / count;
          if (from > 0) content.push({ t: 'rect', x: 0, y, w: from + 0.4, h, fill: C.lin(0, 0, from, 0, base + 1, base + 1 + spread) });
          for (let c = 0; c < count; c++) {
            const x = from + c * cw;
            const a = base + (c / count) * spread;
            content.push({ t: 'rect', x, y, w: cw + 0.4, h, fill: C.lin(x, 0, x + cw, 0, a, a + 0.9) });
          }
        } else {
          // gradient segments
          const k = 1 + Math.floor(r() * p.segments);
          const sw = [];
          for (let s = 0; s < k; s++) sw.push(0.3 + Math.pow(r(), 2) * 2);
          const ss = sw.reduce((a, b) => a + b, 0);
          let x = 0;
          for (let s = 0; s < k; s++) {
            const w = (sw[s] / ss) * W;
            const a = base + s * 0.7 + r() * 0.5;
            const tall = h > H * 0.08 && r() < p.vertical;
            const fill = tall ? C.lin(0, y, 0, y + h, a, a + spread) : C.lin(x, 0, x + w, 0, a, a + spread);
            content.push({ t: 'rect', x, y, w: w + 0.4, h, fill });
            x += w;
          }
        }

        const speed = p.scroll ? Math.round((r() * 2 - 1) * p.scroll) : 0;
        const offset = C.phi * speed * W + C.glitch(i, 1) * W * 0.3;
        nodes.push(GG.wrapRow(content, y, h, W, offset));
        y += h;
      }
      return nodes;
    },
  });
})(window.GG);
