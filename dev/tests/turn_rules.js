// 確認用: 回し方（2026-12-14）— 指名する人「前の正解者」・最初の人「点の低い人」
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (conf, players) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate((conf) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: conf, questions: [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }] }); }, conf);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate(([room, players]) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); Object.entries(players).forEach(([k, v]) => r.child(k).set(Object.assign({ isAlive: true }, v))); }, [room, players]);
    await h.waitForTimeout(400);
    return { h, room };
  };
  const toStep2 = async (h) => { for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); } };
  const st = (h, room, k) => h.evaluate(([room, k]) => window.__fakeDb._get(`rooms/${room}/status/${k}`), [room, k]);

  // 指名する人: 前の正解者 — 1問目は司会者、たろうが正解したら2問目はたろうが指名
  {
    const { h, room } = await open({ mode: 'nominate', nominateBy: 'winner' }, { p0: { name: 'たろう', periodScore: 0 }, p1: { name: 'はなこ', periodScore: 0 } });
    await toStep2(h);
    const q1 = (await st(h, room, 'nominatorName')) || '司会者';
    await h.evaluate(() => window.App.Studio.nominatePlayer('p0')); await h.waitForTimeout(300);
    await h.evaluate(() => window.App.Studio.updatePlayerScore('p0', true)); await h.waitForTimeout(800);
    await h.evaluate(() => window.App.Studio.goNext()); await h.waitForTimeout(600);
    await toStep2(h);
    const q2 = (await st(h, room, 'nominatorName')) || '司会者';
    const words = await h.evaluate(() => { myPlayerId = 'p0'; const a = nominateWait({ nominator: 'p0', nominatorName: 'たろう' }); return [a, nominateWait({ nominator: 'p9', nominatorName: 'じろう' }), nominateWait({})].join('/'); });
    console.log(`指名する人: 1問目 ${q1} | 2問目 ${q2} | 解答者 ${words}`);
    await h.context().close();
  }
  // 最初の人: 点の低い人 — 席順は 赤井(5)・青木(1)・黄田(3) → 青木から
  {
    const { h, room } = await open({ mode: 'turn', turnFirst: 'low' }, { p0: { name: '赤井', periodScore: 5 }, p1: { name: '青木', periodScore: 1 }, p2: { name: '黄田', periodScore: 3 } });
    await h.waitForTimeout(600);
    await h.evaluate(() => { const b = [...document.querySelectorAll('#turn-order-setup button')].find(x => x.textContent.includes('順番を確定')); if (b) b.click(); });
    await h.waitForTimeout(400);
    await toStep2(h);
    const first = (await st(h, room, 'currentAnswererName')) + '（順番 ' + (await h.evaluate(() => window.App.Studio.turnOrder.map(id => window.App.Data.players[id].name).join('・'))) + '）';
    console.log(`最初の人: ${first}`);
    await h.context().close();
  }
  await b.close();
})();
