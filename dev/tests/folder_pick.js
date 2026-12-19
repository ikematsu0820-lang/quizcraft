// 確認用: 「フォルダに入れる」のシート — 今あるフォルダは左揃えの行（件数つき）、新しいフォルダは控えめ、やめるは一段下（2026-12-19 持ち主）
//   写真は dev/tests/out/folder-pick.png（スマホ）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    const D = window.App.Dashboard;
    D.setsData = [{ key: 'a', folder: '【検証】形式別テスト 2026-12-19' }, { key: 'b', folder: '【検証】形式別テスト 2026-12-19' }, { key: 'c', folder: '年末クイズ用' }, { key: 'k' }];
    D.itemCache = { k: { title: '【コピー】お試し：連想クイズ' } };
    D.runFilter = () => {};
    window.__pick = D.pickFolder('k');
  });
  await p.waitForTimeout(400);
  const rows = await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].map(x => `${x.className.replace('qd-btn ', '')}:${x.innerText.replace(/\s+/g, ' ').trim()}`).join(' / '));
  const head = await p.evaluate(() => `${document.querySelector('.qd-ov .qd-title')?.textContent} | ${document.querySelector('.qd-ov .qd-msg')?.textContent}`);
  await p.screenshot({ path: path.join(OUT, 'folder-pick.png') });
  console.log(`見出し: ${head} || ${rows}`);
  await b.close();
})();
