// 確認用: 司会者の画面の「？」（配点とルール rule_card.js 2026-12-31 持ち主「配点何点だっけ？って瞬間多かった」）
//   「どうやったら不整合が起きないか」（持ち主）のための見張り:
//   1. ルールの画面で決められる設定は、全部 SHOW（？に出る）か HIDE（出さない理由つき）のどちらかに入っている — 新しい設定を足したら、ここで落ちる
//   2. SHOW の設定は、値を変えると「？」の中身が本当に変わる
//   3. 行の名前は、ルールの画面にある言葉だけ — 呼び名を変えたら、ここで落ちる
//   4. 本物の判定で入った点・引かれた点が、「？」に出ている点と同じ（形式ごと）
//   5. 画面: ボタンの場所・開け閉め・今の段・セットの切り替え・待合室・解答者の札
//   SHOT=フォルダ で写真を残す
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const OUT = process.env.SHOT || path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.join(ROOT, 'index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0; const ng = (m) => { bad++; console.log('ERR ' + m); };
const check = (name, ok, got) => { if (ok) console.log('ok  ' + name); else ng(`${name}: ${got}`); };

// ---- 問題の見本 ----
const Q = {
  oral: { type: 'free_oral', q: 'Q', correct: ['a'] }, written: { type: 'free_written', q: 'Q', correct: ['a'] }, near: { type: 'free_written', q: 'Q', correct: ['100m'] },
  choice: { type: 'choice', q: 'Q', c: ['a', 'b', 'c'], correct: [0] }, sort: { type: 'sort', q: 'Q', c: ['a', 'b', 'c', 'd'], correct: 'ABCD' },
  assoc: { type: 'assoc_oral', q: 'Q', c: ['1', '2', '3', '4'], correct: ['a'] }, multi: { type: 'multi_oral', q: 'Q', c: ['a', 'b', 'c'], correct: ['a', 'b', 'c'] },
  ranking: { type: 'ranking_oral', q: 'Q', c: ['a', 'b', 'c'], correct: ['a', 'b', 'c'] },
  dobon: { type: 'choice', mode: 'dobon', q: 'Q', c: ['a', 'b', 'c', 'd'], correct: [3] },
  num: { type: 'numgame', q: 'Q', items: [{ name: 'a', value: 30 }, { name: 'b', value: 50 }, { name: 'c', value: 60 }], target: 100 },
  panel: { type: 'multi', q: 'P', c: ['a', 'b', 'c', 'd'], correct: ['a', 'b', 'c', 'd'], panel: true, panels: [10, 10, 30, ''].map((pts, i) => ({ label: String(i), answer: 'abcd'[i], pts })) },
  tan: { type: 'sort', rp: 'bet', bets: ['tan', 'tri'], q: 'Q', c: ['a', 'b', 'c', 'd', 'e'], correct: 'ABC' },
  trio: { type: 'sort', rp: 'bet', bets: ['trio'], q: 'Q', c: ['a', 'b', 'c', 'd', 'e'], correct: 'ABC' },
  hb: { type: 'sort', rp: 'hb', q: 'Q', c: ['a', 'b', 'c', 'd'], correct: 'ABC' }, rl: { type: 'sort', rp: 'rl', q: 'Q', c: [], correct: '東京' },
  grid: { type: 'sort', rp: 'rl', q: 'Q', c: [], correct: '0:0', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['a', 'b'] }, { x: 5, r: 1, c: 2, w: ['c', 'd'] }] } },
  most: { type: 'choice', q: 'Q', c: ['a', 'b', 'c', 'd'], correct: [0, 1, 2], multiCorrect: true, shuffle: false },
  flow: { type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }, two: { type: 'choice', q: 'Q', sides: ['左', '右'], c: ['a', 'b'], correct: '01', shuffle: false },
};
const clock = { timeLimitEnabled: 'on', timeLimitSeconds: 10, timerKind: 'per_q' };
const wb = { mode: 'buzz', wbAfterCorrect: 'continue' };
// ？に出る設定: [元の設定, 問題, 変えた後の値]
const SHOW = {
  mode: [{ mode: 'buzz' }, 'oral', 'turn'], scoreType: [{ mode: 'normal', scoreType: 'uniform' }, 'choice', 'ranked'], gameType: [{ mode: 'normal' }, 'choice', 'winthrough'],
  uniformPts: [{ mode: 'buzz', scoreType: 'uniform', uniformPts: 1 }, 'oral', 7], wrongDeduct: [{ mode: 'buzz' }, 'oral', 3], buzzDeduct: [{ mode: 'buzz' }, 'oral', 3],
  rankPts: [{ mode: 'normal', scoreType: 'ranked' }, 'choice', [9, 1]], rankOtherPts: [{ mode: 'normal', scoreType: 'ranked' }, 'choice', 2], rankBy: [{ mode: 'normal', scoreType: 'ranked' }, 'choice', 'answer'],
  firstN: [{ mode: 'normal', scoreType: 'first', firstN: 1 }, 'choice', 3], firstPts: [{ mode: 'normal', scoreType: 'first' }, 'choice', 8],
  hintPts: [{ mode: 'buzz', scoreType: 'hint', hintPts: [5, 4, 3, 2] }, 'assoc', [9, 4, 3, 2]], posPts: [{ mode: 'turn', scoreType: 'pos', posPts: [3, 2, 1] }, 'ranking', [7, 2, 1]],
  timePtsPer: [{ mode: 'normal', scoreType: 'time', ...clock }, 'choice', 4], betZeroMax: [{ mode: 'normal', scoreType: 'bet' }, 'choice', 9],
  fastBonus: [{ mode: 'normal' }, 'choice', 2], streakBonus: [{ mode: 'normal' }, 'choice', 2], streakGrow: [{ mode: 'normal', streakBonus: 2 }, 'choice', true], streakBreak: [{ mode: 'normal', streakBonus: 2 }, 'choice', 'others'],
  allCorrectBonus: [{ mode: 'normal' }, 'choice', 5], hostPts: [{ mode: 'buzz', scoreType: 'host' }, 'oral', [10, -5]],
  nearBands: [{ mode: 'normal', nearPin: true, scoreType: 'diff' }, 'near', [{ w: 0, p: 8 }, { w: 2, p: 1 }]], diffMode: [{ mode: 'normal', nearPin: true, scoreType: 'diff' }, 'near', 'minus'],
  diffExact: [{ mode: 'normal', nearPin: true, scoreType: 'diff', diffMode: 'minus' }, 'near', 6], diffRate: [{ mode: 'normal', nearPin: true, scoreType: 'diff', diffMode: 'minus' }, 'near', 3], nearExactBonus: [{ mode: 'normal', nearPin: true }, 'near', 4], nearOver: [{ mode: 'normal', nearPin: true }, 'near', 'out'],
  multiMost: [{ mode: 'normal' }, 'most', true], wrongGive: [{ mode: 'buzz', buzzPenalty: 'none' }, 'oral', 2], ansPick: [{ mode: 'buzz', answerSec: 5 }, 'oral', 'letter'],
  sortPartial: [{ mode: 'normal' }, 'sort', 'per'], sortPartPts: [{ mode: 'normal', sortPartial: 'per' }, 'sort', 3], sortPartMin: [{ mode: 'normal', sortPartial: 'min' }, 'sort', 3], sortPartMinPts: [{ mode: 'normal', sortPartial: 'min' }, 'sort', 4],
  lossBy: [{ mode: 'normal', wrongDeduct: 2, lossRankPts: [2] }, 'choice', 'rank'], lossRankPts: [{ mode: 'normal', lossBy: 'rank', lossRankPts: [2] }, 'choice', [4, 1]], lossRankOther: [{ mode: 'normal', lossBy: 'rank', lossRankPts: [2] }, 'choice', 1],
  noAnswerLoss: [{ mode: 'normal', wrongDeduct: 2 }, 'choice', 'same'], stealOnMiss: [{ mode: 'nominate' }, 'oral', true], stealBonus: [{ mode: 'nominate', stealOnMiss: true }, 'oral', 2],
  buzzWrongAction: [{ mode: 'buzz' }, 'oral', 'end'], buzzPenalty: [{ mode: 'buzz', buzzPenalty: 'none' }, 'oral', 'otetski'], buzzPenaltyTime: [{ mode: 'buzz', buzzPenalty: 'time_ban' }, 'oral', 5], buzzRestCount: [{ mode: 'buzz', buzzPenalty: 'rest' }, 'oral', 2], buzzRequeue: [{ mode: 'buzz' }, 'oral', 'reset'],
  assocRetry: [{ mode: 'buzz', buzzPenalty: 'otetski' }, 'assoc', 'hint'], turnWrongAction: [{ mode: 'turn' }, 'oral', 'next'], turnFirst: [{ mode: 'turn' }, 'oral', 'low'], nominateBy: [{ mode: 'nominate' }, 'oral', 'winner'], multiKeep: [{ mode: 'nominate' }, 'multi', true],
  answerAttempts: [{ mode: 'normal' }, 'written', 'multiple'], wbTiming: [{ mode: 'buzz' }, 'written', 'push_first'], wbAfterCorrect: [{ mode: 'buzz' }, 'written', 'continue'], wbWinCount: [wb, 'written', 2],
  panelScore: [{ mode: 'turn' }, 'panel', 'count'], panelLine: [{ mode: 'turn' }, 'panel', 5], panelLineLen: [{ mode: 'turn', panelLine: 5 }, 'panel', 3], panelFlip: [{ mode: 'turn' }, 'panel', true], panelPick: [{ mode: 'buzz' }, 'panel', 'winner'], panelWrong: [{ mode: 'turn' }, 'panel', 'close'],
  survivalLives: [{ mode: 'normal', gameType: 'survival' }, 'choice', 3], survivalEndCount: [{ mode: 'normal', gameType: 'survival' }, 'choice', 2], survivalAllOut: [{ mode: 'normal', gameType: 'survival' }, 'choice', 'out'], survivalSlowDrop: [{ mode: 'normal', gameType: 'survival' }, 'choice', 1],
  winTarget: [{ mode: 'buzz', gameType: 'winthrough' }, 'oral', 9], winBy: [{ mode: 'buzz', gameType: 'winthrough' }, 'oral', 'correct'], winDqMisses: [{ mode: 'buzz', gameType: 'winthrough' }, 'oral', 2], winQuota: [{ mode: 'buzz', gameType: 'winthrough' }, 'oral', 2],
  tieBreak: [{ mode: 'normal' }, 'choice', 'time'], suddenCount: [{ mode: 'normal', tieBreak: 'sudden' }, 'choice', 3], partialMiss: [{ mode: 'normal', gameType: 'winthrough', winDqMisses: 2, sortPartial: 'min' }, 'sort', true],
  timeLimitEnabled: [{ mode: 'normal', timeLimitSeconds: 10 }, 'choice', 'on'], timeLimitSeconds: [{ mode: 'normal', ...clock }, 'choice', 25], timerKind: [{ mode: 'normal', ...clock }, 'choice', 'pool'], timerOnExpire: [{ mode: 'turn', ...clock }, 'oral', 'bomb'],
  bombDeduct: [{ mode: 'turn', ...clock, timerOnExpire: 'bomb' }, 'oral', 4], skipDeduct: [{ mode: 'turn', ...clock, timerOnExpire: 'skip' }, 'oral', 2], timerBonusCorrect: [{ mode: 'normal', ...clock, timerKind: 'pool' }, 'choice', 3], timerPenaltyWrong: [{ mode: 'normal', ...clock, timerKind: 'pool' }, 'choice', 3],
  answerSec: [{ mode: 'buzz' }, 'oral', 7], answerSecOnExpire: [{ mode: 'buzz', answerSec: 7 }, 'oral', 'pass'], hintAutoSec: [{ mode: 'buzz' }, 'assoc', 6], flowSec: [{ mode: 'normal', slideshow: true, slideKind: 'pick' }, 'flow', 5], flowLead: [{ mode: 'normal', slideshow: true, slideKind: 'pick' }, 'flow', 4], flowBy: [{ mode: 'normal', slideshow: true, slideKind: 'pick' }, 'flow', 'grab'], flowLoss: [{ mode: 'normal', slideshow: true, slideKind: 'pick', flowBy: 'grab', scoreType: 'uniform', uniformPts: 10 }, 'flow', 3], flowHide: [{ mode: 'normal', slideshow: true, slideKind: 'pick' }, 'flow', true], flowAllBonus: [{ mode: 'normal', slideshow: true, slideKind: 'two' }, 'two', 25],
  cdHit: [{ mode: 'turn' }, 'dobon', 'out'], cdEnd: [{ mode: 'turn' }, 'dobon', 'all'], ngWin: [{ mode: 'turn' }, 'num', 'burst'], ngLoss: [{ mode: 'turn' }, 'num', 2], ngBust: [{ mode: 'turn' }, 'num', 'reset'], ngStop: [{ mode: 'turn' }, 'num', 'off'],
  soloLife: [{ mode: 'solo' }, 'choice', 5], soloClearCount: [{ mode: 'solo' }, 'choice', 5], soloLadder: [{ mode: 'solo' }, 'choice', true], ladderValues: [{ mode: 'solo', soloLadder: true }, 'choice', '10,20'], ladderSafe: [{ mode: 'solo', soloLadder: true }, 'choice', '3'], ladderMiss: [{ mode: 'solo', soloLadder: true }, 'choice', 'zero'],
  rpStake: [{ mode: 'normal' }, 'tan', 'stake'], rpPts: [{ mode: 'normal' }, 'tan', 9], rpPart: [{ mode: 'normal' }, 'tan', 'per'], rpPartPts: [{ mode: 'normal', rpPart: 'per' }, 'tan', 2], rpSetBy: [{ mode: 'normal' }, 'trio', 'per'], rpSetPts: [{ mode: 'normal' }, 'trio', 8], rpPerPts: [{ mode: 'normal', rpSetBy: 'per' }, 'trio', 4],
  rpRlPts: [{ mode: 'normal', rpStake: 'fixed' }, 'grid', 3],
  rpPay: [{ mode: 'normal' }, 'tan', 'on'], rpHbFirst: [{ mode: 'normal' }, 'hb', 20], rpHbStep: [{ mode: 'normal' }, 'hb', 1], rpHbMax: [{ mode: 'normal' }, 'hb', 3], rpHbTurn: [{ mode: 'normal' }, 'hb', 'turn'],
};
// ？に出さない設定（理由）
const HIDE = {
  autoNextOnCorrect: '司会者なしの進め方', openStyle: '答えの見せ方', panelOpen: '盤の見せ方', panelImgFront: '盤の見せ方', playerScoreView: '解答者の画面の見せ方', readAloud: '問題の出し方（司会者の札に出る）', typeCps: '文字送り', bombHide: '残り時間の見せ方',
  slideNoReveal: '正解の見せ方', timerPauseOnBuzz: '時計が自動で止まるだけ', wbJudge: '司会の判定の並べ方', writeBy: '書き方', oneTapSubmit: '決定の押し方', ladderConfirm: '決定の押し方', ladderWalk: '司会の画面にボタンで出る', ladderFifty: '司会の画面にボタンで出る', ladderPass: '司会の画面にボタンで出る',
  buzzV: '前のセットの印', turnRotateMode: '使っていない前の設定', firstComeCount: '使っていない前の設定', firstComePts: '使っていない前の設定', soloRecovery: '使っていない前の設定', soloTimeVal: '使っていない前の設定',
  rpBy: '当たりを入れる時', rpN: '当てる数（問題の画面に出る）', rpReveal: '発表の順番', rlText: 'ルーレットの盤（盤に出る）', onchange: '設定ではない',
};
// ルールの画面で決められる設定の名前を、画面のファイルから拾う
const keys = new Set();
for (const f of ['rule_panel.js', 'card_rules.js', 'rank_pick.js', 'host_config.js']) for (const m of read(f).matchAll(/\b(?:conf|c|_conf)\.([a-zA-Z]+) = /g)) keys.add(m[1]);
for (const m of read('rank_pick.js').matchAll(/wire(?:Num|Sel|Tiles)\(this, box, (?:'[^']+', )?'(rp[A-Z]\w+)'/g)) keys.add(m[1]);
const lost = [...keys].filter(k => !SHOW[k] && !HIDE[k]);
check('ルールの設定が全部 出す／出さない に入っている', keys.size > 80 && !lost.length, `${keys.size}個のうち ${lost.join('・')} — rule_card.js に出して SHOW に足すか、HIDE に理由を書く`);

(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (w, h) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...(w < 768 ? { isMobile: true, hasTouch: true } : {}) });
    await c.addInitScript({ path: FAKEFB });
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await c.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800); return p;
  };

  // 2・3
  const p = await page(1280, 800);
  const same = await p.evaluate(([SHOW, Q]) => {
    const B = (c, q) => JSON.stringify(window.App.RuleCard.build(c, [q], q, {}));
    return Object.entries(SHOW).filter(([k, [c, q, v]]) => B(c, Q[q]) === B({ ...c, [k]: v }, Q[q])).map(([k]) => k);
  }, [SHOW, Q]);
  check(`値を変えると中身が変わる（${Object.keys(SHOW).length}個）`, !same.length, `${same.join('・')} を変えても「？」が変わらない`);
  // その場の点は「？」に出ている数から — どの設定・形式でも読める（読めないのは、点が人ごとに変わる賭け・司会が決める・タイムレースだけ）
  const blind = await p.evaluate(([SHOW, Q]) => {
    const RC = window.App.RuleCard, RE = window.App.RuleEngine, out = [];
    const see = (name, c, q) => {
      const a = RC.chipPts(c, [q], q, {}, 0), b = RC.chipPts(c, [q], q, {}, 7), stake = JSON.stringify(b) === '[7,-7]' && !a;
      if (stake || c.scoreType === 'host' && !q.rp || c.gameType === 'timerace') return;
      if (!a || !(a[0] > 0) || !(a[1] < 0)) out.push(`${name} ${JSON.stringify(a)}`);
    };
    Object.entries(SHOW).forEach(([k, [c, q, v]]) => [c, { ...c, [k]: v }].forEach(x => see(`${k}（${q}）`, x, Q[q])));
    Object.entries(Q).forEach(([k, q]) => ['normal', 'buzz', 'turn', 'nominate'].forEach(mode => see(`${k}（${mode}）`, { mode, uniformPts: 4, scoreType: 'uniform' }, q)));
    return [...new Set(out)];
  }, [SHOW, Q]);
  check('その場の点: どの設定でも配点から出る', !blind.length, blind.join('・'));
  const chip = await p.evaluate((Q) => { const RC = window.App.RuleCard, f = (c, q, at, bet) => (RC.chipPts(c, [q], q, at || {}, bet) || []).join('/'); return [
    f({ mode: 'buzz', uniformPts: 10, scoreType: 'uniform', wrongDeduct: 5 }, Q.oral), f({ mode: 'buzz', uniformPts: 10, scoreType: 'uniform' }, Q.oral),
    f({ mode: 'nominate' }, Q.panel), f({ mode: 'nominate' }, Q.panel, { sel: 2 }), f({ mode: 'normal', scoreType: 'ranked', rankPts: [9, 4] }, Q.choice),
    f({ mode: 'buzz', scoreType: 'hint', hintPts: [9, 6, 3, 1] }, Q.assoc, { hint: 3 }), f({ mode: 'normal', scoreType: 'bet' }, Q.choice, {}, 6), f({ mode: 'normal', rpStake: 'stake' }, Q.tan, {}, 5)].join(' '); }, Q);
  check('その場の点: 誤答あり・なし・マスの前と後・順位・ヒント・賭け', chip === '10/-5 10/-10 1/-1 30/-30 9/-9 3/-3 6/-6 5/-5', chip);
  const names = await p.evaluate(([SHOW, Q]) => {
    const out = new Set();
    Object.entries(SHOW).forEach(([k, [c, q, v]]) => [c, { ...c, [k]: v }].forEach(x => { const d = window.App.RuleCard.build(x, [Q[q]], Q[q], {}); [...d.gain, ...d.other, ...d.rules].forEach(r => out.add(r[0])); }));
    return [...out];
  }, [SHOW, Q]);
  const src = ['rule_panel.js', 'card_rules.js', 'rank_pick.js', 'host_config.js', 'roulette.js'].map(read).join('\n') + read('rule_engine.js').match(/answerSecName: function.*/)[0]; // 答える時間の名前は、画面と「？」が同じ所から取る
  // 数の付いた名前（3位・差7以内・ヒント2・10マス）と、司会の「？」だけの名前
  const own = /^(\d+位(から)?|誤答 \d+位(から)?|差\d+.*以内|1.?ずれ|ヒント\d*|\d+マス|\d+番|\d+回目(から)?|\d+段(・保証)?|先着\d+人|\d+人目から|\d+個合えば|最大|外れ|解答)$/;
  const odd = names.filter(n => !own.test(n) && !src.includes(n.replace(/ (部分点|1つごと)$/, '')));
  check(`行の名前はルールの画面の言葉（${names.length}個）`, !odd.length, odd.join('・'));
  await p.context().close();

  // 4. 本物の判定で動いた点と同じか
  const start = async (p, conf, qs, n = 2) => {
    await p.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, [].concat(qs)]);
    await p.waitForTimeout(1000);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate(([room, n]) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); ['たろう', 'はなこ', 'けんた', 'さくら'].slice(0, n).forEach((x, i) => r.child('p' + i).set({ name: x, periodScore: 100, totalScore: 100, isAlive: true })); }, [room, n]);
    await p.waitForTimeout(300);
    return room;
  };
  const to = async (p, s) => { for (let i = 0; i < 6; i++) { if (await p.evaluate(() => window.App.Studio.currentStepId) === s) break; await p.evaluate(() => { document.querySelector('#turn-order-setup .tos-ok')?.click(); document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(500); } };
  const moved = (p, room) => p.evaluate((room) => { const l = window.__fakeDb._get(`rooms/${room}/players`); return Object.keys(l).sort().map(k => (l[k].periodScore || 0) - 100); }, room);
  const cell = (p, name) => p.evaluate((name) => { const d = window.App.RuleCard.now(); const [nm, k] = name.split('×'), r = [...d.gain, ...d.other].find(x => (nm === '今' ? x[2] : x[0] === nm)); return r ? Number(String(r[1]).replace('−', '-').replace(/[^\d.-]/g, '')) * (Number(k) || 1) : null; }, name);
  // その場の点（2026-12-31 持ち主「その問題やマスの配点に合わせる」）: まだ数を打っていない間の ＋− が、本物の判定で動いた点と同じか。いつも2つ・同じ大きさ
  const chipsOf = (p) => p.evaluate(() => [...document.querySelectorAll('#hc-pts:not(.hidden) .hc-pts-pair [data-d]')].map(x => Number(x.dataset.d)));
  const judge = async (label, conf, q, act, want, n) => {
    const p = await page(1280, 800);
    try {
      const room = await start(p, conf, q, n); await to(p, 2);
      const exp = []; let chips = null; const before = async () => { await p.waitForTimeout(400); chips = await chipsOf(p); for (const w of want) exp.push(w === 0 ? 0 : await cell(p, w)); };
      await act(p, room, before); if (!exp.length) await before();
      await p.waitForTimeout(700);
      const got = (await moved(p, room)).slice(0, want.length);
      check(`${label}: 「？」${want.join('・')} = 入った点 ${got.join('・')}`, exp.every(x => x !== null) && JSON.stringify(exp) === JSON.stringify(got), `「？」は ${exp.join('・')}`);
      const up = want.findIndex(w => ['正解', '今', '1位'].includes(w)), down = want.indexOf('誤答');
      if (conf.scoreType !== 'host') check(`${label}: その場の点 ${(chips || []).join('・')} も同じ`, chips && chips.length === 2 && (up < 0 || chips[0] === got[up]) && (down < 0 || chips[1] === got[down]), `動いた点 ${got.join('・')}`);
    } finally { await p.context().close(); }
  };
  const todo = []; // 4つずつ同時に
  const buzz = async (p, room, pid, ok) => { const t = Date.now(); await p.evaluate(([room, pid, t]) => window.__fakeDb.ref(`rooms/${room}/players/${pid}`).update({ buzzTime: t, buzzPressAt: t }), [room, pid, t]); await p.waitForTimeout(900); await p.evaluate((ok) => window.App.Studio.judgeBuzz(ok), ok); await p.waitForTimeout(2300); };
  // 選択肢は出す時に混ざるので、今の正解から答えを作る（〇 正解・✕ 誤答・△ 2つだけ合う並び・1着 1着だけ）
  const answer = (p, room, l) => p.evaluate(([room, l]) => { const at = window.App.Studio._answerOpenAt || Date.now(), k = window.App.Data.studioQuestions[0].correct, s = Array.isArray(k) ? k.map(i => String.fromCharCode(65 + Number(i))).join('') : String(k);
    const A = { '〇': Array.isArray(k) && k.length === 1 ? k[0] : s, '✕': Array.isArray(k) ? (Number(k[0]) + 1) % 3 : '', '△': s.slice(0, 2) + s[3] + s[2], '1着': s[0] };
    l.map(([id, a, ms]) => [id, a in A ? A[a] : a, ms]).forEach(([id, a, ms]) => window.__fakeDb.ref(`rooms/${room}/players/${id}`).update({ lastAnswer: a, answerTime: at + ms, answerPressAt: at + ms })); }, [room, l]);
  todo.push(() => judge('早押し 誤答→正解', { mode: 'buzz', scoreType: 'uniform', uniformPts: 7, wrongDeduct: 3, buzzDeduct: 3, buzzPenalty: 'otetski' }, Q.oral, async (p, room, b) => { await b(); await buzz(p, room, 'p1', false); await buzz(p, room, 'p0', true); }, ['正解', '誤答']));
  todo.push(() => judge('連想 ヒント2つ目', { mode: 'buzz', scoreType: 'hint', hintPts: [9, 6, 3, 1] }, Q.assoc, async (p, room, b) => { for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#host-control-view .mans-hint-next').click()); await p.waitForTimeout(500); } await b(); await buzz(p, room, 'p0', true); }, ['今']));
  todo.push(() => judge('択一 早い順', { mode: 'normal', scoreType: 'ranked', rankPts: [8, 5], rankOtherPts: 2, wrongDeduct: 3 }, Q.choice, async (p, room) => { await answer(p, room, [['p0', '〇', 1000], ['p1', '〇', 2000], ['p2', '〇', 3000], ['p3', '✕', 1500]]); await p.waitForTimeout(400); await to(p, 5); }, ['1位', '2位', '3位から', '誤答'], 4));
  todo.push(() => judge('並べ替え 部分点', { mode: 'normal', sortPartial: 'min', sortPartMin: 2, sortPartMinPts: 4, scoreType: 'uniform', uniformPts: 9 }, Q.sort, async (p, room) => { await answer(p, room, [['p0', '〇', 1000], ['p1', '△', 2000]]); await p.waitForTimeout(400); await to(p, 5); }, ['正解', '2個合えば']));
  todo.push(() => judge('並べ替え 合った数', { mode: 'normal', sortPartial: 'per', sortPartPts: 3 }, Q.sort, async (p, room) => { await answer(p, room, [['p0', '〇', 1000], ['p1', '△', 2000]]); await p.waitForTimeout(400); await to(p, 5); }, ['正解', '1つあたり×2']));
  todo.push(() => judge('パネル 選んだマス', { mode: 'nominate', scoreType: 'uniform', uniformPts: 4, wrongDeduct: 5 }, Q.panel, async (p, room, b) => { await p.evaluate(() => { window.App.Studio.nominatePlayer('p0'); }); await p.waitForTimeout(300); await p.evaluate(() => window.App.Studio.pbSelect(2)); await b(); await p.evaluate(() => window.App.Studio.pbJudge(true)); await p.waitForTimeout(500); await p.evaluate(() => { window.App.Studio.nominatePlayer('p1'); }); await p.waitForTimeout(300); await p.evaluate(() => window.App.Studio.pbSelect(0)); await p.evaluate(() => window.App.Studio.pbJudge(false)); }, ['今', '誤答']));
  todo.push(() => judge('パネル 点のないマス', { mode: 'nominate', scoreType: 'uniform', uniformPts: 4 }, Q.panel, async (p, room, b) => { await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(300); await p.evaluate(() => window.App.Studio.pbSelect(3)); await b(); await p.evaluate(() => window.App.Studio.pbJudge(true)); }, ['今']));
  todo.push(() => judge('カウントアップ', { mode: 'turn', ngWin: 'near', uniformPts: 6, ngLoss: 2 }, Q.num, async (p) => { await p.evaluate(() => { const g = window.App.Studio._ng; g.totals.p0 = 90; g.totals.p1 = 50; window.App.Studio.ngFinish({}); }); }, ['勝った人', '負けた人']));
  todo.push(() => judge('数字予想 近い順', { mode: 'normal', nearPin: true, scoreType: 'near', rankPts: [6, 2], rankOtherPts: 0 }, Q.near, async (p, room) => { await answer(p, room, [['p0', '101', 1000], ['p1', '120', 2000], ['p2', '300', 1500]]); await p.waitForTimeout(400); await to(p, 5); }, ['1位', '2位', '3位から'], 3));
  todo.push(() => judge('数字予想 超えたら失格', { mode: 'normal', nearPin: true, nearOver: 'out', scoreType: 'near', rankPts: [6, 2], rankOtherPts: 0 }, Q.near, async (p, room) => { await answer(p, room, [['p0', '90', 1000], ['p1', '50', 2000], ['p2', '101', 1500]]); await p.waitForTimeout(400); await to(p, 5); }, ['1位', '2位', 0], 3));
  todo.push(() => judge('複数正解 正解の数で競う', { mode: 'normal', multiMost: true, scoreType: 'uniform', uniformPts: 7, wrongDeduct: 3 }, Q.most, async (p, room) => { await answer(p, room, [['p0', [0, 1], 1000], ['p1', [0, 3], 1500], ['p2', [2], 900]]); await p.waitForTimeout(400); await to(p, 5); }, ['最多正解', '誤答', 0], 3));
  todo.push(() => judge('早押し 誤答2回で相手に点', { mode: 'buzz', scoreType: 'uniform', uniformPts: 7, wrongDeduct: 0, buzzDeduct: 0, buzzPenalty: 'none', wrongGive: 2 }, Q.oral, async (p, room, b) => { await b(); await buzz(p, room, 'p1', false); await buzz(p, room, 'p1', false); }, ['正解', 0]));
  todo.push(() => judge('競馬 決まった点', { mode: 'normal', rpStake: 'fixed', rpPts: 9, rpBet_tan: 4 }, Q.tan, async (p, room) => { await p.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ rpBet: 'tan' }); window.__fakeDb.ref(`rooms/${room}/players/p1`).update({ rpBet: 'tri' }); }, room); await answer(p, room, [['p0', '1着', 1000], ['p1', '〇', 2000]]); await p.waitForTimeout(400); await to(p, 5); }, ['単勝', '3連単']));
  const ngBtn = async (p) => { await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('#hc-judge .hc-judge-ng').click()); };
  todo.push(() => judge('指名 口頭の✕', { mode: 'nominate', scoreType: 'uniform', uniformPts: 4, wrongDeduct: 3 }, Q.oral, async (p, room, b) => { await b(); await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await ngBtn(p); }, ['誤答']));
  todo.push(() => judge('順番 口頭の✕', { mode: 'turn', scoreType: 'uniform', uniformPts: 4, wrongDeduct: 3 }, Q.oral, async (p, room, b) => { await b(); await p.evaluate(() => { const S = window.App.Studio; S.turnIndex = S.turnOrder.indexOf('p0'); window.__fakeDb.ref(`rooms/${window.App.State.currentRoomId}/status`).update({ currentAnswerer: 'p0' }); }); await ngBtn(p); }, ['誤答']));
  todo.push(() => judge('ランキング 2位の答え', { mode: 'nominate', scoreType: 'pos', posPts: [9, 6, 3] }, Q.ranking, async (p, room, b) => { await b(); await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(500); await p.evaluate(() => window.App.Studio.pbSelect(1)); await p.waitForTimeout(500); }, ['2位']));
  todo.push(() => judge('司会が決める', { mode: 'nominate', scoreType: 'host', hostPts: [10], wrongDeduct: 5 }, Q.oral, async (p) => { await p.evaluate(() => window.App.Studio.nominatePlayer('p0')); await p.waitForTimeout(400); await p.evaluate(() => window.App.HostConsole.givePts('p0', 10)); }, ['その場の点']));

  // 5. 画面
  const text = (p) => p.evaluate(() => ((document.querySelector('.rc-box') || {}).innerText || '').replace(/\s+/g, ' '));
  const shot = (p, n) => p.screenshot({ path: path.join(OUT, `rule-card-${n}.png`) });
  const press = async (p) => { await p.evaluate(() => document.getElementById('hc-help').click()); await p.waitForTimeout(600); };
  const close = async (p) => { await p.keyboard.press('Escape'); await p.waitForTimeout(400); };
  const LOOK = {
    'hayaoshi': [{ mode: 'buzz', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 5, buzzDeduct: 5, buzzPenalty: 'otetski', answerSec: 5, gameType: 'winthrough', winTarget: 50, winDqMisses: 3, hostPts: [10, -10] }, Q.oral],
    'rensou': [{ mode: 'buzz', scoreType: 'hint', hintPts: [50, 40, 30, 20], buzzPenalty: 'none', hintAutoSec: 0 }, Q.assoc],
    'takuitsu': [{ mode: 'normal', scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1, fastBonus: 0, ...clock }, Q.choice],
    'panel': [{ mode: 'nominate', wrongDeduct: 0, scoreType: 'uniform', uniformPts: 5, panelLine: 20 }, Q.panel],
    'dobon': [{ mode: 'turn', scoreType: 'uniform', uniformPts: 3 }, Q.dobon], 'keiba': [{ mode: 'normal', rpStake: 'stake', rpReveal: 'one' }, Q.tan], 'hitblow': [{ mode: 'normal' }, Q.hb], 'roulette': [{ mode: 'normal', rpStake: 'fixed' }, Q.rl],
  };
  for (const [w, h] of [[390, 844], [375, 667], [1280, 800], [1920, 1080]]) for (const [k, [c, q]] of Object.entries(LOOK)) {
    if ((w === 375 && k !== 'hayaoshi' && k !== 'takuitsu') || (w === 1920 && k !== 'hayaoshi')) continue;
    todo.push(async () => {
    const p = await page(w, h);
    await start(p, c, q, 4);
    const lobby = await p.evaluate(() => document.getElementById('hc-help').classList.contains('hidden'));
    await to(p, 2);
    if (k === 'rensou') { await p.evaluate(() => document.querySelector('#host-control-view .mans-hint-next').click()); await p.waitForTimeout(400); }
    if (k === 'panel') { await p.evaluate(() => { window.App.Studio.nominatePlayer('p0'); }); await p.waitForTimeout(300); await p.evaluate(() => window.App.Studio.pbSelect(2)); await p.waitForTimeout(300); }
    const r = await p.evaluate(() => { const g = (i) => document.getElementById(i).getBoundingClientRect(), a = g('hc-help'), m = g('hc-more'), s = document.getElementById('studio-q-number-large'); return { w: a.width, h: a.height, gap: Math.round(m.left - a.right), mid: Math.abs(a.top - m.top) < 1, cut: s.scrollWidth > s.clientWidth + 1, in: m.right <= innerWidth }; });
    check(`${w} ${k}: 「？」は「…」の左・${w < 768 ? 44 : 36}px・待合室では出ない`, lobby && r.w === (w < 768 ? 44 : 36) && r.h === r.w && r.gap >= 4 && r.gap <= 14 && r.mid && !r.cut && r.in, JSON.stringify({ lobby, ...r }));
    await shot(p, `${k}-${w}-0`);
    await press(p);
    const f = await p.evaluate(() => { const b = document.querySelector('.rc-box'), r = b.getBoundingClientRect(); return { cut: [...b.querySelectorAll('.rc-pt b, .rc-pt span, dd')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), scroll: b.scrollHeight - b.clientHeight, in: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; });
    check(`${w} ${k}: 字が切れない・画面に入る`, !f.cut.length && f.in, JSON.stringify(f));
    if (f.scroll > 1) console.log(`    （${w} ${k}: 中で ${f.scroll}px 動く）`);
    await shot(p, `${k}-${w}-1`);
    if (w === 390) console.log(`    ${k}:`, await text(p));
    await close(p);
    check(`${w} ${k}: Esc で閉じる`, !(await p.evaluate(() => !!document.querySelector('.rc-box'))), '残っている');
    await p.context().close();
    });
  }
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await todo.shift()(); }));
  // 開いたままセットが替わっても、今のセットの配点・待合室の「配点とルール」と解答者の札も同じ中身
  {
    const p = await page(390, 844);
    const room = await start(p, { mode: 'buzz', scoreType: 'uniform', uniformPts: 10, buzzPenalty: 'none' }, Q.oral);
    const tiles = await p.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/config`) || {}).ruleTiles.map(t => t.t).join('/'), room);
    check('解答者の札', tiles === '早押し/正解10点/得点制', tiles);
    const nm = await p.evaluate(() => [document.querySelector('#host-lobby .hl-rule').textContent.trim(), document.getElementById('hc-help').getAttribute('aria-label'), window.App.RuleCard.NAME]);
    check('待合室のボタンと「？」の名前は同じ', new Set(nm).size === 1 && nm[0] === '配点とルール', nm.join(' / '));
    await p.evaluate(() => document.querySelector('#host-lobby .hl-rule').click()); await p.waitForTimeout(600);
    const a = await text(p); await shot(p, 'lobby-390'); await close(p); await to(p, 2); await press(p);
    const b1 = await text(p); check('待合室の「配点とルール」と「？」は同じ', a && a.replace(/\s*ほかの人\s*押した順のまま/, '') === b1 && /10点/.test(a), `${a} | ${b1}`);
    await p.evaluate((q) => { const D = window.App.Data; D.currentConfig = { mode: 'normal', scoreType: 'ranked', rankPts: [30, 20], rankOtherPts: 5 }; D.studioQuestions = [q]; }, Q.choice); await p.waitForTimeout(600);
    const c = await text(p); check('開いたままセットが替わると今のセットの配点', /30点/.test(c) && !/10点/.test(c), c);
    await p.context().close();
  }
  await b.close();
  console.log(bad ? `NG ${bad}` : 'rule card ok');
  if (bad) process.exitCode = 1;
})();
