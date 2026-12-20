// 確認用: 多答の「ランキングモード」を切り替えても、書いた答えが残る（2026-12-19 持ち主 — 前は全部消えた）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.creator); window.App.Creator.renderForm('multi_oral', { type: 'multi_oral', q: '果物', c: ['りんご', 'バナナ', 'ぶどう'] }); });
  await p.waitForTimeout(500);
  const vals = () => p.evaluate(() => [...document.querySelectorAll('#creator-choices-list input, #creator-choices-list textarea')].filter(x => x.type !== 'checkbox' && x.type !== 'file').map(x => x.value).filter(Boolean).join(','));
  const out = ['前=' + await vals()];
  await p.click('#multi-mode-seg [data-mode="ranking"]'); await p.waitForTimeout(400);
  out.push('ランキング=' + await vals());
  await p.click('#multi-mode-seg [data-mode="normal"]'); await p.waitForTimeout(400);
  out.push('戻す=' + await vals());
  console.log(out.join(' | '));
  await b.close();
})();
