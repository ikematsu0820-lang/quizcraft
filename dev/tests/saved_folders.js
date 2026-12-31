// 確認用: 保存したセットのフォルダ — 入れる・フォルダの行・中に入る・名前を変える・なくす。保存し直してもフォルダが残る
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
    const sets = {};
    ['なんとかクイズ', '年末 前半', '年末 後半', '練習1'].forEach((t, i) => { sets['k' + i] = { title: t, createdAt: now - i, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }; });
    window.__fakeDb.ref('saved_sets/S').set(sets);
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  const tap = async (label) => { await p.evaluate((l) => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && (x.textContent.trim() === l || x.querySelector('.qd-lb')?.textContent.trim() === l)).pop(); b && b.click(); }, label); await p.waitForTimeout(400); };
  const typeIn = async (v) => { await p.evaluate((v) => { const i = [...document.querySelectorAll('input')].filter(x => x.offsetParent).pop(); i.value = v; }, v); await tap('決定'); };
  // 1つ目: 新しいフォルダ「本番用」
  p.evaluate(() => window.App.Dashboard.pickFolder('k1')); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/folders-pick.png` });
  await tap('新しいフォルダ'); await typeIn('本番用'); await p.waitForTimeout(500);
  // 2つ目: 今ある「本番用」へ
  p.evaluate(() => window.App.Dashboard.pickFolder('k2')); await p.waitForTimeout(400);
  await tap('本番用'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/folders-top.png` });
  const top = await p.evaluate(() => [...document.querySelectorAll('#dash-set-list > *')].map(e => e.classList.contains('dash-folder') ? '[' + e.querySelector('.df-name').textContent + ' ' + e.querySelector('small').textContent + ']' : e.classList.contains('dash-sec') ? '/' : e.querySelector('.item-title')?.textContent).join(' '));
  console.log('上:', top);
  await p.evaluate(() => document.querySelector('.dash-folder').click()); await p.waitForTimeout(400);
  await p.screenshot({ path: `${OUT}/folders-in.png` });
  const inside = await p.evaluate(() => document.querySelector('#saved-items-view .view-header h3').textContent + ': ' + [...document.querySelectorAll('#dash-set-list .item-title')].map(e => e.textContent).join(','));
  console.log('中:', inside);
  // 名前を変える
  await p.evaluate(() => document.querySelector('#sv-bar .sv-more').click()); await p.waitForTimeout(400); await tap('名前を変える'); await typeIn('本番'); await p.waitForTimeout(500);
  const renamed = await p.evaluate(() => document.querySelector('#saved-items-view .view-header h3').textContent + ' ' + Object.values(window.__fakeDb._get('saved_sets/S')).map(s => s.folder || '-').join(','));
  // 保存し直しても meta にフォルダが残る（作る画面の保存と同じく update）
  const kept = await p.evaluate(() => { const D = window.App.Dashboard; const m = D.buildSetMeta(window.__fakeDb._get('saved_sets/S/k1')); return m.folder; });
  // 戻るで一番上へ
  await p.evaluate(() => document.querySelector('#saved-items-view .header-back-btn').click()); await p.waitForTimeout(300);
  const back = await p.evaluate(() => document.querySelector('#saved-items-view .view-header h3').textContent);
  // なくす
  await p.evaluate(() => document.querySelector('.dash-folder').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#sv-bar .sv-more').click()); await p.waitForTimeout(400); await tap('フォルダを削除'); await tap('フォルダだけ削除（セットは残す）'); await p.waitForTimeout(500);
  await p.screenshot({ path: `${OUT}/folders-gone.png` });
  const gone = await p.evaluate(() => document.querySelectorAll('.dash-folder').length + ' ' + Object.values(window.__fakeDb._get('saved_sets_meta/S')).map(s => s.folder || '-').join(',') + ' / ' + Object.values(window.__fakeDb._get('saved_sets/S')).map(s => s.folder || '-').join(',') + ' / ' + document.querySelector('#saved-items-view .view-header h3').textContent);
  console.log('結果:', renamed, '| meta:', kept, '| 戻る:', back, '| なくす:', gone);
  await b.close();
})();
