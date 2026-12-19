// 確認用: 数字予想の正解発表（モニター）— 正解の数・近い順の答えと差・ピタリ賞（2026-12-19 持ち主の通し試し）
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
  const Q = { type: 'free_written', q: '富士山の高さは？（m）', correct: ['3776'] };
  await m.evaluate((Q) => {
    [['赤井', '3776'], ['青木', '3800'], ['黄田', '3500'], ['緑川', '4000'], ['白石', '3700'], ['黒沢', '']].forEach(([n, a], i) => window.__fakeDb.ref(`rooms/R/players/p${i}`).set({ name: n, periodScore: 0, lastAnswer: a }));
    const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'normal', nearPin: true }; V.questions = [Q]; V.roomId = 'R';
    V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_correct', qIndex: 0 });
  }, Q);
  await m.waitForTimeout(1500);
  const r = await m.evaluate(() => {
    const head = (document.querySelector('.vn-head b') || {}).textContent;
    const rows = [...document.querySelectorAll('.vn-row')].map(e => [...e.children].map(c => c.textContent.trim()).join(' '));
    return `正解 ${head} | ${document.querySelector('.vn-pin') ? 'ピタリ賞あり' : 'なし'} | ${rows.join(' / ')}`;
  });
  await m.screenshot({ path: `${OUT}/near-reveal.png` });
  console.log(r);
  await b.close();
})();
