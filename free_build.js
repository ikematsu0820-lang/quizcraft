/* =========================================================
 * free_build.js — デザインの「テーマ／形と色」（2027-01-01 持ち主「フリーで作れるものがあった方がいい」→「全部はい」）
 *
 * ・「テーマ」は選ぶだけ。「形と色」は形・色・文字・配置・背景を1つずつ組む
 * ・見た目そのものの値は theme_presets.js の LOOK_KEYS の1つの表だけ。モニターは値だけで描き、どちらの側で作ったかは見ない
 *     （切り替えただけでは見た目は変わらない。design.free は、どちらの側で開くかだけ 'on'・'off'）
 * ・自分で作った見た目は、テーマを選んでも消えない: design.own に残り、「テーマ」の一覧から戻せる
 * ・名前を付けて残した見た目は my_looks.js（ほかのセットでも使える）
 * ・形の見本は、モニターと同じ値（--tv-*）で描く（free_build.css）
 * =======================================================*/
window.App = window.App || {};

App.FreeBuild = {
    // [値, 読み上げ用の名前]。値は theme_presets.js SHAPE_Q・SHAPE_C の形か、前からある見せ方（qSkin・cSkin）
    Q: [['round', '丸い板'], ['square', '四角い板'], ['slant', '斜めの札'], ['sticker', '貼り札'], ['tate', '縦の札'], ['chalk', '線の囲み'], ['pixel', 'ドットの窓'], ['telop', 'テロップ帯'], ['board', 'ボード'], ['caption', '写真と字幕'], ['plain', '枠だけ']],
    C: [['round', '丸い記号'], ['soft', '丸い板'], ['square', '四角い板'], ['slant', '斜めの札'], ['pixel', 'ドットの窓'], ['panel', '放送パネル'], ['button', 'カラーボタン'], ['capsule', 'カプセル'], ['card', 'カード'], ['plain', '枠だけ']],

    // 2つの側の名前。画面に出す所は、どこもここを見る（2027-01-01 持ち主。前の名前は「新しいセット」の「フリー」と紛れるので替えた）
    NAME: { off: 'テーマ', on: '形と色' },

    // どちらの側で開くか。選んでいない前のセットは、細かく変えてあれば「形と色」
    on: function (d) { return d.free === 'on' || (d.free !== 'off' && App.Themes.isModified(d)); },

    // 今の形（印を付けるタイル）
    cur: function (d, part) {
        const skin = d[part + 'Skin'];
        if (skin !== 'tv') return skin || 'plain';
        return d[part === 'q' ? 'ownQ' : 'ownC'] || App.Themes.baseShape(d)[part];
    },
    setShape: function (d, part, k) {
        const T = App.Themes, own = part === 'q' ? 'ownQ' : 'ownC', all = part === 'q' ? T.SHAPE_Q : T.SHAPE_C;
        if (!all[k]) { d[part + 'Skin'] = k === 'plain' ? '' : k; delete d[own]; return; }
        d[part + 'Skin'] = 'tv';
        if (!d.stage) { d.stage = 'plain'; d.look = T.LOOK; d.ground = 'none'; } // テーマを選んでいない前のセットも、番組の部品で描く
        if (T.baseShape(d)[part] === k) delete d[own]; else d[own] = k; // テーマの形と同じなら、値を残さない（テーマどおりの寸法）
    },

    // 見本に使う今の値（テーマの無いセットは、シンプルの部品に自分の色）
    vars: function (d, shape) {
        const T = App.Themes, box = document.createElement('div'), x = { ...d, stage: d.stage || 'plain', ...shape };
        box.style.setProperty('--th-accent', d.accentColor || '#c9a24a');
        box.style.setProperty('--th-bg', d.mainBgColor || '#0a0a0a');
        T.setTvVars(box, x);
        return App.ChoiceSkin.esc(box.getAttribute('style'));
    },
    qPic: (k) => `<span class="lkq lkq-${k}"><i>${k === 'tate' ? '第<br>1<br>問' : '1'}</i><b></b></span>`,
    cPic: (k, n) => `<span class="lkc lkc-${k}"${n ? ` style="--tv-num:${n};"` : ''}><i></i><b></b></span>`,
    tile: (on, attr, label, inner, style = '') => `<button type="button" class="lk-tile" ${attr} aria-label="${label}" aria-pressed="${on}"${style ? ` style="${style}"` : ''}>${inner}</button>`,
    grid: (h) => `<div class="lk-grid">${h}</div>`,
    head: (t) => `<div class="ds-h lk-h">${t}</div>`,
    // 横の切り替え1行（PC は右の欄の行、スマホは色の行と同じ並び）
    segRow: function (label, key, opts, d, dsRow) {
        const seg = `<div class="ds-seg" role="radiogroup" aria-label="${label}">${opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${(d[key] || '') === v}" class="${(d[key] || '') === v ? 'on' : ''}" data-cs-key="${key}" data-cs-val="${v}">${t}</button>`).join('')}</div>`;
        return dsRow ? dsRow(label, seg) : `<div class="lk-row"><span>${label}</span>${seg}</div>`;
    },

    // シートの一番上の切り替え
    modeHtml: function (d) {
        const f = this.on(d), b = (v, t) => `<button type="button" role="radio" aria-checked="${f === v}" class="${f === v ? 'on' : ''}" data-free="${v ? 'on' : 'off'}">${t}</button>`;
        return `<div class="ds-seg lk-mode" role="radiogroup" aria-label="デザインの作り方">${b(false, this.NAME.off)}${b(true, this.NAME.on)}</div>`;
    },
    wireMode: function (box, d, redraw) {
        box.querySelectorAll('[data-free]').forEach(b => { b.onclick = () => { if ((b.dataset.free === 'on') === this.on(d)) return; d.free = b.dataset.free; redraw(); }; });
    },

    // 見出し（タブ）。中身が無い見出しは出さない（host_design.js）
    TABS: {
        on: [['shape', '形'], ['color', '色'], ['font', '文字'], ['place', '配置'], ['back', '背景']],
        off: [['theme', 'テーマ'], ['place', '配置']],
    },

    // 一番下の「名前を付けて残す」
    saveBtn: () => '<button type="button" class="ds-wide lk-save" data-look-save>名前を付けて残す</button>',

    // 自分で作った見た目の札（テーマの一覧に並ぶ）: 名前を付けた物と、まだ名前の無い今の物
    mineHtml: function (d) {
        const T = App.Themes, all = App.MyLooks.list(), hit = App.MyLooks.match(all, d), made = !hit && T.isModified(d), own = made ? T.lookOf(d) : d.own && !App.MyLooks.match(all, d.own) && d.own;
        const card = (x, on, attr, foot) => `<div class="lk-mine"><button type="button" class="lk-card" ${attr} aria-pressed="${on}">${this.mini(x.d || x, x.pic)}</button>${foot}</div>`;
        return [...(own ? [card(own, made, `${made ? '' : 'data-look-own '}aria-label="名前を付けていないデザイン"`, `<button type="button" class="lk-name" data-look-save>名前を付ける</button>`)] : []),
            ...all.map(x => card(x, hit === x, `data-look="${x.id}" aria-label="${App.ChoiceSkin.esc(x.name)}"`, `<button type="button" class="lk-name" data-look-more="${x.id}"><span>${App.ChoiceSkin.esc(x.name)}</span>${App.Icons.svg('dots', 16)}</button>`))].join('');
    },
    // 見た目1つの小さな絵
    mini: function (d, pic) {
        const T = App.Themes, q = this.cur(d, 'q'), c = this.cur(d, 'c'), four = d.cPalette === 'four';
        const g = T.stageBg({ ...d, bgImage: '' });
        return `<span class="lk-mini" style="${this.vars(d)} background:${pic ? `center / cover url(${pic})` : App.ChoiceSkin.esc(g) || 'none'}; background-color:var(--th-bg);">${this.qPic(q)}<span class="lk-mini-c">${[0, 1, 2, 3].map(i => this.cPic(c, four ? App.ChoiceSkin.FOUR[i] : '')).join('')}</span></span>`;
    },

    // 中身。x は host_design.js の部品（colorSwatch・shows・face・pcRows・parts・slideColors）
    bodies: function (d, x) {
        const T = App.Themes, F = App.ChoiceSkin.FOUR;
        const end = (h) => h.trim() ? `<div class="lk" style="${this.vars(d)}">${h}</div>${this.saveBtn()}` : '';
        return {
            shape: () => {
                const deck = x.here.deck || !!x.here.put, tv = (k, all, p) => (deck && !all[k] ? T.baseShape(d)[p] : k); // フリーは番組の部品の形だけで描く（deck.js）
                const q = tv(this.cur(d, 'q'), T.SHAPE_Q, 'q'), c = tv(this.cur(d, 'c'), T.SHAPE_C, 'c'), four = d.cPalette === 'four';
                const rows = parseInt(d.gridRows) || 0, cols = parseInt(d.gridCols) || 0, two = T.cols(d) === 2;
                const arr = (rows === 2 && cols === 2) || (two && !(rows > 0 && cols > 0)) ? 'g22' : rows === 1 && cols >= 3 ? 'row' : '';
                const qs = this.Q.filter(([k]) => !deck || T.SHAPE_Q[k]).map(([k, n]) => this.tile(q === k, `data-look-q="${k}"`, n, this.qPic(k), T.SHAPE_Q[k] ? this.tagVars(d, k) : ''));
                const cs = this.C.filter(([k]) => T.SHAPE_C[k] || (!deck && (!x.here.card || k === 'plain'))).map(([k, n]) => this.tile((x.here.card && c !== 'plain' && !T.SHAPE_C[c] ? T.baseShape(d).c : c) === k, `data-look-c="${k}"`, n, this.cPic(k, four ? F[0] : '') + this.cPic(k, four ? F[1] : '')));
                const A = [['', '縦1列'], ['g22', '2×2'], ['row', '横1列']].map(([v, n]) => this.tile(arr === v, `data-cs-arrange="${v}"`, n, `<span class="lk-arr lk-arr-${v || 'col'}"><i></i><i></i><i></i><i></i></span>`));
                const num = x.shows('qNumBadge') && d.qSkin ? `<label class="ds-flag"><input type="checkbox" data-cs-chk="qNumBadge" ${d.qNumBadge === false ? '' : 'checked'}><span>問題の番号</span></label>` : '';
                return end((x.shows('qSkin') ? this.head('問題文') + this.grid(qs.join('')) + x.face(num) : '')
                    + (x.shows('cSkin') ? this.head('選択肢') + this.grid(cs.join('')) : '')
                    + (x.shows('arrange') ? this.head('並び') + this.grid(A.join('')) : '')
                    + x.face(App.ChoiceSkin.frameHtml(d, x.colorSwatch)));
            },
            color: () => end(this.head('全体') + x.face(`<div class="lk-colors">${x.colorSwatch('背景', 'mainBgColor')}${x.colorSwatch('主の色', 'accentColor')}${x.colorSwatch('札', 'tagColor')}</div>`) + x.slideColors()),
            font: () => end(x.face(x.parts().fonts + x.parts().fx)),
            back: () => end(x.parts().back + x.parts().decor),
        };
    },
    // 形を替えた時の札の色（札の無いテーマの形から替えると、主の色の札になる）
    tagVars: function (d, k) { const v = App.Themes.tvOf({ ...d, stage: d.stage || 'plain', ownQ: k }); return `--tv-tag:${v.tag}; --tv-tag-text:${v.tagText};`; },

    // 名前を付けていない見た目は、ほかの見た目を選ぶ前に残す（「テーマ」の一覧から戻せる）
    keep: function (d) { const T = App.Themes; if (T.isModified(d) && !App.MyLooks.match(App.MyLooks.list(), d)) d.own = T.lookOf(d); },
    // done: 見た目が変わった後（保存・見本・描き直し）、draw: 欄を描き直すだけ
    wire: function (body, d, done, draw) {
        const T = App.Themes, L = App.MyLooks, each = (s, f, then = done) => body.querySelectorAll(s).forEach(b => { b.onclick = async () => { if ((await f(b)) !== false) then(); }; });
        each('[data-look-q]', b => this.setShape(d, 'q', b.dataset.lookQ));
        each('[data-look-c]', b => this.setShape(d, 'c', b.dataset.lookC));
        each('[data-look-studio]', async () => { if (!(await this.dropPhoto(d))) return false; d.bgFx = 'studio'; d.ground = 'none'; });
        each('[data-look-own]', () => { const o = d.own; if (!o) return false; this.keep(d); T.setLook(d, o); d.free = 'off'; });
        each('[data-look]', async b => { this.keep(d); if (!(await L.use(d, b.dataset.look))) return false; d.free = 'off'; });
        each('[data-look-save]', () => L.ask(T.isModified(d) || !d.own ? d : { ...d, ...d.own }), draw);
        each('[data-look-more]', b => L.menu(b.dataset.lookMore), draw);
    },
    // 背景の写真を外してよいか（柄・照明は写真の下に隠れる）
    dropPhoto: async function (d) {
        if (d.bgImage && !(await App.Dialog.confirm('背景の写真を外しますか？', { ok: '外す', danger: true }))) return false;
        d.bgImage = '';
        return true;
    },
};
