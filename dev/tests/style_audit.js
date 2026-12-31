const { chromium } = require('playwright'); const fs = require('fs'); const OUT = __dirname + '/out/style'; fs.mkdirSync(OUT, { recursive: true });
(async () => { const b = await chromium.launch();
  for (const [w, h] of [[1280, 800], [390, 844]]) { const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('http://127.0.0.1:8765/stylepage/index.html'); await p.waitForTimeout(800);
    await p.evaluate(async () => { document.querySelectorAll('img').forEach(i => i.loading = 'eager'); await Promise.all([...document.images].map(i => i.decode().catch(() => 0))); });
    console.log(w, 'はみ出し', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), '壊れた絵', await p.evaluate(() => [...document.images].filter(i => !i.naturalWidth).length));
    await p.screenshot({ path: `${OUT}/page-${w}.png`, fullPage: true });
    await p.click('[data-f=choice]'); await p.click('[data-v=design-object]'); await p.waitForTimeout(400); console.log(await p.evaluate(() => document.getElementById('im-c').src)); await p.screenshot({ path: `${OUT}/page-${w}-switch.png` }); }
  await b.close(); })();
