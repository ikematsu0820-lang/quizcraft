// 確認用: 予想のルーレットのモニターの発表（roulette.js renderReveal）— 大きい段から1つずつ・当たった人に点・問題の画面と答えの札
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr|qc\.test/, r => r.abort());
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.goto(APP); await m.waitForTimeout(800);
  const Q = { type: 'sort', rp: 'rl', q: '大雪で話題になったのは？', c: [], correct: '秋田' };
  await m.evaluate((Q) => {
    [['赤井', '2:秋田', 'win', 138], ['青木', '0:東日本', 'win', 2], ['黄田', '1:関東', 'lose', null]].forEach(([n, a, r, g], i) => window.__fakeDb.ref(`rooms/R/players/p${i}`).set({ name: n, periodScore: 0, lastAnswer: a, lastResult: r, lastGain: g }));
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'normal', rpStake: 'stake' }; V.questions = [Q]; V.roomId = 'R';
    V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_q', qIndex: 0 });
  }, Q);
  await m.waitForTimeout(900);
  await m.screenshot({ path: `${OUT}/rl-question.png` });
  await m.evaluate(() => window.App.Viewer.render({ step: 'reveal_player', qIndex: 0 })); await m.waitForTimeout(900);
  const cards = await m.evaluate(() => (document.querySelector('#viewer-main-text, .viewer-main-text') || document.body).innerText.replace(/\s+/g, ' ').includes('東日本') ? '札に東日本' : '札なし');
  await m.screenshot({ path: `${OUT}/rl-answers.png` });
  await m.evaluate(() => window.App.Viewer.render({ step: 'reveal_correct', qIndex: 0 })); await m.waitForTimeout(4000);
  const r = await m.evaluate(() => {
    const chain = [...document.querySelectorAll('.vr-step')].map(e => e.innerText.replace(/\s+/g, '')).join('›');
    const rows = [...document.querySelectorAll('.vr-row')].map(e => `${e.classList.contains('hit') ? '当' : '外'}${e.innerText.replace(/\s+/g, '')}`).join(' / ');
    return `道 ${chain} | ${rows}`;
  });
  await m.screenshot({ path: `${OUT}/rl-reveal.png` });
  console.log(`${cards} | ${r}`);
  await b.close();
})();
