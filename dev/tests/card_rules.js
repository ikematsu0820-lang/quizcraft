// 確認用: カードのルール（card_rules.js）— ルール画面の項目、書く画面の「勝利条件」を隠す、ドボン・カウントアップの遊び方
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ZERO = process.env.CASE === 'zero'; // ドボン「0点」だけ流す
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
  const click = (p, t) => p.evaluate((t) => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === t && b.offsetParent)?.click(), t);
  const rules = (p) => p.evaluate(() => ['creator-inline-mode-body', 'creator-inline-correct', 'creator-inline-wrong-body'].map(id => (document.getElementById(id)?.innerText || '').replace(/\s+/g, ' ').trim()).join(' || '));
  // 1. ルール画面（ドボン → カウントアップ）
  if (!ZERO) {
    const p = await page();
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="card_game"]').click()); await p.waitForTimeout(800);
    await click(p, 'ルール'); await p.waitForTimeout(600);
    console.log('dobon', await rules(p));
    await p.evaluate(() => document.querySelector('[data-rp="cdHit"][data-val="out"]').click()); await p.waitForTimeout(300);
    await p.evaluate(() => { const s = document.getElementById('cd-end'); s.value = 'all'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(300);
    console.log('dobon2', await rules(p));
    await p.screenshot({ path: `${OUT}/card-rules-dobon.png`, fullPage: true });
    console.log('dconf', await p.evaluate(() => { const c = window.App.Data.currentConfig; return [c.mode, c.cdHit, c.cdEnd, window.App.RuleEngine.describe(c, window.App.Creator.effectiveQuestionsForRestrictions())].join(' / '); }));
    await click(p, '閉じる'); await p.waitForTimeout(300);
    await click(p, '問題作成'); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelector('#card-style-tabs [data-style="sum"]').click()); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(600);
    console.log('form 勝利条件 visible', await p.evaluate(() => [...document.querySelectorAll('*')].some(e => e.offsetParent && e.children.length === 0 && e.textContent.trim() === '勝利条件')));
    await p.screenshot({ path: `${OUT}/card-form-sum.png`, fullPage: true });
    await click(p, 'ルール'); await p.waitForTimeout(600);
    console.log('sum', await rules(p));
    await p.evaluate(() => document.querySelector('[data-rp="ngWin"][data-val="burst"]').click()); await p.waitForTimeout(300);
    console.log('sum2', await rules(p), '| sel', await p.evaluate(() => document.getElementById('ng-rule')?.value));
    await p.evaluate(() => document.querySelector('[data-rp="ngWin"][data-val="near"]').click()); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/card-rules-sum.png`, fullPage: true });
    await p.close();
  }
  // 進行の準備: 3人入れて、順番を確定して、出題まで
  const start = async (q, config, players) => {
    const p = await page();
    await p.evaluate(({ q, config }) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config, questions: [q] }); }, { q, config });
    await p.waitForTimeout(1200);
    const room = await p.evaluate(() => window.App.State.currentRoomId);
    await p.evaluate(({ room, players }) => window.__fakeDb.ref(`rooms/${room}/players`).set(players), { room, players });
    await p.waitForTimeout(600);
    await p.evaluate(() => { const b = [...document.querySelectorAll('#turn-order-setup button')].find(x => x.textContent.includes('順番を確定')); if (b) b.click(); });
    await p.waitForTimeout(400);
    for (let i = 0; i < 6; i++) { if ((await p.evaluate(() => window.App.Studio.currentStepId)) === 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
    return { p, room };
  };
  const P3 = { a: { name: '赤井', periodScore: 0, isAlive: true }, b: { name: '青木', periodScore: 0, isAlive: true }, c: { name: '黄田', periodScore: 0, isAlive: true } };
  // 2. ドボン: 脱落・セーフが無くなるまで
  if (!ZERO) {
    const { p, room } = await start({ type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて', c: ['A', 'B', 'C', 'D', 'E'], correct: [1] }, { mode: 'turn', scoreType: 'uniform', uniformPts: 2, cdHit: 'out', cdEnd: 'all' }, P3);
    const sq = await p.evaluate(() => window.App.Data.studioQuestions[0]);
    const trap = sq.correct.map(Number)[0];
    const picks = [0, 1, 2, 3, 4].filter(i => i !== trap);
    picks.splice(1, 0, trap); // 2人目がドボン
    const seq = [];
    for (const pick of picks) {
      const st = await p.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
      if (!st.currentAnswerer || (await p.evaluate(() => window.App.Studio.currentStepId)) !== 2) break;
      seq.push(st.currentAnswererName + (pick === trap ? '(ドボン)' : ''));
      await p.evaluate(([room, cur, pick]) => window.__fakeDb.ref(`rooms/${room}/players/${cur}`).update({ lastAnswer: String(pick) }), [room, st.currentAnswerer, pick]);
      await p.waitForTimeout(2000);
    }
    const res = await p.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(x => `${x.name}:${x.periodScore}${x.isAlive === false ? '/脱落' : ''}`).join(' ') + ' step' + window.App.Studio.currentStepId, room);
    console.log('dobon play', seq.join('>'), '|', res);
    await p.close();
  }
  // 2b. ドボン: 0点（持ち点が全部消える）・セーフが無くなるまで。3人目までセーフ、4人目（赤井の2回目）がドボン
  if (ZERO) {
    const { p, room } = await start({ type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて', c: ['A', 'B', 'C', 'D', 'E'], correct: [1] }, { mode: 'turn', scoreType: 'uniform', uniformPts: 2, cdHit: 'zero', cdEnd: 'all' }, P3);
    const sq = await p.evaluate(() => window.App.Data.studioQuestions[0]);
    const trap = sq.correct.map(Number)[0];
    const picks = [0, 1, 2, 3, 4].filter(i => i !== trap);
    picks.splice(3, 0, trap); // 4回目（赤井）がドボン
    const seq = [];
    for (const pick of picks) {
      const st = await p.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status`), room);
      if (!st.currentAnswerer || (await p.evaluate(() => window.App.Studio.currentStepId)) !== 2) break;
      seq.push(st.currentAnswererName + (pick === trap ? '(ドボン)' : ''));
      await p.evaluate(([room, cur, pick]) => window.__fakeDb.ref(`rooms/${room}/players/${cur}`).update({ lastAnswer: String(pick) }), [room, st.currentAnswerer, pick]);
      await p.waitForTimeout(2000);
    }
    const res = await p.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(x => `${x.name}:${x.periodScore}${x.isAlive === false ? '/脱落' : ''}`).join(' ') + ' step' + window.App.Studio.currentStepId, room);
    console.log('dobon zero', seq.join('>'), '|', res);
    await p.close();
  }
  // 3. カウントアップ: 超えたら0に戻る・ストップできない・負けた人の減点
  if (!ZERO) {
    const Q = { type: 'numgame', q: '店舗数', target: 100, unit: '店', ngRule: 'blackjack', items: [{ name: 'あ', value: 60 }, { name: 'い', value: 50 }, { name: 'う', value: 30 }, { name: 'え', value: 20 }, { name: 'お', value: 90 }, { name: 'か', value: 5 }] };
    const { p, room } = await start(Q, { mode: 'turn', scoreType: 'uniform', uniformPts: 3, ngWin: 'near', ngBust: 'reset', ngStop: 'off', ngLoss: 1 }, { a: P3.a, b: P3.b });
    const r = await p.evaluate(async () => {
      const S = window.App.Studio, ng = S._ng;
      if (!ng) return 'no ng';
      const out = [`stop:${ng.canStop}`];
      for (const idx of [0, 1, 2, 4, 3, 5]) { const c = S.ngCurrentId(); if (!c || ng.finished) break; S.ngApplyPick(c, idx); out.push(`${ng.names[c]}+${ng.items[idx].value}=${ng.totals[c]}`); if (!ng.finished) S.ngAdvance(); }
      await new Promise(r => setTimeout(r, 500));
      return out.join(' ') + ` | ${ng.result && ng.result.text}`;
    });
    const sc = await p.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`)).map(x => `${x.name}:${x.lastResult}/${x.periodScore}`).join(' '), room);
    console.log('count play', r, '|', sc);
    await p.close();
  }
  await b.close();
})();
