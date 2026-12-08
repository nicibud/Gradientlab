/* ------------------------------------------------------------------
   scene.js — a tiny vector scene graph with two renderers.

   Every mode builds the SAME scene description; it is drawn to a
   <canvas> for preview / PNG / video, and serialised to SVG for vector
   export. So what you see is exactly what the SVG contains.

   Node types
     {t:'rect',    x, y, w, h,           fill, o?}
     {t:'ellipse', cx, cy, rx, ry,       fill, o?}
     {t:'poly',    pts:[[x,y],...],      fill, o?}
     {t:'text',    text, x, y, sx, sy, fam, weight, track, fill, o?}
                   (font-size 100, baseline at x,y, then scaled by sx,sy;
                    the fill gradient lives in that local glyph space)
     {t:'group',   clip?:shape, m?:[a,b,c,d,e,f], tx?, ty?, o?, children:[...]}

   Fill
     '#rrggbb'
     {t:'lin', x1,y1,x2,y2, stops:[[offset,'#hex'],...]}
     {t:'rad', cx,cy, rx,ry, stops}           (elliptical radial)
------------------------------------------------------------------- */
(function (GG) {
  'use strict';

  /* ================= Canvas renderer ================= */
  function path(ctx, n) {
    ctx.beginPath();
    if (n.t === 'rect') ctx.rect(n.x, n.y, n.w, n.h);
    else if (n.t === 'ellipse') ctx.ellipse(n.cx, n.cy, Math.max(n.rx, 1e-4), Math.max(n.ry, 1e-4), 0, 0, GG.TAU);
    else if (n.t === 'poly') {
      const p = n.pts;
      if (!p.length) return;
      ctx.moveTo(p[0][0], p[0][1]);
      for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]);
      ctx.closePath();
    }
  }

  function addStops(g, stops) {
    for (const s of stops) g.addColorStop(GG.clamp(s[0], 0, 1), s[1]);
  }

  function fill(ctx, f) {
    if (typeof f === 'string') {
      ctx.fillStyle = f;
      ctx.fill();
    } else if (f.t === 'lin') {
      const g = ctx.createLinearGradient(f.x1, f.y1, f.x2, f.y2);
      addStops(g, f.stops);
      ctx.fillStyle = g;
      ctx.fill();
    } else if (f.t === 'rad') {
      // path already lives in the current space; the gradient is placed in a
      // scaled space so a unit circle becomes the ellipse.
      ctx.save();
      ctx.translate(f.cx, f.cy);
      ctx.scale(Math.max(f.rx, 1e-4), Math.max(f.ry, 1e-4));
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      addStops(g, f.stops);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.restore();
    }
  }

  function styleOf(ctx, f) {
    if (typeof f === 'string') return f;
    let g;
    if (f.t === 'lin') g = ctx.createLinearGradient(f.x1, f.y1, f.x2, f.y2);
    else g = ctx.createRadialGradient(f.cx, f.cy, 0, f.cx, f.cy, Math.max(f.rx, f.ry, 1e-4));
    addStops(g, f.stops);
    return g;
  }

  function drawText(ctx, n) {
    ctx.save();
    if (n.o != null && n.o < 1) ctx.globalAlpha *= n.o;
    ctx.translate(n.x, n.y);
    ctx.scale(n.sx || 1, n.sy || 1);
    ctx.font = `${n.weight || 400} 100px ${n.fam}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = (n.track || 0) + 'px';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = styleOf(ctx, n.fill);
    ctx.fillText(n.text, 0, 0);
    ctx.restore();
  }

  function drawNode(ctx, n) {
    if (n.t === 'text') return drawText(ctx, n);
    const hasAlpha = n.o != null && n.o < 1;
    if (n.t === 'group') {
      ctx.save();
      if (hasAlpha) ctx.globalAlpha *= n.o;
      if (n.clip) {
        path(ctx, n.clip);
        ctx.clip();
      }
      if (n.m) ctx.transform(n.m[0], n.m[1], n.m[2], n.m[3], n.m[4], n.m[5]);
      if (n.tx || n.ty) ctx.translate(n.tx || 0, n.ty || 0);
      for (const c of n.children) drawNode(ctx, c);
      ctx.restore();
      return;
    }
    if (hasAlpha) {
      ctx.save();
      ctx.globalAlpha *= n.o;
    }
    path(ctx, n);
    fill(ctx, n.fill);
    if (hasAlpha) ctx.restore();
  }

  GG.drawScene = function (ctx, scene) {
    ctx.save();
    ctx.fillStyle = scene.bg || '#000';
    ctx.fillRect(0, 0, scene.w, scene.h);
    for (const n of scene.nodes) drawNode(ctx, n);
    ctx.restore();
  };

  /* ================= SVG renderer ================= */
  const r2 = (v) => {
    const x = Math.round(v * 100) / 100;
    return Object.is(x, -0) ? 0 : x;
  };

  GG.sceneToSVG = function (scene, opts) {
    opts = opts || {};
    const defs = [];
    let uid = 0;
    const nextId = (p) => p + (uid++).toString(36);
    const stopsXml = (stops) =>
      stops.map((s) => `<stop offset="${r2(GG.clamp(s[0], 0, 1))}" stop-color="${s[1]}"/>`).join('');

    function fillAttr(f) {
      if (typeof f === 'string') return f;
      const id = nextId('g');
      if (f.t === 'lin') {
        defs.push(
          `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${r2(f.x1)}" y1="${r2(f.y1)}" x2="${r2(f.x2)}" y2="${r2(f.y2)}">${stopsXml(f.stops)}</linearGradient>`
        );
      } else {
        defs.push(
          `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="1" gradientTransform="translate(${r2(f.cx)} ${r2(f.cy)}) scale(${r2(Math.max(f.rx, 1e-3))} ${r2(Math.max(f.ry, 1e-3))})">${stopsXml(f.stops)}</radialGradient>`
        );
      }
      return `url(#${id})`;
    }

    function shapeXml(n, fillStr) {
      const f = fillStr ? ` fill="${fillStr}"` : '';
      const o = n.o != null && n.o < 1 ? ` opacity="${r2(n.o)}"` : '';
      if (n.t === 'rect') return `<rect x="${r2(n.x)}" y="${r2(n.y)}" width="${r2(n.w)}" height="${r2(n.h)}"${f}${o}/>`;
      if (n.t === 'ellipse') return `<ellipse cx="${r2(n.cx)}" cy="${r2(n.cy)}" rx="${r2(n.rx)}" ry="${r2(n.ry)}"${f}${o}/>`;
      if (n.t === 'poly') return `<polygon points="${n.pts.map((p) => r2(p[0]) + ',' + r2(p[1])).join(' ')}"${f}${o}/>`;
      return '';
    }

    const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const r4 = (v) => Math.round(v * 10000) / 10000;

    function textXml(n) {
      const o = n.o != null && n.o < 1 ? ` opacity="${r2(n.o)}"` : '';
      const ls = n.track ? ` letter-spacing="${r2(n.track)}"` : '';
      return `<text xml:space="preserve" transform="translate(${r2(n.x)} ${r2(n.y)}) scale(${r4(n.sx || 1)} ${r4(n.sy || 1)})" font-family="${esc(n.fam)}" font-size="100" font-weight="${esc(n.weight || 400)}"${ls} fill="${fillAttr(n.fill)}"${o}>${esc(n.text)}</text>`;
    }

    function nodeXml(n) {
      if (n.t === 'text') return textXml(n);
      if (n.t === 'group') {
        let inner = n.children.map(nodeXml).join('');
        if (n.tx || n.ty) inner = `<g transform="translate(${r2(n.tx || 0)} ${r2(n.ty || 0)})">${inner}</g>`;
        if (n.m) inner = `<g transform="matrix(${n.m.map(r2).join(' ')})">${inner}</g>`;
        const attrs = [];
        if (n.clip) {
          const id = nextId('c');
          defs.push(`<clipPath id="${id}">${shapeXml(n.clip, null)}</clipPath>`);
          attrs.push(`clip-path="url(#${id})"`);
        }
        if (n.o != null && n.o < 1) attrs.push(`opacity="${r2(n.o)}"`);
        return attrs.length ? `<g ${attrs.join(' ')}>${inner}</g>` : inner;
      }
      return shapeXml(n, fillAttr(n.fill));
    }

    const body = scene.nodes.map(nodeXml).join('\n');
    let grain = '';
    if (opts.grain && opts.grain.amount > 0) {
      const g = opts.grain;
      const freq = r2(0.75 / Math.max(0.2, g.size));
      defs.push(
        `<filter id="grain" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
          `<feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${g.seed | 0}" stitchTiles="stitch"/>` +
          `<feColorMatrix type="saturate" values="0"/></filter>`
      );
      grain = `\n<rect width="${r2(scene.w)}" height="${r2(scene.h)}" filter="url(#grain)" opacity="${r2(g.amount)}" style="mix-blend-mode:${g.blend || 'overlay'}"/>`;
    }

    if (opts.fontFace) {
      defs.unshift(`<style>@font-face{font-family:"${opts.fontFace.family}";src:url(${opts.fontFace.url});}</style>`);
    }

    const W = opts.width || scene.w;
    const H = opts.height || scene.h;
    return (
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<svg xmlns="http://www.w3.org/2000/svg" width="${r2(W)}" height="${r2(H)}" viewBox="0 0 ${r2(scene.w)} ${r2(scene.h)}">\n` +
      `<defs>${defs.join('\n')}</defs>\n` +
      `<rect width="${r2(scene.w)}" height="${r2(scene.h)}" fill="${scene.bg || '#000'}"/>\n` +
      body +
      grain +
      `\n</svg>\n`
    );
  };
})(window.GG);
