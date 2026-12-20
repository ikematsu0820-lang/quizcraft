// 確認用: 最終結果の解答者の画面の順位（同点は同じ順位。まだ発表していない人も、モニターと同じ番号）
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const cases = { ties: [{ a: 9, b: 4, c: 4 }, 3, 1], zero: [{ a: 0, b: 0, c: 0 }, 3, 0] };
  const out = [];
  for (const [k, [sc, top, rev]] of Object.entries(cases)) {
    await p.evaluate((sc) => window.db.ref('rooms/RT/players').set(Object.fromEntries(Object.entries(sc).map(([id, s]) => [id, { name: id, periodScore: s }]))), sc);
    await p.evaluate(([top, rev]) => showFinalResult('RT', 'a', { step: 'final_ranking', finalTop: top, finalReveal: rev }), [top, rev]);
    await p.waitForTimeout(300);
    out.push(k + ' ' + await p.evaluate(() => [...document.querySelectorAll('#player-leaderboard .lb-rank')].map(x => x.textContent).join('・')));
  }
  console.log(out.join(' | '));
  await b.close();
})();
