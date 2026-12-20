// 確認用: 連想のヒントを◯秒ごとに自動で開く（1つ目は約1.5秒後）・押した人が答えている間は止まる
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'buzz', hintAutoSec: 2 }, questions: [{ type: 'assoc_oral', q: 'これは何？', c: ['赤い', '丸い', '果物', '青森'], correct: 'りんご' }] }); });
  await p.waitForTimeout(1200);
  await p.evaluate(() => { window.App.Data.currentConfig.hintAutoSec = 2; });
  for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(400); }
  const n = () => p.evaluate(() => Object.values(window.App.Studio.revealedMultiIndices || {}).filter(Boolean).length);
  await p.waitForTimeout(1800); const a = await n();
  await p.waitForTimeout(2200); const b2 = await n();
  await p.evaluate(() => { window.App.Studio.buzzWinner = 'x'; });
  await p.waitForTimeout(2500); const c = await n();
  await p.evaluate(() => { window.App.Studio.buzzWinner = null; });
  await p.waitForTimeout(2200); const d = await n();
  // 押した時のヒントの数で点（前は判定した時の数で、答えている間に開いた分だけ点が下がった 2026-12-19 R1）
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  const pts = await p.evaluate(async (room) => {
    const w = t => new Promise(r => setTimeout(r, t)); const S = window.App.Studio;
    window.App.Data.currentConfig.scoreType = 'hint'; window.App.Data.currentConfig.hintPts = [5, 4, 3, 2];
    S.revealedMultiIndices = { 0: true }; S.buzzWinner = null; S._buzzHint = null;
    await window.__fakeDb.ref(`rooms/${room}/players/x`).set({ name: 'X', periodScore: 0, totalScore: 0 }); await w(300);
    await window.__fakeDb.ref(`rooms/${room}/players/x`).update({ buzzTime: Date.now() }); await w(400);
    const who = S.buzzWinner;
    S.revealedMultiIndices = { 0: true, 1: true, 2: true }; // 答えている間にヒントが開いた
    S.judgeBuzz(true); await w(600);
    const v = (await window.__fakeDb.ref(`rooms/${room}/players/x`).once('value')).val();
    return `押した人=${who} 点=${v.periodScore}`;
  }, room);
  console.log(`hints ${a} ${b2} paused=${c} ${d} | ${pts}`);
  await b.close();
})();
