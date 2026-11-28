// Pulse Parade — latency calibration.
//
// A 100 BPM metronome plays; the player taps along. For every tap we measure
//     rawErr = heardTime(tap) − time(nearest click)
// i.e. how late the tap lands *before* any offset is applied. That number bundles
// everything the browser could not report: Bluetooth/DAC delay, touchscreen scan delay,
// and the player's own habit. The first bar is ignored (people need a moment to lock
// in), outliers are dropped with a median-absolute-deviation filter, and the mean of
// the survivors becomes the offset that the judge subtracts from every input.

import { clamp, numStr, circle, oval, roundRect, line, INK } from './gfx.js';
import { drawLetters } from './lettering.js';

const BPM = 100;
const WARMUP_BEATS = 4;
const TARGET_TAPS = 16;
const MAX_BEATS = 48;

export class CalibrateScene {
  constructor(app) {
    this.app = app;
    this.taps = [];
    this.state = 'idle';
    this.result = null;
    this.flash = 0;
    this.lastTapErr = 0;
  }

  start() {
    const { audio, conductor, scheduler, input } = this.app;
    audio.cut();
    conductor.setBpm(BPM);
    conductor.start(audio.time + 0.8);
    this.taps = [];
    this.result = null;
    this.nextClick = 0;
    this.state = 'run';
    this.app.ui.calibMessage(['Listen, then tap on every click'], false);
    scheduler.start((until) => this.schedule(until));
    input.reset();
    input.handler = (kind, t, raw) => { if (kind === 'press') this.tap(raw); };
    input.enabled = true;
  }

  schedule(until) {
    const { audio, conductor } = this.app;
    while (this.state === 'run' && this.nextClick < MAX_BEATS) {
      const t = conductor.beatToTime(this.nextClick);
      if (t >= until) break;
      const down = this.nextClick % 4 === 0;
      audio.block(t, down ? 1 : 0.75, 'sfx', down ? 1.5 : 1.1);
      audio.tone(t, down ? 1760 : 1320, 0.02, 0.18, CLICK, 'sfx');
      this.nextClick++;
    }
  }

  tap(raw) {
    if (this.state !== 'run') return;
    const c = this.app.conductor;
    const b = Math.round(c.timeToBeat(raw));
    this.flash = 1;
    if (b < WARMUP_BEATS || b >= MAX_BEATS) return;
    const err = raw - c.beatToTime(b);
    this.lastTapErr = err;
    this.taps.push(err);
    const n = this.taps.length;
    this.app.ui.calibMessage([`Keep going ${n} / ${TARGET_TAPS}`], false);
    if (n >= TARGET_TAPS) this.finish();
  }

  finish() {
    this.state = 'done';
    this.app.input.enabled = false;
    this.app.scheduler.stop();
    const errs = this.taps.slice().sort((a, b) => a - b);
    if (errs.length < 8) {
      this.result = null;
      this.app.ui.calibMessage(['Not enough taps near the clicks', 'Give it another go'], true, false);
      return;
    }
    const med = median(errs);
    const mad = median(errs.map((e) => Math.abs(e - med))) || 0.004;
    const keep = errs.filter((e) => Math.abs(e - med) <= Math.max(0.02, 3 * mad));
    const mean = keep.reduce((a, b) => a + b, 0) / keep.length;
    const sd = Math.sqrt(keep.reduce((a, b) => a + (b - mean) * (b - mean), 0) / keep.length);
    this.result = { offsetMs: Math.round(mean * 1000), spreadMs: Math.round(sd * 1000), used: keep.length };
    const o = this.result.offsetMs;
    this.app.ui.calibMessage(
      [`Your offset: ${o >= 0 ? '+' : ''}${o} ms`,
        this.result.spreadMs > 40 ? 'Your taps were uneven, a retry may help' : `Steady hands: within ${this.result.spreadMs} ms`],
      true, true);
  }

  stop() {
    this.state = 'idle';
    this.app.input.enabled = false;
    this.app.input.handler = null;
    this.app.scheduler.stop();
  }

  update() {}

  render(ctx, view, t) {
    const { conductor } = this.app;
    const hw = view.halfW, hh = view.halfH;
    ctx.fillStyle = '#3a1d5c';
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    // floor stripes, like the parade road
    ctx.fillStyle = '#2f1650';
    for (let x = -hw - ((hw + 1000) % 80); x < hw; x += 80) ctx.fillRect(x, -hh, 40, hh * 2);
    const beat = conductor.timeToBeat(t);
    const running = this.state === 'run' && beat >= -0.5 && beat < MAX_BEATS;
    const f = beat - Math.floor(beat);
    const p = running && beat >= 0 ? Math.exp(-f * 6) : 0;
    const down = (((Math.floor(beat) % 4) + 4) % 4) === 0;
    // the metronome is a big parade drum, struck on every click
    const cy = -40, r = 92 + p * 10;
    ctx.fillStyle = INK; roundRect(ctx, -r + 6, cy + 8, r * 2, 70, 16); ctx.fill(); // hard sticker shadow
    roundRect(ctx, -r, cy, r * 2, 70, 16); ctx.fillStyle = '#ff5d5d'; ctx.fill(); line(ctx, 5);
    ctx.strokeStyle = '#fff4e0'; ctx.lineWidth = 5;
    for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.28, cy + 6); ctx.lineTo(i * r * 0.28 + r * 0.14, cy + 64); ctx.stroke(); }
    oval(ctx, 0, cy, r, r * 0.38); ctx.fillStyle = down && p > 0.3 ? '#ffd23f' : '#fff4e0'; ctx.fill(); line(ctx, 5);
    if (p > 0.05) { ctx.globalAlpha = p; ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 6; oval(ctx, 0, cy, r + 18 * (1 - p) + 8, (r + 18) * 0.38); ctx.stroke(); ctx.globalAlpha = 1; }
    // the count of good taps sits on the drum head
    drawLetters(ctx, numStr(Math.min(this.taps.length, TARGET_TAPS)), 0, cy, 30, { fill: '#ffd23f', middle: true, align: 'center' });
    // beat-in-bar beads
    const bi = running && beat >= 0 ? ((Math.floor(beat) % 4) + 4) % 4 : -1;
    for (let i = 0; i < 4; i++) {
      circle(ctx, -54 + i * 36, 70, 9); ctx.fillStyle = i === bi ? '#ffd23f' : 'rgba(255,244,224,0.3)'; ctx.fill(); line(ctx, 3);
    }
    // tap flash
    if (this.flash > 0) {
      ctx.strokeStyle = '#3ee0b5'; ctx.lineWidth = 6; ctx.globalAlpha = this.flash;
      oval(ctx, 0, cy, r + 40 - this.flash * 30, (r + 40 - this.flash * 30) * 0.45); ctx.stroke();
      ctx.globalAlpha = 1;
      this.flash = Math.max(0, this.flash - 0.06);
    }
    // the ruler: −150 … +150 ms, a paper strip
    const W = Math.min(280, hw - 30), y = 130;
    roundRect(ctx, -W - 8, y - 22, W * 2 + 16, 44, 12); ctx.fillStyle = '#fff4e0'; ctx.fill(); line(ctx, 4);
    ctx.fillStyle = 'rgba(62,224,181,0.45)';
    ctx.fillRect((-45 / 150) * W, y - 18, (90 / 150) * W, 36);
    ctx.fillStyle = INK;
    for (let ms = -150; ms <= 150; ms += 25) ctx.fillRect((ms / 150) * W - 1, y + (ms % 75 ? 10 : 4), 2, ms % 75 ? 8 : 14);
    for (let i = 0; i < this.taps.length; i++) {
      const x = clamp((this.taps[i] * 1000) / 150, -1, 1) * W;
      ctx.globalAlpha = 0.4 + 0.6 * ((i + 1) / this.taps.length);
      circle(ctx, x, y - 4, 7); ctx.fillStyle = '#ffd23f'; ctx.fill(); line(ctx, 2.5);
    }
    ctx.globalAlpha = 1;
    if (this.result) {
      const x = clamp(this.result.offsetMs / 150, -1, 1) * W;
      roundRect(ctx, x - 3, y - 28, 6, 56, 3); ctx.fillStyle = '#ff5fa2'; ctx.fill(); line(ctx, 2.5);
    }
    drawLetters(ctx, 'EARLY', -W, y + 42, 12, LABEL);
    drawLetters(ctx, 'ON TIME', 0, y + 42, 12, LABEL);
    drawLetters(ctx, 'LATE', W, y + 42, 12, LABEL);
  }
}

const LABEL = { fill: '#fff4e0', middle: true, align: 'center', outline: 0, shadow: 0 };

function median(a) {
  const s = a.slice().sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const CLICK = { type: 'sine', a: 0.001, r: 0.05, sus: 0.2 };
