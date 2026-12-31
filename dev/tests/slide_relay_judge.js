// 確認用: スライドショーのリレー — 時間切れで次の人に移ったら、〇✕もその人へ（前は時間切れの人のままで、点がその人に入った S2 2026-12-20）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'turn', slideshow: true, answerSec: 1.5, answerSecOnExpire: 'pass', turnWrongAction: 'next', timeLimitEnabled: 'off', scoreType: 'uniform' };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_oral', q: 'Q', correct: ['a'] }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(App.Data.currentConfig, c); }, [room, conf]);
  await h.evaluate((room) => { const P = (k, n, o) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0, joinOrder: o, isAlive: true }); P('x1', '赤井', 1); P('x2', '青木', 2); P('x3', '黄田', 3); }, room);
  await h.waitForTimeout(500);
  await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); if (m && /決める$/.test(m.textContent.trim())) { m.click(); document.querySelector('#turn-order-setup .tos-ok')?.click(); } }); await h.waitForTimeout(500);
  for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s >= 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const st = () => h.evaluate((room) => { const s = window.__fakeDb._get(`rooms/${room}/status`) || {}; const P = window.__fakeDb._get(`rooms/${room}/players`) || {}; const sel = document.querySelector('#console-answer-desk .is-sel, [data-desk-id].selected, .desk-sel'); return `時計=${s.currentAnswererName || '-'} 判定=${(P[App.Studio._deskSelected] || {}).name || '-'} 点=${['x1', 'x2', 'x3'].map(k => P[k].periodScore || 0).join(',')} step=${App.Studio.currentStepId}`; }, room);
  const a = await st();
  await h.waitForTimeout(2000);
  const b2 = await st();
  await h.evaluate(() => document.querySelector('[data-desk-judge="1"]').click()); await h.waitForTimeout(1600);
  const c = await st();
  console.log(`最初 ${a} | 時間切れ ${b2} | 〇 ${c}`);
  await b.close();
})();
