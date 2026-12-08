// 確認用: サバイバル（一斉・並べ替え）と、開き直して入り直した時
//   ・同じ端末で同じ部屋に入り直すと、同じ参加者に戻る（2人にならない）
//   ・脱落が決まったら、その場で進行のボタンが「最終結果へ」になる
//   ・脱落した問題の結果（不正解）は見える。最終結果は 勝ち残り／脱落
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'normal', gameType: 'survival', survivalLives: 1 };
  const q = (i) => ({ type: 'sort', q: '古い順に' + i, c: ['平安', '縄文', '江戸', '鎌倉'], correct: [1, 0, 3, 2] });
  await h.evaluate(([c, qs]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, [q(1), q(2), q(3)]]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => window.__fakeDb.ref(`rooms/${room}/config`).update(c), [room, conf]);
  // 参加 → 前の参加を覚えた状態でもう一度「参加する」
  const join = () => h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'シー'; document.getElementById('join-room-btn').click(); }, room);
  await join(); await h.waitForTimeout(1200);
  await join(); await h.waitForTimeout(1200);
  const names = await h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`) || {}).map(p => p.name).join(','), room);
  const me = await h.evaluate((room) => Object.keys(window.__fakeDb._get(`rooms/${room}/players`))[0], room);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/zz`).set({ name: 'ディー', isAlive: true, periodScore: 0 }), room);
  // 1問目: シーは外れて脱落、ディーは正解
  const step = () => h.evaluate(() => window.App.Studio.currentStepId);
  const main = async () => { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); };
  for (let i = 0; i < 6 && (await step()) !== 2; i++) await main();
  const right = await h.evaluate(() => { const q = window.App.Data.studioQuestions[0]; return Array.isArray(q.correct) ? q.correct.map(i => String.fromCharCode(65 + Number(i))).join('') : String(q.correct); });
  await h.evaluate(([room, me, right]) => { window.__fakeDb.ref(`rooms/${room}/players/${me}`).update({ lastAnswer: 'ABCD' === right ? 'DCBA' : 'ABCD' }); window.__fakeDb.ref(`rooms/${room}/players/zz`).update({ lastAnswer: right }); }, [room, me, right]);
  await h.waitForTimeout(500);
  for (let i = 0; i < 6 && (await step()) !== 5; i++) await main();
  await h.waitForTimeout(800);
  const btn = await h.evaluate(() => document.getElementById('btn-phase-main').textContent.trim());
  const result = await h.evaluate(() => { const r = document.querySelector('#player-input-container .result-badge'); const ic = document.getElementById('player-input-container'); return r && !ic.classList.contains('pl-hide') ? r.textContent.trim() : '-'; });
  await h.screenshot({ path: `${OUT}/survival_flow-out.png` });
  await main(); await h.waitForTimeout(1500);
  const lb = await h.evaluate(() => [...document.querySelectorAll('#player-leaderboard .lb-row')].map(r => r.innerText.replace(/\s+/g, '')).join(',') + ' / ' + document.getElementById('player-my-rank').textContent);
  await h.screenshot({ path: `${OUT}/survival_flow-final.png` });
  console.log(`players ${names} | btn ${btn} | result ${result} | final ${lb}`);
  await b.close();
})();
