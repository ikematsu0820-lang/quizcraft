// 確認用: 解答者の画面で、早押しに正解した後の「正解です！」の位置（お試しの解答者の枠を全画面に広げて撮る）。http で開く
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(700);
  // スマホの一問一答は「台本のように書く」画面（creator_script.js）で書く。お試しは書いている問題で
  await p.evaluate(() => window.App.CreatorScript.openNew()); await p.waitForTimeout(400);
  await p.fill('#cs-screen .cs-q', '2026年クイズ用');
  await p.fill('#cs-screen .cs-a', 'あ');
  await p.evaluate(() => window.App.CreatorScript.prepPreview());
  await p.evaluate(() => window.App.Trial.open()); await p.waitForTimeout(2500);
  const press = (i = 0) => p.evaluate((i) => document.querySelectorAll('#trial-ov .tr-b')[i]?.click(), i);
  await press(); await p.waitForTimeout(1500); await press(); await p.waitForTimeout(1200);
  const pf = p.frames().find(f => /autoName/.test(f.url()));
  await pf.evaluate(() => document.getElementById('player-buzz-btn')?.click());
  await p.waitForTimeout(1200);
  await press(0); await p.waitForTimeout(1800);
  await p.evaluate(() => { const f = document.querySelector('#trial-ov .tr-f-pl'); f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;z-index:99999;border:0;transform:none'; });
  await p.waitForTimeout(800);
  console.log(await pf.evaluate(() => { const w = document.getElementById('player-wait-msg'); const r = w.getBoundingClientRect(); return JSON.stringify({ y: Math.round(r.y), h: Math.round(r.height), vh: innerHeight, cls: document.getElementById('player-game-view').className, gv: getComputedStyle(document.getElementById('player-game-view')).display + ' ' + getComputedStyle(document.getElementById('player-game-view')).justifyContent + ' pb=' + getComputedStyle(document.getElementById('player-game-view')).paddingBottom, buzzHidden: document.getElementById('player-buzz-area').className, mt: getComputedStyle(w).marginTop, pos: getComputedStyle(w).position }); }));
  await p.screenshot({ path: `${OUT}/player-correct.png` });
  await b.close();
})();
