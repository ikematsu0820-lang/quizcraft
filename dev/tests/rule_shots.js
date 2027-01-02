const { launch, open } = require('./open_lib.js'), S = process.env.SHOT;
require('fs').mkdirSync(S, { recursive: true });
(async () => { const b = await launch();
  for (const [t, m] of [['choice', 'normal'], ['sort', 'normal'], ['panel_genre', 'buzz'], ['rank_pick', ''], ['rank_hb', ''], ['free', 'normal']]) { try {
    const p = await open(b, 390, 3000);
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(300);
    await p.evaluate(() => App.CreatorMobile.openSheet('rules')); await p.waitForTimeout(600);
    if (m) { await p.evaluate((m) => document.querySelector(`#creator-inline-rules [data-rp="mode"][data-val="${m}"]`).click(), m); await p.waitForTimeout(500); }
    await p.evaluate(() => document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click())); await p.waitForTimeout(500);
    if (t === 'free') { await p.evaluate(() => document.querySelector('[data-rp="ansBy"][data-val="written"], [data-val="written"]')?.click()); await p.waitForTimeout(500); }
    await p.screenshot({ path: `${S}/${'ルール_' + t}.png` }); await p.context().close();
  } catch (e) { console.log(t, e.message.slice(0, 200)); } }
  await b.close(); console.log('shots'); })();
