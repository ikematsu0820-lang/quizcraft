// 確認用: 前に作ったセットの画面の様子が次のセットに残らない（2026-12-19 持ち主の通し試し）— まとめ作成の欄・ルールの詳細設定
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const start = async (t) => {
    await p.evaluate(() => { App.State.currentShowId = 'S'; sessionStorage.setItem('qs_show_id', 'S'); App.Ui.showView(App.Ui.views.selectType); });
    await p.click(`#select-type-view .type-select-card[data-type="${t}"]`); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  };
  const state = () => p.evaluate(() => `${App.Creator.editSubTab}/${App.Creator.rulesSubTab}/${document.getElementById('creator-editor-wrap').classList.contains('cp-bulk-hide') ? '書く欄なし' : '書く欄'}`);
  await start('choice');
  await p.evaluate(() => App.CreatorDesktop.openBulk()); await p.waitForTimeout(400);
  await p.evaluate(() => { App.Creator.rulesSubTab = 'wrong'; });
  const before = await state();
  await start('sort');
  const after = await state();
  // 保存したセットを開いた時も
  await p.evaluate(() => App.CreatorDesktop.openBulk()); await p.waitForTimeout(400);
  await p.evaluate(() => { App.Creator.rulesSubTab = 'wrong'; App.Creator.loadSet('k1', { title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
  await p.waitForTimeout(800);
  console.log(`前: ${before} | 次のセット: ${after} | 開いたセット: ${await state()}`);
  await b.close();
})();
