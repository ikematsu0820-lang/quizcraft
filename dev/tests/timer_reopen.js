// 確認用: 時間切れで締め切ったあと「+10秒」→「再開」で、また答えを受け付ける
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', timeLimitEnabled: 'on', timeLimitSeconds: 2 }, questions: [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const step = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/step`), room);
  await h.waitForTimeout(2600);
  const closed = await step();
  await h.evaluate(() => { window.App.Studio.extendTimer(10); window.App.HostConsole.togglePause(); }); await h.waitForTimeout(500);
  const phase = await h.evaluate(() => (document.querySelector('#studio-q-number-large .hc-phase') || {}).textContent);
  console.log('再開:', closed, await step(), phase);
  await b.close();
})();
