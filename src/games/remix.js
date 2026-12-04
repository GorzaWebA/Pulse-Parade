// Bonus — Remix (132 BPM). Unlocked once all eight stages are cleared.
// Fifteen 8-beat chunks (cue bar + answer bar) from every minigame, back to back at a
// faster tempo over one shared groove. Each chunk is played by a real instance of that
// minigame in "remix mode": it builds its cues/notes from the chunk, renders its own
// scene, and judges through the shared Judge — so the timing rules never change.

import { Minigame } from './base.js';
import { pattern } from '../sequencer.js';
import { BlobBand } from './blobband.js';
import { PogoPals } from './pogopals.js';
import { DumplingLine } from './dumplingline.js';
import { EchoCats } from './echocats.js';
import { RocketBarber } from './rocketbarber.js';
import { NightDrummers } from './nightdrummers.js';
import { ShadowShow } from './shadowshow.js';
import { SkyShow } from './skyshow.js';
import { clamp, poster, INK, roundRect, line } from '../gfx.js';
import { drawLetters, measure } from '../lettering.js';

const BANNER = { fill: '#ffd23f', middle: true, align: 'center', shadow: 0 };
const REMIX_TAG = { fill: '#ff5fa2', middle: true, align: 'left', outline: 1.1, shadow: 0.6 };

const GAMES = { blobband: BlobBand, pogopals: PogoPals, dumpling: DumplingLine, echocats: EchoCats, shadow: ShadowShow, barber: RocketBarber, sky: SkyShow, night: NightDrummers };

// ─── Chart: [minigame, that minigame's phrase] — each entry is cue bar + answer bar ─
export const CHART = [
  ['blobband', [[0, 'G4'], [1, 'E4'], [2, 'G4'], [3, 'C5']]],
  ['pogopals', [0, 1, 2, 3]],
  ['dumpling', [0, 1, 2, 2.5, 3]],
  ['echocats', [0, 1, 2]],
  ['shadow', [[0, 'dog'], [1, 'wolf'], [2, 'dog'], [3, 'bunny']]],
  ['barber', [[0, 1], [2, 3]]],
  ['sky', [[1, 'P'], [2, 'P'], [3.5, 'W']]],
  ['night', [0, 0.5, 1, 2]],
  ['blobband', [[0, 'C5'], [0.5, 'C5'], [1, 'A4'], [2, 'G4']]],
  ['pogopals', [0, 1.5, 3]],
  ['shadow', [[0, 'bird'], [2, 'wolf'], [3, 'dog']]],
  ['echocats', [{ lob: 0 }, 2, 3]],
  ['sky', [[2, 'C'], [2.5, 'W'], [3, 'P']]],
  ['night', [0, 0.5, 1, 1.5, 2, 3]],
  ['blobband', [[0, 'E4'], [1, 'G4'], [1.5, 'A4'], [2.5, 'G4'], [3, 'C5']]],
];

export class Remix extends Minigame {
  static meta = {
    id: 'remix', title: 'Remix', bpm: 132, hint: 'Everyone, back to back', blurb: 'All eight, faster',
    color: '#ff5fa2', mechanic: 'tap + hold', remix: true,
  };

  static comments = {
    superb: ['The whole parade is dancing for you.', 'Six games in a row and you never slipped.'],
    flawless: 'A perfect Remix. The cast wants an encore.',
    ok: ['You kept up with the whole cast.', 'A wobbly encore, but the parade marched on.'],
    tryagain: ['The parade got out of step.', 'Every chunk shows you its pattern first. Watch, then play.'],
    rush: 'The faster tempo made you rush. Ride the groove.',
    drag: 'You trailed behind the faster tempo. Lean in.',
  };

  constructor(env) {
    super(env, {});
    this.subs = [];
    this.chunks = [];
    this.lastChunk = -1;
    this.grad = null; this.gradH = 0;
  }

  init() {
    const env = this.env;
    const inst = {};
    CHART.forEach(([id, phrase], i) => {
      const Cls = GAMES[id];
      let g = inst[id];
      if (!g) { g = inst[id] = new Cls(env, { remix: true }); this.subs.push(g); }
      const cueBar = i * 2;
      g.label(cueBar, 'cue', 'remix'); g.label(cueBar + 1, 'play', 'remix');
      g.addPhrase(phrase, cueBar * 4, cueBar * 4 + 4, 'remix', g.phraseCount++);
      this.chunks.push({ game: g, Cls, title: Cls.meta.title, color: Cls.meta.color });
    });
    this.chartBars = CHART.length * 2;
    this.endBeat = this.chartBars * 4 + 4;
    for (const g of this.subs) {
      g.sortEvents();
      g.chartBars = this.chartBars; g.endBeat = this.endBeat;
      for (const n of g.notes) this.notes.push(n);
      if (g.usesRelease) this.usesRelease = true;
    }
    super.init(); // count-in cues + the remix groove (the sub-games bring no music)
  }

  chart() { return []; }
  buildChart() { return this.chartBars; } // chart is built in init() above
  tempoMap() { return [{ beat: 0, bpm: Remix.meta.bpm }]; }

  song() {
    const bars = this.chartBars;
    return {
      length: bars + 1, chords: CHORDS, inst: INST,
      patternAt: (bar) => {
        if (bar < 0) return P_COUNT;
        if (bar >= bars) return bar === bars ? P_OUTRO : null;
        return bar % 8 === 7 ? P_FILL : bar >= 12 ? P_MAIN2 : P_MAIN;
      },
    };
  }

  resolveTimes() { super.resolveTimes(); for (const g of this.subs) g.resolveTimes(); }
  setJudge(j) { this.judge = j; for (const g of this.subs) g.setJudge(j); }

  scheduleBeats(until) {
    super.scheduleBeats(until);
    for (const g of this.subs) g.scheduleBeats(until);
  }

  chunkAt(beat) { return clamp(Math.floor(beat / 8), 0, this.chunks.length - 1); }

  onInput(kind, t) {
    const sub = this.chunks[this.chunkAt(this.cond.timeToBeat(t))].game;
    if (kind === 'release' && !sub.usesRelease) return null;
    const h = this.judge.input(kind, t);
    if (h) h.note.game.onHit(h.note, h.grade, h.err, t);
    else {
      this.judge.strayInput(t, this.cond.spbAt(0) * 0.75);
      sub.onStray(kind, t);
    }
    sub.onRaw(kind, t, h);
    return h;
  }

  onPause() { for (const g of this.subs) g.onPause(); }

  render(ctx, t, beat, view) {
    const ci = this.chunkAt(beat);
    const ch = this.chunks[ci];
    if (ci !== this.lastChunk) {
      // leaving a hold game mid-hold must not leave a razor whining
      if (this.lastChunk >= 0 && this.chunks[this.lastChunk].game !== ch.game) this.chunks[this.lastChunk].game.onPause();
      this.lastChunk = ci;
    }
    ch.game.render(ctx, t, beat, view);
    const hw = view.halfW, hh = view.halfH;
    // a quick diagonal wipe in the next game's colour across each chunk boundary
    const into = beat - ci * 8;              // beats into this chunk
    const next = this.chunks[ci + 1];
    const toNext = (ci + 1) * 8 - beat;      // beats until the next chunk
    let k = -1, col = '#fff';
    if (next && toNext < 0.25) { k = 1 - toNext / 0.25; col = next.color; }
    else if (ci > 0 && into < 0.25) { k = 1 + into / 0.25; col = ch.color; }
    if (k > 0 && beat >= 0) {
      const x = -hw - 300 + k * (hw + 300);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(x - 200, -hh); ctx.lineTo(x + 360, -hh); ctx.lineTo(x + 160, hh); ctx.lineTo(x - 400, hh); ctx.closePath(); ctx.fill();
    }
    // chunk banner: the name of the minigame you're about to play
    if (beat >= -0.5 && into < 1.5) {
      ctx.globalAlpha = clamp(1.5 - into, 0, 1);
      // a paper sticker behind the name, so it reads on every scene
      const bw = measure(ch.title, 24) + 44;
      roundRect(ctx, -bw / 2 + 5, -hh + 62, bw, 46, 16); ctx.fillStyle = INK; ctx.fill();
      roundRect(ctx, -bw / 2, -hh + 57, bw, 46, 16); ctx.fillStyle = '#fff4e0'; ctx.fill(); line(ctx, 3.5);
      BANNER.fill = ch.color;
      drawLetters(ctx, ch.title, 0, -hh + 80, 24, BANNER);
      ctx.globalAlpha = 1;
    }
    drawLetters(ctx, 'REMIX', -hw + 20, hh - 26, 16, REMIX_TAG);
  }

  static drawMascot(ctx, x, y, s, beat, t, bob) { BlobBand.drawMascot(ctx, x, y, s, beat, t, bob); }

  /** Stage-card poster: the whole cast lined up for the finale. */
  static drawThumb(ctx, w, h) {
    ctx.save();
    poster(ctx, w, h, '#ff8fbf', '#ff5fa2', '#fff4e0');
    ctx.fillStyle = '#5a2a7a'; ctx.fillRect(0, h * 0.86, w, h * 0.14);
    ctx.fillStyle = INK; ctx.fillRect(0, h * 0.86 - 2, w, 4);
    const list = [BlobBand, PogoPals, DumplingLine, EchoCats, ShadowShow, RocketBarber, SkyShow, NightDrummers];
    const sc = h / 400;
    list.forEach((S, i) => S.drawMascot(ctx, w * (0.07 + i * 0.122), h * 0.88, sc, 0.25, 0, 0.5));
    ctx.restore();
  }
}

// ─── Music: C major party groove (fits every chunk's melody) ─────────────────────
const CHORDS = [
  { root: 48, tones: [60, 64, 67] },
  { root: 45, tones: [57, 60, 64] },
  { root: 41, tones: [57, 60, 65] },
  { root: 43, tones: [55, 59, 62] },
];
const INST = {
  bass: { type: 'sawtooth', a: 0.003, r: 0.06, sus: 0.5, cutoff: 700, fenv: 2.8, fdecay: 0.08, q: 3 },
  bassVol: 0.22,
  pad: { type: 'sawtooth', a: 0.004, r: 0.14, sus: 0.3, cutoff: 2600, detune: 10 },
  padVol: 0.04,
  arp: { type: 'square', a: 0.002, r: 0.07, sus: 0.25, cutoff: 3200 },
  arpVol: 0.035,
  kit: { kick: 0.95, clap: 0.55, hat: 0.4, ohat: 0.35 },
};
const PUMP = [[0, 0, 1], [2, 12, 1], [4, 0, 1], [6, 12, 1], [8, 0, 1], [10, 12, 1], [12, 0, 1], [14, 12, 1]];
const P_MAIN = pattern({
  kick: 'x...x...x...x...', clap: '....x.......x...', ohat: '..x...x...x...x.', hat: 'oxo.oxo.oxo.oxo.',
  bass: PUMP, pad: [[2, 1], [6, 1], [10, 1], [14, 1]],
});
const P_MAIN2 = pattern({
  kick: 'x...x...x...x...', clap: '....x.......x...', ohat: '..x...x...x...x.', hat: 'xxxxxxxxxxxxxxxx',
  bass: PUMP, pad: [[2, 1], [6, 1], [10, 1], [14, 1]],
  arp: [[0, 0, 1, 1], [2, 1, 1, 1], [4, 2, 1, 1], [6, 3, 1, 1], [8, 2, 1, 1], [10, 1, 1, 1], [12, 0, 1, 1], [14, 2, 1, 1]],
});
const P_FILL = pattern({
  kick: 'x...x...x...x...', clap: '....x...x.x.xxxx', hat: 'x.x.x.x.',
  bass: PUMP, pad: [[2, 1], [6, 1]],
});
const P_COUNT = pattern({ kick: 'x...x...x...x...', hat: '..x...x...x...x.', bass: [[0, 0, 1], [4, 0, 1], [8, 0, 1], [12, 0, 1]] });
const P_OUTRO = pattern({ kick: 'x...............', crash: 'x...............', bass: [[0, 0, 12]], pad: [[0, 14]] });
