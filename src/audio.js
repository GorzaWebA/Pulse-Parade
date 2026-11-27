// Pulse Parade — audio engine.
//
// Owns the AudioContext, the mixing buses, every synthesized voice (drums, bass, pads,
// formant "singing", cartoon SFX) and the mapping between the two browser clocks.
//
// ─── The two clocks ────────────────────────────────────────────────────────────────
//   performance.now()  (ms)  Input events (e.timeStamp) and rAF are stamped with it.
//   ctx.currentTime    (s)   The audio render clock. Sample accurate, but it marks the
//                            block the audio thread is *rendering*, which reaches the
//                            speaker `outputLatency (+ baseLatency)` seconds later.
//
// Game logic lives on the audio clock. To judge an input or draw a frame we need
// "which audio-clock time is the player hearing right now?" — we call that heard time:
//
//     heard(perfMs) = perfMs / 1000 + perfToAudio
//
// perfToAudio is re-estimated every frame from ctx.getOutputTimestamp(), which returns a
// matched pair {contextTime (at the speaker), performanceTime}. Browsers without it fall
// back to  currentTime − outputLatency − baseLatency  at performance.now(). The estimate
// is smoothed with an EMA (both clocks tick at the same rate, so the mapping is a
// constant plus jitter) and re-snapped after big jumps (suspend/resume).
// Whatever the browser fails to report is absorbed by the user's calibrated offset.

const AC = window.AudioContext || window.webkitAudioContext;

const midiHz = new Float32Array(128);
for (let i = 0; i < 128; i++) midiHz[i] = 440 * Math.pow(2, (i - 69) / 12);
export const mtof = (m) => midiHz[m | 0] * Math.pow(2, (m - (m | 0)) / 12);

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** 'C4' → 60, 'F#3' → 54, 'Bb2' → 46 */
export function noteToMidi(name) {
  if (typeof name === 'number') return name;
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error('bad note ' + name);
  let n = NOTE_INDEX[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return n + (parseInt(m[3], 10) + 1) * 12;
}

// Vowel formants (F1, F2, F3 in Hz, and relative gains) for the singing / meowing voices.
const VOWELS = {
  a: [800, 1150, 2900, 1, 0.5, 0.25],
  e: [400, 1700, 2600, 1, 0.35, 0.2],
  i: [300, 2100, 2900, 1, 0.3, 0.2],
  o: [450, 800, 2830, 1, 0.55, 0.15],
  u: [325, 700, 2530, 1, 0.3, 0.1],
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicBus = null;
    this.sfxBus = null;
    this.noiseBuf = null;
    this.perfToAudio = 0;
    this.synced = false;
    this.frozen = false;
    this.frozenTime = 0;
    this.warm = 0;
    this.usingOutputTimestamp = false;
    this.vol = { master: 0.8, music: 0.8, sfx: 0.9 };
    this.hasPanner = false;
  }

  get ready() { return !!this.ctx; }
  get running() { return !!this.ctx && this.ctx.state === 'running'; }
  get time() { return this.ctx ? this.ctx.currentTime : 0; }

  /**
   * Create / unlock the AudioContext. MUST run synchronously inside a user-gesture
   * handler (pointerdown/keydown) — that is what iOS Safari and Chrome's autoplay
   * policy require.
   */
  unlock() {
    if (!AC) throw new Error('Web Audio is not supported in this browser.');
    if (!this.ctx) {
      // iOS 17+: play through the silent switch like a media app would.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
      try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { this.ctx = new AC(); }
      this.build();
    }
    const ctx = this.ctx;
    // Playing a 1-sample silent buffer inside the gesture unlocks output on iOS.
    const b = ctx.createBuffer(1, 1, ctx.sampleRate);
    const s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }

  build() {
    const ctx = this.ctx;
    this.hasPanner = typeof ctx.createStereoPanner === 'function';
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -14; this.comp.knee.value = 10; this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004; this.comp.release.value = 0.18;
    this.master = ctx.createGain();
    this.musicBus = ctx.createGain();
    this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(this.comp);
    this.comp.connect(ctx.destination);
    this.applyVolumes();
    // One shared white-noise buffer for every noise-based voice.
    const len = Math.floor(ctx.sampleRate * 1.0);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let seed = 12345;
    for (let i = 0; i < len; i++) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; d[i] = (seed / 0x3fffffff) - 1; }
  }

  /**
   * Silence everything already scheduled (quit / restart): fade the old music and sfx
   * buses out, detach them, and route future sounds through fresh buses. Scheduled
   * nodes still attached to the old buses play into nothing and are garbage-collected.
   */
  cut() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const b of [this.musicBus, this.sfxBus]) {
      b.gain.cancelScheduledValues(t);
      b.gain.setValueAtTime(b.gain.value, t);
      b.gain.linearRampToValueAtTime(0, t + 0.03);
      const old = b;
      setTimeout(() => { try { old.disconnect(); } catch (e) { /* ignore */ } }, 120);
    }
    this.musicBus = this.ctx.createGain();
    this.sfxBus = this.ctx.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.applyVolumes();
  }

  setVolumes(v) { Object.assign(this.vol, v); this.applyVolumes(); }
  applyVolumes() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Perceptual-ish curve: slider² so 50% sounds like "half".
    this.master.gain.setTargetAtTime(this.vol.master * this.vol.master, t, 0.02);
    this.musicBus.gain.setTargetAtTime(this.vol.music * this.vol.music * 0.9, t, 0.02);
    this.sfxBus.gain.setTargetAtTime(this.vol.sfx * this.vol.sfx, t, 0.02);
  }

  suspend() { return this.ctx && this.ctx.state === 'running' ? this.ctx.suspend() : Promise.resolve(); }
  resume() {
    if (!this.ctx) return Promise.resolve();
    this.synced = false; // snap the clock mapping on the next sync()
    return this.ctx.state !== 'running' ? this.ctx.resume() : Promise.resolve();
  }

  // ─── Clock mapping ──────────────────────────────────────────────────────────────
  /** Reported speaker delay of the context, in seconds. */
  outputLatency() {
    const c = this.ctx;
    return c ? (c.outputLatency || 0) + (c.baseLatency || 0) : 0;
  }

  /** Re-estimate perfToAudio. Call once per frame. While the context is suspended
   *  (pause, iOS interruption) heard time is frozen, exactly like the audio clock. */
  sync(perfNow = performance.now()) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      if (!this.frozen) { this.frozenTime = this.heardAt(perfNow); this.frozen = true; }
      return;
    }
    if (this.frozen) { this.frozen = false; this.synced = false; }
    let target;
    const ts = ctx.getOutputTimestamp ? ctx.getOutputTimestamp() : null;
    // While the output device warms up, contextTime sits at ~0 and is stale: ignore it.
    if (ts && ts.contextTime > 0.005 && ts.performanceTime > 0 &&
        Math.abs(ts.performanceTime - perfNow) < 1000) {
      // contextTime is the sample at the speaker at performanceTime.
      target = ts.contextTime - ts.performanceTime / 1000;
      this.usingOutputTimestamp = true;
    } else {
      target = ctx.currentTime - this.outputLatency() - perfNow / 1000;
      this.usingOutputTimestamp = false;
    }
    const diff = target - this.perfToAudio;
    if (!this.synced || Math.abs(diff) > 0.04) { this.perfToAudio = target; this.synced = true; this.warm = 0; }
    else {
      // EMA: averages out block-quantisation jitter. Converge fast for the first
      // frames after a (re)sync, then smooth heavily.
      this.perfToAudio += diff * (this.warm < 30 ? 0.3 : 0.05);
      this.warm++;
    }
  }

  /** Heard audio time for a performance.now()-clock timestamp (ms). */
  heardAt(perfMs) { return perfMs / 1000 + this.perfToAudio; }
  /** Heard audio time right now (frozen while the context is suspended). */
  now() { return this.frozen ? this.frozenTime : this.heardAt(performance.now()); }
  /** Inverse mapping, used by tests and autoplay to place synthetic events. */
  perfAt(audioTime) { return (audioTime - this.perfToAudio) * 1000; }

  // ─── Low-level building blocks ─────────────────────────────────────────────────
  out(bus, pan) {
    const dest = bus === 'music' ? this.musicBus : bus === 'raw' ? this.master : this.sfxBus;
    if (pan && this.hasPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      p.connect(dest);
      return p;
    }
    return dest;
  }

  /** Attack/decay envelope on a GainNode starting at t. */
  env(g, t, a, peak, d) {
    const p = g.gain;
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(peak, t + a);
    p.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  /**
   * Oscillator note. preset = { type, a, r, sus (0..1 hold level), glide (freq ratio),
   * glideT, cutoff, q, fenv (cutoff multiplier at attack), detune (cents, adds 2nd osc) }
   * dur is the held length; release r follows.
   */
  tone(t, freq, dur, vol, preset, bus = 'sfx', pan = 0) {
    const ctx = this.ctx;
    const P = preset || DEFAULT_TONE;
    const a = P.a ?? 0.005, r = P.r ?? 0.12, sus = P.sus ?? 0.7;
    const end = t + Math.max(dur, a) + r;
    const g = ctx.createGain();
    const gp = g.gain;
    gp.setValueAtTime(0.0001, t);
    gp.linearRampToValueAtTime(vol, t + a);
    if (dur > a) gp.setTargetAtTime(vol * sus, t + a, Math.max(0.01, dur * 0.35));
    gp.setTargetAtTime(0.0001, t + Math.max(dur, a), r / 4);
    let node = g;
    if (P.cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = P.ftype || 'lowpass';
      f.Q.value = P.q ?? 1;
      const c = P.cutoff;
      if (P.fenv) {
        f.frequency.setValueAtTime(c * P.fenv, t);
        f.frequency.exponentialRampToValueAtTime(c, t + (P.fdecay ?? 0.15));
      } else f.frequency.value = c;
      f.connect(g);
      node = f;
    }
    const mk = (det) => {
      const o = ctx.createOscillator();
      o.type = P.type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (P.glide) o.frequency.exponentialRampToValueAtTime(freq * P.glide, t + (P.glideT ?? dur));
      if (det) o.detune.value = det;
      if (P.vib) { // vibrato LFO
        const l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = P.vib; lg.gain.value = freq * (P.vibDepth ?? 0.02);
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end + 0.05);
      }
      o.connect(node); o.start(t); o.stop(end + 0.05);
      return o;
    };
    mk(P.detune ? -P.detune : 0);
    if (P.detune) mk(P.detune);
    if (P.sub) { // octave-down sine for weight
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(freq / 2, t);
      const sg = ctx.createGain(); sg.gain.value = P.sub;
      o.connect(sg); sg.connect(g); o.start(t); o.stop(end + 0.05);
    }
    g.connect(this.out(bus, pan));
    return g;
  }

  /** Filtered noise burst. */
  noise(t, dur, vol, ftype, freq, q = 1, bus = 'sfx', pan = 0, freqTo = 0, a = 0.001) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.loop = true; // with loop=true, start()'s duration argument is the total play time
    const f = ctx.createBiquadFilter();
    f.type = ftype; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    const g = ctx.createGain();
    this.env(g, t, a, vol, dur);
    s.connect(f); f.connect(g); g.connect(this.out(bus, pan));
    // random start offset so repeated hits do not sound identical
    s.start(t, (t * 7.31) % 0.8, dur + a + 0.05);
    return g;
  }

  // ─── Drum kit ───────────────────────────────────────────────────────────────────
  kick(t, vol = 1, bus = 'music', tune = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150 * tune, t);
    o.frequency.exponentialRampToValueAtTime(46 * tune, t + 0.11);
    const g = ctx.createGain();
    this.env(g, t, 0.002, vol, 0.32);
    o.connect(g); g.connect(this.out(bus)); o.start(t); o.stop(t + 0.4);
    this.noise(t, 0.012, vol * 0.25, 'highpass', 3000, 0.7, bus);
  }
  snare(t, vol = 1, bus = 'music', tone = 1) {
    this.noise(t, 0.16, vol * 0.7, 'bandpass', 1900 * tone, 0.6, bus);
    this.noise(t, 0.08, vol * 0.3, 'highpass', 5000, 0.7, bus);
    this.tone(t, 185 * tone, 0.03, vol * 0.45, SNARE_BODY, bus);
  }
  clap(t, vol = 1, bus = 'music') {
    for (let i = 0; i < 3; i++) this.noise(t + i * 0.011, 0.02, vol * 0.5, 'bandpass', 1300, 1.2, bus);
    this.noise(t + 0.03, 0.14, vol * 0.55, 'bandpass', 1200, 0.9, bus);
  }
  hat(t, vol = 1, bus = 'music', open = false) {
    this.noise(t, open ? 0.22 : 0.035, vol * 0.32, 'highpass', 7500, 0.8, bus, 0.15);
  }
  shaker(t, vol = 1, bus = 'music') { this.noise(t, 0.055, vol * 0.22, 'bandpass', 6500, 1.2, bus, -0.2, 0, 0.012); }
  rim(t, vol = 1, bus = 'music') {
    this.tone(t, 1750, 0.01, vol * 0.35, RIM, bus, 0.1);
    this.noise(t, 0.012, vol * 0.3, 'bandpass', 3500, 2, bus, 0.1);
  }
  block(t, vol = 1, bus = 'music', pitch = 1) { this.tone(t, 1050 * pitch, 0.01, vol * 0.55, BLOCK, bus); }
  tom(t, vol = 1, bus = 'music', freq = 140) {
    this.tone(t, freq * 1.6, 0.05, vol * 0.8, TOM, bus);
  }
  crash(t, vol = 1, bus = 'music') {
    this.noise(t, 1.1, vol * 0.3, 'highpass', 5000, 0.5, bus, 0, 0, 0.003);
    this.noise(t, 0.5, vol * 0.18, 'bandpass', 3000, 0.8, bus);
  }
  cowbell(t, vol = 1, bus = 'music') {
    this.tone(t, 800, 0.02, vol * 0.25, COWBELL, bus, -0.2);
    this.tone(t, 540, 0.02, vol * 0.25, COWBELL, bus, -0.2);
  }
  taiko(t, vol = 1, bus = 'music', pitch = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(120 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(62 * pitch, t + 0.18);
    const g = ctx.createGain();
    this.env(g, t, 0.003, vol, 0.55);
    o.connect(g); g.connect(this.out(bus)); o.start(t); o.stop(t + 0.62);
    this.noise(t, 0.12, vol * 0.45, 'lowpass', 900 * pitch, 0.8, bus, 0, 200);
    this.noise(t, 0.02, vol * 0.2, 'bandpass', 2400, 1.5, bus);
  }
  /** "ka" — rim of a festival drum */
  ka(t, vol = 1, bus = 'music') {
    this.tone(t, 1300, 0.01, vol * 0.35, BLOCK, bus, -0.15);
    this.noise(t, 0.03, vol * 0.25, 'bandpass', 2800, 3, bus, -0.15);
  }

  // ─── Melodic voices ─────────────────────────────────────────────────────────────
  /** Formant "singing" voice. vowel: a e i o u. */
  sing(t, midi, dur, vol, vowel = 'a', bus = 'sfx', pan = 0, opts = SING_DEFAULT) {
    const ctx = this.ctx;
    const f0 = mtof(midi);
    const end = t + dur + 0.12;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    // scoop up into the pitch like a singer
    o.frequency.setValueAtTime(f0 * (opts.scoop ?? 0.94), t);
    o.frequency.exponentialRampToValueAtTime(f0, t + 0.05);
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = opts.vib ?? 5.5;
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(f0 * 0.018, t + Math.min(0.25, dur));
    lfo.connect(lg); lg.connect(o.frequency);
    const out = ctx.createGain();
    const p = out.gain;
    p.setValueAtTime(0.0001, t);
    p.linearRampToValueAtTime(vol, t + 0.03);
    p.setTargetAtTime(vol * 0.75, t + 0.03, 0.1);
    p.setTargetAtTime(0.0001, t + dur, 0.04);
    const v = VOWELS[vowel] || VOWELS.a;
    const shift = opts.formant ?? 1;
    for (let i = 0; i < 3; i++) {
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = v[i] * shift; f.Q.value = 6 + i * 3;
      const fg = ctx.createGain(); fg.gain.value = v[3 + i] * 2.2;
      o.connect(f); f.connect(fg); fg.connect(out);
    }
    out.connect(this.out(bus, pan));
    o.start(t); o.stop(end); lfo.start(t); lfo.stop(end);
  }

  /** A cat "mew" — pitch arc plus a formant sweep i → a → u. */
  meow(t, vol = 1, pitch = 1, len = 0.32, bus = 'sfx', pan = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    const f = o.frequency;
    f.setValueAtTime(520 * pitch, t);
    f.exponentialRampToValueAtTime(820 * pitch, t + len * 0.35);
    f.exponentialRampToValueAtTime(480 * pitch, t + len);
    const b1 = ctx.createBiquadFilter(); b1.type = 'bandpass'; b1.Q.value = 5;
    b1.frequency.setValueAtTime(700, t);
    b1.frequency.linearRampToValueAtTime(1100, t + len * 0.4);
    b1.frequency.linearRampToValueAtTime(500, t + len);
    const b2 = ctx.createBiquadFilter(); b2.type = 'bandpass'; b2.Q.value = 7;
    b2.frequency.setValueAtTime(2400, t);
    b2.frequency.linearRampToValueAtTime(1500, t + len * 0.5);
    b2.frequency.linearRampToValueAtTime(900, t + len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.04);
    g.gain.setTargetAtTime(0.0001, t + len * 0.8, 0.05);
    o.connect(b1); o.connect(b2); b1.connect(g); b2.connect(g);
    g.connect(this.out(bus, pan));
    o.start(t); o.stop(t + len + 0.3);
  }

  /** Pogo spring: rising sine with a decaying wobble. */
  boing(t, vol = 1, pitch = 1, bus = 'sfx', pan = 0) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(560 * pitch, t + 0.16);
    const l = ctx.createOscillator(); l.frequency.value = 28;
    const lg = ctx.createGain();
    lg.gain.setValueAtTime(90 * pitch, t); lg.gain.exponentialRampToValueAtTime(2, t + 0.3);
    l.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain(); this.env(g, t, 0.004, vol * 0.5, 0.3);
    o.connect(g); g.connect(this.out(bus, pan));
    o.start(t); o.stop(t + 0.36); l.start(t); l.stop(t + 0.36);
  }

  /** Bell / chime (two inharmonic partials). */
  chime(t, midi, vol = 1, bus = 'sfx', pan = 0, decay = 0.9) {
    const f = mtof(midi);
    this.tone(t, f, 0.005, vol * 0.35, { type: 'sine', a: 0.002, r: decay, sus: 1 }, bus, pan);
    this.tone(t, f * 2.76, 0.005, vol * 0.12, { type: 'sine', a: 0.002, r: decay * 0.4, sus: 1 }, bus, pan);
  }

  /** Short rising/falling blip; handy for UI. */
  blip(t, f0, f1, dur, vol = 0.3, type = 'square', bus = 'sfx') {
    this.tone(t, f0, dur, vol, { type, a: 0.002, r: 0.04, sus: 1, glide: f1 / f0, glideT: dur, cutoff: 3500 }, bus);
  }

  /** The dull "you missed" thud. */
  thud(t, vol = 1) {
    this.tone(t, 130, 0.05, vol * 0.4, THUD, 'sfx');
    this.noise(t, 0.08, vol * 0.25, 'lowpass', 500, 1, 'sfx');
  }

  /** A sustained sound whose end is not known in advance (razor wind-up).
   *  Returns a handle with stop(t). The pitch rises toward the expected release. */
  whine(t, rampDur, vol = 0.3, bus = 'sfx', pan = 0, pitch = 1) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(110 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(880 * pitch, t + Math.max(0.1, rampDur));
    const o2 = ctx.createOscillator(); o2.type = 'square';
    o2.frequency.setValueAtTime(55 * pitch, t);
    o2.frequency.exponentialRampToValueAtTime(440 * pitch, t + Math.max(0.1, rampDur));
    const am = ctx.createOscillator(); am.frequency.setValueAtTime(18, t);
    am.frequency.linearRampToValueAtTime(60, t + Math.max(0.1, rampDur));
    // tremolo stage (0.65 ± 0.35) kept separate from the envelope so release is clean
    const amg = ctx.createGain(); amg.gain.value = 0.35;
    const trem = ctx.createGain(); trem.gain.value = 0.65;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(4200, t + Math.max(0.1, rampDur));
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.05);
    am.connect(amg); amg.connect(trem.gain);
    o.connect(f); o2.connect(f); f.connect(trem); trem.connect(g); g.connect(this.out(bus, pan));
    o.start(t); o2.start(t); am.start(t);
    const maxEnd = t + 8;
    o.stop(maxEnd); o2.stop(maxEnd); am.stop(maxEnd);
    return {
      stop(at) {
        g.gain.cancelScheduledValues(at);
        g.gain.setTargetAtTime(0.0001, at, 0.02);
        const e = at + 0.15;
        try { o.stop(e); o2.stop(e); am.stop(e); } catch (err) { /* already stopped */ }
      },
    };
  }
}

const DEFAULT_TONE = { type: 'sine' };
const SNARE_BODY = { type: 'triangle', a: 0.001, r: 0.09, sus: 0.3, glide: 0.8, glideT: 0.06 };
const RIM = { type: 'triangle', a: 0.001, r: 0.03, sus: 0.2 };
const BLOCK = { type: 'sine', a: 0.001, r: 0.06, sus: 0.3, glide: 0.92, glideT: 0.04 };
const TOM = { type: 'sine', a: 0.002, r: 0.3, sus: 0.5, glide: 0.62, glideT: 0.12 };
const COWBELL = { type: 'square', a: 0.001, r: 0.18, sus: 0.4, cutoff: 2500, ftype: 'bandpass', q: 2 };
const THUD = { type: 'square', a: 0.002, r: 0.12, sus: 0.5, glide: 0.55, glideT: 0.1, cutoff: 700 };
const SING_DEFAULT = {};
