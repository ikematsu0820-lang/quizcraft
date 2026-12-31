// 確認用: 数字予想の結果（解答者）— 一番近くて勝った人にも、自分の答えと差が出る（2027-01-01 持ち主「はい」）
//   自分の印と✓が両方付いた札（okmine）は、自分の答えが正解そのものの時だけ
const { OUT, launch, open } = require('./open_lib.js');
const NUM = { type: 'free_written', q: '富士山の高さは？', correct: ['3776m'] }, DATE = { type: 'free_written', q: 'いつ？', correct: ['3月15日'] };
const CASES = [
  ['近くて勝ち', NUM, { lastResult: 'win', lastAnswer: '3700m', lastGain: 1 }, '良 差 76 +1点 | 3776m:ok 3700m:mine'],
  ['ぴったり', NUM, { lastResult: 'win', lastAnswer: '3776m', lastGain: 3 }, '良 ピタリ！ +3点 | 3776m:okmine'],
  ['外れ', NUM, { lastResult: 'lose', lastAnswer: '4000m', lastGain: 0 }, '悪 差 224 +0点 | 3776m:ok 4000m:mine'],
  ['日付で勝ち', DATE, { lastResult: 'win', lastAnswer: '3月12日', lastGain: 1 }, '良 差 3日 +1点 | 3月15日:ok 3月12日:mine'],
];
(async () => {
  const b = await launch();
  const out = (await Promise.all([[390, 844], [375, 667], [844, 390], [1280, 800]].map(async ([W, H]) => {
    const p = await open(b, W, H), res = [];
    for (const [name, q, pl, want] of CASES) {
      const got = await p.evaluate(([q, pl]) => {
        App.Ui.showView(document.getElementById('player-game-view'));
        currentQuestion = q; roomConfig = { mode: 'normal', nearPin: true };
        renderResultScreen(pl);
        const w = document.querySelector('.result-wrap'), t = (e) => e ? e.innerText.replace(/\s+/g, '') : '';
        const st = w.querySelector('.pl-stamp-good') ? '良' : w.querySelector('.pl-stamp-bad') ? '悪' : 'なし';
        const head = [w.querySelector('.pl-diff-k') ? '差' : '', t(w.querySelector('.result-badge')), t(w.querySelector('.pl-gain'))].filter(Boolean).join(' ');
        const chips = [...w.querySelectorAll('.result-answers .pl-ans')].map(e => `${t(e.querySelector('.pl-ans-t'))}:${/pl-ans-(\w+)/.exec(e.className)[1]}`).join(' ');
        const low = [...w.querySelectorAll('.pl-ans')].pop().getBoundingClientRect().bottom;
        return [`${st} ${head} | ${chips}`, low <= innerHeight && document.documentElement.scrollWidth <= innerWidth];
      }, [q, pl]);
      await p.screenshot({ path: `${OUT}/near-win-${W}-${CASES.findIndex(c => c[0] === name)}.png` });
      if (got[0] !== want || !got[1]) res.push(`NG ${W}x${H} ${name}: ${got[0]}${got[1] ? '' : ' 画面の外'}`);
    }
    return res;
  }))).flat();
  console.log(out.join('\n') || 'near win ok');
  await b.close();
})();
