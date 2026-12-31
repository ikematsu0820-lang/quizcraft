// 確認用: 競馬の板（モニターの発表）で、長い候補の名前が「…」で切れない（2026-12-31 持ち主「3つとも直して」— ダービーで「サンドウィッ…」「明石家…」）
//   横に7割まで詰め、もっと長い名前は言葉の切れ目で2行。1920×1080 と 1280×800、写真つき・解答者の多い時も。めくる途中の絵も同じ
//   出力: 全部よければ「keiba names all ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || 'x'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const REAL = ['サンドウィッチマン', '明石家さんま', '川島明', '安住紳一郎', '浜田雅功', '櫻井翔', '内村光良', '水卜麻美', '上田晋也'];
const LONG = ['マツコ・デラックス', 'グレートブリテン及び北アイルランド連合王国', 'レオナルド・ダ・ヴィンチ', 'ケンタッキーフライドチキン', 'さまぁ〜ず三村マサカズ', 'A', 'ドトールコーヒーショップ', 'スターバックスコーヒー', '日本国憲法が施行された日'];
const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="#567"/></svg>');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  let ng = 0;
  for (const [w, h] of [[1920, 1080], [1280, 800]]) for (const [n, names, img, order, ppl] of [['real', REAL, false, 'ABCDEFGHI', 6], ['real2', REAL, false, 'CDEBAFGHI', 2], ['long', LONG, false, 'BADCEFGHI', 8], ['pic', REAL, true, 'ABCDEFGHI', 3]]) {
    await m.setViewportSize({ width: w, height: h });
    const bad = await m.evaluate(async ([names, img, order, ppl, PIC, qi]) => {
      const d = {}; App.Themes.apply(d, 'classic');
      const q = { type: 'sort', rp: 'bet', bets: ['tan', 'fuku', 'umaren', 'tri'], q: '今年いちばん多く司会をしたのは？', c: names, correct: order, cImg: img ? names.map(() => PIC) : null, design: d };
      const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'normal' }; V.questions = Array.from({ length: 9 }, () => q); V.roomId = 'R';
      V._players = Object.fromEntries(Array.from({ length: ppl }, (_, i) => ['p' + i, { name: '参加者' + (i + 1), isAlive: true, lastAnswer: 'ABC', rpBet: 'tri' }]));
      V.render({ step: 'standby', qIndex: qi }); V.render({ step: 'reveal_correct', qIndex: qi });
      await new Promise(f => setTimeout(f, 2600));
      const out = [];
      const rows = [...document.querySelectorAll('.kb-row')];
      if (rows.length !== 9) out.push(`行 ${rows.length}`);
      rows.forEach(r => {
        const n = r.querySelector('.kb-face b'); if (!n) { out.push('めくれない'); return; }
        const rr = r.getBoundingClientRect(), t = n.textContent;
        const g = document.createRange(); g.selectNodeContents(n);
        const x = g.getBoundingClientRect();
        if (!x.width || x.right > rr.right + 0.5 || x.left < rr.left || x.top < rr.top - 1 || x.bottom > rr.bottom + 1) out.push(`はみ出す ${t}`);
        const cs = getComputedStyle(n);
        if (cs.overflowX !== 'visible' && n.scrollWidth > n.clientWidth + 1) out.push(`切れる ${t}`);
        const sx = n.getBoundingClientRect().width / Math.max(1, n.offsetWidth);
        if (sx < 0.69) out.push(`詰めすぎ ${t} ${sx.toFixed(2)}`);
        if ([...n.children].some(s => [...s.textContent].length < 2)) out.push(`1字だけの行 ${t}`);
      });
      // プレビューの「文字切れ」の判定（monitor_stage.js scan）にも引っかからない — 切れていないのに赤い印が出ていた
      const sc = App.MonitorStage.scan({ _ms: { frame: { contentWindow: window } } });
      if (sc.length) out.push(`文字切れの印 ${sc.join(',')}`);
      return out;
    }, [names, img, order, ppl, PIC, ['real', 'real2', 'long', 'pic'].indexOf(n)]);
    if (process.env.SHOTDIR) await m.screenshot({ path: `${OUT}/${n}-${w}.png` });
    if (bad.length) { ng++; console.log(`NG ${n} ${w} ${bad.join(' / ')}`); }
  }
  console.log(ng ? `keiba names NG ${ng}` : 'keiba names all ok');
  await b.close();
})();
