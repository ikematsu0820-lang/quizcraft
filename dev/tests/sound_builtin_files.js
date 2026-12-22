// 確認用。node dev/tests/sound_builtin_files.js で動かし、写真は dev/tests/out/ に出る
// 最初からある音に足した録音風の5つ（チャイム・電気ベル・電気ブザー・メトロノーム・長いブザー）が一覧に出て、鳴らしても止まらないか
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
  const names = ['chime', 'bell', 'buzzer', 'kachi', 'longbuzz'];
  // 一覧
  await p.evaluate(() => window.App.SoundLibrary.openSheet('seBuzz', 'std')); await p.waitForTimeout(400);
  await p.screenshot({ path: OUT + '/sbf-1.png' });
  const listed = await p.evaluate(() => [...document.querySelectorAll('#snd-sheet .snd-opt-name')].map(e => e.textContent.trim()));
  const want = ['チャイム', '電気ベル', '電気ブザー', 'メトロノーム', '長いブザー'];
  console.log('listed', want.every(w => listed.includes(w)), listed.slice(0, 6).join('/'));
  // 読み込みと再生
  await p.evaluate(() => { window.App.Sfx.unlock(); });
  await p.waitForFunction(n => n.every(k => window.App.Sfx._bufs[k]), names, { timeout: 8000 }).catch(() => {});
  const loaded = await p.evaluate(n => n.map(k => k + ':' + (window.App.Sfx._bufs[k] ? window.App.Sfx._bufs[k].duration.toFixed(2) : 'none')), names);
  console.log('loaded', loaded.join(' '));
  for (const k of names) { await p.evaluate(k => window.App.Sfx.play(k, { vol: 1 }), k); await p.waitForTimeout(100); }
  // 聞くボタン（@b:chime）
  await p.evaluate(() => { const i = [...document.querySelectorAll('#snd-sheet .snd-opt')].findIndex(o => o.textContent.includes('チャイム')); document.querySelectorAll('#snd-sheet .snd-opt')[i].querySelector('.snd-play').click(); });
  await p.waitForTimeout(300);
  console.log('errors', errs);
  await b.close(); srv.close();
  process.exit(errs || !loaded.every(s => !s.endsWith('none')) || !want.every(w => listed.includes(w)) ? 1 : 0);
})();
