/* =========================================================
 * set_pick.js — 保存したセットの一覧で何個か選び、まとめてフォルダへ・まとめて削除
 *
 *   右上の「選択」→ 行の左の丸 → 下の「フォルダに入れる」「削除」（2026-12-31・2027-01-01 持ち主）。フォルダを移っても、選んだ物はそのまま。
 *   下の2つは問題の一覧の「別のセットへ」「削除」と同じ並び・同じ薄さ（まだ0個の間。set_send.js ready）。消すのは host_core.js removePicked。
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

    // 選んだ数（題名の所）と下の帯（一覧を描き直した時と、選ぶたび）。見出しと帯そのものは host_core.js _listHead
    sync: function () {
        const view = this.view();
        if (!view) return;
        view.classList.toggle('sp-on', this.on);
        const bar = document.getElementById('sv-bar');
        if (!this.on || !bar) return;
        const sets = this.sets();
        this.keys = sets.map(it => it.key);
        view.querySelector('.sp-n').textContent = this.label(sets);
        if (!bar.querySelector('.sp-del')) {
            bar.innerHTML = '<button type="button" class="sp-fold">フォルダに入れる</button><button type="button" class="sp-del">削除</button>';
            bar.querySelector('.sp-fold').onclick = () => this.act(() => this.D().pickFolder(this.keys.slice()));
            const del = bar.querySelector('.sp-del');
            del.onclick = () => this.act(() => this.D().removePicked(this.keys.slice(), del));
        }
        window.App.SetSend.ready(bar.children, sets.length);
    },
    // 下のボタン: 済んだら選ぶのを終える。やめた・できなかった時は、選んだまま。聞いている間の2度押しは受けない
    act: async function (run) {
        if (this._busy) return;
        this._busy = true;
        try { if (await run()) this.stop(); } finally { this._busy = false; }
    },
};
