// Pulse Parade — StageRunner: runs one minigame from title card to result screen.
//
// Timeline of a stage (audio clock):
//   now ── preroll (title card) ── beat −8 … −1 count-in ── beat 0 … endBeat ── results
// The preroll is sized so title card + count-in ≈ 5 seconds whatever the tempo.

import { Judge } from './judge.js';
import { COUNT_IN_BEATS } from './games/base.js';
import { font, numStr, clamp, roundRect } from './gfx.js';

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
    // ── title card during the preroll, then the count-in ──
    if (beat < 0.25) {
      const sinceStart = t - this.startTime;
      if (beat < -COUNT_IN_BEATS) {
        const k = clamp(sinceStart / 0.35, 0, 1);
        const out = clamp((beat + COUNT_IN_BEATS) / 0.5 + 1, 0, 1); // fades over the last half beat
        ctx.globalAlpha = 0.86 * k * (1 - out);
        ctx.fillStyle = '#140b26';
        ctx.fillRect(-hw, -hh, hw * 2, hh * 2);
        ctx.globalAlpha = k * (1 - out);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = meta.color || '#ffd23f';
        ctx.font = font(900, 64);
        ctx.fillText(meta.title, 0, -30);
        ctx.fillStyle = '#fff8ec';
        ctx.font = font(800, 26);
        ctx.fillText(meta.hint, 0, 30);
        ctx.globalAlpha = 1;
      } else {
        const inBeat = beat - Math.floor(beat);
        const pop = 1 + 0.35 * Math.exp(-inBeat * 7);
        const b = Math.floor(beat);
        const fade = beat > -0.25 ? clamp(1 - (beat + 0.25) / 0.5, 0, 1) : 1;
        ctx.globalAlpha = fade;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = '#1b1030';
        let txt;
        if (b < -4) txt = 'Ready?';
        else txt = COUNT_TXT[clamp(b + 4, 0, 3)];
        ctx.font = font(900, (b < -4 ? 54 : 90) * pop);
        const y = -hh * 0.55;
        ctx.strokeText(txt, 0, y);
        ctx.fillStyle = b < -4 ? '#fff8ec' : '#ffd23f';
        ctx.fillText(txt, 0, y);
        // 8 count-in dots
        for (let i = 0; i < 8; i++) {
          const lit = b >= -8 + i;
          ctx.fillStyle = lit ? '#ffd23f' : 'rgba(255,255,255,0.25)';
          ctx.beginPath(); ctx.arc(-105 + i * 30, y + 70, lit && b === -8 + i ? 9 * pop : 8, 0, 6.2832); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    // ── progress bar ──
    const game = this.game;
    const prog = clamp(beat / game.endBeat, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-hw, -hh, hw * 2, 6);
    ctx.fillStyle = meta.color || '#ffd23f';
    ctx.fillRect(-hw, -hh, hw * 2 * prog, 6);
    // ── combo counter (streak of Perfects) ──
    const combo = this.judge.combo;
    if (combo >= 3 && this.state !== 'done') {
      const s = 1 + this.comboPulse * 0.3;
      const x = -hw + 24, y = -hh + 60;
      ctx.save();
      ctx.translate(x, y); ctx.scale(s, s);
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round'; ctx.lineWidth = 8; ctx.strokeStyle = '#1b1030';
      ctx.font = font(900, 46);
      const str = numStr(combo);
      ctx.strokeText(str, 0, 0);
      ctx.fillStyle = combo >= 20 ? '#ff5fa2' : combo >= 10 ? '#ffd23f' : '#fff8ec';
      ctx.fillText(str, 0, 0);
      // measureText allocates a TextMetrics object: only measure when the number changes
      if (this.comboW.n !== combo) { this.comboW.n = combo; this.comboW.w = ctx.measureText(str).width; }
      const w = this.comboW.w;
      ctx.font = font(900, 18);
      ctx.lineWidth = 6;
      ctx.strokeText('COMBO', w + 8, 6);
      ctx.fillStyle = '#fff8ec';
      ctx.fillText('COMBO', w + 8, 6);
      ctx.restore();
    }
    if (this.autoplay) {
      ctx.textAlign = 'right'; ctx.textBaseline = 'top';
      ctx.font = font(900, 16); ctx.fillStyle = 'rgba(255,255,255,0.7)';
      roundRect(ctx, hw - 150, hh - 40, 130, 26, 13);
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText('AUTOPLAY', hw - 34, hh - 35);
    }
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
