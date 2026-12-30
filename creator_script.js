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
 * 一問一答のセット・スマホ（767px以下）の時だけ出る。ほかの形式は今の作成画面のまま。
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
        // 陣取りは盤面のマスごとに書くので、台本の形にしない（一問一答の画面が出ていた）
        const T = window.App.Territory;
        if (T && T.isOn && T.isOn(window.App.Data.currentConfig || {})) return false;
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
                <b class="cs-pickno"></b>
                <button type="button" class="cs-hbtn cs-pickbtn hidden">選ぶ</button>
            </header>
            <div class="cs-sub">
                <span class="cs-kind"></span>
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
                <div class="cs-qwrap">
                    <textarea class="cs-q" rows="1" enterkeyhint="next" placeholder="問題文"></textarea>
                    <!-- 問題の画像・見出しは問題文の横の「…」から（2026-12-11 全形式でそろえた） -->
                    <button type="button" class="cs-qmore" aria-label="問題文の画像・見出し">${I('dots')}</button>
                </div>
                <div class="cs-qimg hidden"></div>
                <!-- 数字予想: 正解が数か日付かを切り替える。数は数字のキーボード＋単位、日付はカレンダー（2026-12-29 持ち主） -->
                <div class="cs-nkind hidden"><div class="seg-ctl seg-short" role="radiogroup"><button type="button" role="radio" data-k="num">数字</button><button type="button" role="radio" data-k="date">日付</button></div></div>
                <div class="cs-arow">
                    <span class="cs-albl">正解</span>
                    <textarea class="cs-a" rows="1" enterkeyhint="next" placeholder="" autocomplete="off"></textarea>
                    <input class="cs-unit hidden" type="text" enterkeyhint="next" placeholder="単位" autocomplete="off" aria-label="単位">
                    <label class="cs-date hidden"><span class="cs-date-v"></span><i>${I('calendar')}</i><input class="cs-date-in" type="date" aria-label="正解の日付"></label>
                </div>
                <div class="cs-alts"></div>
                <div class="cs-wiki"></div>
                <!-- 解説はいつも見える欄に（「＋」の中だと気づけなかった） -->
                <div class="cs-arow cs-nrow hidden">
                    <span class="cs-albl">解説</span>
                    <textarea class="cs-n" rows="1" enterkeyhint="next" placeholder="" autocomplete="off"></textarea>
                </div>
                <!-- 解説は、書いてある時・書いている時だけ欄を出す。ほかは「＋ 解説を追加」（ほかの形式とそろえた。2026-12-13） -->
                <button type="button" class="cs-note-add">＋ 解説を追加</button>
                <div class="cs-brow">
                    <button type="button" class="cs-next">追加して次へ</button>
                </div>
            </section>
            <div class="cs-newbar">
                <!-- 見る・決める物（プレビュー・ルール・デザイン）は丸いボタン1つにまとめ、押すと上に開く。親指に近い順に プレビュー・ルール・デザイン -->
                <div class="cs-fabs">
                    <div class="cs-dial">
                        <button type="button" class="cs-fab" data-sheet="design"><span>デザイン</span><i>${I('palette')}</i></button>
                        <button type="button" class="cs-fab" data-sheet="rules"><span>ルール</span><i>${I('sliders')}</i></button>
                        <button type="button" class="cs-fab cs-look"><span>プレビュー</span><i>${I('monitor')}</i></button>
                    </div>
                    <button type="button" class="cs-dialbtn" aria-label="プレビュー・ルール・デザイン" aria-expanded="false"><b class="cs-dial-o">${I('dots')}</b><b class="cs-dial-x">${I('wrong')}</b></button>
                </div>
                <!-- 作る物と保存は下の帯: 上の段は 問題作成（左）・保存（右）、下の段は まとめ作成 -->
                <button type="button" class="cs-new">問題作成</button>
                <button type="button" class="cs-barsave">${window.App.Icons ? window.App.Icons.svg('save', 18) : ''}<span>保存</span></button>
                <button type="button" class="cs-barpaste">まとめ作成</button>
                <button type="button" class="cs-barpaste cs-barmerge">他セットから追加</button>
                <button type="button" class="cs-new cs-send">別のセットへ</button>
                <button type="button" class="cs-barsave cs-pickdel">削除</button>
            </div>
            <div class="cs-epage" aria-hidden="true" inert>
                <header class="cs-ehead">
                    <button type="button" class="cs-eback qc-back" aria-label="問題一覧へ戻る">問題一覧</button>
                    <b class="cs-eno"></b>
                    <button type="button" class="cs-ins" aria-label="この後ろに追加">${I('plus')}</button>
                    <button type="button" class="cs-mv" data-d="-1">上へ</button>
                    <button type="button" class="cs-mv" data-d="1">下へ</button>
                    <button type="button" class="cs-elook cm-head-ic" aria-label="プレビュー">${I('monitor')}</button>
                </header>
                <div class="cs-ebody"></div>
                <div class="cs-ebar"></div>
            </div>
            <div class="cs-sheet hidden">
                <div class="cs-sheet-bg"></div>
                <div class="cs-sheet-panel">
                    <label class="cs-field"><span>見出し</span><input class="cs-in-title" type="text" placeholder="日本史"></label>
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
        // 丸いボタン: 押すと3つが開く。どれかを押すか、まわりを押すと閉じる
        const dial = (on) => { el.classList.toggle('cs-dial-on', on); $('.cs-dialbtn').setAttribute('aria-expanded', on ? 'true' : 'false'); };
        $('.cs-dialbtn').onclick = (e) => { e.stopPropagation(); dial(!el.classList.contains('cs-dial-on')); };
        el.addEventListener('click', (e) => { if (el.classList.contains('cs-dial-on') && !e.target.closest('.cs-dial')) dial(false); });
        $('.cs-look').onclick = () => { dial(false); this.look(); };
        $('.cs-elook').onclick = () => this.look();
        el.querySelectorAll(".cs-link, .cs-fab[data-sheet]").forEach(b => { b.onclick = () => { dial(false); this.M().openSheet(b.dataset.sheet); }; });
        $('.cs-next').onclick = () => this.next();
        $('.cs-cancel').onclick = () => this.stopEdit();
        $('.cs-eback').onclick = () => this.closePage();
        $('.cs-new').onclick = () => this.openNew();
        $('.cs-barsave').onclick = () => this.save();
        $('.cs-barpaste:not(.cs-barmerge)').onclick = () => { this.commitDraftSilently(); this.M().openSheet('bulk'); };
        // 他セットから追加（今のセットへ持ってくる）・選ぶ → 別のセットへ（今のセットから送る）。set_merge.js / set_send.js
        $('.cs-barmerge').onclick = () => { this.commitDraftSilently(); window.App.SetMerge && window.App.SetMerge.open(); };
        $('.cs-pickbtn').onclick = () => window.App.SetSend && window.App.SetSend.toggle();
        $('.cs-send').onclick = () => window.App.SetSend && window.App.SetSend.openDest();
        $('.cs-pickdel').onclick = () => window.App.SetSend && window.App.SetSend.removePicked();
        $('.cs-ebody').appendChild($('.cs-composer')); // 書く欄は、右から入る画面の中だけに置く
        // 「次へ」「完了」は画面の下に（親指が届く所。キーボードが出ている時はその真上）。保存は一覧の下の「保存」だけ
        $('.cs-ebar').appendChild($('.cs-next'));
        // 一覧でも右へスワイプで前の画面へ（‹ と同じ。保存していない変更があれば、いつもの確かめが出る）
        App.SwipeBack.attach(el, {
            can: () => !this.pageOpen && document.body.classList.contains('cs-on') && $('.cs-sheet').classList.contains('hidden')
                && !document.querySelector('.qd-ov, #cm-sheet:not(.hidden)'),
            target: () => el,
            back: () => {
                this.commitDraftSilently();
                const C = this.C();
                const dirty = !!(C && C.hasUnsavedWork && C.hasUnsavedWork());
                if (dirty) {
                    // 確かめのダイアログを出すので、画面は元の位置に戻しておく（「やめる」でそのまま続けられる）
                    el.style.transition = 'transform 0.2s ease-out'; el.style.transform = '';
                    setTimeout(() => { el.style.transition = ''; }, 220);
                    this.back();
                    return;
                }
                el.style.transition = 'transform 0.22s ease-out'; el.style.transform = 'translateX(100%)';
                setTimeout(() => { this.back(); el.style.transition = ''; el.style.transform = ''; }, 220);
            },
        });
        // 右へスワイプで一覧へ（‹ と同じ）
        App.SwipeBack.attach($('.cs-epage'), {
            can: () => !!this.pageOpen && $('.cs-sheet').classList.contains('hidden'),
            target: () => $('.cs-epage'),
            back: () => {
                const pg = $('.cs-epage');
                pg.style.transition = ''; pg.style.transform = ''; // ここから右へ抜ける（今の位置から続けて動く）
                this.closePage();
                // 戻れなかった時（何かが足りない等）は元の位置へ
                if (pg.classList.contains('open')) pg.style.transform = '';
            }
        });
        // 上へ・下へ: 押しても入力欄からフォーカスを外さない（キーボードを閉じない）
        el.querySelectorAll('.cs-mv').forEach(b => {
            b.addEventListener('mousedown', (e) => e.preventDefault());
            b.addEventListener('touchend', (e) => { e.preventDefault(); this.move(+b.dataset.d); });
            b.onclick = () => this.move(+b.dataset.d);
        });
        $('.cs-ins').onclick = () => this.insertAfter();
        $('.cs-qmore').onclick = () => this.qMenu();
        $('.cs-sheet-bg').onclick = () => this.closeSheet();
        $('.cs-sheet-ok').onclick = () => this.closeSheet();
        $('.cs-undo button').onclick = () => this.undoDelete();
        // キーボードの「次へ」: 問題文 → 正解 → 追加して次の問題へ
        $('.cs-q').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (this.nearOn() && this._nk === 'date') $('.cs-q').blur(); else $('.cs-a').focus(); }
        });
        $('.cs-q').addEventListener('input', () => this.autoGrow());
        // 正解も文字量で縦に伸びる（長い正解が横に切れていた 2026-12-19 持ち主）。貼り付けた改行は「、」に
        $('.cs-a').addEventListener('input', (e) => {
            const a = e.target;
            if (/[\r\n]/.test(a.value)) a.value = a.value.replace(/\s*[\r\n]+\s*/g, '、').replace(/^、|、$/g, '');
            this.autoGrow();
        });
        $('.cs-n').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.next(); }
        });
        $('.cs-n').addEventListener('input', (e) => { this._note = e.target.value.trim(); this.autoGrow(); });
        $('.cs-note-add').addEventListener('click', () => { this._noteOpen = true; this.syncNote(); $('.cs-n').focus(); });
        // 開いたが何も書かずに離れた時は、また「＋ 解説を追加」に戻す
        $('.cs-n').addEventListener('blur', () => { setTimeout(() => { if (!$('.cs-n').value.trim()) { this._noteOpen = false; this.syncNote(); } }, 150); });
        $('.cs-a').addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (this.nearOn() && this._nk === 'num') $('.cs-unit').focus(); else this.next(); }
        });
        // 数字予想の「数字／日付」
        el.querySelectorAll('.cs-nkind button').forEach(b => { b.onclick = () => { this._nk = b.dataset.k; this._nkLast = this._nk; this.syncKind(); if (this._nk === 'num') $('.cs-a').focus(); else { this.autoDiff(); this.openDate(); } }; });
        $('.cs-unit').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.next(); } });
        $('.cs-unit').addEventListener('input', (e) => { this._unitLast = e.target.value.trim(); });
        $('.cs-date-in').addEventListener('change', (e) => {
            const m = String(e.target.value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
            this._date = m ? { m: +m[2], d: +m[3] } : null;
            this.syncKind();
        });
        $('.cs-date-in').addEventListener('click', () => this.openDate());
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

    // 択一・並べ替え・多答・連想・ダウト・数字予想（スマホ）: 一覧はこの画面と同じ。書く・直すのは今までの入力画面が右から入る
    listType: function () {
        const M = this.M();
        const view = document.getElementById('creator-view');
        if (!M || !view || view.classList.contains('hidden') || !M.isMobile()) return false;
        if (M.isBoardSet && M.isBoardSet()) return false;
        const T = window.App.Territory;
        if (T && T.isOn && T.isOn(window.App.Data.currentConfig || {})) return false;
        const t = window.App.Creator && window.App.Creator.currentType || '';
        return /^(choice_single|choice_multi|sort|multi|ranking|assoc|numgame)/.test(t);
    },
    listOnly: function () { return this.listType() && this.M().screen === 'list'; },

    apply: function () {
        const lo = !this.active() && this.listOnly();
        const on = this.active() || lo;
        document.body.classList.toggle('cs-on', on);
        document.body.classList.toggle('cs-lo', lo);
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
        const name = this.listType() ? this.M().formatLabel().name : '一問一答';
        $('.cs-kind').textContent = name + (chip ? ` ・ ${chip}` : '');
        this.renderCards();
        this.renderComposerHead();
        try { window.App.PlayStyle.renderSlideTabs(this.C()); } catch (e) { /* noop */ } // スライドショーの出し方のタブ
        this.fitPad();
    },

    renderCards: function () {
        const box = document.querySelector('#cs-screen .cs-cards');
        if (!box) return;
        const qs = this.qs();
        this.placeholders();
        const scr = document.getElementById('cs-screen');
        const comp = scr.querySelector('.cs-composer');
        // 新しい問題・直す時は、右から入る画面で書く（上に問題、下からキーボード）。一覧の下には「新しい問題」のボタンだけ
        if (this.editIdx !== null && this.editIdx >= qs.length) this.editIdx = null;
        const inList = !!this.pageOpen;
        const page = scr.querySelector('.cs-epage');
        if (page.classList.contains('open') !== inList) {
            page.classList.toggle('open', inList);
            page.setAttribute('aria-hidden', inList ? 'false' : 'true');
            page.inert = !inList; // 閉じている間は押せない・入れない
            document.body.classList.toggle('cs-editing', inList);
        }
        box.innerHTML = '';
        const lo = this.listType();
        if (!qs.length) {
            // 空のセット: 真ん中に「問題はまだありません」だけ。まとめて貼り付けは下の帯
            box.insertAdjacentHTML('afterbegin', '<div class="cs-none">まだ問題がありません</div>');
            if (window.App.SetSend) window.App.SetSend.decorate(box);
            return;
        }
        const tpl = document.createElement('template');
        const check = window.App.QuizCheck;
        tpl.innerHTML = qs.map((q, i) => {
            if (lo) return this.cardHtml(q, i, check ? check.missing(q) : []);
            const ans = Array.isArray(q.correct) ? q.correct : (q.correct ? [q.correct] : []);
            return `<div class="cs-card${i === this.editIdx ? ' on' : ''}${ans.length ? '' : ' bad'}" data-i="${i}">
                <div class="cs-card-in">
                    <b class="cs-cno">Q${i + 1}</b>
                    <div class="cs-cbody">
                        ${q.title ? `<span class="cs-ctitle">${this.esc(q.title)}</span>` : ''}
                        <p class="cs-cq">${this.esc(q.q)}</p>
                        <div class="cs-ctags">${ans.length ? this.capTags(ans.map((a, k) => `<span class="cs-tag${k ? ' alt' : ''}">${this.esc(a)}</span>`)) : '<span class="cs-tag none">正解なし</span>'}${q.commentary ? '<span class="cs-has">解説</span>' : ''}</div>
                    </div>
                </div>
                <button type="button" class="cs-del">削除</button>
            </div>`;
        }).join('');
        const cards = [...tpl.content.children];
        cards.forEach(c => box.appendChild(c));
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
                delay: 350, delayOnTouchOnly: true, animation: 150, draggable: '.cs-card', disabled: inList,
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
        if (window.App.SetSend) window.App.SetSend.decorate(box);
    },

    // 択一・並べ替え・多答・連想のカード: 金の札 = 正解（並べ替えは正しい順）、枠だけの札 = ほかの選択肢・ヒント
    // 問題の札（PCの問題一覧でも使う）: [{ s: 文字, on: 正解なら true }]
    tagsOf: function (q) {
        const arr = (v) => Array.isArray(v) ? v : (v === undefined || v === null || v === '' ? [] : (typeof v === 'object' ? Object.values(v) : [v]));
        const t = q.type || '';
        if (/^(choice|sort|assoc|multi)/.test(t)) return this.listTags(q);
        return arr(q.correct).map((a, k) => ({ s: a, on: !k }));
    },

    listTags: function (q) {
        const arr = (v) => Array.isArray(v) ? v : (v === undefined || v === null || v === '' ? [] : (typeof v === 'object' ? Object.values(v) : [v]));
        const c = arr(q.c).map(x => (x && typeof x === 'object') ? (x.text ?? x.t ?? '') : x);
        const t = q.type || '';
        let tags = [];
        if (t === 'choice') {
            const ok = new Set(arr(q.correct).map(Number));
            tags = c.map((x, k) => ({ s: x, on: ok.has(k) }));
        } else if (t === 'sort') {
            const order = typeof q.correct === 'string' ? q.correct.split('') : [];
            tags = (order.length === c.length ? order.map(ch => c[ch.charCodeAt(0) - 65]) : c).map((x, k) => ({ s: x, n: k + 1, on: true }));
        } else if (t === 'numgame') {
            // 数字予想: 目標（金）と、項目と数（枠だけ）
            const u = q.unit || '';
            tags = (q.target !== undefined && q.target !== '' ? [{ s: `目標 ${q.target}${u}`, on: true }] : [])
                .concat(arr(q.items).map(it => ({ s: `${(it && it.name) || ''} ${(it && it.value !== undefined) ? it.value + u : ''}`.trim(), on: false })));
        } else if (t.startsWith('assoc')) {
            tags = arr(q.correct).map(x => ({ s: x, on: true })).concat(c.map(x => ({ s: x, on: false })));
        } else {
            tags = c.map(x => ({ s: x, on: true }));
        }
        return tags;
    },

    // カードの札は4つまで。残りは「+数」（PCの一覧と同じ — 48個の答えが全部並び読めなかった 2026-12-26 持ち主）
    capTags: function (html, max = 4) {
        return html.slice(0, max).join('') + (html.length > max ? `<span class="cs-has">+${html.length - max}</span>` : '');
    },
    cardHtml: function (q, i, missing) {
        const tags = this.listTags(q);
        const tagHtml = missing.length ? `<span class="cs-tag none">未完成：${this.esc(missing.join('・'))}</span>`
            : this.capTags(tags.filter(x => String(x.s ?? '').trim()).map(x => `<span class="cs-tag${x.on ? '' : ' alt'}">${x.n ? `<i class="cs-tn">${x.n}</i>` : ''}${this.esc(x.s)}</span>`));
        return `<div class="cs-card${missing.length ? ' bad' : ''}" data-i="${i}">
            <div class="cs-card-in">
                <b class="cs-cno">Q${i + 1}</b>
                <div class="cs-cbody">
                    ${q.title ? `<span class="cs-ctitle">${this.esc(q.title)}</span>` : ''}
                    <p class="cs-cq">${this.esc(q.q || '')}</p>
                    <div class="cs-ctags">${tagHtml}</div>
                </div>
            </div>
            <button type="button" class="cs-del">削除</button>
        </div>`;
    },

    // 左にずらすと「削除」が出る
    swipe: function (card) {
        const inner = card.querySelector('.cs-card-in');
        let x0 = null, y0 = 0, dx = 0, lock = null;
        inner.addEventListener('touchstart', (e) => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; lock = null; }, { passive: true });
        inner.addEventListener('touchmove', (e) => {
            if (x0 === null || (window.App.SetSend && window.App.SetSend.picking)) return; // 選んでいる間は削除を出さない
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
        const at = this.C() && this.C().insertAt;
        const n = this.editIdx !== null ? this.editIdx + 1 : (typeof at === 'number' ? at + 1 : this.qs().length + 1);
        el.querySelector('.cs-no').textContent = `Q${n}`;
        el.querySelector('.cs-ins')?.classList.toggle('hidden', this.editIdx === null); // 新しい問題には出さない
        el.querySelector('.cs-mode').textContent = this.editIdx === null ? '' : 'を直す';
        el.querySelector('.cs-cancel').classList.toggle('hidden', this.editIdx === null);
        el.querySelector('.cs-eno').textContent = `Q${n}`;
        el.querySelectorAll('.cs-mv').forEach(b => {
            const to = this.editIdx === null ? -1 : this.editIdx + (+b.dataset.d);
            b.classList.toggle('hidden', this.editIdx === null); // 新しい問題には、上へ・下へは無い
            b.disabled = to < 0 || to >= this.qs().length;
        });
        el.querySelector('.cs-next').textContent = this.editIdx === null ? '追加して次へ' : '完了'; // PCと同じ呼び名
        const tc = el.querySelector('.cs-titlechip');
        tc.classList.toggle('hidden', !this._title);
        tc.innerHTML = this._title ? `<span>見出し ${this.esc(this._title)}</span>` : '';
        tc.onclick = () => this.openSheet();
        const pl = el.querySelector('.cs-plus');
        if (pl) pl.textContent = this._title ? '見出しを直す' : '＋ 見出し';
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
    // 入力前の薄い文字: 欄の名前だけ。見本の例は出さない（ほかの形式とそろえた。2026-12-12）
    placeholders: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        el.querySelector('.cs-q').placeholder = '問題文';
        el.querySelector('.cs-a').placeholder = '';
    },
    // キーボードが出た時、直している問題（なければ最後の問題）が見えるように
    scrollCardsToFocus: function () {
        const box = document.querySelector('#cs-screen .cs-cards');
        if (!box) return;
        if (this.pageOpen) return; // 書く画面では、問題は上に出ている
        const on = box.querySelector('.cs-card.on');
        if (on) on.scrollIntoView({ block: 'nearest' }); else box.scrollTop = box.scrollHeight;
    },
    fitPad: function () {
        const bar = document.querySelector('#cs-screen .cs-newbar');
        const pad = document.querySelector('#cs-screen .cs-pad');
        const h = bar ? bar.offsetHeight : 0;
        const fab = bar && bar.querySelector('.cs-dialbtn'); // 閉じている時に見えるのは丸いボタンだけ
        if (pad) pad.style.height = (h + 24 + (fab ? fab.offsetHeight + 14 : 0)) + 'px';
        document.documentElement.style.setProperty('--cs-comp-h', h + 'px');
    },
    autoGrow: function () {
        const t = document.querySelector('#cs-screen .cs-q');
        if (!t) return;
        t.style.height = 'auto';
        t.style.height = Math.min(t.scrollHeight, this.editIdx === null ? 140 : 320) + 'px';
        const a = document.querySelector('#cs-screen .cs-a');
        if (a && a.offsetParent) { a.style.height = 'auto'; a.style.height = Math.min(a.scrollHeight, 200) + 'px'; }
        // 解説も折り返して全文見えるように（前は1行の欄で横に切れていた 2026-12-28 持ち主）
        const n = document.querySelector('#cs-screen .cs-n');
        if (n && n.offsetParent) { n.style.height = 'auto'; n.style.height = n.scrollHeight + 'px'; }
        this.fitPad();
    },

    // ---------------------------------------------------------
    // 書く・直す
    // ---------------------------------------------------------
    fill: function (q) {
        const el = document.getElementById('cs-screen');
        const ans = q ? (Array.isArray(q.correct) ? q.correct : (q.correct ? [q.correct] : [])) : [];
        el.querySelector('.cs-q').value = q ? q.q || '' : '';
        el.querySelector('.cs-a').value = ans.join('、');
        this.setNearAns(ans[0]);
        this._alts = [];
        this._title = q && q.title || '';
        this._note = q && q.commentary || '';
        this._img = q && q.image || null;
        this.renderQImg();
        el.querySelector('.cs-n').value = this._note;
        this._noteOpen = false;
        this.syncNote();
        this.renderAlts();
        // Wiki検索の書き方 — 正解の記事
        this._wiki = q && q.wiki ? JSON.parse(JSON.stringify(q.wiki)) : null;
        this.renderWiki();
        this.renderComposerHead();
        this.autoGrow();
    },

    // 正解の記事（ルールの書き方が「Wiki検索」の時だけ）— 欄は host_creator.js buildWikiBox
    renderWiki: function () {
        const el = document.getElementById('cs-screen');
        const slot = el && el.querySelector('.cs-wiki');
        if (!slot) return;
        slot.innerHTML = '';
        const C = this.C();
        const ans = el.querySelector('.cs-a');
        if (!C || !C.wikiOn || !C.wikiOn()) { if (ans && ans._wsAtt) { ans._wsAtt.destroy(); ans._wsAtt = null; } return; }
        if (!this._wiki) this._wiki = { ids: [], titles: [], desc: false, dab: true };
        slot.appendChild(C.buildWikiBox(this._wiki, ans));
    },

    // 数字予想（一斉に近い数）のセットか
    nearOn: function () { return !!(window.App.Data.currentConfig || {}).nearPin; },
    // 正解の文字から「数字／日付」と欄の中身を決める。新しい問題は前の問題の切り替え・単位を引き継ぐ
    setNearAns: function (a) {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const RE = window.App.RuleEngine;
        const s = String(a || '').trim();
        const dt = s && RE && RE.nearDate ? RE.nearDate(s) : null;
        this._date = dt ? { m: dt.m, d: dt.d } : null;
        if (!this.nearOn()) { this.syncKind(); return; }
        if (dt) this._nk = 'date';
        else if (s) this._nk = 'num';
        else this._nk = this._nkLast || 'num';
        const unit = el.querySelector('.cs-unit');
        if (!dt && s) {
            const m = s.normalize('NFKC').match(/^(-?[\d,]*(?:\.\d+)?)\s*(.*)$/);
            el.querySelector('.cs-a').value = m && m[1] ? m[1] : s;
            unit.value = m && m[1] ? m[2].trim() : '';
        } else {
            if (dt) el.querySelector('.cs-a').value = '';
            unit.value = s ? '' : (this._unitLast || '');
        }
        this.syncKind();
    },
    // 日付にしたら、配点を「差で点」に（2026-12-29 持ち主。PCの作る画面も使う）
    autoDiff: function () {
        const c = window.App.Data.currentConfig;
        if (!c || !c.nearPin || c.scoreType === 'diff') return;
        c.scoreType = 'diff';
        // PCは横にルールが出ているので描き直す
        const C = window.App.Creator;
        if (C && C.renderRulesSection) { try { C.renderRulesSection(); } catch (e) { /* noop */ } }
        if (window.App.Ui && window.App.Ui.showToast) window.App.Ui.showToast('配点を「差で点」にしました');
    },
    // 切り替えに合わせて欄を出し分ける
    syncKind: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const near = this.nearOn(), date = near && this._nk === 'date';
        el.querySelector('.cs-nkind').classList.toggle('hidden', !near);
        el.querySelectorAll('.cs-nkind button').forEach(b => { const on = b.dataset.k === (date ? 'date' : 'num'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
        const a = el.querySelector('.cs-a');
        a.classList.toggle('hidden', date);
        if (near && !date) a.setAttribute('inputmode', 'decimal'); else a.removeAttribute('inputmode');
        el.querySelector('.cs-unit').classList.toggle('hidden', !near || date);
        el.querySelector('.cs-date').classList.toggle('hidden', !date);
        const v = el.querySelector('.cs-date-v');
        v.textContent = this._date ? `${this._date.m}月${this._date.d}日` : '日付を選ぶ';
        v.classList.toggle('is-empty', !this._date);
        const di = el.querySelector('.cs-date-in');
        const y = new Date().getFullYear(), p2 = (n) => String(n).padStart(2, '0');
        di.value = this._date ? `${y}-${p2(this._date.m)}-${p2(this._date.d)}` : '';
    },
    // カレンダーを開く（iPhone は欄を押すと開く。開けるブラウザは showPicker で）
    openDate: function () {
        const di = document.querySelector('#cs-screen .cs-date-in');
        if (!di) return;
        try { if (di.showPicker) di.showPicker(); else di.focus(); } catch (e) { di.focus(); }
    },

    // 問題文の横の「…」— 問題の画像・見出し
    qMenu: function () {
        window.App.QuestionImage.menu({
            img: this._img,
            setImg: (url) => { this._img = url || null; this.renderQImg(); },
            title: { on: !!this._title, run: () => this.openSheet() }
        });
    },
    renderQImg: function () {
        const box = document.querySelector('#cs-screen .cs-qimg');
        if (!box) return;
        box.classList.toggle('hidden', !this._img);
        box.innerHTML = this._img ? `<img src="${this._img}" alt="">` : '';
        const im = box.querySelector('img');
        if (im) im.onclick = () => this.qMenu();
    },

    // 解説の欄を出すか「＋ 解説を追加」を出すか
    syncNote: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const inp = el.querySelector('.cs-n');
        const show = !!(inp && (inp.value.trim() || this._noteOpen || document.activeElement === inp));
        el.querySelector('.cs-nrow')?.classList.toggle('hidden', !show);
        el.querySelector('.cs-note-add')?.classList.toggle('hidden', show);
        if (show) this.autoGrow();
    },

    // 「問題作成」で開いた時はキーボードを出さない（ほかの形式とそろえた。問題文を押してから書く）
    startNew: function () {
        this.editIdx = null;
        this.fill(null);
        this.renderCards();
    },

    startEdit: function (i) {
        if (this.listType()) return this.M().slideTo(i);
        if (!this.pageOpen) this._listY = window.scrollY; // 戻った時に、一覧を同じ所から見せる
        if (this.editIdx === null) { // 書きかけの新しい問題（正解がまだ）は、直し終わったら書く欄に戻す
            const v = this.read();
            this._newDraft = ((v.q || v.img) && v.ans.length) ? null : v;
        }
        this.commitDraftSilently();
        this.editIdx = i;
        this.pageOpen = true;
        this.fill(this.qs()[i]);
        document.activeElement && document.activeElement.blur && document.activeElement.blur();
        this.renderCards();
        this.fitPad();
        this.autoGrow();
        const b = document.querySelector('#cs-screen .cs-ebody'); if (b) b.scrollTop = 0;
    },

    // やめる: 直すのをやめて一覧へ（キーボードを閉じる）
    // 新しい問題: 右から書く画面を出す（キーボードは出さない。ほかの形式とそろえる）
    openNew: function () {
        if (this.listType()) return this.M().slideTo(null);
        if (!this.pageOpen) this._listY = window.scrollY;
        if (this.C()) this.C().insertAt = null; // 「問題作成」は最後に足す
        this._ins = false;
        this.editIdx = null;
        this.pageOpen = true;
        this.renderComposerHead();
        this.renderCards();
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        const b = document.querySelector('#cs-screen .cs-ebody'); if (b) b.scrollTop = 0;
    },
    // ‹ : 一覧へ。新しい問題は、正解まで書いてあれば入れる（書きかけは次に開いた時に残っている）
    closePage: function () {
        if (this.editIdx !== null) return this.stopEdit();
        document.activeElement && document.activeElement.blur && document.activeElement.blur();
        const before = this.qs().length;
        const C = this.C();
        this.commitDraftSilently();
        this.pageOpen = false;
        const added = this.qs().length > before;
        const at = added && typeof C.lastAddedIndex === 'number' ? C.lastAddedIndex : this.qs().length - 1;
        // 途中に足していた時は、ここで終わり（次の「問題作成」は最後に足す）。開く前の書きかけを戻す
        if (this._ins) { this._ins = false; C.insertAt = null; this.restoreNewDraft(); }
        this.renderCards();
        this.renderComposerHead();
        if (added) this.flyIn(at, true);
        this.backToListPos(added ? at : null);
    },

    stopEdit: function () {
        const i = this.editIdx;
        this.editIdx = null;
        this.pageOpen = false;
        this.restoreNewDraft();
        this.renderCards();
        this.fitPad();
        document.activeElement && document.activeElement.blur && document.activeElement.blur();
        this.backToListPos(i);
    },
    // 書く画面 → 一覧: 開く前に見ていた所に戻し、直していた問題（上へ・下へで動かした時は動かした先）が見える所に
    //   キーボードが出ている間は一覧が画面に固定されて、ページの位置が一番上に戻ってしまう（body.cs-kb）。
    //   キーボードが閉じて元の形に戻ってから、もう一度合わせる（2026-12-28 持ち主「押したら上まで行かされる」）
    backToListPos: function (i) {
        const y = this._listY;
        const go = () => {
            if (this.pageOpen || document.body.classList.contains('cs-kb')) return;
            if (typeof y === 'number') window.scrollTo(0, y);
            const card = (i === null || i === undefined) ? null : document.querySelector(`#cs-screen .cs-card[data-i="${i}"]`);
            if (card) card.scrollIntoView({ block: 'nearest' });
        };
        const kb = document.body.classList.contains('cs-kb');
        go();
        clearTimeout(this._posT1); clearTimeout(this._posT2);
        if (kb) { this._posT1 = setTimeout(go, 120); this._posT2 = setTimeout(go, 400); }
    },
    restoreNewDraft: function () {
        const d = this._newDraft; this._newDraft = null;
        this.fill(null);
        if (d && (d.q || d.ans.length || d.img)) {
            const el = document.getElementById('cs-screen');
            this._img = d.img || null; this.renderQImg();
            el.querySelector('.cs-q').value = d.q;
            el.querySelector('.cs-a').value = d.ans.join('、');
            this.setNearAns(d.ans[0]);
            this._alts = []; this.renderAlts(); this.autoGrow();
        }
    },

    // ＋: 開いている問題を直し終えて、そのすぐ後ろに新しい問題を書く（続けて書くと、その場所に続けて入る）
    insertAfter: function () {
        const i = this.editIdx;
        if (i === null) return;
        const el = document.getElementById('cs-screen');
        const v = this.read();
        if (!v.q && !v.img) { el.querySelector('.cs-q').focus(); this.shake(el.querySelector('.cs-q')); return; }
        if (!v.ans.length) { el.querySelector('.cs-a').focus(); this.shake(el.querySelector('.cs-a')); return; }
        if (!this.commit(v)) return;
        const C = this.C();
        this.editIdx = null;
        this._ins = true;
        C.insertAt = i + 1;
        this.fill(null);
        this.renderCards();
        this.renderComposerHead();
        this.fitPad();
        const b = el.querySelector('.cs-ebody'); if (b) b.scrollTop = 0;
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
    },

    // 上へ・下へ: 直している問題を1つずらす（書く欄はそのまま、前後のカードを入れ替える）
    move: function (d) {
        const qs = this.qs(), i = this.editIdx, j = i === null ? -1 : i + d;
        if (i === null || j < 0 || j >= qs.length) return;
        const C = this.C();
        if (C.editingIndex !== null && C.editingIndex !== undefined) this.quiet(() => C.resetForm());
        [qs[i], qs[j]] = [qs[j], qs[i]];
        this.editIdx = j;
        this.renderCards();
        this.renderComposerHead();
        C.renderList && C.renderList();
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
    },

    read: function () {
        const el = document.getElementById('cs-screen');
        this.readAlts();
        const q = el.querySelector('.cs-q').value.trim();
        // 正解は1つの文のまま（「、」で別解に分けるのはやめた 2026-12-19）。ニアピンは数なので「3,776」の桁区切りを外す
        const near = !!(window.App.Data.currentConfig || {}).nearPin;
        const raw0 = el.querySelector('.cs-a').value.trim();
        let raw = near ? raw0.replace(/(\d)[,，](?=\d{3}(?!\d))/g, '$1') : raw0;
        // 数字予想: 日付はカレンダーで選んだ月日、数は数＋単位
        if (near && this._nk === 'date') raw = this._date ? `${this._date.m}月${this._date.d}日` : '';
        else if (near && raw) raw += el.querySelector('.cs-unit').value.trim();
        const ans = [raw].concat(this._alts).map(s => s.trim()).filter(Boolean);
        this._note = el.querySelector('.cs-n').value.trim();
        return { q, ans, img: this._img || null };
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
        if (window.App.QuestionImage) window.App.QuestionImage.current = this._img || null;
        C.qReveal = Object.assign({}, C.qReveal || {}, { commentary: this._note || null });
        C._wiki = this._wiki ? JSON.parse(JSON.stringify(this._wiki)) : null;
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
        if (!v.q && !v.img) { el.querySelector('.cs-q').focus(); this.shake(el.querySelector('.cs-q')); return; } // 画像だけの問題もよい
        if (!v.ans.length) {
            if (this.nearOn() && this._nk === 'date') { this.shake(el.querySelector('.cs-date')); return; }
            el.querySelector('.cs-a').focus(); this.shake(el.querySelector('.cs-a')); return;
        }
        const ok = this.commit(v);
        if (!ok) return;
        const C = this.C();
        const added = this.editIdx === null ? (typeof C.lastAddedIndex === 'number' ? C.lastAddedIndex : this.qs().length - 1) : this.editIdx;
        const wasNew = this.editIdx === null;
        this.editIdx = null;
        if (wasNew) this.fill(null); else { this.restoreNewDraft(); this.pageOpen = false; }
        this.renderCards();
        this.fitPad();
        this.flyIn(added, wasNew);
        // 新しい問題は続けて次を書く。直した時は一覧に戻る（キーボードを閉じる）
        if (wasNew) { el.querySelector('.cs-q').focus(); this.renderComposerHead(); }
        else { document.activeElement && document.activeElement.blur && document.activeElement.blur(); this.backToListPos(added); }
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
        if (!v.q && !v.img) return;
        if (this.editIdx === null && !v.ans.length) return; // 正解がまだの新しい問題は、書く欄に残したまま
        if (this.commit(v)) {
            const wasEdit = this.editIdx !== null;
            this.editIdx = null;
            if (wasEdit) { this.pageOpen = false; this.restoreNewDraft(); } else this.fill(null);
            this.renderCards();
            this.renderComposerHead();
        }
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

    // ---------------------------------------------------------
    // 入力画面: 問題文・行（ヒント・選択肢・項目・正解）・正解の欄を押すと、押した所だけ上に浮き上がって、そこで書ける
    //   その場で書くとキーボードで画面が上へずれて見づらかった（2026-12-25 持ち主。連想から始め、択一・多答・並べ替え・順位予想にも）
    //   値は入力画面の欄と行き来する（新しい問題もそのまま）。行の画像も同じ行（row._img）に持つ
    //   正解の印・順番の札は入力画面で押す（行は消した行だけ消すので、印は元の行に付いたまま）
    // ---------------------------------------------------------
    POP: {
        assoc: { name: 'ヒント', no: 'num', del: '.btn-remove-assoc' },
        choice: { name: '選択肢', no: 'abc', del: '.btn-remove-choice', add: '#choice-add-btn' },
        multi: { name: '正解', no: 'num', del: '.btn-remove-multi', add: '#multi-add-btn' },
        sort: { name: '項目', no: 'abc', del: '.btn-remove-sort', add: '#sort-add-btn' },
    },
    popKind: function () {
        const view = document.getElementById('creator-view');
        const II = window.App.ItemImage;
        if (!view || !view.classList.contains('cm-edit') || view.classList.contains('hidden') || !II || !this.M() || !this.M().isMobile()) return null;
        const C = this.C();
        const k = II.kind(C && C.currentType);
        if (!k || !this.POP[k]) return null;
        // まるばつ（○×の2つは決まった字）・パネル指名は今まで通りその場で
        if (k === 'choice' && C.oxMode) return null;
        if (k === 'multi' && window.App.PanelBoard && window.App.PanelBoard.active) return null;
        return k;
    },
    // ゲーム形式（パネルの陣取り・ジャンル、カードのドボン・カウントアップ）: マスを押すと、その1枚の中身だけ浮かせる（popItem）
    gameOn: function () {
        const view = document.getElementById('creator-view');
        if (!view || !view.classList.contains('cm-edit') || view.classList.contains('hidden') || !this.M() || !this.M().isMobile()) return false;
        return !!((window.App.PanelBoard && window.App.PanelBoard.active) || document.getElementById('cg-wrap'));
    },
    popOn: function () { return !!this.popKind() || this.gameOn(); },
    // 1枚の欄（行の種類ごと）。title は浮いた表の見出し
    ITEM: {
        '.pb-row': { name: 'パネル', fields: [['.pb-label', '見出し'], ['.pb-pq', '問題'], ['.pb-answer', '正解'], ['.pb-pts', '点']], no: (r) => r.querySelector('.pb-no')?.textContent },
        '.pbq-item': { name: 'パネル', fields: [['.pbq-q', '問題'], ['.pbq-a', '答え'], ['.pbq-pts', '点']], no: (r) => { const g = r.closest('.pbq-genre'); return `${(g?.querySelector('.pbq-gname')?.value || '').trim()} ${[...r.parentElement.querySelectorAll('.pbq-item')].indexOf(r) + 1}`.trim(); } },
        '.ng-row': { name: 'カード', fields: [['.ng-name', '項目名'], ['.ng-value', '数']], no: (r) => r.querySelector('.ng-no')?.textContent },
        card: { name: 'カード', fields: [['.choice-text-input', 'カード'], ['.choice-correct-chk', 'ドボン']], no: (r) => r.querySelector('.choice-label-text')?.textContent },
    },
    itemSpec: function (row) {
        if (!row) return null;
        if (row.matches('.choice-row')) return document.getElementById('cg-wrap') ? this.ITEM.card : null;
        const k = ['.pb-row', '.pbq-item', '.ng-row'].find(x => row.matches(x));
        return k ? this.ITEM[k] : null;
    },
    popWire: function () {
        if (this._popWired) return;
        this._popWired = true;
        // 入力画面は書けそうに見せない（#creator-view.cs-pop-on — style_app.css）。問題文・行・正解のどこを押しても浮かせる
        //   問題文の画像・行の画像（縮小画像）・正解の印・順番の札・解説のボタンは今まで通り
        const SEL = '#creator-view #creator-monitor-q-area, #creator-view :is(.assoc-row, .choice-row, .multi-row, .sort-row), #creator-view #creator-assoc-answer';
        const SKIP = '.qimg-pick, .cimg-btn, .cm-qmore, #cm-note-add-btn, #cm-note-row, .choice-mark-box, .choice-correct-chk, .sort-rank-box';
        // 書けそうに見せない印は、入力画面が開いた時・形式やまるばつが変わった時に付け直す
        const view = document.getElementById('creator-view');
        const mark = () => {
            const on = this.popOn();
            if (view.classList.contains('cs-pop-on') !== on) view.classList.toggle('cs-pop-on', on);
            // ゲーム形式は盤の下の1枚の欄を出さない（浮いた表で書く）— 盤が先に描かれた時の分もここで隠す
            if (on && this.gameOn()) view.querySelectorAll(':is(.pb-row, .pbq-item, .ng-row, .choice-row).pbg-sel').forEach(r => { if (r.style.display !== 'none') r.style.setProperty('display', 'none', 'important'); });
        };
        if (view) {
            new MutationObserver(mark).observe(view, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
            window.addEventListener('resize', mark);
            mark();
        }
        const GAME = '#creator-view :is(.pb-row, .pbq-item, .ng-row)';
        const GSKIP = 'button, .cimg-btn, .pb-del, .pbq-del, .ng-del, .row-more, .row-del, .choice-mark-box, .choice-correct-chk';
        const target = (e) => {
            if (!e.target.closest || !this.popOn()) return null;
            // ゲーム形式の1枚の行（カードのドボンは選択肢の行）
            const g = e.target.closest(GAME) || (document.getElementById('cg-wrap') && e.target.closest('#creator-view .choice-row'));
            if (g) return e.target.closest(GSKIP) ? null : g;
            const el = e.target.closest(SEL);
            return el && !e.target.closest(SKIP) && this.popKind() ? el : null;
        };
        const open = (el) => { if (el.matches('#creator-monitor-q-area, .assoc-row, .multi-row, .sort-row, #creator-assoc-answer') || (el.matches('.choice-row') && !document.getElementById('cg-wrap'))) this.popEdit(focusOf(el)); else this.popItem(el, this._popHit); };
        // 押した時だけ浮かせる（画面を開いた時に問題文へ自動で入る分では浮かせない — カードで開いてすぐ浮いていた）
        let touchAt = 0;
        document.addEventListener('pointerdown', () => { touchAt = Date.now(); }, true);
        document.addEventListener('keydown', (e) => { if (e.key === 'Tab') touchAt = Date.now(); }, true);
        // マスを押したら、選んだ1枚を浮かせる（マスの選び方・足し方は今まで通り — panel_board.js / card_grid.js）
        document.addEventListener('click', (e) => {
            const cell = e.target.closest && e.target.closest('#creator-view .pbg-grid .pbg-cell:is([data-k], [data-i])');
            if (!cell || !this.gameOn() || document.getElementById('cs-pop')) return;
            setTimeout(() => {
                const row = document.querySelector('#creator-view :is(.pb-row, .pbq-item, .ng-row, .choice-row).pbg-sel');
                if (row && this.itemSpec(row)) this.popItem(row);
            }, 0);
        }, true); // マスは押すと描き直されるので、先に拾う
        const focusOf = (el) => el.id === 'creator-monitor-q-area' ? { kind: 'q' } : el.id === 'creator-assoc-answer' ? { kind: 'ans' }
            : { kind: 'hint', k: [...el.parentElement.children].filter(x => x.matches(SEL)).indexOf(el) };
        let t0 = null;
        // 指で押した時はその欄にキーボードを出さず（画面がずれない）、浮いた表を出す。スクロールの指は見逃す
        document.addEventListener('touchstart', (e) => {
            const el = target(e); t0 = el ? { el, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
            this._popHit = el ? e.target : null; // 押した欄（1枚の中のどれか）
        }, { passive: true, capture: true });
        document.addEventListener('touchend', (e) => {
            if (!t0) return;
            const tc = e.changedTouches[0], el = t0.el;
            const moved = Math.abs(tc.clientX - t0.x) > 10 || Math.abs(tc.clientY - t0.y) > 10;
            t0 = null;
            if (moved || target(e) !== el) return;
            e.preventDefault();
            open(el);
        }, { passive: false, capture: true });
        document.addEventListener('mousedown', (e) => {
            const el = target(e);
            if (!el) return;
            e.preventDefault();
            this._popHit = e.target;
            open(el);
        }, true);
        document.addEventListener('focusin', (e) => {
            const el = target(e);
            if (!el || document.getElementById('cs-pop')) return;
            e.target.blur();
            this._popHit = e.target;
            if (Date.now() - touchAt < 800) open(el);
        }, true);
    },
    popEdit: function (focus) {
        if (document.getElementById('cs-pop')) return;
        const C = this.C();
        const II = window.App.ItemImage;
        const canImg = !!(II && II.supports && II.supports());
        const I = (n) => window.App.Icons ? window.App.Icons.svg(n) : '';
        const K = this.popKind();
        // ゲーム形式は問題文だけ（1枚の中身は popItem）
        if (!K && !(this.gameOn() && focus && focus.kind === 'q')) return;
        const P = K ? this.POP[K] : { name: '', no: 'num' };
        const [ROW, INP] = K ? II.ROWS[K] : ['.cs-none', '.cs-none'];
        const isAssoc = K === 'assoc';
        const qEl = document.getElementById('question-text');
        const aEl = document.getElementById('creator-assoc-answer');
        const list = document.getElementById('creator-choices-list');
        if (!qEl || !list || (isAssoc && !aEl)) return;
        const formRows = () => [...list.querySelectorAll(ROW)];
        const qPh = isAssoc ? window.App.ASSOC_Q : (qEl.getAttribute('placeholder') || '');
        const qText = isAssoc && qEl.value === window.App.ASSOC_Q ? '' : qEl.value;
        // 行は元の行（src）を覚えておく — 途中の行を消しても、正解の印・順番は元の行に付いたまま
        const hints = formRows().map(r => ({ t: (r.querySelector(INP) || {}).value || '', img: r._img || null, src: r }));
        // 押した所（問題文・行・正解）だけを浮かせる（2026-12-25 持ち主: 分けて）
        const sec = focus && ((focus.kind === 'ans' && isAssoc) || focus.kind === 'hint') ? focus.kind : 'q';
        const qs = this.qs();
        const no = `Q${C.editingIndex === null || C.editingIndex === undefined ? qs.length + 1 : C.editingIndex + 1}`;
        const ov = document.createElement('div');
        ov.id = 'cs-pop';
        ov.innerHTML = `
            <div class="csp-card" role="dialog" aria-modal="true" aria-label="${no}">
                <div class="csp-head"><b>${no}</b><span class="csp-sec">${sec === 'q' ? '問題文' : sec === 'ans' ? '正解' : P.name}</span><button type="button" class="csp-done">完了</button></div>
                <div class="csp-body">
                    <div class="csp-qrow"><textarea class="csp-q" rows="2" enterkeyhint="next" placeholder="${this.esc(qPh)}">${this.esc(qText)}</textarea>${document.querySelector('#creator-monitor-q-area .qimg-pick') ? `<button type="button" class="csp-qimg" aria-label="問題の画像">${I('image')}</button>` : ''}</div>
                    <div class="csp-hints"></div>
                    <button type="button" class="csp-add">＋ ${P.name}</button>
                    ${isAssoc ? `<label class="csp-ans"><textarea rows="1" enterkeyhint="done">${this.esc(aEl.value)}</textarea></label>` : ''}
                </div>
            </div>`;
        // 2列以上の並べ方なら、どの枠を書いているかの小さな盤（item_grid.js と同じ縦×横）
        if (sec === 'hint') {
            const d = (window.App.Data && window.App.Data.currentDesign) || {};
            const gc = parseInt(d.gridRows) > 0 && parseInt(d.gridCols) > 0 ? parseInt(d.gridCols) : 0;
            const map = this.miniMap(hints.length, gc, focus && focus.k >= 0 ? focus.k : 0, (k) => (P.no === 'abc' ? String.fromCharCode(65 + k) : k + 1));
            if (map) ov.querySelector('.csp-head').insertAdjacentHTML('afterend', map);
        }
        if (sec !== 'q') ov.querySelector('.csp-qrow').remove();
        if (sec !== 'hint') { ov.querySelector('.csp-hints').remove(); ov.querySelector('.csp-add').remove(); }
        if (sec !== 'ans') ov.querySelector('.csp-ans')?.remove();
        const box = ov.querySelector('.csp-hints') || document.createElement('div');
        box.addEventListener('focusin', (e) => { const r = e.target.closest && e.target.closest('.csp-row'); if (r) this.markMap(ov, [...box.querySelectorAll('.csp-row')].indexOf(r)); });
        ov.querySelectorAll('.csp-map i[data-i]').forEach(m => { m.onclick = () => { const r = box.querySelectorAll('.csp-row')[Number(m.dataset.i)]; const ta = r && r.querySelector('textarea'); if (ta) { ta.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); } }; });
        // 長いヒントも全部見えるように、欄の高さを中身に合わせる
        const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + ta.offsetHeight - ta.clientHeight) + 'px'; }; // 枠の太さも足す（足りないと右にスクロールの帯が出た）
        // iPhone の日本語の確定の Enter は isComposing が false・keyCode 229 で届く（確定しただけで次の欄へ移っていた 2026-12-26）
        const ime = (e) => e.isComposing || e.keyCode === 229;
        const number = () => box.querySelectorAll('.csp-no').forEach((n, k) => { n.textContent = P.no === 'abc' ? String.fromCharCode(65 + k) : k + 1; });
        // 連想: 番号をつかんで上下に動かし、ヒントの順番を入れ替える（PCの入力画面と同じ持ち方 — 2026-12-26 持ち主「ヒント順番変えられるように」）
        //   画像（r._img）も行と一緒に動く。完了で入力画面の行も同じ順に並べ直す（commitHints）
        const drag = (r) => {
            const h = r.querySelector('.csp-no');
            h.classList.add('csp-grip');
            h.addEventListener('pointerdown', (e) => {
                if (e.button > 0) return;
                e.preventDefault(); // 書いている欄からキーボードを外さない
                r.classList.add('csp-drag');
                const move = (ev) => {
                    const rows = [...box.querySelectorAll('.csp-row')].filter(x => x !== r);
                    const after = rows.find(x => { const b = x.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
                    if (after) { if (r.nextElementSibling !== after) box.insertBefore(r, after); }
                    else if (rows.length && rows[rows.length - 1].nextElementSibling !== r) rows[rows.length - 1].after(r);
                    number();
                };
                const up = () => {
                    document.removeEventListener('pointermove', move);
                    document.removeEventListener('pointerup', up);
                    document.removeEventListener('pointercancel', up);
                    r.classList.remove('csp-drag');
                    number();
                };
                document.addEventListener('pointermove', move);
                document.addEventListener('pointerup', up);
                document.addEventListener('pointercancel', up);
            });
        };
        const row = (h) => {
            const r = document.createElement('div');
            r.className = 'csp-row';
            r.innerHTML = `<span class="csp-no"></span><textarea rows="1" enterkeyhint="next">${this.esc(h.t)}</textarea>`
                + (canImg ? `<button type="button" class="csp-img" aria-label="画像"></button>` : '')
                + `<button type="button" class="csp-x" aria-label="${P.name}を削除">${I('wrong')}</button>`;
            r._img = h.img;
            r._src = h.src || null;
            const ib = r.querySelector('.csp-img');
            const paint = () => { if (ib) ib.innerHTML = r._img ? `<img src="${r._img}" alt="">` : I('image'); };
            paint();
            if (ib) ib.onclick = async () => {
                if (r._img) {
                    const v = await window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, label: 'やめる', kind: 'cancel' }]);
                    if (v === 'off') { r._img = null; paint(); return; }
                    if (v !== 'swap') return;
                }
                II.pick((url) => { r._img = url; paint(); });
            };
            r.querySelector('.csp-x').onclick = () => { r.remove(); number(); };
            if (isAssoc) drag(r);
            const ta = r.querySelector('textarea');
            ta.oninput = () => grow(ta);
            ta.onkeydown = (e) => {
                if (e.key !== 'Enter' || ime(e)) return;
                e.preventDefault();
                const next = r.nextElementSibling;
                if (next) next.querySelector('textarea').focus(); else close();
            };
            box.appendChild(r);
            return r;
        };
        hints.forEach(row);
        number();
        if (sec === 'hint') ov.querySelector('.csp-add').onclick = () => { const r = row({ t: '', img: null, src: null }); number(); grow(r.querySelector('textarea')); r.querySelector('textarea').focus(); };
        if (sec === 'q') ov.querySelector('.csp-q').onkeydown = (e) => {
            if (e.key !== 'Enter' || ime(e)) return;
            e.preventDefault();
            close();
        };
        if (sec === 'ans') {
            // 長い正解も折り返して全部見せる（1行の欄では切れていた 2026-12-25 確かめ直し C2）。改行は入れず、改行キーで閉じる
            const ta = ov.querySelector('.csp-ans textarea');
            ta.oninput = () => { if (/\n/.test(ta.value)) ta.value = ta.value.replace(/\n/g, ''); grow(ta); };
            ta.onkeydown = (e) => { if (e.key === 'Enter' && !ime(e)) { e.preventDefault(); close(); } };
        }

        // 浮いた表の中身を入力画面の欄に戻す（行の数も合わせる）
        const fire = (el) => el && el.dispatchEvent(new Event('input', { bubbles: true }));
        const commit = () => {
            if (sec === 'hint') commitHints();
            if (sec === 'q') {
                const nq = ov.querySelector('.csp-q').value;
                if (qEl.value !== nq) { qEl.value = nq; fire(qEl); }
            }
            if (sec === 'ans') {
                const na = ov.querySelector('.csp-ans textarea').value.replace(/\n/g, '');
                if (aEl.value !== na) { aEl.value = na; fire(aEl); }
            }
            if (II && II.changed) II.changed();
            if (C.applyDesignToPreview) C.applyDesignToPreview();
        };
        const commitHints = () => {
            const want = [...box.querySelectorAll('.csp-row')].map(r => ({ t: r.querySelector('textarea').value.replace(/\n/g, ' '), img: r._img || null, src: r._src }));
            // 浮いた表で消した行だけを入力画面で消す（入力画面の ✕ と同じ。並びと印は残る）
            const keep = new Set(want.map(w => w.src).filter(Boolean));
            formRows().forEach(x => { if (keep.has(x)) return; const b = x.querySelector(P.del); if (b) b.click(); else x.remove(); });
            // 足した行は入力画面の「＋」で足す（形式ごとの行の作りのまま）
            const adds = want.filter(w => !w.src);
            adds.forEach(w => {
                const before = new Set(formRows());
                if (isAssoc) C.addAssocInput(list, undefined, '');
                else { const ab = document.querySelector('#creator-view ' + P.add); if (ab) ab.click(); }
                w.src = formRows().find(x => !before.has(x)) || null;
            });
            if (adds.length && document.activeElement && document.activeElement.closest && document.activeElement.closest('#creator-view')) document.activeElement.blur();
            want.forEach((w) => {
                const r = w.src;
                if (!r || !r.isConnected) return;
                const inp = r.querySelector(INP);
                if (inp && inp.value !== w.t) { inp.value = w.t; fire(inp); }
                if ((r._img || null) !== w.img) { r._img = w.img; if (II && II.decorateRow) II.decorateRow(r); }
            });
            // 浮いた表で並べ替えたら、入力画面の行も同じ順に（保存は行の並びで文字と画像を集める — item_image.js collect）
            const order = want.map(w => w.src).filter(r => r && r.isConnected);
            const now = formRows();
            if (order.length === now.length && order.some((r, i) => r !== now[i])) {
                const tail = now[now.length - 1].nextSibling;
                order.forEach(r => list.insertBefore(r, tail));
                if (isAssoc) formRows().forEach((r, i) => { const l = r.querySelector('.assoc-label'); if (l) l.textContent = `${i + 1}`; });
                if (C.updateRowSizes) C.updateRowSizes(list);
                fire(order[0].querySelector(INP)); // 下書き・プレビュー・未保存の印は入力と同じ道で
            }
        };
        const vv = window.visualViewport;
        // キーボードが出ても、浮いた表は見えている所に収める
        const fit = () => { ov.style.setProperty('--csp-vh', ((vv ? vv.height : window.innerHeight) | 0) + 'px'); ov.style.top = ((vv ? vv.offsetTop : 0) | 0) + 'px'; };
        const close = () => {
            if (ov._closing) return;
            ov._closing = true;
            document.activeElement && document.activeElement.blur && document.activeElement.blur();
            commit();
            if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
            ov.classList.add('csp-out');
            setTimeout(() => { ov.remove(); document.body.classList.remove('cs-popping'); }, 160);
        };
        ov.querySelector('.csp-done').onclick = close;
        // 問題の画像は入力画面のボタンをそのまま押す（画像を選ぶ画面は押した流れの中でないと開かない端末がある）。表は閉じる
        const qi = ov.querySelector('.csp-qimg');
        if (qi) qi.onclick = () => { commit(); document.querySelector('#creator-monitor-q-area .qimg-pick')?.click(); close(); };
        ov.onclick = (e) => { if (e.target === ov) close(); };
        ov._close = close;
        document.body.appendChild(ov);
        document.body.classList.add('cs-popping');
        ov.querySelectorAll('textarea').forEach(grow);
        fit();
        if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
        // 押した欄にすぐ書ける（指で押した流れの中なので、キーボードも出る）
        // 押した所から浮き上がる
        const src = sec === 'q' ? document.getElementById('creator-monitor-q-area') : sec === 'ans' && aEl ? aEl.closest('label') || aEl : list;
        const pc = ov.querySelector('.csp-card');
        if (src && pc && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
            const a = src.getBoundingClientRect(), b = pc.getBoundingClientRect();
            pc.style.transition = 'none';
            pc.style.transform = `translateY(${(a.top - b.top) | 0}px) scale(0.97)`;
            pc.style.opacity = '0.3';
            pc.getBoundingClientRect();
            pc.style.transition = ''; pc.style.transform = ''; pc.style.opacity = '';
        }
        const f = sec === 'q' ? ov.querySelector('.csp-q')
            : sec === 'ans' ? ov.querySelector('.csp-ans textarea')
            : (box.querySelectorAll('.csp-row textarea')[focus.k] || box.querySelector('textarea'));
        if (f) { f.focus({ preventScroll: true }); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) { } }
    },

    // 1つの欄（解説など）だけを浮いた表で書く — キーボードの上には何も乗せない（2026-12-30 持ち主: キーボードの上の1行の欄が邪魔）
    //   書いた文字は元の欄に写す（input・change を流す）。改行キー・完了で閉じる
    popField: function (src, label, after) {
        if (!src || document.getElementById('cs-pop')) return;
        const ov = document.createElement('div');
        ov.id = 'cs-pop';
        ov.innerHTML = `
            <div class="csp-card" role="dialog" aria-modal="true" aria-label="${this.esc(label)}">
                <div class="csp-head"><b>${this.esc(label)}</b><span class="csp-sec"></span><button type="button" class="csp-done">完了</button></div>
                <div class="csp-body"><textarea class="csp-one" rows="3" enterkeyhint="done" placeholder="${this.esc(src.placeholder || '')}">${this.esc(src.value)}</textarea></div>
            </div>`;
        const ta = ov.querySelector('textarea');
        const grow = () => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
        const fire = (t) => src.dispatchEvent(new Event(t, { bubbles: true }));
        ta.addEventListener('input', () => { grow(); if (src.value !== ta.value) { src.value = ta.value; fire('input'); } });
        const vv = window.visualViewport;
        const fit = () => { ov.style.setProperty('--csp-vh', ((vv ? vv.height : window.innerHeight) | 0) + 'px'); ov.style.top = ((vv ? vv.offsetTop : 0) | 0) + 'px'; };
        const close = () => {
            if (ov._closing) return;
            ov._closing = true;
            ta.blur();
            fire('change');
            if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
            ov.classList.add('csp-out');
            setTimeout(() => { ov.remove(); document.body.classList.remove('cs-popping'); if (after) after(); }, 160);
            if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
        };
        ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); close(); } });
        ov.querySelector('.csp-done').onclick = close;
        ov.onclick = (e) => { if (e.target === ov) close(); };
        ov._close = close;
        document.body.appendChild(ov);
        document.body.classList.add('cs-popping');
        grow(); fit();
        if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
        ta.focus({ preventScroll: true });
        try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) { /* noop */ }
    },

    // ゲーム形式（パネル・カード）: 全部の1枚を浮いた表に並べ、押した1枚から続けて書ける（一気に書き込む 2026-12-25 持ち主）
    //   完了で行の欄に戻す。1枚の中は欄ごとに名前（表・裏・点など）。改行で次の欄、最後の1枚の最後で閉じる
    // 書いている所の小さな盤（2列以上の時 — 解答者のスマホの盤のように、どこを書いているかが分かる 2026-12-29 持ち主）
    //   番号はマスの左上に小さく。作る画面だけの目印で、遊ぶ画面には出さない
    gridColsOf: function (scope) {
        const g = scope && scope.parentNode && scope.parentNode.querySelector('.pbg-num');
        if (g) return (getComputedStyle(g).gridTemplateColumns || '').split(' ').filter(Boolean).length;
        const d = (window.App.Data && window.App.Data.currentDesign) || {};
        return parseInt(d.gridRows) > 0 && parseInt(d.gridCols) > 0 ? parseInt(d.gridCols) : 0;
    },
    miniMap: function (n, cols, at, label) {
        if (!(cols >= 2) || n < 2) return '';
        const lab = label || ((k) => k + 1);
        return `<div class="csp-map" style="grid-template-columns:repeat(${cols}, minmax(0, 1fr)); --csp-map-w:${Math.min(cols * 46, 300)}px" aria-hidden="true">${Array.from({ length: n }, (_, k) => `<i data-i="${k}" class="${k === at ? 'on' : ''}">${this.esc(lab(k))}</i>`).join('')}</div>`;
    },
    markMap: function (ov, i) {
        ov.querySelectorAll('.csp-map i').forEach(m => m.classList.toggle('on', Number(m.dataset.i) === i));
    },

    popItem: function (row, hit) {
        const spec = this.itemSpec(row);
        if (!spec || document.getElementById('cs-pop')) return;
        const C = this.C();
        const II = window.App.ItemImage;
        const I = (n) => window.App.Icons ? window.App.Icons.svg(n) : '';
        // 同じ盤の全部の1枚（ジャンルの盤は全ジャンル）
        const kindSel = ['.pb-row', '.pbq-item', '.ng-row', '.choice-row'].find(x => row.matches(x));
        const scope = row.closest('#pbq-board, #pb-list, #ng-items-list, #creator-choices-list') || row.parentElement;
        // 陣取りの欄は書いたマスまでしか無いので、盤のマスの数だけ足しておく（空の欄は保存しない — panel_board.js）
        const PB = window.App.PanelBoard;
        if (kindSel === '.pb-row' && PB && PB.addRow) {
            const cells = document.querySelectorAll('#creator-view .pbg-num .pbg-cell[data-k]').length;
            let added = false;
            while (scope.querySelectorAll('.pb-row').length < cells) { PB.addRow(scope, { label: '', answer: '', pts: '' }); added = true; }
            if (added && PB.renderNumGrid) PB.renderNumGrid(scope);
        }
        const rows = [...scope.querySelectorAll(kindSel)];
        const at = Math.max(0, rows.indexOf(row));
        const ov = document.createElement('div');
        ov.id = 'cs-pop';
        const items = rows.map((r) => {
            const fields = spec.fields.map(([sel, label]) => ({ el: r.querySelector(sel), label, sel })).filter(f => f.el);
            // パネルの見出しの画像（マスの表に出す）— 見出しの欄の右に小さなボタン（panel_board.js pb-fimg）
            return { r, fields, fimg: r._fimg || null, canF: !!r.querySelector('.pb-fimg'), img: r._img || null, canImg: !!(r.querySelector('.cimg-btn') && II && II.pick), no: (spec.no(r) || '').toString().trim() };
        });
        const fieldHtml = (f, i, k) => {
            const id = `data-i="${i}" data-k="${k}"`;
            if (f.el.type === 'checkbox') return `<label class="csp-f csp-fchk"><span>${this.esc(f.label)}</span><input type="checkbox" class="qc-sw" ${id}${f.el.checked ? ' checked' : ''}></label>`;
            if (f.el.type === 'number') return `<label class="csp-f csp-fnum${/pts$/.test(f.sel) ? ' csp-fpts' : ''}"><span>${this.esc(f.label)}</span><input type="number" inputmode="numeric" ${id} enterkeyhint="next" value="${this.esc(f.el.value)}" placeholder="${this.esc(f.el.placeholder || '')}"></label>`;
            // 画像はそれぞれの欄の右に: 見出しの画像（マスの表）・問題の画像（選んだ時の問題の枠）
            const fb = f.sel === '.pb-label' && items[i] && items[i].canF ? `<button type="button" class="csp-fimgb" data-i="${i}" aria-label="見出しの画像"></button>`
                : f.sel === '.pb-pq' && items[i] && items[i].canImg ? `<button type="button" class="csp-img" data-i="${i}" aria-label="問題の画像"></button>` : '';
            return `<label class="csp-f${fb ? ' csp-fwimg' : ''}"><span>${this.esc(f.label)}</span><textarea rows="1" ${id} enterkeyhint="next" placeholder="${this.esc(f.el.placeholder || '')}">${this.esc(f.el.value)}</textarea>${fb}</label>`;
        };
        ov.innerHTML = `
            <div class="csp-card" role="dialog" aria-modal="true" aria-label="${this.esc(spec.name)}">
                <div class="csp-head"><b>${this.esc(spec.name)}</b><span class="csp-sec">${rows.length}</span><button type="button" class="csp-done">完了</button></div>
                ${this.miniMap(rows.length, this.gridColsOf(scope), at)}
                <div class="csp-body csp-items${items.every(it => String(it.no || '').length <= 2) ? ' csp-nshort' : ''}">
                    ${items.map((it, i) => `<div class="csp-blk${i === at ? ' on' : ''}" data-i="${i}"><div class="csp-bno">${this.esc(it.no || i + 1)}</div><div class="csp-item">${it.fields.map((f, k) => fieldHtml(f, i, k)).join('')}${it.canImg && !it.fields.some(f => f.sel === '.pb-pq') ? `<div class="csp-f csp-fimg"><span>画像</span><button type="button" class="csp-img" data-i="${i}" aria-label="画像"></button></div>` : ''}</div></div>`).join('')}
                </div>
            </div>`;
        const grow = (ta) => { if (ta.tagName !== 'TEXTAREA') return; ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; };
        // 欄を移ったら、その1枚を表の上の端に合わせる（端末は押した欄だけを見せるので、見出しが半分隠れていた 2026-12-30 持ち主）
        //   1枚が表に入りきらない時は、端末の動かし方のまま。キーボードが上がり終わる間にも合わせ直す
        const align = () => {
            const a = document.activeElement, blk = a && a.closest && a.closest('#cs-pop .csp-blk'), bd = blk && blk.parentElement;
            if (!blk || blk.offsetHeight > bd.clientHeight) return;
            bd.scrollTop = blk.offsetTop - bd.offsetTop - 4;
        };
        const alignSoon = () => { requestAnimationFrame(align); setTimeout(align, 150); setTimeout(align, 400); };
        const texts = [...ov.querySelectorAll('textarea[data-k], input[type="number"][data-k]')];
        texts.forEach((el, n) => {
            el.addEventListener('input', () => grow(el));
            el.addEventListener('focus', () => { ov.querySelectorAll('.csp-blk.on').forEach(b => b.classList.remove('on')); el.closest('.csp-blk').classList.add('on'); this.markMap(ov, Number(el.dataset.i)); alignSoon(); });
            el.onkeydown = (e) => {
                if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
                e.preventDefault();
                const nx = texts[n + 1];
                if (nx) { nx.focus({ preventScroll: true }); nx.scrollIntoView({ block: 'nearest' }); } else close();
            };
        });
        const paint = (i) => { const b = ov.querySelector(`.csp-img[data-i="${i}"]`); if (b) b.innerHTML = items[i].img ? `<img src="${items[i].img}" alt="">` : I('image'); };
        items.forEach((_, i) => paint(i));
        const paintF = (i) => { const b = ov.querySelector(`.csp-fimgb[data-i="${i}"]`); if (b) { b.classList.toggle('has', !!items[i].fimg); b.innerHTML = items[i].fimg ? `<img src="${items[i].fimg}" alt="">` : I('image'); } };
        items.forEach((_, i) => paintF(i));
        ov.querySelectorAll('.csp-fimgb').forEach(b => {
            const i = Number(b.dataset.i);
            b.onclick = async (e) => {
                e.preventDefault(); e.stopPropagation();
                if (items[i].fimg) {
                    const v = await window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, label: 'やめる', kind: 'cancel' }]);
                    if (v === 'off') { items[i].fimg = null; paintF(i); return; }
                    if (v !== 'swap') return;
                }
                II.pick((url) => { items[i].fimg = url; paintF(i); });
            };
        });
        ov.querySelectorAll('.csp-img').forEach(b => {
            const i = Number(b.dataset.i);
            b.onclick = async () => {
                if (items[i].img) {
                    const v = await window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, label: 'やめる', kind: 'cancel' }]);
                    if (v === 'off') { items[i].img = null; paint(i); return; }
                    if (v !== 'swap') return;
                }
                II.pick((url) => { items[i].img = url; paint(i); });
            };
        });
        const commit = () => {
            let imgChanged = false;
            ov.querySelectorAll('[data-k]').forEach(el => {
                const it = items[Number(el.dataset.i)], f = it && it.fields[Number(el.dataset.k)];
                if (!f) return;
                const src = f.el;
                if (src.type === 'checkbox') { if (src.checked !== el.checked) { src.checked = el.checked; src.dispatchEvent(new Event('change', { bubbles: true })); } return; }
                const v = src.type === 'number' ? el.value : el.value.replace(/\n/g, ' ');
                if (src.value !== v) { src.value = v; src.dispatchEvent(new Event('input', { bubbles: true })); src.dispatchEvent(new Event('change', { bubbles: true })); }
            });
            items.forEach(it => {
                if (it.canF && (it.r._fimg || null) !== it.fimg) { it.r._fimg = it.fimg; imgChanged = true; if (window.App.PanelBoard && window.App.PanelBoard.paintFimg) window.App.PanelBoard.paintFimg(it.r); }
                if ((it.r._img || null) === it.img) return;
                it.r._img = it.img; imgChanged = true;
                if (II && II.decorateRow) II.decorateRow(it.r, it.r.querySelector('.pb-del, .pbq-del') || undefined);
            });
            if (imgChanged && II && II.changed) II.changed();
            if (C && C.applyDesignToPreview) C.applyDesignToPreview();
            if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
        };
        const vv = window.visualViewport;
        let fitH = 0;
        const fit = () => { const h = (vv ? vv.height : window.innerHeight) | 0; ov.style.setProperty('--csp-vh', h + 'px'); ov.style.top = ((vv ? vv.offsetTop : 0) | 0) + 'px'; if (fitH && h !== fitH) alignSoon(); fitH = h; };
        const close = () => {
            if (ov._closing) return;
            ov._closing = true;
            document.activeElement && document.activeElement.blur && document.activeElement.blur();
            commit();
            if (vv) { vv.removeEventListener('resize', fit); vv.removeEventListener('scroll', fit); }
            ov.classList.add('csp-out');
            setTimeout(() => { ov.remove(); document.body.classList.remove('cs-popping'); }, 160);
        };
        ov.querySelectorAll('.csp-map i[data-i]').forEach(m => { m.onclick = () => {
            const i = Number(m.dataset.i), b = ov.querySelector(`.csp-blk[data-i="${i}"]`), bd = ov.querySelector('.csp-body');
            if (b && bd) bd.scrollTop = b.offsetTop - bd.offsetTop - 4;
            const t = texts.find(x => Number(x.dataset.i) === i);
            if (t) t.focus({ preventScroll: true });
            this.markMap(ov, i);
        }; });
        ov.querySelector('.csp-done').onclick = close;
        ov.onclick = (e) => { if (e.target === ov) close(); };
        ov._close = close;
        document.body.appendChild(ov);
        document.body.classList.add('cs-popping');
        texts.forEach(grow);
        fit();
        if (vv) { vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); }
        // 押した1枚を表の上に出し、押した欄（なければその1枚の最初の空いている欄）にすぐ書ける
        const blk = ov.querySelector(`.csp-blk[data-i="${at}"]`);
        const body = ov.querySelector('.csp-body');
        if (blk && body) body.scrollTop = blk.offsetTop - body.offsetTop - 4;
        const mine = texts.filter(x => Number(x.dataset.i) === at);
        const hk = hit ? items[at].fields.findIndex(x => x.el === hit || x.el.contains(hit)) : -1;
        const f = mine.find(x => Number(x.dataset.k) === hk) || mine.find(x => !x.value) || mine[0];
        if (f) { f.focus({ preventScroll: true }); try { f.setSelectionRange(f.value.length, f.value.length); } catch (e) { } }
    },

    remove: function (i) { this.removeMany([i]); },
    // まとめて消す（選ぶ → 削除 も）。元に戻すで全部戻る
    removeMany: function (idxs) {
        const qs = this.qs();
        const list = [...new Set(idxs)].filter(i => i >= 0 && i < qs.length).sort((a, b) => b - a);
        if (!list.length) return;
        const items = list.map(i => ({ i, q: qs.splice(i, 1)[0] })).reverse(); // 小さい番号から（戻す順）
        this._undo = { items };
        if (this.editIdx !== null) {
            if (list.includes(this.editIdx)) { this.editIdx = null; this.restoreNewDraft(); }
            else this.editIdx -= list.filter(i => i < this.editIdx).length;
        }
        this.C().renderList && this.C().renderList();
        this.render();
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
        const q = items[0].q;
        this.showUndo(items.length > 1 ? `${items.length}問を削除しました`
            : `Q${items[0].i + 1}「${String(q.q).slice(0, 14)}${String(q.q).length > 14 ? '…' : ''}」を削除しました`);
    },
    // 元に戻すの帯: 4秒で消える。ほかの所を押す・打つと、すぐ消える（2026-12-29 持ち主）
    showUndo: function (text) {
        const u = document.querySelector('#cs-screen .cs-undo');
        if (!u) return;
        u.querySelector('span').textContent = text;
        u.classList.remove('hidden');
        clearTimeout(this._undoT);
        this._undoT = setTimeout(() => this.hideUndo(), 4000);
        if (!this._undoWired) {
            this._undoWired = true;
            const off = (e) => { if (!(e.target && e.target.closest && e.target.closest('.cs-undo'))) this.hideUndo(); };
            document.addEventListener('click', off, true);
            document.addEventListener('keydown', off, true);
        }
    },
    hideUndo: function () {
        clearTimeout(this._undoT);
        document.querySelector('#cs-screen .cs-undo')?.classList.add('hidden');
    },
    undoDelete: function () {
        if (!this._undo) return;
        const qs = this.qs();
        (this._undo.items || []).forEach(({ i, q }) => qs.splice(Math.min(i, qs.length), 0, q));
        this._undo = null;
        this.hideUndo();
        this.C().renderList && this.C().renderList();
        this.render();
        window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
    },

    // ＋ — 見出し・解説・まとめて貼り付け
    openSheet: function () {
        const el = document.getElementById('cs-screen');
        el.querySelector('.cs-in-title').value = this._title;
        el.querySelector('.cs-sheet').classList.remove('hidden');
        setTimeout(() => el.querySelector('.cs-in-title').focus(), 50);
    },
    closeSheet: function () {
        const el = document.getElementById('cs-screen');
        if (!el) return;
        const sh = el.querySelector('.cs-sheet');
        if (sh.classList.contains('hidden')) return;
        this._title = el.querySelector('.cs-in-title').value.trim();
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
        if (!this.listType()) this.prepPreview();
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
        C.initWithType = function () { const r = orig.apply(this, arguments); S.editIdx = null; S._newDraft = null; S.pageOpen = false; setTimeout(() => { S.apply(); if (S.active()) S.fill(null); }, 60); return r; };
    }
    if (C && C.loadSet) {
        const orig = C.loadSet;
        C.loadSet = function () { const r = orig.apply(this, arguments); S.editIdx = null; S._newDraft = null; S.pageOpen = false; Promise.resolve(r).then(() => setTimeout(() => { S.apply(); if (S.active()) S.fill(null); }, 0)); return r; };
    }
    window.addEventListener('resize', () => S.apply());
})();

// 形式選び・メニューの「保存したセット」は index.html に直接書いている（読み込み後に書き換えない）

/* ---------------------------------------------------------
 * 右へスワイプで戻る（スマホの入力画面）
 *   指に合わせて画面が右へ動き、3割ほど動かすか、さっと払うと一覧へ戻る。足りなければ元に戻る。
 *   opts.can(): 今スワイプできるか / opts.target(): 動かす画面 / opts.start(): 動かし始めに1回
 *   opts.back(x): 戻ると決まった時（x は今ずれている量）/ opts.cancel(): 元に戻した時
 * ------------------------------------------------------- */
App.SwipeBack = {
    attach: function (el, opts) {
        let sx = 0, sy = 0, st = 0, lx = 0, mode = null, tg = null;
        const skip = (t) => t.closest && t.closest('input[type="range"], .cs-sheet, #cm-sheet, #cm-preview, [data-noswipe]');
        el.addEventListener('touchstart', (e) => {
            mode = null;
            if (e.touches.length !== 1 || !opts.can() || skip(e.target)) { mode = 'no'; return; }
            sx = lx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
        }, { passive: true });
        el.addEventListener('touchmove', (e) => {
            if (mode === 'no' || e.touches.length !== 1) return;
            const x = e.touches[0].clientX, dx = x - sx, dy = e.touches[0].clientY - sy;
            if (!mode) {
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                // 右向きで、縦より横が大きい時だけ（縦のスクロールはそのまま）
                if (dx <= 0 || Math.abs(dx) < Math.abs(dy) * 1.5) { mode = 'no'; return; }
                mode = 'drag'; tg = opts.target();
                if (!tg) { mode = 'no'; return; }
                opts.start && opts.start();
                tg.style.transition = 'none';
            }
            e.preventDefault();
            lx = x;
            tg.style.transform = `translateX(${Math.max(0, x - sx)}px)`;
        }, { passive: false });
        const end = () => {
            if (mode !== 'drag') { mode = null; return; }
            mode = null;
            const dx = Math.max(0, lx - sx), w = window.innerWidth || 390;
            const v = dx / Math.max(1, Date.now() - st);
            if (dx > w * 0.3 || (v > 0.5 && dx > 40)) {
                opts.back(dx);
            } else {
                tg.style.transition = 'transform 0.2s ease-out';
                tg.style.transform = '';
                const t = tg;
                setTimeout(() => { t.style.transition = ''; }, 220);
                opts.cancel && opts.cancel();
            }
        };
        el.addEventListener('touchend', end);
        el.addEventListener('touchcancel', end);
    }
};

// 形式を選ぶ画面・サウンド編集・保存したセット: 右へスワイプで前の画面へ（上の左の ‹ と同じ。スマホだけ）
//   保存したセットはフォルダの中なら一覧へ、一覧ならメニューへ（‹ の動きのまま）
(function () {
    const hook = () => {
        ['select-type-view', 'sound-library-view', 'saved-items-view'].forEach(id => {
            const v = document.getElementById(id);
            const btn = v && v.querySelector('.view-header .header-back-btn');
            if (!v || !btn) return;
            App.SwipeBack.attach(v, {
                // 行を左にずらして削除を出している時は、戻らずに行を閉じる方を優先
                can: () => window.innerWidth < 768 && !v.classList.contains('hidden') && !document.querySelector('.qd-ov') && !v.querySelector('.item-open'),
                target: () => v,
                back: () => {
                    v.style.transition = 'transform 0.22s ease-out'; v.style.transform = 'translateX(100%)';
                    setTimeout(() => { btn.click(); v.style.transition = ''; v.style.transform = ''; }, 220);
                },
            });
        });
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();

// 問題を書く画面（一問一答・ほかの形式）の右下の丸いボタン: ルールとデザインを開く（一覧の丸いボタンと同じ形。プレビューは上の右にある）
//   書いている途中（キーボードが出ている間）は隠す
(function () {
    const hook = () => {
        const view = document.getElementById('creator-view');
        if (!view || document.getElementById('ed-fab')) return;
        const I = (n) => window.App.Icons.svg(n);
        const el = document.createElement('div');
        el.id = 'ed-fab';
        el.innerHTML = `<div class="cs-fabs">
                <div class="cs-dial">
                    <button type="button" class="cs-fab" data-ed-sheet="design"><span>デザイン</span><i>${I('palette')}</i></button>
                    <button type="button" class="cs-fab" data-ed-sheet="rules"><span>ルール</span><i>${I('sliders')}</i></button>
                </div>
                <button type="button" class="cs-dialbtn" aria-label="ルール・デザイン" aria-expanded="false"><b class="cs-dial-o">${I('dots')}</b><b class="cs-dial-x">${I('wrong')}</b></button>
            </div>`;
        document.body.appendChild(el); // #creator-view の中は一問一答の時にまとめて隠れるので、body の直下に
        const btn = el.querySelector('.cs-dialbtn');
        const dial = (on) => { el.classList.toggle('cs-dial-on', on); btn.setAttribute('aria-expanded', on ? 'true' : 'false'); };
        btn.onclick = (e) => { e.stopPropagation(); dial(!el.classList.contains('cs-dial-on')); };
        el.addEventListener('click', (e) => { if (el.classList.contains('cs-dial-on') && !e.target.closest('.cs-dial')) dial(false); });
        el.querySelectorAll('[data-ed-sheet]').forEach(b => {
            b.onclick = () => {
                dial(false);
                try { window.App.CreatorScript && window.App.CreatorScript.commitDraftSilently && window.App.CreatorScript.commitDraftSilently(); } catch (e) { /* noop */ }
                window.App.CreatorMobile.openSheet(b.dataset.edSheet);
            };
        });
        // キーボードが出ている間は隠す（欄に重ならないように）。
        //   欄にカーソルがあるだけでは隠さない（開いた時に問題文の欄へ自動で入るが、iPhone ではキーボードが出ないことがある）
        const typing = () => {
            const a = document.activeElement;
            const inField = !!(a && a.matches && a.matches('#creator-view input:not([type=checkbox]):not([type=radio]):not([type=range]), #creator-view textarea, #creator-view [contenteditable="true"]'));
            const vv = window.visualViewport;
            const kbShown = vv ? (window.innerHeight - vv.height) > 120 : true;
            document.body.classList.toggle('ed-typing', inField && kbShown);
        };
        document.addEventListener('focusin', () => setTimeout(typing, 0));
        document.addEventListener('focusout', () => setTimeout(typing, 0));
        if (window.visualViewport) window.visualViewport.addEventListener('resize', typing);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
})();

// ルール・デザインのシート: 左右にスワイプで横のタブへ（左へ払うと右のタブ、右へ払うと左のタブ。端では止まる）
(function () {
    let sx = 0, sy = 0, st = 0, ok = false;
    const TABS = '.creator-rules-subtab-btn, .design-subtab-btn';
    const panelOf = (t) => t && t.closest && t.closest('#cm-sheet .cm-sheet-panel');
    // 横に動かす部品（つまみ・横に流れる並び・プレビュー）の上では切り替えない
    const skip = (t, panel) => {
        if (t.closest('input[type="range"], #cm-sheet-stage-wrap, [data-noswipe]')) return true;
        for (let e = t; e && e !== panel; e = e.parentElement) {
            if (e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
        }
        return false;
    };
    document.addEventListener('touchstart', (e) => {
        ok = false;
        if (e.touches.length !== 1) return;
        const panel = panelOf(e.target);
        if (!panel || skip(e.target, panel)) return;
        ok = true; sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
        if (!ok) return;
        ok = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - st > 800) return;
        const tabs = [...document.querySelectorAll('#cm-sheet ' + TABS.split(', ').join(', #cm-sheet '))].filter(b => b.offsetParent && !b.disabled);
        const cur = tabs.findIndex(b => b.classList.contains('on') || b.classList.contains('active'));
        if (cur < 0) return;
        const next = tabs[cur + (dx < 0 ? 1 : -1)];
        if (next) next.click();
    }, { passive: true });
})();

// 連想の入力画面の欄を押した時に、問題の表を浮かせる（popWire）
App.CreatorScript.popWire();
