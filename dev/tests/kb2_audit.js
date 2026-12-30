// 作業用（dev・main には入れない）: スマホの作る画面で、欄を押した時にどの書き方が出るか（浮いた表・キーボードの上の1行・その場）を形式ごとに撮る（2026-12-30）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'kb'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const report = {};
const TYPES = ['free', 'assoc_group', 'choice', 'choice_ox', 'sort', 'num_group', 'panel_quiz', 'panel_nominate', 'card_game', 'rank_pick', 'slideshow'];
const listFields = () => {
  const key = (el) => (el.id ? '#' + el.id : '') + '.' + [...el.classList].filter(c => !/^(on|ed-|hidden)/.test(c)).slice(0, 2).join('.') + '[' + (el.closest('.choice-row, .sort-row, .multi-row, .assoc-row, .pb-row, .pbq-item, .ng-row, #cm-note-row, label, .cs-composer, .cs-card') || {}).className + ']';
  const seen = new Set(); const out = [];
  for (const el of document.querySelectorAll('#creator-view textarea, #creator-view input[type=text], #creator-view input[type=number], #creator-view input:not([type]), #cs-screen textarea, #cs-screen input[type=text], #cs-screen input[type=number]')) {
    const r = el.getBoundingClientRect(); if (r.width < 20 || r.height < 10 || !el.offsetParent) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || +cs.opacity < 0.1) continue;
    const k = key(el).replace(/\d+/g, '');
    if (seen.has(k)) continue; seen.add(k);
    el.dataset.kbi = out.length; out.push({ i: out.length, k, ph: el.placeholder || '', y: Math.round(r.y) });
  }
  return out;
};
const state = () => {
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] : null; };
  const a = document.activeElement;
  const dock = document.getElementById('edit-dock');
  const pop = document.getElementById('cs-pop');
  const np = document.querySelector('.np-wrap, #numpad, .numpad');
  return { vh: innerHeight, active: a ? (a.id ? '#' + a.id : '') + '.' + [...a.classList].slice(0, 2).join('.') : null, activeR: R(a),
    dock: dock && !dock.classList.contains('hidden') ? { r: R(dock), lbl: dock.querySelector('.ed-lbl')?.textContent } : null,
    pop: pop ? { r: R(pop.querySelector('.csp-card')), head: pop.querySelector('.csp-head')?.innerText.replace(/\s+/g, ' ') } : null,
    numpad: np ? R(np) : null, kbClass: ['cs-kb', 'ed-typing', 'qc-kb'].filter(c => document.body.classList.contains(c)),
    composer: R(document.querySelector('#cs-screen .cs-composer')) };
};
(async () => {
  const b = await chromium.launch();
  const [w, h, kh] = [390, 844, 450];
  for (const type of TYPES) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log(`ERR ${type} ${e.message}`));
    try {
      await c.goto(APP); await c.waitForTimeout(800);
      const t = type.replace(/_ox|_nominate/, '');
      await c.evaluate((t) => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t);
      await c.waitForTimeout(900);
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
      await c.waitForTimeout(700);
      if (await c.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'このルールで作成'); if (b) b.click(); return !!b; })) await c.waitForTimeout(900);
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '＋ 問題作成', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
      await c.waitForTimeout(900);
      if (type === 'choice_ox') { await c.evaluate(() => [...document.querySelectorAll('button, [role=radio]')].find(b => b.offsetParent && /まるばつ|〇✕|○×/.test(b.textContent))?.click()); await c.waitForTimeout(700); }
      if (type === 'panel_nominate') { await c.evaluate(() => document.querySelector('#pb-lay-seg [data-lay="list"], #pb-lay-seg [data-lay="board"]')?.click()); await c.waitForTimeout(800); }
      // 解説を開いておく
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && /解説を追加/.test(b.textContent))?.click()); await c.waitForTimeout(500);
      await c.evaluate(() => { document.activeElement?.blur?.(); window.App.EditDock?.close?.(); document.getElementById('cs-pop')?._close?.(); });
      await c.waitForTimeout(500);
      await c.screenshot({ path: `${OUT}/k2-${type}-00.png` });
      const fields = await c.evaluate(listFields);
      report[type] = { fields, taps: [] };
      for (const f of fields.slice(0, 8)) {
        await c.setViewportSize({ width: w, height: h }); await c.waitForTimeout(250);
        const box = await c.evaluate((i) => { const el = document.querySelector(`[data-kbi="${i}"]`); if (!el || !el.offsetParent) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.x + Math.min(r.width / 2, 60), r.y + r.height / 2]; }, f.i);
        if (!box) continue;
        await c.waitForTimeout(250);
        await c.touchscreen.tap(box[0], box[1]); await c.waitForTimeout(700);
        const s0 = await c.evaluate(state);
        await c.setViewportSize({ width: w, height: kh }); await c.waitForTimeout(700);
        const s1 = await c.evaluate(state);
        await c.screenshot({ path: `${OUT}/k2-${type}-${String(f.i + 1).padStart(2, '0')}.png` });
        report[type].taps.push({ f, s0, s1 });
        await c.evaluate(() => { document.activeElement?.blur?.(); window.App.EditDock?.close?.(); const p = document.getElementById('cs-pop'); if (p && p._close) p._close(); document.querySelector('.np-close, .numpad .np-done')?.click(); });
        await c.waitForTimeout(450);
      }
    } catch (e) { console.log('STOP', type, e.message.slice(0, 200)); }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'report2.json'), JSON.stringify(report, null, 1));
  await b.close();
})();
