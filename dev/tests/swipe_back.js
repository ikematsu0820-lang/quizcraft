// 確認用: スマホの入力画面を右へスワイプして一覧へ戻る（一問一答・選択式）。短いスワイプは元に戻る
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
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  // x0 から x1 まで、steps 回に分けて指を動かす。mid で途中の画面を撮る
  const swipe = async (x0, x1, y, { steps = 12, wait = 16, mid } = {}) => {
    await touch('touchStart', x0, y);
    for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + (x1 - x0) * i / steps, y); await p.waitForTimeout(wait); if (mid && i === Math.round(steps / 2)) await p.screenshot({ path: mid }); }
    await touch('touchEnd'); await p.waitForTimeout(450);
  };
  const open = (sel) => p.evaluate((s) => document.querySelector(s).classList.contains('open'), sel);

  for (const type of ['free', 'choice']) {
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'U1'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(300);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go').click()); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#cs-screen .cs-new').click()); await p.waitForTimeout(600);
    const inEdit = type === 'free' ? () => open('#cs-screen .cs-epage') : () => p.evaluate(() => window.App.CreatorMobile.screen === 'edit');
    console.log(type, 'edit open:', await inEdit());
    await swipe(120, 170, 500); // 短い → 戻らない
    console.log(type, 'after short swipe, still edit:', await inEdit());
    await swipe(60, 330, 500, { mid: `${OUT}/swipe-${type}-mid.png` }); // 長い → 一覧へ
    console.log(type, 'after long swipe, edit:', await inEdit(), '| list visible:', await p.evaluate(() => !!document.querySelector('#cs-screen .cs-new') && getComputedStyle(document.querySelector('#cs-screen')).display !== 'none'));
    await p.screenshot({ path: `${OUT}/swipe-${type}-after.png` });
  }
  await b.close();
})();
