// 確認用: パネル（ジャンルと点数）— 開き直しても空の 10〜40点の行が戻る／行の点を変えると点の小さい順に並ぶ（スマホ）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => (b.textContent.trim() === '問題作成' || b.textContent.trim() === '盤面を作る') && b.offsetParent)?.click()); await p.waitForTimeout(600);
  await p.evaluate(() => (document.querySelector('#pb-step-seg [data-q="1"]')?.click(), document.querySelector('#pb-style-tabs [data-style="board"]')?.click())); await p.waitForTimeout(600);
  const grid = () => p.evaluate(() => {
    const pts = [...document.querySelectorAll('#pbq-board .pbg-rowpts')].map(i => i.value).join(',');
    const g = [...document.querySelectorAll('#pbq-board .pbq-genre')].map(sec => [...sec.querySelectorAll('.pbq-item')].map(r => (r.querySelector('.pbq-pts').value || '_') + ':' + (r.querySelector('.pbq-a').value || '_')).join(' '));
    return `rows[${pts}] ${g.join(' | ')}`;
  });
  // 1ジャンルの30点だけ書いて保存（画面の例と同じ）
  await p.evaluate(() => {
    const secs = document.querySelectorAll('#pbq-board .pbq-genre');
    secs[0].querySelector('.pbq-gname').value = '謝罪';
    const r = secs[0].querySelectorAll('.pbq-item')[2];
    r.querySelector('.pbq-q').value = '命の砂時計'; r.querySelector('.pbq-a').value = '熊谷正寿';
    document.getElementById('question-text').value = '発言クイズ';
  });
  const q = await p.evaluate(() => window.App.Creator._readFormDataForPreview());
  q.panels = q.panels.filter(x => x.answer);
  console.log('saved', JSON.stringify(q.panels.map(x => `${x.label}/${x.pts}/${x.answer}`)), 'missing', JSON.stringify(await p.evaluate((q) => window.App.QuizCheck.missing(q), q)));
  await p.evaluate((q) => window.App.Creator.renderForm(q.type, q), q); await p.waitForTimeout(500);
  console.log('reopen', await grid());
  // 行を足して、点を 5 に → 一番上へ
  await p.evaluate(() => document.querySelector('#pbq-board .pbg-rowadd').click()); await p.waitForTimeout(300);
  console.log('added', await grid());
  await p.evaluate(() => { const ins = document.querySelectorAll('#pbq-board .pbg-rowpts'); const i = ins[ins.length - 1]; i.value = '5'; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
  console.log('sorted', await grid());
  console.log('sel', await p.evaluate(() => { const r = document.querySelector('#pbq-board .pbq-item.pbg-sel'); return r ? r.querySelector('.pbq-pts').value : null; }));
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.screenshot({ path: `${OUT}/panel-board-rows.png` });
  const q2 = await p.evaluate(() => window.App.Creator._readFormDataForPreview()); q2.panels = q2.panels.filter(x => x.answer || x.pq);
  console.log('missing2', JSON.stringify(await p.evaluate((q) => window.App.QuizCheck.missing(q), q2)), 'panels', q2.panels.length);
  await b.close();
})();
