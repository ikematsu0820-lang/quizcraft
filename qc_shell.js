/* =========================================================
 * qc_shell.js — 作る・出す側の画面の「動き」をそろえる
 *   1. 画面の切り替えに動きを付ける（スマホ）
 *      奥へ進む: 新しい画面が右から入る／戻る: 今の画面が右へ抜けて、前の画面が見える
 *      → 戻るボタンは「‹」だけでも、どこへ行くかが動きで分かる
 *   2. 一覧の画面は、見出しを押すと一番上へ戻る（指の端末）
 *   3. キーボードが出ている間は、下に固定した帯を隠す（一問一答以外の作成画面）
 *      帯がキーボードの上で跳ねたり、入力欄に重なったりしていた
 * =======================================================*/
(function () {
    const App = window.App;
    if (!App || !App.Ui || !App.Ui.showView) return;

    // 画面の深さ（数が大きいほど奥）。ここに無い画面（モニター・解答者など）には動きを付けない
    const DEPTH = {
        'host-login-view': 0,
        'host-main-menu-view': 1,
        'select-type-view': 2, 'saved-items-view': 2, 'public-sets-view': 2, 'sound-library-view': 2, 'host-control-view': 2,
        'creator-view': 3,
    };
    const DUR = 320;
    const U = App.Ui;
    const orig = U.showView;
    let timer = null;

    const visibleView = () => [...document.querySelectorAll('.view')].find(v => !v.classList.contains('hidden') && DEPTH[v.id] !== undefined);
    const cleanup = () => {
        document.querySelectorAll('.qc-leave, .qc-enter').forEach(v => {
            v.classList.remove('qc-leave', 'qc-enter', 'qc-fwd', 'qc-back');
            v.style.removeProperty('--qc-leave-top');
        });
        document.documentElement.classList.remove('qc-anim');
    };

    U.showView = function (targetId) {
        const target = typeof targetId === 'string' ? document.getElementById(targetId) : targetId;
        const cur = visibleView();
        const y = window.scrollY;
        // 作る画面の ‹ は、来た画面へ戻す（保存したセット・みんなのセットから開いた時に、形式選択へ戻っていた）
        if (target && target.id === 'creator-view' && cur && ['select-type-view', 'saved-items-view', 'public-sets-view'].includes(cur.id)) App._creatorFrom = cur.id;
        // 左上のボタンの名前は、押すと戻る先と同じに（保存したセットから開いても「形式選択」と書いてあった）
        if (target && target.id === 'creator-view' && cur && cur.id !== 'creator-view') {
            const back = document.getElementById('creator-back-btn');
            if (back) back.textContent = { 'saved-items-view': '保存したセット', 'public-sets-view': 'みんなのセット' }[App._creatorFrom] || '形式選択';
        }
        const r = orig.apply(this, arguments);
        try {
            const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (!target || !cur || cur === target || reduce || (App.Device ? App.Device.isPC() : window.innerWidth >= 768)) return r;
            const a = DEPTH[cur.id], b = DEPTH[target.id];
            if (a === undefined || b === undefined || a === b) return r;
            const dir = b > a ? 'qc-fwd' : 'qc-back';
            if (timer) { clearTimeout(timer); cleanup(); }
            document.documentElement.classList.add('qc-anim');
            // 離れる画面: 隠れた後も、動きが終わるまで同じ位置に見せておく
            cur.style.setProperty('--qc-leave-top', (-y) + 'px');
            cur.classList.add('qc-leave', dir);
            target.classList.add('qc-enter', dir);
            timer = setTimeout(() => { timer = null; cleanup(); }, DUR + 40);
        } catch (e) { cleanup(); }
        return r;
    };

    // ---------- 見出しを押すと一番上へ ----------
    //   一覧の5つの画面（.view-fixed）はページが動かないので、iPhone の「時計を押すと一番上へ」が効かない。代わりに見出しを押す（2026-12-31 持ち主「足す」）
    //   指の端末だけ。見出しの中のボタン（‹・ログアウト・フォルダを作る）はそのまま
    //   （iPhone は押せる物でない所の click を document まで届けないので、見出しに直に付ける）
    document.querySelectorAll('.view-fixed > .view-header').forEach(head => {
        head.addEventListener('click', (e) => {
            if (e.target.closest('button, a, input') || window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
            const body = head.parentElement.querySelector(':scope > .view-body');
            if (!body || !body.scrollTop) return;
            const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            body.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
        });
    });

    // ---------- キーボード ----------
    const vv = window.visualViewport;
    if (vv) {
        const typing = () => {
            const a = document.activeElement;
            return !!(a && a.matches && a.matches('textarea, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=button])'));
        };
        // キーボードを閉じた後、iPhone は画面の位置を戻さないことがある（上の行が外に出たまま・下の帯の下にすき間）。
        //   閉じた時に、はみ出したスクロールを内容の下の端までに戻し、少し動かして固定の帯の位置を測り直させる
        let kbWas = false;
        const settle = () => {
            if (document.body.classList.contains('qc-kb') || document.body.classList.contains('cs-on')) return;
            const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            const y = Math.min(window.scrollY, max);
            window.scrollTo(window.scrollX, y + 1);
            window.scrollTo(window.scrollX, y);
        };
        const upd = () => {
            const kb = typing() && (window.innerHeight - vv.height) > 120;
            document.body.classList.toggle('qc-kb', kb);
            if (kbWas && !kb) { setTimeout(settle, 60); setTimeout(settle, 350); }
            kbWas = kb;
        };
        vv.addEventListener('resize', upd);
        document.addEventListener('focusin', () => { upd(); setTimeout(upd, 150); setTimeout(upd, 400); });
        document.addEventListener('focusout', () => setTimeout(upd, 80));
    }
})();
