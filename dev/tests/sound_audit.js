// 作業用（dev・main には入れない）: サウンド編集（メニュー）とセットのサウンド（作る画面）をスマホ・PCで撮る（2026-12-29 デザイン点検）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'sound'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const TAG = process.env.TAG || ''; const PROTO = !!process.env.PROTO;
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
// 見える操作・文字の大きさを書き出す
const dump = (sel) => {
  const root = document.querySelector(sel); if (!root) return null;
  const R0 = root.getBoundingClientRect(); const out = [];
  const vis = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  root.querySelectorAll('*').forEach(el => {
    if (!vis(el)) return;
    const ctrl = /^(BUTTON|INPUT|SELECT|LABEL)$/.test(el.tagName);
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('').trim();
    if (!ctrl && !own) return;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    out.push({ tag: el.tagName.toLowerCase(), cls: el.className && el.className.baseVal === undefined ? String(el.className) : '', t: (ctrl ? el.textContent : own).replace(/\s+/g, ' ').trim().slice(0, 40) || el.getAttribute('aria-label') || '', x: Math.round(r.x - R0.x), y: Math.round(r.y - R0.y), w: Math.round(r.width), h: Math.round(r.height), fs: cs.fontSize, fw: cs.fontWeight, c: cs.color, bg: cs.backgroundColor, bl: cs.borderLeftWidth + ' ' + cs.borderTopWidth, sh: cs.boxShadow });
  });
  return { w: Math.round(R0.width), h: Math.round(root.scrollHeight), items: out };
};
const POOL = () => {
  const S = window.App.Sound; if (!S) return;
  S.pool = [
    { id: 'a1', cat: 'shelf', name: '拍手（録音）', data: 'data:audio/mpeg;base64,AAAA', at: 3 },
    { id: 'a2', cat: 'shelf', name: 'オープニングのジングル', data: 'data:audio/mpeg;base64,BBBB', at: 2 },
    { id: 'a3', cat: 'shelf', name: 'ドラムロール', data: 'data:audio/mpeg;base64,CCCC', at: 1 },
  ];
  S.std = Object.assign({}, S.std, { seResult: { v: 'data:audio/mpeg;base64,BBBB', name: 'オープニングのジングル' } });
  document.dispatchEvent(new CustomEvent('qc-sound-pool'));
};
(async () => {
  const b = await chromium.launch();
  const report = {};
  const ctxOf = async (w, h, sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    if (PROTO) await ctx.addInitScript({ path: path.resolve(__dirname, 'sound_proto.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const proto = async (p) => { if (PROTO) { const r = await p.evaluate(() => window.__soundProto ? window.__soundProto() : 'none'); if (r !== 'ok') console.log('proto', r); await p.waitForTimeout(250); } };
  const shot = async (p, name, opts) => { await proto(p); await p.screenshot({ path: `${OUT}/${TAG}${name}.png`, ...(opts || {}) }); };
  for (const [W, H, sp, k] of [[390, 844, true, 'sp'], [1280, 800, false, 'pc']]) {
    // ---- メニューのサウンド編集 ----
    {
      const ctx = await ctxOf(W, H, sp); const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', k, e.message.slice(0, 160)));
      try {
        await p.goto(APP); await p.waitForTimeout(1000);
        await p.evaluate(POOL);
        await p.evaluate(() => { window.App.Ui.showView('sound-library-view'); window.App.SoundLibrary.init(); }); await p.waitForTimeout(600);
        await shot(p, `${k}-lib-scenes`);
        await shot(p, `${k}-lib-scenes-full`, { fullPage: true });
        report[`${k}-lib-scenes`] = await p.evaluate(dump, '#sound-library-view');
        await p.evaluate(() => document.querySelector('#sound-library-body .snd-tab[data-tab="pool"]').click()); await p.waitForTimeout(400);
        await shot(p, `${k}-lib-pool`);
        report[`${k}-lib-pool`] = await p.evaluate(dump, '#sound-library-view');
        await p.evaluate(() => document.querySelector('#sound-library-body .snd-tab[data-tab="scenes"]').click()); await p.waitForTimeout(300);
        await p.evaluate(() => document.querySelector('#sound-library-body [data-scene="seCorrect"]').click()); await p.waitForTimeout(500);
        await shot(p, `${k}-lib-sheet`);
        report[`${k}-lib-sheet`] = await p.evaluate(dump, '#snd-sheet .snd-sheet');
      } catch (e) { console.log('STOP lib', k, e.message.slice(0, 200)); }
      await ctx.close();
    }
    // ---- セットのサウンド（作る画面）----
    for (const type of ['choice', 'free']) {
      const ctx = await ctxOf(W, H, sp); const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', k, type, e.message.slice(0, 160))); p.on('console', m => { if (/^W /.test(m.text())) console.log(m.text()); });
      try {
        await p.goto(APP); await p.waitForTimeout(1000);
        await p.evaluate(POOL);
        await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
        await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(700);
        await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(900);
        if (sp) {
          await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(900);
          await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'fx')); await p.waitForTimeout(900);
          await shot(p, `${k}-${type}-fx`);
          if (type === 'choice') { await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'look')); await p.waitForTimeout(900); await shot(p, `${k}-${type}-look`); await p.evaluate(() => window.App.CreatorMobile.openSheet('design', 'fx')); await p.waitForTimeout(900); }
          await p.evaluate(() => document.querySelector('#cm-sheet .design-subtab-btn[data-tab="sound"]')?.click()); await p.waitForTimeout(600);
          await shot(p, `${k}-${type}-set`);
          report[`${k}-${type}-set`] = await p.evaluate(dump, '#cm-sheet');
          // 1つ変えた後
          await p.evaluate(() => document.querySelector('#cm-sheet [data-snd-rows] [data-scene="seCorrect"]').click()); await p.waitForTimeout(500);
          await shot(p, `${k}-${type}-set-sheet`);
          report[`${k}-${type}-set-sheet`] = await p.evaluate(dump, '#snd-sheet .snd-sheet');
          await p.evaluate(() => { const o = [...document.querySelectorAll('#snd-sheet .snd-opt-main')].find(x => /拍手/.test(x.textContent)); o && o.click(); }); await p.waitForTimeout(600);
          await shot(p, `${k}-${type}-set-changed`);
          await p.evaluate(() => { const s = document.querySelector('#cm-sheet .cm-sheet-body, #cm-sheet [class*="body"]'); if (s) s.scrollTop = 9999; }); await p.waitForTimeout(300);
          await shot(p, `${k}-${type}-set-changed-bottom`);
          report[`${k}-${type}-set-changed`] = await p.evaluate(dump, '#cm-sheet');
        } else {
          await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]')?.click()); await p.waitForTimeout(800);
          await p.evaluate(() => { const btn = document.querySelector('#cp-right .design-subtab-btn[data-tab="sound"]'); if (btn && (!btn.classList.contains('on') || btn.classList.contains('ds-closed'))) btn.click(); }); await p.waitForTimeout(700);
          await shot(p, `${k}-${type}-set-screen`);
          const clip = async (name) => {
            await p.setViewportSize({ width: W, height: 2000 }); await p.waitForTimeout(400);
            const bb = await (await p.$('#cp-right')).boundingBox();
            const hh = await p.evaluate(() => document.getElementById('cp-right').scrollHeight);
            await shot(p, name, { clip: { x: Math.floor(bb.x), y: Math.floor(bb.y), width: Math.ceil(bb.width), height: Math.min(2000 - Math.floor(bb.y), Math.max(H, hh + 20)) } });
            report[name] = await p.evaluate(dump, '#cp-right');
            await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(300);
          };
          await clip(`${k}-${type}-set`);
          await p.evaluate(() => document.querySelector('#cp-right [data-snd-rows] [data-scene="seCorrect"]').click()); await p.waitForTimeout(500);
          await shot(p, `${k}-${type}-set-sheet`);
          report[`${k}-${type}-set-sheet`] = await p.evaluate(dump, '#snd-sheet .snd-sheet');
          await p.evaluate(() => { const o = [...document.querySelectorAll('#snd-sheet .snd-opt-main')].find(x => /拍手/.test(x.textContent)); o && o.click(); }); await p.waitForTimeout(600);
          await clip(`${k}-${type}-set-changed`);
          // ほかの見出しを開いたまま（演出）
          await p.evaluate(() => { const btn = document.querySelector('#cp-right .design-subtab-btn[data-tab="timer"]'); btn && btn.click(); }); await p.waitForTimeout(600);
          await clip(`${k}-${type}-timer`);
        }
      } catch (e) { console.log('STOP set', k, type, e.message.slice(0, 200)); }
      await ctx.close();
    }
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
