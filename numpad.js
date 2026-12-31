/* =========================================================
 * numpad.js — 数字の欄を押すと、画面の下に数字だけの盤を出す（スマホ・タブレット）
 *
 *   端末のキーボードが下からせり出して画面が動くのをやめ、どの数字の欄も同じ打ち方にする。
 *   対象: input[type="number"]（data-native を付けた欄は除く）。指で触る端末の時だけ。
 *   決定・盤の外を押す → 値を入れて input と change を送る（今までの欄の処理がそのまま動く）。
 * =======================================================*/
window.App = window.App || {};

App.NumPad = {
    _input: null,
    _buf: '',
    _fresh: true,

    touch: function () {
        try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
    },

    // 欄の見出し（行の左の文字）を探す
    labelOf: function (input) {
        if (input.dataset.npLabel) return input.dataset.npLabel;
        const row = input.closest('.rp-row, .rule-row, label, .cs-field');
        const lab = row && row.querySelector('.rp-label, .rule-label, span');
        const t = lab && lab !== input ? (lab.textContent || '').trim() : '';
        return t.length > 20 ? '' : t;
    },

    open: function (input) {
        document.getElementById('np-ov')?.remove();
        this._input = input;
        this._buf = input.value === '' ? '' : String(input.value);
        this._fresh = true;
        const dec = (parseFloat(input.step) || 1) < 1;
        const neg = input.min !== '' && parseFloat(input.min) < 0;
        const unit = input.dataset.npUnit || ((input.closest('.rp-num') && input.closest('.rp-num').querySelector('.rp-num-unit')) ? input.closest('.rp-num').querySelector('.rp-num-unit').textContent : '');
        const ov = document.createElement('div');
        ov.id = 'np-ov';
        const k = (v, cls, lab) => `<button type="button" class="np-k${cls ? ' ' + cls : ''}" data-k="${v}">${lab || v}</button>`;
        ov.innerHTML = `
            <div class="np-panel" role="dialog" aria-label="数字を入れる">
                <div class="np-head"><span class="np-label"></span><span class="np-val"></span><span class="np-unit"></span></div>
                <div class="np-keys">
                    ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => k(n)).join('')}
                    ${dec ? k('.', '', '.') : neg ? k('-', '', '−') : k('clr', 'np-sub', 'クリア')}
                    ${k(0)}
                    ${k('del', 'np-sub', '消す')}
                </div>
                <button type="button" class="np-ok">決定</button>
            </div>`;
        ov.querySelector('.np-label').textContent = this.labelOf(input);
        ov.querySelector('.np-unit').textContent = unit;
        window.App.Sheet.show(ov, () => this.close(true), { bottom: true, outside: false });
        this.paint();
        const at = Date.now();
        ov.addEventListener('click', (e) => {
            // 開いた指の「押した」が、出たばかりの盤（外側やキー）に当たって、すぐ閉じる・数字が入るのを防ぐ
            //   （リハーサルの人数の窓では盤が開いてすぐ閉じていた 2026-12-25 持ち主）
            if (Date.now() - at < 400) return;
            if (e.target === ov) { this.close(true); return; }
            const b = e.target.closest('.np-k');
            if (b) { this.key(b.dataset.k); return; }
            if (e.target.closest('.np-ok')) this.close(true);
        });
    },

    key: function (v) {
        // 開いて最初に押した数字は、前の値を置きかえる（足していかない）
        if (this._fresh && /^[0-9.]$/.test(v)) this._buf = '';
        this._fresh = false;
        if (v === 'del') this._buf = this._buf.slice(0, -1);
        else if (v === 'clr') this._buf = '';
        else if (v === '-') this._buf = this._buf.startsWith('-') ? this._buf.slice(1) : '-' + this._buf;
        else if (v === '.') { if (!this._buf.includes('.')) this._buf = (this._buf || '0') + '.'; }
        else if (this._buf.replace(/[-.]/g, '').length < 6) this._buf = (this._buf === '0' ? '' : this._buf === '-0' ? '-' : this._buf) + v;
        this.paint();
    },

    paint: function () {
        const el = document.querySelector('#np-ov .np-val');
        if (!el) return;
        const ph = this._input ? this._input.placeholder : '';
        el.textContent = this._buf !== '' ? this._buf : (ph || '0');
        el.classList.toggle('ph', this._buf === '');
    },

    close: function (apply) {
        const ov = document.getElementById('np-ov');
        const input = this._input;
        window.App.Sheet.hide(ov);
        this._input = null;
        if (!apply || !input) return;
        let v = this._buf.replace(/\.$/, '');
        if (v !== '' && v !== '-') {
            let n = parseFloat(v);
            if (input.min !== '' && n < parseFloat(input.min)) n = parseFloat(input.min);
            if (input.max !== '' && n > parseFloat(input.max)) n = parseFloat(input.max);
            v = String(n);
        } else v = '';
        if (v === '0' && input.dataset.zero) v = '';
        if (v === String(input.value)) return;
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    },
};

// 数字の欄を押した時に、端末のキーボードの代わりに盤を出す
//   出すのは指を離した時（click）。触れた瞬間に出すと、欄の上から始めたスワイプやスクロールでも盤が開いていた
const padInput = (e) => {
    const input = e.target && e.target.closest && e.target.closest('input[type="number"]');
    return !input || input.disabled || input.dataset.native !== undefined || !App.NumPad.touch() ? null : input;
};
document.addEventListener('pointerdown', (e) => {
    const input = padInput(e);
    if (!input) return;
    e.preventDefault(); // フォーカスさせない（キーボードを出さない）
    input.setAttribute('inputmode', 'none');
    input.readOnly = true; // iPhone は読み取り専用の欄ではキーボードを出さない
}, true);
document.addEventListener('click', (e) => { const input = padInput(e); if (input) App.NumPad.open(input); }, true);
// 万一フォーカスが入った時もキーボードを閉じる
document.addEventListener('focusin', (e) => {
    const input = e.target;
    if (!input || input.type !== 'number' || input.dataset.native !== undefined || !App.NumPad.touch()) return;
    input.blur();
}, true);
