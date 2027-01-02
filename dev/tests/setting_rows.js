// 設定の画面の並び（2027-01-02 持ち主「ほかも全部はい」）。http で開く。SHOT=出力先 で写真も
//   1. スマホのルール・デザインのシート: 名前は、その行の操作と同じ高さ（縦の真ん中）。スイッチはどれも右端。全部の形式 × 選べる解答権
//      前は「誤答後・誤答者・ほかの人」だけ上に寄り、ルールのスイッチだけ文字のすぐ右だった（PC向けの決まりがシートにも効いていた）
//   2. PCで問題を開いた時、形の名前の右の「＋」は、名前と同じ高さ。全部の形式
//      デザインの「配置」の行は、PCの幅でもはみ出さない・重ならない。「特大」「最大」を選んだセットを開くと、PCでも印が付く
//      スマホの選択肢が2段になる時は、言葉の切れ目で折る（前は「セーフが無くな／るまで」）
//      スマホの「セットの設定」の見出しは「ルール」「デザイン」が1回ずつ（前は「正解者の発表」だけ外れて「デザイン」が2回出た）
//   3. ジャンル×点の数の欄は「得点レベル・ジャンル数」、ほかの盤は「縦・横」。スマホ2つとPCで同じ名前・1行で、動く向きは前と同じ（得点レベル＝段、ジャンル数＝列）
const fs = require('fs');
const { launch, open } = require('./open_lib.js'), L = require('./scene_real_lib.js');
const SHOT = process.env.SHOT; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const SIZES = [[390, 844], [375, 667]], PC = [1280, 900];
const bad = new Map(), ng = (t, f) => bad.set(t, [...(bad.get(t) || []), f]); let rows = 0, switches = 0, plus = 0, menus = 0;

// 開いているシートの行を測る
const measure = (p, root) => p.evaluate((root) => {
  const R = document.querySelector(root), out = [], seen = (e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden', box = (e) => e.getBoundingClientRect();
  const text = (e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const right = box(document.querySelector('#cm-sheet-body')).right - parseFloat(getComputedStyle(document.querySelector('#cm-sheet-body')).paddingRight);
  R.querySelectorAll('.rp-row-label, .cfg-row-head').forEach(l => {
    if (!seen(l)) return;
    // 名前の右にある操作のうち、いちばん上の段（下に数の欄が続く行は、最初の段にそろえる）
    const c = [...l.parentElement.querySelectorAll('.seg-ctl, .rp-seg, .rp-pick, .rp-num, .rp-fixed, select, input[type="text"]')].filter(e => seen(e) && !l.contains(e)).map(box).filter(b => b.height > 8 && b.left >= box(l).right - 1).sort((a, b) => a.top - b.top)[0];
    if (!c) return;
    const t = text(l); out.push({ k: 'row', name: l.textContent.trim(), d: Math.round((t.top + t.height / 2 - c.top - c.height / 2) * 10) / 10 });
  });
  R.querySelectorAll('input[type="checkbox"]').forEach(s => { if (seen(s)) out.push({ k: 'sw', name: s.closest('label').textContent.trim(), d: Math.round((right - box(s).right) * 10) / 10 }); });
  // 選択肢の字が折れた所（1字ずつの段を見る）
  R.querySelectorAll('button').forEach(b => {
    if (!seen(b) || b.matches('.fold-head, .rp-sec-head')) return;
    const it = document.createTreeWalker(b, NodeFilter.SHOW_TEXT), cs = []; while (it.nextNode()) { const n = it.currentNode; for (let i = 0; i < n.data.length; i++) { if (!n.data[i].trim()) continue; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const q = r.getBoundingClientRect(); if (q.width) cs.push([n.data[i], q.top, n]); } }
    const t = cs.map(c => c[0]).join(''), ok = new Set(); let at = 0; App.Phrase.cut(t).forEach(w => ok.add(at += w.length));
    cs.forEach((c, i) => { if (i && c[2] === cs[i - 1][2].nextSibling?.nextSibling || i && c[2] === cs[i - 1][2]) if (c[1] > cs[i - 1][1] + 4) out.push({ k: 'br', name: `${t.slice(0, i)}／${t.slice(i)}`, d: !ok.has(i) || (/[ァ-ヴー]/.test(t[i - 1]) && /[ァ-ヴー]/.test(t[i])) ? 1 : 0 }); });
  });
  return out;
}, root);
const folds = new Map();
const check = (l, where, f) => l.forEach(x => {
  if (x.k === 'br') { folds.set(x.name, f); if (x.d) ng(`${where}「${x.name}」が言葉の途中で折れる`, f); return; }
  if (x.k === 'row') { rows++; if (Math.abs(x.d) > 2) ng(`${where}「${x.name}」が操作の真ん中から ${x.d}px`, f); }
  else { switches++; if (Math.abs(x.d) > 6) ng(`${where}「${x.name}」のスイッチが右端から ${x.d}px`, f); }
});
const unfold = (p) => p.evaluate(() => document.querySelectorAll('#cm-sheet-body .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()));

(async () => {
  const b = await launch();
  await Promise.all([...SIZES, PC].map(async ([w, h]) => {
    const p = await open(b, w, h), sp = w < 768, W = `${w}`;
    const cards = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not([data-type="deck"])')].map(x => x.dataset.type));
    for (const f of cards) {
      await L.pick(p, f);
      if (sp) {
        await p.evaluate((q) => { App.Data.createdQuestions = [q]; }, JSON.parse(JSON.stringify(L.FIX[f])));
        for (const mode of ['', 'buzz', 'normal', 'turn', 'nominate']) { // 選べない解答権は、開いた時に選べる物へ戻るので、そのまま測ってよい
          await p.evaluate((m) => { if (m) App.Data.currentConfig.mode = m; App.CreatorMobile.closeSheet(); App.CreatorMobile.openSheet('rules'); }, mode); await p.waitForTimeout(120);
          await unfold(p); await p.waitForTimeout(80);
          check(await measure(p, '#creator-inline-rules'), `${W} ルール`, `${f} ${mode}`);
          if (SHOT && w === 390 && f === 'free' && mode === 'buzz') { await p.evaluate(() => [...document.querySelectorAll('#cm-sheet-body .rp-sec-head')].find(x => x.textContent.trim() === '誤答').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); await p.screenshot({ path: `${SHOT}/rule-wrong.png` }); }
          if (!mode) { await L.pick(p, f); await p.evaluate((q) => { App.Data.createdQuestions = [q]; }, JSON.parse(JSON.stringify(L.FIX[f]))); }
        }
        await L.pick(p, f); await p.evaluate((q) => { App.Data.createdQuestions = [q]; App.CreatorMobile.openSheet('design', 'look'); }, JSON.parse(JSON.stringify(L.FIX[f]))); await p.waitForTimeout(150);
        for (const t of await p.evaluate(() => [...document.querySelectorAll('#cm-sheet-body .design-subtab-btn')].map(x => x.dataset.tab))) { await p.evaluate((t) => document.querySelector(`#cm-sheet-body .design-subtab-btn[data-tab="${t}"]`).click(), t); await p.waitForTimeout(40); check(await measure(p, '#creator-inline-design'), `${W} デザイン`, f); }
        await p.evaluate(() => { App.CreatorMobile.closeSheet(); App.CreatorMobile.openSheet('menu'); }); await p.waitForTimeout(60);
        const g = await p.evaluate(() => [...document.querySelectorAll('#cm-sheet-menu .cm-set-group')].map(x => `${x.querySelector('.cm-set-ghead')?.textContent || '見出しなし'}${x.querySelectorAll('.cm-set-row').length ? '' : '（空）'}`).join('・')); menus++;
        if (g !== 'ルール・デザイン') ng(`${W} 「セットの設定」の見出しが「${g}」`, f);
        await p.evaluate(() => App.CreatorMobile.closeSheet());
      } else {
        const d = await p.evaluate(async (q) => { // 「＋」は問題を開いている時だけ出る。盤が1つの形式にも、前のセットのように開いた形で見る
          App.Data.createdQuestions = [q]; App.Creator.renderList?.(); App.CreatorDesktop.renderList(); await new Promise(r => setTimeout(r, 60));
          document.querySelector('#cp-qlist .cp-qrow[data-idx="0"]')?.click(); await new Promise(r => setTimeout(r, 300));
          const i = document.getElementById('cp-ins'), n = document.querySelector('#cp-center-head .fp-now') || document.getElementById('cp-edit-title'); if (!i.getClientRects().length) return null;
          const r = document.createRange(); r.selectNodeContents(n); const a = r.getBoundingClientRect(), c = i.querySelector('svg').getBoundingClientRect();
          return Math.round((a.top + a.height / 2 - c.top - c.height / 2) * 10) / 10;
        }, JSON.parse(JSON.stringify(L.FIX[f])));
        for (const wide of [1280, 1100, 1920]) {
          await p.setViewportSize({ width: wide, height: 900 });
          const r = await p.evaluate(async () => {
            const wait = (n) => new Promise(r => setTimeout(r, n)), out = [], D = App.Data.currentDesign, t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); await wait(60);
            for (const v of ['13vh', '18vh']) {
              D.qFontSize = D.cFontSize = v; App.Creator.renderActivePanelContent('design'); await wait(40);
              const h = document.querySelector('.design-subtab-btn[data-tab="place"]'); if (!h) return out; if (h.getAttribute('aria-expanded') !== 'true') h.click(); await wait(40);
              const box = document.querySelector('.ds-fold[data-tab="place"] .ds-body');
              box.querySelectorAll('.ds-row').forEach(r => {
                const l = r.querySelector('.ds-row-l'), c = r.querySelector('.ds-row-c'), a = l.getBoundingClientRect(), m = r.getBoundingClientRect(), b = [...c.querySelectorAll('button')].map(x => x.getBoundingClientRect()); if (!b.length) return;
                if (b.some(x => x.left < a.right + 2 || x.right > m.right + (x.width && c.querySelector('.ds-pick') ? 7 : 4) || Math.abs(x.top - b[0].top) > 1)) out.push(`「${l.textContent}」の行に収まらない`);
              });
              ['qFontSize', 'cFontSize'].forEach(k => { const b = [...box.querySelectorAll(`[data-ds-key="${k}"]`)]; if (b.length && b.filter(x => x.classList.contains('on')).map(x => x.dataset.dsVal).join() !== v) out.push(`${k} が ${v} の時に印が付かない`); });
            }
            return out;
          });
          r.forEach(x => ng(`PC ${wide} デザイン ${x}`, f));
        }
        await p.setViewportSize({ width: w, height: h });
        for (const mode of ['', 'buzz', 'normal', 'turn', 'nominate']) {
          await p.evaluate(async (m) => { if (m) App.Data.currentConfig.mode = m; document.querySelector('.cp-tab[data-cp-panel="design"]').click(); document.querySelector('.cp-tab[data-cp-panel="rules"]').click(); await new Promise(r => setTimeout(r, 120)); document.querySelectorAll('#cp-right .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); await new Promise(r => setTimeout(r, 120)); }, mode);
          const l = (await measure(p, '#cp-right')).filter(x => x.k === 'br'); check(l, 'PC ルール', `${f} ${mode}`);
        }
        if (d !== null) { plus++; if (Math.abs(d) > 2) ng(`PC「＋」が名前から ${d}px`, f); }
      }
    }
    // 3. 盤の数の欄の名前
    for (const [f, want] of [['panel_genre', ['得点レベル', 'ジャンル数']], ['panel_quiz', ['縦', '横', 'マス']], ['panel_many', ['縦', '横', 'マス']]]) {
      await L.pick(p, f); await p.waitForTimeout(200);
      const r = await p.evaluate(() => [...document.querySelectorAll('#creator-form-container > .pbg-size .pbg-size-k')].filter(x => x.getClientRects().length).map(x => { const g = document.createRange(); g.selectNodeContents(x); const a = g.getBoundingClientRect(), m = x.parentElement.getBoundingClientRect(); return { t: x.textContent, one: g.getClientRects().length === 1, in: a.left >= m.left - 1 && a.right <= m.right + 1 }; }));
      if (r.map(x => x.t).join() !== want.join()) ng(`${W} 数の欄の名前が「${r.map(x => x.t)}」`, f);
      r.filter(x => !x.one || !x.in).forEach(x => ng(`${W} 「${x.t}」が1行に収まらない`, f));
      if (f === 'panel_genre') {
        const n = () => p.evaluate(() => { const B = document.querySelector('.pbg-board'); return [B.querySelectorAll('.pbg-ptcell').length, B.querySelectorAll('.pbg-head[data-g]').length]; }), a = await n();
        for (const [k, i] of [['rows', 0], ['cols', 1]]) { await p.evaluate((k) => { const e = document.getElementById(`pbg-${k}`); e.value = String(Number(e.value) + 1); e.dispatchEvent(new Event('change', { bubbles: true })); }, k); await p.waitForTimeout(250); a[i]++; const z = await n(); if (z.join() !== a.join()) ng(`${W} 「${want[i]}」を1つ増やすと 段${z[0]}・ジャンル${z[1]}（${a} のはず）`, f); }
        if (SHOT) await p.screenshot({ path: `${SHOT}/genre-${w}.png` });
      }
    }
  }));
  await b.close();
  if (process.env.LIST) console.log('折れた所: ' + [...folds.keys()].join(' ｜ '));
  if (!rows || !switches || !plus || !menus || !folds.size) ng(`測れていない（行 ${rows}・スイッチ ${switches}・＋ ${plus}・一覧 ${menus}・折れ ${folds.size}）`, '');
  for (const [t, f] of bad) console.log(`NG ${t}（${[...new Set(f)].slice(0, 8).join(' / ')}${new Set(f).size > 8 ? ` ほか${new Set(f).size - 8}` : ''}）`);
  console.log(bad.size ? `setting rows: 合わない所 ${bad.size}` : `setting rows ok（行 ${rows}・スイッチ ${switches}・＋ ${plus}・折れ ${folds.size}）`); process.exit(bad.size ? 1 : 0);
})();
