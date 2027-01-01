/* =========================================================
 * theme_presets.js — デザインテーマ
 *
 * テーマ = 「番組の見た目一式」（背景・問題枠・選択肢・正解表示の色、
 * フォント、アクセント色）。テーマを選ぶとセット共通のデザイン
 * （App.Data.currentDesign）にまとめて書き込まれ、その後で個別の色を
 * 触れば、その部分だけテーマから上書きされる。
 *
 * 軽さのための約束:
 * ・フォントは使うテーマが選ばれた時だけ読み込む（ensureFont）
 * ・テーマ自体は色とフォント名だけ — 画像は持たない
 * =======================================================*/

window.App = window.App || {};

App.Themes = {
    // フォント — key は design.fontFamily に保存される値。
    // google: Google Fonts の family 指定（未指定ならOS標準フォントで読み込み不要）
    //   バラエティ番組で見かける系統だけを10種類（使う時だけ読み込む）
    FONTS: {
        '':        { name: '標準',           css: '' },
        'gothic':  { name: '太ゴシック',       css: "'M PLUS 1p', 'Hiragino Kaku Gothic ProN', sans-serif", google: 'M+PLUS+1p:wght@800;900' },
        'telop':   { name: 'テレビ太字',       css: "'LINE Seed JP', 'M PLUS 1p', 'Hiragino Kaku Gothic ProN', sans-serif", google: 'LINE+Seed+JP:wght@800' },
        'heavy':   { name: '極太',             css: "'Dela Gothic One', 'M PLUS 1p', sans-serif", google: 'Dela+Gothic+One' },
        'rounded': { name: '丸ゴシック',       css: "'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', sans-serif", google: 'M+PLUS+Rounded+1c:wght@700;800' },
        'pop':     { name: 'ポップ',           css: "'RocknRoll One', 'M PLUS Rounded 1c', sans-serif", google: 'RocknRoll+One' },
        'cute':    { name: 'まるもじ',         css: "'Hachi Maru Pop', 'M PLUS Rounded 1c', sans-serif", google: 'Hachi+Maru+Pop' },
        'hand':    { name: '手書き',           css: "'Yusei Magic', 'M PLUS Rounded 1c', sans-serif", google: 'Yusei+Magic' },
        'brush':   { name: '筆文字',           css: "'Yuji Boku', 'Shippori Mincho', serif", google: 'Yuji+Boku' },
        'deco':    { name: '飾り文字',         css: "'Rampart One', 'Dela Gothic One', sans-serif", google: 'Rampart+One' },
        'mincho':  { name: '特番明朝',         css: "'Shippori Mincho', 'Hiragino Mincho ProN', serif", google: 'Shippori+Mincho:wght@700;800' },
        'pixel':   { name: 'ドット',           css: "'DotGothic16', monospace", google: 'DotGothic16' },
    },

    // 文字の飾り — 選ぶだけでテロップっぽくなる「型」。細かい所（縁・影・色・付ける場所）は詳細で上書き
    //   stroke: 縁の太さ（none / thin / thick）  shadow: 影（none / drop / offset / glow / solid）
    //   fill  : 文字の色を上書き（金文字など。空なら部品ごとの文字色のまま）
    TEXT_FX: {
        none:  { name: 'なし',   stroke: 'none',  strokeColor: '#000000', shadow: 'none',   shadowColor: '#000000', fill: '' },
        telop: { name: 'テロップ', stroke: 'thick', strokeColor: '#000000', shadow: 'drop',   shadowColor: 'rgba(0,0,0,0.7)', fill: '' },
        gold:  { name: '金文字', stroke: 'thin',  strokeColor: '#3a2500', shadow: 'solid',  shadowColor: '#7a5600', fill: '#ffd84a' },
        neon:  { name: 'ネオン', stroke: 'none',  strokeColor: '#000000', shadow: 'glow',   shadowColor: '', fill: '' },
        pop:   { name: 'ポップ', stroke: 'thin', strokeColor: '#1f1147', shadow: 'offset', shadowColor: 'rgba(0,0,0,0.35)', fill: '' },
        solid: { name: '立体',   stroke: 'thin',  strokeColor: '#000000', shadow: 'solid',  shadowColor: '#000000', fill: '' },
    },
    STROKE_W: { none: '0', thin: '0.03em', thick: '0.06em' }, // 太いと漢字の線がつぶれる（縁は字の内側にもかかるため）
    // 影の作り方（c は影の色）
    shadowCss: function (kind, c) {
        if (kind === 'drop') return `0 0.06em 0.14em ${c}`;
        if (kind === 'offset') return `0.06em 0.07em 0 ${c}`;
        if (kind === 'glow') return `0 0 0.06em #ffffff, 0 0 0.25em ${c}, 0 0 0.6em ${c}`;
        if (kind === 'solid') return `0.03em 0.03em 0 ${c}, 0.06em 0.06em 0 ${c}, 0.08em 0.1em 0.1em rgba(0,0,0,0.45)`;
        return 'none';
    },
    // 今のデザインの飾り（型＋詳細の上書き）。前から作ってあるセットは「なし」のまま（見た目が勝手に変わらないように）
    textFx: function (design) {
        const d = design || {};
        const id = d.textFx || 'none';
        const base = this.TEXT_FX[id] || this.TEXT_FX.none;
        const pick = (k) => (d['tfx_' + k] !== undefined && d['tfx_' + k] !== '') ? d['tfx_' + k] : base[k];
        const accent = d.accentColor || '#00e5ff';
        const r = { id, stroke: pick('stroke'), strokeColor: pick('strokeColor'), shadow: pick('shadow'), shadowColor: pick('shadowColor') || accent, fill: pick('fill') };
        r.on = r.stroke !== 'none' || r.shadow !== 'none' || !!r.fill;
        return r;
    },
    // 見本（設定画面のボタン）に使う、飾りのインライン style
    fxInline: function (fx) {
        const st = fx.stroke === 'none' ? '' : `-webkit-text-stroke:${this.STROKE_W[fx.stroke]} ${fx.strokeColor}; paint-order:stroke fill;`;
        return `${st} text-shadow:${this.shadowCss(fx.shadow, fx.shadowColor)};${fx.fill ? ` color:${fx.fill};` : ''}`;
    },
    // 書体の見本だけ先に読む（名前の文字だけの小さな読み込み）
    _previewFonts: {},
    previewFont: function (key) {
        const f = this.FONTS[key || ''];
        if (!f || !f.google || this._loadedFonts[key] || this._previewFonts[key]) return;
        this._previewFonts[key] = true;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${f.google}&text=${encodeURIComponent(f.name + '第1問')}&display=swap`;
        document.head.appendChild(link);
    },
    // パネル（パネル指名・パネル）の色 — 古いデザインに無ければテーマの色
    PANEL_KEYS: ['pbBg', 'pbText', 'pbBorder', 'pbOk', 'pbOkText', 'pbDone', 'pbDoneText', 'pbGloss'],
    panelColor: function (design, key) {
        const d = design || {};
        if (d[key] !== undefined && d[key] !== '') return d[key];
        const t = this.get(d.themeId);
        return (t && t.colors[key]) || '';
    },

    // 一覧の順番がそのまま選択画面の並び。
    // 番組のセット（tv）: 舞台・部品・色の組・動きの4枚で描く（theme_tv.css）。字には影も光も付けない。
    //   id は前のテーマを引き継ぐ（前に作ったセットは fresh が読み替える）
    // 着せ替え（group: 'dress'）: 新聞・学校・レトロ。描き方は番組のセットと同じ（tv）
    list: [
        {
            id: 'golden', name: '夜の特番', desc: '青いガラスと金の札',
            fx: 'none', font: 'telop', accent: '#ffd24a', timer: 'ball', bridge: { style: 'tv', bg: '#1a4fd0', text: '#ffffff' },
            tv: {
                ground: 'glass', ball: '1', four: true,
                q: '#f6f8ff', qText: '#10164a', qFrame: 'color-mix(in srgb, var(--th-bg) 42%, #0a0a3c)', name: 'color-mix(in srgb, var(--th-bg) 42%, #0a0a3c)', qRim: '#dfe9ff', key: '#d8131f', tag: 'transparent', tagText: 'var(--th-accent)',
                face: 'color-mix(in srgb, var(--th-bg) 26%, #070720)', faceText: '#ffffff', rim: '#c9d8ff', depth: '#04041a', radius: '2.4cqh', num: '#ffb800', numText: '#ffffff',
                base: 'color-mix(in srgb, var(--th-bg) 45%, #9fc0ff)', ink: '#ffffff', out: '#0a0f45', hot: '#ffd62e', good: '#ffd62e', goodText: '#1a1200',
            },
            palettes: [{ name: '青と金', bg: '#1a4fd0', accent: '#ffd24a' }, { name: '紫と金', bg: '#6a2bc4', accent: '#ffd24a' }, { name: '緑と金', bg: '#0b7d57', accent: '#ffd24a' }, { name: 'えんじと金', bg: '#a3173a', accent: '#ffd24a' }],
            colors: {
                mainBgColor: '#1a4fd0',
                qTextColor: '#10164a', qBgColor: '#f6f8ff', qBorderColor: '#ffd24a',
                cTextColor: '#ffffff', cBgColor: '#0c1440', cBorderColor: '#c9d8ff',
                revealTextColor: '#1a1200', revealBorderColor: '#ffd62e', revealBgColor: '#ffd62e',
                pbBg: '#0c1440', pbText: '#ffffff', pbBorder: '#c9d8ff', pbOk: '#ffd62e', pbOkText: '#1a1200', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            id: 'classic', name: '早押し決戦', desc: '赤い光の筋と黄色の札',
            fx: 'none', font: 'gothic', accent: '#ffe014', timer: 'ball', bridge: { style: 'tv', bg: '#d0141e', text: '#ffffff' },
            tv: {
                ground: 'rays', slant: '1', cols: 2,
                q: '#0b0b0d', qText: '#ffffff', qFrame: '#0b0b0d', qRim: 'var(--th-accent)', key: 'var(--th-accent)', tag: 'var(--th-accent)', tagText: '#0b0b0d',
                face: '#ffffff', faceText: '#0b0b0d', rim: '#0b0b0d', depth: '#0b0b0d', radius: '0.8cqh', num: 'color-mix(in srgb, var(--th-bg) 88%, #000)', numText: '#ffffff',
                base: '#0b0b0d', ink: '#ffffff', out: '#0b0b0d', hot: '#c8141f', good: '#ffe014', goodText: '#0b0b0d',
            },
            palettes: [{ name: '赤と黄', bg: '#d0141e', accent: '#ffe014' }, { name: '青と黄', bg: '#1560d8', accent: '#ffe014' }, { name: '緑と黄', bg: '#0b8a3e', accent: '#ffe014' }, { name: '橙と黄', bg: '#e2590c', accent: '#ffe014' }],
            colors: {
                mainBgColor: '#d0141e',
                qTextColor: '#ffffff', qBgColor: '#0b0b0d', qBorderColor: '#ffe014',
                cTextColor: '#0b0b0d', cBgColor: '#ffffff', cBorderColor: '#0b0b0d',
                revealTextColor: '#1a1200', revealBorderColor: '#ffd62e', revealBgColor: '#ffd62e',
                pbBg: '#ffffff', pbText: '#0b0b0d', pbBorder: '#0b0b0d', pbOk: '#ffd62e', pbOkText: '#1a1200', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            id: 'pop', name: '昼のバラエティ', desc: '星柄の地と黒い枠の板',
            fx: 'none', font: 'telop', accent: '#ff3d2e', timer: 'ball', bridge: { style: 'tv', bg: '#35c3cf', text: '#ffffff' },
            tv: {
                ground: 'stars', sticker: '1', cols: 2, four: true,
                q: '#ffffff', qText: '#111111', qFrame: '#17181c', qRim: '#ffffff', key: '#e0141e', tag: '#ffe12b', tagText: '#111111',
                face: '#ffffff', faceText: '#111111', rim: '#17181c', depth: '#17181c', radius: '0.6cqh', num: '#17181c', numText: '#ffffff',
                base: '#17181c', ink: '#ffffff', out: '#17181c', hot: '#e0141e', good: '#ffe12b', goodText: '#111111',
            },
            palettes: [{ name: '水色', bg: '#35c3cf', accent: '#ff3d2e' }, { name: '若草', bg: '#7cc84a', accent: '#ff3d2e' }, { name: '桃色', bg: '#ff8fb8', accent: '#2f6fe4' }, { name: '山吹', bg: '#ffc02e', accent: '#e5281e' }],
            colors: {
                mainBgColor: '#35c3cf',
                qTextColor: '#111111', qBgColor: '#ffffff', qBorderColor: '#ff3d2e',
                cTextColor: '#111111', cBgColor: '#ffffff', cBorderColor: '#17181c',
                revealTextColor: '#1a1200', revealBorderColor: '#ffd62e', revealBgColor: '#ffd62e',
                pbBg: '#ffffff', pbText: '#111111', pbBorder: '#17181c', pbOk: '#ffd62e', pbOkText: '#1a1200', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            id: 'clean', name: '知の殿堂', desc: '青い枠と白い板',
            fx: 'none', font: 'gothic', accent: '#c81e2a', timer: 'ball', bridge: { style: 'tv', bg: '#1c4fae', text: '#ffffff' },
            tv: {
                ground: 'grid',
                q: '#fffdf0', qText: '#101010', qFrame: '#e0b93c', qRim: '#fff6cf', key: '#d0121e', tag: '#c8141f', tagText: '#ffffff',
                face: '#f4f5f7', faceText: '#101010', rim: '#b9c1cf', depth: 'color-mix(in srgb, var(--th-bg) 45%, #000)', radius: '0.4cqh', num: 'color-mix(in srgb, var(--th-bg) 78%, #000)', numText: '#ffffff',
                base: 'color-mix(in srgb, var(--th-bg) 62%, #000)', ink: '#ffffff', out: '#0b1c46', hot: '#c8141f', good: '#ffd83a', goodText: '#101010',
            },
            palettes: [{ name: '青と白', bg: '#1c4fae', accent: '#c81e2a' }, { name: 'えんじと白', bg: '#8e1a30', accent: '#1c4fae' }, { name: '深緑と白', bg: '#12694c', accent: '#c81e2a' }, { name: '墨と白', bg: '#3a3f4a', accent: '#c81e2a' }],
            colors: {
                mainBgColor: '#1c4fae',
                qTextColor: '#101010', qBgColor: '#fffdf0', qBorderColor: '#e0b93c',
                cTextColor: '#101010', cBgColor: '#f4f5f7', cBorderColor: '#b9c1cf',
                revealTextColor: '#1a1200', revealBorderColor: '#ffd62e', revealBgColor: '#ffd62e',
                pbBg: '#f4f5f7', pbText: '#101010', pbBorder: '#b9c1cf', pbOk: '#ffd62e', pbOkText: '#1a1200', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            id: 'neon', name: '夜の街', desc: '桃色の灯りと水色の札',
            fx: 'none', font: 'telop', accent: '#27e6ff', timer: 'ball', bridge: { style: 'tv', bg: '#5a12a8', text: '#ffffff' },
            tv: {
                ground: 'lights', cols: 2,
                q: '#12041f', qText: '#ffffff', qFrame: '#ff2ea6', qRim: '#ffd1ec', key: '#fff04a', tag: '#ff2ea6', tagText: '#ffffff',
                face: '#12041f', faceText: '#ffffff', rim: 'var(--th-accent)', depth: 'color-mix(in srgb, var(--th-accent) 45%, #000)', radius: '1.6cqh', num: 'var(--th-accent)', numText: '#12041f',
                base: '#ff2ea6', ink: '#ffffff', out: '#2a0350', hot: '#27e6ff', good: '#fff04a', goodText: '#12041f',
            },
            palettes: [{ name: '紫と水色', bg: '#5a12a8', accent: '#27e6ff' }, { name: '紺と黄緑', bg: '#15309c', accent: '#b6ff3a' }, { name: '桃と黄', bg: '#c0127a', accent: '#ffe94a' }, { name: '黒と橙', bg: '#3a1a10', accent: '#ff9a2e' }],
            colors: {
                mainBgColor: '#5a12a8',
                qTextColor: '#ffffff', qBgColor: '#12041f', qBorderColor: '#ff2ea6',
                cTextColor: '#ffffff', cBgColor: '#12041f', cBorderColor: '#27e6ff',
                revealTextColor: '#1a1200', revealBorderColor: '#ffd62e', revealBgColor: '#ffd62e',
                pbBg: '#12041f', pbText: '#ffffff', pbBorder: '#27e6ff', pbOk: '#ffd62e', pbOkText: '#1a1200', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            id: 'plain', name: 'シンプル', desc: '白と黒の線だけ',
            fx: 'none', font: 'gothic', accent: '#111111', timer: 'ball', bridge: { style: 'tv', bg: '#ffffff', text: '#111111' },
            tv: {
                ground: '',
                q: '#ffffff', qText: '#111111', qFrame: '#111111', qRim: 'var(--th-accent)', key: '#d0121e', tag: '#111111', tagText: '#ffffff',
                face: '#ffffff', faceText: '#111111', rim: '#111111', depth: '#111111', radius: '0.4cqh', num: '#111111', numText: '#ffffff',
                base: '#111111', ink: 'var(--th-accent)', out: 'var(--th-bg)', hot: '#d0121e', good: '#ffd83a', goodText: '#111111',
            },
            palettes: [{ name: '白と黒', bg: '#ffffff', accent: '#111111' }, { name: '黒と白', bg: '#111111', accent: '#f2f2f2' }],
            colors: {
                mainBgColor: '#ffffff',
                qTextColor: '#111111', qBgColor: '#ffffff', qBorderColor: '#111111',
                cTextColor: '#111111', cBgColor: '#ffffff', cBorderColor: '#111111',
                revealTextColor: '#1a1200', revealBorderColor: '#ffd62e', revealBgColor: '#ffd62e',
                pbBg: '#ffffff', pbText: '#111111', pbBorder: '#111111', pbOk: '#ffd62e', pbOkText: '#1a1200', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            // 新聞記事 — 紙面を敷きつめた地に、白い切り抜き。縦書きの黒い札、正解は黄色いマーカー
            id: 'newspaper', group: 'dress', name: '新聞記事', desc: '紙面の地と縦書きの札',
            fx: 'none', font: 'mincho', accent: '#c8141f', timer: 'ball', bridge: { style: 'tv', bg: '#e4dbc4', text: '#141414' },
            tv: {
                ground: 'paper', tate: '1', qPat: 'rules',
                q: '#fffdf4', qText: '#141414', qFrame: '#141414', qRim: '#fffdf4', key: 'var(--th-accent)', tag: '#141414', tagText: '#fffdf4', name: 'var(--th-accent)',
                face: '#fffdf4', faceText: '#141414', rim: '#141414', depth: '#141414', radius: '0cqh', num: '#141414', numText: '#fffdf4',
                base: '#141414', ink: '#141414', out: '#fffdf4', hot: 'var(--th-accent)', good: '#ffe22e', goodText: '#141414',
            },
            palettes: [{ name: '生成りと赤', bg: '#e4dbc4', accent: '#c8141f' }, { name: 'うす桃と赤', bg: '#eebfae', accent: '#c8141f' }, { name: '灰と青', bg: '#c4cbd1', accent: '#1749a8' }, { name: 'うす緑と赤', bg: '#bfd0b4', accent: '#c8141f' }],
            colors: {
                mainBgColor: '#e4dbc4',
                qTextColor: '#141414', qBgColor: '#fffdf4', qBorderColor: '#141414',
                cTextColor: '#141414', cBgColor: '#fffdf4', cBorderColor: '#141414',
                revealTextColor: '#141414', revealBorderColor: '#ffe22e', revealBgColor: '#ffe22e',
                pbBg: '#fffdf4', pbText: '#141414', pbBorder: '#141414', pbOk: '#ffe22e', pbOkText: '#141414', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            // 学校 — 木の枠の黒板に、問題はチョークの字、選択肢は磁石で留めた紙
            id: 'school', group: 'dress', name: '学校', desc: '黒板のチョークと磁石の紙',
            fx: 'none', font: 'hand', accent: '#ffe04a', timer: 'clock', bridge: { style: 'tv', bg: '#1f5a43', text: '#ffffff' },
            tv: {
                ground: 'board', ball: '1', four: true, cols: 2, chalk: '1',
                q: 'color-mix(in srgb, var(--th-bg) 78%, #000)', qText: '#ffffff', qFrame: '#f4f6ee', qRim: 'transparent', key: 'var(--th-accent)', tag: '#ffe04a', tagText: '#1c2b24',
                face: '#fffef8', faceText: '#1c2b24', rim: '#d9ddd0', depth: 'color-mix(in srgb, var(--th-bg) 45%, #000)', radius: '0.5cqh', num: '#d8232a', numText: '#ffffff',
                base: '#9a6a3a', ink: '#ffffff', out: 'color-mix(in srgb, var(--th-bg) 62%, #000)', hot: '#d8232a', good: '#ffe04a', goodText: '#1c2b24', strip: '#7a4f27',
            },
            palettes: [{ name: '緑', bg: '#1f5a43', accent: '#ffe04a' }, { name: '青', bg: '#1f4a78', accent: '#ffe04a' }, { name: '黒', bg: '#33383c', accent: '#ffe04a' }, { name: 'えんじ', bg: '#7a2f3a', accent: '#ffe04a' }],
            colors: {
                mainBgColor: '#1f5a43',
                qTextColor: '#ffffff', qBgColor: '#184634', qBorderColor: '#f4f6ee',
                cTextColor: '#1c2b24', cBgColor: '#fffef8', cBorderColor: '#d9ddd0',
                revealTextColor: '#1c2b24', revealBorderColor: '#ffe04a', revealBgColor: '#ffe04a',
                pbBg: '#fffef8', pbText: '#1c2b24', pbBorder: '#d9ddd0', pbOk: '#ffe04a', pbOkText: '#1c2b24', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            // レトロゲーム — ドットで描いた景色に、角の欠けた黒い窓
            id: 'retro', group: 'dress', name: 'レトロゲーム', desc: 'ドットの景色と黒い窓',
            fx: 'none', font: 'pixel', accent: '#ffe600', timer: 'ball', bridge: { style: 'tv', bg: '#2a1a78', text: '#ffffff' },
            tv: {
                ground: 'dots', pixel: '1', four: true, cols: 2,
                q: '#08081a', qText: '#ffffff', qFrame: '#ffffff', qRim: '#08081a', key: 'var(--th-accent)', tag: '#08081a', tagText: 'var(--th-accent)',
                face: '#08081a', faceText: '#ffffff', rim: '#ffffff', depth: '#08081a', radius: '0cqh', num: '#d8131f', numText: '#ffffff',
                base: '#ffffff', ink: '#ffffff', out: '#08081a', hot: 'var(--th-accent)', good: '#ffe600', goodText: '#08081a', strip: '#08081a',
            },
            palettes: [{ name: '紫', bg: '#2a1a78', accent: '#ffe600' }, { name: '青', bg: '#2f86e0', accent: '#ffe600' }, { name: '赤', bg: '#c2405a', accent: '#ffe600' }, { name: '緑', bg: '#1d8a5a', accent: '#ffe600' }],
            colors: {
                mainBgColor: '#2a1a78',
                qTextColor: '#ffffff', qBgColor: '#08081a', qBorderColor: '#ffffff',
                cTextColor: '#ffffff', cBgColor: '#08081a', cBorderColor: '#ffffff',
                revealTextColor: '#08081a', revealBorderColor: '#ffe600', revealBgColor: '#ffe600',
                pbBg: '#08081a', pbText: '#ffffff', pbBorder: '#ffffff', pbOk: '#ffe600', pbOkText: '#08081a', pbDone: '#8d93a0', pbDoneText: '#e9ebf0', pbGloss: 'none',
            },
        },
        {
            // おもちゃ箱 — 空色の地に、赤い箱の縁・4色のボタン・まるもじ＋ブロックのような立体文字
            id: 'toybox', hidden: true, name: 'おもちゃ箱', desc: '空色×原色のにぎやかな箱',
            fx: 'solid', fxOver: { tfx_shadowColor: '#1e3a8a' }, font: 'rounded', accent: '#ef4444', timer: 'number', frame: '#ef4444',
            bridge: { style: 'count', bg: '#7dd3fc', text: '#1e3a8a' },
            skin: { c: 'button', pal: 'four', q: 'board', fx: '', frame: true },
            colors: {
                mainBgColor: '#7dd3fc',
                qTextColor: '#1e3a8a', qBgColor: '#ffffff', qBorderColor: '#ef4444',
                cTextColor: '#ffffff', cBgColor: '#2563eb', cBorderColor: '#ffffff',
                revealTextColor: '#1e3a8a', revealBorderColor: '#facc15', revealBgColor: '#facc15',
                pbBg: '#ef4444', pbText: '#ffffff', pbBorder: '#ffffff', pbOk: '#facc15', pbOkText: '#1e3a8a', pbDone: '#bae6fd', pbDoneText: '#60a5fa', pbGloss: '',
            },
        },
    ],

    get: function (id) {
        return this.list.find(t => t.id === id) || null;
    },

    // テーマを選んだままの値（色の組もふくむ）— 「自分で変えた所」は、これと違う所
    _plain: {},
    plainOf: function (id, idx) {
        const key = `${id}/${parseInt(idx) || 0}`;
        return this._plain[key] || (this._plain[key] = this.applyPalette(this.apply({}, id), parseInt(idx) || 0));
    },
    same: function (a, b) { return String(a || '').replace(/\s/g, '').toLowerCase() === String(b || '').replace(/\s/g, '').toLowerCase(); },

    // 前に保存したセットを今の番組のテーマに読み替える（2027-01-01 持ち主「全部はい」）— 前のテーマのままの値は今の値に、自分で変えた値はそのまま。
    //   画面へ渡す所（forQuestion）と作る画面に入る所（host_creator.js loadSet）で通す。1度読み替えたら design.look が LOOK になる
    LOOK: '3',
    LOOK2_BRIDGE: { golden: 'band', classic: 'count', pop: 'count', clean: 'spotlight', neon: 'shutter', plain: 'plain', newspaper: 'typewriter', school: 'typewriter', retro: 'typewriter' }, // look '2' の間の「第◯問」の動き。このままのセットは番組の板（tv）に、自分で選び直した動きはそのまま
    OLD_KEYS: ['mainBgColor','qTextColor','qBgColor','qBorderColor','cTextColor','cBgColor','cBorderColor','revealTextColor','revealBorderColor','revealBgColor','pbBg','pbText','pbBorder','pbOk','pbOkText','pbDone','pbDoneText'],
    OLD_PAL: { golden: [0, 0, 2, 3], neon: [0, 2, 1, 3] }, // 前の色の組 → 今の色の組（書いていないテーマは同じ番号）
    // テーマごとに [12/22より前, 12/22〜12/31]。1つは [色（OLD_KEYS の順）, 書体|飾り|主の色|タイマー|第◯問の動き・地・字, 形, 色の組, ほか]
    OLD: {
            golden: [['#0b1a3a|#ffffff|rgba(11, 26, 58, 0.85)|#d4af37|#f5e6b8|rgba(212, 175, 55, 0.12)|#aa771c|#0b1a3a|#ffd700|#ffd700|#13285a|#f5e6b8|#d4af37|#ffd700|#0b1a3a|#0d1733|#4b5a80','mincho|gold|#ffd700|clock|spotlight|#0b1a3a|#ffd700','capsule||telop|studio',''], ['#0b1a3a|#ffffff|#0b1a3a|#d8b35a|#f3ead2|#0f2149|#d8b35a|#0b1a3a|#d8b35a|#d8b35a|#13285a|#f3ead2|#d8b35a|#d8b35a|#0b1a3a|#0d1733|#4b5a80','mincho|none|#d8b35a|bar_top|band|#081634|#ffffff','','#0b1a3a|#d8b35a #0d0d10|#d8b35a #0c2a22|#d8b35a #3a0b14|#e0bf70']],
            classic: [['#0a0a0a|#ffffff|rgba(255, 255, 255, 0.05)|#00bfff|#a0a0a0|transparent|#333333||||#0f1720|#ffffff|#00bfff|#00e5ff|#001018|#141414|#4b5563','|telop|#00e5ff|bar_top|band|#0a0a0a|#ffffff','panel||telop|studio',''], ['#0b0809|#ffffff|#0b0b0d|#e0262b|#ffffff|#141417|#3a3a3f|#0b0b0d|#ffffff|#ffffff|#141417|#ffffff|#e0262b|#e0262b|#ffffff|#0d0d10|#4b4b55','gothic|none|#e0262b|bar_top|count|#0b0809|#ffffff','','#0b0809|#e0262b #06080d|#2f7cf6 #060b08|#1fbf63 #0c0806|#f07a1a']],
            pop: [['#ffd23f|#2b2b2b|#ffffff|#ff5722|#2b2b2b|#fff4cc|#ff9800|#ffffff|#e91e63|#e91e63|#2196f3|#ffffff|#ffffff|#e91e63|#ffffff|#f3e3a0|#b08a2e','pop|pop|#ff5722|number|count|#ffd23f|#2b2b2b','button|four|board|',''], ['#9fd8ff|#15233f|#ffffff|#ff6a2a|#ffffff|#2f6fe4|#ffffff|#ffffff|#ffffff|#ff6a2a|#2f6fe4|#ffffff|#ffffff|#ff6a2a|#ffffff|#d9f1ff|#7fb3d6','rounded|none|#ff6a2a|number|count|#bfe6ff|#15233f','','#9fd8ff|#ff6a2a #bfe8a8|#e5484d #ffc9dc|#2f6fe4 #ffe08a|#e5484d']],
            clean: [['#f4f6fa|#111827|#ffffff|#2563eb|#1f2937|#ffffff|#cbd5e1|#ffffff|#2563eb|#2563eb|#ffffff|#1f2937|#cbd5e1|#2563eb|#ffffff|#eef1f6|#94a3b8','gothic|none|#2563eb|ring|count|#f4f6fa|#111827','card|four|board|',''], ['#e9eef5|#14213d|#ffffff|#8fa3bf|#14213d|#ffffff|#a7b6ca|#ffffff|#1d3769|#1d3769|#ffffff|#14213d|#a7b6ca|#1d3769|#ffffff|#dfe5ee|#94a3b8','mincho|none|#1d3769|ring|spotlight|#e9eef5|#14213d','','#e9eef5|#1d3769 #f3efee|#7a1f2b #eef3f0|#1f5a43 #efefef|#222222']],
            neon: [['#07000f|#ffffff|rgba(255, 0, 170, 0.10)|#ff00aa|#7df9ff|rgba(0, 255, 255, 0.06)|#00ffff|#07000f|#00ffff|#00ffff|#14002a|#7df9ff|#ff00aa|#00ffff|#07000f|#0c0016|#5a3a6a','gothic|neon|#ff00aa|ring|shutter|#07000f|#ffffff','panel|four|telop|studio',''], ['#07031c|#ffffff|#0a0520|#ff3fb4|#ffffff|#0a0520|#36e3ff|#07031c|#36e3ff|#36e3ff|#14002a|#ffffff|#36e3ff|#36e3ff|#07031c|#0c0016|#5a3a6a','gothic|none|#36e3ff|ring|shutter|#07031c|#ffffff','','#07031c|#36e3ff #050816|#ff3fb4 #05070a|#b6ff3a #0a0505|#ff8a1f']],
            plain: [['#ffffff|#111111|#ffffff|#111111|#111111|#ffffff|#111111|#ffffff|#111111|#111111|#ffffff|#111111|#111111|#111111|#ffffff|#e5e5e5|#9ca3af','|none|#111111|bar_top|plain|#ffffff|#111111','|||',''], ['#ffffff|#111111|#ffffff|#111111|#111111|#ffffff|#111111|#ffffff|#111111|#111111|#ffffff|#111111|#111111|#111111|#ffffff|#e5e5e5|#9ca3af','|none|#111111|bar_top|plain|#ffffff|#111111','','#ffffff|#111111 #111111|#f2f2f2']],
            // 着せ替え（1世代だけ。〜2027/1/1）。5つ目は外枠と文字の飾りの細部
            newspaper: [['#f1ead9|#1a1a1a|#faf6ec|#1a1a1a|#1a1a1a|#faf6ec|#1a1a1a|#faf6ec|#b91c1c|#b91c1c|#faf6ec|#1a1a1a|#1a1a1a|#b91c1c|#faf6ec|#e4dcc6|#9a8f75','mincho|none|#b91c1c|number|typewriter|#f1ead9|#1a1a1a','card||board|','',{ stageFrame: true, frameColor: '#1a1a1a' }]],
            school: [['#1f3b2d|#f5f5f0|transparent|rgba(245, 245, 240, 0.35)|#f5f5f0|transparent|rgba(245, 245, 240, 0.6)|#1f3b2d|#fde047|#fde047|#2a4a38|#f5f5f0|#f5f5f0|#fde047|#1f3b2d|#18301f|#4d6b58','hand|none|#fde047|clock|typewriter|#1f3b2d|#f5f5f0','|||','',{ stageFrame: true, frameColor: '#8b5a2b', tfx_shadow: 'drop', tfx_shadowColor: 'rgba(255,255,255,0.35)' }]],
            retro: [['#101010|#76ff03|#000000|#76ff03|#ffffff|#000000|#ffffff|#000000|#ffeb3b|#ffeb3b|#000000|#76ff03|#76ff03|#ffeb3b|#000000|#101010|#2e5e10','pixel|solid|#76ff03|number|typewriter|#101010|#76ff03','|||','']],
    },
    fresh: function (d) {
        if (!d || d.look === this.LOOK) return d;
        const t = this.get(d.stage || d.themeId), old = t && t.tv && this.OLD[t.id];
        if (d.look === '2') {
            if (t && t.tv && (d.bridgeStyle || 'plain') === this.LOOK2_BRIDGE[t.id]) d.bridgeStyle = t.bridge.style;
            d.look = this.LOOK;
            return d;
        }
        const gen = old && old[d.stage ? 1 : 0];
        if (!gen) return d;
        const [cols, etc, skin, pals, more] = gen;
        const was = {}, pi = parseInt(d.paletteIdx) || 0, P = pals.split(' ').map(p => p.split('|'));
        cols.split('|').forEach((v, i) => { was[this.OLD_KEYS[i]] = v; });
        ['fontFamily', 'textFx', 'accentColor', 'timerStyle', 'bridgeStyle', 'bridgeBgColor', 'bridgeTextColor'].forEach((k, i) => { was[k] = etc.split('|')[i]; });
        if (pi && P[pi]) Object.keys(was).forEach(k => { if (this.same(was[k], P[0][1])) was[k] = P[pi][1]; else if (this.same(was[k], P[0][0])) was[k] = P[pi][0]; });
        const s = d.stage ? ['tv', t.id === 'pop' ? 'four' : '', 'tv', ''] : skin.split('|');
        ['cSkin', 'cPalette', 'qSkin', 'bgFx'].forEach((k, i) => { was[k] = s[i]; });
        if (!was.textFx) was.textFx = 'none';
        Object.assign(was, more);
        if (d.frameTitle || (d.frameColor && !this.same(d.frameColor, was.frameColor))) { delete was.stageFrame; delete was.frameColor; } // 外枠を自分で作ったセットは、枠を残す
        const ni = pi ? (this.OLD_PAL[t.id] || [])[pi] ?? pi : 0, now = this.plainOf(t.id, ni);
        Object.keys(was).forEach(k => { if (d[k] === undefined || this.same(d[k], was[k]) || (k === 'textFx' && !d[k])) { if (now[k] === undefined) delete d[k]; else d[k] = now[k]; } });
        d.stage = t.id;
        d.pbGloss = now.pbGloss;
        d.themeId = d.themeId || t.id;
        if (ni) d.paletteIdx = String(ni); else delete d.paletteIdx;
        d.look = this.LOOK;
        this.ensureFont(d.fontFamily);
        return d;
    },

    // テーマをデザインに書き込む。サウンド・背景画像・レイアウト・文字サイズ
    // など、テーマの外側の設定には触れない。
    apply: function (design, id) {
        const t = this.get(id);
        if (!design || !t) return design;
        delete design.ground; // 地の柄もテーマの柄に戻す
        Object.assign(design, t.colors);
        design.fontFamily = t.font;
        design.accentColor = t.accent;
        // 文字の飾りもテーマの型に戻す（詳細の上書きは消す）
        design.textFx = t.fx || 'none';
        this.HAND.forEach(k => { delete design[k]; });
        this.unwant(design);
        design.cPrefixColor = '';
        Object.assign(design, t.fxOver || {}); // テーマごとの飾りの細部（学校のチョークのにじみなど）
        if (t.timer) design.timerStyle = t.timer; // タイマーの見た目もテーマに合わせる
        // 画面の型は1つ（バラエティ枠も標準の設定の組み合わせ）
        delete design.layoutTemplate;
        design.frameColor = t.frame || '';
        // 選択肢ボタンの形・問題文の見せ方・背景の照明（choice_skin.js）
        if (t.skin) {
            design.cSkin = t.skin.c;
            design.cPalette = t.skin.pal;
            design.qSkin = t.skin.q;
            design.bgFx = t.skin.fx;
            design.stageFrame = !!t.skin.frame;
            if (t.skin.arrange === 'row') { design.gridRows = '1'; design.gridCols = '4'; }
        }
        // 番組のセット（tv）: 選択肢・問題文は番組の部品、背景は舞台の光（theme_tv.css）。外枠は使わない
        if (t.tv) {
            design.cSkin = 'tv';
            design.cPalette = t.tv.four ? 'four' : '';
            design.qSkin = 'tv';
            design.bgFx = '';
            design.stageFrame = false;
            design.stage = t.id;
            design.look = this.LOOK;
            delete design.paletteIdx;
        } else {
            delete design.stage;
            delete design.look;
            delete design.paletteIdx;
        }
        if (t.bridge) { // ブリッジ（第○問）も黒×白に限らず、テーマに合わせる
            design.bridgeStyle = t.bridge.style;
            design.bridgeBgColor = t.bridge.bg;
            design.bridgeTextColor = t.bridge.text;
        }
        design.themeId = t.id;
        this.ensureFont(t.font);
        return design;
    },

    // 色の組 — テーマの地の色と主の色を差し替える（テーマの色と同じ値の所をまとめて替える）
    applyPalette: function (design, idx) {
        const t = design && this.get(design.themeId);
        const p = t && t.palettes && t.palettes[idx];
        if (!p) return design;
        const cur = t.palettes[parseInt(design.paletteIdx) || 0] || { bg: t.colors.mainBgColor, accent: t.accent };
        const same = this.same;
        Object.keys(design).forEach(k => {
            if (typeof design[k] !== 'string' || ['themeId', 'stage', 'look'].includes(k)) return;
            if (same(design[k], cur.accent)) design[k] = p.accent;
            else if (same(design[k], cur.bg)) design[k] = p.bg;
        });
        design.mainBgColor = p.bg;
        design.accentColor = p.accent;
        design.paletteIdx = String(idx);
        return design;
    },

    // 番組のセットのテーマの字の大きさ — 小・中・大（4・6・9vh）の1段ずつを、テロップの太さに合う大きさに。長い文ははじめから少し小さく
    size: function (d, v, len) {
        const n = parseFloat(v);
        if (!d || !d.stage || !n || !/vh$/.test(v)) return v;
        return `${(n * (n <= 4 ? 1.3 : 1.4) * (len > 40 ? 0.72 : len > 24 ? 0.84 : 1)).toFixed(2)}vh`;
    },

    // 舞台の光（番組のセットのテーマだけ）— 背景の色の上に重ねる。背景の画像がある時は使わない
    stageBg: function (d) {
        if (!d || !d.stage || d.bgImage) return '';
        const t = this.get(d.stage);
        return t && t.tv ? this.groundCss(this.groundOf(d), d.mainBgColor || t.colors.mainBgColor) : '';
    },
    // 柄の線は白。白い地の上では見えないので、黒に替える（ドットの雲だけは白のまま）
    groundCss: function (k, bg) {
        const m = String(bg || '').match(/^#([0-9a-f]{6})$/i), n = m ? parseInt(m[1], 16) : 0;
        const light = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.85;
        const css = this.GROUND[k] || '';
        return light && k !== 'dots' ? css.replace(/%23fff(?![0-9a-f])/gi, '%23000') : css;
    },
    // 題名・第◯問・結果の画面へ渡す、地の柄の値（渡し忘れると、その画面だけテーマの柄に戻る）
    groundPick: function (d) { return { stage: d && d.stage, ground: d && d.ground }; },
    // 今の地の柄 — 自分で選んだ柄（design.ground）が、テーマの柄より先。無地は 'none'
    groundOf: function (d) {
        const t = d && this.get(d.stage);
        if (!t || !t.tv) return '';
        return (d.ground === 'none' || this.GROUND[d.ground]) ? d.ground : (t.tv.ground || 'none');
    },
    // 選べる柄（名前は読み上げ用。並びがそのまま設定画面の並び）
    GROUNDS: [['glass', 'ガラス'], ['rays', '光の筋'], ['stars', '星柄'], ['grid', '斜めの線'], ['lights', '街の灯り'], ['paper', '紙面'], ['board', '黒板'], ['dots', 'ドットの景色'], ['none', '無地']],
    // テーマの柄と同じ物を選んだ時は、値を残さない（テーマの柄を変えたら一緒に変わる）
    setGround: function (d, k) {
        const t = d && this.get(d.stage);
        if (!t || !t.tv) return d;
        if (k === (t.tv.ground || 'none')) delete d.ground; else d.ground = k;
        return d;
    },
    // 舞台の地 — 画面のすみまで敷く柄。色はテーマの --th-bg から作る（色の組を替えると地も替わる）。大きさは舞台の%
    GROUND: (() => {
        const svg = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}' preserveAspectRatio='none'>${body}</svg>`)}")`;
        const star = (x, y, r, t, at) => `<path transform='translate(${x} ${y}) rotate(${t}) scale(${r})' d='M0-1 .29-.4 .95-.31 .48.15 .59.81 0 .5-.59.81-.48.15-.95-.31-.29-.4Z' ${at}/>`;
        const line = "fill='none' stroke='#fff' stroke-width='.09' stroke-linejoin='round'";
        const glint = (x, y, r) => `<path transform='translate(${x} ${y}) scale(${r})' d='M0-1Q.08-.08 1 0 .08.08 0 1-.08.08-1 0-.08-.08 0-1Z' fill='#fff'/>`;
        const mix = (a, c) => `color-mix(in srgb, var(--th-bg) ${a}%, ${c})`;
        return {
            // 星をちらした斜めの帯
            stars: `${svg(400, 400, `<g opacity='.42'>${star(70, 80, 40, -12, line)}${star(300, 150, 26, 14, line)}${star(170, 285, 34, 8, line)}${star(355, 345, 44, -18, line)}</g><g opacity='.5' fill='#fff'>${star(190, 60, 11, 20, '')}${star(60, 220, 9, 0, '')}${star(270, 260, 8, 10, '')}${star(90, 370, 12, -10, '')}</g>`)} 0 0 / 22.5% 40%, repeating-linear-gradient(115deg, ${mix(82, '#fff')} 0 3.2%, ${mix(100, '#fff')} 3.2% 6.4%)`,
            // 下の真ん中から広がる光の筋
            rays: `radial-gradient(circle at 50% 46%, ${mix(35, '#fff')} 0, transparent 46%), repeating-conic-gradient(from 0deg at 50% 46%, ${mix(100, '#000')} 0 6deg, ${mix(66, '#000')} 6deg 12deg)`,
            // ガラスの板と丸い光
            glass: `${svg(1600, 900, `<g fill='#fff'><path d='M60 0H250L190 900H0Z' opacity='.16'/><path d='M330 0H400L370 900H300Z' opacity='.1'/><path d='M1180 0H1420L1500 900H1260Z' opacity='.12'/><path d='M1520 0H1600V900H1580Z' opacity='.16'/></g><g fill='none' stroke='#fff' stroke-width='3' opacity='.5'><circle cx='560' cy='90' r='66'/><circle cx='110' cy='620' r='58'/><circle cx='1490' cy='700' r='92'/><circle cx='1330' cy='120' r='24'/><circle cx='260' cy='420' r='26'/></g><g opacity='.5'>${star(90, 160, 74, -14, "fill='#fff' fill-opacity='.35' stroke='#fff' stroke-width='.05'")}${star(1500, 130, 110, 12, "fill='#fff' fill-opacity='.3' stroke='#fff' stroke-width='.04'")}${star(1380, 860, 80, 8, "fill='#fff' fill-opacity='.3' stroke='#fff' stroke-width='.05'")}${star(60, 850, 60, 20, "fill='#fff' fill-opacity='.3' stroke='#fff' stroke-width='.05'")}</g>${[[330, 70, 16], [210, 250, 22], [40, 400, 14], [1560, 420, 24], [1440, 560, 14], [900, 40, 14], [1200, 60, 18], [170, 780, 20], [1290, 640, 12], [700, 870, 16], [1100, 850, 20]].map(g => glint(...g)).join('')}`)} 0 0 / 100% 100%, linear-gradient(160deg, ${mix(42, '#5fe6e0')}, ${mix(100, '#000')} 55%, ${mix(70, '#0a0a50')})`,
            // 青い枠の間に走る細い格子
            grid: `${svg(1600, 900, `<g fill='none' stroke='#fff' opacity='.16' stroke-width='3'><path d='M-40 260 560-90M-40 520 1000-90M600 990 1640 380M1040 990 1640 640'/></g><g fill='#fff' opacity='.1'><path d='M0 0H420L0 245Z'/><path d='M1600 900H1180L1600 655Z'/></g>`)} 0 0 / 100% 100%, radial-gradient(ellipse 80% 70% at 50% 45%, ${mix(74, '#fff')}, transparent 72%), linear-gradient(180deg, ${mix(100, '#000')}, ${mix(72, '#000')})`,
            // 街の灯り
            lights: `${svg(1600, 900, `<g fill='#fff'>${[[120, 140, 46, .2], [300, 60, 22, .35], [210, 330, 30, .16], [70, 560, 60, .14], [330, 760, 40, .2], [1500, 110, 58, .2], [1330, 60, 26, .32], [1420, 320, 34, .16], [1540, 560, 48, .18], [1300, 800, 56, .16], [760, 50, 20, .3], [960, 860, 30, .22], [600, 850, 18, .32], [1120, 60, 34, .16]].map(([x, y, r, o]) => `<circle cx='${x}' cy='${y}' r='${r}' opacity='${o}'/>`).join('')}</g>`)} 0 0 / 100% 100%, repeating-linear-gradient(115deg, transparent 0 4%, color-mix(in srgb, var(--th-accent) 22%, transparent) 4% 5%), linear-gradient(150deg, ${mix(70, '#ff2ea6')}, ${mix(100, '#000')} 60%, ${mix(60, '#000')})`,
            // 紙面: 縦の字の段・見出し・写真を敷きつめる
            paper: (() => {
                let b = ''; const ink = `fill='#000'`;
                const col = (x, y, h, w) => { for (let i = 0; i * 13 < w - 6; i++) b += `<path d='M${x + 5 + i * 13} ${y}V${y + h - ((i * 37) % 5 === 0 ? 46 : 0)}' stroke='#000' stroke-width='7' stroke-dasharray='8 3.4 7 2.6 8 3' opacity='.3'/>`; };
                const head = (x, y, w, h) => { b += `<rect x='${x}' y='${y}' width='${w}' height='${h}' ${ink} opacity='.34'/>`; };
                const pic = (x, y, w, h) => { b += `<rect x='${x}' y='${y}' width='${w}' height='${h}' ${ink} opacity='.16'/><path d='M${x} ${y + h}L${x + w * 0.34} ${y + h * 0.4}L${x + w * 0.55} ${y + h * 0.7}L${x + w * 0.74} ${y + h * 0.5}L${x + w} ${y + h}Z' ${ink} opacity='.2'/><circle cx='${x + w * 0.78}' cy='${y + h * 0.26}' r='${h * 0.1}' ${ink} opacity='.2'/>`; };
                const line = (d) => { b += `<path d='${d}' stroke='#000' stroke-width='2.5' opacity='.5' fill='none'/>`; };
                head(24, 18, 62, 250); col(100, 20, 246, 190); pic(310, 20, 250, 168); col(310, 200, 66, 250); col(580, 20, 246, 330); head(930, 18, 44, 250); col(990, 20, 246, 200); head(1210, 18, 120, 30); col(1210, 62, 204, 120); pic(1350, 20, 226, 150); col(1350, 184, 82, 226);
                line('M20 284H1580M20 292H1580');
                col(24, 312, 250, 260); head(304, 308, 48, 256); col(366, 312, 250, 120); line('M500 300V580'); pic(520, 312, 300, 200); col(520, 526, 40, 300); col(840, 312, 250, 250); line('M1106 300V580'); head(1126, 308, 60, 256); col(1200, 312, 250, 376);
                line('M20 582H1580');
                pic(24, 602, 230, 180); col(24, 796, 88, 230); col(274, 602, 282, 300); head(594, 600, 54, 284); col(664, 602, 282, 180); line('M862 590V890'); head(884, 600, 260, 42); col(884, 656, 228, 260); col(1160, 602, 282, 150); pic(1330, 602, 246, 190); col(1330, 806, 78, 246);
                return `${svg(1600, 900, b)} 0 0 / 100% 100%, linear-gradient(180deg, ${mix(100, '#000')}, ${mix(88, '#000')})`;
            })(),
            // 黒板: 木の枠、チョークの落書き、下の受け皿
            board: (() => {
                const ck = (c, o, w) => `fill='none' stroke='${c}' stroke-width='${w}' stroke-linecap='round' stroke-linejoin='round' opacity='${o}'`;
                const petals = (x, y, r, c) => Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.283; return `<circle cx='${x + Math.cos(a) * r}' cy='${y + Math.sin(a) * r}' r='${r * 0.46}' ${ck(c, 0.6, 4)}/>`; }).join('') + `<path d='M${x - r * 0.2} ${y}a${r * 0.2} ${r * 0.2} 0 1 1 ${r * 0.24} ${r * 0.18}a${r * 0.42} ${r * 0.42} 0 1 1 ${r * 0.34} -${r * 0.34}' ${ck(c, 0.6, 4)}/>`;
                const b = `<g fill='#fff'><path d='M90 120L760 60 800 190 130 260Z' opacity='.05'/><path d='M700 330L1520 250 1540 430 740 500Z' opacity='.06'/><path d='M60 560L820 620 800 780 80 740Z' opacity='.05'/></g>`
                    + `<g ${ck('#fff', 0.5, 5)}><path d='M46 300l16-44 16 44M52 286h20M96 258v42M84 278h24'/><path d='M1500 300h56M1500 318h56'/><path d='M1502 96a40 40 0 1 0 58 54M1540 84l8 26 26 2-20 16 8 26'/><path d='M40 800l60-92 60 92zM100 708v92'/><path d='M1440 830c20-40 40-40 52 0 12 40 34 40 50 0'/></g>`
                    + petals(1512, 560, 40, '#ffb3c4') + petals(74, 470, 30, '#ffe04a')
                    + `<g fill='#a8743f'><path d='M0 0H1600V18H0ZM0 0H20V900H0ZM1580 0H1600V900H1580Z'/></g><path d='M0 868H1600V900H0Z' fill='#8a5a2c'/><path d='M0 868H1600V874H0Z' fill='#c08a50'/><path d='M20 18H1580V23H20ZM20 18H25V868H20Z' fill='#000' opacity='.35'/>`
                    + `<g><rect x='150' y='856' width='66' height='12' rx='4' fill='#fff'/><rect x='232' y='856' width='46' height='12' rx='4' fill='#ffd84a'/><rect x='292' y='856' width='54' height='12' rx='4' fill='#ff9db3'/><rect x='1330' y='840' width='130' height='28' rx='4' fill='#2f4fa8'/><rect x='1330' y='858' width='130' height='10' fill='#e8e2d0'/></g>`;
                return `${svg(1600, 900, b)} 0 0 / 100% 100%, linear-gradient(180deg, ${mix(100, '#000')}, ${mix(88, '#000')})`;
            })(),
            // ドットの景色: 空の帯・星と雲・階段の山・下の石の段
            dots: (() => {
                const r = (x, y, w, h, c, o) => `<rect x='${x}' y='${y}' width='${w}' height='${h}' fill='${c}'${o ? ` opacity='${o}'` : ''}/>`;
                let b = '';
                [[0, .0], [14, .08], [26, .16], [38, .25], [50, .35], [60, .46]].forEach(([y, o], i, a) => { if (!o) return; b += r(0, y, 160, (a[i + 1] || [84])[0] - y, '#fff', o); for (let x = i % 2; x < 160; x += 2) b += r(x, y - 1, 1, 1, '#fff', o); });
                [[6, 8], [22, 3], [37, 11], [58, 5], [79, 9], [97, 3], [113, 12], [131, 5], [149, 9], [12, 21], [150, 24], [88, 18]].forEach(([x, y], i) => { b += i % 3 ? r(x, y, 1, 1, '#fff') : r(x - 1, y, 3, 1, '#fff') + r(x, y - 1, 1, 3, '#fff'); });
                const cloud = (x, y) => r(x + 3, y, 5, 2, '#fff') + r(x + 10, y + 1, 4, 1, '#fff') + r(x + 1, y + 2, 15, 2, '#fff') + r(x, y + 4, 18, 1, '#fff');
                b += cloud(3, 31) + cloud(140, 36) + cloud(66, 1);
                const hill = (cx, top, step, o) => { for (let y = top, w = 4; y < 82; y += 2, w += step) b += r(cx - w / 2, y, w, 2, '#000', o); };
                hill(22, 52, 5, .28); hill(84, 58, 6, .28); hill(54, 66, 6, .22); hill(112, 68, 7, .22);
                // お城の影と、石の床
                const castle = (x, y) => r(x, y, 20, 34, '#000', .4) + [0, 4, 8, 12, 16].map(d => r(x + d, y - 2, 2, 2, '#000', .4)).join('') + r(x - 5, y - 8, 6, 42, '#000', .4) + r(x + 19, y - 8, 6, 42, '#000', .4) + [-5, -1, 19, 23].map(d => r(x + d, y - 10, 2, 2, '#000', .4)).join('') + r(x - 3, y - 3, 2, 3, '#ffe27a') + r(x + 21, y - 3, 2, 3, '#ffe27a') + r(x + 8, y + 6, 3, 4, '#ffe27a');
                b += castle(134, 44);
                b += r(0, 80, 160, 10, '#000', .55);
                for (let y = 0; y < 2; y++) for (let x = -6 * y; x < 160; x += 12) b += r(x, 81 + y * 5, 11, 4, '#fff', .32) + r(x, 81 + y * 5, 11, 1, '#fff', .3);
                return `${svg(160, 90, `<g shape-rendering='crispEdges'>${b}</g>`)} 0 0 / 100% 100%, linear-gradient(var(--th-bg), var(--th-bg))`;
            })(),
        };
    })(),
    // 板の柄（tv.qPat）— 問題の板の面に重ねる。上下の罫線（板が低い時は字に重なるので消える）
    Q_PAT: {
        rules: ['top', 'bottom'].map(v => `linear-gradient(#141414, #141414) center ${v} 1cqh / calc(100% - 2cqh) clamp(0px, calc(100% - 8cqh), 0.3cqh) no-repeat`).join(', '),
    },
    TV_VARS: [['q', '--tv-q'], ['qText', '--tv-q-text'], ['qFrame', '--tv-q-frame'], ['qRim', '--tv-q-rim'], ['key', '--tv-key'], ['tag', '--tv-tag'], ['tagText', '--tv-tag-text'], ['name', '--tv-name'],
        ['face', '--tv-face'], ['faceText', '--tv-face-text'], ['rim', '--tv-rim'], ['depth', '--tv-depth'], ['radius', '--tv-radius'], ['num', '--tv-num'], ['numText', '--tv-num-text'],
        ['base', '--tv-base'], ['ink', '--tv-ink'], ['out', '--tv-out'], ['hot', '--tv-hot'], ['good', '--tv-good'], ['goodText', '--tv-good-text'], ['strip', '--tv-strip']],
    TV_FLAGS: [['ball', 'tvk-ball'], ['sticker', 'tvk-sticker'], ['slant', 'tvk-slant'], ['tate', 'tvk-tate'], ['pixel', 'tvk-pixel'], ['chalk', 'tvk-chalk']],
    // 自分で変えた色は、テーマの部品の色より先に使う（テーマのままの色の時は、部品の色を使う）
    OWN_VARS: [['qBgColor', '--tv-q'], ['qTextColor', '--tv-q-text'], ['qBorderColor', '--tv-q-frame'], ['cBgColor', '--tv-face'], ['cTextColor', '--tv-face-text'], ['cBorderColor', '--tv-rim'],
        ['revealBgColor', '--tv-good'], ['revealTextColor', '--tv-good-text'], ['pbBg', '--tv-pb'], ['pbText', '--tv-pb-text'], ['pbOk', '--tv-pb-ok'], ['pbOkText', '--tv-pb-ok-text']],
    // 色の差（1〜21）。6けたの色でない時は null
    ratio: function (a, b) {
        const L = (c) => { const m = String(c || '').match(/^#([0-9a-f]{6})$/i); if (!m) return null; const n = parseInt(m[1], 16); const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
        const x = L(a), y = L(b);
        return x === null || y === null ? null : (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
    },
    // 読めない組み合わせは、字を白か黒に（2027-01-01 持ち主）。「形と色」で色を選ぶたびに、その色が入る組だけ通す（host_design.js）
    //   値そのものを直すので、色の欄・モニター・解答者の画面でいつも同じ色。選んだ字の色は want… に残し、板を替えて読めるようになったら戻す
    READ: [['qBgColor', 'qTextColor'], ['qTitleBgColor', 'qTitleColor'], ['cBgColor', 'cTextColor'], ['revealBgColor', 'revealTextColor'], ['pbBg', 'pbText'], ['pbOk', 'pbOkText'],
        ['bridgeBgColor', 'bridgeTextColor'], ['titleBgColor', 'titleColor'], ['resultBgColor', 'resultNameColor'], ['resultBgColor', 'resultLabelColor'], ['qBgColor', 'tfx_fill']],
    readable: function (d, picked) {
        this.READ.forEach(([bg, tx]) => {
            const w = 'want_' + tx;
            const clear = this.faintColor(d[bg]);
            if (picked !== tx && picked !== bg && !(clear && picked === 'mainBgColor')) return;
            if (picked === tx) delete d[w];
            const plate = bg === 'bridgeBgColor' && d.bridgeStyle === 'tv' && this.tvOf(d); // 第◯問の板は、札の色の上に字が乗る
            const back = plate ? String(plate.tag).replace('var(--th-accent)', d.accentColor) : clear ? d.mainBgColor : d[bg], want = d[w] || d[tx], n = want ? this.ratio(back, want) : null;
            if (n === null) return;
            if (n >= 3) { d[tx] = want; delete d[w]; return; }
            d[w] = want;
            d[tx] = this.ratio(back, '#ffffff') >= this.ratio(back, '#111111') ? '#ffffff' : '#111111';
        });
        return d;
    },

    // 見た目の値（1つの表）— テーマを選ぶ・自分で作った見た目を残す・名前を付けてほかのセットで使う、のどれもここを見る
    //   HAND … 「形と色」だけで変える値（テーマを選ぶと空に戻る）。PICK … テーマの側でも選べる値と動き（変えても「自分で作った」とは数えない）
    HAND: ['ownQ', 'ownC', 'numColor', 'tagColor', 'wrongColor', 'qTitleColor', 'qTitleBgColor', 'qTitleBorderColor', 'titleColor', 'titleBgColor', 'resultBgColor', 'resultNameColor', 'resultLabelColor', 'tfxQ', 'tfxC', 'tfxB', 'qNumBadge', 'cPrefixColor',
        'tfx_stroke', 'tfx_strokeColor', 'tfx_shadow', 'tfx_shadowColor', 'tfx_fill'],
    MADE: ['mainBgColor', 'qTextColor', 'qBgColor', 'qBorderColor', 'cTextColor', 'cBgColor', 'cBorderColor', 'revealTextColor', 'revealBorderColor', 'revealBgColor', 'pbBg', 'pbText', 'pbBorder', 'pbOk', 'pbOkText', 'pbDone', 'pbDoneText',
        'accentColor', 'fontFamily', 'textFx', 'cSkin', 'cPalette', 'qSkin', 'bgFx', 'stageFrame', 'frameColor', 'bridgeBgColor', 'bridgeTextColor'],
    PICK: ['pbGloss', 'ground', 'timerStyle', 'bridgeStyle', 'stage', 'look', 'themeId', 'paletteIdx', 'frameTitle'],
    lookOf: function (d) { const o = {}; [...this.HAND, ...this.MADE, ...this.PICK].forEach(k => { if (d[k] !== undefined && d[k] !== null && d[k] !== '') o[k] = d[k]; }); return o; },
    setLook: function (d, look) {
        [...this.HAND, ...this.MADE, ...this.PICK].forEach(k => { if (look[k] === undefined) { if (k !== 'frameTitle') delete d[k]; } else d[k] = look[k]; });
        ['cSkin', 'cPalette', 'qSkin', 'bgFx'].forEach(k => { if (d[k] === undefined) d[k] = ''; });
        this.unwant(d);
        this.ensureFont(d.fontFamily);
        return d;
    },
    unwant: function (d) { Object.keys(d).forEach(k => { if (k.indexOf('want_') === 0) delete d[k]; }); },
    _diff: function (d, own) { return [...this.HAND, ...this.MADE].some(k => k === 'qNumBadge' ? (d[k] === false) !== (own[k] === false) : d[k] !== undefined && !this.same(d[k], own[k])); },
    sameLook: function (a, b) { return this.same(a.stage, b.stage) && !this._diff(a, b) && !this._diff(b, a); },

    // 形 — 問題文と選択肢を別々に選べる（ownQ・ownC）。値が無い方は、テーマの形のまま
    //   r … 角の丸み。solid … 札に地の色が要る形（札の無いテーマなら主の色）
    SHAPE_Q: { round: { ball: '1', r: '2.4cqh' }, square: { r: '0.4cqh' }, slant: { slant: '1', r: '0.8cqh', solid: 1 }, sticker: { sticker: '1', r: '0.6cqh', solid: 1 }, tate: { tate: '1', r: '0cqh', solid: 1 }, chalk: { chalk: '1', r: '2cqh' }, pixel: { pixel: '1', r: '0cqh' } },
    SHAPE_C: { round: { ball: '1', r: '2.4cqh' }, soft: { r: '1.6cqh' }, square: { r: '0.4cqh' }, slant: { slant: '1', r: '0.8cqh' }, pixel: { pixel: '1', r: '0cqh' } },
    baseShape: function (d) {
        const t = d && this.get(d.stage), v = (t && t.tv) || {}, r = parseFloat(v.radius) || 0;
        const has = (l) => l.find(k => v[k]);
        return { q: has(['tate', 'chalk', 'pixel', 'slant', 'sticker']) || (v.ball || r >= 1.5 ? 'round' : 'square'), c: has(['pixel', 'slant']) || (v.ball ? 'round' : r >= 1.5 ? 'soft' : 'square') };
    },
    // 4択を2×2に並べるテーマか（決めていない時の並び。host_core.js StageCols）
    cols: function (d) { const t = d && this.get(d.stage); return (t && t.tv && t.tv.cols) || 0; },
    // このデザインの番組の部品の値（テーマの値に、自分で選んだ形・記号と札の色を重ねる）。row … 選択肢の行の形
    tvOf: function (d) {
        const t = d && d.stage && this.get(d.stage), tv = t && t.tv;
        if (!tv) return null;
        const q = this.SHAPE_Q[d.ownQ], c = this.SHAPE_C[d.ownC], out = { ...tv, qRadius: tv.radius, row: tv };
        if (q) {
            this.TV_FLAGS.forEach(([k]) => { out[k] = q[k]; });
            out.qRadius = q.r;
            if (q.solid && tv.tag === 'transparent') { out.tag = out.name = 'var(--th-accent)'; out.tagText = this.textOn(d.accentColor || t.accent); }
        }
        if (c) { out.row = c; out.radius = c.r; }
        if (d.tagColor) { out.tag = out.name = d.tagColor; out.tagText = this.textOn(d.tagColor); }
        if (d.numColor) { out.num = d.numColor; out.numText = this.textOn(d.numColor); }
        return out;
    },
    setTvVars: function (el, d) {
        const t = d && d.stage && this.get(d.stage);
        const tv = this.tvOf(d);
        this.TV_VARS.forEach(([k, v]) => { if (tv && tv[k] !== undefined) el.style.setProperty(v, tv[k]); else el.style.removeProperty(v); });
        const pat = tv && this.Q_PAT[tv.qPat];
        if (pat) el.style.setProperty('--tv-q-pat', pat); else el.style.removeProperty('--tv-q-pat');
        const own = tv && this.plainOf(t.id, d.paletteIdx);
        this.OWN_VARS.forEach(([k, v]) => {
            if (own && d[k] && !this.same(d[k], own[k])) el.style.setProperty(v, d[k]);
            else if (!tv || v.indexOf('--tv-pb') === 0) el.style.removeProperty(v);
        });
        // 前からある画面（解答オープン・得点・脱落など）が使う値も、番組の部品の色にそろえる
        if (tv) [['--th-card', 'face'], ['--th-card-text', 'face-text'], ['--th-card-line', 'rim'], ['--th-good', 'good'], ['--th-good-text', 'good-text']].forEach(([k, v]) => el.style.setProperty(k, `var(--tv-${v})`));
        el.classList.toggle('tv-on', !!tv);
        this.TV_FLAGS.forEach(([k, c]) => el.classList.toggle(c, !!(tv && tv[k])));
        ['slant', 'ball', 'pixel'].forEach(k => el.classList.toggle('tvr-' + k, !!(tv && tv.row[k])));
        if (tv) el.style.setProperty('--tvq-radius', tv.qRadius); else el.style.removeProperty('--tvq-radius');
        // 演出の強さ（控えめ・標準・派手）— 動きの長さと光の量にかける
        const k = { soft: '0.6', big: '1.5' }[d && d.fxLevel] || '1';
        el.style.setProperty('--fx-k', k);
    },

    // 今のデザインがテーマから変えられているか（「カスタム」表示用）
    //   持っていない値（前のセットに無かった値）はテーマのまま。テーマを選んでいないセットは、最初の見た目と比べる
    isModified: function (design) {
        if (!design) return false;
        this.fresh(design);
        return this._diff(design, this.get(design.themeId) ? this.plainOf(design.themeId, design.paletteIdx) : { ...window.App.Design.defaults, ...(this.same(design.qBorderColor, '#00bfff') ? { qBorderColor: '#00bfff' } : {}) }); // 枠の色の最初の値は 2026-12-28 に水色から金へ
    },

    fontCss: function (key) {
        const f = this.FONTS[key || ''];
        return (f && f.css) || '';
    },

    // 使う時だけ Google Fonts を読み込む（同じフォントは1回だけ）
    _loadedFonts: { gothic: true }, // M PLUS 1p は index.html で読み込み済み
    ensureFont: function (key) {
        const f = this.FONTS[key || ''];
        if (!f || !f.google || this._loadedFonts[key]) return;
        this._loadedFonts[key] = true;
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
        document.head.appendChild(link);
    },

    // モニター／プレビュー／解答端末の画面にフォントとアクセント色を反映する。
    // --color-primary を差し替えるので、既存の「枠の色が未設定ならアクセント色」
    // の部分も自動でテーマ色になる。
    applyToElement: function (el, design) {
        this.fresh(design);
        if (!el) return;
        const d = design || {};
        this.ensureFont(d.fontFamily);
        // 画面内には部品ごとに font-family を直書きしている所が多いので、
        // 変数 + クラスで中身ごとまとめて差し替える（style_common.css .theme-font）
        const css = this.fontCss(d.fontFamily);
        if (css) {
            el.style.setProperty('--theme-font', css);
            el.classList.add('theme-font');
        } else {
            el.style.removeProperty('--theme-font');
            el.classList.remove('theme-font');
        }
        // テーマごとの細かい形（style_common.css [data-theme-id=…]）
        if (d.themeId) el.setAttribute('data-theme-id', d.themeId); else el.removeAttribute('data-theme-id');
        // 文字の飾り（style_common.css .tfx-*）— 付ける場所ごとにクラスを分ける
        const fx = this.textFx(d);
        ['tfx-q', 'tfx-c', 'tfx-b', 'tfx-fill'].forEach(c => el.classList.remove(c));
        if (fx.on) {
            el.style.setProperty('--tfx-stroke', fx.stroke === 'none' ? '0 transparent' : `${this.STROKE_W[fx.stroke] || '0'} ${fx.strokeColor}`);
            el.style.setProperty('--tfx-shadow', this.shadowCss(fx.shadow, fx.shadowColor));
            if (fx.fill) { el.style.setProperty('--tfx-fill', fx.fill); el.classList.add('tfx-fill'); }
            if (d.tfxQ !== 'off') el.classList.add('tfx-q');
            if (d.tfxC !== 'off') el.classList.add('tfx-c');
            if (d.tfxB !== 'off') el.classList.add('tfx-b');
        }
        if (d.accentColor) {
            el.style.setProperty('--color-primary', d.accentColor);
            el.style.setProperty('--theme-accent', d.accentColor);
        } else {
            el.style.removeProperty('--color-primary');
            el.style.removeProperty('--theme-accent');
        }
        this.setTokens(el, d);
    },

    // テーマの値 — 正解者の発表・解答オープン・得点・順位・脱落など、どの画面も
    // この名前で色を取る（未設定なら各画面の元の色）。
    //   --th-bg 背景 / --th-text 文字 / --th-panel 面 / --th-line 線 / --th-accent アクセント
    //   --th-good 正解の色 / --th-bad 外れの色 / --th-card 選択肢の面
    faintColor: function (c) { return !c || c === 'transparent' || (/rgba\([^)]*,\s*0(\.\d+)?\)$/.test(c) && parseFloat(c.split(',').pop()) < 0.35); },
    textOn: function (bg) {
        const m = String(bg || '').match(/^#([0-9a-f]{6})$/i);
        if (!m) return '#ffffff';
        const n = parseInt(m[1], 16);
        const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
        return l > 0.6 ? '#111111' : '#ffffff';
    },
    // 解答者の黒い舞台で見える色 — 暗い色は同じ色味のまま明るく、黒・墨は白に（灰色は「押せない」と紛れる 2026-12-31 持ち主）
    //   早押しボタンの受け皿（#1c1c21）との明るさの比が3に届かない色だけ直す
    stageColor: function (c) {
        const m = String(c || '').match(/^#([0-9a-f]{6})$/i);
        if (!m) return c;
        const n = parseInt(m[1], 16);
        const lin = (v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
        const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
        const base = lum([28 / 255, 28 / 255, 33 / 255]) + 0.05;
        const ratio = (rgb) => (lum(rgb) + 0.05) / base;
        const rgb = [n >> 16, (n >> 8) & 255, n & 255].map(v => v / 255);
        if (ratio(rgb) >= 3) return c;
        const max = Math.max(...rgb), min = Math.min(...rgb);
        if (max - min < 0.1) return '#e9e9ec';
        // 白を少しずつ混ぜるとくすむので、色味と鮮やかさ（HSL）はそのまま明るさだけ上げる
        const s = (max - min) / (1 - Math.abs(max + min - 1));
        let l = (max + min) / 2;
        const at = (l2) => { const w = (1 - Math.abs(2 * l2 - 1)) * s; return rgb.map(v => l2 - w / 2 + w * (v - min) / (max - min)); };
        while (l < 0.8 && ratio(at(l)) < 3.2) l += 0.01;
        return '#' + at(l).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
    },
    tokens: function (d) {
        d = d || {};
        const t = {};
        const accent = d.accentColor || (!this.faintColor(d.qBorderColor) ? d.qBorderColor : '');
        if (d.mainBgColor) t['--th-bg'] = d.mainBgColor;
        if (d.qTextColor || d.mainBgColor) t['--th-text'] = d.qTextColor || this.textOn(d.mainBgColor);
        if (d.qBgColor && !this.faintColor(d.qBgColor)) t['--th-panel'] = d.qBgColor;
        if (d.qBorderColor && !this.faintColor(d.qBorderColor)) t['--th-line'] = d.qBorderColor;
        if (accent) { t['--th-accent'] = accent; t['--th-on-accent'] = this.textOn(accent); }
        const good = !this.faintColor(d.revealBgColor) ? d.revealBgColor : accent;
        if (good) { t['--th-good'] = good; t['--th-good-text'] = d.revealTextColor || this.textOn(good); }
        if (d.wrongColor) { t['--th-bad'] = d.wrongColor; t['--th-bad-text'] = this.textOn(d.wrongColor); }
        if (d.cBgColor && !this.faintColor(d.cBgColor)) { t['--th-card'] = d.cBgColor; t['--th-card-text'] = d.cTextColor || this.textOn(d.cBgColor); }
        if (d.cBorderColor && !this.faintColor(d.cBorderColor)) t['--th-card-line'] = d.cBorderColor;
        return t;
    },
    TOKEN_NAMES: ['--th-bg', '--th-text', '--th-panel', '--th-line', '--th-accent', '--th-on-accent', '--th-good', '--th-good-text', '--th-bad', '--th-bad-text', '--th-card', '--th-card-text', '--th-card-line'],
    setTokens: function (el, d) {
        const t = this.tokens(d);
        this.TOKEN_NAMES.forEach(k => { if (t[k]) el.style.setProperty(k, t[k]); else el.style.removeProperty(k); });
        el.classList.toggle('th-on', !!(d && d.themeId) || Object.keys(t).length > 2);
        this.setTvVars(el, d || {});
    },
    // この問題だけのテーマ（q.themeId）— セットの見た目の上にテーマを重ねる
    forQuestion: function (q) {
        if (q && q.design) this.fresh(q.design);
        if (!q || !q.themeId || !this.get(q.themeId)) return q;
        const d = Object.assign({}, q.design || {});
        const keep = { bgImage: d.bgImage, bgmThinking: d.bgmThinking, seQNum: d.seQNum, seResult: d.seResult, seButton: d.seButton, seCorrect: d.seCorrect, seWrong: d.seWrong, seBuzz: d.seBuzz, seFlip: d.seFlip, seTick: d.seTick, seTimeUp: d.seTimeUp, seDrumroll: d.seDrumroll, seFanfare: d.seFanfare, timerTickSound: d.timerTickSound, sndOwn: d.sndOwn, logoImage: d.logoImage, logoPos: d.logoPos, logoSize: d.logoSize, cornerText: d.cornerText, cornerPos: d.cornerPos, fxLevel: d.fxLevel, fxIn: d.fxIn, fxReveal: d.fxReveal, fxWrong: d.fxWrong };
        this.apply(d, q.themeId);
        Object.keys(keep).forEach(k => { if (keep[k] !== undefined) d[k] = keep[k]; });
        if (q.bgImage) d.bgImage = q.bgImage;
        return Object.assign({}, q, { design: d });
    },

    // 背景画像を軽くする — 最大 1920×1080 に縮小して JPEG にする。
    // 元の画像をそのまま data URL で保存すると数MBになり、ルームを開く時に
    // モニター・全端末へ配信されて重くなるため。
    // 透明な所のある画像（切り抜いた写真・ロゴ）は、透明のまま残す（前は黒く塗っていた 2027-01-02 フリー）
    compressImage: function (file, maxW = 1920, maxH = 1080, quality = 0.82) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = reject;
            reader.onload = (ev) => {
                const src = ev.target.result;
                // GIF（アニメーション）は縮小すると止まるのでそのまま
                if (/^data:image\/gif/.test(src)) { resolve(src); return; }
                const img = new Image();
                img.onerror = () => resolve(src);
                img.onload = () => {
                    const scale = Math.min(1, maxW / img.width, maxH / img.height);
                    const w = Math.round(img.width * scale);
                    const h = Math.round(img.height * scale);
                    const canvas = document.createElement('canvas');
                    canvas.width = w; canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);
                    const clear = !/^data:image\/jpe?g/.test(src) && ctx.getImageData(0, 0, w, h).data.some((v, i) => i % 4 === 3 && v < 250);
                    const out = clear ? this.clearImage(canvas, quality) : canvas.toDataURL('image/jpeg', quality);
                    // 小さい画像は元の方が軽いこともある
                    resolve(out.length < src.length ? out : src);
                };
                img.src = src;
            };
            reader.readAsDataURL(file);
        });
    },
    // 透明な画像: 作れる端末は WebP（軽い）、作れない端末（iPhone）は PNG。PNG が重い時は、1.5MBに収まるまで小さく
    clearImage: function (canvas, quality) {
        const webp = canvas.toDataURL('image/webp', quality);
        if (/^data:image\/webp/.test(webp)) return webp;
        for (let c = canvas, out = c.toDataURL('image/png'); ; out = c.toDataURL('image/png')) {
            if (out.length < 2000000 || c.width < 400) return out;
            const s = document.createElement('canvas');
            s.width = Math.round(c.width * 0.8); s.height = Math.round(c.height * 0.8);
            s.getContext('2d').drawImage(c, 0, 0, s.width, s.height);
            c = s;
        }
    },
};
