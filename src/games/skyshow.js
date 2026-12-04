// Stage — Sky Show (100 BPM). The fuse-reading stage.
// On a rooftop at dusk, the chief launches fireworks. Every colour has its own fuse:
//   red popper = 1 beat, gold willow = 1.5 beats, blue comet = 2 beats.
// Straight launches become syncopated bursts. In the first bar the chief fires the whole
// show himself; next bar he launches the same rockets and you hit the plunger to burst
// each one at the top of its climb. The rising whistle stops exactly on the burst.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_DOT, SHAPE_STAR, SHAPE_SPARK } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, clamp, lerp, roundRect, easeOut, inked, line, INK, poster, hash, vgrad } from '../gfx.js';
import { drawLetters } from '../lettering.js';

const FUSE = { P: 1, W: 1.5, C: 2 };
const KIND = { P: 'popper', W: 'willow', C: 'comet' };

// ─── Chart: [burst beat within the bar, rocket]. Launch = burst − fuse. ─────────────
export const CHART = [
  [[1, 'P'], [2, 'P'], [3, 'P']],
  [[2, 'C'], [3, 'P']],
  [[1, 'P'], [3, 'C']],
  [[1.5, 'W'], [3, 'P']],
  REST,
  [[1.5, 'W'], [2.5, 'W'], [3.5, 'P']],
  [[1, 'P'], [2.5, 'W'], [3.5, 'C']],
  [[1.5, 'W'], [2, 'P'], [3.5, 'W']],
  REST,
  [[1, 'P'], [1.5, 'P'], [2, 'P'], [3, 'C']],
  [[2, 'C'], [2.5, 'W'], [3, 'P'], [3.5, 'P']],
  [[1.5, 'W'], [2, 'C'], [3, 'P'], [3.5, 'W']],
];

const PAL = {
  skyTop: '#1b1446', skyMid: '#5a2e7a', skyLow: '#ff8f6b', city: '#2e1d4a', city2: '#3c2760', window: '#ffd98a',
  roof: '#4a2d5e', roofTop: '#5e3a74', rail: '#8a7fc0', rack: '#8a5a3a', chief: '#ff9a3c', helmet: '#ffd23f',
  me: '#5cc8ff', box: '#c9573a', boxTop: '#e07a5f', handle: '#dfe7f5',
  popper: '#ff5d5d', willow: '#ffd23f', comet: '#5cc8ff',
};

const ROOF_Y = 150;
const RACK = { x: -262, y: ROOF_Y - 60 };
const CHIEF_X = -150, ME_X = 215;
const HEIGHT = { P: -20, W: -95, C: -175 };

/** Burst position: beat within the bar maps left → right across the sky. */
const burstX = (b) => -110 + (b / 3.5) * 290;

export class SkyShow extends Minigame {
  static meta = {
    id: 'sky', title: 'Sky Show', bpm: 100, hint: 'Burst each rocket at the top',
    blurb: 'Every colour, its own fuse', color: '#ff5d5d', mechanic: 'tap',
  };

  static comments = {
    superb: ['The whole city saw that.', 'Every rocket burst right at the top.'],
    flawless: 'Not one dud. The chief is speechless.',
    ok: ['A few duds, but the crowd still cheered.', 'A pretty sky, with a couple of fizzles.'],
    tryagain: ['More smoke than sparkle tonight.', 'Each colour has its own fuse. Burst it when the whistle stops.'],
    tags: {
      willow: 'The gold willows burst between the beats. Their fuse is a beat and a half.',
      comet: 'The blue comets fly for two whole beats. Wait for them.',
      popper: 'Even the quick red poppers slipped. One beat after launch, every time.',
    },
    rush: 'You burst them early. Let the whistle finish.',
    drag: 'You were late. Burst as the whistle stops.',
  };

  constructor(env, opts) {
    super(env, opts);
    this.rockets = [];   // { launch, burst, type, slot, note|null (null = the chief's demo) }
    this.launches = [];  // launch beats (chief animation)
    this.hLaunch = 0;
    this.pressAt = -99; this.pressGrade = '';
    this.grad = null; this.gradH = 0;
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat) {
    for (const [b, type] of p) {
      const fuse = FUSE[type];
      // demo: the chief launches and bursts it himself
      this.rockets.push({ launch: cueBeat + b - fuse, burst: cueBeat + b, type, slot: b, note: null });
      this.cue(cueBeat + b - fuse, 'launch', { kind: type, fuse });
      this.cue(cueBeat + b, 'burst', { kind: type });
      // your turn: same launch, you burst it
      const n = this.note(playBeat + b, 'press', KIND[type]);
      this.rockets.push({ launch: playBeat + b - fuse, burst: playBeat + b, type, slot: b, note: n });
      this.cue(playBeat + b - fuse, 'launch', { kind: type, fuse });
      this.launches.push(cueBeat + b - fuse, playBeat + b - fuse);
    }
  }

  sortEvents() {
    super.sortEvents();
    this.rockets.sort((a, b) => a.launch - b.launch);
    this.launches.sort((a, b) => a - b);
  }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        if (this.info(bar).role === 'rest') return P_FILL;
        return bar >= 9 ? P_MAIN2 : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    const a = this.audio;
    if (c.type === 'launch') {
      a.tom(t, 0.55, 'sfx', 90);
      a.noise(t, 0.18, 0.18, 'bandpass', 900, 1, 'sfx', -0.4, 3000);
      // the whistle rises for the whole fuse and stops on the burst
      const dur = this.cond.beatToTime(c.beat + c.fuse) - t;
      a.tone(t, WHISTLE_HZ[c.kind], dur, 0.07, { type: 'sine', a: 0.03, r: 0.02, sus: 1, glide: 2.2, glideT: dur, vib: 9, vibDepth: 0.01 }, 'sfx', -0.1);
    } else if (c.type === 'burst') {
      boom(a, t, c.kind, 0.55, -0.2);
    }
  }

  onHit(n, grade, err, t) {
    const a = this.audio, now = a.time;
    boom(a, now, n.tag === 'popper' ? 'P' : n.tag === 'willow' ? 'W' : 'C', 1, 0.15);
    if (grade === 'perfect') this.perfectTing(now);
    this.pressAt = t; this.pressGrade = grade;
    const r = this.rocketFor(n);
    if (r) this.bloom(r, grade);
    this.hitFx(grade, err, ME_X - 30, -40, PAL.handle);
  }

  bloom(r, grade) {
    const x = burstX(r.slot), y = HEIGHT[r.type], col = PAL[KIND[r.type]];
    const big = grade === 'perfect' ? 1 : 0.65;
    if (r.type === 'W') this.fx.burst(x, y, Math.round(26 * big), col, 240, SHAPE_DOT, 4, 1.5, 160, true);
    else if (r.type === 'C') { this.fx.burst(x, y, Math.round(30 * big), col, 360, SHAPE_SPARK, 5, 0.9, 40, true); this.fx.ring(x, y, '#ffffff', 20, 420, 6, 0.4); }
    else this.fx.burst(x, y, Math.round(18 * big), col, 260, SHAPE_STAR, 6, 0.7, 120);
    this.fx.flashScreen(0.07, col);
  }

  onMiss(n) {
    const a = this.audio;
    a.noise(a.time, 0.25, 0.25, 'lowpass', 600, 1, 'sfx', 0.1, 150); // pfft
    this.fx.pop('Dud', '', ME_X - 30, -40, '#ff5d5d', 30);
    const r = this.rocketFor(n);
    if (r) this.fx.burst(burstX(r.slot), HEIGHT[r.type], 6, '#8a7fc0', 60, SHAPE_DOT, 9, 0.8, -40);
  }

  onStray(kind, t) {
    this.pressAt = t; this.pressGrade = 'stray';
    this.audio.block(this.audio.time, 0.5, 'sfx', 0.6);
  }

  rocketFor(n) {
    for (const r of this.rockets) if (r.note === n) return r;
    return null;
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.gradH !== hh) { this.grad = vgrad(ctx, -hh, ROOF_Y, [0, PAL.skyTop, 0.6, PAL.skyMid, 1, PAL.skyLow]); this.gradH = hh; }
    ctx.fillStyle = this.grad; ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    drawSky(ctx, hw, hh, beat, t);
    // the chief's demo bursts happen in the sky too (drawn as fixed blooms that fade)
    const rk = this.rockets;
    for (let i = 0; i < rk.length; i++) {
      const r = rk[i];
      if (r.launch > beat + 0.1) break;
      const bx = burstX(r.slot), by = HEIGHT[r.type], col = PAL[KIND[r.type]];
      const n = r.note;
      const doneAt = n ? (n.result === 'perfect' || n.result === 'good' ? this.cond.timeToBeat(n.hitAt) : n.result === 'miss' ? r.burst + 0.15 : 1e9) : r.burst;
      if (beat < doneAt) {
        // in flight: rises fast, slows near the top (ease-out), sways a little
        const u = clamp((beat - r.launch) / (r.burst - r.launch), 0, 1.06);
        const x = lerp(RACK.x + 20, bx, u), y = lerp(RACK.y - 20, by, easeOut(Math.min(1, u)));
        drawRocket(ctx, x, y, col, u, beat);
      } else if (!n || n.result !== 'miss') {
        // burst: a bloom of the rocket's colour, fading over a beat (demo bursts here;
        // your bursts also spray particles from fx)
        const k = beat - doneAt;
        if (k < 1.2) drawBloom(ctx, bx, by, col, r.type, k);
      } else {
        // dud: it tumbles back down
        const k = beat - doneAt;
        if (k < 1.5) drawRocket(ctx, bx + k * 30, by + k * k * 160, '#8a7fc0', 1, beat, k * 6);
      }
    }
    drawRooftop(ctx, hw, hh);
    // the chief lights each launch
    this.hLaunch = this.seekNum(this.launches, beat + 0.2, this.hLaunch);
    const lb = this.hLaunch >= 0 ? this.launches[this.hLaunch] : -99;
    const bar = Math.floor(beat / 4);
    const role = beat < 0 ? 'count' : this.info(bar).role;
    drawChief(ctx, CHIEF_X, ROOF_Y, action(beat - lb, 0.2, 0.45), role === 'cue', blinkAt(t, 12), pulse(beat, 6));
    // you, at the plunger: the handle lifts as the next burst approaches, slams on input
    const spb = this.cond.spbAt(beat);
    const since = (t - this.pressAt) / spb;
    let push = since >= 0 && since < 0.4 ? 1 - since / 0.4 : 0;
    let lift = 0;
    const nx = this.judge.next();
    if (nx && nx.game === this) { const dn = nx.beat - beat; if (dn < 0.6 && dn > -0.1) lift = clamp(1 - dn / 0.6, 0, 1); }
    drawPlunger(ctx, ME_X, ROOF_Y, lift * (1 - push), push, since < 1 && this.pressGrade === 'perfect', blinkAt(t, 13), pulse(beat, 6));
  }

  seekNum(arr, beat, hint) {
    let i = hint < arr.length ? hint : arr.length - 1;
    while (i >= 0 && arr[i] > beat) i--;
    while (i + 1 < arr.length && arr[i + 1] <= beat) i++;
    return i;
  }

  static drawMascot(ctx, x, y, s, beat, t, bob) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 1.0, s * 1.0);
    const f = beat - Math.floor(beat);
    drawPlunger(ctx, 0, 0, f > 0.6 ? (f - 0.6) / 0.4 : 0, f < 0.3 ? 1 - f / 0.3 : 0, false, blinkAt(t, 13), bob, true);
    ctx.restore();
  }

  /** Stage-card poster: three blooms in three colours over the rooftop. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#3a2260', '#4a2d72', '#ffd23f');
    ctx.translate(w / 2, h * 0.62); ctx.scale(h / 330, h / 330);
    drawBloom(ctx, -150, -130, PAL.popper, 'P', 0.25);
    drawBloom(ctx, 0, -175, PAL.comet, 'C', 0.25);
    drawBloom(ctx, 150, -110, PAL.willow, 'W', 0.3);
    drawRocket(ctx, 60, -40, PAL.popper, 0.5, 0);
    ctx.fillStyle = PAL.roof; ctx.fillRect(-400, 60, 800, 200);
    ctx.fillStyle = INK; ctx.fillRect(-400, 58, 800, 4);
    drawChief(ctx, -150, 60, 0.6, true, 0, 0);
    drawPlunger(ctx, 150, 60, 0.6, 0, false, 0, 0);
    ctx.restore();
  }
}

const WHISTLE_HZ = { P: 900, W: 700, C: 560 };

function boom(a, t, type, vol, pan) {
  a.kick(t, 0.7 * vol, 'sfx', type === 'C' ? 0.7 : 0.9);
  a.noise(t, type === 'W' ? 0.6 : 0.25, 0.35 * vol, 'bandpass', 2600, 0.8, 'sfx', pan);
  if (type === 'W') for (let i = 0; i < 5; i++) a.noise(t + 0.08 + i * 0.07, 0.03, 0.12 * vol, 'highpass', 6000, 1, 'sfx', pan); // crackle
  if (type === 'C') a.chime(t, 88, 0.3 * vol, 'sfx', pan, 0.5);
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawSky(ctx, hw, hh, beat, t) {
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 50; i++) {
    ctx.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(t * 0.8 + i * 1.7));
    ctx.fillRect((hash(i + 300) * 2 - 1) * hw, -hh + hash(i + 400) * (hh - 40), 2, 2);
  }
  ctx.globalAlpha = 1;
  // two rows of city silhouettes with lit windows
  for (let layer = 0; layer < 2; layer++) {
    const base = ROOF_Y - 10 + layer * 6;
    ctx.fillStyle = layer ? PAL.city2 : PAL.city;
    for (let i = -12; i <= 12; i++) {
      const w = 60 + hash(i * 3 + layer) * 50, x = i * 80 + layer * 40 - 20;
      if (x + w < -hw || x > hw) continue;
      const ht = 70 + hash(i * 7 + layer * 13) * (layer ? 80 : 130);
      ctx.fillRect(x, base - ht, w, ht + 10);
      if (layer) {
        ctx.fillStyle = PAL.window;
        for (let wy = base - ht + 14; wy < base - 10; wy += 22) for (let wx = x + 10; wx < x + w - 10; wx += 18) {
          if (hash(wx * 0.37 + wy) > 0.55) ctx.fillRect(wx, wy, 7, 9);
        }
        ctx.fillStyle = PAL.city2;
      }
    }
  }
  void beat;
}

function drawRooftop(ctx, hw, hh) {
  ctx.fillStyle = PAL.roof; ctx.fillRect(-hw, ROOF_Y, hw * 2, hh);
  ctx.fillStyle = PAL.roofTop; ctx.fillRect(-hw, ROOF_Y, hw * 2, 12);
  // tar-paper seams, a skylight and a couple of vents so the roof reads as a roof
  ctx.fillStyle = 'rgba(42,22,54,0.25)';
  for (let y = ROOF_Y + 40; y < hh; y += 46) ctx.fillRect(-hw, y, hw * 2, 3);
  roundRect(ctx, -40, ROOF_Y + 34, 120, 44, 6); inked(ctx, '#6a5bb8', 4);
  ctx.fillStyle = 'rgba(255,217,138,0.5)'; ctx.fillRect(-32, ROOF_Y + 42, 48, 28); ctx.fillRect(24, ROOF_Y + 42, 48, 28);
  for (let s = -1; s <= 1; s += 2) {
    const vx = s * Math.min(hw - 50, 330);
    roundRect(ctx, vx - 18, ROOF_Y + 18, 36, 46, 5); inked(ctx, '#8a7fc0', 3.5);
    roundRect(ctx, vx - 24, ROOF_Y + 10, 48, 12, 4); inked(ctx, '#a99fe0', 3);
  }
  ctx.fillStyle = INK; ctx.fillRect(-hw, ROOF_Y - 2, hw * 2, 4);
  // railing
  ctx.strokeStyle = INK; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-hw, ROOF_Y - 36); ctx.lineTo(hw, ROOF_Y - 36); ctx.stroke();
  ctx.strokeStyle = PAL.rail; ctx.lineWidth = 3; ctx.stroke();
  for (let x = -hw - ((hw + 1000) % 46); x < hw; x += 46) { roundRect(ctx, x - 3, ROOF_Y - 36, 6, 36, 2); inked(ctx, PAL.rail, 2.5); }
  // launch rack: an A-frame with three tubes
  ctx.save(); ctx.translate(RACK.x, ROOF_Y);
  for (let k = -1; k <= 1; k++) {
    ctx.save(); ctx.translate(k * 22, -50); ctx.rotate(0.25 + k * 0.05);
    roundRect(ctx, -8, -36, 16, 56, 4); inked(ctx, k === 0 ? '#ff5d5d' : k < 0 ? '#5cc8ff' : '#ffd23f', 3.5);
    ctx.restore();
  }
  ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(-10, -60); ctx.lineTo(30, 0);
  ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.lineJoin = 'round'; ctx.stroke(); ctx.strokeStyle = PAL.rack; ctx.lineWidth = 5; ctx.stroke();
  ctx.restore();
}

function drawRocket(ctx, x, y, color, u, beat, spin = 0) {
  // spark trail
  ctx.fillStyle = '#ffd98a';
  for (let i = 1; i < 5; i++) {
    ctx.globalAlpha = (1 - i / 5) * 0.8 * (u < 1 ? 1 : 0.3);
    circle(ctx, x - i * 5, y + i * 9 + Math.sin(beat * 30 + i) * 2, 4 - i * 0.6); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(x, y); ctx.rotate(0.3 + spin);
  roundRect(ctx, -6, -14, 12, 26, 3); inked(ctx, color, 3);
  ctx.beginPath(); ctx.moveTo(-7, -13); ctx.lineTo(0, -26); ctx.lineTo(7, -13); ctx.closePath(); inked(ctx, '#fff4e0', 3);
  ctx.restore();
}

function drawBloom(ctx, x, y, color, type, k) {
  const r = (type === 'C' ? 74 : type === 'W' ? 62 : 46) * easeOut(clamp(k / 0.35, 0, 1));
  const fade = clamp(1 - (k - 0.4) / 0.8, 0, 1);
  ctx.globalAlpha = fade;
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  const rays = type === 'C' ? 16 : 12;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2;
    const droop = type === 'W' ? k * 26 * Math.abs(Math.cos(a)) : 0;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r + droop);
    ctx.stroke();
    circle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r + droop, 3.5); ctx.fillStyle = '#ffffff'; ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** The chief: a round bean in a hard hat with a long lighter wand. */
function drawChief(ctx, x, y, act, demo, blink, bob) {
  ctx.save(); ctx.translate(x, y);
  const sq = bob * 0.04 + Math.max(0, act) * 0.05;
  ctx.save(); ctx.scale(1 + sq, 1 - sq);
  oval(ctx, 0, -62, 46, 60); inked(ctx, PAL.chief);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; oval(ctx, -24, -96, 5, 9, -0.5); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -96, 42, Math.PI * 1.02, Math.PI * 1.98); ctx.closePath(); inked(ctx, PAL.helmet, 4);
  roundRect(ctx, -50, -100, 100, 10, 4); inked(ctx, PAL.helmet, 3.5);
  eyes(ctx, 6, -70, 13, 7, 1, blink, demo && act > 0.4);
  ctx.beginPath(); ctx.arc(8, -50, 8, 0.2, Math.PI - 0.2); line(ctx, 3.5);
  ctx.restore();
  // the lighter wand swings down to the rack on each launch
  const ang = -0.9 + Math.max(0, act) * 0.9 - Math.min(0, act) * 0.6;
  ctx.save(); ctx.translate(-36, -66); ctx.rotate(Math.PI + ang);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(30, 0);
  ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 20; ctx.stroke(); ctx.strokeStyle = PAL.chief; ctx.lineWidth = 12; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(82, 0); ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.stroke(); ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 4; ctx.stroke();
  circle(ctx, 84, 0, 6 + Math.max(0, act) * 4); inked(ctx, '#ffd23f', 2.5);
  ctx.restore();
  ctx.restore();
}

/** You: a kid in goggles beside the plunger box. lift raises the handle, push slams it. */
function drawPlunger(ctx, x, y, lift, push, happy, blink, bob, mascot) {
  ctx.save(); ctx.translate(x, y);
  const hy = -86 - lift * 34 + push * 26;          // handle height
  const ky = -52 + push * 8 - bob * 3;             // kid's body centre
  // the kid stands just right of the box, leaning on the handle
  ctx.beginPath(); ctx.ellipse(62, 0, 44, 30, 0, Math.PI, 0); ctx.closePath(); inked(ctx, '#3a8fd0');
  oval(ctx, 62, ky - 40, 42, 50); inked(ctx, PAL.me);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; oval(ctx, 42, ky - 70, 5, 8, -0.5); ctx.fill();
  roundRect(ctx, 22, ky - 74, 82, 20, 9); inked(ctx, '#3b2547', 3.5);  // goggle strap
  for (let s = 0; s < 2; s++) { circle(ctx, 48 + s * 28, ky - 64, 12); inked(ctx, '#fff4e0', 3.5); }
  eyes(ctx, 62, ky - 63, 14, 5.5, -0.8, blink, happy);
  ctx.beginPath(); ctx.arc(58, ky - 32, 8, 0.2, Math.PI - 0.2); line(ctx, 3.5);
  // the plunger rod and T-handle
  roundRect(ctx, -6, hy, 12, -40 - hy, 4); inked(ctx, PAL.handle, 3);
  roundRect(ctx, -32, hy - 10, 64, 14, 6); inked(ctx, PAL.handle, 3.5);
  // arms reach over to the handle
  for (let s = 0; s < 2; s++) {
    ctx.beginPath(); ctx.moveTo(40 + s * 8, ky - 8); ctx.lineTo(-6 + s * 26, hy - 3);
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 19; ctx.stroke(); ctx.strokeStyle = PAL.me; ctx.lineWidth = 11; ctx.stroke();
    circle(ctx, -6 + s * 26, hy - 3, 10); inked(ctx, PAL.me, 3.5);
  }
  // the box with BOOM on its side
  roundRect(ctx, -52, -44, 104, 44, 8); inked(ctx, PAL.box, 4.5);
  roundRect(ctx, -52, -50, 104, 12, 5); inked(ctx, PAL.boxTop, 3.5);
  drawLetters(ctx, 'BOOM', 0, -20, 15, BOOM_LT);
  ctx.restore();
  void mascot;
}
const BOOM_LT = { fill: '#ffd23f', middle: true, align: 'center', outline: 1, shadow: 0 };

// ─── Music: G major fanfare ──────────────────────────────────────────────────────
const CHORDS = [
  { root: 43, tones: [67, 71, 74] },
  { root: 40, tones: [64, 67, 71] },
  { root: 48, tones: [64, 67, 72] },
  { root: 50, tones: [66, 69, 74] },
];
const INST = {
  bass: { type: 'sawtooth', a: 0.005, r: 0.1, sus: 0.6, cutoff: 600, fenv: 2, fdecay: 0.1 },
  bassVol: 0.24,
  pad: { type: 'sawtooth', a: 0.03, r: 0.25, sus: 0.7, cutoff: 1700, fenv: 1.8, fdecay: 0.12, detune: 7 },
  padVol: 0.05,
  arp: { type: 'triangle', a: 0.002, r: 0.3, sus: 0.15 },
  arpVol: 0.08,
  kit: { kick: 0.9, snare: 0.55, hat: 0.45, tom: 0.6, crash: 0.4 },
};
const P_MAIN = pattern({
  kick: 'x.....x.x.......', snare: '........X.......', hat: 'x.x.x.x.x.x.x.x.', tom: '..............xx',
  bass: [[0, 0, 6], [6, 7, 2], [8, 5, 4], [12, 7, 4]], pad: [[0, 2], [3, 1], [8, 2], [11, 1]],
  arp: [[0, 2, 1, 1], [4, 1, 1, 1], [8, 0, 1, 2], [12, 1, 1, 1]],
});
const P_MAIN2 = pattern({
  kick: 'x.....x.x.....x.', snare: '....X.......X...', hat: 'xxx.xxx.xxx.xxx.', tom: '............x.xx',
  bass: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 7, 2], [8, 5, 2], [10, 12, 2], [12, 7, 2], [14, 5, 2]],
  pad: [[0, 2], [3, 1], [8, 2], [11, 1]], arp: [[0, 2, 1, 1], [2, 1, 1, 1], [4, 0, 1, 2], [6, 1, 1, 1], [8, 2, 1, 1], [10, 0, 1, 2], [12, 1, 1, 1], [14, 2, 1, 1]],
});
const P_FILL = pattern({
  kick: 'x.......x.......', snare: '........x.x.xxXX', hat: 'x.x.x.x.', crash: 'x...............',
  bass: [[0, 0, 4], [4, 7, 4], [8, 5, 4], [12, 7, 4]], pad: [[0, 8]],
});
const P_COUNT = pattern({ kick: 'x.......x.......', hat: 'x.x.x.x.x.x.x.x.', bass: [[0, 0, 4], [8, 7, 4]] });
const P_OUTRO = pattern({ kick: 'x...............', crash: 'x...............', bass: [[0, 0, 12]], pad: [[0, 14]] });
void SHAPE_STAR; void hash;
