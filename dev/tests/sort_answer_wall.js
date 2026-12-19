// 確認用: モニターの解答オープン（並べ替え・順位予想）— 1行に1つで言葉の途中で折れない・正解の前に〇✕を出さない（2026-12-19 持ち主の通し試し）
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
  const Q = { type: 'sort', q: '古い順', c: ['平安時代', '縄文時代', '江戸時代', '鎌倉時代'], correct: 'BADC' };
  await m.evaluate((Q) => {
    const names = ['赤井', '青木', '黄田', '緑川', '白石', '黒沢'];
    const ans = ['BADC', 'BACD', 'ABCD', 'BADC', 'DCBA', 'BDAC'];
    names.forEach((n, i) => window.__fakeDb.ref(`rooms/R/players/p${i}`).set({ name: n, periodScore: 0, lastAnswer: ans[i] }));
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'normal' }; V.questions = [Q]; V.roomId = 'R';
    V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_player', qIndex: 0, displayMode: 'flip' });
  }, Q);
  await m.waitForTimeout(2500);
  const r = await m.evaluate(() => {
    const els = [...document.querySelectorAll('[data-lines]')];
    const lines = els.map(e => e.textContent.split('\n').length);
    const broken = els.filter(e => { const lh = parseFloat(getComputedStyle(e).lineHeight) || parseFloat(getComputedStyle(e).fontSize) * 1.15; return Math.round(e.getBoundingClientRect().height / lh) > e.textContent.split('\n').length; }).length;
    const marks = els.filter(e => /[〇✕]/.test(e.textContent)).length;
    return `札 ${els.length} | 行 ${lines.join(',')} | 途中で折れた ${broken} | 〇✕ ${marks}`;
  });
  await m.screenshot({ path: `${OUT}/sort-answer-wall.png` });
  console.log(r);
  await b.close();
})();
