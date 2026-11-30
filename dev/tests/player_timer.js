// 確認用: 解答者のスマホ — 制限時間（時計）を付けた時に、時計がほかの物に重ならないか
//   早押し・口頭 / 一斉・選択式 / 一斉・手書き を、出題中と押した後で撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const CASES = [
  { tag: 'buzz', config: { mode: 'buzz', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 20, answerSec: 10 }, q: { type: 'free_oral', q: '日本で一番高い山は何でしょう？', correct: ['富士山'] } },
  { tag: 'choice', config: { mode: 'normal', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 20 }, q: { type: 'choice', q: '日本の首都はどこ？', c: ['東京', '大阪', '京都', '名古屋'], correct: [0], correctIndex: 0 } },
  { tag: 'written', config: { mode: 'normal', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 20 }, q: { type: 'free_written', q: '日本で一番長い川は？', correct: ['信濃川'] } },
];
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const cs of CASES) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate((cs) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: cs.config, questions: [cs.q] }); }, cs);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await h.waitForTimeout(1200);
    // 司会者の進行で問題を出す
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s >= 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    // 解答者の画面に戻す（司会者の操作で画面が切り替わっているため）
    await h.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    await h.waitForTimeout(1500);
    await h.screenshot({ path: `${OUT}/ptimer-${cs.tag}-1.png` });
    const info = () => h.evaluate(() => {
      const r = (sel) => { const e = document.querySelector(sel); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; };
      const out = {};
      ['#answer-timer-disp', '.pl-timer', '#player-q-timer', '.timer-disp', '#player-buzz-btn', '#question-text-disp', '#player-input-container', '#player-status-bar'].forEach(s => { const v = r(s); if (v) out[s] = v; });
      document.querySelectorAll('[class*="timer"], [id*="timer"]').forEach(e => { if (e.offsetParent) { const b = e.getBoundingClientRect(); out[(e.id ? '#' + e.id : '.' + [...e.classList].join('.'))] = [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; } });
      return JSON.stringify(out);
    });
    console.log(cs.tag, '1', await info());
    if (cs.tag === 'buzz') {
      const box = await h.$('#player-buzz-btn');
      if (box) { const bb = await box.boundingBox(); await h.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await h.waitForTimeout(1200); }
      await h.screenshot({ path: `${OUT}/ptimer-${cs.tag}-2.png` });
      console.log(cs.tag, '2', await info());
    }
    await ctx.close();
  }
  await b.close();
})();
