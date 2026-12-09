// 確認用: 指名で外したら早押しで横取り（G19）— 外した後に早押しへ切り替わり、横取りの正解に上乗せが入り、次の問題で指名に戻る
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'nominate', stealOnMiss: true, stealBonus: 2 }, questions: [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  await h.evaluate(() => window.App.Studio.nominatePlayer('p0')); await h.waitForTimeout(400);
  await h.evaluate(() => window.App.Studio.updatePlayerScore('p0', false)); await h.waitForTimeout(1500);
  const after = await h.evaluate((room) => [window.__fakeDb._get(`rooms/${room}/config/mode`), window.__fakeDb._get(`rooms/${room}/status/isBuzzActive`), window.App.Data.currentConfig.mode].join(','), room);
  console.log('外した後:', after);
  const t = Date.now();
  await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p1`).update({ buzzTime: t, buzzPressAt: t }), [room, t]);
  await h.waitForTimeout(800);
  console.log('押した人:', await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/currentAnswererName`), room));
  await h.evaluate(() => window.App.Studio.judgeBuzz(true)); await h.waitForTimeout(800);
  console.log('はなこの点:', await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players/p1/periodScore`), room));
  await h.screenshot({ path: `${OUT}/nominate-steal.png` });
  await h.evaluate(() => window.App.Studio.resetPlayerStatus()); await h.waitForTimeout(500);
  console.log('次の問題:', await h.evaluate((room) => [window.__fakeDb._get(`rooms/${room}/config/mode`), window.App.Data.currentConfig.mode].join(','), room));
  await b.close();
})();
