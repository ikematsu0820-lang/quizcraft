/* =========================================================
 * host_prog_config.js (V3: Ultra-Robust Rendering)
 * =======================================================*/

window.App = window.App || {};
window.App.ProgConfig = {
    localItemsCache: {},

    init: function () {
        console.log("ProgConfig: Init starting...");
        window.App.Ui.showView(window.App.Ui.views.progConfig);

        // Hide fixed add button permanently
        const fixedBtn = document.getElementById('prog-add-set-btn');
        if (fixedBtn) fixedBtn.style.display = 'none';

        // Hide the set select dropdown as per request (replaced by modal)
        const setSelect = document.getElementById('prog-set-select');
        if (setSelect) setSelect.parentElement.style.display = 'none'; // Hide parent to catch the box styling

        // Ensure playlist array exists
        if (!window.App.Data.periodPlaylist) {
            window.App.Data.periodPlaylist = [];
        }

        this.loadAppliedSetList();
        this.renderPlaylist();
        this.setupEventListeners();
    },

    loadAppliedSetList: function () {
        const select = document.getElementById('prog-set-select');
        // Even if hidden, we populate cache
        const showId = window.App.State.currentShowId;
        // 一覧は一覧用の軽い情報（saved_sets_meta）だけ。中身は入れるセット・番組に入っているセットの分だけ読む（fullSet）
        //   前は開くたびに全部のセットを画像ごと読んでいた（2026-12-24 持ち主）
        window.db.ref(`saved_sets_meta/${showId}`).once('value', snap => {
            if (select) select.innerHTML = '<option value="">-- 追加するセットを選択 --</option>';
            const data = snap.val();
            this.localItemsCache = {};

            if (data) {
                Object.keys(data).forEach(k => {
                    const item = { ...data[k], key: k };
                    this.localItemsCache[k] = item;
                    const qn = Number(item.qCount) || 0;
                    if (select && qn) { // 0問のセットは番組に入れられないので出さない
                        const opt = document.createElement('option');
                        opt.value = k;
                        opt.textContent = `${item.title}（${qn}問）`;
                        select.appendChild(opt);
                    }
                });
            }
            this.renderPlaylist();
            // 番組に入っているセットの最新（「更新」の印・同期に使う）
            const keys = new Set();
            (window.App.Data.periodPlaylist || []).forEach(it => {
                if (it && it.sourceKey) keys.add(it.sourceKey);
                ((it && it.options) || []).forEach(o => { if (o && o.set && o.set.sourceKey) keys.add(o.set.sourceKey); });
            });
            if (keys.size) Promise.all([...keys].map(k => this.fullSet(k).catch(() => null))).then(() => this.renderPlaylist());
        });
    },

    // セット1つの中身（問題・画像）を読んで localItemsCache に足す
    fullSet: function (key) {
        const c = this.localItemsCache[key];
        if (c && Array.isArray(c.questions)) return Promise.resolve(c);
        const showId = window.App.State.currentShowId;
        return window.db.ref(`saved_sets/${showId}/${key}`).once('value').then(snap => {
            const full = snap.val();
            if (!full) return null;
            const item = { ...full, key };
            if (!Array.isArray(item.questions)) item.questions = item.questions ? Object.values(item.questions) : [];
            this.localItemsCache[key] = item;
            return item;
        });
    },

    setupEventListeners: function () {
        // Reset and bind to avoid duplicates
        const map = {
            'prog-add-set-btn': () => this.openAddMenu(), // Reverted to menu
            'prog-save-program-btn': () => this.saveProgram(),
            'prog-go-studio-btn': () => this.goToStudio(),
            'prog-open-load-modal-btn': () => this.openLoadModal(),
            'prog-load-exec-btn': () => this.loadSelectedProgram(),
            'prog-load-close-btn': () => document.getElementById('prog-load-modal').classList.add('hidden')
        };

        Object.keys(map).forEach(id => {
            const el = document.getElementById(id);
            if (el) el.onclick = map[id];
        });

        // Drag and Drop delegation
        const list = document.getElementById('prog-playlist-preview');
        if (list) {
            list.addEventListener('dragstart', this.handleDragStart.bind(this));
            list.addEventListener('dragover', this.handleDragOver.bind(this));
            list.addEventListener('drop', this.handleDrop.bind(this));
            list.addEventListener('dragenter', this.handleDragEnter.bind(this));
            list.addEventListener('dragleave', this.handleDragLeave.bind(this));
        }
    },

    // --- Drag and Drop Handlers ---
    handleDragStart: function (e) {
        const card = e.target.closest('.timeline-card');
        if (!card || typeof card.dataset.index === 'undefined') return;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', card.dataset.index);
        card.classList.add('dragging');
    },

    handleDragOver: function (e) {
        if (e.preventDefault) e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        return false;
    },

    handleDragEnter: function (e) {
        const card = e.target.closest('.timeline-card');
        if (card) card.classList.add('drag-over');
    },

    handleDragLeave: function (e) {
        const card = e.target.closest('.timeline-card');
        if (card) card.classList.remove('drag-over');
    },

    handleDrop: function (e) {
        if (e.stopPropagation) e.stopPropagation();

        const sourceIndex = parseInt(e.dataTransfer.getData('text/plain'));
        const targetCard = e.target.closest('.timeline-card');

        if (targetCard && typeof targetCard.dataset.index !== 'undefined') {
            const targetIndex = parseInt(targetCard.dataset.index);
            if (sourceIndex !== targetIndex) {
                this.move(sourceIndex, targetIndex - sourceIndex); // move uses relative offset? No, move uses direction.
                // Wait, move(index, direction) swaps with adjacent. We need generic move.
                this.reorderPlaylist(sourceIndex, targetIndex);
            }
            targetCard.classList.remove('drag-over');
        }
        return false;
    },

    reorderPlaylist: function (fromIndex, toIndex) {
        const list = window.App.Data.periodPlaylist;
        if (fromIndex < 0 || fromIndex >= list.length || toIndex < 0 || toIndex >= list.length) return;

        const item = list.splice(fromIndex, 1)[0];
        list.splice(toIndex, 0, item);
        this.renderPlaylist();
    },

    // --- Container / Playlist Logic ---

    openAddMenu: function () {
        // Bottom sheet for choosing Single or Container
        if (document.getElementById('prog-add-menu-modal')) {
            document.getElementById('prog-add-menu-modal').remove();
        }

        const modalHtml = `
            <div id="prog-add-menu-modal" style="position:fixed; top:0; left:0; right:0; bottom:0; z-index:9999; display:flex; flex-direction:column; justify-content:flex-end;">
                <div class="modal-bg" style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6);" onclick="document.getElementById('prog-add-menu-modal').remove()"></div>
                <div class="modal-content" style="position:relative; background:#1a1a1a; padding:20px; border-radius:16px 16px 0 0; box-shadow:0 -5px 20px rgba(0,0,0,0.5); animation:slideUp 0.3s ease-out;">
                    <h3 style="margin:0 0 15px 0; font-size:1.1em; color:#fff; text-align:center;">構成要素を追加</h3>
                    
                    <button class="btn-block btn-primary" onclick="window.App.ProgConfig.openSetSelector(); document.getElementById('prog-add-menu-modal').remove()" style="margin-bottom:10px; padding:15px; font-weight:bold; font-size:1.1em; text-align:center;">
                        シングル
                    </button>

                    <button class="btn-block btn-info" onclick="window.App.ProgConfig.addContainer(); document.getElementById('prog-add-menu-modal').remove()" style="margin-bottom:20px; padding:15px; font-weight:bold; font-size:1.1em; text-align:center;">
                        マルチ
                    </button>

                    <button onclick="document.getElementById('prog-add-menu-modal').remove()" class="btn-dark btn-block" style="padding:12px;">キャンセル</button>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        this._syncElimUnit();
    },

    // 足切りの方式に合わせて、数の入力欄と単位（人／%／点）を切り替える
    _syncElimUnit: function () {
        const sel = document.getElementById('prog-elim-mode');
        const wrap = document.getElementById('prog-elim-count-wrap');
        const unit = document.getElementById('prog-elim-unit');
        if (!sel || !wrap) return;
        const opt = sel.options[sel.selectedIndex];
        const u = (opt && opt.dataset.unit) || '';
        wrap.style.visibility = sel.value === 'none' ? 'hidden' : 'visible';
        if (unit) unit.textContent = u;
    },

    addContainer: function () {
        const newContainer = {
            type: 'container',
            title: '選択コンテナ',
            options: [],
            progSettings: { showRankingAfter: false, eliminationMode: 'none', eliminationCount: 0 }
        };
        window.App.Data.periodPlaylist.push(newContainer);
        this.renderPlaylist();
        window.App.Ui.showToast("コンテナを追加しました");
    },

    addSetToPlaylist: function (containerIndex = null) {
        // Reuse the existing select for simplicity
        const select = document.getElementById('prog-set-select');
        const key = select.value;
        if (!key) {
            window.App.Dialog.alert("セットを選ぶ");
            return;
        }

        this.addSetToPlaylistByKey(key, containerIndex);
    },

    addSetToPlaylistByKey: function (key, containerIndex = null) {
        if (!this.localItemsCache[key]) return;
        if (!Array.isArray(this.localItemsCache[key].questions)) {
            this.fullSet(key).then(full => { if (full) this.addSetToPlaylistByKey(key, containerIndex); }).catch(() => { });
            return;
        }

        const setItem = this.localItemsCache[key];
        const newEntry = {
            type: 'single', // Explicit type
            sourceKey: key,
            snapshotAt: Date.now(),
            title: setItem.title || "Untitled Stage",
            questions: JSON.parse(JSON.stringify(setItem.questions || [])),
            images: setItem.images ? JSON.parse(JSON.stringify(setItem.images)) : null,
            config: JSON.parse(JSON.stringify(setItem.config || { mode: 'normal', gameType: 'score' })),
            progSettings: {
                showRankingAfter: false,
                eliminationMode: 'none',
                eliminationCount: 0
            }
        };

        if (containerIndex !== null) {
            // Add to container as an option
            const parent = window.App.Data.periodPlaylist[containerIndex];
            if (parent && parent.type === 'container') {
                if (!parent.options) parent.options = [];
                const defaultLabel = `${parent.options.length + 1}番`;
                parent.options.push({ label: defaultLabel, set: newEntry });
                window.App.Ui.showToast(`コンテナに「${newEntry.title}」を追加しました`);
            }
        } else {
            // Add to root
            window.App.Data.periodPlaylist.push(newEntry);
            window.App.Ui.showToast(`「${newEntry.title}」を追加しました`);
        }

        this.renderPlaylist();
    },

    openSetSelector: function (containerIndex = null) {
        if (document.getElementById('prog-set-selector-modal')) document.getElementById('prog-set-selector-modal').remove();

        const sets = Object.values(this.localItemsCache || {}).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

        const cIdxArg = (containerIndex === null) ? 'null' : containerIndex;

        let listHtml = '';
        sets.forEach(set => {
            const dateStr = set.createdAt ? new Date(set.createdAt).toLocaleDateString('ja-JP') : '';
            const mode = set.config ? set.config.mode : 'normal';
            listHtml += `
                <div onclick="window.App.ProgConfig.addSetToPlaylistByKey('${set.key}', ${cIdxArg}); document.getElementById('prog-set-selector-modal').remove()" style="padding:15px; border-bottom:1px solid #333; cursor:pointer; display:flex; justify-content:space-between; align-items:center;">
                    <div>
                        <div style="font-weight:bold; color:#fff; font-size:1em; margin-bottom:4px;">${set.title}</div>
                        <div style="font-size:0.8em; color:#aaa;">${dateStr} / ${Number(set.qCount) || (set.questions ? set.questions.length : 0)}問 (${mode})</div>
                    </div>
                    <div style="color:#c9a24a; font-weight:bold; border:1px solid #c9a24a; padding:5px 12px; border-radius:20px; font-size:0.8em;">追加</div>
                </div>
            `;
        });

        const modalHtml = `
            <div id="prog-set-selector-modal" style="position:fixed; top:0; left:0; right:0; bottom:0; z-index:10005; display:flex; flex-direction:column; justify-content:flex-end;">
                 <div class="modal-bg" style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.8);" onclick="document.getElementById('prog-set-selector-modal').remove()"></div>
                 <div class="modal-content" style="position:relative; background:#1a1a1a; padding:20px 20px 40px 20px; border-radius:16px 16px 0 0; box-shadow:0 -5px 20px rgba(0,0,0,0.5); height:70%; display:flex; flex-direction:column; animation:slideUp 0.3s ease-out;">
                    <div style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; border-bottom:1px solid #333; padding-bottom:10px;">
                        <h3 style="margin:0; color:#fff; font-size:1.2em;">セットを選択</h3>
                        <button onclick="document.getElementById('prog-set-selector-modal').remove()" style="background:none; border:none; color:#aaa; font-size:2em; line-height:1;">×</button>
                    </div>
                    <div style="overflow-y:auto; flex:1;">
                        ${listHtml}
                    </div>
                 </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    renderPlaylist: function () {
        const preview = document.getElementById('prog-playlist-preview');
        if (!preview) return;

        const playlist = window.App.Data.periodPlaylist || [];
        console.log("ProgConfig: Rendering playlist, count:", playlist.length);

        if (playlist.length === 0) {
            preview.innerHTML = `
                <div style="text-align:center; padding:80px 20px; color:#666; cursor:pointer;" onclick="window.App.ProgConfig.openAddMenu()">
                    
                    <p>0件</p>
                </div>`;
            return;
        }

        let html = '';
        // Removed top button


        playlist.forEach((item, i) => {
            if (item.type === 'container') {
                // Render Container
                const optCount = item.options ? item.options.length : (item.items ? item.items.length : 0);

                html += `
                    <div class="timeline-card prog-card-compact" draggable="true" data-index="${i}">
                        <div class="prog-card-row">
                            <div class="drag-handle" style="display:flex; align-items:center; padding-right:10px; color:#555; cursor:grab; font-size:1.2em;">☰</div>
                            <div style="font-weight:bold; color:#c9a24a; font-size:1.2em; margin-right:12px; width:24px; text-align:center; flex-shrink:0;">${i + 1}</div>
                            <div class="prog-card-info" onclick="window.App.ProgConfig.openContainerDetail(${i})">
                                <div class="prog-card-title"><span style="font-size:0.7em; padding:1px 6px; margin-right:5px; background:rgba(255,170,0,0.2); color:#ffaa00; border-radius:4px; font-weight:bold;">CONTAINER</span>${item.title || '選択コンテナ'}</div>
                                <div class="prog-card-meta">${optCount}択</div>
                                <div style="font-size:0.75em; color:#888; margin-top:4px;">タップして選択肢を確認・編集</div>
                            </div>
                            <div class="prog-card-settings" style="display:flex; flex-direction:column; justify-content:center; align-items:center; width:60px; padding:0 5px;">
                                <button class="btn-mini btn-info" onclick="window.App.ProgConfig.move(${i}, -1)" style="padding:4px 8px; margin-bottom:4px; width:100%;">上へ</button>
                                <button class="btn-mini btn-info" onclick="window.App.ProgConfig.move(${i}, 1)" style="padding:4px 8px; margin-bottom:4px; width:100%;">下へ</button>
                                <button class="btn-mini btn-danger" onclick="window.App.ProgConfig.remove(${i})" style="padding:4px 8px; width:100%;">✕</button>
                            </div>
                        </div>
                    </div>
                `;

            } else {
                // Render Single Set (Existing Logic)
                const qCount = item.questions?.length || 0;
                const mode = item.config?.mode || 'normal';

                let updateBadge = "";
                if (item.sourceKey && this.localItemsCache[item.sourceKey] && Array.isArray(this.localItemsCache[item.sourceKey].questions)) {
                    const latest = this.localItemsCache[item.sourceKey];
                    const hasCountDiff = latest.questions?.length !== item.questions?.length;
                    const latestConfStr = JSON.stringify(latest.config || {});
                    const itemConfStr = JSON.stringify(item.config || {});
                    const hasConfigDiff = latestConfStr !== itemConfStr;

                    if (hasCountDiff || hasConfigDiff) {
                        updateBadge = `<button class="btn-mini btn-warning anim-pulse" onclick="event.stopPropagation(); window.App.ProgConfig.syncWithSource(${i})" style="margin-left:10px; font-size:0.65em; padding:3px 8px; border:1px solid #ffaa00; background:rgba(255,170,0,0.1); border-radius:12px; cursor:pointer;"> Update Info</button>`;
                    }
                }

                let modeLabel = mode;
                if (window.App.Studio && window.App.Studio.translateMode) {
                    modeLabel = window.App.Studio.translateMode(mode);
                }

                const dateStr = (typeof item.createdAt === 'number')
                    ? new Date(item.createdAt).toLocaleDateString('ja-JP')
                    : "";

                html += `
                    <div class="timeline-card prog-card-compact" draggable="true" data-index="${i}">
                        <div class="prog-card-row">
                            <div class="drag-handle" style="display:flex; align-items:center; padding-right:10px; color:#555; cursor:grab; font-size:1.2em;">☰</div>
                            <div style="font-weight:bold; color:#c9a24a; font-size:1.2em; margin-right:12px; width:24px; text-align:center; flex-shrink:0;">${i + 1}</div>
                            <div class="prog-card-info" onclick="window.App.ProgConfig.openSettings(${i})">
                                <div class="prog-card-title"><span class="badge-set" style="font-size:0.7em; padding:1px 6px; margin-right:5px;">SET</span>${item.title || 'Untitled'} ${updateBadge}</div>
                                <div class="prog-card-meta">${dateStr}${dateStr ? ' / ' : ''}${qCount}問 / ${modeLabel}</div>
                                 <div style="font-size:0.75em; color:#888; margin-top:4px;">
                                    <i class="fas fa-cog"></i> 設定を変更するにはタップ
                                </div>
                            </div>
                            <div class="prog-card-settings" style="display:flex; flex-direction:column; justify-content:center; align-items:center; width:60px; padding:0 5px;">
                                <button class="btn-mini btn-info" onclick="window.App.ProgConfig.move(${i}, -1)" style="padding:4px 8px; margin-bottom:4px; width:100%;">上へ</button>
                                <button class="btn-mini btn-info" onclick="window.App.ProgConfig.move(${i}, 1)" style="padding:4px 8px; margin-bottom:4px; width:100%;">下へ</button>
                                <button class="btn-mini btn-danger" onclick="window.App.ProgConfig.remove(${i})" style="padding:4px 8px; width:100%;">✕</button>
                            </div>
                        </div>
                    </div>
                `;
            }
        });

        preview.innerHTML = html;

        // Ensure background is tappable for adding
        preview.style.minHeight = "60vh";
        preview.onclick = (e) => {
            if (e.target === preview) {
                window.App.ProgConfig.openAddMenu();
            }
        };
    },

    openSettings: function (index, childIndex = null) {
        let item = window.App.Data.periodPlaylist[index];

        let title = item.title;
        let settings = item.progSettings;

        // If settings specifically for a child inside a container
        if (childIndex !== null && item.type === 'container' && item.items[childIndex]) {
            item = item.items[childIndex];
            title = item.title;
            settings = item.progSettings;
        }

        if (!settings) settings = { showRankingAfter: false, eliminationMode: 'none', eliminationCount: 0 };

        // Helper to update
        const updateFnStr = (childIndex !== null)
            ? `window.App.ProgConfig.updateToggleInContainer(${index}, ${childIndex}, `
            : `window.App.ProgConfig.updateToggle(${index}, `;


        // Remove existing modal if any
        if (document.getElementById('prog-settings-modal')) {
            document.getElementById('prog-settings-modal').remove();
        }

        const modalHtml = `
            <div id="prog-settings-modal" style="position:fixed; top:0; left:0; right:0; bottom:0; z-index:9999; display:flex; flex-direction:column; justify-content:center; align-items:center;">
                <div class="modal-bg" style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6);" onclick="document.getElementById('prog-settings-modal').remove()"></div>
                <div class="modal-content" style="position:relative; width:90%; max-width:500px; background:#1a1a1a; padding:20px; border-radius:16px; box-shadow:0 5px 25px rgba(0,0,0,0.5); animation:popIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; border-bottom:1px solid #333; padding-bottom:10px;">
                        <h3 style="margin:0; font-size:1.1em; color:#fff;">${title || 'Untitled'}</h3>
                        <button onclick="document.getElementById('prog-settings-modal').remove()" style="background:none; border:none; color:#aaa; font-size:1.5em; cursor:pointer;">×</button>
                    </div>

                    <div style="margin-bottom:20px;">
                        <label style="display:block; font-size:0.85em; color:#aaa; margin-bottom:8px;">足切り（このセットが終わった時）</label>
                        <div style="display:flex; gap:8px;">
                            <select id="prog-elim-mode" onchange="${updateFnStr} 'eliminationMode', this.value); window.App.ProgConfig._syncElimUnit()" style="flex:2; padding:10px; background:#000; border:1px solid #444; color:#fff; border-radius:6px; font-size:1em;">
                                ${(window.App.RuleEngine ? window.App.RuleEngine.ELIMINATION_MODES : [{ value: 'none', label: '足切りなし' }]).map(m => `<option value="${m.value}" data-unit="${m.unit || ''}" ${(settings.eliminationMode || 'none') === m.value ? 'selected' : ''}>${m.value === 'none' ? '足切りなし（全員が次へ）' : m.label}</option>`).join('')}
                            </select>
                            <div id="prog-elim-count-wrap" style="flex:1; display:flex; align-items:center; gap:6px;">
                                <input id="prog-elim-count" type="number" min="1" value="${settings.eliminationCount || ''}" placeholder="数" oninput="${updateFnStr} 'eliminationCount', parseInt(this.value) || 0)" style="width:100%; padding:10px; background:#000; border:1px solid #444; color:#fff; border-radius:6px; font-size:1em; text-align:center; margin:0;">
                                <span id="prog-elim-unit" style="color:#aaa; font-size:0.9em; white-space:nowrap;"></span>
                            </div>
                        </div>
                        <p style="color:#777; font-size:0.75em; margin:8px 0 0; line-height:1.5;">得点の高い順に並べて判定します。同点の扱いは、そのセットのルール（「勝ち方」の詳細設定「同点のとき」）に従います。</p>
                    </div>

                    <div style="margin-bottom:20px;">
                        <label style="display:flex; align-items:center; gap:10px; cursor:pointer; padding:10px; background:#000; border-radius:6px; border:1px solid #444;">
                            <input type="checkbox" onchange="${updateFnStr} 'showRankingAfter', this.checked)" ${settings.showRankingAfter ? 'checked' : ''} style="width:18px; height:18px;">
                            <span style="color:#fff; font-size:0.95em;">終了後に順位発表を行う</span>
                        </label>
                    </div>

                    <button onclick="document.getElementById('prog-settings-modal').remove()" class="btn-primary btn-block" style="padding:12px; font-weight:bold;">完了</button>
                </div>
            </div>
                        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    // セットごとの設定（足切り・順位発表）を書き換える — 以前はこの関数が
    // 無く、コンテナの外のセットでは設定を変えても保存されていなかった
    updateToggle: function (index, key, val) {
        const item = window.App.Data.periodPlaylist && window.App.Data.periodPlaylist[index];
        if (!item) return;
        if (!item.progSettings) item.progSettings = {};
        item.progSettings[key] = val;
    },

    updateToggleInContainer: function (parentIdx, childIdx, key, val) {
        if (!window.App.Data.periodPlaylist[parentIdx]) return;
        const parent = window.App.Data.periodPlaylist[parentIdx];
        if (parent.type === 'container' && parent.items[childIdx]) {
            if (!parent.items[childIdx].progSettings) parent.items[childIdx].progSettings = {};
            parent.items[childIdx].progSettings[key] = val;
            // No full render needed for settings, maybe? But safer to render.
            // this.renderPlaylist(); 
        }
    },

    // --- Top Level Move Helpers ---
    move: function (index, dir) {
        const arr = window.App.Data.periodPlaylist;
        const target = index + dir;
        if (target < 0 || target >= arr.length) return;
        [arr[index], arr[target]] = [arr[target], arr[index]];
        this.renderPlaylist();
    },

    remove: async function (index) {
        if (!(await window.App.Dialog.confirm('この項目を削除しますか？', { ok: '削除する', danger: true }))) return;
        window.App.Data.periodPlaylist.splice(index, 1);
        this.renderPlaylist();
    },

    // --- Container Move Helpers ---
    moveInContainer: function (parentIdx, childIdx, dir) {
        const parent = window.App.Data.periodPlaylist[parentIdx];
        if (!parent || parent.type !== 'container') return;
        const arr = parent.options || parent.items;
        const target = childIdx + dir;
        if (target < 0 || target >= arr.length) return;
        [arr[childIdx], arr[target]] = [arr[target], arr[childIdx]];
        this.renderPlaylist();
    },

    removeInContainer: function (parentIdx, childIdx) {
        const parent = window.App.Data.periodPlaylist[parentIdx];
        if (!parent || parent.type !== 'container') return;
        const arr = parent.options || parent.items;
        arr.splice(childIdx, 1);
        this.renderPlaylist();
        // Refresh the detail sheet if open
        if (document.getElementById('container-detail-modal')) {
            this.openContainerDetail(parentIdx);
        }
    },

    openContainerDetail: function (index) {
        const item = window.App.Data.periodPlaylist[index];
        if (!item || item.type !== 'container') return;

        // 旧フォーマット(items)を新フォーマット(options)に自動移行
        if (!item.options && item.items) {
            item.options = item.items.map((s, i) => ({ label: `${i + 1}番`, set: s }));
            delete item.items;
        }
        if (!item.options) item.options = [];

        const existing = document.getElementById('container-detail-modal');
        if (existing) existing.remove();

        const options = item.options;

        let optionsHtml = '';
        if (options.length === 0) {
            optionsHtml = '<div style="text-align:center; padding:30px; color:#666;">選択肢がまだありません</div>';
        } else {
            options.forEach((opt, ci) => {
                const set = opt.set || {};
                const childQ = set.questions?.length || 0;
                const childMode = set.config?.mode || 'normal';
                let modeLabel = childMode;
                if (window.App.Studio && window.App.Studio.translateMode) {
                    modeLabel = window.App.Studio.translateMode(childMode);
                }

                optionsHtml += `
                    <div style="display:flex; align-items:center; gap:10px; padding:12px; background:#222; border-radius:10px; margin-bottom:8px;">
                        <div style="font-size:1.2em; font-weight:900; color:#ffaa00; width:28px; text-align:center; flex-shrink:0;">${ci + 1}</div>
                        <div style="flex:1; min-width:0;">
                            <input type="text" value="${(opt.label || '').replace(/"/g, '&quot;')}"
                                oninput="window.App.ProgConfig.updateOptionLabel(${index}, ${ci}, this.value)"
                                style="width:100%; background:#111; border:1px solid #444; color:#fff; border-radius:6px; padding:6px 10px; font-size:0.9em; margin-bottom:4px;"
                                placeholder="選択肢名（例：歴史、1番）">
                            <div style="font-size:0.75em; color:#666;">${set.title || 'Untitled'} / ${childQ}問 / ${modeLabel}</div>
                        </div>
                        <button class="btn-mini btn-danger" onclick="event.stopPropagation(); window.App.ProgConfig.removeInContainer(${index}, ${ci})" style="padding:4px 10px; font-size:0.85em; flex-shrink:0;">✕</button>
                    </div>
                `;
            });
        }

        const modalHtml = `
            <div id="container-detail-modal" style="position:fixed; top:0; left:0; right:0; bottom:0; z-index:9999; display:flex; flex-direction:column; justify-content:flex-end;">
                <div class="modal-bg" style="position:absolute; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.6);" onclick="document.getElementById('container-detail-modal').remove()"></div>
                <div class="modal-content" style="position:relative; background:#1a1a1a; padding:20px; border-radius:16px 16px 0 0; box-shadow:0 -5px 20px rgba(0,0,0,0.5); max-height:80vh; display:flex; flex-direction:column; animation:slideUp 0.3s ease-out;">
                    <div style="flex-shrink:0; display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; border-bottom:1px solid #333; padding-bottom:10px;">
                        <div>
                            <h3 style="margin:0; font-size:1.1em; color:#fff;">
                                <span style="font-size:0.7em; padding:2px 8px; margin-right:6px; background:rgba(255,170,0,0.2); color:#ffaa00; border-radius:4px; font-weight:bold;">CONTAINER</span>
                                <input type="text" value="${(item.title || '').replace(/"/g, '&quot;')}"
                                    oninput="window.App.ProgConfig.updateContainerTitle(${index}, this.value)"
                                    style="background:transparent; border:none; color:#fff; font-size:1em; font-weight:bold; width:160px; outline:none; border-bottom:1px solid #444;"
                                    placeholder="コンテナタイトル">
                            </h3>
                            <div style="font-size:0.8em; color:#888; margin-top:4px;">${options.length}択</div>
                        </div>
                        <button onclick="document.getElementById('container-detail-modal').remove(); window.App.ProgConfig.renderPlaylist();" style="background:none; border:none; color:#aaa; font-size:2em; line-height:1; cursor:pointer;">×</button>
                    </div>
                    <div style="overflow-y:auto; flex:1; padding-bottom:10px;">
                        ${optionsHtml}
                    </div>
                    <button onclick="document.getElementById('container-detail-modal').remove(); window.App.ProgConfig.openSetSelector(${index})" class="btn-primary btn-block" style="padding:14px; font-weight:bold; font-size:1em; flex-shrink:0; margin-top:10px;">
                        ＋ 選択肢を追加
                    </button>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    },

    updateOptionLabel: function (containerIndex, optionIndex, value) {
        const container = window.App.Data.periodPlaylist[containerIndex];
        if (!container || !container.options || !container.options[optionIndex]) return;
        container.options[optionIndex].label = value;
    },

    updateContainerTitle: function (containerIndex, value) {
        const container = window.App.Data.periodPlaylist[containerIndex];
        if (!container) return;
        container.title = value;
    },

    syncWithSource: async function (i) {
        const item = window.App.Data.periodPlaylist[i];
        if (!item.sourceKey || !this.localItemsCache[item.sourceKey]) return;

        const latest = await this.fullSet(item.sourceKey).catch(() => null);
        if (!latest) return;
        if (await window.App.Dialog.confirm(`「${latest.title}」の最新設定（ルールや問題数）をこのプログラムに適用しますか？\n（このステージ内の脱落設定などは維持されます）`, { ok: '適用する' })) {
            item.title = latest.title;
            item.questions = JSON.parse(JSON.stringify(latest.questions || []));
            item.config = JSON.parse(JSON.stringify(latest.config || { mode: 'normal', gameType: 'score' }));
            item.snapshotAt = Date.now();
            window.App.Ui.showToast("設定を同期しました");
            this.renderPlaylist();
        }
    },

    goToStudio: function () {
        this.saveProgram(true).finally(() => {
            if (window.startRoom) window.startRoom(true);
        });
    },

    saveProgram: async function (silent = false) {
        if (!window.App.Data.periodPlaylist?.length) { if (!silent) window.App.Dialog.alert("リストが空です"); return Promise.reject(); }

        let title = "";
        if (!silent) {
            title = await window.App.Dialog.prompt('番組の名前', '新しい番組', { ok: '保存する' });
            if (title === null) return Promise.reject(); // Cancel
            title = title.trim();
            if (!title) { window.App.Dialog.alert("番組名"); return Promise.reject(); }
        }

        const data = {
            title: title || "Untitled Program",
            playlist: window.App.Data.periodPlaylist,
            createdAt: firebase.database.ServerValue.TIMESTAMP
        };
        const showId = window.App.State.currentShowId;
        return window.db.ref(`saved_programs/${showId}`).push(data).then(() => {
            if (!silent) window.App.Ui.showToast("番組を保存しました");
            // ダッシュボードに戻る
            if (window.App.Dashboard && window.App.Dashboard.enter) {
                window.App.Dashboard.enter();
            }
        });
    },

    openLoadModal: function () {
        const modal = document.getElementById('prog-load-modal');
        const select = document.getElementById('prog-load-select');
        if (!modal || !select) return;
        modal.classList.remove('hidden');
        select.innerHTML = '<option value="">読み込み中...</option>';
        window.db.ref(`saved_programs/${window.App.State.currentShowId}`).once('value', snap => {
            select.innerHTML = '<option value="">-- プログラムを選択 --</option>';
            const data = snap.val();
            if (data) {
                Object.keys(data).forEach(k => {
                    const opt = document.createElement('option');
                    opt.value = k;
                    opt.dataset.json = JSON.stringify(data[k]);
                    opt.textContent = data[k].title;
                    select.appendChild(opt);
                });
            }
        });
    },

    loadSelectedProgram: function () {
        const select = document.getElementById('prog-load-select');
        const opt = select.options[select.selectedIndex];
        if (!opt || !opt.dataset.json) return;
        try {
            const data = JSON.parse(opt.dataset.json);
            this.loadProgramData(data);
            document.getElementById('prog-load-modal').classList.add('hidden');
        } catch (err) { console.error(err); }
    },

    loadProgramForDashboard: function (data) {
        this.init();
        this.loadProgramData(data);
    },

    loadProgramData: function (data) {
        window.App.Data.periodPlaylist = data.playlist || [];
        const titleInput = document.getElementById('prog-program-title');
        if (titleInput) titleInput.value = data.title || "";
        this.renderPlaylist();
    }
};
