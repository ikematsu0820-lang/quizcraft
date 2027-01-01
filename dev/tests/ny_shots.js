const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT);
const B = '@media (max-width:767px){.ts-sec .ts-grid{grid-template-columns:repeat(3,minmax(0,1fr))!important}.ts-grid .type-select-card{min-height:68px!important;gap:4px!important}.ts-sec + .ts-sec{margin-top:12px!important}}';
(async () => {
  const b = await chromium.launch();
  for (const [n, port, css] of [['before', 8766, ''], ['after', 8765, ''], ['variantB', 8765, B]]) for (const [w, h] of [[390, 844], [393, 779], [375, 667], [1280, 800], [900, 700], [1920, 1080]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 768 ? 2 : 1, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(900);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }); if (css) await p.addStyleTag({ content: css });
    await p.waitForTimeout(600);
    console.log(n, w, h, await p.evaluate(() => { const v = document.querySelector('#select-type-view .view-body'); return `over ${v.scrollHeight - v.clientHeight}`; }));
    await p.screenshot({ path: `ny/${n}-${w}x${h}.png` });
    await ctx.close();
  }
  await b.close();
})();
