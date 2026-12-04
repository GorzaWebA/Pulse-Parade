<p align="center">
  <a href="https://gorzaweba.github.io/Pulse-Parade/"><img src="docs/screens/banner.jpg" alt="Pulse Parade: the cast marches along a road at dusk under the Pulse Parade logo" width="100%"></a>
</p>

<p align="center">
  <a href="https://gorzaweba.github.io/Pulse-Parade/"><img src="docs/screens/play-button.png" alt="Play in your browser" height="58"></a>
</p>

<p align="center">
  <b><a href="https://gorzaweba.github.io/Pulse-Parade/">gorzaweba.github.io/Pulse-Parade</a></b><br>
  <sub>Desktop or phone. Turn the sound on.</sub>
</p>

> **Pulse Parade is a feel-the-beat game with no tutorials to read. Watch, listen, and tap in time with a cast of odd little characters. Nail the groove to earn a Superb rating; miss it and the beat moves on without you.**

Eight rhythm minigames and a Remix, all played with a single button. Every character, prop and
letter is drawn in code on a canvas, and every sound (drums, bass, singing blobs, meowing
cats, a whirring razor) is synthesized live with the Web Audio API. The game ships no image
files, no audio files and no libraries, and needs no build step: it is a folder of HTML,
CSS and JavaScript.

## The cast

<table>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/screens/blob-band.jpg" alt="Blob Band: four blobs on a theatre stage, the yellow one with a bow singing a Perfect note">
<br><b>1. Blob Band</b>
<br><sub>100 BPM. The crowned leader sings a line; sing it back one bar later.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/pogo-pals.jpg" alt="Pogo Pals: two pals on pogo sticks bounce over striped hurdles">
<br><b>2. Pogo Pals</b>
<br><sub>110 BPM. Launch over the hurdles. The orange pal jumps the pattern a bar early.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/dumpling-line.jpg" alt="Dumpling Line: Chef Momo brings a cleaver down on a dumpling at the end of a conveyor">
<br><b>3. Dumpling Line</b>
<br><sub>120 BPM. Chop each dumpling as it reaches the blade, with a swing section.</sub>
</td>
</tr>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/screens/echo-cats.jpg" alt="Echo Cats: a ginger cat and a grey tuxedo cat bat a yarn ball in a moonlit lounge">
<br><b>4. Echo Cats</b>
<br><sub>96 BPM. Swat the yarn back on the "and" of the beat. Watch for slow lobs.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/shadow-show.jpg" alt="Shadow Show: shadow animals on a lamp-lit paper screen, three kids watching from the front row">
<br><b>5. Shadow Show</b> <sub>new</sub>
<br><sub>108 BPM. Clap for every shadow animal (birds get two) but never for the wolf.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/rocket-barber.jpg" alt="Rocket Barber: a hovering robot barber trims a customer's wild hair in a space-station barbershop">
<br><b>6. Rocket Barber</b>
<br><sub>104 BPM. Press and hold to wind up the razor, let go on the beat to snip.</sub>
</td>
</tr>
<tr>
<td width="33%" align="center" valign="top">
<img src="docs/screens/sky-show.jpg" alt="Sky Show: fireworks bursting over a city rooftop while a kid pushes a plunger marked BOOM">
<br><b>7. Sky Show</b> <sub>new</sub>
<br><sub>100 BPM. Every colour has its own fuse. Burst each rocket at the top of its climb.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/night-drummers.jpg" alt="Night Drummers: four drummers under paper lanterns, fireflies around them">
<br><b>8. Night Drummers</b>
<br><sub>90 to 130 BPM. Answer a four-part drum pattern while the tempo climbs.</sub>
</td>
<td width="33%" align="center" valign="top">
<img src="docs/screens/remix.jpg" alt="Remix: a Dumpling Line chunk at 132 BPM with its name on a paper banner">
<br><b>Remix</b>
<br><sub>132 BPM. Opens when all eight are cleared: two bars of every game, back to back.</sub>
</td>
</tr>
</table>

### The two newest stages

- **Shadow Show** is about holding back. In the first bar the puppets appear left to right
  in beat order, like notes on a stave, and the kids beside you clap for each one. Then
  it's your turn, and the wolf is in the line-up: a clap for the wolf costs as much as a miss.
- **Sky Show** is about reading fuses. Red rockets burst one beat after launch, gold ones
  after a beat and a half, blue ones after two. So rockets launched on a steady beat burst
  in a syncopated rhythm. The launch whistle rises for the whole fuse and stops on the burst.

## How to play

| | |
|---|---|
| **The button** | <kbd>Space</kbd>, <kbd>Enter</kbd>, a mouse click, or a tap anywhere |
| **Hold and release** | Rocket Barber only: press, hold, and let go on the beat |
| **Pause** | <kbd>Esc</kbd> or the pause button. Switching tabs or apps pauses too. |
| **Hits feel early or late?** | Run **Calibrate** from the title screen, or nudge the offset in Settings |

Every stage shows you its pattern for one bar before you play it, so watch and listen first.
Whatever you hit visibly lands on the beat: the cleaver meets the dumpling, the paw meets the
ball, the razor meets the hair.
A hit within 45 ms of the beat is **Perfect**, within 100 ms is **Good**, anything further is
a **Miss**. A run of Perfects builds your combo. Mashing doesn't work: stray taps cost accuracy.

## Ranks and medals

<table>
<tr>
<td width="50%"><img src="docs/screens/results.jpg" alt="Results card: a Superb stamp, the stage's character with a comment in a speech bubble, score, accuracy and hit counts"></td>
<td width="50%"><img src="docs/screens/select.jpg" alt="Stage select: ticket-style cards with gold and silver medals, best scores, and padlocks on locked stages"></td>
</tr>
</table>

| Rank | Accuracy | What you get |
|---|---|---|
| **Superb** | 85% or more | A gold medal, and the next stage opens |
| **OK** | 60% or more | A silver medal, and the next stage opens |
| **Try Again** | under 60% | The beat moves on without you |

Finish without a single miss and your medal gets a star. Each stage runs about 45 to 60
seconds after a 5-second count-in. Progress and best scores are saved in your browser.

## The look

<p align="center"><img src="docs/screens/lettering.jpg" alt="Parade Letters: the game's own rounded lettering in yellow, pink, mint and cream, with ink outlines" width="80%"></p>

Everything on screen follows the same few rules, menus included:

- **One ink.** Every character and prop has the same deep-plum outline (`#2a1636`).
- **Flat colour.** No gradients on characters: one fill, one white glint.
- **Hard shadows.** Buttons, cards and title cards cast a solid offset shadow, never a blur.
- **One face.** The whole cast shares the same bean-shaped eyes, from the blobs to the robot's visor.
- **Its own lettering.** Font files aren't allowed, so the typeface is drawn from stroke
  paths (`src/lettering.js`). The canvas and the menus use the same glyphs.

[`docs/playtest.md`](docs/playtest.md) is the design review that set these rules: a
simulated playtest by a skeptical teenage player, listing everything that made an earlier
build feel generic and what changed because of it.

## Plays anywhere

<img src="docs/screens/phone.jpg" alt="Blob Band on a phone in portrait: the stage at the top, a bobbing audience below" width="190" align="right">

- Scenes scale to any screen, landscape or portrait.
- Built for touch: no scrolling, no double-tap zoom and no long-press menus mid-song.
- On iPhone, audio starts on your first tap.
- Built to hold 60 fps on mid-range phones; the render loop reuses its objects instead of
  allocating new ones each frame.
- Reduced motion (it follows your system setting) and reduced flashing are in Settings.

<br clear="right">

## Deploy your own copy (GitHub Pages)

The repository root is the website: `index.html` sits at the top level, every path is
relative, and `.nojekyll` tells Pages to serve the files as they are.

1. Push this repository to GitHub, with the files on the `main` branch.
2. Open **Settings › Pages**.
3. Under **Build and deployment**, choose **Source: Deploy from a branch**.
4. Pick **Branch: `main`** and the folder **`/ (root)`**, then **Save**.
5. About a minute later it's live at `https://<user>.github.io/<repository>/`.

Any branch works the same way; pick it in step 4 instead of `main`.

## Run it locally

ES modules have to be served over HTTP; opening `index.html` straight from disk won't work.

```sh
python3 -m http.server 8000      # then open http://localhost:8000/
# or, without Python:
node tests/serve.cjs 8000
```

## How the timing works

The full write-up, including every beat chart as data, is in [`DESIGN.md`](DESIGN.md).
In short:

- **One clock.** All game logic runs on `AudioContext.currentTime`. Timers and
  `requestAnimationFrame` only wake the code up; they never decide when something happens.
- **The Conductor** (`src/conductor.js`) owns the tempo map and converts between beats and
  audio time, including Night Drummers' 90 to 130 BPM ramp. Every minigame, the music, the
  calibration metronome and the title screen share it.
- **A lookahead scheduler** places everything due in the next 140 ms on the audio timeline,
  accurate to the sample.
- **Heard time.** `audio.now()` maps `performance.now()` to the audio that is actually
  leaving the speakers (via `getOutputTimestamp()`, or `currentTime` minus the output latency).
  Each input's `event.timeStamp` goes through the same mapping, then your calibrated offset
  is subtracted.
- **Calibration** has you tap along to a metronome and saves the outlier-filtered average error.
- **Pause** suspends the AudioContext, so the clock, the beat and every scheduled sound
  freeze together and resume exactly where they stopped.

<details>
<summary><b>Project layout</b></summary>

```
index.html          page and DOM screens (start, title, stages, settings, calibrate, results, pause)
styles.css          UI styles
.nojekyll           tells GitHub Pages to serve files as they are
DESIGN.md           design doc: architecture, timing approach, beat charts
src/main.js         boot, screen flow, render loop
src/audio.js        AudioContext, buses, every synthesized voice, perf↔audio clock mapping
src/conductor.js    Conductor (tempo map, beat↔time) and the lookahead Scheduler
src/sequencer.js    pattern sequencer for the backing tracks
src/input.js        keyboard, mouse and touch → press and release in audio time
src/judge.js        hit windows, score, accuracy, rank, combo
src/stage.js        runs a stage: count-in, play, pause, results, autoplay, debug data
src/calibrate.js    latency calibration scene
src/title.js        the title-screen parade, on the beat
src/lettering.js    Parade Letters, the game's own typeface (canvas + inline SVG)
src/ui.js           DOM screens, stage cards, medals
src/fx.js, gfx.js   pooled particles, pop-ups, shake, flash; shared drawing helpers
src/save.js         settings and progress in localStorage
src/games/          base.js (the shared minigame interface), one module per minigame, remix.js
tests/              optional development checks (not needed to host the game)
docs/               this README's pictures and the design review
```

Every minigame implements the same interface: `init()`, `scheduleBeats(audioTime)`,
`onInput(kind, time)`, `render(ctx, t, beat, view)` and `result()`.
</details>

<details>
<summary><b>Debugging</b></summary>

- Press <kbd>D</kbd> anywhere for the timing overlay: audio context time, heard time, output
  latency, offset, current beat, bar and BPM, and your last input's error in milliseconds.
- URL flags:
  - `?debug` turns the overlay on and logs every judged input to the console as scheduled vs. input time
  - `?autoplay` plays every note perfectly by itself
  - `?unlockall` opens every stage
  - `?stage=<id>` jumps straight into `blobband`, `pogopals`, `dumpling`, `echocats`, `barber`, `night` or `remix` after the start tap
</details>

<details>
<summary><b>Tests (optional, for development)</b></summary>

The game only needs a static web server. The `tests/` folder holds headless checks that use
[Playwright](https://playwright.dev/) if you have it installed:

```sh
node tests/core.cjs     # loads with zero console errors; scheduled sounds land within 0.1 ms of
                        # their target (measured by an AudioWorklet); calibration math
node tests/stages.cjs   # every stage: autoplay reaches Superb, and real KeyboardEvents sent at the
                        # note times are logged as scheduled vs. actual hit times
node tests/flow.cjs     # unlocks, medals, pause freezing the clock, auto-pause on blur, touch,
                        # debug overlay, settings, and runs with no input or button mashing
node tests/perf.cjs     # frame-loop cost and heap growth on a throttled phone-sized screen
node tests/screens.cjs  # regenerates the pictures in docs/screens
```

`tests/scheduler.html` runs in any browser if you want to watch the scheduler log live, and
`tests/lettering.html` shows every glyph of the typeface.
</details>

## Known limitations

- **iPhone silent switch:** before iOS 17, Web Audio is muted while the ringer switch is
  on silent. From iOS 17 the game asks to play as media, so it isn't.
- **Bluetooth headphones** add latency that browsers often don't report. Calibrate again
  when you switch headphones.
- Browsers without `AudioContext.getOutputTimestamp()` fall back to the reported output
  latency, which is less exact. Calibration makes up the difference.

<p align="center">
  <a href="https://gorzaweba.github.io/Pulse-Parade/"><img src="docs/screens/play-button.png" alt="Play in your browser" height="48"></a>
  <br><sub>All characters, art, music and sounds are original and generated in code.</sub>
</p>
