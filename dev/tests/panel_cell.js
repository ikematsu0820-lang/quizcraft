// 確認用: スマホのパネルの作る画面 — 形はモニターの絵で選び、マスの上に直接書く（panel_cell.js 2026-12-31 持ち主が案Cを選んだ）
//   ・1対1／ジャンル×点／1対多 を替えても、タイトルも盤も動かない
//   ・「次へ」で次のマスへ止まらずに進む。最後のマスの次は、空きのある次の面の1つ目。全部書いたら閉じる（点は順番に入れない）
//   ・変換中の Enter では進まない。マス・面を替えても、書く欄から離れない（キーボードが閉じない）
//   ・キーボードが出ても（390×450・375×360）、7×7の盤が全部見えて、欄が盤からはみ出さない
//   ・点（多答）は数字の盤の「決定」で次のマスへ。1対1に点の面は無い（panel_flat.js）
//   ・ジャンル×点: ジャンル名も盤の上で（× で消す）、縦に進む。左の点はその行の全ジャンルに入り、並べ直すのは閉じてから
//   ・カード: ドボンは書き終えたら閉じる（印は最初の画面で — dobon_board.js）。カウントアップはカードを書き終えたら「数」へ続く（2026-12-31 持ち主「カードなどもそろえて」）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  const ng = (ok, t) => { if (!ok) bad.push(t); };
  const open = async (w, h, type = 'panel_quiz') => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.setDefaultTimeout(6000); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type); await p.waitForTimeout(900);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.offsetParent && ['問題作成', '盤面を作る'].includes(x.textContent.trim()))?.click()); await p.waitForTimeout(700);
    return p;
  };
  const tap = async (p, sel, n = 0) => { await p.locator(sel).nth(n).tap(); await p.waitForTimeout(120); };
  const size = (p, r, c) => p.evaluate(([r, c]) => { const x = document.getElementById('pbg-rows'), y = document.getElementById('pbg-cols'); x.value = r; y.value = c; y.dispatchEvent(new Event('change')); }, [r, c]);
  const at = (p) => p.evaluate(() => { const o = document.querySelector('#pc-ov:not(.sh-out)'); if (!o) return 'なし'; const a = document.activeElement; return `${o.querySelector('.pc-faces .on').textContent}${o.querySelector('.pc-head b').textContent}${a.matches('#pc-ov textarea.on') ? '' : '・欄の外'}`; });
  const saved = (p) => p.evaluate(() => App.Creator._readFormDataForPreview().panels.filter(x => !x.blank).map(x => [x.label, x.pq, x.answer, x.pts].map(v => v ?? '').join('/')).join(' '));

  // ---------- 形を替えても動かない ----------
  let p = await open(390, 844);
  const ys = () => p.evaluate(() => [document.getElementById('question-text'), document.querySelector('.pbg-grid')].map(e => Math.round(e.getBoundingClientRect().top)));
  const pos = {};
  pos.one = await ys();
  for (const [k, f] of [['many', 'many'], ['board', 'board'], ['back', 'one']]) { await FP.swap(p, f); pos[k] = await ys(); }
  ng(pos.one[0] === pos.many[0] && pos.one[1] === pos.many[1] && pos.one[0] === pos.board[0], `動いた ${JSON.stringify(pos)}`);
  ng(await p.evaluate(() => App.PanelBoard.styleNow() === 'territory' && App.PanelBoard.formNow() === 'one'), '1対1に戻らない');
  // マスの表（ルール）が「見出し」の時だけ、見出しの面を出す
  const faces = async (v) => { await p.evaluate((v) => App.PanelBoard.setFront(v), v); await tap(p, '.pbg-num .pbg-cell', 0); await p.waitForTimeout(300); const t = await p.evaluate(() => [...document.querySelectorAll('.pc-faces button')].map(x => x.textContent).join('・')); await tap(p, '.pc-done'); await p.waitForTimeout(400); return t; };
  const fq = await faces('q'), fa = await faces('a'); ng(!/見出し/.test(fq) && /^見出し/.test(fa), `見出しの面 ${fq} / ${fa}`);

  // ---------- 1対1: 次へで続けて書く ----------
  await size(p, 1, 3); await p.waitForTimeout(400);
  await tap(p, '.pbg-num .pbg-cell', 0); await p.waitForTimeout(300);
  ng(await at(p) === '見出し1', `開いた所 ${await at(p)}`);
  const log = [];
  for (const f of ['h', 'q', 'a']) for (let i = 1; i <= 3; i++) { log.push(await at(p)); await p.keyboard.type(f + i); await p.keyboard.press('Enter'); await p.waitForTimeout(60); }
  ng(log.join(' ') === '見出し1 見出し2 見出し3 問題文1 問題文2 問題文3 正解1 正解2 正解3', `順番 ${log.join(' ')}`);
  ng(await at(p) === 'なし', `書き終わり ${await at(p)}`);
  ng(await saved(p) === 'h1/q1/a1/ h2/q2/a2/ h3/q3/a3/', `保存 ${await saved(p)}`);
  // 変換中の Enter・マスと面を替える
  await tap(p, '.pbg-num .pbg-cell', 1); await p.waitForTimeout(300);
  await p.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })));
  const w = [await at(p)];
  await tap(p, '.pc-cells button', 2); w.push(await at(p));
  await tap(p, '.pc-faces [data-face="q"]'); w.push(await at(p));
  ng(w[1] === `${w[0].slice(0, -1)}3` && w[0].endsWith('2') && w[2] === '問題文3', `替える ${w.join(' ')}`);
  ng(await p.evaluate(() => { const x = document.querySelector('#pc-ov .csp-br'); return getComputedStyle(x).visibility === 'visible'; }), '改行が出ない');
  await tap(p, '.pc-done'); await p.waitForTimeout(400);
  // マス数の ＋ で1マス増える（1×3 → 4マス。盤の下の「＋」はやめた 2026-12-31 持ち主）
  await tap(p, '.pbg-size-f:last-child .rp-step', 1); await p.waitForTimeout(300);
  const added = await p.evaluate(() => `${document.querySelectorAll('#pb-list .pb-row').length} ${['rows', 'cols', 'n'].map(k => document.getElementById('pbg-' + k).value)}`);
  ng(added === '4 2,3,4', `＋ ${added}`);
  await p.context().close();

  // ---------- 1対多: 正解から書く・キーボードが出ても盤が全部見える ----------
  for (const [W, H, K] of [[390, 844, 450], [375, 667, 360]]) {
    p = await open(W, H, 'panel_many');
    await size(p, 7, 7); await p.waitForTimeout(400);
    await tap(p, '.pbg-num .pbg-cell', 8); await p.waitForTimeout(300);
    ng(await at(p) === '正解9', `1対多の最初 ${await at(p)}`);
    await p.setViewportSize({ width: W, height: K }); await p.waitForTimeout(300);
    for (const k of [0, 6, 42, 48]) {
      await tap(p, '.pc-cells button', k);
      const r = await p.evaluate(() => { const R = e => e.getBoundingClientRect(), i = R(document.querySelector('.pc-in')), c = [...document.querySelectorAll('.pc-cells button')].map(R); return { cut: c.filter(x => x.top < 0 || x.bottom > innerHeight + 1).length, h: Math.round(c[0].height), out: i.left < 14 || i.right > innerWidth - 14 || i.bottom > innerHeight || i.top < 90 }; });
      ng(!r.cut && !r.out && r.h >= 30, `${W}×${K} ${k + 1}番 ${JSON.stringify(r)}`);
    }
    await p.context().close();
  }
  // 点
  p = await open(390, 844, 'panel_many');
  await tap(p, '.pbg-num .pbg-cell', 0); await p.waitForTimeout(300); for (const t of ['a1', 'a2']) { await p.keyboard.type(t); await p.keyboard.press('Enter'); await p.waitForTimeout(60); }
  await tap(p, '.pc-cells button', 0); await tap(p, '.pc-faces [data-face="p"]'); await p.waitForTimeout(500);
  await tap(p, '#np-ov .np-k[data-k="5"]'); await tap(p, '#np-ov .np-ok'); await p.waitForTimeout(600);
  const np = await p.evaluate(() => `${document.querySelector('.pc-head b').textContent}${document.getElementById('np-ov') ? '・数字の盤' : ''}`);
  await p.evaluate(() => App.NumPad.close(false)); await p.waitForTimeout(300);
  await tap(p, '.pc-done');
  ng(np === '2・数字の盤' && (await saved(p)).startsWith('//a1/5 //a2/'), `点 ${np} ${await saved(p)}`);
  await p.context().close();

  // ---------- ジャンル×点 ----------
  p = await open(390, 844, 'panel_genre');
  const type = async (...ws) => { for (const w of ws) { await p.keyboard.type(w); await p.keyboard.press('Enter'); await p.waitForTimeout(60); } };
  const head = () => p.evaluate(() => { const o = document.querySelector('#pc-ov:not(.sh-out)'); return o ? `${o.querySelector('.pc-head b').textContent}/${o.querySelector('.pc-faces .on')?.textContent || '-'}${document.activeElement.matches('#pc-ov textarea.on') ? '' : '・欄の外'}` : 'なし'; });
  const bd = () => p.evaluate(() => App.PanelBoard.readBoard().map(x => [x.label, x.pts, x.pq, x.answer].join('/')).join(' '));
  await tap(p, '.pbg-head[data-g]', 1); await p.waitForTimeout(300);
  ng(await head() === 'ジャンル/-', `ジャンル名 ${await head()}`);
  await type('地理', '食べ物', '音楽');
  ng(await head() === 'ジャンル1 10/問題文', `名前の後 ${await head()}`);
  await p.evaluate(() => App.PanelCell.go(4)); await type('q1', 'q2'); // （同じ段は問題文の欄の下に隠れるので、直に移る）
  ng(await head() === '地理 30/問題文', `縦に進む ${await head()}`);
  await tap(p, '.pc-faces [data-face="a"]'); await tap(p, '.pc-cells [data-k="4"]'); await type('a1');
  // 行の点: 1行目を 100 に → 閉じるまで並びは同じ、閉じたら後ろへ。次の行へ続く
  await tap(p, '.pc-h[data-h="r"]', 0); await p.waitForTimeout(500);
  for (const k of [1, 0, 0]) await tap(p, `#np-ov .np-k[data-k="${k}"]`);
  await tap(p, '#np-ov .np-ok'); await p.waitForTimeout(600);
  const rp = await p.evaluate(() => `${[...document.querySelectorAll('.pc-h[data-h="r"]')].map(x => x.textContent).join(',')}・${document.querySelector('#np-ov .np-label')?.textContent}`);
  ng(rp === '100,20,30,40・2行目　点', `行の点 ${rp}`);
  await p.evaluate(() => App.NumPad.close(false)); await p.waitForTimeout(300);
  // ジャンルを消す（空のジャンルはそのまま消える）
  await tap(p, '.pc-h[data-h="g"]', 0); await tap(p, '.pc-gdel'); await p.waitForTimeout(400);
  ng(await p.evaluate(() => document.querySelectorAll('.pc-h[data-h="g"]').length) === 3 && await head() === 'ジャンル/-', `消す ${await head()}`);
  await tap(p, '.pc-done'); await p.waitForTimeout(300);
  ng(await bd() === '地理/20/q2/ 地理/100/q1/a1', `ジャンルの保存 ${await bd()}`);
  ng(await p.evaluate(() => [...document.querySelectorAll('.pbg-rowpts')].map(x => x.value).join() === '20,30,40,100'), '点の並び');
  ng(await p.evaluate(() => ![...document.querySelectorAll('.pbq-gname')].some(x => x.offsetParent)), 'ジャンル名の欄が下に残る');
  // 横の数でジャンルを足して、見出しを押して名前を書く。多くても欄は見えている所に
  for (let i = 0; i < 4; i++) { await tap(p, '.pbg-size-f:nth-child(2) .rp-step[data-step="1"]'); await p.waitForTimeout(300); await tap(p, '.pbg-head[data-g]', 3 + i); await p.waitForTimeout(200); ng(await head() === 'ジャンル/-', `足す ${await head()}`); await p.keyboard.type('g' + i); await tap(p, '.pc-done'); await p.waitForTimeout(200); }
  await tap(p, '.pbg-head[data-g]', 6); await p.setViewportSize({ width: 390, height: 450 }); await p.waitForTimeout(300);
  const far = await p.evaluate(() => { const i = document.querySelector('.pc-in').getBoundingClientRect(), o = document.querySelector('.pc-cells .on').getBoundingClientRect(), c = [...document.querySelectorAll('.pc-cells button')].map(x => x.getBoundingClientRect()); return { v: document.activeElement.value, out: i.left < 14 || i.right > 376 || o.right > 376 || o.left < 14, cut: c.some(x => x.bottom > 451) }; });
  ng(far.v === 'g3' && !far.out && !far.cut, `多いジャンル ${JSON.stringify(far)}`);
  await p.context().close();

  // ---------- カード ----------
  p = await open(390, 844, 'card_game');
  await p.evaluate(() => { const i = document.getElementById('ig-n'); i.value = 4; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
  await tap(p, '#cg-wrap .pbg-cell', 0); await p.waitForTimeout(300);
  await type('c1', 'c2', 'c3', 'c4');
  ng(await head() === 'なし', `カードの後 ${await head()}`); await p.waitForTimeout(300);
  await tap(p, '#cg-wrap .cg-tabs button', 1);
  for (const k of [2, 1, 1]) await tap(p, '#cg-wrap .pbg-cell', k);
  const db = await p.evaluate(() => { const q = App.Creator._readFormDataForPreview(); return `${q.c.join()}/${q.correct}/${[...document.querySelectorAll('#cg-wrap .cg-bad')].map(x => x.dataset.k)}`; });
  ng(db === 'c1,c2,c3,c4/2/2', `ドボン ${db}`);
  await p.context().close();
  p = await open(390, 844, 'card_sum');
  await p.evaluate(() => { const i = document.getElementById('ig-n'); i.value = 4; i.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
  await tap(p, '#cg-wrap .pbg-cell', 0); await p.waitForTimeout(300);
  await type('n1', 'n2', 'n3', 'n4'); await p.waitForTimeout(500);
  const nl = await p.evaluate(() => document.querySelector('#np-ov .np-label')?.textContent);
  ng(nl === 'n1　数', `数へ続く ${nl}`);
  for (const k of [5, 6, 7, 8]) { await tap(p, `#np-ov:last-of-type .np-k[data-k="${k}"]`); await tap(p, '#np-ov .np-ok'); await p.waitForTimeout(600); }
  await tap(p, '.pc-done'); await p.waitForTimeout(300);
  const sm = await p.evaluate(() => App.Creator.readNumGameItems().map(x => x.name + x.value).join());
  ng(sm === 'n15,n26,n37,n48', `カウントアップ ${sm}`);
  await p.context().close();
  console.log(bad.length ? `panel cell NG ${bad.join(' | ')}` : 'panel cell ok');
  await b.close();
})();
