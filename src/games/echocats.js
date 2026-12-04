// Stage 4 — Echo Cats (96 BPM). The off-beat stage.
// Ginger demonstrates first: she pats the yarn ball up on the serve beats and "mews"
// exactly where your swats will go. Next bar she serves for real; the ball takes half a
// beat to reach you, so every swat lands on the "and". A lob ("mrrp!") floats for a beat
// and a half instead.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_STAR, SHAPE_DOT } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, vgrad, clamp, lerp, roundRect, shadow, hash, radial, inked, line, INK, poster } from '../gfx.js';
import { drawLetters } from '../lettering.js';

const L = (s) => ({ lob: s });

// ─── Chart: serve beats (number = normal serve, you hit +0.5; L(n) = lob, you hit +1.5) ─
export const CHART = [
  [0, 1, 2, 3],
  [0, 2],
  [0, 1, 3],
  [1, 2, 3],
  REST,
  [L(0), 2, 3],
  [0, 1, 2, 3],
  [0, L(1), 3],
  [L(0), L(2)],
  [1, L(2)],
  [0, 1, 2, 3],
];

const PAL = {
  bgTop: '#1d1240', bgBot: '#5a2a7a', spot: '#ffd9a0', table: '#6b3a2a', tableTop: '#8e5038', cushion: '#e05780',
  cushion2: '#4db6ac', ginger: '#ff9a3c', gingerDark: '#d9701f', gingerStripe: '#c9601a', tux: '#555b7d',
  tuxLight: '#ffffff', tuxDark: '#16161f', nose: '#ff8fa3', ink: '#1a1022', yarn: '#ff4d6d', yarnDark: '#c9184a',
  bow: '#ffd23f', window: '#2c1f5e', moon: '#fff3c4',
};

const G_X = -200, ME_X = 200, SEAT_Y = 150;
// Where paw meets ball. Each cat's swat pose puts its paw exactly here (cat-local
// (±75, −100) from a cat sitting at (±200, SEAT_Y)), so contact is visible on the beat.
const CONTACT_X = 75, CONTACT_Y = -100;
const PAW_G = { x: -200 + CONTACT_X, y: SEAT_Y + CONTACT_Y }, PAW_ME = { x: 200 - CONTACT_X, y: SEAT_Y + CONTACT_Y };

export class EchoCats extends Minigame {
  static meta = {
    id: 'echocats', title: 'Echo Cats', bpm: 96, hint: 'Swat it back on the "and"', blurb: 'Off-beat volleys',
    color: '#ff9a3c', mechanic: 'tap',
  };

  static comments = {
    superb: ['Smooth volleys. Ginger will never say it, but she is impressed.', 'Every swat landed right between the beats.'],
    flawless: 'Not one ball dropped.',
    ok: ['A few bonks on the head, but the rally kept going.', 'Ginger flicks her tail. That means good.'],
    tryagain: ['Mostly you got bonked on the head.', "Listen to Ginger's mews. They sit exactly between the beats."],
    tags: {
      lob: 'The slow lobs fooled you. They hang in the air for a beat and a half.',
      and: 'The off-beats slipped away. Tap your foot on the beat and swat on the lift.',
    },
    rush: 'You swatted too soon. Let the ball come to you.',
    drag: 'You were a little late. Swat as the ball arrives.',
  };

  constructor(env, opts) {
    super(env, opts);
    this.segs = [];   // ball segments: { beat (start), type: 'demo'|'serve', s, h, note }
    this.hSeg = 0;
    this.taps = []; this.mews = []; this.serves = [];
    this.hTap = 0; this.hMew = 0; this.hServe = 0;
    this.swatAt = -99; this.swatGrade = ''; this.bonkAt = -99;
    this.grad = null; this.gradH = 0; this.spot = null;
    this.pos = { x: 0, y: 0 };
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat) {
    for (const e of p) {
      const lob = typeof e === 'object';
      const s = lob ? e.lob : e;
      const h = s + (lob ? 1.5 : 0.5);
      this.taps.push(this.cue(cueBeat + s, 'tap', { lob }));
      this.mews.push(this.cue(cueBeat + h, 'mew', { lob }));
      this.segs.push({ beat: cueBeat + s, type: 'demo', s: cueBeat + s, h: cueBeat + h, note: null });
      const n = this.note(playBeat + h, 'press', lob ? 'lob' : 'and', { lob });
      this.serves.push(this.cue(playBeat + s, 'serve', { lob }));
      this.segs.push({ beat: playBeat + s, type: 'serve', s: playBeat + s, h: playBeat + h, note: n });
    }
  }

  sortEvents() {
    super.sortEvents();
    const by = (a, b) => a.beat - b.beat;
    this.segs.sort(by); this.taps.sort(by); this.mews.sort(by); this.serves.sort(by);
  }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        return this.info(bar).role === 'rest' ? P_FILL : bar >= 11 ? P_MAIN2 : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    const a = this.audio;
    if (c.type === 'tap') { a.tone(t, 330, 0.02, 0.3, PAT, 'sfx', -0.5); a.noise(t, 0.04, 0.1, 'lowpass', 700, 1, 'sfx', -0.5); }
    else if (c.type === 'mew') a.meow(t, 0.32, c.lob ? 1.25 : 1.12, c.lob ? 0.3 : 0.2, 'sfx', -0.45);
    else if (c.type === 'serve') {
      a.noise(t, 0.05, 0.35, 'bandpass', 1300, 1.3, 'sfx', -0.4);
      a.tone(t, 260, 0.02, 0.35, WHACK, 'sfx', -0.4);
      if (c.lob) a.meow(t, 0.22, 1.4, 0.16, 'sfx', -0.4); // "mrrp!" warns of the lob
    }
  }

  onHit(n, grade, err, t) {
    const a = this.audio, now = a.time;
    a.noise(now, 0.05, 0.4, 'bandpass', 1700, 1.3, 'sfx', 0.4);
    a.tone(now, 420, 0.02, 0.35, WHACK, 'sfx', 0.4);
    a.chime(now, grade === 'perfect' ? 84 : 79, 0.5, 'sfx', 0.4, 0.4);
    if (grade === 'perfect') this.perfectTing(now);
    this.swatAt = t; this.swatGrade = grade;
    this.hitFx(grade, err, ME_X, -40, PAL.yarn);
    this.fx.burst(PAW_ME.x, PAW_ME.y - 20, 5, PAL.yarn, 200, SHAPE_DOT, 4, 0.4, 500);
  }

  onMiss(n) {
    const a = this.audio;
    a.thud(a.time, 0.7);
    a.meow(a.time, 0.25, 0.75, 0.35, 'sfx', 0.4);
    this.bonkAt = n.time;
    this.fx.pop('Miss', '', ME_X, -40, '#ff5d5d', 30);
    this.fx.burst(ME_X, -20, 5, '#fff6b0', 200, SHAPE_STAR, 6, 0.6, 300);
    this.fx.kick(6);
  }

  onStray(kind, t) {
    this.swatAt = t; this.swatGrade = 'stray';
    this.audio.noise(this.audio.time, 0.06, 0.18, 'highpass', 2500, 1, 'sfx', 0.4); // a swish at nothing
  }

  /** Where is the yarn ball at `beat`? Writes into this.pos; returns false if hidden. */
  ball(beat, t) {
    const P = this.pos;
    const i = this.hSeg = this.seek(this.segs, beat, this.hSeg);
    if (i < 0) { P.x = PAW_G.x; P.y = PAW_G.y; return true; }
    const g = this.segs[i];
    if (g.type === 'demo') {
      // Ginger pats it up at s, it comes down on her head at h (with her mew), then back to her paw
      if (beat < g.h) {
        const u = (beat - g.s) / (g.h - g.s);
        P.x = PAW_G.x + 30 * u; P.y = PAW_G.y - (g.h - g.s > 1 ? 210 : 140) * 4 * u * (1 - u) - u * 60;
      } else {
        const u = clamp((beat - g.h) / 0.3, 0, 1);
        P.x = lerp(PAW_G.x + 30, PAW_G.x, u); P.y = lerp(PAW_G.y - 60, PAW_G.y, u) - 40 * 4 * u * (1 - u);
      }
      return true;
    }
    const n = g.note;
    const height = n.lob ? 230 : 95;
    const hitBeat = n.result === 'perfect' || n.result === 'good' ? this.cond.timeToBeat(n.hitAt) : 1e9;
    if (beat < hitBeat && n.result !== 'miss' && beat < g.h + 0.12) {
      // outbound flight, continuing slightly past the paw until judged
      const u = (beat - g.s) / (g.h - g.s);
      P.x = lerp(PAW_G.x, PAW_ME.x, u); P.y = lerp(PAW_G.y, PAW_ME.y, u) - height * 4 * u * (1 - u);
      return true;
    }
    if (hitBeat < 1e8) {
      // returned: back to Ginger over half a beat
      const u = clamp((beat - hitBeat) / 0.5, 0, 1);
      P.x = lerp(PAW_ME.x, PAW_G.x, u); P.y = lerp(PAW_ME.y, PAW_G.y, u) - 110 * 4 * u * (1 - u);
      return true;
    }
    // missed: it bonks your head and rolls away off-stage
    const k = beat - g.h;
    if (k > 2) return false;
    P.x = PAW_ME.x + 40 + k * 160; P.y = PAW_ME.y - 70 + k * k * 260 - 120 * Math.max(0, 0.4 - k);
    return true;
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.gradH !== hh) {
      this.grad = vgrad(ctx, -hh, SEAT_Y + 40, [0, PAL.bgTop, 1, PAL.bgBot]);
      this.spot = radial(ctx, 0, 0, 230, 'rgba(255,217,160,0.32)', 'rgba(255,217,160,0)');
      this.gradH = hh;
    }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    drawLounge(ctx, hw, hh, beat, this.spot);
    const bob = pulse(beat, 6);
    const spb = this.cond.spbAt(beat);
    // Ginger: paw pats (demo), mews (demo), swats (serve)
    this.hTap = this.seek(this.taps, beat + 0.2, this.hTap);
    this.hServe = this.seek(this.serves, beat + 0.2, this.hServe);
    this.hMew = this.seek(this.mews, beat, this.hMew);
    const tp = this.taps[this.hTap], sv = this.serves[this.hServe], mw = this.mews[this.hMew];
    let paw = 0;
    if (tp) paw = Math.max(paw, action(beat - tp.beat, 0.2, 0.4) * 0.6);
    if (sv) paw = Math.min(1.2, paw + action(beat - sv.beat, 0.2, 0.4));
    const mewOpen = mw && beat - mw.beat >= 0 && beat - mw.beat < 0.3 ? Math.sin(((beat - mw.beat) / 0.3) * Math.PI) : 0;
    const bar = Math.floor(beat / 4);
    const role = beat < 0 ? 'count' : this.info(bar).role;
    drawCat(ctx, G_X, SEAT_Y, false, bob, paw, mewOpen, role === 'play' ? 1 : 0.3, blinkAt(t, 6), 0, beat);
    if (mewOpen > 0.05) drawMewBubble(ctx, G_X + 70, SEAT_Y - 210, mewOpen);
    // Me
    const since = (t - this.swatAt) / spb;
    let mpaw = action(since, 0.2, 0.4);
    const nx = this.judge.next();
    if (nx && nx.game === this && since > 0.3) {
      const dn = beat - nx.beat;
      if (dn > -0.35 && dn < 0) mpaw = Math.min(mpaw, -0.55 * (1 - -dn / 0.35));
    }
    const bonk = clamp(1 - (t - this.bonkAt) / (spb * 1.5), 0, 1);
    const happy = since >= 0 && since < 0.8 && this.swatGrade === 'perfect';
    drawCat(ctx, ME_X, SEAT_Y, true, bob, mpaw, happy ? 1 : 0, -0.6, blinkAt(t, 7), bonk, beat);
    // the yarn ball
    if (this.ball(beat, t)) drawYarn(ctx, this.pos.x, this.pos.y, beat);
  }

  static drawMascot(ctx, x, y, s, beat, t, bob) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    shadow(ctx, 0, 0, 70, 12, 0.25);
    const f = beat - Math.floor(beat);
    drawCat(ctx, 0, 0, true, bob, f > 0.5 ? Math.sin((f - 0.5) * 2 * Math.PI) * 0.8 : 0, 0, -0.3, blinkAt(t, 7), 0, beat);
    ctx.restore();
  }

  /** Stage-card poster: Ginger serves, the yarn ball hangs in the air. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#5a2a7a', '#7a3a9a', '#ffd9a0');
    ctx.fillStyle = PAL.table; ctx.fillRect(0, h * 0.82, w, h * 0.18);
    ctx.fillStyle = INK; ctx.fillRect(0, h * 0.82 - 2, w, 4);
    ctx.translate(w / 2, h * 0.84); ctx.scale(h / 290, h / 290);
    drawCat(ctx, -150, 0, false, 0, 1, 0.8, 1, 0, 0, 0);
    drawCat(ctx, 150, 0, true, 0, -0.5, 0, -0.6, 0, 0, 0);
    drawYarn(ctx, 0, -190, 0.3);
    ctx.restore();
  }
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawLounge(ctx, hw, hh, beat, spot) {
  // round window with the moon
  circle(ctx, 0, -200, 92); ctx.fillStyle = PAL.window; ctx.fill();
  ctx.fillStyle = '#fff8ec';
  for (let i = 0; i < 7; i++) { ctx.globalAlpha = 0.5 + 0.5 * Math.sin(beat + i); circle(ctx, -60 + hash(i) * 110, -260 + hash(i + 3) * 110, 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.arc(26, -222, 30, 0, 6.2832); ctx.arc(40, -230, 26, 0, 6.2832, true);
  ctx.fillStyle = PAL.moon; ctx.fill('evenodd');
  circle(ctx, 0, -200, 92); ctx.strokeStyle = INK; ctx.lineWidth = 18; ctx.stroke();
  ctx.strokeStyle = '#8e5038'; ctx.lineWidth = 10; ctx.stroke();
  ctx.fillStyle = INK; ctx.fillRect(-3, -292, 6, 184); ctx.fillRect(-92, -203, 184, 6);
  // a string of party lights on a wire, blinking along with the bar
  ctx.beginPath(); ctx.moveTo(-hw - 10, -hh + 26);
  for (let x = -hw; x <= hw + 60; x += 88) ctx.quadraticCurveTo(x + 44, -hh + 52, x + 88, -hh + 26);
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
  for (let i = -12; i <= 12; i++) {
    const x = i * 44 + 22;
    if (x < -hw - 20 || x > hw + 20) continue;
    const ph = ((x + hw + 10) % 88) / 88;
    const y = -hh + 26 + 4 * ph * (1 - ph) * 26 + 6;
    const on = ((i + Math.floor(beat) + 100) % 3) === 0;
    roundRect(ctx, x - 4, y - 4, 8, 7, 2); inked(ctx, '#3b2a74', 2);
    oval(ctx, x, y + 11, 6.5, 9); inked(ctx, on ? (i & 1 ? '#ffd23f' : '#ff8fa3') : '#6b4f8f', 2.5);
  }
  // spotlight pool
  ctx.save(); ctx.translate(0, SEAT_Y - 20); ctx.scale(1.7, 0.5);
  ctx.fillStyle = spot; circle(ctx, 0, 0, 230); ctx.fill();
  ctx.restore();
  // table + cushions
  ctx.fillStyle = PAL.table; ctx.fillRect(-hw, SEAT_Y + 30, hw * 2, hh);
  ctx.fillStyle = 'rgba(42,22,54,0.2)';
  for (let x = -hw - ((hw + 1000) % 90); x < hw; x += 90) ctx.fillRect(x, SEAT_Y + 40, 3, hh);
  roundRect(ctx, -hw - 20, SEAT_Y + 6, hw * 2 + 40, 26, 10); inked(ctx, PAL.tableTop, 4.5);
  for (let s = -1; s <= 1; s += 2) { oval(ctx, s * 200, SEAT_Y + 4, 92, 20); inked(ctx, s < 0 ? PAL.cushion : PAL.cushion2, 4); }
}

function drawYarn(ctx, x, y, beat) {
  ctx.fillStyle = 'rgba(42,22,54,0.22)';
  oval(ctx, x, SEAT_Y + 2, 16, 4); ctx.fill();
  circle(ctx, x, y, 16); inked(ctx, PAL.yarn, 3.5);
  ctx.strokeStyle = PAL.yarnDark; ctx.lineWidth = 2.5;
  const r = beat * 4;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x, y, 10 - i * 3, r + i, r + i + 2.4); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(x + 13, y + 7); ctx.quadraticCurveTo(x + 24, y + 18, x + 18, y + 26); line(ctx, 2.5);
}

function drawMewBubble(ctx, x, y, k) {
  ctx.globalAlpha = clamp(k * 1.6, 0, 1);
  ctx.beginPath();
  roundRect(ctx, x - 48, y - 26, 96, 48, 22);
  ctx.fillStyle = '#fff4e0'; ctx.fill(); line(ctx, 3.5);
  ctx.beginPath(); ctx.moveTo(x - 26, y + 20); ctx.lineTo(x - 40, y + 40); ctx.lineTo(x - 8, y + 21);
  ctx.fillStyle = '#fff4e0'; ctx.fill(); line(ctx, 3.5);
  ctx.fillRect(x - 24, y + 17, 15, 5);
  drawLetters(ctx, 'MEW!', x, y - 2, 20, MEW);
  ctx.globalAlpha = 1;
}
const MEW = { fill: '#ff9a3c', middle: true, align: 'center', outline: 1.1, shadow: 0.6, wave: 1.5 };

/** Outlined fat stroke (for tails and legs). */
function fat(ctx, w, color) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = w + 8; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}

/**
 * A sitting cat. paw: −0.55 (raised, wind-up) … 1 (swatting toward the centre);
 * mouth 0..1; look −1..1; bonk 0..1 (dizzy after being hit by the ball).
 */
function drawCat(ctx, x, y, me, bob, paw, mouth, look, blink, bonk, beat) {
  const face = me ? -1 : 1; // which way the cat faces (towards the centre)
  const body = me ? PAL.tux : PAL.ginger;
  const sq = bob * 0.05;
  ctx.save(); ctx.translate(x, y); ctx.scale(1 + sq, 1 - sq);
  // tail, swishing on the beat
  const sw = Math.sin(beat * Math.PI) * 0.5;
  ctx.beginPath(); ctx.moveTo(-face * 50, -10);
  ctx.quadraticCurveTo(-face * (110 + sw * 20), -30, -face * (90 + sw * 40), -110 - sw * 20);
  fat(ctx, 16, body);
  // body
  oval(ctx, 0, -60, 68, 64); inked(ctx, body);
  if (me) { ctx.fillStyle = PAL.tuxLight; oval(ctx, face * 14, -48, 32, 42); ctx.fill(); }
  else {
    ctx.strokeStyle = PAL.gingerStripe; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, -60, 38 + i * 8, Math.PI * 1.05 + i * 0.1, Math.PI * 1.35 + i * 0.1); ctx.stroke(); }
  }
  // back paw
  oval(ctx, face * 34, -4, 22, 10); inked(ctx, me ? PAL.tuxLight : PAL.gingerDark, 3.5);
  // head
  const hx = face * 18 + (bonk > 0 ? Math.sin(beat * 30) * 4 * bonk : 0), hy = -150;
  for (let s = -1; s <= 1; s += 2) { // ears
    ctx.beginPath(); ctx.moveTo(hx + s * 44, hy - 14); ctx.lineTo(hx + s * 34, hy - 72); ctx.lineTo(hx + s * 4, hy - 38); ctx.closePath();
    inked(ctx, body, 4);
    ctx.beginPath(); ctx.moveTo(hx + s * 34, hy - 28); ctx.lineTo(hx + s * 31, hy - 58); ctx.lineTo(hx + s * 14, hy - 38); ctx.closePath();
    ctx.fillStyle = PAL.nose; ctx.fill();
  }
  oval(ctx, hx, hy, 54, 46); inked(ctx, body);
  if (me) { ctx.fillStyle = PAL.tuxLight; oval(ctx, hx, hy + 8, 36, 30); ctx.fill(); }
  else { ctx.fillStyle = '#ffd9b0'; oval(ctx, hx, hy + 18, 26, 18); ctx.fill(); }
  // face
  if (bonk > 0.05) {
    ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) {
      ctx.beginPath(); ctx.moveTo(hx + s * 18 - 6, hy - 6); ctx.lineTo(hx + s * 18 + 6, hy + 2); ctx.moveTo(hx + s * 18 + 6, hy - 6); ctx.lineTo(hx + s * 18 - 6, hy + 2); ctx.stroke();
    }
  } else {
    eyes(ctx, hx + face * 2, hy - 2, 19, 8.5, look * face * -1, blink, mouth > 0.5 && me);
  }
  ctx.beginPath(); ctx.moveTo(hx - 6, hy + 10); ctx.lineTo(hx + 6, hy + 10); ctx.lineTo(hx, hy + 16); ctx.closePath();
  inked(ctx, PAL.nose, 2);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  if (mouth > 0.05 && !me) {
    ctx.fillStyle = INK; oval(ctx, hx, hy + 25, 7, 4 + mouth * 8); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(hx - 5, hy + 17, 5, 0.1, Math.PI - 0.3); ctx.arc(hx + 5, hy + 17, 5, 0.3, Math.PI - 0.1); ctx.stroke();
  }
  // whiskers
  ctx.lineWidth = 2;
  for (let s = -1; s <= 1; s += 2) for (let k = -1; k <= 1; k += 2) {
    ctx.beginPath(); ctx.moveTo(hx + s * 30, hy + 14 + k * 3); ctx.lineTo(hx + s * 62, hy + 10 + k * 8); ctx.stroke();
  }
  if (me) { // bow tie
    ctx.beginPath(); ctx.moveTo(hx, hy + 44); ctx.lineTo(hx - 20, hy + 33); ctx.lineTo(hx - 20, hy + 55); ctx.closePath(); inked(ctx, PAL.bow, 3);
    ctx.beginPath(); ctx.moveTo(hx, hy + 44); ctx.lineTo(hx + 20, hy + 33); ctx.lineTo(hx + 20, hy + 55); ctx.closePath(); inked(ctx, PAL.bow, 3);
    circle(ctx, hx, hy + 44, 6); inked(ctx, PAL.bow, 3);
  }
  // front paw, posed by where the PAW goes: rest → raised (wind-up) while paw < 0,
  // rest → contact while paw > 0. paw = 1 (the instant of a hit) puts it on the ball.
  let px, py;
  if (paw < 0) { const k = Math.min(1, -paw / 0.55); px = lerp(50, 26, k); py = lerp(-36, -152, k); }
  else { const k = Math.min(1, paw); px = lerp(50, CONTACT_X, k); py = lerp(-36, CONTACT_Y, k); }
  ctx.beginPath(); ctx.moveTo(face * 30, -86); ctx.lineTo(face * px, py);
  fat(ctx, 20, body);
  circle(ctx, face * px, py, 13); inked(ctx, me ? PAL.tuxLight : PAL.gingerDark, 3.5);
  ctx.fillStyle = PAL.nose; circle(ctx, face * (px + 4), py + 2, 4); ctx.fill();
  if (bonk > 0.05) {
    for (let i = 0; i < 3; i++) { const a = beat * 6 + i * 2.09; circle(ctx, hx + Math.cos(a) * 40, hy - 60 + Math.sin(a) * 9, 5); inked(ctx, '#ffe66b', 2.5); }
  }
  ctx.restore();
}

// ─── Music: bossa nova in A minor ────────────────────────────────────────────────
const CHORDS = [
  { root: 45, tones: [57, 60, 64, 67] },
  { root: 38, tones: [60, 64, 66, 69] },
  { root: 43, tones: [59, 62, 66, 67] },
  { root: 48, tones: [60, 64, 67, 71] },
];
const INST = {
  bass: { type: 'triangle', a: 0.006, r: 0.12, sus: 0.6, cutoff: 700, sub: 0.4 },
  bassVol: 0.42,
  pad: { type: 'sine', a: 0.01, r: 0.4, sus: 0.35, detune: 5, vib: 5, vibDepth: 0.004 },
  padVol: 0.08,
  arp: { type: 'triangle', a: 0.002, r: 0.2, sus: 0.2, cutoff: 3000 },
  arpVol: 0.045,
  kit: { kick: 0.55, rim: 0.7, shaker: 0.7, block: 0.4 },
};
const BOSSA_BASS = [[0, 0, 3], [3, 7, 1], [4, 7, 3], [7, 0, 1], [8, 0, 3], [11, 7, 1], [12, 7, 3], [15, 0, 1]];
const P_MAIN = pattern({
  kick: 'x..x....x..x....', rim: 'x..x..x...x..x..', shaker: 'XoxoXoxoXoxoXoxo',
  bass: BOSSA_BASS, pad: [[0, 3], [6, 2], [10, 3]],
});
const P_MAIN2 = pattern({
  kick: 'x..x....x..x....', rim: 'x..x..x...x..x..', shaker: 'XoxoXoxoXoxoXoxo', hat: '..x...x...x...x.',
  bass: BOSSA_BASS, pad: [[0, 3], [6, 2], [10, 3]], arp: [[2, 3, 1], [5, 2, 1], [9, 1, 1], [13, 2, 1]],
});
const P_FILL = pattern({
  kick: 'x..x....x.......', rim: 'x..x..x...x.x.x.', shaker: 'XoxoXoxoXoxoXoxo', tom: '........x..x.xx.',
  bass: [[0, 0, 3], [3, 7, 1], [4, 7, 3], [8, 5, 4], [12, 4, 4]], pad: [[0, 6]],
});
const P_COUNT = pattern({ rim: 'x...x...x...x...', shaker: 'XoxoXoxoXoxoXoxo', bass: [[0, 0, 3], [8, 7, 3]] });
const P_OUTRO = pattern({ kick: 'x...............', rim: 'x...............', bass: [[0, 0, 12]], pad: [[0, 14]] });

const PAT = { type: 'sine', a: 0.001, r: 0.07, sus: 0.3, glide: 0.6, glideT: 0.05 };
const WHACK = { type: 'triangle', a: 0.001, r: 0.09, sus: 0.4, glide: 0.5, glideT: 0.06 };
