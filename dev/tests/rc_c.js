// 3 パネルの早押しの誤答／4 時間内は何個でも
const { launch, confs, game, pool, L } = require('./rc_lib.js'); const F = L.FIX;
const K = { 一問一答: ['free', F.free], 連想: ['assoc_group', F.assoc_group], パネル埋め: ['panel_quiz', F.panel_quiz], 'ジャンル×点': ['panel_genre', F.panel_genre], 多答: ['panel_many', F.panel_many] };
const S = { '最初のまま（続行・答え直しあり・押した順）': {}, '誤答後 問題終了': { buzzWrongAction: 'end' }, '誤答者 答え直しなし': { buzzPenalty: 'otetski' }, '誤答者 数秒停止8秒': { buzzPenalty: 'time_ban', buzzPenaltyTime: 8 }, '誤答者 休み1問': { buzzPenalty: 'rest', buzzRestCount: 1 }, 'ほかの人 全員押し直し': { buzzRequeue: 'reset' } };
(async () => {
  const b = await launch(), C = await confs(b, Object.values(K).map(x => x[0])), jobs = [];
  const who = (g) => g.p.evaluate(() => { const id = App.Studio._pb ? App.Studio.pbAnswerer() : App.Studio.buzzWinner; return id ? (App.Data.players[id] || {}).name : 'なし'; });
  const buzz = async (g, i) => { const r = await g.P[i].evaluate(() => { const e = [...document.querySelectorAll('.pbp-buzz, #player-buzz-btn')].find(e => e.getClientRects().length && !e.disabled); if (!e) return '押せない'; e.click(); e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return '押した'; }); await g.wait(800); return r; };
  for (const [k, [card, q]] of Object.entries(K)) Object.entries(S).forEach(([s, sc], n) => jobs.push(async () => {
    const pan = !!q.panel, g = await game(b, { ...C[card], mode: 'buzz', buzzV: 2, buzzWrongAction: 'next', buzzPenalty: 'none', buzzRequeue: 'keep', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 0, ...sc }, [q, q], `3_${k}_${n}`);
    const log = []; for (let i = 0; i < 9 && !(pan ? await g.p.evaluate(() => !!App.Studio._pb) : await g.step() >= 2); i++) await g.main(); await g.wait(900);
    if (pan && !q.panelSay) { await g.p.evaluate(() => document.querySelector('[data-pb-idx="0"]').click()); await g.wait(900); }
    if (k === '連想') { await g.p.evaluate(() => document.querySelector('#host-control-view .mans-hint-next')?.click()); await g.wait(900); }
    log.push(`赤 ${await buzz(g, 0)}→解答者 ${await who(g)}`); log.push(`続けて青 ${await buzz(g, 1)}（押した印 ${(await g.pl())[1].buzzTime ? 'あり' : 'なし'}）`);
    await g.p.evaluate((pan) => { if (pan) document.getElementById('pb-ng').click(); else App.Studio.judgeBuzz(false); }, pan); await g.wait(2600);
    const st = await g.db('status'); log.push(`✕の後: 解答者 ${await who(g)} 段 ${st.step}${st.pb ? (st.pb.finished ? '・盤は終わり' : '・盤は続く') : ''}`);
    await g.shot('vr-p0', 'バツの後の赤'); if (n < 2) { await g.shot('', 'バツの後の司会者'); await g.shot('vr-m', 'バツの後のモニター'); }
    // 青が残っていれば青も✕にしてから、赤がもう一度押せるか（答え直しなし・停止・休みの違いはここに出る）
    if (await who(g) === '青') { await g.p.evaluate((pan) => { if (pan) document.getElementById('pb-ng').click(); else App.Studio.judgeBuzz(false); }, pan); await g.wait(2600); log.push(`青も✕: 段 ${(await g.db('status')).step}`); }
    log.push(`赤がもう一度 ${await buzz(g, 0)}→解答者 ${await who(g)}`);
    console.log(`[3] ${k}｜${s}｜${log.join('｜')}`); await g.close();
  }));
  for (const k of []) for (const keep of [false, true]) jobs.push(async () => {
    const [card, q] = K[k], g = await game(b, { ...C[card], mode: 'nominate', multiKeep: keep, answerSec: 9, scoreType: 'uniform', uniformPts: 10 }, [q, q], `4_${k}_${keep ? '何個でも' : '1つで交代'}`), log = [];
    for (let i = 0; i < 9 && !(await g.p.evaluate(() => !!App.Studio._pb)); i++) await g.main(); await g.wait(700);
    const id = (await g.pl())[0].id; await g.p.evaluate((id) => document.querySelector(`[data-pb-nom="${id}"]`)?.click(), id); await g.wait(600); log.push(`指名 ${await who(g)}`);
    const t0 = Date.now(), hit = async (i) => { await g.p.evaluate((i) => { document.querySelector(`[data-pb-idx="${i}"]`)?.click(); }, i); await g.wait(400); if (!q.panelSay) { await g.p.evaluate(() => document.getElementById('pb-ok').click()); await g.wait(500); } };
    await hit(0); log.push(`1つ正解した後 ${await who(g)}`); await g.shot('', '1つ正解した後の司会者'); await g.shot('vr-p0', '1つ正解した後の赤'); await hit(1); log.push(`もう1つ押した後 ${await who(g)}`); log.push(`点 ${(await g.pl())[0].periodScore}`);
    await g.wait(Math.max(0, 10500 - (Date.now() - t0))); log.push(`9秒たった後 ${await who(g)}`); console.log(`[4] ${k}｜${keep ? '時間内は何個でも' : '1つで交代'}｜${log.join('｜')}`); await g.close();
  });
  await pool(6, jobs); await b.close(); console.log('done');
})();
