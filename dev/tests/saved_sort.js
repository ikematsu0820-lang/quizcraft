// 確認用: 保存したセットの「…」の「並び順」（新しい順・古い順・名前順・形式順）。選んだ物は覚えておく
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
// http で開く（python3 -m http.server 8765）— ファイルから開くと、覚えた並び順が開き直しでたまに消えて見えた
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const now = Date.now();
    window.__fakeDb.ref('saved_sets/S').set({
      k0: { title: 'いろは', createdAt: now - 2, questions: [{ type: 'sort', q: 'Q', c: ['a', 'b'], correct: 'ab' }] },
      k1: { title: 'あいう', createdAt: now - 1, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] },
      k2: { title: 'うえお', createdAt: now, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] },
    });
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  const names = () => p.evaluate(() => [...document.querySelectorAll('#dash-set-list .item-title')].map(e => e.textContent).join(','));
  // メニューが開ききる前に押すと空振りする — 選んだ名前が出るまでやり直す（たまに落ちていた 2026-12-19）
  const pick = async (label) => {
    for (let t = 0; t < 3; t++) {
      await p.click('#sv-bar .sv-more'); await p.waitForTimeout(450); await p.click('.im-row[data-f="sort"]'); await p.waitForTimeout(450);
      await p.evaluate((l) => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim().startsWith(l)).pop(); b && b.click(); }, label);
      await p.waitForTimeout(300);
      if (await p.evaluate((l) => window.App.Dashboard._sortName() === l, label)) break;
    }
  };
  const out = ['新しい順:' + await names()];
  for (const l of ['古い順', '名前順', '形式順']) { await pick(l); out.push(l + ':' + await names()); }
  await pick('名前順');
  await p.screenshot({ path: `${OUT}/saved-sort.png` });
  await p.reload(); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Dashboard.openSavedItems(); }); await p.waitForTimeout(1200);
  out.push('覚える:' + await p.evaluate(() => window.App.Dashboard._sortName()));
  console.log('並び順: ' + out.join(' | '));
  await b.close();
})();
