// 見張り: ルールの欄の値が、本当の部屋で効く（2027-01-02 持ち主「全部はい」— 効いていない設定を6つ直した）。欄の出る・出ないは rule_fields.js
//   1. 変更: 「送信」で送る択一（正解が2つ・タップで確定オフ）で、「変更」のあとに送り直せる。前に選んだ物の印も残る
//   2. 複数回: 書いて答える形（手書き・キーボード・連想）で、✕の後に書き直して送れる。すぐ〇に付け直した時・正解を出した時は、後から消えない
//   3. 前のセットに残った効かない値: 部屋の設定には入らず（保存した物はそのまま）、予想のタイムレースは「◯点」、パネルの早押しは全員押し直し、択一は全員が答えたら締め切り
//   4. ヒット＆ブローの「下の順位から1つずつ」: 司会者が押すたびに1つ。全部開くまで手元に出さない。一度に は1回で全部
//   SHOT=フォルダ で写真、RE_ONLY=1 などで1つだけ
const fs = require('fs'), { launch, open } = require('./open_lib.js'), { FIX } = require('./scene_real_lib.js');
const SHOT = process.env.SHOT || '', ONLY = process.env.RE_ONLY || '', bad = [], is = (t, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad.push(`${t}: ${g}（決まりは ${w}）`); };
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const room = async (b, tag, conf, q, run) => {
  const p = await open(b, 1280, 800), wait = (t) => p.waitForTimeout(t), names = ['赤', '青'];
  try {
    await p.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.__kept = c; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [{ scoreType: 'uniform', uniformPts: 10, wrongDeduct: 0, normalLimit: 'unlimited', buzzV: 2, gameType: 'score', ...conf }, [q, { ...q, q: `${q.q}（2）` }]]);
    await wait(1200);
    await p.evaluate((names) => { const r = App.State.currentRoomId, add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:2147483647`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); }; add('re-m', `vcode=${r}`, 1280, 720); names.forEach((n, i) => add(`re-p${i}`, `room=${r}&autoName=${encodeURIComponent(n)}`, 390, 844)); }, names);
    const db = (k) => p.evaluate((k) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/${k}`), k);
    for (let i = 0; i < 40 && Object.keys(await db('players') || {}).length < 2; i++) await wait(250);
    await wait(900);
    const fr = async (id) => (await p.$('#' + id)).contentFrame(), P = [await fr('re-p0'), await fr('re-p1')], M = await fr('re-m');
    const pl = async (i) => { const [id, x] = Object.entries(await db('players')).find(([, x]) => x.name === names[i]); return { id, ...x }; };
    const step = () => p.evaluate(() => App.Studio.currentStepId);
    const main = async (t = 800) => { const s = await p.evaluate(() => { const b = document.getElementById('console-btn-phase-main'), s = b.textContent.trim(); b.click(); return s; }); await wait(350); await p.evaluate(() => document.querySelector('.qd-ov:not(.sh-out) .qd-ok')?.click()); await wait(t - 350); return s; };
    const to = async (n) => { for (let i = 0; i < 9 && await step() < n; i++) await main(); await wait(500); };
    // 見えていて押せる物だけを押す
    const tap = (f, sel, text) => f.evaluate(([sel, text]) => { const e = [...document.querySelectorAll(sel)].find(e => e.getClientRects().length && !e.disabled && getComputedStyle(e).visibility !== 'hidden' && (!text || e.textContent.includes(text))); if (e) e.click(); return !!e; }, [sel, text]);
    const shot = async (id, n) => { if (!SHOT) return; await p.evaluate((id) => { document.getElementById(id).style.left = '0'; }, id); await p.setViewportSize({ width: 1280, height: 860 }); await wait(200); const s = await p.evaluate((id) => { const f = document.getElementById(id); return [f.offsetWidth, f.offsetHeight]; }, id); await p.screenshot({ path: `${SHOT}/${tag}_${n}.png`, clip: { x: 0, y: 0, width: s[0], height: s[1] } }); await p.evaluate((id) => { document.getElementById(id).style.left = '-3000px'; }, id); await p.setViewportSize({ width: 1280, height: 800 }); };
    await run({ p, P, M, db, pl, step, main, to, tap, wait, shot });
  } catch (e) { bad.push(`${tag} 止まった: ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
};
(async () => {
  const b = await launch(), jobs = [], add = (n, ...a) => { if (!ONLY || ONLY === String(n)) jobs.push(() => room(b, ...a)); };
  const OPT = '.player-choice-list button', TWO = { ...FIX.choice, correct: [1, 3], multiCorrect: true };
  // ---- 1 ----
  add(1, '変更_正解2つ', { mode: 'normal' }, TWO, async ({ P, pl, to, tap, wait, shot }) => {
    const f = P[0]; await to(2); await tap(f, OPT, '琵琶湖'); await tap(f, OPT, '浜名湖'); await tap(f, 'button', '送信'); await wait(800);
    is('正解2つ 最初の答え', (await pl(0)).lastAnswer, [1, 2]); is('正解2つ 変更が出る', await tap(f, '.pl-change-btn'), true); await wait(500);
    is('正解2つ 前に選んだ印', await f.evaluate(() => [...document.querySelectorAll('.answer-btn.btn-selected')].map(x => Number(x.dataset.ans))), [1, 2]);
    await tap(f, OPT, '浜名湖'); await tap(f, OPT, '宍道湖'); await wait(200); await shot('re-p0', '選び直した'); is('正解2つ 送り直せる', await tap(f, 'button', '送信'), true); await wait(800);
    is('正解2つ 送り直した答え', (await pl(0)).lastAnswer, [1, 3]); is('正解2つ 送った後は送信が無い', await f.evaluate(() => getComputedStyle(document.getElementById('choice-submit-footer')).display), 'none');
    await to(5); await wait(1200); is('正解2つ 点', (await pl(0)).periodScore, 10);
  });
  add(1, '変更_タップで確定オフ', { mode: 'normal', oneTapSubmit: false }, FIX.choice, async ({ P, pl, to, tap, wait, shot }) => {
    const f = P[0]; await to(2); await tap(f, OPT, '浜名湖'); await wait(200); is('オフ 押しただけでは送らない', (await pl(0)).lastAnswer ?? null, null); await tap(f, 'button', '送信'); await wait(800); await tap(f, '.pl-change-btn'); await wait(500);
    await tap(f, OPT, '琵琶湖'); await wait(200); await shot('re-p0', '選び直した'); is('オフ 送り直せる', await tap(f, 'button', '送信'), true); await wait(800); is('オフ 送り直した答え', (await pl(0)).lastAnswer, 1);
  });
  add(1, '順番の択一', { mode: 'turn', oneTapSubmit: false }, FIX.choice, async ({ P, db, to, wait }) => { // 欄の出ない解答権では、残った値は効かない
    await to(2); await wait(600); is('順番 残ったタップで確定オフ', [(await db('config')).oneTapSubmit ?? null, await P[0].evaluate(() => !!document.getElementById('choice-submit-footer'))], [null, false]);
  });
  // ---- 2 ----
  const W = { ...FIX.free, type: 'free_written' };
  for (const [n, c, q, kb] of [['手書き', {}, W, false], ['キーボード', { writeBy: 'keyboard' }, W, true], ['連想', {}, { ...FIX.assoc_group, q: '', type: 'assoc_written' }, false]]) {
    const play = (tag, run) => add(2, `複数回_${n}_${tag}`, { mode: 'normal', answerAttempts: 'multiple', ...c }, q, async (g) => {
      const { p, P, pl, tap, wait } = g, f = P[0];
      g.write = async (t) => {
        if (kb) await f.evaluate((t) => { const e = document.querySelector('.kb-answer-input'); e.value = t; e.dispatchEvent(new Event('input', { bubbles: true })); }, t);
        else { await p.evaluate(() => { document.getElementById('re-p0').style.left = '0'; }); await wait(150); const r = await (await f.$('#player-input-container canvas')).boundingBox(); await p.mouse.move(r.x + 40, r.y + 30); await p.mouse.down(); await p.mouse.move(r.x + 150, r.y + 70, { steps: 5 }); await p.mouse.up(); await p.evaluate(() => { document.getElementById('re-p0').style.left = '-3000px'; }); }
        await wait(250); const ok = await tap(f, 'button', '送信'); await wait(900); return ok;
      };
      g.judge = async (ok, t = 600) => { await p.evaluate(([id, ok]) => App.Studio.updatePlayerScore(id, ok), [(await pl(0)).id, ok]); await wait(t); };
      await g.to(2); is(`${n} 1回目を送れる`, await g.write('高尾山'), true); await g.judge(false); await run(g);
    });
    play('答え直し', async (g) => {
      await g.wait(2600); is(`${n} ✕の後は空に戻る`, [(await g.pl(0)).lastAnswer ?? null, (await g.pl(0)).lastResult ?? null], [null, null]); await g.shot('re-p0', '答え直し');
      is(`${n} 2回目を送れる`, await g.write('富士山'), true); is(`${n} 2回目が届く`, (await g.pl(0)).lastAnswer != null, true); await g.judge(true, 2600);
      is(`${n} 2回目で正解`, [(await g.pl(0)).lastResult, (await g.pl(0)).periodScore], ['win', 10]);
    });
    if (kb) play('付け直し', async (g) => { await g.judge(true, 2600); is('すぐ〇に付け直した後', (await g.pl(0)).lastResult, 'win'); });
    if (kb) play('すぐ正解', async (g) => { for (let i = 0; i < 6 && await g.step() < 5; i++) await g.main(400); await g.wait(2600); is('✕のすぐ後に正解を出した', (await g.pl(0)).lastResult, 'lose'); });
  }
  // ---- 3 ----
  const KEYS = ['buzzWrongAction', 'buzzPenalty', 'buzzRequeue'];
  for (const t of ['panel_quiz', 'panel_genre', 'panel_many']) add(3, `前のセット_${t}`, { mode: 'buzz', buzzWrongAction: 'end', buzzPenalty: 'otetski', buzzRequeue: 'reset' }, FIX[t], async ({ p, P, db, main, tap, wait }) => {
    const c = await db('config'); is(`${t} 部屋に入らない`, KEYS.filter(k => c[k] !== undefined), []); is(`${t} 保存した物はそのまま`, await p.evaluate((ks) => ks.map(k => App.Data.periodPlaylist[0].config[k]), KEYS), ['end', 'otetski', 'reset']);
    for (let i = 0; i < 9 && !(await p.evaluate(() => !!App.Studio._pb)); i++) await main(); await wait(700);
    if (t !== 'panel_many') { await p.evaluate(() => document.querySelector('[data-pb-idx="0"]').click()); await wait(700); }
    const buzz = async () => { await tap(P[0], '.pbp-buzz'); await wait(800); return p.evaluate(() => (App.Data.players[App.Studio.pbAnswerer()] || {}).name || null); };
    is(`${t} 押す`, await buzz(), '赤'); await p.evaluate(() => document.getElementById('pb-ng').click()); await wait(1500); is(`${t} 誤答の後も押せる`, await buzz(), '赤');
  });
  const SEND = { rank_pick: ['.rp-cand[data-l="B"]'], rank_rl: ['.rlb-c[data-a="0:0"]'], rank_hb: ['B', 'A', 'C'].map(l => `.rp-cand[data-l="${l}"]`) };
  const bet = async (g, i, t) => { for (const s of SEND[t]) { await g.tap(g.P[i], s); await g.wait(80); } await g.tap(g.P[i], 'button', '送信'); await g.wait(500); };
  for (const t of Object.keys(SEND)) add(3, `前のタイムレース_${t}`, { mode: 'normal', gameType: 'timerace', tieBreak: 'time', uniformPts: 1, rpStake: 'fixed', rpReveal: 'all' }, { ...FIX[t], ...(t === 'rank_pick' ? { bets: ['tan'] } : {}) }, async (g) => {
    is(`${t} 部屋は得点制`, await g.db('config').then(c => [c.gameType, c.tieBreak]), ['score', 'none']); is(`${t} 保存した物はそのまま`, await g.p.evaluate(() => App.Data.periodPlaylist[0].config.gameType), 'timerace');
    await g.to(2); await bet(g, 0, t); await bet(g, 1, t); await g.to(5); await g.wait(1200); await g.p.evaluate(() => App.Studio._revealFinalRanking()); for (let i = 0; i < 5; i++) await g.main(900); await g.p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '結果に戻る')?.click()); await g.wait(900); await g.shot('re-m', '最終結果');
    const s = await g.M.evaluate(() => (document.querySelector('.th-rank') || {}).textContent || ''); is(`${t} モニターは点`, [/点/.test(s), /問正解/.test(s)], [true, false]);
    is(`${t} 手元も点`, /問正解/.test(await g.P[0].evaluate(() => document.body.innerText)), false);
  });
  add(3, '前の複数回_択一', { mode: 'normal', answerAttempts: 'multiple' }, FIX.choice, async ({ P, db, to, tap, wait }) => { await to(2); for (const f of P) { await tap(f, OPT, '琵琶湖'); await wait(300); } await wait(4300); is('択一 全員が答えたら締め切り', [(await db('config')).answerAttempts, (await db('status')).step], ['single', 'closed']); });
  // ---- 4 ----
  for (const turn of [false, true]) for (const rv of ['one', 'all']) add(4, `ヒット＆ブロー${turn ? '順番' : ''}_${rv}`, { mode: 'normal', rpReveal: rv, ...(turn ? { rpHbTurn: 'turn' } : {}) }, FIX.rank_hb, async (g) => {
    const n = `ヒット＆ブロー${turn ? '順番' : ''} ${rv}`, seen = () => g.M.evaluate(() => [...document.querySelectorAll('#viewer-content .sa-t')].map(e => { let o = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement) o *= Number(getComputedStyle(x).opacity); return o > 0.6 ? e.textContent.trim() : ''; }));
    const phone = () => g.P[1].evaluate(() => ([...document.querySelectorAll('.psb:not(.hidden)')].find(e => e.getClientRects().length) || {}).textContent?.trim() || '');
    await g.to(2); if (!turn) await bet(g, 0, 'rank_hb'); for (let i = 0; i < 8 && await g.step() < 5; i++) await g.main(600); await g.wait(3800); // 押さずに待っても進まない
    const log = []; for (let i = 0; i < 3; i++) { log.push([(await seen()).join('/'), await phone()]); await g.shot('re-m', `${i + 1}回目`); if (i < 2 && rv === 'one') await g.main(1500); else break; }
    is(n, log, rv === 'one' ? [['//みかん', '発表中'], ['/いちご/みかん', '発表中'], ['りんご/いちご/みかん', '']] : [['りんご/いちご/みかん', '']]);
    if (!turn) is(`${n} 点`, (await g.pl(0)).periodScore > 0, true);
  });
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close();
  bad.forEach(x => console.log('ERR ' + x));
  console.log(bad.length ? `NG ${bad.length}` : 'rule effect ok'); if (bad.length) process.exitCode = 1;
})();
