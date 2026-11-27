// Stage 2 — Pogo Pals (110 BPM).
// Two pals bounce along on pogo sticks, landing on every beat. The orange pal on the
// back track meets each hurdle pattern one bar before you do — watch and listen to its
// big "boing!" jumps, then tap to launch your blue pal over the same hurdles.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_DOT, SHAPE_STAR } from '../fx.js';
import { pulse, eyes, blinkAt, oval, circle, vgrad, clamp, hash, roundRect, shadow } from '../gfx.js';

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
  pole: '#5d5d73', spring: '#c9ced9', hurdle: '#ff4d4d', hurdleW: '#ffffff', post: '#6d4c35', ink: '#26203a',
};

const PAL_X = -170;    // you
const LEAD_X = 60;     // the orange pal rides ahead on the back track so it is never hidden
const FRONT_Y = 214;   // front track ground
const BACK_Y = -6;     // back track ground
const BACK_S = 0.7;    // back track scale (depth)
const PX_PER_BEAT = 175;
const HURDLE_LEAD = 0.3; // the hurdle passes under the pal this many beats after take-off
const BIG = 112, SMALL = 22;

export class PogoPals extends Minigame {
  static meta = {
    id: 'pogopals', title: 'Pogo Pals', bpm: 110, hint: 'Jump the hurdles!', blurb: 'Hurdles on the beat',
    color: '#4f8dff', mechanic: 'tap',
  };

  static comments = {
    superb: ['Boing-perfect! The pals want a rematch.', 'Spring-loaded precision. Gold medal bounce!'],
    flawless: 'Not a single hurdle touched. Olympic pogo material.',
    ok: ['A few scuffed hurdles, but you crossed the line.', 'Bouncy enough! The orange pal gives you a thumbs-up.'],
    tryagain: ['Your pal ate a lot of hurdle today.', 'Watch the orange pal: it shows the pattern a bar early.'],
    tags: {
      offbeat: 'The sneaky in-between hurdles got you. Count "one-and-two-and".',
      canon: 'The non-stop finale tangled you up. Follow the hurdles, not the orange pal.',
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

  sortEvents() { super.sortEvents(); this.leadJumps.sort((a, b) => a.beat - b.beat); }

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
    this.hitFx(grade, err, PAL_X, FRONT_Y - 230, PAL.me);
    this.fx.burst(PAL_X, FRONT_Y, 6, PAL.dirt, 180, SHAPE_DOT, 5, 0.4, 700);
  }

  onMiss(n) {
    n.knocked = true;
    this.crashAt = n.time;
    const a = this.audio;
    a.thud(a.time, 0.9);
    a.noise(a.time, 0.1, 0.25, 'bandpass', 900, 2, 'sfx', 0.2); // hurdle clatter
    this.fx.pop('Miss', '', PAL_X, FRONT_Y - 230, '#ff5d5d', 30);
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
      const hb = notes[i].beat - 4;
      const x = LEAD_X + (hb + HURDLE_LEAD - beat) * PX_PER_BEAT * BACK_S;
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
    drawPal(ctx, LEAD_X, BACK_Y, BACK_S, L, false, 0, blinkAt(t, 1), beat);

    // front track (you)
    drawTrack(ctx, hw, FRONT_Y, 1, beat, false);
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const x = PAL_X + (n.beat + HURDLE_LEAD - beat) * PX_PER_BEAT;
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
    drawPal(ctx, PAL_X, FRONT_Y, 1, M, true, dizzy, blinkAt(t, 2), beat);
  }

  static drawMascot(ctx, x, y, s, beat, t) {
    const u = beat - Math.floor(beat);
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 0.85, s * 0.85);
    MASCOT_ARC.h = SMALL * 1.6 * 4 * u * (1 - u); MASCOT_ARC.u = u;
    drawPal(ctx, 0, 0, 1, MASCOT_ARC, true, 0, blinkAt(t, 2), beat);
    ctx.restore();
  }

  static drawThumb(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = vgrad(ctx, 0, h, [0, PAL.skyTop, 1, PAL.skyBot]); ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h * 0.5); ctx.scale(h / 520, h / 520);
    drawScenery(ctx, 480, 260, 0);
    drawTrack(ctx, 480, BACK_Y, BACK_S, 0, true);
    drawHurdle(ctx, 60, BACK_Y, BACK_S, false, 0);
    drawPal(ctx, 60, BACK_Y, BACK_S, { h: 90, u: 0.5, big: true, dur: 1 }, false, 0, 0, 0.5);
    drawTrack(ctx, 480, FRONT_Y, 1, 0, false);
    drawHurdle(ctx, -100, FRONT_Y, 1, false, 0);
    drawHurdle(ctx, 120, FRONT_Y, 1, false, 0);
    drawPal(ctx, -230, FRONT_Y, 1, { h: 60, u: 0.25, big: true, dur: 1 }, true, 0, 0, 0.25);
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
  ctx.fillStyle = back ? PAL.hillNear : PAL.grassDark;
  ctx.fillRect(-hw, y, hw * 2, 6 * s);
  // scrolling stripes
  const step = 60 * s;
  const off = (((-beat * PX_PER_BEAT * s) % step) + step) % step;
  ctx.fillStyle = back ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.16)';
  for (let x = -hw - step + off; x < hw + step; x += step) {
    ctx.fillRect(x, y + 10 * s, 26 * s, 8 * s);
  }
  if (!back) {
    ctx.fillStyle = PAL.dirt; ctx.fillRect(-hw, y + 40, hw * 2, 600);
    ctx.fillStyle = PAL.dirtDark;
    for (let x = -hw - step + off; x < hw + step; x += step * 1.5) { ctx.fillRect(x, y + 70, 14, 6); ctx.fillRect(x + 40, y + 110, 10, 5); }
  }
}

function drawHurdle(ctx, x, y, s, cleared, fall) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (fall > 0) { ctx.translate(18, 0); ctx.rotate(fall * 1.45); ctx.translate(-18, 0); }
  ctx.fillStyle = PAL.post;
  ctx.fillRect(-22, -64, 7, 64); ctx.fillRect(15, -64, 7, 64);
  ctx.fillStyle = PAL.hurdle;
  roundRect(ctx, -28, -70, 56, 16, 4); ctx.fill();
  ctx.fillStyle = PAL.hurdleW;
  ctx.fillRect(-14, -70, 9, 16); ctx.fillRect(6, -70, 9, 16);
  if (cleared) { ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff6b0'; circle(ctx, 0, -86, 5); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
}

/** A pal on a pogo stick. J = { h: height above ground, u: phase 0..1, big, dur }. */
function drawPal(ctx, x, ground, s, J, me, dizzy, blink, beat) {
  const h = J.h;
  // spring compression near the ground; stretch in the air
  const contact = clamp(1 - h / 14, 0, 1);
  const rising = J.u < 0.5;
  const squash = contact * 0.22;
  const stretch = J.big ? Math.sin(J.u * Math.PI) * 0.12 : 0;
  ctx.save();
  ctx.translate(x, ground - h * s);
  ctx.scale(s, s);
  shadow(ctx, 0, h, 34 * (1 - Math.min(0.6, h / 200)), 7, 0.22);
  const tilt = J.big ? (rising ? -0.12 : 0.08) * Math.sin(J.u * Math.PI) : Math.sin(beat * Math.PI * 2) * 0.03;
  ctx.rotate(tilt + dizzy * Math.sin(beat * 18) * 0.12);
  // pogo: foot, spring, pole
  const springLen = 26 * (1 - squash * 1.6);
  ctx.fillStyle = PAL.pole;
  roundRect(ctx, -12, -6, 24, 7, 3); ctx.fill();
  ctx.strokeStyle = PAL.spring; ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) { const yy = -6 - (springLen * i) / 6; ctx.lineTo(i & 1 ? 8 : -8, yy); }
  ctx.stroke();
  const top = -6 - springLen;
  ctx.fillStyle = PAL.pole;
  ctx.fillRect(-3, top - 100, 6, 100);
  ctx.fillRect(-22, top - 34, 44, 6); // foot pegs
  ctx.fillRect(-24, top - 104, 48, 6); // handlebar
  // body
  const bodyY = top - 70;
  const sx = 1 + squash - stretch * 0.5, sy = 1 - squash + stretch;
  const col = me ? PAL.me : PAL.lead, dark = me ? PAL.meDark : PAL.leadDark;
  // legs to the pegs
  ctx.strokeStyle = dark; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, bodyY + 18); ctx.lineTo(-16, top - 32); ctx.moveTo(10, bodyY + 18); ctx.lineTo(16, top - 32); ctx.stroke();
  ctx.save(); ctx.translate(0, bodyY); ctx.scale(sx, sy);
  ctx.fillStyle = dark; oval(ctx, 0, 0, 30, 34); ctx.fill();
  ctx.fillStyle = col; oval(ctx, -2, -2, 27, 31); ctx.fill();
  // helmet
  ctx.fillStyle = me ? PAL.meHelmet : PAL.leadHelmet;
  ctx.beginPath(); ctx.arc(0, -12, 29, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-4, -40, 8, 26);
  // face
  if (dizzy > 0.05) {
    ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3;
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      ctx.beginPath(); ctx.arc(sgn * 10, 2, 5, beat * 9, beat * 9 + 5); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 18, 6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else {
    eyes(ctx, 0, 0, 10, 6.5, me ? 0.8 : 0.8, blink, J.big && J.u > 0.15 && J.u < 0.85, PAL.ink);
    ctx.fillStyle = PAL.ink;
    if (J.big) { oval(ctx, 2, 15, 6, 5 + Math.sin(J.u * Math.PI) * 3); ctx.fill(); }
    else { ctx.beginPath(); ctx.arc(2, 12, 6, 0.2, Math.PI - 0.2); ctx.lineWidth = 3; ctx.strokeStyle = PAL.ink; ctx.stroke(); }
  }
  ctx.restore();
  // arms to the handlebar
  ctx.strokeStyle = dark; ctx.lineWidth = 8;
  const armUp = J.big ? Math.sin(J.u * Math.PI) * 10 : 0;
  ctx.beginPath(); ctx.moveTo(-22, bodyY - 4); ctx.lineTo(-20, top - 100 - armUp); ctx.moveTo(22, bodyY - 4); ctx.lineTo(20, top - 100 - armUp); ctx.stroke();
  if (dizzy > 0.05) { // circling stars
    ctx.fillStyle = '#ffe66b';
    for (let i = 0; i < 3; i++) { const a = beat * 6 + i * 2.09; circle(ctx, Math.cos(a) * 30, bodyY - 46 + Math.sin(a) * 8, 4); ctx.fill(); }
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
