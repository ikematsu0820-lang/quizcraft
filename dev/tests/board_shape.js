// 確認用: 作る画面の盤・右上の小さな絵・大きなプレビュー・本番のモニターで、マスの数と列が同じ（2026-12-31 持ち主「なんで、右上と一致しないんだろうね？」— 3×8 の盤が、絵だけ5マスだった）
//   縦×横を変えた時・書く行の数を変えた時・はさみ／4つ並べ／決めていない盤・ジャンル×点・択一と並べ替え・スマホ
//   どれも panel_board.js の layout が決める。別の所で数え始めると、ここで落ちる
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (o) => {
    const ctx = await b.newContext(o);
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(900);
    return p;
  };
  // 描いてある盤のマスの数と列（モニターの画面。ジャンル×点は見出しの段を除く。択一・並べ替えは選択肢）
  const READ = `(doc) => {
    const cols = (e) => doc.defaultView.getComputedStyle(e).gridTemplateColumns.split(' ').length;
    const g = doc.querySelector('.pbv-grid');
    if (g) { const c = cols(g), head = g.querySelectorAll('.pbv-cat, .pbq-cat, [class*="cat"]').length; return (g.children.length - head) + '/' + c; }
    const it = [...doc.querySelectorAll('.c-area > .choice-item')];
    return it.length ? it.length + '/' + cols(it[0].parentNode) : 'なし';
  }`;
  // 絵は少し遅れて描くので、下の盤と同じ数になるまで待つ（6秒たっても違えば、その数を出す）
  const thumb = async (p, s, want) => {
    let r;
    for (let i = 0; i < 30; i++) {
      r = await p.evaluate(([s, R]) => { const f = document.querySelector(s + ' iframe'); return f && f.contentDocument ? eval(R)(f.contentDocument) : 'なし'; }, [s, READ]);
      if (r.split('/')[0] === String(want.n) && (!want.c || r.split('/')[1] === String(want.c))) return r;
      await p.waitForTimeout(200);
    }
    return r;
  };
  // 作る画面の盤（択一・並べ替えは、書く行の数と決めた列）
  const board = (p) => p.evaluate(() => {
    const n = document.querySelector('#pb-list') ? document.querySelectorAll('.pbg-num:not(.ig-grid) .pbg-cell').length : document.querySelectorAll('.pbq-item').length || document.querySelectorAll('.choice-row, .sort-row').length;
    const d = App.Data.currentDesign || {};
    const c = document.querySelector('#pb-list') ? App.PanelBoard.boardSize().cols : document.querySelectorAll('.pbq-genre').length || parseInt(d.gridCols) || 0;
    return { n, c };
  });
  const setN = (p, id, v) => p.evaluate(([id, v]) => { const e = document.getElementById(id); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }, [id, v]);
  const size = async (p, k, r, c) => { await setN(p, k + '-rows', r); await setN(p, k + '-cols', c); await p.waitForTimeout(400); };
  const cell = async (p, k) => { await p.evaluate((k) => document.querySelector(`.pbg-num .pbg-cell[data-k="${k}"]`).click(), k); await p.waitForTimeout(150); };
  // 書いた行だけ答えを入れる
  const write = (p, ks) => p.evaluate((ks) => {
    const put = (e, v) => { if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
    put(document.getElementById('question-text'), '魚の名前は？');
    const rows = [...document.querySelectorAll('#pb-list .pb-row, .pbq-item, .choice-row, .sort-row')];
    rows.forEach((r, i) => {
      if (ks && !ks.includes(i)) return;
      put(r.querySelector('.pb-answer, .pbq-a, .choice-text-input, .sort-text-input'), '答え' + i);
      put(r.querySelector('.pb-pq, .pbq-q'), '問い' + i); put(r.querySelector('.pb-label'), 'マス' + i); put(r.querySelector('.sort-order-input'), String(i + 1));
    });
    document.querySelectorAll('.pbq-gname, .pbq-genre input[type=text], .pbq-genre .pbq-cat').forEach((e, i) => put(e, 'ジャンル' + i));
    const ck = document.querySelector('.choice-row .choice-correct-chk'); if (ck) { ck.checked = true; ck.dispatchEvent(new Event('change', { bubbles: true })); }
  }, ks || null);
  let bad = 0;
  const say = (name, got, n, c) => {
    const want = c ? `${n}/${c}` : null; // 縦×横を決めていない盤は、マスの数だけくらべる
    const ok = Object.values(got).every(v => (want ? v === want : String(v).split('/')[0] === String(n)));
    if (!ok) bad++;
    console.log(`${ok ? 'ok' : 'NG'}  ${name}: 下=${n}${c ? '/' + c : ''} ${Object.entries(got).map(([k, v]) => `${k}=${v}`).join(' ')}`);
  };
  const start = async (p, type) => {
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type); await p.waitForTimeout(900);
    await p.evaluate(() => { const g = document.querySelector('#ps-overlay .ps-go'); if (g) g.click(); }); await p.waitForTimeout(400);
  };
  // 保存する中身を、司会者の画面で始めて、モニターに出す
  const live = async (p) => {
    const set = await p.evaluate(() => { const q = App.Creator.getData(); return q && JSON.parse(JSON.stringify({ config: App.Data.currentConfig, q: App.CreatorMobile.dress(q) })); });
    if (!set) return '保存できない';
    if (set.q.pbDraft) return '書いている印が残った';
    const h = await page({ viewport: { width: 1280, height: 720 } });
    await h.evaluate((s) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: s.config, questions: [s.q] }); }, set);
    await h.waitForTimeout(1200);
    await h.evaluate(() => ['た', 'は'].forEach((n, i) => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p${i}`).set({ name: n, isAlive: true, joinedAt: i, periodScore: 0 }))); await h.waitForTimeout(400);
    await h.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '順番を確定する' && x.offsetParent)?.click()); await h.waitForTimeout(300); // 順番に引く形は、人がいないと始まらない
    for (let i = 0; i < 5; i++) { if (await h.evaluate(() => App.Studio.currentStepId >= 2)) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(450); }
    const room = await h.evaluate(() => App.State.currentRoomId);
    const st = await h.evaluate((r) => window.__fakeDb._get(`rooms/${r}`), room);
    await h.evaluate((st) => { const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = st.config || {}; V.questions = st.questions; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render(st.status); }, st);
    await h.waitForTimeout(700);
    const r = await h.evaluate((R) => eval(R)(document), READ);
    await h.context().close();
    return r;
  };
  const big = async (p, want) => { await p.evaluate(() => App.Preview.open()); await p.waitForTimeout(600); const r = await thumb(p, '#pv-ov .pv-monitor', want); await p.evaluate(() => App.Preview.close()); return r; };
  const all = async (p, name, o = {}) => { await p.waitForTimeout(500); const s = await board(p); const th = await thumb(p, '#cp-thumb-stage', s);
    // 右上の絵は下と同じ盤（問題を開いた所ではない）
    if (await p.evaluate(() => !!document.querySelector('#cp-thumb-stage iframe').contentDocument.querySelector('.pbv-qcard'))) { bad++; console.log(`NG  ${name}: 絵が盤ではなく問題`); }
    say(name, { 絵: th, ...(o.pv ? { プレビュー: await big(p, s) } : {}), ...(o.live ? { モニター: await live(p) } : {}) }, s.n, s.c); };
  const PC = { viewport: { width: 1280, height: 800 } };
  const CASES = [
    async () => { // 多答: 写真と同じ（3×8、5つ目を押す）→ 縦×横を変える
      const p = await page(PC); await start(p, 'panel_many');
      await all(p, '多答 決めていない');
      await size(p, 'pbg', 3, 8); await all(p, '多答 3×8 書く前');
      await cell(p, 4); await all(p, '多答 3×8 5つ目を押した');
      await p.screenshot({ path: `${OUT}/board-shape-many.png` });
      await write(p, [0, 4]); await all(p, '多答 3×8 2つ書いた', { pv: 1, live: 1 });
      await size(p, 'pbg', 4, 5); await all(p, '多答 4×5 に変えた', { live: 1 });
      await p.context().close();
    },
    async () => { // 1対1: 行の数を変える・4つ並べ
      const p = await page(PC); await start(p, 'panel_quiz');
      await size(p, 'pbg', 2, 3); await write(p, [0]); await all(p, '1対1 2×3', { pv: 1, live: 1 });
      await p.evaluate(() => { App.Data.currentConfig.panelLine = 3; App.Data.currentConfig.panelLineLen = 4; });
      await size(p, 'pbg', 6, 7); await cell(p, 9); await write(p, [3, 9]); await all(p, '1対1 4つ並べ 6×7', { live: 1 });
      await p.context().close();
    },
    async () => { // はさんで裏返す: 決めていなければ 5×5
      const p = await page(PC); await start(p, 'panel_quiz');
      await p.evaluate(() => { App.Data.currentConfig.panelFlip = true; App.PanelBoard.renderNumGrid(document.getElementById('pb-list')); });
      await write(p, [0]); await all(p, 'はさみ 5×5', { pv: 1, live: 1 });
      await p.context().close();
    },
    async () => { // 6枚で保存した後にはさみを付けたセットを直す: 遊ぶ時と同じ6枚のまま
      const p = await page(PC); await start(p, 'panel_quiz');
      for (let k = 2; k < 6; k++) await p.evaluate(() => document.querySelector('.pbg-addout').click());
      await write(p); await all(p, '1対1 決めていない 6枚', { live: 1 });
      await p.evaluate(() => { App.Creator.add(); }); await p.waitForTimeout(500);
      await p.evaluate(() => { App.Data.currentConfig.panelFlip = true; App.Creator.edit(0); }); await p.waitForTimeout(600);
      await all(p, 'はさみを後から付けた 6枚', { live: 1 });
      await p.context().close();
    },
    async () => { // ジャンル×点: ＋ で足す
      const p = await page(PC); await start(p, 'panel_genre');
      await write(p); await all(p, 'ジャンル×点', { pv: 1, live: 1 });
      await p.context().close();
    },
    async () => { const p = await page(PC); await start(p, 'choice'); await size(p, 'ig', 2, 2); await write(p); await all(p, '択一 2×2', { live: 1 }); await p.context().close(); },
    async () => { const p = await page(PC); await start(p, 'sort'); await size(p, 'ig', 2, 2); await write(p); await all(p, '並べ替え 2×2', { live: 1 }); await p.context().close(); },
    async () => { const p = await page(PC); await start(p, 'card_game'); await size(p, 'ig', 1, 4); await write(p); await all(p, 'カード 1×4', { live: 1 }); await p.context().close(); },
    async () => { // スマホ
      const p = await page({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await start(p, 'panel_many');
      await p.evaluate(() => [...document.querySelectorAll('button')].find(x => /^(盤面を作る|問題作成)$/.test(x.textContent.trim()) && x.offsetParent)?.click()); await p.waitForTimeout(600);
      await size(p, 'pbg', 3, 4); await write(p, [0]); await p.waitForTimeout(400);
      const s = await board(p);
      say('スマホ 多答 3×4', { プレビュー: await big(p, s), モニター: await live(p) }, s.n, s.c);
      await p.context().close();
    },
  ];
  const q = CASES.slice(); const w = async () => { while (q.length) await q.shift()(); };
  await Promise.all([w(), w(), w()]);
  await b.close();
  console.log(bad ? `NG ${bad}` : 'board shape ok');
  if (bad) process.exit(1);
})();
