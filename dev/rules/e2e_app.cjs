// 本物の Firebase 部品（8.10.1）＋試験用データベース（決まりあり）で、司会者・解答者・モニターを別の人として動かす
//   決まりの下で最後まで遊べるか・解答者のずる（自分の点・進行）が止まるかを見る。手元用（GitHub では流さない）
//   使い方（リポジトリの一番上で python3 -m http.server 8765 を動かしておく）:
//     npm install --prefix dev/rules --no-save firebase-tools@13 firebase8@npm:firebase@8.10.1
//     cp database.rules.json dev/rules/ && cd dev/rules && MODE=buzz npx firebase emulators:exec --only database,auth --project demo-qc "node e2e_app.cjs"
//     （MODE は normal か buzz。errors: に出るのは、わざと試したずるの2つだけのはず）
const fs = require('fs');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SDK = __dirname + '/node_modules/firebase8/';
const APP = 'http://127.0.0.1:8765/index.html';
const MODE = process.env.MODE || 'normal';
const errs = [];
async function page(b, name, vp) {
  const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 800 } });
  await ctx.route(/gstatic\.com\/firebasejs\/8\.10\.1\/(firebase-[a-z]+\.js)/, (r) => { const f = r.request().url().match(/(firebase-[a-z]+\.js)/)[1]; r.fulfill({ body: fs.readFileSync(SDK + f), contentType: 'application/javascript' }); });
  await ctx.route(/\/firebase\.js\?v=/, async (r) => {
    const res = await r.fetch(); let body = await res.text();
    body = body.replace('firebase.initializeApp(firebaseConfig);', "firebase.initializeApp({ apiKey: 'fake-key', authDomain: 'localhost', projectId: 'demo-qc', databaseURL: 'http://127.0.0.1:9000?ns=demo-qc-default-rtdb' }); firebase.auth().useEmulator('http://127.0.0.1:9099'); firebase.database().useEmulator('127.0.0.1', 9000);");
    r.fulfill({ body, contentType: 'application/javascript' });
  });
  await ctx.route(/^https:\/\/[^/]*(fonts\.g|jsdelivr|googleapis\.com)/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => { errs.push(name + ' ERR ' + e.message); });
  p.on('console', m => { const t = m.text(); if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource/.test(t)) errs.push(name + ' CE ' + t.slice(0, 200)); if (/permission_denied|PERMISSION_DENIED/i.test(t)) errs.push(name + ' DENIED ' + t.slice(0, 200)); });
  await p.goto(APP); await p.waitForTimeout(2500);
  return p;
}
(async () => {
  const b = await chromium.launch();
  const h = await page(b, 'host');
  const huid = await h.evaluate(() => App.Auth.uid());
  const qs = [{ type: 'choice', q: '一番高い山', c: ['富士山', '高尾山', '筑波山'], correct: [0] }, { type: 'free_oral', q: '日本の首都', correct: ['東京'] }];
  await h.evaluate(([qs, mode]) => { window.open = () => null; App.State.currentShowId = App.Auth.uid(); App.Studio.quickStart({ title: 'T', config: { mode, normalLimit: 'unlimited' }, questions: qs }); }, [qs, MODE]);
  await h.waitForTimeout(2500);
  const room = await h.evaluate(() => App.State.currentRoomId);
  console.log('room', room, 'uid', huid, errs.join(' | ').slice(0, 800));
  if (!room) { process.exit(1); }
  const players = [];
  for (const nm of ['あか', 'あお']) {
    const p = await page(b, nm, { width: 390, height: 844 });
    await p.evaluate(([room, nm]) => { App.Ui.showView(document.getElementById('room-code-input').closest('.view')); document.getElementById('room-code-input').value = room; document.getElementById('player-name-input').value = nm; document.getElementById('join-room-btn').click(); }, [room, nm]);
    players.push(p);
  }
  await h.waitForTimeout(2500);
  const mon = await page(b, 'monitor');
  await mon.goto(APP.replace('index.html', `index.html?view=${room}`)).catch(() => {}); await mon.waitForTimeout(2000);
  const read = () => h.evaluate(async (room) => { const s = (await window.db.ref(`rooms/${room}`).once('value')).val() || {}; return { host: s.host, step: (s.status || {}).step, players: Object.values(s.players || {}).map(p => `${p.name}:${p.periodScore || 0}:${p.uid ? 'uid' : 'nouid'}:${p.lastResult || '-'}`).join(' ') }; }, room);
  const log = [`hostuid=${!!huid}`];
  log.push('joined ' + JSON.stringify(await read()));
  const next = async () => { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(1200); };
  for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s >= 2) break; await next(); }
  // 第1問（択一）: あか=正解、あお=外れ
  const pick = async (p, label) => { await p.evaluate((label) => { const b = [...document.querySelectorAll('#player-quiz-area button, .choice-btn, [data-idx]')].find(x => x.offsetParent && x.textContent.includes(label)); b && b.click(); }, label); await p.waitForTimeout(400); await p.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && /送信|決定/.test(x.textContent)); b && b.click(); }); await p.waitForTimeout(800); };
  if (MODE === 'buzz') {
    await players[0].evaluate(() => document.getElementById('player-buzz-btn')?.click()); await h.waitForTimeout(1500);
    await pick(players[0], '富士山'); await h.waitForTimeout(1500);
  } else {
    await pick(players[0], '富士山'); await pick(players[1], '筑波山');
  }
  log.push('answered ' + JSON.stringify(await read()));
  for (let i = 0; i < 3; i++) await next();
  log.push('q1 done ' + JSON.stringify(await read()));
  // 解答者がずるをしてみる（自分の点・進行）
  const cheat = await players[1].evaluate(async (room) => { const out = []; const me = Object.entries((await window.db.ref(`rooms/${room}/players`).once('value')).val() || {}).find(([k, p]) => p.uid === App.Auth.uid())[0]; for (const [path, v] of [[`players/${me}/periodScore`, 999], ['status/step', 'final_ranking']]) { try { await window.db.ref(`rooms/${room}/${path}`).set(v); out.push(path + ':通った'); } catch (e) { out.push(path + ':止まった'); } } return out.join(' '); }, room);
  log.push('cheat ' + cheat);
  errs.splice(0, errs.length, ...errs.filter(e => !/あお DENIED/.test(e))); // ずるの分は除く
  for (let i = 0; i < 8; i++) { const st = (await read()).step; if (/final|host_ended/.test(st || '')) break; await next(); }
  log.push('end ' + JSON.stringify(await read()));
  console.log(log.join('\n'));
  console.log('errors:', errs.length ? '\n' + errs.join('\n') : 'なし');
  await b.close();
})();
