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
    // 開発用（テスト版）と、ひと目で分かる印: 画面のふちを紫で囲み、上のまん中に札。タブの名前の頭にも付ける
    //   どれも押せない飾り（下のボタンなどの邪魔をしない）
    document.title = '【テスト版】' + document.title;
    document.addEventListener('DOMContentLoaded', () => {
        // お試し・モニターの埋め込みなど、画面の中に入った画面には出さない（外の画面に1つだけ）
        let inner = false;
        try { inner = window.self !== window.top; } catch (e) { inner = true; }
        if (inner) return;
        const frame = document.createElement('div');
        frame.id = 'qc-dev-frame';
        frame.style.cssText = 'position:fixed;inset:0;z-index:2147483000;pointer-events:none;box-shadow:inset 0 0 0 3px #a855f7;';
        const tab = document.createElement('div');
        tab.id = 'qc-dev-tab';
        tab.textContent = firebaseConfigDev ? 'テスト版' : 'テスト版（データベース未設定）'; // 縦書きで短く
        // 札は左のふちに縦書きで（上のまん中だと、見出しや「第1問」の帯に重なった 2026-12-22 夜）
        tab.style.cssText = 'position:fixed;top:50%;left:0;transform:translateY(-50%);z-index:2147483001;pointer-events:none;padding:10px 1px 10px 2px;border-radius:0 8px 8px 0;background:#a855f7;color:#fff;font:800 10px/1.2 sans-serif;letter-spacing:0.1em;writing-mode:vertical-rl;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,0.4);';
        document.body.appendChild(frame);
        document.body.appendChild(tab);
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
        const sp = new URLSearchParams(location.search);
        if (!sp.has('local')) return null;
        // 作る画面に出すモニター（monitor_stage.js）は、枠ごとに自分の置き場
        if (sp.has('store')) return (window.parent.__localStores || {})[sp.get('store')] || null;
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
