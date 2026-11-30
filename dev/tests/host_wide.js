// 確認用: 横幅の広い画面の司会者（部屋コード・ランダムのボタン・長いセット名）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const w of [1920, 1280]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 1000 } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '世界の首都と国旗をめぐる超ロングタイトルのクイズ大会セット', config: { mode: 'turn' }, questions: [{ type: 'free_oral', q: 'Q', correct: 'A' }] }); });
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => { ['テストプレイヤー長い名前', 'はなこ', 'たろう'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true, joinedAt: i })); }, room);
    await h.waitForTimeout(1200);
    await h.screenshot({ path: `${OUT}/host-wide-${w}.png` });
    await h.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && /順番を確定/.test(x.textContent))?.click()); await h.waitForTimeout(400);
    for (let i = 0; i < 2; i++) { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(600); }
    await h.screenshot({ path: `${OUT}/host-wide-${w}-play.png` });
    await ctx.close();
  }
  await b.close();
})();
