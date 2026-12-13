/* =========================================================
 * card_grid.js — カード（ダウト／数字を足す）の書く画面（スマホ）
 *
 *   2026-12-14 持ち主の指示: 先に枚数を決め、その数だけ四角（カード）を並べる。
 *   四角を押すと、そのカードの欄だけを下に出す（陣取りのマスと同じ書き方 — panel_board.js renderNumGrid）。
 *
 *   中身の欄は今までのまま（ダウト: #creator-choices-list の .choice-row ／ 数字を足す: #ng-items-list の .ng-row）。
 *   四角はその上の見え方だけなので、保存・プレビュー・まとめ作成はそのまま動く。
 *   PCの書く画面はモニターと同じ形のプレビューなので、ここは出さない。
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

    // kind ごとの欄の場所と、1枚足す・番号を振り直す
    spec: function (C, kind) {
        if (kind === 'dobon') {
            const list = document.getElementById('creator-choices-list');
            return list && {
                list, row: '.choice-row', min: 2, max: 36, addBtn: 'choice-add-btn',
                add: () => C.addChoiceInput(list),
                after: () => { C.updateLabels(list); C.updateRowSizes(list); },
                filled: (r) => !!(r.querySelector('.choice-text-input')?.value || '').trim(),
                face: (r, k) => {
                    const lab = (r.querySelector('.choice-label-text')?.textContent || '').trim() || window.App.ChoiceLabel(k, (window.App.Data.currentDesign || {}).cPrefixType);
                    const txt = (r.querySelector('.choice-text-input')?.value || '').trim();
                    const bad = !!r.querySelector('.choice-correct-chk')?.checked;
                    return { cls: (txt ? ' has' : '') + (bad ? ' cg-bad' : ''), html: `<b>${this.esc(lab)}</b><span>${this.esc(txt.slice(0, 12))}</span>` };
                },
            };
        }
        if (kind === 'sum') {
            const list = document.getElementById('ng-items-list');
            return list && {
                list, row: '.ng-row', min: 2, max: 100, addBtn: 'ng-add-btn',
                add: () => C.addNumGameRow(list, '', ''),
                after: () => C.renumberNumGame(list),
                filled: (r) => !!((r.querySelector('.ng-name')?.value || '').trim() || (r.querySelector('.ng-value')?.value || '').trim()),
                face: (r, k) => {
                    const name = (r.querySelector('.ng-name')?.value || '').trim();
                    const val = (r.querySelector('.ng-value')?.value || '').trim();
                    const cls = name && val !== '' ? ' has' : (name || val ? ' part' : '');
                    return { cls, html: `<b>${val !== '' ? this.esc(val) : k + 1}</b><span>${this.esc(name.slice(0, 12))}</span>` };
                },
            };
        }
        return null;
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
        wrap.innerHTML = `
            <div class="cg-count">
                <span class="cg-count-lbl">枚数</span>
                <button type="button" class="cg-step" data-d="-1" aria-label="1枚減らす">−</button>
                <input type="number" id="cg-count-input" min="${sp.min}" max="${sp.max}" inputmode="numeric">
                <button type="button" class="cg-step" data-d="1" aria-label="1枚増やす">＋</button>
            </div>
            <div class="pbg-grid pbg-num cg-grid"></div>`;
        sp.list.parentNode.insertBefore(wrap, sp.list);
        this._sel = 0;
        // 枚数で決めるので「＋ 追加」は出さない（減らすのも枚数で。行の「…」の削除はそのまま）
        const ab = document.getElementById(sp.addBtn);
        if (ab) ab.style.display = 'none';

        const input = wrap.querySelector('#cg-count-input');
        input.style.setProperty('text-align', 'center', 'important'); // 欄の決まりは左寄せ（強い押さえ）なので、ここだけ中央に
        input.onchange = () => this.setCount(C, kind, parseInt(input.value, 10));
        wrap.querySelectorAll('.cg-step').forEach(b => {
            b.onclick = () => this.setCount(C, kind, sp.list.querySelectorAll(sp.row).length + Number(b.dataset.d));
        });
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

    setCount: async function (C, kind, n) {
        const sp = this.spec(C, kind);
        if (!sp) return;
        const rows = () => [...sp.list.querySelectorAll(sp.row)];
        n = Math.max(sp.min, Math.min(sp.max, Number.isFinite(n) ? n : rows().length));
        const cur = rows().length;
        if (n > cur) {
            for (let i = cur; i < n; i++) sp.add();
        } else if (n < cur) {
            const gone = rows().slice(n);
            if (gone.some(sp.filled)) {
                const ok = await window.App.Dialog.confirm(`${n + 1}枚目から後の書いた中身も消える`, { ok: '減らす', danger: true });
                if (!ok) { this.render(C, kind); return; }
            }
            gone.forEach(r => r.remove());
            sp.after();
        }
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
        const input = wrap.querySelector('#cg-count-input');
        if (input && document.activeElement !== input) input.value = n;
        grid.style.gridTemplateColumns = `repeat(${n <= 4 ? 4 : 5}, minmax(0, 1fr))`;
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
