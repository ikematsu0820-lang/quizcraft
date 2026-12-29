/* =========================================================
 * set_send.js — 今のセットの問題を、別のセットへ送る（写す／移す）
 *
 *   問題一覧の「選ぶ」→ 問題を押して選ぶ（金の丸）→「別のセットへ」→ 送り先のセットと 写す／移す を選ぶ。
 *   送り先は開かずに、保存してある問題の最後に足すだけ（送り先のほかの問題・ルール・デザインには触らない）。
 *   送った問題の見た目は送り先の見た目にそろえ、口頭／手書きは送り先に合わせる（set_merge.js carryCopy）。
 *   受け渡しできるセットは「他セットから追加」と同じ（同じ形式どうし。一問一答の形はスライドショー・数字予想・陣取りとも）。
 *   移すは、送れたら今のセットから消して、今のセットを保存する。
 *   スマホは #cs-screen（creator_script.js）、PCは左の問題一覧（creator_desktop.js）。（2026-12-29 持ち主）
 * =======================================================*/

window.App = window.App || {};

App.SetSend = {
    picking: false,
    picked: [],   // 選んだ問題（問題そのもの — 並べ替えても選んだ物はそのまま）
    _dest: null,
    _how: 'copy',

    M: function () { return window.App.SetMerge; },
    C: function () { return window.App.Creator; },
    qs: function () { return (window.App.Data && window.App.Data.createdQuestions) || []; },
    esc: function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },
    icon: function (n) { return window.App.Icons ? window.App.Icons.svg(n) : ''; },

    // 選ぶ ⇄ やめる
    toggle: function () {
        if (this.picking) return this.stop();
        const C = this.C();
        // PCで開いている問題は、直した所を入れてから（足りない所があれば選ばない）
        if (C && C.editingIndex !== null && C.editingIndex !== undefined && !this.mob()) {
            C.update();
            if (C.editingIndex !== null) return;
        }
        if (window.App.CreatorScript && this.mob()) window.App.CreatorScript.commitDraftSilently();
        this.picking = true;
        this.picked = [];
        this.redraw();
    },
    stop: function () {
        this.picking = false;
        this.picked = [];
        this.redraw();
    },
    // スマホの一覧（#cs-screen）が出ているか — 一問一答も択一などの一覧も
    mob: function () { return document.body.classList.contains('cs-on'); },
    redraw: function () {
        const S = window.App.CreatorScript;
        if (S && this.mob()) S.renderCards();
        const D = window.App.CreatorDesktop;
        if (D && D.renderList) D.renderList();
    },
    flip: function (q) {
        const k = this.picked.indexOf(q);
        if (k >= 0) this.picked.splice(k, 1); else this.picked.push(q);
    },
    // 今の並びの順に、まだセットにある物だけ
    pickedNow: function () { const qs = this.qs(); return qs.filter(q => this.picked.includes(q)); },

    // スマホ: カードに丸を付け、押すと選ぶ。上の帯は「◯問・やめる」、下の帯は「別のセットへ」だけ
    decorate: function (box) {
        const scr = document.getElementById('cs-screen');
        if (!scr || !box) return;
        const S = window.App.CreatorScript;
        const qs = this.qs();
        const ok = this.M() && this.M().usable();
        if (this.picking && (!ok || !qs.length || (S && S.pageOpen))) { this.picking = false; this.picked = []; }
        const btn = scr.querySelector('.cs-pickbtn');
        if (btn) {
            btn.classList.toggle('hidden', !ok || !qs.length || !!(S && S.pageOpen));
            btn.textContent = this.picking ? 'やめる' : '選ぶ';
        }
        scr.querySelector('.cs-barmerge')?.classList.toggle('hidden', !ok);
        const n = this.pickedNow().length;
        scr.classList.toggle('cs-picking', this.picking);
        scr.classList.toggle('cs-pick0', this.picking && !n);
        const no = scr.querySelector('.cs-pickno');
        if (no) no.textContent = this.picking ? `${n}問` : '';
        if (!this.picking) return;
        if (box._csSort) box._csSort.option('disabled', true);
        box.querySelectorAll('.cs-card').forEach(card => {
            const q = qs[parseInt(card.dataset.i, 10)];
            const inner = card.querySelector('.cs-card-in');
            if (!inner || !q) return;
            card.classList.remove('open');
            card.classList.toggle('cs-picked', this.picked.includes(q));
            if (!inner.querySelector('.ss-dot')) inner.insertAdjacentHTML('beforeend', `<i class="ss-dot">${this.icon('check')}</i>`);
            inner.onclick = () => { this.flip(q); this.decorate(box); };
        });
    },

    // PC: 行に丸を付け、押すと選ぶ。一覧の下は「別のセットへ」だけ
    decoratePc: function (box) {
        const left = document.getElementById('cp-left');
        if (!left || !box) return;
        const qs = this.qs();
        const ok = this.M() && this.M().usable();
        if (this.picking && (!ok || !qs.length)) { this.picking = false; this.picked = []; }
        const btn = document.getElementById('cp-pick');
        if (btn) {
            btn.classList.toggle('hidden', !ok || !qs.length);
            btn.textContent = this.picking ? 'やめる' : '選ぶ';
        }
        document.getElementById('sm-pc-btn')?.classList.toggle('hidden', !ok);
        const n = this.pickedNow().length;
        left.classList.toggle('cp-picking', this.picking);
        const send = document.getElementById('cp-send');
        if (send) { send.classList.toggle('hidden', !this.picking || !n); send.textContent = n ? `別のセットへ（${n}問）` : '別のセットへ'; }
        document.getElementById('cp-pickdel')?.classList.toggle('hidden', !this.picking || !n);
        if (!this.picking) return;
        box.querySelectorAll('.cp-qrow').forEach(row => {
            const q = qs[parseInt(row.dataset.idx, 10)];
            if (!q) return;
            row.classList.toggle('cs-picked', this.picked.includes(q));
            row.classList.remove('cp-on-row');
            if (!row.querySelector('.ss-dot')) row.insertAdjacentHTML('afterbegin', `<i class="ss-dot">${this.icon('check')}</i>`);
            row.onclick = (e) => { e.preventDefault(); this.flip(q); this.decoratePc(box); };
        });
    },

    // 選んだ問題をまとめて消す（確かめは出さず、元に戻すの帯で全部戻せる — 1問の削除と同じ。2026-12-29 持ち主）
    removePicked: function () {
        const qs = this.qs();
        const idxs = this.pickedNow().map(q => qs.indexOf(q)).filter(i => i >= 0);
        if (!idxs.length) return;
        this.picking = false;
        this.picked = [];
        const S = window.App.CreatorScript, D = window.App.CreatorDesktop;
        if (S && this.mob()) S.removeMany(idxs);
        else if (D && D.removeMany) D.removeMany(idxs);
        this.redraw();
    },

    // 送り先を選ぶ（「他セットから追加」と同じ重ねる画面）
    openDest: function () {
        const M = this.M();
        const picked = this.pickedNow();
        if (!M || !picked.length) return;
        const fam = M.currentFamily();
        const showId = window.App.State.currentShowId;
        if (!showId || !window.db) { window.App.Ui.showToast('保存したセットを読めません（番組IDが未設定）'); return; }
        const ov = M.overlay(`<span class="ps-format">${picked.length}問</span>別のセットへ`, '<p class="ps-note">読み込み中…</p>');
        ov.classList.add('ss-overlay');
        const editing = window.App.State.editingSetId;
        this._dest = null;
        this._how = 'copy';
        window.db.ref(`saved_sets_meta/${showId}`).once('value').then(snap => {
            const meta = snap.val() || {};
            const list = Object.entries(meta)
                .filter(([k, m]) => k !== editing && M.accepts(fam, m))
                .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
            this._list = list;
            // 開いた時は、今のセットが入っているフォルダから（送れるセットが無ければ1つ上へ）
            let cur = (meta[editing] && meta[editing].folder) || window.App.State.lastSetFolder || '';
            while (cur && !list.some(([, m]) => this._under(m.folder || '', cur))) cur = cur.split(this.SEP).slice(0, -1).join(this.SEP);
            this._cur = cur;
            this._q = '';
            this.renderDest(ov, picked);
        }).catch(err => {
            ov.querySelector('.sm-body').innerHTML = `<p class="sm-empty">読み込めませんでした（${this.esc(err.message || err.code || '')}）</p>`;
        });
    },
    // 送り先の選び方は、番組のセット選び（dialog.js の一覧）と同じ — フォルダごとに開き、多い時は名前で探す（2026-12-29 持ち主「選択肢が多すぎる」）
    SEP: '›',
    RECENT: 'qc_send_recent',
    _under: function (path, folder) { return !folder || path === folder || String(path || '').startsWith(folder + this.SEP); },
    _recent: function () { try { return JSON.parse(localStorage.getItem(this.RECENT) || '[]'); } catch (e) { return []; } },
    _remember: function (key) {
        try { localStorage.setItem(this.RECENT, JSON.stringify([key].concat(this._recent().filter(k => k !== key)).slice(0, 10))); } catch (e) { /* noop */ }
    },
    renderDest: function (ov, picked) {
        const body = ov.querySelector('.sm-body');
        const list = this._list || [];
        if (!list.length) { body.innerHTML = '<p class="sm-empty">送れるセットなし</p>'; return; }
        window.App.Dialog && window.App.Dialog.style();
        body.innerHTML = `
            ${list.length > 8 ? '<input class="qd-input qd-find ss-find" type="search" placeholder="名前で探す" enterkeyhint="search">' : ''}
            <div class="ss-list"></div>
            <div class="sm-foot ss-foot hidden"></div>`;
        const find = body.querySelector('.ss-find');
        if (find) find.oninput = () => { this._q = find.value; this.paintDest(ov, picked); };
        this.paintDest(ov, picked);
    },
    paintDest: function (ov, picked) {
        const M = this.M();
        const body = ov.querySelector('.sm-body');
        const box = body.querySelector('.ss-list');
        const list = this._list || [];
        const SEP = this.SEP;
        const path = (f) => String(f || '').split(SEP).join(' › ');
        const svg = (n, s) => (window.App.Icons ? window.App.Icons.svg(n, s || 18) : '');
        const row = ([k, m], extra) => {
            const sub = [`${M.fmtOf(m)}${M.fmtOf(m) ? '・' : ''}${m.countLabel || `${m.qCount || 0}問`}`, extra || ''].filter(Boolean).join('・');
            return `<button type="button" class="qd-opt sm-set${k === this._dest ? ' on' : ''}" data-key="${this.esc(k)}"><span class="ss-name">${this.esc(m.title || '名前なし')}</span><small>${this.esc(sub)}</small></button>`;
        };
        let html = '';
        const q = String(this._q || '').trim().toLowerCase();
        if (q) {
            // 名前で探す: すべてのフォルダから（入っているフォルダを下の行に）
            const hit = list.filter(([, m]) => [m.title || '', m.folder || ''].join(' ').toLowerCase().includes(q));
            html = hit.map(e => row(e, path(e[1].folder))).join('') || '<p class="qd-msg ss-none">該当なし</p>';
        } else {
            const cur = this._cur || '';
            // 最近送ったセット（3つまで）— 一番上の段だけ
            const recent = this._recent().map(k => list.find(e => e[0] === k)).filter(Boolean).slice(0, 3);
            if (recent.length && list.length > 8) {
                html += '<div class="qd-grp">最近</div>' + recent.map(e => row(e, path(e[1].folder))).join('');
                if (!cur) html += '<div class="qd-grp">保存したセット</div>';
            }
            if (cur) {
                const up = cur.split(SEP).slice(0, -1).join(SEP);
                html += `<button type="button" class="qd-opt qd-up" data-up="${this.esc(up)}">${svg('chevron')}<span>${this.esc(path(cur))}</span></button>`;
            }
            const counts = {};
            list.forEach(([, m]) => {
                const f = m.folder || '';
                if (!f || f === cur || !this._under(f, cur)) return;
                const rest = cur ? f.slice(cur.length + SEP.length) : f;
                const child = (cur ? cur + SEP : '') + rest.split(SEP)[0];
                counts[child] = (counts[child] || 0) + 1;
            });
            Object.keys(counts).sort((a, b) => a.localeCompare(b, 'ja')).forEach(f => {
                html += `<button type="button" class="qd-opt qd-fold" data-f="${this.esc(f)}">${svg('folder', 20)}<span>${this.esc(f.split(SEP).pop())}</span><small>${counts[f]}セット</small>${svg('chevron')}</button>`;
            });
            html += list.filter(([, m]) => (m.folder || '') === cur).map(e => row(e)).join('');
        }
        box.innerHTML = html;
        box.querySelectorAll('[data-key]').forEach(b => { b.onclick = () => { this._dest = b.dataset.key; this.paintDest(ov, picked); }; });
        box.querySelectorAll('.qd-fold').forEach(b => { b.onclick = () => { this._cur = b.dataset.f; this.paintDest(ov, picked); body.scrollTop = 0; }; });
        box.querySelectorAll('.qd-up').forEach(b => { b.onclick = () => { this._cur = b.dataset.up; this.paintDest(ov, picked); body.scrollTop = 0; }; });
        // 下の帯: 写す／移す と「◯◯へ写す」— 送り先を選んだ時だけ
        const foot = body.querySelector('.ss-foot');
        const dest = list.find(([k]) => k === this._dest);
        foot.classList.toggle('hidden', !dest);
        if (!dest) { foot.innerHTML = ''; return; }
        foot.innerHTML = `
                <div class="ss-seg" role="group" aria-label="写す・移す">
                    <button type="button" data-how="copy" class="${this._how === 'copy' ? 'on' : ''}">写す</button>
                    <button type="button" data-how="move" class="${this._how === 'move' ? 'on' : ''}">移す</button>
                </div>
                <button type="button" class="sm-go ss-go">${this.esc(dest[1].title || '名前なし')}へ${this._how === 'move' ? '移す' : '写す'}</button>`;
        foot.querySelectorAll('[data-how]').forEach(b => { b.onclick = () => { this._how = b.dataset.how; this.paintDest(ov, picked); }; });
        const go = foot.querySelector('.ss-go');
        go.onclick = () => this.send(this._dest, this._how === 'move', picked, go);
        // 選んだ行が下の帯に隠れたら、帯の上まで送る
        box.querySelector('.sm-set.on')?.scrollIntoView({ block: 'nearest' });
    },

    // 送り先の今の中身を読み、最後に足す（ほかの問題は書きかえない）
    send: async function (key, move, picked, btn) {
        const M = this.M();
        const C = this.C();
        const showId = window.App.State.currentShowId;
        if (!key || !picked.length || this._sending) return;
        this._sending = true;
        if (btn) btn.disabled = true;
        try {
            const ref = window.db.ref(`saved_sets/${showId}/${key}`);
            const snap = await ref.once('value');
            const item = snap.val();
            if (!item) { window.App.Ui.showToast('送り先のセットが見つかりません'); return; }
            const raw = item.questions || [];
            const entries = Array.isArray(raw) ? raw.map((q, i) => [i, q]) : Object.keys(raw).map(k => [Number(k), raw[k]]);
            const have = entries.filter(([i, q]) => !isNaN(i) && q);
            const first = have.length ? have.slice().sort((a, b) => a[0] - b[0])[0][1] : null;
            // 送り先の形式を中身で確かめる（一覧の札だけでは分からないセットがある）
            const fam = M.currentFamily();
            if (first && M.family(first) !== fam) {
                window.App.Ui.showToast(`形式が違うので送れません（${M.NAMES[M.family(first)] || 'ほかの形式'}）`);
                return;
            }
            const ref0 = have.map(([, q]) => q).find(q => q && /_(oral|written)$/.test(q.type || '')) || first || {};
            const suffix = (/_(oral|written)$/.exec(ref0.type || '') || [])[1];
            // 見た目は送り先の1問目と同じに（写真の参照 @img:N は同じセットの中なので、そのまま使える）
            const look = first ? { layout: first.layout, align: first.align, cAlign: first.cAlign, design: first.design }
                : { layout: 'standard', align: 'center', cAlign: 'left', design: item.design };
            let next = have.length ? Math.max(...have.map(([i]) => i)) + 1 : 0;
            const strip = (v) => {
                if (Array.isArray(v)) return v.map(x => (x === undefined ? null : strip(x)));
                if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) o[k] = strip(v[k]); }); return o; }
                return v;
            };
            const updates = {};
            const added = [];
            picked.forEach(src => {
                const q = M.carryCopy(src, suffix);
                Object.keys(look).forEach(k => { if (look[k] !== undefined && look[k] !== null) q[k] = JSON.parse(JSON.stringify(look[k])); });
                const clean = strip(q);
                updates[`questions/${next}`] = clean;
                added.push(clean);
                next++;
            });
            updates.updatedAt = firebase.database.ServerValue.TIMESTAMP;
            await ref.update(updates);
            // 一覧の軽い情報（問題の数・未完成の数・容量）
            try {
                const D = window.App.Dashboard;
                if (D && D.buildSetMeta) {
                    const all = have.map(([, q]) => q).concat(added);
                    const m = D.buildSetMeta(Object.assign({}, item, { questions: all }));
                    const up = { qCount: m.qCount, bad: m.bad, size: m.size };
                    if (m.countLabel) up.countLabel = m.countLabel;
                    await window.db.ref(`saved_sets_meta/${showId}/${key}`).update(up);
                }
            } catch (e) { console.warn('set_send meta', e); }
            const title = item.title || '名前なし';
            this._remember(key);
            M.close();
            if (move) {
                const qs = this.qs();
                picked.forEach(q => { const i = qs.indexOf(q); if (i >= 0) qs.splice(i, 1); });
                if (C) { C.insertAt = null; if (C.editingIndex !== null) C.resetForm(); }
            }
            this.picking = false;
            this.picked = [];
            if (C && C.renderList) C.renderList();
            this.redraw();
            window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
            window.App.Ui.showToast(`「${title}」へ${picked.length}問${move ? '移しました' : '写しました'}`);
            // 移した時は、今のセットからも消したことを保存する（保存してあるセットだけ）
            if (move && window.App.State.editingSetId && C && C.save) await C.save();
        } catch (e) {
            console.error('set_send', e);
            window.App.Ui.showToast(`送れませんでした（${(e && (e.code || e.message)) || e}）`);
        } finally {
            this._sending = false;
            if (btn) btn.disabled = false;
        }
    },
};
