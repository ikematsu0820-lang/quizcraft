// 確認用: 配点「賭ける」（G9）— 問題の前に見出しだけ見せて賭ける・正解で増え誤答で減る・持ち点が少ない人も◯点まで
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'normal', scoreType: 'bet', betZeroMax: 3 };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', title: '日本史', q: '鎌倉幕府を開いたのは？', correct: ['源頼朝'] }, { type: 'free_written', q: '1+1は？', correct: ['2'] }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  await h.evaluate((room) => { const P = (k, n, sc) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: sc }); P('x1', '赤井', 10); P('x2', '青木', 0); }, room);
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 1) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() }), room); await h.waitForTimeout(700);
  const lobby = await h.evaluate(() => { const b = document.querySelector('.bet-box'); return b ? `${b.querySelector('.bet-title')?.textContent || '-'} / ${b.querySelector('.bet-max').textContent}` : 'none'; });
  // 上限を超えたら送らずに上限を出す → 上限内で賭け直す
  await h.fill('.bet-input', '5'); await h.click('.bet-go'); await h.waitForTimeout(400);
  const over = await h.evaluate(() => document.querySelector('.bet-done').textContent);
  await h.fill('.bet-input', '3'); await h.click('.bet-go'); await h.waitForTimeout(600);
  const done = over + ' > ' + await h.evaluate(() => document.querySelector('.bet-done').textContent);
  await h.screenshot({ path: `${OUT}/bet-player.png` });
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/x1/bet`).set({ q: 0, v: 7 }), room); await h.waitForTimeout(600);
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
  const count = await h.evaluate(() => (document.querySelector('#hc-bet b') || {}).textContent || 'none');
  await h.screenshot({ path: `${OUT}/bet-host.png` });
  // 出題 → あなた〇・赤井✕・青木✕（賭けていない）
  await h.evaluate(() => window.App.Studio.setStep(2)); await h.waitForTimeout(500);
  const ids = await h.evaluate((room) => Object.entries(window.__fakeDb._get(`rooms/${room}/players`)).reduce((o, [k, p]) => (o[p.name] = k, o), {}), room);
  await h.evaluate(([room, ids]) => { const t = Date.now(); Object.entries({ あなた: '源頼朝', 赤井: '足利', 青木: '北条' }).forEach(([n, a], i) => window.__fakeDb.ref(`rooms/${room}/players/${ids[n]}`).update({ lastAnswer: a, answerTime: t + i })); }, [room, ids]);
  await h.waitForTimeout(500);
  await h.evaluate((ids) => { const S = window.App.Studio; S.updatePlayerScore(ids['あなた'], true, true); S.updatePlayerScore(ids['赤井'], false, true); S.updatePlayerScore(ids['青木'], false, true); }, ids);
  await h.waitForTimeout(600);
  await h.evaluate(() => window.App.Studio.setStep(4)); await h.waitForTimeout(400);
  await h.evaluate(() => window.App.Studio.setStep(5)); await h.waitForTimeout(900);
  const pts = await h.evaluate((room) => ['あなた', '赤井', '青木'].map(n => { const p = Object.values(window.__fakeDb._get(`rooms/${room}/players`)).find(x => x.name === n); return `${n}:${p.periodScore || 0}`; }).join(' '), room);
  // 2問目: 見出しが無い → 第2問だけ。前の問題の賭けは数えない
  await h.evaluate(() => { window.App.State.currentQIndex = 1; window.App.Studio.setStep(1); }); await h.waitForTimeout(700);
  const st2 = await h.evaluate((room) => { const s = window.__fakeDb._get(`rooms/${room}/status`); return `${s.bet}/${s.betTitle || '-'}/${s.qNumLabel}`; }, room);
  const count2 = await h.evaluate(() => (document.querySelector('#hc-bet b') || {}).textContent || 'none');
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(() => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'normal', scoreType: 'bet' }; V.questions = [{ type: 'free_written', title: '日本史', q: 'Q', correct: ['x'] }]; V.roomId = 'R'; V._players = { a: { name: '赤井', bet: { q: 0, v: 3 } }, b: { name: '青木' }, c: { name: '黄田', bet: { q: 0, v: 1 } } }; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_q_num', qIndex: 0, qNumLabel: '第1問', bet: true, betTitle: '日本史' }); });
  await m.waitForTimeout(1500);
  await m.screenshot({ path: `${OUT}/bet-monitor.png` });
  const maxes = await h.evaluate(() => [0, 1, 2, 3, 10].map(s => window.App.RuleEngine.betMax({ betZeroMax: 3 }, s)).join(','));
  console.log(`max ${maxes} | lobby ${lobby} | ${done} | count ${count} | pts ${pts} | q2 ${st2} ${count2}`);
  await b.close();
})();
