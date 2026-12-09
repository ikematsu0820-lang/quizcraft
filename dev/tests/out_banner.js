// 確認用: モニターの「◯◯ 脱落」は、次の問題に移ったら消える（前は問題文に重なって残っていた）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);  await h.evaluate(() => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz', gameType: 'survival' }; window.__fakeDb.ref('rooms/R/players').set({ k: { name: 'カメ' }, u: { name: 'ウサギ' } }); V.questions = [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'question', qIndex: 0 });
    V.announceOut({ k: { name: 'カメ', isAlive: true } }, { k: { name: 'カメ', isAlive: false } }); });
  await h.waitForTimeout(300);
  const n1 = await h.evaluate(() => document.querySelectorAll('.vw-out').length);
  await h.evaluate(() => window.App.Viewer.render({ step: 'question', qIndex: 1 })); await h.waitForTimeout(300);
  console.log('脱落の知らせ:', n1, await h.evaluate(() => document.querySelectorAll('.vw-out').length));

  await b.close();
})();
