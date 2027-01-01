/* =========================================================
 * numpad.js — 数字の欄を押すと、画面の下に数字だけの盤を出す（スマホ・タブレット）
 *
 *   端末のキーボードが下からせり出して画面が動くのをやめ、どの数字の欄も同じ打ち方にする。
 *   数字の欄かどうかを決めるのは、ここの FIELD だけ（指で触る端末の時だけ）:
 *     input[type="number"]  … 1つの数（data-native を付けた欄は除く）。「.」は step が1より小さい時、「−」は min が0より小さい時
 *     data-num="free"       … 数を書いた文字のまま入れる欄（数字予想の正解）。「.」も「−」も打て、けた数を切らず、書き直さなければ前の文字のまま
 *     data-num="list"       … 数をいくつか並べる欄（点の札・1人プレイの段）。並んだ数を押すとその数を直す。「次」で次の数
 *   数字を入れる文字の欄に inputmode を直に書かない（iPhone では端末のキーボードが出る）。見張りは dev/tests/num_fields.js
 *   決定・盤の外を押す → 値を入れて input と change を送る（今までの欄の処理がそのまま動く）。
 * =======================================================*/
window.App = window.App || {};

App.NumPad = {
    FIELD: 'input[type="number"]:not([data-native]), [data-num]',
    _input: null,
    _buf: '',
    _fresh: true,

    touch: function () {
        try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; }
    },

    // 同じ欄が数字にも文字にもなる時の切り替え（スマホの「正解」。数字予想の時だけ数字）。kind は 'free'・'list'・null（文字の欄）
    set: function (el, kind, unit) {
        const was = !!el.dataset.num;
        if (kind) el.dataset.num = kind; else delete el.dataset.num;
        el._npUnit = kind ? unit : null;
        if (kind) { if (this.touch()) this.quiet(el); } else if (was) { el.readOnly = false; el.removeAttribute('inputmode'); }
    },
    // 端末のキーボードを出さない（iPhone は読み取り専用の欄ではキーボードを出さない）
    quiet: function (el) { el.setAttribute('inputmode', 'none'); el.readOnly = true; },

    // 欄の見出し（行の左の文字）を探す
    labelOf: function (input) {
        if (input.dataset.npLabel) return input.dataset.npLabel;
        const row = input.closest('.rp-row, .rule-row, label, .cs-field, .cs-arow');
        const lab = row && row.querySelector('.rp-label, .rule-label, span');
        const t = lab && lab !== input ? (lab.textContent || '').trim() : '';
        return t.length > 20 ? '' : t;
    },

    open: function (input) {
        const was = document.getElementById('np-ov');
        if (was && this._input === input && !was._closing) return; // 1回押しただけで、フォーカスと click の両方から来る
        was?.remove();
        const now = document.activeElement;
        if (now && now.matches('input, textarea')) now.blur(); // 前に書いていた欄のキーボードを、盤の下に残さない
        this._input = input;
        const kind = this._kind = input.dataset.num || 'one';
        this._buf = input.value === '' ? '' : String(input.value);
        this._list = kind === 'list' ? this.split(input.value) : null;
        this._at = 0;
        if (this._list) this._buf = this._list[0];
        this._was = this._list ? this.joined() : this._buf;
        this._fresh = true;
        this._sign = false;
        const free = kind === 'free';
        const dec = free || (parseFloat(input.step) || 1) < 1;
        const neg = free || parseFloat(input.getAttribute('min')) < 0;
        const unit = (input._npUnit && input._npUnit()) || input.dataset.npUnit || ((input.closest('.rp-num') && input.closest('.rp-num').querySelector('.rp-num-unit')) ? input.closest('.rp-num').querySelector('.rp-num-unit').textContent : '');
        const ov = document.createElement('div');
        ov.id = 'np-ov';
        const k = (v, cls, lab) => `<button type="button" class="np-k${cls ? ' ' + cls : ''}" data-k="${v}">${lab || v}</button>`;
        // 左下の1ます: 使う印が2つなら半分ずつ
        const left = [dec && k('.'), neg && k('-', '', '−'), this._list && k('next', 'np-sub', '次')].filter(Boolean);
        ov.innerHTML = `
            <div class="np-panel" role="dialog" aria-label="数字を入れる">
                <div class="np-head${this._list ? ' np-many' : ''}"><span class="np-label"></span><span class="np-val"></span><span class="np-unit"></span></div>
                <div class="np-keys">
                    ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => k(n)).join('')}
                    ${left.length > 1 ? `<span class="np-two">${left.join('')}</span>` : left[0] || k('clr', 'np-sub', 'クリア')}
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
            const t = e.target.closest('.np-t');
            if (t) { this.at(Number(t.dataset.i)); return; }
            if (e.target.closest('.np-ok')) this.close(true);
        });
    },

    // 並んだ数（「+10 −10」「100,200」）を分ける・つなぐ。今打っている数は _buf
    split: function (t) { const l = String(t || '').normalize('NFKC').replace(/[−－ー‐]/g, '-').split(/[^0-9-]+/).filter(x => /\d/.test(x)); return l.length ? l : ['']; },
    joined: function () { const l = [...this._list]; l[this._at] = this._buf; return l.filter(x => /\d/.test(x)).join(','); },
    at: function (i) {
        this._list[this._at] = this._buf;
        this._at = i;
        this._buf = this._list[i];
        this._fresh = true;
        this._sign = false;
        this.paint();
    },

    // 1つのキーで数がどう変わるか（解答者の数字予想のキー player.js も同じ決まり）。len は数字のけた数の上限
    press: function (t, k, len) {
        if (k === 'del') return t.slice(0, -1);
        if (k === 'clr') return '';
        if (k === '-') return t.startsWith('-') ? t.slice(1) : '-' + t;
        if (k === '.') return t.includes('.') ? t : (t === '' || t === '-' ? `${t}0` : t) + '.';
        if (t.replace(/[-.]/g, '').length >= len) return t;
        return (t === '0' ? '' : t === '-0' ? '-' : t) + k;
    },

    key: function (v) {
        if (v === 'next') {
            if (!/\d/.test(this._buf)) return;
            if (this._at === this._list.length - 1) this._list.push('');
            this.at(this._at + 1);
            return;
        }
        // 並びの中で空になった数をもう1回「消す」と、その数ごと無くなる
        if (v === 'del' && this._list && this._buf === '' && this._list.length > 1) {
            this._list.splice(this._at, 1);
            this._at = Math.max(0, this._at - 1);
            this._buf = this._list[this._at];
            this._fresh = false;
            this.paint();
            return;
        }
        // 開いて最初に押した数字は、前の値を置きかえる（足していかない）。先に「−」を押していたら、その符号は残す
        if (this._fresh && /^[0-9.]$/.test(v)) this._buf = this._sign && this._buf.startsWith('-') ? '-' : '';
        if (v === '-' && this._fresh) this._sign = true; else this._fresh = false;
        const len = this._kind === 'one' ? 6 : this._kind === 'list' ? 12 : 30;
        this._buf = this.press(this._buf, v, len);
        this.paint();
    },

    paint: function () {
        const el = document.querySelector('#np-ov .np-val');
        if (!el) return;
        if (this._list) {
            const l = [...this._list];
            l[this._at] = this._buf;
            el.innerHTML = l.map((x, i) => `<button type="button" class="np-t${i === this._at ? ' on' : ''}${x === '' ? ' ph' : ''}" data-i="${i}"></button>`).join('');
            el.querySelectorAll('.np-t').forEach((b, i) => { b.textContent = l[i].replace('-', '−') || '0'; });
            return;
        }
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
        let v = this._list ? this.joined() : this._buf.replace(/\.$/, '');
        if (this._kind !== 'one') {
            if (v === this._was) return; // 書き直していない欄の文字（「3,776」「+10 −10」）は、そのまま
            if (v === '-') v = '';
        } else if (v !== '' && v !== '-') {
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
    const input = e.target && e.target.closest && e.target.closest(App.NumPad.FIELD);
    return !input || input.disabled || !App.NumPad.touch() ? null : input;
};
document.addEventListener('pointerdown', (e) => {
    const input = padInput(e);
    if (!input) return;
    e.preventDefault(); // フォーカスさせない（キーボードを出さない）
    App.NumPad.quiet(input);
}, true);
document.addEventListener('click', (e) => { const input = padInput(e); if (input) App.NumPad.open(input); }, true);
// 押さずにフォーカスが入った時もキーボードを出さない。data-num の欄は、前の欄の「次へ」や正解が空の時の知らせから移ってくるので、盤を出す
document.addEventListener('focusin', (e) => {
    const input = padInput(e);
    if (!input) return;
    input.blur();
    if (input.dataset.num) { App.NumPad.quiet(input); App.NumPad.open(input); }
}, true);
