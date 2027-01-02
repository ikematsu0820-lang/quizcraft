// 試験の部品: 本物の司会者の画面を最後まで進めて、モニターへ送った場面を順に控える（scene_match.js が使う）
//   見本の問題（FIX）は形式選びの札（index.html の .type-select-card）ごとに1つ。新しい形式を足した時は、ここにも足す
const IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#468"/></svg>');
const cells = (l) => ({ panels: l, c: l.map(p => p.answer), correct: l.map(p => p.answer) });
const GENRE = cells(['歴史', '地理', '科学'].flatMap((g, i) => [10, 20].map((pts, k) => ({ label: g, pts, pq: `${g}の問題${k + 1}`, answer: ['織田信長', '徳川家康', '琵琶湖', '富士山', '酸素', '水素'][i * 2 + k] }))));
const ONE = cells([['鮪', 'まぐろ'], ['鰯', 'いわし'], ['鯖', 'さば'], ['鯛', 'たい']].map(([a, b]) => ({ label: a, pq: `「${a}」の読み方は？`, answer: b, pts: '' })));
const MANY = cells(['東京', '神奈川', '大阪', '愛知'].map(a => ({ label: '', answer: a, pts: '' })));
const HORSES = ['いちご', 'りんご', 'みかん', 'ぶどう', 'もも'];
// フリー（deck.js）の画面: 順に出る物・正解で出る物・消える物・押した人を1つずつ
const dkText = (id, t, look, x, y, w, h, o) => ({ id, k: 'text', t, look, x, y, w, h, ...o });
const DECK = {
  choice: { type: 'choice', q: '陸でいちばん重い動物は？', c: ['ライオン', 'ゾウ', 'カバ', 'サイ'], correct: [1], correctIndex: 1, shuffle: false, points: 10, isQNumHidden: true, isResHidden: true,
    dk: { v: 1, items: [dkText('a', '陸でいちばん重い動物は？', 'plate', 80, 50, 1440, 180), ...[0, 1, 2, 3].map(i => ({ id: 'c' + i, k: 'choice', i, x: 80 + (i % 2) * 740, y: 280 + Math.floor(i / 2) * 280, w: 700, h: 240 })), dkText('b', 'ヒント 鼻が長い', 'tag', 500, 800, 600, 80, { on: 1, off: 'ans' })] } },
  buzz: { type: 'free_oral', q: 'この動物の名前は？', correct: ['キリン'], points: 20, isQNumHidden: true,
    dk: { v: 1, items: [dkText('a', 'この動物の名前は？', 'plate', 80, 50, 1440, 150), { id: 'i', k: 'img', src: IMG, x: 80, y: 240, w: 700, h: 560, frame: true }, dkText('h', '首が長い', 'row', 840, 260, 680, 110, { on: 1, fx: 'slide' }), dkText('n', 'キリン', 'band', 840, 560, 680, 200, { on: 'ans', fx: 'pop' }), { id: 'w', k: 'name', x: 1100, y: 790, w: 420, h: 80 }] } },
  slide: { type: 'slide', q: '動物クイズ', isQNumHidden: true, isResHidden: true, isAnsHidden: true,
    dk: { v: 1, items: [dkText('a', '動物クイズ', 'plate', 200, 300, 1200, 200, { fx: 'pop' }), dkText('b', '全3問', 'tag', 500, 540, 600, 90, { on: 1 }), { id: 's', k: 'score', x: 560, y: 660, w: 480, h: 220 }] } },
};
exports.DECK = DECK;
exports.IMG = IMG;
exports.FIX = {
  deck: DECK.choice,
  free: { type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] },
  assoc_group: { type: 'assoc_oral', q: '', c: ['黄色い', '細長い', '猿が好き'], correct: ['バナナ'] },
  choice: { type: 'choice', q: '日本一大きい湖は？', c: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], correct: [1], correctIndex: 1, shuffle: false },
  sort: { type: 'sort', q: '北から順に', c: ['東京', '北海道', '沖縄', '大阪'], correct: 'BADC', shuffle: false },
  num_group: { type: 'free_written', q: '富士山の高さは？', correct: ['3776'], unit: 'm' },
  panel_quiz: { type: 'multi_oral', panel: true, q: '魚の漢字', panelQ: true, panelFront: 'a', ...ONE },
  panel_genre: { type: 'multi_oral', panel: true, panelStyle: 'board', panelQ: true, q: 'なんでもクイズ', ...GENRE },
  panel_many: { type: 'multi_oral', panel: true, panelSay: true, q: '人口の多い都府県', ...MANY },
  card_game: { type: 'choice', mode: 'dobon', q: '海なし県は？ 海のある県はドボン', c: ['長野', '群馬', '千葉', '岐阜'], correct: [2], shuffle: false },
  card_sum: { type: 'numgame', q: '山の高さ', ngRule: 'blackjack', target: 6000, unit: 'm', items: [['富士山', 3776], ['槍ヶ岳', 3180], ['高尾山', 599], ['筑波山', 877], ['大山', 1729], ['御嶽山', 3067]].map(([name, value]) => ({ name, value })) },
  rank_pick: { type: 'sort', rp: 'bet', bets: ['tan', 'tri'], q: '売上ランキング', c: HORSES, correct: 'BADCE', shuffle: false, initialOrder: 'fixed' },
  rank_rl: { type: 'sort', rp: 'rl', q: '大雪で話題になったのは？', c: [], correct: '0:0,1:3', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['東日本', '西日本'] }, { x: 0.5, r: 1, c: 4, w: ['北海道', '新潟', '大阪', '秋田'] }] } },
  rank_hb: { type: 'sort', rp: 'hb', q: '興行収入の順', c: HORSES, correct: 'BAC', shuffle: false },
  slideshow: { type: 'free_written', q: 'このロゴの会社は？', correct: ['リンゴ社'] },
  slide_flow: { type: 'choice', q: '南半球の国は？', c: ['フランス', 'ブラジル', 'カナダ', 'エジプト'], correct: [1], correctIndex: 1, shuffle: false },
  slide_two: { type: 'choice', q: '湖か国か', sides: ['湖', '国'], c: ['琵琶湖', 'カナダ', 'サロマ湖', '中国', '霞ヶ浦'], correct: '01010', shuffle: false },
};
// 同じ形式でも、ルールで場面が変わる物: [名前, 札, 設定の違い, 問題の違い]
exports.MORE = [
  ['deck 早押し', 'deck', {}, { ...DECK.buzz, c: null, correctIndex: null, isResHidden: null }],
  ['deck 画面だけ', 'deck', {}, { ...DECK.slide, c: null, correct: null, correctIndex: null, points: null }],
  ['free 一斉の手書き', 'free', { mode: 'normal' }, { type: 'free_written' }],
  ['free 順番', 'free', { mode: 'turn' }],
  ['free ソロ', 'free', { mode: 'solo' }],
  ['free 早押しの手書き', 'free', { mode: 'buzz' }, { type: 'free_written' }],
  ['card 発表なし', 'card_game', { winnerShow: 'off' }],
  ['card 番号だけ', 'card_game', {}, { c: ['長野', '', '', ''] }],
  ['free 指名', 'free', { mode: 'nominate' }],
  ['free 得点の画面も', 'free', { winnerShow: 'scores' }],
  ['free 読み上げ', 'free', { readAloud: true }],
  ['choice 順番', 'choice', { mode: 'turn' }],
  ['choice 得点の画面も', 'choice', { winnerShow: 'scores' }],
  ['sort 順番', 'sort', { mode: 'turn' }],
  ['assoc 一斉の手書き', 'assoc_group', { mode: 'normal' }, { type: 'assoc_written' }],
  ['assoc 順番', 'assoc_group', { mode: 'turn' }],
  ['panel 1対1 早押し', 'panel_quiz', { mode: 'buzz' }],
  ['panel 1対1 済の札', 'panel_quiz', { panelOpen: 'done' }],
  ['panel 1対1 問題文が表', 'panel_quiz', {}, { panelFront: 'q', panelQ: null }],
  ['panel 見出しだけ', 'panel_quiz', {}, { panelQ: null, panelFront: null, ...cells(['文学', '社会'].map((label, i) => ({ label, answer: ['夏目漱石', '東京'][i], pts: 10 }))) }],
  ['panel ジャンル 問題文なし', 'panel_genre', {}, { panelQ: null, ...cells(GENRE.panels.map(p => ({ ...p, pq: '' }))) }],
  ['panel ジャンル 早押し', 'panel_genre', { mode: 'buzz' }],
  ['panel 多答 手書き', 'panel_many', { mode: 'nominate' }, { type: 'multi_written' }],
  ['前の多答の一覧', 'panel_many', {}, { panel: null, panelSay: null, panels: null }],
  ['rank 下から1つずつ', 'rank_pick', { rpReveal: 'one' }],
  ['rank 一度に', 'rank_pick', { rpReveal: 'all' }],
  ['rank_rl 賭けない', 'rank_rl', { rpStake: 'fixed' }],
  ['rank_rl 前の盤', 'rank_rl', {}, { rlBoard: null, correct: '秋田' }],
  ['rank_hb 順番', 'rank_hb', { rpHbTurn: 'turn' }],
  ['slideshow 順番', 'slideshow', { mode: 'turn' }, { type: 'free_oral' }],
  ['slideshow 正解の発表なし', 'slideshow', { slideNoReveal: true }],
  ['slide_flow 早い者勝ち', 'slide_flow', { flowBy: 'grab', flowLoss: 5, flowHide: true }],
  ['slide_flow 正解2枚', 'slide_flow', {}, { correct: [1, 3], multiCorrect: true }],
  ['第○問を出さない', 'free', {}, { isQNumHidden: true }],
  ['正解を出さない', 'choice', {}, { isAnsHidden: true }],
  ['解答を出さない', 'choice', {}, { isResHidden: true }],
  ['賭ける', 'choice', { scoreType: 'bet', mode: 'normal' }, { title: '日本史' }],
  // 解説を次の画面に（多答・ジャンル×点・ドボン・競馬・数字予想は、書いてあればいつも）
  ['解説 次の画面', 'free', { rvNote: 'next', winnerShow: 'scores' }, { commentary: '標高3,776m。' }],
  ['解説 一斉', 'choice', { rvNote: 'next', mode: 'normal' }, { commentary: '滋賀県にある。' }],
  ['解説 一緒に', 'choice', {}, { commentary: '滋賀県にある。' }],
  ['解説 多答', 'panel_many', {}, { commentary: '2020年の国勢調査。' }],
  ['解説 ルーレット', 'rank_rl', {}, { commentary: '12月に大雪。' }],
  ['解説 ジャンル', 'panel_genre', {}, { commentary: '出典は教科書。' }],
  ['解説 ドボン', 'card_game', {}, { commentary: '海なし県は8つ。' }],
  ['解説 競馬 下から1つずつ', 'rank_pick', { rpReveal: 'one' }, { commentary: '2025年の売上。' }],
  ['解説 数字予想', 'num_group', {}, { commentary: '剣ヶ峰の高さ。' }],
  ['数字予想 超えたら失格', 'num_group', { nearOver: 'out', scoreType: 'near' }],
  ['択一 正解の数で競う', 'choice', { mode: 'normal', multiMost: true }, { correct: [1, 2], multiCorrect: true }],
  ['陣取り', 'free', { mode: 'buzz', gameType: 'territory', tpRows: 3, tpCols: 3 }, { tpCell: 0 }],
];
exports.NAMES = ['さくら', 'けんた', 'みさき', 'ゆうた'];

// 「新しいセット」には並ばないが、前に作ったセットと下書きを今までどおり開いて遊べる形式（2027-01-02 持ち主「問題としてあるのがそもそもおかしい」）
//   ここに書いてある物だけが、札の無いまま FIX にあってよい（scene_match.js が見る）。全部の形式を見る試験は types と start を使うと、両方を見る
exports.OLD = ['deck'];
exports.types = async (p) => (await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled, .hidden)')].map(x => x.dataset.type))).concat(exports.OLD);
// 「新しいセット」の画面から、その形式を開く（札があれば札を押す）
exports.start = (p, t) => p.evaluate(([t, old]) => { const c = document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`); if (c) c.click(); else if (old.includes(t)) App.Creator.initWithType(t); else throw new Error(`「新しいセット」に ${t} が無い`); }, [t, exports.OLD]);
// 形式の札を押して、その形式の最初の設定と見た目をもらう
exports.pick = async (p, card) => {
  await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
  await exports.start(p, card);
  await p.waitForTimeout(700);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click());
  await p.waitForTimeout(500);
  return p.evaluate(() => JSON.parse(JSON.stringify({ conf: App.Data.currentConfig || {}, look: App.CreatorMobile.dress({}, null) })));
};

// 本物の司会者の画面とモニターを枠で開き、1問を最後まで進める。shot(名前) … 場面が変わるたびに呼ぶ
//   live … design_live.js 用: 解答者の画面も開き、1人目は不正解・2人目は正解にして、最終結果まで進める。途中で出た部品の見た目を全部 log.seen に残す
exports.run = async (p, conf, qs, title, shot, max = 40, live = false) => {
  await p.evaluate(([conf, qs, title, names, live]) => {
    document.getElementById('sm-real')?.remove();
    const store = window.__trialStore = window.LocalDb.createStore(), db = window.LocalDb.client(store);
    db.ref('test_sets/TEST-S1').set({ title, config: conf, questions: qs });
    const box = document.createElement('div'); box.id = 'sm-real';
    box.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#000';
    box.innerHTML = '<iframe class="h" style="position:absolute;left:0;top:0;width:1280px;height:720px;opacity:0"></iframe><iframe class="m" style="position:absolute;left:0;top:0;width:1280px;height:720px;border:0"></iframe>';
    document.body.appendChild(box);
    if (live) box.insertAdjacentHTML('afterbegin', '<iframe class="p" style="position:absolute;left:0;top:0;width:390px;height:760px;border:0"></iframe>');
    box.querySelector('.h').src = `${location.pathname}?local=1&testHost=TEST-S1&tp=0&sid=S`;
    window.__sm = { store, db, names, n: 0, live, nth: live ? 0 : 1 }; // nth … 判定した人数（live でない時は、1人目から正解）
  }, [conf, qs, title, exports.NAMES, live]);
  for (let k = 0; k < 60; k++) { await p.waitForTimeout(150); if (await p.evaluate(() => { const r = (__sm.store.root.rooms || {})['TEST-S1']; const W = document.querySelector('#sm-real .h').contentWindow; return !!(r && r.status && W.App && (W.App.Data.studioQuestions || []).length); })) break; }
  await p.evaluate(() => {
    __sm.names.forEach((name, i) => __sm.db.ref(`rooms/TEST-S1/players/s${i + 1}`).set({ name, joinedAt: i + 1, isAlive: true, periodScore: [3, 1, 2, 0][i], totalScore: [3, 1, 2, 0][i], periodTime: 0 }));
    __sm.ev = [];
    const note = () => { const r = __sm.store.root.rooms['TEST-S1'], x = r && r.status && JSON.stringify({ status: r.status, players: r.players || {} }); if (x && x !== __sm.ev[__sm.ev.length - 1]) __sm.ev.push(x); };
    __sm.watch = setInterval(note, 40); __sm.db.ref('rooms/TEST-S1/status/step').on('value', note); // 段が替わった時は必ず残す（混むと、40ミリ秒おきでは短い段を見落とす）
    if (__sm.live) document.querySelector('#sm-real .p').src = `${location.pathname}?local=1&room=TEST-S1&autoName=${encodeURIComponent('はると')}`;
    document.querySelector('#sm-real .m').src = `${location.pathname}?local=1&embed=1&vcode=TEST-S1`;
  });
  await p.waitForTimeout(1800);
  if (live) await p.evaluate(() => { // 見えている部品の見た目（進行の段ごと）。0.5秒より短い途中の色は数えない
    const T = __sm.seen = new Map();
    const P = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderTopWidth', 'boxShadow', 'fontSize', 'fontFamily', 'textAlign', 'writingMode', 'animationName', 'webkitTextStrokeWidth', 'justifyContent', 'alignItems'];
    const clean = (c) => String(c || '').split(/\s+/).filter(Boolean).join('.');
    const look = (k, root) => {
      const F = document.querySelector('#sm-real .' + k), W = F.contentWindow, D = W && W.document; if (!D || !D.body) return;
      const st = ((__sm.store.root.rooms['TEST-S1'] || {}).status || {}).step;
      D.querySelectorAll(root).forEach(R => [R, ...R.querySelectorAll('*')].forEach(e => {
        if (/^(SCRIPT|STYLE|IFRAME)$/.test(e.tagName) || !e.getClientRects().length || e.closest('[id*=timer], [class*=timer], .tv-root, [id*=qr], canvas')) return;
        const cs = W.getComputedStyle(e); if (cs.visibility === 'hidden') return;
        const txt = [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.data.trim()).join('').replace(/\d+(\.\d+)?秒/g, '秒');
        const sig = k + '|' + st + '|' + e.tagName + '#' + e.id + '.' + clean(typeof e.className === 'string' ? e.className : '') + '|' + txt + '|' + P.map(x => cs[x]).join('|');
        T.set(sig, (T.get(sig) || 0) + 1);
      }));
    };
    __sm.look = setInterval(() => { try { look('m', '#viewer-content'); look('h', '#host-control-view, .qd-ov'); look('p', '#respondent-view, #player-game-view, #player-view, .view:not(.hidden)'); } catch (e) { /* 読み込みの途中 */ } }, 170);
  });
  if (live) await p.waitForTimeout(1100); // 参加の画面も見る
  const log = [];
  if (!max) return log; // max 0 … 開くだけ。進めるのは呼んだ試験が自分で（deck_play.js）
  let last = '', more = 0;
  for (let i = 0; i < max; i++) {
    const now = await p.evaluate(() => {
      const W = document.querySelector('#sm-real .h').contentWindow, r = __sm.store.root.rooms['TEST-S1'];
      return { status: r.status, players: r.players, btn: (W.document.getElementById('console-btn-phase-main') || {}).textContent || '', step: W.App.Studio.currentStepId };
    });
    const { timer, answerTimer, judgeCue, ...sig } = now.status || {};
    const key = JSON.stringify(sig);
    if (key !== last) { last = key; log.push(now); if (shot) { await p.waitForTimeout(900); now.shot = await shot(log.length); } }
    const act = await p.evaluate(() => {
      const W = document.querySelector('#sm-real .h').contentWindow, D = W.document, S = W.App.Studio, RT = __sm.store.root.rooms['TEST-S1'];
      const st = RT.status, ps = RT.players || {}, conf = W.App.Data.currentConfig || {}, q = (W.App.Data.studioQuestions || [])[W.App.State.currentQIndex] || {};
      const put = (path, v) => __sm.db.ref(`rooms/TEST-S1/${path}`).set(v);
      const nth = __sm.nth, live = __sm.live, id0 = `s${live ? nth + 1 : 1}`;
      const main = () => { const b = D.getElementById('btn-phase-main'); b.disabled = false; const t = b.textContent; b.click(); return `main:${t}`; };
      const dlg = D.querySelector('.qd-ov:not(.sh-out)');
      if (dlg) { if (/すべて終了/.test(dlg.textContent)) return 'end'; dlg.querySelector('.qd-ok')?.click(); return 'dlg'; }
      if ((D.getElementById('btn-phase-main') || {}).textContent === '次を出す') return main(); // フリー: 順に出す物を、先に全部出す
      if (live && (D.getElementById('btn-phase-main') || {}).textContent === '終える') return 'stop'; // 最終結果を全部出した
      const tos = !S.isTurnOrderConfirmed && (D.querySelector('#turn-order-setup .tos-ok') || (conf.mode === 'solo' && [...D.querySelectorAll('#turn-order-setup *')].find(x => x.onclick && /さくら/.test(x.textContent))));
      if (tos) { tos.click(); return 'turn order'; }
      const label = (D.getElementById('btn-phase-main') || {}).textContent || '';
      if (/^(次の問題へ|最終結果へ|次のセットへ)$/.test(label)) return 'end';
      const ansOf = App.MonitorStage.answersFor(q, conf);
      if (st.bet && !__sm.bet) { __sm.bet = 1; Object.keys(ps).forEach(k => put(`players/${k}/bet`, { q: st.qIndex, v: 1 })); return 'bet'; }
      const buzz = () => { put(`players/${id0}/buzzTime`, { '.sv': 'timestamp' }); put(`players/${id0}/buzzPressAt`, { '.sv': 'timestamp' }); if (/written$/.test(q.type || '')) put(`players/${id0}/lastAnswer`, ansOf[0]); return 'buzz'; };
      if (W.App.Territory && W.App.Territory.isOn(conf) && st.tp && st.step === 'answering') {
        const T = W.App.Territory, t = T.tp;
        if (t.phase === 'open') { T.askPlayer('s1'); return 'tp:ask'; }
        if (t.phase === 'pick') { T.choose(T.remaining()[0]); return 'tp:choose'; }
        if (t.phase === 'judge') { T.judge(true); return 'tp:ok'; }
        return 'end';
      }
      if (st.step === 'panelboard') {
        const pb = S._pb;
        if (pb.finished) return main();
        if (nth >= 2) { if (S.pbEnd) { S.pbEnd(); return 'pbEnd'; } return main(); }
        if (!S.pbAnswerer()) { if (conf.mode === 'buzz') return buzz(); S.nominatePlayer(id0); return 'nominate'; }
        if (pb.say) { __sm.nth++; if (!nth) { S.pbJudge(false); return 'say ng'; } S.pbSelect(0); return 'say'; }
        if (pb.sel === null) { S.pbSelect(0); return 'select'; }
        __sm.nth++; S.pbJudge(nth > 0); return nth ? 'ok' : 'ng';
      }
      if (st.step === 'numgame') {
        const ng = S._ng; if (ng.finished || ng.resolved) return main();
        const id = S.ngCurrentId(), free = ng.items.map((_, i) => i).filter(i => !ng.used.includes(i));
        put(`players/${id}/ngPick`, { idx: free[0], t: 1 }); return 'ngPick';
      }
      if (['reveal_q', 'answering'].includes(st.step)) {
        if (/^assoc/.test(q.type)) { const n = q.c.findIndex((_, i) => !(S.revealedMultiIndices || {})[i]); if (n >= 0) { S.toggleMultiAnswer(n); return `hint${n + 1}`; } }
        if (W.App.RuleEngine.grabOn(conf, q)) { // 早い者勝ち: 見本の人が、そのカードが流れている間に取る
          const at = W.App.Flow.position(st, q, Date.now()).i, id = Object.keys(ps).find((k, i) => (ansOf[i] || []).includes(at) && !(st.takenChoices || []).includes(at) && !ps[k].ngPick);
          if (id) put(`players/${id}/ngPick`, { q: st.qIndex, i: at, t: Date.now(), at: Date.now() });
          return id ? `take:${at}` : 'wait';
        }
        if (conf.mode === 'normal' || !conf.mode) {
          if (!__sm.ans) { __sm.ans = 1; const smp = App.MonitorStage.players(q, conf); Object.keys(smp).forEach(k => __sm.db.ref(`rooms/TEST-S1/players/${k}`).update({ lastAnswer: smp[k].lastAnswer ?? '不明', rpBet: smp[k].rpBet || null, answeredAt: { '.sv': 'timestamp' } })); return 'answer'; }
          return main();
        }
        const J = D.getElementById('hc-judge');
        const canJudge = J && !J.classList.contains('hidden');
        if (conf.mode === 'buzz' && !st.currentAnswerer) { if (nth >= 2 || __sm.bz === id0) return main(); __sm.bz = id0; return buzz(); }
        if (conf.mode === 'nominate' && !st.currentAnswerer) { if (nth >= 2 || __sm.nom === id0) return main(); __sm.nom = id0; S.nominatePlayer(id0); return 'nominate'; }
        const who = st.currentAnswerer;
        const dobon = q.mode === 'dobon' || q.mode === 'multi' || q.multi;
        if (who && ['choice', 'sort'].includes(q.type) && !ps[who].lastAnswer && ps[who].lastAnswer !== 0 && (__sm.n++) < 6) {
          const used = (st.takenChoices || []).map(Number), bad = (q.correct || []).map ? q.correct.map(Number) : [];
          const a = dobon ? q.c.map((_, i) => i).find(i => !used.includes(i) && !bad.includes(i)) : ansOf[0];
          const miss = live && !nth && !dobon && conf.mode !== 'normal' && !q.rp, v = miss ? (q.type === 'choice' ? q.c.findIndex((_, i) => !bad.includes(i)) : [...String(a)].reverse().join('')) : a;
          if (live) __sm.nth++;
          put(`players/${who}/lastAnswer`, v === undefined ? bad[0] : v); return `pick:${v}`;
        }
        if (canJudge && !dobon && nth < 2 && __sm.j !== who && !(live && ['choice', 'sort'].includes(q.type))) { __sm.j = who; __sm.nth++; J.querySelector(nth ? '.hc-judge-ok' : '.hc-judge-ng').click(); return nth ? 'judge ok' : 'judge ng'; }
        return main();
      }
      // 手書きの一斉: 司会者が1人ずつ〇✕
      if (st.step === 'reveal_player' && conf.mode === 'normal' && /written$/.test(q.type)) {
        const sp = App.MonitorStage.players(q, conf), id = Object.keys(ps).find(k => sp[k] && !ps[k].lastResult && !ps[k].pendingResult);
        if (id) { S.updatePlayerScore(id, App.MonitorStage.players(q, conf)[id].lastResult === 'win'); return `mark ${id}`; }
      }
      return main();
    });
    if (log.length) (log[log.length - 1].acts = log[log.length - 1].acts || []).push(act);
    if (act === 'stop') break;
    if (act === 'end') {
      if (!live || more++ >= 7) break; // live は、最終結果の発表まで
      await p.evaluate(() => { const D = document.querySelector('#sm-real .h').contentWindow.document, d = D.querySelector('.qd-ov:not(.sh-out)'), b = d ? d.querySelector('.qd-ok') || d.querySelector('button') : D.getElementById('btn-phase-main'); if (b ) { b.disabled = false; b.click(); } });
      await p.waitForTimeout(900); continue;
    }
    await p.waitForTimeout(/^(pick|judge)/.test(act) ? 1900 : 700); // カードのドボン・スライドショーの順番は、自動で正解へ進む（1.2秒）
  }
  await p.waitForTimeout(1200); // 最後の場面の判定が書かれるまで（混んでいる時は遅い）
  // 途中で変わった状態も全部（1.2秒で次へ進む段も見落とさない）
  log.events = (await p.evaluate(() => { clearInterval(__sm.watch); return __sm.ev; })).map(x => JSON.parse(x));
  if (live) log.seen = await p.evaluate(() => { clearInterval(__sm.look); return [...__sm.seen].filter(([, n]) => n >= 4).map(([k]) => k); });
  await p.evaluate(() => { document.getElementById('sm-real')?.remove(); delete window.__trialStore; });
  return log;
};
