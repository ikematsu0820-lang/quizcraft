// 確認用: 早押しで誤答した本人の画面 — ルール「誤答した人」の設定どおりに押せる・押せないか（T8の続き）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PEN = (process.env.PENS || 'otetski,none').split(',');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const pen of PEN) {
    for (const queued of [true, false]) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      await ctx.addInitScript({ path: FAKEFB });
      const h = await ctx.newPage();
      h.on('pageerror', e => console.log('ERR', e.message));
      await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      await h.goto(APP); await h.waitForTimeout(800);
      await h.evaluate((pen) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', buzzWrongAction: 'next', buzzV: 2, buzzPenalty: pen }, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }); }, pen);
      await h.waitForTimeout(1200);
      const room = await h.evaluate(() => window.App.State.currentRoomId);
      await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'はなこ'; document.getElementById('join-room-btn').click(); }, room);
      await h.waitForTimeout(1200);
      await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
      for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
      const showPlayer = () => h.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
      // はなこ（この画面）が先に押す
      await showPlayer(); await h.waitForTimeout(300);
      await h.evaluate(() => document.getElementById('player-buzz-btn').click());
      await h.waitForTimeout(800);
      if (queued) { const t = Date.now(); await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]); await h.waitForTimeout(600); }
      await h.evaluate(() => window.App.Studio.judgeBuzz(false));
      if (process.env.TRACE) for (let k = 0; k < 10; k++) { await h.waitForTimeout(250); console.log('  t', k, await h.evaluate((room) => { const st = window.__fakeDb._get(`rooms/${room}/status`); const ps = window.__fakeDb._get(`rooms/${room}/players`); return JSON.stringify([st.currentAnswererName, st.isBuzzActive, Object.values(ps).map(x => [x.name, x.lastResult, x.buzzTime ? 1 : 0, x.otetskiQ])]); }, room)); }
      await h.waitForTimeout(2500);
      await showPlayer(); await h.waitForTimeout(300);
      const btn = await h.evaluate(() => { const b = document.getElementById('player-buzz-btn'); return b && getComputedStyle(b).display !== 'none' && !b.closest('.hidden') ? `${b.textContent.trim()}${b.disabled ? '(押せない)' : ''}` : '(ボタンなし)'; });
      const ban = await h.evaluate(() => (document.querySelector('#player-game-view .pl-state, #player-state-banner')?.innerText || '').replace(/\s+/g, ' '));
      console.log(`${pen} ${queued ? '並びあり' : '並びなし'}: answerer=${await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/currentAnswererName`), room)} | 自分のボタン: ${btn} | ${ban}`);
      await h.screenshot({ path: `${OUT}/buzz-wrong-${pen}-${queued ? 'q' : 'n'}.png` });
      await ctx.close();
    }
  }
  await b.close();
})();
