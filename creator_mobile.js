/* =========================================================
 * creator_mobile.js — スマホ版の問題作成
 *
 * スマホ（767px以下・App.Device）だけ、問題作成を次の流れに切り替える。
 *   ① 問題一覧 … 問題カードの一覧（並べ替え・追加・削除）。
 *                 セット全体の設定（見た目・ルール）はここから開く
 *   ② 問題編集 … 1問の入力に集中。下に「見る」「次の問題へ」を固定
 *   ③ モニターで確認 … 本番と同じ描画（viewer.js）で16:9を全画面表示
 *
 * PC幅の時は何もしない（従来の作成画面のまま）。データは従来どおり
 * App.Data.createdQuestions / currentDesign / currentConfig をそのまま
 * 使い、追加・更新・保存も App.Creator の関数を呼ぶだけ。
 * =======================================================*/

window.App = window.App || {};

App.CreatorMobile = {
    MEDIA: '(max-width: 767px)', // App.Device.PHONE と同じ
    screen: 'list',     // 'list' | 'edit'
    _sheet: null,       // 開いている下からのパネル（'design' | 'rules' | 'bulk'）
    _moved: null,       // パネルに移したDOM（閉じる時に元の場所へ戻す）
    _previewStep: 'question',

    TYPE_LABELS: {
        free: '一問一答', assoc_group: '連想', choice: '択一', sort: '並べ替え',
        multi_group: '多答', dobon: 'ダウト', num_group: '数字予想',
    },

    // 作っている形式の名前と中身の量（左上・一覧の札）。形式の選び方の札（creator-q-type）だけでは
    //   パネル・陣取り・ダウトが分からず「多答」「一問一答」と出ていたので、セットの中身から決める
    formatLabel: function () {
        const qs = window.App.Data.createdQuestions || [];
        const conf = window.App.Data.currentConfig || {};
        const C = window.App.Creator || {};
        const sel = document.getElementById('creator-q-type');
        const PB = window.App.PanelBoard, T = window.App.Territory;
        if (PB && (PB.board || qs.some(q => PB.isBoard && PB.isBoard(q)))) {
            const n = qs.reduce((a, q) => a + ((PB.isBoard && PB.isBoard(q) && q.panels) ? q.panels.length : 0), 0);
            return { name: 'パネル', count: `パネル${n}枚` };
        }
        if (PB && PB.panelSet && PB.panelSet()) return { name: 'パネル', count: `${qs.length}問` };
        if (T && T.isOn && T.isOn(conf)) return { name: '陣取りパネル', count: `${qs.length}マス` };
        let info = {};
        try { info = (window.App.Config && window.App.Config.deriveTypeInfo) ? window.App.Config.deriveTypeInfo(qs) : {}; } catch (e) { info = {}; }
        // カード（ダウト／数字を足す）— name は中の判定に使うので前のまま、見せる名前は group / sub
        if ((sel && sel.value === 'dobon') || info.isDobon) return { name: 'ダウト', group: 'カード', sub: 'ダウト', count: `${qs.length}問` };
        const t = C.currentType || (qs[0] && qs[0].type) || (sel && sel.value) || '';
        if (conf.nearPin && /^free/.test(t)) return { name: '数字予想', count: `${qs.length}問` };
        if (conf.slideshow) return { name: 'スライドショー', count: `${qs.length}問` };
        if (/numgame|num_group/.test(t)) return { name: '数字予想', group: 'カード', sub: 'カウントアップ', count: `${qs.length}問` };
        const name = /^free/.test(t) ? '一問一答' : /^assoc/.test(t) ? '連想' : /^choice/.test(t) ? '択一' : t === 'sort' ? (C.rankPick || qs.some(q => q && q.rp) ? '予想' : '並べ替え')
            : /^(multi|ranking)/.test(t) ? '多答' : /numgame|num_group/.test(t) ? '数字予想' : (this.TYPE_LABELS[sel && sel.value] || '問題');
        return { name, count: `${qs.length}問` };
    },

    isMobile: function () {
        return !!(window.matchMedia && window.matchMedia(this.MEDIA).matches);
    },

    view: function () { return document.getElementById('creator-view'); },
    C: function () { return window.App.Creator; },

    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    // ---------------------------------------------------------
    // 画面の土台（最初に1回だけ作る）
    // ---------------------------------------------------------
    ensureDom: function () {
        const view = this.view();
        if (!view || document.getElementById('cm-list-screen')) return;
        const wrap = document.getElementById('creator-editor-wrap');

        // ① 問題一覧
        const list = document.createElement('div');
        list.id = 'cm-list-screen';
        list.innerHTML = `
            <div class="cm-list-meta"><span id="cm-type-chip" class="cm-chip"></span><span id="cm-count"></span></div>
            <div id="cm-warn" class="cm-warn hidden"></div>
            <!-- 問題を足す・直すのが一番多いので、問題一覧を上に。セットの設定はその下（下のバーのデザイン・ルールからも開ける） -->
            <div class="cm-section-head">問題一覧</div>
            <div id="cm-qcards"></div>
            <div class="cm-add-row">
                <button type="button" id="cm-add-btn" class="cm-add-card">＋ 問題作成</button>
                <button type="button" id="cm-bulk-btn" class="cm-ghost-btn">まとめ作成</button>
            </div>
            <div class="cm-section-head cm-set-head">セットの設定<span>タップで変更</span></div>
            <div id="cm-settings"></div>
            <!-- 下の帯は一問一答の一覧と同じ: 問題作成（盤面を作る）・保存／まとめ作成。プレビュー・ルール・デザインは右下の丸いボタン -->
            <div id="cm-list-bar" class="cm-bottom-bar cs-newbar">
                <div class="cs-fabs">
                    <div class="cs-dial">
                        <button type="button" class="cs-fab" data-cm-sheet="design"><span>デザイン</span><i>${window.App.Icons.svg('palette')}</i></button>
                        <button type="button" class="cs-fab" data-cm-sheet="rules"><span>ルール</span><i>${window.App.Icons.svg('sliders')}</i></button>
                        <button type="button" class="cs-fab cs-look" id="cm-preview-list-btn"><span>再生</span><i>${window.App.Icons.svg('monitor')}</i></button>
                        <button type="button" class="cs-fab cs-look" id="cm-rehearsal-list-btn"><span>リハーサル</span><i>${window.App.Icons.svg('flask')}</i></button>
                    </div>
                    <button type="button" class="cs-dialbtn" id="cm-dialbtn" aria-label="再生・リハーサル・ルール・デザイン" aria-expanded="false"><b class="cs-dial-o">${window.App.Icons.svg('dots')}</b><b class="cs-dial-x">${window.App.Icons.svg('wrong')}</b></button>
                </div>
                <button type="button" id="cm-bar-new" class="cs-new">問題作成</button>
                <button type="button" id="cm-save-btn" class="cs-barsave">${window.App.Icons.svg('save', 18)}<span>保存</span></button>
                <button type="button" id="cm-bar-paste" class="cs-barpaste">まとめ作成</button>
                <button type="button" id="cm-bar-merge" class="cs-barpaste cs-barmerge">他セットから追加</button>
            </div>
        `;
        view.insertBefore(list, wrap);

        // ② 問題編集の見出し（← 一覧 / 何問目 / 詳細）
        const head = document.createElement('div');
        head.id = 'cm-edit-head';
        head.innerHTML = `
            <button type="button" id="cm-back-btn" class="cm-ghost-btn qc-back">問題一覧</button>
            <button type="button" id="cm-head-name" class="cm-head-name" aria-label="セット名を変える"><b></b><span id="cm-edit-title"></span></button>
            <b id="cm-head-no" class="cm-head-no"></b>
            <button type="button" class="cm-ins cs-ins" aria-label="この後ろに追加">${window.App.Icons.svg('plus')}</button>
            <button type="button" class="cm-mv" data-d="-1">上へ</button>
            <button type="button" class="cm-mv" data-d="1">下へ</button>
            <button type="button" id="cm-head-rules" class="cm-head-ic" aria-label="ルール・デザイン">${window.App.Icons.svg('sliders')}</button>
            <button type="button" id="cm-head-preview" class="cm-head-ic" aria-label="再生">${window.App.Icons.svg('monitor')}</button>
        `;
        view.insertBefore(head, wrap);
        // 上は1行に: 戻る・セット名（その下に何問目）・ルール・プレビュー（セット全体と問題の2段に分かれていた）
        const setTitle = document.getElementById('creator-set-title');
        const syncName = () => {
            const t = (setTitle && setTitle.textContent || '').trim();
            const b = head.querySelector('#cm-head-name b');
            b.textContent = t && t !== 'セット名を入力' && t !== '問題作成' ? t : 'セット名';
            b.classList.toggle('empty', b.textContent === 'セット名');
        };
        syncName();
        if (setTitle) new MutationObserver(syncName).observe(setTitle, { childList: true, characterData: true, subtree: true });
        head.querySelector('#cm-head-name').onclick = () => setTitle && setTitle.click();
        head.querySelector('#cm-head-rules').onclick = () => this.openSheet('menu');
        // 見る物は「再生」（今の1問を本番と同じ3画面で遊ぶ）と「リハーサル」（セットの通し）の2つ（2026-12-22）
        head.querySelector('#cm-head-preview').onclick = () => window.App.Trial && window.App.Trial.open();
        head.querySelector('.cm-ins').onclick = () => this.insertAfter();
        head.querySelectorAll('.cm-mv').forEach(b => {
            b.addEventListener('mousedown', (e) => e.preventDefault()); // 押しても入力欄から外さない（キーボードを閉じない）
            b.addEventListener('touchend', (e) => { e.preventDefault(); this.move(+b.dataset.d); });
            b.onclick = () => this.move(+b.dataset.d);
        });

        // 「まとめて貼り付け」は一覧の画面だけ（入力画面には出さない — 持ち主と決めた 2026-12-09）

        const editBar = document.createElement('div');
        editBar.id = 'cm-edit-bar';
        editBar.className = 'cm-bottom-bar';
        editBar.innerHTML = `
            <button type="button" id="cm-done-btn" class="cm-bar-btn cm-done">保存</button>
            <button type="button" id="cm-next-btn" class="cm-bar-btn cm-primary">次の問題へ</button>
        `;
        view.appendChild(editBar);

        // 下から出るパネル
        const sheet = document.createElement('div');
        sheet.id = 'cm-sheet';
        sheet.className = 'hidden';
        sheet.innerHTML = `
            <div class="cm-sheet-backdrop" data-cm-close></div>
            <div class="cm-sheet-panel" role="dialog" aria-modal="true">
                <div class="cm-sheet-head">
                    <span id="cm-sheet-title"></span>
                    <button type="button" class="cm-ghost-btn" data-cm-close>閉じる</button>
                </div>
                <div id="cm-sheet-stage-wrap" class="hidden"><div id="cm-sheet-stage" class="cm-stage"></div></div>
                <div id="cm-sheet-body"></div>
            </div>
        `;
        document.body.appendChild(sheet);

        // ③ モニターで確認（全画面）
        const pv = document.createElement('div');
        pv.id = 'cm-preview';
        pv.className = 'hidden';
        pv.innerHTML = `
            <div id="cm-preview-frame"><div id="cm-preview-stage" class="cm-stage"></div></div>
            <div id="cm-preview-rot"></div>
            <div class="cm-preview-bar">
                <button type="button" class="cm-pill" data-cm-step="bridge">ブリッジ</button>
                <button type="button" class="cm-pill" data-cm-step="question">問題</button>
                <button type="button" class="cm-pill" data-cm-step="answer">正解</button>
                <button type="button" class="cm-pill cm-try" id="cm-preview-try">お試し</button>
                <button type="button" class="cm-pill" id="cm-preview-close">閉じる</button>
            </div>
        `;
        document.body.appendChild(pv);

        this.wire();
    },

    wire: function () {
        const C = () => this.C();
        document.getElementById('cm-add-btn').onclick = () => this.showEdit(null);
        document.getElementById('cm-bulk-btn').onclick = () => this.openSheet('bulk');
        
        document.getElementById('cm-save-btn').onclick = () => C().save();
        document.getElementById('cm-back-btn').onclick = () => this.backToList();
        // 択一・並べ替え・多答・連想: 右へスワイプで一覧へ（‹ と同じ）
        if (window.App.SwipeBack) {
            const view = this.view();
            window.App.SwipeBack.attach(view, {
                // 右のモード（ランキングモードなど）の時の右スワイプは、左のモードへ（mode_tabs.js）
                can: () => this.screen === 'edit' && this.listType() && !document.body.classList.contains('cm-noscroll')
                    && !(window.App.ModeTabs && window.App.ModeTabs.takesRightSwipe())
                    && document.getElementById('cm-sheet')?.classList.contains('hidden') !== false,
                target: () => view,
                start: () => {
                    this._swipeGhost = this.listGhost(this._listY || 0);
                    view.classList.add('cm-drag');
                    this.pinBars(true);
                },
                back: (x) => { this._swipeX = x; this.backToList(); this.endSwipe(); },
                cancel: () => this.endSwipe(true)
            });
        }
        document.getElementById('cm-next-btn').onclick = () => this.next();
        document.getElementById('cm-done-btn').onclick = () => this.finish();
        // セットの設定の入口は、入力画面の上の札（ルール・デザイン）にまとめた（play_style.js updateChip）
        document.getElementById('cm-preview-list-btn').onclick = () => { dial(false); if (window.App.Trial) window.App.Trial.open(); };
        document.getElementById('cm-rehearsal-list-btn').onclick = () => { dial(false); if (window.App.CreatorDesktop) window.App.CreatorDesktop.rehearse(); };
        // 丸いボタン（一問一答の一覧と同じ）: 押すと3つが開く。どれかを押すと閉じる
        const listBar = document.getElementById('cm-list-bar');
        const dial = (on) => { listBar.classList.toggle('cs-dial-on', on); document.getElementById('cm-dialbtn').setAttribute('aria-expanded', on ? 'true' : 'false'); };
        document.getElementById('cm-dialbtn').onclick = (e) => { e.stopPropagation(); dial(!listBar.classList.contains('cs-dial-on')); };
        listBar.querySelectorAll('[data-cm-sheet]').forEach(b => b.addEventListener('click', () => dial(false)));
        document.getElementById('cm-bar-new').onclick = () => document.getElementById('cm-add-btn')?.click();
        document.getElementById('cm-bar-paste').onclick = () => document.getElementById('cm-bulk-btn')?.click();
        document.getElementById('cm-bar-merge').onclick = () => window.App.SetMerge && window.App.SetMerge.open();
        document.getElementById('cm-preview-close').onclick = () => this.closePreview();
        // お試し — この1問をその場で遊ぶ（trial.js）
        document.getElementById('cm-preview-try').onclick = () => { this.closePreview(); if (window.App.Trial) window.App.Trial.open(); };
        document.querySelectorAll('[data-cm-sheet]').forEach(b => { b.onclick = () => this.openSheet(b.dataset.cmSheet); });
        document.querySelectorAll('#cm-sheet [data-cm-close]').forEach(b => { b.onclick = () => this.dismissSheet(); });
        this.sheetSwipe();
        document.querySelectorAll('#cm-preview [data-cm-step]').forEach(b => {
            b.onclick = () => { this._previewStep = b.dataset.cmStep; this.renderPreview(); };
        });
        window.addEventListener('resize', () => this.fitPreview());
        if (window.matchMedia) {
            const mq = window.matchMedia(this.MEDIA);
            const onChange = () => this.apply();
            if (mq.addEventListener) mq.addEventListener('change', onChange); else if (mq.addListener) mq.addListener(onChange);
        }
    },

    // ---------------------------------------------------------
    // 表示の切り替え
    // ---------------------------------------------------------
    apply: function () {
        const view = this.view();
        if (!view) return;
        this.ensureDom();
        const on = this.isMobile();
        const changed = view.classList.contains('cm-on') !== on;
        view.classList.toggle('cm-on', on);
        view.classList.toggle('cm-list', on && this.screen === 'list');
        view.classList.toggle('cm-edit', on && this.screen === 'edit');
        document.body.classList.toggle('cm-creator-active', on && !view.classList.contains('hidden'));
        if (!on) { this.closeSheet(); this.closePreview(); }
        if (on && this.screen === 'list') this.renderList();
        if (on && this.screen === 'edit') this.renderEditHead();
        // スマホ ⇔ PC で入力欄の見た目（見やすさ優先／本番どおり）を切り替える
        if (changed && !on) App.CreatorInput.arrangeListControls(false);
        if (changed && window.App.Creator && !view.classList.contains('hidden')) {
            try { window.App.Creator.applyDesignToPreview(); } catch (e) { /* noop */ }
        }
    },

    // パネルの盤面を書いているか（ジャンル選択モード・陣取りモード）— 下のボタンは「盤面を保存」
    panelBoardEdit: function () {
        const PB = window.App.PanelBoard;
        return !!(PB && (PB.board || (PB.numbered && PB.active)));
    },

    // パネルのセット（1セット1盤面）か
    isBoardSet: function () {
        const PB = window.App.PanelBoard;
        if (!PB) return false;
        return PB.board || (window.App.Data.createdQuestions || []).some(q => PB.isBoard(q));
    },

    // 作成画面を開いた時（新規・保存済みセットの読み込み）
    onOpen: function (opts = {}) {
        this.ensureDom();
        const qs = window.App.Data.createdQuestions || [];
        // 新しいセットはすぐ1問目を書き始められるように編集画面から
        const S = window.App.CreatorScript;
        const listType = !!(S && S.listType && S.listType());
        this.screen = (opts.fresh && qs.length === 0 && !listType) ? 'edit' : 'list';
        // 形式選択からそのまま入力画面に来た時は、左上の戻るボタンで形式選択に戻れるように
        this._fromSelect = this.screen === 'edit';
        this.apply();
    },

    showList: function () {
        document.getElementById('cm-saved-note')?.remove();
        if (this.C()) this.C().insertAt = null; // 一覧に戻ったら、途中に足すのは終わり
        this.screen = 'list';
        this._fromSelect = false; // 一覧を見たら、入力画面の「戻る」は一覧へ
        this.apply();
        window.scrollTo(0, 0);
    },

    showEdit: function (index) {
        const C = this.C();
        if (index === null || index === undefined) {
            if (C.previewSlide !== 'question') C.setPreviewSlide('question');
            C.resetForm();
            // パネルの盤面がまだ無いセットは、盤面の入力から
            if (this.isBoardSet() && window.App.PanelBoard) window.App.PanelBoard.startBoardSet(C);
        } else {
            C.edit(index);
        }
        this.screen = 'edit';
        this.apply();
        if (window.App.ItemImage) window.App.ItemImage.decorateAll(); // 行の「…」は入力画面になってから付ける
        window.scrollTo(0, 0);
        if (index === null || index === undefined) this.focusQuestion();
    },

    focusQuestion: function () {
        setTimeout(() => document.getElementById('question-text')?.focus(), 50);
    },

    renderEditHead: function () {
        const C = this.C();
        if (C.editingIndex !== null) document.getElementById('cm-saved-note')?.remove();
        const el = document.getElementById('cm-edit-title');
        const qs = window.App.Data.createdQuestions || [];
        const nextBtn = document.getElementById('cm-next-btn');
        // 左上のボタン — 押すと戻る先をそのまま書く（「戻る」は来た画面に戻る時だけ）
        const back = document.getElementById('cm-back-btn');
        if (back) back.textContent = (!this._fromSelect || qs.length) ? '問題一覧' : '形式選択'; // 呼び名は「◯◯へ戻る」にそろえる
        const board = this.panelBoardEdit();
        document.getElementById('cm-edit-bulk')?.classList.toggle('hidden', C.editingIndex !== null || board);
        const doneBtn = document.getElementById('cm-done-btn');
        if (doneBtn) {
            doneBtn.classList.toggle('hidden', board || this.listType()); // 択一などは下の「完了」だけ（保存は一覧で）
            doneBtn.textContent = '保存'; // 一覧の画面・PCと同じ呼び名（書いている問題も入れて保存する）
        }
        // 上の行は、どの形式も一問一答と同じ「‹・何問目（盤面）・プレビュー」（陣取り・パネルも。セット名とルールは一覧で）
        const lt = this.listType();
        const view = document.getElementById('creator-view');
        view?.classList.toggle('cm-lt', lt && !board);
        view?.classList.toggle('cm-hq', true);
        view?.classList.toggle('cm-plain', this.plainForm());
        const no = document.getElementById('cm-head-no');
        if (board) {
            if (el) el.textContent = 'パネルの盤面';
            if (no) no.textContent = '盤面';
            document.querySelectorAll('#cm-edit-head .cm-mv, #cm-edit-head .cm-ins').forEach(b => b.classList.add('hidden'));
            if (nextBtn) nextBtn.textContent = '盤面を保存';
            return;
        }
        const insAt = typeof C.insertAt === 'number' ? C.insertAt : null;
        if (no) no.textContent = `Q${C.editingIndex !== null ? C.editingIndex + 1 : (insAt !== null ? insAt + 1 : qs.length + 1)}`;
        document.querySelector('#cm-edit-head .cm-ins')?.classList.toggle('hidden', !lt || C.editingIndex === null);
        document.querySelectorAll('#cm-edit-head .cm-mv').forEach(b => {
            const to = C.editingIndex === null ? -1 : C.editingIndex + (+b.dataset.d);
            b.classList.toggle('hidden', !lt || C.editingIndex === null); // 新しい問題には、上へ・下へは無い
            b.disabled = to < 0 || to >= qs.length;
        });
        if (lt) {
            // PCと同じ呼び名: 新しい問題は「追加して次へ」（続けて書く）、直す時は「完了」（一覧へ戻る）
            if (back) back.textContent = '問題一覧';
            if (doneBtn) doneBtn.textContent = '保存';
            if (nextBtn) nextBtn.textContent = C.editingIndex === null ? '追加して次へ' : '完了'; // PCと同じ呼び名
        } else {
            // 陣取りなど: 一覧が無いので「保存」は残し、進むボタンはPCと同じ「追加して次へ／直して次へ」
            if (el) el.textContent = C.editingIndex === null ? `新しい問題（Q${qs.length + 1}）` : `Q${C.editingIndex + 1} を編集`;
            if (nextBtn) nextBtn.textContent = C.editingIndex === null ? '追加して次へ' : '直して次へ'; // PCと同じ
        }
    },

    // 「追加して完了」— この問題を入れて、そのままセットを保存して終わる
    //   （問題文が空なら追加はせず、保存だけ）
    finish: function () {
        const C = this.C();
        const qs = window.App.Data.createdQuestions;
        const text = C.hasDraftQ(); // 画像だけの問題も追加する
        // パネルの盤面は、問題文（盤面の題）が空でも、マスに書いてあれば追加してから保存する
        //   （前は題が空だと盤面を足さずに保存し、盤面が丸ごと消えていた）
        const PB = window.App.PanelBoard;
        let boardDraft = false;
        try { boardDraft = !!(PB && PB.board && PB.readBoard && PB.readBoard(false).length); } catch (e) { /* noop */ }
        if (C.editingIndex === null) {
            if (text || boardDraft) {
                const before = qs.length;
                C.add();
                if (qs.length === before) return; // 入力不足（お知らせ済み）
            }
        } else {
            C.update();
            if (C.editingIndex !== null) return; // 入力不足
        }
        // 「保存して完了」— スマホは保存できたら保存したセットの一覧へ（択一などは画面のまま）
        //   PCは保存しても作る画面のまま（続けて直せる。一覧へは戻るボタンで — 2026-12-24 持ち主の確認 15）
        C._leaveAfterSave = window.App.Device && window.App.Device.isPC() ? false : !this.listType();
        C.save();
        if (this.listType()) this.renderEditHead();
    },

    // 「次の問題へ」— 新規なら追加、編集中なら更新して、続けて次を書く
    next: function () {
        const C = this.C();
        const qs = window.App.Data.createdQuestions;
        // パネルは盤面を入れて、そのままセットを保存して一覧へ（次の問題は無い）
        //   （前は一覧へ戻るだけで、陣取りモードは「追加して次へ」— 保存のボタンが無かった。2026-12-18）
        if (this.panelBoardEdit()) {
            const before = qs.length;
            if (C.editingIndex === null) { C.add(); if (qs.length === before) return; }
            else { C.update(); if (C.editingIndex !== null) return; }
            this.showList();
            C.save();
            return;
        }
        let savedAt = -1, added = false;
        // 「追加しました」の上のお知らせは、見出しの下の知らせ（showSavedNote）と重なるので出さない
        const Ui = window.App.Ui, T = window.APP_TEXT || (typeof APP_TEXT !== 'undefined' ? APP_TEXT : null);
        const origToast = Ui.showToast;
        const quiet = T && T.Creator ? [T.Creator.MsgAddedToast, T.Creator.MsgUpdatedToast] : [];
        Ui.showToast = function (m) { if (quiet.includes(m)) return; return origToast.apply(this, arguments); };
        try { return this._nextInner(C, qs); } finally { Ui.showToast = origToast; }
    },
    _nextInner: function (C, qs) {
        let savedAt = -1, added = false;
        if (C.editingIndex === null) {
            const before = qs.length;
            C.add();
            if (qs.length === before) return; // 入力不足（アラート済み）
            savedAt = qs.length - 1; added = true;
        } else {
            const i = C.editingIndex;
            C.update();
            if (C.editingIndex !== null) return; // 入力不足
            if (this.listType()) { this.slideBack(i); return; } // 直したら一覧へ（右へ抜ける）
            savedAt = i;
            if (i + 1 < qs.length) C.edit(i + 1);
        }
        this.renderEditHead();
        window.scrollTo(0, 0);
        this.showSavedNote(savedAt, added);
        this.focusQuestion();
    },

    // 「追加して次へ」のあと — 入れた問題と、いま新しい（次の）問題にいることを、ひと目で分かるように
    //   見出しの下に「Q2「…」を追加しました　直す」を出し、見出しと入力欄を一瞬光らせる
    showSavedNote: function (idx, added) {
        const qs = window.App.Data.createdQuestions || [];
        const q = qs[idx];
        const head = document.getElementById('cm-edit-head');
        if (!q || !head) return;
        let note = document.getElementById('cm-saved-note');
        if (!note) { note = document.createElement('div'); note.id = 'cm-saved-note'; head.parentNode.insertBefore(note, head.nextSibling); }
        const text = String(q.q || '').replace(/\s+/g, ' ');
        note.innerHTML = `<span class="cm-sn-mark">✓</span><span class="cm-sn-text"><b>Q${idx + 1}</b>「${this.esc(text.length > 18 ? text.slice(0, 18) + '…' : text)}」を${added ? '追加' : '保存'}しました</span><button type="button" class="cm-sn-fix">直す</button>`;
        note.classList.remove('cm-sn-in'); void note.offsetWidth; note.classList.add('cm-sn-in');
        note.querySelector('.cm-sn-fix').onclick = () => { note.remove(); this.showEdit(idx); };
        const title = document.getElementById('cm-edit-title');
        if (title) { title.classList.remove('cm-title-flash'); void title.offsetWidth; title.classList.add('cm-title-flash'); }
        const wrap = document.getElementById('creator-editor-wrap');
        if (wrap) { wrap.classList.remove('cm-next-in'); void wrap.offsetWidth; wrap.classList.add('cm-next-in'); }
        clearTimeout(this._snTimer);
        this._snTimer = setTimeout(() => note.classList.add('cm-sn-fade'), 6000);
    },

    // 「← 一覧」— 書きかけがあれば追加／更新してから戻る
    backToList: function () {
        const C = this.C();
        const qs = window.App.Data.createdQuestions;
        // まだ1問も無いまま形式選択から来た時は、形式選択に戻る（書きかけがあれば確認が出る）
        if (this._fromSelect && !qs.length) { document.getElementById('creator-back-btn')?.click(); return; }
        const text = C.hasDraftQ(); // 画像だけの問題も追加する（前は一覧へ戻ると消えた）
        const editing = C.editingIndex;
        if (C.editingIndex === null) {
            if (text) {
                const before = qs.length;
                C.add();
                if (qs.length === before) return;
            }
        } else {
            C.update();
            if (C.editingIndex !== null) return;
        }
        if (this.listType()) return this.slideBack(undefined, editing);
        this.showList();
    },

    // 書く欄を一問一答と同じ形にする形式か（一覧の流れの形式と陣取り。パネルの盤面は除く）
    plainForm: function () {
        if (!this.isMobile() || (window.App.PanelBoard && window.App.PanelBoard.board)) return false;
        const T = window.App.Territory;
        return this.listType() || !!(T && T.isOn && T.isOn(window.App.Data.currentConfig || {}));
    },

    // 入力画面の「＋」（択一など）— 一問一答の「＋」と同じく、いつもは隠しておく物をここから
    //   解説（正解表示に添える・答えが文字／択一／並べ替え）と、問題文の画像（入っていない時の入口）
    //   解説はいつも見える欄（noteRow）にしたので、「＋」には入れない
    plusItems: function () {
        const items = [];
        if (document.getElementById('free-title-chk')?.closest('label') && /^free/.test((this.C() && this.C().currentType) || '')) items.push('title');
        const qi = document.getElementById('qimg-inline');
        if (qi && qi.classList.contains('no-img')) items.push('img');
        return items;
    },
    // 問題文の横の「…」— 問題の画像・見出し（App.QuestionImage.menu）
    qMore: function () {
        const qa = document.getElementById('creator-monitor-q-area');
        const QI = window.App.QuestionImage;
        if (!qa || !QI) return;
        const chk = () => document.getElementById('free-title-chk');
        const titleOk = () => !!(chk() && chk().closest('label') && /^free/.test((this.C() && this.C().currentType) || ''));
        let b = document.getElementById('cm-qmore');
        if (!QI.supports() && !titleOk()) { b?.remove(); return; }
        const open = () => QI.menu({
            img: QI.current,
            setImg: QI.supports() ? (url) => { QI.current = url || null; QI.renderControl(); window.App.CreatorDraft && window.App.CreatorDraft.saveSoon && window.App.CreatorDraft.saveSoon(); } : null,
            title: titleOk() ? { on: !!chk().checked, run: () => { chk().click(); this.sectionLabels(); } } : null
        });
        if (!b) { b = QI.moreButton('q-more'); b.id = 'cm-qmore'; }
        // 画像の印。画像がまだ無ければ、押すとすぐ写真を選ぶ（2026-12-19 持ち主）。入れた後は 変更・削除 のメニュー
        //   一問一答は見出しもここから付けるので、今までどおり「…」とメニュー
        const direct = QI.supports() && !titleOk();
        const ic = direct ? 'image' : 'dots';
        if (b.dataset.ic !== ic && window.App.Icons) { b.innerHTML = window.App.Icons.svg(ic, 20); b.dataset.ic = ic; b.setAttribute('aria-label', direct ? '問題の画像' : '問題文の画像・見出し'); }
        b.onclick = (e) => {
            e.stopPropagation();
            if (direct && !QI.current) { window.App.ItemImage.pick((url) => { QI.current = url || null; QI.renderControl(); window.App.CreatorMobile && window.App.CreatorMobile.renderSheetStage && window.App.CreatorMobile.renderSheetStage(); window.App.CreatorDraft && window.App.CreatorDraft.saveSoon && window.App.CreatorDraft.saveSoon(); }, 1000, 1000); return; }
            open();
        };
        if (b.parentNode !== qa) qa.appendChild(b);
        // 入れた画像を押しても同じメニュー
        if (!qa._qmoreBound) {
            qa._qmoreBound = true;
            qa.addEventListener('click', (e) => {
                if (!e.target.closest('#qimg-inline .qimg-img')) return;
                const v = document.getElementById('creator-view');
                if (v && v.classList.contains('cm-on') && v.classList.contains('cm-edit')) document.getElementById('cm-qmore')?.click();
            });
        }
    },
    plusButton: function () {
        let b = document.getElementById('cm-plus-btn');
        if (!b) {
            b = document.createElement('button');
            b.type = 'button'; b.id = 'cm-plus-btn'; b.className = 'cs-plus';
            b.onclick = () => this.openPlus();
        }
        // 中身を書いて出す（「＋」だけだと何が入っているか分からなかった）
        const items = this.plusItems();
        const names = { title: '見出し', img: '画像' };
        b.textContent = '＋ ' + items.map(k => names[k]).filter(Boolean).join('・');
        return b;
    },
    // 解説の欄（いつも見える）— 書いた物は今までの欄（#creator-outside-opts の解説）にそのまま写す
    noteRow: function () {
        const src = document.querySelector('#creator-outside-opts [data-rvq="commentary"]');
        if (!src) return null;
        let row = document.getElementById('cm-note-row');
        if (!row) {
            row = document.createElement('label');
            row.id = 'cm-note-row';
            // 長い解説も全文見えるよう、折り返す欄にして中身の高さに合わせる（前は1行の欄で横に切れていた 2026-12-28 持ち主）
            row.innerHTML = '<span>解説</span><textarea class="cm-note-in" rows="1" placeholder="" autocomplete="off" enterkeyhint="done"></textarea>';
            const ta = row.querySelector('textarea');
            ta.addEventListener('input', (e) => {
                this.fitNote(e.target);
                const s = document.querySelector('#creator-outside-opts [data-rvq="commentary"]');
                if (!s) return;
                s.value = e.target.value;
                s.dispatchEvent(new Event('input', { bubbles: true }));
            });
            // 改行キーは今まで通り書き終わり（1行の欄と同じ動き）
            ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
        }
        const inp = row.querySelector('textarea');
        if (document.activeElement !== inp) inp.value = src.value;
        requestAnimationFrame(() => this.fitNote(inp)); // 画面に置かれてから高さを測る
        return row;
    },
    fitNote: function (ta) {
        if (!ta || !ta.isConnected) return;
        ta.style.height = 'auto';
        ta.style.height = ta.scrollHeight + 2 + 'px';
    },
    openPlus: function () {
        let sh = document.getElementById('cm-plus-sheet');
        if (!sh) {
            sh = document.createElement('div');
            sh.id = 'cm-plus-sheet';
            sh.className = 'cs-sheet hidden';
            sh.innerHTML = `<div class="cs-sheet-bg"></div>
                <div class="cs-sheet-panel">
                    <label class="cs-field cm-plus-note"><span>解説</span><textarea rows="3" placeholder=""></textarea></label>
                    <button type="button" class="cs-bulk cm-plus-title">見出しを付ける</button>
                    <button type="button" class="cs-bulk cm-plus-img">画像を入れる</button>
                    <button type="button" class="cs-sheet-ok">閉じる</button>
                </div>`;
            document.body.appendChild(sh);
            const close = () => { sh.classList.add('hidden'); App.CreatorInput.arrangeListControls(true); };
            sh.querySelector('.cs-sheet-bg').onclick = close;
            sh.querySelector('.cs-sheet-ok').onclick = close;
            // 解説は今までの欄（#creator-outside-opts の解説）にそのまま書き写す — 保存の流れは今までどおり
            sh.querySelector('.cm-plus-note textarea').addEventListener('input', (e) => {
                const src = document.querySelector('#creator-outside-opts [data-rvq="commentary"]');
                if (!src) return;
                src.value = e.target.value;
                src.dispatchEvent(new Event('input', { bubbles: true }));
            });
            sh.querySelector('.cm-plus-img').onclick = () => { close(); document.querySelector('#qimg-inline .qimg-pick')?.click(); };
            // 見出し（陣取りなど答えが文字の形式）: 問題文の上の小さな見出しを付ける・外す
            sh.querySelector('.cm-plus-title').onclick = () => { document.getElementById('free-title-chk')?.click(); App.CreatorInput.sectionLabels(); close(); };
        }
        const items = this.plusItems();
        const src = document.querySelector('#creator-outside-opts [data-rvq="commentary"]');
        const note = sh.querySelector('.cm-plus-note');
        note.classList.add('hidden'); // 解説は画面の欄（noteRow）で書く
        sh.querySelector('.cm-plus-img').classList.toggle('hidden', !items.includes('img'));
        const tb = sh.querySelector('.cm-plus-title');
        tb.classList.toggle('hidden', !items.includes('title'));
        tb.textContent = document.getElementById('free-title-chk')?.checked ? '見出しを外す' : '見出しを付ける';
        sh.classList.remove('hidden');
    },

    // 択一・並べ替え・多答・連想・ダウト・数字予想か（一覧は一問一答と同じ画面 creator_script.js）
    listType: function () {
        const S = window.App.CreatorScript;
        return !!(S && S.listType && S.listType());
    },

    // 一覧 → 入力画面: 入力画面が右から入る（下に一覧が見えたまま）
    slideTo: function (index) {
        // 入っていく途中にもう一度押されたら何もしない（2回目で1回目の写しが消えずに残り、入力画面の上に一覧が見えたままになった 2026-12-25 持ち主）
        const v0 = this.view();
        if (v0 && v0.classList.contains('cm-slide-in') && v0.classList.contains('cm-edit')) return;
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this._listY = window.scrollY;
        const ghost = reduce ? null : this.listGhost(this._listY);
        this.showEdit(index);
        if (!ghost) return;
        this.runSlide('cm-slide-in', ghost);
    },
    // 入力画面 → 一覧: 入力画面が右へ抜けて、一覧が見える
    slideBack: function (flashIdx, seeIdx) {
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const S = window.App.CreatorScript;
        const y = this._listY || 0;
        const done = () => {
            this.showList();
            window.scrollTo(0, y);
            // 直していた問題が見える所に（上へ・下へで動かした時は、動かした先）
            const see = flashIdx !== undefined ? flashIdx : seeIdx;
            if (see !== undefined && see !== null) document.querySelector(`#cs-screen .cs-card[data-i="${see}"]`)?.scrollIntoView({ block: 'nearest' });
            if (flashIdx !== undefined && S) S.flyIn(flashIdx, false);
        };
        // スワイプで戻る時: 指を離した位置から右へ抜ける
        if (this._swipeX !== undefined && this._swipeGhost) {
            const view = this.view(), ghost = this._swipeGhost;
            this._swipeGhost = null; this._swipeX = undefined;
            document.activeElement && document.activeElement.blur && document.activeElement.blur();
            view.style.transition = 'transform 0.22s ease-out';
            view.style.transform = 'translateX(100%)';
            clearTimeout(this._slideT);
            this._slideT = setTimeout(() => {
                view.style.transition = ''; view.style.transform = '';
                view.classList.remove('cm-drag');
                this.pinBars(false);
                ghost.remove();
                document.querySelectorAll('.cs-ghost-list').forEach(x => x.remove());
                done();
            }, 230);
            return;
        }
        if (reduce) return done();
        if (S) S.renderCards();
        const ghost = this.listGhost(y);
        document.activeElement && document.activeElement.blur && document.activeElement.blur();
        this.runSlide('cm-slide-out', ghost, done);
    },
    // スワイプの後片付け（戻れなかった時・やめた時は元の位置へ）
    endSwipe: function (cancelled) {
        this._swipeX = undefined;
        const g = this._swipeGhost;
        if (!g) return; // slideBack が使った
        this._swipeGhost = null;
        const view = this.view();
        view.style.transition = 'transform 0.2s ease-out';
        view.style.transform = '';
        setTimeout(() => { view.style.transition = ''; view.classList.remove('cm-drag'); this.pinBars(false); g.remove(); }, 220);
    },
    // 動いている間だけ下に見せる一覧の写し（押せない）
    listGhost: function (y) {
        const src = document.getElementById('cs-screen');
        if (!src) return null;
        // 前の写しが残っていたら消す（写しは一度に1つだけ）
        document.querySelectorAll('.cs-ghost-list').forEach(x => { if (x !== this._swipeGhost) x.remove(); });
        const g = src.cloneNode(true);
        g.removeAttribute('id');
        g.id = 'cs-screen'; // 見た目の指定（#cs-screen …）をそのまま使う。元の方が先にあるので、探す時は元が見つかる
        g.classList.add('cs-ghost-list');
        g.querySelector('.cs-epage')?.remove();
        g.style.cssText = `display:block; position:fixed; left:0; right:0; top:${-y}px; z-index:0; pointer-events:none;`;
        g.setAttribute('aria-hidden', 'true'); g.inert = true;
        document.body.appendChild(g);
        return g;
    },
    // 画面が横に動いている間（transform が付いている間）は、下の帯の position:fixed が画面ではなく
    //   #creator-view を基準にしてしまう。iPhone では view の高さ（100vh）が見えている高さより大きいので、
    //   帯が下で半分切れ、動き終わってから上がって見えていた → 動いている間だけ、見えている下の端に合わせて置く
    pinBars: function (on) {
        const view = this.view();
        if (!view) return;
        const bars = view.querySelectorAll('.cm-bottom-bar');
        if (!on) { bars.forEach(b => { b.style.top = ''; b.style.bottom = ''; }); return; }
        const vv = window.visualViewport;
        const visBottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
        const top = view.getBoundingClientRect().top;
        bars.forEach(b => {
            if (!b.offsetHeight) return;
            b.style.top = (visBottom - b.offsetHeight - top) + 'px';
            b.style.bottom = 'auto';
        });
    },
    runSlide: function (cls, ghost, after) {
        const view = this.view();
        clearTimeout(this._slideT);
        // 前の動きの写しは、ここで必ず消す（止めた setTimeout の中で消すはずだった）
        if (this._slideGhost && this._slideGhost !== ghost) this._slideGhost.remove();
        this._slideGhost = ghost || null;
        view.classList.remove('cm-slide-in', 'cm-slide-out');
        void view.offsetWidth;
        view.classList.add(cls);
        this.pinBars(true);
        this._slideT = setTimeout(() => {
            view.classList.remove(cls);
            this.pinBars(false);
            ghost && ghost.remove();
            if (this._slideGhost === ghost) this._slideGhost = null;
            after && after();
        }, 300);
    },

    // 上へ・下へ: 直している問題を1つずらす（書いている中身はそのまま）
    // ＋: 開いている問題を直し終えて、そのすぐ後ろに新しい問題を書く（続けて書くと、その場所に続けて入る）
    insertAfter: function () {
        const C = this.C();
        const i = C.editingIndex;
        if (i === null || i === undefined) return;
        C.update();
        if (C.editingIndex !== null) return; // 足りない所がある
        C.insertAt = i + 1;
        this.showEdit(null);
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
    },

    move: function (d) {
        const C = this.C();
        const qs = window.App.Data.createdQuestions || [];
        const i = C.editingIndex, j = i === null ? -1 : i + d;
        if (i === null || j < 0 || j >= qs.length) return;
        [qs[i], qs[j]] = [qs[j], qs[i]];
        C.editingIndex = j;
        this.renderEditHead();
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },

    // ---------------------------------------------------------
    // ① 問題一覧
    // ---------------------------------------------------------
    renderList: function () {
        const box = document.getElementById('cm-qcards');
        if (!box) return;
        const qs = window.App.Data.createdQuestions || [];
        const sel = document.getElementById('creator-q-type');
        const chip = document.getElementById('cm-type-chip');
        const boardSet = this.isBoardSet();
        if (chip) { const F = this.formatLabel(); chip.textContent = F.group || F.name; }
        // パネルは1セット1盤面 — 盤面ができたら「追加」「まとめて貼り付け」は出さない
        const hasBoard = boardSet && qs.length > 0;
        document.getElementById('cm-add-btn')?.classList.toggle('hidden', hasBoard);
        document.getElementById('cm-bulk-btn')?.classList.toggle('hidden', boardSet);
        const addBtn = document.getElementById('cm-add-btn');
        if (addBtn) addBtn.textContent = boardSet ? '＋ 盤面を作る' : '＋ 問題作成';
        // 下の帯のボタンを、一覧の中の「追加」「まとめ作成」に合わせる（一覧の中のボタンは帯に出すので隠す）
        const barNew = document.getElementById('cm-bar-new');
        if (barNew) { barNew.textContent = boardSet ? '盤面を作る' : '問題作成'; barNew.classList.toggle('hidden', hasBoard); }
        document.getElementById('cm-bar-paste')?.classList.toggle('hidden', boardSet);
        const count = document.getElementById('cm-count');
        if (count) count.textContent = this.formatLabel().count;

        this.renderSettingsSummary(document.getElementById('cm-settings'));
        // パネルは、ルール・デザインを右下の丸いボタンから開くので、一覧の「セットの設定」は出さない（2026-12-14 持ち主の指示）
        const panelSet = boardSet || !!(window.App.PanelBoard && window.App.PanelBoard.panelSet());
        document.querySelector('#cm-list-screen .cm-set-head')?.classList.toggle('hidden', panelSet);
        document.getElementById('cm-settings')?.classList.toggle('hidden', panelSet);

        const check = window.App.QuizCheck;
        const bad = check ? check.incompleteIn(qs).length : 0;
        const warn = document.getElementById('cm-warn');
        if (warn) {
            warn.classList.toggle('hidden', !bad);
            warn.textContent = bad ? `未完成の問題が${bad}問あります。完成するまで出題できない` : '';
        }

        if (!qs.length) {
            const isBoardSet = boardSet;
            box.innerHTML = `
                <div class="cm-empty">
                    <div class="cm-empty-title">${isBoardSet ? 'まだ盤面がない' : 'まだ問題がありません'}</div>
                    
                </div>`;
            return;
        }

        box.innerHTML = qs.map((q, i) => {
            const missing = check ? check.missing(q) : [];
            const sub = Array.isArray(q.c) && q.c.length ? q.c.slice(0, 4).join(' / ')
                : (Array.isArray(q.correct) ? q.correct.join(' / ') : (q.correct || ''));
            return `
                <div class="cm-qcard${missing.length ? ' cm-bad' : ''}" data-idx="${i}">
                    <span class="cm-qnum">Q${i + 1}</span>
                    <div class="cm-qbody">
                        <div class="cm-qtext">${this.esc(q.q || '（問題文なし）')}</div>
                        <div class="cm-qsub">${missing.length ? `未完成：${this.esc(missing.join('・'))}` : this.esc(sub)}</div>
                    </div>
                    <button type="button" class="cm-qdel" data-idx="${i}" aria-label="Q${i + 1}を削除">×</button>
                    <span class="cm-handle" aria-label="ドラッグで並べ替え">⋮⋮</span>
                </div>`;
        }).join('');

        box.querySelectorAll('.cm-qcard').forEach(card => {
            card.onclick = (e) => {
                if (e.target.closest('.cm-qdel') || e.target.closest('.cm-handle')) return;
                this.showEdit(parseInt(card.dataset.idx, 10));
            };
        });
        box.querySelectorAll('.cm-qdel').forEach(btn => {
            btn.onclick = (e) => {
                e.stopPropagation();
                this.C().delete(parseInt(btn.dataset.idx, 10));
                this.renderList();
            };
        });

        // ドラッグで並べ替え（SortableJS は index.html で読み込み済み）
        if (window.Sortable && !box._cmSortable) {
            box._cmSortable = window.Sortable.create(box, {
                handle: '.cm-handle', animation: 150,
                onEnd: (evt) => {
                    if (evt.oldIndex === evt.newIndex) return;
                    const arr = window.App.Data.createdQuestions;
                    const [moved] = arr.splice(evt.oldIndex, 1);
                    arr.splice(evt.newIndex, 0, moved);
                    this.renderList();
                    if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
                },
            });
        }
    },

    // ---------------------------------------------------------
    // セットの設定の要約 — 今の設定を1行ずつ出し、タップでその設定を開く
    // （スマホではタブの奥にあると見つけにくいので、入口を一覧に並べる）
    // ---------------------------------------------------------
    settingsRows: function () {
        const conf = window.App.Data.currentConfig || {};
        const d = window.App.Data.currentDesign || {};
        // ルール画面（rule_engine.js WHO）と同じ呼び名
        const MODE = { normal: '一斉', buzz: '早押し', nominate: '指名', turn: '順番' };
        const SCORE = { uniform: '一律', ranked: '早い人ほど高得点', time: '残り秒数', hint: '少ないヒントほど高得点', first: `先着${parseInt(conf.firstN) || 1}人だけ得点`, host: '司会が決める' };
        // 入力画面の上の「遊び方：◯◯」と同じ呼び名（rule_engine.js の WHO・HOW）
        const PS = window.App.PlayStyle;
        const playLabel = PS && PS.shortLabel ? PS.shortLabel() : '';
        const rows = [{ key: 'format', label: '解答', value: playLabel || MODE[conf.mode] || MODE.normal }];
        rows.push({ key: 'correct', label: '正解時', value: conf.gameType === 'timerace' ? '1問1点（タイムレース）' : (SCORE[conf.scoreType] || SCORE.uniform) });
        const RE = window.App.RuleEngine;
        const loss = RE ? RE.wrongLoss(conf, {}) : 0;
        let wrong = conf.mode === 'buzz' ? (conf.buzzWrongAction === 'end' ? '終了' : '続行')
            : conf.mode === 'turn' ? ((RE ? RE.turnWrongNext(conf, ((window.App.Data.createdQuestions || [])[0] || {}).type) : conf.turnWrongAction === 'next') ? '次の人へ' : '終了') : '減点';
        if (RE && RE.hasRankLoss(conf) && !['survival', 'timerace'].includes(conf.gameType)) wrong += `・1位 −${RE.rankLoss(conf, 0)}点`;
        else if (loss > 0) wrong += `・−${loss}点`;
        rows.push({ key: 'wrong', label: '誤答時', value: wrong });
        const WIN = {
            score: '得点制',
            survival: `サバイバル（${conf.survivalLives || 1}回ミスで脱落）`,
            winthrough: `勝ち抜け（${Number(conf.winTarget) || 5}${conf.winBy === 'correct' ? '問正解' : '点'}）`,
            timerace: 'タイムレース（正解数→合計時間）',
        };
        if (conf.gameType === 'territory') {
            const sz = window.App.Territory ? window.App.Territory.size(conf) : { rows: 5, cols: 5 };
            WIN.territory = `陣取り（${sz.rows}×${sz.cols}・パネルが多い人）`;
        }
        rows.push({ key: 'win', label: '勝敗', value: WIN[conf.gameType] || WIN.score });
        const sec = parseInt(conf.timeLimitSeconds) || 30;
        // 問題の時計と、答える人の時計（押してから◯秒）の両方を出す
        let time = conf.timeLimitEnabled !== 'on' ? '制限時間なし'
            : conf.timerKind === 'pool' ? `セット全体で${sec}秒`
            : conf.timerKind === 'personal' ? `1人${sec}秒の持ち時間` : `1問${sec}秒`;
        if (Number(conf.answerSec) > 0) time += `・答えは${Number(conf.answerSec)}秒以内`;
        rows.push({ key: 'time', label: '時間', value: time });
        // 正解者の発表は正解表示の行（App.Reveal.summaryRows）に入れた（前の「1問ごとの結果」 2026-12-23）
        const theme = window.App.Themes && window.App.Themes.get(d.themeId);
        // テーマを選んでいない時は、既定の見た目（スタジオ）
        const look = theme ? `${theme.name}${window.App.Themes.isModified(d) ? '（オリジナル）' : ''}` : (d.themeId ? 'オリジナル' : 'スタジオ（標準）');
        rows.push({ key: 'design', label: 'テーマ', value: look });
        // 判定演出・正解表示（デザイン › 正解表示）
        if (window.App.Reveal) window.App.Reveal.summaryRows(conf).forEach(r => rows.push(r));
        // 音・演出（見た目とは別）— このセットで最初からある音から変えた場面の数（音はセットごと 2026-12-29）
        const sounds = window.App.Sound ? window.App.Sound.changedCount(d) : 0;
        rows.push({ key: 'fx', label: '音・演出', value: sounds ? `変えた所 ${sounds}` : '最初からある音' });
        return rows;
    },

    renderSettingsSummary: function (box) {
        if (!box) return;
        // まとまりごとに区切る: 遊び方とルール ／ 正解の発表 ／ モニターの見た目 ／ 問題
        const GROUP = { format: 'rule', correct: 'rule', wrong: 'rule', win: 'rule', time: 'rule', result: 'rule', design: 'show', judge: 'show', reveal: 'show', fx: 'show' };
        const HEAD = { rule: 'ルール', show: 'デザイン' };
        let last = null, html = '';
        this.settingsRows().forEach(r => {
            const g = GROUP[r.key] || 'other';
            if (g !== last) { if (last) html += '</div>'; html += `<div class="cm-set-group" data-g="${g}">${HEAD[g] ? `<div class="cm-set-ghead">${HEAD[g]}</div>` : ''}`; last = g; }
            html += `
            <button type="button" class="cm-set-row" data-set-key="${r.key}">
                <span class="cm-set-label">${r.label}</span>
                <span class="cm-set-value">${this.esc(r.value)}</span>
            </button>`;
        });
        box.innerHTML = html + (last ? '</div>' : '');
        box.querySelectorAll('.cm-set-row').forEach(b => {
            b.onclick = () => {
                const k = b.dataset.setKey;
                if (k === 'design') this.openSheet('design', 'look');
                else if (k === 'judge' || k === 'reveal' || k === 'winners') this.openSheet('design', 'reveal');
                else if (k === 'fx') this.openSheet('design', 'fx');
                else this.openSheet('rules', k);
            };
        });
    },

    // ---------------------------------------------------------
    // 下から出るパネル（見た目・ルール・まとめて貼り付け）
    // 従来のパネルのDOMをそのまま借りてきて、閉じたら元の場所に戻す。
    // ---------------------------------------------------------
    openSheet: function (kind, sub) {
        const C = this.C();
        this.closeSheet();
        // 編集画面の「セット設定」— 設定の一覧から選ぶ
        if (kind === 'menu') {
            const body = document.getElementById('cm-sheet-body');
            body.innerHTML = '<div id="cm-sheet-menu"></div>';
            this.renderSettingsSummary(body.firstChild);
            document.getElementById('cm-sheet-title').textContent = 'セットの設定';
            document.getElementById('cm-sheet-stage-wrap').classList.add('hidden');
            document.querySelector('#cm-sheet .cm-sheet-panel')?.classList.remove('cm-fixed');
            document.getElementById('cm-sheet').classList.remove('hidden');
            document.body.classList.add('cm-noscroll');
            this._sheet = 'menu';
            return;
        }
        const ids = { design: 'creator-inline-design', rules: 'creator-inline-rules', bulk: 'creator-bulk-panel' };
        const titles = { design: sub === 'fx' ? '音・演出' : 'デザイン', rules: 'ルール', bulk: 'まとめ作成' };
        // タブを切り替えても題名がずれないよう、ルールは「ルール」のまま（どの設定かはタブで分かる）
        const node = document.getElementById(ids[kind]);
        if (!node) return;
        this._moved = { node, parent: node.parentNode, next: node.nextSibling, wasHidden: node.classList.contains('hidden') };
        const body = document.getElementById('cm-sheet-body');
        body.innerHTML = '';
        body.appendChild(node);
        node.classList.remove('hidden');
        document.getElementById('cm-sheet-title').textContent = titles[kind];
        this._sheet = kind;

        if (kind === 'design') {
            if (C.previewSlide !== 'question') C.setPreviewSlide('question');
            // スマホではまずテーマを選ぶところから（細かい色はその後で）
            if (window.App.Design) {
                window.App.Design._tabsMode = sub === 'fx' ? 'fx' : 'look';
                window.App.Design._activeDesignTab = sub === 'fx' ? 'sound' : sub === 'reveal' ? 'reveal' : 'theme';
            }
            C.renderActivePanelContent('design');
        } else if (kind === 'rules') {
            C.rulesSubTab = sub || 'main'; // 要約でタップした時は、その見出しまで動かす（rule_panel.js applyView）
            C.renderActivePanelContent('rules');
        } else if (kind === 'bulk') {
            this._bulkBefore = (window.App.Data.createdQuestions || []).length;
            C.renderBulkPanel();
        }
        document.getElementById('cm-sheet-stage-wrap').classList.toggle('hidden', kind !== 'design');
        // 高さを固定して、タブや選択を変えてもパネルが上下しないように（中身だけスクロール）
        document.querySelector('#cm-sheet .cm-sheet-panel')?.classList.add('cm-fixed');
        document.getElementById('cm-sheet').classList.remove('hidden');
        document.body.classList.add('cm-noscroll');
        if (kind === 'design') this.renderSheetStage();
        App.CreatorInput.watchSheet();
        App.CreatorInput.segmentSelects(document.getElementById('cm-sheet-body'));
    },

    // 閉じる・外側・下へスワイプ: 下へしまってから閉じる（2026-12-12。前はパッと消えていた）
    dismissSheet: function (settled) {
        // まとめ作成: 追加していない問題があれば、閉じる前に聞く（追加した時は runBulkAdd が閉じる）
        const C = this.C();
        if (!settled && this._sheet === 'bulk' && C.bulkPending()) {
            const pn = document.querySelector('#cm-sheet .cm-sheet-panel');
            if (pn) pn.style.transform = ''; // 下へスワイプした分を戻す
            C.settleBulk().then(ok => { if (ok && this._sheet === 'bulk') this.dismissSheet(true); });
            return;
        }
        const sh = document.getElementById('cm-sheet');
        const panel = sh && sh.querySelector('.cm-sheet-panel');
        if (!sh || !panel || sh.classList.contains('hidden') || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return this.closeSheet();
        if (sh._closing) return;
        sh._closing = true;
        panel.classList.remove('cm-drag');
        panel.classList.add('cm-out');
        panel.style.transform = 'translateY(100%)';
        sh.classList.add('cm-sheet-out');
        setTimeout(() => {
            sh._closing = false;
            this.closeSheet();
            panel.classList.remove('cm-out');
            panel.style.transform = '';
            sh.classList.remove('cm-sheet-out');
        }, 240);
    },
    // 下へスワイプでしまう。中を上へ戻している途中（スクロールが上でない）はスクロールを優先
    sheetSwipe: function () {
        const sh = document.getElementById('cm-sheet');
        const panel = sh && sh.querySelector('.cm-sheet-panel');
        if (!panel || panel._swipe) return;
        panel._swipe = true;
        let y0 = null, x0 = 0, dy = 0, t0 = 0, drag = false;
        const scrolled = (el) => { for (; el && el !== sh; el = el.parentElement) if (el.scrollTop > 0) return true; return false; };
        panel.addEventListener('touchstart', (e) => {
            if (scrolled(e.target)) { y0 = null; return; }
            y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; t0 = Date.now(); drag = false;
        }, { passive: true });
        panel.addEventListener('touchmove', (e) => {
            if (y0 === null) return;
            dy = e.touches[0].clientY - y0;
            const dx = e.touches[0].clientX - x0;
            if (!drag) {
                if (Math.abs(dx) > Math.abs(dy) || dy < -4) { y0 = null; return; } // 横の動き・上へのスクロールはそのまま
                if (dy > 8) { drag = true; panel.classList.add('cm-drag'); }
            }
            if (!drag) return;
            e.preventDefault();
            panel.style.transform = `translateY(${Math.max(0, dy)}px)`;
        }, { passive: false });
        const end = () => {
            if (y0 === null) return;
            y0 = null;
            if (!drag) return;
            panel.classList.remove('cm-drag');
            const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.5;
            if (dy > Math.min(160, panel.offsetHeight * 0.25) || fast) this.dismissSheet();
            else panel.style.transform = '';
        };
        panel.addEventListener('touchend', end);
        panel.addEventListener('touchcancel', end);
    },

    closeSheet: function () {
        const m = this._moved;
        if (m && m.parent) {
            m.parent.insertBefore(m.node, m.next);
            if (m.wasHidden) m.node.classList.add('hidden');
        }
        this._moved = null;
        if (window.App.Design) window.App.Design._tabsMode = null; // PCの見た目の画面では全部のタブ
        const kind = this._sheet;
        this._sheet = null;
        document.getElementById('cm-sheet')?.classList.add('hidden');
        document.body.classList.remove('cm-noscroll');
        if (kind === 'bulk' || kind === 'rules' || kind === 'design') this.renderList();
        // 上の札（ルール・デザイン）も合わせる
        try { window.App.PlayStyle && window.App.PlayStyle.updateChip(); } catch (e) { /* 次の描き直しで */ }
        // まとめて貼り付けで問題が増えたら、入った問題が見える一覧へ
        if (kind === 'bulk' && this.screen === 'edit' && (window.App.Data.createdQuestions || []).length > (this._bulkBefore || 0)) this.showList();
    },

    // 見た目パネルの上に、本番と同じ描画の小さなプレビュー
    renderSheetStage: function () {
        if (this._sheet !== 'design') return;
        const stage = document.getElementById('cm-sheet-stage');
        if (stage) this.renderStage(stage, this.previewQuestion(), 'question');
    },

    // ---------------------------------------------------------
    // ③ モニターで確認（本番の viewer.js で描画）
    // ---------------------------------------------------------
    openPreview: function () {
        this._previewStep = 'question';
        document.getElementById('cm-preview').classList.remove('hidden');
        document.body.classList.add('cm-noscroll');
        this.renderPreview();
    },

    closePreview: function () {
        document.getElementById('cm-preview')?.classList.add('hidden');
        if (!this._sheet) document.body.classList.remove('cm-noscroll');
    },

    renderPreview: function () {
        const stage = document.getElementById('cm-preview-stage');
        if (!stage) return;
        this.renderStage(stage, this.previewQuestion(), this._previewStep);
        document.querySelectorAll('#cm-preview [data-cm-step]').forEach(b => {
            b.classList.toggle('cm-on-pill', b.dataset.cmStep === this._previewStep);
        });
        this.fitPreview();
    },

    // 縦持ちの時は、まず縦のまま横幅いっぱいに出す（回した盤面は縦持ちのままだと読みにくかった）。
    //   画面を押すと90度回して大きく見られる（もう一度押すと戻る）
    _previewRotate: false,
    fitPreview: function () {
        const frame = document.getElementById('cm-preview-frame');
        if (!frame || document.getElementById('cm-preview').classList.contains('hidden')) return;
        const W = window.innerWidth, H = window.innerHeight - 64; // 下のボタン分
        const portrait = H > W && this._previewRotate;
        if (!frame._rotWired) {
            frame._rotWired = true;
            frame.addEventListener('click', () => { if (window.innerHeight > window.innerWidth) { this._previewRotate = !this._previewRotate; this.fitPreview(); } });
        }
        const hint = document.getElementById('cm-preview-rot');
        if (hint) hint.textContent = H > W ? (this._previewRotate ? '画面を押すと縦に戻ります' : '画面を押すと横向きで大きく見られます') : '';
        const availW = portrait ? H : W, availH = portrait ? W : H;
        const w = Math.min(availW, availH * 16 / 9);
        const h = w * 9 / 16;
        frame.style.width = `${w}px`;
        frame.style.height = `${h}px`;
        frame.style.transform = portrait ? 'translate(-50%, -50%) rotate(90deg)' : 'translate(-50%, -50%)';
    },

    // プレビューに出す問題 — 編集中ならその入力内容、一覧なら先頭の問題
    previewQuestion: function () {
        const C = this.C();
        const qs = window.App.Data.createdQuestions || [];
        let q = null;
        // スマホは編集画面の時、PCはいつでも、入力中の内容を見せる
        if ((this.screen === 'edit' || !this.isMobile()) && C._readFormDataForPreview) {
            try { q = C._readFormDataForPreview(); } catch (e) { q = null; }
            if (q && !q.q) q.q = '（ここに問題文が入ります）';
            // まだ書いていない選択肢・項目も見本の文字で出す（色や大きさを変えた時に、どこが変わるか見えるように）
            const rows = document.querySelectorAll('#creator-choices-list > *').length;
            if (q && rows && !(Array.isArray(q.c) && q.c.some(Boolean))) q.c = Array(rows).fill('');
            if (q && Array.isArray(q.c) && q.c.length) {
                const t = q.type || '';
                const word = t.startsWith('assoc') ? 'ヒント' : t === 'sort' ? '項目' : t.startsWith('multi') ? '正解' : t.startsWith('ranking') ? '答え' : '選択肢';
                q.c = q.c.map((x, i) => x || (word === '選択肢' || word === '項目' ? `${word}${String.fromCharCode(65 + i)}` : `${word}${i + 1}`));
            }
        }
        if (!q) {
            if (qs.length) {
                q = JSON.parse(JSON.stringify(window.App.SetImages ? window.App.SetImages.pack([qs[0]]).questions[0] : qs[0]));
            } else {
                q = { type: 'choice', q: '日本一高い山は？', c: ['富士山', '北岳', '奥穂高岳', '間ノ岳'], correct: [0], correctIndex: 0 };
            }
        }
        const cd = window.App.Data.currentDesign || {};
        const { layout, align, cAlign, ...design } = cd;
        if (q.bgImage) design.bgImage = q.bgImage; // この問題だけの背景
        const out = { ...q, layout: layout || 'standard', align: align || 'center', cAlign: cAlign || 'left', design };
        // この問題だけのテーマ（入力中の問題）
        const tid = (this.screen === 'edit' || !this.isMobile()) && C.qReveal ? C.qReveal.themeId : q.themeId;
        return (tid && window.App.Themes && window.App.Themes.forQuestion) ? window.App.Themes.forQuestion({ ...out, themeId: tid }) : out;
    },

    renderStage: function (stage, q, step) {
        const V = window.App.Viewer;
        stage.innerHTML = '<div class="cm-stage-main"></div>';
        const main = stage.firstChild;
        if (step === 'bridge') {
            const C = this.C();
            const n = (C.editingIndex !== null && C.editingIndex !== undefined) ? C.editingIndex + 1 : (window.App.Data.createdQuestions || []).length + 1;
            const d = q.design || {};
            if (window.App.VarietyFrame && window.App.VarietyFrame.applies(q)) {
                window.App.VarietyFrame.render(stage, main, q, { qIndex: n - 1 }, 'bridge', { label: (C.qNumText || '').trim() || `Q${n}` });
            } else if (window.App.BridgeView) {
                stage.style.backgroundColor = d.bridgeBgColor || '#0a0a0a';
                window.App.BridgeView.render(main, d, (C.qNumText || '').trim() || `第 ${n} 問`);
            }
            if (window.App.Themes) window.App.Themes.applyToElement(stage, d);
            this.toContainerUnits(stage);
            return;
        }
        const st = { step: step === 'answer' ? 'answer' : 'reveal_q', qIndex: 0, revealedMulti: {} };
        try {
            if (!V) throw new Error('viewer not loaded');
            const RE = window.App.RuleEngine;
            if (RE && RE.readAloud && RE.readAloud(window.App.Data.currentConfig || {}, { qType: q.type }) && V.renderScoreBoard) {
                // 一問一答の読み上げ: 本番と同じく問題文の代わりに得点の一覧（見本の参加者で）
                const sample = { s1: { name: '参加者A', periodScore: 3 }, s2: { name: '参加者B', periodScore: 1 }, s3: { name: '参加者C', periodScore: 2 }, s4: { name: '参加者D', periodScore: 0 } };
                V.renderScoreBoard(main, { qIndex: 0 }, sample, q.image || null);
                if (st.step === 'answer') {
                    const ans = (V.getAnswerString && V.getAnswerString(q)) || '';
                    main.insertAdjacentHTML('beforeend', `<div style="position:absolute; top:50%; left:50%; transform:translate(-50%,-50%); z-index:300; background:rgba(0,0,0,0.95); border:6px solid ${(q.design || {}).qBorderColor || '#c9a24a'}; border-radius:20px; padding:4vh 6vw; color:#fff; text-align:center; min-width:60vw;"><div style="font-size:3vh; font-weight:800; margin-bottom:1.5vh;">正解</div><div style="font-size:8vh; font-weight:900;">${String(ans).replace(/</g, '&lt;')}</div></div>`);
                }
            } else if (window.App.PanelBoard && window.App.PanelBoard.is(q) && V.renderPanelBoard) {
                // パネル指名: 問題では表、正解では全部のパネルの裏（答え）を見せる
                const open = st.step === 'answer';
                // 問題付きは、問題を書いた最初のパネルを選んだ時の見え方
                const isBoard = window.App.PanelBoard.isBoard(q);
                const first = q.panelQ && !open && !isBoard ? q.panels.findIndex(p => window.App.PanelBoard.faceOf(q, p).pq) : -1;
                const pb = {
                    theme: q.q || '', seq: 0, sel: first >= 0 ? first : null, finished: open, revealAll: open,
                    selQ: first >= 0 ? q.panels[first].pq : null,
                    board: isBoard || null,
                    say: q.panelSay || null,
                    panels: q.panels.map(p => (p.blank ? { blank: true, r: 'closed' } : { label: window.App.PanelBoard.faceOf(q, p).label, pts: p.pts ?? null, r: null, answer: open ? p.answer : null })),
                };
                V.renderPanelBoard(stage, main, { step: 'panelboard', pb }, q);
            } else if (q.type === 'numgame' && V.renderNumGame) {
                // 数字予想: 問題では項目の盤面、正解では全部の項目の数を見せる
                const open = st.step === 'answer';
                const items = (q.items || []).map(it => it.name || '');
                const ng = {
                    rule: q.ngRule, target: q.target, unit: q.unit, theme: q.q || '', items, order: [], names: {}, totals: {},
                    values: open ? Object.fromEntries((q.items || []).map((it, i) => [i, it.value])) : {},
                    used: open ? items.map((_, i) => i) : [],
                };
                V.renderNumGame(stage, main, { step: 'numgame', ng }, q);
            } else if (st.step === 'answer' && q.type === 'sort' && V.renderSortReveal) {
                V.applyDefaultDesign(stage, q.design);
                V.renderSortReveal(main, q, st);
            } else {
                // 連想: プレビューでは、ヒントを全部開いた見え方にする（本番は司会者が1つずつ開く）
                const allOpen = /^assoc/.test(q.type || '') ? Object.fromEntries((q.c || []).map((_, i) => [i, true])) : {};
                // 並べ替え: シャッフルがオンなら、見本でも混ぜた順で出す（本番と同じ見え方 — 前は正解の順のまま 2026-12-20 持ち主 4）
                //   打つたびに並びが変わらないよう、項目の数で決まった混ぜ方にする
                if (q.type === 'sort' && q.shuffle !== false && q.initialOrder !== 'fixed' && Array.isArray(q.c) && q.c.length > 1) {
                    const n = q.c.length;
                    let seed = n * 7919 + 17, order = q.c.map((_, i) => i);
                    const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
                    // ほとんどの項目が元の位置から動く並びにする（2つだけ入れ替わると混ざって見えない）
                    for (let t = 0; t < 30; t++) {
                        order = q.c.map((_, i) => i);
                        for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
                        if (order.filter((v, i) => v === i).length <= Math.floor(n / 4)) break;
                    }
                    q = { ...q, c: order.map(i => q.c[i]) };
                    if (Array.isArray(q.cImg)) q.cImg = order.map(i => q.cImg[i]);
                }
                V.renderQuestionLayout(stage, main, q, st, allOpen);
            }
        } catch (e) {
            console.warn('preview render failed', e);
            main.innerHTML = '<div style="color:#aaa; font-size:4cqh; text-align:center;">この形式はまだプレビューできません</div>';
        }
        if (window.App.Themes) window.App.Themes.applyToElement(stage, q.design);
        // ロゴ・すみの文字もプレビューに
        if (window.App.Viewer && window.App.Viewer.renderDecor) { window.App.Viewer._decorKey = null; window.App.Viewer.renderDecor(stage, q.design, { step: 'answering' }); }
        // 陣取りパネル: 盤面ごとで1問 — プレビューは盤面全体（いま書いているマスを光らせる）
        const T = window.App.Territory;
        if (T && T.previewBoard) T.previewBoard(stage, step);
        this.toContainerUnits(stage);
    },

    // 描画コードは vh/vw で書かれているので、このステージ基準（cqh/cqw）に
    // 書き換える — viewer.js watchStageUnits と同じ考え方
    toContainerUnits: function (root) {
        const UNIT = /(\d*\.?\d+)v([hw])\b/g;
        const convert = (el) => {
            const css = el.getAttribute && el.getAttribute('style');
            if (!css || !/\dv[hw]/.test(css)) return;
            const out = css.split(/(url\([^)]*\))/).map((part, i) =>
                (i % 2 === 1) ? part : part.replace(UNIT, '$1cq$2')).join('');
            if (out !== css) el.setAttribute('style', out);
        };
        convert(root);
        root.querySelectorAll('[style]').forEach(convert);
    },
};

/* =========================================================
 * 入力のしやすさ（PC・スマホ共通）
 *  ・Enter で次の入力欄へ（問題文 → 選択肢A → B → … → 次の問題）。
 *    最後の欄で Enter を押すと、追加（編集中なら更新）して次の問題を書き始める。
 *    日本語入力の変換中の Enter は対象外。PC は Shift+Enter で改行できる。
 *  ・スマホでは入力欄の文字を16px以上にする（iPhone は16px未満の入力欄を
 *    押すと自動でズームするため）
 * =======================================================*/
App.CreatorInput = {
    MIN_MOBILE_PX: 16,

    fields: function () {
        const wrap = document.getElementById('creator-editor-wrap');
        if (!wrap) return [];
        const list = [];
        const title = document.getElementById('question-title');
        if (title && !title.classList.contains('hidden') && title.offsetParent) list.push(title);
        const q = document.getElementById('question-text');
        if (q) list.push(q);
        const form = document.getElementById('creator-form-container');
        if (form) {
            form.querySelectorAll('input[type="text"], input:not([type]), textarea').forEach(el => {
                if (el.offsetParent && !el.readOnly && !el.disabled) list.push(el);
            });
        }
        // 問題の外にある答えの欄（一問一答の正解・連想の答え など）。チェックや数の欄は入れない
        const outside = document.getElementById('creator-outside-opts');
        if (outside) {
            outside.querySelectorAll('input[type="text"], textarea').forEach(el => {
                if (el.offsetParent && !el.readOnly && !el.disabled && !list.includes(el)) list.push(el);
            });
        }
        // 解説（なくてよい欄）は Enter の順番に入れない — スマホでは正解の下に出ていて、正解の欄で Enter を押すと
        // 追加されずに解説へ移っていた（PCと動きをそろえる）
        return list.filter(el => !el.matches('[data-rvq], .rv-notebox *'));
    },

    // 改行を入れられる欄（問題文・パネルの1マスの問題文）。パネルの #question-text は盤のタイトルなので1行
    isQuestionField: function (el) {
        if (!el || !el.matches) return false;
        if (el.matches('.pb-pq, .pbq-q')) return true;
        const PB = window.App.PanelBoard;
        return el.id === 'question-text' && !(PB && (PB.board || PB.numbered));
    },

    onKeyDown: function (e) {
        if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing) {
            const view0 = document.getElementById('creator-view');
            if (!view0 || view0.classList.contains('hidden')) return;
            const fs = this.fields();
            const k = fs.indexOf(e.target);
            if (k < 0 || k >= fs.length - 1) return;
            e.preventDefault();
            const nx = fs[k + 1];
            nx.focus();
            try { const n = nx.value.length; nx.setSelectionRange(n, n); } catch (err) { /* noop */ }
            return;
        }
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        // Shift+Enter の改行は問題文だけ（選択肢・正解・見出しは1行 — 2026-12-30 持ち主）
        if (e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey && !this.isQuestionField(e.target) && this.fields().includes(e.target)) { e.preventDefault(); return; }
        if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+Enter は追加（creator_desktop.js）
        const view = document.getElementById('creator-view');
        if (!view || view.classList.contains('hidden')) return;
        const fields = this.fields();
        const i = fields.indexOf(e.target);
        if (i < 0) return;
        e.preventDefault();
        if (i < fields.length - 1) {
            const next = fields[i + 1];
            next.focus();
            try { const n = next.value.length; next.setSelectionRange(n, n); } catch (err) { /* noop */ }
            next.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            return;
        }
        // 最後の欄 — 追加して次の問題へ。ただし最後の欄（正解など）が空の時は追加しない
        //   （問題文のあと Enter を2回押すと、正解が空のまま未完成で追加されていた）
        if (!String(e.target.value || '').trim()) {
            if (window.App.Ui) window.App.Ui.showToast('この欄を入れてから Enter で追加します（空のまま追加する時は「追加して次へ」）');
            return;
        }
        // 未完成（並べ替えの正解の順がまだ など）は Enter では追加しない — 前は未完成のまま追加され、
        //   直後に打った字も消えた（2026-12-20 持ち主 5）。空のまま足す時は「追加して次へ」
        const M = window.App.CreatorMobile;
        const QC = window.App.QuizCheck;
        try {
            const pq = M && M.previewQuestion ? M.previewQuestion() : null;
            const miss = pq && QC ? QC.missing(pq) : [];
            if (miss.length) { if (window.App.Ui) window.App.Ui.showToast(`未完成: ${miss.join('・')}`); return; }
        } catch (err) { /* 見本が作れない時はそのまま */ }
        if (M && M.isMobile() && M.screen === 'edit') { M.next(); return; }
        const C = window.App.Creator;
        const qs = window.App.Data.createdQuestions || [];
        if (C.editingIndex === null) {
            const before = qs.length;
            C.add();
            if (qs.length === before) return;
        } else {
            C.update();
            if (C.editingIndex !== null) return;
        }
        // すぐ問題文へ（前は少し待ってから移していて、その間に打った字が消えた）
        document.getElementById('question-text')?.focus();
        setTimeout(() => { const qt = document.getElementById('question-text'); if (qt && document.activeElement !== qt && !document.querySelector('.qd-ok')) qt.focus(); }, 30);
    },

    // スマホ幅の時、入力欄の文字が16px未満なら16pxにする（ズーム防止）
    enforceMobileSize: function () {
        const M = window.App.CreatorMobile;
        if (!M || !M.isMobile()) return;
        const wrap = document.getElementById('creator-editor-wrap');
        if (!wrap) return;
        wrap.querySelectorAll('input[type="text"], input:not([type]), input[type="number"], textarea, select').forEach(el => {
            const px = parseFloat(getComputedStyle(el).fontSize) || 0;
            if (px < this.MIN_MOBILE_PX) el.style.setProperty('font-size', `${this.MIN_MOBILE_PX}px`, 'important');
        });
    },

    // スマホの入力画面は見やすさ優先 — 見た目（文字の大きさ・色・縦書き・
    // 配置・スキン）は入力欄に映さず、決まった読みやすい形で出す。
    // プレビューは「見る」で確かめる。見た目の反映の後に毎回かける。
    plainEditor: function () {
        const M = window.App.CreatorMobile;
        if (!M || !M.isMobile()) return;
        const C = window.App.Creator;
        const set = (el, props) => { if (el) Object.entries(props).forEach(([k, v]) => el.style.setProperty(k, v, 'important')); };
        const preview = document.getElementById('creator-monitor-preview');
        if (preview) {
            set(preview, { 'background-image': 'none', 'background-color': 'transparent' }); // スマホは外側のカードを作らない（画面の地のまま）
            [...preview.classList].forEach(c => { if (/^(qskin-|cskin|cpal-|cs-framed$|cvf$)/.test(c)) preview.classList.remove(c); });
            preview.removeAttribute('data-frame-title');
        }
        document.querySelector('#creator-monitor-q-area > .qs-num')?.remove();
        set(document.getElementById('creator-monitor-flexwrap'), { 'flex-direction': 'column', 'justify-content': 'flex-start' });
        set(document.getElementById('creator-monitor-q-area'), {
            width: '100%', 'align-self': 'stretch', display: 'flex', 'flex-direction': 'column', 'align-items': 'stretch',
            'justify-content': 'flex-start', 'min-height': '0', 'background-color': 'var(--cm-q-bg, #0b0b0e)', 'border-width': 'var(--cm-q-bw, 1px)', 'border-style': 'solid', // 連想は読むだけの表にするので CSS の変数で消せるように
        });
        // 枠の色と入力中のアンバーは CSS（style_host.css の「入力欄をひと目で分かるように」）に任せる
        const qa0 = document.getElementById('creator-monitor-q-area');
        if (qa0) { qa0.style.removeProperty('border-color'); qa0.style.removeProperty('box-shadow'); }
        set(document.getElementById('creator-form-container'), { position: 'static', width: '100%', 'align-self': 'stretch', flex: '1 1 auto' });
        const title = document.getElementById('question-title');
        set(title, { 'font-size': '16px', 'text-align': 'left' });
        const qText = document.getElementById('question-text');
        if (qText) {
            set(qText, { 'font-size': '18px', color: '#fff', 'text-align': 'left', 'writing-mode': 'horizontal-tb', width: '100%' });
            ['max-height', 'min-height', 'align-self'].forEach(k => qText.style.removeProperty(k));
            if (C && C.fitQuestionTextHeight) {
                // 縦書きの設定でも、入力中は横書きで高さを合わせる
                const d = window.App.Data.currentDesign || {};
                const wm = d.qWritingMode;
                d.qWritingMode = '';
                // 元に無かった時は消して戻す（undefined を残すと保存できなくなる）
                try { C.fitQuestionTextHeight(); } finally { if (wm === undefined) delete d.qWritingMode; else d.qWritingMode = wm; }
            }
        }
        document.querySelectorAll('#creator-form-container .choice-text-input, #creator-form-container .row-input').forEach(el => {
            set(el, { 'font-size': '17px', color: '#fff', 'text-align': 'left', 'line-height': '1.3' });
        });
        const list = document.getElementById('creator-choices-list');
        // 予想のルーレットは候補の一覧を使わない（盤と正解は rank_pick.js の箱 — roulette.js）
        if (list && C && C.rankPick === 'rl') set(list, { display: 'none' });
        else if (list && !(C && C.oxMode)) set(list, { display: 'flex', 'flex-direction': 'column', 'grid-template-columns': 'none' });
        // 選択肢・項目の枠の色（見た目の設定）も入力中は既定の色に
        document.querySelectorAll('#creator-form-container .choice-frame, #creator-form-container .row-frame').forEach(f => {
            f.style.borderColor = 'rgba(255,255,255,0.1)';
            if (f.classList.contains('row-frame')) f.style.background = '';
        });
        this.sectionLabels();
        this.arrangeListControls(true);
        this.segmentSelects(document.getElementById('creator-outside-opts'));
    },

    // PCの問題の入力画面も、テーマの書体・色・飾り・背景は映さない（本番と同じ見た目だと思って編集しないように）。
    //   本番の見た目は「再生」で確かめる。タイトル・ブリッジ・結果の画面は見た目のプレビューなのでそのまま。
    pcPlain: function () {
        const M = window.App.CreatorMobile;
        if (M && M.isMobile()) return;
        const C = window.App.Creator;
        const preview = document.getElementById('creator-monitor-preview');
        if (!preview) return;
        const on = !C || !C.previewSlide || C.previewSlide === 'question';
        preview.classList.toggle('cp-plain', on);
        if (!on) return;
        const set = (el, props) => { if (el) Object.entries(props).forEach(([k, v]) => el.style.setProperty(k, v, 'important')); };
        set(preview, { 'background-image': 'none', 'background-color': 'var(--pc-plain-bg, #111114)' });
        [...preview.classList].forEach(c => { if (/^(qskin-|cskin|cpal-|cs-framed$|cvf$)/.test(c)) preview.classList.remove(c); });
        preview.removeAttribute('data-frame-title');
        document.querySelector('#creator-monitor-q-area > .qs-num')?.remove();
        // テーマの書体・文字の飾りを外す（theme_presets.js applyToElement の印）
        [preview, ...preview.querySelectorAll('.theme-font, .tfx-q, .tfx-c, .tfx-b')].forEach(el => {
            el.classList.remove('theme-font', 'tfx-q', 'tfx-c', 'tfx-b', 'tfx-fill');
        });
        let p = preview.parentElement;
        while (p && p !== document.body) { p.classList.remove('theme-font', 'tfx-q', 'tfx-c', 'tfx-b', 'tfx-fill'); p = p.parentElement; }
        const qa = document.getElementById('creator-monitor-q-area');
        // 入力欄の形（枠・入力中のアンバー）は CSS に任せる。テーマが付けた色だけ消す
        set(qa, { 'background-color': 'var(--pc-q-bg, #0b0b0e)' });
        if (qa) { qa.style.removeProperty('border-color'); qa.style.removeProperty('box-shadow'); }
        const qText = document.getElementById('question-text');
        set(qText, { color: '#fff', 'text-shadow': 'none' });
        document.querySelectorAll('#creator-form-container .choice-text-input, #creator-form-container .row-input').forEach(el => set(el, { color: '#fff', 'text-shadow': 'none' }));
        document.querySelectorAll('#creator-form-container .choice-frame, #creator-form-container .row-frame').forEach(f => {
            f.style.borderColor = 'var(--pc-row-line, rgba(255,255,255,0.12))';
            f.style.background = 'var(--pc-row-bg, #16161a)';
        });
    },

    // スマホでは、選ぶものが少ないプルダウン（2〜3個、または短い言葉の6個まで）を
    // 全部見えるボタンの並びにする。元の select は隠して値を持たせたまま、押したら change を送る。
    segmentSelects: function (root) {
        const M = window.App.CreatorMobile;
        if (!root || !M || !M.isMobile()) return;
        root.querySelectorAll('select').forEach(sel => {
            const opts = [...sel.options];
            const short = opts.every(o => o.text.trim().length <= 5);
            if (opts.length < 2 || !(opts.length <= 3 || (opts.length <= 6 && short))) return;
            const key = opts.map(o => o.value + '=' + o.text).join('|');
            let seg = sel.nextElementSibling;
            // 同じ選択肢で作ってあれば作り直さない（見張り役が自分の書き換えで回り続けないように）
            if (!seg || !seg.classList.contains('seg-from-select') || seg.dataset.key !== key) {
                if (seg && seg.classList.contains('seg-from-select')) seg.remove();
                seg = document.createElement('div');
                seg.className = 'seg-ctl seg-from-select' + (short ? ' seg-short' : '');
                seg.dataset.key = key;
                seg.setAttribute('role', 'radiogroup');
                seg.innerHTML = opts.map(o => `<button type="button" role="radio" data-v="${o.value.replace(/"/g, '&quot;')}">${o.text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</button>`).join('');
                sel.after(seg);
                sel.classList.add('seg-src');
            }
            const sync = () => seg.querySelectorAll('button').forEach(b => {
                const on = b.dataset.v === sel.value;
                b.classList.toggle('on', on);
                b.setAttribute('aria-checked', on);
            });
            sync();
            seg.querySelectorAll('button').forEach(b => {
                b.onclick = () => {
                    if (sel.value === b.dataset.v) return;
                    sel.value = b.dataset.v;
                    sync();
                    sel.dispatchEvent(new Event('input', { bubbles: true }));
                    sel.dispatchEvent(new Event('change', { bubbles: true }));
                };
            });
        });
    },

    // 下から出るパネル（ルール・見た目）は中身をよく描き直すので、描き直されたら切り替えを付け直す
    watchSheet: function () {
        const body = document.getElementById('cm-sheet-body');
        if (!body || this._sheetObserver || !window.MutationObserver) return;
        let queued = false;
        this._sheetObserver = new MutationObserver(() => {
            if (queued) return;
            queued = true;
            requestAnimationFrame(() => { queued = false; this.segmentSelects(body); });
        });
        this._sheetObserver.observe(body, { childList: true, subtree: true });
    },

    // スマホの入力画面はモニターの見た目どおりではないので、操作は意味の近い所に置く:
    // 「＋ ○○を追加」「まとめて貼り付け」は一覧の真下、多答の「通常／ランキング／パネル指名」は一覧の真上。
    // PC に戻ったら（on=false）元の場所（プレビュー直下の行）へ戻す。
    LIST_ADD_IDS: ['choice-add-btn', 'assoc-add-btn', 'multi-add-btn', 'pb-add-btn', 'pb-paste-btn', 'ng-add-btn', 'ng-paste-btn', 'btn-reset-sort-ranks'],
    arrangeListControls: function (on) {
        const flex = document.getElementById('creator-monitor-flexwrap');
        const form = document.getElementById('creator-form-container');
        const outside = document.getElementById('creator-outside-opts');
        if (!flex || !form || !outside) return;
        const M = window.App.CreatorMobile;
        if (on && !(M && M.isMobile())) return;
        const slot = (id, before) => {
            let el = document.getElementById(id);
            if (!el) { el = document.createElement('div'); el.id = id; el.className = 'cm-list-slot'; }
            if (el.parentNode !== flex || el.nextSibling !== before) flex.insertBefore(el, before);
            return el;
        };
        const below = slot('cm-below-list', form.nextSibling);
        // 〇×形式は、書く欄の下の設定の行に（多答の答え方は問題文のすぐ下 — cm-mode-slot）
        const above = slot('cm-above-list', null);
        if (!on) {
            document.getElementById('cm-mode-lbl')?.remove();
            document.getElementById('cm-plus-btn')?.remove();
            document.getElementById('cm-qmore')?.remove();
            const ms = document.getElementById('cm-mode-slot');
            [...above.children, ...below.children, ...(ms ? ms.children : [])].forEach(el => {
                if (el.dataset.cmFrom === 'extra') document.getElementById('creator-options-extra')?.prepend(el);
                else if (el.id !== 'cm-mode-lbl') outside.appendChild(el);
            });
            ms?.remove();
            return;
        }
        // 設定の行の頭: 択一の「〇×形式」、多答の「答え方」（通常／ランキング／パネル指名）
        // 今の形式の切り替えだけ（択一は 〇×形式 のチェックがある時だけ）
        if (!document.getElementById('choice-ox-chk')) document.querySelectorAll('#choice-ox-seg').forEach(el => el.remove());
        const seg = document.querySelector('#creator-view #multi-mode-seg') || document.querySelector('#creator-view #choice-ox-seg');
        let segLbl = document.getElementById('cm-mode-lbl');
        if (seg && !segLbl) { segLbl = document.createElement('span'); segLbl.id = 'cm-mode-lbl'; }
        if (segLbl) segLbl.textContent = seg && seg.dataset.panelStyle ? '作り方' : '答え方'; // パネルは陣取り／ジャンルと点数
        if (seg) seg.setAttribute('aria-label', segLbl.textContent); // 見出し（答え方・作り方）は出さず、読み上げだけに（2026-12-14 持ち主の指示）
        [...above.children].forEach(el => el.remove()); // 前は〇×形式をここ（一番下）に置いていた
        // 書く欄そのものが変わる切り替えは、問題文の上に（2026-12-13 持ち主と決めた。前は問題文のすぐ下）
        //   多答の答え方（通常／ランキング／パネル指名）と「パネルごとに問題を出す」、択一の「通常／〇×」
        const wantSlot = !!seg;
        const qTop = document.getElementById('cm-sec-q') || document.getElementById('creator-monitor-q-area');
        const modeSlot = wantSlot ? slot('cm-mode-slot', qTop && qTop.parentNode === flex ? qTop : (document.getElementById('cm-sec-form') || form)) : document.getElementById('cm-mode-slot');
        if (modeSlot) {
            const qm = document.querySelector('#creator-outside-opts .pb-qmode-wrap, #cm-mode-slot .pb-qmode-wrap');
            const items = [seg, seg && seg.id === 'multi-mode-seg' ? qm : null].filter(Boolean);
            [...modeSlot.children].forEach(el => { if (!items.includes(el)) { if (el.classList.contains('pb-qmode-wrap') || el.id === 'multi-mode-seg' || el.id === 'choice-ox-seg') outside.appendChild(el); else el.remove(); } });
            items.forEach(el => { if (el.parentNode !== modeSlot) modeSlot.appendChild(el); });
            if (!items.length) modeSlot.remove();
        }
        const want = this.LIST_ADD_IDS.map(id => document.getElementById(id)).filter(Boolean);
        // 「＋」— 一問一答と同じく、画像・解説はここから（いつもは問題文と答えだけ）
        // 画像・見出しは問題文の横の「…」へ移した（下の「＋ 画像」はやめた）
        document.getElementById('cm-plus-btn')?.remove();
        const plus = null;
        if (M) M.qMore();
        // 並べ替えの「＋ 項目を追加」は ID が無く、この問題の設定（#creator-options-extra）にある
        const extraAdd = below.querySelector('[data-cm-from="extra"]')
            || [...document.querySelectorAll('#creator-options-extra button')].find(b => b.textContent.trim().startsWith('＋'));
        if (extraAdd) { extraAdd.dataset.cmFrom = 'extra'; want.unshift(extraAdd); }
        if (plus) want.push(plus); // 項目の「＋ ◯◯を追加」と並べると紛らわしいので、右の端に
        // 解説は、書いてある時・書いている時だけ欄を出す。ほかは「＋ ◯◯を追加」の横に「＋ 解説を追加」（2026-12-12 持ち主の案）
        let note = M && M.plainForm() ? M.noteRow() : null;
        const noteIn = note && note.querySelector('textarea');
        const showNote = !!(note && (noteIn.value.trim() || M._noteOpen || document.activeElement === noteIn || (window.App.EditDock && window.App.EditDock.target === noteIn)));
        if (note && !showNote) {
            let nb = document.getElementById('cm-note-add-btn');
            if (!nb) {
                nb = document.createElement('button');
                nb.type = 'button';
                nb.id = 'cm-note-add-btn';
                nb.textContent = '＋ 解説を追加';
                nb.onclick = () => {
                    M._noteOpen = true;
                    this.arrangeListControls(true);
                    const inp = document.querySelector('#cm-note-row textarea');
                    if (!inp) return;
                    if (window.App.EditDock && window.App.EditDock.open) window.App.EditDock.open(inp); else inp.focus();
                };
            }
            want.splice(want.length && want[0].id !== 'btn-reset-sort-ranks' ? 1 : 0, 0, nb); // 「＋ ◯◯を追加」のすぐ右
            note = null;
        }
        [...below.children].forEach(el => { if (!want.includes(el)) el.remove(); });
        want.forEach(el => below.appendChild(el)); // 追加 → 解説 → 貼り付け → その他 → ＋ の順に並べ直す
        // 解説の欄は、一覧の下の段の下に1行で（答えの欄があればその下）
        // どの形式も「書く欄 → 解説 → 設定のスイッチ」の順（2026-12-11 統一）。
        //   正解の欄が下の行にある形式（連想など）はその下、ほかは設定の行の上
        if (note) {
            const anchor = document.getElementById('creator-outside-opts');
            const hasAnswer = !!(anchor && anchor.querySelector('input[type="text"][id$="-answer"]'));
            if (anchor && anchor.parentNode) {
                if (hasAnswer) { if (note.previousElementSibling !== anchor) anchor.after(note); }
                else if (note.nextElementSibling !== anchor) anchor.before(note);
            }
        } else document.getElementById('cm-note-row')?.remove();
    },

    // 何を書く欄かが分かるよう、問題文・答えの欄の上に小さな見出し（スマホだけ表示）
    sectionLabels: function () {
        const flex = document.getElementById('creator-monitor-flexwrap');
        const qArea = document.getElementById('creator-monitor-q-area');
        const form = document.getElementById('creator-form-container');
        if (!flex || !qArea || !form) return;
        const label = (id, before, text) => {
            let el = document.getElementById(id);
            if (!el) { el = document.createElement('div'); el.id = id; el.className = 'cm-sec'; }
            if (el.nextSibling !== before) flex.insertBefore(el, before);
            el.textContent = text;
            el.hidden = !text;
        };
        const C = window.App.Creator;
        const t = (C && C.currentType) || '';
        const PB = window.App.PanelBoard;
        const formText = (PB && PB.board && document.getElementById('pbq-board')) ? 'ジャンルと問題'
            : (PB && PB.active && document.getElementById('pb-list')) ? 'パネル'
            : t === 'numgame' ? 'カード'
            : t.startsWith('ranking') ? '順位と答え'
            : t.startsWith('multi') ? '正解（すべて）'
            : t.startsWith('assoc') ? 'ヒント'
            : t === 'sort' && C && C.rankPick ? (window.App.RankPick ? window.App.RankPick.sectionText() : '候補')
            : t === 'sort' ? (C && C.sortOpenCount === 0 && C.nextSortRank > 1 ? '並べる項目（順番決定）'
                : '並べる項目（正しい順にチェック）')
            : t.startsWith('choice') ? ((C && C.oxMode) ? '正解を選択' : (C && C.choiceSubtype === 'multi') ? 'カード（ドボンに印）' : '選択肢')
            : '';
        // 択一など（一覧の流れの形式）は一問一答と同じく見出しを出さず、欄の中に「問題文」
        const Mo = window.App.CreatorMobile;
        const lt = !!(Mo && Mo.plainForm());
        label('cm-sec-q', qArea, (PB && PB.board) ? '' : lt ? '' : '問題文'); // 盤面の題名は欄の中に（PCと同じ）
        const qt = document.getElementById('question-text');
        if (qt) qt.placeholder = (PB && (PB.board || PB.numbered)) ? 'タイトル' : t.startsWith('assoc') ? window.App.ASSOC_Q : '問題文'; // 連想は空なら決まりの文 // パネルは1行の「タイトル」
        // 一問一答の「見出し」— 問題文の上に出す小さな見出し（ジャンル名など）。
        //   切り替えを「問題文」の横に置き、オンにしても下の欄が押し出されないように
        const chk = document.getElementById('free-title-chk');
        const secQ = document.getElementById('cm-sec-q');
        if (secQ && chk && t.startsWith('free') && lt) {
            // 陣取りなど: 見出しの切り替えは「＋」の中へ（一問一答と同じ）。元の切り替えは隠したまま
            secQ.innerHTML = '';
            const lb = chk.closest('label'); if (lb) { lb.classList.add('cm-title-moved'); lb.style.setProperty('display', 'none', 'important'); }
        } else if (secQ && chk && t.startsWith('free')) {
            const on = chk.checked;
            secQ.innerHTML = `<span>問題文</span><button type="button" class="cm-title-chip${on ? ' on' : ''}">${on ? '見出しを外す' : '＋ 見出し'}</button>`;
            secQ.querySelector('.cm-title-chip').onclick = () => { chk.click(); this.sectionLabels(); };
            const lb = chk.closest('label'); if (lb) { lb.classList.add('cm-title-moved'); lb.style.setProperty('display', 'none', 'important'); }
        }
        // 見出しの欄は「問題文」の見出しの下・問題文の上に
        const ti = document.getElementById('question-title');
        if (ti && secQ && window.App.CreatorMobile && window.App.CreatorMobile.isMobile() && secQ.nextElementSibling !== ti) flex.insertBefore(ti, qArea);
        label('cm-sec-form', form, form.children.length ? formText : '');
        if (window.App.ItemGrid) window.App.ItemGrid.place(); // 縦×横と盤は見出しの上（item_grid.js）
        // 択一: 見出しは「選択肢」、印の四角の上に「正解」（〇×・ダウトは四角の列が無いので出さない）
        const secF = document.getElementById('cm-sec-form');
        if (secF && !secF.hidden && formText === '選択肢') {
            secF.innerHTML = `<span>${formText}</span><span class="cm-sec-right">正解</span>`;
            requestAnimationFrame(() => this.alignSecRight());
            if (!this._secResize) { this._secResize = true; window.addEventListener('resize', () => this.alignSecRight()); }
        }

    },

    // 「正解」の文字を、1行目の印の四角の真上に置く
    alignSecRight: function () {
        const sec = document.getElementById('cm-sec-form');
        const sp = sec && sec.querySelector('.cm-sec-right');
        if (!sp) return;
        const row = document.querySelector('#creator-form-container .choice-row');
        const vis = b => b && b.getClientRects().length && b.getBoundingClientRect().width > 0 && getComputedStyle(b).opacity !== '0';
        const box = row && [row.querySelector('.choice-mark-box'), row.querySelector('.choice-correct-chk')].find(vis);
        if (!box) { sp.style.left = ''; return; }
        const r = box.getBoundingClientRect(), sr = sec.getBoundingClientRect();
        sp.style.left = (r.left + r.width / 2 - sr.left) + 'px';
    },

    init: function () {
        document.addEventListener('keydown', (e) => this.onKeyDown(e), true);
        // 押した瞬間（フォーカスが当たる前）にも大きさを確かめる — 後から
        // 足された選択肢の欄などがズームしないように
        document.addEventListener('touchstart', (e) => {
            const t = e.target;
            if (t && t.matches && t.matches('#creator-editor-wrap input, #creator-editor-wrap textarea, #creator-editor-wrap select')) this.enforceMobileSize();
        }, { passive: true, capture: true });
    },
};

/* =========================================================
 * 下書きの自動保存（PC・スマホ共通）
 * 作成中のセットを数秒ごとにこの端末へ保存しておき、画面の再読み込みや
 * アプリの切り替えで消えても、次に開いた時に復元できるようにする。
 * =======================================================*/
App.CreatorDraft = {
    INTERVAL_MS: 3000,
    _last: null,
    _timer: null,

    key: function () {
        const show = (window.App.State && window.App.State.currentShowId) || sessionStorage.getItem('qs_show_id') || 'local';
        return `qs_draft_${show}`;
    },

    read: function () {
        try {
            const raw = localStorage.getItem(this.key());
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    },

    clear: function () {
        try { localStorage.removeItem(this.key()); } catch (e) { /* noop */ }
        this._last = null;
        // 保存したら「保存していない下書きがあります」の札も消す（保存しても残っていた）
        document.getElementById('cm-draft-banner')?.classList.add('hidden');
    },

    creatorVisible: function () {
        const v = document.getElementById('creator-view');
        return !!(v && !v.classList.contains('hidden'));
    },

    saveNow: function () {
        if (!this.creatorVisible()) return;
        const C = window.App.Creator;
        const qs = window.App.Data.createdQuestions || [];
        if (!qs.length) return;
        let snap;
        try { snap = C.snapshot(); } catch (e) { return; }
        if (snap === this._last) return;
        // 保存した中身のままなら下書きは作らない（保存したあとも下書きが作り直されて、次に開いた時に「保存していない下書き」と出ていた）
        if (C._savedSnapshot && snap === C._savedSnapshot) { this.clear(); return; }
        const packed = window.App.SetImages ? window.App.SetImages.pack(qs) : { questions: qs, images: [] };
        const sel = document.getElementById('creator-q-type');
        const draft = {
            v: 1,
            savedAt: Date.now(),
            title: C.editingTitle || '',
            setId: window.App.State.editingSetId || null,
            groupType: sel ? sel.value : '',
            currentType: C.currentType || '',
            questions: packed.questions,
            images: packed.images,
            design: window.App.Data.currentDesign || {},
            config: window.App.Data.currentConfig || {},
        };
        try {
            localStorage.setItem(this.key(), JSON.stringify(draft));
        } catch (e) {
            // 容量オーバー（背景画像や音が大きい）— 画像・音を外して文字だけでも残す
            try {
                draft.images = [];
                draft.design = { ...draft.design, bgImage: '' };
                draft.noMedia = true;
                localStorage.setItem(this.key(), JSON.stringify(draft));
            } catch (e2) { return; }
        }
        this._last = snap;
    },

    saveSoon: function () {
        clearTimeout(this._soon);
        this._soon = setTimeout(() => this.saveNow(), 300);
    },

    start: function () {
        if (this._timer) return;
        this._timer = setInterval(() => this.saveNow(), this.INTERVAL_MS);
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.saveNow(); });
        window.addEventListener('pagehide', () => this.saveNow());
    },

    // 作成画面を開いた時、同じセットの下書きがあれば復元を勧める
    offer: function (setId) {
        const d = this.read();
        const bar = this.banner();
        if (!bar) return;
        bar.classList.add('hidden');
        if (!d || !Array.isArray(d.questions) || !d.questions.length) return;
        if ((d.setId || null) !== (setId || null)) return;
        // 新しく作る時は、同じ形式の下書きだけ勧める（一問一答の下書きが択一を開いた時に出ていた）
        const sel = document.getElementById('creator-q-type');
        if (!setId && d.groupType && sel && sel.value && d.groupType !== sel.value) return;
        const when = new Date(d.savedAt);
        const hhmm = `${when.getMonth() + 1}/${when.getDate()} ${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`;
        bar.querySelector('.cm-draft-text').textContent =
            `保存していない下書きがあります（${d.title ? `「${d.title}」` : ''}${d.questions.length}問・${hhmm}）`;
        bar.classList.remove('hidden');
        bar.querySelector('[data-draft="restore"]').onclick = () => { this.restore(d); bar.classList.add('hidden'); };
        bar.querySelector('[data-draft="discard"]').onclick = async () => {
            if (!(await window.App.Dialog.confirm('下書きを削除しますか？', { ok: '削除する', danger: true }))) return;
            this.clear();
            bar.classList.add('hidden');
        };
    },

    banner: function () {
        let bar = document.getElementById('cm-draft-banner');
        if (bar) return bar;
        const view = document.getElementById('creator-view');
        if (!view) return null;
        bar = document.createElement('div');
        bar.id = 'cm-draft-banner';
        bar.className = 'hidden';
        bar.innerHTML = `
            <span class="cm-draft-text"></span>
            <span class="cm-draft-actions">
                <button type="button" class="cm-ghost-btn" data-draft="discard">削除</button>
                <button type="button" class="cm-ghost-btn cm-primary-outline" data-draft="restore">復元する</button>
            </span>`;
        const header = view.querySelector('.view-header');
        if (header && header.nextSibling) view.insertBefore(bar, header.nextSibling); else view.prepend(bar);
        return bar;
    },

    restore: function (d) {
        const C = window.App.Creator;
        const qs = window.App.SetImages ? window.App.SetImages.unpack(d.questions || [], d.images || []) : (d.questions || []);
        window.App.Data.createdQuestions = qs;
        window.App.Data.currentDesign = d.design || window.App.Data.currentDesign;
        window.App.Data.currentConfig = (window.App.Config && window.App.Config.upgradeBuzz(d.config)) || window.App.Data.currentConfig;
        C.editingTitle = d.title || '';
        window.App.State.editingSetId = d.setId || null;
        C.renderSetTitle();
        const sel = document.getElementById('creator-q-type');
        if (sel && d.groupType) {
            sel.value = d.groupType;
            sel.disabled = true;
            document.getElementById('creator-type-locked-msg')?.classList.remove('hidden');
        }
        C.editingIndex = null;
        C.renderForm(d.currentType || (qs[0] && qs[0].type) || 'choice_single');
        C.renderList();
        if (window.App.Themes && window.App.Data.currentDesign) window.App.Themes.ensureFont(window.App.Data.currentDesign.fontFamily);
        C.applyDesignToPreview();
        // 復元しただけでは「保存済み」ではない — 離れる時の確認は出す
        C._savedSnapshot = null;
        this._last = null;
        window.App.Ui.showToast(d.noMedia ? '下書きを復元しました（背景画像・問題の画像・音は容量の都合で保存されていません）' : '下書きを復元しました');
        if (App.CreatorMobile.isMobile()) App.CreatorMobile.showList();
    },
};

/* ---------------------------------------------------------
 * App.Creator への差し込み（元の関数を呼んだ後にスマホ版を更新）
 * ------------------------------------------------------- */
(function hookCreator() {
    const C = window.App.Creator;
    if (!C) return;
    const after = (name, fn) => {
        const orig = C[name];
        if (typeof orig !== 'function') return;
        C[name] = function () {
            const r = orig.apply(this, arguments);
            try { fn.apply(this, arguments); } catch (e) { console.warn('creator_mobile hook', name, e); }
            return r;
        };
    };
    after('init', function () { App.CreatorDraft.offer(null); });
    // 形式を決めて開いた時は、形式が決まってから勧め直す（違う形式の下書きは出さない）
    after('initWithType', function () { App.CreatorDraft.offer(null); });
    after('initWithType', function () { App.CreatorMobile.onOpen({ fresh: true }); });
    after('loadSet', function (key) { App.CreatorMobile.onOpen({ fresh: false }); App.CreatorDraft.offer(key); });
    after('renderList', function () {
        const M = App.CreatorMobile;
        if (M.isMobile() && M.screen === 'list') M.renderList();
        App.CreatorDraft.saveSoon();
    });
    after('applyDesignToPreview', function () { App.CreatorMobile.renderSheetStage(); App.CreatorInput.enforceMobileSize(); });
    after('updateRowSizes', function () { App.CreatorInput.enforceMobileSize(); });
    // パネル指名などは描き直しの後にボタンを足すので、並べ替えも一拍おいてから
    after('renderForm', function () {
        setTimeout(() => {
            App.CreatorInput.enforceMobileSize();
            App.CreatorInput.arrangeListControls(true);
            // パネルの盤面に切り替わった時など、見出しとボタンの文言を合わせ直す
            const M = App.CreatorMobile;
            if (M.isMobile() && M.screen === 'edit') M.renderEditHead();
        }, 0);
    });
    after('renderRulesSection', function () { App.CreatorDraft.saveSoon(); });
    // まとめて貼り付けで追加できたら、パネルを閉じて一覧で見せる（増えていなければ直す所があるので開いたまま）
    after('runBulkAdd', function () {
        const M = App.CreatorMobile;
        if (M._sheet === 'bulk' && (window.App.Data.createdQuestions || []).length > (M._bulkBefore || 0)) M.closeSheet();
    });
    // 描き直すとボタンは元の場所に作り直されるので、前に一覧の上下へ移した古いものは先に片付ける
    const origRender = C.renderForm;
    if (typeof origRender === 'function') {
        C.renderForm = function () {
            ['cm-above-list', 'cm-below-list'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
            return origRender.apply(this, arguments);
        };
    }

})();

document.addEventListener('DOMContentLoaded', () => {
    App.CreatorDraft.start();
    App.CreatorInput.init();
    // ほかのファイル（スキン・枠・パネル）も見た目の反映に足しているので、
    // 全部読み込んだ後に一番外側から包み、最後にスマホの見やすい形に戻す
    const C = window.App.Creator;
    if (C && typeof C.applyDesignToPreview === 'function') {
        const orig = C.applyDesignToPreview;
        C.applyDesignToPreview = function () {
            const r = orig.apply(this, arguments);
            try { App.CreatorInput.plainEditor(); } catch (e) { console.warn('plainEditor', e); }
            try { App.CreatorInput.pcPlain(); } catch (e) { console.warn('pcPlain', e); }
            return r;
        };
    }
    // 作成画面以外を開いた時は、スマホ版の下部バーを消す
    const ui = window.App.Ui;
    if (ui && typeof ui.showView === 'function' && !ui._cmHooked) {
        const orig = ui.showView;
        ui.showView = function () {
            const r = orig.apply(this, arguments);
            const v = document.getElementById('creator-view');
            document.body.classList.toggle('cm-creator-active', !!(v && !v.classList.contains('hidden') && App.CreatorMobile.isMobile()));
            if (v && v.classList.contains('hidden')) { App.CreatorMobile.closeSheet(); App.CreatorMobile.closePreview(); }
            return r;
        };
        ui._cmHooked = true;
    }
});

/* ---------------------------------------------------------
 * スマホの入力画面: 選択肢などの欄を押したら、画面は動かさず、
 * 書く欄だけをキーボードの真上に出す（2026-12-11 持ち主の希望。前は欄が見える所まで画面ごと上がっていた）
 *   書いた文字は元の欄にそのまま写す（input を流すので、ほかの動きは今まで通り）
 *   最初は画面の一番上に出して入力を始め（端末が画面を動かさない）、キーボードが出たらその真上へ移す
 * ------------------------------------------------------- */
window.App.EditDock = {
    SEL: '#creator-view.cm-on.cm-edit :is(#creator-form-container textarea.choice-text-input, #creator-form-container textarea.row-input, #creator-form-container .pb-row input[type="text"], #cm-note-row textarea, #creator-outside-opts :is(input[type="text"], textarea)[id$="-answer"])',
    target: null,

    init: function () {
        if (this._on) return;
        this._on = true;
        let sx = 0, sy = 0, moved = false;
        document.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; moved = false; }, { passive: true, capture: true });
        document.addEventListener('touchmove', (e) => { const t = e.touches[0]; if (Math.abs(t.clientX - sx) > 10 || Math.abs(t.clientY - sy) > 10) moved = true; }, { passive: true, capture: true });
        document.addEventListener('touchend', (e) => {
            if (moved) return;
            const el = e.target.closest && e.target.closest(this.SEL);
            if (!el || el.readOnly || el.disabled) return;
            // 連想は問題の表ごと浮かせて書く（creator_script.js popEdit）
            if (App.CreatorScript && App.CreatorScript.popOn && App.CreatorScript.popOn()) return;
            e.preventDefault(); // 元の欄には入らない（入ると端末が画面を動かす）
            this.open(el);
        }, { capture: true });
        if (window.visualViewport) {
            const pl = () => this.place();
            window.visualViewport.addEventListener('resize', pl);
            window.visualViewport.addEventListener('scroll', pl);
        }
    },

    fields: function () {
        return [...document.querySelectorAll(this.SEL)].filter(el => el.offsetParent && !el.readOnly && !el.disabled);
    },

    labelOf: function (el) {
        const lbl = el.closest('label');
        if (lbl && !el.closest('.choice-row, .sort-row, .multi-row, .assoc-row, .pb-row')) return (lbl.querySelector('span')?.textContent || '').trim();
        const row = el.closest('.choice-row, .sort-row, .multi-row, .assoc-row, .pb-row');
        let letter = (row?.querySelector('.choice-label-text, .row-label')?.textContent || '').trim();
        if (!letter && row?.classList.contains('multi-row')) letter = String([...row.parentElement.children].filter(r => r.classList.contains('multi-row')).indexOf(row) + 1); // 多答の番号は見た目だけ（::before）
        const kind = row?.classList.contains('choice-row') ? '選択肢'
            : row?.classList.contains('sort-row') ? '並べる項目'
            : row?.classList.contains('assoc-row') ? 'ヒント'
            : row?.classList.contains('pb-row') ? (el.placeholder || 'パネル') : row?.classList.contains('multi-row') ? '正解' : '答え';
        return `${kind} ${letter}`.trim();
    },

    build: function () {
        let d = document.getElementById('edit-dock');
        if (d) return d;
        d = document.createElement('div');
        d.id = 'edit-dock';
        d.className = 'hidden';
        d.innerHTML = `<div class="ed-lbl"></div>
            <div class="ed-row"><input type="text" class="ed-in" autocomplete="off" enterkeyhint="next"><button type="button" class="ed-next">次へ</button><button type="button" class="ed-done">完了</button></div>`;
        document.body.appendChild(d);
        const inp = d.querySelector('.ed-in');
        inp.addEventListener('input', () => {
            const t = this.target;
            if (!t) return;
            t.value = inp.value;
            t.dispatchEvent(new Event('input', { bubbles: true }));
        });
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.next(); } });
        inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) this.close(); }, 120));
        // ボタンを押しても書く欄からフォーカスを外さない（キーボードを閉じない）
        d.querySelectorAll('button').forEach(b => b.addEventListener('mousedown', (e) => e.preventDefault()));
        d.querySelector('.ed-next').addEventListener('touchend', (e) => { e.preventDefault(); this.next(); });
        d.querySelector('.ed-next').onclick = () => this.next();
        d.querySelector('.ed-done').addEventListener('touchend', (e) => { e.preventDefault(); inp.blur(); });
        d.querySelector('.ed-done').onclick = () => inp.blur();
        return d;
    },

    open: function (el) {
        const d = this.build();
        const inp = d.querySelector('.ed-in');
        if (this.target && this.target !== el) this.finish(this.target);
        this.target = el;
        el.closest('.choice-row, .sort-row, .multi-row, .assoc-row, .pb-row, label')?.classList.add('ed-editing');
        d.querySelector('.ed-lbl').textContent = this.labelOf(el);
        inp.value = el.value;
        inp.placeholder = (el.placeholder || '').trim();
        const list = this.fields();
        const last = list.indexOf(el) === list.length - 1;
        d.querySelector('.ed-next').classList.toggle('hidden', last);
        inp.setAttribute('enterkeyhint', last ? 'done' : 'next');
        const wasOpen = !d.classList.contains('hidden');
        d.classList.remove('hidden');
        // 押した時は画面の上に透明で置く（画面の外に置くと、iPhone がそこを見せようとして画面ごと動かしてしまう）。
        //   キーボードが出る合図で、下から上がってくる（place）
        if (!wasOpen) {
            d.classList.remove('ed-rise'); d.classList.add('ed-wait'); d.style.transform = 'translateY(0)';
            const se = document.scrollingElement || document.documentElement;
            this._sy = se.scrollTop; this._openAt = Date.now();
        }
        inp.focus();
        const len = inp.value.length;
        try { inp.setSelectionRange(len, len); } catch (e) { /* noop */ }
        clearTimeout(this._t);
        // キーボードが出たら真上へ（出ない端末・PCは少し待って画面の下へ）
        this._t = setTimeout(() => this.place(true), 450);
        this.place();
    },

    place: function (force) {
        const d = document.getElementById('edit-dock');
        if (!d || d.classList.contains('hidden')) return;
        const vv = window.visualViewport;
        const h = vv ? vv.height : window.innerHeight;
        const top = vv ? vv.offsetTop : 0;
        const kb = vv && vv.height < window.innerHeight * 0.85;
        if (!kb && !force && d.classList.contains('ed-wait')) return;
        // 開いた直後に iPhone が画面を動かしても、元の位置に戻す（書く欄だけが動く）
        const se = document.scrollingElement || document.documentElement;
        if (this._openAt && Date.now() - this._openAt < 1200 && se.scrollTop !== this._sy) se.scrollTop = this._sy;
        const y = Math.max(0, top + h - d.offsetHeight);
        if (d.classList.contains('ed-wait')) {
            // iPhone は上がり始めた時点で最後の高さを知らせるので、少し下（キーボードの裏）から上がってくる
            d.classList.remove('ed-rise');
            d.style.transform = `translateY(${y + d.offsetHeight + 24}px)`;
            void d.offsetHeight;
            d.classList.remove('ed-wait');
            d.classList.add('ed-rise');
            clearTimeout(this._tr);
            this._tr = setTimeout(() => d.classList.remove('ed-rise'), 450);
        }
        d.style.transform = `translateY(${y}px)`;
    },

    finish: function (el) {
        el.closest('.ed-editing')?.classList.remove('ed-editing');
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur'));
    },

    next: function () {
        const list = this.fields();
        const i = list.indexOf(this.target);
        const n = list[i + 1];
        if (n) this.open(n);
        else document.querySelector('#edit-dock .ed-in')?.blur();
    },

    close: function () {
        const d = document.getElementById('edit-dock');
        if (!d || d.classList.contains('hidden')) return;
        d.classList.add('hidden');
        clearTimeout(this._t);
        const t = this.target;
        if (t) this.finish(t);
        this.target = null;
        // 解説を開いたが何も書かずに閉じた時は、欄をしまって「＋ 解説を追加」に戻す
        //   （書いた時は中身があるので欄のまま。次の問題では空なので、また「＋ 解説を追加」）
        if (t && t.closest('#cm-note-row')) {
            const M = window.App.CreatorMobile;
            if (M) M._noteOpen = false;
            if (!t.value.trim()) window.App.CreatorInput && window.App.CreatorInput.arrangeListControls(true);
        }
    },
};
document.addEventListener('DOMContentLoaded', () => window.App.EditDock.init());
