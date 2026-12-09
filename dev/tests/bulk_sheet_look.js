// 確認用: スマホの「まとめて貼り付け」（説明1行・枠なしの書く欄・金のボタン1つ）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const kind of ['free_oral', 'choice']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((t) => { window.App.Ui.showView(window.App.Ui.views.creator); window.App.Creator.loadSet('k1', { title: 'セット', config: { mode: 'buzz' }, questions: [] }); window.App.Creator.currentType = t; }, kind);
    await p.waitForTimeout(600);
    await p.evaluate(() => document.getElementById('cm-bulk-btn').click()); await p.waitForTimeout(500);
    await p.screenshot({ path: `${OUT}/bulk-sheet-${kind}-empty.png` });
    console.log(kind, 'disabled before:', await p.evaluate(() => document.getElementById('creator-bulk-add-btn').disabled));
    const txt = kind === 'choice' ? '日本の首都は？\n大阪\n*東京\n京都\n\n一番大きい数は？\n1\n*9\n3' : '日本の首都は？\n東京\n\n富士山の標高は？\n3776m、3776';
    await p.fill('#creator-bulk-input', txt); await p.waitForTimeout(200);
    console.log(kind, 'button:', await p.evaluate(() => { const x = document.getElementById('creator-bulk-add-btn'); return x.disabled + ' ' + x.textContent; }));
    await p.screenshot({ path: `${OUT}/bulk-sheet-${kind}-filled.png` });
    await p.evaluate(() => document.getElementById('creator-bulk-add-btn').click()); await p.waitForTimeout(600);
    console.log(kind, 'added:', await p.evaluate(() => window.App.Data.createdQuestions.length));
    await ctx.close();
  }
  await b.close();
})();
