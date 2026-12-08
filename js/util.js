/* ------------------------------------------------------------------
   util.js — random, colour, palette, gradient stops, zip writer
   Everything hangs off the global GG namespace (no build step, works
   straight from file:// or any static server).
------------------------------------------------------------------- */
window.GG = window.GG || {};

(function (GG) {
  'use strict';

  /* ---------- deterministic randomness ---------- */
  // mulberry32 – small, fast, good enough for layout
  GG.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  // hash any number of ints into one 32-bit seed
  GG.hash = function () {
    let h = 2166136261;
    for (let i = 0; i < arguments.length; i++) {
      h ^= (arguments[i] * 1000) | 0;
      h = Math.imul(h, 16777619);
      h ^= h >>> 13;
    }
    return h >>> 0;
  };

  GG.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  GG.lerp = (a, b, t) => a + (b - a) * t;
  GG.mod = (a, n) => ((a % n) + n) % n;
  GG.TAU = Math.PI * 2;

  /* ---------- colour ---------- */
  function hexToRgb(hex) {
    let h = String(hex).trim().replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h.slice(0, 6), 16) || 0;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const c = (v) => GG.clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }
  const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const toSrgb = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055);

  function rgbToOklab(rgb) {
    const r = toLin(rgb[0]), g = toLin(rgb[1]), b = toLin(rgb[2]);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function oklabToRgb(lab) {
    const l = Math.pow(lab[0] + 0.3963377774 * lab[1] + 0.2158037573 * lab[2], 3);
    const m = Math.pow(lab[0] - 0.1055613458 * lab[1] - 0.0638541728 * lab[2], 3);
    const s = Math.pow(lab[0] - 0.0894841775 * lab[1] - 1.291485548 * lab[2], 3);
    return [
      toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
      toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
      toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
  }
  GG.hexToRgb = hexToRgb;
  GG.rgbToHex = rgbToHex;
  GG.luminance = (hex) => rgbToOklab(hexToRgb(hex))[0];

  /* ---------- palette ----------
     A palette is a cyclic colour ramp. Positions are in "palette units":
     x = 0 is colour 0, x = 1 colour 1 … x = P wraps back to colour 0.
     col(x) is a fast lookup table so modes can call it thousands of times
     per frame.                                                          */
  GG.makePalette = function (colors, interp) {
    const list = (colors && colors.length ? colors : ['#000000', '#ffffff']).slice();
    const P = list.length;
    const RES = 64;
    const rgbs = list.map(hexToRgb);
    const labs = rgbs.map(rgbToOklab);
    const lut = new Array(P * RES);
    for (let i = 0; i < P; i++) {
      const j = (i + 1) % P;
      for (let k = 0; k < RES; k++) {
        const f = k / RES;
        let rgb;
        if (interp === 'hard') rgb = rgbs[i];
        else if (interp === 'rgb') rgb = [0, 1, 2].map((c) => GG.lerp(rgbs[i][c], rgbs[j][c], f));
        else rgb = oklabToRgb([0, 1, 2].map((c) => GG.lerp(labs[i][c], labs[j][c], f)));
        lut[i * RES + k] = rgbToHex(rgb[0], rgb[1], rgb[2]);
      }
    }
    return {
      P,
      colors: list,
      hard: interp === 'hard',
      col(x) {
        const u = x - Math.floor(x / P) * P;
        return lut[Math.min(P * RES - 1, Math.floor(u * RES))];
      },
    };
  };

  /* ---------- gradient stops ----------
     Stops for a ramp that walks the palette from position a to b.
     steps = 0 → smooth; steps = n → n hard bands per palette unit.     */
  GG.gradStops = function (pal, a, b, steps) {
    const span = Math.abs(b - a);
    const out = [];
    if (span < 1e-6) {
      const c = pal.col(a);
      return [[0, c], [1, c]];
    }
    if (steps > 0) {
      const n = Math.max(1, Math.round(span * steps));
      for (let k = 0; k < n; k++) {
        const c = pal.col(a + ((b - a) * (k + 0.5)) / n);
        out.push([k / n, c], [(k + 1) / n, c]);
      }
      return out;
    }
    if (pal.hard) {
      // hard palette: break exactly on integer palette positions
      const dir = b > a ? 1 : -1;
      let x = a;
      let o = 0;
      while (o < 1 - 1e-9) {
        const next = dir > 0 ? Math.floor(x + 1e-9) + 1 : Math.ceil(x - 1e-9) - 1;
        const o2 = Math.min(1, Math.abs(next - a) / span);
        const c = pal.col(dir > 0 ? x + 1e-6 : x - 1e-6);
        out.push([o, c], [o2, c]);
        x = next;
        o = o2;
      }
      return out;
    }
    const n = Math.max(2, Math.ceil(span * 10) + 1);
    for (let k = 0; k < n; k++) out.push([k / (n - 1), pal.col(a + ((b - a) * k) / (n - 1))]);
    return out;
  };

  /* ---------- store-only ZIP writer (for PNG sequences) ---------- */
  const CRC = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  function crc32(u8) {
    let c = 0xffffffff;
    for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  // files: [{name, data: Uint8Array}] → Blob
  GG.zip = function (files) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name);
      const crc = crc32(f.data);
      const size = f.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(8, 0, true); // store
      lh.setUint32(14, crc, true);
      lh.setUint32(18, size, true);
      lh.setUint32(22, size, true);
      lh.setUint16(26, name.length, true);
      parts.push(lh.buffer, name, f.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, size, true);
      ch.setUint32(24, size, true);
      ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(ch.buffer, name);
      offset += 30 + name.length + size;
    }
    const cdSize = central.reduce((s, p) => s + (p.byteLength || p.length), 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, files.length, true);
    end.setUint16(10, files.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
  };

  GG.download = function (blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  };
})(window.GG);
