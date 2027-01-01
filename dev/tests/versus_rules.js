// 確認用: 対戦クイズの小さいルール3つ（2027-01-01 持ち主「1と3かな」）
//   超えたら失格（数字予想）・正解の数で競う（択一の複数正解）・誤答◯回で相手に点（早押し）
//   本物の司会者・モニター・解答者を同時に開き、入った点と3つの画面の表示が同じ話をしているか。最初は「なし」で、前のセットの点は変わらないか
//   SHOT=1 で写真を残す（VR_ONLY=near などで1つだけ）
const { OUT, launch, open, goStep } = require('./open_lib.js');
const NEAR = { type: 'free_written', q: '東京タワーの高さは？（m）', correct: ['333'] }, DATE = { type: 'free_written', q: 'クリスマスは？', correct: ['12月25日'] };
const MOST = { type: 'choice', q: '海に面していない県は？', c: ['長野', '静岡', '埼玉', '千葉', '奈良', '岐阜'], correct: [0, 2, 4, 5], multiCorrect: true, shuffle: false };
const ORAL = { type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] }, ASSOC = { type: 'assoc_oral', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き'], correct: ['バナナ'] };
const near = { mode: 'normal', nearPin: true, scoreType: 'uniform', uniformPts: 10 }, most = { mode: 'normal', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 3 }, give = { mode: 'buzz', buzzV: 2, scoreType: 'uniform', uniformPts: 10, buzzPenalty: 'none' };
// [名前, 設定, 問題, 人（名前: 答え か 誤答する順）, 点, 解答者の画面に出る字, モニターに出る字]
const CASES = [
  ['near', { ...near, nearOver: 'out' }, NEAR, { 赤: '334', 青: '300', 緑: '250' }, [0, 10, 0], [/失格差1/, /差33.*\+10/, /^(?!.*失格).*差83/], /1位青300差 332位緑250差 83失格赤334差 1/],
  ['near なし', near, NEAR, { 赤: '334', 青: '300' }, [10, 0], [/^(?!.*失格).*差1/, /差33/], /1位赤334差 12位青300差 33/],
  ['near 日付', { ...near, nearOver: 'out' }, DATE, { 赤: '12月26日', 青: '12月20日' }, [0, 10], [/失格差1日/, /差5日/], /1位青.*失格赤/],
  ['near 全員超えた', { ...near, nearOver: 'out' }, NEAR, { 赤: '400', 青: '500' }, [0, 0], [/失格/, /失格/], /失格赤.*失格青/],
  ['most', { ...most, multiMost: true }, MOST, { 赤: [0, 2, 4], 青: [0, 2], 緑: [0, 2, 4, 5, 1] }, [10, 0, -3], [/正解.*\+10/, /2個正解\+0/, /不正解−3/], /正解者赤\+10.*正解の数赤3青2/],
  ['most 同じ数', { ...most, multiMost: true }, MOST, { 赤: [0, 2], 青: [4, 5], 緑: [1] }, [0, 0, -3], [/2個正解\+0/, /2個正解\+0/, /不正解−3/], /^(?!.*正解者).*正解の数(赤2青2|青2赤2)/],
  ['most なし', most, MOST, { 赤: [0, 2, 4, 5], 青: [0, 2] }, [10, -3], [/正解.*\+10/, /不正解−3/], /^(?!.*正解の数).*正解者赤\+10/],
  ['give', { ...give, wrongGive: 2 }, ORAL, ['赤', '赤'], [0, 10], [/不正解/, /\+10/], /相手に点青\+10/, true],
  ['give 1回ずつ', { ...give, wrongGive: 2 }, ORAL, ['赤', '青'], [0, 0], null, null, false],
  ['give 3人', { ...give, wrongGive: 2 }, ORAL, ['赤', '青', '赤', '青'], [0, 0, 10], null, /相手に点緑\+10/, true],
  ['give 答え直しなし', { ...give, buzzPenalty: 'otetski', wrongGive: 2 }, ORAL, ['青'], [10, 0], null, /相手に点赤\+10/, true],
  ['give ヒントの点', { ...give, scoreType: 'hint', hintPts: [9, 6, 3], wrongGive: 1 }, ASSOC, ['赤'], [0, 6], null, /相手に点青\+6/, true],
  ['give なし', give, ORAL, ['赤', '赤'], [0, 0], null, null, false],
];
const only = (process.env.VR_ONLY || '').split(',').filter(Boolean);
(async () => {
  const b = await launch(), bad = [];
  const run = async ([name, conf, q, who, pts, pl, mon, ends]) => {
    const say = (t) => bad.push(`NG ${name}: ${t}`), ids = ['赤', '青', '緑'].slice(0, pts.length);
    const p = await open(b, 1280, 800, { http: true });
    try {
      await p.evaluate(([c, qs]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, [q, q]]);
      await p.waitForTimeout(1200);
      await p.evaluate((names) => {
        const add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:99999`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); };
        const room = App.State.currentRoomId;
        add('vr-m', `vcode=${room}`, 1280, 720); names.forEach((n, i) => add(`vr-p${i}`, `room=${room}&autoName=${encodeURIComponent(n)}`, 390, 844));
      }, ids);
      for (let i = 0; i < 40 && await p.evaluate(() => Object.keys(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`) || {}).length) < ids.length; i++) await p.waitForTimeout(250);
      await p.waitForTimeout(800);
      const db = (k) => p.evaluate((k) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/${k}`), k), step = () => p.evaluate(() => App.Studio.currentStepId);
      const idOf = async (n) => Object.entries(await db('players')).find(([, x]) => x.name === n)[0];
      const put = async (n, v) => p.evaluate(([id, v]) => { const t = Date.now(), y = {}; Object.entries(v).forEach(([k, x]) => { y[k] = x === 'now' ? t : x; }); window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update(y); }, [await idOf(n), v]);
      const shot = async (id, n) => { if (!process.env.SHOT) return; if (id) await p.evaluate((id) => { document.getElementById(id).style.left = '0'; }, id); await p.waitForTimeout(300);
        const s = id ? await p.evaluate((id) => { const f = document.getElementById(id); return [f.offsetWidth, f.offsetHeight]; }, id) : [1280, 800]; if (id) await p.setViewportSize({ width: 1280, height: 860 });
        await p.screenshot({ path: `${OUT}/versus-${name.replace(/ /g, '_')}-${n}.png`, clip: { x: 0, y: 0, width: s[0], height: s[1] } }); if (id) { await p.evaluate((id) => { document.getElementById(id).style.left = '-3000px'; }, id); await p.setViewportSize({ width: 1280, height: 800 }); } };
      await goStep(p, 2); await p.waitForTimeout(700);
      const buzz = Array.isArray(who);
      if (buzz) {
        if (q === ASSOC) for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#host-control-view .mans-hint-next').click()); await p.waitForTimeout(500); }
        for (const n of who) { await put(n, { buzzTime: 'now', buzzPressAt: 'now' }); await p.waitForTimeout(800); await p.evaluate(() => App.Studio.judgeBuzz(false)); await p.waitForTimeout(2300); }
        if ((await step() >= 4) !== ends) say(`問題が${ends ? '終わらない' : '終わった'}（段 ${await step()}）`);
      } else {
        for (const [n, a] of Object.entries(who)) await put(n, { lastAnswer: a, answerTime: 'now', answerPressAt: 'now' });
        await p.waitForTimeout(1200);
        await shot('', 'host-answers');
        for (let i = 0; i < 8 && await step() < 5; i++) { await p.evaluate(() => { document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.qd-ov:not(.sh-out) .qd-ok')?.click()); await p.waitForTimeout(500); }
      }
      await p.waitForTimeout(1500);
      const ps = await db('players'), got = ids.map(n => Object.values(ps).find(x => x.name === n).periodScore || 0);
      if (JSON.stringify(got) !== JSON.stringify(pts)) say(`点 ${got} ≠ ${pts}`);
      if (Object.values(ps).some(x => x.ptsGift && (x.streak || x.lastResult === 'win'))) say('相手に入った点が正解に数えられた');
      const txt = (id, s) => p.evaluate(([id, s]) => { const f = document.getElementById(id); return [...f.contentDocument.querySelectorAll(s)].filter(e => e.offsetParent || e.getClientRects().length).map(e => e.textContent).join('').replace(/\s+/g, ' '); }, [id, s]);
      if (mon) { const t = (await txt('vr-m', '.rv-who, .vn-row')).replace(/ (?=\d+位|失格)/g, '').replace(/(位|失格) /g, '$1').replace(/([赤青緑]) /g, '$1').replace(/ (?=\d*[赤青緑+])/g, ''); if (!mon.test(t.replace(/(\d) 差/g, '$1差'))) say(`モニター「${t}」に ${mon} が無い`); }
      for (let i = 0; pl && i < ids.length; i++) { const t = await txt(`vr-p${i}`, '.result-judge'); if (!pl[i].test(t.replace(/\s/g, ''))) say(`${ids[i]}のスマホ「${t}」に ${pl[i]} が無い`); }
      // 失格した人: 「失格」が「不正解」と同じ大きさで一番大きく、差は小さい（2027-01-01 持ち主）
      if (pl && conf.nearOver) { const z = await p.evaluate((i) => { const d = document.getElementById(`vr-p${i}`).contentDocument, f = (s) => { const e = d.querySelector(s); return e ? parseFloat(d.defaultView.getComputedStyle(e).fontSize) : 0; }; const ref = d.createElement('div'); ref.className = 'pl-verdict'; d.querySelector('.result-judge').appendChild(ref); const r = [f('.badge-wrong'), f('.pl-verdict'), f('.pl-diff-s'), d.querySelectorAll('.pl-diff').length]; ref.remove(); return r; }, 0); if (z[0] !== z[1] || !z[2] || z[2] > z[0] / 2 || z[3]) say(`失格の大きさ ${z}`); }
      await shot('', 'host'); await shot('vr-m', 'monitor'); for (let i = 0; i < ids.length; i++) await shot(`vr-p${i}`, `player${i}`);
      // 次の問題へ行ったら、相手に入れた印は残らない
      if (ends) { for (let i = 0; i < 6 && !(await step() === 2); i++) { await p.evaluate(() => { document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(700); } if (await db('status/gaveTo')) say('次の問題にも「相手に点」が残る'); }
    } catch (e) { say(`止まった ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
  };
  // ルールの画面: 最初は「なし」。選ぶと設定に入る。使えない形では行ごと出ない
  const rules = async () => {
    const p = await open(b, 390, 844);
    const see = (q, conf) => p.evaluate(([q, conf]) => {
      const RP = App.RulePanel, box = document.createElement('div'), o = {}, keep = [RP._conf, RP._questions]; document.body.appendChild(box);
      RP._conf = conf; RP._questions = [q];
      for (const f of ['renderCorrect', 'renderWrong']) { box.innerHTML = ''; RP[f](box); box.querySelectorAll('select, input').forEach(e => { o[e.id] = e.value; }); }
      box.remove(); [RP._conf, RP._questions] = keep; return o;
    }, [q, conf]);
    try {
      const n = await see(NEAR, { ...near }), m = await see(MOST, { ...most }), g = await see(ORAL, { ...give }), g2 = await see(ORAL, { ...give, buzzWrongAction: 'end' }), n2 = await see(NEAR, { ...near, scoreType: 'diff', diffMode: 'minus' });
      if (n['rp-near-over'] !== 'none') bad.push(`NG ルール 超えたら: ${n['rp-near-over']}`);
      if (m['rp-multi-most'] !== 'all') bad.push(`NG ルール 複数正解: ${m['rp-multi-most']}`);
      if (g['rp-wrong-give'] !== '') bad.push(`NG ルール 相手に点: ${g['rp-wrong-give']}`);
      if ('rp-wrong-give' in g2 || 'rp-near-over' in n2 || 'rp-near-over' in m || 'rp-multi-most' in n) bad.push('NG ルール: 使えない形でも出ている');
    } catch (e) { bad.push(`NG ルール: ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
  };
  const todo = CASES.filter(c => !only.length || only.includes(c[0])).map(c => () => run(c)); if (!only.length) todo.push(rules);
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await todo.shift()(); }));
  console.log(bad.join('\n') || 'versus rules ok');
  await b.close(); process.exitCode = bad.length ? 1 : 0;
})();
