// 確認用: スマホの作る画面のゲーム形式（カードのドボン・カウントアップ、パネルの陣取り・ジャンル選択）で、
//   マスを押すと盤のままマスの上に書ける（panel_cell.js 2026-12-31 持ち主「カードなどもそろえて」）。完了でマスにも出る。
//   画面を開いただけでは出ない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const SHOT = process.env.SHOT || '';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const go = async (t) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); }); await p.waitForTimeout(300);
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(900);
    await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); x && x.click(); }); await p.waitForTimeout(1500);
    return p;
  };
  // マスの上に書く画面（panel_cell.js）: 上の番号と枚数・書く面・書く所が盤の上か
  const pop = (p) => p.evaluate(() => { const o = document.querySelector('#pc-ov:not(.sh-out)'); if (!o) return document.getElementById('cs-pop') ? '浮いた表' : 'なし'; return `${o.querySelector('.pc-head').textContent.replace(/\s+/g, '').replace(/(改行)?完了/, '')}（${[...o.querySelectorAll('.pc-faces button')].map(x => x.textContent).join('・')}）${document.activeElement.matches('#pc-ov textarea.on') ? '・ここに書く' : ''}`; });
  const done = async (p) => { await p.locator('.pc-done').tap(); await p.waitForTimeout(500); };
  const tab = async (p, name) => {
    await p.evaluate((name) => { const x = [...document.querySelectorAll('.seg-ctl button, [role=radio]')].find(x => x.offsetParent && x.textContent.trim() === name); x && x.click(); }, name);
    await p.waitForTimeout(600);
    // 書いた中身がある時の確かめは、進む方を押す
    const msg = await p.evaluate(() => { const d = document.querySelector('.qd-ov'); if (!d) return ''; const t = d.innerText.replace(/\s+/g, ' '); const bs = [...d.querySelectorAll('button')]; (bs.find(x => !/やめる|キャンセル|戻る/.test(x.textContent)) || bs[0]).click(); return t; });
    if (msg) console.error('確かめ:', msg);
    await p.waitForTimeout(1500);
  };
  const cellText = (p, sel, k) => p.evaluate(([sel, k]) => (document.querySelectorAll(sel)[k] || {}).innerText.replace(/\s+/g, ''), [sel, k]);
  const out = [];

  // カード: ドボン → カウントアップ
  let p = await go('card_game');
  out.push('開いた時:' + await pop(p) + '・下の欄' + await p.evaluate(() => [...document.querySelectorAll('#creator-choices-list .choice-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-card0.png') });
  await p.locator('#cg-wrap .pbg-cell').nth(1).tap(); await p.waitForTimeout(600);
  out.push('ドボン:' + await pop(p));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-dobon.png') });
  // 「次へ」で次のカードへ。印は「ドボン」の面でカードを押す
  await p.keyboard.type('すいか'); await p.keyboard.press('Enter'); await p.keyboard.type('めろん');
  await p.locator('.pc-faces button').nth(1).tap(); await p.locator('.pc-cells button').nth(1).tap(); await done(p);
  out.push('マス:' + await cellText(p, '#cg-wrap .pbg-cell', 1) + (await p.evaluate(() => document.querySelectorAll('#cg-wrap .pbg-cell')[1].classList.contains('cg-bad')) ? '・ドボン' : '') + '・次:' + await cellText(p, '#cg-wrap .pbg-cell', 2));
  out.push('下の欄:' + await p.evaluate(() => [...document.querySelectorAll('#creator-choices-list .choice-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  await tab(p, 'カウントアップ');
  await p.locator('#cg-wrap .pbg-cell').nth(2).tap(); await p.waitForTimeout(600);
  out.push('カウントアップ:' + await pop(p));
  await p.keyboard.type('ラーメン');
  await p.locator('.pc-faces button').nth(1).tap(); await p.waitForTimeout(600);
  await p.locator('#np-ov .np-k[data-k="7"]').tap(); await p.locator('#np-ov .np-ok').tap(); await p.waitForTimeout(600);
  await p.evaluate(() => App.NumPad.close(false)); await p.waitForTimeout(300); await done(p);
  out.push('マス:' + await cellText(p, '#cg-wrap .pbg-cell', 2));
  await p.context().close();

  // パネル: 陣取り → ジャンル選択
  p = await go('panel_quiz');
  out.push('パネル開いた時:' + await pop(p) + '・下の欄' + await p.evaluate(() => [...document.querySelectorAll('.pb-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-panel0.png') });
  await p.evaluate(() => { const r = document.getElementById('pbg-rows'), c = document.getElementById('pbg-cols'); r.value = 5; c.value = 5; c.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500); // 盤の大きさは最初は自動（2026-12-26）— ここは5×5で
  await p.locator('.pbg-num .pbg-cell').nth(6).tap(); await p.waitForTimeout(600);
  out.push('陣取り:' + await pop(p));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-panel.png') });
  await p.keyboard.type('果物'); await p.keyboard.press('Enter'); await p.keyboard.type('野菜'); await p.waitForTimeout(100);
  await p.locator('.pc-done').tap(); await p.waitForTimeout(400);
  out.push('マス:' + await cellText(p, '.pbg-num .pbg-cell', 6) + '・次:' + await cellText(p, '.pbg-num .pbg-cell', 7));
  // 盤の下の欄は出さない
  out.push('下の欄:' + await p.evaluate(() => [...document.querySelectorAll('.pb-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  await tab(p, 'ジャンル×点');
  const gc = p.locator('.pbg-board .pbg-cell[data-i]');
  out.push('ジャンルのマス:' + (await gc.count() > 0));
  if (await gc.count()) {
    await gc.nth(1).tap(); await p.waitForTimeout(600);
    out.push('ジャンル:' + await pop(p));
    await p.keyboard.type('水の化学式は？'); await p.locator('.pc-faces button').nth(1).tap(); await p.keyboard.type('H2O'); await done(p);
    out.push('マス:' + await p.evaluate(() => document.querySelector('.pbg-board .pbg-cell.on').innerText.replace(/\s+/g, '')));
  }
  await p.context().close();
  await b.close();
  console.log(out.join(' | '));
})();
