// 確認用: 順位予想で券種を解答者が選ぶ問題 — 司会者の解答の欄に、だれがどの券種で予想したかを出す（rank_pick.js betNameOf・host_studio.js renderAnswerDesk）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const run = (q) => p.evaluate((q) => {
    const A = window.App, S = A.Studio;
    A.Data.studioQuestions = [q]; A.State.currentQIndex = 0; A.Data.currentConfig = { mode: 'normal' };
    S.currentStepId = 3; S._deskSelected = 'p1';
    const players = [
      { id: 'p1', name: 'あなた', lastAnswer: 'FA', rpBet: 'umatan' },
      { id: 'p2', name: '太郎', lastAnswer: 'D', rpBet: 'fuku' },
      { id: 'p3', name: '花子', lastAnswer: 'FAD', rpBet: null }
    ];
    S.renderAnswerDesk(players);
    const list = [...document.querySelectorAll('#console-player-horizontal-list button')].map(x => x.textContent).join(',');
    const board = document.getElementById('console-answer-board').textContent.replace(/\s+/g, ' ').trim();
    return list + ' | ' + board;
  }, q);
  const c = ['いちご', 'りんご', 'みかん', 'もも', 'ぶどう', 'メロン'];
  console.log('選ぶ:', await run({ type: 'sort', rp: 'bet', bets: ['tri', 'fuku', 'umatan'], c, correct: 'FAD' }));
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.hostControl)); await p.waitForTimeout(300);
  await p.evaluate(() => { window.App.Studio.renderAnswerDesk(window.App.Studio._deskPlayers); });
  await p.screenshot({ path: path.join(OUT, 'rank_desk.png') });
  console.log('決まり:', await run({ type: 'sort', rp: 'bet', bets: ['tri'], c, correct: 'FAD' }));
  await b.close();
})();
