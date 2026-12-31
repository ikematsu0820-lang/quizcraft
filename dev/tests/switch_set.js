// 確認用: 出題の途中で「セットを切り替え」— 部屋と解答者を残したまま、別のセットを読み込めるか（F7）
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.open = () => null;
    window.App.State.currentShowId = 'S';
    window.__fakeDb.ref('saved_sets/S').set({
      a: { title: 'セットA', createdAt: 1, config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'A1', c: ['x', 'y'], correct: [0] }, { type: 'choice', q: 'A2', c: ['x', 'y'], correct: [0] }] },
      b: { title: 'セットB', createdAt: 2, config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: 'B1', correct: ['b'] }] },
    });
  });
  await p.evaluate(() => window.App.Dashboard.quick('a')); await p.waitForTimeout(1500);
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p1`).set({ name: 'たろう', periodScore: 3, isAlive: true }), room);
  for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
  await p.screenshot({ path: path.join(__dirname, 'out', 'switch-set.png') }); console.log('switch button visible:', await p.evaluate(() => { const b = document.getElementById('hc-switch'); return !!b && !b.classList.contains('hidden'); }));
  const carry = () => p.evaluate(() => [...document.querySelectorAll('.qd-btn')].find(b => b.textContent.includes('点数を引き継ぐ')).click());
  p.evaluate(() => window.App.Studio.switchSetMidShow());
  await p.waitForTimeout(400); await carry(); await p.waitForTimeout(800);
  console.log('status:', await p.evaluate((room) => JSON.stringify((({ step, programTitle }) => ({ step, programTitle }))(window.__fakeDb._get(`rooms/${room}/status`))), room), '| view saved:', await p.evaluate(() => !document.getElementById('saved-items-view').classList.contains('hidden')));
  await p.evaluate(() => window.App.Dashboard.quick('b')); await p.waitForTimeout(1500);
  console.log('after switch:', await p.evaluate(() => `${window.App.State.currentRoomId} ${(window.App.Data.periodPlaylist[0] || {}).title}`), '| same room:', await p.evaluate((room) => window.App.State.currentRoomId === room, room), '| player kept:', await p.evaluate((room) => JSON.stringify(window.__fakeDb._get(`rooms/${room}/players/p1`)), room));
  await b.close();
})();
