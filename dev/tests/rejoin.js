// 解答者が抜けても同じ人として戻れる（rejoin.js）— 司会者の画面の側だけを、偽のデータベースで見る
//   解答者・司会者を別のブラウザで動かし、データベースの決まりも通す確認は dev/rules/e2e_rejoin.cjs（手元用）
const path = require('path');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'normal', normalLimit: 'unlimited' }, questions: [0, 1].map(i => ({ type: 'choice', q: 'Q' + i, c: ['ア', 'イ'], correct: [0] })) }); });
  // セットの始まり（host_studio.js setupPeriod。問題の番号と、前のセットの答えを片付ける）が済んでから始める。部屋の status に題名が書かれるのは、その中だけ
  await p.waitForFunction(() => { const r = App.State.currentRoomId; return r && App.Studio._playersWatch && (window.__fakeDb._get(`rooms/${r}/status`) || {}).programTitle === 'T'; });
  const res = await p.evaluate(async () => {
    // 決まった時間でなく、司会者の画面がその変化を受け取るまで待つ（来なければ5秒でやめ、下の確かめが落ちる）
    const until = async (f) => { for (let t = Date.now(); !(await f()) && Date.now() - t < 5000;) await new Promise(r => setTimeout(r, 10)); };
    const here = (n) => until(() => Object.keys(App.Data.players || {}).length === n), kept = () => until(async () => ((await get()).left || {}).p1);
    const code = App.State.currentRoomId, room = window.db.ref(`rooms/${code}`), get = async () => (await room.once('value')).val();
    let me = null; App.Rejoin.uid = () => me;
    const bad = [], ok = (n, v) => { if (!v) bad.push(n); };
    const row = (name, uid, score) => ({ name, uid, isAlive: true, periodScore: score, periodTime: 0, lastAnswer: 1 });
    await room.child('players').set({ p1: row('たけし', 'u1', 12), p2: row('はな', 'u2', 3) }); await here(2);
    await room.child('players/p1').remove(); await kept(); await here(1);
    let r = await get();
    ok('抜けた人を取り置く', !r.players.p1 && r.left.p1.periodScore === 12);
    ok('人数に入らない', Object.keys(App.Data.players).length === 1);
    ok('名前で見つかる（全角半角・空白）', App.Rejoin.find(r, ' たけし ').pid === 'p1');
    // 同じ問題のうちに戻る → 答えも残る
    me = 'u1'; ok('戻れる', await App.Rejoin.request(code, 'p1', 'たけし')); r = await get();
    ok('点と答えが残る', r.players.p1.periodScore === 12 && r.players.p1.lastAnswer === 1 && !(r.left || {}).p1 && Object.keys(r.players).length === 2);
    // 別の問題になってから戻る → 前の答えは消える
    await room.child('players/p1').remove(); await kept(); await here(1);
    App.State.currentQIndex = 1; await App.Rejoin.request(code, 'p1', 'たけし'); r = await get();
    ok('前の答えは消える', r.players.p1.periodScore === 12 && r.players.p1.lastAnswer === undefined && r.players.p1.leftQ === undefined);
    // 別の端末から → 持ち主だけ替わる
    me = 'u9'; ok('別の端末', !App.Rejoin.owns(r.players.p1) && await App.Rejoin.request(code, 'p1', 'たけし')); r = await get();
    ok('持ち主だけ替わる', r.players.p1.uid === 'u9' && r.players.p1.periodScore === 12 && Object.keys(r.players).length === 2);
    return bad;
  });
  console.log(res.length ? 'NG ' + res.join(' / ') : 'rejoin all ok');
  await b.close();
})();
