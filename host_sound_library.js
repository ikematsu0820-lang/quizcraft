/* =========================================================
 * host_sound_library.js (v2: 場面の並び — 2026-12-22)
 *
 *   サウンド編集（メニュー）… アプリ全体の「標準の音」を場面ごとに決める所。
 *     タブ「場面」: 本番で鳴る順の場面の行（今の音・鳴る所・▶）。行を押すと選ぶシート
 *     タブ「追加した音」: 上げた音の一覧（名前を変える・消す・足す）
 *   デザインのサウンド（host_design.js）も同じ行とシートを使い、そのセットだけ変える。
 *   場面の表・鳴らし方・標準の読み込みは sound_scenes.js（App.Sound）。
 *
 *   データ
 *     sound_library/standard/<場面>  … { v, name }（v の形は sound_scenes.js の先頭）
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

    _tab: 'scenes',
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
        this._tab = 'scenes';
        this.render();
    },

    // ---- 行（サウンド編集とデザインで同じ形）----
    whereHtml: function (where) {
        return `<span class="snd-where">${where.includes('m') ? `<span role="img" aria-label="モニター">${this.ic('monitor', 15)}</span>` : ''}${where.includes('p') ? `<span role="img" aria-label="解答者のスマホ">${this.ic('phone', 15)}</span>` : ''}</span>`;
    },
    // mode 'std' … 標準を決める（サウンド編集）／'set' … このセットの音（design を渡す）
    rowsHtml: function (mode, design) {
        const S = window.App.Sound;
        let group = '';
        return S.SCENES.map(sc => {
            let head = '';
            if (sc.group !== group) { group = sc.group; head = `<div class="snd-group">${group}</div>`; }
            const r = mode === 'set' ? S.resolve(design, sc.key) : { v: S.stdValue(sc.key), from: 'std' };
            const none = S.kind(r.v) === 'none';
            const set = mode === 'set' && r.from === 'set';
            const name = S.nameOf(r.v);
            return `${head}<div class="snd-row">
                <button type="button" class="snd-row-main" data-scene="${sc.key}">
                    <span class="snd-scene">${sc.label}</span>
                    <span class="snd-name${set ? ' is-set' : ''}${none ? ' is-none' : ''}">${none ? `${this.ic('mute', 15)}なし` : this.esc(name)}</span>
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
                const key = btn.dataset.play;
                const v = mode === 'set' ? S.resolve(design, key).v : S.stdValue(key);
                S.preview(v, btn);
            };
        });
        box.querySelectorAll('[data-scene]').forEach(btn => {
            btn.onclick = () => this.openSheet(btn.dataset.scene, mode, design, onChange);
        });
    },

    render: function () {
        const box = document.getElementById('sound-library-body');
        if (!box || !window.App.Sound) return;
        const pool = window.App.Sound.pool;
        const tab = (k, t, n) => `<button type="button" class="snd-tab${this._tab === k ? ' on' : ''}" data-tab="${k}">${t}${n ? `<span class="snd-tab-n">${n}</span>` : ''}</button>`;
        const body = this._tab === 'pool'
            ? `<div class="snd-list">${pool.map((it, i) => `<div class="snd-row">
                    <span class="snd-pool-name">${this.esc(it.name)}</span>
                    <button type="button" class="snd-more" data-more="${i}" aria-label="${this.esc(it.name)}の名前を変える・消す">${this.ic('dots', 16)}</button>
                    <button type="button" class="snd-play" data-pool-play="${i}" aria-label="${this.esc(it.name)}を聞く">${this.ic('play', 14)}</button>
                </div>`).join('')}${this.addHtml()}</div>`
            : `<div class="snd-list">${this.rowsHtml('std')}</div>`;
        box.innerHTML = `<div class="snd-tabs">${tab('scenes', '場面')}${tab('pool', '追加した音', pool.length)}</div>${body}`;
        box.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => { this._tab = b.dataset.tab; this.render(); }; });
        if (this._tab === 'pool') {
            box.querySelectorAll('[data-pool-play]').forEach(b => { b.onclick = () => window.App.Sound.preview(pool[+b.dataset.poolPlay].data, b); });
            box.querySelectorAll('[data-more]').forEach(b => { b.onclick = () => this.itemMenu(pool[+b.dataset.more]); });
            this.wireAdd(box, null);
        } else {
            this.wireRows(box, 'std');
        }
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
            // 標準に使っていれば、そちらの名前も
            const S = window.App.Sound;
            Object.keys(S.std).forEach(k => { if (S.std[k].v === it.data) window.db.ref(`sound_library/standard/${k}/name`).set(String(name).trim()); });
        } else if (pick === 'remove') {
            if (!(await D.confirm('この音を一覧から消す', { ok: '消す', danger: true, title: it.name }))) return;
            window.db.ref(`sound_library/${it.cat}/${it.id}`).remove();
        }
    },

    // ---- 選ぶシート ----
    //   mode 'std' … 標準を変える（サウンド編集）／'set' … design のこの場面を変え、onChange を呼ぶ
    openSheet: function (key, mode, design, onChange) {
        const S = window.App.Sound;
        const sc = S.scene(key);
        if (!sc) return;
        document.getElementById('snd-sheet')?.remove();
        // 今選んでいる値（セットの残りわずか・時間切れは、前のスイッチがオフなら「なし」）
        const cur = mode !== 'set' ? S.stdValue(key)
            : (S.norm(design[key]) || (sc.timer && !design.timerTickSound ? '@none' : ''));
        const opts = [];
        let html = '';
        const opt = (v, name, more) => {
            const i = opts.push({ v, more }) - 1;
            const on = v === cur;
            const silent = v === '@none' || (v === '' && S.kind(S.stdValue(key)) === 'none');
            return `<div class="snd-opt${on ? ' on' : ''}">
                <button type="button" class="snd-opt-main" data-pick="${i}" aria-pressed="${on}">
                    <span class="snd-check">${on ? this.ic('check', 16) : ''}</span>
                    <span class="snd-opt-name">${v === '@none' ? this.ic('mute', 15) : ''}${this.esc(name)}</span>
                </button>
                ${more ? `<button type="button" class="snd-more" data-more="${i}" aria-label="${this.esc(name)}の名前を変える・消す">${this.ic('dots', 16)}</button>` : ''}
                ${silent ? '<span class="snd-play-gap"></span>' : `<button type="button" class="snd-play" data-try="${i}" aria-label="${this.esc(name)}を聞く">${this.ic('play', 14)}</button>`}
            </div>`;
        };
        if (mode === 'set') html += opt('', `標準（${S.nameOf(S.stdValue(key))}）`);
        if (!sc.bgm) html += `<div class="snd-group">最初からある音</div>` + S.BUILTINS.map(([b, n]) => opt('@b:' + b, n)).join('');
        if (S.pool.length) html += `<div class="snd-group">追加した音</div>` + S.pool.map(it => opt(it.data, it.name, it)).join('');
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
        const close = () => { ov.remove(); document.removeEventListener('keydown', onKey, true); };
        const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
        document.addEventListener('keydown', onKey, true);
        ov.onclick = (e) => { if (e.target === ov) close(); };
        ov.querySelector('.snd-close').onclick = close;
        const choose = (v) => {
            close();
            if (mode === 'set') {
                design[key] = v;
                // 残りわずか・時間切れ: 音を選んだら鳴らす（前の「秒読み音」スイッチ）
                if (sc.timer && v !== '@none') design.timerTickSound = true;
                if (onChange) onChange();
            } else {
                window.db.ref(`sound_library/standard/${key}`).set({ v, name: v.startsWith('data:') ? S.nameOf(v) : '' })
                    .catch(err => window.App.Ui && window.App.Ui.showToast(`変えられませんでした（${this.failText(err)}）`));
            }
        };
        ov.querySelectorAll('[data-pick]').forEach(b => { b.onclick = () => choose(opts[+b.dataset.pick].v); });
        ov.querySelectorAll('[data-try]').forEach(b => {
            b.onclick = () => {
                const v = opts[+b.dataset.try].v;
                S.preview(v === '' ? S.stdValue(key) : v, b);
            };
        });
        ov.querySelectorAll('[data-more]').forEach(b => { b.onclick = () => { close(); this.itemMenu(opts[+b.dataset.more].more); }; });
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
