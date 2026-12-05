// 確認用: ルールの画面（形式選びの次のルール設定・ルールのタブ全部）をPCとスマホで撮る（TAG で出力先）
const path = require('path'); const fs = require('fs');
const TAG = process.env.TAG || 'now';
const OUT = path.join(__dirname, 'out', 'rules-' + TAG); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const TYPE = process.env.TYPE || 'free';
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [w, h, dev] of [[1440, 1000, 'pc'], [390, 844, 'sp']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    // 一問一答は形式選びからすぐ書き始めるので、遊び方の画面は選択式で撮る
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click());
    await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${dev}-preset.png`, fullPage: true });
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-close, #ps-overlay .ps-back')?.click());
    await p.evaluate((t) => { window.App.Ui.showView(window.App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, TYPE);
    await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click());
    await p.waitForTimeout(800);
    for (const tab of ['format', 'correct', 'wrong', 'win', 'time']) {
      await p.evaluate(({ sp, tab }) => {
        const M = window.App.CreatorMobile;
        if (sp && M && M.openSheet) { if (!document.querySelector('#cm-sheet:not(.hidden) [data-rules-subtab]')) M.openSheet('rules'); }
        else { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (t && !t.classList.contains('on')) t.click(); }
        document.querySelectorAll(`[data-rules-subtab="${tab}"]`).forEach(x => { if (x.offsetParent) x.click(); });
        document.querySelectorAll('details.rule-adv, .rule-adv-toggle').forEach(d => { if (d.tagName === 'DETAILS') d.open = true; });
      }, { sp: w < 600, tab });
      await p.waitForTimeout(400);
      await p.screenshot({ path: `${OUT}/${dev}-${tab}.png` });
    }
    await ctx.close();
  }
  await b.close();
})();
