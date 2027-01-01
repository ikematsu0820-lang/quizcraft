// 確認用: 司会者の盤 — マスの大きさと場所は、取る前・選んだ時・取った後・✕の後・「1つ戻る」の後で変わらない（2027-01-01 持ち主「司会者画面が伸びるのが嫌だな」）
//   1対1（表 なし・見出し・問題文、点つき、見出しの画像）・はさみ・ジャンル×点・多答（口頭・手書き） × スマホ・小さいスマホ・PC。長い答え・長い名前も
//   マスを押す時（下の帯に〇✕が無い時。答えで開く盤は✕だけの時）は、全部の段が下の帯の上に入る（2027-01-01 持ち主「7段を1画面に」。とても長い答えの盤と、小さいスマホの多答の7段は、盤を動かして見る）
//   落とすもの: 段が1画面に入らない・マスの大きさや場所が変わる・段の高さがそろわない・答えが切れる・取った人の名前が見えない。出力: 全部よければ「host board ok」。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || ''); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const NAMES = ['はま寿司（和食 6位）', 'ケンタッキーフライドチキン（ファスト 3位）', '牛角（焼肉 1位）', 'ドトールコーヒーショップ（カフェ 2位）', 'サイゼリヤ（ファミレス 2位）', 'CoCo壱番屋（洋食 1位）', '松屋（和食 3位）'];
const LONG = [...NAMES.slice(0, 6), 'グレートブリテン及び北アイルランド連合王国'];
const IMG = 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSIzMCI+PHJlY3Qgd2lkdGg9IjQwIiBoZWlnaHQ9IjMwIiBmaWxsPSJyZWQiLz48L3N2Zz4=';
const FORMS = [['1対1', 7, 7, { front: 'none' }], ['1対1長い', 7, 7, { front: 'none', names: LONG }], ['1対1見出し', 2, 5, { front: 'a', names: LONG, pts: 10 }], ['1対1問題文', 3, 3, { front: 'q', pts: 10, conf: { panelWrong: 'close' } }], ['1対1画像', 3, 4, { front: 'a', img: true }],
  ['はさみ', 5, 5, { front: 'none', conf: { panelFlip: true, panelScore: 'count' } }], ['ジャンル×点', 4, 4, { board: true, names: LONG, conf: { panelWrong: 'close' } }], ['多答', 7, 7, { say: true, names: LONG }], ['多答手書き', 2, 5, { say: true, write: true }]];
const question = (R, C, o) => {
  const L = o.names || NAMES, A = Array.from({ length: R * C }, (_, i) => L[i % L.length]);
  const panels = A.map((a, i) => o.board ? { label: ['歴史', '地理', 'スポーツ', '芸能'][i % C], pts: (Math.floor(i / C) + 1) * 10, pq: '問題', answer: a } : { label: o.front === 'a' ? (o.img ? '' : `見出しその${i + 1}`) : '', pq: o.front ? `これは何番目の問題でしょう ${i + 1}` : '', answer: a, pts: o.pts || '', ...(o.img && i % 2 ? { fimg: IMG } : {}) });
  return { type: o.write ? 'multi_written' : 'multi_oral', q: '飲食店チェーン店舗数ランキング', panel: true, panelSay: o.say || null, panelStyle: o.board ? 'board' : null, panelFront: o.front || null, panels, c: A, correct: A, design: o.board ? {} : { gridRows: R, gridCols: C } };
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = []; let n = 0;
  const run = async (w, h, [name, R, C, o]) => {
    n++; const tag = `${w} ${name} ${R}×${C}`, no = (t) => bad.push(`${tag}: ${t}`);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 768, hasTouch: w < 768 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', tag, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(700);
    await p.evaluate(([q, conf]) => { window.open = () => null; window.__qcSkipZeroCheck = true; App.State.currentShowId = 'S'; if (q.panelFront) App.PanelBoard.seal(q); App.Studio.quickStart({ title: 'T', config: conf, questions: [q] }); }, [question(R, C, o), { mode: 'turn', ...(o.conf || {}) }]);
    await p.waitForTimeout(900);
    await p.evaluate(() => { const r = window.__fakeDb.ref(`rooms/${App.State.currentRoomId}/players`); ['テスト1', '営業部の田中さくら'].forEach((n, i) => r.child('p' + i).set({ name: n, joinedAt: i + 1, periodScore: 0, totalScore: 0, isAlive: true })); });
    await p.waitForTimeout(300);
    for (let i = 0; i < 10 && !(await p.evaluate(() => !!App.Studio._pb)); i++) { await p.evaluate(() => { const o = document.querySelector('.tos-ok'); if (o && o.offsetParent && !o.disabled) o.click(); else document.getElementById('console-btn-phase-main').click(); }); await p.waitForTimeout(450); }
    await p.waitForTimeout(250);
    let first = null;
    const look = async (step) => {
      await p.waitForTimeout(200);
      const r = await p.evaluate((names) => {
        const g = document.querySelector('#panel-console .pbc-grid'), ts = [...g.querySelectorAll('.pbc-tile')], out = [], sc = (() => { let y = 0; for (let e = g.parentElement; e; e = e.parentElement) y += e.scrollTop; return y; })();
        const box = ts.map(t => { const r = t.getBoundingClientRect(); return [r.left, r.top + sc, r.width, r.height].map(v => Math.round(v * 2) / 2); });
        const hs = new Set(box.map(x => Math.round(x[3]))); if (Math.max(...hs) - Math.min(...hs) > 1) out.push(`段の高さがそろわない ${[...hs].join('・')}`);
        ts.forEach((t, i) => {
          const a = t.querySelector('.pbc-ans'), tr = t.getBoundingClientRect(), k = Number(t.dataset.pbIdx), s = App.Studio._pb.status[k] || {};
          const range = document.createRange(); range.selectNodeContents(a); const ar = range.getBoundingClientRect();
          if (a.textContent !== App.PanelBoard.splitAns(App.Studio._pb.panels[k].answer)[0]) out.push(`${k + 1}番の答えが違う`);
          if (ar.bottom > tr.bottom + 1 || ar.top < tr.top - 1 || ar.right > tr.right + 1 || a.scrollHeight > a.clientHeight + 1) out.push(`${k + 1}番の答えが切れる`);
          const by = t.querySelector('.pbc-by'); if (s.by && (!by || !by.textContent.includes(s.by) || by.getBoundingClientRect().height < 8)) out.push(`${k + 1}番の取った人が見えない`);
          [...t.children].forEach((c, i) => [...t.children].slice(i + 1).forEach(d => { const x = c.getBoundingClientRect(), y = d.getBoundingClientRect(); if (x.width && y.width && x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) out.push(`${k + 1}番の中で重なる ${c.className}・${d.className}`); }));
        });
        const gb = g.getBoundingClientRect(), bar = document.querySelector('#host-control-view .studio-bottom-bar').getBoundingClientRect(), pb = App.Studio._pb, picking = !pb.finished && (pb.say || pb.sel === null);
        if (bar.left < gb.right && bar.right > gb.left && picking && gb.bottom > bar.top + 1) out.push(`段が1画面に入らない ${Math.round(gb.bottom - bar.top)}px`);
        return { box, out: [...new Set(out)], h: box[0][3] };
      });
      if (LONG === o.names && R === 7 || h < 700 && o.say) r.out = r.out.filter(t => !/1画面/.test(t));
      r.out.slice(0, 3).forEach(t => no(`${step}: ${t}`));
      if (!first) first = r.box; else { const k = r.box.findIndex((x, i) => x.some((v, j) => Math.abs(v - first[i][j]) > 1)); if (k >= 0) no(`${step}: マスが変わる ${k + 1}番目 ${first[k]} → ${r.box[k]}`); }
      if (process.env.SHOTDIR) await p.screenshot({ path: `${OUT}/${tag.replace(/ /g, '-')}-${step}.png` });
      return r.h;
    };
    const sel = (i) => p.evaluate(i => App.Studio.pbSelect(i), i), judge = (ok) => p.evaluate(ok => App.Studio.pbJudge(ok), ok);
    await look('1前');
    if (o.say) {
      await sel(1); await look('2取った後'); await judge(false); await look('3✕の後'); await sel(0); await sel(R * C - 1); await look('4もう2つ');
    } else {
      await sel(1); await look('2選んだ時'); await judge(true); await look('3取った後');
      await sel(0); await judge(false); await look('4✕の後'); if (!(o.conf || {}).panelWrong) { await p.evaluate(() => App.Studio._pb.sel !== null || App.Studio.pbSelect(0)); await judge(true); } else await sel(3), await judge(true);
      await sel(2); await judge(true); await look('5もう2つ');
      await sel(R * C - 1); await p.evaluate(() => App.Studio.pbCanOpen() && App.Studio.pbOpen()); await look('6正解だけ開けた後');
    }
    await p.evaluate(() => App.HostConsole.back()); await look('7戻した後');
    await p.setViewportSize({ width: w, height: h - 40 }); await p.setViewportSize({ width: w, height: h }); await look('8画面が動いた後');
    await ctx.close();
  };
  const jobs = []; for (const [w, h] of [[393, 852], [375, 667], [1280, 800]]) for (const f of FORMS) jobs.push([w, h, f]);
  let k = 0; await Promise.all([0, 1, 2, 3].map(async () => { while (k < jobs.length) await run(...jobs[k++]); }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `host board NG ${bad.length}/${n}` : `host board ok ${n}`);
})();
