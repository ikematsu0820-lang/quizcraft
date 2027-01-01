// 見張り: 作る画面のお知らせ（「2問を追加しました」など）が、下の帯・「…」のボタンに重ならない（2027-01-01 持ち主）
//   「新しいセット」に並ぶ全部の形式（足せば自動で見る） × 問題一覧・書く画面 × スマホ・小さいスマホ・PC。帯の高さは形式で違う（1段・2段・なし）
//   出力: 全部よければ「toast seat ok」。SHOT=フォルダ で写真も
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..'), OUT = process.env.SHOT || ''; if (OUT) fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const bad = []; let n = 0;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: path.join(ROOT, 'dev/fakefb.js') }); await ctx.addInitScript(() => { window.__qcShowRuleScreen = false; });
    await ctx.route(/gstatic|googleapis\.com|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForFunction(() => window.App && App.Creator && App.CreatorMobile, null, { timeout: 20000 }); await p.waitForTimeout(500);
    await p.evaluate(() => { App.State.currentShowId = 'S'; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(450);
    return p;
  };
  const press = (p, sel) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find(b => b.getClientRects().length); if (e) e.click(); return !!e; }, sel);
  const look = async (p, tag) => {
    n++; await p.waitForFunction(() => !document.querySelector('.cm-slide-in, .cm-slide-out, .qc-enter, .qc-leave, .cs-ghost-list')); // 画面の動きが終わってから
    const r = await p.evaluate(() => {
      App.Ui.showToast('2問を追加しました'); document.querySelector('.toast-msg').getAnimations().forEach(a => { a.pause(); a.currentTime = 450; }); // 出る動きが終わった所で止めて、その場で測る（混んでいても、消える前に測れる）
      const t = document.querySelector('.toast-msg').getBoundingClientRect(), out = [];
      if (t.top < 0 || t.bottom > innerHeight || t.left < 0 || t.right > innerWidth) out.push('画面の外');
      const phone = innerWidth < 768, fixed = (e) => { for (; e && e !== document.body; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return e; return null; };
      // スマホは、画面に留めてあるボタンと見出し（中身と一緒に動く物の上に重なるのはよい）。PCは全部のボタン
      [...document.querySelectorAll('button, .view-header, .cs-head')].filter(e => getComputedStyle(e).visibility !== 'hidden').filter(e => !phone || e.id !== 'creator-view' && fixed(e) && !fixed(e).matches('#cs-screen, .cs-epage') && Number(getComputedStyle(e).opacity) > 0.1).forEach(e => { const s = e.getBoundingClientRect(); if (s.width && s.height && s.left < t.right && s.right > t.left && s.top < t.bottom && s.bottom > t.top) out.push(`${e.id || e.textContent.trim().slice(0, 12) || e.className} に重なる`); });
      const deck = document.querySelector('#creator-view.deck-on .de-mid'); // フリーは下が全部押す物なので、画面の絵の上に出す
      if (deck) { const s = deck.getBoundingClientRect(); if (t.top < s.top - 1 || t.bottom > s.bottom + 1) out.push('画面の絵の外'); }
      else if (phone) { const f = [...document.querySelectorAll('.cs-newbar, .cm-bottom-bar, .cs-ebar, .cs-dialbtn')].map(e => e.getBoundingClientRect()).filter(s => s.height && s.bottom > innerHeight / 2).map(s => s.top); const gap = (f.length ? Math.min(...f) : innerHeight) - t.bottom; if (gap > 24) out.push(`下の帯から離れすぎ ${Math.round(gap)}px`); }
      return out;
    });
    if (r.length) bad.push(`${tag}: ${r.join('・')}`);
    if (OUT) await p.screenshot({ path: `${OUT}/${tag.replace(/[ /]/g, '-')}.png` });
  };
  const p0 = await open(390, 844), types = await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled)')].map(c => c.dataset.type)); await p0.context().close();
  if (types.length < 10) bad.push(`形式が ${types.length} しか見つからない`);
  const jobs = []; for (const s of [[390, 844], [375, 667], [1280, 800]]) for (const t of types) jobs.push([s, t]);
  await Promise.all(Array.from({ length: 3 }, async () => { const pages = {}; for (let j; (j = jobs.shift());) {
    const [[w, h], t] = j;
    try {
      const p = pages[w] = pages[w] || await open(w, h);
      await p.evaluate(() => { App.Creator.hasUnsavedWork = () => false; App.Ui.showView('select-type-view'); }); await p.waitForTimeout(420);
      await press(p, `#select-type-view .type-select-card[data-type="${t}"]`); await p.waitForTimeout(500);
      await look(p, `${w} ${t} 開いた時`); // スマホは書く画面、PCは全部
      if (w < 768) { await press(p, '.cs-eback, #cm-back-btn'); await p.waitForTimeout(450); await look(p, `${w} ${t} 一覧`); }
    } catch (e) { bad.push(`${w} ${t}: 止まった ${e.message.split('\n')[0]}`); }
  } }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `toast seat NG ${bad.length}/${n}` : `toast seat ok ${n}`);
  if (bad.length) process.exit(1);
})();
