// 1 タップで確定／2 解答回数
const { launch, confs, game, pool, L } = require('./rc_lib.js'); const F = L.FIX;
const W = (q, o) => ({ ...q, ...o }), KB = { writeBy: 'keyboard' };
const K = {
  択一: ['choice', F.choice, {}, (g, f, ok) => g.tap(f, '.player-choice-list button', ok ? '琵琶湖' : '浜名湖')],
  択一の正解2つ: ['choice', W(F.choice, { correct: [1, 3], multiCorrect: true }), {}, async (g, f, ok) => { await g.tap(f, '.player-choice-list button', ok ? '琵琶湖' : '浜名湖'); return g.tap(f, '.player-choice-list button', '宍道湖'); }],
  並べ替え: ['sort', F.sort, {}, async (g, f, ok) => { for (const t of ok ? ['北海道', '東京', '大阪', '沖縄'] : ['沖縄', '東京', '大阪', '北海道']) { await g.tap(f, '#player-input-container button', t); await g.wait(60); } return true; }],
  '一問一答 手書き': ['free', W(F.free, { type: 'free_written' }), {}, null],
  '一問一答 キーボード': ['free', W(F.free, { type: 'free_written' }), KB, null],
  '連想 手書き': ['assoc_group', W(F.assoc_group, { type: 'assoc_written' }), {}, null],
};
const key = async (g, f, t) => f.evaluate((t) => { const e = [...document.querySelectorAll('#player-input-container input, #player-input-container textarea')].find(e => e.getClientRects().length); if (!e) return false; e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); return true; }, t);
const html = (f) => f.evaluate(() => { const c = document.getElementById('player-input-container').cloneNode(true); const ft = document.getElementById('choice-submit-footer'); return c.innerHTML.replace(/data:[^"')]+/g, '') + (ft ? '<送信の帯>' : ''); });
(async () => {
  const b = await launch(), C = await confs(b, ['choice', 'sort', 'free', 'assoc_group']), jobs = [], H = {};
  for (const [k, [card, q, c, ans]] of Object.entries(K)) for (const on of [true, false]) jobs.push(async () => {
    const g = await game(b, { ...C[card], scoreType: 'uniform', uniformPts: 10, ...c, mode: 'normal', oneTapSubmit: on }, [q, q], `1_${k}_${on ? 'オン' : 'オフ'}`);
    await g.to(2); await g.wait(500); const f = g.P[0]; const h0 = await html(f), s0 = await g.see(f);
    const did = ans ? await ans(g, f, true) : (await key(g, f, '富士山')) ? '文字を打った' : '書く前'; await g.wait(700);
    const x = (await g.pl())[0], s1 = await g.see(f); await g.shot('vr-p0', '選んだ直後');
    H[`${k}${on}`] = h0; console.log(`[1] ${k}｜タップで確定 ${on ? 'オン' : 'オフ'}｜操作 ${did}｜答えは${x.lastAnswer === undefined || x.lastAnswer === null ? 'まだ届かない' : '届いた'}｜前のボタン ${s0.btn}｜後のボタン ${s1.btn}`);
    await g.close();
  });
  // 順番の択一: ルールに欄は出ないが、前の値が残っていると効くか
  for (const on of [true, false]) jobs.push(async () => { const g = await game(b, { ...C.choice, mode: 'turn', oneTapSubmit: on }, [F.choice, F.choice], `1_順番の択一_${on ? 'オン' : 'オフ'}`); await g.to(2); await g.wait(900); for (let i = 0; i < 2; i++) { const s = await g.see(g.P[i]); console.log(`[1] 順番の択一｜${on ? 'オン' : 'オフ'}｜${g.names[i]} ボタン ${s.btn}｜送信の帯 ${await g.P[i].evaluate(() => !!document.getElementById('choice-submit-footer'))}`); } await g.close(); });
  // 2. 解答回数: 赤が誤答 → 司会が✕ → 答え直せるか → 正解
  const SEND = { 択一: (g, f, ok) => K.択一[3](g, f, ok), 並べ替え: (g, f, ok) => K.並べ替え[3](g, f, ok) };
  for (const k of Object.keys(K)) for (const at of ['single', 'multiple']) jobs.push(async () => {
    const [card, q, c] = K[k], g = await game(b, { ...C[card], scoreType: 'uniform', uniformPts: 10, wrongDeduct: 0, ...c, mode: 'normal', answerAttempts: at }, [q, q], `2_${k}_${at === 'single' ? '1回' : '複数回'}`);
    const f = g.P[0], auto = /択一|並べ替え/.test(k), log = [];
    const send = async (ok) => { if (auto) { await K[k][3](g, f, ok); await g.wait(200); await g.tap(f, 'button', '送信'); } else await f.evaluate((a) => submitAnswer(myRoomId, myPlayerId, a), ok ? (k.includes('連想') ? 'バナナ' : '富士山') : '高尾山'); await g.wait(700); };
    const now = async (t) => { const x = (await g.pl())[0], s = await g.see(f); log.push(`${t}: 答え${x.lastAnswer == null ? 'なし' : 'あり'} 結果${x.lastResult || (x.pendingResult ? '預かり' + x.pendingResult : 'なし')} ${x.periodScore}点 段${(await g.db('status')).step} ボタン[${s.btn}] 字[${s.text.slice(0, 90)}]`); };
    await g.to(2); await g.wait(500); await send(false); await now('誤答を送った');
    const hb = await g.p.evaluate(() => [...document.querySelectorAll('#host-control-view button')].filter(e => e.getClientRects().length && /^(〇|✕|○|×)$/.test(e.textContent.trim())).map(e => e.textContent.trim() + (e.disabled ? '(押せない)' : '')).join(' ')); log.push(`司会者の〇✕ [${hb}]`);
    if (!auto) { await g.p.evaluate((id) => App.Studio.updatePlayerScore(id, false), (await g.pl())[0].id); await g.wait(600); await now('✕を付けた'); await g.shot('vr-p0', 'バツの後'); await g.wait(2600); await now('3秒後'); await g.shot('vr-p0', '3秒後'); }
    await g.P[1].evaluate((a) => submitAnswer(myRoomId, myPlayerId, a), auto ? (k === '並べ替え' ? 'BADC' : k === '択一' ? 1 : [1, 3]) : '富士山'); await g.wait(4600); await now('2人とも答えて4.6秒'); await g.shot('vr-p0', '全員答えた後');
    const again = await f.evaluate(() => { const b = document.querySelector('.pl-change-btn'); if (b && b.getClientRects().length) { b.click(); return '変更を押した'; } return '変更なし'; }); await g.wait(500); await send(true); await now(`もう一度（${again}）正解を送る`);
    for (let i = 0; i < 6 && await g.step() < 5; i++) await g.main(); await g.wait(1800); await now('正解を表示'); await g.shot('vr-p0', '正解の後');
    console.log(`[2] ${g.tag}\n   ` + log.join('\n   ')); await g.close();
  });
  await pool(5, jobs);
  for (const k of Object.keys(K)) console.log(`[1] ${k} の入力の欄は、オンとオフで ${H[k + 'true'] === H[k + 'false'] ? '同じ' : 'ちがう'}`);
  await b.close(); console.log('done');
})();
