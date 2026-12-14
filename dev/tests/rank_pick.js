// 確認用: 順位予想（rank_pick.js）— 作る画面（3つのモード・当たりのチェック・保存）、解答者の画面、判定
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async () => {
    const ctx = await b.newContext(PHONE);
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  // 1. 作る画面
  {
    const p = await page();
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click()); await p.waitForTimeout(800);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(700);
    const tabs = () => p.evaluate(() => [...document.querySelectorAll('#rank-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' '));
    console.log('tabs', await tabs(), '| label', await p.evaluate(() => window.App.CreatorMobile.formatLabel().name));
    await p.evaluate(() => {
      document.getElementById('question-text').value = '今年の売上ランキング、上位3つは？';
      const list = document.getElementById('creator-choices-list');
      while (list.querySelectorAll('.sort-row').length < 6) window.App.Creator.addSortInput(list);
      ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'いちご'].forEach((t, i) => { const ta = list.querySelectorAll('.sort-text-input')[i]; ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); });
      // 当たり: いちご → りんご → もも
      [5, 0, 3].forEach(i => list.querySelectorAll('.sort-rank-box')[i].click());
    });
    await p.waitForTimeout(300);
    console.log('section', await p.evaluate(() => document.getElementById('cm-sec-form')?.textContent || [...document.querySelectorAll('.cm-sec')].map(e => e.textContent).join('|')));
    await p.screenshot({ path: `${OUT}/rank-create.png`, fullPage: true });
    // モードを切り替えても中身は残る
    await p.evaluate(() => document.querySelector('#rank-style-tabs [data-style="hb"]').click()); await p.waitForTimeout(400);
    console.log('hb', await tabs(), await p.evaluate(() => [...document.querySelectorAll('.sort-text-input')].map(t => t.value).join(',') + ' / ' + [...document.querySelectorAll('.sort-order-input')].map(h => h.value || '_').join('')));
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '追加して次へ' && b.offsetParent)?.click()); await p.waitForTimeout(600);
    console.log('saved', await p.evaluate(() => JSON.stringify((window.App.Data.createdQuestions || []).map(q => ({ type: q.type, rp: q.rp, c: q.c, correct: q.correct })))));
    console.log('missing', await p.evaluate(() => { const q = window.App.Data.createdQuestions[0]; return JSON.stringify([window.App.QuizCheck.missing(q), window.App.QuizCheck.missing({ ...q, correct: '' }), window.App.QuizCheck.missing({ ...q, correct: 'ABCDEF' })]); }));
    await p.close();
  }
  // 2. 解答者の画面と判定（3つのモード）
  const Q = { type: 'sort', q: '今年の売上ランキング、上位3つは？', c: ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'いちご'], correct: 'FAD', shuffle: false, initialOrder: 'fixed' };
  for (const rp of ['order', 'set', 'hb']) {
    const p = await page();
    await p.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform' }, questions: [q] }); }, { ...Q, rp });
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1200);
    for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
    await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    await p.waitForTimeout(1200);
    const tap = (labels) => p.evaluate((ls) => ls.split('').forEach(l => document.querySelector(`.rp-cand[data-l="${l}"]`).click()), labels);
    const send = () => p.evaluate(() => [...document.querySelectorAll('#player-input-container button')].find(b => b.textContent.trim() === '決定').click());
    console.log(rp, 'help', await p.evaluate(() => document.querySelector('#player-input-container .player-sort-help')?.textContent), 'cands', await p.evaluate(() => document.querySelectorAll('.rp-cand').length));
    if (rp === 'hb') {
      await tap('ABC'); await send(); await p.waitForTimeout(300);
      await tap('FDA'); await send(); await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}/rank-player-hb.png` });
      console.log('log', await p.evaluate(() => [...document.querySelectorAll('.rp-log-row b')].map(e => e.textContent).join(' | ')));
      await tap('FAD'); await send(); await p.waitForTimeout(600);
    } else {
      await tap(rp === 'set' ? 'DFA' : 'FAD'); await p.waitForTimeout(500);
      await p.screenshot({ path: `${OUT}/rank-player-${rp}.png` });
      await send(); await p.waitForTimeout(600);
    }
    // ほかの解答者（外れ・順番違い）を足して判定
    const res = await p.evaluate(async ({ room, rp }) => {
      window.__fakeDb.ref(`rooms/${room}/players`).update({ x: { name: '外れ', periodScore: 0, lastAnswer: 'ABC', answerTime: Date.now() }, y: { name: '順違い', periodScore: 0, lastAnswer: 'DFA', answerTime: Date.now() }, ...(rp === 'hb' ? { z: { name: '早当て', periodScore: 0, lastAnswer: 'FAD', hbTries: 1, answerTime: Date.now() + 5000 } } : {}) });
      await new Promise(r => setTimeout(r, 300));
      Object.assign(window.App.Data.currentConfig, { scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1 });
      window.App.State.currentQIndex = 0;
      window.App.Studio.judgeSimultaneous();
      await new Promise(r => setTimeout(r, 600));
      const pl = window.__fakeDb._get(`rooms/${room}/players`);
      return Object.values(pl).map(x => `${x.name}:${x.lastResult}/${x.periodScore}${x.hbTries ? '/' + x.hbTries + '回' : ''}`).join(' ');
    }, { room, rp });
    console.log(rp, 'judge', res);
    await p.close();
  }
  await b.close();
})();
