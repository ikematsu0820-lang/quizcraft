const fs = require('fs'); const { launch } = require('./open_lib.js'), L = require('./scene_real_lib.js'), path = require('path'); const O = process.env.OUTD;
const mk = async (b, port, w, h, s = 2) => { const m = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: s, isMobile: m, hasTouch: m }); await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', port, w, e.message)); await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(900); return p; };
const names = (p) => p.evaluate(async () => { // 設定 → 名前
  const wait = (n) => new Promise(r => setTimeout(r, n)), sp = App.Device.isPhone(), out = {}, H = '.lk-h, .ds-sec-h, .rp-head, .csp-head, .ds-h';
  const own = (a) => { const c = a.cloneNode(true); c.querySelectorAll('button, select, input, textarea, svg, .seg-ctl, .rp-tiles, .ds-seg, style, ' + H).forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
  const grab = (where) => { const root = sp ? document.querySelector('#cm-sheet-body') : document.querySelector('#cp-right'); const hs = [...root.querySelectorAll(H)];
    root.querySelectorAll('[data-color-swatch-key], [data-key], [data-design-flag], [data-cs-key], [data-cs-chk], [data-fx-key], [data-rp], [data-rv-flag], [data-qbg-pick], [data-bgimg-pick], [data-ground], [data-old-off], [data-palette], [data-font-key], [data-tfx], [data-cs-arrange], [data-look-q], [data-look-c], [id]:is(select,input,button)').forEach(e => {
      if (!e.getClientRects().length && e.tagName !== 'SELECT') return; const D = e.dataset, k = D.colorSwatchKey || D.key || D.designFlag || D.csKey || D.csChk || D.fxKey || (D.rp && D.rp.replace(/[:=].*/, '')) || D.rvFlag || Object.keys(D).map(x => x.replace(/^(.*)$/, '$1'))[0] || '#' + e.id;
      let a = e.parentElement, l = ''; for (let i = 0; i < 4 && a && a !== root && !l; i++, a = a.parentElement) l = own(a);
      const h = hs.filter(x => x.compareDocumentPosition(e) & 4).pop(); const s = `${h ? h.textContent.trim() : ''} › ${l.slice(0, 40)}`; (out[k] = out[k] || new Set()).add(s); }); };
  const open = (m) => { if (sp) { App.CreatorMobile.closeSheet?.(); App.CreatorMobile.showList(); App.CreatorMobile.openSheet('design', m); } else { const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); } };
  for (const m of sp ? ['look', 'fx'] : ['look']) { open(m); await wait(300);
    for (const side of m === 'look' ? ['off', 'on'] : ['']) { if (side) { document.querySelector(`[data-free="${side}"]`).click(); await wait(80); }
      for (const t of [...document.querySelectorAll('.design-subtab-btn')].filter(x => x.getClientRects().length).map(x => x.dataset.tab)) { const b = document.querySelector(`.design-subtab-btn[data-tab="${t}"]`); if (!b.classList.contains('on') && b.getAttribute('aria-expanded') !== 'true') b.click(); await wait(60); grab(t);
        for (const o of [...document.querySelectorAll('[data-select-object]')].filter(x => x.getClientRects().length).map(x => x.dataset.selectObject)) { document.querySelector(`[data-select-object="${o}"]`)?.click(); await wait(40); grab(t); } } } }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, [...v]]));
});
(async () => {
  const b = await launch(); fs.mkdirSync(O, { recursive: true }); const res = {};
  for (const [n, port] of [['before', 8766], ['after', 8765]]) {
    for (const [w, h] of [[390, 844], [375, 667]]) {
      const p = await mk(b, port, w, h); await L.pick(p, 'choice'); await p.evaluate(([q]) => { App.Data.createdQuestions = [q]; App.CreatorMobile.showList(); App.CreatorMobile.openSheet('design', 'look'); }, [L.FIX.choice]); await p.waitForTimeout(1200);
      const at = (y) => p.evaluate((y) => { document.querySelector('.cm-sheet-panel').scrollTop = y; }, y);
      for (const y of [0, 150, 330, 480]) { await at(y); await p.waitForTimeout(150); await p.screenshot({ path: `${O}/${n}-${w}-theme-${y}.png` }); }
      if (w === 390) { await p.evaluate(() => { document.querySelector('[data-free="on"]').click(); }); await p.waitForTimeout(200);
        for (const t of ['shape', 'back']) { await p.evaluate((t) => document.querySelector(`.design-subtab-btn[data-tab="${t}"]`).click(), t); await p.waitForTimeout(150); await at(170); await p.waitForTimeout(150); await p.screenshot({ path: `${O}/${n}-${w}-${t}.png` }); }
        await p.evaluate(() => { App.CreatorMobile.openSheet('rules'); document.querySelectorAll('#cm-sheet [aria-expanded="false"]').forEach(x => x.click()); }); await p.waitForTimeout(300); await at(200); await p.waitForTimeout(150); await p.screenshot({ path: `${O}/${n}-${w}-rules.png` }); }
      await p.context().close();
    }
    const p = await mk(b, port, 1280, 900, 1.5); await L.pick(p, 'choice'); await p.evaluate(([q]) => { App.Data.createdQuestions = [q]; const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); }, [L.FIX.choice]); await p.waitForTimeout(500);
    await p.evaluate(() => { const x = document.querySelector('.design-subtab-btn[data-tab="theme"]'); if (x.getAttribute('aria-expanded') !== 'true') x.click(); }); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('[data-qbg-pick]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(700); await p.screenshot({ path: `${O}/${n}-pc.png` }); await p.context().close();
    // 順位の番号
    const v = await mk(b, port, 1280, 720, 1);
    for (const th of ['golden', 'classic', 'pop', 'clean', 'neon', 'plain', 'newspaper', 'school', 'retro']) {
      if (!await v.evaluate((t) => !!(App.Themes.get(t) || {}).tv, th)) continue;
      for (const [pn, pal] of [['four', 'four'], ['one', '']]) for (const [sn, st] of [['final', { step: 'final_ranking', finalFrom: 1 }], ['q', { step: 'reveal_q' }], ['num', { step: 'reveal_q_num' }]]) {
        if (sn !== 'final' && th !== 'golden' && !(th === 'neon' && sn === 'num')) continue;
        await v.evaluate(([t, pal, st, q]) => { const V = App.Viewer, T = App.Themes, pl = Object.fromEntries(['さくら', 'けんた', 'みさき', 'ゆうた'].map((name, i) => ['p' + i, { name, isAlive: true, totalScore: 40 - i * 10, periodScore: 40 - i * 10 }])); App.Ui.showView(App.Ui.views.viewerMain);
          Object.assign(V, { roomId: 'R' + Math.random().toString(36).slice(2), _rankPrev: {}, _rankPrevScore: {}, config: { mode: 'normal' }, _players: pl, questions: [{ ...q, design: { ...T.apply({}, t), cPalette: pal, numColor: '#00a83e' } }] }); window.__fakeDb.ref(`rooms/${V.roomId}/players`).set(pl); V.render({ qIndex: 0, programTitle: '年末クイズ大会', ...st }); }, [th, pal, st, L.FIX.choice]);
        await v.waitForTimeout(1900); await v.screenshot({ path: `${O}/${n}-rank-${th}-${pn}-${sn}.png` });
      }
    }
    await v.context().close();
  }
  // 名前のちがい・欄の出ない「記号の色」が効く形式（直した後の版）
  const a = await mk(b, 8765, 390, 844, 1), c = await mk(b, 8765, 1280, 900, 1), leak = [];
  const forms = await a.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type));
  for (const f of forms) {
    const two = []; for (const p of [a, c]) { await L.pick(p, f); await p.evaluate(([q]) => { App.Data.createdQuestions = [q]; if (App.Device.isPhone()) App.CreatorMobile.showList(); }, [L.FIX[f]]); await p.waitForTimeout(200); two.push(await names(p).catch(e => ({ ERR: [e.message.slice(0, 200)] }))); }
    res[f] = two;
    for (const pal of ['four', '']) { const x = await c.evaluate((pal) => { const d = App.Data.currentDesign; if (pal || App.DesignKeys.on('cPalette')) d.cPalette = pal; return { on: App.DesignKeys.on('numColor'), dress: App.CreatorMobile.dress(App.Data.createdQuestions[0]) }; }, pal).catch(e => null); if (!x) continue;
      const eff = await a.evaluate(async ([q]) => { const E = document.createElement('div'), D = (o) => { App.Themes.applyToElement(E, App.DesignKeys.worn({ ...q.design, ...o }, [q])); return E.style.getPropertyValue('--tv-num'); }; return D({ numColor: '#00ff00' }) !== D({}); }, [x.dress]); leak.push(`${f} ${pal || '1色'}: 欄 ${x.on ? '出る' : '出ない'} / 効く ${eff}`); }
  }
  fs.writeFileSync(`${O}/names.json`, JSON.stringify(res, null, 1)); fs.writeFileSync(`${O}/leak.txt`, leak.join('\n')); await b.close(); console.log('done');
})();
