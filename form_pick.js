/* =========================================================
 * form_pick.js — 書く画面の上の「今の形の名前」と、形を替えるシート（パネル: 1対1・ジャンル×点・多答／カード: ドボン・カウントアップ）
 *
 *   形は形式選びの括りで選んで始める（host_core.js）。書く画面には切り替えを並べず、上に今の形の名前だけを出す。
 *   押すとモニターの小さな絵のシート（App.Sheet）で替えられる（2026-12-31 持ち主、4問とも はい）。
 *   どんな形があるかと、替えた時の中身の引き継ぎは panel_board.js（changeForm）と play_style.js（changeCard）。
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
        document.getElementById('cm-head-no')?.classList.remove('fp-only');
    },
    // 書く画面の上の形の名前。替えられない時（ジャンル×点・カードを保存した後）は名前だけ
    //   only … スマホの見出しをこの名前だけにする（パネル。カードは Q1 の右）
    head: function (name, change, only) {
        this.clear();
        const cv = document.getElementById('creator-view');
        const phone = !!(cv && cv.classList.contains('cm-on'));
        const at = document.getElementById(phone ? 'cm-head-no' : 'cp-edit-title');
        if (!at) return;
        const b = document.createElement(change ? 'button' : 'span');
        if (change) { b.type = 'button'; b.onclick = change; }
        b.className = 'fp-now';
        b.innerHTML = `<span>${name}</span>${change && window.App.Icons ? window.App.Icons.svg('chevron', 16) : ''}`;
        if (!phone) { at.after(b); return; }
        if (only) { at.textContent = ''; at.classList.add('fp-only'); }
        at.appendChild(b);
    },
};
