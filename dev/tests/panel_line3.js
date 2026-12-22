// 確認用: パネルの「並べる数」3（三目並べ 2026-12-22 持ち主）— 4×4 で3枚続けば +5点。3枚を4枚に伸ばしても2回目は無し・斜めの3枚は別に +5点
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const Q = { type: 'multi', q: 'パネル', c: [...'あいうえおかきくけこさしすせそた'], correct: [...'あいうえおかきくけこさしすせそた'], panel: true, panelLine: 5, panels: [...'あいうえおかきくけこさしすせそた'].map((a, i) => ({ label: '', answer: a })) };
  await h.evaluate((Q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', panelLineLen: 3 }, questions: [Q] }); }, Q);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const bon = [];
  const g = (k) => h.evaluate(([room, k]) => window.__fakeDb._get(`rooms/${room}/status/${k}`), [room, k]);
  for (const idx of [0, 1, 2, 3, 5, 10]) {
    const t = Date.now();
    await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]);
    await h.waitForTimeout(700);
    await h.evaluate((i) => window.App.Studio.pbSelect(i), idx); await h.waitForTimeout(200);
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
    bon.push(await h.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/status/pb/last`) || {}).lineBonus || 0, room));
  }
  const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
  console.log('三目:', bon.join(' '), '|', [st.pb.lineCols, (st.pb.lines || []).join('|'), st.pb.last.lineBonus, await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players/p0/periodScore`), room)].join(','));
  await h.screenshot({ path: `${OUT}/panel-line3-host.png` });
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
  await m.waitForTimeout(500);
  await m.screenshot({ path: `${OUT}/panel-line3-monitor.png` });
  await b.close();
})();
