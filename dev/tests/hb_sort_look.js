// 見張り: PCの作る画面で、ヒット＆ブロー（予想）の候補が並べ替えと同じ形か（2026-12-29 持ち主「並べ替えと全然UI違う」）
//   ・デザインの並びが 3行×2列 でも、書く画面の候補は1列の行
//   ・番号の四角は候補が6つでも並べ替え（4つ）と同じ大きさ
//   ・「候補をシャッフル」の文字はスイッチの横（前は下に落ちていた）
//   出す文字: 「hb-sort 1列 true | 四角 32=32 | シャッフル横 true」
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const look = async (card, hb, n) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(300);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), card); await p.waitForTimeout(700);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(800);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(400);
    if (hb) { await p.evaluate(() => document.querySelector('#rank-style-tabs [data-style="hb"]')?.click()); await p.waitForTimeout(400); }
    await p.evaluate((n) => {
      Object.assign(window.App.Data.currentDesign, { gridRows: '3', gridCols: '2' });
      const list = document.getElementById('creator-choices-list');
      while (list.querySelectorAll('.sort-row').length < n) window.App.Creator.addSortInput(list);
      list.querySelectorAll('.sort-text-input').forEach((t, i) => { t.value = '候補' + (i + 1); t.dispatchEvent(new Event('input', { bubbles: true })); });
      window.App.Creator.applyDesignToPreview();
    }, n);
    await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]')?.click()); await p.waitForTimeout(600);
    const r = await p.evaluate(() => {
      const list = document.getElementById('creator-choices-list');
      const xs = new Set([...list.querySelectorAll('.sort-row')].map(r => Math.round(r.getBoundingClientRect().x)));
      const box = list.querySelector('.sort-rank-box').getBoundingClientRect();
      const lab = document.getElementById('sort-shuffle-chk').closest('label');
      const sw = lab.querySelector('input').getBoundingClientRect(), tx = lab.querySelector('span').getBoundingClientRect();
      return { one: xs.size === 1, box: Math.round(box.width), side: tx.left >= sw.right - 1 && Math.abs((tx.top + tx.bottom) / 2 - (sw.top + sw.bottom) / 2) < 12 };
    });
    await ctx.close();
    return r;
  };
  const s = await look('sort', false, 4), h = await look('rank_pick', true, 6);
  console.log(`hb-sort 1列 ${s.one && h.one} | 四角 ${s.box}=${h.box} | シャッフル横 ${s.side && h.side}`);
  await b.close();
})();
