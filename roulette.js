/* =========================================================
 * roulette.js — 予想の「ルーレット」
 *
 *   盤（2026-12-31 持ち主「こういう風になってて、気になるところ押すみたいな方がピンとくる」）は表。問題ごとに1つ持つ
 *     q.rlBoard = { b: [{ x: 倍率, r: 行, c: 列, w: [言葉…], s: 1 }] }   w は左上から右へ r×c 個（書いていないマスは ''）
 *                 s … 前の段の右に並ぶ段（1行を ×20・×30・×100 に分ける形）
 *     q.correct = '段:マス,段:マス'   当たりのマス（何個でも）
 *     答え      = '段:マス'          players/…/bet は賭けた点
 *   盤の形・当たり・倍率を読むのは grid(q) だけ、盤を描くのは boardHtml だけ。作る画面（roulette_edit.js・panel_cell.js）・
 *   解答者・司会者・モニター・「？」の配点（rule_card.js）・点の計算（rank_pick.js）は、どれもここから読む。
 *   dev/tests/rl_board.js が、全部の画面の盤と点が同じかを見張る。
 *
 *   前の盤（q.rlBoard の無い問題）は今までのまま遊べるように残してある（盤はセットに1つ conf.rlText、正解は項目1つ）
 *     # 段の名前 点      … 段（点は「決まった点」の時の点。持ち点を賭ける時は倍率を当たりにくさから出す）
 *     まとまり: 項目 項目 …  … その段の張れる所（同じ項目が別の段の別のまとまりに入ってもよい — 赤黒と奇数偶数）
 *     項目 項目 …         … 名前の無い行は、項目1つずつが張れる所
 *     段の下に何も無い時    … 盤の全部の項目が1つずつ張れる所
 *   答え: '段の番号:まとまりの名前'（例 '1:東北'）
 * =======================================================*/
window.App = window.App || {};

App.Roulette = {
    // ---------------------------------------------------------
    // 盤（表）
    // ---------------------------------------------------------
    MAX: { r: 12, c: 8, b: 16 },
    COLS: [1, 2, 4, 8], // 1段の横の数。半分ずつなので、どの段とも縦の線がそろう
    // 新しい問題の盤（白紙）
    BLANK: [[2, 1, 1], [3, 1, 2], [5, 2, 4], [10, 1, 4]],
    isGrid: function (q) { return !!(q && q.rp === 'rl' && q.rlBoard); },
    list: function (v) { return Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []; },
    // 盤を読む → { blocks: [{ i, x, rows, cols, cells: [{ id, t, hit, red }] }], lines: [[段…]], cells, hits }
    //   遊ぶ盤は、書いていない段と、段の下・1行の段の右の空きを落とす。all … 作る画面（書いていないマスも全部）
    grid: function (q, all) {
        const src = this.list(q && q.rlBoard && q.rlBoard.b), key = JSON.stringify([src, q && q.correct, !!all]);
        if (this._grid && this._grid.key === key) return this._grid.g;
        const hit = new Set(String((q && q.correct) || '').split(',').filter(Boolean));
        const full = all || !src.some(b => this.list(b.w).some(t => String(t ?? '').trim())); // まだ何も書いていない盤は、白紙の形のまま見せる
        const raw = [];
        src.forEach((b, i) => {
            if (!raw.length || !b.s) raw.push([]);
            const w = this.list(b.w).map(t => String(t ?? '').trim()), r = Math.max(1, Number(b.r) || 1), c = Math.max(1, Number(b.c) || 1), M = this.MAX.c;
            raw[raw.length - 1].push(c > M ? { i, x: this.rate(b.x), r: Math.ceil(r * c / M), c: M, w } : { i, x: this.rate(b.x), r, c, w }); // 横が8より多い段は、8つずつ折り返す（マスの番号は同じ）
        });
        // 並んだ倍率が合わせて8マスより多い段は、倍率ごとに別の段にする
        const rows0 = raw.flatMap(l => (l.reduce((n, b) => n + b.c, 0) > this.MAX.c ? l.map(b => [b]) : [l]));
        const used = (b) => b.w.reduce((n, t, k) => (t ? Math.floor(k / b.c) + 1 : n), 0);
        const kept = [];
        let top = 0;
        rows0.forEach(l => {
            const sum = l.reduce((n, b) => n + b.c, 0), c = this.COLS.find(n => n >= sum);
            const rows = Math.max(...l.map(b => (full ? b.r : used(b)))); // 遊ぶ盤は、書いていない下の行だけを落とす（横の数と幅は作る画面のまま）
            if (!rows) return;
            let left = 0;
            const line = l.map((b, n) => {
                const cols = b.c + (n === l.length - 1 ? c - sum : 0);
                const cells = Array.from({ length: rows * cols }, (_, at) => {
                    const y = Math.floor(at / cols), x = at % cols, k = y * b.c + x, on = x < b.c && y < b.r, t = (on && b.w[k]) || '';
                    return { id: on ? `${b.i}:${k}` : '', b: b.i, k: on ? k : -1, t, hit: !!t && hit.has(`${b.i}:${k}`), red: (top + y + left + x) % 2 === 0 };
                });
                left += cols;
                return { i: b.i, x: b.x, rows, cols, cells, off: !full && !cells.some(o => o.t) }; // off … 遊ぶ盤で、1つも書いていない倍率
            });
            top += rows;
            kept.push(Object.assign(line, { cols: c, rows }));
        });
        const blocks = kept.flat().filter(b => !b.off), cells = blocks.flatMap(b => b.cells);
        const g = { gap: !full, blocks, lines: kept, cells, hits: cells.filter(c => c.hit) };
        this._grid = { key, g };
        return g;
    },
    rate: function (v) { return App.RankPick.oddsNum(v) || 1; },
    cellOf: function (q, ans) { return this.grid(q).cells.find(c => c.id === String(ans) && c.t) || null; },
    blockOf: function (q, ans) { const c = this.cellOf(q, ans); return c ? this.grid(q).blocks.find(b => b.i === c.b) : null; },
    // 決まった点の時の、その段の点（1倍の点 × 倍率）
    blockPts: function (conf, b) { return Math.round(App.RankPick.val(conf, 'rpRlPts') * b.x); },
    // 足りない物（host_core.js QuizCheck）
    missing: function (conf, q) {
        if (this.isGrid(q)) {
            const g = this.grid(q), n = g.cells.filter(c => c.t).length;
            return [n < 2 ? '盤の言葉' : '', g.hits.length ? '' : '正解のマス'].filter(Boolean);
        }
        return !q.correct ? ['正解'] : this.itemIndex(this.board(conf), q.correct) < 0 ? ['盤にある正解'] : [];
    },
    // 見本・お試しの人の答え（当たり・外れを交互に）
    sample: function (conf, q, win, n) {
        const all = this.isGrid(q) ? this.grid(q).cells.filter(c => c.t).map(c => c.id)
            : this.board(conf).tiers.flatMap((t, i) => t.groups.map(g => `${i}:${g.name}`));
        const l = all.filter(a => this.isCorrect(conf, q, a) === win);
        return l.length ? l[(n || 0) * 5 % l.length] : all[0] || '';
    },
    // 盤を描く（どの画面もこれ1つ）。o.tag … button なら押せる盤、o.cell … マスに足す物 { cls, attr, html }、o.x … 倍率の札の中身
    //   --f … 縦持ちのスマホの解答者で折り返す列の数（5列以上の段はマスが細くなりすぎる。色は元のマスのまま — roulette.css）
    boardHtml: function (g, o) {
        const p = o || {}, tag = p.tag || 'div', esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const cell = (c, b, out) => {
            const m = p.cell ? p.cell(c, b) || {} : {};
            const off = tag === 'button' && !c.t && !p.all ? ' disabled' : '';
            return `<${tag}${tag === 'button' ? ' type="button"' : ''} class="rlb-c ${c.red ? 'is-r' : 'is-k'}${c.t ? '' : g.gap ? ' is-empty is-gap' : ' is-empty'}${out ? ' is-out' : ''}${m.cls ? ' ' + m.cls : ''}" data-a="${c.id}"${off}${m.attr || ''}>${m.html !== undefined ? m.html : `<span>${esc(c.t)}</span>`}${m.more || ''}</${tag}>`;
        };
        const fold = (c) => Math.ceil(c / Math.ceil(c / 4));
        // is-out … 折り返した時に、書いていないマスだけになる下の行（スマホの解答者では出さない）
        const cells = (b, l) => {
            const f = fold(l.cols), n = b.cells.reduce((k, c, i) => (c.t ? i + 1 : k), 0), end = g.gap && n ? Math.ceil(n / f) * f : b.cells.length;
            return `<div class="rlb-cells" style="--c:${b.cols};--f:${f}">${b.cells.map((c, i) => cell(c, b, i >= end)).join('')}</div>`;
        };
        const x = (b) => `<div class="rlb-x">${p.x ? p.x(b) : `×${b.x}`}</div>`;
        return `<div class="rlb${p.cls ? ' ' + p.cls : ''}">${g.lines.map((l, n) => (l.length === 1
            ? `<div class="rlb-line" data-l="${n}" data-b="${l[0].i}" style="--r:${l.rows}">${x(l[0])}${cells(l[0], l)}</div>`
            : `<div class="rlb-line is-split" data-l="${n}" style="--r:${l.rows};--c:${l.cols}"><div class="rlb-x rlb-side">${p.side ? p.side(l, n) : ''}</div><div class="rlb-parts">${l.map(b => `<div class="rlb-part${b.off ? ' is-off' : ''}" data-b="${b.i}" style="--n:${b.cols}">${cells(b, l)}${x(b)}</div>`).join('')}</div></div>`)).join('')}</div>`;
    },
    // マスの字: 1行（長い言葉は横に7割まで詰める）と、2・3行に折った形のうち、いちばん大きく読める形に（まとめて測ってから書く）
    fit: function (root, o) {
        if (!root) return;
        const min = (o && o.min) || 9;
        const run = () => {
            const list = [...root.querySelectorAll('.rlb-c > span')].filter(s => s.textContent && s.offsetParent);
            if (!list.length) return;
            const base = parseFloat(getComputedStyle(list[0].parentNode).fontSize) || 14;
            const em = this._em || (this._em = document.createElement('canvas').getContext('2d'));
            em.font = `500 100px ${getComputedStyle(list[0]).fontFamily}`;
            list.map(s => ({ s, W: s.parentNode.clientWidth - 6, H: s.parentNode.clientHeight - 4, w: em.measureText(s.textContent).width / 100, n: [...s.textContent].length })).forEach(({ s, W, H, w, n }) => {
                let best = 0, line = 1;
                [1, 2, 3].forEach(L => {
                    if (L > 1 && n < L * 2) return;
                    const f = Math.min(base, W / (L === 1 ? w * 0.7 : (Math.ceil(n / L) / n) * w * 1.04), H / (L * 1.2));
                    if (f > best * (best < 11 ? 1.02 : 1.15)) { best = f; line = L; }
                });
                const f = Math.max(min, Math.floor(best * 10) / 10), k = line === 1 ? Math.min(1, W / (w * f)) : 1;
                s.style.fontSize = `${f}px`;
                s.style.transform = k < 1 ? `scaleX(${k.toFixed(3)})` : '';
                s.classList.toggle('is-one', line === 1);
            });
        };
        run();
        if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(run);
    },
    // 大きさが変わったら字を合わせ直す（画面から外れたら見張りも外す）
    fitWatch: function (root, o) {
        this.fit(root, o);
        if (!window.ResizeObserver) return;
        const ro = new ResizeObserver(() => { if (!root.isConnected) { ro.disconnect(); return; } this.fit(root, o); });
        ro.observe(root);
    },

    // ---------------------------------------------------------
    // 前の盤（セットに1つ）
    // ---------------------------------------------------------
    // 前のセットで、盤を1度も変えていない物（conf.rlText が無い）の盤
    OLD_BOARD: `# 東西 5
東日本: 北海道 青森 岩手 宮城 秋田 山形 福島 茨城 栃木 群馬 埼玉 千葉 東京 神奈川 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知
西日本: 三重 滋賀 京都 大阪 兵庫 奈良 和歌山 鳥取 島根 岡山 広島 山口 徳島 香川 愛媛 高知 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄
# 地方 15
北海道: 北海道
東北: 青森 岩手 宮城 秋田 山形 福島
関東: 茨城 栃木 群馬 埼玉 千葉 東京 神奈川
中部: 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知
関西: 三重 滋賀 京都 大阪 兵庫 奈良 和歌山
中国: 鳥取 島根 岡山 広島 山口
四国: 徳島 香川 愛媛 高知
九州沖縄: 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄
# 都道府県 40`,
    // 1つの段に並べる数の上限。これより多い段は、上の段で押したまとまりの中の物だけ開く
    OPEN_MAX: 12,

    textOf: function (conf) {
        const t = conf && typeof conf.rlText === 'string' ? conf.rlText : null;
        return t === null ? this.OLD_BOARD : t;
    },
    _cache: null,
    // 盤を読む → { items: [名前], tiers: [{ name, pts, groups: [{ name, of: [項目の番号] }] }] }
    board: function (conf) {
        const text = this.textOf(conf);
        if (this._cache && this._cache.text === text) return this._cache.b;
        const items = [], idx = {};
        const add = (n) => { if (!(n in idx)) { idx[n] = items.length; items.push(n); } return idx[n]; };
        const split = (s) => String(s || '').normalize('NFKC').split(/[\s、,，]+/).map(x => x.trim()).filter(Boolean);
        const tiers = [];
        let cur = null;
        String(text || '').split(/\r?\n/).forEach(line => {
            const l = line.trim();
            if (!l) return;
            if (/^[#＃]/.test(l)) {
                const m = l.replace(/^[#＃]\s*/, '').normalize('NFKC').match(/^(.*?)\s*(\d+)\s*点?$/);
                cur = { name: (m ? m[1] : l.replace(/^[#＃]\s*/, '')).trim() || `${tiers.length + 1}段目`, pts: m ? Number(m[2]) : 1, groups: [], all: false };
                tiers.push(cur);
                return;
            }
            if (!cur) { cur = { name: '1段目', pts: 1, groups: [], all: false }; tiers.push(cur); }
            const c = l.search(/[:：]/);
            if (c > 0) {
                const name = l.slice(0, c).trim();
                const of = split(l.slice(c + 1)).map(add);
                if (name && of.length) cur.groups.push({ name, of });
            } else split(l).forEach(n => cur.groups.push({ name: n, of: [add(n)] }));
        });
        // 下に何も無い段は、全部の項目が1つずつ
        tiers.forEach(t => { if (!t.groups.length) { t.all = true; t.groups = items.map((n, i) => ({ name: n, of: [i] })); } });
        const b = { items, tiers: tiers.filter(t => t.groups.length) };
        this._cache = { text, b };
        return b;
    },
    // 答え '段:まとまり' を読む
    parse: function (ans) {
        const s = String(ans || ''), i = s.indexOf(':');
        if (i < 0) return null;
        return { t: Number(s.slice(0, i)), g: s.slice(i + 1) };
    },
    groupOf: function (b, ans) {
        const a = this.parse(ans);
        const t = a && b.tiers[a.t];
        return t ? (t.groups.find(g => g.name === a.g) || null) : null;
    },
    itemIndex: function (b, name) {
        const n = String(name || '').normalize('NFKC').trim();
        return b.items.findIndex(x => x === n);
    },
    isCorrect: function (conf, q, ans) {
        if (this.isGrid(q)) { const c = this.cellOf(q, ans); return !!(c && c.hit); }
        const b = this.board(conf), g = this.groupOf(b, ans), k = this.itemIndex(b, q && q.correct);
        return !!(g && k >= 0 && g.of.includes(k));
    },
    // 倍率 — 段に書いた倍率。前の盤は当たりにくさ（全部の項目の数 ÷ まとまりの項目の数）。最低1.1倍
    odds: function (conf, ans, q) {
        if (this.isGrid(q)) { const g = this.blockOf(q, ans); return g ? g.x : null; }
        const b = this.board(conf), g = this.groupOf(b, ans);
        if (!g || !b.items.length) return null;
        const cap = App.RankPick ? App.RankPick.capOf(q) : 100; // 競馬と同じ上限。問題ごとに選べる（2026-12-28）
        return Math.min(cap, Math.max(App.RankPick ? App.RankPick.AUTO_MIN : 1.1, Math.floor(b.items.length / g.of.length * 10) / 10));
    },
    // 決まった点
    pts: function (conf, ans, q) {
        if (this.isGrid(q)) { const g = this.blockOf(q, ans); return g ? this.blockPts(conf, g) : 0; }
        const b = this.board(conf), a = this.parse(ans), t = a && b.tiers[a.t];
        return t ? t.pts : 0;
    },
    // 画面に出す答え（「東北」）
    ansText: function (conf, ans, q) {
        if (this.isGrid(q)) { const c = this.cellOf(q, ans); return c ? c.t : ''; }
        const a = this.parse(ans);
        return a ? a.g : String(ans || '');
    },
    // 正解の文字 — 当たりのマスの言葉。前の盤は大きい段からの道（東日本 › 東北 › 秋田）
    correctText: function (conf, q) {
        if (this.isGrid(q)) return this.grid(q).hits.map(c => c.t).join('・');
        const ch = this.chain(conf, q);
        return ch.length ? ch.map(c => c.name).join(' › ') : String((q && q.correct) || '');
    },
    // 正解の道（前の盤。大きい段から: 東日本 › 東北 › 秋田）
    chain: function (conf, q) {
        const b = this.board(conf), k = this.itemIndex(b, q && q.correct);
        if (k < 0) return [];
        return b.tiers.map((t, i) => { const g = t.groups.find(x => x.of.includes(k)); return g ? { t: i, tier: t.name, name: g.name } : null; }).filter(Boolean);
    },

    // ---------------------------------------------------------
    // 解答者 — 盤のマスを1つ押す。前の盤は段ごとに張れる所（多い段は、上の段で押したまとまりの中だけ開く）
    // ---------------------------------------------------------
    renderPlayer: function (box, q, roomId, playerId) {
        const RP = App.RankPick;
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const rc = (typeof roomConfig !== 'undefined' && roomConfig) || {};
        const grid = this.isGrid(q) ? this.grid(q) : null;
        const b = grid ? null : this.board(rc);
        const stake = RP.stakeOn(rc, q);
        const key = `${roomId}|${q.q || ''}|rl${grid ? JSON.stringify(q.rlBoard) : ''}`;
        if (!this._st || this._st.key !== key) this._st = { key, pick: null, open: null, done: false, v: 1, have: 0 };
        const st = this._st;
        box.innerHTML = '';
        box.classList.remove('rp-done');
        const wrap = document.createElement('div');
        wrap.className = grid ? 'rl-table rlb-play' : 'rl-table';
        box.appendChild(wrap);
        box.classList.toggle('rl-grid-on', !!grid);
        if (grid) {
            wrap.innerHTML = this.boardHtml(grid, { tag: 'button' });
            wrap.querySelectorAll('.rlb-c').forEach(x => { x.onclick = () => { if (st.done) return; st.pick = st.pick === x.dataset.a ? null : x.dataset.a; paint(); }; });
            this.fitWatch(wrap, { min: 12 });
        }
        const stk = document.createElement('div');
        stk.className = 'rp-stake';
        stk.hidden = !stake;
        stk.innerHTML = RP.stakeHtml();
        box.appendChild(stk);
        const row = document.createElement('div');
        row.className = 'player-control-row';
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn-block btn-disabled';
        send.textContent = '送信'; // 並べ替え・順位予想と同じ言葉（2026-12-28 持ち主）
        row.appendChild(send);
        box.appendChild(row);
        if (grid) { // 盤が長くても、賭ける点と送信はいつも見える（下に固定）
            const foot = document.createElement('div');
            foot.className = 'rlb-foot';
            foot.append(stk, row);
            box.appendChild(foot);
        }
        const RE = window.App && window.App.RuleEngine;
        const max = () => (RE && RE.betMax ? RE.betMax(rc, st.have) : 3);
        RP.wireStake(stk, () => st.v, (v) => { st.v = v; }, max, () => st.done, () => paint());
        if (stake && window.db && roomId && playerId) window.db.ref(`rooms/${roomId}/players/${playerId}/periodScore`).once('value', sn => { st.have = Number(sn.val()) || 0; st.v = Math.min(st.v, max()); if (box.isConnected) paint(); });
        const ansOf = (t, g) => `${t}:${g}`;
        const paint = () => {
            if (grid) wrap.querySelectorAll('.rlb-c').forEach(x => { const on = x.dataset.a === st.pick; x.classList.toggle('is-sel', on); x.setAttribute('aria-pressed', on); });
            else paintTiers();
            RP.showStake(stk, st.v);
            const x = st.pick && stake ? this.odds(rc, st.pick, q) : null;
            stk.querySelector('.rp-stake-x').textContent = RP.stakeText(st.v, x, st.have);
            wrap.hidden = st.done; stk.hidden = !stake || st.done; row.hidden = st.done;
            box.classList.toggle('rp-done', st.done);
            const ok = !!st.pick && !st.done;
            send.disabled = !ok; send.classList.toggle('btn-disabled', !ok); send.classList.toggle('btn-primary', ok);
        };
        const paintTiers = () => {
            // 開いたまとまり（多い段は、その中の物だけ）
            const openG = st.open ? this.groupOf(b, st.open) : null;
            wrap.innerHTML = b.tiers.map((t, ti) => {
                let gs = t.groups;
                if (gs.length > this.OPEN_MAX) gs = openG ? gs.filter(g => g.of.every(k => openG.of.includes(k))) : [];
                if (!gs.length) return '';
                const head = stake ? `×${this.odds(rc, ansOf(ti, gs[0].name), q) || ''}` : `${t.pts}点`;
                const same = gs.every(g => g.of.length === gs[0].of.length);
                const cols = gs.length <= 2 ? 2 : gs.length <= 6 ? 3 : 4;
                return `<div class="rl-tier"><div class="rl-head"><b>${esc(t.name)}</b>${same ? `<span>${head}</span>` : ''}</div><div class="rl-row c${cols}">${gs.map(g => {
                    const a = ansOf(ti, g.name);
                    return `<button type="button" class="rl-bet${st.pick === a ? ' sel' : ''}${st.open === a ? ' open' : ''}" data-a="${esc(a)}">${esc(g.name)}${same ? '' : `<small>${stake ? `×${this.odds(rc, a, q)}` : `${t.pts}点`}</small>`}</button>`;
                }).join('')}</div></div>`;
            }).join('');
            wrap.querySelectorAll('.rl-bet').forEach(x => { x.onclick = () => {
                if (st.done) return;
                const a = x.dataset.a;
                st.pick = st.pick === a ? null : a;
                if (this.groupOf(b, a) && b.tiers.some(t => t.groups.length > this.OPEN_MAX)) st.open = a;
                paint();
            }; });
        };
        // 「選び直す」で同じ欄に戻った時
        RP._reopen = () => { if (st.done) { st.done = false; paint(); } };
        send.onclick = () => {
            if (!st.pick || st.done) return;
            st.done = true;
            paint();
            const ref = window.db && roomId && playerId ? window.db.ref(`rooms/${roomId}/players/${playerId}`) : null;
            // 張った所を書いたら、届くのを待たずに答えも送る（同じ端末の書き込みは順に届く — 前は待つ間の1〜2秒まっ暗だった 2026-12-28 持ち主）
            const upd = { rpBet: 'rl' };
            if (stake) upd.bet = RP.betRow(st.v);
            if (ref) ref.update(upd);
            if (typeof submitAnswer === 'function') submitAnswer(roomId, playerId, st.pick);
        };
        paint();
    },

    // ---------------------------------------------------------
    // モニターの発表 — 大きい段から1つずつ開け、張った所が当たった人に点
    // ---------------------------------------------------------
    renderReveal: function (viewer, container, q) {
        const grid = this.isGrid(q);
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const conf = viewer.config || {};
        const chain = this.chain(conf, q);
        const seq = viewer._renderSeq;
        if (viewer._rlW) { try { viewer._rlW.ref.off('value', viewer._rlW.cb); } catch (e) { /* noop */ } viewer._rlW = null; }
        const ref = window.db.ref(`rooms/${viewer.roomId}/players`);
        let first = true;
        const cb = ref.on('value', snap => {
            if (seq !== viewer._renderSeq) { ref.off('value', cb); return; }
            const list = Object.values(snap.val() || {}).filter(p => p && p.name && p.lastAnswer)
                .map(p => ({ name: p.name, a: this.parse(p.lastAnswer), ans: this.ansText(conf, p.lastAnswer, q), win: p.lastResult === 'win' }));
            if (grid) { this.revealGrid(container, q, snap.val() || {}, first); first = false; return; }
            const gainOf = (p) => { const x = Object.values(snap.val() || {}).find(y => y && y.name === p.name); return x && x.lastResult === 'win' && x.lastGain != null ? App.RankPick.signed(Number(x.lastGain)) : ''; };
            container.style.flexDirection = 'column'; container.style.justifyContent = 'center'; container.style.alignItems = 'center';
            container.innerHTML = `<div class="vr-rl">
                <div class="vr-chain">${chain.map((c, i) => `<div class="vr-step" style="animation-delay:${first ? i * 1.2 : 0}s"><small>${esc(c.tier)}</small><b>${esc(c.name)}</b></div>`).join('<i class="vr-sep">›</i>')}</div>
                <div class="vr-list">${list.map(p => {
                    const hitAt = chain.findIndex(c => p.a && c.t === p.a.t && c.name === p.a.g);
                    const d = first ? (hitAt >= 0 ? hitAt : chain.length) * 1.2 : 0;
                    return `<div class="vr-row${p.win ? ' hit' : ' miss'}" style="animation-delay:${d}s"><b>${esc(p.name)}</b><span>${esc(p.ans)}</span><em>${gainOf(p)}</em></div>`;
                }).join('')}</div></div>`;
            if (!first) container.querySelectorAll('.vr-step, .vr-row').forEach(e => { e.style.animation = 'none'; });
            first = false;
        });
        viewer._rlW = { ref, cb };
    },

    // モニターの問題の画面: 問題文の下（または横）に盤（viewer.js renderQuestionLayout が置く）
    stageHtml: function (q, style) { return `<div class="rlb-stage" style="${style || ''}">${this.boardHtml(this.grid(q), { cls: 'rlb-mon' })}</div>`; },
    // モニターの正解: 盤の当たりのマスを倍率の低い段から1つずつ光らせ、右に解答者の賭けた言葉と増えた点（点の多い順）
    revealGrid: function (container, q, players, first) {
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const g = this.grid(q), order = g.hits.map(c => c.id), step = Math.min(0.8, 4 / Math.max(1, order.length));
        const at = (id) => (first && order.includes(id) ? 0.4 + order.indexOf(id) * step : 0), end = first ? 0.6 + order.length * step : 0;
        const list = Object.values(players).filter(p => p && p.name && p.lastAnswer && this.cellOf(q, p.lastAnswer))
            .map(p => ({ name: p.name, c: this.cellOf(q, p.lastAnswer), x: this.blockOf(q, p.lastAnswer).x, win: p.lastResult ? p.lastResult === 'win' : null, d: (Number(p.lastGain) || 0) - (Number(p.lastLoss) || 0) }))
            .sort((a, b) => (Number(b.c.hit) - Number(a.c.hit)) || (b.d - a.d));
        const pt = (p) => (p.win === null ? '' : p.d > 0 ? `+${p.d}` : p.d < 0 ? `−${-p.d}` : p.win ? '±0' : '');
        container.innerHTML = `<div class="rlb-rev${list.length ? '' : ' is-alone'}">${q.q ? `<div class="rlb-rev-q"><span>${q.q}</span></div>` : ''}
            <div class="rlb-stage">${this.boardHtml(g, { cls: 'rlb-mon is-open', cell: (c) => (c.hit ? { cls: 'is-hit', attr: ` style="animation-delay:${at(c.id)}s"` } : {}) })}</div>
            ${list.length ? `<div class="rlb-rows" style="--n:${Math.max(6, list.length)}">${list.map(p => `<div class="rlb-row${p.c.hit ? ' is-hit' : ''}" style="animation-delay:${p.c.hit ? at(p.c.id) : end}s"><b>${esc(p.name)}</b><span>${esc(p.c.t)} ×${p.x}</span><em>${pt(p)}</em></div>`).join('')}</div>` : ''}</div>`;
        if (!first) container.querySelector('.rlb-rev').classList.add('is-still');
        this.fitWatch(container);
    },
    // 司会者の盤: 当たりのマスに印、賭けた人の数
    hostHtml: function (q, answers) {
        const n = {};
        (answers || []).forEach(p => { const c = p && this.cellOf(q, p.lastAnswer); if (c) n[c.id] = (n[c.id] || 0) + 1; });
        return this.boardHtml(this.grid(q), { cls: 'rlb-host', cell: (c) => ({ cls: c.hit ? 'is-hit' : '', more: n[c.id] ? `<i>${n[c.id]}</i>` : '' }) });
    },
};
