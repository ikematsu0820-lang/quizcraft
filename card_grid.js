/* =========================================================
 * card_grid.js — カード（ドボン／カウントアップ）の書く画面の盤（スマホ）
 *
 *   四角を押すと、盤のままカードの上に書く（panel_cell.js）。中身の欄は今までのまま
 *   （ドボン: #creator-choices-list の .choice-row ／ カウントアップ: #ng-items-list の .ng-row）で、四角はその上の見え方だけ。
 *   縦・横・枚数は item_grid.js（どの形式も同じ部品）。
 * =======================================================*/
window.App = window.App || {};

App.CardGrid = {
    _sel: 0,

    kind: function (C) {
        return window.App.PlayStyle && window.App.PlayStyle.cardKind ? window.App.PlayStyle.cardKind(C) : null;
    },
    phone: function () {
        const M = window.App.CreatorMobile;
        return !!(M && M.isMobile && M.isMobile());
    },
    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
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

    // 四角に出す字
    spec: function (C, kind) {
        const list = document.getElementById(kind === 'sum' ? 'ng-items-list' : 'creator-choices-list');
        if (!list) return null;
        const v = (r, q) => ((r.querySelector(q) || {}).value || '').trim();
        return kind === 'sum' ? {
            list, row: '.ng-row',
            face: (r, k) => {
                const name = v(r, '.ng-name'), val = v(r, '.ng-value');
                return { cls: name && val !== '' ? ' has' : (name || val ? ' part' : ''), html: `<b>${val !== '' ? this.esc(val) : k + 1}</b><span>${this.esc(name.slice(0, 12))}</span>` };
            },
        } : {
            list, row: '.choice-row',
            face: (r, k) => {
                const lab = (r.querySelector('.choice-label-text')?.textContent || '').trim() || window.App.ChoiceLabel(k, window.App.CreatorPrefix()), txt = v(r, '.choice-text-input');
                return { cls: (txt ? ' has' : '') + (r.querySelector('.choice-correct-chk')?.checked ? ' cg-bad' : ''), html: `<b>${this.esc(lab)}</b><span>${this.esc(txt.slice(0, 12))}</span>` };
            },
        };
    },

    // 書く画面を描いた後に呼ぶ（下の renderForm の包み）
    mount: function (C) {
        document.querySelectorAll('#cg-wrap').forEach(el => el.remove());
        const kind = this.kind(C);
        if (!kind || !this.phone()) return;
        const sp = this.spec(C, kind);
        if (!sp) return;
        const wrap = document.createElement('div');
        wrap.id = 'cg-wrap';
        wrap.innerHTML = '<div class="pbg-grid pbg-num cg-grid"></div>';
        sp.list.parentNode.insertBefore(wrap, sp.list);
        this._sel = 0;
        // 欄を書いた・ダウトの印を付けた・行が増減した時に四角を描き直す
        const later = () => requestAnimationFrame(() => { if (sp.list.isConnected) this.render(C, kind); });
        sp.list.addEventListener('input', later);
        sp.list.addEventListener('change', later);
        sp.list.addEventListener('click', later);
        if (sp.list._cgMO) sp.list._cgMO.disconnect();
        sp.list._cgMO = new MutationObserver(later);
        sp.list._cgMO.observe(sp.list, { childList: true });
        this.render(C, kind);
    },

    render: function (C, kind) {
        const sp = this.spec(C, kind);
        const wrap = document.getElementById('cg-wrap');
        if (!sp || !wrap) return;
        const grid = wrap.querySelector('.cg-grid');
        const rows = [...sp.list.querySelectorAll(sp.row)];
        const n = rows.length;
        this._sel = Math.max(0, Math.min(this._sel, n - 1));
        grid.style.gridTemplateColumns = `repeat(${window.App.ItemGrid.shape().cols}, minmax(0, 1fr))`;
        grid.innerHTML = rows.map((r, k) => {
            const f = sp.face(r, k);
            return `<button type="button" class="pbg-cell${f.cls}${k === this._sel ? ' on' : ''}" data-k="${k}">${f.html}</button>`;
        }).join('');
        grid.querySelectorAll('.pbg-cell').forEach(b => {
            b.onclick = () => { this._sel = Number(b.dataset.k); this.render(C, kind); };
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
