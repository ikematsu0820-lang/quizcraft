// 作業用: ほかの選ぶ画面（ルール・デザイン・陣取り）の今の値
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const OUT = path.join(__dirname, 'out', 'setrow'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch();
  for (const [tag, w, hh, mob] of [['390', 390, 844, true], ['pc', 1280, 800, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: hh }, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => /fonts\.gstatic/.test(r.request().url()) ? r.continue() : r.abort());
    for (const type of ['free_oral', 'choice', 'territory']) {
      const p = await ctx.newPage(); p.on('pageerror', e => console.log('PICKERR', tag, type, e.message));
      try {
        await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(800);
        await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
        const ok = await p.evaluate((t) => { const c = document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`); if (c) c.click(); return !!c; }, type); await p.waitForTimeout(300);
        await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(1000);
        if (!ok) { console.log('PICK', tag, type, 'no card', await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card')].map(c => c.dataset.type).join(','))); continue; }
        for (const sel of ['[data-tp-size]', '.rp-pick', '.ds-pick']) {
          const els = await p.evaluate((s) => { const a = [...document.querySelectorAll(s)]; const v = a.find(e => e.getClientRects().length) || a[0]; if (!v) return 0; v.click(); return a.length; }, sel); await p.waitForTimeout(500);
          const r = await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].map(x => { const c = getComputedStyle(x); return x.textContent.trim() + (x.matches('.qd-now') ? `[now ${c.backgroundColor} ${c.color}]` : x.matches('.qd-ok') ? '[OK]' : ''); }).join(' / '));
          console.log('PICK', tag, type, sel, els, r); if (r) { await p.screenshot({ path: `${OUT}/pick-${type}-${sel.replace(/\W/g, '')}-${tag}.png` }); await p.keyboard.press('Escape'); await p.waitForTimeout(300); }
        }
      } catch (e) { console.log('PICKFAIL', tag, type, e.message); }
      await p.close();
    }
    await ctx.close();
  }
  await b.close();
})();
