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
  // 本当の流れ（1問の再生）で、〇・差・点・答えの札が切れずに全部見える
  await Promise.all([[390, 844], [375, 667], [844, 390], [1280, 800]].map(async ([W, H]) => {
    const p = await open(b, 1920, 1080, { http: true });
    await p.evaluate((q) => { App.State.currentShowId = 'S'; App.Trial.bots = false; App.Trial.begin({ mode: 'normal', nearPin: true }, [q]); }, NUM);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: `#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov .tr-f-pl{position:fixed!important;left:0!important;top:0!important;width:${W}px!important;height:${H}px!important;z-index:2147483647!important;visibility:visible!important}` });
    const next = () => p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()), step = () => p.evaluate(() => document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Studio.currentStepId);
    for (let i = 0; i < 3 && await step() < 2; i++) { await next(); await p.waitForTimeout(1500); }
    const f = p.frames().find(x => /autoName/.test(x.url()));
    await f.fill('.kb-answer-input', '3700'); await f.evaluate(() => [...document.querySelectorAll('.kb-answer button')].find(x => x.textContent.trim() === '送信').click());
    for (let i = 0; i < 5 && !await f.evaluate(() => !!document.querySelector('.result-wrap .pl-gain')); i++) { await p.waitForTimeout(900); await next(); await p.waitForTimeout(900); }
    await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/near-win-real-${W}.png`, clip: { x: 0, y: 0, width: W, height: H } });
    const cut = await f.evaluate(() => ['.pl-stamp', '.pl-diff', '.pl-numline', '.pl-gain', '.pl-ans-ok', '.pl-ans-mine'].filter(s => {
      const e = document.querySelector('.result-wrap ' + s); if (!e) return true;
      const r = e.getBoundingClientRect(); let t = 0, l = innerHeight;
      for (let a = e.parentElement; a; a = a.parentElement) if (getComputedStyle(a).overflowY !== 'visible') { const q = a.getBoundingClientRect(); t = Math.max(t, q.top); l = Math.min(l, q.bottom); }
      return r.top < t - 1 || r.bottom > l + 1;
    }).map(s => `${s} ${(() => { const r = document.querySelector('.result-wrap ' + s)?.getBoundingClientRect(); return r ? Math.round(r.top) + '〜' + Math.round(r.bottom) : 'なし'; })()}`).concat(((e) => `欄 ${Math.round(e.top)}〜${Math.round(e.bottom)}`)(document.getElementById('player-input-container').getBoundingClientRect())));
    if (cut.length > 1) out.push(`NG ${W}x${H} 切れる: ${cut.join('・')}`);
  }));
  console.log(out.join('\n') || 'near win ok');
  await b.close();
})();
