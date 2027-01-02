// 確認用: スマホの作る画面で、一覧のカードを続けて2回押しても（入っていく途中にもう一度）、一覧の写しが入力画面の上に残らない
//   （2026-12-25 持ち主: 画像の多いセットで、押しても入れない・「…」が2つ。写しが消えずに入力画面を隠していた）
//   戻ってすぐ別のカードを押した時も同じ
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
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const qs = []; for (let i = 0; i < 6; i++) qs.push({ type: 'choice', q: 'Q' + i, c: ['出前', 'コンビニ'], correct: [1] });
    const set = { title: '2択', createdAt: Date.now(), config: { mode: 'normal' }, questions: qs };
    window.__fakeDb.ref('saved_sets/S/k0').set(set);
    window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
    localStorage.setItem('qc_meta_bf1_S', '1');
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
  await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click());
  await p.waitForSelector('#cs-screen .cs-card .cs-card-in', { state: 'visible' }); await p.waitForTimeout(600);
  const state = () => p.evaluate(() => `写し${document.querySelectorAll('.cs-ghost-list').length}・${document.querySelector('#creator-view').classList.contains('cm-edit') ? '入力' : '一覧'}・…${[...document.querySelectorAll('.cs-dialbtn, .ed-dialbtn')].filter(x => x.getClientRects().length && x.getBoundingClientRect().left < innerWidth && getComputedStyle(x).visibility !== 'hidden').length}`);
  const tap = (i, later) => p.evaluate(([i, later]) => { const c = () => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[i]; c().click(); if (later) setTimeout(() => c() && c().click(), later); }, [i, later]);
  const out = [];
  await tap(2, 120); await p.waitForTimeout(1200); out.push('2回: ' + await state());
  // 戻ってすぐ別のカード
  await p.evaluate(() => window.App.CreatorMobile.slideBack()); await p.waitForTimeout(100);
  await tap(4, 0); await p.waitForTimeout(1200); out.push('戻ってすぐ: ' + await state());
  await p.evaluate(() => window.App.CreatorMobile.slideBack()); await p.waitForTimeout(1200); out.push('戻る: ' + await state());
  await b.close();
  console.log(out.join(' | '));
})();
