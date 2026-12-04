// Stage 6 — Night Drummers (90 → 130 BPM ramp). The hardest stage.
// Four drummers on a dark hill, lanterns overhead, fireflies everywhere. The red-lantern
// leader plays each part (A, B, C, D) one bar ahead; you answer on the gold-lantern drum.
// The four-part pattern cycles three times, harder each time, while the tempo creeps up.

import { Minigame, T3 } from './base.js';
import { buildTempoMap } from '../conductor.js';
import { pattern } from '../sequencer.js';
import { SHAPE_DOT } from '../fx.js';
import { action, pulse, oval, circle, vgrad, clamp, hash, roundRect, numStr, radial, TAU, eyes, inked, INK, poster } from '../gfx.js';
import { drawLetters } from '../lettering.js';

// ─── Chart: four parts per cycle; each part = one call-and-response pair ───────────
export const CHART = [
  { section: 'c1', phrases: [[0, 1, 2, 3], [0, 0.5, 1, 2], [0, 1.5, 2, 3], [0, 0.5, 1, 1.5, 2, 3]] },
  { section: 'c2', phrases: [[0, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 2.5], [0.5, 1.5, 2, 3], [0, T3, 2 * T3, 1, 2, 3]] },
  { section: 'c3', phrases: [[0, 0.5, 1, 1.5, 2, 3], [0, 0.5, 1, 2, 2.5, 3], [0.5, 1, 1.5, 2.5, 3], [0, T3, 2 * T3, 1, 1 + T3, 1 + 2 * T3, 2]] },
  { section: 'finale', phrases: [[0, 1, 2]] },
];
// Tempo: smooth per-beat ramps, 90 → 104 → 118 → 130 BPM over the three cycles.
export const TEMPO = [
  { beat: 0, bpm: 90 },
  { beat: 32, bpm: 104, ramp: true },
  { beat: 64, bpm: 118, ramp: true },
  { beat: 96, bpm: 130, ramp: true },
];

const PAL = {
  skyTop: '#04061a', skyBot: '#1c1650', moon: '#fff4d6', hill: '#0b0f2a', hill2: '#141a3d', pine: '#070a1f',
  stage: '#3a2418', stageTop: '#5e3a26', body: '#4b3d8f', bodyLit: '#6a5bb8', drum: '#a8472e', drumHead: '#f1dcb8', hoop: '#e6b95a',
  firefly: '#eaff8a', fireGlow: '#b6ff3b', lead: '#ff4d4d', me: '#ffd23f', mid1: '#6bd1ff', mid2: '#c08cff',
};

const DRUMMERS = [-255, -85, 85, 255];
const BASE_Y = 160;
const PARTS = ['A', 'B', 'C', 'D'];
const NFLY = 36;

export class NightDrummers extends Minigame {
  static meta = {
    id: 'night', title: 'Night Drummers', bpm: 90, bpmLabel: '90→130 BPM', hint: 'Answer the drum',
    blurb: 'Four parts, rising tempo', color: '#d7ff6b', mechanic: 'tap',
  };

  static comments = {
    superb: ['The hills are still echoing.', 'You kept up all the way to top speed.'],
    flawless: 'Not one beat lost, even at full speed.',
    ok: ['The tempo pushed you, but you kept the fire going.', 'Solid. The leader gives you one nod.'],
    tryagain: ['The tempo ran away from you.', 'Listen to the red lantern. It plays every part first.'],
    tags: {
      triplet: 'The rolling triplets got tangled. Think don-ka-ka, don-ka-ka.',
      offbeat: 'The off-beat hits slipped. Feel the space between the beats.',
      fast: 'The last cycle was too fast. Stay loose and keep listening.',
    },
    rush: 'You rushed ahead. The speed-up is gradual.',
    drag: 'You fell behind as it sped up. Lean into the tempo.',
  };

  constructor(env, opts) {
    super(env, opts);
    this.leads = []; this.hLead = 0; this.barPart = [];
    this.hitT = -99; this.hitGrade = '';
    this.flies = [];
    for (let i = 0; i < NFLY; i++) this.flies.push({ x: 0, y: 0, b: 0 });
    this.grad = null; this.gradH = 0; this.glow = null;
  }

  tempoMap() { return this.remix ? super.tempoMap() : buildTempoMap(TEMPO); }
  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat, section, index) {
    for (const b of p) {
      const trip = Math.abs(b * 3 - Math.round(b * 3)) < 1e-6 && Math.abs(b * 2 - Math.round(b * 2)) > 1e-6;
      this.leads.push(this.cue(cueBeat + b, 'lead'));
      const tag = trip ? 'triplet' : b % 1 ? 'offbeat' : section === 'c3' || section === 'finale' ? 'fast' : 'beat';
      this.note(playBeat + b, 'press', tag, { part: index % 4 });
    }
    this.barPart[cueBeat / 4] = this.barPart[playBeat / 4] = index % 4;
  }

  sortEvents() { super.sortEvents(); this.leads.sort((a, b) => a.beat - b.beat); }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        const s = this.info(bar).section;
        return s === 'c1' ? P_C1 : s === 'c2' ? P_C2 : P_C3;
      },
    };
  }

  playCue(c, t) {
    if (c.type === 'lead') this.audio.taiko(t, 0.75, 'sfx', 1.18);
  }

  onHit(n, grade, err, t) {
    const a = this.audio, now = a.time;
    a.taiko(now, 1, 'sfx', 0.92);
    a.ka(now, 0.4, 'sfx');
    if (grade === 'perfect') a.chime(now, PENTA[this.judge.combo % PENTA.length], 0.35, 'sfx', 0.3, 0.6);
    this.hitT = t; this.hitGrade = grade;
    const x = DRUMMERS[3];
    this.hitFx(grade, err, x, BASE_Y - 250, PAL.me);
    this.fx.burst(x, BASE_Y - 110, grade === 'perfect' ? 12 : 6, PAL.firefly, 260, SHAPE_DOT, 3.5, 1.1, -40, true);
    if (grade === 'perfect') this.fx.flashScreen(0.08, '#d7ff6b');
  }

  onMiss() {
    const a = this.audio;
    a.thud(a.time, 0.7);
    this.fx.pop('Miss', '', DRUMMERS[3], BASE_Y - 250, '#ff5d5d', 30);
    this.fx.kick(6);
  }

  onStray(kind, t) {
    this.hitT = t; this.hitGrade = 'stray';
    this.audio.ka(this.audio.time, 0.5, 'sfx');
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.gradH !== hh) {
      this.grad = vgrad(ctx, -hh, BASE_Y, [0, PAL.skyTop, 1, PAL.skyBot]);
      this.glow = radial(ctx, 0, 0, 120, 'rgba(255,220,140,0.55)', 'rgba(255,220,140,0)');
      this.gradH = hh;
    }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    const bar = Math.floor(beat / 4);
    const info = beat < 0 ? null : this.info(bar);
    drawNight(ctx, hw, hh, beat, t);

    // fireflies: drift on smooth noise, flare on every beat
    const p = pulse(beat, 4);
    for (let i = 0; i < NFLY; i++) {
      const f = this.flies[i];
      const sx = 0.13 + hash(i) * 0.2, sy = 0.11 + hash(i + 40) * 0.2;
      f.x = (hash(i + 7) * 2 - 1) * hw + Math.sin(t * sx + i) * 60;
      f.y = -hh * 0.2 + (hash(i + 13) * 2 - 1) * hh * 0.55 + Math.cos(t * sy + i * 2) * 40;
      const tw = 0.35 + 0.65 * Math.max(0, Math.sin(t * (1 + hash(i + 2)) + i)) * (0.6 + p * 0.4);
      ctx.fillStyle = PAL.fireGlow; ctx.globalAlpha = tw * 0.22; circle(ctx, f.x, f.y, 12); ctx.fill();
      ctx.globalAlpha = tw * 0.45; circle(ctx, f.x, f.y, 6); ctx.fill();
      ctx.fillStyle = PAL.firefly; ctx.globalAlpha = tw; circle(ctx, f.x, f.y, 3); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // stage platform
    ctx.fillStyle = PAL.stage; ctx.fillRect(-hw, BASE_Y + 14, hw * 2, hh);
    ctx.fillStyle = PAL.stageTop; ctx.fillRect(-hw, BASE_Y, hw * 2, 14);
    ctx.fillStyle = INK; ctx.fillRect(-hw, BASE_Y - 2, hw * 2, 4); ctx.fillRect(-hw, BASE_Y + 13, hw * 2, 3);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let x = -hw - ((hw + 1000) % 70); x < hw; x += 70) ctx.fillRect(x, BASE_Y + 14, 3, hh);

    // drummers
    this.hLead = this.seek(this.leads, beat + 0.25, this.hLead);
    const ld = this.leads[this.hLead];
    const leadAct = ld ? action(beat - ld.beat, 0.25, 0.4) : 0;
    // CPU drummer 2: big taiko on beats 1 & 3; drummer 3: small drum on the "and"s
    const b2 = beat - 2 * Math.floor(beat / 2);
    const mid1 = beat >= 0 ? action(b2 < 1.75 ? b2 : b2 - 2, 0.25, 0.4) : 0;
    const b3 = beat + 0.5 - Math.floor(beat + 0.5);
    const mid2 = beat >= 0 ? action(b3 < 0.75 ? b3 : b3 - 1, 0.2, 0.3) * 0.7 : 0;
    const spb = this.cond.spbAt(beat);
    const since = (t - this.hitT) / spb;
    let meAct = action(since, 0.25, 0.4);
    const nx = this.judge.next();
    if (nx && nx.game === this && since > 0.3) { const dn = beat - nx.beat; if (dn > -0.25 && dn < 0) meAct = action(dn, 0.25, 0.4); }
    const acts = ACTS; acts[0] = leadAct; acts[1] = mid1; acts[2] = mid2; acts[3] = meAct;
    for (let i = 0; i < 4; i++) {
      const glowK = Math.max(0, acts[i]) * (i === 3 && this.hitGrade === 'stray' ? 0.3 : 1);
      drawLantern(ctx, DRUMMERS[i], -hh, BASE_Y - 370, LANTERN[i], glowK, beat, this.glow);
      drawDrummer(ctx, DRUMMERS[i], BASE_Y, acts[i], LANTERN[i], i === 3, i === 0, beat);
    }

    // four pennants, one per part: red while the leader plays it, gold while you answer
    const pi = info && (info.role === 'cue' || info.role === 'play') ? this.seekPart(bar) : -1;
    for (let i = 0; i < 4; i++) {
      const x = -96 + i * 64, y = -hh + 44, on = i === pi;
      const drop = on ? 10 + pulse(beat, 5) * 5 : 0;
      ctx.beginPath(); ctx.moveTo(x - 22, y); ctx.lineTo(x + 22, y); ctx.lineTo(x, y + 44 + drop); ctx.closePath();
      inked(ctx, on ? (info.role === 'cue' ? PAL.lead : PAL.me) : '#3b3370', 3.5);
      drawLetters(ctx, PARTS[i], x, y + 14 + drop * 0.4, 14, on ? PART_ON : PART_OFF);
    }
    ctx.fillStyle = INK; ctx.fillRect(-130, -hh + 42, 260, 3);
  }

  seekPart(bar) { return this.barPart[bar] || 0; }

  static drawMascot(ctx, x, y, s, beat) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 1.2, s * 1.2);
    const f = beat - Math.floor(beat);
    drawDrummer(ctx, 0, 0, action(f < 0.75 ? f : f - 1, 0.25, 0.4), PAL.me, true, false, beat);
    ctx.restore();
  }

  /** Stage-card poster: the leader strikes under a red lantern, fireflies all around. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#1c1650', '#2a2370', '#d7ff6b');
    ctx.fillStyle = PAL.stage; ctx.fillRect(0, h * 0.84, w, h * 0.16);
    ctx.fillStyle = INK; ctx.fillRect(0, h * 0.84 - 2, w, 4);
    ctx.translate(w / 2, h * 0.84); ctx.scale(h / 300, h / 300);
    const g = radial(ctx, 0, 0, 120, 'rgba(255,220,140,0.55)', 'rgba(255,220,140,0)');
    drawLantern(ctx, -120, -320, -250, PAL.lead, 1, 0, g);
    drawLantern(ctx, 120, -320, -250, PAL.me, 0.2, 0, g);
    drawDrummer(ctx, -120, 0, 0.8, PAL.lead, false, true, 0);
    drawDrummer(ctx, 120, 0, -0.45, PAL.me, true, false, 0);
    for (let i = 0; i < 14; i++) {
      const fx = (hash(i) * 2 - 1) * 260, fy = -60 - hash(i + 5) * 200;
      ctx.fillStyle = PAL.fireGlow; ctx.globalAlpha = 0.3; circle(ctx, fx, fy, 9); ctx.fill();
      ctx.fillStyle = PAL.firefly; ctx.globalAlpha = 1; circle(ctx, fx, fy, 3.5); ctx.fill();
    }
    ctx.restore();
  }
}

const ACTS = [0, 0, 0, 0];
const LANTERN = [PAL.lead, PAL.mid1, PAL.mid2, PAL.me];
const PART_ON = { fill: '#fff4e0', middle: true, align: 'center', outline: 1.1, shadow: 0 };
const PART_OFF = { fill: '#8a7fc0', middle: true, align: 'center', outline: 0, shadow: 0 };
const PENTA = [74, 77, 79, 81, 84, 86, 89, 91];


// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawNight(ctx, hw, hh, beat, t) {
  // stars
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 80; i++) {
    ctx.globalAlpha = 0.2 + 0.6 * Math.abs(Math.sin(t * 0.7 + i * 1.3));
    ctx.fillRect((hash(i + 100) * 2 - 1) * hw, -hh + hash(i + 200) * (hh + 40), 2, 2);
  }
  ctx.globalAlpha = 1;
  // moon with a slow halo pulse
  const mx = Math.min(hw - 90, 250), my = -hh * 0.62;
  ctx.globalAlpha = 0.12 + pulse(beat, 3) * 0.06; ctx.fillStyle = PAL.moon; circle(ctx, mx, my, 90); ctx.fill();
  ctx.globalAlpha = 1; circle(ctx, mx, my, 50); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.06)'; circle(ctx, mx - 14, my - 8, 10); ctx.fill(); circle(ctx, mx + 16, my + 14, 7); ctx.fill();
  // hills and pines
  ctx.fillStyle = PAL.hill2;
  ctx.beginPath(); ctx.moveTo(-hw, BASE_Y);
  for (let x = -hw; x <= hw + 30; x += 30) ctx.lineTo(x, 20 - 60 * Math.sin(x * 0.006 + 1) - 20 * Math.sin(x * 0.017));
  ctx.lineTo(hw, BASE_Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.hill;
  ctx.beginPath(); ctx.moveTo(-hw, BASE_Y);
  for (let x = -hw; x <= hw + 30; x += 30) ctx.lineTo(x, 80 - 40 * Math.sin(x * 0.009 + 3));
  ctx.lineTo(hw, BASE_Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.pine;
  for (let i = -8; i <= 8; i++) {
    const x = i * 70 + hash(i + 30) * 30;
    if (x < -hw - 40 || x > hw + 40) continue;
    const y = 80 - 40 * Math.sin(x * 0.009 + 3) + 6, hgt = 60 + hash(i + 31) * 50;
    ctx.beginPath(); ctx.moveTo(x, y - hgt); ctx.lineTo(x + hgt * 0.32, y); ctx.lineTo(x - hgt * 0.32, y); ctx.closePath(); ctx.fill();
  }
}

function drawLantern(ctx, x, top, y, color, glowK, beat, glow) {
  const sway = Math.sin(beat * Math.PI * 0.5 + x) * 3;
  ctx.fillStyle = INK; ctx.fillRect(x - 1.5, top, 3, y - 30 - top);
  ctx.save(); ctx.translate(x + sway, y);
  ctx.globalAlpha = 0.35 + glowK * 0.65; ctx.scale(1 + glowK * 0.4, 1 + glowK * 0.4); ctx.fillStyle = glow; circle(ctx, 0, 0, 120); ctx.fill();
  ctx.restore();
  ctx.save(); ctx.translate(x + sway, y);
  oval(ctx, 0, 0, 22, 28); inked(ctx, color, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.45)'; oval(ctx, -7, -8, 5, 11); ctx.fill();
  roundRect(ctx, -12, -34, 24, 8, 3); inked(ctx, '#3b3370', 3);
  roundRect(ctx, -12, 26, 24, 8, 3); inked(ctx, '#3b3370', 3);
  ctx.restore();
}

/** Ink-outlined fat stroke (arms, sticks). */
function fat(ctx, w, color) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = w + 7; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
}

/**
 * A drummer: one of the parade's bean folk in a headband, lit warm by the lantern above.
 * act: action() value — negative raises the sticks, positive strikes.
 */
function drawDrummer(ctx, x, y, act, color, me, lead, beat) {
  ctx.save(); ctx.translate(x, y);
  // body behind the drum
  const sq = act * 0.06;
  ctx.save(); ctx.translate(0, -100); ctx.scale(1 - sq * 0.5, 1 + sq);
  oval(ctx, 0, -40, 46, 58); inked(ctx, me ? '#5a4aa8' : PAL.body);
  ctx.fillStyle = 'rgba(255,214,140,0.22)'; oval(ctx, 0, -64, 30, 26); ctx.fill(); // lantern light on the face
  const hy = -62 + (act > 0 ? act * 6 : act * 5);
  // headband in the lantern colour
  ctx.beginPath(); ctx.moveTo(-44, hy - 32); ctx.quadraticCurveTo(0, hy - 42, 44, hy - 32); ctx.lineTo(43, hy - 20); ctx.quadraticCurveTo(0, hy - 30, -43, hy - 20); ctx.closePath();
  inked(ctx, color, 3.5);
  ctx.beginPath(); ctx.moveTo(40, hy - 28); ctx.lineTo(62, hy - 40 + Math.sin(beat * 6) * 4); ctx.lineTo(58, hy - 22); ctx.closePath(); inked(ctx, color, 3);
  eyes(ctx, 0, hy - 2, 13, 6.5, me ? -0.5 : 0.5, 0, act > 0.4, '#fff4e0');
  ctx.strokeStyle = '#fff4e0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  if (act > 0.3) { ctx.ellipse(0, hy + 16, 6, 4 + act * 4, 0, 0, 6.2832); ctx.fillStyle = '#fff4e0'; ctx.fill(); }
  else { ctx.arc(0, hy + 10, 6, 0.3, Math.PI - 0.3); ctx.stroke(); }
  ctx.restore();
  // arms + sticks: raised on anticipation, slammed down onto the drum head on the strike
  const up = act < 0 ? -act / 0.55 : 0;
  const down = act > 0 ? act : 0;
  // Right arm angle (0 = right, π/2 = down). From the shoulder at (32, −150), 50 units of
  // arm + stick rest on the drum's rim at 1.2 rad and, at the strike (act = 1), put the tip
  // at (12, −104): on the drum head, the two sticks just apart.
  const thR = 1.2 - up * 2.4 + down * 0.79;
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    ctx.save(); ctx.translate(sgn * 32, -150);
    ctx.rotate(sgn > 0 ? thR : Math.PI - thR);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(24, 0); fat(ctx, 11, me ? '#5a4aa8' : PAL.body);
    ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(50, 0); fat(ctx, 5, '#f1dcb8');
    ctx.restore();
  }
  // the drum: a barrel with two brass hoops, its head lighting up on each strike
  roundRect(ctx, -46, -48, 8, 50, 3); inked(ctx, '#3b2418', 3);
  roundRect(ctx, 38, -48, 8, 50, 3); inked(ctx, '#3b2418', 3);
  ctx.beginPath(); ctx.moveTo(-52, -108); ctx.quadraticCurveTo(-62, -76, -50, -44); ctx.lineTo(50, -44); ctx.quadraticCurveTo(62, -76, 52, -108); ctx.closePath();
  inked(ctx, PAL.drum, 4);
  ctx.strokeStyle = PAL.hoop; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-56, -94); ctx.lineTo(56, -94); ctx.moveTo(-54, -58); ctx.lineTo(54, -58); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-57, -98); ctx.lineTo(57, -98); ctx.moveTo(-57, -90); ctx.lineTo(57, -90); ctx.moveTo(-55, -62); ctx.lineTo(55, -62); ctx.moveTo(-55, -54); ctx.lineTo(55, -54); ctx.stroke();
  const lit = Math.max(0, act);
  oval(ctx, 0, -108, 52, 13); inked(ctx, lit > 0.2 ? '#fff6d0' : PAL.drumHead, 4);
  if (lit > 0.2) { ctx.globalAlpha = lit * 0.5; ctx.fillStyle = color; oval(ctx, 0, -108, 40, 9); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.restore();
  void lead;
}

// ─── Music: D minor pentatonic drone + festival percussion ───────────────────────
const CHORDS = [
  { root: 38, tones: [62, 65, 69] },
  { root: 38, tones: [62, 65, 69] },
  { root: 46, tones: [62, 65, 70] },
  { root: 36, tones: [60, 64, 67] },
];
const INST = {
  bass: { type: 'sine', a: 0.01, r: 0.3, sus: 0.8, sub: 0.3 },
  bassVol: 0.5,
  pad: { type: 'sawtooth', a: 0.4, r: 0.8, sus: 0.9, cutoff: 700, detune: 10 },
  padVol: 0.03,
  arp: { type: 'triangle', a: 0.002, r: 0.3, sus: 0.15, cutoff: 3200 },
  arpVol: 0.06,
  kit: { taiko: 0.55, taikoPitch: 0.72, ka: 0.5, shaker: 0.5, hat: 0.35 },
};
const P_C1 = pattern({
  taiko: 'x.......x.......', ka: '......x.......x.', shaker: 'x.x.x.x.x.x.x.x.',
  bass: [[0, 0, 8], [8, 0, 8]], pad: [[0, 16]],
});
const P_C2 = pattern({
  taiko: 'x.......x.....x.', ka: '..x...x...x...x.', shaker: 'xoxoxoxoxoxoxoxo',
  bass: [[0, 0, 6], [6, 7, 2], [8, 0, 6], [14, 10, 2]], pad: [[0, 16]],
  arp: [[0, 0, 2, 1], [4, 1, 2, 1], [8, 2, 2, 1], [12, 1, 2, 1]],
});
const P_C3 = pattern({
  taiko: 'x.....x.x.....x.', ka: '..x.x.x...x.x.x.', shaker: 'xxxxxxxxxxxxxxxx', hat: '..x...x...x...x.',
  bass: [[0, 0, 4], [4, 12, 2], [6, 7, 2], [8, 0, 4], [12, 10, 2], [14, 7, 2]], pad: [[0, 16]],
  arp: [[0, 0, 1, 1], [2, 1, 1, 1], [4, 2, 1, 1], [6, 1, 1, 1], [8, 0, 1, 2], [10, 2, 1, 1], [12, 1, 1, 1], [14, 2, 1, 1]],
});
const P_COUNT = pattern({ ka: 'x...x...x...x...', shaker: 'x.x.x.x.x.x.x.x.', pad: [[0, 16]] });
const P_OUTRO = pattern({ taiko: 'X...............', crash: 'x...............', bass: [[0, 0, 14]], pad: [[0, 16]] });
void TAU; void clamp;
