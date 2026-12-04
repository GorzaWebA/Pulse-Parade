// Regenerates the README screenshots in docs/screens/ (README only; the game loads no images).
//   node tests/screens.cjs
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { serve } = require('./serve.cjs');

const OUT = path.resolve(__dirname, '..', 'docs', 'screens');
const Q = 80;

// [file, stage id, seconds after the start tap]
const STAGE_SHOTS = [
  ['blob-band', 'blobband', 9.4],
  ['pogo-pals', 'pogopals', 13.6],
  ['dumpling-line', 'dumpling', 7.3],
  ['echo-cats', 'echocats', 8.1],
  ['rocket-barber', 'barber', 10.3],
  ['night-drummers', 'night', 10.4],
  ['shadow-show', 'shadow', 13.4],
  ['sky-show', 'sky', 30.8],
  ['remix', 'remix', 12.7],
];

const PROGRESS = {
  blobband: { rank: 'superb', score: 7550, accuracy: 100, flawless: true, plays: 3 },
  pogopals: { rank: 'superb', score: 6980, accuracy: 94.1, flawless: false, plays: 2 },
  dumpling: { rank: 'ok', score: 7020, accuracy: 78.4, flawless: false, plays: 4 },
  echocats: { rank: 'ok', score: 3100, accuracy: 71.2, flawless: false, plays: 2 },
  shadow: { rank: 'superb', score: 6900, accuracy: 96.4, flawless: true, plays: 2 },
  barber: { rank: 'tryagain', score: 2210, accuracy: 52.3, flawless: false, plays: 1 },
};

/** Hide the debug "AUTOPLAY" tag while keeping autoplay running. */
const hideAutoTag = () => {
  const r = window.__pp.runner;
  const orig = r.drawOverlay.bind(r);
  r.drawOverlay = (...a) => { const ap = r.autoplay; r.autoplay = false; orig(...a); r.autoplay = ap; };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve(0);
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: Q });

  const jobs = [];
  // gameplay
  for (const [name, id, sec] of STAGE_SHOTS) {
    jobs.push((async () => {
      const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
      await page.goto(`${BASE}?test&unlockall&autoplay&stage=${id}`);
      await page.click('#btn-start');
      await page.evaluate(hideAutoTag);
      await page.waitForTimeout(sec * 1000);
      await shot(page, name);
      await page.close();
    })());
  }
  // phone, portrait
  jobs.push((async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
    await page.goto(`${BASE}?test&unlockall&autoplay&stage=blobband`);
    await page.click('#btn-start');
    await page.evaluate(hideAutoTag);
    await page.waitForTimeout(9400);
    await shot(page, 'phone');
    await page.close();
  })());
  // title + stage select with some progress
  jobs.push((async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(BASE + '?test');
    await page.evaluate((p) => localStorage.setItem('pulseparade.v1', JSON.stringify({ settings: { calibrated: true }, progress: p })), PROGRESS);
    await page.reload();
    await page.click('#btn-start');
    await page.waitForTimeout(1700);
    await shot(page, 'title');
    await page.click('[data-go="select"]');
    await page.waitForTimeout(900);
    await page.mouse.move(0, 0);
    await shot(page, 'select');
    await page.close();
  })());
  // a results screen
  jobs.push((async () => {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    await page.goto(`${BASE}?test&unlockall&autoplay&stage=echocats`);
    await page.click('#btn-start');
    await page.evaluate(hideAutoTag);
    await page.waitForFunction(() => document.getElementById('scr-results').classList.contains('active'), null, { timeout: 120000 });
    await page.waitForTimeout(1200);
    await shot(page, 'results');
    await page.close();
  })());
  // README decorations cut from the game itself: banner, play button, medals, lettering
  jobs.push((async () => {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.goto(BASE + '?test');
    await page.addStyleTag({ content: '.start-cta, .start-sub { display: none !important; }' });
    await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(OUT, 'banner.jpg'), type: 'jpeg', quality: Q, clip: { x: 0, y: 110, width: 1280, height: 520 } });
    // a real game button and the medal art, rendered by the game's own code
    await page.evaluate(async () => {
      const { setLetters, lettersSVG } = await import('/src/lettering.js');
      const box = document.createElement('div');
      box.id = 'kit';
      box.style.cssText = 'position:fixed;left:20px;top:20px;display:flex;gap:30px;align-items:center;padding:16px;z-index:99;pointer-events:none';
      const b = document.createElement('span');
      b.className = 'btn primary big'; b.id = 'kit-play';
      setLetters(b, 'Play in your browser', 20, { fill: '#2a1636', outline: 0, shadow: 0, weight: 2.5 });
      box.appendChild(b);
      document.getElementById('ui').appendChild(box);
      void lettersSVG;
    });
    const btn = await page.$('#kit-play');
    await btn.screenshot({ path: path.join(OUT, 'play-button.png'), omitBackground: true });
    await page.close();
  })());
  jobs.push((async () => {
    const page = await browser.newPage({ viewport: { width: 1240, height: 470 } });
    await page.goto(BASE + 'tests/lettering.html');
    await page.waitForFunction(() => window.__done);
    const cv = await page.$('#c');
    await cv.screenshot({ path: path.join(OUT, 'lettering.jpg'), type: 'jpeg', quality: Q });
    await page.close();
  })());
  await Promise.all(jobs);
  await browser.close();
  server.close();
  for (const f of fs.readdirSync(OUT)) console.log(f.padEnd(22), (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB');
})().catch((e) => { console.error(e); process.exit(1); });
