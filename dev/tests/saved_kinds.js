// 確認用: 保存したセットの一覧の札が、形式の名前（一問一答・選択式・ダウト…）になる。札の無い古い meta は中身から足す
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const now = Date.now();
    const C = (q) => ({ type: 'choice', q, c: ['a', 'b'], correct: [0] });
    const sets = {
      a: { title: '一問一答', createdAt: now, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] },
      b: { title: '選択式', createdAt: now - 1, questions: [C('Q')] },
      c: { title: 'ダウト', createdAt: now - 2, questions: [{ ...C('Q'), mode: 'dobon' }] },
      d: { title: 'パネル', createdAt: now - 3, questions: [{ type: 'free_oral', q: '', panelStyle: 'board', panels: [] }] },
      e: { title: '陣取り', createdAt: now - 4, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }], config: { gameType: 'territory' } },
      f: { title: '数字予想', createdAt: now - 5, questions: [{ type: 'numgame', q: 'Q' }] },
      g: { title: '並べ替え', createdAt: now - 6, questions: [{ type: 'sort', q: 'Q', c: ['1', '2'] }] },
      h: { title: '多答', createdAt: now - 7, questions: [{ type: 'multi_oral', q: 'Q', c: ['1'] }] },
      i: { title: '連想', createdAt: now - 8, questions: [{ type: 'assoc_oral', q: 'Q' }] },
    };
    window.__fakeDb.ref('saved_sets/S').set(sets);
    // 古い meta（format が無い）— 速い道は札なしで出し、中身が届いたら札を出して meta に足す
    const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = { title: s.title, qCount: 1, createdAt: s.createdAt, typeCat: 'unknown' }; });
    window.__fakeDb.ref('saved_sets_meta/S').set(meta);
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/saved-kinds.png` });
  const kinds = await p.evaluate(() => [...document.querySelectorAll('.dash-list-item.item-type-set .item-kind')].map(e => e.textContent).join(','));
  const meta = await p.evaluate(() => Object.values(window.__fakeDb._get('saved_sets_meta/S')).map(m => m.format).join(','));
  console.log('札:', kinds);
  console.log('meta:', meta);
  await b.close();
})();
