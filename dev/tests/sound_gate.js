// 確認用: モニターの音が、ブラウザに止められても黙って消えない（2026-12-31 持ち主「音ならない」）
//   1. 音の出口は qc_sfx.js だけ（ほかのファイルが直接 play や AudioContext を使ったら落ちる）
//   2. 一度も押していないモニター: 最初の音より前（待合室）から「音を出す」が一番上に見えている（ほかの物の下に隠れていたら落ちる）。押すと消え、ためた音は鳴らず、出題中の音は続きから
//   3. 場面の表（App.Sound.SCENES）でモニターに印のある場面を、全部、最初からある音か上げた音で鳴らす。場面を足した時は DRIVE に足す（無いと落ちる）
//   4. 司会者の PC の小さなモニターは、ほかに音の出るモニターが無い時だけ鳴る。スマホのみ・効果音オフでは鳴らない
//   画面の中で動かす命令は「押した」扱いにならないように CDP の Runtime.evaluate で送る（page.evaluate は押した扱いになる）
const path = require('path'); const fs = require('fs'); const http = require('http');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.resolve(__dirname, '../..');
const bad = []; const check = (name, ok, x) => { console.log(ok ? 'ok' : 'NG', name, x === undefined ? '' : x); if (!ok) bad.push(name); };

// ---- 1. 出口は1つ
const OUTSIDE = /\.play\(\)|AudioContext|createBufferSource|createOscillator/;
const leak = [];
fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && f !== 'qc_sfx.js').forEach(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').forEach((l, i) => {
  if (OUTSIDE.test(l.replace(/\/\/.*$/, '')) && !/^\s*\*/.test(l) && !(f === 'host_core.js' && /AudioContext = undefined/.test(l))) leak.push(`${f}:${i + 1}`);
}));
check('音の出口は qc_sfx.js だけ', !leak.length, leak.join(' '));

const wav = (sec) => { const n = Math.round(8000 * sec), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / 3)), 44 + i * 2); return 'data:audio/wav;base64,' + b.toString('base64'); };
const SE = wav(0.3), BGM = wav(3);
const DES = { sndOwn: 1, timerTickSound: true, bgmThinking: BGM, seFlip: SE, seResult: SE, seDrumroll: SE, seFanfare: SE };
const Q = [{ type: 'free_oral', q: '問い', correct: ['答え'], design: DES }, { type: 'free_written', q: '問い2', correct: ['100'], design: DES }];
const ROOM = { host: 'local', status: { step: 'standby', qIndex: 0 }, config: { mode: 'buzz', periodTitle: '音の試験' }, questions: Q, players: { a: { name: 'たろう', isAlive: true, periodScore: 1 }, b: { name: 'はなこ', isAlive: true, periodScore: 2 } } };
// 場面 → その場面にする status（前の状態, 後の状態）
const base = { step: 'question', qIndex: 0 };
const DRIVE = {
  seQNum: [{ step: 'standby', qIndex: 0 }, { step: 'reveal_q_num', qIndex: 0 }],
  bgmThinking: [{ step: 'standby', qIndex: 0 }, base],
  seBuzz: [base, { ...base, currentAnswerer: 'a', currentAnswererName: 'たろう' }],
  seFlip: [base, { step: 'reveal_player', qIndex: 1 }],
  seCorrect: [base, { ...base, judgeCue: { ok: true, name: 'たろう', at: 1 } }],
  seWrong: [base, { ...base, judgeCue: { ok: false, name: 'たろう', at: 2 } }],
  seTick: [base, { ...base, timer: { ms: 4, now: 1 } }],
  seTimeUp: [base, { ...base, timer: { ms: 0.2, now: 1 } }],
  seResult: [base, { step: 'reveal_player', qIndex: 1 }],
  seDrumroll: [{ step: 'final_ranking', qIndex: 0, finalTop: 2, finalReveal: 0 }, { step: 'final_ranking', qIndex: 0, finalTop: 2, finalReveal: 1 }],
  seFanfare: [{ step: 'final_ranking', qIndex: 0, finalTop: 2, finalReveal: 1 }, { step: 'final_ranking', qIndex: 0, finalTop: 2, finalReveal: 2 }],
};
(async () => {
  const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const APP = `http://127.0.0.1:${srv.address().port}/index.html`;
  const b = await chromium.launch(Object.assign({ args: ['--autoplay-policy=document-user-activation-required'] }, fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}));
  const open = async (qs, size) => {
    const ctx = await b.newContext({ viewport: size || { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.addInitScript((room) => {
      window.__fakeDb.ref('.info/connected').set(true); window.__fakeDb.ref('rooms/AAA234').set(room);
      window.__on = []; // 本当に鳴り始めた効果音（無音の1回は長さで除く）
      const st = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () { if (this.buffer && this.buffer.duration > 0.01) window.__on.push(this.context.state); return st.apply(this, arguments); };
    }, ROOM);
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|googletagmanager/, r => r.abort());
    await p.goto(APP + qs);
    const cdp = await ctx.newCDPSession(p);
    p.ev = async (expr) => { const r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, userGesture: false }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
    p.st = (s) => p.ev(`(() => { const s = ${JSON.stringify(s)}; if (s.timer) s.timer = { running: true, startAt: Date.now(), remainMs: s.timer.ms * 1000, totalMs: 10000 }; if (s.judgeCue) s.judgeCue.at = Date.now(); window.__fakeDb.ref('rooms/AAA234/status').set(s); })()`);
    p.shot = async (f) => { const r = await cdp.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${OUT}/${f}.png`, Buffer.from(r.data, 'base64')); }; // p.screenshot も押した扱いになる
    p.on2 = () => p.ev('window.__on.splice(0).length');
    p.bgm = () => p.ev('!!(App.Viewer._bgmAudio && !App.Viewer._bgmAudio.paused)');
    p.btn = () => p.ev(`(() => { const e = document.getElementById('viewer-sound'); if (!e || e.classList.contains('sh-bar-out')) return false; const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === e; })()`);
    p.row = () => p.ev(`Object.values(window.__fakeDb._get('rooms/MV-AAA234/players') || {}).map(r => r.name).join(',')`);
    await p.waitForTimeout(1600);
    return p;
  };

  // ---- 2. 押していないモニター
  let p = await open('?vcode=AAA234');
  check('待合室から「音を出す」', await p.btn());
  check('音が出ない印', await p.row() === 'off', await p.row());
  await p.shot('sound-gate-lobby');
  for (const s of [DRIVE.seQNum[1], base, DRIVE.seBuzz[1], DRIVE.seWrong[1], base]) { await p.st(s); await p.waitForTimeout(600); }
  check('止められた音はためない', (await p.on2()) === 0);
  check('出題中も「音を出す」', await p.btn());
  await p.shot('sound-gate-question');
  await p.mouse.click(640, 200); await p.waitForTimeout(700);
  check('どこを押しても消える', !(await p.btn()));
  check('押した瞬間に前の音が鳴らない', (await p.on2()) === 0);
  check('出題中の音は続きから', await p.bgm());
  check('音が出る印', await p.row() === 'on', await p.row());
  // ---- 3. 全部の場面
  const scenes = await p.ev(`JSON.stringify(App.Sound.SCENES.filter(s => s.where.includes('m')).map(s => s.key))`).then(JSON.parse);
  for (const k of scenes) {
    if (!DRIVE[k]) { check(`場面 ${k} の動かし方が DRIVE に無い`, false); continue; }
    await p.st(DRIVE[k][0]); await p.waitForTimeout(1100); await p.on2();
    await p.ev(`(() => { window.__key = []; if (!App.Sound.__w) { App.Sound.__w = 1; const o = App.Sound.play; App.Sound.play = function (d, k, x) { const r = o.call(this, d, k, x); if (r) window.__key.push(k); return r; }; } })()`);
    await p.st(DRIVE[k][1]); await p.waitForTimeout(k === 'seFlip' ? 1700 : 900);
    const n = await p.on2(), keys = await p.ev('window.__key.join(",")');
    check(`鳴る ${k}`, k === 'bgmThinking' ? await p.bgm() : n > 0 && keys.split(',').includes(k), k === 'bgmThinking' ? '' : `${n}回 ${keys}`);
  }
  // 効果音オフ: 効果音は全部止まり、出題中の音は鳴る
  let off = 0;
  for (const k of scenes.filter(x => x !== 'bgmThinking')) { await p.st({ ...DRIVE[k][0], monitorSfx: false }); await p.waitForTimeout(150); await p.st({ ...DRIVE[k][1], monitorSfx: false }); await p.waitForTimeout(500); off += await p.on2(); }
  await p.st({ ...base, monitorSfx: false }); await p.waitForTimeout(300);
  check('モニターの効果音オフ', off === 0 && await p.bgm(), off);
  await p.context().close();

  // ---- 4. 司会者の PC の小さなモニター
  p = await open('?vcode=AAA234&mute=1');
  check('小さなモニターに「音を出す」は出ない', !(await p.btn()));
  check('小さなモニターは印を書かない', (await p.row()) === '');
  await p.mouse.click(640, 200); await p.waitForTimeout(500); await p.on2();
  const buzz = async (x = {}) => { await p.st({ ...base, ...x }); await p.waitForTimeout(400); await p.on2(); await p.st({ ...DRIVE.seBuzz[1], ...x }); await p.waitForTimeout(600); return p.on2(); };
  const mon = (v) => p.ev(`window.__fakeDb.ref('rooms/MV-AAA234/players/m1').set(${v ? `{ uid: 'x', name: '${v}' }` : 'null'})`);
  check('モニターが無い: 鳴る', (await buzz()) === 1);
  await mon('off'); check('止められたモニターだけ: 鳴る', (await buzz()) === 1);
  await p.st(base); await p.waitForTimeout(500); const b1 = await p.bgm();
  await mon('on'); await p.waitForTimeout(300); const b2 = await p.bgm();
  check('音の出るモニターが開いた: 黙る', b1 && !b2 && (await buzz()) === 0, `${b1}→${b2}`);
  await mon(null); await p.waitForTimeout(300);
  check('モニターを閉じた: また鳴る', (await buzz()) === 1);
  check('スマホのみ: 鳴らない', (await buzz({ playMode: 'phone' })) === 0 && !(await p.bgm()));
  await p.context().close();
  p = await open('?vcode=AAA234&embed=1&mute=1');
  await p.mouse.click(640, 200); await p.waitForTimeout(300);
  check('解答者のスマホの上のモニター: 鳴らない', (await buzz()) === 0);
  await b.close(); srv.close();
  console.log(bad.length ? 'sound gate NG' : 'sound gate ok');
  process.exit(bad.length ? 1 : 0);
})();
