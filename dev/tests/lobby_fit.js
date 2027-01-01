// 見張り: 待合室（host_lobby.js。2027-01-01 持ち主が選んだ案A）
//   1 人が 0→3→8→20人 と入っても、設定の面と進行ボタンの場所が動かない・ページが動かない・重ならない（5つの大きさ × 順番／早押し／手書き一斉）
//   2 設定はどの形式でも3行。「モニター」のシートに効果音とタイトル、「配点とルール」に誤答者とほかの人
//   3 「順番を決める」→ シート → 確定 → 「第1問 開始」。確定のあとに入った人も、モニターと解答者に送る順番に入る
//   4 ソロ挑戦は名前を1回押すだけ。番組の2つ目のセットの順番と、2問目からのソロ挑戦は、シートが自分から出る。ヒット＆ブローは番号と「順番」
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const oral = { type: 'free_oral', q: 'Q', correct: ['A'] }, choice = { type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] };
const SETS = {
  turn: { title: '順番のセット', config: { mode: 'turn' }, questions: [oral, oral] },
  buzz: { title: '早押しのセット', config: { mode: 'buzz', buzzPenalty: 'none', buzzWrongAction: 'next' }, questions: [oral] },
  normal: { title: '一斉のセット', config: { mode: 'normal' }, questions: [choice] },
  solo: { title: 'ソロのセット', config: { mode: 'solo' }, questions: [choice, choice] },
  hb: { title: 'ヒット＆ブロー', config: { mode: 'normal', rpHbTurn: 'turn' }, questions: [{ type: 'ranking_written', rp: 'hb', q: 'Q', c: ['a', 'b', 'c', 'd'], correct: [0, 1, 2], rpN: 3 }] },
};
const NAMES = 'たろう,はなこ,けんた,さくら,ゆうき,みさき,だいすけ,あやか,しょうた,りな,こうへい,まい,たくみ,えみ,そうた,ななみ,りょう,ひな,かずき,とても長い名前のゆいちゃんです'.split(',');
let bad = 0; const check = (n, ok, got) => { if (!ok) { bad++; console.log('NG', n, got === undefined ? '' : JSON.stringify(got)); } };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const open = async (w, h, set) => {
    const mob = w < 768 || h < 500;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|googletagmanager/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', w, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(([S, k]) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S';
      if (k === 'prog') window.App.Studio.quickStartProg({ title: '番組', playlist: ['normal', 'turn'].map(x => ({ title: S[x].title, config: Object.assign({ periodTitle: S[x].title }, S[x].config), questions: S[x].questions })) });
      else window.App.Studio.quickStart(S[k]); }, [SETS, set]);
    await p.waitForTimeout(1200);
    p.join = async (from, to) => { await p.evaluate(([N, a, z]) => { for (let i = a; i < z; i++) window.__fakeDb.ref(`rooms/${window.App.State.currentRoomId}/players/p${String(i).padStart(2, '0')}`).set({ name: N[i], periodScore: 0, totalScore: 0, isAlive: true }); }, [NAMES, from, to]); await p.waitForTimeout(500); };
    p.main = () => p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim());
    p.go = async () => { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); };
    p.sheet = () => p.evaluate(() => { const o = document.querySelector('.qd-ov:not(.hidden):not(.sh-out)'); return o ? o.innerText.replace(/\s+/g, ' ').trim() : ''; });
    p.status = () => p.evaluate(() => window.__fakeDb._get(`rooms/${window.App.State.currentRoomId}/status`) || {});
    return p;
  };
  const measure = (p) => p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const x = e.getBoundingClientRect(); return [x.left, x.top, x.right, x.bottom].map(Math.round); };
    const over = [...document.querySelectorAll('#host-lobby .hl-p')].filter(e => { const t = e.querySelector('b').getBoundingClientRect(), c = e.getBoundingClientRect(); return t.right > c.right + 0.5 || t.bottom > c.bottom + 0.5 || t.top < c.top - 0.5; }).length;
    return { card: r('#host-lobby .hl-card'), main: r('#console-btn-phase-main'), who: r('#host-lobby .hl-who'), join: r('#host-lobby .hl-join'), mon: r('#hc-monitor'), scroll: [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth], over, win: [innerWidth, innerHeight] };
  });
  const jobs = [];
  for (const [w, h] of [[390, 844], [375, 667], [844, 390], [1280, 800], [1366, 640], [1920, 1080]]) for (const set of ['turn', 'buzz', 'normal']) jobs.push(async () => {
    const tag = `${w}x${h} ${set}`; const p = await open(w, h, set); let first = null, n0 = 0;
    for (const n of [0, 3, 8, 20]) {
      await p.join(n0, n); n0 = n; const m = await measure(p);
      const pos = JSON.stringify([m.card, m.main, m.who, m.join]); first = first || pos;
      check(`${tag} ${n}人 で動いた`, pos === first, [first, pos]);
      check(`${tag} ${n}人 ページが動く`, m.scroll[0] <= 0 && m.scroll[1] <= 0, m.scroll);
      check(`${tag} ${n}人 名前がはみ出す`, m.over === 0, m.over);
      const boxes = [m.card, m.main, m.who, m.join, m.mon].filter(Boolean), hit = (a, c) => a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];
      check(`${tag} ${n}人 重なる`, !boxes.some((a, i) => boxes.some((c, j) => j > i && hit(a, c))), boxes);
      check(`${tag} ${n}人 画面の外`, boxes.every(x => x[0] >= 0 && x[1] >= 0 && x[2] <= m.win[0] && x[3] <= m.win[1]), boxes);
      check(`${tag} 参加者の欄が低い`, m.who[3] - m.who[1] >= 150, m.who);
    }
    check(`${tag} 3行`, await p.evaluate(() => [...document.querySelectorAll('#host-lobby .hl-card > :not(.hidden)')].length) === 3);
    await p.evaluate(() => document.querySelector('.hl-seg [data-place="phone"]').click());
    check(`${tag} スマホのみも3行で動かない`, JSON.stringify((await measure(p)).card) === JSON.parse(JSON.stringify(first)).slice(1, JSON.stringify(JSON.parse(first)[0]).length + 1));
    await p.screenshot({ path: `${OUT}/lobby-fit-${set}-${w}.png` }); await p.context().close();
  });
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    jobs.push(async () => { // 順番
      const p = await open(w, h, 'turn'); const T = `${w} 順番`;
      check(`${T} 0人は押せない`, await p.main() === '順番を決める' && await p.evaluate(() => document.getElementById('console-btn-phase-main').disabled));
      await p.join(0, 3); await p.go(); check(`${T} シート`, /^答える順番 ランダム 1 たろう ▲ ▼ 2 はなこ/.test(await p.sheet()), await p.sheet());
      await p.evaluate(() => document.querySelector('#turn-order-setup .tos-mv[data-i="0"][data-d="1"]').click()); await p.waitForTimeout(200);
      await p.join(3, 4); check(`${T} 開いたまま入った人`, /1 はなこ .*2 たろう .*4 さくら/.test(await p.sheet()), await p.sheet());
      await p.keyboard.press('Escape'); await p.waitForTimeout(400); check(`${T} 閉じただけでは決まらない`, await p.main() === '順番を決める' && !(await p.status()).turnOrder);
      await p.go(); await p.evaluate(() => document.querySelector('#turn-order-setup .tos-mv[data-i="0"][data-d="1"]').click()); await p.evaluate(() => document.querySelector('#turn-order-setup .tos-ok').click()); await p.waitForTimeout(500);
      check(`${T} 確定`, await p.main() === '第1問 開始' && (await p.status()).turnOrderNames.join() === 'はなこ,たろう,けんた,さくら' && await p.sheet() === '', (await p.status()).turnOrderNames);
      check(`${T} 番号`, await p.evaluate(() => [...document.querySelectorAll('#host-lobby .hl-p')].map(e => e.textContent).join()) === '1はなこ,2たろう,3けんた,4さくら');
      await p.join(4, 5); check(`${T} 確定のあとに入った人`, (await p.status()).turnOrderNames.join() === 'はなこ,たろう,けんた,さくら,ゆうき', (await p.status()).turnOrderNames);
      await p.evaluate(() => document.querySelector('#host-lobby .hl-order').click()); await p.waitForTimeout(400); check(`${T} 直せる`, /順番を確定/.test(await p.sheet()) && await p.evaluate(() => !document.querySelector('#turn-order-setup .tos-ok').disabled));
      await p.screenshot({ path: `${OUT}/lobby-order-${w}.png` }); await p.evaluate(() => document.querySelector('#turn-order-setup .tos-ok').click()); await p.waitForTimeout(400);
      await p.go(); check(`${T} 始まる`, await p.evaluate(() => window.App.Studio.currentStepId) === 1 && !await p.evaluate(() => document.getElementById('turn-order-setup') || document.getElementById('host-lobby')));
      await p.context().close();
    });
    jobs.push(async () => { // ソロ挑戦
      const p = await open(w, h, 'solo'); const T = `${w} ソロ`; await p.join(0, 3);
      check(`${T} ボタン`, await p.main() === '挑戦する人を決める', await p.main()); await p.go();
      await p.evaluate(() => document.querySelectorAll('#turn-order-list > div')[1].click()); await p.waitForTimeout(400);
      check(`${T} 選ぶ`, await p.main() === '第1問 開始' && await p.sheet() === '' && await p.evaluate(() => document.querySelector('#host-lobby .hl-p.on')?.textContent) === 'はなこ');
      await p.go(); await p.evaluate(() => window.App.Studio.goNext()); await p.waitForTimeout(500);
      check(`${T} 2問目はシートが出る`, /^挑戦する人 /.test(await p.sheet()), await p.sheet());
      await p.evaluate(() => document.querySelectorAll('#turn-order-list > div')[0].click()); await p.waitForTimeout(400); check(`${T} 2問目`, await p.main() === '第2問 開始', await p.main());
      await p.context().close();
    });
    jobs.push(async () => { // 番組の2つ目のセット
      const p = await open(w, h, 'prog'); const T = `${w} 番組`; await p.join(0, 2); await p.go();
      await p.evaluate(() => { const S = window.App.Studio; window.App.State.currentPeriodIndex = 1; S.setupPeriod(1); }); await p.waitForTimeout(700);
      check(`${T} 2つ目の順番`, /^答える順番 /.test(await p.sheet()) && !await p.evaluate(() => document.getElementById('host-lobby')), await p.sheet());
      await p.evaluate(() => document.querySelector('#turn-order-setup .tos-ok').click()); await p.waitForTimeout(400); check(`${T} 2つ目のボタン`, await p.main() === '第1問 開始', await p.main());
      await p.context().close();
    });
    jobs.push(async () => { // ヒット＆ブロー・シートの中身
      let p = await open(w, h, 'hb'); await p.join(0, 3);
      check(`${w} ヒット＆ブローの番号`, /^1.*2.*3/.test(await p.evaluate(() => [...document.querySelectorAll('#host-lobby .hl-p')].map(e => e.textContent).join(' '))) && await p.main() === '第1問 開始', await p.main());
      await p.evaluate(() => document.querySelector('#host-lobby .hl-order').click()); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('#hb-order-setup .tos-mv[data-i="0"][data-d="1"]').click()); await p.waitForTimeout(400);
      check(`${w} ヒット＆ブローの順番`, await p.evaluate(() => document.querySelector('#host-lobby .hl-p').textContent) === '1はなこ' && /1 はなこ/.test(await p.sheet()), await p.sheet()); await p.context().close();
      p = await open(w, h, 'buzz');
      await p.evaluate(() => document.querySelector('#host-lobby .hl-mon').click()); await p.waitForTimeout(500); check(`${w} モニターのシート`, await p.sheet() === 'モニター 接続 番号でつなぐ 効果音 タイトル 閉じる', await p.sheet()); await p.screenshot({ path: `${OUT}/lobby-mon-${w}.png` });
      await p.evaluate(() => { document.querySelector('.hl-sfx-chk').click(); document.querySelector('.hl-sheet .hl-ttl-chk').click(); }); await p.waitForTimeout(200); const st = await p.status(); check(`${w} 効果音とタイトル`, st.monitorSfx === false && st.titleOff === true && await p.evaluate(() => !document.querySelector('#host-lobby .hl-ttl-chk').checked), st);
      await p.evaluate(() => document.querySelector('.hl-sheet .qd-cancel').click()); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('#host-lobby .hl-rule').click()); await p.waitForTimeout(500);
      check(`${w} 配点とルール`, /誤答後 問題続行 誤答者 答え直しあり ほかの人 押した順のまま/.test(await p.sheet()), await p.sheet()); await p.screenshot({ path: `${OUT}/lobby-rule-${w}.png` });
      await p.evaluate(() => document.querySelector('.rc-edit [data-k="req"]').click()); await p.waitForTimeout(400); await p.evaluate(() => [...document.querySelectorAll('.qd-li')].find(x => /全員押し直し/.test(x.textContent)).click()); await p.waitForTimeout(600);
      check(`${w} その回だけ変える`, /ほかの人 全員押し直し/.test(await p.sheet()) && await p.evaluate(() => window.__fakeDb._get(`rooms/${window.App.State.currentRoomId}/config/buzzRequeue`)) === 'reset', await p.sheet());
      await p.context().close();
    });
  }
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await jobs.shift()(); }));
  await b.close();
  console.log(bad ? `NG ${bad}` : 'lobby fit ok');
  if (bad) process.exitCode = 1;
})();
