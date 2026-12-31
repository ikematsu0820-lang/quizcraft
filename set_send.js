/* =========================================================
 * set_send.js — 今のセットの問題を、別のセットへ送る（コピー／移動）
 *
 *   問題一覧の「選択」→ 問題を押して選ぶ（金の丸）→「別のセットへ」→ 送り先のセットと コピー／移動 を選ぶ（「写す／移す」は同じ読みで聞き分けにくいのでやめた 2026-12-29 持ち主）。
 *   送り先は開かずに、保存してある問題の最後に足すだけ（送り先のほかの問題・ルール・デザインには触らない）。
 *   送った問題の見た目は送り先の見た目にそろえ、口頭／手書きは送り先に合わせる（set_merge.js carryCopy）。
 *   受け渡しできるセットは「他セットから追加」と同じ（同じ形式どうし。一問一答の形はスライドショー・数字予想・陣取りとも）。
 *   移動は、送れたら今のセットから消して、今のセットを保存する。
 *   スマホは #cs-screen（creator_script.js）、PCは左の問題一覧（creator_desktop.js）。（2026-12-29 持ち主）
 *   送り先の選び方は SetMerge.pickList（フォルダごと・名前で探す・最近、番組のセット選びと同じ）。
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

    // 何個か選ぶ状態に入る・出るボタンの名前 — 問題一覧（スマホ・PC）と保存したセットの一覧で同じ（2026-12-31 持ち主「選ぶを選択にして欲しいな」）
    pickWord: function (on) { return on ? 'やめる' : '選択'; },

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
            btn.textContent = this.pickWord(this.picking);
        }
        scr.querySelector('.cs-barmerge')?.classList.toggle('hidden', !(this.M() && this.M().canMerge()));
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
            btn.textContent = this.pickWord(this.picking);
        }
        document.getElementById('sm-pc-btn')?.classList.toggle('hidden', !(this.M() && this.M().canMerge()));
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
        window.db.ref(`saved_sets_meta/${showId}`).once('value').then(snap => fam === 'free' ? M.readForms(showId, snap.val() || {}) : snap.val() || {}).then(meta => {
            const list = Object.entries(meta)
                .filter(([k, m]) => k !== editing && M.canSend(fam, m))
                .sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
            this._list = list;
            this._start = M.hereFolder(meta);
            this.renderDest(ov, picked);
        }).catch(err => {
            ov.querySelector('.sm-body').innerHTML = `<p class="sm-empty">読み込めませんでした（${this.esc(err.message || err.code || '')}）</p>`;
        });
    },
    // 送り先はフォルダごと・名前で探す・最近（SetMerge.pickList — 他セットから追加と同じ選び方）
    //   コピー／移動 と「◯◯にコピー」は下に止める（長い一覧でも見える）
    renderDest: function (ov, picked) {
        const M = this.M();
        const body = ov.querySelector('.sm-body');
        const list = this._list || [];
        if (!list.length) { body.innerHTML = '<p class="sm-empty">送れるセットなし</p>'; return; }
        const pl = M.pickList(body, list, {
            start: this._start,
            recentKey: 'qc_send_recent',
            selected: () => this._dest,
            onPick: (key) => { this._dest = key; pl.paint(); this.paintFoot(body, picked); },
            foot: '<div class="sm-foot ss-foot hidden"></div>',
        });
        this.paintFoot(body, picked);
    },
    paintFoot: function (body, picked) {
        const foot = body.querySelector('.ss-foot');
        const dest = (this._list || []).find(([k]) => k === this._dest);
        if (!foot) return;
        foot.classList.toggle('hidden', !dest);
        if (!dest) { foot.innerHTML = ''; return; }
        foot.innerHTML = `
            <div class="ss-seg" role="group" aria-label="コピー・移動">
                <button type="button" data-how="copy" class="${this._how === 'copy' ? 'on' : ''}">コピー</button>
                <button type="button" data-how="move" class="${this._how === 'move' ? 'on' : ''}">移動</button>
            </div>
            <p class="ss-note" hidden></p>
            <button type="button" class="sm-go ss-go">${this.esc(dest[1].title || '名前なし')}${this._how === 'move' ? 'へ移動' : 'にコピー'}</button>`;
        this.cellNote(foot.querySelector('.ss-note'), dest, () => picked);
        foot.querySelectorAll('[data-how]').forEach(b => { b.onclick = () => { this._how = b.dataset.how; this.paintFoot(body, picked); }; });
        const go = foot.querySelector('.ss-go');
        go.onclick = () => this.send(this._dest, this._how === 'move', picked, go);
        // 選んだ行が下の帯に隠れたら、帯の上まで送る
        body.querySelector('.sm-set.on')?.scrollIntoView({ block: 'nearest' });
    },

    // 送り先がパネルの時: 入らない数と写らない物を、押す前に下の帯に出す（set_pick.js も使う）
    cellNote: async function (el, dest, picked) {
        if (!el || !dest || !this.M().cellSet(dest[1])) return;
        const snap = await window.db.ref(`saved_sets/${window.App.State.currentShowId}/${dest[0]}`).once('value');
        const qs = await picked();
        const p = snap.val() && window.App.QaCells.plan(snap.val(), qs);
        if (!p || !el.isConnected) return;
        el.textContent = [p.left.length ? `残り ${p.left.length}問` : '', p.lost ? `写らない：${p.lost}` : ''].filter(Boolean).join('　');
        el.hidden = !el.textContent;
        if (!el.hidden) document.querySelector('#sm-overlay .sm-set.on')?.scrollIntoView({ block: 'nearest' });
    },

    // 送り先 item に picked を足す中身を作る（書き込まない。ほかの問題は書きかえない。まとめて写す set_pick.js も使う）
    //   いつもは最後に足す。一問一答 → パネル（1対1・ジャンル×点）は、空いているマスに（qa_cells.js plan）
    //   戻り値 { wrong: 違う形式の名前 } か { up: 書く所と中身, back: 元の中身, all: 足した後の問題, put: 足した数, left: 入らなかった問題 }
    plan: function (item, picked, fam) {
        const M = this.M();
        const raw = item.questions || [];
        const entries = Array.isArray(raw) ? raw.map((q, i) => [i, q]) : Object.keys(raw).map(k => [Number(k), raw[k]]);
        const have = entries.filter(([i, q]) => !isNaN(i) && q).sort((a, b) => a[0] - b[0]);
        const first = have.length ? have[0][1] : null;
        // 送り先の形式を中身で確かめる（一覧の札だけでは分からないセットがある）
        if (first && fam === 'free' && window.App.QaCells.kindOf(first)) return window.App.QaCells.plan(item, picked) || { wrong: '多答' };
        if (first && M.family(first) !== fam) return { wrong: M.NAMES[M.family(first)] || 'ほかの形式' };
        const ref0 = have.map(([, q]) => q).find(q => /_(oral|written)$/.test(q.type || '')) || first || {};
        const suffix = (/_(oral|written)$/.exec(ref0.type || '') || [])[1];
        // 見た目は送り先の1問目と同じに（写真の参照 @img:N は同じセットの中なので、そのまま使える）
        const look = first ? { layout: first.layout, align: first.align, cAlign: first.cAlign, design: first.design }
            : { layout: 'standard', align: 'center', cAlign: 'left', design: item.design };
        const next = have.length ? have[have.length - 1][0] + 1 : 0;
        const strip = (v) => {
            if (Array.isArray(v)) return v.map(x => (x === undefined ? null : strip(x)));
            if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) o[k] = strip(v[k]); }); return o; }
            return v;
        };
        const added = picked.map(src => {
            const q = M.carryCopy(src, suffix);
            Object.keys(look).forEach(k => { if (look[k] !== undefined && look[k] !== null) q[k] = JSON.parse(JSON.stringify(look[k])); });
            return strip(q);
        });
        const up = {}, back = {};
        added.forEach((q, n) => { up[`questions/${next + n}`] = q; back[`questions/${next + n}`] = null; });
        return { up, back, all: have.map(([, q]) => q).concat(added), added, put: added.length, left: [] };
    },

    // 送り先の今の中身を読み、最後に足す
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
            const plan = this.plan(item, picked, M.currentFamily());
            if (plan.wrong) {
                window.App.Ui.showToast(`形式が違うので送れません（${plan.wrong}）`);
                return;
            }
            if (!plan.put) { window.App.Ui.showToast('空きのマスがありません'); return; }
            const updates = Object.assign({}, plan.up);
            updates.updatedAt = firebase.database.ServerValue.TIMESTAMP;
            await ref.update(updates);
            // 一覧の軽い情報（問題の数・未完成の数・容量）
            try {
                const D = window.App.Dashboard;
                if (D && D.buildSetMeta) {
                    const m = D.buildSetMeta(Object.assign({}, item, { questions: plan.all }));
                    const up = { qCount: m.qCount, bad: m.bad, size: m.size };
                    if (m.countLabel) up.countLabel = m.countLabel;
                    if (m.panel) up.panel = m.panel;
                    await window.db.ref(`saved_sets_meta/${showId}/${key}`).update(up);
                }
            } catch (e) { console.warn('set_send meta', e); }
            const title = item.title || '名前なし';
            M.remember('qc_send_recent', key);
            M.close();
            if (move) {
                const qs = this.qs();
                picked.filter(q => !plan.left.includes(q)).forEach(q => { const i = qs.indexOf(q); if (i >= 0) qs.splice(i, 1); }); // 入らなかった問題は残す
                if (C) { C.insertAt = null; if (C.editingIndex !== null) C.resetForm(); }
            }
            this.picking = false;
            this.picked = [];
            if (C && C.renderList) C.renderList();
            this.redraw();
            window.App.CreatorDraft && window.App.CreatorDraft.saveSoon();
            window.App.Ui.showToast(`「${title}」${move ? 'へ' : 'に'}${plan.put}問${move ? '移動しました' : 'コピーしました'}${plan.left.length ? `・残り${plan.left.length}問` : ''}`);
            // 移動した時は、今のセットからも消したことを保存する（保存してあるセットだけ）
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
