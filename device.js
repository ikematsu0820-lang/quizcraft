/* =========================================================
 * device.js — スマホかPCかの判定（ここ1か所だけ。DESIGN.md「8. スマホとPC」）
 *   スマホ   … 幅767px以下
 *   PC       … 幅768px以上
 *   広いPC   … 幅1100px以上（司会者画面の2列・作成画面の3列など）
 * body に is-phone / is-pc / is-wide を付ける。CSS の @media と同じ境目。
 * ======================================================= */
window.App = window.App || {};

App.Device = {
    PHONE: '(max-width: 767px)',
    PC: '(min-width: 768px)',
    WIDE: '(min-width: 1100px)',
    _mq: function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); },
    isPhone: function () { return this._mq(this.PHONE); },
    isPC: function () { return !this.isPhone(); },
    isWide: function () { return this._mq(this.WIDE); },
    // 境目をまたいだ時だけ呼ぶ
    onChange: function (cb) {
        if (!window.matchMedia) return;
        [this.PHONE, this.WIDE].forEach(q => {
            const m = window.matchMedia(q);
            if (m.addEventListener) m.addEventListener('change', cb); else if (m.addListener) m.addListener(cb);
        });
    },
    _mark: function () {
        const b = document.body;
        if (!b) return;
        const phone = this.isPhone();
        b.classList.toggle('is-phone', phone);
        b.classList.toggle('is-pc', !phone);
        b.classList.toggle('is-wide', this.isWide());
    },
};

(function () {
    const D = App.Device;
    if (document.body) D._mark(); else document.addEventListener('DOMContentLoaded', () => D._mark());
    D.onChange(() => D._mark());
})();
