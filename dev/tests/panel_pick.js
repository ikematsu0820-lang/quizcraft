// 確認用: 指名で外したら早押しで横取り（G14 パネル: 前に正解した人が次のパネルを選ぶ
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
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [{ type: 'multi', q: 'パネル', c: ['あ','い','う','え'], correct: ['あ','い','う','え'], panel: true, panelPick: 'winner', panels: [{label:'1',answer:'あ'},{label:'2',answer:'い'},{label:'3',answer:'う'},{label:'4',answer:'え'}] }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); r.child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); r.child('p1').set({ name: 'はなこ', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  const g = (k) => h.evaluate(([room, k]) => window.__fakeDb._get(`rooms/${room}/status/${k}`), [room, k]);
  let t = Date.now();
  await h.evaluate(([room, t]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: t, buzzPressAt: t }), [room, t]);
  await h.waitForTimeout(800);
  await h.evaluate(() => window.App.Studio.pbSelect(0)); await h.waitForTimeout(200);
  await h.evaluate(() => window.App.Studio.pbJudge(true)); await h.waitForTimeout(800);
  console.log('正解後:', [await g('pb/chooser'), await g('isBuzzActive')].join(','));
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p1/pbPick`).set({ idx: 2 }), room); await h.waitForTimeout(600);
  console.log('ほかの人:', await g('pb/sel'));
  await h.screenshot({ path: `${OUT}/panel-pick-host.png` });
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0/pbPick`).set({ idx: 2 }), room); await h.waitForTimeout(600);
  console.log('選んだ後:', [await g('pb/sel'), await g('pb/chooser'), await g('isBuzzActive')].join(','));
  await b.close();
})();
