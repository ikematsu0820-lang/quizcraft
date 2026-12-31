// 作業用（dev・main には入れない）: 右のデザイン・ルールの欄を全形式で撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'style'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PROTO = path.resolve(__dirname, 'style_proto.js');
const LOOKS = (process.env.LOOKS || 'now').split(',');
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const SPS = (process.env.SPS === undefined ? 'free,choice,card_game,panel_quiz' : process.env.SPS).split(',').filter(Boolean);
const TYPES = ['free', 'assoc_group', 'choice', 'sort', 'num_group', 'panel_quiz', 'panel_genre', 'panel_many', 'card_game', 'card_sum', 'rank_pick', 'rank_rl', 'rank_hb', 'slideshow', 'slide_flow'].filter(t => !ONLY.length || ONLY.includes(t));
const dump = (sel) => {
  const root = document.querySelector(sel); if (!root) return null;
  const R0 = root.getBoundingClientRect(); const out = [];
  const vis = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  root.querySelectorAll('*').forEach(el => {
    if (!vis(el)) return; const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const own = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join('').trim();
    const ctl = /^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || /rp-num-box|rp-seg|ds-seg/.test(el.className);
    if (!own && !ctl) return;
    out.push([el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + '.' + String(el.className).split(' ').join('.'), (own || el.getAttribute('aria-label') || '').slice(0, 24), Math.round(r.x - R0.x), Math.round(r.y - R0.y), Math.round(r.width), Math.round(r.height), cs.fontSize, cs.fontWeight, cs.color, cs.backgroundColor, cs.borderRadius]);
  });
  return { w: Math.round(R0.width), h: root.scrollHeight, items: out };
};
(async () => {
  const b = await chromium.launch(); const report = {};
  const ctxOf = async (sp) => {
    const ctx = await b.newContext(sp ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 800 }, deviceScaleFactor: 2 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    if (fs.existsSync(PROTO)) await ctx.addInitScript({ path: PROTO });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    return ctx;
  };
  const open = async (p, type) => {
    await p.goto(APP); await p.waitForTimeout(900);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }); await p.waitForTimeout(300);
    await p.evaluate(t => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  };
  const job = async (look, type, sp) => {
    const ctx = await ctxOf(sp); const p = await ctx.newPage(); const id = `${look}-${sp ? 'sp-' : ''}${type}`;
    p.on('pageerror', e => console.log('ERR', id, e.message.slice(0, 160)));
    const pr = async () => { if (look !== 'now') { const r = await p.evaluate(l => window.__proto ? window.__proto(l) : 'none', look); if (r !== 'ok') console.log('proto', id, r); await p.waitForTimeout(250); } };
    try {
      await open(p, type);
      if (sp) {
        await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(700);
        await p.evaluate(() => App.CreatorMobile.openSheet('rules')); await p.waitForTimeout(900); await pr();
        await p.screenshot({ path: `${OUT}/${id}-rules.png` }); report[id + '-rules'] = await p.evaluate(dump, '#cm-sheet');
        await p.evaluate(() => App.CreatorMobile.closeSheet && App.CreatorMobile.closeSheet()); await p.waitForTimeout(500);
        await p.evaluate(() => App.CreatorMobile.openSheet('design', 'look')); await p.waitForTimeout(900);
        const tabs = await p.evaluate(() => [...document.querySelectorAll('#cm-sheet .design-subtab-btn')].filter(x => x.getClientRects().length).map(x => x.dataset.tab));
        for (const t of tabs) { await p.evaluate(t => document.querySelector(`#cm-sheet .design-subtab-btn[data-tab="${t}"]`).click(), t); await p.waitForTimeout(400); await pr(); await p.screenshot({ path: `${OUT}/${id}-design-${t}.png` }); }
      } else {
        await p.evaluate(() => { const q = document.getElementById('question-text'); if (q && q.getClientRects().length) { q.value = '1964年の東京五輪に合わせて開業した新幹線は？'; q.dispatchEvent(new Event('input', { bubbles: true })); } });
        await p.waitForTimeout(400);
        const tall = async (name) => {
          await p.setViewportSize({ width: 1440, height: 2000 }); await p.waitForTimeout(300);
          const d = await p.evaluate(dump, '#cp-right'); report[`${id}-${name}`] = d;
          const bot = await p.evaluate(() => { const r = document.querySelector('#cp-right').getBoundingClientRect(); let m = 0; document.querySelectorAll('#cp-right *').forEach(e => { const q = e.getBoundingClientRect(); if (q.width && q.height && e.children.length === 0) m = Math.max(m, q.bottom); }); return { x: r.x, y: r.y, w: r.width, m }; });
          await p.screenshot({ path: `${OUT}/${id}-${name}.png`, clip: { x: bot.x, y: bot.y, width: bot.w, height: Math.min(2000 - bot.y, bot.m - bot.y + 24) } });
          await p.setViewportSize({ width: 1440, height: 800 }); await p.waitForTimeout(150);
        };
        await p.evaluate(() => { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (!t.classList.contains('cp-tab-on')) t.click(); }); await p.waitForTimeout(500); await pr();
        await p.screenshot({ path: `${OUT}/${id}-rules-screen.png` });
        await p.evaluate(() => [...document.querySelectorAll('#cp-right .rp-sec-head')].filter(h => h.getClientRects().length && h.getAttribute('aria-expanded') === 'false').forEach(h => h.click())); await p.waitForTimeout(200); await p.screenshot({ path: `${OUT}/${id}-rules-open.png` }); await tall('rules');
        if (type === 'card_game' || type === 'free') fs.writeFileSync(`${OUT}/${id}-rules.html`, await p.evaluate(() => document.querySelector('#cp-right').outerHTML));
        await p.evaluate(() => document.querySelector('.cp-tab[data-cp-panel="design"]').click()); await p.waitForTimeout(600); await pr();
        await p.screenshot({ path: `${OUT}/${id}-design-screen.png` });
        const accs = await p.evaluate(() => [...document.querySelectorAll('#cp-right .design-subtab-btn')].filter(x => x.getClientRects().length).map(x => x.dataset.tab));
        for (const a of accs) {
          await p.evaluate(a => { const x = document.querySelector(`#cp-right .design-subtab-btn[data-tab="${a}"]`); if (!x.classList.contains('on') || x.classList.contains('ds-closed')) x.click(); }, a); await p.waitForTimeout(400); await pr();
          if (a === 'text') await p.screenshot({ path: `${OUT}/${id}-design-text-screen.png` });
          await tall('design-' + a);
          if (type === 'card_game') fs.writeFileSync(`${OUT}/${id}-design-${a}.html`, await p.evaluate(() => document.querySelector('#cp-right').outerHTML));
        }
      }
    } catch (e) { console.log('STOP', id, e.message.slice(0, 200)); }
    await ctx.close();
  };
  // APP_375: パネルの司会者の画面は design_sizes が撮る
  const jobs = []; for (const l of LOOKS) { TYPES.forEach(t => jobs.push([l, t, false])); SPS.forEach(t => jobs.push([l, t, true])); }
  await Promise.all([0, 1, 2, 3, 4, 5].map(async () => { while (jobs.length) await job(...jobs.shift()); }));
  fs.writeFileSync(`${OUT}/report-${LOOKS.join('_')}.json`, JSON.stringify(report)); console.log('done', Object.keys(report).length); await b.close();
})();
