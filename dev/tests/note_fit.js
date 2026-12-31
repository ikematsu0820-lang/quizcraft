// 確認用: モニターの正解の画面で、長い解説が問題・ヒント・選択肢・答えを押しつぶさないか（reveal.js fitNote。2026-12-31 持ち主「解説がかなり圧迫される」）
//   ・解説は残りの場所に収まるまで小さくなる（下限は舞台の高さの2.6%）。ほかの文字は解説より小さくしない
//   ・短い解説はデザインで選んだ大きさのまま（問題文がそれより小さい時は、問題文と同じ大きさまで）
//   ・下限でも入らない長さは「…」で、プレビューの「文字切れ」に出る
// http で開く（リポジトリの一番上で python3 -m http.server 8765）。MORE=1 で全部のテーマ
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const sp = (s) => s.split('').join(' ');
const NOTE = '広告の不正収益や詐欺などを目的として、低コストの労働力や自動化システムにより、多数の端末操作を大量実行する設備・組織・拠点。Webサイトやアプリ、SNSの「いいね」や表示回数、評価を人為的に水増しするために使われる。英語圏では「クリック・ファーム」とも呼ばれ、通常は低賃金・安い光熱費を利用できる国に拠点を置くことが多いが、2026年には日本での関与や世論操作への悪用が報じられ、流行語にもノミネートされた。';
const SHORT = '2026年の流行語にもノミネートされた。';
const IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#468"/></svg>');
const LQ = 'アメリカの実業家で、1976年に友人とともにガレージでコンピュータ会社を立ち上げ、携帯音楽プレーヤーやスマートフォンで世界を変えたと言われる人物は誰でしょう？';
const H2 = [sp('悪安為英益化価回関欺金圏呼広光告国詐使示自実収常織人水世正設組増大端置賃通動働日熱年費備表評不報本末目与利流力量労論'), sp('拠行語作数操多低的点用')];
const H4 = [sp('意各危記義況近決月見険語式識次者十称状正性制前相象地庁的伝踏同廃分名有用録'), sp('最上定猛'), sp('以温気高暑年'), '日'];
const C4 = ['スティーブ・ジョブズ', 'ビル・ゲイツ', 'ラリー・ペイジ', 'イーロン・マスク'];
const CASES = {
  連想2: [{ mode: 'buzz' }, { type: 'assoc_oral', q: '漢字から推測される単語は？', c: H2, correct: ['スマホ農場'] }],
  連想4: [{ mode: 'buzz' }, { type: 'assoc_oral', q: '漢字から推測される単語は？', c: H4, correct: ['酷暑日'] }],
  連想下: [{ mode: 'buzz', revealStyle: 'inline' }, { type: 'assoc_oral', q: '漢字から推測される単語は？', c: H4, correct: ['酷暑日'] }],
  一問一答: [{ mode: 'buzz' }, { type: 'free_oral', q: LQ, correct: ['スティーブ・ジョブズ'] }],
  写真: [{ mode: 'buzz' }, { type: 'free_oral', q: 'この絵の作者は？', image: IMG, correct: ['ゴッホ'] }],
  全画面: [{ mode: 'buzz', revealStyle: 'full' }, { type: 'free_oral', q: LQ, correct: ['スティーブ・ジョブズ'] }],
  カード: [{ mode: 'normal' }, { type: 'free_written', q: LQ, correct: ['スティーブ・ジョブズ'] }],
  択一: [{ mode: 'normal' }, { type: 'choice', q: LQ, c: C4, correct: [0], correctIndex: 0 }],
  択一写真: [{ mode: 'normal' }, { type: 'choice', q: 'この絵の作者は？', image: IMG, c: ['ゴッホ', 'モネ', 'ピカソ', 'ダリ'], correct: [0], correctIndex: 0 }],
  '〇✕': [{ mode: 'normal' }, { type: 'choice', ox: true, q: '富士山は日本でいちばん高い山である', c: ['〇', '✕'], correct: [0], correctIndex: 0 }],
  並べ替え: [{ mode: 'normal' }, { type: 'sort', q: '次の出来事を古い順に', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック', '沖縄の本土復帰'], correct: 'CABED' }],
};
const THEMES = process.env.MORE ? ['golden', 'classic', 'pop', 'clean', 'neon', 'plain', 'newspaper', 'school', 'retro'] : ['classic', 'newspaper', 'school'];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const page = async (w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
    await p.goto(APP); await p.waitForTimeout(800);
    await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div id="nfh" style="position:fixed;inset:0;z-index:99999"></div>'); });
    return p;
  };
  const ng = [];
  const jobs = [];
  THEMES.forEach(t => Object.keys(CASES).forEach(k => jobs.push([t, k, NOTE])));
  ['連想2', '一問一答', '択一', '並べ替え'].forEach(k => { jobs.push(['school', k, SHORT]); jobs.push(['school', k, NOTE.repeat(8)]); });
  const work = async (w, h) => {
    const p = await page(w, h);
    for (let j; (j = jobs.shift());) {
      const [t, k, note] = j;
      await p.evaluate(([t, conf, q, note]) => {
        const design = {}; App.Themes.apply(design, t);
        App.MonitorStage.show(document.getElementById('nfh'), { questions: [{ ...q, shuffle: false, commentary: note, design }], idx: 0, conf, title: '漢字連想', scene: 'answer' });
      }, [t, ...CASES[k], note]);
      await p.waitForFunction(() => document.querySelector('#nfh iframe')?.contentDocument?.querySelector('.rv-note'), null, { timeout: 15000 });
      await p.waitForTimeout(1500);
      const r = await p.evaluate(() => {
        const host = document.getElementById('nfh'), doc = host.querySelector('iframe').contentDocument, win = doc.defaultView, m = doc.getElementById('viewer-main-text');
        App.MonitorStage.settle(host); // 帯が下から出てくる途中を測らない（重い時だけ落ちていた）
        const R = doc.getElementById('viewer-content').getBoundingClientRect(), H = R.height;
        const fs = (e) => parseFloat(win.getComputedStyle(e).fontSize) / H * 100;
        const box = (e) => e.getBoundingClientRect();
        const full = !!m.querySelector(':scope > .rv-full'), note = m.querySelector('.rv-note'), band = m.querySelector('.rv-box, .rv-strip, .th-wall-band');
        const parts = full ? [] : [...m.querySelectorAll('.q-area, .choice-item, .sa-rows, .th-wall')];
        const a = box(band), photo = m.querySelector('.qimg-slot');
        const text = full ? [] : [...m.querySelectorAll('.q-area, .choice-item, .sa-t')];
        return {
          note: fs(note), dots: note.classList.contains('rv-cut'), cut: App.MonitorStage.scan(host),
          lap: Math.max(0, ...parts.map(e => { const r = box(e); return Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top); })) / H * 100,
          out: [...parts, band].some(e => { const r = box(e); return r.top < R.top - 2 || r.bottom > R.bottom + 2; }),
          small: Math.min(99, ...text.map(fs)), photo: photo && !full ? photo.clientHeight / H * 100 : null,
        };
      });
      const nm = `${t} ${k}${note === SHORT ? '（短い）' : note === NOTE ? '' : '（長すぎ）'}`;
      if (process.env.DIAG) console.log(nm, JSON.stringify(r));
      if (process.env.SHOT) await p.screenshot({ path: `${OUT}/note_fit-${t}-${k}-${note.length}.png` });
      if (r.lap > 0.3) ng.push(`${nm}: 重なり ${r.lap.toFixed(1)}`);
      if (r.out) ng.push(`${nm}: 画面の外`);
      if (r.note < 2.55) ng.push(`${nm}: 解説 ${r.note.toFixed(1)}`);
      if (r.photo !== null && r.photo < 19) ng.push(`${nm}: 写真 ${r.photo.toFixed(0)}`);
      if (note.length > 1000) { if (!r.dots || !r.cut.length) ng.push(`${nm}: 知らせが出ない`); continue; }
      if (r.cut.length || r.dots) ng.push(`${nm}: 切れ ${r.cut[0] || '…'}`);
      if (r.small < r.note - 0.05) ng.push(`${nm}: 問題や答え ${r.small.toFixed(1)} が解説 ${r.note.toFixed(1)} より小さい`);
      if (note === SHORT && k !== '択一' && Math.abs(r.note - 4.4) > 0.05) ng.push(`${nm}: 短いのに小さい ${r.note.toFixed(1)}`);
    }
  };
  await Promise.all([work(1280, 720), work(1280, 720), work(1920, 1080), work(1280, 720)]);
  { // 帯が出てくる途中（画面の下の外）で確かめても、「文字切れ」にしない
    const p = await page(1280, 720);
    await p.evaluate(([conf, q, note]) => { const design = {}; App.Themes.apply(design, 'classic'); App.MonitorStage.show(document.getElementById('nfh'), { questions: [{ ...q, commentary: note, design }], idx: 0, conf, title: 'T', scene: 'answer' }); }, [...CASES.連想2, NOTE]);
    await p.waitForFunction(() => document.querySelector('#nfh iframe')?.contentDocument?.querySelector('.rv-note'), null, { timeout: 15000 });
    await p.waitForTimeout(1500);
    const r = await p.evaluate(() => {
      const host = document.getElementById('nfh'), doc = host.querySelector('iframe').contentDocument, b = doc.querySelector('.rv-band'), H = doc.getElementById('viewer-content').clientHeight;
      b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
      b.getAnimations().forEach(a => { a.pause(); a.currentTime = 0; });
      return { below: b.getBoundingClientRect().top > H * 0.9, cut: App.MonitorStage.scan(host) };
    });
    if (!r.below || r.cut.length) ng.push(`出てくる途中: ${JSON.stringify(r)}`);
  }
  console.log(ng.length ? `NG ${ng.join(' | ')}` : 'note fit all ok');
  await b.close();
})();
