/* =========================================================
 * host_sound_library.js (v3: 音はセットごと — 2026-12-29)
 *
 *   サウンド編集（メニュー）… 上げた音の一覧だけ（名前を変える・消す・足す）。
 *     場面ごとの音はセットの中で決める（2026-12-29 持ち主。前はここでアプリ全体の標準を決めていた）。
 *   デザインのサウンド（host_design.js）… 場面の行（今の音・鳴る所・▶）。行を押すと選ぶシート。
 *   場面の表・鳴らし方・前の標準の読み込みは sound_scenes.js（App.Sound）。
 *
 *   データ
 *     sound_library/standard/<場面>  … { v, name } 前のアプリ全体の標準。12/29 から読むだけ（前のセットの引き継ぎ）
 *     sound_library/shelf/<id>       … { name, data, at } 新しく上げた音
 *     sound_library/<前の枠>/<id>    … 前の6つの枠に上げた音（どの場面でも使える一覧に混ぜる）
 * =======================================================*/
window.App.SoundLibrary = {
    // 音は文字（data URL・元の約1.33倍）でデータベースに入る。データベースは1つの値が10MBまで —
    //   それより大きいファイルは2つ目以降で失敗していた（2026-12-18 持ち主の報告）。先に大きさで止める
    MAX_MB: 7,
    tooBig: function (file) {
        if (!file || file.size <= this.MAX_MB * 1024 * 1024) return false;
        if (window.App.Ui) window.App.Ui.showToast(`ファイルが大きすぎます（${(file.size / 1024 / 1024).toFixed(1)}MB・${this.MAX_MB}MBまで）`);
        return true;
    },
    failText: function (err) {
        const c = String((err && (err.code || err.message)) || '');
        if (/PERMISSION|permission/.test(c)) return '追加できない設定（ログインを確認）';
        if (/too large|max|size/i.test(c)) return `大きすぎる（${this.MAX_MB}MBまで）`;
        return c || '原因不明';
    },
    // 前の呼び方（▶ ボタン）— App.Sound.preview に任せる
    toggle: function (url, btnEl) { if (window.App.Sound) window.App.Sound.preview(url, btnEl); },

    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); },
    ic: function (n, s) { return window.App.Icons ? window.App.Icons.svg(n, s || 16) : ''; },

    // 上げた音をいつも読んでおく（サウンド編集・デザインのシートがすぐ開けるように）
    preload: function () {
        if (!window.db) return;
        window.db.ref('sound_library').on('value', snap => {
            const val = snap.val() || {};
            const pool = [];
            const seen = new Set();
            Object.keys(val).forEach(cat => {
                if (cat === 'standard') return;
                const items = val[cat] || {};
                Object.keys(items).forEach(id => {
                    const it = items[id];
                    if (!it || !it.data || seen.has(it.data)) return;
                    seen.add(it.data);
                    pool.push({ id, cat, name: it.name || '無題', data: it.data, at: it.at || 0 });
                });
            });
            // 新しい物を上に
            pool.sort((a, b) => (b.at || 0) - (a.at || 0));
            if (window.App.Sound) window.App.Sound.pool = pool;
            this.refresh();
        });
        document.addEventListener('qc-sound-std', () => this.refresh());
    },
    refresh: function () {
        const view = document.getElementById('sound-library-view');
        if (view && !view.classList.contains('hidden')) this.render();
        document.dispatchEvent(new CustomEvent('qc-sound-pool'));
    },

    init: function () {
        this.render();
    },

    // ---- 場面の行（デザインのサウンド）----
    whereHtml: function (where) {
        return `<span class="snd-where">${where.includes('m') ? `<span role="img" aria-label="モニター">${this.ic('monitor', 15)}</span>` : ''}${where.includes('p') ? `<span role="img" aria-label="解答者のスマホ">${this.ic('phone', 15)}</span>` : ''}</span>`;
    },
    // このセットの音（design を渡す）。mode は前の呼び方の名残（'set' だけ）
    rowsHtml: function (mode, design) {
        const S = window.App.Sound;
        let group = '';
        return S.SCENES.map(sc => {
            let head = '';
            if (sc.group !== group) { group = sc.group; head = `<div class="snd-group">${group}</div>`; }
            const r = S.resolve(design, sc.key);
            const none = S.kind(r.v) === 'none';
            const set = S.changed(design, sc.key);
            const name = S.nameOf(r.v);
            return `${head}<div class="snd-row">
                <button type="button" class="snd-row-main" data-scene="${sc.key}">
                    <span class="snd-scene">${sc.label}</span>
                    <span class="snd-name${set ? ' is-set' : ''}${none ? ' is-none' : ''}">${none ? `${this.ic('mute', 15)}なし` : `<span class="snd-name-t">${this.esc(name)}</span>`}</span>
                    ${this.whereHtml(sc.where)}
                </button>
                ${none ? '<span class="snd-play-gap"></span>' : `<button type="button" class="snd-play" data-play="${sc.key}" aria-label="${this.esc(name)}を聞く">${this.ic('play', 14)}</button>`}
            </div>`;
        }).join('');
    },
    // 行を押した時・▶ を押した時
    wireRows: function (box, mode, design, onChange) {
        const S = window.App.Sound;
        box.querySelectorAll('[data-play]').forEach(btn => {
            btn.onclick = () => {
                S.preview(S.resolve(design, btn.dataset.play).v, btn);
            };
        });
        box.querySelectorAll('[data-scene]').forEach(btn => {
            btn.onclick = () => this.openSheet(btn.dataset.scene, mode, design, onChange);
        });
    },

    // サウンド編集 — 追加した音の一覧だけ（場面の音はセットのデザインで）
    render: function () {
        const box = document.getElementById('sound-library-body');
        if (!box || !window.App.Sound) return;
        const pool = window.App.Sound.pool;
        box.innerHTML = `<div class="snd-list">${pool.length ? `<div class="snd-group">追加した音 ${pool.length}</div>` : ''}${pool.map((it, i) => `<div class="snd-row">
                <span class="snd-pool-name">${this.esc(it.name)}</span>
                <button type="button" class="snd-more" data-more="${i}" aria-label="${this.esc(it.name)}の名前を変える・消す">${this.ic('dots', 16)}</button>
                <button type="button" class="snd-play" data-pool-play="${i}" aria-label="${this.esc(it.name)}を聞く">${this.ic('play', 14)}</button>
            </div>`).join('')}${this.addHtml()}</div>`;
        box.querySelectorAll('[data-pool-play]').forEach(b => { b.onclick = () => window.App.Sound.preview(pool[+b.dataset.poolPlay].data, b); });
        box.querySelectorAll('[data-more]').forEach(b => { b.onclick = () => this.itemMenu(pool[+b.dataset.more]); });
        this.wireAdd(box, null);
    },

    // ---- 足す ----
    // label の中にファイル選択を入れて、押すとブラウザが直接ファイル選択を開く
    //   （見えない input をスクリプトで押す方式は、ブラウザによって開かないことがあった）
    addHtml: function () {
        return `<label class="snd-add">${this.ic('plus', 16)}<span>ファイルから足す</span><input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg" class="snd-add-in"></label>`;
    },
    // onAdded(data) … 足した音をそのまま選ぶ時（シートから足した時）
    wireAdd: function (box, onAdded) {
        const inp = box.querySelector('.snd-add-in');
        if (!inp) return;
        inp.onchange = (e) => {
            const file = e.target.files[0];
            inp.value = '';
            if (!file || this.tooBig(file)) return;
            const reader = new FileReader();
            reader.onload = async (ev) => {
                const data = ev.target.result;
                const def = (file.name || '無題').replace(/\.[^.]+$/, '');
                const name = await window.App.Dialog.prompt('名前', def, { ok: '追加' });
                if (name === null) return;
                const ok = await this.add((String(name).trim() || def), data);
                if (ok && onAdded) onAdded(data);
            };
            reader.onerror = () => window.App.Ui && window.App.Ui.showToast('ファイルを読み込めませんでした');
            reader.readAsDataURL(file);
        };
    },
    add: function (name, data) {
        if (!window.db) return Promise.resolve(false);
        if (window.App.Ui) window.App.Ui.showToast('追加中...');
        // 通信が止まって返ってこない時も分かるように
        const slow = setTimeout(() => window.App.Ui && window.App.Ui.showToast('保存に時間がかかっています（通信状況を確認）'), 15000);
        return window.db.ref('sound_library/shelf').push().set({ name, data, at: Date.now() }).then(() => {
            clearTimeout(slow);
            if (window.App.Ui) window.App.Ui.showToast('追加しました');
            return true;
        }).catch((err) => {
            clearTimeout(slow);
            console.error('sound upload failed', err);
            if (window.App.Ui) window.App.Ui.showToast(`追加に失敗しました（${this.failText(err)}）`);
            return false;
        });
    },
    // 上げた音の … （名前を変える・消す）
    itemMenu: async function (it) {
        if (!it) return;
        const D = window.App.Dialog;
        const pick = await D.choose(it.name, [
            { label: '名前を変える', value: 'rename', kind: 'plain' },
            { label: '消す', value: 'remove', kind: 'danger' },
            { label: 'やめる', value: null, kind: 'cancel' },
        ]);
        if (pick === 'rename') {
            const name = await D.prompt('名前', it.name);
            if (name === null || !String(name).trim()) return;
            window.db.ref(`sound_library/${it.cat}/${it.id}/name`).set(String(name).trim());
        } else if (pick === 'remove') {
            if (!(await D.confirm('この音を一覧から消す', { ok: '消す', danger: true, title: it.name }))) return;
            window.db.ref(`sound_library/${it.cat}/${it.id}`).remove();
        }
    },

    // ---- 選ぶシート ---- design のこの場面を変え、onChange を呼ぶ（mode は前の呼び方の名残）
    openSheet: function (key, mode, design, onChange) {
        const S = window.App.Sound;
        const sc = S.scene(key);
        if (!sc) return;
        document.getElementById('snd-sheet')?.remove();
        // 今鳴る値（選んでいない時は最初からある音。残りわずか・時間切れは、前のスイッチがオフなら「なし」）
        const cur = S.resolve(design, key).v;
        const opts = [];
        let html = '';
        // 追加した音の名前を変える・消すはサウンド編集だけ（ここは選ぶ・聞くだけ 2026-12-29 持ち主）
        const opt = (v, name) => {
            const i = opts.push({ v }) - 1;
            const on = v === cur;
            const silent = v === '@none';
            return `<div class="snd-opt${on ? ' on' : ''}">
                <button type="button" class="snd-opt-main" data-pick="${i}" aria-pressed="${on}">
                    <span class="snd-check">${on ? this.ic('check', 16) : ''}</span>
                    <span class="snd-opt-name">${v === '@none' ? this.ic('mute', 15) : ''}<span class="snd-name-t">${this.esc(name)}</span></span>
                </button>
                ${silent ? '<span class="snd-play-gap"></span>' : `<button type="button" class="snd-play" data-try="${i}" aria-label="${this.esc(name)}を聞く">${this.ic('play', 14)}</button>`}
            </div>`;
        };
        if (!sc.bgm) html += `<div class="snd-group">最初からある音</div>` + S.BUILTINS.map(([b, n]) => opt('@b:' + b, n)).join('');
        if (S.pool.length) html += `<div class="snd-group">追加した音</div>` + S.pool.map(it => opt(it.data, it.name)).join('');
        html += `<div class="snd-group-gap"></div>` + opt('@none', 'なし');

        const ov = document.createElement('div');
        ov.id = 'snd-sheet';
        ov.className = 'snd-ov';
        ov.innerHTML = `<div class="snd-sheet" role="dialog" aria-modal="true" aria-label="${sc.label}">
            <div class="snd-grab" aria-hidden="true"></div>
            <div class="snd-sheet-head"><span class="snd-sheet-title">${sc.label}</span>${this.whereHtml(sc.where)}<button type="button" class="snd-close">閉じる</button></div>
            <div class="snd-sheet-body">${html}</div>
            ${this.addHtml()}
        </div>`;
        document.body.appendChild(ov);
        // スマホでセットの設定のシートの上に出す時は、同じ高さから重ねる（つまみが2本並ばないように 2026-12-29 持ち主）
        const under = window.App.Device && window.App.Device.isPhone() && document.querySelector('#cm-sheet:not(.hidden) .cm-sheet-panel');
        if (under) {
            const top = under.getBoundingClientRect().top;
            const sheetEl = ov.querySelector('.snd-sheet');
            if (top > 0) { sheetEl.style.height = `${window.innerHeight - top}px`; sheetEl.style.maxHeight = 'none'; }
        }
        const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
        document.addEventListener('keydown', onKey, true);
        ov.onclick = (e) => { if (e.target === ov) close(); };
        ov.querySelector('.snd-close').onclick = close;
        const choose = (v) => {
            close();
            S.own(design); // 前のセットは、選ぶ前に前の標準の音を写す（ほかの場面の音を変えない）
            design[key] = v;
            // 残りわずか・時間切れ: 音を選んだら鳴らす（前の「秒読み音」スイッチ）
            if (sc.timer && v !== '@none') design.timerTickSound = true;
            if (onChange) onChange();
        };
        ov.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => choose(opts[+b.dataset.pick].v); });
        ov.querySelectorAll('[data-try]').forEach(b => {
            b.onclick = () => {
                S.preview(opts[+b.dataset.try].v, b);
            };
        });
        this.wireAdd(ov, (data) => choose(data));
    },
};

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('menu-btn-sound-library')?.addEventListener('click', () => {
        window.App.Ui.showView('sound-library-view');
        window.App.SoundLibrary.init();
    });
});

// ログインが済んでから読む（データベースの決まりで、ログインしている人だけ読めるため）
((window.App.Auth && window.App.Auth.signedIn) ? window.App.Auth.signedIn() : Promise.resolve()).then(() => App.SoundLibrary.preload());
