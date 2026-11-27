// Pulse Parade — pattern sequencer for the synthesized backing tracks.
//
// A song is data:
//   {
//     inst:   { bass, pad, arp, lead presets (see AudioEngine.tone) + volumes, kit tuning },
//     chords: [{ root: <bass midi>, tones: [midi, ...] }, ...]   one per bar, cycling,
//     patternAt(bar) -> compiled pattern | null,     melodyAt(bar) -> [[step, midi, len]] | null
//   }
// A pattern is a bar of steps (16 = straight sixteenths, 12 = triplet/swing grid):
//   { grid: 16, kick: 'x...x...', snare: '....X...', bass: [[step, semitones, len]],
//     pad: [[step, len]], arp: [[step, chordToneIndex, len, octave]] }
// Drum strings: X = accent, x = normal, o = ghost, anything else = rest.
//
// Every step's audio time comes from conductor.beatToTime(), so the band follows tempo
// ramps exactly and stays locked to the gameplay cues.

const DRUMS = ['kick', 'snare', 'clap', 'hat', 'ohat', 'shaker', 'rim', 'block', 'tom', 'ltom',
  'crash', 'cowbell', 'taiko', 'ka'];

/** Pre-compile a readable pattern into per-step lookup arrays (done once, not per frame). */
export function pattern(p) {
  const grid = p.grid || 16;
  const out = { grid, drums: [], bass: bucket(grid, p.bass), pad: bucket(grid, p.pad),
    arp: bucket(grid, p.arp), name: p.name || '' };
  for (const name of DRUMS) {
    const s = p[name];
    if (!s) continue;
    const v = new Float32Array(grid);
    for (let i = 0; i < grid && i < s.length; i++) {
      const c = s[i];
      v[i] = c === 'X' ? 1 : c === 'x' ? 0.78 : c === 'o' ? 0.4 : 0;
    }
    out.drums.push([name, v]);
  }
  return out;
}

function bucket(grid, list) {
  if (!list) return null;
  const b = new Array(grid);
  for (let i = 0; i < grid; i++) b[i] = null;
  for (const ev of list) {
    const s = ev[0];
    if (s < 0 || s >= grid) continue;
    (b[s] || (b[s] = [])).push(ev);
  }
  return b;
}

export class Sequencer {
  constructor(audio, conductor, song) {
    this.a = audio;
    this.c = conductor;
    this.song = song;
    this.bar = 0;
    this.step = 0;
    this.notes = 0; // count of scheduled step events (debug)
  }

  /** Begin scheduling at `bar` (may be negative for the count-in). */
  start(bar) { this.bar = bar; this.step = 0; }

  chordAt(bar) {
    const ch = this.song.chords;
    if (this.song.chordAt) return this.song.chordAt(bar);
    return ch[((bar % ch.length) + ch.length) % ch.length];
  }

  /** Schedule every step whose time is < until. Idempotent: walks a cursor forward. */
  schedule(until) {
    const song = this.song;
    const now = this.a.ctx.currentTime;
    for (let guard = 0; guard < 512; guard++) {
      if (song.length != null && this.bar >= song.length) return;
      const pat = song.patternAt(this.bar);
      const grid = pat ? pat.grid : 16;
      const beat = this.bar * 4 + (this.step * 4) / grid;
      const t = this.c.beatToTime(beat);
      if (t >= until) return;
      // Never schedule something that should already have sounded (e.g. after a hitch).
      if (t > now - 0.03) {
        if (pat) this.playStep(pat, this.step, beat, t);
        const mel = song.melodyAt ? song.melodyAt(this.bar) : null;
        if (mel) this.playMelody(mel, grid, this.step, beat, t);
      }
      if (++this.step >= grid) { this.step = 0; this.bar++; }
    }
  }

  stepDur(beat, steps, grid) {
    return this.c.beatToTime(beat + (steps * 4) / grid) - this.c.beatToTime(beat);
  }

  playStep(pat, step, beat, t) {
    const a = this.a, inst = this.song.inst, kit = inst.kit || EMPTY;
    const dv = inst.drumVol ?? 1;
    for (let i = 0; i < pat.drums.length; i++) {
      const d = pat.drums[i];
      const v = d[1][step];
      if (!v) continue;
      const vol = v * dv * (kit[d[0]] ?? 1);
      switch (d[0]) {
        case 'kick': a.kick(t, vol, 'music', kit.kickTune || 1); break;
        case 'snare': a.snare(t, vol, 'music', kit.snareTone || 1); break;
        case 'clap': a.clap(t, vol); break;
        case 'hat': a.hat(t, vol, 'music', false); break;
        case 'ohat': a.hat(t, vol, 'music', true); break;
        case 'shaker': a.shaker(t, vol); break;
        case 'rim': a.rim(t, vol); break;
        case 'block': a.block(t, vol, 'music', kit.blockPitch || 1); break;
        case 'tom': a.tom(t, vol, 'music', kit.tomHz || 160); break;
        case 'ltom': a.tom(t, vol, 'music', (kit.tomHz || 160) * 0.66); break;
        case 'crash': a.crash(t, vol); break;
        case 'cowbell': a.cowbell(t, vol); break;
        case 'taiko': a.taiko(t, vol, 'music', kit.taikoPitch || 1); break;
        case 'ka': a.ka(t, vol); break;
      }
      this.notes++;
    }
    const chord = (pat.bass || pat.pad || pat.arp) ? this.chordAt(this.bar) : null;
    if (pat.bass && pat.bass[step]) {
      for (const ev of pat.bass[step]) {
        const midi = chord.root + ev[1];
        a.tone(t, mtofCached(midi), this.stepDur(beat, ev[2], pat.grid), inst.bassVol ?? 0.5, inst.bass, 'music', 0);
        this.notes++;
      }
    }
    if (pat.pad && pat.pad[step]) {
      for (const ev of pat.pad[step]) {
        const dur = this.stepDur(beat, ev[1], pat.grid);
        const vol = (inst.padVol ?? 0.12) * (ev[2] ?? 1);
        for (let k = 0; k < chord.tones.length; k++) {
          a.tone(t, mtofCached(chord.tones[k]), dur, vol, inst.pad, 'music', (k - 1) * 0.25);
        }
        this.notes++;
      }
    }
    if (pat.arp && pat.arp[step]) {
      for (const ev of pat.arp[step]) {
        const tones = chord.tones;
        const midi = tones[ev[1] % tones.length] + 12 * ((ev[3] || 0) + Math.floor(ev[1] / tones.length));
        a.tone(t, mtofCached(midi), this.stepDur(beat, ev[2], pat.grid), inst.arpVol ?? 0.12, inst.arp, 'music', 0.2);
        this.notes++;
      }
    }
  }

  playMelody(mel, grid, step, beat, t) {
    const inst = this.song.inst;
    for (let i = 0; i < mel.length; i++) {
      const ev = mel[i];
      if (ev[0] !== step) continue;
      this.a.tone(t, mtofCached(ev[1]), this.stepDur(beat, ev[2], grid), inst.leadVol ?? 0.15, inst.lead, 'music', -0.15);
      this.notes++;
    }
  }
}

const EMPTY = {};
const hz = new Float32Array(128);
for (let i = 0; i < 128; i++) hz[i] = 440 * Math.pow(2, (i - 69) / 12);
function mtofCached(m) { return hz[m | 0]; }

/** Chord helper: chord('C3', [0,4,7], 'C4') → { root: 48, tones: [60, 64, 67] } (tones voiced from `voice`). */
export function chord(rootMidi, intervals, voiceMidi) {
  const tones = intervals.map((i) => voiceMidi + i);
  return { root: rootMidi, tones };
}
