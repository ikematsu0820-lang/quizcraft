const path = require('path'); const L = require('./scene_real_lib.js'); const { chromium } = require(process.env.PLAYWRIGHT);
(async () => {
  const b = await chromium.launch();
  await Promise.all([['before', 8766], ['after', 8765]].flatMap(([n, port]) => [[390, 844], [375, 667], [1280, 900]].map(async ([w, h]) => {
    const m = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: m, hasTouch: m });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', n, w, e.message));
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(900);
    await L.pick(p, 'choice'); await p.evaluate(([q]) => { App.Data.createdQuestions = [q]; App.Data.currentConfig.mode = 'normal'; App.CreatorMobile.isMobile() && App.CreatorMobile.showList(); }, [L.FIX.choice]);
    const panel = async (k) => { await p.evaluate(([m, k]) => { if (m) { App.CreatorMobile.closeSheet(); App.CreatorMobile.openSheet(k, k === 'design' ? 'look' : undefined); } else { const t = document.querySelector(`.cp-tab[data-cp-panel="${k}"]`); if (!t.classList.contains('cp-tab-on')) t.click(); else App.Creator.renderActivePanelContent(k); } }, [m, k]); await p.waitForTimeout(700); };
    const snap = (s) => p.screenshot({ path: `mk/${n}-${w}-${s}.png` });
    await panel('rules'); await snap('rules0');
    await p.evaluate(() => { const h = [...document.querySelectorAll('#creator-inline-rules .rp-sec-head')].filter(x => x.getClientRects().length); ['解答', '見せ方'].forEach(t => h.find(x => x.textContent.trim() === t)?.click()); (h.find(x => x.textContent.trim() === '見せ方') || h[0]).scrollIntoView({ block: 'nearest' }); }); await p.waitForTimeout(300); await snap('rules1');
    await panel('design');
    for (const [side, tab] of [['off', 'reveal'], ['on', 'reveal']]) {
      await p.evaluate(([s, t]) => { document.querySelector(`[data-free="${s}"]`).click(); const x = document.querySelector(`.design-subtab-btn[data-tab="${t}"]`); if (!x.classList.contains('on') || x.classList.contains('ds-closed')) x.click(); }, [side, tab]); await p.waitForTimeout(300);
      await snap('design-' + side);
    }
    if (n === 'after' && !m) { await p.evaluate(() => document.querySelector('.rp-row:has([data-rp="rv-playerScoreView"]) .rp-pick')?.click()); await p.waitForTimeout(500); await snap("choose"); await p.keyboard.press("Escape"); await p.waitForTimeout(400); }
    await L.pick(p, 'card_sum'); await panel('design'); await p.evaluate(() => { const x = document.querySelector('.design-subtab-btn[data-tab="reveal"]'); if (x && (!x.classList.contains('on') || x.classList.contains('ds-closed'))) x.click(); }); await p.waitForTimeout(400); await snap('sum');
    await ctx.close();
  })));
  await b.close();
})();
