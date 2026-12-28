// 作業用: 「別のセットへ持っていく」の案のために、今の画面（他セットから追加）を撮る
//   APP_URL で撮る版を変えられる（既定は手元の index.html）。TAG は写真の名前の頭
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ('file://' + path.resolve(__dirname, '../../index.html'));
const TAG = process.env.TAG || 'now';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  window.App.State.currentShowId = 'S';
  try { sessionStorage.setItem('qs_show_id', 'S'); } catch (e) { }
  const now = Date.now();
  const F = (q, a, extra) => Object.assign({ type: 'free_oral', q, correct: [a] }, extra || {});
  const sets = {
    k1: { title: '早押し 芸能', createdAt: now - 1, config: { mode: 'buzz' }, questions: [F('今年の紅白で大トリを務めたのは？', 'Mrs. GREEN APPLE'), F('朝ドラ「あんぱん」の主人公のモデルは？', 'やなせたかし'), F('今年の流行語大賞は？', '働いて働いて…'), F('大阪・関西万博の公式キャラクターは？', 'ミャクミャク')] },
    k2: { title: 'ロゴの当てっこ', createdAt: now - 2, config: { mode: 'normal', slideshow: true }, questions: [F('', 'スターバックス', { type: 'free_written' }), F('', 'ユニクロ', { type: 'free_written' })] },
    k3: { title: '問題発言クイズ', createdAt: now - 3, config: { mode: 'nominate' }, questions: [{ type: 'free_oral', q: '', panelStyle: 'board', panels: [{ label: '謝罪', pts: 10, pq: 'この会見で頭を下げた社長は？', answer: '○○' }, { label: '謝罪', pts: 20, pq: '炎上して撤回したCMは？', answer: '△△' }, { label: '暴露', pts: 10, pq: '番組で暴露された共演者は？', answer: '□□' }] }] },
    k4: { title: '2択ビーチフラッグ', createdAt: now - 4, config: { mode: 'normal' }, questions: [{ type: 'choice', q: '年上なのは？', c: ['A', 'B'], correct: [0] }] },
    k5: { title: '漢字連想', createdAt: now - 5, config: { mode: 'buzz' }, questions: [{ type: 'assoc_oral', q: '', c: ['熱', '夏', '暑'], correct: ['猛暑'] }] },
    k6: { title: '数字で振り返る2026', createdAt: now - 6, config: { mode: 'normal', nearPin: true }, questions: [F('今年の消費税の税率は？', '10')] },
  };
  window.__fakeDb.ref('saved_sets/S').set(sets);
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = window.App.Dashboard.buildSetMeta(s); });
  window.__fakeDb.ref('saved_sets_meta/S').set(meta);
};
const cur = { title: '早押し スポーツ', config: { mode: 'buzz' }, questions: [
  { type: 'free_oral', q: 'ドジャースでワールドシリーズ連覇の胴上げ投手は？', correct: ['山本由伸'] },
  { type: 'free_oral', q: '世界陸上 東京大会が開かれた国立競技場の愛称は？', correct: ['国立'] },
  { type: 'free_oral', q: '大相撲で横綱に昇進したのは？', correct: ['大の里'] },
] };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const shot = async (p, name) => { await p.screenshot({ path: `${OUT}/sc-${TAG}-${name}.png` }); console.log('shot', name); };
  // スマホ
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(seed);
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
    await shot(p, 'm0-saved');
    await p.evaluate(() => window.App.Dashboard.openItemMenu('k1', 'set')); await p.waitForTimeout(1200);
    await shot(p, 'm0-itemmenu');
    await p.evaluate(() => document.getElementById('item-menu-modal')?.remove());
    await p.evaluate((c) => window.App.Creator.loadSet('kc', JSON.parse(JSON.stringify(c))), cur); await p.waitForTimeout(900);
    await p.evaluate(() => { window.App.CreatorMobile.showList && window.App.CreatorMobile.showList(); }); await p.waitForTimeout(700);
    await shot(p, 'm1-list');
    await p.evaluate(() => window.App.CreatorScript.startEdit(1)); await p.waitForTimeout(700);
    await shot(p, 'm5-editpage');
    await p.evaluate(() => window.App.CreatorScript.stopEdit()); await p.waitForTimeout(500);
    await p.evaluate(() => window.App.CreatorScript.openNew()); await p.waitForTimeout(700);
    await shot(p, 'm6-newpage');
    await p.evaluate(() => window.App.CreatorScript.closePage()); await p.waitForTimeout(600);
    await p.evaluate(() => window.App.CreatorMobile.openSheet('menu')); await p.waitForTimeout(600);
    await shot(p, 'm2-settings');
    await p.evaluate(() => { const s = document.querySelector('#cm-sheet-body'); if (s) s.scrollTop = 9999; }); await p.waitForTimeout(300);
    await shot(p, 'm2b-settings-bottom');
    await p.evaluate(() => { window.App.CreatorMobile.closeSheet(); window.App.SetMerge.open(); }); await p.waitForTimeout(900);
    await shot(p, 'm3-merge-sets');
    await p.evaluate(() => window.App.SetMerge.pickSet('k1', 'free')); await p.waitForTimeout(900);
    await shot(p, 'm4-merge-qs');
    await p.evaluate(() => window.App.SetMerge.close());
    await ctx.close();
  }
  // PC
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(seed);
    await p.evaluate((c) => window.App.Creator.loadSet('kc', JSON.parse(JSON.stringify(c))), cur); await p.waitForTimeout(1200);
    await shot(p, 'p1-creator');
    await p.evaluate(() => window.App.SetMerge.open()); await p.waitForTimeout(900);
    await shot(p, 'p2-merge-sets');
    await p.evaluate(() => window.App.SetMerge.pickSet('k1', 'free')); await p.waitForTimeout(900);
    await shot(p, 'p3-merge-qs');
    await ctx.close();
  }
  await b.close();
})();
