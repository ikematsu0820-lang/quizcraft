// 確認用: 保存したセットの「…」の「フォルダを作る」（名前 → セットを選ぶ）と、未完成の問題があるセットの印
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const now = Date.now();
    window.__fakeDb.ref('saved_sets/S').set({
      k0: { title: 'なんとかクイズ', createdAt: now, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] },
      k1: { title: '作りかけ', createdAt: now - 1, questions: [{ type: 'free_oral', q: 'Q', correct: [] }, { type: 'free_oral', q: '', correct: [] }, { type: 'free_oral', q: 'Q', correct: ['A'] }] },
      k2: { title: '練習', createdAt: now - 2, questions: [{ type: 'sort', q: 'Q', c: ['a', 'b'], correct: '' }] },
    });
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/newfolder-top.png` });
  const bad = await p.evaluate(() => [...document.querySelectorAll('#dash-set-list .dash-list-item')].map(e => e.querySelector('.item-title').textContent + ':' + (e.querySelector('.item-bad')?.textContent || '-')).join(','));
  const tap = async (label) => { await p.evaluate((l) => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim() === l).pop(); b && b.click(); }, label); await p.waitForTimeout(400); };
  await p.evaluate(() => document.querySelector('#sv-bar .sv-more').click()); await p.waitForTimeout(400); await tap('フォルダを作る');
  await p.evaluate(() => { const i = [...document.querySelectorAll('input')].filter(x => x.offsetParent).pop(); i.value = '年末'; }); await tap('決定');
  await p.evaluate(() => { document.querySelectorAll('.dp-row input')[1].click(); document.querySelectorAll('.dp-row input')[2].click(); }); await p.waitForTimeout(200);
  await p.screenshot({ path: `${OUT}/newfolder-pick.png` });
  await tap('2セットを入れる'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/newfolder-done.png` });
  const top = await p.evaluate(() => [...document.querySelectorAll('#dash-set-list > :not(.dash-gap)')].map(e => e.classList.contains('dash-folder') ? '[' + e.querySelector('.df-name').textContent + ' ' + (e.querySelector('.item-bad') ? '未完成あり ' : '') + e.querySelector('small').textContent + ']' : e.classList.contains('dash-sec') ? '/' : e.querySelector('.item-title')?.textContent).join(' '));
  const meta = await p.evaluate(() => { const m = window.__fakeDb._get('saved_sets_meta/S') || {}; return ['k0', 'k1', 'k2'].map(k => (m[k] || {}).bad).join(','); });
  console.log('新しいフォルダ:', bad, '|', top, '| meta:', meta);
  await b.close();
})();
