// 確認用: 「1つ戻る」でやり直した問題でも、サバイバルのミスが数えられて脱落する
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', gameType: 'survival', survivalLives: 1 }, questions: [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const alive = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players/p0/isAlive`), room);
  const miss = async () => {
    const t = Date.now();
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]);
    await h.waitForTimeout(800);
    await h.evaluate(() => window.App.Studio.judgeBuzz(false)); await h.waitForTimeout(1200);
  };
  await miss();
  const first = await alive();
  await h.evaluate(() => window.App.HostConsole.back()); await h.waitForTimeout(1200);
  const restored = await alive();
  await miss();
  console.log('脱落:', [first, restored, await alive()].join(','));
  await b.close();
})();
