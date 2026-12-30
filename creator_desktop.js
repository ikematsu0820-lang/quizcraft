/* =========================================================
 * creator_desktop.js — PC版の問題作成（3列レイアウト）
 *
 * PC（768px以上・App.Device）で、問題作成を横に並べる（1100px以上は3列、それより狭いと設定をプレビューの下に）。
 *   左   … 問題一覧（クリックで編集・ドラッグで並べ替え・削除）
 *   中央 … 問題を書く欄（横いっぱい）。右上の隅に本番と同じ描画の小さなモニター（押すと大きく）
 *          — 前は本番と同じ16:9の枠に直接書いていた。リハーサルで本物のモニターを見られるので、
 *            書く欄を広げた（2026-12-29 持ち主）。タイトル・第○問・正解・結果の場面は今までどおり16:9
 *   右   … 設定パネル（この問題／見た目／ルール）
 *
 * 従来の部品（プレビュー・設定パネル）のDOMをそのまま左右の列へ移すだけで、
 * 中身の描画や保存は App.Creator のまま。スマホ幅に戻ると元の場所へ戻す。
 * =======================================================*/

window.App = window.App || {};

App.CreatorDesktop = {
    MEDIA: '(min-width: 768px)', // App.Device.PC と同じ
    _home: null, // 移す前の場所 { node: {parent, next} }

    // PCの入力欄の並び（F4・F6）— スマホと同じ考え方で、意味の近い所に置く
    //   ・「＋ ○○を追加」は項目のすぐ下（並べ替えだけ右、ほかは下の帯とばらばらだった）
    //   ・一問一答の「見出しを付ける」は右の「この問題」（解説と1か所に）
    ADD_IDS: ['choice-add-btn', 'assoc-add-btn', 'multi-add-btn', 'sort-add-btn', 'ng-add-btn'],
    arrangeForm: function () {
        if (!this.isDesktop()) return;
        const M = window.App.CreatorMobile;
        if (M && M.isMobile && M.isMobile()) return;
        const slot = document.getElementById('cp-mode-slot');
        if (slot) {
            const seg = document.querySelector('#creator-view #multi-mode-seg') || document.querySelector('#creator-view #choice-ox-seg');
            // パネルの形・並べ方の切り替え（panel_board.js renderStyleTabs）も同じ所の先頭に（2026-12-29 持ち主 — 前は枠の中で答えの欄が狭くなった）
            const tabs = document.querySelector('#creator-view #pb-style-tabs');
            [...slot.children].forEach(el => { if (el !== seg && el !== tabs) document.getElementById('creator-outside-opts')?.appendChild(el); });
            if (tabs && tabs.parentNode !== slot) slot.prepend(tabs);
            if (seg && seg.parentNode !== slot) slot.appendChild(seg);
            slot.classList.toggle('hidden', !seg && !tabs);
        }
        const list = document.getElementById('creator-choices-list') || document.getElementById('ng-items-list');
        const btns = this.ADD_IDS.map(id => document.getElementById(id)).filter(Boolean);
        document.getElementById('cp-add-row')?.remove();
        if (list && btns.length) {
            const row = document.createElement('div');
            row.id = 'cp-add-row';
            btns.forEach(b => { b.style.marginLeft = '0'; b.style.width = 'auto'; row.appendChild(b); });
            if (list.id === 'creator-choices-list') list.style.flex = '0 1 auto';
            list.after(row);
        }
        const outside = document.getElementById('creator-outside-opts');
        if (outside && !outside.children.length) outside.classList.add('hidden');
        // 見出しを付ける → 右の「この問題」の一番上
        const chk = document.getElementById('free-title-chk');
        const extra = document.getElementById('creator-options-extra');
        const lb = chk && chk.closest('label');
        if (lb && extra) {
            lb.classList.add('cp-title-row');
            lb.style.borderLeft = 'none'; lb.style.paddingLeft = '';
            extra.prepend(lb);
            if (outside && !outside.children.length) outside.classList.add('hidden');
        }
    },
    isDesktop: function () {
        return !!(window.matchMedia && window.matchMedia(this.MEDIA).matches);
    },
    view: function () { return document.getElementById('creator-view'); },
    C: function () { return window.App.Creator; },
    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    ensureDom: function () {
        const view = this.view();
        if (!view || document.getElementById('cp-layout')) return;
        const layout = document.createElement('div');
        layout.id = 'cp-layout';
        layout.innerHTML = `
            <aside id="cp-left">
                <div class="cp-col-head">
                    <span>問題一覧</span>
                    <button type="button" id="cp-pick" class="cp-pick hidden">選ぶ</button>
                </div>
                <div id="cp-warn" class="cm-warn hidden"></div>
                <div id="cp-qlist"></div>
                <div id="cp-undo" class="cp-undo hidden"><span></span><button type="button">元に戻す</button></div>
                <button type="button" id="cp-new-btn" class="cp-new-btn">＋ 問題作成</button>
                <button type="button" id="cp-bulk-btn" class="sm-pc-btn">まとめ作成</button>
                <button type="button" id="cp-send" class="cp-send hidden">別のセットへ</button>
                <button type="button" id="cp-pickdel" class="sm-pc-btn hidden">削除</button>
            </aside>
            <section id="cp-center">
                <div id="cp-center-head">
                    <span id="cp-edit-title"></span>
                    <button type="button" id="cp-ins" class="cs-ins hidden" aria-label="この後ろに追加">${window.App.Icons ? window.App.Icons.svg('plus') : '＋'}</button>
                    <!-- 右上の隅: 本番と同じ描画の小さなモニター。押すと大きく（上に重ねる） -->
                    <button type="button" id="cp-thumb" class="cp-thumb" aria-label="モニター"><div id="cp-thumb-stage" class="cm-stage"></div></button>
                </div>
                <!-- 答え方の切り替え（通常／〇×・通常／ランキング・パネルの作り方）は問題文の上（スマホと同じ 2026-12-13） -->
                <div id="cp-mode-slot"></div>
                <div id="cp-center-slot"></div>
                <!-- 問題ごとの設定（シャッフル・解説など）とまとめ作成は、書く欄の下（右の「問題」タブは無くした 2026-12-13） -->
                <div id="cp-extra"></div>
            </section>
            <aside id="cp-right">
                <div class="cp-tabs" role="tablist">
                    <button type="button" class="cp-tab" data-cp-panel="design">デザイン</button>
                    <button type="button" class="cp-tab" data-cp-panel="rules">ルール</button>
                </div>
                <div id="cp-scope" class="cp-scope"></div>
                <div id="cp-right-slot"></div>
            </aside>
        `;
        const header = view.querySelector('.view-header');
        const banner = document.getElementById('cm-draft-banner');
        const anchor = (banner && banner.parentNode === view) ? banner : header;
        view.insertBefore(layout, anchor ? anchor.nextSibling : view.firstChild);
        // 上の帯の右: キーの一覧（?）・再生・リハーサル・保存（保存は move で入れる）
        // 見る物は2つだけ: 再生＝今の1問を本番と同じ3画面で、リハーサル＝セットの通し（2026-12-22 テーマの見直し）
        const top = document.createElement('div');
        top.id = 'cp-top-actions';
        top.innerHTML = `
            <span class="cp-keys" tabindex="0" aria-label="キー操作">?<span class="cp-keys-tip" role="tooltip"><span>Enter：次の欄・最後の欄で追加</span><span>Shift + Enter：問題文の改行</span><span>Ctrl / ⌘ + S：保存</span></span></span>
            <button type="button" id="cp-preview-btn" class="cp-preview-btn">再生</button>
            <button type="button" id="cp-rehearsal-btn" class="cp-preview-btn">リハーサル</button>`;
        if (header) header.appendChild(top);

        document.getElementById('cp-new-btn').onclick = () => { this.C().insertAt = null; this.newQuestion(); };
        document.getElementById('cp-ins').onclick = () => this.insertAfter();
        document.getElementById('cp-thumb').onclick = () => this.openBig();
        document.getElementById('cp-pick').onclick = () => window.App.SetSend && window.App.SetSend.toggle();
        document.getElementById('cp-send').onclick = () => window.App.SetSend && window.App.SetSend.openDest();
        document.getElementById('cp-pickdel').onclick = () => window.App.SetSend && window.App.SetSend.removePicked();
        document.querySelector('#cp-undo button').onclick = () => this.undoDelete();
        // まとめて貼り付け: 右の「この問題」の中の「まとめて貼り付け」を開く（見つけにくいので一覧の下にも入口）
        document.getElementById('cp-bulk-btn').onclick = () => this.openBulk();
        // 再生: 今の1問をその場で遊ぶ（trial.js）。リハーサル: 保存してセット全体を通す
        document.getElementById('cp-preview-btn').onclick = () => window.App.Trial && window.App.Trial.open();
        document.getElementById('cp-rehearsal-btn').onclick = () => this.rehearse();
        layout.querySelectorAll('[data-cp-panel]').forEach(btn => {
            btn.onclick = () => this.C().toggleInlinePanel(btn.dataset.cpPanel);
        });

        if (window.matchMedia) {
            const mq = window.matchMedia(this.MEDIA);
            const onChange = () => this.apply();
            if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
        }
        document.addEventListener('keydown', (e) => this.onKey(e));
        // 直している問題の「未完成」の印を、打つたびに合わせる（前は「直して完了」まで赤いままだった）
        let liveT = null;
        document.getElementById('creator-view')?.addEventListener('input', () => {
            clearTimeout(liveT);
            liveT = setTimeout(() => this.liveCheck(), 250);
            this.thumbSoon();
        });
        document.getElementById('creator-view')?.addEventListener('change', () => this.thumbSoon());
    },

    // 中央にプレビュー（#creator-editor-wrap）、右に設定パネル
    // （#creator-inline-edit-area）を移す／元に戻す
    move: function (toDesktop) {
        const editor = document.getElementById('creator-editor-wrap');
        const panel = document.getElementById('creator-inline-edit-area');
        const save = document.getElementById('creator-inline-save-btn');
        const home = document.getElementById('creator-edit-home-panel');
        const bulk = document.getElementById('creator-bulk-panel');
        if (!editor || !panel) return;
        if (!this._home) {
            this._home = {
                save: save ? { parent: save.parentNode, next: save.nextSibling } : null,
                home: home ? { parent: home.parentNode, next: home.nextSibling } : null,
                bulk: bulk ? { parent: bulk.parentNode, next: bulk.nextSibling } : null,
                editor: { parent: editor.parentNode, next: editor.nextSibling },
                panel: { parent: panel.parentNode, next: panel.nextSibling },
            };
        }
        if (toDesktop) {
            const cs = document.getElementById('cp-center-slot');
            const rs = document.getElementById('cp-right-slot');
            if (editor.parentNode !== cs) cs.appendChild(editor);
            if (panel.parentNode !== rs) rs.appendChild(panel);
            const top = document.getElementById('cp-top-actions');
            if (save && top && save.parentNode !== top) top.appendChild(save);
            const ex = document.getElementById('cp-extra');
            if (ex && home && home.parentNode !== ex) ex.appendChild(home);
            if (ex && bulk && bulk.parentNode !== ex) ex.appendChild(bulk);
        } else {
            const h = this._home;
            if (bulk && h.bulk && bulk.parentNode !== h.bulk.parent) h.bulk.parent.insertBefore(bulk, h.bulk.next);
            if (home && h.home && home.parentNode !== h.home.parent) h.home.parent.insertBefore(home, h.home.next);
            editor.classList.remove('cp-bulk-hide');
            if (save && save.parentNode !== h.save.parent) h.save.parent.insertBefore(save, h.save.next);
            if (editor.parentNode !== h.editor.parent) h.editor.parent.insertBefore(editor, h.editor.next);
            if (panel.parentNode !== h.panel.parent) h.panel.parent.insertBefore(panel, h.panel.next);
        }
    },

    apply: function () {
        const view = this.view();
        if (!view) return;
        this.ensureDom();
        const on = this.isDesktop();
        view.classList.toggle('cp-on', on);
        this.move(on);
        this.placeSlideTabs(on);
        if (!on) return;
        const C = this.C();
        // 左の列が問題一覧なので、右の「問題リスト」パネルは使わない
        // 右はデザインとルールだけ（問題ごとの設定は中央の下）
        // 右の列に移した後で描き直す（移す前に描いたデザインは、PCのたたみ方になっていない）
        // 初めはルール（形式を選んだら、まず遊び方を決める — 2026-12-24 持ち主の確認 16）
        C.toggleInlinePanel(['design', 'rules'].includes(C.activeInlinePanel) ? C.activeInlinePanel : 'rules');
        this.renderList();
        this.renderTabs();
        this.renderEditTitle();
        this.arrangeForm(); // 最初の描画は中央の枠ができる前なので、ここでも並べ直す
        this.thumbSoon();
    },

    // 中央の見え方: 問題を書く時（「問題」の場面・ルール）は書く欄だけ（cp-design なし）、
    //   デザインでタイトル・第○問・正解・結果の場面を選んだ時だけ、今までどおり16:9の枠（cp-design）
    syncMode: function () {
        const v = this.view();
        if (!v) return;
        const C = this.C();
        const isPc = this.isDesktop();
        const panel = C.activeInlinePanel;
        const design = isPc ? (panel === 'design' && !!C.previewSlide && C.previewSlide !== 'question') : panel === 'design';
        v.classList.toggle('cp-design', design);
        v.classList.toggle('cp-rules', isPc && panel === 'rules');
        // 書く画面（枠なし）と見え方（16:9）で文字の大きさの決め方が変わるので、切り替えたら当て直す
        if (v.classList.contains('cp-on') && v._cpDesign !== design) { v._cpDesign = design; setTimeout(() => { try { C.applyDesignToPreview(); } catch (e) { /* noop */ } }, 0); }
        this.thumbSoon();
    },

    // ---------------------------------------------------------
    // 右上の小さなモニター（本番と同じ描画 — CreatorMobile.renderStage）
    // ---------------------------------------------------------
    _thumbT: null,
    thumbSoon: function () {
        if (!this.isDesktop()) return;
        clearTimeout(this._thumbT);
        this._thumbT = setTimeout(() => this.renderThumb(), 200);
    },
    renderThumb: function () {
        const v = this.view();
        const M = window.App.CreatorMobile;
        if (!v || !v.classList.contains('cp-on') || v.classList.contains('hidden') || !M || !M.renderStage || !M.previewQuestion) return;
        let q = null;
        try { q = M.previewQuestion(); } catch (e) { q = null; }
        if (!q) return;
        const stage = document.getElementById('cp-thumb-stage');
        if (stage) M.renderStage(stage, q, 'question');
        if (this._bigOpen) { const big = document.getElementById('cp-big-stage'); if (big) M.renderStage(big, q, 'question'); }
    },

    // 押すと大きく: 画面の上に重ねる（下の並びは動かさない）。どこを押しても・Esc でも閉じる
    _bigOpen: false,
    openBig: function () {
        let ov = document.getElementById('cp-big');
        if (!ov) {
            ov = document.createElement('div');
            ov.id = 'cp-big';
            ov.className = 'hidden';
            ov.setAttribute('role', 'dialog');
            ov.setAttribute('aria-modal', 'true');
            ov.setAttribute('aria-label', 'モニター');
            ov.innerHTML = '<div id="cp-big-frame"><div id="cp-big-stage" class="cm-stage"></div></div><button type="button" id="cp-big-close" class="cp-big-close">閉じる</button>';
            ov.onclick = () => this.closeBig();
            document.body.appendChild(ov);
        }
        this._bigOpen = true;
        ov.classList.remove('hidden');
        this.renderThumb();
        document.getElementById('cp-big-close')?.focus({ preventScroll: true });
    },
    closeBig: function () {
        this._bigOpen = false;
        document.getElementById('cp-big')?.classList.add('hidden');
    },

    // 場面の切り替え（タイトル〜結果）: PCはプレビューの真上（Q1 の行の右。切り替えて変わるのはプレビュー
    //   なので — 2026-12-29 持ち主。12/14〜12/28 は右の「デザイン」の真下で、右の切り替えが4段に重なっていた）。
    //   スマホは元の場所（プレビューの上の帯）
    placeSlideTabs: function (on) {
        const tabs = document.getElementById('creator-preview-slide-tabs');
        if (!tabs) return;
        const dest = on ? document.getElementById('cp-center-head') : null;
        if (dest) { if (tabs.parentNode !== dest) dest.insertBefore(tabs, document.getElementById('cp-thumb')); return; }
        const bar = document.getElementById('creator-bezel-topbar');
        if (bar && tabs.parentNode !== bar) bar.appendChild(tabs);
    },

    // リハーサル: 保存してから、セット全体を本番と同じ部屋（TEST-…）で通す（host_core.js testItem）
    rehearse: async function () {
        const C = this.C();
        if (!C || !window.App.Dashboard) return;
        await C.save();
        const key = window.App.State.editingSetId;
        const showId = (window.App.State.currentShowId || sessionStorage.getItem('qs_show_id') || '').trim().replace(/[\.\$#\[\]\/]/g, '');
        if (!key || !showId) return;
        const snap = await window.db.ref(`saved_sets/${showId}/${key}`).once('value');
        const data = snap.val();
        if (!data) return;
        const D = window.App.Dashboard;
        D.itemCache = D.itemCache || {};
        D.itemCache[key] = Object.assign({ key: key }, data);
        D.testItem(key, 'set');
    },
    onOpen: function () { this.apply(); },

    // 中央の下の「問題ごとの設定」とまとめ作成を出す（まとめ作成の間は書く欄を隠す）
    showExtra: function () {
        if (!this.isDesktop()) return;
        const C = this.C();
        if (!C.editSubTab) C.editSubTab = 'home';
        document.getElementById('creator-options-extra')?.classList.remove('hidden');
        C.renderEditSubtabs();
        C.renderEditPanelBody();
    },
    syncBulk: function () {
        if (!this.isDesktop()) return;
        const bulk = this.C().editSubTab === 'bulk';
        document.getElementById('creator-editor-wrap')?.classList.toggle('cp-bulk-hide', bulk);
        document.getElementById('cp-center-head')?.classList.toggle('cp-bulk-hide', bulk);
    },

    renderTabs: function () {
        const C = this.C();
        document.querySelectorAll('#cp-right [data-cp-panel]').forEach(b => {
            b.classList.toggle('cp-tab-on', b.dataset.cpPanel === C.activeInlinePanel);
        });
        const scope = document.getElementById('cp-scope');
        if (scope) {
            const k = C.activeInlinePanel;
            // デザイン・ルールはセット全体なので何も書かない。問題ごとの時だけ、どの問題かを出す
            scope.textContent = (k === 'design' || k === 'rules') ? ''
                : (C.editingIndex === null ? '' : `Q${C.editingIndex + 1}`);
        }
    },

    renderEditTitle: function () {
        const C = this.C();
        const el = document.getElementById('cp-edit-title');
        if (!el) return;
        const qs = window.App.Data.createdQuestions || [];
        const at = typeof C.insertAt === 'number' ? C.insertAt : null;
        el.textContent = C.editingIndex !== null ? `Q${C.editingIndex + 1}` : `Q${at !== null ? at + 1 : qs.length + 1}`; // 等幅の番号だけ（前は「新しい問題（Q1）」「Q1 を編集」 2026-12-13）
        // ＋（この後ろに足す）は、問題を開いている時だけ。パネルの盤面は1セット1盤面なので出さない
        const board = !!(window.App.CreatorMobile && window.App.CreatorMobile.isBoardSet && window.App.CreatorMobile.isBoardSet());
        document.getElementById('cp-ins')?.classList.toggle('hidden', C.editingIndex === null || board);
    },

    openBulk: function () {
        const C = this.C();
        if (C._bulkTarget && !C._bulkTarget()) { window.App.Ui.showToast('この形式ではまとめ作成は使えません'); return; }
        if (!this.isDesktop() && C.activeInlinePanel !== 'edit') C.toggleInlinePanel('edit');
        document.getElementById('creator-edit-subtab-bulk-btn')?.click();
        setTimeout(() => document.getElementById('creator-bulk-input')?.focus(), 50);
    },

    // ---------------------------------------------------------
    // 左：問題一覧
    // ---------------------------------------------------------
    renderList: function () {
        const box = document.getElementById('cp-qlist');
        if (!box || !this.isDesktop()) return;
        const C = this.C();
        const qs = window.App.Data.createdQuestions || [];
        const sel = document.getElementById('creator-q-type');
        const labels = (window.App.CreatorMobile && window.App.CreatorMobile.TYPE_LABELS) || {};
        // 形式は上の帯のセット名の横に普通の文字で（前は一覧の上の金色の札で「・0問」まで出していた 2026-12-13）
        const FL = window.App.CreatorMobile && window.App.CreatorMobile.formatLabel ? window.App.CreatorMobile.formatLabel() : { name: labels[sel && sel.value] || '問題', count: `${qs.length}問` };
        const title = document.getElementById('creator-set-title');
        let fmt = document.getElementById('cp-format');
        if (!fmt && title) { fmt = document.createElement('span'); fmt.id = 'cp-format'; title.insertAdjacentElement('afterend', fmt); }
        if (fmt) {
            const PB = window.App.PanelBoard, conf = window.App.Data.currentConfig || {};
            const sub = FL.name === 'パネル' && PB ? (PB.board ? 'ヒントが表' : ({ '0': '問題が表', '1': 'ヒントが表', say: '答えを開ける' })[PB.formNow ? PB.formNow() : '0']) : '';
            fmt.textContent = sub ? `${FL.name} / ${sub}` : FL.group ? `${FL.group} / ${FL.sub}` : FL.name;
        }

        const check = window.App.QuizCheck;
        const bad = check ? check.incompleteIn(qs).length : 0;
        document.getElementById('cp-new-btn')?.classList.toggle('hidden', C.editingIndex === null);
        const warn = document.getElementById('cp-warn');
        if (warn) {
            warn.classList.toggle('hidden', !bad);
            warn.textContent = bad ? `未完成の問題が${bad}問あります（このままでは出題できません）` : '';
        }

        if (!qs.length) {
            // 空のセット: 一言だけ
            const board = !!(window.App.CreatorMobile && window.App.CreatorMobile.isBoardSet && window.App.CreatorMobile.isBoardSet());
            box.innerHTML = `<div class="cp-empty"><button type="button" class="cp-empty-add">${board ? '＋ 盤面を作る' : '＋ 問題を追加'}</button></div>`;
            box.querySelector('.cp-empty-add').onclick = () => {
                if (C.editingIndex !== null) this.newQuestion();
                setTimeout(() => (document.querySelector('#pbq-board .pbq-item.pbg-sel .pbq-q') || document.getElementById('question-text'))?.focus(), 0);
            };
        } else {
            box.innerHTML = qs.map((q, i) => {
                const missing = check ? check.missing(q) : [];
                const on = C.editingIndex === i;
                return `
                    <div class="cp-qrow${on ? ' cp-on-row' : ''}${missing.length ? ' cm-bad' : ''}" data-idx="${i}" title="${this.esc(q.q)}">
                        <span class="cm-handle" aria-label="ドラッグで並べ替え">⋮⋮</span>
                        <span class="cp-qnum">Q${i + 1}</span>
                        <span class="cp-qtext">${this.rowBody(q, missing)}</span>
                        <button type="button" class="cm-qdel" data-idx="${i}" aria-label="Q${i + 1}を削除">×</button>
                    </div>`;
            }).join('');
            box.querySelectorAll('.cp-qrow').forEach(row => {
                row.onclick = (e) => {
                    if (e.target.closest('.cm-qdel') || e.target.closest('.cm-handle')) return;
                    this.openQuestion(parseInt(row.dataset.idx, 10));
                };
            });
            box.querySelectorAll('.cm-qdel').forEach(btn => {
                btn.onclick = (e) => { e.stopPropagation(); this.remove(parseInt(btn.dataset.idx, 10)); };
            });
        }

        if (window.Sortable && !box._cpSortable) {
            box._cpSortable = window.Sortable.create(box, {
                handle: '.cm-handle', animation: 150, draggable: '.cp-qrow',
                onEnd: (evt) => {
                    if (evt.oldIndex === evt.newIndex) return;
                    const arr = window.App.Data.createdQuestions;
                    const editing = C.editingIndex !== null ? arr[C.editingIndex] : null;
                    const [moved] = arr.splice(evt.oldIndex, 1);
                    arr.splice(evt.newIndex, 0, moved);
                    if (editing) C.editingIndex = arr.indexOf(editing);
                    C.renderList();
                },
            });
        }
        if (window.App.SetSend) window.App.SetSend.decoratePc(box);
        this.renderEditTitle();
        this.renderTabs();
    },

    // 一覧の1行: 問題文（2行まで）と正解の札（スマホのカードと同じ）
    rowBody: function (q, missing) {
        const S = window.App.CreatorScript;
        let tags = [];
        try { tags = S && S.tagsOf ? S.tagsOf(q).filter(x => String(x.s ?? '').trim()) : []; } catch (e) { tags = []; }
        const MAX = 4;
        // カードはドボンの札を先頭に赤で、連想は正解をヒントと分けて先頭に（2026-12-24 確認 24・28）
        const dobon = q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi');
        const assoc = /^assoc/.test(q.type || '');
        if (dobon) tags = tags.filter(x => x.on).map(x => ({ ...x, ng: true })).concat(tags.filter(x => !x.on).map(x => ({ ...x, on: false })));
        const cls = (x) => x.ng ? ' ng' : x.on ? (assoc ? ' ans' : '') : ' alt';
        const tagHtml = missing.length ? `<small class="cp-qmiss">未完成：${this.esc(missing.join('・'))}</small>`
            : (tags.length ? `<span class="cp-qtags">${tags.slice(0, MAX).map(x => `<span class="cp-qtag${cls(x)}">${this.esc(x.s)}</span>`).join('')}${tags.length > MAX ? `<span class="cp-qmore">+${tags.length - MAX}</span>` : ''}</span>` : '');
        return `${q.title ? `<span class="cp-qtitle">${this.esc(q.title)}</span>` : ''}<span class="cp-qq">${this.esc(q.q || '（問題文なし）')}</span>${tagHtml}`;
    },

    // 削除は確かめずにすぐ消し、「元に戻す」を出す（スマホと同じ）
    remove: function (i) { this.removeMany([i]); },
    // まとめて消す（選ぶ → 削除 も）。元に戻すで全部戻る
    removeMany: function (idxs) {
        const C = this.C();
        const qs = window.App.Data.createdQuestions;
        const list = [...new Set(idxs)].filter(i => i >= 0 && i < qs.length).sort((a, b) => b - a);
        if (!list.length) return;
        const items = list.map(i => ({ i, q: qs.splice(i, 1)[0] })).reverse();
        this._undo = { items };
        if (C.editingIndex !== null) {
            if (list.includes(C.editingIndex)) C.resetForm();
            else C.editingIndex -= list.filter(i => i < C.editingIndex).length;
        }
        C.renderList();
        if (!qs.length) {
            const sel = document.getElementById('creator-q-type');
            if (sel) { sel.disabled = false; C.renderForm(sel.value); }
            document.getElementById('creator-type-locked-msg')?.classList.add('hidden');
        }
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
        const t = String(items[0].q.q || '');
        this.showUndo(items.length > 1 ? `${items.length}問を削除` : `Q${items[0].i + 1}「${t.slice(0, 7)}${t.length > 7 ? '…' : ''}」を削除`);
    },
    // 元に戻すの帯: 一覧の下の端に重ねて出す（一覧を縮めない）。4秒で消え、ほかの所を押す・打つとすぐ消える（2026-12-29 持ち主）
    showUndo: function (text) {
        const u = document.getElementById('cp-undo');
        if (!u) return;
        u.querySelector('span').textContent = text;
        const left = document.getElementById('cp-left'), list = document.getElementById('cp-qlist');
        if (left && list) u.style.bottom = Math.max(8, left.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom + 8) + 'px';
        u.classList.remove('hidden');
        clearTimeout(this._undoT);
        this._undoT = setTimeout(() => this.hideUndo(), 4000);
        if (!this._undoWired) {
            this._undoWired = true;
            const off = (e) => { if (!(e.target && e.target.closest && e.target.closest('#cp-undo'))) this.hideUndo(); };
            document.addEventListener('click', off, true);
            document.addEventListener('keydown', off, true);
        }
    },
    hideUndo: function () {
        clearTimeout(this._undoT);
        document.getElementById('cp-undo')?.classList.add('hidden');
    },

    undoDelete: function () {
        if (!this._undo) return;
        const C = this.C();
        const qs = window.App.Data.createdQuestions;
        (this._undo.items || []).forEach(({ i, q }) => {
            qs.splice(Math.min(i, qs.length), 0, q);
            if (C.editingIndex !== null && C.editingIndex >= i) C.editingIndex++;
        });
        this._undo = null;
        this.hideUndo();
        C.renderList();
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
    },

    // 書きかけの新しい問題があれば、移る前に追加するか確認する。
    // 戻り値 false なら移動を中止（入力不足でアラートが出た時）。
    settleDraft: async function () {
        const C = this.C();
        const qs = window.App.Data.createdQuestions;
        if (C.editingIndex !== null) return true; // 既存の問題は C.edit() が自動で反映する
        if (!C.hasDraftQ()) return true; // 画像だけの問題も書きかけに数える
        // 問いは短く（括弧の説明はやめた 2026-12-24 確認 30）。追加しないと書きかけは消える
        if (!(await window.App.Dialog.confirm('書きかけの問題', { ok: '追加して移動', cancel: '消して移動' }))) return true;
        const before = qs.length;
        C.add();
        return qs.length > before;
    },

    openQuestion: async function (index) {
        const C = this.C();
        if (C.editingIndex === index) return;
        if (!(await this.settleDraft())) return;
        C.edit(index);
        this.renderList();
    },

    // ＋: 開いている問題を直し終えて、そのすぐ後ろに新しい問題を書く（続けて足すと、その場所に続けて入る）
    insertAfter: function () {
        const C = this.C();
        const i = C.editingIndex;
        if (i === null || i === undefined) return;
        C.update();
        if (C.editingIndex !== null) return; // 足りない所がある
        if (C.previewSlide !== 'question') C.setPreviewSlide('question');
        C.insertAt = i + 1;
        this.renderList();
        this.renderEditTitle();
        setTimeout(() => document.getElementById('question-text')?.focus(), 30);
    },

    newQuestion: async function () {
        const C = this.C();
        if (C.editingIndex !== null) {
            C.update();
            if (C.editingIndex !== null) return; // 入力不足
        } else if (!(await this.settleDraft())) {
            return;
        }
        if (C.previewSlide !== 'question') C.setPreviewSlide('question');
        C.resetForm();
        this.renderList();
        setTimeout(() => document.getElementById('question-text')?.focus(), 30);
    },

    liveCheck: function () {
        const C = this.C();
        const check = window.App.QuizCheck;
        if (!check || C.editingIndex === null || !C._readFormDataForPreview) return;
        const qs = window.App.Data.createdQuestions || [];
        const cur = qs[C.editingIndex];
        if (!cur) return;
        let draft;
        try { draft = Object.assign({}, cur, C._readFormDataForPreview()); } catch (e) { return; }
        const missing = check.missing(draft);
        // 一覧の上の「未完成の問題が◯問」も、直している問題は入力中の中身で数え直す（赤い印と食い違わないように）
        const warn = document.getElementById('cp-warn');
        if (warn) {
            const bad = qs.filter((q, i) => (i === C.editingIndex ? missing : check.missing(q)).length > 0).length;
            warn.classList.toggle('hidden', !bad);
            warn.textContent = bad ? `未完成の問題が${bad}問あります（このままでは出題できません）` : '';
        }
        const row = document.querySelector(`#cp-qlist .cp-qrow[data-idx="${C.editingIndex}"]`);
        if (!row) return;
        row.classList.toggle('cm-bad', missing.length > 0);
        const t = row.querySelector('.cp-qtext');
        if (t) t.innerHTML = this.rowBody(draft, missing);
    },

    // ---------------------------------------------------------
    // キーボード操作
    // ---------------------------------------------------------
    onKey: function (e) {
        const view = this.view();
        if (!view || view.classList.contains('hidden') || !this.isDesktop()) return;
        if (e.key === 'Escape' && this._bigOpen) { e.preventDefault(); this.closeBig(); return; }
        if (!(e.ctrlKey || e.metaKey)) return;
        const C = this.C();
        if (e.key === 'Enter') {
            e.preventDefault();
            if (C.editingIndex !== null) C.updateAndNext(); else C.add();
            setTimeout(() => document.getElementById('question-text')?.focus(), 30);
        } else if (e.key === 's' || e.key === 'S') {
            e.preventDefault();
            if (window.App.CreatorMobile && window.App.CreatorMobile.finish) window.App.CreatorMobile.finish(); else C.save();
        }
    },
};

/* App.Creator への差し込み */
(function hookCreatorDesktop() {
    const C = window.App.Creator;
    if (!C) return;
    const after = (name, fn) => {
        const orig = C[name];
        if (typeof orig !== 'function') return;
        C[name] = function () {
            const r = orig.apply(this, arguments);
            try { fn.apply(this, arguments); } catch (e) { console.warn('creator_desktop hook', name, e); }
            return r;
        };
    };
    after('initWithType', function () { App.CreatorDesktop.onOpen(); });
    after('loadSet', function () { App.CreatorDesktop.onOpen(); });
    after('renderList', function () { App.CreatorDesktop.renderList(); });
    after('edit', function () { App.CreatorDesktop.renderEditTitle(); App.CreatorDesktop.renderTabs(); });
    after('resetForm', function () { App.CreatorDesktop.renderEditTitle(); App.CreatorDesktop.renderTabs(); });
    // PC: 右は「デザイン」「ルール」だけ。前の「問題」タブを開く呼び出しは、今のタブのままにする
    const origToggle = C.toggleInlinePanel;
    C.toggleInlinePanel = function (key) {
        if (key === 'edit' && App.CreatorDesktop.isDesktop()) {
            key = ['design', 'rules'].includes(this.activeInlinePanel) ? this.activeInlinePanel : 'rules';
        }
        return origToggle.call(this, key);
    };
    after('renderEditPanelBody', function () { App.CreatorDesktop.syncBulk(); });
    after('toggleInlinePanel', function () {
        App.CreatorDesktop.renderTabs();
        App.CreatorDesktop.showExtra();
        const isPc = App.CreatorDesktop.isDesktop();
        // ルールの時は場面の切り替えを出さないので、中央は「問題」の画面に戻す
        if (isPc && this.activeInlinePanel !== 'design' && this.previewSlide && this.previewSlide !== 'question') this.setPreviewSlide('question');
        // 中央の見え方（書く欄だけ／16:9の枠）— 場面を変えた時も setPreviewSlide の後で合わせる
        App.CreatorDesktop.syncMode();
        // 場面の切り替えはデザインの時だけ（ルールには出さない）。元の display が書き込みなので、ここで切り替える
        const st = document.getElementById('creator-preview-slide-tabs');
        if (st) st.style.display = (isPc && this.activeInlinePanel === 'rules') ? 'none' : 'flex';
        // デザインの選択枠（金の線）は16:9の枠の時だけ。問題を書く時に出ると枠が二重に見えた
        try { C.highlightSelectedObject(); } catch (e) { /* noop */ }
    });
    after('setPreviewSlide', function () {
        App.CreatorDesktop.syncMode();
        try { C.highlightSelectedObject(); } catch (e) { /* noop */ }
    });
    after('applyDesignToPreview', function () { App.CreatorDesktop.thumbSoon(); });
    after('edit', function () { App.CreatorDesktop.thumbSoon(); });
    after('resetForm', function () { App.CreatorDesktop.thumbSoon(); });
    // 入力欄を作り直した直後は文字サイズ（小/中/大）が未反映で小さいまま
    // だったので、作り直すたびにデザインを当て直す（PC・スマホ共通）
    after('renderForm', function () { setTimeout(() => { try { C.applyDesignToPreview(); } catch (e) { /* noop */ } }, 0); });
    after('renderForm', function () { try { App.CreatorDesktop.arrangeForm(); } catch (e) { console.warn(e); } });
})();
