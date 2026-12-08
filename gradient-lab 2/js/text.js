/* ------------------------------------------------------------------
   text.js — text layer drawn on top of any mode.

   Layouts
     grid  : one glyph per column, repeated in rows; glyphs filled with
             gradients, optional cell blocks, cropping and glitch swaps
     rows  : the text repeated along full-width rows that scroll
     block : positioned lines (titles, credits, labels)

   Text becomes {t:'text'} scene nodes, so it renders the same in the
   preview, PNG, video and SVG (where it stays live, editable text).
------------------------------------------------------------------- */
(function (GG) {
  'use strict';

  GG.FONTS = {
    Sans: 'Helvetica Neue, Helvetica, Arial, sans-serif',
    Serif: 'Georgia, Times New Roman, serif',
    Mono: 'ui-monospace, Menlo, Consolas, monospace',
    Condensed: 'Impact, Haettenschweiler, Arial Narrow, sans-serif',
    Heavy: 'Arial Black, Helvetica Neue, Arial, sans-serif',
    'Installed font…': 'custom',
    'Loaded font file': 'file',
  };
  GG.FILE_FONT = 'GL Loaded Font';

  // which layouts each control applies to
  const ALL = ['grid', 'rows', 'block'];
  GG.textParams = [
    { key: 'font', label: 'Font', type: 'select', options: Object.keys(GG.FONTS), def: 'Sans', rebuild: true, on: ALL },
    { key: 'weight', label: 'Weight', type: 'select', options: ['300', '400', '500', '700', '900'], def: '400', on: ALL },
    { key: 'fill', label: 'Glyph fill', type: 'select', options: ['gradient', 'palette solid', 'ink', 'paper', 'background'], def: 'gradient', on: ALL },
    { key: 'direction', label: 'Gradient direction', type: 'select', options: ['horizontal', 'vertical'], def: 'horizontal', on: ALL },
    { key: 'spread', label: 'Gradient spread', type: 'range', min: 0, max: 4, step: 0.05, def: 1.2, on: ALL },
    { key: 'offset', label: 'Colour offset', type: 'range', min: 0, max: 8, step: 0.05, def: 0, on: ALL },
    { key: 'colStep', label: 'Colour step / column', type: 'range', min: 0, max: 2, step: 0.05, def: 0.35, on: ['grid'] },
    { key: 'rowStep', label: 'Colour step / row', type: 'range', min: 0, max: 2, step: 0.05, def: 0.5, on: ['grid', 'rows'] },
    { key: 'opacity', label: 'Opacity', type: 'range', min: 0, max: 1, step: 0.01, def: 1, on: ALL },
    { key: 'tracking', label: 'Tracking', type: 'range', min: -0.2, max: 1, step: 0.005, def: 0, on: ALL },

    { key: 'rows', label: 'Rows', type: 'int', min: 1, max: 40, def: 5, on: ['grid', 'rows'] },
    { key: 'widths', label: 'Column widths', type: 'select', options: ['natural', 'equal'], def: 'natural', on: ['grid'] },
    { key: 'proportion', label: 'Glyph shape', type: 'select', options: ['stretch to cell', 'keep proportions'], def: 'stretch to cell', on: ['grid'] },
    { key: 'size', label: 'Glyph size in cell', type: 'range', min: 0.2, max: 2.5, step: 0.01, def: 1.15, on: ['grid', 'rows'] },
    { key: 'stretchX', label: 'Horizontal stretch', type: 'range', min: 0.2, max: 4, step: 0.01, def: 1, on: ['grid', 'rows', 'block'] },
    { key: 'clip', label: 'Crop glyphs to cells', type: 'bool', def: true, on: ['grid'] },
    { key: 'margin', label: 'Margin', type: 'range', min: 0, max: 0.2, step: 0.005, def: 0, on: ['grid', 'rows'] },
    { key: 'cells', label: 'Cell blocks', type: 'select', options: ['none', 'rows', 'checker', 'columns', 'random'], def: 'rows', on: ['grid', 'rows'] },
    { key: 'cellAmount', label: 'Cell block amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.6, on: ['grid', 'rows'] },
    { key: 'cellStyle', label: 'Cell block fill', type: 'select', options: ['ink fade', 'ink', 'paper', 'palette'], def: 'ink fade', on: ['grid', 'rows'] },
    { key: 'glitch', label: 'Glyph swaps / shifts (uses Glitch)', type: 'range', min: 0, max: 1, step: 0.01, def: 0.5, on: ['grid'] },
    { key: 'speed', label: 'Scroll speed (×width / loop)', type: 'int', min: 0, max: 4, def: 1, on: ['rows'] },
    { key: 'separator', label: 'Separator', type: 'text', def: '  ', on: ['rows'] },

    { key: 'blockSize', label: 'Size (cap height)', type: 'range', min: 0.005, max: 0.6, step: 0.001, def: 0.08, on: ['block'] },
    { key: 'x', label: 'X', type: 'range', min: 0, max: 1, step: 0.001, def: 0.05, on: ['block'] },
    { key: 'y', label: 'Y (first baseline)', type: 'range', min: 0, max: 1, step: 0.001, def: 0.12, on: ['block'] },
    { key: 'align', label: 'Align', type: 'select', options: ['left', 'center', 'right'], def: 'left', on: ['block'] },
    { key: 'leading', label: 'Line height', type: 'range', min: 0.8, max: 4, step: 0.01, def: 1.5, on: ['block'] },
  ];

  GG.textDefaults = function () {
    const o = { enabled: false, layout: 'grid', content: '0003.344', customFamily: '' };
    for (const p of GG.textParams) o[p.key] = p.def;
    return o;
  };

  /* ---------- measuring ---------- */
  const cache = new Map();
  let mctx = null;
  GG.clearMeasure = () => cache.clear();

  GG.fontFamily = function (t) {
    const f = GG.FONTS[t.font] || GG.FONTS.Sans;
    if (f === 'custom') {
      const n = String(t.customFamily || '').trim();
      if (!n) return GG.FONTS.Sans;
      return (/[,'"]/.test(n) ? n : `"${n}"`) + ', sans-serif';
    }
    if (f === 'file') return `"${GG.FILE_FONT}", sans-serif`;
    return f;
  };

  // metrics at font-size 100 (all text nodes use size 100 and are scaled)
  GG.measure = function (str, fam, weight, track) {
    const key = str + '|' + fam + '|' + weight + '|' + track;
    let m = cache.get(key);
    if (m) return m;
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = `${weight} 100px ${fam}`;
    if ('letterSpacing' in mctx) mctx.letterSpacing = (track || 0) + 'px';
    const r = mctx.measureText(str);
    m = {
      adv: Math.max(1, r.width),
      asc: r.actualBoundingBoxAscent || 72,
      desc: r.actualBoundingBoxDescent || 0,
    };
    cache.set(key, m);
    return m;
  };

  /* ---------- layer ---------- */
  GG.textLayer = function (C, t) {
    if (!t || !t.enabled || !String(t.content || '').length) return [];
    const fam = GG.fontFamily(t);
    const weight = t.weight;
    const track = (t.tracking || 0) * 100;
    const capH = GG.measure('H', fam, weight, 0).asc;
    const base = { t: 'text', fam, weight, track, o: t.opacity };

    // glyph fill in the glyph's local (unscaled) space: x 0..adv, y -capH..0
    function glyphFill(a, adv) {
      switch (t.fill) {
        case 'ink': return C.ink;
        case 'paper': return C.paper;
        case 'background': return C.bg;
        case 'palette solid': return C.col(a);
        default:
          return t.direction === 'vertical'
            ? C.lin(0, -capH, 0, 0, a, a + t.spread)
            : C.lin(0, 0, adv, 0, a, a + t.spread);
      }
    }
    function cellFill(x, w, a) {
      if (t.cellStyle === 'ink') return C.ink;
      if (t.cellStyle === 'paper') return C.paper;
      if (t.cellStyle === 'palette') return C.lin(x, 0, x + w, 0, a + 0.5, a + 0.5 + t.spread);
      return { t: 'lin', x1: x, y1: 0, x2: x + w, y2: 0, stops: [[0, C.ink], [0.55, C.ink], [1, C.paper]] };
    }
    function cellOn(r, c) {
      const pick = { rows: r % 2 === 1, checker: (r + c) % 2 === 1, columns: c % 2 === 1, random: true }[t.cells];
      return !!pick && C.rand(61, r, c)() < t.cellAmount;
    }

    const W = C.W, H = C.H;
    const mg = t.margin * W;
    const x0 = mg, y0 = mg, aw = W - 2 * mg, ah = H - 2 * mg;
    const nodes = [];
    const a0 = (t.offset || 0) - C.shift;

    if (t.layout === 'block') {
      const lines = String(t.content).split('\n');
      const sy = (H * t.blockSize) / capH;
      const sx = sy * t.stretchX;
      const al = { left: 0, center: 0.5, right: 1 }[t.align] || 0;
      lines.forEach((line, li) => {
        if (!line.length) return;
        const m = GG.measure(line, fam, weight, track);
        const dx = C.glitch(li, 81) * W * 0.04;
        nodes.push(Object.assign({}, base, {
          text: line, x: W * t.x - m.adv * sx * al + dx, y: H * t.y + li * capH * sy * t.leading,
          sx, sy, fill: glyphFill(a0 + li * 0.5, m.adv),
        }));
      });
      return nodes;
    }

    const R = Math.max(1, t.rows | 0);
    const rowH = ah / R;

    if (t.layout === 'rows') {
      const unit = String(t.content).replace(/\n/g, ' ') + (t.separator || '');
      const m = GG.measure(unit, fam, weight, track);
      const sy = (rowH * t.size) / capH;
      // each repeat sits at an exact x, so renderer rounding can't accumulate into the wrap seam
      const count = Math.max(1, Math.round(W / (m.adv * sy * t.stretchX)));
      const step = W / count;
      const sx = step / m.adv;
      for (let r = 0; r < R; r++) {
        const y = y0 + r * rowH;
        const kids = [];
        if (t.cells !== 'none' && cellOn(r, 0)) kids.push({ t: 'rect', x: 0, y, w: W, h: rowH + 0.5, fill: cellFill(0, W, a0 + r) });
        const a = a0 + r * t.rowStep;
        const by = y + rowH / 2 + (capH * sy) / 2;
        for (let k = 0; k < count; k++) {
          const ak = a + (k * t.spread);
          kids.push(Object.assign({}, base, {
            text: unit, x: k * step, y: by, sx, sy,
            fill: t.fill === 'gradient' && t.direction === 'horizontal' ? C.lin(0, 0, m.adv, 0, ak, ak + t.spread) : glyphFill(a, m.adv),
          }));
        }
        const dir = r % 2 ? -1 : 1;
        const off = C.phi * (t.speed | 0) * dir * W + C.glitch(r, 82) * W * 0.2;
        nodes.push(GG.wrapRow(kids, y, rowH, W, off));
      }
      return nodes;
    }

    /* grid */
    const chars = Array.from(String(t.content).replace(/\n/g, ''));
    const n = chars.length;
    if (!n) return nodes;
    const advs = chars.map((ch) => GG.measure(ch, fam, weight, track).adv);
    const total = advs.reduce((s, v) => s + v, 0);
    const widths = t.widths === 'equal' ? chars.map(() => aw / n) : advs.map((v) => (v / total) * aw);
    const syBase = (rowH * t.size) / capH;
    const swap = t.glitch || 0;

    for (let r = 0; r < R; r++) {
      let cx = x0;
      const cy = y0 + r * rowH;
      for (let c = 0; c < n; c++) {
        const cw = widths[c];
        const kids = [];
        if (t.cells !== 'none' && cellOn(r, c)) kids.push({ t: 'rect', x: cx, y: cy, w: cw + 0.5, h: rowH + 0.5, fill: cellFill(cx, cw, a0 + c) });

        let ch = chars[c];
        let dx = 0;
        const gv = swap > 0 ? C.glitch(r, c, 71) * swap : 0;
        if (gv) {
          if (Math.abs(gv) > 0.35) ch = chars[Math.floor(Math.abs(gv) * 7919) % n];
          else dx = gv * cw * 1.5;
        }
        if (ch.trim()) {
          const m = GG.measure(ch, fam, weight, track);
          const sy = syBase;
          const sx = t.proportion === 'keep proportions' ? sy * t.stretchX : ((cw * t.size) / m.adv) * t.stretchX;
          const a = a0 + c * t.colStep + r * t.rowStep;
          kids.push(Object.assign({}, base, {
            text: ch, x: cx + (cw - m.adv * sx) / 2 + dx, y: cy + rowH / 2 + (capH * sy) / 2,
            sx, sy, fill: glyphFill(a, m.adv),
          }));
        }
        if (kids.length) {
          nodes.push(t.clip
            ? { t: 'group', clip: { t: 'rect', x: cx, y: cy, w: cw + 0.5, h: rowH + 0.5 }, children: kids }
            : { t: 'group', children: kids });
        }
        cx += cw;
      }
    }
    return nodes;
  };
})(window.GG);
