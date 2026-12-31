// PCのモニターを部屋コード・番号でつなぐ（monitor_pair.js）を、本物の Firebase 部品＋決まりのある試験用データベースで見る。手元用
//   使い方は e2e_app.cjs と同じ（最後を "node e2e_monitor.cjs" に）
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SDK = (process.env.FB8 || __dirname + '/node_modules/firebase8') + '/';
const APP = 'http://127.0.0.1:8765/index.html';
let ng = 0;
const ok = (name, v, more) => { if (!v) ng++; console.log(`${v ? 'OK ' : 'NG '} ${name}${more ? '  ' + more : ''}`); };
(async () => {
  const b = await chromium.launch();
  const ctx = async () => {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await c.route(/^https:/, r => r.abort());
    await c.route(/gstatic\.com\/firebasejs\/8\.10\.1\/(firebase-[a-z]+\.js)/, r => r.fulfill({ body: fs.readFileSync(SDK + r.request().url().match(/(firebase-[a-z]+\.js)/)[1]), contentType: 'application/javascript' }));
    await c.route(/\/firebase\.js\?v=/, async (r) => {
      let body = await (await r.fetch()).text();
      body = body.replace('firebase.initializeApp(firebaseConfig);', "firebase.initializeApp({ apiKey: 'fake-key', authDomain: 'localhost', projectId: 'demo-qc', databaseURL: 'http://127.0.0.1:9000?ns=demo-qc-default-rtdb' }); firebase.auth().useEmulator('http://127.0.0.1:9099'); firebase.database().useEmulator('127.0.0.1', 9000);");
      r.fulfill({ body, contentType: 'application/javascript' });
    });
    return c;
  };
  const page = async (c, q) => {
    const p = await c.newPage();
    p.setDefaultTimeout(12000);
    p.on('pageerror', e => ok('画面のエラー', false, e.message));
    // MV-…（音の印）は、行を書く前に name を書こうとして断られることがある（monitor_sound.js gate が受け流す）
    p.on('console', m => { if (/permission_denied/i.test(m.text()) && !/rooms\/MV-/.test(m.text())) ok('決まりで止まった', false, m.text().slice(0, 160)); });
    await p.goto(APP + (q || '')); await p.waitForFunction(() => window.App && App.Auth && App.Auth.uid());
    return p;
  };
  const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 12000 }).then(() => true, () => false);
  const h = await page(await ctx());
  const start = async () => {
    await h.evaluate(() => { window.open = () => null; App.State.currentShowId = App.Auth.uid(); App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['ア', 'イ'], correct: [0] }] }); });
    await h.waitForFunction(() => App.State.currentRoomId && document.getElementById('host-lobby'));
    return h.evaluate(() => App.State.currentRoomId);
  };
  const room = await start();
  // 部屋コード
  const pc = await page(await ctx());
  await pc.fill('#room-id-input', room); await pc.click('#qs-mon-btn');
  ok('部屋コードでモニター', await until(pc, r => window.App && App.Viewer && App.Viewer.roomId === r && !document.getElementById('viewer-main-view').classList.contains('hidden'), room));
  // 番号
  const mc = await ctx(); const m = await page(mc, '?monitor=1');
  ok('番号が出る', await until(m, () => App.MonitorPair._code));
  const n = await m.evaluate(() => App.MonitorPair._code);
  const live = (v) => until(h, ([n, v]) => window.db.ref(`rooms/MON-${n}/status/on`).once('value').then(s => s.val() === v), [n, v]);
  ok('開いている印', await live(true));
  const link = () => h.evaluate(([n, r]) => App.MonitorPair.link(n, r), [n, room]);
  ok('つなぐ', await link() === 'on');
  ok('その部屋が映る', await until(m, r => App.MonitorPair._room === r, room));
  ok('つなぎ直す', await link() === 'on');
  await m.close();
  ok('閉じると印が消える', await live(false));
  ok('閉じたモニターは off', await link() === 'off');
  const m2 = await page(mc, '?monitor=1');
  ok('すぐ開き直すと同じ番号・同じ部屋', await until(m2, ([n, r]) => App.MonitorPair._code === n && App.MonitorPair._room === r, [n, room]));
  ok('開き直すと印が戻る', await live(true));
  const m3 = await page(mc, '?monitor=1'); await until(m3, () => App.MonitorPair._room); await m3.close();
  await new Promise(r => setTimeout(r, 1500));
  ok('同じPCの別のタブを閉じても印は残る', await live(true));
  // 同じアカウント: 番号なし（2027-01-01）— 司会のスマホとPCが同じアカウントでログインしている
  const login = (p) => p.evaluate(async () => {
    const a = ['same@example.com', 'secret12'];
    await firebase.auth().signInWithEmailAndPassword(...a).catch(() => firebase.auth().createUserWithEmailAndPassword(...a));
  });
  const make = (p) => p.evaluate(() => { window.open = () => null; App.State.currentShowId = App.Auth.uid(); App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['ア', 'イ'], correct: [0] }] }); })
    .then(() => p.waitForFunction(() => App.State.currentRoomId && document.getElementById('host-lobby'))).then(() => p.evaluate(() => App.State.currentRoomId));
  const sc = await ctx(), pcc = await ctx();
  const s1 = await page(sc); await login(s1);
  const w = await page(pcc); await login(w);
  const a1 = await page(pcc, '?monitor=1');
  const shows = (p, r) => until(p, r => App.MonitorPair._room === r && App.Viewer.roomId === r, r);
  const lobby = (p, v) => until(p, v => document.querySelector('#host-lobby .hl-mon-v')?.textContent === v, v);
  ok('先に開いたPCは番号で待つ', await until(a1, () => /^\d{4}$/.test(document.querySelector('#mon-pair .mp-num')?.textContent || '')));
  const r1 = await make(s1);
  ok('部屋を開くと番号なしで映る', await shows(a1, r1));
  ok('待合室が接続中', await lobby(s1, '接続中'));
  const a2 = await page(pcc, '?monitor=1');
  ok('2台目をあとから開いても映る', await shows(a2, r1));
  await a1.close();
  ok('1台閉じても接続中', !(await s1.waitForTimeout(1200)) && await lobby(s1, '接続中'));
  await a2.close();
  ok('全部閉じると未接続', await lobby(s1, '未接続'));
  const other = await page(await ctx(), '?monitor=1');
  const a3 = await page(pcc, '?monitor=1');
  ok('開き直すと映る', await shows(a3, r1));
  ok('ログインしていないPCには映らない', await other.evaluate(() => !App.MonitorPair._room));
  await s1.reload(); await s1.waitForFunction(() => window.App && App.Auth && App.Auth.isHostUser());
  const r2 = await make(s1);
  ok('司会が開き直して次の部屋', await shows(a3, r2));
  await a3.evaluate(() => { App.MonitorPair.END_MS = 500; });
  await s1.waitForTimeout(2000); // 部屋を作り終えるまで（途中で終わりを書くと、あとから standby に戻る）
  await s1.evaluate(() => window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'host_ended' }));
  ok('閉じると待つ画面', await until(a3, () => !App.MonitorPair._room && !document.getElementById('mon-pair').classList.contains('hidden')));
  await s1.close(); await a3.close();
  const s2 = await page(sc); const r3 = await make(s2); await s2.close();
  const a4 = await page(pcc, '?monitor=1');
  ok('司会がもういない部屋は、開いても映らない', !(await a4.waitForTimeout(1500)) && await a4.evaluate(() => !App.MonitorPair._room), r3);
  console.log(ng ? `NG ${ng}` : 'all ok');
  await b.close(); process.exit(ng ? 1 : 0);
})();
