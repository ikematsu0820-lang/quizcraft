// 確認用: 「解答順」を連想の一斉・早押しの減点・配点「先着」にも（2026-12-31 持ち主「3つともはい」）
//   連想の一斉は、早さの点（早い人ほど高得点・先着・一番乗り）を、司会者が〇を付けた順でなく答えた順で。早さを使わないセットは前のまま、すぐ入る
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const RANKED = { mode: 'normal', scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1 };
const ORDER = { lossBy: 'rank', lossRankPts: [10], lossRankOther: 0, wrongDeduct: 10 };
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  let ng = 0;
  const check = (name, got, want) => { const ok = got === want; if (!ok) ng++; console.log(`${ok ? 'ok' : 'NG'}  ${name}: ${got}${ok ? '' : `（ほしい: ${want}）`}`); };
  const open = async (type, conf, vp) => {
    const p = await b.newPage({ viewport: vp || { width: 1280, height: 800 } });
    await p.addInitScript({ path: FAKEFB });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    if (!type) return p;
    await p.evaluate(({ type, conf }) => {
      window.open = () => null; window.App.State.currentShowId = 'S';
      const q = type === 'choice' ? { type, q: 'Q', c: ['1', '2'], correct: [1] } : { type, q: 'Q', c: ['h1', 'h2'], correct: ['a'] };
      window.App.Studio.quickStart({ title: 'T', config: conf, questions: [q] });
    }, { type, conf });
    await p.waitForTimeout(1200);
    return p;
  };
  // 一斉: ans = [正解か, 秒]。司会者は遅い人から判定する
  const normal = async (type, conf, ans) => {
    const p = await open(type, conf);
    const r = await p.evaluate(async ({ type, ans }) => {
      const S = window.App.Studio, room = window.App.State.currentRoomId, db = window.__fakeDb, wait = (t) => new Promise(r => setTimeout(r, t));
      window.App.State.currentQIndex = 0; S._qWinners = {}; S._qGains = {};
      const q = window.App.Data.studioQuestions[0], ch = type === 'choice', right = ch ? q.correct[0] : 'a', wrong = ch ? 1 - right : 'z';
      const at = Date.now() - 60000; S._answerOpenAt = at; db.ref(`rooms/${room}/status`).update({ answerOpenAt: at });
      const pl = {}; ans.forEach((a, i) => { pl['p' + i] = Object.assign({ name: 'P' + i, isAlive: true, periodScore: 20, totalScore: 20 }, a ? { lastAnswer: a[0] ? right : wrong, answerTime: at + a[1] * 1000, answerHint: 1 } : {}); });
      db.ref(`rooms/${room}/players`).set(pl); await wait(200);
      let mid = '';
      if (ch) S.judgeSimultaneous();
      else {
        for (let i = ans.length - 1; i >= 0; i--) if (ans[i]) { S.updatePlayerScore('p' + i, ans[i][0]); await wait(60); }
        mid = Object.values(db._get(`rooms/${room}/players`)).some(x => x.lastResult) ? 'すぐ' : '控え';
        if (S._holdsResult(q)) S.flushPendingResults();
      }
      await wait(700);
      const now = db._get(`rooms/${room}/players`), g = (db._get(`rooms/${room}/status`) || {}).revealGains || [];
      return [ans.map((_, i) => { const d = now['p' + i].periodScore - 20; return `${d > 0 ? '+' : ''}${d}`; }).join(' '), mid, g.map(x => `${x.n}+${x.g}`).sort().join(' ')].filter(Boolean).join(' | ');
    }, { type, ans });
    await p.close(); return r;
  };
  // 早押し: seq = 押した順の [正解か]。order は司会者が判定する順（一覧の時）
  const buzz = async (conf, seq, order, full) => {
    const p = await open('free_written', Object.assign({ mode: 'buzz', scoreType: 'uniform', uniformPts: 10, buzzWrongAction: 'next' }, conf));
    const r = await p.evaluate(async ({ seq, order, full }) => {
      const S = window.App.Studio, room = window.App.State.currentRoomId, db = window.__fakeDb, wait = (t) => new Promise(r => setTimeout(r, t));
      const at = Date.now() - 5000, pl = {};
      seq.forEach((_, i) => { pl['p' + i] = { name: 'P' + i, isAlive: true, periodScore: 20, totalScore: 20, lastAnswer: 'x' + i, buzzTime: at + i * 1000 }; });
      pl.z = { name: 'Z', isAlive: true, periodScore: 20, totalScore: 20 };
      S.currentStepId = 2; S._qTries = []; db.ref(`rooms/${room}/players`).set(pl); await wait(300);
      for (const i of order) {
        if (S.wbOn('queue')) S.judgeWrittenQueue('p' + i, seq[i]); else { S.buzzWinner = 'p' + i; S.judgeBuzz(seq[i]); }
        await wait(500);
      }
      const now = db._get(`rooms/${room}/players`);
      const st = db._get(`rooms/${room}/status`) || {};
      return seq.map((_, i) => { const x = now['p' + i], d = x.periodScore - 20; return `${d > 0 ? '+' : ''}${d}${full && x.winRank ? `(${x.winRank}番目 +${x.lastGain} 計${x.totalScore - 20})` : ''}`; }).join(' ')
        + (full ? ` | ${(st.wbWinners || []).map(x => `${x.name}+${x.gain}`).join(' ')} | ${Object.values(S._qWinners).join(' ')}` : '');
    }, { seq, order, full });
    await p.close(); return r;
  };
  const both = [[true, 1], [true, 5]], miss = [[false, 1], [true, 5]];
  await Promise.all([
    (async () => {
      check('連想 早い人ほど高得点', await normal('assoc_written', RANKED, both), '+10 +5 | 控え | P0+10 P1+5');
      check('連想 先着1人', await normal('assoc_written', { mode: 'normal', scoreType: 'first', firstN: 1, firstPts: 10 }, both), '+10 0 | 控え | P0+10 P1+0');
      check('連想 一番乗り', await normal('assoc_written', { mode: 'normal', scoreType: 'uniform', uniformPts: 1, fastBonus: 5 }, both), '+6 +1 | 控え | P0+6 P1+1');
      check('連想 ヒントの点＋一番乗り', await normal('assoc_written', { mode: 'normal', scoreType: 'hint', hintPts: [7, 3], fastBonus: 5 }, both), '+12 +7 | 控え | P0+12 P1+7');
      check('連想 一律は前のまま', await normal('assoc_written', { mode: 'normal', scoreType: 'uniform', uniformPts: 1, wrongDeduct: 2 }, miss), '-2 +1 | すぐ');
      check('連想 解答順', await normal('assoc_written', Object.assign({}, RANKED, ORDER, { rankBy: 'answer', rankPts: [10], rankOtherPts: 0 }), miss), '-10 0 | 控え | P1+0');
    })(),
    (async () => {
      const FIRST = { mode: 'normal', scoreType: 'first', firstN: 1, firstPts: 10 };
      check('先着 正解順（前のまま）', await normal('choice', FIRST, miss), '0 +10');
      check('先着 解答順', await normal('choice', Object.assign({ rankBy: 'answer' }, FIRST), miss), '0 0');
      check('先着 解答順 1人目正解', await normal('choice', Object.assign({ rankBy: 'answer' }, FIRST), both), '+10 0');
      check('先着 解答順 手書き', await normal('free_written', Object.assign({ rankBy: 'answer' }, FIRST), miss), '0 0 | 控え | P1+0');
      check('手書き 帯の点も答えた順', await normal('free_written', RANKED, both), '+10 +5 | 控え | P0+10 P1+5');
    })(),
    (async () => {
      check('早押し 解答順 誤答・誤答・正解', await buzz(ORDER, [false, false, true], [0, 1, 2]), '-10 0 +10');
      check('早押し 解答順 5・3・0', await buzz(Object.assign({}, ORDER, { lossRankPts: [5, 3] }), [false, false, false], [0, 1, 2]), '-5 -3 0');
      check('早押し 一律（前のまま）', await buzz({ wrongDeduct: 10 }, [false, false, true], [0, 1, 2]), '-10 -10 +10');
      check('一覧 後ろから判定しても押した順', await buzz(Object.assign({ wbJudge: 'queue', wbAfterCorrect: 'continue' }, ORDER), [false, false, true], [2, 1, 0]), '-10 0 +10');
      check('一覧 1人目正解・2人目誤答', await buzz(Object.assign({ wbJudge: 'queue', wbAfterCorrect: 'continue' }, ORDER), [true, false], [0, 1]), '+10 0');
    })(),
    // 早押し手書きの一覧 ×「正解者は抜けて続ける」: 後ろから〇を付けても、点と順番は押した順（2026-12-31 持ち主「はい」）
    (async () => {
      const Q = { wbJudge: 'queue', wbAfterCorrect: 'continue' }, QR = Object.assign({}, RANKED, Q, { mode: 'buzz' }), all = [true, true, true];
      const want = '+10(1番目 +10 計10) +5(2番目 +5 計5) +3(3番目 +3 計3) | P0+10 P1+5 P2+3 | P0 P1 P2';
      check('一覧 早い人ほど高得点 後ろから', await buzz(QR, all, [2, 1, 0], true), want);
      check('一覧 早い人ほど高得点 前から', await buzz(QR, all, [0, 1, 2], true), want);
      check('一覧 間の人が誤答', await buzz(QR, [true, false, true], [2, 1, 0]), '+10 0 +5');
      check('一覧 先着1人', await buzz(Object.assign({ scoreType: 'first', firstN: 1, firstPts: 10 }, Q), all, [1, 2, 0]), '+10 0 0');
      check('一覧 一番乗り', await buzz(Object.assign({ fastBonus: 5 }, Q), all, [1, 0, 2]), '+15 +10 +10');
      check('1人ずつは前のまま', await buzz(Object.assign({}, QR, { wbJudge: 'one' }), all, [0, 1, 2]), '+10 +5 +3');
    })(),
  ]);
  // 選べる所・選べない所（選べない形に変えたら元に戻る）
  const p = await open();
  const can = await p.evaluate(() => {
    const RE = window.App.RuleEngine;
    const f = (type, conf, q) => { const c = Object.assign({ lossBy: 'rank', rankBy: 'answer', wrongDeduct: 5 }, conf), qs = [Object.assign({ type }, q)]; RE.normalize(c, qs); return `${c.lossBy ? '減' : '-'}${c.rankBy ? '順' : '-'}`; };
    return [f('assoc_written', { mode: 'normal' }), f('free_oral', { mode: 'buzz' }), f('assoc_oral', { mode: 'buzz' }), f('free_oral', { mode: 'buzz', buzzWrongAction: 'end' }), f('free_oral', { mode: 'turn' }), f('free_oral', { mode: 'buzz', gameType: 'territory' })].join(' ');
  });
  check('連想 早押し 連想早押し 誤答で終わり 順番 陣取り', can, '減順 減- 減- -- -- --');
  await p.close();
  // 画面: 早押しの減点と、先着の順位
  for (const [dev, vp] of [['PC', { width: 1440, height: 1000 }], ['スマホ', { width: 390, height: 844 }]]) {
    for (const [card, conf, want] of [['free', { mode: 'buzz', buzzWrongAction: 'next' }, 'なし／一律／解答順'], ['choice', { mode: 'normal', scoreType: 'first' }, '正解順／解答順']]) {
      const c = await open(null, null, vp);
      await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
      await c.evaluate((k) => document.querySelector(`#select-type-view .type-select-card[data-type="${k}"]`).click(), card); await c.waitForTimeout(500);
      await c.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await c.waitForTimeout(800);
      await c.evaluate((x) => Object.assign(window.App.Data.currentConfig, x), conf);
      await c.evaluate((sp) => { if (sp) window.App.CreatorMobile.openSheet('rules'); else { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (t && !t.classList.contains('on')) t.click(); else window.App.Creator.toggleInlinePanel('rules'); } }, dev === 'スマホ');
      await c.waitForTimeout(500);
      const id = card === 'free' ? '#rp-loss-by' : '#rp-rank-by';
      const got = await c.evaluate((id) => { const s = document.querySelector(id); return s ? [...s.options].map(o => o.textContent).join('／') : 'なし'; }, id);
      check(`${dev} ${card === 'free' ? '早押しの減点' : '先着の順位'}`, got, want);
      await c.evaluate((id) => { const s = document.querySelector(id); s.value = id === '#rp-loss-by' ? 'rank' : 'answer'; s.dispatchEvent(new Event('change')); }, id); await c.waitForTimeout(300);
      check(`${dev} 選んだ後`, await c.evaluate(() => { const x = window.App.Data.currentConfig; return `${x.lossBy || '-'} ${x.rankBy || '-'}`; }), card === 'free' ? 'rank -' : '- answer');
      if (process.env.SHOT) { await c.evaluate((id) => { const s = document.querySelector(id); s && s.closest('.rp-row, div') && s.parentElement.scrollIntoView({ block: 'center' }); }, id); await c.waitForTimeout(300); await c.screenshot({ path: `${process.env.SHOT}/${card}-${dev === 'PC' ? 'pc' : 'sp'}.png` }); }
      await c.close();
    }
  }
  await b.close();
  console.log(ng ? `NG ${ng}件` : '全部そろった');
  process.exit(ng ? 1 : 0);
})();
