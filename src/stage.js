// Pulse Parade — StageRunner: runs one minigame from title card to result screen.
//
// Timeline of a stage (audio clock):
//   now ── preroll (title card) ── beat −8 … −1 count-in ── beat 0 … endBeat ── results
// The preroll is sized so title card + count-in ≈ 5 seconds whatever the tempo.

import { Judge } from './judge.js';
import { COUNT_IN_BEATS } from './games/base.js';
import { numStr, clamp, roundRect, circle, line, INK } from './gfx.js';
import { drawLetters, measure } from './lettering.js';

export class StageRunner {
  constructor(app) {
    this.app = app;
    this.game = null;
    this.judge = null;
    this.state = 'idle';
    this.Stage = null;
    this.autoplay = false;
    this.autoIdx = 0;
    this.lastT = 0;
    this.comboShown = 0;
    this.comboPulse = 0;
    this.comboW = { n: -1, w: 0 };
    this.lastInput = { raw: 0, adj: 0, errMs: null, grade: '' };
    this.log = []; // scheduled vs judged times (debug / tests)
  }

  start(Stage, opts = {}) {
    const app = this.app;
    const { audio, conductor, fx, input, scheduler } = app;
    this.Stage = Stage;
    this.autoplay = !!opts.autoplay;
    audio.cut();
    fx.clear();
    fx.reducedMotion = app.settings.reducedMotion;
    fx.reducedFlash = app.settings.reducedFlash;

    const env = { audio, conductor, fx };
    const game = new Stage(env);
    this.game = game;
    game.init();
    conductor.setTempoMap(game.tempoMap());

    // Place beat 0 so that (title card + 8-beat count-in) lasts about 5 seconds.
    const countIn = COUNT_IN_BEATS * conductor.spbAt(-1);
    this.preroll = Math.max(0.4, 5 - countIn);
    const origin = audio.time + 0.12 + this.preroll + countIn;
    conductor.start(origin);
    game.resolveTimes();

    this.judge = new Judge(game.notes);
    game.setJudge(this.judge);
    this.autoIdx = 0;
    this.log.length = 0;
    this.comboShown = 0;
    this.lastT = audio.now();
    this.startTime = this.lastT;
    this.state = 'play';

    scheduler.start((until) => this.game && this.game.scheduleBeats(until));
    input.reset();
    input.handler = (kind, t, raw) => this.onInput(kind, t, raw);
    input.enabled = true;
  }

  onInput(kind, t, raw) {
    if (this.state !== 'play') return;
    const h = this.game.onInput(kind, t, raw);
    const L = this.lastInput;
    L.raw = raw; L.adj = t;
    if (h) {
      L.errMs = h.err * 1000; L.grade = h.grade;
      this.log.push({ kind, beat: h.note.beat, scheduled: h.note.time, input: t, errMs: h.err * 1000, grade: h.grade });
      if (this.app.debug) console.log(`[judge] ${kind} beat ${h.note.beat.toFixed(3)} scheduled ${h.note.time.toFixed(4)}s input ${t.toFixed(4)}s err ${(h.err * 1000).toFixed(1)}ms ${h.grade}`);
    } else if (kind === 'press' || this.game.usesRelease) {
      L.grade = 'stray';
    }
  }

  update(t) {
    if (this.state === 'done') { this.app.fx.update(t - this.lastT); this.lastT = t; return; }
    if (this.state !== 'play') return;
    const game = this.game;
    const beat = this.app.conductor.timeToBeat(t);
    if (this.autoplay) this.autoFeed(t);
    game.update(t, beat);
    const dt = t - this.lastT;
    this.lastT = t;
    this.app.fx.update(dt);
    const c = this.judge.combo;
    if (c !== this.comboShown) { if (c > this.comboShown) this.comboPulse = 1; this.comboShown = c; }
    this.comboPulse = Math.max(0, this.comboPulse - dt * 4);
    if (this.state === 'play' && beat >= game.endBeat) this.finish();
  }

  /** Autoplay (?autoplay): inject perfect inputs at the exact note times. */
  autoFeed(t) {
    const notes = this.judge.notes;
    const off = this.app.input.offset;
    while (this.autoIdx < notes.length && notes[this.autoIdx].time <= t) {
      const n = notes[this.autoIdx++];
      if (n.result) continue;
      this.app.input.inject(n.kind, n.time + off);
    }
  }

  render(ctx, view, t) {
    const game = this.game;
    if (!game) return;
    const beat = this.app.conductor.timeToBeat(t);
    game.render(ctx, t, beat, view);
    this.app.fx.render(ctx);
    this.drawOverlay(ctx, view, t, beat);
  }

  drawOverlay(ctx, view, t, beat) {
    const meta = this.Stage.meta;
    const hw = view.halfW, hh = view.halfH;
    const col = meta.color || '#ffd23f';
    // ── title card during the preroll, then the count-in ──
    if (beat < 0.25) {
      const sinceStart = t - this.startTime;
      if (beat < -COUNT_IN_BEATS) {
        const k = clamp(sinceStart / 0.3, 0, 1);
        const out = clamp((beat + COUNT_IN_BEATS) / 0.5 + 1, 0, 1); // fades over the last half beat
        ctx.globalAlpha = 0.7 * k * (1 - out);
        ctx.fillStyle = INK;
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
        ctx.globalAlpha = k * (1 - out);
        // a paper card, slapped on like a sticker
        const tw = Math.max(measure(meta.title, 44), measure(meta.hint, 18)) + 70;
        ctx.save(); ctx.rotate(-0.035); ctx.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
        roundRect(ctx, -tw / 2 + 6, -64 + 8, tw, 132, 22); ctx.fillStyle = INK; ctx.fill();
        roundRect(ctx, -tw / 2, -64, tw, 132, 22); ctx.fillStyle = '#fff4e0'; ctx.fill(); line(ctx, 4);
        drawLetters(ctx, meta.title, 0, -16, 44, { fill: col, middle: true, align: 'center' });
        drawLetters(ctx, meta.hint, 0, 36, 18, { fill: INK, outline: 0, shadow: 0, middle: true, align: 'center' });
        ctx.restore();
        ctx.globalAlpha = 1;
      } else {
        const inBeat = beat - Math.floor(beat);
        const pop = 1 + 0.3 * Math.exp(-inBeat * 7);
        const b = Math.floor(beat);
        const fade = beat > -0.25 ? clamp(1 - (beat + 0.25) / 0.5, 0, 1) : 1;
        ctx.globalAlpha = fade;
        const y = -hh * 0.55;
        if (b < -4) drawLetters(ctx, 'READY?', 0, y, 46 * pop, { fill: '#fff4e0', middle: true, align: 'center', wave: 3, phase: beat * 3 });
        else drawLetters(ctx, COUNT_TXT[clamp(b + 4, 0, 3)], 0, y, 76 * pop, { fill: '#ffd23f', middle: true, align: 'center' });
        // eight beads, one per count-in beat
        for (let i = 0; i < 8; i++) {
          const lit = b >= -8 + i;
          const r = lit && b === -8 + i ? 10 * pop : 9;
          circle(ctx, -105 + i * 30, y + 62, r);
          ctx.fillStyle = lit ? (i < 4 ? '#fff4e0' : '#ffd23f') : 'rgba(42,22,54,0.35)';
          ctx.fill(); line(ctx, 3.5);
        }
        ctx.globalAlpha = 1;
      }
    }
    // ── progress: a little marcher walking along the parade route ──
    const game = this.game;
    const prog = clamp(beat / game.endBeat, 0, 1);
    const pw = Math.min(260, hw * 0.7), px = -pw / 2, py = -hh + 22;
    roundRect(ctx, px, py - 5, pw, 10, 5); ctx.fillStyle = 'rgba(255,244,224,0.85)'; ctx.fill(); line(ctx, 3);
    if (prog > 0) { roundRect(ctx, px, py - 5, Math.max(10, pw * prog), 10, 5); ctx.fillStyle = col; ctx.fill(); line(ctx, 3); }
    circle(ctx, px + pw * prog, py - 2 - Math.abs(Math.sin(beat * Math.PI)) * 4, 8);
    ctx.fillStyle = '#fff4e0'; ctx.fill(); line(ctx, 3);
    // ── combo counter (streak of Perfects) ──
    const combo = this.judge.combo;
    if (combo >= 3 && this.state !== 'done') {
      const s = 1 + this.comboPulse * 0.3;
      ctx.save();
      ctx.translate(-hw + 22, -hh + 62); ctx.scale(s, s); ctx.rotate(-0.06);
      const str = numStr(combo);
      const w = drawLetters(ctx, str, 0, 0, 38, { fill: combo >= 20 ? '#ff5fa2' : combo >= 10 ? '#ffd23f' : '#fff4e0', middle: true, align: 'left' });
      drawLetters(ctx, 'COMBO', w + 10, 6, 15, { fill: '#fff4e0', middle: true, align: 'left', outline: 1.1, shadow: 0.7 });
      ctx.restore();
    }
    if (this.autoplay) drawLetters(ctx, 'AUTOPLAY', hw - 20, hh - 24, 14, { fill: '#fff4e0', align: 'right', middle: true, shadow: 0 });
  }

  pause() {
    if (this.state !== 'play') return false;
    this.state = 'paused';
    const app = this.app;
    app.input.enabled = false;
    app.input.reset();
    this.game.onPause();
    app.audio.suspend();
    return true;
  }

  resume() {
    if (this.state !== 'paused') return;
    const app = this.app;
    this.state = 'resuming';
    app.audio.resume().then(() => {
      if (this.state !== 'resuming') return;
      this.state = 'play';
      app.input.reset();
      app.input.enabled = true;
      app.scheduler.tick();
    });
  }

  finish() {
    const app = this.app;
    this.state = 'done';
    app.input.enabled = false;
    app.input.handler = null;
    const stats = this.game.result();
    stats.log = this.log;
    app.onStageFinished(this.Stage, stats);
  }

  stop() {
    const app = this.app;
    this.state = 'idle';
    app.input.enabled = false;
    app.input.handler = null;
    app.scheduler.stop();
    if (this.game) this.game.onPause();
    this.game = null;
  }

  debugLines() {
    if (!this.game) return '';
    const c = this.app.conductor;
    const t = this.app.audio.now();
    const beat = c.timeToBeat(t);
    const L = this.lastInput;
    const j = this.judge;
    return `beat           ${beat.toFixed(2)}  (bar ${Math.floor(beat / 4) + 1}, beat ${(((Math.floor(beat) % 4) + 4) % 4) + 1})\n` +
      `bpm            ${c.bpmAt(beat).toFixed(1)}\n` +
      `last input     ${L.errMs == null ? '—' : (L.errMs >= 0 ? '+' : '') + L.errMs.toFixed(1) + ' ms'}  ${L.grade}\n` +
      `notes          ${j.judged}/${j.total}  P${j.perfect} G${j.good} M${j.miss} stray ${j.stray}\n` +
      `combo          ${j.combo}  acc ${j.accuracy().toFixed(1)}%`;
  }
}

const COUNT_TXT = ['1', '2', '3', '4'];
