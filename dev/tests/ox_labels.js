// 確認用: 〇✕の問題は、モニターの解答発表・司会者の解答の欄に記号（A/B）ではなく〇・✕を出す（2026-12-19 持ち主の通し試し S1 — 前は「A」と出た）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const Q = { type: 'choice', ox: true, q: '富士山は日本一高い', c: ['〇', '✕'], correct: [0], correctIndex: 0 };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  await m.evaluate((Q) => {
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
    V.config = { mode: 'normal' }; V.questions = [Q]; V.roomId = 'R';
    window.__fakeDb.ref('rooms/R/players').set({ a: { name: '赤井', lastAnswer: 0 }, b: { name: '青木', lastAnswer: 1 } });
    V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_player', qIndex: 0 });
  }, Q);
  await m.waitForTimeout(1800);
  const mon = await m.evaluate(() => (document.getElementById('viewer-main-text') || document.body).innerText.replace(/\s+/g, ' ').trim().slice(0, 80));
  await m.screenshot({ path: `${OUT}/ox-labels-monitor.png` });
  // 司会者の解答の欄
  const h = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await h.addInitScript({ path: FAKEFB });
  await h.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const desk = await h.evaluate((Q) => {
    const A = window.App, S = A.Studio;
    A.Data.studioQuestions = [Q]; A.State.currentQIndex = 0; A.Data.currentConfig = { mode: 'turn' };
    S.currentStepId = 3; S._deskSelected = 'b';
    S.renderAnswerDesk([{ id: 'a', name: '赤井', lastAnswer: 0 }, { id: 'b', name: '青木', lastAnswer: 1 }]);
    return [...document.querySelectorAll('#console-player-horizontal-list button')].map(x => x.textContent).join(',') + ' | ' + document.getElementById('console-answer-board').textContent.replace(/\s+/g, ' ').trim();
  }, Q);
  console.log(`モニター: ${mon} | 司会者: ${desk}`);
  await b.close();
})();
