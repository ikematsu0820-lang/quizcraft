// 確認用: パネル（陣取りモード）のマスの数（縦×横）— 5×5 から 5行×2列 に変える（2026-12-15）
const path = require('path');
require('fs').mkdirSync(path.join(__dirname, 'out'), { recursive: true }); // 写真は dev/tests/out に（リポジトリの一番上に出さない）
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [w,h,mob,name] of [[390,844,true,'pb-phone'],[1440,900,false,'pb-pc']]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob?2:1 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await c.click('#select-type-view .type-select-card[data-type="panel_quiz"]').catch(async()=>{ console.log(await c.evaluate(()=>[...document.querySelectorAll('#select-type-view .type-select-card')].map(e=>e.dataset.type).join())); });
  await c.waitForTimeout(800);
  await c.evaluate(() => [...document.querySelectorAll('button')].find(b => ['問題作成','盤面を作る'].includes(b.textContent.trim()))?.click()); await c.waitForTimeout(600);
  await c.evaluate(() => document.querySelector('[data-style="territory"]')?.click()); await c.waitForTimeout(800);
  const st = () => c.evaluate(() => `${document.querySelectorAll('.pbg-num .pbg-cell').length}cells cols=${getComputedStyle(document.querySelector('.pbg-num')).gridTemplateColumns.split(' ').length} ${document.querySelector('.pbg-size-n')?.textContent}`);
  console.log(name, 'before', await st());
  await c.evaluate(() => { const r = document.getElementById('pbg-rows'); r.value = 5; r.dispatchEvent(new Event('change')); const k = document.getElementById('pbg-cols'); k.value = 2; k.dispatchEvent(new Event('change')); });
  await c.waitForTimeout(400);
  // 1枚目と4枚目を書く
  await c.evaluate(() => { const rows = document.querySelectorAll('#pb-list .pb-row'); rows[0].querySelector('.pb-answer').value = 'A'; });
  console.log(name, 'after', await st(), await c.evaluate(() => App.PanelBoard.readPanels().length + ' panels / design ' + App.Data.currentDesign.gridRows + 'x' + App.Data.currentDesign.gridCols));
  await c.screenshot({ path: path.join(__dirname, 'out', name + '.png') });
  await ctx.close();
  }
  await b.close();
})();
