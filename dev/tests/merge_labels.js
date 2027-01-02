// 確認用: 全部の形式で、作る → 保存 → 開き直す → 他セットから追加 が通る（2026-12-31 — ドボン・競馬・ヒット＆ブロー・流れる4択の保存したセットが「他セットから追加」に1つも出なかった。
//   一覧の札（host_core.js formatOf）の名前が「カード」「予想」「スライドショー」に変わったのに、set_merge.js の名前の表が前のままだった）
//   ・同じ形式の別のセットが一覧に出て、違う形式のセットは出ない（出て、取り込める）／取り込んだ問題を開くと同じ形
//   ・1つの遊びのセット（カウントアップ・ルーレット）は、ボタンを出さない
//   ・PCでジャンル×点のセットを開くと、その盤が開く（2問目に空の「多答」が出ていた）。開いただけで「変わった」にならない
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
// 形式選びのカード: 受け渡しできる相手（空なら、できない形式）
const TYPES = {
  free: ['free', 'num_group', 'slideshow'], num_group: ['free', 'num_group', 'slideshow'], slideshow: ['free', 'num_group', 'slideshow'],
  choice: ['choice', 'slide_flow'], slide_flow: ['choice', 'slide_flow'], slide_two: ['slide_two'], sort: ['sort'], assoc_group: ['assoc_group'],
  card_game: ['card_game'], card_sum: [], panel_many: ['panel_quiz', 'panel_many'],
  // 1対1・ジャンル×点には、一問一答の形の問題もマスに入る（中身は qa_cells が見る）
  panel_quiz: ['panel_quiz', 'panel_many', 'free', 'num_group', 'slideshow'], panel_genre: ['free', 'num_group', 'slideshow'],
  rank_pick: ['rank_pick', 'rank_hb', 'rank_rl'], rank_hb: ['rank_pick', 'rank_hb', 'rank_rl'], rank_rl: [], // 予想は札が1つなので並び、中身で断る
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (mob) => {
    const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const pool = async (jobs, n) => { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); };
  let bad = 0;
  // 1. 形式ごとに1問作って、保存する中身にする
  const sets = {};
  await pool(Object.keys(TYPES).map(t => async () => {
    const p = await open(false);
    await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, t); await p.waitForTimeout(800);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(300);
    sets[t] = await p.evaluate((t) => {
      const put = (e, v) => { if (e) { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); } };
      const all = (s, f) => document.querySelectorAll(s).forEach((e, i) => put(e, f(i)));
      put(document.getElementById('question-text'), t + 'の問題');
      all('.pb-label', i => 'マス' + i); all('.pb-pq, .pbq-q', i => '問い' + i); all('.pb-answer, .pbq-a', i => '答え' + i);
      all('.choice-text-input, .sort-text-input, .assoc-text-input, .ng-name', i => '項目' + i); all('.sort-order-input, .ng-value', i => i + 1);
      put(document.getElementById('creator-text-answer'), '答え'); put(document.getElementById('creator-assoc-answer'), '答え');
      put(document.getElementById('rl-ans'), (document.querySelector('#rl-ans option:nth-child(2)') || {}).value || '1');
      const ck = document.querySelector('.choice-correct-chk'); if (ck) { ck.checked = true; ck.dispatchEvent(new Event('change', { bubbles: true })); }
      App.Creator.add();
      return JSON.parse(JSON.stringify({ title: t, createdAt: 1, config: App.Data.currentConfig, questions: App.Data.createdQuestions.map(q => App.CreatorMobile.dress(q)) }));
    }, t);
    await p.context().close();
  }), 3);
  // 一覧の札は、「新しいセット」で括りのある形式なら括りの名前、無ければ形式の名前（2027-01-02 前は予想の括りの中で「数字予想」だけ別の名前だった）。前のセットの多答も「パネル」
  {
    const p = await open(false);
    const ng = await p.evaluate((sets) => {
      const D = App.Dashboard, out = [], head = (s) => s.closest('.ts-sec').querySelector('.type-group-head').textContent.trim(), plain = ['問題の形式', '自由に組む'];
      Object.keys(sets).forEach(t => {
        const c = document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`), want = plain.includes(head(c)) ? c.querySelector('.ts-name').textContent.trim() : head(c);
        const a = D.fmtLabel(sets[t]), b = D.fmtLabel(D.buildSetMeta(sets[t])); if (a !== want || b !== want) out.push(`${t} の札 ${a}・${b} ← ${want}`);
      });
      const old = D.fmtLabel({ questions: [{ type: 'multi_oral', q: 'Q', c: ['1'] }] }); if (old !== 'パネル') out.push(`前の多答の札 ${old}`);
      return out;
    }, sets);
    ng.forEach(x => { console.log(`NG  ${x}`); bad++; });
    // 画面に出す所が、中の分類の名前（fmtName・formatOf）を直に使っていない
    for (const f of fs.readdirSync(path.join(__dirname, '../..')).filter(f => /\.js$/.test(f) && !['host_core.js', 'set_merge.js'].includes(f))) if (/\.(fmtName|formatOf)\(/.test(fs.readFileSync(path.join(__dirname, '../..', f), 'utf8'))) { console.log(`NG  ${f}: 札の名前は fmtLabel から`); bad++; }
    await p.context().close();
  }
  // 2. 全部を保存した番組で、1つずつ開き直して「他セットから追加」
  const ng = (t, why) => { bad++; console.log(`NG  ${t}: ${why}`); };
  const FORM = () => [App.Creator.currentType, App.Creator.rankPick || '', App.PanelBoard.active ? App.PanelBoard.formKey() : ''].join('/');
  const check = async (t, mob) => {
    const at = `${mob ? 390 : 1280} ${t}`;
    if (!sets[t].questions.length) { ng(at, '1問も足せない'); return; }
    const p = await open(mob);
    const got = await p.evaluate(async ([sets, t]) => {
      const wait = (ms) => new Promise(r => setTimeout(r, ms));
      App.State.currentShowId = 'S';
      const all = {}, meta = {};
      Object.keys(sets).forEach(k => { all[k] = sets[k]; meta[k] = App.Dashboard.buildSetMeta(sets[k]); });
      all.mine = { ...sets[t], title: '今のセット' }; meta.mine = App.Dashboard.buildSetMeta(all.mine);
      window.__fakeDb.ref('saved_sets/S').set(JSON.parse(JSON.stringify(all))); window.__fakeDb.ref('saved_sets_meta/S').set(JSON.parse(JSON.stringify(meta)));
      App.Creator.loadSet('mine', JSON.parse(JSON.stringify(all.mine))); await wait(700);
      const out = { edit: App.Creator.editingIndex, dirty: App.Creator.hasUnsavedWork(), names: null };
      const btn = [...document.querySelectorAll('#sm-pc-btn, .cs-barmerge')].find(x => x.getClientRects().length);
      out.btn = !!btn;
      if (!btn) return out;
      btn.click(); await wait(400);
      const f = document.querySelector('#sm-overlay .sm-find'); if (f) { f.value = '_'; f.value = ''; }
      out.names = [...new Set([...document.querySelectorAll('#sm-overlay .sm-set .sm-name')].map(e => e.textContent))].sort();
      const row = [...document.querySelectorAll('#sm-overlay .sm-set')].find(e => e.dataset.key === t);
      if (!row) return out;
      row.click(); await wait(400);
      document.querySelector('#sm-overlay .sm-all')?.click(); document.querySelector('#sm-overlay .sm-go')?.click(); await wait(400);
      out.n = App.Data.createdQuestions.length;
      return out;
    }, [sets, t]);
    const want = TYPES[t].slice().sort();
    if (got.dirty) ng(at, '開いただけで「変わった」');
    if (t === 'panel_genre' && !mob && got.edit !== 0) ng(at, '盤が開いていない');
    if (!want.length) { if (got.btn) ng(at, '使えない形式なのにボタンが出ている'); }
    else if (JSON.stringify(got.names) !== JSON.stringify(want)) ng(at, `一覧 ${got.names} ← ${want}`);
    else if (t === 'panel_genre') return p.context().close();
    else if (got.n !== 2) ng(at, `取り込めない（${got.n}問）`);
    else {
      const f = []; for (const i of [0, 1]) { await p.evaluate((i) => App.Creator.edit(i), i); await p.waitForTimeout(250); f.push(await p.evaluate(FORM)); }
      if (f[0] !== f[1]) ng(at, `取り込んだ問題の形 ${f.join(' → ')}`);
    }
    await p.context().close();
  };
  await pool(Object.keys(TYPES).flatMap(t => [false, true].map(m => () => check(t, m))), 3);
  await b.close();
  console.log(bad ? `NG ${bad}` : `merge labels ok（${Object.keys(TYPES).length}形式）`);
  if (bad) process.exit(1);
})();
