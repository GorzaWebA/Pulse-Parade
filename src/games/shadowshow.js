// Stage — Shadow Show (108 BPM). The "don't press" stage.
// Behind a lamp-lit paper screen, a puppeteer makes shadow animals. In the first bar the
// animals appear left to right, like notes on a stave, and the two kids next to you clap
// for each one. Next bar they come back: clap for every animal (a bird chirps twice, so
// it gets two claps) — but NEVER for the wolf. Clapping for the wolf costs as much as a miss.

import { Minigame, REST } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_STAR, SHAPE_DOT } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, clamp, lerp, roundRect, easeOut, inked, line, INK, poster, radial, hash } from '../gfx.js';

// ─── Chart: [beat within the bar, animal]. dog / bunny = one clap, bird = two claps
// (on the beat and the "and"), wolf = no clap at all.
export const CHART = [
  [[0, 'dog'], [1, 'dog'], [2, 'dog'], [3, 'dog']],
  [[0, 'dog'], [1, 'bunny'], [2, 'dog'], [3, 'bunny']],
  [[0, 'bird'], [2, 'dog'], [3, 'dog']],
  [[0, 'dog'], [1, 'wolf'], [2, 'dog'], [3, 'dog']],
  REST,
  [[0, 'bunny'], [1, 'bird'], [3, 'wolf']],
  [[0, 'wolf'], [1, 'dog'], [2, 'bird']],
  [[0, 'dog'], [1, 'dog'], [2, 'wolf'], [3, 'bird']],
  [[0, 'bird'], [1, 'wolf'], [2, 'bird'], [3, 'dog']],
  REST,
  [[0, 'dog'], [0.5, 'bunny'], [1.5, 'dog'], [2, 'wolf'], [3, 'dog']],
  [[0, 'bird'], [1, 'bird'], [2, 'wolf'], [3, 'dog']],
  [[0, 'wolf'], [1, 'wolf'], [2, 'dog'], [3, 'bird']],
];

const PAL = {
  wall: '#3b2547', wallStripe: '#43294f', frame: '#8a5a3a', paper: '#ffe7b0', paperEdge: '#f2c780',
  shadow: '#3a2440', table: '#6b3f2a', tableTop: '#8e5638', wolfEye: '#ffb13b',
  kidA: '#ff8fbf', kidB: '#5cc8ff', me: '#3ee0b5', cap: '#ff5d5d', hair: '#5a3a2a',
};

const SCREEN = { x0: -262, x1: 262, y0: -222, y1: 52 };
const FLOOR = 104;            // top of the table the screen stands on
const KIDS = [-180, 0, 180];  // the audience, seen from behind; you are in the middle
const KID_Y = 268;

/** Where an animal sits on the screen: its beat in the bar maps left → right. */
const slotX = (b) => -210 + (b / 3.5) * 420;
/** Off-beat puppets pop up higher so two half a beat apart never merge into one shadow. */
const slotY = (b) => (b % 1 ? -70 : 0);

export class ShadowShow extends Minigame {
  static meta = {
    id: 'shadow', title: 'Shadow Show', bpm: 108, hint: 'Clap for them, never the wolf',
    blurb: "Don't clap for the wolf", color: '#ffb13b', mechanic: 'tap',
  };

  static comments = {
    superb: ['The puppeteer bows to you from behind the screen.', 'Every animal got its applause, and the wolf got nothing.'],
    flawless: 'Perfect manners. Every clap on time and not one for the wolf.',
    ok: ['Most of the animals got their applause.', 'A few claps went astray, but the show went on.'],
    tryagain: ['The show fell apart.', 'Watch the first bar: the puppeteer shows every animal before you clap.'],
    fault: 'You kept clapping for the wolf. When you hear the growl, keep your hands still.',
    tags: {
      bird: 'The birds sing twice. Clap on the beat and again on the "and".',
      dog: 'Even the dogs slipped. Clap exactly when each one appears.',
      bunny: 'The bunnies got past you. They hop in right on their beat.',
    },
    rush: 'You clapped early. Wait for each animal to arrive.',
    drag: 'Your claps came late. Clap as the animal lands.',
  };

  constructor(env, opts) {
    super(env, opts);
    this.anims = [];      // every puppet appearance: { beat, type, slot, bar, play, note, note2 }
    this.wolves = [];     // { beat, time, snapAt, avoided } — clapping near these is a fault
    this.kidClaps = [];   // cue-bar claps by the other two kids (beats)
    this.hKid = 0;
    this.clapAt = -99; this.clapGrade = ''; this.startleAt = -99;
    this.glow = null; this.glowH = 0;
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat) {
    for (const [b, type] of p) {
      // cue bar: the puppet appears, makes its sound, the other kids clap for it
      this.anims.push({ beat: cueBeat + b, type, slot: b, bar: cueBeat, play: false, note: null, note2: null });
      this.cue(cueBeat + b - (type === 'wolf' ? 0.3 : 0), 'voice', { kind: type, demo: true });
      if (type === 'bird') this.cue(cueBeat + b + 0.5, 'voice', { kind: 'bird2', demo: true });
      if (type !== 'wolf') {
        this.kidClaps.push(cueBeat + b);
        if (type === 'bird') this.kidClaps.push(cueBeat + b + 0.5);
      }
      // play bar: the puppet appears again; your clap gives it its voice
      const a = { beat: playBeat + b, type, slot: b, bar: playBeat, play: true, note: null, note2: null };
      if (type === 'wolf') {
        this.wolves.push({ beat: playBeat + b, time: 0, snapAt: -99, avoided: false, anim: a });
        this.cue(playBeat + b - 0.3, 'voice', { kind: 'wolf', demo: false });
      } else {
        a.note = this.note(playBeat + b, 'press', type, { anim: a });
        if (type === 'bird') a.note2 = this.note(playBeat + b + 0.5, 'press', 'bird', { anim: a, second: true });
      }
      this.anims.push(a);
    }
  }

  sortEvents() {
    super.sortEvents();
    this.anims.sort((a, b) => a.beat - b.beat);
    this.wolves.sort((a, b) => a.beat - b.beat);
    this.kidClaps.sort((a, b) => a - b);
  }

  resolveTimes() {
    super.resolveTimes();
    for (const w of this.wolves) w.time = this.cond.beatToTime(w.beat);
  }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        if (this.info(bar).role === 'rest') return P_FILL;
        return bar >= 10 ? P_MAIN2 : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    if (c.type !== 'voice') return;
    voice(this.audio, c.kind, t, c.demo ? -0.25 : 0);
    if (c.demo && c.kind !== 'wolf') this.audio.clap(t, 0.32, 'sfx');
    if (c.demo && c.kind === 'bird') { /* the second chirp's clap comes with bird2 */ }
    if (c.demo && c.kind === 'bird2') this.audio.clap(t, 0.32, 'sfx');
  }

  onHit(n, grade, err, t) {
    const a = this.audio, now = a.time;
    a.clap(now, 0.9, 'sfx');
    voice(a, n.anim.type === 'bird' ? (n.second ? 'bird2' : 'bird') : n.anim.type, now, 0.2);
    if (grade === 'perfect') this.perfectTing(now);
    this.clapAt = t; this.clapGrade = grade;
    const x = slotX(n.anim.slot + (n.second ? 0.5 : 0)), y = -70 + slotY(n.anim.slot);
    this.hitFx(grade, err, KIDS[1] + 110, 150, PAL.paper);
    this.fx.burst(x, y, grade === 'perfect' ? 9 : 5, '#fff4e0', 220, SHAPE_STAR, 6, 0.6, 200);
  }

  onMiss(n) {
    this.audio.thud(this.audio.time, 0.6);
    this.fx.pop('Miss', '', KIDS[1] + 110, 150, '#ff5d5d', 30);
  }

  onStray(kind, t) {
    this.clapAt = t; this.clapGrade = 'stray';
    this.audio.clap(this.audio.time, 0.6, 'sfx');
    // clapping for the wolf is a fault, not just a stray
    for (const w of this.wolves) {
      if (Math.abs(t - w.time) <= 0.16 && w.snapAt < 0) {
        w.snapAt = t;
        this.judge.fault();
        this.startleAt = t;
        const a = this.audio;
        a.noise(a.time, 0.08, 0.5, 'bandpass', 1400, 2, 'sfx');       // snap!
        a.tone(a.time, 150, 0.12, 0.35, SNAP, 'sfx');
        this.fx.pop('Wolf!', '', KIDS[1] + 110, 150, '#ff5d5d', 32);
        this.fx.kick(9);
        this.fx.flashScreen(0.18, '#ff5d5d');
        return;
      }
    }
  }

  update(t, beat) {
    super.update(t, beat);
    // a wolf that got no clap slinks away, and the kids relax
    for (const w of this.wolves) {
      if (!w.avoided && w.snapAt < 0 && t > w.time + 0.16) {
        w.avoided = true;
        if (this.judge.notes.length) this.audio.tone(this.audio.time, 520, 0.08, 0.08, PHEW, 'sfx', 0.2);
      }
    }
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.glowH !== hh) { this.glow = radial(ctx, 0, 0, 300, 'rgba(255,248,220,1)', 'rgba(255,231,176,0)'); this.glowH = hh; }
    drawRoom(ctx, hw, hh, beat);
    // the paper screen, lit from behind
    drawScreen(ctx, this.glow, pulse(beat, 5));
    const bar = Math.floor(beat / 4);
    const barStart = bar * 4;
    ctx.save();
    ctx.beginPath(); ctx.rect(SCREEN.x0, SCREEN.y0, SCREEN.x1 - SCREEN.x0, SCREEN.y1 - SCREEN.y0); ctx.clip();
    const anims = this.anims;
    for (let i = 0; i < anims.length; i++) {
      const a = anims[i];
      if (a.bar > barStart + 4) break;
      if (a.bar < barStart - 4) continue;
      // rise just before its beat, perform on it, stay up until the bar ends, then sink
      const d = beat - a.beat;
      if (d < -0.4) continue;
      const end = beat - (a.bar + 4);
      if (end > 0.35) continue;
      const up = d < 0 ? easeOut(clamp((d + 0.4) / 0.35, 0, 1)) : 1;
      const down = end > 0 ? clamp(end / 0.35, 0, 1) : 0;
      let k = up * (1 - down);
      const x = slotX(a.slot);
      let snap = 0, droop = 0, happy = 0;
      if (a.type === 'wolf') {
        const w = this.wolfFor(a);
        if (w && w.snapAt > 0) snap = clamp(1 - (t - w.snapAt) / 0.5, 0, 1);
        if (w && w.avoided && a.play) k *= clamp(1 - (beat - a.beat - 0.4) / 0.4, 0, 1); // slinks off early
      } else if (a.play) {
        const n = a.note;
        if (n.result === 'miss') droop = 1;
        else if (n.result) happy = 1;
      }
      const act = action(d, 0.2, 0.5);
      drawPuppet(ctx, a.type, x, SCREEN.y1 + 90 - k * (160 - slotY(a.slot)), act, snap, droop, happy, beat);
    }
    ctx.restore();
    // which bar is it? the lamp under the screen glows warm for the demo, mint for you
    const role = beat < 0 ? 'count' : this.info(bar).role;
    drawTable(ctx, hw, hh, role === 'play' ? '#3ee0b5' : role === 'cue' ? '#ffb13b' : '#8a7a92');
    // the audience: two kids clap along in the demo bar; you clap on input
    this.hKid = this.seekNum(this.kidClaps, beat + 0.15, this.hKid);
    const kc = this.hKid >= 0 ? this.kidClaps[this.hKid] : -99;
    const kidAct = action(beat - kc, 0.15, 0.4);
    const spb = this.cond.spbAt(beat);
    const scare = this.wolfNear(beat);
    drawKid(ctx, KIDS[0], KID_Y, PAL.kidA, 'pigtails', kidAct, scare, beat);
    drawKid(ctx, KIDS[2], KID_Y, PAL.kidB, 'tuft', kidAct, scare, beat);
    const since = (t - this.clapAt) / spb;
    let meAct = action(since, 0.15, 0.4);
    const nx = this.judge.next();
    if (nx && nx.game === this && since > 0.3) { const dn = beat - nx.beat; if (dn > -0.2 && dn < 0) meAct = action(dn, 0.2, 0.4); }
    const startle = clamp(1 - (t - this.startleAt) / (spb * 1.2), 0, 1);
    drawKid(ctx, KIDS[1], KID_Y + startle * -16, PAL.me, 'cap', meAct, Math.max(scare * 0.4, startle), beat);
  }

  wolfFor(a) {
    for (const w of this.wolves) if (w.anim === a) return w;
    return null;
  }

  /** 0..1: how close a wolf in the current bar is to its beat (the kids get nervous). */
  wolfNear(beat) {
    let m = 0;
    for (const a of this.anims) {
      if (a.type !== 'wolf') continue;
      const d = beat - a.beat;
      if (d > -0.4 && d < 0.8) m = Math.max(m, 1 - Math.abs(d) / 0.8);
      if (a.beat > beat + 1) break;
    }
    return m;
  }

  seekNum(arr, beat, hint) {
    let i = hint < arr.length ? hint : arr.length - 1;
    while (i >= 0 && arr[i] > beat) i--;
    while (i + 1 < arr.length && arr[i + 1] <= beat) i++;
    return i;
  }

  static drawMascot(ctx, x, y, s, beat, t, bob) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 1.05, s * 1.05);
    const f = beat - Math.floor(beat);
    drawKidFront(ctx, 0, 0, f < 0.3 ? action(f, 0.2, 0.4) : 0, blinkAt(t, 11), bob);
    ctx.restore();
  }

  /** Stage-card poster: a dog on the screen, a pair of wolf eyes waiting in the dark. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#4a2d5e', '#5a3a72', '#ffb13b');
    ctx.translate(w / 2, h * 0.55); ctx.scale(h / 330, h / 330);
    const g = radial(ctx, 0, 0, 300, 'rgba(255,248,220,1)', 'rgba(255,231,176,0)');
    drawScreen(ctx, g, 0);
    ctx.save(); ctx.beginPath(); ctx.rect(SCREEN.x0, SCREEN.y0, SCREEN.x1 - SCREEN.x0, SCREEN.y1 - SCREEN.y0); ctx.clip();
    drawPuppet(ctx, 'dog', -120, -30, 0.8, 0, 0, 0, 0);
    drawPuppet(ctx, 'bird', 20, -80, 0, 0, 0, 0, 0.25);
    drawPuppet(ctx, 'wolf', 160, -20, 0, 0, 0, 0, 0);
    ctx.restore();
    drawKid(ctx, -150, 196, PAL.kidA, 'pigtails', 0, 0, 0);
    drawKid(ctx, 150, 196, PAL.me, 'cap', 0, 0, 0);
    ctx.restore();
  }
}

// ─── Sounds ──────────────────────────────────────────────────────────────────────
function voice(a, kind, t, pan) {
  switch (kind) {
    case 'dog':
      a.tone(t, 260, 0.06, 0.4, WOOF, 'sfx', pan);
      a.noise(t, 0.07, 0.18, 'bandpass', 700, 1.5, 'sfx', pan);
      break;
    case 'bunny':
      a.block(t, 0.5, 'sfx', 1.6);
      a.tone(t, 900, 0.04, 0.2, BIP, 'sfx', pan);
      break;
    case 'bird': case 'bird2':
      a.tone(t, kind === 'bird' ? 2300 : 2700, 0.05, 0.16, TWEET, 'sfx', pan);
      break;
    case 'wolf':
      a.tone(t, 92, 0.3, 0.28, GROWL, 'sfx', pan);
      a.noise(t, 0.3, 0.1, 'lowpass', 400, 1, 'sfx', pan);
      break;
  }
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawRoom(ctx, hw, hh, beat) {
  ctx.fillStyle = PAL.wall; ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
  ctx.fillStyle = PAL.wallStripe;
  for (let x = -hw - ((hw + 1000) % 64); x < hw; x += 64) ctx.fillRect(x, -hh, 28, hh + FLOOR);
  // a string of tiny paper stars hanging above the show
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(-hw, -hh + 14); ctx.quadraticCurveTo(0, -hh + 40, hw, -hh + 14); ctx.stroke();
  for (let i = -8; i <= 8; i++) {
    const x = i * 70 + 35, k = x / hw;
    if (x < -hw || x > hw) continue;
    const y = -hh + 14 + 26 * (1 - k * k) * 0.5 + 10 + Math.sin(beat * Math.PI + i) * 2;
    star(ctx, x, y, 8, i & 1 ? '#ffd23f' : '#fff4e0');
  }
}

function star(ctx, x, y, r, color) {
  ctx.beginPath();
  for (let j = 0; j < 10; j++) {
    const rr = j & 1 ? r * 0.45 : r, a = -Math.PI / 2 + (j * Math.PI) / 5;
    if (j === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); inked(ctx, color, 2.5);
}

function drawScreen(ctx, glow, p) {
  const S = SCREEN;
  // legs down to the table
  roundRect(ctx, S.x0 + 10, S.y1, 14, FLOOR - S.y1 + 4, 4); inked(ctx, PAL.frame, 3.5);
  roundRect(ctx, S.x1 - 24, S.y1, 14, FLOOR - S.y1 + 4, 4); inked(ctx, PAL.frame, 3.5);
  roundRect(ctx, S.x0 - 16, S.y0 - 16, S.x1 - S.x0 + 32, S.y1 - S.y0 + 32, 12); inked(ctx, PAL.frame, 4.5);
  ctx.fillStyle = PAL.paperEdge; ctx.fillRect(S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0);
  // the lamp behind the screen makes a soft bright pool that breathes on the beat
  ctx.save(); ctx.beginPath(); ctx.rect(S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0); ctx.clip();
  ctx.translate(0, S.y1 - 40); ctx.scale(1.6, 1); ctx.globalAlpha = 0.85 + p * 0.15;
  ctx.fillStyle = glow; circle(ctx, 0, 0, 300); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = INK; ctx.lineWidth = 3.5; ctx.strokeRect(S.x0, S.y0, S.x1 - S.x0, S.y1 - S.y0);
  for (let i = 0; i < 4; i++) { circle(ctx, i < 2 ? S.x0 - 6 : S.x1 + 6, i & 1 ? S.y1 + 6 : S.y0 - 6, 4); inked(ctx, '#e6b95a', 2); }
}

function drawTable(ctx, hw, hh, lampColor) {
  ctx.fillStyle = PAL.table; ctx.fillRect(-hw, FLOOR + 14, hw * 2, hh);
  ctx.fillStyle = PAL.tableTop; ctx.fillRect(-hw, FLOOR, hw * 2, 16);
  ctx.fillStyle = INK; ctx.fillRect(-hw, FLOOR - 2, hw * 2, 4); ctx.fillRect(-hw, FLOOR + 15, hw * 2, 3);
  // the stage lamp: amber while the puppeteer demonstrates, mint when it's your turn
  ctx.globalAlpha = 0.35; ctx.fillStyle = lampColor; circle(ctx, 0, FLOOR - 6, 26); ctx.fill(); ctx.globalAlpha = 1;
  roundRect(ctx, -22, FLOOR - 16, 44, 16, 6); inked(ctx, '#3b2547', 3);
  circle(ctx, 0, FLOOR - 16, 8); inked(ctx, lampColor, 3);
}

/**
 * One hand-shadow puppet. act: action() around its beat (mouths open / wings beat on 1);
 * snap: the wolf lunging at a wrong clap; droop: a missed animal; happy: a clapped one.
 */
function drawPuppet(ctx, type, x, y, act, snap, droop, happy, beat) {
  const open = Math.max(0, act);
  ctx.save(); ctx.translate(x, y + droop * 22); ctx.scale(0.82, 0.82);
  ctx.rotate(droop * 0.35 - happy * Math.sin(beat * 12) * 0.05);
  ctx.fillStyle = PAL.shadow; ctx.globalAlpha = 0.93;
  if (type === 'dog' || type === 'wolf') {
    const wolf = type === 'wolf';
    const s = wolf ? 1.18 + snap * 0.35 : 1;
    ctx.scale(s, s);
    // forearm, head, ear(s), snout, and a jaw that drops open on the beat
    ctx.fillRect(-20, 10, 40, 120);
    ctx.beginPath(); ctx.ellipse(-4, -6, 40, 32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    if (wolf) { ctx.moveTo(-34, -24); ctx.lineTo(-26, -70); ctx.lineTo(-8, -32); ctx.moveTo(-6, -32); ctx.lineTo(8, -74); ctx.lineTo(18, -28); }
    else { ctx.moveTo(-30, -22); ctx.quadraticCurveTo(-46, 10, -30, 22); ctx.lineTo(-14, -18); }
    ctx.fill();
    ctx.beginPath(); ctx.moveTo(20, -24); ctx.quadraticCurveTo(70, -26, 78, -4); ctx.lineTo(70, 4); ctx.lineTo(24, 6); ctx.fill();
    const jaw = (wolf ? Math.max(open, snap) : open) * 0.5;
    ctx.save(); ctx.translate(26, 8); ctx.rotate(jaw);
    ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(46, -6); ctx.quadraticCurveTo(48, 6, 40, 10); ctx.lineTo(-6, 16); ctx.fill();
    if (wolf && jaw > 0.05) { ctx.fillStyle = '#fff4e0'; ctx.globalAlpha = 1; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(8 + i * 12, -6); ctx.lineTo(13 + i * 12, -14); ctx.lineTo(18 + i * 12, -6); ctx.fill(); } ctx.fillStyle = PAL.shadow; ctx.globalAlpha = 0.93; }
    ctx.restore();
    // the eye is a gap between fingers: paper shows through; the wolf's glows amber
    ctx.globalAlpha = 1;
    ctx.fillStyle = wolf ? PAL.wolfEye : PAL.paper;
    oval(ctx, 18, -14, wolf ? 7 : 5, wolf ? 4 : 5); ctx.fill();
    if (wolf) { ctx.fillStyle = INK; oval(ctx, 19, -14, 2.5, 3.5); ctx.fill(); }
  } else if (type === 'bunny') {
    const hop = open * 16;
    ctx.translate(0, -hop);
    ctx.fillRect(-18, 24, 36, 120);
    ctx.beginPath(); ctx.ellipse(0, 6, 34, 30, 0, 0, Math.PI * 2); ctx.fill();
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      ctx.save(); ctx.translate(sgn * 12, -16); ctx.rotate(sgn * (0.15 + open * 0.25 + Math.sin(beat * 6) * 0.05));
      ctx.beginPath(); ctx.ellipse(0, -36, 9, 34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.fillStyle = PAL.paper; circle(ctx, 14, 0, 4.5); ctx.fill();
  } else if (type === 'bird') {
    // two crossed hands: a body and two flapping wings
    const flap = Math.sin(beat * Math.PI * 4) * 0.25 + open * 0.6;
    ctx.fillRect(-12, 20, 24, 120);
    ctx.beginPath(); ctx.ellipse(0, 6, 22, 16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(40, 6); ctx.lineTo(18, 12); ctx.fill(); // beak
    for (let sgn = -1; sgn <= 1; sgn += 2) {
      ctx.save(); ctx.translate(sgn * 8, 0); ctx.rotate(sgn * (-0.5 - flap));
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sgn * 30, -34, sgn * 70, -22); ctx.quadraticCurveTo(sgn * 40, -6, 0, 8); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.fillStyle = PAL.paper; circle(ctx, 10, 1, 3.5); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

/** An audience kid seen from behind: a bean head, ears, hands that clap overhead. */
function drawKid(ctx, x, y, color, style, act, scare, beat) {
  const shiver = scare > 0.05 ? Math.sin(beat * 40) * 2 * scare : 0;
  ctx.save(); ctx.translate(x + shiver, y);
  // shoulders + head from behind
  ctx.beginPath(); ctx.ellipse(0, 40, 78, 46, 0, Math.PI, 0); ctx.closePath(); inked(ctx, color === PAL.me ? '#2fa889' : '#6b4f8f');
  oval(ctx, 0, -40, 58, 56); inked(ctx, color);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; oval(ctx, -30, -70, 5, 9, -0.5); ctx.fill();
  if (style === 'cap') { // a cap worn backwards
    ctx.beginPath(); ctx.arc(0, -52, 56, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); inked(ctx, PAL.cap, 4);
    ctx.beginPath(); ctx.arc(0, -52, 12, Math.PI, 0); line(ctx, 3.5); // the snapback opening
    circle(ctx, 0, -108, 6); inked(ctx, PAL.cap, 3);
  } else if (style === 'pigtails') {
    for (let sgn = -1; sgn <= 1; sgn += 2) { circle(ctx, sgn * 58, -58, 18); inked(ctx, PAL.hair, 3.5); }
  } else {
    ctx.beginPath(); ctx.moveTo(-8, -94); ctx.quadraticCurveTo(0, -128, 14, -104); ctx.quadraticCurveTo(4, -100, -8, -94); inked(ctx, PAL.hair, 3);
  }
  // hands: wide apart while winding up, together over the head on the clap
  const up = act < 0 ? -act / 0.55 : 0, hit = Math.max(0, act);
  const spread = 70 + up * 30 - hit * 64;
  const hy = -10 - up * 60 - hit * 110;
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    ctx.beginPath(); ctx.moveTo(sgn * 50, 10); ctx.lineTo(sgn * spread * 0.9, hy + 20);
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 14; ctx.stroke();
    oval(ctx, sgn * spread * 0.9, hy + 14, 16, 20); inked(ctx, color, 4);
  }
  if (hit > 0.6) { // clap lines
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 22, hy - 22); ctx.lineTo(i * 34, hy - 40); ctx.stroke(); }
  }
  // covering their eyes? no: shoulders hunch when the wolf is near
  ctx.restore();
}

/** The kid from the front (menus): same cap, bean eyes, clapping. */
function drawKidFront(ctx, x, y, act, blink, bob) {
  const hit = Math.max(0, act);
  ctx.save(); ctx.translate(x, y - bob * 4);
  ctx.beginPath(); ctx.ellipse(0, -40, 58, 44, 0, Math.PI, 0); ctx.lineTo(58, 0); ctx.lineTo(-58, 0); ctx.closePath(); inked(ctx, '#2fa889');
  oval(ctx, 0, -116, 56, 54); inked(ctx, PAL.me);
  ctx.beginPath(); ctx.arc(0, -126, 56, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); inked(ctx, PAL.cap, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; oval(ctx, -30, -140, 5, 8, -0.5); ctx.fill();
  eyes(ctx, 0, -108, 16, 8, 0, blink, hit > 0.5);
  ctx.beginPath(); ctx.arc(0, -90, 9, 0.2, Math.PI - 0.2); line(ctx, 3.5);
  const spread = 70 - hit * 60, hy = -40 - hit * 40;
  for (let sgn = -1; sgn <= 1; sgn += 2) {
    ctx.beginPath(); ctx.moveTo(sgn * 44, -40); ctx.lineTo(sgn * spread, hy);
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.stroke(); ctx.strokeStyle = PAL.me; ctx.lineWidth = 14; ctx.stroke();
    oval(ctx, sgn * spread, hy, 14, 17); inked(ctx, PAL.me, 4);
  }
  ctx.restore();
}

// ─── Music: F major, brushes and a music box ─────────────────────────────────────
const CHORDS = [
  { root: 41, tones: [65, 69, 72, 76] },
  { root: 38, tones: [62, 65, 69, 72] },
  { root: 43, tones: [62, 65, 67, 70] },
  { root: 36, tones: [60, 64, 67, 70] },
];
const INST = {
  bass: { type: 'triangle', a: 0.006, r: 0.14, sus: 0.6, cutoff: 650, sub: 0.4 },
  bassVol: 0.42,
  pad: { type: 'sine', a: 0.01, r: 0.35, sus: 0.3, detune: 4 },
  padVol: 0.07,
  arp: { type: 'sine', a: 0.002, r: 0.35, sus: 0.1 },
  arpVol: 0.09,
  kit: { kick: 0.5, rim: 0.5, shaker: 0.85 },
};
const WALK = [[0, 0, 4], [4, 4, 4], [8, 7, 4], [12, 9, 4]];
const P_MAIN = pattern({
  kick: 'x.......x.......', rim: '....x.......x...', shaker: 'XoxoXoxoXoxoXoxo',
  bass: WALK, pad: [[0, 3], [6, 2], [10, 3]], arp: [[2, 3, 1, 1], [6, 2, 1, 1], [10, 1, 1, 1], [14, 2, 1, 1]],
});
const P_MAIN2 = pattern({
  kick: 'x.....x.x.......', rim: '....x.......x..o', shaker: 'XoxoXoxoXoxoXoxo',
  bass: WALK, pad: [[0, 3], [6, 2], [10, 3]], arp: [[0, 0, 1, 1], [2, 3, 1, 1], [4, 2, 1, 1], [6, 1, 1, 1], [8, 0, 1, 2], [10, 2, 1, 1], [12, 3, 1, 1], [14, 1, 1, 1]],
});
const P_FILL = pattern({
  kick: 'x.......x.......', rim: '....x...x.x.x.xx', shaker: 'XoxoXoxoXoxoXoxo',
  bass: [[0, 0, 4], [4, 4, 4], [8, 5, 4], [12, 7, 4]], pad: [[0, 8]],
});
const P_COUNT = pattern({ rim: 'x...x...x...x...', shaker: 'XoxoXoxoXoxoXoxo', bass: [[0, 0, 4], [8, 7, 4]] });
const P_OUTRO = pattern({ kick: 'x...............', rim: 'x...............', bass: [[0, 0, 12]], pad: [[0, 14]], arp: [[0, 0, 4, 1], [2, 1, 4, 1], [4, 2, 6, 1]] });

const WOOF = { type: 'sawtooth', a: 0.004, r: 0.08, sus: 0.7, glide: 0.62, glideT: 0.08, cutoff: 1100, q: 3 };
const BIP = { type: 'sine', a: 0.002, r: 0.06, sus: 0.5, glide: 1.4, glideT: 0.04 };
const TWEET = { type: 'sine', a: 0.002, r: 0.05, sus: 0.8, glide: 1.45, glideT: 0.05 };
const GROWL = { type: 'sawtooth', a: 0.05, r: 0.15, sus: 0.9, cutoff: 480, vib: 17, vibDepth: 0.09 };
const SNAP = { type: 'square', a: 0.002, r: 0.1, sus: 0.5, glide: 0.5, glideT: 0.1, cutoff: 900 };
const PHEW = { type: 'sine', a: 0.01, r: 0.15, sus: 0.6, glide: 0.6, glideT: 0.12 };
void SHAPE_DOT; void lerp; void hash; void blinkAt;
