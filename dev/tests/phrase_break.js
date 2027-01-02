// 確認用: モニターの字が言葉の途中で折れない（2027-01-02 持ち主「なおして」。競馬の「ぶ／どう」「単勝／×6.4／3点」、フリーの「一番大／きい」）
//   解答オープンのカード（人数ごと）と、フリーの文字と、流れる問題。言葉の分け方はブラウザごとの作りに頼らない（App.Phrase）
const { OUT, launch, open } = require('./open_lib.js');
// 言葉の字が、全部同じ行にあるか
const LINE = `window.__line = (root, words) => { const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), cs = []; while (it.nextNode()) { const n = it.currentNode; for (let i = 0; i < n.data.length; i++) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + 1); const b = r.getClientRects()[0]; cs.push([n.data[i], b ? Math.round(b.top + b.height / 2) : null]); } } const s = cs.map(x => x[0]).join(''); return words.filter(w => { const k = s.indexOf(w); if (k < 0) return true; const y = cs.slice(k, k + w.length).map(x => x[1]).filter(v => v !== null); return Math.max(...y) - Math.min(...y) > 4; }); };`;
(async () => {
  const b = await launch(), bad = [];
  await Promise.all([0].map(async () => {
    const p = await open(b, 1280, 720); await p.evaluate(LINE);
    for (const n of [1, 2, 3, 4, 6, 9]) {
      const r = await p.evaluate(async (n) => {
        const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.roomId = 'R'; V.config = { mode: 'normal', rpStake: 'stake' };
        V.questions = [{ type: 'sort', rp: 'bet', bets: ['tan', 'tri'], q: 'どれが勝つ？', c: ['いちご', 'りんご', 'みかん', 'ぶどう', 'もも', 'メロン', 'すいか', 'なし'], correct: 'DABCEFGH', odds: { tan: 6.4, tri: 100 }, design: {} }];
        window.__fakeDb.ref('rooms/R/players').set(Object.fromEntries(Array.from({ length: n }, (_, i) => ['s' + i, { name: 'テスト' + (i + 1), isAlive: true, periodScore: 0, lastAnswer: i % 2 ? 'DAE' : 'D', rpBet: i % 2 ? 'tri' : 'tan', bet: 3, rpStake: 3 }])));
        V.render({ step: 'reveal_player', qIndex: 0, displayMode: 'flip' }); await new Promise(r => setTimeout(r, 2600));
        return Object.values(V._answerWallBacks).map((e, i) => window.__line(e._textEl, [...(n > 4 ? (i % 2 ? ['3連単', '×100', '3点'] : ['単勝', '×6.4', '3点']) : [i % 2 ? '3連単 ×100 3点' : '単勝 ×6.4 3点']), ...(i % 2 ? ['ぶどう', 'いちご', 'もも'] : ['ぶどう'])])).flat();
      }, n);
      if (r.length) bad.push(`競馬 ${n}人: ${r}`);
      if (n === 3) await p.screenshot({ path: `${OUT}/phrase-wall.png` });
    }
    const D = [['日本で一番大きい都市は？', 1380, 330, 'plate', ['日本', '一番', '大きい', '都市']], ['ぶどう', 220, 300, 'row', ['ぶどう']], ['世界で一番長い川はどこの国を流れている？', 900, 260, 'plate', ['世界', '一番', '長い', '流れて']], ['ヒント 鼻が長い動物', 500, 260, 'tag', ['ヒント', '動物']]];
    const d = await p.evaluate(async (D) => {
      const out = [];
      for (const [t, w, h, look, words] of D) {
        const el = document.createElement('div'); el.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;z-index:9999'; document.body.append(el);
        App.Deck.draw(el, { type: 'free_oral', correct: [''], dk: { v: 1, items: [{ id: 'a', k: 'text', t, look, x: 100, y: 100, w, h }] } }, { design: {} }); await new Promise(r => setTimeout(r, 120));
        const tx = el.querySelector('.dk-tx'), bd = el.querySelector('.dk-bd'), bk = window.__line(tx, words);
        if (bk.length) out.push(`${t}: ${bk}`); if (tx.scrollWidth > bd.clientWidth + 2 || tx.offsetHeight > bd.clientHeight + 2) out.push(`${t}: 枠からはみ出す`); el.remove();
      }
      return out;
    }, D);
    const fl = await p.evaluate(async () => {
      const V = App.Viewer, c = ['オーストラリア連邦とニュージーランド', 'アルゼンチンの首都ブエノスアイレス'], out = [], w = ['オーストラリア', 'ニュージーランド', 'アルゼンチン', 'ブエノスアイレス', '南半球', '大きい'];
      V.questions = [{ type: 'choice', q: '南半球にある国のうち、面積が一番大きいのはどれかを早く見つけて答えよう', c, correct: [0], design: {} }]; V.config = { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 3 };
      for (const ms of [9000, 4000]) { V._st = null; V.render({ step: 'reveal_q', qIndex: 0, timer: { totalMs: 9000, remainMs: ms, running: false, flow: { kind: 'pick', n: 2, ms: 3000 } } }); await new Promise(r => setTimeout(r, 300)); const box = document.getElementById('viewer-main-text'), t = box.textContent; out.push(...window.__line(box, w.filter(x => t.includes(x)))); }
      return out;
    });
    if (fl.length) bad.push(`流れる問題 ${fl}`);
    d.forEach(x => bad.push(`フリー ${x}`));
    await p.context().close();
  }));
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'phrase break ok'); process.exit(bad.length ? 1 : 0);
})();
