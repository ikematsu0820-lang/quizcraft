const path = require('path'), fs = require('fs'); const OUT = path.join(__dirname, 'out', 'nd'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/www\.gstatic|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => console.log('@@ エラー', e.message.slice(0, 200)));
  await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(1200);
  await p.evaluate(() => App.Ui.showView(App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
  await p.evaluate(() => App.CreatorMobile.openSheet('design', 'look')); await p.waitForTimeout(800);
  for (const t of ['case', 'station', 'izakaya', 'festival', 'yose', 'cinema']) {
    await p.evaluate((t) => document.querySelector(`[data-theme-id="${t}"]`).click(), t); await p.waitForTimeout(900);
    await p.evaluate((t) => document.querySelector(`[data-theme-id="${t}"]`).scrollIntoView({ block: 'center' }), t); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/card-${t}.jpg`, type: 'jpeg', quality: 80 });
  }
  await p.evaluate(() => document.querySelector('[data-ground="curtain"]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/card-ground.jpg`, type: 'jpeg', quality: 80 });
  // PC の作る画面
  const c2 = await b.newContext({ viewport: { width: 1280, height: 800 } }); await c2.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await c2.route(/www\.gstatic|jsdelivr/, r => r.abort());
  const q = await c2.newPage(); q.on('pageerror', e => console.log('@@ PCエラー', e.message.slice(0, 200))); await q.goto('http://127.0.0.1:8765/index.html'); await q.waitForTimeout(1200);
  for (const t of ['izakaya', 'yose', 'station']) {
    await q.evaluate((t) => { App.Creator.loadSet('K', { title: 'T', questions: [{ type: 'choice', q: '日本一大きい湖は？', c: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], correct: [1], correctIndex: 1, design: App.Themes.apply({ ...App.Design.defaults }, t) }], config: { mode: 'normal' } }); }, t); await q.waitForTimeout(1200);
    await q.screenshot({ path: `${OUT}/pc-${t}.jpg`, type: 'jpeg', quality: 80 });
  }
  await b.close(); console.log('@@ cards ok');
})().catch(e => { console.log('@@ 止まった', e.stack); process.exit(1); });
