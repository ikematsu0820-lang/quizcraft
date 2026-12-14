// 確認用: 判定の決まり（2026-12-14）— 無解答は最初は点を引かない・部分点の人は最初はミスに数えない・誤答のタブの2行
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
  const q = { type: 'choice', q: '1+1は？', c: ['1', '2', '3', '4'], correct: [1] };
  // 一斉の選択式・減点2点: 誤答は −2、無解答は 0（「誤答と同じ」なら −2）
  const run = (extra) => p.evaluate(async ({ q, extra }) => {
    window.open = () => null; window.App.State.currentShowId = 'S';
    const conf = Object.assign({ mode: 'normal', wrongDeduct: 2 }, extra);
    window.App.Studio.quickStart({ title: 'T', config: conf, questions: [q] });
    await new Promise(r => setTimeout(r, 1200));
    const room = window.App.State.currentRoomId;
    Object.assign(window.App.Data.currentConfig, conf);
    window.App.State.currentQIndex = 0;
    const sq = window.App.Data.studioQuestions[0];
    const right = sq.correct[0], wrong = (right + 1) % 4;
    window.__fakeDb.ref(`rooms/${room}/players`).set({ a: { name: '赤井', periodScore: 5, lastAnswer: right, answerTime: Date.now() }, b: { name: '青木', periodScore: 5, lastAnswer: wrong, answerTime: Date.now() }, c: { name: '黄田', periodScore: 5 } });
    await new Promise(r => setTimeout(r, 300));
    window.App.Studio.judgeSimultaneous();
    await new Promise(r => setTimeout(r, 500));
    const pl = window.__fakeDb._get(`rooms/${room}/players`);
    return ['a', 'b', 'c'].map(k => `${pl[k].name}:${pl[k].lastResult}/${pl[k].periodScore}`).join(' ');
  }, { q, extra });
  console.log('無解答 なし:', await run({}));
  await p.goto(APP); await p.waitForTimeout(800);
  console.log('無解答 同じ:', await run({ noAnswerLoss: 'same' }));
  // ミスの数え方
  console.log('ミス:', await p.evaluate(() => {
    const RE = window.App.RuleEngine;
    const part = { lastResult: 'lose', partialHits: 2 }, wrong = { lastResult: 'lose' };
    return [RE.isMiss({}, part), RE.isMiss({ partialMiss: true }, part), RE.isMiss({}, wrong), RE.isMiss({}, { lastResult: 'win' }), RE.noAnswerLoss({ scoreType: 'bet', gameType: 'score' }, null, 3)].join(',');
  }));
  // 誤答のタブ（詳細設定）: 減点があれば「無解答」、勝ち抜け＋失格＋部分点なら「部分点の人」
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="sort"]').click()); await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  const rows = () => p.evaluate(() => {
    const C = window.App.Creator; C.rulesSubTab = 'wrong'; C.toggleInlinePanel('rules');
    const t = document.getElementById('creator-inline-wrong-body').innerText;
    return ['無解答', '部分点の人'].map(w => t.includes(w) ? 1 : 0).join('');
  });
  console.log('欄 減点なし:', await rows());
  await p.evaluate(() => Object.assign(window.App.Data.currentConfig, { mode: 'normal', wrongDeduct: 1, gameType: 'winthrough', winDqMisses: 2, sortPartial: 'per' }));
  console.log('欄 減点と失格:', await rows());
  await b.close();
})();
