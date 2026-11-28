# Design review: "this is 100% AI"

A **simulated** playtest, written from the point of view of a skeptical 16-year-old player
("Theo") who assumes every new web game is AI-generated. It was used as a design review of an
earlier build: every detail that felt generic, mismatched or off-theme is listed, numbered,
and answered in **What changed** below. Screens referenced are from that earlier build.

## First 30 seconds

1. **"It's the default font."** "That's just Inter or Arial or whatever the computer has. Every
   AI website looks exactly like this. No game uses the system font for its logo."
2. **"Pulse = heartbeat line. Wow."** "The logo is two words stacked with a drop shadow and an
   EKG line in the middle. It looks like a hospital app. The favicon is the EKG again."
3. **"There's a whole paragraph on the title screen."** "In a see-through dark box. That's not a
   tagline, that's a prompt. Somebody pasted the prompt into the menu."
4. **"Pill buttons."** "Cream pill, purple shadow, Play / Calibrate / Settings. That's every
   AI landing page I've ever seen."
5. **"Confetti on every screen."** "Bunting and confetti on the title, the menu, the settings.
   It's not a party, it's wallpaper."
6. **"The characters are from six different clip-art packs."** "The pogo kid is tiny, the chef is
   huge, the drummer is a black shadow with no face, the robot has a glowing ring. They're all
   marching together but none of them look like they're from the same game."
7. **"Middle dots everywhere."** "'Sound on · headphones recommended'. 'Call & response · 100 BPM'.
   AI loves that dot."

## Menus

8. **"The stage select is a dashboard."** "Tiny gray 'STAGE 1', bold title, then a metadata line,
   then 'Not played yet'. It's a SaaS pricing page with cartoons on it."
9. **"Why does a kids' game tell me the BPM?"** "Nobody picks a level by BPM."
10. **"Emoji padlock."** "🔒 and ★ in the UI. Emoji in a game menu means nobody designed an icon."
11. **"Those aren't medals."** "A yellow circle with an S and a gray circle that says OK. Medals
    have ribbons."
12. **"The card pictures are just the level shrunk down."** "Lazy. Same with the Remix card: every
    character lined up on pink with confetti. That's a collage."
13. **"Default sliders and checkboxes."** "Settings is a browser form. And it tells me to press D
    for 'timing debug info'. Why is a debug key in my settings?"
14. **"Glass panels."** "Dark see-through boxes with blur behind them on settings, results and
    pause. That's the most AI UI trend there is."
15. **"The results screen is a stat grid."** "Six tiles: Score, Accuracy, Perfect, Good, Miss, Best
    combo. It looks like analytics, not a reward."
16. **"Every comment is a pun."** "'Purr-fect syncopation.' 'Boing-perfect!' 'Galaxy-class
    haircuts.' 'Five stars, intergalactically.' 'Weeping happy goo.' AI cannot stop punning."
17. **"Pause is a blurred screenshot with three pills."**
18. **"Calibration is a dev tool."** "A circle and a progress bar on a flat purple background."

## In the games

19. **"The 'Perfect!' text is the default font with a black outline."** "Same with the combo
    counter, 'Ready?', the count-in numbers, everything on top of the game."
20. **"'Ready?' with eight loading dots."** "That's a loading spinner, not a count-in."
21. **"Nothing has outlines, except when it does."** "Shading is a darker copy of the shape stuck
    behind it a few pixels off, like a misprint. Some things have lines, most don't."
22. **Blob Band** — "Actually cute. But the crowd is holding pencils? Those yellow sticks."
23. **Pogo Pals** — "The characters are tiny and the screen is 70% green rectangle. On my phone the
    bottom half is just dirt."
24. **Dumpling Line** — "Stock 'Asian restaurant' clip art: paper lanterns, jars on a shelf behind
    the lanterns, and a neon OPEN sign floating in the middle of the wall. And why does the bun
    sit on a flower pot?"
25. **Echo Cats** — "Different cartoon style from the blobs: whiskers, stripes, different eyes.
    The string lights are random dots."
26. **Rocket Barber** — "Synthwave. Neon grid floor, ringed planet, neon BARBER sign. The single
    most AI aesthetic there is. And the alien has three eyes, of course it does. The drone's
    razor is floating next to it, not attached."
27. **Night Drummers** — "Black shadows with no faces, stock 'taiko' drums with rope lines.
    'PART A' and '93 BPM' are just typed on top of the art like a debug readout. The fireflies
    are gray dots."
28. **Remix** — "The banner is fine now. The rest is just the other games."

## The README

29. **"Emoji in every heading."** "🥁🎺🎪🎮🏆📱🚀💻⏱️🗂️🐞🧪⚠️. And '👉 link 👈'."
30. **"'Six odd little rhythm games. One button. Zero tutorials.'"** "Three-part slogan. That's
    the most AI sentence possible."
31. **"A wall of badges."** "Six shields.io badges that say nothing a player cares about."

## His verdict

> "The music and the timing are actually good, the game feels tight. But it looks like six
> different people typed six different prompts and nobody checked if they matched. Pick a style."

---

## What changed

The fix was one art direction applied everywhere instead of patching items one by one:
**one ink outline colour, flat fills with a single glint, hard (never blurred) shadows, the
same bean eyes on every character, and a custom typeface drawn from stroke paths.**

| # | Complaint | What changed |
|---|---|---|
| 1, 19 | Default system font | New typeface, *Parade Letters* (`src/lettering.js`): monoline glyphs drawn from stroke paths, rendered on the canvas and as inline SVG in the menus. Every word in the game uses it. |
| 2 | EKG logo and favicon | The logo is now built from that lettering, letters tilted and staggered like marchers, the whole word bobbing on the menu music's beat. The favicon is the yellow blob's face. |
| 3 | Prompt pasted on the title | The tagline runs along the bottom as a paper parade banner; with reduced motion it stops scrolling and stacks as three static lines. |
| 4, 17 | Pill buttons, generic pause | Sticker buttons: flat colour, ink border, solid offset shadow, a slight tilt on hover. Pause is a paper card. |
| 5 | Confetti everywhere | Removed. The bunting is outlined and leaves a gap for the logo. |
| 6 | Clip-art cast | Every character was redrawn with the same outline, fill and eye rules, at matching sizes in the title parade. |
| 7 | Middle dots | Gone from all game text. |
| 8, 9 | Dashboard stage select, BPM | Stages are now tickets: a poster, a perforated stub, the stage number on a sticker, the title in the stage's colour, and a short instruction. No BPM. |
| 10, 11 | Emoji padlock, CSS-circle medals | Drawn SVG padlock. Medals are rosettes with ribbons, plus a star for a run with no misses. |
| 12 | Shrunk-down level as card art | Every card uses the same poster layout (diagonal band and halftone dots) with the characters posed large. |
| 13 | Browser form controls, debug note | Custom sliders and toggles. The debug key is documented in the README, not in Settings. |
| 14 | Glass panels | All panels are warm paper with an ink border. No blur anywhere. |
| 15 | Results stat grid | A judge's score card: a rank stamp, the stage's own character delivering the comment in a speech bubble, then score, accuracy and colour-coded hit counts. |
| 16 | Puns | Every comment was rewritten in one plain, warm voice, each pointing at what actually went wrong. |
| 18 | Dev-tool calibration | A parade drum that pulses on each click, with a paper ruler running from early to late. |
| 20 | Loading dots | The count-in uses ink-outlined beads, with the count in the game's lettering. |
| 21 | Misprint shading | Replaced by flat fills with ink outlines everywhere. |
| 22 | Pencils in the crowd | Glowing light sticks in four colours. |
| 23 | Tiny pogo kids, empty field | The pals are 25% bigger and chunkier; a running track with lane lines fills the bottom of the screen. |
| 24 | Stock restaurant clip art | The jars, the shelf and the floating neon sign are gone. A chalkboard announces each section, and a bamboo steamer on a wall bracket replaces the flower pot. |
| 25 | Cats in a different style | Same rules as the rest of the cast. The string lights now hang from a wire. |
| 26 | Synthwave barber | Now a space-station barbershop: checkerboard floor, porthole, barber pole, a hanging lamp. The customers are two-eyed bean folk like everyone else, and the drone's razor is on an arm. |
| 27 | Faceless drummers, debug text | The drummers are bean folk with faces lit by their lanterns, playing simple hooped drums. The parts are four pennants (red while the leader plays, gold while you answer). The fireflies glow. |
| 29–31 | README emoji, slogan, badges | Rewritten. It is decorated with pictures cut from the game itself: banner, Play button, gallery, lettering specimen. |

## Second pass

> "OK. This looks like somebody actually designed it. The characters look like they live in
> the same town now, and the font is the first thing I'd remember. Card tickets are cool."

What he still pointed at:

- On a tall phone held upright, some stages (Night Drummers, Rocket Barber) leave a lot of
  plain floor below the action.
- The drums use the same synthesized kit in every stage with only small tuning changes, so
  the backing tracks share a sound more than the art now does.
- The count-in beads are nicer dots, but still dots.
