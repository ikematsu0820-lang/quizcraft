// 確認用: 保存したセット・出題するセットの一覧は、セットの中身（問題・画像）を全部は読まない（2026-12-24 持ち主: 598KB のセットがある）
//   押したセットの分だけ読む。メニューの問題数・出題・テストは今まで通り
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const out = [];
  // 前からのセット（一覧用の情報なし）は、この端末で1回だけ全部を読んで一覧用の情報を作る
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const now = Date.now(); const big = 'x'.repeat(5000);
    const sets = {
      k0: { title: '画像あり', createdAt: now - 2, questions: [{ type: 'choice', q: 'Q1', c: ['a', 'b'], correct: [0], img: big }, { type: 'choice', q: 'Q2', c: ['a', 'b'], correct: [1] }] },
      k1: { title: '前のセット', createdAt: now - 1, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] },
    };
    window.__fakeDb.ref('saved_sets/S').set(sets);
    window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(sets.k0));
    window.__reads = [];
    const orig = window.db.ref.bind(window.db);
    window.db.ref = (pth) => { const r = orig(pth); const o = r.once.bind(r); r.once = (...a) => { window.__reads.push(pth); return o(...a); }; return r; };
  });
  const names = () => p.evaluate(() => [...document.querySelectorAll('#dash-set-list .item-title')].map(e => e.textContent).join(','));
  const full = () => p.evaluate(() => window.__reads.filter(x => /^saved_sets\//.test(x)).join(','));
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1500);
  out.push('1回目: ' + await names() + ' / ' + await full());
  // 2回目からは一覧用の情報だけ
  await p.evaluate(() => { window.__reads = []; window.App.Dashboard.enter(); }); await p.waitForTimeout(300);
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  out.push('2回目: ' + await names() + ' / ' + (await full() || '中身なし'));
  // 押したセットだけ読む・メニューに問題数
  await p.evaluate(() => { window.__reads = []; [...document.querySelectorAll('#dash-set-list .item-title')].find(e => e.textContent === '画像あり').closest('.dash-list-item').click(); });
  await p.waitForTimeout(800);
  out.push('押す: ' + await full() + ' / ' + await p.evaluate(() => { const m = document.getElementById('item-menu-modal'); return m ? (m.innerText.match(/\d+問/) || ['?'])[0] : 'メニューなし'; }));
  await p.evaluate(() => document.getElementById('item-menu-modal')?.remove());
  // 出題するセット: 一覧は中身を読まず、選んだセットだけ
  await p.evaluate(() => { window.__reads = []; window.App.Studio.loadProgramList(); }); await p.waitForTimeout(1200);
  out.push('出題: ' + await p.evaluate(() => [...document.querySelectorAll('#studio-program-select option')].filter(o => o.value).map(o => o.textContent).join(',')) + ' / ' + await full());
  await b.close();
  console.log(out.join(' | '));
})();
