const { launch, open } = require(process.cwd() + '/dev/tests/open_lib.js'); const OUT = process.env.OUT;
(async () => { const b = await launch();
  for (const [t, end] of [['choice', 'Tab'], ['choice', 'Enter'], ['choice', 'click'], ['sort', 'Tab'], ['slide_flow', 'Tab'], ['card_game', 'Tab']]) { const p = await open(b, 1280, 900);
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(800); await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    const n = () => p.evaluate(() => { const k = App.ItemGrid.spec(App.Creator); return [document.getElementById('ig-n').value, App.ItemGrid.rows(k).length, App.ItemGrid.rows(k).filter(e => e.offsetHeight).length].join('/'); });
    const a = await n(); await p.click('#ig-n', { clickCount: 3 }); await p.keyboard.type('6', { delay: 130 }); await p.waitForTimeout(300); const m = await n();
    if (end === 'click') await p.mouse.click(1100, 700); else await p.keyboard.press(end); await p.waitForTimeout(700); console.log(`${t} ${end}: 欄/行/見える行 ${a} → 打っている間 ${m} → 後 ${await n()}`);
    if (t === 'choice' && end === 'Tab') await p.screenshot({ path: `${OUT}/4n.png` }); await p.context().close(); }
  await b.close(); })();
