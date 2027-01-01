const path = require('path'); const L = require('./scene_real_lib.js'); const { chromium } = require(process.env.PLAYWRIGHT);
const LOGO = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" rx="20" fill="#e11d48"/><text x="150" y="65" font-size="44" font-weight="bold" text-anchor="middle" fill="#fff">QUIZ!</text></svg>');
(async () => {
  const b = await chromium.launch();
  await Promise.all([['before', 8766, 0], ['after', 8765, 0], ['afterold', 8765, 1]].flatMap(([n, port, old]) => [[390, 844], [375, 667], [1280, 900]].map(async ([w, h]) => {
    const m = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: m, hasTouch: m });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', n, w, e.message));
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(900);
    await L.pick(p, 'choice'); await p.evaluate(([q, o]) => { App.Data.createdQuestions = [q]; if (o) Object.assign(App.Data.currentDesign, o); App.CreatorMobile.isMobile() && App.CreatorMobile.showList(); }, [L.FIX.choice, old ? { logoImage: LOGO, logoPos: 'tr', cornerText: '第3回 社内クイズ大会', cornerPos: 'tl', playerTheme: 'off' } : null]);
    await p.evaluate((m) => { if (m) App.CreatorMobile.openSheet('design', 'look'); else { const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); } }, m); await p.waitForTimeout(700);
    for (const [side, tab] of [['off', 'theme'], ['on', 'back']]) {
      await p.evaluate(([s, t]) => { document.querySelector(`[data-free="${s}"]`).click(); const x = document.querySelector(`.design-subtab-btn[data-tab="${t}"]`); if (!x.classList.contains('on') || x.classList.contains('ds-closed')) x.click(); }, [side, tab]); await p.waitForTimeout(400);
      await p.evaluate(() => { const k = [...document.querySelectorAll('#design-subtab-body > *, #design-subtab-body .lk')].pop(); k.scrollIntoView({ block: 'end' }); }); await p.waitForTimeout(300);
      if (!m) await p.evaluate(() => { let e = document.querySelector('#design-subtab-body'); while (e && e.scrollHeight <= e.clientHeight + 4) e = e.parentElement; if (e) e.scrollTop += 120; }); await p.waitForTimeout(200);
      await p.screenshot({ path: `dr/${n}-${w}-${side}.png` });
    }
    if (old) { await p.evaluate(() => document.querySelector('[data-old-off="logoImage"]').click()); await p.waitForTimeout(600); await p.screenshot({ path: `dr/${n}-${w}-ask.png` }); }
    await ctx.close();
  })));
  await b.close();
})();
