// 確認用: 時間のルールの穴（2026-12-18 持ち主「制限時間関連をちゃんと見て」）
//   1. スルーは1人ずつ答える時だけ（一斉は締め切りだけ）・爆弾は順番と指名だけ
//   2. 一斉 × 全体の持ち時間: 0になってもその問題は判定し、次へで終わる（前はすぐ終わって、送った答えが判定されなかった）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const all = []; const log = (...a) => { console.log(...a); all.push(a.join(' ')); };
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  // 1. 直し方の表
  const norm = await h.evaluate(() => {
    const RE = window.App.RuleEngine;
    const q = (t) => [{ type: t, q: 'x', c: ['a', 'b'], correct: t === 'choice' ? [0] : ['a'] }];
    const run = (mode, exp, t) => { const c = { mode, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10, timerOnExpire: exp }; RE.normalize(c, q(t)); return `${mode}/${exp}→${c.timerOnExpire}`; };
    return [run('normal', 'skip', 'choice'), run('buzz', 'skip', 'free_oral'), run('turn', 'skip', 'free_oral'), run('buzz', 'bomb', 'free_oral'), run('turn', 'bomb', 'free_oral'), run('nominate', 'bomb', 'free_oral')].join(' ');
  });
  log('直し方:', norm);
  // 2. 一斉 × 全体 2秒
  await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', timeLimitEnabled: 'on', timerKind: 'pool', timeLimitSeconds: 2 }, questions: [{ type: 'choice', q: 'Q1', c: ['a', 'b'], correct: [0], shuffle: false }, { type: 'choice', q: 'Q2', c: ['a', 'b'], correct: [0], shuffle: false }] }); });
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players`).child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }); }, room);
  for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
  await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ lastAnswer: 0, answerTime: Date.now() }), room);
  await h.waitForTimeout(3200);
  const st = (room) => h.evaluate((room) => `${window.__fakeDb._get(`rooms/${room}/status/step`)}/Q${window.App.State.currentQIndex + 1}`, room);
  const atExpire = await st(room);
  await h.evaluate(() => window.App.Studio.setStep(5));
  let pts = 0;
  for (let i = 0; i < 15 && !pts; i++) { await h.waitForTimeout(200); pts = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players/p0/periodScore`), room); }
  let done = false;
  await h.evaluate(() => { window.__done = false; const o = window.App.Studio.handleSetCompletion; window.App.Studio.handleSetCompletion = function () { window.__done = true; return o.apply(this, arguments); }; window.App.Studio.goNext(); });
  await h.waitForTimeout(600);
  done = await h.evaluate(() => window.__done);
  log('全体×一斉:', atExpire, '| 点', pts, '| 次へでセット終了', done);
  // 4. 早押し × 文字送り: 読み終わってから時計（20文字・1秒10文字 → 2秒待って、1問2秒）
  {
    const c2 = await b.newContext({ viewport: { width: 1280, height: 860 } });
    await c2.addInitScript({ path: FAKEFB });
    await c2.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const g = await c2.newPage();
    g.on('pageerror', e => console.log('ERR', e.message));
    await g.goto(APP); await g.waitForTimeout(800);
    await g.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', typeCps: 10, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2 }, questions: [{ type: 'free_oral', q: 'あいうえおかきくけこさしすせそたちつてと', correct: ['a'] }] }); });
    await g.waitForTimeout(1200);
    const r2 = await g.evaluate(() => window.App.State.currentRoomId);
    await g.evaluate((r) => window.__fakeDb.ref(`rooms/${r}/players`).child('p0').set({ name: 'たろう', periodScore: 0, isAlive: true }), r2);
    for (let i = 0; i < 4; i++) { const s = await g.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await g.evaluate(() => document.getElementById('console-btn-phase-main').click()); await g.waitForTimeout(400); }
    const tm = () => g.evaluate((r) => { const s = window.__fakeDb._get(`rooms/${r}/status`) || {}; return `${s.timer ? '時計' : '無'}/${s.step}`; }, r2);
    const seen = [];
    await g.waitForTimeout(1000); seen.push(await tm());
    // 押されて文字送りが止まる間（1.5秒）は待ちも止まる
    await g.evaluate(() => window.App.Studio._pauseRead()); await g.waitForTimeout(1500); seen.push(await tm());
    await g.evaluate(() => window.App.Studio._resumeRead()); await g.waitForTimeout(1400); seen.push(await tm());
    await g.waitForTimeout(2200); seen.push(await tm());
    log('文字送り:', seen.join(' → '));
    await c2.close();
  }
  // 3. ルール画面: 一斉は「締め切り」だけ、順番はスルー・爆弾も
  await h.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await h.click('#select-type-view .type-select-card[data-type="choice"]'); await h.waitForTimeout(600);
  await h.evaluate(() => [...document.querySelectorAll('button')].find(b => /このルールで作成|問題作成/.test(b.textContent.trim()) && b.offsetParent)?.click()); await h.waitForTimeout(900);
  const expire = async (mode) => h.evaluate((mode) => {
    const C = window.App.Creator, c = window.App.Data.currentConfig;
    Object.assign(c, { mode, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10 });
    C.toggleInlinePanel && C.activeInlinePanel !== 'rules' && C.toggleInlinePanel('rules');
    C.rulesSubTab = 'time'; C.renderRulesSection();
    const sel = document.getElementById('rp-t-expire');
    return `${mode}: ${sel ? [...sel.options].map(o => o.textContent).join('/') : [...document.querySelectorAll('#creator-inline-timelimit .rp-row')].filter(r => r.querySelector('.rp-row-label')?.textContent === '問題').map(r => r.querySelector('.rp-row-body').innerText.trim()).join('')}`;
  }, mode);
  log('画面:', await expire('normal'), '|', await expire('nominate'));
  console.log('まとめ ' + all.join(' | '));
  await b.close();
})();
