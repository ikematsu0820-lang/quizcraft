// 確認用: 並べ替えで正解の順を入れていない時は、入力した順を正解にしない（未完成）。全部に番号を付けたら正解（2026-12-19 持ち主の通し試し P3）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="sort"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'このルールで作成' && b.offsetParent)?.click()); await p.waitForTimeout(900);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(700);
  await p.evaluate(() => {
    const q = document.getElementById('question-text'); q.value = '北から順に'; q.dispatchEvent(new Event('input', { bubbles: true }));
    ['北海道', '東京', '大阪', '沖縄'].forEach((t, i) => { const r = document.querySelectorAll('.sort-row .sort-text-input')[i]; if (r) { r.value = t; r.dispatchEvent(new Event('input', { bubbles: true })); } });
  });
  await p.waitForTimeout(300);
  const check = () => p.evaluate(() => { const q = window.App.CreatorMobile.previewQuestion(); const bad = window.App.QuizCheck.incompleteIn([q]); return `正解「${q.correct}」 未完成 ${bad.length ? window.App.QuizCheck.describe(bad).replace(/\s+/g, ' ') : 'なし'}`; });
  const a = await check();
  // 2つだけ番号 → まだ未完成
  await p.evaluate(() => { const bx = document.querySelectorAll('.sort-row .sort-rank-box'); bx[3].click(); bx[0].click(); }); await p.waitForTimeout(200);
  const b2 = await check();
  await p.evaluate(() => { const bx = document.querySelectorAll('.sort-row .sort-rank-box'); bx[1].click(); bx[2].click(); }); await p.waitForTimeout(200);
  const c = await check();
  console.log(`番号なし: ${a} | 2つ: ${b2} | 全部: ${c}`);
  await b.close();
})();
