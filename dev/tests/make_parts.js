// 確認用: 問題を作る画面は、どの形式も同じ部品・同じ並び（2027-01-01 持ち主「デザイン違いすぎない？」→「方向はこれでお願い」）
//   16の形式 × スマホ2つの大きさとPC で、部品の場所・大きさ・色が1つでもほかの形式とずれたら NG で落ちる。
//   知らない部品が並びに混ざっても落ちる — 形式ごとに欄やボタンを足したくなったら、make_parts.js / item_grid.js の表に足す。
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const FORMS = ['free', 'assoc_group', 'choice', 'sort', 'num_group', 'panel_quiz', 'panel_genre', 'panel_many', 'card_game', 'card_sum', 'rank_pick', 'rank_rl', 'rank_hb', 'slideshow', 'slide_flow', 'slide_two'];
let bad = 0;
const ng = (t) => { bad++; console.log('NG ' + t); };
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) ng(`${name}: ${g} ／ ほしい ${w}`); };

// 画面の中で測る
const measure = () => {
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  const cs = document.querySelector('#cs-screen .cs-ebody .cs-composer'), script = vis(cs);
  const col = script ? cs : document.querySelector(innerWidth < 768 ? '#creator-editor-wrap' : '#cp-center');
  // 並ぶ順の部品（この順でしか並ばない。ここに無い物が見えたら、形式だけの部品が増えた）
  const PARTS = [['head', '#cp-center-head'], ['title', '#question-title, .cs-titlechip'], ['q', '#creator-monitor-q-area, .cs-qwrap'], ['sw', '#cm-mode-slot, .cs-nkind'], ['num', '#ig-wrap, #creator-form-container > .pbg-size'],
    ['two', '.two-names, #rank-bet-pick:not([data-rp="bet"])'], ['sec', '#cm-sec-form'], ['rows', '#creator-choices-list, #ng-items-list, #cg-wrap, #pbq-board, .pbg-grid, #pb-list, .rle, .rle-wrap, #rle'], ['ans', '#creator-outside-opts, .cs-aline'], ['note', '#cm-note-row, .cs-nrow'],
    ['add', '#cm-below-list, .cs-adds'], ['bet', '#rank-bet-pick[data-rp="bet"]'], ['set', '.mp-set'], ['go', '#creator-inline-listactions, .cs-brow']];
  const flat = []; const walk = (e) => [...e.children].forEach(c => { if (getComputedStyle(c).display === 'contents') walk(c); else if (vis(c)) flat.push(c); }); walk(col);
  const X = col.getBoundingClientRect().x + parseFloat(getComputedStyle(col).paddingLeft), W = col.clientWidth - parseFloat(getComputedStyle(col).paddingLeft) - parseFloat(getComputedStyle(col).paddingRight);
  const list = flat.map(e => { const k = PARTS.findIndex(([, s]) => e.matches(s)), r = e.getBoundingClientRect(); return { k, name: k < 0 ? `<${e.tagName.toLowerCase()} id="${e.id}" class="${e.className}">` : PARTS[k][0], y: r.top, b: r.bottom, x: r.x - X, w: r.width - W }; }).sort((a, b) => a.y - b.y || a.k - b.k);
  const st = (e, ...ks) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return [Math.round(r.x - X), Math.round(r.width), Math.round(r.height), ...ks.map(k => s[k])].join(' '); };
  const all = (s) => [...col.querySelectorAll(s)].filter(vis);
  const out = {}; const put = (k, els, f) => { if (els.length) out[k] = [...new Set(els.map(f))]; };
  const FACE = ['backgroundColor', 'borderRadius', 'borderTopWidth', 'boxShadow'], TEXT = ['fontSize', 'fontWeight', 'color', 'fontFamily', 'textAlign'];
  const text = (e) => { const s = getComputedStyle(e); return TEXT.map(k => s[k]).join(' '); };
  put('問題文の箱', all('#creator-monitor-q-area, .cs-qwrap'), e => st(e, ...FACE) + ' y' + Math.round(e.getBoundingClientRect().top));
  put('問題文の字', all('#question-text, .cs-q'), e => text(e) + ' x' + Math.round(e.getBoundingClientRect().x - X));
  put('画像の印', all('#cm-qmore, .qimg-add, .cs-qmore'), e => st(e, 'backgroundColor', 'borderTopWidth'));
  put('切り替え', all('#cm-mode-slot .seg-ctl, #cg-wrap .seg-ctl, .cs-nkind .seg-ctl'), e => st(e, ...FACE));
  put('切り替えの字', all('#cm-mode-slot .seg-ctl button.on, #cg-wrap .seg-ctl button.on, .cs-nkind .seg-ctl button.on'), e => { const s = getComputedStyle(e); return [s.color, s.backgroundColor, s.fontSize, s.fontWeight, s.boxShadow, e.offsetHeight].join(' '); });
  const nums = all('#ig-wrap .rp-num-box, #creator-form-container > .pbg-size .rp-num-box, .rle-top .rp-num-box');
  put('数の箱', nums, e => st(e, ...FACE).replace(/^\d+ /, ''));
  put('数の1つ目の左', nums.slice(0, 1), e => Math.round(e.getBoundingClientRect().x - X));
  put('数の間', nums.slice(1), e => Math.round(e.getBoundingClientRect().x - nums[nums.indexOf(e) - 1].getBoundingClientRect().right));
  put('数の名前', all('.pbg-size-f > .pbg-size-k').filter(e => e.closest('#ig-wrap, #creator-form-container > .pbg-size, .rle-top')), e => text(e));
  put('数の字', nums.map(e => e.querySelector('input')), e => text(e));
  put('見出し', all('#cm-sec-form'), e => st(e, 'fontSize', 'color'));
  const rows = all('.choice-row, .sort-row, .assoc-row, .ng-row'), half = rows.length > 1 && Math.abs(rows[0].getBoundingClientRect().top - rows[1].getBoundingClientRect().top) < 2;
  put(half ? '行（2つずつ）' : '行', half ? rows.filter((r, i) => !(i % 2)) : rows, e => st(e, ...FACE));
  put('行の間', rows.slice(half ? 2 : 1), e => Math.round(e.getBoundingClientRect().top - rows[rows.indexOf(e) - (half ? 2 : 1)].getBoundingClientRect().bottom));
  put('行の記号', rows.map(r => r.querySelector('.choice-label-text, .row-label, .ng-no')).filter(vis), e => text(e) + ' x' + Math.round(e.getBoundingClientRect().x - e.closest('.choice-row, .sort-row, .assoc-row, .ng-row').getBoundingClientRect().x) + ' w' + e.offsetWidth);
  put('行の字', rows.map(r => r.querySelector('.choice-text-input, .row-input')).filter(vis), e => text(e));
  put('行の印', rows.map(r => r.querySelector('.choice-mark-box, .sort-rank-box')).filter(vis), e => { const r = e.getBoundingClientRect(); return [Math.round(e.parentElement.closest('.choice-row, .sort-row').getBoundingClientRect().right - r.right), Math.round(r.width), Math.round(r.height), getComputedStyle(e).backgroundColor].join(' '); });
  put('マス', all('.pbg-cell').filter(e => !e.matches('.on, .ig-empty')), e => FACE.map(k => getComputedStyle(e)[k]).join(' '));
  const ans = all('#creator-outside-opts > .mp-ans, .cs-aline > .cs-arow, #cm-note-row, .cs-nrow');
  put('正解の行', ans, e => FACE.map(k => getComputedStyle(e)[k]).join(' ') + ' ' + e.offsetHeight);
  put('正解の名前', ans.map(e => e.querySelector('span')), e => text(e) + ' x' + Math.round(e.getBoundingClientRect().x - e.closest('.mp-ans, .cs-arow, #cm-note-row').getBoundingClientRect().x));
  put('正解の字', ans.map(e => [...e.querySelectorAll('textarea, input')].find(vis)).filter(Boolean), e => text(e));
  const adds = all('#cm-below-list > *, .cs-adds > *');
  put('足す行の高さと左', adds.slice(0, 1), e => [Math.round(e.getBoundingClientRect().x - X), e.offsetHeight].join(' '));
  put('足す行の間', adds.slice(1), e => Math.round(e.getBoundingClientRect().x - adds[adds.indexOf(e) - 1].getBoundingClientRect().right));
  put('＋の字', adds.filter(e => /^＋/.test(e.textContent)), e => text(e) + getComputedStyle(e).backgroundColor);
  put('足す行の灰色の字', adds.filter(e => !/^＋/.test(e.textContent)), e => text(e) + getComputedStyle(e).backgroundColor);
  put('設定の行', all('.mp-set'), e => st(e, ...FACE));
  put('進むボタン', [...document.querySelectorAll('#cm-next-btn, .cs-ebar .cs-next, #creator-inline-add-btn')].filter(vis), e => { const s = getComputedStyle(e); return [e.offsetHeight, s.backgroundColor, s.color, s.fontSize, s.borderRadius].join(' '); });
  return { list, out, wide: document.documentElement.scrollWidth > innerWidth };
};
const open = async (b, w, h) => {
  const phone = w < 768;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', w, e.message));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; });
  return p;
};
const form = async (p, t) => {
  await p.evaluate(() => App.Ui.showView(App.Ui.views.selectType)); await p.waitForTimeout(200);
  await p.evaluate(t => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(600);
  await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'このルールで作成'); if (x) x.click(); }); await p.waitForTimeout(400);
  if (p.viewportSize().width < 768) {
    await p.evaluate(() => { if (App.CreatorMobile.screen === 'edit') return; const n = document.querySelector('#cs-screen .cs-new:not(.cs-send)'); if (n && n.offsetParent) n.click(); else { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); if (x) x.click(); } });
    await p.waitForTimeout(700);
    await p.evaluate(() => { const x = document.getElementById('cs-pop'), d = x && [...x.querySelectorAll('button')].find(b => b.textContent.trim() === '完了'); if (d && d.getBoundingClientRect().height) d.click(); });
    await p.waitForTimeout(400);
  }
};
const look = async (b, w, h) => {
  const seen = {}; // 部品 → 見た目 → 形式の名前
  const half = async (list) => {
    const p = await open(b, w, h);
    for (const t of list) {
      await form(p, t);
      const m = await p.evaluate(measure), at = `${w} ${t}`;
      m.list.filter(x => x.k < 0).forEach(x => ng(`${at}: 決まった部品に無い物が並んでいる ${x.name}`));
      const list = m.list.filter(x => x.k >= 0);
      list.forEach((x, i) => {
        if (i && x.k < list[i - 1].k) ng(`${at}: 並ぶ順が違う ${list[i - 1].name} の下に ${x.name}`);
        if (i && !(x.name === 'sec' || list[i - 1].name === 'sec' || x.name === 'head' || list[i - 1].name === 'head')) { const g = Math.round(x.y - list[i - 1].b); if (g !== 10) ng(`${at}: ${list[i - 1].name} と ${x.name} の間が ${g}px（ほしい 10）`); }
        if (Math.abs(x.x) > 1 || Math.abs(x.w) > 1) ng(`${at}: ${x.name} の左右がそろっていない（左 ${x.x}・幅の差 ${x.w}）`);
      });
      if (m.wide) ng(`${at}: 横にはみ出している`);
      Object.entries(m.out).forEach(([k, vs]) => vs.forEach(v => { ((seen[k] = seen[k] || {})[v] = seen[k][v] || []).push(t); }));
      await p.screenshot({ path: path.join(OUT, `make_parts_${w}_${t}.png`) }).catch(() => {}); // 見た目の控え（測るのは上）
    }
    await p.context().close();
  };
  await Promise.all([half(FORMS.slice(0, 8)), half(FORMS.slice(8))]);
  Object.entries(seen).forEach(([k, m]) => { if (Object.keys(m).length > 1) ng(`${w} 「${k}」が形式で違う\n` + Object.entries(m).map(([v, ts]) => `     ${v} … ${ts.join('・')}`).join('\n')); });
  eq(`${w} 測れた部品`, Object.keys(seen).length >= 24, true);
};
// 数を変えると、行・マスがその数になる。書いた物は残る
const counts = async (b, w, h) => {
  const p = await open(b, w, h), wait = (ms) => p.waitForTimeout(ms), n = (s) => `${w} ${s}`;
  const set = async (id, v) => { await p.evaluate(([id, v]) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]); await wait(250); };
  const now = (sel) => p.evaluate((sel) => [...['ig-rows', 'ig-cols', 'ig-n'].map(id => Number((document.getElementById(id) || {}).value)), document.querySelectorAll(sel).length], sel);
  for (const [t, sel] of [['card_game', '#creator-choices-list .choice-row'], ['card_sum', '#ng-items-list .ng-row']]) {
    await form(p, t);
    eq(n(t + ' は縦4×横5の20マスから'), await now(sel), [4, 5, 20, 20]);
    if (w < 768) eq(n(t + ' のマス'), await p.evaluate(() => { const c = [...document.querySelectorAll('#cg-wrap .pbg-cell')]; return [c.length, new Set(c.map(x => Math.round(x.getBoundingClientRect().x))).size]; }), [20, 5]);
    await set('ig-rows', 3); eq(n(t + ' 縦3'), await now(sel), [3, 5, 15, 15]);
    await set('ig-cols', 4); eq(n(t + ' 横4'), await now(sel), [4, 4, 15, 15]);
    await set('ig-n', 16); eq(n(t + ' 16枚'), await now(sel), [4, 4, 16, 16]);
  }
  // マスを押して書く画面も同じ並び
  if (w < 768) {
    await form(p, 'card_game');
    await p.locator('#cg-wrap .pbg-cell').nth(6).tap(); await wait(500);
    eq(n('書く画面も横5'), await p.evaluate(() => new Set([...document.querySelectorAll('.pc-cells button')].filter(b => b.dataset.k).map(b => Math.round(b.getBoundingClientRect().x))).size), 5);
    await p.evaluate(() => document.querySelector('.pc-done').click()); await wait(300);
  }
  // ドボンの印を付けたカードは赤（どのカードがドボンか、盤だけ見て分かる）
  await form(p, 'card_game');
  if (w < 768) {
    await p.evaluate(() => document.querySelectorAll('#creator-choices-list .choice-correct-chk')[3].click()); await wait(300);
    eq(n('ドボンのカードは赤'), await p.evaluate(() => { const c = [...document.querySelectorAll('#cg-wrap .pbg-cell')].map(x => getComputedStyle(x).backgroundColor); const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(c[3]) || []; return [c[3] !== c[4], m[1] > 2 * m[2] && m[1] > 2 * m[3]]; }), [true, true]);
  }
  await form(p, 'choice');
  const C = '#creator-choices-list .choice-row';
  eq(n('択一の最初'), await now(C), [4, 1, 4, 4]);
  await set('ig-n', 6); eq(n('択一 個数6'), await now(C), [3, 2, 6, 6]);
  await set('ig-cols', 2); eq(n('択一 横2'), await now(C), [3, 2, 6, 6]);
  await set('ig-rows', 2); eq(n('択一 縦2'), await now(C), [2, 2, 4, 4]);
  await p.evaluate(() => { const el = document.querySelectorAll('#creator-choices-list .choice-text-input')[3]; el.value = '四つ目'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await set('ig-rows', 1); eq(n('書いた物は縦を減らしても消えない'), await p.evaluate(() => [...document.querySelectorAll('#creator-choices-list .choice-text-input')].map(x => x.value)), ['', '', '', '四つ目']);
  // 〇✕ に替えると数の欄は消え、戻すと戻る
  await p.evaluate(() => document.querySelector('#choice-ox-seg [data-ox="1"]').click()); await wait(400);
  eq(n('〇✕ は数が出ない'), await p.evaluate(() => !!document.getElementById('ig-wrap')), false);
  await p.evaluate(() => document.querySelector('#choice-ox-seg [data-ox="0"]').click()); await wait(400);
  eq(n('通常に戻すと数が出る'), await p.evaluate(() => !!document.getElementById('ig-wrap')), true);
  // ジャンル×点
  await form(p, 'panel_genre');
  const G = () => p.evaluate(() => [document.querySelectorAll('#pbq-board .pbg-head[data-g]').length, document.querySelectorAll('#pbq-board .pbg-ptcell').length, document.querySelectorAll('#pbq-board .pbg-cell').length]);
  const ids = await p.evaluate(() => [...document.querySelectorAll('#creator-form-container .pbg-size input')].map(x => x.id));
  eq(n('ジャンル×点の最初'), await G(), [4, 4, 16]);
  await set(ids[0], 5); eq(n('ジャンル×点 縦5'), await G(), [4, 5, 20]);
  await set(ids[1], 3); eq(n('ジャンル×点 横3'), await G(), [3, 5, 15]);
  // 解説・見出しは、足す行から出す・消す
  await form(p, 'choice');
  await p.evaluate(() => document.getElementById('cm-note-add-btn').click()); await wait(400);
  eq(n('解説の欄が出る'), await p.evaluate(() => [!!document.getElementById('cm-note-row'), !!document.getElementById('cm-note-add-btn')]), [true, false]);
  await p.context().close();
};
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  await Promise.all([look(b, 390, 844), look(b, 375, 667), look(b, 1280, 800), counts(b, 390, 844), counts(b, 1280, 800)]);
  await b.close();
  console.log(bad ? `make parts NG（${bad}）` : 'make parts ok');
  if (bad) process.exit(1);
})();
