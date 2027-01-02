/* =========================================================
 * place.js — デザインの「配置 › 自由」（2027-01-02 持ち主「自由に組むって、問題の中でのデザインの話」→ 4つとも「はい」）
 *
 * ・組んだ形は design.put = { on, items, no }（セットの全部の問題）。違う問題だけ q.put = { items, no }（この問題だけ）。
 *   on を外すと元の並び（自動）。items は残るので、「自由」に戻すとまた出る
 * ・items は、その問題の中身（KEEP の物。字は持たない）と、足した物（文字・画像・図形・得点・押した人）。場所は deck.js と同じ 1600×900
 * ・描くのは deck.js draw の1つだけ。作る画面（deck_edit.js の「配置」）も、本番のモニター・プレビュー・再生（viewer.js renderQuestionLayout）も同じ絵になる
 * ・使える形式は fits の1か所だけ。ここが '' を返す問題は、組んだ形があっても自動の並びで映る
 * ・足りない物は whole が空いた所に足す: 問題文・選択肢・写真が画面から消えることは無い（写真だけは、消した時は出さない: no）
 * 見張りは dev/tests/place_*.js
 * =======================================================*/
window.App = window.App || {};
(function () {
const Deck = App.Deck, { W, H, arr } = Deck;
const plain = (v) => String(v ?? '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const ANS = ['reveal_correct', 'answer'];
const wide = (i) => i.w * i.h > W * H * .6; // 画面いっぱいに敷いた物

const Place = App.Place = {
    own: null, // 書いている途中の問題の「この問題だけ」の形（追加・更新の時に q.put へ — variety_frame.js hookCreatorForImages）
    // 問題の中身。中身は書く画面だけで直すので、ここでは場所と見た目だけを持つ
    KEEP: { q: '問題文', title: 'タイトル', photo: '写真', choice: '選択肢', ans: '正解', num: '番号' },
    STAY: ['q', 'title', 'choice'], // 消せない物

    // 使える形式: 一問一答（数字予想・スライドショーも）・択一・連想・並べ替え。使えない問題は ''
    fits: function (q, conf) {
        const c = conf || {}, t = String((q && q.type) || '');
        if (!q || q.dk || q.panel || q.panels || q.isHidden || c.deck || c.gameType === 'territory') return '';
        if (/^free/.test(t)) return App.RuleEngine.readAloud(c, { qType: t }) ? '' : 'free'; // 読み上げは、問題文の代わりに得点を映す
        if (c.slideshow) return '';
        if (/^assoc/.test(t)) return 'assoc';
        if (t === 'sort') return q.rp ? '' : 'sort';
        return t === 'choice' && !q.sides && !App.isDobonQ(q) && c.mode !== 'dobon' ? 'choice' : '';
    },
    // 「正解」を置けるか（数字予想の発表は、近い順の一覧がいつも要る）
    answerOk: (q, conf) => !(conf || {}).nearPin,
    design: (q) => (q && q.design && q.design.put) || null,
    // この問題に使う形 { kind, items }。自動なら null
    of: function (q, conf) {
        const d = this.design(q); if (!d || !d.on) return null;
        const kind = this.fits(q, conf); if (!kind) return null;
        const p = q.put && arr(q.put.items).length ? q.put : arr(d.items).length ? d : { items: this.start(q, conf) };
        return { kind, items: this.whole(arr(p.items).filter(Boolean), q, kind, arr(p.no)).filter(i => i.k !== 'ans' || this.answerOk(q, conf)) };
    },
    on: function (q, conf) { return !!this.of(q, conf); },
    hasAns: function (q, conf) { const p = this.of(q, conf); return !!p && p.items.some(i => i.k === 'ans'); },
    // デザインの「配置」の一番上（host_design.js）
    NAME: { off: '自動', on: '自由' },
    modeHtml: function (on) {
        const b = (v) => `<button type="button" role="radio" aria-checked="${(v === 'on') === on}" class="${(v === 'on') === on ? 'on' : ''}" data-put="${v}">${this.NAME[v]}</button>`;
        return `<div class="ds-seg lk-mode" role="radiogroup" aria-label="配置の決め方">${b('off')}${b('on')}</div>${on ? '<button type="button" class="ds-wide" data-put-move>置き場所を動かす</button>' : ''}`;
    },
    // 正解の時に出る物があるか — ある問題は、解答の一覧や全画面の正解で隠さず、置いた画面のまま発表する
    late: (p) => !!p && p.items.some(i => i.k === 'ans' || i.on === 'ans'),
    // deck.js に渡す形
    slide: (q, kind, items) => ({ ...q, pk: kind, dk: { v: 1, items } }), // pk … この形式（fits）。フリーの画面には無い

    // ---------- 初めの形: 今の「自動」に近い並び ----------
    start: function (q, conf, pic) {
        const d = q.design || {}, kind = this.fits(q, conf), c = arr(q.c), n = kind === 'free' ? 0 : c.length, out = [], add = (k, x, y, w, h, o) => out.push({ id: o && o.i !== undefined ? 'c' + o.i : k, k, x, y, w, h, ...o });
        const photo = !!(q.image || pic), len = [...plain(q.q)].length, side = App.Design ? App.Design.normalizeLayout(q.layout || d.layout) : 'top', row = n && ['left', 'right'].includes(side);
        const num = App.ChoiceSkin.numOn(d, q.type, conf), pics = App.HasItemImg(q), L = 32, END = ['free', 'assoc'].includes(kind) ? 660 : 810; // 下は、正解の帯（一問一答・連想）・正解した人の帯の分を空ける
        let y = num || q.title ? 104 : 60;
        if (num) add('num', L, 28, 190, 62, { look: 'tag' });
        if (q.title) add('title', num ? 240 : L, 28, 1000, 62, { look: 'band' });
        if (kind === 'free') {
            if (photo) { add('photo', 300, y, 1000, END - 200 - y, { fit: 'contain' }); add('q', L, END - 180, 1536, 180, { look: 'plate' }); } else add('q', L, 170, 1536, 480, { look: 'plate' });
            return out;
        }
        // 選択肢の入る所 [x, y, w, h]
        let box;
        if (row) {
            const x = side === 'left' ? L : 816, pw = 752;
            if (photo) { add('photo', x, y, pw, 380, { fit: 'contain' }); add('q', x, y + 400, pw, END - y - 400, { look: 'plate' }); } else add('q', x, y, pw, END - y, { look: 'plate' });
            box = [side === 'left' ? 816 : L, y, pw, END - y];
        } else {
            const qh = kind === 'assoc' ? 130 : photo ? 150 : len > 60 ? 260 : len > 25 ? 220 : 180;
            if (photo && kind === 'assoc') { add('q', L, y, 1536, qh, { look: 'plate' }); y += qh + 30; add('photo', 1090, y, 478, END - y, { fit: 'contain' }); box = [L, y, 1030, END - y]; }
            else {
                if (photo) { add('photo', 420, y, 760, 290, { fit: 'contain' }); y += 306; }
                add('q', L, y, 1536, qh, { look: 'plate' }); y += qh + 30; box = [L, y, 1536, END - y];
            }
        }
        const cols = Math.max(1, Math.min(n || 1, kind === 'assoc' ? (n > 4 ? 2 : 1) : row ? (n > 6 ? 2 : 1) : App.StageCols(q))), rows = Math.ceil(n / cols), gap = rows > 5 ? 12 : 22;
        const w = (box[2] - gap * (cols - 1)) / cols, h = Math.min(q.ox || pics ? 520 : 150, (box[3] - gap * (rows - 1)) / rows);
        for (let i = 0; i < n; i++) add('choice', Math.round(box[0] + (i % cols) * (w + gap)), Math.round(box[1] + Math.floor(i / cols) * (h + gap)), Math.round(w), Math.round(h), { i });
        return out;
    },

    // ---------- 足りない物を、空いた所へ（items は変えず、足した並びを返す） ----------
    whole: function (items, q, kind, no) {
        const n = kind === 'free' ? 0 : arr(q.c).length, out = items.filter(i => i.k !== 'choice' || i.i < n), has = (k) => out.some(i => i.k === k);
        const box = out.filter(i => i.k === 'choice'), miss = Array.from({ length: n }, (_, i) => i).filter(i => !box.some(x => x.i === i));
        const put = (list, size, o, min, under) => { // list … 足す物、size … 1つの大きさ。全部が入る、一番大きい大きさで。min … これより小さくなるなら置かない（false）。under … 今ある選択肢の下だけ
            for (const f of [1, .85, .7, .55, .42, .32].filter(f => !min || f >= min)) {
                const w = Math.round(size[0] * f), h = Math.round(size[1] * f), at = this.room(out, w, h, list.length, !!q.image, under);
                if (at.length === list.length || f === .32) { list.forEach((x, i) => { const [ax, ay] = at[i] || [Math.round((W - w) / 2), H - h - 20]; out.push({ ...x, x: ax, y: ay, w, h, ...o }); }); return true; }
            }
            return false;
        };
        // 空きに入らない時は、選択肢のまとまりの中で並べ直す（選択肢の数を増やす・写真の分を左に空ける）。まとまりの中に、ほかの物が置いてあれば false
        const again = (more, pic) => {
            const l = out.filter(i => i.k === 'choice'); if (!l.length || l.some(i => i.r)) return false;
            const x = Math.min(...l.map(i => i.x)), y = Math.min(...l.map(i => i.y)), w = Math.max(...l.map(i => i.x + i.w)) - x, h = Math.max(...l.map(i => i.y + i.h)) - y;
            if (out.some(i => i.k !== 'choice' && !wide(i) && i.x < x + w && x < i.x + i.w && i.y < y + h && y < i.y + i.h) || (pic && (w < 900 || h < 220))) return false;
            const m = l.length + more.length, side = pic ? Math.round(w * .36) : 0, cw = w - side;
            let cols = Math.max(1, new Set(l.map(i => i.x)).size), rows = Math.ceil(m / cols), gap = rows > 4 ? 12 : 20;
            while ((h - gap * (rows - 1)) / rows < 72 && cols < 4) { cols++; rows = Math.ceil(m / cols); gap = rows > 4 ? 12 : 20; }
            const bw = Math.floor((cw - gap * (cols - 1)) / cols), bh = Math.floor((h - gap * (rows - 1)) / rows), all = [...l, ...more.map(i => ({ ...l[l.length - 1], id: 'c' + i, i }))].sort((a, b) => a.i - b.i);
            const now = all.map((c, i) => ({ ...c, x: x + side + (i % cols) * (bw + gap), y: y + Math.floor(i / cols) * (bh + gap), w: bw, h: bh }));
            out.splice(0, out.length, ...out.filter(i => i.k !== 'choice'), ...now);
            if (pic) out.push({ id: 'photo', k: 'photo', fit: 'contain', x, y, w: side - 24, h });
            return true;
        };
        if (!has('q')) put([{ id: 'q', k: 'q', look: 'plate' }], [1200, 180]);
        if (q.title && !has('title')) put([{ id: 'title', k: 'title', look: 'band' }], [800, 80]);
        if (miss.length) { const one = box[box.length - 1], a = [miss.map(i => ({ id: 'c' + i, k: 'choice', i })), one ? [one.w, one.h] : [740, 130], one && one.look ? { look: one.look } : {}]; if (!put(...a, .85, box.length) && !again(miss)) put(...a); }
        if (q.image && !has('photo') && !(no || []).includes('photo')) { const a = [[{ id: 'photo', k: 'photo', fit: 'contain' }], [640, 400], {}]; if (!put(...a, .55) && !again([], true)) put(...a); }
        return out;
    },
    // w×h が n 個入る空き（上から、左から）。pic … 写真のある問題か（無ければ、写真の場所も空き）
    room: function (items, w, h, n, pic, under) {
        const o = items.filter(i => !wide(i) && !(i.k === 'img' || i.k === 'shape' || (i.k === 'photo' && !pic))).map(i => [i.x, i.y, i.w, i.h]), out = [];
        const xs = [...new Set([...items.filter(i => i.k === 'choice').map(i => i.x), 32, 80, Math.round((W - w) / 2), W - 32 - w, W - 80 - w])].filter(x => x >= 0 && x + w <= W).sort((a, b) => a - b);
        const low = Math.max(0, ...items.filter(i => i.k === 'choice').map(i => i.y + i.h)), ys = Array.from({ length: Math.max(0, Math.ceil((H - 40 - h) / 10) + 1) }, (_, i) => 24 + i * 10).filter(y => y + h <= H - 16); // 今ある選択肢の下から先に探す
        for (const y of [...ys.filter(y => y >= low), ...(under ? [] : ys.filter(y => y < low))]) for (const x of xs) {
            if (out.length < n && ![...o, ...out.map(([a, b]) => [a, b, w, h])].some(([a, b, c, e]) => x < a + c + 14 && a < x + w + 14 && y < b + e + 10 && b < y + h + 10)) out.push([x, y]);
        }
        return out;
    },
    live: (q) => Deck.items(q).filter(i => i && (i.k !== 'choice' || i.i < arr(q.c).length)),

    // ---------- 1つの物に、その問題の中身を入れる（deck.js draw から。元の物は変えない） ----------
    order: function (q) { // 並べ替えの正しい順（番号）。決まっていなければ []
        const l = Array.isArray(q.correct) ? q.correct.map(Number) : String(q.correct || '').split('').map(ch => ch.charCodeAt(0) - 65), n = arr(q.c).length;
        return l.length === n && new Set(l).size === n && l.every(i => i >= 0 && i < n) ? l : [];
    },
    fill: function (it, q, o) {
        const text = (t, ph, look) => ({ ...it, k: 'text', b: it.k, look: it.look || look, t: plain(t), ph });
        if (it.k === 'q') return text(q.q, '問題文', 'plate');
        if (it.k === 'title') return q.title ? text(q.title, 'タイトル', 'band') : null;
        if (it.k === 'num') return text(o.num || '第1問', '', 'tag');
        if (it.k === 'ans') return { ...text(o.correct !== undefined ? o.correct : App.Scenes.answerText(q, o.conf || {}), '正解', 'row'), on: 'ans', bg: it.bg || 'good' };
        if (it.k === 'photo') return { ...it, k: 'img', b: 'photo', src: q.image || '' };
        return it.k === 'choice' ? this.choice(it, q, o) : it;
    },
    choice: function (it, q, o) {
        const c = arr(q.c), i = it.i, d = Deck.look(q.design), kind = q.pk, t = plain(c[i]), only = d.cImgMode === 'only', img = arr(q.cImg)[i] || '', x = { t: img && only ? '' : t, full: t, img, ph: !!o.edit && !t && !img };
        if (x.ph) x.t = kind === 'assoc' ? 'ヒント' : '選択肢';
        const out = { ...it, src: img, cd: x };
        if (kind === 'assoc') { // まだ開いていないヒントは、場所だけ。正解の時に、開かなかった分を暗く出す
            const open = !!o.edit || !!(o.rev || {})[i];
            Object.assign(x, { lab: `ヒント${i + 1}`, long: true, dim: !!o.ans && !open });
            if (!open && !o.ans) { x.t = ''; x.img = ''; out.src = ''; }
        } else if (kind === 'sort') { // 正解の時は、置いた場所はそのままで、中身が正しい順に入れ替わる
            const at = o.ans ? this.order(q).indexOf(i) : -1;
            x.lab = at >= 0 ? String(at + 1) : App.SortMark(q, i);
            x.on = at >= 0;
            const to = at >= 0 && this.live(q).find(s => s.k === 'choice' && s.i === at);
            if (to) Object.assign(out, { x: to.x, y: to.y, w: to.w, h: to.h, r: to.r || 0, go: +(at * (o.gap || 0)).toFixed(2) });
        } else {
            x.lab = App.NoChoiceTag(q, o.conf) ? '' : App.ChoiceLabel(i, App.PrefixOf(q));
            x.num = Deck.four(d, i, c.length);
            if (q.ox) { x.ox = i ? 'ng' : 'ok'; x.t = ''; x.ph = false; }
            x.on = !!o.ans && App.VarietyFrame.correctSet(q).has(i);
            x.dim = !!o.ans && !x.on;
            x.lit = !o.ans && o.focus === i;
            if (o.ans && o.focus === i) x.stamp = x.on ? 'ok' : 'ng';
            x.who = o.ans && o.who && o.who[i];
        }
        return out;
    },

    // ---------- モニター（viewer.js renderQuestionLayout の最初から）。映したら true ----------
    draw: function (V, box, q, st, rev) {
        const conf = V.config || {}, p = box && box.id === 'viewer-main-text' ? this.of(q, conf) : null;
        if (!p) return false;
        const d = q.design || {}, R = App.Reveal, ans = ANS.includes(st.step) && !R.waiting(q, st, d, conf);
        let el = box.querySelector(':scope > #viewer-put');
        const fresh = !el || el._q !== st.qIndex, first = fresh && this._seen !== st.qIndex;
        box.classList.remove('q-side', 'tv-mekuri', 'sb-on', 'rv-fit', 'rv-tight');
        if (fresh) { el = document.createElement('div'); el.id = 'viewer-put'; el._q = st.qIndex; box.replaceChildren(el); } else [...box.children].forEach(e => { if (e !== el) e.remove(); });
        const s = this.slide(q, p.kind, p.items);
        if (fresh) Deck.fonts(s);
        const o = { design: d, decor: [], conf, correct: ans ? String(st.correct ?? '') : '', /* 正解の字は部屋から届く物（scenes.js はモニターでは読み込まない） */ rev: rev || {}, num: App.ChoiceSkin.boardLabel(st), gap: R.sortDelay(q, conf), name: st.currentAnswerer ? st.currentAnswererName : '', first, ...this.people(V, q, st) };
        // 解答の一覧から戻った時は、並べ替える前の場所から動かす
        if (fresh && ans && V._putSeen) { Deck.draw(el, s, { ...o, ans: false }); void el.offsetWidth; }
        Deck.draw(el, s, { ...o, ans, play: !!V._putSeen });
        V._putSeen = true; this._seen = st.qIndex;
        return true;
    },
    people: function (V, q, st) {
        const R = App.Reveal, conf = V.config || {}, ps = Object.values(V._players || {}).filter(p => p && p.name && !p.isHost), who = {};
        if (q.type === 'choice' && R.on('rvDist', conf, q.design || {}, q)) { const t = R.tally(q, st); arr(q.c).forEach((_, i) => { who[i] = R.distLabels(t, i); }); }
        return { who, focus: q.type === 'choice' ? App.VarietyFrame.focusAnswer(st, V._players) : null, scores: ps.map(p => [p.name, Number(p.periodScore) || 0]).sort((a, b) => b[1] - a[1]) };
    },
    updateLive: function (V) {
        const el = document.getElementById('viewer-put');
        if (el && el._dk && V._st) Deck.draw(el, el._dk[0], { ...el._dk[1], play: false, ...this.people(V, el._dk[0], V._st) });
    },
    shown: (box) => !!(box && box.querySelector(':scope > #viewer-put')),
    // 正解の帯・正解した人の帯は、置いた物にいちばん重ならない高さに（同じなら下）
    seat: function (box) {
        const el = box && box.querySelector(':scope > #viewer-put'), b = el && box.querySelector(':scope > :is(.rv-strip, .rv-band)');
        if (!b || !el.clientHeight) return;
        const k = H / el.clientHeight, h = b.offsetHeight * k + 24, w = b.offsetWidth * k, x = (W - w) / 2, [q, o] = el._dk, COST = { q: 4, title: 2, ans: 6, choice: 4, text: 2, photo: 1 };
        const l = this.live(q).map(i => this.fill(i, q, o)).filter(i => i && !wide(i) && Deck.shown(i, o)).map(i => [i, COST[i.b || i.k] || 1]);
        let best = null;
        for (let low = 14; low + h <= H; low += 8) {
            const y = H - low - h, c = l.reduce((n, [i, m]) => n + m * Math.max(0, Math.min(x + w, i.x + i.w) - Math.max(x, i.x)) * Math.max(0, Math.min(y + h, i.y + i.h) - Math.max(y, i.y)), 0);
            if (!best || c < best.c - 1) best = { c, low };
        }
        if (best) b.style.setProperty('bottom', `${((best.low + 12) / 9).toFixed(2)}cqh`, 'important');
    },

    // ---------- 置いた画像（保存・配信の時に '@img:N' へまとめる — variety_frame.js、モニターで戻す — viewer.js） ----------
    mapSrc: function (q, f) {
        const d = this.design(q), out = {};
        if (d && arr(d.items).some(i => i && i.src)) out.design = { ...q.design, put: Deck.mapSrc(d, f) };
        if (q && q.put && arr(q.put.items).some(i => i && i.src)) out.put = Deck.mapSrc(q.put, f);
        return out;
    },
    srcs: function (q) { const d = this.design(q); return [...arr(d && d.items), ...arr(q && q.put && q.put.items)].map(i => i && i.src).filter(Boolean); },
};
})();
