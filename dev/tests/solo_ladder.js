// 確認用: 1人プレイの段 — 正解で段が上がる・保証ライン・2つ消す・降りる
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const h = await ctx.newPage();
  h.on('pageerror', e => console.log('ERR', e.message));
  await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await h.goto(APP); await h.waitForTimeout(800);
  const qs = [0, 1, 2, 3, 4].map(i => ({ type: 'choice', q: 'Q' + i, c: ['A', 'B', 'C', 'D'], correct: 0 }));
  await h.evaluate((qs) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'solo', soloLife: 2, soloLadder: true, ladderValues: '100,200,300,500', ladderSafe: '2', ladderMiss: 'safe' }, questions: qs }); }, qs);
  await h.waitForTimeout(1200);
  const room = await h.evaluate(() => window.App.State.currentRoomId);
  await h.evaluate((room) => { window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }); }, room);
  await h.waitForTimeout(500);
  const S = (k) => h.evaluate(([room, k]) => window.__fakeDb._get(`rooms/${room}/status/${k}`), [room, k]);
  // 問題が出るまで進める（挑戦者を選ぶ画面が出たら、たろうを選んで始める）
  const toQuestion = async () => {
    for (let i = 0; i < 8; i++) {
      const s = await h.evaluate(() => window.App.Studio.currentStepId);
      if (s === 2) return true;
      await h.evaluate(() => {
        const p = document.querySelector('#turn-order-list > div');
        if (p && window.App.Studio.inPreSetup) p.click();
        document.getElementById('console-btn-phase-main').click();
      });
      await h.waitForTimeout(600);
    }
    return false;
  };
  const cor = () => h.evaluate(() => Number(window.App.Data.studioQuestions[window.App.State.currentQIndex].correct));
  const answer = async (idx) => { await h.evaluate(([room, idx]) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ lastAnswer: idx }), [room, idx]); await h.waitForTimeout(700); };
  const next = async () => { await h.evaluate(() => window.App.Studio.goNext()); await h.waitForTimeout(800); };
  console.log('q1', await toQuestion());
  await answer(await cor());
  let L = await S('ladder');
  console.log('after 1 correct: at=' + (L && L.at) + ' bank=' + (L && L.bank));
  await next(); console.log('q2', await toQuestion());
  await answer(await cor());
  L = await S('ladder'); console.log('after 2: at=' + L.at, 'step', await h.evaluate(() => window.App.Studio.currentStepId));
  await next(); await toQuestion();
  // 2つ消す
  const ctl = await h.evaluate(() => [...document.querySelectorAll('#hc-ladder [data-ladder]')].map(e => e.textContent.trim() + (e.disabled ? '(x)' : '')).join(','));
  console.log('controls:', ctl);
  if (process.env.SHOT) await h.screenshot({ path: process.env.SHOT });
  await h.evaluate(() => document.querySelector('#hc-ladder [data-ladder="fifty"]').click()); await h.waitForTimeout(500);
  const hc = await S('hideChoices');
  const c3 = await cor();
  console.log('hidden:', hc && hc.idx.length, 'correct kept:', hc && !hc.idx.includes(c3));
  await answer((c3 + 1) % 4);
  L = await S('ladder');
  console.log('after wrong: at=' + L.at + ' bank=' + L.bank + ' lives=' + (await S('soloLives')));
  await next(); await toQuestion();
  await h.evaluate(() => document.querySelector('#hc-ladder [data-ladder="walk"]').click()); await h.waitForTimeout(600);
  console.log('result:', await S('soloResult'), await S('soloBank'));
  const score = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players/p0/periodScore`), room);
  console.log('score:', score);
  await b.close();
})();
