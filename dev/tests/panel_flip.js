// 確認用: パネルクイズの陣取り（はさんで裏返す・枚数の得点・正解後は「済」）
//   3×3で たろう 0 → はなこ 1 → たろう 2。1 がたろうに裏返り、得点は枚数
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
  const A = [...'あいうえおかきくけ'];
  const CONF = process.env.CONF ? JSON.parse(process.env.CONF) : { mode: 'buzz', panelScore: 'count', panelFlip: true, panelOpen: 'done' };
  const IMG = process.env.IMG ? 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="#6b7280"/><circle cx="80" cy="38" r="20" fill="#e5e7eb"/><rect x="45" y="62" width="70" height="28" rx="14" fill="#e5e7eb"/></svg>') : null;
  const Q = { type: 'multi', q: 'パネル', c: A, correct: A, panel: true, panels: A.map((a, i) => (process.env.HOLE && i === 4 ? { label: '', answer: '', pts: '', blank: true } : { label: process.env.LABEL ? 'ジャンル' : '', answer: a, img: IMG || undefined })) };
  await h.evaluate(([Q, CONF]) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: CONF, questions: [Q] }); }, [Q, CONF]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  // 3×3: たろう 0 → はなこ 1 → たろう 2（1 をはさむ）
  for (const [pid, idx] of [['p0', 0], ['p1', 1], ['p0', 2]]) {
    const t = Date.now();
    await h.evaluate(([room, pid, t]) => window.__fakeDb.ref(`rooms/${room}/players/${pid}`).update({ buzzTime: t, buzzPressAt: t }), [room, pid, t]);
    await h.waitForTimeout(700);
    await h.evaluate((i) => window.App.Studio.pbSelect(i), idx); await h.waitForTimeout(200);
    await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(700);
  }
  const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
  const sc = (id) => h.evaluate(([room, id]) => window.__fakeDb._get(`rooms/${room}/players/${id}/periodScore`), [room, id]);
  console.log('裏返し:', [(st.pb.last.flips || []).join('|'), st.pb.last.pts, await sc('p0'), await sc('p1'), st.pb.panels.map(p => p.stamp || '-').slice(0, 3).join(''), st.pb.panels[1].answer === null].join(','));
  await h.screenshot({ path: `${OUT}/panel-flip-host.png` });
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(([st, Q]) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'buzz' }; V.questions = [Q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st); }, [st, Q]);
  await m.waitForTimeout(500);
  await m.screenshot({ path: `${OUT}/panel-flip-monitor${process.env.SUF || ''}.png` });
  await b.close();
})();
