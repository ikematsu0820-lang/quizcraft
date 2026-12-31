/* =========================================================
 * set_pick.js — 保存したセットの一覧で何個か選び、まとめてフォルダへ
 *
 *   「並び順」の右の「選択」→ 行の左の丸 → 下の「フォルダに入れる」（2026-12-31 持ち主）。フォルダを移っても、選んだ物はそのまま。
 *   問題を別のセットへコピー・移動するのは、セットの中の問題一覧から（set_send.js）。ここには置かない
 *   （2027-01-01 持ち主「問題別にコピーしたいとかだと思うから、セットの中に入ってからの話かな」）。
 * =======================================================*/

window.App = window.App || {};

App.SetPick = {
    on: false,
    keys: [],

    D: function () { return window.App.Dashboard; },
    view: function () { return document.getElementById('saved-items-view'); },

    toggle: function () { this.on = !this.on; this.keys = []; this.D().runFilter(); },
    stop: function () { this.reset(); this.D().runFilter(); },
    reset: function () { this.on = false; this.keys = []; },

    // 選んだセット（消えた物は外す）
    sets: function () {
        const all = this.D().setsData || [];
        return this.keys.map(k => all.find(it => it.key === k)).filter(Boolean);
    },
    count: function (sets) { return sets.reduce((n, it) => n + (it.qCount || 0), 0); },
    label: function (sets) { return sets.length ? `${sets.length}セット・${this.count(sets)}問` : '0セット'; },

    // 一覧の1行（host_core.js runFilter から）。key が無い行（番組）は選べない
    row: function (div, key) {
        div.querySelector('.item-del')?.remove();
        div.querySelector('.item-slide').insertAdjacentHTML('afterbegin', `<i class="ss-dot${key ? '' : ' sp-no'}">${window.App.Icons.svg('check')}</i>`);
        if (!key) return;
        const paint = () => {
            const sel = this.keys.includes(key);
            div.classList.toggle('sp-sel', sel);
            div.setAttribute('aria-checked', sel);
        };
        div.setAttribute('role', 'checkbox');
        div.onclick = () => {
            const i = this.keys.indexOf(key);
            if (i >= 0) this.keys.splice(i, 1); else this.keys.push(key);
            paint();
            this.sync();
        };
        paint();
    },

    // 選んだ数と下のボタン（一覧を描き直した時と、選ぶたび）
    sync: function () {
        const view = this.view();
        if (!view) return;
        view.classList.toggle('sp-on', this.on);
        let bar = document.getElementById('sp-bar');
        if (!this.on) { if (bar) bar.remove(); return; }
        const sets = this.sets();
        this.keys = sets.map(it => it.key);
        const n = view.querySelector('.sp-n');
        if (n) n.textContent = this.label(sets);
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'sp-bar';
            view.appendChild(bar);
        }
        bar.classList.toggle('sp-0', !sets.length);
        bar.innerHTML = '<button type="button" class="sp-fold">フォルダに入れる</button>';
        bar.querySelector('.sp-fold').onclick = async () => { if (await this.D().pickFolder(this.keys.slice())) this.stop(); };
    },
};
