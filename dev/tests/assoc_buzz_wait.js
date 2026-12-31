// 確認用: 連想の早押し — ヒントが1つも開く前は押せない・開いたら押せる（W4 2026-12-20 持ち主）。http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  if (process.env.RETRY) await p.evaluate(() => { window.__retry = true; });
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Trial.bots = false; window.App.Trial.begin(Object.assign({ mode: 'buzz', buzzV: 2 }, window.__retry ? { assocRetry: 'hint' } : {}), [{ type: 'assoc', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き'], correct: ['バナナ'] }]); });
  await p.waitForTimeout(3000);
  const W = 'document.querySelector("#trial-ov .tr-f-host").contentWindow';
  for (let i = 0; i < 6; i++) { const s = await p.evaluate(`${W}.App.Studio.currentStepId`); if (s === 2) break; await p.evaluate(`${W}.document.getElementById("console-btn-phase-main").click()`); await p.waitForTimeout(800); }
  const f = p.frames().find(f => /autoName/.test(f.url()));
  const btn = () => f.evaluate(() => { const b = document.getElementById('player-buzz-btn'); return `${b.textContent.trim()}${b.disabled ? '×' : ''}`; });
  const a = await btn();
  await p.evaluate(`${W}.App.Studio.toggleMultiAnswer(0)`); await p.waitForTimeout(800);
  const b1 = await btn();
  // 押して外す → 次のヒントで、また押せるか
  await f.evaluate(() => document.getElementById('player-buzz-btn').click()); await p.waitForTimeout(1500);
  await p.evaluate(`${W}.App.Studio.judgeBuzz(false)`); await p.waitForTimeout(1500);
  const c = await btn();
  const step = await p.evaluate(`${W}.App.Studio.currentStepId`);
  await p.evaluate(`${W}.App.Studio.toggleMultiAnswer(1)`); await p.waitForTimeout(1200);
  console.log(`開く前=${a} 開いた後=${b1} | 外した後=${c} step=${step} 次のヒント=${await btn()}`);
  await b.close();
})();
