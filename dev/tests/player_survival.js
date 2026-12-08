// 確認用: 勝ち方がサバイバルでも、解答者のスマホが問題へ進む（点の欄に書こうとして止まっていた）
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', gameType: 'survival', survivalLives: 2 }, questions: [{ type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: '富士山' }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/config`).update({ gameType: 'survival', survivalLives: 2 }), room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  const me = await h.evaluate((room) => Object.entries(window.__fakeDb._get(`rooms/${room}/players`) || {}).find(([k, p]) => p.name === 'あなた')[0], room);
  await h.evaluate(([room, me]) => { window.__fakeDb.ref(`rooms/${room}/players/${me}`).update({ periodScore: 0, survivalMisses: 0, isAlive: true }); window.__fakeDb.ref(`rooms/${room}/status`).update({ step: 'question', qIndex: 0, isBuzzActive: true, t: Date.now() }); }, [room, me]);
  await h.waitForTimeout(800);
  await h.screenshot({ path: `${OUT}/player_survival.png` });
  console.log(await h.evaluate(() => {
    const sa = document.getElementById('score-display-area');
    const bt = document.getElementById('player-buzz-btn');
    return 'score: ' + (sa && !sa.classList.contains('hidden') ? sa.innerText.replace(/\s+/g, ' ') : '-') + ' | btn: ' + (bt && bt.offsetParent ? 'shown' : 'hidden');
  }));
  await b.close();
})();
