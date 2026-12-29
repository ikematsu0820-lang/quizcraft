// 作業用（dev・main には入れない）: 保存したセットの「問題を作る」の行と、セットから始めたリハーサルの「終える」を撮る
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const OUT = path.join(__dirname, 'out', 'newset'); fs.mkdirSync(OUT, { recursive: true });
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const report = {};
const PROTO = !!process.env.PROTO; const TAG = PROTO ? 'after-' : '';
const proto = () => {
  const st = document.createElement('style');
  st.textContent = `#saved-items-view #dash-new-set .item-chev svg, #saved-items-view .dash-folder .item-chev svg { color: #4b4b55 !important; }
  #saved-items-view #dash-new-set, #saved-items-view .dash-folder { border-radius: 0 !important; }`;
  document.head.appendChild(st);
  const fix = () => { const a = document.querySelector('#saved-items-view .dashboard-list-area'); const n = document.getElementById('dash-new-set'); const bar = document.getElementById('dash-folder-bar');
    if (a && n && bar && !bar.hidden && bar.parentNode === a && n.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING) a.insertBefore(bar, n);
    document.querySelectorAll('#dash-new-set, #saved-items-view .dash-folder').forEach(x => x.style.setProperty('border-radius', '0', 'important'));
    document.querySelectorAll('#dash-set-list > p').forEach(x => { if (/該当するデータ/.test(x.textContent)) x.remove(); }); };
  new MutationObserver(fix).observe(document.body, { childList: true, subtree: true }); fix();
};
const mkSets = (n) => {
  window.App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1');
  const mk = (k, t, f, type) => { const set = { title: t, createdAt: Date.now() - k.length * 1000, config: { mode: 'normal' }, questions: [{ type: type || 'choice', q: 'どっち', c: ['出前', 'コンビニ'], correct: [1] }, { type: type || 'choice', q: 'どっち2', c: ['A', 'B'], correct: [0] }], ...(f ? { folder: f } : {}) };
    window.__fakeDb.ref('saved_sets/S/' + k).set(set); window.__fakeDb.ref('saved_sets_meta/S/' + k).set(window.App.Dashboard.buildSetMeta(set)); };
  mk('k0', '年末の2択', '年末'); mk('k1', '忘年会クイズ', '年末'); mk('k2', '新年会', '新年');
  for (let i = 0; i < n; i++) mk('s' + i, 'セット' + (i + 1));
};
const styleOf = () => {
  const g = (el) => { if (!el || !el.offsetParent) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); const ic = el.querySelector('svg'); const icS = ic ? getComputedStyle(ic) : null;
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), pad: s.padding, bb: s.borderBottom, bt: s.borderTop, bl: s.borderLeft, rad: s.borderRadius, bg: s.backgroundColor, bgi: s.backgroundImage, sh: s.boxShadow, color: s.color, fs: s.fontSize, fw: s.fontWeight, icon: icS && icS.color, iconW: ic && Math.round(ic.getBoundingClientRect().width), text: el.textContent.trim().slice(0, 40) }; };
  const area = document.querySelector('#saved-items-view .dashboard-list-area');
  const kids = area ? [...area.children].filter(c => c.offsetParent).map(c => (c.id ? '#' + c.id : '') + (c.className ? '.' + String(c.className).split(' ').join('.') : '') + ' y=' + Math.round(c.getBoundingClientRect().y)) : [];
  return { newset: g(document.getElementById('dash-new-set')), folder: g(document.querySelector('#saved-items-view .dash-folder')), item: g(document.querySelector('#dash-set-list .dash-list-item')), kids, header: (document.querySelector('#saved-items-view .view-header') || {}).textContent?.trim().slice(0, 60), scrollH: document.scrollingElement.scrollHeight };
};
(async () => {
  const b = await chromium.launch();
  for (const [w, h, mob] of [[390, 844, true], [375, 667, true], [1280, 800, false]]) {
    const R = report[w] = {};
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', w, e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    if (PROTO) await p.evaluate(proto);
    const shot = async (name) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(OUT, `${TAG}${name}-${w}x${h}.png`) }); };
    // メニュー（比べる用）
    await p.evaluate(() => { window.App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1'); window.App.Dashboard.enter(); }); await p.waitForTimeout(800);
    await shot('menu');
    // 空
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1100);
    R.empty = await p.evaluate(styleOf); await shot('saved-empty');
    // セットとフォルダ
    await p.evaluate(mkSets, 12);
    await p.evaluate(() => window.App.Dashboard.enter()); await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1300);
    R.list = await p.evaluate(styleOf); await shot('saved-list');
    if (!mob) { await p.hover('#dash-new-set').catch(() => {}); await shot('hover-newset'); R.hoverNew = await p.evaluate(() => getComputedStyle(document.getElementById('dash-new-set')).backgroundColor);
      await p.hover('#saved-items-view .dash-folder').catch(() => {}); await shot('hover-folder'); R.hoverFolder = await p.evaluate(() => getComputedStyle(document.querySelector('#saved-items-view .dash-folder')).backgroundColor); await p.mouse.move(1, 1); }
    else { // 押している間
      const bx = await p.evaluate(() => { const r = document.getElementById('dash-new-set').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
      await p.mouse.move(bx[0], bx[1]); await p.mouse.down(); await shot('press-newset'); await p.mouse.up();
      await p.evaluate(() => { window.App.Dashboard.enter(); window.App.Dashboard.openSavedItems(); }); await p.waitForTimeout(1100); }
    await p.evaluate(() => window.scrollTo(0, 99999)); await p.waitForTimeout(300); await shot('saved-list-bottom');
    await p.evaluate(() => window.scrollTo(0, 0));
    // フォルダの中
    await p.evaluate(() => { window.App.Dashboard._folder = '年末'; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(400);
    R.folder = await p.evaluate(styleOf); await shot('saved-in-folder');
    await p.evaluate(() => { window.App.Dashboard._folder = null; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(300);
    // 同じ部屋で次のセット
    await p.evaluate(() => { window.App.State.reuseRoomId = 'TEST-1111'; window.App.Dashboard.openSavedItems(); }); await p.waitForTimeout(1100);
    R.reuse = await p.evaluate(styleOf); await shot('saved-reuse');
    await p.evaluate(() => { window.App.State.reuseRoomId = null; });
    if (PROTO) { await ctx.close(); continue; }
    // 押した後
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1000);
    await p.click('#dash-new-set'); await p.waitForTimeout(900); await shot('after-press');
    // リハーサル（セットから）
    await p.evaluate(() => { window.App.Dashboard.openSavedItems(); }); await p.waitForTimeout(1000);
    await p.evaluate(() => { window.App.Dashboard._folder = '年末'; window.App.Dashboard.runFilter(); }); await p.waitForTimeout(400);
    await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal'); await shot('item-menu');
    await p.evaluate(() => { window.App.Dialog.number = async () => 1; });
    await Promise.all([p.waitForURL(/testHost=/, { timeout: 10000 }),
      p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /リハーサル/.test(x.textContent)).click())]);
    await p.waitForTimeout(1200);
    await p.evaluate(mkSets, 12);
    await shot('rehearsal');
    await p.evaluate(() => document.querySelector('#test-nav .tn-end').click()); await p.waitForTimeout(600);
    R.dialog = await p.evaluate(() => { const o = document.querySelector('.qd-ov'); return o ? o.innerText.replace(/\n+/g, ' / ') : null; });
    await shot('end-confirm');
    await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(1800);
    R.after = await p.evaluate(() => ({ v: [...document.querySelectorAll('.view:not(.hidden)')].map(v => v.id).join(), back: (document.getElementById('creator-back-btn') || {}).textContent, toast: [...document.querySelectorAll('#toast-container *')].map(x => x.textContent).join('|') }));
    await shot('after-end');
    await p.evaluate(() => document.getElementById('creator-back-btn').click()); await p.waitForTimeout(1200);
    await shot('after-end-back');
    // セット以外のリハーサル（比べる用）
    await p.goto(APP + '?testHost=TEST-1234&tp=1&sid=S'); await p.waitForTimeout(1500);
    await p.evaluate(() => document.querySelector('#test-nav .tn-end').click()); await p.waitForTimeout(600);
    R.dialogOther = await p.evaluate(() => { const o = document.querySelector('.qd-ov'); return o ? o.innerText.replace(/\n+/g, ' / ') : null; });
    await shot('end-confirm-other');
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, TAG + 'report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report).slice(0, 3000));
  await b.close();
})();
