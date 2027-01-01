// 確認用: 1位同点の「サドンデス」— 1人に決まるまで続く（2027-01-01 持ち主「どっちかが終わるまでって意味じゃなかったっけ？」→「3つともはい」。sudden.js・host_studio.js の _sd…）
//   本物の司会者・モニター・解答者3人を同時に開き、番号の字・見学・点・順位が3つの画面で同じ話をしているか。
//   用意した同点用の問題 → 尽きたら口頭の早押し → 1人に決まる／3人同点／1つ戻る／同点なし／0問／前のセットの「◯問」／引き継ぎ／途中で別のセットへ
//   SHOT=1 で写真を残す（SD_ONLY=口頭 などで1つだけ）
const { OUT, launch, open, goStep } = require('./open_lib.js');
const only = (process.env.SD_ONLY || '').split(',').filter(Boolean), VP = process.env.SD_PC ? [1280, 800] : [390, 844];
const NAMES = ['たろう', 'はなこ', 'じろう'];
const oral = (n, x = {}) => ({ type: 'free_oral', q: `問題${n}`, correct: [`答え${n}`], ...x });
const pick = (n, x = {}) => ({ type: 'choice', q: `択一${n}`, c: ['あ', 'い', 'う', 'え'], correct: [0], shuffle: false, ...x });
const BUZZ = { mode: 'buzz', buzzV: 2, buzzWrongAction: 'next', buzzPenalty: 'otetski', gameType: 'score', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 5, buzzDeduct: 5, tieBreak: 'sudden' };
const ALL = { mode: 'normal', gameType: 'score', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 5, tieBreak: 'sudden' };
let bad = 0, ok = 0;
(async () => {
  const b = await launch();
  const play = async (name, conf, qs, pts, fn, o = {}) => {
    if (only.length && !only.includes(name)) return;
    const p = await open(b, ...VP, { http: true });
    const eq = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) ok++; else { bad++; console.log(`NG ${name}: ${what} ${g} ≠ ${w}`); } };
    try {
      await p.evaluate(([c, qs]) => {
        window.open = () => null; App.State.currentShowId = 'S';
        window.__fakeDb.ref('saved_sets/S').set({ a: { title: 'T', createdAt: 1, config: c, questions: qs }, b: { title: '次のセット', createdAt: 2, config: { mode: 'buzz', buzzV: 2, buzzWrongAction: 'next', buzzPenalty: 'otetski' }, questions: [{ type: 'free_oral', q: '次1', correct: ['A'] }, { type: 'free_oral', q: '次2', correct: ['A'] }] } });
        App.Dashboard.quick('a');
      }, [conf, qs]);
      await p.waitForTimeout(1500);
      if (!o.bare) {
        await p.evaluate((names) => {
          const add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:2147483647`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); };
          const room = App.State.currentRoomId;
          add('m', `vcode=${room}`, 1280, 720); names.forEach((n, i) => add(`p${i}`, `room=${room}&autoName=${encodeURIComponent(n)}`, 390, 844));
        }, NAMES);
        for (let i = 0; i < 40 && await p.evaluate(() => Object.keys(window.__fakeDb._get(`rooms/${App.State.currentRoomId}/players`) || {}).length) < 3; i++) await p.waitForTimeout(250);
      } else await p.evaluate((names) => names.forEach((n, i) => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/p${i}`).set({ name: n, periodScore: 0, totalScore: 0, isAlive: true })), NAMES);
      await p.waitForTimeout(500);
      const db = (k) => p.evaluate((k) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/${k}`), k);
      const who = async () => { const l = Object.entries(await db('players') || {}); return NAMES.map(n => l.find(([, x]) => x.name === n) || [null, {}]); };
      const put = async (n, v) => { const id = (await who())[NAMES.indexOf(n)][0]; await p.evaluate(([id, v]) => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update(v), [id, v]); };
      const fr = (id, sel) => p.evaluate(([id, sel]) => { const d = document.getElementById(id).contentDocument; return [...d.querySelectorAll(sel)].filter(e => e.getClientRects().length).map(e => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('|'); }, [id, sel]);
      const g = {
        p, db, put, fr, eq,
        label: () => p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim()),
        press: async (t = 650) => { const l = await g.label(); await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(t); return l; },
        q: () => p.evaluate(() => App.State.currentQIndex),
        step: () => p.evaluate(() => App.Studio.currentStepId),
        toQ: async () => { await goStep(p, 2); await p.waitForTimeout(400); },
        // 今の問題を終えて次へ。押した言葉の最後を返す
        next: async () => { const q = await g.q(); let l = ''; for (let i = 0; i < 9 && await g.q() === q && (await db('status/step')) !== 'final_ranking'; i++) { l = await g.label(); await g.press(); } return l; },
        buzz: async (n, right) => { const t = Date.now(); await put(n, { buzzTime: t, buzzPressAt: t }); await p.waitForTimeout(600); await p.evaluate((r) => App.Studio.judgeBuzz(r), right); await p.waitForTimeout(900); },
        ans: async (n, a) => { const t = Date.now(); await put(n, { lastAnswer: a, answerTime: t, answerPressAt: t }); await p.waitForTimeout(150); },
        pts: async () => (await who()).map(([, x]) => x.periodScore || 0),
        sit: async () => (await who()).map(([, x]) => (x.sit ? 1 : 0)).join(''),
        win: async () => (await who()).map(([, x]) => (x.sdWin ? 1 : 0)).join(''),
        rank: () => p.evaluate((names) => { const l = Object.values(App.Data.players).filter(x => x.name), cmp = App.RuleEngine.comparator(App.Data.currentConfig); return names.map(n => 1 + l.filter(x => cmp(x, l.find(y => y.name === n)) < 0).length); }, NAMES),
        sud: async () => [(await db('config/sudden')) || null, ((await db('status/sd')) || {}).t || null, (((await db('status/sd')) || {}).names || []).slice().sort((a, b) => NAMES.indexOf(a) - NAMES.indexOf(b)).join('・')],
        place: () => p.evaluate(() => document.getElementById('studio-q-number-large').textContent.trim()),
        // 最後の本編の問題の、正解まで出し終えた所へ
        last: async () => { const m = await p.evaluate(() => App.Sudden.main(App.Data.studioQuestions, App.Data.currentConfig)); await p.evaluate((i) => { App.State.currentQIndex = i; App.Studio.currentStepId = null; App.Studio.setStep(1); }, m - 1); await p.waitForTimeout(400); for (let i = 0; i < 3; i++) if (pts[i]) await put(NAMES[i], { periodScore: pts[i], totalScore: pts[i] }); await p.waitForTimeout(300); },
        shot: async (n, ids = ['', 'm', 'p0', 'p2']) => {
          if (!process.env.SHOT) return;
          for (const id of ids) {
            const size = id ? await p.evaluate((id) => { const f = document.getElementById(id); f.style.left = '0'; return [f.offsetWidth, f.offsetHeight]; }, id) : VP;
            if (id) await p.setViewportSize({ width: 1280, height: 860 }); await p.waitForTimeout(350);
            await p.screenshot({ path: `${OUT}/sd-${name}-${n}-${id || 'host'}${VP[0] > 800 ? '-pc' : ''}.png`, clip: { x: 0, y: 0, width: size[0], height: size[1] } });
            if (id) { await p.evaluate((id) => { document.getElementById(id).style.left = '-3000px'; }, id); await p.setViewportSize({ width: VP[0], height: VP[1] }); }
          }
        },
      };
      await fn(g);
    } catch (e) { bad++; console.log(`NG ${name}: 止まった ${e.message.slice(0, 300)}`); } finally { await p.context().close(); }
  };

  const cases = [
    // 早押し: 用意した1問 → だれも正解せず → 口頭 → 1つ戻る → 口頭 → はなこが残る
    () => play('早押し', BUZZ, [oral(1), oral(2), oral('同点', { sd: true })], [30, 30, 10], async (g) => {
      const { p, db, eq } = g, conf0 = await p.evaluate(() => JSON.stringify(App.Data.currentConfig));
      await g.toQ(); eq('進み具合の数は本編だけ', /全2問/.test(await g.place()), true);
      await g.last(); await g.toQ();
      eq('進むボタン', await g.next(), 'サドンデスへ');
      eq('用意した問題', [await g.q(), ...(await g.sud()), await g.sit()], [2, 'set', 'サドンデス', 'たろう・はなこ', '001']);
      await g.shot('1-title');
      eq('モニターの番号', /サドンデス/.test(await g.fr('m', '#viewer-main-view, body')), true);
      eq('モニターの名前', (await g.fr('m', '.vw-sd-names span')).split('|').sort(), ['たろう', 'はなこ'].sort());
      await g.toQ(); await g.shot('2-question');
      eq('司会の進み具合', /^サドンデス(?!.*全)/.test(await g.place()), true);
      eq('解答者の番号', [/サドンデス/.test(await g.fr('p0', 'body')), /第3問/.test(await g.fr('p0', 'body'))], [true, false]);
      eq('見学の人に、だれの勝負か', /たろう・はなこ|はなこ・たろう/.test(await g.fr('p2', 'body')), true);
      await g.buzz('たろう', false);
      eq('誤答しても点は動かない', await g.pts(), [30, 30, 10]);
      eq('決まらなければ', await g.next(), '次の問題へ');
      eq('口頭へ', [await g.q(), ...(await g.sud()), await g.sit(), await db('config/mode')], [3, 'oral', 'サドンデス 2', 'たろう・はなこ', '001', 'buzz']);
      await g.shot('3-oral-title');
      eq('解答者の大きな題が画面の中', await p.evaluate(() => { const d = document.getElementById('p0').contentDocument, r = d.createRange(); r.selectNodeContents(d.querySelector('.prep-qnum')); const b = r.getBoundingClientRect(); return b.left >= 0 && b.right <= 390; }), true);
      await g.toQ(); await g.shot('4-oral-question');
      eq('口頭の問題は空', [await db('questions/3/type'), (await db('questions/3/q')) || ''], ['free_oral', '']);
      // 1つ戻る: 口頭に入る前（用意した問題）へ
      for (let i = 0; i < 6 && await g.q() === 3; i++) { await p.evaluate(() => App.HostConsole.back()); await p.waitForTimeout(900); }
      eq('1つ戻ると用意した問題', [await g.q(), ...(await g.sud()), await g.sit()], [2, 'set', 'サドンデス', 'たろう・はなこ', '001']);
      // もっと戻ると、サドンデスに入る前
      for (let i = 0; i < 12 && await g.q() === 2; i++) { await p.evaluate(() => App.HostConsole.back()); await p.waitForTimeout(700); }
      eq('もっと戻ると本編', [await g.q(), ...(await g.sud()), await g.sit(), await g.pts()], [1, null, null, '', '000', [30, 30, 10]]);
      await g.next(); await g.toQ(); await g.next();
      eq('進み直しても問題は増えない', [await g.q(), await p.evaluate(() => App.Data.studioQuestions.length)], [3, 4]);
      await g.toQ(); await g.buzz('はなこ', true); await g.shot('5-right');
      eq('正解しても点は動かない', await g.pts(), [30, 30, 10]);
      eq('決着のボタン', await g.next(), '最終結果へ');
      eq('終わり', [await db('status/step'), ...(await g.sud()), await g.sit(), await g.win(), await g.rank(), await g.pts()], ['final_ranking', null, null, '', '000', '010', [2, 1, 3], [30, 30, 10]]);
      eq('ルールは元どおり', await p.evaluate(() => JSON.stringify(App.Data.currentConfig)), conf0);
      for (let i = 0; i < 6 && !/サドンデス/.test(await g.fr('m', 'body')); i++) await g.press(1500);
      await p.waitForTimeout(2500); await g.shot('6-final');
      eq('モニターの結果に', /サドンデス/.test(await g.fr('m', 'body')), true);
    }),
    // 一斉の択一で3人同点: 2人残る → もう1問 → 1人。正解 +10・誤答 −5 のルールでも点は動かない
    () => play('3人同点', ALL, [pick(1), pick(2, { sd: true }), pick(3, { sd: true })], [20, 20, 20], async (g) => {
      const { eq, db } = g;
      await g.toQ(); eq('本編が1問だけなら「全◯問」は出さない', /全.問/.test(await g.place()), false);
      await g.last(); await g.toQ(); eq('進むボタン', await g.next(), 'サドンデスへ');
      eq('見学なし', await g.sit(), '000'); await g.toQ(); await g.shot('1-question', ['', 'm', 'p0']);
      await g.ans('たろう', 0); await g.ans('はなこ', 1); await g.ans('じろう', 0); await g.p.waitForTimeout(4200);
      eq('2人残る', [await g.next(), await g.q(), ...(await g.sud()), await g.sit(), await g.pts()], ['次の問題へ', 2, 'set', 'サドンデス 2', 'たろう・じろう', '010', [20, 20, 20]]);
      await g.toQ(); await g.ans('たろう', 1); await g.ans('じろう', 0); await g.p.waitForTimeout(4200);
      eq('見学の人を待たずに締め切る', (await g.step()) > 2 || (await db('status/step')) === 'closed' || (await g.p.evaluate(() => App.HostConsole.phaseText(2))) === '全員解答', true);
      eq('決着', [await g.next(), await g.win(), await g.pts(), await g.rank()], ['最終結果へ', '001', [20, 20, 20], [2, 2, 1]]);
    }),
    () => play('同点なし', BUZZ, [oral(1), oral(2), oral(3, { sd: true })], [30, 20, 10], async (g) => {
      await g.toQ(); await g.last(); await g.toQ();
      g.eq('同点用は出さない', [await g.next(), await g.q(), await g.db('status/step'), ...(await g.sud()), await g.rank()], ['最終結果へ', 1, 'final_ranking', null, null, '', [1, 2, 3]]);
    }, { bare: true }),
    // 同点用0問: すぐ口頭。「同順位で終える」なら同じ1位
    () => play('0問', ALL, [pick(1), pick(2)], [30, 30, 10], async (g) => {
      const { p, eq } = g;
      await g.toQ(); await g.last(); await g.toQ(); eq('進むボタン', await g.next(), 'サドンデスへ');
      eq('すぐ口頭の早押し', [await g.q(), ...(await g.sud()), await g.db('config/mode')], [2, 'oral', 'サドンデス', 'たろう・はなこ', 'buzz']);
      await g.toQ();
      eq('「…」に出る', await p.evaluate(() => { App.HostConsole.syncMenuOnly(); return !document.getElementById('hc-sd-end').classList.contains('hidden'); }), true);
      eq('口頭のボタン', await g.label(), '次の問題へ');
      eq('正解の欄は出さない', await p.evaluate(() => document.getElementById('console-card-correct').getClientRects().length), 0);
      await p.evaluate(() => document.getElementById('hc-sd-end').click()); await p.waitForTimeout(500);
      await p.evaluate(() => [...document.querySelectorAll('.qd-ov button')].find(x => x.textContent.trim() === '終える').click()); await p.waitForTimeout(900);
      eq('同順位で終わる', [await g.db('status/step'), await g.db('config/mode'), await g.sit(), await g.win(), await g.rank()], ['final_ranking', 'normal', '000', '000', [1, 1, 3]]);
      eq('上の見出しも最終結果', /^最終結果/.test(await g.place()), true);
    }, { bare: true }),
    // 一斉のセットの口頭の途中で、早押しのセットへ: 口頭の早押しのルールを引き継がない
    () => play('途中で替える', ALL, [pick(1), pick(2)], [30, 30, 10], async (g) => {
      const { p, eq } = g;
      await g.toQ(); await g.last(); await g.toQ(); await g.next(); await g.toQ(); eq('口頭の途中', (await g.sud())[0], 'oral');
      p.evaluate(() => App.Studio._goNextSetSameRoom(App.State.currentRoomId, true)).catch(() => {}); await p.waitForTimeout(900);
      await p.evaluate(() => App.Dashboard.quick('b')); await p.waitForTimeout(1900);
      eq('次のセットは自分のルール', [...(await g.sud()), await g.sit(), await g.db('config/mode'), await g.db('config/buzzPenalty'), await g.db('config/scoreType') === 'host'], [null, null, '', '000', 'buzz', 'otetski', false]);
    }, { bare: true }),
    // 前のセット（最後の2問を取っておく）: 混ぜても同点用は後ろのまま。引き継ぎの番号は本編の数まで
    () => play('前のセット', { ...BUZZ, suddenCount: 2, shuffleQuestions: true }, [1, 2, 3, 4, 5].map(n => oral(n)), [10, 10, 0], async (g) => {
      const { p, eq } = g, s = await p.evaluate(() => { const S = App.Studio, l = [1, 2, 3, 4, 5].map(n => ({ q: 'q' + n })), c = { tieBreak: 'sudden', gameType: 'score', suddenCount: 2 }; const r = App.Sudden.play(l, c, (x) => x.slice().reverse()).map(q => q.q).join(); return [App.Sudden.main(App.Data.studioQuestions, App.Data.currentConfig), App.Data.studioQuestions.slice(3).map(q => q.q).join(), r, l.some(q => q.sd)]; });
      eq('本編3・同点用2', s, [3, '問題4,問題5', 'q3,q2,q1,q4,q5', false]);
      await g.toQ(); await g.last(); await g.toQ(); await g.next(); eq('4問目から同点用', [await g.q(), ...(await g.sud())], [3, 'set', 'サドンデス', 'たろう・はなこ']);
      // 途中で、同じ部屋のまま次のセットへ
      p.evaluate(() => App.Studio._goNextSetSameRoom(App.State.currentRoomId, true)).catch(() => {}); await p.waitForTimeout(900);
      await p.evaluate(() => App.Dashboard.quick('b')); await p.waitForTimeout(1900);
      eq('次のセットに残らない', [...(await g.sud()), await g.sit(), await g.win(), await g.db('config/periodTitle'), await p.evaluate(() => App.Data.currentConfig.qNumBase || 0)], [null, null, '', '000', '000', '次のセット', 3]);
      await g.toQ(); eq('次のセットは第4問から', /第4問/.test(await g.place()), true);
    }, { bare: true }),
  ];
  await Promise.all([0, 1].map(async (k) => { for (let i = k; i < cases.length; i += 2) await cases[i](); }));
  console.log(`サドンデス: ${ok}か所 ${bad ? `NG ${bad}` : 'すべて同じ'}`);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
