// 確認用: スライドショーを「司会者あり」で遊ぶ時の自動の進行（2026-12-19 slide_flow.js）— 司会者は「第1問 開始」だけ。保存したセットの一覧の札は「スライドショー」
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'normal', slideshow: true, slideKind: 'nonstop', writeBy: 'keyboard', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2, scoreType: 'uniform', uniformPts: 1 };
  const qs = [{ type: 'free_written', q: 'Q1', correct: ['a'] }, { type: 'free_written', q: 'Q2', correct: ['b'] }];
  const label = await h.evaluate(([c, qs]) => App.Dashboard.buildSetMeta({ title: 'T', config: c, questions: qs }).format, [conf, qs]);
  await h.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => App.State.currentRoomId);
  await h.evaluate((room) => { const P = (k, n, o) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0, joinOrder: o }); P('x1', '赤井', 1); P('x2', '青木', 2); }, room);
  await h.waitForTimeout(500);
  const before = await h.evaluate(() => !!document.getElementById('slide-flow-toggle'));
  await h.evaluate(() => document.getElementById('console-btn-phase-main').click());
  const seen = []; let fill = false;
  for (let i = 0; i < 100; i++) {
    const s = await h.evaluate((room) => { const b = document.getElementById('console-btn-phase-main'); const st = window.__fakeDb._get(`rooms/${room}/status`) || {}; return { q: App.State.currentQIndex, label: b ? b.textContent.trim() : '', step: st.step, fill: !!(b && b.classList.contains('sf-run') && getComputedStyle(b, '::after').content !== 'none') }; }, room);
    if (s.label === '次の問題へ' && s.fill) fill = true; // 押さなくても進む印（ボタンが塗られていく）
    if (s.step === 'reveal_q') await h.evaluate((room) => { const p = window.__fakeDb._get(`rooms/${room}/players/x1`) || {}; if (!p.lastAnswer) window.__fakeDb.ref(`rooms/${room}/players/x1`).update({ lastAnswer: App.State.currentQIndex === 0 ? 'a' : 'b' }); }, room);
    const k = `Q${s.q + 1}:${s.label}`;
    if (seen[seen.length - 1] !== k) seen.push(k);
    if (s.label === '最終結果へ') break;
    await h.waitForTimeout(300);
  }
  const toggle = await h.evaluate(() => (document.getElementById('slide-flow-toggle') || {}).textContent || '-');
  const score = await h.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/players/x1`) || {}).periodScore, room);
  // 止めると進まない
  await h.evaluate(() => document.getElementById('slide-flow-toggle').click());
  const stopped = await h.evaluate(() => document.getElementById('slide-flow-toggle').textContent);
  console.log(`札: ${label} | 開始前の切り替え ${before} | 進み: ${seen.join(' → ')} | ${toggle} | 赤井 ${score}点 | 押すと ${stopped} | 塗り ${fill}`);
  await b.close();
})();
