// リハーサルの解答者（autoName）が入り直しても、同じ名前の人が増えない（2026-12-28 持ち主: 2人なのにモニターの解答の枠が4つ、テスト1・テスト2が2回ずつ）
//   原因: 司会者の画面を開き直すと同じ部屋のまま入り直し、解答者は毎回新しい人として加わっていた
//   お試しで解答者の画面を2回読み込み直し、部屋の「あなた」が1人のままかを見る
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Trial.bots = false; window.App.Trial.begin({ mode: 'normal' }, [{ type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川'], correct: [0], correctIndex: 0, shuffle: false }]); });
  await p.waitForTimeout(4000);
  const count = () => p.evaluate(() => { const r = (window.App.Trial.store.root.rooms || {})[window.App.Trial.id] || {}; return Object.values(r.players || {}).filter(x => x && x.name === 'あなた').length; });
  const first = await count();
  for (let i = 0; i < 2; i++) {
    await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-pl'); f.src = f.src; });
    await p.waitForTimeout(3500);
  }
  console.log(`rejoin players ${first} -> ${await count()}`);
  await b.close();
})();
