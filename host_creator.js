/* =========================================================
 * host_creator.js (v112: Modal UI Implementation)
 * =======================================================*/

// ★ 安全装置
window.App = window.App || {};

// 連想の問題文: 空か正解と同じなら決まりの文（答えを先に見せない。モニター・解答者・司会者・作る画面で同じ文）
window.App.ASSOC_Q = 'ヒントから連想されるものは？';
window.App.assocQ = function (q) {
    if (!q || !/^assoc/.test(q.type || '')) return q ? q.q : '';
    const t = String(q.q || '').trim();
    const corr = (Array.isArray(q.correct) ? q.correct : [q.correct]).map(v => String(v == null ? '' : v).trim());
    return (!t || corr.includes(t)) ? window.App.ASSOC_Q : q.q;
};

window.App.Creator = {
    editingIndex: null,
    editingTitle: "",
    currentLetterSteps: [],
    nextSortRank: 1, // For interactive sorting

    // 前に開いていたセットの画面の様子を残さない（まとめ作成の欄・ルールの詳細設定から始まっていた 2026-12-19 持ち主の通し試し）
    resetPanels: function () {
        this.editSubTab = 'home';
        this.rulesSubTab = 'main';
        // PCの右の欄は、ルールもデザインも見出しをたたんだ所から（2026-12-31 持ち主）
        window.App.Fold.clear();
        this._bulkDraft = {}; // まとめ作成の書きかけ（別のセットへ持ち込まない）
        this._bulkSkip = null;
        const D = window.App.CreatorDesktop;
        if (D && D.syncBulk) try { D.syncBulk(); } catch (e) { /* noop */ }
    },

    init: function () {
        this.resetPanels();
        this.previewSlide = 'question'; // プレビューは問題の画面から始める
        this.editingIndex = null;
        this.editingTitle = "";
        this.renderSetTitle();
        this.activeInlinePanel = null;
        this._savedSnapshot = null;
        this.currentType = null;
        this.multiCorrect = false;
        this.oxMode = false;
        this.titleEnabled = false;
        window.App.Data.createdQuestions = [];
        this.insertAt = null;
        if (window.App.SetSend) { window.App.SetSend.picking = false; window.App.SetSend.picked = []; }
        window.App.Data.currentConfig = window.App.Config
            ? JSON.parse(JSON.stringify(window.App.Config.DEFAULT_CONFIG))
            : {};
        window.App.Data.currentDesign = window.App.Design
            ? JSON.parse(JSON.stringify(window.App.Design.defaultsWithSavedSounds()))
            : {};
        // 新しいセットは、番組のテーマ「夜の特番」で始める（選び忘れても黒い画面にならない。2027-01-01 持ち主）。前に保存したセットは loadSet が読むので変わらない
        if (window.App.Themes) window.App.Themes.apply(window.App.Data.currentDesign, 'golden');
        // 音はセットごと。新しいセットは最初からある音で始める（2026-12-29 持ち主。sound_scenes.js）
        window.App.Sound.fresh(window.App.Data.currentDesign);
        window.App.State.editingSetId = null;
        this.currentLetterSteps = [];

        const showIdEl = document.getElementById('creator-show-id');
        if (showIdEl) showIdEl.textContent = window.App.State.currentShowId || '---';

        const btnSave = document.getElementById('save-to-cloud-btn');
        if (btnSave) btnSave.textContent = APP_TEXT.Creator.BtnSave;

        this.setupTypeSelect();

        // Reset type selector to blank on every init
        const sel = document.getElementById('creator-q-type');
        const subArea = document.getElementById('creator-q-subtype-area');
        const subSel = document.getElementById('creator-q-subtype');
        if (sel) {
            sel.value = "";
            sel.disabled = false;
            subSel.disabled = false;
            subArea.classList.add('hidden');
            document.getElementById('creator-type-locked-msg').classList.add('hidden');
            document.getElementById('creator-form-container').innerHTML = '';
        }

        this.resetForm();
        this.renderList();
        window.App.Ui.showView(window.App.Ui.views.creator);
    },

    initWithType: function (type) {
        this.init();
        const sel = document.getElementById('creator-q-type');
        if (sel && type) {
            sel.value = type;
            // Group types ('free', 'choice', 'multi_group', 'assoc_group',
            // 'num_group') aren't renderable on their own — they need a
            // resolved leaf subtype. renderForm(type) only handles this
            // correctly for 'choice' (via its internal choiceSubtype
            // default); every other group type would render blank and
            // leave #creator-opt-subtype unselected. Resolve to each
            // group's default subtype up front instead.
            const groupDefaults = {
                // 解答形式は口頭がデフォルト
                free: 'free_oral',
                choice: 'choice_single',
                multi_group: 'multi_oral',
                assoc_group: 'assoc_oral',
                num_group: 'numgame',
                dobon: 'choice_multi'
            };
            // 一問一答は、問題文を画面の真ん中に大きく出すのを最初の見た目に（上に小さく出て下が空き、さびしく見えた）
            if (type === 'free') {
                const d = window.App.Data.currentDesign || (window.App.Data.currentDesign = {});
                d.layout = 'center';
                d.qFontSize = '9vh';
                d.qVAlign = 'middle';
            }
            this.renderForm(groupDefaults[type] || type);
            // 問題を書くところから始める（「この問題」）— デザインは書き終えてから触れば良い
            if (window.App.Design) window.App.Design._activeDesignTab = 'text';
            this.toggleInlinePanel('edit');
        }
    },

    setupTypeSelect: function () {
        const sel = document.getElementById('creator-q-type');
        const subArea = document.getElementById('creator-q-subtype-area');
        const subSel = document.getElementById('creator-q-subtype');
        if (!sel || sel.options.length > 0) return;

        const mainTypes = [
            { v: 'free', t: APP_TEXT.Creator.TypeFree },
            { v: 'choice', t: APP_TEXT.Creator.TypeChoice },
            { v: 'sort', t: APP_TEXT.Creator.TypeSort },
            { v: 'dobon', t: 'ドボン' },
            { v: 'multi_group', t: APP_TEXT.Creator.TypeMulti },
            { v: 'assoc_group', t: APP_TEXT.Creator.TypeAssoc },
            { v: 'num_group', t: '数字予想' },
            { v: 'deck', t: 'フリー' } // 前に作ったセットと下書きを開く時だけ（「新しいセット」には並べない）
        ];

        const placeholder = document.createElement('option');
        placeholder.value = "";
        placeholder.textContent = "----問題形式を選んでください----";
        placeholder.disabled = false;
        placeholder.selected = true;
        sel.appendChild(placeholder);

        mainTypes.forEach(o => {
            const el = document.createElement('option');
            el.value = o.v;
            el.textContent = o.t;
            sel.appendChild(el);
        });

        // Use global shared logic to build subItems
        const getSubItems = (mainVal) => {
            if (mainVal === 'free') return [
                { v: 'free_oral', t: APP_TEXT.Creator.TypeFreeOral },
                { v: 'free_written', t: APP_TEXT.Creator.TypeFreeWritten }
            ];
            if (mainVal === 'multi_group') return [
                { v: 'multi_oral', t: APP_TEXT.Creator.TypeMultiOral },
                { v: 'multi_written', t: APP_TEXT.Creator.TypeMultiWritten },
                { v: 'ranking_oral', t: APP_TEXT.Creator.TypeRankingOral },
                { v: 'ranking_written', t: APP_TEXT.Creator.TypeRankingWritten }
            ];
            if (mainVal === 'choice') return [
                { v: 'choice_single', t: "2-1) 単一解答" }
            ];
            if (mainVal === 'assoc_group') return [
                { v: 'assoc_oral', t: APP_TEXT.Creator.TypeAssocOral },
                { v: 'assoc_written', t: APP_TEXT.Creator.TypeAssocWritten }
            ];
            if (mainVal === 'num_group') return [
                { v: 'numgame', t: 'カウントアップ' }
            ];
            return [];
        };

        const updateSubTypes = (mainVal) => {
            subSel.innerHTML = '';
            let subItems = getSubItems(mainVal);

            subItems.forEach(o => {
                const el = document.createElement('option');
                el.value = o.v;
                el.textContent = o.t;
                subSel.appendChild(el);
            });
        };

        sel.onchange = (e) => {
            const val = e.target.value;
            if (!val) {
                subArea.classList.add('hidden');
                document.getElementById('creator-form-container').innerHTML = '';
                return;
            }
            if (val === 'free' || val === 'multi_group' || val === 'choice' || val === 'assoc_group' || val === 'num_group') {
                updateSubTypes(val);
                subArea.classList.remove('hidden');
                this.renderForm(subSel.value);
            } else {
                subArea.classList.add('hidden');
                this.renderForm(val);
            }
        };

        subSel.onchange = (e) => {
            this.renderForm(e.target.value);
        };
    },

    loadSet: function (key, item) {
        this.resetPanels();
        this.insertAt = null;
        if (window.App.SetSend) { window.App.SetSend.picking = false; window.App.SetSend.picked = []; } // 別のセットを開いたら、選ぶのは終わり
        window.App.State.editingSetId = key;
        this.editingTitle = item.title || "";
        this.renderSetTitle();
        this.previewSlide = 'question'; // セットを開いたらプレビューは問題の画面から
        // init() を通らないので、ヘッダーの番組IDもここで表示する
        const showIdEl = document.getElementById('creator-show-id');
        if (showIdEl) showIdEl.textContent = window.App.State.currentShowId || '---';
        item.questions = window.App.SetImages.unpack(item.questions || [], item.images).map(q => (window.App.PanelBoard ? window.App.PanelBoard.fresh(q) : q));
        delete item.images;
        window.App.Data.currentConfig = window.App.Config
            ? { ...JSON.parse(JSON.stringify(window.App.Config.DEFAULT_CONFIG)), ...window.App.Config.upgradeBuzz({ ...(item.config || {}) }) }
            : (item.config || {});
        item.questions = window.App.Sudden.open(item.questions, window.App.Data.currentConfig); // 前の「サドンデス用 ◯問」は、問題の印に
        window.App.Data.createdQuestions = item.questions;

        // Design is shared across the whole set (Creator.save() copies one
        // design object onto every question that doesn't already have its
        // own) — seed the editor from the first question's design/layout/align.
        const firstQForDesign = (item.questions || [])[0] || { design: item.design || {} };
        window.App.Data.currentDesign = window.App.Design
            ? { ...JSON.parse(JSON.stringify(window.App.Design.defaultsWithSavedSounds())), ...(firstQForDesign.design || {}) }
            : (firstQForDesign.design || {});
        if (item.design && item.design.own) window.App.Data.currentDesign.own = item.design.own;
        if (window.App.Themes) window.App.Themes.fresh(window.App.Data.currentDesign); // 前の番組のテーマは今の見た目に
        window.App.Data.currentDesign.layout = firstQForDesign.layout || window.App.Data.currentDesign.layout || 'standard';
        window.App.Data.currentDesign.align = firstQForDesign.align || window.App.Data.currentDesign.align || 'center';
        window.App.Data.currentDesign.cAlign = firstQForDesign.cAlign || window.App.Data.currentDesign.cAlign || 'left';
        // 文字の小/中/大を共通の大きさに読み替える（保存済みの確認用スナップ
        // ショットより前に — 開いただけで「未保存」扱いにならないように）
        if (window.App.Design) window.App.Design.normalizeFontSizes(window.App.Data.currentDesign);
        // 前のセット（音をセットで持つ前）は、前のサウンド編集の音を写してセットの音にする（鳴る音は同じ）
        if (window.App.Sound) window.App.Sound.own(window.App.Data.currentDesign);

        const btnSave = document.getElementById('save-to-cloud-btn');
        if (btnSave) btnSave.textContent = APP_TEXT.Creator.BtnUpdate;

        this.setupTypeSelect();

        // Resolve to the same leaf-type strings renderForm()/initWithType()
        // use, and render through renderForm() directly — this used to only
        // populate the legacy #creator-q-subtype select (dead since the
        // card-based picker/getData() switched to #creator-opt-subtype
        // earlier this session) and rely on resetForm() to figure the type
        // out from it, which left #creator-opt-subtype unpopulated and made
        // editing a saved set render the wrong (or a blank/default) form.
        const sel = document.getElementById('creator-q-type');
        let resolvedType = 'choice_single';

        if (window.App.Data.createdQuestions.length > 0) {
            const firstQ = window.App.Data.createdQuestions[0];
            const type = firstQ.type;

            if (window.App.Deck.on(window.App.Data.currentConfig)) { // 画面ごとに種類が違うので、セットの印で決める
                sel.value = resolvedType = 'deck';
            } else if (type.startsWith('choice')) {
                const isDobonSet = (firstQ.multi || firstQ.mode === 'multi');
                sel.value = isDobonSet ? 'dobon' : 'choice';
                resolvedType = isDobonSet ? 'choice_multi' : 'choice_single';
            } else if (type.startsWith('free') || type === 'letter_select') {
                sel.value = 'free';
                resolvedType = type;
            } else if (type.startsWith('multi') || type.startsWith('ranking')) {
                sel.value = 'multi_group';
                resolvedType = type;
            } else if (type.startsWith('assoc')) {
                sel.value = 'assoc_group';
                resolvedType = type;
            } else if (type === 'blackjack' || type === 'numgame') {
                sel.value = 'num_group';
                resolvedType = type;
            } else {
                sel.value = type; // e.g. 'sort' — no subtype of its own
                resolvedType = type;
            }

            sel.disabled = true;
            document.getElementById('creator-type-locked-msg').classList.remove('hidden');
        } else {
            sel.disabled = false;
            document.getElementById('creator-type-locked-msg').classList.add('hidden');
            if (item.formType) resolvedType = item.formType;
        }

        this.editingIndex = null;
        this.qNumText = '';
        this.qReveal = {};
        // 新しい問題の欄・見出しも空に（前は前のセットで開いていた問題文が残り、開いただけで「保存していない変更があります」と出た 2026-12-26 2択ビーチフラッグ・12/28 持ち主）
        this.currentLetterSteps = [];
        ['question-text', 'question-title'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        const formTitle = document.getElementById('creator-form-title');
        if (formTitle) formTitle.textContent = APP_TEXT.Creator.HeadingNewQ;
        document.getElementById('add-question-btn')?.classList.remove('hidden');
        if (this.syncActionLabels) this.syncActionLabels();
        this.renderForm(resolvedType);
        this.renderList();
        window.App.Ui.showView(window.App.Ui.views.creator);
        this.activeInlinePanel = null;
        if (window.App.Design) window.App.Design._activeDesignTab = 'text';
        // 過去に作成した問題を編集する時は、真っ先に「どの問題を編集する
        // か」を選べるようリスト編集タブを既定にする（新規作成時は
        // 従来通りデザイン/テキストのまま — initWithType() 側）。
        this.toggleInlinePanel('list');
        // 開いた直後の状態を「保存済み」として覚えておく — 何も変えずに
        // 戻る時まで未保存の確認を出さないため（hasUnsavedWork 参照）。
        this._savedSnapshot = this.snapshot();
    },

    // 左上の見出しにセット名を出す（長い時は CSS で…省略）。タップで変更。
    renderSetTitle: function () {
        const el = document.getElementById('creator-set-title');
        if (!el) return;
        const name = (this.editingTitle || '').trim();
        // 名前の後ろに鉛筆の線アイコン（タップで変更できると分かるように）
        el.textContent = name || 'セット名を入力';
        el.insertAdjacentHTML('beforeend', ` <span style="display:inline-flex; vertical-align:-2px; opacity:0.7;">${window.App.Icons.svg('pencil', 14)}</span>`);
        el.style.color = name ? '' : '#6b6b74';
        el.onclick = () => this.editSetTitle();
    },

    editSetTitle: async function () {
        const name = await window.App.Dialog.prompt('セット名', this.editingTitle || '');
        if (name === null) return; // キャンセル
        this.editingTitle = name.trim();
        this.renderSetTitle();
        if (this.previewSlide === 'title') this.updateRealStage();
    },

    // 問題文の入力欄の高さを中身の行数に合わせる — 既定の2行分の高さの
    // ままだと、1行の問題文が欄の上の行に寄り、枠の上下「中央/下」に
    // しても文字が上に見えていた
    fitQuestionTextHeight: function () {
        const el = document.getElementById('question-text');
        if (!el) return;
        if (((window.App.Data.currentDesign || {}).qWritingMode) === 'vertical') return; // 縦書きは枠いっぱい
        // 高さは px で固定せず行数（rows）で合わせる — 文字サイズが後から
        // 変わっても（プレビューが表示された時の換算など）高さが自動で追従する
        el.style.setProperty('height', 'auto', 'important');
        el.rows = 1;
        if (el.scrollHeight > 0) {
            const cs = getComputedStyle(el);
            const lh = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) * 1.3) || 20;
            el.rows = Math.max(1, Math.round(el.scrollHeight / lh));
        }
    },

    snapshot: function () {
        // 画像・音声は参照に置き換えてから比べる — 元に戻した状態だと
        // 数MBのBGMが問題数分つながり、文字列の上限を超えて落ちる
        return JSON.stringify({
            t: this.editingTitle || '',
            q: window.App.SetImages.pack(window.App.Data.createdQuestions || []),
            d: window.App.Data.currentDesign || {},
            c: window.App.Data.currentConfig || {}
        }, (k, v) => {
            // 中身の同じ問題を、開いて閉じただけで「変わった」としないよう、空の値・既定の値は数えない
            //   （スマホで問題を開いて戻ると、空の欄が null・既定の「1つ選ぶ」「並びを混ぜる」などが書き足されていた）
            if (k === 'shuffle') return v === false ? false : undefined; // 並びを混ぜるのが既定 — 混ぜない時だけ数える
            if (v === null || v === undefined || v === '' || v === false) return undefined;
            if (k === 'mode' && v === 'single') return undefined;
            return v;
        });
    },

    // 「リストに追加」「リストを保存する」を押し忘れたまま画面を離れる
    // と内容が消えてしまう — 離れる前に確認を出すかどうかの判定に使う
    // （host_core.js の戻るボタン / 下の beforeunload 両方から参照）。
    // 今書きかけの問題文があるか、リスト（＋デザイン/ルール）が最後に
    // 保存・読み込みした時から変わっていれば「保存されていない状態」と
    // みなす。保存済みのセットを開いて何も変えずに戻る時は確認しない。
    hasUnsavedWork: function () {
        const bp = this.bulkPending();
        if (bp && bp.n && bp.text !== this._bulkSkip) return true; // まとめ作成に貼って、まだ追加していない
        const qs = window.App.Data.createdQuestions || [];
        const qTextEl = document.getElementById('question-text');
        const qText = qTextEl ? qTextEl.value.trim() : '';
        if (this.editingIndex === null) {
            if (qText !== '' || this.hasDraftQ()) return true; // 画像だけの問題も書きかけ（離れる前に確かめる）
        } else {
            // 既存の問題を編集中 — 問題文が元のままなら書きかけではない
            const cur = qs[this.editingIndex];
            if (cur && qText !== String(cur.q || '').trim()) return true;
        }
        if (this._savedSnapshot) return this.snapshot() !== this._savedSnapshot;
        return qs.length > 0;
    },

    resetForm: function () {
        this.editingIndex = null;
        this.currentLetterSteps = [];

        document.getElementById('creator-form-title').textContent = APP_TEXT.Creator.HeadingNewQ;
        document.getElementById('add-question-btn')?.classList.remove('hidden');
        this.syncActionLabels();
        document.getElementById('question-text').value = '';

        const sel = document.getElementById('creator-q-type');
        // Same fix as getData(): #creator-q-subtype is a dead legacy element
        // the card-based picker never updates. Read the subtype that's
        // actually in effect (#creator-opt-subtype, still holding the value
        // from the question just added) so the next question keeps the same
        // style instead of falling through to a blank/default form.
        const subSel = document.getElementById('creator-opt-subtype') || document.getElementById('creator-q-subtype');
        const groupDefaults = { num_group: 'numgame' };
        const type = this.currentType || ((sel && (['free', 'multi_group', 'choice', 'assoc_group', 'num_group'].includes(sel.value)))
            ? (subSel.value || groupDefaults[sel.value] || sel.value)
            : (sel ? sel.value : 'choice'));
        const titleEl = document.getElementById('question-title');
        if (titleEl) titleEl.value = '';
        this.qNumText = '';
        this.qReveal = {};
        this.renderForm(type);
    },

    // 書く欄を描く。行をいくつ並べても、行ごとの仕上げは最後に1回だけ（layRows）
    renderForm: function (type, data = null) {
        if (!document.getElementById('creator-form-container')) return;
        this._laying = true;
        try { this._buildForm(type, data); } finally { this._laying = false; }
        this._fitRows(document.getElementById('creator-choices-list'));
        this.updateRealStage();
        this.renderRulesSection();
        this.applyDesignToPreview();
        this.wirePreviewObjectSelection();
    },
    // 行をまとめて足す: 高さ・見た目・画像のボタンは、全部並べてから1回だけ合わせる（2027-01-01: 1行ごとに全部の欄を測り直していて、
    //   ドボンの20マスはスマホで開くまで4〜6秒かかった）。行を足す所（add◯◯Input）の最後は rowsDone、続けて足す所は layRows で包む
    layRows: function (list, fn) {
        const outer = this._laying;
        this._laying = true;
        try { fn(); } finally { this._laying = outer; }
        this.rowsDone(list);
    },
    rowsDone: function (list) {
        if (this._laying) return;
        this._fitRows(list);
        this.applyDesignToPreview();
    },
    _fitRows: function (list) {
        if (!list) return;
        if (list.querySelector('.choice-row')) { this.updateLabels(list); return; } // 高さも中で合わせる
        const sort = !!list.querySelector('.sort-row');
        if (sort) this.updateSortLabels(list);
        this.updateRowSizes(list);
        if (sort) this.paintSortNext(list);
    },

    _buildForm: function (type, data) {
        const container = document.getElementById('creator-form-container');
        const optionsExtra = document.getElementById('creator-options-extra');
        const optSubArea = document.getElementById('creator-opt-subtype-area');
        const optSubSel = document.getElementById('creator-opt-subtype');
        if (!container) return;
        // 書く欄の切り替え（択一の「通常／〇×」・多答の「答え方」）は描き直すたびに作り直す。
        //   スマホでは問題文の下に移してあるので、前の形式の物が残らないよう先に消す（多答に択一の切り替えが出ていた）
        document.querySelectorAll('#choice-ox-seg, #multi-mode-seg').forEach(el => el.remove());
        container.classList.remove('cf-dobon');

        // 正解表示プレビュー is per-question-instance state — any fresh
        // render (new type picked, a different question loaded for edit,
        // add/reset) falls back to the normal editable view rather than
        // leaving the checkbox showing ON while a different question's
        // (now stale) editable form is what's actually displayed.
        this._previewRevealOn = false;
        // 正解の画面は編集中の入力欄と入れ替わる表示なので、描き直したら
        // 問題の画面に戻す（ブリッジ/結果は上に重ねるだけなのでそのまま）
        if (this.isRevealSlide(this.previewSlide)) this.previewSlide = 'question';
        // Same idea for the tap-to-select-object state — a fresh render
        // means whatever was selected before (e.g. 選択肢, or 正解表示 if
        // that was on) may no longer apply to this type/state.
        if (window.App.Design) window.App.Design._selectedObject = 'question';

        container.innerHTML = '';
        // renderPreviewReveal() binds an onclick directly on this same
        // container (to select 'reveal') — clearing innerHTML only removes
        // its CHILDREN, not that handler, so it silently survived into the
        // editable choice/sort/multi/assoc rebuild below and kept firing
        // during click bubbling, overwriting whatever a choice row's own
        // click had just selected. Drop it explicitly on every fresh render.
        container.onclick = null;
        // Reset to flex column so choice rows can use flex:1
        container.style.display = 'flex';
        container.style.flexDirection = 'column';
        // その他タブのブリッジスライド文言は optionsExtra ごと作り直すので、
        // 形式の切替などで消えないよう、描き直す前の入力値を拾っておく。
        if (optionsExtra) optionsExtra.innerHTML = '';
        if (optSubArea) optSubArea.classList.add('hidden');
        // タブの外（プレビュー直下）のオプション行 — 形式ごとに中身を入れ直す
        const outsideOpts = document.getElementById('creator-outside-opts');
        if (outsideOpts) { outsideOpts.innerHTML = ''; outsideOpts.classList.add('hidden'); }
        const addOutside = (el) => {
            if (!outsideOpts) return;
            outsideOpts.appendChild(el);
            outsideOpts.classList.remove('hidden');
        };
        const outsideCheck = (id, label, checked, onChange) => {
            const lbl = document.createElement('label');
            lbl.className = 'ctl-hidden'; // 値を持つだけ。見せるのは切り替え・「＋ 見出しを追加」
            lbl.innerHTML = `<input type="checkbox" id="${id}" ${checked ? 'checked' : ''}><span>${label}</span>`;
            lbl.querySelector('input').onchange = (e) => onChange(e.target.checked);
            addOutside(lbl);
        };
        // 正解の入力欄（一問一答・連想）— プレビュー直下の行に置く
        const outsideAnswerInput = (id, value) => {
            const wrap = document.createElement('label');
            wrap.className = 'mp-ans';
            // 数字予想は数を入れる（後ろの文字は単位として出る — rule_engine.js nearUnit）2026-12-24 確認 22
            const near = id === 'creator-text-answer' && !!(window.App.Data.currentConfig || {}).nearPin;
            wrap.innerHTML = '<span>正解</span>';
            // 長い正解も折り返して全部見える欄（文字量で縦に伸びる。Enter は改行せず次へ — creator_mobile.js）
            //   2026-12-19 持ち主: 前は1行の欄で、長い正解が横に切れていた
            const inp = document.createElement('textarea');
            inp.rows = 1;
            inp.className = 'grow-ta ans-ta';
            inp.id = id;
            inp.value = value || '';
            // 貼り付けた改行は「、」に（正解は1つの文。別解の区切りはやめた 2026-12-19）
            inp.addEventListener('input', () => { if (/[\r\n]/.test(inp.value)) inp.value = inp.value.replace(/\s*[\r\n]+\s*/g, '、').replace(/^、|、$/g, ''); });
            wrap.appendChild(inp);
            addOutside(wrap);
            if (near) this.nearKindPc(wrap, inp);
        };
        // 下の行に並ぶボタン（まとめて貼り付け・順番をリセット）。置き場所は make_parts.js
        const outsideButton = (id, label, onClick) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = id;
            btn.className = 'mp-add mp-off';
            btn.textContent = label;
            btn.onclick = onClick;
            addOutside(btn);
        };
        // タイトル入力欄は一問一答のときだけ（下の free 分岐で表示を決める）
        const titleInput = document.getElementById('question-title');
        if (titleInput) titleInput.classList.add('hidden');
        // リストに追加/保存 live outside the PREVIEW bezel and stay visible
        // across all 4 tabs once question editing has started, not just
        // while 問題編集 is the active tab.
        document.getElementById('creator-inline-listactions')?.classList.remove('hidden');

        // Raw leaf type currently shown in the form (e.g. 'choice_multi',
        // 'free_oral'), captured before the choice_single/choice_multi
        // remap below. Used by 解答権's mode restrictions so picking 解答形式
        // restricts 解答権 immediately, even before the first question in
        // the set has been added (deriveTypeInfo() otherwise only looks at
        // already-added questions).
        // ダウトは択一から独立した形式カードになった（中身は従来の
        // choice + multi のまま）— 'dobon' は choice_multi の別名。
        if (type === 'dobon') type = 'choice_multi';
        // 保存済みの choice を編集で開いた時は、data からダウトかを判定
        if (type === 'choice') type = (data ? data.multi : this.choiceSubtype === 'multi') ? 'choice_multi' : 'choice_single';
        this.currentType = type;

        // Handle Choice Subtypes
        if (type === 'choice_single') {
            this.choiceSubtype = 'single';
            type = 'choice';
        } else if (type === 'choice_multi') {
            this.choiceSubtype = 'multi';
            type = 'choice';
        }

        // Setup sub-type dropdown in options for applicable types
        const setupOptSubtype = (items, currentVal) => {
            if (!optSubArea || !optSubSel) return;
            optSubSel.innerHTML = '';
            items.forEach(o => {
                const el = document.createElement('option');
                el.value = o.v; el.textContent = o.t;
                optSubSel.appendChild(el);
            });
            if (currentVal) optSubSel.value = currentVal;
            optSubArea.classList.remove('hidden');
            optSubSel.onchange = (e) => {
                const newType = e.target.value;
                // 入力中の内容（正解・項目）は引き継いで描き直す
                const cur = this._readFormDataForPreview();
                this.applySubtypeToSet(newType);
                this.renderForm(newType, cur);
            };
        };

        if (type === 'choice') {
            const subtype = this.choiceSubtype || 'single';
            const isDobon = (this.choiceSubtype === 'multi');
            // ダウトの印は正解（金）と分けて赤（style_app.css .cf-dobon）
            container.classList.toggle('cf-dobon', isDobon);

            // 択一は最初から正解を複数選べる（2つ以上選んだら、すべて
            // 選んだ時だけ正解 — 保存時に multiCorrect を付ける）。
            // 〇×形式: 選択肢は ○ と × の2つだけ、左右半分ずつに並べる。
            this.multiCorrect = false;
            if (!isDobon) {
                if (data) this.oxMode = !!data.ox;
                const setOx = (on) => {
                    if (!!this.oxMode === on) return;
                    this.oxMode = on;
                    const cur = this.readChoiceRows();
                    this.renderForm('choice_single', on
                        ? { ...cur, ox: true, c: ['○', '×'], correct: [] }
                        : { ...cur, ox: false, c: [], correct: [] });
                };
                outsideCheck('choice-ox-chk', '〇×形式', !!this.oxMode, setOx);
                // 見せるのは「通常／〇×」の切り替え（多答の答え方と同じ形）。状態はチェックが持つ
                const oxLbl = document.getElementById('choice-ox-chk')?.closest('label');
                if (oxLbl) {
                    document.querySelectorAll('#choice-ox-seg').forEach(el => el.remove());
                    const seg = document.createElement('div');
                    seg.className = 'seg-ctl';
                    seg.id = 'choice-ox-seg';
                    seg.setAttribute('role', 'radiogroup');
                    seg.innerHTML = [[false, '通常'], [true, '〇×']].map(([v, t]) =>
                        `<button type="button" role="radio" aria-checked="${v === !!this.oxMode}" data-ox="${v ? 1 : 0}" class="${v === !!this.oxMode ? 'on' : ''}">${t}</button>`).join('');
                    oxLbl.before(seg);
                    seg.querySelectorAll('button').forEach(b => { b.onclick = () => setOx(b.dataset.ox === '1'); });
                }
            } else {
                this.oxMode = false;
            }

            // スライドショーの流れる2択は、2つのグループの名前と、左か右を選ぶ言葉の行
            const two = this.twoOn();
            container.classList.toggle('cf-two', two);
            if (two) {
                this.oxMode = false;
                const names = document.createElement('div');
                names.className = 'two-names';
                names.innerHTML = ['左のグループ', '右のグループ'].map((t, i) => `<label class="two-name fl-${window.App.Flow.KEYS[i]}"><i></i><input type="text" id="two-side-${i}" placeholder="${t}" aria-label="${t}"></label>`).join('');
                container.appendChild(names);
                names.querySelectorAll('input').forEach((el, i) => { el.value = String(((data && data.sides) || [])[i] || ''); el.oninput = () => this.paintTwo(); });
            }

            // Choices list — flex column, each row gets flex:1 to auto-fill the container
            const choicesDiv = document.createElement('div');
            choicesDiv.id = 'creator-choices-list';
            choicesDiv.classList.toggle('cf-cards', isDobon);
            container.appendChild(choicesDiv);

            // data.c.length check (not just truthiness) matters here — the
            // 正解表示 preview toggle can hand back a `data` object whose
            // .c is still an empty array (a brand-new question nobody has
            // typed choices into yet); without it, restoring after
            // unchecking the toggle left 0 rows instead of falling back to
            // the usual blank-4-rows default.
            if (this.oxMode) {
                // まるばつ: ○ と × の2つ固定（文字は変えられない・消せない）
                const corr = (data && Array.isArray(data.correct)) ? data.correct : [];
                ['○', '×'].forEach((mark, i) => this.addChoiceInput(choicesDiv, i, mark, corr.includes(i)));
                // 〇×は大きなタイル2つ。選んだ方は金の枠と「正解」（周りの金のトーンに合わせる）
                choicesDiv.classList.add('cf-ox');
                choicesDiv.querySelectorAll('.choice-row').forEach((row, i) => {
                    const inp = row.querySelector('.choice-text-input');
                    if (inp) { inp.readOnly = true; inp.tabIndex = -1; inp.style.setProperty('display', 'none', 'important'); } // 値（○/×）は保存のために残す
                    row.querySelector('.choice-label-text')?.remove();
                    row.querySelectorAll('.choice-frame > button').forEach(b => b.remove()); // ×（削除）ボタン
                    const face = document.createElement('div');
                    face.className = 'cf-ox-face';
                    // 〇と✕は同じ太さの線で描く（字だと〇が細く✕が太かった）。正解の印は4択と同じ✓（2026-12-24 確認 37）
                    const mk = i === 0 ? '<circle cx="12" cy="12" r="8.5"/>' : '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>';
                    const tick = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
                    face.innerHTML = `<svg viewBox="0 0 24 24" width="52" height="52" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-label="${i === 0 ? '〇' : '✕'}">${mk}</svg><span class="cf-ox-tag">${tick}</span>`;
                    row.querySelector('.choice-frame')?.prepend(face);
                });
                this.paintOx(choicesDiv);
            } else if (two) {
                const c = (data && data.c) || [];
                if (c.length) c.forEach((txt, i) => this.addChoiceInput(choicesDiv, i, txt, false, String(data.correct || '')[i]));
                else for (let i = 0; i < 5; i++) this.addChoiceInput(choicesDiv, i);
            } else if (data && data.c && data.c.length > 0) {
                if (data.multi) this.choiceSubtype = 'multi';
                else this.choiceSubtype = 'single';
                const on = [].concat(data.correct ?? []); // 正解のまだ無い問題は、保存すると correct ごと消える（前は開けなかった 2027-01-01）
                data.c.forEach((txt, i) => this.addChoiceInput(choicesDiv, i, txt, on.includes(i)));
            }
            else {
                // 「次の問題も同じ選択肢」（このセットではいつも写す と決めた時）— 直前の問題の選択肢を入れた状態で始める
                // （「吸ってる／吸ってない」のように全問で同じ選択肢を使う時）
                const qsNow = window.App.Data.createdQuestions || [];
                const last = qsNow[qsNow.length - 1];
                const carry = (window.App.Data.currentConfig || {}).sameChoices && last && last.type === 'choice' && Array.isArray(last.c) && last.c.length ? last.c : null;
                // 続けて作る時は、直前の択一と同じ数の空欄で始める（3択のセットなら次も3択）
                const lastN = last && last.type === 'choice' && !last.ox && Array.isArray(last.c) && last.c.length >= 2 ? last.c.length : 4;
                if (carry) carry.forEach((txt, i) => this.addChoiceInput(choicesDiv, i, txt, false));
                else for (let i = 0, n = isDobon ? window.App.CardGrid.start() : lastN; i < n; i++) this.addChoiceInput(choicesDiv, i);
            }

            // 数は「個数」で決める（item_grid.js）
            // 「次の問題も同じ選択肢」は、追加した時に聞く（_askSameChoices）
            // 〇×は2つだけで並びを混ぜる意味がないので、シャッフルは出さない（保存時は混ぜない）
            // 流れる2択は書いた順に流すので、これも出さない
            if (optionsExtra && (this.oxMode || two)) optionsExtra.innerHTML = '';
            else if (optionsExtra) {
                optionsExtra.innerHTML = `
                    <label class="mp-set"><span>${this.choiceSubtype === 'multi' ? 'カードをシャッフル' : '選択肢をシャッフル'}</span><input type="checkbox" id="choice-shuffle-chk" ${data?.shuffle !== false ? 'checked' : ''}></label>
                `;
            }
        }

        // --- 文字選択式 ---
        else if (type === 'letter_select') {
            if (data && data.steps) {
                this.currentLetterSteps = JSON.parse(JSON.stringify(data.steps));
            } else if (this.currentLetterSteps.length === 0) {
                this.currentLetterSteps = [];
            }

            container.innerHTML = `
                <div style="text-align:center; color:#6b6b74; font-size:var(--fs-sm); margin-bottom:10px;">1文字ずつ正解とダミーを設定</div>
                <div id="letter-step-container" class="letter-step-list"></div>
            `;
            this.renderLetterStepList();

            // 文字パネルは新規作成の選択肢からは外したが、保存済みの
            // 文字パネル問題は引き続き編集できるよう、この時だけ出す。
            setupOptSubtype([
                { v: 'free_oral', t: '口頭で答える' },
                { v: 'free_written', t: '手書きで答える' },
                { v: 'letter_select', t: '文字パネル' }
            ], 'letter_select');
        }

        else if (type === 'sort') {
            const sortDiv = document.createElement('div');
            sortDiv.id = 'creator-choices-list';
            container.appendChild(sortDiv);

            outsideButton('btn-reset-sort-ranks', '順番をリセット', () => this.resetSortRanks(sortDiv));

            // See the choice branch's comment above re: data.c.length.
            if (data && data.c && data.c.length > 0) {
                const orderStr = data.correct || "";
                let maxR = 0;
                data.c.forEach((txt, i) => {
                    const label = String.fromCharCode(65 + i);
                    const r = orderStr.indexOf(label);
                    const rank = (r >= 0) ? r + 1 : "";
                    if (rank > maxR) maxR = rank;
                    this.addSortInput(sortDiv, i, txt, rank || "");
                });
                for (let i = data.c.length; i < (this.rankPick === 'bet' && data._heads || 0); i++) this.addSortInput(sortDiv, i); // 書いている途中の空の馬（書く欄を描き直した時）
                this.nextSortRank = maxR + 1;
                this.paintSortNext(sortDiv);
            } else {
                this.nextSortRank = 1;
                for (let i = 0, n = (this.rankPick === 'bet' && data && data._heads) || (window.App.RankPick ? window.App.RankPick.firstRows(this) : 4); i < n; i++) this.addSortInput(sortDiv, i);
            }

            // Add-item button + Shuffle option in options panel
            if (optionsExtra) {
                optionsExtra.innerHTML = `
                    <label class="mp-set"><span>${this.rankPick ? '候補をシャッフル' : '項目をシャッフル'}</span><input type="checkbox" id="sort-shuffle-chk" ${data?.shuffle !== false ? 'checked' : ''}></label>`;
            }
        }
        else if (type.startsWith('free')) {
            // 正解はプレビュー直下の行に（連想と同じ）— プレビューには問題文だけ
            container.innerHTML = '';
            const freeAnsCorrect = (data && data.correct) ? (Array.isArray(data.correct) ? data.correct.join('、') : data.correct) : '';

            // Sub-type（口頭 → 手書き の順。文字パネルは廃止）
            setupOptSubtype([
                { v: 'free_oral', t: '口頭で答える' },
                { v: 'free_written', t: '手書きで答える' }
            ], type);

            // タイトルを追加 — 問題文の上にタイトル名を出す（一問一答のみ）
            // _titleEnabled はプレビュー切替（正解の画面↔問題）で描き直す時の
            // 引き継ぎ用 — これが無いと「タイトルを追加」がオフに戻り、その
            // まま保存するとタイトル名が消えていた
            if (data) this.titleEnabled = (data._titleEnabled !== undefined) ? !!data._titleEnabled : !!data.title;
            if (titleInput) titleInput.classList.toggle('hidden', !this.titleEnabled);
            outsideCheck('free-title-chk', '見出しを付ける', !!this.titleEnabled, (on) => {
                this.titleEnabled = on;
                if (titleInput) {
                    titleInput.classList.toggle('hidden', !on);
                    // スマホでは文字盤が急に出て煩わしいので、欄を出すだけにする
                    // （書きたい時に欄を押せば文字盤が出る）
                    const M = window.App.CreatorMobile;
                    if (on && !(M && M.isMobile())) titleInput.focus();
                }
                // オンにしたらタイトルを選択して、すぐ文字の設定ができるように
                if (window.App.Design) window.App.Design.selectObject(on ? 'qtitle' : 'question');
            });
            outsideAnswerInput('creator-text-answer', freeAnsCorrect);
            // Wiki検索の書き方 — 正解の記事（wiki_search.js）
            this._wiki = (data && data.wiki) ? JSON.parse(JSON.stringify(data.wiki)) : null;
            this.renderWikiBlock();
            this._pick = window.App.LetterPick.load(data);
            this.renderPickBlock();
        }
        else if (type.startsWith('assoc')) {

            const assocDiv = document.createElement('div');
            assocDiv.id = 'creator-choices-list';
            container.appendChild(assocDiv);

            if (data && data.c && data.c.length > 0) {
                data.c.forEach((txt, i) => this.addAssocInput(assocDiv, i, txt));
            } else {
                for (let i = 0; i < 4; i++) this.addAssocInput(assocDiv, i, '');
            }

            // 正解キーワードはプレビュー直下の行に（見つけやすいように）
            outsideAnswerInput('creator-assoc-answer', (data && data.correct) ? (Array.isArray(data.correct) ? data.correct.join('、') : data.correct) : '');
            this._pick = window.App.LetterPick.load(data);
            this.renderPickBlock();

            // Sub-type
            setupOptSubtype([
                { v: 'assoc_oral', t: '連想・口頭で答える' },
                { v: 'assoc_written', t: '連想・手書きで答える' }
            ], type);
        }
        else if (type.startsWith('multi') || type.startsWith('ranking')) {
            const isRanking = type.startsWith('ranking');
            const isOral = type.endsWith('_oral');

            const multiDiv = document.createElement('div');
            multiDiv.id = 'creator-choices-list';
            container.appendChild(multiDiv);

            if (data && data.c && data.c.length > 0) data.c.forEach((txt, i) => this.addMultiInput(multiDiv, i, txt, isRanking));
            else for (let i = 0; i < 4; i++) this.addMultiInput(multiDiv, i, '', isRanking);

            // ランキングモードのチェックと＋正解を追加はタブの外（プレビュー直下）
            outsideCheck('multi-ranking-mode-chk', 'ランキング', isRanking, (on) => {
                const newType = (on ? 'ranking' : 'multi') + (isOral ? '_oral' : '_written');
                // 書いた答えは引き継ぐ（前は切り替えると全部消えていた 2026-12-19 持ち主の通し試し）
                this.renderForm(newType, this._readFormDataForPreview());
            });
            // Sub-type: just 手書き/口頭 now — ランキングかどうかは上の
            // チェックボックスが持つので、ここは組み合わせを気にせず
            // written/oral の2択のみ。
            setupOptSubtype([
                { v: isRanking ? 'ranking_oral' : 'multi_oral', t: '口頭で答える' },
                { v: isRanking ? 'ranking_written' : 'multi_written', t: '手書きで答える' },
            ], type);
        }
        else if (type === 'numgame') {
            // 数字予想: テーマ（問題文）＋ 項目と数の一覧（50〜100個も想定）。
            // 遊び方（ルール・目標・単位）はプレビュー直下の行で。
            const items = (data && Array.isArray(data.items) && data.items.length) ? data.items
                : Array.from({ length: window.App.CardGrid.start() }, () => ({ name: '', value: '' }));
            container.innerHTML = '';
            const list = document.createElement('div');
            list.id = 'ng-items-list';
            container.appendChild(list);
            items.forEach(it => this.addNumGameRow(list, it.name, it.value));

            const ruleSel = document.createElement('select');
            ruleSel.id = 'ng-rule';
            ruleSel.innerHTML = `<option value="blackjack">近づけた人が勝ち</option><option value="burst">超えたら負け</option>`;
            ruleSel.value = (data && data.ngRule === 'burst') ? 'burst' : 'blackjack';
            const target = document.createElement('input');
            target.type = 'number'; target.id = 'ng-target'; target.min = '1';
            target.value = (data && data.target) || 100;
            const unit = document.createElement('input');
            unit.type = 'text'; unit.id = 'ng-unit'; 
            unit.value = (data && data.unit) || '';
            const wrap = (label, el, cls) => { const l = document.createElement('label'), k = document.createElement('span'); l.className = cls; k.textContent = label; l.append(k, el); return l; };
            addOutside(wrap('勝利条件', ruleSel, 'ctl-hidden')); // 決めるのはルール（card_rules.js）。値だけ持つ
            addOutside(wrap('目標', target, 'mp-ans'));
            addOutside(wrap('単位', unit, 'mp-ans mp-unit'));
            outsideButton('ng-paste-btn', 'まとめて貼り付け', () => this.openNumGamePaste(list));
        }
        else if (type === 'blackjack') {
            const targetVal = data ? data.target : 21;
            container.innerHTML = `
                <div style="padding:10px;">
                    <div style="text-align:center; color:#6b6b74; font-size:var(--fs-sm); margin-bottom:10px;">目標数字を設定してカードを追加</div>
                    <div style="display:flex; align-items:center; justify-content:center; gap:10px; margin-bottom:14px;">
                        <span style="color:#8b8b95;">ターゲット:</span>
                        <input type="number" id="bj-target" value="${targetVal}" min="1" max="999" style="
                            width:80px; padding:8px; background:#0c0c0f; border:1px solid #3a3a42;
                            border-radius:8px; color:#dcc078; font-size:var(--fs-lg); font-weight:400; text-align:center;
                        ">
                    </div>
                </div>
            `;
            const bjDiv = document.createElement('div');
            bjDiv.id = 'bj-cards-list';
            bjDiv.style.cssText = 'display:grid; grid-template-columns:1fr 1fr; gap:10px; padding:0 10px;';
            container.appendChild(bjDiv);

            if (data && data.c && data.c.length > 0) {
                data.c.forEach((txt, i) => this.addBjCardInput(bjDiv, i, txt, data.values[i]));
            } else {
                for (let i = 0; i < 4; i++) this.addBjCardInput(bjDiv, i, '', '');
            }

            const addBtnWrap = document.createElement('div');
            addBtnWrap.style.cssText = 'text-align:center; margin-top:10px;';
            const addBtn = document.createElement('button');
            addBtn.textContent = '＋ カードを追加';
            addBtn.style.cssText = 'background:rgba(201, 162, 74,0.1); border:none; border-radius:8px; color:#c9a24a; padding:8px 20px; cursor:pointer; font-size:var(--fs-sm);';
            addBtn.onclick = () => this.addBjCardInput(bjDiv, undefined, '', '');
            addBtnWrap.appendChild(addBtn);
            container.appendChild(addBtnWrap);
        }

    },

    // 解答形式（口頭/手書き）はセット全体の設定 — 切り替えたら、リストに
    // ある同じ系統の問題（一問一答/多答・ランキング/連想）もまとめて同じ
    // 解答形式にそろえる（保存は「リストを保存する」で）。
    applySubtypeToSet: function (newType) {
        const m = /^(free|multi|ranking|assoc)_(oral|written)$/.exec(newType || '');
        if (!m) return;
        const suffix = m[2];
        // 多答とランキングは同じ系統（ランキングモードのオン/オフだけの違い）
        const family = (m[1] === 'multi' || m[1] === 'ranking') ? ['multi', 'ranking'] : [m[1]];
        let changed = 0;
        (window.App.Data.createdQuestions || []).forEach(q => {
            const qm = /^(free|multi|ranking|assoc)_(oral|written)$/.exec((q && q.type) || '');
            if (!qm || !family.includes(qm[1]) || qm[2] === suffix) return;
            q.type = `${qm[1]}_${suffix}`;
            changed++;
        });
        if (changed > 0) {
            this.renderList();
            window.App.Ui.showToast(`セット内の${changed}問を「${suffix === 'oral' ? '口頭で答える' : '手書きで答える'}」に変更しました（「${this.btnNames().save}」で確定します）`);
        }
    },

    // 現在の選択肢の入力状態（文字と正解）を読む — 複数解答モードの
    // 切替で描き直す時に、入力済みの内容を引き継ぐため。
    readChoiceRows: function () {
        const c = [], correct = [];
        document.querySelectorAll('#creator-choices-list .choice-row').forEach((row, i) => {
            c.push(row.querySelector('.choice-text-input')?.value || '');
            if (row.querySelector('.choice-correct-chk')?.checked) correct.push(i);
        });
        const shuffleChk = document.getElementById('choice-shuffle-chk');
        return {
            c, correct, multi: false,
            shuffle: this.oxMode ? false : (shuffleChk ? shuffleChk.checked : true),
            qNumText: this.qNumText || ''
        };
    },

    // ブリッジスライドの文言（この問題だけ。空欄なら「第○問」）— 入力欄は
    // デザインのパネル（ブリッジ表示中のテキストタブ）にあって描き直しで
    // 消えるので、値はここに持つ（editQuestion/resetForm で入れ替え）。
    qNumText: '',

    // タイトル・第○問・正解・結果の場面: 書く欄の上に、本番のモニターそのもの（monitor_stage.js）を重ねる。
    //   前は場面ごとに別の描き方をした見本で、本番と違っていた（2026-12-31 持ち主「どれが本当なの？」）
    updateRealStage: function () {
        const preview = document.getElementById('creator-monitor-preview');
        if (!preview) return;
        this.renderPreviewSlideTabs();
        // 見ていた場面が無くなった（形式・ルールを変えた・別の問題に移った）時は問題へ
        if (this.previewSlide && this.previewSlide !== 'question' && document.querySelector('#creator-preview-slide-tabs [data-preview-slide]') && !document.querySelector(`#creator-preview-slide-tabs [data-preview-slide="${this.previewSlide}"]`)) { this.setPreviewSlide('question'); return; }
        let el = document.getElementById('creator-real-stage');
        if (!this.previewSlide || this.previewSlide === 'question') { if (el) { el.remove(); window.App.PanelBoard.refit(); } return; }
        if (!el) {
            el = document.createElement('div');
            el.id = 'creator-real-stage';
            // 押すと、その場面のデザインを開く
            el.onclick = () => {
                if (this.isRevealSlide(this.previewSlide) && window.App.Design) window.App.Design.selectObject('reveal');
                if (this.activeInlinePanel !== 'design' && !(this.activeInlinePanel === 'rules' && window.App.CreatorDesktop?.isDesktop?.())) this.toggleInlinePanel('design');
            };
            preview.appendChild(el);
            window.App.PanelBoard.refit();
        }
        window.App.MonitorStage.showCurrent(el, this.previewSlide);
    },

    // プレビュー内の要素をタップすると、その要素に関係する項目だけに
    // デザインパネルの中身を絞り込む（App.Design.selectObject / 各
    // bodyHtml 関数の絞り込み）。#creator-choices-list は choice/sort/
    // assoc/multi のときだけ存在するので、無いタイプ（一問一答/文字
    // パネル/数字予想）ではその分岐だけ自然に効かなくなる。
    wirePreviewObjectSelection: function () {
        // 一問一答のタイトル — タップで「タイトル」を選択（文字色/サイズ/左右）
        const qTitleEl = document.getElementById('question-title');
        if (qTitleEl) {
            qTitleEl.onclick = (e) => {
                e.stopPropagation();
                if (window.App.Design) window.App.Design.selectObject('qtitle');
            };
        }
        const qAreaEl = document.getElementById('creator-monitor-q-area');
        if (qAreaEl) {
            qAreaEl.onclick = () => {
                if (window.App.Design) window.App.Design.selectObject('question');
            };
        }

        const choicesListEl = document.getElementById('creator-choices-list');
        if (choicesListEl) {
            choicesListEl.onclick = () => {
                if (window.App.Design) window.App.Design.selectObject('choices');
            };
        }

        // 問題文/選択肢のどちらでもない、プレビューの余白（背景）を直接
        // タップした場合だけ「全体背景」を選択 — 子要素のクリックが
        // バブリングしてここまで来ても、target===currentTarget のときだけ
        // 反応するので問題文/選択肢の選択を上書きしない。
        const flexWrapEl = document.getElementById('creator-monitor-flexwrap');
        if (flexWrapEl) {
            flexWrapEl.onclick = (e) => {
                if (e.target === flexWrapEl && window.App.Design) window.App.Design.selectObject('background');
            };
        }

        this.highlightSelectedObject();
    },

    // 選択中のオブジェクトをプレビュー上でも分かるよう、枠線でハイライト
    // する。#creator-form-container は通常時は選択肢の行を、正解表示中は
    // 正解ボックスを持つので、'choices'/'reveal' どちらもこれで賄える。
    highlightSelectedObject: function () {
        if (!window.App.Design) return;
        const sel = window.App.Design._normalizedSelection();
        const cv = document.getElementById('creator-view');
        // PCは金色を主な操作だけにするので、選択中の枠は細い白（2026-12-13）
        const SELECTED = cv && cv.classList.contains('cp-on') ? '1px solid rgba(242, 242, 244, 0.7)' : '2px solid #c9a24a';
        const off = !!(cv && cv.classList.contains('cp-on') && (!cv.classList.contains('cp-design') || cv.classList.contains('cp-rules')));
        const qAreaEl = document.getElementById('creator-monitor-q-area');
        const formContainerEl = document.getElementById('creator-form-container');
        if (qAreaEl) qAreaEl.style.outline = (!off && sel === 'question') ? SELECTED : 'none';
        const qTitleEl = document.getElementById('question-title');
        if (qTitleEl) qTitleEl.style.outline = (!off && sel === 'qtitle') ? SELECTED : 'none';
        if (formContainerEl) formContainerEl.style.outline = (!off && (sel === 'choices' || sel === 'reveal')) ? SELECTED : 'none';
    },

    // Rules (win condition / time limit / scoring etc.) used to live on a
    // separate, standalone "ルール設定" screen (App.Config) whose save
    // button was broken (dead #config-action-area ids), so it never
    // actually persisted anything. Rebuilt as toggle buttons that all share
    // one fixed-height panel right above the action bar — only one panel's
    // content is visible at a time, so the panel never grows or shrinks
    // between them. 正解ボーナス and 制限時間 share a single "ルール設定"
    // panel/button (both stacked, one scroll area).
    activeInlinePanel: null,

    // 問題編集's own sub-tab: 'home' (the normal per-question editor, shown
    // by default) or 'bulk' (paste multiple whole questions at once).
    editSubTab: 'home',

    // deriveTypeInfo()/applyModeRestrictions() (host_config.js) only look at
    // already-added questions[0], so before the first question in a set is
    // added, picking a 解答形式 had no effect on 解答権's mode restrictions.
    // Fall back to a synthetic entry built from the live form's current
    // type/subtype so restrictions apply immediately.
    effectiveQuestionsForRestrictions: function () {
        const real = window.App.Data.createdQuestions;
        if (!this.currentType) return real;
        // 作成中（まだリストに無い／編集中）の問題の形式も制限の判定に含める
        // — 先頭に置くので、解答権の候補は今編集している形式が基準になる
        // （以前は作成済みの問題があるとそちらだけを見ていて、口頭で答えるに
        // 切り替えても「全員が同時に手元で解答」が選べてしまっていた）
        const mode = this.currentType === 'choice_multi' ? 'multi' : undefined;
        const type = (this.currentType === 'choice_single' || this.currentType === 'choice_multi') ? 'choice' : this.currentType;
        // 多答をパネル指名・パネルにしている時は、パネルとして判定する
        const PB = window.App.PanelBoard;
        const panel = !!(PB && PB.active && /^multi/.test(type || '')) || undefined;
        // 順位予想（rank_pick.js）は独自のルール（点・当たりの入れ方・発表）
        const rp = (type === 'sort' && this.rankPick) || undefined;
        const bets = rp === 'bet' ? (this.rankBets || ['tri']).slice() : undefined; // 予想で選べる券種（ルールに出す点の欄）
        const rlBoard = rp === 'rl' && !this._rlOld ? {} : undefined; // ルーレットの新しい盤（ルールの点の欄）
        const marks = panel ? PB.marks() : {}; // パネルの形の印（保存する問題と同じ所から。手書きの多答・ジャンル×点で、ルールの欄が変わる）
        const sides = this.twoOn() ? ['', ''] : undefined; // 流れる2択（問題が無い間も、択一のセットと混ぜない）
        return [{ type, mode, panel, ...marks, rp, bets, rlBoard, sides }, ...real];
    },

    renderRulesSection: function () {
        const rulesBtn = document.getElementById('creator-rule-settings-btn');
        const designBtn = document.getElementById('creator-rule-design-btn');
        const listBtn = document.getElementById('creator-rule-list-btn');
        const editBtn = document.getElementById('creator-inline-edit-toggle');
        if (!rulesBtn || !editBtn) return;
        if (!window.App.Config) return;

        const conf = window.App.Data.currentConfig;
        const questions = this.effectiveQuestionsForRestrictions();
        window.App.Config.applyModeRestrictions(conf, questions);

        editBtn.onclick = () => this.toggleInlinePanel('edit');
        if (listBtn) listBtn.onclick = () => this.toggleInlinePanel('list');
        if (designBtn) designBtn.onclick = () => this.toggleInlinePanel('design');
        rulesBtn.onclick = () => this.toggleInlinePanel('rules');

        // Keep an already-open 解答権 pulldown in sync as 解答形式 changes
        // (it only reflects restrictions from the moment it opened otherwise).
        // スマホの下から出るルールのパネルも、開いている間は描き直す
        const M = window.App.CreatorMobile;
        if (this.activeInlinePanel === 'rules' || (M && M._sheet === 'rules')) this.renderActivePanelContent('rules');

        this.updateInlinePanelButtonStyles();
    },

    updateInlinePanelButtonStyles: function () {
        const buttons = {
            list: document.getElementById('creator-rule-list-btn'),
            edit: document.getElementById('creator-inline-edit-toggle'),
            design: document.getElementById('creator-rule-design-btn'),
            rules: document.getElementById('creator-rule-settings-btn')
        };
        Object.entries(buttons).forEach(([key, btn]) => {
            if (!btn) return;
            const isActive = this.activeInlinePanel === key;
            // パネル側のタブは暗め（明るいのは「リストに追加」「リストを保存する」だけ）
            btn.style.background = isActive ? '#2c2c33' : '#1f1f24';
            btn.style.color = isActive ? '#f2f2f4' : '#8b8b95';
        });
    },

    toggleInlinePanel: function (key) {
        const area = document.getElementById('creator-inline-edit-area');
        const panels = {
            list: document.getElementById('creator-inline-listedit'),
            edit: document.getElementById('creator-options-extra'),
            design: document.getElementById('creator-inline-design'),
            rules: document.getElementById('creator-inline-rules')
        };
        // 問題編集 only — not the rule pickers. リストに追加/保存 lives
        // outside this panel entirely now, so it isn't touched here.
        const editSubtabs = document.getElementById('creator-edit-subtabs');
        const homePanel = document.getElementById('creator-edit-home-panel');
        const bulkPanel = document.getElementById('creator-bulk-panel');
        if (!area || !panels[key]) return;

        Object.values(panels).forEach(p => p.classList.add('hidden'));
        if (editSubtabs) editSubtabs.classList.add('hidden');
        if (homePanel) homePanel.classList.add('hidden');
        if (bulkPanel) bulkPanel.classList.add('hidden');

        this.activeInlinePanel = key;
        area.classList.remove('hidden');
        panels[key].classList.remove('hidden');
        if (key === 'edit') {
            if (editSubtabs) editSubtabs.classList.remove('hidden');
            this.renderEditSubtabs();
            this.renderEditPanelBody();
        }

        this.renderActivePanelContent(key);

        this.updateInlinePanelButtonStyles();
    },

    // ルール設定 — 2026-12-22 から1枚（出題・解答・時間…の見出し）。見出しは▾で開け閉め（rule_panel.js fold）
    //   rulesSubTab に 'win' などを入れて開くと、その見出しまで動かして 'main' に戻る
    rulesSubTab: 'main',

    renderRulesSubtabs: function () {
        // 前の1画面の「詳細設定 ›」と、詳細設定の「‹ 詳細設定」は使わない
        document.getElementById('rp-to-main')?.remove();
        document.getElementById('rp-to-detail')?.remove();
        try { window.App.RulePanel && window.App.RulePanel.applyView(); } catch (e) { /* noop */ }
    },

    // その他's own ホーム/一括追加 sub-tab bar.
    renderEditSubtabs: function () {
        const homeBtn = document.getElementById('creator-edit-subtab-home-btn');
        const bulkBtn = document.getElementById('creator-edit-subtab-bulk-btn');
        if (!homeBtn || !bulkBtn) return;
        const tabs = { home: homeBtn, bulk: bulkBtn };
        Object.entries(tabs).forEach(([k, btn]) => {
            if (!btn) return;
            btn.style.background = (this.editSubTab === k) ? '#26262d' : '#1f1f24';
            btn.style.color = (this.editSubTab === k) ? '#e5e5e8' : '#8b8b95';
            btn.onclick = () => { this.editSubTab = k; this.renderEditSubtabs(); this.renderEditPanelBody(); };
        });
    },

    // Shows either the normal per-question editor (home) or the bulk-paste
    // panel (bulk) — whichever 問題編集's own sub-tab is currently active.
    // 作成済みの問題一覧はリスト編集タブに移管済み — ここでは触らない。
    renderEditPanelBody: function () {
        const homePanel = document.getElementById('creator-edit-home-panel');
        const bulkPanel = document.getElementById('creator-bulk-panel');
        if (homePanel) homePanel.classList.toggle('hidden', this.editSubTab !== 'home');
        if (bulkPanel) bulkPanel.classList.toggle('hidden', this.editSubTab !== 'bulk');
        if (this.editSubTab === 'bulk') this.renderBulkPanel();
    },

    // 数字予想の「数字／日付」（PC）— 日付はカレンダーで選び、正解の欄に「3月15日」で入れる（2026-12-29 持ち主）
    // 遊び方を選ぶ前に書く画面が描かれるので、数字予想に決まった後で切り替えを足す（play_style.js start）
    ensureNearKindPc: function () {
        if (!(window.App.Data.currentConfig || {}).nearPin) return;
        const inp = document.getElementById('creator-text-answer');
        const wrap = inp && inp.closest('label');
        if (!wrap || document.querySelector('#creator-view .cr-nkind')) return;
        this.nearKindPc(wrap, inp);
    },
    //   数字は「正解」と「単位」の2つに分けて書く（スマホと同じ）。保存する欄には 3776m のように続けて入れる
    nearKindPc: function (wrap, inp) {
        const RE = window.App.RuleEngine, CS = window.App.CreatorScript || {};
        const make = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; };
        const seg = make('<div class="seg-ctl cr-nkind" role="radiogroup"><button type="button" role="radio" data-k="num">数字</button><button type="button" role="radio" data-k="date">日付</button></div>');
        const num = make('<input type="text" data-num="free" class="cr-nnum" aria-label="正解の数">');
        const di = make('<input type="date" class="cr-ndate" aria-label="正解の日付">');
        const ul = make('<label class="mp-ans mp-unit"><span>単位</span><input type="text" class="cr-nunit"></label>'), unit = ul.querySelector('input');
        num.id = 'cr-nnum'; di.id = 'cr-ndate';
        num._npUnit = () => unit.value.trim();
        const p2 = (n) => String(n).padStart(2, '0');
        const put = (v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); };
        let kind = RE.nearDate(inp.value) ? 'date' : (inp.value.trim() ? 'num' : (CS._nkLast || 'num'));
        const sync = () => {
            seg.querySelectorAll('button').forEach(b => { const on = b.dataset.k === kind; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
            num.classList.toggle('hidden', kind === 'date');
            ul.classList.toggle('hidden', kind === 'date');
            di.classList.toggle('hidden', kind !== 'date');
            wrap.htmlFor = (kind === 'date' ? di : num).id; // 「正解」の字を押した時も、見えている欄へ（隠した欄に当たっていた）
            const d = RE.nearDate(inp.value), m = d ? null : RE.nearText(inp.value).match(/^(-?[\d,]*(?:\.\d+)?)\s*(.*)$/);
            di.value = d ? `${d.y || new Date().getFullYear()}-${p2(d.m)}-${p2(d.d)}` : '';
            num.value = m ? m[1] || m[2] : '';
            unit.value = m && m[1] ? m[2].trim() : (CS._unitLast || '');
        };
        seg.querySelectorAll('button').forEach(b => {
            b.onclick = () => {
                if (b.dataset.k === kind) return;
                kind = b.dataset.k; CS._nkLast = kind;
                // 隠れた欄に前の形の答えが残らないように
                if (kind === 'date' ? !RE.nearDate(inp.value) : !!RE.nearDate(inp.value)) put('');
                sync();
                if (kind === 'date') { if (CS.autoDiff) CS.autoDiff.call(CS); try { di.showPicker ? di.showPicker() : di.focus(); } catch (e) { di.focus(); } } else num.focus();
            };
        });
        num.addEventListener('input', () => put(num.value.trim() ? num.value.trim() + unit.value.trim() : ''));
        unit.addEventListener('input', () => { CS._unitLast = unit.value.trim(); put(num.value.trim() ? num.value.trim() + unit.value.trim() : ''); });
        di.addEventListener('focus', sync);
        di.addEventListener('change', () => {
            const m = String(di.value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
            put(m ? `${+m[2]}月${+m[3]}日` : '');
        });
        inp.classList.add('cr-nval'); // 保存に使う欄（見せない）
        inp.after(num, di);
        wrap.before(seg);
        wrap.after(ul);
        sync();
    },

    // Renders the given panel's content. Called on open (toggleInlinePanel)
    // and again from renderRulesSection() whenever the live 解答形式/question
    // list changes, so an already-open 解答権 panel's mode restrictions stay
    // in sync instead of only updating on next open.
    renderActivePanelContent: function (key) {
        if (!window.App.Config) return;
        const conf = window.App.Data.currentConfig;
        const questions = this.effectiveQuestionsForRestrictions();
        const onChange = () => this.renderRulesSection();
        if (key === 'rules') {
            // ルール設定 = 解答形式/勝利条件/制限時間 のサブタブ（以前の
            // 「解答方式」タブは 解答形式 サブタブに統合）
            // 5つの軸（答え方／正解／誤答／勝ち方／時間）— rule_panel.js
            if (window.App.RulePanel) {
                window.App.RulePanel.render(conf, questions, onChange);
            } else {
                window.App.Config.renderInlineModeChooser(document.getElementById('creator-inline-mode-body'), conf, questions, onChange);
                window.App.Config.renderInlineGameTypeChooser(document.getElementById('creator-inline-gametype'), conf, onChange);
                window.App.Config.renderInlineTimeLimitChooser(document.getElementById('creator-inline-timelimit'), conf, onChange);
            }
            this.renderRulesSubtabs();
        } else if (key === 'design' && window.App.Design && window.App.Design.renderInlineChooser) {
            window.App.Design.renderInlineChooser(document.getElementById('creator-inline-design'), window.App.Data.currentDesign, () => {
                this.applyDesignToPreview();
                this.updateRealStage();
                onChange();
            });
        } else if (key === 'list') {
            this.renderList();
        }
        // 'edit' panel content is already kept current by renderForm().
    },

    // Reflects the current デザイン colors onto the live 16:9 preview, so
    // changing a color shows up immediately instead of only after hosting.
    // Only touches colors — row backgrounds used for the correct-answer
    // highlight/hover states are left alone so this can't fight with that.
    applyDesignToPreview: function () {
        const d = window.App.Data.currentDesign || {};

        const screen = document.getElementById('creator-monitor-preview');
        // qFontSize/cFontSize (小/中/大 presets, e.g. "5vh") are sized
        // against the real production screen's actual viewport height —
        // applied as-is here they'd be scaled against the WHOLE browser
        // window instead of this small embedded 16:9 box. Scale
        // proportionally against the preview box's own rendered height so
        // the presets still look meaningfully different here too. Absolute
        // units (legacy px designs) pass through unchanged.
        // プレビューがまだ表示されていない（高さ0）時に換算すると文字が
        // 0px になり、過去の問題を開いた直後に枠が細く文字が消えていた —
        // その時は換算しない（表示されたら下の ResizeObserver で描き直す）
        const previewHeightPx = screen ? screen.getBoundingClientRect().height : 0;
        const scalePreviewFontSize = (value) => {
            const vhMatch = /^([\d.]+)vh$/.exec(value || '');
            // PCで問題を書く時は16:9の枠がないので、文字は決まった大きさ（CSS）に任せる
            const cvx = document.getElementById('creator-view');
            if (vhMatch && cvx && cvx.classList.contains('cp-on') && !cvx.classList.contains('cp-design')) return '';
            if (vhMatch && screen) {
                if (!previewHeightPx) return '';
                return `${(parseFloat(vhMatch[1]) / 100) * previewHeightPx}px`;
            }
            return value;
        };
        if (screen && !this._previewResizeObs && window.ResizeObserver) {
            let lastH = previewHeightPx;
            this._previewResizeObs = new ResizeObserver(() => {
                const h = screen.getBoundingClientRect().height;
                if (h && Math.abs(h - lastH) > 1) {
                    lastH = h;
                    this.applyDesignToPreview();
                    const list = document.getElementById('creator-choices-list');
                    if (list) this.updateRowSizes(list);
                }
            });
            this._previewResizeObs.observe(screen);
        }
        // テーマのフォント・アクセント色（theme_presets.js）
        if (screen && window.App.Themes) window.App.Themes.applyToElement(screen, d);
        if (screen && d.mainBgColor) {
            screen.style.backgroundColor = d.mainBgColor;
            if (d.bgImage) {
                screen.style.backgroundImage = `url(${d.bgImage})`;
                screen.style.backgroundSize = 'cover';
                screen.style.backgroundPosition = 'center';
            } else {
                screen.style.backgroundImage = (d.mainBgColor === '#0a0a0a')
                    ? 'radial-gradient(circle at center, #1a1a1a 0%, #000000 100%)'
                    : 'none';
            }
        }

        // 問題文の位置 — mirrors viewer.js's 4-direction layout. The wrapper
        // always holds q-area then c-area in that DOM order; only its
        // flex-direction changes, so "top"/"bottom" just reverse the column
        // and "left"/"right" reverse the row.
        const flexWrap = document.getElementById('creator-monitor-flexwrap');
        const qArea = document.getElementById('creator-monitor-q-area');
        const formContainer = document.getElementById('creator-form-container');
        const isFreeLayout = (this.currentType || '').startsWith('free');
        let layout = window.App.Design ? window.App.Design.normalizeLayout(d.layout) : (d.layout || 'top');
        // 中央は一問一答だけ — 他の形式では上側として描く
        if (layout === 'center' && !isFreeLayout) layout = 'top';
        // PCで書く時は、いつも問題が上・解答が下（layout_editor.js isPcWriting）。並びは右上の小さな絵で見る
        if (layout !== 'center' && window.App.LayoutEditor && window.App.LayoutEditor.isPcWriting()) layout = 'top';
        const isRow = (layout === 'left' || layout === 'right');
        const autoQ = window.App.StageQ(this.currentType, isRow); // 枠の大きさはいつも自動（モニターと同じ決まり）
        if (flexWrap) {
            flexWrap.style.flexDirection = { top: 'column', bottom: 'column-reverse', left: 'row', right: 'row-reverse' }[layout] || 'column';
            flexWrap.style.justifyContent = (layout === 'center') ? 'center' : '';
        }
        if (qArea) {
            if (isRow) {
                qArea.style.width = `${autoQ.w}%`;
                qArea.style.alignSelf = 'stretch';
                qArea.style.display = 'flex';
                qArea.style.flexDirection = 'row';
                qArea.style.justifyContent = '';
                // 問題文の上下位置（上/中央/下）— 左右配置の枠は縦長なので既定は中央
                qArea.style.alignItems = { middle: 'center', bottom: 'flex-end' }[d.qVAlign ?? autoQ.v] || 'flex-start';
                qArea.style.margin = '0';
                // 左右に置いた時は枠が細い（小=約10%）ので、内側の余白を詰める
                qArea.style.padding = '2% 0.6%';
            } else {
                // モニターと同じく画面幅の96%（プレビュー枠の左右余白2%ずつの内側いっぱい）
                qArea.style.width = '100%';
                qArea.style.alignSelf = 'center';
                qArea.style.padding = '';
                // 問題文の上下位置（枠を「中/大」にした時に効く）
                qArea.style.display = 'flex';
                qArea.style.flexDirection = 'column';
                qArea.style.alignItems = 'stretch';
                qArea.style.justifyContent = { middle: 'center', bottom: 'flex-end' }[d.qVAlign ?? autoQ.v] || 'flex-start';
                qArea.style.margin = layout === 'bottom' ? '1.2% 0 0' : '0 0 1.2%';
            }
        }
        if (formContainer) {
            // 中央配置の時は「正解を入力」欄が残りの高さを取らないようにして、
            // 問題文ごと画面の中央に寄せる
            formContainer.style.flex = (layout === 'center') ? '0 0 auto' : '1';
            // 問題文の枠・選択肢とも、モニターと同じ画面幅の96%（プレビュー
            // 枠の左右余白2%ずつの内側いっぱい）。
            // 中央配置: モニターに出るのは問題文だけなので、「正解を入力」欄は
            // プレビュー下部に浮かせて、問題文そのものを真ん中に置く
            // （正解表示中に renderPreviewReveal が付けた top/right もここで外す）
            formContainer.style.top = '';
            formContainer.style.right = '';
            if (layout === 'center') {
                formContainer.style.position = 'absolute';
                formContainer.style.left = '2%';
                formContainer.style.bottom = '4%';
            } else {
                formContainer.style.position = '';
                formContainer.style.left = '';
                formContainer.style.bottom = '';
            }
            if (isRow) {
                formContainer.style.width = `${97 - autoQ.w}%`;
                formContainer.style.alignSelf = 'stretch';
            } else {
                formContainer.style.width = (layout === 'center') ? '96%' : '100%';
                formContainer.style.alignSelf = 'center';
            }
        }

        if (qArea) {
            if (d.qBorderColor) qArea.style.borderColor = d.qBorderColor;
            if (d.qBgColor) qArea.style.backgroundColor = d.qBgColor;
            // The box's default cyan glow is a hardcoded box-shadow in
            // index.html (not tied to qBorderColor) — 問題枠 alone going
            // transparent left it lingering as a stray blue halo, so hide
            // it explicitly whenever the border itself is 透明.
            qArea.style.boxShadow = (d.qBorderColor === 'transparent') ? 'none' : '0 0 20px rgba(0,229,255,0.2)';
            // 枠の高さ — viewer.js と同じ決まりを、このプレビュー枠自身の高さに換算する（左右に置いた時は高さいっぱい）
            qArea.style.minHeight = (autoQ.h && !isRow) ? scalePreviewFontSize(autoQ.h) : '';
        }
        // input/select/textarea get a global "color:#fff !important" reset
        // (style_host.css), so a plain .style.color assignment loses to it —
        // use setProperty('color', v, 'important') to win the cascade.
        // 一問一答のタイトル（問題文の上）— 文字色・サイズ
        const qTitleEl = document.getElementById('question-title');
        if (qTitleEl) {
            qTitleEl.style.setProperty('color', d.qTitleColor || '#ffd700', 'important');
            if (d.qTitleFontSize) qTitleEl.style.setProperty('font-size', scalePreviewFontSize(d.qTitleFontSize), 'important');
            else qTitleEl.style.removeProperty('font-size');
            qTitleEl.style.setProperty('text-align', d.qTitleAlign || 'center', 'important');
            // 枠・背景（未設定なら編集用の点線枠のまま）
            qTitleEl.style.setProperty('border', d.qTitleBorderColor ? `2px solid ${d.qTitleBorderColor}` : '1px dashed rgba(255,215,0,0.6)', 'important');
            qTitleEl.style.setProperty('background', d.qTitleBgColor || 'rgba(0,0,0,0.45)', 'important');
        }
        const qText = document.getElementById('question-text');
        if (qText) {
            if (d.qTextColor) qText.style.setProperty('color', d.qTextColor, 'important');
            qText.style.setProperty('text-align', d.align || 'center', 'important');
            if (d.qFontSize) qText.style.setProperty('font-size', scalePreviewFontSize(d.qFontSize), 'important');
            // パネルの「タイトル」は小さな1行の欄（デザインの問題文の大きさを使わない）
            if (document.getElementById('creator-view')?.classList.contains('pbq-title')) {
                qText.style.setProperty('font-size', '16px', 'important');
                qText.style.setProperty('text-align', 'left', 'important');
            }
            // 縦書き — 枠の高さいっぱいに縦に流す
            if (d.qWritingMode === 'vertical') {
                qText.style.setProperty('writing-mode', 'vertical-rl', 'important');
                qText.style.setProperty('max-height', 'none', 'important');
                qText.style.setProperty('min-height', isRow ? '0' : '6em', 'important');
                qText.style.setProperty('height', '100%', 'important');
                qText.style.setProperty('width', '100%', 'important');
                qText.style.setProperty('align-self', 'stretch', 'important');
            } else {
                ['writing-mode', 'max-height', 'min-height', 'width', 'align-self'].forEach(k => qText.style.removeProperty(k));
                this.fitQuestionTextHeight();
            }
        }

        // A/B/C/D labels stay the app's fixed cyan accent — they're an editor
        // affordance, not part of the on-air 問題文/選択肢 design, so they
        // don't track any design color (previously wrongly tied to
        // qBorderColor, which looked like an unrelated color was "linked").

        // input/select/textarea get a global "color:#fff !important" reset
        // (style_host.css), so a plain .style.color assignment loses to it —
        // use setProperty('color', v, 'important') to win the cascade. Also
        // set it as a CSS var so the ::placeholder text (shown before the
        // user types anything) visibly reflects the color too — ::placeholder
        // can't be reached via .style, only via a stylesheet rule.
        document.querySelectorAll('#creator-form-container .choice-text-input, #creator-form-container .row-input').forEach(el => {
            if (d.cTextColor) {
                el.style.setProperty('color', d.cTextColor, 'important');
                el.style.setProperty('--creator-choice-text-color', d.cTextColor);
            }
            if (d.cFontSize) el.style.setProperty('font-size', scalePreviewFontSize(d.cFontSize), 'important');
            el.style.setProperty('text-align', d.cAlign || 'left', 'important');
        });

        // 選択肢の記号 — 種類（A/a/1/I）と文字色（デザインのテキスト「記号」）
        const prefixColor = d.cPrefixColor || '#00e5ff';
        document.querySelectorAll('#creator-form-container .choice-label-text').forEach((el, i) => {
            el.textContent = window.App.ChoiceLabel(i, window.App.CreatorPrefix());
            el.style.color = prefixColor;
            el.style.textShadow = d.cPrefixColor ? 'none' : '0 0 8px rgba(0,229,255,0.4)';
        });
        if (!this.oxMode) {
            document.querySelectorAll('#creator-form-container .choice-row .choice-text-input').forEach((inp, i) => {
                inp.placeholder = ''; // 欄の中の見本の文字は出さない（左の記号で分かる）
            });
        }

        // 選択背景/選択枠 — applied to each row (the editor's own
        // correct-answer highlight is layered on top for .choice-row, so it
        // stays visible while editing).
        document.querySelectorAll('#creator-form-container .choice-row').forEach(row => {
            const chk = row.querySelector('input[type="checkbox"], input[type="radio"]');
            // 塗るのは枠（.choice-frame）— 行そのものは枠と右横の記号の並び
            row = row.querySelector('.choice-frame') || row;
            row.style.background = this.rowBackground(chk && chk.checked);
            // Full border, not just the bottom edge — matches viewer.js's
            // actual .choice-item (always a full border, grid or not).
            // Border-bottom-only made each row/grid-cell look like it was
            // lit from below instead of a flat, evenly-bordered box.
            if (d.cBorderColor) row.style.borderColor = d.cBorderColor;
        });
        document.querySelectorAll('#creator-form-container .sort-row, #creator-form-container .multi-row, #creator-form-container .assoc-row').forEach(row => {
            row = row.querySelector('.row-frame') || row; // 塗るのは枠
            if (d.cBgColor) row.style.background = d.cBgColor;
            if (d.cBorderColor) row.style.borderColor = d.cBorderColor;
        });

        // 選択肢/項目の配置（行数/列数）: mirrors viewer.js's .c-area grid,
        // which applies to any type with a .c list (choice/sort/multi/
        // ranking/assoc) — not just 択一, despite this being named after
        // it. #creator-choices-list is reused as the wrapper id across all
        // of those types' renderForm branches (only one exists at a time),
        // so its presence alone is enough to gate this — no need to check
        // this.currentType too (previously restricted to 'choice', which
        // silently no-opped the same setting for sort/multi/assoc).
        const choicesList = document.getElementById('creator-choices-list');
        if (choicesList) {
            const isOx = !!this.oxMode && (this.currentType || '').startsWith('choice');
            if (isOx) {
                // まるばつ: ○ を左半分、× を右半分
                choicesList.style.display = 'grid';
                choicesList.style.gridTemplateColumns = '1fr 1fr';
                choicesList.style.gridTemplateRows = '1fr';
                choicesList.style.flexDirection = '';
                const ph = (document.getElementById('creator-monitor-preview') || {}).offsetHeight || 300;
                choicesList.querySelectorAll('.choice-text-input').forEach((inp, i) => {
                    inp.style.setProperty('color', i === 0 ? '#22c55e' : '#ef4444', 'important');
                    // モニターの ○× と同じく大きく（プレビューの高さ基準）
                    inp.style.setProperty('font-size', `${Math.round(ph * 0.28)}px`, 'important');
                    inp.style.setProperty('line-height', '1', 'important');
                    inp.style.setProperty('text-align', 'center', 'important');
                });
            } else {
                // 縦×横を決めても書く欄は1列（横いっぱい）。並びは右上の小さなモニターで見る — 横3以上で書く欄が潰れて字が見えなかった（並べ替えと同じ形 2026-12-29 持ち主）
                choicesList.style.display = 'flex';
                choicesList.style.flexDirection = 'column';
                choicesList.style.gridTemplateColumns = '';
            }
        }
    },

    // 並べ替え・予想（競馬・ヒット＆ブロー）の候補は、PCの書く画面ではデザインの並び（行・列）にかかわらず1列の行
    //   （番号の四角・画像・× の並べ替えの形。2列にすると枠が縦に伸び、番号の四角が離れて並べ替えと別の画面に見えた — 2026-12-29 持ち主）
    //   モニターの並びはデザインのとおり（viewer.js）。配置を決める枠（.cvf）は別
    sortEditList: function () {
        if (this.currentType !== 'sort') return false;
        const cv = document.getElementById('creator-view'), pv = document.getElementById('creator-monitor-preview');
        return !!(cv && cv.classList.contains('cp-on') && !(pv && pv.classList.contains('cvf')));
    },

    // Background for a .choice-row, reflecting 選択背景 (cBgColor) as the
    // base tint while keeping the correct-answer highlight visible on top
    // (an editor-only affordance — the real viewer has no "checked" state).
    // スマホの入力画面は見やすさ優先 — 選択肢の背景・枠の色（見た目の設定）は映さない
    plainEditing: function () {
        const M = window.App.CreatorMobile;
        return !!(M && M.isMobile());
    },
    // 〇×のタイル: 選んだ方だけ金の枠・明るい印・「正解」。選んでいない方は沈める
    paintOx: function (parent) {
        parent.querySelectorAll('.choice-row').forEach(r => {
            const on = !!r.querySelector('.choice-correct-chk')?.checked;
            r.classList.toggle('is-correct', on);
            // 枠は外して、中のタイル（.cf-ox-face）だけで見せる（色は style_host.css）
            const f = r.querySelector('.choice-frame');
            if (f) { f.style.background = 'transparent'; f.style.border = 'none'; f.style.padding = '0'; }
        });
    },
    // 流れる2択を書いている所か
    twoOn: function () {
        const conf = window.App.Data.currentConfig || {};
        return !!conf.slideshow && conf.slideKind === 'two' && this.currentType === 'choice_single';
    },
    // 言葉の行の左右の切り替えに、今のグループの名前を出す
    paintTwo: function () {
        const names = [0, 1].map(i => (document.getElementById(`two-side-${i}`)?.value || '').trim() || ['左', '右'][i]);
        document.querySelectorAll('#creator-choices-list .choice-row').forEach(row => row.querySelectorAll('.two-pick button').forEach((b, i) => {
            const on = row.dataset.side === String(i);
            b.textContent = names[i];
            b.classList.toggle('on', on);
            b.setAttribute('aria-checked', String(on));
        }));
    },
    // 書いた2つのグループと言葉（追加・保存とプレビューで同じ物を読む）
    readTwo: function () {
        const c = [];
        let correct = '';
        document.querySelectorAll('#creator-choices-list .choice-row').forEach(row => {
            const val = (row.querySelector('.choice-text-input')?.value || '').trim();
            if (val) { c.push(val); correct += row.dataset.side || '_'; }
        });
        return window.App.Flow.twoData([0, 1].map(i => (document.getElementById(`two-side-${i}`)?.value || '').trim()), c, correct);
    },
    rowBackground: function (checked) {
        const c = this.plainEditing() ? '' : (window.App.Data.currentDesign || {}).cBgColor;
        const rgb = this.choiceSubtype === 'multi' ? '220, 38, 38' : '201, 162, 74'; // ダウトは赤
        if (checked) return c ? `linear-gradient(90deg, rgba(${rgb},0.35) 0%, ${c} 100%)` : `linear-gradient(90deg,rgba(${rgb},0.16) 0%,transparent 100%)`;
        return c || 'linear-gradient(90deg, rgba(255,255,255,0.04) 0%, transparent 100%)';
    },
    rowHoverBackground: function (checked) {
        if (checked) return this.rowBackground(true);
        const c = this.plainEditing() ? '' : (window.App.Data.currentDesign || {}).cBgColor;
        return c ? `linear-gradient(90deg, rgba(255,255,255,0.15) 0%, ${c} 100%)` : 'linear-gradient(90deg,rgba(255,255,255,0.08) 0%,transparent 100%)';
    },

    // --- Choice Input: viewer .choice-item style (full-width horizontal row) ---
    //   side … 流れる2択の言葉の振り分け（'0' 左・'1' 右）
    addChoiceInput: function (parent, index, text = "", checked = false, side = '') {
        const limit = this.rowMax('choice');
        if (parent.children.length >= limit) { window.App.Dialog.alert(`選択肢の上限は${limit}個までです`); return; }

        const idx = (index !== undefined) ? index : parent.children.length;
        const label = window.App.ChoiceLabel(idx, window.App.CreatorPrefix());

        // .choice-row は「枠の左横の A/B/C/D ＋ 枠（.choice-frame）」の横並び。
        // 記号を枠の外に出して、枠の中は選択肢の文字だけに広く使う。
        const row = document.createElement('div');
        row.className = 'choice-row';
        row.style.cssText = `
            display:flex; align-items:stretch; gap:6px;
            margin:0; padding:0; border:none; background:none;
            cursor:pointer; flex:1; min-height:var(--qc-row-min, 0px);
        `;
        const borderC = (window.App.Data.currentDesign || {}).cBorderColor;
        const frame = document.createElement('div');
        frame.className = 'choice-frame';
        frame.style.cssText = `
            flex:1; min-width:0; display:flex; align-items:center;
            background:${this.rowBackground(checked)};
            border:1px solid ${borderC || 'rgba(255,255,255,0.1)'};
            border-radius:6px; padding:0 10px;
            transition:background 0.2s; overflow:hidden;
        `;
        row.onmouseenter = () => {
            if (!chk.checked) frame.style.background = this.rowHoverBackground(false);
        };
        row.onmouseleave = () => {
            frame.style.background = this.rowBackground(chk.checked);
        };

        // A/B/C/D — 枠の左横
        const labelSpan = document.createElement('span');
        labelSpan.className = 'choice-label-text';
        labelSpan.style.cssText = `
            flex:0 0 auto; min-width:1.2em; display:flex; align-items:center; justify-content:center;
            color:#c9a24a; font-weight:900;
            font-family:'Arial Black',sans-serif;
            font-size:min(1.1rem,3vw);
            text-shadow:0 0 8px rgba(0,229,255,0.4);
        `;
        labelSpan.textContent = label;

        // Editable text field
        // 長い選択肢も全部見えるよう、文字量に合わせて縦に伸びる欄（App.GrowText）
        const inp = document.createElement('textarea');
        inp.rows = 1;
        inp.className = 'choice-text-input grow-ta';
        inp.placeholder = '';
        inp.value = text;
        const cTextC = (window.App.Data.currentDesign || {}).cTextColor;
        inp.style.cssText = `
            flex:1; min-width:0; background:transparent; border:none;
            color:${cTextC || '#ddd'}; font-size:min(1rem,2.8vw);
            outline:none; padding:0; margin:0; line-height:1.2;
        `;
        if (cTextC) inp.style.setProperty('--creator-choice-text-color', cTextC);
        inp.onfocus = () => inp.style.setProperty('color', '#fff', 'important');
        inp.onblur  = () => inp.style.setProperty('color', (window.App.Data.currentDesign && window.App.Data.currentDesign.cTextColor) || '#ddd', 'important');

        // Correct-answer toggle
        // 択一は正解を複数選べる checkbox（まるばつだけは ○×どちらか1つの radio）
        const inputType = this.oxMode ? 'radio' : 'checkbox';
        const chk = document.createElement('input');
        chk.type  = inputType;
        chk.name  = 'creator-choice-correct-group';
        chk.className = 'choice-correct-chk';
        chk.checked = checked;
        chk.title = this.choiceSubtype === 'multi' ? 'ドボン' : '正解';
        chk.style.cssText = 'transform:scale(1.3); cursor:pointer; margin-left:8px; flex-shrink:0;';

        // 正解の印は右の四角（並べ替えの順番の四角と同じ形 — 2026-12-11 持ち主の希望）
        const markBox = document.createElement('div');
        markBox.className = 'choice-mark-box';
        markBox.title = this.choiceSubtype === 'multi' ? 'ドボン' : '正解';
        markBox.innerHTML = '<svg viewBox="0 0 24 24" width="60%" height="60%" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

        chk.onchange = () => {
            // 単一解答（radio）は他の行の選択が外れるので、全行を塗り直す
            parent.querySelectorAll('.choice-row').forEach(r => {
                const f = r.querySelector('.choice-frame');
                const c = r.querySelector('.choice-correct-chk');
                if (f && c) f.style.background = this.rowBackground(c.checked);
            });
            if (this.oxMode) this.paintOx(parent);
        };

        // Click row body to toggle correct
        row.onclick = (e) => {
            if (e.target === inp || e.target === delBtn || e.target === chk || (e.target.closest && e.target.closest('.row-more, .cimg-btn, .cimg-x'))) return;
            chk.checked = (inputType === 'radio') ? true : !chk.checked;
            chk.dispatchEvent(new Event('change'));
        };

        // Delete button
        const delBtn = document.createElement('button');
        delBtn.textContent = '×';
        delBtn.className = 'btn-remove-choice';
        delBtn.style.cssText = 'background:none; border:none; color:rgba(255,255,255,0.25); font-size:var(--fs-sm); cursor:pointer; padding:2px 4px; margin-left:4px; flex-shrink:0;';
        delBtn.title = '削除';
        delBtn.onclick = (e) => { e.stopPropagation(); row.remove(); this.updateLabels(parent); this.updateRowSizes(parent); };

        frame.appendChild(inp);
        const two = this.twoOn();
        if (two) {
            // 流れる2択: 正解の印の代わりに、左右のどちらか
            row.dataset.side = side === '0' || side === '1' ? side : '';
            const seg = document.createElement('div');
            seg.className = 'two-pick';
            seg.setAttribute('role', 'radiogroup');
            seg.innerHTML = [0, 1].map(i => `<button type="button" role="radio" class="fl-${window.App.Flow.KEYS[i]}" data-side="${i}"></button>`).join('');
            seg.querySelectorAll('button').forEach(b => { b.onclick = (e) => { e.stopPropagation(); row.dataset.side = b.dataset.side; this.paintTwo(); seg.dispatchEvent(new Event('change', { bubbles: true })); }; });
            frame.appendChild(seg);
            row.onclick = null;
        } else {
            frame.appendChild(chk);
            if (!this.oxMode) frame.appendChild(markBox);
        }
        frame.appendChild(delBtn);
        row.appendChild(labelSpan);
        row.appendChild(frame);

        parent.appendChild(row);
        if (two) this.paintTwo();
        this.rowsDone(parent);
    },

    // 並べ替え/多答/連想の行を択一と同じ「左横の記号 ＋ 枠」に組み替える
    // — 記号（.row-label）を枠の外に出し、枠（.row-frame）の中は入力欄と
    // ボタンだけにして、文字の幅を広く取る。
    // PC: 行の番号をつかんで上下に動かし、順番を入れ替える（連想のヒント — 2026-12-26 持ち主「ヒントの順番変えたい」）
    //   スマホの作る画面（cm-on）は浮き上がる入力なので触らない
    _dragByNumber: function (row, parent, rowSel, renumber) {
        const handle = row.querySelector('.row-label');
        if (!handle) return;
        handle.classList.add('row-grip');
        handle.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 || document.getElementById('creator-view')?.classList.contains('cm-on')) return;
            e.preventDefault();
            e.stopPropagation();
            row.classList.add('row-dragging'); // 行を動かすとつかみ（capture）が外れるので、画面全体で動きを聞く
            const startOrder = [...parent.querySelectorAll(rowSel)];
            const move = (ev) => {
                const rows = [...parent.querySelectorAll(rowSel)].filter(r => r !== row);
                const after = rows.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
                if (after) { if (row.nextElementSibling !== after) parent.insertBefore(row, after); }
                else if (rows.length && rows[rows.length - 1].nextElementSibling !== row) rows[rows.length - 1].after(row);
                renumber();
            };
            const up = () => {
                document.removeEventListener('pointermove', move);
                document.removeEventListener('pointerup', up);
                document.removeEventListener('pointercancel', up);
                row.classList.remove('row-dragging');
                const now = [...parent.querySelectorAll(rowSel)];
                if (now.some((r, i) => r !== startOrder[i])) {
                    renumber();
                    this.updateRowSizes(parent);
                    this.applyDesignToPreview();
                    // 下書き・プレビュー・未保存の印は入力と同じ道で知らせる
                    row.querySelector('textarea, input')?.dispatchEvent(new Event('input', { bubbles: true }));
                }
            };
            document.addEventListener('pointermove', move);
            document.addEventListener('pointerup', up);
            document.addEventListener('pointercancel', up);
        });
    },
    _frameRow: function (row) {
        const label = row.querySelector('.row-label');
        const frame = document.createElement('div');
        frame.className = 'row-frame';
        frame.style.cssText = `
            flex:1; min-width:0; display:flex; align-items:center;
            background:linear-gradient(90deg,rgba(255,255,255,0.04) 0%,transparent 100%);
            border:1px solid rgba(255,255,255,0.1);
            border-radius:6px; padding:2px 10px; overflow:hidden;
        `;
        Array.from(row.childNodes).forEach(n => { if (n !== label) frame.appendChild(n); });
        row.style.cssText = `
            display:flex; align-items:stretch; gap:6px;
            margin:0; padding:0; border:none; background:none;
            cursor:pointer; flex:1; min-height:var(--qc-row-min, 0px);
        `;
        if (label) {
            label.style.marginRight = '0';
            label.style.flex = '0 0 auto';
            label.style.display = 'flex';
            label.style.alignItems = 'center';
            label.style.justifyContent = 'center';
            row.appendChild(label);
        }
        row.appendChild(frame);
        const inp = frame.querySelector('.row-input');
        if (inp) { inp.style.minWidth = '0'; inp.style.padding = '0'; inp.style.margin = '0'; inp.style.lineHeight = '1.2'; }
    },

    // 1問に書ける言葉の数（書く欄とまとめ作成で同じ）
    rowMax: function (k) {
        return k === 'choice' ? (this.choiceSubtype === 'multi' ? 36 : 20) : k === 'sort' ? (this.rankPick === 'bet' ? window.App.RankPick.HEADS.max : 20) : 100;
    },
    addSortInput: function (parent, index, text = "", rank = "") {
        // 競馬は18頭まで（JRAの一番多い頭数 — rank_pick.js HEADS）。前に作った19・20頭の問題はそのまま開く
        const cap = index === undefined ? this.rowMax('sort') : 20;
        if (parent.children.length >= cap) { window.App.Dialog.alert(cap < 20 ? `${cap}頭まで` : "並べ替え問題の上限は20個までです"); return; }
        const row = document.createElement('div');
        row.className = 'sort-row';
        row.style.cssText = `
            display:flex; align-items:center;
            background:linear-gradient(90deg,rgba(255,255,255,0.04) 0%,transparent 100%);
            border:1px solid rgba(255,255,255,0.1);
            border-radius:6px;
            cursor:pointer; transition:background 0.2s;
            flex:1; min-height:0; overflow:hidden;
        `;

        row.innerHTML = `
            <span class="sort-label row-label" style="color:#00e5ff;font-weight:900;font-family:'Arial Black',sans-serif;margin-right:min(16px,3vw);font-size:min(1.1rem,3vw);min-width:min(22px,4vw);text-shadow:0 0 8px rgba(0,229,255,0.4);">${window.App.SortMark({ rp: this.rankPick }, index)}</span>
            <textarea rows="1" class="sort-text-input row-input grow-ta" placeholder="" style="flex:1;background:transparent;border:none;color:#ddd;font-size:min(1rem,2.8vw);outline:none;padding:2px 0;">${String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</textarea>
            <button type="button" class="sort-rank-box" aria-label="順番" style="width:min(36px,5vw);height:min(36px,5vw);border:none;box-shadow:inset 0 0 0 2px #444;border-radius:8px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-weight:900;font-size:min(1rem,2.5vw);color:#c9a24a;background:rgba(0,0,0,0.3);margin-left:8px;flex-shrink:0;padding:0;">${rank || ''}</button>
            <input type="hidden" class="sort-order-input" value="${rank || ''}">
            <button class="btn-remove-sort" style="background:none;border:none;color:rgba(255,255,255,0.25);font-size:var(--fs-sm);cursor:pointer;padding:2px 4px;margin-left:4px;flex-shrink:0;">×</button>
        `;
        this._frameRow(row);

        // Bind events
        const rankBox = row.querySelector('.sort-rank-box');
        const hidden = row.querySelector('.sort-order-input');
        // 四角はボタン（キーボードの Tab・Enter でも付けられる — 2026-12-24 確認 17）。番号の付いた四角を押すと、その番号を外して後ろを詰める
        rankBox.onclick = (e) => {
            e.stopPropagation();
            if (hidden.value) {
                const gone = parseInt(hidden.value) || 0;
                let max = 0;
                parent.querySelectorAll('.sort-row').forEach(r => {
                    const h = r.querySelector('.sort-order-input');
                    let n = parseInt(h.value) || 0;
                    if (n === gone) n = 0; else if (gone && n > gone) n--;
                    h.value = n ? n : '';
                    r.querySelector('.sort-rank-box').textContent = n ? n : '';
                    max = Math.max(max, n);
                });
                this.nextSortRank = max + 1;
                this.paintSortNext(parent);
                return;
            }
            // 中身のない項目には番号を付けない（足したばかりの空の行に番号が付いていた）
            if (!row.querySelector('.sort-text-input').value.trim()) {
                if (window.App.Ui) window.App.Ui.showToast('先に項目を書いてください');
                return;
            }
            hidden.value = this.nextSortRank;
            rankBox.textContent = this.nextSortRank;
            this.nextSortRank++;
            this.paintSortNext(parent);
        };
        // 書いた・消した時に、次に押せる四角の光り方を合わせる
        row.querySelector('.sort-text-input').addEventListener('input', () => this.paintSortNext(parent));

        row.querySelector('.btn-remove-sort').onclick = () => {
            // 消した項目の番号だけ抜いて、残りの順番は詰めて残す（前は全部の番号が消えていた）
            const gone = parseInt(hidden.value) || 0;
            row.remove();
            this.updateSortLabels(parent);
            let max = 0;
            parent.querySelectorAll('.sort-row').forEach(r => {
                const h = r.querySelector('.sort-order-input');
                let n = parseInt(h.value) || 0;
                if (gone && n > gone) n--;
                h.value = n ? n : '';
                r.querySelector('.sort-rank-box').textContent = n ? n : '';
                max = Math.max(max, n);
            });
            this.nextSortRank = max + 1;
            this.paintSortNext(parent);
            this.updateRowSizes(parent);
        };
        parent.appendChild(row);
        this.rowsDone(parent);
    },

    // 並べ替え: 番号の付いた四角は青、次に押せる四角（中身があって番号がまだ）は金の枠で光らせる。
    //   スマホは見出しに「次は◯番目」を出す（リセットした後に何を押すか分かるように）
    paintSortNext: function (parent) {
        if (!parent) return;
        let open = 0;
        parent.querySelectorAll('.sort-row').forEach(row => {
            const box = row.querySelector('.sort-rank-box');
            const val = row.querySelector('.sort-order-input').value;
            const has = !!row.querySelector('.sort-text-input').value.trim();
            const next = !val && has;
            if (next) open++;
            box.classList.toggle('sort-next', next);
            box.style.boxShadow = `inset 0 0 0 2px ${val ? '#3a3a42' : next ? '#c9a24a' : '#2a2a30'}`; // 付けた番号は文字の金で見せ、枠は静かに
        });
        this.sortOpenCount = open;
        window.App.MakeParts.draw();
    },

    updateSortLabels: function (parent) {
        parent.querySelectorAll('.sort-row').forEach((row, i) => {
            const label = row.querySelector('.sort-label');
            if (label) label.textContent = window.App.SortMark({ rp: this.rankPick }, i);
            // Also update radio value if single
            const radio = row.querySelector('input[type="radio"]');
            if (radio) radio.value = i;
        });
    },

    resetSortRanks: function (parent) {
        this.nextSortRank = 1;
        parent.querySelectorAll('.sort-row').forEach(row => {
            row.querySelector('.sort-order-input').value = "";
            const box = row.querySelector('.sort-rank-box');
            box.textContent = "";
        });
        this.paintSortNext(parent);
    },

    addMultiInput: function (parent, index, text = "", isRanking = false) {
        const idx = (index !== undefined) ? index : parent.children.length;
        const row = document.createElement('div');
        row.className = 'multi-row';
        row.style.cssText = `
            display:flex; align-items:center;
            background:linear-gradient(90deg,rgba(255,255,255,0.04) 0%,transparent 100%);
            border:1px solid rgba(255,255,255,0.1);
            border-radius:6px;
            cursor:pointer; transition:background 0.2s;
            flex:1; min-height:0; overflow:hidden;
        `;
        // 多答は順番が関係ないので番号は控えめに（いくつ書いたか数えられるように。PCだけ出す）。ランキングは「○位」
        const labelText = `${idx + 1}位`;
        const placeholder = ''; // 欄の中の見本の文字は出さない（左の番号で分かる。2026-12-11 全形式でそろえた）
        row.innerHTML = `
            ${isRanking ? `<span class="multi-label row-label" style="color:#00e5ff;font-weight:900;font-family:'Arial Black',sans-serif;margin-right:min(16px,3vw);font-size:min(1.1rem,3vw);min-width:min(22px,4vw);text-shadow:0 0 8px rgba(0,229,255,0.4);">${labelText}</span>` : `<span class="multi-no">${idx + 1}</span>`}
            <textarea rows="1" class="multi-text-input row-input grow-ta" placeholder="${placeholder}" style="flex:1;background:transparent;border:none;color:#ddd;font-size:min(1rem,2.8vw);outline:none;padding:2px 0;">${String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</textarea>
            <button class="btn-remove-multi" style="background:none;border:none;color:rgba(255,255,255,0.25);font-size:var(--fs-sm);cursor:pointer;padding:2px 4px;margin-left:4px;flex-shrink:0;">×</button>
        `;
        this._frameRow(row);
        row.querySelector('.btn-remove-multi').onclick = () => {
            row.remove();
            // Re-index labels
            parent.querySelectorAll('.multi-row').forEach((r, i) => {
                const lbl = r.querySelector('.multi-label');
                if (lbl) lbl.textContent = isRanking ? `${i + 1}位` : `${i + 1}`;
                const no = r.querySelector('.multi-no');
                if (no) no.textContent = i + 1;
                // 入力欄の見本の文字（○位の答え）も番号に合わせて振り直す
                const inp = r.querySelector('.multi-text-input');
                if (inp) inp.placeholder = " ";
            });
            this.updateRowSizes(parent);
        };
        parent.appendChild(row);
        this.rowsDone(parent);
    },

    addAssocInput: function (parent, index, text = "") {
        const idx = (index !== undefined) ? index : parent.children.length;
        const row = document.createElement('div');
        row.className = 'assoc-row';
        row.style.cssText = `
            display:flex; align-items:center;
            background:linear-gradient(90deg,rgba(255,255,255,0.04) 0%,transparent 100%);
            border:1px solid rgba(255,255,255,0.1);
            border-radius:6px;
            cursor:pointer; transition:background 0.2s;
            flex:1; min-height:0; overflow:hidden;
        `;
        row.innerHTML = `
            <span class="assoc-label row-label" style="color:#00e5ff;font-weight:900;font-family:'Arial Black',sans-serif;margin-right:min(16px,3vw);font-size:min(1.1rem,3vw);min-width:min(22px,4vw);text-shadow:0 0 8px rgba(0,229,255,0.4);">${idx + 1}</span>
            <textarea rows="1" class="assoc-text-input row-input grow-ta" placeholder=" " style="flex:1;background:transparent;border:none;color:#ddd;font-size:min(1rem,2.8vw);outline:none;padding:2px 0;">${String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</textarea>
            <button class="btn-remove-assoc" style="background:none;border:none;color:rgba(255,255,255,0.25);font-size:var(--fs-sm);cursor:pointer;padding:2px 4px;margin-left:4px;flex-shrink:0;">×</button>
        `;
        this._frameRow(row);
        this._dragByNumber(row, parent, '.assoc-row', () => {
            parent.querySelectorAll('.assoc-row').forEach((r, i) => { const l = r.querySelector('.assoc-label'); if (l) l.textContent = `${i + 1}`; });
        });
        row.querySelector('.btn-remove-assoc').onclick = () => {
            row.remove();
            parent.querySelectorAll('.assoc-row').forEach((r, i) => {
                const lbl = r.querySelector('.assoc-label');
                if (lbl) lbl.textContent = `${i + 1}`;
            });
            this.updateRowSizes(parent);
        };
        parent.appendChild(row);
        this.rowsDone(parent);
    },

    // 数字予想の項目1行（項目名・数・削除）
    addNumGameRow: function (list, name, value) {
        const row = document.createElement('div');
        row.className = 'ng-row';
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        row.innerHTML = `
            <span class="ng-no"></span>
            <input type="text" class="ng-name row-input" placeholder="項目名" value="${esc(name)}">
            <input type="number" class="ng-value" placeholder="数" value="${esc(value)}">
            <button type="button" class="ng-del" title="削除">×</button>`;
        row.querySelector('.ng-del').onclick = () => { row.remove(); this.renumberNumGame(list); };
        list.appendChild(row);
        this.renumberNumGame(list);
        return row;
    },
    renumberNumGame: function (list) {
        list.querySelectorAll('.ng-row .ng-no').forEach((el, i) => { el.textContent = i + 1; });
    },
    // 入力済みの項目（項目名が空の行は飛ばす）。keepEmpty はプレビュー用に空欄も残す
    readNumGameItems: function (keepEmpty) {
        const items = [];
        document.querySelectorAll('#ng-items-list .ng-row').forEach(row => {
            const name = (row.querySelector('.ng-name')?.value || '').trim();
            const raw = (row.querySelector('.ng-value')?.value || '').trim();
            if (!name && !keepEmpty) return;
            items.push({ name, value: raw === '' ? '' : Number(raw) });
        });
        return items;
    },
    // 表計算ソフトからまとめて貼り付け（1行1項目: 項目名[タブ]数）
    openNumGamePaste: function (list) {
        const existing = document.getElementById('ng-paste-modal');
        if (existing) existing.remove();
        const overlay = document.createElement('div');
        overlay.id = 'ng-paste-modal';
        overlay.className = 'design-modal-overlay';
        overlay.innerHTML = `
            <div class="design-modal-content">
                <h3 class="modal-title">項目のまとめ作成</h3>
                <textarea id="ng-paste-text" placeholder="マクドナルド	2900
スターバックス	1900" style="width:100%; height:180px; min-height:180px; padding:8px; box-sizing:border-box; font-size:var(--fs-sm); background:var(--qc-s2); color:var(--qc-text); border:none; border-radius:8px; resize:vertical;"></textarea>
                <label class="qc-sw-row" style="margin:8px 0;"><span>今の一覧を置き換え</span><input type="checkbox" class="qc-sw" id="ng-paste-replace"></label>
                <div class="qd-btns">
                    <button type="button" class="qd-btn qd-cancel" id="ng-paste-cancel">閉じる</button>
                    <button type="button" class="qd-btn qd-ok" id="ng-paste-ok">追加</button>
                </div>
            </div>`;
        const close = () => window.App.Sheet.hide(overlay);
        // 書きかけは、ほかの貼り付けの窓と同じく聞いてから閉じる（外側を押して消えないように）
        overlay.querySelector('#ng-paste-cancel').onclick = async () => {
            if (overlay.querySelector('#ng-paste-text').value.trim() && !(await window.App.Dialog.confirm('追加していない項目があります', { ok: '消して閉じる', danger: true }))) return;
            close();
        };
        window.App.Sheet.show(overlay, () => overlay.querySelector('#ng-paste-cancel').click());
        overlay.querySelector('#ng-paste-ok').onclick = () => {
            const text = overlay.querySelector('#ng-paste-text').value;
            // 「項目名 ＋ 区切り（タブ/空白/カンマ）＋ 数」— 数の中のカンマ（2,900）は外す
            const rows = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
                const m = /^(.*?)[\t\s,，]+(-?[\d,，.]+)\s*$/.exec(l);
                if (!m) return null;
                const name = m[1].trim();
                const num = Number(m[2].replace(/[,，]/g, ''));
                return (name && !isNaN(num)) ? { name, value: num } : null;
            }).filter(Boolean);
            if (!rows.length) { window.App.Dialog.alert('「項目名[タブ]数」の行が見つかりませんでした'); return; }
            if (overlay.querySelector('#ng-paste-replace').checked) list.innerHTML = '';
            else list.querySelectorAll('.ng-row').forEach(r => { if (!r.querySelector('.ng-name').value.trim() && !r.querySelector('.ng-value').value.trim()) r.remove(); });
            this.layRows(list, () => rows.forEach(r => this.addNumGameRow(list, r.name, r.value)));
            window.App.Ui.showToast(`${rows.length}項目を追加しました`);
            close();
        };
    },

    addBjCardInput: function (parent, index, text = "", value = "") {
        const idx = (index !== undefined) ? index : parent.children.length;
        const row = document.createElement('div');
        row.className = 'flex-center gap-5';
        row.innerHTML = `
            <span class="bold cyan text-lg" style="min-width:45px; text-align:center;">Card${idx + 1}</span>
            <input type="text" class="bj-card-text flex-1" placeholder="カード名（例: 7）" value="${text}">
            <input type="number" class="bj-card-value" placeholder="数値" value="${value}" style="width:80px;">
            <button class="btn-mini btn-dark w-30">×</button>
        `;
        row.querySelector('button').onclick = () => {
            row.remove();
            Array.from(parent.children).forEach((r, i) => {
                r.querySelector('span').textContent = `Card${i + 1}`;
            });
        };
        parent.appendChild(row);
    },

    // 文字パネル (letter_select): each step is one character position of the
    // final answer — a 正解 letter plus optional ダミー (decoy) letters.
    // player.js pools every step's correct+dummy letters into one shuffled
    // panel, so a step needs at least a 正解 to be meaningful.
    renderLetterStepList: function () {
        const container = document.getElementById('letter-step-container');
        if (!container) return;
        container.innerHTML = '';

        this.currentLetterSteps.forEach((step, i) => {
            if (!step.dummies) step.dummies = [];
            const row = document.createElement('div');
            row.className = 'letter-step-row';
            row.style.cssText = 'display:flex; align-items:center; gap:6px; margin-bottom:8px; padding:8px; background:#1a1a1a; border-radius:8px; border:1px solid #333;';
            row.innerHTML = `
                <span style="color:#c9a24a; font-weight:900; font-size:0.85rem; min-width:18px; text-align:center;">${i + 1}</span>
                <input type="text" class="letter-step-correct" maxlength="2" value="${step.correct || ''}" placeholder="正解" style="
                    width:42px; padding:6px 2px; text-align:center; background:#0c0c0f; border:1px solid #3a3a42;
                    border-radius:6px; color:#00ff88; font-weight:400; font-size:var(--fs-sm); flex-shrink:0;
                ">
                <div class="letter-step-dummies" style="display:flex; gap:4px; flex-wrap:wrap; flex:1; align-items:center;"></div>
                <button type="button" class="letter-step-del-btn" title="この文字を削除" style="
                    background:none; border:none; color:rgba(255,255,255,0.3); font-size:var(--fs-md); cursor:pointer; flex-shrink:0;
                ">×</button>
            `;

            const dummiesWrap = row.querySelector('.letter-step-dummies');
            step.dummies.forEach((d, di) => {
                const dInp = document.createElement('input');
                dInp.type = 'text';
                dInp.maxLength = 2;
                dInp.value = d;
                dInp.placeholder = 'ダミー';
                dInp.style.cssText = 'width:36px; padding:5px 2px; text-align:center; background:#0c0c0f; border:1px dashed #3a3a42; border-radius:6px; color:#ff8888; font-size:var(--fs-sm);';
                dInp.oninput = () => { step.dummies[di] = dInp.value; };
                dummiesWrap.appendChild(dInp);
            });
            const addDummyBtn = document.createElement('button');
            addDummyBtn.type = 'button';
            addDummyBtn.textContent = '+';
            addDummyBtn.title = 'ダミー文字を追加';
            addDummyBtn.style.cssText = 'width:26px; height:26px; background:rgba(201, 162, 74,0.08); border:none; border-radius:6px; color:#c9a24a; cursor:pointer; font-size:var(--fs-sm); flex-shrink:0;';
            addDummyBtn.onclick = () => { step.dummies.push(''); this.renderLetterStepList(); };
            dummiesWrap.appendChild(addDummyBtn);

            row.querySelector('.letter-step-correct').oninput = (e) => { step.correct = e.target.value; };
            row.querySelector('.letter-step-del-btn').onclick = () => {
                this.currentLetterSteps.splice(i, 1);
                this.renderLetterStepList();
            };
            container.appendChild(row);
        });

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.textContent = '＋ 文字を追加';
        addBtn.style.cssText = 'background:rgba(201, 162, 74,0.08); border:none; border-radius:8px; color:#c9a24a; padding:8px 20px; cursor:pointer; font-size:var(--fs-sm); width:100%; margin-top:2px;';
        addBtn.onclick = () => {
            this.currentLetterSteps.push({ correct: '', dummies: [] });
            this.renderLetterStepList();
        };
        container.appendChild(addBtn);
    },

    // ---------------------------------------------------------
    // Wiki検索の書き方 — 正解の記事を検索してチェック（ルールの書き方が「Wiki検索」の時だけ出す）
    //   this._wiki = { ids, titles, desc, dab }（保存は q.wiki）
    // ---------------------------------------------------------
    wikiOn: function () {
        const RE = window.App.RuleEngine;
        const conf = window.App.Data.currentConfig || {};
        return !!(RE && RE.wikiOn(conf, { type: this.currentType })) && !!window.App.WikiSearch;
    },
    wikiData: function () {
        const w = this._wiki;
        if (!w || !Array.isArray(w.ids) || !w.ids.length) return null;
        return { ids: w.ids.slice(), titles: (w.titles || []).slice(), desc: !!w.desc, dab: w.dab !== false };
    },
    // 正解の記事の欄を作る（PCの作る画面と、スマホの一問一答の書く欄 creator_script.js で同じ物）
    //   正解の欄（ansEl）に打つと、その下に記事の候補が出る。押すと正解の記事に足す（いくつでも）。
    //   選ばずに保存した問題は、正解の文字で判定する（表記の違いは見ない）。切り替えや説明文の設定は出さない
    //   w … { ids, titles, desc, dab }（この中を書き換える）
    buildWikiBox: function (w, ansEl) {
        const WS = window.App.WikiSearch;
        const box = document.createElement('div');
        box.className = 'cw-block';
        const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        box.innerHTML = '<div class="cw-picked"></div><div class="cw-sugg"></div>';
        let att = null;
        const drawPicked = () => {
            const list = box.querySelector('.cw-picked');
            list.hidden = !w.ids.length;
            list.innerHTML = w.ids.map((id, i) => `<span class="cw-chip"><span>${esc(w.titles[i] || id)}</span><button type="button" class="cw-del" data-i="${i}" aria-label="外す">${window.App.Icons ? window.App.Icons.svg('wrong', 14) : '✕'}</button></span>`).join('');
            list.querySelectorAll('.cw-del').forEach(b => {
                b.onclick = () => { const i = Number(b.dataset.i); w.ids.splice(i, 1); w.titles.splice(i, 1); drawPicked(); if (att) att.redraw(); };
            });
        };
        if (ansEl && WS) {
            if (ansEl._wsAtt) ansEl._wsAtt.destroy(); // 描き直しで重ねない
            att = WS.attach(ansEl, box.querySelector('.cw-sugg'), {
                desc: true, dab: true, enterSearch: false, closeOnPick: true,
                isPicked: (x) => w.ids.includes(x.id),
                pick: (x) => {
                    if (!x || w.ids.includes(x.id)) return;
                    w.ids.push(x.id); w.titles.push(x.title);
                    // 1つ目の記事を選んだら、正解の欄をその名前に（正解の発表に出る名前）
                    //   2つ目からは、探すために打った文字を1つ目の名前に戻す（正解の文字が変わらないように）
                    ansEl.value = WS.bare(w.titles[0]); ansEl.dispatchEvent(new Event('change', { bubbles: true }));
                    drawPicked();
                },
            });
            ansEl._wsAtt = att;
        }
        drawPicked();
        return box;
    },
    // 早押しの「文字」「4択」の候補（letter_pick.js）— 正解の欄のすぐ下。スマホの一問一答は creator_script.js の書くページにも
    renderPickBlock: function () {
        const LP = window.App.LetterPick, CS = window.App.CreatorScript;
        if (!this._pick) this._pick = LP.load(null);
        if (CS && CS.renderPick) CS.renderPick();
        const a = document.getElementById('creator-assoc-answer') || document.getElementById('creator-text-answer');
        LP.mount(a && a.closest('label'), a, this._pick, () => this.currentType || '', 'creator-pick-block');
    },
    pickData: function (correct) { return window.App.LetterPick.data(this._pick, this.currentType || '', String([].concat(correct || [])[0] || '').trim()); },
    renderWikiBlock: function () {
        document.getElementById('creator-wiki-block')?.remove();
        const CS = window.App.CreatorScript;
        if (CS && CS.renderWiki) CS.renderWiki();
        const ans = document.getElementById('creator-text-answer');
        if (!this.wikiOn()) { if (ans && ans._wsAtt) { ans._wsAtt.destroy(); ans._wsAtt = null; } return; }
        const outside = document.getElementById('creator-outside-opts');
        if (!outside) return;
        if (!this._wiki) this._wiki = { ids: [], titles: [], desc: false, dab: true };
        const box = this.buildWikiBox(this._wiki, document.getElementById('creator-text-answer'));
        box.id = 'creator-wiki-block';
        // 正解の欄と同じ行（#creator-outside-opts）の、正解の欄のすぐ後ろに1段で置く
        const ansWrap = document.getElementById('creator-text-answer')?.closest('label');
        if (ansWrap && ansWrap.parentNode === outside) ansWrap.after(box); else outside.appendChild(box);
        outside.classList.remove('hidden');
    },

    updateLabels: function (parent) {
        const pType = window.App.CreatorPrefix();
        parent.querySelectorAll('.choice-label-text').forEach((el, i) => el.textContent = window.App.ChoiceLabel(i, pType));
        // Update placeholder text too
        parent.querySelectorAll('.choice-text-input').forEach((inp, i) => {
            inp.placeholder = '';
        });
        this.updateRowSizes(parent);
    },

    // Dynamically scale row padding & font so N rows always fit inside the 16:9 frame
    // Works for .choice-row, .sort-row, .multi-row
    updateRowSizes: function (parent) {
        if (!parent) return;
        const rows = parent.querySelectorAll('.choice-row, .sort-row, .multi-row, .assoc-row');
        const n = rows.length;
        if (n === 0) return;

        // The 16:9 frame's pixel height at current viewport
        const frame = document.getElementById('creator-monitor-preview');
        const frameH = frame ? frame.offsetHeight : 400;

        // Reserve ~30% for question box + label + gaps
        const choicesAreaH = frameH * 0.65;
        const rowH = Math.max(20, (choicesAreaH / n) - 2);

        // Vertical padding: at most 12% of rowH each side
        const vPad = Math.min(8, rowH * 0.12);
        // Font size: roughly 40% of rowH, clamped
        const fs = Math.max(9, Math.min(16, rowH * 0.40));

        rows.forEach(row => {
            // 択一は枠（.choice-frame）の内側に余白を付ける（行は枠＋記号の並び）
            const padEl = row.querySelector('.choice-frame, .row-frame');
            if (padEl) padEl.style.padding = '2px 10px'; // 上下は最小限（高さは文字に使う）
            else row.style.padding = `${vPad}px 10px`;
            // Scale label and input fonts — use generic selectors
            const label = row.querySelector('.choice-label-text, .row-label');
            const inp   = row.querySelector('.choice-text-input, .row-input');
            // 記号は小さくしすぎない（8択でA〜Hが10pxになり読めなかった）
            if (label) label.style.fontSize = `${Math.max(14, fs)}px`;
            if (inp)   inp.style.fontSize   = `${Math.max(9, fs - 1)}px`;
            // Scale rank boxes for sort
            const rankBox = row.querySelector('.sort-rank-box');
            if (rankBox) {
                // スマホの書く画面は見本の枠の高さが中身で決まるので、枠から割り出すと
                // 上の切り替え（券種など）を出し入れするたびに四角と行が伸び縮みしていた — 決まった大きさにする（2026-12-19 持ち主の指摘）
                //   大きさは選択式の正解の四角（style_app.css の .choice-mark-box、スマホは 34px）と同じ — 前は 56px で並べ替えだけ大きく、入力欄が狭かった（2026-12-20 持ち主の指摘）
                //   PC も決まった大きさ — 前は行の数で縮み、候補6つのヒット＆ブローで19pxの丸に見えて並べ替えと別の形になっていた（2026-12-29 持ち主「並べ替えと全然UI違う」）
                //   配置を決める枠（layout_editor の .cvf）だけは行を枠に収めるので、今までどおり行の高さから
                const mob = document.getElementById('creator-view')?.classList.contains('cm-on');
                const fit = !!(frame && frame.classList.contains('cvf'));
                const boxSize = mob ? 34 : fit ? Math.max(16, rowH * 0.6) : 32;
                rankBox.style.width = `${boxSize}px`;
                rankBox.style.height = `${boxSize}px`;
                rankBox.style.fontSize = (mob || fit) ? `${Math.max(8, fs - 2)}px` : 'var(--fs-sm)';
            }
        });
    },


    getData: function () {
        const qText = document.getElementById('question-text').value.trim();
        // 問題の画像があれば、問題文は空でよい（画像だけの問題 — スライドショーのロゴなど。2026-12-18）
        const qImg = !!(window.App.QuestionImage && window.App.QuestionImage.current && window.App.QuestionImage.supports());
        if (!qText && !qImg && !/^assoc/.test(this.currentType || '')) { window.App.Dialog.alert(APP_TEXT.Creator.AlertNoQ); return null; }
        const sel = document.getElementById('creator-q-type');
        // NOTE: #creator-q-subtype is a legacy element that the card-based type
        // picker (initWithType) never populates — it stays empty. The subtype
        // actually shown/edited by the user lives in the options panel's
        // #creator-opt-subtype, which renderForm keeps in sync via
        // setupOptSubtype(). Fall back to the legacy select only if that's
        // somehow unavailable.
        const subSel = document.getElementById('creator-opt-subtype') || document.getElementById('creator-q-subtype');
        // 'num_group' has exactly one leaf subtype ('blackjack') so renderForm
        // never shows/populates a subtype dropdown for it — resolve it directly.
        const groupDefaults = { num_group: 'numgame' };

        // renderForm() が最後に描いた形式（choice_single/free_oral など）を
        // 正とする — 択一/ダウトは解答形式プルダウンを持たなくなったので、
        // #creator-opt-subtype には前の形式の値が残っていることがある。
        let rawType = this.currentType || ((sel && (['free', 'multi_group', 'choice', 'assoc_group', 'num_group'].includes(sel.value)))
            ? (subSel.value || groupDefaults[sel.value] || sel.value)
            : (sel ? sel.value : 'choice'));
        if (rawType === 'dobon') rawType = 'choice_multi';
        let normalizedType = rawType;
        let choiceMode = 'single';

        if (rawType === 'choice_single') {
            normalizedType = 'choice';
            choiceMode = 'single';
        } else if (rawType === 'choice_multi') {
            normalizedType = 'choice';
            choiceMode = 'multi';
        }

        let newQ = {
            q: qText,
            type: normalizedType
        };

        // ブリッジスライドの文言（空欄なら「第○問」）— null で既存の値も消す
        const qNumText = (this.qNumText || '').trim();
        newQ.qNumText = qNumText || null;

        // この問題の正解表示— 見せ方・画像の答え合わせ・世間の正解率・解説（reveal.js）
        if (window.App.Reveal && ['text', 'choice', 'sort'].includes(window.App.Reveal.kindOf(normalizedType))) {
            Object.assign(newQ, window.App.Reveal.qFields(this.qReveal));
        }
        // この問題だけのテーマ（どの形式でも）
        newQ.themeId = (this.qReveal && this.qReveal.themeId) || null;

        // タイトル（一問一答のみ）— 問題文の上に出る
        if (normalizedType.startsWith('free')) {
            const title = (document.getElementById('question-title')?.value || '').trim();
            newQ.title = (this.titleEnabled && title) ? title : null;
        }

        if (normalizedType === 'choice' && this.twoOn()) Object.assign(newQ, this.readTwo());
        else if (normalizedType === 'choice') {
            const rows = document.querySelectorAll('.choice-row');
            const opts = [], corr = [];
            rows.forEach((row, i) => {
                const val = row.querySelector('.choice-text-input').value.trim();
                // 画像だけの選択肢も残す（前は文字が空の行を捨て、画像も消えていた 2026-12-19 持ち主）
                if (this.rowOn(row, val)) {
                    opts.push(val);
                    if (row.querySelector('.choice-correct-chk').checked) corr.push(opts.length - 1);
                }
            });
            // 足りなくても追加・保存はできる（未完成としてリストで赤く表示）
            const shuffleChk = document.getElementById('choice-shuffle-chk');
            Object.assign(newQ, this.fieldsOf('choice', { c: opts, on: corr, multi: choiceMode === 'multi', ox: this.oxMode, shuffle: shuffleChk ? shuffleChk.checked : true }));
        }
        else if (normalizedType === 'letter_select') {
            newQ.steps = this.currentLetterSteps;
            newQ.correct = this.currentLetterSteps.map(s => s.correct).join('');

        } else if (normalizedType === 'sort') {
            const opts = [], ranks = [];
            document.querySelectorAll('.sort-row').forEach((row) => {
                const txt = row.querySelector('.sort-text-input').value.trim();
                if (txt || this.rowImg(row)) { // 空の行は落ちるので、残る行の並びで数える（前は途中に空の行があると正解が1つずれた 2026-12-31）
                    opts.push(txt);
                    ranks.push(parseInt(row.querySelector('.sort-order-input').value) || 0);
                }
            });
            const on = opts.map((_, i) => i).filter(i => ranks[i]).sort((a, b) => ranks[a] - ranks[b]);
            const sortShuffleChk = document.getElementById('sort-shuffle-chk');
            Object.assign(newQ, this.fieldsOf('sort', { c: opts, on, shuffle: sortShuffleChk ? sortShuffleChk.checked : true }));
            if (this.rpOddsMax != null && this.rankPick === 'rl') newQ.oddsMax = this.rpOddsMax; // 倍率の上限（ルーレットだけ。競馬は券種ごとの倍率 — 2026-12-29）
            // 予想のルーレット（roulette.js）— 候補は盤（セットのルール）にあるので、問題は正解の項目の名前だけ
            if (this.rankPick === 'rl') { Object.assign(newQ, App.RouletteEdit.collect(this)); delete newQ.bets; delete newQ.bet; }
        } else if (normalizedType.startsWith('free')) {
            Object.assign(newQ, this.fieldsOf('free', { ans: document.getElementById('creator-text-answer').value.trim() }));
            const wk = this.wikiData();
            if (wk) newQ.wiki = wk;
            Object.assign(newQ, this.pickData(newQ.correct));
        } else if (normalizedType.startsWith('assoc')) {
            const opts = [];
            document.querySelectorAll('.assoc-text-input').forEach(inp => { if (inp.value.trim() || this.rowImg(inp.closest('.assoc-row'))) opts.push(inp.value.trim()); });
            Object.assign(newQ, this.fieldsOf('assoc', { ans: document.getElementById('creator-assoc-answer').value.trim(), c: opts }));
            newQ.q = window.App.assocQ(newQ);
            Object.assign(newQ, this.pickData(newQ.correct));
        } else if (normalizedType.startsWith('multi') || normalizedType.startsWith('ranking')) {
            const opts = [];
            document.querySelectorAll('.multi-text-input').forEach(inp => { if (inp.value.trim() || this.rowImg(inp.closest('.multi-row'))) opts.push(inp.value.trim()); });
            newQ.c = opts; newQ.correct = opts;
        } else if (normalizedType === 'numgame') {
            newQ.items = this.readNumGameItems();
            newQ.target = parseInt(document.getElementById('ng-target')?.value) || 0;
            newQ.unit = (document.getElementById('ng-unit')?.value || '').trim();
            newQ.ngRule = document.getElementById('ng-rule')?.value === 'burst' ? 'burst' : 'blackjack';
            newQ.correct = null;
        } else if (normalizedType === 'blackjack') {
            const target = parseInt(document.getElementById('bj-target')?.value) || 21;
            const cardTexts = [], cardValues = [];
            document.querySelectorAll('#bj-cards-list .bj-card-text').forEach((inp, i) => {
                const valInp = document.querySelectorAll('#bj-cards-list .bj-card-value')[i];
                const txt = inp.value.trim();
                const val = parseInt(valInp?.value) || 0;
                if (txt) { cardTexts.push(txt); cardValues.push(val); }
            });
            newQ.target = target;
            newQ.c = cardTexts;
            newQ.values = cardValues;
        }
        return newQ;
    },

    // 読み取った物から、保存する中身を作る — 書く欄（getData）も、まとめ作成（bulkRead）も、問題の中身はここだけで作る
    //   （2027-01-01 前は まとめ作成が別に組み立てていて、ヒット＆ブローは全部が当たり、多答はパネルの印なし、競馬は倍率なしで入っていた）
    //   c … 言葉、on … 印の付いた言葉の番号（択一の正解・ドボン。並べ替えと予想は順に）、ans … 正解の文
    fieldsOf: function (type, p) {
        const c = p.c || [], on = p.on || [];
        if (type === 'choice') {
            const multi = !!p.multi, ox = !multi && !!p.ox;
            return {
                c, correct: on, correctIndex: on.length ? on[0] : null, mode: multi ? 'multi' : 'single', multi,
                multiCorrect: !multi && on.length > 1 ? true : null, // 正解を2つ以上選んだら、すべて選んだ時だけ正解（解答者も複数選べる）
                ox: ox || null, shuffle: ox ? false : !!p.shuffle, // 〇×形式（○/× を左右半分ずつ）は混ぜない
            };
        }
        if (type === 'sort') {
            const letters = on.map(i => String.fromCharCode(65 + i)).join('');
            const out = { c, correct: this.rankPick || on.length === c.length ? letters : '', initialOrder: p.shuffle ? 'random' : 'fixed', shuffle: !!p.shuffle }; // 並べ替えは、順番が全部決まるまで正解なし（未完成として保存できる）
            if (this.rankPick) out.rp = this.rankPick; // 予想（rank_pick.js）: 番号を付けた候補だけが当たり（上位◯位）。残りはハズレの候補
            if (this.rankPick === 'bet') { // 選べる券種（1つなら q.bet にも — 前の形を読む所のため）と倍率
                out.bets = (this.rankBets || ['tri']).slice();
                if (out.bets.length === 1) out.bet = out.bets[0];
                const od = window.App.RankPick.collectOdds(this, p.n);
                if (od) out.odds = od;
            }
            return out;
        }
        if (/^(multi|ranking)/.test(type)) return window.App.PanelBoard.manyOf(c, /_written$/.test(type), p.prev);
        return { correct: p.ans ? [p.ans] : [], ...(p.c ? { c } : {}) }; // 一問一答・連想。正解は1つの文のまま（「、」で別解に分けるのはやめた 2026-12-19 — 長い正解が切れた）
    },
    // 新しく足す問題の、最初の点と見た目（見た目は保存する時にセットの物でそろえる）
    NEW_Q: { points: 1, loss: 0, timeLimit: 0, layout: 'standard', align: 'center' },
    // 並べ替え・予想の正解を、言葉の番号で: on … 順番の決まった物（順に）、off … 残り
    sortIdx: function (q) {
        const n = (q.c || []).length, on = (typeof q.correct === 'string' ? q.correct.split('') : []).map(ch => ch.charCodeAt(0) - 65).filter((i, k, a) => i >= 0 && i < n && a.indexOf(i) === k);
        return { on, off: Array.from({ length: n }, (_, i) => i).filter(i => !on.includes(i)) };
    },

    // Non-validating twin of getData() for the 正解表示 preview toggle —
    // getData() alert()s and bails on incomplete input (e.g. no question
    // text yet, fewer than 2 choices), which would interrupt the user just
    // for flipping a passive preview checkbox. This reads whatever is
    // filled in so far and fills in safe fallbacks instead.
    _readFormDataForPreview: function () {
        const qText = (document.getElementById('question-text') || {}).value || '';
        const sel = document.getElementById('creator-q-type');
        const subSel = document.getElementById('creator-opt-subtype') || document.getElementById('creator-q-subtype');
        const groupDefaults = { num_group: 'numgame' };

        // 今描いている形式（this.currentType）を最優先 — 読込用の形式プルダウン
        // には前の形式が残っていることがあり、択一の「正解」画面が一問一答
        // 扱いの「（未設定）」になっていた
        let rawType = this.currentType || ((sel && (['free', 'multi_group', 'choice', 'assoc_group', 'num_group'].includes(sel.value)))
            ? ((subSel && subSel.value) || groupDefaults[sel.value] || sel.value)
            : (sel ? sel.value : 'choice'));
        let type = rawType;
        let choiceMode = 'single';
        if (rawType === 'choice_single') { type = 'choice'; choiceMode = 'single'; }
        else if (rawType === 'choice_multi') { type = 'choice'; choiceMode = 'multi'; }

        // タイトル欄のオン/オフは描き直しても保つ（値は入力欄にそのまま残る）
        const data = { q: qText, type, _titleEnabled: !!this.titleEnabled, ox: !!this.oxMode };

        if (type === 'choice' && this.twoOn()) Object.assign(data, this.readTwo());
        else if (type === 'choice') {
            const opts = [], corr = [];
            document.querySelectorAll('.choice-row').forEach((row, i) => {
                const val = ((row.querySelector('.choice-text-input') || {}).value || '').trim();
                if (this.rowOn(row, val)) {
                    opts.push(val);
                    if (row.querySelector('.choice-correct-chk')?.checked) corr.push(opts.length - 1);
                }
            });
            data.c = opts; data.correct = corr; data.correctIndex = corr[0];
            data.mode = choiceMode; data.multi = (choiceMode === 'multi');
        } else if (type === 'letter_select') {
            data.steps = this.currentLetterSteps || [];
            data.correct = (this.currentLetterSteps || []).map(s => s.correct).join('');
        } else if (type === 'sort') {
            const opts = [], items = [];
            const shChk = document.getElementById('sort-shuffle-chk');
            data.shuffle = shChk ? shChk.checked : true; // プレビューでも混ぜて見せる（monitor_stage.js shuffled）
            document.querySelectorAll('.sort-row').forEach((row, i) => {
                const txt = ((row.querySelector('.sort-text-input') || {}).value || '').trim();
                if (txt || this.rowImg(row)) {
                    opts.push(txt);
                    const label = String.fromCharCode(64 + opts.length); // 残る行の並びで（保存と同じ）
                    // 番号を付けていない項目に、前は入力した順を補っていた — 正解の順を入れていないのに、入力した順が黙って正解になった（2026-12-19 持ち主の通し試し）
                    const rank = parseInt((row.querySelector('.sort-order-input') || {}).value) || 0;
                    items.push({ label, rank });
                }
            });
            data.c = opts;
            if (this.rankPick) {
                // 順位予想: 番号を付けた候補だけ（付けていない候補は当たりにしない）
                data.rp = this.rankPick;
                if (this.rankPick === 'bet') data._heads = document.querySelectorAll('.sort-row').length; // 名前のない馬も含む欄の数（保存はしない）
                if (this.rankPick === 'bet') { data.bets = (this.rankBets || ['tri']).slice(); if (data.bets.length === 1) data.bet = data.bets[0]; else delete data.bet; }
                if (this.rpOddsMax != null && this.rankPick === 'rl') data.oddsMax = this.rpOddsMax; else delete data.oddsMax;
                { const od = App.RankPick && App.RankPick.collectOdds(this); if (od) data.odds = od; else delete data.odds; }
                const ranked = [];
                document.querySelectorAll('.sort-row').forEach(row => {
                    if (!((row.querySelector('.sort-text-input') || {}).value || '').trim() && !this.rowImg(row)) return;
                    const r = parseInt((row.querySelector('.sort-order-input') || {}).value);
                    ranked.push(r || 0);
                });
                data.correct = items.map((o, k) => ({ label: o.label, r: ranked[k] })).filter(o => o.r).sort((a, b) => a.r - b.r).map(o => o.label).join('');
            } else if (items.length && items.every(o => o.rank)) {
                items.sort((a, b) => a.rank - b.rank);
                data.correct = items.map(o => o.label).join('');
            } else {
                data.correct = ''; // 並び順が全部決まっていない — 未完成（お試し・一覧の未完成の印で分かる）
            }
            // 予想のルーレット（roulette.js）— 候補は盤（セットのルール）にあるので、問題は正解の項目の名前だけ
            if (this.rankPick === 'rl') { Object.assign(data, App.RouletteEdit.collect(this)); delete data.bets; delete data.bet; }
        } else if (type.startsWith('free')) {
            const ans = ((document.getElementById('creator-text-answer') || {}).value || '').trim();
            data.correct = ans ? [ans] : [];
            const wk = this.wikiData();
            if (wk) data.wiki = wk;
            Object.assign(data, this.pickData(data.correct));
        } else if (type.startsWith('assoc')) {
            const ans = ((document.getElementById('creator-assoc-answer') || {}).value || '').trim();
            data.correct = ans ? [ans] : [];
            const opts = [];
            document.querySelectorAll('.assoc-text-input').forEach(inp => { if (inp.value.trim() || this.rowImg(inp.closest('.assoc-row'))) opts.push(inp.value.trim()); });
            data.c = opts;
        } else if (type.startsWith('multi') || type.startsWith('ranking')) {
            const opts = [];
            document.querySelectorAll('.multi-text-input').forEach(inp => { if (inp.value.trim() || this.rowImg(inp.closest('.multi-row'))) opts.push(inp.value.trim()); });
            data.c = opts; data.correct = opts;
        } else if (type === 'numgame') {
            data.items = this.readNumGameItems(true);
            data.target = parseInt(document.getElementById('ng-target')?.value) || 0;
            data.unit = (document.getElementById('ng-unit')?.value || '').trim();
            data.ngRule = document.getElementById('ng-rule')?.value === 'burst' ? 'burst' : 'blackjack';
        } else if (type === 'blackjack') {
            data.target = parseInt(document.getElementById('bj-target')?.value) || 21;
            const cardTexts = [];
            document.querySelectorAll('#bj-cards-list .bj-card-text').forEach(inp => { if (inp.value.trim()) cardTexts.push(inp.value.trim()); });
            data.c = cardTexts;
        }
        return data;
    },

    // 行に画像が入っているか — 画像を入れられる行は、文字が空でも画像だけの項目として残す（2026-12-19 持ち主: 画像を入れたら消えないように）
    // 書いている問題があるか（問題文か、問題の画像）— 画像だけの問題も、一覧へ戻る・保存する時に追加する
    hasDraftQ: function () {
        const t = (document.getElementById('question-text')?.value || '').trim();
        const QI = window.App.QuestionImage, PB = window.App.PanelBoard, RL = window.App.RouletteEdit;
        if (PB && PB.draftHas && PB.draftHas()) return true; // パネルはマスに書いてあれば（題が空のまま保存すると、1対1の盤が消えていた 2026-12-31）
        return !!(t || (QI && QI.current && QI.supports && QI.supports()) || (RL && RL.hasWords(this))); // ルーレットも盤に言葉があれば
    },
    // ドボンのカードは、何も書いていなくても番号だけの札として数える（2027-01-01 持ち主「番号だけで出す」。前は保存する時に、付けた印ごと消えていた）
    blankCards: function () { return this.choiceSubtype === 'multi' && /^choice/.test(this.currentType || ''); },
    // 択一・ドボンの行を問題に入れるか。文字・正解（getData・_readFormDataForPreview）、画像（item_image.js）、絵（monitor_stage.js）が同じこれを見る
    rowOn: function (row, txt) { return !!(txt || this.rowImg(row) || this.blankCards()); },
    rowImg: function (row) {
        return !!(row && row._img && window.App.ItemImage && window.App.ItemImage.supports());
    },

    // 正解表示 checkbox in the preview bezel — swaps #creator-form-container
    // between the normal editable choice rows and a read-only rendering of
    // how the correct answer looks once revealed on the real monitor
    // (viewer.js's reveal_correct step), so both can be checked without
    // leaving the Creator or starting a real room.
    // プレビューに出す画面 — モニターに出る順の4つ（ブリッジスライド/
    // 問題/正解/結果）を上部のボタンで行き来する。正解は編集欄を正解
    // ボックスに差し替える表示（togglePreviewReveal）、ブリッジと結果は
    // 問題の画面の上に本番のモニターを重ねる（updateRealStage）。
    previewSlide: 'question',

    setPreviewSlide: function (slide) {
        const prev = this.previewSlide;
        const reveal = this.isRevealSlide(slide);
        if (reveal !== !!this._previewRevealOn) this.togglePreviewReveal(reveal);
        // togglePreviewReveal(false) は renderForm() を通るので、その後で決める
        this.previewSlide = slide;
        // ブリッジ/結果の画面は、デザインのパネル（テキスト/オブジェクト/
        // サウンド）がその画面用の設定に切り替わる（App.Design.renderInlineChooser）
        const isSlideEdit = (v) => v === 'bridge' || v === 'result' || v === 'title';
        // PCでルールを開いている時は、場面を変えてもルールのまま
        const keepRules = this.activeInlinePanel === 'rules' && window.App.CreatorDesktop?.isDesktop?.();
        if (!keepRules && (isSlideEdit(slide) || (isSlideEdit(prev) && this.activeInlinePanel === 'design'))) {
            this.toggleInlinePanel('design');
        }
        this.updateRealStage();
    },
    // デザインの欄が「正解」になる場面（正解と、1つずつ開く順位、解説）
    isRevealSlide: (slide) => slide === 'answer' || slide === 'note' || /^place/.test(slide || ''),

    // 場面の切り替え: プレビュー（monitor_stage.js）と同じ一覧から作る。形式とルールで変わる
    renderPreviewSlideTabs: function () {
        const box = document.getElementById('creator-preview-slide-tabs'), MS = window.App.MonitorStage;
        if (!box || !MS || window.App.CreatorMobile.isMobile()) return; // スマホには出ない（場面はプレビューで見る）
        const src = MS.sourceNow();
        if (!src) return;
        const list = MS.scenes(src, src.at), key = JSON.stringify(list.map(x => [x.k, x.t]));
        if (box._key !== key) {
            box._key = key;
            const slot = list.some(x => x.k === 'answer') && !list.some(x => x.k === 'note'); // 解説の出し方を選び直しても、ほかの場面がずれないように、「解説」の場所は空けておく
            box.classList.toggle('many', list.length + slot > 5); // 項目の多い形式（競馬・ジャンル×点）は詰めて2段に収める
            const css = 'padding:3px var(--slide-pad, 8px); font-size:var(--fs-sm); font-weight:400; border:none; cursor:pointer;';
            box.innerHTML = list.map(x => `<button type="button" data-preview-slide="${x.k}" style="${css}">${x.t}</button>`).join('')
                + (slot ? `<button type="button" tabindex="-1" aria-hidden="true" style="${css} visibility:hidden;">解説</button>` : '');
        }
        document.querySelectorAll('#creator-preview-slide-tabs [data-preview-slide]').forEach(btn => {
            const on = btn.dataset.previewSlide === this.previewSlide;
            // PCは塗らずに白い文字と細い下線（金色は主な操作だけ 2026-12-13）
            //   色は変数で（PCに切り替わる前に描いても、PCの見た目になる — style_app.css）
            btn.style.background = on ? 'var(--slide-on-bg, #a8863a)' : 'var(--slide-bg, #1b1b20)';
            btn.style.color = on ? 'var(--slide-on-c, #fff)' : 'var(--slide-c, #8b8b95)';
            btn.style.boxShadow = on ? 'var(--slide-on-sh, none)' : 'none';
            btn.classList.toggle('on', on);
            btn.onclick = () => this.setPreviewSlide(btn.dataset.previewSlide);
        });
    },

    togglePreviewReveal: function (on) {
        this._previewRevealOn = on;
        // 正解の場面では、デザインの欄を「正解」の色・大きさに
        if (window.App.Design) window.App.Design.selectObject(on ? 'reveal' : 'question');
    },

    add: function () {
        const q = this.getData();
        if (q) {
            // ★ 新規追加時のみデフォルト値を設定
            Object.assign(q, this.NEW_Q);

            // 途中に足す（開いた問題の「＋」）: insertAt の場所に入れ、続けて足す時は次の場所へ。無ければ最後に（サドンデスの問題の前 — sudden.js）
            this.lastAddedIndex = window.App.Sudden.put(this, q);
            const addMissing = window.App.QuizCheck ? window.App.QuizCheck.missing(q) : [];
            if (addMissing.length) setTimeout(() => window.App.Ui.showToast(`未完成のまま追加しました（${addMissing.join('・')}）`), 50);
            // 次の問題を書けるよう、プレビューは問題の画面に戻す（結果/ブリッジ等の
            // 見本が重なったままだと問題文の入力欄が覆われて打てなかった）
            if (this.previewSlide !== 'question') this.setPreviewSlide('question');
            this.resetForm();
            this.renderList();
            window.App.Ui.showToast(APP_TEXT.Creator.MsgAddedToast);
            document.getElementById('creator-q-type').disabled = true;
            document.getElementById('creator-q-subtype').disabled = true;
            document.getElementById('creator-type-locked-msg').classList.remove('hidden');
            this._askSameChoices(q);
        }
    },

    // 択一を追加した時、次の問題にも同じ選択肢を入れるか聞く。
    //   聞くのはセットで1回だけ。答えをセットに覚える（currentConfig.sameChoices / sameChoicesAsked）
    _askSameChoices: async function (q) {
        const cfg = window.App.Data.currentConfig;
        if (!cfg || cfg.sameChoices || cfg.sameChoicesAsked) return;
        // 設定が描き直しで入れ替わっても、同じセットでは2回聞かない（前は足すたびに出ていた 2026-12-24 確認 18）
        const setKey = (window.App.State.editingSetId || 'new') + '|' + (this.editingTitle || '');
        this._sameAsked = this._sameAsked || {};
        if (this._sameAsked[setKey]) return;
        if (!q || q.type !== 'choice' || q.ox || q.multi || q.sides || !Array.isArray(q.c)) return;
        const texts = q.c.map(t => String(t || '').trim());
        if (texts.filter(Boolean).length < 2) return;
        this._sameAsked[setKey] = true;
        const r = await window.App.Dialog.choose('次の問題の選択肢', [
            { label: '空で始める', value: 'blank' },
            { label: '同じ選択肢で始める', value: 'copy' }
        ]);
        if (!r) { cfg.sameChoicesAsked = true; return; } // 閉じた時も、もう聞かない
        // 聞くのはセットで1回だけ — 答えを覚える（前は「次から聞かない」を付けないと、足すたびに聞いていた F6）
        cfg.sameChoicesAsked = true; cfg.sameChoices = (r === 'copy');
        if (r !== 'copy') return;
        // まだ何も書いていない新しい択一の欄なら、選択肢を入れる
        const list = document.getElementById('creator-choices-list');
        if (!list || this.editingIndex !== null || this.oxMode || this.choiceSubtype === 'multi') return;
        const typed = [...list.querySelectorAll('.choice-text-input')].some(i => i.value.trim());
        if (typed) return;
        list.innerHTML = '';
        this.layRows(list, () => texts.forEach((t, i) => this.addChoiceInput(list, i, t, false)));
    },

    // まとめ作成の見本。読み方は bulkRead、書き出しは bulkSerialize、中身は fieldsOf（1問ずつ書く時と同じ）
    BULK_MEMO: {
        free_written: '日本の首都は？\n東京\n\n富士山の標高は？\n3776',
        choice: '日本一高い山は？\n*富士山\n北岳\n奥穂高岳\n\n日本の首都は？\n大阪\n*東京\n京都',
        dobon: '日本にある山は？\n富士山\n北岳\n*エベレスト\n槍ヶ岳\n\n果物は？\nりんご\n*にんじん\nみかん',
        two: '動物と植物に分けて\n動物／植物\nライオン：動物\nバラ：植物\nクマ：動物', // 書き方は flow_quiz.js の twoRead・twoLines
        sort: '小さい順に並べて\n1\n3\n5\n7',
        rank: '人口の多い都道府県は？\n*東京都\n*神奈川県\n*大阪府\n愛知県\n埼玉県', // 予想は「*」の付いた物が、上から1位・2位…
        multi: '都道府県を1つ以上挙げて\n東京都\n大阪府\n北海道',
        assoc: '*すし\n酢飯\nネタ\n握る',
        territory: '鮪\nまぐろ\n\n鯨\nくじら',
    },

    // Maps this.currentType (the raw leaf type renderForm was given) to a
    // the way of writing (specKey) + the exact `type` string new questions should get.
    _bulkTarget: function () {
        const t = this.currentType || '';
        if (this.twoOn()) return { specKey: 'two', type: 'choice' };
        if (t.startsWith('choice')) return { specKey: 'choice', type: 'choice' };
        if (t === 'sort' && this.rankPick === 'rl') return null; // ルーレットは1問に盤が1つ
        if (t === 'sort') return { specKey: 'sort', type: 'sort' };
        if (t.startsWith('multi') || t.startsWith('ranking')) return { specKey: 'multi', type: t };
        if (t.startsWith('assoc')) return { specKey: 'assoc', type: t };
        // 一問一答は口頭/手書きどちらでも（口頭がデフォルトになったので）
        if (t === 'free_written' || t === 'free_oral') return { specKey: 'free_written', type: t };
        return null;
    },

    // 問題一覧の下の「まとめ作成」「他セットから追加」を出すか。スマホの2つの一覧（creator_script.js・creator_mobile.js）と
    //   PC（creator_desktop.js）は、どれも paintListTools を呼ぶだけで、画面ごとに決めない（前は流れる2択が画面で違った 2027-01-01）
    listTools: function () {
        const A = window.App, PB = A.PanelBoard, M = A.CreatorMobile;
        const board = !!(M && M.isBoardSet && M.isBoardSet()); // ジャンル×点は1セット1盤面
        return { bulk: !board && !(PB && PB.noBulk()) && !!this._bulkTarget(), merge: !!(A.SetMerge && A.SetMerge.canMerge()) };
    },
    LIST_TOOLS: { bulk: '#cm-bulk-btn, .cs-barpaste:not(.cs-barmerge), #cp-bulk-btn', merge: '.cs-barmerge, #sm-pc-btn' },
    paintListTools: function () {
        const on = this.listTools();
        Object.keys(on).forEach(k => document.querySelectorAll(this.LIST_TOOLS[k]).forEach(b => b.classList.toggle('hidden', !on[k])));
    },

    // まとめ作成の見本（書く欄の薄い文字・PCの空の一覧で同じ物）。ダウトは「*」が外れ、陣取りは字と答え
    _bulkMemo: function (target) {
        const t = target || this._bulkTarget();
        if (!t) return '';
        const isTerritory = !!(window.App.Territory && window.App.Territory.isOn && window.App.Territory.isOn(window.App.Data.currentConfig || {}));
        return this.BULK_MEMO[isTerritory ? 'territory' : t.specKey === 'choice' && this.choiceSubtype === 'multi' ? 'dobon' : t.specKey === 'sort' && this.rankPick ? 'rank' : t.specKey] || '';
    },

    // まとめ作成の書きかけ — 閉じる・描き直す・追加と編集を切り替える、のどれでも消さない（2026-12-31 持ち主
    //   「貼り付けた後、右上の閉じるを押して保存できないまま閉じた」）。追加した分だけ消える
    _bulkDraft: {},   // { 形式: 書く欄の文字, 'edit:形式': { base: 開いた時の文字, text } }。盤面の貼り付け（panel_board.js）も同じ所
    _bulkSkip: null,  // 「追加せずに保存」を選んだ文字（同じ文字でもう聞かない）
    bulkPending: function () {
        const t = this._bulkTarget();
        if (!t) return null;
        const ed = this._bulkDraft['edit:' + t.specKey];
        const edit = this._bulkMode === 'edit' && !!ed && ed.text !== ed.base;
        const text = edit ? ed.text : (this._bulkDraft[t.specKey] || '');
        if (!text.trim()) return null;
        const r = this.parseBulkText(text, t);
        return { edit, text, n: r.items.length, skipped: r.skipped };
    },
    // 追加（置き換え）していない問題があれば聞く。true なら先へ進む（saving: 保存の前／なければ閉じる前）
    settleBulk: async function (saving) {
        const p = this.bulkPending();
        if (!p || (saving && (!p.n || p.text === this._bulkSkip))) return true;
        if (!p.n && !p.edit) { window.App.Ui.showToast('書きかけを残しました'); return true; }
        const tail = saving ? '保存' : '閉じる';
        const pick = await window.App.Dialog.choose(p.edit ? '置き換えていない編集' : `追加していない問題 ${p.n}問${p.skipped ? `（読めない所 ${p.skipped}件）` : ''}`, [
            ...(p.n ? [{ label: p.edit ? `${p.n}問に置き換える` : `${p.n}問を追加`, value: 'put', kind: 'ok' }] : []),
            { label: p.edit ? `編集を消して${tail}` : saving ? '追加せずに保存' : '書きかけを残して閉じる', value: 'leave', kind: 'danger' },
            { value: null, kind: 'cancel' },
        ]);
        if (!pick) return false;
        if (pick === 'leave') {
            if (p.edit) { delete this._bulkDraft['edit:' + this._bulkTarget().specKey]; this._bulkMode = 'add'; this.renderBulkPanel(); }
            else if (saving) this._bulkSkip = p.text;
            else window.App.Ui.showToast('書きかけを残しました');
            return true;
        }
        this._bulkMode = p.edit ? 'edit' : 'add';
        this.renderBulkPanel(); // 閉じた後の保存では書く欄が無いことがある
        if (p.edit) return !!(await this.runBulkEdit());
        this.runBulkAdd();
        return true;
    },
    closeBulkPc: async function () {
        if (await this.settleBulk()) document.getElementById('creator-edit-subtab-home-btn')?.click();
    },

    renderBulkPanel: function () {
        const panel = document.getElementById('creator-bulk-panel');
        if (!panel) return;
        const target = this._bulkTarget();
        const PB = window.App.PanelBoard;
        if (PB && PB.board && PB.active) {
            const pcClose0 = document.getElementById('creator-view')?.classList.contains('cp-on')
                ? `<div class="bulk-pc-head"><b>まとめ作成</b><button type="button" id="bulk-pc-close">閉じる</button></div>` : '';
            panel.innerHTML = `${pcClose0}
                <button type="button" id="bulk-open-board-paste" style="display:block; width:100%; padding:10px 4px; font-size:var(--fs-sm); font-weight:400; background:rgba(201, 162, 74,0.08); border:none; border-radius:8px; color:#c9a24a; cursor:pointer;">盤面のまとめ作成を開く</button>`;
            panel.querySelector('#bulk-pc-close')?.addEventListener('click', () => document.getElementById('creator-edit-subtab-home-btn')?.click());
            panel.querySelector('#bulk-open-board-paste').onclick = () => { const b = document.getElementById('pbq-board'); if (b) PB.openBoardPaste(b); };
            return;
        }
        if (!target) {
            panel.innerHTML = `<p style="color:#666; font-size:var(--fs-sm); text-align:center; padding:30px 0;">この形式では一括追加はご利用いただけません</p>`;
            return;
        }
        const mine = this._bulkMine(target);
        if (!mine.length) this._bulkMode = 'add';
        const editMode = this._bulkMode === 'edit';
        const segBtn = (m, label) => `<button type="button" class="bulk-mode-btn${this._bulkMode === m || (m === 'add' && !editMode) ? ' on' : ''}" data-mode="${m}">${label}</button>`;
        const pcClose = document.getElementById('creator-view')?.classList.contains('cp-on')
            ? `<div class="bulk-pc-head"><b>まとめ作成</b><button type="button" id="bulk-pc-close">閉じる</button></div>` : '';
        // 書き方の説明は出さない。書く欄の見本と、下の「何問として読めるか」で分かる（2026-12-31 持ち主「説明文なくても成立する場所はどんどん削って」）
        panel.innerHTML = `${pcClose}
            ${mine.length ? `<div class="bulk-mode">${segBtn('add', 'まとめて追加')}${segBtn('edit', 'まとめて編集')}</div>` : ''}
            <textarea id="creator-bulk-input" class="bulk-input${editMode ? ' is-edit' : ''}" placeholder="例:
${this._bulkMemo(target)}"></textarea>
            <div id="creator-bulk-preview" class="bulk-preview"><div class="bulk-n"></div><div class="bulk-rows"></div></div>
            <button type="button" id="creator-bulk-add-btn" class="bulk-add" disabled>${editMode ? 'この内容で置き換える' : 'まとめて追加'}</button>
        `;
        panel.querySelector('#bulk-pc-close')?.addEventListener('click', () => this.closeBulkPc());
        panel.querySelectorAll('.bulk-mode-btn').forEach(b => { b.onclick = () => { this._bulkMode = b.dataset.mode; this.renderBulkPanel(); }; });
        // 書いている間に「何問として読めるか」を出す
        const ta = panel.querySelector('#creator-bulk-input');
        const pv = panel.querySelector('#creator-bulk-preview');
        const addBtn = panel.querySelector('#creator-bulk-add-btn');
        const base = editMode ? this.bulkSerialize(mine.map(x => x.q), target) : '';
        ta.oninput = () => {
            if (editMode) this._bulkDraft['edit:' + target.specKey] = { base, text: ta.value }; else this._bulkDraft[target.specKey] = ta.value;
            const r = this.parseBulkText(ta.value, target);
            addBtn.disabled = !r.items.length;
            if (!editMode) addBtn.textContent = 'まとめて追加';
            this._bulkShow(pv, r, target, editMode ? mine : null);
        };
        // 書きかけを戻す。編集の方は、その間に問題が変わっていたら今の問題から
        const kept = this._bulkDraft[(editMode ? 'edit:' : '') + target.specKey];
        ta.value = editMode ? (kept && kept.base === base ? kept.text : base) : (kept || '');
        if (ta.value) ta.oninput();
        panel.querySelector('#creator-bulk-add-btn').onclick = () => (editMode ? this.runBulkEdit() : this.runBulkAdd());
    },

    // 書いた物がどう読めたか — 数と、問題一覧と同じ見た目の行だけ（2026-12-31 持ち主「プレビューが文字文字しい」）。
    //   場所の高さは決めてあり、打っても動かない。続きはその中で送る
    _bulkShow: function (pv, r, target, mine) {
        const S = window.App.CreatorScript, D = window.App.CreatorDesktop, check = window.App.QuizCheck;
        const SD = window.App.Sudden, from = SD.main(window.App.Data.createdQuestions, SD.conf()); // 足した問題は本編の最後に入る
        const pc = !!(D && D.isDesktop());
        let bad = 0;
        const rows = r.items.map((it, n) => {
            const x = mine && mine[n];
            const q = x ? this._bulkMerge({ ...x.q }, it, target.specKey) : it;
            const no = x ? SD.no(SD.qs(), SD.conf(), x.i) : `Q${from + n - (mine ? mine.length : 0) + 1}`;
            const missing = check ? check.missing(q) : [];
            if (missing.length) bad++;
            return pc ? `<div class="cp-qrow${missing.length ? ' cm-bad' : ''}"><span class="cp-qnum">${no}</span><span class="cp-qtext">${D.rowBody(q, missing)}</span></div>`
                : S.cardHtml(q, no, missing, true);
        }).join('');
        const note = [bad ? `未完成 ${bad}問` : '', r.skipped ? `${r.skipped}件は読めません` : ''].filter(Boolean).join('・');
        pv.querySelector('.bulk-n').innerHTML = r.items.length || r.skipped ? `${r.items.length}問${note ? `<span>${note}</span>` : ''}` : '';
        pv.querySelector('.bulk-rows').innerHTML = rows;
    },
    // 言葉の並び was → now で、now の言葉が前のどれか（無ければ -1）。同じ言葉どうし → 前の言葉のすぐ後にあった物を書き直した言葉 → 残りの数が同じなら上から順に
    bulkFrom: function (was, now) {
        const left = was.map((_, i) => i), take = (k) => (k < 0 ? -1 : left.splice(k, 1)[0]);
        const from = now.map(t => take(left.findIndex(i => was[i] === t)));
        from.forEach((i, k) => { if (i < 0) from[k] = take(left.indexOf(k ? (from[k - 1] < 0 ? NaN : from[k - 1] + 1) : 0)); });
        if (left.length === from.filter(i => i < 0).length) from.forEach((i, k) => { if (i < 0) from[k] = take(0); });
        return from;
    },
    // 今の問題へ、読み取った文字の欄だけを重ねる（ほかの設定は残す）。文字の変わっていない問題には触らない
    //   画像・見出し・点は、同じ言葉に付いたまま。並べ替えは、書いてある並びのまま順番だけ替える
    _bulkMerge: function (q, p, k) {
        const text = (x) => this.bulkSerialize([x], { specKey: k });
        if (text(q) === text(p)) return q;
        const was = { ...q };
        if (k !== 'assoc') q.q = p.q; // 連想の問題文はそのまま
        const pc = k === 'multi' ? p.c.filter(Boolean) : p.c; // 多答は空きのマスを除く
        if (k === 'multi' && q.panel) return window.App.PanelBoard.putMany(q, pc);
        if (k === 'free_written') { q.correct = p.correct; return q; }
        const o = k === 'sort' ? this.sortIdx(was) : null, oldAt = o ? o.on.concat(o.off) : (was.c || []).map((_, i) => i);
        const n = k === 'sort' ? this.sortIdx(p) : null, newAt = n ? n.on.concat(n.off) : (pc || []).map((_, i) => i);
        const from = this.bulkFrom(oldAt.map(i => window.App.ChoiceName(was, i)), newAt.map(i => pc[i])).map(i => (i < 0 ? -1 : oldAt[i]));
        const back = (t, i) => (i >= 0 && !String(was.c[i] ?? '').trim() && t === window.App.ChoiceName(was, i) ? was.c[i] : t); // 番号のまま残した、番号だけのカード
        // put … 新しい並びの、それぞれの言葉（newAt の何番目か）
        const put = newAt.map((_, i) => i);
        if (o) put.sort((a, b) => (from[a] < 0 ? Infinity : from[a]) - (from[b] < 0 ? Infinity : from[b]) || a - b);
        q.c = put.map(i => back(pc[newAt[i]], from[i]));
        if (Array.isArray(was.cImg)) q.cImg = put.map(i => (from[i] >= 0 && was.cImg[from[i]]) || null);
        if (o) { q.correct = n.on.map((_, i) => String.fromCharCode(65 + put.indexOf(i))).join(''); if (q.rp) window.App.RankPick.reOdds(q, was); return q; }
        q.correct = k === 'multi' ? q.c.slice() : p.correct;
        if (k === 'two') q.sides = p.sides;
        if (k === 'choice') { q.correctIndex = p.correctIndex; q.multiCorrect = p.multiCorrect; }
        return q;
    },

    // まとめて編集: このセットの、文字に書き出して読み直しても同じになる問題だけ（盤面・画像だけの言葉のある問題などは、1問ずつ直す）
    _bulkMine: function (target) {
        const k = target.specKey, fam = { choice: /^choice/, two: /^choice$/, sort: /^sort$/, multi: /^(multi|ranking)/, assoc: /^assoc/, free_written: /^free_(written|oral)$/ }[k];
        const RP = window.App.RankPick;
        const plain = (q) => !!fam && fam.test(q.type || '') && !!q.sides === (k === 'two') && q.tpCell === undefined
            && (!q.panel || (k === 'multi' && !!q.panelSay && !(q.panels || []).some(p => p && !p.blank && !String(p.answer || '').trim())))
            && (k !== 'sort' || ((RP && RP.modeOf(q)) || null) === (this.rankPick || null))
            && (k === 'multi' && q.panel || !(q.c || []).some((x, i) => !String(x ?? '').trim() && !window.App.isNoCard(q, i)));
        const same = (q) => { const t = this.bulkSerialize([q], target), r = this.parseBulkText(t, target); return r.items.length === 1 && !r.skipped && this.bulkSerialize(r.items, target) === t; };
        return (window.App.Data.createdQuestions || []).map((q, i) => ({ q, i })).filter(x => x.q && plain(x.q) && same(x.q));
    },

    // 今の問題を、まとめて貼り付けと同じメモの形に書き出す
    bulkSerialize: function (qs, target) {
        const k = target.specKey;
        const one = (l) => String(l == null ? '' : l).replace(/\s*\n\s*/g, ' ').trim();
        return qs.map(q => {
            const c = (q.c || []).map((_, i) => one(window.App.ChoiceName(q, i))); // ドボンの番号だけのカードは番号で書く（戻す時は _bulkMerge）
            const ans = (Array.isArray(q.correct) ? q.correct : []).map(one).join('、'); // 前の別解つきの問題は「、」でつないで1つに
            if (k === 'two') return window.App.Flow.twoLines(q).join('\n');
            if (k === 'free_written') return [one(q.q), ans].join('\n');
            if (k === 'choice') {
                const ci = Array.isArray(q.correct) ? q.correct : (q.correctIndex != null ? [q.correctIndex] : []);
                return [one(q.q), ...c.map((t, i) => (ci.includes(i) ? '*' : '') + t)].join('\n');
            }
            if (k === 'sort') {
                const { on, off } = this.sortIdx(q);
                return [one(q.q), ...(on.length === c.length || q.rp ? on.map(i => (q.rp ? '*' : '') + c[i]).concat(off.map(i => c[i])) : c)].join('\n');
            }
            if (k === 'multi') return [one(q.q), ...c.filter(Boolean)].join('\n');
            if (k === 'assoc') return ['*' + ans, ...c].join('\n');
            return one(q.q);
        }).join('\n\n');
    },

    // まとめて編集を反映: 上から順に今の問題へ重ねる（文字の欄だけ書き換え、ほかの設定は残す）。
    // 足りない分は新しい問題、減った分は確かめてから消す
    runBulkEdit: async function () {
        const target = this._bulkTarget();
        const ta = document.getElementById('creator-bulk-input');
        if (!target || !ta) return;
        const { items, skipped } = this.parseBulkText(ta.value, target);
        if (skipped) { window.App.Ui.showToast(`${skipped}件が読めません。書き方を確かめる`); return; }
        const mine = this._bulkMine(target);
        const qs = window.App.Data.createdQuestions;
        const removed = mine.slice(items.length);
        if (removed.length) {
            const names = removed.slice(0, 3).map(x => `「${String(x.q.q || '').slice(0, 14)}」`).join('、');
            const ok = await window.App.Dialog.confirm(`${removed.length}問が減ります（${names}${removed.length > 3 ? ' など' : ''}）。消してよいですか？`, { ok: '消して置き換える', danger: true });
            if (!ok) return;
        }
        const k = target.specKey;
        items.forEach((p, n) => {
            const x = mine[n];
            if (!x) { qs.push({ ...p, ...this.NEW_Q }); return; }
            this._bulkMerge(x.q, p, k);
        });
        removed.map(x => x.i).sort((a, b) => b - a).forEach(i => qs.splice(i, 1));
        if (this.editingIndex !== null) this.resetForm();
        this._bulkMode = 'add';
        delete this._bulkDraft['edit:' + target.specKey];
        this.renderList();
        this.renderBulkPanel();
        window.App.Ui.showToast(`${items.length}問に置き換えました`);
        // スマホ: パネルを閉じて、直した問題の一覧を見せる
        const M = window.App.CreatorMobile;
        if (M && M.isMobile && M.isMobile() && M._sheet === 'bulk') { M.closeSheet(); if (M.screen === 'edit') M.showList(); }
        return true;
    },

    // まとめて追加の読み取り
    //   タブが入っていれば従来の表形式（1行1問、列はタブ区切り）
    //   入っていなければメモ形式（空行で問題を区切る。1行目が問題、
    //   次の行から選択肢／答え。行頭の「*」「＊」が正解の印）
    parseBulkText: function (text, target) {
        const out = { items: [], skipped: 0, left: '' }; // left: 読めなかった所の文字
        const raw = String(text || '').replace(/\r/g, ''), tab = raw.includes('\t');
        const blocks = tab ? raw.split('\n').filter(l => l.trim()).map(l => ({ src: l.trim(), lines: l.split('\t').map(x => x.trim()).filter((x, i) => x || !i) })) // 途中の空の列は無い物として読む
            : raw.split(/\n\s*\n/).map(b => b.split('\n').map(l => l.trim()).filter(Boolean)).filter(b => b.length).map(lines => ({ src: lines.join('\n'), lines }));
        blocks.forEach(({ src, lines }) => {
            const q = this.bulkRead(target, lines, tab, out.items[out.items.length - 1]);
            if (q) out.items.push(q); else { out.skipped++; out.left += (out.left ? (tab ? '\n' : '\n\n') : '') + src; }
        });
        return out;
    },
    // 1問分の行 → 問題（読めなければ null）。中身は fieldsOf で、1問ずつ書いた時と同じに作る。prev … すぐ前に読んだ問題
    bulkRead: function (target, lines, tab, prev) {
        const k = target.specKey, STAR = /^[*＊]\s*/, bare = (l) => l.replace(STAR, '');
        const make = (q, p) => ({ q, type: target.type, ...this.fieldsOf(target.type, { shuffle: true, ...p }) });
        if (!lines[0]) return null; // 1列目が空の行
        if (k === 'two') { const t = window.App.Flow.twoRead(lines); return t && t.c.length <= this.rowMax('choice') ? { type: target.type, ...t } : null; }
        if (k === 'assoc') { // 「*」の行が正解（無ければ1行目）、ほかはヒント
            const star = lines.some(l => STAR.test(l)), is = (l, i) => (star ? STAR.test(l) : i === 0);
            const c = lines.filter((l, i) => !is(l, i));
            return c.length ? make('ヒントから連想されるものは？', { ans: lines.filter(is).map(bare).filter(Boolean).join('、'), c }) : null;
        }
        const q = bare(lines[0] || ''), rest = lines.slice(1).filter(bare), c = rest.map(bare);
        if (k === 'free_written') return tab && !c.length ? null : make(q, { ans: (tab ? c.slice(0, 1) : c).join('、') }); // 正解は1つの文（行が分かれていたら「、」でつなぐ）
        if (c.length < (k === 'multi' ? 1 : 2) || c.length > this.rowMax(k)) return null;
        let on = rest.map((l, i) => (STAR.test(l) ? i : -1)).filter(i => i >= 0);
        if (k === 'choice') {
            const multi = this.choiceSubtype === 'multi';
            if (tab && !on.length && !multi) on = [0]; // 表計算からは、印が無ければ最初の列が正解
            return make(q, { c, on, multi });
        }
        if (k === 'sort') { // 並べ替えは書いた順。予想は「*」の付いた物が上から1位・2位…（競馬は、印が無ければ書いた順が着順。当たりを本番で入れるセットは空のまま）
            const all = !this.rankPick || (!on.length && this.rankPick === 'bet' && (window.App.Data.currentConfig || {}).rpBy !== 'host');
            return make(q, { c, on: all ? c.map((_, i) => i) : on, n: c.length });
        }
        return make(q, { c, prev });
    },

    runBulkAdd: function () {
        const target = this._bulkTarget();
        const textarea = document.getElementById('creator-bulk-input');
        if (!target || !textarea) return;

        if (!textarea.value.trim()) return;
        const { items, skipped, left } = this.parseBulkText(textarea.value, target);
        let added = 0;
        items.forEach(parsed => {
            window.App.Data.createdQuestions.push({ ...parsed, ...this.NEW_Q });
            added++;
        });

        if (added > 0) {
            textarea.value = left; // 読めなかった所は欄に残す（前は一緒に消えていた）
            if (textarea.oninput) textarea.oninput();
            this.renderList();
            document.getElementById('creator-q-type').disabled = true;
            document.getElementById('creator-q-subtype').disabled = true;
            document.getElementById('creator-type-locked-msg').classList.remove('hidden');
        }

        const msg = skipped > 0 ? `${added}問を追加しました（読めない${skipped}件は欄に残っています）` : `${added}問を追加しました`;
        window.App.Ui.showToast(msg);
    },

    update: function () {
        if (this.editingIndex === null) return;
        const q = this.getData();
        if (q) {
            window.App.Data.createdQuestions[this.editingIndex] = { ...window.App.Data.createdQuestions[this.editingIndex], ...q };
            this.resetForm();
            this.renderList();
            window.App.Ui.showToast(APP_TEXT.Creator.MsgUpdatedToast);
        }
    },

    edit: function (index) {
        this.insertAt = null; // 問題を開いたら、途中に足すのは終わり
        // Save current edits if leaving another editing question
        if (this.editingIndex !== null && this.editingIndex !== index) {
            const currentQ = this.getData();
            if (currentQ) {
                window.App.Data.createdQuestions[this.editingIndex] = { ...window.App.Data.createdQuestions[this.editingIndex], ...currentQ };
            }
        }

        this.editingIndex = index;
        const q = window.App.Data.createdQuestions[index];
        document.getElementById('creator-form-title').textContent = APP_TEXT.Creator.HeadingEditQ;
        document.getElementById('add-question-btn')?.classList.add('hidden');
        this.syncActionLabels();
        document.getElementById('question-text').value = window.App.assocQ(q);
        const titleEl = document.getElementById('question-title');
        if (titleEl) titleEl.value = q.title || '';
        this.qNumText = q.qNumText || '';
        this.qReveal = window.App.Reveal ? window.App.Reveal.pickQ(q) : {};
        this.renderForm(q.type, q);
        this.renderList(); // refresh row highlight to the one now being edited
        // スマホは一覧と書く画面が別なので、画面を上へ動かさない（一覧の「完了」で戻ると、なめらかに Q1 まで流れていた 2026-12-28 持ち主）
        const M = window.App.CreatorMobile;
        if (!(M && M.isMobile && M.isMobile())) document.getElementById('creator-view').scrollIntoView({ behavior: "smooth" });
    },

    delete: async function (index) {
        if (await window.App.Dialog.confirm(APP_TEXT.Dashboard.DeleteConfirm, { ok: '削除する', danger: true })) {
            window.App.Data.createdQuestions.splice(index, 1);
            if (this.editingIndex === index) this.resetForm();
            this.renderList();
            if (window.App.Data.createdQuestions.length === 0) {
                document.getElementById('creator-q-type').disabled = false;
                document.getElementById('creator-type-locked-msg').classList.add('hidden');
                this.renderForm(document.getElementById('creator-q-type').value);
            }
        }
    },

    move: function (index, dir) {
        if ((dir === -1 && index > 0) || (dir === 1 && index < window.App.Data.createdQuestions.length - 1)) {
            const arr = window.App.Data.createdQuestions;
            [arr[index], arr[index + dir]] = [arr[index + dir], arr[index]];
            this.renderList();
        }
    },

    // Populates the clickable question list in the リスト編集 tab
    // (creator-inline-qlist) — click a row to edit that question.
    renderList: function () {
        // 足した・消した・戻した後も、サドンデスの問題はいつも後ろに（sudden.js）
        this.editingIndex = window.App.Sudden.arrange(window.App.Data.createdQuestions, window.App.Data.currentConfig, this.editingIndex);
        const list = document.getElementById('creator-inline-qlist');
        if (!list) return;
        const questions = window.App.Data.createdQuestions;
        if (questions.length === 0) {
            list.innerHTML = '<p style="color:#666; font-size:var(--fs-sm); text-align:center; padding:20px 0;">0問</p>';
            return;
        }

        const rows = questions.map((q, i) => {
            const displayQ = q.q.length > 20 ? q.q.substring(0, 20) + "..." : q.q;
            const shuffleIcon = (q.type === 'choice' || q.type === 'sort') && q.shuffle !== false ? ` <span title="シャッフル" style="display:inline-flex; vertical-align:-2px; color:#6b6b74;">${window.App.Icons.svg('shuffle', 13)}</span>` : '';
            const isEditing = this.editingIndex === i;
            // 未完成（正解が未入力など）の問題は赤く — このままだと出題できない
            const missing = window.App.QuizCheck ? window.App.QuizCheck.missing(q) : [];
            const bad = missing.length > 0;
            return `
                <div class="creator-qlist-row" data-idx="${i}" style="
                    display:flex; align-items:center; gap:8px; padding:6px 8px; margin-bottom:4px;
                    border-radius:8px; cursor:pointer;
                    border:1px solid ${isEditing ? '#c9a24a' : bad ? '#ef4444' : '#333'};
                    background:${bad ? 'rgba(239,68,68,0.14)' : isEditing ? 'rgba(201, 162, 74,0.08)' : '#1a1a1a'};
                ">
                    <span style="flex:1; min-width:0; font-size:0.8rem; color:${isEditing ? '#c9a24a' : bad ? '#fca5a5' : '#ddd'};">Q${i + 1}. ${displayQ}${shuffleIcon}${bad ? `<span style="margin-left:8px; font-size:0.7rem; color:#f87171; font-weight:bold;">未完成：${missing.join('・')}</span>` : ''}</span>
                    <button class="creator-qlist-del" data-idx="${i}" title="削除" style="
                        background:none; border:none; color:rgba(255,255,255,0.35); font-size:var(--fs-sm); cursor:pointer; padding:2px 6px; flex-shrink:0;
                    ">×</button>
                </div>
            `;
        }).join('');

        const badCount = window.App.QuizCheck ? window.App.QuizCheck.incompleteIn(questions).length : 0;
        list.innerHTML = `
            <div style="color:#8b8b95; font-size:var(--fs-sm); font-weight:400; margin-bottom:6px;">作成済みの問題（クリックで編集） (${questions.length})</div>
            ${badCount ? `<div style="color:#f87171; font-size:0.72rem; margin-bottom:6px;">未完成 ${badCount}問</div>` : ''}
            ${rows}
        `;

        list.querySelectorAll('.creator-qlist-row').forEach(row => {
            row.onclick = (e) => {
                if (e.target.closest('.creator-qlist-del')) return;
                this.edit(parseInt(row.dataset.idx));
            };
        });
        list.querySelectorAll('.creator-qlist-del').forEach(btn => {
            btn.onclick = (e) => {
                e.stopPropagation();
                this.delete(parseInt(btn.dataset.idx));
            };
        });
    },

    // 保存 — 押したらすぐ「保存しています」を出し、失敗・通信の遅れ・途中のエラーは必ず画面に出す
    //   （何も出ないと「押しても反応しない」ように見えるため）
    // 画面にあるボタンの名前（案内の文で使う）— PCとスマホで同じ（スマホの一覧の保存だけ「保存して完了」）
    btnNames: function () {
        const M = window.App.CreatorMobile;
        return { add: '追加して次へ', save: '保存' };
    },
    // PCの下の2つのボタンの名前（スマホの入力画面の下のバーと同じ）
    syncActionLabels: function () {
        const editing = this.editingIndex !== null;
        const add = document.getElementById('creator-inline-add-btn');
        const board = !!(window.App.CreatorMobile && window.App.CreatorMobile.panelBoardEdit());
        if (add) add.textContent = board ? '保存' : editing ? '直して次へ' : '追加して次へ';
        const save = document.getElementById('creator-inline-save-btn');
        if (save) {
            const label = '保存';
            const span = save.querySelector('span');
            if (span) span.textContent = label; else save.lastChild.textContent = label;
        }
    },
    // 「直して次へ」— 直したら、次の問題を開く（最後なら新しい問題）
    updateAndNext: function () {
        const i = this.editingIndex;
        this.update();
        if (this.editingIndex !== null) return; // 入力不足
        const qs = window.App.Data.createdQuestions || [];
        if (i !== null && i + 1 < qs.length) this.edit(i + 1);
        if (window.App.CreatorDesktop && window.App.CreatorDesktop.renderList) window.App.CreatorDesktop.renderList();
    },

    // 保存のすぐ後にルールの画面などが描き直されて設定に既定の値が書き足されると、何も変えていないのに
    //   「保存していない変更があります」と出ていた（2026-12-24 確認 13）— 保存のあと少しの間に手を触れていなければ、取り直す
    _settleSnapshot: function () {
        let touched = false;
        const mark = () => { touched = true; };
        ['keydown', 'pointerdown', 'input'].forEach(t => document.addEventListener(t, mark, true));
        setTimeout(() => {
            ['keydown', 'pointerdown', 'input'].forEach(t => document.removeEventListener(t, mark, true));
            if (!touched && this._savedSnapshot) this._savedSnapshot = this.snapshot();
        }, 1200);
    },

    save: async function () {
        if (this._saving) { window.App.Ui.showToast('保存しています…'); return; }
        // まとめ作成に貼ったまま保存を押した時は、入れるかどうかを先に聞く
        if (!(await this.settleBulk(true))) { this._leaveAfterSave = false; return; }
        this._saving = true;
        // 長くかかる時も、終わるまで「保存しています」を出し続ける（お知らせは3秒で消えるので、前は8秒の1回きりで
        //   あとは何も出ず、終わらないように見えた 2026-12-26）
        const t0 = Date.now();
        const slow = setInterval(() => {
            const sec = Math.round((Date.now() - t0) / 1000);
            if (sec >= 6) window.App.Ui.showToast(sec >= 20 ? `保存しています… ${sec}秒・通信が遅いようです` : `保存しています… ${sec}秒`);
        }, 2500);
        try {
            await this._saveInner();
        } catch (e) {
            this._leaveAfterSave = false;
            console.error('save failed', e);
            window.App.Dialog.alert('保存できませんでした。\n原因: ' + ((e && (e.code || e.message)) || e));
        } finally {
            clearInterval(slow);
            this._saving = false;
            this._leaveAfterSave = false;
        }
    },

    _saveInner: async function () {
        if (this.editingIndex !== null) {
            const currentQ = this.getData();
            if (currentQ) {
                window.App.Data.createdQuestions[this.editingIndex] = { ...window.App.Data.createdQuestions[this.editingIndex], ...currentQ };
            }
        }

        console.log("Save initiated. Questions:", window.App.Data.createdQuestions.length);
        const noQuestions = window.App.Data.createdQuestions.length === 0;

        // セット名は左上の見出しで編集する — 保存のたびには聞かず、まだ
        // 名前が無い時だけ入れてもらう
        let title = (this.editingTitle || '').trim();
        if (!title) {
            title = ((await window.App.Dialog.prompt('セット名', '', { ok: '保存する' })) || '').trim();
            if (!title) return;
            this.editingTitle = title;
            this.renderSetTitle();
        }

        let showId = window.App.State.currentShowId;
        if (!showId) showId = sessionStorage.getItem('qs_show_id');

        if (!showId) {
            window.App.Dialog.alert("エラー: 番組IDの取得に失敗しました。一度ダッシュボードに戻ってから再度お試しください。");
            return;
        }
        // Sanitize showId: remove dots and other problematic characters
        // 大文字にはしない（ログインした人の番号は大文字・小文字を区別する。以前の番組IDはログインの時に大文字にしてある）
        showId = showId.trim().replace(/[\.\$#\[\]\/]/g, "");

        // Design (colors/fonts/layout) is one shared setting for the whole
        // set, edited via the デザイン inline panel and kept in
        // App.Data.currentDesign — applied to every question here rather
        // than per-question (add() stamps a fixed 'standard'/'center'
        // default at add time, which used to make the old
        // `if (!q.layout)` check below always false and silently drop
        // whatever was chosen in the design UI).
        const currentDesign = window.App.Data.currentDesign || {};
        if (window.App.Sound) window.App.Sound.own(currentDesign); // 開いた時に前の標準を読めていなかったセットも
        const layout = currentDesign.layout || 'standard';
        const align = currentDesign.align || 'center';
        const cAlign = currentDesign.cAlign || 'left';
        const { layout: _l, align: _a, cAlign: _c, ...design } = currentDesign;

        const { own: _o, ...qDesign } = design; // 自分で作って、今は使っていない見た目（free_build.js）は、セットに1つだけ持つ

        window.App.Data.createdQuestions.forEach(q => {
            q.layout = layout;
            q.align = align;
            q.cAlign = cAlign;
            q.design = qDesign;
            q.specialMode = q.specialMode || 'none';
        });

        window.App.Sudden.arrange(window.App.Data.createdQuestions, window.App.Data.currentConfig);

        // Re-apply mode restrictions based on the questions just finalized
        // above (e.g. a blackjack question added last should still force
        // turn-only mode even if the rules buttons were touched earlier).
        if (window.App.Config) window.App.Config.applyModeRestrictions(window.App.Data.currentConfig, window.App.Data.createdQuestions);

        // 背景画像は全問題共通なので1回だけ保存する（App.SetImages 参照）。
        // images: null で、画像を外した時に古い images も update() で消える。
        const packed = window.App.SetImages.pack(window.App.Data.createdQuestions);
        const data = {
            title: title,
            questions: packed.questions,
            images: packed.images.length ? packed.images : null,
            config: window.App.Data.currentConfig,
            // 問題が無くても開き直せるように、形式と見た目もセットに持つ
            formType: this.currentType || null,
            design: design,
            updatedAt: firebase.database.ServerValue.TIMESTAMP
        };

        // 保存先は undefined（中身なし）を受け付けないので、保存の前に取り除く
        const stripUndef = (v) => {
            if (Array.isArray(v)) return v.map(x => (x === undefined ? null : stripUndef(x)));
            if (v && typeof v === 'object' && !(v['.sv'])) {
                const o = {};
                Object.keys(v).forEach(k => { if (v[k] !== undefined) o[k] = stripUndef(v[k]); });
                return o;
            }
            return v;
        };
        ['questions', 'images', 'config', 'design'].forEach(k => { if (data[k]) data[k] = stripUndef(data[k]); });

        const setId = window.App.State.editingSetId;
        const baseRef = window.db.ref("saved_sets").child(showId);
        const ref = setId ? baseRef.child(setId) : baseRef.push();

        // 保存したセットのフォルダの中で「問題を作る」を押して作ったセットは、初めて保存する時にそのフォルダへ（host_core.js runFilter）
        const newFolder = !setId ? (window.App.State.newSetFolder || null) : null;
        if (!setId) {
            data.createdAt = firebase.database.ServerValue.TIMESTAMP;
            if (newFolder) data.folder = newFolder;
        }

        window.App.Ui.showToast('保存しています…');
        // 直す時は、保存先の今の中身と比べて変わったところだけ送る（set_save_diff.js）
        //   写真の多いセットでも、文字だけ直した時は写真を送り直さない（前は毎回丸ごと送り、遅い回線では数分かかった）
        const D = window.App.SetSaveDiff;
        //   画像が多くて1回で送れない時は、画像を先に少しずつ送る（host_core.js SetImages.sendParts）
        const SI = window.App.SetImages, big = packed.images.reduce((n, v) => n + v.length, 0) > SI.PART;
        const op = !setId ? (big ? SI.sendParts(ref, data) : ref.set(data))
            : ref.once('value').then(snap => {
                const cur = snap.val();
                if (cur) { const k = SI.keep({ questions: data.questions, images: data.images || [] }, cur.images); data.questions = k.questions; if (data.images) data.images = k.images; }
                return SI.sendParts(ref, cur ? D.build(cur, data) : data);
            });

        return op.then(() => {
            console.log("Save successful");
            // Lightweight summary (no embedded questions/design/audio) so
            // the 過去に作成した問題 list can render without downloading
            // every saved set's full content just to show titles — see
            // App.Dashboard.buildSetMeta/loadItems (host_core.js).
            if (window.App.Dashboard && window.App.Dashboard.buildSetMeta) {
                // 直した時は update — フォルダ（folder）や公開中（isPublic）など、ここで作らない印を消さない
                const m = window.App.Dashboard.buildSetMeta(data);
                if (newFolder) m.folder = newFolder; // newSetFolder は消さない — 続けて作る2つ目も同じフォルダへ（消すのは、メニューから作り始めた時だけ。host_core.js）
                if (setId) { m.countLabel = m.countLabel || null; window.db.ref(`saved_sets_meta/${showId}/${ref.key}`).update(m); }
                else window.db.ref(`saved_sets_meta/${showId}/${ref.key}`).set(m);
                if (window.App.Dashboard.rememberSaved) window.App.Dashboard.rememberSaved(showId, ref.key, setId ? m : { ...m, createdAt: Date.now() }); // 直した時は作った日を変えない（日付の無い前のセットが、少しの間だけ今日の日付で出ていた）
            }
            // 公開中のセットなら「みんなのセット」の写しも新しくする（public_sets.js）
            if (setId && window.App.PublicSets) window.App.PublicSets.afterSave(ref.key);
            const savedBad = window.App.QuizCheck ? window.App.QuizCheck.incompleteIn(data.questions).length : 0;
            // 知らせは短く（前は括弧の説明が付いて3行に折れ、見出しにかぶっていた 2026-12-24 確認 30）
            window.App.Ui.showToast(savedBad && !noQuestions ? `保存しました・未完成${savedBad}${this.currentType === 'deck' ? '画面' : '問'}` : '保存しました');
            // 保存できたので端末の下書きは不要（creator_mobile.js App.CreatorDraft）
            if (window.App.CreatorDraft) window.App.CreatorDraft.clear();
            // 保存したセットを開いたまま続けられるようにする（続けて書けば、同じセットに上書き保存）
            const leave = this._leaveAfterSave; this._leaveAfterSave = false;
            if (this.keepAfterSave !== false) {
                window.App.State.editingSetId = ref.key;
                this.resetForm();
                this.renderList();
                this._savedSnapshot = this.snapshot();
                this._settleSnapshot();
                const btnSave = document.getElementById('save-to-cloud-btn');
                if (btnSave && typeof APP_TEXT !== 'undefined') btnSave.textContent = APP_TEXT.Creator.BtnUpdate;
                if (window.App.CreatorMobile && window.App.CreatorMobile.isMobile()) window.App.CreatorMobile.showList();
                if (window.App.CreatorDesktop && window.App.CreatorDesktop.renderList) window.App.CreatorDesktop.renderList();
                if (leave && window.App.Dashboard && window.App.Dashboard.openSavedItems) window.App.Dashboard.openSavedItems();
                return;
            }
            window.App.State.editingSetId = null;
            this.editingTitle = "";
            this.renderSetTitle();
            this._savedSnapshot = null;
            window.App.Data.createdQuestions = [];
            const sel = document.getElementById('creator-q-type');
            if (sel) {
                sel.value = "";
                sel.disabled = false;
            }
            const subSel = document.getElementById('creator-q-subtype');
            if (subSel) subSel.disabled = false;
            document.getElementById('creator-q-subtype-area')?.classList.add('hidden');
            document.getElementById('creator-type-locked-msg')?.classList.add('hidden');
            document.getElementById('creator-form-container').innerHTML = '';
            // 保存後はプレビューを問題の画面に戻す — 結果/ブリッジ/タイトルの
            // 見本が重なったままで、新しい問題が打てず崩れて見えていた
            if (this.previewSlide !== 'question') this.setPreviewSlide('question');
            this.resetForm();
            this.renderList();
            if (window.App.CreatorDraft) window.App.CreatorDraft.clear();
            if (window.App.CreatorMobile && window.App.CreatorMobile.isMobile()) window.App.CreatorMobile.showList();
        }).catch(err => {
            console.error("Save error:", err);
            let msg = "保存エラーが発生しました。\n\n";
            if (err.code === "PERMISSION_DENIED") {
                msg += "原因: データベースのアクセス権限がありません。\nFirebaseコンソールの『ルール』が30日間のテストモード期限切れなどで制限されていないか確認してください。";
            } else {
                msg += "原因: " + err.message;
            }
            window.App.Dialog.alert(msg);
        });
    }
};

window.initCreatorMode = () => window.App.Creator.init();
window.loadSetForEditing = (k, i) => window.App.Creator.loadSet(k, i);
document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('add-question-btn')?.addEventListener('click', () => window.App.Creator.add());
    document.getElementById('update-question-btn')?.addEventListener('click', () => window.App.Creator.update());
    // Shortcuts inside the 問題編集 inline panel, so add/save are reachable
    // without leaving that panel or opening the cart modal.
    document.getElementById('creator-inline-add-btn')?.addEventListener('click', () => {
        const CM = window.App.CreatorMobile;
        if (CM && CM.panelBoardEdit()) { CM.finish(); return; } // パネルは盤面を入れて、そのままセットを保存（スマホの「保存」と同じ）
        if (window.App.Creator.editingIndex !== null) window.App.Creator.updateAndNext();
        else window.App.Creator.add();
        // すぐ次の問題を打てるように、問題文の欄へ（スマホは文字盤が急に出るので戻さない）
        const M = window.App.CreatorMobile;
        if (!(M && M.isMobile && M.isMobile())) setTimeout(() => document.getElementById('question-text')?.focus(), 30);
    });
    // 「追加して完了」— この問題を入れて、そのままセットを保存（スマホと同じ動き）
    document.getElementById('creator-inline-save-btn')?.addEventListener('click', () => {
        if (window.App.CreatorMobile && window.App.CreatorMobile.finish) window.App.CreatorMobile.finish();
        else window.App.Creator.save();
    });

    document.getElementById('cancel-update-btn')?.addEventListener('click', () => window.App.Creator.resetForm());
    document.getElementById('save-to-cloud-btn')?.addEventListener('click', () => window.App.Creator.save());

    document.getElementById('question-text')?.addEventListener('input', () => {
        window.App.Creator.fitQuestionTextHeight();
    });
});

// タブを閉じる/リロードする場合も、保存されていない問題がある間はブラ
// ウザ標準の確認ダイアログを出す（アプリ内の戻るボタンは host_core.js
// 側の .header-back-btn ハンドラで別途確認している）。
window.addEventListener('beforeunload', (e) => {
    const creatorView = document.getElementById('creator-view');
    if (creatorView && !creatorView.classList.contains('hidden') && window.App.Creator.hasUnsavedWork()) {
        e.preventDefault();
        e.returnValue = '';
    }
});
