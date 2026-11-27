// Core checks (no minigames needed):
//   1. index.html loads, start → title with zero console errors
//   2. scheduler test page: scheduled vs actual sound times (sample accurate)
//   3. calibration flow with synthetic taps 30 ms late → offset ≈ +30 ms
// Run:  node tests/core.cjs
const { chromium } = require('playwright');
const { serve } = require('./serve.cjs');

const PORT = 8124;
const BASE = `http://127.0.0.1:${PORT}/`;
const ARGS = ['--autoplay-policy=no-user-gesture-required'];

(async () => {
  const server = await serve(PORT);
  const browser = await chromium.launch({ args: ARGS });
  let failed = 0;
  const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };

  // 1. page load + title
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '?test');
    await page.waitForTimeout(400);
    await page.click('#btn-start');
    await page.waitForTimeout(1200);
    const active = await page.evaluate(() => document.querySelector('.screen.active').id);
    check(active === 'scr-title', `title screen shown after tap (${active})`);
    const st = await page.evaluate(() => window.__pp.audio.ctx.state);
    check(st === 'running', `AudioContext running (${st})`);
    await page.click('[data-go="settings"]');
    await page.waitForTimeout(300);
    await page.click('#scr-settings [data-go="title"]');
    await page.waitForTimeout(300);
    check(errors.length === 0, `zero console errors on load/title/settings ${errors.length ? JSON.stringify(errors) : ''}`);
    await page.close();
  }

  // 2. scheduler accuracy
  {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else console.log('   ' + m.text()); });
    await page.goto(BASE + 'tests/scheduler.html');
    await page.click('#go');
    await page.waitForFunction(() => window.__result, null, { timeout: 30000 });
    const r = await page.evaluate(() => window.__result);
    check(r.detected >= r.n, `all ${r.n} scheduled clicks detected (${r.detected})`);
    check(r.maxErrMs < 0.1, `scheduled vs actual max error ${r.maxErrMs.toFixed(4)} ms (< 0.1 ms)`);
    check(r.roundTripMaxBeats < 1e-9, `beat→time→beat round trip exact (${r.roundTripMaxBeats})`);
    check(Math.abs(r.firstIntervalMs - 500) < 0.01 && Math.abs(r.lastIntervalMs - 333.33) < 0.5,
      `tempo ramp intervals 120→180 BPM (${r.firstIntervalMs.toFixed(2)} → ${r.lastIntervalMs.toFixed(2)} ms)`);
    check(errors.length === 0, 'scheduler page: zero console errors');
    await page.close();
  }

  // 3. calibration with synthetic taps that are 30 ms late
  {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(BASE + '?test');
    await page.click('#btn-start');
    await page.waitForTimeout(500);
    await page.click('#scr-title [data-go="calib"]');
    await page.waitForTimeout(300);
    // Dispatch real KeyboardEvents (timestamped by the browser) ~30 ms after each click.
    // setTimeout itself is late by a few ms, so we record when each event was really
    // created and compute the offset the calibration SHOULD find from that.
    const expected = await page.evaluate(() => new Promise((resolve) => {
      const app = window.__pp;
      let b = 4;
      const errs = [];
      const step = () => {
        if (app.calib.state !== 'run') return resolve(errs);
        const click = app.conductor.beatToTime(b);
        const target = app.audio.perfAt(click + 0.030);
        setTimeout(() => {
          const ev = new KeyboardEvent('keydown', { code: 'Space', key: ' ' });
          errs.push(app.audio.heardAt(ev.timeStamp) - click);
          window.dispatchEvent(ev);
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
          b++; step();
        }, Math.max(0, target - performance.now()));
      };
      setTimeout(step, 300);
    }));
    const expMs = (expected.reduce((a, b) => a + b, 0) / expected.length) * 1000;
    console.log(`   synthetic taps: intended +30 ms, actually dispatched at mean +${expMs.toFixed(2)} ms`);
    const res = await page.evaluate(() => window.__pp.calib.result);
    check(!!res, 'calibration produced a result');
    if (res) check(Math.abs(res.offsetMs - expMs) <= 1.5, `calibrated offset ${res.offsetMs} ms matches actual tap lateness ${expMs.toFixed(1)} ms (spread ${res.spreadMs} ms)`);
    await page.click('#calib-save');
    const off = await page.evaluate(() => JSON.parse(localStorage.getItem('pulseparade.v1')).settings.offsetMs);
    check(res && off === res.offsetMs, `offset saved to localStorage (${off})`);
    check(errors.length === 0, `calibration: zero console errors ${errors.join(' | ')}`);
    await page.close();
  }

  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nall core checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
