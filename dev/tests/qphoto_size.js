// 見張り: モニターの問題の写真は枠の残りいっぱい（2026-12-30 持ち主「画面に対して画像が小さい」— 前は画面の高さの32%まで）
//   1920×1080 と 1280×800（16:10 で上下に帯）で、写真の高さを舞台の高さに対する割合で測る。
//   ・題名＋写真だけ 60%以上・題名なし写真だけ 68%以上・写真＋問題文 52%以上（縦長の写真）
//   ・択一・並べ替え 38%以上で選択肢は2列・選択肢8つでも 28%以上（前と同じくらい）・〇✕ 40%以上・文字の横 60%以上
//   ・枠・写真・選択肢が舞台からはみ出さない／文字だけの問題の枠は前の大きさ（50vh）のまま
//   ・答え合わせのぼかし・拡大の入れ物は写真と同じ大きさ（拡大が写真の外に出ない）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const photo = (w, h) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#dfe7ee"/><circle cx="${w / 2}" cy="${h * 0.4}" r="${Math.min(w, h) * 0.2}" fill="#c9a58a"/></svg>`);
const TALL = photo(600, 800), WIDE = photo(960, 640), SMALL = photo(240, 320);
const C4 = ['長澤まさみ', '綾瀬はるか', '石原さとみ', '新垣結衣'];
const SC = [
  ['題名写真', 60, { type: 'free_oral', title: '1月に結婚', q: '', image: TALL }],
  ['小さい絵', 60, { type: 'free_oral', title: '1月に結婚', q: '', image: SMALL }],
  ['題名なし', 68, { type: 'free_oral', q: '', image: TALL }],
  ['問題文', 52, { type: 'free_oral', q: 'この人は誰？', image: TALL }],
  ['択一', 38, { type: 'choice', q: 'この人は誰？', image: TALL, c: C4, correct: [0] }],
  ['並べ替え', 38, { type: 'sort', q: '古い順に並べよ', image: WIDE, c: ['平安', '縄文', '江戸', '鎌倉'], correct: [1, 0, 3, 2] }],
  ['〇✕', 40, { type: 'choice', ox: true, q: 'この建物はフランスにある', image: WIDE, c: ['〇', '✕'], correct: [0] }],
  ['択一8つ', 28, { type: 'choice', q: 'この人は誰？', image: TALL, c: ['一', '二', '三', '四', '五', '六', '七', '八'], correct: [0] }],
  ['文字の横', 60, { type: 'free_oral', q: 'この人は誰？', image: TALL }, { qImgLayout: 'side' }],
  ['前の大きく', 52, { type: 'free_oral', q: 'この人は誰？', image: TALL }, { qImgLayout: 'big', qImgSize: 'small' }],
];
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const lines = [];
  for (const [w, h] of [[1920, 1080], [1280, 800]]) {
    const m = await b.newPage({ viewport: { width: w, height: h } });
    m.on('pageerror', e => { if (!/firebase/.test(e.message)) console.log('ERR', e.message); });
    await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
    await m.goto(APP); await m.waitForTimeout(800);
    const show = (q, design, st) => m.evaluate(async ([q, design, st]) => {
      const d = {}; window.App.Themes.apply(d, 'default'); Object.assign(d, design || {});
      q = { correct: 'x', ...q, design: d };
      const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
      V.config = { mode: 'normal' }; V._players = {}; V.questions = [q];
      V.render({ step: 'standby', qIndex: 0 }); V.render({ qIndex: 0, step: 'answering', ...(st || {}) });
      window.App.Themes.applyToElement(document.getElementById('viewer-main-view'), d);
      await new Promise(r => setTimeout(r, 500));
      const R = (el) => el ? el.getBoundingClientRect() : null;
      const stage = R(document.getElementById('viewer-content'));
      const qa = R(document.querySelector('#viewer-main-text .q-area')), ca = R(document.querySelector('#viewer-main-text .c-area'));
      const img = document.querySelector('#viewer-main-text img.q-photo'), ir = R(img), wrap = R(img && img.closest('.rv-imgwrap'));
      const inside = (r) => !r || (r.top >= stage.top - 1 && r.bottom <= stage.bottom + 1 && r.left >= stage.left - 1 && r.right <= stage.right + 1);
      const ca2 = document.querySelector('#viewer-main-text .c-area');
      return {
        pct: ir ? Math.round(100 * ir.height / stage.height) : 0,
        out: !(inside(qa) && inside(ca) && inside(ir)) || (ir && qa && (ir.bottom > qa.bottom + 1 || ir.top < qa.top - 1)),
        cols: ca2 ? getComputedStyle(ca2).gridTemplateColumns.split(' ').filter(Boolean).length : 0,
        ratio: ir && img.naturalWidth ? Math.abs(ir.width / ir.height - img.naturalWidth / img.naturalHeight) < 0.02 : false,
        qaH: qa ? Math.round(qa.height) : 0, wrapSame: wrap && img ? Math.abs(wrap.width - img.offsetWidth) <= 2 && Math.abs(wrap.height - img.offsetHeight) <= 2 : null,
      };
    }, [q, design, st]);
    const res = [];
    let out = 0, bad = [];
    for (const [name, min, q, design] of SC) {
      const r = await show(q, design);
      if (r.out) out++;
      if (!r.ratio) bad.push(name + 'の縦横比');
      res.push(`${name}=${r.pct >= min ? min + '%以上' : r.pct + '%'}`);
      if (name === '択一' || name === '並べ替え') res.push(`${name}の列=${r.cols}`);
      await m.screenshot({ path: path.join(OUT, `qphoto-${name}-${w}x${h}.png`) });
    }
    const t = await show({ type: 'free_oral', title: '1月に結婚', q: '今年1月に結婚を発表した女優は？' });
    res.push(`文字だけの枠=${Math.abs(t.qaH - 0.5 * h) <= 2 ? '50vh' : t.qaH}`);
    const z = await show({ type: 'free_oral', q: 'これは何？', image: WIDE, imgReveal: 'zoom' });
    res.push(`拡大の入れ物=${z.wrapSame ? '写真と同じ' : '違う'}`);
    res.push(`はみ出し=${out}`, `縦横比=${bad.length ? bad.join(',') : 'そのまま'}`);
    lines.push(`${w}: ${res.join(' ')}`);
    await m.close();
  }
  console.log(lines.join(' || '));
  await b.close();
})();
