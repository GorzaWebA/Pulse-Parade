// UI flow checks:  node tests/flow.cjs
//  - stage cards lock/unlock from saved progress; Remix locked until all six are cleared
//  - Esc pauses: AudioContext suspended, beat frozen; Resume continues the clock
//  - losing focus (blur) mid-stage auto-pauses
//  - touch taps on a phone-sized viewport reach the judge; page does not scroll/zoom
//  - D toggles the debug overlay; settings persist; zero console errors throughout
const { chromium, devices } = require('playwright');
const { serve } = require('./serve.cjs');

(async () => {
  const server = await serve(0);
  const BASE = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let failed = 0;
  const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };
  const errors = [];
  const watch = (page) => {
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
  };

  // ── progression ──
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch(page);
    await page.goto(BASE + '?test');
    await page.click('#btn-start');
    await page.click('[data-go="select"]');
    await page.waitForTimeout(300);
    let locked = await page.$$eval('.card', (cs) => cs.map((c) => c.classList.contains('locked')));
    check(JSON.stringify(locked) === JSON.stringify([false, true, true, true, true, true, true, true, true]), `fresh save: only stage 1 unlocked ${JSON.stringify(locked)}`);
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('pulseparade.v1') || '{"settings":{},"progress":{}}');
      d.progress = { blobband: { rank: 'ok', score: 3000, accuracy: 70, flawless: false, plays: 1 } };
      localStorage.setItem('pulseparade.v1', JSON.stringify(d));
    });
    await page.reload();
    await page.click('#btn-start');
    await page.click('[data-go="select"]');
    await page.waitForTimeout(300);
    locked = await page.$$eval('.card', (cs) => cs.map((c) => c.classList.contains('locked')));
    check(!locked[0] && !locked[1] && locked[2], 'OK on stage 1 unlocks stage 2 only');
    const medal = await page.$eval('.card .medal', (m) => m.getAttribute('class')).catch(() => '');
    check(medal.includes('silver'), `stage 1 card shows a silver (OK) medal (${medal})`);
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('pulseparade.v1'));
      for (const id of ['blobband', 'pogopals', 'dumpling', 'echocats', 'shadow', 'barber', 'sky']) d.progress[id] = { rank: 'superb', score: 5000, accuracy: 95, flawless: true, plays: 1 };
      localStorage.setItem('pulseparade.v1', JSON.stringify(d));
    });
    await page.reload(); await page.click('#btn-start'); await page.click('[data-go="select"]'); await page.waitForTimeout(300);
    locked = await page.$$eval('.card', (cs) => cs.map((c) => c.classList.contains('locked')));
    check(!locked[7] && locked[8], 'seven cleared: Night Drummers open, Remix still locked');
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('pulseparade.v1'));
      d.progress.night = { rank: 'tryagain', score: 1000, accuracy: 40, flawless: false, plays: 1 };
      localStorage.setItem('pulseparade.v1', JSON.stringify(d));
    });
    await page.reload(); await page.click('#btn-start'); await page.click('[data-go="select"]'); await page.waitForTimeout(300);
    locked = await page.$$eval('.card', (cs) => cs.map((c) => c.classList.contains('locked')));
    check(locked[8], 'Try Again on stage 8 keeps the Remix locked');
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('pulseparade.v1'));
      d.progress.night.rank = 'ok';
      localStorage.setItem('pulseparade.v1', JSON.stringify(d));
    });
    await page.reload(); await page.click('#btn-start'); await page.click('[data-go="select"]'); await page.waitForTimeout(300);
    locked = await page.$$eval('.card', (cs) => cs.map((c) => c.classList.contains('locked')));
    check(!locked[8], 'all eight cleared: Remix unlocked');
    await page.evaluate(() => {
      const d = JSON.parse(localStorage.getItem('pulseparade.v1'));
      d.progress = { blobband: { rank: 'ok', score: 1, accuracy: 70, flawless: false, plays: 1 }, barber: { rank: 'ok', score: 1, accuracy: 70, flawless: false, plays: 1 } };
      localStorage.setItem('pulseparade.v1', JSON.stringify(d));
    });
    await page.reload(); await page.click('#btn-start'); await page.click('[data-go="select"]'); await page.waitForTimeout(300);
    locked = await page.$$eval('.card', (cs) => cs.map((c) => c.classList.contains('locked')));
    check(!locked[5] && locked[4], 'a stage you already played stays open (saves from before the new stages)');
    // the eight stage cards sit in two even rows of four
    const rows = await page.$$eval('.card:not(.remix)', (cs) => cs.map((c) => Math.round(c.getBoundingClientRect().top)));
    const heights = await page.$$eval('.card:not(.remix)', (cs) => cs.map((c) => Math.round(c.getBoundingClientRect().height)));
    check(new Set(rows.slice(0, 4)).size === 1 && new Set(rows.slice(4, 8)).size === 1 && rows[4] > rows[0] && new Set(heights).size === 1,
      `stage cards line up: two rows of four, equal heights (${[...new Set(rows)]} / ${[...new Set(heights)]})`);
    await page.close();
  }

  // ── pause / resume / blur / debug ──
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    watch(page);
    await page.goto(BASE + '?test');
    await page.click('#btn-start');
    await page.click('[data-go="select"]');
    await page.waitForTimeout(200);
    await page.click('.card:not(.locked)');
    await page.waitForTimeout(6500);
    const beatAt = () => page.evaluate(() => window.__pp.conductor.timeToBeat(window.__pp.audio.now()));
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => ({ s: window.__pp.audio.ctx.state, scr: document.querySelector('.screen.active').id }));
    check(st.s === 'suspended' && st.scr === 'scr-pause', `Esc pauses: context ${st.s}, screen ${st.scr}`);
    const b1 = await beatAt(); await page.waitForTimeout(700); const b2 = await beatAt();
    check(Math.abs(b2 - b1) < 1e-6, `beat frozen while paused (${b1.toFixed(4)} → ${b2.toFixed(4)})`);
    await page.click('#pause-resume');
    await page.waitForTimeout(800);
    const b3 = await beatAt();
    const st2 = await page.evaluate(() => window.__pp.audio.ctx.state);
    check(st2 === 'running' && b3 > b2 + 0.5 && b3 < b2 + 3, `resume continues the clock (${b2.toFixed(2)} → ${b3.toFixed(2)}, ${st2})`);
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForTimeout(300);
    const st3 = await page.evaluate(() => ({ s: window.__pp.audio.ctx.state, scr: document.querySelector('.screen.active').id }));
    check(st3.s === 'suspended' && st3.scr === 'scr-pause', `losing focus auto-pauses (${st3.s}, ${st3.scr})`);
    await page.click('#pause-resume');
    await page.waitForTimeout(300);
    await page.keyboard.press('KeyD');
    await page.waitForTimeout(250);
    const dbg = await page.evaluate(() => ({ hidden: document.getElementById('debug').hidden, text: document.getElementById('debug').textContent }));
    check(!dbg.hidden && /audio ctx time/.test(dbg.text) && /beat/.test(dbg.text) && /last input/.test(dbg.text), 'D shows debug overlay with audio time, beat and last input error');
    await page.keyboard.press('Space');
    await page.waitForTimeout(250);
    const dbg2 = await page.evaluate(() => document.getElementById('debug').textContent);
    console.log('     ' + dbg2.split('\n').join('\n     '));
    await page.keyboard.press('KeyD');
    await page.click('#btn-pause');
    await page.waitForTimeout(200);
    await page.click('#pause-quit');
    await page.waitForTimeout(400);
    const scr = await page.evaluate(() => document.querySelector('.screen.active').id);
    check(scr === 'scr-select', `quit returns to stage select (${scr})`);
    await page.close();
  }

  // ── touch on a phone ──
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    watch(page);
    await page.goto(BASE + '?test&unlockall&stage=blobband');
    await page.tap('#btn-start');
    await page.waitForTimeout(1500);
    const before = await page.evaluate(() => window.__pp.runner.judge.stray + window.__pp.runner.judge.judged);
    for (let i = 0; i < 3; i++) { await page.touchscreen.tap(200, 500); await page.waitForTimeout(150); }
    const after = await page.evaluate(() => window.__pp.runner.judge.stray + window.__pp.runner.judge.judged);
    check(after - before === 3, `3 touch taps reached the judge (${after - before})`);
    const scroll = await page.evaluate(() => [window.scrollY, document.documentElement.scrollHeight <= window.innerHeight + 1]);
    check(scroll[0] === 0 && scroll[1], 'page did not scroll');
    const ta = await page.evaluate(() => getComputedStyle(document.getElementById('view')).touchAction);
    check(ta === 'none', `canvas touch-action: ${ta}`);
    await ctx.close();
  }

  // ── settings persist ──
  {
    const page = await browser.newPage();
    watch(page);
    await page.goto(BASE + '?test');
    await page.click('#btn-start');
    await page.click('[data-go="settings"]');
    await page.click('#off-plus'); await page.click('#off-plus');
    await page.check('#set-flash');
    const s = await page.evaluate(() => JSON.parse(localStorage.getItem('pulseparade.v1')).settings);
    const off = await page.evaluate(() => window.__pp.input.offset);
    check(s.reducedFlash === true && Math.abs(off * 1000 - s.offsetMs) < 1e-6, `settings saved (offset ${s.offsetMs} ms, reducedFlash ${s.reducedFlash}) and applied to input`);
    await page.close();
  }

  // ── no input → Try Again; button mashing must not be rewarded ──
  {
    const run = async (mash) => {
      const page = await browser.newPage();
      watch(page);
      await page.goto(BASE + '?test&unlockall&stage=echocats');
      await page.click('#btn-start');
      if (mash) {
        await page.evaluate(() => {
          window.__mash = setInterval(() => {
            window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ' }));
            window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
          }, 80);
        });
      }
      await page.waitForFunction(() => document.getElementById('scr-results').classList.contains('active'), null, { timeout: 120000 });
      const r = await page.evaluate(() => { clearInterval(window.__mash); const s = window.__pp.lastStats; return { rank: s.rank, acc: s.accuracy, miss: s.miss, total: s.total, stray: s.stray, comment: s.comment }; });
      const rankText = await page.textContent('#res-rank');
      await page.close();
      return { ...r, rankText };
    };
    const [idle, mash] = await Promise.all([run(false), run(true)]);
    check(idle.rank === 'tryagain' && idle.miss === idle.total && idle.rankText === 'Try Again' && idle.comment.length > 0,
      `no input: ${idle.rankText}, ${idle.miss}/${idle.total} missed — "${idle.comment}"`);
    check(mash.rank === 'tryagain', `mashing 12 taps/s: ${mash.rank}, accuracy ${mash.acc.toFixed(1)}%, ${mash.stray} stray taps`);
  }

  // ── Shadow Show: clapping for the wolf is a fault; letting it pass is not ──
  {
    const page = await browser.newPage();
    watch(page);
    await page.goto(BASE + '?test&unlockall&autoplay&stage=shadow');
    await page.click('#btn-start');
    await page.waitForFunction(() => window.__pp.runner.state === 'play');
    const r = await page.evaluate(async () => {
      const app = window.__pp, g = app.runner.game, j = app.runner.judge;
      const [w1, w2] = g.wolves;
      const until = (time) => new Promise((res) => { const f = () => (app.audio.now() >= time ? res() : setTimeout(f, 10)); f(); });
      await until(w1.time + 0.3);                      // the first wolf passes untouched
      const afterPass = j.faults;
      await until(w2.time - 0.05);
      app.input.inject('press', w2.time + app.input.offset); // clap for the second wolf
      return { afterPass, afterClap: j.faults, grade: j.lastGrade, snapped: w2.snapAt > 0 };
    });
    check(r.afterPass === 0 && r.afterClap === 1 && r.snapped, `wolf: letting it pass costs nothing (${r.afterPass}), clapping for it is a fault (${r.afterClap})`);
    await page.close();
  }

  check(errors.length === 0, `zero console errors across all flows ${errors.join(' | ')}`);
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nall flow checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
