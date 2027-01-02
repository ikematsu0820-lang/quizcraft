// 確認用: フリーの早押しで「正解」の欄が空でも、画面に置いた「正解で出る」文字が、司会者・解答者の正解になる（2027-01-02 持ち主「なおして」。前は「---」と空の札）
//   欄に書いてあればそちら。どちらも無い時は、解答者に空の札を出さない。セットの中身は変えない
const { OUT, launch, host, goStep } = require('./open_lib.js');
const T = (id, t, look, x, y, w, h, o) => ({ id, k: 'text', t, look, x, y, w, h, ...o });
const q = (items, correct = ['']) => ({ type: 'free_oral', q: '一番大きい都市は？', correct, points: 10, isQNumHidden: true, dk: { v: 1, items: [T('a', '一番大きい都市は？', 'plate', 110, 200, 1380, 330), ...items] } });
const OK = T('n', '東京', 'row', 400, 620, 800, 170, { on: 'ans', bg: 'good' });
const CASES = [['画面の字', q([OK]), '東京'], ['いくつもある時は正解の板', q([T('m', '人口は約1400万人で、2位は横浜市', 'ink', 50, 500, 1500, 300, { on: 'ans' }), OK]), '東京'], ['欄が先', q([OK], ['東京都']), '東京都'], ['どちらも無い', q([]), '']];
(async () => {
  const b = await launch(), bad = [];
  await Promise.all(CASES.map(async ([name, qq, want]) => {
    const p = await host(b, 1280, 800, { mode: 'buzz', buzzV: 2, deck: true }, [qq]), ok = (t, c, x) => { if (!c) bad.push(`${name} ${t} ${JSON.stringify(x)}`); };
    await p.evaluate(() => { const f = document.createElement('iframe'); f.id = 'pp'; f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:760px;z-index:2147483647'; f.src = `${location.pathname}?room=${App.State.currentRoomId}&autoName=${encodeURIComponent('さくら')}`; document.body.append(f); });
    await p.waitForTimeout(2600); await goStep(p, 2); await p.waitForTimeout(600);
    const h = await p.evaluate(() => document.getElementById('console-card-correct').textContent.trim()); ok('司会者', h === (want || '---'), h);
    await p.evaluate(() => App.Studio.setStep(5)); await p.waitForTimeout(1500);
    const s = await p.evaluate(() => (window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`) || {}).correct || ''); ok('部屋へ書く正解', s === want, s);
    const pl = await p.evaluate(() => { const D = document.getElementById('pp').contentWindow.document; return { n: D.querySelectorAll('.result-correct-box .pl-ans').length, t: (D.querySelector('.result-correct-box') || {}).textContent, k: !!D.querySelector('.result-kicker') }; });
    ok('解答者', want ? pl.n === 1 && pl.t.trim() === want : pl.n === 0 && !pl.k, pl);
    ok('中身はそのまま', await p.evaluate((c) => App.Data.studioQuestions[0].correct[0] === c, qq.correct[0]));
    if (name === '画面の字') await p.screenshot({ path: `${OUT}/deck-answer.png` });
    await p.context().close();
  }));
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'deck answer ok'); process.exit(bad.length ? 1 : 0);
})();
