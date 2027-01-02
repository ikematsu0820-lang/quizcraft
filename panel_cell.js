/* =========================================================
 * panel_cell.js — スマホ: マスの上に直接書く（2026-12-31 持ち主が案C「マスの上に書く」を選び、ジャンル×点・カードも同じ形に）
 *
 *   マスを押すと、盤のまま書く画面になる。上のタブで書く面（見出し／問題文／正解／点 など — KIND）を選び、選んだマスの上に欄を1つだけ重ねる。
 *   「次へ」で次のマスへ。最後のマスまで来たら、まだ空きのある次の面の1つ目へ。点は順番に入れない（押した時だけ — numpad.js）。
 *   ジャンル×点は、上のジャンル名と左の点も盤の上で書く。ドボンの印は、ここではなく最初の画面のマスで付ける（card_grid.js 2027-01-01）。
 *   カードのマスの中身は cellHtml、行の数と低いマスは fitCells の1か所だけ。最初の画面（card_grid.js）も同じ物を使う。
 *   書いた字はすぐ元の行（.pb-row / .pbq-item / .choice-row / .ng-row）に入る。PCは今までどおり。
 * =======================================================*/
window.App = window.App || {};

App.PanelCell = {
    PB: function () { return window.App.PanelBoard; },
    esc: function (s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },
    list: function () { return document.getElementById('pb-list'); },
    many: function () { return this.PB().formNow() === 'many'; },
    all: function (sel, root) { return [...(root || document).querySelectorAll(sel)]; },
    secs: function () { return this.all('#pbq-board .pbq-genre'); },
    gname: function (sec) { return sec.querySelector('.pbq-gname').value.trim() || sec.querySelector('.pbq-gname').placeholder; },

    // 盤の種類ごと: 行・書く面・閉じた後に元の画面を描き直す事。面の印は q=改行できる・num=数字の盤・must=「次へ」で続けて入れる・under=下に薄く出す、もう片方の欄。card=最初の画面とマスの見え方が同じ（panel_board.css）
    KIND: {
        // パネル（1対1・1対多）: 見出しの画像＝マスの表、問題の画像＝選んだ時。1対多は開いた時なので正解に
        panel: {
            row: '.pb-row', rows: (T) => T.all('#pb-list .pb-row'),
            faces: (T) => {
                const many = T.many(), count = document.getElementById('creator-view')?.classList.contains('pb-count');
                return [
                    many || T.PB().frontNow() === 'a' ? { k: 'h', name: '見出し', sel: '.pb-label', img: '_fimg' } : null,
                    many ? null : { k: 'q', name: '問題文', sel: '.pb-pq', img: '_img', q: true },
                    { k: 'a', name: '正解', sel: '.pb-answer', img: many ? '_img' : null },
                    many && !count ? { k: 'p', name: '点', sel: '.pb-pts', num: true } : null, // 1対1の点はルールで一律
                ].filter(Boolean);
            },
            // 初めては、1対1は見出し（表が問題文なら問題文）、1対多は正解から
            first: (T) => T.many() ? 'a' : T.PB().frontNow() === 'a' ? 'h' : 'q',
            tag: (T, r) => T.PB().oldTag(r), // 前の1対1に付いている点
            done: (T) => { T.PB()._nSel = T._i; if (T.list()) T.PB().renderNumGrid(T.list()); },
        },
        // ジャンル×点: 縦の列ごとに（ジャンルの上から下へ、次のジャンルへ）
        genre: {
            row: '.pbq-item', rows: (T) => T.all('#pbq-board .pbq-item'),
            faces: () => [{ k: 'q', name: '問題文', sel: '.pbq-q', img: '_img', q: true }, { k: 'a', name: '正解', sel: '.pbq-a' }, { k: 'p', name: '点', sel: '.pbq-pts', num: true }],
            first: () => 'q',
            no: (T, r) => `${T.gname(r.closest('.pbq-genre'))} ${r.querySelector('.pbq-pts').value}`.trim(),
            done: (T) => {
                const board = document.getElementById('pbq-board'), r = T.rows()[T._i], sec = T._h && T._h.t === 'g' ? T.secs()[T._h.i] : r && r.closest('.pbq-genre');
                if (!board) return;
                T.PB()._bSel = { g: Math.max(0, T.secs().indexOf(sec)), i: r && sec === r.closest('.pbq-genre') ? T.all('.pbq-item', sec).indexOf(r) : 0 };
                T.PB().sortRows(board); // 点を変えた行は、書き終えてから小さい順に
                T.PB().renderGenreTabs(board);
            },
        },
        dobon: {
            row: '.choice-row', rows: (T) => T.all('#creator-choices-list .choice-row'), card: true,
            faces: () => [{ k: 't', name: 'カード', sel: '.choice-text-input', img: '_img' }],
            first: () => 't',
            no: (T, r, k) => (r.querySelector('.choice-label-text')?.textContent || '').trim() || k + 1,
            bad: (r) => r.querySelector('.choice-correct-chk').checked,
            done: (T) => T.cardDone('dobon'),
        },
        sum: {
            row: '.ng-row', rows: (T) => T.all('#ng-items-list .ng-row'), card: true,
            faces: () => [{ k: 't', name: 'カード', sel: '.ng-name', under: '.ng-value' }, { k: 'n', name: '数', sel: '.ng-value', num: true, must: true, under: '.ng-name' }],
            first: () => 't',
            done: (T) => T.cardDone('sum'),
        },
        // ルーレット: 段ごとに列の数が違う盤（描き方は roulette.js boardHtml）。左の ×◯ も盤の上で押して直す
        rl: {
            row: '.rle-c', rows: (T) => T.all('#rl-board .rle-c'),
            faces: () => [{ k: 't', name: '言葉', sel: '.rle-t', ok: '.rle-h' }],
            first: () => 't',
            no: (T, r) => `×${r.closest('[data-b]').querySelector('.rle-x').value}`,
            bad: (r) => r.classList.contains('is-hit'), mark: 'is-hit',
            heads: (T) => T.all('#rl-board .rle-x'),
            board: (T, cls) => {
                const R = window.App.Roulette, E = window.App.RouletteEdit, C = window.App.Creator, rows = T.rows();
                const at = new Map(rows.map((r, k) => [r.dataset.a, k])), h = T._h;
                return R.boardHtml(R.grid(E.toQ(C), true), {
                    tag: 'button', all: true,
                    cell: (c) => ({ cls: cls(rows[at.get(c.id)], at.get(c.id)), attr: ` data-k="${at.get(c.id)}"` }),
                    x: (b) => `<button type="button" data-h="x" data-n="${b.i}" class="${h && h.i === b.i ? 'on' : ''}">×${b.x}</button>`,
                });
            },
            done: (T) => {
                const E = window.App.RouletteEdit, C = window.App.Creator;
                E.changed(C, document.getElementById('rank-bet-pick'));
            },
        },
    },
    cardDone: function (kind) { const G = window.App.CardGrid; if (!document.getElementById('cg-wrap')) return; G._sel = this._i; G.render(window.App.Creator, kind); },
    kindOf: function (row) { return Object.values(this.KIND).find(K => row.matches(K.row)); },
    rows: function () { return this._K.rows(this); },
    faces: function () { return this._K.faces(this); },
    no: function (r, k, K = this._K) { return K.no ? K.no(this, r, k) : k + 1; },
    // マスの中身（番号・字か絵・下に薄くもう片方の欄）
    filled: function (r, f) { return !!(this.val(r, f).trim() || (f.img && r[f.img])); },
    cellHtml: function (K, f, r, k) {
        const t = this.val(r, f).replace(/\n/g, ' ').trim(), im = f.img && r[f.img], un = f.under ? r.querySelector(f.under).value.trim() : '';
        return `${K === this.KIND.genre ? '' : `<b>${this.esc(this.no(r, k, K))}</b>`}<span${un ? ' class="pc-up"' : ''}>${t ? this.esc(t.slice(0, 40)) : im ? `<img src="${im}" alt="">` : ''}</span>${un ? `<i>${this.esc(un.slice(0, 20))}</i>` : ''}${K.tag ? K.tag(this, r) : ''}`;
    },
    // マスの高さ → 字の行数（--pc-n。下に薄い字がある時は --pc-u）と、低いマスの形（.pc-low）
    fitCells: function (el, h) {
        const low = h < 48, n = (sp) => String(Math.max(1, Math.floor((h - sp) / 16)));
        el.classList.toggle('pc-low', low);
        el.style.setProperty('--pc-n', n(low ? 4 : 20));
        el.style.setProperty('--pc-u', n(low ? 4 : 34));
    },
    face: function () { return this.faces().find(f => f.k === this._f) || this.faces()[0]; },
    // 今書いている所: いつもはマスの今の面。ジャンル×点は、上のジャンル名（t:'g'）と左の行の点（t:'r'）も
    cur: function () {
        const h = this._h;
        if (h && h.t === 'g') { const row = this.secs()[h.i]; return { f: { k: 'g', sel: '.pbq-gname' }, row, el: row.querySelector('.pbq-gname') }; }
        if (h && h.t === 'x') return { f: { k: 'x', num: true }, row: null, el: this._K.heads(this)[h.i] };
        if (h) return { f: { k: 'r', num: true }, row: null, el: this._rp };
        const f = this.face(), row = this.rows()[this._i];
        return { f, row, el: row && row.querySelector(f.sel) };
    },
    val: function (row, f) { return row ? (row.querySelector(f.sel) || {}).value || '' : ''; },
    // 盤の列の数は、作る画面の盤と同じ
    cols: function () {
        const g = document.querySelector('#creator-view .pbg-num:not(.ig-grid)'); // 縦・横の数の下の小さな盤（item_grid.js）ではなく、書く盤
        return Math.max(1, (g ? g.style.gridTemplateColumns.match(/repeat\((\d+)/) || [] : [])[1] || 4);
    },

    // row = 押したマスの行（ジャンル名を押した時は .pbq-genre）
    open: function (row) {
        if (this._ov) return;
        document.getElementById('pc-ov')?.remove(); // しまっている途中の前の画面
        const PB = this.PB(), S = window.App.CreatorScript, sec = row.matches('.pbq-genre') ? row : null;
        const K = this._K = sec ? this.KIND.genre : this.kindOf(row);
        this._i = Math.max(0, this.rows().indexOf(sec ? sec.querySelector('.pbq-item') : row));
        this._h = sec ? { t: 'g', i: this.secs().indexOf(sec) } : null;
        // 前に書いていた面のまま（形やマスの表を替えた後は、最初の面から）
        const key = `${K.row}${K === this.KIND.panel && (this.many() || PB.frontNow())}`;
        if (this._fFor !== key) { this._fFor = key; this._f = K.first(this); }
        const ov = document.createElement('div');
        ov.id = 'pc-ov';
        ov.classList.toggle('pc-card', !!K.card);
        ov.innerHTML = `
            <div class="pc-head"><b></b><span></span><button type="button" class="csp-br" tabindex="-1">改行</button><button type="button" class="pc-done">完了</button></div>
            <div class="pc-faces" role="tablist" aria-label="書く面">${this.faces().map(f => `<button type="button" role="tab" data-face="${f.k}">${f.name}</button>`).join('')}</div>
            <div class="pc-scroll"><div class="pc-board"><div class="pc-cells"></div>
                <div class="pc-in"><textarea rows="1" class="pc-ta" enterkeyhint="next"></textarea><textarea rows="1" class="pc-ta" enterkeyhint="next"></textarea><button type="button" class="pc-ok">正解</button><button type="button" class="pc-num"></button><button type="button" class="pc-img" aria-label="画像"></button><button type="button" class="pc-gdel" aria-label="このジャンルを消す">×</button></div>
            </div><button type="button" class="pc-add" aria-label="パネルを追加">＋</button></div>`;
        const $ = (s) => ov.querySelector(s);
        this._ov = ov;
        // 欄は2つを替わりばんこに使う（1つを使い回すと、変換中の字が次のマスに入る）
        this._tas = [...ov.querySelectorAll('textarea')];
        this._tas.forEach(ta => {
            ta.addEventListener('input', () => this.write(ta));
            ta.addEventListener('blur', () => { this.write(ta); });
            ta.addEventListener('keydown', (e) => {
                if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
                e.preventDefault();
                this.next();
            });
        });
        // 押しても書いている欄から離れない（キーボードを出したまま、次のマス・次の面へ）
        ov.addEventListener('mousedown', (e) => { if (!e.target.closest('textarea')) e.preventDefault(); });
        $('.pc-cells').addEventListener('click', (e) => {
            const c = e.target.closest('button');
            if (!c) return;
            if (c.dataset.h) this.goHead(c.dataset.h, Number(c.dataset.n)); else this.go(Number(c.dataset.k));
        });
        // 行の点は、その行の全ジャンルに入れる（作る画面の左の列と同じ）
        this._rp = document.createElement('input');
        this._rp.type = 'number';
        this._rp.addEventListener('input', (e) => { const j = this._h.i; this.secs().forEach(x => { const r = this.all('.pbq-item', x)[j]; if (r) r.querySelector('.pbq-pts').value = e.target.value; }); });
        $('.pc-gdel').onclick = async () => {
            const n = this.secs().length;
            await this.cur().row.querySelector('.pbq-gdel').onclick();
            if (this._ov && this.secs().length < n) { this._i = 0; this.goHead('g', Math.min(this._h.i, this.secs().length - 1)); }
        };
        $('.pc-faces').addEventListener('click', (e) => { const b = e.target.closest('[data-face]'); if (b) { this._f = b.dataset.face; this.go(this._i); } });
        $('.pc-num').onclick = () => this.numpad();
        $('.pc-img').onclick = () => this.pickImg();
        $('.pc-ok').onclick = () => { const { f, row } = this.cur(), c = row.querySelector(f.ok); c.checked = !c.checked; c.dispatchEvent(new Event('change', { bubbles: true })); if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon(); this.paint(); this.place(); };
        $('.pc-add').onclick = () => { PB.addRow(this.list(), { label: '', answer: '', pts: '' }); this.go(this.rows().length - 1); };
        $('.pc-done').onclick = () => this.close();
        if (S && S.lineBreakBtn) S.lineBreakBtn($('.csp-br'), ov, 'textarea[data-q]');
        const vv = window.visualViewport;
        this._fit = () => { ov.style.height = `${(vv ? vv.height : window.innerHeight) | 0}px`; ov.style.top = `${(vv ? vv.offsetTop : 0) | 0}px`; this.layout(); };
        window.App.Sheet.show(ov, () => this.close(), { full: true }); // 下から出て、下へしまう（dialog.js）
        document.body.classList.add('cs-popping');
        if (vv) { vv.addEventListener('resize', this._fit); vv.addEventListener('scroll', this._fit); }
        window.addEventListener('resize', this._fit);
        this._fit();
        if (sec) this.enter(); else this.go(this._i);
    },

    // 書いた字を元の行へ（欄が覚えているマスと面に入れる）
    write: function (ta) {
        const b = ta._b;
        if (!b || !b.el.isConnected) return;
        const v = b.f.q ? ta.value : ta.value.replace(/\n/g, ' ');
        if (b.el.value === v) return;
        b.el.value = v;
        b.el.dispatchEvent(new Event('input', { bubbles: true }));
        b.el.dispatchEvent(new Event('change', { bubbles: true }));
        this.paint();
        this.place();
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },

    go: function (i) {
        const rows = this.rows(), f = this.face();
        this._h = null;
        this._i = Math.max(0, Math.min(i, rows.length - 1));
        this._f = f.k;
        this.enter();
    },
    goHead: function (t, i) { this._h = { t, i }; this.enter(); },
    // 今の所の欄を出す
    enter: function () {
        const { f, el } = this.cur(), prev = this._ta;
        if (f.num) {
            this._ta = null;
            if (prev) prev.blur();
            if (f.k === 'r') el.value = this.PB().boardRowPts(document.getElementById('pbq-board'))[this._h.i] ?? '';
        } else {
            const ta = this._tas.find(t => t !== prev);
            ta._b = null;
            ta.value = el.value;
            ta._b = { el, f };
            if (f.q) ta.dataset.q = '1'; else delete ta.dataset.q;
            this._ta = ta;
        }
        this._tas.forEach(t => t.classList.toggle('on', t === this._ta));
        this.paint();
        this.layout();
        if (this._ta) { this._ta.focus({ preventScroll: true }); this._ta.setSelectionRange(this._ta.value.length, this._ta.value.length); }
        else this.numpad();
    },
    next: function () {
        const rows = this.rows();
        // ジャンル名は次のジャンルへ、最後まで来たら最初のマスへ
        if (this._h) { if (this._h.i < this.secs().length - 1) this.goHead('g', this._h.i + 1); else { this._f = this._K.first(this); this.go(0); } return; }
        if (this._i < rows.length - 1) { this.go(this._i + 1); return; }
        const fs = this.faces().filter(f => !f.num || f.must);
        const to = fs.slice(fs.findIndex(f => f.k === this._f) + 1).find(f => rows.some(r => !this.filled(r, f)));
        if (to) { this._f = to.k; this.go(0); } else this.close();
    },

    // 盤のマス: 今の面の字（画像だけなら絵の印）と、左上の小さな番号
    paint: function () {
        const ov = this._ov, { f, row, el } = this.cur(), face = this.face(), rows = this.rows(), K = this._K, h = this._h;
        const G = K === this.KIND.genre ? this.secs() : null;
        ov.querySelector('.pc-head b').textContent = h ? ({ g: 'ジャンル', x: '倍率' }[h.t] || '点') : this.no(row, this._i);
        ov.querySelector('.pc-head span').textContent = h || G ? '' : `／ ${rows.length}`;
        ov.querySelectorAll('.pc-faces button').forEach(b => { const on = !h && b.dataset.face === f.k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        const clsOf = (r, k) => [!h && k === this._i && 'on', this.filled(r, face) && 'has', K.bad && K.bad(r) && (K.mark || 'bad')].filter(Boolean).join(' ');
        ov.querySelector('.pc-cells').classList.toggle('is-board', !!K.board);
        const cell = (r, k, at) => `<button type="button" data-k="${k}" class="${clsOf(r, k)}"${at || ''}>${this.cellHtml(K, face, r, k)}</button>`;
        if (K.board) {
            ov.querySelector('.pc-cells').innerHTML = K.board(this, clsOf);
            window.App.Roulette.fit(ov.querySelector('.pc-cells'));
        } else if (G) {
            // 上にジャンル名、左に行の点（作る画面・モニターと同じ並び）
            const head = (t, i, txt, at) => `<button type="button" data-h="${t}" data-n="${i}" class="pc-h${h && h.t === t && h.i === i ? ' on' : ''}" style="grid-area:${at}">${txt}</button>`;
            ov.querySelector('.pc-cells').innerHTML = rows.map((r, k) => { const s = r.closest('.pbq-genre'); return cell(r, k, ` style="grid-area:${this.all('.pbq-item', s).indexOf(r) + 2}/${G.indexOf(s) + 2}"`); }).join('')
                + G.map((s, i) => head('g', i, `<span>${this.esc(this.gname(s))}</span>`, `1/${i + 2}`)).join('')
                + this.PB().boardRowPts(document.getElementById('pbq-board')).map((v, i) => head('r', i, this.esc(v || '点'), `${i + 2}/1`)).join('');
        } else ov.querySelector('.pc-cells').innerHTML = rows.map((r, k) => cell(r, k)).join('');
        const img = ov.querySelector('.pc-img'), src = f.img && row ? row[f.img] : null;
        ov.querySelector('.pc-faces').hidden = this.faces().length < 2;
        const okb = ov.querySelector('.pc-ok'), okOn = !!(f.ok && row.querySelector(f.ok).checked);
        okb.hidden = !f.ok; okb.classList.toggle('on', okOn); okb.setAttribute('aria-pressed', okOn);
        img.hidden = !f.img;
        img.innerHTML = src ? `<img src="${src}" alt="">` : window.App.Icons ? window.App.Icons.svg('image') : '';
        ov.querySelector('.pc-gdel').hidden = f.k !== 'g';
        const num = ov.querySelector('.pc-num');
        num.hidden = !f.num;
        num.textContent = f.num ? el.value || (f.name || '点') : '';
        num.classList.toggle('ph', !!f.num && !el.value);
        ov.querySelector('.pc-add').hidden = K !== this.KIND.panel || !!(this.PB()._shape && this.PB()._shape.set);
    },
    // マスの高さ: 見えている高さに全部の行が入るように（低くしすぎない — 入らない時は送る）
    layout: function () {
        const ov = this._ov;
        if (!ov) return;
        const sc = ov.querySelector('.pc-scroll'), cells = ov.querySelector('.pc-cells');
        const G = this._K === this.KIND.genre ? this.secs() : null, bd = ov.querySelector('.pc-board');
        const c = G ? G.length : this.cols(), n = this.rows().length, r = G ? Math.max(1, ...G.map(s => this.all('.pbq-item', s).length)) : Math.ceil(n / c), gap = c >= 6 || r >= 6 ? 4 : 6;
        if (this._K.board) this.boardHeight(sc, cells);
        const add = G ? 36 + gap : ov.querySelector('.pc-add').hidden ? 0 : 50; // 盤のほかに要る高さ（ジャンル名の行・「＋」）
        const h = Math.max(30, Math.min(76, Math.floor((sc.clientHeight - 12 - add - (r - 1) * gap) / r)));
        cells.style.gridTemplateColumns = `${G ? '36px ' : ''}repeat(${c}, minmax(0, 1fr))`;
        cells.style.gridTemplateRows = G ? '36px' : '';
        cells.style.gridAutoRows = this._K.board ? '' : `${h}px`;
        if (this._K.board) cells.style.gridTemplateColumns = '';
        // ジャンルが多い時は、1列が細くなりすぎる前に横へ送る
        bd.style.width = G ? `${Math.max(sc.clientWidth, 36 + c * (52 + gap))}px` : '';
        cells.style.gap = `${gap}px`;
        const half = !G && !this._K.board && this.PB().paged(c), W = sc.clientWidth, pc = Math.ceil(c / 2); // 8列からは、ほかの盤と同じに半分ずつめくる（panel_board.js）
        sc.classList.toggle('is-half', half);
        ov.querySelector('.pb-map')?.remove();
        if (half) {
            bd.style.width = `${W * 2 + gap}px`;
            cells.style.gridTemplateColumns = `repeat(${c}, ${(W - (pc - 1) * gap) / pc}px)`;
            ov.querySelector('.pc-head .csp-br').insertAdjacentHTML('beforebegin', this.PB().mapHtml([...cells.children].map(b => ({ c: b.matches('.on') ? '' : b.matches('.bad') ? 'var(--mp-bad)' : b.matches('.has') ? 'var(--qc-sub)' : '', on: b.matches('.on') })), c));
        }
        if (this._K.board) ov.classList.remove('pc-low'); else this.fitCells(ov, h);
        this.place();
        const on = cells.querySelector('.on');
        if (!on) return;
        const top = on.offsetTop, bot = top + on.offsetHeight, lef = on.offsetLeft, rig = lef + on.offsetWidth;
        if (top < sc.scrollTop) sc.scrollTop = Math.max(0, top - 8); else if (bot > sc.scrollTop + sc.clientHeight) sc.scrollTop = bot - sc.clientHeight + 8;
        if (half) { sc.scrollLeft = lef > W ? W + gap : 0; this.PB().mapWire(ov.querySelector('.pb-map'), sc); }
        else if (lef < sc.scrollLeft) sc.scrollLeft = Math.max(0, lef - 8); else if (rig > sc.scrollLeft + sc.clientWidth) sc.scrollLeft = rig - sc.clientWidth + 8;
        this.place();
    },
    // 段ごとの盤: 全部の段が見える高さに（低くしすぎない — 入らない時は送る）
    boardHeight: function (sc, cells) {
        const lines = this.all('.rlb-line', cells), sum = lines.reduce((n, l) => n + Number(l.style.getPropertyValue('--r')), 0);
        const rest = lines.length * 6 + sum * 2 + lines.filter(l => l.matches('.is-split')).length * 26 + 12;
        cells.style.setProperty('--rlb-h', `${Math.max(36, Math.min(60, Math.floor((sc.clientHeight - rest) / Math.max(1, sum))))}px`);
        window.App.Roulette.fit(cells);
    },
    // 欄を、選んだマスの真ん中に重ねる（盤からはみ出さない）
    place: function () {
        const ov = this._ov, box = ov && ov.querySelector('.pc-in'), on = ov && ov.querySelector('.pc-cells .on');
        if (!on) return;
        const bd = ov.querySelector('.pc-board'), sc = ov.querySelector('.pc-scroll'), W = sc.clientWidth, L = sc.scrollLeft, { f } = this.cur();
        const w = Math.max(on.offsetWidth, f.q ? W - 4 : f.num ? 88 : Math.min(W - 4, 210));
        box.style.width = `${w}px`;
        let h = Math.max(48, Math.min(on.offsetHeight, 56));
        if (this._ta) {
            this._ta.style.height = 'auto';
            const th = Math.min(this._ta.scrollHeight, Math.max(48, ov.querySelector('.pc-scroll').clientHeight - 24));
            this._ta.style.height = `${th}px`;
            h = Math.max(h, th);
        }
        box.style.height = `${h}px`;
        const x = on.offsetLeft + on.offsetWidth / 2 - w / 2, y = on.offsetTop + on.offsetHeight / 2 - h / 2;
        box.style.left = `${L + Math.max(2, Math.min(x - L, W - w - 2))}px`;
        box.style.top = `${Math.max(2, Math.min(y, Math.max(2, bd.clientHeight - h - 2)))}px`;
    },

    // 点: どの数字の欄とも同じ盤で（numpad.js）。「決定」で次のマスへ
    numpad: function () {
        const { f, row, el } = this.cur(), NP = window.App.NumPad, at = this._h ? this._h.i : this._i, h = this._h;
        if (!el || !f.num || !NP) return;
        el.dataset.npLabel = h && h.t === 'x' ? '倍率' : h ? `${at + 1}行目　点` : `${(f.under && row.querySelector(f.under).value.trim().slice(0, 12)) || this.no(row, at)}　${f.name}`;
        if (el.placeholder === f.name) el.placeholder = ''; // 数字の盤に「点」「数」の字を大きく出さない
        NP.open(el);
        const ov = document.getElementById('np-ov');
        ov.addEventListener('click', (e) => {
            if (!ov._closing) return;
            this.paint();
            const last = (h ? this.all('.pc-h[data-h="r"]', this._ov).length : this.rows().length) - 1;
            if (e.target.closest('.np-ok') && at < last && !(h && h.t === 'x')) setTimeout(() => { if (this._ov && this._h === h && this.cur().f.num) { if (h) this.goHead('r', at + 1); else this.go(at + 1); } }, 0);
        });
    },
    pickImg: async function () {
        const { f, row } = this.cur(), II = window.App.ItemImage;
        if (!row || !II || !f.img) return;
        const after = (url) => {
            row[f.img] = url || null;
            if (f.img === '_fimg') this.PB().paintFimg(row); else if (II.decorateRow) II.decorateRow(row, row.querySelector('.pb-del, .pbq-del') || undefined);
            II.changed();
            if (this._ov) { this.paint(); this.place(); }
        };
        if (row[f.img]) {
            const v = await window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, kind: 'cancel' }], { list: true });
            if (v === 'off') { after(null); return; }
            if (v !== 'swap') return;
        }
        II.pick(after);
    },

    close: function () {
        const ov = this._ov;
        if (!ov) return;
        if (document.activeElement && ov.contains(document.activeElement)) document.activeElement.blur();
        this._tas.forEach(t => this.write(t));
        const vv = window.visualViewport;
        if (vv) { vv.removeEventListener('resize', this._fit); vv.removeEventListener('scroll', this._fit); }
        window.removeEventListener('resize', this._fit);
        this._ov = this._ta = null;
        // キーボードの上までしかない高さのまましまうと下が先に見えるので、画面の下まで伸ばしてからしまう
        ov.style.height = `${window.innerHeight - (parseInt(ov.style.top, 10) || 0)}px`;
        window.App.Sheet.hide(ov);
        document.body.classList.remove('cs-popping');
        const C = window.App.Creator;
        this._K.done(this);
        if (C && C.applyDesignToPreview) C.applyDesignToPreview();
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
};
