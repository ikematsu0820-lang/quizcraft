// 確認用: 一斉で問題を表示した直後、進行ボタンと同じ所に「先に正解を表示」が来ない・出た直後は押しても進まない
//   （2026-12-21 持ち主の報告: 進行ボタンを続けて押すと、誰も答えていないのに正解が出た）。http で開く（python3 -m http.server 8765）
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const W = +(process.env.W || 390);
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 768, hasTouch: W < 768 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'どっち', c: ['A', 'B'], correct: [1] }] }); });
  await h.waitForTimeout(1500);
  const room = await h.evaluate(() => App.State.currentRoomId);
  const rect = (id) => h.evaluate((id) => { const e = document.getElementById(id); if (!e || e.classList.contains('hidden') || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, id);
  const st = () => h.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/status`) || {}).step, room);
  for (let i = 0; i < 6 && (await st()) !== 'reveal_q_num'; i++) { await h.click('#console-btn-phase-main'); await h.waitForTimeout(700); }
  const before = await rect('console-btn-phase-main');
  await h.click('#console-btn-phase-main'); await h.waitForTimeout(700);
  const main = await rect('console-btn-phase-main');
  const early = await rect('console-btn-open-answers');
  const overlap = !!(early && before && early[0] < before[2] && early[2] > before[0] && early[1] < before[3] && early[3] > before[1]);
  // 進行ボタンがあった所を続けて押す（指の2度押しより少し遅く）
  await h.mouse.click((before[0] + before[2]) / 2, (before[1] + before[3]) / 2); await h.waitForTimeout(300);
  const afterTap = await st();
  console.log(`same=${JSON.stringify(before) === JSON.stringify(main)} early=${!!early} overlap=${overlap} afterTap=${afterTap}`);
  await b.close();
})();
