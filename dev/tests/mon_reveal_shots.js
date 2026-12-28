// 作業用（dev・main には入れない）: モニターの択一画面の直し（2026-12-28 持ち主「時間切れの赤い帯をやめる・締切と人数は上に出さない・終わりの言葉」）
//   お試しで2択を進め、モニター（1280×800・1920×1080）と司会者（1280×800）を撮る。最後に部屋を閉じて終わりの画面も撮る。
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'audit'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const TAG = process.env.TAG || '';
const CONF = { mode: 'normal' };
const svg = (bg, fg, t) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="${bg}"/><text x="160" y="130" font-size="90" text-anchor="middle" fill="${fg}">${t}</text></svg>`);
const CASES = {
  two: [{ type: 'choice', q: '先に起こったのは？', c: ['変電所トラブルによる山手線・京浜東北線の大規模運転見合わせ', '東京スカイツリーの展望台エレベーター閉じ込め事故'], correct: [0], correctIndex: 0, shuffle: false }],
  img: [{ type: 'choice', q: 'ちいかわコラボは？', c: ['', ''], cImg: [svg('#1d3b6b', '#fff', 'は'), svg('#fff', '#000', 'くら')], correct: [1], correctIndex: 1, shuffle: false }],
  four: [{ type: 'choice', q: '日本でいちばん長い川は？', c: ['信濃川', '利根川', '石狩川', '北上川'], correct: [0], correctIndex: 0, shuffle: false }],
};
const SHOTS = [['mon', 1280, 800], ['mon', 1920, 1080]];
const SEL = { host: '.tr-f-host', mon: '.tr-f-mon', pl: '.tr-f-pl' };
(async () => {
  const b = await chromium.launch();
  for (const CASE of Object.keys(CASES)) { const QS = CASES[CASE];
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(([c, q]) => { window.App.State.currentShowId = 'S'; window.App.Trial.begin(c, q); }, [CONF, QS]);
  await p.waitForTimeout(3500);
  await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important}' });
  const shoot = async (id, only) => {
    for (const [who, w, h] of SHOTS) {
      if (only && who !== only) continue;
      await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
      await p.waitForTimeout(500);
      await p.screenshot({ path: `${OUT}/${TAG}${id}-${who}-${w}x${h}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
      await p.evaluate((sel) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); }, SEL[who]);
    }
  };
  const bar = () => p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / '));
  const mon = () => p.frames().find(f => /vcode=/.test(f.url()));
  let last = '', scene = 0;
  for (let i = 0; i < 60 && scene < 5; i++) {
    const s = await bar();
    if (s !== last) { last = s; console.log('scene', scene, s); await shoot(CASE + '-' + String(scene).padStart(2, '0')); scene++; }
    if (/もう一度/.test(s)) break;
    await p.waitForTimeout(1000);
    if (i % 5 === 4) await p.evaluate(() => { const bs = [...document.querySelectorAll('#trial-ov .tr-b')]; (bs.find(x => /〇/.test(x.textContent)) || bs[0])?.click(); });
  }
  await ctx.close(); }
  await b.close();
})();
