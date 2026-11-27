// Stage 1 — Blob Band (100 BPM).
// The purple leader blob sings a phrase; you (the yellow blob with the bow) sing it back
// one bar later while the two chorus blobs harmonise. The spotlight shows whose turn it is.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { noteToMidi } from '../audio.js';
import { SHAPE_NOTE } from '../fx.js';
import { action, pulse, blobPath, eyes, blinkAt, oval, circle, vgrad, clamp, lerp, shadow, hash, TAU } from '../gfx.js';

// ─── Chart: [beat within bar, pitch] — the leader sings it, then you echo it ──────────
export const CHART = [
  [[0, 'G4'], [1, 'E4'], [2, 'G4'], [3, 'C5']],
  [[0, 'A4'], [1, 'G4'], [2, 'E4'], [3, 'D4']],
  [[0, 'C5'], [2, 'A4'], [3, 'G4']],
  [[0, 'E4'], [1, 'G4'], [1.5, 'A4'], [2, 'G4']],
  REST,
  [[0, 'C5'], [0.5, 'C5'], [1, 'A4'], [2, 'G4']],
  [[0, 'E4'], [1, 'D4'], [2, 'E4'], [2.5, 'G4'], [3, 'A4']],
  [[0.5, 'G4'], [1, 'A4'], [2, 'C5'], [3, 'A4']],
  [[0, 'G4'], [1.5, 'E4'], [2, 'G4'], [3, 'C5']],
  REST,
  [[0, 'C5'], [0.5, 'A4'], [1, 'G4'], [1.5, 'E4'], [2, 'G4'], [3, 'C5']],
  [[0, 'E4'], [1, 'G4'], [1.5, 'A4'], [2.5, 'G4'], [3, 'C5']],
];

const PAL = {
  bgTop: '#ffcf9e', bgBot: '#ff8fae', curtain: '#b3245e', curtainDark: '#7d1440', gold: '#ffd23f',
  floor: '#8a4b2a', floorEdge: '#5e2d17', plank: '#7a3f22',
  leader: '#8c5cff', leaderDark: '#5a34c2', c1: '#2fc4b2', c1Dark: '#1a8c7f', c2: '#8ad86a', c2Dark: '#55a33b',
  me: '#ffd23f', meDark: '#e0a21a', bow: '#ff3d6e', ink: '#2a1638', cheek: '#ff7aa8',
};

const X_LEAD = -228, X_C1 = -78, X_C2 = 72, X_ME = 226, FLOOR = 118;

export class BlobBand extends Minigame {
  static meta = {
    id: 'blobband', title: 'Blob Band', bpm: 100, hint: 'Sing it back!', blurb: 'Call & response',
    color: '#ff8fae', mechanic: 'tap',
  };

  static comments = {
    superb: ['The blobs want you in the band. Permanently.', 'Pitch-perfect wobbling. Encore!'],
    flawless: 'Not one wobble out of place. The leader is weeping happy goo.',
    ok: ['The harmony wobbled, but it held together.', 'Decent! The leader gave a tiny approving jiggle.'],
    tryagain: ['The blobs looked at each other awkwardly.', 'That was more of a solo. Let the leader sing first, then echo.'],
    tags: {
      eighth: 'The quick "la-la" pairs tripped you up. They are twice as fast as the beat.',
      quarter: 'Even the steady notes slipped. Bob your head on every beat and sing on it.',
    },
    rush: 'You kept jumping in early. Let the beat come to you.',
    drag: 'You were singing a hair behind. Breathe in before each note.',
  };

  constructor(env, opts) {
    super(env, opts);
    this.lead = []; this.chorus = []; this.hLead = 0; this.hChorus = 0; this.hNote = 0;
    this.meLast = -99; this.meGrade = ''; this.meMood = 0; this.meMoodAt = -99; this.strayAt = -99;
    this.grad = null; this.gradH = 0; this.spot = null;
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat) {
    for (let i = 0; i < p.length; i++) {
      const b = p[i][0];
      const midi = noteToMidi(p[i][1]);
      const next = i + 1 < p.length ? p[i + 1][0] : 4;
      const len = Math.min(1, next - b) * 0.8;
      const c = this.cue(cueBeat + b, 'lead', { midi, len });
      this.lead.push(c);
      this.chorus.push(this.cue(playBeat + b, 'chorus', { midi, len }));
      this.note(playBeat + b, 'press', b % 1 ? 'eighth' : 'quarter', { midi, len });
    }
  }

  sortEvents() {
    super.sortEvents();
    this.lead.sort((a, b) => a.beat - b.beat);
    this.chorus.sort((a, b) => a.beat - b.beat);
  }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1,
      chords: CHORDS,
      inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        return this.info(bar).role === 'rest' ? P_FILL : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    const a = this.audio;
    const dur = this.cond.beatToTime(c.beat + c.len) - t;
    if (c.type === 'lead') a.sing(t, c.midi, dur, 0.32, 'a', 'sfx', -0.35, LEAD_VOICE);
    else if (c.type === 'chorus') {
      a.sing(t, c.midi - 12, dur, 0.1, 'o', 'sfx', -0.1, CHORUS_VOICE);
      a.sing(t, c.midi - 5, dur, 0.08, 'o', 'sfx', 0.1, CHORUS_VOICE);
    }
  }

  onHit(n, grade, err, t) {
    const a = this.audio;
    const now = a.time;
    a.sing(now, n.midi, this.cond.spbAt(n.beat) * n.len, 0.4, 'a', 'sfx', 0.35, ME_VOICE);
    if (grade === 'perfect') this.perfectTing(now);
    this.meLast = t; this.meGrade = grade;
    this.meMood = grade === 'perfect' ? 1 : 0.4; this.meMoodAt = t;
    this.hitFx(grade, err, X_ME, -60, PAL.me);
    this.fx.burst(X_ME, FLOOR - 95, grade === 'perfect' ? 4 : 2, PAL.ink, 160, SHAPE_NOTE, 7, 0.9, -120);
  }

  onMiss(n) {
    this.audio.thud(this.audio.time, 0.8);
    this.meMood = -1; this.meMoodAt = n.time;
    this.fx.pop('Miss', '', X_ME, -60, '#ff5d5d', 30);
  }

  onStray(kind, t) {
    // a sour, off-key bleat
    this.audio.sing(this.audio.time, 58, 0.18, 0.3, 'u', 'sfx', 0.35, ME_VOICE);
    this.meLast = t; this.meGrade = 'stray'; this.strayAt = t;
    this.meMood = -0.5; this.meMoodAt = t;
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.gradH !== hh) {
      this.grad = vgrad(ctx, -hh, FLOOR, [0, PAL.bgTop, 1, PAL.bgBot]);
      this.gradH = hh;
    }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    const bar = Math.floor(beat / 4);
    const role = beat < 0 ? 'count' : this.info(bar).role;
    const myTurn = role === 'play';
    drawBackdrop(ctx, hw, hh, this.fx.reducedFlash ? 0 : beat);
    drawSpot(ctx, X_LEAD, FLOOR, role === 'cue' ? 1 : 0.25, hh);
    drawSpot(ctx, (X_C1 + X_ME) / 2 + 40, FLOOR, myTurn ? 1 : 0.2, hh, 300);
    drawFloor(ctx, hw, hh);
    drawCurtains(ctx, hw, hh, beat);
    drawAudience(ctx, hw, hh, beat);

    const bob = pulse(beat, 6) * (beat > -8 ? 1 : 0);
    // leader
    this.hLead = this.seek(this.lead, beat + 0.22, this.hLead);
    const lc = this.lead[this.hLead];
    let d = lc ? beat - lc.beat : 9;
    let open = lc && d >= 0 && d < lc.len ? Math.sin(Math.min(1, d / lc.len) * Math.PI) : 0;
    const lookLead = myTurn ? 1 : 0.2;
    drawBlob(ctx, X_LEAD, FLOOR, 128, 150, PAL.leader, PAL.leaderDark, action(d, 0.22, 0.5), bob, open, lookLead,
      blinkAt(t, 1), 0, 'crown');
    // chorus
    this.hChorus = this.seek(this.chorus, beat + 0.22, this.hChorus);
    const cc = this.chorus[this.hChorus];
    d = cc ? beat - cc.beat : 9;
    open = cc && d >= 0 && d < cc.len ? Math.sin(Math.min(1, d / cc.len) * Math.PI) : 0;
    const strayLook = t - this.strayAt < 0.6 ? 1 : 0;
    drawBlob(ctx, X_C1, FLOOR, 108, 122, PAL.c1, PAL.c1Dark, action(d, 0.22, 0.5) * 0.7, bob, open * 0.8,
      strayLook ? 1 : -0.6, blinkAt(t, 2), 0, 'curl');
    drawBlob(ctx, X_C2, FLOOR, 104, 118, PAL.c2, PAL.c2Dark, action(d - 0.02, 0.22, 0.5) * 0.7, bob, open * 0.8,
      strayLook ? 1 : -0.4, blinkAt(t, 3), 0, 'freckle');
    // me — acts on real input; anticipates the next expected note
    const spb = this.cond.spbAt(beat);
    const sinceMe = (t - this.meLast) / spb;
    let act = action(sinceMe, 0.22, 0.5);
    const nx = this.judge.next();
    if (nx && nx.game === this && sinceMe > 0.3) {
      const dn = beat - nx.beat;
      if (dn > -0.22 && dn < 0) act = action(dn, 0.22, 0.5) * 0.6;
    }
    const myOpen = sinceMe >= 0 && sinceMe < 0.45 ? Math.sin((sinceMe / 0.45) * Math.PI) : 0;
    const moodAge = (t - this.meMoodAt) / spb;
    const mood = moodAge < 1.2 ? this.meMood : 0;
    drawBlob(ctx, X_ME, FLOOR, 112, 128, PAL.me, PAL.meDark, act, bob, myOpen, myTurn ? -0.8 : -1,
      blinkAt(t, 4), mood, 'bow');
    if (mood < -0.6) drawSweat(ctx, X_ME + 40, FLOOR - 120, moodAge);
    // music notes drifting from the leader while he sings
    if (lc && beat - lc.beat >= 0 && beat - lc.beat < 0.06 && !lc.puffed) {
      lc.puffed = true;
      this.fx.emit(X_LEAD + 30, FLOOR - 110, 40 + hash(lc.beat) * 40, -110, PAL.ink, SHAPE_NOTE, 7, 1.1, -30);
    }
  }

  // ─── Static art for menus ────────────────────────────────────────────────────
  static drawMascot(ctx, x, y, s, beat, t, bob) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    shadow(ctx, 0, 0, 56, 10, 0.25);
    const open = Math.max(0, Math.sin(beat * Math.PI)) * 0.6;
    drawBlob(ctx, 0, 0, 104, 118, PAL.me, PAL.meDark, 0, bob, open, 0.3, blinkAt(t, 4), 0, 'bow');
    ctx.restore();
  }

  static drawThumb(ctx, w, h) {
    ctx.save();
    const g = vgrad(ctx, 0, h, [0, PAL.bgTop, 1, PAL.bgBot]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = PAL.floor; ctx.fillRect(0, h * 0.78, w, h * 0.22);
    ctx.fillStyle = PAL.curtain; ctx.fillRect(0, 0, w * 0.08, h); ctx.fillRect(w * 0.92, 0, w * 0.08, h);
    ctx.translate(w / 2, h * 0.8); ctx.scale(h / 330, h / 330);
    drawBlob(ctx, -250, 0, 128, 150, PAL.leader, PAL.leaderDark, 0.3, 0, 0.9, 1, 0, 0, 'crown');
    drawBlob(ctx, -80, 0, 108, 122, PAL.c1, PAL.c1Dark, 0, 0, 0, 0.5, 0, 0, 'curl');
    drawBlob(ctx, 70, 0, 104, 118, PAL.c2, PAL.c2Dark, 0, 0, 0, 0.5, 0, 0, 'freckle');
    drawBlob(ctx, 235, 0, 112, 128, PAL.me, PAL.meDark, 0, 0, 0, -1, 0, 1, 'bow');
    ctx.restore();
  }
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
/**
 * One blob. act: squash/stretch from action() (−0.55 … 1); bob: beat pulse 0..1;
 * open: mouth 0..1; look: −1..1; mood: −1 (sad) … 1 (delighted).
 */
function drawBlob(ctx, x, y, w, h, color, dark, act, bob, open, look, blink, mood, deco) {
  const sy = 1 + act * 0.16 - bob * 0.05;
  const sx = 1 - act * 0.1 + bob * 0.05;
  const W = w * sx, H = h * sy;
  shadow(ctx, x, y + 2, W * 0.55, 9, 0.2);
  // body
  ctx.fillStyle = dark;
  blobPath(ctx, x, y, W, H); ctx.fill();
  ctx.fillStyle = color;
  blobPath(ctx, x - W * 0.03, y - H * 0.04, W * 0.92, H * 0.95); ctx.fill();
  // shine
  ctx.globalAlpha = 0.45; ctx.fillStyle = '#ffffff';
  oval(ctx, x - W * 0.2, y - H * 0.72, W * 0.1, H * 0.12, -0.5); ctx.fill();
  ctx.globalAlpha = 1;
  // decorations
  if (deco === 'crown') {
    const cy = y - H - 2;
    ctx.fillStyle = PAL.gold;
    ctx.beginPath();
    ctx.moveTo(x - 24, cy + 6); ctx.lineTo(x - 26, cy - 18); ctx.lineTo(x - 12, cy - 6); ctx.lineTo(x, cy - 24);
    ctx.lineTo(x + 12, cy - 6); ctx.lineTo(x + 26, cy - 18); ctx.lineTo(x + 24, cy + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff3d6e'; circle(ctx, x, cy - 6, 4); ctx.fill();
  } else if (deco === 'bow') {
    const by = y - H + 4;
    ctx.fillStyle = PAL.bow;
    ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x - 26, by - 16); ctx.lineTo(x - 24, by + 12); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x + 26, by - 16); ctx.lineTo(x + 24, by + 12); ctx.closePath(); ctx.fill();
    circle(ctx, x, by, 7); ctx.fill();
  } else if (deco === 'curl') {
    ctx.strokeStyle = dark; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x + 6, y - H - 8, 10, Math.PI * 0.6, Math.PI * 2.1); ctx.stroke();
  }
  // face
  const ey = y - H * 0.6;
  const happy = mood > 0.7 || (open > 0.4 && mood >= 0);
  eyes(ctx, x + look * 4, ey, W * 0.15, W * 0.075, look, mood < -0.6 ? 0.45 : blink, happy && open < 0.95 && mood > 0.7, PAL.ink);
  if (deco === 'freckle') {
    ctx.fillStyle = PAL.c2Dark;
    for (let i = 0; i < 3; i++) { circle(ctx, x - W * 0.25 + i * 5, ey + 16 + (i & 1) * 3, 1.8); ctx.fill(); circle(ctx, x + W * 0.17 + i * 5, ey + 16 + (i & 1) * 3, 1.8); ctx.fill(); }
  }
  ctx.globalAlpha = 0.55; ctx.fillStyle = PAL.cheek;
  oval(ctx, x - W * 0.27, ey + 18, W * 0.07, W * 0.04); ctx.fill();
  oval(ctx, x + W * 0.27, ey + 18, W * 0.07, W * 0.04); ctx.fill();
  ctx.globalAlpha = 1;
  const my = ey + 24 + open * 6;
  if (open > 0.05) {
    ctx.fillStyle = PAL.ink;
    oval(ctx, x + look * 3, my, W * (0.08 + open * 0.05), 4 + open * 17); ctx.fill();
    ctx.fillStyle = '#ff6f91';
    oval(ctx, x + look * 3, my + open * 10, W * 0.06, 3 + open * 5); ctx.fill();
  } else {
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath();
    if (mood < -0.3) ctx.arc(x, my + 10, 9, Math.PI * 1.15, Math.PI * 1.85);
    else ctx.arc(x, my - 4, 9, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
}

function drawSweat(ctx, x, y, age) {
  ctx.globalAlpha = clamp(1.2 - age, 0, 1);
  ctx.fillStyle = '#7fd6ff';
  const yy = y + age * 12;
  ctx.beginPath(); ctx.moveTo(x, yy - 12); ctx.quadraticCurveTo(x + 8, yy, x, yy + 4); ctx.quadraticCurveTo(x - 8, yy, x, yy - 12); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawBackdrop(ctx, hw, hh, beat) {
  // bulb marquee along the top of the stage
  const y = -hh + 70;
  for (let i = -12; i <= 12; i++) {
    const x = i * 46;
    if (x < -hw || x > hw) continue;
    const on = ((i + Math.floor(beat * 2)) & 1) === 0;
    ctx.fillStyle = on ? '#fff3b0' : '#c97a5a';
    circle(ctx, x, y, on ? 7 : 5); ctx.fill();
  }
  // back wall stripes
  ctx.globalAlpha = 0.12; ctx.fillStyle = '#ffffff';
  for (let x = -hw - (hw % 60); x < hw; x += 60) ctx.fillRect(x, y + 20, 26, FLOOR - y - 20);
  ctx.globalAlpha = 1;
}

function drawSpot(ctx, x, floor, k, hh, w = 160) {
  if (k <= 0.01) return;
  ctx.globalAlpha = 0.2 * k;
  ctx.fillStyle = '#fffbe0';
  ctx.beginPath();
  ctx.moveTo(x - 30, -hh); ctx.lineTo(x + 30, -hh); ctx.lineTo(x + w * 0.62, floor); ctx.lineTo(x - w * 0.62, floor);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 0.35 * k;
  oval(ctx, x, floor + 6, w * 0.62, 18); ctx.fill();
  ctx.globalAlpha = 1;
}

function drawFloor(ctx, hw, hh) {
  ctx.fillStyle = PAL.floor;
  ctx.fillRect(-hw, FLOOR - 10, hw * 2, hh - FLOOR + 10);
  ctx.fillStyle = PAL.plank;
  for (let y = FLOOR + 20; y < hh; y += 34) ctx.fillRect(-hw, y, hw * 2, 3);
  ctx.fillStyle = PAL.floorEdge;
  ctx.fillRect(-hw, FLOOR + 92, hw * 2, 14);
  ctx.fillStyle = '#2a1638';
  ctx.fillRect(-hw, FLOOR + 106, hw * 2, hh);
  // footlights
  for (let x = -300; x <= 300; x += 100) {
    ctx.fillStyle = '#ffe37a';
    oval(ctx, x, FLOOR + 92, 16, 7); ctx.fill();
  }
}

/** Rows of silhouetted fans in front of the stage, bobbing on the beat. */
function drawAudience(ctx, hw, hh, beat) {
  const top = FLOOR + 150;
  if (top > hh + 40) return;
  for (let row = 0; row < 8; row++) {
    const y = top + row * 62;
    if (y - 40 > hh) break;
    ctx.fillStyle = AUD[row % AUD.length];
    const off = row & 1 ? 37 : 0;
    for (let x = -hw - 40 + off; x < hw + 60; x += 74) {
      const id = Math.round(x * 0.37) + row * 13;
      const ph = hash(id) * 0.5;
      const b = pulse(beat + ph * 0.25, 7) * 9;
      const r = 26 + hash(id + 3) * 8;
      const yy = y - b;
      circle(ctx, x, yy, r); ctx.fill();
      ctx.fillRect(x - r * 1.25, yy + r * 0.6, r * 2.5, 70);
      if (row < 3) { // stage light catching the tops of the front rows' heads
        ctx.strokeStyle = '#6b3a7d'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(x, yy, r - 2, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      }
      if (hash(id + 7) > 0.84) { // a raised arm waving a glow stick
        ctx.save(); ctx.translate(x + r * 0.7, yy - r * 0.2); ctx.rotate(Math.sin(beat * Math.PI) * 0.35);
        ctx.fillRect(-5, -r * 1.7, 10, r * 1.8);
        ctx.fillStyle = '#ffe66b'; ctx.globalAlpha = 0.35; circle(ctx, 0, -r * 2.1, 14); ctx.fill();
        ctx.globalAlpha = 1; ctx.fillRect(-4, -r * 2.5, 8, 22);
        ctx.restore();
        ctx.fillStyle = AUD[row % AUD.length];
      }
    }
  }
}
const AUD = ['#3a1d4f', '#311842', '#281336'];

function drawCurtains(ctx, hw, hh, beat) {
  const sway = Math.sin(beat * Math.PI * 0.5) * 4;
  for (let s = -1; s <= 1; s += 2) {
    const edge = s * 338;
    const outer = s * (hw + 10);
    ctx.fillStyle = PAL.curtain;
    ctx.beginPath();
    ctx.moveTo(outer, -hh);
    ctx.lineTo(edge - s * 10, -hh);
    ctx.quadraticCurveTo(edge + s * 30 + sway, FLOOR * 0.2, edge + s * 8, hh);
    ctx.lineTo(outer, hh);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PAL.curtainDark; ctx.lineWidth = 6;
    for (let k = 1; k < 4; k++) {
      const fx = edge + s * k * 28;
      ctx.beginPath(); ctx.moveTo(fx, -hh); ctx.quadraticCurveTo(fx + s * 14 + sway, 0, fx + s * 6, hh); ctx.stroke();
    }
  }
  // valance with scallops
  ctx.fillStyle = PAL.curtain;
  ctx.fillRect(-hw, -hh, hw * 2, 40);
  for (let x = -hw; x < hw + 40; x += 60) { circle(ctx, x + 30, -hh + 40, 30); ctx.fill(); }
  ctx.fillStyle = PAL.gold;
  ctx.fillRect(-hw, -hh + 36, hw * 2, 5);
  void lerp; void TAU;
}

// ─── Music: C major doo-wop bounce ───────────────────────────────────────────────
const CHORDS = [
  { root: 48, tones: [60, 64, 67] },
  { root: 45, tones: [57, 60, 64] },
  { root: 41, tones: [57, 60, 65] },
  { root: 43, tones: [55, 59, 62] },
];
const INST = {
  bass: { type: 'square', a: 0.005, r: 0.1, sus: 0.6, cutoff: 650, fenv: 2.6, fdecay: 0.12 },
  bassVol: 0.3,
  pad: { type: 'triangle', a: 0.05, r: 0.3, sus: 0.85, detune: 6 },
  padVol: 0.045,
  arp: { type: 'triangle', a: 0.003, r: 0.22, sus: 0.2, cutoff: 2600 },
  arpVol: 0.06,
  kit: { kick: 0.85, snare: 0.5, clap: 0.55, hat: 0.6 },
};
const P_MAIN = pattern({
  kick: 'x.......x.x.....',
  snare: '....x.......x...',
  clap: '....x.......x...',
  hat: 'x.x.x.x.x.x.x.x.',
  bass: [[0, 0, 3], [4, 7, 3], [8, 9, 3], [12, 7, 3]],
  pad: [[0, 16]],
  arp: [[2, 0, 1], [6, 1, 1], [10, 2, 1], [14, 1, 1]],
});
const P_FILL = pattern({
  kick: 'x.......x.......',
  snare: '....x...x.x.xxXX',
  hat: 'x.x.x.x.x.x.....',
  bass: [[0, 0, 3], [4, 7, 3], [8, 12, 2], [10, 10, 2], [12, 9, 2], [14, 7, 2]],
  pad: [[0, 8]],
});
const P_COUNT = pattern({ kick: 'x.......x.......', hat: '..x...x...x...x.', bass: [[0, 0, 2], [8, 7, 2]] });
const P_OUTRO = pattern({ kick: 'x...............', crash: 'x...............', bass: [[0, 0, 12]], pad: [[0, 14]] });

const LEAD_VOICE = { formant: 0.92, scoop: 0.93, vib: 5.2 };
const CHORUS_VOICE = { formant: 0.85, scoop: 0.97, vib: 4.8 };
const ME_VOICE = { formant: 1.12, scoop: 0.95, vib: 6 };
