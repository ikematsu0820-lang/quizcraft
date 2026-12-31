// 確認用: 司会者なしで自動で進める（D9）— 待合室 → 参加して始める → 2問が自動で進み、最終結果で止まるか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.addInitScript({ path: FAKEFB });
  p.on('console', m => { if (/^clicked/.test(m.text())) console.log(m.text()); }); p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.open = () => null; window.App.State.currentShowId = 'U2';
    window.App.AutoHost.WAIT = { 1: 300, 2: 300, 4: 500, 5: 500, other: 500 };
    window.App.AutoHost.start({ title: '都道府県クイズ', config: { mode: 'normal', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 4 }, questions: [
      { type: 'choice', q: '北海道の県庁所在地は？', c: ['札幌', '函館', '旭川', '小樽'], correct: [0] },
      { type: 'choice', q: '沖縄県の県庁所在地は？', c: ['那覇', '名護'], correct: [0] }] });
  });
  await p.waitForTimeout(1500);
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  // もう1人（別の端末の想定）
  await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/bot`).set({ name: 'はなこ', isAlive: true, periodScore: 0 }), room);
  await p.waitForTimeout(600);
  console.log('lobby:', await p.evaluate(() => document.getElementById('auto-host-view')?.innerText.replace(/\s+/g, ' ')));
  // 始めた人の端末が進行を動かすので、始める前に一言だけ出す（2027-01-01 持ち主 はい）。長い文にはしない
  const note = await p.evaluate(() => document.querySelector('.ah-note')?.textContent || '');
  if (!/進行中は開いたまま$/.test(note) || note.length > 20) console.log('ERR 待合室の一言', note);
  await p.screenshot({ path: `${OUT}/auto-lobby.png` });
  await p.fill('#ah-name', 'たろう');
  await p.click('.ah-go');
  const log = [];
  let shot = 0;
  for (let i = 0; i < 80; i++) {
    await p.waitForTimeout(250);
    const s = await p.evaluate((room) => { const st = window.__fakeDb._get(`rooms/${room}/status`) || {}; return `${window.App.State.currentQIndex}:${window.App.Studio.currentStepId}:${st.step}`; }, room);
    if (log[log.length - 1] !== s) log.push(s);
    // 自分は問題が出たら1つ目を選ぶ
    await p.evaluate(() => { const b = [...document.querySelectorAll('#player-game-view .answer-btn')].find(x => /札幌|那覇/.test(x.textContent)); if (b && b.offsetParent && !window.__ans) { window.__ans = 1; b.click(); console.log('clicked', b.textContent.trim(), getComputedStyle(b).opacity, b.disabled); } });
    if (/:2:reveal_q/.test(s) && shot === 0) { shot = 1; await p.waitForTimeout(900); await p.screenshot({ path: `${OUT}/auto-question.png` }); }
    if (/:closed/.test(s)) { console.log('rec:', await p.evaluate((room) => JSON.stringify(Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(x => [x.name, x.lastAnswer, x.lastResult, x.pendingResult])), room)); await p.evaluate(() => { window.__ans = 0; }); }
    if (await p.evaluate(() => window.App.AutoHost.finished)) break;
  }
  console.log('flow:', log.join(' > '));
  console.log('finished:', await p.evaluate(() => window.App.AutoHost.finished), '| player view:', await p.evaluate(() => !window.App.Ui.views.playerGame.classList.contains('hidden')), '| bar:', await p.evaluate(() => document.getElementById('ah-bar')?.innerText.replace(/\s+/g, ' ')));
  console.log('scores:', await p.evaluate((room) => JSON.stringify(Object.values(window.__fakeDb._get(`rooms/${room}/players`) || {}).map(x => `${x.name}=${x.periodScore}`)), room));
  await p.screenshot({ path: `${OUT}/auto-final.png` });
  await b.close();
})();
