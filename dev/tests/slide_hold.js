// 見張り: 画面が横に動いている間、下の帯・「…」・空の一覧の字・見出しが、止まっている時と同じ高さにある（2027-01-01 持ち主「なんか、一回下に引っ込む」）
//   動く画面の中の position: fixed は、端末の画面でなく動く画面を基準にする。qc_shell.js の ViewMove が、動く間だけ箱をそろえる
//   「新しいセット」に並ぶ全部の形式で（カードを足せば、ここでも自動で見る）、入る・書く画面へ・スワイプ（途中でやめる／戻る）・‹ を、1コマずつ測る。ほかの画面どうしの行き来も。
//     ・固定（fixed）と張り付き（sticky）の部品と見出しの上の端が、動く前か止まった後の場所から1pxもずれない（下に敷く一覧の写しも）
//     ・スワイプの下に見えている前の画面も、その画面を最後に見た時と同じ高さ
//     ・入ってくる1コマ目から、下の帯のボタンが止まった後と同じ（前に開いた形式の帯が見えない）
//   MODE=plain … そのまま / MODE=iphone … iPhone のように 100vh・100dvh が見えている高さより大きい端末（CSS の値を読み替えて作る）
//   使い方: MODE=iphone node dev/tests/slide_hold.js（ONLY=形式の名前、SHOT=フォルダ で動いている途中の写真も残す、PRE=1 は直す前も測れるように落とさない）
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const WK = process.env.BROWSER === 'webkit'; // iPhone と同じ描き方（WebKit）でも見られるように。指は画面の中で作った物で動かす
const pw = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const MODE = process.env.MODE || 'plain', OUT = process.env.SHOT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const W = 393, H = 793, TALL = 852 + 59;
let bad = []; let looks = 0;
const PAGE = () => {
  window.__qcShowRuleScreen = false;
  // 測る物: 見えている画面と一覧の写しの中の、fixed・sticky・見出し。名前は写しと元で同じになる
  const key = (e) => (e.id && e.id !== 'cs-screen' ? '#' + e.id : e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\s+/).filter(c => !/^(open|hidden|on|cs-dial-on)$/.test(c)).join('.'));
  window.__look = () => {
    const o = {};
    [...document.querySelectorAll('.view, .cs-ghost-list')].forEach(v => {
      if (!v.getClientRects().length) return;
      const ghost = v.classList.contains('cs-ghost-list') ? '写し ' : v.classList.contains('qc-under') ? '下の ' : '';
      const walk = (n) => { for (const e of n.children) {
        const c = getComputedStyle(e); if (c.display === 'none') continue;
        if (/^(fixed|sticky)$/.test(c.position) || e.matches('.view-header, .cs-head, #cm-edit-head, .cs-dialbtn, .ed-dialbtn')) o[ghost + (ghost === '写し ' ? '' : v.id + ' ') + key(e)] = +e.getBoundingClientRect().top.toFixed(1);
        walk(e);
      } };
      walk(v);
    });
    return o;
  };
  window.__bar = () => { const v = document.getElementById('creator-view'); return [...v.querySelectorAll('.cs-newbar button, .cm-bottom-bar button')].filter(b => b.getClientRects().length && !b.closest('.cs-fabs')).map(b => b.textContent.trim()).join('・'); };
  // 動きの間を1コマずつ
  //   混んでいると1コマが何百ミリ秒も空き、動き（0.3秒ほど）が丸ごと間に落ちる。画面の動きが付いた時に、その動きを始めから終わりまで10か所に動かしてそれぞれ測る（時計に頼らない）。コマごとの測りも今までどおり
  const shape = (t) => ({ t, at: window.__look(), bar: window.__bar(), in: !!document.querySelector('#creator-view.qc-enter'), x: [...document.querySelectorAll('.view, #cs-screen .cs-epage')].some(e => { if (!e.getClientRects().length) return false; const x = Math.abs(e.getBoundingClientRect().left); return x > 4 && x < innerWidth - 4; }) });
  const MOVE = '.view, .cs-epage, .cs-ghost-list', done = new WeakSet();
  const moving = () => document.getAnimations().filter(a => a.effect && a.effect.target && !a.effect.pseudoElement && a.effect.target.matches(MOVE) && a.effect.getKeyframes().some(k => k.transform || k.translate || k.left));
  const seek = () => {
    if (!window.__on) return;
    const now = moving().filter(a => !done.has(a) && a.playState !== 'finished'); if (!now.length) return;
    const was = now.map(a => { done.add(a); return a.currentTime; }), T = now.map(a => a.effect.getComputedTiming());
    for (let k = 0; k < 10; k++) { now.forEach((a, i) => { a.currentTime = T[i].delay + T[i].duration * (k + 0.5) / 10; }); window.__fr.push(shape(`動きの${k * 10 + 5}%・${Math.round(T[0].duration * (k + 0.5) / 10)}`)); }
    now.forEach((a, i) => { a.currentTime = was[i] || 0; });
  };
  // 測るのは次に描く直前（rAF）。付いたその場だと、アプリが同じコマの中で前の形式の部品を片付ける前の、画面に出ない姿を測ってしまう
  new MutationObserver(() => { if (window.__on && !window.__due) { window.__due = true; requestAnimationFrame(() => { window.__due = false; seek(); }); } }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  window.__rec = () => { const fr = [], t0 = performance.now(); window.__fr = fr; window.__on = true; const t = () => { if (!window.__on) return; fr.push(shape(Math.round(performance.now() - t0))); requestAnimationFrame(t); }; requestAnimationFrame(t); };
  // 止まったか: 画面の動きが残っておらず、続けて3コマ同じ
  window.__still = () => new Promise(res => { const t0 = performance.now(); let was = '', n = 0; const f = () => { const now = JSON.stringify(window.__look()); n = !moving().some(a => a.playState !== 'finished') && !document.querySelector('.view.qc-enter, .view.qc-leave') && now === was ? n + 1 : 0; was = now; if (n >= 3 || performance.now() - t0 > 8000) res(n >= 3); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
};
(async () => {
  const b = await (WK ? pw.webkit : pw.chromium).launch(!WK && fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (name) => {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: OUT ? 2 : 1, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.join(ROOT, 'dev/fakefb.js') }); await ctx.addInitScript(PAGE);
    await ctx.route(/gstatic|googleapis\.com|jsdelivr|googletagmanager/, r => r.abort());
    if (MODE === 'iphone') await ctx.route(/\.css(\?|$)/, r => {
      const f = path.join(ROOT, path.basename(new URL(r.request().url()).pathname));
      return fs.existsSync(f) ? r.fulfill({ contentType: 'text/css', body: fs.readFileSync(f, 'utf8').replace(/100d?vh/g, TALL + 'px') }) : r.abort();
    });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile, null, { timeout: 20000 }); await p.waitForTimeout(500);
    await p.evaluate(() => { App.State.currentShowId = 'S'; });
    const cdp = WK ? null : await ctx.newCDPSession(p);
    const touch = (type, x, y) => WK ? p.evaluate(([type, x, y]) => {
      if (type === 'touchStart') window.__tt = document.elementFromPoint(x, y);
      const e = new Event(type.toLowerCase(), { bubbles: true, cancelable: true }); const list = type === 'touchEnd' ? [] : [{ clientX: x, clientY: y, target: window.__tt }];
      Object.defineProperties(e, { touches: { value: list }, changedTouches: { value: list.length ? list : [{ clientX: window.__lx, clientY: window.__ly, target: window.__tt }] } }); if (list.length) { window.__lx = x; window.__ly = y; }
      window.__tt.dispatchEvent(e);
    }, [type, x, y]) : cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    // 動かす前・動いている間・止まった後を比べる
    const known = {}; // 一覧の写しは、最後に見た一覧と比べる
    const seen = {}; // スワイプの下の前の画面は、その画面を最後に見た時と比べる
    const keep = async () => Object.assign(seen, await p.evaluate(() => window.__look()));
    const watch = async (what, act, { ms = 520, enter } = {}) => {
      const before = await p.evaluate(() => window.__look());
      await p.evaluate(() => window.__rec());
      const shot = OUT ? (async () => { await p.waitForTimeout(110); await p.screenshot({ path: `${OUT}/${name}-${what}-途中.png` }); })() : null;
      await act(); await shot; await p.waitForTimeout(ms);
      if (!(await p.evaluate(() => window.__still()))) bad.push(`${name} ${what}: 8秒たっても止まらない`);
      const { after, fr, bar } = await p.evaluate(() => ({ after: window.__look(), on: window.__on = false, fr: window.__fr, bar: window.__bar() }));
      const tail = (k) => k.replace(/^\S+ /, '');
      [before, after].forEach(o => Object.keys(o).forEach(k => { if (k.startsWith('creator-view')) known[tail(k)] = o[k]; }));
      Object.assign(seen, before);
      const off = {};
      fr.forEach(f => Object.entries(f.at).forEach(([k, y]) => {
        looks++;
        const g = k.startsWith('写し ');
        const ok = (g ? [known[tail(k)]] : k.startsWith('下の ') ? [seen[tail(k)]] : [before[k], after[k]]).filter(v => v !== undefined);
        if (!ok.length) { if (!off[k]) off[k] = [f.t, '止まっている時には無い']; return; }
        const d = Math.min(...ok.map(v => Math.abs(v - y))); if (d > 1 && !(off[k] && off[k][2] >= d)) off[k] = [f.t, `${y}px（止まっている時 ${ok.join('/')}px）`, d];
      }));
      Object.assign(seen, after);
      Object.entries(off).forEach(([k, [t, w]]) => bad.push(`${name} ${what}: ${k} が ${w} ${t}ms`));
      if (enter && fr.length) { const odd = fr.find(f => f.in && f.bar !== bar); if (odd) bad.push(`${name} ${what}: 下の帯が途中で替わる ${odd.t}ms「${odd.bar}」→「${bar}」`); }
      if (fr.length < 4) bad.push(`${name} ${what}: コマが ${fr.length} しか測れない`);
      if (!fr.some(f => f.x)) bad.push(`${name} ${what}: 横に動いていない`);
      return fr;
    };
    const drag = async (x1, up = true) => { await touch('touchStart', 40, 420); for (let i = 1; i <= 8; i++) { await touch('touchMove', 40 + (x1 - 40) * i / 8, 420); await p.waitForTimeout(22); } if (up) await touch('touchEnd'); };
    const back = async (sel) => p.evaluate((s) => document.querySelector(s).click(), sel);
    return { ctx, p, watch, drag, back, keep };
  };
  const state = (p) => p.evaluate(() => { const v = [...document.querySelectorAll('.view')].find(v => !v.classList.contains('hidden')); return v.id === 'creator-view' ? ((document.body.classList.contains('cs-on') ? App.CreatorScript.pageOpen : App.CreatorMobile.screen === 'edit') ? '書く画面' : '一覧') : v.id; });
  const must = async (o, name, what, want) => { const s = await state(o.p); if (s !== want) bad.push(`${name} ${what}: ${want} のはずが ${s}`); return s === want; };

  // ---------- 形式ごと ----------
  const format = async (t, prev) => {
    const o = await open(t), { p, watch, drag, back } = o;
    const card = (x) => p.evaluate((x) => document.querySelector(`#select-type-view .type-select-card[data-type="${x}"]`).click(), x);
    await p.evaluate(() => App.Ui.showView('select-type-view')); await p.waitForTimeout(450);
    // 前に別の形式を開いた後でも
    await card(prev); await p.waitForTimeout(600); await p.evaluate(() => App.Ui.showView('select-type-view')); await p.waitForTimeout(500);
    await watch('入る', () => card(t), { enter: true });
    const NEW = () => p.evaluate(() => [...document.querySelectorAll('#creator-view .cs-new')].find(b => b.getClientRects().length).click());
    const blur = async () => { await p.evaluate(() => { document.activeElement && document.activeElement.blur(); }); await p.waitForTimeout(150); };
    // 書く画面から始まる（write_first）。一覧をまだ一度も見ていない時のスワイプも
    // フリーは一覧と書く画面が1つ（where は一覧）なので、一覧の分だけ
    if (t !== 'deck' && await must(o, t, '入る', '書く画面')) { await blur(); await watch('開いてすぐスワイプで戻る', () => drag(300)); }
    if (t !== 'deck' && await must(o, t, '開いてすぐスワイプで戻る', '一覧')) {
      await watch('書く画面へ', NEW); await must(o, t, '書く画面へ', '書く画面'); await blur();
      await watch('書く画面のスワイプをやめる', () => drag(110)); await must(o, t, '書く画面のスワイプをやめる', '書く画面');
      await watch('書く画面からスワイプで戻る', () => drag(300)); await must(o, t, '書く画面からスワイプで戻る', '一覧');
      await watch('もう一度 書く画面へ', NEW); await blur();
      await watch('書く画面の ‹', () => p.evaluate(() => [...document.querySelectorAll('.cs-eback, #cm-back-btn')].find(b => b.getClientRects().length).click())); await must(o, t, '書く画面の ‹', '一覧');
    }
    if (await state(p) === '一覧') {
      await watch('一覧のスワイプをやめる', () => drag(110)); await must(o, t, '一覧のスワイプをやめる', '一覧');
      await watch('一覧からスワイプで戻る', () => drag(300)); await must(o, t, '一覧からスワイプで戻る', 'select-type-view');
      await card(t); await p.waitForTimeout(600); if (t !== 'deck') await p.evaluate(() => [...document.querySelectorAll('.cs-eback, #cm-back-btn')].find(b => b.getClientRects().length).click()); await p.waitForTimeout(600);
    }
    if (await state(p) === '一覧') { await watch('一覧の ‹', () => back(BACKBTN)); }
    await o.ctx.close();
  };
  // 一覧の ‹（一覧の作りで場所が違う）
  const BACKBTN = 'body.cs-on #cs-screen .cs-back, body:not(.cs-on) #creator-back-btn';

  // ---------- 長い一覧を途中まで動かしてから・画面どうし ----------
  const others = async () => {
    const o = await open('ほか'), { p, watch, drag, back, keep } = o;
    const long = async (qs, conf) => { await p.evaluate(() => App.Dashboard.openSavedItems()); await p.waitForTimeout(600); await keep(); return p.evaluate(([qs, conf]) => { App._creatorFrom = 'saved-items-view'; App.Dashboard.openSavedItems(); App.Creator.loadSet('L', { title: '長い', createdAt: 1767000000000, config: conf, questions: qs }); }, [qs, conf]); };
    const N = (f) => Array.from({ length: 30 }, (_, i) => f(i));
    for (const [n, qs] of [['一問一答30問', N(i => ({ type: 'free_oral', q: `問題${i + 1}`, correct: ['答え'] }))], ['択一30問', N(i => ({ type: 'choice_single', q: `問題${i + 1}`, c: ['あ', 'い'], correct: [0] }))]]) {
      await long(qs, { mode: 'normal' }); await p.waitForTimeout(700);
      const Y = () => p.evaluate(() => App.Ui.scrollOf(document.getElementById('creator-view')));
      await p.evaluate(() => App.Ui.scrollTo(document.getElementById('creator-view'), 600)); const y = await Y(); if (y < 500) bad.push(`${n}: 動かせない（${y}）`);
      await p.waitForTimeout(100);
      await watch(`${n} 途中からスワイプをやめる`, () => drag(110));
      const y2 = await Y(); if (y2 !== y) bad.push(`${n}: スワイプをやめたら一覧の場所が ${y} → ${y2}`);
      await watch(`${n} 途中から書く画面へ`, () => p.evaluate(() => [...document.querySelectorAll('#cs-screen .cs-new')].find(b => b.getClientRects().length).click()));
      await p.evaluate(() => document.activeElement && document.activeElement.blur()); await p.waitForTimeout(150);
      await watch(`${n} 書く画面からスワイプで戻る`, () => drag(300));
      const y3 = await Y(); if (Math.abs(y3 - y) > 1) bad.push(`${n}: 書く画面から戻ったら一覧の場所が ${y} → ${y3}`);
      await watch(`${n} 途中から ‹`, () => back('#cs-screen .cs-back')); await must(o, 'ほか', `${n} ‹`, 'saved-items-view');
    }
    const go = (id) => () => p.evaluate((id) => App.Ui.showView(id), id);
    for (const id of ['host-main-menu-view', 'select-type-view', 'host-main-menu-view', 'saved-items-view', 'host-main-menu-view', 'public-sets-view', 'host-main-menu-view', 'sound-library-view', 'host-main-menu-view', 'host-control-view', 'host-main-menu-view', 'host-login-view', 'host-main-menu-view']) await watch(`→ ${id}`, go(id));
    for (const id of ['select-type-view', 'saved-items-view', 'public-sets-view', 'sound-library-view']) {
      await go(id)(); await p.waitForTimeout(500);
      await watch(`${id} のスワイプをやめる`, () => drag(110)); await must(o, 'ほか', `${id} のスワイプをやめる`, id);
      await watch(`${id} からスワイプで戻る`, () => drag(300)); await must(o, 'ほか', `${id} からスワイプで戻る`, 'host-main-menu-view');
    }
    await o.ctx.close();
  };

  const o0 = await open('形式'); const types = await o0.p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled)')].filter(c => !c.classList.contains('hidden')).map(c => c.dataset.type)); await o0.ctx.close();
  if (types.length < 10) bad.push(`形式が ${types.length} しか見つからない`);
  const only = process.env.ONLY; const jobs = types.map((t, i) => [t, () => format(t, types[(i + 1) % types.length])]).concat([['ほか', others]]).filter(([n]) => !only || n === only);
  await Promise.all(Array.from({ length: +process.env.PAR || 3 }, async () => { for (let j; (j = jobs.shift());) {
    try { await j[1](); } catch (e) { bad.push(`${j[0]}: 止まった ${e.message.split('\n')[0]}`); }
  } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(`${MODE}: 形式 ${types.length}・測った数 ${looks}・ずれ ${bad.length}`);
  if (bad.length) { if (!process.env.PRE) process.exit(1); } else console.log('slide hold ok');
})();
