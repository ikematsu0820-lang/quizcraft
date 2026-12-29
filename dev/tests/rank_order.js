// 確認用: 競馬の発表（2026-12-29 持ち主「4位以下を発表し、3位、2位1位って順番に出る方が盛り上がる」）
//   1. 倍率の上限で券種の差が消えない（9頭・上限10倍）
//   2. 下から1つずつ: 4位以下 → 3位 → 2位 → 1位。司会者のボタンの言葉、モニターの開き方、解答者の「ハズレ確定」
//   3. 一度に: モニターの動きが終わるまで、解答者の手元に当たり外れと点を出さない
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const HORSES = ['雨', '旺', '金', '高', '災', '震', '変', '滅', '漏'];
// 1着 高(D) 2着 雨(A) 3着 漏(I)、4位以下 旺 金 災 震 変 滅
const Q = { type: 'sort', rp: 'bet', bets: ['tan', 'wide', 'umaren', 'umatan', 'trio', 'tri'], oddsMax: 10, odds: { tan: 3, wide: 4, umaren: 6, umatan: 10, trio: 15, tri: 40 }, q: '今年の漢字（2位以下）', c: HORSES, correct: 'DAIBCEFGH', shuffle: false, initialOrder: 'fixed' };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  // ---------- 1. 倍率 ----------
  const ctx = await b.newContext(PHONE);
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  // 倍率は出題者が決める（q.odds、2026-12-29 持ち主）。最初の値は計算（上限なし）、決めていない前の問題は前の上限をかけた値
  const odds = await p.evaluate((q) => {
    const R = window.App.RankPick, nm = (k) => R.bet(k, 3, 9).name;
    const set = q.bets.map(k => `${nm(k)}${R.odds(q, k)}`).join(' ');
    const def = q.bets.concat('waku').map(k => `${nm(k)}${R.defaultOdds(q, k)}`).join(' ');
    const old = Object.assign({}, q); delete old.odds;
    const legacy = q.bets.map(k => `${nm(k)}${R.odds(old, k)}`).join(' ');
    return `決めた ${set} | 最初 ${def} | 前の問題 ${legacy}`;
  }, Q);
  // 作る画面: 券種ごとの倍率の行 → 3連単を50に → 保存する中身
  const make = await (async () => {
    const c0 = await b.newContext(PHONE); await c0.addInitScript({ path: FAKEFB });
    const pc = await c0.newPage(); pc.on('pageerror', e => console.log('ERR', e.message));
    await c0.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await pc.goto(APP); await pc.waitForTimeout(800);
    await pc.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
    await pc.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="rank_pick"]').click()); await pc.waitForTimeout(800);
    await pc.evaluate(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === '問題作成' && b.offsetParent)?.click()); await pc.waitForTimeout(700);
    await pc.evaluate(() => {
      document.getElementById('question-text').value = '今年の漢字';
      const list = document.getElementById('creator-choices-list');
      while (list.querySelectorAll('.sort-row').length < 9) window.App.Creator.addSortInput(list);
      ['雨', '旺', '金', '高', '災', '震', '変', '滅', '漏'].forEach((t, i) => { const ta = list.querySelectorAll('.sort-text-input')[i]; ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); });
      [3, 0, 8].forEach(i => list.querySelectorAll('.sort-rank-box')[i].click());
    });
    await pc.waitForTimeout(400);
    await pc.evaluate(() => { ['tan', 'umatan'].forEach(k => document.querySelector(`#rank-bet-pick [data-bet="${k}"]`).click()); });
    await pc.waitForTimeout(400);
    const row = () => pc.evaluate(() => [...document.querySelectorAll('#rank-bet-pick .rp-odds-f')].map(l => l.querySelector('span').textContent + l.querySelector('input').value).join(' ') || 'なし');
    const before = await row();
    await pc.evaluate(() => { const i = document.querySelector('#rank-bet-pick [data-odds="tri"]'); i.value = '50'; i.dispatchEvent(new Event('change')); });
    await pc.waitForTimeout(200);
    await pc.evaluate(() => document.getElementById('rank-bet-pick')?.scrollIntoView({ block: 'start' }));
    await pc.screenshot({ path: `${OUT}/rank-order-create.png` });
    const d = await pc.evaluate(() => { const d = window.App.Creator.getData('sort'); return JSON.stringify({ odds: d.odds, oddsMax: d.oddsMax }); });
    await c0.close();
    return `倍率の行 ${before} → 保存 ${d}`;
  })();
  // ---------- 2. 下から1つずつ ----------
  await p.evaluate((q) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal', scoreType: 'uniform', rpStake: 'stake', rpReveal: 'one' }, questions: [q] }); }, Q);
  await p.waitForTimeout(1200);
  const room = await p.evaluate(() => window.App.State.currentRoomId);
  await p.evaluate((room) => { window.App.Ui.showView(window.App.Ui.views.respondent || document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
  await p.waitForTimeout(1200);
  const main = () => p.evaluate(() => document.getElementById('console-btn-phase-main').click());
  const label = () => p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim());
  for (let i = 0; i < 4; i++) { const s = await p.evaluate(() => window.App.Studio.currentStepId); if (s >= 2) break; await main(); await p.waitForTimeout(500); }
  const showPlayer = () => p.evaluate(() => { document.querySelectorAll('.view').forEach(v => v.classList.add('hidden')); document.getElementById('player-game-view').classList.remove('hidden'); });
  await showPlayer(); await p.waitForTimeout(1000);
  // あなた: 単勝で漏（3着）を買う → 3位が開いたらハズレ確定
  await p.evaluate(() => document.querySelector('.rp-bet[data-bet="tan"]').click()); await p.waitForTimeout(200);
  await p.evaluate(() => document.querySelector('.rp-cand[data-l="I"]').click()); await p.waitForTimeout(200);
  await p.evaluate(() => [...document.querySelectorAll('#player-input-container button')].find(b => b.textContent.trim() === '送信').click()); await p.waitForTimeout(600);
  await p.evaluate((room) => { const now = Date.now(); window.__fakeDb.ref(`rooms/${room}/players`).update({ x: { name: 'x', periodScore: 5, lastAnswer: 'B', rpBet: 'tan', rpStake: 2, answerTime: now }, y: { name: 'y', periodScore: 5, lastAnswer: 'DA', rpBet: 'umatan', rpStake: 2, answerTime: now } }); }, room);
  await p.waitForTimeout(300);
  const steps = [];
  const banner = () => p.evaluate(() => { const e = document.getElementById('player-state-banner'); return e && !e.classList.contains('hidden') ? e.textContent.trim() : '-'; });
  const status = () => p.evaluate((room) => { const s = window.__fakeDb._get(`rooms/${room}/status`) || {}; return `${s.step}:${s.rpShown || 0}/${s.rpLen || 0}${s.rpRest ? 'r' : ''}`; }, room);
  for (let i = 0; i < 8; i++) {
    const l = await label();
    if (/次の問題|結果|得点/.test(l) && i > 2) { steps.push(l); break; }
    await main(); await p.waitForTimeout(700);
    await showPlayer(); await p.waitForTimeout(300);
    const st = await status();
    if (/reveal_correct/.test(st)) { steps.push(`${l}→${st}[${await banner()}]`); await p.screenshot({ path: `${OUT}/rank-order-player-${i}.png` }); }
    else steps.push(`${l}→${st}`);
  }
  const res = await p.evaluate((room) => Object.values(window.__fakeDb._get(`rooms/${room}/players`) || {}).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(x => `${x.name}:${x.lastResult}/${x.periodScore}`).join(' '), room);
  // ハズレ確定の決まり（開いた順位と4位以下だけで決める）
  const dead = await p.evaluate(() => {
    const q = { type: 'sort', rp: 'bet', bets: ['tan', 'umatan', 'umaren', 'wide', 'tri', 'trio'], c: Array.from({ length: 9 }, (_, i) => 'h' + i), correct: 'DAIBCEFGH' };
    const cases = [['tan', 'D'], ['tan', 'B'], ['tan', 'I'], ['umatan', 'AD'], ['umaren', 'IA'], ['wide', 'IB'], ['tri', 'DIA'], ['trio', 'ADI']];
    return [1, 2, 3].map(n => `${n}:` + cases.filter(([k, a]) => rpDeadNow({ rpLen: 4, rpShown: n, rpRest: 1 }, q, { lastAnswer: a, rpBet: k })).map(([k, a]) => `${k}${a}`).join(',')).join(' ');
  });
  await ctx.close();
  // ---------- モニター（4位以下を開けた回・3位を開けた回）----------
  const m = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await m.addInitScript({ path: FAKEFB });
  await m.route(/gstatic|googleapis|jsdelivr|qc\.test/, r => r.abort());
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.goto(APP); await m.waitForTimeout(800);
  const mon = [];
  for (const shown of [1, 2, 4]) {
    await m.evaluate(({ q, shown }) => { const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain); V.config = { mode: 'normal', rpReveal: 'one', rpStake: 'stake' }; V.questions = [q]; V.roomId = 'R'; V.render({ step: 'standby', qIndex: 0 }); V.render({ step: 'reveal_correct', qIndex: 0, rpShown: shown, rpLen: 4, rpRest: 1 }); }, { q: Q, shown });
    await m.waitForTimeout(1200);
    mon.push(await m.evaluate(() => { const rest = document.querySelector('.rp-rest'); const vis = [...document.querySelectorAll('#viewer-content div')].filter(d => /^\d$/.test((d.firstElementChild || {}).textContent || '') && d.children.length >= 2).map(d => d.children[d.children.length - 1].textContent.trim() || '□').join(''); return `${rest ? '4位以下' + rest.querySelectorAll('span').length : '4位以下なし'} 上位${vis}`; }));
    await m.screenshot({ path: `${OUT}/rank-order-monitor-${shown}.png` });
  }
  await m.close();
  // ---------- 3. 一度に: 手元は動きのあいだ待つ ----------
  const c2 = await b.newContext(PHONE);
  await c2.addInitScript({ path: FAKEFB });
  const p2 = await c2.newPage();
  p2.on('pageerror', e => console.log('ERR', e.message));
  await c2.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p2.goto(APP); await p2.waitForTimeout(800);
  const hold = await p2.evaluate(async (q) => {
    roomConfig = { mode: 'normal', rpReveal: 'all', rpStake: 'stake' };
    const st = { step: 'reveal_correct', qIndex: 7 };
    const a = rpRevealWait(st, q);
    await new Promise(r => setTimeout(r, 900));
    const b2 = rpRevealWait(st, q);
    await new Promise(r => setTimeout(r, 2600));
    const c = rpRevealWait(st, q);
    return `すぐ${a ? '待つ' : '出す'} 0.9秒${b2 ? '待つ' : '出す'} 3.5秒${c ? '待つ' : '出す'}`;
  }, Q);
  await c2.close();
  console.log(`倍率 ${odds} || 作る ${make} || 発表 ${steps.join(' / ')} || 判定 ${res} || ハズレ確定 ${dead} || モニター ${mon.join(' / ')} || 一度に ${hold}`);
  await b.close();
})();
