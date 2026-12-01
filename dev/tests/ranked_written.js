// 確認用: 一斉・手書きで「早い順に高得点」— 司会者が〇を付けた順ではなく、答えを送った早さで点が決まるか（G2）
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await h.addInitScript({ path: FAKEFB });
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  h.on('console', m => { if (/^can ranked/.test(m.text())) console.log(m.text()); });
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => {
    const c = { mode: 'normal', scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1 };
    console.log('can ranked (written):', window.App.RuleEngine.can('scoreRanked', window.App.RuleEngine.context(c, [{ type: 'free_written' }])).ok);
    console.log('can ranked (multiple):', window.App.RuleEngine.can('scoreRanked', window.App.RuleEngine.context(Object.assign({}, c, { answerAttempts: 'multiple' }), [{ type: 'free_written' }])).ok);
    window.open = () => null; window.App.State.currentShowId = 'S';
    window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: 'Q', correct: ['a'] }] });
  });
  await h.waitForTimeout(1500);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { ['A', 'B'].forEach(n => window.__fakeDb.ref(`rooms/${room}/players/${n}`).set({ name: n, isAlive: true, periodScore: 0, totalScore: 0 })); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  // B が先に送り、A が後から送る
  await h.evaluate((room) => { const t = Date.now(); window.App.Studio._answerOpenAt = window.App.Studio._answerOpenAt || t - 5000; const o = window.App.Studio._answerOpenAt; window.__fakeDb.ref(`rooms/${room}/players/B`).update({ lastAnswer: 'a', answerTime: o + 1000 }); window.__fakeDb.ref(`rooms/${room}/players/A`).update({ lastAnswer: 'a', answerTime: o + 3000 }); }, room);
  await h.waitForTimeout(400);
  // 司会者は A から先に〇
  await h.evaluate(() => window.App.Studio.updatePlayerScore('A', true)); await h.waitForTimeout(200);
  await h.evaluate(() => window.App.Studio.updatePlayerScore('B', true)); await h.waitForTimeout(300);
  await h.evaluate(() => window.App.Studio.flushPendingResults()); await h.waitForTimeout(800);
  const sc = await h.evaluate((room) => ['A', 'B'].map(n => `${n}=${window.__fakeDb._get(`rooms/${room}/players/${n}/periodScore`)}`).join(' '), room);
  console.log('scores:', sc);
  await b.close();
})();
