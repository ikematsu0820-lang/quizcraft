/* =========================================================
 * item_grid.js — 択一・並べ替えの書く画面の「縦×横」と小さな盤
 *
 *   2026-12-29 持ち主（パネルの話から「選択式とか並べ替えにも応用効かせて」）:
 *     ・並べ方（縦×横）はデザインのタブから出して、書く画面の問題の下に置く（値は今までと同じ design.gridRows / gridCols）
 *     ・2列以上の時は小さな盤を出し、今どの枠を書いているかが分かるように（解答者のスマホの盤のように）
 *     ・枠の左上に小さな番号（作る画面だけの目印。モニター・解答者の画面には出さない）
 *   行の欄は今までのまま。盤はその上の見え方だけなので、保存・プレビューはそのまま動く。
 * =======================================================*/
window.App = window.App || {};

App.ItemGrid = {
    _sel: 0,
    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    // 書く画面の行の形（カード・パネルは自分の盤を持つので出さない）
    kind: function (C) {
        if (document.getElementById('cg-wrap') || document.getElementById('pb-list') || document.getElementById('pbq-board')) return null;
        const t = (C && C.currentType) || '';
        if (/^choice/.test(t)) return { row: '.choice-row', inp: '.choice-text-input', no: (r, k) => (r.querySelector('.choice-label-text')?.textContent || '').trim() || String(k + 1) };
        if (t === 'sort') return { row: '.sort-row', inp: '.row-input', no: (r, k) => String.fromCharCode(65 + k) }; // 下の一覧・浮いた表の盤と同じ A〜D（2026-12-29）
        return null;
    },
    phone: function () { return !!document.querySelector('#creator-view.cm-on'); },
    rows: function (k) { return [...document.querySelectorAll(`#creator-form-container ${k.row}`)]; },
    size: function () {
        const d = (window.App.Data && window.App.Data.currentDesign) || {};
        const r = parseInt(d.gridRows) || 0, c = parseInt(d.gridCols) || 0;
        return r > 0 && c > 0 ? { rows: r, cols: c } : { rows: 0, cols: 0 };
    },
    // 名前つきの「− 数 ＋」1つ。どの形式の書く画面でも使う（class="pbg-size" の中に並べる）。変わったら欄に change が届く。減らすと中身が消える時に確かめるのは使う側
    countHtml: function (name, id, opt) {
        return `<span class="pbg-size-f"><span class="pbg-size-k">${name}</span>${window.App.RulePanel.num(id, (opt || {}).value, '', { min: 1, ...opt, cls: 'qc-num' })}</span>`;
    },

    mount: function (C) {
        document.querySelectorAll('#ig-wrap').forEach(el => el.remove());
        const box = document.getElementById('creator-form-container');
        // 競馬は縦×横の代わりに頭数（2026-12-31 持ち主）。モニターの列は頭数から決まる（viewer.js）
        if (box && C && C.currentType === 'sort' && C.rankPick === 'bet') { window.App.RankPick.mountHeads(C, box); return; }
        const k = this.kind(C);
        if (!k || !box) return;
        const RP = window.App.RulePanel;
        const sz = this.size();
        const num = (id, v) => RP && RP.num ? RP.num(id, v || '', '', { min: 1, max: 10, zero: '自動' })
            : `<input type="number" id="${id}" value="${v || ''}" min="1" max="10">`;
        const wrap = document.createElement('div');
        wrap.id = 'ig-wrap';
        wrap.innerHTML = `<div class="pbg-size ig-size"><span class="pbg-size-k">縦</span>${num('ig-rows', sz.rows)}<span class="pbg-size-k">×　横</span>${num('ig-cols', sz.cols)}<span class="pbg-size-n"></span></div>
            <div class="pbg-num ig-grid"></div>`;
        box.prepend(wrap);
        this.place();
        this._sel = 0;
        let t = 0;
        const apply = () => {
            const d = window.App.Data.currentDesign || (window.App.Data.currentDesign = {});
            const r = Math.min(10, parseInt(wrap.querySelector('#ig-rows').value) || 0);
            const c = Math.min(10, parseInt(wrap.querySelector('#ig-cols').value) || 0);
            if (r > 0 && c > 0) { d.gridRows = r; d.gridCols = c; }
            else if (!r && !c) { d.gridRows = ''; d.gridCols = ''; }
            else return; // 片方だけの時は、もう片方を入れるまで待つ
            try { C.applyDesignToPreview && C.applyDesignToPreview(); } catch (e) { /* noop */ }
            if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
            this.render(C);
        };
        wrap.querySelectorAll('.ig-size input').forEach(i => { i.onchange = apply; i.oninput = () => { clearTimeout(t); t = setTimeout(apply, 250); }; });
        // 行を書いた・足した・消した・選んだ時に盤を描き直す
        const later = () => requestAnimationFrame(() => { if (wrap.isConnected) this.render(C); });
        box.addEventListener('input', later);
        if (box._igMO) box._igMO.disconnect();
        box._igMO = new MutationObserver((m) => { if (m.some(x => [...x.addedNodes, ...x.removedNodes].some(n => n.nodeType === 1 && n.matches && n.matches(k.row)))) later(); });
        box._igMO.observe(box, { childList: true, subtree: true });
        box.addEventListener('focusin', (e) => {
            const r = e.target.closest && e.target.closest(k.row);
            if (!r) return;
            const i = this.rows(k).indexOf(r);
            if (i >= 0 && i !== this._sel) { this._sel = i; this.render(C); }
        });
        this.render(C);
    },

    // スマホは縦×横と盤を「選択肢 … 正解」の見出しの上に（見出しと行の間に入ると「正解」が四角から離れた 2026-12-29 持ち主）
    //   見出しは creator_mobile.js sectionLabels が書く欄の直前に置くので、どちらが先に動いてもここで並べ直す
    place: function () {
        const wrap = document.getElementById('ig-wrap'), sec = document.getElementById('cm-sec-form');
        if (!wrap || !this.phone()) return;
        if (sec && !sec.hidden && sec.parentNode && wrap.nextElementSibling !== sec) sec.parentNode.insertBefore(wrap, sec);
    },

    render: function (C) {
        const wrap = document.getElementById('ig-wrap');
        const k = this.kind(C);
        if (!wrap || !k) return;
        const rows = this.rows(k);
        const n = rows.length;
        const sz = this.size();
        const cnt = wrap.querySelector('.pbg-size-n');
        if (cnt) {
            cnt.textContent = sz.cols ? `${sz.rows * sz.cols}マス` : '';
            cnt.classList.toggle('ig-short', !!sz.cols && sz.rows * sz.cols < n);
        }
        const grid = wrap.querySelector('.ig-grid');
        // 1列（縦に並ぶだけ）の時は盤を出さない — 行の並びがそのまま場所
        const cols = sz.cols || 0;
        if (cols < 2 || n < 2) { grid.innerHTML = ''; grid.hidden = true; return; }
        grid.hidden = false;
        this._sel = Math.max(0, Math.min(this._sel, n - 1));
        const total = Math.max(n, sz.rows * sz.cols);
        grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, ${this.phone() ? '1fr' : '104px'}))`;
        let html = '';
        for (let i = 0; i < total; i++) {
            const r = rows[i];
            if (!r) { html += '<div class="pbg-cell pbg-slot ig-empty"></div>'; continue; }
            const txt = ((r.querySelector(k.inp) || {}).value || '').trim();
            html += `<button type="button" class="pbg-cell${txt ? ' has' : ''}${i === this._sel ? ' on' : ''}" data-i="${i}"><b>${this.esc(k.no(r, i))}</b><span>${this.esc(txt.slice(0, 24))}</span></button>`;
        }
        grid.innerHTML = html;
        if (window.App.PanelBoard && window.App.PanelBoard.fitCells) window.App.PanelBoard.fitCells(grid);
        grid.querySelectorAll('.pbg-cell[data-i]').forEach(b => {
            b.onclick = () => {
                const i = Number(b.dataset.i);
                this._sel = i;
                const S = window.App.CreatorScript;
                // スマホは行を浮いた表で書く — その行から開く
                if (this.phone() && S && S.popOn && S.popOn() && S.popEdit) { S.popEdit({ kind: 'hint', k: i }); return; }
                const inp = rows[i] && rows[i].querySelector(k.inp);
                if (inp) { inp.focus({ preventScroll: true }); rows[i].scrollIntoView({ block: 'nearest' }); }
                this.render(C);
            };
        });
    },
};

// 書く画面を描くたびに、縦×横と盤も描き直す
(function () {
    const C = window.App && window.App.Creator;
    if (!C || !C.renderForm || C.renderForm._itemGrid) return;
    const orig = C.renderForm;
    C.renderForm = function () {
        const r = orig.apply(this, arguments);
        try { window.App.ItemGrid.mount(this); } catch (e) { console.warn('item_grid', e); }
        return r;
    };
    C.renderForm._itemGrid = true;
})();
