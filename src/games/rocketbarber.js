// Stage 5 — Rocket Barber (104 BPM). The hold-and-release stage.
// The little drone demonstrates first: its razor whirs up when the hold starts and goes
// "snip!" when it ends. Next bar it's your turn: PRESS and HOLD to wind up the razor
// (the ring fills and the whine rises toward the snip), RELEASE on the beat to snip.
// Both the press and the release are judged.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_CONFETTI, SHAPE_SPARK, SHAPE_DOT } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, vgrad, clamp, lerp, roundRect, shadow, hash, easeOut, TAU } from '../gfx.js';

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
  bgTop: '#090a24', bgBot: '#2b1458', star: '#ffffff', neon: '#ff4fd8', neon2: '#3ef3ff', floor: '#1b1640',
  floorLine: '#3b2f7a', chair: '#c9d3e6', chairDark: '#7d88a6', seat: '#ff4f6d', bot: '#3ec9c0', botDark: '#23877f',
  chrome: '#dfe7f5', visor: '#14122e', eye: '#7dfff2', flame: '#ffb13b', flame2: '#ff5f3b', razor: '#ffd23f',
  drone: '#ff9a3c', droneDark: '#c96a1a', ink: '#1a1022', planet: '#8c5cff', ring: '#ffd23f',
};
const HAIR = ['#ff5fa2', '#3ee0b5', '#ffd23f', '#8c5cff', '#5cc8ff', '#ff8c42'];
const SKIN = ['#9be07a', '#b9a6ff', '#7fd6ff', '#ffb37a', '#f7a8d8', '#c3e86b'];

const CUST_X = -70, CUST_Y = 150, BOT_X = 170, BOT_Y = 0, DRONE_X = -250, DRONE_Y = -170;

export class RocketBarber extends Minigame {
  static meta = {
    id: 'barber', title: 'Rocket Barber', bpm: 104, hint: 'Hold… and release to snip!', blurb: 'Hold & release',
    color: '#3ef3ff', mechanic: 'hold',
  };

  static comments = {
    superb: ['Galaxy-class haircuts. Customers are queueing from three moons away.', 'Snip-snap precision. Five stars, intergalactically.'],
    flawless: 'Every press, every release, spot on. The razor hums your name.',
    ok: ['Some uneven fringes, but nobody asked for a refund.', 'Decent trims! A couple of aliens left looking surprised.'],
    tryagain: ['Several customers left with half a haircut.', 'Watch the drone: when it starts whirring, press; when it snips, let go.'],
    tags: {
      release: 'Your releases wandered. Let go exactly when the ring is full.',
      press: 'Your presses were off. Start holding right when the drone starts whirring.',
      offbeat: 'The off-beat holds tripped you. Some start or end on the "and".',
    },
    rush: 'You were jumping the gun. Wait for the beat.',
    drag: 'You were a little late. Lean into the beat.',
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
    const hx = CUST_X + 10, hy = CUST_Y - 230;
    this.fx.burst(hx, hy, grade === 'perfect' ? 14 : 8, hold.cust.hair, 300, SHAPE_CONFETTI, 6, 0.9, 500);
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
    if (this.gradH !== hh) { this.grad = vgrad(ctx, -hh, CUST_Y + 40, [0, PAL.bgTop, 1, PAL.bgBot]); this.gradH = hh; }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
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
    drawBarber(ctx, BOT_X, BOT_Y + Math.sin(beat * Math.PI * 0.5) * 8, this.holding, charge, lunge, fumble,
      sinceSnip < 1 && this.snipGrade === 'perfect', blinkAt(t, 8), beat, t);
  }

  seekStart(beat) {
    const c = this.custs;
    let i = this.hCust;
    while (i > 0 && c[i].start > beat) i--;
    while (i + 1 < c.length && c[i + 1].start <= beat) i++;
    return i;
  }

  static drawMascot(ctx, x, y, s, beat, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 0.62, s * 0.62);
    const f = beat - Math.floor(beat);
    drawBarber(ctx, 0, -150 + Math.sin(beat * Math.PI) * 6, f < 0.6, f < 0.6 ? f / 0.6 : 0, f >= 0.6 ? 1 - (f - 0.6) / 0.4 : 0, 0, false, blinkAt(t, 8), beat, t);
    ctx.restore();
  }

  static drawThumb(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = vgrad(ctx, 0, h, [0, PAL.bgTop, 1, PAL.bgBot]); ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h * 0.5); ctx.scale(h / 520, h / 520);
    drawSalon(ctx, 480, 260, 0, 0);
    const cust = { tufts: 4, hair: HAIR[0], skin: SKIN[2], seed: 1, cut: 0 };
    drawCustomer(ctx, CUST_X, CUST_Y, cust, [], 0, 0, 0);
    drawDrone(ctx, DRONE_X, DRONE_Y, 0.6, 0, 0);
    drawBarber(ctx, BOT_X, BOT_Y, true, 0.7, 0, 0, false, 0, 0, 0);
    ctx.restore();
  }
}

function snip(a, t, vol, pan) {
  a.noise(t, 0.025, 0.45 * vol, 'highpass', 6000, 1, 'sfx', pan);
  a.noise(t + 0.045, 0.03, 0.55 * vol, 'highpass', 5000, 1, 'sfx', pan);
  a.tone(t + 0.045, 3200, 0.01, 0.12 * vol, METAL, 'sfx', pan);
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawSalon(ctx, hw, hh, beat, t) {
  // stars
  ctx.fillStyle = PAL.star;
  for (let i = 0; i < 70; i++) {
    const x = (hash(i) * 2 - 1) * hw, y = -hh + hash(i + 70) * (hh + CUST_Y - 60);
    ctx.globalAlpha = 0.3 + 0.7 * Math.abs(Math.sin(t * (0.5 + hash(i + 3)) + i));
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;
  // planet through the big window
  ctx.fillStyle = PAL.planet; circle(ctx, 60, -190, 56); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; circle(ctx, 40, -206, 30); ctx.fill();
  ctx.strokeStyle = PAL.ring; ctx.lineWidth = 6; ctx.globalAlpha = 0.8;
  ctx.beginPath(); ctx.ellipse(60, -190, 96, 20, -0.3, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  // neon sign, flickering on the beat
  const on = 0.55 + 0.45 * pulse(beat, 5);
  ctx.save(); ctx.translate(-110, -262);
  ctx.globalAlpha = on;
  ctx.strokeStyle = PAL.neon; ctx.lineWidth = 4;
  roundRect(ctx, -90, -24, 180, 48, 12); ctx.stroke();
  ctx.fillStyle = PAL.neon;
  ctx.font = '900 26px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('BARBER', 0, 2);
  ctx.restore();
  // barber pole with spinning stripes
  const px = Math.min(hw - 40, 330);
  ctx.save(); ctx.translate(px, -40);
  ctx.fillStyle = PAL.chrome; roundRect(ctx, -18, -110, 36, 14, 6); ctx.fill(); roundRect(ctx, -18, 96, 36, 14, 6); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-14, -96, 28, 192);
  ctx.beginPath(); ctx.rect(-14, -96, 28, 192); ctx.clip();
  ctx.fillStyle = '#ff4f6d';
  const off = (beat * 30) % 40;
  for (let y = -140; y < 140; y += 40) {
    ctx.beginPath(); ctx.moveTo(-14, y + off); ctx.lineTo(14, y + off - 20); ctx.lineTo(14, y + off - 8); ctx.lineTo(-14, y + off + 12); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // floor
  ctx.fillStyle = PAL.floor; ctx.fillRect(-hw, CUST_Y + 40, hw * 2, hh);
  ctx.strokeStyle = PAL.floorLine; ctx.lineWidth = 2;
  for (let i = -12; i <= 12; i++) { ctx.beginPath(); ctx.moveTo(i * 40, CUST_Y + 40); ctx.lineTo(i * 140, hh); ctx.stroke(); }
  for (let y = CUST_Y + 60; y < hh; y += 30 + (y - CUST_Y) * 0.2) { ctx.beginPath(); ctx.moveTo(-hw, y); ctx.lineTo(hw, y); ctx.stroke(); }
}

function drawCustomer(ctx, x, y, cust, holds, beat, t, bob) {
  ctx.save(); ctx.translate(x, y);
  // chair
  ctx.fillStyle = PAL.chairDark; ctx.fillRect(-8, -20, 16, 60); roundRect(ctx, -50, 34, 100, 10, 5); ctx.fill();
  ctx.fillStyle = PAL.seat; roundRect(ctx, -70, -60, 140, 46, 18); ctx.fill(); roundRect(ctx, -76, -150, 40, 110, 16); ctx.fill();
  ctx.fillStyle = PAL.chair; roundRect(ctx, -84, -66, 30, 10, 5); ctx.fill(); roundRect(ctx, 54, -66, 30, 10, 5); ctx.fill();
  // body (cape)
  const sq = bob * 0.04;
  ctx.save(); ctx.scale(1 + sq, 1 - sq);
  ctx.fillStyle = '#eef2ff';
  ctx.beginPath(); ctx.moveTo(-56, -50); ctx.quadraticCurveTo(0, -150, 56, -50); ctx.closePath(); ctx.fill();
  // head
  const hx = 4, hy = -150;
  ctx.fillStyle = cust.skin; oval(ctx, hx, hy, 42, 40); ctx.fill();
  // antennae
  ctx.strokeStyle = cust.skin; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(hx - 24, hy - 30); ctx.lineTo(hx - 40, hy - 52); ctx.moveTo(hx + 30, hy - 28); ctx.lineTo(hx + 48, hy - 46); ctx.stroke();
  ctx.fillStyle = '#ffd23f'; circle(ctx, hx - 40, hy - 52, 5); ctx.fill(); circle(ctx, hx + 48, hy - 46, 5); ctx.fill();
  // three eyes, nervous glance at the razor
  const look = 0.8;
  for (let i = -1; i <= 1; i++) {
    ctx.fillStyle = '#ffffff'; circle(ctx, hx + i * 15, hy - 2 - (i === 0 ? 6 : 0), 8); ctx.fill();
    ctx.fillStyle = PAL.ink; circle(ctx, hx + i * 15 + look * 3, hy - 2 - (i === 0 ? 6 : 0), 4); ctx.fill();
  }
  const happy = cust.cut > 0;
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 3;
  ctx.beginPath();
  if (happy) ctx.arc(hx, hy + 14, 10, 0.2, Math.PI - 0.2); else { ctx.moveTo(hx - 8, hy + 22); ctx.lineTo(hx + 8, hy + 22); }
  ctx.stroke();
  // wild hair: one tuft per hold in the phrase, plus two that are just for show
  for (let k = 0; k < cust.tufts; k++) {
    let gone = 0;
    for (let i = 0; i < holds.length; i++) {
      const h = holds[i];
      if (h.cust === cust && h.tuft === k && h.snipped) gone = 1;
    }
    if (gone) continue;
    const a = -1.2 + (k / Math.max(1, cust.tufts - 1)) * 2.4 + Math.sin(beat * Math.PI + k) * 0.06;
    const tx = hx + Math.sin(a) * 30, ty = hy - 30 - Math.cos(a) * 6;
    ctx.save(); ctx.translate(tx, ty); ctx.rotate(a * 0.7);
    ctx.fillStyle = cust.hair;
    ctx.beginPath(); ctx.moveTo(-16, 8);
    ctx.bezierCurveTo(-26, -40, 10, -60, 4 + Math.sin(beat * 3 + k) * 4, -96 - hash(cust.seed * 9 + k) * 30);
    ctx.bezierCurveTo(20, -50, 20, -20, 16, 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
  void t;
}

function drawDrone(ctx, x, y, spin, snipK, beat) {
  ctx.save(); ctx.translate(x, y);
  // propeller
  ctx.strokeStyle = '#c9d3e6'; ctx.lineWidth = 4;
  const pa = beat * 40;
  ctx.beginPath(); ctx.moveTo(Math.cos(pa) * -34, -44); ctx.lineTo(Math.cos(pa) * 34, -44); ctx.stroke();
  ctx.fillStyle = '#c9d3e6'; ctx.fillRect(-3, -44, 6, 14);
  // body
  ctx.fillStyle = PAL.droneDark; circle(ctx, 0, 0, 34); ctx.fill();
  ctx.fillStyle = PAL.drone; circle(ctx, -2, -2, 31); ctx.fill();
  ctx.fillStyle = PAL.visor; roundRect(ctx, -22, -14, 44, 22, 10); ctx.fill();
  ctx.fillStyle = PAL.eye;
  const squint = snipK > 0 ? 0.3 : 1;
  oval(ctx, -9, -3, 5, 5 * squint); ctx.fill(); oval(ctx, 9, -3, 5, 5 * squint); ctx.fill();
  // demo razor with a charge ring
  ctx.translate(46, 18);
  ctx.rotate(-0.3 - spin * 0.4 + snipK * 0.7);
  drawRazor(ctx, spin, beat, 0.7);
  ctx.restore();
  if (spin > 0) {
    ctx.strokeStyle = PAL.neon2; ctx.lineWidth = 5; ctx.globalAlpha = 0.8;
    ctx.beginPath(); ctx.arc(x, y, 46, -Math.PI / 2, -Math.PI / 2 + spin * TAU); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (snipK > 0) {
    ctx.globalAlpha = snipK; ctx.fillStyle = '#ffffff';
    ctx.font = '900 22px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('snip!', x + 60, y - 40 - (1 - snipK) * 14);
    ctx.globalAlpha = 1;
  }
}

/** Clippers: a handle and a blade head whose teeth blur faster as it charges. */
function drawRazor(ctx, charge, beat, s) {
  ctx.save(); ctx.scale(s, s);
  ctx.fillStyle = PAL.chrome; roundRect(ctx, -8, -8, 70, 16, 7); ctx.fill();
  ctx.fillStyle = PAL.razor; roundRect(ctx, 56, -22, 26, 44, 6); ctx.fill();
  ctx.fillStyle = '#ffffff';
  const sh = charge > 0 ? Math.sin(beat * 160) * 3 * charge : 0;
  for (let i = 0; i < 5; i++) ctx.fillRect(82, -20 + i * 9 + sh, 9, 5);
  if (charge > 0) {
    ctx.globalAlpha = 0.3 + charge * 0.5; ctx.fillStyle = PAL.neon2;
    circle(ctx, 86, 0, 18 + charge * 10); ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawBarber(ctx, x, y, holding, charge, lunge, fumble, happy, blink, beat, t) {
  ctx.save();
  // wind-up leans back, the snip lunges at the hair
  const lean = holding ? -charge * 26 : lunge * 40 * 0.0 - lunge * 70;
  ctx.translate(x + (holding ? charge * 22 : lean), y);
  ctx.rotate(holding ? charge * 0.12 : -lunge * 0.18);
  // rocket flame
  const fl = 0.6 + (holding ? charge * 0.8 : 0) + Math.sin(t * 40) * 0.12;
  ctx.fillStyle = PAL.flame2;
  ctx.beginPath(); ctx.moveTo(-20, 84); ctx.quadraticCurveTo(0, 84 + 80 * fl, 20, 84); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.flame;
  ctx.beginPath(); ctx.moveTo(-12, 84); ctx.quadraticCurveTo(0, 84 + 50 * fl, 12, 84); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.chrome; roundRect(ctx, -24, 66, 48, 22, 8); ctx.fill();
  // body
  const sq = holding ? charge * 0.08 : -lunge * 0.06;
  ctx.save(); ctx.scale(1 + sq, 1 - sq);
  ctx.fillStyle = PAL.botDark; oval(ctx, 0, 10, 56, 64); ctx.fill();
  ctx.fillStyle = PAL.bot; oval(ctx, -3, 6, 52, 60); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)'; oval(ctx, -20, -20, 12, 20); ctx.fill();
  // apron
  ctx.fillStyle = '#ffffff'; roundRect(ctx, -30, 10, 60, 50, 12); ctx.fill();
  ctx.fillStyle = PAL.neon; ctx.fillRect(-30, 10, 60, 6);
  // head dome
  ctx.fillStyle = PAL.chrome; circle(ctx, 0, -70, 42); ctx.fill();
  ctx.fillStyle = PAL.visor; roundRect(ctx, -34, -86, 68, 32, 14); ctx.fill();
  if (fumble > 0.1) {
    ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 4;
    for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.moveTo(s * 14 - 6, -76); ctx.lineTo(s * 14 + 6, -64); ctx.moveTo(s * 14 + 6, -76); ctx.lineTo(s * 14 - 6, -64); ctx.stroke(); }
  } else if (happy) {
    ctx.strokeStyle = PAL.eye; ctx.lineWidth = 4;
    for (let s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * 14, -66, 7, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
  } else {
    ctx.fillStyle = PAL.eye;
    const e = 1 - clamp(blink, 0, 1) * 0.85;
    oval(ctx, -14 - charge * 3, -70, 7, 8 * e); ctx.fill(); oval(ctx, 14 - charge * 3, -70, 7, 8 * e); ctx.fill();
  }
  ctx.fillStyle = PAL.neon; circle(ctx, 0, -118, 6); ctx.fill();
  ctx.fillStyle = PAL.chrome; ctx.fillRect(-2, -114, 4, 8);
  ctx.restore();
  // arm + razor reaching toward the customer (to the left)
  ctx.save(); ctx.translate(-40, 10);
  const armA = Math.PI + (holding ? -0.5 - charge * 0.5 : -0.2 + lunge * 0.4);
  ctx.rotate(armA);
  ctx.strokeStyle = PAL.chrome; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(50, 0); ctx.stroke();
  ctx.translate(50, 0); ctx.rotate(0.4);
  drawRazor(ctx, holding ? Math.min(1, charge) : 0, beat, 1);
  ctx.restore();
  ctx.restore();
  // charge ring: fills exactly on the snip beat
  if (holding) {
    const k = Math.min(1, charge);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(x, y - 10, 100, 0, TAU); ctx.stroke();
    ctx.strokeStyle = k >= 0.97 ? PAL.razor : PAL.neon2;
    ctx.beginPath(); ctx.arc(x, y - 10, 100, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke();
  }
  void shadow; void eyes; void SHAPE_DOT;
}

// ─── Music: E minor synthwave ────────────────────────────────────────────────────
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
