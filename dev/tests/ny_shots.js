const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT);
(async () => {
  const b = await chromium.launch();
  await Promise.all([['before', 8766], ['after', 8765]].map(async ([n, port]) => { for (const [w, h] of [[390, 844], [375, 667], [1280, 800]]) {
    const m = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: m ? 2 : 1, isMobile: m, hasTouch: m });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    if (m) await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } });
    await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(900);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }); await p.waitForTimeout(600);
    console.log(n, w, h, await p.evaluate(() => { const v = document.querySelector('#select-type-view .view-body'); return `over ${v.scrollHeight - v.clientHeight} foot ${getComputedStyle(v).paddingBottom}`; }));
    await p.screenshot({ path: `ny/${n}-${w}x${h}-top.png` });
    await p.evaluate(() => { document.querySelector('#select-type-view .view-body').scrollTop = 99999; }); await p.waitForTimeout(200);
    await p.screenshot({ path: `ny/${n}-${w}x${h}-end.png` });
    await ctx.close();
  } }));
  await b.close();
})();
