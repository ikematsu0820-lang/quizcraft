// 確認用: 並べ替え — 見本もシャッフルのとおり混ぜる（4）・最後の項目の Enter は未完成なら追加しない・打った字が消えない（5）・本番の混ぜで画像も一緒に動く（2026-12-20 持ち主）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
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
  const prev = async () => {
    await p.evaluate(() => window.App.CreatorMobile.openPreview()); await p.waitForTimeout(3500);
    return p.evaluate(() => { const t = document.querySelector('#pv-ov .pv-monitor iframe').contentDocument.getElementById('viewer-main-text').innerText; window.App.CreatorMobile.closePreview(); return ['北海道', '東京', '大阪', '沖縄'].map(w => ({ w, i: t.indexOf(w) })).filter(x => x.i >= 0).sort((a, b) => a.i - b.i).map(x => x.w).join(','); });
  };
  await p.evaluate(() => { const bx = document.querySelectorAll('.sort-row .sort-rank-box'); bx.forEach(b => b.click()); }); await p.waitForTimeout(600);
  const on = await prev();
  await p.evaluate(() => { const c = document.getElementById('sort-shuffle-chk'); c.click(); }); await p.waitForTimeout(600);
  const off = await prev();
  await p.evaluate(() => { const c = document.getElementById('sort-shuffle-chk'); c.click(); }); await p.waitForTimeout(300);
  // 番号を外して未完成に戻す
  await p.evaluate(() => { window.App.Creator.renderForm('sort', { q: '北から順に', c: ['北海道', '東京', '大阪', '沖縄'], correct: '' }); }); await p.waitForTimeout(500);
  const n0 = await p.evaluate(() => (window.App.Data.createdQuestions || []).length);
  await p.evaluate(() => { const r = document.querySelectorAll('.sort-row .sort-text-input'); r[r.length - 1].focus(); });
  await p.keyboard.press('Enter'); await p.keyboard.type('x'); await p.waitForTimeout(500);
  const r1 = await p.evaluate((n0) => { const a = document.activeElement; return `増えた=${(window.App.Data.createdQuestions || []).length - n0} 値=${a.value}`; }, n0);
  await p.evaluate(() => { document.querySelectorAll('.sort-row .sort-rank-box').forEach(b => b.click()); const r = document.querySelectorAll('.sort-row .sort-text-input'); r[3].value = '沖縄'; r[3].dispatchEvent(new Event('input', { bubbles: true })); r[3].focus(); });
  await p.keyboard.press('Enter'); await p.keyboard.type('y'); await p.waitForTimeout(500);
  const r2 = await p.evaluate((n0) => { const a = document.activeElement; return `増えた=${(window.App.Data.createdQuestions || []).length - n0} 欄=${a.id} 値=${a.value}`; }, n0);
  // 本番の混ぜ: 文字と画像の組が崩れない
  const pair = await p.evaluate(() => { let ok = true; for (let t = 0; t < 20; t++) { const [c] = window.App.Studio.shuffleQuestions([{ type: 'choice', q: 'q', c: ['a', 'b', 'c', 'd'], cImg: ['A', 'B', null, 'D'], correct: [0] }, { type: 'sort', q: 'q', c: ['a', 'b', 'c'], cImg: ['A', 'B', 'C'], correct: 'ABC' }].slice(t % 2, t % 2 + 1)); c.c.forEach((x, i) => { if (c.cImg[i] && c.cImg[i] !== x.toUpperCase()) ok = false; }); } return ok; });
  console.log(`見本 混ぜる=${on === '北海道,東京,大阪,沖縄' ? '正解の順' : '混ざる'} 混ぜない=${off} | Enter 未完成: ${r1} | 完成: ${r2} | 画像の組=${pair}`);
  await b.close();
})();
