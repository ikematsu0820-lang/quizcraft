// 作業用（dev・main には入れない）: PCの作る画面の右の設定欄を形式・場面・開閉ごとに撮り、並びを書き出す（2026-12-29 持ち主「右側ごちゃりすぎ」）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'right'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const PROTO = !!process.env.PROTO; const TAG = process.env.TAG || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const CASES = [
  ['free', 'free'], ['choice', 'choice'], ['sort', 'sort'], ['assoc', 'assoc_group'], ['panel', 'panel_quiz'], ['slide', 'slideshow'], ['near', 'num_group'],
];
const SCENES = ['title', 'bridge', 'question', 'answer', 'result'];
// 右の欄の見える物（文字・操作）を、位置・大きさ・入れ子の深さつきで書き出す
const dump = () => {
  const root = document.getElementById('cp-right'); if (!root) return null;
  const R0 = root.getBoundingClientRect();
  const vis = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  const out = []; const boxes = [];
  const walk = (el, depth, boxDepth) => {
    if (!vis(el)) return;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    const isBox = el !== root && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.borderTopWidth !== '0px' || cs.boxShadow !== 'none') && r.width > 40 && r.height > 20;
    const bd = boxDepth + (isBox ? 1 : 0);
    if (isBox && !/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) boxes.push({ d: bd, cls: (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.'), x: Math.round(r.x - R0.x), y: Math.round(r.y - R0.y), w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor });
    const ctrl = /^(BUTTON|INPUT|SELECT|TEXTAREA|LABEL)$/.test(el.tagName);
    const ownText = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('').trim();
    if (ctrl || ownText) out.push({ tag: el.tagName.toLowerCase(), cls: (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.'), t: (ctrl ? el.textContent : ownText).replace(/\s+/g, ' ').trim().slice(0, 40) || el.getAttribute('aria-label') || el.title || el.type || '', x: Math.round(r.x - R0.x), y: Math.round(r.y - R0.y), w: Math.round(r.width), h: Math.round(r.height), fs: cs.fontSize, fw: cs.fontWeight, c: cs.color, bg: cs.backgroundColor, d: depth, bd });
    if (ctrl && el.tagName !== 'LABEL') return;
    [...el.children].forEach(c => walk(c, depth + 1, bd));
  };
  walk(root, 0, 0);
  return { w: Math.round(R0.width), h: Math.round(root.scrollHeight), items: out, boxes };
};
(async () => {
  const b = await chromium.launch();
  const report = {};
  const open = async (p, type, sp) => {
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(700);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(900);
    if (sp) { await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(900); }
    // 問題文と正解を入れておく（見本）
    await p.evaluate(() => { const q = document.getElementById('question-text'); if (q) { q.value = '2月5日、東京都稲城市のよみうりランド内に開園した、ポケモンの施設は何でしょう？'; q.dispatchEvent(new Event('input', { bubbles: true })); } });
    await p.waitForTimeout(300);
  };
  const ctxOf = async (w, h, sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    if (PROTO) await ctx.addInitScript({ path: path.resolve(__dirname, 'right_proto.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const proto = async (p) => { if (PROTO) { const r = await p.evaluate(() => window.__rightProto ? window.__rightProto() : 'none'); if (r !== 'ok') console.log('proto', r); await p.waitForTimeout(250); } };
  // PC
  for (const [W, H] of [[1440, 800], [1280, 800]]) {
    for (const [name, type] of CASES) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      if (W === 1280 && !['free', 'choice', 'panel'].includes(name)) continue;
      const ctx = await ctxOf(W, H, false); const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', name, e.message.slice(0, 120)));
      const pre = `${TAG}${name}-${W}`;
      try {
        await open(p, type, false);
        await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]')?.click()); await p.waitForTimeout(800);
        await proto(p);
        await p.screenshot({ path: `${OUT}/${pre}-screen.png` });
        for (const sc of SCENES) {
          await p.evaluate((sc) => document.querySelector(`#creator-preview-slide-tabs [data-preview-slide="${sc}"]`)?.click(), sc); await p.waitForTimeout(700);
          await proto(p);
          const accs = await p.evaluate(() => [...document.querySelectorAll('#cp-right .design-subtab-btn')].filter(x => x.getClientRects().length).map(x => x.dataset.tab));
          for (const a of accs) {
            if (W === 1280 && sc !== 'question') continue;
            await p.evaluate((a) => { const btn = document.querySelector(`#cp-right .design-subtab-btn[data-tab="${a}"]`); if (!btn) return; if (!btn.classList.contains('on') || btn.classList.contains('ds-closed')) btn.click(); }, a); await p.waitForTimeout(600);
            await proto(p);
            const id = `${pre}-${sc}-${a}`;
            await p.setViewportSize({ width: W, height: 2600 }); await p.waitForTimeout(400);
            const d = await p.evaluate(dump);
            const el = await p.$('#cp-right');
            const bb = await el.boundingBox();
            const hh = Math.min(2600, Math.max(H, Math.ceil((d && d.h) || bb.height) + 20));
            await p.screenshot({ path: `${OUT}/${id}.png`, clip: { x: Math.floor(bb.x), y: Math.floor(bb.y), width: Math.ceil(bb.width), height: Math.min(hh, 2600 - Math.floor(bb.y)) } });
            await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(300);
            if (sc === 'question' && a === 'text') await p.screenshot({ path: `${OUT}/${pre}-screen-text.png` });
            report[id] = { accs, dump: d };
          }
        }
        // ルール
        await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="rules"]')?.click()); await p.waitForTimeout(900);
        await proto(p);
        await p.screenshot({ path: `${OUT}/${pre}-rules-screen.png` });
        await p.setViewportSize({ width: W, height: 2600 }); await p.waitForTimeout(500);
        const d = await p.evaluate(dump); const bb = await (await p.$('#cp-right')).boundingBox();
        await p.screenshot({ path: `${OUT}/${pre}-rules.png`, clip: { x: Math.floor(bb.x), y: Math.floor(bb.y), width: Math.ceil(bb.width), height: Math.min(2600 - Math.floor(bb.y), Math.max(H, d.h + 20)) } });
        report[`${pre}-rules`] = { dump: d };
      } catch (e) { console.log('STOP', pre, e.message.slice(0, 200)); }
      await ctx.close();
    }
  }
  // スマホのデザインのシート（比べる用）
  for (const [name, type] of [['free', 'free'], ['choice', 'choice']]) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    for (const sub of ['look', 'reveal', 'fx']) {
      const ctx = await ctxOf(390, 844, true); const p = await ctx.newPage();
      try {
        await open(p, type, true);
        await p.evaluate((sub) => window.App.CreatorMobile.openSheet('design', sub), sub); await p.waitForTimeout(1000);
        await proto(p);
        await p.screenshot({ path: `${OUT}/${TAG}${name}-sp-${sub}.png` });
        const tabs = await p.evaluate(() => [...document.querySelectorAll('#cm-sheet .design-subtab-btn')].filter(x => x.getClientRects().length).map(x => x.dataset.tab));
        for (const t of tabs) {
          await p.evaluate((t) => document.querySelector(`#cm-sheet .design-subtab-btn[data-tab="${t}"]`)?.click(), t); await p.waitForTimeout(600);
          await p.screenshot({ path: `${OUT}/${TAG}${name}-sp-${sub}-${t}.png` });
        }
      } catch (e) { console.log('STOP sp', name, sub, e.message.slice(0, 200)); }
      await ctx.close();
    }
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
