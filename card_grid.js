/* =========================================================
 * card_grid.js — カード（ドボン／カウントアップ）の書く画面の盤（スマホ）
 *
 *   四角を押すと、盤のままカードの上に書く（panel_cell.js）。ドボンは、マスの上の「カード／ドボン」を「ドボン」にすると、
 *   押したカードに印が付く・外れる（2027-01-01 持ち主「中入ってドボン選ぶくらいなら、最初の画面で」）。印を付ける所はここだけ。
 *   四角の中身は、書く画面と同じ panel_cell.js の cellHtml・fitCells。中身の欄は今までのまま
 *   （ドボン: #creator-choices-list の .choice-row ／ カウントアップ: #ng-items-list の .ng-row）で、四角はその上の見え方だけ。
 *   縦・横・枚数は item_grid.js（どの形式も同じ部品）。
 * =======================================================*/
window.App = window.App || {};

App.CardGrid = {
    _sel: 0,
    _mark: false, // 「ドボン」の側か

    kind: function (C) {
        return window.App.PlayStyle && window.App.PlayStyle.cardKind ? window.App.PlayStyle.cardKind(C) : null;
    },
    phone: function () {
        const M = window.App.CreatorMobile;
        return !!(M && M.isMobile && M.isMobile());
    },

    // 新しい問題の枚数。まだ形を決めていないセットは 縦4 × 横5 の20枚から（2027-01-01 持ち主「4行五列の20マスがいい」）。決めた形があればその数
    FIRST: { rows: 4, cols: 5 },
    start: function () {
        const d = window.App.Data.currentDesign || (window.App.Data.currentDesign = {}), qs = window.App.Data.createdQuestions || [];
        if (!(parseInt(d.gridRows) > 0 && parseInt(d.gridCols) > 0)) {
            if (qs.length) return 4; // 形を決めていない前からのセットは今までどおり
            d.gridRows = this.FIRST.rows; d.gridCols = this.FIRST.cols;
        }
        return d.gridRows * d.gridCols;
    },

    // マスを押した時に、書く画面を開かずに印を付ける所か（creator_script.js）
    marking: function () { return this._mark && !!document.querySelector('#cg-wrap .cg-tabs'); },
    toggle: function (row) {
        const c = row.querySelector('.choice-correct-chk');
        c.checked = !c.checked;
        c.dispatchEvent(new Event('change', { bubbles: true }));
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },

    // 書く画面を描いた後に呼ぶ（下の renderForm の包み）
    mount: function (C) {
        document.querySelectorAll('#cg-wrap').forEach(el => el.remove());
        const kind = this.kind(C);
        if (!kind || !this.phone()) return;
        const list = document.getElementById(kind === 'sum' ? 'ng-items-list' : 'creator-choices-list');
        if (!list) return;
        const wrap = document.createElement('div');
        wrap.id = 'cg-wrap';
        wrap.innerHTML = `${kind === 'dobon' ? '<div class="seg-ctl cg-tabs" role="tablist" aria-label="押して決める物"><button type="button" role="tab">カード</button><button type="button" role="tab">ドボン<i></i></button></div>' : ''}<div class="pbg-grid pbg-num cg-grid"></div>`;
        list.parentNode.insertBefore(wrap, list);
        this._mark = false;
        wrap.querySelectorAll('.cg-tabs button').forEach((b, k) => { b.onclick = () => { this._mark = k === 1; this.render(C, kind); }; });
        // マスの大きさが変わったら（画面が出た・向きを変えた）、字の行数を合わせる
        if (window.ResizeObserver) new ResizeObserver(() => this.fit(wrap)).observe(wrap.querySelector('.cg-grid'));
        this._sel = 0;
        // 欄を書いた・ドボンの印を付けた・行が増減した時に四角を描き直す
        const later = () => requestAnimationFrame(() => { if (list.isConnected) this.render(C, kind); });
        list.addEventListener('input', later);
        list.addEventListener('change', later);
        list.addEventListener('click', later);
        if (list._cgMO) list._cgMO.disconnect();
        list._cgMO = new MutationObserver(later);
        list._cgMO.observe(list, { childList: true });
        this.render(C, kind);
    },

    fit: function (wrap) {
        const c = wrap.querySelector('.pbg-cell');
        if (c && c.clientHeight) window.App.PanelCell.fitCells(wrap, c.clientHeight);
    },
    render: function (C, kind) {
        const wrap = document.getElementById('cg-wrap'), T = window.App.PanelCell, K = T.KIND[kind];
        if (!wrap) return;
        const grid = wrap.querySelector('.cg-grid'), f = K.faces(T)[0], rows = K.rows(T), mark = this.marking();
        this._sel = Math.max(0, Math.min(this._sel, rows.length - 1));
        wrap.querySelectorAll('.cg-tabs button').forEach((b, k) => { const on = mark === (k === 1); b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
        const cnt = wrap.querySelector('.cg-tabs i');
        if (cnt) cnt.textContent = `${rows.filter(K.bad).length}枚`;
        grid.innerHTML = rows.map((r, k) => {
            const bad = !!K.bad && K.bad(r);
            return `<button type="button" class="pbg-cell${T.filled(r, f) ? ' has' : ''}${bad ? ' cg-bad' : ''}${k === this._sel ? ' on' : ''}" data-k="${k}"${mark ? ` aria-pressed="${bad}"` : ''}>${T.cellHtml(K, f, r, k)}</button>`;
        }).join('');
        window.App.PanelBoard.halfGrid(grid, window.App.ItemGrid.shape().cols, rows.map((r, k) => ({ c: K.bad && K.bad(r) ? 'var(--mp-bad)' : k !== this._sel && T.filled(r, f) ? 'var(--qc-sub)' : '', on: k === this._sel })));
        this.fit(wrap);
        grid.querySelectorAll('.pbg-cell').forEach(b => {
            b.onclick = () => { this._sel = Number(b.dataset.k); if (this.marking()) this.toggle(rows[this._sel]); this.render(C, kind); };
        });
        if (window.App.PanelBoard && window.App.PanelBoard.showOnly) window.App.PanelBoard.showOnly(rows, rows[this._sel] || null);
    },
};

// 書く画面を描くたびに、カードの四角も描き直す
(function () {
    const C = window.App && window.App.Creator;
    if (!C || !C.renderForm || C.renderForm._cardGrid) return;
    const orig = C.renderForm;
    C.renderForm = function () {
        const r = orig.apply(this, arguments);
        try { window.App.CardGrid.mount(this); } catch (e) { console.warn('card_grid', e); }
        return r;
    };
    C.renderForm._cardGrid = true;
})();
