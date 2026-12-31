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
  // 浮いた表: 全部の枚数・今の1枚の番号と欄・書く所が今の1枚か
  const pop = (p) => p.evaluate(() => { const o = document.getElementById('cs-pop'); if (!o) return 'なし'; const b = o.querySelector('.csp-blk.on'); const a = document.activeElement; return `${o.querySelector('.csp-head b').textContent}${o.querySelectorAll('.csp-blk').length}枚・${b.querySelector('.csp-bno').textContent}（${[...b.querySelectorAll('.csp-f > span')].map(x => x.textContent).join('・')}）${a && b.contains(a) ? '・ここに書く' : ''}`; });
  // 今の1枚を書き、改行で次の1枚へ進んで書いて閉じる
  const fill = (p, vals, next) => p.evaluate(([vals, next]) => {
    const o = document.getElementById('cs-pop');
    const b = o.querySelector('.csp-blk.on');
    b.querySelectorAll('[data-k]').forEach((el, k) => { if (vals[k] !== undefined) { if (el.type === 'checkbox') el.checked = vals[k]; else el.value = vals[k]; } });
    if (next) {
      const ts = [...b.querySelectorAll('textarea, input[type=number]')];
      ts[ts.length - 1].focus();
      ts[ts.length - 1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      const a = document.activeElement; a.value = next;
    }
    o.querySelector('.csp-done').click();
  }, [vals, next || '']).then(() => p.waitForTimeout(500));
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
  // ドボンの印も浮いた表で付ける
  await fill(p, ['すいか', true], 'めろん');
  out.push('マス:' + await cellText(p, '#cg-wrap .pbg-cell', 1) + (await p.evaluate(() => document.querySelectorAll('#cg-wrap .pbg-cell')[1].classList.contains('cg-bad')) ? '・ドボン' : '') + '・次:' + await cellText(p, '#cg-wrap .pbg-cell', 2));
  out.push('下の欄:' + await p.evaluate(() => [...document.querySelectorAll('#creator-choices-list .choice-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  await tab(p, 'カウントアップ');
  await p.evaluate(() => document.getElementById('cs-pop') && document.getElementById('cs-pop')._close()); await p.waitForTimeout(300);
  await p.locator('#cg-wrap .pbg-cell').nth(2).tap(); await p.waitForTimeout(600);
  out.push('カウントアップ:' + await pop(p));
  await fill(p, ['ラーメン', '7']);
  out.push('マス:' + await cellText(p, '#cg-wrap .pbg-cell', 2));
  await p.context().close();

  // パネル: 陣取り → ジャンル選択
  p = await go('panel_quiz');
  out.push('パネル開いた時:' + await pop(p) + '・下の欄' + await p.evaluate(() => [...document.querySelectorAll('.pb-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-panel0.png') });
  await p.evaluate(() => { const r = document.getElementById('pbg-rows'), c = document.getElementById('pbg-cols'); r.value = 5; c.value = 5; c.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500); // 盤の大きさは最初は自動（2026-12-26）— ここは5×5で
  await p.locator('.pbg-num .pbg-cell').nth(6).tap(); await p.waitForTimeout(600);
  // マス目は浮いた表ではなく、盤のままマスの上に書く（panel_cell.js 2026-12-31）。書き方は panel_cell.js の試験で見る
  out.push('陣取り:' + await pop(p) + '・' + await p.evaluate(() => { const o = document.getElementById('pc-ov'); return `マスの上 ${o.querySelector('.pc-head').textContent.replace(/\s+/g, '').replace('改行完了', '')}（${[...o.querySelectorAll('.pc-faces button')].map(x => x.textContent).join('・')}）${document.activeElement.matches('#pc-ov textarea.on') ? '・ここに書く' : ''}`; }));
  if (SHOT) await p.screenshot({ path: SHOT.replace('.png', '-panel.png') });
  await p.keyboard.type('果物'); await p.keyboard.press('Enter'); await p.keyboard.type('野菜'); await p.waitForTimeout(100);
  await p.locator('.pc-done').tap(); await p.waitForTimeout(400);
  out.push('マス:' + await cellText(p, '.pbg-num .pbg-cell', 6) + '・次:' + await cellText(p, '.pbg-num .pbg-cell', 7));
  // 盤の下の欄は出さない（浮いた表に同じ中身が出る）
  out.push('下の欄:' + await p.evaluate(() => [...document.querySelectorAll('.pb-row')].some(r => r.offsetParent) ? '見える' : '出ない'));
  await tab(p, 'ジャンル×点');
  await p.evaluate(() => document.getElementById('cs-pop') && document.getElementById('cs-pop')._close()); await p.waitForTimeout(300);
  const gc = p.locator('.pbg-board .pbg-cell[data-i]');
  out.push('ジャンルのマス:' + (await gc.count() > 0));
  if (await gc.count()) {
    await gc.nth(1).tap(); await p.waitForTimeout(600);
    out.push('ジャンル:' + await pop(p));
    await fill(p, ['水の化学式は？', 'H2O']);
    out.push('マス:' + await p.evaluate(() => document.querySelector('.pbg-board .pbg-cell.on').innerText.replace(/\s+/g, '')));
  }
  await p.context().close();
  await b.close();
  console.log(out.join(' | '));
})();
