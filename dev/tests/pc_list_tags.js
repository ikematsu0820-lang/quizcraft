// 確認用: PCの問題一覧に問題文（2行まで）と正解の札が出る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  let bad = 0;
  p.on('pageerror', e => { bad++; console.log('ERR', e.message); });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  for (const type of ['free', 'choice']) {
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    await p.evaluate((t) => {
      const qs = window.App.Data.createdQuestions;
      qs.length = 0;
      if (t === 'free') {
        qs.push({ type: 'free_oral', q: '日本で一番高い山は何でしょう？標高は3776メートルで、静岡県と山梨県にまたがっています', correct: ['富士山', 'ふじさん'] });
        qs.push({ type: 'free_oral', q: '日本一長い川は？', correct: ['信濃川'] });
        qs.push({ type: 'free_oral', q: '正解のない問題', correct: [] });
      } else {
        qs.push({ type: 'choice', q: '次のうち、果物はどれ？', c: ['りんご', 'にんじん', 'だいこん', 'ごぼう'], correct: [0] });
      }
      window.App.Creator.renderList();
    }, type);
    await p.waitForTimeout(200);
    const rows = await p.$$eval('#cp-qlist .cp-qrow', rs => rs.map(r => ({ tags: [...r.querySelectorAll('.cp-qtag')].map(t => t.textContent + (t.classList.contains('alt') ? '(alt)' : '')), h: Math.round(r.getBoundingClientRect().height), miss: !!r.querySelector('.cp-qmiss') })));
    console.log(type, JSON.stringify(rows));
    if (type === 'free' && !(rows[0].tags[0] === '富士山' && rows[2].miss)) bad++;
    if (type === 'choice' && !(rows[0].tags.join() === 'りんご,にんじん(alt),だいこん(alt),ごぼう(alt)')) bad++;
    await p.screenshot({ path: `${OUT}/pc_list_tags_${type}.png` });
  }
  // 削除はすぐ消えて「元に戻す」で戻る（確かめのダイアログは出ない）
  await p.click('#cp-qlist .cp-qrow[data-idx="0"] .cm-qdel'); await p.waitForTimeout(200);
  const afterDel = await p.evaluate(() => ({ n: window.App.Data.createdQuestions.length, undo: !document.getElementById('cp-undo').classList.contains('hidden'), dlg: !!document.querySelector('.qd-overlay:not(.hidden), .qd-backdrop') }));
  await p.screenshot({ path: `${OUT}/pc_list_undo.png` });
  await p.click('#cp-undo button'); await p.waitForTimeout(200);
  const afterUndo = await p.evaluate(() => window.App.Data.createdQuestions.length);
  console.log('del', JSON.stringify(afterDel), 'undo', afterUndo);
  if (afterDel.n !== 0 || !afterDel.undo || afterUndo !== 1) bad++;
  await b.close();
  if (bad) { console.log('NG'); process.exit(1); } else console.log('OK');
})();
