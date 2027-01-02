// 確認用: 大きい盤のスマホの見せ方（2027-01-02 持ち主「ほかも全部はい」。panel_board.js の WIDE・TALL・mapHtml、docs/POLICY.md）
//   縦向きのスマホで横8列から: 左右の半分ずつめくる・字のない全体のマス目がいつも見える（色は盤と同じ、枠は今見えている半分、押すとその側へ）。7列まで・横向き・PC は1枚のまま
//   解答者（1対1・見出し・ジャンル×点・多答・手書き・早押し）・司会者・作る画面（パネル埋め・多答・ドボン・カウントアップ・択一）と、マスの上に書く画面。択一の解答者は縦向きのスマホで横4つまで
//   落とすもの: マスが44pxより小さい（解答者）・めくる幅がずれる・全体のマス目が画面の外／色や枠が合わない・取ると盤が動く／見ていた側から戻る・ジャンル名が切れる・画面が横へ動く。出力: 全部よければ「wide board ok」
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const NAMES = ['ケンタッキーフライドチキン', 'はま寿司', 'ドトールコーヒーショップ', '牛角', 'サイゼリヤ', '松屋', '丸亀製麺'];
const GENRES = ['ラーメン', 'ファミレス', 'ファストフード', 'カフェ', '焼肉', '和食', '回転寿司', 'うどん', 'ピザ', 'カレー'];
// 場所の比べ方: 1px までは同じ（画面の大きさで割り切れない時の丸め）。違えば「何番 前 → 後」
const moved = (a, b) => { const x = a.split(' '), y = b.split(' '), k = x.findIndex((v, i) => v.split(',').some((n, j) => Math.abs(n - (y[i] || '').split(',')[j]) > 1)); return k < 0 ? '' : `${k + 1}番 ${x[k]} → ${y[k]}`; };
const question = (form, R, C) => {
  const A = Array.from({ length: R * C }, (_, i) => `${NAMES[i % 7]}${i + 1}`);
  const panels = A.map((a, i) => form === 'board' ? { label: GENRES[i % C], pts: (Math.floor(i / C) + 1) * 10, pq: '問題', answer: a } : { label: form === 'a' ? `見出し${i + 1}` : '', pq: '問題', answer: a, pts: form === 'a' ? 10 : '' });
  const say = form === 'many' || form === 'write';
  return { type: form === 'write' ? 'multi_written' : 'multi_oral', q: '飲食店チェーンの店舗数', panel: true, panelSay: say || null, panelStyle: form === 'board' ? 'board' : null, panelFront: form === 'board' || say ? null : form, panels, c: A, correct: A, design: form === 'board' ? {} : { gridRows: R, gridCols: C } };
};
// 画面の中で: 盤（grid の要素）と全体のマス目を見て、合わない所を返す。min … マスの小ささの下限
const LOOK = ([gq, cq, R, C, paged, min, box]) => {
  const $$ = (s) => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length), out = [], g = $$(gq)[0], map = $$(gq.startsWith('#pc-ov') ? '#pc-ov .pb-map' : '.pb-map')[0], r = (e) => e.getBoundingClientRect();
  if (!g) return ['盤が無い'];
  const cells = $$(cq), pc = Math.ceil(C / 2), G = r(g);
  if (cells.length !== R * C) out.push(`マスの数 ${cells.length}`);
  if (document.scrollingElement.scrollWidth > innerWidth + 1) out.push(`画面が横へ動く ${document.scrollingElement.scrollWidth}`);
  if (!paged) { if (map) out.push('全体のマス目が出ている'); if (g.scrollWidth > g.clientWidth + 2) out.push(`盤が横へ動く ${g.scrollWidth}>${g.clientWidth}`); return out; }
  if (!map) return [...out, '全体のマス目が無い'];
  const M = r(map), right = g.scrollLeft > 2, from = right ? pc : 0, to = right ? C : pc, a = cells.filter((_, i) => i % C >= from && i % C < to), rest = cells.filter((_, i) => !(i % C >= from && i % C < to));
  if (M.left < -1 || M.right > innerWidth + 1 || (!box && (M.top < -1 || M.bottom > innerHeight + 1))) out.push(`全体のマス目が画面の外 ${Math.round(M.top)}〜${Math.round(M.bottom)}`);
  // 見えている半分は、列がちょうど入っている。もう片方は見えない
  const off = a.find(e => r(e).left < G.left - 1.5 || r(e).right > G.right + 1.5); if (off) out.push(`めくる幅がずれる ${Math.round(r(off).left - G.left)}`);
  if (rest.some(e => r(e).right > G.left + 1.5 && r(e).left < G.right - 1.5)) out.push('もう片方の列が見えている');
  const small = a.find(e => r(e).width < min || r(e).height < min); if (small) out.push(`マスが小さい ${Math.round(r(small).width)}×${Math.round(r(small).height)}`);
  // 全体のマス目: 数・字なし・枠の場所
  const dots = [...map.querySelectorAll('i, b')]; if (dots.length < cells.length || dots.length > Math.ceil(cells.length / C) * C) out.push(`全体のマス目の数 ${dots.length}`);
  if (map.textContent.trim()) out.push('全体のマス目に字がある');
  const u = r(map.querySelector('u')), d0 = r(dots[from]), d1 = r(dots[to - 1]); if (Math.abs(u.left - (d0.left - 4)) > 3 || Math.abs(u.right - (d1.right + 4)) > 3) out.push(`枠の場所 ${Math.round(u.left - d0.left)},${Math.round(u.right - d1.right)}`);
  return out;
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = []; let n = 0;
  const open = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 1000, hasTouch: w < 1000, reducedMotion: 'reduce' });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.addInitScript(() => { window.open = () => null; window.__qcSkipZeroCheck = true; window.__qcShowRuleScreen = false; });
    const p = await ctx.newPage(); p.on('pageerror', e => bad.push(`ERR ${e.message}`));
    await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile && App.PanelBoard && App.Studio); await p.waitForTimeout(500);
    return p;
  };
  const shot = (p, tag) => process.env.SHOTDIR && p.screenshot({ path: `${OUT}/${tag.replace(/ /g, '-')}.png` });
  const paged = (w, h, C) => w < 768 && h > w && C >= 8;
  const frame = (p) => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0))))); // 枠は画面が描かれる時に動く（混んでいる台でも待つ）
  // 全体のマス目の右・左を押す（押した側へ）
  const turn = async (p, right) => { const q = await p.evaluate(() => { const r = [...document.querySelectorAll('.pb-map')].find(e => e.getClientRects().length).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }); await p.touchscreen.tap(q[0] + q[2] * (right ? 0.85 : 0.15), q[1] + q[3] / 2); await p.waitForTimeout(150); await frame(p); };
  const both = async (p, tag, args) => { // 左→右→左
    const no = (k, a) => a.forEach(t => bad.push(`${tag} ${k}: ${t}`)); n++;
    no('左', await p.evaluate(LOOK, args)); await shot(p, `${tag} 左`);
    if (!args[4]) return;
    await turn(p, true); const at = await p.evaluate((q) => [...document.querySelectorAll(q)].find(e => e.getClientRects().length).scrollLeft, args[0]);
    if (!(at > 50)) no('右', ['右を押してもめくれない']); no('右', await p.evaluate(LOOK, args)); await shot(p, `${tag} 右`);
  };

  // ---- 解答者 ----
  const player = async (w, h, bz) => {
    const p = await open(w, h);
    await p.evaluate((bz) => { App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: bz ? 'buzz' : 'turn' }, questions: [{ type: 'multi_oral', q: 'x', panel: true, panelSay: true, c: ['a'], correct: ['a'], panels: [{ label: '', answer: 'a' }] }] }); }, bz);
    await p.waitForTimeout(900);
    const room = await p.evaluate(() => App.State.currentRoomId);
    await p.evaluate((room) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1000);
    await p.evaluate(room => window.__fakeDb.ref(`rooms/${room}/status`).update({ step: 'panelboard', qIndex: 0, t: Date.now(), playMode: 'venue', pb: { theme: 'x', panels: [{ label: '' }], seq: 0 } }), room);
    await p.waitForFunction(() => document.querySelector('#player-panelboard .pbp-panel')); await p.waitForTimeout(250);
    const me = await p.evaluate(r => Object.entries(window.__fakeDb._get(`rooms/${r}/players`) || {}).find(([k, v]) => v.name === 'あなた')[0], room);
    const draw = (q, taken) => p.evaluate(([q, me, taken, bz]) => {
      const PB = App.PanelBoard, P = { [me]: { name: 'あなた' }, x: { name: 'トウジュ' } }, mode = bz ? 'buzz' : 'turn'; PB.seal(q);
      const pb = PB.newGame(q, { mode }); pb.colors = {};
      for (let j = 0; j < taken; j++) { const i = (j * 11 + 3) % q.panels.length, id = j % 2 ? me : 'x'; PB.take(pb, i, id, P[id].name); pb.colors[id] = j % 2; PB.settle(pb, { idx: i, ok: true, name: P[id].name, pid: id, pts: 10 }); }
      window._pbTap = window._pbLocalPick = window._pbLocalAim = null;
      renderPlayerPanelBoard(JSON.parse(JSON.stringify({ step: 'panelboard', qIndex: 0, playMode: 'venue', ...PB.payload(pb, { i: 0, mode, ans: me, chooser: null, players: P }) })), { name: 'あなた', isAlive: true });
    }, [q, me, taken, bz]);
    const CQ = '#player-panelboard :is(.pbp-panel, .pbs-dot)', at = () => p.evaluate((q) => [...document.querySelectorAll(q)].map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`; }).join(' '), CQ);
    for (const [form, R, C] of [['none', 7, 8], ['none', 10, 10], ['a', 8, 9], ['none', 7, 7], ['board', 7, 8], ['board', 10, 10], ['board', 4, 6], ['many', 7, 8], ['many', 10, 10], ['many', 10, 7], ['write', 8, 10]]) {
        if (bz && form === 'write') continue; // 手書きは順番か指名
      const tag = `解答者 ${w}×${h} ${form} ${R}×${C}${bz ? ' 早押し' : ''}`, q = question(form, R, C), is = paged(w, h, C), GQ = form === 'many' || form === 'write' ? '#player-panelboard .pbs-map' : '#player-panelboard .pbp-grid', no = (t) => bad.push(`${tag}: ${t}`);
      await draw(q, 0); const a = await at(); await draw(q, 9); { const m = moved(a, await at()); if (m) no(`取ると盤が動く ${m}`); }
      await both(p, tag, [GQ, CQ, R, C, is, 44]);
      if (is) { // めくった後に取られても、見ていた側のまま。色は盤と同じ
        const a = await at(); await draw(q, 12); { const m = moved(a, await at()); if (m) no(`めくった後に取ると、盤が動く ${m}`); }
        const c = await p.evaluate((CQ) => { const d = [...document.querySelectorAll('.pb-map i, .pb-map b')], own = [...document.querySelectorAll(CQ)].map((e, i) => [e.matches('.own'), getComputedStyle(e).backgroundColor, getComputedStyle(d[i]).backgroundColor, i]); return [own.filter(x => x[0]).length, own.filter(x => x[0] && x[1] !== x[2]).map(x => x.join())[0]]; }, CQ);
        if (c[0] !== 12 || c[1]) no(`全体のマス目の色 ${c}`);
        await p.evaluate((GQ) => { document.querySelector(GQ).scrollLeft = 0; }, GQ);
      }
      // 縦へ動かす盤でも、一番下の段まで届く
      const low = await p.evaluate(([GQ, CQ]) => { const g = document.querySelector(GQ); g.scrollTop = 9999; const e = [...document.querySelectorAll(CQ)].pop().getBoundingClientRect(), G = g.getBoundingClientRect(); g.scrollTop = 0; return [e.bottom - G.bottom, G.bottom - innerHeight, e.width].map(Math.round); }, [GQ, CQ]);
      if (h > w && w < 768 && (low[0] > 1 || low[1] > 1)) no(`一番下の段が見えない ${low}`);
      if (form === 'a' && h > w && w < 768) { const cut = await p.evaluate(() => [...document.querySelectorAll('#player-panelboard .pbp-label')].filter(e => e.textContent && (e.getBoundingClientRect().bottom > e.closest('.pbp-panel').getBoundingClientRect().bottom + 1 || e.scrollHeight > e.clientHeight + 2)).map(e => e.textContent)); if (cut.length) no(`見出しが切れる ${cut.slice(0, 3)}`); }
      if (form === 'board' && h > w && w < 768) { const cut = await p.evaluate(() => [...document.querySelectorAll('#player-panelboard .pbp-cat')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || getComputedStyle(e).whiteSpace === 'nowrap' && e.scrollWidth > e.clientWidth).map(e => e.textContent)); if (cut.length) no(`ジャンル名が切れる ${cut}`); }
    }
    await p.context().close();
  };

  // ---- 司会者 ----
  const host = async (w, h, form, R, C) => {
    const p = await open(w, h), tag = `司会者 ${w}×${h} ${form} ${R}×${C}`, no = (t) => bad.push(`${tag}: ${t}`), is = paged(w, h, C);
    await p.evaluate((q) => { App.State.currentShowId = 'S'; App.PanelBoard.seal(q); App.Studio.quickStart({ title: 'T', config: { mode: 'turn' }, questions: [q] }); }, question(form, R, C));
    await p.waitForTimeout(900);
    await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['あなた', 'トウジュ'].forEach((n, i) => r.child('p' + i).set({ name: n, joinedAt: i + 1, periodScore: 0, totalScore: 0, isAlive: true })); });
    await p.waitForTimeout(300);
    for (let i = 0; i < 12 && !(await p.evaluate(() => !!App.Studio._pb)); i++) { await p.evaluate(() => { const o = document.querySelector('.tos-ok'); if (o && o.offsetParent && !o.disabled) o.click(); else document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(450); }
    await p.waitForTimeout(300);
    const at = () => p.evaluate(() => [...document.querySelectorAll('.pbc-tile')].map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`; }).join(' '));
    const a = await at(), take = (i) => p.evaluate((i) => { const S = App.Studio; App.PanelBoard.take(S._pb, i, i % 2 ? 'p0' : 'p1', 'あなた'); S.renderPanelConsole(); }, i);
    await take(3); await take(C - 1); { const m = moved(a, await at()); if (m) no(`取ると盤が動く ${m}`); }
    await both(p, tag, ['.pbc-grid', '.pbc-tile', R, C, is, 40]);
    if (is) { const a = await at(); await take(C + 2); { const m = moved(a, await at()); if (m) no(`めくった後に取ると、盤が動く ${m}`); } }
    if (form === 'board' && w < 768) { const cut = await p.evaluate(() => [...document.querySelectorAll('.pbc-cat')].filter(e => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map(e => e.textContent)); if (cut.length) no(`ジャンル名が切れる ${cut}`); }
    await p.context().close();
  };

  // ---- 作る画面と、マスの上に書く画面 ----
  const make = async (w, h, type, R, C) => {
    const p = await open(w, h), tag = `作る ${w}×${h} ${type} ${R}×${C}`, no = (t) => bad.push(`${tag}: ${t}`);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(400);
    await p.evaluate((t) => document.querySelector(`#select-type-view [data-type="${t}"]`).click(), type); await p.waitForTimeout(900);
    for (const [k, v] of [['cols', C], ['rows', R]]) { await p.evaluate(([k, v]) => { const e = [...document.querySelectorAll(`#pbg-${k}, #ig-${k}`)].find(e => e.getClientRects().length); e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]); await p.waitForTimeout(350);
      if (k === 'cols') { const c = await p.evaluate(() => getComputedStyle([...document.querySelectorAll('#creator-view .pbg-num')].find(e => e.getClientRects().length)).gridTemplateColumns.split(' ').length); if (c !== v) no(`横だけを変えると、盤が前の列のまま ${c}`); } }
    const GQ = '#creator-view .pbg-num', num = await p.evaluate(() => [...document.querySelectorAll('#creator-view .pbg-num .pbg-cell')].filter(e => e.getClientRects().length).length);
    if (num % C) no(`端数 ${num}`);
    await both(p, tag, [GQ, '#creator-view .pbg-num .pbg-cell', num / C, C, paged(w, h, C), 44, true]);
    if (type !== 'choice') { // 右の半分のマスを押すと、書く画面もその半分から。次のマスが左の半分なら、そちらへ
      await p.evaluate((C) => document.querySelectorAll('#creator-view .pbg-num .pbg-cell')[C - 1].click(), C); await p.waitForTimeout(700);
      const see = async (k) => (await p.evaluate(LOOK, ['#pc-ov .pc-scroll', '#pc-ov .pc-cells > button', num / C, C, paged(w, h, C), 30, true])).forEach(t => no(`マスの上に書く画面 ${k}: ${t}`));
      await see('右'); if (!(await p.evaluate(() => document.querySelector('#pc-ov .pc-scroll').scrollLeft > 50))) no('押したマスの半分が出ない');
      await p.evaluate((C) => document.querySelector(`#pc-ov .pc-cells [data-k="${C}"]`).click(), C); await p.waitForTimeout(250); await frame(p);
      await see('左'); const s = await p.evaluate(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), a = r('#pc-ov .pc-in'), c = r('#pc-ov .pc-cells .on'); return [document.querySelector('#pc-ov .pc-scroll').scrollLeft, a.left >= 0 && a.right <= innerWidth && a.left < c.right && a.right > c.left]; }); if (s[0] > 2 || !s[1]) no(`次のマスが見えない ${s}`);
    }
    await p.context().close();
  };

  // ---- 択一の解答者: 縦向きのスマホは横4つまで ----
  const choice = async (w, h) => {
    const p = await open(w, h);
    for (const [R, C] of [[2, 4], [2, 5], [2, 6], [3, 8], [2, 10]]) {
      await p.evaluate(([R, C]) => { App.Ui.showView('player-game-view'); const c = Array.from({ length: R * C }, (_, i) => `選択肢${i + 1}`);
        renderPlayerQuestion({ type: 'choice', q: '問題文', c, correct: [0], shuffle: false, design: { gridRows: R, gridCols: C } }, 'R', 'me');
        for (let e = document.getElementById('player-input-container'); e; e = e.parentElement) { e.classList.remove('hidden'); if (e.style.display === 'none') e.style.display = ''; } }, [R, C]);
      await p.waitForTimeout(150);
      const got = await p.evaluate(() => { const e = [...document.querySelectorAll('.player-choice-list .answer-btn')].map(e => e.getBoundingClientRect()); return [new Set(e.map(r => Math.round(r.left))).size, new Set(e.map(r => Math.round(r.top))).size, e.length, Math.round(Math.min(...e.map(r => r.width))), Math.round(Math.min(...e.map(r => r.height)))]; });
      const want = w < 768 && h > w ? Math.min(4, C) : C; n++;
      if (got[0] !== want || got[1] !== Math.ceil(R * C / want) || got[2] !== R * C || (h > w && got[4] < 44)) bad.push(`択一 ${w}×${h} ${R}×${C}: ${got}（横 ${want} のはず）`);
      await shot(p, `択一 ${w}×${h} ${R}×${C}`);
    }
    await p.context().close();
  };

  const jobs = [];
  for (const [w, h] of [[390, 844], [375, 667], [393, 646], [844, 390], [1280, 800]]) jobs.push(() => player(w, h, false), () => choice(w, h));
  jobs.push(() => player(390, 844, true));
  for (const [w, h] of [[390, 844], [375, 667]]) for (const f of [['none', 7, 8], ['none', 10, 10], ['board', 7, 8], ['board', 4, 6], ['many', 8, 9]]) jobs.push(() => host(w, h, ...f));
  jobs.push(() => host(1280, 800, 'none', 10, 10));
  for (const t of [['panel_quiz', 10, 10], ['panel_many', 3, 9], ['card_game', 4, 8], ['card_sum', 4, 10], ['choice', 3, 8]]) jobs.push(() => make(390, 844, ...t));
  if (process.env.ONLY) jobs.splice(0, jobs.length, ...jobs.filter(f => String(f).includes(process.env.ONLY)));
  let k = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (k < jobs.length) { const i = k++; await jobs[i]().catch(e => bad.push(`${i}: ${e.message.split('\n')[0]}`)); } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `wide board NG ${bad.length}/${n}` : `wide board ok ${n}`);
})();
