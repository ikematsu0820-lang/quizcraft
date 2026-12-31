// 確認用: スライドショーの「口頭 × 順番」（2026-12-18）— 1人ずつ答える時間が過ぎたら次の人へ（ファイブツアーズの形）／「書く × 一斉」は打った答えの一覧で〇✕
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const IMG = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#2a6"/><circle cx="160" cy="90" r="50" fill="#fff"/></svg>').toString('base64');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const run = async (conf, qs, after) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    // 画面いっぱいの表示に入ると、GitHub のブラウザでは大きさを変えられず止まった — 試験では入らない
    await ctx.addInitScript(() => { Element.prototype.requestFullscreen = function () { return Promise.resolve(); }; });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => App.State.currentRoomId);
    await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(App.Data.currentConfig, c); }, [room, conf]);
    await h.evaluate((room) => { const P = (k, n, o) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0, joinOrder: o }); P('x1', '赤井', 1); P('x2', '青木', 2); P('x3', '黄田', 3); }, room);
    await h.waitForTimeout(500);
    const out = await after(h, room);
    await ctx.close();
    return out;
  };
  // 口頭 × 順番: 1人1秒
  const turn = await run(
    { mode: 'turn', slideshow: true, answerSec: 1, answerSecOnExpire: 'pass', turnWrongAction: 'next', timeLimitEnabled: 'off', scoreType: 'uniform' },
    [{ type: 'free_oral', q: '', image: IMG, correct: ['ロゴ'] }],
    async (h, room) => {
      await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); if (m && /決める$/.test(m.textContent.trim())) { m.click(); document.querySelector('#turn-order-setup .tos-ok')?.click(); } }); await h.waitForTimeout(500);
      for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s >= 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
      const who = () => h.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/status`) || {}).currentAnswererName || '-', room);
      const seen = [await who()];
      for (let i = 0; i < 14; i++) { await h.waitForTimeout(300); const w = await who(); if (w !== seen[seen.length - 1]) seen.push(w); }
      await h.screenshot({ path: `${OUT}/slide-turn-host.png` });
      // 全員が1回ずつ時間切れ → 正解発表（2026-12-18 から。前はずっと回り続けた）
      return `${seen.slice(0, 4).join('→')} | 1周で発表 ${await h.evaluate(() => App.Studio.currentStepId === 5)}`;
    });
  // ノンストップ × 順番: 1問2秒。時間切れ・誤答でもその問題は終わり、次の問題は次の人へ（人も問題も変わる）
  const nonstop = await run(
    { mode: 'turn', slideshow: true, slideKind: 'nonstop', turnWrongAction: 'end', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2, scoreType: 'uniform' },
    [{ type: 'free_oral', q: 'Q1', correct: ['a'] }, { type: 'free_oral', q: 'Q2', correct: ['b'] }, { type: 'free_oral', q: 'Q3', correct: ['c'] }],
    async (h, room) => {
      await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); if (m && /決める$/.test(m.textContent.trim())) { m.click(); document.querySelector('#turn-order-setup .tos-ok')?.click(); } }); await h.waitForTimeout(500);
      const toAnswering = async () => { for (let i = 0; i < 8; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s === 2) return; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); } };
      const who = () => h.evaluate((room) => { const st = window.__fakeDb._get(`rooms/${room}/status`) || {}; return `Q${(st.qIndex ?? App.State.currentQIndex) + 1}:${st.currentAnswererName || '-'}`; }, room);
      const seen = [];
      await toAnswering(); seen.push(await who());
      await h.waitForTimeout(2600); seen.push(await who()); // 時間切れ — 同じ問題のまま、人は変わらない
      for (let i = 0; i < 8; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s === 2 && (await who()).startsWith('Q2')) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
      seen.push(await who());
      return seen.join(' ');
    });
  // 書く × 一斉: 1問5秒。打った答えの一覧（正解と同じ文字は先に〇）
  const write = await run(
    { mode: 'normal', slideshow: true, writeBy: 'keyboard', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 5, scoreType: 'uniform' },
    [{ type: 'free_written', q: '', image: IMG, correct: ['ロゴ', 'ろご'] }],
    async (h, room) => {
      for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s >= 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
      await h.evaluate(() => { App.SlideFlow.paused = true; }); // 締め切りの画面（打った答えの一覧）を見るので、自動の進行は止める（slide_flow.js）
      // 解答者のスマホ（同じページで部屋に入る — 偽のデータベースはページごと）
      await h.evaluate((room) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
      await h.waitForTimeout(1200);
      await h.setViewportSize({ width: 390, height: 844 });
      await h.evaluate(() => App.Ui.showView(document.getElementById('player-game-view').closest('.view') || document.getElementById('player-game-view'))); await h.waitForTimeout(400);
      await h.screenshot({ path: `${OUT}/slide-write-player.png` });
      const pimg = await h.evaluate(() => [...document.querySelectorAll('#player-game-view img')].filter(i => i.offsetParent).length);
      await h.setViewportSize({ width: 1280, height: 800 });
      await h.evaluate(() => App.Ui.showView(document.getElementById('host-control-view'))); await h.waitForTimeout(300);
      await h.evaluate((room) => { const t = Date.now(); window.__fakeDb.ref(`rooms/${room}/players/x1`).update({ lastAnswer: 'ろご', answerTime: t }); window.__fakeDb.ref(`rooms/${room}/players/x2`).update({ lastAnswer: 'ロボ', answerTime: t }); }, room);
      await h.waitForTimeout(4000);
      const st = await h.evaluate((room) => (window.__fakeDb._get(`rooms/${room}/status`) || {}).step, room);
      await h.screenshot({ path: `${OUT}/slide-write-host.png` });
      const marks = await h.evaluate(() => [...document.querySelectorAll('.kb-board .kb-row, .kb-board [data-pid]')].map(r => r.textContent.replace(/\s+/g, ' ').trim()).join(' / '));
      const himg = await h.evaluate(() => !!document.querySelector('#console-card-question img, .console-card-qimg'));
      return `${st} | 司会者の画像 ${himg} | 解答者の画像 ${pimg}`;
    });
  console.log(`口頭×順番: ${turn} | 書く×一斉: ${write} | ノンストップ×順番: ${nonstop}`);
  await b.close();
})();
