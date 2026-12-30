// 確認用: スマホのパネルの浮いた表で、キーボードが出ても書く欄が見えるか（2026-12-30 持ち主「めっちゃ描きづらい」）
//   キーボードは見えている高さを 450px に縮めてまねる。9 の正解を押した時:
//   盤のマス18px・その1枚の見出しから点まで表の中に全部見える・点は正解の右・画像の印は欄の中・表は下の端まで
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const c = await ctx.newPage();
  c.on('pageerror', e => console.log('ERR', e.message));
  await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click(); });
  await c.waitForTimeout(900);
  for (const names of [['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'], ['このルールで作成'], ['問題作成', '＋ 問題作成', '＋ 問題を追加']]) {
    await c.evaluate((n) => [...document.querySelectorAll('button')].find(b => b.offsetParent && n.includes(b.textContent.trim()))?.click(), names); await c.waitForTimeout(800);
  }
  await c.evaluate(() => document.querySelector('#pb-form-seg [data-f="one"]')?.click()); await c.waitForTimeout(500);
  await c.evaluate(() => {
    const des = App.Data.currentDesign || (App.Data.currentDesign = {}); des.gridRows = 5; des.gridCols = 2;
    const cur = App.Creator._readFormDataForPreview();
    App.Creator.renderForm('multi_oral', { ...cur, panels: Array.from({ length: 10 }, (_, i) => ({ label: `見出し${i + 1}`, pq: i === 4 ? '日本の世界文化遺産 飛鳥・藤原の宮都' : '', answer: `答え${i + 1}`, pts: '' })) });
  });
  await c.waitForTimeout(700);
  await c.evaluate(() => document.querySelectorAll('.pbg-num .pbg-cell')[8]?.click()); await c.waitForTimeout(800);
  await c.setViewportSize({ width: 390, height: 450 }); await c.waitForTimeout(300);
  await c.evaluate(() => { const t = document.querySelectorAll('#cs-pop .csp-blk[data-i="8"] textarea')[2]; document.activeElement?.blur?.(); t.focus(); });
  await c.waitForTimeout(700);
  const r = await c.evaluate(() => {
    const ov = document.getElementById('cs-pop'); if (!ov) return { pop: false };
    const R = (e) => e.getBoundingClientRect();
    const body = R(ov.querySelector('.csp-body')), card = R(ov.querySelector('.csp-card'));
    const blk = ov.querySelector('.csp-blk[data-i="8"]');
    const fs = [...blk.querySelectorAll('textarea, input')].map(R);
    const inside = fs.every(x => x.top >= body.top - 1 && x.bottom <= body.bottom + 1);
    const ans = R(blk.querySelectorAll('textarea')[2]), pts = R(blk.querySelector('input[type=number]'));
    const ta = R(blk.querySelector('.csp-fwimg textarea')), ib = R(blk.querySelector('.csp-fwimg :is(.csp-fimgb, .csp-img)'));
    return { pop: true, cell: Math.round(R(ov.querySelector('.csp-map i')).height), inside, sameRow: Math.abs(ans.top - pts.top) < 2 && pts.left > ans.right, ptsH: Math.round(pts.height), ansH: Math.round(ans.height),
      imgIn: ib.right <= ta.right + 1 && ib.left >= ta.left, gap: Math.round(innerHeight - card.bottom), body: Math.round(body.height) };
  });
  console.log(JSON.stringify(r));
  const ok = r.pop && r.cell === 18 && r.inside && r.sameRow && Math.abs(r.ptsH - r.ansH) <= 2 && r.imgIn && r.gap === 0 && r.body >= 230;
  console.log(ok ? 'pop kb fit ok' : 'pop kb fit NG');
  await b.close();
})();
