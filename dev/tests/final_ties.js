// 確認用: 同点の時の最終結果の発表（同じ順位はまとめて。全員0点なら「1位を発表」1回で全員）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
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
  const cases = {
    two_first: { a: 5, b: 5, c: 3, d: 1 },
    all_zero: { a: 0, b: 0, c: 0 },
    third_tie: { a: 9, b: 7, c: 4, d: 4 },
  };
  for (const [k, sc] of Object.entries(cases)) {
    const labels = await h.evaluate((sc) => {
      window.App.Data.currentConfig = { mode: 'normal' };
      window.App.Data.players = Object.fromEntries(Object.entries(sc).map(([id, s]) => [id, { name: id, periodScore: s }]));
      const S = window.App.Studio;
      S._updateFinalButton = S._updateFinalButton.bind(S);
      S._revealFinalRanking();
      const btn = document.getElementById('btn-phase-main');
      const out = [];
      for (let i = 0; i < 6; i++) { out.push(btn.textContent); if (btn.textContent === '終える') break; S._finalReveal = Math.min(S._finalTop, S._finalReveal + S._finalNextGroup().n); S._updateFinalButton(); }
      return out.join(' > ') + ' | top=' + S._finalTop;
    }, sc);
    console.log(k, labels);
  }
  await b.close();
})();
