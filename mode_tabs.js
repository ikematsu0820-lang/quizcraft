/* =========================================================
 * mode_tabs.js — 書く画面の上の「◯◯モード」の切り替え（スマホ・PC共通）
 *
 *   対象: 多答「通常モード／ランキングモード」（#multi-mode-seg。多答はパネルの「答えを開ける」の一覧 — 2026-12-28）
 *         パネル「陣取りモード／ジャンル選択モード」（#pb-style-tabs）
 *         カード「ドボンモード／カウントアップモード」（#card-style-tabs）
 *   1. 書きかけのまま切り替える時は確かめる（保存して切り替え・消して切り替え・やめる）。
 *      「保存」は書きかけをとっておき、元のモードに戻った時に書く欄へ戻す（形の違う問題は同じセットに入れられないため）。
 *   2. スマホの書く画面では、左のモードで右へスワイプ → 右のモード、右のモードで左へスワイプ → 左のモード（持ち主の指示）。
 * =======================================================*/
window.App = window.App || {};

App.ModeTabs = {
    _stash: {},
    SEL: '#multi-mode-seg, #pb-style-tabs .seg-ctl, #card-style-tabs .seg-ctl, #rank-style-tabs .seg-ctl, #slide-kind-tabs .seg-ctl',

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

    // 書く欄に何か書いてあるか（文字の欄だけ。数・スイッチは見ない）
    hasDraft: function () {
        const root = document.getElementById('creator-view');
        if (!root) return false;
        return [...root.querySelectorAll('textarea, input[type="text"], input:not([type])')].some(el =>
            el.getClientRects().length && !el.closest('#cm-sheet, .cm-sheet, #creator-rules-section, .rule-panel, .rl-editor') && String(el.value || '').trim() !== '');
    },

    // 切り替える前に確かめる。group … 切り替えの名前、from/to … モード、go … 実際に切り替える処理
    guard: async function (group, from, to, go) {
        const C = window.App.Creator;
        if (this.hasDraft()) {
            const pick = await window.App.Dialog.choose('', [
                { label: '保存して切り替え', value: 'keep', kind: 'ok' },
                { label: '消して切り替え', value: 'drop', kind: 'danger' },
                { label: 'やめる', value: null, kind: 'cancel' },
            ], { title: '書きかけの問題' });
            if (!pick) return;
            if (pick === 'keep' && C) {
                try { this._stash[`${group}:${from}`] = { type: C.currentType, data: JSON.parse(JSON.stringify(C._readFormDataForPreview())) }; } catch (e) { /* noop */ }
            }
        }
        // 問題文の欄は描き直しでも残るので、切り替える前に空にする（前のモードの問題文が新しいモードに残っていた）
        const qt = document.getElementById('question-text');
        if (qt) qt.value = '';
        go();
        const back = this._stash[`${group}:${to}`];
        if (back && C) {
            delete this._stash[`${group}:${to}`];
            // 切り替えの描き直しが済んでから、とっておいた書きかけを戻す
            setTimeout(() => {
                try {
                    C.renderForm(back.type, back.data);
                    const q = document.getElementById('question-text');
                    if (q && back.data && back.data.q) { q.value = back.data.q; q.dispatchEvent(new Event('input', { bubbles: true })); }
                } catch (e) { console.warn('mode_tabs restore', e); }
                window.App.Ui && window.App.Ui.showToast('書きかけを戻しました');
            }, 60);
        }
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
