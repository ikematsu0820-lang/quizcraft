// 確認用: 最終結果・途中経過を出している間に司会者が点を変えたら、司会者・モニター・解答者がすぐ同じ順位になる（2027-01-02 持ち主「5つともはい」）
//   本物の司会者・モニター・解答者3人を同時に開いて、点を変えるたびに3つの画面を比べる。前は発表のボタンを押すまで前の順位のままで、1位まで出した後はずっと直らなかった
//   ・まだ発表していない順位の名前と点は、入れ替わっても同点になっても、モニターと解答者に出ない（同点の片方だけが見えることもない）
//   ・発表のボタンの名前も今の点から。「1つ戻る」は点だけを戻し、発表した順位は伏せ直さない
//   ・「3人」を押すと、順位の所に参加者の一覧が出て、そこで直した点もすぐ順位に入る。上の帯は動かない
//   SHOT=1 で写真を残す
const { OUT, launch, open, goStep } = require('./open_lib.js');
const NAMES = ['たろう', 'はなこ', 'じろう'];
const Q = [1, 2].map(n => ({ type: 'free_oral', q: `問題${n}`, correct: [`答え${n}`] }));
let bad = 0, ok = 0;
(async () => {
  const b = await launch();
  const play = async (name, VP, conf, pts, fn) => {
    const p = await open(b, ...VP);
    const eq = (what, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) ok++; else { bad++; console.log(`NG ${name}: ${what} ${g} ≠ ${w}`); } };
    try {
      await p.evaluate(([c, qs]) => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: c, questions: qs }); }, [conf, Q]);
      await p.waitForTimeout(1300);
      await p.evaluate((names) => {
        const add = (id, qs, w, h) => { const f = document.createElement('iframe'); f.id = id; f.style.cssText = `position:fixed;left:-3000px;top:0;width:${w}px;height:${h}px;border:0;z-index:2147483647`; f.src = `${location.pathname}?${qs}`; document.body.appendChild(f); };
        add('m', `vcode=${App.State.currentRoomId}`, 1280, 720); names.forEach((n, i) => add(`p${i}`, `room=${App.State.currentRoomId}&autoName=${encodeURIComponent(n)}`, 390, 844));
      }, NAMES);
      const db = (k) => p.evaluate((k) => window.__fakeDb._get(`rooms/${App.State.currentRoomId}/${k}`), k);
      const id = async (n) => Object.entries(await db('players') || {}).find(([, x]) => x.name === n)[0];
      for (let i = 0; i < 60 && Object.keys(await db('players') || {}).length < 3; i++) await p.waitForTimeout(250);
      const put = async (n, v) => p.evaluate(([id, v]) => window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players/${id}`).update(v), [await id(n), v]);
      // 3つの画面の並び。司会者の「伏せ中」は、ほかの画面では ？？？
      const look = () => p.evaluate((names) => {
        const t = (e, s) => ((e.querySelector(s) || {}).textContent || '').trim(), D = (id) => document.getElementById(id).contentDocument;
        const host = [...document.querySelectorAll('#host-final-board .hf-row')].map(r => `${t(r, '.hf-no')} ${/伏せ中/.test(r.textContent) ? '？？？ —' : `${r.querySelector('.hf-name').firstChild.textContent} ${t(r, '.hf-score')}`}`);
        const mon = [...D('m').querySelectorAll('#viewer-main-text .th-rank-row')].map(r => `${r.querySelector('.th-rank-no').firstChild.textContent} ${(r.querySelector('.th-rank-nm') || r.querySelector('.th-rank-name')).textContent} ${r.querySelector('.th-rank-score').textContent.replace(/サドンデス/, '')}`);
        const pl = names.map((n, i) => [...D('p' + i).querySelectorAll('#player-leaderboard .lb-row')].map(r => `${t(r, '.lb-rank')} ${t(r, '.lb-name')} ${t(r, '.lb-score')}`));
        const mine = names.map((n, i) => `${D('p' + i).getElementById('player-my-rank').textContent} ${D('p' + i).getElementById('player-my-score').textContent}`);
        return { host, mon, pl, mine, btn: document.getElementById('console-btn-phase-main').textContent.trim() };
      }, NAMES);
      // what … その時の並び（want）に3つともそろい、自分の順位の丸も同じ
      const same = async (what, want, btn) => {
        await p.waitForTimeout(450); const a = await look(), S = (l) => l.slice().sort(); want = S(want); // 同点の並びは入った順なので、順位と名前で見る
        eq(`${what} 司会者`, S(a.host), want); eq(`${what} モニター`, a.mon, a.host); NAMES.forEach((n, i) => eq(`${what} ${n}のスマホ`, a.pl[i], a.host));
        NAMES.forEach((n, i) => { const r = want.find(x => x.split(' ')[1] === n); eq(`${what} ${n}の順位`, a.mine[i], r ? `${r.split(' ')[0]}位 ${r.split(' ')[2]}` : '？ まもなく発表'); });
        if (btn) eq(`${what} ボタン`, a.btn, btn);
      };
      const g = {
        p, db, put, eq, same, look, id,
        give: async (n, d) => { await p.evaluate(([id, d]) => App.HostConsole.givePts(id, d), [await id(n), d]); },
        press: async () => { await p.waitForTimeout(450); await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(400); },
        final: async () => {
          await goStep(p, 2); await p.evaluate(() => { App.State.currentQIndex = 1; App.Studio.currentStepId = null; App.Studio.setStep(1); }); await p.waitForTimeout(300);
          for (let i = 0; i < 3; i++) await put(NAMES[i], { periodScore: pts[i], totalScore: pts[i] });
          for (let i = 0; i < 9 && (await db('status/step')) !== 'final_ranking'; i++) await g.press();
        },
        shot: async (n) => {
          if (!process.env.SHOT) return;
          await p.waitForTimeout(700); await p.screenshot({ path: `${OUT}/fl-${name}-${n}-host.png` });
          for (const k of ['m', 'p0', 'p2']) {
            const z = await p.evaluate((k) => { const f = document.getElementById(k); f.style.left = '0'; return [f.offsetWidth, f.offsetHeight]; }, k);
            await p.setViewportSize({ width: 1280, height: 860 }); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/fl-${name}-${n}-${k}.png`, clip: { x: 0, y: 0, width: z[0], height: z[1] } });
            await p.evaluate((k) => { document.getElementById(k).style.left = '-3000px'; }, k); await p.setViewportSize({ width: VP[0], height: VP[1] });
          }
        },
      };
      await fn(g);
    } catch (e) { bad++; console.log(`NG ${name}: 止まった ${e.message.slice(0, 300)}`); } finally { await p.context().close(); }
  };
  const C = { mode: 'nominate', gameType: 'score', scoreType: 'uniform', uniformPts: 10 }, X = '？？？ —';
  const cases = [
    () => play('発表の途中', [1280, 800], C, [30, 20, 10], async (g) => {
      const { p, eq, same, give, press } = g;
      await g.final();
      await same('始まり', [`1 ${X}`, `2 ${X}`, `3 ${X}`], '3位を発表');
      await give('じろう', 15); await same('発表の前に変えても伏せたまま', [`1 ${X}`, `2 ${X}`, `3 ${X}`], '3位を発表'); // 30・20・25
      await press(); await same('3位', [`1 ${X}`, `2 ${X}`, '3 はなこ 20点'], '2位を発表'); await g.shot('1');
      await give('はなこ', 20); await same('発表した人が1位に', [`1 ${X}`, `2 ${X}`, '3 じろう 25点'], '2位を発表'); await g.shot('2'); // 30・40・25
      await give('じろう', 5); await same('2位と3位が同点', [`1 ${X}`, `2 ${X}`, `2 ${X}`], '2位を発表（2人）'); // 30・40・30
      await give('じろう', -5); await same('同点でなくなる', [`1 ${X}`, `2 ${X}`, '3 じろう 25点'], '2位を発表');
      await press(); await same('2位', [`1 ${X}`, '2 たろう 30点', '3 じろう 25点'], '1位を発表');
      await p.evaluate(() => App.HostConsole.back()); await same('1つ戻る: 点だけ戻り、発表した順位はそのまま', [`1 ${X}`, '2 たろう 30点', '2 じろう 30点'], '1位を発表');
      await press(); await same('1位まで', ['1 はなこ 40点', '2 たろう 30点', '2 じろう 30点'], '終える');
      const t0 = await p.evaluate(() => document.getElementById('m').contentDocument.querySelector('.th-rank').className); eq('発表の時は動きが付く', /is-still/.test(t0), false);
      await give('たろう', 40); await same('1位まで出した後', ['1 たろう 70点', '2 はなこ 40点', '3 じろう 30点'], '終える'); await g.shot('3');
      // 参加者の一覧
      const at = () => p.evaluate(() => ['#console-participants-toggle', '#hc-more', '#console-btn-phase-main', '.hc-monitor'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return `${Math.round(r.right)},${Math.round(r.top)}`; }).join(' '));
      const was = await at(); await p.click('#console-participants-toggle'); await p.waitForTimeout(400); await g.shot('4');
      eq('参加者の一覧', await p.evaluate(() => [...document.querySelectorAll('#console-participants-grid .pp-row')].filter(e => e.getClientRects().length && document.elementFromPoint(e.getBoundingClientRect().left + 30, e.getBoundingClientRect().top + 15)?.closest('.pp-row') === e).map(e => e.querySelector('.pp-name').textContent).join()), 'たろう,はなこ,じろう');
      eq('順位の一覧は替わる', await p.evaluate(() => document.getElementById('host-final-board').getClientRects().length), 0); eq('上の帯・モニター・進むボタンは動かない', await at(), was);
      await p.locator('#console-participants-grid .pp-row').nth(2).locator('button', { hasText: '＋1' }).click(); await p.waitForTimeout(400);
      await p.click('#console-participants-toggle'); await same('一覧で直した点', ['1 たろう 70点', '2 はなこ 40点', '3 じろう 31点'], '終える');
    }),
    // サドンデスで決めた1位は、点が並んでいる間だけ。点を直して差が付いたら点の順
    () => play('サドンデスの後', [390, 844], { ...C, tieBreak: 'sudden' }, [30, 30, 10], async (g) => {
      const { same, give, press, put, p } = g;
      await goStep(p, 2);
      for (const [n, s] of [['たろう', 30], ['はなこ', 30], ['じろう', 10]]) await put(n, { periodScore: s, totalScore: s, sdWin: n === 'はなこ' ? 1 : null });
      await p.evaluate(() => App.Studio._revealFinalRanking());
      await press(); await press(); await press(); await same('残った人が1位', ['1 はなこ 30点', '2 たろう 30点', '3 じろう 10点'], '終える');
      await give('じろう', 20); await same('3人同点でも残った人が1位', ['1 はなこ 30点', '2 たろう 30点', '2 じろう 30点']);
      await give('たろう', 5); await same('点で上回ったら点の順', ['1 たろう 35点', '2 はなこ 30点', '3 じろう 30点']);
      await p.click('#console-participants-toggle'); await p.waitForTimeout(400); await g.shot('people');
      g.eq('スマホは参加者だけ', await p.evaluate(() => [document.querySelectorAll('#console-participants-grid .pp-row').length, document.querySelector('.studio-bottom-bar').getClientRects().length, document.getElementById('host-final-board').getClientRects().length]), [3, 0, 0]);
      await p.click('#console-participants-toggle');
    }),
    // 途中経過も同じ（モニターに出したまま点を変える）
    () => play('途中経過', [1280, 800], C, [30, 20, 10], async (g) => {
      const { p, eq, give, put, look } = g;
      await goStep(p, 2); for (let i = 0; i < 3; i++) await put(NAMES[i], { periodScore: [30, 20, 10][i], totalScore: 0 });
      await p.evaluate(() => App.HostConsole.toggleMid()); await p.waitForTimeout(2500);
      eq('出した時', (await look()).mon, ['1 たろう 30点', '2 はなこ 20点', '3 じろう 10点']);
      await give('じろう', 25); await p.waitForTimeout(500); eq('変えた時', (await look()).mon, ['1 じろう 35点', '2 たろう 30点', '3 はなこ 20点']);
      await p.evaluate(() => App.HostConsole.toggleMid()); await p.waitForTimeout(600); await give('じろう', 5); await p.waitForTimeout(400);
      eq('しまった後は出ない', (await look()).mon, []);
    }),
    // 数え方だけ: 脱落した人は順位なしで後ろ、名前の無い行は数えない、1人だけ・0人
    async () => {
      const p = await open(b, 800, 600), got = await p.evaluate(() => {
        const RE = App.RuleEngine, P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? { name: k, periodScore: v } : v])), c = { gameType: 'survival' };
        const see = (ps, from) => { const v = RE.standings(P(ps), c, from); return v.rows.map(r => `${r.out ? '-' : r.rank}${r.id}${r.hide ? '*' : ''}`).join(' ') + (v.next ? ` 次${v.next.rank}位${v.next.n}人` : ''); };
        return [see({ a: 5, b: { name: 'b', periodScore: 9, isAlive: false }, c: 3, x: { lastSeen: 1 } }, 2), see({ a: 9, b: 7, c: 4, d: 4, e: 1 }, 4), see({ a: 0, b: 0, c: 0 }, 4), see({ a: 9, b: 7, c: 7, d: 7 }, 3), see({ a: 9, b: 7 }), ...[{}, { a: 1 }, { a: 1, b: 2 }].map(x => RE.finalStart(P(x), c))];
      });
      const want = ['1a* 2c -b 次1位1人', '1a* 2b* 3c* 3d* 5e 次3位2人', '1a* 1b* 1c* 次1位3人', '1a* 2b* 2c* 2d* 次2位3人', '1a 2b', 0, 1, 4];
      if (JSON.stringify(got) === JSON.stringify(want)) ok++; else { bad++; console.log('NG 数え方', JSON.stringify(got), '≠', JSON.stringify(want)); }
      await p.context().close();
    },
  ];
  await Promise.all(cases.map(f => f().catch(e => { bad++; console.log('NG 止まった', e.message.slice(0, 200)); })));
  console.log(`最終結果: ${ok}か所 ${bad ? `NG ${bad}` : 'すべて同じ'}`);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
