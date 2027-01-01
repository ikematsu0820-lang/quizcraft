/* =========================================================
 * form_pick.js — 書く画面の上の「今の形の名前」（パネル: 1対1・ジャンル×点・多答／カード: ドボン・カウントアップ／予想: 競馬・ルーレット・ヒット＆ブロー／スライドショー: 一問一答・流れる4択／ほかは形式の名前）
 *
 *   形は「新しいセット」の括りで選ぶ（host_core.js）。書く画面では名前を出すだけで、選び直しは無い
 *   （2026-12-31 持ち主「なかで選び直す機能いらないかな」— 前は名前を押すと絵のシートで替えられた）。
 * =======================================================*/
window.App = window.App || {};

App.FormPick = {
    clear: function () {
        document.querySelectorAll('.fp-now').forEach(el => el.remove());
    },
    // 今の形式の名前を描き直す（形の無い形式なら消すだけ）。上の行（Q1 など）ができた後・書き替わった後に呼ぶ
    draw: function (C) {
        this.clear();
        const A = window.App, PS = A.PlayStyle, PB = A.PanelBoard;
        if (PS.cardKind(C)) PS.renderCardTabs(C);
        else if (PB.active && /^(multi|ranking)/.test(C.currentType || '')) PB.renderStyleTabs(C);
        else if (C.currentType === 'sort') A.RankPick.head(C);
        else PS.slideHead(C);
        if (!document.querySelector('.fp-now')) this.head(this.plain(C)); // 括りの無い形式は形式の名前
    },
    plain: function (C) {
        const t = C.currentType || '', c = window.App.Data.currentConfig || {};
        return c.gameType === 'territory' ? '陣取りパネル' : /^free/.test(t) ? (c.nearPin ? '数字予想' : '一問一答') : /^choice/.test(t) ? '択一' : t === 'sort' ? '並べ替え' : /^assoc/.test(t) ? '連想' : t === 'deck' ? 'フリー' : '';
    },
    // 書く画面の上の形の名前（Q1 の右）
    head: function (name) {
        this.clear();
        if (!name) return;
        const cv = document.getElementById('creator-view'), CS = window.App.CreatorScript;
        const phone = !!(cv && cv.classList.contains('cm-on'));
        // スマホの一問一答は台本の形なので、上の行も別（creator_script.js）
        const at = phone && CS && CS.active() ? document.querySelector('#cs-screen .cs-eno') : document.getElementById(phone ? 'cm-head-no' : 'cp-edit-title');
        if (!at) return;
        const b = document.createElement('span');
        b.className = 'fp-now';
        b.textContent = name;
        at.after(b);
    },
};
