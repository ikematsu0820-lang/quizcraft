// 確認用: 一斉解答で全員が答えたら、3秒後に自動で締め切る（D4）／1人でも答えていなければ締め切らない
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { ['A', 'B'].forEach(n => window.__fakeDb.ref(`rooms/${room}/players/${n}`).set({ name: n, isAlive: true, periodScore: 0 })); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const step = () => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/step`), room);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/A`).update({ lastAnswer: 0 }), room);
  await h.waitForTimeout(3500);
  console.log('one answered ->', await step());
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/B`).update({ lastAnswer: 1 }), room);
  await h.waitForTimeout(1000);
  console.log('all answered +1s ->', await step());
  await h.waitForTimeout(2800);
  console.log('all answered +3.8s ->', await step(), '| main:', await h.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim()));
  await b.close();
})();
