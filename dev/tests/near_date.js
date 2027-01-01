// 確認用: 数字予想の日付（2026-12-27）— 正解が「3月15日」なら月と日の枠で打ち、差は日数。配点「差で点」（ピタリ10・3日以内5・7日以内3・30日以内1）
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
  // ルールの画面: 配点「差で点」の段
  const c = await ctx.newPage();
  c.on('pageerror', e => console.log('ERR', e.message));
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await c.click('#select-type-view .type-select-card[data-type="num_group"]'); await c.waitForTimeout(800);
  await c.click('#cs-screen .cs-eback'); await c.waitForTimeout(500); // 書く画面から始まるので、‹ で一覧へ
  await c.click('#cs-screen .cs-dialbtn'); await c.waitForTimeout(300); await c.click('.cs-fab[data-sheet="rules"]'); await c.waitForTimeout(600);
  await c.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="diff"]').click()); await c.waitForTimeout(400);
  const bands = await c.evaluate(() => `${window.App.Data.currentConfig.scoreType}/${document.querySelectorAll('[id^="rp-band-p-"]').length}`);
  await c.screenshot({ path: `${OUT}/near-date-rules.png` });
  await c.close();
  // 遊ぶ
  const conf = { mode: 'normal', nearPin: true, scoreType: 'diff' };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: '〇〇が発表されたのはいつ？', correct: ['3月15日'] }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  await h.evaluate((room) => { const P = (k, n) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0 }); P('x1', '赤井'); P('x2', '青木'); P('x3', '黄田'); }, room); await h.waitForTimeout(400);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() }), room); await h.waitForTimeout(600);
  // 3 → 日へ移る → 1・5
  const key = async (k) => { await h.evaluate((k) => [...document.querySelectorAll('.kb-near-key')].find(b => b.textContent === k).click(), k); await h.waitForTimeout(80); };
  await key('3'); await key('1'); await key('5');
  const typed = await h.evaluate(() => `${document.querySelectorAll('.kb-date-slot').length}:${document.querySelector('.kb-answer-input').value}`);
  await h.screenshot({ path: `${OUT}/near-date-player.png` });
  await h.click('.kb-answer #written-submit-btn'); await h.waitForTimeout(500);
  await h.evaluate(() => window.App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
  await h.evaluate((room) => { const t = Date.now(); const P = (k, a, d) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).update({ lastAnswer: a, answerTime: t + d }); P('x1', '3月12日', 30); P('x2', '4月1日', 60); P('x3', '6月1日', 90); }, room);
  await h.waitForTimeout(1200); await h.evaluate(() => window.App.Studio.setStep(3)); await h.waitForTimeout(1500);
  const diffs = await h.evaluate(() => [...document.querySelectorAll('.kbj-diff')].map(e => e.textContent).join(','));
  await h.screenshot({ path: `${OUT}/near-date-host.png` });
  await h.evaluate(() => window.App.Studio.setStep(4)); await h.waitForTimeout(400);
  await h.evaluate(() => window.App.Studio.setStep(5)); await h.waitForTimeout(800);
  const m = {}; Object.values(await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players`), room)).forEach(p => { m[p.name] = p.periodScore || 0; });
  console.log(`rules ${bands} | typed ${typed} | diffs ${diffs} | pts ${m['あなた']}/${m['赤井']}/${m['青木']}/${m['黄田']}`);
  await b.close();
})();
