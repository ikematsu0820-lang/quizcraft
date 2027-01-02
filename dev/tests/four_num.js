// 4色の択一では「記号の色」が欄に出ない。1色の時に選んだ色が残っていても、モニターのどこにも出さず、テーマの色にする（2027-01-02 持ち主「テーマは3つともはい」の2つ目）
//   前は、最終結果の順位の番号などにだけ出ていた。全部の番組のテーマで、最終結果・途中経過・第◯問・5つ以上の選択肢の記号を見る。
//   ・1色に戻すと、選んだ色がまた出る（値は消さない）。4色でない択一・カードでは今までどおり出る
const { launch, open } = require('./open_lib.js');
const G = '#00ff00';
(async () => {
  const b = await launch(), p = await open(b, 1280, 720), bad = [];
  const r = await p.evaluate(async (G) => {
    const V = App.Viewer, T = App.Themes, out = [], log = []; App.Ui.showView(App.Ui.views.viewerMain);
    const pl = Object.fromEntries(['さくら', 'けんた', 'みさき', 'ゆうた'].map((name, i) => ['p' + i, { name, isAlive: true, totalScore: 40 - i * 10, periodScore: 40 - i * 10 }]));
    const pick = { type: 'choice', q: '日本一大きい湖は？', c: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], correct: [1], correctIndex: 1 }, five = { ...pick, c: [...pick.c, '猪苗代湖'] }, ox = { ...pick, ox: true, c: ['〇', '✕'], correct: [0], correctIndex: 0 };
    const draw = async (qs, d, st, sel) => {
      Object.assign(V, { roomId: 'R' + Math.random().toString(36).slice(2), _rankPrev: {}, _rankPrevScore: {}, config: { mode: 'normal' }, _players: pl, questions: qs.map(q => ({ ...q, design: d })) });
      window.__fakeDb.ref(`rooms/${V.roomId}/players`).set(pl);
      const M = document.getElementById('viewer-main-text'); M.innerHTML = '';
      V.render({ qIndex: 0, programTitle: '年末クイズ大会', ...st });
      for (let i = 0; i < 100 && !M.querySelector(sel); i++) await new Promise(r => setTimeout(r, 20));
      const l = [...M.querySelectorAll(sel)].map(e => { const s = getComputedStyle(e); return s.backgroundColor + ' ' + s.color; });
      return l.length ? l.join('|') : 'なし';
    };
    const fin = [{ step: 'final_ranking', finalTop: 3, finalReveal: 3 }, '.th-rank-no'];
    const S = { 最終結果: [[pick], ...fin], 途中経過: [[pick], { step: 'intermediate_ranking' }, '.th-rank-no'], '第◯問': [[pick], { step: 'reveal_q_num' }, '.bv-tv-no'], '5つの選択肢': [[five], { step: 'reveal_q' }, '.tv-row .choice-prefix'], '最後が〇✕の問題': [[ox, pick], ...fin] };
    for (const t of T.list.filter(t => t.tv)) for (const [name, [qs, st, sel]] of Object.entries(S)) {
      const of = (o) => draw(qs, { ...T.apply({}, t.id), cSkin: 'tv', ...o }, st, sel), mine = { numColor: G };
      const plain = await of({ cPalette: 'four' }), four = await of({ cPalette: 'four', ...mine }), one = await of({ cPalette: '', ...mine }), one0 = await of({ cPalette: '' });
      if (plain === 'なし') { out.push(`${t.id} ${name}: 画面が出ない`); continue; }
      if (four !== plain) out.push(`${t.id} ${name}: 4色の択一なのに、欄に出ない「記号の色」が出る（${four.slice(0, 40)}）`);
      if (name !== '第◯問' && (one === one0 || !one.includes('rgb(0, 255, 0)'))) out.push(`${t.id} ${name}: 1色の択一で、選んだ色が出ない`);
      log.push(name);
    }
    const d = { ...T.apply({}, 'golden'), cPalette: 'four', numColor: G }, w = App.DesignKeys.worn;
    if (!w || w.call(App.DesignKeys, d, [pick]).numColor || d.numColor !== G) out.push('描く時に外れない・値そのものが消える');
    else if (App.DesignKeys.worn(d, [{ ...pick, mode: 'dobon' }]) !== d) out.push('カードでも外れる');
    return { out, n: log.length };
  }, G);
  bad.push(...r.out); await b.close();
  bad.slice(0, 40).forEach(x => console.log('NG ' + x)); console.log(bad.length ? `four num: 合わない所 ${bad.length}` : `four num ok（${r.n}通り）`); process.exit(bad.length ? 1 : 0);
})();
