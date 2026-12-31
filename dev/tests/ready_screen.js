// 始まる前のモニターは2つだけ: 参加の画面（QR・部屋コード・参加者）は部屋を開けた時だけ、その後はいつも準備画面（題名と「まもなく始まります」）
//   2027-01-01 持ち主「セット引き継いで次に行く時も毎回横にQRコード出てくるから、また読み込まなきゃみたいな感じで、一度出てしまう人がいる」
//   落ちる時: 2つ目からのセット・番組の途中・モニターの開き直しで QR が戻る／準備画面の作りが1つ目と2つ目で違う／だれもいないのに QR が出ない／
//             司会者が QR を見せる所（待合室・「参加者」のページ）がなくなった／抜けて戻った人が前のセットの勝ち抜けのまま
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  let bad = 0;
  const ok = (n, v, got) => { if (!v) { bad++; console.log('NG', n, '→', JSON.stringify(got)); } };
  const open = async () => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); // スマホは、司会者とモニターが同じページで動く
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.addInitScript(() => { window.qrcode = () => ({ addData() { }, make() { }, createSvgTag: () => '<svg viewBox="0 0 9 9"></svg>' }); window.open = () => null; window.__qcSkipJoin = false; });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(700);
    await p.evaluate(() => {
      App.State.currentShowId = 'S';
      const q = (t) => [0, 1].map(i => ({ type: 'choice', q: t + i, c: ['ア', 'イ'], correct: [0] }));
      const set = (title, more) => ({ title, createdAt: 1, config: Object.assign({ mode: 'normal' }, more), questions: q(title) });
      window.__sets = { a: set('前半'), b: set('後半'), t: set('順番', { mode: 'turn' }) };
      window.__fakeDb.ref('saved_sets/S').set(window.__sets);
    });
    return p;
  };
  const mon = (p) => p.evaluate(() => {
    const m = document.getElementById('viewer-main-text');
    return { qr: !!m.querySelector('svg'), code: !!m.querySelector('.tt-room'), names: !!m.querySelector('.vw-lobby'), ready: !!m.querySelector('.tt-ready'), title: (m.querySelector('.tt-title') || {}).textContent || '', parts: [...m.querySelectorAll('.tt-wrap > *')].map(e => e.className).join() };
  });
  const btn = (p) => p.evaluate(() => document.getElementById('console-btn-phase-main').textContent.trim());
  const press = async (p) => { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(450); };
  const quick = async (p, k) => { await p.evaluate(k => App.Dashboard.quick(k), k); await p.waitForFunction(() => App.State.currentRoomId && document.getElementById('host-lobby') && App.Data.studioQuestions.length); await p.waitForTimeout(500); };
  const seat = (p) => p.evaluate(async () => { const r = App.State.currentRoomId; await window.__fakeDb.ref(`rooms/${r}/players`).set({ p1: { name: 'たろう', isAlive: true, periodScore: 30 }, p2: { name: 'はなこ', isAlive: true, periodScore: 0 } }); return r; });
  const next = async (p, carry) => { p.evaluate((c) => { App.Studio._goNextSetSameRoom(App.State.currentRoomId, c); }, carry); await p.waitForTimeout(500); };
  const isJoin = (v) => v.qr && v.code && v.names && !v.ready, isReady = (v, t) => !v.qr && !v.code && !v.names && v.ready && v.title === t;

  await Promise.all([
    // 1. 同じ部屋で次のセットへ
    (async () => {
      const p = await open(); await quick(p, 'a'); const r = await seat(p); await p.waitForTimeout(300);
      let v = await mon(p); ok('部屋を開けた時は参加の画面', isJoin(v), v); ok('進行ボタン', await btn(p) === '準備画面を表示', await btn(p));
      const place = () => p.evaluate(() => [...document.querySelectorAll('#host-lobby .hl-join, #host-lobby .hl-players, #host-lobby .hl-row, #console-btn-phase-main')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(' '));
      const at = await place();
      await press(p); const first = v = await mon(p); ok('進めても待合室は動かない', at === await place(), [at, await place()]); ok('準備画面', isReady(v, '前半'), v); ok('進行ボタン', await btn(p) === '第1問 開始', await btn(p));
      ok('待合室に QR', await p.evaluate(() => !!document.querySelector('#host-lobby .hl-qr svg')));
      await press(p); await press(p); ok('第1問', await p.evaluate(() => App.Studio.currentStepId) === 2);
      await p.evaluate(() => document.getElementById('console-participants-toggle').click());
      ok('出題の途中は「参加者」のページに QR', await p.evaluate(() => { const e = document.querySelector('#console-participants-page .hl-qr svg'); return !!e && e.getClientRects().length > 0; }));
      await p.evaluate((r) => window.__fakeDb.ref(`rooms/${r}/players/p1`).update({ cleared: true, clearedRank: 1 }), r); await p.waitForTimeout(100);
      await next(p, true); v = await mon(p); ok('次のセットを選ぶ間', !v.qr && !v.code && v.ready, v);
      await p.evaluate((r) => window.__fakeDb.ref(`rooms/${r}/players/p1`).remove(), r); await p.waitForTimeout(100); // ここで抜けた人
      await quick(p, 'b'); v = await mon(p); ok('2つ目のセット', isReady(v, '後半'), v); ok('1つ目と同じ部品', v.parts === first.parts, [first.parts, v.parts]);
      ok('進行ボタン', /^第2問 開始$/.test(await btn(p)), await btn(p));
      await p.evaluate((r) => App.Viewer.switchRoom(r), r); await p.waitForTimeout(400); v = await mon(p); ok('モニターを開き直した', isReady(v, '後半'), v);
      const back = await p.evaluate(async (r) => { await App.Rejoin.request(r, 'p1', 'たろう'); return window.__fakeDb._get(`rooms/${r}/players/p1`); }, r);
      ok('抜けた人は同じ点で戻り、前のセットの勝ち抜けは持ち込まない', back && back.periodScore === 30 && !back.cleared, back);
      await next(p, false); await quick(p, 'a'); v = await mon(p); ok('0点から でも準備画面', isReady(v, '前半'), v);
      await p.evaluate((r) => window.__fakeDb.ref(`rooms/${r}/players`).remove(), r); await p.waitForTimeout(100);
      await next(p, true); await quick(p, 'b'); v = await mon(p); ok('だれもいなくなったら参加の画面', isJoin(v), v);
    })(),
    // 2. 番組の途中のセット・題名を出さない部屋
    (async () => {
      const p = await open(); await p.evaluate(() => App.Studio.quickStartProg({ playlist: [window.__sets.a, window.__sets.b] }));
      await p.waitForFunction(() => App.State.currentRoomId && document.getElementById('host-lobby')); await p.waitForTimeout(900); const r = await seat(p); await p.waitForTimeout(200);
      let v = await mon(p); ok('番組: 参加の画面', isJoin(v), v);
      await press(p); await p.evaluate(() => App.Studio.setupPeriod(1)); await p.waitForTimeout(500);
      v = await mon(p); ok('番組の2つ目', isReady(v, '後半'), v);
      await p.evaluate((r) => window.__fakeDb.ref(`rooms/${r}/status/titleOff`).set(true), r); await p.waitForTimeout(200);
      ok('題名なしでも空にならない', await p.evaluate(() => document.getElementById('viewer-main-text').innerText.trim() !== '' || !!document.querySelector('.tt-ready')));
    })(),
    // PCの2列: 出題の途中は、上の帯の部屋コードを押すと QR（右の列は下の帯に隠れるので置かない）
    (async () => {
      const p = await open(); await p.setViewportSize({ width: 1280, height: 800 }); await quick(p, 'a'); await seat(p); await p.evaluate(() => App.Studio.setStep(2)); await p.waitForTimeout(400);
      await p.click('#studio-header-room-id'); await p.waitForTimeout(400);
      const r = await p.evaluate(() => { const e = document.querySelector('.hl-sheet .hl-qr svg'); const b = e && e.getBoundingClientRect(); return b ? [b.top > 0, b.bottom < innerHeight, b.width > 90] : null; });
      ok('PC: 部屋コードを押すと QR', r && r.every(Boolean), r);
    })(),
    // 3. 順番: 準備画面 → 順番を決める。準備画面を飛ばして始めても、次のセットに QR は戻らない
    (async () => {
      const p = await open(); await quick(p, 't'); await seat(p); await p.waitForTimeout(300);
      ok('順番: まず準備画面', await btn(p) === '準備画面を表示', await btn(p)); await press(p);
      ok('順番: 次に順番', await btn(p) === '順番を決める', await btn(p)); const v = await mon(p); ok('順番を決める間も準備画面', isReady(v, '順番'), v);
      const p2 = await open(); await quick(p2, 'a'); await seat(p2); await p2.evaluate(() => App.Studio.setStep(1)); await p2.waitForTimeout(300);
      await next(p2, true); await quick(p2, 'b'); const w = await mon(p2); ok('飛ばして始めた部屋の2つ目', isReady(w, '後半'), w);
    })(),
  ]);
  console.log(bad ? `ready screen NG ${bad}` : 'ready screen ok');
  await b.close();
})();
