/* ------------------------------------------------------------------
   app.js — state, panel UI, preview loop, grain and exporters.
------------------------------------------------------------------- */
(function (GG) {
  'use strict';

  const STORE_KEY = 'gradient-lab-state-v1';

  /* ================= state ================= */
  const FORMATS = {
    'A poster (1:√2)': [1, Math.SQRT2],
    'Square 1:1': [1, 1],
    'Portrait 4:5': [4, 5],
    'Portrait 3:4': [3, 4],
    'Story 9:16': [9, 16],
    'Landscape 16:9': [16, 9],
    'Landscape 3:2': [3, 2],
    Custom: null,
  };

  const DEFAULTS = {
    mode: 'rings',
    format: 'A poster (1:√2)',
    customW: 1200,
    customH: 1600,
    seed: 7,
    palette: GG.palettes['Kombat neon'].slice(),
    interp: 'oklab',
    steps: 0,
    bg: '#120d22',
    ink: '#120d22',
    paper: '#c9d8ea',
    // animation
    playing: true,
    loopSec: 6,
    previewSpeed: 1,
    colorCycles: 1,
    motion: 0.6,
    motionCycles: 1,
    glitch: 0.25,
    glitchSteps: 8,
    // grain
    grain: 0.28,
    grainSize: 1,
    grainBlend: 'overlay',
    grainAnimated: true,
    grainInSvg: true,
    // export
    pngWidth: 4000,
    videoWidth: 1920,
    fps: 30,
    loops: 2,
    bitrate: 24,
    videoFormat: 'auto',
    seqWidth: 1920,
    modes: {},
    text: GG.textDefaults(),
  };

  let state = load();
  let phase = 0; // 0..1
  const openSecs = new Set(['Look', 'Mode', 'Colour', 'Structure', 'Text', 'Animation']);

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY));
      if (s) return withTextDefaults(Object.assign(structuredClone(DEFAULTS), s, { playing: true }));
    } catch (e) { /* ignore */ }
    return structuredClone(DEFAULTS);
  }
  function withTextDefaults(st) {
    st.text = Object.assign(GG.textDefaults(), st.text || {});
    return st;
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
    }, 250);
  }
  function modeParams() {
    state.modes[state.mode] = Object.assign(GG.modeDefaults(state.mode), state.modes[state.mode] || {});
    return state.modes[state.mode];
  }

  /* ================= geometry ================= */
  function logical() {
    let ar = FORMATS[state.format];
    if (!ar) ar = [Math.max(1, state.customW), Math.max(1, state.customH)];
    const W = GG.LOGICAL_W;
    return { W, H: (W * ar[1]) / ar[0] };
  }
  function pixelSize(width) {
    const L = logical();
    const w = Math.round(width);
    return { w, h: Math.round((w * L.H) / L.W) };
  }

  /* ================= rendering ================= */
  const noiseTile = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const x = c.getContext('2d');
    const img = x.createImageData(256, 256);
    const r = GG.rng(12345);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = (r() * 255) | 0;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    return c;
  })();

  function frameIndex(phi) {
    return Math.round(phi * state.loopSec * state.fps);
  }

  function drawGrain(ctx, pw, ph, unitPx, frame) {
    if (!(state.grain > 0)) return;
    const r = GG.rng(GG.hash(state.seed, state.grainAnimated ? frame : 0, 99));
    const k = Math.max(0.5, state.grainSize * unitPx);
    const pat = ctx.createPattern(noiseTile, 'repeat');
    if (pat.setTransform) pat.setTransform(new DOMMatrix([k, 0, 0, k, r() * 256 * k, r() * 256 * k]));
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = state.grainBlend;
    ctx.globalAlpha = state.grain;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, pw, ph);
    ctx.restore();
  }

  // render state at phase phi into a canvas of pixel width pw
  function renderTo(canvas, pw, phi) {
    const L = logical();
    const ph = Math.round((pw * L.H) / L.W);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    const s = pw / L.W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    const scene = GG.buildScene(state, phi, L.W, L.H);
    GG.drawScene(ctx, scene);
    drawGrain(ctx, pw, ph, s, frameIndex(phi));
    return scene;
  }

  /* ================= preview ================= */
  const view = document.getElementById('view');
  const stageInner = document.querySelector('.stage-inner');
  let viewCss = { w: 400, h: 560 };
  let dirty = true;

  function fitView() {
    const L = logical();
    const box = stageInner.getBoundingClientRect();
    const maxW = Math.max(50, box.width - 56);
    const maxH = Math.max(50, box.height - 56);
    const s = Math.min(maxW / L.W, maxH / L.H);
    viewCss = { w: Math.floor(L.W * s), h: Math.floor(L.H * s) };
    view.style.width = viewCss.w + 'px';
    view.style.height = viewCss.h + 'px';
    dirty = true;
  }
  new ResizeObserver(fitView).observe(stageInner);

  let last = performance.now();
  function tick(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (state.playing && !exporting) {
      phase = (phase + (dt * state.previewSpeed) / Math.max(0.1, state.loopSec)) % 1;
      if (phase < 0) phase += 1;
      dirty = true;
    }
    if (dirty && !exporting) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      renderTo(view, Math.round(viewCss.w * dpr), phase);
      dirty = false;
      updateStatus();
    }
    requestAnimationFrame(tick);
  }

  const $ = (id) => document.getElementById(id);
  function updateStatus() {
    const L = logical();
    $('status-mode').textContent = (GG.modes[state.mode] || {}).name + ' · seed ' + state.seed;
    $('status-size').textContent = `${Math.round(L.W)}×${Math.round(L.H)} units`;
    const total = Math.round(state.loopSec * state.fps);
    $('status-frame').textContent = `frame ${frameIndex(phase) % total} / ${total}`;
    if (phaseInput && document.activeElement !== phaseInput) {
      phaseInput.value = phase;
      phaseVal.textContent = (phase * state.loopSec).toFixed(2) + 's';
    }
    $('btn-play').textContent = state.playing ? '❚❚' : '▶';
  }

  /* ================= UI helpers ================= */
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === 'class') e.className = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else if (k in e && typeof attrs[k] !== 'string') e[k] = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  };

  function changed(rebuild) {
    fitView();
    save();
    if (rebuild) buildPanel();
  }

  function fmt(v, step) {
    if (typeof v !== 'number') return String(v);
    const d = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
    return v.toFixed(d);
  }

  /** generic control: def = {key,label,type,min,max,step,options,def} bound to obj[key] */
  function control(def, obj, opts) {
    opts = opts || {};
    const key = def.key;
    if (obj[key] === undefined) obj[key] = def.def;
    if (def.type === 'range' || def.type === 'int') {
      const step = def.type === 'int' ? 1 : def.step || 0.01;
      const val = el('span', { class: 'val', title: 'click to type · double-click label to reset' }, fmt(obj[key], step));
      const input = el('input', { type: 'range', min: def.min, max: def.max, step });
      input.value = obj[key];
      input.addEventListener('input', () => {
        obj[key] = def.type === 'int' ? parseInt(input.value, 10) : parseFloat(input.value);
        val.textContent = fmt(obj[key], step);
        changed(opts.rebuild);
      });
      val.addEventListener('click', () => {
        const v = prompt(def.label, obj[key]);
        if (v == null || isNaN(parseFloat(v))) return;
        obj[key] = def.type === 'int' ? Math.round(parseFloat(v)) : parseFloat(v);
        input.value = obj[key];
        val.textContent = fmt(obj[key], step);
        changed(opts.rebuild);
      });
      const label = el('label', { title: 'double-click to reset' }, def.label);
      label.addEventListener('dblclick', () => {
        if (def.def === undefined) return;
        obj[key] = def.def;
        input.value = obj[key];
        val.textContent = fmt(obj[key], step);
        changed(opts.rebuild);
      });
      return el('div', { class: 'row' }, label, val, input);
    }
    if (def.type === 'select') {
      const s = el('select', {});
      for (const o of def.options) s.append(el('option', { value: o }, o));
      s.value = obj[key];
      s.addEventListener('change', () => { obj[key] = s.value; changed(opts.rebuild); });
      return el('div', { class: 'row inline' }, el('label', {}, def.label), s);
    }
    if (def.type === 'bool') {
      const c = el('input', { type: 'checkbox' });
      c.checked = !!obj[key];
      c.addEventListener('change', () => { obj[key] = c.checked; changed(opts.rebuild); });
      return el('div', { class: 'row check' }, el('label', {}, def.label), c);
    }
    if (def.type === 'text' || def.type === 'textarea') {
      const i = def.type === 'text' ? el('input', { type: 'text' }) : el('textarea', { rows: 3, spellcheck: false });
      i.value = obj[key];
      i.addEventListener('input', () => { obj[key] = i.value; changed(); });
      if (def.type === 'textarea') return el('div', { style: 'display:grid;gap:4px' }, el('label', { class: 'hint' }, def.label), i);
      return el('div', { class: 'row inline' }, el('label', {}, def.label), i);
    }
    if (def.type === 'number') {
      const n = el('input', { type: 'number', min: def.min, max: def.max, step: def.step || 1 });
      n.value = obj[key];
      n.addEventListener('change', () => { obj[key] = parseFloat(n.value) || def.def; changed(opts.rebuild); });
      return el('div', { class: 'row inline' }, el('label', {}, def.label), n);
    }
    return el('div');
  }

  function section(title, ...kids) {
    const d = el('details', { class: 'sec' }, el('summary', {}, title), el('div', { class: 'sec-body' }, ...kids));
    d.open = openSecs.has(title);
    d.addEventListener('toggle', () => (d.open ? openSecs.add(title) : openSecs.delete(title)));
    return d;
  }

  /* ================= panel ================= */
  let phaseInput = null;
  let phaseVal = null;

  function buildPanel() {
    const body = $('panel-body');
    const scroll = body.scrollTop;
    body.innerHTML = '';

    /* ---- Look ---- */
    const lookSel = el('select', {}, el('option', { value: '' }, 'Load a look…'));
    for (const k in GG.looks) lookSel.append(el('option', { value: k }, k));
    lookSel.addEventListener('change', () => { if (lookSel.value) applyLook(GG.looks[lookSel.value]); });
    body.append(
      section('Look',
        lookSel,
        el('div', { class: 'btns' },
          el('button', { class: 'btn', onclick: reseed, title: 'R' }, 'New seed'),
          el('button', { class: 'btn', onclick: randomLook }, 'Surprise me'),
          el('button', { class: 'btn', onclick: saveJson }, 'Save .json'),
          el('button', { class: 'btn', onclick: () => $('file-json').click() }, 'Load .json'),
        ),
        control({ key: 'seed', label: 'Seed', type: 'int', min: 1, max: 9999, def: 7 }, state),
        el('button', { class: 'btn', onclick: resetAll }, 'Reset everything'),
      )
    );

    /* ---- Mode ---- */
    const seg = el('div', { class: 'seg' });
    for (const id of GG.modeOrder) {
      seg.append(el('button', {
        class: id === state.mode ? 'on' : '',
        onclick: () => { state.mode = id; changed(true); },
      }, GG.modes[id].name.split(' ')[0]));
    }
    body.append(section('Mode', seg,
      control({ key: 'format', label: 'Format', type: 'select', options: Object.keys(FORMATS) }, state, { rebuild: true }),
      state.format === 'Custom' ? el('div', { class: 'trio' },
        control({ key: 'customW', label: 'W ratio', type: 'number', min: 1, def: 1200 }, state),
        control({ key: 'customH', label: 'H ratio', type: 'number', min: 1, def: 1600 }, state)) : null,
    ));

    /* ---- Colour ---- */
    body.append(section('Colour', paletteEditor(),
      (() => {
        const s = el('select', {}, el('option', { value: '' }, 'Palette preset…'));
        for (const k in GG.palettes) s.append(el('option', { value: k }, k));
        s.addEventListener('change', () => { if (s.value) { state.palette = GG.palettes[s.value].slice(); changed(true); } });
        return s;
      })(),
      el('div', { class: 'btns' },
        el('button', { class: 'btn', onclick: () => { state.palette.reverse(); changed(true); } }, 'Reverse'),
        el('button', { class: 'btn', onclick: shufflePalette }, 'Shuffle'),
        el('button', { class: 'btn', onclick: pastePalette }, 'Paste hex'),
        el('button', { class: 'btn', onclick: copyPalette }, 'Copy hex'),
      ),
      el('div', { class: 'trio' },
        colorChip('Background', 'bg'), colorChip('Ink', 'ink'), colorChip('Paper', 'paper')),
      control({ key: 'interp', label: 'Blend', type: 'select', options: ['oklab', 'rgb', 'hard'] }, state, { rebuild: true }),
      control({ key: 'steps', label: 'Gradient steps (0 = smooth)', type: 'int', min: 0, max: 24, def: 0 }, state),
    ));

    /* ---- Structure (mode params) ---- */
    const mp = modeParams();
    body.append(section('Structure',
      ...GG.modes[state.mode].params.map((d) => control(d, mp, { rebuild: d.type === 'select' })),
      el('button', { class: 'btn', onclick: () => { state.modes[state.mode] = GG.modeDefaults(state.mode); changed(true); } }, 'Reset structure'),
    ));

    /* ---- Text ---- */
    body.append(textSection());

    /* ---- Animation ---- */
    phaseInput = el('input', { type: 'range', min: 0, max: 0.9999, step: 0.0001 });
    phaseVal = el('span', { class: 'val' }, '0s');
    phaseInput.value = phase;
    phaseInput.addEventListener('input', () => {
      state.playing = false;
      phase = parseFloat(phaseInput.value);
      phaseVal.textContent = (phase * state.loopSec).toFixed(2) + 's';
      dirty = true;
    });
    body.append(section('Animation',
      el('div', { class: 'row' }, el('label', {}, 'Scrub (pauses)'), phaseVal, phaseInput),
      control({ key: 'loopSec', label: 'Loop length (s)', type: 'range', min: 1, max: 30, step: 0.5, def: 6 }, state),
      control({ key: 'previewSpeed', label: 'Preview speed', type: 'range', min: 0, max: 4, step: 0.05, def: 1 }, state),
      control({ key: 'colorCycles', label: 'Colour flow (cycles / loop, ± direction)', type: 'int', min: -4, max: 4, def: 1 }, state),
      control({ key: 'motion', label: 'Motion amount', type: 'range', min: 0, max: 2, step: 0.01, def: 0.6 }, state),
      control({ key: 'motionCycles', label: 'Motion cycles / loop', type: 'int', min: 0, max: 8, def: 1 }, state),
      control({ key: 'glitch', label: 'Glitch amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.25 }, state),
      control({ key: 'glitchSteps', label: 'Glitch changes / loop', type: 'int', min: 1, max: 60, def: 8 }, state),
      el('div', { class: 'hint' }, 'All motion uses whole cycles per loop, so exports loop seamlessly.'),
    ));

    /* ---- Grain ---- */
    body.append(section('Grain',
      control({ key: 'grain', label: 'Amount', type: 'range', min: 0, max: 1, step: 0.01, def: 0.28 }, state),
      control({ key: 'grainSize', label: 'Size', type: 'range', min: 0.3, max: 4, step: 0.05, def: 1 }, state),
      control({ key: 'grainBlend', label: 'Blend', type: 'select', options: ['overlay', 'soft-light', 'multiply', 'screen', 'source-over'] }, state),
      control({ key: 'grainAnimated', label: 'Animated grain', type: 'bool' }, state),
      control({ key: 'grainInSvg', label: 'Include grain in SVG (filter)', type: 'bool' }, state),
    ));

    /* ---- Export ---- */
    const dimsHint = el('div', { class: 'hint' });
    const refreshHint = () => {
      const a = pixelSize(state.pngWidth), v = pixelSize(state.videoWidth);
      dimsHint.textContent = `PNG ${a.w}×${a.h}px · video ${v.w & ~1}×${v.h & ~1}px · ${Math.round(state.loopSec * state.fps)} frames / loop`;
    };
    refreshHint();
    const exp = section('Export',
      control({ key: 'pngWidth', label: 'PNG width (px)', type: 'number', min: 64, max: 16000, def: 4000 }, state),
      el('div', { class: 'btns' },
        el('button', { class: 'btn primary', onclick: exportPNG }, 'PNG'),
        el('button', { class: 'btn primary', onclick: exportSVG }, 'SVG'),
      ),
      control({ key: 'videoWidth', label: 'Video width (px)', type: 'number', min: 64, max: 4096, def: 1920 }, state),
      control({ key: 'fps', label: 'FPS', type: 'select', options: [24, 25, 30, 50, 60] }, state),
      control({ key: 'loops', label: 'Loops in video', type: 'int', min: 1, max: 10, def: 2 }, state),
      control({ key: 'bitrate', label: 'Bitrate (Mbps)', type: 'int', min: 2, max: 80, def: 24 }, state),
      control({ key: 'videoFormat', label: 'Container', type: 'select', options: ['auto', 'mp4', 'webm'] }, state),
      el('button', { class: 'btn primary', onclick: exportVideo }, 'Record video'),
      control({ key: 'seqWidth', label: 'Sequence width (px)', type: 'number', min: 64, max: 8000, def: 1920 }, state),
      el('button', { class: 'btn primary', onclick: exportSequence }, 'PNG sequence (.zip, frame-exact)'),
      dimsHint,
      el('div', { class: 'hint' }, 'Video is recorded in real time; if your machine can’t keep up, use the PNG sequence and assemble it with ffmpeg (see README).'),
    );
    exp.addEventListener('input', refreshHint);
    exp.addEventListener('change', refreshHint);
    body.append(exp);

    body.scrollTop = scroll;
    // fps select stores strings
    state.fps = parseInt(state.fps, 10) || 30;
    fitView();
  }

  /* ---------- text section ---------- */
  function textSection() {
    const t = state.text;
    const layoutSeg = el('div', { class: 'seg', style: 'grid-template-columns:repeat(3,1fr)' });
    for (const id of ['grid', 'rows', 'block']) {
      layoutSeg.append(el('button', { class: id === t.layout ? 'on' : '', onclick: () => { t.layout = id; changed(true); } }, id));
    }
    const kids = [
      control({ key: 'enabled', label: 'Show text', type: 'bool' }, t, { rebuild: true }),
      control({ key: 'content', label: t.layout === 'block' ? 'Text (new line = new line)' : t.layout === 'grid' ? 'Text (one column per character)' : 'Text', type: 'textarea' }, t),
      layoutSeg,
    ];
    for (const d of GG.textParams) {
      if (!d.on.includes(t.layout)) continue;
      kids.push(control(d, t, { rebuild: d.rebuild }));
      if (d.key === 'font' && t.font === 'Installed font…') {
        kids.push(control({ key: 'customFamily', label: 'Family name', type: 'text', def: '' }, t));
      }
      if (d.key === 'font' && t.font === 'Loaded font file') {
        kids.push(el('div', { class: 'btns' },
          el('button', { class: 'btn', onclick: () => $('file-font').click() }, fontFile.name ? 'Replace font file' : 'Load .ttf / .otf / .woff'),
        ), el('div', { class: 'hint' }, fontFile.name ? 'Using ' + fontFile.name + ' (embedded into SVG exports)' : 'No font file loaded yet.'));
      }
    }
    kids.push(el('div', { class: 'hint' }, 'Text is drawn over any mode and stays editable text in SVG. Fonts must be installed to view that SVG elsewhere, unless you loaded a font file (then it is embedded).'));
    const sec = section('Text', ...kids);
    if (!t.enabled) sec.querySelectorAll('.sec-body > *:not(:first-child)').forEach((n) => (n.style.opacity = 0.45));
    return sec;
  }

  const FONT_KEY = 'gradient-lab-font-v1';
  const fontFile = { name: '', url: '' };
  async function useFontFile(name, url) {
    try {
      const face = new FontFace(GG.FILE_FONT, `url(${url})`);
      await face.load();
      document.fonts.add(face);
      fontFile.name = name;
      fontFile.url = url;
      GG.clearMeasure();
      dirty = true;
      return true;
    } catch (e) {
      alert('Could not load that font: ' + e.message);
      return false;
    }
  }
  $('file-font').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      if (await useFontFile(f.name, rd.result)) {
        state.text.font = 'Loaded font file';
        try { localStorage.setItem(FONT_KEY, JSON.stringify(fontFile)); } catch (err) { /* too big to remember */ }
        changed(true);
      }
    };
    rd.readAsDataURL(f);
    e.target.value = '';
  });
  try {
    const saved = JSON.parse(localStorage.getItem(FONT_KEY));
    if (saved && saved.url) useFontFile(saved.name, saved.url).then(() => buildPanel());
  } catch (e) { /* ignore */ }
  // installed fonts may finish loading after the first frame
  if (document.fonts && document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', () => { GG.clearMeasure(); dirty = true; });
  }

  function colorChip(label, key) {
    const c = el('input', { type: 'color' });
    c.value = state[key];
    c.addEventListener('input', () => { state[key] = c.value; changed(); });
    return el('label', { class: 'chip' }, label, c);
  }

  /* ---------- palette editor ---------- */
  function paletteEditor() {
    const wrap = el('div', { class: 'swatches' });
    let dragFrom = -1;
    state.palette.forEach((hex, i) => {
      const input = el('input', { type: 'color' });
      input.value = hex;
      input.addEventListener('input', () => { state.palette[i] = input.value; ramp.style.background = rampCss(); changed(); });
      const x = el('span', { class: 'x', title: 'remove' }, '×');
      x.addEventListener('click', (e) => {
        e.preventDefault();
        if (state.palette.length > 1) { state.palette.splice(i, 1); changed(true); }
      });
      const sw = el('div', { class: 'sw', draggable: 'true', title: 'drag to reorder' }, input, x);
      sw.addEventListener('dragstart', () => { dragFrom = i; sw.classList.add('drag'); });
      sw.addEventListener('dragend', () => sw.classList.remove('drag'));
      sw.addEventListener('dragover', (e) => e.preventDefault());
      sw.addEventListener('drop', (e) => {
        e.preventDefault();
        if (dragFrom < 0 || dragFrom === i) return;
        const [c] = state.palette.splice(dragFrom, 1);
        state.palette.splice(i, 0, c);
        changed(true);
      });
      wrap.append(sw);
    });
    const add = el('div', { class: 'sw add', title: 'add colour' }, '+');
    add.addEventListener('click', () => {
      const pal = GG.makePalette(state.palette, 'oklab');
      state.palette.push(pal.col(state.palette.length - 0.5));
      changed(true);
    });
    wrap.append(add);
    const ramp = el('div', { class: 'ramp' });
    ramp.style.background = rampCss();
    return el('div', { style: 'display:grid;gap:8px' }, wrap, ramp);
  }
  function rampCss() {
    const pal = GG.makePalette(state.palette, state.interp);
    const n = 48;
    const stops = [];
    for (let i = 0; i <= n; i++) stops.push(`${pal.col((i / n) * pal.P)} ${((i / n) * 100).toFixed(1)}%`);
    return `linear-gradient(90deg, ${stops.join(',')})`;
  }
  function shufflePalette() {
    const r = GG.rng(Date.now());
    for (let i = state.palette.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [state.palette[i], state.palette[j]] = [state.palette[j], state.palette[i]];
    }
    changed(true);
  }
  function pastePalette() {
    const s = prompt('Paste hex colours (any separator):', state.palette.join(', '));
    if (!s) return;
    const list = (s.match(/#?[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g) || []).map((h) => GG.rgbToHex(...GG.hexToRgb(h)));
    if (list.length) { state.palette = list; changed(true); }
  }
  function copyPalette() {
    const s = JSON.stringify(state.palette);
    navigator.clipboard && navigator.clipboard.writeText(s).catch(() => prompt('Copy:', s));
  }

  /* ---------- looks / json ---------- */
  function applyLook(look) {
    const keep = { pngWidth: state.pngWidth, videoWidth: state.videoWidth, fps: state.fps, seqWidth: state.seqWidth, format: state.format };
    const modes = structuredClone(look.modes || {});
    const text = Object.assign(GG.textDefaults(), state.text, look.text ? structuredClone(look.text) : {});
    state = Object.assign(structuredClone(DEFAULTS), keep, structuredClone(look), { modes: Object.assign({}, state.modes, modes), text });
    // a look's mode params start from defaults
    for (const id in modes) state.modes[id] = Object.assign(GG.modeDefaults(id), modes[id]);
    state.playing = true;
    changed(true);
  }
  function reseed() {
    state.seed = 1 + Math.floor(Math.random() * 9999);
    changed(true);
  }
  function randomLook() {
    const keys = Object.keys(GG.looks);
    applyLook(GG.looks[keys[Math.floor(Math.random() * keys.length)]]);
    const pk = Object.keys(GG.palettes);
    if (Math.random() < 0.5) state.palette = GG.palettes[pk[Math.floor(Math.random() * pk.length)]].slice();
    reseed();
  }
  function resetAll() {
    if (!confirm('Reset all settings?')) return;
    state = structuredClone(DEFAULTS);
    state.text = GG.textDefaults();
    changed(true);
  }
  function saveJson() {
    GG.download(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }), `gradient-${state.mode}-${state.seed}.json`);
  }
  $('file-json').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const s = JSON.parse(await f.text());
      state = withTextDefaults(Object.assign(structuredClone(DEFAULTS), s));
      changed(true);
    } catch (err) { alert('Could not read JSON: ' + err.message); }
    e.target.value = '';
  });

  /* ================= export ================= */
  let exporting = false;
  let cancelFlag = false;
  const baseName = () => `gradient-${state.mode}-s${state.seed}`;

  function overlay(show, title) {
    $('overlay').hidden = !show;
    if (title) $('overlay-title').textContent = title;
    progress(0, '');
  }
  function progress(f, sub) {
    $('overlay-bar').style.width = (f * 100).toFixed(1) + '%';
    if (sub != null) $('overlay-sub').textContent = sub;
  }
  $('overlay-cancel').addEventListener('click', () => (cancelFlag = true));
  const toBlob = (c, type) => new Promise((res) => c.toBlob(res, type || 'image/png'));
  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

  async function exportPNG() {
    const w = GG.clamp(Math.round(state.pngWidth), 16, 16000);
    const { h } = pixelSize(w);
    if (w * h > 268e6) return alert('That size is too large for the browser canvas — try a smaller width.');
    overlay(true, 'Rendering PNG');
    await sleep(30);
    try {
      const c = document.createElement('canvas');
      renderTo(c, w, phase);
      const blob = await toBlob(c);
      if (!blob) throw new Error('canvas too large for this browser');
      GG.download(blob, `${baseName()}-${w}x${h}-f${frameIndex(phase)}.png`);
    } catch (e) { alert('PNG export failed: ' + e.message); }
    overlay(false);
  }

  function exportSVG() {
    const L = logical();
    const scene = GG.buildScene(state, phase, L.W, L.H);
    const grain = state.grainInSvg && state.grain > 0
      ? { amount: state.grain, size: state.grainSize, blend: state.grainBlend === 'source-over' ? 'normal' : state.grainBlend, seed: state.seed }
      : null;
    const out = pixelSize(state.pngWidth);
    const fontFace = state.text.enabled && state.text.font === 'Loaded font file' && fontFile.url
      ? { family: GG.FILE_FONT, url: fontFile.url } : null;
    const svg = GG.sceneToSVG(scene, { grain, width: out.w, height: out.h, fontFace });
    GG.download(new Blob([svg], { type: 'image/svg+xml' }), `${baseName()}-f${frameIndex(phase)}.svg`);
  }

  function pickMime() {
    if (!window.MediaRecorder) return null;
    const mp4 = ['video/mp4;codecs=avc1.640033', 'video/mp4;codecs=avc1', 'video/mp4'];
    const webm = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const list = state.videoFormat === 'webm' ? webm : state.videoFormat === 'mp4' ? mp4.concat(webm) : mp4.concat(webm);
    return list.find((m) => MediaRecorder.isTypeSupported(m)) || null;
  }

  async function exportVideo() {
    const mime = pickMime();
    if (!mime) return alert('This browser cannot record video. Use the PNG sequence export instead.');
    const L = logical();
    const w = Math.round(state.videoWidth) & ~1;
    const h = Math.round((w * L.H) / L.W) & ~1;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const fps = state.fps;
    const perLoop = Math.round(state.loopSec * fps);
    const total = perLoop * state.loops;

    exporting = true;
    cancelFlag = false;
    overlay(true, 'Recording video');
    renderTo(c, w, 0);

    let stream = c.captureStream(0);
    let track = stream.getVideoTracks()[0];
    const manual = typeof track.requestFrame === 'function';
    if (!manual) { stream = c.captureStream(fps); track = stream.getVideoTracks()[0]; }

    const chunks = [];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: state.bitrate * 1e6 });
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise((r) => (rec.onstop = r));
    rec.start(250);

    const t0 = performance.now();
    let late = 0;
    for (let f = 0; f < total && !cancelFlag; f++) {
      renderTo(c, w, (f % perLoop) / perLoop);
      if (manual) track.requestFrame();
      const target = t0 + ((f + 1) * 1000) / fps;
      const now = performance.now();
      if (now > target + 1000 / fps) late++;
      progress((f + 1) / total, `frame ${f + 1}/${total} · ${mime.split(';')[0]}${late ? ` · ${late} slow frames` : ''}`);
      await sleep(target - now);
    }
    rec.stop();
    await done;
    exporting = false;
    overlay(false);
    dirty = true;
    if (cancelFlag) return;
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    GG.download(new Blob(chunks, { type: mime.split(';')[0] }), `${baseName()}-${w}x${h}-${fps}fps.${ext}`);
    if (late > total * 0.1) alert(`${late} frames rendered slower than real time, so timing may stutter. Try a smaller video width or use the PNG sequence export.`);
  }

  async function exportSequence() {
    const w = Math.round(state.seqWidth);
    const { h } = pixelSize(w);
    const n = Math.round(state.loopSec * state.fps);
    if (!confirm(`Render ${n} PNG frames at ${w}×${h}? This can take a while and use a lot of memory.`)) return;
    exporting = true;
    cancelFlag = false;
    overlay(true, 'Rendering PNG sequence');
    const c = document.createElement('canvas');
    const files = [];
    try {
      for (let f = 0; f < n && !cancelFlag; f++) {
        renderTo(c, w, f / n);
        const blob = await toBlob(c);
        files.push({ name: `${baseName()}/frame_${String(f).padStart(4, '0')}.png`, data: new Uint8Array(await blob.arrayBuffer()) });
        progress((f + 1) / n, `frame ${f + 1}/${n}`);
      }
      if (!cancelFlag) {
        progress(1, 'zipping…');
        await sleep(20);
        files.push({ name: `${baseName()}/settings.json`, data: new TextEncoder().encode(JSON.stringify(state, null, 2)) });
        GG.download(GG.zip(files), `${baseName()}-${w}x${h}-${state.fps}fps-seq.zip`);
      }
    } catch (e) { alert('Sequence export failed: ' + e.message); }
    exporting = false;
    overlay(false);
    dirty = true;
  }

  /* ================= keys ================= */
  $('btn-play').addEventListener('click', () => { state.playing = !state.playing; dirty = true; });
  window.addEventListener('keydown', (e) => {
    if ((e.target.matches && e.target.matches('input[type=text],input[type=number],textarea,select')) || exporting) return;
    const step = 1 / Math.max(1, Math.round(state.loopSec * state.fps));
    if (e.code === 'Space') { e.preventDefault(); state.playing = !state.playing; dirty = true; }
    else if (e.key === 'ArrowRight') { state.playing = false; phase = GG.mod(phase + step, 1); dirty = true; }
    else if (e.key === 'ArrowLeft') { state.playing = false; phase = GG.mod(phase - step, 1); dirty = true; }
    else if (e.key === 'r' || e.key === 'R') reseed();
    else if (e.key === 'p' || e.key === 'P') exportPNG();
    else if (e.key === 's' || e.key === 'S') exportSVG();
  });

  /* ================= go ================= */
  buildPanel();
  requestAnimationFrame(tick);

  // handy for tinkering in the dev console
  GG.app = { get state() { return state; }, set: (patch) => { Object.assign(state, patch); changed(true); }, render: renderTo };
})(window.GG);
