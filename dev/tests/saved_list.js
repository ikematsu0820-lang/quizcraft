// 確認用: 保存したセットの一覧（スマホ・PC）— セット名と「◯問・◯KB・日付」の行が重ならないか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [tag, vp, m] of [['sp', { width: 390, height: 844 }, true], ['pc', { width: 1280, height: 800 }, false]]) {
    const ctx = await b.newContext({ viewport: vp, isMobile: m, hasTouch: m });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => {
      window.App.State.currentShowId = 'S';
      const now = Date.now();
      const sets = { a: { title: 'お試し：更新後チェック', createdAt: now, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }], config: { mode: 'buzz' } }, b: { title: 'とても長いセットの名前が入った場合の見え方を確かめるためのセット', createdAt: now - 86400000, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }, { type: 'choice', q: 'Q2', c: ['a', 'b'], correct: [0] }], config: { mode: 'normal' } } };
      for (let i = 0; i < 14; i++) sets['x' + i] = { title: `セット${i + 1}`, createdAt: now - i * 3600000, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }], config: { mode: 'normal' } };
      window.__fakeDb.ref('saved_sets/S').set(sets);
    });
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}/saved-list-${tag}.png` });
    console.log(tag, await p.evaluate(() => [...document.querySelectorAll('.dash-list-item.item-type-set')].map(el => { const t = el.querySelector('.item-title').getBoundingClientRect(), mm = el.querySelector('.item-meta').getBoundingClientRect(); return `title bottom=${Math.round(t.bottom)} meta top=${Math.round(mm.top)} overlap=${t.bottom > mm.top + 1}`; }).filter(x => /true/.test(x)).length + ' overlaps of ' + document.querySelectorAll('.dash-list-item.item-type-set').length + ' / short rows=' + [...document.querySelectorAll('.dash-list-item.item-type-set')].filter(e => e.getBoundingClientRect().height < 50).length));
    await ctx.close();
  }
  await b.close();
})();
