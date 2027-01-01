// 確認用: まとめ作成で入れた問題が、1問ずつ書く欄で作った問題と同じになる（2027-01-01 持ち主「2つとも直して」「どうやったら不整合が起きないか？という観点で」）
//   前は、ヒット＆ブローは全部の候補が当たりになって必ず「未完成」、多答はパネルの印が無くて「他セットから追加」にパネルの多答が出なかった。競馬は倍率が入らなかった
//   ・形式は「新しいセット」のカードから拾う。まとめ作成のある形式を足したら CASES に、文字と、同じ物を書く欄に入れる時の中身を足す（足さないと落ちる）
//   ・見る所: 保存した中身・一覧の札・未完成・開き直した中身・問題を開いて保存し直した中身・「他セットから追加」に並ぶセット
//   ・まとめて編集: 何も変えなければ1文字も変わらない。言葉を直しても、画像・見出し・点・マスの場所・書いた並びは残る
//   ・前のまとめ作成で保存した物も、開くと今の形で、言葉は1つも消えない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// text … まとめ作成の文字、hand … 書く欄に入れる物（c 言葉、on 印を付ける番号を押す順に、ans 正解の文、sides・side 流れる2択）。conf … 先に決めておくルール、write … 手書き
const N = (n) => Array.from({ length: n }, (_, i) => `答え${i + 1}`);
const QA = { text: '日本の首都は？\n東京\n\n別の行は？\nあ\nい\n\n正解なし', hand: [{ q: '日本の首都は？', ans: '東京' }, { q: '別の行は？', ans: 'あ、い' }, { q: '正解なし', ans: '' }] };
const PICK = { text: '山は？\n*富士山\n北岳\n\n二つは？\n*甲\n乙\n*丙\n\nまだ\nい\nろ', hand: [{ q: '山は？', c: ['富士山', '北岳'], on: [0] }, { q: '二つは？', c: ['甲', '乙', '丙'], on: [0, 2] }, { q: 'まだ', c: ['い', 'ろ'], on: [] }] };
const PREF = ['東京', '神奈川', '大阪', '愛知', '埼玉'];
const CASES = {
  free: [QA, { text: '首都は？\t東京\t\n標高は？\t3776', hand: [{ q: '首都は？', ans: '東京' }, { q: '標高は？', ans: '3776' }] }],
  num_group: [QA], slideshow: [QA],
  choice: [PICK, { text: '首都は？\t東京\t大阪\t京都\t\n二つは？\t*甲\t*乙\t丙', hand: [{ q: '首都は？', c: ['東京', '大阪', '京都'], on: [0] }, { q: '二つは？', c: ['甲', '乙', '丙'], on: [0, 1] }] }],
  slide_flow: [PICK], card_game: [PICK],
  slide_two: [{ text: '左右\n動物／植物\nクマ：動物\n\n分けて\n動物／植物\nライオン：動物\nバラ：植物\nなぞ：', hand: [{ q: '左右', c: ['クマ'], sides: ['動物', '植物'], side: [0] }, { q: '分けて', c: ['ライオン', 'バラ', 'なぞ'], sides: ['動物', '植物'], side: [0, 1] }] }],
  sort: [{ text: '小さい順\n1\n3\n5\n\n短い順\n短\n中くらい', hand: [{ q: '小さい順', c: ['1', '3', '5'], on: [0, 1, 2] }, { q: '短い順', c: ['短', '中くらい'], on: [0, 1] }] }],
  assoc_group: [{ text: '*すし\n酢飯\n握る\n\n兄\n年上\n\n*甲\n*乙\nヒント', hand: [{ ans: 'すし', c: ['酢飯', '握る'] }, { ans: '兄', c: ['年上'] }, { ans: '甲、乙', c: ['ヒント'] }] }],
  panel_many: [
    { text: '県は？\n東京\n大阪\n\n多いの\n' + N(12).join('\n') + '\n\n次は\nい', hand: [{ q: '県は？', c: ['東京', '大阪'] }, { q: '多いの', c: N(12) }, { q: '次は', c: ['い'] }] },
    { write: true, text: '県は？\t東京\t大阪\t', hand: [{ q: '県は？', c: ['東京', '大阪'] }] },
  ],
  rank_hb: [{ text: `多い県は？\n*${PREF[0]}\n${PREF[3]}\n*${PREF[1]}\n*${PREF[2]}\n${PREF[4]}\n\n印なし\nい\nろ\nは`, hand: [{ q: '多い県は？', c: [PREF[0], PREF[3], PREF[1], PREF[2], PREF[4]], on: [0, 2, 3] }, { q: '印なし', c: ['い', 'ろ', 'は'], on: [] }] }],
  rank_pick: [
    { text: `着順は？\n${PREF.join('\n')}\n\n三着まで\n${PREF[4]}\n*${PREF[0]}\n*${PREF[1]}\n*${PREF[2]}\n${PREF[3]}`, hand: [{ q: '着順は？', c: PREF, on: [0, 1, 2, 3, 4] }, { q: '三着まで', c: [PREF[4], PREF[0], PREF[1], PREF[2], PREF[3]], on: [1, 2, 3] }] },
    { conf: { rpBy: 'host' }, text: `本番で入れる\n${PREF.join('\n')}`, hand: [{ q: '本番で入れる', c: PREF, on: [] }] },
  ],
};
const bad = [], ng = (t, x) => bad.push(`${t}: ${x}`);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (mob) => {
    const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => {
      const wait = window.wait = (ms) => new Promise(r => setTimeout(r, ms));
      App.State.currentShowId = 'S';
      // 比べる形: 空（null・''・無い）は同じ、欄の並びは見ない。2つの作り方で違ってよいのは、足した時刻だけ
      const tidy = (v) => (Array.isArray(v) ? v.map(tidy) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter(k => v[k] !== null && v[k] !== undefined && v[k] !== '').map(k => [k, tidy(v[k])])) : v);
      window.flat = (qs, not = []) => qs.map(q => JSON.stringify(tidy(Object.fromEntries(Object.entries(q).filter(([k]) => !not.includes(k))))));
      window.LOOK = ['design']; // 見た目はセットで1つ。開き直した時に文字の大きさが入る形式がある（どちらの作り方でも同じ）
      window.begin = async (t, o) => {
        document.querySelectorAll('#ps-overlay').forEach(x => x.remove());
        App.Ui.showView(App.Ui.views.selectType); App.State.editingSetId = null;
        document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); await wait(350);
        document.querySelector('#ps-overlay .ps-go')?.click(); await wait(350);
        Object.assign(App.Data.currentConfig, o.conf || {});
        if (o.write) { App.PanelBoard.setWrite(true); App.Creator.renderForm('multi_written', { type: 'multi_written', panel: true, panelSay: true, panels: [] }); await wait(100); }
      };
      window.keep = async (key) => { // 保存して、その中身と札を取る
        const C = App.Creator; C.editingTitle = key; await C.save(); await wait(60);
        const id = App.State.editingSetId;
        return { id, set: JSON.parse(JSON.stringify(__fakeDb._get(`saved_sets/S/${id}`))), meta: JSON.parse(JSON.stringify(__fakeDb._get(`saved_sets_meta/S/${id}`))) };
      };
      window.openSet = async (id) => { App.Creator.loadSet(id, JSON.parse(JSON.stringify(__fakeDb._get(`saved_sets/S/${id}`)))); await wait(350); };
      window.others = async () => { // 「他セットから追加」に並ぶセットの名前
        const btn = [...document.querySelectorAll('#sm-pc-btn, .cs-barmerge')].find(x => x.getClientRects().length);
        if (!btn) return 'ボタンなし';
        btn.click(); await wait(250);
        const find = document.querySelector('#sm-overlay .sm-find'); if (find) { find.value = 'の'; find.oninput(); await wait(50); }
        const r = [...document.querySelectorAll('#sm-overlay .sm-set .sm-name')].map(e => e.textContent).sort().join();
        document.querySelectorAll('#sm-overlay').forEach(x => x.remove());
        return r;
      };
    });
    return p;
  };
  // 書く欄に1問ずつ入れる（画面の部品を押す）
  const byHand = async (hand) => {
    const C = App.Creator, put = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, all = (s) => [...document.querySelectorAll(s)];
    if (App.CreatorMobile.isMobile()) { App.CreatorMobile.showEdit(null); await wait(250); }
    for (const h of hand) {
      if (h.q) put(document.getElementById('question-text'), h.q);
      const t = C.currentType, many = document.getElementById('pb-list');
      if (/^free/.test(t)) put(document.getElementById('creator-text-answer'), h.ans);
      else if (many) { if (all('#pb-list .pb-row').length < h.c.length) App.PanelBoard.setCount(many, h.c.length); h.c.forEach((x, i) => put(all('#pb-list .pb-answer')[i], x)); }
      else {
        const [row, inp] = /^assoc/.test(t) ? ['.assoc-row', '.assoc-text-input'] : t === 'sort' ? ['.sort-row', '.sort-text-input'] : ['.choice-row', '.choice-text-input'];
        while (all(row).length < h.c.length) App.ItemGrid.addOne();
        if (C.blankCards()) await App.ItemGrid.setCount(C, h.c.length); // ドボンは枚数の数だけ札が並ぶので、枚数も同じにする
        const rows = all(row); h.c.forEach((x, i) => put(rows[i].querySelector(inp), x));
        if (h.ans !== undefined) put(document.getElementById('creator-assoc-answer'), h.ans);
        if (h.sides) { h.sides.forEach((x, i) => put(document.getElementById(`two-side-${i}`), x)); h.side.forEach((s, i) => rows[i].querySelector(`[data-side="${s}"]`).click()); }
        (h.on || []).forEach(i => rows[i].querySelector(t === 'sort' ? '.sort-rank-box' : '.choice-correct-chk').click());
      }
      C.add(); await wait(120);
      const same = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '空で始める'); if (same) { same.click(); await wait(300); }
    }
  };
  const p0 = await open(false);
  const types = await p0.evaluate(async () => {
    const out = [];
    for (const t of [...document.querySelectorAll('#select-type-view .type-select-card:not(.disabled)')].map(e => e.dataset.type)) { await begin(t, {}); if (App.Creator.listTools().bulk) out.push(t); }
    return out;
  });
  await p0.context().close();
  types.filter(t => !CASES[t]).forEach(t => ng(t, 'まとめ作成があるのに CASES に無い'));
  Object.keys(CASES).filter(t => !types.includes(t)).forEach(t => ng(t, 'まとめ作成が出ない'));

  // 1. 同じ物を2つの作り方で作って比べる。作ったセットは 2 で全部並べる
  const made = [];
  const jobs = types.filter(t => CASES[t]).flatMap(t => CASES[t].map((o, n) => async () => {
    const p = await open(n % 2 === 1), at = `${t}${n ? ` ${n + 1}` : ''}`;
    const r = await p.evaluate(async ([t, o, byHand]) => {
      const C = App.Creator, D = App.Data, out = {};
      for (const how of ['bulk', 'hand']) {
        await begin(t, o);
        if (how === 'bulk') {
          C._bulkDraft = {}; C.renderBulkPanel(); const ta = document.getElementById('creator-bulk-input'); ta.value = o.text; ta.oninput();
          out.say = document.querySelector('#creator-bulk-preview .bulk-n').innerText.replace(/\s+/g, ' ');
          C.runBulkAdd();
        } else await eval(byHand)(o.hand);
        await wait(80);
        const miss = D.createdQuestions.map(q => App.QuizCheck.missing(q).join('・'));
        const s = await keep(how), again = {};
        await openSet(s.id); again.open = flat(D.createdQuestions, LOOK); again.dirty = C.hasUnsavedWork();
        // 問題を1つずつ開いて閉じる → 保存し直す
        for (let i = 0; i < D.createdQuestions.length; i++) { C.edit(i); await wait(60); } C.update(); await wait(40);
        again.saved = flat((await keep(how)).set.questions, LOOK);
        // まとめて編集: 何も変えずに置き換える
        C._bulkMode = 'edit'; C.editingIndex = null; C.renderBulkPanel(); const e = document.getElementById('creator-bulk-input'); again.edit = e ? e.value : ''; again.left = C._bulkMine(C._bulkTarget()).length;
        e.oninput(); await C.runBulkEdit(); again.after = flat((await keep(how)).set.questions, LOOK);
        out[how] = { qs: flat(s.set.questions), body: flat(s.set.questions, LOOK), conf: flat([s.set.config], ['sameChoices', 'sameChoicesAsked'])[0], meta: flat([{ ...s.meta, size: 0, createdAt: 0, title: '' }])[0], bad: s.meta.bad, miss, set: s.set, m: s.meta, ...again };
      }
      return out;
    }, [t, o, `(${byHand})`]);
    await p.context().close();
    const { bulk: B, hand: H } = r, count = o.hand.length;
    const eq = (what, x, y) => { if (JSON.stringify(x) !== JSON.stringify(y)) { const i = Array.isArray(x) ? x.findIndex((v, i) => v !== y[i]) : -1; ng(at, `${what}が違う\n    まとめ作成 ${i < 0 ? x : x[i]}\n    1問ずつ　 ${i < 0 ? y : y[i]}`); } };
    if (B.qs.length !== count || H.qs.length !== count) ng(at, `${count}問のはずが まとめ作成 ${B.qs.length}問・1問ずつ ${H.qs.length}問`);
    eq('保存した中身', B.qs, H.qs); eq('未完成', B.miss, H.miss); eq('一覧の札', B.meta, H.meta); eq('ルール', B.conf, H.conf);
    if (count - B.miss.filter(Boolean).length < 1) ng(at, `全部が未完成（${B.miss}）`);
    eq('まとめて編集の文字', B.edit, H.edit);
    [B, H].forEach((x, i) => { const w = i ? '1問ずつ' : 'まとめ作成';
      if (x.dirty) ng(at, `${w}: 開いただけで「変わった」`);
      [['open', '開き直すと変わる'], ['saved', '問題を開いて保存し直すと変わる'], ['after', '何も変えずにまとめて編集すると変わる']].forEach(([k, why]) => { const d = x[k].findIndex((v, j) => v !== x.body[j]); if (d >= 0 || x[k].length !== count) ng(at, `${w}: ${why}\n    前 ${x.body[d]}\n    後 ${x[k][d]}`); }); });
    made.push({ at, B, H });
  }));
  const pool = (js) => Promise.all(Array.from({ length: 4 }, async () => { while (js.length) try { await js.shift()(); } catch (e) { ng('止まった', String(e.message).split('\n').slice(0, 2).join(' ')); } }));
  await pool(jobs);

  // 2. 作ったセットを全部並べた番組で、「他セットから追加」に出るセットが同じ
  const sets = {}; made.forEach(({ at, B, H }) => { sets[`${at}のまとめ`] = B; sets[`${at}の1問ずつ`] = H; });
  const fill = (p) => p.evaluate((sets) => Object.entries(sets).forEach(([k, x]) => { __fakeDb.ref(`saved_sets/S/${k}`).set({ ...x.set, title: k }); __fakeDb.ref(`saved_sets_meta/S/${k}`).set({ ...x.m, title: k }); }), sets);
  await pool(made.map(({ at }) => async () => {
    const p = await open(false); await fill(p);
    const got = await p.evaluate(async (ks) => { const out = []; for (const k of ks) { await openSet(k); out.push(await others()); } return out; }, [`${at}のまとめ`, `${at}の1問ずつ`]);
    const [x, y] = got.map(s => s.split(',').filter(k => !k.startsWith(`${at}の`)).join()), pair = got[0].includes(`${at}の1問ずつ`) && got[1].includes(`${at}のまとめ`);
    if (x !== y) ng(at, `「他セットから追加」が違う\n    まとめ作成 ${x}\n    1問ずつ　 ${y}`);
    if (!pair) ng(at, `「他セットから追加」に、もう一方の作り方のセットが出ない（${got.join(' | ')}）`);
    await p.context().close();
  }));

  // 3. 前のまとめ作成で保存した物・1問ずつ作った物を、まとめて編集で直す
  await pool([false, true].map(mob => async () => {
    const p = await open(mob), at = mob ? 390 : 1280;
    const r = await p.evaluate(async () => {
      const C = App.Creator, D = App.Data, out = [], ok = (n, v, x) => { if (!v) out.push(`${n} → ${typeof x === 'string' ? x : JSON.stringify(x)}`); };
      const base = { points: 1, loss: 0, timeLimit: 0, layout: 'top', align: 'center', cAlign: 'left', design: {}, specialMode: 'none' };
      const put = async (id, conf, questions) => { const set = { title: id, createdAt: 1, config: conf, questions: questions.map(q => ({ ...base, ...q })) }; __fakeDb.ref(`saved_sets/S/${id}`).set(JSON.parse(JSON.stringify(set))); __fakeDb.ref(`saved_sets_meta/S/${id}`).set(JSON.parse(JSON.stringify(App.Dashboard.buildSetMeta(set)))); };
      const edit = async (f) => { C._bulkMode = 'edit'; C._bulkDraft = {}; C.renderBulkPanel(); const ta = document.getElementById('creator-bulk-input'); const was = ta.value; ta.value = f(was); ta.oninput(); const go = C.runBulkEdit(); await wait(250); [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '消して置き換える')?.click(); await go; return was; };
      const Q = (i = 0) => D.createdQuestions[i];
      // 前のまとめ作成の多答（パネルの印なし・手書きも）
      const old = [{ type: 'multi_oral', q: '県は？', c: ['東京', '大阪'], correct: ['東京', '大阪'], commentary: '解説' }, { type: 'multi_oral', q: '川は？', c: ['信濃川'], correct: ['信濃川'] }];
      await put('前の多答の', { mode: 'turn' }, old); await put('今の多答の', { mode: 'turn' }, [{ type: 'multi_oral', q: 'x', panel: true, panelSay: true, panels: [{ label: '', answer: 'a', pts: '' }], c: ['a'], correct: ['a'] }]);
      await put('前の手書きの', { mode: 'turn' }, [{ type: 'multi_written', q: '県は？', c: ['東京'], correct: ['東京'] }]);
      await put('前のランキングの', { mode: 'turn', scoreType: 'pos', posPts: [3, 2, 1] }, [{ type: 'ranking_oral', q: '大きい県', c: ['北海道', '岩手'], correct: ['北海道', '岩手'] }]);
      const saved = JSON.stringify(__fakeDb._get('saved_sets/S/前の多答の'));
      await openSet('前の多答の');
      ok('前の多答: 開くとパネルの多答', D.createdQuestions.every(q => App.PanelBoard.is(q) && q.panelSay), Q());
      ok('前の多答: 言葉と解説が残る', JSON.stringify(D.createdQuestions.map(q => [q.q, q.panels.map(p => p.answer), q.commentary || ''])) === JSON.stringify(old.map(q => [q.q, q.c, q.commentary || ''])), D.createdQuestions);
      ok('前の多答: 遊ぶ時と同じ盤', flat([App.PanelBoard.asGrid(old[0])])[0] === flat([Object.fromEntries(Object.entries(Q()).filter(([k]) => k in App.PanelBoard.asGrid(old[0])))])[0], Q());
      ok('前の多答: 開いただけで保存を聞かない', !C.hasUnsavedWork(), 'dirty');
      ok('前の多答: 開いただけで保存した物を書き換えない', JSON.stringify(__fakeDb._get('saved_sets/S/前の多答の')) === saved, '');
      const list = await others();
      ok('前の多答: 他セットから追加', ['今の多答の', '前の手書きの', '前のランキングの'].every(k => list.split(',').includes(k)), list);
      await openSet('今の多答の'); const list2 = await others(); ok('今の多答: 前の多答も出る', list2.split(',').includes('前の多答の'), list2);
      App.SetMerge.importQuestions(old); ok('取り込んだ前の多答も同じ形', D.createdQuestions.length === 3 && D.createdQuestions.every(q => q.panel && q.panelSay), D.createdQuestions);
      await openSet('前の手書きの'); ok('前の手書き: 手書きのまま', Q().type === 'multi_written' && App.PanelBoard.is(Q()), Q());
      await openSet('前のランキングの'); { const c = App.Data.currentConfig, g = Q().panels.map((x, i) => App.PanelBoard.cellPts(c, Q(), x, i)).join(); ok('ランキング: 今の形で開いても「順位ごと」の点', c.scoreType === 'pos' && g === '3,2', `${c.scoreType} ${g}`); }
      // 前のまとめ作成のヒット＆ブロー（全部が当たり）: 並びは消さず、まとめて編集で印を外せば完成
      await put('前のヒットの', { mode: 'normal' }, [{ type: 'sort', rp: 'hb', q: '県は？', c: ['い', 'ろ', 'は', 'に'], correct: 'ABCD', shuffle: true, initialOrder: 'random' }]);
      await openSet('前のヒットの'); ok('前のヒット＆ブロー: 並びが残る', Q().correct === 'ABCD' && Q().c.join('') === 'いろはに', Q());
      const hb = await edit(t => t.replace('*に', 'に')); ok('前のヒット＆ブロー: 印を外すと完成', hb === '県は？\n*い\n*ろ\n*は\n*に' && Q().correct === 'ABC' && !App.QuizCheck.missing(Q()).length, [hb, Q()]);
      // 1問ずつ作った物をまとめて編集
      await put('盤の', { mode: 'turn' }, [{ type: 'multi_oral', q: '県は？', panel: true, panelSay: true, panelShape: { c: 3, set: true }, c: ['東京', '', '大阪', '', '', ''], correct: ['東京', '', '大阪', '', '', ''],
        panels: [{ label: '首都', answer: '東京', pts: 5 }, { label: '', answer: '', pts: '', blank: true }, { label: '', answer: '大阪', pts: 2, fimg: 'IMG' }, { label: '', answer: '', pts: '', blank: true }, { label: '', answer: '', pts: '', blank: true }, { label: '', answer: '', pts: '', blank: true }] }]);
      await openSet('盤の'); await edit(t => t.replace('大阪', '大阪府') + '\n京都');
      ok('多答: 見出し・点・画像・場所が残り、盤と答えがそろう', JSON.stringify(Q().panels.map(x => [x.label, x.answer, x.pts, x.fimg || '', !!x.blank])) === JSON.stringify([['首都', '東京', 5, '', false], ['', '', '', '', true], ['', '大阪府', 2, 'IMG', false], ['', '京都', '', '', false], ['', '', '', '', true], ['', '', '', '', true]]) && Q().c.join() === '東京,,大阪府,京都,,', Q());
      await put('並べ替えの', { mode: 'normal' }, [{ type: 'sort', q: '順に', c: ['三', '一', '二'], cImg: ['P3', 'P1', 'P2'], correct: 'BCA', shuffle: false, initialOrder: 'fixed' }]);
      await openSet('並べ替えの'); const so = await edit(t => t.replace('二\n三', '三\n二つ') + '\n四');
      ok('並べ替え: 書いた並びと画像は残り、順番だけ替わる', so === '順に\n一\n二\n三' && Q().c.join() === '三,一,二つ,四' && Q().correct === 'BACD' && Q().cImg.slice(0, 2).join() === 'P3,P1' && Q().shuffle === false, Q());
      await put('競馬の', { mode: 'normal', rpStake: 'stake' }, [{ type: 'sort', rp: 'bet', bets: ['tan', 'tri'], odds: { tan: 9.9, tri: 17.4 }, q: '着順', c: ['い', 'ろ', 'は', 'に'], correct: 'CAB', shuffle: false, initialOrder: 'fixed' }]);
      await openSet('競馬の'); await edit(t => t + '\nほ');
      ok('競馬: 3着までの印と馬の並びが残り、入れた倍率はそのまま・最初の値は頭数で', Q().c.join('') === 'いろはにほ' && Q().correct === 'CAB' && Q().odds.tan === 9.9 && Q().odds.tri === App.RankPick.defaultOdds({ ...Q(), correct: '' }, 'tri'), Q());
      await put('画像の', { mode: 'buzz' }, [{ type: 'free_oral', q: '', image: 'IMG', correct: ['東京'] }, { type: 'free_oral', q: '次', correct: ['い'] }]);
      await openSet('画像の'); const im = await edit(t => t.replace('い', 'ろ'));
      ok('画像だけの問題は、まとめて編集で崩れない', im === '次\nい' && Q(0).q === '' && Q(0).correct[0] === '東京' && Q(1).correct[0] === 'ろ', [im, D.createdQuestions]);
      // 一覧の番号は当たりだけ
      ok('一覧: 当たりだけに番号', App.CreatorScript.listTags({ type: 'sort', rp: 'hb', c: ['い', 'ろ', 'は'], correct: 'CA' }).map(x => `${x.n || ''}${x.s}`).join() === '1は,2い,ろ', App.CreatorScript.listTags({ type: 'sort', rp: 'hb', c: ['い', 'ろ', 'は'], correct: 'CA' }));
      // 書く欄に入らない数は、まとめ作成でも読まない（開いた時に消えるため）
      await begin('sort', {}); const over = C.parseBulkText('多い\n' + Array.from({ length: 21 }, (_, i) => i).join('\n'), C._bulkTarget()); ok('上限: 21個の並べ替え', over.skipped === 1 && !over.items.length, over);
      await begin('choice', {}); const gap = C.parseBulkText('\t東京\t大阪\t京都\n首都は？\t東京\t\t大阪', C._bulkTarget()); ok('表計算: 1列目が空の行は読まず、途中の空の列は飛ばす', gap.skipped === 1 && gap.items.length === 1 && gap.items[0].c.join() === '東京,大阪', gap);
      return out;
    });
    r.forEach(x => ng(at, x));
    await p.context().close();
  }));
  await b.close();
  bad.forEach(x => console.log('NG  ' + x));
  console.log(bad.length ? 'bulk same NG' : `bulk same ok（${types.length}形式）`);
  process.exit(bad.length ? 1 : 0);
})();
