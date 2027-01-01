/* =========================================================
 * item_image.js — 選択肢・並べ替え・多答・連想・パネルの小枠の画像
 *
 *   作成画面: 各行の中に画像のボタン（無ければ「画像」、あれば縮小画像）。
 *             画像は行の要素に持たせ（row._img）、保存する時に文字のある行の順に集める
 *             → q.cImg（q.c と同じ並び）。パネルは panel_board.js が panels[].img に入れる
 *   見せ方:   見た目の「選択肢」の「画像の見せ方（画像と文字／画像だけ）」「画像の大きさ」
 *             （design.cImgMode。大きさはいつも枠いっぱい）。モニターは viewer.js の描画の後に足す
 * 画像だけの行も項目にする（文字は空。画像を入れたら消さない — 2026-12-19 持ち主）。
 * 「画像だけ」はモニターで文字を隠すだけ。
 * =======================================================*/

window.App = window.App || {};

App.ItemImage = {
    // 形式ごとの行と入力欄
    ROWS: {
        choice: ['.choice-row', '.choice-text-input'],
        sort: ['.sort-row', '.sort-text-input'],
        multi: ['.multi-row', '.multi-text-input'],
        assoc: ['.assoc-row', '.assoc-text-input'],
    },

    kind: function (type) {
        const t = type || '';
        if (t === 'sort') return 'sort';
        if (t.startsWith('multi') || t.startsWith('ranking')) return 'multi';
        if (t.startsWith('assoc')) return 'assoc';
        if (t.startsWith('choice')) return 'choice';
        return null;
    },

    // 今の作成画面で行に画像を入れられるか（まるばつ・パネル指名は別）
    supports: function () {
        const C = window.App.Creator;
        const k = this.kind(C && C.currentType);
        if (!k) return false;
        if (k === 'choice' && (C.oxMode || C.twoOn())) return false; // 流れる2択は言葉だけ
        const PB = window.App.PanelBoard;
        if (k === 'multi' && PB && PB.active) return false;
        return true;
    },

    rows: function () {
        const C = window.App.Creator;
        const k = this.kind(C && C.currentType);
        return k ? [...document.querySelectorAll(`#creator-form-container ${this.ROWS[k][0]}`)] : [];
    },

    // 共通のファイル選択（行ごとに作らない）
    _input: null,
    // maxW/maxH … 縮める大きさ（既定は小枠向けの 600。背景などは大きく渡す）
    pick: function (onDone, maxW, maxH) {
        if (!this._input) {
            this._input = document.createElement('input');
            this._input.type = 'file';
            this._input.accept = 'image/*';
            this._input.style.display = 'none';
            document.body.appendChild(this._input);
        }
        const input = this._input;
        input.value = '';
        input.onchange = (ev) => {
            const f = ev.target.files[0];
            if (!f) return;
            // 小枠に出すだけなので、問題文の画像より小さく縮めて軽くする
            if (window.App.Themes && window.App.Themes.compressImage) window.App.Themes.compressImage(f, maxW || 600, maxH || 600, 0.8).then(onDone);
            else { const r = new FileReader(); r.onload = (x) => onDone(x.target.result); r.readAsDataURL(f); }
        };
        input.click();
    },

    // 行に画像のボタンを付ける（before … このボタンの前に置く。無ければ行の最後）
    decorateRow: function (row, before, frame) {
        if (!row) return;
        let btn = row.querySelector('.cimg-btn');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cimg-btn';
            btn.onclick = (e) => {
                e.stopPropagation();
                if (this.phoneEdit()) { this.rowMenu(row); return; } // スマホは「…」と同じメニュー
                this.pick((url) => { row._img = url; this.decorateRow(row); this.changed(); });
            };
            const host = before ? before.parentNode : (frame || row);
            host.insertBefore(btn, before || null);
        }
        const has = !!row._img;
        btn.classList.toggle('has', has);
        btn.title = has ? '画像を変更' : '画像を入れる';
        btn.innerHTML = has
            ? `<img src="${row._img}" alt=""><span class="cimg-x" title="画像を削除">×</span>`
            : (window.App.Icons ? window.App.Icons.svg('image', 16) : '画像');
        const x = btn.querySelector('.cimg-x');
        if (x) x.onclick = (e) => { e.stopPropagation(); row._img = null; this.decorateRow(row); this.changed(); };
    },

    // スマホの入力画面か（行の 画像・× を「…」1つにまとめる）
    phoneEdit: function () {
        const M = window.App.CreatorMobile;
        return !!(M && M.isMobile() && M.screen === 'edit');
    },

    // スマホ: 行の「…」— 画像はここから。選択肢・並べ替え・多答・連想は「…」を入力欄の中（問題文と同じ）、消すのは枠の外の ×（2026-12-13 持ち主の案）
    //   パネル・数字予想の行は今までどおり、行の終わりの「…」に画像と消すをまとめる
    moreButton: function (row) {
        const C = window.App.Creator;
        if (C && C.oxMode) return;
        const frame = row.querySelector('.choice-frame, .row-frame') || row;
        const inBox = row.matches('.choice-row, .sort-row, .multi-row, .assoc-row');
        const input = inBox ? frame.querySelector(':scope > textarea:not(.sort-order-input), :scope > input[type="text"]:not(.sort-order-input)') : null;
        let b = frame.querySelector(':scope > .row-more');
        if (inBox && !this.supports()) { b?.remove(); input?.classList.remove('row-in-more'); }
        else {
            if (!b) {
                b = document.createElement('button');
                b.type = 'button';
                b.className = 'row-more';
                b.setAttribute('aria-label', inBox ? '画像を入れる' : 'この項目の操作');
                // 入力欄の中は画像の印。画像がまだ無ければ、押すとすぐ写真を選ぶ（2026-12-19 持ち主 — 前は「…」→メニュー→画像を入れる）
                b.innerHTML = window.App.Icons ? window.App.Icons.svg(inBox ? 'image' : 'dots', 20) : '…';
                b.onclick = (e) => {
                    e.stopPropagation();
                    if (inBox && !row._img) { this.pick((url) => { row._img = url; this.decorateRow(row); this.changed(); }); return; }
                    this.rowMenu(row, inBox);
                };
            }
            if (inBox && input) {
                b.classList.add('in-box');
                input.classList.add('row-in-more');
                if (input.nextElementSibling !== b) input.after(b);
            } else if (b.parentNode !== frame || frame.lastElementChild !== b) frame.appendChild(b);
        }
        if (!inBox) return;
        let x = frame.querySelector(':scope > .row-del');
        if (!x) {
            x = document.createElement('button');
            x.type = 'button';
            x.className = 'row-del';
            x.setAttribute('aria-label', 'この項目を消す');
            x.innerHTML = window.App.Icons ? window.App.Icons.svg('wrong', 18) : '×';
            x.onclick = (e) => { e.stopPropagation(); row.querySelector('.btn-remove-choice, [class^="btn-remove"]')?.click(); };
        }
        if (frame.lastElementChild !== x) frame.appendChild(x);
    },

    rowMenu: async function (row, imgOnly) {
        const can = this.supports() || row.classList.contains('pb-row'); // パネルの行も画像を入れられる
        const has = !!row._img;
        const btns = [];
        if (can) btns.push({ label: has ? '画像を変更' : '画像を入れる', value: 'img', kind: 'plain' });
        if (can && has) btns.push({ label: '画像を削除', value: 'unimg', kind: 'plain' });
        if (!imgOnly) btns.push({ label: 'この項目を消す', value: 'del', kind: 'danger' });
        btns.push({ value: null, kind: 'cancel' });
        const txt = (row.querySelector('textarea, input[type="text"]')?.value || '').trim();
        const pick = await window.App.Dialog.choose(txt ? `「${txt.length > 24 ? txt.slice(0, 24) + '…' : txt}」` : '', btns, { list: true });
        if (pick === 'img') this.pick((url) => { row._img = url; this.decorateRow(row); this.changed(); });
        else if (pick === 'unimg') { row._img = null; this.decorateRow(row); this.changed(); }
        else if (pick === 'del') row.querySelector('.btn-remove-choice, [class^="btn-remove"], .ng-del, .pb-del')?.click();
    },

    // 選択肢などの行の、正解のチェックや × の前に置く
    decorateAll: function () {
        const phone = this.phoneEdit();
        document.querySelectorAll('#creator-form-container :is(.choice-row, .sort-row, .multi-row, .assoc-row, .ng-row, .pb-row)').forEach(row => {
            if (phone) this.moreButton(row);
            else { row.querySelectorAll('.row-more, .row-del').forEach(el => el.remove()); row.querySelector('.row-in-more')?.classList.remove('row-in-more'); }
        });
        // 使えない時（まるばつ等）は行の画像ボタンを外す（パネルの行のボタンは panel_board.js が持つので触らない）
        if (!this.supports()) { document.querySelectorAll('#creator-form-container :is(.choice-row, .sort-row, .multi-row, .assoc-row) .cimg-btn').forEach(b => b.remove()); return; }
        this.rows().forEach(row => {
            if (row.querySelector('.cimg-btn')) { this.decorateRow(row); return; }
            const frame = row.querySelector('.choice-frame, .row-frame') || row;
            const before = frame.querySelector(':scope > .choice-correct-chk, :scope > .sort-order-input, :scope > [class^="btn-remove"]');
            this.decorateRow(row, before, frame);
        });
    },

    changed: function () {
        const C = window.App.Creator;
        if (window.App.CreatorMobile && window.App.CreatorMobile.renderSheetStage) window.App.CreatorMobile.renderSheetStage();
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
        if (C && C.updateRealStage) C.updateRealStage();
    },

    // 文字のある行の順に画像を集める（q.c と同じ並び）。1枚も無ければ null
    collect: function (keepEmpty) {
        const C = window.App.Creator;
        const k = this.kind(C && C.currentType);
        if (!k || !this.supports()) return null;
        const sel = this.ROWS[k][1];
        const out = [];
        this.rows().forEach(row => {
            const txt = (row.querySelector(sel)?.value || '').trim();
            // 画像だけの行も項目に数える（host_creator.js の保存と同じ並び）
            if (txt || keepEmpty || row._img || (k === 'choice' && C.blankCards())) out.push(row._img || null);
        });
        return out.some(Boolean) ? out : null;
    },

    // 保存済みの問題を開いた時: q.cImg を行に戻す（行は q.c の順に作られている）
    restore: function (data) {
        const imgs = data && Array.isArray(data.cImg) ? data.cImg : [];
        this.rows().forEach((row, i) => { row._img = imgs[i] || null; });
    },
};

// 作成画面のフック
(function hookCreatorForItemImages() {
    const C = window.App.Creator;
    if (!C) return;
    const II = App.ItemImage;
    const after = (name, fn) => {
        const orig = C[name];
        if (typeof orig !== 'function') return;
        C[name] = function () {
            const r = orig.apply(this, arguments);
            try { const v = fn.call(this, r, arguments); if (v !== undefined) return v; } catch (e) { console.warn('item_image hook', name, e); }
            return r;
        };
    };
    after('renderForm', function (_, args) { II.restore(args[1]); II.decorateAll(); });
    ['addChoiceInput', 'addSortInput', 'addMultiInput', 'addAssocInput', 'addNumGameRow', 'layRows'].forEach(n => after(n, function () { if (!this._laying) II.decorateAll(); })); // まとめて足す時は最後に1回
    after('getData', function (q) {
        if (!q || II.kind(q.type) !== II.kind(C.currentType)) return q;
        q.cImg = II.collect(false);
        return q;
    });
    after('_readFormDataForPreview', function (q) {
        if (!q || II.kind(q.type) !== II.kind(C.currentType)) return q;
        q.cImg = II.collect(false);
        return q;
    });
})();

// ---------------------------------------------------------
// モニター（viewer.js の描画の後）— 選択肢などの小枠に画像を足す
// ---------------------------------------------------------
App.ItemImage.injectViewer = function (contentBox, q) {
    if (!contentBox || !q || !Array.isArray(q.cImg) || !q.cImg.some(Boolean)) return;
    const area = contentBox.querySelector('.c-area');
    if (!area) return;
    const d = q.design || {};
    const items = [...area.querySelectorAll(':scope > .choice-item')];
    if (!items.length) return;
    const isMultiQ = /^(multi|ranking)/.test(q.type || '');
    area.classList.add('c-has-img');
    area.classList.toggle('c-img-row', isMultiQ); // 多答は横長の帯なので、画像は文字の左に
    area.classList.toggle('c-img-only', d.cImgMode === 'only');
    area.classList.toggle('c-img-fill', !isMultiQ); // 画像はいつも枠いっぱい（大きさの選びは 2027-01-01 にやめた）
    // 配置が自動で縦に1列の時は、画像が並べやすいように横に並べる（4つまでは1行、それ以上は3〜4列）
    const rows = parseInt(d.gridRows) || 0, cols = parseInt(d.gridCols) || 0;
    if (!isMultiQ && !(rows > 0 && cols > 0) && area.style.display !== 'grid') {
        const n = items.length;
        area.style.display = 'grid';
        // 列の数は作る画面の「縦×横」の数字と同じ決まり（host_core.js StageCols）
        area.style.gridTemplateColumns = `repeat(${App.StageCols(q)}, minmax(0, 1fr))`;
        area.style.gridAutoRows = 'minmax(0, 1fr)';
        area.style.flex = '1 1 auto';
        area.style.minHeight = '0';
    }
    // 枠が横長になる並び（2×2・縦1列など）は、画像を左・文字を右に（上下に積むと画像が小さくなる）
    const per = area.style.display === 'grid' ? getComputedStyle(area).gridTemplateColumns.split(' ').length : 1, deep = Math.ceil(items.length / per);
    const side = ['left', 'right'].includes(App.Design.normalizeLayout(q.layout)); // 選択肢の広さは、上下に置いた時は約1230×450、左右は約690×576
    const wide = !isMultiQ && d.cImgMode !== 'only' && (side ? 690 / 576 : 1230 / 450) * deep / per > 2.2;
    area.classList.toggle('c-img-wide', wide);
    items.forEach((el, i) => {
        const src = q.cImg[i];
        if (!src || el.querySelector('.c-img')) return;
        const pre = el.querySelector('.choice-prefix');
        const text = el.querySelector(':scope > .cs-label') || [...el.children].filter(c => c !== pre && !/rv-dist|cs-count|cs-stamp/.test(c.className)).pop(); // 名前のスタンプは文字ではない（画像が文字の下になり、記号が文字に重なっていた）
        const img = document.createElement('img');
        img.className = 'c-img';
        img.src = src;
        img.alt = '';
        // まだ開いていない答え（多答・連想）は画像も隠す
        if (text && text.style.visibility === 'hidden') img.style.visibility = 'hidden';
        el.insertBefore(img, text || null);
        el.classList.add('has-c-img');
        // 札（A・B）は左上の角に。放送パネルの形は札を上下にはみ出させる余白があり、画像入りの枠では札が切れていた
        if (pre && !wide) { pre.style.setProperty('margin', '0', 'important'); pre.style.padding = '0.15em 0.45em 0.15em 0.3em'; }
        // 画像を枠の真ん中に（前は文字の欄が残りの高さを取り、画像が上に寄っていた — 2026-12-19 持ち主）
        //   文字が空なら文字の欄を消し、文字があれば欄を伸ばさず画像の下に
        if (text && !isMultiQ) {
            if (!(text.textContent || '').trim()) text.classList.add('c-txt-empty');
            else { text.style.flex = wide ? '1 1 0' : '0 0 auto'; text.style.textAlign = 'center'; text.style.minWidth = '0'; }
        }
    });
};
