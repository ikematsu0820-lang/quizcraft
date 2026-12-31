// 作業用（dev に入れない）: 縦×横のある書く画面を全部撮る
const path = require('path'); const fs = require('fs'); const OUT = process.env.SHOT; const TAG = process.env.TAG || 'a';
const APP = 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT);
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[1440, 900], [390, 844], [375, 667]]) {
    const phone = w < 768;
    for (const t of ['panel_quiz', 'panel_many', 'panel_genre', 'choice', 'sort', 'card_game', 'card_sum', 'assoc', 'rank_pick', 'rank_hb']) {
      if (h === 667 && !/panel_quiz|panel_many|choice/.test(t)) continue;
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
      await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
      await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', t, e.message));
      try {
        await p.goto(APP); await p.waitForTimeout(700);
        const ok = await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); const c = document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`); if (!c) return [...document.querySelectorAll('#select-type-view .type-select-card')].map(x => x.dataset.type).join(); c.click(); return 'ok'; }, t);
        if (ok !== 'ok') { console.log(t, ok); continue; }
        await p.waitForTimeout(700);
        await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-opt, .ps-opt'); if (g && g.offsetParent) g.click(); }); await p.waitForTimeout(500);
        if (phone) { await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && ['問題作成', '盤面を作る'].includes(x.textContent.trim()))?.click()); await p.waitForTimeout(700); }
        await p.waitForTimeout(1500);
        const d = await p.evaluate(() => { const v = (s) => { const e = document.querySelector(s); return e ? e.value || e.placeholder : '-'; };
          const f = [...document.querySelectorAll('iframe.ms-frame')].map(x => { const g = x.contentDocument && x.contentDocument.querySelector('.pbv-grid, .c-area'); return g ? `${x.contentWindow.getComputedStyle(g).gridTemplateColumns.split(' ').length}列/${g.children.length}` : 'なし'; });
          return `縦${v('#pbg-rows, #ig-rows')} 横${v('#pbg-cols, #ig-cols')} 行${document.querySelectorAll('#pb-list .pb-row').length} マス${document.querySelectorAll('.pbg-num .pbg-cell').length} 絵 ${f.join(' ')} 配置ボタン ${[...document.querySelectorAll('.grid-layout-btn')].filter(x => x.offsetParent).map(x => x.textContent)}`; });
        console.log(`${w} ${t}: ${d}`);
        await p.screenshot({ path: `${OUT}/${TAG}-${w}-${h}-${t}.png` });
      } catch (e) { console.log('NG', w, t, e.message.slice(0, 200)); }
      await ctx.close();
    }
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); await p.goto(APP); await p.waitForTimeout(700);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/${TAG}-${w}-${h}-select.png` }); await ctx.close();
  }
  await b.close();
})();
