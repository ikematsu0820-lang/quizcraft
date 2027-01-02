// 見張り: スマホの作る画面は、どの形式でも、どこまで送っても見出しが動かず、下の中身だけが動く（2027-01-02 持ち主の録画「上が動いてしまってるね」）
//   作りは style_common.css の .view-fixed・.view-col の1つ。「新しいセット」に並ぶ全部の形式で（カードを足せば、ここでも自動で見る）、問題一覧と書く画面を、本当に指で引いて1コマずつ見る。
//     ・見出しの上の端が1pxも動かない（中身を引いた時も、見出しに指を置いた時も）　・中身は動き、一番下の物が下の帯の上まで出る
//     ・ページそのもの（window）は動かない・長さを持たない（持つと、iPhone で時計の所に中身が透ける）
//     ・見出しの所には見出しだけ（下を流れる中身が見えない・押せない）　・指の端末では、見出しを押すと一番上へ
//     ・キーボードが出ても、見出しは見えたままで、書いている欄が見出し・下の帯・キーボードに隠れない（欄を全部、本当に押して見る）
//   作る画面の中から開く物（ルール・デザイン・まとめ作成のシート、マスを書く画面、他セットから追加）も、中を一番下まで動かして見出しが動かない
//   使い方: node dev/tests/fixed_heading_create.js（ONLY=形式の名前、SHOT=フォルダ で写真も残す、PRE=1 は直す前も測れるように落とさない）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const OUT = process.env.SHOT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SIZES = [[393, 793], [375, 667]]; const KB = 336;
const bad = [], seen = { 画面: 0, 欄: 0, 中の画面: 0 };
const PAGE = () => {
  window.__qcShowRuleScreen = false;
  // キーボードの代わり: 見えている高さだけを縮められる物に替える
  const H0 = () => document.documentElement.clientHeight || innerHeight, vv = new EventTarget(); Object.assign(vv, { offsetTop: 0, offsetLeft: 0, pageTop: 0, scale: 1, kb: 0 });
  Object.defineProperties(vv, { height: { get: () => H0() - vv.kb }, width: { get: () => innerWidth } });
  Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
  // iPhone でキーボードを出したまま引いた時: 見えている所が下へずれ、innerHeight も縮む
  const ih = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  window.__pan = (y) => { vv.offsetTop = y; Object.defineProperty(window, 'innerHeight', y ? { ...ih, get: () => vv.height } : ih); vv.dispatchEvent(new Event('scroll')); };
  window.__kb = (n) => { vv.kb = n; vv.dispatchEvent(new Event('resize')); };
  const on = (e) => !!e && e.getClientRects().length > 0;
  // 今の画面の 見出し・動く中身・下の帯
  const PARTS = [
    ['.cs-epage.open', '.cs-ehead', '.cs-composer', '.cs-ebar'],
    ['#cs-screen', '.cs-head', '.cs-cards', '.cs-newbar'],
    ['#creator-view.cm-edit', '#cm-edit-head', '#creator-editor-wrap', '#cm-edit-bar'],
    ['#creator-view.cm-list', '.view-header', '#cm-list-screen', '#cm-list-bar'],
  ];
  window.__parts = () => { for (const [v, h, c, b] of PARTS) { const V = document.querySelector(v); if (on(V) && on(V.querySelector(h))) return { v, head: V.querySelector(h), box: V.querySelector(c), bar: V.querySelector(b) }; } return null; };
  const r = (e, k) => +e.getBoundingClientRect()[k].toFixed(1);
  window.__look = () => { const q = window.__parts(); const f = document.getElementById('fx-fill'); return { h: r(q.head, 'top'), hb: r(q.head, 'bottom'), c: f ? r(f, 'bottom') : 0, win: +window.scrollY.toFixed(1) }; };
  window.__rec = (ms) => new Promise(res => { const t0 = performance.now(), fr = []; const t = () => { fr.push(window.__look()); if (performance.now() - t0 < ms) requestAnimationFrame(t); else res(fr); }; requestAnimationFrame(t); });
  // どの形式でも下まで動くように、中身の一番下に長い物を足す
  window.__fill = (n) => { document.getElementById('fx-fill')?.remove(); if (!n) return; const d = document.createElement('div'); d.id = 'fx-fill'; d.style.cssText = `order:98; flex:none; height:${n}px; background:#24405c;`; const q = window.__parts(); q.box.appendChild(d); };
  // 見出しの所に見えている物が、全部見出しの中の物か
  window.__behind = () => { const q = window.__parts(), R = q.head.getBoundingClientRect(), o = []; for (let y = 1; y < R.bottom - 1; y += 6) for (const x of [30, innerWidth / 2, innerWidth - 60]) { const e = document.elementFromPoint(x, y); if (e && !q.head.contains(e) && !e.matches('html, body, .view, .view-col, #qc-dev-badge')) o.push(`${Math.round(x)},${y} ${e.id || e.className || e.tagName}`); } return o; };
  window.__page = () => ({ over: document.documentElement.scrollHeight - innerHeight, win: scrollY });
  // 書ける欄（数字の盤が開く欄は除く）
  window.__fields = () => { const q = window.__parts(); let n = 0; return [...q.box.querySelectorAll('textarea, input')].filter(e => on(e) && !e.disabled && !/^(checkbox|radio|range|color|file|date|button|hidden)$/.test(e.type) && !e.matches(App.NumPad.FIELD)).map(e => { e.dataset.fx = ++n; return [n, e.id || e.className || e.placeholder]; }); };
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, name) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: OUT ? 2 : 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.addInitScript(PAGE);
    await ctx.route(/gstatic|googleapis\.com|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto(APP); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile && App.SetMerge, null, { timeout: 20000 }); await p.waitForTimeout(500);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(450);
    const cdp = await ctx.newCDPSession(p);
    const T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const drag = async (y, dy) => { await T('touchStart', w * 0.7, y); for (let i = 1; i <= 10; i++) { await T('touchMove', w * 0.7, y + dy * i / 10); await p.waitForTimeout(16); } await T('touchEnd'); };
    return { ctx, p, drag };
  };
  const press = (p, s) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find(b => b.getClientRects().length); if (e) e.click(); return !!e; }, s);
  // 1つの画面
  const screen = async (o, at, [w, h], shot) => {
    const { p, drag } = o; seen.画面++;
    const say = (t) => bad.push(`${at}: ${t}`);
    const have = await p.evaluate(() => (window.__parts() || {}).v || ''); if (!have) { say('見出しが見つからない'); return; }
    await p.evaluate(() => { window.__fill(1200); App.Ui.scrollTo ? App.Ui.scrollTo(document.getElementById('creator-view'), 0) : scrollTo(0, 0); }); await p.waitForTimeout(80);
    const m0 = await p.evaluate(() => window.__look());
    if (OUT && shot) await p.screenshot({ path: `${OUT}/${shot}-1.png` });
    const move = async (y, dy) => { const [fr] = await Promise.all([p.evaluate((ms) => window.__rec(ms), 620), (async () => { await p.waitForTimeout(30); await drag(y, dy); })()]); return fr; };
    const span = (fr, k) => { const v = fr.map(f => f[k]); return +(Math.max(...v) - Math.min(...v)).toFixed(1); };
    const up = await move(h * 0.7, -h * 0.45);
    if (OUT && shot) await p.screenshot({ path: `${OUT}/${shot}-2.png` });
    const behind = await p.evaluate(() => window.__behind()); if (behind.length) say(`見出しの所に中身が見える ${behind.slice(0, 3).join(' / ')}`);
    const onHead = await move(m0.hb - 20, h * 0.4), down = await move(h * 0.4, h * 0.45);
    [['上へ送る', up], ['見出しを引く', onHead], ['下へ送る', down]].forEach(([n, fr]) => { if (span(fr, 'h') > 0.5) say(`${n}と見出しが ${span(fr, 'h')}px 動く`); if (span(fr, 'win') > 0) say(`${n}とページが ${span(fr, 'win')}px 動く`); });
    if (span(up, 'c') < 100) say(`中身が動かない（${span(up, 'c')}px）`);
    const pg = await p.evaluate(() => window.__page()); if (pg.over > 0) say(`ページが画面より ${pg.over}px 長い`);
    // 一番下まで。足した物が下の帯の上に出きる
    const end = await p.evaluate(async () => { const q = window.__parts(); for (let e = q.box; e; e = e.parentElement) e.scrollTop = 99999; await new Promise(r => setTimeout(r, 80)); return [window.__look(), q.bar.getBoundingClientRect().top]; });
    if (end[0].c > end[1] + 0.5) say(`一番下の物が下の帯に ${(end[0].c - end[1]).toFixed(0)}px 隠れる`);
    if (Math.abs(end[0].h - m0.h) > 0.5) say(`一番下で見出しが ${m0.h} → ${end[0].h}`);
    // 見出し（ボタンでない所）を押すと一番上へ
    //   指は近くのボタンに吸われるので、ボタンから20px離れた所。題名のボタンで埋まっている一覧には、押す所が無い
    const spot = await p.evaluate(() => { const q = window.__parts(), R = q.head.getBoundingClientRect(), y = R.top + R.height / 2; const B = [...q.head.querySelectorAll('button')].map(b => b.getBoundingClientRect()).filter(r => r.width); for (let x = R.left + 6; x < R.right - 6; x += 4) { const e = document.elementFromPoint(x, y); if (e && q.head.contains(e) && B.every(r => x < r.left - 20 || x > r.right + 20)) return [x, y]; } return null; });
    //   送った勢いが残っている間に押すと、止まるだけで押したことにならないので、止まってから
    if (spot) { await p.evaluate(async () => { let was = NaN, n = 0; for (let i = 0; i < 300 && n < 12; i++) { const c = window.__look().c; n = c === was ? n + 1 : 0; was = c; await new Promise(r => requestAnimationFrame(r)); } }); await p.touchscreen.tap(...spot); await p.waitForFunction((c) => Math.abs(window.__look().c - c) <= 1, m0.c, { timeout: 4000 }).catch(() => {}); const c = (await p.evaluate(() => window.__look())).c; if (Math.abs(c - m0.c) > 1) say(`見出しを押しても一番上へ戻らない（${m0.c} → ${c}）`); }
    await p.evaluate(() => window.__fill(0));
  };
  // 書く画面の欄を1つずつ本当に押して、キーボードを出す
  const keyboard = async (o, at, [w, h], shot) => {
    const { p } = o; const list = await p.evaluate(() => window.__fields()); let shots = 0;
    for (const [n, name] of list) {
      const say = (t) => bad.push(`${at} 欄「${name}」: ${t}`);
      const xy = await p.evaluate((n) => { const e = document.querySelector(`[data-fx="${n}"]`); if (!e || !e.getClientRects().length) return null; e.scrollIntoView({ block: 'end' }); const r = e.getBoundingClientRect(); return [r.left + Math.min(40, r.width / 2), r.top + r.height / 2]; }, n);
      if (!xy) continue;
      const want = await p.evaluate(([x, y, n]) => { const e = document.elementFromPoint(x, y); return !!e && (e.dataset.fx === String(n) || !!e.closest('#creator-view')); }, [...xy, n]);
      if (!want) { say('ほかの物の下で押せない'); continue; }
      await p.touchscreen.tap(...xy); await p.waitForTimeout(260);
      const typing = await p.evaluate(() => { const a = document.activeElement; return !!a && a.matches('textarea, input') && !document.getElementById('np-ov'); });
      if (typing) {
        seen.欄++;
        await p.evaluate((n) => window.__kb(n), KB); await p.waitForTimeout(480);
        const r = await p.evaluate(() => {
          const a = document.activeElement.getBoundingClientRect(), ov = document.activeElement.closest('#cs-pop, #pc-ov, .qd-ov');
          const H = ov ? ov.querySelector('.csp-head, .pc-head, .qd-title') : window.__parts().head, bar = ov ? null : window.__parts().bar;
          const hr = H ? H.getBoundingClientRect() : { top: 0, bottom: 0 }, br = bar && bar.getClientRects().length ? bar.getBoundingClientRect() : null, end = visualViewport.height;
          return { in: ov ? ov.id || 'ov' : '', top: a.top, bottom: a.bottom, ht: hr.top, hb: hr.bottom, end: br ? Math.min(br.top, end) : end, barOver: br ? br.bottom - end : 0 };
        });
        if (r.ht < -0.5 || r.hb > r.end) say(`キーボードで見出しが見えない（${r.ht}〜${r.hb}）`);
        if (r.top < r.hb - 1) say(`見出しに ${(r.hb - r.top).toFixed(0)}px 隠れる`);
        if (r.bottom > r.end + 1) say(`下に ${(r.bottom - r.end).toFixed(0)}px 隠れる${r.in ? `（${r.in}）` : ''}`);
        if (r.barOver > 1) say('下の帯がキーボードに隠れる');
        // 出したまま引いても見出しが外へ出ない: 見出しからも、収まっている中身からも引けない・見えている所がずれたら付いていく
        const d = await p.evaluate(async () => {
          const a = document.activeElement, ov = a.closest('#cs-pop, #pc-ov, .qd-ov'), H = ov ? ov.querySelector('.csp-head, .pc-head, .qd-title') : window.__parts().head;
          const box = a.closest('.view-body, .csp-body'), t0 = H.getBoundingClientRect().top; const held = (e) => { const t = new Touch({ identifier: 1, target: e, clientX: 9, clientY: 9 }), ev = new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }); e.dispatchEvent(ev); return ev.defaultPrevented; };
          window.__pan(40); await new Promise(r => setTimeout(r, 30)); const t1 = H.getBoundingClientRect().top; window.__pan(0); await new Promise(r => setTimeout(r, 30));
          return { qd: !!ov && ov.matches('.qd-ov'), still: box && box.scrollHeight <= box.clientHeight + 1 && !held(box), touch: held(H), by: t1 - t0 };
        });
        if (d.still) say('キーボードを出したまま、収まっている中身を引くと画面ごと動く');
        if (!d.qd && !d.touch) say('キーボードを出したまま、見出しから画面を引ける');
        if (!d.qd && Math.abs(d.by - 40) > 1) say(`キーボードを出したまま引くと、見出しが ${(40 - d.by).toFixed(0)}px 外へ出る`);
        if (OUT && shot && shots++ < 1) await p.screenshot({ path: `${OUT}/${shot}-kb.png`, clip: { x: 0, y: 0, width: w, height: h - KB } });
      }
      await p.evaluate(() => { document.activeElement && document.activeElement.blur(); window.__kb(0); const c = document.getElementById('cs-pop'); c && c._close && c._close(); document.querySelector('#pc-ov .pc-done')?.click(); document.querySelector('#np-ov .np-ok')?.click(); }); await p.waitForTimeout(260);
    }
  };
  // 上に重ねる物: 中の動く所を全部一番下まで動かして、見出しが動かないか
  const inner = async (o, at, sel, head, fill) => {
    seen.中の画面++;
    const r = await o.p.evaluate(async ([sel, head, fill]) => {
      const ov = document.querySelector(sel), H = ov && ov.querySelector(head); if (!H || !H.getClientRects().length) return 'なし';
      const box = fill && ov.querySelector(fill); if (box) { const d = document.createElement('div'); d.id = 'fx-in'; d.style.cssText = 'height:1500px; flex:none;'; box.appendChild(d); }
      for (let i = 0, was = NaN; i < 6;) { const y = H.getBoundingClientRect().top; i = y === was ? i + 1 : 0; was = y; await new Promise(r => setTimeout(r, 40)); } // 下から出てくる動きが終わってから測る
      const t0 = H.getBoundingClientRect().top; let n = 0;
      [ov, ...ov.querySelectorAll('*')].forEach(e => { if (/auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 4) { e.scrollTop = 99999; n++; } });
      await new Promise(r => setTimeout(r, 80)); const t1 = H.getBoundingClientRect().top; document.getElementById('fx-in')?.remove();
      return [t0, t1, n];
    }, [sel, head, fill]);
    if (r === 'なし') bad.push(`${at}: 見出しが見つからない`); else { if (!r[2]) bad.push(`${at}: 動く所が無い`); if (Math.abs(r[0] - r[1]) > 0.5) bad.push(`${at}: 見出しが ${r[0].toFixed(0)} → ${r[1].toFixed(0)}`); }
  };
  const format = async (t, size) => {
    const o = await open(...size, t), { p } = o, n = `${t} ${size[0]}`, big = size[0] === SIZES[0][0];
    await p.evaluate((t) => document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(), t); await p.waitForTimeout(700);
    if (t === 'deck') { // フリーは1枚の画面（動くのは欄の中だけ）
      await inner(o, `${n} フリー`, '#deck-ed', '.de-h', '.de-p'); const g = await p.evaluate(() => window.__page()); if (g.over > 0) bad.push(`${n}: ページが長い`); await o.ctx.close(); return;
    }
    await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.waitForTimeout(100);
    await screen(o, `${n} 書く画面`, size, big && `${t}-書く画面`);
    if (!big) await keyboard(o, `${n} 書く画面`, size, `${t}-書く画面`);
    if (big) {
      for (const k of ['rules', 'design', 'bulk']) {
        if (k === 'bulk' && !await p.evaluate(() => App.Creator.listTools().bulk)) continue;
        await p.evaluate((k) => App.CreatorMobile.openSheet(k), k); await p.waitForTimeout(450);
        await inner(o, `${n} シート ${k}`, '#cm-sheet', '.cm-sheet-head', '#cm-sheet-body'); await p.evaluate(() => App.CreatorMobile.closeSheet()); await p.waitForTimeout(150);
      }
    }
    await press(p, '.cs-eback, #cm-back-btn'); await p.waitForTimeout(650);
    await screen(o, `${n} 一覧`, size, big && `${t}-一覧`);
    await o.ctx.close();
  };
  // 他セットから追加・別のセットへ、マスを書く画面
  const others = async (size) => {
    const o = await open(...size, 'ほか'), { p } = o, n = `ほか ${size[0]}`;
    await p.evaluate(() => {
      const S = {}, M = {}; for (let i = 0; i < 30; i++) { const s = { title: 'セット' + i, createdAt: 1767000000000 - i, config: { mode: 'normal' }, questions: Array.from({ length: 30 }, (_, k) => ({ type: 'free_oral', q: `問題${k}`, correct: ['a'] })) }; S['k' + i] = s; M['k' + i] = App.Dashboard.buildSetMeta(s); }
      __fakeDb.ref('saved_sets/S').set(S); __fakeDb.ref('saved_sets_meta/S').set(M);
      App.Creator.loadSet('k0', S.k0);
    }); await p.waitForTimeout(800);
    await p.evaluate(() => App.SetMerge.open()); await p.waitForTimeout(600);
    await inner(o, `${n} 他セットから追加`, '#sm-overlay', '.ps-head');
    await press(p, '#sm-overlay .sm-set'); await p.waitForTimeout(500);
    await inner(o, `${n} 追加する問題`, '#sm-overlay', '.ps-head', '.sm-body');
    await p.evaluate(() => App.SetMerge.close()); await p.waitForTimeout(300);
    await press(p, '#cs-screen .cs-pickbtn'); await p.waitForTimeout(200); await press(p, '#cs-screen .cs-card .cs-card-in'); await p.waitForTimeout(200); await press(p, '#cs-screen .cs-send'); await p.waitForTimeout(700);
    await inner(o, `${n} 別のセットへ`, '#sm-overlay', '.ps-head');
    await o.ctx.close();
  };
  const o0 = await open(393, 793, '形式'); const types = await o0.p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled, .hidden)')].map(c => c.dataset.type)); await o0.ctx.close();
  if (types.length < 10) bad.push(`形式が ${types.length} しか見つからない`);
  const only = process.env.ONLY;
  const jobs = SIZES.flatMap(s => [['ほか', () => others(s)], ...types.map(t => [t, () => format(t, s)])]).filter(([n]) => !only || n === only);
  await Promise.all(Array.from({ length: +process.env.PAR || 3 }, async () => { for (let j; (j = jobs.shift());) { try { await j[1](); } catch (e) { bad.push(`${j[0]}: 止まった ${e.message.split('\n')[0]}`); } } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  if (!only) Object.entries({ 画面: types.length * 3, 欄: 10, 中の画面: 20 }).forEach(([k, v]) => { if (seen[k] < v) { bad.push(k); console.log(`NG 見た${k}が ${seen[k]}（${v} 以上のはず）`); } });
  console.log(`形式 ${types.length}・画面 ${seen.画面}・キーボードで見た欄 ${seen.欄}・中の画面 ${seen.中の画面}・だめな所 ${bad.length}`);
  if (bad.length) { if (!process.env.PRE) process.exit(1); } else console.log('fixed heading create ok');
})();
