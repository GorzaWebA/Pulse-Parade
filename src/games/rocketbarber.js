// Stage 5 — Rocket Barber (104 BPM). The hold-and-release stage.
// The little drone demonstrates first: its razor whirs up when the hold starts and goes
// "snip!" when it ends. Next bar it's your turn: PRESS and HOLD to wind up the razor
// (the ring fills and the whine rises toward the snip), RELEASE on the beat to snip.
// Both the press and the release are judged.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_CONFETTI, SHAPE_SPARK, SHAPE_DOT } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, clamp, lerp, roundRect, hash, easeOut, TAU, inked, line, INK, poster } from '../gfx.js';
import { drawLetters } from '../lettering.js';

// ─── Chart: [press beat, release beat] pairs within the bar ────────────────────────
export const CHART = [
  [[0, 2]],
  [[0, 1], [2, 3]],
  [[0, 1], [2, 2.5], [3, 3.5]],
  [[0, 3]],
  REST,
  [[0, 0.5], [1, 1.5], [2, 3]],
  [[0.5, 2], [3, 3.5]],
  [[0, 1.5], [2, 3.5]],
  [[0, 1], [1.5, 2.5], [3, 3.5]],
  REST,
  [[0, 2], [2.5, 3]],
  [[0, 1], [2, 3]],
];

const PAL = {
  wall: '#2c4a8a', wainscot: '#223a70', tileA: '#f3dfbd', tileB: '#2a3f73', space: '#0d1238', star: '#ffffff',
  moon: '#fff1c9', chrome: '#dfe7f5', chair: '#e9eef8', seat: '#ff4f6d', bot: '#3ec9c0', visor: '#1c2147',
  eye: '#7dfff2', flame: '#ffd23f', flame2: '#ff7a3d', razor: '#ffd23f', drone: '#ff9a3c', neon2: '#3ef3ff',
  pole: '#ff4f6d', lamp: '#ffd23f',
};
const HAIR = ['#ff5fa2', '#3ee0b5', '#ffd23f', '#8c5cff', '#5cc8ff', '#ff8c42'];
const SKIN = ['#9be07a', '#c9b8ff', '#ffcf9f', '#ffb37a', '#f7a8d8', '#c3e86b'];

const CUST_X = -70, CUST_Y = 150, BOT_X = 170, BOT_Y = 0, DRONE_X = -235, DRONE_Y = -180;

export class RocketBarber extends Minigame {
  static meta = {
    id: 'barber', title: 'Rocket Barber', bpm: 104, hint: 'Hold, then let go to snip', blurb: 'Hold & release',
    color: '#3ef3ff', mechanic: 'hold',
  };

  static comments = {
    superb: ['Sharp cuts. The waiting room is full.', 'Every snip landed right on the beat.'],
    flawless: 'Every press and every release on time.',
    ok: ['Some uneven fringes, but nobody asked for a refund.', 'Decent trims. A couple of customers look surprised.'],
    tryagain: ['A few customers left with half a haircut.', 'Watch the drone. Press when it starts whirring, let go when it snips.'],
    tags: {
      release: 'Your let-gos wandered. Release when the ring fills up.',
      press: 'Your presses were off. Start holding when the drone starts whirring.',
      offbeat: 'The off-beat holds got you. Some start or end between the beats.',
    },
    rush: 'You let go too early. Wait for the ring to fill.',
    drag: 'You held on too long. Let go right on the beat.',
  };

  constructor(env, opts) {
    super(env, opts);
    this.usesRelease = true;
    this.holds = [];        // { p, r, cust, tuft, snipped, pressNote, releaseNote }
    this.custs = [];        // { start, end, tufts, hair, skin, seed }
    this.demos = [];        // demo press cues
    this.hDemo = 0; this.hCust = 0;
    this.holding = false; this.holdT = 0; this.holdExpect = 0.5; this.whine = null;
    this.snipAt = -99; this.snipGrade = ''; this.fumbleAt = -99;
    this.grad = null; this.gradH = 0;
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat, section, index) {
    const cust = { start: cueBeat - 0.5, end: playBeat + 4, tufts: p.length + 2, hair: HAIR[index % HAIR.length],
      skin: SKIN[(index * 7 + 2) % SKIN.length], seed: index, cut: 0 };
    this.custs.push(cust);
    p.forEach(([a, b], k) => {
      const hold = { p: playBeat + a, r: playBeat + b, cust, tuft: k, snipped: false, snipT: 0 };
      this.demos.push(this.cue(cueBeat + a, 'demo', { end: cueBeat + b }));
      this.cue(cueBeat + b, 'demoSnip');
      const off = a % 1 || b % 1;
      hold.pressNote = this.note(playBeat + a, 'press', off ? 'offbeat' : 'press', { hold });
      hold.releaseNote = this.note(playBeat + b, 'release', off ? 'offbeat' : 'release', { hold });
      this.holds.push(hold);
    });
  }

  sortEvents() { super.sortEvents(); this.demos.sort((a, b) => a.beat - b.beat); }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        if (this.info(bar).role === 'rest') return P_FILL;
        return bar >= 11 ? P_MAIN2 : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    const a = this.audio;
    if (c.type === 'demo') {
      const end = this.cond.beatToTime(c.end);
      const w = a.whine(t, end - t, 0.12, 'sfx', -0.5, 1.4);
      w.stop(end);
    } else if (c.type === 'demoSnip') snip(a, t, 0.55, -0.5);
  }

  // Raw press/release drive the razor animation and the wind-up whine, hit or not.
  onRaw(kind, t, h) {
    const a = this.audio;
    if (kind === 'press') {
      if (this.holding) return;
      this.holding = true; this.holdT = t;
      // Expected hold length: from the matched press note to its release, so the whine's
      // pitch (and the ring) peak exactly on the snip — an extra audio cue.
      let expect = 0.5;
      if (h && h.note.hold) expect = this.cond.beatToTime(h.note.hold.r) - this.cond.beatToTime(h.note.hold.p);
      else { const nx = this.nextRelease(t); if (nx) expect = Math.max(0.15, nx.time - t); }
      this.holdExpect = expect;
      if (this.whine) this.whine.stop(a.time);
      this.whine = a.whine(a.time, expect, 0.22, 'sfx', 0.35, 1);
    } else {
      if (!this.holding) return;
      this.holding = false;
      if (this.whine) { this.whine.stop(a.time); this.whine = null; }
      if (!h) { // released at a bad time: fumble
        this.fumbleAt = t;
        a.tone(a.time, 90, 0.08, 0.2, BUZZ, 'sfx', 0.3);
        this.fx.burst(BOT_X - 120, BOT_Y + 10, 6, '#ffd23f', 260, SHAPE_SPARK, 4, 0.35, 300);
      }
    }
  }

  nextRelease(t) {
    for (const h of this.holds) if (!h.releaseNote.result && h.releaseNote.time > t - 0.1) return h.releaseNote;
    return null;
  }

  onHit(n, grade, err, t) {
    const a = this.audio, now = a.time;
    if (n.kind === 'press') {
      a.blip(now, 600, 900, 0.05, 0.12, 'square');
      this.hitFx(grade, err, BOT_X, BOT_Y - 150, PAL.neon2);
      return;
    }
    snip(a, now, 1, 0.3);
    if (grade === 'perfect') this.perfectTing(now);
    const hold = n.hold;
    hold.snipped = true; hold.snipT = t; hold.cust.cut++;
    this.snipAt = t; this.snipGrade = grade;
    this.hitFx(grade, err, BOT_X, BOT_Y - 150, PAL.neon2);
    this.snipHold = hold;
    tuftPos(hold.cust, hold.tuft, TUFT);
    this.fx.burst(CUST_X + TUFT.x, CUST_Y + TUFT.y, grade === 'perfect' ? 14 : 8, hold.cust.hair, 300, SHAPE_CONFETTI, 6, 0.9, 500);
    this.fx.kick(4);
  }

  onMiss(n) {
    const a = this.audio;
    a.thud(a.time, 0.7);
    this.fx.pop('Miss', '', BOT_X, BOT_Y - 150, '#ff5d5d', 30);
    this.fx.kick(5);
  }

  onStray() { /* handled in onRaw */ }

  onPause() {
    this.holding = false;
    if (this.whine) { this.whine.stop(this.audio.time); this.whine = null; }
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    drawSalon(ctx, hw, hh, beat, t);

    // customer for the current phrase (slides in from the left, out to the right)
    this.hCust = Math.max(0, this.seekStart(beat));
    const cust = this.custs[this.hCust];
    if (cust) {
      let x = CUST_X;
      const inK = clamp((beat - cust.start) / 0.5, 0, 1);
      const outK = clamp((beat - cust.end) / 0.5, 0, 1);
      x = lerp(-hw - 160, CUST_X, easeOut(inK)) + outK * outK * (hw + 300);
      drawCustomer(ctx, x, CUST_Y, cust, this.holds, beat, t, pulse(beat, 6));
    }

    // the demo drone
    this.hDemo = this.seek(this.demos, beat, this.hDemo);
    const dm = this.demos[this.hDemo];
    let dSpin = 0, dSnip = 0;
    if (dm) {
      if (beat < dm.end) dSpin = clamp((beat - dm.beat) / (dm.end - dm.beat), 0, 1);
      else dSnip = clamp(1 - (beat - dm.end) / 0.4, 0, 1);
    }
    drawDrone(ctx, DRONE_X, DRONE_Y + Math.sin(beat * Math.PI) * 6, dSpin, dSnip, beat);

    // me — the rocket barber
    const spb = this.cond.spbAt(beat);
    const charge = this.holding ? clamp((t - this.holdT) / this.holdExpect, 0, 1.15) : 0;
    const sinceSnip = (t - this.snipAt) / spb;
    const lunge = sinceSnip >= 0 && sinceSnip < 0.5 ? action(sinceSnip, 0.01, 0.5) : 0;
    const fumble = clamp(1 - (t - this.fumbleAt) / (spb * 0.8), 0, 1);
    // the snip lunges the razor head onto the exact tuft being cut
    let tx = NaN, ty = NaN;
    if (this.snipHold) { tuftPos(this.snipHold.cust, this.snipHold.tuft, TUFT); tx = CUST_X + TUFT.x; ty = CUST_Y + TUFT.y; }
    drawBarber(ctx, BOT_X, BOT_Y + Math.sin(beat * Math.PI * 0.5) * 8, this.holding, charge, lunge, fumble,
      sinceSnip < 1 && this.snipGrade === 'perfect', blinkAt(t, 8), beat, t, true, tx, ty);
  }

  seekStart(beat) {
    const c = this.custs;
    let i = this.hCust;
    while (i > 0 && c[i].start > beat) i--;
    while (i + 1 < c.length && c[i + 1].start <= beat) i++;
    return i;
  }

  static drawMascot(ctx, x, y, s, beat, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 0.82, s * 0.82);
    const f = beat - Math.floor(beat);
    drawBarber(ctx, 0, -108 + Math.sin(beat * Math.PI) * 6, f < 0.6, f < 0.6 ? f / 0.6 : 0, f >= 0.6 ? 1 - (f - 0.6) / 0.4 : 0, 0, false, blinkAt(t, 8), beat, t, false);
    ctx.restore();
  }

  /** Stage-card poster: a fresh customer, the razor winding up. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#2c4a8a', '#3a5ca3', '#3ef3ff');
    ctx.translate(w / 2, h * 0.5); ctx.scale(h / 330, h / 330);
    for (let i = -6; i < 6; i++) { ctx.fillStyle = (i & 1) ? PAL.tileA : PAL.tileB; ctx.fillRect(i * 50, 110, 50, 60); }
    ctx.fillStyle = INK; ctx.fillRect(-300, 108, 600, 4);
    const cust = { tufts: 4, hair: HAIR[0], skin: SKIN[2], seed: 1, cut: 0 };
    drawCustomer(ctx, -90, 110, cust, NONE, 0, 0, 0);
    drawBarber(ctx, 130, -40, true, 0.75, 0, 0, false, 0, 0, 0);
    ctx.restore();
  }
}

const NONE = [];

function snip(a, t, vol, pan) {
  a.noise(t, 0.025, 0.45 * vol, 'highpass', 6000, 1, 'sfx', pan);
  a.noise(t + 0.045, 0.03, 0.55 * vol, 'highpass', 5000, 1, 'sfx', pan);
  a.tone(t + 0.045, 3200, 0.01, 0.12 * vol, METAL, 'sfx', pan);
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function fat(ctx, w, color) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = w + 8; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}

/** A barbershop on a space station: checker floor, porthole, barber pole, lamp. */
function drawSalon(ctx, hw, hh, beat, t) {
  ctx.fillStyle = PAL.wall; ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
  ctx.fillStyle = PAL.wainscot; ctx.fillRect(-hw, 40, hw * 2, CUST_Y);
  ctx.fillStyle = INK; ctx.fillRect(-hw, 36, hw * 2, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = -hw - ((hw + 1000) % 70); x < hw; x += 70) ctx.fillRect(x, 44, 4, CUST_Y);
  // porthole with stars and a little cratered moon drifting by
  const px = 110, py = -170, pr = 76;
  circle(ctx, px, py, pr); ctx.fillStyle = PAL.space; ctx.fill();
  ctx.save(); circle(ctx, px, py, pr); ctx.clip();
  ctx.fillStyle = PAL.star;
  for (let i = 0; i < 24; i++) {
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * (0.6 + hash(i + 3)) + i));
    ctx.fillRect(px - pr + hash(i) * pr * 2, py - pr + hash(i + 40) * pr * 2, 2.5, 2.5);
  }
  ctx.globalAlpha = 1;
  const mx = px - 30 + ((t * 4) % 160) - 40;
  circle(ctx, mx, py + 10, 22); inked(ctx, PAL.moon, 3.5);
  ctx.fillStyle = 'rgba(42,22,54,0.18)'; circle(ctx, mx - 7, py + 4, 5); ctx.fill(); circle(ctx, mx + 8, py + 16, 4); ctx.fill();
  ctx.restore();
  circle(ctx, px, py, pr + 6); ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.stroke();
  ctx.strokeStyle = PAL.chrome; ctx.lineWidth = 13; ctx.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.2832; circle(ctx, px + Math.cos(a) * (pr + 6), py + Math.sin(a) * (pr + 6), 3); ctx.fillStyle = INK; ctx.fill(); }
  // hanging lamp over the chair, swinging gently on the beat
  ctx.save(); ctx.translate(CUST_X, -hh); ctx.rotate(Math.sin(beat * Math.PI * 0.5) * 0.05);
  const len = Math.max(20, hh - 230); // the lamp always hangs at y = -230, just above the tallest hairdo
  ctx.fillStyle = INK; ctx.fillRect(-1.5, 0, 3, len);
  ctx.globalAlpha = 0.18 + 0.12 * pulse(beat, 4); ctx.fillStyle = PAL.lamp;
  ctx.beginPath(); ctx.moveTo(-24, len + 20); ctx.lineTo(24, len + 20); ctx.lineTo(120, len + 330); ctx.lineTo(-120, len + 330); ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.beginPath(); ctx.moveTo(-26, len + 22); ctx.quadraticCurveTo(0, len - 8, 26, len + 22); ctx.closePath(); inked(ctx, PAL.seat, 3.5);
  circle(ctx, 0, len + 24, 7); inked(ctx, PAL.lamp, 3);
  ctx.restore();
  // the barber pole
  const bx = -Math.min(hw - 40, 320), by = -40;
  ctx.save(); ctx.translate(bx, by);
  roundRect(ctx, -16, -98, 32, 196, 12); ctx.fillStyle = '#ffffff'; ctx.fill();
  ctx.save(); roundRect(ctx, -16, -98, 32, 196, 12); ctx.clip();
  ctx.fillStyle = PAL.pole;
  const off = (beat * 30) % 40;
  for (let y = -150; y < 150; y += 40) {
    ctx.beginPath(); ctx.moveTo(-16, y + off); ctx.lineTo(16, y + off - 22); ctx.lineTo(16, y + off - 9); ctx.lineTo(-16, y + off + 13); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  roundRect(ctx, -16, -98, 32, 196, 12); line(ctx, 4);
  roundRect(ctx, -22, -112, 44, 18, 7); inked(ctx, PAL.chrome, 3.5);
  roundRect(ctx, -22, 94, 44, 18, 7); inked(ctx, PAL.chrome, 3.5);
  ctx.restore();
  // checkerboard floor
  const fy = CUST_Y + 40;
  for (let row = 0; fy + row * 46 < hh; row++) {
    for (let x = -hw - 60 + (row & 1) * 46; x < hw + 46; x += 92) {
      ctx.fillStyle = PAL.tileA; ctx.fillRect(x, fy + row * 46, 46, 46);
      ctx.fillStyle = PAL.tileB; ctx.fillRect(x + 46, fy + row * 46, 46, 46);
    }
  }
  ctx.fillStyle = INK; ctx.fillRect(-hw, fy - 2, hw * 2, 4);
}

function drawCustomer(ctx, x, y, cust, holds, beat, t, bob) {
  ctx.save(); ctx.translate(x, y);
  // barber chair
  roundRect(ctx, -10, -24, 20, 66, 5); inked(ctx, PAL.chrome, 3.5);
  ctx.beginPath(); ctx.ellipse(0, 42, 56, 9, 0, 0, 6.2832); inked(ctx, PAL.chrome, 3.5);
  roundRect(ctx, -80, -154, 42, 112, 16); inked(ctx, PAL.seat, 4);
  roundRect(ctx, -72, -62, 144, 46, 18); inked(ctx, PAL.seat, 4);
  roundRect(ctx, -88, -70, 32, 12, 5); inked(ctx, PAL.chair, 3);
  roundRect(ctx, 56, -70, 32, 12, 5); inked(ctx, PAL.chair, 3);
  const sq = bob * 0.04;
  ctx.save(); ctx.scale(1 + sq, 1 - sq);
  // cape
  ctx.beginPath(); ctx.moveTo(-58, -52); ctx.quadraticCurveTo(0, -152, 58, -52); ctx.closePath(); inked(ctx, '#ffffff', 4);
  ctx.strokeStyle = 'rgba(42,22,54,0.2)'; ctx.lineWidth = 3;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 20, -60); ctx.lineTo(i * 12, -100); ctx.stroke(); }
  // wild hair: one tuft per hold in the phrase, plus two that are just for show (behind the head)
  const hx = 4, hy = -150;
  for (let k = 0; k < cust.tufts; k++) {
    let gone = 0;
    for (let i = 0; i < holds.length; i++) {
      const h = holds[i];
      if (h.cust === cust && h.tuft === k && h.snipped) gone = 1;
    }
    if (gone) continue;
    const a = -1.2 + (k / Math.max(1, cust.tufts - 1)) * 2.4 + Math.sin(beat * Math.PI + k) * 0.06;
    const tx = hx + Math.sin(a) * 30, ty = hy - 26 - Math.cos(a) * 6;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(a * 0.7);
    ctx.beginPath(); ctx.moveTo(-16, 10);
    ctx.bezierCurveTo(-26, -40, 10, -60, 4 + Math.sin(beat * 3 + k) * 4, -96 - hash(cust.seed * 9 + k) * 30);
    ctx.bezierCurveTo(20, -50, 20, -20, 16, 10); ctx.closePath();
    inked(ctx, cust.hair, 4);
    ctx.restore();
  }
  // head: one of the station's bean folk
  oval(ctx, hx, hy, 42, 40); inked(ctx, cust.skin);
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; oval(ctx, hx - 22, hy - 18, 4, 7, -0.5); ctx.fill();
  const nervous = cust.cut === 0;
  eyes(ctx, hx + 4, hy - 2, 13, 7, 1, 0, cust.cut > 0);
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath();
  if (nervous) { ctx.moveTo(hx - 6, hy + 20); ctx.quadraticCurveTo(hx + 2, hy + 16, hx + 10, hy + 20); }
  else ctx.arc(hx + 2, hy + 12, 10, 0.2, Math.PI - 0.2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,111,145,0.5)'; oval(ctx, hx - 22, hy + 12, 7, 4); ctx.fill(); oval(ctx, hx + 30, hy + 12, 7, 4); ctx.fill();
  ctx.restore();
  ctx.restore();
  void t;
}

function drawDrone(ctx, x, y, spin, snipK, beat) {
  ctx.save(); ctx.translate(x, y);
  // propeller
  const pa = beat * 40;
  ctx.beginPath(); ctx.moveTo(Math.cos(pa) * -36, -48); ctx.lineTo(Math.cos(pa) * 36, -48); fat(ctx, 4, PAL.chrome);
  roundRect(ctx, -4, -50, 8, 18, 3); inked(ctx, PAL.chrome, 3);
  // arm holding the demo razor
  ctx.save(); ctx.translate(22, 14); ctx.rotate(0.35 - spin * 0.45 + snipK * 0.8);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0); fat(ctx, 7, PAL.chrome);
  ctx.translate(30, 0); ctx.scale(0.62, 0.62);
  drawRazor(ctx, spin, beat);
  ctx.restore();
  // body + visor with the cast's bean eyes
  circle(ctx, 0, 0, 33); inked(ctx, PAL.drone);
  roundRect(ctx, -23, -15, 46, 24, 11); inked(ctx, PAL.visor, 3);
  eyes(ctx, 0, -3, 9, 5, 0.6, 0, snipK > 0, PAL.eye);
  ctx.restore();
  if (spin > 0) {
    circle(ctx, x, y, 50); ctx.strokeStyle = 'rgba(42,22,54,0.35)'; ctx.lineWidth = 7; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 50, -Math.PI / 2, -Math.PI / 2 + spin * TAU); ctx.strokeStyle = PAL.neon2; ctx.lineWidth = 5; ctx.stroke();
  }
  if (snipK > 0) {
    ctx.globalAlpha = snipK;
    drawLetters(ctx, 'SNIP!', x + 66, y - 44 - (1 - snipK) * 14, 18, SNIP_LT);
    ctx.globalAlpha = 1;
  }
}
const SNIP_LT = { fill: '#3ef3ff', middle: true, align: 'center', outline: 1.1, shadow: 0.7 };

/** Clippers: a handle and a blade head whose teeth blur faster as it charges. */
function drawRazor(ctx, charge, beat) {
  if (charge > 0) {
    ctx.globalAlpha = 0.25 + charge * 0.4; ctx.fillStyle = PAL.neon2;
    circle(ctx, 86, 0, 18 + charge * 12); ctx.fill(); ctx.globalAlpha = 1;
  }
  roundRect(ctx, -8, -8, 70, 16, 7); inked(ctx, PAL.chrome, 3.5);
  roundRect(ctx, 56, -22, 26, 44, 6); inked(ctx, PAL.razor, 3.5);
  const sh = charge > 0 ? Math.sin(beat * 160) * 3 * charge : 0;
  for (let i = 0; i < 5; i++) { roundRect(ctx, 82, -20 + i * 9 + sh, 10, 5, 2); inked(ctx, '#ffffff', 2); }
}

function drawBarber(ctx, x, y, holding, charge, lunge, fumble, happy, blink, beat, t, ring = true, tx = NaN, ty = NaN) {
  ctx.save();
  // Wind-up leans back. The snip leans in a little and the telescopic arm shoots out so the
  // razor head lands exactly on the target tuft (or just jabs forward with no target).
  const aim = !holding && tx === tx && lunge > 0;
  let bx = x, by = y;
  if (holding) { ctx.translate(x + charge * 22, y); ctx.rotate(charge * 0.12); }
  else if (aim) { bx = x - 36 * lunge; by = y + (ty + 30 - y) * 0.3 * lunge; ctx.translate(bx, by); }
  else { ctx.translate(x - lunge * 70, y); ctx.rotate(-lunge * 0.18); }
  // rocket flame
  const fl = 0.6 + (holding ? charge * 0.8 : 0) + Math.sin(t * 40) * 0.12;
  ctx.beginPath(); ctx.moveTo(-20, 84); ctx.quadraticCurveTo(0, 84 + 80 * fl, 20, 84); ctx.closePath(); inked(ctx, PAL.flame2, 3.5);
  ctx.beginPath(); ctx.moveTo(-11, 84); ctx.quadraticCurveTo(0, 84 + 46 * fl, 11, 84); ctx.closePath(); ctx.fillStyle = PAL.flame; ctx.fill();
  roundRect(ctx, -24, 64, 48, 24, 8); inked(ctx, PAL.chrome, 4);
  // body
  const sq = holding ? charge * 0.08 : -lunge * 0.06;
  ctx.save(); ctx.scale(1 + sq, 1 - sq);
  oval(ctx, 0, 8, 54, 62); inked(ctx, PAL.bot);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; oval(ctx, -26, -18, 6, 12, -0.4); ctx.fill();
  roundRect(ctx, -30, 10, 60, 48, 12); inked(ctx, '#ffffff', 3);
  ctx.fillStyle = '#ff5fa2'; ctx.fillRect(-28, 12, 56, 6);
  // head dome
  ctx.beginPath(); ctx.moveTo(0, -112); ctx.lineTo(0, -126); line(ctx, 4);
  circle(ctx, 0, -128, 7); inked(ctx, '#ff5fa2', 3);
  circle(ctx, 0, -70, 42); inked(ctx, PAL.chrome);
  roundRect(ctx, -34, -88, 68, 34, 15); inked(ctx, PAL.visor, 3.5);
  if (fumble > 0.1) {
    ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.moveTo(s * 13 - 6, -78); ctx.lineTo(s * 13 + 6, -66); ctx.moveTo(s * 13 + 6, -78); ctx.lineTo(s * 13 - 6, -66); ctx.stroke(); }
  } else {
    eyes(ctx, -charge * 3, -71, 13, 7, -0.7, blink, happy, PAL.eye);
  }
  ctx.restore();
  // arm + razor reaching toward the customer (to the left)
  ctx.save(); ctx.translate(-40, 10);
  let A = Math.PI + (holding ? -0.5 - charge * 0.5 : -0.2 + lunge * 0.4), L = 50, extra = 0.4;
  if (aim) {
    // aim from the shoulder at the tuft; the razor head's centre sits 69 past the hand
    const dx = tx - bx + 40, dy = ty - by - 10;
    let A1 = Math.atan2(dy, dx);
    const A0 = Math.PI - 0.2;
    while (A1 - A0 > Math.PI) A1 -= TAU;
    while (A1 - A0 < -Math.PI) A1 += TAU;
    A = lerp(A0, A1, lunge); L = lerp(50, Math.max(30, Math.hypot(dx, dy) - 69), lunge); extra = lerp(0.4, 0, lunge);
  }
  ctx.rotate(A);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(L, 0); fat(ctx, 11, PAL.chrome);
  if (L > 56) { ctx.fillStyle = INK; for (let k = 26; k < L - 8; k += 22) ctx.fillRect(k, -7, 2.5, 14); } // telescope joints
  ctx.translate(L, 0); ctx.rotate(extra);
  drawRazor(ctx, holding ? Math.min(1, charge) : 0, beat);
  ctx.restore();
  ctx.restore();
  // charge ring: fills exactly on the snip beat
  if (holding && ring) {
    const k = Math.min(1, charge);
    circle(ctx, x, y - 10, 100); ctx.strokeStyle = 'rgba(42,22,54,0.45)'; ctx.lineWidth = 12; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y - 10, 100, -Math.PI / 2, -Math.PI / 2 + k * TAU);
    ctx.strokeStyle = k >= 0.97 ? PAL.razor : PAL.neon2; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.stroke();
  }
}

const TUFT = { x: 0, y: 0 };
/** Middle of tuft k on a customer, relative to the customer's origin (mirrors drawCustomer). */
function tuftPos(cust, k, out) {
  const a = -1.2 + (k / Math.max(1, cust.tufts - 1)) * 2.4;
  const bx = 4 + Math.sin(a) * 30, by = -150 - 26 - Math.cos(a) * 6;
  const r = a * 0.7, c = Math.cos(r), s = Math.sin(r);
  out.x = bx + 5 * c + 45 * s; out.y = by + 5 * s - 45 * c;
  return out;
}
// ─── Music: E minor space-lounge groove ────────────────────────────────────────────────────
const CHORDS = [
  { root: 40, tones: [64, 67, 71] },
  { root: 36, tones: [64, 67, 72] },
  { root: 38, tones: [62, 66, 69] },
  { root: 35, tones: [62, 66, 71] },
];
const INST = {
  bass: { type: 'sawtooth', a: 0.004, r: 0.08, sus: 0.6, cutoff: 520, fenv: 2.4, fdecay: 0.1, q: 4 },
  bassVol: 0.22,
  pad: { type: 'sawtooth', a: 0.25, r: 0.6, sus: 0.85, cutoff: 1300, detune: 12 },
  padVol: 0.03,
  arp: { type: 'square', a: 0.002, r: 0.08, sus: 0.3, cutoff: 2600 },
  arpVol: 0.04,
  kit: { kick: 0.95, snare: 0.6, hat: 0.4 },
};
const EIGHTHS = [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]];
const ARP = [[0, 0, 1, 1], [2, 1, 1, 1], [4, 2, 1, 1], [6, 1, 1, 1], [8, 0, 1, 2], [10, 2, 1, 1], [12, 1, 1, 1], [14, 2, 1, 1]];
const P_MAIN = pattern({
  kick: 'x.......x.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.',
  bass: EIGHTHS, pad: [[0, 16]], arp: ARP,
});
const P_MAIN2 = pattern({
  kick: 'x.......x.x.....', snare: '....X.......X..o', hat: 'xxx.xxx.xxx.xxx.',
  bass: EIGHTHS, pad: [[0, 16]], arp: [[0, 0, 1, 1], [1, 1, 1, 1], [2, 2, 1, 1], [3, 1, 1, 1], [4, 0, 1, 2], [6, 2, 1, 1], [8, 1, 1, 1], [9, 0, 1, 1], [10, 2, 1, 1], [12, 1, 1, 2], [14, 2, 1, 1]],
});
const P_FILL = pattern({
  kick: 'x.......x.......', snare: '....X...x.x.XxXX', hat: 'x.x.x.x.',
  bass: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 7, 4], [12, 10, 4]], pad: [[0, 16]],
});
const P_COUNT = pattern({ kick: 'x.......x.......', hat: 'x.x.x.x.x.x.x.x.', pad: [[0, 16]] });
const P_OUTRO = pattern({ kick: 'x...............', crash: 'x...............', bass: [[0, 0, 12]], pad: [[0, 14]] });

const METAL = { type: 'triangle', a: 0.001, r: 0.15, sus: 0.3 };
const BUZZ = { type: 'sawtooth', a: 0.003, r: 0.06, sus: 0.8, cutoff: 900 };
void SHAPE_DOT;
