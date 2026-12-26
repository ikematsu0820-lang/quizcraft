// 確認用: パネルの盤面のマスを長押しして動かすと、中身を入れ替える（2026-12-18）
//   スマホ（指で長押し → 動かす）はジャンル選択モード、PC（押したまま動かす）は陣取りモードで
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, mob) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await c.click('#select-type-view .type-select-card[data-type="panel_quiz"]'); await c.waitForTimeout(800);
    await c.evaluate(() => [...document.querySelectorAll('button')].find(b => ['問題作成', '盤面を作る'].includes(b.textContent.trim()))?.click()); await c.waitForTimeout(600);
    return c;
  };
  // 盤面を画面の真ん中に寄せてから、マスの位置を測る（測るたびに動かさない）
  const show = (c, sel) => c.evaluate((sel) => document.querySelector(sel).scrollIntoView({ block: 'center' }), sel);
  const center = (c, sel) => c.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);

  // スマホ: ジャンル選択モード。1列目の10点に書いて、2列目の30点へ長押しで動かす
  const p = await open(390, 844, true);
  await p.evaluate(() => (document.querySelector('#pb-step-seg [data-q="1"]')?.click(), document.querySelector('[data-style="board"]')?.click())); await p.waitForTimeout(600);
  await p.evaluate(() => { const r = document.querySelector('#pbq-board .pbq-genre .pbq-item'); r.querySelector('.pbq-q').value = '反省ビジネスの守銭奴が'; r.querySelector('.pbq-a').value = '良ちゃん'; r.querySelector('.pbq-a').dispatchEvent(new Event('input', { bubbles: true })); });
  await p.waitForTimeout(300);
  await show(p, '.pbg-board'); await p.waitForTimeout(200);
  const a = await center(p, '.pbg-cell[data-g="0"][data-i="0"]');
  const z = await center(p, '.pbg-cell[data-g="1"][data-i="2"]');
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: pt.x, y: pt.y }] : [] });
  await touch('touchStart', a); await p.waitForTimeout(500);
  for (let k = 1; k <= 6; k++) { await touch('touchMove', { x: a.x + (z.x - a.x) * k / 6, y: a.y + (z.y - a.y) * k / 6 }); await p.waitForTimeout(40); }
  await p.screenshot({ path: `${OUT}/panel-drag-phone.png` });
  await touch('touchEnd'); await p.waitForTimeout(500);
  const board = await p.evaluate(() => App.PanelBoard.readBoard().map(x => `${x.label}/${x.pts}/${x.answer}`).join(','));
  const sel = await p.evaluate(() => `${App.PanelBoard._bSel.g}-${App.PanelBoard._bSel.i}`);
  // 短いタップはふつうにマスを選ぶ（動かさない）
  const t = await center(p, '.pbg-cell[data-g="2"][data-i="1"]');
  await p.touchscreen.tap(t.x, t.y); await p.waitForTimeout(400);
  const tapSel = await p.evaluate(() => `${App.PanelBoard._bSel.g}-${App.PanelBoard._bSel.i}`);
  console.log(`スマホ: ${board} | 選択 ${sel} | タップ ${tapSel}`);

  // PC: 陣取りモード。1番に書いて、7番へ押したまま動かす
  const q = await open(1440, 900, false);
  await q.evaluate(() => { const r = document.getElementById('pbg-rows'), c = document.getElementById('pbg-cols'); r.value = 5; c.value = 5; c.dispatchEvent(new Event('change')); }); await q.waitForTimeout(400); // 盤の大きさは最初は自動（2026-12-26 はさみなしで始める）— ここは5×5で
  await q.evaluate(() => { const r = document.querySelector('#pb-list .pb-row'); r.querySelector('.pb-answer').value = 'まぐろ'; r.querySelector('.pb-answer').dispatchEvent(new Event('input', { bubbles: true })); });
  await q.waitForTimeout(300);
  await show(q, '.pbg-num'); await q.waitForTimeout(200);
  const s1 = await center(q, '.pbg-num .pbg-cell[data-k="0"]');
  const s7 = await center(q, '.pbg-num .pbg-cell[data-k="6"]');
  await q.mouse.move(s1.x, s1.y); await q.mouse.down();
  await q.mouse.move(s7.x, s7.y, { steps: 8 }); await q.mouse.up(); await q.waitForTimeout(400);
  const pcs = await q.evaluate(() => App.PanelBoard.readPanels().map(x => x.answer || '_').join(','));
  console.log(`PC: ${pcs}`);
  await q.screenshot({ path: `${OUT}/panel-drag-pc.png` });
  await b.close();
})();
