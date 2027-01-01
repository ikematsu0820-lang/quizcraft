// 確認用: 数字予想の作る画面（スマホ）— 正解の上に「数字／日付」。数は数字の盤＋単位、日付はカレンダー（2026-12-29 持ち主）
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
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await p.click('#select-type-view .type-select-card[data-type="num_group"]'); await p.waitForTimeout(900);
  await p.click('#cs-screen .cs-new'); await p.waitForTimeout(500);
  const st = () => p.evaluate(() => {
    const el = document.getElementById('cs-screen'); const vis = (s) => !!el.querySelector(s)?.offsetParent;
    const on = el.querySelector('.cs-nkind button.on');
    return `${vis('.cs-nkind') ? (on ? on.textContent : '?') : '切替なし'}/a=${vis('.cs-a') ? (el.querySelector('.cs-a').matches(App.NumPad.FIELD) ? '盤' : 'text') : '-'}/単位=${vis('.cs-unit') ? 'あり' : '-'}/日付=${vis('.cs-date') ? el.querySelector('.cs-date-v').textContent : '-'}`;
  });
  const s1 = await st();
  await p.fill('#cs-screen .cs-q', '富士山の高さは？'); await p.click('#cs-screen .cs-a'); await p.waitForTimeout(450); for (const k of '3776') await p.click(`#np-ov .np-k[data-k="${k}"]`); await p.click('#np-ov .np-ok'); await p.waitForTimeout(350); await p.fill('#cs-screen .cs-unit', 'm');
  await p.screenshot({ path: `${OUT}/near-kind-num.png` });
  const wd = await p.evaluate(() => { const a = document.querySelector('#cs-screen .cs-a').getBoundingClientRect().width, u = document.querySelector('#cs-screen .cs-unit').getBoundingClientRect().width; return a > u * 2 && u < 120 ? '幅OK' : `幅NG a=${Math.round(a)} u=${Math.round(u)}`; });
  await p.click('#cs-screen .cs-next'); await p.waitForTimeout(500);
  const s2 = await st(); // 新しい問題は数字・単位を引き継ぐ
  const unit2 = await p.evaluate(() => document.querySelector('#cs-screen .cs-unit').value);
  await p.fill('#cs-screen .cs-q', 'この写真は何月何日？');
  await p.evaluate(() => { document.querySelector('#cs-screen .cs-date-in').showPicker = () => {}; });
  await p.click('#cs-screen .cs-nkind button[data-k="date"]'); await p.waitForTimeout(200);
  const s3 = await st();
  await p.evaluate(() => { const d = document.querySelector('#cs-screen .cs-date-in'); d.value = '2026-03-15'; d.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(200);
  const s4 = await st();
  await p.screenshot({ path: `${OUT}/near-kind-date.png` });
  await p.click('#cs-screen .cs-next'); await p.waitForTimeout(500);
  const s5 = await st(); // 次の新しい問題は日付のまま
  const qs = await p.evaluate(() => (window.App.Data.createdQuestions || []).map(q => [].concat(q.correct).join('、')).join(' | '));
  // 1問目を開き直す → 数字・3776・m
  await p.evaluate(() => window.App.CreatorScript.startEdit(0)); await p.waitForTimeout(600);
  const r1 = await p.evaluate(() => `${document.querySelector('#cs-screen .cs-a').value}+${document.querySelector('#cs-screen .cs-unit').value}`);
  const s6 = await st();
  console.log(`${wd} | new ${s1} | after1 ${s2} unit=${unit2} | date ${s3} -> ${s4} | after2 ${s5} | saved ${qs} | reopen1 ${s6} ${r1}`);
  await b.close();
})();
