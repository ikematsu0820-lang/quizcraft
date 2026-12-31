// 確認用: パネル（ボード・指名）の司会者と回答者、セットの切り替え後のダウト
//   ・司会者: 多答の答えの一覧は出さず、ボードを出す。名前を押して指名できる
//   ・回答者: 番号ではなく「パネルを押す」案内。不正解の時に「不正解」と出る
//   ・セットを切り替えたらボードが消える。切り替えた後のダウトは1人ずつ順番に回る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const w = (t) => h.waitForTimeout(t);
  const panels = [];
  ['地理', '歴史'].forEach(c => [10, 20].forEach(pt => panels.push({ label: c, pts: pt, pq: `${c}${pt}の問題`, answer: `${c}${pt}` })));
  const pq = { type: 'multi_oral', q: 'パネル', panel: true, panelStyle: 'board', panelQ: true, panels, c: panels.map(p => p.answer), correct: panels.map(p => p.answer) };
  await h.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'P', config: { mode: 'nominate' }, questions: [q] }); }, pq);
  await w(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  // 回答者として参加（同じページ）→ もう1人
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'アキラ'; document.getElementById('join-room-btn').click(); }, room);
  await w(1200);
  const me = await h.evaluate((room) => Object.keys(window.__fakeDb._get(`rooms/${room}/players`))[0], room);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/zb`).set({ name: 'ベン', isAlive: true, periodScore: 0 }), room);
  await w(400);
  const step = () => h.evaluate(() => window.App.Studio.currentStepId);
  const main = async () => { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await w(500); };
  for (let i = 0; i < 6 && (await step()) !== 2; i++) await main();
  const card = await h.evaluate(() => getComputedStyle(document.querySelector('#host-control-view .console-card-wrapper')).display);
  // 名前を押して指名 → パネルを選ぶ → ✕
  await h.evaluate((me) => document.querySelector(`[data-pb-nom="${me}"]`).click(), me); await w(400);
  const msg = await h.evaluate(() => (document.querySelector('#player-panelboard .pbp-status') || {}).textContent || '');
  await h.evaluate(() => document.querySelector('[data-pb-idx="0"]').click()); await w(300);
  await h.evaluate(() => document.getElementById('pb-ng').click()); await w(800);
  const res = await h.evaluate(() => (document.querySelector('#player-panelboard .pbp-res') || {}).textContent || '-');
  await h.screenshot({ path: `${OUT}/game_switch_flow-panel.png` });
  // セットを切り替える → ダウトを同じ部屋で
  h.evaluate((room) => window.App.Studio._goNextSetSameRoom(room), room);
  await w(500);
  await h.evaluate(() => [...document.querySelectorAll('.qd-btn')].find(b => b.textContent.includes('点数を引き継ぐ'))?.click());
  await w(800);
  const board = await h.evaluate(() => !!document.getElementById('panel-console') + '/' + document.getElementById('host-control-view').classList.contains('pb-active'));
  const dq = { type: 'choice', multi: true, q: '関東の都県でないのは', c: ['東京', '横浜', '千葉', '埼玉'], correct: [1] };
  await h.evaluate((q) => window.App.Studio.quickStart({ title: 'D', config: { mode: 'turn' }, questions: [q] }), dq);
  await w(1500);
  await h.evaluate(() => { const b = [...document.querySelectorAll('#turn-order-setup button')].find(x => x.textContent.includes('順番を確定')); if (b) b.click(); });
  await w(400);
  for (let i = 0; i < 6 && (await step()) !== 2; i++) await main();
  const sq = await h.evaluate(() => window.App.Data.studioQuestions[0]);
  const safe = [0, 1, 2, 3].filter(i => !sq.correct.map(Number).includes(i));
  const names = (room) => h.evaluate((room) => { const s = window.__fakeDb._get(`rooms/${room}/status`); return s.currentAnswererName || '-'; }, room);
  const order = [await names(room)];
  for (const pick of safe.slice(0, 2)) {
    await h.evaluate(([room, pick]) => { const cur = window.__fakeDb._get(`rooms/${room}/status`).currentAnswerer; window.__fakeDb.ref(`rooms/${room}/players/${cur}`).update({ lastAnswer: String(pick) }); }, [room, pick]);
    await w(2000);
    order.push(await names(room));
  }
  const judgeBar = await h.evaluate(() => { const j = document.getElementById('hc-judge'); return j && !j.classList.contains('hidden') ? 'shown' : 'hidden'; });
  await h.screenshot({ path: `${OUT}/game_switch_flow-dout.png` });
  console.log(`card ${card} | msg ${msg.slice(0, 19)} | res ${res.trim()} | board ${board} | dout ${order.join('>')} | judge ${judgeBar}`);
  await b.close();
})();
