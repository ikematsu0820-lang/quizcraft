const fs = require('fs'), path = require('path'); const { launch } = require('./open_lib.js'), L = require('./scene_real_lib.js'); const O = process.env.OUTD; fs.mkdirSync(O, { recursive: true });
(async () => { const b = await launch();
  for (const [n, port] of [['before', 8766], ['after', 8765]]) for (const [w, h] of [[390, 844], [375, 667], [1280, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 768 ? 2 : 1.5 }); await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(900);
    await L.pick(p, 'card_game'); await p.evaluate((q) => { App.Data.createdQuestions = [q]; }, L.FIX.card_game);
    const all = () => p.evaluate(() => { const s = document.getElementById('cd-end'); if (!s) return console.log('no'); s.value = 'all'; s.dispatchEvent(new Event('change')); document.getElementById('cd-end').closest('.rp-row').scrollIntoView({ block: 'center' }); });
    if (w < 768) { await p.evaluate(() => App.CreatorMobile.openSheet('menu')); await p.waitForTimeout(700); await p.screenshot({ path: `${O}/${n}-menu-${w}.png` });
      await p.evaluate(() => { const b = document.getElementById('cm-sheet-body'); b.scrollTop = 9999; }); await p.waitForTimeout(200); await p.screenshot({ path: `${O}/${n}-menu2-${w}.png` });
      await p.evaluate(() => { App.CreatorMobile.closeSheet(); App.CreatorMobile.openSheet('rules', 'wrong'); }); await p.waitForTimeout(700); await all(); await p.waitForTimeout(500); await p.screenshot({ path: `${O}/${n}-end-${w}.png` }); }
    else { await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="rules"]').click()); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll('#cp-right .rp-sec-head[aria-expanded="false"]').forEach(x => x.click())); await p.waitForTimeout(300); await all(); await p.waitForTimeout(500); await p.screenshot({ path: `${O}/${n}-end-${w}.png` }); }
    await ctx.close(); }
  await b.close(); console.log('done'); })();
