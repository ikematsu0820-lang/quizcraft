// 確認用: モニターのどの場面も、前に何を映していても同じ場所に出る（2027-01-02 持ち主「なおして」。流れる問題だけ、正解の画面の後は上に寄っていた）
//   全部の形式の 番号・出題・解答オープン・正解 と、参加・途中経過・最終結果を、①まっさらから ②わざとずらした並べ方から 描いて比べる
const { launch, open } = require('./open_lib.js'); const L = require('./scene_real_lib');
(async () => {
  const b = await launch(), p = await open(b, 1280, 720), bad = [];
  const F = Object.entries(L.FIX).filter(([, q]) => !q.panel && q.type !== 'numgame').map(([k, q]) => [k, q, k === 'slide_flow' ? 'pick' : k === 'slide_two' ? 'two' : null]);
  const r = await p.evaluate(async ([F, names]) => {
    const V = App.Viewer, K = ['flexDirection', 'justifyContent', 'alignItems'], out = [], wait = (ms) => new Promise(r => setTimeout(r, ms));
    App.Ui.showView(App.Ui.views.viewerMain); V.roomId = 'R'; V._serverOffset = 0;
    window.__fakeDb.ref('rooms/R/players').set(Object.fromEntries(names.map((n, i) => ['s' + i, { name: n, isAlive: true, periodScore: i, totalScore: i, lastAnswer: null }])));
    const box = document.getElementById('viewer-main-text');
    await document.fonts.ready; V.questions = [{ ...F[0][1], design: {} }]; V.config = { mode: 'normal' }; V.render({ step: 'reveal_q', qIndex: 0 }); await wait(900); // 字の読み込みを待つ
    for (const [k, q, flow] of F) {
      V.questions = [{ ...q, design: {} }]; V.config = { mode: 'normal', ...(k === 'deck' ? { deck: true } : {}), ...(flow ? { slideshow: true, slideKind: flow, flowSec: 3 } : {}) };
      const timer = flow ? { timer: { totalMs: 12000, remainMs: 7500, running: false, flow: { kind: flow, n: q.c.length, ms: 3000 } } } : {};
      for (const st of [{ step: 'standby' }, { step: 'reveal_q_num' }, { step: 'reveal_q', ...timer }, { step: 'reveal_player', displayMode: 'flip' }, { step: 'reveal_correct', correct: 'あ' }, { step: 'intermediate_ranking' }, { step: 'final_ranking', finalFrom: 1 }]) {
        const one = async (pre) => { V._st = null; V._wallRevealed = null; App.Reveal._shown = null; box.innerHTML = ''; K.forEach((x, i) => { box.style[x] = pre ? pre[i] : ''; }); V.render({ qIndex: 0, ...st }); await wait(260); const e = [...box.children].find(x => x.offsetHeight), R = e && e.getBoundingClientRect(); return JSON.stringify([K.map(x => box.style[x]), R ? [Math.round(R.left / 4), Math.round(R.top / 4)] : null]); };
        await one(null); const a = await one(null), z = await one(['row-reverse', 'flex-end', 'flex-start']);
        if (a !== z) out.push(`${k} ${st.step}: ${a} → ${z}`);
      }
    }
    return out;
  }, [F, L.NAMES]);
  bad.push(...r);
  // 本当の続き方: 流れる4択の1問目 → 正解 → 2問目
  const y = await p.evaluate(async (q) => { const V = App.Viewer, t = (ms) => ({ totalMs: 12000, remainMs: ms, running: false, flow: { kind: 'pick', n: q.c.length, ms: 3000 } }), at = () => Math.round(document.querySelector('.fl-monitor .fl-now').getBoundingClientRect().top), w = () => new Promise(r => setTimeout(r, 300)); V.questions = [{ ...q, design: {} }, { ...q, design: {} }]; V.config = { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 3 }; V._st = null;
    V.render({ step: 'reveal_q', qIndex: 0, timer: t(7500) }); await w(); const a = at(); V.render({ step: 'reveal_correct', qIndex: 0, correct: 'ブラジル' }); await w(); V.render({ step: 'reveal_q', qIndex: 1, timer: t(7500) }); await w(); return [a, at()]; }, L.FIX.slide_flow);
  if (Math.abs(y[0] - y[1]) > 1) bad.push(`流れる4択の2問目が ${y[0]} → ${y[1]}`);
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'stage fresh ok'); process.exit(bad.length ? 1 : 0);
})();
