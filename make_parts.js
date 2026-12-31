/* =========================================================
 * make_parts.js — 問題を作る画面の部品（どの形式・スマホとPCで同じ）
 *
 *   2027-01-01 持ち主「デザイン違いすぎない？」→「方向はこれでお願い」。
 *   上から順に: 問題文 → 切り替え → 数（縦・横・個数）→ 見出し → 行かマス → 正解 → 解説 → 足す行 → 設定。
 *   見た目と並ぶ順は make_parts.css だけ、行を増やす・減らすのは item_grid.js だけ。
 *   形式を足す時は、ここの表に名前を1つ足す（各画面で欄やボタンを別に作らない）。
 *   ずれたら dev/tests/make_parts.js が落ちる。
 * =======================================================*/
window.App = window.App || {};

App.MakeParts = {
    C: function () { return window.App.Creator; },
    phone: function () { const M = window.App.CreatorMobile; return !!(M && M.isMobile()); },

    // 印のある行の見出し [左, 右]。印の無い行・マスには出さない
    headText: function (C) {
        const t = C.currentType || '';
        if (/^choice/.test(t)) {
            if (C.twoOn()) return null;
            if (C.oxMode) return ['正解', ''];
            if (C.choiceSubtype === 'multi') return this.phone() ? null : ['カード', 'ドボン']; // スマホはマス
            return ['選択肢', '正解'];
        }
        if (t !== 'sort') return null;
        return { rl: null, bet: ['候補', '着順'], hb: ['候補', '当たり'] }[C.rankPick || ''] || (C.rankPick === 'rl' ? null : ['項目', '順番']);
    },

    // 部品を今の形式に合わせる。描いた後・行が変わった後に何度呼んでもよい
    draw: function () {
        const C = this.C(), flex = document.getElementById('creator-monitor-flexwrap'), form = document.getElementById('creator-form-container');
        if (!C || !flex || !form) return;
        const make = (id, tag, cls) => { const el = document.createElement(tag); el.id = id; if (cls) el.className = cls; return el; };
        // 切り替え（通常／〇✕・数字／日付）は問題文の下。作るのは host_creator.js
        const slot = document.getElementById('cm-mode-slot') || make('cm-mode-slot', 'div');
        if (slot.parentNode !== flex) flex.insertBefore(slot, form);
        const seg = document.querySelector('#creator-outside-opts > .seg-ctl:not(.seg-from-select)');
        if (seg) slot.replaceChildren(seg);
        // 見出し
        const h = form.children.length ? this.headText(C) : null;
        const head = document.getElementById('cm-sec-form') || make('cm-sec-form', 'div', 'cm-sec');
        if (head.nextSibling !== form) flex.insertBefore(head, form);
        const html = h ? `<span>${h[0]}</span>${h[1] ? `<span class="cm-sec-right">${h[1]}</span>` : ''}` : '';
        if (head.innerHTML !== html) head.innerHTML = html;
        head.hidden = !h;
        // 問題文の欄の中の字（連想は空なら決まりの文、パネルは1対1・ジャンル×点だけ「タイトル」）
        const PB = window.App.PanelBoard, qt = document.getElementById('question-text');
        if (qt) qt.placeholder = PB && PB.active && (PB.board || PB.numbered) ? (PB.formKey() === 'many' ? '問題文' : 'タイトル') : /^assoc/.test(C.currentType || '') ? window.App.ASSOC_Q : '問題文';
        const M = window.App.CreatorMobile;
        if (M && this.phone()) M.qMore();
        // 解説（書いてある時・書いている時だけ欄を出す）
        const src = this.noteSrc(), D = window.App.EditDock;
        let note = src ? this.noteRow(src) : null;
        const ta = note && note.querySelector('textarea');
        const open = !!(note && (ta.value.trim() || this._noteOpen || document.activeElement === ta || (D && D.target === ta)));
        if (open) { if (note.previousElementSibling !== form) form.after(note); } else { document.getElementById('cm-note-row')?.remove(); note = null; }
        // 足す行: ＋ 解説・＋ 見出し（金）、まとめて貼り付け・順番をリセット（灰色）
        const row = document.getElementById('cm-below-list') || make('cm-below-list', 'div', 'cm-list-slot');
        if (row.parentNode !== flex) flex.appendChild(row);
        const btn = (id, text, run) => { const b = document.getElementById(id) || make(id, 'button', 'mp-add'); b.type = 'button'; b.textContent = text; b.onclick = run; return b; };
        const chk = document.getElementById('free-title-chk'), reset = document.getElementById('btn-reset-sort-ranks');
        const want = [
            src && !open && btn('cm-note-add-btn', '＋ 解説を追加', () => this.openNote()),
            chk && btn('cm-title-btn', chk.checked ? '見出しを外す' : '＋ 見出しを追加', () => { chk.click(); this.draw(); }),
            ...['pb-paste-btn', 'ng-paste-btn', 'rle-paste'].map(id => document.getElementById(id)),
            reset && C.rankPick !== 'rl' && [...document.querySelectorAll('#creator-choices-list .sort-order-input')].some(i => i.value) && reset, // 付けた順番がある時だけ
        ].filter(Boolean);
        if (chk) want.find(b => b.id === 'cm-title-btn').classList.toggle('mp-off', chk.checked);
        if (reset && !want.includes(reset)) document.getElementById('creator-outside-opts')?.appendChild(reset); // 置き場所は残す（make_parts.css で隠れる）
        [...row.children].forEach(el => { if (!want.includes(el)) el.remove(); });
        want.forEach((el, i) => { if (row.children[i] !== el) row.insertBefore(el, row.children[i] || null); });
        row.hidden = !want.length;
        if (C.rankPick && window.App.RankPick) window.App.RankPick.placeBets(C);
    },

    // 解説の欄。元の値はセットの読み取りが見る欄（reveal.js）が持ち、ここは同じ字を写す
    noteSrc: function () { return document.querySelector('#creator-view [data-rvq="commentary"]'); },
    noteRow: function (src) {
        let row = document.getElementById('cm-note-row');
        if (!row) {
            row = document.createElement('label');
            row.id = 'cm-note-row';
            // 長い解説も全文見えるよう、折り返す欄にして中身の高さに合わせる（2026-12-28 持ち主）
            row.innerHTML = '<span>解説</span><textarea class="cm-note-in" rows="1" placeholder="" autocomplete="off" enterkeyhint="done"></textarea>';
            const ta = row.querySelector('textarea');
            ta.addEventListener('input', () => {
                this.fitNote(ta);
                const s = this.noteSrc();
                if (!s) return;
                s.value = ta.value;
                s.dispatchEvent(new Event('input', { bubbles: true }));
            });
            // 改行キーは書き終わり（1行の欄と同じ動き）
            ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
            ta.addEventListener('blur', () => { this._noteOpen = false; if (!ta.value.trim()) setTimeout(() => this.draw(), 150); });
        }
        const ta = row.querySelector('textarea');
        if (document.activeElement !== ta) ta.value = src.value;
        requestAnimationFrame(() => this.fitNote(ta)); // 画面に置かれてから高さを測る
        return row;
    },
    fitNote: function (ta) {
        if (!ta || !ta.isConnected) return;
        ta.style.height = 'auto';
        ta.style.height = ta.scrollHeight + 'px';
    },
    openNote: function () {
        this._noteOpen = true;
        this.draw();
        const ta = document.querySelector('#cm-note-row textarea'), D = window.App.EditDock;
        if (!ta) return;
        if (this.phone() && D && D.open) D.open(ta); else ta.focus();
    },
};

// 書く画面を描くたびに。ほかのファイルも描いた後にボタンや解説の欄を足すので、一拍おいてもう一度
(function () {
    const C = window.App && window.App.Creator;
    if (!C || !C.renderForm || C.renderForm._makeParts) return;
    const orig = C.renderForm;
    C.renderForm = function () {
        const r = orig.apply(this, arguments);
        const go = () => { try { window.App.MakeParts.draw(); } catch (e) { console.warn('make_parts', e); } };
        go();
        setTimeout(go, 0);
        return r;
    };
    C.renderForm._makeParts = true;
})();
