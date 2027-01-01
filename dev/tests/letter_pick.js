// 確認用: 早押しの「文字」「4択」（2027-01-01 持ち主「二つともはい」。letter_pick.js）
//   1. 本物の司会者・モニター・解答者を同時に開き、選んだ文字・点・時計が3つの画面で同じ話をしているか。前のセット（口頭）は変わらないか
//   2. 作る画面: 解答形式で選ぶと、正解の下に候補が出て、書き直した字ごと保存・開き直しできるか。ルールの画面は使えない形で出ないか
//   SHOT=1 で写真を残す（LP_ONLY=文字 などで1つだけ）
const { OUT, launch, open, goStep } = require('./open_lib.js');
const Q = { type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] }, R = { type: 'free_oral', q: '日本一大きい湖は？', correct: ['琵琶湖'] };
const AS = { type: 'assoc_oral', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き'], correct: ['バナナ'] };
const base = { mode: 'buzz', buzzV: 2, scoreType: 'uniform', uniformPts: 10, buzzPenalty: 'none', answerSec: 20 };
const L = { ...base, ansPick: 'letter' }, F = { ...base, ansPick: 'four' };
// [名前, 設定, 問題, 人ごとの選ぶ順（'×'＝わざと違う字）, 点, 段が進むか, モニターに出た字（選んでいる間）]
const CASES = [
  ['文字', L, Q, [['赤', '富', '士', '山']], [10, 0], true, ['', '富', '富士']],
  ['文字 途中で誤答', L, Q, [['赤', '富', '×'], ['青', '富', '士', '山']], [0, 10], true],
  ['文字 誤答だけ', L, Q, [['赤', '×']], [0, 0], false],
  ['文字 中黒と空白', L, { ...Q, q: '「モナ・リザ」の作者の町は？', correct: ['ニュー・ヨーク A1'] }, [['青', ...'ニューヨークA1']], [0, 10], true],
  ['文字 連想', { ...L, scoreType: 'hint', hintPts: [9, 6, 3] }, AS, [['赤', 'バ', 'ナ', 'ナ']], [9, 0], true, ['', 'バ', 'バナ']],
  ['文字 長い正解は4択', L, { ...Q, correct: ['ナイアガラの滝とビクトリアの滝'], pk: ['イグアスの滝', '華厳の滝', '那智の滝'] }, [['赤', 'ナイアガラの滝とビクトリアの滝']], [10, 0], true],
  ['4択', F, { ...Q, pk: ['北岳', '槍ヶ岳', '阿蘇山'] }, [['赤', '北岳'], ['青', '富士山']], [0, 10], true],
  ['4択 相手に点', { ...F, wrongGive: 1 }, { ...Q, pk: ['北岳', '槍ヶ岳', '阿蘇山'] }, [['赤', '北岳']], [0, 10], true],
];
const only = (process.env.LP_ONLY || '').split(',').filter(Boolean);
(async () => {
  const b = await launch(), bad = [];
  const play = async (name, conf, qs, phones, fn, theme = process.env.TH || '') => {
    const say = (t) => bad.push(`NG ${name}: ${t}`), ids = ['赤', '青'], p = await open(b, 1280, 800, { http: true });
    try {
      await p.evaluate(([c, qs, th]) => { window.open = () => null; App.State.currentShowId = 'S'; if (th) qs = qs.map(q => ({ ...q, design: App.Themes.apply({}, th) })); App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, qs, theme]);
      await p.waitForTimeout(1200);
      await p.evaluate(([names, phones]) => {
        const add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:99999`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); };
        const room = App.State.currentRoomId;
        add('m', `vcode=${room}`, 1280, 720); names.forEach((n, i) => add(`p${i}`, `room=${room}&autoName=${encodeURIComponent(n)}`, ...phones[i]));
      }, [ids, phones]);
      for (let i = 0; i < 40 && await p.evaluate(() => Object.keys(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`) || {}).length) < 2; i++) await p.waitForTimeout(250);
      await p.waitForTimeout(800);
      const db = (k) => p.evaluate((k) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/${k}`), k);
      const idOf = async (n) => Object.entries(await db('players')).find(([, x]) => x.name === n)[0];
      const g = {
        p, db, say, idOf, step: () => p.evaluate(() => App.Studio.currentStepId),
        buzz: async (n) => { await p.evaluate((id) => { const t = Date.now(); window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update({ buzzTime: t, buzzPressAt: t }); }, await idOf(n)); await p.waitForTimeout(700); },
        keys: (n) => p.evaluate((i) => [...document.getElementById(`p${i}`).contentDocument.querySelectorAll('#player-pick:not(.hidden) .lp-keys button')].map(e => e.textContent), ids.indexOf(n)),
        tap: (n, x) => p.evaluate(([i, x]) => { const l = [...document.getElementById(`p${i}`).contentDocument.querySelectorAll('#player-pick:not(.hidden) .lp-keys button:not([disabled])')]; const e = l.find(e => e.textContent === x); if (e) e.click(); return !!e; }, [ids.indexOf(n), x]),
        mon: () => p.evaluate(() => { const e = document.getElementById('m').contentDocument.getElementById('viewer-pick'); return e ? e.textContent : null; }),
        shot: async (id, n) => {
          if (!process.env.SHOT) return;
          const size = id ? await p.evaluate((id) => { const f = document.getElementById(id); f.style.left = '0'; return [f.offsetWidth, f.offsetHeight]; }, id) : [1280, 800];
          if (id) await p.setViewportSize({ width: 1280, height: 860 }); await p.waitForTimeout(350);
          await p.screenshot({ path: `${OUT}/letter-${name.replace(/ /g, '_')}-${n}.png`, clip: { x: 0, y: 0, width: size[0], height: size[1] } });
          if (id) { await p.evaluate((id) => { document.getElementById(id).style.left = '-3000px'; }, id); await p.setViewportSize({ width: 1280, height: 800 }); }
        },
      };
      await goStep(p, 2); await p.waitForTimeout(700);
      await fn(g);
    } catch (e) { say(`止まった ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
  };
  const run = ([name, conf, q, who, pts, ends, mon]) => play(name, conf, [q, R], [[390, 844], name === '4択' ? [844, 390] : [390, 844]], async (g) => {
    const { p, say } = g;
    if (q === AS) { await p.evaluate(() => document.querySelector('#host-control-view .mans-hint-next').click()); await p.waitForTimeout(500); }
    await g.shot('m', 'monitor0');
    if ((await g.keys('赤')).length) say('押す前に候補が出ている');
    for (const [n, ...xs] of who) {
      await g.buzz(n); let clock = 0;
      if ((await g.keys(n === '赤' ? '青' : '赤')).length) say('押していない人にも候補が出ている');
      for (let i = 0; i < xs.length; i++) {
        const ks = await g.keys(n), x = xs[i] === '×' ? ks.find(k => !String(q.correct[0]).includes(k)) : xs[i], at = ((await g.db('status/answerTimer')) || {}).startAt;
        if (ks.length !== 4 || new Set(ks).size !== 4) say(`${n} ${i + 1}つ目の候補 ${ks.join('')}`);
        if (i && !(at > clock)) say(`${i + 1}文字目で時計が数え直されない`);
        clock = at;
        if (mon && await g.mon() !== mon[i]) say(`モニター「${await g.mon()}」≠「${mon[i]}」`);
        if (i === 1 || xs.length === 1) { await g.shot(`p${n === '赤' ? 0 : 1}`, `player-${n}`); await g.shot('m', `monitor-${n}`); await g.shot('', `host-${n}`); }
        if (!await g.tap(n, x)) say(`${n}「${x}」が候補に無い（${ks.join('')}）`);
        await p.waitForTimeout(350);
      }
      if (xs.includes('×')) await g.shot('m', `ng-${n}`);
      if (await p.evaluate(() => document.getElementById('hc-judge').getClientRects().length)) say('司会者に〇✕が出ている');
      await p.waitForTimeout(2900);
    }
    const ps = await g.db('players'), got = ['赤', '青'].map(n => Object.values(ps).find(x => x.name === n).periodScore || 0);
    if (JSON.stringify(got) !== JSON.stringify(pts)) say(`点 ${got} ≠ ${pts}`);
    if ((await g.step() >= 4) !== ends) say(`問題が${ends ? '終わらない' : '終わった'}（段 ${await g.step()}）`);
    if ((await g.mon()) !== null || (await g.keys('赤')).length || (await g.keys('青')).length) say('終わった後にマスか候補が残っている');
    await g.shot('p0', 'after');
  });
  // 時間切れは誤答・次の人は1文字目から／「1つ戻る」で選び直せる／口頭の前のセットはそのまま
  const more = [
    () => play('時間切れ', { ...L, answerSec: 3, buzzPenalty: 'otetski' }, [Q, R], [[390, 844], [390, 844]], async (g) => {
      await g.buzz('赤'); await g.tap('赤', '富'); await g.p.waitForTimeout(4200);
      if (await g.db('status/currentAnswerer')) g.say('時間切れでも解答権が残っている');
      await g.buzz('青'); if (!(await g.keys('青')).includes('富') || await g.mon() !== '') g.say(`次の人が1文字目からでない（${await g.mon()}）`);
    }),
    () => play('1つ戻る', L, [Q, R], [[390, 844], [390, 844]], async (g) => {
      await g.buzz('赤'); await g.tap('赤', '富'); await g.p.waitForTimeout(300);
      await g.tap('赤', (await g.keys('赤')).find(k => k !== '士')); await g.p.waitForTimeout(1900);
      await g.p.evaluate(() => App.HostConsole.back()); await g.p.waitForTimeout(900);
      for (const x of '富士山') { if (!await g.tap('赤', x)) g.say(`戻した後「${x}」が無い`); await g.p.waitForTimeout(350); }
      await g.p.waitForTimeout(1600); const s = (await g.db('players'))[await g.idOf('赤')].periodScore; if (s !== 10) g.say(`戻した後の点 ${s}`);
    }),
    () => play('口頭', base, [Q, R], [[390, 844], [390, 844]], async (g) => {
      if (await g.db('questions/0/lt')) g.say('候補が付いた');
      await g.buzz('赤'); if ((await g.keys('赤')).length || await g.mon() !== null) g.say('候補かマスが出た');
      if (!await g.p.evaluate(() => document.getElementById('hc-judge').getClientRects().length)) g.say('司会者の〇✕が無い');
    }),
  ];
  // リハーサル: 仮の参加者も、押した後に1文字ずつ選ぶ
  const bots = async () => {
    const p = await open(b, 1280, 900, { http: true });
    try {
      await p.evaluate(([c, q]) => { window.__botRight = true; App.State.currentShowId = 'S'; App.Trial.begin(c, [q]); }, [{ ...L, answerSec: 5 }, Q]); await p.waitForTimeout(2500);
      let r = {}; const seen = new Set();
      for (let i = 0; i < 110; i++) {
        r = await p.evaluate(() => { const s = window.__trialStore.root.rooms, x = s[Object.keys(s)[0]]; return { step: x.status.step, now: (x.status.pickNow || {}).s, pts: Object.values(x.players || {}).map(v => v.periodScore || 0).filter(Boolean) }; });
        if (r.now) seen.add(r.now); if (r.step === 'reveal_correct') break;
        if (r.step !== 'reveal_q' && r.step !== 'answering') await p.evaluate(() => document.querySelectorAll('#trial-ov .tr-b')[0]?.click());
        await p.waitForTimeout(250);
      }
      if ([...seen].join() !== '富,富士,富士山' || r.pts.join() !== '10') bad.push(`NG リハーサル ${r.step} ${[...seen]} ${r.pts}`);
    } catch (e) { bad.push(`NG リハーサル: ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
  };
  // 連想でヒントが多い時も、文字のマス・解答中の札・答える時間がヒントに重ならず、ヒントの字が読める大きさで、押す前と後で動かない
  const hints = (n, conf, key, long, theme) => play(`連想 ヒント${n} ${key}${long ? ' 長い' : ''}${theme ? ' ' + theme : ''}`, conf, [{ type: 'assoc_oral', q: long ? '次のヒントから連想される、世界でいちばん多く食べられている果物は何でしょう？' : 'これは何？', c: Array.from({ length: n }, (_, i) => long ? `${i + 1}つ目の、少し長めに書いた手がかりの言葉` : `手がかり${i + 1}`), correct: ['バナナ'], pk: ['りんご', 'みかん', 'ぶどう'] }, R], [[390, 844], [390, 844]], async (g) => {
    const next = () => g.p.evaluate(() => { const e = document.querySelector('#host-control-view .mans-hint-next'); if (e && !e.disabled) e.click(); });
    for (let i = 0; i < n; i++) { await next(); await g.p.waitForTimeout(250); }
    const look = () => g.p.evaluate(() => {
      const d = document.getElementById('m').contentDocument, w = d.defaultView, H = w.innerHeight, box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const rows = [...d.querySelectorAll('#viewer-main-text *')].filter(e => /^(\d+つ目の|手がかり)/.test(e.textContent.trim()) && !e.children.length && e.getClientRects().length);
      const over = [...d.querySelectorAll('#viewer-pick, #viewer-answerer-chip, .tv-answer-chip')].filter(e => e.getClientRects().length).map(e => [e.id || 'clock', box(e)]);
      return { H, rows: rows.map(e => ({ b: box(e), f: parseFloat(w.getComputedStyle(e).fontSize) })), over };
    });
    // 決まった秒だけ待つと、混んでいる時にまだ描き終わっていない所を測る。見たい物がそろって、続けて3回同じになるまで待つ（最大15秒）
    const settle = async (ready) => { let was = '', same = 0, r; for (let i = 0; i < 50 && same < 2; i++) { await g.p.waitForTimeout(300); r = await look(); const now = JSON.stringify([r.rows, r.over.map(x => x[0])]); same = ready(r) && now === was ? same + 1 : 0; was = now; } return r; };
    const a = await settle(r => r.rows.length === n); await g.shot('m', 'before'); await g.buzz('赤'); const b = await settle(r => r.rows.length === n && r.over.length); await g.shot('m', 'monitor');
    if (!b.over.length) g.say('押した後に、解答中の札が出ない');
    if (a.rows.length !== n || b.rows.length !== n) g.say(`見えるヒント ${a.rows.length}→${b.rows.length}`);
    if (JSON.stringify(a.rows) !== JSON.stringify(b.rows)) g.say('押した時にヒントが動いた');
    const hit = new Set(); b.over.forEach(([k, r]) => b.rows.forEach((x, i) => { if (r[0] < x.b[2] && x.b[0] < r[2] && r[1] < x.b[3] && x.b[1] < r[3]) hit.add(`${k}×${i + 1}`); }));
    if (hit.size) g.say(`重なり ${[...hit].join('・')}`);
    b.over.forEach(([k, r], i) => b.over.slice(i + 1).forEach(([k2, q]) => { if (r[0] < q[2] && q[0] < r[2] && r[1] < q[3] && q[1] < r[3]) g.say(`重なり ${k}×${k2}`); }));
    const small = Math.min(...b.rows.map(x => x.f)); if (small < b.H * 0.029) g.say(`ヒントの字が小さい ${small}px / ${b.H}`);
    if (b.rows.some(x => x.b[3] > b.H)) g.say('ヒントが下に切れた');
    console.log(`連想 ヒント${n} ${key}${long ? ' 長い' : ''} ${theme || ''}: 字 ${small}px 最後の下 ${Math.max(...b.rows.map(x => x.b[3]))} ${JSON.stringify(b.over)}`);
  }, theme);
  // 作る画面
  const make = async (name, W, H, mob, card) => {
    const say = (t) => bad.push(`NG 作る ${name}: ${t}`), p = await open(b, W, H);
    const shot = (n) => process.env.SHOT ? p.screenshot({ path: `${OUT}/letter-make-${name}-${n}.png` }) : null;
    try {
      await p.evaluate((mob) => { if (!mob) App.State.currentShowId = 'S'; App.Ui.showView(App.Ui.views.selectType); }, mob);
      await p.evaluate((c) => document.querySelector(`#select-type-view .type-select-card[data-type="${c}"]`).click(), card); await p.waitForTimeout(500);
      const press = async (t) => { const ok = await p.evaluate((t) => { const e = [...document.querySelectorAll('#ps-overlay button, #ps-overlay [role=button]')].find(x => (x.querySelector('b') || x).textContent.trim() === t); e?.click(); return !!e; }, t); await p.waitForTimeout(200); return ok; };
      await press('早押し'); await press('口頭'); await shot('style');
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(1000);
      if (mob) { await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '問題作成' && x.getClientRects().length)?.click()); await p.waitForTimeout(600); }
      // ルールの解答形式で「文字」→「4択」→「文字」
      const rule = (v) => p.evaluate((v) => { App.Creator.renderActivePanelContent('rules'); const e = [...document.querySelectorAll('#creator-inline-mode-body [data-rp="answerBy"]')].find(x => x.dataset.val === v); e?.click(); return !!e; }, v);
      const cs = mob && card === 'free', BOX = cs ? '#cs-pick-block' : '#creator-pick-block', ANS = cs ? '#cs-screen .cs-a' : card === 'assoc_group' ? '#creator-assoc-answer' : '#creator-text-answer';
      await p.evaluate((cs) => { const e = cs ? document.querySelector('#cs-screen .cs-q') : document.getElementById('question-text'); if (e) { e.value = '日本一高い山は？'; e.dispatchEvent(new Event('input', { bubbles: true })); } }, cs);
      await p.fill(ANS, '富士山'); await p.waitForTimeout(400);
      if (await p.evaluate((s) => !!document.querySelector(s), BOX)) say('口頭でも候補が出ている');
      if (!await rule('letter')) say('解答形式に「文字」が無い'); await p.waitForTimeout(400);
      // 候補の箱は、上の正解の欄と左右・角・面・高さが同じ（PCだけ右が手前で終わり、正解の字のマスだけ角が大きかった 2027-01-01 持ち主「PCもそろえる」）
      const same = async (t) => { for (const w of mob ? [W] : [W, 1920, 800]) {
        if (!mob) { await p.setViewportSize({ width: w, height: H }); await p.waitForTimeout(350); }
        const ng = await p.evaluate(([box, ans]) => {
          const A = document.querySelector(ans).closest('.mp-ans, .cs-arow'), R = (e) => e.getBoundingClientRect(), look = (e) => { const c = getComputedStyle(e); return `角${c.borderRadius} 面${c.backgroundColor} 線${c.borderTopWidth} 高${Math.round(R(e).height)}`; }, a = R(A), out = [];
          const B = document.querySelector(box), last = (r) => r.matches('.lp-row, .lp-hd') ? r.lastElementChild : r;
          [B, ...B.children].forEach(r => { if (Math.abs(R(r).left - a.left) > 1 || Math.abs(R(last(r)).right - a.right) > 1 && !r.matches('.lp-hd:not(:has(.lp-re))')) out.push(`${r.className} の左右 ${Math.round(R(r).left)}-${Math.round(R(last(r)).right)} ≠ ${Math.round(a.left)}-${Math.round(a.right)}`); });
          B.querySelectorAll('.lp-row b, .lp-in').forEach(e => { if (look(e) !== look(A)) out.push(`マス ${look(e)} ≠ ${look(A)}`); });
          return [...new Set(out)];
        }, [BOX, ANS]);
        if (ng.length) say(`${t} 幅${w}: 正解の欄とそろっていない ${ng.join(' / ')}`);
      } if (!mob) { await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(350); } };
      const rows = () => p.evaluate((s) => [...document.querySelectorAll(`${s} .lp-row`)].map(r => r.querySelector('b').textContent + [...r.querySelectorAll('input')].map(e => e.value).join('')), BOX);
      let r = await rows(); if (r.length !== 3 || r.some(x => new Set([...x]).size !== 4)) say(`候補 ${r.join('・')}`);
      await same('文字');
      if (await p.evaluate(() => App.Data.currentConfig.answerSec) !== 5) say('1文字の時間が5秒でない');
      await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), BOX); await shot('letter');
      if (!mob && process.env.SHOT) { for (const t of ['解答', '時間']) { await p.evaluate((t) => [...document.querySelectorAll('#cp-right *')].find(e => e.children.length < 3 && e.textContent.trim() === t && e.getClientRects().length)?.click(), t); await p.waitForTimeout(400); await shot(`rule-${t}`); } }
      await p.fill(`${BOX} .lp-row:nth-of-type(2) input`, '鷲'); await p.locator(`${BOX} .lp-row:nth-of-type(2) input`).first().blur();
      r = await rows(); const keep = JSON.stringify(r); if (!keep.includes('鷲')) say(`書き直せない ${keep}`);
      await p.fill(ANS, '富士川'); await p.waitForTimeout(500); const r2 = await rows(); if (r2[0] !== r[0] || r2[1] !== r[1] || r2[2][0] !== '川') say(`正解を書き直した時の候補 ${r2}`);
      await p.fill(ANS, '富士山'); await p.waitForTimeout(500); r = await rows();
      if (card === 'assoc_group') await p.evaluate(() => { const e = [...document.querySelectorAll('#creator-view input[type=text], #creator-view textarea')].find(x => /ヒント/.test(x.placeholder || '') || x.closest('[class*=hint]')); if (e) { e.value = '静岡'; e.dispatchEvent(new Event('input', { bubbles: true })); } });
      await p.evaluate((cs) => (cs ? document.querySelector('#cs-screen .cs-next') : document.getElementById('creator-inline-add-btn')).click(), cs); await p.waitForTimeout(700);
      const q = await p.evaluate(() => App.Data.createdQuestions[0] || {}), want = r.map(x => [...x].slice(1).join(''));
      if (!q.lt || q.lt.a !== '富士山' || JSON.stringify(q.lt.d) !== JSON.stringify(want)) say(`保存 ${JSON.stringify(q.lt)} ≠ ${want}`);
      if (!/_oral$/.test(q.type || '')) say(`形式 ${q.type}`);
      // 開き直すと同じ候補。そのまま次の問題へ行くと空に戻る
      if (!cs) { await p.evaluate(() => App.Creator.edit(0)); await p.waitForTimeout(600); const r3 = await rows(); if (JSON.stringify(r3) !== JSON.stringify(r)) say(`開き直した候補 ${r3} ≠ ${r}`); await p.evaluate(() => { App.Creator.editingIndex = null; App.Creator.renderForm ? App.Creator.renderForm(App.Creator.currentType) : 0; }); await p.waitForTimeout(400); }
      else { await p.evaluate(() => App.CreatorScript.startEdit(0)); await p.waitForTimeout(600); const r3 = await rows(); if (JSON.stringify(r3) !== JSON.stringify(r)) say(`開き直した候補 ${r3} ≠ ${r}`); await p.evaluate(() => { App.CreatorScript.stopEdit(); App.CreatorScript.openNew(); }); await p.waitForTimeout(400); }
      // 4択: 外れを書かないと「外れ」が足りない
      await rule('four'); await p.waitForTimeout(300); await p.fill(ANS, '富士山'); await p.waitForTimeout(500);
      if (await p.evaluate((s) => document.querySelectorAll(`${s} .lp-w`).length, BOX) !== 3) say('外れの欄が3つでない');
      await same('4択');
      await p.fill(`${BOX} .lp-w`, '北岳'); await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), BOX); await shot('four');
      const miss = await p.evaluate((t) => [{}, { pk: ['北岳'] }].map(x => App.QuizCheck.missing({ type: t, q: 'a', c: ['a'], correct: ['富士山'], ...x }).join()), q.type);
      if (miss.join('/') !== '外れ/') say(`足りない物 ${miss.join('/')}`);
      if (card === 'free') { await rule('written'); await p.waitForTimeout(400); await rule('letter'); await p.waitForTimeout(400); const t = await p.evaluate(() => [App.Data.currentConfig.ansPick, App.Creator.currentType].join()); if (t !== 'letter,free_oral') say(`手書きから文字へ ${t}`); }
      await rule('oral'); await p.waitForTimeout(300); if (await p.evaluate((s) => !!document.querySelector(s), BOX) || await p.evaluate(() => App.Data.currentConfig.ansPick)) say('口頭に戻しても候補が残る');
    } catch (e) { say(`止まった ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
  };
  // ルールの画面: 一斉・順番・択一などでは「文字」「4択」が出ない（手書きは、口頭に替えられる作る画面の時だけ出る — make で見る）
  const rules = async () => {
    const p = await open(b, 390, 844);
    try {
      const out = await p.evaluate(() => { const RP = App.RulePanel, keep = [RP._conf, RP._questions], o = {};
        for (const [n, c, q] of [['早押し', { mode: 'buzz' }, { type: 'free_oral', correct: ['a'] }], ['手書き', { mode: 'buzz' }, { type: 'free_written', correct: ['a'] }], ['一斉', { mode: 'normal' }, { type: 'free_written', correct: ['a'] }], ['順番', { mode: 'turn' }, { type: 'free_oral', correct: ['a'] }], ['択一', { mode: 'normal' }, { type: 'choice', c: ['a', 'b'], correct: [0] }], ['陣取り', { mode: 'buzz', gameType: 'territory' }, { type: 'free_oral', correct: ['a'] }]]) {
          const box = document.createElement('div'); document.body.appendChild(box); RP._conf = c; RP._questions = [q]; RP.renderFormat(box); o[n] = [...box.querySelectorAll('[data-rp="answerBy"]')].map(e => e.dataset.val).filter(v => v === 'letter' || v === 'four').length; box.remove();
        }
        [RP._conf, RP._questions] = keep; const c = { mode: 'turn', ansPick: 'letter' }; App.RuleEngine.normalize(c, [{ type: 'free_oral', correct: ['a'] }]); o.戻す = c.ansPick; return o; });
      if (JSON.stringify(out) !== JSON.stringify({ 早押し: 2, 手書き: 0, 一斉: 0, 順番: 0, 択一: 0, 陣取り: 0, 戻す: null })) bad.push(`NG ルール ${JSON.stringify(out)}`);
    } catch (e) { bad.push(`NG ルール: ${e.message.slice(0, 200)}`); } finally { await p.context().close(); }
  };
  const todo = CASES.filter(c => !only.length || only.includes(c[0])).map(c => () => run(c));
  // 番組のテーマ（行が残りの高さいっぱいに伸びる）でも同じ（ci.sh では LP_ONLY=テーマ で別に流す）
  const themed = [() => hints(5, L, '文字', false, 'golden'), () => hints(10, F, '4択', false, 'pop'), () => hints(10, L, '文字', true, 'classic'), () => hints(5, F, '4択', true, 'clean'), () => hints(8, L, '文字', false, 'neon')];
  if (only.includes('テーマ')) todo.push(...themed);
  if (!only.length) todo.push(...[5, 8, 10].flatMap(n => [() => hints(n, L, '文字'), () => hints(n, F, '4択')]), () => hints(5, L, '文字', true), () => hints(5, F, '4択', true), () => hints(4, L, '文字'), () => hints(10, L, '文字', true), ...more, rules, bots, () => make('390', 390, 844, true, 'free'), () => make('1280', 1280, 800, false, 'free'), () => make('連想390', 390, 844, true, 'assoc_group'), () => make('連想1280', 1280, 800, false, 'assoc_group'));
  await Promise.all([0, 1, 2, 3].map(async () => { while (todo.length) await todo.shift()(); }));
  console.log(bad.join('\n') || 'letter pick ok');
  await b.close(); process.exitCode = bad.length ? 1 : 0;
})();
