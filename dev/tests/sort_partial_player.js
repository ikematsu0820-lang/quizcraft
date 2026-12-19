// 確認用: 並べ替え・順位予想の部分点の結果（回答者の画面）— 「不正解」と出さず、合った物は取り消し線にしない（2026-12-19 持ち主の通し試し）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const show = (q, pl) => p.evaluate(([q, pl]) => {
    App.Ui.showView(document.getElementById('player-game-view').closest('.view') || document.getElementById('player-game-view'));
    currentQuestion = q; roomConfig = { mode: 'normal' };
    renderResultScreen(pl);
    const box = document.querySelector('.result-wrap');
    const judge = box.querySelector('.result-judge').innerText.replace(/\s+/g, ' ').trim();
    const items = [...box.querySelectorAll('.result-answers .sort-res-item')].slice(-String(pl.lastAnswer).length).map(e => e.querySelector('b').textContent + (e.classList.contains('is-hit') ? '〇' : e.classList.contains('is-miss') ? '✕' : ''));
    const struck = [...box.querySelectorAll('.result-answers [style*="line-through"]')].length;
    return `${judge} ${items.join('')} 全体の線${struck}`;
  }, [q, pl]);
  const sort = { type: 'sort', q: '古い順', c: ['平安時代', '縄文時代', '江戸時代', '鎌倉時代'], correct: [1, 0, 3, 2] }; // BADC
  const a = await show(sort, { lastResult: 'lose', lastAnswer: 'BACD', partialHits: 2, lastGain: 2 });
  await p.screenshot({ path: `${OUT}/sort-partial-player.png` });
  const z = await show(sort, { lastResult: 'lose', lastAnswer: 'ABCD', partialHits: null, lastGain: 0 });
  const set = await show({ type: 'sort', rp: 'set', q: '上位3つ', c: ['北岳', '富士山', '奥穂高岳', '間ノ岳'], correct: [1, 0, 2] }, { lastResult: 'lose', lastAnswer: 'BAD', partialHits: 2, lastGain: 2 });
  console.log(`並べ替え: ${a} | 0個: ${z} | 顔ぶれ: ${set}`);
  await b.close();
})();
