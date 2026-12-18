/* =========================================================
 * host_sound_library.js (v1: Shared Sound Library)
 * =======================================================*/

// サウンドライブラリ — ホストメニューの「サウンド編集」から各カテゴリ
// （シンキングBGM/問題番号音/ボタン音/正解音/不正解音）に複数の音源をアップロード
// して名前を付けておき、問題作成側（host_design.js の _openSoundModal）
// はここに登録済みの音源から選ぶだけになる。app_defaults/sounds（アプリ
// 全体のデフォルト4つ）とは別の、選べる「候補の集まり」という位置づけ。
window.App.SoundLibrary = {
    _keys: ['bgmThinking', 'seQNum', 'seResult', 'seButton', 'seCorrect', 'seWrong'],
    _labels: {
        bgmThinking: '出題中BGM',
        seQNum: '問題番号音',
        seResult: '結果発表音',
        seButton: 'ボタン音',
        seCorrect: '正解音',
        seWrong: '不正解音',
    },
    _cache: { bgmThinking: [], seQNum: [], seResult: [], seButton: [], seCorrect: [], seWrong: [] },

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

    // 確認再生（▶ボタン）は常にこの1本の <audio> だけを使い回す —
    // 別々に `new Audio().play()` していると連打した分だけ同時に鳴って
    // 重なる。それに加えて、同じボタンをもう一度押したら「再生の次は
    // 一時停止」になるトグル動作にする — 再生中の▶を押し直すと必ず
    // 停止してから頭出しして再生し直していたのが「重なって聞こえる」と
    // 感じられていたため。サウンド編集画面／問題作成側のピッカー、
    // 両方の▶ボタンから使う。
    _previewAudioEl: null,
    _previewBtnEl: null,
    toggle: function (url, btnEl) {
        if (!url) return;
        if (!this._previewAudioEl) {
            this._previewAudioEl = new Audio();
            this._previewAudioEl.addEventListener('ended', () => this._resetPreviewBtn());
        }
        const el = this._previewAudioEl;

        // Same button, currently playing → pause (don't restart it).
        if (this._previewBtnEl === btnEl && !el.paused) {
            el.pause();
            this._resetPreviewBtn();
            return;
        }

        // A different sound (or replaying one that already stopped) —
        // clear whichever button was showing ⏸ before, then play this one.
        this._resetPreviewBtn();
        el.pause();
        el.currentTime = 0;
        el.src = url;
        el.play().catch(() => { /* noop — e.g. blocked before a user gesture */ });
        this._previewBtnEl = btnEl;
        this._setBtnPlaying(btnEl, true);
    },
    _resetPreviewBtn: function () {
        if (this._previewBtnEl) this._setBtnPlaying(this._previewBtnEl, false);
        this._previewBtnEl = null;
    },
    _setBtnPlaying: function (btnEl, playing) {
        if (btnEl && btnEl.isConnected) btnEl.textContent = playing ? '■' : '▶';
    },

    // ライブラリを常時リアルタイム購読 — サウンド編集画面を開いていれば
    // 追加/削除が即座に反映され、問題作成側の _openSoundModal もモーダル
    // を開いた時点の最新キャッシュを読むだけで済む（都度フェッチ不要）。
    preload: function () {
        if (!window.db) return;
        window.db.ref('sound_library').on('value', snap => {
            const val = snap.val() || {};
            this._keys.forEach(key => {
                const cat = val[key] || {};
                this._cache[key] = Object.keys(cat).map(id => ({
                    id,
                    name: (cat[id] && cat[id].name) || '(無題)',
                    data: (cat[id] && cat[id].data) || '',
                }));
            });
            const view = document.getElementById('sound-library-view');
            if (view && !view.classList.contains('hidden')) this.render();
        });
    },

    init: function () {
        this.render();
    },

    render: function () {
        const container = document.getElementById('sound-library-body');
        if (!container) return;
        container.innerHTML = this._keys.map(key => this._categoryHtml(key)).join('');
        this._wireBody(container);
    },

    _categoryHtml: function (key) {
        const items = this._cache[key] || [];
        return `
            <div style="margin-bottom:18px; background:#111; border:1px solid #333; border-radius:12px; padding:14px;">
                <h4 style="margin:0 0 10px; color:#fff; font-size:0.95rem;">${this._labels[key]}</h4>
                <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">
                    ${items.length ? items.map(it => `
                        <div style="display:flex; align-items:center; gap:8px; background:#1b1b20; border:1px solid #3a3a42; border-radius:8px; padding:8px 10px;">
                            <button type="button" data-key="${key}" data-play="${it.id}" title="再生して確認" style="flex:0 0 auto; background:none; border:none; color:#c9a24a; cursor:pointer; font-size:1rem;">▶</button>
                            <span style="flex:1; min-width:0; color:#fff; font-size:0.85rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${it.name}</span>
                            <button type="button" data-key="${key}" data-delete="${it.id}" style="flex:0 0 auto; background:none; border:none; color:#ff6666; cursor:pointer; font-size:0.78rem;">削除</button>
                        </div>
                    `).join('') : '<p style="color:#666; font-size:0.8rem; margin:0;">まだ音源がありません</p>'}
                </div>
                <div style="display:flex; gap:6px;">
                    <input type="text" data-name-input="${key}" placeholder="名前（例：正解音A）" style="
                        flex:1; min-width:0; padding:8px; background:#0c0c0f; border:1px solid #3a3a42;
                        border-radius:8px; color:#fff; font-size:0.85rem; box-sizing:border-box;
                    ">
                    <!-- label の中にファイル選択を入れて、押すとブラウザが直接ファイル選択を
                         開く（見えない input をスクリプトで押す方式は、ブラウザによって
                         開かないことがあった） -->
                    <label style="
                        flex:0 0 auto; position:relative; overflow:hidden; padding:8px 14px; background:rgba(201, 162, 74,0.08); border:1px dashed rgba(201, 162, 74,0.4);
                        border-radius:8px; color:#c9a24a; cursor:pointer; font-size:0.85rem; white-space:nowrap;
                    ">＋ 追加
                        <input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac,.ogg" data-file-input="${key}" style="position:absolute; inset:0; opacity:0; cursor:pointer; width:100%; height:100%;">
                    </label>
                </div>
            </div>
        `;
    },

    _wireBody: function (container) {
        container.querySelectorAll('[data-file-input]').forEach(inp => {
            inp.onchange = (e) => {
                const key = inp.dataset.fileInput;
                const file = e.target.files[0];
                if (!file) return;
                if (this.tooBig(file)) { inp.value = ''; return; }
                const nameInput = container.querySelector(`[data-name-input="${key}"]`);
                const name = (nameInput && nameInput.value.trim()) || (file.name || '無題').replace(/\.[^.]+$/, '');
                if (window.App.Ui) window.App.Ui.showToast(`読み込み中...（${file.name}）`);
                const reader = new FileReader();
                reader.onload = (ev) => {
                    this._addSound(key, name, ev.target.result);
                    if (nameInput) nameInput.value = '';
                    inp.value = '';
                };
                reader.onerror = () => {
                    if (window.App.Ui) window.App.Ui.showToast('ファイルを読み込めませんでした');
                    inp.value = '';
                };
                reader.readAsDataURL(file);
            };
        });
        container.querySelectorAll('[data-play]').forEach(btn => {
            btn.onclick = () => {
                const key = btn.dataset.key;
                const item = (this._cache[key] || []).find(it => it.id === btn.dataset.play);
                if (item) this.toggle(item.data, btn);
            };
        });
        container.querySelectorAll('[data-delete]').forEach(btn => {
            btn.onclick = async () => {
                if (!(await window.App.Dialog.confirm('この音源を削除しますか？\n（この音源を使っている問題では、以後「未設定」扱いになります）', { ok: '削除する', danger: true }))) return;
                const key = btn.dataset.key;
                window.db.ref(`sound_library/${key}/${btn.dataset.delete}`).remove();
            };
        });
    },

    _addSound: function (key, name, data) {
        if (!window.db) return;
        if (window.App.Ui) window.App.Ui.showToast('追加中...');
        const ref = window.db.ref(`sound_library/${key}`).push();
        // 通信が止まって返ってこない時も分かるように
        const slow = setTimeout(() => {
            if (window.App.Ui) window.App.Ui.showToast('保存に時間がかかっています（通信状況を確認してください）');
        }, 15000);
        ref.set({ name, data }).then(() => {
            clearTimeout(slow);
            if (window.App.Ui) window.App.Ui.showToast('追加しました');
        }).catch((err) => {
            clearTimeout(slow);
            console.error('sound upload failed', err);
            if (window.App.Ui) window.App.Ui.showToast(`追加に失敗しました（${this.failText(err)}）`);
        });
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
