// 確認用: 盤の形（縦×横・マス数）は1か所（panel_board.js FIRST・boardShape・played、host_core.js StageCols）で決まり、どこで見ても同じ（2026-12-31 持ち主「2行かける5列」「マス数があれば直感的」「自動ってなってるけど、今見えてる行列」）
//   ・新しい1対1・多答は 縦2×横5＝10マス。数字・盤・書く行・小さなモニター・形の絵が同じ
//   ・縦・横・マス数・× ・貼り付け・はさみ のどれを変えても、数字と盤とモニターがそろう
//   ・縦・横を減らしても書いた字は消えない。マス数を減らして消える時だけ確かめる
//   ・書いていないマスは未完成に数えず、末尾の分は本番に出ない（列は見えていたまま）。開き直すと書いていた時の盤
//   ・前のセット（形を持たない）は、開いても遊んでも今までどおり
//   ・択一・並べ替え・予想の縦×横の数字は、モニターの列と同じ
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SHOT = process.env.SHOT;
const bad = [];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const is = (a, w, t) => { if (JSON.stringify(a) !== JSON.stringify(w)) bad.push(`${t}: ${JSON.stringify(a)}（${JSON.stringify(w)} のはず）`); };
  const page = async (w, h) => {
    const phone = w < 768;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone && SHOT ? 2 : 1 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const shot = async (p, n) => { if (SHOT) { await p.waitForTimeout(700); await p.screenshot({ path: `${SHOT}/${n}.png` }); } };
  const card = async (p, t) => {
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(700);
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); if (x) x.click(); }); await p.waitForTimeout(600);
  };
  // 数字「縦×横＝マス」・盤（列/マス）・書く行・小さなモニター（列/マス。PCだけ）
  const mini = (p) => p.evaluate(() => { const f = document.querySelector('iframe.ms-frame'), d = f && f.contentDocument, g = d && d.querySelector('.pbv-grid, .c-area'); if (!g) return null; const s = f.contentWindow.getComputedStyle(g); return { c: s.display === 'grid' ? s.gridTemplateColumns.split(' ').length : 1, n: g.children.length }; });
  const see = (p) => p.evaluate(() => { const v = (k) => Number(document.getElementById(`pbg-${k}`).value), g = document.querySelector('.pbg-num');
    return { r: v('rows'), c: v('cols'), n: v('n'), bc: getComputedStyle(g).gridTemplateColumns.split(' ').length, bn: g.children.length, rows: document.querySelectorAll('#pb-list .pb-row').length }; });
  const same = async (p, want, t) => {
    await p.waitForTimeout(500);
    const s = await see(p), [r, c, n] = want;
    is(s, { r, c, n, bc: c, bn: n, rows: n }, t);
    if ((p.viewportSize() || {}).width < 768) return;
    let m = null; for (let i = 0; i < 12; i++) { m = await mini(p); if (m && m.c === c && m.n === n) break; await p.waitForTimeout(250); }
    is(m, { c, n }, `${t} 小さなモニター`);
  };
  const step = async (p, k, d, times = 1) => { for (let i = 0; i < times; i++) await p.evaluate(([k, d]) => document.getElementById(`pbg-${k}`).parentNode.querySelector(`[data-step="${d}"]`).click(), [k, d]); await p.waitForTimeout(150); };
  const write = (p, list) => p.evaluate((list) => { const q = document.getElementById('question-text'); q.value = 'お題'; q.dispatchEvent(new Event('input', { bubbles: true })); const rows = document.querySelectorAll('#pb-list .pb-row'); list.forEach((a, i) => { if (!a) return; const t = rows[i].querySelector('.pb-answer'); t.value = a; t.dispatchEvent(new Event('input', { bubbles: true })); }); }, list);
  const ans = (p) => p.evaluate(() => [...document.querySelectorAll('#pb-list .pb-answer')].map(x => x.value || '_').join(''));
  const dialog = (p, ok) => p.evaluate((ok) => { const o = document.querySelector('.qd-ov:not(.sh-out)'); if (!o) return '出ない'; const t = o.textContent; o.querySelector(ok ? '.qd-ok, .qd-danger' : '.qd-cancel').click(); return t; }, ok);
  const A = [...'あいうえおかきくけこ'];

  for (const [w, h] of [[1440, 900], [390, 844]]) for (const t of ['panel_quiz', 'panel_many']) {
    const p = await page(w, h), T = (x) => `${w} ${t === 'panel_many' ? '多答' : '1対1'} ${x}`;
    await card(p, t);
    await same(p, [2, 5, 10], T('最初'));
    await shot(p, `${t}-${w}-最初`);
    is(await p.evaluate(() => document.querySelectorAll('.pbg-addout').length), 0, T('盤の下の＋'));
    is(await p.evaluate(() => /自動/.test(document.querySelector('.pbg-size').textContent + [...document.querySelectorAll('.pbg-size input')].map(x => x.placeholder).join(''))), false, T('自動の字'));
    // 形の絵
    await p.evaluate(() => document.querySelector('.fp-now').click()); await p.waitForTimeout(500);
    is(await p.evaluate(() => ['one', 'many'].map(f => { const g = document.querySelector(`.fp-box [data-f="${f}"] s`); return `${getComputedStyle(g).gridTemplateColumns.split(' ').length}/${g.children.length}`; })), ['5/10', '5/10'], T('形の絵'));
    await shot(p, `${t}-${w}-形の絵`);
    await p.keyboard.press('Escape'); await p.waitForTimeout(400);
    // どれを変えてもそろう
    await step(p, 'rows', 1); await same(p, [3, 5, 15], T('縦＋'));
    await step(p, 'rows', -1); await step(p, 'cols', -1); await same(p, [2, 4, 8], T('横−'));
    await step(p, 'n', 1); await same(p, [3, 4, 9], T('マス＋（あふれたら行が増える）'));
    await step(p, 'n', -1, 2); await same(p, [2, 4, 7], T('マス−（収まる間は形のまま）'));
    await shot(p, `${t}-${w}-7マス`);
    await step(p, 'cols', 1); await step(p, 'rows', -1); await step(p, 'rows', 1); await same(p, [2, 5, 10], T('元の形'));
    // 書いた字は消えない
    await write(p, A.slice(0, 8));
    await step(p, 'cols', -1); is((await ans(p)).slice(0, 8), 'あいうえおかきく', T('横を減らしても残る')); await same(p, [2, 4, 8], T('横−と字'));
    await step(p, 'rows', -1); is(await ans(p), 'あいうえおかきく', T('縦を減らしても残る')); await same(p, [1, 8, 8], T('縦−と字'));
    await step(p, 'n', -1); await p.waitForTimeout(400); const d1 = await dialog(p, false); await p.waitForTimeout(400);
    if (!/8番の中身/.test(d1)) bad.push(T(`消す前の確かめ: ${d1}`)); await same(p, [1, 8, 8], T('やめる'));
    await step(p, 'n', -1); await p.waitForTimeout(400); await dialog(p, true); await p.waitForTimeout(400); is(await ans(p), 'あいうえおかき', T('消す'));
    // 行の × でもそろう（PC）
    if (w > 768) { await p.evaluate(() => document.querySelectorAll('#pb-list .pb-del')[6].click()); await same(p, [1, 6, 6], T('×')); }
    // 2問目は直前と同じ形
    if (w > 768) {
      const n = (await see(p)).n;
      await write(p, A.slice(0, n).map(x => x)); await p.evaluate(() => [...document.querySelectorAll('#pb-list .pb-row')].forEach((r, i) => { const q = r.querySelector('.pb-pq'); if (q) q.value = `q${i}`; }));
      await p.evaluate(() => App.Creator.add()); await p.waitForTimeout(700);
      await same(p, [1, n, n], T('2問目'));
    }
    await p.context().close();
  }

  // はさみ: 5×5、外すと最初の形。書いたマスは残る
  let p = await page(1440, 900);
  await card(p, 'panel_quiz');
  const flip = (v) => p.evaluate((v) => { const e = document.getElementById('rp-pb-flip'); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await flip('on'); await same(p, [5, 5, 25], 'はさみ'); await flip('off'); await same(p, [2, 5, 10], 'はさみを外す');
  // 貼り付け: 貼った数だけのマス
  await p.evaluate(() => document.getElementById('pb-paste-btn').click()); await p.waitForTimeout(400);
  await p.evaluate(() => { document.getElementById('pb-paste-text').value = Array.from({ length: 13 }, (_, i) => `h${i}\tq${i}\ta${i}`).join('\n'); document.getElementById('pb-paste-ok').click(); }); await same(p, [3, 5, 13], '貼り付け');
  await p.context().close();

  // 書いていないマス: 多答で7つ・1対1で途中を1つ空けて3つ
  const played = async (p, q, conf) => {
    await p.evaluate(([q, conf]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: conf, questions: [q] }); }, [q, conf]); await p.waitForTimeout(1200);
    for (let i = 0; i < 5; i++) { if (await p.evaluate(() => App.Studio.currentStepId) === 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
    return p.evaluate(() => { const s = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`).pb, q = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/questions`)[0]; return { room: App.State.currentRoomId, cells: s.panels.map(x => (x.blank ? '_' : 'o')).join(''), cols: s.lineCols || s.cols || null, set: !!s.lineCols, q: `${q.panels.length} ${(q.design || {}).gridRows || '-'}x${(q.design || {}).gridCols || '-'}` }; });
  };
  for (const [t, list, want] of [['panel_many', A.slice(0, 7), { cells: 'ooooooo', cols: 5, set: false, q: '7 2x5' }], ['panel_quiz', ['あ', '', 'う'], { cells: 'o_o', cols: 3, set: false, q: '3 1x3' }]]) {
    p = await page(1440, 900); await card(p, t); await write(p, list);
    if (t === 'panel_quiz') await p.evaluate(() => document.querySelectorAll('#pb-list .pb-row').forEach((r, i) => { if (r.querySelector('.pb-answer').value) { r.querySelector('.pb-pq').value = `問${i}`; r.querySelector('.pb-label').value = `見${i}`; } }));
    await shot(p, `${t}-書いた所`);
    const miss = await p.evaluate(() => App.QuizCheck.missing(App.CreatorMobile.previewQuestion())); is(miss, [], `${t} 書いていないマスは未完成に数えない`);
    // お試し・大きなプレビューも本番と同じ盤
    is(await p.evaluate(() => { const PB = App.PanelBoard, q = PB.asGrid(PB.asSaved(App.CreatorMobile.previewQuestion()), App.Data.currentConfig); return `${q.panels.length} ${q.design.gridRows}x${q.design.gridCols}`; }), want.q, `${t} お試しの盤`);
    await p.evaluate(() => App.Creator.add()); await p.waitForTimeout(600);
    const { q, conf } = await p.evaluate(() => JSON.parse(JSON.stringify({ q: { ...App.Data.createdQuestions[0], design: App.Data.currentDesign }, conf: App.Data.currentConfig })));
    // 開き直すと、書いていた時の盤
    await p.evaluate(() => App.Creator.edit(0)); await p.waitForTimeout(600); await same(p, [2, 5, 10], `${t} 開き直す`);
    const g = await played(p, q, { ...conf, mode: 'nominate' }); const room = g.room; delete g.room;
    is(g, want, `${t} 本番の盤`);
    is(await p.evaluate(() => document.querySelectorAll('.pbc-tile').length), want.cells.replace(/_/g, '').length, `${t} 司会のマス`);
    if (SHOT) await shot(p, `${t}-司会`);
    // モニターの列とマス
    const m = await page(1280, 720), st = await p.evaluate((r) => window.__fakeDb._get(`rooms/${r}/status`), room), qs = await p.evaluate((r) => window.__fakeDb._get(`rooms/${r}/questions`), room);
    await m.evaluate(([st, qs]) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'nominate' }; V.questions = qs; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, qs]); await m.waitForTimeout(700);
    is(await m.evaluate(() => { const g = document.querySelector('.pbv-grid'), s = getComputedStyle(g); return `${s.gridTemplateRows.split(' ').length}x${s.gridTemplateColumns.split(' ').length} ${g.querySelectorAll('.pbv-panel').length}+${g.querySelectorAll('.pbv-blank').length}`; }), t === 'panel_many' ? '2x5 7+0' : '1x3 2+1', `${t} モニター`);
    await shot(m, `${t}-モニター`);
    await m.context().close(); await p.context().close();
  }

  // 前のセット: 形を決めていない7マス・縦3×横3で5マス。開いて保存し直しても、遊んでも同じ
  const P = (n) => A.slice(0, n).map((a, i) => ({ label: `見${i}`, answer: a, pts: '' }));
  for (const [t, q, seen, back, want] of [
    ['決めていない', { type: 'multi_oral', q: '前', panel: true, panelSay: true, panels: P(7), c: A.slice(0, 7), correct: A.slice(0, 7), design: {} }, [2, 4, 7], '7 なし', { cells: 'ooooooo', cols: null, set: false, q: '7 -x-' }],
    ['3×3', { type: 'multi_oral', q: '前', panel: true, panelFront: 'a', panels: [...P(5), ...Array.from({ length: 4 }, () => ({ label: '', answer: '', pts: '', blank: true }))], c: A.slice(0, 5), correct: A.slice(0, 5), design: { gridRows: 3, gridCols: 3 } }, [3, 3, 9], '9 3', { cells: 'ooooo____', cols: 3, set: true, q: '9 3x3' }]]) {
    p = await page(1440, 900);
    await p.evaluate((q) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.creator); App.Creator.loadSet('k1', { title: 't', config: { mode: 'nominate' }, questions: [q] }); }, q); await p.waitForTimeout(600);
    await p.evaluate(() => App.Creator.edit(0)); await p.waitForTimeout(600);
    await same(p, seen, `前のセット ${t}`);
    const re = await p.evaluate(() => { const d = App.PanelBoard.fillData({ ...App.Data.createdQuestions[0] }, false); return JSON.parse(JSON.stringify({ q: d, s: `${d.panels.length} ${d.panelShape ? d.panelShape.c : 'なし'}` })); });
    is(re.s, back, `前のセット ${t} 保存し直す`);
    for (const [n, x] of [['そのまま', q], ['保存し直した', { ...re.q, design: q.design }]]) { const h = await page(1440, 900), g = await played(h, x, { mode: 'nominate' }); delete g.room; is(g, want, `前のセット ${t} 遊ぶ（${n}）`); await h.context().close(); }
    await p.context().close();
  }

  // 択一・並べ替え・予想: 縦×横の数字 ＝ モニター
  p = await page(1440, 900);
  const img = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="red"/></svg>');
  const C = (n) => Array.from({ length: n }, (_, i) => `項目${i + 1}`), ord = (n) => C(n).map((_, i) => String.fromCharCode(65 + i)).join('');
  for (const [t, q, want] of [
    ['択一4', { type: 'choice', c: C(4), correct: [0] }, '4x1'], ['択一6', { type: 'choice', c: C(6), correct: [0] }, '3x2'], ['択一4 写真', { type: 'choice', c: C(4), correct: [0], image: img }, '2x2'],
    ['択一4 選択肢の画像', { type: 'choice', c: C(4), cImg: [img, img, img, img], correct: [0] }, '1x4'], ['択一4 横3', { type: 'choice', c: C(4), correct: [0], design: { gridRows: 2, gridCols: 3 } }, '2x3'],
    ['並べ替え5', { type: 'sort', c: C(5), correct: ord(5) }, '5x1'], ['競馬8', { type: 'sort', rp: 'bet', c: C(8), correct: 'ABC' }, '4x2'], ['競馬14', { type: 'sort', rp: 'bet', c: C(14), correct: 'ABC' }, '5x3']]) {
    await p.evaluate((q) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.creator); App.Creator.loadSet('k' + Math.random(), { title: 't', config: { mode: 'normal' }, questions: [{ q: 'お題は？', ...q }] }); App.Creator.edit(0); }, q); await p.waitForTimeout(900);
    const v = await p.evaluate(() => (document.getElementById('rp-heads') || {}).value || ['rows', 'cols'].map(k => (document.getElementById(`ig-${k}`) || {}).value).join('x')); is(v, q.rp ? String(q.c.length) : want, `${t} 数字`); // 競馬は縦×横の代わりに頭数（keiba_heads）
    let m = null; for (let i = 0; i < 12; i++) { m = await mini(p); if (m && m.c === Number(want.split('x')[1])) break; await p.waitForTimeout(250); }
    is(m && m.c, Number(want.split('x')[1]), `${t} モニターの列`);
    if (t === '択一4') {
      await shot(p, '択一');
      const st = (k, d) => p.evaluate(([k, d]) => { document.getElementById(`ig-${k}`).parentNode.querySelector(`[data-step="${d}"]`).click(); return ['rows', 'cols'].map(k => document.getElementById(`ig-${k}`).value).join('x') + ` ${App.Data.currentDesign.gridRows || '-'}`; }, [k, d]);
      is([await st('cols', 1), await st('cols', 1), await st('rows', -1), await st('cols', -1), await st('cols', -1), await st('cols', -1)], ['2x2 2', '2x3 2', '1x4 1', '2x3 2', '2x2 2', '4x1 -'], '択一 縦×横を変える');
    }
  }
  // 一問一答の問題を入れても、形は問題が持つ列のまま（qa_cells.js）。空きから入り、足りない分だけ行が増え、ほかの問題とデザインは変わらない
  const qa = await p.evaluate(() => {
    const one = (n, all, x) => ({ type: 'multi_oral', panel: true, panelFront: 'a', q: '盤', design: {}, panelShape: { c: 5, set: null, tail: null, all: null }, panels: Array.from({ length: all }, (_, i) => (i < n ? { label: '', pq: `問${i}`, answer: `答${i}`, pts: '' } : { label: '', answer: '', pts: '', blank: true })), ...x });
    const F = (n) => Array.from({ length: n }, (_, i) => ({ type: 'free_oral', q: `足${i}`, correct: [`正${i}`] }));
    const go = (n, add) => { const r = App.QaCells.plan({ config: { mode: 'nominate' }, questions: [one(n, 10)] }, F(add)), q = r.all[r.all.length - 1]; return `${r.all.length}問 ${q.panels.length}マス 列${q.panelShape.c} 入${r.put} ${Object.keys(r.up).some(k => /design/.test(k)) ? 'デザインを書いた' : ''}`.trim(); };
    return [go(7, 2), go(7, 4), go(10, 2)];
  });
  is(qa, ['1問 10マス 列5 入2', '1問 15マス 列5 入4', '2問 10マス 列5 入2'], '一問一答を入れる');
  await p.context().close();
  bad.forEach(x => console.log('NG ' + x));
  console.log(bad.length ? 'panel shape NG' : 'panel shape ok');
  await b.close();
})().catch(e => { bad.forEach(x => console.log('NG ' + x)); console.log('panel shape NG 止まった', e.message); process.exit(1); });
