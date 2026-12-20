// 確認用: 順位予想は勝ち方に「サバイバル」を出さない（外れの罰が無い形式 — 2026-12-19 試した人）
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  console.log(await p.evaluate(() => {
    const RE = window.App.RuleEngine;
    const rp = [{ type: 'choice', q: '順位', c: ['A', 'B', 'C'], rp: 'bet', correct: [0] }];
    const ch = [{ type: 'choice', q: 'Q', c: ['A', 'B'], correct: [0] }];
    const c1 = { mode: 'normal', gameType: 'survival' }; RE.normalize(c1, rp);
    const c2 = { mode: 'normal', gameType: 'survival' }; RE.normalize(c2, ch);
    return `順位予想=${RE.can('winSurvival', RE.context(c1, rp)).ok ? 'あり' : 'なし'}/${c1.gameType} 択一=${RE.can('winSurvival', RE.context(c2, ch)).ok ? 'あり' : 'なし'}/${c2.gameType}`;
  }));
  await b.close();
})();
