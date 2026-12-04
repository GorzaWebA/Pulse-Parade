// Stage checks:
//   node tests/stages.cjs [ids...]   (default: every stage)
// For each stage, in parallel headless pages:
//   A) autoplay run → must finish with Superb, 100 % accuracy, no misses, zero console errors
//   B) "real input" run → genuine KeyboardEvents are dispatched at the note times (keydown
//      for presses, keyup for releases); for every judged input we log the scheduled note
//      time vs the actual input time and check that the judge's error equals the real
//      dispatch error (i.e. the timestamp → audio-clock pipeline adds no error).
const { chromium } = require('playwright');
const { serve } = require('./serve.cjs');

const PORT = 8126;
const BASE = `http://127.0.0.1:${PORT}/`;

async function runAuto(browser, id) {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}?test&unlockall&autoplay&stage=${id}`);
  await page.click('#btn-start');
  await page.waitForFunction(() => document.getElementById('scr-results').classList.contains('active'), null, { timeout: 120000 });
  const s = await page.evaluate(() => { const s = { ...window.__pp.lastStats }; delete s.log; return s; });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${process.env.SHOTS || '/tmp'}/result-${id}.png` });
  await page.close();
  return { s, errors };
}

async function runReal(browser, id) {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}?test&unlockall&stage=${id}`);
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__pp.runner.state === 'play', null, { timeout: 10000 });
  // Schedule real keyboard events at the note times, measuring when each was really created.
  const dispatch = await page.evaluate(() => new Promise((resolve) => {
    const app = window.__pp;
    const notes = app.runner.judge.notes;
    const sent = [];
    let i = 0;
    const next = () => {
      if (i >= notes.length) return setTimeout(() => resolve(sent), 400);
      const n = notes[i];
      const target = app.audio.perfAt(n.time + app.input.offset);
      setTimeout(() => {
        const type = n.kind === 'press' ? 'keydown' : 'keyup';
        if (n.kind === 'press' && app.input.keys.has('Space')) {
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
        }
        const ev = new KeyboardEvent(type, { code: 'Space', key: ' ' });
        sent.push({ beat: n.beat, kind: n.kind, scheduled: n.time, actual: app.audio.heardAt(ev.timeStamp) - app.input.offset });
        window.dispatchEvent(ev);
        // tap games: release right away (releases are ignored when not judged)
        if (n.kind === 'press' && !(notes[i + 1] && notes[i + 1].kind === 'release')) {
          window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space', key: ' ' }));
        }
        i++; next();
      }, Math.max(0, target - performance.now() - 1));
    };
    next();
  }));
  await page.waitForFunction(() => document.getElementById('scr-results').classList.contains('active'), null, { timeout: 120000 });
  const res = await page.evaluate(() => { const s = window.__pp.lastStats; return { log: s.log, rank: s.rank, acc: s.accuracy, miss: s.miss }; });
  await page.close();
  return { dispatch, res, errors };
}

(async () => {
  const server = await serve(PORT);
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ids = process.argv.slice(2).length ? process.argv.slice(2)
    : ['blobband', 'pogopals', 'dumpling', 'echocats', 'shadow', 'barber', 'sky', 'night', 'remix'];
  let failed = 0;
  const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };
  // Run a few stages at a time: the synthetic-input harness relies on setTimeout, which
  // gets sloppy when the machine is overloaded with many audio pages at once.
  const results = [];
  const CONC = +process.env.CONC || 2;
  for (let i = 0; i < ids.length; i += CONC) {
    const batch = ids.slice(i, i + CONC).map(async (id) => {
      const [a, r] = await Promise.all([runAuto(browser, id), runReal(browser, id)]);
      return { id, a, r };
    });
    results.push(...(await Promise.all(batch)));
  }
  for (const { id, a, r } of results) {
    console.log(`\n── ${id} ──`);
    const s = a.s;
    check(s.rank === 'superb' && s.miss === 0 && s.accuracy > 99.9,
      `autoplay: ${s.rank}, ${s.accuracy.toFixed(1)}%, P${s.perfect} G${s.good} M${s.miss} of ${s.total}, score ${s.score}`);
    check(a.errors.length === 0, `autoplay: zero console errors ${a.errors.join(' | ')}`);
    // real-input timing log: every synthetic input must be graded exactly by its TRUE error
    // (when it was really dispatched vs. when the note was scheduled)
    const log = r.res.log;
    let maxDiff = 0, maxErr = 0, gradeMismatch = 0, inWindow = 0;
    for (const d of r.dispatch) {
      const trueErr = (d.actual - d.scheduled) * 1000;
      const e = log.find((x) => x.beat === d.beat && x.kind === d.kind);
      const expect = Math.abs(trueErr) <= 45 ? 'perfect' : Math.abs(trueErr) <= 100 ? 'good' : 'miss';
      if (expect !== 'miss') inWindow++;
      const got = e ? e.grade : 'miss';
      // allow 0.5 ms of slack right at a window edge
      if (got !== expect && Math.abs(Math.abs(trueErr) - (expect === 'good' ? 45 : 100)) > 0.5) gradeMismatch++;
      if (e) { maxDiff = Math.max(maxDiff, Math.abs(trueErr - e.errMs)); maxErr = Math.max(maxErr, Math.abs(e.errMs)); }
    }
    const sample = log.slice(0, 6).map((e) =>
      `     ${e.kind.padEnd(7)} beat ${e.beat.toFixed(3).padStart(7)}  scheduled ${e.scheduled.toFixed(4)} s  input ${e.input.toFixed(4)} s  err ${e.errMs.toFixed(2).padStart(6)} ms  ${e.grade}`).join('\n');
    console.log(sample);
    check(log.length === inWindow, `real input: ${log.length}/${r.dispatch.length} inputs judged as hits (${inWindow} were really dispatched inside ±100 ms)`);
    check(maxDiff < 1.0, `real input: judge error matches true dispatch error within ${maxDiff.toFixed(3)} ms`);
    check(gradeMismatch === 0, `real input: every grade matches its true error (${r.res.rank}, ${r.res.acc.toFixed(1)}%, max |err| ${maxErr.toFixed(1)} ms)`);
    check(r.errors.length === 0, `real input: zero console errors ${r.errors.join(' | ')}`);
  }
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nall stage checks passed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
