// 手元用（ci.sh には入れていない）: モニターの重さを形式・場面ごとに測る
//   司会者のページで1問を進め、場面ごとの status と参加者を、CPU を4倍遅くしたモニターのページに写す
//   場面ごとに: 届いてからの処理（JS・見た目・配置）と、その後1.5秒のコマ数（60が満点）・引っかかり（50ms以上止まったコマ）
//   最後に、時間を多く使った関数の上位を出す
//   使い方: node dev/tests/perf_monitor.js（T=何倍遅く、ONLY=choice など）
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const T = Number(process.env.T || 4);
const NP = 8;
const SETS = {
  choice: { config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: [0] }, { type: 'choice', q: '次', c: ['a', 'b', 'c', 'd'], correct: [1] }] },
  buzz: { config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: '日本でいちばん長い川は？', correct: ['信濃川'] }, { type: 'free_oral', q: '次', correct: ['x'] }] },
  assoc: { config: { mode: 'buzz' }, questions: [{ type: 'assoc_oral', q: '', c: ['笹', '上野動物園', '白と黒'], correct: ['パンダ'] }, { type: 'free_oral', q: '次', correct: ['x'] }] },
  sort: { config: { mode: 'normal' }, questions: [{ type: 'sort', q: '小さい順に', c: ['1', '2', '3', '4'], correct: [0, 1, 2, 3] }, { type: 'sort', q: '次', c: ['a', 'b'], correct: [0, 1] }] },
  multi: { config: { mode: 'turn' }, questions: [{ type: 'multi_oral', q: '東北地方の県をすべて', c: ['青森', '岩手', '宮城', '秋田', '山形', '福島'], correct: ['青森', '岩手', '宮城', '秋田', '山形', '福島'] }, { type: 'free_oral', q: '次', correct: ['x'] }] },
  panel: { config: { mode: 'nominate' }, questions: [{ type: 'multi_oral', q: 'パネル', panel: true, panelStyle: 'board', panelQ: true, panels: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => ({ label: String(i), answer: '答' + i, q: '問題' + i })), c: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => '答' + i), correct: [1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => '答' + i) }] },
  written: { config: { mode: 'normal' }, questions: [{ type: 'free_written', q: '富士山の高さは？', correct: ['3,776m'] }, { type: 'free_written', q: '次', correct: ['x'] }] },
  dobon: { config: { mode: 'turn' }, questions: [{ type: 'choice', mode: 'dobon', q: '東京23区にある区は？', c: ['新宿区', '渋谷区', '横浜区', '港区', '目黒区', '大宮区', '品川区', '中野区'], correct: [2, 5] }, { type: 'choice', q: '次', c: ['a', 'b'], correct: [0] }] },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctxOf = async (w, h) => { const ctx = await b.newContext({ viewport: { width: w, height: h } }); await ctx.addInitScript({ path: FAKEFB }); await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); return ctx; };
  const hctx = await ctxOf(1280, 800);
  const h = await hctx.newPage(); h.on('pageerror', e => console.log('host error:', e.message.slice(0, 140)));
  await h.goto(APP); await h.waitForTimeout(900);
  const png = await h.evaluate(() => { const c = document.createElement('canvas'); c.width = 600; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 300); x.lineWidth = 6; for (let i = 0; i < 60; i++) { x.beginPath(); x.moveTo(Math.random() * 600, Math.random() * 300); x.lineTo(Math.random() * 600, Math.random() * 300); x.stroke(); } return c.toDataURL('image/png'); });
  const mctx = await ctxOf(1280, 720);
  const prof = {}; const add = (k, v) => { prof[k] = (prof[k] || 0) + v; };
  const summary = [];
  for (const [name, set] of Object.entries(SETS)) {
    if (process.env.ONLY && !process.env.ONLY.split(',').includes(name)) continue;
    await h.evaluate((set) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: set.config, questions: set.questions }); }, set);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    for (let i = 0; i < NP; i++) await h.evaluate(([room, i]) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: '参加者' + i, periodScore: 0, isAlive: true, joinedAt: i }), [room, i]);
    await h.waitForTimeout(500);
    const dump = (sub) => h.evaluate(([room, sub]) => new Promise(r => window.__fakeDb.ref(`rooms/${room}${sub}`).once('value', s => r(s.val()))), [room, sub]);
    // モニター
    const m = await mctx.newPage(); m.on('pageerror', e => console.log('monitor error:', e.message.slice(0, 140)));
    const cdp = await mctx.newCDPSession(m);
    await cdp.send('Performance.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: T });
    await m.goto(`${APP}?vcode=${room}`); await m.waitForTimeout(600);
    await m.evaluate((d) => window.__fakeDb.ref(`rooms/${d.room}`).set(d.v), { room, v: await dump('') });
    await m.evaluate((r) => window.App.Viewer.connect(r), room); await m.waitForTimeout(1500);
    await m.evaluate(() => { window.__fr = []; const loop = (t) => { window.__fr.push(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
    const met = async () => { const { metrics } = await cdp.send('Performance.getMetrics'); const o = {}; metrics.forEach(x => { o[x.name] = x.value; }); return o; };
    const lines = []; let worst = { fps: 99, label: '' }; let totalTask = 0;
    let prevStep = null;
    for (let k = 0; k < 9; k++) {
      // 司会者で1つ進める（答える段では先に全員が答える）
      const sid = await h.evaluate(() => window.App.Studio.currentStepId);
      if (sid === 2) {
        const mode = set.config.mode;
        if (mode === 'buzz') await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ buzzTime: Date.now(), buzzPressAt: Date.now() }), room);
        else for (let i = 0; i < NP; i++) await h.evaluate(([room, i, a]) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).update({ lastAnswer: a, answerTime: Date.now() + i, answerPressAt: Date.now() + i }), [room, i, name === 'written' ? png : name === 'sort' ? 'ABCD' : i % 4]);
        await h.waitForTimeout(400);
      }
      await h.evaluate(() => document.getElementById('console-btn-phase-main').click());
      await h.waitForTimeout(700);
      const st = await dump('/status'); const pl = await dump('/players');
      if (!st) break;
      const label = `${st.step}${st.qIndex ? '(' + st.qIndex + '問目)' : ''}`;
      if (label === prevStep) continue;
      prevStep = label;
      const a = await met();
      await m.evaluate(() => { window.__fr = []; });
      await m.evaluate((d) => { window.__fakeDb.ref(`rooms/${d.room}/players`).set(d.pl); window.__fakeDb.ref(`rooms/${d.room}/status`).set(d.st); }, { room, st, pl });
      await m.waitForTimeout(1500);
      const c = await met();
      const fr = await m.evaluate(() => window.__fr.slice());
      const gaps = fr.slice(1).map((t, i) => t - fr[i]);
      const fps = Math.round(fr.length / 1.5);
      const jank = gaps.filter(g => g > 50).length;
      const maxGap = Math.round(Math.max(0, ...gaps));
      const task = Math.round((c.TaskDuration - a.TaskDuration) * 1000);
      totalTask += task;
      lines.push(`  ${label.padEnd(22)} 処理 ${String(task).padStart(4)}ms（JS ${Math.round((c.ScriptDuration - a.ScriptDuration) * 1000)}・見た目 ${Math.round((c.RecalcStyleDuration - a.RecalcStyleDuration) * 1000)}・配置 ${Math.round((c.LayoutDuration - a.LayoutDuration) * 1000)}） コマ ${fps}/秒 引っかかり ${jank}回 最大 ${maxGap}ms`);
      if (fps < worst.fps) worst = { fps, label };
      if (st.step === 'final' || st.step === 'host_ended') break;
    }
    const { profile } = await cdp.send('Profiler.stop');
    // 自分の中で使った時間（子を除く）を関数ごとに足す
    const dt = profile.timeDeltas; const self = {};
    profile.samples.forEach((id, i) => { self[id] = (self[id] || 0) + (dt[i] || 0); });
    profile.nodes.forEach(n => { const us = self[n.id] || 0; if (!us) return; const f = n.callFrame; const file = (f.url || '').split('/').pop().split('?')[0]; const k = file ? `${f.functionName || '(無名)'} ${file}:${f.lineNumber + 1}` : `(${f.functionName || 'program'})`; add(k, us / 1000); });
    console.log(`== ${name} ==`); lines.forEach(l => console.log(l));
    summary.push(`${name}: 処理の合計 ${totalTask}ms・いちばん少ないコマ ${worst.fps}/秒（${worst.label}）`);
    await m.close();
  }
  console.log('== まとめ =='); summary.forEach(s => console.log('  ' + s));
  console.log('== 時間を多く使った所（上位20、CPU を遅くした分を含む）==');
  Object.entries(prof).filter(([k]) => !/^\((idle|program|garbage collector)\)$/.test(k)).sort((a, c) => c[1] - a[1]).slice(0, 20).forEach(([k, v]) => console.log(`  ${String(Math.round(v)).padStart(6)}ms  ${k}`));
  console.log(`  （GC ${Math.round(prof['(garbage collector)'] || 0)}ms・program ${Math.round(prof['(program)'] || 0)}ms）`);
  await b.close();
})();
