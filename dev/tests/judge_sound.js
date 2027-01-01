// 確認用: 司会者の〇✕・早押しで、モニターから音が鳴る（2026-12-31 持ち主「音ならない」「ブーとピンポンがならない」）
//   1. 判定を書く所（lastResult に win / lose）は、どれも判定の合図（sendJudgeCue）を送っている。送らない所は、理由を付けて OK_SILENT に書く
//   2. 形式選びの全形式 × 選べる解答権を、判定演出の値（未設定・効果音のみ・〇✕を大きく・〇✕＋名前）を変えながら、本物の司会者の操作で ✕ → 〇 と判定し、
//      早押し（seBuzz）・不正解（seWrong）・正解（seCorrect）が1回ずつ鳴るか。大きな〇✕は判定演出の通りに出るか
//   形式を足した時は SAMPLE に見本を足す（無いと落ちる）。ONLY=panel_quiz で1つだけ
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const bad = [];

// ---- 1. 判定を書く所
const OK_SILENT = {
  'host_studio.js': {
    startAnswerTimer: '「時間内は何個でも」の時間切れ — 個数で決まる結果で、〇✕の判定ではない',
    judgeSimultaneous: '一斉 — 正解の発表（reveal_correct）で鳴る',
    ngFinish: 'カードの数くらべ — 勝ち負けは結果発表で見せる',
    flushPendingResults: '一斉・ためた判定を正解の発表で書く所 — 判定した時（updatePlayerScore）に合図済み',
    judgeLadder: '1人 — 呼ぶ側の judgeSolo が合図を送る',
    _onTimerExpire: '時限爆弾 — 時間切れの音が鳴る',
  },
  'rank_pick.js': { judge: '予想 — 一斉。正解の発表で鳴る' },
};
const seen = {};
for (const f of fs.readdirSync(ROOT).filter(x => /^(host_|panel_|rank_|territory|auto_|slide_|keiba|roulette|card_|flow_).*\.js$|^territory\.js$/.test(x))) {
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
  lines.forEach((l, i) => {
    if (/^\s*\/\//.test(l) || !/lastResult:\s*[^,}]*('win'|'lose'|\bresult\b|pendingResult)/.test(l)) return;
    let a = i; while (a >= 0 && !/^ {4,8}(\w+): (async )?function|^ {4,8}(\w+): (async )?\(/.test(lines[a])) a--;
    const name = (lines[a] || '').trim().split(':')[0], ind = (lines[a] || '').match(/^ */)[0];
    let z = i; while (z < lines.length && !new RegExp(`^${ind}},?$`).test(lines[z])) z++;
    if (lines.slice(a, z).some(x => /sendJudgeCue\(/.test(x))) return;
    if ((OK_SILENT[f] || {})[name]) { (seen[f] = seen[f] || {})[name] = 1; return; }
    bad.push(`${f}:${i + 1} ${name}: 判定を書くのに合図を送っていない`);
  });
}
Object.entries(OK_SILENT).forEach(([f, o]) => Object.keys(o).forEach(n => { if (!(seen[f] || {})[n]) bad.push(`OK_SILENT の ${f} ${n}: もう無い`); }));

console.log('合図の無い判定', bad.length ? '\n' + bad.join('\n') : 'なし');

// ---- 2. 全形式 × 解答権
const cells = (o) => ['赤', '青', '黄', '緑'].map((a, i) => ({ label: o.label ? o.label(i) : '', answer: a, pts: o.pts ? (i + 1) * 10 : null, pq: o.pq ? `問題${i + 1}` : null }));
const P = { c: ['赤', '青', '黄', '緑'], correct: ['赤', '青', '黄', '緑'] };
const SAMPLE = {
  free: { q: { type: 'free_oral', q: '問い', correct: ['答え'] } },
  assoc_group: { q: { type: 'assoc_oral', q: 'これは何', c: ['赤い', '丸い', '果物'], correct: 'りんご' } },
  choice: { q: { type: 'choice', q: '問い', c: ['A', 'B', 'C'], correct: [1], shuffle: false }, ng: 0, ok: 1 },
  sort: { q: { type: 'sort', q: '小さい順', c: ['3', '1', '2'], correct: 'BCA', shuffle: false }, ng: 'ABC', ok: 'BCA' },
  num_group: { q: { type: 'free_written', q: '何人', correct: ['100'] }, write: ['50', '100'] },
  panel_quiz: { q: { type: 'multi_oral', panel: true, panelQ: true, q: '盤', panels: cells({ pq: true, pts: true }), ...P } },
  panel_genre: { q: { type: 'multi_oral', panel: true, panelStyle: 'board', panelQ: true, q: '盤', panels: cells({ label: i => (i < 2 ? 'ア' : 'イ'), pq: true, pts: true }), ...P } },
  panel_many: { q: { type: 'multi_oral', panel: true, panelSay: true, q: '色', panels: cells({}), ...P } },
  multi_list: { q: { type: 'multi_oral', q: '色（前の一覧）', ...P } },
  card_game: { q: { type: 'choice', mode: 'dobon', multi: true, q: 'ドボンを避けて', c: ['A', 'B', 'C', 'D'], correct: [1], shuffle: false }, ng: 1, ok: 0, okFirst: true },
  slideshow: { q: { type: 'free_oral', q: '問い', correct: ['答え'] }, conf: { slideshow: true, slideKind: 'nonstop', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 60 } },
  slide_flow: { q: { type: 'choice', q: '問い', c: ['A', 'B', 'C', 'D'], correct: [1], shuffle: false }, conf: { slideshow: true, slideKind: 'pick', flowSec: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 60 }, ng: 0, ok: 1 },
  slide_two: { q: { type: 'choice', q: '問い', sides: ['左', '右'], c: ['A', 'B', 'C', 'D'], correct: '0110', shuffle: false }, conf: { slideshow: true, slideKind: 'two', flowSec: 1, timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 60 }, ng: '1110', ok: '0110' },
  territory: { q: { type: 'free_oral', q: '問い', correct: ['答え'], tpCell: 0 }, conf: { gameType: 'territory', tpRows: 2, tpCols: 2 }, extra: [1, 2, 3].map(i => ({ type: 'free_oral', q: '問い' + i, correct: ['答え'], tpCell: i })), modes: ['buzz', 'turn', 'nominate'] },
  deck: { q: { type: 'free_oral', q: '問い', correct: ['答え'], points: 10, dk: { v: 1, items: [{ id: 'a', k: 'text', t: '問い', x: 80, y: 80, w: 1440, h: 200 }] } }, conf: { deck: true }, modes: ['buzz'] }, // フリーは画面ごとに答え方を選ぶ。〇✕は早押しの画面だけ
  solo: { q: { type: 'free_oral', q: '問い', correct: ['答え'] }, conf: { soloLives: 3 }, modes: ['solo'] },
};
// 司会者が1人ずつ〇✕を付けない形式（引いた数・予想で決まる）
const NO_JUDGE = ['card_sum', 'rank_pick', 'rank_rl', 'rank_hb'];
(async () => {
  const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', p._name || '', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(700);
    return p;
  };
  const first = await open();
  const kinds = await first.evaluate(() => [...document.querySelectorAll('#select-type-view .type-select-card[data-type]')].map(x => x.dataset.type));
  kinds.filter(k => !SAMPLE[k] && !NO_JUDGE.includes(k)).forEach(k => bad.push(`${k}: 見本がない`));
  const CUE = [null, 'sound', 'big', 'big_name'];
  let cases = [];
  for (const [k, s] of Object.entries(SAMPLE)) {
    const modes = s.modes || await first.evaluate(([q, conf]) => ['buzz', 'turn', 'nominate'].filter(m => { const x = App.RuleEngine.modes(App.RuleEngine.context({ ...conf, mode: m }, [q])).find(y => y.value === m); return x && !x.disabled; }), [s.q, s.conf || {}]);
    modes.forEach(mode => cases.push({ k, mode }));
  }
  await first.context().close();
  cases = cases.flatMap((c, i) => (c.k === 'free' ? CUE : [CUE[i % 2]]).map(cue => ({ ...c, cue }))); // 一問一答は4つとも、ほかは未設定と効果音のみを交互に
  if (process.env.ONLY) cases = cases.filter(c => process.env.ONLY.split(',').includes(c.k));
  const run = async ({ k, mode, cue }) => {
    const s = SAMPLE[k], name = `${k}/${mode}/${cue || '未設定'}`;
    const p = await open(); p._name = name;
    const conf = Object.assign({ mode, gameType: 'score', buzzWrongAction: 'next', turnWrongAction: 'next' }, s.conf || {}, cue ? { judgeCue: cue } : {});
    const qs = [s.q].concat(s.extra || [JSON.parse(JSON.stringify(s.q))]).map(q => ({ ...q, design: { sndOwn: 1 } }));
    await p.evaluate(([qs, conf]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: conf, questions: qs }); }, [qs, conf]);
    await p.waitForTimeout(1000);
    await p.evaluate(() => {
      const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`);
      ['たろう', 'はなこ', 'じろう'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true, joinedAt: i + 1 }));
      window.__snd = []; window.__big = [];
      const orig = App.Sound.play;
      App.Sound.play = function (d, key, o) { const r = orig.call(this, d, key, o); if (r) window.__snd.push(key); return r; };
      new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.classList && n.classList.contains('rv-judge')) window.__big.push(n.classList.contains('ok') ? '〇' : '✕'); }))).observe(document.body, { childList: true, subtree: true });
      App.Viewer.connect(App.State.currentRoomId);
    });
    await p.waitForTimeout(500);
    const E = (fn, a) => p.evaluate(fn, a);
    // 出題まで進める
    for (let i = 0; i < 14; i++) {
      const go = await E(() => {
        const vis = (e) => !!e && e.offsetParent !== null && !e.disabled;
        const T = App.Territory && App.Territory.tp;
        const tos = document.querySelector('.tos-ok'); if (vis(tos)) { tos.click(); return 'tos'; }
        const d = document.querySelector('.qd-ov:not(.sh-out) .qd-ok'); if (d) { d.click(); return 'dlg'; }
        if (T ? !!T.phase : App.Studio.currentStepId >= 2) return '';
        const m = document.getElementById('console-btn-phase-main'); App.Studio._byHand = true; try { m.click(); } finally { App.Studio._byHand = false; } return 'main';
      });
      if (!go) break; await p.waitForTimeout(450);
    }
    if (/^assoc/.test(s.q.type)) { await E(() => App.Studio.toggleMultiAnswer(0)); await p.waitForTimeout(300); }
    await E(() => { window.__snd.length = 0; });
    const judge = async (n, ok) => {
      // 解答権
      await E(([mode, n]) => {
        const id = 'p' + n, S = App.Studio, T = App.Territory && App.Territory.isOn(App.Data.currentConfig) ? App.Territory : null, now = Date.now();
        if (S._pb && !S._pb.say && S._pb.sel === null) S.pbSelect([0, 1, 2, 3].find(i => !S._pb.status[i]));
        if (T && T.tp.phase === 'result') T.openRound();
        if (T) { if (mode !== 'buzz' && T.tp.phase === 'open') T.askPlayer(id); }
        else if (mode === 'nominate') S.nominatePlayer(id);
        if (mode === 'buzz') window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update({ buzzTime: now, buzzPressAt: now });
      }, [mode, n]);
      await p.waitForTimeout(500);
      // 早押しは、押した人が決まって音が鳴るのを待ってから判定する（決まるまでに受付の間があり、混んでいると500msでは足りない。5秒鳴らなければ、下の確かめが落ちる）
      if (mode === 'buzz') await p.waitForFunction(() => window.__snd.includes('seBuzz'), null, { timeout: 5000 }).catch(() => {});
      // 判定（答えを送ると自動で決まる形式は、答えを送る）
      const how = await E(async ([ok, a, w]) => {
        const S = App.Studio, T = App.Territory && App.Territory.isOn(App.Data.currentConfig) ? App.Territory : null;
        const st = window.__fakeDb._get(`rooms/${App.State.currentRoomId}/status`) || {};
        if (T) { if (T.tp.phase === 'pick') T.choose(T.remaining()[0]); if (T.tp.phase !== 'judge') return '盤:' + T.tp.phase; T.judge(ok); return ''; }
        if (S._pb) { if (ok && S._pb.say) S.pbSelect(0); else S.pbJudge(ok); return ''; }
        if (a !== null && st.currentAnswerer) { window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${st.currentAnswerer}`).update({ lastAnswer: a, answerTime: Date.now() }); return ''; }
        if (ok && /^(multi|ranking)/.test((App.Data.studioQuestions[App.State.currentQIndex] || {}).type)) { S.toggleMultiAnswer(0); return ''; }
        if (App.Data.currentConfig.mode === 'solo') { S.judgeBuzz(ok); return ''; }
        if (w && st.currentAnswerer) { window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${st.currentAnswerer}`).update({ lastAnswer: w, answerTime: Date.now() }); await new Promise(r => setTimeout(r, 500)); }
        const btn = document.querySelector('#hc-judge:not(.hidden) .hc-judge-' + (ok ? 'ok' : 'ng'));
        if (!btn) return '〇✕のボタンが無い ' + App.Studio.currentStepId + ' Q' + App.State.currentQIndex + ' ' + (st.currentAnswererName || '-');
        btn.click(); return '';
      }, [ok, s.ng === undefined ? null : ok ? s.ok : s.ng, s.write ? s.write[ok ? 1 : 0] : null]);
      await p.waitForTimeout(1900);
      return how;
    };
    // ✕ → 〇（ドボンは✕で問題が終わるので、〇 → ✕）
    const got = {};
    for (const [n, ok] of (s.okFirst ? [true, false] : [false, true]).entries()) got[ok] = [await judge(n, ok), await E(() => window.__snd.splice(0))];
    const [h1, one] = got[false], [h2, two] = got[true];
    const big = await E(() => window.__big.join('')), board = await E(() => !!App.Studio._pb); // 盤の上で結果が分かる形には重ねない
    const J = (a) => a.filter(x => /^se(Buzz|Correct|Wrong)$/.test(x)).join(',');
    const bz = mode === 'buzz' ? 'seBuzz,' : '';
    const why = [];
    if (h1 || h2) why.push(h1 || h2);
    if (J(one) !== bz + 'seWrong') why.push(`✕で ${J(one) || 'なし'}`);
    if (J(two) !== bz + 'seCorrect') why.push(`〇で ${J(two) || 'なし'}`);
    const wantBig = cue === 'sound' || mode === 'solo' || board ? '' : s.okFirst ? '〇✕' : '✕〇';
    if (big !== wantBig) why.push(`大きな〇✕「${big}」`);
    console.log(`${why.length ? 'NG' : 'ok'} ${name}: ✕ ${J(one)} | 〇 ${J(two)} | 大きく「${big}」${why.length ? ' | ' + why.join('・') : ''}`);
    if (why.length) bad.push(`${name}: ${why.join('・')}`);
    await p.context().close();
  };
  const q = cases.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (q.length) { const c = q.shift(); try { await run(c); } catch (e) { bad.push(`${c.k}/${c.mode}: ${e.message.split('\n')[0]}`); } } }));
  console.log(bad.length ? 'judge sound NG\n' + bad.join('\n') : `judge sound ok（${cases.length}通り）`);
  await b.close();
  process.exit(bad.length ? 1 : 0);
})();
