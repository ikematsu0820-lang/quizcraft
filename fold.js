/* =========================================================
 * fold.js — ▾の見出しの開け閉め（ルール・デザイン。2027-01-01 持ち主「ルールは出しっぱなしになるのに、デザインは出したらしまうんだよね。」）
 *
 * ・押した見出しだけが開く・閉じる。1つ開けても、ほかは動かない。描き直しても開いたまま
 * ・どれが開いているかを覚えるのはここだけ（_open）。画面ごとに別の覚え方・閉じ方を作らない（試験 fold_same）
 * ・最初は全部たたむ。別のセットを開いたら、どの欄も全部たたむ（clear。host_creator.js resetPanels）
 * ・形は style_app.css の「▾の見出し」。使う欄: rule_panel.js（ルール。スマホもPCも）・host_design.js（デザイン。PC。スマホは横のタブ）
 * =======================================================*/
window.App = window.App || {};

App.Fold = {
    _open: {}, // { rules: 開いている見出しの Set, design: … }
    keys: function (area) { return this._open[area] || (this._open[area] = new Set()); },
    isOpen: function (area, key) { return this.keys(area).has(key); },
    clear: function () { this._open = {}; },

    // 箱の一番上に見出しを付ける（もうあれば名前だけ直す）。box … 見出しと中身を入れる箱
    head: function (box, area, key, label, cls) {
        let h = box.querySelector(':scope > .fold-head');
        if (!h) {
            h = document.createElement('button');
            h.type = 'button';
            h.className = `fold-head ${cls || ''}`.trim();
            h.onclick = () => this.set(box, area, key, box.classList.contains('fold-shut'));
            box.prepend(h);
        }
        h.textContent = label;
        return h;
    },
    // 開ける・閉じる。開けた時だけ中身を描く欄は、箱に onFold を付ける
    set: function (box, area, key, open) {
        if (!box) return;
        if (open) this.keys(area).add(key); else this.keys(area).delete(key);
        box.classList.toggle('fold-shut', !open);
        box.querySelector(':scope > .fold-head')?.setAttribute('aria-expanded', String(!!open));
        if (box.onFold) box.onFold(!!open);
    },
};
