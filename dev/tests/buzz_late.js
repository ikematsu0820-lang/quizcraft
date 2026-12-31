// 確認用: 早押しで、誰かが解答中に少し遅れて押した人も並び、誤答したら解答権が移るか（T8）
//   解答者の画面: 解答中でも PUSH! が押せる → 押すと「2番目に押しました」
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', buzzWrongAction: 'next', buzzV: 2, buzzPenalty: 'otetski' }, questions: [{ type: 'free_oral', q: '日本で一番高い山は？', correct: ['富士山'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  // この画面は「はなこ」として入る
  await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'はなこ'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1200);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const showPlayer = () => h.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
  const now = Date.now();
  await h.evaluate(([room, now]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: now, buzzPressAt: now }), [room, now]);
  await h.waitForTimeout(1200);
  await h.waitForTimeout(500);
  await showPlayer(); await h.waitForTimeout(400);
  const btn = () => h.evaluate(() => { const b = document.getElementById('player-buzz-btn'); return `${b.textContent.trim()}${b.disabled ? '(押せない)' : ''}`; });
  const banner = () => h.evaluate(() => (document.querySelector('#player-game-view .pl-state, #player-state-banner')?.innerText || '').replace(/\s+/g, ' '));
  console.log('while たろう answers:', await btn(), '|', await banner());
  await h.screenshot({ path: `${OUT}/buzz-late-1.png` });
  // 1秒遅れて押す
  await h.evaluate(() => { const b = document.getElementById('player-buzz-btn'); b.click(); });
  await h.waitForTimeout(1000);
  await showPlayer(); await h.waitForTimeout(300);
  console.log('order:', await h.evaluate((room) => JSON.stringify(window.__fakeDb._get(`rooms/${room}/status/buzzOrder`)), room), '| button:', await btn(), '|', await banner());
  await h.screenshot({ path: `${OUT}/buzz-late-2.png` });
  await h.evaluate(() => window.App.Studio.judgeBuzz(false)); await h.waitForTimeout(1200);
  console.log('after wrong:', await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/currentAnswererName`), room));
  await b.close();
})();
