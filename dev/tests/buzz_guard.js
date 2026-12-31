// 確認用: 早押しの出題と正解の押し間違い（2026-12-31 持ち主）
//   1. 早押しを出す前は問題文を伏せる（下読みで見える）・ボタンの名前と状態の文字
//   2. 出題中の「正解を表示」は「正解を表示しますか？」で確かめてから・時間切れのあとは1回（細かい所は correct_ask.js）
//   3. PC のキー（Enter）・一斉の「先に正解を表示」も同じ・一斉のボタンの名前は今まで通り
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  const M = '#console-btn-phase-main';
  const open = async (w, h, conf, q) => {
    const phone = w < 768;
    const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
    await p.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(([c, q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: [q, q] }); }, [conf, q]);
    await p.waitForTimeout(1200);
    await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['たろう', 'はなこ'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })); });
    await p.waitForTimeout(600);
    await p.click(M); await p.waitForTimeout(700); // 第1問 開始
    return p;
  };
  const S = (p) => p.evaluate(() => App.Studio.currentStepId);
  const T = (p, s) => p.evaluate((s) => document.querySelector(s)?.textContent, s);
  const vis = (p) => p.evaluate(() => getComputedStyle(document.getElementById('console-card-question')).visibility);
  const gold = (p) => p.evaluate((m) => getComputedStyle(document.querySelector(m)).backgroundColor === 'rgb(201, 162, 74)', M);
  const Q = { type: 'free_oral', q: '日本でいちばん高い山は富士山ですが、2番目に高い山は何でしょう？', correct: ['北岳'] };
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    const p = await open(w, h, { mode: 'buzz' }, Q);
    const a = [await T(p, M), await T(p, '.hc-phase'), await vis(p)];
    await p.screenshot({ path: `${OUT}/buzz-guard-${w}-1.png` });
    const top = () => p.evaluate((m) => Math.round(document.querySelector(m).getBoundingClientRect().top), M);
    const t0 = await top();
    await p.click('.hc-cover'); a.push(await vis(p));
    await p.screenshot({ path: `${OUT}/buzz-guard-${w}-2.png` });
    await p.click(M); await p.waitForTimeout(700);
    a.push(await vis(p), await T(p, '.hc-phase'), await T(p, M), `金=${await gold(p)}`, `動く=${(await top()) !== t0}`);
    await p.screenshot({ path: `${OUT}/buzz-guard-${w}-3.png` });
    if (w < 768) await p.click(M); else { await p.evaluate(() => document.activeElement.blur()); await p.keyboard.press('Enter'); }
    await p.waitForTimeout(500);
    a.push(`1回=${await S(p)}`, await T(p, '.qd-msg'), await T(p, M));
    await p.screenshot({ path: `${OUT}/buzz-guard-${w}-4.png` });
    if (w < 768) await p.click('.qd-ok'); else await p.keyboard.press('Enter');
    await p.waitForTimeout(500);
    a.push(`表示する=${await S(p)}`);
    // だれかが押したら「解答中」
    out.push(`${w}: ${a.join(' / ')}`);
    await p.close();
  }
  {
    const p = await open(390, 844, { mode: 'buzz', timeLimit: 2, timeLimitMode: 'per_q', timerOn: true }, Q);
    await p.click(M); await p.waitForTimeout(600);
    await p.evaluate(() => App.Studio._onTimerExpire()); await p.waitForTimeout(500);
    const a = [await T(p, '.hc-phase'), `金=${await gold(p)}`];
    await p.click(M); await p.waitForTimeout(400);
    out.push(`時間切れ: ${a.join(' / ')} / 1回=${await S(p)}`);
    await p.close();
  }
  {
    const p = await open(390, 844, { mode: 'normal' }, { type: 'choice', q: 'どっち', c: ['A', 'B'], correct: [1] });
    const a = [await T(p, M), await vis(p)];
    await p.click(M); await p.waitForTimeout(1500);
    const E = '#console-btn-open-answers';
    a.push(`金=${await gold(p)}`);
    await p.click(E); await p.waitForTimeout(500); a.push(`1回=${await S(p)}`, await T(p, '.qd-msg'), await T(p, E));
    await p.screenshot({ path: `${OUT}/buzz-guard-early.png` });
    await p.click('.qd-ok'); await p.waitForTimeout(400); a.push(`表示する=${await S(p)}`);
    out.push(`一斉: ${a.join(' / ')}`);
    await p.close();
  }
  console.log(out.join('\n'));
  await b.close();
})();
