// 見張り: 並べ替え・順位予想の司会者の正解の欄に、解答者と同じ記号（A・B・C…）が順位の横に出る（2026-12-30 持ち主「横に選択肢ないと、順番ピンとこない」）
//   ヒット＆ブローの予想は記号（E A C D）で届くので、正解の欄でも記号と項目が対になっていないと見比べられない
//   SHOTDIR を付けると司会者の画面を 390×844・1280×800 で撮る
const path = require('path'); const fs = require('fs');
const SHOTDIR = process.env.SHOTDIR || '';
const OUT = path.join(__dirname, 'out', SHOTDIR); if (SHOTDIR) fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const GEM = ['Hydrogen', 'Opus', 'Neon', 'Fable', 'Argon', 'Astra', 'Helium', 'Sol'];
const CASES = {
  hb: { conf: { mode: 'normal', rpHbTurn: 'turn' }, qs: [{ type: 'sort', rp: 'hb', q: 'Geminiの古い順', c: GEM, correct: 'EACG', rpCount: 4 }] },
  sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '古い順に', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }] },
  keiba: { conf: { mode: 'normal' }, qs: [{ type: 'sort', rp: 'bet', bets: ['tri'], q: '2026年ダービーの着順', c: ['ロブチェン', 'クロワデュノール', 'マスカレードボール', 'ミュージアムマイル', 'エリキング', 'ジョバンニ', 'ファウストラーゼン'], correct: 'BCAEDGF' }] },
};
// 答える順番（第1問の前の司会者の画面）: ヒット＆ブローの「順番」と、多答の「順番」（答える順番を決める）
const PRE = {
  hbpre: CASES.hb,
  turnpre: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', q: '日本の世界遺産', c: ['知床', '白神山地', '屋久島', '小笠原諸島'], correct: ['知床', '白神山地', '屋久島', '小笠原諸島'] }] },
};
const SEL = { host: '.tr-f-host' };
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  for (const kind of Object.keys(CASES)) {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, CASES[kind]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    for (let i = 0; i < 2; i++) { await p.evaluate(() => document.querySelector('#trial-ov .tr-b')?.click()); await p.waitForTimeout(2200); }
    if (kind === 'hb') await p.waitForTimeout(3000); // 仮の参加者が1回予想する（記号で届く）
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL.host, w, h]);
      await p.waitForTimeout(900);
      const fr = p.frames().find(f => /testHost=/.test(f.url()));
      // 正解の欄をスクロールして見せる
      await fr.evaluate(() => { const c = document.querySelector('#host-control-view .hc-choices'); if (c) c.scrollIntoView({ block: 'start' }); });
      await p.waitForTimeout(200);
      if (SHOTDIR) await p.screenshot({ path: `${OUT}/sk-${kind}-${w}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
      if (w === 390) out.push(kind + '=' + await fr.evaluate(() => [...document.querySelectorAll('#host-control-view .hc-choice')].map(r => [...r.children].map(x => x.textContent.trim()).filter(Boolean).slice(0, 2).join(' ')).join('/')));
    }
    await ctx.close();
  }
  for (const kind of SHOTDIR ? Object.keys(PRE) : []) {
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate((cs) => { Math.random = () => 0.3; window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, PRE[kind]);
    await p.waitForTimeout(3500);
    await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important}' });
    for (const [w, h] of [[390, 844], [1280, 800]]) {
      await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL.host, w, h]);
      await p.waitForTimeout(900);
      await p.screenshot({ path: `${OUT}/sk-${kind}-${w}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
    }
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
