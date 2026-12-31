// 確認用: 順番・択一で自動の✕のあと「1つ戻る」— 答えが消えて同じ人の番に戻り、時計も司会者と解答者でそろう。選び直した正解は〇（2026-12-21 試した人: 戻した後に正解を押しても「全員が不正解」）
// http で開く（python3 -m http.server 8765）
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = JSON.parse(process.env.CONF || '{"mode":"turn","timeLimitEnabled":"on","timerKind":"per_q","timeLimitSeconds":20}');
  const q = JSON.parse(process.env.Q || '{"type":"choice","q":"Q","c":["あ","い","う"],"correct":[0]}');
  await h.evaluate(([conf, q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: conf, questions: [q, q] }); }, [conf, q]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => App.State.currentRoomId);
  await h.evaluate((room) => { ['a', 'b', 'c'].forEach((k, i) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: '人' + k, score: 0, isAlive: true, joinedAt: i })); }, room);
  await h.waitForTimeout(500);
  await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); if (m && /決める$/.test(m.textContent.trim())) { m.click(); document.querySelector('#turn-order-setup .tos-ok')?.click(); } }); await h.waitForTimeout(500);
  for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s >= 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const log = [];
  const cmp = (tag) => h.evaluate(([room, tag]) => { const S = App.Studio; const st = window.__fakeDb._get(`rooms/${room}/status`) || {}; const pl = App.TimerView.remainingMs(st.timer, Date.now()); const at = st.answerTimer; return `${tag}: step=${S.currentStepId} turn=${st.currentAnswererName} host=${(S._timerRemaining() / 1000).toFixed(1)} player=${pl == null ? '-' : (pl / 1000).toFixed(1)} running=${S._timer && S._timer.running}/${st.timer && st.timer.running} cur=${st.currentAnswerer} ans=${JSON.stringify(Object.fromEntries(Object.entries(App.Data.players||{}).map(([k,p])=>[k,[p.lastAnswer,p.lastResult]])))}`; }, [room, tag]);
  log.push(await cmp('start'));
  await h.waitForTimeout(3000);
  log.push(await cmp('+3s'));
  // 答えて✕（順番の人がスマホで選んだ形）
  const who = await h.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/status`) || {}).currentAnswerer, room);
  await h.evaluate(([room, who]) => { const q = App.Data.studioQuestions[App.State.currentQIndex]; const c = [].concat(q.correct)[0]; window.__fakeDb.ref(`rooms/${room}/players/${who}`).update({ lastAnswer: (c + 1) % q.c.length, answerTime: Date.now() }); }, [room, who]);
  await h.waitForTimeout(1500);
  log.push(await cmp('after answer'));
  await h.waitForTimeout(1000);
  await h.evaluate(() => document.getElementById('hc-back').click()); await h.waitForTimeout(300);
  log.push(await cmp('back'));
  for (let i = 0; i < 3; i++) { await h.waitForTimeout(1000); log.push(await cmp('+' + (i + 1))); }
  await h.evaluate(([room, who]) => { const q = App.Data.studioQuestions[App.State.currentQIndex]; const c = [].concat(q.correct)[0]; window.__fakeDb.ref(`rooms/${room}/players/${who}`).update({ lastAnswer: c, answerTime: Date.now() }); }, [room, who]);
  await h.waitForTimeout(1500); log.push(await cmp('re-answer correct'));
  console.log(log.join(' . '));
  await b.close();
})();
