// 写真の多いセットに問題を足して保存 — 写真を送り直さず、保存先の中身は正しく増える（2026-12-26）
//   前は保存のたびに丸ごと送り、写真で600KBほどのセットは遅い回線で数分かかって終わらないように見えた
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  // 写真つきの7問（選択肢の写真 60KB×2）を保存先に置く。フォルダの印も付けておく（消えないこと）
  await p.evaluate(() => {
    const photo = (n, c) => 'data:image/jpeg;base64,' + c.repeat(n);
    // 保存先では写真は images にまとめ、問題には '@img:N' の参照を置く（variety_frame.js の SetImages.pack と同じ形）
    const qs = [], images = [];
    for (let i = 0; i < 7; i++) { images.push(photo(60000, 'a' + i), photo(60000, 'b' + i)); qs.push({ type: 'choice', q: '写真' + i, c: ['A' + i, 'B' + i], correct: [0], cImg: ['@img:' + (2 * i), '@img:' + (2 * i + 1)] }); }
    window.__fakeDb.ref('saved_sets/S/big').set({ title: '大きいセット', folder: 'F', createdAt: 1, questions: qs, images, config: { mode: 'normal' }, formType: 'choice' });
    window.App.State.currentShowId = 'S';
    window.__fakeDbLog = []; // update() に渡ったパスと大きさ（fakefb.js が記録する）
  });
  await p.evaluate(() => window.App.Dashboard.ensureSet ? window.App.Dashboard.ensureSet('big') : null);
  await p.evaluate(() => { const d = JSON.parse(JSON.stringify(window.__fakeDb._get('saved_sets/S/big'))); window.App.Ui.showView(window.App.Ui.views.creator); window.App.Creator.loadSet('big', d); });
  await p.waitForTimeout(800);
  // 文字の問題を3問足す（データに直接足す — 入力の画面は別の試験で見ている）
  await p.evaluate(() => { for (let i = 0; i < 3; i++) window.App.Data.createdQuestions.push({ type: 'choice', q: '足した' + i, c: ['X', 'Y'], correct: [1] }); });
  await p.evaluate(() => window.App.Creator.save()); await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const s = window.__fakeDb._get('saved_sets/S/big');
    const qs = Array.isArray(s.questions) ? s.questions : Object.values(s.questions);
    const setSend = window.__fakeDbLog.filter(x => x.path === 'saved_sets/S/big');
    const imgs = Array.isArray(s.images) ? s.images : Object.values(s.images || {}); const ref = qs[6].cImg && qs[6].cImg[1]; const idx = window.App.SetImages.refIndex(ref);
    return { n: qs.length, last: qs[qs.length - 1].q, photoKept: idx >= 0 && imgs[idx] && imgs[idx].length > 100000 && imgs[idx].startsWith('data:image/jpeg;base64,b6'), nImages: imgs.length, folder: s.folder, sentKB: setSend.map(x => Math.round(x.size / 1024)), keys: setSend.map(x => x.keys.filter(k => /cImg|images/.test(k)).length) };
  });
  // 何も変えずにもう一度保存 — ほとんど何も送らない
  await p.evaluate(() => { window.__fakeDbLog = []; return window.App.Creator.save(); }); await p.waitForTimeout(1200);
  r.again = await p.evaluate(() => window.__fakeDbLog.filter(x => x.path === 'saved_sets/S/big').map(x => x.keys.join(',')));
  console.log(JSON.stringify(r));
  const pass = r.again.length === 1 && r.again[0] === 'updatedAt' && r.n === 10 && r.last === '足した2' && r.photoKept && r.folder === 'F' && r.sentKB.length === 1 && r.sentKB[0] < 60 && r.keys[0] === 0;
  console.log(pass ? 'big save ok' : 'big save NG');
  await p.screenshot({ path: `${OUT}/save-big-set.png` });
  await b.close();
})();
