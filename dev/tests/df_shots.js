const { chromium } = require(process.env.PLAYWRIGHT); const path = require('path');
(async () => { const b = await chromium.launch();
 for (const [n, root] of [['前', '/tmp/before'], ['後', process.cwd()]]) for (const [t, side, a, c] of [['choice', 'off', 'place', 'reveal'], ['choice', 'on', 'color', 'place'], ['choice', 'on', 'place', 'timer']]) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 }); await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.route(/gstatic|jsdelivr/, r => r.abort());
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(900);
  await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }); await p.evaluate(t => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(500); await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
  await p.evaluate(() => { const x = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!x.classList.contains('cp-tab-on')) x.click(); }); await p.waitForTimeout(300);
  await p.click(`#cp-right [data-free="${side}"]`).catch(() => {}); await p.waitForTimeout(200);
  if (await p.evaluate(() => !!document.querySelector('#cp-right #design-subtab-body:not(.hidden)'))) { await p.evaluate(() => document.querySelector('#cp-right .design-subtab-btn.on').click()); }
  for (const k of [a, c]) { await p.click(`#cp-right .design-subtab-btn[data-tab="${k}"]`); await p.waitForTimeout(250); }
  await p.mouse.move(600, 500); await p.waitForTimeout(400);
  await p.screenshot({ path: `df/${n}-${side}-${a}-${c}.png` }); await p.locator('#cp-right').screenshot({ path: `df/${n}-${side}-${a}-${c}-欄.png` }); await ctx.close(); }
 await b.close(); })();
