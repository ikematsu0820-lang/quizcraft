// 確認用: パネルで「今の盤面を置き換える」で3問を貼り付け → 保存の中身 → 開き直しても空のパネルが戻らないか
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => (document.querySelector('#pb-step-seg [data-q="1"]')?.click(), document.querySelector('#pb-style-tabs [data-style="board"]')?.click())); await p.waitForTimeout(500); // 作り方の最初は陣取りなので、ジャンルと点数へ
  await p.evaluate(() => document.getElementById('pb-paste-btn').click()); await p.waitForTimeout(200);
  await p.fill('#pb-paste-text', '文学\t10\t『こころ』の作者は？\t夏目漱石\n科学\t10\t水の化学式は？\tH2O\n社会\t10\t日本の首都は？\t東京');
  console.log('replace checked:', await p.evaluate(() => document.getElementById('pb-paste-replace').checked));
  await p.evaluate(() => [...document.querySelectorAll('#pb-paste-modal button')].find(x => /入れる|貼り付け|追加|置き換/.test(x.textContent) && !/やめ|閉じ/.test(x.textContent)).click()); await p.waitForTimeout(300);
  const rows = () => p.evaluate(() => document.querySelectorAll('#pbq-board .pbq-item').length + ' rows / ' + document.querySelectorAll('#pbq-board .pbq-genre').length + ' genres');
  console.log('after paste:', await rows());
  await p.fill('#question-text', 'テストのパネル');
  const q = await p.evaluate(() => window.App.Creator.getData());
  console.log('saved panels:', q && q.panels && q.panels.length, '| missing:', await p.evaluate((q) => JSON.stringify(window.App.QuizCheck.missing(q)), q));
  // 開き直す
  await p.evaluate((q) => window.App.Creator.renderForm(q.type, q), q); await p.waitForTimeout(400);
  // 開き直すと空の10〜40点の行も戻る（fd87c26）。入れた3問が残っているかを数える
  console.log('reopened:', await p.evaluate(() => [...document.querySelectorAll('#pbq-board .pbq-item')].filter(it => [...it.querySelectorAll('input, textarea')].some(el => el.type !== 'number' && el.value.trim())).length + ' filled / ' + document.querySelectorAll('#pbq-board .pbq-item').length + ' rows'));
  const pv = await p.evaluate(() => window.App.Creator._readFormDataForPreview());
  console.log('preview-check missing:', await p.evaluate((q) => JSON.stringify(window.App.QuizCheck.missing(q)), pv));
  // 右のまとめて入力の説明
  await p.evaluate(() => window.App.Creator.renderBulkPanel()); 
  console.log('bulk panel:', await p.evaluate(() => (document.getElementById('creator-bulk-panel')?.innerText || '').replace(/\s+/g, ' ').slice(0, 80)));
  await b.close();
})();
