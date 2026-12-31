// 確認用: 正解の発表より遅れて届いた判定（正解者・部分点・人数）も、最初から届いていた時と同じ画面になる（2027-01-01 持ち主「はい」）
//   並べ替えの部分点の人がモニターに出ないことがあった。どの発表の形でも、遅れて届いた画面と最初から届いた画面を比べる
const { OUT, launch, open } = require('./open_lib.js');
const SORT = { type: 'sort', q: '古い順に', c: ['平安', '縄文', '江戸', '鎌倉'], correct: 'BADC' }, FREE = { type: 'free_written', q: '日本で一番高い山は？', correct: ['富士山'] };
const CHOICE = { type: 'choice', q: 'どっち', c: ['A', 'B', 'C', 'D'], correct: [1] }, TWO = { type: 'choice', q: '分ける', sides: ['左', '右'], c: ['あ', 'い', 'う'], correct: '011', shuffle: false };
const pt = { mode: 'normal', sortPartial: 'per', sortPartPts: 1 };
const CASES = {
  '並べ替え': [SORT, pt, 'BADC', 'BACD'],
  '並べ替え・解説': [{ ...SORT, commentary: '縄文が一番古い' }, pt, 'BADC', 'BACD'],
  '並べ替え・人数と倍率': [SORT, { ...pt, rvCount: 'on' }, 'BADC', 'BACD', { rpPayout: [{ k: '単勝', x: 3.2 }] }],
  '帯': [FREE, { mode: 'normal' }, '富士山', '北岳'],
  '全画面': [FREE, { mode: 'normal', revealStyle: 'full' }, '富士山', '北岳'],
  '問題文の下': [FREE, { mode: 'normal', revealStyle: 'inline', rvCount: 'on' }, '富士山', '北岳'],
  '択一': [CHOICE, { mode: 'normal', rvCount: 'on' }, 1, 2],
  '流れる2択': [TWO, { mode: 'normal', slideshow: true, slideKind: 'two', uniformPts: 1 }, '011', '010'],
};
(async () => {
  const b = await launch(), p = await open(b, 1280, 720), out = [];
  const draw = (q, conf, st, ps) => p.evaluate(([q, conf, st, ps]) => {
    const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = conf; V.questions = [q]; V.roomId = 'R'; V._players = ps;
    V.render({ step: 'standby', qIndex: 0 }); V.render(Object.assign({ step: 'reveal_correct', qIndex: 0, correct: V.getAnswerString(q) }, st));
  }, [q, conf, st, ps]);
  const read = () => p.evaluate(() => [...document.querySelectorAll('#viewer-main-text :is(.rv-strip, .rv-box)')].map(e => `${e.className.replace(' rv-still', '')} ${e.innerText.replace(/\s+/g, ' ').trim()}`).join(' / '));
  for (const [name, [q, conf, a, b2, st = {}]] of Object.entries(CASES)) {
    const wait = { x: { name: '赤井', lastAnswer: a }, y: { name: '青木', lastAnswer: b2 }, z: { name: '黄田', lastAnswer: null } };
    const part = q.type === 'sort' || q.sides;
    const done = { x: { name: '赤井', lastAnswer: a, lastResult: 'win', lastGain: 3, periodScore: 3 }, y: { name: '青木', lastAnswer: b2, lastResult: 'lose', ...(part ? { partialHits: 2, lastGain: 2, periodScore: 2 } : {}) }, z: { name: '黄田', lastAnswer: null, lastResult: 'lose' } };
    await draw(q, conf, st, done); await p.waitForTimeout(1300); const fresh = await read();
    await draw(q, conf, st, wait); await p.waitForTimeout(700);
    await p.evaluate((ps) => { App.Viewer._players = ps; App.Reveal.updateLive(); }, done); await p.waitForTimeout(1300);
    const late = await read();
    const kept = await p.evaluate(() => { const e = document.querySelector('#viewer-main-text .rv-who'); App.Reveal.updateLive(); return !!e && e.isConnected; }); // 変わっていなければ触らない
    const inside = await p.evaluate(() => { const s = document.getElementById('viewer-content').getBoundingClientRect(); return [...document.querySelectorAll('#viewer-main-text .rv-name')].every(e => { const r = e.getBoundingClientRect(); return r.bottom <= s.bottom + 1 && r.right <= s.right + 1 && r.top >= s.top; }); });
    await p.screenshot({ path: `${OUT}/part-late-${Object.keys(CASES).indexOf(name)}.png` });
    if (late !== fresh || !kept || !inside || !/赤井/.test(late) || (part && !/部分点 ?青木 ?\+2/.test(late)) || (st.rpPayout && !/3\.2/.test(late))) out.push(`NG ${name}: 遅れて「${late}」 最初から「${fresh}」 残す=${kept} 画面の中=${inside}`);
  }
  console.log(out.join('\n') || 'part late ok');
  await b.close();
})();
