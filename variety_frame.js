/* =========================================================
 * variety_frame.js — 「バラエティ枠」の画面型
 *
 * テレビのバラエティ番組のように、画面の枠を固定して、その中で
 *   ブリッジ（Q1）→ 写真と名前 → カウントダウン → 押したボタンが光る
 *   → 答えを大きく表示し、押したボタンに〇／×のスタンプ
 * と切り替える。デザインの design.layoutTemplate === 'frame' で有効
 * （択一のみ。ほかの形式は通常の画面のまま）。
 *
 * 問題ごとの写真（q.image）もここで扱う — 作成画面での追加・
 * 保存時の画像まとめ（App.SetImages）・通常の画面での表示。
 * =======================================================*/

window.App = window.App || {};

App.VarietyFrame = {
    get BUTTON_COLORS() { return window.App.ChoiceSkin.FOUR; },

    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    // バラエティ枠は「標準」の設定の組み合わせ（choice_skin.js）に一本化した。
    // 前に枠で作った問題は、ここで同じ見た目の設定に置き換えて標準の画面で描く。
    applies: function (q) {
        if (q && q.design && window.App.ChoiceSkin) window.App.ChoiceSkin.migrate(q.design);
        return false;
    },

    correctSet: function (q) {
        if (q.multiCorrect && Array.isArray(q.correct)) return new Set(q.correct.map(Number));
        const c = q.correctIndex !== undefined ? q.correctIndex : (Array.isArray(q.correct) ? q.correct[0] : q.correct);
        const n = parseInt(c);
        return new Set(isNaN(n) ? [] : [n]);
    },

    // 画面に注目させる「押された答え」— 1人が答える形式（早押し・指名・
    // 順番・ソロ）なら、その人の答え。全員同時なら null（人数を出す）
    focusAnswer: function (st, players) {
        const id = st && st.currentAnswerer;
        if (!id || !players || !players[id]) return null;
        const a = players[id].lastAnswer;
        if (a === null || a === undefined || a === '') return null;
        const n = parseInt(Array.isArray(a) ? a[0] : a);
        return isNaN(n) ? null : n;
    },

    counts: function (q, players) {
        const out = new Array(q.c.length).fill(0);
        Object.values(players || {}).forEach(p => {
            if (!p || p.lastAnswer === null || p.lastAnswer === undefined) return;
            const n = parseInt(p.lastAnswer);
            if (!isNaN(n) && n >= 0 && n < out.length) out[n]++;
        });
        return out;
    },

    // phase: 'bridge' | 'question' | 'answer'
    render: function (container, contentBox, q, st, phase, opts = {}) {
        if (!contentBox) return;
        const d = q.design || {};
        const e = (v) => this.esc(v);
        const st0 = st || {};
        const players = opts.players || (window.App.Viewer && window.App.Viewer._players) || {};
        if (container) {
            container.style.backgroundColor = d.mainBgColor || '#f4eef2';
            container.style.backgroundImage = d.bgImage ? `url(${d.bgImage})` : 'none';
            container.style.backgroundSize = 'cover';
            container.style.backgroundPosition = 'center';
        }
        const title = d.frameTitle || st0.programTitle || opts.title || (window.App.Creator && window.App.Creator.editingTitle) || '';
        const qIndex = (st0.qIndex || 0);
        const label = opts.label || st0.qNumLabel || `Q${window.App.RuleEngine.qNo(qIndex, st0.qNumBase)}`;
        const corr = this.correctSet(q);
        const focus = this.focusAnswer(st0, players);
        const isAnswer = phase === 'answer';
        // 全員同時の時は、各ボタンを選んだ人数を出す（誰も答えていなければ出さない）
        let counts = isAnswer && focus === null ? this.counts(q, players) : null;
        if (counts && !counts.some(n => n > 0)) counts = null;
        const correctIdx = [...corr][0];
        const correctText = correctIdx !== undefined ? (q.c[correctIdx] || '') : '';
        const correctColor = this.BUTTON_COLORS[(correctIdx || 0) % this.BUTTON_COLORS.length];

        const buttons = q.c.map((text, i) => {
            const color = this.BUTTON_COLORS[i % this.BUTTON_COLORS.length];
            const lit = focus === i;
            let stamp = '';
            if (isAnswer) {
                if (focus !== null && focus === i) stamp = corr.has(i) ? 'ok' : 'ng';
                else if (focus === null && corr.has(i)) stamp = 'ok';
            }
            const count = counts ? `<span class="vf-count">${counts[i]}人</span>` : '';
            return `<div class="vf-btn${lit ? ' vf-lit' : ''}" data-i="${i}" style="--vf-btn:${color};">
                <span class="vf-btn-text">${e(text)}</span>${count}
                ${stamp ? `<span class="vf-stamp vf-stamp-${stamp}"></span>` : ''}
            </div>`;
        }).join('');

        const showImage = phase !== 'bridge' && q.image;
        // ボタンの高さ — 作成画面で境目をドラッグした割合（layout_editor.js）
        const btnPct = window.App.LayoutEditor ? window.App.LayoutEditor.FRAME_BTN : 22;
        contentBox.innerHTML = `
            <div class="vf vf-phase-${phase}" style="--vf-frame:${d.frameColor || '#c9c94a'}; --vf-stage:${d.qBgColor && d.qBgColor !== 'transparent' && !String(d.qBgColor).startsWith('rgba') ? d.qBgColor : '#f2efdc'}; --vf-text:${d.qTextColor || '#222'};">
                <div class="vf-title">${e(title)}</div>
                <div class="vf-stage">
                    ${showImage ? `<img class="vf-img" src="${q.image}" alt="">` : ''}
                    ${phase === 'bridge' ? `<div class="vf-qnum">${e(label)}</div>` : ''}
                    ${isAnswer && correctText ? `<div class="vf-reveal" style="color:${correctColor};">${e(correctText)}</div>` : ''}
                </div>
                <div class="vf-caption">${phase === 'bridge' ? '' : e(q.q || '')}</div>
                <div class="vf-buttons" style="grid-template-columns:repeat(${Math.min(q.c.length, 4)}, 1fr); flex-basis:${btnPct}cqh;">${buttons}</div>
            </div>`;
        contentBox.style.flexDirection = '';
        contentBox.style.justifyContent = '';
        contentBox.style.alignItems = '';
        if (container) container.classList.add('vf-on');
    },

    // 答えている間に、答えた人のボタンだけ光らせる（描き直さない）
    updateLive: function (st, players, q) {
        if (!q || !this.applies(q)) return;
        const root = document.querySelector('#viewer-content .vf');
        if (!root || root.classList.contains('vf-phase-answer') || root.classList.contains('vf-phase-bridge')) return;
        const focus = this.focusAnswer(st, players);
        root.querySelectorAll('.vf-btn').forEach(b => b.classList.toggle('vf-lit', focus !== null && parseInt(b.dataset.i) === focus));
    },

    // 通常の画面でも、問題に写真があれば問題文の上に出す
    injectImage: function (contentBox, q) {
        if (!contentBox || !q || !q.image || this.applies(q)) return;
        if (contentBox.querySelector('.q-photo')) return;
        const area = contentBox.querySelector('.q-area') || contentBox.firstElementChild;
        if (!area) return;
        // 写真は枠の残りいっぱい（style_common.css .qimg-slot）— 入れ物の幅・高さの小さい方に、絵の縦横比のまま合わせる
        const slot = document.createElement('div');
        slot.className = 'qimg-slot';
        const img = document.createElement('img');
        img.className = 'q-photo';
        img.alt = '';
        const ratio = () => { if (img.naturalWidth && img.naturalHeight) img.style.setProperty('--qr', (img.naturalWidth / img.naturalHeight).toFixed(4)); };
        img.addEventListener('load', ratio, { once: true });
        img.src = q.image;
        if (img.complete) ratio();
        slot.appendChild(img);
        const hasText = !!area.textContent.trim();
        area.insertBefore(slot, area.firstChild);
        // 見た目の「画像の置き方」（文字が無い時は横に置かず、枠いっぱい）
        if (App.QuestionImage) App.QuestionImage.applyLayout(area, true, hasText ? q.design : { ...(q.design || {}), qImgLayout: '' });
        area.classList.toggle('qimg-text', hasText);
    },
};

/* ---------------------------------------------------------
 * 問題ごとの写真を、保存・配信の時に1か所へまとめる
 * （背景画像と同じく '@img:N' の参照にして、同じ画像は1回だけ送る）
 * ------------------------------------------------------- */
(function extendSetImages() {
    const SI = window.App.SetImages;
    if (!SI || SI._qImagePatched) return;
    SI._qImagePatched = true;
    const origPack = SI.pack.bind(SI);
    const origUnpack = SI.unpack.bind(SI);
    // 問題文の画像（q.image）・選択肢などの画像（q.cImg[]）・パネルの画像（q.panels[].img）
    SI.pack = function (questions) {
        const r = origPack(questions);
        const indexOf = {};
        r.images.forEach((v, i) => { indexOf[v] = i; });
        const ref = (v) => {
            if (typeof v !== 'string' || !v.startsWith('data:')) return v;
            if (indexOf[v] === undefined) { indexOf[v] = r.images.length; r.images.push(v); }
            return SI.PREFIX + indexOf[v];
        };
        r.questions = r.questions.map(q => {
            if (!q) return q;
            const out = { ...q, image: ref(q.image) };
            if (q.image === undefined) delete out.image;
            if (Array.isArray(q.cImg)) out.cImg = q.cImg.map(ref);
            if (Array.isArray(q.panels) && q.panels.some(p => p && p.img)) out.panels = q.panels.map(p => (p && p.img ? { ...p, img: ref(p.img) } : p));
            if (q.bgImage) out.bgImage = ref(q.bgImage);
            if (q.dk) out.dk = window.App.Deck.mapSrc(q.dk, ref); // フリーの画面に置いた画像
            return Object.assign(out, window.App.Place.mapSrc(out, ref)); // 「配置 › 自由」で置いた画像
        });
        return r;
    };
    SI.unpack = function (questions, images) {
        const list = origUnpack(questions, images);
        const imgs = images || [];
        const val = (v) => { const idx = SI.refIndex(v); return idx >= 0 ? (imgs[idx] || '') : v; };
        return list.map(q => {
            if (!q) return q;
            const out = { ...q };
            if (SI.refIndex(q.image) >= 0) out.image = val(q.image);
            if (Array.isArray(q.cImg)) out.cImg = q.cImg.map(val);
            if (Array.isArray(q.panels)) out.panels = q.panels.map(p => (p && p.img ? { ...p, img: val(p.img) } : p));
            if (q.dk) out.dk = window.App.Deck.mapSrc(q.dk, val);
            // この問題だけの背景は、その問題の見た目の背景として使う（モニター・出題者画面はそのまま design.bgImage を見る）
            if (q.bgImage) { out.bgImage = val(q.bgImage); out.design = { ...(out.design || {}), bgImage: out.bgImage }; }
            return Object.assign(out, window.App.Place.mapSrc(out, val));
        });
    };
})();

/* ---------------------------------------------------------
 * 作成画面：問題ごとの写真と「次の問題も同じ選択肢」
 * ------------------------------------------------------- */
App.QuestionImage = {
    current: null, // 編集中の問題の写真（data URL）
    bg: null,      // 編集中の問題だけの背景（data URL）— 見た目の「全体背景」で選ぶ。無ければセット全体の背景

    // この問題だけの背景を変えた時: PCのプレビューと見た目のパネルの小さなプレビューに反映
    bgChanged: function () {
        if (window.App.Creator) window.App.Creator.applyDesignToPreview();
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
    // 作成画面のプレビュー（PC）の背景を、この問題だけの背景に
    applyBgToPreview: function () {
        const pv = document.getElementById('creator-monitor-preview');
        const M = window.App.CreatorMobile;
        if (!pv || !this.bg || (M && M.isMobile())) return;
        pv.style.backgroundImage = `url(${this.bg})`;
        pv.style.backgroundSize = 'cover';
        pv.style.backgroundPosition = 'center';
    },

    // 問題文の右の画像の印から。入れた画像の 変更・削除
    menu: async function ({ img, setImg }) {
        const btns = [{ label: img ? '問題の画像を変更' : '問題の画像を入れる', value: 'img', kind: 'plain' }];
        if (img) btns.push({ label: '問題の画像を削除', value: 'unimg', kind: 'plain' });
        btns.push({ value: null, kind: 'cancel' });
        const pick = await window.App.Dialog.choose('', btns, { title: '問題文', list: true });
        if (pick === 'img') window.App.ItemImage.pick((url) => setImg(url), 1000, 1000);
        else if (pick === 'unimg') setImg(null);
    },
    moreButton: function (cls) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = cls;
        b.setAttribute('aria-label', '問題の画像');
        b.innerHTML = window.App.Icons ? window.App.Icons.svg('image', 20) : '画像'; // 画像の印（前は「…」）
        return b;
    },

    supports: function () {
        const t = (window.App.Creator && window.App.Creator.currentType) || '';
        // パネル指名・パネルは問題文の画像を出す所が無い（パネルの画像は別に用意する）
        const PB = window.App.PanelBoard;
        if (PB && PB.active) return false;
        return !!t && t !== 'numgame' && t !== 'blackjack';
    },

    // 問題文の欄の中に画像を入れる（行内）— 画像があれば文字の上に、無ければ文字の下に小さな「画像を入れる」。
    // 置き方は見た目の「問題文」（qImgLayout）。PCのプレビューはモニターと同じ並びで見せる
    renderControl: function () {
        document.querySelector('#creator-outside-opts .qimg-ctl')?.remove(); // 以前のプレビュー下のボタン
        const qa = document.getElementById('creator-monitor-q-area');
        const qt = document.getElementById('question-text');
        let box = document.getElementById('qimg-inline');
        if (!qa || !qt || !this.supports()) { box?.remove(); if (qa) this.applyLayout(qa, false); return; }
        if (!box) { box = document.createElement('div'); box.id = 'qimg-inline'; }
        const has = !!this.current;
        const icon = window.App.Icons ? window.App.Icons.svg('image', 16) : '';
        box.className = has ? 'has-img' : 'no-img';
        box.innerHTML = has
            ? `<img class="q-photo qimg-img" src="${this.current}" alt="">
               <div class="qimg-tools"><button type="button" class="qimg-pick">${icon}<span>変更</span></button><button type="button" class="qimg-clear">削除</button></div>`
            : `<button type="button" class="qimg-pick qimg-add" title="画像を入れる" aria-label="画像を入れる">${icon}<span>画像を入れる</span></button>`;
        box.insertAdjacentHTML('beforeend', '<input type="file" accept="image/*" class="qimg-input" style="display:none !important;">');
        // 画像は文字の上、「画像を入れる」は文字の下
        if (has) qa.insertBefore(box, qt); else qt.after(box);
        this.applyLayout(qa, has);
        const input = box.querySelector('.qimg-input');
        box.querySelector('.qimg-pick').onclick = (e) => { e.stopPropagation(); input.click(); };
        input.onchange = (ev) => {
            const f = ev.target.files[0];
            if (!f) return;
            const done = (url) => { this.current = url; this.renderControl(); window.App.CreatorMobile && window.App.CreatorMobile.renderSheetStage && window.App.CreatorMobile.renderSheetStage(); };
            if (window.App.Themes && window.App.Themes.compressImage) window.App.Themes.compressImage(f, 1000, 1000, 0.8).then(done);
            else { const r = new FileReader(); r.onload = (x) => done(x.target.result); r.readAsDataURL(f); }
        };
        const clr = box.querySelector('.qimg-clear');
        if (clr) clr.onclick = (e) => { e.stopPropagation(); this.current = null; this.renderControl(); };
    },

    // 見た目の「画像の置き方」を問題文の枠に（モニター .q-area・作成画面のプレビュー共通）
    //   写真はいつも枠の残りいっぱいなので、大きさ（小・中・大）と「大きく」はやめた（前に「大きく」を選んだセットは「文字の上」— 2026-12-30 持ち主）
    applyLayout: function (el, has, design) {
        const d = design || window.App.Data.currentDesign || {};
        ['qimg-top', 'qimg-side', 'qimg-big', 'qimg-small', 'qimg-large'].forEach(c => el.classList.remove(c));
        if (!has) return;
        el.classList.add(d.qImgLayout === 'side' ? 'qimg-side' : 'qimg-top');
    },
};

(function hookCreatorForImages() {
    const C = window.App.Creator;
    if (!C) return;
    const after = (name, fn) => {
        const orig = C[name];
        if (typeof orig !== 'function') return;
        C[name] = function () {
            const r = orig.apply(this, arguments);
            try { const v = fn.call(this, r, arguments); if (v !== undefined) return v; } catch (e) { console.warn('variety_frame hook', name, e); }
            return r;
        };
    };
    const QI = App.QuestionImage;
    after('getData', function (q) {
        if (q) { q.image = QI.current || null; q.bgImage = QI.bg || null; q.put = App.Place.own || null; } // null で、外した写真・背景・この問題だけの配置も消える
        return q;
    });
    after('_readFormDataForPreview', function (q) {
        if (q) { q.image = QI.current || null; q.bgImage = QI.bg || null; q.put = App.Place.own || null; }
        return q;
    });
    after('edit', function (_, args) {
        const q = (window.App.Data.createdQuestions || [])[args[0]];
        QI.current = (q && q.image) || null;
        QI.bg = (q && q.bgImage) || null;
        App.Place.own = (q && q.put) || null;
        QI.renderControl();
    });
    after('resetForm', function () { QI.current = null; QI.bg = null; App.Place.own = null; QI.renderControl(); });
    after('init', function () { QI.current = null; QI.bg = null; App.Place.own = null; });
    after('renderForm', function () { QI.renderControl(); });
    // 見た目を変えた時・描き直した時も、問題文の枠の画像の置き方を合わせる
    after('applyDesignToPreview', function () { QI.renderControl(); QI.applyBgToPreview(); });
})();
