// 確認用: 解答者のスマホの上のモニター（?vcode=…&embed=1）に、選択肢の画像・問題の画像が出る
//   （2026-12-25 持ち主: 選択肢の画像が壊れた絵（?）になっていた。部屋には '@img:N' の参照で送るので、今の問題の分を取って戻す）
//   embed は今の問題と次の問題の画像だけを取る（全部は取らない）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const embed of [true]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 300 } });
    await ctx.addInitScript({ path: FAKEFB });
    // 部屋の中身を先に入れておく（モニターが開く前）
    await ctx.addInitScript(() => {
      const dot = (c) => { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const x = cv.getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 8, 8); return cv.toDataURL('image/png'); };
      window.addEventListener('DOMContentLoaded', () => {
        const qs = [0, 1, 2].map(i => ({ type: 'choice', q: 'Q' + i, c: ['', ''], cImg: [dot(`hsl(${i * 100},80%,50%)`), dot(`hsl(${i * 100 + 50},80%,50%)`)], correct: [0] }));
        const packed = window.App.SetImages.pack(qs);
        window.__reads = [];
        const db = window.__fakeDb;
        db.ref('rooms/R/config').set({ mode: 'normal' });
        db.ref('rooms/R/images').set(packed.images);
        db.ref('rooms/R/questions').set(packed.questions);
        db.ref('rooms/R/status').set({ step: 'answer', qIndex: 1 });
      });
    });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP + '?vcode=R' + (embed ? '&embed=1' : '')); await p.waitForTimeout(2500);
    const r = await p.evaluate(() => {
      const imgs = [...document.querySelectorAll('#viewer-main-view img')].filter(i => i.getClientRects().length);
      const bad = imgs.filter(i => !i.src.startsWith('data:image')).length;
      const loaded = window.App.Viewer && window.App.Viewer.questions ? window.App.Viewer.questions.map(q => (q.cImg || []).filter(v => String(v).startsWith('data:')).length).join('') : '?';
      return `画像${imgs.length}・壊れ${bad}・届いた${loaded}`;
    });
    out.push((embed ? 'embed: ' : 'モニター: ') + r);
    await ctx.close();
  }
  await b.close();
  console.log(out.join(' | '));
})();
