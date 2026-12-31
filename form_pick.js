/* =========================================================
 * form_pick.js — 書く画面の上の「今の形の名前」と、形を替えるシート（パネル: 1対1・ジャンル×点・多答／カード: ドボン・カウントアップ／予想: 競馬・ルーレット・ヒット＆ブロー／スライドショー: 一問一答・流れる4択）
 *
 *   形は形式選びの括りで選んで始める（host_core.js）。書く画面には切り替えを並べず、上に今の形の名前だけを出す。
 *   押すとモニターの小さな絵のシート（App.Sheet）で替えられる（2026-12-31 持ち主、4問とも はい）。
 *   どんな形があるかと、替えた時の中身の引き継ぎは panel_board.js（changeForm）・play_style.js（changeCard・slideHead）・rank_pick.js（head）。
 * =======================================================*/
window.App = window.App || {};

App.FormPick = {
    // forms = [[印, 名前, 絵]]。返すのは押した形の印、やめたら null。cur は今の形（薄い金）
    choose: function (title, forms, cur) {
        return new Promise(resolve => {
            const ov = document.createElement('div');
            ov.className = 'qd-ov fp-ov';
            ov.innerHTML = `<div class="qd-box fp-box" role="dialog" aria-label="${title}"><div class="qd-title">${title}</div><div class="fp-pics" data-n="${forms.length}">${forms.map(([k, t, pic]) =>
                `<button type="button" data-f="${k}" class="${k === cur ? 'on' : ''}">${pic}<span>${t}</span></button>`).join('')}</div></div>`;
            const end = (v) => { window.App.Sheet.hide(ov); resolve(v); };
            ov.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => end(b.dataset.f); });
            window.App.Sheet.show(ov, () => end(null));
        });
    },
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
    },
    // 書く画面の上の形の名前（Q1 の右）。替えられない時（ジャンル×点・カード・スライドショーを保存した後）は名前だけ
    head: function (name, change) {
        this.clear();
        const cv = document.getElementById('creator-view'), CS = window.App.CreatorScript;
        const phone = !!(cv && cv.classList.contains('cm-on'));
        // スマホの一問一答は台本の形なので、上の行も別（creator_script.js）
        const at = phone && CS && CS.active() ? document.querySelector('#cs-screen .cs-eno') : document.getElementById(phone ? 'cm-head-no' : 'cp-edit-title');
        if (!at) return;
        const b = document.createElement(change ? 'button' : 'span');
        if (change) { b.type = 'button'; b.onclick = change; }
        b.className = 'fp-now';
        b.innerHTML = `<span>${name}</span>${change && window.App.Icons ? window.App.Icons.svg('chevron', 16) : ''}`;
        at.after(b);
    },
};
