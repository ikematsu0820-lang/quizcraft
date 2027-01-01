/* =========================================================
 * host_design.js (v90: WYSIWYG Preview Calibration)
 * =======================================================*/

App.Design = {
    _activeDesignTab: 'theme',
    _dsCollapsed: true, // PC: 見出しは最初たたんでおく（host_creator.js resetPanels）

    // オブジェクト選択 — プレビュー内の要素（問題文/選択肢/全体背景、正解
    // 表示中はその正解ボックス）をタップすると、テキスト/オブジェクト
    // タブの中身がそのオブジェクトに関係する項目だけに絞り込まれる。
    // 選択操作自体（クリック配線・ハイライト）は host_creator.js 側
    // （プレビューの実体を持つ）で行い、ここでは選択状態と、状態に応じた
    // 絞り込みロジック・妥当性チェックだけを持つ。
    _selectedObject: 'question', // 'question' | 'choices' | 'background' | 'reveal'

    _hasChoicesObject: function () {
        if (window.App.Creator && window.App.Creator.currentType === 'sort' && window.App.Creator.rankPick === 'rl') return false; // ルーレットの盤の色と字は決まっている（roulette.css）
        const t = (window.App.Creator && window.App.Creator.currentType) || '';
        return t.startsWith('choice') || t === 'sort' || t.startsWith('multi') || t.startsWith('ranking') || t.startsWith('assoc');
    },

    // 正解表示の色（revealTextColor/revealBorderColor/revealBgColor）が
    // 実際に効くタイプだけ — 択一/ダウト（金色ハイライト）・多答/連想
    // （緑ハイライト）は状態ごとの決め打ち配色が"正解表示"の演出そのもの
    // なので対象外、数字予想（ブラックジャック）は固定の正解がなく色を
    // 塗る対象がない。一問一答/文字パネル/並べ替えだけ、シンプルな
    // 枠＋背景＋文字色のボックスとして表示される。
    _revealColorApplies: function () {
        const t = (window.App.Creator && window.App.Creator.currentType) || '';
        return t.startsWith('free') || t.startsWith('assoc') || t === 'letter_select' || t === 'sort';
    },

    // 選択中のオブジェクトが今の状況（問題タイプ・正解表示のON/OFF）で
    // 実在しなければ、素直に「問題文」へフォールバックする。
    _normalizedSelection: function () {
        let sel = this._selectedObject || 'question';
        if (sel === 'choices' && !this._hasChoicesObject()) sel = 'question';
        if (sel === 'reveal' && !(window.App.Creator && window.App.Creator._previewRevealOn && this._revealColorApplies())) sel = 'question'; // 正解の色が決まっている形式は選べない
        // 一問一答で「タイトルを追加」がオンの時だけタイトルを選べる
        const c = window.App.Creator;
        if (sel === 'qtitle' && !(c && c.titleEnabled && (c.currentType || '').startsWith('free'))) sel = 'question';
        return sel;
    },

    // 文字サイズの小/中/大 — 問題文・選択肢・正解・一問一答のタイトルで
    // 共通（以前は部品ごとに「中」の大きさが違っていた）
    FONT_SIZES: [
        { v: '4vh', t: '小' },
        { v: '6vh', t: '中' },
        { v: '9vh', t: '大' },
        { v: '13vh', t: '特大' },
        { v: '18vh', t: '最大' },
    ],

    // 以前の部品ごとの値を、同じ呼び名（小/中/大）の共通の大きさに読み替え、
    // 未設定のものは全部「中」にする（「自動」を選んだもの = '' はそのまま）
    normalizeFontSizes: function (design) {
        if (!design) return design;
        const Q = { '3.5vh': '4vh', '5vh': '6vh', '8vh': '9vh' };
        const C = { '2.5vh': '4vh', '3.5vh': '6vh', '5vh': '9vh' };
        const T = { '3vh': '4vh', '4.5vh': '4vh', '6.5vh': '9vh' };
        design.qFontSize = Q[design.qFontSize] || design.qFontSize || '6vh';
        design.cFontSize = C[design.cFontSize] || design.cFontSize || '6vh';
        design.qTitleFontSize = T[design.qTitleFontSize] || design.qTitleFontSize || '6vh';
        const MID = { revealFontSize: '6vh', bridgeFontSize: '10vw', titleFontSize: '5vw', resultNameSize: '9vh' };
        Object.keys(MID).forEach(k => { if (design[k] === undefined || design[k] === null) design[k] = MID[k]; });
        return design;
    },

    // デザインの「タイマー」タブの見本 — 10秒を繰り返し数える
    _timerDemoId: null,
    // タイマーの見本 — 演出タブを開いている間、作成画面のプレビュー（問題の画面）の
    // 上で実際の位置・大きさに動かして見せる。タブを閉じたら消す。
    _previewTimerLayer: function (create) {
        const preview = document.getElementById('creator-monitor-preview');
        let layer = document.getElementById('creator-timer-layer');
        if (!create) { layer?.remove(); return null; }
        if (!preview) return null;
        if (!layer) {
            layer = document.createElement('div');
            layer.id = 'creator-timer-layer';
            layer.className = 'tv-host';
            layer.style.cssText = 'position:absolute; inset:0; pointer-events:none; z-index:50;';
            preview.appendChild(layer);
        }
        return layer;
    },
    _startTimerDemo: function (box, design) {
        if (this._timerDemoId) { clearInterval(this._timerDemoId); this._timerDemoId = null; }
        if (!box || !window.App.TimerView) { this._previewTimerLayer(false); return; }
        const C = window.App.Creator;
        const total = 10000;
        const t0 = Date.now();
        const tick = () => {
            // 演出タブが見えなくなったら止める（スマホは閉じても部品が隠れた所に残るので isConnected だけでは止まらない）
            if (!box.isConnected || !box.offsetParent) { clearInterval(this._timerDemoId); this._timerDemoId = null; this._previewTimerLayer(false); return; }
            const elapsed = (Date.now() - t0) % (total + 1500);
            const remain = Math.max(0, total - elapsed);
            // タイマーが出るのは問題の画面だけ
            const onQuestion = !C || !C.previewSlide || C.previewSlide === 'question';
            const layer = this._previewTimerLayer(onQuestion);
            if (layer) {
                if (window.App.Themes) window.App.Themes.applyToElement(layer, design);
                window.App.TimerView.render(layer, design, remain, total);
            }
        };
        tick();
        this._timerDemoId = setInterval(tick, 100);
    },

    selectObject: function (obj) {
        this._selectedObject = obj;
        if (window.App.Creator) {
            // Highlight regardless of which inline panel is currently
            // showing (the preview itself is always visible above it) —
            // only the panel content re-render is gated to デザイン, since
            // that's the only thing this selection actually filters.
            window.App.Creator.highlightSelectedObject();
            const M = window.App.CreatorMobile;
            if (window.App.Creator.activeInlinePanel === 'design' || (M && M._sheet === 'design')) {
                window.App.Creator.renderActivePanelContent('design');
            }
        }
    },

    defaults: {
        mainBgColor: "#0a0a0a",
        qTextColor: "#ffffff",
        qBgColor: "rgba(255, 255, 255, 0.05)",
        qBorderColor: "#c9a24a", // 標準は金（水色と金が混ざっていた 2026-12-28 持ち主）
        qFontSize: "6vh", // 中 — 小/中/大は FONT_SIZES（全部品共通）
        // 問題文の「枠」自体の大きさ（文字サイズとは別）— 空文字なら
        // これまで通り中身に合わせた自動の高さ（＝小）。中/大はそこから
        // 明示的に高さを大きくする。see BOX_SIZE_OPTS.
        qBoxSize: "",
        cTextColor: "#a0a0a0",
        cBgColor: "transparent",
        cBorderColor: "#333333",
        // 文字サイズは全部「中」が既定
        cFontSize: "6vh",
        qTitleFontSize: "6vh",
        revealFontSize: "6vh",
        bridgeFontSize: "10vw",
        titleFontSize: "5vw",
        resultNameSize: "9vh",
        align: "center",
        cAlign: "left",
        layout: "top",
        bgmThinking: "",
        seQNum: "",
        seResult: "",
        seButton: "",
        seCorrect: "",
        seWrong: "",
        seBuzz: "",
        seFlip: "",
        seTick: "",
        seTimeUp: "",
        seDrumroll: "",
        seFanfare: "",
        // 正解表示（reveal）専用の配色 — 未設定なら問題文側の色にフォール
        // バックする（viewer.js / renderPreviewReveal 両方）ので、既存の
        // デザインは何も変わらないまま、正解表示オブジェクトを選んで
        // 触った時だけ独自に上書きできる。
        revealTextColor: "",
        revealBorderColor: "",
        revealBgColor: "",
        revealLayout: "center"
    },

    // サウンドのデフォルト — one fixed default for the 4 サウンド fields,
    // shared app-wide (Firebase, not per-browser/per-account), so every new
    // question/set on any device starts with the same sounds. Now
    // read-only from the Creator's side (no more "save these 4 as the
    // default" button — サウンドライブラリ replaced the old per-question
    // upload flow this was designed around); still preloaded as early as
    // possible so App.Creator.init()/loadSet() can read it synchronously.
    _soundKeys: ['bgmThinking', 'seQNum', 'seResult', 'seButton', 'seCorrect', 'seWrong'],
    _cachedAppDefaultSounds: null,

    preloadAppDefaultSounds: function () {
        if (!window.db) return;
        window.db.ref('app_defaults/sounds').once('value')
            .then(snap => { this._cachedAppDefaultSounds = snap.val() || {}; })
            .catch(() => { this._cachedAppDefaultSounds = this._cachedAppDefaultSounds || {}; });
    },

    // this.defaults, with the app-wide サウンドのデフォルト overlaid on
    // top (from the preload cache — synchronous, may be empty if the
    // preload hasn't resolved yet) — the base a brand-new question's/set's
    // design should start from.
    defaultsWithSavedSounds: function () {
        const base = { ...this.defaults };
        const saved = this._cachedAppDefaultSounds;
        if (saved) this._soundKeys.forEach(k => { if (saved[k]) base[k] = saved[k]; });
        return base;
    },

    // カラーパレット — 6 curated 5×4 palettes shown as an accordion in the
    // color-picker popup, so choosing a color is "pick a tile" instead of
    // hunting around a full color wheel every time.
    _colorPalettes: [
        { name: '1. ビビッド / 定番色', colors: ['#FF0000', '#FF3333', '#FF5722', '#FF7043', '#FF9800', '#FFC107', '#FFEB3B', '#CDDC39', '#8BC34A', '#4CAF50', '#009688', '#00BCD4', '#03A9F4', '#2196F3', '#3F51B5', '#673AB7', '#9C27B0', '#E91E63', '#FF4081', '#F44336'] },
        { name: '2. パステル / ライト', colors: ['#FFCDD2', '#F8BBD0', '#FCE4EC', '#FF80AB', '#FF4081', '#FFE0B2', '#FFF9C4', '#FFFDE7', '#FFF59D', '#FFE082', '#DCEDC8', '#C8E6C9', '#B2DFDB', '#A7FFEB', '#B9F6CA', '#B3E5FC', '#BBDEFB', '#C5CAE9', '#D1C4E9', '#E1BEE7'] },
        { name: '3. ダーク / ディープ', colors: ['#4A0000', '#5C0606', '#7A0C0C', '#4E342E', '#3E2723', '#4D3800', '#5D4037', '#33691E', '#1B5E20', '#004D40', '#00363A', '#01579B', '#0D47A1', '#1A237E', '#0A192F', '#311B92', '#4A148C', '#880E4F', '#212121', '#121212'] },
        { name: '4. ネオン / サイバー', colors: ['#FF0055', '#FF1493', '#FF007F', '#FF00AA', '#F000FF', '#FF3F00', '#FF6600', '#FF9900', '#FFCC00', '#FFFF00', '#CCFF00', '#76FF03', '#00FF66', '#00FF99', '#00FFCC', '#00FFFF', '#00CCFF', '#0099FF', '#7DF9FF', '#B000FF'] },
        { name: '5. モノトーン / グレースケール', colors: ['#FFFFFF', '#F5F5F5', '#EEEEEE', '#E0E0E0', '#D6D6D6', '#CCCCCC', '#BDBDBD', '#AAAAAA', '#9E9E9E', '#8D8D8D', '#757575', '#616161', '#545454', '#424242', '#303030', '#2C2C2C', '#212121', '#1A1A1A', '#0F0F0F', '#000000'] },
        { name: '6. リッチ / メタリック＆アース', colors: ['#D4AF37', '#FFD700', '#E5C158', '#C5A059', '#AA771C', '#CD7F32', '#B87333', '#C38B5F', '#A0522D', '#8B4513', '#E5E4E2', '#D9D9D9', '#B0C4DE', '#778899', '#4F6D7A', '#1B365D', '#0B2545', '#134E5E', '#1A4329', '#58111A'] },
    ],

    // 問題文の位置 — normalizes legacy values ('standard'/'split') saved by
    // older sets to the current 4-direction vocabulary.
    normalizeLayout: function (v) {
        if (v === 'standard') return 'top';
        if (v === 'split') return 'right';
        // 'center' は一問一答だけの選択肢（選択肢エリアが無いので画面中央に
        // 問題文を置ける）— 他の形式では描画側で top 扱いにする。
        if (['top', 'bottom', 'left', 'right', 'center'].includes(v)) return v;
        return 'top';
    },

    // Compact デザイン panel for the Creator's inline action-bar system
    // (mirrors App.Config's renderInlineXxx pattern: render into a given
    // container, mutate `design` directly on every change, no confirm
    // step). Only the core per-question visual fields — title/qnumber
    // reveal-card styling (prodDesign) is intentionally left out, per the
    // request to drop that entirely.
    // Native <input type=color> only accepts strict #rrggbb — fall back to
    // a neutral swatch color for values like "transparent"/rgba(...)/"" so
    // opening the picker doesn't silently coerce those to black.
    _toHexOrDefault: function (value, fallback = '#000000') {
        return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : fallback;
    },

    renderInlineChooser: function (container, design, onChange) {
        if (!container) return;
        design.layout = this.normalizeLayout(design.layout);
        this.normalizeFontSizes(design);

        // Compact color swatches, 3-5 per row (no hex text field taking up
        // room — the current value is still available as a hover tooltip).
        // Tapping opens the palette picker popup (_openColorPickerModal)
        // instead of the native OS color wheel — there's no format
        // constraint here (unlike <input type=color>) so the swatch can
        // just show the raw value (hex/rgba/'transparent') directly.
        // `extraHtml` renders below the caption — used by the オブジェクト
        // tab to merge each field's 透明 toggle / 全体背景's image button
        // directly into its own swatch instead of a separate section.
        // PC（右の欄）は、名前を左・操作を右の1行（ルールのタブ・スマホと同じ形。プルダウンは使わない 2026-12-29 持ち主）
        const pcRows = !document.getElementById('creator-view')?.classList.contains('cm-on');
        let secSel = null; // PC: いま描いている区切り（問題文・選択肢・共通の背景）
        const SEC_TITLES = () => ({ question: '問題文', qtitle: 'タイトル', choices: choicesLabel, background: '共通の背景', reveal: '正解発表' });
        // 見出しと重なる言葉を削る（「問題文」の下の「問題枠」→「枠」、「選択肢」の下の「選択肢の高さ」→「高さ」）
        const shortLabel = (label0) => {
            // 呼び名を「文字」の行とそろえる（文字色→色、サイズ→大きさ）
            const label = label0 === '文字色' ? '色' : String(label0).replace(/サイズ$/, '大きさ');
            const t = secSel ? SEC_TITLES()[secSel] : '';
            if (!t) return label;
            for (const h of [t, t.replace(/文$/, '')]) {
                if (h && label.startsWith(h) && label.length > h.length) return label.slice(h.length).replace(/^の/, '');
            }
            return label;
        };
        // PC: まとまりの中身は薄い面に（2026-12-31 持ち主「B 薄い面で分ける」）。スマホは今のまま
        const face = (h) => pcRows && h.trim() ? `<div class="ds-card">${h}</div>` : h;
        const dsRow = (label, inner) => `<div class="ds-row"><span class="ds-row-l">${label}</span><div class="ds-row-c">${inner}</div></div>`;
        const chev = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
        const escAttr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        // 横の切り替えが行に収まるか（14pxの字・左右の余白）。収まらない物は今の値と ›
        const segFits = (opts) => opts.length <= 4 && opts.reduce((n, o) => n + String(o.t).length * 14 + 18, 0) <= 205;
        const colorSwatch = (label, key, extraHtml = '') => pcRows
            ? dsRow(shortLabel(label), `<button type="button" class="ds-chip" data-color-swatch-key="${key}" data-color-swatch-label="${label}" title="${label}" aria-label="${label}" style="background:${design[key] || 'transparent'};"></button>${extraHtml}`)
            : `
            <div class="ds-swatch ds-cell" style="display:flex; flex-direction:column; align-items:center; gap:3px;">
                <button type="button" data-color-swatch-key="${key}" data-color-swatch-label="${label}" title="${design[key] ?? ''}" style="
                    width:100%; height:32px; box-sizing:border-box; padding:0; border:var(--ds-sw-bd, 1px solid #3a3a42); border-radius:6px; cursor:pointer;
                    background:${design[key] || 'transparent'};
                "></button>
                <span style="font-size:var(--fs-sm); color:#8b8b95; white-space:nowrap;">${label}</span>
                ${extraHtml}
            </div>
        `;
        const colorRow = (items) => `
            <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 8px); flex-wrap:wrap;">
                ${items.map(([label, key, extra]) => colorSwatch(label, key, extra || '')).join('')}
            </div>
        `;

        // Compact 3-per-row variants (control on top, small caption below —
        // matches colorSwatch's look) used to fit 文字色/サイズ/配置 in one
        // row for 問題文 and 選択肢 each.
        // Fixed 32px height (box-sizing:border-box) on all 3 of these so
        // the color swatch/size field/align select line up exactly, even
        // though a <select> and an <input> render their content slightly
        // differently by default.
        const CONTROL_HEIGHT = '32px';
        const miniText = (label, key) => pcRows
            ? dsRow(shortLabel(label), `<input type="text" data-key="${key}" value="${design[key] ?? ''}" class="ds-row-in">`)
            : `
            <div class="ds-mini ds-cell" style="display:flex; flex-direction:column; align-items:center; gap:3px;">
                <input type="text" data-key="${key}" value="${design[key] ?? ''}" style="
                    width:100%; height:${CONTROL_HEIGHT}; min-height:${CONTROL_HEIGHT}; margin:0; padding:0 4px; background:#1b1b20; border:1px solid #3a3a42;
                    border-radius:6px; color:#fff; font-size:var(--fs-sm); text-align:center; box-sizing:border-box;
                ">
                <span style="font-size:var(--fs-sm); color:#8b8b95; white-space:nowrap;">${label}</span>
            </div>
        `;
        const miniSelect = (label, key, options) => {
            if (!pcRows) return miniSelectOld(label, key, options);
            const cur = design[key] ?? '';
            const on = options.find(o => String(o.v) === String(cur)) || options[0];
            if (segFits(options)) {
                return dsRow(shortLabel(label), `<div class="ds-seg" role="radiogroup" aria-label="${label}">${options.map(o => `<button type="button" role="radio" aria-checked="${o === on}" class="${o === on ? 'on' : ''}" data-ds-key="${key}" data-ds-val="${escAttr(o.v)}">${o.t}</button>`).join('')}</div>`);
            }
            return dsRow(shortLabel(label), `<button type="button" class="ds-pick${on && /^(なし|表示なし|テーマ標準)$/.test(on.t) ? ' is-none' : ''}" data-ds-pick="${key}" data-ds-title="${escAttr(shortLabel(label))}" data-ds-opts="${escAttr(JSON.stringify(options.map(o => [String(o.v), String(o.t)])))}"><span>${on ? on.t : ''}</span>${chev}</button>`);
        };
        const miniSelectOld = (label, key, options) => `
            <div class="ds-mini ds-cell" style="display:flex; flex-direction:column; align-items:center; gap:3px;">
                <select data-key="${key}" style="
                    width:100%; height:${CONTROL_HEIGHT}; min-height:${CONTROL_HEIGHT}; margin:0; padding:0 2px; background:#1b1b20; border:1px solid #3a3a42;
                    border-radius:6px; color:#fff; font-size:var(--fs-sm); box-sizing:border-box;
                ">
                    ${options.map(o => `<option value="${o.v}" ${(design[key] ?? '') === o.v ? 'selected' : ''}>${o.t}</option>`).join('')}
                </select>
                <span style="font-size:var(--fs-sm); color:#8b8b95; white-space:nowrap;">${label}</span>
            </div>
        `;
        // PC の「文字」— 小さな操作だけを1行に並べる（2026-12-18 持ち主の指示。Figma / Keynote の形）
        //   色はチップ、サイズ・向きは切り替え、左右・上下は図の3連ボタン。名前は下に書かず、押す前に出る小さな札（title）で
        const pcInspector = !document.getElementById('creator-view')?.classList.contains('cm-on');
        const escA = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
        const chip = (label, key) => `<button type="button" class="ds-chip" data-color-swatch-key="${key}" data-color-swatch-label="${label}" title="${label}" aria-label="${label}" style="background:${escA(design[key] || 'transparent')};"></button>`;
        const seg = (label, key, opts, def) => {
            const v = design[key];
            const cur = (v === undefined || v === null || v === '') && def !== undefined ? def : (v ?? ''); // 空は既定（左右の中央など）
            return `<div class="ds-seg" role="radiogroup" title="${label}" aria-label="${label}">${opts.map(o =>
                `<button type="button" role="radio" aria-checked="${cur === o.v}" class="${cur === o.v ? 'on' : ''}" data-ds-key="${key}" data-ds-val="${o.v}" ${o.tip ? `title="${o.tip}" aria-label="${o.tip}"` : ''}>${o.t}</button>`).join('')}</div>`;
        };
        const ico = (d) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
        const H_ICONS = [
            { v: 'left', tip: '左寄せ', t: ico('<path d="M2.5 4h11M2.5 8h7M2.5 12h9"/>') },
            { v: 'center', tip: '中央', t: ico('<path d="M2.5 4h11M4.5 8h7M3.5 12h9"/>') },
            { v: 'right', tip: '右寄せ', t: ico('<path d="M2.5 4h11M6.5 8h7M4.5 12h9"/>') },
        ];
        const V_ICONS = [
            { v: '', tip: '上', t: ico('<path d="M2.5 2.5h11"/><rect x="5.5" y="5" width="5" height="5" rx="1"/>') },
            { v: 'middle', tip: '上下の中央', t: ico('<path d="M2.5 8h2M11.5 8h2"/><rect x="5.5" y="5.5" width="5" height="5" rx="1"/>') },
            { v: 'bottom', tip: '下', t: ico('<path d="M2.5 13.5h11"/><rect x="5.5" y="6" width="5" height="5" rx="1"/>') },
        ];
        const SIZE3 = this.FONT_SIZES.slice(0, 3);
        const ihead = (t) => secSel && OBJECT_TITLES[secSel] === t ? '' : `<div class="ds-ihead">${t}</div>`;
        // 音量（D12）— BGMと効果音を別々に。空は100
        const VOL_OPTS = [{ v: '', t: '100' }, { v: '75', t: '75' }, { v: '50', t: '50' }, { v: '25', t: '25' }, { v: '0', t: '消す' }];
        const ALIGN_OPTS = [{ v: 'left', t: '左寄せ' }, { v: 'center', t: '中央' }, { v: 'right', t: '右寄せ' }];
        // 問題文の文字サイズ — px の自由入力だと大きさを毎回手探りする
        // ことになるので、Wordのフォントサイズのように選ぶだけのプリ
        // セットにする。文字サイズと「枠の大きさ」（BOX_SIZE_OPTS）は
        // 別の設定 — 混同しないよう、ここに行数の話は含めない。
        // 文字の小/中/大は、問題文・選択肢・正解・タイトルで共通の大きさ
        // （App.Design.FONT_SIZES）— 形式や部品によって意味が変わらないように
        const Q_SIZE_OPTS = this.FONT_SIZES;
        // 問題文の上下位置（枠を「中/大」にした時に効く）
        const V_ALIGN_OPTS = [{ v: '', t: '上' }, { v: 'middle', t: '中央' }, { v: 'bottom', t: '下' }];
        // 一問一答のタイトル（問題文の上）の文字サイズ
        const Q_TITLE_SIZE_OPTS = this.FONT_SIZES;
        // 正解表示の文字サイズ — 自動＝正解の長さで決める（従来どおり）
        const REVEAL_SIZE_OPTS = [{ v: '', t: '自動' }].concat(this.FONT_SIZES);
        // 選択肢の文字サイズも同じ理由でプリセット化。
        const C_SIZE_OPTS = this.FONT_SIZES;
        // 問題文の「枠」自体の大きさ（文字サイズとは別） — 小＝これまで
        // 通りの自動の高さ（前回の枠の大きさ）、中＝その約2倍、大＝約3倍。
        const BOX_SIZE_OPTS = [
            { v: '', t: '小' },
            { v: '40vh', t: '中' },
            { v: '60vh', t: '大' },
        ];

        const gridSummary = () => {
            const r = parseInt(design.gridRows) || 0;
            const c = parseInt(design.gridCols) || 0;
            const s = r > 0 && c > 0 ? { rows: r, cols: c } : window.App.ItemGrid.shape(); // 決めていない時も、今モニターに出る数を見せる（「自動」とは書かない 2026-12-31 持ち主）
            return `${s.rows}行 × ${s.cols}列`;
        };

        // A plain (non-interactive) label sized to sit in the same row as
        // colorSwatch/miniText/miniSelect — the row itself centers it
        // vertically against their (control + caption) height.
        const rowLabel = (text) => (secSel && OBJECT_TITLES[secSel] === text) ? '' : pcRows ? `<div class="ds-ihead">${text}</div>` : `
            <div class="ds-rowlabel" style="flex:0 0 34px; display:flex; align-items:center; justify-content:center;">
                <span style="font-size:var(--fs-sm); color:#8b8b95; font-weight:400; white-space:nowrap;">${text}</span>
            </div>
        `;

        // 連想の項目は「選択肢」ではなく「ヒント」なので文言だけ
        // 差し替える — グリッド設定自体は択一/並べ替え/多答/連想の
        // どのタイプにも共通で効く（#creator-choices-list を使う全タイプ、
        // applyDesignToPreview 側）。
        const isAssoc = ((window.App.Creator && window.App.Creator.currentType) || '').startsWith('assoc');
        const isPanel = !!(window.App.PanelBoard && window.App.PanelBoard.active && (document.getElementById('pb-list') || document.getElementById('pbq-board')));
        // 並べ替えは「項目」、順位予想は「候補」、カードは「カード」（作る画面の呼び名とそろえる 2026-12-24 確認 33）
        const ct = (window.App.Creator && window.App.Creator.currentType) || '';
        const isSortT = ct === 'sort', isRankT = isSortT && !!(window.App.Creator && window.App.Creator.rankPick), isCardT = ct === 'choice_multi';
        const choicesLabel = isPanel ? 'パネル' : isAssoc ? 'ヒント' : isRankT ? '候補' : isSortT ? '項目' : isCardT ? 'カード' : '選択肢';

        // プレビューでタップした対象に応じて、テキスト/オブジェクトタブの
        // 中身をその対象に関係する項目だけへ絞り込む。何が選ばれているか
        // 文字でも分かるよう、両タブの先頭に小さな見出しを出す。
        // 一問一答でタイトルがある時、問題文の設定からタイトルの設定へ移るボタン
        const qTitleJump = () => {
            const c = window.App.Creator;
            if (secSel || !(c && c.titleEnabled && (c.currentType || '').startsWith('free'))) return ''; // PC はタイトルの区切りが別にある
            return `<button type="button" data-select-object="qtitle" style="
                width:100%; margin:0 0 8px; padding:5px 8px; background:var(--qc-s2, #222228); border:none;
                border-radius:6px; color:#ffd700; font-size:var(--fs-sm); cursor:pointer;">タイトルのデザイン</button>`;
        };
        const OBJECT_TITLES = { question: '問題文', qtitle: 'タイトル', choices: choicesLabel, background: '共通の背景', reveal: '正解発表' };
        // 何を編集するかの切り替え（プレビューを押して選ぶのと同じ。スマホの下から出るパネルでも選べるように）
        // PC: 問題文・選択肢・全体背景をタブにせず、見出しつきで縦に並べる（secSel = いま描いている区切り）
        //   文字のタブに「共通の背景」は出さない（文字の設定が無い。前は選ぶと「設定なし」の文だけ出た）
        const inText = () => !secSel && this._activeDesignTab === 'text';
        const curSel = () => { const s = secSel || this._normalizedSelection(); return s === 'background' && inText() ? 'question' : s; };
        const objList = () => {
            const c = window.App.Creator;
            const objs = [['question', OBJECT_TITLES.question]];
            if (c && c.titleEnabled && (c.currentType || '').startsWith('free')) objs.push(['qtitle', OBJECT_TITLES.qtitle]);
            if (this._hasChoicesObject()) objs.push(['choices', OBJECT_TITLES.choices]);
            objs.push(['background', OBJECT_TITLES.background]);
            if (this._normalizedSelection() === 'reveal') objs.push(['reveal', OBJECT_TITLES.reveal]);
            return objs;
        };
        const selectionHeader = (sel) => {
            if (secSel) return '';
            const c = window.App.Creator;
            const objs = [['question', OBJECT_TITLES.question]];
            if (c && c.titleEnabled && (c.currentType || '').startsWith('free')) objs.push(['qtitle', OBJECT_TITLES.qtitle]);
            if (this._hasChoicesObject()) objs.push(['choices', OBJECT_TITLES.choices]);
            if (!inText()) objs.push(['background', OBJECT_TITLES.background]);
            if (sel === 'reveal') objs.push(['reveal', OBJECT_TITLES.reveal]);
            if (objs.length < 2) return '';
            return `<div class="ds-target" role="radiogroup">${objs.map(([k, t]) => `<button type="button" role="radio" aria-checked="${k === sel}" class="ds-obj${k === sel ? ' on' : ''}" data-select-object="${k}">${t}</button>`).join('')}</div>`;
        };

        const bodyHtml = {
            text: () => {
                const sel = curSel();
                if (sel === 'qtitle' && pcInspector) {
                    return `${selectionHeader(sel)}${dsRow('色', chip('文字色', 'qTitleColor'))}${dsRow('大きさ', seg('サイズ', 'qTitleFontSize', SIZE3))}${dsRow('揃え', seg('左右', 'qTitleAlign', H_ICONS, 'center'))}`;
                }
                if (sel === 'choices' && pcInspector) {
                    const C = window.App.Creator || {};
                    const prefix = (C.currentType || '').startsWith('choice') && !C.oxMode && C.choiceSubtype !== 'multi';
                    return `${selectionHeader(sel)}${ihead(choicesLabel)}${dsRow('色', chip('文字色', 'cTextColor'))}${dsRow('大きさ', seg('サイズ', 'cFontSize', SIZE3))}${isPanel ? '' : dsRow('揃え', seg('左右', 'cAlign', H_ICONS, 'left'))}`
                        + (prefix ? `${ihead('記号')}${dsRow('色', chip('記号の色', 'cPrefixColor'))}${dsRow('種類', seg('記号の種類', 'cPrefixType', [{ v: '', t: 'ABC' }, { v: 'lower', t: 'abc' }, { v: 'number', t: '123' }]))}` : '');
                }
                if (sel === 'reveal' && pcInspector && this._revealColorApplies()) {
                    return `${selectionHeader(sel)}${dsRow('色', chip('文字色', 'revealTextColor'))}${dsRow('大きさ', seg('サイズ', 'revealFontSize', [{ v: '', t: '自動' }].concat(SIZE3)))}${dsRow('揃え', seg('左右', 'revealAlign', H_ICONS))}`;
                }
                if (sel === 'qtitle') {
                    return `
                        ${selectionHeader(sel)}
                        <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 6px); align-items:center;">
                            ${colorSwatch('文字色', 'qTitleColor')}
                            ${miniSelect('サイズ', 'qTitleFontSize', Q_TITLE_SIZE_OPTS)}
                            ${miniSelect('左右', 'qTitleAlign', ALIGN_OPTS)}
                        </div>
                    `;
                }
                if (sel === 'choices') {
                    return `
                        ${selectionHeader(sel)}
                        <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 6px); align-items:center;">
                            ${rowLabel(choicesLabel)}
                            ${colorSwatch('文字色', 'cTextColor')}
                            ${miniSelect('サイズ', 'cFontSize', C_SIZE_OPTS)}
                            ${isPanel ? '' : miniSelect('左右', 'cAlign', ALIGN_OPTS)}
                        </div>
                        ${(((window.App.Creator && window.App.Creator.currentType) || '').startsWith('choice') && !(window.App.Creator && window.App.Creator.oxMode) && !(window.App.Creator && window.App.Creator.choiceSubtype === 'multi')) ? `
                        <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 6px); align-items:center;">
                            ${rowLabel('記号')}
                            ${colorSwatch('文字色', 'cPrefixColor')}
                            ${miniSelect('種類', 'cPrefixType', [{ v: '', t: 'A B C' }, { v: 'lower', t: 'a b c' }, { v: 'number', t: '1 2 3' }])}
                        </div>` : ''}
                    `;
                }
                if (sel === 'reveal') {
                    if (!this._revealColorApplies()) {
                        return `
                            ${selectionHeader(sel)}
                        `;
                    }
                    return `
                        ${selectionHeader(sel)}
                        <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 6px); align-items:center;">
                            ${rowLabel('正解表示')}
                            ${colorSwatch('文字色', 'revealTextColor')}
                            ${miniSelect('サイズ', 'revealFontSize', REVEAL_SIZE_OPTS)}
                            ${miniSelect('左右', 'revealAlign', ALIGN_OPTS)}
                        </div>
                    `;
                }
                if (sel === 'background') {
                    return `
                        ${selectionHeader(sel)}
                    `;
                }
                if (pcInspector) {
                    return `${selectionHeader('question')}${qTitleJump()}`
                        + dsRow('色', chip('文字色', 'qTextColor')) + dsRow('大きさ', seg('サイズ', 'qFontSize', SIZE3))
                        + dsRow('向き', seg('向き', 'qWritingMode', [{ v: '', t: '横書き' }, { v: 'vertical', t: '縦書き' }]))
                        + dsRow('揃え', seg('左右', 'align', H_ICONS, 'center') + seg('上下', 'qVAlign', V_ICONS));
                }
                return `
                    ${selectionHeader('question')}
                    ${qTitleJump()}
                    <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 6px); align-items:center;">
                        ${colorSwatch('文字色', 'qTextColor')}
                        ${miniSelect('サイズ', 'qFontSize', Q_SIZE_OPTS)}
                        ${miniSelect('左右', 'align', ALIGN_OPTS)}
                        ${miniSelect('上下', 'qVAlign', V_ALIGN_OPTS)}
                        ${miniSelect('向き', 'qWritingMode', [{ v: '', t: '横書き' }, { v: 'vertical', t: '縦書き' }])}
                    </div>
                `;
            },
            object: () => {
                const sel = curSel();
                if (sel === 'qtitle') {
                    return `
                        ${selectionHeader(sel)}
                        <div style="display:flex; gap:var(--ds-g, 6px);">
                            ${colorSwatch('タイトル枠', 'qTitleBorderColor')}
                            ${colorSwatch('タイトル背景', 'qTitleBgColor')}
                        </div>
                    `;
                }

                if (sel === 'choices') {
                    return `
                        ${selectionHeader(sel)}
                        ${isPanel ? '' : colorRow([
                            [`${choicesLabel}枠`, 'cBorderColor'],
                            [`${choicesLabel}背景`, 'cBgColor'],
                        ])}
                        ${document.querySelector('#ig-wrap, #pb-list, #pbq-board') ? '' /* 並べ方（縦×横）は書く画面の問題の下に移した（択一・並べ替え・パネル 2026-12-29 持ち主） */ : pcRows ? dsRow('配置', `<button type="button" id="design-grid-config-btn" class="ds-pick"><span id="design-grid-summary">${gridSummary()}</span>${chev}</button>`) : `<div style="display:flex; gap:var(--ds-g, 6px); margin-top:var(--ds-mt, 8px);">
                            <button type="button" id="design-grid-config-btn" style="
                                flex:1; min-width:0; padding:6px 6px; background:var(--ds-btn-bg, #1b1b20); border:var(--ds-bd, 1px solid #3a3a42);
                                border-radius:8px; color:#fff; font-size:var(--fs-sm); cursor:pointer;
                                display:flex; flex-direction:row; align-items:center; justify-content:center; gap:5px;
                            ">
                                <span>${choicesLabel}の配置</span>
                                <span id="design-grid-summary" style="color:#c9a24a; font-weight:400;">${gridSummary()}</span>
                            </button>
                        </div>`}
                        ${isPanel ? '' : `<div style="display:flex; gap:var(--ds-g, 6px); margin-top:var(--ds-mt, 8px);">
                            ${miniSelect(`${choicesLabel}の高さ`, 'cHeight', [{ v: '', t: '標準' }, { v: 'fill', t: '目いっぱい' }])}
                        </div>`}
                        ${window.App.ItemImage && window.App.ItemImage.supports() ? `
                        <div style="display:flex; gap:var(--ds-g, 6px); margin-top:var(--ds-mt, 8px);">
                            ${miniSelect('画像の見せ方', 'cImgMode', [{ v: '', t: '画像と文字' }, { v: 'only', t: '画像だけ' }])}
                            ${miniSelect('画像の大きさ', 'cImgSize', [{ v: 'small', t: '小' }, { v: '', t: '中' }, { v: 'large', t: '大' }, { v: 'fill', t: 'いっぱい' }])}
                        </div>
                        <label class="ds-flag"><input type="checkbox" data-design-flag="playerImages" ${design.playerImages === 'off' ? '' : 'checked'}><span>解答者画面にも画像</span></label>` : ''}
                    `;
                }

                if (sel === 'background') {
                    // 画像アップロードはこのスウォッチ自身のカラーポップ
                    // オーバー内（_openColorPickerModal）に統合済み —
                    // ここでは色スウォッチを出すだけでよい。
                    // 背景色と背景画像を同じ行に並べる
                    const bgImg = design.bgImage || '';
                    const hasBgImg = bgImg.startsWith('data:') || bgImg.startsWith('http');
                    const imgBtns = `<button type="button" data-bgimg-pick title="背景に画像を使う" style="
                                        flex:1; min-width:0; height:32px; box-sizing:border-box; padding:0 10px; border-radius:6px; cursor:pointer;
                                        border:none;
                                        background:${hasBgImg ? `center/cover no-repeat url(${bgImg})` : 'var(--qc-s2, #222228)'};
                                        color:#c9c9cf; font-size:var(--fs-sm);
                                    ">${hasBgImg ? '' : `<span style="display:inline-flex; align-items:center; gap:4px;">${window.App.Icons.svg('image', 14)}画像を選ぶ</span>`}</button>
                                    ${hasBgImg ? `<button type="button" data-bgimg-clear title="画像を削除" style="
                                        flex:0 0 auto; width:28px; height:32px; padding:0; border:none; border-radius:6px;
                                        background:none; color:var(--qc-bad, #ff8888); cursor:pointer;">×</button>` : ''}
                                    <input type="file" accept="image/*" data-bgimg-input style="display:none;">`;
                    const QI = window.App.QuestionImage;
                    const qb = QI ? (QI.bg || '') : '';
                    const qbBtns = QI ? `<button type="button" data-qbg-pick class="ds-qbg-pick${qb ? ' has' : ''}" style="${qb ? `background:center/cover no-repeat url(${qb});` : ''}">${qb ? '' : `${window.App.Icons.svg('image', 14)}<span>画像を選ぶ</span>`}</button>
                            ${qb ? '<button type="button" data-qbg-clear class="ds-qbg-clear" title="削除">×</button>' : ''}` : '';
                    // この問題だけの背景（問題ごと — セット全体の背景より優先。ブリッジ・正解の画面も同じ）
                    if (pcRows) {
                        return `${selectionHeader(sel)}${colorSwatch('背景色', 'mainBgColor')}${dsRow('画像', imgBtns)}${QI ? dsRow('この問題だけ', qbBtns) : ''}
                        ${window.App.ChoiceSkin && window.App.ChoiceSkin.frameHtml ? window.App.ChoiceSkin.frameHtml(design, colorSwatch) : ''}`;
                    }
                    return `
                        ${selectionHeader(sel)}
                        <div style="display:flex; gap:var(--ds-g, 6px);">
                            ${colorSwatch('背景色', 'mainBgColor')}
                            <div style="display:flex; flex-direction:column; align-items:center; gap:var(--ds-g, 3px); flex:1 1 38px; min-width:0;">
                                <div style="display:flex; width:100%; gap:var(--ds-g, 4px);">
                                    ${imgBtns}
                                </div>
                                <span style="font-size:var(--fs-sm); color:#8b8b95; white-space:nowrap;">背景画像</span>
                            </div>
                        </div>
                        ${QI ? `<div class="ds-qbg">
                            <span class="ds-qbg-label">この問題だけの背景</span>
                            ${qbBtns}
                        </div>` : ''}
                        ${window.App.ChoiceSkin && window.App.ChoiceSkin.frameHtml ? window.App.ChoiceSkin.frameHtml(design, colorSwatch) : ''}
                    `;
                }

                if (sel === 'reveal') {
                    if (!this._revealColorApplies()) {
                        return `
                            ${selectionHeader(sel)}
                        `;
                    }
                    // 正解の位置は中央に大きく出す正解表示だけ（並べ替えは
                    // 順番のリストを画面いっぱいに出す専用の演出）
                    const isSortType = ((window.App.Creator && window.App.Creator.currentType) || '') === 'sort';
                    const REVEAL_LAYOUT_OPTS = [{ v: 'center', t: '中央' }, { v: 'top', t: '上側' }, { v: 'bottom', t: '下側' }, { v: 'left', t: '左側' }, { v: 'right', t: '右側' }];
                    return `
                        ${selectionHeader(sel)}
                        <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 8px);">
                            ${colorSwatch('正解枠', 'revealBorderColor')}
                            ${colorSwatch('正解背景', 'revealBgColor')}
                            ${isSortType ? '' : miniSelect('正解の位置', 'revealLayout', REVEAL_LAYOUT_OPTS)}
                        </div>
                    `;
                }

                return `
                    ${selectionHeader('question')}
                    ${qTitleJump()}
                    <div style="display:flex; gap:var(--ds-g, 6px);">
                        ${colorSwatch('問題枠', 'qBorderColor')}
                        ${colorSwatch('問題背景', 'qBgColor')}
                        ${miniSelect('枠の大きさ', 'qBoxSize', BOX_SIZE_OPTS)}
                        ${miniSelect('問題文の位置', 'layout', [{ v: 'top', t: '上側' }, { v: 'left', t: '左側' }, { v: 'right', t: '右側' }, { v: 'bottom', t: '下側' }]
                            .concat(((window.App.Creator && window.App.Creator.currentType) || '').startsWith('free') ? [{ v: 'center', t: '中央' }] : []))}
                    </div>
                    ${window.App.QuestionImage && window.App.QuestionImage.supports() ? `
                    <div style="display:flex; gap:var(--ds-g, 6px); margin-top:var(--ds-mt, 8px);">
                        ${miniSelect('画像の置き方', 'qImgLayout', [{ v: '', t: '文字の上' }, { v: 'side', t: '文字の横' }])}
                    </div>
                        <label class="ds-flag"><input type="checkbox" data-design-flag="playerImages" ${design.playerImages === 'off' ? '' : 'checked'}><span>解答者画面にも画像</span></label>` : ''}
                `;
            },
            // サウンド — このセットの場面の行。最初からある音から変えた行だけ金（host_sound_library.js）
            //   音はセットごと（2026-12-29 持ち主）。前のセットは前のサウンド編集の音を写してから見せる
            sound: () => {
                const SL = window.App.SoundLibrary, S = window.App.Sound;
                if (!SL || !S) return '';
                S.own(design);
                const changed = S.changedCount(design);
                return `
                    <div class="snd-set-head"><span>${changed ? `変えた所 ${changed}` : '最初からある音'}</span>${changed ? '<button type="button" class="snd-reset" data-snd-reset>最初からある音に戻す</button>' : ''}</div>
                    <div class="snd-list snd-in-panel" data-snd-rows>${SL.rowsHtml('set', design)}</div>
                    <div class="snd-vols">
                        ${miniSelect('BGMの音量', 'bgmVol', VOL_OPTS)}
                        ${miniSelect('効果音の音量', 'sfxVol', VOL_OPTS)}
                    </div>
                `;
            },
            animation: () => `<p style="color:#666; font-size:var(--fs-sm); text-align:center; padding:30px 0;">準備中</p>`,
        };

        // プレビューで「ブリッジ」「結果」を選んでいる間は、同じ4タブの
        // 中身をその画面用の設定に差し替える（色・背景・音はセット共通の
        // design、ブリッジの文言だけは問題ごと — App.Creator.qNumText）。
        const slide = (window.App.Creator && window.App.Creator.previewSlide) || 'question';
        const slideHeader = () => ''; // 前は「編集中 ○○画面」の札。場面の切り替えで分かるのでやめた（2026-12-29 持ち主）
        const bgImageCheck = (key, checked) => `
            <label style="display:flex; align-items:center; gap:var(--ds-g, 6px); margin-top:var(--ds-mt, 8px); color:var(--ds-flag-c, #c9c9cf); font-size:var(--fs-sm); cursor:pointer;">
                <input type="checkbox" data-check-key="${key}" ${checked ? 'checked' : ''} style="accent-color:#c9a24a; cursor:pointer;">共通の背景の画像を使う
            </label>
        `;
        const esc = (v) => String(v || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const BRIDGE_SIZE_OPTS = [
            { v: '', t: '自動' },
            { v: '7vw', t: '小' },
            { v: '10vw', t: '中' },
            { v: '14vw', t: '大' },
        ];
        const RESULT_SIZE_OPTS = [
            { v: '', t: '自動' },
            { v: '6vh', t: '小' },
            { v: '9vh', t: '中' },
            { v: '12vh', t: '大' },
        ];
        const bridgeBody = {
            text: () => `
                ${slideHeader('つなぎ画面')}
                <input type="text" data-qnum-text value="${esc(window.App.Creator && window.App.Creator.qNumText)}" placeholder="第○問" style="
                    width:100%; height:${CONTROL_HEIGHT}; min-height:${CONTROL_HEIGHT}; padding:0 8px; margin:0 0 8px; background:#1b1b20; border:1px solid #3a3a42;
                    border-radius:6px; color:#fff; box-sizing:border-box;
                ">
                <div style="display:flex; gap:var(--ds-g, 6px); align-items:center;">
                    ${colorSwatch('文字色', 'bridgeTextColor')}
                    ${miniSelect('サイズ', 'bridgeFontSize', BRIDGE_SIZE_OPTS)}
                </div>
            `,
            object: () => `
                ${slideHeader('つなぎ画面')}
                <div style="display:flex; gap:var(--ds-g, 6px);">
                    ${colorSwatch('背景色', 'bridgeBgColor')}
                </div>
                ${bgImageCheck('bridgeUseBgImage', !!design.bridgeUseBgImage)}
            `,
            sound: bodyHtml.sound,
            animation: bodyHtml.animation,
            // 演出 — ブリッジの見せ方の型
            timer: () => {
                const BV = window.App.BridgeView;
                if (!BV) return '';
                const cur = design.bridgeStyle || 'plain';
                return `
                    ${slideHeader('つなぎ画面')}
                    <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px;">
                        ${BV.STYLES.map(st => `
                            <button type="button" data-bridge-style="${st.id}" style="padding:10px 4px; border-radius:8px; cursor:pointer; font-size:var(--fs-sm); font-weight:400;
                                background:${cur === st.id ? 'var(--ds-on-bg, rgba(201, 162, 74,0.16))' : 'var(--ds-chip-bg, #1b1b20)'}; border:none; color:${cur === st.id ? 'var(--ds-on-c, #c9a24a)' : '#e5e5e8'};">${st.name}</button>
                        `).join('')}
                    </div>
`;
            },
        };
        const resultBody = {
            text: () => `
                ${slideHeader('結果発表')}
                <div style="display:flex; gap:var(--ds-g, 6px); align-items:center;">
                    ${colorSwatch('見出しの色', 'resultLabelColor')}
                    ${colorSwatch('正解者の色', 'resultNameColor')}
                    ${miniSelect('正解者のサイズ', 'resultNameSize', RESULT_SIZE_OPTS)}
                </div>
            `,
            object: () => `
                ${slideHeader('結果発表')}
                <div style="display:flex; gap:var(--ds-g, 6px);">
                    ${colorSwatch('背景色', 'resultBgColor')}
                </div>
                ${bgImageCheck('resultUseBgImage', design.resultUseBgImage !== false)}
            `,
            sound: bodyHtml.sound,
            animation: bodyHtml.animation,
        };
        const TITLE_SIZE_OPTS = [
            { v: '', t: '自動' },
            { v: '3.5vw', t: '小' },
            { v: '5vw', t: '中' },
            { v: '7vw', t: '大' },
        ];
        const titleBody = {
            text: () => `
                ${slideHeader('タイトル画面')}
                <input type="text" data-key="titleText" value="${esc(design.titleText)}" placeholder="${esc((window.App.Creator && window.App.Creator.editingTitle) || 'タイトル')}" style="
                    width:100%; height:${CONTROL_HEIGHT}; min-height:${CONTROL_HEIGHT}; padding:0 8px; margin:0 0 8px; background:#1b1b20; border:1px solid #3a3a42;
                    border-radius:6px; color:#fff; box-sizing:border-box;
                ">
                <div style="display:flex; gap:var(--ds-g, 6px); align-items:center;">
                    ${colorSwatch('文字色', 'titleColor')}
                    ${miniSelect('サイズ', 'titleFontSize', TITLE_SIZE_OPTS)}
                    ${miniSelect('左右', 'titleAlign', [{ v: '', t: '中央' }, { v: 'left', t: '左寄せ' }, { v: 'right', t: '右寄せ' }])}
                    ${miniSelect('上下', 'titleVAlign', [{ v: 'top', t: '上' }, { v: '', t: '中央' }, { v: 'bottom', t: '下' }])}
                </div>
            `,
            object: () => `
                ${slideHeader('タイトル画面')}
                <div style="display:flex; gap:var(--ds-g, 6px);">
                    ${colorSwatch('背景色', 'titleBgColor')}
                </div>
                ${bgImageCheck('titleUseBgImage', !!design.titleUseBgImage)}
            `,
            sound: bodyHtml.sound,
            animation: bodyHtml.animation,
        };
        const activeBody = slide === 'bridge' ? bridgeBody : slide === 'result' ? resultBody : slide === 'title' ? titleBody : bodyHtml;

        // テーマ — 番組の見た目一式（色・フォント・アクセント）を1タップで
        // 切り替える。テーマはセット共通のデザインに書き込まれ、ほかのタブで
        // 個別の色を変えれば、その部分だけテーマから上書きされる。
        const Themes = window.App.Themes;
        // テーマの中身を部品ごとに（PCは書体・飾りを「文字」、選択肢の形・並び・問題文の見せ方を「枠・背景」へ — 2026-12-29 持ち主）
        const lookParts = () => {
            if (!Themes) return null;
            // テーマを選んでいない新しいセットは、今の見た目にいちばん近いテーマを「選択中」に（どれも選ばれていないように見えた）
            const near = () => {
                let best = null, bestN = Infinity;
                (Themes.list || []).forEach(t => {
                    const n = Object.keys(t.colors || {}).filter(k => (design[k] || '') !== (t.colors[k] || '')).length;
                    if (n < bestN) { best = t; bestN = n; }
                });
                return best ? best.id : null;
            };
            const curTheme = design.themeId || near();
            // 見本はモニターと同じ部品を小さく描いた物（choice_skin.js miniHtml）。名前は下に1行
            const card = (t) => {
                const on = curTheme === t.id;
                const c = t.colors;
                const font = Themes.fontCss(t.font) || 'inherit';
                Themes.ensureFont(t.font);
                const bg = on && design.themeId === t.id && design.mainBgColor ? design.mainBgColor : c.mainBgColor;
                const pad = t.tv ? '0' : '4px';
                return `
                    <button type="button" class="ds-theme" data-theme-id="${t.id}" aria-pressed="${on}" style="
                        display:flex; flex-direction:column; gap:6px; padding:0; min-width:0;
                        background:none; border:none; cursor:pointer; text-align:left;">
                        <div style="position:relative; width:100%; aspect-ratio:16/9; box-sizing:border-box; border-radius:6px; background:${bg}; font-family:${font};
                            outline:2px solid ${on ? '#c9a24a' : 'transparent'}; outline-offset:2px;
                            display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; padding:${pad}; overflow:hidden;">
                            ${window.App.ChoiceSkin ? window.App.ChoiceSkin.miniHtml(t, on && design.themeId === t.id ? design : null) : ''}
                        </div>
                        <span style="font-size:var(--fs-sm); color:${on ? '#c9a24a' : '#e5e5e8'};">${t.name}</span>
                    </button>
                `;
            };
            // 色の組（今のテーマの地の色と主の色）
            const curT = Themes.get(curTheme);
            const palIdx = parseInt(design.paletteIdx) || 0;
            const palettes = (curT && curT.palettes && design.themeId === curT.id) ? curT.palettes.map((p, i) => `
                <button type="button" data-palette="${i}" aria-label="${p.name}" aria-pressed="${palIdx === i}" style="width:56px; height:32px; padding:0; border:none; border-radius:6px; overflow:hidden; display:flex; cursor:pointer;
                    outline:2px solid ${palIdx === i ? '#c9a24a' : 'transparent'}; outline-offset:2px;"><span style="flex:2; background:${p.bg};"></span><span style="flex:1; background:${p.accent};"></span></button>`).join('') : '';
            // 背景の柄（今のテーマの色で見せる）。自分の写真がある間は、写真が選ばれている
            const ground = Themes.groundOf(design);
            const tile = (on, attr, label, bg, in1 = '') => `<button type="button" ${attr} aria-label="${label}" aria-pressed="${on}" style="min-width:0; height:44px; position:relative; overflow:hidden; padding:0; border:none; border-radius:6px; cursor:pointer; background:${bg}; outline:2px solid ${on ? '#c9a24a' : 'transparent'}; outline-offset:2px;">${in1}</button>`;
            //   見本は右下を大きめに見せる（全体を縮めると柄が見えない）
            const grounds = ground ? `<div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(62px, 1fr)); gap:10px; --th-bg:${design.mainBgColor}; --th-accent:${design.accentColor};">
                ${design.bgImage ? tile(true, 'data-ground-photo disabled', '写真', `center / cover url(${design.bgImage})`) : ''}
                ${Themes.GROUNDS.map(([k, n]) => tile(!design.bgImage && ground === k, `data-ground="${k}"`, n, 'var(--th-bg)', `<span style="position:absolute; right:0; bottom:0; width:190%; height:190%; background:${window.App.ChoiceSkin.esc(Themes.groundCss(k, design.mainBgColor) || 'none')};"></span>`)).join('')}</div>` : '';
            // 段の見出し
            const head = (t) => pcRows ? `<div class="ds-h">${t}</div>` : `<div style="margin:14px 0 6px; color:#8b8b95; font-size:var(--fs-sm); font-weight:400;">${t}</div>`;
            const chipBase = 'min-width:0; padding:var(--ds-chip-p, 8px 4px); border-radius:6px; cursor:pointer; text-align:center; box-sizing:border-box;';
            const chip = (on) => `${chipBase} background:${on ? 'var(--ds-on-bg, rgba(201, 162, 74,0.16))' : 'var(--ds-chip-bg, #1b1b20)'}; border:none; color:${on ? 'var(--ds-on-c, #c9a24a)' : '#e5e5e8'};`;
            // 書体 — 名前をその書体で見せる
            const curFont = design.fontFamily || '';
            const fontChips = Object.entries(Themes.FONTS).map(([k, f]) => {
                Themes.previewFont(k);
                return `<button type="button" data-font-key="${k}" style="${chip(curFont === k)} font-family:${Themes.fontCss(k) || 'inherit'}; font-size:0.95rem; line-height:1.2;">${f.name}</button>`;
            }).join('');
            // 文字の飾り — 「第1問」を飾った見本で
            const curFx = design.textFx || 'none';
            const sampleBg = design.mainBgColor && design.mainBgColor !== 'transparent' ? design.mainBgColor : '#0a0a0a';
            const fxChips = Object.entries(Themes.TEXT_FX).map(([k, f]) => {
                const fx = Object.assign({}, f, { shadowColor: f.shadowColor || design.accentColor || '#00e5ff' });
                return `<button type="button" data-tfx="${k}" style="${chip(curFx === k)} padding:6px 4px;">
                    <span style="display:block; padding:6px 0; border-radius:4px; background:${sampleBg}; color:${design.qTextColor || '#ffffff'}; font-family:${Themes.fontCss(curFont) || 'inherit'}; font-weight:900; font-size:1.15rem; ${Themes.fxInline(fx)}">第1問</span>
                    <span style="display:block; margin-top:4px; font-size:var(--fs-sm); color:${curFx === k ? 'var(--ds-on-c, #c9a24a)' : '#8b8b95'};">${f.name}</span>
                </button>`;
            }).join('');
            const flag = (k, label) => `<label style="display:flex; align-items:center; gap:var(--ds-g, 6px); color:var(--ds-flag-c, #e5e5e8); font-size:var(--fs-sm); cursor:pointer;">
                <input type="checkbox" data-design-flag="${k}" ${design[k] !== 'off' ? 'checked' : ''} style="width:auto; margin:0; accent-color:#c9a24a;">${label}</label>`;
            const FX_STROKE = [{ v: '', t: 'テーマ標準' }, { v: 'none', t: 'なし' }, { v: 'thin', t: '細い' }, { v: 'thick', t: '太い' }];
            const FX_SHADOW = [{ v: '', t: 'テーマ標準' }, { v: 'none', t: 'なし' }, { v: 'drop', t: 'ふんわり' }, { v: 'offset', t: 'ずらし' }, { v: 'glow', t: '光る' }, { v: 'solid', t: '立体' }];
            const detailsOpen = this._lookDetailsOpen ? 'open' : '';
            // 細部の色は、空（型のまま）でも今の型の色を見本に出す
            const eff = Themes.textFx(design);
            const fxSwatch = (label, key, v) => colorSwatch(label, key).replace('background:transparent;', `background:${v || 'transparent'};`);
            return {
                cards: `
                <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(110px, 1fr)); gap:14px 10px;">
                    ${Themes.list.filter(t => !t.group && !t.hidden).map(card).join('')}
                </div>
                ${palettes ? `${head('色の組')}<div style="display:flex; gap:var(--ds-g, 10px); flex-wrap:wrap;">${palettes}</div>` : ''}
                ${grounds ? `${head('背景')}${grounds}` : ''}
                ${head('着せ替え')}
                <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(110px, 1fr)); gap:14px 10px;">
                    ${Themes.list.filter(t => t.group === 'dress').map(card).join('')}
                </div>
                
                ${head('ロゴ・飾り')}
                ${face((() => {
                    const POS = [{ v: 'tl', t: '左上' }, { v: 'tr', t: '右上' }, { v: 'bl', t: '左下' }, { v: 'br', t: '右下' }];
                    const posChips = (key, def) => POS.map(o => `<button type="button" data-decor="${key}" data-val="${o.v}" style="${chip((design[key] || def) === o.v)} padding:6px 2px; font-size:var(--fs-sm);">${o.t}</button>`).join('');
                    const logo = design.logoImage || '';
                    const hasLogo = /^(data:|http)/.test(logo);
                    return `
                    <div class="ds-decor">
                        <div style="display:flex; gap:var(--ds-g, 8px); align-items:center;">
                            <button type="button" data-logo-pick style="flex:0 0 72px; height:48px; border-radius:8px; cursor:pointer; border:none; background:${hasLogo ? `var(--qc-s2, #222228) center/contain no-repeat url(${logo})` : 'var(--qc-s2, #222228)'}; color:#c9c9cf; font-size:var(--fs-sm); white-space:nowrap;">${hasLogo ? '' : 'ロゴ画像'}</button>
                            ${hasLogo ? '<button type="button" data-logo-clear style="flex:0 0 auto; height:48px; padding:0 10px; border:none; border-radius:8px; background:none; color:var(--qc-bad, #ff8888); cursor:pointer; font-size:var(--fs-sm);">削除</button>' : ''}
                            <input type="file" accept="image/*" data-logo-input style="display:none;">
                        </div>
                        ${hasLogo ? `<div style="display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:4px; margin-top:6px;">${posChips('logoPos', 'tr')}</div>
                        <div style="display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:4px; margin-top:4px;">${[{ v: 's', t: '小' }, { v: 'm', t: '中' }, { v: 'l', t: '大' }].map(o => `<button type="button" data-decor="logoSize" data-val="${o.v}" style="${chip((design.logoSize || 'm') === o.v)} padding:6px 2px; font-size:0.72rem;">${o.t}</button>`).join('')}</div>` : ''}
                        <input type="text" data-decor-text value="${String(design.cornerText || '').replace(/"/g, '&quot;')}" placeholder="すみに出す文字" style="width:100%; box-sizing:border-box; margin:10px 0 0; padding:8px 10px; background:#1b1b20; border:1px solid #3a3a42; border-radius:8px; color:#fff; font-size:var(--fs-sm);">
                        ${design.cornerText ? `<div style="display:grid; grid-template-columns:repeat(4, minmax(0,1fr)); gap:4px; margin-top:6px;">${posChips('cornerPos', 'tl')}</div>` : ''}
                    </div>`;
                })())}
                ${head('解答者画面')}
                ${face(flag('playerTheme', '解答者画面にもテーマ色'))}`,
                fonts: `
                    ${head('書体')}
                    <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px;">${fontChips}</div>`,
                colors: `
                    ${head('色')}
                    ${face(`<div style="display:flex; gap:var(--ds-g, 6px); align-items:flex-start; flex-wrap:wrap;">
                        ${colorSwatch('アクセント', 'accentColor')}${colorSwatch('共通の背景', 'mainBgColor')}${colorSwatch('正解の色', 'revealBgColor')}${colorSwatch('不正解の色', 'wrongColor')}
                    </div>`)}`,
                fx: `
                    ${head('文字の飾り')}
                    <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px;">${fxChips}</div>
                    <div style="display:flex; gap:var(--ds-g, 6px); align-items:flex-start;">
                        ${miniSelect('縁の太さ', 'tfx_stroke', FX_STROKE)}${fxSwatch('縁の色', 'tfx_strokeColor', eff.strokeColor)}
                    </div>
                    <div style="display:flex; gap:var(--ds-g, 6px); align-items:flex-start; margin-top:var(--ds-mt, 8px);">
                        ${miniSelect('影', 'tfx_shadow', FX_SHADOW)}${fxSwatch('影の色', 'tfx_shadowColor', eff.shadowColor)}${fxSwatch('文字の色', 'tfx_fill', eff.fill)}
                    </div>
                    ${head('飾りを付ける所')}
                    <div style="display:flex; gap:var(--ds-g, 14px); flex-wrap:wrap;">
                        ${flag('tfxQ', '問題文')}${flag('tfxC', '選択肢・パネル')}${flag('tfxB', '第◯問')}
                    </div>`,
                panelColors: `
                    ${isPanel ? `${head('パネルの色')}
                    ${face(`<div style="display:flex; gap:var(--ds-g, 6px); flex-wrap:wrap;">
                        ${colorSwatch('パネル', 'pbBg')}${colorSwatch('数字', 'pbText')}${!design.stage || design.stage === 'plain' ? colorSwatch('枠', 'pbBorder') : ''}
                    </div>
                    <div style="display:flex; gap:var(--ds-g, 6px); flex-wrap:wrap; margin-top:var(--ds-mt, 8px);">
                        ${colorSwatch('正解した時', 'pbOk')}${colorSwatch('その文字', 'pbOkText')}${colorSwatch('取られた後', 'pbDone')}
                    </div>`)}` : ''}`,
                skin: `
                    ${window.App.ChoiceSkin ? window.App.ChoiceSkin.panelHtml(design, pcRows ? dsRow : null) : ''}
                    ${(() => {
                        // 問題の枠と解答の枠の割合
                        const r = Number(design.splitRatio) || 0;
                        return `
                            <div class="ds-split-h">
                                <span>問題枠・解答枠の大きさ</span>
                                <span id="split-ratio-val" style="color:#e5e5e8;">${r ? `問題 ${r}％` : '自動'}</span>
                            </div>
                            <div style="display:flex; gap:var(--ds-g, 8px); align-items:center;">
                                <input type="range" id="split-ratio-range" min="15" max="80" step="1" value="${r || 40}" style="flex:1; height:auto !important; min-height:0 !important; margin:0; accent-color:#c9a24a;">
                                <div class="ds-seg"><button type="button" id="split-ratio-auto" class="${r ? '' : 'on'}" aria-pressed="${!r}">自動</button></div>
                            </div>`;
                    })()}`,
                detailsOpen,
            };
        };
        const themeBody = () => {
            const P = lookParts();
            if (!P) return '';
            // PC: 開閉の中の開閉（詳細設定 ▸）はやめた。色だけテーマの下に
            if (pcRows) return P.cards + P.colors + P.panelColors;
            return `${P.cards}
                <details id="design-look-details" ${P.detailsOpen} style="margin-top:16px; border-top:1px solid #26262d; padding-top:10px;">
                    <summary style="cursor:pointer; color:#e5e5e8; font-size:var(--fs-sm); font-weight:400; padding:6px 0;">詳細設定</summary>
                    ${P.fonts}${P.colors}${P.fx}${P.panelColors}${P.skin}
                </details>`;
        };
        activeBody.theme = themeBody;

        // タイマーの見た目 — 動き（何秒・1問ごとか全体か）はルールの「時間」
        const TV = window.App.TimerView;
        // 演出 — 番組の流れの場面ごとに、動きを選ぶ（2026-12-22 テーマの見直し）
        //   強さ（fxLevel）は全部の動きの大きさ・速さにかかる（theme_presets.js setTvVars の --fx-k）
        const fxHead = (t) => pcRows ? `<div class="ds-h">${t}</div>` : `<div style="margin:16px 0 6px; color:#8b8b95; font-size:var(--fs-sm); font-weight:400;">${t}</div>`;
        const fxChips = (key, opts, cur, cols) => `
            <div style="display:grid; grid-template-columns:repeat(${cols || 3}, minmax(0, 1fr)); gap:6px;">
                ${opts.map(o => `<button type="button" data-fx-key="${key}" data-fx-val="${o.v}" aria-pressed="${cur === o.v}" style="padding:var(--ds-chip-p, 9px 4px); border-radius:8px; cursor:pointer; font-size:var(--fs-sm); font-weight:400; border:none;
                    background:${cur === o.v ? 'var(--ds-on-bg, rgba(201, 162, 74,0.16))' : 'var(--ds-chip-bg, #1b1b20)'}; color:${cur === o.v ? 'var(--ds-on-c, #c9a24a)' : '#e5e5e8'};">${o.t}</button>`).join('')}
            </div>`;
        // PC: 3つまでの選択は「名前を左・切り替えを右」の1行に。4つからは名前の下に並べる
        const fxRow = (label, key, opts, cur, cols) => pcRows && opts.length <= 3 && segFits(opts)
            ? dsRow(label, `<div class="ds-seg" role="radiogroup" aria-label="${label}">${opts.map(o => `<button type="button" role="radio" aria-checked="${cur === o.v}" class="${cur === o.v ? 'on' : ''}" data-fx-key="${key}" data-fx-val="${o.v}" aria-pressed="${cur === o.v}">${o.t}</button>`).join('')}</div>`)
            : `${fxHead(label)}${fxChips(key, opts, cur, cols)}`;
        const timerBody = () => {
            const CS = window.App.ChoiceSkin, BV = window.App.BridgeView;
            const FX = CS && CS.FX;
            const lv = ['soft', 'big'].includes(design.fxLevel) ? design.fxLevel : 'normal';
            const timeOn = (window.App.Data.currentConfig || {}).timeLimitEnabled === 'on';
            let timer = '';
            if (TV && timeOn) {
                const cur = design.timerStyle || 'bar_top';
                if (design.timerWarnSec === undefined || design.timerWarnSec === '') design.timerWarnSec = '5';
                const chk = (key, label, def) => {
                    const on = design[key] === undefined ? def : !!design[key];
                    return `<label style="display:flex; align-items:center; gap:var(--ds-g, 6px); color:var(--ds-flag-c, #c9c9cf); font-size:var(--fs-sm); cursor:pointer;">
                        <input type="checkbox" data-timer-chk="${key}" ${on ? 'checked' : ''} style="width:auto; height:auto; min-height:0; margin:0; accent-color:#c9a24a;">${label}</label>`;
                };
                timer = `
                    ${fxHead('残りわずか')}
                    <div id="design-timer-demo"></div>
                    <div style="display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:6px; margin-bottom:8px;">
                        ${TV.STYLES.map(st => `<button type="button" data-timer-style="${st.id}" aria-pressed="${cur === st.id}" style="padding:var(--ds-chip-p, 9px 4px); border-radius:8px; cursor:pointer; font-size:var(--fs-sm); font-weight:400; border:none;
                            background:${cur === st.id ? 'var(--ds-on-bg, rgba(201, 162, 74,0.16))' : 'var(--ds-chip-bg, #1b1b20)'}; color:${cur === st.id ? 'var(--ds-on-c, #c9a24a)' : '#e5e5e8'};">${st.name}</button>`).join('')}
                    </div>
                    <div style="display:flex; align-items:center; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 8px);">
                        ${miniSelect('始める時間', 'timerWarnSec', [3, 5, 10, 15].map(n => ({ v: String(n), t: `残り${n}秒から` })))}
                    </div>
                    <div style="display:flex; flex-direction:column; gap:var(--ds-g, 6px);">
                        ${chk('timerWarnBlink', '点滅', true)}
                        ${chk('timerWarnEdge', '画面のふちを赤く', false)}
                    </div>`;
            } else if (TV) {
                timer = pcRows ? dsRow('残りわずか', `<button type="button" class="ds-pick is-none" data-goto-rules-time><span>制限時間なし</span>${chev}</button>`) : `
                    ${fxHead('残りわずか')}
                    <button type="button" data-goto-rules-time style="display:block; width:100%; padding:10px; border-radius:8px; background:#1b1b20; border:none; color:#e5e5e8; font-size:var(--fs-sm); font-weight:400; cursor:pointer;">制限時間なし</button>`;
            }
            return `${face(`
                ${fxRow('強さ', 'fxLevel', [{ v: 'soft', t: '控えめ' }, { v: 'normal', t: '標準' }, { v: 'big', t: '派手' }], lv)}
                ${BV ? `${fxHead('第○問')}${fxChips('bridgeStyle', BV.STYLES.map(st => ({ v: st.id, t: st.name })), design.bridgeStyle || 'plain', pcRows ? 2 : 3)}` : ''}
                ${FX ? `
                    ${fxHead('問題が出る')}${fxChips('fxIn', FX.fxIn, CS.fxOf(design, 'fxIn'), 2)}
                    ${fxHead('正解')}${fxChips('fxReveal', FX.fxReveal, CS.fxOf(design, 'fxReveal'), 2)}
                    ${fxRow('不正解', 'fxWrong', FX.fxWrong, CS.fxOf(design, 'fxWrong'))}` : ''}
                ${timer}`)}
                ${liveSection()}
            `;
        };
        // 全員同時の時、解答中・正解発表後にモニターへ何を出すか
        // （1人ずつ判定する形式は、判定した瞬間に出るので設定不要）
        const liveSection = () => {
            const RE = window.App.RuleEngine;
            const ctx = (window.App.Config && window.App.Config._ruleContext) ? window.App.Config._ruleContext(window.App.Data.currentConfig || {}) : { mode: 'normal', autoJudge: true };
            const head = pcRows ? '<div class="ds-h">解答の進み具合（モニター）</div>' : `<div style="margin:14px 0 6px; padding-top:10px; border-top:1px solid #2a2a30; color:#e5e5e8; font-size:var(--fs-sm); font-weight:400;">解答の進み具合（モニター）</div>`;
            if (ctx.mode !== 'normal') {
                return ''; // 1人ずつ判定する形式には設定が無い
            }
            if (!design.liveAnswerView) design.liveAnswerView = 'none';
            if (!design.speedReveal) design.speedReveal = 'none';
            const speedOk = RE ? RE.can('tieBreakTime', ctx).ok : true; // 解答時間が測れる形式
            return head + face(`
                <div style="display:flex; gap:var(--ds-g, 6px); margin-bottom:var(--ds-mb, 6px);">
                    ${miniSelect('答えている間', 'liveAnswerView', [
                        { v: 'none', t: '表示なし' },
                        { v: 'count', t: '解答人数のみ' },
                        { v: 'names', t: '答えた順に名前とタイム' },
                    ])}
                </div>
                ${speedOk ? `<div style="display:flex; gap:var(--ds-g, 6px);">
                    ${miniSelect('正解表示後', 'speedReveal', [
                        { v: 'none', t: '表示なし' },
                        { v: 'top', t: '正解者 早い順10人' },
                        { v: 'countup', t: '下位から順に発表' },
                    ])}
                </div>` : ''}`);
        };
        if (!activeBody.timer) activeBody.timer = timerBody;
        // 正解表示 — 判定演出・正解の出し方・併せて表示（reveal.js）
        if (slide !== 'bridge' && slide !== 'result' && slide !== 'title' && window.App.Reveal && window.App.Reveal.renderDesign) activeBody.reveal = () => '<div id="ds-reveal" class="ds-card"></div>';

        // スマホのセット設定では「見た目」と「音・演出」を別の行から開く（_tabsMode）
        const allTabs = [
            { key: 'theme', label: 'テーマ', g: 'look' },
            { key: 'text', label: '文字', g: 'look' },
            { key: 'object', label: '枠・背景', g: 'look' },
            { key: 'reveal', label: '正解発表', g: 'look' },
            { key: 'sound', label: 'サウンド', g: 'fx' },
            { key: 'timer', label: '演出', g: 'fx' },
        ];
        // その場面に中身のない見出しは出さない（タイトル・第○問・結果の「正解発表」— 前は押すと空で、前の中身が残った 2026-12-29）
        const tabs = allTabs.filter(t => (!this._tabsMode || t.g === this._tabsMode) && activeBody[t.key]);
        if (!tabs.some(t => t.key === this._activeDesignTab)) this._activeDesignTab = tabs[0].key;
        if (!activeBody[this._activeDesignTab]) this._activeDesignTab = 'text';

        const wireBody = (body) => {
            body.querySelector('#design-grid-config-btn')?.addEventListener('click', () => this._openGridModal(design, onChange));
            const rvBox = body.querySelector('#ds-reveal');
            if (rvBox) window.App.Reveal.renderDesign(rvBox, window.App.Data.currentConfig || {}, () => { if (onChange) onChange(); });
            body.querySelectorAll('input[type="text"][data-key], input[type="number"][data-key]').forEach(inp => {
                inp.oninput = () => {
                    design[inp.dataset.key] = inp.value;
                    if (onChange) onChange();
                };
            });
            body.querySelectorAll('button[data-color-swatch-key]').forEach(btn => {
                btn.onclick = () => this._openColorPickerModal(design, btn.dataset.colorSwatchKey, btn.dataset.colorSwatchLabel, btn, () => {
                    if (onChange) onChange();
                    renderBody();
                });
            });
            // 文字の切り替え・図のボタン（PC の文字）— 押した物だけ印を付け替える（描き直さない）
            body.querySelectorAll('button[data-ds-key]').forEach(btn => {
                btn.onclick = () => {
                    design[btn.dataset.dsKey] = btn.dataset.dsVal;
                    btn.parentElement.querySelectorAll('button').forEach(b => { const on = b === btn; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); });
                    if (onChange) onChange();
                    if ((btn.dataset.dsKey === 'layout' || /^(qImg|cImg|cHeight)/.test(btn.dataset.dsKey)) && window.App.Creator) window.App.Creator.applyDesignToPreview();
                };
            });
            // 今の値と ›（PC。収まらない選択）— 押すと一覧から選ぶ
            body.querySelectorAll('button[data-ds-pick]').forEach(btn => {
                btn.onclick = async () => {
                    const D = window.App.Dialog, key = btn.dataset.dsPick;
                    if (!D || !D.choose) return;
                    let opts = [];
                    try { opts = JSON.parse(btn.dataset.dsOpts || '[]'); } catch (e) { return; }
                    const cur = String(design[key] ?? '');
                    const v = await D.choose('', opts.map(([val, t]) => ({ label: t, value: val, kind: val === cur ? 'now' : 'plain' })), { title: btn.dataset.dsTitle || '', list: true });
                    if (v === null || v === undefined || v === cur) return;
                    design[key] = v;
                    if (onChange) onChange();
                    if ((key === 'layout' || /^(qImg|cImg|cHeight)/.test(key)) && window.App.Creator) window.App.Creator.applyDesignToPreview();
                    renderBody();
                };
            });
            body.querySelectorAll('select[data-key]').forEach(sel => {
                sel.onchange = () => {
                    design[sel.dataset.key] = sel.value;
                    if (onChange) onChange();
                    if ((sel.dataset.key === 'layout' || /^(qImg|cImg|cHeight)/.test(sel.dataset.key)) && window.App.Creator) window.App.Creator.applyDesignToPreview();
                };
            });

            // 演出の場面ごとの動き（強さ・第○問・問題が出る・正解・不正解）
            body.querySelectorAll('button[data-fx-key]').forEach(btn => {
                btn.onclick = () => { design[btn.dataset.fxKey] = btn.dataset.fxVal; if (onChange) onChange(); renderBody(); };
            });
            // ブリッジの演出
            body.querySelectorAll('button[data-bridge-style]').forEach(btn => {
                btn.onclick = () => { design.bridgeStyle = btn.dataset.bridgeStyle; if (onChange) onChange(); renderBody(); };
            });

            // タイマーの見た目
            body.querySelectorAll('button[data-timer-style]').forEach(btn => {
                btn.onclick = () => { design.timerStyle = btn.dataset.timerStyle; if (onChange) onChange(); renderBody(); };
            });
            body.querySelectorAll('input[data-timer-chk]').forEach(chk => {
                chk.onchange = () => { design[chk.dataset.timerChk] = chk.checked; if (onChange) onChange(); };
            });
            this._startTimerDemo(body.querySelector('#design-timer-demo'), design);
            body.querySelector('[data-goto-rules-time]')?.addEventListener('click', () => {
                const C = window.App.Creator, M = window.App.CreatorMobile;
                if (!C) return;
                C.rulesSubTab = 'time'; // PCは「時間」の見出しを開けて、そこまで動かす
                if (M && M.isMobile()) M.openSheet('rules', 'time');
                else C.toggleInlinePanel('rules');
            });

            // 問題の枠と解答の枠の割合
            const splitRange = body.querySelector('#split-ratio-range');
            if (splitRange) splitRange.oninput = () => {
                design.splitRatio = parseInt(splitRange.value);
                const v = body.querySelector('#split-ratio-val'); if (v) v.textContent = `問題 ${design.splitRatio}％`;
                body.querySelector('#split-ratio-auto')?.classList.remove('on');
                if (onChange) onChange();
            };
            body.querySelector('#split-ratio-auto')?.addEventListener('click', () => { delete design.splitRatio; if (onChange) onChange(); renderBody(); });

            // 画面の型
            body.querySelectorAll('button[data-layout-template]').forEach(btn => {
                btn.onclick = () => {
                    design.layoutTemplate = btn.dataset.layoutTemplate;
                    if (design.layoutTemplate === 'frame' && !design.frameColor) design.frameColor = '#c9c94a';
                    if (onChange) onChange();
                    renderBody();
                };
            });

            // 選択肢ボタンの形・問題文の見せ方（choice_skin.js）
            if (window.App.ChoiceSkin) window.App.ChoiceSkin.wirePanel(body, design, onChange, renderBody);

            // 書体・文字の飾り（テーマの下の段）
            body.querySelectorAll('button[data-font-key]').forEach(btn => {
                btn.onclick = () => {
                    design.fontFamily = btn.dataset.fontKey;
                    window.App.Themes.ensureFont(design.fontFamily);
                    if (onChange) onChange();
                    renderBody();
                };
            });
            body.querySelectorAll('button[data-tfx]').forEach(btn => {
                btn.onclick = () => {
                    design.textFx = btn.dataset.tfx;
                    Object.keys(design).forEach(k => { if (k.indexOf('tfx_') === 0) delete design[k]; }); // 型を変えたら細部の上書きは消す
                    if (onChange) onChange();
                    renderBody();
                };
            });
            const lookDetails = body.querySelector('#design-look-details');
            if (lookDetails) lookDetails.ontoggle = () => { this._lookDetailsOpen = lookDetails.open; };

            // テーマカード
            body.querySelectorAll('button[data-theme-id]').forEach(btn => {
                btn.onclick = () => {
                    window.App.Themes.apply(design, btn.dataset.themeId);
                    if (onChange) onChange();
                    renderBody();
                };
            });
            // 色の組
            body.querySelectorAll('button[data-palette]').forEach(btn => {
                btn.onclick = () => {
                    window.App.Themes.applyPalette(design, parseInt(btn.dataset.palette));
                    if (onChange) onChange();
                    renderBody();
                };
            });

            // 背景の柄 — 自分の写真がある時は、外してよいか聞いてから（写真が上にあると柄が見えない）
            body.querySelectorAll('button[data-ground]').forEach(btn => {
                btn.onclick = async () => {
                    if (design.bgImage && !(await window.App.Dialog.confirm('背景の写真を外しますか？', { ok: '外す', danger: true }))) return;
                    design.bgImage = '';
                    window.App.Themes.setGround(design, btn.dataset.ground);
                    if (onChange) onChange();
                    renderBody();
                };
            });

            // 全体背景の画像（背景色の横の「背景画像」）
            // そのまま保存すると数MBになり、本番でモニター・全端末に配信されて
            // 重くなるので、フルHD以下のJPEGに縮小してから入れる。
            const bgPick = body.querySelector('button[data-bgimg-pick]');
            const bgInput = body.querySelector('input[data-bgimg-input]');
            if (bgPick && bgInput) {
                bgPick.onclick = () => bgInput.click();
                bgInput.onchange = (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    const done = (dataUrl) => {
                        design.bgImage = dataUrl;
                        if (onChange) onChange();
                        renderBody();
                    };
                    if (window.App.Themes && window.App.Themes.compressImage) {
                        window.App.Themes.compressImage(file).then(done).catch(() => {});
                    } else {
                        const reader = new FileReader();
                        reader.onload = (ev) => done(ev.target.result);
                        reader.readAsDataURL(file);
                    }
                };
            }
            // ロゴ・飾りの文字（どの画面にも出す）
            body.querySelectorAll('button[data-decor]').forEach(btn => {
                btn.onclick = () => { design[btn.dataset.decor] = btn.dataset.val; if (onChange) onChange(); renderBody(); };
            });
            const decorText = body.querySelector('input[data-decor-text]');
            if (decorText) {
                decorText.oninput = () => { design.cornerText = decorText.value; if (onChange) onChange(); };
                decorText.onchange = () => renderBody();
            }
            const logoPick = body.querySelector('button[data-logo-pick]');
            const logoInput = body.querySelector('input[data-logo-input]');
            if (logoPick && logoInput) {
                logoPick.onclick = () => logoInput.click();
                logoInput.onchange = (e) => {
                    const file = e.target.files[0];
                    if (!file) return;
                    // 透明を残すため PNG のまま、長い辺 600px までに縮める
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        const img = new Image();
                        img.onload = () => {
                            const k = Math.min(1, 600 / Math.max(img.width, img.height));
                            const cv = document.createElement('canvas');
                            cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
                            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                            design.logoImage = cv.toDataURL('image/png');
                            if (onChange) onChange();
                            renderBody();
                        };
                        img.onerror = () => { design.logoImage = ev.target.result; if (onChange) onChange(); renderBody(); };
                        img.src = ev.target.result;
                    };
                    reader.readAsDataURL(file);
                };
            }
            body.querySelector('button[data-logo-clear]')?.addEventListener('click', () => {
                design.logoImage = '';
                if (onChange) onChange();
                renderBody();
            });
            // オン／オフの設定（オフの時だけ 'off' を持つ）— 解答者のスマホにも画像 など
            body.querySelectorAll('input[data-design-flag]').forEach(chk => {
                chk.onchange = () => { design[chk.dataset.designFlag] = chk.checked ? '' : 'off'; if (onChange) onChange(); renderBody(); };
            });
            // この問題だけの背景
            body.querySelector('button[data-qbg-pick]')?.addEventListener('click', () => {
                const QI = window.App.QuestionImage;
                if (!QI || !window.App.ItemImage) return;
                window.App.ItemImage.pick((url) => { QI.bg = url; QI.bgChanged(); renderBody(); }, 1600, 900);
            });
            body.querySelector('button[data-qbg-clear]')?.addEventListener('click', () => {
                const QI = window.App.QuestionImage;
                if (!QI) return;
                QI.bg = null; QI.bgChanged(); renderBody();
            });
            body.querySelector('button[data-bgimg-clear]')?.addEventListener('click', () => {
                design.bgImage = '';
                if (onChange) onChange();
                renderBody();
            });

            // 問題文の設定 → タイトルの設定へ
            body.querySelectorAll('button[data-select-object]').forEach(btn => {
                btn.onclick = () => this.selectObject(btn.dataset.selectObject);
            });

            // ブリッジ/結果の画面: 背景画像を使うかのチェック、ブリッジの文言
            body.querySelectorAll('input[type="checkbox"][data-check-key]').forEach(chk => {
                chk.onchange = () => {
                    design[chk.dataset.checkKey] = chk.checked;
                    if (onChange) onChange();
                };
            });
            const qNumInp = body.querySelector('input[data-qnum-text]');
            if (qNumInp) qNumInp.oninput = () => {
                if (window.App.Creator) {
                    window.App.Creator.qNumText = qNumInp.value;
                    window.App.Creator.updateRealStage();
                }
            };

            // サウンド: 行を押すと選ぶシート（host_sound_library.js）。上げた音・標準が届いたら名前を描き直す
            const sndRows = body.querySelector('[data-snd-rows]');
            if (sndRows && window.App.SoundLibrary) {
                const changed = () => { if (onChange) onChange(); renderBody(); };
                window.App.SoundLibrary.wireRows(sndRows, 'set', design, changed);
                body.querySelector('[data-snd-reset]')?.addEventListener('click', () => {
                    window.App.Sound.KEYS.forEach(k => { design[k] = ''; });
                    window.App.Sound.fresh(design);
                    changed();
                });
                if (this._sndRefresh) { document.removeEventListener('qc-sound-pool', this._sndRefresh); document.removeEventListener('qc-sound-std', this._sndRefresh); }
                this._sndRefresh = () => { if (document.body.contains(sndRows)) renderBody(); };
                document.addEventListener('qc-sound-pool', this._sndRefresh);
                document.addEventListener('qc-sound-std', this._sndRefresh);
            }
        };

        const renderBody = () => {
            const body = container.querySelector('#design-subtab-body');
            const tab = this._activeDesignTab;
            if (pcAcc && activeBody === bodyHtml && (tab === 'text' || tab === 'object')) {
                body.innerHTML = objList().map(([k, t]) => {
                    secSel = k;
                    let h = '';
                    try { h = bodyHtml[tab](); } finally { secSel = null; }
                    if (!h.trim()) return ''; // この場面に中身が無い見出しは出さない
                    return `<section class="ds-sec"><div class="ds-sec-h">${t}</div>${face(h)}</section>`;
                }).join('') + (() => {
                    // 前はテーマの「詳細設定 ▸」の中 — 書体・飾りは文字に、選択肢の形・並び・問題文の見せ方は枠・背景に
                    const P = lookParts();
                    if (!P) return '';
                    if (tab === 'text') return `<section class="ds-sec ds-sec-look"><div class="ds-sec-h">書体・飾り</div>${face(P.fonts + P.fx)}</section>`;
                    return `<section class="ds-sec ds-sec-look"><div class="ds-sec-h">形・並び</div>${face(P.skin)}</section>`;
                })();
            } else {
                const h = activeBody[tab]();
                body.innerHTML = pcAcc && activeBody !== bodyHtml && ['text', 'object', 'timer'].includes(tab) ? face(h) : h; // タイトル・第○問・結果の場面も1枚の面に
            }
            if (pcAcc && tab === 'sound') this._soundCards(body.querySelector('.snd-list'));
            wireBody(body);
            // PC: 開いている見出しの真下に中身（縦に開く形）
            if (pcAcc) {
                const on = container.querySelector(`.design-subtab-btn[data-tab="${tab}"]`);
                if (on && on.nextElementSibling !== body) on.after(body);
                body.classList.toggle('hidden', !!this._dsCollapsed);
                if (on) on.classList.toggle('ds-closed', !!this._dsCollapsed);
            }
        };

        container.innerHTML = `
            <div class="ds-tabs">
                ${tabs.map(t => `
                    <button type="button" class="design-subtab-btn${this._activeDesignTab === t.key ? ' on' : ''}" data-tab="${t.key}">${t.label}</button>
                `).join('')}
            </div>
            <div id="design-subtab-body"></div>
        `;
        const pcAcc = !!(window.App.CreatorDesktop && window.App.CreatorDesktop.isDesktop() && container.closest('#cp-right'));
        container.classList.toggle('ds-acc', pcAcc);
        if (!pcAcc) this._dsCollapsed = false;
        container.querySelectorAll('.design-subtab-btn').forEach(btn => {
            btn.onclick = () => {
                // PC: 開いている見出しをもう一度押すと閉じる
                if (pcAcc && btn.dataset.tab === this._activeDesignTab) {
                    this._dsCollapsed = !this._dsCollapsed;
                    container.querySelector('#design-subtab-body')?.classList.toggle('hidden', this._dsCollapsed);
                    btn.classList.toggle('ds-closed', this._dsCollapsed);
                    return;
                }
                this._dsCollapsed = false;
                container.querySelectorAll('.design-subtab-btn').forEach(b => b.classList.remove('ds-closed'));
                this._activeDesignTab = btn.dataset.tab;
                container.querySelectorAll('.design-subtab-btn').forEach(b => b.classList.toggle('on', b.dataset.tab === this._activeDesignTab));
                renderBody();
            };
        });
        renderBody();
    },

    // PC のサウンド: 場面のまとまりごとに薄い面へ（スマホは行ごとの地のまま）
    _soundCards: function (list) {
        if (!list) return;
        let c = null;
        [...list.children].forEach(x => {
            if (x.matches('.snd-group')) { c = null; return; }
            if (!c) { c = document.createElement('div'); c.className = 'ds-card'; x.before(c); }
            c.appendChild(x);
        });
    },

    // カラーパレットピッカー — a tile-grid accordion (6 curated palettes)
    // instead of the native OS color wheel every time, plus a HEX field
    // and a collapsed 詳細カスタム section for the native picker when a
    // tile isn't exactly right. Applies live (each tile/HEX/native pick
    // calls onChange immediately) — 閉じる just dismisses the popup.
    // Compact anchored dropdown (not a full-screen modal) — positioned
    // right by the swatch that opened it, like Office's fill-color
    // dropdown, so the live preview above stays visible and updates as
    // colors are picked, instead of being covered by the picker.
    _openColorPickerModal: function (design, key, label, anchorEl, onChange) {
        document.getElementById('design-color-popover')?.remove();

        const isHex = v => /^#[0-9a-fA-F]{6}$/.test(v || '');
        const sameColor = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();

        const pop = document.createElement('div');
        pop.id = 'design-color-popover';
        pop.style.cssText = `
            position:fixed; width:236px; max-height:70vh; overflow-y:auto; z-index:10001;
            background:#1e1e23; border-radius:14px;
            box-shadow:0 12px 30px rgba(0,0,0,0.6); padding:10px;
        `;
        pop.innerHTML = `
            <div style="font-size:var(--fs-sm); color:#ccc; font-weight:400; margin-bottom:6px;">${label}</div>
            <select id="color-popover-palette-select" style="
                width:100%; padding:5px 6px; margin-bottom:6px; background:#1a1a1a; border:1px solid #333;
                border-radius:6px; color:#ccc; font-size:var(--fs-sm); font-weight:400; box-sizing:border-box; cursor:pointer;
            ">
                ${this._colorPalettes.map((p, i) => `<option value="${i}">${p.name}</option>`).join('')}
                <option value="transparent">透明</option>
            </select>
            <div id="color-popover-grid" style="display:grid; grid-template-columns: repeat(5, 1fr); gap:4px; padding:2px 0 4px;"></div>
            <div style="display:flex; align-items:center; gap:6px; margin-top:2px;">
                <label style="font-size:var(--fs-sm); color:#8b8b95; flex:0 0 auto;">HEX</label>
                <input type="text" id="color-popover-hex" value="${isHex(design[key]) ? design[key] : ''}" placeholder="#RRGGBB" style="
                    flex:1; min-width:0; padding:4px 6px; background:#0c0c0f; border:1px solid #3a3a42;
                    border-radius:5px; color:#fff; font-size:var(--fs-sm);
                ">
                <input type="color" id="color-popover-native" title="詳細カスタム" value="${this._toHexOrDefault(design[key])}" style="
                    flex:0 0 24px; width:24px; height:24px; padding:0; border:1px solid #3a3a42; border-radius:5px; background:none; cursor:pointer;
                ">
            </div>
            ${key === 'mainBgColor' ? '<div id="color-popover-bgimg"></div>' : ''}
        `;
        // 押した所のそばの小窓。暗い後ろは無く、ふわっと出て消えるだけ（Esc・外側で閉じる）
        const close = () => {
            window.App.Sheet.hide(pop);
            document.removeEventListener('mousedown', onOutsideClick, true);
        };
        window.App.Sheet.show(pop, close, { full: true, pop: true });

        // Positioned once the real content (palette grid) is in, below —
        // computed after renderAccordion() further down, not here, since
        // the height needed depends on that content.
        const positionPopover = () => {
            const r = anchorEl.getBoundingClientRect();
            const popH = pop.offsetHeight;
            const spaceBelow = window.innerHeight - r.bottom;
            const top = (spaceBelow >= popH + 8 || spaceBelow >= r.top)
                ? Math.min(r.bottom + 6, window.innerHeight - popH - 6)
                : Math.max(6, r.top - popH - 6);
            const left = Math.min(Math.max(6, r.left), window.innerWidth - 236 - 6);
            pop.style.top = `${Math.max(6, top)}px`;
            pop.style.left = `${left}px`;
        };

        const hexInp = pop.querySelector('#color-popover-hex');
        const nativeInp = pop.querySelector('#color-popover-native');
        const paletteSelect = pop.querySelector('#color-popover-palette-select');
        const grid = pop.querySelector('#color-popover-grid');

        // Renders the tile grid for whichever palette is currently selected
        // in the pulldown. This does NOT touch `design[key]` or the select's
        // value itself — it's purely "show me palette N's tiles", called both
        // when the user switches palettes (just browsing) and after a color
        // is applied (to refresh the selected-tile highlight).
        const renderGrid = () => {
            grid.style.display = 'grid';
            const p = this._colorPalettes[this._openPaletteIdx];
            grid.innerHTML = p.colors.map(c => `
                <button type="button" class="color-palette-tile" data-color="${c}" title="${c}" style="
                    aspect-ratio:1; background:${c}; border-radius:3px; cursor:pointer;
                    border:${sameColor(c, design[key]) ? '2px solid #c9a24a' : '1px solid rgba(255,255,255,0.15)'};
                    box-shadow:${sameColor(c, design[key]) ? '0 0 5px rgba(201, 162, 74,0.7)' : 'none'};
                "></button>
            `).join('');
            grid.querySelectorAll('.color-palette-tile').forEach(tbtn => {
                tbtn.onclick = () => applyColor(tbtn.dataset.color);
            });
        };

        const hideGrid = () => {
            grid.style.display = 'none';
            grid.innerHTML = '';
        };

        // Sets the pulldown + grid to match `design[key]`'s current value —
        // called only when the popover first opens, not on every render, so
        // that browsing palettes from the dropdown afterward isn't fought by
        // this re-derivation snapping the select back to 透明.
        const syncFromDesign = () => {
            if (design[key] === 'transparent') {
                paletteSelect.value = 'transparent';
                hideGrid();
            } else {
                paletteSelect.value = String(this._openPaletteIdx);
                renderGrid();
            }
        };

        const applyColor = (hex) => {
            design[key] = hex;
            hexInp.value = hex;
            nativeInp.value = this._toHexOrDefault(hex);
            renderGrid();
            positionPopover();
            if (onChange) onChange();
        };

        const applyTransparent = () => {
            design[key] = 'transparent';
            hexInp.value = '';
            hideGrid();
            positionPopover();
            if (onChange) onChange();
        };

        paletteSelect.onchange = () => {
            if (paletteSelect.value === 'transparent') {
                applyTransparent();
            } else {
                this._openPaletteIdx = parseInt(paletteSelect.value, 10);
                renderGrid();
                positionPopover();
            }
        };

        // 全体背景 only — merges the image-upload option into this same
        // popover instead of a separate icon hanging below the swatch.
        const renderBgImgSection = () => {
            if (key !== 'mainBgColor') return;
            const bgImgEl = pop.querySelector('#color-popover-bgimg');
            const bgImg = design.bgImage || '';
            const hasBgImg = bgImg.startsWith('data:') || bgImg.startsWith('http');
            bgImgEl.innerHTML = `
                <div style="display:flex; align-items:center; gap:6px; margin-top:8px; padding-top:8px; border-top:1px dashed #333;">
                    <button type="button" id="color-popover-bgimg-file-btn" title="共通の背景に画像" style="
                        flex:1; min-width:0; padding:5px 6px; font-size:var(--fs-sm); background:none;
                        border:1px dashed ${hasBgImg ? '#00ff88' : '#3a3a42'}; border-radius:5px;
                        color:${hasBgImg ? '#00ff88' : '#8b8b95'}; cursor:pointer;
                    ">画像を使う${hasBgImg ? '（設定済み）' : ''}</button>
                    ${hasBgImg ? `<button type="button" id="color-popover-bgimg-clear-btn" title="画像をクリア" style="
                        flex:0 0 auto; padding:5px 8px; font-size:var(--fs-sm); background:none; border:1px dashed #ff8888;
                        border-radius:5px; color:#ff8888; cursor:pointer;
                    ">×</button>` : ''}
                    <input type="file" accept="image/*" id="color-popover-bgimg-file-input" style="display:none;">
                </div>
            `;
            bgImgEl.querySelector('#color-popover-bgimg-file-btn').onclick = () => {
                bgImgEl.querySelector('#color-popover-bgimg-file-input').click();
            };
            bgImgEl.querySelector('#color-popover-bgimg-file-input').addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = (ev) => {
                    design.bgImage = ev.target.result;
                    renderBgImgSection();
                    positionPopover();
                    if (onChange) onChange();
                };
                reader.readAsDataURL(file);
            });
            bgImgEl.querySelector('#color-popover-bgimg-clear-btn')?.addEventListener('click', () => {
                design.bgImage = '';
                renderBgImgSection();
                positionPopover();
                if (onChange) onChange();
            });
        };

        this._openPaletteIdx = 0; // when not 透明, always start on 1. ビビッド's grid
        syncFromDesign();
        renderBgImgSection();
        positionPopover();

        hexInp.addEventListener('change', () => {
            if (isHex(hexInp.value)) applyColor(hexInp.value);
            else hexInp.value = isHex(design[key]) ? design[key] : '';
        });
        nativeInp.addEventListener('input', () => applyColor(nativeInp.value));

        // クリックアウトで閉じる — a floating dropdown like this (not a
        // confirm-style modal) is expected to dismiss that way.
        const onOutsideClick = (e) => {
            if (pop.contains(e.target) || e.target === anchorEl) return;
            close();
        };
        setTimeout(() => document.addEventListener('mousedown', onOutsideClick, true), 0);
    },


    // 選択肢の配置 popup — rows × cols must cover every choice already
    // added, or the grid would silently drop some off-screen; block
    // confirming until it does instead of letting that happen quietly.
    _openGridModal: function (design, onChange) {
        const existing = document.getElementById('design-grid-modal');
        if (existing) existing.remove();

        // .row-input covers 並べ替え/多答/連想 rows too (only .choice-row's
        // input is .choice-text-input) — without it this count silently
        // read 0 for those types, so "not enough cells" validation below
        // never actually caught anything for them.
        // パネル指名モードはパネルの数で数える
        const panelRows = document.querySelectorAll('#pb-list .pb-row');
        const isPanel = panelRows.length > 0;
        const isNumGame = !!document.getElementById('ng-items-list');
        const choiceCount = isPanel ? panelRows.length
            : document.querySelectorAll('#creator-form-container .choice-text-input, #creator-form-container .row-input').length;
        const isAssoc = ((window.App.Creator && window.App.Creator.currentType) || '').startsWith('assoc');
        const ct2 = (window.App.Creator && window.App.Creator.currentType) || '';
        const rank2 = ct2 === 'sort' && !!(window.App.Creator && window.App.Creator.rankPick);
        const itemWord = isPanel ? 'パネル' : isNumGame ? '項目' : isAssoc ? 'ヒント' : rank2 ? '候補' : ct2 === 'sort' ? '項目' : ct2 === 'choice_multi' ? 'カード' : '選択肢';
        const gridLabel = `${itemWord}の配置`;
        const unit = isPanel ? '枚' : '個'; // パネルは「枚」で数える

        const now = window.App.ItemGrid.shape();
        const overlay = document.createElement('div');
        overlay.id = 'design-grid-modal';
        overlay.className = 'design-modal-overlay';
        overlay.innerHTML = `
            <div class="design-modal-content">
                <h3 class="modal-title">${gridLabel}</h3>
                <div style="display:flex; gap:12px; margin-bottom:6px;">
                    <div style="flex:1;">
                        <label style="color:#8b8b95; font-size:var(--fs-sm); display:block; margin-bottom:4px; text-align:center;">行数</label>
                        <div class="gm-step">
                            <button type="button" class="gm-btn" data-gm="grid-modal-rows" data-d="-1" aria-label="1つ減らす">−</button>
                            <input type="number" id="grid-modal-rows" min="1" max="10" value="${now.rows}" readonly>
                            <button type="button" class="gm-btn" data-gm="grid-modal-rows" data-d="1" aria-label="1つ増やす">＋</button>
                        </div>
                    </div>
                    <div style="flex:1;">
                        <label style="color:#8b8b95; font-size:var(--fs-sm); display:block; margin-bottom:4px; text-align:center;">列数</label>
                        <div class="gm-step">
                            <button type="button" class="gm-btn" data-gm="grid-modal-cols" data-d="-1" aria-label="1つ減らす">−</button>
                            <input type="number" id="grid-modal-cols" min="1" max="10" value="${now.cols}" readonly>
                            <button type="button" class="gm-btn" data-gm="grid-modal-cols" data-d="1" aria-label="1つ増やす">＋</button>
                        </div>
                    </div>
                </div>
                <div id="grid-modal-error" style="color:#ff5555; font-size:var(--fs-sm); text-align:center; min-height:1.2em; margin-bottom:6px;"></div>
                <div class="qd-btns">
                    <button type="button" class="qd-btn qd-cancel" id="grid-modal-cancel">${window.App.Dialog.cancelWord()}</button>
                    <button type="button" class="qd-btn qd-ok" id="grid-modal-ok">決定</button>
                </div>
            </div>
        `;
        const close = () => window.App.Sheet.hide(overlay);
        window.App.Sheet.show(overlay, close);
        // −／＋で行数・列数を変える（キーボードを出さない）。今モニターに出る形から始める
        const rowsEl = overlay.querySelector('#grid-modal-rows');
        const colsEl = overlay.querySelector('#grid-modal-cols');
        const hint = overlay.querySelector('#grid-modal-error');
        const showHint = () => {
            const r = parseInt(rowsEl.value) || 0, c = parseInt(colsEl.value) || 0;
            hint.style.color = r && c && choiceCount && r * c < choiceCount ? '#ff5555' : '#8b8b95';
            hint.textContent = r && c ? `${r}行 × ${c}列 ＝ ${r * c}マス${choiceCount && r * c < choiceCount ? `（${itemWord}${choiceCount}${unit}に足りません）` : ''}` : '';
        };
        overlay.querySelectorAll('.gm-btn').forEach(btn => {
            btn.onclick = () => {
                const el = overlay.querySelector('#' + btn.dataset.gm);
                el.value = Math.max(1, Math.min(10, (parseInt(el.value) || 1) + parseInt(btn.dataset.d)));
                showHint();
            };
        });
        showHint();
        overlay.querySelector('#grid-modal-cancel').onclick = close;
        overlay.querySelector('#grid-modal-ok').onclick = () => {
            const rowsInp = overlay.querySelector('#grid-modal-rows');
            const colsInp = overlay.querySelector('#grid-modal-cols');
            const rows = parseInt(rowsInp.value) || 0;
            const cols = parseInt(colsInp.value) || 0;
            const errEl = overlay.querySelector('#grid-modal-error');

            if (rows > 0 && cols > 0 && choiceCount > 0 && rows * cols < choiceCount) {
                errEl.textContent = `行列が足りません（${itemWord}は${choiceCount}${unit}あります）`;
                return;
            }

            window.App.ItemGrid.put(design, rows, cols);
            close();
            if (window.App.Creator) window.App.Creator.applyDesignToPreview();
            const summary = document.getElementById('design-grid-summary');
            if (summary) summary.textContent = `${rows}行 × ${cols}列`;
            if (onChange) onChange();
        };
    },

};

// Kick off the app-wide サウンドのデフォルト fetch as soon as this script
// loads (firebase.js runs first, so window.db is already available) —
// by the time a user opens the Creator, the cache is almost always ready.
App.Design.preloadAppDefaultSounds();
