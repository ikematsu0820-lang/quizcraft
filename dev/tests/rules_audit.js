// 作業用（dev・main には入れない）: 作る画面のルール設定を形式ごとに撮り、並びを文字で書き出す（2026-12-28 持ち主「問題作成のルールの矛盾をなくしたい」）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'rules'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const PROTO = !!process.env.PROTO; const TAG = process.env.TAG || '';
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
// [名前, 形式のカード, 書く画面の上で押す物（順に）]
const CASES = [
  ['free', 'free', []],
  ['assoc', 'assoc_group', []],
  ['choice', 'choice', []],
  ['sort', 'sort', []],
  ['near', 'num_group', []],
  ['panel0', 'panel_quiz', ['#pb-step-seg [data-q="0"]']],
  ['panel1', 'panel_quiz', ['#pb-step-seg [data-q="1"]']],
  ['panel1board', 'panel_quiz', ['#pb-step-seg [data-q="1"]', '#pb-lay-seg [data-lay="board"]']],
  ['panelsay', 'panel_quiz', ['#pb-step-seg [data-q="say"]']],
  ['panellist', 'panel_quiz', ['#pb-step-seg [data-q="say"]', '#pb-lay-seg [data-lay="list"]']],
  ['carddobon', 'card_game', ['#card-style-tabs .seg-ctl button:nth-child(1)']],
  ['cardcount', 'card_game', ['#card-style-tabs .seg-ctl button:nth-child(2)']],
  ['rankbet', 'rank_pick', ['#rank-style-tabs [data-style="bet"]']],
  ['rankrl', 'rank_pick', ['#rank-style-tabs [data-style="rl"]']],
  ['rankhb', 'rank_pick', ['#rank-style-tabs [data-style="hb"]']],
  ['slide1', 'slideshow', ['#slide-kind-tabs .seg-ctl button:nth-child(1)']],
  ['slide2', 'slideshow', ['#slide-kind-tabs .seg-ctl button:nth-child(2)']],
];
const outline = () => {
  const vis = (el) => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const res = { top: [], rules: [] };
  // 書く画面の上の切り替え・札
  document.querySelectorAll('#pb-style-tabs, #card-style-tabs, #rank-style-tabs, #slide-kind-tabs, #multi-mode-seg, .cm-rule-chip, #creator-rule-chip, .creator-rule-chip').forEach(el => { if (vis(el)) res.top.push(txt(el).slice(0, 200)); });
  const root = document.getElementById('creator-inline-rules');
  if (!root) return res;
  const bar = document.getElementById('creator-rules-subtabs');
  if (bar && vis(bar)) res.bar = [...bar.querySelectorAll('button')].map(txt);
  const walk = (el) => {
    if (!vis(el)) return;
    if (el.matches('.rp-sec-head')) { res.rules.push('## ' + txt(el)); return; }
    if (el.matches('.rp-head, .cfg-row-head:not(.rp-row *)')) { res.rules.push('### ' + txt(el)); return; }
    if (el.matches('.rp-row')) {
      const lab = txt(el.querySelector(':scope > .rp-row-label'));
      const body = el.querySelector(':scope > .rp-row-body') || el;
      const tiles = [...body.querySelectorAll('.rp-tile')];
      let v = '';
      if (tiles.length) v = tiles.map(t => (t.classList.contains('on') ? '[' : '') + txt(t.querySelector('.rp-tile-label') || t) + (t.classList.contains('on') ? ']' : '') + (t.disabled ? '(×)' : '')).join(' / ');
      const sel = body.querySelector('select'); if (!tiles.length && sel) v = [...sel.options].map(o => (o.selected ? '[' + o.text + ']' : o.text)).join(' / ');
      const segs = [...body.querySelectorAll('.seg-ctl button, .cm-seg button')]; if (!v && segs.length) v = segs.map(b => (b.classList.contains('on') || b.getAttribute('aria-checked') === 'true' ? '[' + txt(b) + ']' : txt(b))).join(' / ');
      const nums = [...body.querySelectorAll('input[type=number]')]; if (!v && nums.length) v = nums.map(n => (n.value || '(' + (n.placeholder || '') + ')') + ' ' + txt(n.closest('.rp-num')?.querySelector('.rp-num-unit'))).join(' , ');
      const chk = body.querySelector('input[type=checkbox]'); if (!v && chk) v = chk.checked ? 'オン' : 'オフ';
      res.rules.push(`- ${lab}: ${v || txt(body).slice(0, 80)}`);
      return;
    }
    if (el.matches('.rp-check, label.cfg-switch, label.toggle')) { const c = el.querySelector('input'); res.rules.push(`- (スイッチ) ${txt(el)}: ${c && c.checked ? 'オン' : 'オフ'}`); return; }
    if (el.matches('.rp-result, .rule-adv-note, p')) { const t = txt(el); if (t) res.rules.push('  > ' + t.slice(0, 120)); return; }
    if (el.matches('select')) { res.rules.push('- (選ぶ) ' + [...el.options].map(o => (o.selected ? '[' + o.text + ']' : o.text)).join(' / ')); return; }
    if (el.matches('button') && !el.closest('#creator-rules-subtabs')) { res.rules.push('- (ボタン) ' + txt(el)); return; }
    if (el.matches('input[type=number]')) { res.rules.push('- (数) ' + (el.value || el.placeholder)); return; }
    [...el.children].forEach(walk);
  };
  [...root.children].forEach(walk);
  return res;
};
(async () => {
  const b = await chromium.launch();
  const report = {};
  for (const [w, h, dev] of [[390, 844, 'sp'], [1280, 800, 'pc']]) {
    for (const [name, type, clicks] of CASES) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      const ctx = await b.newContext(w < 768 ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true } : { viewport: { width: w, height: h } });
      await ctx.addInitScript({ path: FAKEFB });
      if (PROTO) await ctx.addInitScript({ path: path.resolve(__dirname, 'rules_proto.js') });
      const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', name, dev, e.message.slice(0, 120)));
      await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      const id = `${TAG}${name}-${dev}`;
      try {
        await p.goto(APP); await p.waitForTimeout(900);
        await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(400);
        if (name === 'free') { if (PROTO) await p.addStyleTag({ content: '.type-select-card .ts-desc{display:none} #select-type-view .ts-grid:not(.ts-games) > .type-select-card:last-child:nth-child(odd){grid-column:1 / -1}' }); await p.screenshot({ path: `${OUT}/${TAG}type-${dev}.png`, fullPage: true }); }
        await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(700);
        await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(900);
        if (w < 768) { await p.evaluate(() => { const n = document.getElementById('cm-bar-new') || document.getElementById('cm-add-btn'); if (n && n.getClientRects().length) n.click(); }); await p.waitForTimeout(900); }
        for (const c of clicks) { await p.evaluate((c) => { const el = [...document.querySelectorAll(c)].find(x => x.getClientRects().length) || document.querySelector(c); if (el) el.click(); }, c); await p.waitForTimeout(700); }
        if (PROTO && w >= 768 && name === 'panellist') console.log('listTop', await p.evaluate(() => window.__protoListTop()));
        await p.waitForTimeout(300);
        await p.screenshot({ path: `${OUT}/${id}-0write.png` });
        const top = await p.evaluate(outline);
        await p.evaluate((sp) => {
          const M = window.App.CreatorMobile;
          if (sp && M && M.openSheet) M.openSheet('rules');
          else { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (t) t.click(); }
        }, w < 768); await p.waitForTimeout(1000);
        const proto = async () => { if (PROTO) { const r = await p.evaluate(() => { const x = document.getElementById('creator-inline-rules'); return x && x.dataset.proto ? 'kept' : window.__rulesProto(); }); console.log('proto', id, r); await p.waitForTimeout(300); } };
        await proto();
        await p.screenshot({ path: `${OUT}/${id}-1rules.png` });
        report[id] = Object.assign(await p.evaluate(outline), { write: top.top });
        // 縦に長くして全部を1枚に
        await p.setViewportSize({ width: w, height: 3600 }); await p.waitForTimeout(900);
        await proto();
        const hgt = await p.evaluate(() => { const r = document.getElementById('creator-inline-rules'); if (!r) return 3600; let m = 0; r.querySelectorAll('*').forEach(e => { const b = e.getBoundingClientRect(); if (b.height && b.bottom > m) m = b.bottom; }); return Math.min(3600, Math.ceil(m + 40)); });
        await p.screenshot({ path: `${OUT}/${id}-2all.png`, clip: { x: 0, y: 0, width: w, height: Math.max(h, hgt) } });
      } catch (e) { console.log('STOP', id, e.message.slice(0, 160)); report[id] = report[id] || { err: e.message.slice(0, 160) }; }
      await ctx.close();
    }
  }
  fs.writeFileSync(`${OUT}/${TAG}outline.json`, JSON.stringify(report, null, 1));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
