// 確認用: 新しく作るセットの早押しは「答え直しあり」— 全員が間違えても正解を出さず、また押せる（2026-12-31 持ち主）
//   前に作ったセットも答え直しありに。選び直して印（buzzV）が付いた物・次のヒントで復活・休みはそのまま。指名の横取りは今まで通り1人1回
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; });
    return h;
  };
  const step = (h) => h.evaluate(() => window.App.Studio.currentStepId);
  const start = async (h, conf) => {
    await h.evaluate((conf) => window.App.Studio.quickStart({ title: 'T', config: conf, questions: [{ type: 'free_oral', q: 'じっくり考える問題', correct: ['A'] }] }), conf);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true })), room);
    await h.waitForTimeout(500);
    for (let i = 0; i < 4 && await step(h) !== 2; i++) { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    return room;
  };
  const press = async (h, room, id) => { await h.evaluate(([room, id]) => window.__fakeDb.ref(`rooms/${room}/players/${id}`).update({ buzzTime: Date.now(), buzzPressAt: Date.now() }), [room, id]); await h.waitForTimeout(800); };
  const who = (h, room) => h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/currentAnswererName`) || '-', room);
  const wrong = async (h) => { await h.evaluate(() => window.App.Studio.judgeBuzz(false)); await h.waitForTimeout(2200); };

  // 新しいセットの決まりで、2人とも間違える
  let h = await open();
  const conf = await h.evaluate(() => { window.App.Creator.init(); return Object.assign({}, window.App.Data.currentConfig, { mode: 'buzz' }); });
  let room = await start(h, conf);
  await press(h, room, 'p0'); await wrong(h);
  await press(h, room, 'p1'); await wrong(h);
  const s1 = await step(h);
  await h.screenshot({ path: `${OUT}/buzz-retry-all-wrong.png` });
  await press(h, room, 'p0');
  const again = await who(h, room);
  await h.evaluate(() => window.App.Studio.judgeBuzz(true)); await h.waitForTimeout(1200);
  console.log(`新しい: ${conf.buzzPenalty} 全員誤答=${s1} また押す=${again} 正解=${await step(h)}`);

  // 前に作ったセットを開く
  h = await open();
  const old = await h.evaluate(() => [{ buzzPenalty: 'otetski' }, {}, { buzzPenalty: 'otetski', buzzV: 2 }, { buzzPenalty: 'otetski', assocRetry: 'hint' }, { buzzPenalty: 'rest' }].map((c, i) => {
    window.App.Creator.loadSet(`k${i}`, { title: 'x', config: Object.assign({ mode: 'buzz' }, c), questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] });
    return window.App.Data.currentConfig.buzzPenalty;
  }));
  console.log(`前のセット: ${old.join(',')}`);

  // 前に作ったセットをそのまま出題（開き直さない）
  h = await open();
  room = await start(h, { mode: 'buzz', buzzWrongAction: 'next', buzzPenalty: 'otetski' });
  await press(h, room, 'p0'); await wrong(h);
  await press(h, room, 'p1'); await wrong(h);
  console.log(`前のセットを出題: 全員誤答=${await step(h)}`);

  // 指名の横取り: 外した人は答え直せず、全員外したら終わる
  h = await open();
  room = await start(h, { mode: 'nominate', stealOnMiss: true, buzzPenalty: 'none', buzzWrongAction: 'next' });
  await h.evaluate((room) => { window.App.Studio.openSteal(); window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ lastResult: 'lose' }); }, room);
  await h.waitForTimeout(500);
  await press(h, room, 'p1'); await wrong(h);
  console.log(`横取り: 全員誤答=${await step(h)}`);
  await b.close();
})();
