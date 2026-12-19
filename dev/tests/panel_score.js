// 確認用: パネルクイズの点（2026-12-19 持ち主の通し試し）— モニターの下の欄は「パネルの点」なら点（前は枚数）。ボードを終えたら上の札は「ボード終了」、〇✕は出さない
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
  await h.evaluate((Q) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'nominate' }, questions: [Q] }); }, Q);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  for (const [pid, idx] of [['p0', 0], ['p1', 1], ['p0', 2]]) {
    await h.evaluate((pid) => App.Studio.nominatePlayer(pid), pid); await h.waitForTimeout(300);
    await h.evaluate((i) => App.Studio.pbSelect(i), idx); await h.waitForTimeout(200);
    await h.evaluate(() => App.Studio.pbJudge(true)); await h.waitForTimeout(600);
  }
  const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
  const sc = await h.evaluate((room) => { const p = window.__fakeDb._get(`rooms/${room}/players`); return Object.values(p).map(x => x.name + x.periodScore).join(','); }, room);
  const ui = await h.evaluate(() => ({ phase: (document.querySelector('.hc-phase') || {}).textContent, btns: [...document.querySelectorAll('#host-control-view button')].filter(b => b.offsetParent && !b.disabled && /〇|✕|○|×/.test(b.textContent)).map(b => (b.id || b.className) + ':' + b.textContent.trim()).join(' | ') }));
  await h.screenshot({ path: `${OUT}/panel-score-host.png` });
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr|qc\.test/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'nominate' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
  await m.waitForTimeout(500);
  const legend = await m.evaluate(() => (document.querySelector('.pbv-legend') || {}).innerText || '-');
  await m.screenshot({ path: `${OUT}/panel-score-monitor.png` });
  console.log(`下の欄: ${legend.replace(/\s+/g, ' ').trim()} | 得点: ${sc} | 札: ${ui.phase} | 〇✕: ${ui.btns || 'なし'}`);
  await b.close();
})();
