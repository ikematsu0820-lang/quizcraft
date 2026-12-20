// 確認用: PCの横長の画面の解答者 — 早押しの上の帯が左半分だけ・PUSH が右下に寄る／並べ替え5つで決定が画面の外（2026-12-19 持ち主の通し試し）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const CASES = {
  早押し: { config: { mode: 'buzz' }, q: { type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: '富士山' }, st: { isBuzzActive: true } },
  並べ替え5つ: { config: { mode: 'normal' }, q: { type: 'sort', q: '古い順に並べて', c: ['縄文時代', '弥生時代', '平安時代', '鎌倉時代', '江戸時代'], correct: [0, 1, 2, 3, 4] }, st: {} },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [k, C] of Object.entries(CASES)) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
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
    await h.screenshot({ path: `${OUT}/player-pc-${k === '早押し' ? 'buzz' : 'sort'}.png` });
    out.push(`${k}: ` + await h.evaluate(() => {
      const W = innerWidth, H = innerHeight;
      const bar = document.querySelector('#player-game-view .player-status-bar').getBoundingClientRect();
      const s = [`上の帯 ${Math.round(bar.width / W * 100)}%`];
      const pad = document.getElementById('player-buzz-btn');
      if (pad && pad.getClientRects().length) { const r = pad.getBoundingClientRect(); s.push(`押せる所 横${Math.round(r.width / W * 100)}% 左${Math.round(r.left)}`); }
      const sub = [...document.querySelectorAll('#player-input-container button')].find(e => e.textContent.trim() === '送信');
      if (sub) { const r = sub.getBoundingClientRect(); s.push(`送信 ${r.bottom <= H ? '画面の中' : '画面の外'}`); }
      return s.join(' ');
    }));
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
