// 確認用: 陣取りパネルを作る画面（スマホ）— マスを選ぶと入力欄が見えるか・何番のマスか・まとめて入力の説明
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="territory"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Territory.openCell(17)); await p.waitForTimeout(900);
  await p.screenshot({ path: `${OUT}/tpc-cell.png` });
  console.log('input visible:', await p.evaluate(() => { const r = document.getElementById('question-text').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), '| tag:', await p.evaluate(() => document.getElementById('tp-editing-tag')?.innerText));
  await p.evaluate(() => { const C = window.App.Creator; C.renderBulkPanel && C.renderBulkPanel(); });
  console.log('bulk:', await p.evaluate(() => (document.querySelector('#creator-bulk-panel .bulk-guide')?.innerText || '-').replace(/\s+/g, ' ')));
  await b.close();
})();
