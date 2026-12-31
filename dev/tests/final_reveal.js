// 確認用: 最終結果を 3位 → 2位 → 1位 と1人ずつ発表（モニター）と、待合室の「遊ぶ場所」
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript({ path: FAKEFB });
  const m = await ctx.newPage();
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate(() => {
    const db = window.__fakeDb;
    db.ref('rooms/R1/players').set({ a: { name: 'たろう', periodScore: 5 }, b: { name: 'はなこ', periodScore: 8 }, c: { name: 'けんじ', periodScore: 3 }, d: { name: 'さくら', periodScore: 6 } });
    const d = {}; window.App.Themes.apply(d, 'classic');
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
    V.roomId = 'R1'; V.config = { mode: 'normal' }; V.questions = [];
  });
  for (const rev of [0, 1, 3]) {
    await m.evaluate((rev) => window.App.Viewer.render({ step: 'final_ranking', finalTop: 3, finalReveal: rev }), rev);
    await m.waitForTimeout(900);
    await m.screenshot({ path: `${OUT}/final-reveal-${rev}.png` });
    console.log(rev, await m.evaluate(() => [...document.querySelectorAll('.th-rank-row')].map(r => r.innerText.replace(/\s+/g, ' ')).join(' | ')));
  }
  // 待合室
  const h = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true })).newPage();
  await h.context().addInitScript({ path: FAKEFB });
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
  await h.waitForSelector('.hl-seg [data-place="phone"]', { state: 'attached' }); await h.waitForTimeout(700); // 混んでいる時は待合室が出るのが遅い
  await h.screenshot({ path: `${OUT}/lobby-place.png` });
  await h.evaluate(() => document.querySelector('.hl-seg [data-place="phone"]').click()); await h.waitForTimeout(300);
  console.log('phone:', await h.evaluate(() => JSON.stringify((({ playMode, playerMonitor }) => ({ playMode, playerMonitor }))(window.__fakeDb._get(`rooms/${window.App.State.currentRoomId}/status`) || {}))), '| モニターの行がタイトルに:', await h.evaluate(() => document.querySelector('.hl-mon').classList.contains('hidden') && !document.querySelector('.hl-ttl').classList.contains('hidden')));
  await b.close();
})();
