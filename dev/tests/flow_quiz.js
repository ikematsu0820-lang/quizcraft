// 確認用: スライドショーの流れる問題（2026-12-14）— してる・してない と 流れる4択。流れた項目はもう答えられない
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  // 作る画面: スライドショーのタブ と 流れる間隔
  const c = await ctx.newPage();
  c.on('pageerror', e => console.log('ERR', e.message));
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await c.click('#select-type-view .type-select-card[data-type="slideshow"]'); await c.waitForTimeout(800);
  await c.click('#cs-screen .cs-dialbtn').catch(() => {}); await c.waitForTimeout(500);
  const tabs = await c.evaluate(() => [...document.querySelectorAll('#slide-kind-tabs button')].map(b => b.textContent).join('/'));
  await c.evaluate(() => document.querySelector('#slide-kind-tabs [data-kind="yn"]').click()); await c.waitForTimeout(400);
  const hint = await c.evaluate(() => [...document.querySelectorAll('.cr-outside-hint')].map(e => e.textContent).join(''));
  await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成')?.click()); await c.waitForTimeout(600);
  await c.screenshot({ path: `${OUT}/flow-create.png` });
  await c.evaluate(() => window.App.CreatorMobile.openSheet('rules', 'format')); await c.waitForTimeout(500);
  const rules = await c.evaluate(() => [...document.querySelectorAll('#creator-inline-rules .rp-head, #creator-inline-rules .rp-row-label, #creator-inline-rules .rp-fixed')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(' / '));
  const kind = await c.evaluate(() => `${window.App.Data.currentConfig.slideKind}/${window.App.Data.currentConfig.flowSec}`);
  await c.screenshot({ path: `${OUT}/flow-rules.png` });
  await c.close();

  // 遊ぶ: 1秒ごとに流れる してる・してない（してる＝ア・ウ）
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'normal', slideshow: true, slideKind: 'yn', flowSec: 1.5, scoreType: 'uniform', uniformPts: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10 };
  const qs = [{ type: 'choice', q: '行ったことがある国', c: ['フランス', 'ブラジル', 'エジプト', 'カナダ'], correct: [0, 2], shuffle: false }];
  await h.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  await h.evaluate((room) => { const P = (k, n) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0 }); P('x1', '赤井'); P('x2', '青木'); }, room); await h.waitForTimeout(300);
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1200);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(300); }
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('player-game-view').closest('.view') || document.getElementById('player-game-view'))); await h.waitForTimeout(300);
  const flow = await h.evaluate((room) => JSON.stringify((window.__fakeDb._get(`rooms/${room}/status/timer`) || {}).flow || null), room);
  const press = async (a) => { await h.evaluate((a) => document.querySelector(`.fl-player .fl-go[data-a="${a}"]`).click(), a); };
  const now = () => h.evaluate(() => (document.querySelector('.fl-player .fl-now') || {}).textContent || '-');
  const seen = [];
  await h.waitForTimeout(300); seen.push(await now()); await press('1');
  await h.waitForTimeout(1500); seen.push(await now()); await press('0');
  await h.screenshot({ path: `${OUT}/flow-player-yn.png` });
  await h.waitForTimeout(1500); seen.push(await now()); await press('1');
  await h.waitForTimeout(1500); seen.push(await now()); await press('0');
  await h.waitForTimeout(300);
  const mine = await h.evaluate((room) => { const p = Object.values(window.__fakeDb._get(`rooms/${room}/players`)).find(p => p.name === 'あなた'); return `${p.flowAns}/${p.lastAnswer}`; }, room);
  // ほかの人: 赤井は全部してる（2つ合う）・青木は途中まで（2つ合う）
  await h.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players/x1`).update({ flowAns: '1111', lastAnswer: '1111', answerTime: Date.now() }); window.__fakeDb.ref(`rooms/${room}/players/x2`).update({ flowAns: '10__' }); }, room);
  await h.waitForTimeout(1200);
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
  await h.evaluate(() => window.App.Studio.setStep(3)); await h.waitForTimeout(800);
  await h.evaluate(() => window.App.Studio.setStep(4)); await h.waitForTimeout(400);
  await h.evaluate(() => window.App.Studio.setStep(5)); await h.waitForTimeout(800);
  const pts = await h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(p => `${p.name}:${p.lastResult || '-'}:${p.periodScore || 0}`).join(' '), room);
  console.log(`作る: ${tabs} | 印 ${hint} | ルール: ${rules} | ${kind}`);
  console.log(`してる・してない: 時計 ${flow} | 流れた ${seen.join(',')} | 答え ${mine} | 点 ${pts}`);

  // モニター（流れる4択の2つ目が流れている所）
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.goto(APP); await m.waitForTimeout(800);
  const mon = await m.evaluate(() => {
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
    V.config = { mode: 'normal', slideshow: true, slideKind: 'pick', flowSec: 3 };
    V.questions = [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['北岳', '富士山', '奥穂高岳', '槍ヶ岳'], correct: [1] }];
    V.roomId = 'R'; V._serverOffset = 0;
    V.render({ step: 'standby', qIndex: 0 });
    V.render({ step: 'answering', qIndex: 0, timer: { kind: 'per_q', totalMs: 12000, remainMs: 7500, running: false, flow: { kind: 'pick', n: 4, ms: 3000 } } });
    return document.querySelector('.fl-monitor .fl-now').textContent + ' ' + document.querySelectorAll('.fl-dots .fl-d-past').length + '個流れた';
  });
  await m.waitForTimeout(500);
  await m.screenshot({ path: `${OUT}/flow-monitor.png` });
  console.log(`流れる4択 モニター: ${mon}`);
  await b.close();
})();
