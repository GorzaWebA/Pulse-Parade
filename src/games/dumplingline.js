// Stage 3 — Dumpling Line (120 BPM, with triplet-swing sections).
// Bao the bun drops dumplings onto the conveyor exactly one bar before they reach Chef
// Momo's cleaver — the rhythm of the "plops" IS the rhythm of the chops. Tap to chop.

import { Minigame, REST, T3 } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_DOT, SHAPE_CONFETTI } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, vgrad, clamp, roundRect, shadow, easeIn } from '../gfx.js';

// ─── Chart: chop beats within the bar (dumplings drop one bar earlier) ─────────────
export const CHART = [
  { section: 'straight', phrases: [[0, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, 0.5, 1, 2], [0, 1, 1.5, 2, 3]] },
  REST,
  { section: 'swing', phrases: [
    [0, 2 * T3, 1, 2, 2 + 2 * T3, 3],
    [0, 1, 1 + 2 * T3, 2, 3],
    [0, T3, 2 * T3, 1, 2],
    [0, 2 * T3, 1, 1 + 2 * T3, 2, 3],
  ] },
  REST,
  { section: 'rush', canon: [[0, 1, 2, 3], [0, 0.5, 1, 2, 3], [0, 1, 2, 2.5, 3], [0, 1, 2, 3]] },
];

const PAL = {
  wallTop: '#2a9d8f', wallBot: '#8fd3c3', tile: 'rgba(255,255,255,0.16)', counter: '#7a4a2f', counterTop: '#a0673f',
  belt: '#3b3f4a', beltLine: '#585e6c', roller: '#9aa3b5', lantern: '#e63946', lanternGlow: '#ffb26b',
  dough: '#fff1d6', doughDark: '#e2c597', pleat: '#d9b77f', chef: '#ffffff', chefShade: '#dfe4ee', skin: '#ffcf9f',
  skinDark: '#e8a877', stache: '#5b3a29', cleaver: '#cfd6e3', cleaverEdge: '#ffffff', handle: '#6b3d22',
  bao: '#fff7ea', baoDark: '#efd9b8', ink: '#2b1d1a', sign: '#ff5fa2', steam: '#ffffff', bin: '#3a2a22',
};

const BELT_Y = 118;          // conveyor surface
const DROP_X = -300;         // where dumplings land
const BLADE_X = 168;         // where the cleaver falls
const PPB = (BLADE_X - DROP_X) / 4; // belt speed: exactly one bar from drop to blade
const CHEF_X = 262;

export class DumplingLine extends Minigame {
  static meta = {
    id: 'dumpling', title: 'Dumpling Line', bpm: 120, hint: 'Chop at the blade!', blurb: 'Conveyor & swing',
    color: '#2a9d8f', mechanic: 'tap',
  };

  static comments = {
    superb: ['Every dumpling perfectly halved. Chef Momo bows deeply.', 'A feast! The kitchen runs on your rhythm now.'],
    flawless: 'Zero dumplings on the floor. Bao is crying tears of broth.',
    ok: ['A few lopsided dumplings, but dinner is served.', 'The line kept moving. Chef nods, mostly approving.'],
    tryagain: ['Dumplings everywhere except the plate.', 'Listen to the plops: they drop in the same rhythm you chop.'],
    tags: {
      swing: 'The swing section bounced away from you. Think "LONG-short, LONG-short".',
      eighth: 'The quick double-chops caught you. They come twice as fast as the beat.',
      rush: 'The non-stop rush overwhelmed you. Chop what reaches the blade, ignore the new drops.',
    },
  };

  constructor(env, opts) {
    super(env, opts);
    this.drops = [];
    this.hDrop = 0; this.hNote = 0;
    this.chopAt = -99; this.chopGrade = '';
    this.grad = null; this.gradH = 0;
  }

  chart() { return CHART; }

  addPhrase(p, cueBeat, playBeat, section) {
    for (const b of p) {
      const n = this.note(playBeat + b, 'press',
        section === 'swing' ? 'swing' : section === 'rush' ? 'rush' : b % 1 ? 'eighth' : 'beat', { tilt: 0 });
      this.drops.push(this.cue(cueBeat + b, 'drop', { n, swing: section === 'swing' }));
    }
  }

  sortEvents() { super.sortEvents(); this.drops.sort((a, b) => a.beat - b.beat); }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        const i = this.info(bar);
        if (i.role === 'rest') return this.info(bar + 1).section === 'swing' ? P_FILL_SWING : P_FILL;
        return i.section === 'swing' ? P_SWING : i.section === 'rush' ? P_RUSH : P_MAIN;
      },
    };
  }

  playCue(c, t) {
    if (c.type !== 'drop') return;
    const a = this.audio;
    a.tone(t, 640, 0.03, 0.45, PLOP, 'sfx', -0.5);
    a.noise(t, 0.05, 0.12, 'lowpass', 900, 1, 'sfx', -0.5);
  }

  onHit(n, grade, err, t) {
    const a = this.audio, now = a.time;
    a.noise(now, 0.06, 0.5, 'bandpass', 2600, 1.4, 'sfx', 0.35);
    a.tone(now, 150, 0.03, 0.55, CHOP_BODY, 'sfx', 0.35);
    a.tone(now, 2400, 0.01, 0.12, SHING, 'sfx', 0.35);
    if (grade === 'perfect') this.perfectTing(now);
    this.chopAt = t; this.chopGrade = grade;
    n.tilt = err;
    this.hitFx(grade, err, BLADE_X, BELT_Y - 150, '#fff6b0');
    this.fx.burst(BLADE_X, BELT_Y - 20, grade === 'perfect' ? 10 : 5, PAL.steam, 160, SHAPE_DOT, 9, 0.7, -160);
    this.fx.burst(BLADE_X, BELT_Y - 12, 4, '#7ccf6b', 220, SHAPE_CONFETTI, 4, 0.5, 600); // scallion bits
  }

  onMiss() {
    const a = this.audio;
    a.thud(a.time, 0.8);
    this.fx.pop('Miss', '', BLADE_X, BELT_Y - 150, '#ff5d5d', 30);
    this.fx.kick(6);
  }

  onStray(kind, t) {
    this.chopAt = t; this.chopGrade = 'stray';
    this.audio.block(this.audio.time, 0.6, 'sfx', 0.55);
    this.fx.burst(BLADE_X, BELT_Y, 3, '#ffd23f', 200, SHAPE_DOT, 3, 0.3, 500);
  }

  // ─── Rendering ───────────────────────────────────────────────────────────────
  render(ctx, t, beat, view) {
    const hw = view.halfW, hh = view.halfH;
    if (this.gradH !== hh) { this.grad = vgrad(ctx, -hh, BELT_Y, [0, PAL.wallTop, 1, PAL.wallBot]); this.gradH = hh; }
    ctx.fillStyle = this.grad;
    ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
    const bar = Math.floor(beat / 4);
    const sec = beat < 0 ? 'straight' : this.info(bar).section;
    drawKitchen(ctx, hw, hh, beat, sec === 'swing', sec === 'rush');
    drawBelt(ctx, hw, hh, beat);

    // dumplings: falling from the chute, riding the belt, chopped or tumbling off
    const drops = this.drops;
    for (let i = 0; i < drops.length; i++) {
      const c = drops[i];
      const d = beat - c.beat;          // beats since it landed on the belt
      if (d < -0.3) break;
      const n = c.n;
      if (d > 6) continue;
      let x = DROP_X + d * PPB, y = BELT_Y;
      let rot = 0, scale = 1;
      if (d < 0) { // falling out of the chute
        const k = (d + 0.3) / 0.3;
        x = DROP_X; y = -40 + (BELT_Y + 40) * easeIn(k); scale = 0.85 + 0.15 * k;
      }
      const squash = d >= 0 && d < 0.25 ? Math.sin((d / 0.25) * Math.PI) * 0.25 : 0;
      if (n.result === 'perfect' || n.result === 'good') {
        const k = clamp((t - n.hitAt) / 0.5, 0, 1);
        if (k >= 1) continue;
        const hx = BLADE_X;
        drawHalf(ctx, hx - 10 - k * 120, BELT_Y - k * 60 + k * k * 140, -k * 3, -1, 1 - k * 0.3);
        drawHalf(ctx, hx + 10 + k * 120, BELT_Y - k * 80 + k * k * 160, k * 3, 1, 1 - k * 0.3);
        continue;
      }
      if (n.result === 'miss' || x > BLADE_X + 4) {
        // past the blade: roll on, then drop into the bin
        const over = x - (BLADE_X + 120);
        if (over > 0) { y += over * over * 0.02; rot = over * 0.03; x = BLADE_X + 120 + over * 0.5; }
        if (y > BELT_Y + 220) continue;
      }
      drawDumpling(ctx, x, y, rot, scale, squash, n.result === 'miss', beat + i * 0.37);
    }
    drawChute(ctx, beat, this.drops, this.seek(drops, beat + 0.3, this.hDrop));
    this.hDrop = Math.max(0, this.seek(drops, beat, this.hDrop));

    // chef: raises the cleaver as the next dumpling nears the blade, slams it on input
    const spb = this.cond.spbAt(beat);
    const since = (t - this.chopAt) / spb;
    const nx = this.judge.next();
    let raise = 0;
    if (nx && nx.game === this) { const dn = nx.beat - beat; if (dn < 0.6 && dn > -0.2) raise = clamp(1 - dn / 0.6, 0, 1); }
    let chop = 0;
    if (since >= 0 && since < 0.35) chop = 1 - since / 0.35;
    drawChef(ctx, CHEF_X, BELT_Y, raise, chop, since < 0.6 ? this.chopGrade : '', blinkAt(t, 5), pulse(beat, 6));
  }

  static drawMascot(ctx, x, y, s, beat, t, bob) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 0.75, s * 0.75);
    shadow(ctx, 0, 0, 60, 10, 0.25);
    const f = beat - Math.floor(beat);
    drawChef(ctx, 0, 0, f > 0.6 ? (f - 0.6) / 0.4 : 0, f < 0.25 ? 1 - f / 0.25 : 0, '', blinkAt(t, 5), bob, true);
    ctx.restore();
  }

  static drawThumb(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = vgrad(ctx, 0, h, [0, PAL.wallTop, 1, PAL.wallBot]); ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h * 0.42); ctx.scale(h / 470, h / 470);
    drawKitchen(ctx, 420, 240, 0, false, false);
    drawBelt(ctx, 420, 240, 0);
    drawDumpling(ctx, -220, BELT_Y, 0, 1, 0, false, 0);
    drawDumpling(ctx, -90, BELT_Y, 0, 1, 0, false, 1);
    drawDumpling(ctx, 40, BELT_Y, 0, 1, 0, false, 2);
    drawChute(ctx, 0, null, -1);
    drawChef(ctx, CHEF_X, BELT_Y, 1, 0, '', 0, 0);
    ctx.restore();
  }
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawKitchen(ctx, hw, hh, beat, swing, rush) {
  // tiles
  ctx.fillStyle = PAL.tile;
  for (let x = -hw - ((hw + 1000) % 48); x < hw; x += 48) ctx.fillRect(x, -hh, 2, BELT_Y + hh);
  for (let y = -hh; y < BELT_Y; y += 48) ctx.fillRect(-hw, y, hw * 2, 2);
  // shelf with jars
  ctx.fillStyle = PAL.counter; ctx.fillRect(-hw, -150, hw * 2, 10);
  for (let i = -6; i <= 6; i++) {
    const x = i * 90 + 20;
    if (x < -hw || x > hw) continue;
    ctx.fillStyle = i & 1 ? '#f4a261' : '#e9c46a';
    roundRect(ctx, x - 16, -196, 32, 46, 8); ctx.fill();
    ctx.fillStyle = '#264653'; ctx.fillRect(x - 18, -204, 36, 10);
  }
  // lanterns swinging on the beat
  for (let i = -2; i <= 2; i++) {
    const x = i * 150, swingA = Math.sin(beat * Math.PI) * 0.12;
    const glow = 0.25 + 0.35 * pulse(beat, 4) + (swing ? 0.25 : 0);
    ctx.save(); ctx.translate(x, -hh); ctx.rotate(swingA);
    const len = hh - 230;
    ctx.fillStyle = '#3a2a22'; ctx.fillRect(-1.5, 0, 3, len);
    ctx.globalAlpha = glow; ctx.fillStyle = PAL.lanternGlow; circle(ctx, 0, len + 22, 46); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = PAL.lantern;
    oval(ctx, 0, len + 22, 22, 26); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.fillRect(-12, len - 4, 24, 5); ctx.fillRect(-12, len + 44, 24, 5);
    ctx.restore();
  }
  // neon sign
  ctx.save();
  ctx.translate(-20, -50);
  ctx.globalAlpha = swing ? 1 : rush ? 0.9 : 0.35;
  const signCol = swing ? PAL.sign : rush ? '#ffd23f' : '#ffffff';
  ctx.strokeStyle = signCol; ctx.lineWidth = 4;
  roundRect(ctx, -70, -26, 140, 52, 14); ctx.stroke();
  ctx.fillStyle = signCol;
  ctx.font = '900 24px "Arial Rounded MT Bold", "Nunito", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(swing ? 'SWING!' : rush ? 'RUSH!' : 'OPEN', 0, 2);
  ctx.restore();
  // counter
  ctx.fillStyle = PAL.counterTop; ctx.fillRect(-hw, BELT_Y + 34, hw * 2, 14);
  ctx.fillStyle = PAL.counter; ctx.fillRect(-hw, BELT_Y + 48, hw * 2, hh);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = -hw - ((hw + 1000) % 120); x < hw; x += 120) ctx.fillRect(x, BELT_Y + 60, 4, hh);
}

function drawBelt(ctx, hw, hh, beat) {
  const L = DROP_X - 50, R = BLADE_X + 140;
  ctx.fillStyle = PAL.belt;
  roundRect(ctx, L, BELT_Y, R - L, 30, 15); ctx.fill();
  // moving tread lines (belt speed = PPB per beat)
  ctx.save();
  ctx.beginPath(); ctx.rect(L + 12, BELT_Y + 2, R - L - 24, 26); ctx.clip();
  ctx.fillStyle = PAL.beltLine;
  const step = 34, off = ((beat * PPB) % step + step) % step;
  for (let x = L - step + off; x < R; x += step) ctx.fillRect(x, BELT_Y + 2, 6, 26);
  ctx.restore();
  ctx.fillStyle = PAL.roller;
  circle(ctx, L + 15, BELT_Y + 15, 11); ctx.fill(); circle(ctx, R - 15, BELT_Y + 15, 11); ctx.fill();
  // legs
  ctx.fillStyle = '#2b2e36';
  ctx.fillRect(L + 30, BELT_Y + 30, 10, 20); ctx.fillRect(R - 40, BELT_Y + 30, 10, 20);
  // bin for the ones that get away
  ctx.fillStyle = PAL.bin;
  roundRect(ctx, BLADE_X + 150, BELT_Y + 60, 90, 80, 10); ctx.fill();
  ctx.fillStyle = '#54402f'; ctx.fillRect(BLADE_X + 144, BELT_Y + 56, 102, 12);
  void hh; void hw;
}

function drawChute(ctx, beat, drops, idx) {
  const x = DROP_X;
  ctx.fillStyle = '#c98d52';
  ctx.beginPath(); ctx.moveTo(x - 44, -120); ctx.lineTo(x + 44, -120); ctx.lineTo(x + 28, -40); ctx.lineTo(x - 28, -40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a8703d'; ctx.fillRect(x - 46, -124, 92, 12); ctx.fillRect(x - 30, -48, 60, 8);
  // Bao the bun sits on top and pushes on every drop
  let push = 0;
  if (drops && idx >= 0) {
    const d = beat - drops[idx].beat; // negative: about to land
    push = action(d + 0.3, 0.15, 0.4);
  }
  const by = -124 - 2 + push * 6;
  const sx = 1 - push * 0.12, sy = 1 + push * 0.14;
  ctx.save(); ctx.translate(x, by); ctx.scale(sx, sy);
  ctx.fillStyle = PAL.baoDark; oval(ctx, 0, -26, 40, 30); ctx.fill();
  ctx.fillStyle = PAL.bao; oval(ctx, -2, -29, 37, 27); ctx.fill();
  ctx.strokeStyle = PAL.pleat; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, -52, 7, 0, Math.PI * 1.5); ctx.stroke();
  eyes(ctx, 0, -28, 11, 5, -0.6, 0, push > 0.3, PAL.ink);
  ctx.fillStyle = '#ffb3a7'; oval(ctx, -20, -18, 6, 3.5); ctx.fill(); oval(ctx, 20, -18, 6, 3.5); ctx.fill();
  ctx.restore();
}

function drawDumpling(ctx, x, y, rot, scale, squash, sad, seed) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale * (1 + squash), scale * (1 - squash));
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; oval(ctx, 0, 0, 30, 5); ctx.fill();
  ctx.fillStyle = PAL.doughDark;
  ctx.beginPath(); ctx.moveTo(-34, 0); ctx.bezierCurveTo(-34, -40, 34, -40, 34, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.dough;
  ctx.beginPath(); ctx.moveTo(-31, -2); ctx.bezierCurveTo(-31, -36, 31, -36, 31, -2); ctx.closePath(); ctx.fill();
  // pleats along the top seam
  ctx.strokeStyle = PAL.pleat; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 9, -30 + Math.abs(i) * 2); ctx.lineTo(i * 9 + 3, -20 + Math.abs(i) * 2); ctx.stroke(); }
  // face
  ctx.fillStyle = PAL.ink;
  circle(ctx, -9, -11, 2.6); ctx.fill(); circle(ctx, 9, -11, 2.6); ctx.fill();
  ctx.strokeStyle = PAL.ink; ctx.lineWidth = 2;
  ctx.beginPath();
  if (sad) ctx.arc(0, -2, 4, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, -8, 4, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.restore();
  void seed;
}

function drawHalf(ctx, x, y, rot, side, scale) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.fillStyle = PAL.doughDark;
  ctx.beginPath();
  if (side < 0) { ctx.moveTo(-34, 0); ctx.bezierCurveTo(-34, -40, 0, -36, 0, -30); ctx.lineTo(0, 0); }
  else { ctx.moveTo(34, 0); ctx.bezierCurveTo(34, -40, 0, -36, 0, -30); ctx.lineTo(0, 0); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e07a5f'; // filling
  ctx.fillRect(side < 0 ? -6 : 0, -26, 6, 24);
  ctx.restore();
}

function drawChef(ctx, x, belt, raise, chop, grade, blink, bob, mascot) {
  const baseY = mascot ? 0 : belt + 34;
  const sq = bob * 0.04 + chop * 0.06;
  ctx.save(); ctx.translate(x, baseY); ctx.scale(1 + sq, 1 - sq);
  // body
  ctx.fillStyle = PAL.chefShade; oval(ctx, 0, -70, 62, 72); ctx.fill();
  ctx.fillStyle = PAL.chef; oval(ctx, -4, -74, 56, 66); ctx.fill();
  ctx.fillStyle = '#e63946'; ctx.fillRect(-30, -96, 60, 8); // neckerchief
  // head
  const hy = -150 - raise * 4 + chop * 8;
  ctx.fillStyle = PAL.skinDark; circle(ctx, 0, hy, 44); ctx.fill();
  ctx.fillStyle = PAL.skin; circle(ctx, -3, hy - 2, 41); ctx.fill();
  // toque
  ctx.fillStyle = PAL.chef;
  ctx.fillRect(-32, hy - 70, 64, 34);
  circle(ctx, -22, hy - 74, 20); ctx.fill(); circle(ctx, 0, hy - 84, 24); ctx.fill(); circle(ctx, 22, hy - 74, 20); ctx.fill();
  ctx.fillStyle = PAL.chefShade; ctx.fillRect(-32, hy - 44, 64, 8);
  // face
  const happy = grade === 'perfect';
  eyes(ctx, -6, hy - 8, 15, 7, -1, grade === 'stray' ? 0.5 : blink, happy, PAL.ink);
  ctx.fillStyle = PAL.stache;
  ctx.beginPath(); ctx.ellipse(-20, hy + 14, 18, 8, 0.25, 0, 6.2832); ctx.fill();
  ctx.beginPath(); ctx.ellipse(8, hy + 14, 18, 8, -0.25, 0, 6.2832); ctx.fill();
  ctx.fillStyle = '#ff9f9f'; oval(ctx, -34, hy + 2, 7, 4); ctx.fill(); oval(ctx, 22, hy + 2, 7, 4); ctx.fill();
  ctx.restore();
  // arm + cleaver: pivot at the shoulder; raised = wind-up, chop = slammed onto the belt
  const sx = x - 40, sy = baseY - 110;
  const ang = -0.2 - raise * 0.9 + chop * 1.5;
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(ang);
  ctx.strokeStyle = PAL.chef; ctx.lineWidth = 18; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-56, 6); ctx.stroke();
  ctx.fillStyle = PAL.skin; circle(ctx, -60, 6, 11); ctx.fill();
  ctx.fillStyle = PAL.handle; roundRect(ctx, -100, 0, 40, 12, 5); ctx.fill();
  ctx.fillStyle = PAL.cleaver; roundRect(ctx, -150, -14, 58, 52, 6); ctx.fill();
  ctx.fillStyle = PAL.cleaverEdge; ctx.fillRect(-150, 32, 58, 5);
  ctx.fillStyle = '#9aa3b5'; circle(ctx, -136, -2, 4); ctx.fill();
  ctx.restore();
}

// ─── Music: D dorian kitchen funk, with a 12-step swing groove ───────────────────
const CHORDS = [
  { root: 38, tones: [62, 65, 69, 72] },
  { root: 43, tones: [59, 62, 65, 69] },
  { root: 38, tones: [62, 65, 69, 72] },
  { root: 45, tones: [60, 64, 67, 69] },
];
const INST = {
  bass: { type: 'square', a: 0.003, r: 0.07, sus: 0.45, cutoff: 780, fenv: 3.2, fdecay: 0.07, sub: 0.5 },
  bassVol: 0.26,
  pad: { type: 'sine', a: 0.004, r: 0.28, sus: 0.25, detune: 4 },
  padVol: 0.07,
  arp: { type: 'triangle', a: 0.002, r: 0.12, sus: 0.2, cutoff: 2800 },
  arpVol: 0.05,
  kit: { kick: 0.9, snare: 0.55, hat: 0.45, clap: 0.5, cowbell: 0.4, shaker: 0.6 },
};
const P_MAIN = pattern({
  kick: 'x..x..x...x..x..', snare: '....x..o.o..x...', hat: 'XoxoXoxoXoxoXoxo',
  bass: [[0, 0, 2], [3, 12, 1], [6, 0, 2], [8, 10, 1], [10, 12, 1], [11, 7, 1], [14, 5, 2]],
  pad: [[2, 1], [7, 1], [12, 2]],
});
const P_RUSH = pattern({
  kick: 'x..x..x.x.x..x..', snare: '....x..o.o..x..o', clap: '....x.......x...', hat: 'XxxxXxxxXxxxXxxx', cowbell: 'x..x..x.',
  bass: [[0, 0, 2], [3, 12, 1], [6, 0, 2], [8, 10, 1], [10, 12, 1], [11, 7, 1], [14, 5, 2]],
  pad: [[2, 1], [7, 1], [12, 2]], arp: [[0, 0, 1], [2, 2, 1], [4, 3, 1], [6, 2, 1], [8, 0, 1], [10, 2, 1], [12, 3, 1], [14, 1, 1]],
});
// 12 steps = triplet eighths; "x.x" on a beat = swung long-short feel
const P_SWING = pattern({
  grid: 12,
  kick: 'x.....x..x..', snare: '...x.....x.o', hat: 'x.xx.xx.xx.x', shaker: '..x..x..x..x',
  bass: [[0, 0, 3], [3, 7, 3], [6, 10, 3], [9, 12, 2], [11, 11, 1]],
  pad: [[2, 1], [8, 1]],
});
const P_FILL = pattern({
  kick: 'x.......x.......', snare: '....x...xoxoXxXX', hat: 'x.x.x.x.',
  bass: [[0, 0, 2], [3, 12, 1], [6, 0, 2], [8, 7, 4], [12, 5, 4]],
});
const P_FILL_SWING = pattern({
  grid: 12, kick: 'x.....x.....', snare: '...x..x.xxxx', hat: 'x.xx.x',
  bass: [[0, 0, 3], [3, 7, 3], [6, 5, 3], [9, 3, 3]],
});
const P_COUNT = pattern({ kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', bass: [[0, 0, 2], [8, 0, 2]] });
const P_OUTRO = pattern({ kick: 'x...............', crash: 'x...............', bass: [[0, 0, 10]], pad: [[0, 12]] });

const PLOP = { type: 'sine', a: 0.002, r: 0.08, sus: 0.6, glide: 0.4, glideT: 0.07 };
const CHOP_BODY = { type: 'sine', a: 0.001, r: 0.12, sus: 0.6, glide: 0.45, glideT: 0.1 };
const SHING = { type: 'triangle', a: 0.001, r: 0.18, sus: 0.3 };
