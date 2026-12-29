// 作業用（dev・main には入れない）: ヒット＆ブローと並べ替えの作る画面を撮って比べる（2026-12-29 持ち主「並べ替えと全然UI違う」）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'hb'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const TAG = process.env.TAG || '';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ITEMS = ['映画ドラえもん 新・のび太の海底鬼岩城', '映画クレヨンしんちゃん 奇々怪々！オラの妖怪バケ〜ション', 'トイ・ストーリー5', 'ミニオンズ&モンスターズ', 'オデュッセイア', 'ザ・スーパーマリオギャラクシー・ムービー'];
const SHORT = ['あ', 'z', 'd', ''];
const dump = () => {
  const list = document.getElementById('creator-choices-list'); if (!list) return null;
  const cs = getComputedStyle(list);
  const rows = [...list.querySelectorAll('.sort-row')].map(r => {
    const R = r.getBoundingClientRect(); const box = r.querySelector('.sort-rank-box'); const B = box && box.getBoundingClientRect(); const bs = box && getComputedStyle(box);
    const kids = [...r.querySelectorAll('button, textarea, .row-label, img')].filter(e => e.getClientRects().length).map(e => (e.className || e.tagName).toString().split(' ')[0] + ':' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height) + (getComputedStyle(e).opacity !== '1' ? '(op' + getComputedStyle(e).opacity + ')' : ''));
    return { x: Math.round(R.x), y: Math.round(R.y), w: Math.round(R.width), h: Math.round(R.height), box: B ? `${Math.round(B.width)}x${Math.round(B.height)} r${bs.borderRadius}` : null, kids };
  });
  const tx = (s) => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length).map(e => e.textContent.trim().replace(/\s+/g, ' ')).join(' | ');
  return { disp: cs.display, cols: cs.gridTemplateColumns, h: Math.round(list.getBoundingClientRect().height), rows, hint: tx('#creator-view .cr-outside-hint'), add: tx('#sort-add-btn'), reset: tx('#btn-reset-sort-ranks'), cv: document.getElementById('creator-view').className, sec: tx('.cm-sec-label, .cp-sec-head') };
};
(async () => {
  const b = await chromium.launch();
  const report = {};
  const ctxOf = async (w, h, sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const CASES = [];
  for (const kind of ['sort', 'hb']) for (const grid of ['none', 'g32']) for (const dev of ['pc', 'sp']) CASES.push({ kind, grid, dev });
  for (const cs of CASES) {
    const sp = cs.dev === 'sp';
    const ctx = await ctxOf(sp ? 390 : 1280, sp ? 844 : 800, sp); const p = await ctx.newPage();
    const id = `${TAG}${cs.kind}-${cs.grid}-${cs.dev}`;
    p.on('pageerror', e => console.log('ERR', id, e.message.slice(0, 160)));
    try {
      await p.goto(APP); await p.waitForTimeout(900);
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
      await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), cs.kind === 'hb' ? 'rank_pick' : 'sort'); await p.waitForTimeout(700);
      await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(900);
      await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(500);
      if (sp) { await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(900); }
      if (cs.kind === 'hb') { await p.evaluate(() => document.querySelector('#rank-style-tabs [data-style="hb"]')?.click()); await p.waitForTimeout(500); }
      if (cs.grid === 'g32') await p.evaluate(() => { Object.assign(window.App.Data.currentDesign, { gridRows: '3', gridCols: '2' }); window.App.Creator.applyDesignToPreview(); });
      const items = cs.kind === 'hb' ? ITEMS : ITEMS.slice(0, 4);
      await p.evaluate(({ items, hb }) => {
        const q = document.getElementById('question-text'); q.value = hb ? '2026年 週末動員ランキング1位獲得回数（全51週）' : '古い順に'; q.dispatchEvent(new Event('input', { bubbles: true }));
        const list = document.getElementById('creator-choices-list');
        while (list.querySelectorAll('.sort-row').length < items.length) window.App.Creator.addSortInput(list);
        items.forEach((t, i) => { const ta = list.querySelectorAll('.sort-text-input')[i]; ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); });
        (hb ? [0, 5, 2] : [1, 0]).forEach(i => list.querySelectorAll('.sort-rank-box')[i].click());
      }, { items, hb: cs.kind === 'hb' });
      await p.waitForTimeout(500);
      if (sp) {
        await p.screenshot({ path: `${OUT}/${id}-edit.png` });
        report[`${id}-edit`] = await p.evaluate(dump);
      } else {
        for (const tab of ['rules', 'design']) {
          await p.evaluate((t) => document.querySelector(`.cp-tab[data-cp-panel="${t}"]`)?.click(), tab); await p.waitForTimeout(900);
          await p.screenshot({ path: `${OUT}/${id}-${tab}.png` });
          report[`${id}-${tab}`] = await p.evaluate(dump);
        }
      }
    } catch (e) { console.log('STOP', id, e.message.slice(0, 200)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report, null, 1));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
