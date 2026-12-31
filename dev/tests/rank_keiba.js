// 確認用: 予想の競馬（2026-12-27 持ち主「競馬に則って」）— JRAの8券種・頭数の決まり・枠連・点の決め方「持ち点を賭ける」（倍率は当たりにくさ×払戻率）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext(PHONE);
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  // 1. 決まり（頭数・枠番・当たり・倍率）
  const rules = await p.evaluate(() => {
    const R = window.App.RankPick;
    const c = (n) => Array.from({ length: n }, (_, i) => 'h' + i);
    const sold = (n) => R.betsOf({ type: 'sort', rp: 'bet', bets: R.BETS.map(x => x[0]), c: c(n), correct: 'ABC' }).join(',');
    const q7 = { type: 'sort', rp: 'bet', c: c(7), correct: 'ABC' }, q8 = { type: 'sort', rp: 'bet', c: c(8), correct: 'ABC' };
    const q10 = { type: 'sort', rp: 'bet', bets: R.BETS.map(x => x[0]), c: c(10), correct: 'AJC' }; // 10頭: 枠は 1,2,3,4,5,6,7,7,8,8
    return [
      `4頭:${sold(4)}`, `9頭:${sold(9)}`,
      `枠10:${R.wakuOf(10).join('')}`,
      `複勝7頭3着:${R.isCorrect(q7, 'C', 'fuku') ? 'o' : 'x'} 複勝8頭3着:${R.isCorrect(q8, 'C', 'fuku') ? 'o' : 'x'}`,
      `枠連18:${R.isCorrect(q10, '18', 'waku') ? 'o' : 'x'} 枠連81:${R.isCorrect(q10, '81', 'waku') ? 'o' : 'x'} 枠連17:${R.isCorrect(q10, '17', 'waku') ? 'o' : 'x'}`,
      `倍率8頭 単勝${R.odds(q8, 'tan')} 馬単${R.odds(q8, 'umatan')} 3連単${R.odds(q8, 'tri')}`,
    ].join(' | ');
  });
  // 2. 持ち点を賭ける: 8頭・1〜3着 C A F
  const Q = { type: 'sort', rp: 'bet', q: '今年の売上', c: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], correct: 'CAF', shuffle: false, initialOrder: 'fixed' };
  await p.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', rpStake: 'stake' }, questions: [q] }); }, Q);
  await p.waitForTimeout(1200);
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await p.waitForTimeout(1200);
  await p.evaluate((room) => { const me = Object.entries(window.__fakeDb._get(`rooms/${room}/players`) || {}).find(([, v]) => v && v.name === 'あなた'); if (me) window.__fakeDb.ref(`rooms/${room}/players/${me[0]}`).update({ periodScore: 10 }); }, room);
  for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
  await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
  await p.waitForTimeout(1200);
  const betBtns = await p.evaluate(() => [...document.querySelectorAll('.rp-bet')].map(b => b.innerText.replace(/\s+/g, '')).join(','));
  await p.evaluate(() => document.querySelector('.rp-bet[data-bet="umatan"]').click()); await p.waitForTimeout(200);
  await p.evaluate(() => 'CA'.split('').forEach(l => document.querySelector(`.rp-cand[data-l="${l}"]`).click())); await p.waitForTimeout(200);
  for (let i = 0; i < 4; i++) { await p.evaluate(() => document.querySelector('.rp-stake-b[data-d="1"]').click()); await p.waitForTimeout(80); }
  const stake = await p.evaluate(() => `${document.querySelector('.rp-stake-v').value} ${document.querySelector('.rp-stake-x').textContent}`);
  await p.screenshot({ path: `${OUT}/rank-keiba-player.png` });
  await p.evaluate(() => [...document.querySelectorAll('#player-input-container button')].find(b => b.textContent.trim() === '送信').click()); await p.waitForTimeout(800);
  const res = await p.evaluate(async (room) => {
    const now = Date.now();
    window.__fakeDb.ref(`rooms/${room}/players`).update({
      x: { name: 'x', periodScore: 4, lastAnswer: 'B', rpBet: 'tan', rpStake: 2, answerTime: now },
      y: { name: 'y', periodScore: 0, lastAnswer: 'F', rpBet: 'fuku', rpStake: 3, answerTime: now } });
    await new Promise(r => setTimeout(r, 300));
    window.App.State.currentQIndex = 0;
    window.App.Studio.judgeSimultaneous();
    await new Promise(r => setTimeout(r, 700));
    const pl = window.__fakeDb._get(`rooms/${room}/players`);
    return Object.values(pl).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => `${x.name}:${x.rpBet}:${x.rpStake || (x.bet && x.bet.v)}:${x.lastResult}/${x.periodScore}`).join(' ');
  }, room);
  console.log(`決まり ${rules} || 券種 ${betBtns} || 賭け ${stake} || 判定 ${res}`);
  await b.close();
})();
