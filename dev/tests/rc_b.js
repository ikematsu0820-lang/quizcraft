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
  const ID = (x) => JSON.stringify(x.lastAnswer);
  // 「変更」で選び直して送れるか（1回／複数回 × タップで確定）
  for (const k of ['択一', '択一の正解2つ', '並べ替え']) for (const at of ['single', 'multiple']) for (const on of [true, false]) jobs.push(async () => {
    const [card, q, c] = K[k], g = await game(b, { ...C[card], scoreType: 'uniform', uniformPts: 10, ...c, mode: 'normal', answerAttempts: at, oneTapSubmit: on }, [q, { ...q, q: q.q + '（2問目）' }], `2b_${k}_${at === 'single' ? '1回' : '複数回'}_タップ${on ? 'オン' : 'オフ'}`), f = g.P[0], log = [];
    await g.to(2); await g.wait(500); await K[k][3](g, f, false); await g.wait(250); await g.tap(f, 'button', '送信'); await g.wait(800); log.push(`最初の答え ${ID((await g.pl())[0])}`);
    const ch = await g.tap(f, '.pl-change-btn'); await g.wait(500); if (k === '並べ替え') { await g.tap(f, 'button', 'やり直す'); await g.wait(200); } if (k === '択一の正解2つ') { await g.tap(f, '.player-choice-list button', '浜名湖'); await g.tap(f, '.player-choice-list button', '宍道湖'); }
    await K[k][3](g, f, true); await g.wait(300); const s = await g.see(f); await g.shot('vr-p0', '変更して選び直した'); const sent = await g.tap(f, 'button', '送信'); await g.wait(900);
    log.push(`変更ボタン ${ch ? 'あり' : 'なし'} 選び直した後のボタン [${s.btn}] 送信 ${sent ? '押せた' : 'ない'} 今の答え ${ID((await g.pl())[0])}`);
    for (let i = 0; i < 6 && await g.step() < 5; i++) await g.main(); await g.wait(1500); log.push(`結果 ${(await g.pl())[0].lastResult} ${(await g.pl())[0].periodScore}点`);
    console.log(`[2b] ${g.tag}｜${log.join('｜')}`); await g.close();
  });
  // 複数回: ✕の後に答え直して〇（手書き・キーボード・連想）
  for (const k of ['一問一答 手書き', '一問一答 キーボード', '連想 手書き']) for (const at of ['single', 'multiple']) jobs.push(async () => {
    const [card, q, c] = K[k], g = await game(b, { ...C[card], scoreType: 'uniform', uniformPts: 10, ...c, mode: 'normal', answerAttempts: at }, [q, { ...q, q: q.q + '（2問目）' }], `2c_${k}_${at === 'single' ? '1回' : '複数回'}`), f = g.P[0], log = [];
    if (k.includes('連想')) { await g.to(2); for (let i = 0; i < 2; i++) { await g.p.evaluate(() => document.querySelector('#host-control-view .mans-hint-next')?.click()); await g.wait(500); } } else await g.to(2);
    const draw = async () => { const cv = await f.$('#player-input-container canvas'); if (!cv) return false; await g.p.evaluate(() => { document.getElementById('vr-p0').style.left = '0'; }); await g.wait(200); const bb = await cv.boundingBox(); if (!bb) return false; await g.p.mouse.move(bb.x + 40, bb.y + 40); await g.p.mouse.down(); await g.p.mouse.move(bb.x + 150, bb.y + 90, { steps: 6 }); await g.p.mouse.up(); await g.p.evaluate(() => { document.getElementById('vr-p0').style.left = '-3000px'; }); await g.wait(200); return true; };
    const write = async (t) => { const ok = k.includes('キーボード') ? await key(g, f, t) : await draw(); await g.wait(250); const sent = await g.tap(f, 'button', '送信'); await g.wait(900); return `書けた ${ok} 送信 ${sent}`; };
    const judge = async (ok) => { await g.p.evaluate(([id, ok]) => App.Studio.updatePlayerScore(id, ok), [(await g.pl())[0].id, ok]); await g.wait(700); };
    log.push(`1回目 ${await write('高尾山')}`); await g.shot('', '1回目の司会者'); await judge(false); await g.shot('vr-p0', 'バツの直後'); await g.wait(2500); const a = (await g.pl())[0], s = await g.see(f); await g.shot('vr-p0', 'バツの3秒後');
    log.push(`✕の3秒後 答え ${a.lastAnswer == null ? '空（書ける）' : '残ったまま'} 結果 ${a.lastResult || a.pendingResult || 'なし'} 字 [${s.text.slice(0, 80)}]`);
    log.push(`2回目 ${await write('富士山')}`); const b2 = (await g.pl())[0]; log.push(`2回目の答え ${b2.lastAnswer == null ? 'なし' : 'あり'} 結果 ${b2.lastResult || b2.pendingResult || 'なし'}`); if (b2.lastAnswer != null && !b2.lastResult && !b2.pendingResult) { await judge(true); await g.shot('vr-p0', '2回目のマルの後'); }
    for (let i = 0; i < 6 && await g.step() < 5; i++) await g.main(); await g.wait(1500); const z = (await g.pl())[0]; log.push(`最後 ${z.lastResult} ${z.periodScore}点`); console.log(`[2c] ${g.tag}｜${log.join('｜')}`); await g.close();
  });
  // ジャンル×点に「時間内は何個でも」が残っている時、「？」に出るか
  jobs.push(async () => { const p = await require('./rc_lib.js').open(b, 1280, 800); console.log('[4] ジャンル×点の「？」', await p.evaluate(([q]) => { const c = { mode: 'nominate', multiKeep: true, answerSec: 30, scoreType: 'uniform' }; const R = App.RuleCard; for (const k of Object.keys(R)) { if (typeof R[k] !== 'function') continue; try { const r = R[k](c, [q]); const s = JSON.stringify(r); if (s && s.includes('指名した人')) return k + ' ' + s.slice(0, 400); } catch (e) { /* 次 */ } } return 'どこにも出ない'; }, [F.panel_genre])); await p.context().close(); });
  await pool(5, jobs);
  await b.close(); console.log('done');
})();
