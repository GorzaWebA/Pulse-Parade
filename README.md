<div align="center">

<a href="https://gorzaweba.github.io/Pulse-Parade/"><img src="docs/screens/title.jpg" alt="Pulse Parade title screen: the cast marches along a road under bunting and confetti" width="100%"></a>

# 🥁 Pulse Parade 🎺

### Six odd little rhythm games. One button. Zero tutorials.

<a href="https://gorzaweba.github.io/Pulse-Parade/"><img src="https://img.shields.io/badge/%E2%96%B6%20%20PLAY%20NOW-in%20your%20browser-ffd23f?style=for-the-badge&labelColor=ff5fa2" alt="Play Pulse Parade now in your browser" height="44"></a>

**👉 [gorzaweba.github.io/Pulse-Parade](https://gorzaweba.github.io/Pulse-Parade/) 👈**

<sub>Desktop, phone or tablet · Space / Enter / click / tap · Headphones recommended 🎧</sub>

<br>

![Vanilla JavaScript](https://img.shields.io/badge/vanilla-JavaScript-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Web Audio](https://img.shields.io/badge/sound-100%25%20synthesized-ff5fa2?style=flat-square)
![Canvas 2D](https://img.shields.io/badge/art-Canvas%202D-3ee0b5?style=flat-square)
![No build step](https://img.shields.io/badge/build%20step-none-8c5cff?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-0-5cc8ff?style=flat-square)
![Game asset files](https://img.shields.io/badge/image%20%26%20audio%20files-0-ff8c42?style=flat-square)

</div>

---

> ### *Pulse Parade is a feel-the-beat game with no tutorials to read. Watch, listen, and tap in time with a cast of odd little characters. Nail the groove to earn a Superb rating; miss it and the beat moves on without you.*

Every character is drawn in code with Canvas 2D, and every sound is synthesized live with
the Web Audio API: drums, basslines, pads, singing blobs, meowing cats, whirring razors.
The game loads no image or audio files, uses no libraries and has no build step. It's just
HTML, CSS and JavaScript served as a static site.

## 🎪 Meet the cast

<table>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/screens/blob-band.jpg" alt="Blob Band: four blobs on a theatre stage; the yellow blob with a bow sings a Perfect note">
<br><b>① Blob Band</b> · <sub>100 BPM</sub>
<br><sub>The crowned leader sings a phrase. Sing it back one bar later. 🎤</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/pogo-pals.jpg" alt="Pogo Pals: two pals bounce on pogo sticks over striped hurdles on a sunny track">
<br><b>② Pogo Pals</b> · <sub>110 BPM</sub>
<br><sub>Boing over the hurdles. The orange pal jumps the pattern a bar ahead. 🦘</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/dumpling-line.jpg" alt="Dumpling Line: a mustachioed chef chops dumplings on a conveyor belt">
<br><b>③ Dumpling Line</b> · <sub>120 BPM</sub>
<br><sub>Chop each dumpling as it reaches the blade, with triplet swing in the middle. 🥟</sub>
</td>
</tr>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/screens/echo-cats.jpg" alt="Echo Cats: a ginger cat and a tuxedo cat bat a red yarn ball in a moonlit lounge">
<br><b>④ Echo Cats</b> · <sub>96 BPM</sub>
<br><sub>Swat the yarn back on the <i>"and"</i>. The syncopation is the whole challenge. 🐈</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/rocket-barber.jpg" alt="Rocket Barber: a hovering robot barber trims an alien's wild hair in a space salon">
<br><b>⑤ Rocket Barber</b> · <sub>104 BPM</sub>
<br><sub>Press and <b>hold</b> to wind up the razor, <b>release</b> on the beat to snip. ✂️</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/night-drummers.jpg" alt="Night Drummers: four silhouetted drummers under lanterns, fireflies glowing">
<br><b>⑥ Night Drummers</b> · <sub>90 → 130 BPM</sub>
<br><sub>Answer a four-part drum pattern while the tempo creeps up. The hardest stage. 🏮</sub>
</td>
</tr>
<tr>
<td colspan="3" align="center">
<img src="docs/screens/remix.jpg" alt="Remix: a Dumpling Line chunk at 132 BPM with the chunk banner and combo counter" width="66%">
<br><b>★ Remix</b> · <sub>132 BPM</sub>
<br><sub>Clear all six to unlock it: 8-beat chunks of every game, back to back, faster. 🎉</sub>
</td>
</tr>
</table>

## 🎮 How to play

| | |
|---|---|
| **Your button** | <kbd>Space</kbd> · <kbd>Enter</kbd> · mouse click · tap anywhere |
| **Hold & release** | Rocket Barber only: press, hold, let go on the beat |
| **Pause** | <kbd>Esc</kbd> or the ❚❚ button. Switching tabs or apps pauses automatically. |
| **Feels early or late?** | Run **Calibrate** from the title screen (or nudge the offset in Settings) |

1. **Watch and listen.** Each stage plays its pattern for one bar before you have to play it.
2. **Answer in time.** Within ±45 ms is **Perfect** ✨, within ±100 ms is **Good**, outside that is a **Miss**.
3. **Chain Perfects** to build your combo 🔥, and don't button-mash: stray taps cost accuracy.

## 🏆 Ranks & progression

<table>
<tr>
<td align="center"><img src="docs/screens/results.jpg" alt="Results screen with a Superb stamp, score, accuracy, Perfect/Good/Miss counts and a comment" width="100%"></td>
<td align="center"><img src="docs/screens/select.jpg" alt="Stage select: cards with Superb and OK medals, best scores, and padlocks on locked stages" width="100%"></td>
</tr>
</table>

| Rank | Accuracy | Reward |
|---|---|---|
| 🥇 **Superb** | 85 %+ | Gold medal, unlocks the next stage |
| 🥈 **OK** | 60 %+ | Silver medal, unlocks the next stage |
| 🔁 **Try Again** | below 60 % | The beat moves on without you |
| ⭐ *no misses* | — | A little star on the medal |

Each stage has a ~5 second count-in, about 45–60 seconds of play, then a result screen with
your score, accuracy, best combo and a comment on what tripped you up. Progress and best
scores are saved in your browser.

## 📱 Plays anywhere

<img src="docs/screens/phone.jpg" alt="Blob Band on a phone in portrait: the stage fills the top, a bobbing audience fills the bottom" width="200" align="right">

- **Any screen, any orientation.** Scenes scale to fit landscape or portrait.
- **Touch-first.** No scrolling, no double-tap zoom, no long-press menus mid-song.
- **iOS ready.** Audio unlocks on your first tap.
- **Smooth.** Built for 60 fps on mid-range phones: the render loop reuses its objects instead of allocating new ones every frame.
- **Accessible.** Reduced-motion (follows your OS setting) and reduced-flashing options.

<br clear="right">

## 🚀 Deploy your own copy (GitHub Pages)

The repository root *is* the website: `index.html` sits at the root, every path is relative,
and `.nojekyll` tells Pages to serve the files as-is.

1. Push this repository to GitHub, with the files on the `main` branch.
2. Open **Settings › Pages**.
3. Under **Build and deployment**, pick **Source: Deploy from a branch**.
4. Choose **Branch: `main`**, folder **`/ (root)`**, then **Save**.
5. About a minute later it's live at `https://<user>.github.io/<repository>/` 🎉

> Any branch works: just pick it in step 4 instead of `main`.

## 💻 Run it locally

ES modules have to be served over HTTP (double-clicking `index.html` won't work):

```sh
python3 -m http.server 8000      # then open http://localhost:8000/
# or, without Python:
node tests/serve.cjs 8000
```

## ⏱️ How the timing works

The full write-up, with every beat chart as data, is in **[`DESIGN.md`](DESIGN.md)**. In short:

- 🕰️ **One clock.** All game logic runs on `AudioContext.currentTime`. Timers and
  `requestAnimationFrame` only *wake the code up*; they never decide *when* anything happens.
- 🎼 **The Conductor** (`src/conductor.js`) owns the tempo map and converts beats ↔ audio time,
  including Night Drummers' 90 → 130 BPM ramp. Every minigame, the music, the calibration
  metronome and even the title screen share it.
- 🔭 **Lookahead scheduler.** Every ~16–25 ms, everything due in the next 140 ms is placed on
  the audio timeline with sample accuracy.
- 👂 **Heard time.** `audio.now()` maps `performance.now()` to the audio time that's actually
  coming out of the speakers (using `getOutputTimestamp()`, or `currentTime − outputLatency`).
  Each input's `event.timeStamp` is mapped the same way, then your calibrated offset is subtracted.
- 🎯 **Calibration** has you tap along to a metronome and saves the outlier-filtered average error.
- ⏸️ **Pause** suspends the AudioContext. The clock, the beat and every scheduled sound
  freeze together and resume exactly where they stopped.

<details>
<summary><b>🗂️ Project layout</b></summary>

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
docs/screens/       screenshots for this README only (the game never loads them)
```

Every minigame implements the same interface: `init()`, `scheduleBeats(audioTime)`,
`onInput(kind, time)`, `render(ctx, t, beat, view)`, `result()`.
</details>

<details>
<summary><b>🐞 Debugging</b></summary>

- Press <kbd>D</kbd> anywhere for the timing overlay: audio context time, heard time, output
  latency, offset, current beat / bar / BPM, and the error of your last input in ms.
- URL flags:
  - `?debug` turns the overlay on and logs every judged input to the console as *scheduled vs. input time*
  - `?autoplay` plays perfectly by itself
  - `?unlockall` opens every stage
  - `?stage=<id>` jumps straight into `blobband`, `pogopals`, `dumpling`, `echocats`, `barber`, `night` or `remix` after the start tap
</details>

<details>
<summary><b>🧪 Tests (optional, for development)</b></summary>

The game only needs a static web server. The `tests/` folder holds headless checks that use
[Playwright](https://playwright.dev/) if you have it installed:

```sh
node tests/core.cjs     # loads with zero console errors; scheduler lands sounds within 0.1 ms
                        # of their target (measured by an AudioWorklet); calibration math
node tests/stages.cjs   # every stage: autoplay → Superb, plus real KeyboardEvents at the note
                        # times, logging scheduled vs. actual hit times
node tests/flow.cjs     # unlocks, medals, pause/resume freezes the clock, blur auto-pause,
                        # touch input, debug overlay, settings, no-input and button-mash runs
node tests/perf.cjs     # frame-loop cost and heap growth on a throttled phone-sized viewport
node tests/screens.cjs  # regenerates the README screenshots
```

`tests/scheduler.html` also runs in any browser if you want to watch the scheduler log live.
</details>

## ⚠️ Known limitations

- **iOS silent switch:** on iOS versions before 17, Web Audio is muted while the ringer
  switch is on silent. On iOS 17+ the game asks to play as media, so it isn't.
- **Bluetooth headphones** add latency that browsers often don't report. Recalibrate
  when you switch headphones.
- Browsers without `AudioContext.getOutputTimestamp()` fall back to the reported output
  latency, which is less exact. Calibration makes up the difference.

---

<div align="center">

**[▶ Play Pulse Parade](https://gorzaweba.github.io/Pulse-Parade/)**

<sub>All characters, art, music and sounds are original and generated in code. 🎶</sub>

</div>
