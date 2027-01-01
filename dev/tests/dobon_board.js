// 確認用: ドボンは、作る画面の最初のマスのまま選ぶ（2027-01-01 持ち主「中入ってドボン選ぶくらいなら、最初の画面でドボン選択できるように」）
//   1. 「カード」では押すと書く画面、「ドボン」では押すと印だけ（書く画面は開かない）。切り替えても・枚数が2けたになっても、マスも名前も動かない
//   2. 最初の画面と書く画面のマスが同じ（番号・字・印・字の場所・色・大きさ）。カード2つと1対1
//   3. 前に作ったセットのドボンは、開いただけでは変わらず、直して保存しても付けた通り
//   4. PCは今までどおり、行の右の四角で選ぶ
//   SHOT=フォルダ で写真も撮る
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const SHOT = process.env.SHOT || ''; if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = [];
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad.push(`${name}: ${g} ／ ほしい ${w}`); };
const open = async (b, w, h, type) => {
  const phone = w < 768;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 2 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(8000); p.on('pageerror', e => console.log('ERR', w, type, e.message));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); });
  await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), type); await p.waitForTimeout(700);
  if (phone) { await p.evaluate(() => { if (App.CreatorMobile.screen !== 'edit') App.CreatorMobile.showEdit(null); const o = document.querySelector('#cs-pop .csp-done'); if (o) o.click(); document.activeElement.blur(); }); await p.waitForTimeout(700); }
  return p;
};
const shot = (p, n) => SHOT ? p.screenshot({ path: path.join(SHOT, `${n}.png`) }) : null;
const tap = async (p, sel, n = 0) => { await p.locator(sel).nth(n).tap(); await p.waitForTimeout(120); };
const CELL = '#creator-view .pbg-num:not(.ig-grid) .pbg-cell';
// マス1つ分: 中身と、マスの真ん中から見た字の場所・左上から見た番号の場所・色と字の大きさ
const look = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map(c => {
  const R = c.getBoundingClientRect(), s = c.querySelector('span'), i = c.querySelector('i'), n = c.querySelector('b'), B = n.getBoundingClientRect();
  const g = s.querySelector('img'), T = (g || s).getBoundingClientRect(), C = (e, ...k) => k.map(x => getComputedStyle(e)[x]).join(' ');
  return { no: n.textContent, text: s.textContent, img: !!g, under: i ? i.textContent : '', bad: c.matches('.bad, .cg-bad'),
    noAt: [B.x - R.x, B.y - R.y].map(Math.round), noLook: C(n, 'fontSize', 'color', 'fontWeight'),
    at: s.textContent || g ? [T.x + T.width / 2 - R.x - R.width / 2, T.y + T.height / 2 - R.y - R.height / 2].map(Math.round) : null,
    look: C(c, 'backgroundColor', 'color') + ' ' + C(s, 'fontSize'), cut: !!(s.textContent && (T.bottom > R.bottom + 1 || T.top < R.top)), hit: !!(T.height && T.top < B.bottom - 2 && T.left < B.right && !g) };
}), sel);
const PNG = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="28"><rect width="40" height="28" fill="#4a7"/></svg>');

(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const tabs = '#cg-wrap .cg-tabs button';
  const st = (p) => p.evaluate(() => ({ tab: document.querySelector('#cg-wrap .cg-tabs .on').firstChild.textContent, n: document.querySelector('#cg-wrap .cg-tabs i').textContent,
    red: [...document.querySelectorAll('#cg-wrap .cg-bad')].map(x => Number(x.dataset.k)), saved: App.Creator._readFormDataForPreview().correct, pop: !!document.querySelector('#pc-ov:not(.sh-out), #cs-pop, #np-ov') }));
  const place = (p) => p.evaluate(() => { const r = (e) => { const x = e.getBoundingClientRect(); return [x.x, x.y, x.width, x.height].map(v => Math.round(v * 2) / 2).join(); }, rg = document.createRange(); return [...document.querySelectorAll('#cg-wrap .pbg-cell, #cg-wrap .cg-tabs button, #cm-below-list')].map(r).concat([...document.querySelectorAll('#cg-wrap .cg-tabs button')].map(x => { rg.selectNode(x.firstChild); return Math.round(rg.getBoundingClientRect().x * 2) / 2; })); });

  // ---------- 1. 最初の画面で選ぶ ----------
  for (const [W, H] of [[390, 844], [375, 667]]) {
    const p = await open(b, W, H, 'card_game'), t = (s) => `${W} ${s}`;
    await p.evaluate(() => { document.getElementById('question-text').value = 'ドボンを避けて選べ'; document.querySelectorAll('#creator-choices-list .choice-text-input').forEach((x, i) => { x.value = 'いちご りんご みかん ぶどう もも なし かき メロン バナナ レモン すいか びわ 梅 ゆず 栗 キウイ いちじく 杏 ざくろ ライチ'.split(' ')[i]; x.dispatchEvent(new Event('input', { bubbles: true })); }); }); await p.waitForTimeout(400);
    eq(t('最初'), await st(p), { tab: 'カード', n: '0枚', red: [], saved: [], pop: false });
    const p0 = await place(p); await shot(p, `${W}-1-選ぶ前`);
    await tap(p, tabs, 1);
    for (const k of [2, 8, 18, 8]) await tap(p, CELL, k);
    eq(t('印だけ付く・外れる'), await st(p), { tab: 'ドボン', n: '2枚', red: [2, 18], saved: [2, 18], pop: false });
    await shot(p, `${W}-2-選んだ後`);
    eq(t('動かない'), await place(p), p0);
    for (let k = 3; k < 12; k++) await tap(p, CELL, k);
    eq(t('2けたの枚数'), (await st(p)).n, '11枚'); eq(t('2けたでも動かない'), await place(p), p0);
    for (let k = 3; k < 12; k++) await tap(p, CELL, k);
    await tap(p, tabs, 0); await tap(p, CELL, 18); await p.waitForTimeout(400);
    eq(t('「カード」では書く画面'), await p.evaluate(() => [!!document.querySelector('#pc-ov:not(.sh-out)'), document.activeElement.matches('#pc-ov textarea.on'), [...document.querySelectorAll('.pc-faces')].some(e => e.offsetHeight)]), [true, true, false]);
    await p.keyboard.type('A'); await shot(p, `${W}-3-書く画面`);
    await tap(p, '.pc-cells button', 4); await p.keyboard.type('B'); await tap(p, '.pc-done'); await p.waitForTimeout(400);
    eq(t('書いた字'), await p.evaluate(() => [18, 4].map(k => document.querySelectorAll('#cg-wrap .pbg-cell span')[k].textContent)), ['ざくろA', 'ももB']);
    eq(t('書いても印はそのまま'), await st(p), { tab: 'カード', n: '2枚', red: [2, 18], saved: [2, 18], pop: false });
    await shot(p, `${W}-4-書いた後`);
    // 枚数を減らして印のカードが消えたら、数も減る
    await tap(p, tabs, 1);
    await p.evaluate(() => { const i = document.getElementById('ig-n'); i.value = 5; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
    await p.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(x => x.textContent === '消す')?.click()); await p.waitForTimeout(500);
    eq(t('減らした後'), await st(p), { tab: 'ドボン', n: '1枚', red: [2], saved: [2], pop: false });
    await p.context().close();
  }

  // ---------- 2. 2つの画面のマスが同じ ----------
  for (const [type, fill] of [
    ['card_game', () => { const R = document.querySelectorAll('.choice-row'), t = (k, v) => { R[k].querySelector('.choice-text-input').value = v; }; t(1, 'りんご'); t(2, '長い名前のカードは折り返して見せる'); t(7, 'ABC'); R[9]._img = window.PNG; [2, 4, 9].forEach(k => { R[k].querySelector('.choice-correct-chk').checked = true; }); }],
    ['card_sum', () => { const R = document.querySelectorAll('.ng-row'), t = (k, a, n) => { R[k].querySelector('.ng-name').value = a; R[k].querySelector('.ng-value').value = n; }; t(1, 'りんご', '7'); t(2, '長い名前のカードは折り返して見せる', '12'); t(7, 'ABC', ''); t(8, '', '5'); }],
    ['panel_quiz', () => { const R = document.querySelectorAll('.pb-row'), t = (k, v) => { R[k].querySelector('.pb-label').value = v; }; t(1, 'りんご'); t(7, 'ABC'); }],
  ]) {
    const p = await open(b, 390, 844, type), card = type !== 'panel_quiz';
    if (!card) { await p.evaluate(() => { const r = document.getElementById('pbg-rows'), c = document.getElementById('pbg-cols'); r.value = 4; c.value = 4; c.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500); }
    await p.evaluate((u) => { window.PNG = u; }, PNG); await p.evaluate(fill);
    await p.evaluate(() => document.querySelector('.choice-text-input, .ng-name, .pb-label').dispatchEvent(new Event('input', { bubbles: true }))); await p.waitForTimeout(400);
    const a = await look(p, CELL); await shot(p, `${type}-最初の画面`);
    await tap(p, CELL, 0); await p.waitForTimeout(500);
    const c = await look(p, '.pc-cells button'); await shot(p, `${type}-書く画面`);
    eq(`${type} マスの数`, a.length, c.length);
    a.forEach((x, k) => {
      const y = c[k], near = (u, v) => u === v || (u && v && Math.abs(u[0] - v[0]) <= 1 && Math.abs(u[1] - v[1]) <= 3);
      for (const f of card ? ['no', 'text', 'img', 'under', 'bad', 'noLook', 'look'] : ['no', 'text']) if (x[f] !== y[f]) bad.push(`${type} ${k + 1}番の ${f}: 最初の画面 ${x[f]} ／ 書く画面 ${y[f]}`);
      if (!near(x.at, y.at) || !near(x.noAt, y.noAt)) bad.push(`${type} ${k + 1}番の場所: 最初の画面 ${x.at}・番号${x.noAt} ／ 書く画面 ${y.at}・番号${y.noAt}`);
      [x, y].forEach((z, w) => { if (z.cut || z.hit) bad.push(`${type} ${k + 1}番 ${w ? '書く画面' : '最初の画面'}: 字が${z.cut ? '切れる' : '番号に重なる'}`); });
    });
    if (type === 'card_game') eq('絵だけのカードも最初の画面に出る', [a[9].img, a[9].bad], [true, true]);
    await p.context().close();
  }
  // 横10列（低いマス）でも、字がマスからはみ出さない
  { const p = await open(b, 375, 667, 'card_game');
    await p.evaluate(() => { const i = document.getElementById('ig-cols'); i.value = 10; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500);
    await p.evaluate(() => { const r = document.querySelectorAll('.choice-row')[3]; r.querySelector('.choice-text-input').value = 'りんごとみかん'; r.querySelector('.choice-text-input').dispatchEvent(new Event('input', { bubbles: true })); }); await p.waitForTimeout(400);
    const a = await look(p, CELL); eq('横10列', [a.length, a.some(x => x.cut)], [20, false]); await shot(p, 'card_game-横10列');
    await p.context().close(); }

  // ---------- 3. 前に作ったセット ----------
  { const p = await open(b, 390, 844, 'card_game');
    await p.evaluate(() => { App.Data.createdQuestions = [{ type: 'choice', mode: 'dobon', multi: true, q: '前の問題', c: ['a', 'b', 'c', 'd', 'e', 'f'], correct: [1, 4] }]; App.CreatorMobile.showEdit(0); }); await p.waitForTimeout(700);
    eq('前のセットを開く', await st(p), { tab: 'カード', n: '2枚', red: [1, 4], saved: [1, 4], pop: false });
    const saved = () => p.evaluate(() => { const q = App.Data.createdQuestions[0]; return [q.mode, q.multi, q.c.join(), q.correct.join()]; });
    await p.evaluate(() => App.Creator.update()); await p.waitForTimeout(400);
    const same = await saved(); eq('開いて保存しても同じ', same.slice(2), ['a,b,c,d,e,f', '1,4']);
    await p.evaluate(() => App.CreatorMobile.showEdit(0)); await p.waitForTimeout(700);
    await tap(p, tabs, 1); await tap(p, CELL, 4); await tap(p, CELL, 0);
    await p.evaluate(() => App.Creator.update()); await p.waitForTimeout(400);
    eq('最初の画面で直して保存', (await saved()).slice(2), ['a,b,c,d,e,f', '0,1']);
    await p.context().close(); }

  // ---------- 4. PC ----------
  { const p = await open(b, 1280, 800, 'card_game'); await shot(p, 'PC-1-選ぶ前');
    await p.evaluate(() => document.querySelectorAll('#creator-choices-list .choice-text-input').forEach((x, i) => { x.value = '札' + (i + 1); }));
    await p.locator('#creator-choices-list .choice-mark-box').nth(3).click(); await p.locator('#creator-choices-list .choice-mark-box').nth(6).click(); await p.waitForTimeout(300);
    const r = () => p.evaluate(() => [App.Creator._readFormDataForPreview().correct, !!document.getElementById('cg-wrap')]);
    eq('PC', await r(), [[3, 6], false]); await shot(p, 'PC-2-選んだ後');
    await p.locator('#creator-choices-list .choice-mark-box').nth(3).click(); await p.waitForTimeout(300);
    eq('PC 外す', await r(), [[6], false]);
    await p.context().close(); }
  await b.close();
  console.log(bad.length ? `dobon board NG\n${bad.join('\n')}` : 'dobon board ok');
  if (bad.length) process.exit(1);
})();
