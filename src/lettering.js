// Pulse Parade — "Parade Letters", the game's own typeface.
//
// No font files are allowed, so the lettering is built from stroke paths: every glyph is a
// monoline centre-line in a 10-unit cap-height box (y: 0 = cap top, 10 = baseline),
// written as SVG path data. The same data renders two ways:
//   • on the canvas through cached Path2D objects (no per-frame allocation), and
//   • in the DOM as inline SVG, so menus and in-game text share one typeface.
// Style: round caps and joins, a fat coloured stroke over a fatter ink stroke (the
// outline), and a hard ink drop shadow — the same "sticker" treatment as the characters.

export const INK = '#2a1636';

const G = {
  A: [6, 'M0 10 L3 0 L6 10 M1.15 6.4 H4.85'],
  B: [5.8, 'M0 10 V0 H2.9 A2.45 2.5 0 0 1 2.9 5 H0 M2.9 5 H3.3 A2.5 2.5 0 0 1 3.3 10 H0'],
  C: [5.6, 'M5.6 1.9 A3.3 5 0 1 0 5.6 8.1'],
  D: [5.9, 'M0 0 V10 H2.2 A3.7 5 0 0 0 2.2 0 Z'],
  E: [5.2, 'M5.2 0 H0 V10 H5.2 M0 5 H4.2'],
  F: [5, 'M5 0 H0 V10 M0 5 H4'],
  G: [6, 'M5.7 1.8 A3.3 5 0 1 0 6 6.4 V5.6 H3.4'],
  H: [5.8, 'M0 0 V10 M5.8 0 V10 M0 5 H5.8'],
  I: [0, 'M0 0 V10'],
  J: [4.8, 'M4.8 0 V6.8 A2.4 3.2 0 0 1 0 6.8'],
  K: [5.6, 'M0 0 V10 M5.6 0 L0.3 6 M2.2 3.9 L5.8 10'],
  L: [5, 'M0 0 V10 H5'],
  M: [7, 'M0 10 V0 L3.5 6.2 L7 0 V10'],
  N: [5.8, 'M0 10 V0 L5.8 10 V0'],
  O: [6.6, 'M3.3 0 A3.3 5 0 1 0 3.3 10 A3.3 5 0 1 0 3.3 0 Z'],
  P: [5.4, 'M0 10 V0 H2.8 A2.6 2.65 0 0 1 2.8 5.3 H0'],
  Q: [6.6, 'M3.3 0 A3.3 5 0 1 0 3.3 10 A3.3 5 0 1 0 3.3 0 Z M4 7 L6.6 10.4'],
  R: [5.6, 'M0 10 V0 H2.8 A2.6 2.65 0 0 1 2.8 5.3 H0 M2.6 5.3 L5.6 10'],
  S: [5.6, 'M5.3 1.5 Q4.4 0 2.8 0 Q0.3 0 0.3 2.6 Q0.3 4.4 2.8 4.9 Q5.8 5.5 5.8 7.6 Q5.8 10 2.9 10 Q1 10 0 8.5'],
  T: [6, 'M0 0 H6 M3 0 V10'],
  U: [5.8, 'M0 0 V6.7 A2.9 3.3 0 0 0 5.8 6.7 V0'],
  V: [6, 'M0 0 L3 10 L6 0'],
  W: [8, 'M0 0 L2 10 L4 3 L6 10 L8 0'],
  X: [5.8, 'M0 0 L5.8 10 M5.8 0 L0 10'],
  Y: [6, 'M0 0 L3 5.2 L6 0 M3 5.2 V10'],
  Z: [5.6, 'M0 0 H5.6 L0 10 H5.6'],
  0: [5.6, 'M2.8 0 A2.8 5 0 1 0 2.8 10 A2.8 5 0 1 0 2.8 0 Z'],
  1: [2.6, 'M0 2.1 L2.6 0 V10'],
  2: [5.6, 'M0.2 2.6 Q0.5 0 2.9 0 Q5.5 0 5.5 2.7 Q5.5 4.3 3.7 5.9 L0 10 H5.8'],
  3: [5.6, 'M0.3 0 H5.3 L2.5 4 Q5.8 4 5.8 7 Q5.8 10 2.9 10 Q1 10 0 8.5'],
  4: [6, 'M4.4 10 V0 L0 7 H6'],
  5: [5.6, 'M5.2 0 H0.8 L0.4 4.5 Q1.5 3.8 2.9 3.8 Q5.8 3.8 5.8 6.9 Q5.8 10 2.9 10 Q1 10 0 8.5'],
  6: [5.8, 'M5.2 0.9 Q4.3 0 3.1 0 Q0 0 0 5.4 Q0 10 3 10 Q5.8 10 5.8 7 Q5.8 4.1 3 4.1 Q0.9 4.1 0 6'],
  7: [5.6, 'M0 0 H5.6 L1.8 10'],
  8: [6, 'M3 4.8 A2.5 2.4 0 1 1 3 0 A2.5 2.4 0 1 1 3 4.8 Z M3 4.8 A3 2.6 0 1 0 3 10 A3 2.6 0 1 0 3 4.8 Z'],
  9: [5.8, 'M0.6 9.1 Q1.5 10 2.7 10 Q5.8 10 5.8 4.6 Q5.8 0 2.8 0 Q0 0 0 3 Q0 5.9 2.8 5.9 Q4.9 5.9 5.8 4'],
  '!': [0, 'M0 0 V6.2 M0 9.9 V10'],
  '?': [5.4, 'M0 2.6 Q0.3 0 2.7 0 Q5.4 0 5.4 2.7 Q5.4 4.3 3.5 5.2 Q2.6 5.7 2.6 6.9 M2.6 9.9 V10'],
  '.': [0, 'M0 9.9 V10'],
  ',': [0.6, 'M0.6 9.6 L0 11.4'],
  "'": [0, 'M0 0 V2.8'],
  ':': [0, 'M0 3.3 V3.4 M0 9.9 V10'],
  ';': [0.6, 'M0.6 3.3 V3.4 M0.6 9.6 L0 11.4'],
  '-': [3.4, 'M0 5.3 H3.4'],
  '+': [5, 'M0 5.3 H5 M2.5 2.8 V7.8'],
  '/': [4, 'M4 0 L0 10'],
  '%': [6.4, 'M0 2 A1.3 1.9 0 1 0 2.6 2 A1.3 1.9 0 1 0 0 2 Z M3.8 8 A1.3 1.9 0 1 0 6.4 8 A1.3 1.9 0 1 0 3.8 8 Z M5.8 0 L0.6 10'],
  '×': [4.6, 'M0 2.8 L4.6 7.6 M4.6 2.8 L0 7.6'],
  '=': [5, 'M0 3.6 H5 M0 7 H5'],
  '>': [4.4, 'M0 1.6 L4.4 5.3 L0 9'],
  '<': [4.4, 'M4.4 1.6 L0 5.3 L4.4 9'],
  '(': [2.4, 'M2.4 -0.4 Q0 2.4 0 5.2 Q0 8 2.4 10.8'],
  ')': [2.4, 'M0 -0.4 Q2.4 2.4 2.4 5.2 Q2.4 8 0 10.8'],
  '"': [2, 'M0 0 V2.8 M2 0 V2.8'],
  '#': [6, 'M2 0 L1 10 M5 0 L4 10 M0 3.4 H6 M-0.2 6.8 H5.8'],
};
// typographic stand-ins
const ALIAS = { '’': "'", '‘': "'", '“': '"', '”': '"', '–': '-', '—': '-', '…': '.', '·': '-', '&': '+' };
const SPACE = 3.6;

export const DEFAULT = { weight: 2.3, outline: 1.25, gap: 1.15, shadow: 0.95, track: 0 };

// ─── Canvas ───────────────────────────────────────────────────────────────────────
const paths = new Map();
function glyph(ch) {
  ch = ALIAS[ch] || ch;
  let g = G[ch];
  if (!g) g = G[ch.toUpperCase()];
  return g || null;
}
function path2d(ch) {
  let p = paths.get(ch);
  if (p === undefined) {
    const g = glyph(ch);
    p = g && typeof Path2D === 'function' ? new Path2D(g[1]) : null;
    paths.set(ch, p);
  }
  return p;
}

/** Width in px of `text` at cap height `size` (no allocation). */
export function measure(text, size, o = DEFAULT) {
  const weight = o.weight ?? DEFAULT.weight, gap = o.gap ?? DEFAULT.gap, track = o.track || 0;
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === ' ') { w += SPACE + track; continue; }
    const g = glyph(c);
    if (!g) continue;
    w += g[0] + weight + gap + track;
  }
  if (w > 0) w -= gap + track;
  return (w * size) / 10;
}

/**
 * Draw lettering on a canvas.
 *   x, y   anchor; `align` 'left' | 'center' | 'right'; y is the BASELINE unless
 *          o.middle is true (then y is the vertical centre of the caps)
 *   size   cap height in px (or logical units)
 *   o      { fill, ink, weight, outline, shadow, gap, track, align, middle,
 *            wave (px), phase, tilt (radians per glyph alternation) }
 */
export function drawLetters(ctx, text, x, y, size, o) {
  const s = size / 10;
  const weight = o.weight ?? DEFAULT.weight, outline = o.outline ?? DEFAULT.outline;
  const gap = o.gap ?? DEFAULT.gap, track = o.track || 0;
  const shadow = o.shadow ?? DEFAULT.shadow;
  const ink = o.ink || INK;
  const w = measure(text, size, o);
  let x0 = o.align === 'left' ? x : o.align === 'right' ? x - w : x - w / 2;
  const by = o.middle ? y + size / 2 : y;
  const wave = o.wave || 0, phase = o.phase || 0, tilt = o.tilt || 0;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // three passes: hard shadow, ink outline, colour
  for (let pass = 0; pass < 3; pass++) {
    if (pass === 0 && !shadow) continue;
    if (pass < 2 && !outline && pass !== 0) continue;
    let cx = x0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === ' ') { cx += (SPACE + track) * s; continue; }
      const g = glyph(c);
      if (!g) continue;
      const p = path2d(c);
      const gw = g[0] * s;
      const dy = wave ? Math.sin(phase + i * 0.9) * wave : 0;
      ctx.save();
      ctx.translate(cx + (weight * s) / 2 + gw / 2, by + dy - 5 * s);
      if (tilt) ctx.rotate(i & 1 ? tilt : -tilt);
      ctx.scale(s, s);
      ctx.translate(-g[0] / 2, -5);
      if (pass === 0) {
        ctx.translate(shadow * 0.8, shadow);
        ctx.strokeStyle = ink; ctx.lineWidth = weight + outline * 2;
      } else if (pass === 1) {
        ctx.strokeStyle = ink; ctx.lineWidth = weight + outline * 2;
      } else {
        ctx.strokeStyle = o.fill || '#fff4e0'; ctx.lineWidth = weight;
      }
      if (p) ctx.stroke(p);
      ctx.restore();
      cx += (g[0] + weight + gap + track) * s;
    }
  }
  ctx.restore();
  return w;
}

// ─── DOM (inline SVG) ─────────────────────────────────────────────────────────────
/**
 * SVG markup for `text`. Sizes are in px of cap height. Returns a string.
 * o: { fill, ink, weight, outline, shadow, gap, track, wave, tilt, cls }
 */
export function lettersSVG(text, size, o = {}) {
  const weight = o.weight ?? DEFAULT.weight, outline = o.outline ?? DEFAULT.outline;
  const gap = o.gap ?? DEFAULT.gap, track = o.track || 0;
  const shadow = o.shadow ?? DEFAULT.shadow;
  const ink = o.ink || INK, fill = o.fill || '#fff4e0';
  const pad = weight / 2 + outline + shadow + 0.6;
  const wave = o.wave || 0, tilt = o.tilt || 0;
  let x = pad, parts = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === ' ') { x += SPACE + track; continue; }
    const g = glyph(c);
    if (!g) continue;
    const cx = x + weight / 2 + g[0] / 2;
    const dy = wave ? Math.sin(i * 0.9) * wave : 0;
    const rot = tilt ? (i & 1 ? tilt : -tilt) * 57.2958 : 0;
    parts += `<path transform="translate(${r(cx)} ${r(pad + 5 + dy)})${rot ? ` rotate(${r(rot)})` : ''} translate(${r(-g[0] / 2)} -5)" d="${g[1]}"/>`;
    x += g[0] + weight + gap + track;
  }
  const W = x - gap - track + pad, H = 10 + pad * 2 + (wave ? wave * 2 : 0);
  const k = size / 10;
  const sh = shadow ? `<g transform="translate(${r(shadow * 0.8)} ${r(shadow)})" stroke="${ink}" stroke-width="${r(weight + outline * 2)}">${parts}</g>` : '';
  return `<svg class="lt${o.cls ? ' ' + o.cls : ''}" xmlns="http://www.w3.org/2000/svg" viewBox="0 ${r(wave ? -wave : 0)} ${r(W)} ${r(H)}" width="${r(W * k)}" height="${r(H * k)}" aria-hidden="true" focusable="false">` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round">${sh}` +
    `<g stroke="${ink}" stroke-width="${r(weight + outline * 2)}">${parts}</g>` +
    `<g stroke="${fill}" stroke-width="${weight}">${parts}</g></g></svg>`;
}

function r(v) { return Math.round(v * 100) / 100; }

/** Replace an element's content with lettering, keeping the text for screen readers. */
export function setLetters(el, text, size, o) {
  el.innerHTML = lettersSVG(String(text).toUpperCase(), size, o) + `<span class="sr">${escapeHtml(String(text))}</span>`;
}

function escapeHtml(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
