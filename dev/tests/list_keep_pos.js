// 確認用: スマホの作る画面で、一覧の下の方の問題を開いて戻っても、一覧が Q1 まで戻らない
//   （2026-12-28 持ち主「押したら上まで行かされるの困る」— 一問一答で Q24 を開いて「完了」で戻ると、なめらかに Q1 まで流れていた）
//   一問一答（右から入る書く画面）と択一（入力画面が右から入る）の両方で、「完了」「‹」と、上へで動かしてから戻る時を見る
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const kind of ['free', 'choice']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((kind) => {
      window.App.State.currentShowId = 'S';
      const qs = [];
      for (let i = 0; i < 40; i++) {
        const long = '問題の文がふつうの長さで二行くらいになるように少しだけ長めに書いておく'.slice(0, 10 + (i % 4) * 8);
        qs.push(kind === 'free'
          ? { type: 'free_written', q: `Q${i + 1} ${long}`, correct: ['こたえ' + (i + 1)], points: 1 }
          : { type: 'choice', q: `Q${i + 1} ${long}`, c: ['出前', 'コンビニ'], correct: [1] });
      }
      const set = { title: kind === 'free' ? '一問一答' : '2択', createdAt: Date.now(), config: { mode: 'normal' }, questions: qs };
      window.__fakeDb.ref('saved_sets/S/k0').set(set);
      window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
      localStorage.setItem('qc_meta_bf1_S', '1');
    }, kind);
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
    await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
    await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click());
    await p.waitForSelector('#cs-screen .cs-card .cs-card-in', { state: 'visible' }); await p.waitForTimeout(600);
    // Q24 が画面の真ん中あたりに来るまで一覧を下げる
    const toQ24 = () => p.evaluate(() => {
      const c = document.querySelectorAll('#cs-screen .cs-card')[23];
      const v = document.getElementById('creator-view'), U = window.App.Ui;
      U.scrollTo(v, c.getBoundingClientRect().top + U.scrollOf(v) - 300);
      return Math.round(U.scrollOf(v));
    });
    const look = (i) => p.evaluate((i) => {
      const c = document.querySelectorAll('#cs-screen .cs-card')[i];
      const r = c.getBoundingClientRect();
      return { y: Math.round(window.App.Ui.scrollOf(document.getElementById('creator-view'))), seen: r.top >= document.querySelector('#cs-screen .cs-head').getBoundingClientRect().bottom && r.bottom <= document.querySelector('#cs-screen .cs-newbar').getBoundingClientRect().top, list: !document.querySelector('#creator-view').classList.contains('cm-edit') && !document.querySelector('#cs-screen .cs-epage.open') };
    }, i);
    const open = (i) => p.evaluate((i) => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[i].click(), i);
    const sel = kind === 'free'
      ? { done: '#cs-screen .cs-next', back: '#cs-screen .cs-eback', up: '#cs-screen .cs-mv[data-d="-1"]' }
      : { done: '#cm-next-btn', back: '#cm-back-btn', up: '#cm-edit-head .cm-mv[data-d="-1"]' };
    const res = [];
    for (const how of ['完了', '‹']) {
      const y0 = await toQ24(); await p.waitForTimeout(200);
      await open(23); await p.waitForTimeout(700);
      await p.evaluate((s) => document.querySelector(s).click(), how === '完了' ? sel.done : sel.back);
      await p.waitForTimeout(1200);
      const r = await look(23);
      res.push(`${how}=${r.list ? '' : '一覧に戻らない '}${Math.abs(r.y - y0) < 5 ? '同じ' : `ずれ(${y0}→${r.y})`}${r.seen ? '' : ' Q24見えない'}`);
    }
    // 上へを2回押して Q22 にしてから戻る → 動かした問題（Q22 の場所）が見える
    await toQ24(); await p.waitForTimeout(200);
    await open(23); await p.waitForTimeout(700);
    for (let k = 0; k < 2; k++) { await p.evaluate((s) => document.querySelector(s).click(), sel.up); await p.waitForTimeout(200); }
    await p.evaluate((s) => document.querySelector(s).click(), sel.back); await p.waitForTimeout(1200);
    const r = await look(21);
    const moved = await p.evaluate(() => (document.querySelectorAll('#cs-screen .cs-card')[21].textContent || '').includes('Q24'));
    res.push(`上へ2回=${moved ? 'Q22の場所に' : '動いていない'}${r.seen ? '見える' : '見えない'}`);
    out.push(`${kind}: ${res.join(' ')}`);
    await ctx.close();
  }
  await b.close();
  console.log(out.join(' | '));
})();
