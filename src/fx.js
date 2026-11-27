// Pulse Parade — pooled visual effects: particles, judgment pop-ups, rings, shake, flash.
// Everything is preallocated; spawning reuses dead slots, so the render loop never
// allocates. All coordinates are in the scene's logical space.

import { font } from './gfx.js';

const MAX_PARTS = 320;
const MAX_POPS = 12;
const MAX_RINGS = 16;

export const SHAPE_DOT = 0, SHAPE_CONFETTI = 1, SHAPE_SPARK = 2, SHAPE_NOTE = 3, SHAPE_STAR = 4;

export class FX {
  constructor() {
    this.parts = [];
    for (let i = 0; i < MAX_PARTS; i++) {
      this.parts.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 4, color: '#fff',
        grav: 0, drag: 0, shape: 0, rot: 0, vr: 0, glow: false });
    }
    this.pops = [];
    for (let i = 0; i < MAX_POPS; i++) {
      this.pops.push({ on: false, text: '', sub: '', x: 0, y: 0, life: 0, max: 0.7, color: '#fff', size: 34 });
    }
    this.rings = [];
    for (let i = 0; i < MAX_RINGS; i++) {
      this.rings.push({ on: false, x: 0, y: 0, r: 0, vr: 0, life: 0, max: 0.4, color: '#fff', w: 6 });
    }
    this.shake = 0;
    this.shakeX = 0; this.shakeY = 0;
    this.flash = 0;
    this.flashColor = '#ffffff';
    this.reducedMotion = false;
    this.reducedFlash = false;
    this.partCursor = 0;
  }

  clear() {
    for (const p of this.parts) p.on = false;
    for (const p of this.pops) p.on = false;
    for (const r of this.rings) r.on = false;
    this.shake = 0; this.flash = 0;
  }

  spawn() {
    const ps = this.parts;
    for (let k = 0; k < MAX_PARTS; k++) {
      const i = (this.partCursor + k) % MAX_PARTS;
      if (!ps[i].on) { this.partCursor = i + 1; return ps[i]; }
    }
    // pool exhausted: recycle the next slot
    const p = ps[this.partCursor % MAX_PARTS];
    this.partCursor++;
    return p;
  }

  /** Radial burst of n particles. */
  burst(x, y, n, color, speed = 300, shape = SHAPE_DOT, size = 6, life = 0.6, grav = 600, glow = false) {
    if (this.reducedMotion) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) {
      const p = this.spawn();
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.6);
      p.on = true; p.x = x; p.y = y;
      p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s - speed * 0.3;
      p.life = 0; p.max = life * (0.7 + Math.random() * 0.5);
      p.size = size * (0.6 + Math.random() * 0.7);
      p.color = color; p.grav = grav; p.drag = 1.5; p.shape = shape;
      p.rot = Math.random() * 6.28; p.vr = (Math.random() - 0.5) * 12; p.glow = glow;
    }
  }

  /** Single particle with explicit velocity. */
  emit(x, y, vx, vy, color, shape = SHAPE_DOT, size = 6, life = 0.8, grav = 0, glow = false) {
    const p = this.spawn();
    p.on = true; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = 0; p.max = life;
    p.size = size; p.color = color; p.grav = grav; p.drag = 0.6; p.shape = shape;
    p.rot = 0; p.vr = (Math.random() - 0.5) * 4; p.glow = glow;
    return p;
  }

  pop(text, sub, x, y, color, size = 34) {
    // a new judgment replaces the previous one at the same spot (no stacked text)
    for (const p of this.pops) if (p.on && Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < 90) p.on = false;
    let slot = this.pops[0];
    for (const p of this.pops) { if (!p.on) { slot = p; break; } if (p.life > slot.life) slot = p; }
    slot.on = true; slot.text = text; slot.sub = sub; slot.x = x; slot.y = y;
    slot.life = 0; slot.max = 0.75; slot.color = color; slot.size = size;
  }

  ring(x, y, color, r0 = 20, speed = 260, w = 6, life = 0.35) {
    let slot = this.rings[0];
    for (const p of this.rings) { if (!p.on) { slot = p; break; } }
    slot.on = true; slot.x = x; slot.y = y; slot.r = r0; slot.vr = speed; slot.life = 0;
    slot.max = life; slot.color = color; slot.w = w;
  }

  kick(amount) { if (!this.reducedMotion) this.shake = Math.max(this.shake, amount); }
  flashScreen(alpha, color = '#ffffff') {
    if (this.reducedFlash) return;
    this.flash = Math.max(this.flash, alpha); this.flashColor = color;
  }

  /** Advance by dt seconds (dt derived from the audio clock by the caller). */
  update(dt) {
    if (dt <= 0) return;
    if (dt > 0.1) dt = 0.1;
    for (let i = 0; i < MAX_PARTS; i++) {
      const p = this.parts[i];
      if (!p.on) continue;
      p.life += dt;
      if (p.life >= p.max) { p.on = false; continue; }
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (let i = 0; i < MAX_POPS; i++) {
      const p = this.pops[i];
      if (p.on && (p.life += dt) >= p.max) p.on = false;
    }
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = this.rings[i];
      if (!r.on) continue;
      r.life += dt; r.r += r.vr * dt;
      if (r.life >= r.max) r.on = false;
    }
    this.shake *= Math.pow(0.002, dt);
    if (this.shake < 0.3) this.shake = 0;
    this.shakeX = (Math.random() * 2 - 1) * this.shake;
    this.shakeY = (Math.random() * 2 - 1) * this.shake;
    this.flash *= Math.pow(0.0005, dt);
    if (this.flash < 0.01) this.flash = 0;
  }

  render(ctx) {
    ctx.save();
    for (let i = 0; i < MAX_RINGS; i++) {
      const r = this.rings[i];
      if (!r.on) continue;
      const k = r.life / r.max;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.w * (1 - k * 0.6);
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.2832); ctx.stroke();
    }
    for (let i = 0; i < MAX_PARTS; i++) {
      const p = this.parts[i];
      if (!p.on) continue;
      const k = p.life / p.max;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.fillStyle = p.color;
      const s = p.size * (p.shape === SHAPE_SPARK ? 1 : 1 - k * 0.4);
      switch (p.shape) {
        case SHAPE_DOT:
          if (p.glow) { ctx.globalAlpha *= 0.3; ctx.beginPath(); ctx.arc(p.x, p.y, s * 2.4, 0, 6.2832); ctx.fill(); ctx.globalAlpha /= 0.3; }
          ctx.beginPath(); ctx.arc(p.x, p.y, s, 0, 6.2832); ctx.fill();
          break;
        case SHAPE_CONFETTI:
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillRect(-s, -s * 0.5, s * 2, s); ctx.restore();
          break;
        case SHAPE_SPARK: {
          ctx.strokeStyle = p.color; ctx.lineWidth = s * 0.5; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
          break;
        }
        case SHAPE_NOTE:
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot * 0.15);
          ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.75, -0.4, 0, 6.2832); ctx.fill();
          ctx.fillRect(s * 0.65, -s * 3, s * 0.35, s * 3);
          ctx.fillRect(s * 0.65, -s * 3, s * 1.3, s * 0.45);
          ctx.restore();
          break;
        case SHAPE_STAR:
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.beginPath();
          for (let j = 0; j < 10; j++) {
            const rr = j & 1 ? s * 0.45 : s;
            const a = (j * Math.PI) / 5;
            if (j === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.closePath(); ctx.fill(); ctx.restore();
          break;
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < MAX_POPS; i++) {
      const p = this.pops[i];
      if (!p.on) continue;
      const k = p.life / p.max;
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.55 : k < 0.25 ? 1.15 - ((k - 0.15) / 0.1) * 0.15 : 1;
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const y = p.y - k * 40;
      ctx.font = font(900, p.size * pop);
      ctx.lineWidth = 7; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(20,10,40,0.85)';
      ctx.strokeText(p.text, p.x, y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, y);
      if (p.sub) {
        ctx.font = font(800, p.size * 0.48);
        ctx.lineWidth = 5;
        ctx.strokeText(p.sub, p.x, y + p.size * 0.72);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(p.sub, p.x, y + p.size * 0.72);
      }
    }
    ctx.restore();
  }

  renderFlash(ctx, w, h) {
    if (this.flash <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(0.6, this.flash);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

export const FONT = '"Arial Rounded MT Bold", "Nunito", "Trebuchet MS", ui-rounded, system-ui, sans-serif';
