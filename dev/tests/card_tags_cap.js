// 確認用: スマホの問題の一覧（カード）— 札は4つまで、残りは「+数」（2026-12-26 持ち主: 48個の答えが全部並び見づらい）
// 多答のカードは形式選びから外した（パネル → 答えを開ける → 一覧）。カードが無い時は同じ遊び方の選び方を開く（2026-12-28）
//   写真は dev/tests/out/card-tags-cap.png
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
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => (document.querySelector('#select-type-view .type-select-card[data-type="multi_group"]') || { click: () => App.PlayStyle.open('multi_group', (pr) => App.PlayStyle.start('multi_group', pr)) }).click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  await p.evaluate(() => {
    const many = Array.from({ length: 48 }, (_, i) => `ブランド${i + 1}（${i + 1}位）`);
    window.App.Data.createdQuestions = [
      { type: 'multi_group', q: '日本ブランド価値ランキング', c: many },
      { type: 'multi_group', q: '三原色', c: ['赤', '青', '緑'] },
    ];
    const S = window.App.CreatorScript; S.editIdx = null; S.render();
  });
  await p.waitForTimeout(500);
  const res = await p.evaluate(() => [...document.querySelectorAll('#cs-screen .cs-card')].map(c => c.querySelectorAll('.cs-tag').length + '枚' + (c.querySelector('.cs-has')?.textContent || '')).join(' / '));
  await p.screenshot({ path: `${OUT}/card-tags-cap.png` });
  console.log(res);
  await b.close();
})();
