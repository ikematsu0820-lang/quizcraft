// 確認用: モニターのパネルの字がプロジェクターで読める大きさで、マスから切れない（2026-12-30 持ち主「モニターで映すとこんなに文字小さい」）
//   7×7（店名と順位）を 文字サイズ 大・中・小 × 1対1/1対多 × 1920×1080/1280×800 で。ほかに 5×5 見出しつき・3×3 点つき・4×4 長い答え
//   出力: 全部よければ「bigtext all ok」、だめな所は NG の行。SHOTDIR を付けると写真も
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', process.env.SHOTDIR || 'x'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const NAMES = ['餃子の王将', 'ケンタッキーフライドチキン', '幸楽苑', 'ガスト', '天下一品', '牛角', 'ミスタードーナツ', 'スターバックス', 'ドトールコーヒーショップ', 'マクドナルド', '松屋', 'Subway', 'かっぱ寿司', '七輪焼肉安安'];
const LONG = ['犬も歩けば棒に当たる', '石の上にも三年', '日本国憲法が施行された日を記念する国民の祝日', 'グレートブリテン及び北アイルランド連合王国', 'A', 'レオナルド・ダ・ヴィンチ', '1192年', 'こたつ'];
const LAB = ['この人はだれ？', '京都の寺', '流れている曲は？', '冬の季語', '握って楽しむ', '日本一高い山は？'];
const Y = '#ffd60a', B = '#0a3cff';
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  m.on('pageerror', e => console.log('ERR', e.message));
  await m.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  await m.goto(APP); await m.waitForTimeout(800);
  const cases = [];
  for (const say of [false, true]) for (const size of ['9vh', '6vh', '4vh']) for (const w of [1920, 1280]) cases.push({ n: `7x7${say ? '多' : '1'}-${size}-${w}`, r: 7, c: 7, say, size, w, big: true });
  cases.push({ n: '5x5見出し', r: 5, c: 5, size: '9vh', w: 1280, lab: true, theme: 'golden' }, { n: '3x3点', r: 3, c: 3, size: '6vh', w: 1920, lab: true, pts: true, theme: 'pop' }, { n: '4x4長い', r: 4, c: 4, size: '6vh', w: 1920, long: true }, { n: '4x4終わり', r: 4, c: 4, size: '6vh', w: 1920, long: true, all: true });
  const h = {}; let ng = 0;
  for (const k of cases) {
    await m.setViewportSize({ width: k.w, height: k.w === 1280 ? 800 : 1080 });
    const r = await m.evaluate(async ([k, NAMES, LONG, LAB, Y, B]) => {
      const N = k.r * k.c, src = k.long ? LONG : NAMES;
      const ans = Array.from({ length: N }, (_, i) => src[i % src.length] + (k.long ? '' : `（ファミレス ${i % 7 + 1}位）`));
      const panels = ans.map((a, i) => { const t = k.all || i % 3 !== 2; return { label: k.lab ? LAB[i % LAB.length] : '', pts: k.pts ? 10 : null, r: t && !k.all ? 'ok' : null, c: t && !k.all ? (i % 2 ? Y : B) : null, by: 'たろう', answer: t ? a : null }; });
      const d = {}; App.Themes.apply(d, k.theme || 'classic'); Object.assign(d, { gridRows: k.r, gridCols: k.c, cFontSize: k.size });
      const q = { type: 'multi_oral', q: '飲食店チェーン店舗数ランキング', c: ans, correct: ans, panel: true, panelSay: k.say, panels: panels.map((p, i) => ({ label: p.label, answer: ans[i] })), design: d };
      const V = App.Viewer; App.Ui.showView(App.Ui.views.viewerMain); V.config = { mode: 'turn' }; V.questions = [q]; V.roomId = 'R';
      V.render({ step: 'standby', qIndex: 0 });
      V.render({ step: 'panelboard', qIndex: 0, pb: { theme: q.q, panels, say: k.say || null, revealAll: k.all || null, sel: null, lineCols: k.c, seq: 0, owners: [{ c: Y, name: 'なかみぞ', n: 45, u: '点' }] } });
      await new Promise(f => setTimeout(f, 500));
      const H = document.querySelector('#viewer-content').getBoundingClientRect().height, bad = [], f = {};
      document.querySelectorAll('.pbv-grid > .pbv-panel').forEach(p => {
        const pr = p.getBoundingClientRect(), a = p.querySelector('.pbv-ans'), kids = [...p.children].filter(e => !e.classList.contains('pbv-pts'));
        kids.forEach(e => { const q = e.getBoundingClientRect(); if (q.height && (q.top < pr.top - 0.5 || q.bottom > pr.bottom + 0.5 || q.left < pr.left - 0.5 || q.right > pr.right + 0.5)) bad.push(`切れる ${e.textContent}`); });
        for (let i = 1; i < kids.length; i++) if (kids[i].textContent && kids[i].getBoundingClientRect().top < kids[i - 1].getBoundingClientRect().bottom - 1) bad.push(`重なる ${p.textContent.trim()}`);
        if (a) f[a.textContent] = +(parseFloat(getComputedStyle(a).fontSize) / H * 100).toFixed(2);
      });
      const lum = (s) => { const [r, g, b] = s.match(/[\d.]+/g).map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const yet = document.querySelector('.pbv-panel.yet');
      let con = 9; if (yet) { const x = lum(getComputedStyle(yet).backgroundColor), y = lum(getComputedStyle(Object.assign(document.body.appendChild(document.createElement('i')), { style: `background:${d.mainBgColor}` })).backgroundColor); con = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      return { bad: [...new Set(bad)], f, con: +con.toFixed(2) };
    }, [k, NAMES, LONG, LAB, Y, B]);
    if (process.env.SHOTDIR) await m.screenshot({ path: `${OUT}/${k.n}.png` });
    if (k.big && k.size === '9vh') Object.entries(r.f).forEach(([t, f]) => { const min = [...t].length <= 7 ? 4 : 2.6; if (f < min) r.bad.push(`小さい ${t} ${f}`); });
    if (k.big) { h[k.n] = r.f['ガスト']; if (r.con < 1.7) r.bad.push(`空きマスが地に消える ${r.con}`); }
    if (r.bad.length) { ng++; console.log(`NG ${k.n} ${r.bad.slice(0, 6).join(' / ')}`); }
  }
  for (const s of ['1', '多']) for (const w of [1920, 1280]) { const [l, c, t] = ['9vh', '6vh', '4vh'].map(z => h[`7x7${s}-${z}-${w}`]); if (!(l > c && c > t)) { ng++; console.log(`NG 大きさの順 ${s} ${w} ${l}/${c}/${t}`); } }
  console.log(ng ? `bigtext NG ${ng}` : 'bigtext all ok', JSON.stringify(h));
  await b.close();
})();
