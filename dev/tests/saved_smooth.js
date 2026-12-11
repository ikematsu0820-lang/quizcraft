// 確認用: 保存したセットを開いた時にカクッとしない（空の画面で待たない・並びが後から入れ替わらない）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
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
    const now = Date.now();
    window.__fakeDb.ref('saved_sets/S').set({
      a: { title: '新しい', createdAt: now, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] },
      b: { title: '古い', createdAt: now - 1000, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] },
    });
    // 作った日が入っていない古い meta（動画で「お試し」が先頭に出てから下へ動いた形）
    window.__fakeDb.ref('saved_sets_meta/S').set({ a: { title: '新しい', qCount: 1, format: '一問一答' }, b: { title: '古い', qCount: 1, format: '一問一答' } });
    // 一覧が描き直されるたびに並びを記録する
    window.__orders = [];
    new MutationObserver(() => {
      const o = [...document.querySelectorAll('#dash-set-list .item-title')].map(e => e.textContent).join(',');
      if (window.__orders[window.__orders.length - 1] !== o) window.__orders.push(o);
    }).observe(document.getElementById('dash-set-list'), { childList: true });
  });
  const open = async () => { await p.evaluate(() => { window.__orders = []; window.App.Dashboard.openSavedItems(); window.__now = document.querySelectorAll('#dash-set-list .item-title').length; }); await p.waitForTimeout(1200); return p.evaluate(() => `すぐ${window.__now}件 並び[${window.__orders.join(' > ')}]`); };
  const first = await open();
  const meta = await p.evaluate(() => typeof (window.__fakeDb._get('saved_sets_meta/S/b') || {}).createdAt);
  await p.evaluate(() => window.App.Dashboard.enter()); await p.waitForTimeout(300);
  const second = await open();
  console.log(`なめらか: 1回目 ${first} | 日付を足す: ${meta} | 2回目 ${second}`);
  await b.close();
})();
