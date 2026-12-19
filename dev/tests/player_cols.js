// 確認用: 解答者の画面の選択肢を、モニターと同じ列×行で並べる（2026-12-19 持ち主 — 前はスマホだけ縦1列）
//   お試しで、モニターと解答者の画面の 列×行 を比べる。http で開く（python3 -m http.server 8765）。写真は dev/tests/out/player-cols-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const img = (t) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#1d3b6b"/><text x="100" y="130" font-size="90" text-anchor="middle" fill="#fff">${t}</text></svg>`);
const CASES = {
  img2: { type: 'choice', q: '画像2つ', c: ['', ''], cImg: [img('は'), img('く')], correct: [0], shuffle: false },
  img4: { type: 'choice', q: '画像と文字', c: ['', '', 'スシロー', 'かっぱ寿司'], cImg: [img('は'), img('く'), null, null], correct: [0], shuffle: false },
  txt6: { type: 'choice', q: '文字6つ', c: ['一', '二', '三', '四', '五', '六'], correct: [0], shuffle: false },
  txt4: { type: 'choice', q: '文字4つ', c: ['一', '二', '三', '四'], correct: [0], shuffle: false },
  grid22: { type: 'choice', q: '配置2×2', c: ['一', '二', '三', '四'], correct: [0], shuffle: false, design: { gridRows: 2, gridCols: 2 } },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [name, q] of Object.entries(CASES)) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((q) => { window.App.State.currentShowId = 'S'; window.App.Trial.begin({ mode: 'normal' }, [q]); }, q);
    await p.waitForTimeout(2500);
    for (let i = 0; i < 2; i++) { await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')][0]?.click()); await p.waitForTimeout(1500); }
    // 並びの形: 要素の位置から 列×行 を数える
    const shape = (els) => { const xs = new Set(), ys = new Set(); els.forEach(r => { xs.add(Math.round(r.x / 4)); ys.add(Math.round(r.y / 4)); }); return `${xs.size}×${ys.size}`; };
    const rects = async (frameRe, sel) => { const f = p.frames().find(f => frameRe.test(f.url())); return f ? f.evaluate((sel) => [...document.querySelectorAll(sel)].filter(x => x.offsetParent).map(x => { const r = x.getBoundingClientRect(); return { x: r.x, y: r.y }; }), sel).catch(() => []) : []; };
    const mon = await rects(/vcode=/, '.c-area > .choice-item');
    const pl = await rects(/autoName/, '#player-game-view .player-choice-list .answer-btn');
    out.push(`${name}: モニター${mon.length ? shape(mon) : '?'} 解答者${pl.length ? shape(pl) : '?'}`);
    await p.screenshot({ path: path.join(OUT, `player-cols-${name}.png`) });
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
