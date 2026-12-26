// 確認用: スマホのデザインの見本 — 昼のバラエティだけ見本がずれて縮んでいた（テーマの印 tv-ring が時計の円の決まりに当たっていた 2026-12-26 持ち主）
//   写真は dev/tests/out/theme-pop-stage.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'look')); await p.waitForTimeout(500);
  const out = [];
  let base = null;
  for (const id of ['golden', 'pop', 'neon']) {
    await p.evaluate((id) => document.querySelector(`[data-theme-id="${id}"]`).click(), id); await p.waitForTimeout(400);
    const r = await p.evaluate(() => { const s = document.getElementById('cm-sheet-stage').getBoundingClientRect(); return [s.x, s.y, s.width, s.height].map(Math.round).join(','); });
    if (!base) base = r;
    out.push(`${id}=${r === base ? '同じ' : r}`);
    if (id === 'pop') await p.screenshot({ path: `${OUT}/theme-pop-stage.png`, clip: { x: 0, y: 0, width: 390, height: 500 } });
  }
  console.log(out.join(' '));
  await b.close();
})();
