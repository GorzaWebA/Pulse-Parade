// Stage 2 — Pogo Pals (110 BPM).
// Two pals bounce along on pogo sticks, landing on every beat. The orange pal on the
// back track meets each hurdle pattern one bar before you do — watch and listen to its
// big "boing!" jumps, then tap to launch your blue pal over the same hurdles.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_DOT, SHAPE_STAR } from '../fx.js';
import { pulse, eyes, blinkAt, oval, circle, vgrad, clamp, hash, roundRect, shadow, inked, INK, poster } from '../gfx.js';

// ─── Chart: hurdle beats within the bar ────────────────────────────────────────────
export const CHART = [
  [0, 2],
  [0, 1, 2, 3],
  [0, 2, 3],
  [0, 1, 2],
  REST,
  [0, 1.5, 3],
  [0, 1, 2, 2.5, 3],
  [1, 2, 3.5],
  [0, 0.5, 2, 3],
  REST,
  { section: 'canon', canon: [[0, 1, 2, 3], [0, 1.5, 2, 3], [0, 1, 2, 3.5], [0, 2, 2.5, 3]] },
];

const PAL = {
  skyTop: '#5ec8ff', skyBot: '#ffe9a8', sun: '#fff3b0', hillFar: '#9ad7a0', hillNear: '#6cc07a',
  grass: '#57b85a', grassDark: '#3f9443', dirt: '#c98d52', dirtDark: '#a8703d', back: '#7cc77f',
  lead: '#ff8c42', leadDark: '#d9692a', leadHelmet: '#2fbf71',
  me: '#4f8dff', meDark: '#2f63c9', meHelmet: '#ff3d5a',
  pole: '#5d5d73', spring: '#c9ced9', hurdle: '#ff4d4d', hurdleW: '#ffffff', post: '#8a5a3a', ink: '#2a1636', lane: '#e0703f',
};

const PAL_X = -170;    // you
const LEAD_X = 60;     // the orange pal rides ahead on the back track so it is never hidden
const FRONT_Y = 214;   // front track ground
const BACK_Y = -6;     // back track ground
const BACK_S = 0.7;    // back track scale (depth)
const PX_PER_BEAT = 175;
const BIG = 104, SMALL = 20;
const PAL_S = 1.25;     // character scale on the tracks

export class PogoPals extends Minigame {
  static meta = {
    id: 'pogopals', title: 'Pogo Pals', bpm: 110, hint: 'Jump the hurdles', blurb: 'Hurdles on the beat',
    color: '#4f8dff', mechanic: 'tap',
  };

  static comments = {
    superb: ['Clean jumps all the way down the track.', 'The orange pal wants a rematch.'],
    flawless: 'Not one hurdle touched.',
    ok: ['A few scuffed hurdles, but you crossed the line.', 'Bouncy enough. The orange pal gives you a thumbs-up.'],
    tryagain: ['Your pal hit a lot of hurdles today.', 'Watch the orange pal. It jumps the same pattern a bar earlier.'],
    tags: {
      offbeat: 'The hurdles between the beats got you. Count one-and-two-and.',
      canon: 'The non-stop finale tangled you up. Watch your own track, not the orange pal.',
      beat: 'Even the on-beat hurdles slipped. Land, then launch, right on the beat.',
    },
  };

  constructor(env, opts) {
    super(env, opts);
    this.leadJumps = []; // cue beats where the lead pal takes a big jump
    this.hLead = 0; this.hNote = 0;
    this.jumpA = { lb: -1e9, land: -1e9 }; this.jumpB = { lb: -1e9, land: -1e9 }; // my last two launches
    this.arcL = { h: 0, u: 0, big: false }; this.arcM = { h: 0, u: 0, big: false };
    this.crashAt = -99; this.lastHitT = -99;
    this.grad = null; this.gradH = 0;
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat, section) {
    for (const b of p) {
      this.leadJumps.push(this.cue(cueBeat + b, 'jump'));
      const tag = section === 'canon' ? 'canon' : b % 1 ? 'offbeat' : 'beat';
      this.note(playBeat + b, 'press', tag, { knocked: false });
    }
  }

  sortEvents() {
    super.sortEvents();
    this.leadJumps.sort((a, b) => a.beat - b.beat);
    // Each jump lands on the next hurdle or the next beat, whichever comes first; the
    // hurdle is placed so it passes under the pal at the TOP of that jump.
    const ns = this.notes;
    for (let i = 0; i < ns.length; i++) {
      const land = Math.min(i + 1 < ns.length ? ns[i + 1].beat : 1e9, Math.floor(ns[i].beat) + 1);
      ns[i].apex = (ns[i].beat + land) / 2;
    }
  }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        const i = this.info(bar);
        return i.role === 'rest' ? P_FILL : i.section === 'canon' ? P_CANON : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    if (c.type === 'jump') this.audio.boing(t, 0.55, 0.9, 'sfx', -0.35);
  }

  onHit(n, grade, err, t) {
    const a = this.audio;
    a.boing(a.time, 0.8, 1.22, 'sfx', 0.2);
    a.noise(a.time, 0.12, 0.12, 'bandpass', 1800, 1.2, 'sfx', 0.2, 600);
    if (grade === 'perfect') this.perfectTing(a.time);
    // launch now; land back on the grid at the next hurdle or the next beat
    const nx = this.notes[this.notes.indexOf(n) + 1];
    const land = Math.min(nx ? nx.beat : 1e9, Math.floor(n.beat) + 1);
    const tmp = this.jumpB; this.jumpB = this.jumpA; this.jumpA = tmp;
    tmp.lb = this.cond.timeToBeat(t); tmp.land = land;
    this.lastHitT = t;
    this.hitFx(grade, err, PAL_X - 20, FRONT_Y - 340, PAL.me);
    this.fx.burst(PAL_X, FRONT_Y, 6, PAL.dirt, 180, SHAPE_DOT, 5, 0.4, 700);
  }

  onMiss(n) {
    n.knocked = true;
    this.crashAt = n.time;
    const a = this.audio;
    a.thud(a.time, 0.9);
    a.noise(a.time, 0.1, 0.25, 'bandpass', 900, 2, 'sfx', 0.2); // hurdle clatter
    this.fx.pop('Miss', '', PAL_X - 20, FRONT_Y - 340, '#ff5d5d', 30);
    this.fx.burst(PAL_X + 40, FRONT_Y - 40, 6, '#fff6b0', 220, SHAPE_STAR, 6, 0.6, 400);
    this.fx.kick(8);
  }

  onStray() {
    this.audio.boing(this.audio.time, 0.3, 0.7, 'sfx', 0.2);
  }

  /**
   * Pal height above its track. A big jump runs from launch lb to landing `land`;
   * otherwise the pal does small bounces that land on every beat (or on the next
   * launch if that comes first). Writes into `out` (no allocation).
   */
  static arc(out, beat, lb, land, nextLaunch) {
    if (beat >= lb && beat < land) {
      const u = (beat - lb) / (land - lb);
      out.h = BIG * 4 * u * (1 - u); out.u = u; out.big = true;
      return out;
    }
    const fl = Math.floor(beat);
    let L0 = fl;
    if (land > fl && land <= beat) L0 = land;
    let L1 = fl + 1;
    if (nextLaunch > beat && nextLaunch < L1) L1 = nextLaunch;
    const u = clamp((beat - L0) / (L1 - L0), 0, 1);
    out.h = SMALL * 4 * u * (1 - u); out.u = u; out.big = false;
    return out;
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.gradH !== hh) { this.grad = vgrad(ctx, -hh, FRONT_Y, [0, PAL.skyTop, 1, PAL.skyBot]); this.gradH = hh; }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    drawScenery(ctx, hw, hh, beat);

    // back track (lead pal) — hurdles are this stage's notes shifted one bar earlier
    drawTrack(ctx, hw, BACK_Y, BACK_S, beat, true);
    const notes = this.notes;
    for (let i = 0; i < notes.length; i++) {
      const x = LEAD_X + (notes[i].apex - 4 - beat) * PX_PER_BEAT * BACK_S;
      if (x < -hw - 60) continue;
      if (x > hw + 60) break;
      drawHurdle(ctx, x, BACK_Y, BACK_S, false, 0);
    }
    this.hLead = this.seek(this.leadJumps, beat, this.hLead);
    const lj = this.leadJumps[this.hLead];
    const nj = this.leadJumps[this.hLead + 1];
    const lb = lj ? lj.beat : -1e9;
    const lland = lj ? Math.min(nj ? nj.beat : 1e9, Math.floor(lb) + 1) : -1e9;
    const L = PogoPals.arc(this.arcL, beat, lb, lland, nj ? nj.beat : 1e9);
    drawPal(ctx, LEAD_X, BACK_Y, BACK_S * PAL_S, L, false, 0, blinkAt(t, 1), beat);

    // front track (you)
    drawTrack(ctx, hw, FRONT_Y, 1, beat, false);
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const x = PAL_X + (n.apex - beat) * PX_PER_BEAT;
      if (x < -hw - 80) continue;
      if (x > hw + 80) break;
      const fall = n.knocked ? clamp((t - n.time) / 0.25, 0, 1) : 0;
      drawHurdle(ctx, x, FRONT_Y, 1, n.result === 'perfect' || n.result === 'good', fall);
    }
    const jmp = this.jumpA.lb <= beat ? this.jumpA : this.jumpB;
    this.hNote = this.seek(notes, beat, this.hNote);
    const nn = notes[this.hNote + 1];
    const M = PogoPals.arc(this.arcM, beat, jmp.lb, jmp.land, nn ? nn.beat : 1e9);
    const dizzy = clamp(1 - (t - this.crashAt) / (this.cond.spbAt(beat) * 1.5), 0, 1);
    drawPal(ctx, PAL_X, FRONT_Y, PAL_S, M, true, dizzy, blinkAt(t, 2), beat);
  }

  static drawMascot(ctx, x, y, s, beat, t) {
    const u = beat - Math.floor(beat);
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 1.3, s * 1.3);
    MASCOT_ARC.h = SMALL * 1.6 * 4 * u * (1 - u); MASCOT_ARC.u = u;
    drawPal(ctx, 0, 0, 1, MASCOT_ARC, true, 0, blinkAt(t, 2), beat);
    ctx.restore();
  }

  /** Stage-card poster: both pals in the air over the same hurdle. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#7fd3ff', '#5cb8f0', '#ffffff');
    ctx.fillStyle = PAL.grass; ctx.fillRect(0, h * 0.8, w, h * 0.2);
    ctx.fillStyle = INK; ctx.fillRect(0, h * 0.8 - 2, w, 4);
    ctx.translate(w / 2, h * 0.8); ctx.scale(h / 330, h / 330);
    drawHurdle(ctx, -10, 0, 1.3, false, 0);
    drawPal(ctx, -160, 0, 1.15, { h: 24, u: 0.7, big: true }, false, 0, 0, 0.7);
    drawPal(ctx, 130, 0, 1.15, { h: 46, u: 0.35, big: true }, true, 0, 0, 0.35);
    ctx.restore();
  }
}


const MASCOT_ARC = { h: 0, u: 0, big: false };

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawScenery(ctx, hw, hh, beat) {
  // sun
  ctx.fillStyle = PAL.sun; ctx.globalAlpha = 0.9;
  circle(ctx, hw * 0.55, -hh * 0.55, 46); ctx.fill();
  ctx.globalAlpha = 0.25; circle(ctx, hw * 0.55, -hh * 0.55, 70 + pulse(beat, 4) * 8); ctx.fill();
  ctx.globalAlpha = 1;
  // clouds (slow parallax)
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const span = hw * 2 + 300;
    const x = ((hash(i) * span - beat * 6 * (1 + hash(i + 4))) % span + span) % span - span / 2;
    const y = -hh * 0.25 - hash(i + 9) * hh * 0.55;
    ctx.globalAlpha = 0.8;
    oval(ctx, x, y, 50, 18); ctx.fill(); oval(ctx, x + 30, y - 10, 34, 18); ctx.fill(); oval(ctx, x - 26, y - 6, 26, 14); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // hills
  for (let layer = 0; layer < 2; layer++) {
    ctx.fillStyle = layer ? PAL.hillNear : PAL.hillFar;
    const sp = layer ? 14 : 6, base = layer ? BACK_Y - 20 : BACK_Y - 60, amp = layer ? 40 : 70;
    ctx.beginPath(); ctx.moveTo(-hw, BACK_Y + 10);
    for (let x = -hw; x <= hw + 20; x += 20) {
      const wx = x + beat * sp;
      ctx.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(wx * 0.006 + layer * 2) * Math.cos(wx * 0.011)));
    }
    ctx.lineTo(hw, BACK_Y + 10); ctx.closePath(); ctx.fill();
  }
}

function drawTrack(ctx, hw, y, s, beat, back) {
  ctx.fillStyle = back ? PAL.back : PAL.grass;
  ctx.fillRect(-hw, y, hw * 2, (back ? FRONT_Y - BACK_Y : 400));
  ctx.fillStyle = INK; ctx.fillRect(-hw, y - 2, hw * 2, back ? 3 : 4);
  // scrolling mown stripes: the ground moves exactly PX_PER_BEAT per beat
  const step = 60 * s;
  const off = (((-beat * PX_PER_BEAT * s) % step) + step) % step;
  ctx.fillStyle = back ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.18)';
  for (let x = -hw - step + off; x < hw + step; x += step) ctx.fillRect(x, y + 10 * s, 26 * s, 8 * s);
  if (!back) {
    // the running track below, with lane lines, then the infield
    ctx.fillStyle = PAL.lane; ctx.fillRect(-hw, y + 44, hw * 2, 900);
    ctx.fillStyle = INK; ctx.fillRect(-hw, y + 42, hw * 2, 4);
    ctx.fillStyle = 'rgba(255,244,224,0.85)';
    for (let k = 0; k < 6; k++) ctx.fillRect(-hw, y + 92 + k * 58, hw * 2, 4);
    ctx.fillStyle = 'rgba(42,22,54,0.18)';
    for (let x = -hw - step + off; x < hw + step; x += step * 2) ctx.fillRect(x, y + 60, 18, 5);
  }
}

function drawHurdle(ctx, x, y, s, cleared, fall) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (fall > 0) { ctx.translate(18, 0); ctx.rotate(fall * 1.45); ctx.translate(-18, 0); }
  roundRect(ctx, -23, -64, 8, 66, 3); inked(ctx, PAL.post, 3.5);
  roundRect(ctx, 15, -64, 8, 66, 3); inked(ctx, PAL.post, 3.5);
  roundRect(ctx, -30, -72, 60, 18, 5); inked(ctx, PAL.hurdle, 4);
  ctx.fillStyle = PAL.hurdleW;
  ctx.fillRect(-15, -70, 9, 14); ctx.fillRect(6, -70, 9, 14);
  if (cleared) { circle(ctx, 0, -88, 5); inked(ctx, '#fff6b0', 2.5); }
  ctx.restore();
}

/** Ink-outlined limb (a fat ink stroke under a thinner colour stroke). */
function limb(ctx, x0, y0, x1, y1, w, color) {
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = w + 7; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}

/** A pal on a pogo stick. J = { h: height above ground, u: phase 0..1, big }. */
function drawPal(ctx, x, ground, s, J, me, dizzy, blink, beat) {
  const h = J.h;
  const contact = clamp(1 - h / 14, 0, 1);   // spring compression near the ground
  const rising = J.u < 0.5;
  const squash = contact * 0.2;
  const stretch = J.big ? Math.sin(J.u * Math.PI) * 0.1 : 0;
  ctx.save();
  ctx.translate(x, ground - h * s);
  ctx.scale(s, s);
  shadow(ctx, 0, h, 34 * (1 - Math.min(0.6, h / 200)), 7, 0.22);
  const tilt = J.big ? (rising ? -0.12 : 0.08) * Math.sin(J.u * Math.PI) : Math.sin(beat * Math.PI * 2) * 0.03;
  ctx.rotate(tilt + dizzy * Math.sin(beat * 18) * 0.12);
  // pogo: foot, spring, pole, pegs
  const springLen = 24 * (1 - squash * 1.6);
  roundRect(ctx, -14, -8, 28, 9, 4); inked(ctx, PAL.pole, 3.5);
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) { const yy = -7 - (springLen * i) / 6; ctx.lineTo(i & 1 ? 9 : -9, yy); }
  ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke();
  ctx.strokeStyle = PAL.spring; ctx.lineWidth = 4; ctx.stroke();
  const top = -7 - springLen;
  limb(ctx, 0, top, 0, top - 92, 5, PAL.pole);
  limb(ctx, -20, top - 26, 20, top - 26, 5, PAL.pole);
  const col = me ? PAL.me : PAL.lead;
  // legs down to the pegs
  const bodyY = top - 62;
  limb(ctx, -12, bodyY + 24, -17, top - 30, 7, col);
  limb(ctx, 12, bodyY + 24, 17, top - 30, 7, col);
  // body: a round bean with a helmet
  const sx = 1 + squash - stretch * 0.5, sy = 1 - squash + stretch;
  ctx.save(); ctx.translate(0, bodyY); ctx.scale(sx, sy);
  oval(ctx, 0, 0, 36, 40); inked(ctx, col);
  ctx.beginPath(); ctx.arc(0, -10, 36.5, Math.PI * 1.03, Math.PI * 1.97); ctx.closePath();
  inked(ctx, me ? PAL.meHelmet : PAL.leadHelmet);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-5, -45, 10, 32);
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; oval(ctx, -20, -26, 4, 6, -0.5); ctx.fill();
  // face
  if (dizzy > 0.05) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let sgn = -1; sgn <= 1; sgn += 2) { ctx.beginPath(); ctx.arc(sgn * 12, 6, 5.5, beat * 9, beat * 9 + 5); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(0, 26, 7, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else {
    eyes(ctx, 2, 6, 12, 7.5, 0.8, blink, J.big && J.u > 0.15 && J.u < 0.85);
    if (J.big) { oval(ctx, 4, 22, 6.5, 5 + Math.sin(J.u * Math.PI) * 3); ctx.fillStyle = INK; ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(4, 18, 7, 0.25, Math.PI - 0.25); ctx.lineWidth = 3.5; ctx.strokeStyle = INK; ctx.stroke(); }
  }
  ctx.restore();
  // arms up to the handlebar (drawn last so the hands grip the bar)
  const armUp = J.big ? Math.sin(J.u * Math.PI) * 8 : 0;
  limb(ctx, -28, bodyY - 2, -22, top - 92 - armUp, 7, col);
  limb(ctx, 28, bodyY - 2, 22, top - 92 - armUp, 7, col);
  limb(ctx, -26, top - 94 - armUp, 26, top - 94 - armUp, 5, PAL.pole);
  if (dizzy > 0.05) { // circling stars
    for (let i = 0; i < 3; i++) { const a = beat * 6 + i * 2.09; circle(ctx, Math.cos(a) * 34, bodyY - 56 + Math.sin(a) * 8, 5); inked(ctx, '#ffe66b', 2.5); }
  }
  ctx.restore();
}

// ─── Music: F major sporty bounce ────────────────────────────────────────────────
const CHORDS = [
  { root: 41, tones: [65, 69, 72] },
  { root: 46, tones: [65, 70, 74] },
  { root: 41, tones: [65, 69, 72] },
  { root: 48, tones: [64, 67, 72] },
];
const INST = {
  bass: { type: 'square', a: 0.004, r: 0.08, sus: 0.5, cutoff: 900, fenv: 2.2, fdecay: 0.08 },
  bassVol: 0.26,
  pad: { type: 'sawtooth', a: 0.004, r: 0.12, sus: 0.3, cutoff: 2400, detune: 9 },
  padVol: 0.05,
  arp: { type: 'square', a: 0.002, r: 0.1, sus: 0.2, cutoff: 3000 },
  arpVol: 0.045,
  kit: { kick: 0.9, clap: 0.6, hat: 0.5, ohat: 0.4, cowbell: 0.5 },
};
const BOUNCE = [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]];
const P_MAIN = pattern({
  kick: 'x...x...x...x...', clap: '....x.......x...', ohat: '..x...x...x...x.', hat: 'o.o.o.o.o.o.o.o.',
  bass: BOUNCE, pad: [[2, 1], [6, 1], [10, 1], [14, 1]],
});
const P_CANON = pattern({
  kick: 'x...x...x...x...', clap: '....x.......x...', ohat: '..x...x...x...x.', hat: 'xoxoxoxoxoxoxoxo', cowbell: 'x..x..x...x..x..',
  bass: BOUNCE, pad: [[2, 1], [6, 1], [10, 1], [14, 1]], arp: [[0, 0, 1], [3, 1, 1], [6, 2, 1], [8, 3, 1], [11, 2, 1], [14, 1, 1]],
});
const P_FILL = pattern({
  kick: 'x...x...x...x...', clap: '....x.......x...', tom: '........x.x.xx..', ltom: '.............xxx', hat: 'o.o.o.o.',
  bass: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 7, 4], [12, 5, 4]],
});
const P_COUNT = pattern({ kick: 'x...x...x...x...', hat: '..x...x...x...x.', bass: [[0, 0, 2], [4, 0, 2], [8, 0, 2], [12, 0, 2]] });
const P_OUTRO = pattern({ kick: 'x...............', crash: 'x...............', bass: [[0, 0, 10]], pad: [[0, 12]] });
