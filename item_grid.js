/* =========================================================
 * item_grid.js — 書く画面の「縦・横・個数」と小さな盤（どの形式も同じ部品・同じ増え方）
 *
 *   並べ方（縦・横）は design.gridRows / gridCols、数は行そのもの。どれを変えても残りがそろう。
 *     ・縦を変える … 行の数だけ欄が増える・減る（書いた物は消さず、入らない時は横を増やす）
 *     ・横を変える … 数はそのまま、縦が合う
 *     ・個数を変える … 横はそのまま、縦が合う。書いた物が消える時は確かめる
 *   2列以上の時は小さな盤を出し、今どの枠を書いているかが分かるように（2026-12-29 持ち主）
 *   数の決まり（名前・上限・足し方）は spec の表だけ。形式を足す時はここに1行。
 * =======================================================*/
window.App = window.App || {};

App.ItemGrid = {
    _sel: 0,
    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },
    // 今の形式の行と数の決まり（パネル・競馬の頭数・〇✕・ルーレットは別 — null）
    //   shape … 縦・横も出すか、card … カードの形（縦×横をいつも決めておく）、del … 1行消すボタン（番号の振り直しはその中）
    spec: function (C) {
        const t = (C && C.currentType) || '', list = document.getElementById(t === 'numgame' ? 'ng-items-list' : 'creator-choices-list');
        if (!list || document.getElementById('pb-list') || document.getElementById('pbq-board')) return null;
        // 「配置 › 自由」で置いてある間は、縦・横は効かないので個数だけ（place.js）
        const put = ((window.App.Data.currentDesign || {}).put || {}).on && window.App.Place.fits({ type: /^choice/.test(t) ? 'choice' : t, multi: C.choiceSubtype === 'multi', sides: C.twoOn && C.twoOn(), rp: C.rankPick }, window.App.Data.currentConfig);
        const letter = (r, k) => String.fromCharCode(65 + k), num = (r, k) => String(k + 1);
        const f = (o) => ({ list, min: 2, max: 20, shape: true, name: '個数', no: letter, ...o, ...(put ? { shape: false } : {}) });
        if (/^choice/.test(t)) {
            if (C.oxMode) return null;
            const card = C.choiceSubtype === 'multi', two = C.twoOn(); // 流れる2択の言葉は並べずに1つずつ流す
            return f({ row: '.choice-row', inp: '.choice-text-input', del: '.btn-remove-choice', add: () => C.addChoiceInput(list), shape: !two, card, max: card ? 36 : 20, name: card ? '枚数' : '個数',
                no: (r, k) => (r.querySelector('.choice-label-text')?.textContent || '').trim() || num(r, k) });
        }
        if (t === 'sort') return C.rankPick === 'rl' || C.rankPick === 'bet' ? null : f({ row: '.sort-row', inp: '.row-input', del: '.btn-remove-sort', add: () => C.addSortInput(list, list.querySelectorAll('.sort-row').length) });
        if (/^assoc/.test(t)) return f({ row: '.assoc-row', inp: '.row-input', del: '.btn-remove-assoc', add: () => C.addAssocInput(list, undefined, ''), shape: false, min: 1, name: 'ヒント', no: num });
        if (/^(multi|ranking)/.test(t)) return f({ row: '.multi-row', inp: '.row-input', del: '.btn-remove-multi', add: () => C.addMultiInput(list, undefined, '', /^ranking/.test(t)), shape: false, min: 1, max: 100, no: num });
        if (t === 'numgame') return f({ row: '.ng-row', inp: '.ng-name', del: '.ng-del', add: () => C.addNumGameRow(list, '', ''), card: true, max: 100, name: '枚数', no: num });
        return null;
    },
    // 小さな盤を出す行の形（スマホのカードは自分の盤 card_grid.js）
    kind: function (C) {
        const k = this.spec(C);
        return k && k.shape && !document.getElementById('cg-wrap') ? k : null;
    },
    written: function (k, r) { // ドボンの番号だけの札は、付けた印が中身
        return !!((window.App.Creator.blankCards() && r.querySelector('.choice-correct-chk')?.checked) || ((r.querySelector(k.inp) || {}).value || '').trim() || ((r.querySelector('.ng-value') || {}).value || '').trim() || r._img);
    },
    phone: function () { return !!document.querySelector('#creator-view.cm-on'); },
    rows: function (k) { return [...document.querySelectorAll(`#creator-form-container ${k.row}`)]; },
    size: function () {
        const d = (window.App.Data && window.App.Data.currentDesign) || {};
        const r = parseInt(d.gridRows) || 0, c = parseInt(d.gridCols) || 0;
        return r > 0 && c > 0 ? { rows: r, cols: c } : { rows: 0, cols: 0 };
    },
    // 「縦・横・個数」の数字 — どの形式も同じ部品。いつも今見えている数（2026-12-31 持ち主）
    //   names … 行と列が決まった物の時の呼び名（ジャンル×点は「得点レベル・ジャンル数」— panel_board.js genreSize）
    sizeHtml: function (id, maxN, name, names) {
        const f = (t, k, max) => this.countHtml(t, `${id}-${k}`, { max });
        return `${f((names || {}).rows || '縦', 'rows', 10)}${f((names || {}).cols || '横', 'cols', 10)}${maxN ? f(name || 'マス', 'n', maxN) : ''}`;
    },
    // 名前つきの「− 数 ＋」1つ。どの形式の書く画面でも使う（class="pbg-size" の中に並べる）。変わったら欄に change が届く。減らすと中身が消える時に確かめるのは使う側
    countHtml: function (name, id, opt) {
        return `<span class="pbg-size-f"><span class="pbg-size-k">${name}</span>${window.App.RulePanel.num(id, (opt || {}).value, '', { min: 1, ...opt, cls: 'qc-num' })}</span>`;
    },
    // 今モニターに出る行と列。決めていない盤は host_core.js StageCols・NgCols（モニターと同じ決まり）。auto … 決めていない時の形
    shape: function (auto) {
        const M = window.App.CreatorMobile, C = window.App.Creator;
        // 空の欄も数えた、絵と同じ問題で。スマホで書く画面に入る前の見本は別の問題なので、書く欄の中身から
        const q0 = M.writing() ? window.App.MonitorStage.drawn() : window.App.Samples.fill(M.dress(C._readFormDataForPreview()));
        const q = q0 && auto ? { ...q0, design: { ...(q0.design || {}), gridRows: '', gridCols: '' } } : q0;
        const ng = !!q && q.type === 'numgame';
        const n = Math.max(1, ((q && (ng ? q.items : q.c)) || []).length), sz = auto ? { rows: 0, cols: 0 } : this.size();
        const c = ng ? sz.cols || window.App.NgCols(n) : Math.max(1, Math.min(window.App.StageCols(q), sz.cols || n));
        return { rows: Math.max(sz.rows, Math.ceil(n / c)), cols: c, n, set: !!sz.cols };
    },
    // 決めていない時と同じ形なら空のまま（前からのセット・選択肢を足した時の並びが今までどおりになる）。カードはいつも決めた形を持つ
    put: function (d, r, c) {
        const k = this.spec(window.App.Creator), a = k && k.card ? null : this.shape(true), same = !!a && r === a.rows && c === a.cols;
        d.gridRows = same ? '' : r; d.gridCols = same ? '' : c;
    },
    sync: function () {
        const wrap = document.getElementById('ig-wrap'), k = this.spec(window.App.Creator);
        if (!wrap || !k) return;
        const s = k.shape ? this.shape() : {}, n = this.rows(k).length;
        [['#ig-rows', s.rows], ['#ig-cols', s.cols], ['#ig-n', n]].forEach(([q, v]) => { const el = wrap.querySelector(q); if (el && !el._typing) el.value = v; }); // 打っている途中の欄は、決まるまで触らない
    },

    mount: function (C) {
        document.querySelectorAll('#ig-wrap').forEach(el => el.remove());
        const box = document.getElementById('creator-form-container');
        // 競馬は縦・横の代わりに頭数（2026-12-31 持ち主）。モニターの列は頭数から決まる（host_core.js StageCols）
        if (box && C && C.currentType === 'sort' && C.rankPick === 'bet') { window.App.RankPick.mountHeads(C, box); return; }
        const k = this.spec(C);
        if (!k || !box) return;
        const wrap = document.createElement('div');
        wrap.id = 'ig-wrap';
        wrap.innerHTML = `<div class="pbg-size ig-size">${k.shape ? this.sizeHtml('ig', k.max, k.name) : this.countHtml(k.name, 'ig-n', { max: k.max })}</div>
            <div class="pbg-num ig-grid" hidden></div>`;
        box.prepend(wrap);
        this._sel = 0;
        ['rows', 'cols', 'n'].forEach(which => {
            const el = wrap.querySelector(`#ig-${which}`);
            // 数を打ち終わってから変える（「10」と打つ途中の「1」で欄が消えないように）
            if (!el) return;
            el.oninput = () => { el._typing = true; }; // 打つたびに盤を描き直すので、前は1字目で元の数に戻っていた（2027-01-02 持ち主「なおして」）
            el.onblur = () => { el._typing = false; this.sync(); };
            el.onchange = async () => { el._typing = false; const v = parseInt(el.value) || 0; if (v > 0) await this.change(C, which, v); this.sync(); };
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

    // 縦（rows）・横（cols）・個数（n）のどれかを v に。残りをそろえる
    change: async function (C, which, v) {
        const k = this.spec(C);
        if (!k) return;
        const rows = this.rows(k), max = Math.max(k.max, rows.length), lim = (x, hi) => Math.max(1, Math.min(hi, x));
        const need = rows.reduce((n, r, i) => (this.written(k, r) ? i + 1 : n), 0); // 書いた物がある最後の番号まで
        let n = rows.length, r = 0, c = 0;
        if (which === 'n') n = Math.max(k.min, Math.min(max, v));
        if (k.shape) {
            const now = this.shape();
            c = which === 'cols' ? lim(v, 10) : now.cols;
            if (which === 'rows') {
                r = lim(v, 10);
                if (r * c < Math.max(need, k.min)) c = lim(Math.ceil(Math.max(need, k.min) / r), 10);
                n = Math.min(max, Math.max(need, r * c));
            }
            r = Math.max(which === 'rows' ? r : 0, Math.ceil(n / c));
        }
        if (!(await this.setCount(C, n))) return;
        // 個数だけを変えて、まだ形を決めていない時は、今までどおりの並び（数から決まる）のまま
        if (k.shape && (which !== 'n' || this.size().cols)) this.put(window.App.Data.currentDesign || (window.App.Data.currentDesign = {}), r, c);
        try { C.applyDesignToPreview && C.applyDesignToPreview(); } catch (e) { /* noop */ }
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
        this.render(C);
        // 配点の「ヒントごとの点」の欄を、ヒントの数に合わせる（テスター75）
        if (k.row === '.assoc-row' && (window.App.Data.currentConfig || {}).scoreType === 'hint' && C.renderRulesSection) C.renderRulesSection();
    },
    // 行を n 個に。書いた物が消える時は確かめる（やめたら false）
    setCount: async function (C, n) {
        const k = this.spec(C), rows = this.rows(k);
        const gone = rows.slice(n).filter(r => this.written(k, r)).map(r => k.no(r, rows.indexOf(r)));
        if (gone.length && !(await window.App.Dialog.confirm(`${gone.length > 1 ? `${gone[0]}〜${gone[gone.length - 1]}` : gone[0]}の中身も消しますか？`, { ok: '消す', danger: true }))) return false;
        rows.slice(n).reverse().forEach(r => r.querySelector(k.del).click());
        if (n > rows.length) C.layRows(document.getElementById('creator-choices-list') || document.getElementById('ng-items-list'), () => { for (let i = rows.length; i < n; i++) k.add(); });
        return true;
    },
    // 1つ足す（浮いた表の「＋」— creator_script.js popEdit）
    addOne: function () { const C = window.App.Creator, k = this.spec(C); if (k) k.add(); else if (C.rankPick === 'bet') { const l = document.getElementById('creator-choices-list'); C.addSortInput(l, l.querySelectorAll('.sort-row').length); } },

    render: function (C) {
        const wrap = document.getElementById('ig-wrap');
        if (!wrap) return;
        this.sync();
        const k = this.kind(C), G = window.App.CardGrid;
        if (!k) { if (G && G.kind(C)) G.render(C, G.kind(C)); return; } // カードの盤は card_grid.js が描く（横だけを変えると枚数が同じで、前は古い列のままだった）
        const rows = this.rows(k);
        const n = rows.length;
        const sz = this.size();
        const grid = wrap.querySelector('.ig-grid');
        // 1列（縦に並ぶだけ）の時は盤を出さない — 行の並びがそのまま場所
        const cols = sz.cols || 0;
        if (cols < 2 || n < 2) { grid.innerHTML = ''; grid.hidden = true; wrap.querySelector('.pb-map')?.remove(); return; }
        grid.hidden = false;
        this._sel = Math.max(0, Math.min(this._sel, n - 1));
        const total = Math.max(n, sz.rows * sz.cols);
        let html = '';
        for (let i = 0; i < total; i++) {
            const r = rows[i];
            if (!r) { html += '<div class="pbg-cell pbg-slot ig-empty"></div>'; continue; }
            const txt = ((r.querySelector(k.inp) || {}).value || '').trim();
            html += `<button type="button" class="pbg-cell${txt ? ' has' : ''}${i === this._sel ? ' on' : ''}" data-i="${i}"><b>${this.esc(k.no(r, i))}</b><span>${this.esc(txt.slice(0, 24))}</span></button>`;
        }
        grid.innerHTML = html;
        window.App.PanelBoard.halfGrid(grid, cols, Array.from({ length: total }, (_, i) => ({ c: i !== this._sel && rows[i] && this.written(k, rows[i]) ? 'var(--qc-sub)' : '', on: i === this._sel })));
        window.App.PanelBoard.fitCells(grid);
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
