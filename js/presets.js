/* presets.js — palettes and full "looks". Add your own here. */
(function (GG) {
  'use strict';

  GG.palettes = {
    'Kombat neon': ['#ff3b5c', '#ff5fa2', '#c84cf0', '#7a3cf0', '#f4ee7a', '#b9cbe0'],
    'Flow festival': ['#2563eb', '#bfe0ff', '#fbfaf5', '#ff7ac8', '#fbfaf5', '#ff6a00', '#fbfaf5'],
    'Flow blue/orange': ['#1f5fe0', '#9cc8ff', '#ffffff', '#ff7a1a', '#ffffff', '#9cc8ff'],
    'Op jungle': ['#0b3b2c', '#1fa37a', '#86e6c0', '#f6c7a1', '#e8613f', '#1b1b1b'],
    'Op disc': ['#1d1a6b', '#3b6fd8', '#8fc6ff', '#ff2e3b', '#ffc7b8'],
    'Teal sand': ['#1fb0b0', '#93e6da', '#f7c38d', '#c2643a', '#3a1d16'],
    'Olive pop': ['#6b7a1a', '#c8c44a', '#ff6e5a', '#3fb2c8', '#f2e8d0'],
    'Mono + red': ['#111111', '#e9e9e9', '#ff4a2a', '#ffffff'],
    'Type grid': ['#b9b4b0', '#ff5a1f', '#6f6a12', '#f2a6f2', '#b9b4b0', '#111111'],
    'Sunset': ['#2a0f3d', '#a1236b', '#ff5a4e', '#ffb35c', '#ffe9b0'],
  };

  // Each look overrides the global state (anything not listed keeps its value)
  GG.looks = {
    'Kombat rings': {
      mode: 'rings', palette: GG.palettes['Kombat neon'], ink: '#120d22', paper: '#c9d8ea', bg: '#120d22',
      colorCycles: 1, motion: 0.6, motionCycles: 1, glitch: 0.25, glitchSteps: 8, steps: 0, grain: 0.28,
      modes: { rings: {} },
    },
    'Kombat bands': {
      mode: 'bands', palette: GG.palettes['Kombat neon'], ink: '#120d22', paper: '#c9d8ea', bg: '#120d22',
      colorCycles: 1, motion: 0.5, motionCycles: 1, glitch: 0.2, glitchSteps: 6, steps: 0, grain: 0.3,
      modes: { bands: {} },
    },
    'Flow bloom': {
      mode: 'bloom', palette: GG.palettes['Flow festival'], ink: '#111111', paper: '#f3f1ea', bg: '#f3f1ea',
      colorCycles: 1, motion: 0.6, motionCycles: 1, glitch: 0, steps: 0, grain: 0.12,
      modes: { bloom: { layout: 'single', shape: 'circle', repeats: 3.2, scale: 0.9 } },
    },
    'Flow collage': {
      mode: 'bloom', palette: GG.palettes['Flow blue/orange'], ink: '#111111', paper: '#f3f1ea', bg: '#f3f1ea',
      colorCycles: 1, motion: 0.6, motionCycles: 1, glitch: 0, steps: 0, grain: 0.1,
      modes: { bloom: { layout: 'collage', shape: 'mixed', tiles: 10, gap: 0.012, repeats: 1.8 } },
    },
    'Flow lens': {
      mode: 'bloom', palette: GG.palettes['Flow blue/orange'], ink: '#111111', paper: '#f3f1ea', bg: '#f3f1ea',
      colorCycles: -1, motion: 0.5, motionCycles: 1, glitch: 0, steps: 0, grain: 0.1,
      modes: { bloom: { layout: 'single', shape: 'lens', repeats: 2.4, scale: 1, aspect: 0.8 } },
    },
    'Op disc stack': {
      mode: 'op', palette: GG.palettes['Op disc'], ink: '#111111', paper: '#f4f4f4', bg: '#111111',
      colorCycles: 1, motion: 0.6, motionCycles: 1, glitch: 0, steps: 6, grain: 0.15,
      modes: { op: { layout: 'stack', fill: 'gradient', ground: 'vstripes', pixel: 10, levels: 10, aspect: 0.55 } },
    },
    'Op jungle bowtie': {
      mode: 'op', palette: GG.palettes['Op jungle'], ink: '#101010', paper: '#efefe6', bg: '#101010',
      colorCycles: 1, motion: 0.7, motionCycles: 1, glitch: 0.1, steps: 4, grain: 0.15,
      modes: { op: { layout: 'bowtie', fill: 'mixed', ground: 'hstripes', pixel: 12, levels: 8, aspect: 1.3, size: 0.5 } },
    },
    'Teal sand bands': {
      mode: 'bands', palette: GG.palettes['Teal sand'], ink: '#2a1410', paper: '#f2e3cf', bg: '#2a1410',
      colorCycles: 1, motion: 0.5, motionCycles: 1, glitch: 0.35, glitchSteps: 12, steps: 0, grain: 0.22,
      modes: { bands: { rows: 34, comb: 0.45, checker: 0.08, scroll: 2 } },
    },
    'Type grid': {
      mode: 'bands', palette: GG.palettes['Type grid'], ink: '#050505', paper: '#c4bfbb', bg: '#c4bfbb',
      colorCycles: 1, motion: 0.4, motionCycles: 1, glitch: 0.3, glitchSteps: 6, steps: 0, grain: 0.12, format: 'Square 1:1',
      modes: { bands: { orientation: 'vertical', rows: 12, checker: 0, comb: 0.15, segments: 3, variance: 0.6, scroll: 0 } },
      text: { enabled: true, layout: 'grid', content: '0003.344', font: 'Sans', weight: '400', fill: 'gradient', rows: 5,
        size: 1.2, cells: 'rows', cellAmount: 0.6, cellStyle: 'ink fade', glitch: 0.5, colStep: 0.35, rowStep: 0.5, spread: 1.2 },
    },
    'Flow type rows': {
      mode: 'bloom', palette: GG.palettes['Flow festival'], ink: '#111111', paper: '#f3f1ea', bg: '#f3f1ea',
      colorCycles: 1, motion: 0.5, motionCycles: 1, glitch: 0, steps: 0, grain: 0.08,
      modes: { bloom: { layout: 'collage', shape: 'mixed', tiles: 8, gap: 0.01 } },
      text: { enabled: true, layout: 'rows', content: 'FLOW', font: 'Condensed', weight: '400', fill: 'ink', rows: 16,
        size: 0.8, cells: 'none', speed: 1, separator: '   ', stretchX: 0.8 },
    },
    'Kombat credits': {
      mode: 'bands', palette: GG.palettes['Kombat neon'], ink: '#120d22', paper: '#c9d8ea', bg: '#120d22',
      colorCycles: 1, motion: 0.5, motionCycles: 1, glitch: 0.15, glitchSteps: 6, steps: 0, grain: 0.3,
      modes: { bands: { rows: 14, variance: 0.9 } },
      text: { enabled: true, layout: 'block', content: 'CVD Poster Kombat\n(02)\n\nNeo Suprematism', font: 'Serif', weight: '400',
        fill: 'paper', blockSize: 0.03, x: 0.06, y: 0.3, leading: 1.6, opacity: 0.95 },
    },
  };
})(window.GG);
