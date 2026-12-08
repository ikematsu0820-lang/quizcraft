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
    if (m) {
      // 左へずらすと「削除」→ 押すと消えて「元に戻す」で戻る
      const n0 = await p.evaluate(() => document.querySelectorAll('.dash-list-item.item-type-set').length);
      const r = await p.evaluate(() => { const b = document.querySelectorAll('.dash-list-item.item-type-set')[2].getBoundingClientRect(); return { y: b.top + b.height / 2 }; });
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y: r.y }] });
      for (const x of [300, 260, 220, 190]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: r.y + 1 }] }); await p.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await p.waitForTimeout(400);
      const menu = await p.evaluate(() => !!document.querySelector('.qd-ov'));
      await p.screenshot({ path: `${OUT}/saved-swipe-${tag}.png` });
      await p.evaluate(() => document.querySelector('.dash-list-item.item-open .item-del').click()); await p.waitForTimeout(600);
      const n1 = await p.evaluate(() => document.querySelectorAll('.dash-list-item.item-type-set').length);
      const bar = await p.evaluate(() => { const b = document.getElementById('sv-undo'); return b && !b.classList.contains('hidden') ? b.textContent : ''; });
      await p.screenshot({ path: `${OUT}/saved-undo-${tag}.png` });
      await p.evaluate(() => document.querySelector('#sv-undo button').click()); await p.waitForTimeout(600);
      const n2 = await p.evaluate(() => document.querySelectorAll('.dash-list-item.item-type-set').length);
      console.log(`swipe menu=${menu} ${n0}>${n1}>${n2} bar=${bar}`);
    }
    await ctx.close();
  }
  await b.close();
})();
