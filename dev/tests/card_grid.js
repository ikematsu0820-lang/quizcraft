// 確認用: カード（ダウト／数字を足す）の書く画面（スマホ）— 枚数を決めると、その数の四角が並び、押したカードの欄だけ下に出る（card_grid.js）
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
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="card_game"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '盤面を作る' || b.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(600);
  const st = () => p.evaluate(() => ({
    count: document.getElementById('cg-count-input')?.value,
    cells: [...document.querySelectorAll('#cg-wrap .pbg-cell')].map(c => c.textContent.trim() + (c.classList.contains('on') ? '*' : '') + (c.classList.contains('cg-bad') ? '!' : '')).join(' '),
    visibleRows: [...document.querySelectorAll('#creator-choices-list .choice-row, #ng-items-list .ng-row')].filter(r => r.offsetParent).length,
    addBtn: !!document.querySelector('#choice-add-btn, #ng-add-btn')?.offsetParent,
  }));
  console.log('dobon open', await st());
  await p.screenshot({ path: `${OUT}/card-grid-dobon-start.png` });
  // 枚数を 7 に
  await p.evaluate(() => { const i = document.getElementById('cg-count-input'); i.value = 7; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
  console.log('dobon 7', await st());
  // 3枚目を押して書き、ダウトの印
  await p.evaluate(() => document.querySelector('#cg-wrap .pbg-cell[data-k="2"]').click()); await p.waitForTimeout(200);
  await p.evaluate(() => { const t = document.querySelector('#creator-choices-list .choice-row.pbg-sel textarea'); t.value = 'ハズレの札'; t.dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('#creator-choices-list .choice-row.pbg-sel .choice-frame').click()); await p.waitForTimeout(300);
  console.log('dobon mark', await st(), await p.evaluate(() => window.App.Creator._readFormDataForPreview && JSON.stringify(window.App.Creator._readFormDataForPreview().correct)));
  await p.screenshot({ path: `${OUT}/card-grid-dobon.png`, fullPage: true });
  // 減らす（書いた中身があるので確かめが出る）
  await p.evaluate(() => document.querySelector('#cg-wrap .cg-step[data-d="-1"]').click()); await p.waitForTimeout(300);
  console.log('dobon -1', await st());
  await p.evaluate(() => { const i = document.getElementById('cg-count-input'); i.value = 2; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(400);
  console.log('dialog', await p.evaluate(() => document.body.innerText.includes('書いた中身も消える')));
  await p.screenshot({ path: `${OUT}/card-grid-dobon-confirm.png` });
  await p.evaluate(() => document.querySelector('.qd-cancel').click()); await p.waitForTimeout(300);
  console.log('cancel', await st());
  // 数字を足す
  await p.evaluate(() => document.querySelector('#card-style-tabs [data-style="sum"]').click()); await p.waitForTimeout(400);
  // 書きかけがあるので切り替えの確かめが出る（mode_tabs.js）— 消して切り替え
  console.log('switch dialog', await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].map(b => b.textContent).join('/')));
  await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '消して切り替え')?.click()); await p.waitForTimeout(600);
  console.log('sum open', await st());
  await p.evaluate(() => document.querySelector('#cg-wrap .cg-step[data-d="1"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => { const r = document.querySelector('#ng-items-list .ng-row.pbg-sel'); r.querySelector('.ng-name').value = 'ハート7'; r.querySelector('.ng-value').value = '7'; r.querySelector('.ng-value').dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(300);
  console.log('sum 5', await st());
  await p.screenshot({ path: `${OUT}/card-grid-sum.png`, fullPage: true });
  await b.close();
})();
// 保存: 四角は見え方だけなので、全部の欄が保存される／PCでは四角を出さない
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="card_game"]').click()); await p.waitForTimeout(800);
    const grid = await p.evaluate(() => !!document.getElementById('cg-wrap'));
    if (w < 768) {
      await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成')?.click()); await p.waitForTimeout(600);
      await p.evaluate(() => { const i = document.getElementById('cg-count-input'); i.value = 5; i.dispatchEvent(new Event('change')); });
      await p.evaluate(() => {
        document.getElementById('question-text').value = 'テスト';
        document.querySelectorAll('#creator-choices-list .choice-text-input').forEach((t, i) => { t.value = '札' + (i + 1); });
        document.querySelectorAll('#creator-choices-list .choice-correct-chk')[3].checked = true;
      });
      await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '追加して次へ' && b.offsetParent)?.click()); await p.waitForTimeout(800);
      console.log('saved', await p.evaluate(() => JSON.stringify((window.App.Data.createdQuestions || []).map(q => ({ c: q.c, correct: q.correct })))));
    }
    console.log(w < 768 ? 'phone grid' : 'pc grid', grid);
    await ctx.close();
  }
  await b.close();
})();
