// 確認用: 並べ替えの解答者（スマホ縦）— 入った枠を押すと、そこから後ろを選び直せる（F4。前は1つ間違えたら全部やり直し）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const Q = { type: 'sort', q: '古い順に並べて', c: ['縄文時代', '弥生時代', '平安時代', '江戸時代'], correct: [0, 1, 2, 3] };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  await h.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [q] }); }, Q);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
    await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ step: 'answering', qIndex: 0, t: Date.now() }), room);
  await h.waitForTimeout(1200);
  const slots = () => h.evaluate(() => [...document.querySelectorAll('.sort-seq-slot')].map(s => s.querySelector('b')?.textContent || '_').join(''));
  const pick = (t) => h.evaluate((t) => [...document.querySelectorAll('.sort-pick-list button')].find(b => b.textContent.includes(t))?.click(), t);
  await pick('弥生'); await pick('縄文'); await pick('平安'); await h.waitForTimeout(200);
  const full = await slots();
  await h.screenshot({ path: `${OUT}/sort-slot-full.png` });
  await h.evaluate(() => document.querySelectorAll('.sort-seq-slot')[1].click()); await h.waitForTimeout(200);
  const after = await slots();
  const open = await h.evaluate(() => [...document.querySelectorAll('.sort-pick-list button')].filter(b => b.style.pointerEvents !== 'none').length);
  await h.screenshot({ path: `${OUT}/sort-slot-redo.png` });
  await pick('縄文'); await pick('平安'); await h.waitForTimeout(200);
  console.log(`全部=${full} 2番を押す=${after} 押せる=${open} 選び直し=${await slots()}`);
  await b.close();
})();
