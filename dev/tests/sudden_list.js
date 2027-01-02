// 確認用: 問題一覧の一番下の「サドンデス」（同点用の問題）— 2027-01-01 持ち主「3つともはい」。どれが同点用かは sudden.js の1か所
//   スマホ（書く画面が2種類）とPCで: 見出し・番号・＋・上へ下へ・並べ替え・消して戻す・まとめ作成・保存・プレビューが、同じ問題を同点用と数えるか
//   前のセットの「サドンデス用 ◯問」は、開いて保存し直しても中身も順番も同じか。別のセットへ送った時にずれないか
//   SHOT=1 で写真を残す
const { OUT, launch, open } = require('./open_lib.js');
let bad = 0, ok = 0;
const F = (q, x = {}) => ({ type: 'free_written', q, correct: ['答'], points: 1, ...x }), C4 = (q, x = {}) => ({ type: 'choice', q, c: ['あ', 'い'], correct: [1], ...x });
(async () => {
  const b = await launch();
  const play = async (name, [W, H], conf, qs, fn) => {
    const p = await open(b, W, H, { http: true }), pc = W > 800;
    const eq = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) ok++; else { bad++; console.log(`NG ${name}: ${what} ${g} ≠ ${w}`); } };
    try {
      await p.evaluate(([c, qs]) => {
        App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1');
        const sets = { k0: { title: 'セット', createdAt: Date.now(), config: c, questions: qs }, k1: { title: '送り先', createdAt: 5, config: { mode: qs[0].type === 'choice' ? 'normal' : 'normal', tieBreak: 'sudden', gameType: 'score', suddenCount: 1 }, questions: [1, 2, 3].map(n => ({ ...qs[0], q: `先${n}` })) } };
        Object.entries(sets).forEach(([k, s]) => { window.__fakeDb.ref(`saved_sets/S/${k}`).set(s); window.__fakeDb.ref(`saved_sets_meta/S/${k}`).set(App.Dashboard.buildSetMeta(s)); });
        return App.Creator.loadSet('k0', JSON.parse(JSON.stringify(window.__fakeDb._get('saved_sets/S/k0'))));
      }, [conf, qs]);
      await p.waitForTimeout(1000);
      if (!pc) { await p.evaluate(() => App.CreatorMobile.showList && App.CreatorMobile.showList()); await p.waitForTimeout(600); }
      const box = pc ? '#cp-qlist' : '#cs-screen .cs-list';
      const g = {
        p, eq, pc,
        // 一覧の見た目: 「Q1 あ」「—サドンデス—」「1 い」
        rows: () => p.evaluate((pc) => [...document.querySelectorAll(pc ? '#cp-qlist > *' : '#cs-screen .cs-card, #cs-screen .sd-head')].map(e => (e.classList.contains('sd-head') ? '—' : (e.querySelector('.cp-qnum, .cs-cno').textContent + e.querySelector('.cp-qtext, .cs-cq').textContent.trim().slice(0, 2)))).join(' '), pc),
        // 中身: 問題の頭2字。同点用は後ろに * が付く
        data: () => p.evaluate(() => App.Data.createdQuestions.map(q => q.q.slice(0, 2) + (q.sd ? '*' : '')).join(' ')),
        plus: async () => { await p.evaluate((pc) => document.querySelector(pc ? '#cp-qlist .sd-add' : '#cs-screen .sd-add').click(), pc); await p.waitForTimeout(700); },
        no: () => p.evaluate((pc) => { const l = pc ? ['#cp-edit-title'] : ['#cs-screen .cs-eno', '#cm-head-no']; const e = l.map(s => document.querySelector(s)).find(e => e && e.getClientRects().length); return e ? e.textContent.trim() : null; }, pc),
        save: async () => { await p.evaluate(() => App.Creator.save && App.Creator.save()); await p.waitForTimeout(900); return p.evaluate(() => { const s = window.__fakeDb._get('saved_sets/S/k0') || {}; return [Object.values(s.questions || {}).map(q => q.q.slice(0, 2) + (q.sd ? '*' : '')).join(' '), (s.config || {}).suddenCount ?? null, (s.config || {}).tieBreak]; }); },
        shot: async (n) => { if (process.env.SHOT) { await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/sdl-${name}-${n}.png` }); } },
      };
      await fn(g);
    } catch (e) { bad++; console.log(`NG ${name}: 止まった ${e.message.slice(0, 300)}`); } finally { await p.context().close(); }
  };
  const SD = { mode: 'normal', gameType: 'score', scoreType: 'uniform', uniformPts: 10, tieBreak: 'sudden' };
  const five = (T) => ['甲1', '乙2', '丙3', '丁4', '戊5'].map(t => T(t + 'はどれ'));
  const common = (T) => async (g) => {
    const { p, eq } = g;
    eq('前のセットを開いた並び', [await g.rows(), await g.data()], ['Q1甲1 Q2乙2 Q3丙3 — 1丁4 2戊5', '甲1 乙2 丙3 丁4* 戊5*']);
    await g.shot('1-list');
    // PC: 見出しの字の左端は「問題一覧」と同じ（前は「サドンデス」だけ右にずれていた 2027-01-02）
    if (g.pc) eq('見出しの左端', await p.evaluate(() => { const at = (re) => { const e = [...document.querySelectorAll('#creator-view *')].filter(x => re.test(x.textContent.trim()) && x.getClientRects().length).pop(), r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().left); }; return at(/^サドンデス$/) - at(/^問題一覧$/); }), 0);
    eq('開いて保存しても同じ', await g.save(), ['甲1 乙2 丙3 丁4* 戊5*', null, 'sudden']);
    // ＋ から同点用を足す → 一番下に。続けて足すと次の番号
    await g.plus(); eq('＋の番号', await g.no(), 'サドンデス 3'); await g.shot('2-plus');
    // 見出しより下へドラッグした時（読み取りは画面の並びから）: 丙3 を見出しの下へ、戊5 を一番上へ
    if (!g.pc) { await p.evaluate(() => { const S = document.querySelector('#cs-screen .cs-epage.open') ? App.CreatorScript : null; S ? S.closePage() : App.CreatorMobile.showList(); }); await p.waitForTimeout(700); }
    await p.evaluate((pc) => {
      const card = (i) => document.querySelector(pc ? `#cp-qlist .cp-qrow[data-idx="${i}"]` : `#cs-screen .cs-card[data-i="${i}"]`), box = card(0).parentNode, head = box.querySelector('.sd-head');
      head.after(card(2)); box.prepend(card(4));
      App.Sudden.drop(box); App.Creator.editingIndex = null; App.Creator.renderList(); if (!pc) App.CreatorScript.render();
    }, g.pc);
    await p.waitForTimeout(400);
    eq('並べ替え', [await g.rows(), await g.data()], ['Q1戊5 Q2甲1 Q3乙2 — 1丙3 2丁4', '戊5 甲1 乙2 丙3* 丁4*']);
    // 上へ・下へで区切りをまたぐ: 場所はそのまま、印だけ替わる
    eq('区切りをまたぐ', await p.evaluate(() => { const S = App.Sudden, l = () => App.Data.createdQuestions.map(q => q.q.slice(0, 2) + (q.sd ? '*' : '')).join(' '), o = []; o.push(S.step(2, 1, true), l(), S.step(2, 1, true), l(), S.step(3, -1, true), S.step(2, -1, true), l(), S.step(4, 1), S.step(0, -1)); return o; }),
      [2, '戊5 甲1 乙2* 丙3* 丁4*', 3, '戊5 甲1 丙3* 乙2* 丁4*', 2, 2, '戊5 甲1 乙2 丙3* 丁4*', null, null]);
    // 消して、元に戻す
    await p.evaluate((pc) => { (pc ? App.CreatorDesktop : App.CreatorScript).removeMany([3]); }, g.pc); await p.waitForTimeout(300);
    eq('消した後', [await g.rows(), await g.data()], ['Q1戊5 Q2甲1 Q3乙2 — 1丁4', '戊5 甲1 乙2 丁4*']);
    eq('消した知らせの番号', await p.evaluate(() => /サドンデス 1「/.test(document.body.textContent)), true);
    await p.evaluate((pc) => { (pc ? App.CreatorDesktop : App.CreatorScript).undoDelete(); }, g.pc); await p.waitForTimeout(300);
    eq('戻した後', await g.data(), '戊5 甲1 乙2 丙3* 丁4*');
    // まとめ作成で足した問題は、本編の最後（同点用の前）に
    await p.evaluate((pc) => document.getElementById(pc ? 'cp-bulk-btn' : 'cm-bulk-btn').click(), g.pc); await p.waitForTimeout(600);
    await p.evaluate((ch) => { const t = document.getElementById('creator-bulk-input'); t.value += `${t.value ? '\n\n' : ''}${ch ? '己6はどれ\n*あ\nい' : '己6はどれ\n答'}`; t.dispatchEvent(new Event('input', { bubbles: true })); }, T === C4); await p.waitForTimeout(300);
    eq('まとめ作成の番号', await p.evaluate(() => [...document.querySelectorAll('#creator-bulk-preview .cp-qnum, #creator-bulk-preview .cs-cno')].map(e => e.textContent).pop()), 'Q4');
    await p.evaluate(() => document.getElementById('creator-bulk-add-btn').click()); await p.waitForTimeout(800);
    eq('まとめ作成の後', await g.data(), '戊5 甲1 乙2 己6 丙3* 丁4*');
    // プレビュー: 同点用の問題は、本番と同じ呼び名とルールで
    eq('プレビューの場面', await p.evaluate(() => { const M = App.MonitorStage, qs = App.Data.createdQuestions, c = App.Data.currentConfig, f = (i) => JSON.stringify(M.scenes({ questions: qs, conf: c, title: '' }, i)); return [/サドンデス 2/.test(f(5)), /第4問/.test(f(3)), /サドンデス/.test(f(3))]; }), [true, true, false]);
    // ルールを「同順位」にすると見出しが消え、全部ふつうの問題。戻すと元どおり
    eq('同順位にすると', await p.evaluate(() => { App.Data.currentConfig.tieBreak = 'none'; App.RulePanel.sdList(); return App.Sudden.main(App.Data.createdQuestions, App.Data.currentConfig); }), 6);
    await p.waitForTimeout(200); eq('見出しなし', await g.rows(), 'Q1戊5 Q2甲1 Q3乙2 Q4己6 Q5丙3 Q6丁4');
    await p.evaluate(() => { App.Data.currentConfig.tieBreak = 'sudden'; App.RulePanel.sdList(); }); await p.waitForTimeout(200);
    eq('戻すと', await g.rows(), 'Q1戊5 Q2甲1 Q3乙2 Q4己6 — 1丙3 2丁4');
    eq('保存', await g.save(), ['戊5 甲1 乙2 己6 丙3* 丁4*', null, 'sudden']);
    // ルールの欄に「◯問」は無い
    eq('ルールに数の欄が無い', await p.evaluate(() => !document.getElementById('rp-sudden-n') && !/サドンデス用/.test(document.body.textContent)), true);
  };
  const old = { ...SD, suddenCount: 2 };
  await Promise.all([
    play('スマホ一問一答', [390, 844], old, five(F), common(F)),
    play('PC択一', [1280, 800], old, five(C4), common(C4)),
    play('スマホ択一', [390, 844], old, five(C4), common(C4)),
    play('0問', [1280, 800], SD, [C4('甲1'), C4('乙2')], async (g) => {
      g.eq('見出しだけ出る', await g.rows(), 'Q1甲1 Q2乙2 —'); await g.shot('1');
      await g.plus(); g.eq('＋の番号', await g.no(), 'サドンデス 1');
      await g.p.evaluate(() => { const q = { type: 'choice', q: '丙3', c: ['あ', 'い'], correct: [0] }; App.Sudden.put(App.Creator, q); App.Creator.renderList(); }); await g.p.waitForTimeout(200);
      g.eq('足した後', await g.rows(), 'Q1甲1 Q2乙2 — 1丙3');
      // 前に残した下書き（最後の1問を取っておく）を復元しても、同点用がそのまま
      g.eq('下書きの復元', await g.p.evaluate(() => { const was = [App.Data.createdQuestions, App.Data.currentConfig]; App.CreatorDraft.restore({ title: '', questions: ['ア', 'イ', 'ウ'].map(q => ({ type: 'choice', q, c: ['あ', 'い'], correct: [0] })), config: { mode: 'normal', gameType: 'score', tieBreak: 'sudden', suddenCount: 1 }, groupType: 'choice' }); const r = App.Data.createdQuestions.map(q => q.q + (q.sd ? '*' : '')).join(' ') + '/' + (App.Data.currentConfig.suddenCount ?? 'なし'); [App.Data.createdQuestions, App.Data.currentConfig] = was; App.Creator.renderList(); return r; }), 'ア イ ウ*/なし');
      // 別のセットへ送る: 同点用の印は渡さず、前のセット（最後の1問を取っておく）の同点用は 先3 のまま
      const k1 = () => g.p.evaluate(() => { const s = window.__fakeDb._get('saved_sets/S/k1'), l = App.Sudden.marked(Object.values(s.questions), s.config); return App.Sudden.play(l, s.config).map(q => q.q + (q.sd ? '*' : '')).join(' '); });
      g.eq('送る前', await k1(), '先1 先2 先3*');
      await g.p.evaluate(() => { const s = window.__fakeDb._get('saved_sets/S/k1'), q = { ...App.Data.createdQuestions[2], q: '送った' }; window.__fakeDb.ref('saved_sets/S/k1').update(App.SetSend.plan(s, [q], App.SetMerge.currentFamily()).up); }); await g.p.waitForTimeout(200);
      g.eq('送った後', await k1(), '先1 先2 送った 先3*');
    }),
  ]);
  console.log(`サドンデスの一覧: ${ok}か所 ${bad ? `NG ${bad}` : 'すべて同じ'}`);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
