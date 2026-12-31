/* =========================================================
 * roulette_edit.js — 予想の「ルーレット」の作る画面（盤の読み方・描き方は roulette.js）
 *
 *   2026-12-31 持ち主「段を追加していくというよりは、こういう風になってて、気になるところ押すみたいな方がピンとくる」「○倍」「白紙だけでいい」「正解何個あってもいい」
 *   最初から白紙の表が見えていて、マスを押すとその場で書く。左の ×◯ も押して直す。上の「言葉／当たり」で、押した時に書くか、当たりの印を付けるかを替える。
 *     スマホ … マスを押すと panel_cell.js（パネルと同じ「マスの上に書く」画面）。PC … マスの中の欄にそのまま書く
 *     段 …… 段の数。縦×横 …… 選んでいる段のマスの数（言葉のあるマスは消さず、もう片方を増やす）。分ける …… 1つの段を横に2つの倍率に
 *   書いている盤は C._rl = { blocks: [{ x, r, c, s, cells: [{ t, h }] }], sel, face }。保存する形にするのは toQ だけ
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
    fromQ: function (q) {
        const g = this.RL().grid(q, true), src = this.RL().list(q.rlBoard.b);
        return { sel: 0, face: 't', blocks: g.blocks.map(b => ({ x: b.x, r: b.rows, c: b.cols, s: !!src[b.i].s, cells: b.cells.map(c => ({ t: c.t, h: c.hit })) })) };
    },
    // 新しい問題: 白紙。2問目からは、前の問題と同じ形と倍率で（言葉は空）
    state: function (C) {
        if (!C._rl) {
            const qs = (window.App.Data.createdQuestions || []).filter(q => this.RL().isGrid(q)), last = qs[qs.length - 1];
            C._rl = last ? this.fromQ(last) : { sel: 0, face: 't', blocks: this.RL().BLANK.map(([x, r, c]) => ({ x, r, c, s: false, cells: [] })) };
            C._rl.blocks.forEach(b => { b.cells = []; this.pad(b); });
        }
        return C._rl;
    },
    pad: function (b) { while (b.cells.length < b.r * b.c) b.cells.push({ t: '', h: false }); b.cells.length = b.r * b.c; },
    used: function (b) { return b.cells.reduce((n, c, k) => (c.t.trim() ? k + 1 : n), 0); },
    words: function (b) { return b.cells.filter(c => c.t.trim()).length; },
    hasWords: function (C) { return !!(C && C.currentType === 'sort' && C.rankPick === 'rl' && C._rl && C._rl.blocks.some(b => this.words(b))); },
    toQ: function (C) {
        const st = this.state(C);
        return {
            rp: 'rl', c: [],
            rlBoard: { b: st.blocks.map(b => Object.assign({ x: b.x, r: b.r, c: b.c, w: b.cells.map(c => c.t.trim()) }, b.s ? { s: 1 } : {})) },
            correct: st.blocks.flatMap((b, i) => b.cells.map((c, k) => (c.h && c.t.trim() ? `${i}:${k}` : ''))).filter(Boolean).join(','),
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
        const st = this.state(C), RP = window.App.RulePanel, I = (n) => window.App.Icons ? window.App.Icons.svg(n, 18) : '', M = this.RL().MAX;
        const num = (id, max) => RP.num(id, '', '', { min: 1, max });
        box.innerHTML = `<div class="rle-top"><div class="seg-ctl rle-face" role="radiogroup" aria-label="押した時">${[['t', '言葉'], ['h', '当たり']].map(([k, t]) => `<button type="button" role="radio" data-face="${k}">${t}</button>`).join('')}</div>
                <div class="pbg-size"><span class="pbg-size-k">段</span>${num('rle-n', M.b)}</div></div>
            <div class="pbg-size rle-size"><span class="pbg-size-k">縦</span>${num('rle-r', M.r)}<span class="pbg-size-k">×　横</span>${num('rle-c', M.c)}
                <button type="button" class="rle-cut">分ける</button><button type="button" class="rle-del" aria-label="段を消す">${I('trash')}</button></div>
            <div id="rl-board"></div>`;
        const $ = (s) => box.querySelector(s), board = $('#rl-board');
        box.querySelectorAll('.pbg-size input').forEach(i => i.classList.add('qc-num')); // 数の見た目は roulette.css で
        this.paint(C, box);
        box.querySelectorAll('[data-face]').forEach(b => { b.onclick = () => { st.face = b.dataset.face; this.marks(C, box); }; });
        $('#rle-n').onchange = (e) => this.setCount(C, box, Number(e.target.value) || 1);
        $('#rle-r').onchange = (e) => this.setSize(C, box, 'r', Number(e.target.value) || 1);
        $('#rle-c').onchange = (e) => this.setSize(C, box, 'c', Number(e.target.value) || 1);
        $('.rle-cut').onclick = () => this.cut(C, box);
        $('.rle-del').onclick = () => this.drop(C, box, st.sel);
        const cellOf = (el) => { const c = el.closest('.rle-c'); if (!c) return null; const [b, k] = c.dataset.a.split(':').map(Number); return { el: c, b, k, v: st.blocks[b].cells[k] }; };
        board.oninput = (e) => {
            if (e.target.matches('.rle-x')) e.target.style.setProperty('--w', Math.max(1, e.target.value.length));
            const c = cellOf(e.target);
            if (e.target.matches('.rle-t') && c) {
                c.v.t = e.target.value.replace(/\n/g, ' ');
                c.el.querySelector('span').textContent = c.v.t;
                c.el.classList.toggle('is-empty', !c.v.t.trim());
                this.marks(C, box);
                clearTimeout(this._ft); this._ft = setTimeout(() => this.RL().fit(board), 150);
            }
        };
        board.onchange = (e) => {
            const c = cellOf(e.target);
            if (e.target.matches('.rle-h') && c) { c.v.h = e.target.checked; this.marks(C, box); }
            if (e.target.matches('.rle-x')) { const b = st.blocks[Number(e.target.closest('[data-b]').dataset.b)]; if (Number(e.target.value) > 0) b.x = Math.max(window.App.RankPick.RATE.min, this.RL().rate(e.target.value)); e.target.value = b.x; e.target.style.setProperty('--w', String(b.x).length); }
        };
        const select = (e) => { const b = e.target.closest('[data-b]'); if (b && Number(b.dataset.b) !== st.sel) { st.sel = Number(b.dataset.b); this.marks(C, box); } };
        board.addEventListener('pointerdown', select);
        board.addEventListener('focusin', select);
        board.onclick = (e) => {
            const c = cellOf(e.target);
            if (!c) return;
            if (st.face === 'h') { const h = c.el.querySelector('.rle-h'); h.checked = !h.checked; h.dispatchEvent(new Event('change', { bubbles: true })); this.save(); } // 印は元の欄を通して付ける（プレビュー・書きかけも同じ道で動く）
            else if (this.phone()) window.App.PanelCell.open(c.el);
            else c.el.querySelector('.rle-t').focus();
        };
        // Enter で次のマスへ
        board.onkeydown = (e) => {
            if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || !e.target.matches('.rle-t')) return;
            e.preventDefault();
            const l = [...board.querySelectorAll('.rle-t')], n = l[l.indexOf(e.target) + 1];
            if (n) n.focus(); else e.target.blur();
        };
        this.pasteBtn(C, box);
    },
    save: function () { if (window.App.CreatorDraft) window.App.CreatorDraft.saveSoon(); },
    // 盤を描く（マスは欄を持つ。PCはその欄に書き、スマホは panel_cell.js がこの欄へ入れる）
    paint: function (C, box) {
        const board = box.querySelector('#rl-board'), RL = this.RL(), M = window.App.RankPick.RATE;
        if (!board) return;
        board.innerHTML = RL.boardHtml(RL.grid(this.toQ(C), true), {
            cls: 'rlb-edit',
            cell: (c) => ({ cls: 'rle-c', html: `<span>${this.esc(c.t)}</span><textarea class="rle-t pc-ta" rows="1" aria-label="言葉"${this.phone() ? ' tabindex="-1"' : ''}>${this.esc(c.t)}</textarea><input type="hidden" class="rle-h"${this.state(C).blocks[c.b].cells[c.k].h ? ' checked' : ''}>` }),
            x: (b) => `<label>×<input type="number" class="rle-x qc-num" style="--w:${String(b.x).length}" value="${b.x}" min="${M.min}" max="${M.max}" step="0.1" inputmode="decimal" aria-label="倍率" data-np-label="倍率" data-np-unit="倍"></label>`,
        });
        this.marks(C, box);
        RL.fitWatch(board);
    },
    // 印だけ合わせる（書いている欄は作り直さない）
    marks: function (C, box) {
        const st = this.state(C), b = st.blocks[st.sel = Math.max(0, Math.min(st.sel, st.blocks.length - 1))], $ = (s) => box.querySelector(s);
        box.querySelectorAll('[data-face]').forEach(x => { const on = x.dataset.face === st.face; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        box.querySelectorAll('#rl-board [data-b]').forEach(x => x.classList.toggle('is-sel', Number(x.dataset.b) === st.sel));
        box.querySelectorAll('#rl-board .rle-c').forEach(x => { const [i, k] = x.dataset.a.split(':').map(Number), c = st.blocks[i].cells[k]; x.classList.toggle('is-hit', c.h); });
        $('#rl-board').classList.toggle('is-pick', st.face === 'h');
        $('#rle-n').value = st.blocks.length; $('#rle-r').value = b.r; $('#rle-c').value = b.c;
    },
    // 形を変えた後: 描き直して、小さなモニターと書きかけも合わせる
    changed: function (C, box) {
        this.paint(C, box);
        if (C.applyDesignToPreview) C.applyDesignToPreview();
        this.save();
    },
    // 縦・横: 言葉のあるマスは消さない（入りきらない分は、もう片方を増やす）
    setSize: function (C, box, k, v) {
        const st = this.state(C), b = st.blocks[st.sel], M = this.RL().MAX, need = Math.max(1, this.used(b)), o = k === 'r' ? 'c' : 'r';
        const n = Math.max(1, Math.min(M[k], v)), other = Math.max(b[o], Math.ceil(need / n));
        if (other <= M[o]) { b[k] = n; b[o] = other; this.pad(b); }
        this.changed(C, box);
    },
    // 次の段の倍率の見当
    nextX: function (x) { return [2, 3, 5, 10, 20, 30, 50, 100].find(n => n > x) || Math.min(window.App.RankPick.RATE.max, x * 2); },
    setCount: async function (C, box, v) {
        const st = this.state(C), n = Math.max(1, Math.min(this.RL().MAX.b, v));
        while (st.blocks.length < n) {
            const last = st.blocks[st.blocks.length - 1], b = { x: this.nextX(last.x), r: 1, c: last.s ? 4 : last.c, s: false, cells: [] };
            this.pad(b); st.blocks.push(b); st.sel = st.blocks.length - 1;
        }
        const lost = st.blocks.slice(n);
        if (lost.length && await this.okToDrop(lost)) st.blocks.length = n;
        this.changed(C, box);
    },
    okToDrop: async function (list) {
        const n = list.reduce((s, b) => s + this.words(b), 0);
        return !n || await window.App.Dialog.confirm(`言葉 ${n}個も消えます`, { ok: '段を消す', danger: true });
    },
    drop: async function (C, box, i) {
        const st = this.state(C), b = st.blocks[i];
        if (st.blocks.length < 2 || !(await this.okToDrop([b]))) return;
        if (!b.s && st.blocks[i + 1] && st.blocks[i + 1].s) st.blocks[i + 1].s = false; // 横に並ぶ段の先頭を消した時は、次が先頭に
        st.blocks.splice(i, 1);
        st.sel = Math.max(0, i - 1);
        this.changed(C, box);
    },
    // 1つの段を、左右2つの倍率に（列ごと分けるので、言葉の場所は変わらない）
    cut: function (C, box) {
        const st = this.state(C), b = st.blocks[st.sel];
        if (st.blocks.length >= this.RL().MAX.b) return;
        const L = Math.ceil(b.c / 2), w = b.c, R = Math.max(1, w - L);
        const part = (from, n) => Array.from({ length: b.r * n }, (_, k) => b.cells[Math.floor(k / n) * w + from + k % n]);
        const right = { x: this.nextX(b.x), r: b.r, c: R, s: true, cells: w > 1 ? part(L, R) : [] };
        b.cells = part(0, L); b.c = L;
        this.pad(right);
        st.blocks.splice(st.sel + 1, 0, right);
        st.sel++;
        this.changed(C, box);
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
            const c = Math.max(...b.rows.map(r => r.length));
            return { x: b.x, r: b.rows.length, c, s: false, cells: b.rows.flatMap(r => Array.from({ length: c }, (_, k) => ({ t: r[k] || '', h: false }))) };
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
            const all = ov.querySelector('#pb-paste-replace').checked ? list : st.blocks.filter(b => this.words(b)).concat(list);
            if (all[0]) all[0].s = false;
            st.blocks = all.slice(0, this.RL().MAX.b);
            st.sel = 0;
            this.changed(C, box);
            window.App.Ui.showToast(`${st.blocks.reduce((n, b) => n + this.words(b), 0)}マスの盤になりました`);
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
