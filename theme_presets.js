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
    //   id は前のテーマを引き継ぐ（前に作ったセットは、テーマを選び直すと新しい見た目になる）
    // 着せ替え（group: 'dress'）: 新聞・学校・レトロは今までの描き方のまま
    list: [
        {
            id: 'golden', name: '夜の特番', desc: '紺と金・2本のスポット',
            fx: 'none', font: 'mincho', accent: '#d8b35a', timer: 'bar_top', bridge: { style: 'band', bg: '#081634', text: '#ffffff' },
            tv: {
                light: 'radial-gradient(ellipse 26% 70% at 24% -8%, rgba(255,226,160,0.30), transparent 72%), radial-gradient(ellipse 26% 70% at 76% -8%, rgba(255,226,160,0.26), transparent 72%), radial-gradient(ellipse 70% 40% at 50% 104%, rgba(70,110,210,0.42), transparent 72%), repeating-linear-gradient(90deg, rgba(216,179,90,0.07) 0 1px, transparent 1px 8%)',
                telop: 'linear-gradient(180deg, #102452, #081634)', telopLine: 'var(--th-accent)', numBg: 'var(--th-accent)', numText: '#0b1a3a', qText: '#ffffff',
                panel: 'linear-gradient(180deg, rgba(20,40,88,0.95), rgba(9,22,54,0.95))', edge: 'color-mix(in srgb, var(--th-accent) 75%, transparent)', radius: '0.6cqh',
                chipBg: 'transparent', chipLine: 'var(--th-accent)', chipText: 'var(--th-accent)', chipRadius: '50%', cText: '#f3ead2',
                good: 'linear-gradient(180deg, color-mix(in srgb, var(--th-accent) 70%, #fff), var(--th-accent))', goodText: '#0b1a3a', glow: 'color-mix(in srgb, var(--th-accent) 75%, transparent)',
            },
            palettes: [{ name: '紺と金', bg: '#0b1a3a', accent: '#d8b35a' }, { name: '黒と金', bg: '#0d0d10', accent: '#d8b35a' }, { name: '深緑と金', bg: '#0c2a22', accent: '#d8b35a' }, { name: 'えんじと金', bg: '#3a0b14', accent: '#e0bf70' }],
            colors: {
                mainBgColor: '#0b1a3a',
                qTextColor: '#ffffff', qBgColor: '#0b1a3a', qBorderColor: '#d8b35a',
                cTextColor: '#f3ead2', cBgColor: '#0f2149', cBorderColor: '#d8b35a',
                revealTextColor: '#0b1a3a', revealBorderColor: '#d8b35a', revealBgColor: '#d8b35a',
                pbBg: '#13285a', pbText: '#f3ead2', pbBorder: '#d8b35a', pbOk: '#d8b35a', pbOkText: '#0b1a3a', pbDone: '#0d1733', pbDoneText: '#4b5a80', pbGloss: 'none',
            },
        },
        {
            id: 'classic', name: '早押し決戦', desc: '黒と赤・光の壁',
            fx: 'none', font: 'gothic', accent: '#e0262b', timer: 'bar_top', bridge: { style: 'count', bg: '#0b0809', text: '#ffffff' },
            tv: {
                light: 'radial-gradient(color-mix(in srgb, var(--th-accent) 18%, transparent) 0.14cqh, transparent 0.24cqh) 0 0 / 1.5cqh 1.5cqh, radial-gradient(ellipse 60% 35% at 50% 108%, color-mix(in srgb, var(--th-accent) 45%, transparent), transparent 70%)',
                telop: '#0b0b0d', telopLine: 'var(--th-accent)', numBg: 'var(--th-accent)', numText: '#ffffff', qText: '#ffffff', telopCut: '1',
                panel: '#141417', edge: 'rgba(255,255,255,0.14)', radius: '0.3cqh',
                chipBg: 'var(--th-accent)', chipLine: 'transparent', chipText: '#ffffff', chipRadius: '0.3cqh', cText: '#ffffff',
                good: '#ffffff', goodText: '#0b0b0d', glow: 'color-mix(in srgb, var(--th-accent) 85%, transparent)',
            },
            palettes: [{ name: '黒と赤', bg: '#0b0809', accent: '#e0262b' }, { name: '黒と青', bg: '#06080d', accent: '#2f7cf6' }, { name: '黒と緑', bg: '#060b08', accent: '#1fbf63' }, { name: '黒と橙', bg: '#0c0806', accent: '#f07a1a' }],
            colors: {
                mainBgColor: '#0b0809',
                qTextColor: '#ffffff', qBgColor: '#0b0b0d', qBorderColor: '#e0262b',
                cTextColor: '#ffffff', cBgColor: '#141417', cBorderColor: '#3a3a3f',
                revealTextColor: '#0b0b0d', revealBorderColor: '#ffffff', revealBgColor: '#ffffff',
                pbBg: '#141417', pbText: '#ffffff', pbBorder: '#e0262b', pbOk: '#e0262b', pbOkText: '#ffffff', pbDone: '#0d0d10', pbDoneText: '#4b4b55', pbGloss: 'none',
            },
        },
        {
            id: 'pop', name: '昼のバラエティ', desc: '明るいスタジオ・4色のパネル',
            fx: 'none', font: 'rounded', accent: '#ff6a2a', timer: 'number', bridge: { style: 'count', bg: '#bfe6ff', text: '#15233f' },
            tv: {
                light: 'radial-gradient(ellipse 50% 45% at 50% 30%, rgba(255,255,255,0.75), transparent 70%), linear-gradient(180deg, transparent 58%, rgba(255,255,255,0.75) 58.3%, rgba(200,230,248,0.6) 100%), repeating-linear-gradient(90deg, rgba(40,110,170,0.07) 0 0.3cqh, transparent 0.3cqh 7%)',
                telop: '#ffffff', telopLine: 'transparent', numBg: 'var(--th-accent)', numText: '#ffffff', qText: '#15233f',
                panel: 'var(--cs-btn)', edge: 'transparent', radius: '1.8cqh', depth: '1',
                chipBg: '#ffffff', chipLine: 'transparent', chipText: 'var(--cs-btn)', chipRadius: '50%', cText: '#ffffff',
                good: 'var(--cs-btn)', goodText: '#ffffff', glow: 'rgba(255,255,255,0.95)', ring: '1',
                four: true,
            },
            palettes: [{ name: '空色', bg: '#9fd8ff', accent: '#ff6a2a' }, { name: '若草', bg: '#bfe8a8', accent: '#e5484d' }, { name: '桃色', bg: '#ffc9dc', accent: '#2f6fe4' }, { name: '山吹', bg: '#ffe08a', accent: '#e5484d' }],
            colors: {
                mainBgColor: '#9fd8ff',
                qTextColor: '#15233f', qBgColor: '#ffffff', qBorderColor: '#ff6a2a',
                cTextColor: '#ffffff', cBgColor: '#2f6fe4', cBorderColor: '#ffffff',
                revealTextColor: '#ffffff', revealBorderColor: '#ffffff', revealBgColor: '#ff6a2a',
                pbBg: '#2f6fe4', pbText: '#ffffff', pbBorder: '#ffffff', pbOk: '#ff6a2a', pbOkText: '#ffffff', pbDone: '#d9f1ff', pbDoneText: '#7fb3d6', pbGloss: 'none',
            },
        },
        {
            id: 'clean', name: '知の殿堂', desc: '白い光と紺・すりガラス',
            fx: 'none', font: 'mincho', accent: '#1d3769', timer: 'ring', bridge: { style: 'spotlight', bg: '#e9eef5', text: '#14213d' },
            tv: {
                light: 'radial-gradient(ellipse 45% 55% at 50% -6%, rgba(120,170,255,0.38), transparent 72%), linear-gradient(0deg, rgba(20,40,80,0.10), transparent 35%)',
                telop: 'rgba(255,255,255,0.88)', telopLine: '#8fa3bf', numBg: 'var(--th-accent)', numText: '#ffffff', qText: '#14213d',
                panel: 'rgba(255,255,255,0.82)', edge: '#a7b6ca', radius: '0.7cqh',
                chipBg: 'var(--th-accent)', chipLine: 'transparent', chipText: '#ffffff', chipRadius: '0.5cqh', cText: '#14213d',
                good: 'var(--th-accent)', goodText: '#ffffff', glow: 'color-mix(in srgb, var(--th-accent) 55%, #6fa0ff)',
            },
            palettes: [{ name: '白と紺', bg: '#e9eef5', accent: '#1d3769' }, { name: '白とえんじ', bg: '#f3efee', accent: '#7a1f2b' }, { name: '白と深緑', bg: '#eef3f0', accent: '#1f5a43' }, { name: '白と墨', bg: '#efefef', accent: '#222222' }],
            colors: {
                mainBgColor: '#e9eef5',
                qTextColor: '#14213d', qBgColor: '#ffffff', qBorderColor: '#8fa3bf',
                cTextColor: '#14213d', cBgColor: '#ffffff', cBorderColor: '#a7b6ca',
                revealTextColor: '#ffffff', revealBorderColor: '#1d3769', revealBgColor: '#1d3769',
                pbBg: '#ffffff', pbText: '#14213d', pbBorder: '#a7b6ca', pbOk: '#1d3769', pbOkText: '#ffffff', pbDone: '#dfe5ee', pbDoneText: '#94a3b8', pbGloss: 'none',
            },
        },
        {
            id: 'neon', name: '夜の街', desc: '紫の闇に水色の線',
            fx: 'none', font: 'gothic', accent: '#36e3ff', timer: 'ring', bridge: { style: 'shutter', bg: '#07031c', text: '#ffffff' },
            tv: {
                light: 'radial-gradient(ellipse 60% 40% at 50% 0%, rgba(190,60,255,0.25), transparent 70%), linear-gradient(180deg, transparent 70%, rgba(54,227,255,0.10)), repeating-linear-gradient(90deg, rgba(54,227,255,0.12) 0 0.15cqh, transparent 0.15cqh 7%)',
                telop: 'rgba(8,4,26,0.85)', telopLine: '#ff3fb4', numBg: 'transparent', numText: '#ff3fb4', qText: '#ffffff',
                panel: 'rgba(8,4,26,0.85)', edge: 'var(--th-accent)', radius: '1cqh', lineGlow: '1',
                chipBg: 'transparent', chipLine: 'var(--th-accent)', chipText: 'var(--th-accent)', chipRadius: '0.8cqh', cText: '#ffffff',
                good: 'color-mix(in srgb, var(--th-accent) 24%, #08041a)', goodText: '#ffffff', glow: 'var(--th-accent)',
            },
            palettes: [{ name: '紫と水色', bg: '#07031c', accent: '#36e3ff' }, { name: '紺と桃色', bg: '#050816', accent: '#ff3fb4' }, { name: '黒と黄緑', bg: '#05070a', accent: '#b6ff3a' }, { name: '黒と橙', bg: '#0a0505', accent: '#ff8a1f' }],
            colors: {
                mainBgColor: '#07031c',
                qTextColor: '#ffffff', qBgColor: '#0a0520', qBorderColor: '#ff3fb4',
                cTextColor: '#ffffff', cBgColor: '#0a0520', cBorderColor: '#36e3ff',
                revealTextColor: '#07031c', revealBorderColor: '#36e3ff', revealBgColor: '#36e3ff',
                pbBg: '#14002a', pbText: '#ffffff', pbBorder: '#36e3ff', pbOk: '#36e3ff', pbOkText: '#07031c', pbDone: '#0c0016', pbDoneText: '#5a3a6a', pbGloss: 'none',
            },
        },
        {
            // 白地に黒い線だけ — 自分の背景画像やロゴを載せる時の土台
            id: 'plain', name: 'シンプル', desc: '白と黒の線だけ',
            fx: 'none', font: '', accent: '#111111', timer: 'bar_top', bridge: { style: 'plain', bg: '#ffffff', text: '#111111' },
            tv: {
                light: 'none',
                telop: '#ffffff', telopLine: '#111111', numBg: '#111111', numText: '#ffffff', qText: '#111111',
                panel: '#ffffff', edge: '#111111', radius: '0.4cqh',
                chipBg: '#111111', chipLine: 'transparent', chipText: '#ffffff', chipRadius: '0.4cqh', cText: '#111111',
                good: '#111111', goodText: '#ffffff', glow: 'transparent',
            },
            palettes: [{ name: '白と黒', bg: '#ffffff', accent: '#111111' }, { name: '黒と白', bg: '#111111', accent: '#f2f2f2' }],
            colors: {
                mainBgColor: '#ffffff',
                qTextColor: '#111111', qBgColor: '#ffffff', qBorderColor: '#111111',
                cTextColor: '#111111', cBgColor: '#ffffff', cBorderColor: '#111111',
                revealTextColor: '#ffffff', revealBorderColor: '#111111', revealBgColor: '#111111',
                pbBg: '#ffffff', pbText: '#111111', pbBorder: '#111111', pbOk: '#111111', pbOkText: '#ffffff', pbDone: '#e5e5e5', pbDoneText: '#9ca3af', pbGloss: 'none',
            },
        },
        {
            // 新聞記事 — 生成りの紙に墨の文字、明朝の見出し、罫線で区切る
            id: 'newspaper', group: 'dress', name: '新聞記事', desc: '生成りの紙に明朝の見出し',
            fx: 'none', font: 'mincho', accent: '#b91c1c', timer: 'number', frame: '#1a1a1a',
            bridge: { style: 'typewriter', bg: '#f1ead9', text: '#1a1a1a' },
            skin: { c: 'card', pal: '', q: 'board', fx: '', frame: true },
            colors: {
                mainBgColor: '#f1ead9',
                qTextColor: '#1a1a1a', qBgColor: '#faf6ec', qBorderColor: '#1a1a1a',
                cTextColor: '#1a1a1a', cBgColor: '#faf6ec', cBorderColor: '#1a1a1a',
                revealTextColor: '#faf6ec', revealBorderColor: '#b91c1c', revealBgColor: '#b91c1c',
                pbBg: '#faf6ec', pbText: '#1a1a1a', pbBorder: '#1a1a1a', pbOk: '#b91c1c', pbOkText: '#faf6ec', pbDone: '#e4dcc6', pbDoneText: '#9a8f75', pbGloss: 'none',
            },
        },
        {
            // 学校 — 黒板の緑に木の枠、チョークの白と黄色、手書きの文字
            id: 'school', group: 'dress', name: '学校', desc: '黒板とチョークの教室',
            fx: 'none', fxOver: { tfx_shadow: 'drop', tfx_shadowColor: 'rgba(255,255,255,0.35)' }, font: 'hand', accent: '#fde047', timer: 'clock', frame: '#8b5a2b',
            bridge: { style: 'typewriter', bg: '#1f3b2d', text: '#f5f5f0' },
            skin: { c: '', pal: '', q: '', fx: '', frame: true },
            colors: {
                mainBgColor: '#1f3b2d',
                qTextColor: '#f5f5f0', qBgColor: 'transparent', qBorderColor: 'rgba(245, 245, 240, 0.35)',
                cTextColor: '#f5f5f0', cBgColor: 'transparent', cBorderColor: 'rgba(245, 245, 240, 0.6)',
                revealTextColor: '#1f3b2d', revealBorderColor: '#fde047', revealBgColor: '#fde047',
                pbBg: '#2a4a38', pbText: '#f5f5f0', pbBorder: '#f5f5f0', pbOk: '#fde047', pbOkText: '#1f3b2d', pbDone: '#18301f', pbDoneText: '#4d6b58', pbGloss: 'none',
            },
        },
        {
            id: 'retro', group: 'dress', name: 'レトロゲーム', desc: 'ドット文字のゲーム画面',
            fx: 'solid', font: 'pixel', accent: '#76ff03', timer: 'number', bridge: { style: 'typewriter', bg: '#101010', text: '#76ff03' },
            skin: { c: '', pal: '', q: '', fx: '' },
            colors: {
                mainBgColor: '#101010',
                qTextColor: '#76ff03', qBgColor: '#000000', qBorderColor: '#76ff03',
                cTextColor: '#ffffff', cBgColor: '#000000', cBorderColor: '#ffffff',
                revealTextColor: '#000000', revealBorderColor: '#ffeb3b', revealBgColor: '#ffeb3b',
                pbBg: '#000000', pbText: '#76ff03', pbBorder: '#76ff03', pbOk: '#ffeb3b', pbOkText: '#000000', pbDone: '#101010', pbDoneText: '#2e5e10', pbGloss: 'none',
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

    // テーマをデザインに書き込む。サウンド・背景画像・レイアウト・文字サイズ
    // など、テーマの外側の設定には触れない。
    apply: function (design, id) {
        const t = this.get(id);
        if (!design || !t) return design;
        design.cPrefixColor = '';
        Object.assign(design, t.colors);
        design.fontFamily = t.font;
        design.accentColor = t.accent;
        // 文字の飾りもテーマの型に戻す（詳細の上書きは消す）
        design.textFx = t.fx || 'none';
        Object.keys(design).forEach(k => { if (k.indexOf('tfx_') === 0) delete design[k]; });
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
            delete design.paletteIdx;
        } else {
            delete design.stage;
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
        const same = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
        Object.keys(design).forEach(k => {
            if (typeof design[k] !== 'string' || k === 'themeId' || k === 'stage') return;
            if (same(design[k], cur.accent)) design[k] = p.accent;
            else if (same(design[k], cur.bg)) design[k] = p.bg;
        });
        design.mainBgColor = p.bg;
        design.accentColor = p.accent;
        design.paletteIdx = String(idx);
        return design;
    },

    // 舞台の光（番組のセットのテーマだけ）— 背景の色の上に重ねる。背景の画像がある時は使わない
    stageBg: function (d) {
        if (!d || !d.stage || d.bgImage) return '';
        const t = this.get(d.stage);
        return (t && t.tv && t.tv.light && t.tv.light !== 'none') ? t.tv.light : '';
    },
    TV_VARS: [['telop', '--tv-telop'], ['telopLine', '--tv-telop-line'], ['numBg', '--tv-num-bg'], ['numText', '--tv-num-text'], ['qText', '--tv-q-text'],
        ['panel', '--tv-panel'], ['edge', '--tv-edge'], ['radius', '--tv-radius'], ['chipBg', '--tv-chip-bg'], ['chipLine', '--tv-chip-line'], ['chipText', '--tv-chip-text'],
        ['chipRadius', '--tv-chip-radius'], ['cText', '--tv-c-text'], ['good', '--tv-good'], ['goodText', '--tv-good-text'], ['glow', '--tv-glow']],
    TV_FLAGS: [['telopCut', 'tv-cut'], ['depth', 'tv-depth'], ['ring', 'tv-ring'], ['lineGlow', 'tv-lineglow']],
    setTvVars: function (el, d) {
        const t = d && d.stage && this.get(d.stage);
        const tv = t && t.tv;
        this.TV_VARS.forEach(([k, v]) => { if (tv && tv[k] !== undefined) el.style.setProperty(v, tv[k]); else el.style.removeProperty(v); });
        el.classList.toggle('tv-on', !!tv);
        this.TV_FLAGS.forEach(([k, c]) => el.classList.toggle(c, !!(tv && tv[k])));
        // 演出の強さ（控えめ・標準・派手）— 動きの長さと光の量にかける
        const k = { soft: '0.6', big: '1.5' }[d && d.fxLevel] || '1';
        el.style.setProperty('--fx-k', k);
    },

    // 今のデザインがテーマから変えられているか（「カスタム」表示用）
    isModified: function (design) {
        const t = design && this.get(design.themeId);
        if (!t) return false;
        if ((design.fontFamily || '') !== t.font) return true;
        if ((design.textFx || 'none') !== (t.fx || 'none') || Object.keys(design).some(k => k.indexOf('tfx_') === 0 && (design[k] || '') !== ((t.fxOver || {})[k] || ''))) return true;
        if (t.skin && ((design.cSkin || '') !== t.skin.c || (design.cPalette || '') !== t.skin.pal || (design.qSkin || '') !== t.skin.q)) return true;
        return Object.keys(t.colors).some(k => (design[k] || '') !== (t.colors[k] || ''));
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
                    ctx.fillStyle = '#000';
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    const out = canvas.toDataURL('image/jpeg', quality);
                    // 小さい画像は元の方が軽いこともある
                    resolve(out.length < src.length ? out : src);
                };
                img.src = src;
            };
            reader.readAsDataURL(file);
        });
    },
};
