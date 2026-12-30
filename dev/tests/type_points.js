// 確認用: 点を直接打つ（2026-12-31 持ち主「上下で押して変えるの大変すぎる」）
//   1. 司会者の参加者の行: PCはそのまま打って Enter、スマホは数字の盤。空なら元のまま・マイナスも・1つ戻るで戻る
//   2. 打っている途中にほかの人の解答が届いても、打ちかけの数が消えない。離れてすぐの＋1も効く
//   3. 解答者の競馬の賭ける点: 打てる・上限で止まる・送る点に入る（スマホは盤、PCはキー）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SMALL = { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  const open = async (o, conf, q) => {
    const c = await b.newContext(o);
    await c.addInitScript({ path: FAKEFB });
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await c.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(([c, q]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [q] }); }, [conf, q]);
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    return { p, room, get: (k) => p.evaluate(([r, k]) => window.__fakeDb._get(`rooms/${r}/players/${k}`), [room, k]) };
  };
  const toMain = async (p) => { for (let i = 0; i < 4; i++) { if (await p.evaluate(() => window.App.Studio.currentStepId) >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); } };
  const pad = async (p, keys) => {
    await p.waitForTimeout(500);
    for (const k of keys) await p.tap(`#np-ov .np-k[data-k="${k}"]`);
    await p.tap('#np-ov .np-ok'); await p.waitForTimeout(400);
  };

  // 1・2. 司会者
  for (const [name, o] of [['pc', PC], ['sp', SP]]) {
    const { p, room, get } = await open(o, { mode: 'normal', scoreType: 'uniform', uniformPts: 1 }, { type: 'free_written', q: 'Q', correct: ['a'] });
    await p.evaluate((r) => ['たろう', 'はなこ', 'けんじ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${r}/players/p${i}`).set({ name: n, periodScore: 120 - i * 40, totalScore: 200, isAlive: true, joinedAt: i })), room);
    await toMain(p);
    await p.click('#console-participants-toggle'); await p.waitForTimeout(300);
    const inp = (n) => `.hc-score input[aria-label^="${n}"]`;
    const plus = (n) => `.pp-row:has(${inp(n)}) button[data-d="1"]`;
    const r = [];
    const late = (id, a) => p.evaluate(([r, id, a]) => window.__fakeDb.ref(`rooms/${r}/players/${id}`).update({ lastAnswer: a, answerTime: Date.now() }), [room, id, a]);
    if (name === 'pc') {
      await p.click(inp('はなこ')); await p.keyboard.type('35');
      await late('p2', 'x'); await p.waitForTimeout(150);
      await p.keyboard.type('0');
      const mid = await p.inputValue(inp('はなこ'));
      await p.screenshot({ path: `${OUT}/type-points-host-pc.png` });
      await p.click(plus('けんじ'), { delay: 120 }); await p.waitForTimeout(600);
      r.push(`途中=${mid} はなこ=${(await get('p1')).periodScore}/${(await get('p1')).totalScore} けんじ=${(await get('p2')).periodScore}`);
      await p.click(inp('たろう')); await p.keyboard.type('-5'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
      r.push(`たろう=${(await get('p0')).periodScore} step=${await p.evaluate(() => window.App.Studio.currentStepId)}`);
      await p.click(inp('たろう')); await p.keyboard.press('Delete'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
      r.push(`空=${(await get('p0')).periodScore}/${await p.inputValue(inp('たろう'))}`);
    } else {
      await p.tap(inp('はなこ')); await p.waitForTimeout(500);
      await p.screenshot({ path: `${OUT}/type-points-host-pad.png` });
      await late('p2', 'x');
      await pad(p, '350');
      await p.screenshot({ path: `${OUT}/type-points-host-sp.png` });
      r.push(`はなこ=${(await get('p1')).periodScore}`);
      await p.tap(inp('たろう')); await pad(p, '5-');
      r.push(`たろう=${(await get('p0')).periodScore}`);
      await p.tap(plus('けんじ')); await p.waitForTimeout(300);
      r.push(`けんじ=${(await get('p2')).periodScore}`);
    }
    await p.evaluate(() => document.getElementById('hc-back').click()); await p.waitForTimeout(700);
    r.push(`戻す=${(await get(name === 'pc' ? 'p0' : 'p2')).periodScore}`);
    out.push(`司会 ${name}: ${r.join(' ')}`);
    await p.close();
  }

  // 3. 解答者の賭ける点
  const Q = { type: 'sort', rp: 'bet', bets: ['tan', 'umatan', 'tri'], q: '有馬記念', c: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], correct: 'CAF', shuffle: false, initialOrder: 'fixed' };
  for (const [name, o] of [['sp', SP], ['small', SMALL], ['pc', PC]]) {
    const { p, room } = await open(o, { mode: 'normal', scoreType: 'uniform', rpStake: 'stake' }, Q);
    await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1200);
    const me = () => p.evaluate((room) => Object.entries(window.__fakeDb._get(`rooms/${room}/players`) || {}).find(([, v]) => v && v.name === 'あなた'), room);
    const id = (await me())[0];
    await p.evaluate(([room, id]) => window.__fakeDb.ref(`rooms/${room}/players/${id}`).update({ periodScore: 240 }), [room, id]);
    await toMain(p);
    await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    await p.waitForTimeout(1200);
    await p.click('.rp-bet[data-bet="umatan"]'); await p.click('.rp-cand[data-l="C"]'); await p.click('.rp-cand[data-l="A"]');
    const type = async (n) => { if (o.hasTouch) { await p.tap('.rp-stake-v'); await pad(p, n); } else { await p.click('.rp-stake-v'); await p.keyboard.type(n); await p.keyboard.press('Enter'); await p.waitForTimeout(200); } };
    const read = () => p.evaluate(() => `${document.querySelector('.rp-stake-v').value} ${document.querySelector('.rp-stake-x').textContent}`);
    await type('999'); const over = await read();
    await type('75'); const first = await read();
    await type('130'); const again = await read(); // 一度書いた後に、また打ち直す
    await p.click('.rp-stake-b[data-d="1"]'); const plus = await read();
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}/type-points-stake-${name}.png` });
    await p.evaluate(() => [...document.querySelectorAll('#player-input-container button')].find(x => x.textContent.trim() === '送信').click()); await p.waitForTimeout(600);
    out.push(`賭け ${name}: 超え=${over.split(' ')[0]} 75=${first} 打ち直し=${again.split(' ')[0]} ＋=${plus.split(' ')[0]} 送信=${(await me())[1].rpStake}`);
    await p.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
