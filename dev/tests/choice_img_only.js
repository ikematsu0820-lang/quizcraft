// 確認用: 画像だけの選択肢（文字なし）を追加しても、画像が消えない（2026-12-19 持ち主 — 前は文字が空の行を捨て、画像も消えた）
//   スマホの作る画面で 択一 → A・B に画像だけ → 正解 A → 追加 → 開き直す。写真は dev/tests/out/choice-img-only.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const DOT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const kind of ['choice', 'sort']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await p.evaluate((k) => document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`)?.click(), kind);
    await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    const r = await p.evaluate(async ([kind, DOT]) => {
      const C = window.App.Creator;
      document.getElementById('question-text').value = kind === 'sort' ? '古い順に' : 'ちいかわコラボは？';
      const sel = kind === 'sort' ? '.sort-row' : '.choice-row';
      const rows = [...document.querySelectorAll(`#creator-form-container ${sel}`)];
      rows.slice(0, 2).forEach(row => { row._img = DOT; });
      if (kind === 'sort') rows.slice(0, 2).forEach((row, i) => { const o = row.querySelector('.sort-order-input'); if (o) o.value = String(2 - i); });
      if (kind === 'sort') rows.slice(2).forEach(row => row.querySelector('.btn-remove-choice, [class^="btn-remove"]')?.click());
      else { const chk = rows[0].querySelector('.choice-correct-chk'); if (chk) chk.checked = true; }
      window.App.ItemImage.decorateAll();
      C.add();
      await new Promise(r => setTimeout(r, 400));
      const q = window.App.Data.createdQuestions[0] || {};
      C.edit(0);
      await new Promise(r => setTimeout(r, 500));
      const back = [...document.querySelectorAll(`#creator-form-container ${sel}`)].map(row => row._img ? '画像' : '-').join(',');
      const miss = window.App.QuizCheck.missing(q).join('・') || 'なし';
      return `${kind}: c=${JSON.stringify(q.c)} 画像=${(q.cImg || []).map(x => x ? '有' : '-').join(',')} 正解=${JSON.stringify(q.correct)} 未完成=${miss} 開き直し=${back}`;
    }, [kind, DOT]);
    out.push(r);
    if (kind === 'choice') await p.screenshot({ path: path.join(OUT, 'choice-img-only.png') });
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
