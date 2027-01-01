/* =========================================================
 * choice_skin.js — 択一の「見せ方」を組み合わせで作る
 *
 * バラエティ枠のような番組らしい画面を、標準の画面型のままでも
 * 組み立てられるように、見た目を部品ごとの設定に分けている。
 *   cSkin     … 選択肢ボタンの形（シンプル／放送パネル／カラーボタン／カプセル／カード）
 *   cPalette  … ボタンの色（'' テーマ色1色／'four' 赤・青・緑・黄の色分け）
 *   qSkin     … 問題文の見せ方（'' 枠／'telop' テロップ帯／'board' ボード）
 *   qNumBadge … テロップ・ボードに問題番号を出すか（未設定は出す）
 *   stageFrame… 画面の外枠と上の帯（frameColor・frameTitle を使う）
 *   bgFx      … 背景の照明（'studio' スタジオ照明。背景画像がある時は使わない）
 * テーマ（theme_presets.js）はこれらの組み合わせを持っていて、選ぶと
 * まとめて書き込まれる。見た目の CSS は choice_skin.css。
 * =======================================================*/

window.App = window.App || {};

App.ChoiceSkin = {
    SKINS: [
        { id: 'tv', name: '番組' },
        { id: '', name: 'シンプル' },
        { id: 'panel', name: '放送パネル' },
        { id: 'button', name: 'カラーボタン' },
        { id: 'capsule', name: 'カプセル' },
        { id: 'card', name: 'カード' },
    ],
    Q_SKINS: [
        { id: 'tv', name: '番組' },
        { id: '', name: '枠' },
        { id: 'telop', name: 'テロップ帯' },
        { id: 'board', name: 'ボード' },
        { id: 'caption', name: '写真＋字幕' },
    ],
    FOUR: ['#e53935', '#1e63d6', '#14a04a', '#f2a900', '#8e24aa', '#00897b'],
    CLASSES: ['cskin', 'cskin-panel', 'cskin-button', 'cskin-capsule', 'cskin-card', 'cpal-four',
        'qskin-telop', 'qskin-board', 'qskin-caption', 'cs-framed', 'cs-answer', 'cs-narrow',
        'cskin-tv', 'qskin-tv', 'fx-in-rise', 'fx-in-line', 'fx-in-sweep', 'fx-in-cut', 'fx-rv-glow', 'fx-rv-fill', 'fx-rv-tame', 'fx-rv-fade'],
    // 演出の場面ごとの動き（デザインの「演出」）。値は design.fxIn / fxReveal / fxWrong
    FX: {
        fxIn: [{ v: 'rise', t: '下から' }, { v: 'line', t: '1つずつ' }, { v: 'sweep', t: '光が走る' }, { v: 'cut', t: 'パッと' }],
        fxReveal: [{ v: 'glow', t: '光って前へ' }, { v: 'tame', t: '溜めてから開く' }, { v: 'fade', t: 'ほかが消える' }, { v: 'fill', t: '塗るだけ' }],
        fxWrong: [{ v: 'shake', t: '揺れる' }, { v: 'sink', t: '沈む' }, { v: 'still', t: '動かない' }],
    },
    fxOf: function (d, key) { const v = d && d[key]; return (this.FX[key].find(o => o.v === v) || this.FX[key][0]).v; },

    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    // 選択肢の形の設定が効く問題か（択一の4択など。まるばつ・ドボンは今の見た目）
    appliesToChoices: function (q) {
        if (!q || q.type !== 'choice' || q.ox) return false;
        if (q.mode === 'dobon' || q.mode === 'multi' || q.multi) return false;
        return !!((q.design || {}).cSkin) && Array.isArray(q.c);
    },

    accent: function (d) {
        return (d && (d.accentColor || d.qBorderColor)) || '#00e5ff';
    },

    btnColor: function (d, i) {
        if (d && d.cPalette === 'four') return this.FOUR[i % this.FOUR.length];
        return (d && d.cPrefixColor) || this.accent(d);
    },

    // 色の文字列が「ほぼ透明」か（rgba の透明度が低い・transparent）
    isFaint: function (c) {
        if (!c || c === 'transparent') return true;
        const m = String(c).match(/rgba?\(([^)]+)\)/);
        if (!m) return false;
        const parts = m[1].split(',').map(s => s.trim());
        return parts.length === 4 && parseFloat(parts[3]) < 0.5;
    },

    // テロップ・ボードの地の色 — 半透明の設定なら見やすい濃い色に
    qSolidBg: function (d) {
        const c = d && d.qBgColor;
        if (d && d.qSkin === 'board') return this.isFaint(c) ? '#ffffff' : c;
        if (d && d.qSkin === 'caption') return this.isFaint(c) ? '#f2efdc' : c;
        return this.isFaint(c) ? '#0d1626' : c;
    },

    // 第◯問の札 — 1字ずつ（数字はまとめて）入れる。縦に積む札で、どの書体でも同じ並びになる（writing-mode は書体によって字がずれた）
    numTag: function (tag, text) {
        const box = document.createElement('span');
        (String(text).match(/\d+|\D/g) || []).forEach(s => { const b = document.createElement('b'); b.textContent = s; box.append(b); });
        box.style.setProperty('--n', Math.max(3, box.childElementCount));
        tag.replaceChildren(box);
    },

    // 第◯問の画面の見出し — 今の問題の物だけ
    labelOf: function (st) { return st && st.qNumLabel && (st.qNumOf === undefined || st.qNumOf === st.qIndex) ? st.qNumLabel : ''; },
    // 問題の枠に番号の札を出すか — 「正解の発表: なし」で問題が続くスライドショーには出さない（2027-01-01 持ち主「第一問が出ないようにしたい」）
    numOn: function (d, type, conf) { return d.qNumBadge !== false && !window.App.RuleEngine.slideNoReveal(conf, type); },
    qNumLabel: function (st, fallbackIdx) {
        if (this.labelOf(st)) return st.qNumLabel;
        const i = st && st.qIndex !== undefined ? st.qIndex : (fallbackIdx || 0);
        return `Q${window.App.RuleEngine.qNo(i, st && st.qNumBase)}`;
    },

    // 前の「バラエティ枠」（画面の型 frame）を、同じ見た目の設定の組み合わせに置き換える
    migrate: function (d) {
        if (!d || d.layoutTemplate !== 'frame') return d;
        delete d.layoutTemplate;
        d.stageFrame = true;
        d.cSkin = d.cSkin || 'button';
        d.cPalette = 'four';
        d.qSkin = 'caption';
        d.gridRows = '1';
        d.gridCols = '4';
        if (!d.frameColor) d.frameColor = '#c9c94a';
        return d;
    },

    clear: function (el) {
        if (!el) return;
        this.CLASSES.forEach(c => el.classList.remove(c));
        el.removeAttribute('data-frame-title');
    },

    // 箱（モニターの #viewer-main-text や作成画面のプレビュー）に共通の印と色を付ける
    // 明るい色か（#rgb / #rrggbb のみ判定。分からない時は null）
    isLight: function (c) {
        let h = String(c || '').trim();
        if (/^#[0-9a-f]{3}$/i.test(h)) h = '#' + h.slice(1).split('').map(x => x + x).join('');
        if (!/^#[0-9a-f]{6}$/i.test(h)) return null;
        const n = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255);
        return (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) > 0.55;
    },

    // 地の色に対して読める文字色（設定の色が読めない時だけ差し替える）
    readable: function (bg, text, dark = '#1f1f24', light = '#ffffff') {
        const bgLight = this.isLight(bg);
        if (bgLight === null) return text || light;
        const tLight = this.isLight(text);
        if (tLight !== null && tLight !== bgLight) return text;
        return bgLight ? dark : light;
    },

    applyVars: function (el, d) {
        el.style.setProperty('--cs-accent', this.accent(d));
        el.style.setProperty('--cs-text', d.cTextColor || '#ffffff');
        el.style.setProperty('--cs-frame', d.frameColor || this.accent(d));
        const card = this.isFaint(d.cBgColor) ? '#ffffff' : d.cBgColor;
        el.style.setProperty('--cs-card', card);
        el.style.setProperty('--cs-cardtext', this.readable(card, d.cTextColor));
        const qbg = this.qSolidBg(d);
        el.style.setProperty('--qs-bg', qbg);
        el.style.setProperty('--qs-text', this.readable(qbg, d.qTextColor));
        el.style.setProperty('--qs-captext', this.readable('#ffffff', d.qTextColor));
        el.style.setProperty('--qs-line', d.qBorderColor && d.qBorderColor !== 'transparent' ? d.qBorderColor : this.accent(d));
    },

    // スタジオ照明の背景（背景画像が無い時だけ）
    studioBg: function (bg) {
        const b = bg || '#0a0a0a';
        return `radial-gradient(ellipse 70% 55% at 50% 38%, color-mix(in srgb, ${b} 72%, #ffffff) 0%, transparent 70%),` +
            `radial-gradient(ellipse 120% 90% at 50% 50%, transparent 55%, color-mix(in srgb, ${b} 35%, #000000) 100%),` +
            `repeating-linear-gradient(90deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 6cqw)`;
    },

    // ---------------------------------------------------------
    // モニター（viewer.js の標準の画面）— 描いた後に呼ぶ
    // ---------------------------------------------------------
    // 画面の外枠と上の帯（問題の画面と、解説の画面 reveal.js noteScreen）
    frame: function (container, box, d, st) {
        this.applyVars(box, d);
        if (d.bgFx === 'studio' && !d.bgImage && container) container.style.backgroundImage = this.studioBg(d.mainBgColor);
        if (!d.stageFrame) return;
        box.classList.add('cs-framed');
        const V = window.App.Viewer;
        box.setAttribute('data-frame-title', d.frameTitle || (st && st.programTitle) || (V && V.config && V.config.periodTitle) || '');
    },
    // 問題文の「」の中は、テロップの色の字にする（番組のセットのテーマだけ）
    keyWords: function (qa) {
        const el = qa.querySelector(':scope > .qs-text');
        if (!el || el.querySelector('.tv-key') || el.children.length) return;
        el.innerHTML = el.innerHTML.replace(/[「『][^「」『』]+[」』]/g, (m) => `<b class="tv-key">${m}</b>`);
    },
    // 番組のセットのテーマ: 行（択一・並べ替え・連想・カード・競馬）はどの形式も同じ部品 — 番号の札と板（theme_tv.css .tv-row）
    tvRows: function (box, q, d) {
        if (!d.stage || q.ox || (q.type === 'choice' && d.cSkin !== 'tv')) return; // 選択肢の形を自分で選んだセットは、その形のまま
        box.querySelectorAll('.c-area > .choice-item').forEach((el, i) => {
            el.classList.add('tv-row');
            if (/^assoc/.test(q.type || '')) el.classList.toggle('tv-shut', !!el.querySelector(':scope > span:last-child[style*="hidden"]'));
            ['background', 'backgroundColor', 'border', 'borderColor', 'color', 'transform', 'boxShadow'].forEach(k => { el.style[k] = ''; });
            if (!d.cAlign && /grid/.test(el.parentElement.style.display) && el.lastElementChild) el.lastElementChild.style.textAlign = 'center';
            const name = el.lastElementChild;
            if (name) { name.classList.add('tv-name'); name.classList.toggle('tv-keep', [...name.textContent].length <= 12); } // 短い名前は途中で折らない（入らない時は字を縮める）
            if (d.cPalette === 'four' && q.type === 'choice' && q.c.length <= 4) el.style.setProperty('--tv-num', this.btnColor(d, i));
            const pre = el.querySelector('.choice-prefix');
            if (pre && pre.style.display !== 'none') { pre.className = `choice-prefix tv-no${/^assoc/.test(q.type || '') ? ' tv-hint' : ''}`; pre.removeAttribute('style'); }
        });
    },
    applyToViewer: function (container, contentBox, q, st) {
        this.clear(contentBox);
        if (!contentBox || !q) return;
        const d = q.design || {};
        st = st || {};
        this.frame(container, contentBox, d, st);
        // 問題が出る時の動き — その問題で最初に出す時だけ（描き直すたびに動かない）
        const inKey = `${st.qIndex}`;
        if (['question', 'reveal_q'].includes(st.step) && this._inShown !== inKey) {
            this._inShown = inKey;
            // 時計が出たまま続く問題（status.timer.up）は、動きを付けずにその場で替える（写真と秒が同時に替わるように）
            contentBox.classList.add('fx-in-' + (st.timer && st.timer.up ? 'cut' : this.fxOf(d, 'fxIn')));
        }

        // 問題文の見せ方
        const qa = contentBox.querySelector('.q-area');
        if (qa && d.qSkin) {
            contentBox.classList.add('qskin-' + d.qSkin);
            // 問題文の文字だけを包む（写真＋字幕では写真の下の帯にする）
            if (!qa.querySelector(':scope > .qs-text')) {
                const textNodes = [...qa.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && !n.classList.contains('q-photo') && !n.classList.contains('qimg-slot') && !n.classList.contains('qs-num')));
                if (textNodes.length) {
                    const wrap = document.createElement('span');
                    wrap.className = 'qs-text';
                    qa.insertBefore(wrap, textNodes[0]);
                    textNodes.forEach(n => wrap.appendChild(n));
                }
            }
            if (this.numOn(d, q.type, (window.App.Viewer || {}).config) && !qa.querySelector('.qs-num')) {
                const tag = document.createElement('span');
                tag.className = 'qs-num';
                this.numTag(tag, (d.qSkin === 'board' || d.qSkin === 'tv') ? this.boardLabel(st) : this.qNumLabel(st));
                qa.insertBefore(tag, qa.firstChild);
            }
            if (d.stage) this.keyWords(qa);
            // 枠の色などを直接書いている所はテロップ・ボードの見た目に任せる
            ['borderColor', 'backgroundColor', 'boxShadow'].forEach(k => { qa.style[k] = ''; });
            if (d.qTextColor !== 'transparent') qa.style.color = d.qSkin === 'tv' ? 'var(--tv-q-text)' : 'var(--qs-text)';
        }

        this.tvRows(contentBox, q, d);
        if (!this.appliesToChoices(q)) return;
        contentBox.classList.add('cskin', 'cskin-' + d.cSkin);
        if (d.cPalette === 'four') contentBox.classList.add('cpal-four');
        // 横に3つ以上並べる時は、記号を角の小さな丸にして名前の幅を広く取る
        if ((parseInt(d.gridCols) || 0) >= 3 && (parseInt(d.gridRows) || 0) > 0) contentBox.classList.add('cs-narrow');
        const items = contentBox.querySelectorAll('.c-area > .choice-item');
        items.forEach((el, i) => {
            el.classList.add('cs-item');
            el.dataset.i = i;
            // 色・枠を直接書いている所は外して、形の CSS に任せる
            ['background', 'backgroundColor', 'border', 'borderColor', 'color', 'transform', 'boxShadow'].forEach(k => { el.style[k] = ''; });
            el.style.setProperty('--cs-btn', this.btnColor(d, i));
            el.style.setProperty('--fx-i', i);
            const pre = el.querySelector('.choice-prefix');
            // 記号の色は形の CSS で決める（前は4色の札がどの形・テーマにも付き、地の色とずれた）
            if (pre) { pre.classList.add('cs-badge'); pre.classList.remove('cp-colored'); pre.style.color = ''; pre.style.removeProperty('--cp'); }
            const label = pre ? pre.nextElementSibling : null;
            if (label) label.classList.add('cs-label');
        });
        this.updateLive(st, (window.App.Viewer && window.App.Viewer._players) || {}, q, contentBox);
        const isAnswer = st.step === 'reveal_correct' || st.step === 'answer';
        if (isAnswer) this.reveal(contentBox, q, st);
    },

    boardLabel: function (st) {
        if (this.labelOf(st)) return st.qNumLabel;
        return `第${window.App.RuleEngine.qNo(st && st.qIndex, st && st.qNumBase)}問`;
    },

    // 1人が答える形式で、押した選択肢を光らせる
    updateLive: function (st, players, q, root) {
        if (!q || !this.appliesToChoices(q)) return;
        root = root || document.getElementById('viewer-main-text');
        if (!root || !root.classList.contains('cskin') || root.classList.contains('cs-answer')) return;
        const VF = window.App.VarietyFrame;
        const focus = VF ? VF.focusAnswer(st, players) : null;
        root.querySelectorAll('.cs-item').forEach(el => el.classList.toggle('cs-lit', focus !== null && parseInt(el.dataset.i) === focus));
    },

    // 正解発表: 正解を光らせ、ほかは暗く。1人が答えていればそのボタンに〇／×、
    // 全員同時なら各ボタンを選んだ人数
    reveal: function (root, q, st) {
        const VF = window.App.VarietyFrame;
        const players = (window.App.Viewer && window.App.Viewer._players) || {};
        root.classList.add('cs-answer', 'fx-rv-' + this.fxOf((q && q.design) || {}, 'fxReveal'));
        const corr = VF ? VF.correctSet(q) : new Set([parseInt(q.correctIndex !== undefined ? q.correctIndex : q.correct)]);
        const focus = VF ? VF.focusAnswer(st, players) : null;
        let counts = (VF && focus === null) ? VF.counts(q, players) : null;
        if (counts && !counts.some(n => n > 0)) counts = null;
        root.querySelectorAll('.cs-item').forEach(el => {
            const i = parseInt(el.dataset.i);
            el.classList.remove('cs-lit');
            el.classList.toggle('cs-correct', corr.has(i));
            el.classList.toggle('cs-dim', !corr.has(i) && focus !== i);
            el.querySelector('.cs-stamp')?.remove();
            el.querySelector('.cs-count')?.remove();
            if (focus === i) {
                const s = document.createElement('span');
                s.className = 'cs-stamp ' + (corr.has(i) ? 'cs-stamp-ok' : 'cs-stamp-ng');
                el.appendChild(s);
            }
            if (counts && !el.querySelector('.rv-dist')) { // 発表の「選択人数」が出ている時は二重にしない
                const c = document.createElement('span');
                c.className = 'cs-count';
                c.textContent = `${counts[i]}人`;
                el.appendChild(c);
            }
        });
    },

    // ---------------------------------------------------------
    // 作成画面のプレビュー（applyDesignToPreview の後に呼ばれる）
    // ---------------------------------------------------------
    applyToCreator: function () {
        const preview = document.getElementById('creator-monitor-preview');
        if (!preview) return;
        const C = window.App.Creator;
        const d = window.App.Data.currentDesign || {};
        const t = (C && C.currentType) || '';
        this.migrate(d);
        if (window.App.Themes) window.App.Themes.fresh(d);
        this.clear(preview);
        this.renderCreatorPhoto(d);
        const frameEditing = window.App.LayoutEditor && window.App.LayoutEditor.isFrameEditing();
        if (frameEditing || (C && C._previewRevealOn)) return;
        this.applyVars(preview, d);
        if (d.bgFx === 'studio' && !d.bgImage) preview.style.backgroundImage = this.studioBg(d.mainBgColor);
        const stage = window.App.Themes && window.App.Themes.stageBg(d);
        if (stage) { preview.style.background = stage; preview.style.backgroundColor = d.mainBgColor; }
        if (d.stageFrame) {
            preview.classList.add('cs-framed');
            preview.setAttribute('data-frame-title', d.frameTitle || (C && C.editingTitle) || 'お題');
        }
        if (d.qSkin) {
            preview.classList.add('qskin-' + d.qSkin);
            // 問題文の色は入力欄に直接書かれているので、地の色で読める色に差し替える
            const qt = document.getElementById('question-text');
            if (qt && d.qTextColor !== 'transparent') qt.style.setProperty('color', d.qSkin === 'tv' ? 'var(--tv-q-text)' : this.readable(d.qSkin === 'caption' ? '#ffffff' : this.qSolidBg(d), d.qTextColor), 'important');
            const qa = document.getElementById('creator-monitor-q-area');
            if (qa) {
                let tag = qa.querySelector(':scope > .qs-num');
                if (!this.numOn(d, t, window.App.Data.currentConfig)) tag?.remove();
                else {
                    if (!tag) { tag = document.createElement('span'); tag.className = 'qs-num'; qa.insertBefore(tag, qa.firstChild); }
                    const idx = (C && C.editingIndex !== null && C.editingIndex !== undefined && C.editingIndex >= 0)
                        ? C.editingIndex : ((window.App.Data.createdQuestions || []).length);
                    this.numTag(tag, (d.qSkin === 'board' || d.qSkin === 'tv') ? `第${idx + 1}問` : `Q${idx + 1}`);
                }
            }
        } else {
            document.querySelector('#creator-monitor-q-area > .qs-num')?.remove();
        }
        const isChoice = t.startsWith('choice') && !(C && C.oxMode) && t !== 'choice_dobon';
        if (!isChoice || !d.cSkin) return;
        preview.classList.add('cskin', 'cskin-' + d.cSkin);
        if (d.cPalette === 'four') preview.classList.add('cpal-four');
        document.querySelectorAll('#creator-form-container .choice-row').forEach((row, i) => {
            row.style.setProperty('--cs-btn', this.btnColor(d, i));
            const inp = row.querySelector('.choice-text-input');
            const card = this.isFaint(d.cBgColor) ? '#ffffff' : d.cBgColor;
            const tvText = d.cSkin === 'tv' ? 'var(--tv-face-text)' : null;
            if (inp) inp.style.setProperty('color', tvText || (d.cSkin === 'card' ? this.readable(card, d.cTextColor) : '#ffffff'), 'important');
            const lab = row.querySelector('.choice-label-text');
            if (lab) { lab.style.color = ''; lab.style.textShadow = ''; }
        });
    },

    // 作成画面: 写真＋字幕の時は、問題の枠の中に写真の場所を出す（押すと写真を選べる）
    // 作成画面の写真は問題文の枠の中の画像（App.QuestionImage の #qimg-inline）に一本化した
    renderCreatorPhoto: function () {
        document.getElementById('cs-photo')?.remove();
    },

    // デザインのパネル（テーマのタブ）に出す設定
    //   row: PC の「名前を左・操作を右の1行」（host_design.js dsRow）。3つまでの選択はこれで1行に
    //   on: その設定を出すか（design_keys.js）
    panelHtml: function (design, row, on) {
        // 他のタブと同じ切り替え（.ds-seg）とチェック（.ds-flag）。線のボタン・説明文は出さない（W7 2026-12-20 持ち主の決め）
        const seg = (items, grid) => `<div class="ds-seg cs-seg${grid ? ' cs-grid' : ''}" role="radiogroup">${items.join('')}</div>`;
        const card = window.App.DesignKeys.here(design).card; // ドボンのカードは、番組の型か、線だけの型の2つ
        const btn = (key, v, label) => {
            const on = (card && key === 'cSkin' && design[key] !== 'tv' ? '' : design[key] || '') === v;
            return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" data-cs-key="${key}" data-cs-val="${v}">${label}</button>`;
        };
        const chk = (key, label, def) => {
            const on = design[key] === undefined ? def : !!design[key];
            return `<label class="ds-flag"><input type="checkbox" data-cs-chk="${key}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
        };
        const rows = parseInt(design.gridRows) || 0, cols = parseInt(design.gridCols) || 0;
        const two = ((window.App.Themes.get(design.stage) || {}).tv || {}).cols === 2; // 決めていない時に2×2に並ぶテーマ（host_core.js StageCols）
        const arr = (rows === 2 && cols === 2) || (two && !(rows > 0 && cols > 0)) ? 'g22' : (rows === 1 && cols >= 3) ? 'row' : '';
        const arrBtn = (v, label) => `<button type="button" role="radio" aria-checked="${arr === v}" class="${arr === v ? 'on' : ''}" data-cs-arrange="${v}">${label}</button>`;
        const head = (t) => `<div class="ds-skin-h">${t}</div>`;
        const line = (t, items) => row ? row(t, `<div class="ds-seg" role="radiogroup" aria-label="${t}">${items.join('')}</div>`) : `${head(t)}
            ${seg(items)}`;
        return `
            ${on('cSkin') ? `${head('選択肢ボタンの形')}
            ${card ? seg([btn('cSkin', 'tv', '番組'), btn('cSkin', '', 'シンプル')]) : seg(this.SKINS.map(s => btn('cSkin', s.id, s.name)), true)}` : ''}
            ${on('cPalette') ? line('選択肢の色', [btn('cPalette', '', 'テーマ色'), btn('cPalette', 'four', '4色')]) : ''}
            ${on('arrange') ? line('選択肢の並び', [arrBtn('', '縦1列'), arrBtn('g22', '2×2'), arrBtn('row', '横1列')]) : ''}
            ${on('qSkin') ? `${head('問題文の見せ方')}
            ${seg(this.Q_SKINS.map(s => btn('qSkin', s.id, s.name)))}
            ${on('qNumBadge') && design.qSkin ? chk('qNumBadge', 'テロップ・ボードに問題番号', true) : ''}` : ''}
            ${on('bgFx') ? chk('bgFx', 'スタジオ照明の背景', false) : ''}`;
    },

    // 「枠・背景」の背景の欄 — 外枠と上部の帯（host_design.js から呼ぶ）
    frameHtml: function (design, colorSwatch) {
        if (!window.App.DesignKeys.on('stageFrame')) return '';
        const on = !!design.stageFrame;
        return `
            <label class="ds-flag"><input type="checkbox" data-cs-chk="stageFrame" ${on ? 'checked' : ''}><span>外枠と上部の帯</span></label>
            ${on ? `
                <div style="display:flex; gap:var(--ds-g, 6px); margin-top:var(--ds-mt, 8px); align-items:flex-start;">
                    <input type="text" data-key="frameTitle" value="${this.esc(design.frameTitle || '')}" placeholder="帯の文字" style="
                        flex:3 1 0; min-width:0; height:32px; padding:0 8px; background:#1b1b20; border:none; border-radius:6px; color:#fff; box-sizing:border-box; font-size:var(--fs-sm);">
                    ${colorSwatch('枠の色', 'frameColor').replace('background:transparent;', `background:${design.frameColor || this.accent(design)};`)}
                </div>` : ''}`;
    },

    wirePanel: function (body, design, onChange, renderBody) {
        body.querySelectorAll('button[data-cs-key]').forEach(b => {
            b.onclick = () => { design[b.dataset.csKey] = b.dataset.csVal; if (onChange) onChange(); renderBody(); };
        });
        body.querySelectorAll('input[data-cs-chk]').forEach(c => {
            c.onchange = () => {
                const k = c.dataset.csChk;
                design[k] = k === 'bgFx' ? (c.checked ? 'studio' : '') : c.checked;
                if (onChange) onChange();
                if (k === 'stageFrame') renderBody();
            };
        });
        body.querySelectorAll('button[data-cs-arrange]').forEach(b => {
            b.onclick = () => {
                const v = b.dataset.csArrange;
                if (v === 'g22') { design.gridRows = '2'; design.gridCols = '2'; }
                else if (v === 'row') { design.gridRows = '1'; design.gridCols = '4'; }
                else { const two = ((window.App.Themes.get(design.stage) || {}).tv || {}).cols === 2; design.gridRows = two ? '4' : ''; design.gridCols = two ? '1' : ''; }
                if (onChange) onChange();
                renderBody();
            };
        });
    },

    // テーマ選択のカードの小さな見本（ボタンの形が分かるように）
    miniHtml: function (t, d) {
        if (t.tv) return this.miniTv(t, d);
        const c = t.colors, sk = t.skin || {};
        const accent = t.accent;
        const col = (i) => sk.pal === 'four' ? this.FOUR[i] : accent;
        const q = sk.q === 'caption'
            ? `<div style="width:86%; border-radius:3px; overflow:hidden; background:${this.isFaint(c.qBgColor) ? '#f2efdc' : c.qBgColor};"><div style="height:9px;"></div><div style="background:#fff; color:#222; font-size:0.5rem; font-weight:bold; text-align:center;">お題</div></div>`
            : sk.q === 'telop'
            ? `<div style="width:100%; padding:2px 0; text-align:center; background:${this.isFaint(c.qBgColor) ? '#0d1626' : c.qBgColor}; border-top:1.5px solid ${accent}; border-bottom:1.5px solid ${accent}; color:${c.qTextColor}; font-size:0.56rem; font-weight:bold;">第1問</div>`
            : sk.q === 'board'
                ? `<div style="width:86%; border-radius:3px; overflow:hidden; background:${this.isFaint(c.qBgColor) ? '#fff' : c.qBgColor};"><div style="height:3px; background:${accent};"></div><div style="padding:1px 0; text-align:center; color:${c.qTextColor}; font-size:0.56rem; font-weight:bold;">第1問</div></div>`
                : `<div style="width:86%; padding:2px 0; text-align:center; border:1.5px solid ${c.qBorderColor}; background:${c.qBgColor}; color:${c.qTextColor}; font-size:0.56rem; font-weight:bold; border-radius:3px;">第1問</div>`;
        const one = (i) => {
            if (sk.c === 'button') return `<div style="flex:1; height:9px; border-radius:2px; background:linear-gradient(${col(i)}, color-mix(in srgb, ${col(i)} 65%, #000)); box-shadow:0 1.5px 0 #0006;"></div>`;
            if (sk.c === 'panel') return `<div style="flex:1; height:9px; border-radius:1px; background:linear-gradient(#2b3445, #0b0b0d); box-shadow:0 1px 0 ${col(i)};"></div>`;
            if (sk.c === 'capsule') return `<div style="flex:1; height:9px; clip-path:polygon(12% 0, 88% 0, 100% 50%, 88% 100%, 12% 100%, 0 50%); background:${col(i)}; padding:1px;"><div style="height:100%; clip-path:inherit; background:#0b1430;"></div></div>`;
            if (sk.c === 'card') return `<div style="flex:1; height:9px; border-radius:2px; background:linear-gradient(90deg, ${col(i)} 0 22%, ${this.isFaint(c.cBgColor) ? '#fff' : c.cBgColor} 22%); box-shadow:0 1px 2px #0004;"></div>`;
            return `<div style="flex:1; height:9px; border:1px solid ${c.cBorderColor}; background:${c.cBgColor}; border-radius:2px;"></div>`;
        };
        return `${q}<div style="display:flex; gap:3px; width:86%;">${one(0)}${one(1)}</div><div style="display:flex; gap:3px; width:86%;">${one(2)}${one(3)}</div>`;
    },
    // 番組の型の見本: モニターと同じ値（theme_presets.js の tv）で、板・札・行を小さく描く（d は選んでいる時の今の設計）
    //   cqh は入れ物の中の子で使う（入れ物そのものの gap などに書くと、外の大きな入れ物の高さで測られて札がはみ出た）
    miniTv: function (t, d) {
        const T = window.App.Themes, v = t.tv, now = d || T.plainOf(t.id, 0);
        const box = document.createElement('div');
        box.style.setProperty('--th-accent', now.accentColor || t.accent);
        box.style.setProperty('--th-bg', now.mainBgColor || t.colors.mainBgColor);
        T.setTvVars(box, { ...now, stage: t.id });
        const vars = this.esc(box.getAttribute('style'));
        const one = (i) => {
            const num = v.four ? this.FOUR[i] : 'var(--tv-num)', good = i === 1;
            return `<div style="height:${v.cols === 2 ? 25 : 12}cqh; min-width:0; display:flex; align-items:center; box-sizing:border-box; overflow:hidden; border-radius:${v.radius}; background:${good ? 'var(--tv-good)' : 'var(--tv-face)'}; box-shadow:${v.pixel ? '0 0 0 1cqh var(--tv-rim)' : '0 1.2cqh 0 var(--tv-depth)'};">
                <span style="${v.ball ? 'width:10cqh; height:10cqh; margin-left:1.4cqh; border-radius:50%;' : 'width:15cqh; height:100%;'} flex:none; display:flex; align-items:center; justify-content:center; background:${num}; color:var(--tv-num-text); font-size:8cqh; font-weight:bold;">${'ABCD'[i]}</span>
                <span style="flex:1; margin:0 5cqh; height:3.4cqh; border-radius:1cqh; background:${good ? 'var(--tv-good-text)' : 'var(--tv-face-text)'}; opacity:0.8;"></span></div>`;
        };
        const tag = `<span style="${v.sticker ? 'position:absolute; left:2cqh; top:-5cqh; height:10cqh; padding:0 3cqh; transform:rotate(-4deg);' : 'height:100%; padding:0 4cqh; flex:none;'} ${v.tate ? 'flex-direction:column; justify-content:center; padding:0 1.8cqh; font-size:6cqh; line-height:1.05;' : ''} ${v.slant ? 'clip-path:polygon(0 0, 100% 0, 86% 100%, 0 100%); padding-right:7cqh;' : ''}
            display:flex; align-items:center; background:var(--tv-tag); color:var(--tv-tag-text); ${v.tate ? '' : 'font-size:8cqh;'} font-weight:bold;">${v.tate ? '<b>第</b><b>1</b><b>問</b>' : '第1問'}</span>`;
        return `<div style="${vars} container-type:size; position:absolute; inset:0; background:${this.esc(T.stageBg({ stage: t.id })) || 'none'}; background-color:var(--th-bg);">
            <div style="height:100cqh; box-sizing:border-box; display:flex; flex-direction:column; justify-content:center; gap:5cqh; padding:0 4cqw;">
                <div style="position:relative; height:24cqh; box-sizing:border-box; display:flex; align-items:center; background:var(--tv-q); border:${v.chalk || v.pixel ? 1 : 2}cqh solid var(--tv-q-frame); border-radius:${v.radius}; box-shadow:0 0 0 0.6cqh var(--tv-q-rim), 0 1.6cqh 0 var(--tv-depth);">
                    ${tag}<span style="flex:1; margin:0 5cqw; height:4.4cqh; border-radius:1cqh; background:var(--tv-q-text); opacity:0.85;"></span></div>
                <div style="display:grid; grid-template-columns:repeat(${v.cols || 1}, minmax(0, 1fr)); gap:${v.cols === 2 ? '4cqh 2cqw' : '3cqh'};">${[0, 1, 2, 3].map(one).join('')}</div>
            </div></div>`;
    },
};

(function hookChoiceSkin() {
    const C = window.App.Creator;
    if (!C) return;
    const after = (name, fn) => {
        const orig = C[name];
        if (typeof orig !== 'function') return;
        C[name] = function () {
            const r = orig.apply(this, arguments);
            try { fn.apply(this, arguments); } catch (e) { console.warn('choice_skin hook', name, e); }
            return r;
        };
    };
    after('applyDesignToPreview', function () { App.ChoiceSkin.applyToCreator(); });
    after('renderForm', function () { setTimeout(() => App.ChoiceSkin.applyToCreator(), 0); });
    after('setPreviewSlide', function () { App.ChoiceSkin.applyToCreator(); });
    const QI = window.App.QuestionImage;
    if (QI && typeof QI.renderControl === 'function') {
        const orig = QI.renderControl.bind(QI);
        QI.renderControl = function () { const r = orig(); try { App.ChoiceSkin.applyToCreator(); } catch (e) { /* noop */ } return r; };
    }
})();
