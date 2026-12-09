// 確認用: スマホの待合室（テスト）— 戻るの形・部屋コードがはみ出さないか・スイッチ・下の切り替えの色
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'なんとかクイズ', config: { mode: 'buzz', playerGuide: '分かったら PUSH! を押して、口で答えます。正解すると1点。最高得点で勝利。' }, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }); });
  await h.waitForTimeout(1500);
  const code = await h.evaluate(() => window.App.State.currentRoomId);
  // 部屋コードを長いテストの形に（はみ出しの確認）
  await h.evaluate(() => { const c = document.querySelector('#host-lobby .hl-code'); if (c) c.textContent = 'TEST-4806'; const t = document.querySelector('#host-lobby .hl-back'); });
  await h.evaluate(() => { try { window.App._showTestNavBar('TEST-4806', 2); } catch (e) { console.log(e.message); } });
  await h.waitForTimeout(800);
  console.log('code overflow:', await h.evaluate(() => { const c = document.querySelector('#host-lobby .hl-code'); const w = c.parentElement; return c.scrollWidth + ' / ' + w.clientWidth; }));
  await h.screenshot({ path: `${OUT}/lobby-look-top.png` });
  await h.evaluate(() => window.scrollTo(0, 9999)); await h.waitForTimeout(300);
  await h.screenshot({ path: `${OUT}/lobby-look-bottom.png` });
  await b.close();
})();
