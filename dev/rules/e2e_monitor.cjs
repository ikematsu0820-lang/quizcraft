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
    p.on('console', m => { if (/permission_denied/i.test(m.text())) ok('決まりで止まった', false, m.text().slice(0, 160)); });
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
  console.log(ng ? `NG ${ng}` : 'all ok');
  await b.close(); process.exit(ng ? 1 : 0);
})();
