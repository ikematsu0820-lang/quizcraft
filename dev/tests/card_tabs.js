// 確認用: カード（ダウト／数字を足す）の上のタブを行き来する（スマホ）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="card_game"]').click()); await p.waitForTimeout(800);
  const st = () => p.evaluate(() => ({ view: [...document.querySelectorAll('[id$="-view"]')].filter(v => !v.classList.contains('hidden') && getComputedStyle(v).display !== 'none').map(v => v.id).join(','), tabs: [...document.querySelectorAll('#card-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' '), type: window.App.Creator.currentType }));
  console.log('open', await st());
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '盤面を作る' || b.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(600);
  console.log('edit', await p.evaluate(() => document.body.className), await st());
  await p.evaluate(() => document.querySelector('#card-style-tabs [data-style="sum"]').click()); await p.waitForTimeout(600);
  console.log('sum', await st());
  await p.evaluate(() => document.querySelector('#card-style-tabs [data-style="dobon"]').click()); await p.waitForTimeout(600);
  console.log('dobon', await st(), await p.evaluate(() => !!document.getElementById('cm-list-screen') && getComputedStyle(document.getElementById('cm-list-screen')).display));
  await p.screenshot({ path: `${OUT}/card-tabs.png` });
  await b.close();
})();
