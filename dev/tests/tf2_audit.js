// 作業用（dev・main には入れない）: パネルの入口 1対1／1対多・番号・縦×横の点検（2026-12-29）
//   作る画面（390×844・375×667・1280×800）と、お試しの 解答者・司会者・モニター を撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'tf2'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const IP_A = ['京都てるほー', '5万人の規模が想定', '6月9日に86歳で', '葛飾区で運営', '100mを9秒32', '100人を超える社員', '食中毒', '今年の漢字は', '新しい紙幣の顔', '日本で初めて'];
const IP_B = IP_A.map((a) => `「${a}」から始まるニュースで話題になったのは？`);
const IP_C = ['RYO', '万博', '長嶋茂雄', '図書館', 'ロボット', '広告会社', 'ノロウイルス', '米', '渋沢栄一', '博覧会'];
const QS = ['日本一高い山は？', '日本一長い川は？', '日本一広い湖は？', '日本一大きい島は？', '日本一深い湖は？', '日本一人口の多い市は？', '日本一面積の広い県は？', '日本一小さい県は？', '日本一古い寺は？'];
const QA = ['富士山', '信濃川', '琵琶湖', '本州', '田沢湖', '横浜市', '北海道', '香川県', '飛鳥寺'];
const MULTI = ['トヨタ', 'ソニー', 'ホンダ', '日立', 'ユニクロ', '任天堂', 'キヤノン', '花王', 'スズキ'];
const report = {};
const PROTO = !!process.env.PROTO; const TAG = PROTO ? 'after-' : '';
const P = require('./tf2_proto.js');
const audit = () => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) return null; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || parseFloat(c.opacity) < 0.05 || c.display === 'none') return null; } return r; };
  const nm = (el) => (el.id ? '#' + el.id : '') + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || el.tagName).trim().split(/\s+/).slice(0, 2).join('.');
  const own = (el) => [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim();
  const o = { left: [], grad: [], small: [], emoji: [], tiny: [], cut: [], wide: [], long: [], shadow: 0, radius: {}, fonts: {} };
  const clips = (cs) => cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
  const scrolls = (cs) => /auto|scroll/.test(cs.overflowX + cs.overflowY);
  for (const el of document.querySelectorAll('body *')) {
    const r = vis(el); if (!r) continue;
    const cs = getComputedStyle(el);
    const bl = parseFloat(cs.borderLeftWidth) || 0, br = parseFloat(cs.borderRightWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0, bb = parseFloat(cs.borderBottomWidth) || 0;
    if (bl >= 2 && br < 1 && bt < 1 && bb < 1 && cs.borderLeftStyle !== 'none' && r.height >= 14) o.left.push(nm(el) + ' 線' + bl);
    const bs = cs.boxShadow;
    if (bs && bs !== 'none') {
      o.shadow++;
      const m = bs.match(/(-?[\d.]+)px (-?[\d.]+)px 0px 0px inset/) || bs.match(/inset (-?[\d.]+)px (-?[\d.]+)px 0px 0px/);
      if (m && Math.abs(+m[1]) >= 2 && Math.abs(+m[2]) < 0.5) o.left.push(nm(el) + ' 内側の影' + m[1]);
    }
    for (const ps of ['::before', '::after']) {
      const p = getComputedStyle(el, ps);
      if (p.content === 'none' || p.content === 'normal') continue;
      const w = parseFloat(p.width), h = parseFloat(p.height);
      if (p.position === 'absolute' && w >= 2 && w <= 6 && h >= 12 && p.backgroundColor !== 'rgba(0, 0, 0, 0)') o.left.push(nm(el) + ps + ' 細い棒' + w);
    }
    if (/gradient/.test(cs.backgroundImage)) o.grad.push(nm(el));
    const tag = el.tagName;
    const click = tag === 'BUTTON' || (tag === 'INPUT' && !/hidden|range/.test(el.type)) || tag === 'SELECT' || el.getAttribute('role') === 'button';
    if (click && (r.height < 44 || r.width < 44)) o.small.push(nm(el) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + '「' + (el.textContent || el.value || '').trim().slice(0, 10) + '」');
    if (click && W >= 768 && r.width > W * 0.55 && r.width > 600) o.wide.push(nm(el) + ' 幅' + Math.round(r.width) + '「' + el.textContent.trim().slice(0, 10) + '」');
    const t = own(el);
    if (t) {
      if (/\p{Extended_Pictographic}/u.test(t)) o.emoji.push(t.slice(0, 14));
      const f = parseFloat(cs.fontSize);
      o.fonts[Math.round(f)] = (o.fonts[Math.round(f)] || 0) + 1;
      if (f < 12) o.tiny.push(Math.round(f) + 'px「' + t.slice(0, 10) + '」');
      if (t.length >= 30 && !/[？?]$/.test(t)) o.long.push(t.slice(0, 30));
      let why = '';
      if (!scrolls(cs) && (clips(cs) || cs.webkitLineClamp !== 'none' || cs.textOverflow === 'ellipsis') && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) why = '自分の箱';
      if (!why) for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) { const as = getComputedStyle(a); if (!clips(as)) continue; if (scrolls(as)) break; const ar = a.getBoundingClientRect(); if (r.bottom > ar.bottom + 2 || r.top < ar.top - 2 || r.right > ar.right + 2 || r.left < ar.left - 2) { why = '親'; break; } }
      if (!why && (r.right > W + 1)) why = '画面の外';
      if (why) o.cut.push(why + ' ' + nm(el) + '「' + t.slice(0, 14) + '」');
    }
    const rad = cs.borderTopLeftRadius; if (rad !== '0px' && (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || bt > 0)) o.radius[rad] = (o.radius[rad] || 0) + 1;
  }
  // 下の方で隠れる押す所（画面の下にはみ出している主なボタン）
  o.below = [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); if (r.width < 1) return false; const c = getComputedStyle(b); if (c.display === 'none' || c.visibility === 'hidden') return false; return r.top >= H - 2 && r.top < H + 400; }).map(b => b.textContent.trim().slice(0, 10)).filter(Boolean).slice(0, 6);
  o.scrollH = Math.round(document.scrollingElement.scrollHeight);
  for (const k of ['left', 'grad', 'small', 'emoji', 'tiny', 'cut', 'wide', 'long']) o[k] = [...new Set(o[k])];
  return o;
};
// 作る画面で測る: マスの番号と字が重なるか・字が切れるか・切り替えの高さ・小さな盤の文字
const measure = () => {
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; };
  const cells = [...document.querySelectorAll('.pbg-num .pbg-cell')].filter(c => c.offsetParent).map(c => {
    const b = c.querySelector(':scope > b'), s = c.querySelector(':scope > span'); const rb = b && b.getBoundingClientRect(), rs = s && s.textContent.trim() && s.getBoundingClientRect();
    let over = false; if (rb && rs) { const range = document.createRange(); range.selectNodeContents(s); for (const q of range.getClientRects()) if (q.left < rb.right && q.right > rb.left && q.top < rb.bottom && q.bottom > rb.top) over = true; }
    return { cell: R(c), no: b && b.textContent, noFs: b && getComputedStyle(b).fontSize, txt: s && s.textContent.slice(0, 16), txtFs: s && getComputedStyle(s).fontSize, cut: !!(s && s.scrollHeight > s.clientHeight + 1), over };
  });
  const map = document.querySelector('.csp-map'); const mi = map && map.querySelector('i');
  const tabs = document.getElementById('pb-style-tabs');
  return { tabs: R(tabs), tabsTxt: tabs && tabs.innerText.replace(/\s+/g, ' '), firstRow: R(document.querySelector('#pb-list .pb-row, #creator-form-container .choice-row, #creator-form-container .sort-row')), grid: R(document.querySelector('.pbg-num')), ig: R(document.getElementById('ig-wrap')),
    cells: cells.slice(0, 12), over: cells.filter(c => c.over).length, cut: cells.filter(c => c.cut).length,
    map: map && { box: R(map), fs: getComputedStyle(mi).fontSize, rad: getComputedStyle(mi).borderRadius, h: R(mi)[3] }, pop: R(document.querySelector('#cs-pop .csp-card')),
    layBtns: [...document.querySelectorAll('.grid-layout-btn, #design-grid-config-btn')].filter(e => e.offsetParent).length };
};
(async () => {
  const b = await chromium.launch();
  // ---------- 作る画面 ----------
  for (const [dev, w, h] of [['sp', 390, 844], ['sp', 375, 667], ['pc', 1280, 800]]) {
    const ctx = await b.newContext(dev === 'sp' ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
    await ctx.addInitScript({ path: FAKEFB });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => console.log(`ERR make ${w} ${e.message}`));
    await go();
    const sz = `${w}x${h}`;
    async function go() { await c.goto(APP); await c.waitForTimeout(800); if (PROTO) await c.evaluate(P.make); }
    const shot = async (n, full) => { await c.waitForTimeout(400); await c.screenshot({ path: `${OUT}/${TAG}make-${n}-${sz}.png`, fullPage: !!full }); report[`${TAG}make-${n}-${sz}`] = await c.evaluate(measure).catch(e => ({ err: e.message.slice(0, 80) })); };
    const open = async (type) => {
      await c.evaluate((t) => { App.State.currentShowId = 'S'; App.Data.createdQuestions = []; App.Data.currentDesign = {}; App.Data.currentConfig = {}; App.Ui.showView(App.Ui.views.selectType); document.querySelector(`#select-type-view .type-select-card[data-type="${t}"]`).click(); }, type);
      await c.waitForTimeout(900);
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '盤面を作る', '＋ 問題作成', '＋ 盤面を作る', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
      await c.waitForTimeout(700);
      if (await c.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => x.offsetParent && x.textContent.trim() === 'このルールで作成'); if (b) b.click(); return !!b; })) await c.waitForTimeout(900);
      await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '＋ 問題作成', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
      await c.waitForTimeout(700);
    };
    const closePop = () => c.evaluate(() => { const d = document.querySelector('#cs-pop .csp-done'); if (d) d.click(); });
    const top = () => c.evaluate(() => { const e = document.getElementById('pb-style-tabs') || document.getElementById('ig-wrap') || document.getElementById('question-text'); e?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -60); });
    const clickQ = (sel) => c.evaluate((s) => document.querySelector(s)?.click(), sel);
    const fill = (data, grid) => c.evaluate(([d, g]) => {
      const des = App.Data.currentDesign || (App.Data.currentDesign = {});
      if (g) { des.gridRows = g[0]; des.gridCols = g[1]; } else { delete des.gridRows; delete des.gridCols; }
      const cur = App.Creator._readFormDataForPreview();
      App.Creator.renderForm('multi_oral', { ...cur, ...d });
      const qt = document.getElementById('question-text'); if (qt && d.q) qt.value = d.q;
    }, [data, grid]);
    const pickCell = async (k, name) => {
      await c.evaluate((k) => document.querySelectorAll('.pbg-num .pbg-cell')[k]?.click(), k); await c.waitForTimeout(700);
      if (await c.evaluate(() => !!document.getElementById('cs-pop'))) { await shot(name + '-pop'); await closePop(); await c.waitForTimeout(400); }
      else await shot(name + '-sel');
    };
    try {
      await open('panel_quiz');
      await top(); await shot('p00-entry');
      await clickQ('#pb-form-seg [data-f="one"]'); await c.waitForTimeout(500);
      await fill({ panels: IP_A.map((a, i) => ({ label: a, pq: IP_B[i], answer: IP_C[i], pts: '' })) }, [5, 2]); await c.waitForTimeout(600);
      await top(); await shot('p01-one-head', dev === 'sp'); await pickCell(3, 'p01-one-head');
      await clickQ('#pb-front-seg [data-front="q"]'); await c.waitForTimeout(500);
      await fill({ panels: QS.map((q) => ({ label: '', pq: q, answer: QA[QS.indexOf(q)], pts: '' })) }, [3, 3]); await c.waitForTimeout(600);
      await top(); await shot('p02-one-q', dev === 'sp'); await pickCell(4, 'p02-one-q');
      await clickQ('#pb-front-seg [data-front="none"]'); await c.waitForTimeout(500);
      await top(); await shot('p03-one-none', dev === 'sp');
      // 7×7 の番号（作る画面の番号が字を押しのけないか）
      await clickQ('#pb-front-seg [data-front="a"]'); await c.waitForTimeout(300);
      await fill({ panels: Array.from({ length: 49 }, (_, i) => ({ label: i % 3 ? '' : IP_A[i % 10], pq: '', answer: MULTI[i % 9], pts: '' })) }, [7, 7]); await c.waitForTimeout(700);
      await top(); await shot('p04-7x7', dev === 'sp');
      await clickQ('#pb-lay-seg [data-lay="board"]'); await c.waitForTimeout(800);
      await top(); await shot('p05-board');
      await clickQ('#pb-lay-seg [data-lay="grid"]'); await c.waitForTimeout(800);
      await c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '消して切り替え')?.click()); await c.waitForTimeout(600);
      await clickQ('#pb-form-seg [data-f="many"]'); await c.waitForTimeout(800);
      await c.evaluate(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(b => b.textContent === '消して切り替え')?.click()); await c.waitForTimeout(600);
      await fill({ q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })) }, [3, 3]); await c.waitForTimeout(600);
      await top(); await shot('p06-many', dev === 'sp'); await pickCell(2, 'p06-many');
      await fill({ q: '人気のカフェ ランキング', panels: MULTI.slice(0, 6).map((a, i) => ({ label: `${i + 1}位`, answer: a, pts: '' })) }, [2, 3]); await c.waitForTimeout(600);
      await top(); await shot('p07-many-rank', dev === 'sp');
      if (dev === 'sp') { await c.evaluate(() => document.querySelector('[data-cm-sheet=design]')?.click()); await c.waitForTimeout(700); await shot('p09-design'); }
      else { await c.evaluate(() => { const t = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'デザイン'); if (t) t.click(); }); await c.waitForTimeout(500);
        await c.evaluate(() => { const t = [...document.querySelectorAll('button, [role=tab]')].find(b => b.offsetParent && b.textContent.trim() === '枠・背景'); if (t) t.click(); }); await c.waitForTimeout(500); await shot('p09-design'); }
      await go();
    } catch (e) { console.log('STOP panel', w, e.message.slice(0, 160)); await go(); }
    const setGrid = async (r, k) => { await c.evaluate(([r, k]) => { const a = document.getElementById('ig-rows'), b = document.getElementById('ig-cols'); if (!a || !b) return; a.value = r; b.value = k; b.dispatchEvent(new Event('change', { bubbles: true })); }, [r, k]); await c.waitForTimeout(600); };
    for (const [kind, q, items, sel] of [['choice', '2025年に開かれた大阪・関西万博で、最も多くの人が並んだと言われるパビリオンは？', ['アメリカ館', 'イタリア館（ミケランジェロの彫刻が来た）', 'フランス館', '住友館'], '.choice-text-input'], ['sort', '古い順に並べて', ['平安時代に建てられた寺', '鎌倉', '室町', '江戸'], '.row-input']]) {
      try {
        await open(kind);
        await c.evaluate(([q, items, sel]) => { const qt = document.getElementById('question-text'); if (qt) qt.value = q; items.forEach((t, i) => { const el = document.querySelectorAll('#creator-form-container ' + sel)[i]; if (el) { el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); } }); }, [q, items, sel]);
        await top(); await shot(`${kind}-1`, dev === 'sp');
        await setGrid(2, 2); await c.evaluate((sel) => document.querySelectorAll('#creator-form-container ' + sel)[1]?.focus(), sel); await c.waitForTimeout(400);
        await top(); await shot(`${kind}-2x2`, dev === 'sp');
        if (dev === 'sp') { await c.evaluate(() => document.querySelectorAll('#ig-wrap .pbg-cell[data-i]')[2]?.click()); await c.waitForTimeout(700); await shot(`${kind}-2x2-pop`); await closePop(); await c.waitForTimeout(400); }
        await setGrid(1, 4); await top(); await shot(`${kind}-1x4`, dev === 'sp');
        if (dev === 'sp') { await c.evaluate(() => document.querySelector('[data-cm-sheet=design]')?.click()); await c.waitForTimeout(700); await shot(`${kind}-design`); }
        else { await c.evaluate(() => { const t = [...document.querySelectorAll('button')].find(b => b.offsetParent && b.textContent.trim() === 'デザイン'); if (t) t.click(); }); await c.waitForTimeout(500);
          await c.evaluate(() => { const t = [...document.querySelectorAll('button, [role=tab]')].find(b => b.offsetParent && b.textContent.trim() === '枠・背景'); if (t) t.click(); }); await c.waitForTimeout(500); await shot(`${kind}-design`); }
        await go();
      } catch (e) { console.log('STOP', kind, w, e.message.slice(0, 160)); await go(); }
    }
    await ctx.close();
  }
  // ---------- 遊ぶ画面（お試し）----------
  const CASES = {
    head: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, panelQ: true, panelFront: 'a', q: 'ニュースのパネル', panels: IP_A.map((a, i) => ({ label: a, pq: IP_B[i], answer: IP_C[i], pts: 10 })), c: IP_C, correct: IP_C, design: { gridRows: 5, gridCols: 2 } }] },
    front_q: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, panelQ: null, panelFront: 'q', q: '日本一のパネル', panels: QS.map((q, i) => ({ label: '', pq: q, answer: QA[i], pts: 10 })), c: QA, correct: QA, design: { gridRows: 3, gridCols: 3 } }] },
    none: { conf: { mode: 'nominate' }, qs: [{ type: 'multi_oral', panel: true, panelQ: true, panelFront: 'none', q: '日本一のパネル', panels: QS.map((q, i) => ({ label: '', pq: q, answer: QA[i], pts: 10 })), c: QA, correct: QA, design: { gridRows: 3, gridCols: 3 } }] },
    many: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', panel: true, panelSay: true, q: '日本の大企業を答えて', panels: MULTI.map(a => ({ label: '', answer: a, pts: '' })), c: MULTI, correct: MULTI, design: { gridRows: 3, gridCols: 3 } }] },
    oldlist: { conf: { mode: 'turn' }, qs: [{ type: 'multi_oral', q: '2024年に新しくなった日本の紙幣の肖像の人物をすべて', c: ['渋沢栄一', '津田梅子', '北里柴三郎'], correct: ['渋沢栄一', '津田梅子', '北里柴三郎'] }] },
    choice: { conf: { mode: 'normal' }, qs: [{ type: 'choice', q: '2025年に開かれた大阪・関西万博で、最も多くの人が並んだと言われるパビリオンはどれ？', c: ['アメリカ館', 'イタリア館', 'フランス館', '住友館'], correct: [1], correctIndex: 1, shuffle: false, design: { gridRows: 2, gridCols: 2 } }] },
    sort: { conf: { mode: 'normal' }, qs: [{ type: 'sort', q: '次の出来事を古い順に', c: ['東京オリンピック（1回目）', '大阪万博（1回目）', '東海道新幹線の開業', '札幌オリンピック'], correct: 'CABD', design: { gridRows: 2, gridCols: 2 } }] },
  };
  const SHOTS = [['pl', 390, 844], ['pl', 375, 667], ['pl', 1280, 800], ['host', 390, 844], ['mon', 1280, 800], ['mon', 1920, 1080]];
  const SEL = { pl: '.tr-f-pl', host: '.tr-f-host', mon: '.tr-f-mon' };
  for (const kind of (process.env.KINDS || Object.keys(CASES).join(',')).split(',')) {
    const cs = CASES[kind];
    const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', kind, e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    try {
      await p.goto(APP); await p.waitForTimeout(800);
      await p.evaluate((cs) => { Math.random = (() => { let s = 7; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); })(); window.App.State.currentShowId = 'S'; window.App.Trial.begin(cs.conf, cs.qs); }, cs);
      await p.waitForTimeout(3500);
      await p.addStyleTag({ content: '#trial-ov,#trial-ov *{transform:none!important;filter:none!important;contain:none!important} #trial-ov iframe.au{position:fixed!important;left:0!important;top:0!important;z-index:2147483647!important;visibility:visible!important;opacity:1!important}' });
      let lastSig = ''; let scene = 0;
      for (let i = 0; i < 14 && scene < 6; i++) {
        const bar = await p.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b')].map(x => x.textContent.trim()).join(' / ') + ' | ' + ((document.querySelector('#trial-ov .tr-hint') || {}).textContent || ''));
        if (bar !== lastSig) {
          lastSig = bar;
          const id = `${TAG}${kind}-${String(scene).padStart(2, '0')}`; scene++;
          report[id] = { bar, shots: {} };
          for (const [who, w, h] of SHOTS) {
            await p.evaluate(([sel, w, h]) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.add('au'); f.style.setProperty('width', w + 'px', 'important'); f.style.setProperty('height', h + 'px', 'important'); }, [SEL[who], w, h]);
            if (PROTO) for (const f of p.frames()) { if (f === p.mainFrame()) continue; await f.evaluate((css) => { if (!document.getElementById('tf2-proto')) { const st = document.createElement('style'); st.id = 'tf2-proto'; st.textContent = css; document.head.appendChild(st); } }, P.playCss).catch(() => {}); }
            await p.waitForTimeout(700);
            await p.screenshot({ path: `${OUT}/${TAG}${id}-${who}-${w}x${h}.png`, clip: { x: 0, y: 0, width: w, height: h } }).catch(() => {});
            const fr = p.frames().find(f => f.url() && (who === 'pl' ? /autoName/ : who === 'mon' ? /vcode=/ : /testHost=/).test(f.url()));
            report[id].shots[`${who}-${w}x${h}`] = fr ? await fr.evaluate(audit).catch(e => ({ err: e.message.slice(0, 60) })) : { err: 'no frame' };
            if (fr && (who === 'mon' || who === 'pl')) report[id].shots[`${who}-${w}x${h}`].cellTxt = await fr.evaluate(() => [...document.querySelectorAll('.pbv-panel, .pbp-panel')].slice(0, 10).map(x => x.innerText.replace(/\s+/g, ' ').trim())).catch(() => null);
            await p.evaluate((sel) => { const f = document.querySelector('#trial-ov ' + sel); f.classList.remove('au'); f.style.removeProperty('width'); f.style.removeProperty('height'); }, SEL[who]);
          }
          await p.waitForTimeout(500);
        }
        if (/もう一度/.test(bar)) break;
        const did = await p.evaluate(() => {
          const bs = [...document.querySelectorAll('#trial-ov .tr-b')];
          const nom = bs.find(x => /あなた を指名/.test(x.textContent)); if (nom) { nom.click(); return 'nom'; }
          const okb = bs.find(x => /〇/.test(x.textContent)); if (okb && window.__picked) { window.__picked = false; okb.click(); return 'ok'; }
          return '';
        });
        const pf = p.frames().find(f => /autoName/.test(f.url()));
        if (!did && pf) {
          const r = await pf.evaluate(() => {
            const pc = [...document.querySelectorAll('#player-panelboard .pbp-panel')].find(x => x.offsetParent && !x.disabled && !x.classList.contains('sel')); if (pc) { pc.click(); return 'panel'; }
            const a = [...document.querySelectorAll('#player-input-container button, #player-game-view .answer-btn')].find(x => !x.disabled && x.offsetParent && !/変更|やり直す/.test(x.textContent)); if (a && !window.__ans) { window.__ans = true; a.click(); return 'ans'; }
            return '';
          }).catch(() => '');
          if (r === 'panel') await p.evaluate(() => { window.__picked = true; });
          if (r) { await p.waitForTimeout(1500); continue; }
        }
        if (!did) await p.evaluate(() => { const bs = [...document.querySelectorAll('#trial-ov .tr-b')]; (bs.find(x => /〇/.test(x.textContent)) || bs[0])?.click(); });
        if (pf) await pf.evaluate(() => { window.__ans = false; }).catch(() => {});
        await p.waitForTimeout(2600);
      }
    } catch (e) { console.log('STOP', kind, e.message.slice(0, 160)); }
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/${TAG}report.json`, JSON.stringify(report, null, 1));
  console.log('done', Object.keys(report).length);
  await b.close();
})();
