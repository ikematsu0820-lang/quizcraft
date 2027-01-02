// 見張り: 画面に何を見せるかはデザイン（2027-01-01 持ち主「見せ方もデザインではないか？」）。http で開く
//   1. どの形式でも、ルールに「見せ方」の見出しも「解答者の画面」の欄もない。デザインに「解答者の画面」という独立した見出しが1つだけあり、「テーマ」「形と色」のどちらからも同じ所（スマホ・PC。2027-01-02 前は「正解発表」の中で、カウントアップだけ別の見出しだった）
//      フリー（deck）はルールの欄が無いので、デザインだけを見る
//   2. 司会者の段が変わる「答えの見せ方」は、ルールの最初の見出し（解答など）にある
//   3. 開いただけでは値を書かない。選んだ値は、側の切り替え・テーマ・色の組・残したデザインで変わらず、保存して開き直しても同じ。前のセットの値もそのまま選ばれて見える
//   4. 解答者の画面（上の帯・入った点）と、順位を配る司会者が、選んだ値のとおりに動く
//   5. 値を読むのは reveal.js の scoreView だけ（ほかのファイルが直に読むと、最初の値や知らない値の読み方がずれる）
const fs = require('fs'), path = require('path');
const { launch } = require('./open_lib.js'), L = require('./scene_real_lib.js');
const ROOT = path.resolve(__dirname, '../..'), bad = [];
const direct = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && f !== 'reveal.js' && /\.playerScoreView\b/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
if (direct.length) bad.push(`値を直に読んでいる: ${direct}`);
(async () => {
  const b = await launch(); let forms = 0;
  await Promise.all([['スマホ', 390, 844], ['小さいスマホ', 375, 667], ['PC', 1280, 900]].map(async ([W, w, h]) => {
    const sp = w < 768, ctx = await b.newContext({ viewport: { width: w, height: h }, ...(sp ? { isMobile: true, hasTouch: true } : {}) }), ng = (t) => bad.push(`${W} ${t}`);
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', W, e.message));
    await p.goto(process.env.APP_URL || 'http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
    const panel = async (k) => { await p.evaluate(([sp, k]) => { if (sp) { App.CreatorMobile.closeSheet?.(); App.CreatorMobile.openSheet(k, k === 'design' ? 'look' : undefined); } else { const t = document.querySelector(`.cp-tab[data-cp-panel="${k}"]`); if (t.classList.contains('cp-tab-on')) App.Creator.renderActivePanelContent(k); else t.click(); } }, [sp, k]); await p.waitForTimeout(300); };
    // その側で、全部の見出しを開けて「解答者の画面」の欄を探す。最後はその見出しを開けておく。返すのは、あった見出しと今の値
    const open = (side) => p.evaluate(async (side) => {
      const wait = (n) => new Promise(r => setTimeout(r, n)), seen = [];
      document.querySelector(`[data-free="${side}"]`).click(); await wait(60);
      // スマホは横のタブ（中身は1つ）、PCは▾の見出し（fold.js。見出しごとに中身）
      const at = (k) => document.querySelector(`.ds-fold[data-tab="${k}"] .ds-body`) || document.querySelector('.ds-body');
      const go = async (k) => { const t = document.querySelector(`.design-subtab-btn[data-tab="${k}"]`); if (!t.classList.contains('on') && t.getAttribute('aria-expanded') !== 'true') t.click(); await wait(40); return [...at(k).querySelectorAll('.rp-tiles:has([data-rp="rv-playerScoreView"])')]; };
      for (const k of [...document.querySelectorAll('.design-subtab-btn')].map(x => x.dataset.tab)) for (const e of await go(k)) {
        const row = e.closest('.rp-row'), c = (row.querySelector('.rp-pick') || e).getBoundingClientRect(), lab = row.querySelector('.rp-row-label'), l = lab && lab.getBoundingClientRect(); // 見えている操作と名前が重ならず、画面の中にある
        const more = !!at(k).querySelector(':is([data-rp^="rv-"]:not([data-rp="rv-playerScoreView"]), [data-rv-flag])'), tabs = [...document.querySelectorAll('.design-subtab-btn')].map(x => x.getBoundingClientRect()), tab = document.querySelector(`.design-subtab-btn[data-tab="${k}"]`).textContent.trim();
        // 名前は見出しだけ（行にも書いて2回並べない）。ほかの設定と混ざらない
        seen.push({ k, name: more ? '正解発表の中' : lab ? '2回並ぶ' : tab, wrap: innerWidth < 768 && tabs.some(t => Math.abs(t.top - tabs[0].top) > 1 || t.right > innerWidth - 11 || t.left < 11), now: e.querySelector('.on').textContent.trim(), out: !c.height || (l && !l.height) || c.right > innerWidth || (l && l.right > c.left + 1) });
      }
      if (seen[0]) await go(seen[0].k);
      return seen;
    }, side);
    const val = () => p.evaluate(() => App.Data.currentConfig.playerScoreView);
    const set = async (v) => { await p.evaluate((v) => document.querySelector(`.ds-body [data-rp="rv-playerScoreView"][data-val="${v}"]`)?.click(), v); await p.waitForTimeout(80); };
    const cards = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not([data-type="deck"])')].map(x => x.dataset.type));
    for (const t of cards) {
      await L.pick(p, t); forms++;
      await panel('rules');
      const r = await p.evaluate(() => { const root = document.querySelector('#creator-inline-rules'), heads = [...root.querySelectorAll('.rp-sec-head')].filter(x => x.getClientRects().length), o = root.querySelector('#rp-open-style'); return { heads: heads.map(x => x.textContent.trim()), at: o && o.closest('[data-rp-sec]')?.querySelector('.rp-sec-head').textContent.trim(), left: /解答者の画面|得点と順位/.test(root.textContent) }; });
      if (!r.heads.length || r.heads.includes('見せ方') || r.left) ng(`${t}: ルールに見せ方が残る（${r.heads}）`);
      if (r.at && r.at !== r.heads[0] && r.at !== '解答') ng(`${t}: 「答えの見せ方」が「${r.at}」にある`);
      await panel('design');
      for (const side of ['off', 'on']) { const s = await open(side); if (s.length !== 1 || s[0].k !== 'player' || s[0].name !== '解答者の画面' || s[0].now !== '得点のみ' || s[0].out || s[0].wrap) ng(`${t} ${side === 'on' ? '形と色' : 'テーマ'}: ${JSON.stringify(s)}`); }
      if (await val() !== undefined) ng(`${t}: 開いただけで値が入る（${await val()}）`);
    }
    // フリー: 作る画面の中のデザインの欄にも、同じ見出し
    await p.evaluate(() => { App.Ui.showView(App.Ui.views.selectType); document.querySelector('#select-type-view .type-select-card[data-type="deck"]').click(); }); await p.waitForTimeout(700);
    await p.evaluate(() => document.querySelector('#deck-ed [data-a="tab"][data-v="design"]').click()); await p.waitForTimeout(400); forms++;
    for (const side of ['off', 'on']) { const s = await open(side); if (s.length !== 1 || s[0].k !== 'player' || s[0].name !== '解答者の画面' || s[0].out || s[0].wrap) ng(`フリー ${side}: ${JSON.stringify(s)}`); }
    // 2. 一斉にすると「解答」に出る
    await L.pick(p, 'choice'); await p.evaluate(([q]) => { App.Data.createdQuestions = [q]; App.Data.currentConfig.mode = 'normal'; }, [L.FIX.choice]);
    await panel('rules'); const at = await p.evaluate(() => document.querySelector('#rp-open-style')?.closest('[data-rp-sec]')?.querySelector('.rp-sec-head').textContent.trim()); if (at !== '解答') ng(`択一の一斉: 「答えの見せ方」は ${at}`);
    // 3. 選んだ値は見た目を替えても変わらない
    await panel('design'); await open('off'); await set('none'); if (await val() !== 'none') ng(`選んでも入らない（${await val()}）`);
    const still = async (what) => { await p.waitForTimeout(150); if (await val() !== 'none') ng(`${what}で ${await val()} に変わる`); };
    await open('on'); await still('「形と色」'); if ((await open('on'))[0]?.now !== 'なし') ng('「形と色」で見える値がちがう'); await p.evaluate(() => { document.querySelector('[data-free="off"]').click(); const t = document.querySelector('.design-subtab-btn[data-tab="theme"]'); if (t.getAttribute('aria-expanded') !== 'true') t.click(); }); await p.waitForTimeout(150); if (!await p.evaluate(() => document.querySelectorAll('[data-theme-id]').length)) ng('テーマの一覧が開かない');
    for (const id of await p.evaluate(() => [...document.querySelectorAll('[data-theme-id]')].map(x => x.dataset.themeId))) { await p.evaluate((i) => document.querySelector(`[data-theme-id="${i}"]`).click(), id); await p.waitForTimeout(40); if (await val() !== 'none') ng(`テーマ ${id} で変わる`); }
    await p.evaluate(() => document.querySelector('[data-palette="1"]')?.click()); await still('色の組');
    await p.evaluate(() => { const T = App.Themes, d = App.Data.currentDesign; App.MyLooks._who = App.MyLooks.who(); App.MyLooks._all = { x1: { name: '残した物', at: 1, d: T.lookOf(Object.assign(T.apply({}, 'pop'), { qSkin: 'telop' })) } }; App.Creator.renderActivePanelContent('design'); }); await p.waitForTimeout(200);
    if (!await p.evaluate(() => { const e = document.querySelector('[data-look="x1"]'); if (e) e.click(); return !!e; })) ng('残したデザインが並ばない'); await still('残したデザイン');
    // 保存して開き直す・前のセットの値
    for (const [v, t] of [['none', 'なし'], ['score_rank', '得点と順位'], ['score', '得点のみ']]) {
      await p.evaluate(async (v) => { const C = App.Creator, wait = (n) => new Promise(r => setTimeout(r, n)), u = App.State.currentShowId; App.Data.currentConfig.playerScoreView = v; C.editingTitle = '得点 ' + v; C.save(); await wait(800); const all = (await window.db.ref('saved_sets/' + u).once('value')).val() || {}, k = Object.keys(all).find(x => all[x].title === '得点 ' + v); App.Data.currentConfig = {}; C.loadSet(k, { ...JSON.parse(JSON.stringify(all[k] || {})), key: k }); await wait(800); }, v);
      await panel('design'); const s = (await open('off'))[0]; if (await val() !== v || s?.now !== t) ng(`保存した ${v} を開くと ${await val()}・${s?.now}`);
    }
    // 4. 解答者の画面と司会者
    if (!sp) return;
    const play = await p.evaluate(async () => {
      const out = []; // roomConfig・renderScoreHeader・PL は player.js
      for (const v of [undefined, 'score', 'score_rank', 'none', '知らない値']) {
        roomConfig = { mode: 'normal', playerScoreView: v }; renderScoreHeader({ name: 'あ', periodScore: 7, rank: 2 });
        const a = document.getElementById('score-display-area'); let n = null;
        App.Data.currentConfig = { playerScoreView: v }; App.State.currentRoomId = 'SV'; await window.db.ref('rooms/SV/players').set({ a: { name: 'あ', periodScore: 7 }, b: { name: 'い', periodScore: 9 } });
        App.Studio.syncRanks((await window.db.ref('rooms/SV/players').once('value')).val()); await new Promise(r => setTimeout(r, 60)); n = (await window.db.ref('rooms/SV/players/a/rank').once('value')).val();
        out.push(`${v || '-'}=${a.classList.contains('hidden') ? '出ない' : a.textContent.trim()}/${PL.gain({ lastGain: 5, lastResult: 'win' }) ? '+5' : '-'}/順位${n || '-'}`);
      }
      return out.join(' ');
    });
    const want = '-=7点/+5/順位- score=7点/+5/順位- score_rank=7点2位/+5/順位2 none=出ない/-/順位- 知らない値=7点/+5/順位-';
    if (play !== want) ng(`遊ぶ時: ${play}\n   決まり: ${want}`);
  }));
  await b.close();
  bad.slice(0, 30).forEach(x => console.log('NG ' + x)); console.log(bad.length ? `score view: 合わない所 ${bad.length}` : `score view ok（${forms}通り）`); process.exit(bad.length ? 1 : 0);
})();
