// 確認用: 陣取りパネルの解答者の盤面 — 縦の短いスマホでも押し面・文字に重ならないか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const vp of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
    for (const phase of ['open', 'pick']) {
      const ctx = await b.newContext({ viewport: vp, isMobile: true, hasTouch: true });
      await ctx.addInitScript({ path: FAKEFB });
      const m = await ctx.newPage();
      m.on('pageerror', e => console.log('ERR', e.message));
      await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
      await m.goto(APP); await m.waitForTimeout(800);
      await m.evaluate((phase) => {
        window.App.Ui.showView(document.getElementById('player-game-view').closest('.view') || document.getElementById('player-game-view'));
        document.getElementById('player-game-view').classList.remove('hidden');
        const T = window.App.Territory; T._role = 'player';
        const cells = Array(25).fill(''); cells[0] = 'a'; cells[6] = 'b';
        T._remote = { tp: { show: true, rows: 5, cols: 5, cells, colors: { a: 0, b: 1 }, labels: Array(25).fill('鮪'), phase, mode: 'buzz', picking: phase === 'pick' ? 'zz' : null, prompt: '魚へんの漢字の読み' }, players: { a: { name: 'たろう' }, b: { name: 'はなこ' } } };
        T.renderRemote();
      }, phase);
      await m.waitForTimeout(400);
      const tag = `${vp.width}x${vp.height}-${phase}`;
      await m.screenshot({ path: `${OUT}/tp-player-${tag}.png` });
      console.log(tag, await m.evaluate(() => { const g = document.querySelector('#tp-remote .tp-grid').getBoundingClientRect(); const o = document.getElementById('tp-remote').getBoundingClientRect(); return `grid ${Math.round(g.width)}x${Math.round(g.height)} bottom=${Math.round(g.bottom)} | overlay bottom=${Math.round(o.bottom)} | fits=${g.bottom <= o.bottom + 1}`; }));
      await ctx.close();
    }
  }
  await b.close();
})();
