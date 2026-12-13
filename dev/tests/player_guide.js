// 確認用: 解答者の待機画面 — 「始まるまで…」の箱は出さず、「今回の遊び方」を一文ずつ改行
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const guide = '全員が手元に答えを書いて送ります。正解すると1点。最高得点で勝利。';
  await h.evaluate((g) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '練習用', config: { mode: 'normal', playerGuide: g }, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }); }, guide);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'テスト1'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  const r = await h.evaluate(() => ({
    wait: /お待ちください/.test(document.body.innerText),
    lines: [...document.querySelectorAll('.pl-guide p')].map(p => p.textContent),
  }));
  await h.screenshot({ path: `${OUT}/player-guide.png` });
  console.log(`wait ${r.wait} | lines ${JSON.stringify(r.lines)}`);
  await b.close();
})();
