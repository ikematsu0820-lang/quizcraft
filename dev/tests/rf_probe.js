// 作業用: 予想（競馬・ルーレット・ヒット＆ブロー）の「タイムレース」と「合計時間」が本番で効くか（直す前の動きを見る）
const { launch, host, goStep } = require(process.cwd() + '/dev/tests/open_lib.js'); const OUT = process.env.OUT;
const H = ['ア', 'イ', 'ウ', 'エ', 'オ'];
const Q = { 択一: [{ type: 'choice', q: 'Q', c: H, correct: [0], shuffle: false }, 0, 1], 競馬: [{ type: 'sort', rp: 'bet', bets: ['tan'], q: 'Q', c: H, correct: 'ABC' }, 'A', 'B', 'tan'],
  ルーレット: [{ type: 'sort', rp: 'rl', q: 'Q', c: [], correct: '0:0', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['a', 'b'] }, { x: 5, r: 1, c: 2, w: ['c', 'd'] }] } }, '0', '1'], ヒット: [{ type: 'sort', rp: 'hb', q: 'Q', c: H.slice(0, 4), correct: 'ABC' }, 'ABC', 'BCA'] };
(async () => {
  const b = await launch(), jobs = [];
  for (const [k, [q, ok, ng, bet]] of Object.entries(Q)) for (const [n, c] of Object.entries({ 得点制: {}, タイムレース: { gameType: 'timerace' }, 合計時間: { gameType: 'score', tieBreak: 'time' } })) for (const stake of k === '競馬' || k === 'ルーレット' ? ['stake', 'fixed'] : ['']) jobs.push(async () => {
    const p = await host(b, 1280, 860, { mode: 'normal', scoreType: 'uniform', uniformPts: 4, ...(stake ? { rpStake: stake } : {}), ...c }, [q]); await goStep(p, 2); await p.waitForTimeout(400);
    // p0 遅い正解・p1 早い正解・p2 誤答
    const say = await p.evaluate(([ok, ng, bet]) => { const r = `rooms/${App.State.currentRoomId}/players`, at = App.Studio._answerOpenAt || Date.now(), RL = App.Roulette, q0 = App.Data.studioQuestions[0]; if (q0.rp === 'rl') { const all = []; RL.grid(q0).blocks.forEach((b, i) => b.cells.forEach((x, j) => all.push(x.k ?? `${i}:${j}`))); ok = all.find(a => RL.isCorrect(App.Data.currentConfig, q0, a)) ?? `0`; ng = all.find(a => !RL.isCorrect(App.Data.currentConfig, q0, a)) ?? '1'; }
      if (q0.type === 'choice') { ok = q0.correct[0]; ng = (ok + 1) % 5; }
      [['p0', ok, 5000], ['p1', ok, 1000], ['p2', ng, 2000]].forEach(([id, a, ms]) => window.__fakeDb.ref(`${r}/${id}`).update({ lastAnswer: a, answerTime: at + ms, answerPressAt: at + ms, betPts: 1, hbTries: 1, ...(bet ? { rpBet: bet } : {}) })); return [ok, ng]; }, [ok, ng, bet]);
    await p.waitForTimeout(400); await goStep(p, 5); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const c = App.Data.currentConfig, pl = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`), s = App.RuleEngine.standings(pl, c, 0).rows; return { gameType: c.gameType, tieBreak: c.tieBreak, rows: s.map(x => `${x.rank}位 ${x.p.name} ${x.p.periodScore}${c.gameType === 'timerace' ? '問正解' : '点'} ${x.p.lastResult} 時間=${x.p.periodCorrectTime ?? 'なし'}`) }; });
    console.log(`${k} ${stake} ${n}: 答え=${JSON.stringify(say)} ${JSON.stringify(r)}`); await p.context().close();
  });
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
  // 競馬のルールの欄
  const { open } = require(process.cwd() + '/dev/tests/open_lib.js');
  for (const [W, w, h] of [['スマホ', 390, 844], ['PC', 1280, 900]]) { const p = await open(b, w, h), sp = w < 768;
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click(); }); await p.waitForTimeout(900);
    await p.evaluate((sp) => { App.Data.currentConfig.gameType = 'timerace'; if (sp) App.CreatorMobile.openSheet('rules'); else document.querySelector('.cp-tab[data-cp-panel="rules"]').click(); }, sp); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click())); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/${W}-競馬のタイムレース.png` }); await p.context().close(); }
  await b.close(); console.log('probe done');
})();
