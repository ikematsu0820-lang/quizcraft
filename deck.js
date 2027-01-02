/* =========================================================
 * deck.js — 形式「フリー」の元（2027-01-01 持ち主「パワポくらいの自由度を持ったもの」→「全部はい」）
 *
 * 1つのセットは「画面」の並び。1枚の画面 ＝ 1つの問題（question）で、置いた物は q.dk.items に入る。
 *   画面ごとに 画面だけ（type 'slide'）／早押し（'free_oral'）／選択（'choice'）を選べる。答えの欄は今までの形式と同じ
 *   （q.c・q.correct・q.correctIndex・q.points）なので、判定・得点・「1つ戻る」・最終結果は今までの司会の進行のまま動く。
 * 場所と大きさは 1600×900 の目盛り。作る画面・小さな絵・モニターが、みなここの draw で描くので、どの大きさでも同じ絵になる。
 * 文字の大きさは、枠に入る一番大きい字（端末ごとに測り、保存しない）。fs があれば、その大きさまで。
 * 司会の進行は deck_host.js、作る画面は deck_edit.js。見張りは dev/tests/deck_*.js
 * ファイル名は「フリー」だが、前からある free_*（一問一答）・free_build.js（デザイン）と紛れるので deck
 * =======================================================*/
window.App = window.App || {};
(function () {
const W = 1600, H = 900;
const esc = (v) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const arr = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
const pc = (v, t) => (v / t * 100).toFixed(3) + '%', u = (v) => (v / 9).toFixed(3) + 'cqh';

// ---------- 図形: [名前, 絵, 最初の色] ----------
const SHAPE = {
    rect: ['四角', "<rect x='0' y='0' width='100' height='100'/>"],
    circle: ['丸', "<ellipse cx='50' cy='50' rx='50' ry='50'/>"],
    tri: ['三角', "<path d='M50 3L98 97H2Z'/>"],
    star: ['星', "<path d='M50 4L63 37 98 39 71 61 80 95 50 76 20 95 29 61 2 39 37 37Z'/>"],
    arrow: ['矢印', "<path d='M0 32H58V6L100 50 58 94V68H0Z'/>"],
    line: ['線', "<path d='M0 0H100V100H0Z'/>"],
    talk: ['ふきだし', "<path d='M8 4H92Q98 4 98 13V65Q98 74 92 74H46L22 97 27 74H8Q2 74 2 65V13Q2 4 8 4Z'/>"],
    ok: ['〇', "<ellipse cx='50' cy='50' rx='38' ry='38' class='ln w'/><ellipse cx='50' cy='50' rx='38' ry='38' class='ln'/>", '#e0141e'],
    ng: ['✕', "<path d='M18 18L82 82M82 18L18 82' class='ln w'/><path d='M18 18L82 82M82 18L18 82' class='ln'/>", '#1560d8'],
    burst: ['集中線', `<path d='${Array.from({ length: 36 }, (_, i) => { const a = i / 36 * 6.283, b = a + 0.085, r = 27 + (i * 7 % 9), p = (t, k) => `${(50 + Math.cos(t) * k).toFixed(1)} ${(50 + Math.sin(t) * k).toFixed(1)}`; return `M${p(a, 74)}L${p(b, 74)} ${p((a + b) / 2, r)}Z`; }).join('')}'/>`, 'ink'],
};
const KEEP = ['ok', 'ng', 'star', 'talk', 'tri']; // 縦横を変えても、形はゆがめない図形
// ---------- 文字の形。色はテーマの色なので、テーマを替えると一緒に変わる ----------
const LOOK = { ink: '文字', plate: '問題の板', row: '板', tag: '札', band: '帯', ball: '丸' };
const PAD = { plate: [58, 32], row: [35, 12], tag: [30, 8], band: [46, 8], ball: [14, 14], choice: [22, 10] }; // 枠の内側の余白（deck.css と同じ）
// ---------- 色: テーマの色（名前）→ 好きな色（#rrggbb）。2つ目はその色の上の字の色 ----------
const TONE = { ink: ['--tv-ink', '--tv-out'], q: ['--tv-q', '--tv-q-text'], face: ['--tv-face', '--tv-face-text'], num: ['--tv-num', '--tv-num-text'], key: ['--tv-key', '--dk-key-text'], good: ['--tv-good', '--tv-good-text'], base: ['--tv-base', '--dk-base-text'] };
const color = (c) => (TONE[c] ? `var(${TONE[c][0]})` : c);
const onColor = (c) => (TONE[c] ? `var(${TONE[c][1]})` : App.Themes.textOn(c));

// ---------- 枠に入る一番大きい字 ----------
let box, cache = new Map();
const lines1 = new Set(); // 1行で入る字（fit の鍵）
const numW = (it) => (it.lab === '' ? 0 : it.long ? longW(it) * 5.2 : Math.min(it.h * .5, 70) * 1.85); // 選択肢の記号の札の幅
const longW = (it) => Math.min(it.h * .3, 44); // 「ヒント1」のような長い記号の字の大きさ
const keyOf = (it, font) => [String(it.t || ''), it.w, it.h, it.look, font, it.look === 'choice' ? numW(it) : ''].join('|');
const fit = (it, font) => {
    const t = String(it.t || ''), pad = PAD[it.look] || [6, 4];
    const key = keyOf(it, font);
    if (cache.has(key)) return cache.get(key);
    if (!box || !box.isConnected) {
        box = document.createElement('div');
        box.className = 'dk-fit'; box.setAttribute('aria-hidden', 'true');
        document.body.append(box);
    }
    const w = Math.max(20, it.w - pad[0] * 2 - (it.look === 'choice' ? numW(it) : 0)), h = Math.max(14, it.h - pad[1] * 2), ph = it.look !== 'choice';
    box.style.width = w / 2 + 'px'; box.style.fontFamily = font; box.classList.toggle('ph', ph);
    if (ph) App.Phrase.put(box, t || 'あ'); else box.textContent = t || 'あ';
    const most = (wrap) => {
        let a = 8, b = Math.min(h / 1.15, 400);
        box.style.overflowWrap = wrap;
        for (let i = 0; i < 11; i++) { const m = (a + b) / 2; box.style.fontSize = m / 2 + 'px'; if (box.scrollHeight <= h / 2 + 1 && box.scrollWidth <= w / 2 + 1) a = m; else b = m; }
        return a;
    };
    // 言葉の途中で折らずに入る大きさ。とても長い言葉で字が半分より小さくなる時だけ、途中で折る
    let a = most('anywhere');
    if (ph) { const whole = most('normal'); if (whole >= a * 0.5) a = whole; }
    a *= .97; // 画面の大きさが違っても、折り返しが変わらないだけの余りを残す
    // 1行で入った字は、どの大きさの舞台でも1行のまま（端末ごとの字の幅の差が余りを超えると、2行に折れて枠からはみ出した 2027-01-02）
    box.style.fontSize = a / 2 + 'px';
    if (!/\n/.test(t) && box.scrollHeight < a * .9) lines1.add(key);
    if (cache.size > 900) { cache = new Map(); lines1.clear(); }
    cache.set(key, a);
    return a;
};
// 選択肢の字は、いちばん小さくなる物に全部をそろえる（2027-01-02 持ち主「ほかも全部はい」。1つずつ合わせると「K2」だけ大きかった）。まだ出ていない選択肢も数えるので、あとから出ても大きさは変わらない。fs を決めた物は、その大きさ
const same = (items, q, d) => {
    const c = arr(q.c), text = (i) => String((i.cd ? i.cd.full : c[i.i]) || ''), l = items.filter(i => i.k === 'choice' && !i.fs && text(i).trim() && !(i.cd && (i.cd.ox || i.src)));
    return l.length ? Math.min(...l.map(i => fit({ ...i, look: 'choice', t: text(i), lab: i.cd && i.cd.lab, long: i.cd && i.cd.long }, fontOf(i, d)))) : 0;
};
const fontOf = (it, d) => App.Themes.fontCss(it.font || d.fontFamily) || App.Themes.fontCss('gothic');
const txt = (it, d) => {
    const font = fontOf(it, d), max = Math.min(fit(it, font), it.most || Infinity), s = it.fs ? Math.min(it.fs, max) : max;
    const ph = it.look !== 'choice';
    return `<span class="dk-tx${ph ? ' ph' : ''}${lines1.has(keyOf(it, font)) ? ' one' : ''}" style="font-size:${u(s)};--theme-font:${font.replace(/"/g, "'")}">${ph ? App.Phrase.html(it.t) : esc(it.t)}</span>`;
};

const Deck = App.Deck = {
    W, H, SHAPE, LOOK, TONE, arr, color, esc,
    FX: { none: 'なし', fade: 'ふわっ', pop: 'ぽん', slide: '横から' },
    STEPS: ['reveal_q', 'answering', 'closed', 'reveal_player', 'result', 'judging', 'reveal_correct', 'answer'], // 画面を映す場面

    // ---------- 1枚の画面 ----------
    is: (q) => !!(q && q.dk),
    on: (conf) => !!(conf && conf.deck),
    items: (q) => arr(q && q.dk && q.dk.items),
    // 答え方: none 画面だけ／buzz 早押し／choice 選択。解答権（config.mode）も画面ごとにここから決まる
    kind: (q) => (!q || q.type === 'slide' ? 'none' : q.type === 'choice' ? 'choice' : 'buzz'),
    modeOf: function (q) { return this.kind(q) === 'buzz' ? 'buzz' : 'normal'; },
    // この画面の時のセットの設定。解答権と点を画面ごとに変える所は、ここだけ（司会・プレビュー・再生・配点の札が使う）
    confFor: function (conf, q) { return this.is(q) ? { ...conf, mode: this.modeOf(q), scoreType: 'uniform', uniformPts: Number(q.points) || 0 } : conf; },
    // ルールの相性を見る時の仲間: 今の解答権と同じ画面だけ（rule_engine.js context）
    peers: function (conf, qs) { const l = (qs || []).filter(q => this.kind(q) !== 'none'), m = l.filter(q => this.modeOf(q) === (conf || {}).mode); return m.length ? m : l.length ? l : qs; },
    // 解答者の待合室の札（rule_card.js tiles）
    tiles: function (qs) {
        const k = new Set((qs || []).map(q => this.kind(q))), pts = [...new Set((qs || []).filter(q => this.kind(q) !== 'none').map(q => Number(q.points) || 0))];
        return [k.has('buzz') && { i: 'bolt', t: '早押し' }, k.has('choice') && { i: 'users', t: '選択' }, pts.length === 1 && pts[0] && { i: 'correct', t: `正解${pts[0]}点` }, pts.length > 1 && { i: 'trophy', t: '得点制' }].filter(Boolean);
    },
    // 今この画面で使う物。選択肢は「選択」、押した人は「早押し」の時だけ
    live: function (q) { if (q && q.pk) return App.Place.live(q); const k = this.kind(q); return this.items(q).filter(i => i && (i.k !== 'choice' || k === 'choice') && (i.k !== 'name' || k === 'buzz')); },
    // 「次を出す」を押す回数
    steps: function (q) { return Math.max(0, ...this.live(q).flatMap(i => [i.on, i.off]).filter(n => typeof n === 'number')); },
    // on … 出る順（0 最初から・1〜9・'ans' 正解）、off … 消える順
    //   まだ書いていない文字・選んでいない画像は、作る画面だけに出る
    shown: (it, o) => !!o.edit || (!(it.k === 'text' && !String(it.t || '').trim()) && !(it.k === 'img' && !it.src) && (it.on === 'ans' ? !!o.ans : (it.on || 0) <= (o.step || 0)) && !(it.off === 'ans' ? o.ans : it.off && it.off <= (o.step || 0))),
    // 司会者・一覧に出す名前: 最初から出ている文字のうち、問題の板か、一番大きい物（あとから出る文字は答えのことがあるので使わない）
    titleOf: function (q) {
        const l = this.items(q).filter(i => i && i.k === 'text' && !i.on && String(i.t || '').trim());
        const t = l.find(i => i.look === 'plate') || l.sort((a, b) => b.w * b.h - a.w * a.h)[0];
        return t ? String(t.t).replace(/\s+/g, ' ').trim() : '';
    },
    // 正解の字（司会者・解答者・モニターで同じ）。フリーの早押しで「正解」の欄が空なら、画面に置いた「正解で出る」文字を使う
    //   （前は画面に「東京」と出るのに、司会者は「---」、解答者は空の札だった 2027-01-02 持ち主「なおして」）。セットの中身は書き換えず、出す時にここで決める
    //   「正解で出る」文字がいくつもある時は、正解の色の板 → 一番大きい物
    onScreen: function (q) {
        if (!this.is(q) || this.kind(q) !== 'buzz') return '';
        const l = this.items(q).filter(i => i && i.k === 'text' && i.on === 'ans' && String(i.t || '').trim()), good = l.filter(i => i.bg === 'good');
        const t = (good.length ? good : l).sort((a, b) => b.w * b.h - a.w * a.h)[0];
        return t ? String(t.t).replace(/\s+/g, ' ').trim() : '';
    },
    answer: function (q) {
        const t = Array.isArray(q.correct) ? q.correct.join(' / ') : q.correct;
        return this.is(q) && !String(t ?? '').trim() ? this.onScreen(q) : t;
    },
    missing: function (q) {
        if (this.kind(q) !== 'choice') return [];
        const c = arr(q.c);
        return c.length < 2 ? ['選択肢（2つ以上）'] : c.some(t => !String(t || '').trim()) ? ['選択肢の文字'] : [];
    },
    // 画面の中の画像（保存・配信の時に '@img:N' へまとめる — variety_frame.js、モニターで戻す — viewer.js）
    mapSrc: function (dk, f) { return dk && arr(dk.items).some(i => i && i.src) ? { ...dk, items: arr(dk.items).map(i => (i && i.src ? { ...i, src: f(i.src) } : i)) } : dk; },

    // ---------- 描く ----------
    // テーマの色と背景。作る画面・小さな絵・モニターで同じ（テーマの無いセットはシンプルの部品で）
    look: (design) => { const d = App.DesignKeys.worn(design || {}, [{ dk: 1 }]); return d.stage ? d : { ...d, stage: 'plain', ground: d.ground || 'none', look: App.Themes.LOOK }; },
    //   decor … 上に重ねるロゴ・すみの文字（渡さなければデザインに付いている物）
    dress: function (el, design, decor) {
        const d = this.look(design);
        const key = JSON.stringify(decor || '') + JSON.stringify(Object.keys(d).filter(k => !/^(bgm|se[A-Z]|snd)/.test(k)).map(k => [k, typeof d[k] === 'string' && d[k].length > 200 ? d[k].length : d[k]]));
        el.classList.add('dk-stage');
        if (el._dkLook === key) return d;
        el._dkLook = key;
        App.Themes.applyToElement(el, d);
        this.vars(el, d);
        el.style.background = d.bgImage ? `center / cover url(${d.bgImage})` : App.Themes.stageBg(d) || 'none';
        el.style.backgroundColor = d.mainBgColor || '#0a0a0a';
        if (d.bgFx === 'studio' && !d.bgImage) el.style.backgroundImage = App.ChoiceSkin.studioBg(d.mainBgColor);
        el.querySelectorAll(':scope > .th-decor').forEach(e => e.remove());
        el.classList.toggle('th-named', (decor || []).some(w => w.pos === 'tr' && w.cls === 'th-corner'));
        (decor || App.Viewer.decorOf(d)).forEach(w => el.insertAdjacentHTML('beforeend', `<div class="th-decor ${w.cls} th-at-${w.pos}">${w.html}</div>`)); // どの画面にも出るロゴと、すみの文字
        return d;
    },
    // テーマの色だけ（作る画面の色の見本にも）
    vars: function (el, design) {
        const T = App.Themes, d = this.look(design), tv = T.tvOf(d) || {}, real = (v) => (/th-accent/.test(v || '') ? d.accentColor : v), set = (k, v) => el.style.setProperty(k, v);
        set('--th-accent', d.accentColor || '#c9a24a'); set('--th-bg', d.mainBgColor || '#0a0a0a');
        T.setTvVars(el, d);
        set('--dk-key-text', T.textOn(real(tv.key)));
        set('--dk-base-text', /color-mix/.test(tv.base || '') ? 'var(--tv-ink)' : T.textOn(real(tv.base)));
        el.classList.toggle('dk-notag', !tv.tag || tv.tag === 'transparent');
    },
    // 選択肢の札に出す物（フリー）。デザインの「配置 › 自由」の分は place.js choice
    pick: function (it, q, o, d) {
        const c = arr(q.c), on = o.ans && (Number(q.correctIndex) || 0) === it.i;
        return { lab: App.ChoiceLabel(it.i, d.cPrefixType), t: c[it.i] || (o.edit ? '選択肢' : ''), ph: o.edit && !c[it.i], on, dim: o.ans && !on, num: this.four(d, it.i, c.length), who: o.ans && o.who && o.who[it.i] };
    },
    four: (d, i, n) => (d.cPalette === 'four' && n <= 4 ? Object.entries(App.ChoiceSkin.fourTag(i)).map(x => x.join(':')).join(';') + ';' : ''),
    inner: function (it, q, o, d) {
        if (it.k === 'text') {
            const c = it.col ? color(it.col) : it.bg ? onColor(it.bg) : '', empty = o.edit && !it.t;
            if (empty) it = { ...it, t: it.ph || '文字' };
            return `<div class="dk-bd dk-${it.look} dk-al-${it.al || 'c'}${empty ? ' dk-ph' : ''}"${c || it.bg ? ` style="${c ? `--c:${c};` : ''}${it.bg ? `--b:${color(it.bg)};` : ''}"` : ''}>${txt(it, d)}</div>`;
        }
        if (it.k === 'img' && !it.src) return `<div class="dk-none">${App.Icons.svg('image', 24)}</div>`;
        if (it.k === 'img') return `<div class="dk-im dk-im-${it.shape || 'rect'}${it.frame ? ' dk-fr' : ''}"><img alt="" draggable="false"${it.fit === 'contain' ? ' class="dk-all"' : ''}></div>`;
        if (it.k === 'shape') { const s = SHAPE[it.s] || SHAPE.rect; return `<svg class="dk-sh" viewBox="0 0 100 100" preserveAspectRatio="${KEEP.includes(it.s) ? 'xMidYMid meet' : 'none'}" style="--c:${color(it.col || s[2] || 'key')}">${s[1]}</svg>`; }
        if (it.k === 'choice') {
            const x = it.cd || this.pick(it, q, o, d), who = x.who || [], t = { ...it, look: 'choice', lab: x.lab, long: x.long, t: x.t, most: it.fs ? 0 : o.most };
            if (x.img) Object.assign(t, x.t ? { h: it.h * .3, lab: '' } : {}); // 画像のある選択肢: 字は画像の下
            const own = it.bg && !x.on ? `--tv-face:${color(it.bg)};--tv-face-text:${it.col ? color(it.col) : onColor(it.bg)};` : it.col && !x.on ? `--tv-face-text:${color(it.col)};` : '';
            const b = x.lab ? `<b style="font-size:${u(x.long ? longW(it) : Math.min(it.h * .5, 70))};--nw:${u(x.long ? numW(t) : Math.min(it.h * .8, 110))}">${esc(x.lab)}</b>` : '';
            const mark = x.ox ? `<svg class="dk-ox" viewBox="0 0 100 100">${SHAPE[x.ox][1]}</svg>` : '';
            return `<div class="dk-bd dk-choice${x.long ? ' dk-lg' : ''}${x.lab ? '' : ' dk-nl'}${x.img ? ' dk-ci' : ''}${x.ph ? ' dk-ph' : ''}${x.on ? ' on' : ''}${x.dim ? ' dim' : ''}${x.lit ? ' lit' : ''}" style="${x.num || ''}${own}">${b}${x.img ? '<img alt="" draggable="false">' : ''}${mark || (x.img && !x.t ? '' : txt(t, d))}</div>${who.length ? `<em class="dk-who">${esc(who.length > 4 ? `${who.length}人` : who.join('　'))}</em>` : ''}${x.stamp ? `<span class="cs-stamp cs-stamp-${x.stamp}"></span>` : ''}`;
        }
        if (it.k === 'name') return o.name || o.edit ? `<div class="dk-bd dk-row${o.name ? '' : ' dk-gh'}" style="--b:var(--tv-good);--c:var(--tv-good-text)">${txt({ ...it, look: 'row', t: o.name || '押した人' }, d)}</div>` : '';
        if (it.k === 'score') {
            const l = (o.scores || [['さくら', 30], ['けんた', 20], ['みさき', 10]]).slice(0, Math.max(1, Math.floor(it.h / 70)));
            return `<div class="dk-sc">${l.map(([n, p]) => `<div>${txt({ w: it.w * .62, h: it.h / l.length - 14, look: 'row', t: n }, d)}<em style="font-size:${u(Math.min(it.h / l.length * .52, it.w * .2))}">${esc(p)}</em></div>`).join('')}</div>`;
        }
        return '';
    },
    // el に q を描く。o … design・edit（作る画面: 全部出す）・play（出る時に動かす）・first・step・ans・name（押した人）・scores・who・small（小さな絵）
    draw: function (el, q, o = {}) {
        const d = this.dress(el, o.design, o.decor);
        el._dk = [q, o];
        const all = this.live(q).map(i => (q.pk ? App.Place.fill(i, q, o) : i)).filter(Boolean);
        o = { ...o, most: same(all, q, d) }; // 選択肢の字の大きさ
        const vis = all.filter(i => this.shown(i, o)), had = new Map([...el.children].filter(c => c.dataset.id).map(c => [c.dataset.id, c]));
        vis.forEach((it, z) => { // 選んだ人の札が付いた選択肢（配置の自由）は、上にある物ほど手前に — 札が下の選択肢に隠れない
            let e = had.get(it.id); const fresh = !e;
            if (fresh) { e = document.createElement('div'); e.dataset.id = it.id; e.dataset.k = it.b || it.k; e.className = 'dk-it'; el.append(e); }
            had.delete(it.id);
            e.style.cssText = `left:${pc(it.x, W)};top:${pc(it.y, H)};width:${pc(it.w, W)};height:${pc(it.h, H)};z-index:${q.pk && it.cd && (it.cd.who || []).length ? 200 - z : z + 1};transform:rotate(${it.r || 0}deg)${it.op != null ? `;opacity:${it.op}` : ''}${it.go != null && o.play ? `;transition:left .6s ${it.go}s,top .6s ${it.go}s,width .6s ${it.go}s,height .6s ${it.go}s` : ''}`; // go … 正解で場所が入れ替わる（並べ替え）
            const h = this.inner(it, q, o, d);
            if (e._h !== h) { e.innerHTML = h; e._h = h; e._src = null; }
            if (it.src && e._src !== it.src) { e._src = it.src; this.photo(e.querySelector('img'), it.src, o.small); }
            if (fresh && o.play && (it.on || o.first) && it.fx && it.fx !== 'none' && e.firstChild) e.firstChild.classList.add('dk-fx-' + it.fx);
        });
        had.forEach(e => e.remove());
    },
    // 小さな絵は、縮めた写真で描く（大きな写真を何枚も開いたままにすると、スマホの記憶が足りなくなる）
    _small: new Map(),
    photo: function (img, src, small) {
        if (!small || !src || src.length < 60000) { if (src) img.src = src; else img.removeAttribute('src'); return; }
        const put = (v) => { if (img.isConnected) img.src = v; }, had = this._small.get(src);
        if (typeof had === 'string') { put(had); return; }
        if (had) { had.push(put); return; }
        const wait = [put]; this._small.set(src, wait);
        const im = new Image();
        im.onload = () => {
            const s = Math.min(1, 360 / im.width), c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s));
            c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
            const v = c.toDataURL(/^data:image\/(png|webp|gif|svg)/.test(src) ? 'image/png' : 'image/jpeg', .8);
            this._small.set(src, v); wait.forEach(f => f(v));
        };
        im.onerror = () => { this._small.delete(src); };
        im.src = src;
    },
    // 書体が届いたら、測り直して描き直す
    refit: function () {
        cache = new Map(); lines1.clear();
        document.querySelectorAll('.dk-stage').forEach(el => { if (!el._dk) return; [...el.children].forEach(c => { c._h = null; }); this.draw(el, el._dk[0], { ...el._dk[1], play: false }); });
        const V = App.Viewer; if (V && V._st && document.getElementById('viewer-put')) V.applyTypewriter(V._st); // 文字送りの途中なら、続きから
    },
    fonts: function (q) { this.items(q).forEach(i => { if (i && i.font) App.Themes.ensureFont(i.font); }); },

    // ---------- モニター（viewer.js render から）。映したら true ----------
    monitor: function (V, stage, st) {
        const q = (V.questions || [])[st.qIndex], on = this.is(q) && this.STEPS.includes(st.step);
        let el = document.getElementById('viewer-deck');
        if (!on) { if (el) el.remove(); return false; }
        const first = !el || el._q !== st.qIndex;
        if (!el) { el = document.createElement('div'); el.id = 'viewer-deck'; stage.appendChild(el); }
        if (first) { el.innerHTML = ''; el._q = st.qIndex; this.fonts(q); }
        // 途中から開いたモニターは、もう出ている物を動かさない
        this._st = st;
        this.draw(el, q, { design: q.design, play: !!V._dkSeen, first, step: Number(st.dkStep) || 0, ans: ['reveal_correct', 'answer'].includes(st.step), name: st.currentAnswerer ? st.currentAnswererName : '', ...this.people(V, q) });
        V._dkSeen = true;
        return true;
    },
    people: function (V, q) {
        const ps = Object.values(V._players || {}).filter(p => p && p.name && !p.isHost);
        const who = {};
        if (this.kind(q) === 'choice') ps.forEach(p => { const a = p.lastAnswer; if (a !== null && a !== undefined && a !== '') (who[Number(a)] = who[Number(a)] || []).push(p.name); });
        return { who, scores: ps.map(p => [p.name, Number(p.periodScore) || 0]).sort((a, b) => b[1] - a[1]) };
    },
    // 得点・選んだ人が変わった時（viewer.js の参加者の受け取り口から）
    updateLive: function (V) {
        const el = document.getElementById('viewer-deck');
        if (el && el._dk) this.draw(el, el._dk[0], { ...el._dk[1], play: false, ...this.people(V, el._dk[0]) });
        App.Place.updateLive(V);
    },
};
let ft;
if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { clearTimeout(ft); ft = setTimeout(() => Deck.refit(), 120); });
})();
