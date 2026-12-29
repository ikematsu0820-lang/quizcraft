// 作業用（dev・main には入れない）: PCの作る画面の並び（全形式）を撮る — プレビューを小さくする前と後
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'pv'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const TAG = process.env.TAG || '';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const TYPES = ['free', 'assoc_group', 'choice', 'sort', 'num_group', 'panel_quiz', 'card_game', 'rank_pick', 'slideshow'];
(async () => {
  const b = await chromium.launch();
  const ctxOf = async (w, h, sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const open = async (p, type, sp) => {
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(800);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(1000);
    if (sp) { await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(900); }
    await p.evaluate(() => {
      const q = document.getElementById('question-text');
      if (q) { q.value = '2月5日、東京都稲城市のよみうりランド内に開園した、ポケモンの施設は何でしょう？'; q.dispatchEvent(new Event('input', { bubbles: true })); }
      const ins = [...document.querySelectorAll('#creator-form-container textarea, #creator-form-container input[type="text"]')].filter(x => x.getClientRects().length && !x.value).slice(0, 4);
      ['ポケパーク カントー', 'ポケモンセンター', 'ポケモンワールド', 'ピカチュウランド'].forEach((v, i) => { if (ins[i]) { ins[i].value = v; ins[i].dispatchEvent(new Event('input', { bubbles: true })); } });
    });
    await p.waitForTimeout(500);
  };
  const info = {};
  for (const [W, H] of [[1280, 800], [1920, 1080]]) {
    for (const type of TYPES) {
      const ctx = await ctxOf(W, H, false); const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', type, W, e.message.slice(0, 160)));
      const pre = `${TAG}${type}-${W}`;
      try {
        await open(p, type, false);
        await p.screenshot({ path: `${OUT}/${pre}-rules.png` });
        await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]')?.click()); await p.waitForTimeout(800);
        await p.screenshot({ path: `${OUT}/${pre}-design.png` });
        info[pre] = await p.evaluate(() => {
          const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
          return { center: r('#cp-center'), q: r('#creator-monitor-q-area'), form: r('#creator-form-container'), thumb: r('#cp-thumb'), cls: document.getElementById('creator-view').className };
        });
        // 大きく見る（あれば）
        const hasThumb = await p.evaluate(() => { const t = document.getElementById('cp-thumb'); if (t && t.getClientRects().length) { t.click(); return true; } return false; });
        if (hasThumb) {
          await p.waitForTimeout(900);
          await p.screenshot({ path: `${OUT}/${pre}-big.png` });
          await p.keyboard.press('Escape'); await p.waitForTimeout(500);
          await p.screenshot({ path: `${OUT}/${pre}-closed.png` });
        }
      } catch (e) { console.log('STOP', pre, e.message.slice(0, 200)); }
      await ctx.close();
    }
  }
  for (const type of ['free', 'choice', 'panel_quiz']) {
    const ctx = await ctxOf(390, 844, true); const p = await ctx.newPage();
    try { await open(p, type, true); await p.screenshot({ path: `${OUT}/${TAG}${type}-sp390.png` }); } catch (e) { console.log('STOP sp', type, e.message.slice(0, 200)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}info.json`, JSON.stringify(info, null, 1));
  console.log(JSON.stringify(info));
  await b.close();
})();
