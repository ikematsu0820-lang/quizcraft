/* =========================================================
 * stage_boxes.js — モニターの画面を「箱」の並びで決める（2026-12-31 持ち主「根本からデザインの考え方直した方がいい」「いずれはパワポ並みの自由度」）
 *
 *   ・画面は箱（問題・選択肢・正解と解説）の並び。箱は { x, y, w, h }（使える範囲を100とした割合）だけを持つ
 *   ・問題を出している時は、選択肢を下まで広げる。正解を出したら選択肢だけ上へ詰めて、空いた所に正解の箱（2026-12-31 持ち主「下が空くのは気になる」）
 *     問題の箱と、選択肢の列の数は、正解を出しても変わらない
 *   ・デザイン（テーマ）が変えるのは色・書体・飾りだけ。場所と余白と文字の大きさは、ここだけで決める
 *   ・文字は箱に入る一番大きい大きさ（MAX〜MIN）。MIN で入らない問題は sbLong の印を付け、プレビューが知らせる
 *   ・design.boxes[箱の名前] = { x, y, w, h } があれば、その箱だけ動かした場所になる（自由に動かす画面の土台）
 * いまは択一だけ。design.stage2 が付いた問題で使う（プレビューの「新しい配置」）。
 * =======================================================*/
window.App = window.App || {};

App.StageBoxes = {
    // 文字の大きさ（舞台の高さを100とした割合）。MIN は会場の後ろから読める大きさ
    MAX: { q: 7, c: 7, a: 4.4 },
    MIN: { q: 4, c: 4, a: 3 },
    GAP: 1.8,

    applies: function (q) {
        return !!(q && q.design && q.design.stage2 && this.can(q));
    },
    can: function (q) {
        return !!(q && q.type === 'choice' && !q.ox && !q.multi && q.mode !== 'dobon' && q.mode !== 'multi' && Array.isArray(q.c) && q.c.length);
    },
    // 外枠のあるデザインは枠の内側だけを使う（箱の割合は同じ）
    safe: function (d) {
        return d.stageFrame ? { x: 2.5, y: 10, w: 95, h: 87 } : { x: 2.5, y: 4, w: 95, h: 93 };
    },
    // 最初の並び。open は正解を出しているか
    template: function (q, conf, open) {
        const d = q.design || {}, R = App.Reveal;
        const len = String(q.q || '').replace(/<[^>]*>/g, '').length;
        const note = !!String(q.commentary || '').trim() && (!R || R.noteMode(q, conf, d) === 'with');
        const who = !R || R.winnerShow(conf, d) !== 'off';
        const a = !open ? 0 : note ? 21 : who ? 10 : 0;
        const qh = q.image ? 46 : len > 70 ? 29 : len > 30 ? 23 : 17;
        const top = qh + 3, rest = 100 - top - (a ? a + 2.5 : 0);
        return { q: { x: 0, y: 0, w: 100, h: qh }, c: { x: 0, y: top, w: 100, h: rest }, a: { x: 0, y: 100 - a, w: 100, h: a } };
    },
    boxes: function (q, conf, open) {
        const d = q.design || {}, s = this.safe(d), t = this.template(q, conf, open), own = d.boxes || {}, out = {};
        Object.keys(t).forEach(k => {
            const b = { ...t[k], ...(own[k] || {}) };
            out[k] = { x: s.x + b.x * s.w / 100, y: s.y + b.y * s.h / 100, w: b.w * s.w / 100, h: b.h * s.h / 100 };
        });
        return out;
    },

    css: function (el, o) { Object.keys(o).forEach(k => el.style.setProperty(k, o[k], 'important')); },
    place: function (el, b) {
        this.css(el, { position: 'absolute', left: `${b.x.toFixed(3)}cqw`, top: `${b.y.toFixed(3)}cqh`, width: `${b.w.toFixed(3)}cqw`, height: `${b.h.toFixed(3)}cqh`,
            right: 'auto', bottom: 'auto', margin: '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none', 'box-sizing': 'border-box' });
    },

    // 描いた後に呼ぶ（viewer.js renderQuestionLayout）
    apply: function (root, q, conf, st) {
        if (!root) return;
        const open = !!st && (st.step === 'reveal_correct' || st.step === 'answer');
        conf = conf || {};
        root.classList.remove('sb-on');
        delete root.dataset.sbLong;
        if (!this.applies(q)) return;
        const qa = root.querySelector('.q-area'), area = root.querySelector('.c-area');
        if (!qa || !area) return;
        root.classList.add('sb-on');
        root.classList.remove('cs-narrow');
        const items = [...area.querySelectorAll(':scope > .choice-item')];
        const B = this._b = this.boxes(q, conf, open);
        [qa, ...items].forEach(e => { e.style.transition = 'none'; });

        // 問題の箱: 左に番号、右に（画像と）問題文
        let text = qa.querySelector(':scope > .qs-text');
        if (!text) {
            text = document.createElement('span');
            text.className = 'qs-text';
            [...qa.childNodes].filter(n => !(n.nodeType === 1 && /qimg-slot|qs-num/.test(n.className))).forEach(n => text.appendChild(n));
            qa.appendChild(text);
        }
        const num = qa.querySelector(':scope > .qs-num'), slot = qa.querySelector(':scope > .qimg-slot');
        this.place(qa, B.q);
        this.css(qa, { display: 'grid', padding: '0', overflow: 'hidden', 'grid-template-columns': `${num ? '11cqw ' : ''}minmax(0, 1fr)`, 'grid-template-rows': slot ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)' });
        const col = num ? 2 : 1;
        if (num) this.css(num, { position: 'static', 'grid-column': '1', 'grid-row': '1 / -1', width: 'auto', height: 'auto', margin: '0', padding: '0', display: 'flex', 'align-items': 'center', 'justify-content': 'center', 'font-size': '4cqh', 'letter-spacing': '0', 'white-space': 'nowrap', transform: 'none' });
        if (slot) this.css(slot, { 'grid-column': `${col}`, 'grid-row': '1', margin: '1.5cqh 2cqw 0', width: 'auto', height: 'auto', 'min-height': '0' });
        this.css(text, { 'grid-column': `${col}`, 'grid-row': slot ? '2' : '1', 'align-self': 'center', padding: '1.2cqh 2cqw', margin: '0', 'min-width': '0', 'line-height': '1.4', display: 'block' });
        const qMin = this.fit([qa], this.MAX.q, this.MIN.q, () => {
            const h = text.offsetHeight;
            return h <= (slot ? qa.clientHeight * 0.45 : qa.clientHeight) + 1 && text.scrollWidth <= text.clientWidth + 1;
        });

        // 選択肢の箱: 列の数は、文字が一番大きくなるものを選ぶ
        //   列の数は、問題を出している時の広さで決める（正解の時に並びが組み変わらない）
        this.place(area, this.boxes(q, conf, false).c);
        const d = q.design || {}, n = items.length, own = parseInt(d.gridRows) > 0 && parseInt(d.gridCols);
        const img = area.classList.contains('c-has-img');
        const R = App.Reveal, stamps = !R || R.on('rvDist', conf, d, q);
        this.css(area, { display: 'grid', gap: `${this.GAP}cqh 1.6cqw`, padding: '0', 'align-content': 'stretch', overflow: 'visible', flex: 'none' });
        items.forEach(e => {
            this.css(e, { width: 'auto', height: 'auto', 'min-height': '0', 'min-width': '0', 'max-height': 'none', margin: '0', 'line-height': '1.3', 'box-sizing': 'border-box' });
            const lab = this.label(e);
            const pre = e.querySelector(':scope > .choice-prefix');
            if (pre && !e.querySelector(':scope > .c-img')) this.css(pre, { margin: '0 1.4cqw 0 0', 'align-self': 'center' });
            if (lab) this.css(lab, { 'min-width': '0', 'line-height': '1.3', ...(e.querySelector(':scope > .c-img') ? { flex: '0 0 42%', width: '100%' } : {}) }); // 画像の高さをそろえる
        });
        const lay0 = (cols) => {
            this.css(area, { 'grid-template-columns': `repeat(${cols}, minmax(0, 1fr))`, 'grid-auto-rows': 'auto', 'grid-template-rows': `repeat(${Math.ceil(n / cols)}, minmax(0, 1fr))` });
            // 1列の時は、右に選んだ人の名前の場所を空けておく
            items.forEach(e => this.css(e, { padding: img ? '1cqh 1.2cqw' : `0.6cqh ${cols === 1 && stamps ? 26 : 2}cqw 0.6cqh 2cqw` }));
        };
        // 早押しなどで1人の〇✕が付く選択肢は、右に印の場所を空け、名前は下のふちに
        const mark = (e) => e.querySelector(':scope > .cs-stamp');
        const lay = (cols) => { lay0(cols); if (!img) items.filter(mark).forEach(e => { this.css(e, { 'padding-right': '8cqw' }); this.css(mark(e), { position: 'absolute', right: '1.6cqw', left: 'auto', top: '0', bottom: '0', margin: 'auto 0', width: '8cqh', height: '8cqh' }); }); };
        const fits = () => items.every(e => {
            const lab = this.label(e), pic = e.querySelector(':scope > .c-img');
            if (!lab) return true;
            const room = e.clientHeight - parseFloat(getComputedStyle(e).paddingTop) * 2;
            return (pic ? lab.scrollHeight <= lab.clientHeight + 1 : lab.offsetHeight <= room + 1) && lab.scrollWidth <= lab.clientWidth + 1;
        });
        const tries = own ? [own] : img ? [n <= 4 ? n : Math.ceil(n / 2)] : [1, 2, 3, 4].filter(c => c <= n && n / c <= 6);
        let best = null;
        tries.forEach(c => {
            lay(c);
            const f = this.fit(items, this.MAX.c, this.MIN.c, fits);
            if (!best || f.size > best.size + 0.3) best = { ...f, cols: c };
        });
        lay(best.cols);
        items.forEach(e => this.css(e, { 'font-size': `${best.size}cqh` }));
        if (open) { // 正解の箱の分だけ詰める。文字は問題の時より大きくしない
            this.place(area, B.c);
            best = { ...this.fit(items, best.size, Math.min(best.size, this.MIN.c), fits), cols: best.cols };
        }
        if (!qMin.ok || !best.ok) root.dataset.sbLong = '1';
        requestAnimationFrame(() => [qa, ...items].forEach(e => { e.style.transition = ''; }));
        this.slide(items, open, st);
        this._last = { root, q, conf, st };
        if (!this._fonts && document.fonts) { // 書体が届いたら測り直す
            this._fonts = true;
            document.fonts.addEventListener('loadingdone', () => { const l = this._last; if (l && l.root.isConnected && l.root.classList.contains('sb-on')) { this.apply(l.root, l.q, l.conf, l.st); this.answer(l.root); } });
        }
        this.answer(root);
    },
    // 問題 → 正解: 選択肢が前の場所から上へすべる（光る・暗くなる動きは transform なので、別の translate で動かす）
    slide: function (items, open, st) {
        const at = items.map(e => e.offsetTop), key = `${(st || {}).qIndex}/${items.length}`, was = this._at;
        this._at = { key, open, at };
        if (!open || !was || was.open || was.key !== key || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        items.forEach((e, i) => { if (was.at[i] !== at[i] && e.animate) e.animate([{ translate: `0 ${was.at[i] - at[i]}px` }, { translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }); });
    },
    label: function (e) {
        return e.querySelector(':scope > .cs-label') || [...e.children].find(c => !/choice-prefix|c-img|rv-dist|cs-count|cs-stamp/.test(c.className)) || null;
    },
    // 箱に入る一番大きい文字（0.1きざみ）。MIN で入らなければ、切れないよう縮めて ok:false
    fit: function (els, max, min, ok) {
        const set = (v) => els.forEach(e => this.css(e, { 'font-size': `${v}cqh` }));
        const low = Math.round(min * 5);
        let lo = low, hi = Math.round(max * 10);
        while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); set(mid / 10); if (ok()) lo = mid; else hi = mid - 1; }
        set(lo / 10);
        return { size: lo / 10, ok: lo / 10 >= min && ok() };
    },
    // 正解と解説の箱（reveal.js choiceExtras が帯を足した後にも呼ぶ）
    answer: function (root) {
        const strip = root && root.classList.contains('sb-on') && root.querySelector(':scope > .rv-strip');
        if (!strip || !this._b) return;
        this.place(strip, this._b.a);
        this.css(strip, { transform: 'none', animation: 'none', display: 'flex', 'justify-content': 'center', padding: '0.8cqh 2cqw', gap: '0.6cqh', overflow: 'hidden' });
        const parts = [...strip.children];
        const f = this.fit(parts, this.MAX.a, this.MIN.a, () => strip.scrollHeight <= strip.clientHeight + 1);
        if (!f.ok) root.dataset.sbLong = '1';
        // 正解者の名前などがあとから入ったら、測り直す
        if (!strip._sb) { strip._sb = new MutationObserver(() => { if (strip.isConnected) this.answer(root); }); strip._sb.observe(strip, { childList: true, subtree: true, characterData: true }); }
    },
};
