// 解答者が抜けても同じ人として戻れるか（rejoin.js）を、本物の Firebase 部品＋決まりのある試験用データベースで見る。手元用
//   使い方は e2e_app.cjs と同じ（最後を "node e2e_rejoin.cjs" に）
//   1 退出 → 入口の「クイズに戻る」  2 退出 → 同じ名前で参加  3 別のブラウザから同じ名前（前の端末は終わりの画面）
//   4 別の人として参加  5 次の問題になってから戻ると前の答えは消える  6 1つ戻るの後も今の端末から答えられる
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SDK = (process.env.FB8 || __dirname + '/node_modules/firebase8') + '/';
const OUT = process.env.OUT || '/tmp';
const APP = 'http://127.0.0.1:8765/index.html';
const errs = [];
let ng = 0;
const ok = (name, v, more) => { if (!v) ng++; console.log(`${v ? 'OK ' : 'NG '} ${name}${more ? '  ' + more : ''}`); };
async function page(b, name, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 800 }, deviceScaleFactor: vp ? 2 : 1 });
  await ctx.route(/^https:/, r => r.abort());
  await ctx.route(/gstatic\.com\/firebasejs\/8\.10\.1\/(firebase-[a-z]+\.js)/, (r) => { const f = r.request().url().match(/(firebase-[a-z]+\.js)/)[1]; r.fulfill({ body: fs.readFileSync(SDK + f), contentType: 'application/javascript' }); });
  await ctx.route(/\/firebase\.js\?v=/, async (r) => {
    let body = await (await r.fetch()).text();
    body = body.replace('firebase.initializeApp(firebaseConfig);', "firebase.initializeApp({ apiKey: 'fake-key', authDomain: 'localhost', projectId: 'demo-qc', databaseURL: 'http://127.0.0.1:9000?ns=demo-qc-default-rtdb' }); firebase.auth().useEmulator('http://127.0.0.1:9099'); firebase.database().useEmulator('127.0.0.1', 9000);");
    r.fulfill({ body, contentType: 'application/javascript' });
  });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(name + ' ERR ' + e.message));
  p.on('console', m => { if (/permission_denied/i.test(m.text())) errs.push(name + ' DENIED ' + m.text().slice(0, 200)); });
  await p.goto(APP); await p.waitForFunction(() => window.App && App.Auth && App.Auth.uid(), null, { timeout: 15000 }); await p.waitForTimeout(500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const phone = { width: 390, height: 844 };
  const h = await page(b, 'host');
  await h.evaluate(() => { window.open = () => null; App.State.currentShowId = App.Auth.uid(); App.Studio.quickStart({ title: 'T', config: { mode: 'normal', normalLimit: 'unlimited' }, questions: [0, 1, 2].map(i => ({ type: 'choice', q: '問題' + i, c: ['ア', 'イ', 'ウ'], correct: [0] })) }); });
  await h.waitForFunction(() => App.State.currentRoomId && document.getElementById('host-lobby'), null, { timeout: 15000 });
  const room = await h.evaluate(() => App.State.currentRoomId);
  const join = (p, nm) => p.evaluate(([room, nm]) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = nm; document.getElementById('join-room-btn').click(); }, [room, nm]);
  const inGame = (p) => p.waitForFunction(() => document.body.classList.contains('player-in-game') && !document.getElementById('player-game-view').classList.contains('hidden'), null, { timeout: 12000 }).then(() => true, () => false);
  const read = () => h.evaluate(async (room) => (await window.db.ref(`rooms/${room}`).once('value')).val() || {}, room);
  const list = (o) => Object.entries(o || {}).map(([k, p]) => `${p.name}:${p.periodScore || 0}`).sort().join(' ');
  const uid = (p) => p.evaluate(() => App.Auth.uid());
  const leave = async (p, shot) => { await p.click('#player-leave-btn'); await p.waitForSelector('.qd-ok'); if (shot) { await p.waitForTimeout(400); await p.screenshot({ path: `${OUT}/${shot}` }); } await Promise.all([p.waitForNavigation(), p.click('.qd-ok')]); await p.waitForFunction(() => window.App && App.Auth && App.Auth.uid()); };
  const toQ = async (qi) => { for (let i = 0; i < 12; i++) { if (await h.evaluate((qi) => App.State.currentQIndex === qi && App.Studio.currentStepId === 2, qi)) return true; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(900); } return false; };

  const a = await page(b, 'たけし', phone); await join(a, 'たけし'); await inGame(a);
  const c = await page(b, 'はな', phone); await join(c, 'はな'); await inGame(c);
  let r = await read();
  const pid = Object.keys(r.players).find(k => r.players[k].name === 'たけし');
  ok('第1問', await toQ(0));
  await h.evaluate(([room, pid]) => window.db.ref(`rooms/${room}/players/${pid}`).update({ periodScore: 12, totalScore: 12 }), [room, pid]);
  await a.evaluate(() => { const x = [...document.querySelectorAll('.player-choice-list .answer-btn')][1]; x && x.click(); }); await a.waitForTimeout(300);
  await a.evaluate(() => { const x = [...document.querySelectorAll('button')].find(x => x.offsetParent && /送信|決定/.test(x.textContent)); x && x.click(); }); await a.waitForTimeout(500);
  r = await read(); ok('答えが届く', r.players[pid].lastAnswer !== undefined, JSON.stringify(r.players[pid].lastAnswer));

  await leave(a, 'leave.png'); await h.waitForTimeout(500);
  r = await read(); ok('退出: 参加者から外れ、取り置かれる', !r.players[pid] && r.left && r.left[pid] && r.left[pid].periodScore === 12, list(r.players) + ' / left ' + list(r.left));
  await a.waitForSelector('#player-resume-card', { timeout: 8000 }).catch(() => { });
  await a.waitForTimeout(500); await a.screenshot({ path: `${OUT}/resume.png` });
  await a.click('.resume-yes'); ok('1 「クイズに戻る」で入れる', await inGame(a));
  r = await read(); ok('1 同じ行・同じ点・同じ答え', r.players[pid] && r.players[pid].periodScore === 12 && r.players[pid].lastAnswer !== undefined && !r.left && Object.keys(r.players).length === 2, list(r.players));

  await leave(a); await toQ(1); await join(a, 'たけし'); ok('2 同じ名前で入れる（聞かない）', await inGame(a));
  r = await read(); ok('2・5 同じ行・点はそのまま・前の答えは消える', r.players[pid] && r.players[pid].periodScore === 12 && r.players[pid].lastAnswer === undefined && Object.keys(r.players).length === 2, list(r.players));

  await h.evaluate(() => App.HostConsole && App.HostConsole.snapshot && App.HostConsole.snapshot('試し'));
  const a2 = await page(b, 'たけし2台目', phone); await join(a2, 'ﾀｹｼ'); await a2.waitForTimeout(300);
  await inGame(a2); // 片仮名は別の名前なので、そのまま新しい人
  r = await read(); ok('かたかなは別の人', Object.keys(r.players).length === 3, list(r.players));
  const a3 = await page(b, 'たけし3台目', phone); await join(a3, 'たけし '); await a3.waitForSelector('.qd-title'); await a3.waitForTimeout(400); await a3.screenshot({ path: `${OUT}/ask.png` });
  await a3.click('.qd-ok'); ok('3 別のブラウザから続きで入れる', await inGame(a3));
  r = await read(); ok('3 行は増えず、持ち主が替わる', Object.keys(r.players).length === 3 && r.players[pid].uid === await uid(a3) && r.players[pid].periodScore === 12, list(r.players));
  await a.waitForTimeout(500); ok('3 前の端末は終わりの画面', await a.evaluate(() => (document.querySelector('#player-ended b') || {}).textContent === '別の端末で参加中')); await a.screenshot({ path: `${OUT}/moved.png` });

  const back = await h.evaluate(() => { const H = App.HostConsole; if (!H || !H.history || !H.history.length) return false; H.back(); return true; }); await h.waitForTimeout(700);
  r = await read(); ok('6 1つ戻るの後も今の端末の人', back && r.players[pid].uid === await uid(a3));

  const d = await page(b, '同じ名前の別人', phone); await join(d, 'はな'); await d.waitForSelector('.qd-title'); await d.evaluate(() => [...document.querySelectorAll('.qd-btn')].find(x => x.textContent === '別の人として参加').click()); await inGame(d);
  r = await read(); ok('4 別の人として参加', Object.values(r.players).filter(p => p.name === 'はな').length === 2, list(r.players));
  const e = await page(b, 'やめる', phone); await join(e, 'はな'); await e.waitForSelector('.qd-title'); await e.click('.qd-cancel'); await e.waitForTimeout(200);
  ok('やめると入口のまま、もう一度押せる', await e.evaluate(() => !document.getElementById('join-room-btn').disabled && !document.body.classList.contains('player-in-game')));
  await h.screenshot({ path: `${OUT}/host.png` });
  console.log('errors:', errs.length ? '\n' + errs.join('\n') : 'なし');
  console.log(`rejoin ng=${ng}`);
  await b.close();
  process.exit(ng || errs.length ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
