// 確認用: 数字予想の「一斉に近い数」（G8）— 数を打って送る・一番近い人に〇（同じ差は全員）・ピタリ賞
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
  const c = await ctx.newPage();
  await c.goto(APP); await c.waitForTimeout(800);
  // 作る画面: 数字予想のカード（一斉に近い数）
  await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await c.click('#select-type-view .type-select-card[data-type="num_group"]'); await c.waitForTimeout(300);
  await c.screenshot({ path: `${OUT}/near-pick.png` });
  await c.waitForTimeout(500); // 数字予想は一斉に近い数だけ（順番に引くはカードへ）
  const made = await c.evaluate(() => { const c = window.App.Data.currentConfig; const F = window.App.CreatorMobile.formatLabel(); return `${F.name}/${c.mode}/${c.nearPin}/${window.App.Creator.currentType}`; });
  await c.screenshot({ path: `${OUT}/near-create.png` });
  await c.click('#cs-screen .cs-eback'); await c.waitForTimeout(500); // 書く画面から始まるので、‹ で一覧へ
  await c.click('#cs-screen .cs-dialbtn'); await c.waitForTimeout(300); await c.click('.cs-fab[data-sheet="rules"]'); await c.waitForTimeout(600);
  await c.screenshot({ path: `${OUT}/near-rules.png` });
  const exactRow = await c.evaluate(() => !!document.getElementById('rp-near-exact'));
  await c.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '閉じる' && x.offsetParent).click()); await c.waitForTimeout(400);
  await c.close();
  // 遊ぶ
  const conf = { mode: 'normal', nearPin: true, nearExactBonus: 2 };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: '富士山の高さは？', correct: ['3,776m'] }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  await h.evaluate((room) => { const P = (k, n) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0 }); P('x1', '赤井'); P('x2', '青木'); P('x3', '黄田'); }, room); await h.waitForTimeout(400);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() }), room); await h.waitForTimeout(600);
  const unit = await h.evaluate(() => (document.querySelector('.kb-answer-unit') || {}).textContent || '-');
  await h.fill('.kb-answer-input', '3776'); await h.screenshot({ path: `${OUT}/near-player.png` });
  await h.click('.kb-answer #written-submit-btn'); await h.waitForTimeout(500);
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
  // ほかの人: 3700（差76）・3852（差76）・5000
  await h.evaluate((room) => { const t = Date.now(); const P = (k, n, a, d) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).update({ lastAnswer: a, answerTime: t + d }); P('x1', '赤井', '5000m', 30); P('x2', '青木', '3700m', 60); P('x3', '黄田', '3852m', 90); }, room);
  await h.waitForTimeout(500);
  await h.waitForTimeout(700); await h.evaluate(() => window.App.Studio.setStep(3)); await h.waitForTimeout(1500);
  const pend = () => h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(p => `${p.name}:${p.pendingResult || p.lastResult || '-'}`).join(' '), room);
  const auto = await pend();
  const order = await h.evaluate(() => [...document.querySelectorAll('.kbj-name')].map(e => e.textContent).join(','));
  await h.screenshot({ path: `${OUT}/near-host.png` });
  await h.evaluate(() => window.App.Studio.setStep(4)); await h.waitForTimeout(400);
  await h.evaluate(() => window.App.Studio.setStep(5)); await h.waitForTimeout(800);
  const pts = await h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(p => `${p.name}:${p.periodScore || 0}`).join(' '), room);
  console.log(`make ${made} exact=${exactRow} | unit ${unit} | auto ${auto} | order ${order} | pts ${pts}`);
  await b.close();
})();
