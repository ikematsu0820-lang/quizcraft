const { OUT, launch } = require('./open_lib.js');
(async () => { const b = await launch();
  for (const [w, h] of [[390, 844], [720, 900], [1280, 900]]) { const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto('http://127.0.0.1:8765/dev/tests/ax_page.html'); await p.waitForTimeout(500);
    console.log(w, await p.evaluate(() => document.documentElement.scrollWidth)); if (w === 390) { await p.click('#pad button:nth-child(2)'); await p.waitForTimeout(300); }
    await p.screenshot({ path: `${OUT}/page-${w}.png`, fullPage: true }); if (w === 1280) { for (const c of ['富', '士', '山']) await p.click(`#pad button:has-text("${c}")`); console.log(await p.textContent('#ph')); await p.screenshot({ path: `${OUT}/page-top.png` }); } }
  await b.close(); })();
