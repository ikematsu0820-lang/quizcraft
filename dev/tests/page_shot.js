const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); fs.mkdirSync('shout', { recursive: true });
  for (const [w, h] of [[390, 844], [1200, 900]]) for (const t of w === 390 ? ['dark'] : ['light']) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, colorScheme: t })).newPage(); p.on('pageerror', e => { fs.appendFileSync('shout/err.txt', e.message + '\n'); });
    await p.goto('http://127.0.0.1:8765/audit-page/index.html'); await p.waitForTimeout(800);
    fs.appendFileSync('shout/err.txt', `${w} sw=${await p.evaluate(() => document.documentElement.scrollWidth)}\n`);
    if (w === 1200) { await p.click('#slow1'); for (let i = 0; i < 12; i++) { await p.waitForTimeout(450); await p.locator('#d1').screenshot({ path: `shout/d1-${String(i).padStart(2, 0)}.jpg`, type: 'jpeg' }); }
      await p.locator('#d2').scrollIntoViewIfNeeded(); await p.click('#play2'); await p.click('#play3'); await p.waitForTimeout(1100); await p.locator('.two').screenshot({ path: 'shout/two.jpg', type: 'jpeg' }); await p.waitForTimeout(2500); }
    await p.evaluate(() => document.querySelectorAll('img').forEach(x => x.loading = 'eager')); await p.waitForTimeout(800);
    await p.screenshot({ path: `shout/page-${w}.png`, fullPage: true }); }
  await b.close(); })();
