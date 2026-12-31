/* =========================================================
 * roulette_edit.js — 予想の「ルーレット」の作る画面（盤の読み方・描き方は roulette.js）
 *
 *   2026-12-31 持ち主「段を追加していくというよりは、こういう風になってて、気になるところ押すみたいな方がピンとくる」「○倍」「白紙だけでいい」「正解何個あってもいい」
 *   最初から白紙の表が見えていて、マスを押すとその場で書く。書く欄のすぐ横の「正解」で印を付ける（書くと付けるの切り替えはない）
 *     スマホ … マスを押すと panel_cell.js（パネルと同じ「マスの上に書く」画面）。PC … マスの中の欄にそのまま書く
 *   2027-01-01 持ち主「いろんなことやってたら変な形になっちゃった」「言葉と当たりはどういう意味？」→ 形の決め方を1つに
 *     盤の上は 段の数 と 元に戻す だけ。段の形（横・縦・倍率・消す）は、左の ×◯ を押すと出る段の設定（openLine）で決める
 *     横は 1・2・4・8（Roulette.COLS）だけなので、何を押しても縦の線がそろう。倍率の境目はマスの間の ＋・−（マスの幅も言葉の場所も変わらない）
 *   書いている盤は C._rl = { lines: [{ c, r, p, cells }], past }（形は fromQ の上の注記）。保存する形にするのは toQ だけ
 *   前の盤の問題（C._rlOld）は、今までの表のまま直す（renderOld）
 * =======================================================*/
window.App = window.App || {};

App.RouletteEdit = {
    RL: function () { return window.App.Roulette; },
    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },
    phone: function () { return !!document.querySelector('#creator-view.cm-on'); },

    // 開いた問題（q）・新しい問題（null）に合わせる（rank_pick.js syncFrom・resetForm から）
    take: function (C, q) {
        C._rlOld = !!(q && q.rp === 'rl' && !q.rlBoard);
        C._rlAns = C._rlOld ? String(q.correct || '') : '';
        C._rl = q && q.rp === 'rl' && q.rlBoard ? this.fromQ(q) : null;
    },
    // 盤は段の並び: { c: 横（COLS のどれか）, r: 縦, p: [{ x: 倍率, n: 横の何マス分 }], cells: [{ t, h }]（左上から r×c） }。p の n を足すと、いつも c
    fromQ: function (q) {
        return { lines: this.RL().grid(q, true).lines.map(l => ({
            c: l.cols, r: l.rows, p: l.map(b => ({ x: b.x, n: b.cols })),
            cells: Array.from({ length: l.rows }, (_, y) => l.flatMap(b => b.cells.slice(y * b.cols, (y + 1) * b.cols))).flat().map(c => ({ t: c.t, h: c.hit })),
        })), past: [] };
    },
    // 新しい問題: 白紙。2問目からは、前の問題と同じ形と倍率で（言葉は空）
    state: function (C) {
        if (!C._rl) {
            const qs = (window.App.Data.createdQuestions || []).filter(q => this.RL().isGrid(q)), last = qs[qs.length - 1];
            C._rl = last ? this.fromQ(last) : { lines: this.RL().BLANK.map(([x, r, c]) => ({ c, r, p: [{ x, n: c }], cells: [] })), past: [] };
            C._rl.lines.forEach(l => { l.cells = []; this.pad(l); });
        }
        return C._rl;
    },
    pad: function (l) { while (l.cells.length < l.r * l.c) l.cells.push({ t: '', h: false }); l.cells.length = l.r * l.c; },
    used: function (l) { return l.cells.reduce((n, c, k) => (c.t.trim() ? k + 1 : n), 0); },
    words: function (l) { return l.cells.filter(c => c.t.trim()).length; },
    hasWords: function (C) { return !!(C && C.currentType === 'sort' && C.rankPick === 'rl' && C._rl && C._rl.lines.some(l => this.words(l))); },
    // 段の中の倍率1つ分のマス（行ごとに n マス）
    cellsOf: function (l, pi) { const from = l.p.slice(0, pi).reduce((n, p) => n + p.n, 0); return Array.from({ length: l.r }, (_, y) => l.cells.slice(y * l.c + from, y * l.c + from + l.p[pi].n)).flat(); },
    // 保存する形の番号（段:マス）→ 書いているマス・段・倍率
    at: function (st, i) { let n = 0; for (const l of st.lines) { if (i < n + l.p.length) return { l, pi: i - n, p: l.p[i - n] }; n += l.p.length; } return null; },
    cellAt: function (st, id) { const [i, k] = String(id).split(':').map(Number), o = this.at(st, i); return o ? this.cellsOf(o.l, o.pi)[k] : null; },
    toQ: function (C) {
        const bl = this.state(C).lines.flatMap(l => l.p.map((p, pi) => ({ p, s: pi > 0, r: l.r, cells: this.cellsOf(l, pi) })));
        return {
            rp: 'rl', c: [],
            rlBoard: { b: bl.map(b => Object.assign({ x: b.p.x, r: b.r, c: b.p.n, w: b.cells.map(c => c.t.trim()) }, b.s ? { s: 1 } : {})) },
            correct: bl.flatMap((b, i) => b.cells.map((c, k) => (c.h && c.t.trim() ? `${i}:${k}` : ''))).filter(Boolean).join(','),
        };
    },
    // 保存・プレビューに入れる中身（host_creator.js）
    collect: function (C) {
        return C._rlOld ? { rp: 'rl', c: [], correct: (document.getElementById('rl-ans') || {}).value || C._rlAns || '' } : this.toQ(C);
    },

    // ---------------------------------------------------------
    // 盤
    // ---------------------------------------------------------
    render: function (C, box) {
        if (C._rlOld) { this.renderOld(C, box); return; }
        const st = this.state(C), I = (n) => window.App.Icons ? window.App.Icons.svg(n, 18) : '';
        box.innerHTML = `<div class="rle-top pbg-size">${window.App.ItemGrid.countHtml('段', 'rle-n', { value: '', max: this.RL().MAX.b })}<button type="button" class="rle-undo" aria-label="元に戻す">${I('undo')}</button></div>
            <div id="rl-board"></div>`;
        const $ = (s) => box.querySelector(s), board = $('#rl-board');
        this.paint(C, box);
        $('#rle-n').onchange = (e) => this.setCount(C, box, Number(e.target.value) || 1);
        $('.rle-undo').onclick = () => this.undo(C, box);
        const cellOf = (el) => { const c = el.closest('.rle-c'); return c ? { el: c, v: this.cellAt(st, c.dataset.a) } : null; };
        board.oninput = (e) => {
            const c = cellOf(e.target);
            if (!e.target.matches('.rle-t') || !c) return;
            const id = c.el.dataset.a;
            if (this._kc !== id) { this.keep(st); this._kc = id; } // 同じマスに書いている間は、書く前の1つだけ残す
            c.v.t = e.target.value.replace(/\n/g, ' ');
            c.el.querySelector('span').textContent = c.v.t;
            c.el.classList.toggle('is-empty', !c.v.t.trim());
            this.marks(C, box);
            clearTimeout(this._ft); this._ft = setTimeout(() => this.RL().fit(board), 150);
        };
        board.onchange = (e) => {
            const c = cellOf(e.target);
            if (e.target.matches('.rle-h') && c) { this.keep(st); c.v.h = e.target.checked; this.marks(C, box); }
            if (e.target.matches('.rle-x')) { const o = this.at(st, Number(e.target.closest('[data-b]').dataset.b)); if (Number(e.target.value) > 0) { this.keep(st); o.p.x = Math.max(window.App.RankPick.RATE.min, this.RL().rate(e.target.value)); } this.changed(C, box); }
        };
        board.onclick = (e) => {
            const x = e.target.closest('.rle-xb');
            if (x) { this.openLine(C, box, Number(x.closest('[data-l]').dataset.l)); return; }
            const c = cellOf(e.target);
            if (!c) return;
            if (e.target.closest('.rle-ok')) { const h = c.el.querySelector('.rle-h'); h.checked = !h.checked; h.dispatchEvent(new Event('change', { bubbles: true })); this.save(); } // 印は元の欄を通して付ける（プレビュー・書きかけも同じ道で動く）
            else if (this.phone()) window.App.PanelCell.open(c.el);
            else c.el.querySelector('.rle-t').focus();
        };
        // Enter で次のマスへ
        board.onkeydown = (e) => {
            if (e.target.matches('.rle-xb') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.target.click(); return; }
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !e.target.matches('.rle-t')) return;
            e.preventDefault();
            const l = [...board.querySelectorAll('.rle-t')], n = l[l.indexOf(e.target) + 1];
            if (n) n.focus(); else e.target.blur();
        };
        this.pasteBtn(C, box);
    },
    // 元に戻す: 形・倍率・言葉・正解のどれも、1つ前へ
    keep: function (st) { this._kc = null; const s = JSON.stringify(st.lines); if (st.past[st.past.length - 1] !== s) { st.past.push(s); if (st.past.length > 60) st.past.shift(); } },
    undo: function (C, box) {
        const st = this.state(C), now = JSON.stringify(st.lines);
        this._kc = null;
        let s = st.past.pop();
        while (s === now) s = st.past.pop();
        if (s) { st.lines = JSON.parse(s); this.changed(C, box); } else this.marks(C, box);
    },
    save: function () { if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon(); },
    // 盤を描く（マスは欄を持つ。PCはその欄に書き、スマホは panel_cell.js がこの欄へ入れる）
    paint: function (C, box) {
        const board = box.querySelector('#rl-board'), RL = this.RL(), st = this.state(C), down = window.App.Icons ? window.App.Icons.svg('chevron', 12) : '';
        if (!board) return;
        board.innerHTML = RL.boardHtml(RL.grid(this.toQ(C), true), {
            cls: 'rlb-edit',
            cell: (c) => ({ cls: 'rle-c', html: `<span>${this.esc(c.t)}</span><textarea class="rle-t pc-ta" rows="1" aria-label="言葉"${this.phone() ? ' tabindex="-1"' : ''}>${this.esc(c.t)}</textarea><button type="button" class="rle-ok" tabindex="-1">正解</button><input type="hidden" class="rle-h"${this.cellAt(st, c.id).h ? ' checked' : ''}>` }),
            x: (b) => `<div class="rle-xb" role="button" tabindex="0" aria-label="×${b.x} の段"><span>×${b.x}</span><i>${down}</i><input type="hidden" class="rle-x" value="${b.x}" step="0.1" min="${window.App.RankPick.RATE.min}" data-np-label="倍率" data-np-unit="倍"></div>`,
            side: () => `<div class="rle-xb" role="button" tabindex="0" aria-label="この段"><i>${down}</i></div>`,
        });
        this.marks(C, box);
        RL.fitWatch(board);
    },
    // 印だけ合わせる（書いている欄は作り直さない）
    marks: function (C, box) {
        const st = this.state(C), $ = (s) => box.querySelector(s);
        box.querySelectorAll('#rl-board .rle-c').forEach(x => { const c = this.cellAt(st, x.dataset.a); x.classList.toggle('is-hit', !!(c && c.h && c.t.trim())); });
        $('#rle-n').value = st.lines.length;
        $('.rle-undo').classList.toggle('is-off', !st.past.some(s => s !== JSON.stringify(st.lines)));
    },
    // 形を変えた後: 描き直して、小さなモニターと書きかけも合わせる
    changed: function (C, box) {
        this.paint(C, box);
        if (C.applyDesignToPreview) C.applyDesignToPreview();
        this.save();
    },
    // 縦・横: 言葉のあるマスは消さない（入りきらない分は縦を増やす）。並んだ倍率は同じ割合のまま、割れない時は左の倍率1つに
    setSize: function (C, box, l, k, v) {
        const st = this.state(C), M = this.RL().MAX, need = Math.max(1, this.used(l));
        if (k === 'r') { v = Math.max(1, Math.min(M.r, v), Math.ceil(need / l.c)); if (v === l.r) return; this.keep(st); l.r = l.want = v; }
        else {
            const want = l.want || l.r, r = Math.max(want, Math.ceil(need / v)); // 言葉が入りきらずに増えた行は、横を戻すと消える
            if (v === l.c || r > M.r) return;
            this.keep(st);
            const p = l.p.map(x => ({ x: x.x, n: x.n * v / l.c }));
            l.p = p.every(x => Number.isInteger(x.n)) ? p : [{ x: l.p[0].x, n: v }];
            l.c = v; l.r = r; l.want = want;
        }
        this.pad(l);
        this.changed(C, box);
    },
    // 次の段の倍率の見当
    nextX: function (x) { return [2, 3, 5, 10, 20, 30, 50, 100].find(n => n > x) || Math.min(window.App.RankPick.RATE.max, x * 2); },
    setCount: async function (C, box, v) {
        const st = this.state(C), n = Math.max(1, Math.min(this.RL().MAX.b, v)), lost = st.lines.slice(n);
        if (n === st.lines.length || (lost.length && !(await this.okToDrop(lost)))) { this.marks(C, box); return; }
        this.keep(st);
        while (st.lines.length < n) {
            const last = st.lines[st.lines.length - 1], l = { c: last.c, r: 1, p: [{ x: this.nextX(Math.max(...last.p.map(p => p.x))), n: last.c }], cells: [] };
            this.pad(l); st.lines.push(l);
        }
        st.lines.length = n;
        this.changed(C, box);
    },
    okToDrop: async function (list) {
        const n = list.reduce((s, l) => s + this.words(l), 0);
        return !n || await window.App.Dialog.confirm(`言葉 ${n}個も消えます`, { ok: '段を消す', danger: true });
    },
    // 倍率の境目: 縦の線を押すと左右2つの倍率に分かれ、もう一度押すと1つに戻る（マスの幅も言葉の場所も変わらない）
    cutAt: function (C, box, l, col) {
        this.keep(this.state(C));
        let from = 0;
        for (let i = 0; i < l.p.length; i++) {
            const p = l.p[i];
            if (from === col) { l.p[i - 1].n += p.n; l.p.splice(i, 1); break; }
            if (col < from + p.n) { l.p.splice(i, 1, { x: p.x, n: col - from }, { x: this.nextX(p.x), n: from + p.n - col }); break; }
            from += p.n;
        }
        this.changed(C, box);
    },
    // 段の設定（左の × を押した時）: その段の形・倍率はここだけで決める
    openLine: function (C, box, n) {
        const st = this.state(C), RL = this.RL(), RP = window.App.RulePanel, ov = document.createElement('div');
        ov.className = 'qd-ov rle-ov';
        ov.innerHTML = `<div class="qd-box rle-sheet" role="dialog" aria-modal="true" aria-label="段"><div class="rle-strip"></div>
            <div class="rle-row"><span>横</span><div class="rle-cols" role="radiogroup" aria-label="横">${RL.COLS.map(c => `<button type="button" role="radio" data-c="${c}"><i>${'<b></b>'.repeat(c)}</i>${c}</button>`).join('')}</div></div>
            <div class="rle-row"><span>縦</span>${RP.num('rle-r', '', '', { min: 1, max: RL.MAX.r, cls: 'qc-num' })}</div>
            <div class="rle-foot"><button type="button" class="rle-del">段を消す</button><button type="button" class="rle-done">完了</button></div></div>`;
        const $ = (s) => ov.querySelector(s), line = () => st.lines[n];
        const paint = () => {
            const l = line(), g = RL.grid(this.toQ(C), true).lines[n], cuts = new Set();
            l.p.reduce((s, p) => { cuts.add(s); return s + p.n; }, 0);
            $('.rle-strip').innerHTML = `<div class="rlb rlb-edit"><div class="rle-cells" style="--c:${l.c}">${l.cells.map((c, k) => { const y = Math.floor(k / l.c), o = g.flatMap(b => b.cells.slice(y * b.cols, (y + 1) * b.cols))[k % l.c]; return `<div class="rlb-c ${o.red ? 'is-r' : 'is-k'}"><span>${this.esc(c.t)}</span></div>`; }).join('')}</div>
                <div class="rle-xs" style="--c:${l.c}">${l.p.map((p, i) => `<label class="rlb-x" style="--n:${p.n}">×<input type="number" class="qc-num rle-xn" data-i="${i}" style="--w:${String(p.x).length}" value="${p.x}" min="${window.App.RankPick.RATE.min}" max="${window.App.RankPick.RATE.max}" step="0.1" inputmode="decimal" aria-label="倍率" data-np-label="倍率" data-np-unit="倍"></label>`).join('')}</div>
                <div class="rle-cuts" style="--c:${l.c}">${Array.from({ length: l.c - 1 }, (_, i) => `<button type="button" data-cut="${i + 1}" class="${cuts.has(i + 1) ? 'on' : ''}" style="--k:${i + 1}" aria-label="${cuts.has(i + 1) ? '倍率をつなぐ' : '倍率を分ける'}"></button>`).join('')}</div></div>`;
            ov.querySelectorAll('[data-c]').forEach(b => { const on = Number(b.dataset.c) === l.c; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
            $('#rle-r').value = l.r;
            $('.rle-del').hidden = st.lines.length < 2;
            RL.fit($('.rle-strip'));
        };
        ov.onclick = async (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.c) this.setSize(C, box, line(), 'c', Number(b.dataset.c));
            else if (b.dataset.cut) this.cutAt(C, box, line(), Number(b.dataset.cut));
            else if (b.matches('.rle-done')) { window.App.Sheet.hide(ov); return; }
            else if (b.matches('.rle-del')) { if (await this.okToDrop([line()])) { this.keep(st); st.lines.splice(n, 1); this.changed(C, box); window.App.Sheet.hide(ov); } return; }
            else return;
            paint();
        };
        ov.onchange = (e) => {
            if (e.target.id === 'rle-r') this.setSize(C, box, line(), 'r', Number(e.target.value) || 1);
            if (e.target.matches('.rle-xn')) { if (Number(e.target.value) > 0) { this.keep(st); line().p[Number(e.target.dataset.i)].x = Math.max(window.App.RankPick.RATE.min, RL.rate(e.target.value)); } this.changed(C, box); }
            paint();
        };
        window.App.Sheet.show(ov, () => window.App.Sheet.hide(ov));
        paint();
    },

    // ---------------------------------------------------------
    // まとめて貼り付け: 1行が盤の1行。先頭の ×◯ から新しい段（無ければ上の段の続き）
    // ---------------------------------------------------------
    readText: function (text) {
        const out = [];
        String(text || '').split(/\r?\n/).forEach(line => {
            if (!line.trim()) return;
            const parts = (/\t/.test(line) ? line.split('\t') : /[、,，]/.test(line) ? line.split(/[、,，]/) : line.trim().split(/\s+/)).map(s => s.trim());
            const m = (parts[0] || '').normalize('NFKC').match(/^(?:[×xX*]\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*倍)(?:\s+(.+))?$/);
            if (m) { out.push({ x: this.RL().rate(m[1] || m[2]), rows: [] }); parts.shift(); if (m[3]) parts.unshift(m[3]); }
            if (!out.length) out.push({ x: 2, rows: [] });
            while (parts.length && !parts[parts.length - 1]) parts.pop();
            // 表計算の「結合した左の列」が空の時は、上の段の続き
            if (!m && /^\t/.test(line)) parts.shift();
            for (let i = 0; i < parts.length; i += this.RL().MAX.c) out[out.length - 1].rows.push(parts.slice(i, i + this.RL().MAX.c));
        });
        return out.filter(b => b.rows.length).slice(0, this.RL().MAX.b).map(b => {
            const w = Math.max(...b.rows.map(r => r.length)), c = this.RL().COLS.find(n => n >= w);
            return { c, r: b.rows.length, p: [{ x: b.x, n: c }], cells: b.rows.flatMap(r => Array.from({ length: c }, (_, k) => ({ t: r[k] || '', h: false }))) };
        });
    },
    pasteBtn: function (C, box) {
        const outside = document.getElementById('creator-outside-opts');
        document.getElementById('rle-paste')?.remove();
        if (!outside) return;
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'rle-paste'; b.textContent = 'まとめて貼り付け';
        b.onclick = () => this.openPaste(C, box);
        outside.appendChild(b);
        outside.classList.remove('hidden');
    },
    openPaste: function (C, box) {
        document.getElementById('pb-paste-modal')?.remove();
        const ov = document.createElement('div'), PB = window.App.PanelBoard;
        ov.id = 'pb-paste-modal';
        ov.className = 'design-modal-overlay';
        ov.innerHTML = `
            <div class="design-modal-content">
                <h3 class="modal-title">盤をまとめて貼り付け</h3>
                <textarea id="pb-paste-text" class="rle-paste-ta" placeholder="×2 夏\n×3 海 太陽\n×5 花火 すいか かき氷 浴衣"></textarea>
                <label class="qc-sw-row"><span>今の盤を置き換え</span><input type="checkbox" class="qc-sw" id="pb-paste-replace" checked></label>
                <div class="qd-btns">
                    <button type="button" class="qd-btn qd-cancel" id="pb-paste-cancel">閉じる</button>
                    <button type="button" class="qd-btn qd-ok" id="pb-paste-ok">追加</button>
                </div>
            </div>`;
        const close = () => window.App.Sheet.hide(ov), read = () => this.readText(ov.querySelector('#pb-paste-text').value);
        window.App.Sheet.show(ov, () => ov.querySelector('#pb-paste-cancel').click()); // 書きかけがあれば聞いてから
        PB.keepPaste(ov, 'rl', '段', () => read().length, close);
        ov.querySelector('#pb-paste-ok').onclick = () => {
            const list = read(), st = this.state(C);
            if (!list.length) return;
            this.keep(st);
            st.lines = (ov.querySelector('#pb-paste-replace').checked ? list : st.lines.filter(l => this.words(l)).concat(list)).slice(0, this.RL().MAX.b);
            this.changed(C, box);
            window.App.Ui.showToast(`${st.lines.reduce((n, l) => n + this.words(l), 0)}マスの盤になりました`);
            PB.dropPaste();
            close();
        };
    },

    // ---------------------------------------------------------
    // 前の盤（セットに1つ。段の名前・点と、まとまり・項目の行）
    // ---------------------------------------------------------
    // 盤を表で直すための形（書き方のまま。名前の無い行は1行のまま — 「0 1 2 …」を37行にしない）
    rawOf: function (text) {
        const tiers = [];
        let cur = null;
        String(text || '').split(/\r?\n/).forEach(line => {
            const l = line.trim();
            if (!l) return;
            if (/^[#＃]/.test(l)) {
                const m = l.replace(/^[#＃]\s*/, '').normalize('NFKC').match(/^(.*?)\s*(\d+)\s*点?$/);
                cur = { name: (m ? m[1] : l.replace(/^[#＃]\s*/, '')).trim(), pts: m ? Number(m[2]) : 1, rows: [] };
                tiers.push(cur);
                return;
            }
            if (!cur) { cur = { name: '', pts: 1, rows: [] }; tiers.push(cur); }
            const c = l.search(/[:：]/);
            cur.rows.push(c > 0 ? { name: l.slice(0, c).trim(), items: l.slice(c + 1).trim() } : { name: '', items: l });
        });
        return tiers;
    },
    textFrom: function (tiers) {
        return tiers.map((t, i) => [`# ${String(t.name || '').trim() || `${i + 1}段目`} ${Math.max(1, Number(t.pts) || 1)}`]
            .concat(t.rows.filter(r => String(r.items || '').trim()).map(r => { const n = String(r.name || '').replace(/[:：#＃\n]/g, '').trim(); const it = String(r.items).replace(/\s+/g, ' ').trim(); return n ? `${n}: ${it}` : it; }))
            .join('\n')).join('\n');
    },

    renderOld: function (C, box) {
        const RL = window.App.Roulette;
        const D = window.App.Data;
        const conf = (D && D.currentConfig) || {};
        if (typeof conf.rlText !== 'string') conf.rlText = RL.OLD_BOARD;
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const I = (n) => window.App.Icons ? window.App.Icons.svg(n, 16) : '';
        let raw = this.rawOf(conf.rlText);
        const ansHtml = () => { const b = RL.board(conf), v = C._rlAns || ''; return `<option value="">-</option>${b.items.map(n => `<option value="${esc(n)}"${n === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}`; };
        const tableHtml = () => raw.map((t, ti) => `<div class="rl-t" data-t="${ti}">
                <div class="rl-t-head"><input type="text" class="rl-t-name" value="${esc(t.name)}" placeholder="段の名前" aria-label="段の名前"><input type="number" class="rl-t-pts" min="1" value="${Math.max(1, Number(t.pts) || 1)}" aria-label="点"><span class="rl-t-unit">点</span><button type="button" class="rl-x" data-del-t aria-label="段を消す">${I('trash')}</button></div>
                ${t.rows.length ? t.rows.map((r, ri) => `<div class="rl-r" data-r="${ri}"><input type="text" class="rl-r-name" value="${esc(r.name)}" placeholder="まとまり" aria-label="まとまり"><textarea class="rl-r-items grow-ta" rows="1" placeholder="項目" aria-label="項目">${esc(r.items)}</textarea><button type="button" class="rl-x" data-del-r aria-label="行を消す">${I('wrong')}</button></div>`).join('')
                    : '<div class="rl-r rl-all">全部の項目を1つずつ</div>'}
                <button type="button" class="rl-add" data-add-r>${I('plus')}まとまり</button>
            </div>`).join('') + `<button type="button" class="rl-add rl-add-t" data-add-t>${I('plus')}段</button>`;
        box.innerHTML = `<span class="pb-style-lbl">盤</span>
            <div class="rl-grid">${tableHtml()}</div>
            <label class="rl-ans-row"><span class="pb-style-lbl">正解</span><select id="rl-ans">${ansHtml()}</select></label>`;
        const sel = box.querySelector('#rl-ans');
        sel.onchange = () => { C._rlAns = sel.value; const CI = window.App.CreatorInput; if (CI && CI.sectionLabels) CI.sectionLabels(); };
        const grid = box.querySelector('.rl-grid');
        const fit = () => requestAnimationFrame(() => { if (window.App.GrowText && grid.isConnected) window.App.GrowText.fitAll(grid); });
        fit();
        // 表を読んで書き方に戻し、正解の候補を合わせる（欄はそのまま — 打っている途中の欄を作り直さない）
        let tm = null;
        const sync = () => {
            conf.rlText = this.textFrom(raw);
            clearTimeout(tm);
            tm = setTimeout(() => {
                const s2 = box.querySelector('#rl-ans');
                if (s2) s2.innerHTML = ansHtml();
            }, 250);
        };
        const redraw = () => { grid.innerHTML = tableHtml(); sync(); fit(); };
        grid.oninput = (e) => {
            const el = e.target, tEl = el.closest('.rl-t'), rEl = el.closest('.rl-r');
            const t = tEl && raw[Number(tEl.dataset.t)];
            if (!t) return;
            if (el.classList.contains('rl-t-name')) t.name = el.value;
            else if (el.classList.contains('rl-t-pts')) t.pts = Math.max(1, parseInt(el.value) || 1);
            else if (rEl && t.rows[Number(rEl.dataset.r)]) {
                const r = t.rows[Number(rEl.dataset.r)];
                if (el.classList.contains('rl-r-name')) r.name = el.value; else r.items = el.value;
            }
            sync();
        };
        grid.onclick = (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;
            const tEl = btn.closest('.rl-t'), ti = tEl ? Number(tEl.dataset.t) : -1;
            if (btn.hasAttribute('data-add-t')) raw.push({ name: '', pts: 1, rows: [{ name: '', items: '' }] });
            else if (btn.hasAttribute('data-del-t')) raw.splice(ti, 1);
            else if (btn.hasAttribute('data-add-r')) raw[ti].rows.push({ name: '', items: '' });
            else if (btn.hasAttribute('data-del-r')) raw[ti].rows.splice(Number(btn.closest('.rl-r').dataset.r), 1);
            else return;
            redraw();
            const f = btn.hasAttribute('data-add-t') ? grid.querySelector('.rl-t:last-of-type .rl-t-name') : btn.hasAttribute('data-add-r') ? grid.querySelectorAll(`.rl-t[data-t="${ti}"] .rl-r-name`) : null;
            const target = f && (f.length !== undefined ? f[f.length - 1] : f);
            if (target) target.focus();
        };
        if (App.RankPick) App.RankPick.capRow(C, box); // 倍率の上限（盤の下）
    },
};
