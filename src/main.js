// Pulse Parade — boot, screen flow, and the render loop.
//
// The rAF loop only RENDERS (and nudges the scheduler). Game state is always derived
// from the audio clock: each frame asks audio.now() "what is the player hearing?",
// converts that to a beat with the conductor, and draws the scene for that instant.

import { AudioEngine } from './audio.js';
import { Conductor, Scheduler } from './conductor.js';
import { Input } from './input.js';
import { FX } from './fx.js';
import { UI } from './ui.js';
import { StageRunner } from './stage.js';
import { CalibrateScene } from './calibrate.js';
import { TitleScene } from './title.js';
import { settings, setSetting, recordResult, cleared, progress } from './save.js';
import { STAGES, REMIX_STAGE, ALL_STAGES } from './games/index.js';

const params = new URLSearchParams(location.search);

class App {
  constructor() {
    this.canvas = document.getElementById('view');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    this.view = { w: 0, h: 0, dpr: 1, scale: 1, halfW: 400, halfH: 300 };
    this.audio = new AudioEngine();
    this.conductor = new Conductor();
    this.scheduler = new Scheduler(this.audio);
    this.input = new Input(this.audio);
    this.fx = new FX();
    this.stages = STAGES;
    this.allStages = ALL_STAGES;
    this.ui = new UI(this);
    this.title = new TitleScene(this, STAGES);
    this.runner = new StageRunner(this);
    this.calib = new CalibrateScene(this);
    this.scene = this.title;
    this.mode = 'start';
    this.debug = params.has('debug');
    this.autoplay = params.has('autoplay');
    this.currentStage = null;
    this.calibReturn = 'title';
    this.fps = 60; this.lastFrame = 0; this.debugAt = 0;
    this.settings = settings();
    this.loop = this.loop.bind(this);
  }

  boot() {
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 150));
    this.input.attach();
    this.input.onKey = (code, e) => this.onKey(code, e);
    this.ui.init();
    this.ui.setDebug(this.debug);
    this.applySettings();
    document.getElementById('btn-start').addEventListener('click', () => this.unlockAndGo());
    // Any key on the start screen counts as the unlocking gesture too.
    this.input.onAnyGesture = (e) => {
      if (this.mode === 'start' && e.type === 'keydown' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault(); this.unlockAndGo();
      }
      // iOS can drop the context into "interrupted"; a tap brings it back.
      if (this.audio.ready && this.audio.ctx.state !== 'running' && this.mode !== 'paused' && this.mode !== 'start') {
        this.audio.ctx.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.onHidden(); else this.onVisible(); });
    window.addEventListener('blur', () => this.onHidden());
    window.addEventListener('pagehide', () => this.onHidden());
    if (params.has('test')) window.__pp = this;
    requestAnimationFrame(this.loop);
  }

  /** First user gesture: create/unlock the AudioContext, then show the title. */
  unlockAndGo() {
    if (this.mode !== 'start') return;
    try { this.audio.unlock(); } catch (e) {
      this.ui.btnText(document.querySelector('.start-cta'), 'This browser has no Web Audio');
      return;
    }
    this.audio.ctx.onstatechange = () => {
      const st = this.audio.ctx.state;
      if (st !== 'running' && this.mode === 'stage') this.pause();
    };
    this.applySettings();
    this.mode = 'title';
    const s = params.get('stage');
    if (s) {
      const Stage = this.allStages.find((S) => S.meta.id === s);
      if (Stage) { this.playStage(Stage); return; }
    }
    this.go('title');
  }

  applySettings() {
    const s = this.settings;
    this.audio.setVolumes({ master: s.master, music: s.music, sfx: s.sfx });
    this.input.offset = s.offsetMs / 1000;
    this.fx.reducedMotion = !!s.reducedMotion;
    this.fx.reducedFlash = !!s.reducedFlash;
    document.body.classList.toggle('reduced-motion', !!s.reducedMotion);
  }

  // ─── Screen flow ───────────────────────────────────────────────────────────
  go(name) {
    if (name === 'calib') { this.calibReturn = this.ui.current === 'settings' ? 'settings' : 'title'; this.startCalibration(); return; }
    if (this.mode === 'stage' || this.mode === 'paused' || this.mode === 'results') this.runner.stop();
    if (this.mode === 'calib') this.calib.stop();
    this.mode = name;
    this.scene = this.title;
    const resume = this.audio.ready ? this.audio.resume() : Promise.resolve();
    resume.then(() => this.title.startMusic());
    this.ui.show(name);
  }

  isUnlocked(Stage) {
    if (params.has('unlockall')) return true;
    if (progress()[Stage.meta.id]) return true; // anything already played stays open
    if (Stage === REMIX_STAGE) return STAGES.every((S) => cleared(S.meta.id));
    const i = STAGES.indexOf(Stage);
    return i <= 0 || cleared(STAGES[i - 1].meta.id);
  }

  playStage(Stage) {
    this.title.stopMusic();
    if (this.mode === 'calib') this.calib.stop();
    this.runner.stop();
    this.currentStage = Stage;
    this.mode = 'stage';
    this.scene = this.runner;
    this.ui.show('stage');
    const go = () => this.runner.start(Stage, { autoplay: this.autoplay });
    if (this.audio.ctx.state !== 'running') this.audio.resume().then(go); else go();
  }

  playNext() {
    const list = this.allStages;
    const i = list.indexOf(this.currentStage);
    const next = list[i + 1];
    if (next && this.isUnlocked(next)) this.playStage(next); else this.go('select');
  }

  restart() { if (this.currentStage) this.playStage(this.currentStage); }

  pause() {
    if (this.mode !== 'stage') return;
    if (this.runner.pause()) { this.mode = 'paused'; this.ui.show('pause'); }
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'stage';
    this.ui.show('stage');
    this.runner.resume();
  }

  quitStage() {
    this.runner.stop();
    this.go('select');
  }

  onStageFinished(Stage, stats) {
    const id = Stage.meta.id;
    const wasUnlocked = this.allStages.map((S) => this.isUnlocked(S));
    const { newBest } = recordResult(id, stats);
    let unlocked = '';
    this.allStages.forEach((S, i) => { if (!wasUnlocked[i] && this.isUnlocked(S)) unlocked = S.meta.title; });
    const list = this.allStages;
    const next = list[list.indexOf(Stage) + 1];
    this.mode = 'results';
    this.lastStats = stats;
    this.playJingle(stats.rank);
    this.ui.showResults(Stage, stats, { unlocked, newBest, next: next && this.isUnlocked(next) });
  }

  playJingle(rank) {
    const a = this.audio, t = a.time + 0.25;
    const P = { type: 'triangle', a: 0.004, r: 0.35, sus: 0.6 };
    if (rank === 'superb') {
      [72, 76, 79, 84, 88].forEach((m, i) => a.tone(t + i * 0.09, 440 * Math.pow(2, (m - 69) / 12), 0.12, 0.25, P, 'sfx'));
      [72, 76, 79, 84].forEach((m) => a.tone(t + 0.5, 440 * Math.pow(2, (m - 69) / 12), 0.6, 0.12, P, 'sfx'));
      a.crash(t + 0.5, 0.6, 'sfx');
    } else if (rank === 'ok') {
      [67, 72].forEach((m, i) => a.tone(t + i * 0.16, 440 * Math.pow(2, (m - 69) / 12), 0.14, 0.25, P, 'sfx'));
      [64, 67, 72].forEach((m) => a.tone(t + 0.34, 440 * Math.pow(2, (m - 69) / 12), 0.45, 0.12, P, 'sfx'));
    } else {
      const S = { type: 'sawtooth', a: 0.01, r: 0.2, sus: 0.8, cutoff: 1200, vib: 6, vibDepth: 0.02 };
      [62, 61, 60].forEach((m, i) => a.tone(t + i * 0.3, 440 * Math.pow(2, (m - 69) / 12), 0.25, 0.14, S, 'sfx'));
      a.tone(t + 0.9, 440 * Math.pow(2, (59 - 69) / 12), 0.8, 0.14, { ...S, glide: 0.94, glideT: 0.8 }, 'sfx');
    }
  }

  // ─── Calibration ───────────────────────────────────────────────────────────
  startCalibration() {
    this.title.stopMusic();
    this.mode = 'calib';
    this.scene = this.calib;
    this.ui.show('calib');
    const go = () => this.calib.start();
    if (this.audio.ctx.state !== 'running') this.audio.resume().then(go); else go();
  }

  leaveCalibration(save) {
    if (save && this.calib.result) {
      setSetting('offsetMs', this.calib.result.offsetMs);
      setSetting('calibrated', true);
      this.applySettings();
    }
    this.calib.stop();
    this.go(this.calibReturn);
  }

  // ─── Focus / visibility fail-safe ──────────────────────────────────────────
  onHidden() {
    if (this.mode === 'stage') this.pause();
    else if (this.mode === 'calib' && this.calib.state === 'run') this.startCalibrationLater = true;
    if (this.mode !== 'paused' && this.audio.ready && this.mode !== 'stage') this.audio.suspend();
  }

  onVisible() {
    if (this.mode === 'paused' || this.mode === 'start') return;
    if (this.audio.ready) this.audio.resume().then(() => {
      if (this.mode === 'calib' && this.startCalibrationLater) { this.startCalibrationLater = false; this.calib.start(); }
    });
  }

  onKey(code) {
    if (code === 'KeyD') {
      this.debug = !this.debug;
      this.ui.setDebug(this.debug);
    } else if (code === 'Escape' || code === 'KeyP') {
      if (this.mode === 'stage') this.pause();
      else if (this.mode === 'paused') this.resume();
      else if (code === 'Escape' && this.mode === 'calib') this.leaveCalibration(false);
      else if (code === 'Escape' && (this.mode === 'select' || this.mode === 'settings')) this.go('title');
    }
  }

  // ─── Rendering ─────────────────────────────────────────────────────────────
  resize() {
    const v = this.view;
    const w = window.innerWidth, h = window.innerHeight;
    // Cap the backing store so phones with DPR 3 stay at 60 fps.
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w * h * dpr * dpr > 2.4e6) dpr = Math.max(1, Math.sqrt(2.4e6 / (w * h)));
    v.w = w; v.h = h; v.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    // Logical scene space: origin at the centre; the essential area is 640×600 units
    // and always fits on screen. Wider/taller screens simply see more background.
    v.scale = Math.min(w / 640, h / 600);
    v.halfW = w / 2 / v.scale;
    v.halfH = h / 2 / v.scale;
  }

  loop(ts) {
    requestAnimationFrame(this.loop);
    const perf = performance.now();
    const dtF = perf - this.lastFrame; this.lastFrame = perf;
    if (dtF > 0 && dtF < 200) this.fps += (1000 / dtF - this.fps) * 0.05;
    this.audio.sync(perf);
    this.scheduler.tick(); // extra wake-up; the 25 ms interval also ticks
    const t = this.audio.ready ? this.audio.now() : perf / 1000;
    const scene = this.scene;
    scene.update(t);
    // the logo bobs on the menu music's beat (or a steady 100 BPM before audio starts)
    if (this.mode === 'start' || this.mode === 'title') {
      const b = this.title.beatAt(t);
      this.ui.beatLogo(Math.exp(-(b - Math.floor(b)) * 6));
    }
    const ctx = this.ctx, v = this.view;
    const fx = this.fx;
    const sx = scene === this.runner ? fx.shakeX : 0, sy = scene === this.runner ? fx.shakeY : 0;
    ctx.setTransform(v.dpr * v.scale, 0, 0, v.dpr * v.scale, v.dpr * (v.w / 2 + sx * v.scale), v.dpr * (v.h / 2 + sy * v.scale));
    scene.render(ctx, v, t);
    if (scene === this.runner) {
      ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      fx.renderFlash(ctx, v.w, v.h);
    }
    if (this.debug && perf - this.debugAt > 100) {
      this.debugAt = perf;
      this.ui.debugText(this.debugText(t));
    }
    void ts;
  }

  debugText(t) {
    const a = this.audio;
    if (!a.ready) return 'audio: locked (tap to start)';
    const c = a.ctx;
    let s = `audio ctx time ${c.currentTime.toFixed(4)} s  [${c.state}, ${c.sampleRate} Hz]\n` +
      `heard time     ${t.toFixed(4)} s  (${a.usingOutputTimestamp ? 'getOutputTimestamp' : 'latency estimate'})\n` +
      `out latency    ${(a.outputLatency() * 1000).toFixed(1)} ms   offset ${(this.input.offset * 1000).toFixed(0)} ms\n` +
      `fps            ${this.fps.toFixed(0)}   sched ticks ${this.scheduler.ticks}\n`;
    if (this.scene === this.runner) s += this.runner.debugLines();
    else s += `beat           ${this.conductor.timeToBeat(t).toFixed(2)}  (${this.mode})`;
    return s;
  }
}

const app = new App();
app.boot();
