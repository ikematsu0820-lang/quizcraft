// 確認用: モニターの文字の大きさ — 文字の大きさを決めていない時、下が空かないところまで問題と選択肢を大きく（viewer.js growToFill。2026-12-19 持ち主の通し試し）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const QS = {
  '2択': { type: 'choice', q: 'パンダの尻尾の色は？', c: ['白', '黒'], correct: 0 },
  '4択': { type: 'choice', q: '日本で一番高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: 0 },
  'カード8枚': { type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '中野区'], correct: [2, 5] },
  '大きさ指定': { type: 'choice', q: '日本で一番高い山は？', c: ['富士山', '北岳'], correct: 0, design: { cFontSize: '5vh' } },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await m.route(/gstatic|googleapis|jsdelivr|qc\.test/, r => r.abort());
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.goto(APP); await m.waitForTimeout(800);
  const out = [];
  for (const [k, Q] of Object.entries(QS)) {
    await m.evaluate((Q) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: Q.mode || 'normal' }; V.questions = [Q]; V.roomId = 'R';
      V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'answering', qIndex: 0 }); }, Q);
    await m.waitForTimeout(1200);
    if (k === 'カード8枚') await m.screenshot({ path: `${OUT}/monitor-grow-card.png` });
    out.push(`${k} ` + await m.evaluate(() => {
      const box = document.getElementById('viewer-main-text');
      const it = [...box.querySelectorAll('.c-area > .choice-item')];
      const cut = it.filter(e => e.scrollHeight > e.clientHeight + 1 || e.getBoundingClientRect().bottom > box.getBoundingClientRect().bottom + 1).length;
      return `${box.dataset.grow || '-'}倍 切れ${cut}`;
    }));
  }
  console.log(out.join(' | '));
  await b.close();
})();
