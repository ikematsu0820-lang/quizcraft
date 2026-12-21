// 確認用: 択一・一斉で、解答を表示・正解の発表に進んだら解答者の「選び直す」が消える（C15 2026-12-21 試した人）。http で開く（python3 -m http.server 8765）
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate((CONF) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: JSON.parse(CONF || '{"mode":"normal","normalLimit":"unlimited","timeLimitEnabled":"on","timerKind":"per_q","timeLimitSeconds":30}'), questions: [{ type: 'choice', q: '一番大きい', c: ['あ', 'い', 'う', 'え'], correct: [0] }] }); }, process.env.CONF);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => App.State.currentRoomId);
  await h.evaluate((room) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  const step = async () => { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(600); };
  const log = []; const look = async (tag) => log.push(tag + ' ' + await h.evaluate((room) => { const st = window.__fakeDb._get(`rooms/${room}/status`) || {}; const btns = [...document.querySelectorAll('.pl-change-btn')]; return `host=${App.Studio.currentStepId} st=${st.step} main=${document.getElementById('console-btn-phase-main').textContent.trim()} | change=${btns.length}/${btns.filter(x => x.offsetParent).length}`; }, room));
  for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s >= 2) break; await step(); }
  await look('q');
  await h.evaluate(() => { const b = [...document.querySelectorAll('#player-quiz-area button, .choice-btn, [data-idx]')].find(x => x.offsetParent && /あ/.test(x.textContent)); b && b.click(); }); await h.waitForTimeout(400);
  await h.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /送信|決定/.test(x.textContent)); b && b.click(); }); await h.waitForTimeout(600);
  await look('answered');
  for (let i = 0; i < 3; i++) { await step(); await look('next' + i); }
  console.log(log.join(' . '));
  await b.close();
})();
