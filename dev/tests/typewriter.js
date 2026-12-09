// 確認用: 問題文の文字送りと押した位置の「／」（H7）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const t0 = await m.evaluate(() => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [{ type: 'free_oral', q: '日本で一番高い山は富士山ですが、二番目に高い山は何でしょう？', correct: ['北岳'] }]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 });
    const t0 = Date.now(); window.__t0 = t0; V.render({ step: 'answering', qIndex: 0, typeAt: t0, typeCps: 10 }); return t0; });
  await m.waitForTimeout(1500);
  const vis = () => m.evaluate(() => { const a = document.querySelector('.q-area'); const r = a.querySelector('.tw-rest'); return a.textContent.length - (r ? r.textContent.length : 0); });
  console.log('1.5秒:', await vis());
  await m.evaluate(() => { window.__fakeDb.ref('rooms/R/players').set({ b: { name: 'はなこ', buzzTime: window.__t0 + 1200 } }); });
  await m.waitForTimeout(100);
  await m.evaluate(() => { window.App.Viewer.render({ step: 'answering', qIndex: 0, typeAt: window.__t0, typeCps: 10, currentAnswerer: 'b', currentAnswererName: 'はなこ' }); });
  await m.waitForTimeout(2200); await m.screenshot({ path: `${OUT}/typewriter-stop.png` });
  console.log('押した後:', await vis(), await m.evaluate(() => document.querySelector('.q-area').innerText));
  await m.evaluate(() => { window.App.Viewer.render({ step: 'answering', qIndex: 0, typeAt: window.__t0, typeCps: 10 }); });
  await m.waitForTimeout(1000); console.log('再開1秒:', await vis());
  await m.evaluate(() => { window.App.Viewer.render({ step: 'reveal_correct', qIndex: 0, typeAt: window.__t0, typeCps: 10 }); });
  await m.waitForTimeout(800); await m.screenshot({ path: `${OUT}/typewriter-reveal.png` });
  await b.close();
})();
