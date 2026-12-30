// 作業用: キーボードを本物に近くまねる（画面の高さはそのまま、visualViewport だけ縮め、下に灰色のキーボードを描く）
//   形式ごとに、欄を押してキーボードが出た時、何がキーボードの上に乗るかを撮る（2026-12-30）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'kb'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const FAKEVV = () => {
  let kb = 0; const vv = new EventTarget();
  Object.defineProperties(vv, { height: { get: () => innerHeight - kb }, width: { get: () => innerWidth }, offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, pageTop: { get: () => scrollY }, pageLeft: { get: () => 0 }, scale: { get: () => 1 } });
  Object.defineProperty(window, 'visualViewport', { get: () => vv, configurable: true });
  window.__kb = (h) => {
    kb = h; vv.dispatchEvent(new Event('resize'));
    let o = document.getElementById('__kbo');
    if (!o) { o = document.createElement('div'); o.id = '__kbo'; o.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;background:linear-gradient(#8e8e93 0 44px,#c7c7cc 44px);'; o.innerHTML = '<div style="height:44px;display:flex;align-items:center;justify-content:space-between;padding:0 18px;font:20px sans-serif;color:#222"><span>∧ ∨</span><span>✓</span></div><div style="text-align:center;padding-top:40px;font:15px sans-serif;color:#555">キーボード</div>'; document.documentElement.appendChild(o); }
    o.style.height = h + 'px'; o.style.display = h ? 'block' : 'none';
  };
};
const report = {};
const bars = () => {
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); if (!r.width || !r.height) return null; const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) return null; return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const vvH = visualViewport.height;
  const out = {};
  for (const [k, s] of Object.entries({ bottomBar: '.cm-bottom-bar', ebar: '#cs-screen .cs-ebar', composer: '#cs-screen .cs-composer', fab: '#ed-fab', newbar: '#cs-screen .cs-newbar', dock: '#edit-dock', popCard: '#cs-pop .csp-card' })) {
    const els = [...document.querySelectorAll(s)].map(R).filter(Boolean);
    if (els.length) out[k] = els.map(r => ({ r, aboveKb: r[1] < vvH && r[1] + r[3] > vvH - 140 }));
  }
  const a = document.activeElement, ar = a && a.getBoundingClientRect();
  out.active = a ? { el: (a.id ? '#' + a.id : '') + '.' + [...a.classList].slice(0, 2).join('.'), r: ar && [Math.round(ar.x), Math.round(ar.y), Math.round(ar.width), Math.round(ar.height)] } : null;
  out.vvH = vvH; out.body = [...document.body.classList].filter(c => /kb|typing|pop/.test(c));
  return out;
};
(async () => {
  const b = await chromium.launch();
  for (const [w, h, kh] of [[390, 844, 394], [375, 667, 307]]) {
    for (const sc of ['free-q', 'free-a', 'free-note', 'num-a', 'choice-q', 'choice-row', 'choice-note', 'panel-title', 'panel-pop', 'panel-note', 'assoc-hint']) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await ctx.addInitScript({ path: FAKEFB }); await ctx.addInitScript(FAKEVV);
      await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      const c = await ctx.newPage(); c.on('pageerror', e => console.log(`ERR ${sc} ${e.message}`));
      const key = `k3-${sc}-${w}x${h}`;
      try {
        await c.goto(APP); await c.waitForTimeout(800);
        const type = { free: 'free', num: 'num_group', choice: 'choice', panel: 'panel_quiz', assoc: 'assoc_group' }[sc.split('-')[0]];
        await c.evaluate((t) => { App.State.currentShowId = 'S'; App.Data.createdQuestions = t === 'free' ? [{ type: 'free', q: '日本一高い山は？', correct: ['富士山'] }, { type: 'free', q: '日本一長い川は？', correct: ['信濃川'] }, { type: 'free', q: '日本一広い湖は？', correct: ['琵琶湖'] }] : []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type);
        await c.waitForTimeout(900);
        for (const names of [['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'], ['このルールで作成'], ['問題作成', '＋ 問題作成', '＋ 問題を追加']]) {
          await c.evaluate((n) => [...document.querySelectorAll('button')].find(b => b.offsetParent && n.includes(b.textContent.trim()))?.click(), names); await c.waitForTimeout(800);
        }
        if (type === 'panel_quiz') {
          await c.evaluate(() => document.querySelector('#pb-form-seg [data-f="one"]')?.click()); await c.waitForTimeout(400);
          await c.evaluate(() => { const des = App.Data.currentDesign || (App.Data.currentDesign = {}); des.gridRows = 5; des.gridCols = 2; const cur = App.Creator._readFormDataForPreview(); App.Creator.renderForm('multi_oral', { ...cur, panels: Array.from({ length: 10 }, (_, i) => ({ label: `見出し${i + 1}`, pq: '', answer: `答え${i + 1}`, pts: '' })) }); });
          await c.waitForTimeout(700);
        }
        const tapSel = async (sel, nth) => {
          const box = await c.evaluate(([s, n]) => { const el = [...document.querySelectorAll(s)].filter(e => e.offsetParent)[n || 0]; if (!el) return null; el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); return [r.x + Math.min(r.width / 2, 60), r.y + Math.min(r.height / 2, 20)]; }, [sel, nth]);
          if (!box) { console.log('NOEL', key, sel); return false; }
          await c.waitForTimeout(300); await c.touchscreen.tap(box[0], box[1]); await c.waitForTimeout(700); return true;
        };
        const T = {
          'free-q': ['#cs-screen .cs-q'], 'free-a': ['#cs-screen .cs-a'], 'num-a': ['#cs-screen .cs-a'],
          'choice-q': ['#creator-monitor-q-area'], 'choice-row': ['#creator-view .choice-row', 1], 'panel-title': ['#question-text'],
          'panel-pop': ['.pbg-num .pbg-cell', 8], 'assoc-hint': ['#creator-view .assoc-row', 1],
        }[sc];
        if (sc.endsWith('-note')) {
          await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && /解説を追加/.test(b.textContent))?.click()); await c.waitForTimeout(700);
          if (!await c.evaluate(() => { const a = document.activeElement; return a && /TEXTAREA|INPUT/.test(a.tagName); })) await tapSel('#cm-note-row textarea, #cs-screen .cs-note textarea, [data-rvq="commentary"]');
        } else await tapSel(T[0], T[1]);
        await c.screenshot({ path: `${OUT}/${key}-0.png` });
        await c.evaluate((kh) => window.__kb(kh), kh); await c.waitForTimeout(250);
        await c.evaluate(() => { visualViewport.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize')); });
        await c.waitForTimeout(700);
        await c.screenshot({ path: `${OUT}/${key}.png` });
        report[key] = await c.evaluate(bars);
      } catch (e) { console.log('STOP', key, e.message.slice(0, 200)); }
      await ctx.close();
    }
  }
  fs.writeFileSync(path.join(OUT, 'report3.json'), JSON.stringify(report, null, 1));
  await b.close();
})();
