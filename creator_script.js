/* =========================================================
 * creator_script.js — スマホで「台本のように書き溜める」問題作成（試作・2026-12）
 *
 * 持ち主のメモ「問題制作画面 UI/UX 改善方針」のスマホの打ち手を、一問一答のセットで試す。
 *   ・1つの画面に、書いた問題のカード（上）と、書く欄（下に固定）
 *   ・問題文 →（キーボードの「次へ」）→ 正解 →（「次へ」）→ 追加して次の問題へ。指を止めずに書ける
 *   ・カードはタップでその場で直す／長押しで並べ替え／左にずらすと削除
 *   ・見出し・解説・まとめて貼り付けは「＋」から下に出るパネルで（いつもは問題文と正解だけ）
 *   ・見た目の確認は「見る」で全画面（横向き）— 書いている間は見た目を気にしない
 *   ・色はくすんだ真鍮の金（#C9A24A）。赤は早押しランプ専用なので、ここでは使わない
 *
 * データは今までと同じ: 隠れている今の入力欄に値を入れて App.Creator.add / update を呼ぶだけ。
 * 一問一答のセット・スマホ幅（1023px以下）の時だけ出る。ほかの形式は今の作成画面のまま。
 * =======================================================*/
window.App = window.App || {};

App.CreatorScript = {
    editIdx: null,      // 直している問題（null は新しい問題）
    _alts: [],          // 別解
    _title: '',         // 見出し
    _note: '',          // 解説
    _undo: null,        // 削除を元に戻す用 { q, i }

    M: function () { return window.App.CreatorMobile; },
    C: function () { return window.App.Creator; },
    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },
    qs: function () { return window.App.Data.createdQuestions || []; },

    // 一問一答のセットを、スマホ幅で作っている時だけ
    active: function () {
        const M = this.M();
        const view = document.getElementById('creator-view');
        if (!M || !view || view.classList.contains('hidden') || !M.isMobile()) return false;
        if (M.isBoardSet && M.isBoardSet()) return false;
        const t = window.App.Creator && window.App.Creator.currentType || '';
        const sel = document.getElementById('creator-q-type');
        return /^free/.test(t) || (sel && sel.value === 'free');
    },

    // ---------------------------------------------------------
    // 画面
    // ---------------------------------------------------------
    ensureDom: function () {
        if (document.getElementById('cs-screen')) return;
        const I = (n) => window.App.Icons ? window.App.Icons.svg(n) : '';
        const el = document.createElement('div');
        el.id = 'cs-screen';
        el.innerHTML = `
            <header class="cs-head">
                <button type="button" class="cs-back qc-back" aria-label="形式選択へ戻る">形式選択</button>
                <button type="button" class="cs-title"></button>
                <button type="button" class="cs-hbtn cs-look">見る</button>
                <button type="button" class="cs-hbtn cs-save">保存</button>
            </header>
            <div class="cs-sub">
                <span class="cs-kind"></span>
                <button type="button" class="cs-link" data-sheet="rules">ルール</button>
                <button type="button" class="cs-link" data-sheet="design">デザイン</button>
            </div>
            <div class="cs-cards"></div>
            <div class="cs-undo hidden"><span></span><button type="button">元に戻す</button></div>
            <div class="cs-pad"></div>
            <section class="cs-composer">
                <div class="cs-crow">
                    <span class="cs-no"></span>
                    <span class="cs-mode"></span>
                    <button type="button" class="cs-cancel hidden">やめる</button>
                </div>
                <div class="cs-titlechip hidden"></div>
                <textarea class="cs-q" rows="1" enterkeyhint="next" placeholder="問題文"></textarea>
                <div class="cs-arow">
                    <span class="cs-albl">正解</span>
                    <input class="cs-a" type="text" enterkeyhint="next" placeholder="" autocomplete="off">
                </div>
                <div class="cs-alts"></div>
                <div class="cs-brow">
                    <button type="button" class="cs-plus" aria-label="見出し・解説など">＋</button>
                    <button type="button" class="cs-addalt">＋ 別解</button>
                    <button type="button" class="cs-next">次へ</button>
                </div>
            </section>
            <div class="cs-sheet hidden">
                <div class="cs-sheet-bg"></div>
                <div class="cs-sheet-panel">
                    <label class="cs-field"><span>見出し</span><input class="cs-in-title" type="text" placeholder="日本史"></label>
                    <label class="cs-field"><span>解説</span><textarea class="cs-in-note" rows="3" placeholder="標高は3776m。静岡県と山梨県にまたがる"></textarea></label>
                    <button type="button" class="cs-bulk">まとめて貼り付け</button>
                    <button type="button" class="cs-sheet-ok">閉じる</button>
                </div>
            </div>
        `;
        const view = document.getElementById('creator-view');
        view.appendChild(el);
        this.wire(el);
    },

    wire: function (el) {
        const $ = (s) => el.querySelector(s);
        $('.cs-back').onclick = () => this.back();
        $('.cs-title').onclick = () => document.getElementById('creator-set-title')?.click();
        $('.cs-look').onclick = () => this.look();
        $('.cs-save').onclick = () => this.save();
        el.querySelectorAll('.cs-link').forEach(b => { b.onclick = () => this.M().openSheet(b.dataset.sheet); });
        $('.cs-next').onclick = () => this.next();
        $('.cs-cancel').onclick = () => this.startNew();
        $('.cs-addalt').onclick = () => { this.readAlts(); this._alts.push(''); this.renderAlts(true); };
        $('.cs-plus').onclick = () => this.openSheet();
        $('.cs-sheet-bg').onclick = () => this.closeSheet();
        $('.cs-sheet-ok').onclick = () => this.closeSheet();
        $('.cs-bulk').onclick = () => { this.closeSheet(); this.M().openSheet('bulk'); };
        $('.cs-undo button').onclick = () => this.undoDelete();
        // キーボードの「次へ」: 問題文 → 正解 → 追加して次の問題へ
        $('.cs-q').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('.cs-a').focus(); }
        });
        $('.cs-q').addEventListener('input', () => this.autoGrow());
        $('.cs-a').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.next(); }
        });
        // キーボードが出ている間は、画面全体を「見えている範囲」（visualViewport）にぴったり合わせる。
        //   上: 書いた問題（ここだけスクロール）／下: 書く欄 — 書く欄は常にキーボード（と上の ＾˅✓ の帯）の真上。
        //   以前は書く欄の bottom だけを後から合わせていたので、欄を移るたびに上下に跳ね、帯に隠れることがあった
        const vv = window.visualViewport;
        if (vv) {
            const root = document.documentElement;
            const place = () => {
                const kb = (window.innerHeight - vv.height) > 120 && el.contains(document.activeElement);
                const was = document.body.classList.contains('cs-kb');
                document.body.classList.toggle('cs-kb', kb);
                root.style.setProperty('--cs-vv-top', vv.offsetTop + 'px');
                root.style.setProperty('--cs-vv-h', vv.height + 'px');
                $('.cs-composer').style.bottom = '';
                this.fitPad();
                if (kb && !was) this.scrollCardsToFocus();
            };
            // 欄を移った時は、ブラウザが画面を動かし終わるまで数回合わせ直す
            const settle = () => { place(); requestAnimationFrame(place); setTimeout(place, 120); setTimeout(place, 300); };
            el.addEventListener('focusin', settle);
            el.addEventListener('focusout', () => setTimeout(place, 60));
            this._place = place;
            vv.addEventListener('resize', place); vv.addEventListener('scroll', place);
        }
    },

    apply: function () {
        const on = this.active();
        document.body.classList.toggle('cs-on', on);
        if (!on) { this.closeSheet(); return; }
        this.ensureDom();
        this.render();
    },

    render: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const $ = (s) => el.querySelector(s);
        $('.cs-title').textContent = (document.getElementById('creator-set-title')?.textContent || '').trim() || 'セット名';
        const chip = window.App.PlayStyle && window.App.PlayStyle.shortLabel ? window.App.PlayStyle.shortLabel() : '';
        $('.cs-kind').textContent = '一問一答' + (chip ? ` ・ ${chip}` : '');
        this.renderCards();
        this.renderComposerHead();
        this.fitPad();
    },

    renderCards: function () {
        const box = document.querySelector('#cs-screen .cs-cards');
        if (!box) return;
        const qs = this.qs();
        this.placeholders();
        if (!qs.length) {
            // 空のセット: 1問ずつ書くか、メモアプリにまとめて書いたものを貼るか
            box.innerHTML = `<div class="cs-empty">
                <p>下の欄に書くと、ここに1問ずつ並びます</p>
                <div class="cs-paste">
                    <b>メモにまとめて書いてある時は</b>
                    <pre>日本一高い山は？\n富士山\n\n日本一長い川は？\n信濃川</pre>
                    <span>1行目に問題、次の行に正解。問題の間は空けた行で区切る</span>
                    <button type="button" class="cs-paste-btn">メモから貼り付け</button>
                </div>
            </div>`;
            box.querySelector('.cs-paste-btn').onclick = () => { this.commitDraftSilently(); this.M().openSheet('bulk'); };
            return;
        }
        box.innerHTML = qs.map((q, i) => {
            const ans = Array.isArray(q.correct) ? q.correct : (q.correct ? [q.correct] : []);
            return `<div class="cs-card${i === this.editIdx ? ' on' : ''}${ans.length ? '' : ' bad'}" data-i="${i}">
                <div class="cs-card-in">
                    <b class="cs-cno">Q.${i + 1}</b>
                    <div class="cs-cbody">
                        ${q.title ? `<span class="cs-ctitle">${this.esc(q.title)}</span>` : ''}
                        <p class="cs-cq">${this.esc(q.q)}</p>
                        <div class="cs-ctags">${ans.length ? ans.map((a, k) => `<span class="cs-tag${k ? ' alt' : ''}">${this.esc(a)}</span>`).join('') : '<span class="cs-tag none">正解なし</span>'}${q.commentary ? '<span class="cs-has">解説</span>' : ''}</div>
                    </div>
                </div>
                <button type="button" class="cs-del">削除</button>
            </div>`;
        }).join('');
        box.querySelectorAll('.cs-card').forEach(card => {
            const i = parseInt(card.dataset.i, 10);
            card.querySelector('.cs-card-in').onclick = () => {
                if (card.classList.contains('open')) { card.classList.remove('open'); return; }
                this.startEdit(i);
            };
            card.querySelector('.cs-del').onclick = () => this.remove(i);
            this.swipe(card);
        });
        // 長押しで並べ替え（SortableJS）
        if (window.Sortable) {
            if (box._csSort) box._csSort.destroy();
            box._csSort = window.Sortable.create(box, {
                delay: 350, delayOnTouchOnly: true, animation: 150, draggable: '.cs-card',
                ghostClass: 'cs-ghost', chosenClass: 'cs-chosen',
                onEnd: (evt) => {
                    if (evt.oldIndex === evt.newIndex) return;
                    const arr = this.qs();
                    const [m] = arr.splice(evt.oldIndex, 1);
                    arr.splice(evt.newIndex, 0, m);
                    if (this.editIdx !== null) this.editIdx = null;
                    this.C().renderList && this.C().renderList();
                    this.render();
                    window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
                },
            });
        }
    },

    // 左にずらすと「削除」が出る
    swipe: function (card) {
        const inner = card.querySelector('.cs-card-in');
        let x0 = null, y0 = 0, dx = 0, lock = null;
        inner.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; lock = null; }, { passive: true });
        inner.addEventListener('touchmove', (e) => {
            if (x0 === null) return;
            const t = e.touches[0]; dx = t.clientX - x0;
            if (lock === null && (Math.abs(dx) > 8 || Math.abs(t.clientY - y0) > 8)) lock = Math.abs(dx) > Math.abs(t.clientY - y0) ? 'x' : 'y';
            if (lock === 'x') inner.style.transform = `translateX(${Math.min(0, Math.max(-96, dx + (card.classList.contains('open') ? -88 : 0)))}px)`;
        }, { passive: true });
        inner.addEventListener('touchend', () => {
            if (lock === 'x') {
                const open = card.classList.contains('open') ? dx < 40 : dx < -48;
                document.querySelectorAll('#cs-screen .cs-card.open').forEach(c => { if (c !== card) c.classList.remove('open'); });
                card.classList.toggle('open', open);
            }
            inner.style.transform = '';
            x0 = null;
        });
    },

    renderComposerHead: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const n = this.editIdx === null ? this.qs().length + 1 : this.editIdx + 1;
        el.querySelector('.cs-no').textContent = `Q.${n}`;
        el.querySelector('.cs-mode').textContent = this.editIdx === null ? '' : 'を直す';
        el.querySelector('.cs-cancel').classList.toggle('hidden', this.editIdx === null);
        el.querySelector('.cs-next').textContent = this.editIdx === null ? '次へ' : '直す';
        const tc = el.querySelector('.cs-titlechip');
        tc.classList.toggle('hidden', !this._title && !this._note);
        tc.innerHTML = [this._title ? `<span>見出し ${this.esc(this._title)}</span>` : '', this._note ? '<span>解説あり</span>' : ''].join('');
        tc.onclick = () => this.openSheet();
    },

    renderAlts: function (focusLast) {
        const box = document.querySelector('#cs-screen .cs-alts');
        if (!box) return;
        box.innerHTML = this._alts.map((a, k) => `<span class="cs-alt"><input type="text" value="${this.esc(a)}" placeholder="別解" data-k="${k}" enterkeyhint="next"><button type="button" data-k="${k}" aria-label="この別解を消す">×</button></span>`).join('');
        box.querySelectorAll('button').forEach(b => { b.onclick = () => { this.readAlts(); this._alts.splice(+b.dataset.k, 1); this.renderAlts(); }; });
        box.querySelectorAll('input').forEach(inp => inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.next(); } }));
        if (focusLast) box.querySelector('.cs-alt:last-child input')?.focus();
        this.fitPad();
    },
    readAlts: function () {
        this._alts = [...document.querySelectorAll('#cs-screen .cs-alts input')].map(i => i.value);
    },

    // 下に固定した書く欄の高さぶん、カードの下に余白をとる
    // 入力前の薄い文字: 1問目だけ「例：」を見せ、あとは欄の名前だけ（見本が入力済みに見えていた）
    placeholders: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const first = !this.qs().length;
        el.querySelector('.cs-q').placeholder = first ? '問題文　例：日本一高い山は？' : '問題文';
        el.querySelector('.cs-a').placeholder = first ? '例：富士山' : ''; // 「正解」は左の見出しで分かる
    },
    // キーボードが出た時、直している問題（なければ最後の問題）が見えるように
    scrollCardsToFocus: function () {
        const box = document.querySelector('#cs-screen .cs-cards');
        if (!box) return;
        const on = box.querySelector('.cs-card.on');
        if (on) on.scrollIntoView({ block: 'nearest' }); else box.scrollTop = box.scrollHeight;
    },
    fitPad: function () {
        const comp = document.querySelector('#cs-screen .cs-composer');
        const pad = document.querySelector('#cs-screen .cs-pad');
        if (comp && pad) pad.style.height = (comp.offsetHeight + 24) + 'px';
        if (comp) document.documentElement.style.setProperty('--cs-comp-h', comp.offsetHeight + 'px');
    },
    autoGrow: function () {
        const t = document.querySelector('#cs-screen .cs-q');
        if (!t) return;
        t.style.height = 'auto';
        t.style.height = Math.min(t.scrollHeight, 140) + 'px';
        this.fitPad();
    },

    // ---------------------------------------------------------
    // 書く・直す
    // ---------------------------------------------------------
    fill: function (q) {
        const el = document.getElementById('cs-screen');
        const ans = q ? (Array.isArray(q.correct) ? q.correct : (q.correct ? [q.correct] : [])) : [];
        el.querySelector('.cs-q').value = q ? q.q || '' : '';
        el.querySelector('.cs-a').value = ans[0] || '';
        this._alts = ans.slice(1);
        this._title = q && q.title || '';
        this._note = q && q.commentary || '';
        this.renderAlts();
        this.renderComposerHead();
        this.autoGrow();
    },

    startNew: function () {
        this.editIdx = null;
        this.fill(null);
        this.renderCards();
        document.querySelector('#cs-screen .cs-q')?.focus();
    },

    startEdit: function (i) {
        this.commitDraftSilently();
        this.editIdx = i;
        this.fill(this.qs()[i]);
        this.renderCards();
        const q = document.querySelector('#cs-screen .cs-q');
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    },

    read: function () {
        const el = document.getElementById('cs-screen');
        this.readAlts();
        const q = el.querySelector('.cs-q').value.trim();
        const ans = [el.querySelector('.cs-a').value, ...this._alts].map(s => s.trim()).filter(Boolean);
        return { q, ans };
    },

    // 隠れている今の入力欄に入れて、App.Creator の追加・更新をそのまま使う
    write: function (v) {
        const C = this.C();
        document.getElementById('question-text').value = v.q;
        const a = document.getElementById('creator-text-answer');
        if (a) a.value = v.ans.join('、');
        const t = document.getElementById('question-title');
        if (t) t.value = this._title;
        C.titleEnabled = !!this._title;
        C.qReveal = Object.assign({}, C.qReveal || {}, { commentary: this._note || null });
    },

    quiet: function (fn) {
        const Ui = window.App.Ui, orig = Ui.showToast;
        Ui.showToast = function (m) { if (/追加しました|更新しました|保存しました|上書き/.test(String(m || ''))) return; return orig.apply(this, arguments); };
        try { return fn(); } finally { Ui.showToast = orig; }
    },

    // 「次へ」— 新しい問題なら追加、直している時は直す。どちらも次の新しい問題へ
    next: function () {
        const v = this.read();
        const el = document.getElementById('cs-screen');
        if (!v.q) { el.querySelector('.cs-q').focus(); this.shake(el.querySelector('.cs-q')); return; }
        if (!v.ans.length) { el.querySelector('.cs-a').focus(); this.shake(el.querySelector('.cs-a')); return; }
        const ok = this.commit(v);
        if (!ok) return;
        const added = this.editIdx === null ? this.qs().length - 1 : this.editIdx;
        const wasNew = this.editIdx === null;
        this.editIdx = null;
        this.fill(null);
        this.renderCards();
        this.flyIn(added, wasNew);
        el.querySelector('.cs-q').focus();
    },

    commit: function (v) {
        const C = this.C();
        const qs = this.qs();
        return this.quiet(() => {
            if (this.editIdx === null) {
                if (C.editingIndex !== null) C.resetForm();
                this.write(v);
                const before = qs.length;
                C.add();
                return qs.length > before;
            }
            const i = this.editIdx;
            if (C.editingIndex !== i) { C.resetForm(); C.edit(i); }
            this.write(v);
            C.update();
            return C.editingIndex === null;
        });
    },

    // 書きかけ（問題文がある時）を、見る・保存・別のカードを開く前に入れておく
    commitDraftSilently: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const v = this.read();
        if (!v.q) return;
        if (this.editIdx === null && !v.ans.length) return; // 正解がまだの新しい問題は、書く欄に残したまま
        if (this.commit(v)) { this.editIdx = null; this.fill(null); this.renderCards(); }
    },

    shake: function (node) {
        node.classList.remove('cs-shake'); void node.offsetWidth; node.classList.add('cs-shake');
    },

    // 入れたカードが、書く欄から上の列に送られる動き
    flyIn: function (i, wasNew) {
        const card = document.querySelector(`#cs-screen .cs-card[data-i="${i}"]`);
        if (!card) return;
        card.classList.add(wasNew ? 'cs-in' : 'cs-flash');
        if (wasNew) card.scrollIntoView({ block: 'nearest' });
        setTimeout(() => card.classList.remove('cs-in', 'cs-flash'), 700);
    },

    remove: function (i) {
        const qs = this.qs();
        const [q] = qs.splice(i, 1);
        this._undo = { q, i };
        if (this.editIdx === i) { this.editIdx = null; this.fill(null); }
        else if (this.editIdx !== null && this.editIdx > i) this.editIdx--;
        this.C().renderList && this.C().renderList();
        this.render();
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
        const u = document.querySelector('#cs-screen .cs-undo');
        u.querySelector('span').textContent = `Q.${i + 1}「${String(q.q).slice(0, 14)}${String(q.q).length > 14 ? '…' : ''}」を削除しました`;
        u.classList.remove('hidden');
        clearTimeout(this._undoT);
        this._undoT = setTimeout(() => u.classList.add('hidden'), 6000);
    },
    undoDelete: function () {
        if (!this._undo) return;
        this.qs().splice(this._undo.i, 0, this._undo.q);
        this._undo = null;
        document.querySelector('#cs-screen .cs-undo').classList.add('hidden');
        this.C().renderList && this.C().renderList();
        this.render();
    },

    // ＋ — 見出し・解説・まとめて貼り付け
    openSheet: function () {
        const el = document.getElementById('cs-screen');
        el.querySelector('.cs-in-title').value = this._title;
        el.querySelector('.cs-in-note').value = this._note;
        el.querySelector('.cs-sheet').classList.remove('hidden');
    },
    closeSheet: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const sh = el.querySelector('.cs-sheet');
        if (sh.classList.contains('hidden')) return;
        this._title = el.querySelector('.cs-in-title').value.trim();
        this._note = el.querySelector('.cs-in-note').value.trim();
        sh.classList.add('hidden');
        this.renderComposerHead();
        this.fitPad();
    },

    // 「見る」— 書いている問題（空なら直している／最後の問題）を、全画面のモニターで見る。追加はしない
    //   見本と「お試し」は隠れた入力欄から読むので、そこに入れておく
    prepPreview: function () {
        const v = this.read();
        let src = v.q ? v : null;
        if (!src) {
            const qs = this.qs();
            const q = qs[this.editIdx !== null ? this.editIdx : qs.length - 1];
            if (q) src = { q: q.q, ans: Array.isArray(q.correct) ? q.correct : (q.correct ? [q.correct] : []) };
        }
        if (src) { if (this.C().editingIndex !== null) this.C().resetForm(); this.write(src); }
        this.M().screen = 'edit';
    },
    look: function () {
        this.prepPreview();
        this.M().openPreview();
    },

    save: function () {
        this.commitDraftSilently();
        this.C().save();
    },

    back: function () {
        this.commitDraftSilently();
        const M = this.M();
        // まだ1問も無ければ形式選択へ、あれば今までどおり（保存の確かめは creator-back-btn がする）
        document.getElementById('creator-back-btn')?.click();
        if (M) M._fromSelect = false;
    },
};

// 作成画面の切り替えのたびに、出す・出さないを決め直す
(function hookCreatorScript() {
    const M = window.App.CreatorMobile, C = window.App.Creator, S = App.CreatorScript;
    if (M && M.apply) {
        const orig = M.apply;
        M.apply = function () { const r = orig.apply(this, arguments); try { S.apply(); } catch (e) { console.warn('creator_script', e); } return r; };
    }
    // ほかの所（まとめて貼り付け・取り込み・保存したセットを開く）で問題が変わったら、カードを描き直す
    if (C && C.renderList) {
        const orig = C.renderList;
        C.renderList = function () { const r = orig.apply(this, arguments); if (document.body.classList.contains('cs-on')) { try { S.renderCards(); S.renderComposerHead(); } catch (e) { /* noop */ } } return r; };
    }
    if (C && C.initWithType) {
        const orig = C.initWithType;
        C.initWithType = function () { const r = orig.apply(this, arguments); S.editIdx = null; setTimeout(() => { S.apply(); if (S.active()) { S.fill(null); document.querySelector('#cs-screen .cs-q')?.focus(); } }, 60); return r; };
    }
    if (C && C.loadSet) {
        const orig = C.loadSet;
        C.loadSet = function () { const r = orig.apply(this, arguments); S.editIdx = null; Promise.resolve(r).then(() => setTimeout(() => { S.apply(); if (S.active()) S.fill(null); }, 0)); return r; };
    }
    window.addEventListener('resize', () => S.apply());
})();

// ---------------------------------------------------------
// 形式選び（新しいセットを作る時だけ通る）: 一問一答を大きく、最初から選んだ状態に。
//   下の「一問一答で書き始める」で、遊び方は最初のおすすめのまま、すぐ書き始められる
//   ほかの形式は今までどおり、カードを押すと遊び方を選ぶ
// ---------------------------------------------------------
// 形式選び: どのカードも同じ動き（押すとすぐ作り始める）・同じ形（名前と1行の説明）。一問一答だけ大きく先頭に
(function formatList() {
    const view = document.getElementById('select-type-view');
    if (!view) return;
    view.classList.add('ts-list');
    const h = [...view.querySelectorAll('h3')].find(x => /形式を選んでください/.test(x.textContent));
    if (h) h.remove(); // 「問題の形式」の見出しと続けて出ていた
    // 保存したセットを開くのはメニューから（ここは新しく作る時だけ）
    const past = document.getElementById('select-type-edit-past-btn');
    if (past && past.parentElement) past.parentElement.remove();
    view.querySelectorAll('.type-group-head span').forEach(x => x.remove());
    const DESC = {
        free: '問題と正解を、1問ずつ書く',
        assoc_group: 'ヒントを1つずつ開いて当てる',
        choice: '選択肢から選んで答える',
        sort: '正しい順に並べ替える',
        multi_group: '答えがたくさんある問題を、順に答える',
        panel_quiz: 'ジャンル×点数の盤面から選んで答える',
        dobon: '順に1つずつ選び、罠を引いたら脱落',
        territory: '正解でマスを取り、挟んでひっくり返す',
        num_group: '順に引いて、目標の数に近づける',
    };
    const I = (n) => window.App.Icons ? window.App.Icons.svg(n) : '';
    view.querySelectorAll('.type-select-card').forEach(card => {
        const name = (card.textContent || '').trim();
        const d = DESC[card.dataset.type] || '';
        card.removeAttribute('style');
        card.innerHTML = `<span class="ts-text"><span class="ts-name">${name}</span>${d ? `<span class="ts-sub">${d}</span>` : ''}</span><span class="ts-go">${I('chevron')}</span>`;
    });
})();

// メニューに「保存したセット」（形式選びの画面から移した）
(function savedInMenu() {
    const after = document.getElementById('menu-btn-host');
    if (!after || document.getElementById('menu-btn-saved')) return;
    const b = document.createElement('button');
    b.id = 'menu-btn-saved';
    b.type = 'button';
    b.className = 'qc-row-btn qc-row-center';
    const I = window.App.Icons ? window.App.Icons.svg('folder') : '';
    b.innerHTML = `${I ? `<span style="display:flex;">${I}</span>` : ''}<span>保存したセット<span class="qc-count"></span></span>`;
    b.onclick = () => window.App.Dashboard.openSavedItems();
    after.insertAdjacentElement('afterend', b);
})();
