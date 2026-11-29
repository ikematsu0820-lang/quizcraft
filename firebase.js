/* =========================================================
 * firebase.js (v66: Core DB Init Only)
 * =======================================================*/

// 開発用のサイト（…/quizcraft/dev/）は、開発用のデータベース（quizcraft-567e3）を使う。
// 本番（…/quizcraft/）は quizcraft-56950。公開の仕組みは .github/workflows/pages.yml
const QC_IS_DEV = /\/quizcraft\/dev(\/|$)/.test(location.pathname);
window.QC_IS_DEV = QC_IS_DEV;
// 開発用の firebaseConfig（quizcraft-567e3 のウェブアプリ）— 未設定の間は開発用サイトはつながない
const firebaseConfigDev = {
  apiKey: "AIzaSyB15bPBZzCRsZ6PQshjuDDXybvhPnkbkC4",
  authDomain: "quizcraft-567e3.firebaseapp.com",
  databaseURL: "https://quizcraft-567e3-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "quizcraft-567e3",
  storageBucket: "quizcraft-567e3.firebasestorage.app",
  messagingSenderId: "468116605269",
  appId: "1:468116605269:web:cd2b994b4d8460493847dc"
};

if (QC_IS_DEV) {
    // 本番と同じアドレス（github.io）の下なので、下書きなどの保存は名前を分けて混ざらないようにする
    try {
        const P = 'qcdev:';
        ['getItem', 'setItem', 'removeItem'].forEach(m => {
            const orig = Storage.prototype[m];
            Storage.prototype[m] = function (k, ...rest) { return orig.call(this, P + k, ...rest); };
        });
    } catch (e) { /* 保存が使えない環境 */ }
    // 開発用と分かる印
    document.addEventListener('DOMContentLoaded', () => {
        const b = document.createElement('div');
        b.textContent = firebaseConfigDev ? '開発用' : '開発用（データベース未設定）';
        b.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:2147483000;padding:3px 10px;border-radius:999px;background:#7c3aed;color:#fff;font:700 12px/1.6 sans-serif;pointer-events:none;opacity:0.9;';
        document.body.appendChild(b);
    });
}

const firebaseConfigProd = {
  apiKey: "AIzaSyDl9kq_jJb_zvYc3lfTfL_oTQrdqv2Abww",
  databaseURL: "https://quizcraft-56950-default-rtdb.asia-southeast1.firebasedatabase.app/",
  authDomain: "quizcraft-56950.firebaseapp.com",
  projectId: "quizcraft-56950",
  storageBucket: "quizcraft-56950.firebasestorage.app",
  messagingSenderId: "556267695492",
  appId: "1:556267695492:web:9855ff279731300b4101d1",
  measurementId: "G-3HRYY8ZC2W"
};
// 開発用で設定がまだ無い時は、本番のデータベースにつながないよう、わざと空のデータベースを指す
const firebaseConfig = QC_IS_DEV
    ? (firebaseConfigDev || { apiKey: 'dev-not-configured', databaseURL: 'https://dev-not-configured-default-rtdb.firebaseio.com', projectId: 'dev-not-configured', appId: 'dev' })
    : firebaseConfigProd;

// お試し（trial.js）の画面: 通信せず、親のページの「端末の中だけのデータベース」を使う（local_db.js）
const __localTrial = (() => {
    try {
        if (!new URLSearchParams(location.search).has('local')) return null;
        // 親、その親…と上へたどる（お試しの解答者の中に、さらにモニターを入れる時）
        let w = window;
        while (w.parent && w.parent !== w) { w = w.parent; if (w.__trialStore) return w.__trialStore; }
        return null;
    } catch (e) { return null; }
})();

if (__localTrial && window.LocalDb) {
    window.__isTrial = true;
    if (typeof firebase === 'undefined') window.firebase = { apps: [1], initializeApp: () => {}, database: { ServerValue: { TIMESTAMP: { '.sv': 'timestamp' } } } };
    window.db = window.LocalDb.client(__localTrial);
} else {
    // 二重初期化防止
    if (typeof firebase !== 'undefined' && !firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }
    // グローバルなDB参照ショートカット（これだけは便利なので残す）
    window.db = firebase.database();
}
