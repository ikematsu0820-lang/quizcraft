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
        if (C && C.twoOn()) return null; // 流れる2択の言葉は並べずに1つずつ流す
        if (/^choice/.test(t)) return { row: '.choice-row', inp: '.choice-text-input', no: (r, k) => (r.querySelector('.choice-label-text')?.textContent || '').trim() || String(k + 1) };
        if (t === 'sort' && C.rankPick === 'rl') return null; // ルーレットは自分の盤（roulette_edit.js）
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
    // 「縦 × 横」（パネルは「マス」も）の数字 — どの形式も同じ部品（2026-12-31 持ち主「自動ってなってるけど、今見えてる行列いれておいてもいい」）
    sizeHtml: function (id, maxN) {
        const f = (t, k, max) => this.countHtml(t, `${id}-${k}`, { max });
        return `${f('縦', 'rows', 10)}<span class="pbg-size-k pbg-size-x">×</span>${f('横', 'cols', 10)}${maxN ? f('マス', 'n', maxN) : ''}`;
    },
    // 名前つきの「− 数 ＋」1つ。どの形式の書く画面でも使う（class="pbg-size" の中に並べる）。変わったら欄に change が届く。減らすと中身が消える時に確かめるのは使う側
    countHtml: function (name, id, opt) {
        return `<span class="pbg-size-f"><span class="pbg-size-k">${name}</span>${window.App.RulePanel.num(id, (opt || {}).value, '', { min: 1, ...opt, cls: 'qc-num' })}</span>`;
    },
    // 今モニターに出る行と列。決めていない盤は host_core.js StageCols・NgCols（モニターと同じ決まり）。auto … 決めていない時の形
    shape: function (auto) {
        const M = window.App.CreatorMobile, C = window.App.Creator;
        let q0 = M.previewQuestion();
        // スマホで書く画面に入る前の見本は別の問題なので、書く欄の中身で数える
        if (M.isMobile() && M.screen !== 'edit') { const f = C._readFormDataForPreview(), n = document.querySelectorAll('#creator-choices-list > *').length; q0 = M.dress({ ...f, c: (f.c || []).length || !n ? f.c : Array(n).fill('') }); }
        const q = q0 && auto ? { ...q0, design: { ...(q0.design || {}), gridRows: '', gridCols: '' } } : q0;
        const ng = !!q && q.type === 'numgame';
        const n = Math.max(1, ((q && (ng ? q.items : q.c)) || []).length), sz = auto ? { rows: 0, cols: 0 } : this.size();
        const c = ng ? sz.cols || window.App.NgCols(n) : Math.max(1, Math.min(window.App.StageCols(q), sz.cols || n));
        return { rows: Math.max(sz.rows, Math.ceil(n / c)), cols: c, n, set: !!sz.cols };
    },
    // 決めていない時と同じ形なら空のまま（前からのセット・選択肢を足した時の並びが今までどおりになる）
    put: function (d, r, c) {
        const a = this.shape(true), same = r === a.rows && c === a.cols;
        d.gridRows = same ? '' : r; d.gridCols = same ? '' : c;
    },
    sync: function () {
        const wrap = document.getElementById('ig-wrap');
        if (!wrap) return;
        const s = this.shape();
        [['#ig-rows', s.rows], ['#ig-cols', s.cols]].forEach(([k, v]) => { const el = wrap.querySelector(k); if (el && !(wrap._from && el === document.activeElement)) el.value = v; });
    },

    mount: function (C) {
        document.querySelectorAll('#ig-wrap').forEach(el => el.remove());
        const box = document.getElementById('creator-form-container');
        // 競馬は縦×横の代わりに頭数（2026-12-31 持ち主）。モニターの列は頭数から決まる（host_core.js StageCols）
        if (box && C && C.currentType === 'sort' && C.rankPick === 'bet') { window.App.RankPick.mountHeads(C, box); return; }
        const k = this.kind(C);
        if (!k || !box) return;
        const wrap = document.createElement('div');
        wrap.id = 'ig-wrap';
        wrap.innerHTML = `<div class="pbg-size ig-size">${this.sizeHtml('ig')}</div>
            <div class="pbg-num ig-grid"></div>`;
        box.prepend(wrap);
        this.place();
        this._sel = 0;
        // 片方を変えると、選択肢が全部入るように、もう片方も合わせる
        const fit = (which, v, from) => {
            const now = from || this.shape(), n = now.n, d = window.App.Data.currentDesign || (window.App.Data.currentDesign = {});
            let r = which === 'rows' ? v : now.rows, c = which === 'cols' ? v : now.cols;
            if (!now.set || r * c < n) { if (which === 'rows') c = Math.min(10, Math.ceil(n / r)); else r = Math.min(10, Math.ceil(n / c)); }
            if (r * c < n) { if (which === 'rows') r = Math.ceil(n / c); else c = Math.ceil(n / r); }
            this.put(d, r, c);
            try { C.applyDesignToPreview && C.applyDesignToPreview(); } catch (e) { /* noop */ }
            if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
            this.render(C);
        };
        ['rows', 'cols'].forEach(which => {
            const el = wrap.querySelector(`#ig-${which}`);
            let t = 0;
            const go = () => { clearTimeout(t); const v = Math.min(10, parseInt(el.value) || 0); if (v > 0) fit(which, v, wrap._from); };
            el.onfocus = () => { wrap._from = this.shape(); }; // 「10」と打つ途中の「1」で、もう片方が変わったままにならないように
            el.onblur = () => { wrap._from = null; this.sync(); };
            el.onchange = () => { go(); wrap._from = null; this.sync(); };
            el.oninput = () => { clearTimeout(t); t = setTimeout(go, 250); };
        });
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
        this.sync();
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
