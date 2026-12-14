// 確認用: Wiki検索 × 早押し（書く→押す・1人ずつ）— 記事を選んでから押す → 解答権を取ると送られ、記事の番号で〇✕
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const { fakeWiki } = require('./wiki_answer.js');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  await fakeWiki(ctx);
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const conf = { mode: 'buzz', writeBy: 'search', wbTiming: 'write_first', wbJudge: 'one' };
  await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: '日本で一番高い山は？', correct: ['富士山'], wiki: { ids: [101], titles: ['富士山'] } }] }); }, conf);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
  await h.evaluate((room) => { window.App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await h.waitForTimeout(1500);
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/status`).update({ t: Date.now() }), room); await h.waitForTimeout(600);
  const hasSearch = await h.evaluate(() => !!document.querySelector('#player-input-container .ws-input')?.getClientRects().length);
  // 選ばずに押す → 押せない
  await h.evaluate(() => document.getElementById('player-buzz-btn').click()); await h.waitForTimeout(300);
  const noBuzz = await h.evaluate((room) => !(window.__fakeDb._get(`rooms/${room}/players`) && Object.values(window.__fakeDb._get(`rooms/${room}/players`)).some(p => p.buzzTime)), room);
  // 欄は読むだけ（スマホは文字の盤で打つ）。漢字は盤にないので文字を直に入れる
  await h.evaluate(() => { const i = document.querySelector('#player-input-container .ws-input'); i.value = '富士山'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await h.waitForTimeout(800);
  await h.evaluate(() => document.querySelectorAll('.ws-player .ws-item')[0].click()); await h.waitForTimeout(100);
  await h.screenshot({ path: `${OUT}/wiki-buzz-player.png` });
  await h.evaluate(() => document.getElementById('player-buzz-btn').click()); await h.waitForTimeout(1500);
  const res = await h.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(p => `${p.name}:${p.lastAnswer}:${p.lastWikiId}:${p.lastResult || p.pendingResult || '-'}`).join(' '), room);
  console.log(`search ${hasSearch} | no pick no buzz ${noBuzz} | ${res}`);
  await b.close();
})();
