// 確認用: 減点と配点の順位を「解答順」（間違えた人も入れた、答えた早さの順）で決める（2026-12-31 持ち主 — 2択ビーチフラッグ）
//   1人目だけ 正解+10・誤答−10、2人目から下は正解でも誤答でも0。無解答は順位に数えず0。前からあるセットの点は変わらない
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const FLAG = { mode: 'normal', scoreType: 'ranked', rankPts: [10], rankOtherPts: 0, rankBy: 'answer', lossBy: 'rank', lossRankPts: [10], lossRankOther: 0, wrongDeduct: 10 };
const OLD = { mode: 'normal', scoreType: 'ranked', rankPts: [10], rankOtherPts: 0, wrongDeduct: 10 };
// 答え: [正解か, 開いてからの秒]。null は無解答
const CASES = {
  '1人目誤答・2人目正解': [[false, 1], [true, 2]],
  '1人目正解・2人目誤答': [[true, 1], [false, 2]],
  '2人とも誤答': [[false, 1], [false, 2]],
  '2人とも正解': [[true, 1], [true, 2]],
  '1人目誤答・もう1人無解答': [[false, 3], null],
  '無解答・もう1人正解': [null, [true, 3]],
  '同時に誤答と正解': [[false, 2], [true, 2]],
};
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (vp) => {
    const p = await b.newPage({ viewport: vp || { width: 1280, height: 800 } });
    await p.addInitScript({ path: FAKEFB });
    p.on('pageerror', e => console.log('ERR', e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  const run = async (p, conf, cases, written) => {
    const out = [];
    await p.evaluate(({ conf, written }) => {
      window.open = () => null; window.App.State.currentShowId = 'S';
      const q = written ? { type: 'free_written', q: 'Q', correct: ['a'] } : { type: 'choice', q: '1+1は？', c: ['1', '2'], correct: [1] };
      window.App.Studio.quickStart({ title: 'T', config: conf, questions: [q] });
    }, { conf, written });
    await p.waitForTimeout(1200);
    for (const [name, ans] of Object.entries(cases)) {
      const r = await p.evaluate(async ({ conf, ans, written }) => {
        const S = window.App.Studio, room = window.App.State.currentRoomId, db = window.__fakeDb;
        Object.assign(window.App.Data.currentConfig, conf);
        window.App.State.currentQIndex = 0; S._qWinners = {};
        const q = window.App.Data.studioQuestions[0], right = written ? 'a' : q.correct[0], wrong = written ? 'z' : 1 - right;
        const at = Date.now() - 60000;
        S._answerOpenAt = at; db.ref(`rooms/${room}/status`).update({ answerOpenAt: at });
        const pl = {};
        ans.forEach((a, i) => { pl['p' + i] = Object.assign({ name: 'P' + i, isAlive: true, periodScore: 20, totalScore: 20 }, a ? { lastAnswer: a[0] ? right : wrong, answerTime: at + a[1] * 1000 } : {}); });
        db.ref(`rooms/${room}/players`).set(pl);
        await new Promise(r => setTimeout(r, 200));
        if (written) {
          // 司会者は遅い人から先に判定（〇✕を付けた順ではなく、答えた順で決まる）
          for (let i = ans.length - 1; i >= 0; i--) if (ans[i]) { S.updatePlayerScore('p' + i, ans[i][0]); await new Promise(r => setTimeout(r, 60)); }
          await new Promise(r => setTimeout(r, 100));
          S.flushPendingResults();
        } else S.judgeSimultaneous();
        await new Promise(r => setTimeout(r, 600));
        const now = db._get(`rooms/${room}/players`);
        return ans.map((_, i) => { const x = now['p' + i], d = x.periodScore - 20; return `${d > 0 ? '+' : ''}${d}${x.lastCorrectRank ? `(${x.lastCorrectRank}位)` : ''}`; }).join(' ');
      }, { conf, ans, written });
      out.push(`${name} ${r}`);
    }
    return out.join(' / ');
  };
  const p = await open();
  console.log('解答順:', await run(p, FLAG, CASES));
  const p2 = await open();
  console.log('前のまま:', await run(p2, OLD, CASES));
  const p3 = await open();
  console.log('手書き:', await run(p3, FLAG, { '1人目誤答・2人目正解': CASES['1人目誤答・2人目正解'], '1人目正解・2人目誤答': CASES['1人目正解・2人目誤答'], '2人とも誤答': CASES['2人とも誤答'], '1人目誤答・もう1人無解答': CASES['1人目誤答・もう1人無解答'] }, true));
  const p4 = await open();
  console.log('傾斜と無解答:', await run(p4, Object.assign({}, FLAG, { lossRankPts: [10, 5], lossRankOther: 2, noAnswerLoss: 'same' }), { '3人誤答と無解答': [[false, 1], [false, 2], [false, 3], null] }));

  // ルールの画面 — 押して選び、順位を消した後・足した後に打った点も残る
  for (const [dev, vp] of [['PC', { width: 1440, height: 1000 }], ['スマホ', { width: 390, height: 844 }]]) {
    const c = await open(vp);
    await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await c.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); await c.waitForTimeout(500);
    await c.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await c.waitForTimeout(800);
    await c.evaluate(() => Object.assign(window.App.Data.currentConfig, { mode: 'normal', scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1 }));
    await c.evaluate((sp) => { if (sp) window.App.CreatorMobile.openSheet('rules', 'wrong'); else { const t = document.querySelector('.cp-tab[data-cp-panel="rules"]'); if (t && !t.classList.contains('on')) t.click(); else window.App.Creator.toggleInlinePanel('rules'); } }, dev === 'スマホ');
    await c.waitForTimeout(500);
    const seg = async (label, opt) => { await c.evaluate(({ label, opt }) => { const row = [...document.querySelectorAll('#creator-inline-rules .rp-row')].find(r => r.querySelector('.rp-row-label')?.textContent.trim() === label); [...row.querySelectorAll('button')].find(x => x.textContent.trim() === opt).click(); }, { label, opt }); await c.waitForTimeout(250); };
    const type = (sel, v) => c.evaluate(({ sel, v }) => { const e = document.querySelector(sel); e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, { sel, v });
    const first = await c.evaluate(() => [...document.querySelectorAll('#creator-inline-wrong-body .rp-row')].map(r => r.innerText.replace(/\s+/g, ' ').trim()).join(','));
    await seg('減点', '一律'); await type('#rp-deduct', 10); await c.evaluate(() => document.getElementById('rp-deduct').dispatchEvent(new Event('change')));
    await seg('減点', '解答順');
    await seg('順位', '解答順');
    await c.evaluate(() => { document.querySelectorAll('#rp-ranks .rp-rank-del')[2].click(); document.querySelectorAll('#rp-ranks .rp-rank-del')[1].click(); });
    await type('#rp-ranks .rank-other-input', 0);
    await c.evaluate(() => document.querySelector('#rp-loss-ranks .rp-rank-add').click());
    await type('#rp-loss-ranks .rp-rank:nth-child(2) .rank-pt-input', 4);
    const set = await c.evaluate(() => { const x = window.App.Data.currentConfig; return `${x.rankBy} ${x.rankPts}/${x.rankOtherPts} 減点 ${x.lossBy} ${x.lossRankPts}/${x.lossRankOther} 一律なら${x.wrongDeduct}`; });
    // 早押しに合わない形（1人ずつ）に変えたら、解答順は残さない
    const back = await c.evaluate(() => { const x = Object.assign({}, window.App.Data.currentConfig, { mode: 'turn' }); window.App.RuleEngine.normalize(x, [{ type: 'choice', c: ['1', '2'], correct: [0] }]); return `${x.scoreType}/${x.rankBy}/${x.lossBy}/${x.wrongDeduct}`; });
    console.log(`${dev}: 初め ${first} | ${set} | 順番なら ${back}`);
    await c.close();
  }
  await b.close();
})();
