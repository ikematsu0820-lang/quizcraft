// 確認用: スマホの作る画面のゲーム形式（カードのドボン・カウントアップ、パネルの陣取り・ジャンル選択）で、
//   マスを押すとその1枚の中身だけ浮き上がって書ける（連想・択一と同じ 2026-12-25 持ち主）。完了で行に戻り、マスにも出る。
//   画面を開いただけでは浮かない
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
  const pop = (p) => p.evaluate(() => { const o = document.getElementById('cs-pop'); return o ? `${o.querySelector('.csp-head b').textContent}${o.querySelector('.csp-sec').textContent}（${[...o.querySelectorAll('.csp-f > span')].map(x => x.textContent).join('・')}）` : 'なし'; });
  const fill = (p, vals) => p.evaluate((vals) => { const o = document.getElementById('cs-pop'); o.querySelectorAll('[data-k]').forEach((el, k) => { if (vals[k] !== undefined) el.value = vals[k]; }); o.querySelector('.csp-done').click(); }, vals).then(() => p.waitForTimeout(500));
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
  out.push('開いた時:' + await pop(p));
  await p.locator('#cg-wrap .pbg-cell').nth(1).tap(); await p.waitForTimeout(600);
  out.push('ドボン:' + await pop(p));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-dobon.png') });
  await fill(p, ['すいか']);
  out.push('マス:' + await cellText(p, '#cg-wrap .pbg-cell', 1));
  await tab(p, 'カウントアップ');
  await p.evaluate(() => document.getElementById('cs-pop') && document.getElementById('cs-pop')._close()); await p.waitForTimeout(300);
  await p.locator('#cg-wrap .pbg-cell').nth(2).tap(); await p.waitForTimeout(600);
  out.push('カウントアップ:' + await pop(p));
  await fill(p, ['ラーメン', '7']);
  out.push('マス:' + await cellText(p, '#cg-wrap .pbg-cell', 2));
  await p.context().close();

  // パネル: 陣取り → ジャンル選択
  p = await go('panel_quiz');
  out.push('パネル開いた時:' + await pop(p));
  await p.locator('.pbg-num .pbg-cell').nth(6).tap(); await p.waitForTimeout(600);
  out.push('陣取り:' + await pop(p));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-panel.png') });
  await fill(p, ['果物', 'りんご']);
  out.push('マス:' + await cellText(p, '.pbg-num .pbg-cell', 6));
  // 盤の下の行を押しても同じ1枚が浮く
  await p.locator('.pb-row.pbg-sel .pb-answer').tap(); await p.waitForTimeout(600);
  out.push('行:' + await pop(p) + '「' + await p.evaluate(() => document.activeElement.value) + '」');
  await p.evaluate(() => document.getElementById('cs-pop')._close()); await p.waitForTimeout(300);
  await tab(p, 'ジャンル選択');
  await p.evaluate(() => document.getElementById('cs-pop') && document.getElementById('cs-pop')._close()); await p.waitForTimeout(300);
  const gc = p.locator('.pbg-board .pbg-cell[data-i]');
  out.push('ジャンルのマス:' + (await gc.count() > 0));
  if (await gc.count()) {
    await gc.nth(1).tap(); await p.waitForTimeout(600);
    out.push('ジャンル:' + (await pop(p)).replace(/パネル.*?（/, 'パネル（'));
    await fill(p, ['水の化学式は？', 'H2O']);
    out.push('マス:' + await p.evaluate(() => document.querySelector('.pbg-board .pbg-cell.on').innerText.replace(/\s+/g, '')));
  }
  await p.context().close();
  await b.close();
  console.log(out.join(' | '));
})();
