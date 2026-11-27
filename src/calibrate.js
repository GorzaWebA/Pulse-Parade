// Pulse Parade — latency calibration.
//
// A 100 BPM metronome plays; the player taps along. For every tap we measure
//     rawErr = heardTime(tap) − time(nearest click)
// i.e. how late the tap lands *before* any offset is applied. That number bundles
// everything the browser could not report: Bluetooth/DAC delay, touchscreen scan delay,
// and the player's own habit. The first bar is ignored (people need a moment to lock
// in), outliers are dropped with a median-absolute-deviation filter, and the mean of
// the survivors becomes the offset that the judge subtracts from every input.

import { font, clamp, numStr } from './gfx.js';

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
    this.app.ui.calibMessage('Listen… then tap on every click.', false);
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
    this.app.ui.calibMessage(`Keep going… ${n} / ${TARGET_TAPS}`, false);
    if (n >= TARGET_TAPS) this.finish();
  }

  finish() {
    this.state = 'done';
    this.app.input.enabled = false;
    this.app.scheduler.stop();
    const errs = this.taps.slice().sort((a, b) => a - b);
    if (errs.length < 8) {
      this.result = null;
      this.app.ui.calibMessage('Not enough taps landed near the clicks. Try again!', true, false);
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
      `Measured offset: <b>${o >= 0 ? '+' : ''}${o} ms</b> (spread ±${this.result.spreadMs} ms, ${keep.length} taps).` +
      (this.result.spreadMs > 40 ? '<br>Your taps were a bit uneven; a retry may be more accurate.' : ''),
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
    ctx.fillStyle = '#1d1238';
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    const beat = conductor.timeToBeat(t);
    const running = this.state === 'run' && beat >= -0.5 && beat < MAX_BEATS;
    const f = beat - Math.floor(beat);
    const p = running && beat >= 0 ? Math.exp(-f * 6) : 0;
    const down = (((Math.floor(beat) % 4) + 4) % 4) === 0;
    // pulsing metronome disc
    ctx.globalAlpha = 0.25 + p * 0.5;
    ctx.fillStyle = down ? '#ffd23f' : '#5cc8ff';
    ctx.beginPath(); ctx.arc(0, -60, 90 + p * 40, 0, 6.2832); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff8ec';
    ctx.beginPath(); ctx.arc(0, -60, 60 + p * 12, 0, 6.2832); ctx.fill();
    // beat-in-bar dots
    const bi = running && beat >= 0 ? ((Math.floor(beat) % 4) + 4) % 4 : -1;
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i === bi ? '#ffd23f' : 'rgba(255,255,255,0.2)';
      ctx.beginPath(); ctx.arc(-60 + i * 40, 70, 9, 0, 6.2832); ctx.fill();
    }
    // tap flash
    if (this.flash > 0) {
      ctx.strokeStyle = '#3ee0b5'; ctx.lineWidth = 6; ctx.globalAlpha = this.flash;
      ctx.beginPath(); ctx.arc(0, -60, 150 - this.flash * 40, 0, 6.2832); ctx.stroke();
      ctx.globalAlpha = 1;
      this.flash = Math.max(0, this.flash - 0.06);
    }
    // error strip: −150 … +150 ms
    const W = Math.min(300, hw - 30), y = 130;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(-W, y - 18, W * 2, 36);
    ctx.fillStyle = 'rgba(62,224,181,0.25)';
    ctx.fillRect((-45 / 150) * W, y - 18, (90 / 150) * W, 36);
    ctx.fillStyle = '#fff';
    ctx.fillRect(-1, y - 22, 2, 44);
    ctx.font = font(700, 13); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('early', -W + 24, y + 24); ctx.fillText('late', W - 20, y + 24); ctx.fillText('0', 0, y + 24);
    for (let i = 0; i < this.taps.length; i++) {
      const e = this.taps[i] * 1000;
      const x = clamp(e / 150, -1, 1) * W;
      ctx.globalAlpha = 0.35 + 0.65 * ((i + 1) / this.taps.length);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.2832); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (this.result) {
      const x = clamp(this.result.offsetMs / 150, -1, 1) * W;
      ctx.fillStyle = '#ff5fa2';
      ctx.fillRect(x - 2, y - 26, 4, 52);
    }
    ctx.textBaseline = 'middle';
    ctx.font = font(900, 22); ctx.fillStyle = '#1b1030';
    ctx.fillText(numStr(Math.min(this.taps.length, TARGET_TAPS)), 0, -60);
  }
}

function median(a) {
  const s = a.slice().sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const CLICK = { type: 'sine', a: 0.001, r: 0.05, sus: 0.2 };
