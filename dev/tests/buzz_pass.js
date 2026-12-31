// 確認用: 早押しで誤答したあと、もう押していた2番目の人に解答権が移るか
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', buzzWrongAction: 'next', buzzV: 2, buzzPenalty: 'otetski' }, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true })); }, room);
  await h.waitForTimeout(500);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const now = Date.now();
  await h.evaluate(([room, now]) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: now, buzzPressAt: now }); window.__fakeDb.ref(`rooms/${room}/players/p1`).update({ buzzTime: now + 50, buzzPressAt: now + 50 }); }, [room, now]);
  await h.waitForTimeout(800);
  const ans = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/currentAnswererName`), room);
  console.log('first answerer:', await ans());
  await h.evaluate(() => window.App.Studio.judgeBuzz(false)); await h.waitForTimeout(1200);
  console.log('after wrong:', await ans());
  // 2人とも誤答したら、押せる人がいないので問題を終える（正解の発表へ）
  await h.evaluate(() => window.App.Studio.judgeBuzz(false)); await h.waitForTimeout(1200);
  console.log('all wrong -> step', await h.evaluate(() => window.App.Studio.currentStepId));
  await b.close();
})();
