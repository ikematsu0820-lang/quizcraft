// 確認用: パネルの作成（スマホ）— 盤面のマスを押して、そのパネルだけを書く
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
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  await p.evaluate(() => (document.querySelector('#pb-step-seg [data-q="1"]')?.click(), document.querySelector('#pb-style-tabs [data-style="board"]')?.click())); await p.waitForTimeout(500); // 作り方の最初は陣取りなので、ジャンルと点数へ
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '盤面を作る')?.click()); await p.waitForTimeout(600);
  const g = () => p.evaluate(() => [...document.querySelectorAll('#pbq-board .pbq-item')].filter(r => getComputedStyle(r).display !== 'none' && r.closest('.pbq-genre').classList.contains('pbq-on')).length + ' shown / ' + document.querySelectorAll('#pbq-board .pbq-item').length);
  console.log('visible', await g());
  await p.locator('.pbg-head[data-g]').first().tap(); await p.waitForTimeout(300); await p.keyboard.type('文学'); await p.locator('.pc-done').tap(); await p.waitForTimeout(300);
  // 盤の下の欄はスマホでは出さず、マスを押すとマスの上に書く（panel_cell.js）— ここは欄に直に入れる
  await p.evaluate(() => { const r = document.querySelector('#pbq-board .pbq-item.pbg-sel'); [['.pbq-q', '「吾輩は猫である」の作者は？'], ['.pbq-a', '夏目漱石']].forEach(([s, v]) => { const el = r.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }); });
  await p.evaluate(() => document.querySelector('.pbg-cell[data-g="1"][data-i="2"]').click()); await p.waitForTimeout(200);
  console.log('after cell', await g(), await p.evaluate(() => document.querySelector('#pbq-board .pbq-item.pbg-sel .pbq-pts').value));
  await p.evaluate(() => document.querySelector('.pbg-gadd').click()); await p.waitForTimeout(200);
  console.log('after add', await g(), await p.evaluate(() => document.querySelectorAll('.pbg-col:not(.pbg-col-add)').length + ' genres'));
  await p.evaluate(() => document.querySelector('.pbg-cell[data-g="0"][data-i="0"]').click()); await p.waitForTimeout(200);
  console.log('cell has', await p.evaluate(() => document.querySelector('.pbg-cell[data-g="0"][data-i="0"]').className));
  await p.evaluate(() => document.getElementById('pbq-board').scrollIntoView());
  await p.evaluate(() => window.scrollBy(0, -60));
  await p.screenshot({ path: `${OUT}/panel-tabs.png` });
  console.log('read', await p.evaluate(() => JSON.stringify(window.App.PanelBoard.readBoard(false).slice(0, 2))));
  await b.close();
})();
