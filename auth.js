/* =========================================================
 * auth.js — ログイン（Firebase Authentication）
 *   司会者・作る人: Google でログイン。ログインした人の番号（uid）を、
 *     今までの「番組ID」の代わりに使う（saved_sets/{uid} など）。
 *   解答者・モニター: 画面には何も出さず、匿名でログインする
 *     （データベースの決まりで「ログインしている人だけ」にするため）。
 *   以前の番組IDで作ったセットは、ログイン後に「引き継ぐ」でコピーする。
 *   お試し（端末の中だけのデータベース）と確認用の偽 Firebase では何もしない。
 * =======================================================*/
window.App = window.App || {};

window.App.Auth = {
    _ready: null,
    user: null,

    available: function () {
        return !window.__isTrial && typeof firebase !== 'undefined' && typeof firebase.auth === 'function';
    },

    // 最初のログイン状態が分かるまで待つ
    ready: function () {
        if (this._ready) return this._ready;
        if (!this.available()) { this._ready = Promise.resolve(null); return this._ready; }
        this._ready = new Promise(resolve => {
            let done = false;
            firebase.auth().onAuthStateChanged(u => {
                this.user = u || null;
                if (!done) { done = true; resolve(this.user); }
            });
            // つながらない時も画面を止めない
            setTimeout(() => { if (!done) { done = true; resolve(null); } }, 8000);
        });
        return this._ready;
    },

    isHostUser: function (u) {
        u = u === undefined ? this.user : u;
        return !!(u && !u.isAnonymous);
    },

    // テスト版（開発用のサイト）だけ: Google を使わず、みんなで1つの共有アカウントに入る。
    //   開発用のデータベース（quizcraft-567e3）だけのアカウントで、本番には無い。
    //   サイトの中に書いてあるので秘密ではない（テスト版のデータしか触れない）。
    DEV_HOST: { email: 'host@quizcraft-dev.test', password: 'qcdev-shared-2026' },
    devShared: function () { return !!window.QC_IS_DEV; },

    // 出題者の入口: 本番は Google、テスト版は共有アカウント
    signInHost: async function () {
        if (!this.available()) throw new Error('auth unavailable');
        if (this.devShared()) {
            const res = await firebase.auth().signInWithEmailAndPassword(this.DEV_HOST.email, this.DEV_HOST.password);
            this.user = res.user;
            return res.user;
        }
        return this.signInGoogle();
    },

    // 司会者・作る人: Google でログイン（スマホでポップアップが出せない時は、画面ごと移る）
    signInGoogle: async function () {
        if (!this.available()) throw new Error('auth unavailable');
        const provider = new firebase.auth.GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        const a = firebase.auth();
        try {
            // 匿名でログインしていた端末（解答者として参加したことがある）でも、Google に切り替える
            const res = await a.signInWithPopup(provider);
            this.user = res.user;
            return res.user;
        } catch (e) {
            if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) {
                await a.signInWithRedirect(provider);
                return null;
            }
            throw e;
        }
    },

    // 解答者・モニター: 何も聞かずに匿名でログイン（Google でログイン済みの端末はそのまま）
    ensureSignedIn: async function () {
        if (!this.available()) return null;
        const u = await this.ready();
        if (u) return u;
        try {
            const res = await firebase.auth().signInAnonymously();
            this.user = res.user;
            return res.user;
        } catch (e) {
            console.warn('anonymous sign-in', e);
            return null;
        }
    },

    signOut: async function () {
        if (!this.available()) return;
        try { await firebase.auth().signOut(); } catch (e) { console.warn('signOut', e); }
        this.user = null;
        // ログアウトのあとも「クイズに参加する」などは使えるよう、匿名でログインし直す
        try { const res = await firebase.auth().signInAnonymously(); this.user = res.user; } catch (e) { /* 次の操作で */ }
    },

    // ログインしている人の番号（部屋の司会者・解答者の本人の印。データベースの決まりで使う）
    uid: function () {
        try { return (this.user && this.user.uid) || (this.available() && firebase.auth().currentUser && firebase.auth().currentUser.uid) || null; } catch (e) { return null; }
    },

    // 起動の前のログイン（下の startGate）が済んだら解決する
    signedIn: function () {
        return this._gate || Promise.resolve(this.user);
    },

    // 画面に出す名前（メニューの上など）
    label: function () {
        const u = this.user;
        if (!u) return '';
        if (this.devShared() && u.email === this.DEV_HOST.email) return 'テスト版の共有アカウント';
        return u.displayName || u.email || 'ログイン中';
    },

    errorText: function (e) {
        const c = (e && e.code) || '';
        if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return '';
        if (c === 'auth/unauthorized-domain') return 'このアドレスからはログインできません（Firebase の承認済みドメインを確認してください）';
        if (c === 'auth/network-request-failed') return '通信できませんでした。電波の良い所でもう一度お試しください';
        if (this.devShared() && /user-not-found|wrong-password|invalid-credential|invalid-login|operation-not-allowed|internal-error/.test(c)) return 'テスト版の共有アカウントに入れませんでした。Firebase のアカウントがない、またはパスワードが違う可能性があります（' + c + '）';
        return 'ログインできませんでした' + (c ? `（${c}）` : '');
    },

    // ログインのあと保存したセットが、番号を大文字にした場所（saved_sets/{UID を大文字}）に入っていた不具合の後始末。
    // 見つかったら本来の場所（saved_sets/{uid}）へ移す。読めない（データベースの決まりで止められる）時は何もしない。
    rescueUpper: async function () {
        const uid = this.user && this.user.uid;
        if (!uid) return 0;
        const up = uid.toUpperCase();
        if (up === uid) return 0;
        let moved = 0;
        for (const p of this.PATHS) {
            try {
                const val = (await window.db.ref(`${p}/${up}`).once('value')).val();
                if (!val || typeof val !== 'object') continue;
                const mine = (await window.db.ref(`${p}/${uid}`).once('value')).val() || {};
                const add = {};
                Object.keys(val).forEach(k => { if (!(k in mine)) add[k] = val[k]; });
                if (Object.keys(add).length) await window.db.ref(`${p}/${uid}`).update(add);
                if (p === 'saved_sets') moved = Object.keys(add).length;
                await window.db.ref(`${p}/${up}`).remove();
            } catch (e) { /* 決まりで読めない場所は飛ばす */ }
        }
        return moved;
    },

    // 以前の番組IDで作ったセット・番組を、今のアカウントへコピーする（元の番組IDの中身は残す）
    PATHS: ['saved_sets', 'saved_sets_meta', 'saved_programs'],
    importFromShowId: async function (oldId) {
        const uid = this.user && this.user.uid;
        const id = String(oldId || '').trim().toUpperCase();
        if (!uid || !id) return { sets: 0, progs: 0 };
        if (id === uid) return { sets: 0, progs: 0 };
        let sets = 0, progs = 0;
        for (const p of this.PATHS) {
            const snap = await window.db.ref(`${p}/${id}`).once('value');
            const val = snap.val();
            if (!val || typeof val !== 'object') continue;
            // 同じ鍵（同じセット）がもう有れば上書きしない
            const mine = (await window.db.ref(`${p}/${uid}`).once('value')).val() || {};
            const add = {};
            Object.keys(val).forEach(k => { if (!(k in mine)) add[k] = window.App.PublicSets.plain(val[k]); }); // 公開の印は写さない（写しは元の番組IDの物）
            if (Object.keys(add).length) await window.db.ref(`${p}/${uid}`).update(add);
            if (p === 'saved_sets') sets = Object.keys(add).length;
            if (p === 'saved_programs') progs = Object.keys(add).length;
        }
        return { sets, progs };
    },
};

// ---------------------------------------------------------
// 起動の前にログインを済ませる
//   データベースの決まりで「ログインしている人だけ」読み書きできるようにするため、
//   画面の準備（DOMContentLoaded で動く各ファイルの初期化）を、ログインが済むまで待たせる。
//   Google でログイン済みの端末はそのまま。誰もログインしていなければ、何も聞かずに匿名でログイン。
//   通信できない時も画面が止まらないよう、10秒で先に進める。
// ---------------------------------------------------------
(function startGate() {
    const A = window.App.Auth;
    if (!A.available()) return;
    const origAdd = document.addEventListener.bind(document);
    const queued = [];
    let released = false;
    document.addEventListener = function (type, fn, opts) {
        if (type === 'DOMContentLoaded' && !released) { queued.push(fn); return; }
        return origAdd(type, fn, opts);
    };
    const domReady = new Promise(r => {
        if (document.readyState !== 'loading') r(); else origAdd('DOMContentLoaded', () => r());
    });
    const timeout = new Promise(r => setTimeout(r, 10000));
    A._gate = Promise.race([A.ensureSignedIn(), timeout]).then(() => A.user);
    Promise.all([domReady, A._gate]).then(() => {
        released = true;
        document.addEventListener = origAdd;
        queued.forEach(fn => { try { fn(); } catch (e) { console.error(e); } });
    });
})();
