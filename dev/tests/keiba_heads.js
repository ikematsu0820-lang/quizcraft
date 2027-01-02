// 確認用: 競馬の頭数・券種の札・1倍以下の倍率（2026-12-31 持ち主「何頭いるか？の方が大事」「上の部分が重すぎる」「倍率は1以下にもできるように」）
//   頭数と倍率は、作る画面・保存・解答者・司会の「？」・モニターが同じ数を出す。どれか1つでもずれたら NG で落ちる
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
let bad = 0;
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g !== w) { bad++; console.log(`NG ${name}: ${g} ／ ほしい ${w}`); } };
const page = async (b, w, h) => {
  const phone = w < 768;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage();
  p.on('console', m => /^cut/.test(m.text()) && console.log(m.text()));
  p.on('pageerror', e => console.log('ERR', w, e.message));
  await p.goto(APP); await p.waitForTimeout(700);
  await p.evaluate(() => {
    window.open = () => null;
    App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType);
    document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click();
    const $ = (s) => [...document.querySelectorAll(s)], R = App.RankPick, C = App.Creator;
    window.T = {
      heads: () => Number(document.getElementById('rp-heads').value),
      rows: () => $('#creator-choices-list .sort-row').length,
      write: (i, t) => { const el = $('#creator-choices-list .sort-text-input')[i]; el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); },
      rank: (i) => $('#creator-choices-list .sort-rank-box')[i].click(),
      ranks: () => $('#creator-choices-list .sort-order-input').map(x => x.value || '-').join(''),
      tiles: () => $('.rp-tk').map(t => t.textContent.replace(/\s/g, '') + (t.querySelector('input') || { value: '' }).value).join(' '),
      on: () => $('.rp-tk.on [data-bet]').map(b => b.dataset.bet).join(),
      tap: (k) => document.querySelector(`.rp-tk [data-bet="${k}"]`).click(),
      odds: (k, v) => { const i = document.querySelector(`[data-odds="${k}"]`); i.value = v; i.dispatchEvent(new Event('change')); return i.value; },
      step: (d) => document.querySelector(`#ig-wrap .rp-step[data-step="${d}"]`).click(),
      q: (t) => { const el = document.getElementById('question-text'); el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); },
      add: () => (innerWidth < 768 ? document.getElementById('cm-next-btn') : document.getElementById('creator-inline-add-btn')).click(),
      last: () => App.Data.createdQuestions[App.Data.createdQuestions.length - 1],
      // 1つの問題の頭数と倍率を、出す所ぜんぶから集める
      seen: (q) => {
        const conf = App.Data.currentConfig, keys = R.betsOf(q);
        const V = { config: conf, questions: [q] };
        let st = document.getElementById('viewer-content'); const own = !st;
        if (own) { st = document.createElement('div'); st.id = 'viewer-content'; document.body.appendChild(st); }
        App.KeibaBoard.oddsStrip(V, { qIndex: 0, step: 'question' });
        const strip = [...document.querySelectorAll('#viewer-kodds b')].map(x => x.textContent).join(' ');
        document.getElementById('viewer-kodds')?.remove(); if (own) st.remove();
        return { play: keys.map(k => `×${R.odds(q, k)}`).join(' '), strip, card: App.RuleCard.build(conf, [q], q).gain.map(g => g[1]).join(' ') };
      },
    };
  });
  await p.waitForTimeout(800);
  if (phone) { await p.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === '問題作成'); if (x) x.click(); }); await p.waitForTimeout(700); }
  return p;
};
const make = async (b, w, h) => {
  const p = await page(b, w, h), t = (f, a) => p.evaluate(f, a), wait = (ms) => p.waitForTimeout(ms), n = (s) => `${w} ${s}`;
  // 1. 新しい問題は8頭。並びは 問題文 → 頭数 → 馬 → 券種
  eq(n('最初'), await t(() => [T.heads(), T.rows(), T.on()]), [8, 8, 'tri']);
  eq(n('最初の札'), await t(() => T.tiles()), '単勝×6.4 複勝×2.1 馬連×21.7 ワイド×7.2 馬単×42 3連複×42 3連単×100');
  eq(n('縦×横は出さない'), await t(() => !!document.getElementById('ig-rows')), false);
  eq(n('並び'), await t(() => ['#question-text', '#rp-heads', '#creator-choices-list', '#rank-bet-pick'].map(s => document.querySelector(s).getBoundingClientRect().top).every((y, i, a) => !i || y > a[i - 1])), true);
  // 札: 段の数・はみ出し・重なり（3桁の倍率でも切れない）
  eq(n('6つ選ぶ'), await t(() => { ['tan', 'umaren', 'wide', 'umatan', 'trio'].forEach(T.tap); return T.on(); }), 'tan,umaren,wide,umatan,trio,tri');
  eq(n('倍率を打つ'), await t(() => [T.odds('tri', '243.6'), T.odds('tan', '0.5'), T.odds('wide', '0.04'), T.odds('umaren', 'abc')]), ['243.6', '0.5', '0.1', '21.7']);
  eq(n('札の形'), await t(() => {
    const r = [...document.querySelectorAll('.rp-tk')].map(e => e.getBoundingClientRect());
    const cv = document.createElement('canvas').getContext('2d');
    const cut = [...document.querySelectorAll('.rp-tk input')].filter(i => { const s = getComputedStyle(i); cv.font = `${s.fontSize} ${s.fontFamily}`; if (cv.measureText(`×${i.value}`).width > i.clientWidth - 4) console.log('cut', i.value, i.clientWidth, cv.font); return cv.measureText(`×${i.value}`).width > i.clientWidth - 4 || i.getBoundingClientRect().bottom > i.closest('.rp-tk').getBoundingClientRect().bottom; }).length;
    const both = [...document.querySelectorAll('.rp-tk.ed')].filter(x => x.querySelector('button').getBoundingClientRect().bottom > x.querySelector('input').getBoundingClientRect().top + 1).length;
    return [new Set(r.map(x => Math.round(x.top))).size, cut, both, r.every(x => x.right <= innerWidth)];
  }), [w < 768 ? 2 : 1, 0, 0, true]);
  await t(() => document.getElementById('rank-bet-pick').scrollIntoView({ block: 'center' })); await wait(150);
  await p.screenshot({ path: `${OUT}/keiba-heads-${w}.png` });
  // 使わない券種を外しても、入れた倍率は戻る。自動の値は選び直しても同じ
  eq(n('外して戻す'), await t(() => { T.tap('tri'); const off = T.on(); T.tap('tri'); return [off, document.querySelector('[data-odds="tri"]').value]; }), ['tan,umaren,wide,umatan,trio', '243.6']);
  // 2. 頭数: − と ＋、打った数、上と下
  eq(n('増やす'), await t(() => { T.step(1); return [T.heads(), T.rows()]; }), [9, 9]);
  await wait(100);
  eq(n('枠連が出る'), await t(() => [T.tiles().includes('枠連'), document.querySelector('[data-odds="tan"]').value, document.querySelector('[data-odds="umaren"]').value]), [true, '0.5', '27.9']);
  eq(n('打つ・上限'), await t(() => { const i = document.getElementById('rp-heads'); i.value = 30; i.dispatchEvent(new Event('change')); return [T.heads(), T.rows()]; }), [18, 18]);
  eq(n('下限'), await t(() => { const i = document.getElementById('rp-heads'); i.value = 1; i.dispatchEvent(new Event('change')); return [T.heads(), T.rows()]; }), [2, 2]);
  await t(() => { const i = document.getElementById('rp-heads'); i.value = 8; i.dispatchEvent(new Event('change')); }); await wait(100);
  // 3. 5頭だけ書く（C の行は空のまま）。空の馬は数えない・着順もずれない
  await t(() => { T.q('有馬記念の1着は？'); ['ア', 'イ', null, 'ウ', 'エ', 'オ'].forEach((x, i) => x && T.write(i, x)); T.rank(3); T.rank(0); T.rank(5); }); await wait(450);
  const shown = await t(() => [...document.querySelectorAll('.rp-tk.on input')].map(i => `×${i.value}`).join(' '));
  eq(n('5頭の時の札'), shown, '×0.5 ×7.7 ×0.1 ×15 ×7.5 ×243.6');
  // 空の欄がある時は、減らしても書いた馬は消えない
  eq(n('空から減る'), await t(() => { T.step(-1); T.step(-1); T.step(-1); return [T.heads(), T.ranks(), !!document.querySelector('.qd-ov')]; }), [5, '2-1-3', false]);
  // 書いた馬が消える時だけ確かめる
  await t(() => { T.step(-1); }); await wait(300);
  eq(n('確かめる'), await t(() => (document.querySelector('.qd-ov')?.innerText || '').includes('「オ」')), true);
  await t(() => [...document.querySelectorAll('.qd-ov button')].find(x => x.textContent.trim() === 'やめる').click()); await wait(400);
  eq(n('やめる'), await t(() => [T.heads(), T.rows(), T.ranks()]), [5, 5, '2-1-3']);
  await t(() => { T.step(1); T.step(1); T.step(1); }); await wait(100);
  await t(() => T.add()); await wait(700);
  const q = await t(() => T.last());
  eq(n('保存'), [q.c, q.correct, q.bets.length, '_heads' in q], [['ア', 'イ', 'ウ', 'エ', 'オ'], 'CAE', 6, false]);
  // 4. 作る画面で見た倍率 = 保存した倍率 = 本番・モニターの帯・司会の「？」
  const seen = await t((q) => T.seen(q), q);
  eq(n('遊ぶ時'), seen.play, shown); eq(n('モニターの帯'), seen.strip, shown); eq(n('司会の？'), seen.card, shown);
  // 続けて作る問題はまた8頭から。前の問題の倍率・券種は残らない
  eq(n('次の問題'), await t(() => [T.heads(), T.rows(), T.on(), document.querySelector('[data-odds="tri"]').value]), [8, 8, 'tri', '100']);
  // 5. 持ち点を賭けないセットは、同じ所に点
  await t(() => { App.Data.currentConfig.rpStake = 'pts'; App.RankPick.extraRows(App.Creator, document.getElementById('rank-bet-pick')); });
  eq(n('賭けない'), await t(() => [T.tiles(), document.querySelectorAll('.rp-tk input').length]), ['単勝3点 複勝1点 馬連5点 ワイド2点 馬単8点 3連複3点 3連単3点', 0]);
  await t(() => { App.Data.currentConfig.rpStake = 'stake'; });
  // 6. 前のセット（4頭・縦×横を決めてある・入れた倍率）は、開いて保存し直しても同じ
  const old = { type: 'sort', rp: 'bet', bets: ['tan', 'tri'], q: '前の問題', c: ['a', 'b', 'c', 'd'], correct: 'BAC', odds: { tan: 3.2, tri: 30 }, shuffle: true };
  await t((old) => { App.Data.createdQuestions.push(JSON.parse(JSON.stringify(old))); App.Creator.edit(App.Data.createdQuestions.length - 1); }, old); await wait(500);
  eq(n('前のセット'), await t(() => [T.heads(), T.rows(), T.ranks(), [...document.querySelectorAll('.rp-tk.on input')].map(i => i.value).join()]), [4, 4, '213-', '3.2,30']);
  eq(n('前のセットの中身'), await t(() => { const q = App.Creator._readFormDataForPreview(); return [q.c, q.correct, q.odds]; }), [old.c, old.correct, old.odds]);
  // 頭数を変えると、最初の値だった単勝だけが変わる
  await t(() => { T.step(1); T.write(4, 'e'); }); await wait(450);
  eq(n('5頭にした'), await t(() => [...document.querySelectorAll('.rp-tk.on input')].map(i => i.value).join()), '4,30');
  // 7. ほかの形に替えると縦×横に戻り、欄は4つから。競馬に戻すと8頭
  await t(() => { App.Creator.resetForm(); }); await wait(300);
  eq(n('ヒット＆ブロー'), await t(() => { App.RankPick.start('hb'); return [!!document.getElementById('rp-heads'), !!document.getElementById('ig-rows'), T.rows()]; }), [false, true, 4]);
  eq(n('競馬に戻す'), await t(() => { App.RankPick.start('bet'); return [T.heads(), T.rows(), !!document.getElementById('ig-rows')]; }), [8, 8, false]);
  // 書いている途中で書く欄を描き直しても、空の馬の数は変わらない
  eq(n('描き直し'), await t(() => { T.step(1); T.step(1); T.write(0, 'x'); const C = App.Creator; C.renderForm('sort', C._readFormDataForPreview()); return [T.heads(), T.rows()]; }), [10, 10]);
  // 一番下まで動かせば、丸い「…」が下の物に重ならない
  if (w < 768) eq(n('…の重なり'), await t(async () => { App.Ui.scrollTo(document.getElementById('creator-view'), 99999); await new Promise(r => setTimeout(r, 200)); const f = [...document.querySelectorAll('.cs-dialbtn, .ed-dialbtn')].find(e => e.getClientRects().length); if (!f) return '…が無い'; const F = f.getBoundingClientRect(); return [...document.querySelectorAll('.rp-tk, #sort-shuffle-chk')].filter(e => { const r = e.getBoundingClientRect(); return r.right > F.left && r.bottom > F.top && r.top < F.bottom; }).length; }), 0);
  await p.context().close();
};
// 8. 1倍以下: 的中は的中のまま、点だけ減る（10点×0.5で−5、1倍は±0、持ち点より多くは減らない）。競馬とルーレットで同じ
const judge = async (b) => {
  const p = await page(b, 1280, 800);
  const r = await p.evaluate(async () => {
    const wait = (ms) => new Promise(r => setTimeout(r, ms)), out = {};
    const run = async (q, conf, players) => {
      App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', rpStake: 'stake', ...conf }, questions: [q] });
      await wait(900);
      const room = App.State.currentRoomId, now = Date.now();
      window.__fakeDb.ref(`rooms/${room}/players`).set(Object.fromEntries(Object.entries(players).map(([k, v]) => [k, { name: k, isAlive: true, answerTime: now, streak: 1, ...v }])));
      await wait(200);
      App.State.currentQIndex = 0; App.Studio.judgeSimultaneous(); await wait(600);
      const pl = window.__fakeDb._get(`rooms/${room}/players`);
      return Object.values(pl).map(x => `${x.name} ${x.lastResult} ${x.periodScore} ${x.lastGain ?? '-'} ${x.lastLoss ?? '-'} 連続${x.streak}`).join(' / ');
    };
    const Q = { type: 'sort', rp: 'bet', bets: ['tan', 'umatan'], q: 'x', c: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], correct: 'CAF', odds: { tan: 0.5, umatan: 1 }, shuffle: false, initialOrder: 'fixed' };
    out.judge = await run(Q, {}, { 半分: { periodScore: 20, lastAnswer: 'C', rpBet: 'tan', rpStake: 10 }, 同じ: { periodScore: 20, lastAnswer: 'CA', rpBet: 'umatan', rpStake: 10 }, 外れ: { periodScore: 20, lastAnswer: 'B', rpBet: 'tan', rpStake: 10 }, 零点: { periodScore: 0, lastAnswer: 'C', rpBet: 'tan', rpStake: 3 } });
    const R = App.RankPick;
    out.text = [R.stakeText(10, 0.5, 20), R.stakeText(10, 1, 20), R.stakeText(3, 10, 0), R.stakeText(3, 0.5, 0)];
    out.settle = [R.stakePts(true, 10, 0.5, 20), R.stakePts(true, 3, 0.1, 0), R.stakePts(false, 5, 9, 2), R.stakePts(true, 3, 10, 0)];
    // モニターの板: 減った的中も「的中」の色で、点は −5 ／ ±0
    const KB = App.KeibaBoard, conf = { rpStake: 'stake' };
    const V = { config: conf, _players: { a: { name: 'a', lastAnswer: 'C', rpBet: 'tan', rpStake: 10, lastResult: 'win', lastGain: -5 }, b: { name: 'b', lastAnswer: 'CA', rpBet: 'umatan', rpStake: 10, lastResult: 'win', lastGain: 0 }, c: { name: 'c', lastAnswer: 'B', rpBet: 'tan', rpStake: 10, lastResult: 'lose', lastLoss: 10 } } };
    const box = document.createElement('div'); box.innerHTML = KB.sideHtml(V, Q, {}, {}, true);
    out.board = [...box.querySelectorAll('.kb-p')].map(x => `${x.className.replace('kb-p ', '')} ${x.querySelector('em')?.textContent || ''}`);
    // モニターの列（7頭から2列、13頭から3列。縦×横を決めた前のセットはその通り）— 本番と同じ描画で数える
    const VW = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); VW.config = { mode: 'normal', rpStake: 'stake' }; VW.roomId = 'R'; VW._players = {};
    out.cols = [];
    for (const [n, d] of [[6], [8], [12], [13], [18], [8, { gridRows: 2, gridCols: 4 }]]) {
      const design = {}; App.Themes.apply(design, 'classic'); Object.assign(design, d || {});
      VW.questions = [{ ...Q, bets: ['tri'], c: Array.from({ length: n }, (_, i) => `馬${i + 1}`), design }];
      VW.render({ step: 'standby', qIndex: 0 }); VW.render({ step: 'reveal_q', qIndex: 0 }); await wait(400);
      const it = [...document.querySelectorAll('#viewer-main-text .c-area > *')];
      out.cols.push(it.length === n ? new Set(it.map(x => Math.round(x.getBoundingClientRect().left))).size : `${it.length}頭`);
    }
    return out;
  });
  eq('判定', r.judge, '半分 win 15 -5 - 連続2 / 同じ win 20 0 - 連続2 / 外れ lose 10 - 10 連続0 / 零点 win 0 0 - 連続2');
  eq('増える点の字', r.text, ['×0.5 → −5点', '×1 → ±0点', '×10 → +27点', '×0.5 → ±0点']);
  eq('持ち点まで', r.settle, [-5, 0, -2, 27]);
  eq('モニターの板', r.board, ['win −5', 'win ±0', 'lose −10']);
  eq('モニターの列', r.cols, [1, 2, 2, 3, 3, 4]);
  await p.context().close();
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] } : {});
  await Promise.all([make(b, 390, 844), make(b, 1280, 800), judge(b)]);
  console.log(bad ? `keiba heads NG ${bad}` : 'keiba heads ok');
  await b.close();
  if (bad) process.exit(1);
})();
