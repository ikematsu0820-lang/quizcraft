// 確認用: モニターの解答オープンで、行で見せる答え（競馬・ルーレット・ヒット＆ブロー・並べ替え）の字が、並んだカードで同じ大きさ（2027-01-02 持ち主「全部はい」。3連単のカードだけ小さかった）
//   券種・言葉の長さ・人数・テーマ・1人ずつめくる時のどれでも、①全部同じ大きさ ②カードからはみ出さない ③そろえたせいで小さくしすぎない（いちばん小さいカードは、1人だけの時の並びと同じくらいに枠いっぱい）
const { OUT, launch, open } = require('./open_lib.js');
const C = ['いちご', 'りんご', 'みかん', 'ぶどう', 'もも', 'メロン', 'すいか', 'なし'], LONG = ['ミッドナイトエクスプレス号', 'サクラ', 'ゴールデンスプリングフィールド', 'ヒカリ', 'モモ', 'メロン', 'スイカ', 'ナシ'];
const Q = (o) => ({ type: 'sort', q: 'どれが勝つ？', c: C, correct: 'DABCEFGH', design: {}, ...o }), BET = { rp: 'bet', bets: ['tan', 'quin', 'tri'], odds: { tan: 6.4, quin: 12.5, tri: 100 } };
const B3 = [['D', 'tan'], ['DAE', 'tri'], ['DA', 'quin']]; // 答えと券種
const CASES = [
  ['競馬', Q(BET), { rpStake: 'stake' }, B3, [2, 3, 4, 6, 9, 16, 30]],
  ['競馬 長い名前', Q({ ...BET, c: LONG }), { rpStake: 'stake' }, [['A', 'tan'], ['CAE', 'tri'], ['B', 'tan']], [2, 3, 6, 12]],
  ['競馬 1人ずつ', Q(BET), { rpStake: 'stake', openStyle: 'one' }, B3, [3]],
  ['ルーレット', Q({ rp: 'rl', c: [], correct: '0:0,1:3', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['東日本', '西日本'] }, { x: 0.5, r: 1, c: 4, w: ['北海道', '新潟', '大阪', '秋田'] }] } }), {}, [['0:0'], ['1:3'], ['1:0']], [3, 6]],
  ['ヒット＆ブロー', Q({ rp: 'hb', c: LONG, correct: 'BAC' }), {}, [['BDE'], ['ACB'], ['DEF']], [3, 6]],
  ['並べ替え', Q({ c: LONG.slice(0, 4), correct: 'BADC' }), {}, [['BADC'], ['ABCD'], ['DCBA']], [3, 6]],
];
const show = (p, q, conf, ans, n, theme, wait) => p.evaluate(async ([q, conf, ans, n, theme, wait]) => {
  const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.roomId = 'R'; V.config = { mode: 'normal', ...conf }; V._st = null;
  V.questions = [{ ...q, design: theme ? App.Themes.apply({}, theme) : {} }];
  window.__fakeDb.ref('rooms/R/players').set(Object.fromEntries(Array.from({ length: n }, (_, i) => { const [a, bet] = ans[i % ans.length]; return ['s' + String(i).padStart(2, '0'), { name: 'テスト' + (i + 1), isAlive: true, periodScore: 0, lastAnswer: a, ...(bet ? { rpBet: bet, bet: 3, rpStake: 3 } : {}) }]; })));
  V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_player', qIndex: 0, displayMode: 'flip' });
  await new Promise(r => setTimeout(r, wait)); await document.fonts.ready; V.fitAnswerText(document.querySelector('.th-wall'));
  const els = Object.values(V._answerWallBacks).map(b => b._textEl), px = els.map(e => parseFloat(getComputedStyle(e).fontSize));
  return { n: els.length, px: [...new Set(px.map(x => x.toFixed(1)))], over: els.filter(e => e.scrollWidth > e.parentElement.clientWidth + 2 || e.offsetHeight > e.parentElement.clientHeight + 2).length,
    fill: Math.max(...els.map(e => { const W = e.parentElement.clientWidth * 0.92, H = e.parentElement.clientHeight * 0.9; return Math.max(e.scrollWidth / W, e.offsetHeight / H, parseFloat(getComputedStyle(e).fontSize) / (H * 0.4)); })) };
}, [q, conf, ans, n, theme, wait]);
(async () => {
  const b = await launch(), bad = []; let cnt = 0;
  const see = (name, n, r) => { cnt++; if (r.n !== n) bad.push(`${name}: カード ${r.n}枚`); if (r.px.length !== 1) bad.push(`${name}: 字の大きさがちがう ${r.px.join('・')}px`); if (r.over) bad.push(`${name}: はみ出す ${r.over}枚`); if (r.fill < 0.8) bad.push(`${name}: 字が小さすぎる（枠の${Math.round(r.fill * 100)}%）`); };
  const p = await open(b, 1280, 720), t = await open(b, 1920, 1080);
  await Promise.all([
    (async () => { for (const [name, q, conf, ans, ns] of CASES) for (const n of ns) see(`${name} ${n}人`, n, await show(p, q, conf, ans, n, '', 250)); })(),
    (async () => { for (const th of await t.evaluate(() => App.Themes.list.map(x => x.id))) { const [, q, conf, ans] = CASES[0]; see(`競馬 ${th}`, 3, await show(t, q, conf, ans, 3, th, 400)); } })(),
  ]);
  await show(p, CASES[0][1], CASES[0][2], B3, 3, '', 2400); await p.screenshot({ path: `${OUT}/wall-same.png` });
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : `wall same ok（${cnt}通り）`); process.exit(bad.length ? 1 : 0);
})();
