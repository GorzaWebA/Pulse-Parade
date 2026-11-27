// Pulse Parade — title / menu background: the whole cast parades to a little march.
// It runs on the same Conductor + Sequencer as the stages, so even the menu is on beat.

import { Sequencer, pattern } from './sequencer.js';
import { vgrad, hash, TAU, pulse } from './gfx.js';

const BPM = 100;

export class TitleScene {
  constructor(app, stages) {
    this.app = app;
    this.stages = stages;
    this.seq = null;
    this.playing = false;
    this.grad = null; this.gradH = 0;
  }

  /** Start the menu music (needs an unlocked AudioContext). */
  startMusic() {
    const { audio, conductor, scheduler } = this.app;
    if (this.playing || !audio.ready) return;
    audio.cut();
    conductor.setBpm(BPM);
    conductor.start(audio.time + 0.15);
    this.seq = new Sequencer(audio, conductor, TITLE_SONG);
    this.seq.start(0);
    scheduler.start((until) => this.seq.schedule(until));
    this.playing = true;
  }

  stopMusic() {
    if (!this.playing) return;
    this.playing = false;
    this.app.scheduler.stop();
    this.app.audio.cut();
  }

  update() {}

  beatAt(t) {
    return this.playing ? this.app.conductor.timeToBeat(t) : (performance.now() / 1000) * (BPM / 60);
  }

  render(ctx, view, t) {
    const hw = view.halfW, hh = view.halfH;
    const beat = this.beatAt(t);
    if (!this.grad || this.gradH !== hh) {
      this.grad = vgrad(ctx, -hh, hh, [0, '#22124a', 0.55, '#5b2a83', 0.78, '#c8508f', 1, '#ff9a6b']);
      this.gradH = hh;
    }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    // stars
    ctx.fillStyle = '#fff8ec';
    for (let i = 0; i < 60; i++) {
      const x = (hash(i) * 2 - 1) * hw, y = -hh + hash(i + 50) * hh * 1.1;
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.6 + hash(i + 9)) + i));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillRect(x, y, 2.5, 2.5);
    }
    ctx.globalAlpha = 1;
    // bunting
    const by = -hh + 40;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-hw, by); ctx.quadraticCurveTo(0, by + 40, hw, by); ctx.stroke();
    const flags = Math.ceil(hw / 40);
    for (let i = -flags; i <= flags; i++) {
      const x = i * 40, k = x / hw;
      const y = by + 40 * (1 - k * k) * 0.5 + 1;
      ctx.fillStyle = FLAG_COLORS[(i + 100) % FLAG_COLORS.length];
      const sway = Math.sin(beat * Math.PI + i) * 3;
      ctx.beginPath(); ctx.moveTo(x - 13, y); ctx.lineTo(x + 13, y); ctx.lineTo(x + sway, y + 26); ctx.closePath(); ctx.fill();
    }
    // road
    const roadY = hh * 0.64;
    ctx.fillStyle = '#2b1640';
    ctx.fillRect(-hw, roadY, hw * 2, hh - roadY);
    ctx.fillStyle = '#3d1f5a';
    ctx.fillRect(-hw, roadY, hw * 2, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    const dash = 80, off = ((beat * 30) % dash + dash) % dash;
    for (let x = -hw - dash + off; x < hw + dash; x += dash) ctx.fillRect(x, roadY + 46, 40, 6);
    // the parade: every mascot, marching on the beat
    const n = this.stages.length;
    const spacing = 170;
    const total = spacing * n;
    const span = Math.max(total, hw * 2 + 200);
    for (let i = 0; i < n; i++) {
      let x = ((i * spacing - beat * 22) % span + span) % span - span / 2;
      if (x < -hw - 120 || x > hw + 120) continue;
      const bob = pulse(beat, 6);
      const step = Math.abs(Math.sin(beat * Math.PI));
      this.stages[i].drawMascot(ctx, x, roadY + 4 - step * 10, 0.72, beat, t, bob);
    }
    // confetti
    for (let i = 0; i < 40; i++) {
      const sp = 40 + hash(i + 3) * 60;
      const x = (hash(i + 7) * 2 - 1) * hw + Math.sin(t + i) * 20;
      const y = ((hash(i + 11) * hh * 2 + t * sp) % (hh * 2)) - hh;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 2 + i);
      ctx.fillStyle = FLAG_COLORS[i % FLAG_COLORS.length];
      ctx.globalAlpha = 0.85;
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    void TAU;
  }
}

const FLAG_COLORS = ['#ffd23f', '#ff5fa2', '#3ee0b5', '#5cc8ff', '#8c5cff', '#ff8c42'];

// ─── Title march (C major, 100 BPM) ────────────────────────────────────────────
const C = (root, tones) => ({ root, tones });
const TITLE_SONG = {
  chords: [
    C(36, [60, 64, 67]), C(41, [60, 65, 69]), C(36, [60, 64, 67]), C(43, [59, 62, 67]),
    C(36, [60, 64, 67]), C(41, [60, 65, 69]), C(43, [59, 62, 67]), C(36, [60, 64, 67]),
  ],
  inst: {
    bass: { type: 'triangle', a: 0.004, r: 0.12, sus: 0.6, cutoff: 900 },
    bassVol: 0.42,
    pad: { type: 'sawtooth', a: 0.12, r: 0.4, sus: 0.8, cutoff: 1100, detune: 7 },
    padVol: 0.035,
    lead: { type: 'triangle', a: 0.002, r: 0.45, sus: 0.12 },
    leadVol: 0.16,
    kit: { kick: 0.7, snare: 0.45, hat: 0.5 },
  },
  patternAt(bar) { return bar % 8 === 7 ? TITLE_FILL : TITLE_MAIN; },
  melodyAt(bar) { return TITLE_MEL[((bar % 8) + 8) % 8]; },
};
const TITLE_MAIN = pattern({
  kick: 'x.......x.......',
  snare: '....x..o....x.o.',
  hat: 'x.x.x.x.x.x.x.x.',
  bass: [[0, 0, 3], [4, 7, 3], [8, 0, 3], [12, 7, 3]],
  pad: [[0, 16]],
});
const TITLE_FILL = pattern({
  kick: 'x.......x.......',
  snare: '....x...x.o.xoxo',
  hat: 'x.x.x.x.x.x.....',
  bass: [[0, 0, 3], [4, 7, 3], [8, 12, 3], [12, 7, 3]],
  pad: [[0, 16]],
});
const TITLE_MEL = [
  [[0, 76, 4], [4, 79, 2], [6, 76, 2], [8, 72, 4], [12, 67, 4]],
  [[0, 69, 4], [4, 72, 2], [6, 77, 2], [8, 81, 6], [14, 79, 2]],
  [[0, 79, 4], [4, 76, 4], [8, 72, 2], [10, 74, 2], [12, 76, 4]],
  [[0, 74, 6], [6, 71, 2], [8, 67, 8]],
  [[0, 76, 4], [4, 79, 2], [6, 76, 2], [8, 84, 4], [12, 83, 2], [14, 81, 2]],
  [[0, 81, 4], [4, 77, 4], [8, 81, 2], [10, 79, 2], [12, 77, 4]],
  [[0, 79, 4], [4, 74, 4], [8, 71, 4], [12, 74, 4]],
  [[0, 72, 8], [12, 67, 2], [14, 72, 2]],
];
