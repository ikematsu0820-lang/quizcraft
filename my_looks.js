/* =========================================================
 * my_looks.js — 名前を付けて残した見た目（デザインの「テーマ」の一覧に並ぶ。2027-01-01 持ち主）
 *
 * 置き場所: saved_sets/<持ち主>/_looks/<id>      … { name, at, d（theme_presets.js LOOK_KEYS の値）, pic（写真の小さな絵） }
 *           saved_sets/<持ち主>/_lookpics/<id>   … 背景の写真（使う時だけ読む）
 *   saved_sets の中なので、データベースの決まり（database.rules.json）は今のままで本人だけが書ける。
 *   「_」で始まる鍵はセットではない（saved_sets/<持ち主> を丸ごと読む所は host_core.js backfillOnce だけ。そこで外す）
 * ほかのセットで使うと値を写す。元を変えても消しても、使ったセットの見た目は変わらない。
 * =======================================================*/
window.App = window.App || {};

App.MyLooks = {
    OWN: '自分で作ったデザイン', // 名前を付けていない、自分で作った見た目の呼び名（テーマの一覧とスマホのメニューが見る）
    _all: {}, _who: null,
    who: () => window.App.State && window.App.State.currentShowId,
    ref: function (p) { return window.db.ref(`saved_sets/${this.who()}/${p}`); },
    list: function () { return this._who === this.who() ? Object.keys(this._all).map(id => ({ id, ...this._all[id] })).sort((a, b) => (b.at || 0) - (a.at || 0)) : []; },
    // 一覧を読む（持ち主が替わった時だけ）。届いたら after
    load: function (after) {
        const who = this.who();
        if (!who || !window.db || this._who === who || this._busy === who) return;
        this._busy = who;
        this.ref('_looks').once('value').then(s => { this._busy = null; if (this.who() !== who) return; this._all = s.val() || {}; this._who = who; if (after) after(); })
            .catch(() => { this._busy = null; }); // 読めない時は、次に開いた時にまた読む
    },
    // 今の見た目と同じ物
    match: function (list, d) { return list.find(x => window.App.Themes.sameLook(d, x.d)) || null; },
    fail: () => { window.App.Ui.showToast('保存できませんでした'); return false; },

    save: async function (d, name) {
        const same = this.list().find(x => x.name === name), T = window.App.Themes;
        if (same && !(await window.App.Dialog.confirm(`「${name}」を置き換えますか？`, { ok: '置き換える' }))) return false;
        const id = same ? same.id : window.db.ref(`saved_sets/${this.who()}/_looks`).push().key;
        const x = { name, at: Date.now(), d: T.lookOf(d) }, photo = d.bgImage || '';
        if (photo) x.pic = await this.small(photo);
        try { await this.ref(`_lookpics/${id}`).set(photo || null); await this.ref(`_looks/${id}`).set(x); } catch (e) { return this.fail(); }
        this._all[id] = x; this._who = this.who();
        window.App.Ui.showToast(`「${name}」を残しました`);
        return true;
    },
    ask: async function (d) {
        const name = ((await window.App.Dialog.prompt('', '', { title: '名前を付けて残す', placeholder: 'デザインの名前', ok: '残す' })) || '').trim().slice(0, 20);
        return name ? this.save(d, name) : false;
    },
    use: async function (d, id) {
        const x = this._all[id];
        if (!x) return false;
        let photo = '';
        if (x.pic) { try { photo = (await this.ref(`_lookpics/${id}`).once('value')).val() || ''; } catch (e) { return this.fail(); } }
        window.App.Themes.setLook(d, x.d);
        if (photo) d.bgImage = photo;
        return true;
    },
    menu: async function (id) {
        const x = this._all[id], D = window.App.Dialog;
        if (!x) return false;
        const v = await D.choose('', [{ label: '名前を変える', value: 'name', kind: 'plain' }, { label: '削除', value: 'del', kind: 'plain' }, { kind: 'cancel', value: null }], { title: x.name });
        if (v === 'name') {
            const name = ((await D.prompt('', x.name, { title: '名前を変える' })) || '').trim().slice(0, 20);
            if (!name || name === x.name) return false;
            try { await this.ref(`_looks/${id}/name`).set(name); } catch (e) { return this.fail(); }
            x.name = name;
            return true;
        }
        if (v !== 'del' || !(await D.confirm('使っているセットはそのまま', { title: `「${x.name}」を削除しますか？`, ok: '削除', danger: true }))) return false;
        try { await this.ref(`_looks/${id}`).remove(); await this.ref(`_lookpics/${id}`).remove(); } catch (e) { return this.fail(); }
        delete this._all[id];
        return true;
    },
    // 札に出す写真の小さな絵
    small: (src) => new Promise(ok => {
        const img = new Image();
        img.onerror = () => ok('');
        img.onload = () => { const c = document.createElement('canvas'); c.width = 240; c.height = 135; const k = Math.max(240 / img.width, 135 / img.height), w = img.width * k, h = img.height * k; c.getContext('2d').drawImage(img, (240 - w) / 2, (135 - h) / 2, w, h); ok(c.toDataURL('image/jpeg', 0.7)); };
        img.src = src;
    }),
};
