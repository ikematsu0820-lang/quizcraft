// 確認用: 解答者の色 — セットのデザインの色（アクセント、無ければ問題枠の色）が PUSH・札・決定に。標準のセットは問題枠の金（2026-12-28 持ち主 — 前は水色）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const BUZZ = { config: { mode: 'buzz' }, q: { type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: '富士山' }, st: { isBuzzActive: true } };
const SORT = { config: { mode: 'normal' }, q: { type: 'sort', q: '古い順に並べて', c: ['縄文時代', '弥生時代', '平安時代'], correct: [0, 1, 2] }, st: {} };
const gold = { qBorderColor: '#d4af37' };
const CASES = {
  金の早押し: Object.assign({}, BUZZ, { q: Object.assign({ design: gold }, BUZZ.q) }),
  金の並べ替え: Object.assign({}, SORT, { q: Object.assign({ design: gold }, SORT.q) }),
  標準のセットの早押し: BUZZ,
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [k, C] of Object.entries(CASES)) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate((C) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: C.config, questions: [C.q] }); }, C);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
    await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await h.waitForTimeout(1500);
    await h.evaluate(([room, st]) => window.__fakeDb.ref(`rooms/${room}/status`).update(Object.assign({ step: 'answering', qIndex: 0, t: Date.now() }, st)), [room, C.st]);
    await h.waitForTimeout(1200);
    if (k === '金の並べ替え') { await h.evaluate(() => [...document.querySelectorAll('.sort-pick-list button')].slice(0, 2).forEach(b => b.click())); await h.waitForTimeout(300); }
    await h.screenshot({ path: `${OUT}/player-color-${Object.keys(CASES).indexOf(k)}.png` });
    out.push(`${k}: ` + await h.evaluate(() => {
      const s = [];
      const pad = document.getElementById('player-buzz-btn');
      if (pad && pad.getClientRects().length) { const bg = getComputedStyle(pad, '::before').backgroundImage; s.push(`PUSH ${/212, 175, 55/.test(bg) ? '金' : /201, 162, 74/.test(bg) ? '標準の金' : /226, 72, 58/.test(bg) ? '赤' : /0, 191, 255/.test(bg) ? '水色' : bg.slice(40, 140)}`); }
      const badge = document.querySelector('.sort-pick-list button b');
      if (badge) s.push(`札 ${getComputedStyle(badge).backgroundColor}`);
      const sub = document.querySelector('.sort-submit');
      if (sub) s.push(`決定 ${getComputedStyle(sub).backgroundColor} 字 ${getComputedStyle(sub).color}`);
      return s.join(' ');
    }));
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
