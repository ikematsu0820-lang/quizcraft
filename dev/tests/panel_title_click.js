// 確認用: パネルを作る画面（PC）— 上の欄「タイトル」の真ん中を押して書ける（2026-12-19 持ち主 — つまみが重なり書けなかった）
//   写真は dev/tests/out/panel-title-pc.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(900);
  const out = [];
  for (const style of ['territory', 'board']) {
    if (style === 'board') { await p.evaluate(() => (document.querySelector('#pb-step-seg [data-q="1"]')?.click(), document.querySelector('#pb-style-tabs [data-style="board"]')?.click())); await p.waitForTimeout(600); }
    const bb = await p.evaluate(() => { const r = document.getElementById('question-text')?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; });
    if (!bb) { out.push(style + ' 欄なし'); continue; }
    await p.mouse.move(bb.x, bb.y); await p.mouse.click(bb.x, bb.y); await p.waitForTimeout(200);
    await p.keyboard.type('テスト');
    out.push(style + ' 書けた=' + await p.evaluate(() => document.getElementById('question-text').value) + ' つまみ=' + await p.evaluate(() => { const d = document.getElementById('layout-divider'); return d && d.offsetParent ? 'あり' : 'なし'; }));
    if (style === 'territory') await p.screenshot({ path: `${OUT}/panel-title-pc.png` });
    await p.evaluate(() => { document.getElementById('question-text').value = ''; });
  }
  console.log(out.join(' | '));
  await b.close();
})();
