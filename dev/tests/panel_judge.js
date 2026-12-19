// 確認用: パネルで解答者がパネルを選んだら、司会者の下に大きな〇✕が出る（2026-12-19 持ち主の通し試し — 前は「このボードを終える」だけで判定できなかった）。〇でそのパネルの点が入る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const Q = { type: 'multi', q: 'パネル', c: [...'あいう'], correct: [...'あいう'], panel: true, panels: [...'あいう'].map((a, i) => ({ label: 'L' + i, answer: a, pts: (i + 1) * 10 })) };
  await h.evaluate(([Q, mode]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode }, questions: [Q] }); }, [Q, process.env.MODE || 'nominate']);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const bar = () => h.evaluate(() => { const j = document.getElementById('hc-judge'); return (j && !j.classList.contains('hidden') ? j.innerText.replace(/\s+/g, ' ').trim() : '判定なし') + ' / 盤面の〇✕ ' + [...document.querySelectorAll('#pb-ok, #pb-ng')].filter(x => x.offsetParent).length; });
  await h.evaluate(() => App.Studio.nominatePlayer('p0')); await h.waitForTimeout(300);
  const before = await bar();
  await h.evaluate(() => App.Studio.pbSelect(1)); await h.waitForTimeout(400);
  const after = await bar();
  await h.screenshot({ path: `${OUT}/panel-judge-host.png` });
  await h.evaluate(() => document.querySelector('#hc-judge .hc-judge-ok').click()); await h.waitForTimeout(600);
  const sc = await h.evaluate((room) => { const p = window.__fakeDb._get(`rooms/${room}/players`); return Object.values(p).map(x => x.name + x.periodScore).join(','); }, room);
  console.log(`選ぶ前: ${before} | 選んだ後: ${after} | 〇の後: ${sc} ${await bar()}`);
  await b.close();
})();
