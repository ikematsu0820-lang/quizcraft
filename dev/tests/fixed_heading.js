// 確認用: メニュー・新しいセット・保存したセット・みんなのセット・サウンド編集の5つの画面で、見出しは動かず、下の中身だけが動く
//   （2026-12-31 持ち主の録画「どうして上側がかくかくしないの？」→「5つの画面を直して」）
//   本当に指で引いて（PCはホイールで）1コマずつ見る。
//     ・見出しの上の端は 0 から1pxも動かない（指を見出しに置いて引いても）
//     ・中身が（下の余白20pxも入れて）収まる画面は、中身も動かない　・収まらない画面は一番下まで動き、最後の行が全部見える
//     ・指の端末では、見出しを押すと一番上へ戻る（見出しの中のボタンでは戻らない）
//     ・ページそのもの（window）は動かない　・横にはみ出さない
//   PRE=1 は直す前の画面も測れるように、合っているかを見ない。SHOT=フォルダ で写真も残す
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const OUT = process.env.SHOT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const VIEWS = {
  menu: ['host-main-menu-view', () => window.App.Dashboard.enter()],
  type: ['select-type-view', () => window.App.Ui.showView('select-type-view')],
  saved: ['saved-items-view', () => window.App.Dashboard.openSavedItems()],
  public: ['public-sets-view', () => window.App.PublicSets.open()],
  sound: ['sound-library-view', () => document.getElementById('menu-btn-sound-library').click()],
};
// [幅, 高さ, 名前]
const SIZES = [[393, 793, 'iPhone'], [375, 667, '小さいスマホ'], [844, 390, '横向き'], [768, 1024, 'タブレット'], [1280, 800, 'PC']];
const seed = (many) => {
  const n = many ? 30 : 2;
  window.App.State.currentShowId = 'S';
  localStorage.setItem('qc_meta_bf1_S', '1');
  const sets = {}, meta = {}, pub = {}, pool = {};
  for (let i = 0; i < n; i++) {
    const s = { title: `セット${i + 1}`, createdAt: 1767000000000 - i * 86400000, config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'どっち', c: ['出前', 'コンビニ'], correct: [1] }], ...(many && i % 5 === 0 ? { folder: '年末' } : {}) };
    sets['k' + i] = s; meta['k' + i] = window.App.Dashboard.buildSetMeta(s);
    pub['U_' + i] = { title: `みんなの${i + 1}`, author: 'たろう', auto: true, typeCat: 'choice', format: '択一', qCount: 5, plays: i, updatedAt: 1767000000000 - i * 86400000, createdAt: 1767000000000, ownerShow: 'U' };
    pool['p' + i] = { name: `音${i + 1}`, at: 1767000000000 - i, data: 'data:audio/wav;base64,' + i };
  }
  window.__fakeDb.ref('saved_sets/S').set(sets); window.__fakeDb.ref('saved_sets_meta/S').set(meta);
  window.__fakeDb.ref('public_sets_meta').set(pub);
  window.__fakeDb.ref('sound_library/custom').set(pool);
};
const REC = () => {
  // 見出し・中身の一番上と一番下の場所を1コマずつ
  window.__look = (id) => {
    const v = document.getElementById(id), h = v.querySelector('.view-header'), b = [...v.children].find(e => e !== h && e.getClientRects().length);
    const first = [...b.children].find(e => e.getClientRects().length) || b;
    const all = [...b.querySelectorAll('*')].filter(e => e.getClientRects().length); const low = Math.max(...all.map(e => e.getBoundingClientRect().bottom));
    return { h: +h.getBoundingClientRect().top.toFixed(1), hb: +h.getBoundingClientRect().bottom.toFixed(1), c: +first.getBoundingClientRect().top.toFixed(1), low: +low.toFixed(1), win: +window.scrollY.toFixed(1) };
  };
  window.__rec = (id, ms) => new Promise(res => { const t0 = performance.now(), fr = []; const t = () => { fr.push(window.__look(id)); if (performance.now() - t0 < ms) requestAnimationFrame(t); else res(fr); }; requestAnimationFrame(t); });
};
const bad = []; const lines = [];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const one = async ([w, h], many) => {
    const lines = [];
    const mob = w < 768 || h < 500;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: mob ? 2 : 1, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: FAKEFB }); await ctx.addInitScript(REC);
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', w, e.message));
    await p.route(/gstatic\.com\/firebase|jsdelivr|googletagmanager/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(seed, many);
    const cdp = await ctx.newCDPSession(p);
    const drag = async (y, dy) => {
      if (!mob) { await p.mouse.move(w / 2, y); for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, -dy / 10); await p.waitForTimeout(16); } return; }
      const T = (type, yy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: w / 2, y: yy }] });
      await T('touchStart', y); for (let i = 1; i <= 10; i++) { await T('touchMove', y + dy * i / 10); await p.waitForTimeout(16); } await T('touchEnd');
    };
    for (const [k, [id, open]] of Object.entries(VIEWS)) {
      await p.evaluate(open); await p.waitForTimeout(900);
      const at = `${w}x${h} ${k}${many ? ' 多い' : ''}`;
      const m0 = await p.evaluate((id) => window.__look(id), id);
      const page = await p.evaluate(() => ({ sh: document.documentElement.scrollHeight, ih: window.innerHeight, sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
      if (OUT) await p.screenshot({ path: `${OUT}/${k}-${w}${many ? '-many' : ''}-1.png` });
      const move = async (y, dy) => { const [fr] = await Promise.all([p.evaluate(([id, ms]) => window.__rec(id, ms), [id, 500]), (async () => { await p.waitForTimeout(40); await drag(y, dy); })()]); return fr; };
      const span = (fr, key) => { const v = fr.map(f => f[key]); return +(Math.max(...v) - Math.min(...v)).toFixed(1); };
      const up = await move(h * 0.8, -h * 0.5); const down = await move(h * 0.45, h * 0.5); const onHead = await move(m0.h + 26, h * 0.4);
      // 一番下まで
      const from = Math.min(h * 0.85, await p.evaluate((id) => document.querySelector(`#${id} > .view-body`).getBoundingClientRect().bottom - 8, id)); // 下に帯のある画面は、その上から引く
      let last = null; for (let i = 0; i < 40; i++) { await drag(from, -h * 0.7); await p.waitForTimeout(mob ? 40 : 10); const l = await p.evaluate((id) => window.__look(id), id); if (last && l.c === last.c) { if (i > 2) break; } last = l; }
      await p.waitForTimeout(500); const end = await p.evaluate((id) => window.__look(id), id);
      if (OUT) await p.screenshot({ path: `${OUT}/${k}-${w}${many ? '-many' : ''}-2.png` });
      const fits = m0.low + (process.env.PRE ? 0 : 20) <= h; const head = Math.max(span(up, 'h'), span(down, 'h'), span(onHead, 'h'), Math.abs(end.h - m0.h)); const cont = Math.max(span(up, 'c'), Math.abs(end.c - m0.c)); const win = Math.max(span(up, 'win'), span(down, 'win'), span(onHead, 'win'), end.win);
      lines.push(`${at}: 見出し ${m0.h}→動き${head} / 中身 ${fits ? '収まる' : '長い'} 動き${cont} / 下の端 ${end.low}(${h}) / ページ ${page.sh}/${page.ih} 動き${win} 幅 ${page.sw}/${page.iw}`);
      if (head > 0) bad.push(`${at}: 見出しが ${head}px 動く`);
      if (win > 0) bad.push(`${at}: ページが ${win}px 動く`);
      if (fits && cont > 0) bad.push(`${at}: 収まるのに ${cont}px 動く`);
      if (!fits && cont < 1) bad.push(`${at}: 長いのに動かない`);
      if (end.low > h + 0.5) bad.push(`${at}: 一番下が ${end.low - h}px 見えない`);
      if (page.sw > page.iw) bad.push(`${at}: 横に ${page.sw - page.iw}px はみ出す`);
    }
    // 長い一覧: シートを出して閉じても同じ所・後ろは動かない・画面を離れる動きの間も同じ所・フォルダを開くと一番上・削除のあとの帯に最後の行が隠れない
    if (many && !process.env.PRE) {
      const top = () => p.evaluate(() => document.querySelector('#saved-items-view > .view-body').scrollTop);
      await p.evaluate(VIEWS.saved[1]); await p.waitForTimeout(700);
      await p.evaluate(() => { document.querySelector('#saved-items-view > .view-body').scrollTop = 300; });
      const y0 = await top();
      await p.evaluate(() => document.querySelectorAll('#dash-set-list .dash-list-item')[8].click()); await p.waitForSelector('#item-menu-modal'); await p.waitForTimeout(450);
      await drag(h * 0.3, -h * 0.2); await p.waitForTimeout(200); const y1 = await top();
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); const y2 = await top();
      if (y0 !== y1 || y0 !== y2) bad.push(`${w}x${h} シート: 後ろが動く ${y0}→${y1}→${y2}`);
      if (OUT) await p.screenshot({ path: `${OUT}/saved-${w}-many-mid.png` });
      if (w < 768) {
        const lv = await p.evaluate(async () => { window.App.Dashboard.enter(); const v = document.getElementById('saved-items-view'); const o = []; for (let i = 0; i < 6; i++) { await new Promise(r => requestAnimationFrame(r)); if (v.classList.contains('qc-leave')) o.push([v.querySelector('.view-body').scrollTop, v.querySelector('.view-header').getBoundingClientRect().top, getComputedStyle(v).display]); } return o; });
        if (!lv.length || lv.some(x => x[0] !== y0 || x[1] !== 4 || x[2] !== 'flex')) bad.push(`${w}x${h} 離れる動き: ${JSON.stringify(lv.slice(0, 3))}`);
        await p.waitForTimeout(500); await p.evaluate(VIEWS.saved[1]); await p.waitForTimeout(700);
        const re = await top(); if (re !== 0) bad.push(`${w}x${h} 開き直し: 一番上でない ${re}`);
      }
      // 見出しを押すと一番上へ（指の端末だけ。見出しの中のボタンでは戻らない）
      for (const [k, [id, open]] of Object.entries(VIEWS)) {
        await p.evaluate(open); await p.waitForTimeout(700);
        const go = (s) => p.evaluate(([id, s]) => { const b = document.querySelector(`#${id} > .view-body`); if (s) b.scrollTop = 400; return b.scrollTop; }, [id, s]);
        const from = await go(true); if (!from) continue;
        const pt = await p.evaluate((id) => { const r = document.querySelector(`#${id} > .view-header :is(h2, h3)`).getBoundingClientRect(); return [r.left + 20, r.top + r.height / 2]; }, id);
        if (mob) await p.touchscreen.tap(...pt); else await p.mouse.click(...pt);
        await p.waitForTimeout(1000); const to = await go(false);
        if (to !== (mob ? 0 : from)) bad.push(`${w}x${h} ${k} 見出しを押す: ${from}→${to}`);
      }
      if (mob) {
        await p.evaluate(VIEWS.saved[1]); await p.waitForTimeout(700); await p.evaluate(() => { document.querySelector('#saved-items-view > .view-body').scrollTop = 400; });
        await p.tap('#sv-bar .sv-more'); await p.waitForTimeout(800); const n = await top(); if (n !== 400) bad.push(`${w}x${h} 「…」で動く 400→${n}`);
        await p.keyboard.press('Escape'); await p.waitForTimeout(400);
      }
      await p.evaluate(VIEWS.saved[1]); await p.waitForTimeout(700);
      await p.evaluate(() => { document.querySelector('#saved-items-view > .view-body').scrollTop = 200; document.querySelector('#dash-set-list .dash-folder').click(); }); await p.waitForTimeout(300);
      const f = await top(); if (f !== 0) bad.push(`${w}x${h} フォルダ: 一番上でない ${f}`);
      await p.evaluate(() => { window.App.Dashboard._folder = null; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(200);
      const un = await p.evaluate(() => { const b = document.createElement('div'); b.id = 'sv-undo'; b.className = 'sv-undo'; b.textContent = '削除'; document.body.appendChild(b); const y = document.querySelector('#saved-items-view > .view-body'); y.scrollTop = 99999; const l = [...document.querySelectorAll('#dash-set-list .dash-list-item')].pop().getBoundingClientRect().bottom; const t = b.getBoundingClientRect().top; b.remove(); return [Math.round(l), Math.round(t)]; });
      if (un[0] > un[1]) bad.push(`${w}x${h} 元に戻すの帯に最後の行が隠れる ${un}`);
    }
    await ctx.close();
    return lines;
  };
  // 同時に2つずつ（1つずつだと遅い。多すぎるとコマが落ちて測れない）
  const jobs = SIZES.flatMap(s => [[s, false], [s, true]]); const outs = [];
  await Promise.all([0, 1].map(async () => { while (jobs.length) { const [s, m] = jobs.shift(); outs.push([SIZES.indexOf(s) * 2 + m, await one(s, m)]); } }));
  outs.sort((a, b) => a[0] - b[0]).forEach(o => lines.push(...o[1]));
  console.log(lines.join('\n'));
  console.log(bad.length ? 'NG ' + bad.join('\nNG ') : 'fixed heading ok');
  await b.close();
  if (bad.length && !process.env.PRE) process.exit(1);
})();
