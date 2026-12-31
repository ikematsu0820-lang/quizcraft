// 確認用: 配点の「残り秒数」と、ボーナス（一番早い正解者・連続正解が増える・全問正解）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const calc = await p.evaluate(() => {
    const RE = window.App.RuleEngine, q = { type: 'choice' };
    const t = { scoreType: 'time', timeLimitEnabled: 'on', timeLimitSeconds: 10, timePtsPer: 2 };
    const g = { scoreType: 'uniform', uniformPts: 1, streakBonus: 2, streakGrow: true, fastBonus: 3 };
    return [RE.correctPoints(t, q, { ms: 3200 }), RE.correctPoints(t, q, { ms: null }),
      RE.correctPoints(g, q, { rank: 0, streak: 1 }), RE.correctPoints(g, q, { rank: 1, streak: 2 }), RE.correctPoints(g, q, { rank: 1, streak: 4 })].join(',');
  });
  // 全問正解ボーナス
  const all = await p.evaluate(async () => {
    window.open = () => null; window.App.State.currentShowId = 'S';
    window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', allCorrectBonus: 5 }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }, { type: 'choice', q: 'Q2', c: ['a', 'b'], correct: [0] }] });
    await new Promise(r => setTimeout(r, 1200));
    const room = window.App.State.currentRoomId;
    window.App.Data.currentConfig.allCorrectBonus = 5;
    window.__fakeDb.ref(`rooms/${room}/players`).set({ a: { name: '赤井', periodScore: 2, periodCorrect: 2 }, b: { name: '青木', periodScore: 1, periodCorrect: 1 } });
    await new Promise(r => setTimeout(r, 300));
    window.App.Studio._revealFinalRanking(); window.App.Studio._revealFinalRanking();
    await new Promise(r => setTimeout(r, 300));
    const pl = window.__fakeDb._get(`rooms/${room}/players`);
    return `${pl.a.periodScore}/${pl.b.periodScore}`;
  });
  console.log(`time ${calc} | all ${all}`);
  // ルールの画面（全員・制限時間あり）
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  await p.evaluate(() => { Object.assign(window.App.Data.currentConfig, { mode: 'normal', timeLimitEnabled: 'on', timeLimitSeconds: 10, timerKind: 'per_q', scoreType: 'time', streakBonus: 1 }); window.App.Creator.toggleInlinePanel('rules'); }); await p.waitForTimeout(500);
  await p.evaluate(() => { document.querySelectorAll('[id^="creator-rules-sub-"]').forEach(e => e.classList.add('hidden')); document.getElementById('creator-rules-sub-correct').classList.remove('hidden'); window.App.RulePanel && window.App.RulePanel.renderCorrect && window.App.RulePanel.renderCorrect(document.getElementById('creator-inline-correct')); window.App.RulePanel.fold('correct', true); }); await p.waitForTimeout(300);
  await p.evaluate(() => { const c = document.getElementById('creator-inline-correct'); c && c.querySelectorAll('details, .rule-adv').forEach(d => { d.open = true; d.classList.add('open'); }); c && c.querySelector('.rule-adv-toggle, .adv-toggle')?.click(); }); await p.waitForTimeout(300);
  const txt = await p.evaluate(() => (document.getElementById('creator-inline-correct')?.innerText || '').replace(/\s+/g, ' '));
  const el = await p.$('#creator-inline-correct'); if (el) await el.screenshot({ path: `${OUT}/score-bonus.png` });
  console.log('panel', ['残り秒数', '早い人ほど高得点', '一番乗りボーナス', '1問ごとに増える', '全問正解'].map(w => `${w}=${txt.includes(w)}`).join(' '));
  await b.close();
})();
