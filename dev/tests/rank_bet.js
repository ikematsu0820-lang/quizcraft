// 確認用: 順位予想の予想（rank_pick.js）— 順位・顔ぶれ・馬券は1つのタブ。選べる券種を押して決める（1つなら決まり、2つ以上なら解答者が選ぶ）・当たり方・券種ごとの点・配当（2026-12-19 持ち主の指示でまとめた）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (vp) => {
    const ctx = await b.newContext(vp || PHONE);
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800);
    return p;
  };
  // 1. 当たり方（1〜3位が いちご F・りんご A・もも D）
  {
    const p = await page();
    const r = await p.evaluate(() => {
      const R = window.App.RankPick, q = { type: 'sort', rp: 'bet', c: ['a', 'b', 'c', 'd', 'e', 'f'], correct: 'FAD' };
      const t = [['tan', 'F'], ['tan', 'A'], ['fuku', 'D'], ['fuku', 'B'], ['wide', 'DF'], ['wide', 'FB'], ['umaren', 'AF'], ['umaren', 'FD'], ['umatan', 'FA'], ['umatan', 'AF'], ['trio', 'DAF'], ['trio', 'FAB'], ['tri', 'FAD'], ['tri', 'FDA']];
      return t.map(([k, a]) => `${k}${a}:${R.isCorrect(q, a, k) ? 'o' : 'x'}`).join(' ');
    });
    console.log('当たり', r);
    await p.close();
  }
  // 2. 作る画面（PC とスマホ）
  for (const [nm, vp] of [['phone', PHONE], ['pc', { viewport: { width: 1280, height: 860 } }]]) {
    const p = await page(vp);
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click()); await p.waitForTimeout(800);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(700);
    const pick = () => p.evaluate(() => (document.querySelector('#rank-bet-pick .pb-style-lbl')?.textContent || '') + ' ' + [...document.querySelectorAll('#rank-bet-pick button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' '));
    const tabs = await p.evaluate(() => [...document.querySelectorAll('#rank-style-tabs [data-style]')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' '));
    const p1 = await pick();
    // ワイドを足して（2つ → 解答者が選ぶ）、順位を外す（ワイドだけ → 決まり）
    await p.evaluate(() => document.querySelector('#rank-bet-pick [data-bet="wide"]').click()); await p.waitForTimeout(300);
    const p2 = await pick();
    await p.evaluate(() => document.getElementById('rank-style-tabs')?.scrollIntoView({ block: 'start' })); await p.screenshot({ path: path.join(OUT, `rank_bet_${nm}.png`) });
    await p.evaluate(() => document.querySelector('#rank-bet-pick [data-bet="tri"]').click()); await p.waitForTimeout(300);
    await p.evaluate(() => {
      document.getElementById('question-text').value = '売上ランキング';
      const list = document.getElementById('creator-choices-list');
      while (list.querySelectorAll('.sort-row').length < 5) window.App.Creator.addSortInput(list);
      ['りんご', 'みかん', 'ぶどう', 'もも', 'なし'].forEach((t, i) => { const ta = list.querySelectorAll('.sort-text-input')[i]; ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); });
      [3, 0].forEach(i => list.querySelectorAll('.sort-rank-box')[i].click());
    });
    await p.waitForTimeout(300);
    const sec = await p.evaluate(() => window.App.RankPick.sectionText());
    await p.screenshot({ path: `${OUT}/rank-bet-create-${nm}.png` });
    const q = await p.evaluate(() => window.App.Creator.getData ? (() => { const d = window.App.Creator.getData('sort'); return d ? { rp: d.rp, bets: d.bets, bet: d.bet, correct: d.correct, miss: window.App.QuizCheck.missing({ type: 'sort', q: 'x', ...d }) } : null; })() : null);
    console.log(nm, '作る:', tabs, '|', p1, '|', p2, '|', await pick(), '|', sec, '|', JSON.stringify(q));
    await p.close();
  }
  // 3. 解答者が券種を選んで予想 → 判定（配当あり）
  {
    const p = await page();
    const Q = { type: 'sort', rp: 'bet', q: '売上ランキング', c: ['りんご', 'みかん', 'ぶどう', 'もも', 'なし', 'いちご'], correct: 'FAD', shuffle: false, initialOrder: 'fixed' };
    await p.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', rpPay: 'on' }, questions: [q] }); }, Q);
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await p.waitForTimeout(1200);
    for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
    await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
    await p.waitForTimeout(1200);
    const st = () => p.evaluate(() => `${document.querySelector('#player-input-container .player-sort-help')?.textContent} / 枠${document.querySelector('.sort-seq-container').hidden ? 0 : document.querySelectorAll('.sort-seq-slot').length}`);
    const before = await st();
    const bets = await p.evaluate(() => [...document.querySelectorAll('.rp-bet')].map(b => b.innerText.replace(/\s+/g, '')).join(','));
    await p.evaluate(() => document.querySelector('.rp-bet[data-bet="umatan"]').click()); await p.waitForTimeout(200);
    await p.evaluate(() => 'FA'.split('').forEach(l => document.querySelector(`.rp-cand[data-l="${l}"]`).click())); await p.waitForTimeout(300);
    const after = await st();
    await p.screenshot({ path: `${OUT}/rank-bet-player.png` });
    await p.evaluate(() => [...document.querySelectorAll('#player-input-container button')].find(b => b.textContent.trim() === '送信').click()); await p.waitForTimeout(600);
    console.log('解答者:', bets, '|', before, '→', after);
    const res = await p.evaluate(async (room) => {
      const now = Date.now();
      // 馬単: あなた(当たり)・x(外れ)・y(外れ) → 3人中1人で ×3。複勝（6頭なので2着まで — JRA）: z(3着で外れ)・w(当たり) → ×2
      window.__fakeDb.ref(`rooms/${room}/players`).update({
        x: { name: 'x', periodScore: 0, lastAnswer: 'AF', rpBet: 'umatan', answerTime: now }, y: { name: 'y', periodScore: 0, lastAnswer: 'BC', rpBet: 'umatan', answerTime: now },
        z: { name: 'z', periodScore: 0, lastAnswer: 'D', rpBet: 'fuku', answerTime: now }, w: { name: 'w', periodScore: 0, lastAnswer: 'A', rpBet: 'fuku', answerTime: now }, v: { name: 'v', periodScore: 0, lastAnswer: 'FAD', rpBet: 'tri', answerTime: now } });
      await new Promise(r => setTimeout(r, 300));
      window.App.State.currentQIndex = 0;
      window.App.Studio.judgeSimultaneous();
      await new Promise(r => setTimeout(r, 600));
      const pl = window.__fakeDb._get(`rooms/${room}/players`);
      return Object.values(pl).map(x => `${x.name}:${x.rpBet}:${x.lastResult}/${x.periodScore}`).join(' ');
    }, room);
    console.log('判定:', res);
    await p.close();
  }
  // 4. ルール
  {
    const p = await page();
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click()); await p.waitForTimeout(800);
    await p.evaluate(() => { window.App.Data.createdQuestions = [{ type: 'sort', rp: 'bet', bet: 'tan', q: 'x', c: ['a', 'b', 'c', 'd'], correct: 'AB' }, { type: 'sort', rp: 'bet', bet: 'tri', q: 'y', c: ['a', 'b', 'c', 'd'], correct: 'ABC' }]; window.App.Creator.rankPick = 'bet'; });
    await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'ルール' && b.offsetParent)?.click()); await p.waitForTimeout(700);
    await p.evaluate(() => { const s = document.getElementById('rp-pay'); if (s) { s.value = 'on'; s.dispatchEvent(new Event('change')); } }); await p.waitForTimeout(300);
    const txt = await p.evaluate(() => (document.getElementById('creator-inline-correct')?.innerText || '').replace(/\s+/g, ' ').trim());
    await p.screenshot({ path: `${OUT}/rank-bet-rules.png`, fullPage: true });
    console.log('ルール:', txt, '|', await p.evaluate(() => JSON.stringify(window.App.RuleCard.build(window.App.Data.currentConfig, window.App.Creator.effectiveQuestionsForRestrictions()))));
    await p.close();
  }
  await b.close();
})();
