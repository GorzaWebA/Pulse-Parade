# Pulse Parade

**Pulse Parade is a feel-the-beat game with no tutorials to read. Watch, listen, and tap in time with a cast of odd little characters. Nail the groove to earn a Superb rating; miss it and the beat moves on without you.**

A collection of six one-button rhythm minigames plus a Remix, running entirely in the
browser. Every picture is drawn with Canvas 2D and every sound — drums, bass, pads,
singing blobs, meowing cats, whirring razors — is synthesized live with the Web Audio
API. There are no image files, no audio files, no libraries, no build step.

## Play

* **Live:** `https://gorzaweba.github.io/Pulse-Parade/` (after GitHub Pages is enabled, see below)
* **Controls:** one button — <kbd>Space</kbd>, <kbd>Enter</kbd>, mouse click, or tap anywhere.
  Rocket Barber also uses *hold and release*.
* <kbd>Esc</kbd> / the ❚❚ button pauses. Switching tabs or apps pauses automatically.
* Headphones help. If hits feel early or late, run **Calibrate** from the title screen.

| # | Stage | Tempo | What you do |
|---|---|---|---|
| 1 | **Blob Band** | 100 BPM | The leader blob sings a phrase; sing it back one bar later (quarters & eighths). |
| 2 | **Pogo Pals** | 110 BPM | Launch your pogo pal over hurdles; the orange pal jumps the same pattern a bar earlier. Off-beat hurdles and a non-stop finale. |
| 3 | **Dumpling Line** | 120 BPM | Dumplings plop onto a conveyor one bar before they reach your cleaver. Includes triplet-swing sections. |
| 4 | **Echo Cats** | 96 BPM | Swat the yarn ball back on the "and" of the beat. Watch out for slow lobs. |
| 5 | **Rocket Barber** | 104 BPM | Press and hold to wind up the razor, release on the beat to snip. Both press and release are judged. |
| 6 | **Night Drummers** | 90 → 130 BPM | Answer the lead drummer's four-part pattern while the tempo ramps up. The hardest stage. |
| ★ | **Remix** | 132 BPM | Unlocked after clearing all six: 8-beat chunks of every minigame back to back. |

Each stage has a ~5 second count-in, about 45–60 seconds of play, and a result screen with
a rank (**Try Again / OK / Superb**), score, accuracy and a comment. **OK or better unlocks
the next stage.** Best rank, score and medals are saved in `localStorage`.

## Deploy to GitHub Pages

The repository root *is* the website (`index.html` at the root, relative paths only, and a
`.nojekyll` file so Pages serves everything as-is).

1. Push this repository to GitHub with the files on the `main` branch.
2. On GitHub open **Settings › Pages**.
3. Under **Build and deployment** choose **Source: Deploy from a branch**.
4. Select **Branch: `main`** and folder **`/ (root)`**, then **Save**.
5. After a minute the site is live at `https://<user>.github.io/<repository>/`.

(Any branch works the same way — pick it in step 4 instead of `main`.)

## Run locally

ES modules need to be served over HTTP (opening `index.html` from disk will not work):

```sh
python3 -m http.server 8000      # then open http://localhost:8000/
# or, without Python:
node tests/serve.cjs 8000
```

## How the timing works

The short version (details and all beat charts in [`DESIGN.md`](DESIGN.md)):

* **One clock.** All game logic runs on `AudioContext.currentTime`. Timers and
  `requestAnimationFrame` only *wake up* the code; they never decide *when* anything happens.
* **Conductor** (`src/conductor.js`) owns the tempo map and converts beats ↔ audio time,
  including the 90 → 130 BPM ramp. Every minigame, the sequencer, the calibration metronome
  and the title screen use it.
* **Lookahead scheduler.** Every ~16–25 ms, everything due in the next 140 ms is scheduled on
  the audio timeline with sample accuracy.
* **Heard time.** `audio.now()` maps `performance.now()` to the audio time currently coming
  out of the speakers (via `getOutputTimestamp()`, or `currentTime − outputLatency` where it
  is missing). Input events are stamped with `event.timeStamp`, mapped the same way, and the
  calibrated offset is subtracted before judging.
* **Hit windows:** Perfect ±45 ms, Good ±100 ms, Miss beyond that.
* **Calibration** taps along to a metronome and stores the median-filtered average error.
  There is also a manual ± offset slider in Settings.
* **Pause** suspends the AudioContext, which freezes the clock, the beat, and every scheduled
  sound; resuming continues exactly where it stopped.

## Project layout

```
index.html          page + DOM screens (start, title, stages, settings, calibrate, results, pause)
styles.css          UI styles
.nojekyll           tells GitHub Pages to serve files as-is
DESIGN.md           design doc: architecture, timing approach, beat charts
src/main.js         boot, screen flow, render loop
src/audio.js        AudioContext, buses, all synthesized voices, perf↔audio clock mapping
src/conductor.js    Conductor (tempo map, beat↔time) + lookahead Scheduler
src/sequencer.js    pattern sequencer for the backing tracks
src/input.js        keyboard / mouse / touch → press & release in audio time
src/judge.js        hit windows, score, accuracy, rank, combo
src/stage.js        runs a stage: count-in, play, pause, results, autoplay, debug data
src/calibrate.js    latency calibration scene
src/title.js        title-screen parade (on beat, of course)
src/ui.js           DOM screens and stage cards
src/fx.js, gfx.js   pooled particles/pop-ups/shake/flash; drawing helpers
src/save.js         localStorage settings and progress
src/games/          base.js (shared minigame interface) + one module per minigame + remix.js
tests/              optional dev checks (not needed to host the game)
```

Every minigame implements the same interface: `init()`, `scheduleBeats(audioTime)`,
`onInput(kind, time)`, `render(ctx, t, beat, view)`, `result()`.

## Debugging

* Press <kbd>D</kbd> anywhere for the timing overlay: audio context time, heard time, output
  latency, offset, current beat / bar / BPM, and the last input's error in ms.
* URL flags: `?debug` (overlay on, and every judged input is logged to the console as
  *scheduled vs. input time*), `?autoplay` (perfect robot input), `?unlockall`,
  `?stage=<id>` (jump straight into `blobband`, `pogopals`, `dumpling`, `echocats`,
  `barber`, `night` or `remix` after the start tap).

## Tests (optional, for development)

The game itself needs nothing but a static web server. The `tests/` folder holds headless
checks that use [Playwright](https://playwright.dev/) if you have it installed:

```sh
node tests/core.cjs     # page loads with zero console errors; scheduler places sounds within
                        # 0.1 ms of the target (detected by an AudioWorklet); calibration math
node tests/stages.cjs   # every stage: autoplay → Superb, plus real KeyboardEvents at the note
                        # times with a log of scheduled vs. actual hit times
node tests/flow.cjs     # unlocks, medals, pause/resume freezes the clock, blur auto-pause,
                        # touch input, debug overlay, settings
node tests/perf.cjs     # frame-loop cost and heap growth on a throttled phone-sized viewport
```

`tests/scheduler.html` can also be opened in any browser to see the scheduler log live.

## Known limitations

* **iOS silent switch:** on iOS older than 17, Web Audio is muted when the ringer switch is
  set to silent. On iOS 17+ the game asks to play as media so it is not.
* **Bluetooth audio** adds latency the browser often does not report. Calibrate when you
  change headphones.
* Browsers without `AudioContext.getOutputTimestamp()` fall back to the reported output
  latency, which can be less exact; calibration absorbs the difference.

All characters, art, music and sounds are original and generated in code.
