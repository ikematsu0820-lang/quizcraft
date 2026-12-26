// 確認用: パネルクイズのルールに、効かない点の行（正解・連続正解・全問正解）を出さない（2026-12-24 持ち主 — 点はマスごとに決めている）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  for (const st of ['board', 'territory']) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/^https?:/, r => r.abort());
    await p.goto('file://' + path.resolve(__dirname, '../../index.html')); await p.waitForTimeout(800);
    await p.evaluate(async (st) => {
      const w = (t) => new Promise(r => setTimeout(r, t));
      App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); await w(300);
      document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); await w(500);
      if (st === 'board') document.querySelector('#pb-step-seg [data-q="1"]').click(); document.querySelector(`#pb-style-tabs [data-style="${st}"]`).click(); await w(800);
      App.Data.currentConfig.mode = 'buzz';
      const a = document.getElementById('cm-add-btn'); if (a && a.offsetParent) a.click(); await w(600);
      document.querySelector('[data-cm-sheet=rules]').click(); await w(700);
    }, st);
    const rows = () => p.evaluate(() => { const w = document.getElementById('creator-rules-sub-correct'); return w && w.offsetParent ? [...w.querySelectorAll('.rp-row-label')].filter(e => e.offsetParent).map(e => e.textContent).join('/') : 'なし'; });
    res.push(`${st}: ${await rows()}`);
    await p.screenshot({ path: `${OUT}/panel-rule-${st}.png` });
    if (st === 'territory') {
      await p.evaluate(() => { const s = document.getElementById('rp-pb-score'); s.value = 'pts'; s.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(300); res.push('パネルの点: ' + await rows());
      await p.evaluate(() => { const s = document.getElementById('rp-pb-score'); s.value = 'count'; s.dispatchEvent(new Event('change', { bubbles: true })); });
      await p.waitForTimeout(300); res.push('枚数: ' + await rows());
    }
    await ctx.close();
  }
  console.log('取り方 ' + res.join(' | '));
  await b.close();
})();
