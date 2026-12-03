/* =========================================================
 * public_sets.js — 公開セット（みんなのセット）
 *   作った人が保存したセットに「公開」の印を付けると、ほかの人が「みんなのセット」から選んで遊べる。
 *   データ:
 *     public_sets/{uid}_{key}      … { owner, set: セットの中身の写し, updatedAt }
 *     public_sets_meta/{uid}_{key} … 一覧用の軽い情報（題名・問題数・形式・自動で進められるか）
 *   直せるのは作った人だけ（database.rules.json）。元のセットを保存し直すと写しも新しくなる。
 *   遊び方は2つ: 選んだ人が司会者になる／司会者なしで自動で進める（auto_host.js、ボタンで答える形式だけ）
 * ========================================================= */
window.App = window.App || {};

App.PublicSets = {
    TYPE_LABEL: { choice: '選択式', sort: '並べ替え', free: '一問一答', multi: '多答', assoc: '連想' },

    uid: function () { return window.App.State.currentShowId; },
    idOf: function (key) { return `${this.uid()}_${key}`; },
    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },

    // 司会者なしで進められるか — 解答者が一斉にボタンで答えて、自動で判定できる形式だけ
    canAuto: function (data) {
        const qs = Array.isArray(data && data.questions) ? data.questions : [];
        if (!qs.length) return false;
        const conf = Object.assign({}, data.config || {}, { mode: 'normal' });
        const RE = window.App.RuleEngine;
        if (!RE || !RE.context) return false;
        const ctx = RE.context(conf, qs);
        const g = (data.config && data.config.gameType) || 'score';
        return !!ctx.autoJudge && !ctx.isPanel && !ctx.isDobon && !ctx.isBlackjack && !['territory'].includes(g);
    },

    kindLabel: function (meta) {
        const g = meta && meta.gameType;
        if (g === 'territory') return '陣取り';
        return this.TYPE_LABEL[meta && meta.typeCat] || 'クイズ';
    },

    buildMeta: function (data) {
        const D = window.App.Dashboard;
        const m = D && D.buildSetMeta ? D.buildSetMeta(data) : { title: data.title || '', qCount: (data.questions || []).length };
        return {
            owner: this.uid(),
            title: m.title || '名前なし',
            qCount: m.qCount || 0,
            countLabel: m.countLabel || null,
            typeCat: m.typeCat || 'unknown',
            gameType: (data.config && data.config.gameType) || 'score',
            auto: this.canAuto(data),
            updatedAt: firebase.database.ServerValue.TIMESTAMP,
        };
    },

    // 公開する（すでに公開中なら写しを新しくする）
    publish: async function (key, opts) {
        opts = opts || {};
        const uid = this.uid();
        if (!uid) return false;
        const snap = await window.db.ref(`saved_sets/${uid}/${key}`).once('value');
        const data = snap.val();
        if (!data) return false;
        const qs = Array.isArray(data.questions) ? data.questions : [];
        if (!qs.length) { if (!opts.silent) window.App.Dialog.alert('問題が1つもないセットは公開できません。'); return false; }
        const bad = window.App.QuizCheck ? window.App.QuizCheck.incompleteIn(qs).length : 0;
        if (bad) { if (!opts.silent) window.App.Dialog.alert(`未完成の問題が${bad}問あるため公開できません。「編集する」から直してください。`); return false; }
        if (!opts.silent) {
            const ok = await window.App.Dialog.confirm(`「${data.title || '名前なし'}」を公開しますか？\nほかの人が「みんなのセット」から選んで遊べるようになります。直せるのはあなただけです。`, { title: '公開する', ok: '公開する', cancel: 'やめる' });
            if (!ok) return false;
        }
        const id = this.idOf(key);
        const copy = JSON.parse(JSON.stringify(data));
        delete copy.isPublic;
        await window.db.ref(`public_sets/${id}`).set({ owner: uid, set: copy, updatedAt: firebase.database.ServerValue.TIMESTAMP });
        await window.db.ref(`public_sets_meta/${id}`).set(this.buildMeta(data));
        await window.db.ref(`saved_sets/${uid}/${key}/isPublic`).set(true);
        window.db.ref(`saved_sets_meta/${uid}/${key}/isPublic`).set(true).catch(() => {});
        if (!opts.silent) window.App.Ui.showToast('公開しました（「みんなのセット」に出ます）');
        return true;
    },

    unpublish: async function (key, opts) {
        opts = opts || {};
        const uid = this.uid();
        if (!uid) return;
        if (!opts.silent) {
            const ok = await window.App.Dialog.confirm('公開をやめますか？「みんなのセット」から消えます（あなたのセットはそのまま残ります）。', { title: '公開をやめる', ok: '公開をやめる', cancel: 'やめない' });
            if (!ok) return;
        }
        const id = this.idOf(key);
        await window.db.ref(`public_sets_meta/${id}`).remove().catch(() => {});
        await window.db.ref(`public_sets/${id}`).remove().catch(() => {});
        await window.db.ref(`saved_sets/${uid}/${key}/isPublic`).remove().catch(() => {});
        window.db.ref(`saved_sets_meta/${uid}/${key}/isPublic`).remove().catch(() => {});
        if (!opts.silent) window.App.Ui.showToast('公開をやめました');
    },

    // セットを保存し直した時 — 公開中なら写しも新しくする（未完成の問題があれば写しは前のまま）
    afterSave: function (key) {
        const uid = this.uid();
        if (!uid || !key) return;
        window.db.ref(`saved_sets/${uid}/${key}/isPublic`).once('value').then(s => {
            if (!s.val()) return;
            window.db.ref(`saved_sets_meta/${uid}/${key}/isPublic`).set(true).catch(() => {});
            this.publish(key, { silent: true }).then(ok => {
                if (!ok) window.App.Ui.showToast('未完成の問題があるため、公開中のセットは前の内容のままです');
            });
        }).catch(() => {});
    },

    // ---------------------------------------------------------
    // みんなのセット — 一覧
    // ---------------------------------------------------------
    open: function () {
        window.App.Ui.showView(document.getElementById('public-sets-view'));
        this.load();
    },

    load: function () {
        const list = document.getElementById('public-set-list');
        if (!list) return;
        list.innerHTML = '<p class="ps-empty">読み込み中…</p>';
        window.db.ref('public_sets_meta').orderByChild('updatedAt').limitToLast(200).once('value').then(snap => {
            const items = [];
            snap.forEach(c => { const v = c.val(); if (v && v.title) items.push(Object.assign({ id: c.key }, v)); });
            items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
            this._items = {};
            items.forEach(it => { this._items[it.id] = it; });
            this.render();
        }).catch((e) => {
            // 読む許可が無い（データベースの決まりに公開セットの決まりがまだ入っていない）時は、そう出す
            //   — 前は何の時も「読み込めませんでした」だけで、原因が分からなかった
            const denied = /permission/i.test(String((e && (e.code || e.message)) || ''));
            list.innerHTML = denied
                ? '<p class="ps-empty">みんなのセットを読む許可がありません。データベースの決まり（database.rules.json）を Firebase に貼り直すと見られるようになります。</p>'
                : '<p class="ps-empty">読み込めませんでした。通信を確かめて、少し待ってから開き直してください。</p>';
            console.warn('public sets load failed', e);
        });
    },

    render: function () {
        const list = document.getElementById('public-set-list');
        if (!list) return;
        const q = (document.getElementById('public-set-search')?.value || '').trim().toLowerCase();
        const items = Object.values(this._items || {}).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
            .filter(it => !q || String(it.title).toLowerCase().includes(q));
        if (!items.length) { list.innerHTML = `<p class="ps-empty">${q ? '見つかりませんでした' : 'まだ公開されたセットはありません'}</p>`; return; }
        const me = this.uid();
        list.innerHTML = items.map(it => `
            <div class="dash-list-item pub-item" data-id="${this.esc(it.id)}">
                <div class="item-main">
                    <div class="item-title">${this.esc(it.title)}</div>
                    <div class="item-meta"><span class="item-kind">${this.kindLabel(it)}</span><span>${this.esc(it.countLabel || `${it.qCount || 0}問`)}</span>${it.auto ? '<span class="pub-auto">自動で進められる</span>' : ''}${it.owner === me ? '<span class="pub-mine">自分のセット</span>' : ''}</div>
                </div>
                <span class="item-chev">${window.App.Icons.svg('chevron', 18)}</span>
            </div>`).join('');
        list.querySelectorAll('.pub-item').forEach(el => { el.onclick = () => this.openMenu(el.dataset.id); });
    },

    openMenu: function (id) {
        const it = (this._items || {})[id];
        if (!it) return;
        document.getElementById('item-menu-modal')?.remove();
        const I = (n) => window.App.Icons.svg(n, 20);
        const html = `
            <div id="item-menu-modal" class="im-ov">
                <div class="im-box" role="dialog" aria-label="${this.esc(it.title)}">
                    <div class="im-head">
                        <div class="im-title-wrap"><div class="im-title">${this.esc(it.title)}</div><div class="im-kind">${this.kindLabel(it)}・${this.esc(it.countLabel || `${it.qCount || 0}問`)}</div></div>
                        <button type="button" class="im-close" data-act="close" aria-label="閉じる">${window.App.Icons.svg('wrong', 18)}</button>
                    </div>
                    <button type="button" class="im-start" data-act="host">${I('play')}<span>司会者として遊ぶ</span></button>
                    <div class="im-list">
                        ${it.auto ? `<button type="button" class="im-row" data-act="auto">${I('auto')}<span>司会者なしで遊ぶ（自動で進行）</span></button>` : ''}
                        <button type="button" class="im-row" data-act="copy">${I('copy')}<span>自分のセットに複製する</span></button>
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', html);
        const ov = document.getElementById('item-menu-modal');
        const close = () => ov.remove();
        ov.onclick = (e) => {
            if (e.target === ov) return close();
            const b = e.target.closest('[data-act]');
            if (!b) return;
            close();
            const act = b.dataset.act;
            if (act === 'host') this.play(id, 'host');
            else if (act === 'auto') this.play(id, 'auto');
            else if (act === 'copy') this.copy(id);
        };
    },

    fetchSet: function (id) {
        return window.db.ref(`public_sets/${id}/set`).once('value').then(s => s.val());
    },

    play: async function (id, how) {
        let data = null;
        try { data = await this.fetchSet(id); } catch (e) { }
        if (!data || !(data.questions || []).length) { window.App.Ui.showToast('このセットは公開をやめたか、読み込めませんでした'); this.load(); return; }
        data = JSON.parse(JSON.stringify(data));
        if (how === 'auto') {
            if (!window.App.AutoHost) { window.App.Ui.showToast('自動進行を読み込めませんでした'); return; }
            window.App.AutoHost.start(data);
        } else {
            window.App.Studio.quickStart(data);
        }
    },

    // ほかの人のセットを自分の保存したセットに写す（公開の印は付けない）
    copy: async function (id) {
        const data = await this.fetchSet(id).catch(() => null);
        if (!data) { window.App.Ui.showToast('読み込めませんでした'); return; }
        const uid = this.uid();
        const copy = JSON.parse(JSON.stringify(data));
        delete copy.isPublic;
        copy.title = `【複製】${copy.title || '名前なし'}`;
        copy.createdAt = firebase.database.ServerValue.TIMESTAMP;
        const ref = window.db.ref(`saved_sets/${uid}`).push();
        await ref.set(copy);
        if (window.App.Dashboard && window.App.Dashboard.buildSetMeta) window.db.ref(`saved_sets_meta/${uid}/${ref.key}`).set(window.App.Dashboard.buildSetMeta(copy));
        window.App.Ui.showToast('保存したセットに複製しました');
    },
};
