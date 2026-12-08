/* Op — pixel-stepped concentric lobes over op-art stripe grounds, with
   striped levels and mirrored layouts. (Ref: stepped / zebra op-art grid) */
(function (GG) {
  'use strict';

  const LAYOUTS = {
    single: [[0.5, 0.5, 1]],
    stack: [[0.5, 0.22, 0.62], [0.5, 0.5, 0.75], [0.5, 0.78, 0.62]],
    pair: [[0.3, 0.5, 0.8], [0.7, 0.5, 0.8]],
    bowtie: [[0.18, 0.5, 0.7], [0.82, 0.5, 0.7], [0.5, 0.5, 0.42]],
    quad: [[0.28, 0.28, 0.55], [0.72, 0.28, 0.55], [0.28, 0.72, 0.55], [0.72, 0.72, 0.55]],
    column: [[0.5, 0.18, 0.4], [0.5, 0.39, 0.4], [0.5, 0.61, 0.4], [0.5, 0.82, 0.4]],
  };

  GG.registerMode({
    id: 'op',
    name: 'Op stepped',
    params: [
      { key: 'layout', label: 'Layout', type: 'select', options: Object.keys(LAYOUTS), def: 'stack' },
      { key: 'levels', label: 'Levels', type: 'int', min: 1, max: 30, def: 9 },
      { key: 'size', label: 'Lobe size', type: 'range', min: 0.05, max: 1, step: 0.01, def: 0.42 },
      { key: 'aspect', label: 'Lobe aspect', type: 'range', min: 0.15, max: 3, step: 0.01, def: 0.62 },
      { key: 'pixel', label: 'Pixel step (1 = smooth)', type: 'range', min: 1, max: 40, step: 1, def: 8 },
      { key: 'levelStep', label: 'Colour step / level', type: 'range', min: 0, max: 2, step: 0.05, def: 0.45 },
      { key: 'fill', label: 'Level fill', type: 'select', options: ['gradient', 'solid', 'striped', 'mixed'], def: 'mixed' },
      { key: 'ground', label: 'Ground', type: 'select', options: ['vstripes', 'hstripes', 'checker', 'bands', 'solid'], def: 'vstripes' },
      { key: 'stripe', label: 'Stripe width', type: 'range', min: 1, max: 30, step: 0.5, def: 3 },
      { key: 'ripple', label: 'Ripple (uses Motion)', type: 'range', min: 0, max: 1, step: 0.01, def: 0.7 },
      { key: 'stripeScroll', label: 'Stripe scroll (periods / cycle)', type: 'int', min: 0, max: 8, def: 2 },
    ],

    build(C) {
      const { W, H, p } = C;
      const nodes = [];
      const sw = p.stripe;
      const sh = -C.shift;
      const scroll = C.phi * (C.mc || 1) * p.stripeScroll * 2 * sw;

      /* ---- ground ---- */
      if (p.ground === 'vstripes' || p.ground === 'hstripes') {
        const vert = p.ground === 'vstripes';
        const L = vert ? W : H;
        const kids = [{ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.paper }];
        for (let s = -2 * sw; s < L + 2 * sw; s += 2 * sw) {
          kids.push(vert ? { t: 'rect', x: s, y: 0, w: sw, h: H, fill: C.ink } : { t: 'rect', x: 0, y: s, w: W, h: sw, fill: C.ink });
        }
        const off = GG.mod(scroll, 2 * sw);
        nodes.push({ t: 'group', clip: { t: 'rect', x: 0, y: 0, w: W, h: H }, tx: vert ? off : 0, ty: vert ? 0 : off, children: kids });
      } else if (p.ground === 'checker') {
        const cs = sw * 4;
        nodes.push({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.paper });
        for (let y = 0, r = 0; y < H; y += cs, r++)
          for (let x = (r % 2) * cs; x < W; x += 2 * cs) nodes.push({ t: 'rect', x, y, w: cs, h: cs, fill: C.ink });
      } else if (p.ground === 'bands') {
        const n = 14;
        for (let j = 0; j < n; j++) {
          const y = (j * H) / n;
          const a = sh + j * 0.21;
          nodes.push({ t: 'rect', x: 0, y, w: W, h: H / n + 0.6, fill: C.lin(0, y, 0, y + H / n, a, a + 0.7) });
        }
      } else {
        nodes.push({ t: 'rect', x: 0, y: 0, w: W, h: H, fill: C.bg });
      }

      /* ---- lobes ---- */
      const lobes = LAYOUTS[p.layout] || LAYOUTS.single;
      const q = p.pixel;
      lobes.forEach((L, li) => {
        const lx = W * L[0], ly = H * L[1];
        const Rx = W * p.size * L[2];
        const Ry = Rx * p.aspect;
        const gx = C.glitch(li, 3) * W * 0.05;
        for (let k = 0; k < p.levels; k++) {
          const f = 1 - k / p.levels;
          const rip = 1 + C.motion * 0.14 * p.ripple * C.osc(-k / p.levels + li * 0.25);
          const rx = Rx * f * rip, ry = Ry * f * rip;
          if (rx < 0.5 || ry < 0.5) continue;
          const shape = GG.steppedEllipse(lx + gx, ly, rx, ry, q);
          const a = sh + k * p.levelStep + li * 0.7;
          let style = p.fill;
          if (style === 'mixed') style = k % 3 === 1 ? 'striped' : 'gradient';

          if (style === 'striped') {
            const kids = [{ t: 'rect', x: lx + gx - rx - q, y: ly - ry - q, w: 2 * rx + 2 * q, h: 2 * ry + 2 * q, fill: C.paper }];
            const step = Math.max(2, sw * 2);
            for (let y = ly - ry - q; y < ly + ry + q; y += step) {
              kids.push({ t: 'rect', x: lx + gx - rx - q, y, w: 2 * rx + 2 * q, h: step / 2, fill: C.ink });
            }
            nodes.push({ t: 'group', clip: shape, children: kids });
          } else {
            shape.fill = style === 'solid' ? C.col(a) : C.lin(0, ly - ry, 0, ly + ry, a, a + 1);
            nodes.push(shape);
          }
        }
      });
      return nodes;
    },
  });
})(window.GG);
