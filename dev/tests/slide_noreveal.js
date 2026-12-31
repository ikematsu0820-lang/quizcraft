// 確認用: スライドショーの「正解の発表: なし」（2026-12-25 持ち主のタイムショック風）— 第◯問は最初の1回だけ、解答・正解の画面をはさまず、
//   問題だけが時間どおりに続く（1問1秒×3問）。判定は時間切れのときに済ませる（書く×全員）／司会者の〇は時間まで待つ（口頭×順番）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const run = async (conf, qs, during) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.addInitScript(() => { Element.prototype.requestFullscreen = function () { return Promise.resolve(); }; });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(([c, qs]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs]);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => App.State.currentRoomId);
    await h.evaluate((room) => { const P = (k, n, o) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0, joinOrder: o }); P('x1', '赤井', 1); P('x2', '青木', 2); }, room);
    await h.waitForTimeout(500);
    if (conf.mode === 'turn') { await h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); if (m && /決める$/.test(m.textContent.trim())) { m.click(); document.querySelector('#turn-order-setup .tos-ok')?.click(); } }); await h.waitForTimeout(500); }
    // 進み方の記録（問題・段・部屋の状態が変わった時刻）
    await h.evaluate((room) => {
      window.__log = []; let last = null;
      setInterval(() => { const st = window.__fakeDb._get(`rooms/${room}/status`) || {}; const k = `${App.State.currentQIndex}:${App.Studio.currentStepId}:${st.step}`; if (k !== last) { last = k; window.__log.push([Date.now(), App.State.currentQIndex, App.Studio.currentStepId, st.step]); } }, 20);
    }, room);
    await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); // 第1問 開始
    let label = '';
    for (let i = 0; i < 60; i++) {
      await during(h, room);
      label = await h.evaluate(() => (document.getElementById('console-btn-phase-main') || {}).textContent.trim());
      if (label === '最終結果へ') break;
      await h.waitForTimeout(250);
    }
    const log = await h.evaluate(() => window.__log);
    const starts = []; log.forEach(([t, q, s]) => { if (s === 2 && !starts.some(x => x.q === q)) starts.push({ q, t }); });
    const gaps = starts.slice(1).map((x, i) => ((x.t - starts[i].t) / 1000).toFixed(1));
    const numSlides = [...new Set(log.filter(x => x[2] === 1).map(x => x[1] + 1))].join(',') || '-';
    const reveal = log.some(x => x[2] === 4 && x[3] !== 'closed' || x[3] === 'reveal_correct' || x[3] === 'reveal_answers');
    const pts = await h.evaluate((room) => ['x1', 'x2'].map(k => (window.__fakeDb._get(`rooms/${room}/players/${k}`) || {}).periodScore || 0).join(','), room);
    await ctx.close();
    return `問題${starts.length} 間${gaps.join('/')} 第◯問=${numSlides} 正解の画面 ${reveal} 点=${pts} 最後=${label}`;
  };
  const qs = (t) => [{ type: t, q: 'Q1', correct: ['a'] }, { type: t, q: 'Q2', correct: ['b'] }, { type: t, q: 'Q3', correct: ['c'] }];
  // 書く × 全員: 赤井だけ Q1 に正しく打つ
  const write = await run({ mode: 'normal', slideshow: true, slideKind: 'nonstop', slideNoReveal: true, writeBy: 'keyboard', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 1, scoreType: 'uniform', uniformPts: 1 }, qs('free_written'),
    async (h, room) => { await h.evaluate((room) => { if (App.State.currentQIndex === 0 && App.Studio.currentStepId === 2) { const p = window.__fakeDb._get(`rooms/${room}/players/x1`) || {}; if (!p.lastAnswer) window.__fakeDb.ref(`rooms/${room}/players/x1`).update({ lastAnswer: 'a' }); } }, room); });
  // 口頭 × 順番: Q1 で答える人に司会者が〇（時間まで次へ進まない）
  let judged = false;
  const turn = await run({ mode: 'turn', slideshow: true, slideKind: 'nonstop', slideNoReveal: true, turnWrongAction: 'end', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 1.5, scoreType: 'uniform', uniformPts: 1 }, qs('free_oral'),
    async (h) => { if (judged) return; judged = await h.evaluate(() => { if (App.State.currentQIndex !== 0 || App.Studio.currentStepId !== 2) return false; const ok = document.querySelector('#hc-judge:not(.hidden) .hc-judge-ok'); if (!ok || !ok.offsetParent) return false; ok.click(); return true; }); });
  console.log(`書く×全員: ${write} | 口頭×順番: ${turn} 〇=${judged}`);
  await b.close();
})();
