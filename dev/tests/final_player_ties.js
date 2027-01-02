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
  const cases = { ties: [{ a: 9, b: 4, c: 4 }, 2], zero: [{ a: 0, b: 0, c: 0 }, 4] };
  const out = [];
  for (const [k, [sc, from]] of Object.entries(cases)) {
    await p.evaluate((sc) => window.db.ref('rooms/RT/players').set(Object.fromEntries(Object.entries(sc).map(([id, s]) => [id, { name: id, periodScore: s }]))), sc);
    await p.evaluate((from) => showFinalResult('RT', 'a', { step: 'final_ranking', finalFrom: from }), from);
    await p.waitForTimeout(300);
    out.push(k + ' ' + await p.evaluate(() => [...document.querySelectorAll('#player-leaderboard .lb-rank')].map(x => x.textContent).join('・')));
  }
  // 「答える順番」の行は、この一覧と同じ色（2027-01-02 前はここだけ白と紫）
  out.push('答える順番 ' + await p.evaluate(() => {
    const box = document.createElement('div'); document.getElementById('player-game-view').appendChild(box);
    box.innerHTML = getTurnOrderHtml({ turnOrderNames: ['a', 'b', 'c'], turnIndex: 1 }, 'a');
    const c = (s) => { const x = getComputedStyle(document.querySelector(s)); return `${x.backgroundColor} ${x.color}`; };
    const gold = getComputedStyle(document.querySelector('.overlay-ranking .rank-title')).color;
    const pairs = [['自分', c('.turn-order-item.is-me'), c('.lb-row.me')], ['ほかの人', c('.turn-order-item:not(.is-me)'), c('.lb-row:not(.me)')], ['見出し', getComputedStyle(document.querySelector('.turn-order-title')).color, gold], ['今の番', getComputedStyle(document.querySelector('.is-active .turn-order-num')).backgroundColor, gold]];
    return pairs.filter(([, a, b]) => a !== b).map(x => `NG ${x.join(' ≠ ')}`).join('・') || '同じ色';
  }));
  console.log(out.join(' | '));
  await b.close();
})();
