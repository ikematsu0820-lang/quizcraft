// 確認用: PCの作成画面 — 問題一覧の下の「まとめて入力」で、右の「まとめて入力」が開くか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 860 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(800);
  console.log('left:', await p.evaluate(() => [...document.querySelectorAll('#cp-left button')].map(b => b.textContent.trim()).join(' / ')));
  await p.click('#cp-bulk-btn'); await p.waitForTimeout(400);
  console.log('bulk open:', await p.evaluate(() => { const t = document.getElementById('creator-bulk-input'); return !!(t && t.offsetParent) + ' focus=' + (document.activeElement && document.activeElement.id); }));
  await p.screenshot({ path: `${OUT}/pc-bulk.png` });
  await b.close();
})();
