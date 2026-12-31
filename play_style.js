/* =========================================================
 * play_style.js — 形式を選んだ次に「遊び方」を選ぶ（プリセット）
 *
 *   形式選択のカード → 遊び方のカード（その形式で成り立つものだけ）→ 入力画面
 *   遊び方は、ルール一式（答え方・解答権・早押し×手書きの進め方・配点）に名前を
 *   付けたもの。選んだ後もルールのタブで細かく変えられる。
 *   ゲーム（パネル・ダウト・数字予想）は遊び方が決まっているので、この一手は無い。
 *
 *   入力画面の上には今の遊び方を短く出し（App.PlayStyle.updateChip）、押すとルールを開く。
 * =======================================================*/

window.App = window.App || {};

App.PlayStyle = {
    // 遊び方は「軸」ごとに選ぶ（1列に混ぜない）
    //   だれが答える → どう答える（一問一答・連想）→ 正解が出たら（早押し×手書き）／配点（択一・並べ替えの全員）
    FORMATS: {
        free: { name: '一問一答', who: ['buzz', 'all', 'turn', 'nominate'], how: true, base: 'free' },
        assoc_group: { name: '連想', who: ['buzz', 'all', 'turn', 'nominate'], how: true, base: 'assoc' },
        choice: { name: '択一', who: ['all', 'turn', 'nominate', 'buzz'], score: true, q: { type: 'choice' } },
        sort: { name: '並べ替え', who: ['all', 'turn', 'nominate', 'buzz'], score: true, q: { type: 'sort' } },
        territory: { name: '陣取りパネル', who: ['buzz', 'turn', 'nominate'], base: 'free', initType: 'free', game: 'territory', fixedHow: 'oral', howNote: '盤面全体を出し、「13番、まぐろ」のように番号と答えを言って、正解したマスを取ります' },
        multi_group: { name: '多答', who: ['turn', 'nominate'], how: true, base: 'multi' },
    },
    // 呼び名は rule_engine.js（WHO・HOW）と同じ — ルール画面・セット設定の一覧とそろえる
    get WHO() {
        const R = window.App.RuleEngine.WHO;
        return {
            buzz: Object.assign({ mode: 'buzz' }, R.buzz),
            all: Object.assign({ mode: 'normal' }, R.normal),
            turn: Object.assign({ mode: 'turn' }, R.turn),
            nominate: Object.assign({ mode: 'nominate' }, R.nominate),
        };
    },
    get HOW() {
        const R = window.App.RuleEngine.HOW;
        return { oral: R.oral, written: R.written };
    },
    AFTER: {
        end: { label: '終わり', sub: '一番早い正解で次の問題へ' },
        continue: { label: '抜けて続ける', sub: '正解した人は抜け、早い順に高い点' },
    },
    SCORE: {
        same: { label: '一律', sub: '正解者は全員同じ点' },
        speed: { label: '早い人ほど高得点', sub: '1位から順に点が下がる' },
    },
    // 後から PRESETS[形式] を見て「遊び方を選ぶ一手があるか」を判定している所のため
    get PRESETS() { return this.FORMATS; },

    // だれが答えるか、のそれぞれが選べるか — ルールの相性の表（rule_engine.js）をそのまま使う
    whoState: function (fmt, sel) {
        const f = this.FORMATS[fmt];
        const RE = window.App.RuleEngine;
        // 並びはルール画面と同じ（早押し・全員で・順番に・指名して）、選べない物は後ろ
        const ORDER = ['buzz', 'all', 'turn', 'nominate'];
        const list = f.who.map(k => {
            const how = f.fixedHow || (f.how && k === 'all' ? 'written' : sel.how) || 'oral';
            const q = f.q || { type: `${f.base}_${how}` };
            if (!RE) return { k, ok: true, why: '' };
            const m = RE.modes(RE.context({ mode: this.WHO[k].mode }, [q])).find(x => x.value === this.WHO[k].mode);
            return { k, ok: !!(m && !m.disabled && !m.hidden), why: (m && m.reason) || '' };
        });
        return list.sort((a, b) => (b.ok - a.ok) || (ORDER.indexOf(a.k) - ORDER.indexOf(b.k)));
    },

    // 今の選び方から、ルールの値を作る
    build: function (fmt, sel) {
        const f = this.FORMATS[fmt];
        const who = this.WHO[sel.who];
        const conf = { mode: who.mode, scoreType: 'uniform' };
        let how = f.fixedHow || sel.how || 'oral';
        if (f.how && sel.who === 'all') how = 'written'; // 全員が同時に口で答えると聞き取れない
        const type = f.base ? `${f.base}_${how}` : undefined;
        if (f.base === 'free' && sel.who === 'buzz' && how === 'written') {
            if (sel.after === 'continue') Object.assign(conf, { wbTiming: 'write_first', wbJudge: 'queue', wbAfterCorrect: 'continue', wbWinCount: 0, scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1 });
            else Object.assign(conf, { wbTiming: 'write_first', wbJudge: 'one', wbAfterCorrect: 'end' });
        }
        if (f.score && sel.who === 'all' && sel.score === 'speed') Object.assign(conf, { scoreType: 'ranked', rankPts: [10, 5, 3], rankOtherPts: 1 });
        // 陣取り: 正解したらパネルを取る（パネルの枚数が得点）
        if (f.game === 'territory') Object.assign(conf, { gameType: 'territory', tpRows: 5, tpCols: 5 });
        const parts = [who.label];
        if (f.how || f.fixedHow) parts.push(how === 'written' ? '手書き' : '口頭');
        if (conf.wbAfterCorrect) parts.push(conf.wbAfterCorrect === 'continue' ? '正解した人は抜けて続ける' : '正解が出たら終わり');
        if (f.score && sel.who === 'all') parts.push(sel.score === 'speed' ? '早い人ほど高得点' : '一律');
        if (f.game === 'territory') parts.push('陣取り');
        return { id: [sel.who, how, sel.after, sel.score].filter(Boolean).join('_'), type, conf, label: parts.join('・') };
    },

    // 遊び方を選ぶ画面（形式選択の画面の上に重ねる）— 軸ごとの段を上から順に
    open: function (cardType, startFn) {
        const f = this.FORMATS[cardType];
        if (!f) { startFn(null); return; }
        const view = document.getElementById('select-type-view');
        if (!view) { startFn(null); return; }
        this.close();
        const sel = { who: f.who[0], how: 'oral', after: 'end', score: 'same' };
        { const first = this.whoState(cardType, sel).find(w => w.ok); if (first) sel.who = first.k; }
        // ルール設定の画面は出さず、いつも問題を書く画面から始める（持ち主と決めた）。ルールはおすすめのまま、左上の「ルールを見る」で変えられる
        //   （前は「その端末で初めての時だけ飛ばす」で、1回目は出ず2回目は出るのが紛らわしかった。形式によって出たり出なかったりもした）
        if (!window.__qcShowRuleScreen) {
            const first = !this.seenBefore();
            this.markSeen();
            const preset = this.build(cardType, sel);
            startFn(preset);
            if (first) setTimeout(() => window.App.Ui && window.App.Ui.showToast(`ルール：${preset.label}`), 300);
            return;
        }
        const ov = document.createElement('div');
        ov.id = 'ps-overlay';
        view.appendChild(ov);
        const opts = (key, list, cur, disabled) => `<div class="ps-opts" data-n="${list.length}">${list.map(([v, o]) => `
            <button type="button" class="ps-opt${cur === v ? ' on' : ''}" data-k="${key}" data-v="${v}" ${disabled && disabled(v) ? 'disabled' : ''}>
                <span class="ps-opt-label">${o.label}</span>
            </button>`).join('')}</div>`;
        const render = () => {
            const howLocked = f.how && sel.who === 'all';
            if (howLocked) sel.how = 'written';
            const showAfter = f.base === 'free' && sel.who === 'buzz' && sel.how === 'written';
            const showScore = f.score && sel.who === 'all';
            const ws = this.whoState(cardType, sel);
            const built = this.build(cardType, sel);
            const whoOk = ws.filter(w => w.ok);
            // 選べるのが1つだけの段は出さない（下の「この遊び方」に出る）— 段の番号は出した順に振る
            const step = (title) => `<div class="ps-step-k">${title}</div>`;
            ov.innerHTML = `
                <div class="ps-panel" role="dialog" aria-label="遊び方を選ぶ">
                    <div class="ps-head">
                        <button type="button" class="ps-back">形式選択</button>
                        <div class="ps-title"><span class="ps-format">${f.name}</span>ルール設定</div>
                    </div>
                    ${whoOk.length > 1 ? `<div class="ps-step">${step('解答権')}
                        ${opts('who', whoOk.map(w => [w.k, this.WHO[w.k]]), sel.who)}</div>` : ''}
                    ${f.how && !howLocked ? `<div class="ps-step">${step('解答形式')}
                        ${opts('how', Object.entries(this.HOW), sel.how)}</div>` : ''}
                    ${showAfter ? `<div class="ps-step">${step('正解が出たら')}
                        ${opts('after', Object.entries(this.AFTER), sel.after)}</div>` : ''}
                    ${showScore ? `<div class="ps-step">${step('配点')}
                        ${opts('score', Object.entries(this.SCORE), sel.score)}</div>` : ''}
                    <div class="ps-foot">
                        <button type="button" class="ps-go">このルールで作成</button>
                    </div>
                </div>`;
            ov.querySelector('.ps-back').onclick = () => this.close();
            ov.querySelectorAll('.ps-opt').forEach(b => {
                b.onclick = () => { if (b.disabled) return; sel[b.dataset.k] = b.dataset.v; render(); };
            });
            ov.querySelector('.ps-go').onclick = () => {
                const preset = this.build(cardType, sel);
                this.close();
                startFn(preset);
            };
        };
        ov.onclick = (e) => { if (e.target === ov) this.close(); };
        render();
    },

    close: function () {
        document.getElementById('ps-overlay')?.remove();
    },

    // この端末で一度でも形式を選んだことがあるか（初めての人だけルール設定を飛ばす）
    SEEN_KEY: 'qc_ps_seen',
    seenBefore: function () {
        try { return !!localStorage.getItem(this.SEEN_KEY); } catch (e) { return true; }
    },
    markSeen: function () {
        try { localStorage.setItem(this.SEEN_KEY, '1'); } catch (e) { /* 保存できない端末は毎回飛ばす */ }
    },

    // 新しいセットを、選んだ遊び方で始める
    start: function (cardType, preset) {
        const C = window.App.Creator;
        if (!C) return;
        C.initWithType((this.FORMATS[cardType] && this.FORMATS[cardType].initType) || cardType);
        if (!preset) return;
        // 答え方（口頭/手書き）— 入力画面の形式を切り替える（ルールのタイルと同じ道）
        if (preset.type) {
            const sel = document.getElementById('creator-opt-subtype');
            if (sel && sel.value !== preset.type && [...sel.options].some(o => o.value === preset.type)) {
                sel.value = preset.type;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }
        const conf = window.App.Data.currentConfig || (window.App.Data.currentConfig = {});
        Object.assign(conf, JSON.parse(JSON.stringify(preset.conf || {})));
        if (conf.gameType === 'timerace') conf.gameType = 'score';
        // 連想は、早いヒントで当てるほど高い点を最初の設定に（何個目のヒントでも同じ+1点だと連想らしさが出なかった）
        if ((this.FORMATS[cardType] || {}).base === 'assoc' && (!conf.scoreType || conf.scoreType === 'uniform')) {
            conf.scoreType = 'hint';
            if (!Array.isArray(conf.hintPts) || !conf.hintPts.length) conf.hintPts = [5, 4, 3, 2, 1];
        }
        // 「全員で手書き」を選んだのに、初回の自動の早押し提案で上書きされないように
        conf._oneOnOneSuggestedFor = preset.type || C.currentType;
        conf._playStyle = preset.id;
        if (C.ensureNearKindPc) C.ensureNearKindPc();
        if (C.renderRulesSection) C.renderRulesSection();
        // 形式の札（左上「数字予想・0問」など）も、遊び方を決めた後の設定で描き直す（前は「一問一答」のままだった）
        try { if (C.renderList) C.renderList(); } catch (e) { /* noop */ }
        this.updateChip();
    },

    // カードの作り方のタブ「ダウト／数字を足す」— どちらもカードを選び、ハズレを避けるか数字を足すか（2026-12-13 持ち主の指示）。
    //   パネルのタブ（panel_board.js renderStyleTabs）と同じ形・同じ所。中身の形が違うので、まだ何も保存していない時だけ
    cardKind: function (C) {
        const t = C && C.currentType;
        return t === 'choice_multi' ? 'dobon' : t === 'numgame' ? 'sum' : null;
    },
    renderCardTabs: function (C) {
        document.querySelectorAll('#card-style-tabs').forEach(el => el.remove());
        const cur = this.cardKind(C);
        if (!cur || (window.App.Data.createdQuestions || []).length || C.editingIndex !== null) return;
        const area = document.getElementById('creator-monitor-q-area');
        if (!area || !area.parentNode) return;
        const tabs = document.createElement('div');
        tabs.id = 'card-style-tabs';
        tabs.className = 'pb-style-tabs';
        // 多答の「答え方」と同じ形（見出し＋切り替え）— 2026-12-14 持ち主の指示
        tabs.innerHTML = `<div class="seg-ctl" role="radiogroup" aria-label="遊び方">${[['dobon', 'ドボン'], ['sum', 'カウントアップ']].map(([v, t]) =>
            `<button type="button" role="radio" aria-checked="${v === cur}" data-style="${v}" class="${v === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`;
        area.parentNode.insertBefore(tabs, area);
        tabs.querySelectorAll('button').forEach(b => {
            b.onclick = () => {
                if (b.dataset.style === cur) return;
                // スマホで書く画面から押した時は、書く画面のまま（ダウトは一覧から始める形式なので、一覧に戻っていた）
                const M = window.App.CreatorMobile;
                const wasEdit = !!(M && M.isMobile && M.isMobile() && M.screen === 'edit');
                const stay = () => { if (wasEdit && M.screen !== 'edit') M.showEdit(); };
                const to = b.dataset.style;
                const go = () => {
                    if (to === 'sum') { C.initWithType('num_group'); stay(); }
                    else this.open('dobon', (preset) => { this.start('dobon', preset); stay(); });
                };
                // 書きかけがあれば確かめてから（mode_tabs.js）
                if (window.App.ModeTabs) window.App.ModeTabs.guard('card', cur, to, go); else go();
            };
        });
    },

    // スライドショーの遊び方「ノンストップ／リレー／流れる4択」（2026-12-18 持ち主の指示で作り直し。早押しは一問一答と同じなのでやめた）
    //   違いは問題の進み方: ノンストップは正解でも不正解でも問題が次へ流れる、リレーは問題が残って人が変わる
    //   ルールはタブで決まる（rule_engine.js normalize）。変えられるのは点と秒数（ノンストップは答える人も）だけ
    //   ノンストップ … 答える人は 全員（スマホに打つ）／順番（口頭。1人1問、間違えても次の問題は次の人へ）
    //   リレー … 口頭で順番、間違い・時間切れで次の人へ（ファイブツアーズの形）
    //   流れる4択 … 選択肢が1つずつ流れ、流れた物はもう選べない（ふつうの択一・してる・してないはやめた）
    //   問題がある時は、ノンストップ⇔リレーの間だけ切り替えられる（流れる4択は形が違う）
    //   nonstop_turn はタブには出さない（ノンストップの「答える人: 順番」— rule_panel.js renderSlide から）
    //   2026-12-20 持ち主の指示: ノンストップとリレーはやることが同じなので、タブは「一問一答」1つにまとめ、
    //   どちらにするかはルールの「ゲームスタイル」で決める（rule_panel.js renderSlide）。タブは 一問一答／流れる4択
    SLIDE_KINDS: [['nonstop', 'ノンストップ', 'free_written', 'normal'], ['relay', 'リレー', 'free_oral', 'turn'], ['pick', '流れる4択', 'choice_single', 'normal'], ['nonstop_turn', '', 'free_oral', 'turn']],
    SLIDE_TABS: [['free', '一問一答'], ['choice', '流れる4択']],
    slideGroup: function (k) { return k === 'pick' ? 'choice' : 'free'; },
    renderSlideTabs: function (C) {
        document.querySelectorAll('#slide-kind-tabs').forEach(el => el.remove());
        const conf = window.App.Data.currentConfig || {};
        const t = (C && C.currentType) || '';
        if (!conf.slideshow || !C || !(/^choice/.test(t) || /^free_(written|oral)$/.test(t)) || t === 'choice_multi') return;
        // スマホの一問一答は台本の形（creator_script.js）— タブは問題文の欄の上に
        const CS = window.App.CreatorScript;
        const area = (CS && CS.active && CS.active() && document.querySelector('#cs-screen .cs-qwrap')) || document.getElementById('creator-monitor-q-area');
        if (!area || !area.parentNode) return;
        const cur = window.App.RuleEngine.slideKind(conf, t);
        const curGroup = this.slideGroup(cur);
        const hasQs = (window.App.Data.createdQuestions || []).length > 0 || C.editingIndex !== null;
        // タブは問題の形で2つ（一問一答／流れる4択）。問題がある時は形を変えられないので、タブは出さない（選べない物は出さない）
        const kinds = this.SLIDE_TABS.filter(([g]) => !hasQs || g === curGroup);
        if (kinds.length < 2) return;
        const tabs = document.createElement('div');
        tabs.id = 'slide-kind-tabs';
        tabs.className = 'pb-style-tabs';
        tabs.innerHTML = `<div class="seg-ctl" role="radiogroup" aria-label="遊び方">${kinds.map(([g, label]) =>
            `<button type="button" role="radio" aria-checked="${g === curGroup}" data-kind="${g}" class="${g === curGroup ? 'on' : ''}">${label}</button>`).join('')}</div>`;
        area.parentNode.insertBefore(tabs, area);
        tabs.querySelectorAll('button').forEach(b => {
            // 一問一答に切り替えた時はノンストップ（最初の遊び方）から
            b.onclick = () => { if (b.dataset.kind !== curGroup) this.switchSlide(C, cur, b.dataset.kind === 'free' ? 'nonstop' : 'pick'); };
        });
    },
    //   fresh … 形式を選んだ直後（書きかけは無いので確かめない）
    switchSlide: function (C, from, to, fresh) {
        const kind = this.SLIDE_KINDS.find(k => k[0] === to);
        if (!kind) return;
        const same = this.slideGroup(from) === this.slideGroup(to);
        const go = () => {
            const conf = window.App.Data.currentConfig || (window.App.Data.currentConfig = {});
            conf.slideKind = to === 'nonstop_turn' ? 'nonstop' : to;
            if (to === 'pick' && !conf.flowSec) conf.flowSec = 3;
            if (to === 'nonstop') conf.writeBy = 'keyboard'; // ノンストップの全員 … スマホに打つ（同じ文字は先に〇）
            else if (conf.writeBy) conf.writeBy = null;
            conf.mode = kind[3];
            if (this.slideGroup(to) === 'free') {
                // ノンストップ⇔リレーは、入れた問題も同じ形に（中身は同じ — 問題文・正解・別解）
                (window.App.Data.createdQuestions || []).forEach(q => { if (q && /^free_(written|oral)$/.test(q.type || '')) q.type = kind[2]; });
            }
            // 見た目: 一問一答は問題文を真ん中に大きく（initWithType('free') と同じ）、流れる4択は択一の並び（選択肢が潰れていた）
            if (!same) {
                const d = window.App.Data.currentDesign || (window.App.Data.currentDesign = {});
                if (this.slideGroup(to) === 'free') Object.assign(d, { layout: 'center', qBoxSize: '60vh', qFontSize: '9vh', qVAlign: 'middle' });
                else { d.layout = 'standard'; ['qBoxSize', 'qFontSize', 'qVAlign'].forEach(k => delete d[k]); }
            }
            // 形式の選び（#creator-q-type）も同じ系統に — スマホの台本の形（creator_script.js active）はこれを見る
            const tsel = document.getElementById('creator-q-type');
            if (tsel && !same) tsel.value = this.slideGroup(to) === 'free' ? 'free' : 'choice';
            if (C.currentType !== kind[2]) {
                let data = null;
                try { if (same && C._readFormDataForPreview) data = C._readFormDataForPreview(); } catch (e) { data = null; }
                C.renderForm(kind[2], data || undefined);
            } else {
                this.renderSlideTabs(C);
                this.slideCheckLabel();
            }
            if (C.renderRulesSection) C.renderRulesSection();
            try { if (C.renderList) C.renderList(); } catch (e) { /* noop */ }
            this.updateChip();
            // スマホ: 一問一答（台本の形）と流れる4択（ふつうの書く画面）を入れ替える
            const M = window.App.CreatorMobile, CS = window.App.CreatorScript;
            if (!same && M && M.isMobile && M.isMobile()) {
                try {
                    if (M.apply) M.apply();
                    if (CS && CS.active && CS.active()) { CS.fill(null); CS.openNew(); CS.render(); }
                    else if (M.showEdit) M.showEdit(null);
                } catch (e) { /* noop */ }
            }
        };
        if (same || fresh || !window.App.ModeTabs) go(); else window.App.ModeTabs.guard('slide', this.slideGroup(from), this.slideGroup(to), go);
    },

    // 流れる4択に〇×の形は使えない（選べない物は出さない）
    slideCheckLabel: function () {
        const conf = window.App.Data.currentConfig || {};
        const flow = !!conf.slideshow && conf.slideKind === 'pick';
        document.querySelectorAll('#choice-ox-seg').forEach(el => {
            el.classList.toggle('hidden', flow);
            const slot = el.parentElement;
            if (slot && slot.id === 'cm-mode-slot' && slot.children.length === 1) slot.classList.toggle('hidden', flow);
        });
    },

    // 数字予想の「一斉に近い数」（ニアピン）— 一問一答の手書きを一斉で、答えは数（conf.nearPin）
    startNear: function () {
        this.start('free', { type: 'free_written', id: 'near', label: '一斉・ニアピン',
            conf: { mode: 'normal', scoreType: 'uniform', nearPin: true, writeBy: null } });
    },

    // スライドショー — 最初は「ノンストップ」の全員（画像を出して、スマホに打つ）・1問10秒（2026-12-18 持ち主の指示）
    //   kind … 'pick' なら「流れる4択」で始める
    startSlideshow: function (kind) {
        this.start('free', { type: 'free_written', id: 'slideshow', label: 'スライドショー',
            conf: { mode: 'normal', scoreType: 'uniform', slideshow: true, slideKind: 'nonstop', writeBy: 'keyboard', timeLimitEnabled: 'on', timerKind: 'per_q', timeLimitSeconds: 10 } });
        const C = window.App.Creator;
        this.renderSlideTabs(C); // 書く画面は設定より先に描かれるので、出し方のタブはここで
        if (C && C.renderRulesSection) C.renderRulesSection();
        try { if (C && C.renderList) C.renderList(); } catch (e) { /* noop */ }
        this.updateChip();
        if (kind === 'pick') this.switchSlide(C, 'nonstop', 'pick', true);
    },

    // 入力画面の上の「遊び方：◯◯」
    shortLabel: function () {
        const conf = (window.App.Data && window.App.Data.currentConfig) || {};
        const RE = window.App.RuleEngine;
        const C = window.App.Creator;
        if (!RE || !C) return '';
        const qs = C.effectiveQuestionsForRestrictions ? C.effectiveQuestionsForRestrictions() : (window.App.Data.createdQuestions || []);
        const ctx = RE.context(conf, qs);
        if (ctx.isDobon) return 'ダウト（順番に回す）';
        if (ctx.isBlackjack) return '数字予想（順番に引く）';
        if (ctx.nearPin) return '数字予想（一斉に近い数）';
        const who = ctx.mode === 'solo' ? '1人で' : ((RE.WHO[ctx.mode] || {}).label || '');
        // スライドショー — 解答権と時間（順番は1人ずつの時間・過ぎたら次の人へ）
        if (conf.slideshow) {
            const k = RE.slideKind(conf, ctx.firstType === 'choice' ? 'choice' : ctx.firstType);
            const name = ((this.SLIDE_KINDS.find(x => x[0] === k)) || [])[1] || who;
            return k === 'relay' ? `${name}・1人${Number(conf.answerSec) || 10}秒` : k === 'pick' ? `${name}・${RE.flowSec(conf)}秒ごと`
                : `${name}・${ctx.mode === 'turn' ? '順番' : '全員'}・1問${parseFloat(conf.timeLimitSeconds) || 10}秒`;
        }
        const by = (RE.HOW[ctx.answerBy] || {}).label || '';
        // ボタンで答える形式（択一・並べ替え）は「ボタン」と書かず、遊び方を選ぶ画面と同じ「同じ点／早い順に高得点」
        const isButton = ctx.answerBy === 'button' || by === 'ボタン';
        // サバイバル・勝ち抜けは点の付け方より勝ち方を出す（前はサバイバルでも「一斉・同じ点」と出ていた）
        const gameTxt = conf.gameType === 'survival' ? `サバイバル（${parseInt(conf.survivalLives) || 1}回ミスで脱落）`
            : conf.gameType === 'winthrough' ? `${Number(conf.winTarget) || 5}${conf.winBy === 'correct' ? '問正解' : '点'}で勝ち抜け` : '';
        // 点の付け方の名前はルールの「配点」と同じ言葉で（rule_panel.js chips）
        const st = conf.scoreType;
        const stTxt = st === 'bet' ? '賭ける' : st === 'ranked' ? '早い人ほど高得点' : st === 'time' ? '残り秒数' : st === 'hint' ? '少ないヒントほど高得点'
            : st === 'first' ? `先着${parseInt(conf.firstN) || 1}人` : '一律';
        let s = gameTxt ? `${who}・${gameTxt}` : isButton ? `${who}・${stTxt}` : `${who}・${by}`;
        if (!gameTxt && !isButton && st && st !== 'uniform' && st !== 'ranked') s += `・${stTxt}`;
        if (conf.gameType === 'territory') s += '・陣取り';
        if (ctx.writtenBuzz && ctx.wbContinue) s = '早押し・手書き・抜けて続ける';
        if (ctx.isPanel) s = `パネル・${who}${conf.panelFlip ? '・はさみ' : ''}${Number(conf.panelLine) ? '・1列ボーナス' : ''}${!conf.panelFlip && conf.panelScore === 'count' ? '・枚数' : ''}`;
        if (!isButton && conf.scoreType === 'ranked' && RE.can('scoreRanked', ctx).ok) s += '・早い人ほど高得点';
        if (conf.gameType === 'timerace' && RE.can('timeRace', ctx).ok) s += '・タイムレース';
        // 制限時間（前は要約に出ていなかった）
        if (conf.timeLimitEnabled === 'on') s += `・${conf.timerKind === 'personal' ? '持ち時間' : conf.timerKind === 'pool' ? '全体で' : '1問'}${parseFloat(conf.timeLimitSeconds) || 30}秒`;
        return s;
    },

    updateChip: function () {
        const chip = document.getElementById('creator-playstyle-chip');
        if (!chip) return;
        // 題名の下の要約は出さない（持ち主の判断・2026-12-13）。ルールは右の「ルール」・スマホはセットの設定から
        chip.classList.add('hidden');
    },
};

// ルールが描き直されるたびに、入力画面の上の表示もそろえる
(function hookPlayStyleChip() {
    const C = window.App.Creator;
    if (!C || typeof C.renderRulesSection !== 'function') return;
    const orig = C.renderRulesSection;
    C.renderRulesSection = function () {
        const r = orig.apply(this, arguments);
        try { App.PlayStyle.updateChip(); } catch (e) { console.warn('play_style chip', e); }
        return r;
    };
})();

// 書く画面を描くたびに、カードのタブも描き直す
(function () {
    const C = window.App && window.App.Creator;
    if (!C || !C.renderForm || C.renderForm._cardTabs) return;
    const orig = C.renderForm;
    C.renderForm = function () {
        const r = orig.apply(this, arguments);
        try { window.App.PlayStyle.renderCardTabs(this); } catch (e) { /* noop */ }
        try { window.App.PlayStyle.renderSlideTabs(this); window.App.PlayStyle.slideCheckLabel(); requestAnimationFrame(() => window.App.PlayStyle.slideCheckLabel()); } catch (e) { /* noop */ }
        return r;
    };
    C.renderForm._cardTabs = true;
})();
