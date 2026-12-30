// 確認用: パネルの縦×横を減らして、書いたマスがはみ出す時は消すか確かめる。スマホの浮く表の各マスに「消す」（2026-12-30 持ち主「下の四つを消したい時どうすれば」）
//   出力の最後の1行がまとめ。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || 'x'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const shot = (pg, o) => (process.env.SHOTDIR ? pg.screenshot(o) : null);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  const L = ['1つ前は？', '1つ前は？', '漢字で書くと？', '漢字で書くと？', 'この人は？', '流れている曲は？', '？？？に入る言葉は？', '？？？に入る言葉は？', 'あと1つは？', 'あと1つは？'];
  const P = L.map((l, i) => ({ label: l, pq: '', answer: `答え${i + 1}` }));
  const Q = { type: 'multi_oral', q: '冒頭文インディアンポーカー', c: P.map(p => p.answer), correct: P.map(p => p.answer), panel: true, panelFront: 'a', panels: P, design: { gridRows: 5, gridCols: 2 } };
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType));
    await c.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="panel_quiz"]').click()); await c.waitForTimeout(400);
    await c.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await c.waitForTimeout(800);
    await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '＋ 問題作成', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
    await c.waitForTimeout(700);
    await c.evaluate((Q) => { window.App.Data.currentDesign = { ...(window.App.Data.currentDesign || {}), ...Q.design }; window.App.Creator.renderForm(Q.type, Q); }, Q); await c.waitForTimeout(900);
    await c.evaluate(() => { const g = document.querySelector('#creator-view .pbg-size'); g && g.scrollIntoView({ block: 'start' }); window.scrollBy(0, -40); });
    return { ctx, c };
  };
  const cells = (c) => c.evaluate(() => `マス=${document.querySelectorAll('#creator-view .pbg-num .pbg-cell').length} 書いた=${document.querySelectorAll('#creator-view .pbg-num .pbg-cell.has, #creator-view .pbg-num .pbg-cell.part').length} 縦=${document.querySelector('#pbg-rows')?.value}`);
  const setRows = (c, v) => c.evaluate((v) => { const i = document.querySelector('#pbg-rows'); i.value = String(v); i.dispatchEvent(new Event('change')); }, v);
  // 1. 縦を3に → 確かめ → やめる（元の5に戻る）
  {
    const { ctx, c } = await open();
    await shot(c, { path: `${OUT}/cut-0-board.png` });
    res.push('最初 ' + await cells(c));
    await setRows(c, 3); await c.waitForTimeout(500);
    const msg = await c.evaluate(() => document.querySelector('.qd-msg')?.textContent || 'なし');
    await shot(c, { path: `${OUT}/cut-1-ask.png` });
    res.push('確かめ ' + msg);
    await c.evaluate(() => document.querySelector('.qd-cancel').click()); await c.waitForTimeout(600);
    res.push('やめる ' + await cells(c));
    // 2. もう一度 → 消す
    await setRows(c, 3); await c.waitForTimeout(500);
    await c.evaluate(() => document.querySelector('.qd-ok').click()); await c.waitForTimeout(700);
    await shot(c, { path: `${OUT}/cut-2-done.png` });
    res.push('消す ' + await cells(c));
    res.push('保存 ' + await c.evaluate(() => { const q = { type: 'multi_oral' }; window.App.PanelBoard.fillData(q); return `${(q.panels || []).length}枚`; }));
    await ctx.close();
  }
  // 3. 浮く表のごみ箱: 縦5×横2のまま 10番を消す → 盤に残る（縦×横の中は空きのまま）、縦を自動にすると後ろの空きは外れる
  {
    const { ctx, c } = await open();
    await c.evaluate(() => { const rows = document.querySelectorAll('#pb-list .pb-row'); window.App.CreatorScript.popItem(rows[9]); }); await c.waitForTimeout(900);
    await c.evaluate(() => { const b = document.querySelectorAll('#cs-pop .csp-blk')[8]; b && b.scrollIntoView({ block: 'start' }); });
    await c.waitForTimeout(300);
    await shot(c, { path: `${OUT}/pop-0.png` });
    res.push('ごみ箱 ' + await c.evaluate(() => document.querySelectorAll('#cs-pop .csp-bdel').length));
    await c.evaluate(() => document.querySelectorAll('#cs-pop .csp-bdel')[9].click()); await c.waitForTimeout(500);
    res.push('確かめ2 ' + await c.evaluate(() => document.querySelector('.qd-msg')?.textContent || 'なし'));
    await c.evaluate(() => document.querySelector('.qd-ok').click()); await c.waitForTimeout(500);
    await shot(c, { path: `${OUT}/pop-1.png` });
    await c.evaluate(() => document.querySelector('#cs-pop .csp-done').click()); await c.waitForTimeout(700);
    res.push('10番を消す ' + await cells(c));
    await c.evaluate(() => { document.querySelector('#pbg-rows').value = ''; document.querySelector('#pbg-cols').value = ''; document.querySelector('#pbg-cols').dispatchEvent(new Event('change')); }); await c.waitForTimeout(600);
    await c.evaluate(() => { const rows = document.querySelectorAll('#pb-list .pb-row'); window.App.CreatorScript.popItem(rows[8]); }); await c.waitForTimeout(800);
    await c.evaluate(() => document.querySelectorAll('#cs-pop .csp-bdel')[8].click()); await c.waitForTimeout(500);
    await c.evaluate(() => document.querySelector('.qd-ok').click()); await c.waitForTimeout(500);
    await c.evaluate(() => document.querySelector('#cs-pop .csp-done').click()); await c.waitForTimeout(700);
    await shot(c, { path: `${OUT}/pop-2-auto.png` });
    res.push('自動で9番も ' + await cells(c));
    await ctx.close();
  }
  console.log(res.join('\n'));
  console.log('まとめ: ' + res.join(' | '));
  await b.close();
})();
