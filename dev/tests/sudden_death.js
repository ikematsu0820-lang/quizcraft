// 確認用: サドンデス（G13）— 最後の1問は取っておき、1位が同点なら同点の人だけに出す。同点でなければ出さずに終える
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const tie of [true, false]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', gameType: 'score', tieBreak: 'sudden', suddenCount: 1 }, questions: [1, 2, 3].map(n => ({ type: 'free_oral', q: 'Q' + n, correct: ['A'] })) }); });
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate(([room, tie]) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 3, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: tie ? 3 : 2, isAlive: true }); r.child('p2').set({ name: 'じろう', periodScore: 1, isAlive: true }); }, [room, tie]);
    await h.waitForTimeout(400);
    await h.evaluate(() => { window.App.State.currentQIndex = 1; window.App.Studio.goNext(); });
    await h.waitForTimeout(800);
    const only = await h.evaluate((room) => JSON.stringify(window.__fakeDb._get(`rooms/${room}/status/onlyPlayers`) || null), room);
    console.log(`${tie ? '同点' : '同点なし'}: q=${await h.evaluate(() => window.App.State.currentQIndex)} only=${only}`);
    await ctx.close();
  }
  await b.close();
})();
