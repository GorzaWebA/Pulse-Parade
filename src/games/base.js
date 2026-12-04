// Pulse Parade — Minigame base class: the shared interface every stage implements.
//
//   init()                    build cues + notes from the chart, set up the music
//   scheduleBeats(audioTime)  schedule all music + cue sounds with time < audioTime
//   onInput(kind, time)       judge a press/release (time = offset-corrected audio time)
//   update(t, beat)           per-frame logic (miss sweep)
//   render(ctx, t, beat, view)
//   result()                  stats + rank + comment
//
// Charts are written in BEATS. A chart is a list of entries:
//   [pattern]                         one call-and-response: cue bar, then play bar
//   REST                              one bar of groove
//   { section, phrases: [p, p, …] }   call-and-response pairs tagged with a section name
//   { section, canon: [p, p, …] }     continuous: cue bar k+1 overlaps play bar k
// Subclasses implement addPhrase(pattern, cueBeat, playBeat, section, index) and push
// cue events (what the demonstrating character does) and notes (what the player does).

import { Sequencer } from '../sequencer.js';
import { GOOD } from '../judge.js';
import { SHAPE_STAR } from '../fx.js';

export const REST = Object.freeze({ rest: true });
export const T3 = 1 / 3; // triplet eighth
export const COUNT_IN_BEATS = 8;

export class Minigame {
  constructor(env, opts = {}) {
    this.env = env;
    this.audio = env.audio;
    this.cond = env.conductor;
    this.fx = env.fx;
    this.judge = null;
    this.remix = !!opts.remix;
    this.cues = [];
    this.notes = [];
    this.barInfo = [];     // barInfo[bar] = { role: 'cue'|'play'|'rest'|'canon', section, phrase }
    this.cueSched = 0;     // scheduling cursor into this.cues
    this.seq = null;
    this.endBeat = 0;
    this.chartBars = 0;
    this.phraseCount = 0;
    this.usesRelease = false;
    this.lastT = 0;
    this.onMissCb = (n) => n.game.onMiss(n);
    this._h = 0; // generic seek hints
  }

  // ─── Defaults a subclass overrides ───────────────────────────────────────────
  static meta = { id: 'base', title: 'Base', bpm: 120, hint: '' };
  tempoMap() { return [{ beat: 0, bpm: this.constructor.meta.bpm }]; }
  chart() { return []; }
  song() { return null; }
  addPhrase(/* pattern, cueBeat, playBeat, section, index */) {}
  playCue(/* cue, time */) {}
  onHit(/* note, grade, err, t */) {}
  onMiss(/* note */) {}
  onStray(/* kind, t */) {}
  onRaw(/* kind, t, hit */) {}
  onPause() {}
  render(/* ctx, t, beat, view */) {}

  // ─── Chart building ──────────────────────────────────────────────────────────
  init() {
    this.buildChart(this.chart());
    if (!this.remix) {
      // count-in: wood block on each of the 8 beats before beat 0
      for (let b = -COUNT_IN_BEATS; b < 0; b++) this.cue(b, 'count', { accent: (b + COUNT_IN_BEATS) % 4 === 0 });
      const song = this.song();
      if (song) { this.seq = new Sequencer(this.audio, this.cond, song); this.seq.start(-COUNT_IN_BEATS / 4); }
    }
    this.sortEvents();
  }

  buildChart(chart, startBar = 0) {
    let bar = startBar;
    let section = 'main';
    const pair = (p) => {
      this.label(bar, 'cue', section); this.label(bar + 1, 'play', section);
      this.addPhrase(p, bar * 4, bar * 4 + 4, section, this.phraseCount++);
      bar += 2;
    };
    for (const e of chart) {
      if (e === REST) { this.label(bar, 'rest', section); bar++; }
      else if (Array.isArray(e)) pair(e);
      else if (e.phrases) { section = e.section || section; for (const p of e.phrases) pair(p); }
      else if (e.canon) {
        section = e.section || section;
        for (let k = 0; k <= e.canon.length; k++) this.label(bar + k, k === 0 ? 'cue' : 'canon', section);
        for (let k = 0; k < e.canon.length; k++) {
          this.addPhrase(e.canon[k], (bar + k) * 4, (bar + k + 1) * 4, section, this.phraseCount++);
        }
        bar += e.canon.length + 1;
      }
    }
    this.chartBars = bar;
    this.endBeat = bar * 4 + 4; // one outro bar
    return bar;
  }

  label(bar, role, section) { this.barInfo[bar] = { role, section }; }
  info(bar) { return this.barInfo[bar] || OUTRO_INFO; }

  cue(beat, type, data) {
    const c = { beat, time: 0, type, done: false };
    if (data) Object.assign(c, data);
    this.cues.push(c);
    return c;
  }

  note(beat, kind = 'press', tag = '', data) {
    const n = { beat, time: 0, kind, tag, game: this, result: null, err: 0, hitAt: 0 };
    if (data) Object.assign(n, data);
    this.notes.push(n);
    return n;
  }

  sortEvents() {
    this.cues.sort((a, b) => a.beat - b.beat);
    this.notes.sort((a, b) => a.beat - b.beat || (a.kind === 'release' ? -1 : 1));
  }

  /** Convert beats to audio times. Call after the conductor has its origin. */
  resolveTimes() {
    for (const c of this.cues) c.time = this.cond.beatToTime(c.beat);
    for (const n of this.notes) n.time = this.cond.beatToTime(n.beat);
  }

  setJudge(j) { this.judge = j; }

  // ─── Shared interface ────────────────────────────────────────────────────────
  scheduleBeats(until) {
    if (this.seq) this.seq.schedule(until);
    const now = this.audio.ctx.currentTime;
    const cues = this.cues;
    while (this.cueSched < cues.length && cues[this.cueSched].time < until) {
      const c = cues[this.cueSched++];
      if (c.time < now - 0.03) continue; // too late to be in time: skip rather than flam
      if (c.type === 'count') this.audio.block(c.time, c.accent ? 0.9 : 0.6, 'sfx', c.accent ? 1.25 : 1);
      else this.playCue(c, c.time);
    }
  }

  onInput(kind, t, raw) {
    if (kind === 'release' && !this.usesRelease) return null;
    const h = this.judge.input(kind, t);
    if (h) h.note.game.onHit(h.note, h.grade, h.err, t);
    else {
      this.judge.strayInput(t, this.cond.spbAt(this.cond.timeToBeat(t)) * 0.75);
      this.onStray(kind, t);
    }
    this.onRaw(kind, t, h);
    return h;
  }

  update(t /*, beat */) {
    this.judge.sweep(t, this.onMissCb);
    this.lastT = t;
  }

  result() {
    const s = this.judge.stats();
    s.comment = this.comment(s);
    return s;
  }

  comment(s) {
    const C = this.constructor.comments || DEFAULT_COMMENTS;
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    if (s.rank === 'superb') return s.flawless && C.flawless ? C.flawless : pick(C.superb);
    if (s.faults >= 2 && C.fault) return C.fault;
    if (s.worstTag && C.tags && C.tags[s.worstTag]) return C.tags[s.worstTag];
    if (s.meanErrMs < -28) return C.rush || DEFAULT_COMMENTS.rush;
    if (s.meanErrMs > 28) return C.drag || DEFAULT_COMMENTS.drag;
    return pick(s.rank === 'ok' ? C.ok : C.tryagain);
  }

  // ─── Helpers for subclasses ──────────────────────────────────────────────────
  /** Index of the last item in a beat-sorted array with item.beat ≤ beat (−1 if none). */
  seek(arr, beat, hint) {
    let i = hint < arr.length ? hint : arr.length - 1;
    while (i >= 0 && arr[i].beat > beat) i--;
    while (i + 1 < arr.length && arr[i + 1].beat <= beat) i++;
    return i;
  }

  /** Standard hit feedback: pop-up text, ring, sparkle, shake. */
  hitFx(grade, err, x, y, color = '#ffffff') {
    const fx = this.fx;
    if (grade === 'perfect') {
      fx.pop('Perfect!', '', x, y, '#ffd23f', 34);
      fx.ring(x, y + 30, color, 24, 320, 7, 0.32);
      fx.burst(x, y + 30, 8, '#fff6b0', 260, SHAPE_STAR, 7, 0.5, 300);
      fx.kick(5);
    } else if (grade === 'good') {
      fx.pop('Good', err < 0 ? 'early' : 'late', x, y, '#3ee0b5', 30);
      fx.ring(x, y + 30, color, 18, 200, 4, 0.28);
      fx.kick(2);
    } else {
      fx.pop('Miss', '', x, y, '#ff5d5d', 30);
      fx.kick(7);
    }
  }

  /** Tiny high "ting" layered on perfect hits so every hit has an audio cue. */
  perfectTing(t) { this.audio.chime(t, 96, 0.22, 'sfx', 0.3, 0.25); }
}

const OUTRO_INFO = Object.freeze({ role: 'outro', section: 'outro' });

export const DEFAULT_COMMENTS = {
  superb: ['Superb groove!'],
  ok: ['Not bad at all.'],
  tryagain: ['The beat got away from you.'],
  rush: 'You were rushing ahead of the beat.',
  drag: 'You were dragging behind the beat.',
};

/** Helper: true if a note is still within reach of the player's input. */
export const reachable = (n, t) => !n.result && n.time + GOOD >= t;
