// 作業用: 軽いページとモニターの1点の違いを調べる
const path = require('path'); const fs = require('fs');
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const PNG = (() => { try { return require('pngjs').PNG; } catch (e) { return null; } })();
const set = { config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本でいちばん高い山は？', c: ['富士山', '北岳', '奥穂高岳', '槍ヶ岳'], correct: [0] }] };
const VARIANTS = {
  none: '',
  layer: '#viewer-answered-chip{transform:translateZ(0)}',
  willc: '#viewer-answered-chip{will-change:transform}',
  oldbg: '#viewer-answered-chip{background:rgba(0,0,0,0.72)}',
  sameborder: '#viewer-answered-chip{border:0.3cqh solid #121214}',
  oldborder: '#viewer-answered-chip{background:rgba(0,0,0,0.72);border:0.3cqh solid var(--th-accent,#f59e0b)}',
  noradius: '#viewer-answered-chip{border-radius:0}',
  hide: '#viewer-answered-chip{display:none!important}',
};
(async () => {
  const b = await chromium.launch();
  const page = async (url, w, h) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(url); await p.waitForTimeout(900);
    return p;
  };
  const dump = (p, room) => p.evaluate((room) => new Promise(r => window.__fakeDb.ref(`rooms/${room}`).once('value', s => r(s.val()))), room);
  const load = (p, room, v) => p.evaluate(([room, v]) => window.__fakeDb.ref(`rooms/${room}`).set(v), [room, v]);
  const src = await page(APP, 390, 844);
  await src.evaluate((set) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: set.config, questions: set.questions }); }, set);
  await src.waitForTimeout(1200);
  const room = await src.evaluate(() => window.App.State.currentRoomId);
  for (let i = 0; i < 3; i++) { await src.evaluate(() => document.getElementById('console-btn-phase-main').click()); await src.waitForTimeout(700); }
  const last = await dump(src, room);
  const pages = [];
  for (const url of [APP, `${APP}?vcode=${room}`]) {
    const p = await page(url, 1280, 720);
    await p.evaluate(() => document.querySelectorAll('.qd-ov').forEach(o => o.remove()));
    await load(p, room, last);
    await p.evaluate((r) => { if (!window.QC_LITE) window.App.Ui.showView(window.App.Ui.views.viewerMain); window.App.Viewer.connect(r); }, room);
    await p.waitForTimeout(1500);
    await p.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' });
    await p.waitForTimeout(200);
    pages.push(p);
  }
  for (const pg of pages) {
    const info = await pg.evaluate(() => {
      const chip = document.getElementById('viewer-answered-chip');
      const r = chip && chip.getBoundingClientRect();
      const stack = document.elementsFromPoint(1248, 43).map(e => e.tagName + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ').slice(0, 2).join('.') : '') + '[' + getComputedStyle(e).backgroundColor + '|' + getComputedStyle(e).transform + '|' + getComputedStyle(e).willChange + ']');
      const anc = []; let e = chip; while (e) { const cs = getComputedStyle(e); anc.push((e.id || e.className || e.tagName) + ' t=' + cs.transform + ' f=' + cs.filter + ' o=' + cs.opacity + ' ct=' + cs.containerType + ' z=' + cs.zIndex + ' wc=' + cs.willChange); e = e.parentElement; }
      return { lite: !!window.QC_LITE, rect: r && [r.left, r.top, r.right, r.bottom], stack, anc, kids: [...document.body.children].map(c => (c.id || c.tagName) + ':' + getComputedStyle(c).display).join(' ') };
    });
    console.log(JSON.stringify(info));
  }
  for (const [name, css] of Object.entries(VARIANTS)) {
    const shots = [];
    for (const p of pages) {
      await p.evaluate((css) => { let s = document.getElementById('probe-css'); if (!s) { s = document.createElement('style'); s.id = 'probe-css'; document.head.appendChild(s); } s.textContent = css; }, css);
      await p.waitForTimeout(250);
      shots.push(await p.screenshot());
    }
    let diff = '';
    if (PNG) {
      const a = PNG.sync.read(shots[0]), c = PNG.sync.read(shots[1]); const d = [];
      for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== c.data[i] || a.data[i + 1] !== c.data[i + 1] || a.data[i + 2] !== c.data[i + 2]) { const px = i / 4; d.push(`${px % a.width},${Math.floor(px / a.width)}:${a.data[i]}/${c.data[i]}`); }
      diff = d.length + ' ' + d.slice(0, 6).join(' ');
    }
    console.log(name, Buffer.compare(shots[0], shots[1]) === 0 ? 'SAME' : 'DIFF', diff);
  }
  await b.close();
})();
