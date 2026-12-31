// 確認用: 一問一答の問題をパネルのマスへ（qa_cells.js。2026-12-31 持ち主「一問一答で作った問題を持ってくることもできる仕様に」）
//   項目の表に無い物がないか（一問一答に項目を足した時に落ちる）・「他セットから追加」と「別のセットへ」で同じ盤になるか・
//   書いてあるマスを上書きしない・入りきらない時・元に戻す・まとめて貼り付け・写真の参照
//   使い方: node dev/tests/qa_cells.js（写真は out/qc-*.png）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ('file://' + path.resolve(__dirname, '../../index.html'));
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  App.State.currentShowId = 'S';
  try { sessionStorage.setItem('qs_show_id', 'S'); } catch (e) { }
  localStorage.setItem('qc_meta_bf1_S', '1');
  const pic = (c) => `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="${c}"/></svg>`)}`;
  window.PIC = { a: pic('#2f6f4f'), b: pic('#7a3b2e'), bg: pic('#223') };
  const look = { layout: 'standard', align: 'center', cAlign: 'left' };
  const F = (q, a, x) => Object.assign({ type: 'free_oral', q, correct: a ? [a] : [], points: 1, loss: 0, timeLimit: 0, design: { themeKey: 'studio' } }, look, x || {});
  const hole = { label: '', answer: '', pts: '', blank: true };
  const P = (q, x, d) => { const o = Object.assign({ type: 'multi_oral', q, panel: true, panelFront: 'a', points: 1, design: Object.assign({ themeKey: 'quiz' }, d) }, look, x); o.c = o.panels.map(p => p.answer); o.correct = o.c.slice(); return o; };
  const now = 1798000000000;
  const sets = {
    qa: { title: '早押し 雑学', createdAt: now, config: { mode: 'buzz' }, images: [PIC.a, PIC.b], questions: [
      F('日本でいちばん長い川は？', '信濃川'), F('この国旗はどこの国？', 'モルディブ', { image: '@img:1' }), F('水の化学式は？', 'H2O', { title: '理科', commentary: '水素2つと酸素1つ' }),
      F('『こころ』の作者は？', '夏目漱石', { correct: ['夏目漱石', '漱石'] }), F('大化の改新は何年？', '645年'), F('世界でいちばん高い山は？', 'エベレスト') ] },
    qb: { title: '早押し 地理', createdAt: now - 1, config: { mode: 'buzz' }, questions: Array.from({ length: 24 }, (_, i) => F(`地理${i + 1}？`, `答${i + 1}`)) },
    one: { title: '1対1の盤', createdAt: now - 2, config: { mode: 'nominate' }, design: { themeKey: 'quiz', gridRows: 2, gridCols: 3 }, questions: [P('1対1の盤', { panels: [{ label: '川', answer: 'ナイル', pts: '', pq: '世界一長い川は？' }, hole, { label: '見出しだけ', answer: '', pts: 5 }, hole, { label: '', answer: '富士山', pts: '', pq: '日本一高い山は？' }, hole], panelQ: true }, { gridRows: 2, gridCols: 3 })] },
    old: { title: '前の1対1', createdAt: now - 3, config: { mode: 'nominate' }, questions: [P('前の1対1', { panelFront: undefined, panels: [{ label: '問題が表のマス？', answer: 'はい', pts: '' }] })] },
    full: { title: '埋まった1対1', createdAt: now - 4, config: { mode: 'nominate' }, design: { gridRows: 1, gridCols: 2 }, questions: [P('埋まった1対1', { panels: [{ label: '', answer: 'a', pts: '', pq: 'A？' }, { label: '', answer: 'b', pts: '', pq: 'B？' }], panelQ: true }, { gridRows: 1, gridCols: 2 })] },
    board: { title: 'ジャンル盤', createdAt: now - 5, config: { mode: 'nominate' }, questions: [P('ジャンル盤', { panelFront: null, panelStyle: 'board', panelQ: true, panels: [{ label: '歴史', pts: 10, pq: '鎌倉幕府を開いたのは？', answer: '源頼朝' }, { label: '歴史', pts: 30, pq: '江戸幕府を開いたのは？', answer: '徳川家康' }, { label: '理科', pts: 20, pq: '光合成で出る気体は？', answer: '酸素' }] })] },
    many: { title: '多答の盤', createdAt: now - 6, config: { mode: 'nominate' }, questions: [P('都道府県は？', { panelFront: null, panelSay: true, panels: [{ label: '', answer: '青森', pts: '' }] })] },
  };
  ['one', 'old', 'full', 'board', 'many'].forEach(k => { sets[k].questions = JSON.parse(JSON.stringify(sets[k].questions)); });
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = App.Dashboard.buildSetMeta(s); if (k !== 'one') delete meta[k].panel; }); // 札 panel の無い前のセットも混ぜる
  __fakeDb.ref('saved_sets/S').set(JSON.parse(JSON.stringify(sets))); __fakeDb.ref('saved_sets_meta/S').set(JSON.parse(JSON.stringify(meta)));
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = await Promise.all([[390, 844], [1280, 800]].map(async ([W, H]) => {
    const out = [], ok = (name, v, more) => out.push(`${v ? 'ok ' : 'NG '} ${W} ${name}${v || more === undefined ? '' : ' → ' + (typeof more === 'string' ? more : JSON.stringify(more))}`);
    const mob = W < 768;
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const E = (f, a) => p.evaluate(f, a), W8 = (ms) => p.waitForTimeout(ms), click = (s) => E((s) => document.querySelector(s).click(), s);
    const shot = (n) => p.screenshot({ path: `${OUT}/qc-${W}-${n}.png` });
    const db = (k) => E((k) => __fakeDb._get(k), k);
    const load = async (k) => { await E((k) => { document.querySelectorAll('#sm-overlay').forEach(x => x.remove()); App.Creator.loadSet(k, JSON.parse(JSON.stringify(__fakeDb._get(`saved_sets/S/${k}`)))); }, k); await W8(500); };
    const names = () => E(() => [...document.querySelectorAll('#sm-overlay .sm-set .sm-name')].map(x => x.textContent).join('|'));
    const merge = async (key, idx) => { await E(() => [...document.querySelectorAll('#sm-pc-btn, #cs-screen .cs-barmerge, #cm-bar-merge')].find(x => x.offsetParent && !x.classList.contains('hidden')).click()); await W8(500); await click(`#sm-overlay .sm-set[data-key="${key}"]`); await W8(400); await E((idx) => { const bs = [...document.querySelectorAll('#sm-overlay input[data-i]')]; bs.forEach((x, i) => { const on = !idx || idx.includes(i); if (x.checked !== on) x.click(); }); }, idx || null); await W8(100); };
    const go = async () => { await click('#sm-overlay .sm-go'); await W8(700); };
    const txt = (s) => E((s) => { const x = document.querySelector(s); return x && !x.hidden ? x.textContent : ''; }, s);
    const cells = () => E(() => App.PanelBoard.readPanels(true).map(q => `${q.label}/${q.pq || ''}/${q.answer}/${q.pts}${q.img ? '/絵' : ''}`));
    const send = async (key, idx, move) => {
      if (mob) { await click('#cs-screen .cs-pickbtn'); await W8(200); await E((ix) => ix.forEach(i => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[i].click()), idx); await click('#cs-screen .cs-send'); }
      else { await click('#cp-pick'); await W8(200); await E((ix) => ix.forEach(i => document.querySelectorAll('#cp-qlist .cp-qrow')[i].click()), idx); await click('#cp-send'); }
      await W8(500);
      const list = await names();
      await click(`#sm-overlay .sm-set[data-key="${key}"]`); await W8(300);
      if (move) await click('#sm-overlay [data-how="move"]');
      await W8(200);
      return list;
    };
    const save = async () => { await E(() => App.CreatorMobile.finish ? App.CreatorMobile.finish() : App.Creator.save()); await W8(500); const inp = await E(() => !!document.querySelector('.qd-ov input')); if (inp) { await p.fill('.qd-ov input', '新しい盤'); await E(() => document.querySelector('.qd-ov .qd-ok').click()); } await W8(700); };
    const norm = (ps) => JSON.stringify(Object.values(ps).map(x => x.blank || !(x.pq || x.answer || x.img || x.label) ? 0 : [x.label || '', x.pq || '', x.answer, x.pts ?? '', x.img ? 1 : 0]));

    // 項目の表: 一問一答の書く画面で全部の欄を埋めて足した問題に、表に無い項目がない
    await E(seed);
    await E(() => {
      const C = App.Creator; C.initWithType('free_oral');
      const set = (id, v) => { const e = document.getElementById(id); if (e) e.value = v; };
      set('question-text', '全部入り'); set('question-title', '見出し'); set('creator-text-answer', '答え'); C.titleEnabled = true; C.qNumText = '最終問題';
      C.qReveal = { themeId: 'night' }; App.Reveal.Q_KEYS.forEach(k => { C.qReveal[k] = '1'; });
      App.QuestionImage.current = PIC.a; App.QuestionImage.bg = PIC.bg;
      C.wikiData = () => ({ on: 1 });
      C.add();
    });
    const miss = await E(() => { const q = App.Data.createdQuestions[0]; return [Object.keys(q).filter(k => !App.QaCells.FIELDS[k]), App.QaCells.lost(q, 'one'), App.QaCells.toCell(q, 'one')]; });
    ok('一問一答の項目は全部、行き先の表にある', !miss[0].length, `表に無い: ${miss[0].join()}（qa_cells.js FIELDS に足す）`);
    ok('写らない物は名前で出る', miss[1].join() === '第○問の文字,正解の表示方法,画像の見せ方,世間の正解率,解説,テーマ,Wiki検索,背景', miss[1].join());
    ok('マスに入る物', miss[2].pq === '全部入り' && miss[2].answer === '答え' && miss[2].label === '見出し' && /^data:/.test(miss[2].img), JSON.stringify(miss[2]).slice(0, 120));
    ok('表に無い項目も黙って捨てない', await E(() => App.QaCells.lost({ q: 'x', newField: 1 }, 'one').join() === 'ほかの設定'));

    // 新しい 1対1 へ
    await E(seed);
    await E(() => App.PanelBoard.start(App.Creator, 'one')); await W8(700);
    const blank0 = await E(() => App.PanelBoard.readPanels(true).length);
    await merge('qa');
    ok('写らない物を選ぶ時に出す', /写らない：解説/.test(await txt('#sm-overlay')) && /写らない：別解/.test(await txt('#sm-overlay')));
    await shot('1-pick');
    // 行の見え方は、保存したセットの「選ぶ」と同じ（枠なし・選ぶと薄い金）
    const look = (a, b) => E(([a, b]) => { const f = (s) => { const e = document.querySelector(s), c = getComputedStyle(e), d = getComputedStyle(e.querySelector('.ss-dot')); return [c.backgroundColor, c.borderTopWidth, c.borderLeftWidth, c.borderBottomWidth, d.backgroundColor, d.width].join(' '); }; return [f(a), f(b)]; }, [a, b]);
    await E(() => document.querySelector('#sm-overlay .sm-q input:checked').click()); const mine = await look('#sm-overlay .sm-q:has(input:checked)', '#sm-overlay .sm-q:not(:has(input:checked))'); await E(() => document.querySelector('#sm-overlay .sm-q input:not(:checked)').click());
    ok('追加の数', await txt('#sm-overlay .sm-go') === '6問を追加', await txt('#sm-overlay .sm-go'));
    await go(); await shot('2-one');
    let c = await cells();
    ok('新しい1対1に6問', c.filter(x => !/^\/\/\/$/.test(x)).join() === '/日本でいちばん長い川は？/信濃川/,/この国旗はどこの国？/モルディブ//絵,理科/水の化学式は？/H2O/,/『こころ』の作者は？/夏目漱石/,/大化の改新は何年？/645年/,/世界でいちばん高い山は？/エベレスト/', c.join());
    ok('元に戻すの帯', await txt('#sv-undo span') === '6問を追加', await txt('#sv-undo span'));
    ok('離れる前に聞く', await E(() => App.Creator.hasUnsavedWork()));
    await click('#sv-undo button'); await W8(300);
    ok('元に戻す', (await cells()).every(x => x === '///') && (await cells()).length === blank0, (await cells()).join());
    if (mob) { await E(() => App.CreatorMobile.showList()); await W8(200); }
    await merge('qa', [1]); await go();
    await save();
    await shot('dbg'); let nk = await E(() => { const s = __fakeDb._get('saved_sets/S') || {}; return Object.keys(s).find(k => s[k].title === '新しい盤'); });
    ok('保存できる・写真も', !!nk && await E((k) => { const s = __fakeDb._get(`saved_sets/S/${k}`), q = Object.values(s.questions)[0], im = App.SetImages.unpack([q], s.images)[0].panels[0].img; return q.panelQ === true && im === PIC.b; }, nk), nk ? await db(`saved_sets/S/${nk}/questions`) : '保存なし');

    // 盤ごとに:「他セットから追加」して保存した盤と、「別のセットへ」で送った盤が同じ
    const want = {
      one: [[0, 1, 2, 4, 5], '[["川","世界一長い川は？","ナイル","",0],["","日本でいちばん長い川は？","信濃川","",0],["見出しだけ","この国旗はどこの国？","モルディブ",5,1],["理科","水の化学式は？","H2O","",0],["","日本一高い山は？","富士山","",0],["","大化の改新は何年？","645年","",0],["","世界でいちばん高い山は？","エベレスト","",0],0,0]'],
      old: [[0, 2], '[["","問題が表のマス？","はい","",0],["","日本でいちばん長い川は？","信濃川","",0],["理科","水の化学式は？","H2O","",0]]'],
      board: [[0, 1, 2], '[["歴史","鎌倉幕府を開いたのは？","源頼朝",10,0],["歴史","日本でいちばん長い川は？","信濃川",20,0],["歴史","江戸幕府を開いたのは？","徳川家康",30,0],["歴史","この国旗はどこの国？","モルディブ",40,1],["理科","水の化学式は？","H2O",10,0],["理科","光合成で出る気体は？","酸素",20,0]]'],
    };
    for (const k of Object.keys(want)) {
      const got = {};
      await E(seed);
      await load('qa');
      const list = await send(k, want[k][0]);
      if (k === 'one') { ok('送り先に1対1・ジャンル×点は出て、多答は出ない', /1対1の盤/.test(list) && /ジャンル盤/.test(list) && !/多答/.test(list), list); ok('前のセットの札に盤の形を足す', await db('saved_sets_meta/S/many/panel') === 'many' && await db('saved_sets_meta/S/board/panel') === 'board'); }
      if (k !== 'old') await shot(`3-send-${k}`);
      if (k === 'board') ok('見出しはジャンル×点には写らない', /見出し 1問/.test(await txt('#sm-overlay .ss-note')), await txt('#sm-overlay .ss-note'));
      const before = JSON.stringify(await db('saved_sets/S/qa'));
      await click('#sm-overlay .ss-go'); await W8(600);
      const s = await db(`saved_sets/S/${k}`);
      got.send = norm(Object.values(s.questions)[0].panels); got.sq = Object.values(s.questions)[0];
      ok(`${k}: コピー元はそのまま`, before === JSON.stringify(await db('saved_sets/S/qa')));
      ok(`${k}: 送った盤`, got.send === want[k][1], got.send);
      if (k === 'one') ok('あふれたら行が増える', s.design.gridRows === 3 && Object.values(s.questions)[0].design.gridRows === 3 && s.design.gridCols === 3, s.design);
      ok(`${k}: 札の未完成`, (await db(`saved_sets_meta/S/${k}/bad`)) === 0 && !!(await db(`saved_sets_meta/S/${k}/panel`)), await db(`saved_sets_meta/S/${k}`));
      await E(seed);
      await load(k); if (mob) { await E(() => App.CreatorMobile.showList()); await W8(200); }
      await merge('qa', want[k][0]);
      if (k !== 'old') await shot(`4-pick-${k}`);
      await go();
      if (k !== 'old') await shot(`5-merge-${k}`);
      ok(`${k}: 開いた盤は書いてある盤`, await E(() => App.Creator.editingIndex) === 0);
      await save();
      const m = Object.values((await db(`saved_sets/S/${k}`)).questions);
      got.mq = m[0];
      ok(`${k}: 取り込んだ盤も同じ`, m.length === 1 && norm(m[0].panels) === got.send, norm(m[0].panels));
      ok(`${k}: 遊び方の印も同じ`, ['panelQ', 'panelFront', 'panelStyle'].every(f => (got.sq[f] ?? null) === (got.mq[f] ?? null)) && JSON.stringify(Object.values(got.sq.c || {})) === JSON.stringify(Object.values(got.mq.c || {})), [got.sq.panelQ, got.sq.panelFront, got.mq.panelQ, got.mq.panelFront]);
      ok(`${k}: 縦×横も同じ`, (got.sq.design.gridRows || 0) === (got.mq.design.gridRows || 0));
    }

    // 入りきらない: ジャンル×点は形を変えず、残りを出す。移動は入った問題だけ消す
    await E(seed); await load('qb');
    await send('board', Array.from({ length: 24 }, (_, i) => i), true);
    ok('残りを押す前に出す', /残り 19問/.test(await txt('#sm-overlay .ss-note')), await txt('#sm-overlay .ss-note'));
    await shot('6-over'); await click('#sm-overlay .ss-go'); await W8(900);
    ok('移動: 入らなかった問題は残る', Object.values(await db('saved_sets/S/qb/questions')).filter(Boolean).length === 19 && Object.values((await db('saved_sets/S/board/questions/0/panels'))).length === 8, Object.values(await db('saved_sets/S/qb/questions')).filter(Boolean).length);
    // 埋まった盤だけのセットは、同じ形の新しい盤に
    await E(seed); await load('qa'); await send('full', [0, 4]); await click('#sm-overlay .ss-go'); await W8(600);
    let f = Object.values(await db('saved_sets/S/full/questions'));
    ok('埋まった盤は新しい盤に', f.length === 2 && norm(f[0].panels) === '[["","A？","a","",0],["","B？","b","",0]]' && f[1].panels[0].pq === '日本でいちばん長い川は？' && f[1].panelFront === 'a' && f[1].design.gridCols === 2 && (await db('saved_sets_meta/S/full/bad')) === 0, f);

    // まとめて貼り付けも同じ入れ方（書いてあるマスはそのまま、空きから）
    await E(seed); await load('one'); if (mob) await E(() => App.CreatorMobile.showEdit(0)); else await E(() => App.Creator.edit(0)); await W8(500);
    await E(() => { const t = document.getElementById('pb-paste-btn'); if (t) t.click(); else App.PanelBoard.openPaste(document.getElementById('pb-list')); }); await W8(300);
    await p.fill('#pb-paste-text', '花\t国花は？\t桜\t3'); await E(() => { document.getElementById('pb-paste-replace').checked = false; document.getElementById('pb-paste-ok').click(); }); await W8(500);
    ok('貼り付け: 空きの1つ目へ', (await cells())[1] === '花/国花は？/桜/3' && (await cells())[0] === '川/世界一長い川は？/ナイル/' && (await cells()).length === 6, (await cells()).join());
    await E(seed); await load('board'); if (mob) await E(() => App.CreatorMobile.showEdit(0)); else await E(() => App.Creator.edit(0)); await W8(500);
    await E(() => App.PanelBoard.openBoardPaste(document.getElementById('pbq-board'))); await W8(300);
    await p.fill('#pb-paste-text', '理科\t10\t水は？\tH2O\n音楽\t10\t第九の作曲者は？\tベートーベン'); await E(() => { document.getElementById('pb-paste-replace').checked = false; document.getElementById('pb-paste-ok').click(); }); await W8(500);
    const bp = await E(() => App.PanelBoard.readPanels(false).map(q => `${q.label}${q.pts}${q.answer}`).join());
    ok('貼り付け: 同じジャンルの同じ点のマスへ', bp === '歴史10源頼朝,歴史30徳川家康,理科10H2O,理科20酸素,音楽10ベートーベン', bp);

    // 多答のセットには出さない・カウントアップは今までどおり
    await E(seed); await load('many'); if (mob) { await E(() => App.CreatorMobile.showList()); await W8(200); }
    ok('多答は対象外', await E(() => App.SetMerge.target()) === null);

    // 保存したセットをまとめて送る: 写真は元のセットの物のまま・元に戻す
    await E(seed); await E(() => { __fakeDb.ref('saved_sets/S/qb/images').set([PIC.bg]); });
    const back = await E(() => JSON.stringify(App.SetPick.canon(__fakeDb._get('saved_sets/S/one'))));
    await E(() => { App.Dashboard.setsData = null; App.Dashboard._folder = ''; App.Dashboard.openSavedItems(); }); await W8(500);
    const pickLook = async () => { await click('#dash-sort .sp-pick'); await E(() => document.querySelector('#dash-set-list .dash-list-item').click()); await W8(400); const v = await look('#dash-set-list .sp-sel', '#dash-set-list .dash-list-item:not(.sp-sel)'); await click('#dash-sort .sp-pick'); return v; };
    const his = await pickLook(); ok('問題を選ぶ行はセットを選ぶ行と同じ見え方', JSON.stringify(mine) === JSON.stringify(his), JSON.stringify([mine, his]));
    const pick = async (key) => { await click('#dash-sort .sp-pick'); await E(() => [...document.querySelectorAll('#dash-set-list .dash-list-item')].find(x => x.querySelector('.item-title').textContent === '早押し 雑学').click()); await click('#sp-bar .sp-go'); await W8(500); await click(`#sm-overlay .sm-set[data-key="${key}"]`); await W8(300); };
    await pick('one');
    ok('まとめて送る時も写らない物を出す', /写らない：解説 1問・別解 1問/.test(await txt('#sm-overlay .ss-note')), await txt('#sm-overlay .ss-note'));
    await shot('7-setpick'); await click('#sm-overlay .ss-go'); await W8(700);
    let o = Object.values(await db('saved_sets/S/one/questions'))[0];
    ok('まとめて送る', o.panels[2].img === await E(() => PIC.b) && o.panels.filter(x => x.answer).length === 8, norm(o.panels));
    await click('#sv-undo button'); await W8(500);
    ok('まとめて送る → 元に戻す', back === await E(() => JSON.stringify(App.SetPick.canon(__fakeDb._get('saved_sets/S/one')))));
    await pick('qb'); await click('#sm-overlay .ss-go'); await W8(700);
    ok('一問一答どうしでも写真は元の物', (await db('saved_sets/S/qb/questions/25')).image === await E(() => PIC.b), (await db('saved_sets/S/qb/questions/25')).image);
    await ctx.close();
    return out;
  }));
  const all = res.flat();
  console.log(all.join('\n'));
  console.log(all.some(x => x.startsWith('NG')) ? 'qa cells NG' : 'qa cells all ok');
  await b.close();
  process.exit(all.some(x => x.startsWith('NG')) ? 1 : 0);
})();
