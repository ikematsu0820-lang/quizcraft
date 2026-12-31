/* =========================================================
 * panel_cell.js — スマホのパネル: マスの上に直接書く（2026-12-31 持ち主が案C「マスの上に書く」を選んだ）
 *
 *   マスを押すと、盤のまま書く画面になる。上のタブで書く面（見出し／問題文／正解／点）を選び、選んだマスの上に欄を1つだけ重ねる。
 *   「次へ」で次のマスへ。最後のマスまで来たら、まだ空きのある次の面の1つ目へ。点は順番に入れない（押した時だけ — numpad.js）。
 *   書いた字はすぐ元の行（#pb-list .pb-row）に入る。PC・ジャンル×点・カードは今までどおり（creator_script.js popItem）。
 * =======================================================*/
window.App = window.App || {};

App.PanelCell = {
    PB: function () { return window.App.PanelBoard; },
    esc: function (s) { return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },
    list: function () { return document.getElementById('pb-list'); },
    rows: function () { return [...document.querySelectorAll('#pb-list .pb-row')]; },
    many: function () { return this.PB().formNow() === 'many'; },
    // 書く面: 元の行の欄と、一緒に付ける画像（見出しの画像＝マスの表、問題の画像＝選んだ時。1対多は開いた時なので正解に）
    faces: function () {
        const many = this.many(), count = document.getElementById('creator-view')?.classList.contains('pb-count');
        return [
            { k: 'h', name: '見出し', sel: '.pb-label', img: '_fimg' },
            many ? null : { k: 'q', name: '問題文', sel: '.pb-pq', img: '_img' },
            { k: 'a', name: '正解', sel: '.pb-answer', img: many ? '_img' : null },
            count ? null : { k: 'p', name: '点', sel: '.pb-pts', img: null },
        ].filter(Boolean);
    },
    face: function () { return this.faces().find(f => f.k === this._f) || this.faces()[0]; },
    val: function (row, f) { return row ? (row.querySelector(f.sel) || {}).value || '' : ''; },
    // 盤の列の数は、作る画面の盤と同じ
    cols: function () {
        const g = document.querySelector('#creator-view .pbg-num');
        return Math.max(1, (g ? g.style.gridTemplateColumns.match(/repeat\((\d+)/) || [] : [])[1] || 4);
    },

    open: function (row) {
        if (this._ov) return;
        document.getElementById('pc-ov')?.remove(); // しまっている途中の前の画面
        const PB = this.PB(), S = window.App.CreatorScript;
        // 縦×横の盤は、行がまだ無いマスの分も足しておく（空の行は保存しない — panel_board.js readPanels）
        const cells = document.querySelectorAll('#creator-view .pbg-num .pbg-cell[data-k]').length;
        while (this.rows().length < cells) PB.addRow(this.list(), { label: '', answer: '', pts: '' });
        this._i = Math.max(0, this.rows().indexOf(row));
        // 前に書いていた面のまま。初めては、1対1は見出し（表が問題文なら問題文）、1対多は正解
        const key = `${this.many()}`;
        if (this._fFor !== key) { this._fFor = key; this._f = this.many() ? 'a' : PB.frontNow() === 'q' ? 'q' : 'h'; }
        const ov = document.createElement('div');
        ov.id = 'pc-ov';
        ov.innerHTML = `
            <div class="pc-head"><b></b><span></span><button type="button" class="csp-br" tabindex="-1">改行</button><button type="button" class="pc-done">完了</button></div>
            <div class="pc-faces" role="tablist" aria-label="書く面">${this.faces().map(f => `<button type="button" role="tab" data-face="${f.k}">${f.name}</button>`).join('')}</div>
            <div class="pc-scroll"><div class="pc-board"><div class="pc-cells"></div>
                <div class="pc-in"><textarea rows="1" class="pc-ta" enterkeyhint="next"></textarea><textarea rows="1" class="pc-ta" enterkeyhint="next"></textarea><button type="button" class="pc-num"></button><button type="button" class="pc-img" aria-label="画像"></button></div>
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
        $('.pc-cells').addEventListener('click', (e) => { const c = e.target.closest('[data-k]'); if (c) this.go(Number(c.dataset.k)); });
        $('.pc-faces').addEventListener('click', (e) => { const b = e.target.closest('[data-face]'); if (b) { this._f = b.dataset.face; this.go(this._i); } });
        $('.pc-num').onclick = () => this.numpad();
        $('.pc-img').onclick = () => this.pickImg();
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
        this.go(this._i);
    },

    // 書いた字を元の行へ（欄が覚えているマスと面に入れる）
    write: function (ta) {
        const b = ta._b;
        if (!b || !b.el.isConnected) return;
        const v = b.f.k === 'q' ? ta.value : ta.value.replace(/\n/g, ' ');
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
        this._i = Math.max(0, Math.min(i, rows.length - 1));
        this._f = f.k;
        const prev = this._ta;
        if (f.k === 'p') {
            this._ta = null;
            if (prev) prev.blur();
        } else {
            const ta = this._tas.find(t => t !== prev);
            ta._b = null;
            ta.value = this.val(rows[this._i], f);
            ta._b = { el: rows[this._i].querySelector(f.sel), f };
            if (f.k === 'q') ta.dataset.q = '1'; else delete ta.dataset.q;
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
        if (this._i < rows.length - 1) { this.go(this._i + 1); return; }
        const fs = this.faces().filter(f => f.k !== 'p');
        const to = fs.slice(fs.findIndex(f => f.k === this._f) + 1).find(f => rows.some(r => !this.val(r, f).trim() && !(f.img && r[f.img])));
        if (to) { this._f = to.k; this.go(0); } else this.close();
    },

    // 盤のマス: 今の面の字（画像だけなら絵の印）と、左上の小さな番号
    paint: function () {
        const ov = this._ov, f = this.face(), rows = this.rows();
        ov.querySelector('.pc-head b').textContent = this._i + 1;
        ov.querySelector('.pc-head span').textContent = `／ ${rows.length}`;
        ov.querySelectorAll('.pc-faces button').forEach(b => { const on = b.dataset.face === f.k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        ov.querySelector('.pc-cells').innerHTML = rows.map((r, k) => {
            const t = this.val(r, f).replace(/\n/g, ' ').trim(), im = f.img && r[f.img];
            return `<button type="button" data-k="${k}" class="${k === this._i ? 'on' : ''}${t || im ? ' has' : ''}"><b>${k + 1}</b><span>${t ? this.esc(t.slice(0, 40)) : im ? `<img src="${im}" alt="">` : ''}</span></button>`;
        }).join('');
        const row = rows[this._i], img = ov.querySelector('.pc-img'), src = f.img && row ? row[f.img] : null;
        img.hidden = !f.img;
        img.innerHTML = src ? `<img src="${src}" alt="">` : window.App.Icons ? window.App.Icons.svg('image') : '';
        const num = ov.querySelector('.pc-num');
        num.hidden = f.k !== 'p';
        num.textContent = f.k === 'p' ? this.val(row, f) || '点' : '';
        num.classList.toggle('ph', !this.val(row, f));
        ov.querySelector('.pc-add').hidden = !this.PB().boardSize().auto;
    },
    // マスの高さ: 見えている高さに全部の行が入るように（低くしすぎない — 入らない時は送る）
    layout: function () {
        const ov = this._ov;
        if (!ov) return;
        const sc = ov.querySelector('.pc-scroll'), cells = ov.querySelector('.pc-cells');
        const c = this.cols(), n = this.rows().length, r = Math.ceil(n / c), gap = c >= 6 || r >= 6 ? 4 : 6;
        const add = ov.querySelector('.pc-add').hidden ? 0 : 50;
        const h = Math.max(30, Math.min(76, Math.floor((sc.clientHeight - 12 - add - (r - 1) * gap) / r)));
        cells.style.gridTemplateColumns = `repeat(${c}, minmax(0, 1fr))`;
        cells.style.gridAutoRows = `${h}px`;
        cells.style.gap = `${gap}px`;
        ov.classList.toggle('pc-low', h < 48);
        cells.style.setProperty('--pc-n', String(Math.max(1, Math.floor((h - (h < 48 ? 4 : 20)) / 16))));
        this._g = { c, h, gap };
        this.place();
        const on = cells.children[this._i];
        if (on) { const top = on.offsetTop, bot = top + h; if (top < sc.scrollTop) sc.scrollTop = Math.max(0, top - 8); else if (bot > sc.scrollTop + sc.clientHeight) sc.scrollTop = bot - sc.clientHeight + 8; }
    },
    // 欄を、選んだマスの真ん中に重ねる（盤からはみ出さない）
    place: function () {
        const ov = this._ov, box = ov && ov.querySelector('.pc-in'), on = ov && ov.querySelector('.pc-cells').children[this._i];
        if (!on || !this._g) return;
        const bd = ov.querySelector('.pc-board'), W = bd.clientWidth, k = this._f;
        const w = Math.max(on.offsetWidth, k === 'q' ? W - 4 : k === 'p' ? 88 : Math.min(W - 4, 210));
        box.style.width = `${w}px`;
        let h = Math.max(48, Math.min(this._g.h, 56));
        if (this._ta) {
            this._ta.style.height = 'auto';
            const th = Math.min(this._ta.scrollHeight, Math.max(48, ov.querySelector('.pc-scroll').clientHeight - 24));
            this._ta.style.height = `${th}px`;
            h = Math.max(h, th);
        }
        box.style.height = `${h}px`;
        const x = on.offsetLeft + on.offsetWidth / 2 - w / 2, y = on.offsetTop + this._g.h / 2 - h / 2;
        box.style.left = `${Math.max(2, Math.min(x, W - w - 2))}px`;
        box.style.top = `${Math.max(2, Math.min(y, Math.max(2, bd.clientHeight - h - 2)))}px`;
    },

    // 点: どの数字の欄とも同じ盤で（numpad.js）。「決定」で次のマスへ
    numpad: function () {
        const f = this.face(), row = this.rows()[this._i], el = row && row.querySelector(f.sel), NP = window.App.NumPad;
        if (!el || f.k !== 'p' || !NP) return;
        el.dataset.npLabel = `${this._i + 1}　点`;
        NP.open(el);
        const ov = document.getElementById('np-ov'), at = this._i;
        ov.addEventListener('click', (e) => {
            if (!ov._closing) return;
            this.paint();
            if (e.target.closest('.np-ok') && this._ov && this._f === 'p' && at < this.rows().length - 1) setTimeout(() => { if (this._ov && this._f === 'p') this.go(at + 1); }, 0);
        });
    },
    pickImg: async function () {
        const f = this.face(), row = this.rows()[this._i], II = window.App.ItemImage;
        if (!row || !II || !f.img) return;
        const after = (url) => {
            row[f.img] = url || null;
            if (f.img === '_fimg') this.PB().paintFimg(row); else if (II.decorateRow) II.decorateRow(row, row.querySelector('.pb-del') || undefined);
            II.changed();
            if (this._ov) { this.paint(); this.place(); }
        };
        if (row[f.img]) {
            const v = await window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, label: 'やめる', kind: 'cancel' }], { list: true });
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
        this._ov = this._ta = this._g = null;
        // キーボードの上までしかない高さのまましまうと下が先に見えるので、画面の下まで伸ばしてからしまう
        ov.style.height = `${window.innerHeight - (parseInt(ov.style.top, 10) || 0)}px`;
        window.App.Sheet.hide(ov);
        document.body.classList.remove('cs-popping');
        const PB = this.PB(), C = window.App.Creator;
        PB._nSel = this._i;
        if (this.list()) PB.renderNumGrid(this.list());
        if (C && C.applyDesignToPreview) C.applyDesignToPreview();
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
};
