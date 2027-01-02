/* =========================================================
 * deck_edit.js — 形式「フリー」の作る画面（スマホ・タブレット・PCで同じ1つ）
 *
 * 中身は App.Data.createdQuestions（画面の並び）と App.Data.currentDesign だけ。ここに写しは持たない。保存・下書き・
 *   「保存していない変更があります」・リハーサルは、ほかの形式と同じ App.Creator の道を通る。
 * 開く所は1つ: Creator.renderForm('deck')（新しいセット・保存したセット・下書きの復元、どれもここを通る）→ open()。
 *   開いている間は、問題を1問ずつ書く今までの画面（行・プレビュー・一覧の描き直し）を動かさない（一番下の差し込み）。
 * どの操作も、終わりに done() を1回呼ぶ。数をそろえる（選択肢と札）・元に戻すの記録・描き直し・下書きは、みなここから。
 * デザインの欄は、ほかの形式と同じ host_design.js の欄をそのまま借りる（borrow）。
 *
 * 同じ画面を、ふつうの形式のデザイン「配置 › 自由」（place.js）でも使う: App.DeckEdit.place()。違うのは pl がある間だけの次の所
 *   ・画面は今の1問だけ（並び・再生・保存は出さない）。組んだ物は design.put（全部の問題）か Place.own（この問題だけ）に、そのまま入る
 *   ・問題文・選択肢・写真・正解・番号は、場所と見た目だけ（中身は書く画面）。見出しは PT、足す物は PBODY.add
 * =======================================================*/
window.App = window.App || {};
(function () {
const Deck = App.Deck, { W, H, SHAPE, LOOK, TONE, arr, esc } = Deck;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const IC = {
    front: 'M12 4v10M8 8l4-4 4 4M5 18h14', rear: 'M12 20V10M8 16l4 4 4-4M5 6h14', rot: 'M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4',
    l: 'M4 4v16M8 8h12M8 15h8', c: 'M12 4v16M6 8h12M8 15h8', r: 'M20 4v16M4 8h12M8 15h8', t: 'M4 4h16M8 8v12M15 8v8', m: 'M4 12h16M8 6v12M15 8v8', b: 'M4 20h16M8 4v12M15 8v8',
    al: 'M5 6h14M5 11h9M5 16h12', ac: 'M5 6h14M7.5 11h9M6 16h12', ar: 'M5 6h14M10 11h9M7 16h12', up: 'M6 14l6-6 6 6', dn: 'M6 10l6 6 6-6', lf: 'M14 6l-6 6 6 6', rt: 'M10 6l6 6-6 6',
};
const ic = (n, s = 22) => (IC[n] ? `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[n]}"/></svg>` : App.Icons.svg(n, s));

// ---------- 置く物。ph は「ここに書く」の字で、作る画面だけに薄く出る（モニターには出ない） ----------
let uid = 0;
const id = () => 'i' + Date.now().toString(36) + (uid++).toString(36);
const put = (k, x, y, w, h, o) => ({ id: id(), k, x, y, w, h, ...o });
const T = (ph, look, x, y, w, h, o) => put('text', x, y, w, h, { t: '', ph, look, ...o });
const I = (x, y, w, h, o) => put('img', x, y, w, h, o);
const S = (s, x, y, w, h, o) => put('shape', x, y, w, h, { s, ...o });
const C = (i, x, y, w, h) => put('choice', x, y, w, h, { i });
const mk = (items, kind = 'none') => { const q = { type: 'slide', q: '', isQNumHidden: true, shuffle: false, dk: { v: 1, items } }; setKind(q, kind); return q; };
const FOUR = [[80, 400], [820, 400], [80, 630], [820, 630]];
const KATA = [
    ['白紙', () => mk([])],
    ['見出し', () => mk([T('第1ステージ', 'band', 380, 250, 840, 130), T('見出し', 'ink', 160, 400, 1280, 250)])],
    ['問題', () => mk([T('問題文', 'plate', 110, 200, 1380, 330), T('正解', 'row', 400, 620, 800, 170, { on: 'ans', fx: 'pop', bg: 'good' })], 'buzz')],
    ['写真と問題', () => mk([T('問題文', 'plate', 80, 70, 1440, 200), I(400, 320, 800, 450, { frame: true })], 'buzz')],
    ['4択', () => mk([T('問題文', 'plate', 80, 70, 1440, 250), ...FOUR.map(([x, y], i) => C(i, x, y, 700, 170))], 'choice')],
    ['2枚くらべ', () => mk([T('問題文', 'plate', 80, 50, 1440, 160), I(80, 270, 700, 525, { frame: true }), I(820, 270, 700, 525, { frame: true })], 'buzz')],
    ['ヒント順', () => mk([T('問題文', 'plate', 80, 60, 1440, 180), ...[1, 2, 3].map(n => T(`ヒント${n}`, 'row', 80, 130 + n * 160, 900, 130, { on: n, fx: 'slide' })), I(1060, 290, 440, 440)], 'buzz')],
    ['得点', () => mk([T('ここまでの得点', 'plate', 300, 60, 1000, 150), put('score', 340, 270, 920, 540)])],
];
// 足す時の大きさ
const NEW = { ink: [1000, 200], plate: [1200, 240], row: [800, 150], tag: [520, 110], band: [900, 120], ball: [180, 180], line: [700, 24], burst: [W, H], arrow: [380, 240], talk: [560, 360], shape: [320, 320], img: [800, 450], score: [440, 480], name: [600, 150] };
const mid = (k) => { const [w, h] = NEW[k]; return [(W - w) / 2, (H - h) / 2, w, h]; };

// ---------- 答え方 ----------
// 判定・得点に使う値は q の側（q.c・q.correct・q.points）だけ。使っていない答え方の書きかけは dk にしまい、戻した時に出す
const setOk = (q, i) => { q.correctIndex = Math.max(0, Math.min(arr(q.c).length - 1, i)); q.correct = [q.correctIndex]; };
const setKind = (q, k) => {
    const d = q.dk, was = Deck.kind(q), n = Deck.steps(q);
    if (was === 'choice') { d.c = arr(q.c); d.ok = Number(q.correctIndex) || 0; }
    if (was === 'buzz') d.a = String(arr(q.correct)[0] || '');
    if (was !== 'none') d.pt = Number(q.points) || 0;
    ['c', 'correct', 'correctIndex', 'points'].forEach(x => delete q[x]);
    q.type = { none: 'slide', buzz: 'free_oral', choice: 'choice' }[k];
    q.isResHidden = k !== 'buzz'; q.isAnsHidden = k === 'none';
    if (k === 'buzz') { q.correct = [d.a || '']; delete d.a; }
    if (k === 'choice') { q.c = d.c && d.c.length ? d.c : ['', '', '', '']; setOk(q, d.ok || 0); delete d.c; delete d.ok; }
    if (k !== 'none') { q.points = d.pt === undefined ? 10 : d.pt; delete d.pt; }
    else d.items.forEach(i => { if (i.on === 'ans') i.on = Math.min(9, n + 1); if (i.off === 'ans') delete i.off; }); // 正解の場面が無いので、最後に出す
};
// 選択肢の数と、画面の上の札の数を、いつも同じにする
const room = (q, n) => { // 札どうしが重ならない、空いた所へ
    const o = q.dk.items.filter(i => i.k !== 'img' && !(i.k === 'shape' && i.w > 1200)), one = o.find(i => i.k === 'choice'), put4 = Math.max(0, q.c.length - o.filter(i => i.k === 'choice').length);
    const free = (w, h) => { const r = []; for (const [a, b] of [[300, H - 20], [20, 300]]) for (let y = a; y + h <= b; y += 10) for (const x of [80, W - 80 - w]) { const t = [x, y, w, h]; if (![...o, ...r.map(([x0, y0, w0, h0]) => ({ x: x0, y: y0, w: w0, h: h0 }))].some(i => x < i.x + i.w + 16 && i.x < x + w + 16 && y < i.y + i.h + 10 && i.y < y + h + 10)) r.push(t); } return r; };
    for (const [w, h] of one ? [[one.w, one.h]] : [[700, 140], [700, 100], [700, 80], [460, 80]]) { const r = free(w, h); if (r.length >= (one ? 1 : put4)) return r[0]; } // 残りが全部入る、一番大きい札で
    return [80 + n * 40, 300 + n * 40, one ? one.w : 700, one ? one.h : 140];
};
const tidy = (q) => {
    q.dk.items = arr(q.dk.items).filter(Boolean);
    if (Deck.kind(q) === 'choice') {
        q.c = arr(q.c);
        q.dk.items = q.dk.items.filter(i => i.k !== 'choice' || i.i < q.c.length);
        q.c.forEach((_, i) => { if (!q.dk.items.some(x => x.k === 'choice' && x.i === i)) q.dk.items.push(C(i, ...room(q, i))); });
        setOk(q, Number(q.correctIndex) || 0);
    }
    q.q = Deck.titleOf(q);
};
const dropItem = (q, it) => {
    q.dk.items = q.dk.items.filter(i => i !== it);
    if (it.k !== 'choice') return;
    q.c.splice(it.i, 1);
    q.dk.items.forEach(i => { if (i.k === 'choice' && i.i > it.i) i.i--; });
    setOk(q, q.correctIndex > it.i ? q.correctIndex - 1 : q.correctIndex);
    if (!q.c.length) setKind(q, 'none');
};

// ---------- 今の様子と「元に戻す」。写真の文字列は写さず、同じ物を指す ----------
const copy = (v) => (Array.isArray(v) ? v.map(copy) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x)])) : v);
let cur = 0, sel = null, past = [], next = [], now = null, lastKey = null, clip = null, root = null;
let pl = null; // 「配置 › 自由」で組んでいる間: { qs 全部の問題, at 見せている問題, draft 書いている途中の問題の番号（無ければ -1）, add その問題はこれから足す物か, conf, decor, q, kind, num, s deck.js に渡す形 }
const Place = App.Place, FREE = ['text', 'img', 'shape', 'score', 'name']; // 足した物（複製・コピーができる）
// 「この問題だけ」の形の置き場: 書いている途中の問題は Place.own（追加・更新の時に問題へ入る）、ほかは問題そのもの
const real = (i) => (pl.add && i > pl.draft ? i - 1 : i);
const own = (i) => (i === pl.draft ? Place.own : (Q()[real(i)] || {}).put) || null;
const setOwn = (i, v) => { if (i === pl.draft) Place.own = v; else if (Q()[real(i)]) { if (v) Q()[real(i)].put = v; else delete Q()[real(i)].put; } };
const src = () => own(pl.at) || design().put;
const usable = (i) => !!pl.qs[i] && !!Place.fits(pl.qs[i], pl.conf);
const bind = (i = pl.at) => { // 足りない物は空いた所に見せておく（動かした時に、組んだ形へ入る）
    pl.at = i; pl.q = App.MonitorStage.prepare(pl.qs[i], pl.conf); pl.kind = Place.fits(pl.q, pl.conf); pl.num = `第${App.RuleEngine.qNo(i, pl.conf.qNumBase)}問`;
    const s = src(); pl.s = Place.slide(pl.q, pl.kind, Place.whole(arr(s.items).filter(Boolean), pl.q, pl.kind, arr(s.no)));
};
const tab = { none: 'add', text: 'text', img: 'img', shape: 'shape', choice: 'text', name: 'put', score: 'put' };
const Q = () => App.Data.createdQuestions, slide = () => (pl ? pl.s : Q()[cur]), design = () => App.Data.currentDesign, item = () => (slide() ? slide().dk.items.find(i => i.id === sel) || null : null);
const snap = () => (pl ? { put: copy(design().put), own: pl.qs.map((_, i) => copy(own(i))), at: pl.at } : { q: copy(Q()), d: copy(design()), cur });
const go = (a, b, back) => {
    if (!a.length) return;
    const from = now; b.push(now); now = a.pop(); lastKey = null;
    if (pl) { design().put = copy(now.put); now.own.forEach((v, i) => setOwn(i, copy(v))); bind((back ? from : now).at); if (!item()) sel = null; all(); return; }
    App.Data.createdQuestions = copy(now.q);
    cur = Math.min((back ? from : now).cur, Q().length - 1); // 変わった画面を見せる。選んでいる物は、残っていれば選んだまま
    if (!item()) sel = null;
    const d = design(); Object.keys(d).forEach(k => delete d[k]); Object.assign(d, copy(now.d)); // デザインの欄が同じ物を持っているので、入れ替えずに書き戻す
    E.rev++; all();
};
// 変えた後に1回。key が前と同じ間は、続けて打った・続けて押したとして1回分にまとめる
const done = (key, o = {}) => {
    if (pl) src().items = pl.s.dk.items; else tidy(slide());
    if (!key || key !== lastKey) { past.push(now); if (past.length > 100) past.shift(); }
    next = []; lastKey = key || null; now = snap(); E.rev++;
    if (o.all) { all(); return; }
    stage(); if (!pl) thumb(cur); if (o.panel === false) tools(); else panel();
    App.CreatorDraft.saveSoon();
};

// ---------- 画面 ----------
let st, ov, pn, tabsEl, ls, pad, cv, ds, sc, file;
const build = () => {
    root = document.createElement('div'); root.id = 'deck-ed';
    root.innerHTML = `<header class="de de-h"><button type="button" class="de-ib" data-a="close" aria-label="戻る">${ic('chevron')}</button><button type="button" class="de-name" data-a="name"></button><h3 class="de-ttl">配置</h3><span class="de-sp"></span>
        <button type="button" class="de-ib" data-a="undo" aria-label="元に戻す">${ic('undo')}</button><button type="button" class="de-ib de-redo" data-a="redo" aria-label="やり直す">${ic('undo')}</button>
        <button type="button" class="de-tx" data-a="play" aria-label="再生">${ic('play', 20)}<span>再生</span></button><button type="button" class="de-tx de-wide" data-a="rehearse">リハーサル</button><button type="button" class="de-save" data-a="save">保存</button><button type="button" class="de-tx de-fin" data-a="fin">完了</button></header>
        <div class="de de-sc"></div>
        <div class="de de-mid" data-noswipe><div class="de-pad"><div class="de-cv"><div class="de-st"></div><div class="de-ov"></div></div></div></div>
        <div class="de de-tabs" role="tablist"></div><div class="de de-pn"></div><div class="de-ds hidden"></div>
        <nav class="de de-strip" data-noswipe><div class="de-ls"></div><button type="button" class="de-add" data-a="newslide" aria-label="画面を追加">${ic('plus')}</button></nav>
        <input type="file" accept="image/*" class="hidden">`;
    document.getElementById('creator-view').append(root);
    [st, ov, pn, tabsEl, ls, pad, cv, ds, sc] = ['st', 'ov', 'pn', 'tabs', 'ls', 'pad', 'cv', 'ds', 'sc'].map(c => $('.de-' + c, root));
    file = $('input[type=file]', root);
    wire();
};
const look = (o) => ({ design: design(), edit: true, ...(pl ? { conf: pl.conf, num: pl.num } : {}), ...o });
const fitStage = () => {
    const b = $('.de-mid', root).getBoundingClientRect(), p = innerHeight > innerWidth ? 12 : 24, w = Math.min(b.width - p * 2, (b.height - p * 2) * 16 / 9);
    if (w > 0) { cv.style.width = w + 'px'; cv.style.height = w * 9 / 16 + 'px'; }
};
const z = () => cv.clientWidth / W;
const show = () => Deck.draw(st, slide(), look(pl ? { decor: pl.decor } : {}));
const stage = () => { show(); marks(); };
const badge = (v) => (v === 'ans' ? '正解' : String(v));
const marks = (guides = []) => {
    const it = item(), k = z(), seen = {}; let h = '';
    guides.forEach(l => { h += l.v != null ? `<i class="de-gd v" style="left:${l.v * k}px"></i>` : `<i class="de-gd h" style="top:${l.h * k}px"></i>`; });
    if (tabOf() === 'on') Deck.live(slide()).forEach(i => { if (i.on || i.off) { const p = i.x + ',' + i.y; seen[p] = (seen[p] ?? -1) + 1; h += `<u style="left:${Math.max(0, i.x) * k}px;top:${Math.max(0, i.y) * k + 24 * seen[p]}px">${i.on ? badge(i.on) : ''}${i.off ? '→' + badge(i.off) : ''}</u>`; } });
    if (it) {
        const w = it.w * k, hh = it.h * k, free = it.k !== 'img';
        h += `<div class="de-sl" style="left:${it.x * k}px;top:${it.y * k}px;width:${w}px;height:${hh}px;transform:rotate(${it.r || 0}deg)">${(w > 84 && hh > 50 ? ['nw', 'ne', 'sw', 'se'] : ['se']).map(c => `<s data-h="${c}"></s>`).join('')}${free && w > 130 ? '<s data-h="e"></s><s data-h="w"></s>' : ''}${free && hh > 90 && w > 84 ? '<s data-h="s"></s><s data-h="n"></s>' : ''}<s data-h="rot">${ic('rot', 14)}</s></div>`;
    }
    ov.innerHTML = h;
    // つまみが舞台の外へ出て押せない時は、内側へ寄せる
    const B = cv.getBoundingClientRect(), m0 = 11;
    if (it && !it.r) $$('.de-sl s', ov).forEach(s => { const r = s.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = Math.max(B.left - m0, Math.min(B.right + m0, x)) - x, dy = Math.max(B.top - m0, Math.min(B.bottom + m0, y)) - y; if (dx || dy) s.style.translate = `${dx}px ${dy}px`; });
};
const thumb = (i) => { const d = ls.children[i]; if (!d) return; Deck.draw(d.firstChild, Q()[i], look({ small: true })); d.classList.toggle('bad', App.QuizCheck.missing(Q()[i]).length > 0); };
const strip = () => {
    while (ls.children.length > Q().length) ls.lastChild.remove();
    while (ls.children.length < Q().length) { const d = document.createElement('div'); d.className = 'de-th'; d.innerHTML = '<div class="de-ts"></div><em></em>'; d.setAttribute('role', 'button'); d.tabIndex = 0; ls.append(d); }
    Q().forEach((q, i) => { const d = ls.children[i]; d.dataset.i = i; d.classList.toggle('on', i === cur); d.setAttribute('aria-label', `画面${i + 1}`); d.lastChild.textContent = i + 1; thumb(i); });
};
const reveal = () => { const d = ls.children[cur]; if (d) ls.scrollTo({ left: d.offsetLeft - ls.clientWidth / 2 + 50, top: d.offsetTop - ls.clientHeight / 2 + 40, behavior: 'smooth' }); };
const kind = () => (item() ? item().k : 'none');
const PUT = ['put', '配置'], ON = ['on', '順番'];
const TABS = { none: [['add', '追加'], ['ans', '解答'], ['design', 'デザイン']], text: [['text', '文字'], PUT, ON], img: [['img', '画像'], PUT, ON], shape: [['shape', '図形'], PUT, ON], choice: [['text', '文字'], PUT, ON], name: [PUT], score: [PUT, ON] };
// 「配置 › 自由」の見出し。足した物が出るのは「最初から」と「正解の時」の2つだけ（2027-01-02 持ち主「はい」）
const WORD = ['text', '文字'], LATE = ['on', '出る時'];
const PT = { none: [['add', '追加']], text: [WORD, PUT, LATE], img: [['img', '画像'], PUT, LATE], shape: [['shape', '図形'], PUT, LATE], name: [PUT], score: [PUT, LATE], q: [PUT, WORD], title: [PUT, WORD], num: [PUT, WORD], ans: [PUT, WORD, ['on', '動き']], choice: [PUT, WORD], photo: [PUT, ['img', '画像']] };
const ptab = {};
const tabsNow = () => (pl ? PT : TABS)[kind()], tabMem = () => (pl ? ptab : tab);
const tabOf = () => { const l = tabsNow().map(t => t[0]), t = tabMem()[kind()]; return l.includes(t) ? t : l[0]; };
const canWrite = (k) => (pl ? k === 'text' : ['text', 'choice'].includes(k));

// ---------- 下（PCは右）の欄 ----------
const btn = (a, v, inner, o = {}) => `<button type="button" data-a="${a}"${v !== undefined ? ` data-v="${esc(v)}"` : ''}${o.cls || o.on ? ` class="${o.cls || ''}${o.on ? ' on' : ''}"` : ''}${o.l ? ` aria-label="${o.l}"` : ''}${o.on !== undefined ? ` aria-pressed="${!!o.on}"` : ''}${o.st ? ` style="${o.st}"` : ''}${o.off ? ' disabled' : ''}>${inner}</button>`;
const seg = (a, l, v) => `<div class="de-seg">${l.map(([k, n, tip]) => btn(a, k, n, { on: String(k) === String(v), l: tip })).join('')}</div>`;
const row = (n, b) => `<div class="de-rw">${n ? `<span>${n}</span>` : ''}${b}</div>`;
const step = (a, d, v) => `<div class="de-stp">${btn(a, -d, '−', { l: '減らす' })}${v}${btn(a, d, '＋', { l: '増やす' })}</div>`;
const OWN = ['#ffffff', '#111111', '#e0141e', '#1560d8', '#0b8a3e', '#ff8fb8'];
const sw = (a, v, auto, label) => {
    const list = [...Object.keys(TONE), ...OWN], free = v && !list.includes(v);
    return `<div class="de-sw">${auto ? btn(a, '', '自動', { cls: 'auto', on: !v }) : ''}${list.map(c => btn(a, c, '', { on: v === c, l: label, st: `--w:${Deck.color(c)}` })).join('')}${btn('anycol', a, '', { cls: 'any', on: !!free, l: '好きな色', st: free ? `--w:${v}` : '' })}</div>`;
};
const tg = (a, on, label, v) => `<button type="button" class="de-tg${on ? ' on' : ''}" data-a="${a}"${v !== undefined ? ` data-v="${v}"` : ''} role="switch" aria-checked="${!!on}" aria-label="${label}"></button>`;
const tile = (a, v, n, it, on) => btn(a, v, `<div class="de-mn" data-mini='${esc(JSON.stringify(it))}'></div><span>${n}</span>`, { on });
// 小さな見本は、舞台の半分（800×450）の大きさの所に描く
const half = (it, w, h) => ({ ...it, x: (W - w * 2) / 2, y: (H - h * 2) / 2, w: w * 2, h: h * 2 });
const LK = { ink: [500, 200], plate: [640, 260], row: [560, 180], tag: [420, 170], band: [560, 170], ball: [230, 230] };
const say = (look, t, o) => ({ ...T('', look), t, ...o });
const shapes = (a, v) => Object.entries(SHAPE).map(([k, x]) => tile(a, k, x[0], half(S(k), ...(k === 'line' ? [400, 40] : [260, 260])), v ? v === k : undefined)).join('');
// 文字の見た目（al … 揃えがあるか、bg … 地があるか）・画像の見た目
const WORDS = (it, al, bg) => `${row('大きさ', step('fs', 6, `<b>${it.fs ? Math.round(it.fs) : '自動'}</b>`) + (it.fs ? btn('fs', 0, '自動', { cls: 'de-auto' }) : ''))}${al ? row('揃え', seg('al', [['l', ic('al'), '左寄せ'], ['c', ic('ac'), '中央'], ['r', ic('ar'), '右寄せ']], it.al || 'c')) : ''}
            ${row('文字の色', sw('col', it.col, true, '文字の色'))}${bg ? row('地の色', sw('bg', it.bg, true, '地の色')) : ''}
            <h4>書体</h4><div class="de-ft">${btn('font', '', 'テーマ', { on: !it.font })}${Object.entries(App.Themes.FONTS).filter(([f]) => f).map(([f, v]) => { App.Themes.previewFont(f); return btn('font', f, v.name, { on: it.font === f, st: `font-family:${(App.Themes.fontCss(f) || 'inherit').replace(/"/g, "'")}` }); }).join('')}</div>`;
const FRAME = (it) => `${row('形', seg('shape', [['rect', '四角'], ['round', '角丸'], ['circle', '丸']], it.shape || 'rect'))}${row('収め方', seg('fit', [['cover', 'いっぱい'], ['contain', '全体']], it.fit || 'cover'))}${row('枠', tg('frame', it.frame, '枠'))}`;
const BODY = {
    add: (q) => `<div class="de-gr">${Object.entries(LOOK).map(([l, n]) => tile('addtext', l, n, half(say(l, { ball: '1', plate: '問題' }[l] || 'あいう'), ...LK[l]))).join('')}
        ${btn('addimg', undefined, `<div class="de-mn de-ic">${ic('image', 30)}</div><span>画像</span>`)}${shapes('addshape')}
        ${tile('addpart', 'score', '得点', half(put('score'), 440, 390))}${Deck.kind(q) === 'buzz' ? tile('addpart', 'name', '押した人', half(say('row', 'さくら', { bg: 'good' }), 540, 170)) : ''}</div>`,
    ans: (q) => {
        const k = Deck.kind(q), abc = (i) => App.ChoiceLabel(i, design().cPrefixType); let h = seg('kind', [['none', '画面だけ'], ['buzz', '早押し'], ['choice', '選択']], k);
        if (k === 'buzz') h += `<label class="de-rw"><span>正解</span><input type="text" id="de-a" data-in="a" value="${esc(arr(q.correct)[0])}" placeholder="${esc(Deck.onScreen(q))}"></label>`;
        if (k === 'choice') h += `<div class="de-ch">${q.c.map((c, i) => `<div>${btn('ok', i, q.correctIndex === i ? ic('check', 20) : abc(i), { on: q.correctIndex === i, l: `${abc(i)}を正解に` })}<input type="text" id="de-c${i}" data-in="c" data-i="${i}" value="${esc(c)}" aria-label="選択肢${abc(i)}">${btn('delc', i, ic('wrong', 18), { cls: 'de-ib', l: '消す' })}</div>`).join('')}${btn('addc', undefined, `${ic('plus', 20)}選択肢`, { cls: 'de-more', off: q.c.length >= 6 })}</div>`;
        if (k !== 'none') h += row('正解の点', step('pt', 10, `<input type="number" min="0" max="9999" data-in="pt" data-np-label="正解の点" aria-label="正解の点" value="${Number(q.points) || 0}">`));
        return h;
    },
    text: (q, it) => {
        const ch = it.k === 'choice';
        const h = `<textarea id="de-t" data-in="t" rows="2" aria-label="文字" placeholder="${esc(ch ? `選択肢${App.ChoiceLabel(it.i, design().cPrefixType)}` : it.ph || '文字')}">${esc(ch ? q.c[it.i] : it.t)}</textarea>`;
        if (ch && !pl) return h + row('正解', tg('ok', q.correctIndex === it.i, '正解', it.i));
        return h + `<div class="de-gr de-lk">${Object.entries(LOOK).map(([l, n]) => tile('look', l, n, half(say(l, 'あ'), l === 'ball' ? 220 : 360, 220), it.look === l)).join('')}</div>
            ${WORDS(it, true, it.look !== 'ink')}`;
    },
    img: (q, it) => `${row('', btn('chimg', undefined, it.src ? '画像を変える' : '画像を選ぶ', { cls: 'de-bt' }) + btn('fullimg', undefined, '画面いっぱい', { cls: 'de-bt' }))}${FRAME(it)}`,
    shape: (q, it) => `${row('色', sw('col', it.col || SHAPE[it.s][2] || 'key', false, '色'))}<div class="de-gr de-lk">${shapes('chshape', it.s)}</div>`,
    put: (q, it) => `<div class="de-pt"><div class="de-ag">${[['l', '左に'], ['c', '左右の中央に'], ['r', '右に'], ['t', '上に'], ['m', '上下の中央に'], ['b', '下に']].map(([a, n]) => btn('align', a, ic(a), { l: n })).join('')}</div><div class="de-np">${[['0,-4', 'up', '上へ'], ['-4,0', 'lf', '左へ'], ['4,0', 'rt', '右へ'], ['0,4', 'dn', '下へ']].map(([v, n, l]) => btn('nudge', v, ic(n), { l })).join('')}</div></div>
        ${row('重なり', btn('z', 1, `${ic('front', 20)}前へ`, { cls: 'de-bt' }) + btn('z', -1, `${ic('rear', 20)}後ろへ`, { cls: 'de-bt' }))}${row('傾き', step('rot', 5, `<b>${Math.round(it.r || 0)}°</b>`))}`,
    on: (q, it) => {
        const n = Math.min(9, Deck.steps(q) + 1), ans = Deck.kind(q) !== 'none' ? [['ans', '正解']] : [], l = Array.from({ length: n }, (_, i) => [i + 1, i + 1]);
        return `<h4>出る</h4>${seg('on', [[0, '最初'], ...l, ...ans], it.on || 0)}<h4>消える</h4>${seg('off', [['', 'なし'], ...l, ...ans], it.off || '')}<h4>動き</h4>${seg('fx', Object.entries(Deck.FX), it.fx || 'none')}`;
    },
};
// 「配置 › 自由」だけの欄。無い物は BODY のまま
const MODE = ['buzz', 'turn', 'nominate', 'solo'];
const PBODY = {
    add: () => {
        const has = (k) => pl.s.dk.items.some(i => i.k === k), mini = (k, n, it) => tile('addkeep', k, n, half(it, 540, 170));
        return `<div class="de-gr">${!has('ans') && Place.answerOk(pl.q, pl.conf) ? mini('ans', '正解', say('row', '正解', { bg: 'good' })) : ''}${!has('num') ? mini('num', '番号', say('tag', '第1問')) : ''}${!has('photo') && pl.q.image ? btn('addkeep', 'photo', `<div class="de-mn de-ic">${ic('image', 30)}</div><span>写真</span>`) : ''}
        ${Object.entries(LOOK).map(([l, n]) => tile('addtext', l, l === 'plate' ? '大きい板' : n, half(say(l, l === 'ball' ? '1' : 'あいう'), ...LK[l]))).join('')}
        ${btn('addimg', undefined, `<div class="de-mn de-ic">${ic('image', 30)}</div><span>画像</span>`)}${shapes('addshape')}
        ${tile('addpart', 'score', '得点', half(put('score'), 440, 390))}${MODE.includes(pl.conf.mode) && !has('name') ? tile('addpart', 'name', '押した人', half(say('row', 'さくら', { bg: 'good' }), 540, 170)) : ''}</div>
        ${btn('restart', undefined, '最初の並びに戻す', { cls: 'de-more' })}`;
    },
    text: (q, it) => { // 問題の中身: 見た目だけ
        const lookNow = it.look || { q: 'plate', num: 'tag', title: 'band', ans: 'row' }[it.k], f = it.k !== 'choice';
        return `${f ? `<div class="de-gr de-lk">${Object.entries(LOOK).map(([l, n]) => tile('look', l, l === 'plate' ? '大きい板' : n, half(say(l, 'あ'), l === 'ball' ? 220 : 360, 220), lookNow === l)).join('')}</div>` : ''}${WORDS(it, f, lookNow !== 'ink')}`;
    },
    img: (q, it) => `${row('', btn('fullimg', undefined, '画面いっぱい', { cls: 'de-bt' }))}${FRAME(it)}`,
    on: (q, it) => `${it.k !== 'ans' && Place.answerOk(pl.q, pl.conf) ? `<h4>出る時</h4>${seg('on', [[0, '最初から'], ['ans', '正解の時']], it.on || 0)}` : ''}<h4>動き</h4>${seg('fx', Object.entries(Deck.FX), it.fx || 'none')}`,
};
const body = (t, it) => (pl && PBODY[t] && !(it && FREE.includes(it.k) && t !== 'on') ? PBODY[t] : BODY[t])(slide(), it);
// どの問題を見ているか（前後に送れる）と、組んだ形を使う問題。1問だけのセットでは出さない
const next1 = (d) => { for (let i = pl.at + d; i >= 0 && i < pl.qs.length; i += d) if (usable(i)) return i; return -1; };
const scope = () => {
    const to = (d, n, l) => { const i = next1(d); return btn('goq', i, ic(n), { cls: 'de-ib', l, off: i < 0 }); };
    sc.innerHTML = pl.qs.length > 1 ? `${to(-1, 'lf', '前の問題')}<b>${pl.num}</b>${to(1, 'rt', '次の問題')}${seg('scope', [['all', '全部の問題'], ['one', 'この問題だけ']], own(pl.at) ? 'one' : 'all')}` : '';
    sc.classList.toggle('hidden', pl.qs.length < 2);
};
const tools = () => { $('[data-a=undo]', root).disabled = !past.length; $('[data-a=redo]', root).disabled = !next.length; };
const minis = (box) => $$('[data-mini]', box).forEach(e => Deck.draw(e, { type: 'slide', dk: { items: [JSON.parse(e.dataset.mini)] } }, look()));
const panel = () => {
    const it = item(), t = tabOf(), key = kind() + t, same = pn.dataset.t === key, top = pn.scrollTop, left = same ? $$('.de-sw, .de-seg', pn).map(x => x.scrollLeft) : [], wide = t === 'design';
    tabsEl.innerHTML = tabsNow().map(([v, n]) => `<button type="button" role="tab" data-a="tab" data-v="${v}" aria-selected="${v === t}" class="${v === t ? 'on' : ''}">${n}</button>`).join('') + '<span class="de-sp"></span>'
        + (pl ? (it && FREE.includes(it.k) ? btn('dup', undefined, ic('copy', 20), { cls: 'de-ib', l: '複製' }) : '') + (it && !Place.STAY.includes(it.k) ? btn('del', undefined, ic('trash', 20), { cls: 'de-ib', l: '消す' }) : '')
            : it ? btn('dup', undefined, ic('copy', 20), { cls: 'de-ib', l: '複製' }) + btn('del', undefined, ic('trash', 20), { cls: 'de-ib', l: '消す' }) : btn('dupslide', undefined, ic('copy', 20), { cls: 'de-ib', l: 'この画面を複製' }) + btn('delslide', undefined, ic('trash', 20), { cls: 'de-ib', l: 'この画面を消す' }));
    pn.classList.toggle('hidden', wide); ds.classList.toggle('hidden', !wide);
    if (!pl) borrow(wide);
    if (!wide) Deck.vars(pn, design());
    pn.innerHTML = wide ? '' : body(t, it);
    pn.dataset.t = key; pn.scrollTop = same ? top : 0;
    if (same) $$('.de-sw, .de-seg', pn).forEach((x, i) => { x.scrollLeft = left[i] || 0; });
    minis(pn); tools();
};
const all = () => { if (!pl) tidy(slide()); stage(); panel(); if (pl) scope(); else strip(); App.CreatorDraft.saveSoon(); };
const pick = (i) => { if (sel === i) return; sel = i; lastKey = null; marks(); panel(); };
const toSlide = (i) => { cur = Math.max(0, Math.min(Q().length - 1, i)); sel = null; lastKey = null; all(); reveal(); };

// ---------- デザインの欄（host_design.js）を、開いている間だけここへ借りる。PCは右の欄（#cp-right）ごと ----------
const orig = {};
let lent = null;
const borrow = (on) => {
    const pc = App.CreatorDesktop.isDesktop();
    if (lent && (!on || lent.pc !== pc)) { const l = lent; lent = null; l.parent.insertBefore(l.node, l.next); l.node.classList.toggle('hidden', l.hid); }
    if (!on) return;
    App.Design._tabsMode = null;
    if (!lent) {
        const node = document.getElementById(pc ? 'cp-right' : 'creator-inline-design');
        lent = { node, parent: node.parentNode, next: node.nextSibling, hid: node.classList.contains('hidden'), pc };
        ds.append(node); node.classList.remove('hidden');
        App.Design._activeDesignTab = 'theme'; // PCの▾の見出しの開け閉めは fold.js が覚える
        if (pc) { orig.toggleInlinePanel('design'); return; }
    }
    App.Creator.renderActivePanelContent('design');
};

// ---------- 指とマウス: 動かす・大きさ・回転・そろえる線 ----------
const P = new Map(); let g = null, want = false;
const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / z(), (e.clientY - r.top) / z()]; };
const hit = (x, y, under) => {
    let skip = !!under; const l = Deck.live(slide());
    for (let i = l.length - 1; i >= 0; i--) {
        const t = l[i], a = -(t.r || 0) * Math.PI / 180, dx = x - t.x - t.w / 2, dy = y - t.y - t.h / 2, px = dx * Math.cos(a) - dy * Math.sin(a), py = dx * Math.sin(a) + dy * Math.cos(a), more = t.w * z() < 40 || t.h * z() < 40 ? 8 / z() : 0;
        if (Math.abs(px) <= t.w / 2 + more && Math.abs(py) <= t.h / 2 + more) { if (!skip) return t; if (t === under) skip = false; }
    }
    return null;
};
const snapTo = (it, mode) => {
    const tol = 6 / z(), gs = [], o = Deck.live(slide()).filter(i => i !== it && !i.r);
    const X = [0, W / 2, W, 80, W - 80, ...o.flatMap(i => [i.x, i.x + i.w / 2, i.x + i.w])], Y = [0, H / 2, H, 50, H - 50, ...o.flatMap(i => [i.y, i.y + i.h / 2, i.y + i.h])];
    const best = (pts, L) => { let b = null; pts.forEach(p => L.forEach(l => { const d = l - p; if (Math.abs(d) < tol && (!b || Math.abs(d) < Math.abs(b.d))) b = { d, l }; })); return b; };
    const v = (b, f) => { if (b) { f(b.d); gs.push({ v: b.l }); } }, h = (b, f) => { if (b) { f(b.d); gs.push({ h: b.l }); } };
    if (mode === 'move') { v(best([it.x + it.w / 2, it.x, it.x + it.w], X), d => { it.x += d; }); h(best([it.y + it.h / 2, it.y, it.y + it.h], Y), d => { it.y += d; }); return gs; }
    if (/e/.test(mode)) v(best([it.x + it.w], X), d => { it.w += d; });
    if (/w/.test(mode)) v(best([it.x], X), d => { it.x += d; it.w -= d; });
    if (/s/.test(mode)) h(best([it.y + it.h], Y), d => { it.h += d; });
    if (/n/.test(mode)) h(best([it.y], Y), d => { it.y += d; it.h -= d; });
    return gs;
};
const deg = (r, every, tol) => { r = ((r + 540) % 360 + 360) % 360 - 180; const q = Math.round(r / every) * every; return Math.abs(r - q) < tol ? q : r; };
const down = (e) => {
    if (e.button) return;
    e.preventDefault(); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    try { pad.setPointerCapture(e.pointerId); } catch (x) { /* もう離れている */ }
    P.set(e.pointerId, [e.clientX, e.clientY]); const it = item();
    if (P.size === 2 && it) { const [a, b] = [...P.values()]; g = { m: 'pinch', moved: true, o: { ...it }, d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, a: Math.atan2(b[1] - a[1], b[0] - a[0]), cx: (a[0] + b[0]) / 2, cy: (a[1] + b[1]) / 2 }; return; }
    const [x, y] = at(e), h = e.target.closest && e.target.closest('s[data-h]');
    if (h && it) { g = { m: h.dataset.h, x, y, o: { ...it } }; return; }
    const t = hit(x, y); g = { m: 'move', x, y, t, was: t && t.id === sel, o: t && { ...t } };
    if (t) pick(t.id);
};
const drag = (e) => {
    if (!P.has(e.pointerId)) { if (e.pointerType === 'mouse' && !(e.target.closest && e.target.closest('s'))) pad.style.cursor = hit(...at(e)) ? 'move' : 'default'; return; }
    P.set(e.pointerId, [e.clientX, e.clientY]);
    const it = item(); if (!g || !it || !g.o) return;
    const o = g.o; let gs = [];
    if (g.m === 'pinch') {
        if (P.size < 2) return;
        const [a, b] = [...P.values()], f = Math.max(0.1, Math.hypot(a[0] - b[0], a[1] - b[1]) / g.d), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, w = Math.max(40, Math.min(W * 2, o.w * f)), h = o.h * w / o.w;
        Object.assign(it, { w, h, x: o.x + o.w / 2 - w / 2 + (cx - g.cx) / z(), y: o.y + o.h / 2 - h / 2 + (cy - g.cy) / z(), r: deg((o.r || 0) + (Math.atan2(b[1] - a[1], b[0] - a[0]) - g.a) * 180 / Math.PI, 90, 7), ...(o.fs ? { fs: o.fs * w / o.w } : {}) });
    } else {
        const [x, y] = at(e); let dx = x - g.x, dy = y - g.y;
        if (!g.moved) {
            if (Math.hypot(dx, dy) * z() < (e.pointerType === 'mouse' ? 3 : 7)) return;
            g.moved = true; root.classList.add('mv');
            if (g.m === 'move' && e.pointerType !== 'mouse') { const q = 7 / z() / Math.hypot(dx, dy); g.x += dx * q; g.y += dy * q; dx = x - g.x; dy = y - g.y; } // 動かし始めに飛ばない
        }
        if (g.m === 'move') { if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; } it.x = o.x + dx; it.y = o.y + dy; if (!it.r && !e.altKey) gs = snapTo(it, 'move'); }
        else if (g.m === 'rot') { const cx = o.x + o.w / 2, cy = o.y + o.h / 2; it.r = Math.round(deg((o.r || 0) + (Math.atan2(y - cy, x - cx) - Math.atan2(g.y - cy, g.x - cx)) * 180 / Math.PI, 45, 4)); }
        else {
            const a = (o.r || 0) * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a), lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos, ex = /e/.test(g.m) ? 1 : /w/.test(g.m) ? -1 : 0, ny = /s/.test(g.m) ? 1 : /n/.test(g.m) ? -1 : 0, keep = ex && ny && !e.shiftKey;
            let w = Math.max(30, o.w + lx * ex), h = Math.max(20, o.h + ly * ny);
            if (keep) { const f = Math.max(30 / o.w, Math.abs(lx / o.w) > Math.abs(ly / o.h) ? w / o.w : h / o.h); w = o.w * f; h = o.h * f; }
            const cx = o.x + o.w / 2 + (w - o.w) / 2 * ex * cos - (h - o.h) / 2 * ny * sin, cy = o.y + o.h / 2 + (w - o.w) / 2 * ex * sin + (h - o.h) / 2 * ny * cos;
            Object.assign(it, { w, h, x: cx - w / 2, y: cy - h / 2, ...(o.fs && keep ? { fs: o.fs * w / o.w } : {}) });
            if (!o.r && !keep && !e.altKey) gs = snapTo(it, g.m);
        }
    }
    cancelAnimationFrame(g.raf); g.raf = requestAnimationFrame(() => { show(); marks(gs); });
};
const up = (e) => {
    if (!P.has(e.pointerId)) return;
    P.delete(e.pointerId); if (!g) return;
    const q = g; if (q.m === 'pinch' && P.size) return;
    g = null; root.classList.remove('mv'); cancelAnimationFrame(q.raf);
    const it = item();
    if (it && q.moved) { ['x', 'y', 'w', 'h'].forEach(p => { it[p] = Math.round(it[p]); }); it.r = Math.round(it.r || 0); if (!it.r) delete it.r; done(); return; }
    if (q.m !== 'move' || e.type !== 'pointerup') return;
    if (!q.t) { pick(null); return; }
    if (q.t.k === 'img' && !q.t.src) { want = 'img'; return; } // まだ画像の無い枠は、押すと選ぶ
    if (!q.was) return;
    if (canWrite(q.t.k)) { if (e.pointerType !== 'mouse') want = 'text'; } else pick((hit(q.x, q.y, q.t) || q.t).id); // もう一度押すと、下に重なっている物
};
const write = () => { if (tabOf() !== 'text') { tabMem()[kind()] = 'text'; panel(); marks(); } const t = $('#de-t'); if (t) { t.focus({ preventScroll: true }); t.select(); } };

// ---------- 画面の並び: 長押し（マウスはそのまま）でつまんで並べ替え ----------
let m = null;
const wireStrip = () => {
    ls.addEventListener('pointerdown', (e) => { const t = e.target.closest('.de-th'); if (!t || e.button) return; m = { t, i: +t.dataset.i, x: e.clientX, y: e.clientY, id: e.pointerId, to: +t.dataset.i }; if (e.pointerType !== 'mouse') m.tm = setTimeout(() => { if (m) { m.lift = true; t.classList.add('lift'); } }, 320); });
    addEventListener('pointermove', (e) => {
        if (!m || e.pointerId !== m.id) return;
        if (!m.lift) { if (Math.hypot(e.clientX - m.x, e.clientY - m.y) < 6) return; if (e.pointerType !== 'mouse') { clearTimeout(m.tm); m = null; return; } m.lift = true; m.t.classList.add('lift'); }
        const v = ls.offsetHeight > ls.offsetWidth, t = [...ls.children], s = v ? t[0].offsetHeight + 10 : t[0].offsetWidth + 8, d = v ? e.clientY - m.y : e.clientX - m.x, ax = v ? 'Y' : 'X';
        m.to = Math.max(0, Math.min(t.length - 1, m.i + Math.round(d / s)));
        t.forEach((c, i) => { const n = i === m.i ? d : i > m.i && i <= m.to ? -s : i < m.i && i >= m.to ? s : 0; c.style.transform = n ? `translate${ax}(${n}px)` : ''; });
    });
    const drop = (e) => {
        if (!m || e.pointerId !== m.id) return;
        const q = m; m = null; clearTimeout(q.tm); q.t.classList.remove('lift'); [...ls.children].forEach(c => { c.style.transform = ''; });
        if (!q.lift) { if (e.type === 'pointerup') toSlide(q.i); return; }
        if (q.to === q.i || e.type !== 'pointerup') return;
        const was = slide(); Q().splice(q.to, 0, Q().splice(q.i, 1)[0]); cur = Q().indexOf(was); done(null, { all: true });
    };
    addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
    ls.addEventListener('touchmove', (e) => { if (m && m.lift) e.preventDefault(); }, { passive: false });
    ls.addEventListener('contextmenu', (e) => e.preventDefault());
    ls.addEventListener('keydown', (e) => { const t = e.target.closest('.de-th'); if (t && /Enter| /.test(e.key)) { e.preventDefault(); toSlide(+t.dataset.i); } });
};

// ---------- 画像 ----------
let onImg = null;
const takeImg = async (f) => {
    const src = await App.Themes.compressImage(f, 1600, 1600).catch(() => null);
    if (!src) { App.Ui.showToast('読み込めない画像'); return; }
    const im = new Image(); im.src = src; await im.decode().catch(() => {});
    onImg(src, (im.naturalWidth || 16) / (im.naturalHeight || 9));
};
const add = (it) => { const q = slide(), at = pl && it.k !== 'num' && Place.room(q.dk.items, it.w, it.h, 1, true)[0]; if (at) [it.x, it.y] = at; /* 問題文に重ならない空きがあれば、そこへ */ const n = q.dk.items.filter(i => Math.abs(i.x - it.x) < 9 && Math.abs(i.y - it.y) < 9).length; it.x += n * 40; it.y += n * 40; q.dk.items.push(it); sel = it.id; if (it.k === 'text') tabMem().text = 'text'; done(null, { all: true }); };
const newImg = (src, r) => { const h = Math.min(560, 1100 / r), w = Math.round(h * r); add(I((W - w) / 2, (H - h) / 2, w, h, { src })); };
const giveImg = (src) => set({ src });

// ---------- 押した時 ----------
const set = (o, key) => { const it = item(); if (!it) return; Object.entries(o).forEach(([k, v]) => { if (v === null || v === undefined || v === '') delete it[k]; else it[k] = v; }); done(key); };
const paste = (it) => {
    if (pl && !FREE.includes(it.k)) return;
    const q = slide(), n = { ...copy(it), id: id(), x: it.x + 40, y: it.y + 40 };
    if (it.k === 'choice') { if (Deck.kind(q) !== 'choice' || q.c.length >= 6) return; q.c.push(it.t !== undefined ? it.t : q.c[it.i]); n.i = q.c.length - 1; delete n.t; }
    q.dk.items.push(n); sel = n.id; done(null, { all: true });
};
const A = {
    close: () => document.getElementById('creator-back-btn').click(), name: () => App.Creator.editSetTitle(), save: () => App.Creator.save(),
    undo: () => go(past, next, true), redo: () => go(next, past), play: () => App.Trial.openDeck(cur), rehearse: () => App.CreatorDesktop.rehearse(),
    tab: (v) => { tabMem()[kind()] = v; marks(); panel(); },
    // 「配置 › 自由」だけ
    fin: () => E.leave(),
    scope: (v) => {
        if ((v === 'one') === !!own(pl.at)) return;
        setOwn(pl.at, v === 'one' ? copy({ items: pl.s.dk.items, no: design().put.no || [] }) : null);
        bind(); if (!item()) sel = null; done(null, { all: true });
    },
    goq: (i) => { bind(+i); if (!item()) sel = null; lastKey = null; stage(); panel(); scope(); },
    addkeep: (k) => { const s = src(); s.no = (s.no || []).filter(x => x !== k); add({ ans: put('ans', 400, 560, 800, 150, { look: 'row', fx: 'pop' }), num: put('num', 32, 28, 190, 62, { look: 'tag' }), photo: put('photo', 480, 250, 640, 400, { fit: 'contain' }) }[k]); },
    restart: () => { const s = src(); s.items = Place.start(pl.q, pl.conf, !own(pl.at) && pl.qs.some(x => x && x.image)); s.no = []; bind(); sel = null; done(null, { all: true }); },
    addtext: (v) => add(T({ plate: '問題文', ball: '1' }[v] || '文字', v, ...mid(v))), addshape: (v) => add(S(v, ...mid(NEW[v] ? v : 'shape'))), addpart: (v) => add(v === 'score' ? put('score', 1080, 240, ...NEW.score) : put('name', ...mid('name'))),
    addimg: () => { onImg = newImg; file.click(); }, chimg: () => { onImg = giveImg; file.click(); }, fullimg: () => set({ x: 0, y: 0, w: W, h: H, r: null, fit: null, shape: null, frame: null }),
    look: (v) => set({ look: v, col: null, bg: null }),
    fs: (v) => { const it = item(); if (v === '0') { set({ fs: null }); return; } const s = it.fs || parseFloat($(`[data-id="${sel}"] .dk-tx`, st).style.fontSize) * 9; set({ fs: Math.max(16, Math.round(s + +v)) }, 'fs' + sel); },
    al: (v) => set({ al: v === 'c' ? null : v }), col: (v) => set({ col: v }), bg: (v) => set({ bg: v }), font: (v) => { App.Themes.ensureFont(v); set({ font: v }); },
    anycol: (k, b) => { const it = item(), box = { c: /^#/.test(it[k] || '') ? it[k] : '' }; App.Design._openColorPickerModal(box, 'c', '色', b, () => { if (/^#/.test(box.c)) set({ [k]: box.c }, 'c' + k + sel); }); },
    shape: (v) => set({ shape: v === 'rect' ? null : v }), frame: () => set({ frame: item().frame ? null : true }), fit: (v) => set({ fit: v === 'cover' ? null : v }), chshape: (v) => set({ s: v }),
    align: (v) => { const i = item(); set({ l: { x: 80 }, c: { x: Math.round((W - i.w) / 2) }, r: { x: W - 80 - i.w }, t: { y: 50 }, m: { y: Math.round((H - i.h) / 2) }, b: { y: H - 50 - i.h } }[v]); },
    nudge: (v) => { const [x, y] = v.split(',').map(Number), i = item(); set({ x: i.x + x, y: i.y + y }, 'n' + sel); }, rot: (v) => set({ r: (((item().r || 0) + +v + 540) % 360) - 180 || null }, 'r' + sel),
    z: (v) => { const l = slide().dk.items, i = l.findIndex(x => x.id === sel), j = i + +v; if (j < 0 || j >= l.length) return; l.splice(j, 0, l.splice(i, 1)[0]); done('z' + sel); },
    dup: () => { if (!pl || FREE.includes(kind())) paste(item()); }, del: () => { const it = item(); if (pl && Place.STAY.includes(it.k)) return; if (pl && it.k === 'photo') src().no = [...(src().no || []), 'photo']; dropItem(slide(), it); sel = null; done(null, { all: true }); },
    dupslide: () => { const n = copy(slide()); n.dk.items.forEach(i => { i.id = id(); }); Q().splice(cur + 1, 0, n); cur++; done(null, { all: true }); reveal(); },
    delslide: () => { Q().splice(cur, 1); if (!Q().length) Q().push(KATA[0][1]()); cur = Math.min(cur, Q().length - 1); done(null, { all: true }); reveal(); },
    newslide: () => {
        const box = document.createElement('div'); box.className = 'qd-ov';
        box.innerHTML = `<div class="qd-box de-kt" role="dialog" aria-modal="true" aria-label="画面を追加"><div class="de-gr">${KATA.map(([n], i) => `<button type="button" data-k="${i}"><div class="de-mn"></div><span>${n}</span></button>`).join('')}</div></div>`;
        App.Sheet.show(box, () => App.Sheet.hide(box));
        $$('.de-mn', box).forEach((e, i) => Deck.draw(e, KATA[i][1](), look()));
        box.addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (!b) return; App.Sheet.hide(box); Q().splice(cur + 1, 0, KATA[b.dataset.k][1]()); cur++; sel = null; done(null, { all: true }); reveal(); });
    },
    kind: (v) => { if (Deck.kind(slide()) === v) return; setKind(slide(), v); done(null, { all: true }); },
    ok: (v) => { setOk(slide(), +v); done(); }, addc: () => { slide().c.push(''); done(null, { all: true }); }, delc: (v) => { const q = slide(); dropItem(q, q.dk.items.find(i => i.k === 'choice' && i.i === +v)); done(null, { all: true }); },
    pt: (v) => { const q = slide(); q.points = Math.max(0, Math.min(9999, (Number(q.points) || 0) + +v)); done('pt'); },
    on: (v) => set({ on: v === 'ans' ? v : +v || null }), off: (v) => set({ off: v === 'ans' ? v : +v || null }),
    fx: (v) => { set({ fx: v === 'none' ? null : v }); const e = $(`[data-id="${sel}"]`, st), b = e && e.firstElementChild; if (b && v !== 'none') { b.classList.remove('dk-fx-fade', 'dk-fx-pop', 'dk-fx-slide'); void b.getBoundingClientRect(); b.classList.add('dk-fx-' + v); } },
};

const live = () => { const v = document.getElementById('creator-view'), top = App.Sheet.top(); return (pl ? top === root : E.on && !top) && !v.classList.contains('hidden') && !App.Trial.ov; };
const typing = (t) => /^(INPUT|TEXTAREA|SELECT)$/.test((t || {}).tagName || '');
const keys = (e) => {
    if (!live() || e.isComposing) return;
    const cmd = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
    if (cmd && k === 's') { e.preventDefault(); if (pl) A.fin(); else A.save(); return; }
    if (e.key === 'Escape') { if (typing(e.target)) e.target.blur(); else pick(null); return; }
    if (typing(e.target)) return;
    if (cmd && k === 'z') { e.preventDefault(); A[e.shiftKey ? 'redo' : 'undo'](); return; }
    if (cmd && k === 'y') { e.preventDefault(); A.redo(); return; }
    const it = item();
    if (!it && pl) return;
    if (!it) { if (/^Page(Down|Up)$/.test(e.key)) { e.preventDefault(); toSlide(cur + (e.key === 'PageDown' ? 1 : -1)); } return; }
    if (cmd && k === 'd') { e.preventDefault(); A.dup(); return; }
    if (cmd) return;
    if (/^(Delete|Backspace)$/.test(e.key)) { e.preventDefault(); A.del(); }
    else if (/^Arrow/.test(e.key)) { e.preventDefault(); const d = e.shiftKey ? 20 : 4; A.nudge({ ArrowUp: [0, -d], ArrowDown: [0, d], ArrowLeft: [-d, 0], ArrowRight: [d, 0] }[e.key].join(',')); }
    else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && canWrite(it.k)) { e.preventDefault(); write(); }
};
const wire = () => {
    [['pointerdown', down], ['pointermove', drag], ['pointerup', up], ['pointercancel', up]].forEach(([n, f]) => pad.addEventListener(n, f));
    // iPhone は「押した」の中で書く欄を選ばないと、キーボードが出ない（画像を選ぶ窓も同じ）
    pad.addEventListener('click', () => { const w = want; want = false; if (w === 'text') write(); if (w === 'img') A.chimg(); });
    pad.addEventListener('dblclick', () => { if (canWrite(kind())) write(); });
    wireStrip();
    root.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.closest('.de-ds')) A[b.dataset.a](b.dataset.v, b); });
    root.addEventListener('input', (e) => {
        const t = e.target, n = t.dataset.in, q = slide(); if (!n) return;
        if (n === 't') { const it = item(); if (it.k === 'choice') q.c[it.i] = t.value; else it.t = t.value; }
        else if (n === 'a') q.correct = [t.value]; else if (n === 'c') q.c[+t.dataset.i] = t.value; else if (n === 'pt') q.points = Math.max(0, Math.min(9999, Math.round(Number(t.value) || 0)));
        done(n + (t.dataset.i || '') + sel, { panel: false });
    });
    file.onchange = () => { const f = file.files[0]; file.value = ''; if (f) takeImg(f); };
    // PC: 画像を貼り付ける・落とす、物のコピーと貼り付け
    const pic = (l) => [...(l || [])].find(x => /^image\//.test(x.type));
    document.addEventListener('paste', (e) => { if (!live() || typing(e.target)) return; const f = pic(e.clipboardData && e.clipboardData.files); if (f) { e.preventDefault(); onImg = newImg; takeImg(f); } else if (clip) { e.preventDefault(); paste(clip); } });
    ['copy', 'cut'].forEach(n => document.addEventListener(n, (e) => { const it = item(); if (!live() || typing(e.target) || !it || (pl && !FREE.includes(it.k))) return; e.preventDefault(); clip = { ...copy(it), ...(it.k === 'choice' ? { t: slide().c[it.i] } : {}) }; e.clipboardData.setData('text/plain', clip.t || ''); if (n === 'cut') A.del(); }));
    root.addEventListener('dragover', (e) => e.preventDefault());
    root.addEventListener('drop', (e) => { e.preventDefault(); const f = pic(e.dataTransfer.files); if (f) { onImg = newImg; takeImg(f); } });
    document.addEventListener('keydown', keys);
    let w = innerWidth;
    addEventListener('resize', () => { if (!(E.on || pl) || (typing(document.activeElement) && innerWidth === w)) return; w = innerWidth; fitStage(); stage(); panel(); }); // キーボードが出ただけの時は、組み直さない
};

// ---------- 開く・しまう ----------
const E = App.DeckEdit = {
    on: false,   // 今作っているのが「フリー」か
    rev: 0,      // 中身が変わるたびに増える（下書きは、変わった時だけ書く）
    KATA, setKind, tidy,
    open: function () {
        App.Data.currentConfig.deck = true;
        if (!root) build();
        if (!Q().length) Q().push(KATA[1][1]());
        Q().forEach(q => { tidy(q); Deck.fonts(q); });
        this.on = true; cur = 0; sel = null; past = []; next = []; lastKey = null; tab.none = 'add'; now = snap(); this.rev++;
        document.getElementById('creator-view').classList.add('deck-on');
        root.classList.remove('hidden');
        this.title();
        App.Themes.ensureFont(design().fontFamily);
        ls.replaceChildren();
        fitStage(); all();
        const again = () => { if (this.on) { fitStage(); stage(); } };
        requestAnimationFrame(again); setTimeout(again, 400); // 画面が横から入ってくる動きの後に、もう一度測る
    },
    shut: function () {
        if (!this.on) return;
        this.on = false; borrow(false);
        document.getElementById('creator-view').classList.remove('deck-on');
        root.classList.add('hidden');
    },
    title: function () { if (!root) return; const t = (App.Creator.editingTitle || '').trim(), b = $('.de-name', root); b.textContent = t || 'セット名'; b.classList.toggle('empty', !t); },
    // デザインの「配置 › 自由」の「置き場所を動かす」（host_design.js）。then … 閉じた後
    place: function (then) {
        const was = App.MonitorStage.sourceNow(), d = design(), C = App.Creator;
        if (!was || pl || !this.turn(true)) return;
        if (!root) { build(); root.classList.add('hidden'); }
        const writing = App.CreatorMobile.writing();
        pl = { qs: was.questions, conf: was.conf, draft: writing ? was.at : -1, add: writing && (C.editingIndex === null || C.editingIndex === undefined), then, decor: App.Viewer.decorAll(Deck.look(d), was.title) };
        bind(was.at);
        root.classList.add('pl'); root.setAttribute('data-noswipe', ''); document.body.classList.add('pl-on'); // 横に払っても、下の一覧は動かさない（qc_shell.js）
        cur = 0; sel = null; past = []; next = []; lastKey = null; now = snap();
        Deck.fonts(pl.s); App.Themes.ensureFont(d.fontFamily);
        App.Sheet.show(root, () => { if (typing(document.activeElement)) document.activeElement.blur(); else if (sel) pick(null); else this.leave(); }, { full: true });
        fitStage(); all();
        const again = () => { if (pl) { fitStage(); stage(); } };
        requestAnimationFrame(again); setTimeout(again, 400);
    },
    // 「自動／自由」を切り替える。自由にした時に組んだ形がまだ無ければ、今の並びに近い形から。使えない形式なら false
    turn: function (on) {
        const d = design(), was = on && App.MonitorStage.sourceNow(), q = was && App.MonitorStage.prepare(was.questions[was.at], was.conf);
        if (on && !Place.fits(q, was.conf)) return false;
        d.put = { ...(d.put || {}), on: !!on };
        if (on && !arr(d.put.items).length) d.put.items = Place.start(q, was.conf, was.questions.some(x => x && x.image));
        return true;
    },
    leave: function () {
        if (!pl) return;
        const then = pl.then; pl = null; sel = null;
        document.body.classList.remove('pl-on'); root.removeAttribute('data-noswipe');
        App.Sheet.hide(root, { keep: true });
        setTimeout(() => { if (!pl) root.classList.remove('pl', 'sh-full', 'sh-rise'); }, 300); // しまう動きの間は、今の形のまま
        st.replaceChildren(); st._dk = null;
        if (then) then();
    },
    placing: () => !!pl,
    // デザインの欄で何か変わった時（Creator.applyDesignToPreview から）
    restyle: function () {
        if (JSON.stringify(design()) === JSON.stringify(now.d)) return;
        App.Themes.ensureFont(design().fontFamily);
        past.push(now); next = []; lastKey = null; now = snap(); this.rev++;
        stage(); strip(); tools(); App.CreatorDraft.saveSoon();
    },
    // デザインの見本に出す中身（monitor_stage.js source と同じ形）
    source: function () { return { questions: Q().map(q => App.CreatorMobile.dress(q, null)), at: cur, conf: Deck.confFor(App.Data.currentConfig, slide()), title: (App.Creator.editingTitle || '').trim() }; },
};

// ---------- 今までの作る画面への差し込み。ほかのファイルが包み終わった後（読み込みの最後）に、一番外側から ----------
document.addEventListener('DOMContentLoaded', () => {
    const C0 = App.Creator, M = App.CreatorMobile, D = App.CreatorDesktop;
    const wrap = (o, n, f) => { const was = o[n]; o[n] = function (...a) { return f.call(this, () => was.apply(this, a), ...a); }; return was; };
    const quiet = (o, n, v) => wrap(o, n, (run) => (E.on ? v : run()));
    wrap(C0, 'renderForm', function (run, type) { if (type === 'deck') { this.currentType = 'deck'; E.open(); return undefined; } E.shut(); return run(); });
    wrap(C0, 'resetForm', function (run) { if (this.currentType === 'deck') { this.editingIndex = null; return undefined; } return run(); });
    // 開いている間は、1問ずつ書く画面を動かさない
    orig.toggleInlinePanel = quiet(C0, 'toggleInlinePanel').bind(C0);
    ['renderList', 'updateRealStage', 'renderRulesSection', 'wirePreviewObjectSelection', 'edit', 'add', 'update', 'renderEditSubtabs', 'renderEditPanelBody'].forEach(n => quiet(C0, n));
    quiet(C0, 'getData', null); quiet(C0, 'hasDraftQ', false);
    quiet(D, 'onKey'); quiet(D, 'renderList'); quiet(M, 'renderList'); quiet(M, 'renderSheetStage');
    wrap(C0, 'applyDesignToPreview', (run) => (E.on ? E.restyle() : run()));
    wrap(C0, 'renderSetTitle', (run) => { const r = run(); E.rev++; E.title(); return r; });
    wrap(C0, 'initWithType', function (run, type) { const r = run(); if (type === 'deck') this._savedSnapshot = this.snapshot(); return r; }); // 何も変えずに戻る時は、聞かない
    wrap(App.MonitorStage, 'source', (run) => (E.on ? E.source() : run()));
});
})();
