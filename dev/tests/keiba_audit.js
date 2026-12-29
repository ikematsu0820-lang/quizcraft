// 作業用（dev・main には入れない）: 競馬（予想）の作る画面を、ほかの形式の作る画面と並べて撮る（2026-12-29 持ち主「けいばの問題作成画面が、他の問題形式と異なりすぎる」）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'keiba'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const PROTO = !!process.env.PROTO; const TAG = process.env.TAG || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const HORSES = ['イクイノックス', 'ドウデュース', 'リバティアイランド', 'ジャスティンパレス', 'スターズオンアース', 'タイトルホルダー', 'シャフリヤール', 'ダノンベルーガ', 'ヴェラアズール'];
const CASES = [
  ['free', 'free'], ['choice', 'choice'], ['sort', 'sort'], ['near', 'num_group'], ['panel', 'panel_quiz'], ['card', 'card_game'],
  ['keiba', 'rank_pick', 'bet'], ['keiba3', 'rank_pick', 'bet3'], ['rl', 'rank_pick', 'rl'], ['hb', 'rank_pick', 'hb'],
];
// 書く所（右の設定欄を除く）の見える物を書き出す
const dump = (sel) => {
  const root = document.querySelector(sel); if (!root) return null;
  const R0 = root.getBoundingClientRect();
  const vis = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden' && getComputedStyle(el).display !== 'none';
  const out = [];
  const walk = (el, depth) => {
    if (!vis(el)) return;
    if (el.id === 'cp-right' || el.id === 'cm-sheet') return;
    const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
    const ctrl = /^(BUTTON|INPUT|SELECT|TEXTAREA|LABEL)$/.test(el.tagName);
    const ownText = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('').trim();
    if (ctrl || ownText) out.push({ tag: el.tagName.toLowerCase(), cls: (el.id ? '#' + el.id : '') + '.' + [...el.classList].join('.'), t: (ctrl ? (el.value && el.tagName !== 'BUTTON' ? el.value : el.textContent) : ownText).replace(/\s+/g, ' ').trim().slice(0, 40) || el.getAttribute('aria-label') || el.placeholder || el.type || '', x: Math.round(r.x - R0.x), y: Math.round(r.y - R0.y), w: Math.round(r.width), h: Math.round(r.height), fs: cs.fontSize, fw: cs.fontWeight, c: cs.color, bg: cs.backgroundColor, bl: cs.borderLeftWidth + ' ' + cs.borderTopWidth, sh: cs.boxShadow === 'none' ? '' : cs.boxShadow.slice(0, 40), d: depth });
    if (ctrl && el.tagName !== 'LABEL') return;
    [...el.children].forEach(c => walk(c, depth + 1));
  };
  walk(root, 0);
  return { w: Math.round(R0.width), h: Math.round(root.scrollHeight), items: out };
};
(async () => {
  const b = await chromium.launch();
  const report = {};
  const ctxOf = async (w, h, sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await ctx.addInitScript({ path: FAKEFB });
    if (PROTO) await ctx.addInitScript({ path: path.resolve(__dirname, 'keiba_proto.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const proto = async (p) => { if (PROTO) { const r = await p.evaluate(() => window.__keibaProto ? window.__keibaProto() : 'none'); if (r !== 'ok') console.log('proto', r); await p.waitForTimeout(300); } };
  const open = async (p, type, mode, sp) => {
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(700);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(900);
    if (sp) { await p.evaluate(() => { const v = (e) => e && e.getClientRects().length; const cs = [...document.querySelectorAll('#cs-screen .cs-new:not(.cs-send)')].find(v); if (cs) { cs.click(); return; } const n = document.getElementById('cm-bar-new'); if (v(n)) n.click(); else document.getElementById('cm-add-btn')?.click(); }); await p.waitForTimeout(1200); }
    await p.evaluate(() => { const q = document.getElementById('question-text'); if (q) { q.value = '2026年 日本ダービー、1着から3着は？'; q.dispatchEvent(new Event('input', { bubbles: true })); } });
    if (mode === 'rl' || mode === 'hb') { await p.evaluate((m) => document.querySelector(`#rank-style-tabs [data-style="${m}"]`)?.click(), mode); await p.waitForTimeout(600); }
    if (mode === 'bet' || mode === 'bet3') {
      for (let i = 0; i < 12; i++) {
        const n = await p.evaluate(() => document.querySelectorAll('#creator-choices-list .sort-text-input').length);
        if (n >= HORSES.length) break;
        await p.evaluate(() => document.getElementById('sort-add-btn')?.click()); await p.waitForTimeout(150);
      }
      await p.evaluate((H) => { [...document.querySelectorAll('#creator-choices-list .sort-text-input')].forEach((el, i) => { if (H[i]) { el.value = H[i]; el.dispatchEvent(new Event('input', { bubbles: true })); } }); }, HORSES);
      await p.waitForTimeout(400);
      for (const i of [1, 0, 4]) { await p.evaluate((i) => document.querySelectorAll('#creator-choices-list .sort-rank-box')[i]?.click(), i); await p.waitForTimeout(150); }
      if (mode === 'bet3') { for (const k of ['tan', 'fuku', 'umaren', 'wide', 'umatan', 'trio']) { await p.evaluate((k) => document.querySelector(`#rank-bet-pick [data-bet="${k}"]`)?.click(), k); await p.waitForTimeout(150); } }
      await p.waitForTimeout(500);
    }
    if (type === 'sort') {
      await p.evaluate(() => { [...document.querySelectorAll('#creator-choices-list .sort-text-input')].forEach((el, i) => { el.value = ['春', '夏', '秋', '冬'][i] || ''; el.dispatchEvent(new Event('input', { bubbles: true })); }); });
    }
    await p.waitForTimeout(400);
  };
  // スマホ 390×844: 書く画面（全体）とルールのシート
  for (const [name, type, mode] of CASES) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const ctx = await ctxOf(390, 844, true); const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR sp', name, e.message.slice(0, 160)));
    const pre = `${TAG}${name}-sp`;
    try {
      await open(p, type, mode, true); await proto(p);
      await p.screenshot({ path: `${OUT}/${pre}-top.png` });
      const H = await p.evaluate(() => { const s = document.scrollingElement; const c = [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; return Math.max(s.scrollHeight, c ? c.scrollHeight + 200 : 0); });
      await p.setViewportSize({ width: 390, height: Math.min(2600, Math.max(844, H)) }); await p.waitForTimeout(500); await proto(p);
      await p.screenshot({ path: `${OUT}/${pre}-full.png` });
      report[`${pre}-write`] = await p.evaluate(dump, document.querySelector('#cs-screen') ? '#cs-screen' : '#creator-view');
      await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(400);
      await p.evaluate(() => window.App.CreatorMobile && window.App.CreatorMobile.openSheet('rules')); await p.waitForTimeout(1000); await proto(p);
      await p.screenshot({ path: `${OUT}/${pre}-rules.png` });
      const sh = await p.evaluate(() => { const s = document.querySelector('#cm-sheet .cm-sheet-body, #cm-sheet [class*="body"], #cm-sheet'); return s ? s.scrollHeight : 0; });
      await p.setViewportSize({ width: 390, height: Math.min(2600, Math.max(844, sh + 300)) }); await p.waitForTimeout(500);
      await p.screenshot({ path: `${OUT}/${pre}-rules-full.png` });
      report[`${pre}-rules`] = await p.evaluate(dump, '#cm-sheet');
    } catch (e) { console.log('STOP', pre, e.message.slice(0, 200)); }
    await ctx.close();
  }
  // PC 1280×800: 書く画面とルール（右の欄）
  for (const [name, type, mode] of CASES) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const ctx = await ctxOf(1280, 800, false); const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR pc', name, e.message.slice(0, 160)));
    const pre = `${TAG}${name}-pc`;
    try {
      await open(p, type, mode, false); await proto(p);
      await p.screenshot({ path: `${OUT}/${pre}-screen.png` });
      report[`${pre}-write`] = await p.evaluate(dump, '#creator-view');
      await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="rules"]')?.click()); await p.waitForTimeout(900); await proto(p);
      await p.screenshot({ path: `${OUT}/${pre}-rules-screen.png` });
      await p.setViewportSize({ width: 1280, height: 2600 }); await p.waitForTimeout(500);
      const bb = await (await p.$('#cp-right')).boundingBox();
      const hh = await p.evaluate(() => document.getElementById('cp-right').scrollHeight);
      await p.screenshot({ path: `${OUT}/${pre}-rules.png`, clip: { x: Math.floor(bb.x), y: Math.floor(bb.y), width: Math.ceil(bb.width), height: Math.min(2600 - Math.floor(bb.y), Math.max(800, hh + 20)) } });
      report[`${pre}-rules`] = await p.evaluate(dump, '#cp-right');
      await p.setViewportSize({ width: 1280, height: 800 }); await p.waitForTimeout(300);
      // 書く所を下まで（PC は中央の列が流れる）
      const cH = await p.evaluate(() => { const c = [...document.querySelectorAll('#creator-view *')].filter(e => e.scrollHeight > e.clientHeight + 20 && /auto|scroll/.test(getComputedStyle(e).overflowY) && !e.closest('#cp-right')).sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; return c ? c.scrollHeight : 0; });
      if (cH > 760) { await p.setViewportSize({ width: 1280, height: Math.min(2600, cH + 120) }); await p.waitForTimeout(500); await p.screenshot({ path: `${OUT}/${pre}-screen-full.png` }); }
    } catch (e) { console.log('STOP', pre, e.message.slice(0, 200)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
