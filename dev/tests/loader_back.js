// 確認用: リハーサルで同じ部屋のまま次のセットを選ぶ画面 — 左上の「セット一覧」で前の画面へ戻る（部屋はそのまま 2026-12-26 持ち主）
//   写真は dev/tests/out/loader-back.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.State.reuseRoomId = 'TEST-6880'; window.App._showTestNavBar('TEST-6880', 2); window.App.Studio.open(); });
  await p.waitForTimeout(1500);
  const vis = () => p.evaluate(() => { const b = document.getElementById('host-close-studio-btn-simple'); return b.offsetParent ? b.textContent : '出ない'; });
  const out = ['選ぶ画面: ' + await vis()];
  await p.screenshot({ path: `${OUT}/loader-back.png` });
  await p.click('#host-close-studio-btn-simple'); await p.waitForTimeout(800);
  out.push('押した後: ' + await p.evaluate(() => [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id).join() + ' 部屋=' + window.App.State.reuseRoomId));
  // 出題中（選ぶ画面でない時）は、リハーサルの上の帯は今まで通り出さない
  await p.evaluate(() => { window.App.Ui.showView(window.App.Ui.views.hostControl); document.getElementById('studio-loader-ui').classList.add('hidden'); });
  out.push('出題中: ' + await vis());
  console.log(out.join(' | '));
  await b.close();
})();
