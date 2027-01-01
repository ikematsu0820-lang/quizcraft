// 確認用: 枠と画像の大きさはいつも自動（2027-01-01 持ち主「3、5がはいにしよう」）
//   ・前のつまみで決めた値（割合・枠の大きさ・選択肢の高さ・画像の大きさ）が残っているセットも、値のないセットと同じ絵
//   ・問題文を左右に置いても、選択肢が画面の中に読める高さで並ぶ（前は行の高さが0になり、選択肢が消えていた）
//   ・選択肢の画像は枠の高さの半分より大きい（2×2・縦1列は、画像の右に文字）
const { launch, open } = require('./open_lib.js');
(async () => {
  const b = await launch(), p = await open(b, 1280, 720), bad = [];
  const draw = (q, d, scene) => p.evaluate(async ([q, d, scene]) => {
    let h = document.getElementById('as'); if (!h) { h = document.createElement('div'); h.id = 'as'; h.style.cssText = 'position:fixed;inset:0;z-index:999999;background:#000'; document.body.appendChild(h); }
    const design = App.Themes.apply({}, 'golden'); Object.assign(design, d);
    App.MonitorStage.show(h, { questions: [{ ...q, design, ...(d.layout ? { layout: d.layout } : {}) }], idx: 0, conf: { mode: 'normal' }, title: 'T', scene });
    const W = () => h._ms.frame.contentWindow, wait = (n) => new Promise(r => setTimeout(r, n)), seq = () => W() && W().App && W().App.Viewer && W().App.Viewer._st && W().App.Viewer._st.previewSeq === h._ms.seq;
    for (let i = 0; i < 100 && !seq(); i++) await wait(60);
    const R = (e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); };
    const geo = () => [...W().document.querySelectorAll('#viewer-main-text :is(.q-area, .choice-item, .c-img)')].map(e => [e.className.split(' ')[0], ...R(e), Math.round(parseFloat(W().getComputedStyle(e).fontSize))]);
    let was = ''; for (let i = 0; i < 12; i++) { await wait(700); const now = JSON.stringify(geo()); if (now === was && geo().length) break; was = now; }
    return geo();
  }, [q, d, scene]);
  const pic = (c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`);
  const Q = {
    択一: { type: 'choice', q: '日本一大きい湖は？', c: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], correct: [1], correctIndex: 1 },
    画像: { type: 'choice', q: '日本一大きい湖は？', c: ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], cImg: ['#468', '#a43', '#465', '#a64'].map(pic), correct: [1], correctIndex: 1 },
    一問一答: { type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'] },
  };
  await draw(Q.択一, {}, 'question'); // 書体が届く前の1枚目は測らない
  for (const [n, q] of Object.entries(Q)) for (const layout of ['top', 'left', 'right']) {
    const now = await draw(q, { layout }, 'question');
    if (layout !== 'right') { const old = await draw(q, { layout, splitRatio: 70, qBoxSize: '40vh', cHeight: 'fill', cImgSize: 'small' }, 'question'); if (JSON.stringify(now) !== JSON.stringify(old)) bad.push(`${n} ${layout} 前の値で絵が変わる ${JSON.stringify(now)} → ${JSON.stringify(old)}`); }
    const rows = now.filter(r => r[0] === 'choice-item');
    if (q.c && (rows.length !== 4 || rows.some(r => r[4] < 60 || r[1] < 0 || r[1] + r[3] > 1280 || r[2] + r[4] > 720))) bad.push(`${n} ${layout} 選択肢 ${JSON.stringify(rows.map(r => r.slice(1, 5)))}`);
  }
  for (const [r, c] of [['1', '4'], ['2', '2'], ['4', '1']]) {
    const g = await draw(Q.画像, { gridRows: r, gridCols: c }, 'question'), cell = g.find(x => x[0] === 'choice-item'), im = g.find(x => x[0] === 'c-img');
    if (!im || im[4] < cell[4] * 0.5) bad.push(`画像 ${r}×${c} 枠の高さ${cell && cell[4]}に画像${im && im[4]}`);
  }
  console.log(bad.length ? bad.join('\n') : 'auto size ok');
  await b.close(); process.exit(bad.length ? 1 : 0);
})();
