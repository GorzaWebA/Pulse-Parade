// Pulse Parade — the Conductor and the lookahead Scheduler.
//
// The Conductor is the ONLY place that converts between beats and audio time. Every
// minigame, the sequencer, the calibration metronome and the title screen use it, so all
// of them share one timing source: AudioContext.currentTime.
//
// ─── Tempo map math ───────────────────────────────────────────────────────────────
// A tempo map is a list of segments  { beat: b_i, bpm: B_i }  sorted by beat, b_0 = 0.
// Inside segment i the tempo is constant, so with spb_i = 60 / B_i seconds per beat:
//
//     T_i            = T_{i-1} + (b_i − b_{i−1}) · spb_{i−1}      (T_0 = 0)
//     time(b)        = origin + T_i + (b − b_i) · spb_i            for b_i ≤ b < b_{i+1}
//     beat(t)        = b_i + (t − origin − T_i) / spb_i            for T_i ≤ t−origin < T_{i+1}
//
// Beats before 0 (the count-in) use segment 0's tempo, so the formulas hold for b < 0.
// A tempo ramp (Night Drummers: 90 → 130 BPM) is written as one segment per beat whose
// BPM is the ramp's value at the middle of that beat — audibly smooth and still exact
// and invertible. `origin` is the audio time of beat 0.

export class Conductor {
  constructor() {
    this.origin = 0;
    this.segs = [{ beat: 0, bpm: 120, spb: 0.5, t: 0 }];
    this.lastIdx = 0;
  }

  /** map: [{beat, bpm}, ...]; the first entry is forced to beat 0. */
  setTempoMap(map) {
    const segs = [];
    let t = 0;
    for (let i = 0; i < map.length; i++) {
      const beat = i === 0 ? 0 : map[i].beat;
      if (i > 0) t += (beat - segs[i - 1].beat) * segs[i - 1].spb;
      segs.push({ beat, bpm: map[i].bpm, spb: 60 / map[i].bpm, t });
    }
    this.segs = segs;
    this.lastIdx = 0;
  }

  /** Constant-tempo convenience. */
  setBpm(bpm) { this.setTempoMap([{ beat: 0, bpm }]); }

  /** Start the song: beat 0 will sound at audio time `origin`. */
  start(origin) { this.origin = origin; this.lastIdx = 0; }

  // Index of the segment containing `beat` (cached walk; beats mostly move forward).
  segForBeat(beat) {
    const s = this.segs;
    let i = this.lastIdx;
    if (i >= s.length) i = s.length - 1;
    while (i > 0 && beat < s[i].beat) i--;
    while (i + 1 < s.length && beat >= s[i + 1].beat) i++;
    this.lastIdx = i;
    return s[i];
  }

  segForRel(rel) {
    const s = this.segs;
    let i = this.lastIdx;
    if (i >= s.length) i = s.length - 1;
    while (i > 0 && rel < s[i].t) i--;
    while (i + 1 < s.length && rel >= s[i + 1].t) i++;
    this.lastIdx = i;
    return s[i];
  }

  /** Audio time (s) at which `beat` happens. */
  beatToTime(beat) {
    const g = this.segForBeat(beat);
    return this.origin + g.t + (beat - g.beat) * g.spb;
  }

  /** Beat position (fractional) at audio time `time`. */
  timeToBeat(time) {
    const rel = time - this.origin;
    const g = this.segForRel(rel);
    return g.beat + (rel - g.t) / g.spb;
  }

  bpmAt(beat) { return this.segForBeat(beat).bpm; }
  spbAt(beat) { return this.segForBeat(beat).spb; }
}

/** Build a tempo map with linear ramps expanded into one segment per `step` beats. */
export function buildTempoMap(points, step = 1) {
  // points: [{beat, bpm, ramp?: true}] — a point with ramp:true ramps linearly from the
  // previous point's bpm to its own bpm over the beats in between.
  const map = [{ beat: 0, bpm: points[0].bpm }];
  const put = (beat, bpm) => {
    const last = map[map.length - 1];
    if (last.beat === beat) last.bpm = bpm; else map.push({ beat, bpm });
  };
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    if (b.ramp) {
      for (let x = a.beat; x < b.beat; x += step) {
        const mid = Math.min(x + step / 2, b.beat);
        put(x, a.bpm + (b.bpm - a.bpm) * ((mid - a.beat) / (b.beat - a.beat)));
      }
    }
    put(b.beat, b.bpm);
  }
  return map;
}

// ─── Lookahead scheduler ─────────────────────────────────────────────────────────
// "A tale of two clocks": a JS timer wakes up often (every 25 ms, plus every animation
// frame) and asks the current scene to schedule everything that falls inside
// [now, now + LOOKAHEAD) on the *audio* timeline. The timer's own jitter is irrelevant:
// it only decides when we LOOK, never when a sound PLAYS. The window must be longer than
// the worst wake-up gap (a dropped frame or two) so nothing is ever scheduled late.
export const LOOKAHEAD = 0.14;

export class Scheduler {
  constructor(audio) {
    this.audio = audio;
    this.cb = null;
    this.timer = 0;
    this.ticks = 0;
  }
  /** cb(untilAudioTime) — must be idempotent: schedule only what it has not yet. */
  start(cb) {
    this.cb = cb;
    if (!this.timer) this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }
  stop() { this.cb = null; if (this.timer) { clearInterval(this.timer); this.timer = 0; } }
  tick() {
    const a = this.audio;
    if (!this.cb || !a.ctx || a.ctx.state !== 'running') return;
    this.ticks++;
    this.cb(a.ctx.currentTime + LOOKAHEAD);
  }
}
