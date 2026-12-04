// Performance probe:  node tests/perf.cjs [ids...]
// Runs each stage (autoplay) at phone size (390×844, DPR 3) with the CPU throttled 4×
// and reports: frame-loop JS time per frame (p50 / p95 / max) and the JS heap
// allocation rate (sum of heap growth between samples, i.e. garbage produced).
// Note: headless Chromium rasterises canvas in software, so absolute numbers are
// pessimistic compared with a real phone GPU; the allocation rate is the key signal.
const { chromium } = require('playwright');
const { serve } = require('./serve.cjs');

(async () => {
  const server = await serve(0);
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info'] });
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['blobband', 'pogopals', 'dumpling', 'echocats', 'shadow', 'barber', 'sky', 'night', 'remix'];
  for (const id of ids) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await page.goto(`${BASE}?test&unlockall&autoplay&stage=${id}`);
    await page.tap('#btn-start');
    await page.waitForTimeout(9000); // into the play section
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const r = await page.evaluate(() => new Promise((resolve) => {
      const app = window.__pp;
      const times = [];
      const orig = app.loop;
      // wrap the frame loop to time it
      app.loop = (ts) => { const a = performance.now(); orig(ts); times.push(performance.now() - a); };
      let grow = 0, last = performance.memory.usedJSHeapSize;
      const iv = setInterval(() => {
        const m = performance.memory.usedJSHeapSize;
        if (m > last) grow += m - last;
        last = m;
      }, 50);
      setTimeout(() => {
        clearInterval(iv);
        app.loop = orig;
        times.sort((x, y) => x - y);
        const q = (p) => times[Math.min(times.length - 1, Math.floor(times.length * p))];
        resolve({ frames: times.length, p50: q(0.5), p95: q(0.95), max: times[times.length - 1], kbPerSec: grow / 1024 / 6 });
      }, 6000);
    }));
    console.log(`${id.padEnd(9)} frames ${String(r.frames).padStart(4)} in 6 s   frame JS p50 ${r.p50.toFixed(2)} ms  p95 ${r.p95.toFixed(2)} ms  max ${r.max.toFixed(1)} ms   heap growth ${r.kbPerSec.toFixed(0)} KB/s`);
    await ctx.close();
  }
  await browser.close();
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
