// 見張り: パネル埋め（前の「1対1」）の点はルールの配点で一律。マスごとに「点」を書く所を出さない（2027-01-02 持ち主「1対1なら、点数は一律にして、この点という項目は入らない」）
//   1. 新しい1対1: スマホの書く面は 見出し・問題文・正解 の3つ（同じ幅）、PCの行にも点の欄なし、ルールは「一律」と「正解 ◯点」。貼り付けの4つ目に点があっても入らない
//   2. 本番: どのマスも同じ点が入り、「？」も同じ
//   3. 前の1対1（マスごとの点つき）: 開く・保存で変わらず、本番でも前の点。付いているマス・書く行・ルールに見え、マスを入れ替えると点も動く。書く欄はない
//   4. ルールの「外す」で、セットの全部の1対1からまとめて外れる（聞いてから）。見えない点が残らない（枚数の間は出さない）
//   5. 多答とジャンル×点は今までどおり、マスごとに点を書ける
//   SHOT=フォルダ で写真（LOOK=1 なら写真だけ）
const fs = require('fs'), { launch, open, host } = require('./open_lib.js');
const SHOT = process.env.SHOT || '', bad = [], is = (t, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${t}: ${JSON.stringify(got)}（決まりは ${JSON.stringify(want)}）`); };
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const cell = (label, pq, answer, pts) => ({ label, pq, answer, pts });
const Q = (ps, o) => ({ type: 'multi_oral', q: 'パネル', panel: true, panelQ: true, panelFront: 'a', panelShape: { c: 3, set: null, all: null }, panels: ps, c: ps.map(p => p.answer), correct: ps.map(p => p.answer), ...o });
const OLD = [Q([cell('川', '世界一長い川は？', 'ナイル川', 5), cell('山', '日本一高い山は？', '富士山', 10), cell('湖', '日本一大きい湖は？', '琵琶湖', '')]), Q([cell('色', '空の色は？', '青', 10), cell('数', '1+1は？', '2', '')])];
const NEW = [Q(OLD[0].panels.map(p => ({ ...p, pts: '' })))];
const start = async (b, w, h, type) => {
  const p = await open(b, w, h);
  await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type); await p.waitForTimeout(1100);
  return p;
};
const rules = async (p, sp) => {
  await p.evaluate((sp) => { if (sp) { App.CreatorMobile.openSheet('rules'); } else { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (!t.classList.contains('cp-tab-on')) t.click(); } }, sp); await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click())); await p.waitForTimeout(300);
  return ruleNow(p);
};
const ruleNow = (p) => p.evaluate(() => {
  const w = document.getElementById('creator-rules-sub-correct'), see = (e) => e.getClientRects().length, old = [...w.querySelectorAll('.lk-old')].filter(see);
  return { tiles: [...w.querySelectorAll('[data-rp="pbScore"]')].map(x => x.textContent.trim() + (x.classList.contains('on') ? '*' : '')).join('/'),
    row: ((w.querySelector('#rp-uniform') || { closest: () => null }).closest('.rp-row') || { querySelector: () => ({}) }).querySelector('.rp-row-label').textContent || '', old: old.map(x => x.querySelector('span').textContent).join('|'),
    cut: old.some(x => { const r = x.getBoundingClientRect(), b = x.querySelector('button').getBoundingClientRect(), s = x.querySelector('span'); return r.right > innerWidth || b.height < 44 || s.scrollWidth > s.clientWidth + 1; }) };
});
const ptsNow = (p) => p.evaluate(() => { const f = document.getElementById('pb-list'), i = App.Creator.editingIndex; return App.Data.createdQuestions.map((q, k) => (f && k === i ? App.PanelBoard.readPanels(false) : q.panels).map(x => x.pts).join()).join(' '); });
// 見えている点の欄（打てる物）と、前の点の札
const seen = (p) => p.evaluate(() => { const see = (e) => e.getClientRects().length, t = (s) => [...document.querySelectorAll(s)].filter(see).map(x => x.textContent).join(' '); return { in: [...document.querySelectorAll('#pb-list .pb-pts')].filter(see).length, cell: t('.pbg-num .pb-old'), row: t('#pb-list .pb-old') }; });
const faces = async (p, k = 0) => {
  await p.locator('.pbg-num .pbg-cell').nth(k).tap(); await p.waitForTimeout(500);
  return p.evaluate(() => { const fs = [...document.querySelectorAll('.pc-faces button')], w = fs.map(x => Math.round(x.getBoundingClientRect().width)); return { f: fs.map(x => x.textContent).join('・'), even: Math.max(...w) - Math.min(...w) <= 1 && fs.every(x => x.scrollWidth <= x.clientWidth), old: [...document.querySelectorAll('.pc-cells .pb-old')].filter(e => e.getClientRects().length).map(x => x.textContent).join(' ') }; });
};
const done = async (p) => { await p.evaluate(() => { if (App.NumPad && document.getElementById('np-ov')) App.NumPad.close(false); document.querySelector('.pc-done').click(); }); await p.waitForTimeout(450); };
const load = async (p, sp, qs, title, conf) => {
  await p.evaluate(async ([qs, title, conf]) => {
    const u = App.State.currentShowId, k = window.db.ref(`saved_sets/${u}`).push().key;
    await window.db.ref(`saved_sets/${u}/${k}`).set({ title, createdAt: Date.now(), config: { mode: 'nominate', scoreType: 'uniform', uniformPts: 3, gameType: 'score', ...conf }, design: {}, questions: JSON.parse(JSON.stringify(qs)) });
    App.Creator.loadSet(k, { ...JSON.parse(JSON.stringify((await window.db.ref(`saved_sets/${u}/${k}`).once('value')).val())), key: k });
  }, [qs, title, conf || {}]); await p.waitForTimeout(1000);
  await p.evaluate((sp) => { if (sp) App.CreatorMobile.showEdit(0); else App.Creator.edit(0); }, sp); await p.waitForTimeout(800);
};
const reopen = (p, title) => p.evaluate(async (title) => { const C = App.Creator, wait = (n) => new Promise(r => setTimeout(r, n)), u = App.State.currentShowId; C.editingTitle = title; C.save(); await wait(900); const all = (await window.db.ref('saved_sets/' + u).once('value')).val() || {}, k = Object.keys(all).filter(x => all[x].title === title).pop(); C.loadSet(k, { ...JSON.parse(JSON.stringify(all[k] || {})), key: k }); await wait(900); }, title);
(async () => {
  const b = await launch();
  await Promise.all([['スマホ', 390, 844], ['小さいスマホ', 375, 667], ['PC', 1280, 900]].map(async ([W, w, h]) => {
    const sp = w < 768, shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${W}-${n}.png` }); };
    // ---- 1. 新しい1対1 ----
    let p = await open(b, w, h); await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('[data-type="panel_quiz"]').scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(400); await shot(p, '新しいセット'); await p.context().close();
    p = await start(b, w, h, 'panel_quiz');
    is(`${W} 新しい: 点`, await seen(p), { in: 0, cell: '', row: '' });
    await p.evaluate(() => { window.__n = 0; const r = App.PanelBoard.renderNumGrid; App.PanelBoard.renderNumGrid = function (l) { window.__n++; return r.call(this, l); }; }); await p.waitForTimeout(400); is(`${W} 触らない間の描き直し`, await p.evaluate(() => window.__n), 0);
    if (sp) { const f = await faces(p, 9); is(`${W} 新しい: 書く面`, f, { f: '見出し・問題文・正解', even: true, old: '' }); await shot(p, '新しいパネル埋め-書く'); await done(p); } else await shot(p, '新しいパネル埋め-書く');
    await p.evaluate(() => { App.PanelBoard.openPaste(document.getElementById('pb-list')); const t = document.getElementById('pb-paste-text'); if (/\t\d+(\n|$)/.test(t.placeholder)) console.log('ERR 貼り付けの見本に点がある'); t.value = '川\t世界一長い川は？\tナイル川\t7\n山\t日本一高い山は？\t富士山'; document.getElementById('pb-paste-ok').click(); }); await p.waitForTimeout(500);
    is(`${W} 貼り付けの点`, await p.evaluate(() => `${App.PanelBoard.readPanels(false).filter(x => !x.blank).map(x => `${x.answer}${x.pts}`).join()} ${[...document.querySelectorAll('.toast, #toast, [class*="toast"]')].some(x => /点は一律/.test(x.textContent))}`), 'ナイル川,富士山 true');
    let r = await rules(p, sp); is(`${W} 新しい: ルール`, [r.tiles, r.row, r.old], ['一律*/枚数/司会が決める', '正解', '']);
    await p.evaluate(() => document.getElementById('rp-uniform')?.scrollIntoView({ block: 'center' })); await shot(p, '新しいパネル埋め-ルール');
    // ---- 3. 前の1対1 ----
    await p.evaluate(() => App.CreatorMobile.closeSheet?.()); await p.waitForTimeout(400);
    await load(p, sp, OLD, '前'); const was = '5,10, 10,';
    is(`${W} 前: 開いた点`, await ptsNow(p), was); is(`${W} 前: 見える点`, await seen(p), { in: 0, cell: '5点 10点', row: sp ? '' : '5点 10点' });
    if (sp) { const f = await faces(p); is(`${W} 前: 書く面`, f, { f: '見出し・問題文・正解', even: true, old: '5点 10点' }); await shot(p, '前のパネル埋め-書く'); await done(p); } else await shot(p, '前のパネル埋め-書く');
    await p.evaluate(() => { const c = document.querySelectorAll('.pbg-num .pbg-cell'); document.querySelector('.pbg-num')._onSwap(c[0], c[2]); }); await p.waitForTimeout(200);
    is(`${W} 前: 入れ替え`, [await ptsNow(p), (await seen(p)).cell], [',10,5 10,', '10点 5点']);
    await p.evaluate(() => { const c = document.querySelectorAll('.pbg-num .pbg-cell'); document.querySelector('.pbg-num')._onSwap(c[0], c[2]); }); await p.waitForTimeout(200);
    r = await rules(p, sp); is(`${W} 前: ルール`, r, { tiles: 'マスの点*/枚数/司会が決める', row: '点のないマス', old: '5点 1マス・10点 2マス', cut: false });
    await p.evaluate(() => document.getElementById('rp-pts-off')?.scrollIntoView({ block: 'center' })); await shot(p, '前のパネル埋め-ルール');
    if (process.env.LOOK) { await p.context().close(); return; } // 前の版の写真だけ撮る時
    const tile = async (v) => { await p.evaluate((v) => document.querySelector(`[data-rp="pbScore"][data-val="${v}"]`).click(), v); await p.waitForTimeout(350); };
    await tile('count'); is(`${W} 枚数の間`, [(await ruleNow(p)).old, (await p.evaluate(() => document.querySelectorAll('.pb-old').length))], ['', 0]);
    await tile('pts'); is(`${W} 枚数から戻す`, [(await ruleNow(p)).old, await ptsNow(p)], ['5点 1マス・10点 2マス', was]);
    // ---- 4. 外す ----
    const ask = async (ok) => { await p.evaluate(() => document.getElementById('rp-pts-off').click()); await p.waitForTimeout(450); await p.evaluate((t) => { const x = [...document.querySelectorAll('.qd-box')].pop(); [...x.querySelectorAll('button')].find(e => e.textContent.trim() === t).click(); }, ok ? '外す' : 'やめる'); await p.waitForTimeout(500); };
    await ask(false); is(`${W} やめる`, await ptsNow(p), was);
    await reopen(p, '前'); is(`${W} 保存して開く`, await ptsNow(p), was);
    await rules(p, sp); await ask(true); r = await ruleNow(p);
    is(`${W} 外した後`, [await ptsNow(p), r.tiles, r.row, r.old, await p.evaluate(() => document.querySelectorAll('.pb-old').length)], [',, ,', '一律*/枚数/司会が決める', '正解', '', 0]);
    await reopen(p, '前'); is(`${W} 外して保存`, await ptsNow(p), ',, ,');
    await p.context().close();
    // ---- 5. 多答・ジャンル×点 ----
    p = await start(b, w, h, 'panel_many');
    if (sp) { const f = await faces(p); is(`${W} 多答: 書く面`, f.f, '見出し・正解・点'); await shot(p, '多答-書く'); await done(p); } else { is(`${W} 多答: 点の欄`, (await seen(p)).in, 10); await shot(p, '多答-書く'); }
    r = await rules(p, sp); is(`${W} 多答: ルール`, [r.tiles, r.row, r.old], ['マスの点*/枚数/司会が決める', '点のないマス', '']); await p.context().close();
    p = await start(b, w, h, 'panel_genre');
    is(`${W} ジャンル×点: 点`, await p.evaluate(() => [...document.querySelectorAll('.pbg-rowpts')].map(x => x.value).join()), '10,20,30,40');
    await shot(p, 'ジャンル×点-書く'); await p.context().close();
  }));
  // ---- 2・3. 本番で入る点 ----
  for (const [n, qs, want] of [['新しい', NEW, [3, 6]], ['前', OLD, [5, 8]]]) {
    const p = await host(b, 1280, 900, { mode: 'nominate', scoreType: 'uniform', uniformPts: 3, gameType: 'score' }, qs);
    const main = async () => { await p.evaluate(() => { const ok = document.querySelector('.tos-ok'); if (ok && ok.offsetParent && !ok.disabled) ok.click(); document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(700); };
    for (let i = 0; i < 6 && !(await p.evaluate(() => !!(App.Studio._pb && App.Studio._pb.panels))); i++) await main();
    const got = [];
    for (const k of [0, 2]) {
      await p.evaluate(() => App.Studio.nominatePlayer('p0')); await p.waitForTimeout(300); await p.evaluate((k) => App.Studio.pbSelect(k), k); await p.waitForTimeout(200);
      await p.evaluate(() => App.Studio.pbJudge(true)); await p.waitForTimeout(700);
      got.push(await p.evaluate(async () => (await window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p0/periodScore`).once('value')).val()));
    }
    is(`本番 ${n}`, got, want);
    const card = await p.evaluate((q) => App.RuleCard.build(App.Data.currentConfig, [q], q).gain.map(g => g.slice(0, 2).join(' ')).join('・'), qs[0]);
    is(`「？」 ${n}`, card, n === '前' ? '1マス 3点・1マス 5点・1マス 10点' : '1マス 3点');
    await p.context().close();
  }
  await b.close();
  bad.forEach(x => console.log('NG ' + x)); console.log(bad.length ? `panel flat: 合わない所 ${bad.length}` : 'panel flat ok'); process.exit(bad.length ? 1 : 0);
})();
