// 確認用: どの形式でも、だれも正解しないまま司会者だけで次の問題へ進める（2026-12-31 持ち主「どっちかの正解が出るまでやらないと先に進めない仕様だった」）
//   形式選びに並ぶ形式を全部、選べる解答権を全部まわす。司会者が押すのは進行ボタン・✕・盤のマス・「…」だけで、〇は一度も押さない。
//   形式選びに新しい形式が増えて見本（SAMPLE）が無い時も落ちる — 形式を足したら、ここにも足す
//   出題中の「正解を表示」は、どの形式でも「正解を表示しますか？」が出てから（続けて押しただけでは決まらない）。締め切ったあとは聞かない（2026-12-31 持ち主）
//   HALF=0/1 で半分ずつ、ONLY=panel_quiz で1つだけ
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const C5 = ['あ社', 'い社', 'う社', 'え社', 'お社'];
const cells = (o) => ['赤', '青', '黄'].map((a, i) => ({ label: o.label ? o.label(i) : '', answer: a, pts: o.pts ? (i + 1) * 10 : null, pq: o.pq ? `問題${i + 1}` : null }));
const NUM = { type: 'numgame', q: '店の数', target: 100, unit: '店', ngRule: 'blackjack', items: [60, 50, 30, 20, 90, 5].map((v, i) => ({ name: '店' + i, value: v })) };
const SAMPLE = {
  free: { q: { type: 'free_oral', q: '問い', correct: ['答え'] } },
  assoc_group: { q: { type: 'assoc_oral', q: 'これは何', c: ['赤い', '丸い', '果物'], correct: 'りんご' } },
  choice: { q: { type: 'choice', q: '問い', c: ['A', 'B', 'C'], correct: [1] } },
  sort: { q: { type: 'sort', q: '小さい順', c: ['3', '1', '2'], correct: 'BCA' } },
  num_group: { q: { type: 'free_written', q: '何人', correct: ['100'] }, conf: { nearPin: true } },
  panel_quiz: { q: { type: 'multi_oral', panel: true, panelQ: true, q: '盤', panels: cells({ pq: true, pts: true }), c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] }, panel: true },
  panel_genre: { q: { type: 'multi_oral', panel: true, panelStyle: 'board', panelQ: true, q: '盤', panels: cells({ label: i => (i < 2 ? '発言' : '謝罪'), pq: true, pts: true }), c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] }, panel: true },
  // 形式選びには無い形（前に作ったセット）: 見出しがそのまま問題
  panel_label: { q: { type: 'multi_oral', panel: true, q: '盤', panels: cells({ label: i => '問' + (i + 1) }), c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] }, panel: true },
  panel_many: { q: { type: 'multi_oral', panel: true, panelSay: true, q: '信号の色', panels: cells({}), c: ['赤', '青', '黄'], correct: ['赤', '青', '黄'] } },
  card_game: { q: { type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて', c: ['A', 'B', 'C', 'D'], correct: [1] } },
  card_sum: { q: NUM, picks: true },
  rank_pick: { q: { type: 'sort', rp: 'bet', q: '売上', c: C5, correct: 'CAE' } },
  rank_rl: { q: { type: 'sort', rp: 'rl', q: 'どこの話', c: [], correct: '1:1', rlBoard: { b: [{ x: 2, r: 1, c: 2, w: ['東日本', '西日本'] }, { x: 5, r: 1, c: 3, w: ['新潟', '秋田', '大阪'] }] } } },
  // 前に作ったセットの盤（セットに1つ・段から開く）
  rank_rl_old: { q: { type: 'sort', rp: 'rl', q: 'どこの話', c: [], correct: '秋田' } },
  rank_hb: { q: { type: 'sort', rp: 'hb', q: '順位', c: C5, correct: 'BAC' } },
  deck: { q: { type: 'free_oral', q: '問い', correct: ['答え'], points: 10, dk: { v: 1, items: [] } }, conf: { deck: true }, modes: ['buzz'] }, // 答え方は画面ごと
  slideshow: { q: { type: 'free_oral', q: '問い', correct: ['答え'] }, conf: { slideshow: true, slideKind: 'nonstop', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2 } },
  slide_flow: { q: { type: 'choice', q: '問い', c: ['A', 'B', 'C', 'D'], correct: [1] }, conf: { slideshow: true, slideKind: 'pick', flowSec: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2 } },
  slide_two: { q: { type: 'choice', q: '問い', sides: ['左', '右'], c: ['A', 'B'], correct: '01', shuffle: false }, conf: { slideshow: true, slideKind: 'two', flowSec: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 2 } },
};
const open = async (b) => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', p._name || '', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(700);
  return p;
};
// 司会者が次に押す物を1つ選んで押す。押した物の名前を返す
const press = (p, o) => p.evaluate(({ panel, picks }) => {
  const S = App.Studio, vis = (e) => !!e && e.offsetParent !== null && !e.disabled && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).pointerEvents !== 'none';
  const $ = (s) => document.querySelector(s);
  const dlg = $('.qd-ov:not(.sh-out)');
  if (dlg) {
    const b = [...dlg.querySelectorAll('button')].find(x => /このパネルを終える/.test(x.textContent)) || dlg.querySelector('.qd-ok') || dlg.querySelector('button');
    b.click(); return '窓:' + b.textContent.trim();
  }
  const ok = $('.tos-ok');
  if (vis(ok)) { ok.click(); return '順番の確定'; }
  const T = window.__nc;
  if (S.currentStepId === 2) {
    // 指名: 1人目を指名
    if (App.Data.currentConfig.mode === 'nominate' && !S._nominatedId && T.nom < 1) { T.nom++; S.nominatePlayer('p0'); return '指名'; }
    // パネル: まだ開いていないマスを選ぶ
    if (panel && S._pb && !S._pb.finished && S._pb.sel === null) {
      const t = [...document.querySelectorAll('#panel-console [data-pb-idx]')].find(vis);
      if (t) { t.click(); if (T.at !== t.dataset.pbIdx) { T.at = t.dataset.pbIdx; T.ng = 0; } return 'マス' + (+t.dataset.pbIdx + 1); }
    }
    // 早押し: 1人だけ押す（まちがえる役）
    if (App.Data.currentConfig.mode === 'buzz' && T.ng < 1 && !S.buzzWinner && T.buzz < 6 && (!S._pb || S._pb.sel !== null)) {
      T.buzz++; const now = Date.now();
      window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p0`).update({ buzzTime: now, buzzPressAt: now }); return '早押し';
    }
    const ng = $('#hc-judge:not(.hidden) .hc-judge-ng');
    if (vis(ng) && (T.ng < 1 || document.getElementById('host-control-view').classList.contains('hc-judging-one'))) { T.ng++; ng.click(); return '✕'; }
    if (picks) { const it = [...document.querySelectorAll('#numgame-console [data-ng-idx]')].find(vis); if (it) { it.click(); return '代わりに引く'; } }
  }
  const m = $('#console-btn-phase-main');
  if (vis(m)) {
    const t = m.textContent.trim(), correct = /^正解を表示$|を発表$/.test(t) && [2, 3, 4].includes(S.currentStepId), early = S.correctEarly();
    S._byHand = m; try { m.click(); } finally { S._byHand = null; }
    if (/もう一度/.test(m.textContent)) T.why.add('2回押しが残っている');
    if (correct) {
      const q = () => { const o = $('.qd-ov:not(.sh-out)'); return o && /(表示|発表)しますか？/.test(o.textContent) ? o : null; };
      if (early !== !!q()) T.why.add(early ? '確かめが出ない' : '締め切ったあとも聞く');
      if (q()) { T.asked++; q().querySelector('.qd-ok').click(); q()?.querySelector('.qd-ok').click(); if (!q() || S.currentStepId === 5) T.why.add('続けて押すと正解が出る'); }
    }
    return t;
  }
  const more = $('#hc-more');
  if (vis(more)) { more.click(); return '…'; }
  return '';
}, o);
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const first = await open(b);
  const kinds = await first.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type));
  const bad = [];
  kinds.filter(k => !SAMPLE[k]).forEach(k => bad.push(`${k}: 見本がない`));
  // 形式ごとに、ルールで選べる解答権を全部
  let cases = [];
  for (const k of Object.keys(SAMPLE)) {
    const s = SAMPLE[k];
    const modes = s.modes || await first.evaluate(([q, conf]) => ['buzz', 'normal', 'turn', 'nominate'].filter(m => { const x = App.RuleEngine.modes(App.RuleEngine.context({ ...conf, mode: m }, [q])).find(y => y.value === m); return x && !x.disabled; }), [s.q, s.conf || {}]);
    if (!modes.length) bad.push(`${k}: 解答権がない`);
    // パネルは誤答のパネル「残す／答えを表示」も
    modes.forEach(mode => (s.panel ? ['keep', 'close'] : [null]).forEach(w => cases.push({ k, mode, w })));
  }
  await first.context().close();
  if (process.env.ONLY) cases = cases.filter(c => process.env.ONLY.split(',').includes(c.k));
  if (process.env.HALF) cases = cases.filter((_, i) => i % 2 === +process.env.HALF);
  const run = async ({ k, mode, w }) => {
    const s = SAMPLE[k], name = `${k}/${mode}${w ? '/' + w : ''}`;
    const p = await open(b); p._name = name;
    const conf = Object.assign({ mode, gameType: 'score' }, s.conf || {}, w ? { panelWrong: w } : {});
    await p.evaluate(([q, conf]) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.__nc = { ng: 0, nom: 0, buzz: 0, asked: 0, why: new Set() }; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: conf, questions: [q, JSON.parse(JSON.stringify(q))] }); }, [s.q, conf]);
    await p.waitForTimeout(1000);
    await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['たろう', 'はなこ'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })); });
    await p.waitForTimeout(500);
    const log = []; let done = false, opened = '';
    for (let i = 0; i < 60 && !done; i++) {
      const t = await press(p, { panel: !!s.panel, picks: !!s.picks });
      if (t && t !== log[log.length - 1]) log.push(t);
      await p.waitForTimeout(/^正解を表示$|を発表$/.test(t) ? 520 : 460);
      done = await p.evaluate(() => App.State.currentQIndex === 1);
      if (s.panel && !done) { const o = await p.evaluate(() => { const pb = (window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`) || {}).pb; return pb ? pb.panels.map(x => `${x.answer || '_'}${x.by ? ':' + x.by : ''}${x.c ? '色' : ''}`).join(',') : ''; }); if (o) opened = o; }
    }
    const pts = await p.evaluate(() => Object.values(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`) || {}).map(x => x.periodScore || 0).join(','));
    const T = await p.evaluate(() => ({ asked: window.__nc.asked, why: [...window.__nc.why] }));
    const why = T.why; asked += T.asked ? 1 : 0;
    if (!done) why.push('次の問題へ進めない');
    if (pts !== '0,0' && !s.picks && k !== 'card_game') why.push(`点が動いた ${pts}`); // カードは引いた結果で点が入る
    if (s.panel && w === 'keep' && opened !== '赤,青,黄') why.push(`開いた答え ${opened}`);
    if (s.panel && log.some(x => /このパネルを終える|…/.test(x))) why.push('盤ごと終えた');
    console.log(`${why.length ? 'NG' : 'ok'} ${name}: ${log.join(' > ')}${opened ? ` | 答え ${opened}` : ''}${why.length ? ` | ${why.join('・')}` : ''}`);
    if (why.length) { bad.push(`${name}: ${why.join('・')}`); if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/nc-${name.replace(/\//g, '-')}.png` }); }
    await p.context().close();
  };
  let asked = 0;
  const q = cases.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const c = q.shift(); try { await run(c); } catch (e) { bad.push(`${c.k}/${c.mode}: ${e.message.split('\n')[0]}`); } } }));
  console.log(bad.length ? 'no correct NG\n' + bad.join('\n') : `no correct ok（${cases.length}通り・確かめ ${asked}通り）`);
  await b.close();
})();
