/* =========================================================
 * panel_board.js — 多答の「パネル指名モード」
 *
 * プレッシャースタディ（Qさま）やファイブボンバー（ネプリーグ）のように、
 * 1問の中に番号の付いたパネルが複数並び、解答者が「4番、○○」と
 * パネルを指名して答える形式。
 *   ・解答者は口頭で「◯番、答え」と言う（または自分の端末で番号を押す）
 *   ・出題者がそのパネルを押して〇／✕を判定
 *   ・〇なら、そのパネルだけ裏返って答えが出る
 *   ・全部のパネルが開いたら（または出題者が終えたら）残りの答えを見せる
 * 解答権は1人ずつ（早押し・順番・指名）。得点はパネルごとの点
 * （空欄ならルールの「正解」の設定。1対1はいつもルールの点で一律）、減点はルールの「誤答」の設定。
 *
 * 作成画面・出題者画面・モニター・解答者画面をこのファイルにまとめ、
 * 既存のファイルには小さな呼び出しだけを足している。
 * =======================================================*/

window.App = window.App || {};

App.PanelBoard = {
    // パネルの色（テーマ・見た目の設定）→ CSS変数。設定もテーマも無ければ CSS の既定（紺×金）
    vars: function (d) {
        const T = window.App.Themes;
        if (!T || !T.panelColor) return '';
        const c = (k) => T.panelColor(d, k);
        const out = [];
        const put = (name, v) => { if (v) out.push(`${name}:${v}`); };
        put('--pb-bg', c('pbBg')); put('--pb-text', c('pbText'));
        // 番組のセットのマスは線で囲まない（全部のマスが強調色の太い枠で、取ったマスが埋もれた 2026-12-29 持ち主）。線が持ち味のシンプル・着せ替えだけ枠
        if (!d.stage || d.stage === 'plain') put('--pb-border', c('pbBorder'));
        else put('--pb-yet', this.yetColor(d, c('pbBg'), c('pbText')));
        put('--pb-ok', c('pbOk')); put('--pb-ok-text', c('pbOkText'));
        put('--pb-done', c('pbDone')); put('--pb-done-text', c('pbDoneText'));
        if (c('pbDone') && App.ChoiceSkin && App.ChoiceSkin.isLight && App.ChoiceSkin.isLight(c('pbDone'))) put('--pb-done-ans', '#1a1a1a'); // 明るい札に白い答えで読めなかった（新聞・ポップ）
        if (c('pbGloss') === 'none') out.push('--pb-gloss-img:none');
        // 上のお題の帯は、問題文の枠と同じ色に
        if (c('pbBg')) { put('--pb-head-bg', d.qBgColor); put('--pb-head-text', d.qTextColor); }
        return out.join('; ') + (out.length ? ';' : '');
    },
    active: false, // 作成画面で編集中の問題がパネル指名モードか
    panelQ: false, // パネルごとに問題を出す（表＝ジャンル、選ぶと問題、正解で答えに裏返る）
    board: false,  // パネル（ジャンル×点数の盤面。形式選択の「パネル」— 1セット1盤面）

    esc: function (v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    // ---- 盤の形（列・行・マス数）はここだけで決める（2026-12-31 持ち主「デフォルトを2行×5列」「今見えてる行列いれておいて」「マス数があれば直感的」）
    //   盤は「マス数」と「列」だけを持つ。行 = マス数 ÷ 列。作る画面の数字・盤・書く行・小さなモニター・本番・形の絵は、どれもここから
    //   問題には panelShape で持つ: c … 列、set … 縦×横を変えた盤（末尾の空きも、その形のまま出す）、all … 書いている途中の見本（全部のマスを出す）
    //   panelShape の無い前のセットは今までどおり（デザインの縦×横、それも無ければ数で決まる列）
    FIRST: { cols: 5, rows: 2 }, // 新しい1対1・多答の最初の形
    shapeOf: function (q) {
        const s = q && q.panelShape;
        if (s && s.c) return { c: s.c, set: !!s.set };
        const d = (q && q.design) || window.App.Data.currentDesign || {}, c = this.gridCols(d);
        const n = q && Array.isArray(q.panels) ? q.panels.length : 0;
        if (c) return { c, set: true, min: (parseInt(d.gridRows) || 0) * c };
        if ((window.App.Data.currentConfig || {}).panelFlip && (!n || n === 25)) return { c: 5, set: true, min: 25 }; // 前の陣取りは、決めていなければ 5×5（はさみを後から付けたセットは、保存した枚数のまま）
        return null;
    },
    // 新しい盤の形とマス数: 続けて作る時は直前の盤と同じ、はさみは 5×5、ほかは FIRST（prev … まとめ作成で、まだセットに入れていない直前の盤）
    firstBoard: function (prev) {
        const last = prev || (window.App.Data.createdQuestions || []).filter(q => this.is(q) && !this.isBoard(q)).pop();
        const s = last ? this.shapeOf(last) : null;
        if (s) return { shape: s, n: Math.max(last.panels.length, s.min || 0) };
        const F = this.FIRST;
        return { shape: { c: F.cols }, n: (window.App.Data.currentConfig || {}).panelFlip ? 25 : F.cols * F.rows };
    },
    // 今の作る画面の盤が、n マスの時に何行何列か
    boardShape: function (n) {
        const conf = window.App.Data.currentConfig || {};
        const c = Math.max(1, this._shape ? Math.min(this._shape.c, n) : conf.panelFlip || parseInt(conf.panelLine) ? this.lineCols({}, n) : this.cols(n));
        return { cols: c, rows: Math.max(1, Math.ceil(n / c)) };
    },
    // マスに問題を入れる時の盤の大きさ（qa_cells.js）。q … 保存した問題（無ければ今書いている盤）。own … 形を問題が持つ盤（増えた行をデザインに書かない）
    boardSize: function (d, conf, q) {
        const D = window.App.Data, of = (c, n, own) => ({ rows: Math.max(1, Math.ceil(n / c)), cols: c, auto: false, own });
        if (q && q.panelShape && q.panelShape.c) return of(q.panelShape.c, (q.panels || []).length, true);
        const sz = this.sizeOf(d || D.currentDesign || {}), n = this.is(q) ? q.panels.length : 0;
        if (!d && !q && this._shape) return of(this._shape.c, document.querySelectorAll('#pb-list .pb-row').length, sz.cols !== this._shape.c);
        return sz.auto && (conf || D.currentConfig || {}).panelFlip && (!n || n === 25) ? { rows: 5, cols: 5, auto: false } : sz;
    },
    BLANK: () => ({ label: '', answer: '', pts: '', blank: true }),
    // デザインで決めた縦×横（形を問題が持たない、前のセット）。決めていなければ auto（書いた枚数で並べる）
    sizeOf: function (d) {
        const cols = this.gridCols(d);
        return cols ? { rows: parseInt(d.gridRows) || 0, cols, auto: false } : { rows: 0, cols: 0, auto: true };
    },
    // 縦×横のマスの数まで、足りない分を空きのマスで埋める（書いた枚数の方が多い時は減らさない）
    fill: function (panels, sz) {
        const out = panels.slice();
        if (!sz.auto) while (out.length < sz.rows * sz.cols) out.push(this.BLANK());
        return out;
    },
    // 遊ぶ盤: { panels（空きも入れた全部のマス）, lineCols（列の数。null なら枚数で決める） }。q は asGrid を通した問題（形を問題が持つ盤は played が決めたまま）
    layout: function (q, conf, line) {
        const list = q.panels || [], d = q.design || {};
        if (this.isBoard(q)) return { panels: list.slice(), lineCols: null };
        const panels = q.panelShape ? list.slice() : this.fill(list, this.sizeOf(d));
        return { panels, lineCols: line || (conf || {}).panelFlip || this.setCols(d) ? this.lineCols(d, panels.length) : null };
    },
    // 遊ぶ時の盤: 書いていない末尾のマスは出さない（途中の空きは薄い四角のまま）。形はデザインの縦×横に重ねて、モニターも司会も解答者も同じ所を見る
    played: function (q, conf) {
        const s = q.panelShape, ps = q.panels, c = conf || {};
        let n = ps.length;
        if (!(s.all || s.set || c.panelFlip || parseInt(c.panelLine))) while (n > 1 && ps[n - 1] && ps[n - 1].blank) n--;
        const cols = Math.max(1, Math.min(s.c, n)), cut = (a) => (Array.isArray(a) ? a.slice(0, n) : a);
        return { ...q, panels: ps.slice(0, n), c: cut(q.c), correct: cut(q.correct), design: { ...(q.design || {}), gridRows: Math.ceil(n / cols), gridCols: cols, gridAuto: s.set ? null : true } };
    },
    // 書いている途中の見本（全部のマス）を、本番と同じ盤に（お試し・大きなプレビュー）
    asSaved: function (q) { return q && q.panelShape && q.panelShape.all ? { ...q, panelShape: { ...q.panelShape, all: null } } : q; },
    // 縦×横を決めた盤だけの列（決めていない盤は、スマホでは3列まで — phoneCap）
    setCols: function (d) { return d && d.gridAuto ? 0 : this.gridCols(d); },

    // 問題がパネル指名モードか（前に択一で作ったものも同じに扱う）
    is: function (q) {
        return !!(q && q.panel && Array.isArray(q.panels) && (String(q.type || '').startsWith('multi') || q.type === 'choice'));
    },

    // 択一で作ったパネル指名の問題を、多答（口頭）のパネル指名に置き換える
    migrate: function (q) {
        if (!q || q.type !== 'choice' || !q.panel) return q;
        q.type = 'multi_oral';
        q.c = (q.panels || []).map(p => p.answer);
        q.correct = q.c.slice();
        ['correctIndex', 'multiCorrect', 'ox', 'multi', 'mode', 'shuffle'].forEach(k => { delete q[k]; });
        return q;
    },

    // 見た目の「パネルの配置」（行数×列数）。未設定なら 0
    gridCols: function (d) {
        const r = parseInt(d && d.gridRows) || 0, c = parseInt(d && d.gridCols) || 0;
        return (r > 0 && c > 0) ? c : 0;
    },

    // パネルの盤面: ジャンル（パネルの label）ごとに列、列の中は点の小さい順。
    // cells[行][列] = パネルの番号（無い所は null）。モニター・出題者画面・解答者画面・プレビューで共通
    boardLayout: function (panels) {
        const cats = [];
        const byCat = {};
        (panels || []).forEach((p, i) => {
            const c = String((p && p.label) || '');
            if (!(c in byCat)) { byCat[c] = []; cats.push(c); }
            byCat[c].push(i);
        });
        const num = (i) => { const v = Number(panels[i].pts); return isNaN(v) || panels[i].pts === '' || panels[i].pts === null ? Infinity : v; };
        cats.forEach(c => byCat[c].sort((a, b) => num(a) - num(b) || a - b));
        const rows = Math.max(1, ...cats.map(c => byCat[c].length));
        const cells = Array.from({ length: rows }, (_, r) => cats.map(c => byCat[c][r] ?? null));
        return { cats, cols: Math.max(cats.length, 1), rows, cells };
    },
    // ジャンルの帯の色（左から順に）
    // 取ったパネルを人ごとに塗る色（陣取りと同じ並び）
    // 赤と緑は〇✕の色なので、参加者の色には使わない（取ったマスが不正解に見えた 2026-12-25 朝）
    // 参加者の色の番号は入った順（モニターの名前の色・多答と同じ）— 前は先に取った順で、形式ごとに色が違った 2026-12-25 朝
    joinIndex: function (pid, fallback) {
        const ps = (window.App.Data && window.App.Data.players) || {};
        const ids = Object.keys(ps).filter(id => ps[id]).sort((a, b) => ((ps[a].joinedAt) || 0) - ((ps[b].joinedAt) || 0) || (a < b ? -1 : 1));
        const i = ids.indexOf(pid);
        return i < 0 ? fallback : i;
    },
    OWN_COLORS: ['#3b82f6', '#eab308', '#a855f7', '#f97316', '#06b6d4', '#ec4899', '#6366f1', '#e5e7eb'],
    // 人の色からマスの地に近い色を外す（昼のバラエティの青いマスに青の人の色で、取ったマスが見分けられなかった 2026-12-29）
    ownColors: function (d) {
        const T = window.App.Themes;
        const bg = String((T && T.panelColor && T.panelColor(d || {}, 'pbBg')) || '').match(/^#([0-9a-f]{6})$/i);
        if (!bg) return this.OWN_COLORS;
        const rgb = (h) => [0, 2, 4].map(k => parseInt(h.slice(k, k + 2), 16));
        const b0 = rgb(bg[1]);
        const list = this.OWN_COLORS.filter(c => { const x = rgb(c.slice(1)); return Math.hypot(x[0] - b0[0], x[1] - b0[1], x[2] - b0[2]) > 80; });
        return list.length >= 4 ? list : this.OWN_COLORS;
    },
    // 色・名前・枚数の一覧（多い順）— モニターと解答者の端末で使う
    legendHtml: function (pb, esc, cls) {
        const own = pb.owners || [];
        if (!own.length) return '';
        return `<div class="${cls}">${own.map(o => `<span><i style="background:${o.c}"></i>${esc(o.name)}<b>${o.n}${o.u ? `<small>${esc(o.u)}</small>` : ''}</b></span>`).join('')}</div>`;
    },
    CAT_COLORS: ['#e5484d', '#f76b15', '#30a46c', '#8e4ec6', '#0090ff', '#d6409f', '#12a594', '#ffb224'],
    isBoard: function (q) { return !!(q && q.panelStyle === 'board'); },
    // 遊ぶ画面のマスの表の字（1対1 の「表に出すもの」— 2026-12-29 持ち主）。問題文を表に出す時は、選んだ後に同じ問題を出さない
    //   panelFront の無い前のセットは保存した表の字のまま（問題が表＝表の字が問題、ヒントが表＝表の字が A）
    faceOf: function (q, p) {
        const f = q && !q.panelSay && q.panelStyle !== 'board' ? q.panelFront : null;
        if (!p || !f) return { label: String((p && p.label) || ''), pq: String((p && p.pq) || '') };
        if (f === 'q') return { label: String(p.pq || ''), pq: '' };
        if (f === 'none') return { label: '', pq: String(p.pq || '') };
        return { label: String(p.label || ''), pq: String(p.pq || '') };
    },
    // 表の字が番号だけ（「12」など）— 番号のマスとして扱う
    numLabel: function (l) { return /^\s*[0-9０-９]+\s*$/.test(String(l ?? '')); },
    // パネルの「番号を指名」— 番号の付いたパネルを「4番、○○」と指名する（前は多答の「パネル指名」。2026-12-13 パネルへ移した）
    panelSet: function () {
        return !!this.numbered || (window.App.Data.createdQuestions || []).some(q => this.is(q) && !this.isBoard(q));
    },
    // 形式選びの「パネル」の3つ（one＝1対1・board＝ジャンル×点・many＝多答）から始める
    start: function (C, form) {
        C.initWithType('multi_group');
        this.write = false; // 前のセットの手書きの印を残さない
        this.setStyle(C, form === 'board' ? 'board' : 'territory');
        if (form === 'many') this.setForm(C, 'many');
        try { C.renderList && C.renderList(); } catch (e) { /* noop */ } // 一覧の「まとめ作成」は形が決まってから
    },
    startNumberSet: function (C) {
        this.active = true;
        this.board = false;
        this.numbered = true;
        this.panelQ = false;
        C.renderForm('multi_oral', { type: 'multi_oral', panel: true, panels: [] });
    },

    // 形式選択の「パネル」から始めた時
    startBoardSet: function (C) {
        this.active = true;
        this.panelQ = true;
        this.board = true;
        // 最初は 4ジャンル × 10〜40点
        const boardGenres = Array.from({ length: 4 }, () => ({ name: '', items: [10, 20, 30, 40].map(pts => ({ pts, pq: '', answer: '' })) }));
        C.renderForm('multi_oral', { type: 'multi_oral', panel: true, panelQ: true, panelStyle: 'board', panels: [], boardGenres });
    },

    // 答えの「三井住友（19位）」を ['三井住友', '19位'] に分ける（括弧が無ければ後ろは空）
    // 人の色の上の字 — 明るい色（黄・水色・白）には黒い字（黄色に白い字で読めなかった 2026-12-29 持ち主）
    onText: function (c) {
        const m = String(c || '').match(/^#?([0-9a-f]{6})$/i);
        if (!m) return '#ffffff';
        const n = parseInt(m[1], 16), ch = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const L = 0.2126 * ch(n >> 16) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
        return L > 0.3 ? '#111111' : '#ffffff';
    },
    ownStyle: function (c) { return c ? ` style="--own:${c}; --own-text:${this.onText(c)}"` : ''; },
    splitAns: function (t) {
        const m = String(t ?? '').match(/^(.*?)\s*[（(]([^（()）]*)[）)]\s*$/);
        return m && m[1] ? [m[1], m[2]] : [String(t ?? ''), ''];
    },
    // 長い名前を言葉の切れ目で2行に（「ケンタッキー／フライドチキン」。1字だけ次の行に落とさない 2026-12-30 持ち主）
    halve: function (t) {
        const c = [...String(t ?? '')];
        if (c.length < 6) return null;
        let cuts = [];
        try { let n = 0; for (const w of new Intl.Segmenter('ja', { granularity: 'word' }).segment(String(t))) { n += [...w.segment].length; cuts.push(n); } } catch (e) { cuts = []; }
        cuts = cuts.filter(n => n >= 2 && n <= c.length - 2 && !/[ーぁぃぅぇぉっゃゅょァィゥェォッャュョ、。・）)」]/.test(c[n]));
        const best = cuts.sort((x, y) => Math.abs(x - c.length / 2) - Math.abs(y - c.length / 2))[0];
        const at = best && Math.max(best, c.length - best) <= c.length * 0.7 ? best : Math.ceil(c.length / 2);
        return [c.slice(0, at).join(''), c.slice(at).join('')];
    },
    twoLines: function (el, two) {
        el.textContent = '';
        two.forEach(x => { const l = document.createElement('span'); l.textContent = x; el.appendChild(l); });
        el.classList.add('is-two');
    },
    // まだ取っていないマスの地: 舞台の地と見分けがつくまで、マスの色を字の色へ少しずつ寄せる（プロジェクターでは黒いマスが地に消えた 2026-12-30 持ち主）
    yetColor: function (d, bg, text) {
        const rgb = (h) => { const m = /^#([0-9a-f]{6})$/i.exec(String(h || '').trim()); return m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : null; };
        const base = rgb(d.mainBgColor), a = rgb(bg), b = rgb(text);
        if (!base || !a || !b) return '';
        const lum = (c) => { const [r, g, l] = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * l; };
        const con = (x, y) => { const p = lum(x), q = lum(y); return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05); };
        for (let m = 0; m <= 0.34; m += 0.02) { const c = a.map((x, i) => Math.round(x + (b[i] - x) * m)); if (con(c, base) >= 1.8) return m ? `#${c.map(x => x.toString(16).padStart(2, '0')).join('')}` : ''; }
        return '';
    },
    // 1列そろえる遊び方の列の数（配置が未設定で 9・16・25枚なら正方形）
    lineCols: function (d, n) {
        const g = this.gridCols(d);
        if (g) return g;
        const sq = Math.round(Math.sqrt(n));
        return sq >= 2 && sq <= 6 && sq * sq === n ? sq : this.cols(n);
    },
    // はさんで裏返すパネル（n枚を c 列に並べた盤面。ownerOf(i) = 持ち主の id か null）
    flipsFor: function (n, c, idx, ownerOf, me) {
        const rows = Math.ceil(n / c), r0 = Math.floor(idx / c), c0 = idx % c, out = [];
        [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]].forEach(([dr, dc]) => {
            const run = [];
            let r = r0 + dr, k = c0 + dc;
            while (r >= 0 && r < rows && k >= 0 && k < c && r * c + k < n) {
                const o = ownerOf(r * c + k);
                if (!o) return;
                if (o === me) { out.push(...run); return; }
                run.push(r * c + k);
                r += dr; k += dc;
            }
        });
        return out;
    },
    // 縦・横・斜め（正方形の時）の列。並びは左上から
    // len があれば「len 枚並べる」— 縦・横・斜めの、どこでも len 枚続いた並び（三目並べ・五目並べ 2026-12-22 持ち主）
    lines: function (n, c, len) {
        if (len >= 2) {
            const rows = Math.ceil(n / c), out = [];
            [[0, 1], [1, 0], [1, 1], [1, -1]].forEach(([dr, dc]) => {
                for (let r = 0; r < rows; r++) for (let k = 0; k < c; k++) {
                    const l = [];
                    for (let j = 0; j < len; j++) {
                        const rr = r + dr * j, kk = k + dc * j;
                        if (rr >= rows || kk < 0 || kk >= c || rr * c + kk >= n) break;
                        l.push(rr * c + kk);
                    }
                    if (l.length === len) out.push(l);
                }
            });
            return out;
        }
        const rows = Math.ceil(n / c), out = [];
        if (c < 2 || rows < 2) return out;
        for (let r = 0; r < rows; r++) { const l = []; for (let k = 0; k < c; k++) l.push(r * c + k); if (l.every(i => i < n)) out.push(l); }
        for (let k = 0; k < c; k++) { const l = []; for (let r = 0; r < rows; r++) l.push(r * c + k); if (l.every(i => i < n)) out.push(l); }
        if (rows === c && n === c * c) {
            out.push(Array.from({ length: c }, (_, i) => i * c + i));
            out.push(Array.from({ length: c }, (_, i) => i * c + (c - 1 - i)));
        }
        return out;
    },

    // ---------------------------------------------------------
    // 大きい盤のスマホ（縦向き）での見せ方 — 解答者・司会者・作る画面で、ここ1か所
    //   （2027-01-01 持ち主「○列以上ならかならず二ページになるルールは採用しつつも、中に何も文字の書いていないマス目自体は…表示される状態であって欲しい」→ 1/2「ほかも全部はい」）
    //   横8列から … 左右の半分ずつめくる（8＝4＋4、9＝5＋4、10＝5＋5。7列までは1画面）。字のない全体のマス目（map）をいつも出す: 取った人の色だけ、今見ている半分を白い枠、押すとその側へ
    //   縦8段から … 入らない時は、マスを縮めずに盤の中を縦へ動かす（.is-tall。7段までは1画面に収める）
    //   めくる形になるのは縦向きのスマホだけ（CSS の .is-half）。横向き・タブレット・PC・モニターは前のまま1枚
    // ---------------------------------------------------------
    WIDE: 8,
    TALL: 8,
    bigCls: function (cols, rows) { return `${cols >= this.WIDE ? ' is-half' : ''}${rows >= this.TALL ? ' is-tall' : ''}`; },
    paged: function (cols) { return cols >= this.WIDE && window.matchMedia('(max-width: 767px) and (orientation: portrait)').matches; }, // 大きさを JS で決める所（マスの上に書く画面）用
    colsCss: function (cols) { return `--cols:${cols}; --pc:${Math.ceil(cols / 2)}; grid-template-columns:repeat(${cols}, var(--pb-cw, minmax(0, 1fr)));`; },
    // 全体のマス目。cells は盤に並ぶ順の { c: 取った人の色, on: 選んでいる, no: マスの無い所 }。7列までの盤には作らない
    mapHtml: function (cells, cols) {
        return cols < this.WIDE ? '' : `<button type="button" class="pb-map" aria-label="盤の左右を切り替え" style="--cols:${cols}; --rows:${Math.ceil(cells.length / cols)}">${cells.map(x => x.no ? '<b></b>' : `<i${x.on ? ' class="on"' : ''}${x.c ? ` style="background:${x.c}"` : ''}></i>`).join('')}<u></u></button>`;
    },
    // 枠を盤の動きに合わせ、押した側へめくる。描き直す前に見ていた所（at）のまま。盤を勝手には動かさない
    mapWire: function (map, g, at) {
        if (at) g.scrollLeft = at;
        if (!map) return;
        const u = map.querySelector('u'), n = (k) => parseInt(map.style.getPropertyValue(k)), cols = n('--cols'), pc = Math.ceil(cols / 2);
        const put = () => {
            const x = Math.min(pc, g.scrollLeft / (g.clientWidth || 1) * pc), h = g.scrollHeight || 1, own = h > g.clientHeight + 2;
            u.style.left = `${x / cols * 100}%`; u.style.width = `${Math.min(pc, cols - x) / cols * 100}%`;
            u.style.top = `${own ? g.scrollTop / h * 100 : 0}%`; u.style.height = `${own ? g.clientHeight / h * 100 : 100}%`;
        };
        g.onscroll = put; // 描き直しても同じ盤を使う所（作る画面）で、重ねて付けない
        put();
        map.onclick = (e) => {
            e.stopPropagation();
            const r = map.getBoundingClientRect(), right = e.clientX ? e.clientX > r.left + r.width * pc / cols : !g.scrollLeft; // キーで押した時は、もう片方へ
            g.scrollTo({ left: right ? g.scrollWidth : 0, behavior: window.App.Sheet && window.App.Sheet.still() ? 'auto' : 'smooth' });
        };
    },

    // 作る画面のマス目（番号の盤・カード・選択肢）: 列を決めて、8列からは全体のマス目を盤の上に置く
    halfGrid: function (g, cols, cells) {
        const old = g.previousElementSibling;
        if (old && old.matches('.pb-map')) old.remove();
        g.classList.toggle('is-half', cols >= this.WIDE);
        g.classList.toggle('is-tall', Math.ceil(cells.length / cols) >= this.TALL);
        g.style.cssText = this.colsCss(cols);
        g.insertAdjacentHTML('beforebegin', this.mapHtml(cells, cols));
        this.mapWire(cols >= this.WIDE ? g.previousElementSibling : null, g);
    },

    // 盤の形を決めていない時の列の上限 — スマホは3列（2026-12-28 持ち主）
    phoneCap: function (pc) {
        return window.App.Device && window.App.Device.isPhone() ? 3 : (pc || 5);
    },

    // モニター・解答者画面のパネルの列の数
    cols: function (n) {
        if (n <= 3) return n;
        if (n <= 4) return 2;
        if (n <= 6) return 3;
        if (n <= 8) return 4;
        if (n <= 15) return 5;
        if (n <= 24) return 6;
        return 8;
    },

    // ---------------------------------------------------------
    // 作成画面
    // ---------------------------------------------------------
    afterRenderForm: function (C, type, data) {
        // 多答・ランキング — 形式の名前は 'multi' のまとまりで来ることもあるので画面で見る
        const rk = document.getElementById('multi-ranking-mode-chk');
        const isRanking = !!rk && rk.checked;
        const isMultiFamily = /^(multi|ranking)/.test(type || '') && !!rk;
        // パネルの盤面を書いている間の印（PCで盤面を16:9の小さな枠に閉じ込めない・上の欄の説明）
        const markBoard = (on) => {
            document.getElementById('creator-view')?.classList.toggle('pbq-edit', !!on);
        };
        // パネル（3つの作り方すべて）の上の欄は「タイトル」— 1行の高さ（2026-12-14 持ち主の指示。前は「問題文」「題名（任意）」で大きな欄だった）
        const markTitle = (on) => {
            document.getElementById('creator-view')?.classList.toggle('pbq-title', !!on);
            const qt = document.getElementById('question-text');
            if (!qt) return;
            if (on) { if (!qt.dataset.ph0) qt.dataset.ph0 = qt.placeholder; qt.placeholder = this.sayQ && !this.board ? '問題文' : 'タイトル'; qt.rows = 1; qt.style.removeProperty('height'); }
            else if (qt.dataset.ph0) { qt.placeholder = qt.dataset.ph0; delete qt.dataset.ph0; }
        };
        markBoard(false);
        markTitle(false);
        this.fitBoardBox(false);
        window.App.FormPick.draw(C); // カード・予想・スライドショーの形の名前（パネルは下で）
        if (!isMultiFamily) { this.active = false; return; }
        // 前の多答（一覧・ランキング・手書き・何個でも）は、ほかのセットを開いた後の印が残っていても必ず1対多のマス目で開く（2026-12-29 — パネルの後に手書きの多答を開くと1対1に見えた）
        if (data && !data.panel && Array.isArray(data.c) && data.c.some(a => String(a ?? '').trim())) {
            this.board = false; this.numbered = false; this.active = false;
            const g = this.listToMany({ ...data, type: type || data.type }, isRanking || /^ranking_/.test(data.type || ''));
            C.renderForm(g.type, g); return;
        }
        if (data && typeof data.panel === 'boolean') this.active = data.panel;
        else if (data && data.panel) this.active = true;
        if (this.active && !(data && data.panelStyle === 'board')) this.numbered = true;
        if (data && data.panelStyle === 'board') { this.board = true; this.active = true; this.panelQ = true; }
        // 番号を指名のセットは、どの問題もパネル（多答の切り替えは出さない）
        if (!this.board && this.panelSet()) { this.active = true; this.numbered = true; }
        // 続けて作る盤は、直前の盤と同じ形・表・答え方で始める（前は1対多の次も1対1に戻った）
        if (!data && !this.board && this.numbered && C.editingIndex === null) {
            const last = (window.App.Data.createdQuestions || []).filter(q => this.is(q) && !this.isBoard(q)).pop();
            const say = last ? !!last.panelSay : !!this.sayQ, ty = say && (last ? /_written$/.test(last.type || '') : this.write) ? 'multi_written' : 'multi_oral';
            data = { type: ty, panel: true, panelSay: say || null, panelQ: say ? null : true, panelFront: say ? null : last ? this.frontOf(last) : this.frontNow(), panels: [] };
            if (ty !== type) { C.renderForm(ty, data); return; }
        }
        // パネルは形式そのものなので、多答の「通常／ランキング」は出さない。代わりに作り方の切り替え
        if (this.board) {
            this.sayQ = false; this.write = false; this.rank = false; // 前に開いていた多答の印を残さない
            markBoard(true);
            markTitle(true);
            rk.closest('label')?.classList.add('ctl-hidden');
            this.renderBoardEditor(C, data);
            this.renderStyleTabs(C);
            return;
        }
        // 前の多答（一覧・ランキング）は、1対多のマス目として開く（2026-12-29 持ち主「一対一と一対多の2つで良い」— 一覧はやめた）
        //   手書きの多答・「時間内は何個でも」も1対多の答え方とルールにまとめた（2026-12-29 持ち主「回答形式を広げて、マージ」）
        if (!this.active) { const g = this.listToMany({ ...(data || C._readFormDataForPreview()), type: type || (data && data.type) }, isRanking); C.renderForm(g.type, g); return; }
        rk.closest('label')?.classList.add('ctl-hidden');
        document.querySelectorAll('#multi-mode-seg').forEach(el => el.remove());
        this.renderEditor(C, data);
        if (this.numbered) { markTitle(true); this.renderStyleTabs(C); }
    },

    // パネルの2つの形（2026-12-29 持ち主: 「一対一と一対多の2つで良い」。前は 問題が表／ヒントが表／答えを開ける）
    //   1対1: マスごとに A（任意）・問題文・正解。表に出すもの（セットごと）は なし／A／問題文。ジャンル×点の盤は1対1の並べ方
    //   1対多: 1つの問題文に、マスごとの正解（多答・ランキング）。A はマスの表の字（任意）。いつもマス目（前の「一覧」はやめた）
    //   ビンゴ（1列ボーナス）・オセロ（はさみ）はどちらにもルールの「盤のルール」で付け外し
    //   1対1 ⇄ 1対多 はの選び直しは書く画面に無い（2026-12-31 持ち主）
    styleNow: function () {
        return this.board ? 'board' : 'territory';
    },
    formNow: function () {
        return !this.board && this.sayQ ? 'many' : 'one';
    },
    // 1対1 の表に出すもの: none（ただの四角）／a（A）／q（問題文）。前のセットは 問題が表＝q、ヒントが表＝a
    FRONTS: [['none', 'なし'], ['a', '見出し'], ['q', '問題文']], // A の呼び名は「見出し」（2026-12-29 持ち主が案2を選んだ）
    frontNow: function () {
        return ['none', 'a', 'q'].includes(this.front) ? this.front : 'a';
    },
    // パネルの形。形式選びで選んで始め（start）、書く画面では上に名前だけ（2026-12-31 持ち主「パネルから問題作成に行く時、一対多か一対一かのどっちか選ばせる」）
    //   名前はここだけ（「新しいセット」の札 data-panel-form も、書く画面の上も、ここから出す）。one は前の「1対1」（2027-01-02 持ち主「名称をパネル埋めに」）。注記では 1対1 のまま
    FORMS: [['one', 'パネル埋め'], ['board', 'ジャンル×点'], ['many', '多答']],
    formKey: function () { return this.board ? 'board' : this.formNow(); },
    // 形の印。保存する問題（stamp）と、まだ書いていない間のルールの欄（host_creator.js effectiveQuestionsForRestrictions）が同じ物を使う
    //   前はルールの欄だけ多答の印を別に見ていて、新しいジャンル×点に多答の「指名した人」が出て、「次のパネル」「誤答のパネル」が出なかった（2027-01-02 持ち主「4つともはい」）
    marks: function (kind) { const k = kind || this.formKey(); return { panelSay: k === 'many' || null, panelStyle: k === 'board' ? 'board' : null }; },
    formName: function (k) { return (this.FORMS.find(f => f[0] === (k || this.formKey())) || [])[1] || ''; },
    renderStyleTabs: function () {
        window.App.FormPick.head(this.formName());
    },
    // まとめ作成（1行目に問題、次の行から答え）は1対多の書き方なので、1対1だけのセットでは出さない。
    // ルーレットは盤の「まとめて貼り付け」で書く（roulette_edit.js）
    noBulk: function () {
        if (window.App.Creator && window.App.Creator.rankPick === 'rl') return true;
        return this.panelSet() && !this.board && this.formKey() === 'one' && !(window.App.Data.createdQuestions || []).some(q => q && q.panelSay);
    },
    // 1対1 の問題の表。panelFront の無い前のセットは 問題が表＝q・ヒントが表＝a
    frontOf: function (q) { return q.panelFront || (q.panelQ ? 'a' : 'q'); },
    // 前の「問題が表」（表の字が問題文）の盤を、今の形（見出し・問題文に分けて、表は問題文）に読み替える。元は書き換えない
    modern: function (q) {
        if (!q || q.panelSay || this.isBoard(q) || q.panelFront || q.panelQ) return q;
        return { ...q, panelFront: 'q', panels: (q.panels || []).map(p => (p && !p.blank && !p.pq ? { ...p, pq: p.label, label: '' } : p)) };
    },
    // ルールの「マスの表」「解答形式」— セットの全部の盤にそろえる（書いている盤も）
    setFront: function (v) {
        const C = window.App.Creator, list = document.getElementById('pb-list');
        this.front = v;
        (window.App.Data.createdQuestions || []).forEach(q => {
            if (!this.is(q) || this.isBoard(q) || q.panelSay) return;
            q.panels = this.modern(q).panels; // 前の「問題が表」は、見出し・問題文に分けてから替える
            q.panelFront = v;
            this.seal(q);
        });
        document.getElementById('creator-view')?.classList.toggle('pb-nohead', this.formNow() === 'one' && v !== 'a');
        if (list) { this.placeholders(list); this.renderNumGrid(list); }
        try { C.applyDesignToPreview && C.applyDesignToPreview(); } catch (e) { /* noop */ }
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
    setWrite: function (on) {
        this.write = on;
        (window.App.Data.createdQuestions || []).forEach(q => { if (this.is(q) && q.panelSay) q.type = on ? 'multi_written' : 'multi_oral'; });
        const c = window.App.Data.currentConfig || (window.App.Data.currentConfig = {});
        if (on && c.mode === 'buzz') c.mode = 'turn'; // 手書きは順番か指名
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },

    // 前の多答（一覧で作った物・ランキング）を、1対多のマス目として開く。保存してあるデータは書き換えない（保存し直した時に新しい形になる）
    //   ランキングは順位をマスの A に（1位・2位…）
    listToMany: function (data, ranking) {
        const ans = (data && Array.isArray(data.c) ? data.c : []).filter(a => String(a ?? '').trim());
        const write = /_written$/.test((data && data.type) || ''); // 手書きの多答は1対多の手書き
        return { ...(data || {}), type: write ? 'multi_written' : 'multi_oral', panel: true, panelSay: true, panelQ: null, rankPos: ranking || null,
            panels: ans.map((a, i) => ({ label: ranking ? `${i + 1}位` : '', answer: a, pts: '' })) };
    },

    // 遊ぶ時: 一覧で作った多答・ランキングも1対多のマス目で出す（2026-12-29 持ち主。保存してあるデータは書き換えない）
    //   手書きの多答は1対多の手書き、「時間内は何個でも」は1対多のルールとしてそのまま遊べる（2026-12-29 持ち主）
    asGrid: function (q, conf) {
        if (this.is(q) && q.panelShape && !this.isBoard(q)) return this.played(q, conf);
        return this.asMany(q);
    },
    // 一覧で作った多答・ランキングを1対多に（それ以外はそのまま返す。元の問題は書き換えない）
    asMany: function (q) {
        if (!q || q.panel || !/^(multi|ranking)_/.test(q.type || '')) return q;
        const l = this.listToMany(q, /^ranking_/.test(q.type || ''));
        const g = this.stamp(l, { kind: 'many', panels: l.panels, write: /_written$/.test(q.type), rank: l.rankPos });
        if (q.design) g.design = { ...q.design };
        return g;
    },
    // 作る画面に入ってくる問題（保存したセットを開く・下書きを戻す・別のセットから写す）を今の形に。前のまとめ作成の多答は、パネルの印が無いまま保存されていた（2027-01-01）
    //   ランキングも同じ（順位は rankPos が持つ 2027-01-01）。答えに画像のある物（マスに画像の置き場が無い）は、中身が変わるので前の形のまま
    fresh: function (q) { return q && /^(multi|ranking)_/.test(q.type || '') && !(Array.isArray(q.cImg) && q.cImg.some(Boolean)) ? this.asMany(q) : q; },
    // マス i の点 — 書いてある点、無ければルールの配点（ランキングの「順位ごと」はそのマスの順位の点）。判定（pbJudge）と司会の「？」（rule_card.js）の両方がここを使う
    ownPts: function (p) { return !!p && p.pts !== '' && p.pts !== null && p.pts !== undefined && !isNaN(Number(p.pts)); },
    cellPts: function (conf, q, p, i, info) {
        return this.ownPts(p) ? Number(p.pts) : window.App.RuleEngine.correctPoints(conf, q, Object.assign({}, info, window.App.RuleEngine.isRanking(q) ? { pos: this.rankAt(p, i) } : null));
    },
    // ---- 1対1の点は、どのマスもルールの配点で一律（2027-01-02 持ち主「1対1なら、点数は一律にして、この点という項目は入らない」）
    //   マスごとに点を書く欄は多答とジャンル×点だけ。前の1対1に書いてあった点は今までどおり効き、付いているマスに出て、ルールの「外す」でまとめて外すだけ（新しくは書けない）
    isOne: function (q) { return this.is(q) && !this.isBoard(q) && !q.panelSay; },
    // セットの1対1のマスに付いている前の点（書いている盤も）。many … マスに点を書ける多答の盤もあるか
    setPts: function () {
        const C = window.App.Creator || {}, form = document.getElementById('pb-list'), now = window.App.Data.createdQuestions || [];
        const qs = now.filter((q, i) => this.is(q) && !this.isBoard(q) && !(form && i === C.editingIndex));
        const rows = form && !this.sayQ ? [...form.querySelectorAll('.pb-row')].map(r => this.rowPts(r)) : [];
        const old = qs.filter(q => this.isOne(q)).flatMap(q => q.panels.filter(p => p && !p.blank)).filter(p => this.ownPts(p)).map(p => Number(p.pts)).concat(rows.filter(v => v !== ''));
        return { old, many: qs.some(q => q.panelSay) || (form || !qs.length ? !!this.sayQ : false) };
    },
    rowPts: function (row) { const v = ((row.querySelector('.pb-pts') || {}).value || '').trim(); return v === '' || isNaN(Number(v)) ? '' : Number(v); },
    // マスの右上に出す前の点（1対1だけ。得点が枚数の時は効かないので出さない）
    oldTag: function (row) {
        const v = this.sayQ || (window.App.Data.currentConfig || {}).panelScore === 'count' ? '' : this.rowPts(row);
        return v === '' ? '' : `<i class="pb-old">${v}点</i>`;
    },
    dropOldPts: function () {
        const list = document.getElementById('pb-list'), C = window.App.Creator;
        (window.App.Data.createdQuestions || []).forEach(q => { if (this.isOne(q)) q.panels = q.panels.map(p => (this.ownPts(p) ? { ...p, pts: '' } : p)); });
        if (list && !this.sayQ) { list.querySelectorAll('.pb-pts').forEach(el => { el.value = ''; }); this.renderNumGrid(list); }
        try { C.applyDesignToPreview && C.applyDesignToPreview(); } catch (e) { /* noop */ }
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },

    // マスの順位（0から）。「3位」の札の付いたマスは、動かしても3位
    rankAt: function (p, i) { const m = /^([1-9]\d*)位$/.exec((p && p.label) || ''); return m ? Number(m[1]) - 1 : i; },

    // 1対1 ⇄ 1対多（今の中身は引き継ぐ。問題文は行に持っておく）
    setForm: function (C, want) {
        const now = this.formNow();
        if (want === now) return;
        const cur = C._readFormDataForPreview();
        // 1対多の時は、はさんで裏返すを外して始める（ルールで付け直せる）。戻したら元どおり
        const conf = window.App.Data.currentConfig || {};
        if (want === 'many' && conf.panelFlip) { conf.panelFlip = null; this._sayFlip = true; } else if (now === 'many' && this._sayFlip) { conf.panelFlip = true; this._sayFlip = false; }
        if (want === 'one') this.write = false;
        const ty = want === 'many' && this.write ? 'multi_written' : 'multi_oral';
        C.renderForm(ty, { ...cur, type: ty, panel: true, panelQ: want === 'one' ? true : null, panelSay: want === 'many' ? true : null, panelFront: want === 'one' ? this.frontNow() : null });
        try { C.renderRulesSection && C.renderRulesSection(); } catch (e) { /* noop */ }
        try { window.App.PlayStyle && window.App.PlayStyle.updateChip(); } catch (e) { /* noop */ }
    },

    // マス目／ジャンル×点を切り替える（中身の形が違う）
    setStyle: function (C, to) {
        const c = window.App.Data.currentConfig || (window.App.Data.currentConfig = {});
        // ビンゴ・オセロは最初はどちらもなし、取ったマスは最初から答え（前は陣取りを選ぶと はさみ・枚数・「済」が入っていた。2026-12-26 持ち主が案を選んだ）
        delete c.panelScore; delete c.panelFlip; delete c.panelOpen;
        if (to === 'board') this.startBoardSet(C);
        else this.startNumberSet(C);
        try { C.renderRulesSection && C.renderRulesSection(); } catch (e) { /* noop */ }
        try { C.renderList && C.renderList(); } catch (e) { /* noop */ }
        try { window.App.PlayStyle && window.App.PlayStyle.updateChip(); } catch (e) { /* noop */ }
    },

    // 多答の形式「通常／ランキング」— どれか1つなので、チェックではなく1つの切り替えで選ぶ（パネル指名はパネルへ移した）
    renderModeSwitch: function (C, rk, isRanking) {
        const outside = document.getElementById('creator-outside-opts');
        const rkLabel = rk.closest('label');
        if (!outside || !rkLabel) return;
        rkLabel.classList.add('ctl-hidden'); // 状態はこのチェックが持ったまま、見せるのは切り替えだけ
        const cur = isRanking ? 'ranking' : 'normal';
        // 描き直しのたびに作るので、前の切り替え（スマホでは問題文の下に移してある）は消す
        document.querySelectorAll('#multi-mode-seg').forEach(el => el.remove());
        const seg = document.createElement('div');
        seg.className = 'seg-ctl';
        seg.id = 'multi-mode-seg';
        seg.setAttribute('role', 'radiogroup');
        seg.innerHTML = [['normal', '通常'], ['ranking', 'ランキング']].map(([v, t]) =>
            `<button type="button" role="radio" aria-checked="${v === cur}" data-mode="${v}" class="${v === cur ? 'on' : ''}">${t}</button>`).join('');
        outside.insertBefore(seg, rkLabel);
        const setRanking = (on) => {
            const r = document.getElementById('multi-ranking-mode-chk');
            if (!r || r.checked === on) return;
            r.checked = on;
            r.dispatchEvent(new Event('change'));
        };
        seg.querySelectorAll('button').forEach(b => {
            b.onclick = () => {
                const to = b.dataset.mode;
                if (to === cur) return;
                if (cur === 'ranking') setRanking(false);
                if (to === 'ranking') setRanking(true);
            };
        });
    },

    // パネル指名モードのオン／オフ（今の答えは引き継ぐ）
    setPanel: function (C, on) {
        const cur = C._readFormDataForPreview();
        this.active = on;
        if (on) {
            // 今の答えをそのままパネルの答えに（パネル指名は口頭で答える）
            const panels = (cur.panels && cur.panels.length) ? cur.panels
                : (cur.c || []).filter(Boolean).map(a => ({ label: '', answer: a, pts: '' }));
            C.renderForm('multi_oral', { ...cur, type: 'multi_oral', panel: true, panels });
        } else {
            const answers = (cur.panels || []).map(p => p.answer).filter(Boolean);
            const sub = document.getElementById('creator-opt-subtype')?.value;
            C.renderForm(/^multi_/.test(sub || '') ? sub : 'multi_oral', { ...cur, panel: false, c: answers, correct: answers });
        }
    },

    renderEditor: function (C, data) {
        const container = document.getElementById('creator-form-container');
        if (!container) return;
        // 1対多（前の「答えを開ける」）: パネルは選ばず、言った答えのマスが開く（2026-12-22 持ち主の希望 — 場所も問題の一部）
        this.sayQ = !!(data && data.panelSay) && !(data && data.panelQ);
        this.rank = this.sayQ && window.App.RuleEngine.isRanking(data); // ランキングの盤（書き直しても順位の点のまま）
        this.write = this.sayQ && /_written$/.test((data && data.type) || '');
        // 1対1 はいつも A・問題文・正解の3つ（2026-12-29 持ち主）
        this.panelQ = !this.sayQ;
        let panels = (data && Array.isArray(data.panels) && data.panels.length) ? data.panels
            : (data && Array.isArray(data.c) && data.c.filter(Boolean).length) ? data.c.filter(Boolean).map(a => ({ label: '', answer: a, pts: '' }))
            : null;
        // 盤の形とマス数。新しい盤は FIRST から、開いた盤はその問題の形（縦×横を決めた前の盤は、空きのマスも行にする）
        if (panels) this._shape = this.shapeOf(data);
        else { const f = this.firstBoard(); this._shape = f.shape; panels = Array.from({ length: f.n }, () => this.empty()); }
        const min = (this._shape && this._shape.min) || 0;
        if (panels.length < min) panels = panels.concat(Array.from({ length: min - panels.length }, () => this.empty()));
        if (!this.sayQ) {
            // 表に出すもの。前のセット: 問題が表（表の字＝問題）は「問題文」、ヒントが表は「A」。保存してあるデータは書き換えず、ここで新しい形に読み替える
            const legacyQ = data && data.panel && !data.panelFront && !data.panelQ && Array.isArray(data.panels) && data.panels.length;
            this.front = data && data.panelFront ? data.panelFront : legacyQ ? 'q' : (this.front && C.editingIndex === null ? this.front : 'a');
            if (legacyQ) panels = this.modern(data).panels;
        }
        container.innerHTML = '';
        container.style.overflowY = 'auto';
        document.getElementById('creator-view')?.classList.toggle('pb-nohead', !this.sayQ && this.frontNow() !== 'a');
        const list = document.createElement('div');
        list.id = 'pb-list';
        // 問題付きは1枚の欄が多いので1列に
        list.className = this.panelQ ? 'pb-qmode' : '';
        list.style.cssText = 'display:grid; grid-template-columns:1fr; gap:4px 8px; width:100%; align-content:start;';
        // 番号のマスを並べた盤面 — マスを押して、そのパネルだけを下で書く（陣取りの書き方と同じ）
        const grid = document.createElement('div');
        grid.className = 'pbg-grid pbg-num';
        // マスの数（縦×横）— 盤面のすぐ上で決める（2026-12-15 持ち主の指示。5×5 だけでなく 5行×2列 なども）
        container.appendChild(this.sizeRow(list));
        container.appendChild(grid);
        container.appendChild(list);
        panels.forEach(p => this.addRow(list, p));
        this.placeholders(list);
        this._nSel = 0;
        this.renderNumGrid(list);
        this.watchRows(list, () => this.renderNumGrid(list));
        list.addEventListener('input', () => this.renderNumGrid(list));
        grid.addEventListener('click', () => { if (window.App.Design) window.App.Design.selectObject('choices'); });
        setTimeout(() => this.fitBoardBox(true), 0);
        // パネルをタップしたら、見た目の設定は「パネル」を対象にする
        list.addEventListener('click', () => { if (window.App.Design) window.App.Design.selectObject('choices'); });

        const outside = document.getElementById('creator-outside-opts');
        const mk = (html) => { const d = document.createElement('span'); d.innerHTML = html; return d.firstElementChild; };
        this.seedRules(data);
        const paste = mk('<button type="button" id="pb-paste-btn" class="mp-add mp-off">まとめて貼り付け</button>');
        // 「＋ パネルを追加」はやめた — 2つ並んでいた（2026-12-19）。足すのは縦×横の右の「マス」
        // 書き方の補足（点が空欄ならルールの配点 など）はやめた — 説明の文を置かない（2026-12-24 確認 30）
        // パネルの配置（行数×列数）は盤面の上の「縦×横」で決める（sizeRow）
        if (outside) { [paste].filter(Boolean).forEach(el => outside.appendChild(el)); outside.classList.remove('hidden'); }
        paste.onclick = () => this.openPaste(list);
    },
    empty: function () { return { label: '', answer: '', pts: '' }; },
    written: function (row) {
        return ['.pb-label', '.pb-answer', '.pb-pq'].some(s => ((row.querySelector(s) || {}).value || '').trim()) || !!(row._img || row._fimg);
    },
    // 縦・横・マス（2026-12-31 持ち主）。どれも今見えている盤の数で、どれを変えても残りがそろう
    sizeRow: function (list) {
        const row = document.createElement('div');
        row.className = 'pbg-size';
        row.innerHTML = window.App.ItemGrid.sizeHtml('pbg', 100);
        const on = (id, fn, live) => {
            const el = row.querySelector(id);
            let t = 0;
            el.onfocus = () => { row._from = this.boardShape(list.querySelectorAll('.pb-row').length); }; // 「10」と打つ途中の「1」で、もう片方が変わったままにならないように
            el.onblur = () => { row._from = null; this.syncSize(list); };
            el.onchange = async () => { clearTimeout(t); const v = parseInt(el.value); if (v > 0) await fn(v); row._from = null; this.syncSize(list); };
            // 打ったらすぐ盤に出す（前は欄から抜けるまで変わらなかった 2026-12-24 確認 23）。マス数は減らすと消えるので、打ち終わってから
            if (live) el.oninput = () => { clearTimeout(t); t = setTimeout(() => { const v = parseInt(el.value); if (v > 0) fn(v); }, 250); };
        };
        on('#pbg-rows', (v) => this.reshape(list, 'rows', Math.min(10, v), row._from), true);
        on('#pbg-cols', (v) => this.reshape(list, 'cols', Math.min(10, v), row._from), true);
        on('#pbg-n', (v) => this.recount(list, Math.min(100, v)));
        return row;
    },
    // 縦か横を変える: マス数は 縦×横。書いたマスは消さず、入りきらない時はもう片方を増やす
    reshape: function (list, which, v, from) {
        const rows = [...list.querySelectorAll('.pb-row')], num = (k) => parseInt((list.parentNode.querySelector(`#pbg-${k}`) || {}).value) || 1;
        const now = from || { rows: num('rows'), cols: num('cols') }; // もう片方は、今見えている数字のまま
        const need = rows.reduce((n, r, i) => (this.written(r) ? i + 1 : n), 0);
        let r = which === 'rows' ? v : now.rows, c = which === 'cols' ? v : now.cols;
        const over = r * c < need;
        if (over && which === 'rows') c = Math.min(10, Math.ceil(need / r));
        this._shape = { c, set: true };
        this.setCount(list, over ? need : r * c);
    },
    // マス数だけを変える: 列はそのまま、行が増減する。書いたマスが消える時は確かめる
    recount: async function (list, v) {
        const gone = [...list.querySelectorAll('.pb-row')].slice(v).map((r, i) => (this.written(r) ? v + i + 1 : 0)).filter(Boolean);
        if (gone.length && !(await window.App.Dialog.confirm(`${gone.length > 1 ? `${gone[0]}〜${gone[gone.length - 1]}` : gone[0]}番の中身も消しますか？`, { ok: '消す', danger: true }))) return;
        this.setCount(list, v);
    },
    setCount: function (list, n) {
        const rows = [...list.querySelectorAll('.pb-row')];
        rows.slice(n).forEach(r => r.remove());
        for (let k = rows.length; k < n; k++) this.addRow(list, this.empty());
        this.renumber(list);
        this.renderNumGrid(list);
        try { window.App.Creator.applyDesignToPreview && window.App.Creator.applyDesignToPreview(); } catch (e) { /* noop */ }
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
    // 縦・横・マス数の数字を、今の盤に合わせる（盤を描くたび）。打っている途中の欄は、打ち終わるまで触らない
    syncSize: function (list) {
        const box = list.parentNode && list.parentNode.querySelector('.pbg-size');
        if (!box) return;
        const n = list.querySelectorAll('.pb-row').length, s = this.boardShape(n);
        [['#pbg-rows', s.rows], ['#pbg-cols', s.cols], ['#pbg-n', n]].forEach(([k, v]) => { const el = box.querySelector(k); if (el && !(box._from && el === document.activeElement)) el.value = v; });
    },
    // ルールの「はさみ」を付けた・外した時: 縦×横を決めていない盤は 5×5、外すと最初の形に戻す（書いたマスは消さない）
    flipBoard: function (on) {
        const list = document.getElementById('pb-list');
        if (!list || this.board || (this._shape && this._shape.set)) return;
        const F = this.FIRST, need = [...list.querySelectorAll('.pb-row')].reduce((n, r, i) => (this.written(r) ? i + 1 : n), 0);
        this._shape = { c: F.cols };
        this.setCount(list, Math.max(need, on ? 25 : F.cols * F.rows));
    },
    // 盤面のマスを長押し（PCは押したまま）して別のマスへ動かすと、中身を入れ替える（2026-12-18 持ち主の指示: 問題の位置を変えるのが面倒）。
    //   grid の中の .pbg-cell[data-k or data-i] が対象。onSwap(from, to) に、押したマスと離したマスの要素を渡す
    cellDrag: function (grid, onSwap) {
        if (!grid) return;
        grid._onSwap = onSwap; // 盤面は描き直すたびに中身が変わるので、最新の入れ替え方を使う
        if (grid._cellDrag) return;
        grid._cellDrag = true;
        const SEL = '.pbg-cell[data-k], .pbg-cell[data-i]';
        let st = null;
        const at = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest ? e.closest(SEL) : null; };
        const clear = () => {
            if (!st) return;
            clearTimeout(st.timer);
            st.ghost?.remove();
            st.src.classList.remove('pbg-drag-src');
            grid.querySelectorAll('.pbg-drag-over').forEach(e => e.classList.remove('pbg-drag-over'));
            document.removeEventListener('touchmove', block, { passive: false });
            st = null;
        };
        const block = (e) => { if (st && st.on) e.preventDefault(); };
        const begin = () => {
            st.on = true;
            st.src.classList.add('pbg-drag-src');
            const r = st.src.getBoundingClientRect();
            const g = st.src.cloneNode(true);
            g.className = 'pbg-cell pbg-drag-ghost';
            g.style.cssText = `position:fixed; left:${r.left}px; top:${r.top}px; width:${r.width}px; height:${r.height}px; pointer-events:none; z-index:9999;`;
            document.body.appendChild(g);
            st.ghost = g; st.dx = st.x - r.left; st.dy = st.y - r.top;
            if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* noop */ }
        };
        const move = (x, y) => {
            if (!st) return;
            if (!st.on) {
                // 長押しの前に指が動いたら、ふつうのスクロール
                if (Math.hypot(x - st.x, y - st.y) > 8) { if (st.touch) clear(); else begin(); }
                if (!st || !st.on) return;
            }
            st.ghost.style.left = `${x - st.dx}px`; st.ghost.style.top = `${y - st.dy}px`;
            // 半分ずつめくる盤: 端まで持っていくと、もう片方の側へ
            if (grid.matches('.is-half') && Date.now() > (st.turn || 0)) {
                const r = grid.getBoundingClientRect(), to = x > r.right - 20 ? 1 : x < r.left + 20 ? -1 : 0;
                if (to) { st.turn = Date.now() + 700; grid.scrollBy({ left: to * grid.clientWidth, behavior: 'smooth' }); }
            }
            const over = at(x, y);
            grid.querySelectorAll('.pbg-drag-over').forEach(e => { if (e !== over) e.classList.remove('pbg-drag-over'); });
            if (over && over !== st.src && grid.contains(over)) over.classList.add('pbg-drag-over');
        };
        const end = (x, y) => {
            if (!st) return;
            const on = st.on, src = st.src;
            const dst = on ? at(x, y) : null;
            clear();
            if (!on) return;
            // 入れ替えた後の click（マスを選ぶ）は1回だけ止める
            const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
            grid.addEventListener('click', eat, { capture: true, once: true });
            setTimeout(() => grid.removeEventListener('click', eat, { capture: true }), 400); // click が来ない時は、次のタップを止めない
            if (dst && dst !== src && grid.contains(dst)) grid._onSwap(src, dst);
        };
        const start = (e, x, y, touch) => {
            const c = e.target.closest && e.target.closest(SEL);
            if (!c || e.target.closest('input, textarea')) return;
            clear();
            st = { src: c, x, y, touch, on: false };
            if (touch) {
                document.addEventListener('touchmove', block, { passive: false });
                st.timer = setTimeout(() => { if (st && !st.on) begin(); }, 350);
            }
        };
        let lastTouch = 0;
        grid.addEventListener('touchstart', (e) => { lastTouch = Date.now(); const t = e.touches[0]; if (e.touches.length === 1) start(e, t.clientX, t.clientY, true); }, { passive: true });
        grid.addEventListener('touchmove', (e) => { const t = e.touches[0]; move(t.clientX, t.clientY); }, { passive: true });
        grid.addEventListener('touchend', (e) => { const t = e.changedTouches[0]; end(t.clientX, t.clientY); });
        grid.addEventListener('touchcancel', clear);
        grid.addEventListener('mousedown', (e) => { if (e.button === 0 && Date.now() - lastTouch > 800) start(e, e.clientX, e.clientY, false); }); // タップの後に来るまねのマウスは無視
        document.addEventListener('mousemove', (e) => { if (st && !st.touch) move(e.clientX, e.clientY); });
        document.addEventListener('mouseup', (e) => { if (st && !st.touch) end(e.clientX, e.clientY); });
        grid.addEventListener('contextmenu', (e) => { if (st) e.preventDefault(); });
    },
    // 2つの欄の中身（文字・画像）を入れ替える
    swapFields: function (a, b, sels) {
        sels.forEach(s => {
            const x = a.querySelector(s), y = b.querySelector(s);
            if (!x || !y) return;
            const t = x.value; x.value = y.value; y.value = t;
            [x, y].forEach(el => el.dispatchEvent(new Event('input', { bubbles: true })));
        });
        const ti = a._img; a._img = b._img; b._img = ti;
        const tf = a._fimg; a._fimg = b._fimg; b._fimg = tf; [a, b].forEach(r => this.paintFimg(r));
        const tp = a.dataset.pq; a.dataset.pq = b.dataset.pq || ''; b.dataset.pq = tp || '';
        if (window.App.ItemImage) [a, b].forEach(r => { try { window.App.ItemImage.decorateRow(r); } catch (e) { /* noop */ } });
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
    // スマホ: マスを押したら、下の書く欄が見える所まで送る（押しても書く欄が画面の下の外にあり、気づけなかった 2026-12-22 持ち主の報告）
    showEditor: function (list) {
        if (!document.querySelector('#creator-view.cm-on')) return;
        const row = list.querySelector('.pb-row.pbg-sel') || [...list.querySelectorAll('.pb-row')][this._nSel || 0];
        if (!row) return;
        requestAnimationFrame(() => {
            const r = row.getBoundingClientRect();
            const bar = document.getElementById('cm-edit-bar') || document.querySelector('.cm-save-bar');
            const bottom = bar && bar.getBoundingClientRect().top > 0 ? bar.getBoundingClientRect().top : window.innerHeight;
            if (r.top >= 0 && r.bottom <= bottom - 8) return; // もう見えている
            row.style.scrollMarginBottom = `${Math.max(16, window.innerHeight - bottom + 16)}px`;
            row.scrollIntoView({ block: 'end', behavior: 'smooth' });
            row.classList.remove('pb-flash'); void row.offsetWidth; row.classList.add('pb-flash');
        });
    },
    renderNumGrid: function (list) {
        const grid = list.parentNode && list.parentNode.querySelector('.pbg-num');
        if (!grid) return;
        const rows = [...list.querySelectorAll('.pb-row')];
        const n = rows.length;
        this._nSel = Math.max(0, Math.min(this._nSel || 0, n - 1));
        const phone = !!document.querySelector('#creator-view.cm-on');
        const cols = this.boardShape(n).cols; // モニターと同じ列（マスは書く行と同じ数）
        // スマホはマスを横いっぱいに（2026-12-19 持ち主。前は 5行×2列 などで 72px までにして、左右が空いていた）。
        //   列が少ない時は正方形だと縦に長くなりすぎるので、高さはそろえる（pbg-wide）
        // PC は横長の低いマス（正方形だと盤面だけで枠が埋まり、下の書く行が見えなかった 2026-12-20 持ち主）
        grid.classList.toggle('pbg-wide', phone && cols < 5);
        const val = (r, c) => ((r.querySelector(c) || {}).value || '').trim();
        let html = '';
        for (let k = 0; k < n; k++) {
            const r = rows[k];
            const a = val(r, '.pb-answer'), lab = val(r, '.pb-label'), q = this.panelQ ? val(r, '.pb-pq') : '';
            const cls = (a && (this.sayQ || q || lab) ? ' has' : (a || q || lab ? ' part' : '')) + (k === this._nSel ? ' on' : '');
            // マスには表に出す字（1対1 は「表」の切り替えのとおり、1対多は A）。番号は左上に小さく — 作る画面だけの目印（2026-12-29 持ち主）
            const face = this.sayQ ? lab : ({ a: lab, q, none: '' })[this.frontNow()];
            //   スマホ: 表に何も出ないマスは、書いた正解・問題文を薄い字で（書いた字が完了のあと消えて見えない）
            const under = phone && !face ? a || q || lab : '';
            html += `<button type="button" class="pbg-cell${cls}${under ? ' under' : ''}" data-k="${k}"><b>${k + 1}</b><span>${this.esc((face || under).slice(0, 24))}</span>${this.oldTag(r)}</button>`;
        }
        grid.innerHTML = html;
        this.halfGrid(grid, cols, rows.map((r, k) => ({ c: k !== this._nSel && this.written(r) ? 'var(--qc-sub)' : '', on: k === this._nSel })));
        // 前の点は書く行にも（1つでもあれば、どの行も同じ幅を空ける）
        rows.forEach(r => { const t = r.querySelector('.pb-own'), h = this.oldTag(r); if (t && t.innerHTML !== h) t.innerHTML = h; }); // 同じなら触らない（watchRows が行の変化で描き直すので、回り続ける）
        list.classList.toggle('pb-has-old', rows.some(r => this.oldTag(r)));
        this.fitCells(grid);
        this.syncSize(list);
        // 長押しで動かす
        this.cellDrag(grid, (from, to) => {
            const a = Number(from.dataset.k), b = Number(to.dataset.k);
            const rs = [...list.querySelectorAll('.pb-row')];
            this.swapFields(rs[a], rs[b], ['.pb-label', '.pb-answer', '.pb-pts', '.pb-pq']);
            this._nSel = b;
            this.renderNumGrid(list);
        });
        this.showOnly(rows, rows[this._nSel] || null);
        grid.querySelectorAll('.pbg-cell').forEach(b => {
            b.onclick = () => {
                const k = Number(b.dataset.k);
                this._nSel = k;
                this.renderNumGrid(list);
                this.showEditor(list);
                // PC: 全部の行が並んでいるので、選んだマスの行へ
                if (!document.querySelector('#creator-view.cm-on')) {
                    const row = list.querySelector('.pb-row.pbg-sel');
                    if (row) { row.scrollIntoView({ block: 'nearest' }); row.querySelector('textarea')?.focus({ preventScroll: true }); }
                }
            };
        });
    },

    // ---------------------------------------------------------
    // パネルの作成画面 — ジャンルごとに 点・問題・答え を並べて書く
    // ---------------------------------------------------------
    refit: function () { if (this._fitRO) this.fitBoardBox(true); },
    // PC: 盤面を 16:9 の枠の中で小さくスクロールさせず、枠を下に伸ばして全部見せる
    fitBoardBox: function (on) {
        const pv = document.getElementById('creator-monitor-preview');
        if (this._fitRO) { this._fitRO.disconnect(); this._fitRO = null; }
        if (!pv) return;
        if (!on) { const f0 = document.getElementById('creator-form-container'); if (f0) f0.style.rowGap = '';
            if (pv.dataset.pbFit) { pv.style.paddingTop = '56.25%'; delete pv.dataset.pbFit; } return; }
        const fc = document.getElementById('creator-form-container');
        // 番号の盤面（25マスなど）も、枠の中で切れないように
        const board = document.getElementById('pbq-board') || document.getElementById('pb-list');
        if (!fc || !board) return;
        const fit = () => {
            if (!pv.isConnected || !board.isConnected) return;
            pv.style.paddingTop = '56.25%';
            fc.style.overflowY = 'auto';
            if (document.getElementById('creator-real-stage')) return; // 場面を見ている間は16:9のまま（下に書く欄がはみ出さない）
            // PC: 欄の間の 1% は高さに数えられず、下の行が切れて1行しか見えなかった（F2）— 盤面の時は決まった間に
            if (!document.getElementById('creator-view')?.classList.contains('cm-on')) fc.style.rowGap = '6px';
            const extra = fc.scrollHeight - fc.clientHeight;
            if (extra > 0) { pv.style.paddingTop = `${pv.offsetHeight + extra + 8}px`; pv.dataset.pbFit = '1'; pv.style.paddingTop = `${pv.offsetHeight + 40}px`; fc.style.overflowY = 'visible'; } // 盤面の下の余白の分も足し、枠の中ではスクロールさせない
        };
        fit();
        if (window.ResizeObserver) { this._fitRO = new ResizeObserver(() => fit()); this._fitRO.observe(board); const g = fc.querySelector('.pbg-num'); if (g) this._fitRO.observe(g); }
    },

    renderBoardEditor: function (C, data) {
        const container = document.getElementById('creator-form-container');
        if (!container) return;
        // 新しい盤面だけ 4ジャンル×10〜40点の空欄を用意する。保存した盤面を開き直す時は、書いたパネルだけ
        //   （前は開き直すたびに空のパネル・空のジャンルを足していて、置き換えて保存した盤面に空欄が戻り「未完成」になっていた）
        //   2026-12-14 持ち主の指示: 開き直した時も、書いていない 10〜40点の行を空欄で戻す（行は全ジャンルで点をそろえる）。空欄は保存の時にまた抜ける
        const saved = (data && Array.isArray(data.panels) && data.panels.length) ? this.alignRows(this.genresFrom(data.panels)) : null;
        const genres = saved || (data && data.boardExact ? data.boardGenres : this.padGenres((data && Array.isArray(data.boardGenres)) ? data.boardGenres : []));
        container.innerHTML = '';
        container.style.overflowY = 'auto';
        const board = document.createElement('div');
        board.id = 'pbq-board';
        container.append(this.genreSize(board), board);
        this._gTab = 0;
        this._bSel = { g: 0, i: 0 };
        genres.forEach(g => this.addGenre(board, g));
        this.showGenre(board, 0, 0);
        this.watchRows(board, () => this.renderGenreTabs(board));
        board.addEventListener('click', () => { if (window.App.Design) window.App.Design.selectObject('choices'); });
        // タブの名前・書いた数を、打つたびに合わせる
        board.addEventListener('input', () => this.renderGenreTabs(board));
        setTimeout(() => this.fitBoardBox(true), 0);
        // 点数の欄を空のまま離れたら、元の点に戻す（消えたままにならないように）
        board.addEventListener('focusin', (e) => { if (e.target.classList && e.target.classList.contains('pbq-pts')) e.target.dataset.prev = e.target.value; });
        board.addEventListener('focusout', (e) => { const t = e.target; if (t.classList && t.classList.contains('pbq-pts') && t.value === '' && t.dataset.prev) t.value = t.dataset.prev; });

        const outside = document.getElementById('creator-outside-opts');
        const mk = (html) => { const d = document.createElement('span'); d.innerHTML = html; return d.firstElementChild; };
        this.seedRules(data);
        const paste = mk('<button type="button" id="pb-paste-btn" class="mp-add mp-off">まとめて貼り付け</button>');
        if (outside) { [paste].forEach(el => outside.appendChild(el)); outside.classList.remove('hidden'); }
        paste.onclick = () => this.openBoardPaste(board);
    },

    // 保存すると空欄の行・ジャンルは抜けるので、開き直した時は最初の形（4ジャンル × 4問）まで空欄の枠を足して戻す
    //   （あとで書き足す時に、いちいち「＋ 問題を追加」しなくていいように。空欄のままなら保存の時にまた抜ける）
    padGenres: function (genres) {
        const DEF = [10, 20, 30, 40];
        const out = (genres || []).map(g => {
            const items = (g.items || []).slice();
            const used = new Set(items.map(it => Number(it.pts)));
            let next = DEF.find(p => !used.has(p));
            while (items.length < DEF.length) {
                const pts = next !== undefined ? next : (Math.max(0, ...items.map(it => Number(it.pts) || 0)) + 10);
                items.push({ pts, pq: '', answer: '' });
                used.add(pts);
                next = DEF.find(p => !used.has(p));
            }
            items.sort((x, y) => (Number(x.pts) || 0) - (Number(y.pts) || 0));
            return Object.assign({}, g, { items });
        });
        while (out.length < 4) out.push({ name: '', items: DEF.map(pts => ({ pts, pq: '', answer: '' })) });
        return out;
    },

    // 行（点）を全ジャンルでそろえる — 10〜40点と書いた点のどれにも1行ずつ、点の小さい順。書いていない所は空欄
    alignRows: function (genres) {
        const num = (v) => (v === '' || v === null || v === undefined || isNaN(Number(v))) ? null : Number(v);
        const all = new Set([10, 20, 30, 40]);
        genres.forEach(g => g.items.forEach(it => { const n = num(it.pts); if (n !== null) all.add(n); }));
        const rows = [...all].sort((a, b) => a - b);
        return genres.map(g => {
            const left = g.items.slice();
            const items = [];
            rows.forEach(pt => {
                const k = left.findIndex(it => num(it.pts) === pt);
                items.push(k >= 0 ? left.splice(k, 1)[0] : { pts: pt, pq: '', answer: '' });
            });
            // 同じ点が2つある・点が空欄の問題は、消さずに後ろへ
            return Object.assign({}, g, { items: items.concat(left) });
        });
    },
    // 行を点の小さい順に並べ直す（全ジャンルで同じ並びに。点が空欄の行は後ろ）。選んでいるマスはついていく
    sortRows: function (board) {
        const rp = this.boardRowPts(board).map(v => (v === '' || isNaN(Number(v))) ? Infinity : Number(v));
        const order = rp.map((v, j) => j).sort((a, b) => (rp[a] - rp[b]) || (a - b));
        if (order.every((j, k) => j === k)) return;
        board.querySelectorAll('.pbq-genre .pbq-items').forEach(items => {
            const rows = [...items.querySelectorAll(':scope > .pbq-item')];
            order.forEach(j => { if (rows[j]) items.appendChild(rows[j]); });
            rows.slice(order.length).forEach(r => items.appendChild(r));
        });
        if (this._bSel) this._bSel.i = Math.max(0, order.indexOf(this._bSel.i));
    },
    // 保存済みのパネルを、ジャンルごとのまとまりに戻す（並びは書いた順）
    genresFrom: function (panels) {
        const out = [];
        const at = {};
        panels.forEach(p => {
            const name = String(p.label || '');
            if (!(name in at)) { at[name] = out.length; out.push({ name, items: [] }); }
            out[at[name]].items.push({ pts: p.pts, pq: p.pq || '', answer: p.answer || '', img: p.img || null });
        });
        // 何も無ければ 4ジャンル × 10〜40点 から
        return out.length ? out : Array.from({ length: 4 }, () => ({ name: '', items: [10, 20, 30, 40].map(pts => ({ pts, pq: '', answer: '' })) }));
    },

    addGenre: function (board, g) {
        const e = (v) => this.esc(v);
        const sec = document.createElement('div');
        sec.className = 'pbq-genre';
        sec.innerHTML = `
            <div class="pbq-ghead">
                <span class="pbq-chip"></span>
                <input type="text" class="pbq-gname" value="${e(g.name)}">
                <button type="button" class="pbq-gdel" title="このジャンルを消す">×</button>
            </div>
            <div class="pbq-items"></div>`;
        const items = sec.querySelector('.pbq-items');
        (g.items || []).forEach(it => this.addBoardItem(items, it));
        sec.querySelector('.pbq-gdel').onclick = async () => {
            if (board.querySelectorAll('.pbq-genre').length <= 1) { window.App.Ui.showToast('ジャンルは1つ以上必要です'); return; }
            const filled = [...sec.querySelectorAll('input')].some(x => x.value.trim() && !x.classList.contains('pbq-pts'));
            if (filled && !(await window.App.Dialog.confirm('このジャンルと、その問題を消しますか？', { ok: '消す', danger: true }))) return;
            const idx = [...board.querySelectorAll('.pbq-genre')].indexOf(sec);
            sec.remove();
            if (this._gTab >= idx && this._gTab > 0) this._gTab--;
            this.renumberGenres(board);
        };
        board.appendChild(sec);
        this.renumberGenres(board);
        return sec;
    },
    renumberGenres: function (board) {
        board.querySelectorAll('.pbq-genre').forEach((sec, i) => {
            sec.querySelector('.pbq-chip').style.background = this.CAT_COLORS[i % this.CAT_COLORS.length];
            sec.querySelector('.pbq-gname').placeholder = `ジャンル${i + 1}`;
        });
        this.showGenre(board, this._gTab || 0);
    },
    // 行ごとの点（行 j の点 = その行にマスがある最初のジャンルの点）
    boardRowPts: function (board) {
        const out = [];
        board.querySelectorAll('.pbq-genre').forEach(sec => {
            sec.querySelectorAll('.pbq-item').forEach((it, j) => {
                if (out[j] === undefined || out[j] === '') out[j] = ((it.querySelector('.pbq-pts') || {}).value || '').trim();
            });
        });
        return out;
    },
    // 行と列の呼び名（2027-01-02 持ち主「縦を得点レベル、横をジャンル数にして欲しいな」）。スマホもPCもここから
    GENRE_SIZE: { rows: '得点レベル', cols: 'ジャンル数' },
    // 盤の上の数（ほかの盤の「縦・横」と同じ部品 — 2027-01-01 持ち主。前は表の端の「＋」）。縦＝点の行、横＝ジャンル
    genreSize: function (board) {
        const row = document.createElement('div'), G = window.App.ItemGrid;
        row.className = 'pbg-size';
        row.innerHTML = G.sizeHtml('pbg', 0, '', this.GENRE_SIZE);
        ['rows', 'cols'].forEach(k => {
            const el = row.querySelector(`#pbg-${k}`);
            el.onchange = async () => { const v = Math.min(10, parseInt(el.value) || 0); if (v > 0) await this.resizeBoard(board, k, v); this.renderGenreTabs(board); };
        });
        return row;
    },
    // 後ろから増やす・減らす。書いた問題が消える時は確かめる
    resizeBoard: async function (board, which, v) {
        const secs = [...board.querySelectorAll('.pbq-genre')], items = (s) => [...s.querySelectorAll('.pbq-item')], rp = this.boardRowPts(board);
        const wrote = (r) => ['.pbq-q', '.pbq-a'].some(q => ((r.querySelector(q) || {}).value || '').trim()) || !!r._img;
        const gone = which === 'cols' ? secs.slice(v) : secs.flatMap(s => items(s).slice(v));
        if (gone.some(g => which === 'cols' ? items(g).some(wrote) || g.querySelector('.pbq-gname').value.trim() : wrote(g))) {
            const what = which === 'cols' ? `${v + 1}つ目から後のジャンル` : `${rp[v] || v + 1}点から下`;
            if (!(await window.App.Dialog.confirm(`${what}の中身も消しますか？`, { ok: '消す', danger: true }))) return;
        }
        gone.forEach(g => g.remove());
        if (which === 'cols') for (let k = secs.length; k < v; k++) this.addGenre(board, { name: '', items: (rp.length ? rp : [10, 20, 30, 40]).map(pts => ({ pts, pq: '', answer: '' })) }); // 新しいジャンルは今の行の点で
        else for (let n = rp.length; n < v; n++) {
            // 点は前の行＋前の行との差。1行だけなら＋10
            const nums = this.boardRowPts(board).map(Number).filter(x => !isNaN(x)), last = nums.length ? nums[nums.length - 1] : 0;
            const pts = last + (nums.length > 1 ? (last - nums[nums.length - 2]) || 10 : 10);
            secs.forEach(s => { const box = s.querySelector('.pbq-items'); while (items(s).length < n) this.addBoardItem(box, { pts: '', pq: '', answer: '' }); this.addBoardItem(box, { pts, pq: '', answer: '' }); });
        }
        this.renumberGenres(board);
        try { window.App.Creator.applyDesignToPreview(); } catch (e) { /* noop */ }
        if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
    },
    // ジャンルの名前を書く: スマホは盤の上で（panel_cell.js）、PCは盤の下の欄で
    editGenre: function (sec) {
        const CS = window.App.CreatorScript;
        if (CS && CS.gameOn && CS.gameOn()) window.App.PanelCell.open(sec); else sec.querySelector('.pbq-gname').focus();
    },
    // 盤面のマスを押して、そのパネルだけを下で書く（陣取りの書き方と同じ。前はジャンルごとに全部の欄を並べていた）
    showGenre: function (board, i, item) {
        const secs = [...board.querySelectorAll('.pbq-genre')];
        if (!secs.length) return;
        const g = Math.max(0, Math.min(i, secs.length - 1));
        const keep = this._bSel && this._bSel.g === g ? this._bSel.i : 0;
        this._bSel = { g, i: item !== undefined ? item : keep };
        this._gTab = g;
        this.renderGenreTabs(board);
    },
    // 選んだ1つだけを出す（ほかの行は隠したまま値を持つので、読み取り・貼り付け・保存は前のまま）
    showOnly: function (rows, sel) {
        // PC は全部のパネルの書く行を並べ、選んだマスの行に印（前は1マスずつしか書けなかった 2026-12-24 確認 23）。スマホは今のまま
        if (!document.querySelector('#creator-view.cm-on') && rows.length && rows[0].closest('#pb-list')) {
            rows.forEach(r => {
                if (r.dataset.d0 === undefined) r.dataset.d0 = r.style.display || '';
                r.style.removeProperty('display'); if (r.dataset.d0) r.style.display = r.dataset.d0;
                r.classList.toggle('pbg-sel', r === sel);
            });
            return;
        }
        // スマホでマスの上に書く時（panel_cell.js）は、下の欄は出さない（2026-12-25 持ち主）
        const CS = window.App.CreatorScript;
        const popping = !!(CS && CS.gameOn && CS.gameOn());
        rows.forEach(r => {
            if (r.dataset.d0 === undefined) r.dataset.d0 = r.style.display || '';
            if (r === sel && popping) { r.style.setProperty('display', 'none', 'important'); r.classList.add('pbg-sel'); return; }
            if (r === sel) { r.style.removeProperty('display'); if (r.dataset.d0) r.style.display = r.dataset.d0; r.classList.add('pbg-sel'); return; }
            r.style.setProperty('display', 'none', 'important');
            r.classList.remove('pbg-sel');
        });
    },
    watchRows: function (root, render) {
        if (root._pbgMO) root._pbgMO.disconnect();
        let queued = false;
        root._pbgMO = new MutationObserver(ms => {
            if (ms.every(m => m.target.closest && m.target.closest('.pbg-grid'))) return;
            if (queued) return;
            queued = true;
            requestAnimationFrame(() => { queued = false; if (root.isConnected) render(); });
        });
        root._pbgMO.observe(root, { childList: true, subtree: true });
    },
    renderGenreTabs: function (board) {
        let grid = board.querySelector(':scope > .pbg-grid');
        if (!grid) { grid = document.createElement('div'); grid.className = 'pbg-grid pbg-board'; board.prepend(grid); }
        const secs = [...board.querySelectorAll('.pbq-genre')];
        if (!secs.length) { grid.innerHTML = ''; return; }
        const sel = this._bSel || { g: 0, i: 0 };
        sel.g = Math.max(0, Math.min(sel.g, secs.length - 1));
        const selRows = [...secs[sel.g].querySelectorAll('.pbq-item')];
        sel.i = Math.max(0, Math.min(sel.i, selRows.length - 1));
        this._bSel = sel; this._gTab = sel.g;
        const val = (r, c) => ((r.querySelector(c) || {}).value || '').trim();
        // 左の列は行ごとの点（その行の全ジャンルの点をまとめて変える 2026-12-14 持ち主の指示）
        const rowPts = this.boardRowPts(board), size = board.parentNode && board.parentNode.querySelector(':scope > .pbg-size');
        if (size) { size.querySelector('#pbg-rows').value = rowPts.length; size.querySelector('#pbg-cols').value = secs.length; }
        const ptsCol = `<div class="pbg-col pbg-col-pts"><span class="pbg-head pbg-pts-head">点</span>${rowPts.map((v, j) =>
            `<label class="pbg-ptcell"><input type="number" inputmode="numeric" class="pbg-rowpts" data-j="${j}" value="${this.esc(v)}" aria-label="${j + 1}行目の点"></label>`).join('')}</div>`;
        grid.innerHTML = ptsCol + secs.map((sec, k) => {
            const name = sec.querySelector('.pbq-gname').value.trim() || String(k + 1);
            const cells = [...sec.querySelectorAll('.pbq-item')].map((r, j) => {
                const q = val(r, '.pbq-q'), a = val(r, '.pbq-a'), pt = val(r, '.pbq-pts');
                const cls = (q && a ? ' has' : (q || a ? ' part' : '')) + (k === sel.g && j === sel.i ? ' on' : '');
                // 点は左の列に出すので、行の点と違う時だけマスにも出す
                const own = pt !== String(rowPts[j] ?? '') ? `<b>${this.esc(pt || '-')}</b>` : '';
                return `<button type="button" class="pbg-cell${cls}" data-g="${k}" data-i="${j}">${own}<span>${this.esc(a.slice(0, 12))}</span></button>`;
            }).join('');
            return `<div class="pbg-col"><button type="button" class="pbg-head${k === sel.g ? ' on' : ''}" data-g="${k}"><i style="background:${this.CAT_COLORS[k % this.CAT_COLORS.length]}"></i><span>${this.esc(name)}</span></button>${cells}</div>`;
        }).join('');
        secs.forEach((sec, k) => sec.classList.toggle('pbq-on', k === sel.g));
        this.showOnly([...board.querySelectorAll('.pbq-item')], selRows[sel.i] || null);
        grid.querySelectorAll('.pbg-cell[data-i]').forEach(b => { b.onclick = (ev) => { ev.stopPropagation(); this.showGenre(board, Number(b.dataset.g), Number(b.dataset.i)); }; });
        grid.querySelectorAll('.pbg-head[data-g]').forEach(b => { b.onclick = (ev) => { ev.stopPropagation(); this.showGenre(board, Number(b.dataset.g)); this.editGenre(secs[Number(b.dataset.g)]); }; });
        // 行の点を変える → その行の全ジャンルの点を同じにする
        grid.querySelectorAll('.pbg-rowpts').forEach(inp => {
            inp.onclick = (ev) => ev.stopPropagation();
            inp.oninput = () => {
                const j = Number(inp.dataset.j);
                secs.forEach(sec => { const it = sec.querySelectorAll('.pbq-item')[j]; const f = it && it.querySelector('.pbq-pts'); if (f) f.value = inp.value; });
            };
            inp.onchange = () => { this.sortRows(board); this.renderGenreTabs(board); }; // 10点を後から足しても上に並ぶ
        });
        // 長押しで動かす — 問題文・答え・画像を入れ替える（点はマスの行のまま）
        this.cellDrag(grid, (from, to) => {
            const row = (b) => (secs[Number(b.dataset.g)]?.querySelectorAll('.pbq-item') || [])[Number(b.dataset.i)];
            const a = row(from), b = row(to);
            if (!a || !b) return;
            this.swapFields(a, b, ['.pbq-q', '.pbq-a']);
            this.showGenre(board, Number(to.dataset.g), Number(to.dataset.i));
        });
    },
    addBoardItem: function (items, it) {
        const e = (v) => this.esc(v);
        const row = document.createElement('div');
        row.className = 'pbq-item';
        row.innerHTML = `
            <input type="number" class="pbq-pts" placeholder="点" value="${e(it.pts)}">
            <textarea rows="1" class="pbq-q grow-ta" placeholder="問題文">${e(it.pq)}</textarea>
            <textarea rows="1" class="pbq-a grow-ta" placeholder="答え">${e(it.answer)}</textarea>
            <button type="button" class="pbq-del" title="削除">×</button>`;
        row.querySelector('.pbq-del').onclick = () => row.remove();
        row._img = it.img || null;
        if (window.App.ItemImage) window.App.ItemImage.decorateRow(row, row.querySelector('.pbq-del'));
        items.appendChild(row);
        return row;
    },
    // 盤面の入力 → ジャンルごとのまとまり（空欄も。名前は書いたまま）
    readGenres: function () {
        return [...document.querySelectorAll('#pbq-board .pbq-genre')].map(sec => ({
            name: (sec.querySelector('.pbq-gname')?.value || '').trim(),
            items: [...sec.querySelectorAll('.pbq-item')].map(row => {
                const raw = (row.querySelector('.pbq-pts')?.value || '').trim();
                return { pts: raw === '' ? '' : Number(raw), pq: (row.querySelector('.pbq-q')?.value || '').trim(), answer: (row.querySelector('.pbq-a')?.value || '').trim(), img: row._img || null };
            }),
        }));
    },
    // ジャンルごとのまとまり → パネルの並び（label = ジャンル名）。keepEmpty はプレビュー用に空欄も残す
    panelsOf: function (genres, keepEmpty) {
        const out = [];
        genres.forEach((g, gi) => g.items.forEach(it => {
            if (!it.pq && !it.answer && !it.img && !keepEmpty) return; // 画像だけのマスも残す
            const p = { label: g.name || `ジャンル${gi + 1}`, pts: it.pts, pq: it.pq, answer: it.answer };
            if (it.img) p.img = it.img;
            out.push(p);
        }));
        return out;
    },
    readBoard: function (keepEmpty) { return this.panelsOf(this.readGenres(), keepEmpty); },
    // 書いている盤に何か書いてあるか
    draftHas: function () { return this.active && this.readPanels(true).some(p => !window.App.QaCells.empty(p) || (!this.board && (p.label || p.fimg))); },

    // 書いている盤の空いているマスに cells を入れる（qa_cells.js）。o.clear は今の中身を消してから（まとめて貼り付けの置き換え）
    //   戻り値 { put, left }。元に戻すの帯は o.undo の字で
    putCells: function (C, cells, o = {}) {
        const QC = window.App.QaCells, D = window.App.Data, d = D.currentDesign || (D.currentDesign = {});
        const i = C.editingIndex, board = this.board;
        const read = () => ({ cur: C._readFormDataForPreview(), genres: board ? this.readGenres() : null, rows: d.gridRows, cols: d.gridCols });
        const draw = (st, sel) => {
            ['rows', 'cols'].forEach(k => { const f = k === 'rows' ? 'gridRows' : 'gridCols'; if (st[k]) d[f] = st[k]; else delete d[f]; });
            C.renderForm(st.cur.type, board ? { ...st.cur, panels: [], boardGenres: st.genres, boardExact: true } : st.cur);
            // 開いている問題は一覧の方にも入れる（保存せずに離れる時に聞けるように）
            const q = i !== null && i !== undefined ? (D.createdQuestions || [])[i] : null;
            if (q) { q.panels = this.readPanels(false); q.panelShape = this.shapeData(false); if (!board && !this.sayQ) q.panelFront = this.frontNow(); this.seal(q); }
            if (sel && board) this.showGenre(document.getElementById('pbq-board'), sel[0], sel[1]);
            else if (sel !== undefined && !board) { this._nSel = sel; this.renderNumGrid(document.getElementById('pb-list')); }
            const M = window.App.CreatorMobile;
            if (M && M.isMobile() && window.App.ItemImage) window.App.ItemImage.decorateAll();
            C.renderList();
            if (C.applyDesignToPreview) C.applyDesignToPreview();
            if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon();
        };
        const was = read(), st = { ...was };
        let r;
        if (board) {
            r = QC.fillGenres(o.clear ? [] : was.genres, cells, (this._bSel || {}).g || 0);
            st.genres = r.genres;
        } else {
            const size = this.boardSize();
            r = QC.fillList(o.clear ? [] : was.cur.panels, cells, size);
            st.cur = { ...was.cur, panels: r.panels };
            if (!size.auto && !size.own && r.rows !== size.rows) { st.rows = r.rows; st.cols = size.cols; }
        }
        draw(st, r.put[0]);
        if (o.undo && r.put.length && window.App.Dashboard) {
            const now = JSON.stringify(read());
            window.App.Dashboard._undoBar(o.undo(r.put.length, r.left), () => {
                if (C.editingIndex !== i || JSON.stringify(read()) !== now) { window.App.Ui.showToast('あとから直した盤なので、そのままにしました'); return; }
                draw(was);
            });
        }
        return { put: r.put.length, left: r.left };
    },
    // 貼り付けの窓: 追加していない文字は閉じても残し、閉じる前に入れるかどうかを聞く（host_creator.js settleBulk と同じ）
    keepPaste: function (overlay, key, unit, count, close) {
        const store = window.App.Creator._bulkDraft;
        const ta = overlay.querySelector('#pb-paste-text');
        ta.value = store[key] || '';
        ta.oninput = () => { store[key] = ta.value; };
        this._pasteKey = key;
        overlay.querySelector('#pb-paste-cancel').onclick = async () => {
            if (!ta.value.trim()) { close(); return; }
            const n = count();
            const swap = overlay.querySelector('#pb-paste-replace').checked;
            const pick = !n ? 'leave' : await window.App.Dialog.choose(`追加していないパネル ${n}${unit}`, [
                { label: swap ? `${n}${unit}に置き換える` : `${n}${unit}を追加`, value: 'put', kind: 'ok' },
                { label: '書きかけを残して閉じる', value: 'leave', kind: 'danger' },
                { value: null, kind: 'cancel' },
            ]);
            if (pick === 'put') overlay.querySelector('#pb-paste-ok').click();
            else if (pick === 'leave') { close(); window.App.Ui.showToast('書きかけを残しました'); }
        };
    },
    dropPaste: function () { delete window.App.Creator._bulkDraft[this._pasteKey]; },
    // 表計算ソフトから（1行1問: ジャンル[タブ]点[タブ]問題文[タブ]答え）
    openBoardPaste: function (board) {
        document.getElementById('pb-paste-modal')?.remove();
        const overlay = document.createElement('div');
        overlay.id = 'pb-paste-modal';
        overlay.className = 'design-modal-overlay';
        overlay.innerHTML = `
            <div class="design-modal-content">
                <h3 class="modal-title">盤面をまとめて貼り付け</h3>
                <textarea id="pb-paste-text" placeholder="文学	10	『こころ』の作者は？	夏目漱石\n科学	10	水の化学式は？	H2O" style="width:100%; height:180px; min-height:180px; padding:8px; box-sizing:border-box; font-size:var(--fs-sm); background:var(--qc-s2); color:var(--qc-text); border:none; border-radius:8px; resize:vertical;"></textarea>
                <label class="qc-sw-row" style="margin:8px 0;"><span>今の盤面を置き換え</span><input type="checkbox" class="qc-sw" id="pb-paste-replace" checked></label>
                <div class="qd-btns">
                    <button type="button" class="qd-btn qd-cancel" id="pb-paste-cancel">閉じる</button>
                    <button type="button" class="qd-btn qd-ok" id="pb-paste-ok">追加</button>
                </div>
            </div>`;
        const close = () => window.App.Sheet.hide(overlay);
        window.App.Sheet.show(overlay, () => overlay.querySelector('#pb-paste-cancel').click()); // 書きかけがあれば聞いてから
        const readRows = () => {
            return overlay.querySelector('#pb-paste-text').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
                const [name, pts, pq, answer] = l.split(/\t|,|，/).map(x => x.trim());
                return { genre: name || '', pts: pts !== undefined && pts !== '' && !isNaN(Number(pts)) ? Number(pts) : '', pq: pq || '', answer: answer || '' };
            }).filter(r => r.pq || r.answer);
        };
        this.keepPaste(overlay, 'pb-board', '問', () => readRows().length, close);
        overlay.querySelector('#pb-paste-ok').onclick = () => {
            const rows = readRows();
            if (!rows.length) { window.App.Dialog.alert('「ジャンル[タブ]点[タブ]問題文[タブ]答え」の行が見つかりませんでした'); return; }
            this.putCells(window.App.Creator, rows, { clear: overlay.querySelector('#pb-paste-replace').checked });
            window.App.Ui.showToast(`${rows.length}問を盤面に入れました`);
            this.dropPaste();
            close();
        };
    },

    // 見出しの画像のボタン: 無ければ画像の印、あれば小さな絵
    paintFimg: function (row) {
        const b = row && row.querySelector('.pb-fimg');
        if (!b) return;
        b.classList.toggle('has', !!row._fimg);
        b.innerHTML = row._fimg ? `<img src="${row._fimg}" alt="">` : (window.App.Icons ? window.App.Icons.svg('image', 16) : '画像');
    },
    pickFimg: async function (row, done) {
        const II = window.App.ItemImage;
        if (!II) return;
        const after = (url) => { row._fimg = url || null; this.paintFimg(row); if (done) done(row._fimg); if (II.changed) II.changed(); if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon(); };
        if (row._fimg) {
            const v = await window.App.Dialog.choose('', [{ value: 'swap', label: '差し替え' }, { value: 'off', label: '画像を外す', kind: 'danger' }, { value: null, kind: 'cancel' }], { list: true });
            if (v === 'off') { after(null); return; }
            if (v !== 'swap') return;
        }
        II.pick((url) => after(url));
    },

    addRow: function (list, p) {
        const e = (v) => this.esc(v);
        const row = document.createElement('div');
        row.className = 'pb-row';
        row.style.cssText = 'display:flex; align-items:var(--pb-row-al, center); gap:4px; min-width:0;';
        const inp = 'height:28px !important; min-height:0; margin:0; padding:4px 8px !important; background:var(--pb-in-bg, rgba(255,255,255,0.06)) !important; border:var(--pb-in-bd, none) !important; border-radius:8px; color:#fff; font-size:var(--fs-sm);';
        // 見出しの画像（マスの表に出す 2026-12-30 持ち主「見出しの方に入れたい時もある」）— 見出しの欄の右の小さなボタン
        const fbtn = '<button type="button" class="pb-fimg" aria-label="見出しの画像"></button>';
        row.innerHTML = `
            <span class="pb-no" style="flex:0 0 1.8em; color:var(--qc-accent); font-weight:900; font-size:0.75rem; text-align:right;"></span>
            ${this.panelQ ? `
            <span class="pb-tag pb-tag-front">見出し</span>
            <textarea rows="1" class="pb-label grow-ta" placeholder="見出し" style="flex:1; min-width:0; ${inp}">${e(p.label)}</textarea>${fbtn}
            <span class="pb-tag pb-tag-q">問題</span>
            <textarea rows="1" class="pb-pq grow-ta" placeholder="問題文" style="flex:2.4; min-width:0; ${inp}">${e(p.pq)}</textarea>
            <span class="pb-tag pb-tag-ans">正解</span>
            <textarea rows="1" class="pb-answer grow-ta" placeholder="正解" style="flex:1; min-width:0; ${inp} color:#86efac !important;">${e(p.answer)}</textarea>` : `
            <span class="pb-tag pb-tag-front">見出し</span>
            <textarea rows="1" class="pb-label grow-ta" placeholder="見出し" style="flex:1; min-width:0; ${inp}">${e(p.label)}</textarea>${fbtn}
            <span class="pb-tag pb-tag-back">正解</span>
            <textarea rows="1" class="pb-answer grow-ta" placeholder="正解" style="flex:1; min-width:0; ${inp} color:#86efac !important;">${e(p.answer)}</textarea>`}
            ${this.panelQ ? `<input type="hidden" class="pb-pts" value="${e(p.pts)}"><span class="pb-own"></span>` : `<input type="number" class="pb-pts" placeholder="点" value="${e(p.pts)}" style="flex:0 0 46px; width:46px; ${inp} text-align:right !important; color:var(--qc-accent) !important;">`}
            <button type="button" class="pb-del" title="削除" style="flex:0 0 auto; background:none; border:none; color:rgba(255,255,255,0.35); cursor:pointer; padding:0 4px;">×</button>`;
        // 問題付きをオフにしても、書いた問題は行に持っておく（オンに戻した時に消えないように）
        row.dataset.pq = p.pq || '';
        // パネルの画像（問題付きなら問題と一緒に、そうでなければ開いた時に出す）— item_image.js
        row._img = p.img || null;
        row._fimg = p.fimg || null;
        this.paintFimg(row);
        row.querySelector('.pb-fimg').onclick = (ev) => { ev.stopPropagation(); this.pickFimg(row); };
        if (window.App.ItemImage) window.App.ItemImage.decorateRow(row, row.querySelector('.pb-del'));
        row.querySelector('.pb-del').onclick = () => { row.remove(); if (!list.querySelector('.pb-row')) this.addRow(list, this.empty()); this.renumber(list); }; // 盤は1マスから
        list.appendChild(row);
        // スマホの入力画面: 行の 画像・× は「…」1つに（ほかの形式と同じ）
        if (window.App.ItemImage && window.App.ItemImage.phoneEdit()) window.App.ItemImage.moreButton(row);
        this.renumber(list);
        return row;
    },
    // スマホの作る画面の盤: マスの字は番号の下から、収まる行数だけ（半端に切れた行を出さない 2026-12-29 持ち主）
    //   マスはどれも同じ大きさなので、1つだけ測って盤に行数を書く（item_grid.js の盤も同じ）
    fitCells: function (grid) {
        if (!grid || !document.querySelector('#creator-view.cm-on')) return;
        requestAnimationFrame(() => {
            const c = grid.querySelector('.pbg-cell');
            if (!c || !c.clientHeight) return;
            const tight = c.clientWidth < 72;
            const fs = tight ? 12 : 14, top = 13 + 4; // 番号の下から（span の margin-top 13px と padding 4px）
            const n = Math.max(1, Math.floor((c.clientHeight - top - 4) / (fs * 1.25)));
            grid.classList.toggle('pbg-tight', tight);
            grid.style.setProperty('--pbg-n', String(n));
        });
    },
    // 見出しの欄の見本の字（表に出す時は「見出し」、出さない時は任意）
    placeholders: function (list) {
        const ph = this.sayQ || this.frontNow() === 'a' ? '見出し' : '見出し（任意）';
        list.querySelectorAll('.pb-row .pb-label').forEach(t => { t.placeholder = ph; });
    },
    renumber: function (list) {
        list.querySelectorAll('.pb-row .pb-no').forEach((el, i) => { el.textContent = i + 1; });
    },
    // 書く行 → パネルの並び。書いていないマスは空き（blank）として場所を残す。末尾の空きを出すかは遊ぶ時に決める（played）
    //   keepEmpty（作る画面の見本）で何も書いていない時は、空きにせず盤をそのまま見せる
    //   形の無い前のセットは今までどおり: 保存では空の行を抜き、見本では残す
    readPanels: function (keepEmpty) {
        if (this.board) return this.readBoard(keepEmpty);
        const rows = [...document.querySelectorAll('#pb-list .pb-row')];
        const val = (row, s) => ((row.querySelector(s) || {}).value || '').trim();
        const has = (row) => !!(val(row, '.pb-label') || val(row, '.pb-answer') || (this.panelQ && val(row, '.pb-pq')) || row._img || row._fimg);
        const any = rows.some(has);
        if (!any && !keepEmpty) return [];
        return rows.map(row => {
            if (!has(row) && any && this._shape) return { ...this.empty(), blank: true };
            if (!has(row) && !keepEmpty) return null;
            const raw = val(row, '.pb-pts'), pq = row.querySelector('.pb-pq') ? val(row, '.pb-pq') : (row.dataset.pq || '').trim();
            const p = { label: val(row, '.pb-label'), answer: val(row, '.pb-answer'), pts: raw === '' ? '' : Number(raw) };
            if (pq) p.pq = pq;
            if (row._img) p.img = row._img;
            if (row._fimg) p.fimg = row._fimg;
            return p;
        }).filter(Boolean);
    },
    // 表計算ソフトから（1行1枚。1対1: 見出し[タブ]問題文[タブ]正解／多答: 見出し[タブ]正解[タブ]点）
    openPaste: function (list) {
        document.getElementById('pb-paste-modal')?.remove();
        const overlay = document.createElement('div');
        overlay.id = 'pb-paste-modal';
        overlay.className = 'design-modal-overlay';
        overlay.innerHTML = `
            <div class="design-modal-content">
                <h3 class="modal-title">パネルをまとめて貼り付け</h3>
                <textarea id="pb-paste-text" placeholder="${this.panelQ ? '果物	りんごの生産量日本一の都道府県は？	青森県\n野菜	ねぎの生産量日本一の都道府県は？	埼玉県' : '青森	青森市\n岩手	盛岡市	2'}" style="width:100%; height:180px; min-height:180px; padding:8px; box-sizing:border-box; font-size:var(--fs-sm); background:var(--qc-s2); color:var(--qc-text); border:none; border-radius:8px; resize:vertical;"></textarea>
                <label class="qc-sw-row" style="margin:8px 0;"><span>今のパネルを置き換え</span><input type="checkbox" class="qc-sw" id="pb-paste-replace" checked></label>
                <div class="qd-btns">
                    <button type="button" class="qd-btn qd-cancel" id="pb-paste-cancel">閉じる</button>
                    <button type="button" class="qd-btn qd-ok" id="pb-paste-ok">追加</button>
                </div>
            </div>`;
        const close = () => window.App.Sheet.hide(overlay);
        window.App.Sheet.show(overlay, () => overlay.querySelector('#pb-paste-cancel').click()); // 書きかけがあれば聞いてから
        const readRows = () => {
            const num = (v) => v !== undefined && v !== '' && !isNaN(Number(v)) ? Number(v) : '';
            return overlay.querySelector('#pb-paste-text').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
                const parts = l.split(/\t|,|，/).map(x => x.trim());
                if (this.panelQ) return { label: parts[0] || '', pq: parts[1] || '', answer: parts[2] || '', pts: '', over: num(parts[3]) !== '' }; // 1対1の点はルールで一律（4つ目に点があっても入れない）
                if (parts.length < 2) return { label: '', answer: parts[0], pts: '' };
                const pts = parts[2] !== undefined && parts[2] !== '' && !isNaN(Number(parts[2])) ? Number(parts[2]) : '';
                return { label: parts[0], answer: parts[1], pts };
            }).filter(r => r && (r.label || r.answer || r.pq));
        };
        this.keepPaste(overlay, 'pb-list', '枚', () => readRows().length, close);
        overlay.querySelector('#pb-paste-ok').onclick = () => {
            const rows = readRows();
            if (!rows.length) { window.App.Dialog.alert(this.panelQ ? '「表[タブ]問題文[タブ]答え」の行が見つかりませんでした' : '「表の問題[タブ]答え」の行が見つかりませんでした'); return; }
            const r = this.putCells(window.App.Creator, rows, { clear: overlay.querySelector('#pb-paste-replace').checked });
            window.App.Ui.showToast(`${r.put}枚のパネルを追加しました${r.left ? `・残り${r.left}枚` : ''}${rows.some(x => x.over) ? '・点は一律' : ''}`);
            this.dropPaste();
            close();
        };
    },

    // パネルの遊び方（誤答したパネル・次のパネル・1列そろったら）はルールに移した（セット全体で1つ）。
    //   前に問題ごとに入れていたセットを開いた時は、その値をルールへ写す
    seedRules: function (data) {
        const conf = App.Data.currentConfig;
        if (!conf || !data) return;
        if (conf.panelWrong === undefined && data.panelWrong) conf.panelWrong = data.panelWrong;
        if (conf.panelPick === undefined && data.panelPick) conf.panelPick = data.panelPick;
        if (conf.panelLine === undefined && data.panelLine) conf.panelLine = parseInt(data.panelLine) || 0;
    },

    // マスの中身から決まる値（遊び方の印と、多答として読む所のための答え）を合わせる
    //   panelQ（選ぶと問題が出る）は、問題文を表に出さず、問題文を書いたマスがある時だけ（問題文が無ければ A が問題 — 前の「問題が表」と同じ遊び方）
    SEALED: ['panels', 'c', 'correct', 'panelQ', 'panelFront'],
    seal: function (q) {
        const ps = q.panels || [];
        q.panelQ = this.isBoard(q) ? true : q.panelSay ? null : (this.frontOf(q) !== 'q' && ps.some(p => p && p.pq)) || null;
        q.c = ps.map(p => (p && p.answer) || '');
        q.correct = q.c.slice();
        return q;
    },
    // 保存する問題データに入れる
    // 今の盤の形を、問題に持たせる形で
    shapeData: function (draft) {
        const sh = this.board ? null : this._shape;
        return sh ? { c: sh.c, set: sh.set || null, all: draft ? true : null } : null;
    },
    fillData: function (q, keepEmpty) {
        if (!q || !/^multi/.test(q.type || '')) return q;
        if (!this.active || !(document.getElementById('pb-list') || document.getElementById('pbq-board'))) { if (q.panel) { q.panel = null; q.panels = null; } return q; }
        return this.stamp(q, { kind: this.formKey(), panels: this.readPanels(keepEmpty), shape: this.shapeData(keepEmpty), write: this.write, rank: this.rank });
    },
    // 盤の問題にする — 書く欄（fillData）・まとめ作成（manyOf）・前の一覧の多答（asMany）は、どれもここを通る。kind … one 1対1／board ジャンル×点／many 多答
    //   rank … ランキング（マスの順位の点が使える）
    stamp: function (q, { kind, panels, shape, write, rank }) {
        q.panel = true;
        q.panels = panels;
        q.panelShape = shape || null;
        // 1対1・ジャンル×点は口で答える。1対多は答え方のとおり（手書きは multi_written）
        q.type = kind === 'many' && write ? 'multi_written' : 'multi_oral';
        // 1対1 は表に出すもの（panelFront）も持つ。遊ぶ画面は panelFront を見てマスの表を決める（startPanelBoard）
        q.panelFront = kind === 'one' ? this.frontNow() : null;
        q.rankPos = (kind === 'many' && !!rank) || null;
        Object.assign(q, this.marks(kind));
        // 盤面の上に出す題（問題文の欄）。空ならパネル
        if (kind === 'board' && !String(q.q || '').trim()) q.q = 'パネル';
        // 誤答したパネル・次のパネル・1列そろったら はルール（currentConfig）に。問題には持たせない
        q.panelWrong = null; q.panelPick = null; q.panelLine = null;
        return this.seal(q);
    },
    // まとめ作成の多答（言葉の並び → 1問の中身）。盤は1問ずつ書く時と同じ形で始め、足りなければ行が増える
    manyOf: function (answers, write, prev) {
        const f = this.firstBoard(prev), s = f.shape;
        const panels = answers.map(a => ({ ...this.empty(), answer: a }));
        while (panels.length < f.n) panels.push(this.BLANK());
        return this.stamp({}, { kind: 'many', panels, shape: { c: s.c, set: s.set || null, all: null }, write });
    },
    // まとめて編集の多答: 書き直した言葉を盤に戻す。見出し・点・画像は同じ言葉に付いたまま、マスの場所は上から順（途中の空きは空いたまま）
    putMany: function (q, answers) {
        const was = q.panels, at = was.map((p, i) => (p && !p.blank ? i : -1)).filter(i => i >= 0);
        const from = window.App.Creator.bulkFrom(at.map(i => was[i].answer), answers);
        const ranked = at.length > 0 && at.every((i, k) => was[i].label === `${k + 1}位`); // ランキングの「◯位」はマスの方に付く
        const out = was.map(() => this.BLANK());
        let next = at.length ? at[at.length - 1] + 1 : 0;
        answers.forEach((a, k) => {
            const p = { ...(from[k] >= 0 ? was[at[from[k]]] : this.empty()), answer: a };
            if (ranked) p.label = `${k + 1}位`;
            out[k < at.length ? at[k] : next++] = p;
        });
        if (!q.panelShape) while (out.length > 1 && out[out.length - 1].blank) out.pop();
        q.panels = out;
        return this.seal(q);
    },

    // ---------------------------------------------------------
    // 盤の状態（司会者の画面とプレビューが同じ物を使う — scenes.js panelScenes）
    // ---------------------------------------------------------
    newGame: function (q, conf = {}) {
        const mode = conf.mode;
        // ルールの値を先に（前に問題ごとに入れていたセットは、問題の値）
        const pWrong = conf.panelWrong || q.panelWrong, pPick = conf.panelPick || q.panelPick;
        const pLine = conf.panelLine !== undefined && conf.panelLine !== null ? conf.panelLine : q.panelLine;
        const lay = this.layout(q, conf, parseInt(pLine)); // 盤の形。空きのマスを詰めて保存していたセット（前の形）も、ここで縦×横の形になる
        const pb = {
            panels: lay.panels.map(p => ({ ...App.PanelBoard.faceOf(q, p), answer: String(p.answer || ''), pts: p.pts, blank: !!p.blank, hasImg: !!(p && p.img), fimg: (p && !p.blank && q.panelStyle !== 'board' && p.fimg) || null })),
            panelQ: !!q.panelQ,
            board: q.panelStyle === 'board',
            say: q.panelStyle !== 'board' && !!q.panelSay,
            // 1対多の手書き: 解答者が書いて送る（players/{id}/pbPick の ink → 司会が pbAnswer に）、司会はそのマスを押して〇（2026-12-29 持ち主）
            write: q.panelStyle !== 'board' && !!q.panelSay && /_written$/.test(q.type || ''),
            // 時間内は何個でも（指名）: 指名した人は時間まで答え続ける。時間が来たら減点なしで次の指名
            keep: window.App.RuleEngine.keepOn(conf, q),
            status: {},
            colors: {},
            sel: null,
            aim: null, // 答えを開ける: 解答者が開けたいマス（狙いの印。2026-12-26 案Y）
            seq: 0,
            last: null,
            finished: false,
            revealAll: false,
            wrongMode: pWrong === 'close' ? 'close' : 'keep',
            // 前に正解した人が次のパネルを選ぶ（早押し・指名で、解答者がまだいない時）
            pickWinner: pPick === 'winner' && !q.panelSay,
            // 1列そろったら +◯点（9枚なら3×3に並べる）
            lineBonus: q.panelStyle === 'board' ? 0 : (parseInt(pLine) || 0),
            lineLen: parseInt(conf.panelLineLen) || 0, // 並べる数（0 は1列ぜんぶ）
            // 番号のパネル: 正解後の表（答え／済／正解）・画像を表に・得点（パネルの点／枚数）・はさんで裏返す（前の陣取りパネル）
            openShow: q.panelStyle === 'board' || q.panelSay ? 'answer' : (['done', 'ok'].includes(conf.panelOpen) ? conf.panelOpen : 'answer'),
            imgFront: q.panelStyle !== 'board' && !!conf.panelImgFront,
            countScore: q.panelStyle !== 'board' && conf.panelScore === 'count',
            flip: q.panelStyle !== 'board' && !!conf.panelFlip,
            lineCols: lay.lineCols,
            linesDone: [],
            pts: {}, // この盤での点（モニターの下の欄。前は「パネルの点」でも取った枚数を出していた）
            chooser: null,
            theme: q.q || '',
            design: q.design || {},
        };
        // 空きのマス（陣取り）は最初から閉じた扱い（選べない・残りの枚数に数えない）
        pb.panels.forEach((p, i) => { if (p.blank) pb.status[i] = { r: 'closed' }; });
        return pb;
    },
    // 部屋へ書く中身。ans … 今の解答者、chooser … 次のマスを選ぶ人
    payload: function (pb, { i: i0, mode, ans = null, chooser = null, players = {} }) {
        const OC = this.ownColors(pb.design);
        const ownColor = (id) => (id && pb.colors && pb.colors[id] !== undefined) ? OC[pb.colors[id] % OC.length] : null;
        return {
            step: 'panelboard',
            qIndex: i0,
            currentAnswerer: ans,
            currentAnswererName: ans ? ((players[ans] && players[ans].name) || '---') : null,
            isBuzzActive: mode === 'buzz' && !ans && !pb.finished && !chooser,
            isTurnMode: mode !== 'buzz',
            isNominateMode: mode === 'nominate' ? true : null,
            pb: {
                theme: pb.theme,
                board: pb.board || null,
                say: pb.say || null,
                write: pb.write || null,
                panelQ: pb.panelQ || null,
                faceKey: pb.faceKey || null,
                // 答えは開いたパネルの分だけ送る（解答者の端末から見えないように）
                panels: pb.panels.map((p, i) => {
                    const s = pb.status[i] || {};
                    const done = s.r === 'ok' || s.r === 'closed';
                    // 正解後の表を「済」「正解」にした時は、答えは最後まで送らない
                    const stamp = done && !pb.revealAll && pb.openShow && pb.openShow !== 'answer'
                        ? (pb.openShow === 'ok' && s.r === 'ok' ? '正解' : '済') : null;
                    const open = (done && !stamp) || pb.revealAll;
                    // 「済」「正解」の時も、今正解したマスだけは次のパネルを選ぶまで答えを出す（前はモニターに答えが一度も出なかった 2026-12-26 朝）
                    //   誤答で閉じたマス（誤答のパネル「答えを表示」）も同じに、次のパネルを選ぶまで答えを出す（前は「済」だけで正解が出なかった 2026-12-29 持ち主）
                    const justOk = stamp && (s.r === 'ok' || s.r === 'closed') && pb.last && pb.last.idx === i && !!pb.last.ok === (s.r === 'ok') && pb.sel === null && !pb.finished;
                    if (p.blank) return { blank: true, r: 'closed' }; // 空きのマス（陣取り）— 何も出さない
                    return { label: p.label, pts: p.pts ?? null, r: s.r || null, by: s.by || null, c: s.r === 'ok' ? ownColor(s.pid) : null, answer: open || justOk ? p.answer : null, stamp };
                }),
                // 色・名前・枚数か点（得点を「枚数」にした時は枚数、ほかはこの盤での点。多い順）
                owners: Object.keys(pb.colors || {}).map(id => ({
                    name: (players[id] && players[id].name) || (Object.values(pb.status).find(x => x.pid === id) || {}).by || '---',
                    c: ownColor(id),
                    n: pb.countScore ? Object.values(pb.status).filter(x => x.r === 'ok' && x.pid === id).length : ((pb.pts || {})[id] || 0),
                    u: pb.countScore ? '枚' : '点',
                })).sort((a, b) => b.n - a.n),
                sel: pb.sel,
                aim: pb.say && pb.aim !== null && pb.aim !== undefined && !pb.finished ? pb.aim : null,
                lineCols: pb.lineCols || null,
                cols: this.gridCols(pb.design) || null, // モニターの列（多答の狙いの盤・PCの解答者も同じ並びに）
                lineLen: pb.lineLen || null,
                openShow: pb.openShow && pb.openShow !== 'answer' ? pb.openShow : null,
                imgFront: pb.imgFront || null,
                countScore: pb.countScore || null,
                lines: pb.linesDone && pb.linesDone.length ? pb.linesDone : null,
                chooser: chooser,
                chooserName: chooser ? ((players[chooser] && players[chooser].name) || '---') : null,
                // 問題付き: 選んだパネルの問題だけ送る（答えは送らない）
                selQ: pb.panelQ && pb.sel !== null && pb.panels[pb.sel] ? (pb.panels[pb.sel].pq || null) : null,
                // 選んだマスの画像（画像そのものは送らない。モニターは問題のデータから出す）。問題文の無い画像だけのマスも問題の枠を出す（前は画像が出なかった 2026-12-29 持ち主）
                //   表が問題のマス（問題付きでない）は、画像を表に出していない時だけ
                selImg: !pb.say && pb.sel !== null && pb.panels[pb.sel] && pb.panels[pb.sel].hasImg && (pb.panelQ || !pb.imgFront) ? true : null,
                seq: pb.seq,
                last: pb.last,
                finished: pb.finished,
                revealAll: pb.revealAll,
            },
        };
    },
    // 司会の盤の大きさ: スマホは、マスを押す時に見えている高さ（上の帯の下から、下の帯の上まで）に全部の段が入るように決める（2027-01-01 持ち主「7段を1画面に」）
    //   答えは「…」で切らない。全部のマスで同じ高さを最初から取り（4行まで）、入らない長い名前だけ字を小さく（9pxまで。それでも入らない時は段を高くして、盤を動かして見る）
    //   決めるのは、答えの字・段の数・画面の大きさだけ。取られた・選んだ・判定中で下の帯の高さが変わっても、マスは動かない。押せる高さ（44px）より低くはしない
    fitConsole: function (box, pb) {
        if (!box._fitRo && window.ResizeObserver) { box._fitRo = new ResizeObserver(() => this.fitConsole(box, box._fitPb)); box._fitRo.observe(box); }
        box._fitPb = pb;
        const g = box.querySelector('.pbc-grid'), as = g ? [...g.querySelectorAll('.pbc-ans')] : [];
        if (!as.length || !as[0].clientWidth) return;
        const ts = [...g.querySelectorAll('.pbc-tile')], room = this.consoleRoom(g, pb);
        const key = [g.clientWidth, room, g.className.replace(' is-tight', ''), ...ts.map(t => (t.querySelector('.pbc-label') || {}).textContent || ''), ...as.map(a => a.textContent)].join('|');
        let fit = this._fit && this._fit.key === key ? this._fit : null;
        if (!fit) {
            as.forEach(a => { a.style.fontSize = ''; });
            const MIN = 44, base = parseFloat(getComputedStyle(as[0]).fontSize), tall = (a, f) => { a.style.fontSize = `${f}px`; return a.scrollHeight; };
            const put = (h, min) => { g.style.setProperty('--pbc-h', h); g.style.setProperty('--pbc-min', `${min}px`); };
            const rows = new Set(ts.map(t => t.offsetTop)).size;
            // 1段に使える高さと、そのうち答えの字に使える高さ（番号・見出し・余白を除く）
            const space = () => { put('0px', 0); const t = Math.max(...ts.map(x => x.offsetHeight)); return { row: Math.floor((room - (g.offsetHeight - t * rows)) / rows), rest: t }; };
            g.classList.remove('is-tight');
            put('auto', 0);
            const size = () => { put('auto', 0); return as.map(a => tall(a, base)); }; // 高さを決めたまま測ると、真ん中に置いた字の上の分が数に入らない
            const most = (hs) => Math.min(Math.ceil(parseFloat(getComputedStyle(as[0]).lineHeight) * 4), Math.max(...hs));
            let hs = size(), s = space();
            const tight = s.row < Math.max(64, most(hs) + s.rest);
            if (tight) { g.classList.add('is-tight'); s = space(); }
            hs = size();
            const want = most(hs), row = Math.max(MIN, s.row);
            let h = Math.max(0, Math.min(want, row - s.rest));
            const fs = as.map((a, k) => { let f = base, t = hs[k]; while (t > h + 1 && f > 9) t = tall(a, --f); return { f, t }; });
            h = Math.max(h, ...fs.map(x => x.t));
            fit = this._fit = { key, h, tight, min: Math.min(64, row), fs: fs.map(x => x.f), base };
        }
        g.classList.toggle('is-tight', fit.tight);
        g.style.setProperty('--pbc-h', `${fit.h}px`);
        g.style.setProperty('--pbc-min', `${fit.min}px`);
        as.forEach((a, k) => { a.style.fontSize = fit.fs[k] < fit.base ? `${fit.fs[k]}px` : ''; });
    },
    // マスを押す時に、盤の上の端から下の帯までに見えている高さ。帯が盤の下に無い画面（PCの2列）は、決めない
    //   下の帯の高さは段で変わる（判定中は〇✕と「正解を表示」が増える）ので、いつもマスを押す時の形で測る（答えで開く盤は✕だけ、ほかは〇✕なし）
    consoleRoom: function (g, pb) {
        const view = document.getElementById('host-control-view'), bar = view && view.querySelector('.studio-bottom-bar'), j = document.getElementById('hc-judge');
        if (!bar || !j || !pb) return Infinity;
        const b = bar.getBoundingClientRect(), r = g.getBoundingClientRect();
        if (!b.width || b.left > r.right || b.right < r.left) return Infinity;
        let top = r.top + window.scrollY;
        for (let e = g.parentElement; e && e !== document.body; e = e.parentElement) top += e.scrollTop;
        const key = [window.innerWidth, window.innerHeight, getComputedStyle(bar).bottom, Math.round(top), !!pb.say, Object.keys(App.Data.players || {}).length].join('|');
        if (!this._room || this._room.key !== key) {
            const was = [view.className, j.className];
            view.classList.add('pb-play'); view.classList.remove('pb-open');
            j.classList.toggle('hidden', !pb.say); j.classList.toggle('is-say', !!pb.say);
            const h = bar.offsetHeight, foot = parseFloat(getComputedStyle(bar).bottom) || 0;
            [view.className, j.className] = was;
            this._room = { key, v: Math.floor(window.innerHeight - foot - h - top - 4) };
        }
        return this._room.v;
    },
    remain: function (pb) { return pb.panels.filter((_, i) => !pb.status[i] || pb.status[i].r !== 'ok' && pb.status[i].r !== 'closed').length; },
    // そのマスの正解の点。配点「司会が決める」は〇でも点を入れない（マスの点も。点は司会者の画面の点の札で — host_console.js givePts）
    ptsOf: function (pb, idx, conf, q, info) {
        return pb.countScore ? 1 : (conf || {}).scoreType === 'host' ? 0 : this.cellPts(conf, q, pb.panels[idx], idx, info);
    },
    // 正解した人がマスを取る
    take: function (pb, idx, pid, name) {
        pb.status[idx] = { r: 'ok', by: name, pid };
        if (!pb.colors) pb.colors = {};
        if (pb.colors[pid] === undefined) pb.colors[pid] = this.joinIndex(pid, Object.keys(pb.colors).length);
        pb.chooser = pid;
    },
    // 判定のあと（last … { idx, ok, name, pid, timeout, pts, … }）
    settle: function (pb, last) {
        if (!pb.pts) pb.pts = {};
        pb.pts[last.pid] = (pb.pts[last.pid] || 0) + last.pts;
        pb.seq += 1;
        pb.aim = null;
        pb.last = last;
        // 問題付きで誤答してもパネルが残る時は、同じ問題のまま次の人が答える
        if (last.ok || !pb.panelQ || pb.wrongMode === 'close') pb.sel = null;
    },

    // ---------------------------------------------------------
    // 出題者画面（App.Studio に足す）
    // ---------------------------------------------------------
    studio: {
        _pb: null,

        pbAnswerer: function () {
            const mode = (App.Data.currentConfig || {}).mode;
            if (mode === 'buzz') return this.buzzWinner || null;
            if (mode === 'nominate') return this._nominatedId || null;
            if (mode === 'turn' || mode === 'solo') return (this.turnOrder || [])[this.turnIndex] || null;
            return null;
        },

        startPanelBoard: function (q) {
            const conf = App.Data.currentConfig || {};
            const mode = conf.mode;
            this._pb = App.PanelBoard.newGame(q, conf);
            // 見出しの画像（マスの表に出す画像 2026-12-30 持ち主「見出しの方に入れたい時もある」）: 解答者のスマホのマスに出すため、盤を始める時に1回だけ送る（毎回の status には入れない）
            const faces = {};
            this._pb.panels.forEach((p, i) => { if (p.fimg) faces[i] = p.fimg; });
            this._pb.faceN = Object.keys(faces).length;
            this._pb.faceKey = this._pb.faceN ? `${App.State.currentQIndex}-${Date.now()}` : null;
            if (this._pb.faceN && window.db) window.db.ref(`rooms/${App.State.currentRoomId}/pbFace`).set({ key: this._pb.faceKey, img: faces });
            if (mode === 'turn') this.turnIndex = this._nextEligibleTurnIndex(this.turnIndex || 0, true);
            if (mode === 'buzz') { this.buzzWinner = null; this.clearBuzzWindow(); }
            this.pbPush();
            this.renderPanelConsole();
            const ans = this.pbAnswerer();
            if (ans) this.startAnswerTimer(ans);
            this.startTimeLimit(App.State.currentRoomId);
        },

        pbPush: function () {
            const pb = this._pb;
            if (!pb) return;
            if (pb.finished) pb.sel = null;
            const roomId = App.State.currentRoomId;
            const mode = (App.Data.currentConfig || {}).mode;
            const ans = pb.finished ? null : this.pbAnswerer();
            window.db.ref(`rooms/${roomId}/status`).update({
                ...App.PanelBoard.payload(pb, { i: App.State.currentQIndex, mode, ans, chooser: this.pbChooser(), players: App.Data.players || {} }),
                noteQ: this._noteShownQ === App.State.currentQIndex ? this._noteShownQ : null, // 解説の画面（reveal.js noteOn）
            });
            this.pbMainButton();
            if (App.HostConsole && App.HostConsole.updateProgress) App.HostConsole.updateProgress(this.currentStepId); // 終えたら上の札も「パネル終了」に
        },

        // 誰かが早押しした・指名した時に描き直す
        pbRefresh: function () {
            if (!this._pb) return;
            this.pbPush();
            this.renderPanelConsole();
        },

        // 出題者がパネルを押す（解答者が「◯番」と言ったパネル）
        pbSelect: function (idx) {
            const pb = this._pb;
            if (!pb || pb.finished) return;
            const s = pb.status[idx];
            if (s && (s.r === 'ok' || s.r === 'closed')) return;
            if (pb.say) { this.pbJudge(true, false, idx); return; } // 答えで開く: 言った答えのマスを押したら正解
            pb.sel = pb.sel === idx ? null : idx;
            pb.selBy = pb.sel === null ? null : this.pbAnswerer(); // だれの番に選んだか（正解者なしで開けた後の順番に使う）
            this.pbPush();
            this.renderPanelConsole();
        },

        // 次のパネルを選ぶ人（解答者がいなくて、まだパネルが選ばれていない時だけ）
        pbChooser: function () {
            const pb = this._pb;
            if (!pb || pb.finished || !pb.pickWinner || !pb.chooser) return null;
            if (pb.sel !== null || this.pbAnswerer()) return null;
            const pl = (App.Data.players || {})[pb.chooser];
            return pl && pl.isAlive !== false ? pb.chooser : null;
        },

        // 解答者が自分の端末で番号を押した（players/{id}/pbPick）
        processPanelPick: function (players) {
            const pb = this._pb;
            if (!pb || pb.finished) return;
            const cur = this.pbAnswerer() || this.pbChooser();
            // 1対多の手書き: 解答者が送った答えを司会の盤の上に出す
            if (pb.write) { const a = cur && players && players[cur] && players[cur].pbAnswer; const t = a ? a.t : null; if (t !== pb._inkT) { pb._inkT = t; this.renderPanelConsole(); } }
            const pick = cur && players && players[cur] && players[cur].pbPick;
            if (!pick) return;
            if (pick.ink) { // 1対多の手書きで送った答え
                if (pb.write) window.db.ref(`rooms/${App.State.currentRoomId}/players/${cur}`).update({ pbPick: null, pbAnswer: { img: pick.ink, t: pick.t } });
                else window.db.ref(`rooms/${App.State.currentRoomId}/players/${cur}/pbPick`).remove();
                return;
            }
            window.db.ref(`rooms/${App.State.currentRoomId}/players/${cur}/pbPick`).remove();
            const idx = parseInt(pick.idx);
            if (isNaN(idx) || idx < 0 || idx >= pb.panels.length) return;
            const s = pb.status[idx];
            if (s && (s.r === 'ok' || s.r === 'closed')) return;
            // 答えを開ける: 押したマスは狙いの印だけ（開くのは言った答えのマス）
            if (pb.say) { if (!pick.aim) return; pb.aim = idx; this.pbPush(); this.renderPanelConsole(); return; }
            pb.sel = idx;
            pb.selBy = this.pbAnswerer();
            this.pbPush();
            this.renderPanelConsole();
        },

        // 〇／✕（timeout … 持ち時間切れ。パネル未選択でも誤答として進める）
        //   sayIdx … 答えで開く時に、司会者が押したマス
        pbJudge: function (ok, timeout, sayIdx) {
            const pb = this._pb;
            if (!pb || pb.finished) return;
            const pid = this.pbAnswerer();
            if (!pid) { App.Ui.showToast('解答者がいません'); return; }
            const idx = pb.say ? (ok && sayIdx !== undefined ? sayIdx : null) : pb.sel;
            if (pb.say && ok && idx === null) { App.Ui.showToast('言った答えのマスを押して正解'); return; }
            if (idx === null && !timeout && !pb.say) { App.Ui.showToast('解答者が言ったパネルを押してから判定'); return; }
            const roomId = App.State.currentRoomId;
            const conf = App.Data.currentConfig || {};
            const q = App.Data.studioQuestions[App.State.currentQIndex] || {};
            const player = (App.Data.players || {})[pid] || {};
            const name = player.name || '---';
            const panel = idx !== null ? pb.panels[idx] : null;
            // 時間内は何個でも: 答えている間は時計を止めない（時間切れは pbKeepTimeUp）
            const keepOn = pb.keep && !timeout;
            if (!keepOn) this.clearAnswerTimer();
            if (pb.write) window.db.ref(`rooms/${App.State.currentRoomId}/players/${pid}/pbAnswer`).remove(); // 判定した答えは消す（次に書いた物を出す）
            let delta, lineHit = 0;
            let flipped = [];
            if (ok) {
                delta = App.PanelBoard.ptsOf(pb, idx, conf, q, { streak: (player.streak || 0) + 1 });
                App.PanelBoard.take(pb, idx, pid, name);
                // はさんで裏返す — 縦・横・斜めで、相手のパネルの先に自分のパネルがあれば、間を自分の色に
                if (pb.flip && pb.lineCols) {
                    flipped = App.PanelBoard.flipsFor(pb.panels.length, pb.lineCols, idx, (i) => {
                        const st = pb.status[i];
                        return st && st.r === 'ok' ? st.pid : null;
                    }, pid);
                    flipped.forEach(i => {
                        const from = pb.status[i].pid;
                        const v = App.PanelBoard.ptsOf(pb, i, conf, q);
                        delta += v;
                        pb.pts[from] = (pb.pts[from] || 0) - v;
                        pb.status[i] = { r: 'ok', by: name, pid };
                        // 取られた人の得点を引く
                        window.db.ref(`rooms/${roomId}/players/${from}`).once('value', sn => {
                            const fp = sn.val();
                            if (fp) sn.ref.update({ periodScore: (fp.periodScore || 0) - v, totalScore: (fp.totalScore || 0) - v });
                        });
                    });
                }
                // 1列そろったら +◯点（その人のパネルだけで縦・横・斜めの1列）
                if (pb.lineBonus && pb.lineCols) {
                    // 並べる数（lineLen）の時は、同じ向きで前にそろえた並びと重なる並びは数えない（3枚から4枚に伸ばしても、もう1回にはしない）
                    const step = (l) => l[1] - l[0];
                    const done = (pb.linesDone || []).map(s => String(s).split('-').map(Number));
                    const got = App.PanelBoard.lines(pb.panels.length, pb.lineCols, pb.lineLen || 0)
                        .filter(l => l.includes(idx) && l.every(i => pb.status[i] && pb.status[i].r === 'ok' && pb.status[i].pid === pid))
                        .filter(l => !pb.lineLen || !done.some(d => step(d) === step(l) && d.some(i => l.includes(i))))
                        .filter((l, k, arr) => !pb.lineLen || !arr.slice(0, k).some(d => step(d) === step(l))); // 同じ向きに2つ（真ん中を埋めて5枚など）は1回
                    if (got.length) {
                        lineHit = got.length;
                        delta += pb.lineBonus * got.length;
                        pb.linesDone = (pb.linesDone || []).concat(got.map(l => l.join('-')));
                    }
                }
                this.recordWinner(pid, name);
            } else {
                delta = -this._wrongLoss(q);
                if (idx !== null && pb.wrongMode === 'close') pb.status[idx] = { r: 'closed', by: name };
            }
            this.sendJudgeCue(!!ok, name); // 正解・不正解の音（前はパネルだけ合図がなく、鳴らなかった 2026-12-31 持ち主）
            // 答えを開ける: 狙いと違うマスが開いたら、モニターで狙い→開いたマスへ枠が動く
            const aimFrom = pb.say && ok && pb.aim !== null && pb.aim !== undefined && pb.aim !== idx ? pb.aim : null;
            App.PanelBoard.settle(pb, { idx, ok: !!ok, name, pid, timeout: !!timeout, pts: delta, line: lineHit || null, lineBonus: lineHit ? pb.lineBonus * lineHit : null, flips: flipped.length ? flipped : null, aim: aimFrom });
            // 得点（パネルの問題は1問の中で何度も答えるので lastResult は付けない）
            window.db.ref(`rooms/${roomId}/players/${pid}`).once('value', snap => {
                const p = snap.val();
                if (!p) return;
                const upd = { periodScore: (p.periodScore || 0) + delta, totalScore: (p.totalScore || 0) + delta, ...this._resultFields(p, !!ok) };
                if (!ok && conf.gameType === 'survival') {
                    const misses = (p.survivalMisses || 0) + 1;
                    upd.survivalMisses = misses;
                    if (misses >= (conf.survivalLives || 1)) { upd.isAlive = false; App.Ui.showToast(`${name} さんが脱落しました`); }
                }
                snap.ref.update(upd);
            });
            const where = panel ? (pb.board ? `${panel.label || ''} ${panel.pts ?? ''}点` : `${idx + 1}番`) : '';
            App.Ui.showToast(ok ? `〇 ${name}：${where}「${panel.answer}」${lineHit ? `　${pb.lineLen ? pb.lineLen + '枚' : '1列'}そろって +${pb.lineBonus * lineHit}点` : ''}` : (timeout ? `${name} さんは時間切れ` : `✕ ${name}${where ? `：${where}` : ''}`)); // 答えを開ける形はマスを選ばないので「：」の後ろが空だった（2026-12-30 朝）
            // 全部開いたら終わり
            if (!App.PanelBoard.remain(pb)) pb.finished = true;
            if (!keepOn || pb.finished) this.pbNextAnswerer(pid, ok);
            this.pbPush();
            this.renderPanelConsole();
            if (!pb.finished && !keepOn) { const nxt = this.pbAnswerer(); if (nxt) this.startAnswerTimer(nxt); }
            if (pb.finished && pb.keep) this.clearAnswerTimer();
        },

        // 時間内は何個でも: 時間が来たら減点なしで交代（次の人を指名）— 前の多答の一覧と同じ動き
        pbKeepTimeUp: function (pid) {
            const pb = this._pb;
            if (!pb || pb.finished) return;
            const p = (App.Data.players || {})[pid] || {};
            const n = Object.values(pb.status).filter(x => x && x.r === 'ok' && x.pid === pid).length;
            if (pb.write) window.db.ref(`rooms/${App.State.currentRoomId}/players/${pid}/pbAnswer`).remove();
            this.pbNextAnswerer(pid, false);
            pb.seq += 1;
            this.pbPush();
            this.renderPanelConsole();
            App.Ui.showToast(`時間です。${p.name || '---'} さんは${n}個。次の人を指名`);
        },

        // 次の解答者（順番は次の人へ・早押しは押し直し・指名は指名し直し）
        pbNextAnswerer: function (pid) {
            const mode = (App.Data.currentConfig || {}).mode;
            const roomId = App.State.currentRoomId;
            if (mode === 'turn') {
                const n = this._nextEligibleTurnIndex(this.turnIndex, false);
                if (n !== null) this.turnIndex = n;
                this.turnAdvancedThisQ = true;
            } else if (mode === 'buzz') {
                this.buzzWinner = null;
                this.clearBuzzWindow();
                window.db.ref(`rooms/${roomId}/players`).once('value', all => {
                    all.forEach(c => { if (c.val() && c.val().buzzTime) c.ref.update({ buzzTime: null, buzzPressAt: null }); });
                });
            } else if (mode === 'nominate') {
                this._nominatedId = null;
                // 参加者のカードの「指名中」をすぐ消す
                try { this.renderAnswerDesk(Object.entries(App.Data.players || {}).map(([id, p]) => ({ id, ...p }))); } catch (e) { /* noop */ }
            }
        },

        // 解答者がパスする（点の増減なし・次の人へ）
        pbPass: function () {
            const pb = this._pb;
            if (!pb || pb.finished) return;
            const pid = this.pbAnswerer();
            this.clearAnswerTimer();
            if (!pb.panelQ) pb.sel = null; // 問題付きは同じ問題のまま次の人へ
            pb.aim = null;
            this.pbNextAnswerer(pid);
            this.pbPush();
            this.renderPanelConsole();
            const nxt = this.pbAnswerer();
            if (nxt) this.startAnswerTimer(nxt);
        },

        // 正解者なしで、選んだマスの正解だけを開ける（2026-12-31 持ち主「どっちも答えられない問題の処理がその場でできなかった。答えだけ開けて、終わりにしたかった」）
        //   前は〇か、誤答のパネル「答えを表示」の✕でしかマスが開かず、「残す」の盤はだれかが正解するまで次へ進めなかった。
        //   点は動かさず、だれのマスにもしない（1列ボーナス・はさみにも数えない）。多答は「このパネルを終える」が同じ役
        pbCanOpen: function () {
            const pb = this._pb;
            return !!(pb && !pb.finished && !pb.revealAll && !pb.say && pb.sel !== null && pb.sel !== undefined && pb.panels[pb.sel]);
        },
        pbOpen: function () {
            const pb = this._pb;
            if (!this.pbCanOpen()) return;
            const idx = pb.sel, panel = pb.panels[idx];
            this.clearAnswerTimer();
            pb.status[idx] = { r: 'closed' };
            pb.seq += 1;
            pb.last = { idx, ok: false, open: true, name: null, pid: null };
            pb.sel = null;
            // 順番: 次に選ぶのは、このパネルを選んだ人の次の人（誤答で何人回っていても、1枚で1つ進む）
            if ((App.Data.currentConfig || {}).mode === 'turn') {
                const at = (this.turnOrder || []).indexOf(pb.selBy);
                if (at >= 0) this.turnIndex = at;
            }
            pb.selBy = null;
            if (pb.panels.every((_, i) => pb.status[i] && (pb.status[i].r === 'ok' || pb.status[i].r === 'closed'))) pb.finished = true;
            this.pbNextAnswerer();
            this.pbPush();
            this.renderPanelConsole();
            App.Ui.showToast(`${pb.board ? `${panel.label || ''} ${panel.pts ?? ''}点` : `${idx + 1}番`}「${panel.answer}」`);
            const nxt = pb.finished ? null : this.pbAnswerer();
            if (nxt) this.startAnswerTimer(nxt);
        },
        // 盤を途中で終えて、残りのマスの答えを見せる（「…」の中）
        pbEnd: async function () {
            const pb = this._pb;
            if (!pb || pb.finished) return;
            if (!(await window.App.Dialog.confirm('このパネルを終えて、残りのマスの答えを見せますか？', { ok: '終える' }))) return;
            pb.finished = true; pb.revealAll = true; pb.sel = null;
            this.clearAnswerTimer();
            this.pbPush(); this.renderPanelConsole();
        },
        // 盤を遊んでいる間は進行ボタンを出さない（pb-play）。マスを選んでいる間だけ「正解を表示」を出す（pb-open）
        pbViewClass: function () {
            const pb = this._pb, view = document.getElementById('host-control-view');
            if (!view) return;
            view.classList.toggle('pb-play', !!pb && !pb.revealAll && !pb.finished && this.currentStepId === 2);
            view.classList.toggle('pb-open', this.pbCanOpen());
        },

        pbMainButton: function () {
            const pb = this._pb;
            const btnMain = document.getElementById('btn-phase-main');
            if (!pb || !btnMain || this.currentStepId !== 2) return;
            btnMain.classList.remove('action-ready');
            btnMain.classList.add('action-next');
            // 途中で終えるのは目立たせない（主役は盤の操作。前は金色の大きなボタンで、押したくなった 2026-12-20）
            btnMain.classList.toggle('action-quiet', !pb.revealAll && !pb.finished);
            this.pbViewClass();
            // 全部のマスが答えで開いた時は、見せる答えが残っていないので「残りの答えを見せる」は出さず次へ（2026-12-30 朝 持ち主）
            //   正解者なしで閉じたマスも、答えが出ていれば同じ（取ったマスを「済」にした盤では出ていない）
            const hidden = pb.panels.some((pp, i) => { const r = (pb.status[i] || {}).r; return !(pp && pp.blank) && r !== 'ok' && !(r === 'closed' && (pb.openShow || 'answer') === 'answer'); });
            const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
            if ((pb.revealAll || (pb.finished && !hidden)) && this.noteLeft && this.noteLeft(q)) { // 答えが全部出たあとに解説
                btnMain.textContent = '解説を表示';
                btnMain.classList.replace('action-next', 'action-ready');
                btnMain.onclick = () => this.showNote();
            } else if (pb.revealAll || (pb.finished && !hidden)) {
                // 最後の盤なら「最終結果へ」（前は1枚だけのセットでも「次の問題へ」2026-12-25 朝）
                btnMain.textContent = this._nextLabel ? this._nextLabel() : '次の問題へ';
                btnMain.onclick = () => { this._pb = null; this.renderPanelConsole(); this.clearTimeLimit(); this.goNext(); };
            } else if (pb.finished) {
                btnMain.textContent = '残りの答えを見せる';
                btnMain.onclick = () => { pb.revealAll = true; this.clearAnswerTimer(); this.pbPush(); this.renderPanelConsole(); };
            } else if (this.pbCanOpen()) {
                // ほかの形式の「正解を表示」と同じ名前・同じ確かめ（host_studio.js pressCorrect）
                btnMain.textContent = this._correctLabel(App.Data.studioQuestions[App.State.currentQIndex]);
                btnMain.onclick = this.asCorrect(() => this.pbOpen());
            } else {
                btnMain.textContent = 'このパネルを終える';
                btnMain.onclick = () => this.pbEnd();
            }
            this.syncMainButton();
        },

        renderPanelConsole: function () {
            const view = document.getElementById('host-control-view');
            let box = document.getElementById('panel-console');
            const pb = this._pb;
            if (view) view.classList.toggle('numgame-active', !!pb || !!this._ng);
            // 盤を遊んでいる間は「このボードを終える」を下の帯に出さず「…」の中へ（主役は盤の操作と〇✕。2026-12-28 持ち主「迷わないボタン」）
            this.pbViewClass();
            // ボードを出している間は、多答の答えの一覧（問題・正解のカード）を隠し、ボードを代わりに出す
            if (view) view.classList.toggle('pb-active', !!pb);
            document.querySelector('#hc-row .pb-map')?.remove();
            if (!pb) { if (box) box.remove(); return; }
            if (!box) {
                box = document.createElement('div');
                box.id = 'panel-console';
                const main = document.querySelector('#host-control-view .simple-studio-main');
                const card = document.querySelector('#host-control-view .console-card-wrapper');
                if (main) main.insertBefore(box, card || null);
            }
            const esc = (v) => this._esc(v);
            const mode = (App.Data.currentConfig || {}).mode;
            const pid = this.pbAnswerer();
            const players = App.Data.players || {};
            const ansName = pid ? ((players[pid] && players[pid].name) || '---') : null;
            const chooser = this.pbChooser();
            const who = pb.finished ? 'パネル終了' : ansName ? `解答者 <b>${esc(ansName)}</b>`
                : chooser ? `<b>${esc((players[chooser] && players[chooser].name) || '---')}</b> が選択中`
                : mode === 'buzz' ? '早押し受付中' : mode === 'nominate' ? '指名' : '解答者待ち';
            // モニターと同じ並びにする（配置が未設定なら自動）
            // 盤の形を決めていない時、スマホは3列まで（5列だと1行に2〜3文字ずつ折れて切れた 2026-12-28 持ち主）
            const own = pb.board ? 0 : App.PanelBoard.gridCols(pb.design);
            let cols = pb.lineCols || App.PanelBoard.setCols(pb.design) || Math.min(App.PanelBoard.phoneCap(own), own || App.PanelBoard.cols(pb.panels.length));
            const colorOf = (i) => { const s = pb.status[i] || {}, l = App.PanelBoard.ownColors(pb.design); return s.r === 'ok' && s.pid && pb.colors && pb.colors[s.pid] !== undefined ? l[pb.colors[s.pid] % l.length] : null; }; // 取った人の色
            const btn = (p, i) => {
                if (p.blank) return '<div class="pbc-blank"></div>'; // 空きのマス（前は何も描かず、盤面の形が見えなかった）
                const s = pb.status[i] || {};
                const done = s.r === 'ok' || s.r === 'closed';
                const sel = pb.sel === i;
                const oc = colorOf(i);
                const lab = App.PanelBoard.numLabel(p.label) ? '' : (p.label || '');
                const st = (pb.say ? ' say' : '') + (lab && !pb.board ? ' has-label' : '') + (pb.say && pb.aim === i && !done ? ' aim' : '') + (oc ? ' own' : s.r === 'ok' ? ' ok' : s.r === 'closed' ? ' closed' : sel ? ' sel' : '');
                // 一番上の行（番号と点、ジャンル×点は点）は、取られたら取った人の名前に入れ替わる。行を足さないので、マスの大きさはいつも同じ（2027-01-01 持ち主「司会者画面が伸びるのが嫌だな」）
                const by = s.by ? `<b class="pbc-by">${s.r === 'ok' ? '' : '✕ '}${esc(s.by)}</b>` : '';
                const top = pb.board ? `<div class="pbc-pts">${by || esc(p.pts ?? '')}</div>`
                    : `<div class="pbc-no">${by || (pb.say ? '' : `${i + 1}${!pb.countScore && p.pts !== null && p.pts !== undefined && p.pts !== '' && !isNaN(Number(p.pts)) ? `<span>${esc(p.pts)}点</span>` : ''}`)}</div>`;
                return `<button type="button" class="pbc-tile${st}" data-pb-idx="${i}" ${done || pb.finished ? 'disabled' : ''}${oc ? ` style="--oc:${oc}"` : ''}>
                    ${top}
                    ${p.fimg ? `<img class="pbc-fimg" src="${p.fimg}" alt="">` : ''}${lab && !pb.board ? `<div class="pbc-label">${esc(lab)}</div>` : ''}
                    <div class="pbc-ans">${esc(App.PanelBoard.splitAns(p.answer)[0])}</div>
                </button>`;
            };
            let grid, order = pb.panels.map((_, i) => i);
            if (pb.board) {
                const L = App.PanelBoard.boardLayout(pb.panels);
                cols = L.cols;
                order = L.cells.flat();
                grid = L.cats.map((c) => `<div class="pbc-cat">${esc(c)}</div>`).join('') // ジャンルの帯は1色（虹色はやめた 2026-12-28 持ち主）
                    + L.cells.map(row => row.map(i => i === null ? '<div></div>' : btn(pb.panels[i], i)).join('')).join('');
            } else {
                grid = pb.panels.map((p, i) => btn(p, i)).join('');
            }
            const selPanel = pb.sel !== null ? pb.panels[pb.sel] : null;
            const canJudge = !pb.finished && pid && (selPanel || pb.say);
            // 指名: 名前を押して解答者を決める（前は参加者リストを開いて名前のカードを押す必要があった）
            //   名前のボタンは入った順のまま（点の順だと〇のたびに並びが変わり、押し間違えた 2026-12-26 朝）
            const nomRow = (mode === 'nominate' && !pb.finished) ? `<div class="pb-nom">
                    <span class="pb-nom-h">${pid ? '解答者' : '解答者を指名'}</span>
                    ${(() => { const ls = Object.entries(players).filter(([, p]) => p && p.isAlive !== false).map(([id, p]) => ({ ...p, id })); return ls; })().map((p) => { const id = p.id; return `<button type="button" class="pb-nom-b${id === pid ? ' on' : ''}" data-pb-nom="${esc(id)}">${esc(p.name || '---')}</button>`; }).join('') || '<span class="pb-nom-h">参加者がいません</span>'}
                </div>` : '';
            const at = (box.querySelector('.pbc-grid') || {}).scrollLeft || 0;
            box.innerHTML = `
                <div class="hs-label pbc-head"><span>パネル</span><span class="pbc-who">${who}</span></div>
                ${nomRow}
                ${pb.write && !pb.finished ? (() => { const a = pid && players[pid] && players[pid].pbAnswer; return `<div class="pbc-ink"><span>${pid ? `${esc(ansName)} の答え` : '答え'}</span>${a && a.img ? `<img src="${esc(a.img)}" alt="">` : '<i></i>'}</div>`; })() : ''}
                <div class="pbc-grid${cols >= 6 ? ' is-dense' : ''}${App.PanelBoard.bigCls(cols, 0)}" style="${App.PanelBoard.colsCss(cols)}${pb.board ? ' grid-template-rows:max-content;' : ''}">${grid}</div>
                <div class="pbc-foot"${pb.finished ? ' hidden' : ''}><!-- ボードを終えたら判定の並びは出さない（前は灰色の〇✕が押せそうに残っていた） -->
                    <div class="pbc-sel">
                        ${selPanel ? `<b>${pb.board ? `${esc(selPanel.label)} ${esc(selPanel.pts ?? '')}点` : `${pb.sel + 1}番`}</b> ${pb.board ? '' : esc(selPanel.label)}${pb.panelQ && selPanel.pq ? `<div class="pbc-pq">${esc(selPanel.pq)}</div>` : ' '}<span class="pbc-a">${esc(selPanel.answer)}</span>` : `<span class="pbc-none">${pb.say ? '' : 'パネル未選択'}</span>`}
                    </div>
                    <button type="button" id="pb-ok" class="pbc-j ok" ${canJudge ? '' : 'disabled'} aria-label="正解">〇</button>
                    <button type="button" id="pb-ng" class="pbc-j ng" ${canJudge ? '' : 'disabled'} aria-label="不正解">✕</button>
                    <button type="button" id="pb-pass" class="pbc-pass" ${!pb.finished && pid ? '' : 'disabled'}>パス</button>
                </div>`;
            // 全体のマス目は「1つ戻る」の段の右（上の帯に付いた段なので、盤を縦に動かしても見える）
            const row = document.getElementById('hc-row');
            if (row) row.insertAdjacentHTML('beforeend', App.PanelBoard.mapHtml(order.map(i => i === null || (pb.panels[i] || {}).blank ? { no: i === null } : { c: colorOf(i) || ((pb.status[i] || {}).r ? 'var(--qc-s1)' : ''), on: pb.sel === i || (pb.say && pb.aim === i) }), cols));
            box.querySelectorAll('[data-pb-idx]').forEach(b => { b.onclick = () => this.pbSelect(parseInt(b.dataset.pbIdx)); });
            box.querySelectorAll('[data-pb-nom]').forEach(b => { b.onclick = () => this.nominatePlayer(b.dataset.pbNom); });
            // 下の大きな〇✕（host_console.js syncJudge）がある時は、盤面の横の〇✕は出さない（同じ判定が2か所に並ばないように）
            if (document.getElementById('hc-judge')) box.querySelectorAll('#pb-ok, #pb-ng').forEach(x => { x.hidden = true; x.style.display = 'none'; });
            box.querySelector('#pb-ok').onclick = () => this.pbJudge(true);
            box.querySelector('#pb-ng').onclick = () => this.pbJudge(false);
            box.querySelector('#pb-pass').onclick = () => this.pbPass();
            // パネルを選んだ・判定した時に、下の大きな〇✕を合わせる（host_console.js）
            if (App.HostConsole && App.HostConsole.syncJudge) App.HostConsole.syncJudge();
            App.PanelBoard.fitConsole(box, pb); // 下の帯の形が決まってから
            App.PanelBoard.mapWire(row && row.querySelector('.pb-map'), box.querySelector('.pbc-grid'), at);
        },
    },

    // ---------------------------------------------------------
    // モニター（App.Viewer に足す）
    // ---------------------------------------------------------
    viewer: {
        _pbSeqShown: 0,
        // q を渡すと（作成画面のプレビュー）、その問題で描く
        renderPanelBoard: function (container, mainText, st, previewQ) {
            const pb = st.pb || {};
            const q = previewQ || this.questions[st.qIndex] || {};
            const d = q.design || {};
            this.applyDefaultDesign(container, d);
            if (window.App.ChoiceSkin && d.bgFx === 'studio' && !d.bgImage) container.style.backgroundImage = window.App.ChoiceSkin.studioBg(d.mainBgColor);
            const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const panels = pb.panels || [];
            const cols = pb.lineCols || App.PanelBoard.gridCols(d) || App.PanelBoard.cols(panels.length);
            const rows = Math.max(parseInt(d.gridRows) || 0, Math.ceil(panels.length / cols)) || 1;
            const accent = d.accentColor || d.qBorderColor || '#00e5ff';
            const fresh = pb.seq && pb.seq !== this._pbSeqShown;
            this._pbSeqShown = pb.seq || 0;
            const last = pb.last || {};
            // 見た目の「パネル」の文字サイズ（小・中・大）と文字色を、まだ開いていないパネルの表に
            const sizeRate = { '4vh': 0.8, '6vh': 1, '9vh': 1.3, '13vh': 1.6, '18vh': 1.9 }[d.cFontSize] || 1;
            const fontPx = Math.max(2.4, Math.min(6, 40 / rows)) * sizeRate;
            mainText.style.flexDirection = 'column';
            mainText.style.justifyContent = 'flex-start';
            mainText.style.alignItems = 'stretch';
            if (pb.board || App.PanelBoard.isBoard(q)) {
                this.renderPanelQuizBoard(mainText, pb, st, q, { accent, fresh, last, sizeRate, esc });
                return;
            }
            // 表の字の大きさは盤の全部のパネルでそろえ、描いたあとにマスの大きさから決める（_pbFit）
            const sayAns = (ans) => {
                const [a, sub] = App.PanelBoard.splitAns(ans);
                return `<span class="pbv-ans">${esc(a)}</span>${sub ? `<span class="pbv-sub">${esc(sub)}</span>` : ''}`;
            };
            mainText.innerHTML = `
                <div class="pbv${rows >= 5 ? ' pbv-dense' : ''}${pb.say ? ' pbv-say' : ''}${pb.revealAll && !pb.say ? ' pbv-allopen' : ''}" style="--pb-accent:${accent}; --pb-text:${d.cTextColor || '#fff'}; ${App.PanelBoard.vars(d)}">
                    <div class="pbv-theme">${esc(pb.theme || q.q || '')}</div>
                    <div class="pbv-grid" style="grid-template-columns:repeat(${cols}, minmax(0, 1fr)); grid-template-rows:repeat(${rows}, minmax(0, 1fr)); font-size:${(pb.revealAll && !pb.say ? fontPx * 0.85 : fontPx).toFixed(2)}cqh;">
                        ${panels.map((p, i) => {
                            if (p.blank) return '<div class="pbv-blank"></div>'; // 空きのマス（陣取り）— 薄い四角で盤面の形を見せる（前は何も描かず、3×3で3枚だけ書くと横一列に見えた）
                            const cls = p.r === 'ok' ? 'ok' : p.r === 'closed' ? 'closed' : (p.answer ? 'revealed' : '');
                            const isSel = pb.sel === i && !p.r;
                            const anim = fresh && last.idx === i ? (last.ok || last.open ? ' pbv-flip' : ' pbv-shake') : '';
                            const inLine = (pb.lines || []).some(l => String(l).split('-').map(Number).includes(i));
                            const img = q.panels && q.panels[i] && q.panels[i].img;
                            // 画像を表に: 開く前から画像。済・正解: 表のまま判を押す
                            const fimg = q.panelStyle !== 'board' && q.panels && q.panels[i] && q.panels[i].fimg;
                            const faceImg = fimg ? '' : pb.imgFront && img ? `<img class="pbv-img pbv-face-img" src="${img}" alt="">` : '';
                            // 表の字が番号だけのマスは、番号を大きく（表の字と番号が二重に出ていた 2026-12-26）
                            const lab = App.PanelBoard.numLabel(p.label) ? '' : (p.label || '');
                            const big = App.PanelBoard.numLabel(p.label) ? String(p.label).trim() : ''; // 表の字が無いマスはただの四角（番号も「？」も出さない 2026-12-29 持ち主。番号は作る画面だけ）
                            // 見出しの画像: マスの中に切らずに全部（縦横の比はそのまま）。見出しの字もある時は下に細く
                            const fface = fimg ? `<span class="qimg-slot pbv-fslot"><img class="pbv-fimg" src="${fimg}" alt=""></span>${lab ? `<span class="pbv-flab">${esc(lab)}</span>` : ''}` : ''; // 絵の大きさの入れ物（問題の写真と同じ .qimg-slot）で角を丸く
                            const face = fface || faceImg || (lab ? `<span class="pbv-label">${esc(lab)}</span>` : `<span class="pbv-big">${esc(big)}</span>`);
                            return `<div class="pbv-panel ${cls}${p.c ? ' own' : ''}${!p.r && (p.answer === null || p.answer === undefined) ? ' yet' : ''}${isSel ? ' sel' : ''}${pb.say && pb.aim === i && !p.r && (p.answer === null || p.answer === undefined) ? ' aim' : ''}${inLine ? ' line' : ''}${p.stamp && (p.answer === null || p.answer === undefined) ? ' stamped' : ''}${faceImg ? ' imgface' : ''}${fface && !(p.stamp && (p.answer === null || p.answer === undefined)) ? ' fimgface' : ''}${!lab && !faceImg && !p.stamp && (p.answer === null || p.answer === undefined) ? ' pbv-numonly' + (big ? ' pbv-numbig' : '') : ''}${anim}"${App.PanelBoard.ownStyle(p.c)}>
                                ${!pb.board && !pb.countScore && p.pts !== null && p.pts !== undefined && p.pts !== '' && !isNaN(Number(p.pts)) ? `<span class="pbv-pts">${esc(p.pts)}点</span>` : ''}
                                ${p.stamp && (p.answer === null || p.answer === undefined) ? `${fface ? (lab ? `<span class="pbv-label">${esc(lab)}</span>` : '') : faceImg || lab ? face : ''}<span class="pbv-stamp">${esc(p.stamp)}</span>${p.by && p.r === 'ok' ? `<span class="pbv-sub">${esc(p.by)}</span>` : ''}`
                                : pb.say && p.answer !== null && p.answer !== undefined && !(q.panels && q.panels[i] && q.panels[i].img)
                                    ? sayAns(p.answer)
                                : p.answer !== null && p.answer !== undefined
                                    ? (() => { const [a0, a1] = App.PanelBoard.splitAns(p.answer); return `${(q.panels && q.panels[i] && q.panels[i].img) ? `<img class="pbv-img" src="${q.panels[i].img}" alt="">` : ''}<span class="pbv-ans">${esc(a0)}</span><span class="pbv-sub">${[lab, a1, p.by && p.r === 'ok' && !p.c ? p.by : ''].filter(Boolean).map(esc).join('・')}</span>`; })() /* 取ったマスは名前を出さない（だれのかは色と下の一覧）。括弧の中は下に小さく — 答えを大きく 2026-12-29 */
                                    : face}
                                ${fresh && last.idx === i && !last.ok && !last.open ? '<span class="pbv-x">✕</span>' : ''}
                            </div>`;
                        }).join('')}
                        ${fresh && pb.say && last.ok && last.aim !== null && last.aim !== undefined && last.idx !== null && last.idx !== undefined ? `<div class="pbv-aimfly" style="--cols:${cols}; --rows:${rows}; --c0:${last.aim % cols}; --r0:${Math.floor(last.aim / cols)}; --c1:${last.idx % cols}; --r1:${Math.floor(last.idx / cols)};"></div>` : ''}
                    </div>
                    ${this._pbQCard(pb, q, last, esc)}
                    ${App.PanelBoard.legendHtml(pb, esc, 'pbv-legend') || '<div class="pbv-legend"></div>'}
                    <!-- 下の「解答者 ○○」の行はやめた（盤を圧迫する。だれが解答中かは解答者のスマホで 2026-12-29 持ち主） -->
                    ${fresh && pb.say && last.ok === false ? `<div class="pbv-miss"><b>✕</b><small>${esc(last.name)}</small></div>` : ''}
                    ${fresh && last.line ? `<div class="pbv-line"><span>${pb.lineLen ? esc(pb.lineLen) + '枚' : '1列'}そろった</span><b>+${esc(last.lineBonus)}点</b><small>${esc(last.name)}</small></div>` : ''}
                </div>`;
            this._pbFit(mainText, { fontPx, rows, cols, size: d.cFontSize });
            this._pbQFit(mainText);
        },

        // 選んだパネルの問題（問題付き）。番号と表の字は出さない（上の帯の下いっぱいに問題だけ 2026-12-29 持ち主「上の数字と冒頭文いらない」）
        //   誤答してパネルが残る時（同じ問題で次の人）は、盤を隠さないよう上に細く（mini）
        _pbQCard: function (pb, q, last, esc) {
            const panels = pb.panels || [];
            if (pb.sel === null || pb.sel === undefined || !panels[pb.sel]) return '';
            const img = pb.selImg || pb.selQ ? (q.panels && q.panels[pb.sel] && q.panels[pb.sel].img) : null;
            if (!pb.selQ && !img) return '';
            // 問題付きでない盤（表が問題）は、表の字を問題として画像の下に
            const t = pb.selQ || (pb.panelQ ? '' : String(panels[pb.sel].label || ''));
            const mini = last.ok === false && last.idx === pb.sel;
            // 写真はふつうの問題と同じ入れ物（style_common.css .qimg-slot）に入れ、幅・高さの小さい方に縦横比のまま合わせる（角も同じに — 2026-12-30 持ち主）
            return `<div class="pbv-qcard${mini ? ' mini' : ''}${img ? (t ? ' hasimg' : ' imgonly') : ''}">${img ? `<div class="qimg-slot"><img class="pbv-qimg" src="${img}" alt=""></div>` : ''}${t ? `<div class="pbv-qtext">${esc(t)}</div>` : ''}</div>`;
        },

        // 問題の枠を上の帯のすぐ下から下の端まで広げ、文を枠に収まる一番大きな字に（長い文が枠の下にはみ出した 2026-12-29）
        //   帯の高さはお題の長さで変わるので、描いたあとに1回だけ測る（舞台の高さ=100 の cqh に直す。大きさが変わっても比率は同じ）
        _pbQFit: function (root) {
            // 写真の縦横比（--qr）— 読み込んだ時に1回だけ（variety_frame.js injectImage と同じ）
            root.querySelectorAll('.pbv-qcard .pbv-qimg, .pbv-fslot .pbv-fimg').forEach(img => { // 見出しの画像（盤のマス）も同じ
                const ratio = () => { if (img.naturalWidth && img.naturalHeight) img.style.setProperty('--qr', (img.naturalWidth / img.naturalHeight).toFixed(4)); };
                if (img.complete) ratio(); else img.addEventListener('load', ratio, { once: true });
            });
            const pbv = root.querySelector('.pbv');
            const th = pbv && pbv.querySelector('.pbv-theme');
            const card = pbv && pbv.querySelector('.pbv-qcard');
            if (!card || !th) return;
            const k = parseFloat(getComputedStyle(th).fontSize) / 5; // 1cqh の px（帯の字は 5cqh）
            if (!(k > 0) || !pbv.clientHeight) return;
            if (card.classList.contains('mini')) { // 不正解のあとに残る問題文は、題の帯にぴったり重ねる（前は帯とマスの上に少しずれて乗っていた）
                Object.assign(card.style, { top: `${(th.offsetTop / k).toFixed(2)}cqh`, height: `${(th.offsetHeight / k).toFixed(2)}cqh`, left: `${th.offsetLeft / pbv.clientWidth * 100}%`, right: `${100 - (th.offsetLeft + th.offsetWidth) / pbv.clientWidth * 100}%` });
                return;
            }
            const top = (th.offsetTop + th.offsetHeight) / k + 2; // 2: 帯との間（.pbv の gap）
            card.style.top = `${top.toFixed(2)}cqh`;
            const txt = card.querySelector('.pbv-qtext');
            if (!txt) return;
            const img = card.querySelector('.pbv-qimg');
            const cs = getComputedStyle(card);
            const w = (card.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) / k;
            const h = (card.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / k * (img ? 0.5 : 1) - (img ? 3 : 0); // 画像は枠の半分まで＋すき間 3（読み込み前でも同じに見積もる。画像が低い時も字は半分に収める）
            // 改行で分けた行ごとに字数を数え、各行が何行に折れるかを足して、枠に収まる一番大きな字を探す（2026-12-30 持ち主「改行できるといいんだけど」）
            const Ls = txt.textContent.split('\n').map(l => Math.max(1, [...l].reduce((n, ch) => n + (/[ -~｡-ﾟ]/.test(ch) ? 0.55 : 1), 0)));
            const fits = (f) => Ls.reduce((n, L) => n + Math.max(1, Math.ceil(L * f / (w * 0.94))), 0) * f * 1.35 <= h;
            let f = 12;
            if (!fits(f)) { let lo = 0.5, hi = 12; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; } f = lo; }
            txt.style.fontSize = `${f.toFixed(2)}cqh`;
            // 見積もりより字が広い時は、はみ出した分だけ小さく（測るのは1回）
            const room = h * k, hh = txt.offsetHeight;
            if (hh > room && hh > 0) txt.style.fontSize = `${(f * Math.max(0.5, Math.sqrt(room / hh)) * 0.97).toFixed(2)}cqh`;
        },

        // 表の字・開いた答えを、マスいっぱいの大きさに（2026-12-30 持ち主「モニターで映すとこんなに文字小さい」）
        //   マスの大きさは盤の大きさ÷段・列で出す（前はマスそのものを測り、文字サイズ「大」だと余白でマスが実物より高く測れて、字が小さく・下で切れた）。
        //   番号は出さないので番号の分の空きも取らない。答えは同じ高さにそろえ、長い名前は横に最大7割まで詰める。それより長い時は言葉の切れ目で2行。
        //   測るのは描いたあとに1回（まとめて測ってから、まとめて直す）。単位は舞台の高さ=100 の cqh
        _pbFit: function (root, o) {
            const pbv = root.querySelector('.pbv'), grid = pbv && pbv.querySelector('.pbv-grid');
            if (!grid) return;
            const k = parseFloat(getComputedStyle(grid).fontSize) / parseFloat(grid.style.fontSize) || 0; // 1cqh の px（盤の字の大きさは cqh で書いてある。帯の字はテーマで変わるので使わない）
            let cw = 23, ch = 70 / o.rows;
            if (k > 0 && grid.clientHeight > 0) {
                const gs = getComputedStyle(grid);
                cw = (grid.clientWidth - (o.cols - 1) * (parseFloat(gs.columnGap) || 0)) / o.cols / k;
                ch = (grid.clientHeight - (o.rows - 1) * (parseFloat(gs.rowGap) || 0)) / o.rows / k;
            }
            const rate = { '4vh': 0.8, '6vh': 0.92 }[o.size] || 1; // 小・中・大（大はマスいっぱい）
            const px = 0.7, py = 0.5, W = cw - px * 2 - 0.8, H = ch - py * 2 - 0.8; // 0.8: マスの枠（見えない枠も幅を取る）
            const len = (t) => Math.max(1, [...String(t)].reduce((n, c) => n + (/[ -~｡-ﾟ]/.test(c) ? 0.55 : 1), 0));
            const ptsF = Math.max(1.6, Math.min(2.6, ch * 0.17)), ptsH = pbv.querySelector('.pbv-pts') ? ptsF * 1.7 : 0;
            // 表の字（まだ開いていないマス）: 一番長い字に合わせて盤全体でそろえる
            //   12字までは答えと同じく「横に少し詰めて1行」か「言葉の切れ目で2行」。問題文のような長い字は4行まで折り返す
            const seen = k > 0 && grid.clientHeight > 0, SQ = seen ? 0.7 : 1, lh = H - ptsH, items = []; // 測れない時（隠れたまま描く見本など）は詰めずに見積もる
            const labels = [...pbv.querySelectorAll('.pbv-panel:not(.stamped) .pbv-label')].map(e => {
                const t = e.textContent, L = len(t), short = L <= 12, two = short ? App.PanelBoard.halve(t) : null;
                const f1 = Math.min(lh / 1.22, W / (L * (short ? Math.max(0.8, SQ) : 1))), f2 = two ? Math.min(lh / 2.44, W / (Math.max(...two.map(len)) * Math.max(0.8, SQ))) : 0;
                let f = Math.max(f1, f2), n = 1;
                if (!short) for (let i = 2; i <= 4; i++) { const x = Math.min(W * 0.92 / Math.ceil(L / i), lh / (i * 1.22)); if (x > f) { f = x; n = i; } }
                return { e, L, short, two, f1, f, n };
            });
            const lf = Math.min(Math.max(o.fontPx * 1.15, H * 0.42 * rate), ...labels.map(x => x.f)) * (labels.length ? 1 : rate), ln = Math.max(2, ...labels.map(x => x.n));
            labels.filter(x => x.short).forEach(x => {
                if (x.f1 < lf && x.two) App.PanelBoard.twoLines(x.e, x.two);
                x.e.classList.add('is-short');
                items.push({ a: x.e, f: lf });
            });
            // 絵の下の名前: 絵より先に大きさを決め、盤全体でそろえる（絵は残りの高さいっぱい）。長い名前は言葉の切れ目で2行
            const names = [...pbv.querySelectorAll('.pbv-flab')].map(e => {
                const t = e.textContent, two = App.PanelBoard.halve(t), top = H * 0.27 * rate;
                const f1 = Math.min(top, W / (len(t) * SQ)), f2 = two ? Math.min(top * 0.72, W / (Math.max(...two.map(len)) * SQ)) : 0;
                return { e, two, f1, f: Math.max(f1, f2) };
            });
            const nf = Math.max(H * 0.1, Math.min(...names.map(x => x.f)));
            names.forEach(x => {
                if (x.f1 < nf && x.two) App.PanelBoard.twoLines(x.e, x.two);
                x.e.style.fontSize = `${nf.toFixed(2)}cqh`;
                items.push({ a: x.e, f: nf });
            });
            const v = { '--pbv-px': px, '--pbv-py': py, '--pbv-pt': py + ptsH, '--pbv-off': ptsF * 0.3, '--pbv-nof': ptsF, '--pbv-lf': lf, '--pbv-h': H };
            Object.keys(v).forEach(n => pbv.style.setProperty(n, `${v[n].toFixed(2)}cqh`));
            pbv.style.setProperty('--pbv-lines', String(ln));
            pbv.classList.add('pbv-fit');
            // 答え
            pbv.querySelectorAll('.pbv-panel:not(.stamped) .pbv-ans').forEach(a => {
                const p = a.parentElement, sub = p.querySelector('.pbv-sub'), hasSub = !!(sub && sub.textContent);
                const h = (p.querySelector('.pbv-img') ? H * 0.52 : H) - (p.querySelector('.pbv-pts') ? ptsH : 0);
                const sf = hasSub ? Math.max(1.8, Math.min(4, h * 0.29)) * rate : 0;
                const room = (s) => h - (s ? s * 1.15 + 0.2 : 0);
                const cap = Math.min(room(sf) / 1.12, W / 4.7, 11) * rate;
                const t = a.textContent, f1 = Math.min(cap, W / (len(t) * SQ));
                const two = App.PanelBoard.halve(t), sf2 = sf * 0.86;
                const f2 = two ? Math.min(cap, room(sf2) / 2.12, W / (Math.max(...two.map(len)) * SQ)) : 0;
                let use2 = f2 > f1 * 1.05, f = use2 ? f2 : f1, wrap = false;
                if (len(t) > 16) for (let i = 3; i <= 4; i++) { const x = Math.min(cap, room(sf2) / (i * 1.12), W * 0.94 / Math.ceil(len(t) / i)); if (x > f * 1.05) { f = x; wrap = true; } } // 文のような長い答えは3〜4行に折り返す
                if (wrap) use2 = true;
                if (use2 && !wrap) App.PanelBoard.twoLines(a, two);
                a.classList.toggle('is-wrap', wrap);
                a.style.fontSize = `${f.toFixed(2)}cqh`;
                if (sub) sub.style.fontSize = `${(use2 ? sf2 : sf).toFixed(2)}cqh`;
                if (!wrap) items.push({ a, f });
            });
            if (!seen) return;
            // 下の行（順位・見出し）は、入りきらない時に「…」の前に7割まで小さく
            const subs = [...pbv.querySelectorAll('.pbv-panel:not(.stamped) .pbv-ans ~ .pbv-sub')].map(e => ({ e, r: e.clientWidth / Math.max(1, e.scrollWidth) }));
            const sized = items.map(x => ({ ...x, w: x.a.offsetWidth / k }));
            subs.forEach(({ e, r }) => { if (r < 1) e.style.fontSize = `${(parseFloat(e.style.fontSize) * Math.max(0.7, r * 0.99)).toFixed(2)}cqh`; });
            sized.forEach(x => {
                if (!x.w || x.w <= W) return;
                const g = W / x.w; // 横だけ詰める。7割より細くなる分は字を小さく
                if (g < SQ) x.a.style.fontSize = `${(x.f * g / SQ).toFixed(2)}cqh`;
                x.a.style.transform = `scaleX(${Math.max(SQ, g).toFixed(3)})`;
            });
        },

        // パネル: 上にジャンルの色の帯、パネルの表は点。開いたパネルは暗くして答えを薄く
        renderPanelQuizBoard: function (mainText, pb, st, q, o) {
            const PB = App.PanelBoard;
            const panels = pb.panels || [];
            const L = PB.boardLayout(panels);
            const esc = o.esc;
            const fontPx = Math.max(2.4, Math.min(7, 44 / (L.rows + 0.6))) * o.sizeRate;
            const cell = (i) => {
                if (i === null) return '<div></div>';
                const p = panels[i];
                const opened = p.answer !== null && p.answer !== undefined;
                const isSel = pb.sel === i && !p.r;
                const flip = o.fresh && o.last.idx === i ? (o.last.ok || o.last.open ? ' pbv-flip bq-just' : ' pbv-shake') : '';
                const x = o.fresh && o.last.idx === i && !o.last.ok && !o.last.open ? '<span class="pbv-x">✕</span>' : '';
                if (opened) {
                    // 長い答えは小さく（パネルの横幅に収まるように）
                    const len = String(p.answer).length;
                    const ansSize = len <= 3 ? 0.8 : len <= 5 ? 0.6 : len <= 8 ? 0.45 : 0.36;
                    return `<div class="pbv-panel bq-done${p.r === 'ok' ? ' bq-ok' : ''}${p.c ? ' own' : ''}${flip}"${App.PanelBoard.ownStyle(p.c)}><span class="bq-ans" style="font-size:${ansSize}em;">${esc(p.answer)}</span>${p.by && p.r === 'ok' ? `<span class="bq-by">${esc(p.by)}</span>` : ''}${x}</div>`;
                }
                return `<div class="pbv-panel bq-face${isSel ? ' sel' : ''}${flip}"><span class="bq-pts">${esc(p.pts ?? '')}</span>${x}</div>`;
            };
            mainText.innerHTML = `
                <div class="pbv" style="--pb-accent:${o.accent}; --pb-text:${(q.design || {}).cTextColor || '#ffd23f'}; ${App.PanelBoard.vars(q.design || {})}">
                    <div class="pbv-theme">${esc(pb.theme || q.q || '')}</div>
                    <div class="pbv-grid bq-grid" style="grid-template-columns:repeat(${L.cols}, 1fr); grid-template-rows:auto repeat(${L.rows}, 1fr); font-size:${fontPx}cqh;">
                        ${L.cats.map((c, ci) => { const n = String(c || '').length * Math.max(1, L.cols / 5); const fs = n <= 6 ? '' : n <= 10 ? 'font-size:0.54em;' : n <= 16 ? 'font-size:0.46em;' : 'font-size:0.4em;'; return `<div class="bq-cat" style="${fs}"><span>${esc(c)}</span></div>`; }).join('')}
                        ${L.cells.map(row => row.map(cell).join('')).join('')}
                    </div>
                    ${this._pbQCard(pb, q, o.last || {}, esc)}
                    ${App.PanelBoard.legendHtml(pb, esc, 'pbv-legend')}
                </div>`;
            this._pbQFit(mainText);
        },
    },
};

// 出題者画面・モニターに足す
App.RoomStatus.bundle(App.PanelBoard.studio, ['startPanelBoard', 'pbJudge', 'pbPass', 'pbOpen', 'pbKeepTimeUp']); // 番が替わる時も、状態は1回で書く（room_status.js）
if (window.App.Studio) Object.assign(window.App.Studio, App.PanelBoard.studio);
// 「1つ戻る」— 判定とパスの前に控える（前は host_console.js で包もうとしていたが、読み込みがこのファイルより先で効かず、パネルでは第1問の頭まで戻っていた）
if (window.App.HostConsole && window.App.Studio) {
    window.App.HostConsole.wrap('pbJudge', function (ok) { return ok ? '〇の判定' : '✕の判定'; });
    window.App.HostConsole.wrap('pbPass', 'パス');
    window.App.HostConsole.wrap('pbOpen', '正解を表示');
}
if (window.App.Viewer) Object.assign(window.App.Viewer, App.PanelBoard.viewer);

// 作成画面のフック
(function hookCreatorForPanels() {
    const C = window.App.Creator;
    if (!C) return;
    const PB = App.PanelBoard;
    const wrap = (name, fn) => {
        const orig = C[name];
        if (typeof orig !== 'function') return;
        C[name] = function () {
            const r = orig.apply(this, arguments);
            try { const v = fn.call(this, r, arguments); if (v !== undefined) return v; } catch (e) { console.warn('panel_board hook', name, e); }
            return r;
        };
    };
    wrap('renderForm', function (_, args) { PB.afterRenderForm(this, args[0], args[1]); });
    wrap('getData', function (q) { return PB.fillData(q, false); });
    wrap('_readFormDataForPreview', function (q) { return PB.fillData(q, true); });
    wrap('init', function () { PB.active = false; PB.board = false; PB.numbered = false; });
    // 前に択一で作ったパネル指名の問題は、開く前に多答へ置き換える
    const origEdit = C.edit;
    if (typeof origEdit === 'function') {
        C.edit = function (index) {
            try { PB.migrate((window.App.Data.createdQuestions || [])[index]); } catch (e) { /* noop */ }
            return origEdit.apply(this, arguments);
        };
    }
    wrap('initWithType', function () { PB.active = false; PB.board = false; PB.numbered = false; });
    // 保存したセットを開く時も、前に開いたパネルの印を消してから読む
    // （消さないと、ふつうのセットまで「パネル」扱いになり、＋ 新しい問題・まとめて貼り付けが消えていた）
    const origLoad = C.loadSet;
    if (typeof origLoad === 'function') {
        C.loadSet = function () { PB.active = false; PB.board = false; PB.numbered = false; const r = origLoad.apply(this, arguments); keepBoard(this); return r; };
    }
    // PC: 盤面は1セットに1つなので、新しい問題の欄は出さずに、その盤面を開いたままにする
    //   （前は追加した時だけで、保存したセットを開くと2問目に空の「多答」が出ていた 2026-12-31）
    const keepBoard = (c) => {
        const CM = window.App.CreatorMobile;
        if (CM && CM.isMobile && CM.isMobile()) return;
        const i = (window.App.Data.createdQuestions || []).findIndex(q => PB.isBoard(q));
        if (i >= 0 && c.editingIndex === null) c.edit(i);
    };
    wrap('resetForm', function () { setTimeout(() => keepBoard(this), 0); }); // 追加・更新・やめるの後
    // パネルは1セット1盤面 — 盤面がもう有る時に「追加」はしない（直す時は一覧から開く）
    // 盤面のタイトル（問題文の欄）は空でもよい — 空なら「パネル」を入れてから保存する
    const fillTitle = () => {
        const t = document.getElementById('question-text');
        if ((PB.board || (PB.numbered && PB.active)) && t && !t.value.trim()) t.value = 'パネル'; // 陣取りモードも（2026-12-18）
    };
    const origAdd = C.add;
    if (typeof origAdd === 'function') {
        C.add = function () {
            const qs = window.App.Data.createdQuestions || [];
            if (PB.board && this.editingIndex === null && qs.some(q => PB.isBoard(q))) {
                window.App.Ui.showToast('パネルは1セットに1つの盤面です。盤面を直す時は一覧から開いてください');
                return;
            }
            fillTitle();
            const r = origAdd.apply(this, arguments);
            return r;
        };
    }
    const origUpdate = C.update;
    if (typeof origUpdate === 'function') {
        C.update = function () { fillTitle(); return origUpdate.apply(this, arguments); };
    }
})();

// ---------------------------------------------------------
// 解答者画面（player.js の updateUI から呼ぶ）
// ---------------------------------------------------------
// 表の字の大きさと段の高さを、盤全体でそろえて決める。labs はもう開いたマスの分も入れる（開くたびに字や段の大きさが変わらないように）
//   マスに収まる一番大きい字（16〜12px、狭いマスは11pxまで）。収まらない長い字は、切らずに段を高くして盤の中を動かして見る（5行まで）
function pbpFitLabels(box, labs) {
    const grid = box.querySelector('.pbp-grid'), tile = grid && grid.querySelector('.pbp-panel');
    if (!tile || !labs.length) return;
    // 折り返しは見積もらずに、同じ幅の見えないマスで測る（見積もりより折り返しが多く、長い問題が切れた 2026-12-29 持ち主）
    const probe = document.createElement('button');
    probe.className = 'pbp-panel has-label pbp-probe';
    probe.style.width = `${tile.getBoundingClientRect().width}px`;
    [...new Set(labs)].forEach(t => { const e = document.createElement('span'); e.className = 'pbp-label'; e.textContent = t; probe.appendChild(e); });
    grid.appendChild(probe);
    const cs = getComputedStyle(probe), pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), h = tile.clientHeight - pad;
    const min = probe.clientWidth < 90 ? 11 : 12;
    let f = 17, lines = 0;
    do {
        f--;
        probe.style.setProperty('--pbp-lf', `${f}px`);
        lines = Math.min(5, Math.max(...[...probe.children].map(e => Math.round(e.offsetHeight / (f * 1.3)))));
    } while (f > min && lines * f * 1.3 > h);
    probe.remove();
    box.style.setProperty('--pbp-lf', `${f}px`);
    box.style.setProperty('--pbp-lines', String(lines));
    grid.style.setProperty('--pbp-need', `${Math.ceil(lines * f * 1.3 + pad)}px`); // 全体のマス目を大きくする時も、この高さは残す（placePbMap）
    if (lines * f * 1.3 > h) grid.style.setProperty('--pbp-min', `${Math.ceil(lines * f * 1.3 + pad)}px`);
}
// 1対多の手書き（横長）: 書く板の上の端を、マス目の上の端にそろえる（帯・題・早押しの場所の高さを別に数えない。CSS の --pbw-top）
function placePbWrite() {
    const wr = document.getElementById('pbp-write'), map = document.querySelector('#player-panelboard.is-say .pbs-wrap');
    if (!wr || wr.hidden || !map) return;
    wr.style.setProperty('--pbw-top', `${Math.round(map.getBoundingClientRect().top - wr.parentElement.getBoundingClientRect().top)}px`);
}
// 解答者の盤（縦向き）の大きさ
//   多答: 盤の下に、今開いた答え（2行）と凡例1行の場所を残した高さまで。凡例が出ても増えても、マス目は変わらない
//   横8列から（全体のマス目を出す盤）: 全体のマス目は、段を低くして空いた分（72〜150px）。残りが盤の高さ
function placePbMap() {
    const box = document.getElementById('player-panelboard');
    if (!box) return;
    const wrap = box.matches('.is-say:not(.is-write)') ? box.querySelector('.pbs-wrap') : null, map = box.querySelector('.pb-map');
    if (wrap) ['--pbs-fit', '--pbs-h', '--pbs-cell'].forEach(k => wrap.style.removeProperty(k));
    if (map) map.style.removeProperty('--map-h');
    if (document.body.classList.contains('pl-mon') || window.innerWidth > window.innerHeight) return;
    const shown = map && map.offsetHeight, rows = (e) => parseInt(e.style.getPropertyValue('--rows')) || 1;
    const size = (free, need) => { const h = Math.round(Math.max(72, Math.min(150, free - need))); map.style.setProperty('--map-h', `${h}px`); return h; };
    if (wrap) {
        const lg = box.querySelector(':scope > .pbp-legend'), all = (lg ? lg.getBoundingClientRect().bottom + (parseFloat(getComputedStyle(lg).marginBottom) || 0) : wrap.getBoundingClientRect().bottom) - wrap.getBoundingClientRect().top;
        const LEGEND = 40, COUNT = 26, GAP = 14, NOW = 90, MIN = 44, g = wrap.querySelector('.pbs-map'), n = rows(g), gap = (n - 1) * 4;
        const free = all - LEGEND - GAP - NOW;
        const h = Math.max(120, Math.floor(free - (shown ? size(free - 6, n * 46 + gap) + 6 : COUNT)));
        wrap.style.setProperty('--pbs-h', `${h}px`);
        wrap.style.setProperty('--pbs-cell', `${Math.max(MIN, Math.floor((h - gap) / n))}px`);
        wrap.style.setProperty('--pbs-fit', `${Math.floor(h * (parseFloat(wrap.style.getPropertyValue('--pbs-ar')) || 1))}px`);
    } else if (shown && box.querySelector('.pbp-grid')) { // 手書きの多答は、全体のマス目も決まった高さ（下に書く板が続く）
        const g = box.querySelector('.pbp-grid'), n = rows(g), cat = g.querySelector('.pbp-cat'), px = (k) => parseFloat(getComputedStyle(g).getPropertyValue(k)) || 44, min = Math.max(px('--pbp-min'), px('--pbp-need'));
        size(g.offsetHeight + box.querySelector('.pb-strip').offsetHeight, n * (min + 2) + (n - 1) * 6 + (cat ? cat.offsetHeight + 6 : 0));
    }
}
window.addEventListener('resize', () => { placePbWrite(); placePbMap(); }); // 向きを変えた時
function renderPlayerPanelBoard(st, p) {
    let pb = st.pb || {};
    let box = document.getElementById('player-panelboard');
    if (!box) {
        box = document.createElement('div');
        box.id = 'player-panelboard';
        const gv = document.getElementById('player-game-view');
        const bar = document.getElementById('player-status-bar');
        gv.insertBefore(box, bar ? bar.nextSibling : gv.firstChild);
    }
    box.classList.remove('hidden');
    box.classList.toggle('is-write', !!pb.write);
    box.classList.toggle('is-say', !!pb.say && !pb.board);
    const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const panels = pb.panels || [];
    const picker = !pb.finished && pb.chooser === myPlayerId && (pb.sel === null || pb.sel === undefined);
    const say = !!pb.say; // 答えで開く: パネルは押さず、答えを口で言う
    const mine = (st.currentAnswerer === myPlayerId || picker) && !pb.finished;
    const out = p.isAlive === false || p.cleared;
    // 早押しのパネルは、ボタンの場所をいつも空けておく（押すと帯に替わって盤が約110px上がり、マスを押し間違えた 2026-12-31 持ち主）
    const buzzSeat = typeof roomConfig !== 'undefined' && !!roomConfig && roomConfig.mode === 'buzz' && !pb.finished;
    const buzzWon = buzzSeat && st.currentAnswerer === myPlayerId;
    let status;
    // 解答者画面の新しい型（2026-12-22）: 説明の文はやめて、ランプのように一言で
    if (pb.finished) status = '<div class="pbp-status">終了</div>';
    else if (picker) status = '<div class="pbp-status mine">パネルを選ぶ</div>';
    else if (pb.chooser && (pb.sel === null || pb.sel === undefined)) status = `<div class="pbp-status">${esc(pb.chooserName || '---')} さんが選択中</div>`;
    // 押した後は、ほかの形式と同じくボタンが金に光って「1」
    else if (buzzWon) status = '<div class="pbp-status is-buzz"><button type="button" class="pbp-buzz pl-lit" aria-label="早押しボタン" disabled><span class="pad-label is-num">1</span></button></div>';
    else if (mine) {
        // パネル（ボード）は番号がないので、ジャンルと点で伝える
        const selName = (i) => pb.board ? `${(panels[i] && panels[i].label) || ''} ${(panels[i] && panels[i].pts) ?? ''}点` : `${i + 1}番`;
        // 押したマスは、司会の画面から選んだ印が届く前でも帯に出す（前は〇✕のあとに1つ遅れて出た 2026-12-30 朝）
        const lp0 = window._pbLocalPick;
        if ((pb.sel === null || pb.sel === undefined) && lp0 && lp0.seq === pb.seq && Date.now() - lp0.at < 6000) pb = Object.assign({}, pb, { sel: lp0.idx });
        const hasSel = pb.sel !== null && pb.sel !== undefined;
        status = pb.board
            ? `<div class="pbp-status mine">あなたの番${hasSel ? `<small>${esc(selName(pb.sel))}</small>` : ''}</div>`
            : `<div class="pbp-status mine">あなたの番${hasSel && !App.PanelBoard.numLabel((panels[pb.sel] || {}).label) && (panels[pb.sel] || {}).label ? `<small>${esc(String(panels[pb.sel].label).slice(0, 16))}</small>` : ''}</div>`; // 番号は出さない（作る画面だけ 2026-12-29 持ち主）
    }
    else if (st.isBuzzActive && !out) status = `<div class="pbp-status is-buzz"><button type="button" class="pbp-buzz${p.buzzTime ? ' pl-lit' : ''}" aria-label="早押しボタン"${p.buzzTime ? ' disabled' : ''}></button></div>`;
    else status = `<div class="pbp-status">${st.currentAnswererName ? `${esc(st.currentAnswererName)} さんが解答中` : st.isNominateMode ? '指名待ち' : '待機中'}</div>`; // 前は「解答者を待っています」で、自分が解答者か分かりにくかった 2026-12-25 朝
    // 自分の判定の結果（前は不正解でも何も出なかった）
    const last = pb.last || {};
    if (last.pid === myPlayerId && !pb.finished) {
        const stp = (k) => (typeof PL !== 'undefined' ? PL.stamp(k) : '');
        const res = last.ok ? `<div class="pbp-res ok">${stp('good')}<b>正解</b><em>+${esc(last.pts ?? 0)}点</em>${last.flips ? `<small>${last.flips.length}枚裏返し</small>` : ''}</div>`
            : `<div class="pbp-res ng">${stp('bad')}<b>${last.timeout ? '時間切れ' : '不正解'}</b>${last.pts ? `<em>${esc(last.pts)}点</em>` : ''}</div>`;
        // 帯の中の左に出す（前は帯の上に1行足して、マス目と一覧が約66px下がり、次の人で戻った 2026-12-31 持ち主 はい）
        status = status.replace(/^<div class="(pbp-status[^"]*)">/, (m0, c) => `<div class="${c} has-res">${res}`);
    }
    const selP = pb.selQ && pb.sel !== null && pb.sel !== undefined ? panels[pb.sel] : null;
    // 見出しの画像: 盤を始めた時に1回だけ届く（rooms/{id}/pbFace）。届いたら描き直す
    const FK = pb.faceKey;
    if (FK && (!window._pbFace || window._pbFace.key !== FK) && window._pbFaceAsk !== FK && window.db && myRoomId) {
        window._pbFaceAsk = FK;
        window.db.ref(`rooms/${myRoomId}/pbFace`).once('value').then(sn => {
            const v = sn.val();
            if (v && v.key === FK) { window._pbFace = v; if (window._pbLastArgs) renderPlayerPanelBoard(...window._pbLastArgs); }
            else window._pbFaceAsk = null;
        }).catch(() => { window._pbFaceAsk = null; });
    }
    window._pbLastArgs = [st, p];
    const faceOf = (i) => (FK && window._pbFace && window._pbFace.key === FK && window._pbFace.img && window._pbFace.img[i]) || null;
    // ---- 開いたマスと「押すと答え」（全部の形で1つ。2027-01-01 持ち主「座標だけ示されて、そこ押すとなんだったか表示する形」）
    //   開いたマスは場所と色だけ。中に字を入れるとマスが小さい盤で切れるので、中身のある開いたマスはどこでも作らない（openCell だけが描く）
    //   押すと、その答えを盤の外に出す（盤は動かさない）。開いていないマスの答えはまだ届いていない
    const has = (v) => v !== null && v !== undefined && v !== '';
    const isOpen = (pp) => !!pp && !pp.blank && (pp.r === 'ok' || pp.r === 'closed' || has(pp.answer));
    const openIdx = panels.map((pp, i) => (isOpen(pp) ? i : -1)).filter(i => i >= 0);
    // 出す答え: [名前, 括弧の中]。「済」「正解」のルールで答えが届かないマスは、見出しと判
    const ansOf = (pp) => has(pp.answer) ? App.PanelBoard.splitAns(pp.answer) : has(pp.label) && !App.PanelBoard.numLabel(pp.label) ? [String(pp.label), pp.stamp || ''] : [pp.stamp || '', ''];
    // 押したマス（i が null は「閉じた」）。次のマスが開いたら忘れる
    const tapKey = `${st.qIndex}|${pb.theme || ''}|${panels.length}|${openIdx.length}`;
    if (window._pbTap && window._pbTap.key !== tapKey) window._pbTap = null;
    // 押す前は、今開いたマスの答え（答えの一覧がある多答は、一覧の一番上に出ている）
    const fresh = !(say && !pb.board) && !pb.finished && openIdx.includes(last.idx) && has(panels[last.idx].answer) ? last.idx : null;
    const shown = window._pbTap ? window._pbTap.i : fresh;
    const openCell = (pp, i, cls) => `<i class="${cls} is-open${pp.r ? ` ${pp.r}` : ''}${pp.c ? ' own' : ''}${shown === i ? ' is-pick' : ''}" data-i="${i}" role="button" aria-label="${i + 1} ${App.PanelBoard.esc(ansOf(pp)[0])}"${App.PanelBoard.ownStyle(pp.c)}></i>`;
    const tipHtml = () => {
        if (shown === null || !isOpen(panels[shown])) return '';
        const [a, sub] = ansOf(panels[shown]);
        return a ? `<div class="pbs-tip${window._pbTap ? '' : ' is-fresh'}"><b>${esc(a)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>` : '';
    };
    const ptsOn = (pp) => !pb.board && !pb.countScore && has(pp.pts) && !isNaN(Number(pp.pts));
    const btn = (pp, i) => {
        if (pp.blank) return '<div class="pbp-blank"></div>'; // 空きのマス（陣取り）— 薄い四角
        if (isOpen(pp)) return openCell(pp, i, 'pbp-panel');
        // 押したマスは、司会者の画面から選んだ印が届く前でも金の枠を残す（前は2〜5秒消えていた 2026-12-25 朝）
        const lp = window._pbLocalPick;
        const selIdx = pb.sel !== null && pb.sel !== undefined ? pb.sel : (lp && mine && lp.seq === pb.seq && Date.now() - lp.at < 6000 ? lp.idx : null);
        const sel = selIdx === i;
        // 表の字が番号だけのマスは何も出さない（番号は作る画面だけ）
        const lab = App.PanelBoard.numLabel(pp.label) ? '' : (pp.label || '');
        const face = pb.board ? esc(pp.pts ?? '') : esc(lab);
        // 表の字があるマスは文章が主役、番号は左上に小さく（前は大きな番号がマスの大半を取り、文章が「…」で切れた 2026-12-26 持ち主「本末転倒」）
        const hasLabel = !pb.board && !say && !!lab;
        const fi = !pb.board && !say ? faceOf(i) : null;
        return `<button type="button" class="pbp-panel ${sel ? 'sel' : ''}${hasLabel ? ' has-label' : ''}${fi ? ' has-fimg' : ''}" data-i="${i}" ${!mine || say ? 'disabled' : ''}>
            ${ptsOn(pp) ? `<span class="pbp-pts">${esc(pp.pts)}点</span>` : ''}
            ${fi ? `<span class="qimg-slot pbp-fslot"><img class="pbp-fimg" src="${fi}" alt=""></span>` : ''}<span class="pbp-label">${face}</span>
        </button>`;
    };
    let gridHtml, map = '';
    const mapOf = (order, cols, sel) => App.PanelBoard.mapHtml(order.map(i => i === null ? { no: true } : { c: (panels[i] || {}).c || ((panels[i] || {}).r === 'ok' ? 'var(--pl-gold2, #e8c76f)' : (panels[i] || {}).r ? 'rgba(255, 255, 255, 0.08)' : ''), on: sel === i }), cols); // 字のない全体のマス目（横8列から）
    if (say && !pb.board) {
        // 答えを開ける: 盤のマス目を大きく（2026-12-26 持ち主が案Yを選んだ。前は小さな点の地図で押しにくかった）
        //   開いたマスは取った人の色。押すと、その答えをマス目の下に出す（開いていないマスの答えはまだ届いていない）
        //   自分の番は、開けたいマスを押すと金の枠（狙い）— 司会とモニターにも出る。答えは口で言い、開くのは言った答えのマス
        const cols = pb.lineCols || Math.min(7, pb.cols || App.PanelBoard.cols(panels.length));
        const key = `${pb.theme || ''}|${panels.length}`;
        const mem = (window._pbSayOrder && window._pbSayOrder.key === key) ? window._pbSayOrder : (window._pbSayOrder = { key, list: [] });
        mem.list = mem.list.filter(i => openIdx.includes(i));
        openIdx.forEach(i => { if (!mem.list.includes(i) && i !== last.idx) mem.list.push(i); });
        if (openIdx.includes(last.idx) && mem.list[mem.list.length - 1] !== last.idx) { mem.list = mem.list.filter(i => i !== last.idx); mem.list.push(last.idx); }
        const total = panels.filter(pp => pp && !pp.blank).length;
        // 狙い: 司会の画面から届いた印。届く前は押したマス（6秒まで）
        const la = window._pbLocalAim;
        const aim = pb.aim !== null && pb.aim !== undefined ? pb.aim : (la && mine && la.seq === pb.seq && Date.now() - la.at < 6000 ? la.idx : null);
        const dots = panels.map((pp, i) => pp && pp.blank ? '<i class="pbs-dot is-blank"></i>'
            : isOpen(pp) ? openCell(pp, i, 'pbs-dot on')
                : `<i class="pbs-dot${aim === i ? ' is-aim' : ''}${mine ? ' can-aim' : ''}" data-i="${i}" role="button" aria-label="${i + 1}"></i>`).join('');
        const rows = mem.list.slice().reverse().map((i, k) => {
            const pp = panels[i] || {};
            const [a, sub] = ansOf(pp);
            return `<div class="pbs-row${k === 0 ? ' is-new' : ''}${a.length > 14 ? ' is-long' : ''}${shown === i ? ' is-pick' : ''}" data-i="${i}"${App.PanelBoard.ownStyle(pp.c)}>${pp.c ? '<span class="pbs-own"></span>' : ''}<b>${esc(a)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
        }).join('');
        const nr = Math.ceil(panels.length / cols);
        map = mapOf(panels.map((_, i) => i), cols, aim);
        gridHtml = `<div class="pbs-wrap" style="--pbs-ar:${(cols / nr).toFixed(4)}"><div class="pbs-top"><div class="pbs-map${App.PanelBoard.bigCls(cols, nr)}" style="${App.PanelBoard.colsCss(cols)} --rows:${nr}; --pbs-w:${cols * 60}px">${dots}</div>`
            + `<div class="pb-strip">${map}<div class="pbs-count"><b>${openIdx.length}</b><span>/ ${total}</span></div></div></div>`
            + tipHtml() + `<div class="pbs-list">${rows}</div></div>`;
    } else if (pb.board) {
        // パネル: ジャンルの帯の下に、点の小さい順
        const L = App.PanelBoard.boardLayout(panels);
        map = mapOf(L.cells.flat(), L.cols, pb.sel);
        gridHtml = `<div class="pbp-grid is-board${L.cols >= 6 ? ' is-many' : ''}${App.PanelBoard.bigCls(L.cols, L.cells.length)}" style="--rows:${L.cells.length}; grid-template-rows:max-content; ${App.PanelBoard.colsCss(L.cols)}">${L.cats.map((c) => `<div class="pbp-cat">${esc(c)}</div>`).join('')}${L.cells.map(row => row.map(i => i === null ? '<div></div>' : btn(panels[i], i)).join('')).join('')}</div>`;
    } else {
        const pic = panels.some((pp, i) => pp && !pp.blank && faceOf(i)); // 表に画像がある盤は、段を低くしすぎない（字の盤の段は pbpFitLabels が決める）
        const cols = pb.lineCols || Math.min(App.PanelBoard.phoneCap(6), pb.cols || App.PanelBoard.cols(panels.length)), nr = Math.ceil(panels.length / cols);
        map = mapOf(panels.map((_, i) => i), cols, pb.sel);
        gridHtml = `<div class="pbp-grid${pic ? ' has-pic' : ''}${panels.some(pp => pp && !pp.blank && ptsOn(pp)) ? ' has-pts' : ''}${App.PanelBoard.bigCls(cols, nr)}" style="--rows:${nr}; ${App.PanelBoard.colsCss(cols)}">${panels.map((pp, i) => btn(pp, i)).join('')}</div>`;
    }
    // マスを並べた盤は、下に答えと凡例の場所をいつも空けておく（出ても盤は動かない）
    const legend = App.PanelBoard.legendHtml(pb, esc, 'pbp-legend');
    const grid = !(say && !pb.board);
    // 答えを開ける（前の多答）の題は問題文なので、モニターありの時は出さない（ほかの形式と同じ。2026-12-30 朝 持ち主）
    const venue = say && !pb.board && !(st.playMode === 'phone' || st.playerMonitor);
    const scrolls = ['.pbp-grid', '.pbs-map', '.pbs-list'], tops = scrolls.map(q => (box.querySelector(q) || {}).scrollTop || 0); // 描き直しても、動かした所のまま
    const left = (box.querySelector('.is-half') || {}).scrollLeft || 0;
    box.innerHTML = `
        ${venue ? '' : `<div class="pbp-theme">${esc(pb.theme || '')}</div>`}
        ${buzzSeat ? `<div class="pbp-seat">${status}</div>` : status}
        ${selP ? `<div class="pbp-q">${pb.board ? `<b>${esc(selP.label || '')} ${esc(selP.pts ?? '')}点</b>` : selP.label ? `<b>${esc(selP.label)}</b>` : ''}${esc(pb.selQ)}</div>` : ''}
        ${gridHtml}
        ${grid ? `<div class="pbp-foot"><div class="pb-strip">${map}<div class="pbp-ans">${tipHtml()}</div></div>${legend || '<div class="pbp-legend"></div>'}</div>` : legend}`;
    pbpFitLabels(box, say || pb.board ? [] : panels.filter((pp, i) => pp && !pp.blank && pp.label && !App.PanelBoard.numLabel(pp.label) && !faceOf(i)).map(pp => String(pp.label)));
    placePbMap();
    scrolls.forEach((q, k) => { const e = tops[k] && box.querySelector(q); if (e) e.scrollTop = tops[k]; });
    if (map) App.PanelBoard.mapWire(box.querySelector('.pb-map'), box.querySelector('.is-half'), left);
    // 見出しの画像の縦横比（--qr）— 絵の大きさの入れ物で角を丸く（モニターと同じ）
    box.querySelectorAll('.pbp-fslot .pbp-fimg').forEach(img => {
        const ratio = () => { if (img.naturalWidth && img.naturalHeight) img.style.setProperty('--qr', (img.naturalWidth / img.naturalHeight).toFixed(4)); };
        if (img.complete) ratio(); else img.addEventListener('load', ratio, { once: true });
    });
    // 1対多の手書き: 自分の番の時だけ、盤の下に書く板と送信（板は描き直しても消えないよう、盤の外に1つだけ作る 2026-12-29）
    let wr = document.getElementById('pbp-write');
    const canWrite = !!pb.write && mine && !pb.finished && typeof createHandwritingCanvas === 'function';
    if (canWrite && !wr) {
        wr = document.createElement('div');
        wr.id = 'pbp-write';
        const pad = createHandwritingCanvas();
        wr.appendChild(pad.el);
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn-primary btn-block pbp-send';
        send.textContent = '送信';
        send.onclick = () => {
            if (!pad.hasDrawn()) return;
            // 解答者が書けるのは pbPick（データベースの決まり）。司会が受け取って pbAnswer に移す
            window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/pbPick`).set({ ink: pad.getDataUrl(), t: firebase.database.ServerValue.TIMESTAMP });
            pad.clear();
        };
        // 消すと送信は1行に（手書きの答えの板と同じ形 — player.js の hw-actions）
        const actions = document.createElement('div');
        actions.className = 'hw-actions';
        const clearBtn = pad.el.querySelector('button');
        if (clearBtn) actions.appendChild(clearBtn);
        actions.appendChild(send);
        wr.appendChild(actions);
        if (typeof bindDrawSend === 'function') bindDrawSend(pad, send);
        box.after(wr);
        requestAnimationFrame(() => pad.initSize());
    }
    if (wr) { wr.hidden = !canWrite; if (wr.previousElementSibling !== box) box.after(wr); placePbWrite(); }
    // 書いている間は、開いた答えと凡例を板と「送信」の下へ（前は一覧が伸びるほど「送信」が画面の下へ押し出された）。横向きは出さない（一覧の場所に板が入る）
    let below = document.getElementById('pbp-below');
    if (canWrite) {
        if (!below) { below = document.createElement('div'); below.id = 'pbp-below'; }
        below.replaceChildren(...box.querySelectorAll('.pbs-list, .pbp-legend'));
        wr.after(below);
    } else if (below) below.remove();
    if (typeof renderAnswerClock === 'function') renderAnswerClock(st); // 帯を描き直したので、答える時間を帯の中へ
    box.querySelectorAll('button.pbp-panel:not([disabled])').forEach(b => { // 開いたマス（i）は選べない
        b.onclick = () => {
            // 印を先に覚えてから送る（送るとすぐ描き直されるので、前は押したマスの金の枠が消えていた 2026-12-30 朝）
            const i = parseInt(b.dataset.i);
            window._pbLocalPick = { idx: i, seq: pb.seq, at: Date.now() };
            window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/pbPick`).set({ idx: i, t: firebase.database.ServerValue.TIMESTAMP });
            box.querySelectorAll('.pbp-panel').forEach(x => x.classList.toggle('sel', Number(x.dataset.i) === i));
        };
    });
    const show = (i) => {
        window._pbTap = { key: tapKey, i: i === shown ? null : i };
        renderPlayerPanelBoard(st, p);
    };
    // 多答: 自分の番に、開いていないマスを押すと狙い（players/{id}/pbPick に aim を付けて送る）
    const aimAt = (i) => {
        window._pbLocalAim = { idx: i, seq: pb.seq, at: Date.now() };
        window.db.ref(`rooms/${myRoomId}/players/${myPlayerId}/pbPick`).set({ idx: i, aim: true, t: firebase.database.ServerValue.TIMESTAMP });
        box.querySelectorAll('.pbs-dot').forEach(x => x.classList.toggle('is-aim', Number(x.dataset.i) === i));
    };
    box.onclick = (e) => {
        if (e.target.closest('.pbp-seat')) return; // 早押しのボタン
        const cell = e.target.closest('.is-open, .pbs-row');
        if (cell) return show(parseInt(cell.dataset.i));
        const dot = e.target.closest('.can-aim');
        if (dot) return aimAt(parseInt(dot.dataset.i));
        if (e.target.closest('button.pbp-panel:not([disabled])')) return; // 選ぶマス（上の onclick）
        if (shown !== null) show(null);
    };
    if (canWrite) below.onclick = box.onclick; // 板の下に移した一覧も、押すとその答え
    const bz = box.querySelector('.pbp-buzz');
    if (bz) bz.onclick = () => { const real = document.getElementById('player-buzz-btn'); if (real) { real.disabled = false; real.click(); } bz.disabled = true; bz.classList.add('pl-lit'); };
}

// 「新しいセット」のパネルの札の名前
document.querySelectorAll('[data-panel-form]').forEach(e => { e.textContent = App.PanelBoard.formName(e.dataset.panelForm); });
