// 5 同点の合計時間・タイムレース／6 下の順位から1つずつ
const { launch, confs, game, pool, L } = require('./rc_lib.js'); const F = L.FIX;
const K = {
  択一: ['choice', F.choice, {}, async (g, f) => g.tap(f, '.player-choice-list button', '琵琶湖')],
  並べ替え: ['sort', F.sort, {}, async (g, f) => { for (const t of ['北海道', '東京', '大阪', '沖縄']) { await g.tap(f, '#player-input-container button', t); await g.wait(60); } return g.tap(f, 'button', '送信'); }],
  競馬: ['rank_pick', { ...F.rank_pick, bets: ['tan'] }, { rpStake: 'fixed', rpReveal: 'all' }, async (g, f) => { await g.tap(f, '.rp-cand[data-l="B"]'); await g.wait(80); return g.tap(f, 'button', '送信'); }],
  ルーレット: ['rank_rl', F.rank_rl, { rpStake: 'fixed' }, async (g, f) => { await g.tap(f, '.rlb-c[data-a="0:0"]'); await g.wait(80); return g.tap(f, 'button', '送信'); }],
  'ヒット＆ブロー': ['rank_hb', F.rank_hb, { rpReveal: 'all' }, async (g, f) => { for (const l of ['B', 'A', 'C']) { await g.tap(f, `.rp-cand[data-l="${l}"]`); await g.wait(60); } return g.tap(f, 'button', '送信'); }],
};
const WIN = { 同順位: { gameType: 'score', tieBreak: 'none' }, 合計時間: { gameType: 'score', tieBreak: 'time' }, タイムレース: { gameType: 'timerace', tieBreak: 'none' } };
(async () => {
  const b = await launch(), C = await confs(b, Object.values(K).map(x => x[0])), jobs = [];
  for (const [k, [card, q, c, ans]] of Object.entries(K)) for (const [w, wc] of Object.entries(WIN)) if (w !== '同順位') jobs.push(async () => {
    const g = await game(b, { ...C[card], ...c, ...wc }, [q, { ...q, q: q.q + '（2問目）' }], `5_${k}_${w}`), done = {}, sent = [];
    for (let i = 0; i < 45; i++) {
      const st = await g.db('status') || {}, qi = st.qIndex || 0, step = await g.step();
      if (st.step === 'final_ranking' && !(await g.p.evaluate(() => App.Studio._finalView().next))) break;
      if (step === 2 && !done[qi] && ['answering', 'question', 'reveal_q'].includes(st.step)) { done[qi] = 1; await g.wait(700); sent.push(await ans(g, g.P[0])); await g.wait(2600); sent.push(await ans(g, g.P[1])); await g.wait(900); if (!qi && w === 'タイムレース') await g.shot('vr-p0', '解答後'); continue; }
      await g.main();
    }
    await g.wait(900);
    const ps = await g.pl(), rk = await g.p.evaluate(() => App.RuleEngine.standings(App.Data.players, App.Data.currentConfig, 0).rows.map(r => `${r.rank}位${r.p.name}`).join(' '));
    const conf = await g.db('config');
    console.log(`[5] ${k}｜${w}｜${rk}｜` + ps.map(x => `${x.name} ${x.periodScore}点 合計${x.periodCorrectTime === undefined ? 'なし' : (x.periodCorrectTime / 1000).toFixed(1) + '秒'} 最後の問題${x.lastElapsedMs ? (x.lastElapsedMs / 1000).toFixed(1) + '秒' : '—'}`).join('、') + `｜送れた ${sent}｜部屋の設定 ${conf.gameType}/${conf.tieBreak}｜モニター ` + await g.M.evaluate(() => (document.querySelector('.th-rank') || {}).innerText?.replace(/\s+/g, ' ')));
    await g.shot('vr-m', 'モニター'); await g.close();
  });
  if (0) {}
  const seen = (f, names) => f.evaluate((names) => { const op = (e) => { let o = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const c = getComputedStyle(x); if (c.visibility === 'hidden' || c.display === 'none') return 0; o *= Number(c.opacity); } return o; }; return names.filter(n => [...document.querySelectorAll('#viewer-content *')].some(e => [...e.childNodes].some(t => t.nodeType === 3 && t.data.trim() === n) && e.getClientRects().length && op(e) > 0.6)); }, names);
  for (const [k, turn] of []) for (const rv of ['one', 'all']) jobs.push(async () => {
    const [card, q, c, ans] = K[k], g = await game(b, { ...C[card], ...c, rpReveal: rv, ...(turn ? { rpHbTurn: 'turn' } : {}) }, [q, q], `6_${k}${turn ? '順番' : ''}_${rv === 'one' ? '1つずつ' : '一度に'}`);
    await g.to(2); await g.wait(600); if (!turn) { await ans(g, g.P[0]); await ans(g, g.P[1]); } await g.wait(900);
    let btn = ''; for (let i = 0; i < 8 && await g.step() < 5; i++) btn = await g.main(450);
    const t0 = Date.now(), log = []; let last = '', n = 0;
    while (Date.now() - t0 < 6500) { const s = (await seen(g.M, ['りんご', 'いちご', 'みかん'])).join('・') || 'なし'; if (s !== last) { log.push(`${((Date.now() - t0) / 1000).toFixed(1)}秒 ${s}`); last = s; await g.shot('vr-m', `押さずに${++n}`); } await g.wait(120); }
    console.log(`[6] ${g.tag}｜最後に押した「${btn}」｜押さずに待つ: ${log.join(' → ')}｜次のボタン「${await g.p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim())}」`); await g.shot('', '司会者'); await g.close();
  });
  await pool(5, jobs); await b.close(); console.log('done');
})();
