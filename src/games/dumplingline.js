// Stage 3 — Dumpling Line (120 BPM, with triplet-swing sections).
// Bao the bun drops dumplings onto the conveyor exactly one bar before they reach Chef
// Momo's cleaver — the rhythm of the "plops" IS the rhythm of the chops. Tap to chop.

import { Minigame, REST, T3 } from './base.js';
import { pattern } from '../sequencer.js';
import { SHAPE_DOT, SHAPE_CONFETTI } from '../fx.js';
import { action, pulse, eyes, blinkAt, oval, circle, vgrad, clamp, lerp, roundRect, shadow, easeIn, inked, line, INK, poster } from '../gfx.js';
import { drawLetters } from '../lettering.js';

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
    id: 'dumpling', title: 'Dumpling Line', bpm: 120, hint: 'Chop at the blade', blurb: 'Conveyor & swing',
    color: '#2a9d8f', mechanic: 'tap',
  };

  static comments = {
    superb: ['Every dumpling cut clean. Chef Momo is impressed.', 'Dinner service ran on your beat tonight.'],
    flawless: 'Nothing hit the floor. Bao is very proud.',
    ok: ['A few lopsided dumplings, but dinner is served.', 'The line kept moving. Chef nods.'],
    tryagain: ['More dumplings in the bin than on the plate.', 'Listen to the plops. They drop in the same rhythm you chop.'],
    tags: {
      swing: 'The swing section got away. Think long-short, long-short.',
      eighth: 'The quick double chops caught you. They come twice per beat.',
      rush: 'The non-stop rush was a lot. Chop what reaches the blade and ignore the new drops.',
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
    ctx.save(); ctx.translate(x, y); ctx.scale(s * 0.9, s * 0.9);
    shadow(ctx, 0, 0, 60, 10, 0.25);
    const f = beat - Math.floor(beat);
    drawChef(ctx, 0, 0, f > 0.6 ? (f - 0.6) / 0.4 : 0, f < 0.25 ? 1 - f / 0.25 : 0, '', blinkAt(t, 5), bob, true);
    ctx.restore();
  }

  /** Stage-card poster: Chef Momo winds up over a line of dumplings. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#3fb5a3', '#2a9d8f', '#fff4e0');
    ctx.fillStyle = PAL.counter; ctx.fillRect(0, h * 0.8, w, h * 0.2);
    ctx.fillStyle = INK; ctx.fillRect(0, h * 0.8 - 2, w, 4);
    ctx.translate(w / 2, h * 0.8); ctx.scale(h / 380, h / 380);
    roundRect(ctx, -300, -30, 400, 26, 13); inked(ctx, PAL.belt, 4);
    drawDumpling(ctx, -250, -30, 0, 1.1, 0, false, 0);
    drawDumpling(ctx, -160, -30, 0, 1.1, 0, false, 1);
    drawDumpling(ctx, -70, -30, 0, 1.1, 0, false, 2);
    drawChef(ctx, 180, -40, 1, 0, 'perfect', 0, 0);
    ctx.restore();
  }
}

// ─── Drawing ─────────────────────────────────────────────────────────────────────
function drawKitchen(ctx, hw, hh, beat, swing, rush) {
  // tiles
  ctx.fillStyle = PAL.tile;
  for (let x = -hw - ((hw + 1000) % 48); x < hw; x += 48) ctx.fillRect(x, -hh, 2, BELT_Y + hh);
  for (let y = -hh; y < BELT_Y; y += 48) ctx.fillRect(-hw, y, hw * 2, 2);
  // three paper lanterns, swinging on the beat and glowing brighter in the swing section
  for (let i = -1; i <= 1; i++) {
    const x = i * 230 + 30, swingA = Math.sin(beat * Math.PI + i) * 0.1;
    const glow = 0.22 + 0.3 * pulse(beat, 4) + (swing ? 0.25 : 0);
    ctx.save(); ctx.translate(x, -hh); ctx.rotate(swingA);
    const len = Math.max(40, hh - 250);
    ctx.fillStyle = INK; ctx.fillRect(-1.5, 0, 3, len);
    ctx.globalAlpha = glow; ctx.fillStyle = PAL.lanternGlow; circle(ctx, 0, len + 24, 52); ctx.fill();
    ctx.globalAlpha = 1;
    oval(ctx, 0, len + 24, 24, 28); inked(ctx, swing ? '#ff7a3d' : PAL.lantern, 4);
    ctx.strokeStyle = 'rgba(42,22,54,0.35)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, len + 24, 12, 27, 0, 0, 6.2832); ctx.stroke();
    roundRect(ctx, -12, len - 6, 24, 8, 3); inked(ctx, '#ffd23f', 3);
    roundRect(ctx, -12, len + 46, 24, 8, 3); inked(ctx, '#ffd23f', 3);
    ctx.restore();
  }
  // the chalkboard: it announces each section in chalk
  ctx.save();
  ctx.translate(-40, -78); ctx.rotate(-0.025);
  roundRect(ctx, -104, -44, 208, 88, 10); inked(ctx, '#8a5a3a', 4.5);
  roundRect(ctx, -92, -33, 184, 66, 6); ctx.fillStyle = '#2f4a3f'; ctx.fill(); line(ctx, 3);
  const word = swing ? 'SWING!' : rush ? 'RUSH!' : 'DUMPLINGS';
  drawLetters(ctx, word, 0, -4, swing || rush ? 28 : 21, CHALK);
  CHALK2.fill = swing ? '#ffb3d1' : rush ? '#ffe37a' : '#bfe8d6';
  drawLetters(ctx, swing ? 'LONG-SHORT' : rush ? 'NO STOPPING' : 'FRESH DAILY', 0, 22, 9, CHALK2);
  ctx.restore();
  // counter
  ctx.fillStyle = PAL.counterTop; ctx.fillRect(-hw, BELT_Y + 34, hw * 2, 14);
  ctx.fillStyle = PAL.counter; ctx.fillRect(-hw, BELT_Y + 48, hw * 2, hh);
  ctx.fillStyle = INK; ctx.fillRect(-hw, BELT_Y + 32, hw * 2, 3.5); ctx.fillRect(-hw, BELT_Y + 47, hw * 2, 3);
  ctx.fillStyle = 'rgba(42,22,54,0.18)';
  for (let x = -hw - ((hw + 1000) % 120); x < hw; x += 120) ctx.fillRect(x, BELT_Y + 60, 4, hh);
}
const CHALK = { fill: '#fff4e0', outline: 0, shadow: 0, middle: true, align: 'center', weight: 2 };
const CHALK2 = { fill: '#bfe8d6', outline: 0, shadow: 0, middle: true, align: 'center', weight: 2 };

function drawBelt(ctx, hw, hh, beat) {
  const L = DROP_X - 50, R = BLADE_X + 140;
  // legs first, so the belt sits on them
  roundRect(ctx, L + 28, BELT_Y + 24, 12, 26, 3); inked(ctx, '#3b3f4a', 3);
  roundRect(ctx, R - 40, BELT_Y + 24, 12, 26, 3); inked(ctx, '#3b3f4a', 3);
  roundRect(ctx, L, BELT_Y, R - L, 30, 15); ctx.fillStyle = PAL.belt; ctx.fill();
  // moving tread lines (belt speed = PPB per beat)
  ctx.save();
  ctx.beginPath(); ctx.rect(L + 12, BELT_Y + 2, R - L - 24, 26); ctx.clip();
  ctx.fillStyle = PAL.beltLine;
  const step = 34, off = ((beat * PPB) % step + step) % step;
  for (let x = L - step + off; x < R; x += step) ctx.fillRect(x, BELT_Y + 2, 6, 26);
  ctx.restore();
  roundRect(ctx, L, BELT_Y, R - L, 30, 15); line(ctx, 4.5);
  circle(ctx, L + 15, BELT_Y + 15, 10); inked(ctx, PAL.roller, 3.5);
  circle(ctx, R - 15, BELT_Y + 15, 10); inked(ctx, PAL.roller, 3.5);
  // a bin for the ones that get away
  roundRect(ctx, BLADE_X + 150, BELT_Y + 60, 90, 80, 10); inked(ctx, PAL.bin, 4);
  roundRect(ctx, BLADE_X + 144, BELT_Y + 54, 102, 14, 5); inked(ctx, '#7a5a42', 4);
  void hh; void hw;
}

/** A tall bamboo steamer that feeds the belt; Bao the bun rides on its lid. */
function drawChute(ctx, beat, drops, idx) {
  const x = DROP_X;
  // wall bracket holding the steamer up
  ctx.beginPath(); ctx.moveTo(x - 120, -60); ctx.lineTo(x - 40, -60); ctx.lineTo(x - 40, -40);
  ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = '#9aa3b5'; ctx.lineWidth = 5; ctx.stroke();
  roundRect(ctx, x - 64, -34, 128, 10, 4); inked(ctx, '#9aa3b5', 3.5);
  for (let k = 0; k < 3; k++) {
    const y = -112 + k * 26;
    roundRect(ctx, x - 46, y, 92, 26, 7); inked(ctx, k & 1 ? '#d9a35f' : '#e8b872', 4);
    ctx.fillStyle = 'rgba(42,22,54,0.3)'; ctx.fillRect(x - 40, y + 11, 80, 3);
  }
  roundRect(ctx, x - 26, -34, 52, 14, 5); inked(ctx, '#c98d52', 4); // spout
  // steam
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 3; i++) {
    const k = (((beat * 0.5 + i / 3) % 1) + 1) % 1; // beats are negative during the count-in
    circle(ctx, x + 50 + Math.sin(k * 6 + i) * 6, -100 - k * 70, 6 + k * 8); ctx.fill();
  }
  // Bao pushes on every drop
  let push = 0;
  if (drops && idx >= 0) {
    const d = beat - drops[idx].beat; // negative: about to land
    push = action(d + 0.3, 0.15, 0.4);
  }
  const by = -114 + push * 6;
  ctx.save(); ctx.translate(x, by); ctx.scale(1 - push * 0.12, 1 + push * 0.14);
  ctx.beginPath(); ctx.ellipse(0, -26, 40, 30, 0, Math.PI, 0); ctx.lineTo(40, -6); ctx.quadraticCurveTo(0, 2, -40, -6); ctx.closePath();
  inked(ctx, PAL.bao);
  ctx.strokeStyle = PAL.pleat; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, -46, 7, 0, Math.PI * 1.5); ctx.stroke();
  eyes(ctx, 0, -26, 12, 5.5, -0.6, 0, push > 0.3);
  ctx.fillStyle = '#ffb3a7'; oval(ctx, -22, -16, 6, 3.5); ctx.fill(); oval(ctx, 22, -16, 6, 3.5); ctx.fill();
  ctx.restore();
}

function drawDumpling(ctx, x, y, rot, scale, squash, sad, seed) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale * (1 + squash), scale * (1 - squash));
  ctx.fillStyle = 'rgba(42,22,54,0.2)'; oval(ctx, 0, 1, 30, 5); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-34, 0); ctx.bezierCurveTo(-34, -42, 34, -42, 34, 0); ctx.closePath();
  inked(ctx, PAL.dough, 3.5);
  // pleats along the top seam
  ctx.strokeStyle = PAL.pleat; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * 9, -31 + Math.abs(i) * 2); ctx.lineTo(i * 9 + 3, -21 + Math.abs(i) * 2); ctx.stroke(); }
  // face
  ctx.fillStyle = INK;
  oval(ctx, -9, -11, 2.4, 3.2); ctx.fill(); oval(ctx, 9, -11, 2.4, 3.2); ctx.fill();
  ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
  ctx.beginPath();
  if (sad) ctx.arc(0, -2, 4, Math.PI * 1.15, Math.PI * 1.85); else ctx.arc(0, -8, 4, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.restore();
  void seed;
}

function drawHalf(ctx, x, y, rot, side, scale) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(scale, scale);
  ctx.beginPath();
  if (side < 0) { ctx.moveTo(-34, 0); ctx.bezierCurveTo(-34, -42, 0, -38, 0, -31); ctx.lineTo(0, 0); }
  else { ctx.moveTo(34, 0); ctx.bezierCurveTo(34, -42, 0, -38, 0, -31); ctx.lineTo(0, 0); }
  ctx.closePath(); inked(ctx, PAL.dough, 3.5);
  roundRect(ctx, side < 0 ? -8 : 1, -26, 7, 24, 3); inked(ctx, '#e07a5f', 2.5); // filling
  ctx.restore();
}

function drawChef(ctx, x, belt, raise, chop, grade, blink, bob, mascot) {
  const baseY = mascot ? 0 : belt + 34;
  const sq = bob * 0.04 + chop * 0.06;
  ctx.save(); ctx.translate(x, baseY); ctx.scale(1 + sq, 1 - sq);
  // body
  oval(ctx, 0, -70, 60, 70); inked(ctx, PAL.chef);
  ctx.fillStyle = 'rgba(42,22,54,0.18)';
  for (let k = 0; k < 2; k++) { circle(ctx, 12, -88 + k * 28, 4); ctx.fill(); }
  roundRect(ctx, -30, -100, 60, 12, 5); inked(ctx, '#e63946', 3.5); // neckerchief
  // head
  const hy = -150 - raise * 4 + chop * 8;
  circle(ctx, 0, hy, 42); inked(ctx, PAL.skin);
  // toque
  ctx.beginPath();
  ctx.moveTo(-30, hy - 38); ctx.lineTo(-30, hy - 66);
  ctx.arc(-18, hy - 76, 18, Math.PI * 0.95, Math.PI * 1.75);
  ctx.arc(2, hy - 86, 22, Math.PI * 1.15, Math.PI * 1.9);
  ctx.arc(20, hy - 74, 18, Math.PI * 1.35, Math.PI * 0.1);
  ctx.lineTo(30, hy - 38); ctx.closePath();
  inked(ctx, PAL.chef);
  ctx.strokeStyle = 'rgba(42,22,54,0.35)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-28, hy - 46); ctx.lineTo(28, hy - 46); ctx.stroke();
  // face
  const happy = grade === 'perfect';
  eyes(ctx, -6, hy - 8, 15, 7, -1, grade === 'stray' ? 0.5 : blink, happy);
  ctx.beginPath(); ctx.ellipse(-19, hy + 14, 17, 8, 0.25, 0, 6.2832); inked(ctx, PAL.stache, 3);
  ctx.beginPath(); ctx.ellipse(7, hy + 14, 17, 8, -0.25, 0, 6.2832); inked(ctx, PAL.stache, 3);
  ctx.fillStyle = '#ff9f9f'; oval(ctx, -34, hy + 2, 7, 4); ctx.fill(); oval(ctx, 24, hy + 2, 7, 4); ctx.fill();
  ctx.restore();
  // arm + cleaver, posed by where the HAND goes. Three key poses, relative to the shoulder:
  //   rest   — cleaver held out low;  raised — wound up above the head;
  //   chop   — blade edge flat on the belt exactly at BLADE_X: the moment of the hit.
  // raise blends rest→raised as the dumpling approaches; chop (1 at the hit) blends to chop.
  const sx = x - 40, sy = baseY - 110;
  let px = lerp(REST_POSE[0], RAISE_POSE[0], raise), py = lerp(REST_POSE[1], RAISE_POSE[1], raise);
  let ang = lerp(REST_POSE[2], RAISE_POSE[2], raise);
  px = lerp(px, CHOP_POSE[0], chop); py = lerp(py, CHOP_POSE[1], chop); ang = lerp(ang, CHOP_POSE[2], chop);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + px, sy + py);
  ctx.strokeStyle = INK; ctx.lineWidth = 25; ctx.stroke(); ctx.strokeStyle = PAL.chef; ctx.lineWidth = 17; ctx.stroke();
  ctx.save(); ctx.translate(sx + px, sy + py); ctx.rotate(ang);
  // cleaver in hand-local space: handle to the left of the hand, blade beyond it, edge at y = 30
  roundRect(ctx, -36, -6, 40, 12, 5); inked(ctx, PAL.handle, 3);
  roundRect(ctx, -94, -26, 62, 56, 6); inked(ctx, PAL.cleaver, 4);
  ctx.fillStyle = PAL.cleaverEdge; ctx.fillRect(-91, 23, 56, 5);
  circle(ctx, -80, -12, 4); inked(ctx, '#9aa3b5', 2);
  circle(ctx, 0, 0, 11); inked(ctx, PAL.skin, 3.5);
  ctx.restore();
}

// Hand poses [dx, dy, angle] relative to the shoulder S = (CHEF_X − 40, BELT_Y − 76).
// The cleaver's edge centre is (−63, 30) in hand space, so with the hand at
// S + (BLADE_X − CHEF_X + 103, 44) the edge lands at (BLADE_X, BELT_Y − 2):
// flat on the belt, exactly where the dumpling is at the hit.
const CHOP_POSE = [BLADE_X - CHEF_X + 103, 44, 0];
const REST_POSE = [-46, 12, 0.2];
const RAISE_POSE = [-22, -64, 1.65];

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
