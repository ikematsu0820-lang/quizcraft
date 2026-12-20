// 確認用: 司会の「第1問 開始」は1回で第1問へ（S4）・押せない時は薄く・すばやく何度も押しても1回分だけ（S3 2026-12-20）
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const W of [1280, 390]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 844 } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'turn' }, questions: [{ type: 'free_oral', q: '首都は？', correct: ['東京'] }] }); });
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => App.State.currentRoomId);
    await h.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }); }, room);
    await h.waitForTimeout(800);
    const faded = await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); return !m.disabled || Number(getComputedStyle(m).opacity) < 0.5; });
    await h.evaluate(() => { const c = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent)); c && c.click(); }); await h.waitForTimeout(500);
    await h.click('#console-btn-phase-main'); await h.waitForTimeout(700);
    const s1 = await h.evaluate(() => App.Studio.currentStepId);
    for (let i = 0; i < 3; i++) { await h.click('#console-btn-phase-main', { force: true }).catch(() => {}); await h.waitForTimeout(120); }
    await h.waitForTimeout(600);
    const r = await h.evaluate((room) => `${App.Studio.currentStepId}/${window.__fakeDb._get('rooms/' + room + '/players/p0').periodScore}`, room);
    out.push(`${W}: 1回で=${s1} 薄い=${faded} 連打=${r}`);
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
