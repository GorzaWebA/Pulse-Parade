// Pulse Parade — small, allocation-free drawing and animation helpers shared by scenes.

import { INK } from './lettering.js';

export { INK };
export const TAU = Math.PI * 2;
/** Standard outline width (logical units) for characters and props. */
export const LINE = 4.5;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
export const frac = (x) => x - Math.floor(x);
export const smooth = (k) => k * k * (3 - 2 * k);
export const easeOut = (k) => 1 - (1 - k) * (1 - k);
export const easeIn = (k) => k * k;
export const easeOutBack = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

/** Deterministic hash → [0, 1). Used for stable "random" scenery. */
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Beat pulse: 1 on the beat, decaying to 0 before the next. */
export function pulse(beat, sharp = 5) {
  const f = beat - Math.floor(beat);
  return Math.exp(-f * sharp);
}

/**
 * Squash & stretch curve around an action happening at d = 0 (d in beats).
 *   d ∈ [−pre, 0)  anticipation: returns a growing negative value (squash / wind-up)
 *   d ∈ [0, post)  action: snaps to +1 (stretch) then settles with a little overshoot
 */
export function action(d, pre = 0.25, post = 0.45) {
  if (d < -pre || d >= post) return 0;
  if (d < 0) { const u = (d + pre) / pre; return -0.55 * u * u; }
  const u = d / post;
  return (1 - u) * (1 - u) * Math.cos(u * 5);
}

const fontCache = new Map();
/** Cached CSS font string (no per-frame string building). */
export function font(weight, px) {
  px = Math.round(px);
  const key = weight * 10000 + px;
  let f = fontCache.get(key);
  if (!f) { f = `${weight} ${px}px "Arial Rounded MT Bold", "Nunito", "Trebuchet MS", ui-rounded, system-ui, sans-serif`; fontCache.set(key, f); }
  return f;
}

const numCache = [];
/** Cached decimal string for small non-negative ints. */
export function numStr(n) {
  n = n | 0;
  if (n < 0 || n > 9999) return String(n);
  return numCache[n] || (numCache[n] = String(n));
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
export function oval(ctx, x, y, rx, ry, rot = 0) { ctx.beginPath(); ctx.ellipse(x, y, Math.abs(rx), Math.abs(ry), rot, 0, TAU); }

export function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = INK;
  oval(ctx, x, y, rx, ry);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Gumdrop / blob outline sitting on (x, y) with width w and height h. */
export function blobPath(ctx, x, y, w, h) {
  const hw = w / 2;
  ctx.beginPath();
  ctx.moveTo(x - hw, y);
  ctx.bezierCurveTo(x - hw * 1.08, y - h * 0.55, x - hw * 0.62, y - h, x, y - h);
  ctx.bezierCurveTo(x + hw * 0.62, y - h, x + hw * 1.08, y - h * 0.55, x + hw, y);
  ctx.quadraticCurveTo(x, y + h * 0.08, x - hw, y);
  ctx.closePath();
}

/**
 * A pair of cartoon eyes. blink 0..1 (1 = closed), happy draws ^ ^ arcs.
 * look: pupil offset −1..1 horizontally.
 */
export function eyes(ctx, x, y, gap, r, look, blink, happy, ink = INK) {
  // The whole cast shares these "bean" eyes: solid ink ovals with one white glint.
  if (happy) {
    ctx.strokeStyle = ink; ctx.lineWidth = r * 0.62; ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath(); ctx.arc(x + s * gap, y + r * 0.45, r * 0.8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    }
    return;
  }
  const ry = r * 1.18 * (1 - clamp(blink, 0, 1) * 0.86);
  const lx = look * r * 0.32;
  for (let s = -1; s <= 1; s += 2) {
    ctx.fillStyle = ink;
    oval(ctx, x + s * gap + lx, y, r * 0.74, ry); ctx.fill();
    if (ry > r * 0.5) {
      ctx.fillStyle = '#ffffff';
      circle(ctx, x + s * gap + lx - r * 0.24, y - ry * 0.4, r * 0.27); ctx.fill();
    }
  }
}

/** Ink outline for the current path — every character and key prop gets one. */
export function line(ctx, w = LINE) {
  ctx.strokeStyle = INK; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.stroke();
}

/** Fill the current path flat and outline it in ink. */
export function inked(ctx, color, w = LINE) {
  ctx.fillStyle = color; ctx.fill();
  line(ctx, w);
}

/**
 * Card poster background shared by every stage: a flat field, a bold diagonal band,
 * and a halftone dot pattern. Same template, each stage's own two colours.
 */
export function poster(ctx, w, h, base, band, dots) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = band;
  ctx.beginPath(); ctx.moveTo(w * 0.18, h); ctx.lineTo(w * 0.62, 0); ctx.lineTo(w * 1.02, 0); ctx.lineTo(w * 0.58, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dots; ctx.globalAlpha = 0.35;
  const step = h / 12;
  for (let y = step / 2; y < h; y += step) {
    for (let x = (y / step) % 2 ? step / 2 : 0; x < w; x += step) {
      const k = x / w;
      circle(ctx, x, y, step * 0.16 * (0.4 + k)); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** Blink signal: mostly 0, briefly 1, deterministic per character seed. */
export function blinkAt(t, seed) {
  const period = 3.1 + hash(seed) * 2.2;
  const p = (t + seed * 1.7) % period;
  return p < 0.12 ? Math.sin((p / 0.12) * Math.PI) : 0;
}

/** Create a cached linear gradient (call on resize, not per frame). */
export function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
  return g;
}

export function radial(ctx, x, y, r, inner, outer) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  return g;
}
