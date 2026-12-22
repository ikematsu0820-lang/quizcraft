// 手元用（ci.sh には入れていない）: 重さを測る。直す前と後で同じように流して、数字を見比べる
//   CPU を4倍遅くして（スマホ相当）、次の処理にかかった時間（JS・見た目の計算・配置）を出す
//   1) 読み込み: 司会（全部）・解答者（?room=）・モニター（?vcode=）
//   2) 司会: 参加者が1人ずつ答える時（択一・手書き）、判定（順位の表示あり）
//   3) 解答者: スマホにモニターを映す時（上に入るモニターの読み込みと、答え1件ごと）
//   使い方: node dev/tests/perf_measure.js（NP=人数、T=何倍遅く）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const THROTTLE = Number(process.env.T || 4);
const NP = Number(process.env.NP || 8); // 部屋の定員は8人
const out = [];
const log = (s) => { console.log(s); out.push(s); };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const mk = async (url, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('page error:', e.message.slice(0, 160)));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Performance.enable');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    const t0 = Date.now();
    await p.goto(url, { waitUntil: 'load' });
    p.__cdp = cdp; p.__load = Date.now() - t0;
    return p;
  };
  const metrics = async (p) => { const { metrics } = await p.__cdp.send('Performance.getMetrics'); const m = {}; metrics.forEach(x => { m[x.name] = x.value; }); return m; };
  const ms = (a, c, k) => Math.round((c[k] - a[k]) * 1000);
  const phase = async (p, label, fn, wait = 600, quiet = false) => {
    const a = await metrics(p); await fn(); await p.waitForTimeout(wait); const c = await metrics(p);
    const d = { task: ms(a, c, 'TaskDuration'), script: ms(a, c, 'ScriptDuration'), style: ms(a, c, 'RecalcStyleDuration'), layout: ms(a, c, 'LayoutDuration') };
    if (!quiet) log(`  ${label}: 合計 ${d.task}ms（JS ${d.script}・見た目 ${d.style}・配置 ${d.layout}）`);
    return d;
  };
  const avg = (a) => Math.round(a.reduce((s, x) => s + x, 0) / Math.max(1, a.length));
  const dumpRoom = (p, room) => p.evaluate((room) => new Promise(r => window.__fakeDb.ref(`rooms/${room}`).once('value', s => r(s.val()))), room);

  // ---------- 1) 読み込み ----------
  log(`== 読み込み（CPU ${THROTTLE}倍遅く）==`);
  for (const [name, q, w, h] of [['司会（全部）', '', 1280, 800], ['解答者（?room=）', '?room=ZZZZ', 390, 844], ['モニター（?vcode=）', '?vcode=ZZZZ', 1280, 720]]) {
    const p = await mk(APP + q, w, h); await p.waitForTimeout(1500);
    const m = await metrics(p);
    log(`  ${name}: 開くまで ${p.__load}ms・JS ${Math.round(m.ScriptDuration * 1000)}ms・見た目 ${Math.round(m.RecalcStyleDuration * 1000)}ms`);
    await p.context().close();
  }

  // ---------- 2) 司会 ----------
  const hostRun = async (title, set, answerOf, extra) => {
    log(`== 司会: ${title}（参加者${NP}人）==`);
    const h = await mk(APP, 1280, 800); await h.waitForTimeout(1200);
    await h.evaluate((set) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: set.config, questions: set.questions }); }, set);
    await h.waitForTimeout(1500);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await phase(h, `${NP}人が入る`, async () => { for (let i = 0; i < NP; i++) await h.evaluate(([room, i]) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: '参加者' + i, periodScore: 0, isAlive: true, joinedAt: i }), [room, i]); });
    for (let i = 0; i < 4 && (await h.evaluate(() => window.App.Studio.currentStepId)) !== 2; i++) await h.evaluate(() => document.getElementById('console-btn-phase-main').click()), await h.waitForTimeout(900);
    const ans = await answerOf(h);
    const per = [];
    for (let i = 0; i < NP; i++) {
      const d = await phase(h, '', () => h.evaluate(([room, i, a]) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).update({ lastAnswer: typeof a === 'object' ? a[i % a.length] : a, answerTime: Date.now(), answerPressAt: Date.now() }), [room, i, ans]), 200, true);
      per.push(d.task);
    }
    log(`  答え1件ごと: 平均 ${avg(per)}ms（最初 ${per[0]}ms・最後 ${per[per.length - 1]}ms）`);
    if (extra) await extra(h, room);
    await phase(h, '何もしない3秒', async () => {}, 3000);
    const v = await dumpRoom(h, room);
    await h.context().close();
    return { room, v };
  };
  const choiceSet = (cfg) => ({ config: Object.assign({ mode: 'normal' }, cfg), questions: [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: [0] }, { type: 'choice', q: '2問目', c: ['a', 'b', 'c', 'd'], correct: [1] }] });
  // 択一（順位を解答者に見せる設定）— 正解の発表で全員の点が変わる
  const r1 = await hostRun('択一・順位の表示あり', choiceSet({ playerScoreView: 'score_rank' }), async () => [0, 1, 2, 3], async (h) => {
    await phase(h, '締め切り→正解の発表（全員の点が変わる）', async () => { for (let k = 0; k < 2; k++) { await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(700); } }, 1200);
  });
  // 手書き（一斉）— 1人を選んで大きく見ている間に、ほかの人の答えが届く
  const pngOf = (h) => h.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 300); x.lineWidth = 6; for (let i = 0; i < 60; i++) { x.beginPath(); x.moveTo(Math.random() * 600, Math.random() * 300); x.lineTo(Math.random() * 600, Math.random() * 300); x.stroke(); } return c.toDataURL('image/png'); });
  await hostRun('手書き', { config: { mode: 'normal' }, questions: [{ type: 'free_written', q: '富士山の高さは？', correct: ['3,776m'] }, { type: 'free_written', q: '2問目', correct: ['x'] }] }, async (h) => { const a = await pngOf(h); log(`  手書き1枚 ${Math.round(a.length / 1024)}KB`); return a; }, async (h, room) => {
    await h.evaluate(() => { const r = document.querySelector('#console-player-horizontal-list .desk-row'); if (r) r.click(); });
    await h.waitForTimeout(400);
    const per = [];
    for (let i = 0; i < 5; i++) per.push((await phase(h, '', () => h.evaluate(([room, i]) => window.__fakeDb.ref(`rooms/${room}/players/p${i}/answerTime`).set(Date.now() + i), [room, i]), 200, true)).task);
    log(`  1人を大きく見ている間の、ほかの人の書き込み1件ごと: 平均 ${avg(per)}ms`);
  });

  // ---------- 3) 解答者にモニターを映す ----------
  log('== 解答者（スマホ）: モニターを上に映す ==');
  const { room, v } = r1;
  // 効果音・BGM の入った問題（モニターはふつう読み込む。スマホの上のモニターは鳴らさない）
  const wav = (n) => 'data:audio/wav;base64,' + Buffer.alloc(n, 1).toString('base64');
  v.images = [wav(400 * 1024), wav(120 * 1024), wav(120 * 1024)];
  (Array.isArray(v.questions) ? v.questions : Object.values(v.questions)).forEach(q => { q.design = Object.assign({}, q.design, { bgmThinking: '@img:0', seQNum: '@img:1', seResult: '@img:2' }); });
  v.status = Object.assign({}, v.status, { playerMonitor: true, playMode: 'phone' });
  // 定員（8人）なので、1人抜いて「あなた」が入れるようにする
  if (v.players) delete v.players['p' + (NP - 1)];
  const pl = await mk(`${APP}?room=${room}`, 390, 844); await pl.waitForTimeout(800);
  const loadRoom = (f) => f.evaluate((d) => window.__fakeDb.ref(`rooms/${d.room}`).set(d.v), { room, v });
  await loadRoom(pl);
  await phase(pl, '入る〜モニターが映るまで', async () => {
    await pl.evaluate((r) => { document.getElementById('room-code-input').value = r; document.getElementById('player-name-input').value = 'あなた'; document.getElementById('join-room-btn').click(); }, room);
    await pl.waitForTimeout(1500);
    // 上のモニター（別のページ）にも同じ部屋の中身を入れる（試験用の仮のデータベースはページごと）
    const fr = pl.frames().find(f => /vcode=/.test(f.url()));
    if (fr) { await loadRoom(fr); } else log('  （モニターが入らなかった）');
  }, 3500);
  const fr = pl.frames().find(f => /vcode=/.test(f.url()));
  if (fr) {
    const info = await fr.evaluate(() => ({ audio: Object.keys((window.App.Viewer && window.App.Viewer._seCache) || {}).length + Object.keys((window.App.Viewer && window.App.Viewer._bgmCache) || {}).length, heap: Math.round(performance.memory.usedJSHeapSize / 1e6) }));
    log(`  上のモニター: 読み込んだ音 ${info.audio}個・メモリ ${info.heap}MB`);
  }
  const per = [];
  for (let i = 0; i < 10; i++) per.push((await phase(pl, '', () => Promise.all([pl, fr].filter(Boolean).map(f => f.evaluate(([room, i]) => window.__fakeDb.ref(`rooms/${room}/players/p${i}/periodScore`).set(i + 1), [room, i]))), 250, true)).task);
  log(`  ほかの人の点が変わる1件ごと（スマホ全体）: 平均 ${avg(per)}ms`);
  await phase(pl, '何もしない3秒', async () => {}, 3000);
  await b.close();
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', 'perf.txt'), out.join('\n') + '\n');
})();
