/* =========================================================
 * public_sets.js — 公開セット（みんなのセット）
 *   作った人が保存したセットに「公開」の印を付けると、ほかの人が「みんなのセット」から選んで遊べる。
 *   データ:
 *     public_sets/{uid}_{key}      … { owner, set: セットの中身の写し, updatedAt }
 *     public_sets_meta/{uid}_{key} … 一覧用の軽い情報（題名・問題数・形式・自動で進められるか）
 *   直せるのは作った人だけ（database.rules.json）。元のセットを保存し直すと写しも新しくなる。
 *   遊び方は2つ: 選んだ人が司会者になる／司会者なしで自動で進める（auto_host.js）
 *
 *   持ち主と決めたこと（2026-12）
 *     ・公開できるのは択一・並べ替えのセットだけ（どれも司会者なしで遊べる）。ゲーム・ほかの形式は公開しない
 *     ・画像入りのセットは、画像を Storage に移す（E8）までは公開しない
 *     ・公開する時に「作った人の名前」「紹介文」「複製を許すか（初めは許さない）」を決める
 *     ・一覧は1本。題名で探す＋「新しい順／よく遊ばれている順」。遊んだ回数（plays）を数える
 *     ・選んだ時は紹介文とルールの説明。遊び方の2つは同じ見た目（2027-01-01 持ち主）
 *     ・不適切なセットへの備え（通報など）は今は作らない
 * ========================================================= */
window.App = window.App || {};

App.PublicSets = {
    TYPE_LABEL: { choice: '択一', sort: '並べ替え', free: '一問一答', multi: '多答', assoc: '連想' },

    uid: function () { return window.App.State.currentShowId; },
    idOf: function (key) { return `${this.uid()}_${key}`; },
    // ---- 公開の印と写し（2027-01-01）----
    //   公開の場所（public_sets・public_sets_meta）は、データベースの決まりによっては読むだけで断られる。
    //   公開していないセットの操作では触らない。触るのはこのファイルだけで、公開中かは isOn の1か所で決める（試験 dev/tests/public_shut.js）
    homes: function (key) { return [`public_sets/${this.idOf(key)}`, `public_sets_meta/${this.idOf(key)}`]; },
    // 公開中か — 自分の置き場所にある印（中身・一覧のどちらか）だけで分かる
    isOn: function (...own) { return own.some(v => !!(v && v.isPublic)); },
    // 印を付ける・外す書き込み（中身と一覧でずれないよう、いつも2つ一緒に）
    marks: function (key, on) {
        return Object.fromEntries(['saved_sets', 'saved_sets_meta'].map(r => [`${r}/${this.uid()}/${key}/isPublic`, on ? true : null]));
    },
    // 公開中のセットの写し [場所, 中身]（ある物だけ）。公開中と分かってから呼ぶ
    copies: async function (key) {
        const all = await Promise.all(this.homes(key).map(async p => [p, (await window.db.ref(p).once('value')).val()]));
        return all.filter(x => x[1] !== null);
    },
    // 消した写しを戻す時の中身 — 遊ばれた回数は、決まりで1ずつしか書けないので戻さない（0から）
    forPutBack: function (p, v) { return p.startsWith('public_sets_meta/') ? { ...v, plays: null } : v; },
    // 公開の印を外した中身（複製・取り込み・公開する写し — 印ごと写すと、公開していないのに公開中になる）
    plain: function (data) { const { isPublic, publishInfo, ...rest } = JSON.parse(JSON.stringify(data)); return rest; },
    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },

    // 司会者なしで進められるか — 解答者が一斉にボタンで答えて、自動で判定できる形式だけ
    canAuto: function (data) {
        const qs = Array.isArray(data && data.questions) ? data.questions : [];
        if (!qs.length || window.App.Deck.on(data.config)) return false;
        const conf = Object.assign({}, data.config || {}, { mode: 'normal' });
        const RE = window.App.RuleEngine;
        if (!RE || !RE.context) return false;
        const ctx = RE.context(conf, qs);
        const g = (data.config && data.config.gameType) || 'score';
        return !!ctx.autoJudge && !ctx.isPanel && !ctx.isDobon && !ctx.isBlackjack && !['territory'].includes(g);
    },

    // 公開できる形式か（セットの画面に「公開する」を出すか）— 択一・並べ替えで、司会者なしで遊べる物。順位予想（q.rp）は出さない（2026-12-24 確認 8）
    kindOk: function (data) {
        const qs = Array.isArray(data && data.questions) ? data.questions : Object.values((data && data.questions) || {});
        return qs.length > 0 && qs.every(q => q && ['choice', 'sort'].includes(q.type) && !q.rp && !q.sides) && this.canAuto(data);
    },
    // 公開できるか — できない時は理由の文を返す（できる時は ''）
    publishBlock: function (data) {
        const qs = Array.isArray(data && data.questions) ? data.questions : Object.values((data && data.questions) || {});
        if (!qs.length) return '問題が1つもないセットは公開できません';
        if (!qs.every(q => q && ['choice', 'sort'].includes(q.type) && !q.sides) || !this.canAuto(data)) return '公開できるのは択一・並べ替えのセットです';
        if (this.hasImages(data)) return '画像の入ったセットは、今は公開できません';
        const bad = window.App.QuizCheck ? window.App.QuizCheck.incompleteIn(qs).length : 0;
        if (bad) return `未完成の問題が${bad}問あるため公開できません`;
        return '';
    },
    hasImages: function (data) {
        try { return /data:image\//.test(JSON.stringify(data)); } catch (e) { return false; }
    },
    // 一覧に出す物 — 前に公開された、今の決まりに合わない物（択一・並べ替え以外）は出さない
    listable: function (meta) { return !!(meta && meta.auto && ['choice', 'sort'].includes(meta.typeCat)); },

    kindLabel: function (meta) {
        const g = meta && meta.gameType;
        if (g === 'territory') return '陣取り';
        return this.TYPE_LABEL[meta && meta.typeCat] || 'クイズ';
    },

    buildMeta: function (data, info) {
        info = info || {};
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
            author: String(info.author || '').trim().slice(0, 20) || null,
            intro: String(info.intro || '').trim().slice(0, 100) || null,
            allowCopy: !!info.allowCopy,
            updatedAt: firebase.database.ServerValue.TIMESTAMP,
        };
    },

    // 公開する時に決めてもらう — 作った人の名前・紹介文・複製を許すか（画面の中のフォーム。ブラウザ標準のポップアップは使わない）
    askInfo: function (title, prev) {
        prev = prev || {};
        let lastAuthor = '';
        try { lastAuthor = localStorage.getItem('qc_pub_author') || ''; } catch (e) { /* noop */ }
        return new Promise(resolve => {
            document.getElementById('pub-form')?.remove();
            const html = `
                <div id="pub-form" class="im-ov">
                    <div class="im-box pf-box" role="dialog" aria-label="公開する">
                        <div class="im-head"><div class="im-title-wrap"><div class="im-title">公開する</div><div class="im-kind">${this.esc(title || '名前なし')}</div></div></div>
                        <label class="pf-field"><span>作った人の名前</span><input type="text" class="modern-input pf-author" maxlength="20" placeholder="名前なし"></label>
                        <label class="pf-field"><span>紹介文</span><textarea class="modern-input pf-intro" maxlength="100" rows="2"></textarea></label>
                        <label class="pf-check"><input type="checkbox" class="pf-copy"><span><b>複製を許す</b></span></label>
                        <div class="pf-btns"><button type="button" class="pf-cancel">やめる</button><button type="button" class="im-start pf-ok"><span>公開する</span></button></div>
                    </div>
                </div>`;
            document.body.insertAdjacentHTML('beforeend', html);
            const ov = document.getElementById('pub-form');
            ov.querySelector('.pf-author').value = prev.author || lastAuthor;
            ov.querySelector('.pf-intro').value = prev.intro || '';
            ov.querySelector('.pf-copy').checked = !!prev.allowCopy;
            const done = (v) => { window.App.Sheet.hide(ov); resolve(v); };
            window.App.Sheet.show(ov, () => done(null));
            ov.querySelector('.pf-cancel').onclick = () => done(null);
            ov.querySelector('.pf-ok').onclick = () => {
                const info = { author: ov.querySelector('.pf-author').value.trim(), intro: ov.querySelector('.pf-intro').value.trim(), allowCopy: ov.querySelector('.pf-copy').checked };
                try { if (info.author) localStorage.setItem('qc_pub_author', info.author); } catch (e) { /* noop */ }
                done(info);
            };
        });
    },

    // 公開する（すでに公開中なら写しを新しくする）
    publish: async function (key, opts) {
        opts = opts || {};
        const uid = this.uid();
        if (!uid) return false;
        const D = window.App.Dashboard;
        let data;
        try { data = (await window.db.ref(`saved_sets/${uid}/${key}`).once('value')).val(); } catch (e) {
            if (opts.silent) throw e;
            D._failed('読み込めませんでした', e);
            return false;
        }
        if (!data) return false;
        const block = this.publishBlock(data);
        if (block) { if (!opts.silent) window.App.Dialog.alert(block + '。'); else this._lastBlock = block; return false; }
        let info = data.publishInfo || {};
        if (!opts.silent) {
            const got = await this.askInfo(data.title, info);
            if (!got) return false;
            info = got;
        }
        // 写しと印を1回の書き込みで（前は1つずつで、途中で断られると写しだけ・印だけが残った）
        //   一覧用の情報は欄ごとに書く — まるごと書くと、遊ばれた回数（plays）が消える
        const [copy, meta] = this.homes(key);
        const up = {
            [copy]: { owner: uid, set: this.plain(data), updatedAt: firebase.database.ServerValue.TIMESTAMP },
            ...Object.fromEntries(Object.entries(this.buildMeta(data, info)).map(([f, v]) => [`${meta}/${f}`, v])),
            [`saved_sets/${uid}/${key}/publishInfo`]: { author: info.author || null, intro: info.intro || null, allowCopy: !!info.allowCopy },
            ...this.marks(key, true),
        };
        try { await window.db.ref().update(up); } catch (e) {
            if (opts.silent) throw e;
            D._failed('公開できませんでした', e);
            return false;
        }
        if (!opts.silent) window.App.Ui.showToast('公開しました');
        return true;
    },

    unpublish: async function (key) {
        const uid = this.uid();
        if (!uid) return;
        const ok = await window.App.Dialog.confirm('公開をやめますか？「みんなのセット」から消えます（あなたのセットはそのまま残ります）。', { title: '公開をやめる', ok: '公開をやめる' });
        if (!ok) return;
        // 写しを消すのと印を外すのを1回で（前は失敗しても「公開をやめました」と出て、写しが残った）
        const D = window.App.Dashboard;
        try {
            await D._online();
            const up = this.marks(key, false);
            (await this.copies(key)).forEach(([p]) => { up[p] = null; }); // 無い場所は書かない（決まりで全部が断られる）
            await window.db.ref().update(up);
            window.App.Ui.showToast('公開をやめました');
        } catch (e) { D._failed('公開をやめられませんでした', e); }
    },

    // セットを保存し直した時 — 公開中なら写しも新しくする（未完成の問題があれば写しは前のまま）
    afterSave: async function (key) {
        const uid = this.uid();
        if (!uid || !key) return;
        let on = false;
        try {
            const own = await Promise.all(Object.keys(this.marks(key)).map(async p => ({ isPublic: (await window.db.ref(p).once('value')).val() })));
            on = this.isOn(...own);
            if (!on) return;
            // 印だけで写しが無い物（前に、公開中のセットを複製した物）は、公開せずに印を外す
            if (!(await this.copies(key)).length) { await window.db.ref().update(this.marks(key, false)); return; }
            if (!(await this.publish(key, { silent: true }))) window.App.Ui.showToast(`${this._lastBlock || '公開できない内容'}のため、公開中のセットは前の内容のままです`);
        } catch (e) { if (on) window.App.Dashboard._failed('公開中のセットは前の内容のまま', e); }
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
            const denied = window.App.Dashboard.denied(e);
            list.innerHTML = denied
                ? '<p class="ps-empty">みんなのセットを読む許可がありません。データベースの決まり（database.rules.json）を Firebase に貼り直すと見られるようになります。</p>'
                : '<p class="ps-empty">読み込めませんでした。通信を確かめて、少し待ってから開き直してください。</p>';
            console.warn('public sets load failed', e);
        });
    },

    // 並べ方: 'new'（新しい順）／'plays'（よく遊ばれている順）
    sortBy: 'new',
    setSort: function (v) {
        this.sortBy = v === 'plays' ? 'plays' : 'new';
        document.querySelectorAll('#public-set-sort [data-sort]').forEach(b => { const on = b.dataset.sort === this.sortBy; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
        this.render();
    },

    render: function () {
        const list = document.getElementById('public-set-list');
        if (!list) return;
        const q = (document.getElementById('public-set-search')?.value || '').trim().toLowerCase();
        const by = this.sortBy === 'plays'
            ? (a, b) => ((b.plays || 0) - (a.plays || 0)) || ((b.updatedAt || 0) - (a.updatedAt || 0))
            : (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0);
        const items = Object.values(this._items || {}).filter(it => this.listable(it)).sort(by)
            .filter(it => !q || String(it.title).toLowerCase().includes(q) || String(it.author || '').toLowerCase().includes(q));
        if (!items.length) { list.innerHTML = `<p class="ps-empty">${q ? '見つかりませんでした' : 'まだ公開されたセットはありません'}</p>`; return; }
        const me = this.uid();
        list.innerHTML = items.map(it => `
            <div class="dash-list-item pub-item" data-id="${this.esc(it.id)}">
                <div class="item-main">
                    <div class="item-title">${this.esc(it.title)}</div>
                    <div class="item-meta"><span class="item-kind">${this.kindLabel(it)}</span><span>${this.esc(it.countLabel || `${it.qCount || 0}問`)}</span><span class="pub-author">${this.esc(it.author || '名前なし')}</span><span class="pub-plays">${it.plays || 0}回遊ばれた</span>${it.owner === me ? '<span class="pub-mine">自分のセット</span>' : ''}</div>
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
                    ${it.intro ? `<p class="pub-intro">${this.esc(it.intro)}</p>` : ''}
                    <p class="pub-by">${this.esc(it.author || '名前なし')}・${it.plays || 0}回遊ばれた</p>
                    <div class="im-list">
                        <button type="button" class="im-row" data-act="auto">${I('play')}<span>司会者なしで遊ぶ</span></button>
                        <button type="button" class="im-row" data-act="host">${I('monitor')}<span>司会者として遊ぶ</span></button>
                        ${(it.allowCopy || it.owner === this.uid()) ? `<button type="button" class="im-row" data-act="copy">${I('copy')}<span>自分のセットに複製する</span></button>` : ''}
                    </div>
                </div>
            </div>`;
        document.body.insertAdjacentHTML('beforeend', html);
        const ov = document.getElementById('item-menu-modal');
        const close = () => window.App.Sheet.hide(ov);
        window.App.Sheet.show(ov, close);
        ov.onclick = (e) => {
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
        this.countPlay(id);
        if (how === 'auto') {
            if (!window.App.AutoHost) { window.App.Ui.showToast('自動進行を読み込めませんでした'); return; }
            window.App.AutoHost.start(data);
        } else {
            window.App.Studio.quickStart(data);
        }
    },

    // 遊んだ回数を1つ増やす（データベースの決まりで「1つ増やす」だけ許している）
    countPlay: function (id) {
        window.db.ref(`public_sets_meta/${id}/plays`).transaction(v => (v || 0) + 1).catch(e => console.warn('plays', e));
    },

    // ほかの人のセットを自分の保存したセットに写す（公開の印は付けない）— 作った人が許した物だけ
    copy: async function (id) {
        const it = (this._items || {})[id];
        if (it && !it.allowCopy && it.owner !== this.uid()) { window.App.Ui.showToast('このセットは複製できません'); return; }
        const data = await this.fetchSet(id).catch(() => null);
        if (!data) { window.App.Ui.showToast('読み込めませんでした'); return; }
        const uid = this.uid();
        const copy = this.plain(data);
        copy.title = `【複製】${copy.title || '名前なし'}`;
        copy.createdAt = firebase.database.ServerValue.TIMESTAMP;
        const ref = window.db.ref(`saved_sets/${uid}`).push();
        await ref.set(copy);
        if (window.App.Dashboard && window.App.Dashboard.buildSetMeta) window.db.ref(`saved_sets_meta/${uid}/${ref.key}`).set(window.App.Dashboard.buildSetMeta(copy));
        window.App.Ui.showToast('保存したセットに複製しました');
    },
};
