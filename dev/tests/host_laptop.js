// 確認用: ノートPCの高さ（1366×768）で、司会者の「第1問 開始」がスクロールせずに見えるか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const mode of ['normal', 'turn']) {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 768 } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate((mode) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '長いセット名のクイズ大会', config: { mode }, questions: [{ type: 'free_oral', q: 'Q', correct: 'A' }] }); }, mode);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => { ['たろう', 'はなこ', 'けんじ', 'さくら'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true, joinedAt: i })); }, room);
    await h.waitForTimeout(1000);
    await h.screenshot({ path: `${OUT}/host-laptop-${mode}.png` });
    console.log(mode, await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); const r = m.getBoundingClientRect(); return `main top=${Math.round(r.top)} bottom=${Math.round(r.bottom)} visible=${r.bottom <= innerHeight && r.top >= 0} scrollH=${document.scrollingElement.scrollHeight}`; }));
    await ctx.close();
  }
  await b.close();
})();
