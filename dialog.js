/* =========================================================
 * dialog.js — 画面の中に出す確認・お知らせ・入力（ブラウザ標準のポップアップの代わり）
 *
 *   await App.Dialog.confirm('消しますか？', { ok: '消す', danger: true })  → true / false
 *   App.Dialog.alert('保存しました')                                       → Promise（待たなくてよい）
 *   await App.Dialog.prompt('セット名', '初期値', { placeholder })          → 文字 / null（やめた）
 *   await App.Dialog.number('得点', 10, { min, max })                       → 数 / null
 *   await App.Dialog.choose('…', [{ label, value, kind: 'ok'|'now'|'danger'|'plain' }]) → 押したボタンの value / null（外を押した）
 *
 * 見た目は放送卓風（黒×アンバー）。スマホでは下から出る。
 * =======================================================*/
window.App = window.App || {};

App.Dialog = {
    _css: false,
    style: function () {
        if (this._css) return;
        this._css = true;
        const s = document.createElement('style');
        s.textContent = `
.qd-ov { position:fixed; inset:0; z-index:2147483647; background:rgba(0,0,0,0.6); display:flex; align-items:center; justify-content:center; padding:16px; box-sizing:border-box; }
.qd-box { width:100%; max-width:380px; max-height:100%; overflow-y:auto; background:#16161a; border-radius:14px; box-shadow:0 20px 60px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.05); padding:20px 18px 16px; box-sizing:border-box; color:#e5e5e8; font-family:inherit; }
.qd-title { font-size:1rem; font-weight:500; margin:0 0 8px; color:#fff; }
.qd-msg { font-size:0.9rem; line-height:1.6; color:#c9c9cf; white-space:pre-wrap; word-break:break-word; max-height:50vh; overflow:auto; }
.qd-input { width:100%; box-sizing:border-box; margin:12px 0 0; height:46px; padding:0 12px; border:none; border-radius:8px; background:#09090b; box-shadow:inset 0 1px 4px rgba(0,0,0,0.85); color:#fff; font-size:16px; font-family:inherit; outline:none; }
.qd-ov .qd-input, .qd-ov .qd-input:focus { border:none !important; outline:none !important; background:#09090b !important; color:#fff !important; height:46px !important; min-height:0 !important; }
.qd-ov .qd-input:focus { box-shadow:inset 0 1px 4px rgba(0,0,0,0.85), 0 0 0 2px rgba(201,162,74,0.6) !important; }
.qd-btns { display:flex; gap:8px; margin-top:16px; }
.qd-btn { flex:1; min-height:46px; border:none; border-radius:10px; font-size:0.95rem; font-weight:500; cursor:pointer; font-family:inherit; }
.qd-cancel { background:#26262d; color:#e5e5e8; }
.qd-ok { background:var(--qc-accent, #c9a24a); color:#111; } /* 決めた金1色（前は明るいオレンジのグラデーション） */
.qd-ok.qd-danger { background:#b91c1c; color:#fff; }
.qd-btns.qd-col { flex-direction:column; }
.qd-list { max-height:60vh; overflow-y:auto; margin:0 -8px; -webkit-overflow-scrolling:touch; }
.qd-opt { display:block; width:100%; box-sizing:border-box; text-align:left; padding:12px 10px; border:none; border-radius:10px; background:none; color:#e5e5e8; font-family:inherit; font-size:0.95rem; line-height:1.4; cursor:pointer; }
.qd-opt small { display:block; margin-top:2px; color:#8b8b95; font-size:0.78rem; }
.qd-opt:active { background:rgba(255,255,255,0.05); }
.qd-opt.on { position:relative; padding-right:44px; background:rgba(201,162,74,0.12); color:var(--qc-accent, #c9a24a); }
.qd-opt.on > .ic { position:absolute; right:14px; top:50%; margin-top:-10px; color:inherit; }
.qd-grp { padding:10px 10px 4px; color:#8b8b95; font-size:0.75rem; letter-spacing:0.06em; }
.qd-sheet .qd-find { margin:0 0 8px; }
.qd-sheet .qd-find ~ .qd-list { height:60vh; }
.qd-opt.qd-fold, .qd-opt.qd-up { display:flex; align-items:center; gap:10px; }
.qd-opt.qd-fold > span, .qd-opt.qd-up > span { flex:1; min-width:0; }
.qd-opt.qd-fold small { margin:0; }
.qd-opt .ic { flex:none; color:#8b8b95; }
.qd-opt.qd-up .ic { transform:scaleX(-1); }
.qd-check { display:flex; align-items:center; gap:10px; margin-top:14px; font-size:0.9rem; color:#c9c9cf; cursor:pointer; }
.qd-check input { width:20px; height:20px; margin:0; accent-color:var(--qc-accent, #c9a24a); }
.qd-btn.qd-plain { background:#26262d; color:#e5e5e8; } /* 主役（金）でない方の選択。消える方の選択も同じ形で、色も枠も付けない */
.qd-col .qd-btn.qd-cancel { background:none; color:#8b8b95; } /* 縦に並ぶシートの「やめる」は灰色の文字だけ（2026-12-31 持ち主） */
.qd-btn.qd-now { background:var(--qc-accent-soft, rgba(201,162,74,0.12)); color:var(--qc-accent, #c9a24a); } /* 選ぶ画面の今の値: 薄い金の地に金の文字（前は金の塗りつぶしで、押すボタンに見えた 2026-12-31 持ち主） */
/* 行から選ぶシート（フォルダに入れる など 2026-12-19 持ち主）: 選ぶ物は左揃えの行（アイコン・名前・件数・›）、
   作るのは金の文字だけの控えめな行、やめるは一段下の灰色。見出しは操作の名前、2行目に対象 */
.qd-pick .qd-title { margin:0 0 2px; }
.qd-pick .qd-msg { color:#8b8b95; font-size:0.85em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.qd-pick .qd-btns { gap:6px; margin-top:14px; }
.qd-btn.qd-row { display:flex; align-items:center; gap:12px; flex:none; min-height:54px; padding:0 12px; text-align:left; background:rgba(255,255,255,0.05); color:#e5e5e8; }
.qd-btn.qd-row:active { background:rgba(255,255,255,0.1); }
.qd-row .qd-ic { color:var(--qc-accent, #c9a24a); display:flex; flex:none; }
.qd-row .qd-lb { flex:1; min-width:0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.qd-row .qd-sub { flex:none; color:#8b8b95; font-size:0.85em; }
.qd-row .qd-chev { flex:none; color:#6b6b75; display:flex; }
.qd-btn.qd-add { display:flex; align-items:center; gap:12px; flex:none; min-height:48px; padding:0 12px; text-align:left; background:none; color:var(--qc-accent, #c9a24a); }
.qd-btn.qd-add .qd-ic { display:flex; }
.qd-pick .qd-btn.qd-plain { flex:none; min-height:48px; padding:0 12px 0 44px; text-align:left; background:none; } /* 「フォルダから出す」など: 上の行の名前と左をそろえる */
.qd-pick .qd-btn.qd-cancel, .qd-lis .qd-btn.qd-cancel { margin-top:8px; flex:none; }
/* PCは文字の4段（--fs-*）にそろえる（スマホは今のまま） */
@media (min-width: 768px) {
  .qd-title { font-size:var(--fs-md, 16px); }
  .qd-msg, .qd-check { font-size:var(--fs-sm, 14px); }
  .qd-btn, .qd-opt { font-size:var(--fs-sm, 14px); }
  .qd-opt small, .qd-grp { font-size:var(--fs-xs, 12px); }
}
.qd-step { display:flex; align-items:center; gap:8px; margin:12px 0 0; }
.qd-ov .qd-step .qd-input { flex:1; min-width:0; margin:0; text-align:center; font-size:20px; }
.qd-step .qd-input::-webkit-inner-spin-button, .qd-step .qd-input::-webkit-outer-spin-button { -webkit-appearance:none; margin:0; }
.qd-step .qd-input { -moz-appearance:textfield; appearance:textfield; }
.qd-cells { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; gap:10px; margin-top:14px; }
.qd-cells i { height:72px; border-radius:8px; background:#26262d; display:grid; place-items:center; font-style:normal; font-size:34px; color:#e5e5e8; font-variant-numeric:tabular-nums; }
.qd-cells i.cur { background:#3a3a43; }
.qd-err { height:36px; display:grid; place-items:center; font-size:14px; color:var(--qc-bad, #e5484d); }
.qd-code .qd-btns { margin-top:0; }
.qd-code .np-keys + .qd-btns { margin-top:8px; }
.qd-sb { flex:none; width:46px; height:46px; border:none; border-radius:8px; background:#26262b; color:#fff; font-size:20px; font-family:inherit; cursor:pointer; }
@media (max-width:767px) {
  .qd-ov { align-items:flex-end; padding:0; }
  .qd-stack { flex-direction:column-reverse; }
  .qd-stack .qd-btn { flex:none; }
  .qd-stack .qd-cancel { background:none; color:#8b8b95; }
  .qd-box { max-width:none; max-height:calc(100% - 24px); border-radius:16px 16px 0 0; padding:22px 16px calc(16px + env(safe-area-inset-bottom)); }
}
/* 選ぶだけの一覧: 左揃えの行。いまの物は金の字と ✓ */
.qd-btn.qd-li { display:flex; align-items:center; gap:12px; flex:none; min-height:48px; padding:0 12px; text-align:left; background:none; color:#e5e5e8; font-weight:400; }
.qd-btn.qd-li > span { flex:1; min-width:0; }
.qd-btn.qd-li.qd-now { background:rgba(201,162,74,0.12); color:var(--qc-accent, #c9a24a); }
.qd-btns.qd-lis { gap:2px; margin:10px -8px 0; }
/* シート・窓・画面いっぱいの物・帯の出方（App.Sheet）— sh-rise が付いた物は下から、付かない物はふわっと */
.sh-ov { animation:shFade .2s ease-out; }
.sh-ov.sh-rise { animation-duration:.26s; }
.sh-ov.sh-keep { animation:none; }
.sh-box { animation:shPop .16s ease-out; }
.sh-rise .sh-box { animation:shUp .34s cubic-bezier(0.2,0.8,0.2,1); }
.sh-rise .sh-box:not(.sh-drag) { transition:transform .22s cubic-bezier(0.2,0.8,0.2,1); }
.sh-rise .sh-box::before { content:''; display:block; flex:none; position:static; width:36px; height:4px; border-radius:2px; background:rgba(255,255,255,0.2); margin:-10px auto 14px; }
.sh-ov.sh-out { transition:background-color .14s ease-in; pointer-events:none; animation:none; }
.sh-ov.sh-rise.sh-out { transition-duration:.24s; }
.sh-ov.sh-out.sh-clear { transition:none; }
.sh-ov.sh-out .sh-box { opacity:0; transform:translateY(6px); transition:opacity .14s ease-in, transform .14s ease-in; animation:none; }
.sh-ov.sh-rise.sh-out .sh-box { opacity:1; transform:translateY(100%); transition:transform .24s cubic-bezier(0.4,0,1,1); }
.sh-ov:focus, .sh-full:focus { outline:none; }
.sh-ov, .sh-full { -webkit-tap-highlight-color:transparent; }
:is(.sh-ov, .sh-full) > * { -webkit-tap-highlight-color:initial; }
.sh-full { animation:shIn .16s ease-out; }
.sh-full.sh-rise { animation:shUp .34s cubic-bezier(0.2,0.8,0.2,1); }
.sh-ov.sh-still, .sh-ov.sh-still .sh-box, .sh-full.sh-still { animation:none; }
.sh-full.sh-out { opacity:0; transition:opacity .14s ease-in; animation:none; pointer-events:none; }
.sh-full.sh-rise.sh-out { opacity:1; transform:translateY(100%); transition:transform .24s cubic-bezier(0.4,0,1,1); }
.sh-bar { animation:shIn .2s ease-out; }
.sh-bar.sh-bar-out { opacity:0; transition:opacity .2s ease-in; animation:none; pointer-events:none; }
@keyframes shFade { from { background-color:rgba(0,0,0,0); } }
@keyframes shPop { from { transform:translateY(10px); opacity:0; } }
@keyframes shUp { from { transform:translateY(100%); } }
@keyframes shIn { from { opacity:0; } }
@media (prefers-reduced-motion: reduce) { .sh-ov, .sh-ov.sh-rise, .sh-box, .sh-rise .sh-box, .sh-full, .sh-full.sh-rise, .sh-bar { animation:none; } }`;
        document.head.appendChild(s);
    },

    // 共通: 箱を出して、押されたボタンの値で閉じる
    //   from … 押したボタン。押してすぐ出る窓で、続けて押しただけで決まらないように:
    //     押し続けている間と最後に押してから0.4秒は受けない・決めるボタンは from のあった所に重ねない（スマホは「やめる」の上）
    //   onOpen(close) … 出した側から閉じる（聞いている事がもう成り立たない時）。「やめる」と同じ値で終わる
    _open: function ({ title, message, input, okLabel, cancelLabel, danger, from, onOpen }) {
        this.style();
        const at = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null; // 出すと写しのボタンは隠れるので、先に測る
        return new Promise(resolve => {
            const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            const ov = document.createElement('div');
            ov.className = 'qd-ov';
            ov.innerHTML = `
                <div class="qd-box" role="dialog" aria-modal="true">
                    ${title ? `<p class="qd-title">${esc(title)}</p>` : ''}
                    ${message ? `<div class="qd-msg">${esc(message)}</div>` : ''}
                    ${input && input.step ? `<div class="qd-step"><button type="button" class="qd-sb" data-d="-1" aria-label="1つ減らす">−</button><input class="qd-input" type="number" inputmode="numeric" value="${esc(input.value ?? '')}"><button type="button" class="qd-sb" data-d="1" aria-label="1つ増やす">＋</button></div>` : input ? `<input class="qd-input" type="${input.type || 'text'}" placeholder="${esc(input.placeholder || '')}" value="${esc(input.value ?? '')}">` : ''}
                    <div class="qd-btns${from ? ' qd-stack' : ''}">
                        ${cancelLabel ? `<button type="button" class="qd-btn qd-cancel">${esc(cancelLabel)}</button>` : ''}
                        <button type="button" class="qd-btn qd-ok${danger ? ' qd-danger' : ''}">${esc(okLabel || '閉じる')}</button>
                    </div>
                </div>`;
            const inp = ov.querySelector('.qd-input');
            // 決まった範囲の整数（リハーサルの人数など）は −・＋ で（ブラウザ標準の上下の矢印を出さない — 2026-12-29 持ち主 ダービーの点検 11）
            if (input && input.step) ov.querySelectorAll('.qd-sb').forEach(b => { b.onclick = () => {
                const n = parseInt(inp.value, 10);
                const v = (isNaN(n) ? input.step.min : n) + Number(b.dataset.d);
                inp.value = String(Math.max(input.step.min, Math.min(input.step.max, v)));
            }; });
            const done = (v) => {
                document.removeEventListener('keydown', onKey, true);
                window.App.Sheet.hide(ov);
                resolve(v);
            };
            const okVal = () => (inp ? inp.value : true);
            const cancelVal = inp ? null : false;
            let last = Date.now(); // 最後に押した時刻（from のある時だけ見る）
            const press = (v) => {
                const quick = from && Date.now() - last < 400;
                last = Date.now();
                if (!quick) done(v);
            };
            const onKey = (e) => {
                if (from && e.repeat && (e.key === 'Enter' || e.key === ' ')) { last = Date.now(); e.preventDefault(); return; }
                if (e.key === 'Enter' && !e.isComposing && (inp ? document.activeElement === inp : !document.activeElement?.matches('.qd-cancel'))) { e.preventDefault(); press(okVal()); }
            };
            document.addEventListener('keydown', onKey, true);
            ov.querySelector('.qd-ok').onclick = () => press(okVal());
            const c = ov.querySelector('.qd-cancel');
            if (c) c.onclick = () => press(cancelVal);
            window.App.Sheet.show(ov, () => press(cancelLabel ? cancelVal : okVal()));
            if (at) this._clear(ov.querySelector('.qd-box'), ov.querySelector('.qd-ok'), at);
            if (onOpen) onOpen(() => { if (!ov._closing) done(cancelVal); });
            setTimeout(() => { if (inp) { inp.focus({ preventScroll: true }); inp.select(); } else ov.querySelector('.qd-ok').focus({ preventScroll: true }); }, 30);
        });
    },

    // 取り消す側の言葉はここ1か所から。終える・抜ける・戻る・閉じる・やめる を聞く時に「やめる」と出すと、
    //   「モニターをやめる」とも読めて、どちらを押せば抜けるのか迷う → その時は「続ける」（2027-01-01）
    //   見るのは見出しと押すボタンの名前だけ（「」の中や行に出る、人が付けた名前は見ない）
    cancelWord: function (...words) {
        const s = words.join(' ').replace(/「[^」]*」/g, '');
        if (/保存せず|書きかけを残|編集を消|消して閉じ/.test(s)) return '編集を続ける'; // 作っている途中で離れる時（「続ける」だけだと、離れるのを続けるとも読める）
        return /終え|終わ|終了|やめ|抜け|閉じ|戻[るりっ]/.test(s) ? '続ける' : 'やめる';
    },

    // 決めるボタンが at（押したボタンのあった所）に重なる分だけ、箱の下を空けて上げる
    _clear: function (box, ok, at) {
        box.style.animation = 'none'; // せり上がる前の、止まった時の場所で測る
        for (let i = 0; i < 4; i++) { // 真ん中に出る窓は、空けた半分しか上がらない
            const r = ok.getBoundingClientRect(), up = Math.ceil(r.bottom + 8 - at.top);
            if (up <= 0 || r.top >= at.bottom + 8 || r.right <= at.left || r.left >= at.right) break;
            box.style.paddingBottom = `${parseFloat(getComputedStyle(box).paddingBottom) + up}px`;
        }
        box.style.animation = '';
    },

    // 3つ以上から選ぶ（縦に並べる）。外を押す・Esc は null。取り消しは { value: null, kind: 'cancel' }（名前は cancelWord が付ける）
    choose: function (message, buttons, opts = {}) {
        this.style();
        const word = this.cancelWord(...buttons.filter(b => ['ok', 'plain', 'danger', 'del'].includes(b.kind)).map(b => b.label));
        buttons = buttons.map(b => b.kind === 'cancel' && !b.label ? { ...b, label: word } : b);
        return new Promise(resolve => {
            const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            // kind: 'ok' … 主役（金）／'del' … 消す（赤）／'plain'・'danger' … もう一つの選択（灰色の塗り）／'now' … 今の値（薄い金）／'row' … 選ぶ物の行（icon・sub）／'add' … 作る（金の文字だけ）／'cancel' … やめる（一段下の灰色）
            const cls = { ok: 'qd-ok', now: 'qd-now on', danger: 'qd-plain', plain: 'qd-plain', row: 'qd-row', add: 'qd-add', cancel: 'qd-cancel', del: 'qd-ok qd-danger' };
            const svg = (n) => (window.App.Icons ? window.App.Icons.svg(n, 20) : '');
            const list = !!opts.list;
            const inner = (b) => b.kind === 'row'
                ? `<span class="qd-ic">${svg(b.icon || 'folder')}</span><span class="qd-lb">${esc(b.label)}</span>${b.sub ? `<span class="qd-sub">${esc(b.sub)}</span>` : ''}<span class="qd-chev">${svg('chevron')}</span>`
                : list && b.kind !== 'cancel' ? `<span>${esc(b.label)}</span>${b.kind === 'now' ? svg('check') : ''}` : b.kind === 'add' ? `<span class="qd-ic">${svg(b.icon || 'plus')}</span><span>${esc(b.label)}</span>` : esc(b.label);
            const ov = document.createElement('div');
            ov.className = 'qd-ov' + (buttons.some(b => b.kind === 'row' || b.kind === 'add') ? ' qd-pick' : '');
            ov.innerHTML = `
                <div class="qd-box" role="dialog" aria-modal="true">
                    ${opts.title ? `<p class="qd-title">${esc(opts.title)}</p>` : ''}
                    ${message ? `<div class="qd-msg">${esc(message)}</div>` : ''}
                    ${opts.check ? `<label class="qd-check"><input type="checkbox" class="qd-check-in"><span>${esc(opts.check)}</span></label>` : ''}
                    <div class="qd-btns qd-col${list ? ' qd-lis' : ''}">${buttons.map((b, i) => `<button type="button" class="qd-btn ${list && b.kind !== 'cancel' ? 'qd-li' + (b.kind === 'now' ? ' qd-now on' : '') : cls[b.kind] || 'qd-plain'}" data-i="${i}">${inner(b)}</button>`).join('')}</div>
                </div>`;
            // opts.check があれば { value, checked } を返す（「次から聞かない」など）
            const done = (v) => {
                const checked = !!ov.querySelector('.qd-check-in')?.checked;
                window.App.Sheet.hide(ov);
                resolve(opts.check ? { value: v, checked } : v);
            };
            ov.querySelectorAll('.qd-btn').forEach(b => { b.onclick = () => done(buttons[+b.dataset.i].value); });
            window.App.Sheet.show(ov, () => done(null));
        });
    },

    alert: function (message, opts = {}) {
        return this._open({ title: opts.title, message, okLabel: opts.ok || '閉じる' });
    },
    confirm: function (message, opts = {}) {
        return this._open({ title: opts.title, message, okLabel: opts.ok || '決定', cancelLabel: opts.cancel || this.cancelWord(opts.title, opts.ok), danger: !!opts.danger, from: opts.from, onOpen: opts.onOpen });
    },
    prompt: function (message, value = '', opts = {}) {
        return this._open({ title: opts.title, message, input: { value, placeholder: opts.placeholder }, okLabel: opts.ok || '決定', cancelLabel: opts.cancel || this.cancelWord(opts.title, opts.ok) });
    },
    // 決まったけた数の番号: ますに1つずつ入り、最後のけたで check に渡す。check が文字を返したら、閉じずに赤い字で出す
    //   指で触る端末は、数字の盤（numpad.js と同じ形）をシートの中に出す — 端末のキーボードや別の盤が、ますと赤い字に重ならない
    code: function ({ title, check, len = 4 }) {
        this.style();
        return new Promise(resolve => {
            const pad = !!(window.App.NumPad && window.App.NumPad.touch());
            const k = (v, t, sub) => `<button type="button" class="np-k${sub ? ' np-sub' : ''}" data-k="${v}">${t || v}</button>`;
            const ov = document.createElement('div');
            ov.className = 'qd-ov';
            ov.innerHTML = `
                <div class="qd-box qd-code" role="dialog" aria-modal="true">
                    <p class="qd-title"></p>
                    <div class="qd-cells" aria-live="polite">${'<i></i>'.repeat(len)}</div>
                    <div class="qd-err" role="alert"></div>
                    ${pad ? `<div class="np-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => k(n)).join('')}${k('clr', 'クリア', true)}${k(0)}${k('del', '消す', true)}</div>` : ''}
                    <div class="qd-btns"><button type="button" class="qd-btn qd-cancel">${this.cancelWord(title)}</button></div>
                </div>`;
            ov.querySelector('.qd-title').textContent = title || '';
            const cells = [...ov.querySelectorAll('.qd-cells i')], err = ov.querySelector('.qd-err');
            let v = '', busy = false, over = false;
            const paint = () => cells.forEach((c, i) => { c.textContent = v[i] || ''; c.classList.toggle('cur', !busy && i === v.length); });
            const done = (r) => {
                if (over) return;
                over = true;
                document.removeEventListener('keydown', onKey, true);
                document.removeEventListener('paste', onPaste, true);
                window.App.Sheet.hide(ov);
                resolve(r);
            };
            const key = async (x) => {
                if (busy || over) return;
                err.textContent = '';
                if (x === 'del') v = v.slice(0, -1);
                else if (x === 'clr') v = '';
                else v = (v.length >= len ? '' : v) + x; // 違っていた番号のあとは、最初のますから
                busy = v.length === len && x !== 'del';
                paint();
                if (!busy) return;
                let bad = '通信エラー';
                try { bad = await check(v); } catch (e) { console.warn('dialog code', e); }
                busy = false;
                if (!bad) { done(v); return; }
                err.textContent = bad;
            };
            const mine = () => window.App.Sheet.top() === ov;
            const onKey = (e) => {
                if (!mine() || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
                const d = /^[0-9０-９]$/.test(e.key) ? e.key.normalize('NFKC') : e.key === 'Backspace' ? 'del' : null;
                if (d === null) return;
                e.preventDefault();
                key(d);
            };
            const onPaste = (e) => {
                if (!mine() || busy) return;
                const s = String((e.clipboardData && e.clipboardData.getData('text')) || '').normalize('NFKC').replace(/\D/g, '');
                if (s.length !== len) return;
                e.preventDefault();
                v = s.slice(0, -1);
                key(s.slice(-1));
            };
            document.addEventListener('keydown', onKey, true);
            document.addEventListener('paste', onPaste, true);
            ov.querySelectorAll('.np-k').forEach(b => { b.onclick = () => key(b.dataset.k); });
            ov.querySelector('.qd-cancel').onclick = () => done(null);
            paint();
            window.App.Sheet.show(ov, () => done(null));
        });
    },
    number: function (message, value = '', opts = {}) {
        const step = opts.min !== undefined && opts.max !== undefined && opts.max - opts.min <= 20 ? { min: opts.min, max: opts.max } : null;
        return this._open({ title: opts.title, message, input: { type: 'number', value, placeholder: opts.placeholder, step }, okLabel: opts.ok || '決定', cancelLabel: opts.cancel || this.cancelWord(opts.title, opts.ok) })
            .then(v => {
                if (v === null || String(v).trim() === '') return null;
                let n = parseFloat(v);
                if (isNaN(n)) return null;
                if (opts.min !== undefined) n = Math.max(opts.min, n);
                if (opts.max !== undefined) n = Math.min(opts.max, n);
                return n;
            });
    },
};

/* ---------------------------------------------------------
 * 端末の選ぶ部品（<select>）の代わりに、下から出るシートで選ぶ（2026-12-11 持ち主と決めた）
 *   <select> はそのまま残して値と change を使う。押した時だけシートを出す。
 *   option の data-main / data-sub があれば、1行目（大きく）・2行目（小さく）に分けて出す
 * ------------------------------------------------------- */
/* ---------------------------------------------------------
 * 重ねて出す物は全部ここを通す（2026-12-31 持ち主 8つとも はい。見張りは dev/tests/ui_guard.js sheetOnly）
 *   スマホ … 下から 0.34秒でせり上がり、下へ 0.24秒でしまう。つまみが付き、下へ引いても閉じる
 *   PC    … 0.16秒でふわっと出て、0.14秒で消える
 *   Esc・外側を押す … close（「やめる」と同じ）。シートから次のシートへは、後ろの暗さはそのまま
 *
 *   App.Sheet.show(ov, close, o)  ov は後ろの暗い所、最初の子が箱
 *     o.full   … 画面いっぱいの物（ov そのものが動く。つまみ・引く・外側なし）
 *     o.still  … 描き直しただけ（動かさない）
 *     o.pop    … スマホでも下からにしない（押した所のそばの小窓・真ん中のままの番組の窓）
 *     o.bottom … PC・タブレットでも下から（数字の盤）
 *     o.outside … 外側（ov そのもの）を押して閉じるか。書かなければ、画面いっぱいの物だけ閉じない
 *                 画面いっぱいの物で「何もない所」を押して閉じる時は、閉じない物の名前（'.pv-stage, button' など）を書く
 *   App.Sheet.hide(ov, { keep })  しまい終わったら消す。keep は消さずに .hidden を付ける（使い回す物）
 *   App.Sheet.bar(el, on, { remove })  「元に戻す」などの帯・小さな知らせ
 * ------------------------------------------------------- */
window.App.Sheet = {
    _open: [], // 開いている物（後ろが一番上）
    phone: function () { return window.matchMedia('(max-width: 767px)').matches; },
    still: function () { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; },
    show: function (ov, close, o = {}) {
        window.App.Dialog.style();
        this.wire();
        const box = o.full ? ov : ov.firstElementChild;
        clearTimeout(ov._shT);
        ov._closing = false;
        ov.inert = false;
        ov._shClose = close || (() => this.hide(ov));
        ov._shOut = o.full ? o.outside || false : o.outside !== false;
        ov.classList.remove('sh-out', 'sh-clear', 'sh-keep');
        ov.classList.toggle('sh-rise', !o.pop && (!!o.bottom || this.phone()));
        ov.classList.toggle('sh-still', !!o.still);
        if (ov._shBg !== undefined) { ov.style.backgroundColor = ov._shBg; ov._shBg = undefined; }
        if (o.full) ov.classList.add('sh-full'); else {
            // 前のシートがしまっている途中なら、後ろの暗さはそのまま引き継ぐ
            const prev = [...document.querySelectorAll('.sh-ov.sh-out')];
            if (prev.length) { ov.classList.add('sh-keep'); prev.forEach(p => p.classList.add('sh-clear')); }
            ov.classList.add('sh-ov');
            box.classList.add('sh-box');
            box.style.transform = ''; box.style.animation = '';
            this.drag(ov, box);
        }
        ov.classList.remove('hidden');
        if (!ov.isConnected) document.body.appendChild(ov);
        // 中のモニターの絵（iframe）が選ばれていると、Esc が届かない
        if (document.activeElement && document.activeElement.tagName === 'IFRAME') { ov.tabIndex = -1; ov.focus({ preventScroll: true }); }
        ov.addEventListener('click', this.tap); // 直に付ける（iPhone は押せる物でない所の click を document まで届けないことがある）。同じ物に2回は付かない
        ov._shAt = Date.now();
        this._open = this._open.filter(x => x !== ov).concat(ov);
        return ov;
    },
    hide: function (ov, o = {}) {
        if (!ov || !ov.isConnected || ov._closing || ov.classList.contains('hidden')) return;
        ov._closing = true;
        this._open = this._open.filter(x => x !== ov);
        const full = ov.classList.contains('sh-full'), rise = ov.classList.contains('sh-rise');
        // 次のシートを出してから前をしまう順番でも、後ろの暗さはそのまま引き継ぐ
        const next = this.top();
        if (!full && next && Date.now() - next._shAt < 50) { next.classList.add('sh-keep'); ov.classList.add('sh-clear'); }
        const end = () => {
            if (!o.keep) { ov.remove(); return; }
            ov.classList.add('hidden');
            ov.classList.remove('sh-out', 'sh-clear', 'sh-keep');
            if (ov._shBg !== undefined) { ov.style.backgroundColor = ov._shBg; ov._shBg = undefined; }
            ov._closing = false;
            ov.inert = false;
        };
        if (this.still()) { end(); return; }
        const box = full ? ov : ov.firstElementChild;
        box.classList.remove('sh-drag');
        void box.offsetHeight;
        ov.inert = true; // しまっている間は、押す・キーのどちらも受けない
        ov.classList.add('sh-out');
        if (!full) { box.style.transform = ''; ov._shBg = ov.style.backgroundColor; ov.style.backgroundColor = 'rgba(0,0,0,0)'; }
        ov._shT = setTimeout(end, rise ? 240 : 140);
    },
    // 一番上に開いている物（しまっている途中の物・消えた物は数えない）
    top: function () {
        this._open = this._open.filter(x => x.isConnected && !x._closing && x.getClientRects().length);
        return this._open[this._open.length - 1] || null;
    },
    wire: function () {
        if (this._wired) return;
        this._wired = true;
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return; // 変換中の Esc は文字の取り消し
            const ov = this.top();
            if (!ov) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            ov._shClose();
        }, true);
        // 外側を押す（箱の中で押して外で離した時は閉じない — 文字を選ぶ時）
        let from = null;
        document.addEventListener('pointerdown', (e) => { from = { ov: this.outsideOf(e) }; }, true);
        this.tap = (e) => {
            const ov = this.outsideOf(e), f = from;
            from = null;
            if (!ov || (f && f.ov !== ov)) return;
            ov._shClose();
        };
    },
    // 押した所が外側なら、その物を返す
    NEAR: 12, // 何もない所でも、ボタンからこの幅（px）までは押し損ねとみて閉じない
    outsideOf: function (e) {
        const t = e.target, ov = t && t.closest && t.closest('.sh-ov, .sh-full');
        if (!ov || !ov._shOut || ov._closing) return null;
        if (typeof ov._shOut !== 'string') return t === ov ? ov : null;
        if (t.closest(ov._shOut) || Date.now() - ov._shAt < 400) return null; // 出てすぐは、開いた時の続けて押した分
        // 外で押して枠の中で離すと、click は枠でなく ov に届くので、場所でも見る
        const on = [...ov.querySelectorAll(ov._shOut)].some(b => {
            const r = b.getBoundingClientRect(), d = b.tagName === 'BUTTON' ? this.NEAR : 0;
            return r.width && e.clientX > r.left - d && e.clientX < r.right + d && e.clientY > r.top - d && e.clientY < r.bottom + d;
        });
        return on ? null : ov;
    },
    // 下へ引く。中を上へ戻している途中（スクロールが上でない）はスクロールを優先
    drag: function (ov, box) {
        if (box._shDrag) return;
        box._shDrag = true;
        let x0 = 0, y0 = null, dy = 0, t0 = 0, on = false;
        const busy = (el) => {
            if (!ov.classList.contains('sh-rise') || ov._closing) return true;
            if (el.closest('input[type="range"], [data-noswipe]') || (el === document.activeElement && el.matches('textarea, input'))) return true;
            for (; el && el !== ov; el = el.parentElement) if (el.scrollTop > 0) return true;
            return false;
        };
        box.addEventListener('touchstart', (e) => {
            y0 = null;
            if (e.touches.length !== 1 || busy(e.target)) return;
            x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now(); dy = 0; on = false;
        }, { passive: true });
        box.addEventListener('touchmove', (e) => {
            if (y0 === null) return;
            dy = e.touches[0].clientY - y0;
            if (!on) {
                if (dy < -4 || Math.abs(e.touches[0].clientX - x0) > Math.max(10, dy)) { y0 = null; return; }
                if (dy <= 8) return;
                on = true;
                box.style.animation = 'none';
                box.classList.add('sh-drag');
            }
            e.preventDefault();
            box.style.transform = `translateY(${Math.max(0, dy)}px)`;
        }, { passive: false });
        const end = () => {
            if (y0 === null || !on) { y0 = null; return; }
            y0 = null; on = false;
            const fast = dy > 40 && dy / Math.max(1, Date.now() - t0) > 0.5;
            if (dy > Math.min(160, box.offsetHeight * 0.25) || fast) ov._shClose();
            // 戻す（閉じる前に聞く物は、聞いている間は元の場所に）
            if (!ov._closing) { box.classList.remove('sh-drag'); box.style.transform = ''; }
        };
        box.addEventListener('touchend', end);
        box.addEventListener('touchcancel', end);
    },
    bar: function (el, on, o = {}) {
        if (!el) return;
        window.App.Dialog.style();
        clearTimeout(el._shT);
        if (on) { el.classList.remove('hidden', 'sh-bar-out'); el.classList.add('sh-bar'); return; }
        const end = () => { if (o.remove) el.remove(); else { el.classList.add('hidden'); el.classList.remove('sh-bar-out'); } };
        if (this.still() || el.classList.contains('hidden')) { end(); return; }
        el.classList.add('sh-bar', 'sh-bar-out');
        el._shT = setTimeout(end, 200);
    },
};

window.App.SelectSheet = {
    attach: function (select) {
        if (!select || select._sheet) return;
        select._sheet = true;
        const open = (e) => {
            if (select.disabled) return;
            e.preventDefault();
            e.stopPropagation();
            this.open(select);
        };
        select.addEventListener('mousedown', open);
        select.addEventListener('touchend', open);
        select.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') open(e); });
    },
    open: function (select) {
        const D = window.App.Dialog;
        D.style();
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const svg = (n, s) => (window.App.Icons ? window.App.Icons.svg(n, s || 18) : '');
        // 並びを集める: { label, items:[option] } — 空の案内（「セットを選ぶ」）は出さない
        const groups = [];
        [...select.children].forEach(c => {
            if (c.tagName === 'OPTGROUP') {
                const kids = [...c.children].filter(o => !o.disabled && !o.hidden);
                if (kids.length) groups.push({ label: c.label, items: kids });
            } else if (c.value !== '' && !c.disabled && !c.hidden) {
                if (!groups.length || groups[groups.length - 1].label) groups.push({ label: '', items: [] });
                groups[groups.length - 1].items.push(c);
            }
        });
        const all = groups.flatMap(g => g.items);
        // フォルダ（option の data-folder。「›」で入れ子）がある時は、フォルダごとに開く。数が多い時は名前で探す
        //   （フォルダに入れても、出題するセットの一覧が全部平らに並び、探しにくかった 2026-12-22 持ち主の報告）
        const SEP = '›';
        const fo = (o) => o.dataset.folder || '';
        const useFolders = all.some(o => fo(o));
        const useFind = all.length > 8;
        const cur0 = select.selectedOptions && select.selectedOptions[0];
        let cur = useFolders && cur0 && cur0.value !== '' ? fo(cur0) : '';
        let q = '';
        const opts = [];
        const row = (o, extraSub) => {
            const i = opts.push(o) - 1;
            const main = o.dataset.main || o.textContent;
            const sub = [o.dataset.sub || '', extraSub || ''].filter(Boolean).join('・');
            return `<button type="button" class="qd-opt${o.value === select.value && o.value !== '' ? ' on' : ''}" data-i="${i}"><span>${esc(main)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}${o.value === select.value && o.value !== '' ? svg('check', 20) : ''}</button>`;
        };
        const build = () => {
            opts.length = 0;
            let html = '';
            const k = q.trim().toLowerCase();
            if (k) {
                const hit = all.filter(o => [o.dataset.main || o.textContent, o.dataset.sub || '', fo(o)].join(' ').toLowerCase().includes(k));
                html = hit.map(o => row(o, fo(o).split(SEP).join(' › '))).join('') || '<p class="qd-msg">該当なし</p>';
                return html;
            }
            if (cur) {
                const up = cur.split(SEP).slice(0, -1).join(SEP);
                html += `<button type="button" class="qd-opt qd-up" data-up="${esc(up)}">${svg('chevron')}<span>${esc(cur.split(SEP).join(' › '))}</span></button>`;
            }
            groups.forEach(g => {
                let part = '';
                if (useFolders) {
                    const counts = {};
                    g.items.forEach(o => {
                        const f = fo(o);
                        if (!f || f === cur || (cur && !f.startsWith(cur + SEP))) return;
                        const rest = cur ? f.slice(cur.length + 1) : f;
                        const child = (cur ? cur + SEP : '') + rest.split(SEP)[0];
                        counts[child] = (counts[child] || 0) + 1;
                    });
                    Object.keys(counts).sort((a, b) => a.localeCompare(b, 'ja')).forEach(f => {
                        part += `<button type="button" class="qd-opt qd-fold" data-f="${esc(f)}">${svg('folder', 20)}<span>${esc(f.split(SEP).pop())}</span><small>${counts[f]}</small>${svg('chevron')}</button>`;
                    });
                }
                g.items.forEach(o => { if (!useFolders || fo(o) === cur) part += row(o); });
                if (part) html += (g.label ? `<div class="qd-grp">${esc(g.label)}</div>` : '') + part;
            });
            return html || '<p class="qd-msg">選べる物がありません</p>';
        };
        const title = select.dataset.sheetTitle || select.title || '';
        const ov = document.createElement('div');
        ov.className = 'qd-ov';
        ov.innerHTML = `<div class="qd-box qd-sheet" role="dialog" aria-modal="true">
            ${title ? `<p class="qd-title">${esc(title)}</p>` : ''}
            ${useFind ? '<input class="qd-input qd-find" type="search" placeholder="名前で探す" enterkeyhint="search">' : ''}
            <div class="qd-list"></div>
        </div>`;
        const list = ov.querySelector('.qd-list');
        const done = (o) => {
            window.App.Sheet.hide(ov);
            if (o && select.value !== o.value) {
                select.value = o.value;
                select.dispatchEvent(new Event('change', { bubbles: true }));
            }
        };
        const paint = () => {
            list.innerHTML = build();
            list.querySelectorAll('.qd-opt[data-i]').forEach(b => { b.onclick = () => done(opts[+b.dataset.i]); });
            list.querySelectorAll('.qd-fold').forEach(b => { b.onclick = () => { cur = b.dataset.f; paint(); list.scrollTop = 0; }; });
            list.querySelectorAll('.qd-up').forEach(b => { b.onclick = () => { cur = b.dataset.up; paint(); list.scrollTop = 0; }; });
        };
        const find = ov.querySelector('.qd-find');
        if (find) find.oninput = () => { q = find.value; paint(); list.scrollTop = 0; };
        paint();
        window.App.Sheet.show(ov, () => done(null));
        list.querySelector('.qd-opt.on')?.scrollIntoView({ block: 'nearest' });
    },
};
