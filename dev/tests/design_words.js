// デザインの設定の名前は、スマホとPCで同じ（2027-01-02 持ち主「テーマは3つともはい」の3つ目）
//   前は、問題ごとの背景がスマホだけ「この問題だけの背景」だった。全部の形式で、両方に出る設定の名前を1つずつ比べる。
//   前からちがっていた「サイズ／大きさ」「左右／揃え」「問題文の位置／位置」も「大きさ・揃え・位置」にそろえた（同じ日「ほかも全部はい」）。例外は無い
//   名前の元は host_design.js の N。「すぐ上の見出しと同じ言葉で始まる名前」も落とす（「問題文」の下の「問題文の位置」）
const { launch, open } = require('./open_lib.js'), L = require('./scene_real_lib.js');
//   選べる物も同じ: 前は「大きさ」がスマホ5段・PC3段で、スマホで「特大」にしたセットをPCで開くと、どれにも印が付かなかった（同じ日「大きさを足す」）
const names = (p) => p.evaluate(async () => {
  const wait = (n) => new Promise(r => setTimeout(r, n)), sp = App.Device.isPhone(), out = {}, opts = {}, root = () => document.querySelector(sp ? '#cm-sheet-body' : '#cp-right');
  const SEL = '[data-color-swatch-key], select[data-key], [data-ds-key], [data-ds-pick], [data-design-flag], [data-cs-key], [data-cs-chk], [data-fx-key], .rp-tile[data-rp], [data-rv-flag], [data-qbg-pick]';
  const key = (e) => { const d = e.dataset; return d.colorSwatchKey || d.key || d.dsKey || d.dsPick || d.designFlag || d.csKey || d.csChk || d.fxKey || d.rvFlag || (d.rp && d.rp.split(/[:=]/)[0]) || 'q.bgImage'; };
  const grab = () => root().querySelectorAll(SEL).forEach(e => {
    const k = key(e), D = e.dataset, o = e.tagName === 'SELECT' ? [...e.options].map(x => `${x.value}:${x.text.trim()}`) : D.dsPick ? JSON.parse(D.dsOpts).map(x => x.join(':')) : D.dsKey ? [`${D.dsVal}:${D.tip || e.title || e.textContent.trim()}`] : [];
    if (o.length) { const s = opts[k] = opts[k] || new Set(); o.forEach(x => s.add(x)); }
    let a = e; // その設定の操作だけが入っている、いちばん大きい箱 = 1つの行
    while (a.parentElement && a.parentElement !== root() && !a.parentElement.matches('.ds-body, .lk, .ds-card') && [...a.parentElement.querySelectorAll(SEL)].every(x => key(x) === k)) a = a.parentElement;
    if (![a, ...a.querySelectorAll('*')].some(z => z.getClientRects().length)) return;
    const c = a.cloneNode(true); c.querySelectorAll('button, select, input, textarea, svg, style, .seg-ctl, .ds-seg, .rp-tiles, .lk-h, .ds-sec-h, .rp-head').forEach(x => x.remove());
    const t = c.textContent.replace(/\s+/g, ' ').trim(); if (t) (out[k] = out[k] || new Set()).add(t);
  });
  const tabs = () => [...document.querySelectorAll('.design-subtab-btn')].filter(x => x.getClientRects().length).map(x => x.dataset.tab);
  for (const m of sp ? ['look', 'fx'] : ['look']) {
    if (sp) { App.CreatorMobile.closeSheet(); App.CreatorMobile.showList(); App.CreatorMobile.openSheet('design', m); } else { const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); }
    await wait(200);
    for (const side of m === 'look' ? ['off', 'on'] : ['']) {
      if (side) { document.querySelector(`[data-free="${side}"]`).click(); await wait(60); }
      for (const t of tabs()) {
        const b = document.querySelector(`.design-subtab-btn[data-tab="${t}"]`); if (!b.classList.contains('on') && b.getAttribute('aria-expanded') !== 'true') b.click(); await wait(40); grab();
        if (sp) for (const o of [...document.querySelectorAll('#cm-sheet-body [data-select-object]')].map(x => x.dataset.selectObject)) { document.querySelector(`#cm-sheet-body [data-select-object="${o}"]`)?.click(); await wait(30); grab(); }
      }
    }
  }
  const list = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v].sort()]));
  return [list(out), list(opts)];
});
(async () => {
  const b = await launch(), bad = new Map(); let n = 0, m = 0; const one = [], both = new Set();
  const [a, c] = await Promise.all([open(b, 390, 844), open(b, 1280, 900)]);
  for (const f of await a.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type)).then(l => l.filter(x => x !== 'deck'))) { // フリーのPCは、自分の画面の中にデザインの欄を置く（deck_edit.js が見る）
    const [[x, xo], [y, yo]] = await Promise.all([a, c].map(async p => { await L.pick(p, f); await p.evaluate((q) => { App.Data.createdQuestions = [q]; }, JSON.parse(JSON.stringify(L.FIX[f]))); return names(p); }));
    for (const [W, l] of [['スマホ', x], ['PC', y]]) for (const k of ['qFontSize', 'cFontSize', 'align', 'cAlign', 'layout']) for (const t of l[k] || []) if (/^(問題文|選択肢|タイトル)/.test(t)) bad.set(`${W} ${k}: 見出しと重なる「${t}」`, [...(bad.get(`${W} ${k}: 見出しと重なる「${t}」`) || []), f]);
    if (process.env.LIST && f === 'choice') for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!x[k] || !y[k]) one.push(`\n片方だけ ${k}: ${x[k] || '—'} / ${y[k] || '—'}`);
    for (const k of Object.keys(xo)) { if (!yo[k]) continue; m++; const v = (l) => l.map(t => t.split(':')[0]).join(' / '), A = v(xo[k]), B = v(yo[k]); if (A !== B) { const t = `${k}: 選べる物が スマホ「${A}」 PC「${B}」`; bad.set(t, [...(bad.get(t) || []), f]); } }
    for (const k of Object.keys(x)) { if (!y[k]) continue; n++; both.add(k); const A = x[k].join('・'), B = y[k].join('・'); if (A !== B) { const t = `${k}: スマホ「${A}」 PC「${B}」`; bad.set(t, [...(bad.get(t) || []), f]); } }
  }
  await b.close(); if (process.env.LIST) console.log([...both].join(' ') + one.join(''));
  if (!both.has('q.bgImage')) bad.set('「この問題だけ」が見つからない', []);
  if (!m) bad.set('選べる物を比べられていない', []);
  for (const k of ['qFontSize', 'cFontSize', 'cAlign', 'layout']) if (!both.has(k)) bad.set(`${k}: 両方に出る形式が見つからない`, []);
  for (const [t, f] of bad) console.log(`NG ${t}（${f.join(' ')}）`);
  console.log(bad.size ? `design words: ちがう名前 ${bad.size}` : `design words ok（名前 ${n}・選べる物 ${m}）`); process.exit(bad.size ? 1 : 0);
})();
