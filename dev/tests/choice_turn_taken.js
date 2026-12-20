// 確認用: 順番の択一 — 外れた選択肢は次の人の端末で押せない（前はまた選べた 2026-12-20 F8）。http で開く（python3 -m http.server 8765）
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ path: require('path').resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto('http://127.0.0.1:8765/index.html'); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Trial.begin({ mode: 'turn', turnWrongAction: 'next' }, [{ type: 'choice', q: '湖', c: ['琵琶湖', '霞ヶ浦', '浜名湖', '宍道湖'], correct: [0], correctIndex: 0, shuffle: false }]); });
  await p.waitForTimeout(3000);
  const click = () => p.evaluate(() => { const D = document.querySelector('#trial-ov .tr-f-host').contentDocument; const c = [...D.querySelectorAll('button')].find(x => /順番を確定/.test(x.textContent) && x.offsetParent); if (c) { c.click(); return; } D.getElementById('console-btn-phase-main').click(); });
  for (let i = 0; i < 5; i++) { const s = await p.evaluate(() => document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Studio.currentStepId); if (s >= 2 && await p.evaluate(() => !!document.querySelector('#trial-ov .tr-f-host').contentWindow.App.Studio.turnOrder.length)) break; await click(); await p.waitForTimeout(900); }
  // 1人目が B（外れ）を送る
  await p.evaluate(() => { const W = document.querySelector('#trial-ov .tr-f-host').contentWindow; const id = W.App.Studio.turnOrder[W.App.Studio.turnIndex]; W.db.ref(`rooms/${W.App.State.currentRoomId}/players/${id}`).update({ lastAnswer: 1, answerTime: Date.now() }); });
  await p.waitForTimeout(2000);
  const f = p.frames().find(f => /autoName/.test(f.url()));
  console.log(await f.evaluate(() => [...document.querySelectorAll('#player-game-view .answer-btn')].map(b => b.textContent.trim() + (b.disabled ? '×' : '')).join(' ')));
  await b.close();
})();
