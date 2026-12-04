# Pulse Parade — Design Doc

A static, dependency-free rhythm game. Everything (art, music, SFX) is generated
at runtime with Canvas 2D and the Web Audio API.

## 1. Architecture

```
index.html ──> src/main.js  (boot, screen state machine, rAF render loop)
                 ├─ audio.js      AudioContext, buses, synth voices, perf↔audio clock mapping
                 ├─ conductor.js  Conductor (tempo map, beat↔time) + lookahead Scheduler
                 ├─ sequencer.js  Pattern-based backing-track player (drums/bass/pad/arp)
                 ├─ input.js      Space/Enter/mouse/touch → press/release stamped in audio time
                 ├─ judge.js      Hit windows, scoring, rank, combo
                 ├─ stage.js      StageRunner: count-in, play, pause, finish, autoplay, debug data
                 ├─ calibrate.js  Tap-along latency calibration scene
                 ├─ title.js      Title-screen parade scene (also uses the conductor)
                 ├─ fx.js         Pooled particles, popups, shake, flash
                 ├─ gfx.js        Allocation-free drawing helpers (ink outlines, shared eyes, posters)
                 ├─ lettering.js  "Parade Letters": the game's own stroke typeface (canvas + SVG)
                 ├─ save.js       localStorage (settings, progress)
                 ├─ ui.js         DOM screens: start, title, select, settings, results, pause, debug
                 └─ games/
                     base.js          Minigame base class (shared interface + chart builder)
                     blobband.js … nightdrummers.js, remix.js
                     index.js         Stage registry (order, unlocks)
```

Every minigame implements the same interface (inherited from `Minigame`):

| method | purpose |
|---|---|
| `init()` | build cues + notes from the chart, build the music arrangement |
| `scheduleBeats(audioTime)` | schedule every sound (music + cues) whose time is `< audioTime` |
| `onInput(kind, time)` | `kind` is `press`/`release`, `time` is offset-corrected audio time |
| `render(ctx, t, beat, view)` | draw the scene for the heard audio time `t` |
| `result()` | rank, score, accuracy, comment |

## 2. Art direction: "parade sticker"

One set of rules for every screen, so six minigames read as one game:

* **One ink** (`#2a1636`) for every outline, mouth, eye and hard shadow.
* **Flat fills** with a single white glint; no gradients on characters or props.
* **Hard offset shadows** on UI (cards, buttons, title cards); never blurred, no glass.
* **One face**: every character uses the same bean eyes (`gfx.eyes`), even the robots' visors.
* **Parade Letters**: a monoline typeface drawn from stroke paths (no font files allowed),
  used for every word on the canvas and in the DOM.
* Each stage keeps its own palette, but backgrounds stay quieter than characters: props
  and characters are outlined, distant scenery is not.
* Copy is short, warm and specific: no puns, no middle-dot metadata, no em dashes.

`docs/playtest.md` is the design review that drove these rules.

## 3. Timing approach

* **One clock.** All game logic uses `AudioContext.currentTime`. `setInterval`/rAF only
  *wake up* the scheduler; they never decide *when* something happens.
* **Conductor.** Owns the tempo map (a list of `{beat, bpm}` segments, which also expresses
  the 90→130 BPM ramp of Night Drummers as per-beat steps) and the `origin` (audio time of
  beat 0). `beatToTime(b)` / `timeToBeat(t)` are piecewise-linear and exact.
* **Lookahead scheduler.** Every ~16–25 ms, everything with `time < currentTime + 0.12 s`
  is scheduled on the audio timeline with sample accuracy.
* **Heard time.** `currentTime` is what the audio thread is *rendering*; the speaker is
  behind it by the output latency. `audio.now()` maps `performance.now()` to the audio time
  that is *currently audible*, using `getOutputTimestamp()` when available, otherwise
  `currentTime - outputLatency - baseLatency`, smoothed with an EMA.
* **Judging.** An input event's `timeStamp` (same clock as `performance.now()`) is mapped to
  heard audio time, then the user's calibrated offset is subtracted:
  `err = (heard(e.timeStamp) - offset) - note.time`.
  Perfect `|err| ≤ 45 ms`, Good `|err| ≤ 100 ms`, otherwise Miss.
* **Calibration.** A 100 BPM metronome; the median of the user's tap errors (after
  discarding warm-up taps and MAD outliers) becomes the offset.
* **Pause.** `ctx.suspend()` freezes the audio clock, so all scheduled events and the beat
  position freeze with it; `ctx.resume()` continues exactly where it stopped.

## 4. Charts

All stages are **call and response**: a character demonstrates the pattern in bar *n*
(the cue bar), the player answers in bar *n + 1*. `REST` is one bar of groove only.
"Canon" sections run the cue bar continuously one bar ahead of the player.
Beat offsets are within a 4/4 bar (0 = downbeat, 0.5 = "and", 1/3 & 2/3 = triplets).
Every stage has an 8-beat count-in (≈5 s including the title card).

**Hit points are drawn exactly.** Each action is posed so that at the instant of a hit the
contact lands on the note: the cleaver's edge on the belt at the blade, the cat's paw on
the ball, the razor head on the tuft being cut, the drumsticks on the drum head, and each
hurdle under the pal at the top of its jump.

### 1. Blob Band — 100 BPM (C major pentatonic)  `[beat, note]`
```js
[[0,'G4'],[1,'E4'],[2,'G4'],[3,'C5']]
[[0,'A4'],[1,'G4'],[2,'E4'],[3,'D4']]
[[0,'C5'],[2,'A4'],[3,'G4']]
[[0,'E4'],[1,'G4'],[1.5,'A4'],[2,'G4']]
REST
[[0,'C5'],[0.5,'C5'],[1,'A4'],[2,'G4']]
[[0,'E4'],[1,'D4'],[2,'E4'],[2.5,'G4'],[3,'A4']]
[[0.5,'G4'],[1,'A4'],[2,'C5'],[3,'A4']]
[[0,'G4'],[1.5,'E4'],[2,'G4'],[3,'C5']]
REST
[[0,'C5'],[0.5,'A4'],[1,'G4'],[1.5,'E4'],[2,'G4'],[3,'C5']]
[[0,'E4'],[1,'G4'],[1.5,'A4'],[2.5,'G4'],[3,'C5']]
```
22 bars ≈ 53 s, 43 notes.

### 2. Pogo Pals — 110 BPM (hurdle beats; the lead pal jumps them one bar earlier)
```js
[0,2]  [0,1,2,3]  [0,2,3]  [0,1,2]
REST
[0,1.5,3]  [0,1,2,2.5,3]  [1,2,3.5]  [0,0.5,2,3]
REST
canon: [0,1,2,3] [0,1.5,2,3] [0,1,2,3.5] [0,2,2.5,3]
```
23 bars ≈ 50 s, 43 notes.

### 3. Dumpling Line — 120 BPM (dumplings drop one bar before they reach the blade)
```js
straight: [0,1,2,3]  [0,1,2,2.5,3]  [0,0.5,1,2]  [0,1,1.5,2,3]
REST
swing:    [0,.667,1,2,2.667,3]  [0,1,1.667,2,3]  [0,.333,.667,1,2]  [0,.667,1,1.667,2,3]
REST
rush (canon): [0,1,2,3] [0,.5,1,2,3] [0,1,2,2.5,3] [0,1,2,3]
```
23 bars ≈ 46 s, 58 notes. Swing bars switch the backing track to a 12-step triplet grid.

### 4. Echo Cats — 96 BPM (serves; you hit on the "and": serve+0.5, lob `L` = serve+1.5)
```js
[0,1,2,3]  [0,2]  [0,1,3]  [1,2,3]
REST
[L0,2,3]  [0,1,2,3]  [0,L1,3]  [L0,L2]  [1,L2]  [0,1,2,3]
```
21 bars ≈ 53 s, 30 notes (all off-beat).

### 5. Shadow Show — 108 BPM (`[beat, animal]`; the "don't press" stage)
Dog and bunny get one clap, a bird gets two (on the beat and the "and"), the wolf gets
none: a clap within ~0.16 s of a wolf is a **fault** that costs as much as a miss.
Puppets appear left to right in beat order, so the demo bar reads like notation.
```js
[[0,dog],[1,dog],[2,dog],[3,dog]]        [[0,dog],[1,bunny],[2,dog],[3,bunny]]
[[0,bird],[2,dog],[3,dog]]               [[0,dog],[1,wolf],[2,dog],[3,dog]]
REST
[[0,bunny],[1,bird],[3,wolf]]            [[0,wolf],[1,dog],[2,bird]]
[[0,dog],[1,dog],[2,wolf],[3,bird]]      [[0,bird],[1,wolf],[2,bird],[3,dog]]
REST
[[0,dog],[.5,bunny],[1.5,dog],[2,wolf],[3,dog]]
[[0,bird],[1,bird],[2,wolf],[3,dog]]     [[0,wolf],[1,wolf],[2,dog],[3,bird]]
```
24 bars ≈ 53 s, 42 claps and 9 wolves.

### 6. Rocket Barber — 104 BPM (`[press, release]`, both judged)
```js
[[0,2]]  [[0,1],[2,3]]  [[0,1],[2,2.5],[3,3.5]]  [[0,3]]
REST
[[0,.5],[1,1.5],[2,3]]  [[.5,2],[3,3.5]]  [[0,1.5],[2,3.5]]  [[0,1],[1.5,2.5],[3,3.5]]
REST
[[0,2],[2.5,3]]  [[0,1],[2,3]]
```
22 bars ≈ 51 s, 42 judgments.

### 7. Sky Show — 100 BPM (`[burst beat, rocket]`; the fuse-reading stage)
Fuse lengths: red popper `P` = 1 beat, gold willow `W` = 1.5, blue comet `C` = 2.
Launch = burst − fuse, so straight launches produce syncopated bursts. The launch
whistle rises for exactly the fuse and stops on the burst.
```js
[[1,P],[2,P],[3,P]]       [[2,C],[3,P]]        [[1,P],[3,C]]        [[1.5,W],[3,P]]
REST
[[1.5,W],[2.5,W],[3.5,P]] [[1,P],[2.5,W],[3.5,C]] [[1.5,W],[2,P],[3.5,W]]
REST
[[1,P],[1.5,P],[2,P],[3,C]] [[2,C],[2.5,W],[3,P],[3.5,P]] [[1.5,W],[2,C],[3,P],[3.5,W]]
```
22 bars ≈ 53 s, 30 bursts.

### 8. Night Drummers — 90 → 130 BPM ramp (four parts A B C D, three cycles + finale)
```js
tempo: bars 0–7 ramp 90→104, bars 8–15 ramp 104→118, bars 16–23 ramp 118→130, then 130
cycle 1: A [0,1,2,3]        B [0,.5,1,2]        C [0,1.5,2,3]      D [0,.5,1,1.5,2,3]
cycle 2: A [0,1,1.5,2,3]    B [0,.5,1,2,2.5]    C [.5,1.5,2,3]     D [0,.333,.667,1,2,3]
cycle 3: A [0,.5,1,1.5,2,3] B [0,.5,1,2,2.5,3]  C [.5,1,1.5,2.5,3] D [0,.333,.667,1,1.333,1.667,2]
finale:  [0,1,2]
```
26 bars ≈ 55 s, 65 notes.

### Remix — 132 BPM (unlocked when all eight are cleared)
15 eight-beat chunks (cue bar + answer bar), one minigame each: all eight stages in
order, then a harder lap through Blob Band, Pogo Pals, Shadow Show, Echo Cats, Sky Show
and Night Drummers, ending on Blob Band. 30 bars ≈ 55 s.

## 5. Scoring

* Perfect = 1.0, Good = 0.6, Miss = 0. Stray taps near notes count as half a miss
  (prevents button mashing). A fault (clapping for Shadow Show's wolf) counts as a full miss.
* Accuracy = weighted hits / (notes + 0.5 × strays + faults). **Superb ≥ 85 %, OK ≥ 60 %**, else Try Again.
* Score = 100 per Perfect (+5 per combo step, max +100), 50 per Good.
* OK or better unlocks the next stage. Medal: silver for OK, gold for Superb, star for no misses.
