// 確認用: どの形式も、書く画面の ‹ で問題一覧に戻れて、下の「まとめ作成」「他セットから追加」がスマホとPCで同じに出て、押せば使える
//   （2027-01-01 持ち主「流れる4択と流れる2択だけこれ無いね」— その2つだけ、選ぶといきなり書く画面が開き、一覧が出なかった。
//    流れる2択の「まとめ作成」は、スマホでは出るのに使えず、PCでは出なかった）
//   ・形式は「新しいセット」に並ぶカードから拾う。形式を足したら TOOLS に入れる（入れないと落ちる）
//   ・まとめ作成: 書く欄の見本をそのまま貼って追加 → 保存 → 開き直す → まとめて編集の文字が、読み直しても同じ中身
//   フリー（deck）は作りが別（一覧と書く画面が1つ・ルールの欄なし）なので入れない。フリーは deck_edit.js
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'list_tools'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const BOTH = 'まとめ作成・他セットから追加', MERGE = '他セットから追加', NONE = '';
const TOOLS = {
  free: BOTH, assoc_group: BOTH, choice: BOTH, sort: BOTH, num_group: BOTH, panel_many: BOTH, card_game: BOTH, rank_pick: BOTH, rank_hb: BOTH,
  slideshow: BOTH, slide_flow: BOTH, slide_two: BOTH,
  panel_quiz: MERGE, panel_genre: MERGE, // 盤の「まとめて貼り付け」で書く
  card_sum: NONE, rank_rl: NONE, // 1セットで1つの遊び
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (mob) => {
    const ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { App.State.currentShowId = 'S'; document.getElementById('menu-btn-create').click(); }); await p.waitForTimeout(300);
    return p;
  };
  const p0 = await open(true);
  const types = await p0.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card:not(.disabled):not([data-type="deck"])')].map(e => e.dataset.type));
  await p0.context().close();
  const bad = [], ng = (t, x) => bad.push(`${t}: ${x}`);
  types.filter(t => TOOLS[t] === undefined).forEach(t => ng(t, 'TOOLS に無い形式'));
  const TOOL = (e) => /^(まとめ作成|他セットから追加)$/.test(e.textContent.trim()) && e.getClientRects().length > 0;
  const tools = (p) => p.evaluate((f) => [...document.querySelectorAll('#creator-view button, .cs-newbar button')].filter((e, i, a) => a.indexOf(e) === i).filter(eval(f)).map(e => e.textContent.trim()).join('・'), String(TOOL));
  const check = async (t, mob) => {
    const at = `${mob ? 390 : 1280} ${t}`;
    const p = await open(mob);
    await p.click(`#select-type-view .type-select-card[data-type="${t}"]`); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(500);
    if (mob) await p.waitForFunction(() => [...document.querySelectorAll('.cs-eback')].some(b => b.getClientRects().length), null, { timeout: 4000 }).catch(() => {}); // 書く画面が開くまで
    if (mob) { await p.evaluate(() => [...document.querySelectorAll('.cs-eback, #cm-back-btn')].find(b => b.getClientRects().length).click()); await p.waitForTimeout(600); } // 書く画面から始まる（write_first）ので、‹ で一覧へ
    if (mob && !(await p.waitForFunction(() => { // 混んでいると動くのが遅れるので、少し待つ。出なければ落ちる
      const see = (q) => [...document.querySelectorAll(q)].some(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.left < innerWidth && r.top < innerHeight; });
      return see('.cs-none') && !see('#question-text, .cs-epage .cs-q');
    }, null, { timeout: 4000 }).then(() => true, () => false))) ng(at, '書く画面の ‹ で問題一覧が出ない');
    const first = await tools(p);
    if (first !== TOOLS[t]) ng(at, `下のボタン「${first}」（「${TOOLS[t]}」のはず）`);
    if (/slide_/.test(t)) await p.screenshot({ path: `${OUT}/${mob ? 390 : 1280}-${t}-1.png` });
    if (!/まとめ作成/.test(first)) return p.context().close();
    const fam = await p.evaluate(() => App.SetMerge.currentFamily());
    await p.evaluate((f) => [...document.querySelectorAll('button')].filter(eval(f)).find(e => /まとめ/.test(e.textContent)).click(), String(TOOL)); await p.waitForTimeout(700);
    const sample = await p.evaluate(() => { const a = document.getElementById('creator-bulk-input'); return a && a.getClientRects().length ? a.placeholder.replace(/^例:\n/, '') : null; });
    if (!sample) { ng(at, 'まとめ作成を押しても書く欄が出ない'); return p.context().close(); }
    await p.fill('#creator-bulk-input', sample); await p.waitForTimeout(150);
    if (/slide_/.test(t)) await p.screenshot({ path: `${OUT}/${mob ? 390 : 1280}-${t}-2.png` });
    const say = await p.evaluate(() => document.querySelector('#creator-bulk-preview .bulk-n').innerText.replace(/\s+/g, ' '));
    if (!/^\d+問$/.test(say)) ng(at, `見本を貼ると「${say}」`);
    await p.click('#creator-bulk-add-btn'); await p.waitForTimeout(700);
    if (/slide_/.test(t)) await p.screenshot({ path: `${OUT}/${mob ? 390 : 1280}-${t}-3.png` });
    const r = await p.evaluate(async (fam) => {
      const C = App.Creator, D = App.Data, wait = (ms) => new Promise(r => setTimeout(r, ms));
      const out = { n: D.createdQuestions.length, fam: App.SetMerge.currentFamily(), miss: D.createdQuestions.flatMap(q => App.QuizCheck.missing(q)).join() };
      const keep = (qs) => JSON.stringify(qs.map(q => [q.type, q.q, q.sides || 0, q.c || 0, q.correct, q.rp || 0]));
      const was = keep(D.createdQuestions);
      C.editingTitle = '保存した'; await C.save(); await wait(500);
      const all = (await window.__fakeDb.ref('saved_sets/S').once('value')).val() || {}, key = Object.keys(all)[0];
      if (!key) return { ...out, saved: '保存されていない' };
      C.loadSet(key, JSON.parse(JSON.stringify(all[key]))); await wait(700);
      out.saved = keep(D.createdQuestions) === was ? '' : `開き直すと ${keep(D.createdQuestions)}（${was} だった）`;
      const tg = C._bulkTarget(), mine = C._bulkMine(tg).map(x => x.q), text = C.bulkSerialize(mine, tg), back = C.parseBulkText(text, tg);
      out.edit = keep(back.items.map((it, i) => C._bulkMerge({ ...mine[i] }, it, tg.specKey))) === was && !back.skipped ? '' : `まとめて編集の文字を読み直すと変わる ${text}`;
      return out;
    }, fam);
    if (!r.n) ng(at, '見本を貼っても追加されない');
    if (r.fam !== fam) ng(at, `空の時は ${fam} のセットを探すのに、問題は ${r.fam}`);
    if (r.miss) ng(at, `見本の問題が未完成（${r.miss}）`);
    [r.saved, r.edit].filter(Boolean).forEach(x => ng(at, x));
    const after = await tools(p);
    if (after !== TOOLS[t]) ng(at, `開き直した一覧のボタン「${after}」（「${TOOLS[t]}」のはず）`);
    await p.context().close();
  };
  const jobs = types.flatMap(t => [true, false].map(m => () => check(t, m)));
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close();
  bad.forEach(x => console.log('NG  ' + x));
  console.log(bad.length ? 'list tools NG' : `list tools ok（${types.length}形式）`);
  process.exit(bad.length ? 1 : 0);
})();
