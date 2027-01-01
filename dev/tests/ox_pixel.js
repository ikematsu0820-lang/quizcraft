// レトロゲームの〇✕は、2つとも同じ大きさのドットの絵（✕は書体に無く、なめらかな線のまま小さく出ていた 2027-01-01）
//   ・問題・正解・写真つきで、〇と✕の大きさが同じで、札からはみ出さない。色は字の色のまま
//   ・ほかのテーマは字のまま（絵にしない）。写真は dev/tests/out/ox-pixel-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="#468"/></svg>');
(async () => {
  const b = await chromium.launch(), bad = [];
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }); await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  await ctx.route(/gstatic|googleapis|jsdelivr/, r => r.abort());
  const p = await ctx.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => bad.push('エラー ' + e.message.slice(0, 160)));
  await p.goto(APP); await p.waitForTimeout(900);
  const ids = await p.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<div id="ox" style="position:fixed;inset:0;z-index:999999"></div>'); return App.Themes.list.filter(t => t.tv).map(t => [t.id, !!t.tv.pixel]); });
  const jobs = ids.flatMap(([t, px]) => px ? [[t, px, 'question', ''], [t, px, 'answer', ''], [t, px, 'question', IMG]] : [[t, px, 'question', '']]);
  for (const [t, px, scene, image] of jobs) {
    await p.evaluate(([t, scene, image]) => App.MonitorStage.show(document.getElementById('ox'), { questions: [{ type: 'choice', ox: true, q: '富士山は日本でいちばん高い山である', image, c: ['〇', '✕'], correct: [0], correctIndex: 0, design: App.Themes.apply({}, t) }], idx: 0, conf: { mode: 'normal' }, title: 'T', scene }), [t, scene, image]);
    await p.waitForFunction((t) => { const D = document.querySelector('#ox iframe')?.contentDocument; return D?.querySelectorAll('.ox-mark').length === 2 && D.getElementById('viewer-content').dataset.themeId === t; }, t); await p.waitForTimeout(1300);
    const r = await p.evaluate(() => { const D = document.querySelector('#ox iframe').contentDocument, W = D.defaultView; return [...D.querySelectorAll('.ox-mark')].map(e => { const a = e.getBoundingClientRect(), c = e.parentElement.getBoundingClientRect(), s = W.getComputedStyle(e); return { w: Math.round(a.width), h: Math.round(a.height), fs: parseFloat(s.fontSize), pic: (s.maskImage || s.webkitMaskImage || 'none') !== 'none', same: s.backgroundColor === s.color, in: a.top >= c.top && a.bottom <= c.bottom }; }); });
    const nm = `${t} ${scene}${image ? ' 写真' : ''}`;
    if (!px) { if (r.some(m => m.pic)) bad.push(`${nm}: 絵になった`); continue; }
    if (r.some(m => !m.pic || !m.same || !m.in || Math.abs(m.w - m.h) > 1 || m.w < m.fs * 0.85)) bad.push(`${nm}: ${JSON.stringify(r)}`);
    if (scene === 'question' && r[0].w !== r[1].w) bad.push(`${nm}: 〇と✕の大きさが違う ${r[0].w}/${r[1].w}`);
    await p.screenshot({ path: `${OUT}/ox-pixel-${scene}${image ? '-photo' : ''}.png` });
  }
  await b.close();
  if (bad.length) { bad.forEach(x => console.log('✕', x)); process.exit(1); }
  console.log('ox pixel ok');
})();
