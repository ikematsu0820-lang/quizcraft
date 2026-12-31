// 確認用: まとめ作成の下 — 読めた問題を一覧と同じ行で出す。打っても書く欄・行の場所・ボタンが動かず、ボタンが画面の中にある
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const TEXT = { free: '日本の首都は？\n東京\n\n正解の無い問題は？', choice: '首都は？\n大阪\n*東京\n京都\n\n読めない行', card_game: '果物は？\nりんご\n*にんじん\nみかん' };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  for (const [w, h] of [[1280, 800], [390, 844], [375, 667]]) for (const kind of Object.keys(TEXT)) {
    const phone = w < 700;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(k => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`).click(); }, kind); await p.waitForTimeout(500);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g && g.getClientRects().length) g.click(); }); await p.waitForTimeout(800);
    await p.evaluate(m => document.getElementById(m ? 'cm-bulk-btn' : 'cp-bulk-btn').click(), phone); await p.waitForTimeout(600);
    const at = () => p.evaluate(() => ['creator-bulk-input', 'creator-bulk-preview', 'creator-bulk-add-btn'].map(i => { const r = document.getElementById(i).getBoundingClientRect(); return `${Math.round(r.top)}-${Math.round(r.bottom)}`; }).join(' '));
    const before = await at();
    await p.fill('#creator-bulk-input', TEXT[kind]); await p.waitForTimeout(150);
    const after = await at();
    const out = await p.evaluate(() => { const v = document.getElementById('creator-bulk-preview'); return [v.querySelector('.bulk-n').innerText.replace(/\s+/g, ' '), ...[...v.querySelectorAll('.cp-qrow, .cs-card')].map(x => x.innerText.replace(/\s+/g, ' ').trim())].join(' / '); });
    const inside = Number(after.split('-').pop()) <= h;
    if (before !== after) console.log(`ERR ${w} ${kind}: 動いた ${before} → ${after}`);
    if (!inside) console.log(`ERR ${w} ${kind}: ボタンが画面の外 ${after}`);
    if (/プレビュー|認識|問題「/.test(out)) console.log(`ERR ${w} ${kind}: 文が残っている ${out}`);
    res.push(`${w} ${kind}: ${out}`);
    await ctx.close();
  }
  console.log(res.join(' | '));
  await b.close();
})();
