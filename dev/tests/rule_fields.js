// 見張り: ルールの欄と動きが食い違わない（2027-01-02 年末クイズで見つかった「効かない設定」。持ち主「4つともはい」）
//   1. 「新しいセット」の全部の形式で、まだ書いていない間のルールが見る形（host_creator.js effectiveQuestionsForRestrictions）と、書いた問題の形が同じ。どの形の後に始めても
//   2. パネルの3つの形: 「次のパネル」「誤答のパネル」「指名した人」が、本番で効く形と解答権の時だけ出る（「？」も同じ）
//   3. ドボンの「減点」: 選んだ時からセーフと同じ点（最低1点）が入り、ルールの欄・「？」・スマホの設定の一覧・本番で引かれる点が同じ
//   4. 前のセット: 0点の「減点」・決めていないドボンは、開いて同じ物を押しても変わらない
//   5. 全部の形式×解答権: 解答回数・タップで確定・誤答後／誤答者／ほかの人・合計時間・タイムレースは、効く形だけに欄が出て（WANT）、
//      欄の無い形に値が残っていても「？」にも部屋の設定（rule_engine.js live）にも出ない（2027-01-02 持ち主「全部はい」。本当に効くかは rule_effect.js）
//   SHOT=フォルダ で写真（LOOK=1 なら写真だけ）
const fs = require('fs'), { launch, open, host, goStep } = require('./open_lib.js');
const SHOT = process.env.SHOT || '', bad = [], is = (t, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) bad.push(`${t}: ${g}（決まりは ${w}）`); };
if (SHOT) fs.mkdirSync(SHOT, { recursive: true });
const start = async (p, type) => { await p.evaluate((t) => { App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type); await p.waitForTimeout(700); };
// ルールを開いて、見出しを全部開く
const rules = async (p, sp) => {
  await p.evaluate((sp) => { if (sp) App.CreatorMobile.openSheet('rules'); else { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (t.classList.contains('cp-tab-on')) App.Creator.renderActivePanelContent('rules'); else t.click(); } }, sp); await p.waitForTimeout(450);
  await p.evaluate(() => document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click())); await p.waitForTimeout(150);
};
const close = async (p, sp) => { if (sp) { await p.evaluate(() => App.CreatorMobile.closeSheet()); await p.waitForTimeout(350); } };
const sees = (p, ids) => p.evaluate((ids) => ids.filter(i => { const e = document.getElementById(i), r = e && e.closest('.rp-row'); return !!(r && r.getClientRects().length && getComputedStyle(r).visibility !== 'hidden'); }), ids);
const hit = (p, v) => p.evaluate((v) => document.querySelector(`[data-rp="cdHit"][data-val="${v}"]`).click(), v).then(() => p.waitForTimeout(250));
// ドボンした人の点が出る所全部
const loss = (p, sp) => p.evaluate((sp) => {
  const c = App.Data.currentConfig, e = document.getElementById('cd-deduct'), d = App.RuleCard.build(c, App.Creator.effectiveQuestionsForRestrictions());
  return { hit: c.cdHit, pts: c.wrongDeduct ?? null, field: e ? e.value || e.placeholder : '', card: d.gain.find(x => x[0] === 'ドボンした人')[1], list: sp ? App.CreatorMobile.settingsRows().find(r => r.key === 'wrong').value : '' };
}, sp);
(async () => {
  const b = await launch(), look = !!process.env.LOOK;
  await Promise.all([['スマホ', 390, 844], ['PC', 1280, 900]].map(async ([W, w, h]) => {
    const sp = w < 768, shot = async (p, n) => { if (SHOT) await p.screenshot({ path: `${SHOT}/${W}-${n}.png` }); };
    // ---- 1 ----
    const forms = async () => {
      const p = await open(b, w, h);
      const types = await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type));
      const panels = ['panel_many', 'panel_genre', 'panel_quiz', 'panel_genre', 'panel_many', 'panel_quiz'];
      if (types.length < 14) bad.push(`${W} 形式が${types.length}個しかない`);
      for (const t of types.concat(panels)) {
        await start(p, t);
        const d = await p.evaluate(() => {
          const C = App.Creator, c = App.Data.currentConfig, RE = App.RuleEngine, v = RE.context(c, C.effectiveQuestionsForRestrictions()), q = C._readFormDataForPreview(), r = RE.context(c, [q]);
          return Object.keys(r).filter(k => JSON.stringify(r[k]) !== JSON.stringify(v[k])).map(k => `${k} ${JSON.stringify(v[k])}→${JSON.stringify(r[k])}`);
        });
        is(`${W} ${t} ルールが見る形と書いた問題の形`, d, []);
      }
      await p.context().close();
    };
    // ---- 2 ----
    const panel = async () => {
      const p = await open(b, w, h), IDS = ['rp-pb-pick', 'rp-pb-wrong', 'rp-multi-keep'];
      for (const t of ['panel_genre', 'panel_many', 'panel_genre', 'panel_quiz']) {
        await start(p, t);
        for (const mode of ['nominate', 'buzz', 'turn']) {
          await p.evaluate((m) => { App.Data.currentConfig.mode = m; }, mode); await rules(p, sp);
          const say = t === 'panel_many', one = mode !== 'turn', want = [!say && one && IDS[0], !say && IDS[1], say && mode === 'nominate' && IDS[2]].filter(Boolean);
          is(`${W} ${t} ${mode} の欄`, await sees(p, IDS), want);
          // 「？」: 値を全部入れても、欄の出ない物は出ない
          const live = await p.evaluate(() => { const c = { ...App.Data.currentConfig, panelPick: 'winner', panelWrong: 'close', multiKeep: true }, q = App.Creator._readFormDataForPreview(), d = App.RuleCard.build(c, [q], q).rules.map(r => r[0]); return ['次のパネル', '誤答のパネル', '指名した人'].filter(n => d.includes(n)); });
          is(`${W} ${t} ${mode} の「？」`, live, [want.includes(IDS[0]) && '次のパネル', want.includes(IDS[1]) && '誤答のパネル', want.includes(IDS[2]) && '指名した人'].filter(Boolean));
          if (mode === 'nominate' && t === 'panel_genre') { await p.evaluate(() => document.getElementById('creator-rules-sub-wrong').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150); await shot(p, 'ジャンル×点'); }
          await close(p, sp);
        }
      }
      await p.context().close();
    };
    // ---- 3・4 ----
    const dobon = async () => {
      const p = await open(b, w, h);
      await start(p, 'card_game'); await rules(p, sp);
      is(`${W} ドボン 最初`, await loss(p, sp), { hit: 'zero', pts: await p.evaluate(() => App.Data.currentConfig.wrongDeduct ?? null), field: '', card: '持ち点0', list: sp ? 'ドボン・持ち点0' : '' });
      await hit(p, 'deduct'); await p.evaluate(() => document.getElementById('cd-deduct').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150); await shot(p, 'ドボンの減点');
      is(`${W} ドボン 減点を選んだだけ`, await loss(p, sp), { hit: 'deduct', pts: 1, field: '1', card: '−1点', list: sp ? 'ドボン・−1点' : '' });
      if (sp) { await close(p, sp); await p.evaluate(() => App.CreatorMobile.openSheet('menu')); await p.waitForTimeout(600); await shot(p, 'ドボンの設定の一覧'); await close(p, sp); await rules(p, sp); }
      // セーフの点に合わせる。下げても1点まで。同じ物をもう一度押しても打った点のまま
      await hit(p, 'out'); is(`${W} ドボン 脱落`, await loss(p, sp), { hit: 'out', pts: 0, field: '', card: '脱落', list: sp ? 'ドボン・脱落' : '' });
      await p.evaluate(() => { const e = document.getElementById('cd-safe'); e.value = '3'; e.dispatchEvent(new Event('change')); }); await hit(p, 'deduct');
      is(`${W} ドボン セーフ3点`, (await loss(p, sp)).pts, 3);
      for (let i = 0; i < 4; i++) await p.evaluate(() => document.getElementById('cd-deduct').closest('.rp-num').querySelector('.rp-step[data-step="-1"]').click());
      is(`${W} ドボン 下げて1点まで`, (await loss(p, sp)).pts, 1);
      await p.evaluate(() => { const e = document.getElementById('cd-deduct'); e.value = '5'; e.dispatchEvent(new Event('change')); }); await hit(p, 'deduct');
      is(`${W} ドボン もう一度押しても`, (await loss(p, sp)).pts, 5);
      // セーフを0点にしていても、減点は1点から
      await hit(p, 'zero'); await p.evaluate(() => { const e = document.getElementById('cd-safe'); e.value = '0'; e.dispatchEvent(new Event('change')); }); await hit(p, 'deduct');
      is(`${W} ドボン セーフ0点`, (await loss(p, sp)).pts, 1);
      await p.context().close();
    };
    const old = async () => {
      for (const [n, c, want] of [['0点の減点', { cdHit: 'deduct', wrongDeduct: 0, buzzDeduct: 0 }, { hit: 'deduct', pts: 0, field: 'なし', card: '0点', list: sp ? 'ドボン・0点' : '' }], ['決めていない', {}, { hit: 'zero', pts: null, field: '', card: '持ち点0', list: sp ? 'ドボン・持ち点0' : '' }], ['2点の減点', { wrongDeduct: 2, buzzDeduct: 2 }, { hit: 'deduct', pts: 2, field: '2', card: '−2点', list: sp ? 'ドボン・−2点' : '' }]]) {
        const p = await open(b, w, h);
        await p.evaluate(async ([c]) => { App.State.currentShowId = 'S'; const k = window.db.ref('saved_sets/S').push().key, s = { title: 'T', createdAt: 1, config: { mode: 'turn', scoreType: 'uniform', uniformPts: 4, gameType: 'score', ...c }, design: {}, questions: [{ type: 'choice', mode: 'multi', multi: true, q: 'Q', c: ['a', 'b', 'c', 'd'], correct: [3] }] }; await window.db.ref(`saved_sets/S/${k}`).set(s); App.Creator.loadSet(k, { ...JSON.parse(JSON.stringify(s)), key: k }); }, [c]); await p.waitForTimeout(900);
        await p.evaluate((sp) => { if (sp) App.CreatorMobile.showEdit(0); else App.Creator.edit(0); }, sp); await p.waitForTimeout(700); await rules(p, sp);
        is(`${W} 前のセット ${n}`, await loss(p, sp), want);
        await hit(p, want.hit); is(`${W} 前のセット ${n} 同じ物を押す`, await loss(p, sp), want);
        await p.context().close();
      }
    };
    // 本番で引かれる点
    const play = async () => {
      const s = await open(b, w, h); await start(s, 'card_game'); await rules(s, sp); await hit(s, 'deduct'); const conf = await s.evaluate(() => JSON.parse(JSON.stringify(App.Data.currentConfig))); await s.context().close();
      const p = await host(b, w, h, conf, [{ type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて', c: ['A', 'B', 'C', 'D'], correct: [1] }]); await goStep(p, 2); await p.waitForTimeout(500);
      const who = await p.evaluate(() => { const r = `rooms/${App.State.currentRoomId}`, id = window.__fakeDb._get(`${r}/status`).currentAnswerer; window.__fakeDb.ref(`${r}/players/${id}`).update({ lastAnswer: String(App.Data.studioQuestions[0].correct[0]) }); return id; }); await p.waitForTimeout(2200);
      is(`${W} 本番で引かれる点`, await p.evaluate((id) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players/${id}`).periodScore, who), -1);
      await p.context().close();
    };
    // ---- 5 ----
    const WANT = (t, m) => ({ 解答回数: m === 'normal' && ['free', 'assoc_group'].includes(t), タップで確定: m === 'normal' && t === 'choice', 誤答後: m === 'buzz' && ['free', 'assoc_group'].includes(t), 合計時間: m === 'normal' && ['choice', 'sort'].includes(t), タイムレース: m === 'normal' && ['choice', 'sort'].includes(t) });
    const effect = async (part) => {
      const p = await open(b, w, h), types = (await p.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]:not(.disabled, .hidden)')].map(x => x.dataset.type))).filter((_, i) => i % 2 === part);
      for (const t of types) {
        await start(p, t); await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(200); await rules(p, sp).catch((e) => { throw new Error(`${t} ${e.message}`); });
        const modes = await p.evaluate(() => [...new Set([...document.querySelectorAll('#creator-inline-rules [data-rp="mode"]')].map(x => x.dataset.val))]);
        for (const m of modes.length ? modes : ['']) {
          if (m) { await p.evaluate((m) => document.querySelector(`#creator-inline-rules [data-rp="mode"][data-val="${m}"]`).click(), m); await p.waitForTimeout(350); }
          const r = await p.evaluate(() => {
            const root = document.getElementById('creator-inline-rules'), on = (s) => [...root.querySelectorAll(s)].some(e => !e.closest('.hidden')), c = App.Data.currentConfig, RE = App.RuleEngine, q = App.Creator._readFormDataForPreview();
            const buzz = ['#config-buzz-wrong-action', '#config-buzz-penalty', '#config-buzz-requeue'].map(on), stale = { ...c, answerAttempts: 'multiple', oneTapSubmit: false, buzzWrongAction: 'end', buzzPenalty: 'rest', buzzRequeue: 'reset', buzzV: 2, tieBreak: 'time' };
            const row = [...root.querySelectorAll('.rp-row')].find(x => x.querySelector('#rp-tie')), live = RE.live(stale, [q]), race = RE.live({ ...stale, gameType: 'timerace' }, [q]), card = App.RuleCard.build(stale, [q], q).rules, has = (n, v) => card.some(x => x[0] === n && (!v || x[1] === v));
            return { mode: c.mode, slide: !!c.slideshow, 欄: { 解答回数: on('.ans-attempt-btn'), タップで確定: on('#config-one-tap'), 誤答後: buzz.every(Boolean) || (buzz.some(Boolean) ? '一部だけ' : false), 合計時間: !!row && [...row.querySelectorAll('option')].some(o => o.value === 'time'), タイムレース: on('[data-rp="gameType"][data-val="timerace"]') },
              部屋: { 解答回数: live.answerAttempts === 'multiple', タップで確定: live.oneTapSubmit === false, 誤答後: c.mode === 'buzz' && live.buzzPenalty === 'rest' && live.buzzWrongAction === 'end' && live.buzzRequeue === 'reset', 合計時間: live.tieBreak === 'time', タイムレース: race.gameType === 'timerace' },
              札: { 解答回数: has('解答回数', '複数回'), 誤答後: has('誤答後', '問題終了') && has('誤答者'), 合計時間: has('1位同点', '合計時間') } };
          });
          const want = WANT(t, r.mode), pick = (o, l) => Object.fromEntries(l.map(k => [k, o[k]])), n = `${W} ${t} ${r.mode}`, all = Object.keys(want).filter(k => !(r.slide && /時間|レース/.test(k))); // スライドショーは得点制だけ（勝敗の欄が無い）
          is(`${n} 欄`, r.欄, want); is(`${n} 部屋の設定`, pick(r.部屋, all), pick(want, all));
          is(`${n} 「？」`, pick(r.札, ['解答回数', '合計時間'].filter(k => all.includes(k))), pick(want, ['解答回数', '合計時間'].filter(k => all.includes(k)))); if (r.mode === 'buzz') is(`${n} 「？」の誤答後`, r.札.誤答後, want.誤答後);
        }
        await close(p, sp);
      }
      await p.context().close();
    };
    if (look) { await Promise.all([panel(), dobon()]); return; }
    await Promise.all([forms, panel, dobon, old, play, () => effect(0), () => effect(1)].map((f) => f().catch((e) => bad.push(`${W} ${f.name} 止まった: ${e.message.slice(0, 200)}`)))); // 1つ止まっても、ほかは最後まで見る
  }));
  await b.close();
  bad.forEach(x => console.log('ERR ' + x));
  console.log(bad.length ? `NG ${bad.length}` : 'rule fields ok');
  if (bad.length) process.exitCode = 1;
})();
