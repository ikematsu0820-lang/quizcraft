/* =========================================================
 * qa_cells.js — 一問一答の問題を、パネルのマスに入れる（1対1・ジャンル×点）
 *
 *   2026-12-31 持ち主「一問一答で作った問題を持ってくることもできる仕様に」（作った後に流用したい）。
 *   一問一答の項目がマスのどこへ行くかは FIELDS の1か所だけ。空いているマスに順に入れる動きも fillList / fillGenres の1か所だけ。
 *   「他セットから追加」（set_merge.js）・「別のセットへ」（set_send.js・set_pick.js）・パネルの「まとめて貼り付け」（panel_board.js）が同じ物を使う。
 *   一問一答に項目を足したら FIELDS にも足す（dev/tests/qa_cells.js が、表に無い項目を見つけて落ちる）。
 * =======================================================*/

window.App = window.App || {};

App.QaCells = {
    // to: マスの項目 / no: マスに置く所が無い物の名前（写す前に「写らない」と出す） / {}: 盤かセットで決める物（点・見た目・時間など）
    FIELDS: {
        q: { to: 'pq' }, correct: { to: 'answer' }, image: { to: 'img' }, title: { to: 'label', no: '見出し' }, // 見出しはジャンル×点には置く所が無い
        commentary: { no: '解説' }, publicRate: { no: '世間の正解率' }, revealStyle: { no: '正解の表示方法' }, imgReveal: { no: '画像の見せ方' },
        themeId: { no: 'テーマ' }, bgImage: { no: '背景' }, qNumText: { no: '第○問の文字' }, wiki: { no: 'Wiki検索' },
        type: {}, cImg: {}, steps: {}, points: {}, loss: {}, timeLimit: {}, design: {}, layout: {}, align: {}, cAlign: {}, specialMode: {}, tpCell: {},
    },
    MAX_ROWS: 10, // 縦×横で決められる一番大きい数（panel_board.js sizeRow）

    _none: function (v) { return v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length); },
    _answers: function (q) {
        const a = q.correct;
        return (Array.isArray(a) ? a : a && typeof a === 'object' ? Object.values(a) : [a]).filter(x => !this._none(x)).map(String);
    },
    // 一問一答の1問 → マス1つ分。kind は one（1対1）か board（ジャンル×点）
    toCell: function (q, kind) {
        const c = { label: '', pq: '', answer: '', pts: '' };
        Object.entries(this.FIELDS).forEach(([k, f]) => {
            if (!f.to || (f.to === 'label' && kind === 'board')) return;
            const v = k === 'correct' ? this._answers(q)[0] : q[k];
            if (!this._none(v)) c[f.to] = v;
        });
        return c;
    },
    // その問題の、写らない物の名前
    lost: function (q, kind) {
        const out = [];
        Object.keys(q || {}).forEach(k => {
            if (this._none(q[k])) return;
            const f = this.FIELDS[k];
            if (!f) out.push('ほかの設定');
            else if (f.no && !(f.to && kind !== 'board')) out.push(f.no);
        });
        if (this._answers(q || {}).length > 1) out.push('別解');
        return [...new Set(out)];
    },
    // まとめて: 「解説 2問・別解 1問」
    lostLine: function (qs, kind) {
        const n = new Map();
        qs.forEach(q => this.lost(q, kind).forEach(t => n.set(t, (n.get(t) || 0) + 1)));
        return [...n].map(([t, k]) => `${t} ${k}問`).join('・');
    },

    // ---- マスに入れる ----
    // 空き = 問題文・正解・画像のどれも無いマス（見出しや点だけ書いたマスは、それを残して入れる）
    empty: function (p) { return !p || !(String(p.pq || '').trim() || String(p.answer || '').trim() || p.img); },
    put: function (p, c) {
        const out = Object.assign({}, p);
        delete out.blank;
        out.pq = c.pq || ''; out.answer = c.answer || '';
        if (c.img) out.img = c.img;
        if (!String(out.label || '').trim()) out.label = c.label || '';
        if (this._none(out.pts)) out.pts = this._none(c.pts) ? '' : c.pts;
        return out;
    },
    // 1対1: 空いているマスから順に。足りなければ行を増やす（10行まで）。size は PanelBoard.boardSize の形
    //   戻り値 { panels, rows, put: 入れたマスの番号, left: 入らなかった数 }
    fillList: function (panels, cells, size) {
        const PB = window.App.PanelBoard, list = (panels || []).slice(), hole = PB.BLANK;
        let rows = size.rows;
        const put = [];
        const pad = () => { list.push(...PB.fill(list, Object.assign({}, size, { rows })).slice(list.length)); }; // 盤の形は panel_board.js
        if (!list.length) pad(); // 中身を入れ替える時も、盤の形はそのまま
        let k = 0;
        for (const c of cells) {
            while (k < list.length && !this.empty(list[k])) k++;
            if (k >= list.length) {
                if (size.auto) { if (list.length >= 100) break; list.push(hole()); }
                else {
                    if (list.length >= rows * size.cols) { if (rows >= this.MAX_ROWS) break; rows = Math.max(rows, Math.ceil(list.length / size.cols)) + 1; }
                    pad();
                }
            }
            list[k] = this.put(list[k], c);
            put.push(k);
        }
        return { panels: list, rows, put, left: cells.length - put.length };
    },
    // ジャンル×点: ジャンルの上から下へ（start のジャンルから）、空いているマスに。点はマスのまま。盤の形は変えない
    //   cells に genre があれば（まとめて貼り付け）、そのジャンルのその点のマスへ。無ければ足す
    fillGenres: function (genres, cells, start) {
        const gs = (genres || []).map(g => Object.assign({}, g, { items: (g.items || []).slice() }));
        const slots = [];
        gs.forEach((_, n) => { const g = (n + (start || 0)) % gs.length; gs[g].items.forEach((it, i) => { if (this.empty(it)) slots.push([g, i]); }); });
        const put = [];
        cells.forEach(c => {
            if (c.genre === undefined) {
                const at = slots.shift();
                if (at) { gs[at[0]].items[at[1]] = this.put(gs[at[0]].items[at[1]], c); put.push(at); }
                return;
            }
            let g = gs.findIndex(x => String(x.name || '').trim() === c.genre);
            if (g < 0) { gs.push({ name: c.genre, items: [] }); g = gs.length - 1; }
            let i = gs[g].items.findIndex(it => this.empty(it) && String(it.pts ?? '') === String(c.pts ?? ''));
            if (i < 0) { gs[g].items.push({ pts: c.pts, pq: '', answer: '' }); i = gs[g].items.length - 1; }
            gs[g].items[i] = this.put(gs[g].items[i], c);
            put.push([g, i]);
        });
        return { genres: gs, put, left: cells.length - put.length };
    },
    // 入る数（書く前に出す）: blank は今の空き、max は行を増やした時まで
    room: function (panels, size) {
        const n = (panels || []).length;
        if (size.auto) return { blank: panels.filter(p => this.empty(p)).length, max: 100 - n + panels.filter(p => this.empty(p)).length };
        const total = Math.max(n, size.rows * size.cols), used = panels.filter(p => !this.empty(p)).length;
        return { blank: total - used, max: Math.max(total, this.MAX_ROWS * size.cols) - used };
    },

    // ---- 盤とセットの見分け ----
    // 問題の盤の形: board（ジャンル×点）／one（1対1）／many（多答）／空（パネルではない）
    kindOf: function (q) {
        const PB = window.App.PanelBoard;
        if (!q) return '';
        if (PB.isBoard(q)) return 'board';
        return PB.is(q) ? (q.panelSay ? 'many' : 'one') : '';
    },
    // セットの形（1つでも 1対1 があれば one）。一覧の札 saved_sets_meta.panel
    formOf: function (qs) {
        const ks = (qs || []).map(q => this.kindOf(q)).filter(Boolean);
        return ks.find(k => k === 'board') || ks.find(k => k === 'one') || ks[0] || '';
    },
    // 入れる盤: 最後の盤。1対1で空きが無ければ -1（新しい盤）
    boardAt: function (qs, sizeOf) {
        for (let i = qs.length - 1; i >= 0; i--) {
            const k = this.kindOf(qs[i]);
            if (k === 'board') return i;
            if (k === 'one') { const s = sizeOf(qs[i]); return s.auto || this.room(qs[i].panels || [], s).blank ? i : -1; }
        }
        return -1;
    },

    // 保存してあるパネルのセット item に picked（一問一答）を入れた形を作る（書き込まない。set_send.js plan から）
    //   戻り値 { up: 書く所と中身, back: 元の中身, all: 入れた後の問題, put: 入れた数, left: 入らなかった問題, lost } か null（入れられる盤が無い）
    plan: function (item, picked) {
        const PB = window.App.PanelBoard;
        const raw = item.questions || [];
        const ent = (Array.isArray(raw) ? raw.map((q, i) => [i, q]) : Object.keys(raw).map(k => [Number(k), raw[k]])).filter(([i, q]) => !isNaN(i) && q).sort((a, b) => a[0] - b[0]);
        const qs = ent.map(([, q]) => q);
        const kind = this.formOf(qs);
        if (kind !== 'one' && kind !== 'board') return null;
        const cells = picked.map(q => this.toCell(q, kind));
        const all = qs.map(q => Object.assign({}, q));
        const up = {}, back = {};
        const set = (path, v, old) => { up[path] = v === undefined ? null : v; back[path] = old === undefined ? null : old; };
        const sizeOf = (q) => PB.boardSize(q.design || item.design || {}, item.config || {}, q);
        let k = this.boardAt(all, sizeOf), n;
        if (kind === 'board') {
            const r = this.fillGenres(PB.alignRows(PB.genresFrom(all[k].panels || [])), cells, 0);
            n = r.put.length;
            all[k] = PB.seal(Object.assign({}, all[k], { panels: PB.panelsOf(r.genres) }));
        } else {
            const last = all.filter(q => this.kindOf(q) === 'one').pop();
            const fresh = k < 0;
            // 空きのない盤だけのセットは、同じ形の新しい盤に
            const base = fresh ? ['type', 'panel', 'panelFront', 'layout', 'align', 'cAlign', 'design', 'points', 'loss', 'timeLimit', 'specialMode', 'panelShape'].reduce((o, f) => { if (last[f] !== undefined) o[f] = last[f]; return o; }, { q: 'パネル', panels: last.panelShape ? last.panels.map(() => PB.BLANK()) : [] }) : PB.modern(all[k]);
            const size = sizeOf(base);
            const r = this.fillList(base.panels, cells, size);
            n = r.put.length;
            const q = PB.seal(Object.assign({}, base, { panels: r.panels, panelFront: PB.frontOf(base) }));
            if (fresh) {
                const at = ent[ent.length - 1][0] + 1;
                all.push(q);
                set(`questions/${at}`, q);
            } else all[k] = q;
            // 行を増やしたら、セットの縦×横も（見た目はセットで1つ。どの問題にも同じ物が入っている）
            if (!size.auto && !size.own && r.rows !== size.rows) {
                all.forEach((x, i) => {
                    const d = x.design || {};
                    x.design = Object.assign({}, d, { gridRows: r.rows, gridCols: size.cols });
                    if (i < ent.length) { set(`questions/${ent[i][0]}/design/gridRows`, r.rows, d.gridRows); set(`questions/${ent[i][0]}/design/gridCols`, size.cols, d.gridCols); }
                });
                const d = item.design || {};
                set('design/gridRows', r.rows, d.gridRows); set('design/gridCols', size.cols, d.gridCols);
            }
        }
        if (k >= 0) PB.SEALED.forEach(f => { if (all[k][f] !== undefined || qs[k][f] !== undefined) set(`questions/${ent[k][0]}/${f}`, all[k][f], qs[k][f]); });
        return { up, back, all, put: n, left: picked.slice(n), lost: this.lostLine(picked.slice(0, n), kind) };
    },
};
