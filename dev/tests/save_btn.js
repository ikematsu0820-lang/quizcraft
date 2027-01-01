// 確認用: スマホの問題一覧の「保存」— 地の色のあるボタンに保存の印（2026-12-19 持ち主 — 前は金の文字だけで分かりにくかった）
//   択一の一覧と一問一答の一覧。写真は dev/tests/out/save-btn-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const kind of ['choice', 'free']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate((k) => document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`)?.click(), kind);
    await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    await p.evaluate(() => [...document.querySelectorAll('.cs-eback, #cm-back-btn')].find(b => b.getClientRects().length).click()); await p.waitForTimeout(600); // 書く画面から始まるので、‹ で一覧へ
    const r = await p.evaluate(() => {
      const b = [...document.querySelectorAll('#cm-save-btn, .cs-barsave')].find(x => x.offsetParent);
      if (!b) return '保存なし';
      const cs = getComputedStyle(b);
      return `保存=${b.textContent.trim()} 印=${b.querySelector('svg') ? 'あり' : 'なし'} 地=${cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? 'あり' : 'なし'}`;
    });
    out.push(`${kind}: ${r}`);
    await p.screenshot({ path: path.join(OUT, `save-btn-${kind}.png`) });
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
