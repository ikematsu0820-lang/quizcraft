// 確認用: 1人で時間内に何個でも答える多答（G17）— 開けるたびに点、同じ答えは数えない、時間が来たら交代
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'nominate', multiKeep: true, answerSec: 2 }, questions: [{ type: 'multi_oral', q: '県', c: ['青森', '岩手', '秋田', '山形'], correct: ['青森', '岩手', '秋田', '山形'] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  await h.evaluate(() => window.App.Studio.nominatePlayer('p0')); await h.waitForTimeout(300);
  for (const i of [0, 1, 1]) { await h.evaluate((i) => window.App.Studio.toggleMultiAnswer(i), i); await h.waitForTimeout(400); }
  console.log('2個開けた後:', await h.evaluate((room) => JSON.stringify(window.__fakeDb._get(`rooms/${room}/players/p0`)), room), 'nominated', await h.evaluate(() => window.App.Studio._nominatedId));
  await h.waitForTimeout(2200);
  console.log('時間後:', await h.evaluate((room) => [window.__fakeDb._get(`rooms/${room}/players/p0/lastResult`), window.__fakeDb._get(`rooms/${room}/status/currentAnswerer`)].join(','), room));
  await b.close();
})();
