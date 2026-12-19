// 確認用: スマホの入力画面 — 入力欄の中のボタンは画像の印。画像が無ければ押すとすぐ写真を選ぶ（2026-12-19 持ち主 — 前は「…」→メニュー）
//   一問一答の問題文だけは見出しもあるので「…」とメニューのまま。写真は dev/tests/out/img-button.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const kind of ['choice', 'free']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate((k) => document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`)?.click(), kind);
    await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    // 択一は一覧から始まる — 「問題作成」で入力画面へ
    await p.evaluate(() => { const b = [...document.querySelectorAll('#creator-view button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); if (b) b.click(); });
    await p.waitForTimeout(600);
    if (kind === 'choice') await p.screenshot({ path: path.join(OUT, 'img-button.png') });
    const r = await p.evaluate(() => {
      // 写真を選ぶ窓の代わりに、押されたかだけ数える
      const II = window.App.ItemImage; let picks = 0; II.pick = () => { picks++; };
      const ic = (el) => el ? (el.querySelector('svg')?.getAttribute('class') || '').replace('ic ', '') : 'なし';
      const q = document.getElementById('cm-qmore');
      const row = document.querySelector('#creator-form-container .choice-row .row-more');
      const qi = ic(q), ri = ic(row);
      q?.click(); const qPick = picks; const dlgQ = !!document.querySelector('.qd-ov'); document.querySelector('.qd-ov')?.remove();
      row?.click(); const rPick = picks - qPick;
      return `問題文=${qi}${q ? (qPick ? '→写真' : dlgQ ? '→メニュー' : '→?') : ''} 行=${ri}${row ? (rPick ? '→写真' : '→?') : ''}`;
    });
    out.push(`${kind}: ${r}`);
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
