// 作業用（dev・main には入れない）: モニターの問題の写真の大きさを撮って測る。PROTO=1 で案を仮当て
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'qphoto'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const PROTO_CSS = '';
const photo = (w, h, label) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#dfe7ee"/><circle cx="${w / 2}" cy="${h * 0.36}" r="${Math.min(w, h) * 0.2}" fill="#c9a58a"/><path d="M${w * 0.12} ${h} Q${w / 2} ${h * 0.48} ${w * 0.88} ${h} Z" fill="#6b6f7a"/><text x="${w / 2}" y="${h * 0.08 + 20}" font-size="${Math.round(Math.min(w, h) * 0.07)}" font-family="sans-serif" text-anchor="middle" fill="#333">${label} ${w}×${h}</text></svg>`);
const P = { tall: photo(600, 800, '縦長'), wide: photo(960, 640, '横長'), small: photo(240, 320, '小さい') };
const SCENES = [
  { id: 'title-only-tall', q: { type: 'free_oral', title: '1月に結婚', q: '', image: P.tall, correct: '長澤まさみ' } },
  { id: 'title-only-wide', q: { type: 'free_oral', title: '1月に結婚', q: '', image: P.wide, correct: 'x' } },
  { id: 'title-only-small', q: { type: 'free_oral', title: '1月に結婚', q: '', image: P.small, correct: 'x' } },
  { id: 'notitle-only-tall', q: { type: 'free_oral', q: '', image: P.tall, correct: 'x' } },
  { id: 'text-tall', q: { type: 'free_oral', q: 'この人は誰？', image: P.tall, correct: 'x' } },
  { id: 'text-wide', q: { type: 'free_oral', q: 'この建物がある国はどこ？', image: P.wide, correct: 'x' } },
  { id: 'title-text-tall', q: { type: 'free_oral', title: '1月に結婚', q: 'この人は誰？', image: P.tall, correct: 'x' } },
  { id: 'textonly', q: { type: 'free_oral', title: '1月に結婚', q: '今年1月に結婚を発表した女優は？', correct: 'x' } },
  { id: 'choice-tall', q: { type: 'choice', q: 'この人は誰？', image: P.tall, c: ['長澤まさみ', '綾瀬はるか', '石原さとみ', '新垣結衣'], correct: [0] } },
  { id: 'choice-wide', q: { type: 'choice', q: 'この建物がある国は？', image: P.wide, c: ['フランス', 'イタリア', 'スペイン', 'ドイツ'], correct: [0] } },
  { id: 'choice-noimg', q: { type: 'choice', q: 'この人は誰？', c: ['長澤まさみ', '綾瀬はるか', '石原さとみ', '新垣結衣'], correct: [0] } },
  { id: 'ox-wide', q: { type: 'choice', ox: true, q: 'この建物はフランスにある', image: P.wide, c: ['〇', '✕'], correct: [0] } },
  { id: 'sort-wide', q: { type: 'sort', q: '古い順に並べよ', image: P.wide, c: ['平安', '縄文', '江戸', '鎌倉'], correct: [1, 0, 3, 2] } },
  { id: 'side-tall', q: { type: 'free_oral', q: 'この人は誰？', image: P.tall, correct: 'x' }, design: { qImgLayout: 'side' } },
  { id: 'caption-choice', q: { type: 'choice', q: 'この人は誰？', image: P.tall, c: ['長澤まさみ', '綾瀬はるか', '石原さとみ', '新垣結衣'], correct: [0] }, design: { qSkin: 'caption' } },
  { id: 'zoom-wide', q: { type: 'free_oral', q: 'これは何？', image: P.wide, imgReveal: 'zoom', correct: 'x' } },
  { id: 'choice8-tall', q: { type: 'choice', q: 'この人は誰？', image: P.tall, c: ['A1','B2','C3','D4','E5','F6','G7','H8'], correct: [0] } },
  { id: 'choice8b', q: { type: 'choice', q: 'この人は誰？', image: P.wide, c: ['一','二','三','四','五','六'], correct: [0] } },
  { id: 'big-tall', q: { type: 'free_oral', q: 'この人は誰？', image: P.tall, correct: 'x' }, design: { qImgLayout: 'big' } },
];
(async () => {
  const b = await chromium.launch();
  const report = [];
  for (const [w, h] of [[1920, 1080], [1280, 800]]) {
    for (const proto of [false]) {
      const m = await b.newPage({ viewport: { width: w, height: h } });
      m.on('pageerror', e => { if (!/firebase/.test(e.message)) console.log('ERR', e.message); });
      await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
      await m.goto(APP); await m.waitForTimeout(800);
      if (proto) await m.addStyleTag({ content: PROTO_CSS });
      for (const s of SCENES) {
        const r = await m.evaluate(async (s) => {
          const d = {}; window.App.Themes.apply(d, 'default'); Object.assign(d, s.design || {});
          const q = { ...s.q, design: d };
          const V = window.App.Viewer; window.App.Ui.showView(window.App.Ui.views.viewerMain);
          V.config = { mode: 'normal' }; V._players = {};
          V.questions = [q];
          V.render({ step: 'standby', qIndex: 0 });
          V.render({ qIndex: 0, step: 'answering' });
          window.App.Themes.applyToElement(document.getElementById('viewer-main-view'), d);
          await new Promise(r => setTimeout(r, 700));
          const rect = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; };
          const img = document.querySelector('#viewer-main-text img.q-photo');
          const stage = document.querySelector('#viewer-content') || document.querySelector('#viewer-main-text');
          return {
            stage: rect(stage), qa: rect(document.querySelector('#viewer-main-text .q-area')),
            ca: rect(document.querySelector('#viewer-main-text .c-area')),
            img: rect(img), nat: img ? [img.naturalWidth, img.naturalHeight] : null,
            cls: document.querySelector('#viewer-main-text .q-area')?.className || '',
            imgCss: img ? getComputedStyle(img).maxHeight : null,
          };
        }, s);
        // 写真の箱の中で実際に描かれた絵の大きさ（object-fit: contain）
        if (r.img && r.nat) { const sc = Math.min(r.img[2] / r.nat[0], r.img[3] / r.nat[1]); r.drawn = [Math.round(r.nat[0] * sc), Math.round(r.nat[1] * sc)]; r.drawnPctH = r.stage ? Math.round(100 * r.drawn[1] / r.stage[3]) : null; }
        const name = `${process.env.TAG || 'fix'}-${s.id}-${w}x${h}.png`;
        await m.screenshot({ path: path.join(OUT, name) });
        report.push({ name, ...r });
        console.log(name, JSON.stringify(r));
      }
      // 作る画面の見本（本番と同じ描画 — creator_mobile.js renderStage）
      for (const s of SCENES.slice(0, 5).concat(SCENES.filter(x => x.id === 'choice-tall'))) {
        await m.evaluate((s) => {
          let wrap = document.getElementById('qa-prev'); if (wrap) wrap.remove();
          wrap = document.createElement('div'); wrap.id = 'qa-prev'; document.getElementById('viewer-main-view').style.display = 'none'; wrap.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#222;display:flex;align-items:center;justify-content:center;';
          const st = document.createElement('div'); st.className = 'cm-stage'; st.style.cssText = 'width:640px;';
          wrap.appendChild(st); document.body.appendChild(wrap);
          const d = {}; window.App.Themes.apply(d, 'default'); Object.assign(d, s.design || {});
          window.App.CreatorMobile.renderStage(st, { ...s.q, design: d }, 'question');
        }, s);
        await m.waitForTimeout(400);
        await m.screenshot({ path: path.join(OUT, `prev-${s.id}-${w}x${h}.png`) });
        console.log('prev', s.id, await m.evaluate(() => { const i = document.querySelector('#qa-prev img.q-photo'); const st = document.querySelector('#qa-prev .cm-stage'); return i && st ? Math.round(100 * i.getBoundingClientRect().height / st.getBoundingClientRect().height) + '%' : 'なし'; }));
        await m.evaluate(() => { document.getElementById('qa-prev')?.remove(); document.getElementById('viewer-main-view').style.display = ''; });
      }
      await m.close();
    }
  }
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  await b.close();
})();
