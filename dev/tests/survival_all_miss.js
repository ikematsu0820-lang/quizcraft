// 確認用: サバイバルで残りの全員が同じ問題で外したら、その人たちは残る（勝った人がいなくならない）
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
  if (process.env.ALLOUT) await h.evaluate(() => { window.__allOut = true; });
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: Object.assign({ mode: 'buzz', gameType: 'survival', survivalLives: 1 }, window.__allOut ? { survivalAllOut: 'out' } : {}), questions: [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const st = () => h.evaluate((room) => ['p0','p1'].map(id => window.__fakeDb._get(`rooms/${room}/players/${id}/isAlive`)).join(','), room);
  // 2人とも外れ
  await h.evaluate((room) => { ['p0','p1'].forEach(id => window.__fakeDb.ref(`rooms/${room}/players/${id}`).update({ lastResult: 'lose' })); }, room);
  await h.evaluate(() => { const room = window.App.State.currentRoomId; window.App.Studio.checkSurvival(window.__fakeDb._get(`rooms/${room}/players`)); }); await h.waitForTimeout(800);
  console.log('全員外れ:', await st());
  await b.close();
})();
