// Pulse Parade — judging and scoring.
//
// Hit windows (applied to  err = inputTime − noteTime, after latency offset):
//   |err| ≤ 45 ms  → Perfect
//   |err| ≤ 100 ms → Good
//   otherwise      → the input is a stray tap; a note nobody hit within +100 ms → Miss.
// An input is matched to the NEAREST unjudged note of the same kind (press/release)
// inside the Good window, which behaves well for dense eighth/triplet patterns.

export const PERFECT = 0.045;
export const GOOD = 0.1;
export const GOOD_WEIGHT = 0.6;
export const STRAY_WEIGHT = 0.5;
export const SUPERB_AT = 85;
export const OK_AT = 60;

export const RANKS = ['tryagain', 'ok', 'superb'];
export const RANK_LABEL = { tryagain: 'Try Again', ok: 'OK', superb: 'Superb' };
export const rankValue = (r) => Math.max(0, RANKS.indexOf(r));

export class Judge {
  /** notes: [{ time, kind, tag, ... }] sorted by time. Fields result/err are filled in. */
  constructor(notes) {
    this.notes = notes;
    for (const n of notes) { n.result = null; n.err = 0; }
    this.first = 0;
    this.perfect = 0; this.good = 0; this.miss = 0;
    this.stray = 0; this.strayCounted = 0;
    this.faults = 0;          // inputs the stage forbids (e.g. clapping for the wolf)
    this.combo = 0; this.maxCombo = 0;
    this.score = 0;
    this.errSum = 0; this.errN = 0;
    this.lastErr = null;      // seconds, last judged input (for HUD/debug)
    this.lastGrade = '';
    this.hit = { note: null, grade: '', err: 0 }; // reused result object
  }

  get total() { return this.notes.length; }
  get judged() { return this.perfect + this.good + this.miss; }

  /** Judge one input. Returns the reused `hit` object, or null for a stray input. */
  input(kind, t) {
    const notes = this.notes;
    let best = -1, bestAbs = GOOD + 1e-9;
    for (let i = this.first; i < notes.length; i++) {
      const n = notes[i];
      if (n.time - t > GOOD) break;            // sorted: everything after is too far ahead
      if (n.result || n.kind !== kind) continue;
      const d = Math.abs(t - n.time);
      if (d < bestAbs) { bestAbs = d; best = i; }
    }
    if (best < 0) return null;
    const n = notes[best];
    const err = t - n.time;
    const grade = bestAbs <= PERFECT ? 'perfect' : 'good';
    n.result = grade; n.err = err; n.hitAt = t;
    this.errSum += err; this.errN++;
    this.lastErr = err; this.lastGrade = grade;
    if (grade === 'perfect') {
      this.perfect++; this.combo++;
      this.score += 100 + Math.min(this.combo - 1, 20) * 5;
    } else {
      this.good++; this.combo = 0;
      this.score += 50;
    }
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    this.advance();
    const h = this.hit;
    h.note = n; h.grade = grade; h.err = err;
    return h;
  }

  /** Record an unmatched input. Counted against accuracy only when it lands within
   *  `near` seconds of some note (so tapping along during cue bars is harmless, but
   *  mashing through the play bars is not). Returns true if counted. */
  strayInput(t, near) {
    this.stray++;
    this.combo = 0;
    this.lastGrade = 'stray';
    const notes = this.notes;
    for (let i = Math.max(0, this.first - 8); i < notes.length; i++) {
      const d = notes[i].time - t;
      if (d > near) break;
      if (Math.abs(d) <= near) { this.strayCounted++; return true; }
    }
    return false;
  }

  /** A forbidden input (Shadow Show's wolf): costs exactly like a miss, breaks the combo. */
  fault() {
    this.faults++;
    this.combo = 0;
    this.lastGrade = 'fault';
  }

  /** Mark every unjudged note older than the Good window as missed. */
  sweep(t, onMiss) {
    const notes = this.notes;
    for (let i = this.first; i < notes.length; i++) {
      const n = notes[i];
      if (n.time + GOOD >= t) break;
      if (n.result) continue;
      n.result = 'miss'; n.err = 0;
      this.miss++; this.combo = 0;
      this.lastGrade = 'miss';
      if (onMiss) onMiss(n);
    }
    this.advance();
  }

  advance() {
    const notes = this.notes;
    while (this.first < notes.length && notes[this.first].result) this.first++;
  }

  /** Next unjudged note (for anticipation animations), or null. */
  next() { return this.first < this.notes.length ? this.notes[this.first] : null; }

  accuracy() {
    const denom = this.total + STRAY_WEIGHT * this.strayCounted + this.faults;
    return denom > 0 ? (100 * (this.perfect + GOOD_WEIGHT * this.good)) / denom : 0;
  }

  /** Final statistics. tag analysis finds the kind of note the player struggled with. */
  stats() {
    const acc = this.accuracy();
    const rank = acc >= SUPERB_AT ? 'superb' : acc >= OK_AT ? 'ok' : 'tryagain';
    const tags = {};
    for (const n of this.notes) {
      if (!n.tag) continue;
      const s = tags[n.tag] || (tags[n.tag] = { n: 0, w: 0 });
      s.n++;
      s.w += n.result === 'perfect' ? 1 : n.result === 'good' ? GOOD_WEIGHT : 0;
    }
    let worstTag = null, worst = 2;
    for (const k in tags) {
      const s = tags[k];
      if (s.n < 3) continue;
      const r = s.w / s.n;
      if (r < worst) { worst = r; worstTag = k; }
    }
    if (worst > 0.8) worstTag = null; // nothing really stood out
    return {
      perfect: this.perfect, good: this.good, miss: this.miss,
      stray: this.stray, strayCounted: this.strayCounted, total: this.total,
      accuracy: acc, score: this.score, rank, maxCombo: this.maxCombo,
      meanErrMs: this.errN ? (this.errSum / this.errN) * 1000 : 0,
      faults: this.faults,
      worstTag, flawless: this.miss === 0 && this.faults === 0 && this.total > 0,
    };
  }
}
