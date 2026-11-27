// Screenshot helper:  node tests/shots.cjs <outDir> <stageId> [times...]
const { chromium } = require('playwright');
const { serve } = require('./serve.cjs');
(async () => {
  const [out, id, ...times] = process.argv.slice(2);
  const server = await serve(0);
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const sizes = [['land', 1280, 720], ['port', 390, 844]];
  await Promise.all(sizes.map(async ([tag, w, h]) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('pageerror', (e) => console.log('ERR', String(e)));
    page.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); });
    if (id === 'menu') {
      await page.goto(`http://127.0.0.1:${port}/?test&unlockall`);
      await page.screenshot({ path: `${out}/start-${tag}.png` });
      await page.click('#btn-start'); await page.waitForTimeout(1500);
      await page.screenshot({ path: `${out}/title-${tag}.png` });
      await page.click('[data-go="select"]'); await page.waitForTimeout(800);
      await page.screenshot({ path: `${out}/select-${tag}.png` });
    } else {
      await page.goto(`http://127.0.0.1:${port}/?test&unlockall&autoplay&stage=${id}`);
      await page.click('#btn-start');
      let last = 0;
      for (const ts of times) {
        await page.waitForTimeout((+ts - last) * 1000); last = +ts;
        await page.screenshot({ path: `${out}/${id}-${tag}-${ts}.png` });
      }
    }
    await page.close();
  }));
  await browser.close(); server.close();
})();
