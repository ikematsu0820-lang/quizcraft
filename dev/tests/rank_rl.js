// 確認用: 予想のルーレットの前の盤（2026-12-27〜12-30 に作ったセット。盤はセットに1つ、正解は項目1つ）— 当たり・倍率・作る画面・解答者・判定が、新しい盤（rl_board.js）にした後も変わらない
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const FP = require('./form_pick_lib');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const WHEEL = `# 赤黒 2
赤: 1 3 5 7 9 12 14 16 18 19 21 23 25 27 30 32 34 36
黒: 2 4 6 8 10 11 13 15 17 20 22 24 26 28 29 31 33 35
# 奇数偶数 2
奇数: 1 3 5 7 9 11 13 15 17 19 21 23 25 27 29 31 33 35
偶数: 2 4 6 8 10 12 14 16 18 20 22 24 26 28 30 32 34 36
# ダース 3
1〜12: 1 2 3 4 5 6 7 8 9 10 11 12
13〜24: 13 14 15 16 17 18 19 20 21 22 23 24
25〜36: 25 26 27 28 29 30 31 32 33 34 35 36
# 数字 36
0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36`;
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
  // 1. 盤
  let p = await page();
  const rules = await p.evaluate((WHEEL) => {
    const R = window.App.Roulette, q = { type: 'sort', rp: 'rl', correct: '秋田' };
    const jp = {}, rl = { rlText: WHEEL };
    const bj = R.board(jp), br = R.board(rl);
    const ok = (c, a, qq) => R.isCorrect(c, qq || q, a) ? 'o' : 'x';
    return [`都道府県 ${bj.tiers.map(t => `${t.name}${t.groups.length}`).join('/')} 項目${bj.items.length}`,
      `東日本${ok(jp, '0:東日本')} 東北${ok(jp, '1:東北')} 秋田${ok(jp, '2:秋田')} 関東${ok(jp, '1:関東')}`,
      `倍率 東日本${R.odds(jp, '0:東日本')} 東北${R.odds(jp, '1:東北')} 秋田${R.odds(jp, '2:秋田')}`,
      `ルーレット 項目${br.items.length} 赤${ok(rl, '0:赤', { correct: '7' })} 偶数${ok(rl, '1:偶数', { correct: '7' })} 赤倍率${R.odds(rl, '0:赤')} 数字倍率${R.odds(rl, '3:7')}`,
      `道 ${R.chain(jp, q).map(c => c.name).join('›')}`].join(' | ');
  }, WHEEL);
  await p.close();
  // 2. 作る画面
  p = await page();
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click()); await p.waitForTimeout(800);
  await p.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await p.waitForTimeout(700);
  await FP.swap(p, 'rl', 400);
  // 前のセットの問題を開く（新しい問題は新しい盤 — rl_board.js）
  await p.evaluate(() => { const C = window.App.Creator; C.renderForm('sort', { type: 'sort', rp: 'rl', q: '前の問題', c: [], correct: '香川' }); }); await p.waitForTimeout(400);
  const made = await p.evaluate(() => {
    const sel = document.getElementById('rl-ans');
    const n = sel ? sel.options.length - 1 : -1;
    if (sel) { sel.value = '秋田'; sel.dispatchEvent(new Event('change')); }
    document.getElementById('question-text').value = '大雪で話題になったのは？';
    const d = window.App.Creator.getData('sort');
    const miss = window.App.QuizCheck.missing({ type: 'sort', q: 'x', ...d });
    const list = document.getElementById('creator-choices-list');
    return `正解の候補${n} 一覧${list && list.offsetParent ? '見える' : '隠れた'} rp:${d.rp} correct:${d.correct} 足りない:${miss.join('/') || 'なし'}`;
  });
  await p.screenshot({ path: `${OUT}/rank-rl-create.png`, fullPage: true });
  // 競馬に戻すと候補の一覧がまた出る（盤の欄は書きかけに数えない — 確かめの小窓が出ない）
  await FP.swap(p, 'bet');
  const back = await p.evaluate(() => { const l = document.getElementById('creator-choices-list'); return `戻す 一覧${l && l.offsetParent ? '見える' : '隠れた'} 小窓${document.querySelector('.qc-dialog, .dialog-overlay:not(.hidden)') ? 'あり' : 'なし'}`; });
  await p.close();
  // 3. 解答者と判定
  p = await page();
  const Q = { type: 'sort', rp: 'rl', q: '大雪で話題になったのは？', c: [], correct: '秋田' };
  await p.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', rpStake: 'stake' }, questions: [q] }); }, Q);
  await p.waitForTimeout(1200);
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await p.waitForTimeout(1200);
  await p.evaluate((room) => { const me = Object.entries(window.__fakeDb._get(`rooms/${room}/players`) || {}).find(([, v]) => v && v.name === 'あなた'); if (me) window.__fakeDb.ref(`rooms/${room}/players/${me[0]}`).update({ periodScore: 10 }); }, room);
  for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s >= 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
  await p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
  await p.waitForTimeout(1200);
  const tiers = () => p.evaluate(() => [...document.querySelectorAll('.rl-tier')].map(t => `${t.querySelector('.rl-head b').textContent}${t.querySelectorAll('.rl-bet').length}`).join('/'));
  const t0 = await tiers();
  await p.evaluate(() => [...document.querySelectorAll('.rl-bet')].find(b => b.textContent.startsWith('東北')).click()); await p.waitForTimeout(200);
  const t1 = await tiers();
  await p.evaluate(() => [...document.querySelectorAll('.rl-bet')].find(b => b.textContent.startsWith('秋田')).click()); await p.waitForTimeout(200);
  for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('.rp-stake-b[data-d="1"]').click()); await p.waitForTimeout(80); }
  const stake = await p.evaluate(() => `${document.querySelector('.rp-stake-v').value} ${document.querySelector('.rp-stake-x').textContent}`);
  await p.screenshot({ path: `${OUT}/rank-rl-player.png` });
  await p.evaluate(() => [...document.querySelectorAll('#player-input-container button')].find(b => b.textContent.trim() === '送信').click()); await p.waitForTimeout(800);
  const res = await p.evaluate(async (room) => {
    const now = Date.now();
    window.__fakeDb.ref(`rooms/${room}/players`).update({
      x: { name: 'x', periodScore: 4, lastAnswer: '0:東日本', rpBet: 'rl', rpStake: 2, answerTime: now },
      y: { name: 'y', periodScore: 5, lastAnswer: '1:関東', rpBet: 'rl', rpStake: 1, answerTime: now } });
    await new Promise(r => setTimeout(r, 300));
    window.App.State.currentQIndex = 0;
    window.App.Studio.judgeSimultaneous();
    await new Promise(r => setTimeout(r, 700));
    const pl = window.__fakeDb._get(`rooms/${room}/players`);
    return Object.values(pl).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => `${x.name}:${x.lastAnswer}:${x.lastResult}/${x.periodScore}`).join(' ');
  }, room);
  const ansTxt = await p.evaluate(() => window.App.Studio.getAnswerString ? window.App.Studio.getAnswerString(window.App.Data.studioQuestions[0]) : '');
  console.log(`盤 ${rules} || 作る ${made} | ${back} || 段 ${t0} → ${t1} || 賭け ${stake} || 判定 ${res} || 正解 ${ansTxt}`);
  await b.close();
})();
