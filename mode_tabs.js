/* =========================================================
 * mode_tabs.js — 書く画面の上の切り替え（多答「通常／ランキング」#multi-mode-seg）を、スマホのスワイプで替える
 *   左のモードで左へ払う → 右のモード、右のモードで右へ払う → 左のモード（持ち主の指示）。
 *   パネル・カード・予想・スライドショーの形は「新しいセット」で選ぶだけ（form_pick.js 2026-12-31）
 * =======================================================*/
window.App = window.App || {};

App.ModeTabs = {
    SEL: '#multi-mode-seg',

    // 今見えている切り替え（無ければ null）
    seg: function () {
        // 多答（パネルの一覧）は上にパネルの形の切り替えもあるが、払うのは今まで通り「通常／ランキング」
        const ms = document.querySelector('#multi-mode-seg');
        if (ms && ms.getClientRects().length) return ms;
        return [...document.querySelectorAll(this.SEL)].find(el => el.getClientRects().length) || null;
    },
    index: function (seg) {
        const bs = [...seg.querySelectorAll('button')];
        return { bs, i: bs.findIndex(b => b.classList.contains('on')) };
    },

    // スマホの書く画面のスワイプ。SwipeBack（右へ＝一覧へ）より先に、右のモードの右スワイプはこちらが受ける（左のモードへ）
    takesRightSwipe: function () {
        const seg = this.seg();
        if (!seg) return false;
        const { bs, i } = this.index(seg);
        return i > 0;
    },
    initSwipe: function () {
        let sx = 0, sy = 0, st = 0, ok = false;
        const inEdit = () => {
            const v = document.getElementById('creator-view');
            return v && !v.classList.contains('hidden') && v.classList.contains('cm-on') && v.classList.contains('cm-edit')
                && window.innerWidth < 768 && !document.body.classList.contains('cm-noscroll') && !document.querySelector('.qd-ov:not(.sh-out)');
        };
        const skip = (el) => {
            if (!el || !el.closest) return true;
            if (el.closest('input[type="range"], [data-noswipe], #cm-sheet, .cs-sheet, #cm-preview')) return true;
            for (let n = el; n && n !== document.body; n = n.parentElement) {
                if (n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
            }
            return false;
        };
        document.addEventListener('touchstart', (e) => {
            ok = e.touches.length === 1 && inEdit() && !!this.seg() && !skip(e.target);
            if (!ok) return;
            sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
        }, { passive: true, capture: true });
        document.addEventListener('touchend', (e) => {
            if (!ok) return;
            ok = false;
            const t = e.changedTouches[0];
            const dx = t.clientX - sx, dy = t.clientY - sy;
            if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - st > 800) return;
            const seg = this.seg();
            if (!seg) return;
            const { bs, i } = this.index(seg);
            const next = dx < 0 ? i + 1 : i - 1; // 左へ払う → 右のモード、右へ払う → 左のモード
            if (next < 0 || next >= bs.length || next === i) return;
            bs[next].click();
        }, { passive: true, capture: true });
    },
};

App.ModeTabs.initSwipe();
