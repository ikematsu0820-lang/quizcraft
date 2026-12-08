// 確認用: 一斉 × キーボード（G5）— 打って送る・一覧で〇✕（正解と同じ文字は先に〇）・解答オープンを1人ずつ（H3）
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
  const conf = { mode: 'normal', writeBy: 'keyboard', openStyle: 'one' };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: '日本で一番高い山は？', correct: ['富士山', 'ふじさん'] }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  // 解答者のスマホ（同じ画面から部屋に入る — 偽のデータベースはページごと）
  const pl = h;
  await pl.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await pl.waitForTimeout(1500);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() }), room); await h.waitForTimeout(600);
  const hasInput = await pl.evaluate(() => !!document.querySelector('.kb-answer-input') && !document.querySelector('#player-input-container .hw-canvas'));
  await pl.fill('.kb-answer-input', 'フジサン'); await pl.click('.kb-answer #written-submit-btn'); await pl.waitForTimeout(500);
  await pl.screenshot({ path: `${OUT}/kb-player.png` });
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
  // ほかの人の答え
  await h.evaluate((room) => { const t = Date.now(); window.__fakeDb.ref(`rooms/${room}/players/x1`).set({ name: '赤井', periodScore: 0, lastAnswer: '富士', answerTime: t + 50 }); window.__fakeDb.ref(`rooms/${room}/players/x2`).set({ name: '青木', periodScore: 0, lastAnswer: '富士山 ', answerTime: t + 90 }); }, room);
  await h.waitForTimeout(800);
  const pend = () => h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(p => `${p.name}:${p.pendingResult || '-'}`).join(' '), room);
  const auto = await pend();
  // 赤井（富士）を〇に、青木を✕に付け直す
  await h.evaluate(() => { const rows = [...document.querySelectorAll('.kbj-row')]; const r = (n) => rows.find(x => x.querySelector('.kbj-name').textContent === n); r('赤井').querySelector('.kbj-ok').click(); r('青木').querySelector('.kbj-ng').click(); });
  await h.waitForTimeout(800);
  const after = await pend();
  const order = await h.evaluate(() => [...document.querySelectorAll('.kbj-name')].map(e => e.textContent).join(','));
  await h.screenshot({ path: `${OUT}/kb-host.png` });
  // 解答オープンを1人ずつ
  await h.evaluate(() => window.App.Studio.setStep(4)); await h.waitForTimeout(600);
  await h.evaluate(() => document.querySelector('#hc-flip .hcf-next').click()); await h.waitForTimeout(400);
  const opened = await h.evaluate((room) => Object.keys(window.__fakeDb._get(`rooms/${room}/status/openedAns`) || {}).length + '/' + document.querySelectorAll('#hc-flip .hcf-chip').length, room);
  await h.screenshot({ path: `${OUT}/kb-flip-host.png` });
  console.log(`input=${hasInput} auto ${auto} | after ${after} | order ${order} | opened ${opened}`);
  // モニター: 1人だけめくれている
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(() => {
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
    V.config = { mode: 'normal', openStyle: 'one' }; V.questions = [{ type: 'free_written', q: 'Q', correct: ['富士山'] }];
    V.roomId = 'R';
    window.__fakeDb.ref('rooms/R/players').set({ a: { name: '赤井', lastAnswer: '富士' }, b: { name: '青木', lastAnswer: '富士山' }, c: { name: '黄田', lastAnswer: 'ふじさん' } });
    V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_player', qIndex: 0, openedAns: { b: true } });
  });
  await m.waitForTimeout(1800);
  await m.screenshot({ path: `${OUT}/kb-flip-monitor.png` });
  await b.close();
})();
