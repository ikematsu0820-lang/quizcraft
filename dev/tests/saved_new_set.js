// 確認用: 保存したセットの一覧の一番上に「問題を作る」— 押すと形式を選ぶ画面へ（メニューに戻らずに作りに行ける 2026-12-29 持ち主）
//   セットが無い時・フォルダの中でも出る。同じ部屋で次のセットを選んでいる間は出さない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const [w, h, mob] of [[390, 844, true], [1280, 800, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1'); });
    const look = () => p.evaluate(() => {
      const b = document.getElementById('dash-new-set');
      const area = document.querySelector('#saved-items-view .dashboard-list-area');
      return !b || b.hidden || !b.offsetParent ? '出ない' : (area.firstElementChild === b ? '一番上' : '上でない') + '「' + b.textContent.trim() + '」';
    });
    // セットが無い時
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1000);
    const empty = await look();
    // セットとフォルダがある時
    await p.evaluate(() => {
      const mk = (t, f) => { const set = { title: t, createdAt: Date.now(), config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'どっち', c: ['出前', 'コンビニ'], correct: [1] }], ...(f ? { folder: f } : {}) };
        const k = window.__fakeDb.ref('saved_sets/S').push().key; window.__fakeDb.ref('saved_sets/S/' + k).set(set); window.__fakeDb.ref('saved_sets_meta/S/' + k).set(window.App.Dashboard.buildSetMeta(set)); };
      mk('2択A'); mk('2択B', '年末');
    });
    await p.evaluate(() => window.App.Dashboard.enter()); await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
    const some = await look();
    await p.screenshot({ path: path.join(__dirname, 'out', `saved-new-set-${w}.png`) });
    await p.evaluate(() => { window.App.Dashboard._folder = '年末'; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(300);
    const inFolder = await look();
    await p.evaluate(() => { window.App.Dashboard._folder = null; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(300);
    await p.click('#dash-new-set'); await p.waitForTimeout(900);
    const to = await p.evaluate(() => [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id).join());
    // 同じ部屋で次のセットを選んでいる間
    await p.evaluate(() => { window.App.State.reuseRoomId = 'TEST-1111'; window.App.Dashboard.openSavedItems(); }); await p.waitForTimeout(1000);
    const reuse = await look();
    out.push(`${w}: 空=${empty} あり=${some} フォルダ=${inFolder} 押した後=${to} 同じ部屋=${reuse}`);
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
