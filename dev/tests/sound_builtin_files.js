// 確認用。node dev/tests/sound_builtin_files.js で動かし、写真は dev/tests/out/ に出る
// 最初からある音に足した録音風の5つ（ピン・ポーン・電気ベル・電気ブザー・メトロノーム・長いブザー）が一覧に出て、鳴らしても止まらないか。早押し・正解・不正解・残りわずか・時間切れの最初の音がこの5つか
// 2026-12-25: 最初からある音はこの5つだけ（前の合成の音は一覧に出ない）。ほかの場面の最初の音はなし。前の値（@b:wrong など）は道具の音かなしに読み替える
// 2026-12-28: 第○問の最初の音にジャラーン（jaran）を足した。セットで「なし」にすると鳴らない
const path = require('path'); const fs = require('fs'); const http = require('http');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.resolve(__dirname, '../..');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
(async () => {
  // 音のファイルは fetch で読むので、file:// ではなく小さなサーバーから開く
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0);
  const APP = `http://127.0.0.1:${srv.address().port}/index.html`;
  const b = await chromium.launch(Object.assign({ args: ['--autoplay-policy=no-user-gesture-required'] }, fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}));
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  let errs = 0;
  p.on('pageerror', e => { errs++; console.log('ERR', e.message); });
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const names = ['chime', 'bell', 'buzzer', 'kachi', 'longbuzz', 'jaran'];
  // 一覧
  await p.evaluate(() => window.App.SoundLibrary.openSheet('seBuzz', 'set', { sndOwn: 1 })); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/sbf-1.png' });
  const listed = await p.evaluate(() => [...document.querySelectorAll('#snd-sheet .snd-opt-name')].map(e => e.textContent.trim()));
  const want = ['ピン・ポーン', '電気ベル', '電気ブザー', 'メトロノーム', '長いブザー', 'ジャラーン'];
  const gone = ['ピンポン', 'ピンポンピンポン', 'ブブー', 'めくる', 'ピッ', 'ブー', 'ドラムロール', 'ファンファーレ', 'クリック'];
  const onlyFive = !gone.some(g => listed.includes(g));
  console.log('listed', want.every(w => listed.includes(w)), 'onlyFive', onlyFive, listed.join('/'));
  // 読み込みと再生
  await p.evaluate(() => { window.App.Sfx.unlock(); });
  await p.waitForFunction(n => n.every(k => window.App.Sfx._bufs[k]), names, { timeout: 8000 }).catch(() => {});
  const loaded = await p.evaluate(n => n.map(k => k + ':' + (window.App.Sfx._bufs[k] ? window.App.Sfx._bufs[k].duration.toFixed(2) : 'none')), names);
  console.log('loaded', loaded.join(' '));
  for (const k of names) { await p.evaluate(k => window.App.Sfx.play(k, { vol: 1 }), k); await p.waitForTimeout(100); }
  // 聞くボタン（@b:chime）
  await p.evaluate(() => { const i = [...document.querySelectorAll('#snd-sheet .snd-opt')].findIndex(o => o.textContent.includes('ピン・ポーン')); document.querySelectorAll('#snd-sheet .snd-opt')[i].querySelector('.snd-play').click(); });
  await p.waitForTimeout(300);
  // 場面の最初の音（標準を選んでいない時）が道具の音になっているか（2026-12-25）
  const defs = await p.evaluate(() => ['seBuzz', 'seCorrect', 'seWrong', 'seTick', 'seTimeUp', 'seQNum'].map(k => window.App.Sound.defValue(k)).join(','));
  const defOk = defs === '@b:chime,@b:bell,@b:buzzer,@b:kachi,@b:longbuzz,@b:jaran';
  console.log('defaults', defOk, defs);
  const others = await p.evaluate(() => ['seButton', 'seFlip', 'seDrumroll', 'seFanfare', 'seResult'].map(k => window.App.Sound.defValue(k)).join(','));
  const othersOk = others.split(',').every(v => v === '@none');
  console.log('others', othersOk, others);
  const old = await p.evaluate(() => { const S = window.App.Sound; const d = { seBuzz: '@b:buzz', seCorrect: '@b:correct', seWrong: '@b:wrong', seTick: '@b:tick', seTimeUp: '@b:timeup', seFanfare: '@b:fanfare', seButton: '@b:click', timerTickSound: true };
    return ['seBuzz', 'seCorrect', 'seWrong', 'seTick', 'seTimeUp', 'seFanfare', 'seButton'].map(k => S.resolve(d, k).v).join(','); });
  const oldOk = old === '@b:chime,@b:bell,@b:buzzer,@b:kachi,@b:longbuzz,@none,@none';
  console.log('old values', oldOk, old);
  const synthOff = await p.evaluate(() => ['buzz', 'drumroll', 'click'].every(n => window.App.Sfx.play(n, { vol: 1 }) === false));
  console.log('synth off', synthOff);
  console.log('errors', errs);
  await b.close(); srv.close();
  process.exit(errs || !defOk || !onlyFive || !othersOk || !oldOk || !synthOff || !loaded.every(s => !s.endsWith('none')) || !want.every(w => listed.includes(w)) ? 1 : 0);
})();
