// 確認用: 早押しで押したあとの解答者の画面（解答権・2番目・解答中・誤答のあと・判定中）— docs/mock_player_buzz.html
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: '富士山' }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  const me = await h.evaluate((room) => Object.entries(window.__fakeDb._get(`rooms/${room}/players`) || {}).find(([k, p]) => p.name === 'あなた')[0], room);
  const base = { step: 'answering', qIndex: 0, t: Date.now() };
  const states = {
    mine: [{ ...base, isBuzzActive: false, currentAnswerer: me, currentAnswererName: 'あなた', buzzOrder: [me] }, { buzzTime: 1 }],
    queued: [{ ...base, isBuzzActive: false, currentAnswerer: 'x', currentAnswererName: 'たろう', buzzOrder: ['x', me] }, { buzzTime: 2 }],
    other: [{ ...base, isBuzzActive: false, currentAnswerer: 'x', currentAnswererName: 'たろう', buzzOrder: ['x'] }, { buzzTime: null }],
    again: [{ ...base, isBuzzActive: true, currentAnswerer: null, currentAnswererName: null, buzzOrder: null, judgeCue: { ok: false, name: 'たろう', at: Date.now() } }, { buzzTime: null }],
    judging: [{ ...base, isBuzzActive: true, currentAnswerer: null, judgeCue: null }, { buzzTime: Date.now() }],
  };
  for (const [k, [st, pl]] of Object.entries(states)) {
    await h.evaluate(([room, me, st, pl]) => { window.__fakeDb.ref(`rooms/${room}/players/${me}`).update(pl); window.__fakeDb.ref(`rooms/${room}/status`).update(st); }, [room, me, st, pl]);
    await h.waitForTimeout(600);
    await h.screenshot({ path: `${OUT}/pbstate-${k}.png` });
    console.log(k, '|', await h.evaluate(() => { const sb = document.getElementById('player-state-banner'); const w = document.getElementById('player-wait-msg'); const bt = document.getElementById('player-buzz-btn'); return 'banner: ' + (sb && !sb.classList.contains('hidden') ? sb.innerText.replace(/\s+/g, ' ') : '-') + ' / msg: ' + (w.classList.contains('hidden') ? '(hidden)' : w.innerText.replace(/\s+/g, ' ')) + ' | btn: ' + (bt && bt.offsetParent ? bt.textContent : '(hidden)'); }));
  }
  await b.close();
})();
