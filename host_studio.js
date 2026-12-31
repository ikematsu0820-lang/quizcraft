/* =========================================================
 * host_studio.js (v145: Pre-setup screen for turn/solo modes)
 * =======================================================*/

App.Studio = {
    open: function () {
        if (!App.State.currentRoomId) {
            this.startRoom(false);
        } else {
            App.Ui.showView(App.Ui.views.hostControl);
            this.enterHostMode(this.isQuick);
        }
    },
    _enableMainAfterTurnConfirm: function () {
        const btnMain = document.getElementById('btn-phase-main');
        setTimeout(() => window.App.HostConsole && window.App.HostConsole.updateNext && window.App.HostConsole.updateNext(), 0);
        if (!btnMain) return;
        btnMain.disabled = false;
        btnMain.style.opacity = '1';
        btnMain.style.pointerEvents = 'auto';
        btnMain.style.cursor = 'pointer';
        btnMain.style.filter = 'none';
        btnMain.classList.add('action-next');
        if (this.syncMainButton) this.syncMainButton();
    },
    // 新しく出題を始める時（同じ部屋で次のセット・もう一度「問題を出す」）に、前の出題の状態を消す
    //   前は陣取りの盤面の進行や、前の問題（第2問・解答受付中・問題文）が残っていた
    resetForNewRoom: function () {
        this._zeroStartOk = false;
        if (this._clearFinalBoard) this._clearFinalBoard();
        try {
            const T = App.Territory;
            if (T) { if (T.closeHost) T.closeHost(); T.tp = null; T.started = false; T.answers = null; }
        } catch (e) { /* noop */ }
        // パネルのボードも消す（前は _pb だけ消してボードの表示が残り、次のセットの画面の下に出ていた）
        this._pb = null;
        try { this.renderPanelConsole(); } catch (e) { /* noop */ }
        if (this._ng) { this._ng = null; try { this.renderNumGameConsole(); } catch (e) { /* noop */ } }
        this.currentStepId = 0;
        this.buzzWinner = null;
        this.turnOrder = [];
        this.turnIndex = 0;
        this.isTurnOrderConfirmed = false;
        this._nominatedId = null;
        ['studio-q-number-large', 'hc-next', 'studio-q-text', 'console-card-question', 'console-card-correct', 'studio-correct-text', 'studio-commentary-text', 'studio-step-display'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.textContent = '';
        });
    },
    timer: null,
    buzzWinner: null,
    isQuick: false,
    currentStepId: 0,
    inPreSetup: false,        // True while showing the pre-quiz player selection screen
    panelState: Array(25).fill(0),
    selectedPanelColor: 1,
    selectedPlayerId: null,
    turnOrder: [],    // Array of player IDs in set order for turn mode
    turnIndex: 0,     // Current turn index
    turnAdvancedThisQ: false, // Flag to prevent double-advancing turn in normal mode
    timeLimitTimer: null,     // Timer ID for time limit countdown
    timeLimitEndTime: null,   // End time for current time limit
    judgeQueue: [],           // [{id, name, answer}] — answer-submit order
    judgeCurrentRevealed: false, // Whether current player's answer is revealed

    onMainAction: function () {
        // This is a fallback/dispatcher. Typically btnMain.onclick is overwritten by setStep.
        // If it's called here, it usually means the button was clicked before a program was loaded.
        if (App.Data.studioQuestions.length === 0) {
            window.App.Dialog.alert('最初にセットか番組を読み込んでください。');
        }
    },

    soloState: { lives: 3, timeBank: 60, challengerIndex: 0 },

    setupUnifiedToggle: function() {
        // テストの見る画面の帯（#test-nav）がある間は unified-toggle を表示しない
        if (document.getElementById('test-nav')) return;

        const mark = (container, view) => {
            container.dataset.view = view;
            container.querySelectorAll('button').forEach(btn => {
                const on = btn.dataset.role === view;
                btn.classList.toggle('on', on);
                btn.setAttribute('aria-checked', on);
            });
        };

        let container = document.getElementById('unified-toggle-container');
        if (container) { mark(container, 'host'); return; }

        // 画面の一番下に固定した帯（司会者／モニターの切り替え）。画面の上に浮かせず、
        // 司会者画面の進行ボタンやモニターはこの帯の上で終わるようにする（重ならないように）— style_host.css
        container = document.createElement('div');
        container.id = 'unified-toggle-container';
        container.setAttribute('role', 'radiogroup');
        container.innerHTML = `<div class="seg-ctl view-dock-seg">
            <button type="button" role="radio" data-role="host">${window.App.Icons ? window.App.Icons.svg('sliders', 18) : ''}<span>司会者</span></button>
            <button type="button" role="radio" data-role="viewer">${window.App.Icons ? window.App.Icons.svg('monitor', 18) : ''}<span>モニター</span></button>
        </div>`;
        mark(container, 'host');

        const switchView = (target) => {
            if (container.dataset.view === target) return;
            mark(container, target);
            App.Ui.showView(target === 'host' ? App.Ui.views.hostControl : App.Ui.views.viewerMain);
        };
        container.querySelector('[data-role="host"]').onclick = () => switchView('host');
        container.querySelector('[data-role="viewer"]').onclick = () => switchView('viewer');

        // Show/hide based on whether any of the watched views is active
        const watchedIds = ['host-control-view', 'viewer-main-view'];
        // スマホの司会者の画面では出さない（進行ボタンのすぐ下にあり、押し間違えやすかった。モニターは「…」の「この端末でモニターを見る」から — 2026-12-28 持ち主）
        //   モニターを見ている間は出す（司会者へ戻る道）
        const updateVisibility = () => {
            const anyVisible = watchedIds.some(id => !document.getElementById(id)?.classList.contains('hidden'));
            const phoneHost = !!(window.App.Device && window.App.Device.isPhone()) && !document.getElementById('host-control-view')?.classList.contains('hidden');
            container.style.display = anyVisible && !phoneHost ? 'flex' : 'none';
        };
        if (window.App.Device && window.App.Device.onChange) window.App.Device.onChange(updateVisibility);
        watchedIds.forEach(id => {
            const el = document.getElementById(id);
            if (el) new MutationObserver(updateVisibility).observe(el, {attributes: true, attributeFilter: ['class']});
        });
        document.body.appendChild(container);
        updateVisibility();
    },

    startRoom: function (isQuick = false) {
        if (!App.State.currentShowId) {
            // alert("番組IDが設定されていません");
            App.Ui.showToast("番組IDエラー: ダッシュボードから入り直してください");
            return;
        }

        this.isQuick = isQuick;
        this.resetForNewRoom();
        App.Data.studioQuestions = [];
        App.State.currentQIndex = 0;
        App.State.currentPeriodIndex = 0;
        this.panelState = Array(25).fill(0);

        let code;
        let keepPlayers = false;

        this._reusedRoom = null;
        if (App.State.reuseRoomId) {
            code = App.State.reuseRoomId;
            keepPlayers = true;
            App.State.reuseRoomId = null; // Consume flag
            this._reusedRoom = code; // 同じ部屋で次のセットを選んでいる（戻るはセットの一覧へ）
            if (!App.State.reuseQuiet) App.Ui.showToast(`同じ部屋（${code}）で始めます。参加者はそのまま`);
            App.State.reuseQuiet = false;
        } else {
            App.State.carryNext = null; // 新しい部屋は前のセットの続きを持ち込まない
            // 部屋コードには、口で伝える時に間違えやすい文字（0とO、1とIとL）を使わない
            const CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
            code = Array.from({ length: 6 }, () => CH[Math.floor(Math.random() * CH.length)]).join('');
        }

        App.State.currentRoomId = code;
        this._monitorTabOpened = false;

        // モニター画面はここでは開かない — セット/プログラムを読み込むまで
        // 映すものが何もないので、開くのは setupPeriod() 初回実行時
        // (「読み込む」ボタン経由) に遅らせる。isUnifiedMode の判定だけ
        // ここで済ませておく (タッチ端末はタブを開かず統一トグルUIを使う)。
        const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone || /Mobi|Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) || (window.App.Device && window.App.Device.isPhone());

        if (isStandalone) {
            window.App.isUnifiedMode = true;
        }

        const roomData = {
            questions: [],
            status: { step: 'standby', qIndex: 0, panels: this.panelState },
            config: { mode: 'normal' }
        };
        // 部屋を作った人の番号 — データベースの決まりで、進行（status）などはこの人だけが書ける
        const hostUid = window.App.Auth && window.App.Auth.uid ? window.App.Auth.uid() : null;
        if (hostUid) roomData.host = hostUid;

        const onRoomReady = () => {
            // 番号でつないだ会場のモニターを、この部屋へ（monitor_pair.js — リハーサルの部屋は映さない）
            try { if (window.App.MonitorPair) window.App.MonitorPair.follow(code); } catch (e) { /* noop */ }
            const box = document.getElementById('big-room-id-box');
            if (box) {
                box.classList.add('new-room');
                setTimeout(() => box.classList.remove('new-room'), 600);
            }
            App.Ui.showView(App.Ui.views.hostControl);
            this.enterHostMode(this.isQuick);

            // 別タブで開かれた出題者画面: 読込画面で選ばれた内容をすぐ読み込む
            if (this._handoff) {
                const h = this._handoff;
                this._forcedMode = h.solo ? 'solo' : null;
                this._showBridge = h.bridge;
                this._shuffleOverride = h.shuffle;
                this.loadSelection(h.src);
                // 1回使ったら捨てる — 残っていると「同じ部屋で次へ」で別のセットを選んでも前のセットを読み込み、
                // 前の「出題順のシャッフル」まで引き継いでいた
                this._handoff = null;
            }

            // ★ Unified Mode: ルーム作成完了後にビューアを接続し、トグルUIを表示
            if (window.App.isUnifiedMode && window.App.Viewer && window.App.Viewer.connect) {
                window.App.Viewer.connect(code);
                this.setupUnifiedToggle();
            }
        };

        const onRoomError = (err) => {
            console.error("startRoom: Firebase write failed", err);
            App.Ui.showToast(`部屋の作成に失敗しました: ${err.message || err.code || 'Firebase error'}`);
        };

        if (keepPlayers) {
            // 同じ部屋で次のセットへ: 次のセットが届くまでは「切り替え中」のまま（前は状態を丸ごと書き直して題名が消え、
            //   モニターの待機画面が数秒「QuizCraft」になった 2026-12-29 朝）
            roomData.status.switching = true;
            roomData.status.programTitle = '次のクイズを準備しています';
            // Update existing room, preserve players
            //   「同じ部屋で次へ」で「0点から始める」を選んだ時は、参加者は残して点数・脱落などを消す
            const resetScores = !!App.State.reuseResetScores;
            App.State.reuseResetScores = false;
            if (resetScores) roomData.left = null; // 抜けた人の取り置きも0点から（rejoin.js）
            const resetPlayers = () => !resetScores ? Promise.resolve() : window.db.ref(`rooms/${code}/players`).once('value').then(snap => {
                const upd = {};
                snap.forEach(ps => {
                    ['periodScore', 'totalScore', 'periodCorrectTime', 'totalCorrectTime', 'periodCorrect', 'streak'].forEach(k => { upd[`${ps.key}/${k}`] = 0; });
                    upd[`${ps.key}/isAlive`] = true;
                    ['survivalMisses', 'cleared', 'lastResult', 'lastAnswer', 'pendingResult', 'pendingScore', 'winRank', 'lastGain', 'partialHits', 'buzzTime', 'buzzRest', 'otetskiQ', 'lastElapsedMs', 'lastCorrectRank', 'autoJudged'].forEach(k => { upd[`${ps.key}/${k}`] = null; });
                });
                return Object.keys(upd).length ? window.db.ref(`rooms/${code}/players`).update(upd) : null;
            });
            window.db.ref(`rooms/${code}`).update(roomData).then(resetPlayers).then(onRoomReady).catch(onRoomError);
        } else {
            // New room, reset players
            roomData.players = {};
            window.db.ref(`rooms/${code}`).set(roomData).then(onRoomReady).catch(onRoomError);
        }
    },

    // Opens the monitor/viewer screen in a background tab the first time a
    // set/program is loaded in this session (there's nothing to show on the
    // monitor before that). Best-effort keeps focus on the host tab —
    // browsers don't guarantee a script can open a background tab, so we
    // open it, then explicitly blur it and re-focus the host tab — and a
    // toast confirms it either way since focus can still jump on some
    // browsers.
    openMonitorTab: function () {
        if (this._monitorTabOpened) return;
        if (window.App.isUnifiedMode) return; // touch devices use the in-page toggle instead
        if (window.__qcAutoHost) return; // 司会者なしで自動で進める時は、各自のスマホに問題が出るのでモニターは開かない
        const code = App.State.currentRoomId;
        if (!code) return;
        this._monitorTabOpened = true;

        const viewerUrl = window.location.origin + window.location.pathname + `?vcode=${code}`;
        // 名前を付けたタブで開く — もう開いている時は同じタブを使い、2つ目を開かない
        let monitorWin = null;
        try { monitorWin = window.open(viewerUrl, `qc_monitor_${code}`); } catch (e) { monitorWin = null; }
        if (monitorWin) {
            try { monitorWin.blur(); window.focus(); } catch (e) { /* noop */ }
            App.Ui.showToast('モニター画面を別のタブで開きました');
        } else {
            // 開けなかった（ポップアップを止められた）— この画面は司会者のまま残し、押して開くボタンを出す
            this._monitorTabOpened = false;
            this.showMonitorOpenBar(viewerUrl, code);
        }
    },
    // モニターを開けなかった時の案内（押した時はブラウザが開くのを許す）
    showMonitorOpenBar: function (url, code) {
        let bar = document.getElementById('hc-mon-open');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'hc-mon-open';
            bar.innerHTML = `<span>モニターを開けませんでした</span><button type="button">開く</button><button type="button" class="x" aria-label="閉じる">×</button>`;
            document.body.appendChild(bar);
        }
        bar.querySelector('button').onclick = () => {
            const w = window.open(url, `qc_monitor_${code}`);
            if (w) { this._monitorTabOpened = true; window.App.Sheet.bar(bar, false, { remove: true }); }
            else App.Ui.showToast('ブラウザがモニターのタブを止めています。アドレスバーの右のポップアップの許可を押してください');
        };
        bar.querySelector('.x').onclick = () => window.App.Sheet.bar(bar, false, { remove: true });
        window.App.Sheet.bar(bar, true);
    },

    enterHostMode: function (isQuick) {
        App.Ui.showView(App.Ui.views.hostControl);

        const btnMain = document.getElementById('btn-phase-main');
        if (btnMain) {
            btnMain.classList.add('hidden');
        }

        const code = App.State.currentRoomId;

        const targets = ['studio-header-room-id', 'studio-big-room-id'];
        targets.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.textContent = code;
                el.onclick = () => {
                    const shareUrl = `${window.location.origin}${window.location.pathname}?room=${code}`;
                    const shareText = `QuizCraftに参加してください！\n部屋コード: ${code}\nURL: ${shareUrl}`;

                    if (navigator.share) {
                        navigator.share({
                            title: 'QuizCraft',
                            text: shareText,
                            url: shareUrl
                        }).catch(() => {
                            navigator.clipboard.writeText(code).then(() => App.Ui.showToast('部屋コードをコピーしました'));
                        });
                    } else {
                        navigator.clipboard.writeText(code).then(() => App.Ui.showToast('部屋コードをコピーしました'));
                    }
                };
            }
        });

        const btnAns = document.getElementById('btn-toggle-ans');
        if (btnAns) btnAns.style.display = 'none';

        this.toggleUIForStandby(true);

        // 同じ部屋で次のセットを始めた時に、前のセットの見張りを外す
        //   （前は2重に付き、ダウトの順番が1回で2人分進んで、2人だと同じ人にばかり回っていた）
        if (this._playersWatch) { try { this._playersWatch.ref.off('value', this._playersWatch.cb); } catch (e) { /* noop */ } this._playersWatch = null; }
        const playersRef = window.db.ref(`rooms/${code}/players`);
        if (App.Rejoin) App.Rejoin.begin(code);
        const playersCb = playersRef.on('value', snap => {
            // 抜けた人を取っておく・戻りたい人を元の行に戻す（rejoin.js）
            const players = App.Rejoin ? App.Rejoin.host(code, snap.val()) : (snap.val() || {});
            App.Data.players = players; // Store globally for access in setStep
            this._recordHist(players);
            this.syncRanks(players);
            this.checkSurvival(players);
            this.checkWinThrough(players);
            // 脱落・勝ち抜けで終わりが決まったら、進行のボタンをその場で「最終結果へ」に
            {
                const bm = document.getElementById('btn-phase-main');
                if (bm && bm.textContent === '次の問題へ' && this._nextLabel() !== '次の問題へ') { bm.textContent = this._nextLabel(); if (this.syncMainButton) this.syncMainButton(); }
                // 終わりでなくなった時も戻す（ボタンが「最終結果へ」のまま、押すと次の問題へ進んでいた）
                else if (bm && ['最終結果へ', '次のセットへ'].includes(bm.textContent) && bm.classList.contains('action-next') && this._nextLabel() !== bm.textContent) { bm.textContent = this._nextLabel(); if (this.syncMainButton) this.syncMainButton(); }
            }
            if (this._ng) this.processNumGamePick(players);
            try { if (window.App.RankPick && window.App.RankPick.hostHb) window.App.RankPick.hostHb(players); } catch (e) { console.warn('hb turn', e); }
            try { if (window.App.RankPick && window.App.RankPick.hostHbOrderSetup) window.App.RankPick.hostHbOrderSetup(); } catch (e) { console.warn('hb order', e); } // 第1問の前の「答える順番を決める」（入った人を足す）
            if (this._pb) this.processPanelPick(players);
            if (this.currentStepId === 1) this.renderBetCount();
            const count = Object.keys(players).length;
            document.getElementById('studio-player-count-display').textContent = count;
            this._playerCount = count;
            this.paintParticipantsToggle();
            this.updatePlayerList(players);

            // ★ Turn/Solo Mode: Update UI on player join/leave in pre-setup or Step 0
            if (App.Data.currentConfig?.mode === 'turn' || App.Data.currentConfig?.mode === 'solo') {
                if (this.inPreSetup || this.currentStepId === 0) {
                    const btnMain = document.getElementById('btn-phase-main');
                    if (btnMain) this.renderTurnOrderSetup(btnMain);
                }
            }

            // 解答の欄の描き直しは、続けて届いた書き込みをまとめて1回だけ（判定・点・順位で同じ時に何件も書くと、
            //   前は1件ごとに全員分を描き直していて、人数が多いと押してから変わるまで重かった）
            this._paintPlayers = players;
            if (!this._paintQueued) {
                this._paintQueued = true;
                Promise.resolve().then(() => {
                    this._paintQueued = false;
                    const pl = this._paintPlayers || {};
                    if ([2, 3, 4, 5].includes(this.currentStepId)) this.renderRealtimeAnswers(pl);
                    this.renderUnifiedConsole(pl); // 待合室でも入った人を出す
                });
            }

            const isBuzz = (App.Data.currentConfig?.mode === 'buzz');
            const isTurn = (App.Data.currentConfig?.mode === 'turn');

            if (this.currentStepId === 2) {
                if (isBuzz) {
                    this.checkBuzz(players);

                    // Auto Judge for Buzz Mode (Choice/Sort/Letter)
                    if (this.buzzWinner && players[this.buzzWinner]) {
                        const winner = players[this.buzzWinner];
                        const q = App.Data.studioQuestions[App.State.currentQIndex];
                        // Only auto-judge if they have answered AND not yet judged
                        if (winner.lastAnswer !== null && winner.lastAnswer !== undefined && !winner.lastResult) {
                            if (q && ['choice', 'sort', 'letter_select'].includes(q.type)) {
                                this.judgeBuzzAuto(this.buzzWinner, winner, q);
                            } else if (q && window.App.RuleEngine.wikiOn(App.Data.currentConfig, q) && !this.wbOn('queue')) {
                                // Wiki検索 × 早押し — 選んだ記事で〇✕（決められない時は司会者が判定）
                                const j = window.App.RuleEngine.wikiJudge(q, winner);
                                if (j !== null && this._wikiJudged !== `${App.State.currentQIndex}:${this.buzzWinner}:${winner.answerTime}`) {
                                    this._wikiJudged = `${App.State.currentQIndex}:${this.buzzWinner}:${winner.answerTime}`;
                                    this.judgeBuzz(j);
                                }
                            }
                        }
                    }
                } else if (isTurn || ['solo', 'nominate'].includes(App.Data.currentConfig?.mode)) {
                    // Auto Judge for Turn/Solo Mode (Iterate all to find pending answer)
                    //   指名も、指名した人が端末で選んだら自動で判定する（前は答えが届いても司会者が手で〇✕ F13）
                    const q = App.Data.studioQuestions[App.State.currentQIndex];
                    const nom = App.Data.currentConfig?.mode === 'nominate';
                    if (q && ['choice', 'sort', 'letter_select'].includes(q.type)) {
                        Object.entries(players).forEach(([pid, p]) => {
                            if (nom && pid !== this._nominatedId) return;
                            if (p.lastAnswer !== null && p.lastAnswer !== undefined && !p.lastResult) {
                                // Found a player with pending answer - pass ID and Player Object
                                this.judgeBuzzAuto(pid, p, q);
                            }
                        });
                    }
                }
            }
        });
        this._playersWatch = { ref: playersRef, cb: playersCb };

        // --- Mobile/Unified Console Button Sync ---
        const mobBtnMain = document.getElementById('console-btn-phase-main');
        const mobBtnCorrect = document.getElementById('console-btn-judge-correct');
        const mobBtnWrong = document.getElementById('console-btn-judge-wrong');

        if (mobBtnMain) {
            mobBtnMain.onclick = () => {
                const pcBtn = document.getElementById('btn-phase-main');
                if (pcBtn) pcBtn.click();
            };
        }
        if (mobBtnCorrect) {
            mobBtnCorrect.onclick = () => {
                if (this.selectedPlayerId) {
                    this.updatePlayerScore(this.selectedPlayerId, true);
                } else {
                    App.Ui.showToast("解答者を選ぶ");
                }
            };
        }
        if (mobBtnWrong) {
            mobBtnWrong.onclick = () => {
                if (this.selectedPlayerId) {
                    this.updatePlayerScore(this.selectedPlayerId, false);
                } else {
                    App.Ui.showToast("解答者を選ぶ");
                }
            };
        }

        if (isQuick && App.Data.periodPlaylist.length > 0) {
            this.renderTimeline();
            setTimeout(() => this.setupPeriod(0), 500);
        } else {
            document.getElementById('studio-execution-grid').classList.add('hidden');
            document.getElementById('studio-standby-panel').classList.remove('hidden');
            document.getElementById('studio-loader-ui').classList.remove('hidden');
            this.loadProgramList();
            this._syncBackLabel();
        }

        // --- Scaling Logic ---
        window.addEventListener('resize', () => {
            if (App.Ui.currentViewId === 'host-control-view') this.updateMonitorScaling();
        });
        setTimeout(() => this.updateMonitorScaling(), 100);
    },



    toggleUIForStandby: function (isStandby) {
        const hideIds = ['studio-q-num-display'];
        hideIds.forEach(id => {
            const el = document.getElementById(id);
            if (el && el.parentNode) {
                el.parentNode.style.visibility = isStandby ? 'hidden' : 'visible';
            }
        });
        const footerTools = document.querySelector('.footer-tools');
        if (footerTools) footerTools.style.display = isStandby ? 'none' : 'flex';
    },

    updateStudioStatus: function (stepId) {
        // Update Q Number Display (Use 'Q1', 'Q2' etc.)
        const qNumEl = document.getElementById('studio-q-number-large');
        const qIdx = App.State.currentQIndex;
        if (qNumEl) {
            const displayIdx = (qIdx !== undefined) ? qIdx + 1 : '-';
            qNumEl.textContent = `Q ${displayIdx}`;
        }

        const q = App.Data.studioQuestions[qIdx] || {};

        // Update Status Indicators
        // Map steps to indicators: 
        // 0=Start/Title, 1=QNum -> QNum Indicator
        // 2=RevealQ/Answering, 3=Closed -> Question Indicator
        // 5=正解表示 -> Answer Indicator
        // 4=結果発表/解答オープン -> Result Indicator
        const map = {
            'status-ind-qnum': { steps: [0, 1], hide: q.isQNumHidden || (stepId === 0 && q.isTitleHidden) },
            'status-ind-question': { steps: [2, 3], hide: q.isHidden },
            'status-ind-answer': { steps: [5], hide: q.isAnsHidden },
            'status-ind-result': { steps: [4], hide: q.isResHidden || q.isHidden }
        };

        for (const [id, cfg] of Object.entries(map)) {
            const el = document.getElementById(id);
            if (el) {
                // If the phase is hidden in design, hide the indicator entirely
                el.style.display = cfg.hide ? 'none' : 'flex';

                if (cfg.steps.includes(stepId)) {
                    el.classList.add('active');
                } else {
                    el.classList.remove('active');
                }
            }
        }
    },

    syncMainButton: function () {
        const pcBtn = document.getElementById('btn-phase-main');
        const mobBtn = document.getElementById('console-btn-phase-main');
        if (pcBtn && mobBtn) {
            if (!mobBtn._armAt) mobBtn.textContent = pcBtn.textContent; // 「もう一度押すと…」の間は書きかえない（armCorrect）

            // Sync onclick handler safely
            mobBtn.onclick = (e) => {
                e.preventDefault();
                // 段が変わった直後（0.4秒）の指の2度押しは受けない — 次の段のボタンを続けて押していた（2026-12-19 S3）
                if (e && e.isTrusted && Date.now() - (this._stepAt || 0) < 400) return;
                if (((e && e.isTrusted) || this._byHand) && pcBtn.textContent === this._correctLabel((App.Data.studioQuestions || [])[App.State.currentQIndex]) && this.correctEarly() && !this.armCorrect(mobBtn, `もう一度押すと${pcBtn.textContent}`)) return;
                if (pcBtn.onclick) {
                    pcBtn.onclick(e);
                } else {
                    pcBtn.click();
                }
            };

            // Sync visibility
            if (pcBtn.classList.contains('hidden')) mobBtn.classList.add('hidden');
            else mobBtn.classList.remove('hidden');

            // Sync feedback classes & update styles for Giant Button
            const syncClasses = ['action-stop', 'action-ready', 'action-next', 'action-quiet', 'anim-beat'];
            syncClasses.forEach(cls => {
                if (pcBtn.classList.contains(cls)) mobBtn.classList.add(cls);
                else mobBtn.classList.remove(cls);
            });

            // 色は host_shell.css（アンバー1色・止める操作だけ赤・主役でない操作は暗い面・押せない時は薄く）
            if (pcBtn.classList.contains('action-quiet')) mobBtn.classList.remove('anim-beat');
            mobBtn.removeAttribute('style');

            // Sync disabled state（押せない間は暗い面 — 見た目は .is-off でも付ける）
            mobBtn.disabled = pcBtn.disabled;
            mobBtn.classList.toggle('is-off', !!pcBtn.disabled);
        }
    },

    // 出題中で、まだ正解を出すには早いか（2026-12-31 持ち主「問題のすぐ後の正解もすぐ押してしまった」）
    //   締め切ったあと・全員が答えたあと・（早押し以外で）だれかを判定したあとは早くない
    correctEarly: function () {
        if (this.currentStepId !== 2) return false;
        if (this._pb) return true; // パネル: 選んだマスの正解を開ける時は、いつも2回押し
        const st = (window.App.HostConsole && window.App.HostConsole._status) || {};
        if (st.step === 'closed') return false;
        const mode = (App.Data.currentConfig || {}).mode;
        const ps = Object.values(App.Data.players || {}).filter(p => p && p.name && p.isAlive !== false);
        if (mode === 'normal') return !(ps.length && ps.every(p => p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== ''));
        return mode === 'buzz' || !ps.some(p => p.lastResult === 'win' || p.lastResult === 'lose');
    },
    // 正解は2回押して出す — 1回目は文字が変わるだけ、3秒で元に戻る。2回目なら true
    armCorrect: function (btn, text) {
        const now = Date.now();
        if (btn._armAt) {
            if (now - btn._armAt < 400) return false; // 指の2度押しは1回分
            this.disarmCorrect(btn);
            return true;
        }
        btn._armAt = now;
        btn._armText = btn.textContent;
        btn.style.minWidth = btn.offsetWidth + 'px'; // 文字が変わっても幅を変えない
        btn.textContent = text;
        btn.classList.add('is-armed');
        btn._armTimer = setTimeout(() => this.disarmCorrect(btn), 3000);
        return false;
    },
    disarmCorrect: function (btn) {
        if (!btn || !btn._armAt) return;
        clearTimeout(btn._armTimer);
        btn._armAt = 0;
        btn.textContent = btn._armText;
        btn.style.minWidth = '';
        btn.classList.remove('is-armed');
    },

    // 読込画面でホストが「ソロモード」を選んだ場合、セット側に保存されて
    // いる解答権を無視してこのセッション限定でソロ対戦に上書きする。
    // 1人プレイの決まり — ソロ挑戦を選んだ所で、選んだセットの値から直せる（この出題の間だけ）
    SOLO_KEYS: ['soloLife', 'soloClearCount', 'soloLadder', 'ladderValues', 'ladderSafe', 'ladderMiss', 'ladderWalk', 'ladderConfirm', 'ladderFifty', 'ladderPass'],
    applyForcedMode: function (config) {
        if (this._forcedMode !== 'solo') return config;
        config.mode = 'solo';
        const sc = this._soloConf || {};
        this.SOLO_KEYS.forEach(k => { if (sc[k] !== undefined) config[k] = sc[k]; });
        if (config.soloLife === undefined) config.soloLife = 3;
        if (config.soloStyle === undefined) config.soloStyle = 'manual';
        if (config.soloTimeType === undefined) config.soloTimeType = 'per_q';
        if (config.soloTimeVal === undefined) config.soloTimeVal = 0;
        if (config.soloRecovery === undefined) config.soloRecovery = 0;
        return config;
    },

    loadProgramList: function () {
        const select = document.getElementById('studio-program-select');
        const btn = document.getElementById('studio-load-program-btn');
        let showId = App.State.currentShowId;
        if (showId) showId = showId.trim();

        if (!select || !btn) return;
        if (!showId) { select.innerHTML = '<option>エラー: ID未設定</option>'; return; }

        // 規定モード/ソロモード — ソロ対戦はもうセット側で作り込む設定では
        // なく、読み込む時にホストがこのセッション限定で選ぶ上書き。
        this._forcedMode = null;
        const normalBtn = document.getElementById('studio-mode-normal-btn');
        const soloBtn = document.getElementById('studio-mode-solo-btn');
        // スライドショーのセットは、2つのボタンが「司会者あり／司会者なし」（_forcedMode 'auto' ＝ 司会者なし auto_host.js）
        const isSlide = () => {
            const v = select.value || '';
            const one = v.startsWith('set:') ? this.localSetsCache[v.slice(4)] : null;
            return !!(one && one.config && one.config.slideshow && (one.config.mode || 'normal') === 'normal' && window.App.AutoHost && (!window.App.PublicSets || window.App.PublicSets.canAuto(one)));
        };
        // 司会者なしにできないスライドショー（書く・口頭・順番）— 司会者が〇✕を付けるので、2つ目のボタンは出さない
        const slideHostOnly = () => {
            const v = select.value || '';
            const one = v.startsWith('set:') ? this.localSetsCache[v.slice(4)] : null;
            return !!(one && one.config && one.config.slideshow) && !isSlide();
        };
        const paintModeBtns = () => {
            const slide = isSlide();
            const hostOnly = slideHostOnly();
            if (hostOnly && this._forcedMode) this._forcedMode = null;
            if (soloBtn) soloBtn.classList.toggle('hidden', hostOnly);
            if (normalBtn) normalBtn.textContent = (slide || hostOnly) ? '司会者あり' : '通常';
            if (soloBtn) soloBtn.textContent = slide ? '司会者なし' : 'ソロ挑戦';
            const isSolo = (this._forcedMode === 'solo' || this._forcedMode === 'auto');
            // 選んでいる方は .on（見た目は host_shell.css）
            if (normalBtn) normalBtn.classList.toggle('on', !isSolo);
            if (soloBtn) soloBtn.classList.toggle('on', isSolo);
            // ソロ挑戦の決まり（ミス上限・クリア・段）— 2026-12-14 セットのルールの「勝敗」から、ここへ移した
            const sb = document.getElementById('studio-solo-rules');
            if (sb) {
                const solo = this._forcedMode === 'solo';
                sb.classList.toggle('hidden', !solo);
                const Cfg = window.App.Config;
                if (solo && Cfg && Cfg._renderSoloRules) Cfg._renderSoloRules(sb, this._soloConf, null, true);
                else sb.innerHTML = '';
            }
        };
        // 選んだセットの1人プレイの値（無ければ既定）
        this._soloConf = {};
        const pickSolo = () => {
            const v = select.value || '';
            const c = v.startsWith('set:') ? ((this.localSetsCache[v.slice(4)] || {}).config)
                : v.startsWith('prog:') ? ((((this.localProgramsCache[v.slice(5)] || {}).playlist || [])[0] || {}).config) : null;
            this._soloConf = {};
            this.SOLO_KEYS.forEach(k => { if (c && c[k] !== undefined) this._soloConf[k] = c[k]; });
            // スライドショーのセットは司会者なしを先に選んでおく（ソロ挑戦は無い）
            if (isSlide()) this._forcedMode = 'auto';
            else if (this._forcedMode === 'auto') this._forcedMode = null;
            paintModeBtns();
        };
        if (normalBtn) normalBtn.onclick = () => { this._forcedMode = null; paintModeBtns(); };
        if (soloBtn) soloBtn.onclick = () => { this._forcedMode = isSlide() ? 'auto' : 'solo'; paintModeBtns(); };
        paintModeBtns();

        select.innerHTML = '<option>読込中...</option>';
        btn.disabled = true;

        this.localProgramsCache = {};
        this.localSetsCache = {};

        const progPromise = window.db.ref(`saved_programs/${showId}`).once('value');
        // 一覧は一覧用の軽い情報（saved_sets_meta）だけ読む。中身（問題・画像）は選んだセットの分だけ読む（fullSet）
        //   前は開くたびに全部のセットを画像ごと読んでいた（2026-12-24 持ち主）
        const setsPromise = window.db.ref(`saved_sets_meta/${showId}`).once('value');
        if (App.Dashboard && App.Dashboard.backfillOnce) App.Dashboard.backfillOnce(showId);
        const fullSet = (key) => {
            const c = this.localSetsCache[key];
            if (c && c.questions) return Promise.resolve(c);
            return window.db.ref(`saved_sets/${showId}/${key}`).once('value').then(snap => {
                const full = snap.val();
                if (!full) return null;
                full.key = key;
                this.localSetsCache[key] = full;
                return full;
            });
        };
        // 選んだセットの中身が届いたら、司会者あり／なし・シャッフルの初期値を合わせる
        const shuffleChk0 = () => document.getElementById('studio-opt-shuffle');
        const loadPicked = () => {
            const v = select.value || '';
            if (!v.startsWith('set:')) return;
            fullSet(v.slice(4)).then(set => {
                if (select.value !== v || !set) return;
                pickSolo();
                const sc = shuffleChk0();
                if (sc) sc.checked = !!(set.config && set.config.shuffleQuestions === true);
            }).catch(() => { });
        };

        Promise.all([progPromise, setsPromise]).then(([progSnap, setsSnap]) => {
            const progData = progSnap.val();
            const setsData = setsSnap.val();

            select.innerHTML = '';
            const def = document.createElement('option');
            def.value = "";
            def.textContent = "セットを選ぶ";
            select.appendChild(def);

            // 個別セット
            if (setsData) {
                const setGroup = document.createElement('optgroup');
                setGroup.label = "セット";
                select.appendChild(setGroup);

                const sortedSets = Object.keys(setsData).map(k => ({ ...setsData[k], key: k }))
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

                sortedSets.forEach(set => {
                    this.localSetsCache[set.key] = set; // 一覧用の情報（中身は fullSet で足す）
                    // 問題が0問のセットは出せないので、一覧に出さない（選べない物は出さない）
                    const qn = Number(set.qCount) || 0;
                    if (!qn) return;
                    const opt = document.createElement('option');
                    opt.value = `set:${set.key}`;
                    const badN = Number(set.bad) || 0;
                    const count = set.countLabel || `${qn}問`;
                    opt.textContent = `${badN ? '［未完成］' : ''}${set.title}（${count}）`;
                    // 下から出るシートでは、名前と「形式・問題数」を2行に（App.SelectSheet）
                    const fmt = App.Dashboard && App.Dashboard.fmtName ? App.Dashboard.fmtName(set.format) : '';
                    opt.dataset.main = set.title || '';
                    opt.dataset.sub = [fmt, count, badN ? '未完成' : ''].filter(Boolean).join('・');
                    if (set.folder) opt.dataset.folder = set.folder; // 保存したセットのフォルダ（シートはフォルダごとに開く）
                    setGroup.appendChild(opt);
                });
            }

            // プログラム
            if (progData) {
                const progGroup = document.createElement('optgroup');
                progGroup.label = "番組（セットのまとめ）";
                select.appendChild(progGroup);

                const sortedProgs = Object.keys(progData).map(k => ({ ...progData[k], key: k }))
                    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

                sortedProgs.forEach(prog => {
                    this.localProgramsCache[prog.key] = prog;
                    const opt = document.createElement('option');
                    opt.value = `prog:${prog.key}`;
                    opt.textContent = `${prog.title} (${prog.playlist?.length || 0}セット)`;
                    opt.dataset.main = prog.title || '';
                    opt.dataset.sub = `${prog.playlist?.length || 0}セット`;
                    progGroup.appendChild(opt);
                });
            }

            if (!setsData && !progData) {
                const opt = document.createElement('option');
                opt.textContent = "(保存したセットがありません)";
                select.appendChild(opt);
            }

            select.disabled = false;
            select.dataset.sheetTitle = '出題するセット';
            if (App.SelectSheet) App.SelectSheet.attach(select);
            pickSolo(); // 最初に選ばれているセットがスライドショーなら「司会者あり／なし」に
            loadPicked();
        });

        // シャッフルの初期値は、選んだセットの作成時の設定に合わせる
        const shuffleChk = document.getElementById('studio-opt-shuffle');
        select.onchange = () => {
            btn.disabled = (select.value === "");
            pickSolo();
            if (shuffleChk && select.value.startsWith('set:')) {
                const set = this.localSetsCache[select.value.slice(4)];
                shuffleChk.checked = !!(set && set.config && set.config.shuffleQuestions === true);
            }
            loadPicked();
        };

        btn.onclick = async () => {
            const val = select.value;
            if (!val) return;

            // 選んだセットの中身（まだ届いていなければここで読む）
            if (val.startsWith('set:')) {
                btn.disabled = true;
                const full = await fullSet(val.slice(4)).catch(() => null);
                btn.disabled = false;
                if (!full) { window.App.Dialog.alert('セットデータが見つかりません'); return; }
            }
            // 未完成の問題（正解が未入力など）があるセットは出題できない
            const cached = val.startsWith('set:') ? [this.localSetsCache[val.slice(4)]]
                : ((this.localProgramsCache[val.slice(5)] || {}).playlist || []);
            if (!this.checkPlayable(cached)) return;

            // スライドショーのセットは、問題が自動で流れる（司会者なしの自動進行 auto_host.js）
            const one = val.startsWith('set:') ? this.localSetsCache[val.slice(4)] : null;
            if (this._forcedMode === 'auto' && isSlide()) {
                window.App.AutoHost.start(JSON.parse(JSON.stringify(one)));
                return;
            }

            // 読込画面で選んだ出題の進め方（このセッションだけ有効）
            this._showBridge = document.getElementById('studio-opt-show-bridge')?.checked !== false;
            this._shuffleOverride = document.getElementById('studio-opt-shuffle')?.checked === true;

            // PC: 出題の操作（番組を開始/次へ…）は別タブで行う — このタブは
            // メニューに戻す。タッチ端末（isUnifiedMode）はタブを分けない。
            if (!window.App.isUnifiedMode && this.openHostTab(val)) return;

            this.loadSelection(val);
        };
    },

    // 読込画面で選んだセット/プログラムを、同じルームのまま別タブの出題者
    // 画面で開く（host_core.js の ?hostLoad= で startHandoff が受け取る）。
    // 開けたら true — ポップアップがブロックされた時はこのタブで続ける。
    openHostTab: function (val) {
        const code = App.State.currentRoomId;
        if (!code) return false;
        const params = new URLSearchParams({
            hostLoad: code,
            sid: App.State.currentShowId || '',
            src: val,
            bridge: this._showBridge ? '1' : '0',
            shuffle: this._shuffleOverride ? '1' : '0',
            solo: this._forcedMode === 'solo' ? '1' : '0'
        });
        let win = null;
        try { win = window.open(`${window.location.origin}${window.location.pathname}?${params.toString()}`, `qc_host_${code}`); } catch (e) { win = null; }
        if (!win) {
            App.Ui.showToast('別タブを開けなかったので、このタブで進めます（ポップアップが止められている）');
            return false;
        }
        // このタブはルームから手を離してメニューへ（host_ended は送らない —
        // ルームは別タブがそのまま使う）
        window.db.ref(`rooms/${code}/players`).off();
        App.State.currentRoomId = null;
        App.State.currentQIndex = 0;
        App.State.currentPeriodIndex = 0;
        App.Data.studioQuestions = [];
        this.isQuick = false;
        App.Dashboard.enter();
        App.Ui.showToast('出題の操作画面を別タブで開きました');
        return true;
    },

    // セット（プログラムなら全セット）に未完成の問題が無いか。あれば
    // 足りないものを出して false（出題させない）
    checkPlayable: function (sets) {
        if (!App.QuizCheck) return true;
        const msgs = [];
        (sets || []).forEach(set => {
            if (!set) return;
            // 問題が1つも無いセットは始められない（始めても「第1問 開始」から進まなかった）
            const n = Array.isArray(set.questions) ? set.questions.length : Object.keys(set.questions || {}).length;
            if (!n) { msgs.push(`【${set.title || 'セット'}】
問題がまだありません`); return; }
            const bad = App.QuizCheck.incompleteIn(set.questions || []);
            if (bad.length) msgs.push(`【${set.title || 'セット'}】\n${App.QuizCheck.describe(bad)}`);
        });
        if (!msgs.length) return true;
        window.App.Dialog.alert(`未完成の問題があるため、このセットは出題できません。\n問題作成で完成させてから、もう一度読み込んでください。\n\n${msgs.join('\n\n')}`);
        return false;
    },

    // 別タブ側: 読込画面で選ばれた内容でルームを引き継いで、すぐ読み込む
    startHandoff: function (opts) {
        this._handoff = opts;
        App.State.reuseRoomId = opts.room;
        this.startRoom(false);
    },

    loadSelection: function (val) {
        const btn = document.getElementById('studio-load-program-btn');
        const showId = App.State.currentShowId;
        const setBusy = (busy) => {
            if (!btn) return;
            btn.disabled = busy;
            btn.textContent = busy ? '読み込み中' : 'この内容で始める';
        };
        const isHandoff = !!this._handoff;

        // Always fetch fresh from Firebase so eye-toggle / design changes are reflected
        // even if the studio cache was loaded before the user saved in セットデザイン
        const applyAndFinalize = () => {
            document.getElementById('studio-loader-ui').classList.add('hidden');
            this._syncBackLabel();
            this.renderTimeline();
            const btnMain = document.getElementById('btn-phase-main');
            btnMain.textContent = "番組を開始";
            btnMain.classList.remove('hidden');
            btnMain.className = 'btn-block btn-large-action action-ready';
            btnMain.onclick = null;
            btnMain.onclick = () => {
                // 別タブで開いた時は、ボタンを押した瞬間（ブラウザが新しい
                // タブを許可するタイミング）にモニターを開く
                if (isHandoff) this.openMonitorTab();
                try { this.setupPeriod(0); } catch (e) { window.App.Dialog.alert("開始エラー: " + e.message); }
            };
            this.syncMainButton();
            if (!isHandoff) this.openMonitorTab();
            // 「番組を開始」の前から、待合室（部屋コード・QR・招待リンク）を出す
            try { if (window.App.HostLobby) window.App.HostLobby.sync(); } catch (e) { /* noop */ }
        };

        if (val.startsWith('set:')) {
            const key = val.slice(4);
            setBusy(true);
            window.db.ref(`saved_sets/${showId}/${key}`).once('value').then(snap => {
                setBusy(false);
                const freshSet = snap.val();
                if (!freshSet) { window.App.Dialog.alert('セットデータが見つかりません'); return; }
                freshSet.key = key;
                if (this.localSetsCache) this.localSetsCache[key] = freshSet;
                if (!this.checkPlayable([freshSet])) return;
                App.Data.periodPlaylist = [freshSet];
                applyAndFinalize();
            });
        } else if (val.startsWith('prog:')) {
            const key = val.slice(5);
            setBusy(true);
            window.db.ref(`saved_programs/${showId}/${key}`).once('value').then(snap => {
                setBusy(false);
                const freshProg = snap.val();
                if (!freshProg) { window.App.Dialog.alert('番組のデータが見つかりません'); return; }
                if (this.localProgramsCache) this.localProgramsCache[key] = freshProg;
                App.Data.periodPlaylist = freshProg.playlist || [];
                if (App.Data.periodPlaylist.length === 0) {
                    window.App.Dialog.alert('この番組にはセットが入っていません。');
                    return;
                }
                if (!this.checkPlayable(App.Data.periodPlaylist)) return;
                applyAndFinalize();
            });
        }
    },

    // 問題をルームへ送る。背景画像は全問題で同じなので images に1回だけ
    // 書き、問題側は参照だけにする（App.SetImages）— 画像を問題数分
    // 複製して送ると数MBになり、モニターの表示が止まったように遅れる。
    // viewer は images を先に受け取れるよう、questions より先に書く。
    // 一問一答の「読み上げ」— ルームには問題文を送らない（モニター・解答者の端末から先読みできないように）。
    // 司会者の画面は App.Data.studioQuestions（問題文あり）を使う
    readAloudOn: function (q) {
        const RE = window.App.RuleEngine;
        return !!(RE && RE.readAloud && q && RE.readAloud(App.Data.currentConfig, { qType: q.type }));
    },
    // 早押しで、出題のボタンを押すと早押しが始まる問題か（パネル・数字の順番は中で別に進む）
    buzzWaits: function (q) {
        return (App.Data.currentConfig || {}).mode === 'buzz' && !!q && q.type !== 'numgame' && !(window.App.PanelBoard && window.App.PanelBoard.is(q));
    },
    roomQText: function (q) { return this.readAloudOn(q) ? null : q.q; },

    syncRoomQuestions: function (roomId) {
        const packed = App.SetImages.pack(App.Data.studioQuestions);
        packed.questions = packed.questions.map(q => this.readAloudOn(q) ? { ...q, q: '' } : q)
            .map(q => (q && /^assoc/.test(q.type || '')) ? { ...q, q: App.assocQ(q) } : q);
        window.db.ref(`rooms/${roomId}/images`).set(packed.images.length ? packed.images : null);
        // セットが変わると images の中身も入れ替わる — プレイヤー側の効果音
        // キャッシュ（player.js resolvePlayerSounds）を区別するための版番号
        window.db.ref(`rooms/${roomId}/config/mediaVer`).set(Date.now());
        window.db.ref(`rooms/${roomId}/questions`).set(packed.questions);
    },

    // 一斉解答の「解答オープン」ボタン（メインボタンの下）— onClick を
    // 渡すと表示、null で非表示。
    setOpenAnswersButton: function (onClick, label) {
        const btn = document.getElementById('console-btn-open-answers');
        if (!btn) return;
        if (onClick) btn.textContent = label || '先に解答オープン';
        // 出た直後の1.2秒は押しても何もしない（進行ボタンの続けての押し間違いで、先に正解が出ないように）
        if (onClick && btn.classList.contains('hidden')) btn._shownAt = Date.now();
        btn.classList.toggle('hidden', !onClick);
        btn.onclick = onClick ? (e) => { e.preventDefault(); if (Date.now() - (btn._shownAt || 0) < 1200) return; if (e.isTrusted && this.correctEarly() && !this.armCorrect(btn, 'もう一度押す')) return; onClick(); } : null;
    },

    // 問題の順番をシャッフルするか — 読込画面で選んだ値があればそれ、
    // 無ければ（クイックスタート等）セット作成時の設定
    shouldShuffleOrder: function (config) {
        if (typeof this._shuffleOverride === 'boolean') return this._shuffleOverride;
        return !!(config && config.shuffleQuestions === true);
    },

    // ブリッジスライド（第○問）の文言 — 問題ごとの文言が無ければ「第N問」
    // 配点「賭ける」が使える今のルールか
    isBetting: function () {
        const RE = window.App.RuleEngine, conf = App.Data.currentConfig || {};
        return !!RE && conf.scoreType === 'bet' && RE.can('scoreBet', RE.context(conf, App.Data.studioQuestions)).ok;
    },
    // この問題で賭けた点（players/{id}/bet = { q: 問題の番号, v: 点 }。前の問題の分は数えない）
    betOf: function (p) {
        const b = p && p.bet;
        return b && typeof b === 'object' && b.q === App.State.currentQIndex ? (Number(b.v) || 0) : null;
    },
    // 賭ける時間: 何人が賭けたかを主ボタンの上に出す
    renderBetCount: function () {
        const btn = document.getElementById('console-btn-phase-main') || document.getElementById('btn-phase-main');
        if (!btn || this.currentStepId !== 1 || !this.isBetting()) { document.getElementById('hc-bet')?.remove(); return; }
        let box = document.getElementById('hc-bet');
        if (!box) { box = document.createElement('div'); box.id = 'hc-bet'; btn.parentNode.insertBefore(box, btn); }
        const ps = Object.values(App.Data.players || {}).filter(p => p && p.isAlive !== false && !p.cleared);
        const done = ps.filter(p => this.betOf(p) !== null);
        box.innerHTML = `<span>賭けた人</span><b>${done.length} / ${ps.length}</b>`;
    },

    qNumLabel: function (q) {
        return (q && q.qNumText) || `第${this.qNo()}問`;
    },
    // 今の問題の番号（「最初の番号」のずれを足す。i を渡せばその問題）
    qNo: function (i) {
        const idx = i === undefined ? (App.State.currentQIndex || 0) : i;
        return window.App.RuleEngine.qNo(idx, (App.Data.currentConfig || {}).qNumBase);
    },

    renderTimeline: function () {
        const area = document.getElementById('studio-period-timeline');
        area.innerHTML = '';
        App.Data.periodPlaylist.forEach((item, i) => {
            const btn = document.createElement('button');
            const isActive = (i === App.State.currentPeriodIndex);
            btn.className = `btn-block ${isActive ? 'btn-info' : 'btn-dark'}`;
            if (item.type === 'container') {
                const optCount = (item.options || item.items || []).length;
                btn.textContent = `${i + 1}: ${item.title} (${optCount}択)`;
            } else {
                btn.textContent = `${i + 1}セット目: ${item.title} [${this.translateMode(item.config?.mode || 'normal')}]`;
            }
            btn.style.textAlign = 'left';
            btn.onclick = () => this.setupPeriod(i);
            area.appendChild(btn);
        });
    },

    setupPeriod: function (index) {
        console.log("Setup Period:", index);
        if (index === 0) this._eliminationDone = {}; // 番組を最初から — 足切りもやり直す
        if (!App.Data.periodPlaylist || App.Data.periodPlaylist.length === 0) {
            window.App.Dialog.alert("出題するセットがありません。先にセットを読み込んでください。");
            return;
        }

        const item = App.Data.periodPlaylist[index];
        if (!item) {
            window.App.Dialog.alert(`エラー: セット番号[${index}]のデータが見つかりません。`);
            return;
        }

        // --- Container (Multi) handling ---
        if (item.type === 'container') {
            App.State.currentPeriodIndex = index;
            this.showContainerSelection(index);
            return;
        }

        App.State.currentPeriodIndex = index;
        if (!item.progSettings) item.progSettings = { showRankingAfter: false, eliminationMode: 'none' };

        // Always run shuffleQuestions to apply per-question choice shuffling (q.shuffle flag).
        // The global config.shuffleQuestions only controls question ORDER randomization.
        // 画像・音声は参照（'@img:N'）のまま扱い、最後に元へ戻す —
        // shuffleQuestions() は問題を JSON で丸ごとコピーするので、先に
        // 戻すと数MBの音声が問題数分複製されてしまう（App.SetImages）。
        const media = App.SetImages.pack(App.SetImages.unpack(item.questions || [], item.images));
        let qs = media.questions;
        // Apply per-question choice shuffling (based on each q.shuffle flag)
        qs = this.shuffleQuestions(qs);
        // If global question order shuffle is enabled, randomize the question order too
        // （読込画面のチェックがあればそちらを優先）
        if (this.shouldShuffleOrder(item.config)) {
            qs = this.shuffleArray([...qs]);
        }
        App.Data.studioQuestions = App.SetImages.unpack(qs, media.images).map(q => (q && /^assoc/.test(q.type || '')) ? { ...q, q: App.assocQ(q) } : (App.PanelBoard ? App.PanelBoard.asGrid(q, item.config || {}) : q)); // 連想の問題文をそろえる・一覧の多答はマス目で（2026-12-29）
        App.Data.currentConfig = this.applyForcedMode(App.Config.upgradeBuzz(item.config || { mode: 'normal' }));
        App.Data.currentConfig.periodTitle = item.title || "Untitled";
        // 同じ部屋で次のセットへ（点数を引き継ぐ）: 最初の番号は前の続き、早押しどうしならルールも前のまま（待合室の「このセット」で変えられる）
        //   番組の2つ目からのセットは、番組の中の続きなので番号は1から（今まで通り）
        this._contBase = 0;
        App.Data.currentConfig.qNumBase = 0;
        const carryNext = index === 0 ? App.State.carryNext : null;
        App.State.carryNext = null;
        if (carryNext) {
            this._contBase = Number(carryNext.qNumBase) || 0;
            App.Data.currentConfig.qNumBase = this._contBase;
            if (carryNext.buzz && App.Data.currentConfig.mode === 'buzz') Object.assign(App.Data.currentConfig, carryNext.buzz);
        }
        App.State.currentQIndex = 0;
        // 解答者の待合室に出すルールの札（rule_card.js）
        App.RuleCard.stamp(App.Data.currentConfig, App.Data.studioQuestions);

        const roomId = App.State.currentRoomId;
        if (!roomId) {
            window.App.Dialog.alert("エラー: 部屋IDが取得できません。再起動してください。");
            return;
        }

        // Firebase Sync
        window.db.ref(`rooms/${roomId}/config`).set(App.Data.currentConfig);
        this.syncRoomQuestions(roomId);
        // The viewer only re-renders on a `status` change (its `config`
        // listener just updates a local copy silently) — without this, it
        // keeps showing the generic "QuizCraft" placeholder from room
        // creation until 開始する next touches `status`, so the real title
        // only appears one step later than it should.
        window.db.ref(`rooms/${roomId}/status`).update({ programTitle: App.Data.currentConfig.periodTitle, switching: null, qNumBase: App.Data.currentConfig.qNumBase || null });

        // UI Prep
        document.getElementById('studio-standby-panel').classList.add('hidden');
        document.getElementById('studio-execution-grid').classList.remove('hidden');

        // Optional Panel logic
        const panelCtrl = document.getElementById('studio-panel-control');
        if (panelCtrl) {
            if (item.config && item.config.gameType === 'panel') {
                panelCtrl.classList.remove('hidden');
                this.renderPanelControl();
            } else {
                panelCtrl.classList.add('hidden');
            }
        }

        this.renderTimeline();
        this.resetSurvival();

        if (item.config && item.config.mode === 'solo') {
            document.getElementById('studio-solo-info')?.classList.remove('hidden');
            this.startSoloState(item.config);
        } else {
            document.getElementById('studio-solo-info')?.classList.add('hidden');
        }

        this.revealedMultiIndices = {};
        this.isTurnOrderConfirmed = false;
        this.turnSetupDismissed = false;
        this.inPreSetup = false;
        this.bjUsedCards = []; // Reset blackjack used cards for new set
        this.bjPickedHistory = []; // Reset blackjack picked history for new set
        this.clearTimeLimit();
        this.resetTimerPool();

        // Reset bjTotal and bjCardHistory for all players if this is a blackjack set
        const hasBlackjack = (App.Data.studioQuestions || []).some(q => q.type === 'blackjack');
        if (hasBlackjack && roomId) {
            window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
                const players = snap.val() || {};
                const updates = {};
                Object.keys(players).forEach(pid => {
                    updates[`${pid}/bjTotal`] = 0;
                    updates[`${pid}/bjCardHistory`] = [];
                });
                if (Object.keys(updates).length) window.db.ref(`rooms/${roomId}/players`).update(updates);
            });
        }

        // Turn/Solo: show player selection screen BEFORE the title/quiz starts
        if (App.Data.currentConfig.mode === 'turn' || App.Data.currentConfig.mode === 'solo') {
            this.showPreQuizSetup();
        } else {
            this.setStep(0);
        }
    },

    // 連想: ヒントを◯秒ごとに自動で開く（1つ目は問題を出して少し後）。押した人が答えている間は待つ
    _hintAuto: function (stepId) {
        clearInterval(this._hintTimer);
        this._hintTimer = null;
        const sec = Number((App.Data.currentConfig || {}).hintAutoSec) || 0;
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
        // 順番は、ヒント自動でなくても1つ目を開いて始める（前は1人目がヒント0で答えることになった 2026-12-20 F11）
        const turnFirst = (App.Data.currentConfig || {}).mode === 'turn';
        if ((!sec && !turnFirst) || stepId !== 2 || !q || !String(q.type || '').startsWith('assoc')) return;
        const total = (q.c || []).length;
        const openNext = () => {
            if (this.currentStepId !== 2) { clearInterval(this._hintTimer); return; }
            const open = this.revealedMultiIndices || {};
            const i = Array.from({ length: total }, (_, k) => k).find(k => !open[k]);
            if (i === undefined) { clearInterval(this._hintTimer); return; }
            this.toggleMultiAnswer(i);
        };
        // 1つ目は問題を読んでから（前は問題と同時に開いた 2026-12-20 F11）
        const qAt = App.State.currentQIndex;
        setTimeout(() => { if (this.currentStepId === 2 && App.State.currentQIndex === qAt && !Object.values(this.revealedMultiIndices || {}).some(Boolean)) openNext(); }, 1500);
        if (!sec) return;
        let left = sec;
        // 次のヒントまでの残りを、司会者のボタンとモニターに出す（出ていなかった — テスター79）
        const roomId = App.State.currentRoomId;
        let lastAt;
        const show = (on) => {
            const btn = document.querySelector('#host-control-view .mans-hint-next');
            if (btn) btn.textContent = btn.textContent.replace(/（あと\d+秒）$/, '') + (on ? `（あと${left}秒）` : '');
            const at = on ? Date.now() + left * 1000 : null;
            const was = lastAt !== null && lastAt !== undefined;
            if (roomId && (on !== was || (on && Math.abs(at - lastAt) > 1500))) {
                lastAt = at;
                window.db.ref(`rooms/${roomId}/status/hintNextAt`).set(at);
            }
        };
        this._hintTimer = setInterval(() => {
            if (this.currentStepId !== 2) { show(false); return; }
            // 答えている間は止める。終わったら次のヒントまで、また最初から数える（前は解答中も数えていて、外した直後に開いた）
            if (this.buzzWinner) { left = sec; show(false); return; }
            // 1つ目が開くまでは数えない（2つ目が1つ目のすぐ後に開かないように）
            if (!Object.values(this.revealedMultiIndices || {}).some(Boolean)) { left = sec; return; }
            const open = this.revealedMultiIndices || {};
            if (Array.from({ length: total }, (_, k) => k).every(k => open[k])) { show(false); return; }
            left -= 1;
            if (left > 0) { show(true); return; }
            left = sec;
            openNext();
            show(true);
        }, 1000);
    },

    setStep: function (stepId) {
        this._stepAt = Date.now(); // 段が変わった時刻 — 直後の2度押しを止める（syncMainButton・hc-judge）
        // 参加者が0人のまま第1問を始めようとした時は、確かめてから（お試し・テストは仮の参加者が後から入るので聞かない）
        if (stepId === 1 && (App.State.currentQIndex || 0) === 0 && !this._zeroStartOk && !window.__isTrial && !window.__qcSkipZeroCheck
            && Object.keys(App.Data.players || {}).length === 0 && window.App.Dialog) {
            window.App.Dialog.confirm('参加者がまだいません。このまま第1問を始めますか？', { title: '参加者0人', ok: 'このまま始める', cancel: '待つ' })
                .then(yes => { if (yes) { this._zeroStartOk = true; this.setStep(1); } });
            return;
        }
        if (stepId <= 2) this._noteShownQ = null; // 解説を出した印も問題ごと
        if (stepId === 1 || stepId === 2) this._rpShownQ = null; // 順位予想の「下から1つずつ」の開いた数は問題ごと
        // 問題を出したら、前の場面のお知らせ（「答える順番を確定しました」など）は片づける（問題の画面まで残っていた 2026-12-25 朝）
        if (stepId === 2) document.querySelectorAll('#toast-container .toast-msg').forEach(el => el.remove());
        // 順位予想で当たりを本番で入れる時は、正解を出す前に司会者が入れる（rank_pick.js）
        if (stepId === 5 && window.App.RankPick && window.App.RankPick.needsResult) {
            const rq = (App.Data.studioQuestions || [])[App.State.currentQIndex];
            if (window.App.RankPick.needsResult(rq)) {
                window.App.RankPick.askResult(rq, App.State.currentQIndex).then(ok => { if (ok) this.setStep(5); });
                return;
            }
        }
        this.currentStepId = stepId;
        ['console-btn-phase-main', 'console-btn-open-answers'].forEach(id => this.disarmCorrect(document.getElementById(id)));
        this._hintAuto(stepId);
        // 順位予想のヒット＆ブロー「順番」: 今の番とこれまでの予想（rank_pick.js hostHb）
        setTimeout(() => { try { if (window.App.RankPick && window.App.RankPick.hostHb) { window.App.RankPick.hostHb(); window.App.RankPick.hostHbOrderSetup(); } } catch (e) { console.warn('hb turn', e); } }, 0); // 第1問の前は「答える順番を決める」も
        if (stepId !== 4) document.getElementById('hc-flip')?.remove();
        if (stepId !== 1) document.getElementById('hc-bet')?.remove();
        this.setOpenAnswersButton(null); // 解答オープンは一斉解答の出題中/正解表示後だけ
        this.clearTimeLimit(); // Always clear any running time limit timer on step change
        document.getElementById('turn-order-setup')?.remove(); // Cleanup turn setup UI
        // 問題を出す時は、上の札を描く前に「正解を表示した」印を消す（前は前の問題の印が残ったまま描き、問題を出した瞬間に「正解 公開中」が点いていた）
        if (stepId === 2) { this._correctShown = false; this._answersOpened = false; }
        this.updateStudioStatus(stepId); // Sync Status Indicators
        this.updateNextPreview(); // Update preview when step changes

        const btnMain = document.getElementById('btn-phase-main');
        const subControls = document.getElementById('studio-sub-controls');

        // Reset main button state (crucial if switching from Turn Mode where it might be disabled)
        if (btnMain) {
            btnMain.className = 'btn-block btn-large-action';
            btnMain.classList.remove('hidden');
            btnMain.disabled = false;
            btnMain.style.opacity = '1';
            btnMain.style.pointerEvents = 'auto';
            btnMain.style.cursor = 'pointer';
            btnMain.style.filter = 'none';
        }

        if (subControls) subControls.classList.add('hidden');

        // Hide title banner on any step change (it's only shown in Step 0)
        const existingBanner = document.getElementById('studio-title-banner');
        if (existingBanner && stepId !== 0) existingBanner.classList.add('hidden');

        // Sync Console Button
        const mobBtnMain = document.getElementById('console-btn-phase-main');
        if (mobBtnMain) {
            mobBtnMain.className = btnMain.className;
        }

        const isStandby = (stepId === 0 || stepId === 1);
        this.toggleUIForStandby(isStandby);

        // Hide console card during title display (Step 0) for a clean look
        const consoleCard = document.querySelector('.console-card-wrapper');
        if (consoleCard) consoleCard.style.display = (stepId === 0) ? 'none' : '';

        // Hide Q number header + status indicators during Step 0
        const statusWrapper = document.getElementById('studio-status-wrapper');
        if (statusWrapper) statusWrapper.style.display = (stepId === 0) ? 'none' : '';

        // Hide sub-controls label row during Step 0
        const subStepRow = document.getElementById('studio-sub-controls');
        if (subStepRow) subStepRow.classList.toggle('hidden', stepId === 0);

        const ansArea = document.getElementById('studio-player-answers');
        const statsArea = document.getElementById('studio-answer-stats');
        if (ansArea) ansArea.classList.toggle('hidden', stepId < 2 || stepId > 6);
        if (statsArea) statsArea.classList.toggle('hidden', stepId !== 2);

        // --- Production: Visual feedback on phase change ---
        const mainArea = document.querySelector('.studio-main-area');
        if (mainArea) {
            mainArea.classList.add('phase-change');
            setTimeout(() => mainArea.classList.remove('phase-change'), 400);
        }
        if (btnMain) {
            btnMain.classList.add('anim-beat');
            setTimeout(() => btnMain.classList.remove('anim-beat'), 300);
        }

        const stepsJA = ['待機', '出題', '解答受付', '締め切り', '解答表示', '正解発表', '判定', '結果'];
        const stepEl = document.getElementById('studio-step-display');
        if (stepEl) stepEl.textContent = stepsJA[stepId] || "UNKNOWN";

        const qCount = App.Data.studioQuestions ? App.Data.studioQuestions.length : 0;
        document.getElementById('studio-q-num-display').textContent = `${(App.State.currentQIndex || 0) + 1}/${qCount}`;

        const modeEl = document.getElementById('studio-mode-display');
        if (modeEl && App.Data.currentConfig) modeEl.textContent = this.translateMode(App.Data.currentConfig.mode);

        let q = App.Data.studioQuestions[App.State.currentQIndex];
        // スライドショーの「正解の発表: なし」— 第◯問（最初の問題の前の1回だけ残す）・解答・正解の画面をはさまず、問題だけを続けて出す
        if (q && this._slideNoReveal()) q = Object.assign({}, q, { isQNumHidden: q.isQNumHidden || (App.State.currentQIndex || 0) > 0, isAnsHidden: true, isResHidden: true });
        if (!q && stepId !== 0) {
            console.error("setStep: Question not found for index", App.State.currentQIndex);
            // Allow Step 0 (Standby) to proceed even if Q is logic is tricky
            // If truly no Q, we might just return, but Step 0 normally handles 'title' display
            return;
        }

        const roomId = App.State.currentRoomId;
        const syncBadge = document.getElementById('studio-player-sync-status');

        switch (stepId) {
            case 0: // タイトル表示
                const currentSet = App.Data.periodPlaylist[App.State.currentPeriodIndex];
                const pTitle = currentSet.title;
                const firstQ = App.Data.studioQuestions[0] || {};

                // Update Simple UI Status
                const stepDisplay = document.getElementById('studio-step-display');
                if (stepDisplay) stepDisplay.textContent = "WAITING / " + pTitle;

                // Show Title Banner above Main Button
                let titleBanner = document.getElementById('studio-title-banner');
                if (!titleBanner) {
                    titleBanner = document.createElement('div');
                    titleBanner.id = 'studio-title-banner';
                    titleBanner.style.cssText = 'background:#ff9800; color:#000; font-weight:900; font-size:1.1em; padding:12px 20px; border-radius:8px; text-align:center; margin-bottom:10px; border:2px solid #f57c00;';
                    btnMain.parentNode.insertBefore(titleBanner, btnMain);
                }
                titleBanner.textContent = `タイトル表示中`;
                titleBanner.classList.remove('hidden');

                // If it's Q1 with title, check if Title should be shown
                if (App.State.currentQIndex === 0) {
                    if (firstQ.isTitleHidden) {
                        titleBanner.classList.add('hidden');
                        this.setStep(1); // Skip Title, go to Q Number
                        return;
                    }
                    if (firstQ.prodDesign) {
                        this.renderProductionMonitor('title', firstQ);
                    } else {
                        this.renderMonitorMessage("", pTitle);
                    }
                } else {
                    this.renderMonitorMessage("", pTitle);
                }

                btnMain.textContent = `第${this.qNo()}問 開始`;
                btnMain.onclick = () => {
                    // Hide title banner when moving to Q Number step
                    const banner = document.getElementById('studio-title-banner');
                    if (banner) banner.classList.add('hidden');
                    this.setStep(1); // Go to Q Number Step (not Step 2!)
                };
                btnMain.classList.add('action-ready');
                syncBadge.textContent = "WAITING";
                syncBadge.style.background = "#333";

                document.getElementById('studio-execution-grid').classList.remove('hidden');
                this.updateMonitorScaling();
                this.updateNextPreview();
                this.resetPlayerStatus();
                window.db.ref(`rooms/${roomId}/status`).update({
                    step: 'standby',
                    qIndex: App.State.currentQIndex,
                    programTitle: pTitle,
                    switching: null,
                    turnIndex: (App.Data.currentConfig.mode === 'turn' || App.Data.currentConfig.mode === 'solo') ? this.turnIndex : null
                });

                // ★ Turn/Solo Mode: Show order/challenger setup UI on Q1
                if ((App.Data.currentConfig.mode === 'turn' || App.Data.currentConfig.mode === 'solo') && App.State.currentQIndex === 0) {
                    this.renderTurnOrderSetup(btnMain);
                }
                break;

            case 1: // 出題準備 (Question Number Slide)
                // 配点「賭ける」— 見出し（無ければ第◯問）だけ見せて、解答者が賭ける。この段は飛ばさない
                const betting = this.isBetting();
                // 読込画面で「第○問を表示する」を外した時も飛ばす
                if (!betting && (q.isQNumHidden || this._showBridge === false)) {
                    this.setStep(2);
                    return;
                }

                // Update Simple UI Status
                if (document.getElementById('studio-step-display')) {
                    document.getElementById('studio-step-display').textContent = "Q." + (App.State.currentQIndex + 1) + " 準備中";
                }

                // 早押しは、押すと解答者の早押しボタンも出ることを名前で（2026-12-31 持ち主「早押しボタンが出てない状況で読み上げてしまった」）
                btnMain.textContent = !this.buzzWaits(q) ? "問題を表示する" : this.readAloudOn(q) ? "早押しを出す" : "問題と早押しを出す";
                btnMain.classList.add('action-ready');
                btnMain.onclick = () => this.setStep(2);
                syncBadge.textContent = "準備中";
                syncBadge.style.background = "rgba(255, 215, 0, 0.2)";

                if (q.prodDesign) {
                    this.renderProductionMonitor('qnumber', q);
                } else {
                    this.renderMonitorMessage("", this.qNumLabel(q));
                }

                if (betting) { syncBadge.textContent = "賭ける時間"; this.renderBetCount(); }
                window.db.ref(`rooms/${roomId}/status`).update({
                    step: 'reveal_q_num',
                    qIndex: App.State.currentQIndex,
                    qNumLabel: this.qNumLabel(q),
                    bet: betting || null,
                    betTitle: betting ? (q.title || null) : null,
                    turnIndex: (App.Data.currentConfig.mode === 'turn' || App.Data.currentConfig.mode === 'solo') ? this.turnIndex : null
                });
                break;

            case 2: // 出題中 (Question Display)
                this._nrJudged = null; // 正解の発表なし: この問題でもう判定したかの印
                // 正解表示・結果発表をそれぞれ済ませたかの印（どの解答権でも、この問題の分を新しく）
                this._answersOpened = false;
                this._correctShown = false;
                // この問題で入った点を「得点の画面」で出すため、出題した時の点を控える
                this._scoresShown = false;
                this._qStartScores = {};
                Object.entries(App.Data.players || {}).forEach(([pid, pl]) => { if (pl) this._qStartScores[pid] = pl.periodScore || 0; });
                // Update Simple UI Status
                if (document.getElementById('studio-step-display')) {
                    document.getElementById('studio-step-display').textContent = "Q." + (App.State.currentQIndex + 1) + " 解答中";
                }

                const currentQ = App.Data.studioQuestions[App.State.currentQIndex];
                // 数字予想は1問の中でゲームを最後まで進める（専用の進行）
                if (currentQ.type === 'numgame') {
                    this.startNumGame(currentQ);
                    break;
                }
                // パネル指名モード（panel_board.js）もパネルが全部開くまで1問の中で進める
                if (window.App.PanelBoard && window.App.PanelBoard.is(currentQ)) {
                    this.startPanelBoard(currentQ);
                    break;
                }
                if (!currentQ.prodDesign) {
                    this.renderQuestionMonitor(currentQ); // Fallback standard
                } else {
                    this.renderProductionMonitor('question', currentQ);
                }

                const isBuzz = (App.Data.currentConfig.mode === 'buzz');
                const isTurn = (App.Data.currentConfig.mode === 'turn');
                const isSolo = (App.Data.currentConfig.mode === 'solo');

                if (isBuzz) {
                    // Buzz Mode: Start IMMEDIATELY
                    btnMain.textContent = "正解を表示";
                    btnMain.classList.remove('action-ready');
                    btnMain.classList.add('action-next');
                    btnMain.onclick = () => this.setStep(5); // Go to Answer

                    syncBadge.textContent = "BUZZ OPEN";
                    syncBadge.style.background = "#e74c3c";

                    // Use 'answering' step so Player.js shows the buzz button logic
                    window.db.ref(`rooms/${roomId}/status`).update({
                        step: 'answering',
                        qIndex: App.State.currentQIndex,
                        qText: this.roomQText(currentQ),
                        isBuzzActive: true, // Active immediately
                        // 問題文の文字送り（H7）— モニターがこの時刻から1文字ずつ出し、押した所で止めて「／」
                        //   読み上げ（問題文を画面に出さない）の時は文字送りしない
                        typeAt: Number(App.Data.currentConfig.typeCps) > 0 && /^free/.test(currentQ.type || '') && !this.readAloudOn(currentQ) ? firebase.database.ServerValue.TIMESTAMP : null,
                        typeCps: Number(App.Data.currentConfig.typeCps) > 0 && /^free/.test(currentQ.type || '') && !this.readAloudOn(currentQ) ? Number(App.Data.currentConfig.typeCps) : null,
                    });

                    // Start time limit for buzz mode too
                    this.startTimeLimit(roomId);

                } else if (isTurn || isSolo) {
                    // Turn/Solo Mode: Only the current turn player can answer
                    // Ensure turnIndex is valid
                    if (this.turnIndex >= this.turnOrder.length) this.turnIndex = 0;
                    // 脱落・勝ち抜けした人の番は飛ばす
                    if (isTurn) this.turnIndex = this._nextEligibleTurnIndex(this.turnIndex, true);
                    // 回し方「最初の人: 点の低い人」— 毎問、点の一番低い人から（同じ点なら、いつもの順で先の人）
                    if (isTurn && (App.Data.currentConfig || {}).turnFirst === 'low') this.turnIndex = this._lowestTurnIndex(this.turnIndex);
                    this._turnQStart = this.turnIndex;

                    const turnPlayerId = this.turnOrder[this.turnIndex];
                    const turnPlayerName = (App.Data.players && App.Data.players[turnPlayerId])
                        ? App.Data.players[turnPlayerId].name : '---';

                    btnMain.textContent = "正解を表示";
                    btnMain.classList.remove('action-ready');
                    btnMain.classList.add('action-next');
                    btnMain.onclick = () => this.setStep(5);

                    if (isSolo) {
                        syncBadge.textContent = `チャレンジャー: ${turnPlayerName}`;
                        syncBadge.style.background = "#c9a24a"; // Solid purple
                    } else {
                        syncBadge.textContent = `解答者: ${turnPlayerName}`;
                        syncBadge.style.background = "rgba(201, 162, 74, 0.3)";
                    }

                    // Show turn info on sub-info area
                    const info = document.getElementById('studio-sub-info');
                    if (info) {
                        info.classList.remove('hidden');
                        if (isSolo) {
                            info.innerHTML = `<span style="color:#c9a24a; font-weight:bold;"><i class="fas fa-crown"></i> ソロチャレンジ中: ${turnPlayerName}</span>`;
                        } else {
                            info.innerHTML = `<span style="color:#c9a24a; font-weight:bold;">順番: ${turnPlayerName}（${this.turnIndex + 1}/${this.turnOrder.length}）</span>`;
                        }
                    }

                    const bjUpdate = {};
                    if (currentQ.type === 'blackjack') {
                        const curTotal = (App.Data.players && App.Data.players[turnPlayerId] && App.Data.players[turnPlayerId].bjTotal) || 0;
                        bjUpdate.bjCards = currentQ.c || [];
                        bjUpdate.bjTarget = currentQ.target || 21;
                        bjUpdate.bjUsedCards = this.bjUsedCards || [];
                        bjUpdate.bjCurrentTotal = curTotal;
                        bjUpdate.bjPickedHistory = this.bjPickedHistory || [];
                    }
                    window.db.ref(`rooms/${roomId}/status`).update({
                        step: 'reveal_q',
                        qIndex: App.State.currentQIndex,
                        qText: this.roomQText(currentQ),
                        currentAnswerer: turnPlayerId,
                        currentAnswererName: turnPlayerName,
                        turnIndex: this.turnIndex, // Sync turn status
                        isTurnMode: true,
                        ...bjUpdate
                    });

                    // Start time limit for turn/solo mode
                    this.startTimeLimit(roomId);
                    if (isTurn) this.startAnswerTimer(turnPlayerId);

                } else {
                    // Normal Mode (Unified Flow: Question -> Answer -> Result)
                    // 一斉解答は「解答オープン」と「正解を表示」のどちらを
                    // 先に押すかを出題者がその場で選べる。
                    this._answersOpened = false;
                    this._correctShown = false;
                    // 番組の定番は「みんなの解答をオープン → 正解発表」— 一斉は「解答を表示」を先に押すボタンに。
                    //   正解を先に出したい時のために、下に小さく「先に正解を表示」
                    if (App.Data.currentConfig.mode === 'normal' && !q.isResHidden) {
                        btnMain.textContent = "解答オープン";
                        btnMain.onclick = () => this.setStep(4);
                        this.setOpenAnswersButton(() => this.setStep(5), '先に正解を表示');
                    } else {
                        btnMain.textContent = this._correctLabel(q);
                        btnMain.onclick = () => this.setStep(5);
                    }

                    btnMain.classList.remove('action-ready');
                    btnMain.classList.add('action-next');
                    syncBadge.textContent = "ACTIVE";
                    syncBadge.style.background = "#e74c3c";

                    // 指名された人のみ解答: 出題者が参加者リストから指名するまで誰も答えられない
                    const isNominate = App.Data.currentConfig.mode === 'nominate';
                    this._nominatedId = null;
                    // 回し方「指名する人: 前の正解者」— まだ正解者がいない・抜けた人なら司会者が指名
                    const lw = this._lastWinner;
                    const lwp = lw && (App.Data.players || {})[lw.id];
                    const nominator = isNominate && App.Data.currentConfig.nominateBy === 'winner' && lwp && lwp.isAlive !== false && !lwp.cleared ? lw : null;
                    window.db.ref(`rooms/${roomId}/status`).update({
                        step: 'reveal_q',
                        qIndex: App.State.currentQIndex,
                        qText: this.roomQText(currentQ),
                        // 解答の受付開始（サーバー時刻）— 解答時間＝押した時刻との差
                        answerOpenAt: firebase.database.ServerValue.TIMESTAMP,
                        isNominateMode: isNominate,
                        ...(isNominate ? { isTurnMode: true, currentAnswerer: null, currentAnswererName: null, nominator: nominator ? nominator.id : null, nominatorName: nominator ? nominator.name : null } : {})
                    });
                    if (isNominate) App.Ui.showToast(nominator ? `${nominator.name} さんの指名を聞いて、名前を押す` : '「参加者リスト」で名前を押して解答者を指名');
                    // 受付開始のサーバー時刻を手元に控える（判定時に使う）
                    this._answerOpenAt = null;
                    const qIdxOpen = App.State.currentQIndex;
                    window.db.ref(`rooms/${roomId}/status/answerOpenAt`).once('value', s2 => {
                        if (App.State.currentQIndex === qIdxOpen) this._answerOpenAt = s2.val();
                    });

                    // Start time limit for normal mode
                    this.startTimeLimit(roomId);
                }

                this.updateNextPreview(); // Ensure next is previewed (Answer slide)
                break;

            case 4: // 解答オープン (Result / Responses)
                // 正解の発表なしのスライドショーは、最後の問題のあと「最終結果へ」で止める（最終結果は司会者が押す — slide_flow.js）
                if (q.isResHidden && this._slideNoReveal() && this._nextLabel() !== '次の問題へ') {
                    btnMain.textContent = this._nextLabel();
                    btnMain.classList.remove('action-ready');
                    btnMain.classList.add('action-next');
                    btnMain.onclick = () => this.goNext();
                    this.syncMainButton();
                    return;
                }
                if (q.isResHidden) {
                    this.goNext();
                    return;
                }
                // 早押し・順番・指名: 正解者の名前だけの画面ははさまず、すぐ正解へ（正解の帯に正解者と獲得点 2026-12-23 持ち主）
                if (!this._correctShown && this._skipWinnerScreen(q)) {
                    this._answersOpened = true;
                    this.setStep(5);
                    return;
                }

                if (document.getElementById('studio-step-display')) {
                    document.getElementById('studio-step-display').textContent = "Q." + (App.State.currentQIndex + 1) + (App.Data.currentConfig.mode === 'normal' ? " 解答オープン" : " " + this._winnersLabel());
                }

                this._answersOpened = true;
                if (App.Data.currentConfig.mode === 'normal' && this._correctShown === false) {
                    // 正解表示より先に解答オープンした — 次は正解表示
                    btnMain.textContent = this._correctLabel(q);
                    btnMain.classList.remove('action-next');
                    btnMain.classList.add('action-ready');
                    btnMain.onclick = () => this.setStep(5);
                } else if (!this._correctShown && !q.isAnsHidden) {
                    // 早押し・順番・指名: 正解者を出したら、次は答えをモニターに出す（前は答えを出さずに次の問題へ進んでいた）
                    btnMain.textContent = "正解を表示";
                    btnMain.classList.remove('action-next');
                    btnMain.classList.add('action-ready');
                    btnMain.onclick = () => this.setStep(5);
                } else if (this._wantScores(q)) {
                    btnMain.textContent = '得点を表示';
                    btnMain.classList.remove('action-next');
                    btnMain.classList.add('action-ready');
                    btnMain.onclick = () => this.showQScores();
                } else {
                    btnMain.textContent = this._nextLabel();
                    btnMain.classList.remove('action-ready');
                    btnMain.classList.add('action-next');
                    btnMain.onclick = () => this.goNext();
                }

                syncBadge.textContent = "REVEAL";
                syncBadge.style.background = "#c9a24a"; // Purple

                if (App.Data.currentConfig.mode === 'normal') {
                    window.db.ref(`rooms/${roomId}/status`).update({
                        step: 'reveal_player',
                        qIndex: App.State.currentQIndex,
                        resultShowWinners: null,
                        resultWinners: null,
                        openedAns: null,
                        ansDone: this._correctShown ? true : null, // 正解を出した後 — モニターは答えの一覧を出したままにする（2026-12-23 朝）
                        wallQ: App.State.currentQIndex // 解答のカードを出した印 — 途中から開いたモニターも、正解をカードの並びに重ねる（2026-12-26 朝 #40）
                    });
                    if (App.Data.currentConfig.openStyle === 'one') this.renderFlipPanel();
                } else {
                    // 早押し・順番などは各自の解答カードに意味がないので、
                    // 正解者（または正解者なし）をモニターに出す
                    const qIdxAtOpen = App.State.currentQIndex;
                    const ansDone = this._correctShown ? true : null;
                    window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
                        if (App.State.currentQIndex !== qIdxAtOpen) return;
                        const winners = Object.assign({}, this._qWinners || {});
                        snap.forEach(pSnap => {
                            const p = pSnap.val() || {};
                            if (p.lastResult === 'win' || p.pendingResult === 'win') {
                                winners[pSnap.key] = p.name || '---';
                            }
                        });
                        const names = Object.values(winners);
                        window.db.ref(`rooms/${roomId}/status`).update({
                            step: 'reveal_player',
                            qIndex: qIdxAtOpen,
                            resultShowWinners: true,
                            resultWinners: names.length ? names : null,
                            ansDone
                        });
                    });
                }
                break;

            case 5: // 正解表示 (Answer)
                // 答える人の持ち時間は正解を出したら止める（前は正解の表示中も数え続けた 2026-12-22 夜）
                if (this.clearAnswerTimer) this.clearAnswerTimer();
                if (q.isAnsHidden) {
                    if (App.Data.currentConfig.mode !== 'buzz' && ['choice', 'sort', 'letter_select'].includes(q.type) && !this._isDoutQ(q)) { // ダウトは1人ずつ判定済み（前はここで全員を判定し、セーフの人・まだ選んでいない人まで✕になった）
                        this.judgeSimultaneous();
                    }
                    if (this._holdsResult(q)) {
                        this.flushPendingResults();
                    }
                    this._correctShown = true; // 正解は非表示設定 — 表示済み扱いで先へ
                    this.setStep(4);
                    return;
                }

                // Update Simple UI Status
                if (document.getElementById('studio-step-display')) {
                    document.getElementById('studio-step-display').textContent = "Q." + (App.State.currentQIndex + 1) + " 正解表示";
                }

                // Show Answer on Monitor
                if (q.prodDesign) {
                    this.renderProductionMonitor('answer', q);
                } else {
                    // Standard text based
                    const corrDisp = document.getElementById('studio-correct-display');
                    if (corrDisp) corrDisp.classList.remove('hidden');
                    document.getElementById('studio-correct-text').textContent = this.getAnswerString(q);
                    document.getElementById('studio-commentary-text').textContent = q.commentary || "";
                }

                this._correctShown = true;
                const wsOff = window.App.Reveal && window.App.Reveal.winnerShow(App.Data.currentConfig) === 'off';
                const noWinner = !Object.keys(this._qWinners || {}).length && !Object.values(App.Data.players || {}).some(p => p && (p.lastResult === 'win' || p.pendingResult === 'win'));
                const normal = App.Data.currentConfig.mode === 'normal';
                // 次の問題へ進んでよいか（解答オープン済み・正解者は正解の帯で出した・出さない設定・正解した人がいない）
                const done = this._answersOpened || q.isResHidden || (!normal && (this._skipWinnerScreen(q) || wsOff || noWinner));
                this._afterCorrect = () => {
                    const go = (label, ready, fn) => {
                        btnMain.textContent = label;
                        btnMain.classList.toggle('action-ready', ready);
                        btnMain.classList.toggle('action-next', !ready);
                        btnMain.onclick = fn;
                    };
                    if (this.noteLeft(q)) go('解説を表示', true, () => this.showNote()); // 解説が「次の画面」の時
                    // ルール「正解者の発表: 得点の画面も」— 正解のあとに、この問題で入った点と順位
                    else if (done && this._wantScores(q)) go('得点を表示', true, () => this.showQScores());
                    else if (done) go(this._nextLabel(), false, () => this.goNext());
                    else go(normal ? '解答オープン' : this._winnersLabel(), true, () => this.setStep(4));
                };
                this._afterCorrect();

                syncBadge.textContent = "ANSWER";
                syncBadge.style.background = "#2ecc71";

                // Blackjack: process picked card (or stand) and update bjTotal
                if (q.type === 'blackjack') {
                    const turnPlayerId = this.turnOrder[this.turnIndex];
                    const player = App.Data.players && App.Data.players[turnPlayerId];
                    const rawAnswer = player ? player.lastAnswer : null;
                    const isStand = (rawAnswer === 'stand');
                    const cardIdx = isStand ? NaN : (player ? parseInt(rawAnswer) : NaN);
                    let pickedCardName = '---', pickedCardValue = 0, newTotal = player ? (player.bjTotal || 0) : 0;

                    if (!isStand && !isNaN(cardIdx) && cardIdx >= 0 && cardIdx < (q.c || []).length) {
                        pickedCardName = q.c[cardIdx];
                        pickedCardValue = (q.values || [])[cardIdx] || 0;
                        newTotal = (player.bjTotal || 0) + pickedCardValue;
                        if (!this.bjUsedCards) this.bjUsedCards = [];
                        if (!this.bjUsedCards.includes(cardIdx)) this.bjUsedCards.push(cardIdx);
                        const prevHistory = Array.isArray(player.bjCardHistory) ? player.bjCardHistory : [];
                        window.db.ref(`rooms/${roomId}/players/${turnPlayerId}`).update({
                            bjTotal: newTotal,
                            bjCardHistory: [...prevHistory, { name: pickedCardName, value: pickedCardValue }]
                        });
                    }

                    const turnPlayerName = player ? (player.name || '---') : '---';
                    if (!this.bjPickedHistory) this.bjPickedHistory = [];
                    if (!isStand) {
                        this.bjPickedHistory.push({ name: pickedCardName, value: pickedCardValue, playerName: turnPlayerName });
                    }

                    window.db.ref(`rooms/${roomId}/status`).update({
                        step: 'reveal_correct',
                        qIndex: App.State.currentQIndex,
                        correct: isStand ? `${turnPlayerName}: スタンド` : `${pickedCardName} (+${pickedCardValue})`,
                        commentary: q.commentary || "",
                        bjPickedCard: isStand ? null : pickedCardName,
                        bjPickedValue: pickedCardValue,
                        bjPickedPlayerName: turnPlayerName,
                        bjNewTotal: newTotal,
                        bjTarget: q.target || 21,
                        bjUsedCards: this.bjUsedCards || [],
                        bjPickedHistory: this.bjPickedHistory,
                        bjIsStand: isStand || false
                    });

                    // Show on monitor
                    const corrDisp = document.getElementById('studio-correct-display');
                    if (corrDisp) corrDisp.classList.remove('hidden');
                    document.getElementById('studio-correct-text').textContent = isStand
                        ? `${turnPlayerName}: スタンド`
                        : `${turnPlayerName}: ${pickedCardName} (+${pickedCardValue})　合計 ${newTotal}`;
                    document.getElementById('studio-commentary-text').textContent = `目標: ${q.target || 21}`;
                    break;
                }

                // 順位予想の「下の順位から1つずつ」— 司会者が押すたびに1つ開く。全部開くまで判定しない（解答者の端末に先に正解が出ないように）
                const RPK = window.App.RankPick;
                const rpOne = !!(RPK && q.rp && q.rp !== 'hb' && App.Data.currentConfig.rpReveal === 'one');
                // 競馬で4位以下まで入れてある時は、4位以下をまとめて1回目に開け、そのあと3位→2位→1位（2026-12-29 持ち主「4位以下を発表し、3位、2位1位って順番に出る方が盛り上がる」）
                const rpRest = rpOne && RPK.restOrder(q, App.Data.currentConfig).length ? 1 : 0;
                const rpTop = rpOne ? RPK.revealLen(q) : 0;
                const rpLen = rpTop + rpRest; // 押す回数（4位以下の1回を含む）
                if (rpOne && this._rpShownQ !== App.State.currentQIndex) { this._rpShownQ = App.State.currentQIndex; this._rpShown = 1; }
                const rpWait = rpOne && this._rpShown < rpLen;
                if (rpWait) {
                    btnMain.textContent = `${rpTop - (this._rpShown - rpRest)}位を発表`;
                    btnMain.classList.remove('action-next');
                    btnMain.classList.add('action-ready');
                    btnMain.onclick = () => { this._rpShown++; this.setStep(5); };
                }
                window.db.ref(`rooms/${roomId}/status`).update({
                    rpShown: rpOne ? Math.min(this._rpShown, rpLen) : null,
                    rpLen: rpOne ? rpLen : null,
                    rpRest: rpRest || null,
                    noteQ: this._noteShownQ === App.State.currentQIndex ? this._noteShownQ : null, // 「1つ戻る」で戻った時は、出していた解説のまま
                    step: 'reveal_correct',
                    qIndex: App.State.currentQIndex,
                    correct: this.getAnswerString(q),
                    commentary: q.commentary || "",
                    // 正解の出し方の「正解者の名前」用（早押し・順番・指名で正解した人）
                    revealWinners: Object.values(this._qWinners || {}).length ? Object.values(this._qWinners || {}) : null,
                    // 正解者の名前に添える点（ルール › 発表 › 結果・得点）
                    revealGains: Object.keys(this._qGains || {}).length ? Object.entries(this._qGains).map(([n, g]) => ({ n, g })) : null,
                    revealHints: Object.keys(this._qHints || {}).length ? Object.entries(this._qHints).map(([n, h]) => ({ n, h })) : null
                });

                // Automatic Judging for Choice / Sort / Letter Select (Skip for Buzz or Written)
                if (rpWait) break;
                if (App.Data.currentConfig.mode !== 'buzz' && ['choice', 'sort', 'letter_select'].includes(q.type) && !this._isDoutQ(q)) { // ダウトは1人ずつ判定済み（前はここで全員を判定し、セーフの人・まだ選んでいない人まで✕になった）
                    this.judgeSimultaneous();
                }

                // ★ Flush pending results for single-attempt free_written
                if (this._holdsResult(q)) {
                    this.flushPendingResults();
                }
                break;

            // Case 6, 7 removed as they are integrated into Case 5's next action

        }
        this.updateNextPreview();
        this.renderMultiAnswerControls(q);

        // Update Console with current Q and Players
        this.renderUnifiedConsole(App.Data.players || {});

        // Sync button text to console
        this.syncMainButton();
    },

    // スライドショーの「正解の発表: なし」（タイムショック風 2026-12-25 持ち主: 答えも待たず、問題だけが淡々と5秒で続き、ちょうど1分で終わる）
    //   1問ずつの一問一答（ノンストップ）だけ。リレー・流れる4択は今まで通り
    _slideNoReveal: function () {
        const c = App.Data.currentConfig || {};
        if (!c.slideshow || !c.slideNoReveal) return false;
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex || 0] || {};
        const RE = window.App.RuleEngine;
        return !RE || !RE.slideKind || RE.slideKind(c, q.type) === 'nonstop';
    },
    // 判定のあと正解発表へ飛ぶ前に: 問題の時計が動いている間は飛ばない（時間どおりに次の問題へ進むため）
    _holdForClock: function () {
        return this._slideNoReveal() && !!this.timeLimitTimer;
    },

    // 解説の画面（出し方は reveal.js noteMode）— 正解か、盤の答えが全部出たあとに、進行ボタンの「解説を表示」で出す
    _noteShownQ: null,
    // これから出す解説があるか。司会者なしの部屋で「すぐ次へ」を選んだ時は飛ばす
    noteLeft: function (q) {
        const R = window.App.Reveal, AH = window.App.AutoHost;
        return !!R && !!q && this._noteShownQ !== App.State.currentQIndex && !(AH && AH.active && AH.afterNext)
            && R.noteMode(q, App.Data.currentConfig || {}) === 'next' && !!R.noteText(q);
    },
    noteShowing: function () { return this._noteShownQ !== null && this._noteShownQ === App.State.currentQIndex && (this.currentStepId === 5 || !!this._pb); },
    showNote: function () {
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
        if (!this.noteLeft(q)) return;
        this._stepAt = Date.now(); // 続けて2度押して、解説を飛ばさないように
        this._noteShownQ = App.State.currentQIndex;
        this.syncNote();
    },
    // モニターと進行ボタンを、解説を出しているかに合わせる（出した時・「1つ戻る」で出す前に戻った時）
    syncNote: function () {
        if (this._pb) { this.pbRefresh(); return; }
        if (this.currentStepId !== 5 || !this._afterCorrect) return;
        window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'reveal_correct', noteQ: this._noteShownQ });
        this._afterCorrect();
        this.syncMainButton();
    },

    goNext: function () {
        // 勝ち方の終了条件（勝ち抜けの人数・サバイバルの残り人数）
        const endMsg = this.checkSetEnd();
        // 全体の持ち時間が0のまま次へ — 次の問題は出さずにセット終了（一斉で、最後の問題を判定し終えた後）
        const tcNext = this._timerConf();
        if (!endMsg && tcNext.on && tcNext.kind === 'pool' && this._poolRemaining === 0) {
            this._timer = null;
            this.handleSetCompletion();
            return;
        }
        if (endMsg) {
            App.Ui.showToast(endMsg);
            this.handleSetCompletion();
            return;
        }
        // 誤答で解答権が回った問題でも、次の問題は本来の次の人から
        if (this._turnPassed && this._turnQStart !== undefined && this._turnQStart !== null && (App.Data.currentConfig || {}).mode === 'turn') {
            this.turnIndex = this._turnQStart;
            this.turnAdvancedThisQ = false;
        }
        this._turnPassed = false;
        let nextIdx = App.State.currentQIndex + 1;
        const questions = App.Data.studioQuestions;
        // サドンデス（G13）: 最後の◯問は取っておき、1位が同点の時だけ、同点の人だけに出す
        if (this._suddenGate(nextIdx, questions)) return;

        console.log("goNext called. Current:", App.State.currentQIndex, "Total:", questions.length);

        while (nextIdx < questions.length) {
            if (true) {
                console.log("Found next Q at:", nextIdx);
                App.State.currentQIndex = nextIdx;
                this.resetPlayerStatus();

                // ★ Turn Mode: advance turnIndex
                if (App.Data.currentConfig.mode === 'turn' && this.turnOrder.length > 0) {
                    // 先頭は1問ごとに1人ずつ回す（前の問題で誰まで答えたかに関わらず、前の問題の先頭の次の人から）
                    const qStart = Number.isInteger(this._turnQStart) ? this._turnQStart : this.turnIndex;
                    this.turnIndex = (qStart + 1) % this.turnOrder.length;
                    this.turnIndex = this._nextEligibleTurnIndex(this.turnIndex, true);
                    this.turnAdvancedThisQ = false; // Reset for next Q
                }

                // Reset Multi-Answer State
                this.revealedMultiIndices = {};
                this._multiExpanded = false;
                document.body.classList.remove('mans-open');
                window.App.Sheet.hide(document.getElementById('mans-full-ov'));
                // Clear from Firebase immediately to prevent ghost reveals
                const roomId = App.State.currentRoomId;
                if (roomId) {
                    window.db.ref(`rooms/${roomId}/status/revealedMulti`).remove();
                }

                // For Q2+, step 1 is normally Q Number.
                // Q1 checked Title in Step 0.
                const nextStep = (App.State.currentQIndex === 0) ? 0 : 1;
                this.currentStepId = null; // Force re-render

                // Turn/Solo: show player selection screen before each question
                const mode = App.Data.currentConfig?.mode;
                // 順番制は、確定した順番をセットの終わりまで使う（毎問の確定はしない）
                if (mode === 'turn' && this.isTurnOrderConfirmed && this.turnOrder.length) {
                    this.setStep(nextStep);
                } else if (mode === 'turn' || mode === 'solo') {
                    this.isTurnOrderConfirmed = false;
                    this.turnSetupDismissed = false;
                    if (mode === 'solo') {
                        this.turnOrder = [];
                    }
                    this.showPreQuizSetup(nextStep);
                } else {
                    this.setStep(nextStep);
                }
                return;
            }
            nextIdx++;
        }

        console.log("No more questions. Finishing set.");
        this.handleSetCompletion();
    },

    // サドンデス（G13）— 次に出すのが取っておいた問題なら、同点かどうかで出すか終えるかを決める（終えたら true）
    topTied: function () {
        const ps = Object.entries(App.Data.players || {}).filter(([, p]) => p && p.name && p.isAlive !== false && !p.isHost);
        if (!ps.length) return [];
        const pool = this._sudden ? ps.filter(([id]) => this._sudden[id]) : ps;
        const max = Math.max(...pool.map(([, p]) => Number(p.periodScore) || 0));
        return pool.filter(([, p]) => (Number(p.periodScore) || 0) === max).map(([id]) => id);
    },
    _suddenGate: function (nextIdx, questions) {
        const conf = App.Data.currentConfig || {};
        const n = conf.tieBreak === 'sudden' && conf.gameType === 'score' ? Math.max(0, parseInt(conf.suddenCount) || 0) : 0;
        if (!n || nextIdx >= questions.length) return false;
        const from = Math.max(1, questions.length - n);
        if (nextIdx < from) return false;
        const tied = this.topTied();
        const roomId = App.State.currentRoomId;
        if (tied.length < 2) {
            App.Ui.showToast(this._sudden ? 'サドンデス決着' : '同点なし。サドンデスの問題は出さずに終える');
            this.handleSetCompletion();
            return true;
        }
        const map = {}; tied.forEach(id => { map[id] = true; });
        const first = !this._sudden;
        this._sudden = map;
        if (roomId) window.db.ref(`rooms/${roomId}/status`).update({ onlyPlayers: map });
        if (first) App.Ui.showToast(`サドンデス — ${tied.map(id => ((App.Data.players || {})[id] || {}).name || '---').join('・')} さんだけが答える`);
        return false;
    },

    handleSetCompletion: function () {
        if (this._sudden) { this._sudden = null; const r = App.State.currentRoomId; if (r) window.db.ref(`rooms/${r}/status`).update({ onlyPlayers: null }); }
        this.closeSteal();
        console.log("Set complete.");

        // Blackjack: announce winner based on bjTotal closest to target
        const isBlackjackSet = (App.Data.studioQuestions || []).some(q => q.type === 'blackjack');
        if (isBlackjackSet) {
            const target = (App.Data.studioQuestions.find(q => q.type === 'blackjack') || {}).target || 21;
            const players = App.Data.players || {};
            let winner = null, bestDiff = Infinity;
            Object.entries(players).forEach(([pid, p]) => {
                const total = p.bjTotal || 0;
                if (total > target) return; // busted
                const diff = target - total;
                if (diff < bestDiff) { bestDiff = diff; winner = { pid, name: p.name, total }; }
            });
            const roomId = App.State.currentRoomId;
            if (roomId) {
                window.db.ref(`rooms/${roomId}/status`).update({
                    step: 'bj_result',
                    bjWinner: winner ? winner.name : '(バスト)',
                    bjWinnerTotal: winner ? winner.total : 0,
                    bjTarget: target
                });
            }
        }

        // --- Check if we're inside a container ---
        if (this._activeContainerIndex !== undefined && this._activeContainerIndex !== null) {
            const containerIdx = this._activeContainerIndex;
            const container = App.Data.periodPlaylist[containerIdx];

            if (container && container.type === 'container') {
                // コンテナ内で1つ遊んだら、コンテナ終了とする（他の選択肢はスキップ）
                this._activeContainerChildIndex = null;
                this._activeContainerIndex = null;

                const nextPeriodIdx = containerIdx + 1;
                if (nextPeriodIdx < App.Data.periodPlaylist.length) {
                    App.Ui.showToast("選択コンテナのクイズが終了しました。次に進みます。");
                    this.setupPeriod(nextPeriodIdx);
                    return;
                } else {
                    this.showFinalRankingOption();
                    return;
                }
            }
        }

        const currentSet = App.Data.periodPlaylist[App.State.currentPeriodIndex];
        const progSettings = currentSet ? (currentSet.progSettings || {}) : {};

        // Check if there's a next set
        let nextPeriodIdx = App.State.currentPeriodIndex + 1;
        const hasNextSet = nextPeriodIdx < App.Data.periodPlaylist.length;

        // 番組の足切り（セットリストで設定）— 以前は設定画面があるだけで
        // 実際には行われていなかった。足切りを発表し、司会者が「次へ」を
        // 押したら続きへ進む。
        const elimMode = progSettings.eliminationMode || 'none';
        const elimCount = Number(progSettings.eliminationCount) || 0;
        const elimKey = `${App.State.currentPeriodIndex}`;
        this._eliminationDone = this._eliminationDone || {};
        if (elimMode !== 'none' && elimCount > 0 && !this._eliminationDone[elimKey]) {
            this._eliminationDone[elimKey] = true;
            this.performElimination({ eliminationMode: elimMode, eliminationCount: elimCount });
            const btnMain = document.getElementById('btn-phase-main');
            if (btnMain) {
                btnMain.textContent = hasNextSet ? '次のセットへ' : '最終結果へ';
                btnMain.classList.remove('action-ready');
                btnMain.classList.add('action-next');
                btnMain.onclick = () => this.handleSetCompletion();
            }
            App.Ui.showToast('足切りの結果をモニターに表示しました');
            return;
        }

        // If ranking is requested after this set AND it's the last set (or explicit ranking pause)
        if (progSettings.showRankingAfter && !hasNextSet) {
            this.showFinalRankingOption();
            return;
        }

        // Advance to next set
        if (hasNextSet) {
            const nextTitle = App.Data.periodPlaylist[nextPeriodIdx].title || "次のセット";
            App.Ui.showToast(`セット完了！次は「${nextTitle}」`);
            this.setupPeriod(nextPeriodIdx);
        } else {
            // End of program (no more sets)
            if (progSettings.loopProgram) {
                this.setupPeriod(0);
            } else {
                this.showFinalRankingOption();
            }
        }
    },

    // --- Container Selection UI ---
    // 旧フォーマット(items)を新フォーマット(options)に透過的に変換するヘルパー
    _getContainerOptions: function (container) {
        if (container.options && container.options.length > 0) return container.options;
        // 旧フォーマット backward compat
        if (container.items && container.items.length > 0) {
            return container.items.map((s, i) => ({ label: `${i + 1}番`, set: s }));
        }
        return [];
    },

    showContainerSelection: function (containerIndex) {
        const container = App.Data.periodPlaylist[containerIndex];
        const options = this._getContainerOptions(container);

        if (!container || container.type !== 'container' || options.length === 0) {
            App.Ui.showToast("コンテナに選択肢がありません。次に進みます。");
            const nextIdx = containerIndex + 1;
            if (nextIdx < App.Data.periodPlaylist.length) {
                this.setupPeriod(nextIdx);
            } else {
                this.showFinalRankingOption();
            }
            return;
        }

        this._activeContainerIndex = containerIndex;

        // ビューアー画面に選択状態を送信
        const roomId = App.State.currentRoomId;
        window.db.ref(`rooms/${roomId}/status`).update({
            step: 'selecting_set',
            containerTitle: container.title || '選択コンテナ',
            containerOptions: options.map(opt => opt.label)
        });

        // ホストUI: スタンバイパネルに選択UIを表示（ローダーUIは隠す）
        document.getElementById('studio-execution-grid').classList.add('hidden');
        document.getElementById('studio-loader-ui')?.classList.add('hidden');
        this._syncBackLabel();
        document.getElementById('studio-standby-panel').classList.remove('hidden');

        const btnMain = document.getElementById('btn-phase-main');
        if (btnMain) btnMain.classList.add('hidden');

        const standby = document.getElementById('studio-standby-panel');
        let selArea = document.getElementById('studio-container-selection');
        if (!selArea) {
            selArea = document.createElement('div');
            selArea.id = 'studio-container-selection';
            standby.appendChild(selArea);
        }

        let html = `
            <div style="text-align:center; padding:20px 0 10px;">
                <div style="font-size:1.3em; font-weight:900; color:#ffaa00; margin-bottom:6px;">${container.title || '選択コンテナ'}</div>
                
            </div>
            <div style="display:flex; flex-direction:column; gap:10px; padding:0 10px;">
        `;

        options.forEach((opt, ci) => {
            const set = opt.set || {};
            const qCount = set.questions ? set.questions.length : 0;
            const mode = set.config?.mode || 'normal';
            const modeLabel = this.translateMode ? this.translateMode(mode) : mode;

            html += `
                <div onclick="window.App.Studio.startContainerChild(${containerIndex}, ${ci})" style="
                    background: #1a1a1a;
                    border: 2px solid #444;
                    border-radius: 12px;
                    padding: 14px 18px;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    gap: 14px;
                " onmouseover="this.style.borderColor='#ffaa00'; this.style.background='rgba(255,170,0,0.05)'"
                   onmouseout="this.style.borderColor='#444'; this.style.background='#1a1a1a'">
                    <div style="font-size:1.8em; font-weight:900; color:#ffaa00; width:36px; text-align:center; flex-shrink:0;">${ci + 1}</div>
                    <div style="flex:1; min-width:0;">
                        <div style="font-weight:bold; color:#fff; font-size:1em; margin-bottom:2px;">${opt.label || `${ci + 1}番`}</div>
                        <div style="font-size:0.75em; color:#666;">${set.title || 'Untitled'} / ${qCount}問 / ${modeLabel}</div>
                    </div>
                    <div style="color:#ffaa00; font-size:0.8em; font-weight:bold; border:1px solid #ffaa00; padding:5px 14px; border-radius:20px; flex-shrink:0;">
                        SELECT
                    </div>
                </div>
            `;
        });

        html += `</div>`;
        selArea.innerHTML = html;
        selArea.classList.remove('hidden');

        this.syncMainButton();
    },

    startContainerChild: function (containerIndex, childIndex) {
        const container = App.Data.periodPlaylist[containerIndex];
        const options = this._getContainerOptions(container);

        if (!container || !options[childIndex]) {
            window.App.Dialog.alert("エラー: 選択されたセットが見つかりません。");
            return;
        }

        this._activeContainerIndex = containerIndex;
        this._activeContainerChildIndex = childIndex;

        const child = options[childIndex].set;

        // Hide the selection area
        const selArea = document.getElementById('studio-container-selection');
        if (selArea) selArea.classList.add('hidden');

        // Load the child as if it were a top-level single set
        // We temporarily inject it into the flow
        App.State.currentPeriodIndex = containerIndex; // Keep container as the period index
        if (!child.progSettings) child.progSettings = { showRankingAfter: false, eliminationMode: 'none' };

        // 参照のままシャッフルしてから元に戻す（setupPeriod と同じ理由）
        const media = App.SetImages.pack(App.SetImages.unpack(child.questions || [], child.images));
        let qs = media.questions;
        qs = this.shuffleQuestions(qs);
        if (this.shouldShuffleOrder(child.config)) {
            qs = this.shuffleArray([...qs]);
        }
        App.Data.studioQuestions = App.SetImages.unpack(qs, media.images).map(q => (q && /^assoc/.test(q.type || '')) ? { ...q, q: App.assocQ(q) } : (App.PanelBoard ? App.PanelBoard.asGrid(q, child.config || {}) : q)); // 連想の問題文をそろえる・一覧の多答はマス目で（2026-12-29）
        App.Data.currentConfig = this.applyForcedMode(App.Config.upgradeBuzz(child.config || { mode: 'normal' }));
        App.Data.currentConfig.periodTitle = child.title || "Untitled";
        App.State.currentQIndex = 0;
        // 解答者の待合室に出すルールの札（rule_card.js）
        App.RuleCard.stamp(App.Data.currentConfig, App.Data.studioQuestions);

        const roomId = App.State.currentRoomId;
        if (!roomId) {
            window.App.Dialog.alert("エラー: 部屋IDが取得できません。");
            return;
        }

        // Firebase Sync
        window.db.ref(`rooms/${roomId}/config`).set(App.Data.currentConfig);
        this.syncRoomQuestions(roomId);
        window.db.ref(`rooms/${roomId}/status`).update({ programTitle: App.Data.currentConfig.periodTitle, switching: null, qNumBase: App.Data.currentConfig.qNumBase || null });

        // UI Prep
        document.getElementById('studio-standby-panel').classList.add('hidden');
        document.getElementById('studio-execution-grid').classList.remove('hidden');

        const panelCtrl = document.getElementById('studio-panel-control');
        if (panelCtrl) {
            if (child.config && child.config.gameType === 'panel') {
                panelCtrl.classList.remove('hidden');
                this.renderPanelControl();
            } else {
                panelCtrl.classList.add('hidden');
            }
        }

        this.renderTimeline();
        this.resetSurvival();

        if (child.config && child.config.mode === 'solo') {
            document.getElementById('studio-solo-info')?.classList.remove('hidden');
            this.startSoloState(child.config);
        } else {
            document.getElementById('studio-solo-info')?.classList.add('hidden');
        }

        this.revealedMultiIndices = {};
        this.isTurnOrderConfirmed = false;
        this.turnSetupDismissed = false;
        this.inPreSetup = false;
        this.clearTimeLimit();
        this.resetTimerPool();

        if (App.Data.currentConfig.mode === 'turn' || App.Data.currentConfig.mode === 'solo') {
            this.showPreQuizSetup();
        } else {
            this.setStep(0);
        }
    },

    performElimination: function (settings) {
        const { eliminationMode, eliminationCount } = settings;
        const roomId = App.State.currentRoomId;
        const conf = App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;

        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            const players = [];
            snap.forEach(pSnap => {
                const p = pSnap.val();
                if (p.isAlive !== false) players.push({ key: pSnap.key, ...p });
            });

            // このセットの得点が高い順（同点の扱いはセットの勝利条件の設定どおり）
            // — 以前は比べる値を書き間違えていて得点順に並ばず、残るべき人が
            // 足切りされることがあった
            const sorted = RE.sortPlayers(players, conf, 'periodScore');
            const { survivors, droppedOut } = RE.eliminate(sorted, eliminationMode, eliminationCount, 'periodScore');

            droppedOut.forEach(p => {
                window.db.ref(`rooms/${roomId}/players/${p.key}`).update({ isAlive: false });
            });

            const row = (p) => ({
                name: p.name,
                score: p.periodScore || 0,
                time: (conf.tieBreak === 'time' && p.periodCorrectTime !== undefined) ? p.periodCorrectTime : null,
            });
            window.db.ref(`rooms/${roomId}/status`).update({
                step: 'elimination',
                eliminationData: {
                    droppedOut: droppedOut.map(row),
                    survivors: survivors.map(row),
                    mode: eliminationMode,
                    count: eliminationCount
                }
            });
        });
    },

    // 進行のボタンの名前: 最後の問題なら「最終結果へ」
    _nextLabel: function () {
        const n = (App.Data.studioQuestions || []).length;
        const last = App.State.currentQIndex >= n - 1;
        const hasNextSet = (this.playlist && this.currentSetIndex !== undefined) ? (this.currentSetIndex < (this.playlist.length || 0) - 1) : false;
        // 勝ち抜け・サバイバルで終わりが決まった時も（前は残り1人でも「次の問題へ」のままだった）
        if (this.checkSetEnd()) return hasNextSet ? '次のセットへ' : '最終結果へ';
        return last && !hasNextSet ? '最終結果へ' : '次の問題へ';
    },

    // 全問正解ボーナス — 最終結果の前に1回だけ（セットの問題を全部正解した人に+◯点）
    _applyAllCorrectBonus: function () {
        const conf = App.Data.currentConfig || {};
        const bonus = Number(conf.allCorrectBonus) || 0;
        const n = (App.Data.studioQuestions || []).length;
        if (!bonus || !n || this._allCorrectDone === App.State.currentRoomId + ':' + this.currentSetIndex) return;
        this._allCorrectDone = App.State.currentRoomId + ':' + this.currentSetIndex;
        const names = [];
        Object.entries(App.Data.players || {}).forEach(([pid, p]) => {
            if (!p || (Number(p.periodCorrect) || 0) < n) return;
            p.periodScore = (Number(p.periodScore) || 0) + bonus;
            p.totalScore = (Number(p.totalScore) || 0) + bonus;
            names.push(p.name || '---');
            window.db.ref(`rooms/${App.State.currentRoomId}/players/${pid}`).update({ periodScore: p.periodScore, totalScore: p.totalScore });
        });
        if (names.length) App.Ui.showToast(`全問正解 +${bonus}点：${names.join('、')}`);
    },

    // 最後の問題のあと: 司会者が「最終結果を発表」を押すまで、モニター・解答者には順位を出さない
    //   （前は最後の「次の問題へ」で、すぐ解答者に順位が出ていた）
    showFinalRankingOption: function () {
        // 「最終結果へ」を押した時点で最終結果を出す（前はもう1回「最終結果を発表」を押す必要があった）
        this._revealFinalRanking();
    },
    // 最終結果は 3位 → 2位 → 1位 と、押すたびに1人ずつ発表する（持ち主と決めた）
    //   status.finalReveal … 上位のうち何人を見せたか（下から）。上位の数 finalTop まで来たら全員
    _revealFinalRanking: function () {
        this._applyAllCorrectBonus();
        // 上位は3位まで。同じ順位の人はまとめて発表するので、3位が同点なら3人より多くなる
        const ranks = this._finalRanks();
        const top = ranks.filter(r => r <= 3).length;
        this._finalTop = top;
        this._finalReveal = top > 1 ? 0 : top;
        window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'final_ranking', finalTop: top, finalReveal: this._finalReveal });
        // 上の進み具合を「最終結果」に（前は「解答・正解者を表示中」「取り消す：次の問題へ」が残っていた）
        const prog = document.getElementById('studio-q-number-large');
        if (prog) prog.innerHTML = '<b>最終結果</b><span class="hc-phase">発表中</span>';
        const H = window.App.HostConsole;
        if (H) { H.history = []; if (H.updateBack) H.updateBack(); }
        document.getElementById('hc-judge')?.classList.add('hidden');
        this._updateFinalButton();
    },
    // 残っている人の順位（得点の高い順。同点の扱いはルールの「同点は解答時間の合計で順位」どおり）
    _finalRanks: function () {
        const conf = App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;
        const alive = Object.values(App.Data.players || {}).filter(p => p && p.isAlive !== false);
        const sorted = RE.sortPlayers(alive, conf, 'periodScore');
        return RE.ranksOf(sorted, conf, 'periodScore');
    },
    // 次に発表する順位と人数（伏せている中で一番下の順位の人たち）
    _finalNextGroup: function () {
        const ranks = this._finalRanks();
        const i = (this._finalTop || 0) - (this._finalReveal || 0) - 1;
        if (i < 0) return null;
        const rank = ranks[i];
        return { rank, n: ranks.slice(0, i + 1).filter(r => r === rank).length };
    },
    // 司会者の画面にも順位を出す（前は最後の問題のままで、順位が見えなかった）
    //   司会者は全員の順位が見える。モニターでまだ発表していない上位には「まだ」と付ける
    _renderFinalBoard: function () {
        const view = document.getElementById('host-control-view');
        const main = view && view.querySelector('.simple-studio-main');
        if (!main) return;
        view.classList.add('hf-final');
        let box = document.getElementById('host-final-board');
        if (!box) { box = document.createElement('div'); box.id = 'host-final-board'; main.prepend(box); }
        const conf = App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;
        const all = Object.values(App.Data.players || {});
        const sorted = RE && RE.sortPlayers ? RE.sortPlayers(all, conf, 'periodScore') : all.slice().sort((a, b) => (b.periodScore || 0) - (a.periodScore || 0));
        const alive = sorted.filter(p => p && p.isAlive !== false);
        const rks = RE && RE.ranksOf ? RE.ranksOf(alive, conf, 'periodScore') : alive.map((p, i) => i + 1);
        alive.forEach((p, i) => { p._rk = rks[i]; });
        const hiddenN = Math.max(0, (this._finalTop || 0) - (this._finalReveal || 0));
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const unit = conf.gameType === 'timerace' ? '問正解' : '点';
        const rows = alive.map((p, i) => `<div class="hf-row${i < hiddenN ? ' hf-wait' : ''}${p._rk <= 3 ? ' hf-top' : ''}"><b class="hf-no">${p._rk}</b><span class="hf-name">${esc(p.name || '---')}</span><span class="hf-score">${p.periodScore || 0}${unit}</span>${i < hiddenN ? '<span class="hf-tag">伏せ中</span>' : p._rk <= 3 && (this._finalTop || 0) > 0 ? '<span class="hf-tag on">発表済み</span>' : ''}</div>`).join('');
        const out = sorted.filter(p => p && p.isAlive === false);
        box.innerHTML = `<div class="hf-head">最終結果</div>
            <div class="hf-list">${rows || '<div class="hf-empty">参加者がいません</div>'}</div>
            ${out.length ? `<div class="hf-out">脱落: ${out.map(p => esc(p.name || '---')).join('、')}</div>` : ''}`;
    },
    _clearFinalBoard: function () {
        document.getElementById('host-control-view')?.classList.remove('hf-final');
        document.getElementById('host-final-board')?.remove();
    },
    _updateFinalButton: function () {
        try { this._renderFinalBoard(); } catch (e) { console.warn(e); }
        const btn = document.getElementById('btn-phase-main');
        if (!btn) { if (this._finalReveal >= this._finalTop) this._askAfterFinal(); return; }
        const g = this._finalReveal < this._finalTop ? this._finalNextGroup() : null;
        if (g) {
            btn.textContent = g.n > 1 ? `${g.rank}位を発表（${g.n}人）` : `${g.rank}位を発表`;
            btn.onclick = () => {
                const now = this._finalNextGroup();
                this._finalReveal = Math.min(this._finalTop, this._finalReveal + (now ? now.n : 1));
                window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ finalReveal: this._finalReveal });
                this._updateFinalButton();
            };
        } else {
            btn.textContent = '終える';
            btn.onclick = () => this._askAfterFinal();
        }
        if (this.syncMainButton) this.syncMainButton();
    },
    // 同じ部屋のまま、次のセットを選びに行く（最後の問題のあとの「同じ部屋で次へ」と、途中の「別のセットに切り替える」で共通）
    //   解答者は部屋に残ったまま。点数を引き継ぐか、0点から始めるかを聞く
    _goNextSetSameRoom: async function (currentCode, carryPicked) {
        // 点数を引き継ぐか、0点から始めるか（大会のように続ける時と、毎回やり直す時）— 先に聞いた時は聞き直さない
        const carry = carryPicked !== undefined ? carryPicked
            : await window.App.Dialog.confirm('次のクイズで、今の点数を引き継ぎますか？', { title: '点数', ok: '点数を引き継ぐ', cancel: '0点から始める' });
        App.State.reuseResetScores = !carry;
        // 点数を引き継ぐ時は、次のセットへ前のセットの続きを渡す（2026-12-30 持ち主）
        //   qNumBase … 次のセットの最初の番号のずれ（前のセットの最後に出した問題の続き。前が10問なら第11問から）
        //   buzz … 前のセットが早押しなら「誤答者」「ほかの人」（次のセットも早押しの時だけ使う）
        {
            const pc = App.Data.currentConfig || {};
            const buzz = pc.mode === 'buzz' ? {} : null;
            if (buzz) this.CARRY_BUZZ_KEYS.forEach(k => { if (pc[k] !== undefined) buzz[k] = pc[k]; });
            App.State.carryNext = carry ? { qNumBase: (Number(pc.qNumBase) || 0) + (App.State.currentQIndex || 0) + 1, buzz } : null;
        }
        // 出題の途中の時計・解答権を片づけ、解答者の画面は「次のクイズを準備しています」の待機に
        try { this.clearTimeLimit(); this.clearAnswerTimer(); } catch (e) { /* noop */ }
        // パネルのボード・数字予想の表示も片づける（前は次のセットの画面の下に、前のボードが残っていた）
        try { this._pb = null; this.renderPanelConsole(); if (this._ng) { this._ng = null; this.renderNumGameConsole(); } } catch (e) { /* noop */ }
        // 前のセットの最後の問題の判定（〇✕・解答・解答の記録）も消す（前は次のセットの最初の画面の解答の欄に「正解1・テスト3 〇」が残った 2026-12-28 持ち主）
        this._hist = null; this._qWinners = {}; this._qTries = []; this._qGains = {}; this._lastBuzzOrder = null;
        if (currentCode) window.db.ref(`rooms/${currentCode}/players`).once('value', snap => {
            snap.forEach(p => { if (p.val()) p.ref.update({ lastAnswer: null, lastResult: null, buzzTime: null, answerTime: null, winRank: null, lastGain: null, lastLoss: null, partialHits: null, multiHits: null }); });
        });
        if (currentCode) window.db.ref(`rooms/${currentCode}/status`).update({ step: 'standby', qIndex: 0, currentAnswerer: null, currentAnswererName: null, isBuzzActive: false, programTitle: '次のクイズを準備しています', switching: true, pb: null, ng: null, tp: null, timer: null, answerTimer: null }); // switching: 次のセットが届くまで、モニターは前のセットの題名・色で待たない（2026-12-25 朝）
        // Reuse Room: Store ID and go to selection
        //   currentRoomId を空にして、次に「問題を出す」を開いた時に必ず出題の準備からやり直す
        //   （残っていると前の出題の画面のまま開き、陣取りの続きなどが始まっていた）
        App.State.reuseRoomId = currentCode;
        App.State.currentRoomId = null;
        App.Ui.showToast(`次のセットを選択（部屋 ${currentCode} のまま）`); // 前は「…はそのまま。次のセットを選んでください（解答者は待っています）」と説明的だった 2026-12-25 朝
        this._openSetListSameRoom();
    },
    // 点数を引き継いで次の早押しのセットへ持っていくルール（誤答後・誤答者・ほかの人とその細かい値）
    CARRY_BUZZ_KEYS: ['buzzWrongAction', 'buzzPenalty', 'buzzRequeue', 'buzzPenaltyTime', 'buzzRestCount', 'assocRetry'],
    // 同じ部屋のまま、セットの一覧へ（前のセットのフォルダから。リハーサルは開き直すので sessionStorage から）
    _openSetListSameRoom: function () {
        if (App.Dashboard && App.Dashboard.openSavedItems) { let f = App.State.lastSetFolder; if (f === undefined) { try { f = sessionStorage.getItem('qcLastSetFolder'); } catch (e) { f = null; } } App.Dashboard._folder = f || null; App.Dashboard.openSavedItems(); }
        else App.Ui.showView('view-dashboard');
    },
    // 出題するセットを選ぶ画面: 同じ部屋で次のセットを選んでいる時は、戻る先はセットの一覧（部屋は閉じない）
    _sameRoomPick: function () {
        const ld = document.getElementById('studio-loader-ui');
        return !!(this._reusedRoom && App.State.currentRoomId === this._reusedRoom && ld && !ld.classList.contains('hidden'));
    },
    _syncBackLabel: function () {
        const b = document.getElementById('host-close-studio-btn-simple');
        if (b) b.textContent = this._sameRoomPick() ? 'セット一覧' : 'メニュー';
    },
    // 出題の途中で、部屋を保ったまま別のセットに切り替える（解答者を追い出さない）
    switchSetMidShow: async function () {
        const code = App.State.currentRoomId;
        if (!code) return;
        // 確かめるのは1回だけ（前は「切り替える」のあとに点数の確かめがもう1回出た 2026-12-20 16時）
        const pick = await window.App.Dialog.choose('', [
            { label: '点数を引き継ぐ', value: 'carry', kind: 'ok' },
            { label: '0点から', value: 'reset', kind: 'plain' },
            { label: 'やめる', value: null, kind: 'cancel' },
        ], { title: '別のセットに切り替える' });
        if (!pick) return;
        await this._goNextSetSameRoom(code, pick === 'carry');
    },

    _askAfterFinal: function () {
        setTimeout(async () => {
            const currentCode = App.State.currentRoomId;
            const reuse = await window.App.Dialog.confirm(`同じ部屋コード（${currentCode}）のまま、次のクイズ（別のセットや番組）を行いますか？`, { title: 'すべて終了しました', ok: '同じ部屋で次へ', cancel: '終えてメニューへ' });

            this._clearFinalBoard();
            if (reuse) {
                await this._goNextSetSameRoom(currentCode);
            } else {
                // Finish completely
                if (App.State.currentRoomId) window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'host_ended' });
                App.State.currentRoomId = null; // 次に「問題を出す」を押したら、新しい部屋で最初から
                App.Ui.showToast("すべてのセットが終わりました。メニューに戻ります");
                App.Dashboard.enter();
            }
        }, 150); // 前は1.2秒待っていて、押しても何も起きないように見えた
    },

    // 勝利条件「最後まで残った人が勝ち」: 不正解（無解答含む）を1問につき
    // 1回ミスとして数え、規定回数（survivalLives）に達したら脱落
    // （isAlive:false — プレイヤー端末は GAME OVER 表示になる）。判定が
    // 入る場所（早押し/一斉/手動/自動…）が多いので、個別に手を入れず
    // players の変化を見て一か所で数える。
    _survivalCounted: {},
    // 判定は1人ずつ届くので、届くたびに数えると「残り◯人」が途中の数になり、脱落したり戻ったりが揺れていた。
    //   最後の変化から少し待って、その問題の分をまとめて1回で決める
    checkSurvival: function (players) {
        this._survPlayers = players;
        clearTimeout(this._survT);
        this._survT = setTimeout(() => this._checkSurvivalNow(this._survPlayers), 350);
    },
    _checkSurvivalNow: function (players) {
        const conf = App.Data.currentConfig || {};
        // 勝ち抜けの「◯回ミスで失格」も同じ数え方
        const dq = conf.gameType === 'winthrough' ? (Number(conf.winDqMisses) || 0) : 0;
        if (conf.gameType !== 'survival' && !dq) return;
        const roomId = App.State.currentRoomId;
        const lives = dq || conf.survivalLives || 1;
        const qKey = App.State.currentQIndex;
        // 残っている人の数（この問題で脱落させた分は、下で引いていく）
        let aliveLeft = Object.values(players || {}).filter(p => p && p.isAlive !== false && !p.cleared).length;
        this._survivalOutQ = this._survivalOutQ || {};
        // この問題で新しく外れた人のうち、今回で脱落になる人がまとめて全員なら、だれも脱落させない（勝つ人がいなくなるので）
        //   ルール「全員ミス：全員脱落」なら決まりどおり全員脱落（W1 2026-12-20）
        const keepAll = !dq && conf.survivalAllOut !== 'out';
        if (keepAll) {
            const fresh = Object.entries(players || {}).filter(([pid, p]) => p && p.isAlive !== false && !p.cleared && window.App.RuleEngine.isMiss(conf, p) && !this._survivalCounted[`${qKey}:${pid}`]);
            const outNow = fresh.filter(([, p]) => (p.survivalMisses || 0) + 1 >= lives);
            if (outNow.length && outNow.length >= aliveLeft) {
                fresh.forEach(([pid, p]) => {
                    this._survivalCounted[`${qKey}:${pid}`] = true;
                    window.db.ref(`rooms/${roomId}/players/${pid}`).update({ survivalMisses: Math.min(lives - 1, (p.survivalMisses || 0) + 1) });
                });
                App.Ui.showToast('全員が脱落になるので、この問題で外した人は残ります');
                return;
            }
        }
        let killed = false;
        Object.entries(players || {}).forEach(([pid, p]) => {
            // 部分点の人は、最初はミスに数えない（ルールの誤答「部分点の人」）
            if (!p || p.isAlive === false || p.cleared || !window.App.RuleEngine.isMiss(conf, p)) return;
            const key = `${qKey}:${pid}`;
            if (this._survivalCounted[key]) return;
            this._survivalCounted[key] = true;
            const misses = (p.survivalMisses || 0) + 1;
            const update = { survivalMisses: misses };
            if (misses >= lives) {
                // サバイバルで全員が脱落になる時は、この問題で外した人をみんな残す
                //   （最後の問題で残りが全員外れると、勝った人がいなくなっていた）
                if (keepAll && aliveLeft <= 1) {
                    const back = (this._survivalOutQ[qKey] || []).concat(pid);
                    back.forEach(id => window.db.ref(`rooms/${roomId}/players/${id}`).update({ isAlive: true, survivalMisses: lives - 1 }));
                    this._survivalOutQ[qKey] = [];
                    aliveLeft = back.length;
                    App.Ui.showToast('全員が脱落になるので、この問題で外した人は残ります');
                    return;
                }
                update.isAlive = false;
                aliveLeft -= 1;
                killed = true;
                this._survivalOutQ[qKey] = (this._survivalOutQ[qKey] || []).concat(pid);
                App.Ui.showToast(`${p.name || '---'} さんが${dq ? '失格' : '脱落'}しました`);
            }
            window.db.ref(`rooms/${roomId}/players/${pid}`).update(update);
        });
        // 順番で同じ問題を回している間に残りが1人になったら、その問題を締めて正解発表へ（前は1人で回り続けた 2026-12-19 通し試し 7）
        if (!dq && killed && aliveLeft <= 1 && conf.mode === 'turn' && [2, 3].includes(this.currentStepId)) {
            App.Ui.showToast('残り1人（正解発表へ）');
            window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
            setTimeout(() => { if (this._holdForClock()) return; if (this.currentStepId === 2 || this.currentStepId === 3) this.setStep(5); }, 1200);
        }
    },

    // セット開始時: ミス回数を数え直す（前のセットの脱落者＝番組の
    // 足切りで isAlive:false の人はそのまま）
    resetSurvival: function () {
        this._survivalCounted = {};
        this._survivalOutQ = {};
        this._clearedCount = 0;
        this._turnQStart = null;
        const roomId = App.State.currentRoomId;
        if (!roomId) return;
        // セットごとの値（ミス・連続正解・正解数・勝ち抜け）を数え直す
        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            snap.forEach(p => {
                const v = p.val();
                if (!v) return;
                const upd = {};
                ['survivalMisses', 'streak', 'periodCorrect', 'cleared', 'clearedRank'].forEach(k => { if (v[k]) upd[k] = null; });
                if (Object.keys(upd).length) p.ref.update(upd);
            });
        });
    },

    // 順番で次に答えられる人（脱落・勝ち抜け・この問題で誤答済みの人は飛ばす）
    //   includeSelf … from の人自身も候補に入れるか
    // 答えられる人の中で点の一番低い人の番号（同じ点なら from から数えて先の人）
    _lowestTurnIndex: function (from) {
        const order = this.turnOrder || [];
        const n = order.length;
        const players = App.Data.players || {};
        const tried = this._turnTried || {};
        let best = null, bestScore = Infinity;
        for (let k = 0; k < n; k++) {
            const i = (from + k) % n;
            const p = players[order[i]];
            if (!p || p.isAlive === false || p.cleared || tried[order[i]] || (this._sudden && !this._sudden[order[i]])) continue;
            const sc = Number(p.periodScore) || 0;
            if (sc < bestScore) { best = i; bestScore = sc; }
        }
        return best === null ? from : best;
    },

    _nextEligibleTurnIndex: function (from, includeSelf) {
        const order = this.turnOrder || [];
        const n = order.length;
        if (!n) return includeSelf ? from : null;
        const players = App.Data.players || {};
        const tried = this._turnTried || {};
        for (let k = includeSelf ? 0 : 1; k <= n; k++) {
            const i = (from + k) % n;
            const p = players[order[i]];
            if (!p || p.isAlive === false || p.cleared || tried[order[i]] || (this._sudden && !this._sudden[order[i]])) continue;
            return i;
        }
        return includeSelf ? from : null;
    },

    // 勝ち抜け — 規定の点（または正解数）に達した人を勝ち抜けにする
    checkWinThrough: function (players) {
        const conf = App.Data.currentConfig || {};
        if (conf.gameType !== 'winthrough') return;
        const roomId = App.State.currentRoomId;
        const target = Number(conf.winTarget) || 5;
        const byCorrect = conf.winBy === 'correct';
        this._clearedCount = Object.values(players || {}).filter(p => p && p.cleared).length;
        Object.entries(players || {}).forEach(([pid, p]) => {
            if (!p || p.cleared || p.isAlive === false) return;
            const v = byCorrect ? (p.periodCorrect || 0) : (p.periodScore || 0);
            if (v < target) return;
            this._clearedCount += 1;
            p.cleared = true; // 同じ通知の中で二重に数えない
            window.db.ref(`rooms/${roomId}/players/${pid}`).update({ cleared: true, clearedRank: this._clearedCount, clearedQ: App.State.currentQIndex || 0 }); // clearedQ: 本人の端末は、この問題の正解発表まで知らせない（player.js）
            App.Ui.showToast(`${p.name || '---'} さんが${this._clearedCount}番目に勝ち抜け！`);
            const quota = Number(conf.winQuota) || 0;
            if (quota && this._clearedCount >= quota) App.Ui.showToast(`${quota}人が勝ち抜けました。この問題でセット終了です`);
        });
    },

    // 勝ち方の終了条件を満たしたか（満たしていれば知らせる文を返す）
    checkSetEnd: function () {
        const conf = App.Data.currentConfig || {};
        const players = Object.values(App.Data.players || {}).filter(Boolean);
        if (!players.length) return '';
        if (conf.gameType === 'winthrough') {
            const quota = Number(conf.winQuota) || 0;
            const cleared = players.filter(p => p.cleared).length;
            if (quota && cleared >= quota) return `${quota}人が勝ち抜けたので、セットを終了します`;
            if (players.every(p => p.cleared || p.isAlive === false)) return players.some(p => p.isAlive === false) ? '残っている人がいないので、セットを終了します' : '全員が勝ち抜けたので、セットを終了します';
        }
        if (conf.gameType === 'survival') {
            const endN = Number(conf.survivalEndCount) || 0;
            const alive = players.filter(p => p.isAlive !== false).length;
            if (alive === 0) return '全員が脱落したので、セットを終了します'; // 前は全員脱落しても次の問題へ進んでいた
            if (endN && alive <= endN) return `残り${alive}人になったので、セットを終了します`;
            // 「最後の1人」まで（既定）: 2人以上で始めて1人だけ残ったら、その人の勝ち残り
            if (!endN && alive === 1 && players.length > 1) return '勝ち残りが決まったので、セットを終了します';
        }
        return '';
    },

    // ---------------------------------------------------------
    // 解答者の持ち時間（ルール「時間」— 押してから／順番が来てから◯秒）
    // 時間内に答えなければ誤答として判定する。
    // ---------------------------------------------------------
    // 答える人の時計 — ルール「時間」
    //   答える人の時計（answerSec）: 押してから／番が来てから／指名されてから◯秒
    //     時間切れは answerSecOnExpire: 'wrong'（誤答）／'pass'（誤答にせず次へ）
    //   1人ずつの持ち時間（timerKind: 'personal'）: その人が答えている間だけ、その人の時計が減る。0で脱落
    //   両方ある時は、先に切れる方で区切る
    startAnswerTimer: function (playerId) {
        this.clearAnswerTimer();
        const conf = App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;
        const canSec = !RE || RE.can('answerSec', RE.context(conf, App.Data.studioQuestions)).ok;
        const sec = canSec ? (Number(conf.answerSec) || 0) : 0;
        const tc = this._timerConf();
        const personal = tc.on && tc.kind === 'personal' && !!playerId;
        if ((!sec && !personal) || !playerId) return;
        const roomId = App.State.currentRoomId;
        const qAt = App.State.currentQIndex;
        this._answerTimerFor = playerId;
        let ms = sec ? sec * 1000 : Infinity;
        let byPersonal = false;
        if (personal) {
            this._pclock = this._pclock || {};
            if (this._pclock[playerId] === undefined) this._pclock[playerId] = tc.totalMs;
            const left = Math.max(0, this._pclock[playerId]);
            if (left <= ms) { ms = left; byPersonal = true; }
            this._pclockRun = { pid: playerId, startLocal: Date.now() };
        }
        window.db.ref(`rooms/${roomId}/status`).update({ answerTimer: { pid: playerId, ms, startAt: firebase.database.ServerValue.TIMESTAMP, personal: byPersonal || null } });
        this._answerLocal = { pid: playerId, ms, start: Date.now(), personal: byPersonal }; // 司会者画面の時計の表示用
        this._answerTimerId = setTimeout(() => {
            this._answerTimerId = null;
            if (App.State.currentQIndex !== qAt || this._answerTimerFor !== playerId) return;
            if (![2, 3].includes(this.currentStepId)) return;
            this._pclockStop();
            if (byPersonal) { this.personalClockOut(playerId); return; }
            if (this._pb) { if (this._pb.keep) this.pbKeepTimeUp(playerId); else this.pbJudge(false, true); return; } // パネル指名は時間切れ＝誤答（時間内は何個でもは交代）
            const p = (App.Data.players || {})[playerId];
            if (p && p.lastResult) return; // もう判定済み
            // 1人で時間内に何個でも（G17）: 時間が来たら誤答にせず交代
            const qNow = App.Data.studioQuestions[App.State.currentQIndex];
            if (conf.mode === 'nominate' && conf.multiKeep && qNow && /^(multi|ranking)/.test(qNow.type || '')) {
                const n = Number(p && p.multiHits) || 0;
                window.db.ref(`rooms/${App.State.currentRoomId}/players/${playerId}`).update({ lastResult: n > 0 ? 'win' : 'lose' });
                this._nominatedId = null;
                window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
                App.Ui.showToast(`時間です。${(p && p.name) || '---'} さんは${n}個。次の人を指名`);
                return;
            }
            if (conf.answerSecOnExpire === 'pass') { this.passOnTimeout(playerId); return; }
            App.Ui.showToast(`${(p && p.name) || '---'} さんは時間切れ（不正解）`);
            const mode = conf.mode;
            if (mode === 'buzz' && this.buzzWinner === playerId) this.judgeBuzz(false);
            else if (mode === 'turn' || mode === 'nominate') this.updatePlayerScore(playerId, false);
        }, ms);
    },

    // 1人ずつの持ち時間: 答えている間に使った分を引く（判定・時間切れ・次の人へ、のどれでも）
    _pclockStop: function () {
        const r = this._pclockRun;
        if (!r) return;
        this._pclockRun = null;
        this._pclock = this._pclock || {};
        const used = Date.now() - r.startLocal;
        this._pclock[r.pid] = Math.max(0, (this._pclock[r.pid] || 0) - used);
        this._pclockLast = r.pid;
        const roomId = App.State.currentRoomId;
        if (roomId) window.db.ref(`rooms/${roomId}/players/${r.pid}`).update({ clockMs: Math.round(this._pclock[r.pid]) });
    },

    // 持ち時間が0になった人は脱落（その問題は誤答として進める）
    personalClockOut: function (playerId) {
        const roomId = App.State.currentRoomId;
        const p = (App.Data.players || {})[playerId] || {};
        App.Ui.showToast(`${p.name || '---'} さんは持ち時間がなくなりました（脱落）`);
        window.db.ref(`rooms/${roomId}/players/${playerId}`).update({ isAlive: false, clockMs: 0 });
        const mode = (App.Data.currentConfig || {}).mode;
        if (this._pb) { this.pbJudge(false, true); return; }
        if (mode === 'buzz' && this.buzzWinner === playerId) this.judgeBuzz(false);
        else if (mode === 'turn' || mode === 'nominate') this.updatePlayerScore(playerId, false);
    },

    // 答える人の時間切れを、誤答にせず次へ（ルール「時間が来たら：誤答にせず次へ」）
    passOnTimeout: function (playerId) {
        const roomId = App.State.currentRoomId;
        const conf = App.Data.currentConfig || {};
        const p = (App.Data.players || {})[playerId] || {};
        const name = p.name || '---';
        if (conf.mode === 'buzz' && this.buzzWinner === playerId) {
            // 解答権を手放すだけ（もう一度押せる）
            this.buzzWinner = null;
            window.db.ref(`rooms/${roomId}/players/${playerId}`).update({ buzzTime: null });
            window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: true });
            document.getElementById('studio-sub-info')?.classList.add('hidden');
            this.resumeTimer();
            App.Ui.showToast(`${name} さん時間切れ・早押し再開`);
            return;
        }
        if (conf.mode === 'nominate') {
            this._nominatedId = null;
            window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
            App.Ui.showToast(`${name} さんは時間切れ。次の人を指名`);
            return;
        }
        if (conf.mode === 'turn' && this.turnOrder && this.turnOrder.length) {
            // 全員が1回ずつ時間切れになったら正解発表（前は問題の時計が無いと、ずっと回り続けた。2026-12-18 持ち主と決めた）
            const qi = App.State.currentQIndex;
            if (!this._passRound || this._passRound.q !== qi) this._passRound = { q: qi, ids: [] };
            if (!this._passRound.ids.includes(playerId)) this._passRound.ids.push(playerId);
            const nextIdx = this._nextEligibleTurnIndex(this.turnIndex, false);
            const nextId = nextIdx === null ? null : this.turnOrder[nextIdx];
            if (nextId && nextId !== playerId && !this._passRound.ids.includes(nextId)) {
                this.turnIndex = nextIdx;
                const nextName = (App.Data.players && App.Data.players[nextId] && App.Data.players[nextId].name) || '---';
                window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: nextId, currentAnswererName: nextName, turnIndex: this.turnIndex });
                App.Ui.showToast(`${name} さんは時間切れ。次は ${nextName} さん`);
                this.startAnswerTimer(nextId);
                // 〇✕も次の人へ — 参加者の記録は変わらないので描き直しが来ない（前は時間切れの人のまま点が入った S2 2026-12-20）
                this._deskSelected = nextId;
                if (this._deskPlayers) this.renderAnswerDesk(this._deskPlayers);
            } else {
                this.clearAnswerTimer(); // 答える人の時計を消す（前は正解発表の間も0のまま出ていた）
                App.Ui.showToast(this._passRound.ids.length > 1 ? '全員が時間切れ（正解発表へ）' : '時間切れ（正解発表へ）');
                setTimeout(() => { if (this._holdForClock()) return; if (this.currentStepId === 2 || this.currentStepId === 3) this.setStep(5); }, 1200);
            }
        }
    },

    clearAnswerTimer: function () {
        if (this._answerTimerId) { clearTimeout(this._answerTimerId); this._answerTimerId = null; }
        this._answerLocal = null;
        this._pclockStop();
        if (this._answerTimerFor) {
            this._answerTimerFor = null;
            const roomId = App.State.currentRoomId;
            if (roomId) window.db.ref(`rooms/${roomId}/status/answerTimer`).remove();
        }
    },

    // 横取り（G19）: 指名の人が外したら、全員の早押しに切り替える（次の問題で指名に戻す）
    openSteal: function () {
        const roomId = App.State.currentRoomId;
        const conf = App.Data.currentConfig || {};
        if (!roomId || conf.mode !== 'nominate') return;
        this._stealFrom = 'nominate';
        this._nominatedId = null;
        this.buzzWinner = null;
        conf.mode = 'buzz';
        window.db.ref(`rooms/${roomId}/config`).update({ mode: 'buzz', stealOpen: true });
        window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isTurnMode: null, isBuzzActive: true, stealOpen: true });
        if (this.currentStepId !== 2) this.currentStepId = 2;
        const bonus = Number(conf.stealBonus) || 0;
        App.Ui.showToast(`横取りチャンス${bonus > 0 ? `（正解で+${bonus}点）` : ''}`);
    },
    closeSteal: function () {
        if (!this._stealFrom) return;
        const roomId = App.State.currentRoomId;
        const conf = App.Data.currentConfig || {};
        conf.mode = this._stealFrom;
        this._stealFrom = null;
        this.buzzWinner = null;
        if (roomId) {
            window.db.ref(`rooms/${roomId}/config`).update({ mode: conf.mode, stealOpen: null });
            window.db.ref(`rooms/${roomId}/status`).update({ stealOpen: null, isBuzzActive: false });
        }
    },

    resetPlayerStatus: function () {
        this._pressAt = null; // 押した順の記録も問題ごとに消す
        this.closeSteal();
        if (this._ng) { this._ng = null; this.renderNumGameConsole(); }
        if (this._pb) { this._pb = null; this.renderPanelConsole(); }
        this._nominatedId = null;
        this._turnTried = {};
        this._multiBy = {};
        this.clearAnswerTimer();
        this._deskSelected = null; // 新しい問題では解答ボードは「解答待ち」から
        // 1列の画面では、新しい問題に進んだら問題の欄（いちばん上）まで戻す（T9: 前の位置のままだと選択肢が下の帯に隠れた）
        if (!(window.App.Device && window.App.Device.isWide())) {
            const hv = document.getElementById('host-control-view');
            if (hv) hv.scrollTop = 0;
            const sm = hv && hv.querySelector('.simple-studio-main'); if (sm) sm.scrollTop = 0;
            window.scrollTo(0, 0);
        }
        const roomId = App.State.currentRoomId;
        this.revealedMultiIndices = {}; // Reset multi-answer reveal state
        this._multiRest = null;
        this.turnAdvancedThisQ = false; // Reset turn flag for current question

        // Reset local state to prevent "stuck" buzzer winners from previous questions
        this.buzzWinner = null;
        this.clearBuzzWindow();
        this.selectedPlayerId = null;

        // Reset judge queue
        this.judgeQueue = [];
        this.judgeCurrentRevealed = false;

        if (document.getElementById('console-multi-controls')) {
            document.getElementById('console-multi-controls').innerHTML = '';
            document.getElementById('console-multi-controls').classList.add('hidden');
        }

        // Reset global status for new question
        window.db.ref(`rooms/${roomId}/status`).update({
            currentAnswerer: null,
            currentAnswererName: null,
            isBuzzActive: false, // Will be re-enabled by setStep if needed
            takenChoices: null,  // Reset taken choices for next question
            takenBy: null, // カードを引いた人の名前（モニターの札に出す）
            speedRanking: null,  // 正解者の早い順（全員同時）も問題ごとに消す
            isNominateMode: null, // 指名モードは出題時（step 2）に付け直す
            resultShowWinners: null,
            resultWinners: null,
            judgeCue: null,
            buzzOrder: null,      // 早押しで押した順（解答者の「2番目に押しました」）
            multiBy: null,        // 多答の開いた答えを答えた人
            multiRest: null,      // 「残りを開く」で開いた答え（だれも言っていない）
            ansDone: null,        // 正解を出した後の印（正解者の画面でも答えを出したまま）
            wallQ: null,          // 解答のカードを出した印（viewer.js の正解の画面）
            noteQ: null,          // 解説の画面を出した印（reveal.js noteOn）
            wbWinners: null,      // 早押し×手書きの抜けた順
            rpPayout: null, rpShown: null, rpLen: null, rpRest: null, revealHints: null // 順位予想の配当・下から開いた数、連想のヒントの数
        });
        this._noteShownQ = null;
        this._qWinners = {}; // この問題の正解者（結果発表で表示）
        this._qTries = [];   // 早押しで判定した解答（減点が解答順の時、何人目かを数える）
        this._hist = null;   // この問題で判定した解答の記録（順番・指名で次の周に消える答えを残す）
        this._lastBuzzOrder = null;
        this._qGains = {};   // 正解者ごとに入った点（正解の発表で「+10」）
        this._qHints = {};   // 連想で正解者が当てた時のヒントの数
        this._wbWinners = [];
        this.wbClearAllTimers();

        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            snap.forEach(p => {
                const pVal = p.val();
                const updates = {
                    lastAnswer: null,
                    lastResult: null,
                    pendingResult: null,
                    pendingScore: null,
                    buzzTime: null,
                    answerTime: null,
                    buzzBannedUntil: null,
                    winRank: null,
                    lastGain: null,
                    lastLoss: null, // 競馬の外れて失った点（モニターの板）
                    partialHits: null,
                    hbTries: null, hbLog: null, rpBet: null, rpStake: null, // ヒット＆ブロー（rank_pick.js）の回数・記録、馬券モードの券種
                    multiHits: null, // 1人で何個でも（G17）の数
                    wbDeadline: null,
                    lastElapsedMs: null,   // 前の問題の解答時間・順位を残さない
                    lastCorrectRank: null
                };
                // Decrement buzzRest if player is serving rest penalty
                if (pVal && pVal.buzzRest && pVal.buzzRest > 0) {
                    updates.buzzRest = pVal.buzzRest - 1;
                }
                p.ref.update(updates);
            });
        });
    },

    renderMonitorMessage: function (label, text) {
        try {
            // Implementation remains same, but we reuse renderProductionMonitor logic internally if needed
            const qEl = document.getElementById('studio-q-text');
            if (qEl) {
                qEl.innerHTML = `
                    <div style="display:flex; justify-content:center; align-items:center; height:100%; width:100%;">
                        <div style="font-size:2.5em; color:#dcc078; font-weight:bold; text-shadow:0 0 10px rgba(0,0,0,0.5); text-align:center; padding:0 30px;">
                            ${text}
                        </div>
                    </div>
                `;
            }
            const badge = document.getElementById('studio-q-type-badge');
            if (badge) badge.textContent = label || "";
            if (document.getElementById('studio-choices-container')) document.getElementById('studio-choices-container').innerHTML = '';
            if (document.getElementById('studio-correct-display')) document.getElementById('studio-correct-display').classList.add('hidden');
            if (document.getElementById('studio-question-panel')) {
                document.getElementById('studio-question-panel').style.backgroundImage = 'none';
                document.getElementById('studio-question-panel').style.backgroundColor = '#000';
            }
            this.updateMonitorScaling();
        } catch (e) { console.error("Render Monitor Error:", e); }
    },

    renderProductionMonitor: function (type, q) {
        // Simplified for Host View: Just text summary
        const qEl = document.getElementById('studio-q-text');
        if (!qEl) return;

        let text = "";
        if (type === 'title') {
            // Show only the title text as defined in design, or fallback to period title
            text = (q.prodDesign && q.prodDesign.titleText) || App.Data.currentConfig.periodTitle;
        } else if (type === 'qnumber') {
            // Show only the Q# text as defined in design, or fallback to simple Q index
            text = (q.prodDesign && q.prodDesign.qNumberText) || `Q${this.qNo()}`;
        }

        qEl.innerHTML = `<div style="padding:20px; font-size:1.5em; text-align:center; color:#fff; font-weight:bold;">${text}</div>`;
        if (document.getElementById('studio-choices-container')) document.getElementById('studio-choices-container').innerHTML = '';

        // Remove styling
        const panel = document.getElementById('studio-question-panel');
        if (panel) {
            panel.style.background = 'transparent';
            panel.removeAttribute('style');
        }
    },

    renderQuestionMonitor: function (q) {
        if (!q) return;

        try {
            const qEl = document.getElementById('studio-q-text');
            const cContainer = document.getElementById('studio-choices-container');
            const panel = document.getElementById('studio-question-panel');

            if (!qEl || !cContainer || !panel) return;

            // Reset Styles
            panel.removeAttribute('style');
            panel.style.padding = '0';
            panel.style.background = 'transparent';

            // Question Text
            qEl.style.fontSize = '1.4em';
            qEl.style.fontWeight = 'bold';
            qEl.style.marginBottom = '15px';
            qEl.style.color = '#fff';
            qEl.style.textAlign = 'left';
            qEl.style.writingMode = 'horizontal-tb';
            qEl.style.width = '100%';
            qEl.style.height = 'auto';
            qEl.style.border = 'none';
            qEl.textContent = `Q. ${q.q}`;

            // Clear previous choices
            cContainer.innerHTML = '';
            cContainer.style.display = 'block';
            cContainer.style.width = '100%';

            // Choices Container
            const container = document.createElement('div');
            container.style.color = '#ccc';
            container.style.display = 'flex';
            container.style.flexDirection = 'column';
            container.style.background = 'transparent';

            if (q.c && q.c.length > 0) {
                // Determine layout
                const isGrid = (q.c.length > 4);
                if (isGrid) {
                    container.style.display = 'grid';
                    container.style.gridTemplateColumns = '1fr 1fr';
                    container.style.gap = '8px';
                }

                q.c.forEach((choice, i) => {
                    const chDiv = document.createElement('div');
                    chDiv.style.padding = '8px 12px';
                    chDiv.style.background = '#333';
                    chDiv.style.marginBottom = isGrid ? '0' : '5px';
                    chDiv.style.borderRadius = '4px';
                    chDiv.style.fontSize = '0.9em';
                    chDiv.textContent = `${i + 1}. ${choice}`;
                    container.appendChild(chDiv);
                });
            } else {
                if (q.type === 'sort') {
                    container.textContent = "(並べ替え問題)";
                }
            }
            cContainer.appendChild(container);

            // Correct Answer Display (Simple) - Hidden by default, shown later
            const ansDiv = document.createElement('div');
            ansDiv.id = 'studio-correct-display';
            ansDiv.className = 'hidden';
            ansDiv.style.marginTop = '20px';
            ansDiv.style.padding = '10px';
            // 左の線はやめた（塗りで 2026-12-28 持ち主）
            ansDiv.style.background = (q.mode === 'dobon' || q.mode === 'multi' || q.multi) ? 'rgba(239, 68, 68, 0.16)' : 'rgba(34, 197, 94, 0.16)';
            ansDiv.style.borderRadius = '8px';

            const ansLabel = document.createElement('div');
            ansLabel.className = 'label';
            ansLabel.style.fontSize = '0.8em';
            ansLabel.style.color = '#888';
            ansLabel.textContent = (q.mode === 'dobon' || q.mode === 'multi') ? "ドボン" : q.multi ? "トラップ (不正解)" : "正解"; // カードはセーフ／ドボンにそろえる（2026-12-21 持ち主）

            const ansText = document.createElement('div');
            ansText.id = 'studio-correct-text';
            ansText.style.fontSize = '1.2em';
            ansText.style.fontWeight = 'bold';
            ansText.style.color = '#fff';
            ansText.textContent = this.getAnswerString ? this.getAnswerString(q) : "??";

            ansDiv.appendChild(ansLabel);
            ansDiv.appendChild(ansText);

            // Append Correct Answer Display to cContainer or main container?
            // Usually hidden initially.
            // Let's attach it to cContainer for now so it exists in DOM if needed?
            // Wait, previous code attached it to `container` or `cContainer`.
            // Let's attach to cContainer.
            cContainer.appendChild(ansDiv);

            this.updateMonitorScaling();
        } catch (e) {
            console.error("Render Question Monitor Error:", e);
        }
    },
    toggleMultiAnswer: function (index) {
        const roomId = App.State.currentRoomId;
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        if (!q || !(q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc'))) return;

        this.revealedMultiIndices = this.revealedMultiIndices || {};
        const isMultiAns = !q.type.startsWith('assoc');
        // 多答: 出題中に開いたマスは、押しても閉じない（もう出た答えを押し間違えて閉じていた）。戻す時は「1つ戻す」
        if (isMultiAns && this.revealedMultiIndices[index] && [2, 3].includes(this.currentStepId)) {
            App.Ui.showToast('もう開いている答え');
            return;
        }
        const nowRevealed = !this.revealedMultiIndices[index];
        this.revealedMultiIndices[index] = nowRevealed;
        // ランキングの「順位ごとの点」— 開けた答えの順位（すぐ後の判定で使う。〇の一覧外の正解には使わない）
        this._multiPos = nowRevealed ? { qi: App.State.currentQIndex, idx: index, at: Date.now() } : null;

        // 多答: 開いた答えに、答えた人の名前を付けてモニターに出す（連想は答えでなくヒントなので付けない）
        this._multiBy = this._multiBy || {};
        if (!q.type.startsWith('assoc')) {
            const mode = (App.Data.currentConfig || {}).mode;
            const who = mode === 'buzz' ? this.buzzWinner : mode === 'nominate' ? this._nominatedId
                : (this.turnOrder && this.turnOrder.length ? this.turnOrder[this.turnIndex] : null);
            const nm = who && App.Data.players && App.Data.players[who] ? App.Data.players[who].name : '';
            if (nowRevealed && nm && [2, 3].includes(this.currentStepId)) this._multiBy[index] = nm; else if (!nowRevealed) delete this._multiBy[index];
        }

        // 連想「外した人：次のヒントで復活」: ヒントが開いたら、外した人がまた押せる（W3 2026-12-20 持ち主）
        const rconf = App.Data.currentConfig || {};
        if (!isMultiAns && nowRevealed && rconf.assocRetry === 'hint' && rconf.mode === 'buzz' && [2, 3].includes(this.currentStepId)) {
            Object.entries(App.Data.players || {}).forEach(([pid, p]) => {
                if (!p || p.isAlive === false || p.lastResult !== 'lose' || pid === this.buzzWinner) return;
                window.db.ref(`rooms/${roomId}/players/${pid}`).update({ lastResult: null, lastAnswer: null, buzzTime: null, otetskiQ: null, buzzBannedUntil: null });
            });
        }

        // Update Firebase
        if (this._multiRest && this._multiRest.map[index]) delete this._multiRest.map[index]; // 押して開け直した答えは、もう「残り」ではない
        window.db.ref(`rooms/${roomId}/status`).update({
            revealedMulti: this.revealedMultiIndices,
            multiBy: Object.keys(this._multiBy).length ? this._multiBy : null,
            multiRest: this._multiRest && Object.keys(this._multiRest.map).length ? this._multiRest.map : null
        });

        // 順番解答（多答/ランキング）: this row IS the current turn player's
        // judgment — clicking an answer to reveal it was silently not
        // awarding them any points. Score them here and hand the turn to
        // the next player, the same way updatePlayerScore()'s turn-mode
        // branch does for other modes. assoc is excluded: its "answers"
        // are progressive hints toward one single final answer, not
        // separate scored items.
        const config = App.Data.currentConfig || {};
        const isMultiType = (q.type.startsWith('multi') || q.type.startsWith('ranking'));
        if (nowRevealed && isMultiType && config.mode === 'turn' && this.turnOrder.length > 0) {
            if (this.turnIndex >= this.turnOrder.length) this.turnIndex = 0;
            const turnPlayerId = this.turnOrder[this.turnIndex];
            if (turnPlayerId) {
                const pts = q.points || 1;
                window.db.ref(`rooms/${roomId}/players/${turnPlayerId}`).once('value', snap => {
                    const p = snap.val();
                    if (!p) return;
                    const gain = this._correctPts(p, q);
                    snap.ref.update({
                        periodScore: (p.periodScore || 0) + gain,
                        totalScore: (p.totalScore || 0) + gain,
                        lastResult: 'win',
                        ...this._resultFields(p, true)
                    });
                    this.recordWinner(turnPlayerId, p.name, gain);
                });

                // 脱落した人・勝ち抜けた人は飛ばす（2026-12-19 通し試し 7）
                { const tk = this._turnTried; this._turnTried = null; const nx = this._nextEligibleTurnIndex(this.turnIndex, false); this._turnTried = tk;
                  this.turnIndex = nx === null ? (this.turnIndex + 1) % this.turnOrder.length : nx; }
                const nextPlayerId = this.turnOrder[this.turnIndex];
                const nextPlayerName = (App.Data.players && App.Data.players[nextPlayerId])
                    ? App.Data.players[nextPlayerId].name : '---';
                window.db.ref(`rooms/${roomId}/status`).update({
                    currentAnswerer: nextPlayerId,
                    currentAnswererName: nextPlayerName,
                    turnIndex: this.turnIndex
                });
                const info = document.getElementById('studio-sub-info');
                if (info) {
                    info.innerHTML = `<span style="color:#c9a24a; font-weight:bold;">順番: ${nextPlayerName}（${this.turnIndex + 1}/${this.turnOrder.length}）</span>`;
                }
                App.Ui.showToast(`正解！次は ${nextPlayerName} さんの番です`);
                this.startAnswerTimer(nextPlayerId); // 次の人の時計（答える人の時計・持ち時間）
                this._freshTurn(roomId, nextPlayerId, nextPlayerId === turnPlayerId);
            }
        }

        // 指名（多答/ランキング）: 指名した人が言った答えを開けたら、その人の正解にして指名を外す
        //   （解答ボードの〇で先に判定していたら、点は重ねて入れない）
        // 1人で時間内に何個でも（G17）: 開けるたびに点を足し、指名はそのまま（同じ答えは開いているので数えない）。答える時間が来たら交代
        if (nowRevealed && isMultiType && config.mode === 'nominate' && this._nominatedId && config.multiKeep) {
            const pid = this._nominatedId;
            window.db.ref(`rooms/${roomId}/players/${pid}`).once('value', snap => {
                const p = snap.val();
                if (!p) return;
                const gain = this._correctPts(p, q);
                const hits = (Number(p.multiHits) || 0) + 1;
                snap.ref.update({ periodScore: (p.periodScore || 0) + gain, totalScore: (p.totalScore || 0) + gain, multiHits: hits, lastGain: gain, ...(hits === 1 ? { periodCorrect: (p.periodCorrect || 0) + 1 } : {}) });
                this.recordWinner(pid, p.name);
                App.Ui.showToast(`${p.name || '---'} さん ${hits}個目（+${gain}点）`);
            });
        } else if (nowRevealed && isMultiType && config.mode === 'nominate' && this._nominatedId) {
            const pid = this._nominatedId;
            const cur = (App.Data.players || {})[pid];
            if (cur && !cur.lastResult) {
                window.db.ref(`rooms/${roomId}/players/${pid}`).once('value', snap => {
                    const p = snap.val();
                    if (!p || p.lastResult) return;
                    const gain = this._correctPts(p, q);
                    snap.ref.update({ periodScore: (p.periodScore || 0) + gain, totalScore: (p.totalScore || 0) + gain, lastResult: 'win', ...this._resultFields(p, true) });
                    this.recordWinner(pid, p.name);
                    App.Ui.showToast(`${p.name || '---'} さん正解（+${gain}点）。次の人を指名`);
                });
            }
            this.clearAnswerTimer();
            this._nominatedId = null;
            window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
        }

        // 早押し（多答）: 答えた人がいる時にマスを押したら、その人の正解（前は〇も別に押す必要があった。〇は別解の時だけ）
        if (nowRevealed && isMultiType && config.mode === 'buzz' && this.buzzWinner && [2, 3].includes(this.currentStepId)) {
            this.judgeBuzz(true);
        }

        // Re-render simplified host view (if any)
        this.renderQuestionMonitor(q);
        // Re-render controls
        this.renderMultiAnswerControls(q);
        // 司会者の「ヒント ◯ / ◯」も描き直す（順番でヒント1を開いても0のままだった C17 — 2026-12-20 試した人）
        this.renderUnifiedConsole(App.Data.players || {});
        if (nowRevealed && isMultiType && [2, 3].includes(this.currentStepId)) {
            const list = Array.isArray(q.correct) ? q.correct : [q.correct];
            this._multiAllOpenCheck(q, list.length);
        }
    },

    renderMultiAnswerControls: function (q) {
        let container = document.getElementById('console-multi-controls');
        if (!container) return;

        container.innerHTML = '';
        if (!q || !(q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc')) || !q.c) {
            container.classList.add('hidden');
            return;
        }

        container.classList.remove('hidden');
        this.revealedMultiIndices = this.revealedMultiIndices || {};

        q.c.forEach((choice, i) => {
            const btn = document.createElement('button');
            const isRevealed = !!this.revealedMultiIndices[i];

            btn.className = isRevealed ? 'btn btn-success' : 'btn btn-dark';
            btn.style.minWidth = '40px';
            btn.style.height = 'auto'; // Auto height for text
            btn.style.minHeight = '40px';
            btn.style.fontWeight = 'bold';
            btn.style.fontSize = '0.9em';
            btn.style.padding = '5px 10px';
            btn.style.whiteSpace = 'normal'; // Allow wrapping

            let indexLabel = `${i + 1}`;
            if (q.type.startsWith('ranking')) indexLabel = `${i + 1}位`;
            else if (q.type.startsWith('assoc')) indexLabel = `ヒント${i + 1}`;

            // Show number AND text
            btn.innerHTML = `<span style="font-size:0.8em; opacity:0.7; display:block; margin-bottom:2px;">${indexLabel}</span>${choice}`;

            btn.title = choice;
            btn.style.flex = "1 0 120px"; // Flexible width with min-basis

            btn.onclick = () => this.toggleMultiAnswer(i);
            container.appendChild(btn);
        });
    },

    // 多答・ランキングの答えを、点を動かさずにまとめて開く
    //   rest … まだ開いていない答えを一斉に ／ bottom … 開いていない中で一番下の順位を1つ
    openMultiAnswers: function (n, how) {
        const roomId = App.State.currentRoomId;
        this.revealedMultiIndices = this.revealedMultiIndices || {};
        const closed = [];
        for (let i = 0; i < n; i++) if (!this.revealedMultiIndices[i]) closed.push(i);
        if (!closed.length) return;
        // 「残りを開く」で開いた答えはだれも言っていない — 正解の緑と✓にしない（2026-12-26）
        const qi = App.State.currentQIndex;
        if (!this._multiRest || this._multiRest.qi !== qi) this._multiRest = { qi, map: {} };
        (how === 'bottom' ? [closed[closed.length - 1]] : closed).forEach(i => { this.revealedMultiIndices[i] = true; this._multiRest.map[i] = true; });
        window.db.ref(`rooms/${roomId}/status`).update({ revealedMulti: this.revealedMultiIndices, multiRest: this._multiRest.map });
        this.renderUnifiedConsole(App.Data.players || {});
    },

    renderPanelControl: function () {
        const grid = document.getElementById('studio-panel-grid');
        if (!grid) return;

        grid.innerHTML = '';
        this.panelState.forEach((color, i) => {
            const btn = document.createElement('button');
            btn.className = 'panel-editor-cell';
            btn.textContent = i + 1;
            btn.dataset.index = i;
            if (color === 1) btn.classList.add('bg-red');
            else if (color === 2) btn.classList.add('bg-green');
            else if (color === 3) btn.classList.add('bg-white');
            else if (color === 4) btn.classList.add('bg-blue');

            btn.onclick = () => {
                this.panelState[i] = this.selectedPanelColor;
                this.renderPanelControl();
                window.db.ref(`rooms/${App.State.currentRoomId}/status/panels`).set(this.panelState);
                window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'panel' });
            };
            grid.appendChild(btn);
        });
    },

    // 早押しの判定
    // ・buzzTime   … サーバーに届いた時刻（通信の速さで前後する）
    // ・buzzPressAt … 端末で押した瞬間の時刻（サーバー時計に補正済み）
    // 最初の1人が届いてから BUZZ_WINDOW_MS だけ待ち、その間に届いた人の中で
    // 「押した時刻」が一番早い人を勝者にする。押下時刻は端末の自己申告なので、
    // 到着時刻より BUZZ_MAX_CORRECTION_MS 以上は前倒しできないよう制限する。
    BUZZ_WINDOW_MS: 200,
    BUZZ_MAX_CORRECTION_MS: 300,

    buzzEffectiveTime: function (p) {
        const arrived = Number(p.buzzTime) || 0;
        const pressed = Number(p.buzzPressAt);
        if (!pressed) return arrived;
        // 押下は到着より前のはず。後ろ（時計ズレ）や前倒しすぎは丸める
        return Math.min(arrived, Math.max(pressed, arrived - this.BUZZ_MAX_CORRECTION_MS));
    },

    buzzCandidates: function (players) {
        const only = this._sudden; // サドンデス（G13）は同点の人だけ
        return Object.entries(players || {}).filter(([id, p]) => (!only || only[id]) &&
            p && p.buzzTime && !p.lastResult && !p.cleared && p.isAlive !== false &&
            !(p.buzzRest && p.buzzRest > 0) &&
            !(p.buzzBannedUntil && p.buzzBannedUntil > Date.now())
        );
    },

    // この問題で、まだ押せる人がいるか（誤答で「この問題はもう押せない」「◯問休み」になった人は数えない）
    // 連想の「外した人：次のヒントで復活」— まだ開いていないヒントが残っているか
    _assocRetryLeft: function () {
        const conf = App.Data.currentConfig || {};
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
        if (conf.assocRetry !== 'hint' || conf.mode !== 'buzz' || !q || !/^assoc/.test(q.type || '')) return false;
        const open = this.revealedMultiIndices || {};
        return (q.c || []).some((_, i) => !open[i]);
    },

    // 早押しの誤答者の扱い。指名の横取りは、いつも1人1回（誤答者の設定は早押しのセットだけの物）
    _buzzPen: function () {
        return this._stealFrom ? 'otetski' : ((App.Data.currentConfig || {}).buzzPenalty || 'otetski');
    },
    anyoneCanBuzz: function (players, wrongId) {
        const penalty = this._buzzPen();
        const stuck = penalty === 'otetski' || penalty === 'rest';
        return Object.entries(players || {}).some(([pid, p]) => {
            if (!p || !p.name || p.isAlive === false || p.cleared || p.lastResult === 'win') return false;
            if (p.buzzRest && p.buzzRest > 0 && pid !== wrongId) return false;
            if (pid === wrongId || p.lastResult === 'lose') return !stuck;
            return true;
        });
    },

    clearBuzzWindow: function () {
        if (this._buzzWindowTimer) clearTimeout(this._buzzWindowTimer);
        this._buzzWindowTimer = null;
        this._buzzWindowPlayers = null;
    },

    checkBuzz: function (players) {
        // 早押し×手書きの「押した順に並べる」— 解答権は1人に絞らず、解答ボードに押した順で並べる
        if (this.wbOn('queue')) { this.clearBuzzWindow(); this.wbWatchTimers(players); return; }
        if (this.currentStepId === 2 && this.buzzWinner) { this.clearBuzzWindow(); this.extendBuzzOrder(players); return; }
        if (this.currentStepId !== 2) { this.clearBuzzWindow(); return; }
        // 受付時間中は最新の状態だけ覚えておき、締め切りでまとめて判定
        this._buzzWindowPlayers = players;
        if (this._buzzWindowTimer) return;
        if (this.buzzCandidates(players).length === 0) return;
        this._buzzWindowTimer = setTimeout(() => {
            const latest = this._buzzWindowPlayers;
            this._buzzWindowTimer = null;
            this._buzzWindowPlayers = null;
            this.decideBuzz(latest);
        }, this.BUZZ_WINDOW_MS);
    },

    // 誰かが解答中に押した人も、押した順の後ろに並べる（「他の人の押し順：次の押し順へ」の時）
    //   誤答したら、並んでいた次の人へすぐ解答権が移る（前は解答中は押せず、全員が押し直しになっていた）
    extendBuzzOrder: function (players) {
        if (this._requeueReset()) return;
        const st = this._lastBuzzOrder || [];
        const add = this.buzzCandidates(players)
            .filter(([id]) => id !== this.buzzWinner && !st.includes(id))
            .sort((a, b) => this.buzzEffectiveTime(a[1]) - this.buzzEffectiveTime(b[1]))
            .map(c => c[0]);
        if (!add.length) return;
        this._lastBuzzOrder = st.concat(add);
        window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ buzzOrder: this._lastBuzzOrder });
    },

    decideBuzz: function (players) {
        if (this.currentStepId !== 2 || this.buzzWinner) return;
        const candidates = this.buzzCandidates(players)
            .sort((a, b) => this.buzzEffectiveTime(a[1]) - this.buzzEffectiveTime(b[1]));
        if (candidates.length > 0) {
            this.buzzWinner = candidates[0][0];
            // 連想: 押した時に開いていたヒントの数で点を付ける（前は判定した時の数で、解答中に開いたヒントの分だけ点が下がった 2026-12-19 R1）
            this._buzzHint = { qi: App.State.currentQIndex, pid: this.buzzWinner, n: Object.values(this.revealedMultiIndices || {}).filter(Boolean).length };
            const name = candidates[0][1].name;
            // 解答ボードに早押しの解答者を出して、すぐ〇✕判定できるように
            this._deskSelected = this.buzzWinner;
            if (this._deskPlayers) setTimeout(() => this.renderAnswerDesk(this._deskPlayers), 0);
            const info = document.getElementById('studio-sub-info');
            info.classList.remove('hidden');
            info.innerHTML = `<span style="color:orange; font-weight:bold;">早押し: ${name}</span>`;
            info.classList.add('anim-pop-in');
            setTimeout(() => info.classList.remove('anim-pop-in'), 400);
            window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ currentAnswerer: this.buzzWinner, currentAnswererName: name, isBuzzActive: false, buzzOrder: (this._lastBuzzOrder = candidates.map(c => c[0])) });
            // 誰かが押したら時計を止める（ルール「制限時間」の詳細設定）。読み上げ中の待ちは、文字送りが止まるのでいつも止める
            this._pauseRead();
            if (this._timerConf().pauseOnBuzz) this.pauseTimer();
            this.startAnswerTimer(this.buzzWinner);
            if (this._pb) this.pbRefresh();
        }
    },

    // 早押しの誤答で引く点 — ルール設定「誤答者：得点の減点」（なし=0 /
    // あり=-N点）。未設定の保存済みセットは、これまでどおり問題ごとの減点。
    // ---------------------------------------------------------
    // 得点の計算はどの解答権でも rule_engine.js の同じ式で
    // ---------------------------------------------------------
    // この問題で何番目の正解者か（先着・傾斜用）と、連続正解・連想のヒント数
    // 多答を順番に: 番が回ってきた人の前の答え・結果を消して、書く欄（答える画面）に戻す
    //   前は残ったままで、1人の時や2周目に「正解」のまま止まり、書く欄が戻らなかった（2026-12-19 試した人）
    //   同じ人に戻る時は、正解・不正解の表示を少し見せてから
    _freshTurn: function (roomId, pid, same) {
        if (!pid) return;
        const qi = App.State.currentQIndex;
        const run = () => {
            if (App.State.currentQIndex !== qi || ![2, 3].includes(this.currentStepId)) return;
            // 答えが全部開いた（この問題は終わり）なら消さない — 最後に答えた人の「正解」を残す
            const q = (App.Data.studioQuestions || [])[qi] || {};
            const list = Array.isArray(q.correct) ? q.correct : [q.correct];
            const open = this.revealedMultiIndices || {};
            if (list.length && list.every((_, i) => open[i])) return;
            window.db.ref(`rooms/${roomId}/players/${pid}`).update({ lastAnswer: null, lastResult: null });
        };
        if (same) setTimeout(run, 1500); else run();
    },

    _correctPts: function (p, q) {
        const RE = window.App.RuleEngine;
        const conf = App.Data.currentConfig || {};
        const rank = RE && RE.rankByAnswer(conf) ? this._answerRank(p) : Object.keys(this._qWinners || {}).length;
        const info = { rank, bet: this.betOf(p), streak: ((p && p.streak) || 0) + 1, ms: window.App.RuleEngine ? window.App.RuleEngine.answerElapsedMs(p, this._answerOpenAt) : null };
        if (RE && RE.isNear(conf, q)) {
            info.nearDiff = RE.nearDiff(q, p && p.lastAnswer);
            info.exact = info.nearDiff === 0;
            const nr = this._nearRank;
            if (nr && nr.qi === App.State.currentQIndex && p && p.id !== undefined) info.nearRank = nr.ranks[p.id];
        }
        // 横取りで正解したら +◯点（G19）
        if (this._stealFrom && Number(conf.stealBonus) > 0) return (RE ? RE.correctPoints(conf, q, info) : ((q && q.points) || 1)) + Number(conf.stealBonus);
        if (q && /^ranking/.test(q.type || '') && conf.scoreType === 'pos') {
            const mp = this._multiPos;
            info.pos = mp && mp.qi === App.State.currentQIndex && Date.now() - mp.at < 5000 ? mp.idx : null;
        }
        if (q && q.type && q.type.startsWith('assoc')) {
            const bh = this._buzzHint;
            const atBuzz = bh && bh.qi === App.State.currentQIndex && p && (p.id === bh.pid || p.key === bh.pid) ? bh.n : null;
            const atSend = p && Number(p.answerHint) > 0 ? Number(p.answerHint) : null; // 一斉: 送った時のヒントの数（player.js submitAnswer）
            info.hint = Math.max(1, atBuzz !== null ? atBuzz : atSend !== null ? atSend : Object.values(this.revealedMultiIndices || {}).filter(Boolean).length);
            // 正解の発表に「ヒント◯つ目」（モニター reveal.js — 連想の一番の見せ場 F5）
            if (!this._qHints) this._qHints = {};
            this._qHints[(p && p.name) || '---'] = info.hint;
        }
        return RE ? RE.correctPoints(conf, q, info) : ((q && q.points) || 1);
    },
    _wrongLoss: function (q, p, rank) {
        const RE = window.App.RuleEngine;
        const conf = App.Data.currentConfig || {};
        if (RE && rank === undefined && RE.lossByRank(conf)) rank = conf.mode === 'buzz' ? this._buzzTryRank(p && p.id, p, App.Data.players) : this._answerRank(p);
        return RE ? RE.wrongLoss(conf, q, this.betOf(p), p ? (p.periodScore || 0) : null, p ? p.lastAnswer : null, rank) : ((q && q.loss) || 0);
    },
    // 解答順（間違えた人も入れた、答えた早さの順。0始まり）— players は { id: 解答者 }
    _answerRanks: function (players, openAt) {
        const RE = window.App.RuleEngine;
        return RE.answerRanks(Object.entries(players || {})
            .filter(([, p]) => p && !p.cleared && p.isAlive !== false && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '')
            .map(([id, p]) => ({ id, ms: RE.answerElapsedMs(p, openAt) })));
    },
    // 1人ずつ判定した時（まとめて判定する時は judgeSimultaneous・flushPendingResults が全員分を数える）
    _answerRank: function (p) {
        const r = p && p.id !== undefined ? this._answerRanks(App.Data.players, this._answerOpenAt || null)[p.id] : undefined;
        return r === undefined ? null : r;
    },
    // 正解・誤答と一緒に書く値（連続正解の数・このセットの正解数）
    _resultFields: function (p, isCorrect) {
        return isCorrect
            ? { streak: ((p && p.streak) || 0) + 1, periodCorrect: ((p && p.periodCorrect) || 0) + 1 }
            : { streak: 0 };
    },

    // 早押しの減点が解答順の時の、その問題で何人目の解答か（0始まり）。judgeBuzz・judgeWrittenQueue が判定のたびに _qTries へ控える
    //   押した順に一覧の時は、司会者がどの順に判定しても押した順で数える（まだ判定していない、先に押した人も数える）
    _buzzTryRank: function (pid, p, players) {
        const tries = this._qTries || [];
        if (!this.wbOn('queue')) return tries.length;
        const at = (x) => this.buzzEffectiveTime(x);
        const mine = at(p);
        const waiting = Object.entries(players || {}).filter(([id, x]) => id !== pid && x && x.buzzTime && !x.lastResult && x.isAlive !== false && !x.cleared && at(x) < mine);
        return tries.filter(t => t.at < mine).length + waiting.length;
    },
    _noteTry: function (pid, p) {
        this._qTries = (this._qTries || []).concat([{ id: pid, at: p && p.buzzTime ? this.buzzEffectiveTime(p) : 0 }]);
    },
    // 一斉の判定を、正解を出す時まで控えておく問題か（決まりは rule_engine.js）
    _holdsResult: function (q) { const RE = window.App.RuleEngine; return !!(RE && RE.holdsResult(App.Data.currentConfig || {}, q)); },

    // 早押しで誤答した人へのペナルティ — ルールの詳細設定「誤答した人」
    //   none      … もう一度押せる（✖を見せてから解答権を戻す）
    //   otetski   … この問題はもう押せない
    //   time_ban  … ◯秒間押せない
    //   rest      … ◯問休み（この問題＋次の◯問）
    //   reset_all … 全員の押した記録を消して、もう一度押し直し
    // 「誤答時の問題：終わる」の時は rest だけが意味を持つ。
    // 他の人の押し順（ルール「他の人の押し順」buzzRequeue）
    //   keep  … 引き継ぐ（次に早く押していた人へ、すぐ解答権が移る）
    //   reset … 全員押し直し（以前の「全員もう一度押し直し」もこちら）
    _requeueReset: function () {
        const c = App.Data.currentConfig || {};
        return c.buzzRequeue === 'reset' || c.buzzPenalty === 'reset_all';
    },
    // 誤答の後、全員の押した記録を消す（誤答した人のペナルティはそのまま）
    requeueAfterWrong: function () {
        const roomId = App.State.currentRoomId;
        window.db.ref(`rooms/${roomId}/players`).once('value', all => {
            all.forEach(child => { child.ref.update({ buzzTime: null, buzzPressAt: null }); });
        });
    },
    applyBuzzPenalty: function (playerId, action) {
        if (!playerId) return;
        const conf = App.Data.currentConfig || {};
        const penalty = this._buzzPen();
        const roomId = App.State.currentRoomId;
        const ref = window.db.ref(`rooms/${roomId}/players/${playerId}`);
        const qAtJudge = App.State.currentQIndex;
        const restoreLater = (extra = {}) => setTimeout(() => {
            if (App.State.currentQIndex !== qAtJudge) return; // もう次の問題
            ref.update({ lastResult: null, ...extra });
        }, 1500);
        if (penalty === 'rest') {
            // 次の問題の開始時に1つ減る（resetPlayerStatus）ので +1 しておく
            ref.update({ buzzRest: (parseInt(conf.buzzRestCount) || 1) + 1 });
            return;
        }
        if (action === 'end') return;
        if (penalty === 'none') {
            restoreLater();
        } else if (penalty === 'time_ban') {
            const sec = parseInt(conf.buzzPenaltyTime) || 3;
            ref.update({ buzzBannedUntil: Date.now() + sec * 1000 });
            restoreLater();
        } else if (penalty === 'reset_all') {
            restoreLater(); // 以前の「全員もう一度押し直し」— ペナルティは無し（押し直しは下で）
        }
        // otetski は lastResult: 'lose' のまま（この問題では押せない）
        if (this._requeueReset()) this.requeueAfterWrong();
    },

    judgeBuzz: function (isCorrect) {
        this.adjustTimer(isCorrect); // 持ち時間の増減（セット全体の持ち時間の時だけ）
        if (App.Data.currentConfig.mode === 'solo') { this.judgeSolo(isCorrect); return; }
        // 続けて押した時、黙って捨てない（前は1.5秒以内の2回目が何の反応もなかった）
        //   次の人に解答権が移る前 … 「次に押した人を待っています」／同じ人の判定の書き込み中 … 「判定中」
        if (!this.buzzWinner) { App.Ui.showToast('次に押した人を待っています'); return; }
        if (this._buzzJudging === this.buzzWinner) { App.Ui.showToast('判定中'); return; }
        this._buzzJudging = this.buzzWinner;

        const roomId = App.State.currentRoomId;
        const pts = App.Data.studioQuestions[App.State.currentQIndex].points || 1;
        const action = App.Data.currentConfig.buzzWrongAction || 'reset'; // ★設定確認

        window.db.ref(`rooms/${roomId}/players/${this.buzzWinner}`).once('value', snap => {
            this._buzzJudging = null;
            const p = snap.val();
            if (isCorrect) {
                // 正解時
                const winnerId = this.buzzWinner;
                this._noteTry(winnerId, p);
                const gain = this._correctPts(Object.assign({ id: winnerId }, p), App.Data.studioQuestions[App.State.currentQIndex]);
                const winRank = Object.keys(this._qWinners || {}).length + 1;
                snap.ref.update({ periodScore: (p.periodScore || 0) + gain, totalScore: (p.totalScore || 0) + gain, lastResult: 'win', winRank, lastGain: gain, ...this._resultFields(p, true) });
                this.recordWinner(winnerId, p.name, gain);
                this.sendJudgeCue(true, p.name);
                if (this.wbOn('continue')) this.wbNoteWin(winnerId, p.name, gain);
                this.clearAnswerTimer();
                document.getElementById('studio-sub-info').classList.add('hidden');

                // パネルモードの場合はパネル選択へ
                if (App.Data.currentConfig.gameType === 'panel') {
                    this.showPanelSelection(winnerId);
                } else if (/^(multi|ranking)/.test((App.Data.studioQuestions[App.State.currentQIndex] || {}).type || '')) {
                    // 多答の早押し: 1つ答えたら、問題はそのまま続けて全員がもう一度押せる（答えが全部出たら終わる）
                    this.buzzWinner = null;
                    window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: true });
                    this.requeueAfterWrong();
                    window.db.ref(`rooms/${roomId}/players`).once('value', all => { all.forEach(c => { if (c.val() && c.val().lastResult === 'win') c.ref.update({ lastResult: null }); }); });
                    this.resumeTimer();
                } else if (this.wbOn('continue')) {
                    // 早押し×手書き: 正解した人は抜けて、問題を続ける
                    this.buzzWinner = null;
                    App.Ui.showToast(`${p.name || '---'} さん正解（${Object.keys(this._qWinners || {}).length}人目）`);
                    this.wbAfterJudge();
                } else {
                    this.setStep(this.stepAfterCorrect());
                }
                this.buzzWinner = null;
            } else {
                // 不正解時
                this.sendJudgeCue(false, p && p.name);
                const loss = this._wrongLoss(App.Data.studioQuestions[App.State.currentQIndex], Object.assign({ id: snap.key }, p));
                this._noteTry(snap.key, p);
                snap.ref.update({
                    lastResult: 'lose',
                    buzzTime: null,
                    // 手書きは前の答えを消しておく（もう一度押す時に書き直して送る）
                    ...(this.wbOn() ? { lastAnswer: null, answerTime: null } : {}),
                    periodScore: (p.periodScore || 0) - loss,
                    totalScore: (p.totalScore || 0) - loss,
                    ...this._resultFields(p, false)
                });
                this.clearAnswerTimer();
                // 誤答した人へのペナルティ（ルールの詳細設定「誤答した人」）
                this.applyBuzzPenalty(this.buzzWinner, action);

                if (action === 'end') {
                    // その問題終了: 全員の解答権を無しにして正解発表へ
                    this.buzzWinner = null;
                    document.getElementById('studio-sub-info').classList.add('hidden');
                    window.db.ref(`rooms/${roomId}/status`).update({
                        currentAnswerer: null,
                        isBuzzActive: false
                    });
                    App.Ui.showToast("不正解のため、この問題を終了します");
                    this.setStep(4); // Go to reveal
                } else {
                    // 問題継続 (next): 誤答者はそのまま除外、他のプレイヤーは引き続きBuzz可能
                    this.buzzWinner = null;
                    document.getElementById('studio-sub-info').classList.add('hidden');
                    window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: true });
                    // もう押していた人（2番目以降）がいれば、その中で一番早い人に解答権を渡す
                    //   （前は受付を開き直すだけで、押していた人は「判定中…」のまま止まっていた）
                    const waiting = this.buzzCandidates(App.Data.players || {}).filter(([pid]) => pid !== snap.key);
                    App.Ui.showToast(waiting.length ? '不正解・次の人へ' : '不正解・早押し再開'); // 短く（前は説明の文 2026-12-26 朝）
                    // 手元の参加者の写しは誤答の書き込み前のことがある — 誤答した人を必ず外して、データベースから読み直して決める
                    //   （前は、誤答した人にまた解答権が渡ることがあった）
                    const wrongId = snap.key;
                    setTimeout(() => {
                        window.db.ref(`rooms/${roomId}/players`).once('value', ps => {
                            const fresh = Object.assign({}, ps.val() || {});
                            // 全員が誤答して、もう押せる人がいなければ問題を終える（前は時計が進むだけで止まっていた）
                            // 連想「外した人：次のヒントで復活」で、まだ開いていないヒントがあれば終えずに待つ（W3 2026-12-20）
                            if (!this.wbOn() && this.currentStepId === 2 && !this.buzzWinner && !this.anyoneCanBuzz(fresh, wrongId) && !this._assocRetryLeft()) {
                                window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: false, allWrongAt: Date.now() });
                                App.Ui.showToast('全員不正解のため、この問題を終えます');
                                this.clearAnswerTimer();
                                this.setStep(4);
                                return;
                            }
                            delete fresh[wrongId];
                            this.checkBuzz(fresh);
                        });
                    }, 250);
                    this.resumeTimer();
                    // 正解した人が抜けていく時は、もう答えられる人がいなければ終える
                    if (this.wbOn('continue')) this.wbAfterJudge();
                }
            }
        });
    },

    // 解答者の端末に順位を出す時（ルール「解答者の端末に出すもの：得点と順位」）だけ、
    // 得点から順位を出して各自に書く（同点は同じ順位）。変わった人の分だけ書く。
    // 順番・指名・1人では、次の周で同じ人が答え直せるよう、前の答えと判定を消している（_dobonContinue・_freshTurn など）。
    //   司会者の解答の欄・選んだ人数から前の答えが消えていた（2026-12-22 13時の確認）ので、判定が付いた答えをここに残す
    _histModes: function () { return ['turn', 'nominate', 'solo'].includes((App.Data.currentConfig || {}).mode); },
    _recordHist: function (players) {
        if (!this._histModes()) return;
        const qi = App.State.currentQIndex;
        if (!this._hist || this._hist.q !== qi) this._hist = { q: qi, rows: [], last: {} };
        const H = this._hist;
        Object.entries(players || {}).forEach(([pid, p]) => {
            const res = p && (p.lastResult || p.pendingResult);
            if (!res) { delete H.last[pid]; return; } // 消えた — 次に判定が付いたら新しい行
            const ans = (p.lastAnswer === undefined || p.lastAnswer === '') ? null : p.lastAnswer;
            const key = JSON.stringify([ans, Number(p.partialHits) || 0]);
            const prev = H.last[pid];
            if (prev && prev.key === key) { if (H.rows[prev.i]) H.rows[prev.i].lastResult = res; return; } // 同じ答えの判定の付け直し（〇→✕）
            const row = { id: pid, _hist: true, name: p.name || '---', lastAnswer: ans, lastResult: res, partialHits: p.partialHits || 0, isAlive: p.isAlive, rpBet: p.rpBet };
            H.rows.push(row);
            H.last[pid] = { key, i: H.rows.length - 1 }; // 1つ戻るの写しでも崩れないよう、行は番号で持つ
        });
    },
    // 解答の欄に並べる行: 記録した判定（古い順）＋ 今の状態（記録の最後と同じなら重ねない）
    _answerRows: function (sortedPlayers) {
        if (!this._histModes() || !this._hist || this._hist.q !== App.State.currentQIndex || !this._hist.rows.length) return sortedPlayers;
        const H = this._hist;
        const cur = sortedPlayers.filter(p => !(H.last[p.id] && (p.lastResult || p.pendingResult)));
        return H.rows.concat(cur);
    },

    syncRanks: function (players) {
        const conf = App.Data.currentConfig || {};
        if (conf.playerScoreView !== 'score_rank' || !players) return;
        const roomId = App.State.currentRoomId;
        const list = Object.entries(players).filter(([, p]) => p && p.name);
        const scores = list.map(([, p]) => Number(p.periodScore) || 0).sort((a, b) => b - a);
        // 変わった人の順位を1回でまとめて書く（前は1人ずつ書き、そのたびに参加者の受け取り口が全部動いて、人数が多いと重かった）
        const upd = {};
        list.forEach(([pid, p]) => {
            const rank = scores.indexOf(Number(p.periodScore) || 0) + 1;
            if (p.rank !== rank) upd[`${pid}/rank`] = rank;
        });
        if (Object.keys(upd).length) window.db.ref(`rooms/${roomId}/players`).update(upd);
    },

    // ---------------------------------------------------------
    // 早押し × 手書き（一問一答）— ルール「早押し × 手書きの進め方」
    //   wbOn()          … 今の問題が早押し×手書きか
    //   wbOn('queue')   … 押した順に並べて判定（解答権を1人に絞らない）
    //   wbOn('continue')… 正解した人は抜けて、問題を続ける
    // ---------------------------------------------------------
    wbOn: function (what) {
        const conf = App.Data.currentConfig || {};
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
        if (conf.mode !== 'buzz' || !q || q.type !== 'free_written') return false;
        if (what === 'queue') return conf.wbJudge === 'queue';
        if (what === 'continue') return conf.wbAfterCorrect === 'continue';
        return true;
    },

    // まだ答えられる人がいるか・決めた人数が正解したかを見て、終えるか続けるか
    wbAfterJudge: function () {
        const roomId = App.State.currentRoomId;
        const qAt = App.State.currentQIndex;
        const conf = App.Data.currentConfig || {};
        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            if (App.State.currentQIndex !== qAt || ![2, 3].includes(this.currentStepId)) return;
            const players = snap.val() || {};
            const limit = parseInt(conf.wbWinCount) || 0;
            const winners = Object.keys(this._qWinners || {}).length;
            const penalty = conf.buzzPenalty || 'otetski';
            // 誤答で「この問題は押せない」「◯問休み」になった人は、もう答えられない
            const canStill = Object.values(players).some(p => p && p.isAlive !== false && !p.cleared
                && p.lastResult !== 'win'
                && !(p.lastResult === 'lose' && (penalty === 'otetski' || penalty === 'rest'))
                && !(p.buzzRest && p.buzzRest > 0));
            if ((limit > 0 && winners >= limit) || !canStill) {
                window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: false });
                App.Ui.showToast(limit > 0 && winners >= limit ? `${winners}人が正解したので、この問題を終えます` : '答えられる人がいなくなったので、この問題を終えます');
                this.clearAnswerTimer();
                this.setStep(4);
                return;
            }
            if (!this.wbOn('queue')) {
                window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: true });
                this.resumeTimer();
            }
        });
    },

    // 抜けた順（1抜け・2抜け…）をモニターと解答者に知らせる
    wbNoteWin: function (playerId, name, gain) {
        this._wbWinners = (this._wbWinners || []).concat([{ id: playerId, name: name || '---', gain }]);
        window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ wbWinners: this._wbWinners });
    },

    // 押してから書く × 押した順 — 押した人ごとの持ち時間（ルール「時間」の解答者の持ち時間）
    //   押した時刻から◯秒たっても答えが届かなければ誤答にする
    wbWatchTimers: function (players) {
        const conf = App.Data.currentConfig || {};
        const sec = Number(conf.answerSec) || 0;
        if (!sec || conf.wbTiming !== 'push_first' || !this.wbOn('queue') || this.currentStepId !== 2) return;
        this._wbTimers = this._wbTimers || {};
        const qAt = App.State.currentQIndex;
        Object.entries(players || {}).forEach(([pid, p]) => {
            if (!p || !p.buzzTime || p.lastResult || this._wbTimers[pid]) return;
            const hasAns = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
            if (hasAns) return;
            const deadline = Number(p.buzzTime) + sec * 1000; // サーバーの時計
            window.db.ref(`rooms/${App.State.currentRoomId}/players/${pid}`).update({ wbDeadline: deadline });
            this._wbTimers[pid] = setTimeout(() => {
                delete this._wbTimers[pid];
                if (App.State.currentQIndex !== qAt || this.currentStepId !== 2) return;
                const cur = (App.Data.players || {})[pid];
                if (!cur || cur.lastResult) return;
                const sent = cur.lastAnswer !== null && cur.lastAnswer !== undefined && cur.lastAnswer !== '';
                if (sent) return; // 届いた答えは司会者が判定する
                if (conf.answerSecOnExpire === 'pass') {
                    // 誤答にせず、押す前に戻す（もう一度押せる）
                    window.db.ref(`rooms/${App.State.currentRoomId}/players/${pid}`).update({ buzzTime: null, wbDeadline: null });
                    App.Ui.showToast(`${cur.name || '---'} さんは時間切れ（もう一度押せます）`);
                    return;
                }
                App.Ui.showToast(`${cur.name || '---'} さんは時間切れ（不正解）`);
                this.judgeWrittenQueue(pid, false);
            }, sec * 1000 + 300);
        });
    },
    wbClearTimer: function (pid) {
        if (this._wbTimers && this._wbTimers[pid]) { clearTimeout(this._wbTimers[pid]); delete this._wbTimers[pid]; }
    },
    wbClearAllTimers: function () {
        Object.values(this._wbTimers || {}).forEach(t => clearTimeout(t));
        this._wbTimers = {};
    },

    // 押した順に一覧 ×「正解者は抜けて続ける」— 正解した人の点と「◯番目に正解」を、判定した順でなく押した順で（2026-12-31 持ち主「はい」）
    //   先に押した人へ後から〇を付けたら、もう〇の付いた人の点・順番を付け直す（fix）
    _wbPressRanks: function (pid, p, q) {
        if (!this.wbOn('queue') || !this.wbOn('continue')) return null;
        const RE = window.App.RuleEngine, conf = App.Data.currentConfig || {}, roomId = App.State.currentRoomId;
        const tries = this._qTries || [];
        const me = Object.assign({}, tries[tries.length - 1], { ok: true, name: p.name || '---', streak: (p.streak || 0) + 1, ms: RE.answerElapsedMs(p, this._answerOpenAt) });
        const wins = tries.slice(0, -1).filter(t => t.ok).concat([me]).sort((a, b) => a.at - b.at)
            .map((t, i) => Object.assign({}, t, { was: t.gain, wasRank: t.rank, rank: i + 1, gain: RE.correctPoints(conf, q, { rank: i, ms: t.ms, streak: t.streak }) }));
        this._qTries = tries.filter(t => !t.ok && t !== tries[tries.length - 1]).concat(wins.map(({ was, wasRank, ...t }) => t));
        const mine = wins.find(t => t.id === pid);
        return {
            gain: mine.gain, rank: mine.rank,
            fix: () => {
                wins.forEach(t => {
                    if (t.id === pid || (t.was === t.gain && t.wasRank === t.rank)) return;
                    const ref = window.db.ref(`rooms/${roomId}/players/${t.id}`), d = t.gain - t.was;
                    ref.update({ winRank: t.rank, lastGain: t.gain });
                    if (d) ['periodScore', 'totalScore'].forEach(k => ref.child(k).transaction(v => (Number(v) || 0) + d));
                    if (this._qGains) this._qGains[t.name] = t.gain;
                });
                // 結果発表・モニターの抜けた順も、押した順に並べる
                this._qWinners = Object.fromEntries(wins.map(t => [t.id, t.name]));
                this._wbWinners = wins.map(t => ({ id: t.id, name: t.name, gain: t.gain }));
                window.db.ref(`rooms/${roomId}/status`).update({ wbWinners: this._wbWinners });
            },
        };
    },

    // 押した順に並べた答えを、解答ボードで1つずつ判定する
    judgeWrittenQueue: function (playerId, isCorrect) {
        const roomId = App.State.currentRoomId;
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        const conf = App.Data.currentConfig || {};
        const action = conf.buzzWrongAction || 'next';
        this.adjustTimer(isCorrect);
        window.db.ref(`rooms/${roomId}/players/${playerId}`).once('value', snap => {
            const p = snap.val();
            if (!p || p.lastResult) return;
            if (isCorrect) {
                this._noteTry(playerId, p);
                const again = this._wbPressRanks(playerId, p, q); // 抜けて続ける時は、判定した順でなく押した順の点・順番
                const gain = again ? again.gain : this._correctPts(p, q);
                const winRank = again ? again.rank : Object.keys(this._qWinners || {}).length + 1;
                snap.ref.update({ periodScore: (p.periodScore || 0) + gain, totalScore: (p.totalScore || 0) + gain, lastResult: 'win', winRank, lastGain: gain, ...this._resultFields(p, true) });
                this.recordWinner(playerId, p.name, gain);
                this.sendJudgeCue(true, p.name);
                this.wbClearTimer(playerId);
                if (this.wbOn('continue')) this.wbNoteWin(playerId, p.name, gain);
                if (again) again.fix();
                if (!this.wbOn('continue')) {
                    window.db.ref(`rooms/${roomId}/status`).update({ isBuzzActive: false });
                    this.setStep(this.stepAfterCorrect());
                    return;
                }
                App.Ui.showToast(`${p.name || '---'} さん正解（${Object.keys(this._qWinners || {}).length}人目・+${gain}点）`);
                this.wbAfterJudge();
            } else {
                const loss = this._wrongLoss(q, Object.assign({ id: playerId }, p));
                this._noteTry(playerId, p);
                this.sendJudgeCue(false, p.name);
                snap.ref.update({
                    lastResult: 'lose', buzzTime: null, lastAnswer: null, answerTime: null, wbDeadline: null,
                    periodScore: (p.periodScore || 0) - loss, totalScore: (p.totalScore || 0) - loss,
                    ...this._resultFields(p, false)
                });
                this.wbClearTimer(playerId);
                this.applyBuzzPenalty(playerId, action);
                if (action === 'end') {
                    window.db.ref(`rooms/${roomId}/status`).update({ isBuzzActive: false });
                    App.Ui.showToast('不正解のため、この問題を終了します');
                    this.setStep(4);
                    return;
                }
                App.Ui.showToast(`${p.name || '---'} さん不正解`);
                if (this.wbOn('continue')) this.wbAfterJudge();
            }
        });
    },

    // 結果発表で「正解者」として出すため記録（順番モードでは判定後に
    // lastResult がリセットされるので、Firebase の値だけでは拾えない）
    recordWinner: function (playerId, name, gain) {
        if (!playerId) return;
        if (!this._qWinners) this._qWinners = {};
        this._qWinners[playerId] = name || '---';
        // 回し方「指名する人: 前の正解者」用に、最後に正解した人を控える
        this._lastWinner = { id: playerId, name: name || '---' };
        // 連答権（G20）: ほかの人が正解したら、その人たちの連続正解は切れる
        if ((App.Data.currentConfig || {}).streakBreak === 'others' && App.State.currentRoomId) {
            const upd = {};
            Object.entries(App.Data.players || {}).forEach(([pid, p]) => { if (pid !== playerId && !this._qWinners[pid] && p && Number(p.streak) > 0) upd[`${pid}/streak`] = 0; });
            if (Object.keys(upd).length) window.db.ref(`rooms/${App.State.currentRoomId}/players`).update(upd);
        }
        if (gain !== undefined && gain !== null) {
            if (!this._qGains) this._qGains = {};
            this._qGains[name || '---'] = gain;
        }
    },

    // 判定の合図（ルール › 発表）— 〇✕を大きく出す時だけ、判定した瞬間をモニターへ
    sendJudgeCue: function (ok, name) {
        const conf = App.Data.currentConfig || {};
        if (!conf.judgeCue || conf.judgeCue === 'sound') return;
        const roomId = App.State.currentRoomId;
        if (roomId) window.db.ref(`rooms/${roomId}/status`).update({ judgeCue: { ok: !!ok, name: name || '', at: Date.now() } });
    },
    // 多答: 答えを全部開けたら、その問題を終える（前は開け切っても次へ進まなかった）
    _multiAllOpenCheck: function (q, n) {
        if (!q || q.type.startsWith('assoc')) return;
        const open = Object.values(this.revealedMultiIndices || {}).filter(Boolean).length;
        if (open < n) return;
        const qAt = App.State.currentQIndex;
        setTimeout(() => {
            if (App.State.currentQIndex !== qAt || ![2, 3].includes(this.currentStepId)) return;
            window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ currentAnswerer: null, currentAnswererName: null, isBuzzActive: false });
            this.clearAnswerTimer();
            App.Ui.showToast('答えが全部出たので、この問題を終えます');
            this.setStep(this.stepAfterCorrect());
        }, 600);
    },
    // 正解が出たら: 司会者のボタンで（正解者の発表へ）／すぐ正解を出す
    stepAfterCorrect: function () {
        // 答えが文字・択一・並べ替えの問題は、正解者の名前だけの画面をはさまず正解へ（2026-12-23 持ち主 — 正解の帯に正解者と獲得点）
        //   多答・パネルなどは、その形式の結果の画面（盤面）を今まで通りはさむ
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
        if (this._skipWinnerScreen(q)) return 5;
        return (App.Data.currentConfig || {}).revealTiming === 'auto' ? 5 : 4;
    },
    // 正解者の名前だけの画面をはさまない問題（早押し・順番・指名で、答えが文字か択一・並べ替えの物）
    //   カード（ドボン）・パネル・多答・数字予想などは、その形式の結果の画面を残す
    _skipWinnerScreen: function (q) {
        const conf = App.Data.currentConfig || {};
        if (!q || conf.mode === 'normal' || q.isAnsHidden || this._isDoutQ(q)) return false;
        if (window.App.PanelBoard && window.App.PanelBoard.is(q)) return false;
        if (this.wbOn && this.wbOn()) return false;
        const k = window.App.Reveal ? window.App.Reveal.kindOf(q.type) : '';
        return k === 'text' || k === 'choice' || k === 'sort';
    },
    // 正解のあとに「得点の画面」を出すか（ルール › 正解者の発表）
    _wantScores: function (q) {
        if (this._scoresShown || !window.App.Reveal) return false;
        if (window.App.Reveal.winnerShow(App.Data.currentConfig) !== 'scores') return false;
        return true;
    },
    // この問題で入った点（出題した時との差）を、点の順の一覧でモニターに出す
    showQScores: function () {
        const roomId = App.State.currentRoomId;
        if (!roomId) return;
        this._scoresShown = true;
        const qAt = App.State.currentQIndex;
        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            if (App.State.currentQIndex !== qAt) return;
            const start = this._qStartScores || {};
            const gains = [];
            snap.forEach(ps => {
                const p = ps.val() || {};
                const g = (p.periodScore || 0) - (start[ps.key] !== undefined ? start[ps.key] : (p.periodScore || 0));
                if (g) gains.push({ k: ps.key, g });
            });
            window.db.ref(`rooms/${roomId}/status`).update({ step: 'intermediate_ranking', rankGains: gains.length ? gains : null, rankLabel: `第${this.qNo(qAt)}問の結果` });
        });
        const btnMain = document.getElementById('console-btn-phase-main');
        if (btnMain) {
            btnMain.textContent = this._nextLabel();
            btnMain.classList.remove('action-ready');
            btnMain.classList.add('action-next');
            btnMain.onclick = () => this.goNext();
        }
    },

    // ソロ（1人で挑戦）の状態 — ライフ・クリア条件はセットのルール
    // 「1人で挑戦するとき」（soloLife: 0=無制限 / soloClearCount: 0=なし）
    startSoloState: function (config) {
        const c = config || {};
        const life = c.soloLife === undefined || c.soloLife === null ? 3 : Number(c.soloLife);
        this.soloState.lives = life > 0 ? life : Infinity;
        this.soloState.correct = 0;
        this.soloState.finished = false;
        // 段を上がる（1人プレイの段）— level は上がった段の数
        const L = this.ladderOf(c);
        this.soloState.level = 0;
        this.soloState.fifty = L ? L.fifty : 0;
        this.soloState.pass = L ? L.pass : 0;
        this.syncLadder(c);
        const lifeDisp = document.getElementById('studio-life-display');
        if (lifeDisp) lifeDisp.textContent = Number.isFinite(this.soloState.lives) ? this.soloState.lives : '∞';
        const roomId = App.State.currentRoomId;
        if (roomId) window.db.ref(`rooms/${roomId}/status`).update({ soloResult: null, soloLives: Number.isFinite(this.soloState.lives) ? this.soloState.lives : null });
    },

    // クリア／ゲームオーバーをモニターに出し、司会者の「次へ」でセットを終える
    finishSolo: function (result) {
        if (this.soloState.finished) return;
        this.soloState.finished = true;
        const roomId = App.State.currentRoomId;
        this.clearTimeLimit();
        const L = this.ladderOf();
        const bank = L ? this.ladderBank(L, this.soloState.level) : null;
        window.db.ref(`rooms/${roomId}/status`).update({ soloResult: result, soloCorrect: this.soloState.correct || 0, soloBank: bank });
        if (L) this.syncLadder();
        App.Ui.showToast(result === 'clear' ? 'クリア！' : result === 'walk' ? `降りる（${bank}）` : 'ゲームオーバー');
        const btnMain = document.getElementById('btn-phase-main');
        if (btnMain) {
            btnMain.textContent = 'セットを終える';
            btnMain.classList.remove('action-ready');
            btnMain.classList.add('action-next');
            btnMain.onclick = () => this.handleSetCompletion();
        }
    },

    // 1人プレイの段の決まり（なければ null）— 値はセットのルールに文字で持つ（host_config.js _ladderFields）
    ladderOf: function (config) {
        const c = config || App.Data.currentConfig || {};
        if (c.mode !== 'solo' || !c.soloLadder) return null;
        const nums = (t) => String(t || '').split(',').map(x => parseInt(x, 10)).filter(n => n > 0);
        const v = nums(c.ladderValues || '100,200,300,500,1000,2000,4000,8000,16000,32000');
        if (!v.length) return null;
        const safe = nums(c.ladderSafe === undefined ? '5' : c.ladderSafe).filter(n => n <= v.length).sort((a, b) => a - b);
        const cnt = (x, d) => x === undefined || x === null || x === '' ? d : Math.max(0, parseInt(x, 10) || 0);
        return { v, safe, miss: c.ladderMiss || 'end', walk: c.ladderWalk !== false, fifty: cnt(c.ladderFifty, 1), pass: cnt(c.ladderPass, 1) };
    },
    ladderBank: function (L, level) { return level > 0 ? L.v[Math.min(level, L.v.length) - 1] : 0; },
    // 今の段より下で一番上の保証ライン（段の数）
    ladderSafeLevel: function (L, level) { return L.safe.filter(n => n <= level).pop() || 0; },
    syncLadder: function (config) {
        const L = this.ladderOf(config);
        const roomId = App.State.currentRoomId;
        if (!roomId) return;
        const at = this.soloState.level || 0;
        window.db.ref(`rooms/${roomId}/status`).update({ ladder: L ? { v: L.v, safe: L.safe, at, bank: this.ladderBank(L, at) } : null });
        // 得点は「今の段の価値」にそろえる
        if (L) {
            const id = this.turnOrder[this.turnIndex] || this.turnOrder[0];
            if (id) window.db.ref(`rooms/${roomId}/players/${id}`).update({ periodScore: this.ladderBank(L, at) });
        }
    },
    // 司会者の判定の下に出す「降りる・2つ消す・パス」
    //   row: 下の帯の「1つ戻る」の並び（host_console.js）に同じ形で出す
    ladderControls: function (row) {
        const L = this.ladderOf();
        if (!L || this.soloState.finished || ![2, 3].includes(this.currentStepId)) return '';
        const q = App.Data.studioQuestions[App.State.currentQIndex] || {};
        const canFifty = this.soloState.fifty > 0 && q.type === 'choice' && Array.isArray(q.c) && q.c.length >= 3 && this._ladderHid !== App.State.currentQIndex;
        const btn = (k, t, on) => row ? `<button type="button" class="hc-back" data-ladder="${k}" ${on ? '' : 'disabled'}>${t}</button>` : `<button type="button" data-ladder="${k}" ${on ? '' : 'disabled'} style="flex:1 1 0; height:36px; border:none; border-radius:6px; background:${on ? '#26262c' : '#151518'}; color:${on ? '#e5e5e8' : '#3f3f46'}; font-size:var(--fs-sm); font-weight:700; cursor:${on ? 'pointer' : 'default'};">${t}</button>`;
        const all = `${L.walk ? btn('walk', `降りる ${this.ladderBank(L, this.soloState.level)}`, true) : ''}${L.fifty ? btn('fifty', `2つ消す ${this.soloState.fifty}`, canFifty) : ''}${L.pass ? btn('pass', `パス ${this.soloState.pass}`, this.soloState.pass > 0) : ''}`;
        if (row) return all;
        return `<div style="display:flex; gap:6px;">${L.walk ? btn('walk', `降りる ${this.ladderBank(L, this.soloState.level)}`, true) : ''}${L.fifty ? btn('fifty', `2つ消す ${this.soloState.fifty}`, canFifty) : ''}${L.pass ? btn('pass', `パス ${this.soloState.pass}`, this.soloState.pass > 0) : ''}</div>`;
    },
    ladderAction: function (k) {
        const L = this.ladderOf();
        if (!L || this.soloState.finished) return;
        const roomId = App.State.currentRoomId;
        if (k === 'walk') { this.finishSolo('walk'); if (this._deskPlayers) this.renderAnswerDesk(this._deskPlayers); return; }
        if (k === 'pass' && this.soloState.pass > 0) {
            this.soloState.pass--;
            this.clearTimeLimit();
            App.Ui.showToast(`パス（残り${this.soloState.pass}回）`);
            this.goNext();
            return;
        }
        if (k === 'fifty' && this.soloState.fifty > 0) {
            const q = App.Data.studioQuestions[App.State.currentQIndex] || {};
            if (q.type !== 'choice' || !Array.isArray(q.c)) return;
            const cor = (Array.isArray(q.correct) ? q.correct : [q.correct]).map(Number);
            const wrong = q.c.map((_, i) => i).filter(i => !cor.includes(i));
            for (let i = wrong.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [wrong[i], wrong[j]] = [wrong[j], wrong[i]]; }
            const hide = wrong.slice(0, Math.min(2, q.c.length - 2));
            if (!hide.length) return;
            this.soloState.fifty--;
            this._ladderHid = App.State.currentQIndex;
            window.db.ref(`rooms/${roomId}/status`).update({ hideChoices: { q: App.State.currentQIndex, idx: hide } });
            if (this._deskPlayers) this.renderAnswerDesk(this._deskPlayers);
        }
    },

    judgeSolo: function (isCorrect) {
        const conf = App.Data.currentConfig || {};
        const roomId = App.State.currentRoomId;
        const L = this.ladderOf(conf);
        if (L) { this._ladderJudged = App.State.currentQIndex; this.judgeLadder(L, isCorrect); return; }
        if (isCorrect) {
            const soloId = this.turnOrder[this.turnIndex] || this.turnOrder[0];
            const soloP = soloId && App.Data.players && App.Data.players[soloId];
            if (soloP) this.recordWinner(soloId, soloP.name);
            this.soloState.correct = (this.soloState.correct || 0) + 1;
            const need = Number(conf.soloClearCount) || 0;
            if (need > 0 && this.soloState.correct >= need) { this.finishSolo('clear'); return; }
            this.setStep(5);
        } else {
            this.soloState.lives--;
            const lifeDisp = document.getElementById('studio-life-display');
            if (lifeDisp) lifeDisp.textContent = Number.isFinite(this.soloState.lives) ? this.soloState.lives : '∞';
            window.db.ref(`rooms/${roomId}/status`).update({ soloLives: Number.isFinite(this.soloState.lives) ? Math.max(0, this.soloState.lives) : null });
            if (this.soloState.lives <= 0) this.finishSolo('gameover');
        }
    },
    // 段: 正解で1段上がる（一番上でクリア）。間違えたら 保証ラインで終わる／保証ラインまで戻る／0に戻る
    judgeLadder: function (L, isCorrect) {
        const roomId = App.State.currentRoomId;
        const soloId = this.turnOrder[this.turnIndex] || this.turnOrder[0];
        const soloP = soloId && App.Data.players && App.Data.players[soloId];
        if (soloId) window.db.ref(`rooms/${roomId}/players/${soloId}`).update({ lastResult: isCorrect ? 'win' : 'lose' });
        if (isCorrect) {
            if (soloP) this.recordWinner(soloId, soloP.name);
            this.soloState.correct = (this.soloState.correct || 0) + 1;
            this.soloState.level = Math.min(L.v.length, (this.soloState.level || 0) + 1);
            this.syncLadder();
            if (this.soloState.level >= L.v.length) { this.finishSolo('clear'); return; }
            this.setStep(5);
            return;
        }
        const lv = this.soloState.level || 0;
        this.soloState.level = L.miss === 'zero' ? 0 : this.ladderSafeLevel(L, lv);
        this.syncLadder();
        if (L.miss === 'end') { this.finishSolo('gameover'); return; }
        this.soloState.lives--;
        window.db.ref(`rooms/${roomId}/status`).update({ soloLives: Number.isFinite(this.soloState.lives) ? Math.max(0, this.soloState.lives) : null });
        if (this.soloState.lives <= 0) { this.finishSolo('gameover'); return; }
        this.setStep(5);
    },

    // 1人分の自動判定（択一・並べ替え・文字パネル）。true/false を返す。
    _isCorrectAnswer: function (q, p) {
        let isCor = false;
        if (q.type === 'choice') {
            // Check both Q-specific mode and Global Config mode
            if (q.mode === 'dobon' || q.mode === 'multi' || q.multi || App.Data.currentConfig.mode === 'dobon') {
                const ansIdx = parseInt(p.lastAnswer);
                // Dobon: q.correct stores traps. If match -> Lose. Else -> Win.
                if (Array.isArray(q.correct) && q.correct.includes(ansIdx)) {
                    isCor = false;
                } else {
                    isCor = true;
                }
            } else if (q.multiCorrect && Array.isArray(q.correct)) {
                // 複数解答モード: 正解をすべて選び、不正解を1つも選んで
                // いない時だけ正解（解答は選んだ番号の配列で届く）
                const ans = Array.isArray(p.lastAnswer) ? p.lastAnswer
                    : (p.lastAnswer && typeof p.lastAnswer === 'object') ? Object.values(p.lastAnswer) : [p.lastAnswer];
                const ansSet = new Set(ans.map(Number));
                const corSet = new Set(q.correct.map(Number));
                isCor = ansSet.size === corSet.size && [...corSet].every(c => ansSet.has(c));
            } else {
                // Normal Choice: Compare loosely (string vs number)
                if (Array.isArray(q.correct)) {
                    // If correct answers are multiple (e.g. any of these), or exact match required?
                    // Usually "choice" implies single selection unless multi-select UI.
                    // Assuming single selection vs single correct index.
                    // If q.correct is array [0, 2] -> if p.lastAnswer is in array -> True (OR logic)
                    // or exact match (AND logic)? Usually OR for standard quiz unless specified.
                    // Let's assume loosely equal to one of them.
                    if (q.correct.some(c => c == p.lastAnswer)) isCor = true;
                } else {
                    if (p.lastAnswer == q.correct) isCor = true;
                }
            }
        } else if (q.type === 'letter_select') {
            let correctStr = q.steps ? q.steps.map(s => s.correct).join('') : q.correct;
            if (p.lastAnswer === correctStr) isCor = true;
        } else if (q.type === 'sort') {
            // Normalize both to strings for comparison
            let correctStr = Array.isArray(q.correct) ? q.correct.map(idx => String.fromCharCode(65 + idx)).join('') : q.correct;
            if (window.App.RankPick ? window.App.RankPick.isCorrect(q, p.lastAnswer, p.rpBet) : p.lastAnswer === correctStr) isCor = true;
        } else {
            // Simple equality
            if (p.lastAnswer == q.correct) isCor = true;
        }

        return isCor;
    },

    // 全員同時の自動判定 — 正解者は解答時間（押した時刻 − 受付開始）の
    // 早い順に並べ、配点（一律／スピードで傾斜）に従って点を入れる。
    // 正解した問題の解答時間は合計しておき、同点時の順位に使う。
    judgeSimultaneous: function () {
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        // 順位予想は独自の点の入り方（rank_pick.js）
        if (q && q.rp && window.App.RankPick && window.App.RankPick.judge) return window.App.RankPick.judge(this, q);
        const roomId = App.State.currentRoomId;
        const conf = App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;
        window.db.ref(`rooms/${roomId}/status/answerOpenAt`).once('value', openSnap => {
            const openAt = openSnap.val() || this._answerOpenAt || null;
            window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
                const correct = [];
                // 解答順（間違えた人も入れた順）で点・減点を決めるルールの時だけ使う
                const byAnswer = RE.rankByAnswer(conf);
                const order = byAnswer || RE.lossByRank(conf) ? this._answerRanks(snap.val(), openAt) : {};
                const orderOf = (key) => order[key] === undefined ? null : order[key];
                snap.forEach(pSnap => {
                    const p = pSnap.val();
                    if (!p || p.lastResult) return; // 判定済み
                    if (p.cleared || p.isAlive === false) return; // 勝ち抜け・脱落した人は答えない
                    const answered = !(p.lastAnswer === null || p.lastAnswer === undefined);
                    const isCor = answered && this._isCorrectAnswer(q, p);
                    if (isCor) {
                        correct.push({ ref: pSnap.ref, p, ms: RE.answerElapsedMs(p, openAt) });
                    } else {
                        // 並べ替えの部分点（合った位置の数）— 点が付く時は減点しない
                        const part = answered && RE.can('sortPartial', RE.context(conf, App.Data.studioQuestions)).ok ? RE.sortPartial(conf, q, p.lastAnswer) : { hits: 0, pts: 0 };
                        // 無回答は最初は点を引かない（ルールの誤答「無回答」）
                        const loss = part.pts > 0 ? -part.pts : answered ? this._wrongLoss(q, p, orderOf(pSnap.key)) : RE.noAnswerLoss(conf, q, this.betOf(p), p.periodScore || 0);
                        pSnap.ref.update({
                            periodScore: (p.periodScore || 0) - loss,
                            totalScore: (p.totalScore || 0) - loss,
                            lastResult: 'lose',
                            lastGain: part.pts > 0 ? part.pts : null,
                            partialHits: part.pts > 0 ? part.hits : null,
                            lastElapsedMs: answered ? RE.answerElapsedMs(p, openAt) : null,
                            ...this._resultFields(p, false)
                        });
                    }
                });
                // 正解者を速い順に（時間が分からない人は最後）
                correct.sort((x, y) => (x.ms === null ? Infinity : x.ms) - (y.ms === null ? Infinity : y.ms));
                // ヒット＆ブロー（rank_pick.js）: 少ない回数で当てた人が上。同じ回数なら早い人
                if (q && q.rp === 'hb') correct.sort((x, y) => ((x.p.hbTries || 99) - (y.p.hbTries || 99)) || ((x.ms === null ? Infinity : x.ms) - (y.ms === null ? Infinity : y.ms)));
                correct.forEach((c, i) => {
                    const rank = byAnswer ? orderOf(c.ref.key) : c.ms === null ? null : i;
                    const pts = RE.correctPoints(conf, q, { rank, ms: c.ms, streak: (c.p.streak || 0) + 1, bet: this.betOf(c.p) }); // 賭ける: 賭けた点（前は渡しておらず、正解しても0点だった）
                    const upd = {
                        periodScore: (c.p.periodScore || 0) + pts,
                        totalScore: (c.p.totalScore || 0) + pts,
                        lastResult: 'win',
                        lastGain: pts, // モニターの正解者の帯・カードに「+点」
                        lastElapsedMs: c.ms,
                        lastCorrectRank: (byAnswer && rank !== null ? rank : i) + 1,
                        ...this._resultFields(c.p, true)
                    };
                    if (c.ms !== null) {
                        upd.periodCorrectTime = (c.p.periodCorrectTime || 0) + c.ms;
                        upd.totalCorrectTime = (c.p.totalCorrectTime || 0) + c.ms;
                    }
                    c.ref.update(upd);
                    this.recordWinner(c.ref.key, c.p.name, pts);
                });
                // 勝利条件「最後まで残った人」×「遅い人も脱落」— 正解者のうち
                // 遅い方から N 人を脱落にする（一番速い人は必ず残す）
                const slowN = conf.gameType === 'survival' ? (parseInt(conf.survivalSlowDrop) || 0) : 0;
                const outKeys = new Set();
                if (slowN > 0) {
                    const timed = correct.filter(c => c.ms !== null && c.p.isAlive !== false);
                    const dropN = Math.min(slowN, Math.max(0, timed.length - 1));
                    timed.slice(timed.length - dropN).forEach(c => {
                        outKeys.add(c.ref.key);
                        c.ref.update({ isAlive: false });
                        App.Ui.showToast(`${c.p.name || '---'} さんは正解でしたが、遅かったので脱落`);
                    });
                }
                // 正解者の早い順（モニターの演出用）
                window.db.ref(`rooms/${roomId}/status`).update({
                    speedRanking: correct.slice(0, 10).map((c, i) => ({ name: c.p.name || '---', ms: c.ms, rank: (byAnswer && orderOf(c.ref.key) !== null ? orderOf(c.ref.key) : i) + 1, out: outKeys.has(c.ref.key) || null }))
                });
            });
        });
    },

    // 「正解を表示」の呼び名 — 競馬を下から1つずつ開ける時、4位以下まで入っていれば最初は「4位以下を発表」
    _correctLabel: function (q) {
        const RPK = window.App.RankPick, conf = App.Data.currentConfig || {};
        const rest = !!(RPK && q && q.rp && q.rp !== 'hb' && conf.rpReveal === 'one' && RPK.restOrder(q, conf).length);
        return rest ? `${RPK.revealLen(q, conf) + 1}位以下を発表` : '正解を表示';
    },

    // 「正解者を表示」の呼び名 — カードのドボンはセーフ／ドボンの言葉にそろえる（2026-12-22 夜）
    _winnersLabel: function () {
        const q = (App.Data.studioQuestions || [])[App.State.currentQIndex];
        return this._isDoutQ(q) ? 'セーフの人を表示' : '正解者を表示'; // 解答者の画面と同じく、ドボンのある択一は全部セーフ／ドボン
    },
    _isDoutQ: function (q) { return !!(q && q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi)); },
    judgeBuzzAuto: function (playerId, player, q) {
        if (!player || !q) return;
        let isCor = false;
        const ans = player.lastAnswer;
        const roomId = App.State.currentRoomId;

        // Special Dobon Logic
        const isDobon = (q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi));

        if (isDobon) {
            const ansIdx = parseInt(ans);
            if (Array.isArray(q.correct) && q.correct.includes(ansIdx)) {
                isCor = false; // Hit the trap
            } else {
                isCor = true; // Safe
            }
            // 司会者に、だれが何を選んだかを知らせる（前は「口頭の解答を聞いて〇✕」と出ていた）
            const lab = App.ChoiceLabel ? App.ChoiceLabel(ansIdx, App.PrefixOf(q)) : String.fromCharCode(65 + ansIdx);
            App.Ui.showToast(`${player.name || '---'} さんが ${lab}「${(q.c || [])[ansIdx] ?? ''}」を選択 — ${isCor ? 'セーフ' : 'ドボン'}`);

            // Add to taken choices (fire and forget update for speed + consistency via queue order)
            if (roomId) {
                const statusRef = window.db.ref(`rooms/${roomId}/status/takenChoices`);
                statusRef.transaction((current) => {
                    const list = current || [];
                    if (!list.includes(ansIdx)) list.push(ansIdx);
                    return list;
                });
                // だれが引いたかをモニターの札に出す（前は「セーフ」だけで、引いた人が分からなかった 2026-12-25 朝）
                if (!isNaN(ansIdx)) window.db.ref(`rooms/${roomId}/status/takenBy/${ansIdx}`).set(String(player.name || ''));
            }
        } else if (q.type === 'choice') {
            if (Array.isArray(q.correct)) {
                if (q.correct.some(c => c == ans)) isCor = true;
            } else {
                if (ans == q.correct) isCor = true;
            }
            // 順番・早押し・指名で外れた選択肢は、次に答える人が選べないようにする（前はまた選べた 2026-12-20 F8）
            const md = (App.Data.currentConfig || {}).mode;
            const ai = parseInt(ans);
            if (!isCor && roomId && ['turn', 'buzz', 'nominate'].includes(md) && !isNaN(ai)) {
                window.db.ref(`rooms/${roomId}/status/takenChoices`).transaction((cur) => { const l = cur || []; if (!l.includes(ai)) l.push(ai); return l; });
            }
        } else if (q.type === 'sort') {
            let correctStr = Array.isArray(q.correct) ? q.correct.map(idx => String.fromCharCode(65 + idx)).join('') : q.correct;
            if (window.App.RankPick ? window.App.RankPick.isCorrect(q, ans) : ans === correctStr) isCor = true;
        } else if (q.type === 'letter_select') {
            let correctStr = q.steps ? q.steps.map(s => s.correct).join('') : q.correct;
            if (ans === correctStr) isCor = true;
        } else {
            // Default
            if (ans == q.correct) isCor = true;
        }

        // Apply judgement
        if (App.Data.currentConfig.mode === 'buzz') {
            this.buzzWinner = playerId;
            this.judgeBuzz(isCor);
        } else if (this.ladderOf()) {
            // 1人プレイの段 — 選んだら段の決まりで判定（同じ問題で2回判定しない）
            if (this._ladderJudged === App.State.currentQIndex) return;
            this._ladderJudged = App.State.currentQIndex;
            this.judgeBuzz(isCor);
        } else {
            // Force update for Turn/Solo mode
            this.updatePlayerScore(playerId, isCor);
        }
    },

    getAnswerString: function (q) {
        if (!q) return "";
        if (window.App.PanelBoard && window.App.PanelBoard.is(q)) return `${q.panels.filter(p => !(p && p.blank)).length}枚のパネル`;
        if (q.type === 'numgame') return `${(q.items || []).length}項目・目標${q.target || 0}${q.unit || ''}`;
        if (q.type === 'choice' && q.c) {
            if (Array.isArray(q.correct)) return q.correct.map(i => q.c[i]).join(' / ');
            const idx = q.correctIndex !== undefined ? q.correctIndex : q.correct;
            return q.c[idx];
        }
        if (q.type === 'letter_select') return q.steps ? q.steps.map(s => s.correct).join('') : q.correct;
        if (q.type === 'sort' && q.rp === 'rl' && window.App.RankPick) return window.App.RankPick.correctText(q, App.Data.currentConfig || {});
        if (q.type === 'sort') {
            if (Array.isArray(q.correct)) return q.correct.map(idx => q.c[idx]).map((x, i) => `${i + 1}. ${x}`).join('　');
            if (typeof q.correct === 'string') return (q.rp && window.App.RankPick ? q.correct.slice(0, window.App.RankPick.revealLen(q)) : q.correct).split('').map(char => q.c[char.charCodeAt(0) - 65]).map((x, i) => `${i + 1}. ${x}`).join('　');
        }
        return Array.isArray(q.correct) ? q.correct.join(' / ') : q.correct;
    },

    toggleAns: function () { document.getElementById('studio-correct-display').classList.toggle('hidden'); },

    renderRealtimeAnswers: function (players) {
        const area = document.getElementById('studio-player-answers');
        if (!area) return;
        area.innerHTML = '';

        const q = App.Data.studioQuestions[App.State.currentQIndex];
        const playerIds = Object.keys(players);
        let answeredCount = 0;

        playerIds.forEach(id => {
            const p = players[id];
            const card = document.createElement('div');
            card.className = 'player-ans-card';

            let ansText = "WAITING...";
            let isAnswered = false;

            if (p.lastAnswer !== null && p.lastAnswer !== undefined) {
                isAnswered = true;
                answeredCount++;
                card.classList.add('has-answered');

                // If in "reveal" phase, show the answer. Otherwise hide it from host if desired?
                // Actually user said "司会者側でリアルタイムで把握できた方がいい"
                // Usually host wants to see if they've answered, but maybe not the content until flip to keep it exciting?
                // But for now let's keep showing the content as it was, but more prominent.
                if (q && q.type === 'choice') {
                    if (Array.isArray(p.lastAnswer)) {
                        ansText = p.lastAnswer.map(i => App.ChoiceTag(q, parseInt(i))).join(', ');
                    } else {
                        const idx = parseInt(p.lastAnswer);
                        ansText = isNaN(idx) ? p.lastAnswer : App.ChoiceTag(q, idx);
                    }
                } else if (typeof p.lastAnswer === 'string' && p.lastAnswer.startsWith('data:image')) {
                    // 手書き（記述式）の解答画像。
                    ansText = `<img src="${p.lastAnswer}" style="max-width:100%; max-height:60px; border-radius:6px; background:#fff;">`;
                } else {
                    ansText = p.lastAnswer;
                }
            }

            const checkHtml = isAnswered ? '<span class="answered-badge">済</span>' : '<span class="waiting-dot">●</span>';

            // Pending result indicator (single-attempt mode)
            let pendingBadge = '';
            let showJudgeBtns = isAnswered;
            if (p.buzzRest && p.buzzRest > 0) {
                pendingBadge = `<span style="color:#ff9800; font-weight:bold; font-size:0.8em; margin-left:5px;">${p.buzzRest}回休み</span>`;
                showJudgeBtns = false;
            } else if (p.pendingResult === 'win') {
                pendingBadge = '<span style="color:#2ecc71; font-weight:bold; font-size:0.8em; margin-left:5px;">〇 済</span>';
                showJudgeBtns = false;
            } else if (p.pendingResult === 'lose') {
                pendingBadge = '<span style="color:#e74c3c; font-weight:bold; font-size:0.8em; margin-left:5px;">✖ 済</span>';
                showJudgeBtns = false;
            }
            // Also hide buttons if already judged (lastResult set)
            if (p.lastResult) showJudgeBtns = false;

            card.innerHTML = `
                <div style="display:flex; flex-direction:column; gap:5px; width:100%;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <span class="player-ans-name" style="flex:1;">${p.name}${pendingBadge}</span>
                        ${checkHtml}
                    </div>
                    <div class="player-ans-value ${!isAnswered ? 'waiting' : ''}" style="margin-top:2px;">${ansText}</div>
                    <div class="judge-btns-mini ${showJudgeBtns ? '' : 'hidden'}" style="display:flex; gap:5px; margin-top:8px;">
                        <button class="btn-mini btn-success" style="flex:1; padding:4px 0;" onclick="App.Studio.updatePlayerScore('${id}', true)">〇</button>
                        <button class="btn-mini btn-danger" style="flex:1; padding:4px 0;" onclick="App.Studio.updatePlayerScore('${id}', false)">✖</button>
                    </div>
                </div>
            `;
            area.appendChild(card);
        });

        const total = playerIds.length;
        this.updateStatsBar(answeredCount, total);
    },

    renderUnifiedConsole: function (players) {
        const horizontalList = document.getElementById('console-player-horizontal-list');
        const cardQ = document.getElementById('console-card-question');
        const cardCorrect = document.getElementById('console-card-correct');

        if (!horizontalList) return;

        // Current Question Info
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        if (q && cardQ) {
            // Truncate if too long?
            cardQ.textContent = q.q || (q.image ? '' : '(No Text)');
            // 画像だけの問題（スライドショーのロゴなど）は、画像を小さく
            if (!q.q && typeof q.image === 'string' && q.image.startsWith('data:')) {
                const im = document.createElement('img');
                im.src = q.image; im.alt = '';
                im.className = 'console-card-qimg';
                cardQ.appendChild(im);
            }
        }
        if (q && cardCorrect) {
            // 盤の見出し — カードは「カード」（前は「正解 公開中」で、ドボンのカードが正解に見えた 2026-12-25 朝）
            const lab = cardCorrect.previousElementSibling;
            const labText = lab && [...lab.childNodes].find(n => n.nodeType === 3);
            if (labText) labText.textContent = this._isDoutQ(q) ? 'カード' : '正解';
            // 参加者の更新のたびに描き直すので、正解一覧のスクロール位置を持っておく
            const oldList = document.querySelector('#mans-full-ov .multi-ans-container') || cardCorrect.querySelector('.multi-ans-container');
            const keepScroll = oldList ? oldList.scrollTop : 0;
            cardCorrect.innerHTML = ""; // Clear previous content


            if (q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc')) {
                // Multi-answer / Assoc: manual reveal buttons with improved UI


                // For assoc, the hints are in q.c. For multi/ranking, correct answers are in q.correct (often same as q.c)
                const isAssoc = q.type.startsWith('assoc');
                const correctList = isAssoc ? q.c : (Array.isArray(q.correct) ? q.correct : [q.correct]);

                // Wrapper — 「広げる」で画面いっぱいの一覧にして、押しやすくする
                const wrapper = document.createElement('div');
                wrapper.className = 'multi-ans-wrapper' + (this._multiExpanded ? ' mans-full' : '');
                // 正解を表示したら、モニターは全部の答え（ヒント）を出す — 司会者の一覧も全部開いた形に（前は「残りを開く 2/3」「ヒント2を開く」のまま 2026-12-25 朝）
                const allOpen = (this.currentStepId || 0) >= 5;
                const isOpenAt = (i) => allOpen || !!(this.revealedMultiIndices && this.revealedMultiIndices[i]);
                const openN = correctList.filter((_, i) => isOpenAt(i)).length;
                const head = document.createElement('div');
                head.className = 'mans-head';
                const restN = correctList.length - openN;
                const openBtns = (!isAssoc && restN > 0)
                    ? `${q.type.startsWith('ranking') ? '<button type="button" class="mans-open" data-open="bottom">下から開く</button>' : ''}<button type="button" class="mans-open" data-open="rest">残りを開く</button>` : '';
                // 連想は「次のヒントを開く」をはっきり置く（前はヒントの行を押すしかなく、開け方が分からなかった 2026-12-20）
                const hintNext = isAssoc ? correctList.findIndex((_, i) => !isOpenAt(i)) : -1;
                // 問題を出す前はヒントを開けない（前は番号の表示中から「ヒント1を開く」が押せた 2026-12-22 夜）
                const preQ = isAssoc && (this.currentStepId || 0) < 2;
                const hintBtn = isAssoc && hintNext >= 0 && !preQ ? `<button type="button" class="mans-open mans-hint-next">ヒント${hintNext + 1}を開く</button>` : '';
                head.innerHTML = `<span class="mans-q">${this._multiExpanded ? String(q.q || '').replace(/</g, '&lt;') : ''}</span><span class="mans-count">${isAssoc ? `ヒント ${openN} / ${correctList.length}` : `${openN} / ${correctList.length}`}</span>${openBtns}${hintBtn}${isAssoc ? '' : `<button type="button" class="mans-expand">${this._multiExpanded ? '閉じる' : '広げる'}</button>`}`;
                const hb = head.querySelector('.mans-hint-next');
                // 押した時に次のヒントを数え直す（素早く続けて押すと、同じヒントを開いて閉じ、5回で3つしか開かなかった — テスター83）
                if (hb) hb.onclick = (e) => {
                    e.stopPropagation();
                    // ダブルクリック・指の2度押しで2つ開かない（2026-12-25 確かめ直し C20）。進行ボタンと同じ 0.4秒。ゆっくり続けて押せば1つずつ開く
                    if (e.isTrusted && Date.now() - (this._hintPressAt || 0) < 400) return;
                    this._hintPressAt = Date.now();
                    const nx = correctList.findIndex((_, i) => !(this.revealedMultiIndices && this.revealedMultiIndices[i]));
                    if (nx >= 0) this.toggleMultiAnswer(nx);
                    this.renderUnifiedConsole(App.Data.players || {});
                };
                head.querySelectorAll('.mans-open:not(.mans-hint-next)').forEach(b => {
                    b.onclick = (e) => { e.stopPropagation(); this.openMultiAnswers(correctList.length, b.dataset.open); };
                });
                // 連想はヒントが数個で広げる必要がない（広げると多答の画面と「一覧にない」が出ていた）
                if (isAssoc && this._multiExpanded) this._multiExpanded = false;
                if (!isAssoc) head.querySelector('.mans-expand').onclick = (e) => {
                    e.stopPropagation();
                    this._multiExpanded = !this._multiExpanded;
                    this.renderUnifiedConsole(App.Data.players || {});
                };
                wrapper.appendChild(head);

                // Scroll Container
                const container = document.createElement('div');
                container.className = 'multi-ans-container';

                // 連想のヒントは開く順に上から1列（前は2列で、答えの行が1マス取ってジグザグに並んでいた）
                if (isAssoc) container.classList.add('mans-assoc');
                if (isAssoc) {
                    // 連想の答えは、ヒントのタイルと見間違えないよう、押せる箱にせず1行の文字で（押しても何も起きない）
                    const ansHeader = document.createElement('div');
                    ansHeader.className = 'mans-answer';
                    ansHeader.innerHTML = `<span>答え</span>${this._esc(Array.isArray(q.correct) ? q.correct.join('、') : (q.correct || ''))}`;
                    container.appendChild(ansHeader);
                }

                // 連想のヒントは1から順に開ける（前は好きな順に開けられ、ヒント3だけ開けて正解すると5点になった）
                //   押せるのは次のヒントと、直す時のための最後に開けたヒントだけ
                const nextHint = isAssoc ? correctList.findIndex((_, i) => !(this.revealedMultiIndices && this.revealedMultiIndices[i])) : -1;
                const lastHint = isAssoc ? (nextHint === -1 ? correctList.length - 1 : nextHint - 1) : -1;
                correctList.forEach((ans, idx) => {
                    const item = document.createElement('div');
                    const isRevealed = isOpenAt(idx);
                    const hintLocked = isAssoc && (preQ || allOpen || (idx !== nextHint && idx !== lastHint));

                    // 連想のヒントは「開いた」だけで正解ではない — 正解と同じ緑と✓にしない（.hint）
                    // 正解を出した時にまとめて開いた答え（だれも言っていない答え）は、緑の✓にしない（前は全部が正解の色に見えた 2026-12-26 朝）
                    const byRest = !!(this._multiRest && this._multiRest.qi === App.State.currentQIndex && this._multiRest.map[idx]);
                    const byReveal = !isAssoc && (byRest || allOpen && !(this.revealedMultiIndices && this.revealedMultiIndices[idx]));
                    item.className = 'multi-ans-item' + (isRevealed ? ' revealed' : '') + (isAssoc ? ' hint' : '') + (hintLocked ? ' locked' : '') + (byReveal ? ' by-reveal' : '');

                    const isRanking = q.type.startsWith('ranking');
                    const idxLabel = isRanking ? `${idx + 1}位` : (isAssoc ? `ヒント${idx + 1}` : `${idx + 1}`);

                    // Internal Structure: Index | Text | Check
                    item.innerHTML = `
                        <div class="multi-ans-idx">${idxLabel}</div>
                        <div class="multi-ans-text" title="${ans}">${ans}</div>
                        <div class="multi-ans-check">${isAssoc ? (isRevealed ? '公開中' : '') : byReveal ? '' : '✓'}</div>
                    `;

                    item.onclick = (e) => {
                        e.stopPropagation();
                        if (hintLocked) return;
                        this.toggleMultiAnswer(idx);
                        if (isAssoc) { this.renderUnifiedConsole(App.Data.players || {}); return; }

                        // Local Toggle
                        const newStatus = !!(this.revealedMultiIndices && this.revealedMultiIndices[idx]);
                        if (newStatus) {
                            item.classList.add('revealed');
                        } else {
                            item.classList.remove('revealed');
                        }
                        const n = container.querySelectorAll('.multi-ans-item.revealed').length;
                        const c = wrapper.querySelector('.mans-count');
                        if (c) c.textContent = `${n} / ${correctList.length}`;
                    };
                    container.appendChild(item);
                });

                wrapper.appendChild(container);
                // 広げている間は下の判定ボタンが隠れるので、ここにも出す（答えを押すと正解、どれでもない時は✕）
                if (this._multiExpanded) {
                    const foot = document.createElement('div');
                    foot.className = 'mans-foot';
                    const who = (App.Data.players || {})[this.turnOrder && this.turnOrder[this.turnIndex]] || null;
                    foot.innerHTML = `<span class="mans-who">${who ? `${String(who.name || '').replace(/</g, '&lt;')} さんの番 ／ ` : ''}答えを押して正解</span><button type="button" class="mans-ng" aria-label="不正解">✕</button>`;
                    foot.querySelector('.mans-ng').onclick = (e) => {
                        e.stopPropagation();
                        const ng = document.querySelector('#hc-judge .hc-judge-ng') || document.querySelector('[data-desk-judge="0"]');
                        if (ng) ng.click(); else App.Ui.showToast('今は判定できません');
                    };
                    wrapper.appendChild(foot);
                }
                // 広げた一覧は画面の一番上の層に（親の重なり順に閉じ込められて、下のバーに隠れないように）
                const wasFull = document.querySelector('#mans-full-ov:not(.sh-out)');
                if (this._multiExpanded) {
                    document.getElementById('mans-full-ov')?.remove();
                    wrapper.id = 'mans-full-ov';
                    window.App.Sheet.show(wrapper, () => wrapper.querySelector('.mans-expand')?.click(), { full: true, still: !!wasFull });
                } else { window.App.Sheet.hide(wasFull); cardCorrect.appendChild(wrapper); }
                container.scrollTop = keepScroll;
                document.body.classList.toggle('mans-open', !!this._multiExpanded);

            } else if (q.type === 'choice' && Array.isArray(q.c) && q.c.length) {
                // 択一: 司会者にも A〜D に何が並んでいるかを見せ、正解（ダウトは当たり）に印を付ける
                const corr = Array.isArray(q.correct) ? q.correct.map(Number) : [Number(q.correctIndex)];
                const trap = q.mode === 'dobon' || q.mode === 'multi' || q.multi;
                const lab = (i) => (q.ox ? '' : App.ChoiceLabel(i, App.PrefixOf(q))); // 〇✕は記号を付けない（中身が〇・✕）
                // それぞれを何人が選んだか（左に寄せて横いっぱいに並べる）
                const cnt = q.c.map(() => 0);
                this._answerRows(Object.keys(players || {}).map(id => ({ id, ...players[id] }))).forEach(p => {
                    const a = p && p.lastAnswer;
                    if (a === null || a === undefined || a === '') return;
                    (Array.isArray(a) ? a : [a]).forEach(x => { const i = parseInt(x); if (!isNaN(i) && i >= 0 && i < cnt.length) cnt[i]++; });
                });
                cardCorrect.innerHTML = `<div class="hc-choices">${q.c.map((c, i) => `<div class="hc-choice${corr.includes(i) ? (trap ? ' trap' : ' ok') : ''}"><b>${lab(i)}</b><span>${this._esc(c)}</span>${corr.includes(i) ? `<i>${trap ? 'ドボン' : '正解'}</i>` : ''}<em class="${cnt[i] ? '' : 'zero'}">${cnt[i]}人</em></div>`).join('')}</div>`;
            } else if (q.type === 'sort' && Array.isArray(q.c) && q.c.length) {
                // 並べ替え・順位予想: 候補を全部並べ、正しい順番を左に（前は正解の1行だけで、候補が見えなかった 2026-12-25 朝）
                const order = Array.isArray(q.correct) ? q.correct.map(Number) : String(q.correct || '').split('').map(ch => ch.charCodeAt(0) - 65);
                const RPk = q.rp && window.App.RankPick;
                // 競馬は4位以下の着順も「4位」「5位」で（2026-12-28 持ち主）
                const shownN = RPk && RPk.revealLen ? RPk.revealLen(q, App.Data.currentConfig || {}) + (RPk.restOrder ? RPk.restOrder(q, App.Data.currentConfig || {}).length : 0) : order.length;
                const top = order.slice(0, shownN);
                const rest = q.c.map((_, i) => i).filter(i => !top.includes(i));
                const unit = q.rp ? '位' : '';
                // 並びは順位の番号で分かるので、緑にしない（緑は〇✕だけ。前は正解を出す前から緑だった 2026-12-26 朝）
                // 競馬は4位以下を1行にまとめる（スマホで解答済みの一覧が下に押し出されていた 2026-12-29 持ち主 ダービーの点検 9）
                //   順位の入っていない候補も1行に
                const fold = !!(RPk && RPk.isKeiba && RPk.isKeiba(q));
                const shownTop = fold ? top.slice(0, 3) : top;
                // 順位の横に解答者と同じ記号（A・B・C…）— 予想は記号（E A C D）で届くので、記号と項目を対で見せる（2026-12-30 持ち主「横に選択肢ないと、順番ピンとこない」）
                const key = (ix) => `<u class="hc-key">${String.fromCharCode(65 + ix)}</u>`;
                const names = (l) => l.map(ix => `${String.fromCharCode(65 + ix)} ${this._esc(q.c[ix])}`).join('・');
                const foldRow = (fold && top.length > 3 ? `<div class="hc-choice"><b>4〜</b><span>${names(top.slice(3))}</span></div>` : '')
                    + (fold && rest.length ? `<div class="hc-choice"><b>—</b><span>${names(rest)}</span></div>` : '');
                cardCorrect.innerHTML = `<div class="hc-choices">${shownTop.map((ix, r) => `<div class="hc-choice"><b>${r + 1}${unit}</b>${key(ix)}<span>${this._esc(q.c[ix])}</span></div>`).join('')}${foldRow}${fold ? '' : rest.map(ix => `<div class="hc-choice"><b>—</b>${key(ix)}<span>${this._esc(q.c[ix])}</span></div>`).join('')}</div>`;
            } else {
                // Single Answer (Normal)
                cardCorrect.textContent = this.getAnswerString(q) || "---";
            }
        }

        // Sort players by answerTime/buzzTime
        const playerIds = Object.keys(players);
        const sortedPlayers = playerIds
            .map(id => ({ id, ...players[id] }))
            // .filter(p => p.lastAnswer !== null || p.buzzTime) // REMOVED: Show all players for manual judging
            .sort((a, b) => {
                // 早押しは押した順（手書きの答えが届いた時刻ではなく）
                //   判定すると押した時刻が消えるので、問題ごとに最初に押した時刻を覚えておき、それで並べる
                //   （前は判定した人が後ろへ回り、新しい順やばらばらに見えた）
                const isBuzzMode = (App.Data.currentConfig || {}).mode === 'buzz';
                const qk = App.State.currentQIndex;
                if (!this._pressAt || this._pressAt.q !== qk) this._pressAt = { q: qk, t: {} };
                const mem = this._pressAt.t;
                [a, b].forEach(p => { if (p.buzzTime && mem[p.id] === undefined) mem[p.id] = this.buzzEffectiveTime(p); });
                const t = (p) => isBuzzMode && mem[p.id] !== undefined ? mem[p.id] : (p.answerTime || (mem[p.id] !== undefined ? mem[p.id] : Infinity));
                return t(a) - t(b) || String(a.id).localeCompare(String(b.id));
            });

        this.renderAnswerDesk(sortedPlayers);

        // 判定は解答ボード（renderAnswerDesk）で行う — 以前の判定キューは使わない
    },

    // =========================================================
    // 数字予想（numgame）— 項目ごとの数（例: チェーン店の店舗数）を順番に
    // 選んで足していくゲーム。1問の中でゲームが最後まで進む。
    //   blackjack: 各自が自分の合計に足す。目標を超えたら脱落、ストップ可。
    //              最後に目標以下で一番近い人が勝ち
    //   burst:     全員で1つの合計に足していく。目標を超えさせた人が負け
    // 状態は rooms/{id}/status/ng に置き、モニター（viewer.js）と解答者
    // （player.js）はそれを表示する。解答者は自分の番に players/{me}/ngPick
    // へ選んだ項目（またはストップ）を書き、出題者側がここで処理する。
    // =========================================================
    _ng: null,

    startNumGame: function (q) {
        const roomId = App.State.currentRoomId;
        const players = App.Data.players || {};
        let order = (this.turnOrder && this.turnOrder.length) ? this.turnOrder.filter(id => players[id]) : Object.keys(players);
        order = order.filter(id => (players[id] || {}).isAlive !== false);
        // カードのルール（card_rules.js）— 引く順番「点の低い人から」・勝ち方・超えたら・ストップ
        const conf = App.Data.currentConfig || {};
        if (conf.turnFirst === 'low') order = order.map((id, i) => ({ id, i, s: Number((players[id] || {}).periodScore) || 0 })).sort((a, b) => (a.s - b.s) || (a.i - b.i)).map(x => x.id);
        const names = {};
        order.forEach(id => { names[id] = (players[id] && players[id].name) || '---'; });
        const items = (q.items || []).map(it => ({ name: String(it.name || ''), value: Number(it.value) || 0 }));
        this._ng = {
            rule: (conf.ngWin || (q.ngRule === 'burst' ? 'burst' : 'near')) === 'burst' ? 'burst' : 'blackjack',
            bustReset: conf.ngBust === 'reset', // 超えたら0に戻って続ける（前は脱落だけ）
            canStop: conf.ngStop !== 'off',
            target: Number(q.target) || 100,
            unit: q.unit || '',
            theme: q.q || '',
            items,
            used: [],
            values: {},
            order,
            names,
            totals: {},
            shared: 0,
            out: {},
            turnIdx: 0,
            resolved: false,
            last: null,
            seq: 0,
            finished: false,
            result: null,
            showResult: false,
            history: []
        };
        order.forEach(id => { this._ng.totals[id] = 0; });
        // 前のゲームの選択が残らないように
        order.forEach(id => window.db.ref(`rooms/${roomId}/players/${id}/ngPick`).remove());
        if (!order.length) App.Ui.showToast('参加者 0人');
        this.pushNumGame();
        this.renderNumGameConsole();
    },

    // 今の番の人（脱落・ストップした人は飛ばす）
    ngCurrentId: function () {
        const ng = this._ng;
        if (!ng || ng.finished || !ng.order.length) return null;
        return ng.order[ng.turnIdx % ng.order.length] || null;
    },

    // 1周が終わった時、残りの項目が引く人数より少なければ、そこで終える
    //   （前は項目数が人数で割り切れないと、1人だけ多く引けた）
    ngRoundShort: function (pid) {
        const ng = this._ng;
        ng.picks = ng.picks || {};
        ng.picks[pid] = (ng.picks[pid] || 0) + 1;
        const active = ng.rule === 'burst' ? ng.order : this.ngActiveIds();
        if (!active.length) return false;
        const counts = active.map(id => ng.picks[id] || 0);
        const roundDone = counts.every(c => c === counts[0]);
        return roundDone && (ng.items.length - ng.used.length) < active.length;
    },
    ngActiveIds: function () {
        const ng = this._ng;
        return ng.order.filter(id => !ng.out[id]);
    },

    pushNumGame: function () {
        const ng = this._ng;
        if (!ng) return;
        const roomId = App.State.currentRoomId;
        const cur = this.ngCurrentId();
        window.db.ref(`rooms/${roomId}/status`).update({
            step: 'numgame',
            qIndex: App.State.currentQIndex,
            currentAnswerer: cur,
            currentAnswererName: cur ? ng.names[cur] : null,
            isTurnMode: true,
            ng: {
                rule: ng.rule, target: ng.target, unit: ng.unit, theme: ng.theme,
                items: ng.items.map(it => it.name),
                values: ng.values, used: ng.used.length ? ng.used : null,
                order: ng.order, names: ng.names, totals: ng.totals, shared: ng.shared, canStop: ng.canStop, bustReset: ng.bustReset || null,
                out: Object.keys(ng.out).length ? ng.out : null,
                turn: cur, resolved: ng.resolved, last: ng.last, seq: ng.seq,
                finished: ng.finished, result: ng.result, showResult: ng.showResult,
                history: ng.history.slice(-8)
            }
        });
        this.updateNumGameMainButton();
    },

    // 解答者が選んだ項目（players/{id}/ngPick）を処理する（players の購読から呼ぶ）
    processNumGamePick: function (players) {
        const ng = this._ng;
        if (!ng || ng.finished || ng.resolved || this.currentStepId !== 2) return;
        const cur = this.ngCurrentId();
        const pick = cur && players && players[cur] && players[cur].ngPick;
        if (!pick) return;
        window.db.ref(`rooms/${App.State.currentRoomId}/players/${cur}/ngPick`).remove();
        if (pick.stand) this.ngStand(cur);
        else this.ngApplyPick(cur, parseInt(pick.idx));
    },

    ngApplyPick: function (pid, idx) {
        const ng = this._ng;
        if (!ng || ng.finished || ng.resolved || pid !== this.ngCurrentId()) return;
        if (isNaN(idx) || idx < 0 || idx >= ng.items.length || ng.used.includes(idx)) return;
        const item = ng.items[idx];
        ng.used.push(idx);
        ng.values[idx] = item.value;
        let total, bust = false;
        if (ng.rule === 'burst') {
            ng.shared += item.value;
            total = ng.shared;
            bust = ng.shared > ng.target;
        } else {
            ng.totals[pid] = (ng.totals[pid] || 0) + item.value;
            total = ng.totals[pid];
            bust = total > ng.target;
            if (bust && ng.bustReset) ng.totals[pid] = 0;
            else if (bust) ng.out[pid] = 'bust';
        }
        ng.seq += 1;
        ng.last = { pid, name: ng.names[pid], idx, item: item.name, value: item.value, total, bust };
        ng.history.push({ name: ng.names[pid], item: item.name, value: item.value });
        ng.resolved = true;
        if (ng.rule === 'burst' && bust) this.ngFinish({ loser: pid });
        else if (ng.used.length >= ng.items.length) this.ngFinish({});
        else if (ng.rule === 'blackjack' && !this.ngActiveIds().length) this.ngFinish({});
        else if (this.ngRoundShort(pid)) this.ngFinish({});
        this.pushNumGame();
        this.renderNumGameConsole();
    },

    // 近づけた人が勝ち: この人はここで止める
    ngStand: function (pid) {
        const ng = this._ng;
        if (!ng || ng.finished || ng.rule !== 'blackjack' || ng.canStop === false || pid !== this.ngCurrentId()) return;
        ng.out[pid] = 'stand';
        ng.seq += 1;
        ng.last = { pid, name: ng.names[pid], stand: true, total: ng.totals[pid] || 0 };
        ng.resolved = true;
        if (!this.ngActiveIds().length) this.ngFinish({});
        this.pushNumGame();
        this.renderNumGameConsole();
    },

    // 次の人へ（脱落・ストップした人は飛ばす）
    ngAdvance: function () {
        const ng = this._ng;
        if (!ng || ng.finished) return;
        const n = ng.order.length;
        for (let k = 1; k <= n; k++) {
            const i = (ng.turnIdx + k) % n;
            if (ng.rule === 'burst' || !ng.out[ng.order[i]]) { ng.turnIdx = i; break; }
        }
        ng.resolved = false;
        this.pushNumGame();
        this.renderNumGameConsole();
    },

    ngFinish: function ({ loser }) {
        const ng = this._ng;
        ng.finished = true;
        if (ng.rule === 'burst') {
            ng.result = loser
                ? { loser: ng.names[loser], winners: ng.order.filter(id => id !== loser).map(id => ng.names[id]), text: `${ng.names[loser]} さんが ${ng.target}${ng.unit} を超えました` }
                : { winners: [], text: '最後まで誰も超えませんでした' };
        } else {
            let best = -1;
            ng.order.forEach(id => { const t = ng.totals[id] || 0; if (t <= ng.target && t > best) best = t; });
            const winners = best < 0 ? [] : ng.order.filter(id => (ng.totals[id] || 0) === best).map(id => ng.names[id]);
            ng.result = { winners, best, text: winners.length ? `${ng.target}${ng.unit} に一番近い ${best}${ng.unit}` : '全員が目標を超えました' };
        }
        // 勝った人に得点（ルール › 正解 › 勝った人。前は問題の配点）・負けた人は減点（ルール › 誤答）
        const q = App.Data.studioQuestions[App.State.currentQIndex] || {};
        const cf = App.Data.currentConfig || {};
        const pts = cf.uniformPts !== undefined && cf.uniformPts !== '' ? Number(cf.uniformPts) || 0 : (q.points || 1);
        const loss = Math.max(0, Number(cf.ngLoss) || 0);
        // 超えさせた人の負け: 負けは超えさせた人だけ。近い人が勝ち: 勝った人のほかは全員負け
        const roomId = App.State.currentRoomId;
        ng.order.forEach(id => {
            const win = (ng.result.winners || []).includes(ng.names[id]);
            window.db.ref(`rooms/${roomId}/players/${id}`).once('value', snap => {
                const p = snap.val();
                if (!p) return;
                const lost = !win && (ng.rule === 'burst' ? (ng.result.loser === ng.names[id]) : true);
                snap.ref.update(win
                    ? { lastResult: 'win', periodScore: (p.periodScore || 0) + pts, totalScore: (p.totalScore || 0) + pts }
                    : { lastResult: 'lose', periodScore: (p.periodScore || 0) - (lost ? loss : 0), totalScore: (p.totalScore || 0) - (lost ? loss : 0) });
            });
        });
    },

    updateNumGameMainButton: function () {
        const ng = this._ng;
        const btnMain = document.getElementById('btn-phase-main');
        if (!ng || !btnMain || this.currentStepId !== 2) return;
        btnMain.classList.remove('action-ready');
        btnMain.classList.add('action-next');
        if (ng.finished && !ng.showResult) {
            btnMain.textContent = '結果発表';
            btnMain.onclick = () => { ng.showResult = true; this.pushNumGame(); this.renderNumGameConsole(); };
        } else if (ng.finished) {
            btnMain.textContent = this._nextLabel();
            btnMain.onclick = () => { this._ng = null; this.renderNumGameConsole(); this.goNext(); };
        } else if (ng.resolved) {
            btnMain.textContent = '次の人へ';
            btnMain.onclick = () => this.ngAdvance();
        } else {
            const cur = this.ngCurrentId();
            btnMain.textContent = cur ? `${ng.names[cur]} さんの選択待ち` : '参加者待ち';
            btnMain.onclick = () => App.Ui.showToast('解答者が選ぶか、下の一覧から代わりに選んでください');
        }
        this.syncMainButton();
    },

    // 出題者画面: 順番・合計・項目の一覧（押すと今の番の人の代わりに選べる）
    renderNumGameConsole: function () {
        const view = document.getElementById('host-control-view');
        let box = document.getElementById('numgame-console');
        const ng = this._ng;
        if (view) view.classList.toggle('numgame-active', !!ng);
        if (!ng) { if (box) box.remove(); return; }
        if (!box) {
            box = document.createElement('div');
            box.id = 'numgame-console';
            box.style.cssText = 'width:100%; max-width:600px; margin:0 0 12px;';
            const main = document.querySelector('#host-control-view .simple-studio-main');
            const card = document.querySelector('#host-control-view .console-card-wrapper');
            if (main) main.insertBefore(box, card || null);
        }
        const esc = (v) => this._esc(v);
        const cur = this.ngCurrentId();
        const isBJ = ng.rule === 'blackjack';
        const unit = esc(ng.unit);
        const players = ng.order.map(id => {
            const out = ng.out[id];
            const t = ng.totals[id] || 0;
            return `<div style="display:flex; align-items:center; gap:8px; padding:6px 10px; border-radius:8px; background:${id === cur && !ng.finished ? 'rgba(220, 192, 120,0.2)' : '#1f2430'}; border:1px solid ${id === cur && !ng.finished ? '#dcc078' : '#333'};">
                <span style="flex:1 1 auto; min-width:4em; color:#fff; font-weight:bold; word-break:break-word; line-height:1.3;">${esc(ng.names[id])}${id === cur && !ng.finished ? '（番）' : ''}</span>
                ${isBJ ? `<span style="color:${out === 'bust' ? '#f87171' : '#dcc078'}; font-weight:900;">${t}${unit}</span>` : ''}
                ${out === 'bust' ? '<span style="color:#f87171; font-size:11px;">超えた</span>' : out === 'stand' ? '<span style="color:#8b8b95; font-size:11px;">ストップ</span>' : ''}
            </div>`;
        }).join('');
        const last = ng.last;
        const lastHtml = last ? (last.stand
            ? `<b>${esc(last.name)}</b> さんがストップ（合計 ${last.total}${unit}）`
            : `<b>${esc(last.name)}</b>：${esc(last.item)} ＝ <b style="color:#dcc078;">${last.value}${unit}</b>（${isBJ ? '合計' : '全体'} ${last.total}${unit}）${last.bust ? ' <b style="color:#f87171;">超えた！</b>' : ''}`)
            : 'まだ誰も選んでいません';
        const canHostPick = !ng.finished && !ng.resolved && !!cur;
        const grid = ng.items.map((it, i) => {
            const used = ng.used.includes(i);
            return `<button type="button" data-ng-idx="${i}" ${used || !canHostPick ? 'disabled' : ''} style="padding:6px 4px; border-radius:6px; font-size:12px; cursor:${used || !canHostPick ? 'default' : 'pointer'};
                background:${used ? '#111' : '#1f1f24'}; color:${used ? '#6b6b74' : '#e5e5e8'}; border:1px solid ${used ? '#222' : '#3a3a42'}; overflow:hidden; word-break:break-word; line-height:1.3;">
                ${esc(it.name)}<br><span style="color:${used ? '#dcc078' : '#6b6b74'}; font-weight:bold;">${used ? `${it.value}${unit}` : `(${it.value})`}</span></button>`;
        }).join('');
        const ngHasWin = !!ng.result && (isBJ ? (ng.result.winners || []).length > 0 : !!ng.result.loser);
        const resultHtml = ng.finished ? `<div style="margin-top:8px; padding:10px; border-radius:8px; background:${ngHasWin ? 'rgba(34,197,94,0.15)' : 'rgba(148,163,184,0.12)'}; border:1px solid ${ngHasWin ? '#22c55e' : '#64748b'}; color:#fff;">
            <b>結果：</b>${esc(ng.result.text)}<br>${isBJ
                ? `勝ち：${(ng.result.winners || []).map(esc).join('、') || 'なし'}`
                : (ng.result.loser ? `負け：${esc(ng.result.loser)}` : '引き分け')}</div>` : '';
        box.innerHTML = `
            <div style="color:#8b8b95; font-size:12px; margin-bottom:6px; border-bottom:1px solid #333; padding-bottom:5px;">
                カウントアップ ／ ${isBJ ? `目標 ${ng.target}${unit}・超えたら${ng.bustReset ? '0に戻る' : 'アウト'}` : `${ng.target}${unit} を超えたら負け`}
                ${!isBJ ? `<span style="float:right; color:#dcc078; font-weight:bold;">いまの合計 ${ng.shared}${unit}</span>` : ''}
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(min(100%, 150px), 1fr)); gap:6px; margin-bottom:8px;">${players}</div>
            <div style="color:#e5e5e8; font-size:14px; padding:8px 10px; background:#1a1a1a; border-radius:8px; margin-bottom:8px;">${lastHtml}</div>
            ${resultHtml}
            ${isBJ && canHostPick && ng.canStop !== false ? `<button type="button" id="ng-host-stand" style="margin:0 0 8px; padding:6px 14px; border-radius:8px; background:#2c2c33; color:#e5e5e8; border:1px solid #3a3a42; cursor:pointer;">${esc(ng.names[cur])} さんをストップにする</button>` : ''}
            <div style="color:#6b6b74; font-size:11px; margin-bottom:4px;">項目</div>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(92px, 1fr)); gap:4px; max-height:240px; overflow-y:auto;">${grid}</div>`;
        box.querySelectorAll('[data-ng-idx]').forEach(b => {
            b.onclick = () => { const c = this.ngCurrentId(); if (c) this.ngApplyPick(c, parseInt(b.dataset.ngIdx)); };
        });
        const standBtn = box.querySelector('#ng-host-stand');
        if (standBtn) standBtn.onclick = () => { const c = this.ngCurrentId(); if (c) this.ngStand(c); };
    },

    // 参加者と解答ボード。解答を送ってきた人（未判定）は名前が赤く光り、
    // 名前を押すと中央の解答ボードにその人の解答、右の○×で判定できる。
    // 選ぶまでは「解答待ち」。
    _deskSelected: null,
    // 並べ替えの解答（記号の並び "ADBC" など）を、項目名の並び「東海道 → 北陸 → …」にする
    // 行に入る短い並び — 全部の項目に付いている同じ終わり（「時代」など）は省く（行で「鎌倉時…」と切れた 2026-12-22 夜）
    //   順不同の券種（3連複・ワイドなど）は矢印でなく「・」（前は順番の予想に見えた 2026-12-28）
    sortAnswerShort: function (q, ans, bet) {
        const rt = window.App.RankPick && window.App.RankPick.ansText(q, ans);
        if (rt) return rt;
        if (!q || !Array.isArray(q.c)) return '';
        const RPk = window.App.RankPick;
        const unord = !!(q.rp && q.rp !== 'hb' && RPk && RPk.unorderedFor(q, bet));
        const all = q.c.map(String);
        let suf = '';
        if (all.length > 1) {
            const first = all[0];
            for (let k = 1; k < first.length; k++) {
                const tail = first.slice(-k);
                if (all.every(t => t.length > k && t.endsWith(tail))) suf = tail; else break;
            }
        }
        const marks = String(ans || '').split('');
        return marks.map(m => { const i = m.toUpperCase().charCodeAt(0) - 65; const t = i >= 0 && i < all.length ? all[i] : m; return suf ? t.slice(0, -suf.length) : t; }).join(unord ? '・' : '→');
    },
    sortAnswerNames: function (q, ans, bet) {
        const rt = window.App.RankPick && window.App.RankPick.ansText(q, ans);
        if (rt) return rt;
        if (!q || !Array.isArray(q.c)) return '';
        const RPk = window.App.RankPick;
        const unord = !!(q.rp && q.rp !== 'hb' && RPk && RPk.unorderedFor(q, bet));
        // 解答者の端末は、項目の元の並び（q.c）を A, B, C… として送る（player.js）
        const marks = String(ans || '').split('');
        const idxOf = (m) => { const k = m.toUpperCase().charCodeAt(0) - 65; return k >= 0 && k < q.c.length ? k : -1; };
        const names = marks.map(m => { const i = idxOf(m); return i >= 0 ? String(q.c[i]) : m; });
        return names.join(unord ? '・' : ' → ');
    },

    // 解答オープンを「1人ずつ」: 名前の札を押すとモニターのその人の答えがめくれる。「次をめくる」は席順
    renderFlipPanel: function () {
        const roomId = App.State.currentRoomId;
        const main = document.getElementById('console-btn-phase-main');
        if (!main || !roomId) return;
        let box = document.getElementById('hc-flip');
        if (!box) { box = document.createElement('div'); box.id = 'hc-flip'; main.parentElement.insertBefore(box, main); }
        this._opened = {};
        const paint = () => {
            const ps = Object.entries(App.Data.players || {}).filter(([, p]) => p && p.name && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '');
            const next = ps.find(([k]) => !this._opened[k]);
            box.innerHTML = `<div class="hcf-head"><span>めくる</span><b>${Object.keys(this._opened).length} / ${ps.length}</b></div>
                <div class="hcf-chips">${ps.map(([k, p]) => `<button type="button" class="hcf-chip${this._opened[k] ? ' on' : ''}" data-k="${k}">${this._esc(p.name)}</button>`).join('')}</div>
                <button type="button" class="hcf-next" ${next ? '' : 'disabled'}>${next ? '次をめくる' : '全員めくった'}</button>`;
            const open = (k) => {
                if (!k || this._opened[k]) return;
                this._opened[k] = true;
                window.db.ref(`rooms/${roomId}/status/openedAns/${k}`).set(true);
                paint();
            };
            box.querySelectorAll('.hcf-chip').forEach(b => { b.onclick = () => open(b.dataset.k); });
            box.querySelector('.hcf-next').onclick = () => next && open(next[0]);
        };
        paint();
    },

    // 一斉 × キーボードの判定一覧 — 答えが届いた順に並べ、並びは判定しても変えない
    renderKeyboardJudge: function (board, players, q) {
        const RE = window.App.RuleEngine;
        const single = ((App.Data.currentConfig || {}).answerAttempts || 'single') === 'single';
        const qi = App.State.currentQIndex;
        this._kbAuto = this._kbAuto || {};
        const has = (p) => typeof p.lastAnswer === 'string' && p.lastAnswer.trim() !== '';
        const res = (p) => p.lastResult || p.pendingResult || null;
        const near = RE.isNear(App.Data.currentConfig || {}, q);
        const diff = (p) => { const d = near ? RE.nearDiff(q, p.lastAnswer) : null; return d === null ? Infinity : d; };
        const byTime = (a, b) => (Number(a.answerTime) || 0) - (Number(b.answerTime) || 0) || String(a.id).localeCompare(String(b.id));
        // ニアピンは近い順に並べる
        const list = players.filter(has).sort(near ? ((a, b) => (diff(a) - diff(b)) || byTime(a, b)) : byTime);
        // ニアピン: 全員が答えたか、締め切ったら、一番近い人（同じ差は全員）に〇・ほかは✕（あとで司会者が変えられる）
        const waitingN = players.filter(p => !has(p) && p.isAlive !== false && !p.cleared).length;
        //   答えが増えたら付け直す。司会者が手で変えたら、その問題はもう自動で付けない
        const nk = `${qi}:near`;
        if (near && !this._kbAuto[nk] && list.length && (waitingN === 0 || [3, 4].includes(this.currentStepId)) && this.currentStepId < 5) {
            const wins = new Set(RE.nearWinIds(App.Data.currentConfig || {}, q, list));
            this._nearRank = { qi, ranks: RE.nearRanks(q, list) };
            list.forEach(p => { const want = wins.has(p.id) ? 'win' : 'lose'; if (res(p) !== want) this.updatePlayerScore(p.id, want === 'win', true); });
        }
        // 正解と同じ文字は、先に〇を付ける（あとで司会者が変えられる）
        if (!near && single && [2, 3].includes(this.currentStepId)) list.forEach(p => {
            const k = `${qi}:${p.id}`;
            if (this._kbAuto[k] || res(p)) return;
            this._kbAuto[k] = true;
            // Wiki検索 — 選んだ記事で決める（正解の記事が無い問題は、名前が正解と同じ時だけ〇）
            if (RE.wikiOn(App.Data.currentConfig || {}, q)) {
                const j = RE.wikiJudge(q, p);
                if (j !== null) this.updatePlayerScore(p.id, j, true);
                return;
            }
            if (RE.textMatches(q, p.lastAnswer)) this.updatePlayerScore(p.id, true, true);
        });
        const esc = (t) => this._esc(String(t));
        const waiting = players.filter(p => !has(p) && p.isAlive !== false && !p.cleared).length;
        const nOk = list.filter(p => res(p) === 'win').length;
        board.innerHTML = `
            <div class="kbj-head"><span>解答 ${list.length}人${waiting ? `・まだ ${waiting}人` : ''}</span><span>${near ? '一番近い' : '正解'} ${nOk}人</span></div>
            <div class="kbj-list">${list.length ? list.map(p => {
                const r = res(p);
                const locked = !single && !!p.lastResult;
                return `<div class="kbj-row${r === 'win' ? ' ok' : r === 'lose' ? ' ng' : ''}">
                    <span class="kbj-name">${esc(p.name || '---')}</span>
                    <span class="kbj-ans">${esc(p.lastAnswer)}${near && diff(p) !== Infinity ? `<small class="kbj-diff">差 ${esc(+diff(p).toFixed(4))}${esc(RE.isNearDate(q) ? '日' : '')}</small>` : ''}</span>
                    <button type="button" class="kbj-b kbj-ok${r === 'win' ? ' on' : ''}" data-kbj="${p.id}" data-ok="1" ${locked ? 'disabled' : ''}>〇</button>
                    <button type="button" class="kbj-b kbj-ng${r === 'lose' ? ' on' : ''}" data-kbj="${p.id}" data-ok="0" ${locked ? 'disabled' : ''}>✕</button>
                </div>`;
            }).join('') : this.currentStepId < 2 ? '<div class="kbj-none kbj-before">問題は解答者に未表示</div>' : '<div class="kbj-none">解答待ち</div>'}</div>`;
        board.querySelectorAll('[data-kbj]').forEach(b => {
            b.onclick = () => {
                const ok = b.dataset.ok === '1';
                const p = list.find(x => x.id === b.dataset.kbj);
                if (!p || res(p) === (ok ? 'win' : 'lose')) return;
                if (near) this._kbAuto[nk] = true;
                this.updatePlayerScore(p.id, ok, true);
            };
        });
    },

    renderAnswerDesk: function (sortedPlayers) {
        let listEl = document.getElementById('console-player-horizontal-list');
        const board = document.getElementById('console-answer-board');
        const judge = document.getElementById('console-judge-panel');
        if (!listEl || !board || !judge) return;
        this._deskPlayers = sortedPlayers;
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        const resultOf = (p) => (p && (p.lastResult || p.pendingResult)) || null;
        // 早押しで解答権を取った人／順番で今答えている人 — 口頭だと解答データが
        // 届かないので、この人は「解答中」として判定できるようにする
        const mode = (App.Data.currentConfig || {}).mode;
        // 早押しは押した人を押した順に並べるので、見出しも「押した順」に（前は「解答済み」）
        const deskHead = document.getElementById('console-desk-head');
        let activeId = null;
        if (mode === 'buzz') activeId = this.buzzWinner || null;
        else if (mode === 'nominate') activeId = this._nominatedId || null;
        else if ((mode === 'turn' || mode === 'solo') && [2, 3].includes(this.currentStepId) && this.turnOrder && this.turnOrder.length) {
            activeId = this.turnOrder[this.turnIndex] || null;
        }
        // 多答は1つの問題の中で何度も番が回ってくる — 前に〇✕を付けた人でも、今の番なら判定できる
        //   （前は1つ正解した人・1度✕だった人の次の番で、〇✕が押せなくなっていた）
        const multiTurnQ = !!(q && /^(multi|ranking)/.test(q.type || '') && ['turn', 'nominate'].includes(mode));
        const isActive = (p) => !!(p && !p._hist && activeId && p.id === activeId && (multiTurnQ || !resultOf(p)));
        const hasAns = (p) => p && ((p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '') || isActive(p));
        if (activeId && isActive(sortedPlayers.find(p => p.id === activeId))) this._deskSelected = activeId;
        // 多答の順番・指名は、正解を出したら今の番の金枠を外す（前は発表のあとも残った 2026-12-25 朝）
        if (multiTurnQ && (this.currentStepId || 0) >= 4) this._deskSelected = null;
        if (deskHead) {
            // 一斉に答える形式は「何人中何人」を添える
            // 脱落した人は数えない（前は脱落した人がいても「0 / 3人」 2026-12-20 F8）
            const living = sortedPlayers.filter(p => p.isAlive !== false);
            const done = living.filter(p => hasAns(p)).length;
            // 順番・指名は、今の番の人（まだ答えていない）も並ぶので「解答済み」と言わない（2026-12-20 17時）
            deskHead.textContent = mode === 'buzz' ? '押した順'
                : mode === 'normal' && living.length ? `解答済み ${done} / ${living.length}人`
                : ['turn', 'solo', 'nominate'].includes(mode) ? '解答' : '解答済み';
        }

        this.renderParticipantsPage(this._byScore(sortedPlayers)); // 参加者の並びは点の順（同点は入った順）— 指名ボタンと同じ並び

        // 一斉 × キーボード: 全員の答えを一覧にして、1行ずつ〇✕（正解と同じ文字は先に〇）
        const kb = mode === 'normal' && q && q.type === 'free_written' && ((App.Data.currentConfig || {}).writeBy === 'keyboard' || (App.Data.currentConfig || {}).writeBy === 'search' || (App.Data.currentConfig || {}).nearPin);
        listEl.style.display = kb ? 'none' : '';
        judge.style.display = kb ? 'none' : '';
        board.classList.toggle('kb-board', kb);
        // 一覧の上に「解答 2人・まだ 1人」が出るので、上の「解答済み 2 / 3人」は出さない（2つ並んでいた 2026-12-25 朝）
        if (deskHead) deskHead.classList.toggle('hidden', kb);
        if (kb) { board._html = ''; listEl._html = null; this.renderKeyboardJudge(board, sortedPlayers, q); return; }

        // 押してから書く × 押した順 — 押してまだ書いている人も、押した順の列に先に並べる
        const wbQ = mode === 'buzz' && this.wbOn('queue');
        const isWriting = (p) => wbQ && !!p.buzzTime && !hasAns(p) && !resultOf(p);
        // 左の欄は解答した人（と早押しで解答権を取った人）だけ — 全員は「参加者を見る」
        //   全員が端末で答える形式は、答えを送らなかった人を並べない（判定で✕が付いても「解答済み」に出ていた）
        //   早押し・順番・指名や口頭の問題は、答えが届かなくても判定した人を並べる
        const voiced = ['buzz', 'turn', 'solo', 'nominate'].includes(mode) || !!(q && typeof q.type === 'string' && q.type.endsWith('_oral'));
        let shown = this._answerRows(sortedPlayers).filter(p => hasAns(p) || (resultOf(p) && voiced) || isWriting(p));
        // 多答を順番・指名で答える時は、1人1行にまとめる（〇の数を印に）— 前は2周目に同じ人が2行並び、下の行が判定の帯に隠れた。
        //   正解を出した時に「解答中」だった人も行に残す（前は一覧から消えた 2026-12-25 朝）
        if (multiTurnQ) {
            const byId = new Map();
            this._answerRows(sortedPlayers).forEach(r => {
                const o = byId.get(r.id) || { wins: 0, loses: 0, row: null, seen: false };
                const rr = resultOf(r);
                if (rr === 'win') o.wins++; else if (rr === 'lose') o.loses++;
                if (!o.row || !r._hist) o.row = r;
                if (hasAns(r) || rr || isActive(r)) o.seen = true;
                byId.set(r.id, o);
            });
            const turned = new Set(Object.keys((this._multiTurned && this._multiTurned.q === App.State.currentQIndex && this._multiTurned.ids) || {}));
            if (activeId) { turned.add(activeId); this._multiTurned = { q: App.State.currentQIndex, ids: Object.assign({}, (this._multiTurned && this._multiTurned.q === App.State.currentQIndex && this._multiTurned.ids) || {}, { [activeId]: true }) }; }
            shown = this._byScore(sortedPlayers).map(p => byId.get(p.id)).filter(o => o && (o.seen || turned.has(o.row.id)))
                .map(o => Object.assign({}, o.row, { _wins: o.wins, _loses: o.loses }));
        } else if (mode === 'normal') {
            // 一斉は点の順（モニターの札・参加者の並びと同じ。前は答えた順で、モニターとずれた 2026-12-25 朝）
            shown = this._byScore(shown);
        }
        // 行は一度べつの箱に作り、前と同じなら入れ替えない（参加者の書き込みのたびに全部を作り直していた）
        const rowsEl = listEl;
        listEl = document.createElement('div');
        if (!shown.length) {
            listEl.innerHTML = `<div class="desk-none">${mode === 'buzz' ? 'まだ押した人なし' : 'まだ解答なし'}</div>`; // 早押しは見出し「押した順」に合わせる（2026-12-25 朝）
        }
        // 1人1行: 札（選んだ記号・券種）→ 印（〇△✕）→ 名前 → 答え（右）。見た目は host_shell.css の .desk-row
        const shortAns = (p) => {
            const a = p.lastAnswer;
            if (a === null || a === undefined || a === '' || !q) return '';
            if (q.type === 'choice') return ''; // 記号の札で見える
            if (typeof a === 'string' && a.startsWith('data:image')) return '手書き';
            // ルーレットは候補（q.c）が空 — データベースは空の並びを残さないので、q.c が無くても名前に直す（前は「2:香川」2026-12-28）
            if (q.type === 'sort' && (Array.isArray(q.c) || q.rp)) return this.sortAnswerShort(q, a, p.rpBet) || String(a);
            return Array.isArray(a) ? a.join('・') : String(a);
        };
        shown.forEach(p => {
            const btn = document.createElement('button');
            btn.type = 'button';
            const answered = hasAns(p);
            const res = resultOf(p);
            const part = res === 'lose' && Number(p.partialHits) > 0; // 部分点は✕でなく「△」（前は不正解と同じ✕だった 2026-12-20）
            btn.className = 'desk-row'
                + (answered && !res ? ' is-open' : '')
                + (multiTurnQ ? (p._wins ? ' is-win' : p._loses && !isActive(p) ? ' is-lose' : '') : res === 'win' ? ' is-win' : part ? ' is-part' : res === 'lose' ? ' is-lose' : '')
                + (this._deskSelected === p.id ? ' is-sel' : '');
            // カードのドボンは「セーフ／ドボン」（〇✕だと司会者の画面だけ言葉が違った 2026-12-25 朝）
            const dobRow = this._isDoutQ(q);
            let mark = res === 'win' ? (dobRow ? 'セーフ ' : '〇 ') : part ? '△ ' : res === 'lose' ? (dobRow ? 'ドボン ' : '✕ ') : '';
            if (multiTurnQ) mark = p._wins ? `〇${p._wins > 1 ? p._wins : ''} ` : p._loses ? '✕ ' : ''; // まとめた行は〇の数
            btn.innerHTML = (mark ? `<span class="dr-mark">${mark}</span>` : '') + `<span class="dr-name">${this._esc(p.name || '---')}</span>`;
            const sa = answered ? shortAns(p) : '';
            if (sa) btn.dataset.ans = sa.length > 24 ? sa.slice(0, 24) + '…' : sa;
            // 択一 — 名前の横に選んだ記号
            if (answered && q && q.type === 'choice' && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '') {
                const arr = Array.isArray(p.lastAnswer) ? p.lastAnswer : [p.lastAnswer];
                const sym = arr.map(a => { const i = parseInt(a); return isNaN(i) ? a : App.ChoiceTag(q, i); }).join('・');
                const t = document.createElement('span');
                t.className = 'dr-tag';
                t.textContent = sym;
                btn.prepend(t);
            }
            // 順位予想で券種を解答者が選ぶ問題 — 名前の横に券種
            // 持ち点を賭ける時は賭けた点も（前は出なかった 2026-12-28 持ち主）
            const betName = answered && q && q.type === 'sort' && window.App.RankPick ? window.App.RankPick.betTagOf(q, p) : '';
            if (betName) {
                const t = document.createElement('span');
                t.textContent = betName;
                t.className = 'dr-tag desk-bet';
                btn.prepend(t);
            }
            // 今の番でまだ答えていない人は「解答中」（答えた人と見分ける）
            const waiting = isActive(p) && (p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === '') && !(multiTurnQ && this.currentStepId >= 4);
            if (isWriting(p) || waiting) {
                const w = document.createElement('span');
                w.className = 'dr-st';
                w.textContent = isWriting(p) ? '書いています' : '解答中';
                btn.appendChild(w);
            }
            btn.onclick = () => {
                this._deskSelected = p.id;
                this.renderAnswerDesk(this._deskPlayers || sortedPlayers);
            };
            listEl.appendChild(btn);
        });
        if (rowsEl._html !== listEl.innerHTML) {
            rowsEl._html = listEl.innerHTML;
            rowsEl.replaceChildren(...listEl.childNodes);
        }
        listEl = rowsEl;

        // 解答ボード — 行に入りきらない答え（手書き・長い文）だけを大きく見せる。口頭の問題は出さない
        const isOralQ = !!(q && typeof q.type === 'string' && q.type.endsWith('_oral'));
        const sel = sortedPlayers.find(p => p.id === this._deskSelected) || null;
        let big = false;
        if (!sel) {
            const anyAnswered = sortedPlayers.some(p => hasAns(p) && !resultOf(p));
            // 発表のあとも「解答待ち」に戻って見えないよう、判定が済んだ人がいれば結果の数を出す
            const rowsAll = this._answerRows(sortedPlayers); // 順番・指名は前の周の判定も数える
            const nWin = rowsAll.filter(p => resultOf(p) === 'win').length;
            // 部分点（並べ替え）は不正解と分けて数える（前は✕の数に入っていた 2026-12-20）
            const isPart = (p) => resultOf(p) === 'lose' && Number(p.partialHits) > 0;
            const nPart = rowsAll.filter(isPart).length;
            // 答えを送らなかった人は「無解答」— 正解の発表で✕が付いても不正解には数えない（前は不正解に入っていた 2026-12-20）
            const silent = (p) => this.currentStepId >= 3 && !voiced && p.isAlive !== false && !p.cleared && !hasAns(p);
            const nLose = rowsAll.filter(p => resultOf(p) === 'lose' && !isPart(p) && !(!p._hist && silent(p))).length;
            const nNone = sortedPlayers.filter(silent).length;
            const dobT = this._isDoutQ(q); // カードのドボン: 「セーフ／ドボン」で数える（2026-12-21 持ち主）
            // 結果の数は見出しの右に（説明の文は出さない）
            const sum = !anyAnswered && ((nWin + nLose + nPart) > 0 || this.currentStepId >= 4)
                ? `${dobT ? 'セーフ' : '正解'} ${nWin}・${nPart ? `部分点 ${nPart}・` : ''}${dobT ? 'ドボン' : '不正解'} ${nLose}${nNone ? `・未解答 ${nNone}` : ''}` : '';
            if (deskHead && sum) deskHead.innerHTML = `<span>${this._esc(deskHead.textContent)}</span><em>${sum}</em>`;
            board.innerHTML = ''; board._html = '';
        } else {
            const ans = sel.lastAnswer;
            const noData = (ans === null || ans === undefined || ans === '');
            let body = '';
            if (!hasAns(sel) || noData) {
                body = ''; // 「解答中」「書いています」は行に出ている
            } else if (typeof ans === 'string' && ans.startsWith('data:image')) {
                body = `<img src="${ans}" alt="">`;
                big = true;
            } else {
                let txt = ans;
                if (q && q.type === 'choice') {
                    const arr = Array.isArray(ans) ? ans : [ans];
                    txt = arr.map(a => { const i = parseInt(a); return isNaN(i) ? a : q.ox ? App.ChoiceTag(q, i) : `${App.ChoiceLabel(i, App.PrefixOf(q))}${q.c && q.c[i] ? `：${q.c[i]}` : ''}`; }).join(' / ');
                } else if (q && q.type === 'sort' && (Array.isArray(q.c) || q.rp)) {
                    // 並べ替え — 記号（ADBC）だけだと正解と見比べにくいので、項目名を並べた順に出す
                    txt = this.sortAnswerNames(q, ans, sel.rpBet) || ans;
                    // 順位予想で券種を解答者が選ぶ問題 — どの券種で予想したか
                    const bn = window.App.RankPick ? window.App.RankPick.betTagOf(q, sel) : '';
                    if (bn) txt = `${bn}：${txt}`;
                }
                body = `<div class="ab-text">${this._esc(String(txt))}</div>`;
                big = String(txt).length > 14; // 行に収まらない長い答えだけ大きく
            }
            const boardHtml = `<div class="ab-name">${this._esc(sel.name || '---')}</div>
                <div class="ab-body">${body}</div>`;
            // 同じ人の同じ答えなら作り直さない（手書きの絵を毎回読み直していた）
            if (board._html !== boardHtml) { board._html = boardHtml; board.innerHTML = boardHtml; }
        }
        board.classList.toggle('ab-on', big && !isOralQ);

        // 判定（選んだ人が解答済み・未判定の時だけ押せる）
        // 正解を表示したあとは判定しない（前は押せて「不正解にしました」と出るのに、点は〇のままだった。直す時は「1つ戻る」）
        const afterReveal = !!this._correctShown || this.currentStepId >= 5;
        // 書いて答える問題は、答えが届くまで〇✕を押せない（前は今の番の人が書く前から押せた 2026-12-22 夜）
        const sentAns = (p) => p && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
        const needSent = !!(q && /written/.test(q.type || ''));
        const canJudge = !afterReveal && !!(sel && hasAns(sel) && (!needSent || sentAns(sel)) && (multiTurnQ ? sel.id === activeId : !resultOf(sel)));
        const selRes = resultOf(sel);
        // 小さな〇✕は画面に出さない（下の帯の大きな〇✕が押す。host_console.js syncJudge が押せるかをここで読む）
        judge.innerHTML = `
            <button type="button" data-desk-judge="1" aria-label="正解" style="cursor:${canJudge ? 'pointer' : 'default'}">〇</button>
            <button type="button" data-desk-judge="0" aria-label="不正解" style="cursor:${canJudge ? 'pointer' : 'default'}">✕</button>
            ${selRes ? `<div class="dj-res">${this._isDoutQ(q) ? (selRes === 'win' ? 'セーフ' : 'ドボン') : selRes === 'win' ? '正解にしました' : '不正解にしました'}</div>` : ''}
            ${mode === 'solo' ? this.ladderControls() : ''}`;
        judge.querySelectorAll('[data-ladder]').forEach(b => { b.onclick = () => this.ladderAction(b.dataset.ladder); });
        judge.querySelectorAll('[data-desk-judge]').forEach(b => {
            b.onclick = () => {
                if (!canJudge) {
                    // 押しても何も起きないと分からないので、何をすればよいかを出す
                    if (afterReveal) App.Ui.showToast('判定は正解表示の前まで（直す時は「1つ戻る」）');
                    else if (mode === 'nominate' && !this._nominatedId) App.Ui.showToast('先に答える人を指名（参加者を見る → 名前を押す）');
                    else if (mode === 'buzz' && !this.buzzWinner) App.Ui.showToast('まだだれも押していません');
                    else if (sel && resultOf(sel)) App.Ui.showToast('この人はもう判定しました');
                    else App.Ui.showToast('判定できる解答がまだありません');
                    return;
                }
                const ok = b.dataset.deskJudge === '1';
                // パネル・パネル指名: パネルの点を入れて答えに裏返す（前は普通の判定に流れて1点だけ・パネルが開かず進めなかった）
                if (this._pb && this.pbJudge) { this.pbJudge(ok); return; }
                if (mode === 'buzz' && this.wbOn('queue')) this.judgeWrittenQueue(sel.id, ok); // 早押し×手書き（押した順に並べる）
                else if (mode === 'buzz' && sel.id === this.buzzWinner) this.judgeBuzz(ok); // 早押しの判定（誤答時の処理も含む）
                else if (mode === 'solo') this.judgeBuzz(ok);
                else this.updatePlayerScore(sel.id, ok);
                // 指名: 判定したら指名を外す — 外れたら別の人を指名し直せる（前は指名が残り、次の人を指名できなかった）
                if (mode === 'nominate' && this._nominatedId === sel.id && !multiTurnQ) {
                    this._nominatedId = null;
                    window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
                }
                // 次の未判定の人を自動で選ぶ
                const next = sortedPlayers.find(p => p.id !== sel.id && hasAns(p) && !resultOf(p));
                this._deskSelected = next ? next.id : sel.id;
            };
        });
    },

    // 参加者を点の順に並べる（同点は入った順）。参加者のページとパネルの指名ボタンで同じ並びにする（2026-12-20 持ち主）
    _byScore: function (list) {
        const keys = Object.keys(App.Data.players || {});
        const at = (p) => { const i = keys.indexOf(p.id); return i < 0 ? keys.length : i; };
        const base = list.slice().sort((a, b) => at(a) - at(b));
        const RE = App.RuleEngine;
        return RE && RE.sortPlayers ? RE.sortPlayers(base, App.Data.currentConfig || {}, 'periodScore') : base.sort((a, b) => (Number(b.periodScore) || 0) - (Number(a.periodScore) || 0));
    },

    // 「参加者を見る」のページ — 全員の名前と得点（解答済みは印付き）
    renderParticipantsPage: function (players) {
        const grid = document.getElementById('console-participants-grid');
        const title = document.getElementById('console-participants-title');
        if (!grid) return;
        // 部屋コードもここに（スマホは上の帯を1段にして、部屋の行をやめた 2026-12-28 持ち主「迷わないボタン」）
        if (title) title.textContent = `参加者（${players.length}人）` + (App.State.currentRoomId ? `・部屋 ${App.State.currentRoomId}` : '');
        const html = players.length ? players.map(p => {
            const answered = p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '';
            const out = p.isAlive === false;
            const canNominate = (App.Data.currentConfig || {}).mode === 'nominate' && [2, 3].includes(this.currentStepId) && !out;
            const nominated = this._nominatedId === p.id;
            // 判定の色（正解は緑・部分点は黄・不正解は赤。判定の前は金）
            const res = p.lastResult || p.pendingResult;
            const tint = res === 'win' ? 'rgba(16, 185, 129, 0.18)' : res === 'lose' ? (Number(p.partialHits) > 0 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(239, 68, 68, 0.14)') : '';
            return `<div class="pp-row${answered ? ' is-ans' : ''}${nominated ? ' is-nom' : ''}${out ? ' is-out' : ''}" ${canNominate ? `data-nominate="${p.id}"` : ''}${tint ? ` style="--pc-tint:${tint}"` : ''}>
                <div class="pp-name">${this._esc(p.name || '---')}</div>
                <div class="pp-meta">${nominated ? '指名中・' : canNominate ? '押して指名・' : ''}${p.periodScore || 0}点</div>
                <div class="st-line">${App.HostConsole ? App.HostConsole.statusHtml(p, App.Data.currentConfig || {}) : ''}</div>
            </div>`;
        }).join('') : '<div class="desk-none">まだ参加者がいません</div>';
        // 得点を打っている間は描き直さない（ほかの人の解答が届くと、打ちかけの数が消える）。離れたら最後に届いた分で描く（host_console.js addScoreControls）
        if (grid._typing) { grid._late = players; return; }
        grid._late = null;
        // 中身が前と同じなら描き直さない（参加者の書き込みのたびに全員分を作り直していた）
        if (grid._html === html) return;
        grid._html = html;
        grid.innerHTML = html;
        grid.querySelectorAll('[data-nominate]').forEach(el => {
            el.onclick = () => this.nominatePlayer(el.dataset.nominate);
        });
    },

    // 指名された人のみ解答: 参加者リストで押した人に解答権を渡す
    nominatePlayer: function (playerId) {
        const roomId = App.State.currentRoomId;
        if (!roomId || (App.Data.currentConfig || {}).mode !== 'nominate') return;
        if (![2, 3].includes(this.currentStepId)) { App.Ui.showToast('問題を出してから指名'); return; }
        const p = (App.Data.players || {})[playerId];
        if (!p) return;
        this._nominatedId = playerId;
        this._deskSelected = playerId;
        window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: playerId, currentAnswererName: p.name || '---', isTurnMode: true });
        App.Ui.showToast(`${p.name || '---'} さんを指名しました`);
        this.toggleParticipantsPage(false);
        this.startAnswerTimer(playerId);
        if (this._pb) this.pbRefresh();
        // 解答ボードと〇✕を描き直す — 前は参加者の変化を待っていて、指名しても〇✕が出なかった（連想・口頭の問題。2026-12-19 持ち主の通し試し）
        else if (this._deskPlayers) this.renderAnswerDesk(this._deskPlayers);
    },

    // 解答ボード ⇔ 参加者のページ
    toggleParticipantsPage: function (show) {
        this._showParticipants = (show === undefined) ? !this._showParticipants : !!show;
        const page = document.getElementById('console-participants-page');
        const desk = document.querySelector('#host-control-view .simple-player-section');
        const btn = document.getElementById('console-participants-toggle');
        if (page) page.classList.toggle('hidden', !this._showParticipants);
        if (desk) desk.classList.toggle('hidden', this._showParticipants);
        // 参加者リストのページは参加者だけ（答える順番の設定・問題/正解・進行ボタンは隠す）
        document.getElementById('host-control-view')?.classList.toggle('show-participants', !!this._showParticipants);
        this.paintParticipantsToggle();
    },

    // 上の帯の参加者ボタン: 人の印と「○人」。開いている間は「閉じる」
    paintParticipantsToggle: function () {
        const btn = document.getElementById('console-participants-toggle');
        if (!btn) return;
        const n = this._playerCount != null ? this._playerCount : Object.keys(App.Data.players || {}).length;
        const icon = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8"/><path d="M18 14.3c2.1.7 3.5 2.6 3.5 5.7"/></svg>';
        btn.innerHTML = this._showParticipants ? '閉じる' : `${icon}<span>${n}人</span>`;
        btn.setAttribute('aria-label', this._showParticipants ? '参加者を閉じる' : `参加者 ${n}人`);
        btn.classList.toggle('on', !!this._showParticipants);
    },


    advanceJudgeQueue: function (playerId, isCorrect) {
        this.updatePlayerScore(playerId, isCorrect);
        // Remove from head of queue after a short delay for visual feedback
        setTimeout(() => {
            this.judgeQueue = this.judgeQueue.filter(e => e.id !== playerId);
            this.judgeCurrentRevealed = false;
            }, 300);
    },

    _esc: function (str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    },

    updateStatsBar: function (answeredCount, total) {
        const countEl = document.getElementById('studio-answered-count');
        const progressEl = document.getElementById('studio-answer-progress');
        if (countEl) countEl.textContent = `${answeredCount} / ${total}`;
        if (progressEl) {
            const percent = total > 0 ? (answeredCount / total) * 100 : 0;
            progressEl.style.width = `${percent}%`;
        }
    },

    updatePlayerScore: function (playerId, isCorrect, quiet) {
        const roomId = App.State.currentRoomId;
        if ((App.Data.currentConfig || {}).mode !== 'normal') this.adjustTimer(isCorrect);
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        if (!q) return;

        const config = App.Data.currentConfig || {};
        const isNormalFreeWritten = (config.mode === 'normal' && q.type === 'free_written');
        const answerAttempts = config.answerAttempts || 'single';
        // 1人が正解して問題が終わる形（順番・指名で答えが1つ）は、正解したら時計を止める（前は動き続けた）
        //   正解の発表なしのスライドショーは、問題の時計は止めない（時間どおりに次の問題へ）
        if (isCorrect && ['turn', 'nominate'].includes(config.mode) && !/^(multi|ranking|assoc)/.test(q.type || '') && !(q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi))) {
            this.clearAnswerTimer();
            if (!this._slideNoReveal()) this.pauseTimer();
        }

        window.db.ref(`rooms/${roomId}/players/${playerId}`).once('value', snap => {
            const p = snap.val();
            if (!p) return;
            // 一斉で答えを出していない人に✕を付けた時は「無解答」の扱い（最初は点を引かない）
            //   順番・指名は、口頭の答えが端末に届かないだけ・時間切れも誤答なので、減点の設定どおりに引く（前は口頭の✕でも点が引かれなかった 2026-12-31）
            const noAns = (config.mode || 'normal') === 'normal' && (p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === '');
            const loss = noAns && window.App.RuleEngine ? window.App.RuleEngine.noAnswerLoss(config, q, this.betOf(p), p.periodScore || 0) : this._wrongLoss(q, Object.assign({ id: playerId }, p));
            const pts = isCorrect ? this._correctPts(Object.assign({ id: playerId }, p), q) : -loss;
            const result = isCorrect ? 'win' : 'lose';
            const extra = this._resultFields(p, isCorrect);
            // 自動で判定した印（モニターの解答オープンで、正解の発表より先に正解者のカードが色づかないように 2026-12-20 17時）
            extra.autoJudged = quiet ? true : null;
            if (config.mode === 'normal') {
                // 一斉: 手で判定した時も解答時間を残す（解答者の画面の「◯秒・正解者の中で◯位」）
                const RE = window.App.RuleEngine;
                const ms = RE && RE.answerElapsedMs && p.lastAnswer !== null && p.lastAnswer !== undefined ? RE.answerElapsedMs(p, this._answerOpenAt || null) : null;
                extra.lastElapsedMs = ms === undefined ? null : ms;
                setTimeout(() => this._fillCorrectRanks(), 400);
            }
            if (isCorrect) this.recordWinner(playerId, p.name, pts);
            else if (this._qWinners && this._qWinners[playerId]) delete this._qWinners[playerId]; // 〇を✕に付け直した
            if (config.mode !== 'normal') { this.clearAnswerTimer(); this.sendJudgeCue(isCorrect, p.name); }

            if (this._holdsResult(q)) {
                // ★ Single attempt mode: store as pending, don't reveal to player yet
                snap.ref.update({
                    pendingScore: pts,
                    pendingResult: result,
                    autoJudged: extra.autoJudged,
                    lastElapsedMs: extra.lastElapsedMs === undefined ? null : extra.lastElapsedMs
                });
                // 連続正解・正解数は結果を出す時（flushPendingResults）に反映
                if (!quiet) App.Ui.showToast(`${p.name}：${isCorrect ? '〇' : '✖'}（正解表示時に反映）`);

            } else if (isNormalFreeWritten && answerAttempts === 'multiple') {
                // ★ Multiple attempts mode: apply immediately
                snap.ref.update({
                    periodScore: (p.periodScore || 0) + pts,
                    totalScore: (p.totalScore || 0) + pts,
                    lastResult: result,
                    ...extra
                });
                App.Ui.showToast(`${p.name} さんを ${isCorrect ? '正解' : '不正解'} に判定しました`);

                // If wrong, reset after a short delay so player can try again
                if (!isCorrect) {
                    setTimeout(() => {
                        snap.ref.update({
                            lastAnswer: null,
                            lastResult: null
                        });
                    }, 2000);
                }

            } else {
                // Default behavior for all other modes
                snap.ref.update({
                    periodScore: (p.periodScore || 0) + pts,
                    totalScore: (p.totalScore || 0) + pts,
                    lastResult: result,
                    ...extra
                });
                App.Ui.showToast(`${p.name} さんを ${isCorrect ? '正解' : '不正解'} に判定しました`);
            }

            // ★ Multi-Answer Auto-Reveal Logic
            if (isCorrect && q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking'))) {
                let matchedIndex = -1;
                if (q.c) {
                    const ansIdx = parseInt(p.lastAnswer);
                    if (!isNaN(ansIdx) && q.c[ansIdx]) {
                        matchedIndex = ansIdx;
                    } else {
                        matchedIndex = q.c.findIndex(c => c === p.lastAnswer);
                    }
                }

                if (matchedIndex !== -1) {
                    this.revealedMultiIndices = this.revealedMultiIndices || {};
                    if (!this.revealedMultiIndices[matchedIndex]) {
                        this.revealedMultiIndices[matchedIndex] = true;
                        window.db.ref(`rooms/${roomId}/status`).update({
                            revealedMulti: this.revealedMultiIndices
                        });
                        this.renderMultiAnswerControls(q);
                    }
                }
            }

            // 指名で外したら早押しで横取り（G19）— その問題の間だけ早押しに切り替える
            if (!isCorrect && config.mode === 'nominate' && config.stealOnMiss && !this._pb && [2, 3].includes(this.currentStepId)) {
                setTimeout(() => this.openSteal(), 900);
            }

            // BUZZ MODE LOGIC
            if (App.Data.currentConfig.mode === 'buzz') {
                const buzzAction = App.Data.currentConfig.buzzWrongAction || 'next';
                const buzzPenalty = App.Data.currentConfig.buzzPenalty || 'otetski';

                if (isCorrect) {
                    window.db.ref(`rooms/${roomId}/status`).update({ isBuzzActive: false });
                    this.buzzWinner = null;
                    App.Ui.showToast("正解！早押し終了");
                } else if (buzzAction === 'end') {
                    // 問題終了: end the question
                    window.db.ref(`rooms/${roomId}/status`).update({ isBuzzActive: false });
                    this.buzzWinner = null;

                    // おてつき: 休み
                    if (buzzPenalty === 'rest') {
                        const restCount = App.Data.currentConfig.buzzRestCount || 1;
                        // 次の問題の開始時に1つ減るので +1（以前は1問休みが効いていなかった）
                        snap.ref.update({ buzzRest: restCount + 1 });
                        App.Ui.showToast(`不正解。問題終了（${restCount}回休み）`);
                    } else {
                        App.Ui.showToast("不正解。問題終了");
                    }
                } else {
                    // 問題継続
                    this.buzzWinner = null;

                    if (buzzPenalty === 'reset_all' || (buzzPenalty === 'none' && this._requeueReset())) {
                        // 全員解答受付前に戻す（ペナルティなし＋全員押し直し）
                        window.db.ref(`rooms/${roomId}/status`).update({
                            currentAnswerer: null,
                            currentAnswererName: null,
                            isBuzzActive: true
                        });
                        window.db.ref(`rooms/${roomId}/players`).once('value', allSnap => {
                            allSnap.forEach(child => {
                                child.ref.update({ buzzTime: null, lastResult: null });
                            });
                        });
                        App.Ui.showToast("不正解。全員の解答権をリセット！");
                        this.resumeTimer();

                    } else if (buzzPenalty === 'time_ban') {
                        // 一定時間解答無効
                        const banTime = App.Data.currentConfig.buzzPenaltyTime || 3;
                        snap.ref.update({ buzzBannedUntil: Date.now() + (banTime * 1000) });

                        window.db.ref(`rooms/${roomId}/status`).update({
                            currentAnswerer: null,
                            currentAnswererName: null,
                            isBuzzActive: true
                        });
                        // 他の人の押し順: 引き継ぐ／全員押し直し（ルール）
                        if (this._requeueReset()) this.requeueAfterWrong();
                        else snap.ref.update({ buzzTime: null });
                        App.Ui.showToast(`不正解。${banTime}秒間解答無効！早押し再開`);
                        this.resumeTimer();

                    } else if (buzzPenalty === 'otetski') {
                        // おてつき: 次の問題まで解答権なし
                        snap.ref.update({ otetskiQ: App.State.currentQIndex });
                        window.db.ref(`rooms/${roomId}/status`).update({
                            currentAnswerer: null,
                            currentAnswererName: null,
                            isBuzzActive: true
                        });
                        if (this._requeueReset()) {
                            window.db.ref(`rooms/${roomId}/players`).once('value', allSnap => {
                                allSnap.forEach(child => { if (child.key !== playerId) child.ref.update({ buzzTime: null }); });
                            });
                        }
                        App.Ui.showToast(`不正解。おてつき！（次の問題まで解答権なし）`);
                        this.resumeTimer();

                    } else {
                        // なし: 通常通り再開
                        window.db.ref(`rooms/${roomId}/status`).update({
                            currentAnswerer: null,
                            currentAnswererName: null,
                            isBuzzActive: true
                        });
                        // 誤答した人はもう一度押せる。他の人の押し順はルールどおり
                        if (this._requeueReset()) this.requeueAfterWrong();
                        else snap.ref.update({ buzzTime: null });
                        App.Ui.showToast("不正解。早押し再開！");
                    }
                }
            }

            // TURN MODE LOGIC
            // TURN MODE LOGIC
            if (config.mode === 'turn') {
                // Consistent Dobon definition with judgeBuzzAuto
                const isDobon = (q.mode === 'dobon' || q.mode === 'multi' || (q.type === 'choice' && q.multi));
                const isMulti = (q.mode === 'multi' || (q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking'))));

                // Advance turn if:
                // 1. It is Multi mode (always advance, correct or wrong, to keep the flow? Or maybe just correct?)
                //    Usually Multi-Turn means everyone answers.
                // 2. It is Dobon mode AND Correct (Safe) - (If Wrong/Bomb, we stop/wait)

                // ★ User Request: "End quiz (question) when someone gets it wrong in Sequence Dobon"
                // カードのルール（card_rules.js）— ドボンした人「脱落」・終わり方「セーフが無くなるまで」
                if (isDobon && !isCorrect && config.cdHit === 'out') snap.ref.update({ isAlive: false });
                if (isDobon && !isCorrect && config.cdEnd === 'all') {
                    this._dobonContinue(q, playerId, snap, true);
                    return;
                }
                if (isDobon && isCorrect) {
                    this._dobonContinue(q, playerId, snap, false);
                    return;
                }
                if (isDobon && !isCorrect) {
                    App.Ui.showToast(`${(snap.val() && snap.val().name) || '---'} さんがドボン`); // 前は「不正解... ダウト！(終了)」（2026-12-21 持ち主: セーフ／ドボンにそろえる）

                    // Stop the current answerer
                    window.db.ref(`rooms/${roomId}/status`).update({
                        currentAnswerer: null,
                        currentAnswererName: null
                    });

                    // Move to Answer Reveal/Result immediately
                    this.setStep(5);
                    return;
                }

                const shouldAdvanceInQuestion = (isMulti || (isDobon && isCorrect));

                if (shouldAdvanceInQuestion) {
                    // Dobon/Multi: move to next player within the same question
                    //   脱落した人・勝ち抜けた人は飛ばす（前は1つずつ回して、サバイバルで脱落した人にも番が回った 2026-12-19 通し試し 7）
                    const triedKeep = this._turnTried; this._turnTried = null;
                    const nx = this._nextEligibleTurnIndex(this.turnIndex, false);
                    this._turnTried = triedKeep;
                    this.turnIndex = nx === null ? (this.turnIndex + 1) % this.turnOrder.length : nx;
                    const nextPlayerId = this.turnOrder[this.turnIndex];
                    const nextPlayerName = (App.Data.players && App.Data.players[nextPlayerId])
                        ? App.Data.players[nextPlayerId].name : '---';

                    window.db.ref(`rooms/${roomId}/status`).update({
                        currentAnswerer: nextPlayerId,
                        currentAnswererName: nextPlayerName
                    });

                    const msg = isDobon ? 'セーフ。' : isCorrect ? "正解！" : "不正解...";
                    App.Ui.showToast(`${msg} 次は ${nextPlayerName} さんの番です`);
                    this.startAnswerTimer(nextPlayerId); // 次の人の時計（答える人の時計・持ち時間）
                    if (isMulti) this._freshTurn(roomId, nextPlayerId, nextPlayerId === playerId);

                    // Update sub-info UI
                    const info = document.getElementById('studio-sub-info');
                    if (info) {
                        info.innerHTML = `<span style="color:#c9a24a; font-weight:bold;">順番: ${nextPlayerName}（${this.turnIndex + 1}/${this.turnOrder.length}）</span>`;
                    }

                    // Reset current player's lastResult/lastAnswer so the UI/Console card clears for the next turn
                    // This allows the player to answer again if the turn loops back to them
                    setTimeout(() => {
                        snap.ref.update({ lastAnswer: null, lastResult: null });
                    }, 1500);

                } else if (!isCorrect && !isDobon && window.App.RuleEngine.turnWrongNext(config, (window.App.Data.studioQuestions[window.App.State.currentQIndex] || {}).type)) {
                    // 誤答したら次の人に解答権が移る（ルール「誤答」）
                    this._turnTried = this._turnTried || {};
                    this._turnTried[playerId] = true;
                    const nextIdx = this._nextEligibleTurnIndex(this.turnIndex, false);
                    const nextId = nextIdx === null ? null : this.turnOrder[nextIdx];
                    if (nextId) {
                        this._turnPassed = true;
                        this.turnIndex = nextIdx;
                        const nextName = (App.Data.players && App.Data.players[nextId] && App.Data.players[nextId].name) || '---';
                        window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: nextId, currentAnswererName: nextName, turnIndex: this.turnIndex });
                        const info = document.getElementById('studio-sub-info');
                        if (info) info.innerHTML = `<span style="color:#c9a24a; font-weight:bold;">順番: ${nextName}（不正解のため解答権が移りました）</span>`;
                        App.Ui.showToast(`不正解… 次は ${nextName} さんが答えます`);
                        this.startAnswerTimer(nextId);
                    } else {
                        App.Ui.showToast('全員が不正解（正解発表へ）');
                        setTimeout(() => { if (this._holdForClock()) return; if (this.currentStepId === 2 || this.currentStepId === 3) this.setStep(5); }, 1200);
                    }
                } else if (!isDobon && !shouldAdvanceInQuestion) {
                    // 1問1人（誤答後「終了」）: 今の人が答えたらこの問題は終わり。次の問題は次の人から
                    //   正解の発表なしは、時間まで同じ問題のまま — 判定した人の行のまま、〇✕はもう出さない（次の人は goNext で回る）
                    if (this._slideNoReveal()) this._nrJudged = App.State.currentQIndex;
                    if (!this.turnAdvancedThisQ && !this._slideNoReveal()) {
                        this.turnIndex = (this.turnIndex + 1) % this.turnOrder.length;
                        this.turnAdvancedThisQ = true;
                    }
                    // 誤答ならここで締めて正解発表へ（前は締めずに、ほかの人の答えまで判定できてしまい、
                    //   順番の3人目に回らないまま正解表示になった — 2026-12-19 持ち主の通し試し）
                    // スライドショーのリレー: 〇でこの問題は終わり、正解発表へ（前は〇の後も答える人の時計が残り、自動で進まなかった S2 2026-12-20）
                    if (isCorrect && config.slideshow) {
                        this.clearAnswerTimer();
                        window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
                        setTimeout(() => { if (this._holdForClock()) return; if (this.currentStepId === 2 || this.currentStepId === 3) this.setStep(5); }, 1200);
                    }
                    if (!isCorrect) {
                        window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
                        if (!this._holdForClock()) App.Ui.showToast('不正解… この問題は終了（正解発表へ）'); // 正解の発表なしは、時間どおりに次へ
                        setTimeout(() => { if (this._holdForClock()) return; if (this.currentStepId === 2 || this.currentStepId === 3) this.setStep(5); }, 1200);
                    }
                }
            }
        });
    },

    // ダウトで次の人へ（脱落した人は飛ばす）。セーフのカードが無い・引ける人がいない時は正解表示へ
    _dobonContinue: function (q, playerId, snap, wasDobon) {
        const roomId = App.State.currentRoomId;
        window.db.ref(`rooms/${roomId}/status/takenChoices`).once('value', tSnap => {
            const taken = new Set(Object.values(tSnap.val() || {}).map(Number));
            const mine = snap && snap.val ? (snap.val() || {}).lastAnswer : null;
            if (mine !== null && mine !== undefined && mine !== '') taken.add(Number(mine)); // 今引いたカード（記録が届く前でも）
            const traps = new Set((Array.isArray(q.correct) ? q.correct : [q.correct]).map(Number));
            const safeLeft = (q.c || []).some((_, i) => !taken.has(i) && !traps.has(i));
            // 脱落を書いた直後でも飛ばせるように、今の人は手元でも外す
            const tried = this._turnTried;
            if (wasDobon && (App.Data.currentConfig || {}).cdHit === 'out' && App.Data.players && App.Data.players[playerId]) App.Data.players[playerId].isAlive = false;
            this._turnTried = null;
            const nextIdx = this._nextEligibleTurnIndex(this.turnIndex, false);
            this._turnTried = tried;
            if (!safeLeft || nextIdx === null) {
                App.Ui.showToast(wasDobon ? 'ドボン！（終了）' : 'セーフのカードがもうありません（終了）');
                window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null });
                setTimeout(() => { if (this.currentStepId === 2 || this.currentStepId === 3) this.setStep(5); }, wasDobon ? 0 : 1200);
                return;
            }
            this.turnIndex = nextIdx;
            const nextPlayerId = this.turnOrder[nextIdx];
            const nextPlayerName = (App.Data.players && App.Data.players[nextPlayerId]) ? App.Data.players[nextPlayerId].name : '---';
            // 引いた人の答えは残す（前は1.5秒後に消して、司会者の集計・解答済み・正解者と、本人の結果「あなたの答え」から
            //   セーフの人が消えていた 2026-12-20 16時の形式別テスト）。次の人が前の周で引いた答えだけを消して、引き直せるようにする
            const clearNext = () => window.db.ref(`rooms/${roomId}/players/${nextPlayerId}`).update({ lastAnswer: null, lastResult: null });
            if (nextPlayerId === playerId) setTimeout(clearNext, 1500); else clearNext();
            window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: nextPlayerId, currentAnswererName: nextPlayerName });
            App.Ui.showToast(`${wasDobon ? 'ドボン！' : 'セーフ。'} 次は ${nextPlayerName} さんの番です`);
            this.startAnswerTimer(nextPlayerId);
            const info = document.getElementById('studio-sub-info');
            if (info) info.innerHTML = `<span style="color:#c9a24a; font-weight:bold;">順番: ${nextPlayerName}（${this.turnIndex + 1}/${this.turnOrder.length}）</span>`;
        });
    },

    // ★ Flush pending results (for single-attempt mode)
    // Called when host clicks "正解表示" for free_written + normal + single attempt
    flushPendingResults: function () {
        const roomId = App.State.currentRoomId;
        const q = App.Data.studioQuestions[App.State.currentQIndex];
        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            // 「先着」「早い順に高得点」は、司会者が〇を付けた順ではなく、答えを送った早さの順で点を付け直す
            //   （前は司会者の操作の速さで得点が決まっていた）
            const conf = App.Data.currentConfig || {};
            const RE = window.App.RuleEngine;
            const repts = {};
            // 解答順（間違えた人も入れた順）— 配点の順位・減点に使うルールの時だけ
            const byAnswer = !!RE && RE.rankByAnswer(conf);
            const order = byAnswer || (RE && RE.lossByRank(conf)) ? this._answerRanks(snap.val(), this._answerOpenAt || null) : {};
            const orderOf = (key) => order[key] === undefined ? null : order[key];
            if (RE && conf.scoreType === 'diff' && RE.isNear(conf, q)) {
                // ニアピンの差で点 — 差の段で点を付け直す
                snap.forEach(ps => { const p = ps.val(); if (p && !p.lastResult && p.pendingResult === 'win') { const d = RE.nearDiff(q, p.lastAnswer); repts[ps.key] = RE.correctPoints(conf, q, { nearDiff: d, exact: d === 0, streak: (p.streak || 0) + 1 }); } });
            } else if (RE && conf.scoreType === 'near' && RE.isNear(conf, q)) {
                // ニアピンの近い順 — 答えた人みんなの中の順位で点を付け直す
                const all = [];
                snap.forEach(ps => { const p = ps.val(); if (p && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '') all.push({ id: ps.key, lastAnswer: p.lastAnswer }); });
                const rk = RE.nearRanks(q, all);
                snap.forEach(ps => { const p = ps.val(); if (p && !p.lastResult && p.pendingResult === 'win') repts[ps.key] = RE.correctPoints(conf, q, { nearRank: rk[ps.key], exact: RE.nearDiff(q, p.lastAnswer) === 0, streak: (p.streak || 0) + 1 }); });
            } else if (RE && (['first', 'ranked', 'time'].includes(conf.scoreType) || Number(conf.fastBonus) > 0)) {
                const openAt = this._answerOpenAt || null;
                const wins = [];
                snap.forEach(ps => { const p = ps.val(); if (p && !p.lastResult && p.pendingResult === 'win') wins.push({ key: ps.key, p, ms: RE.answerElapsedMs(p, openAt) }); });
                wins.sort((a, b) => (a.ms === null ? Infinity : a.ms) - (b.ms === null ? Infinity : b.ms));
                const opened = Math.max(1, Object.values(this.revealedMultiIndices || {}).filter(Boolean).length); // 連想: 送った時のヒントの数が無ければ、今開いている数
                wins.forEach((w, i) => { repts[w.key] = RE.correctPoints(conf, q, { rank: byAnswer ? orderOf(w.key) : w.ms === null ? null : i, ms: w.ms, streak: (w.p.streak || 0) + 1, bet: this.betOf(w.p), hint: Number(w.p.answerHint) || opened }); });
                // 正解の帯の「+◯」も、付け直した点に（前は司会者が〇を付けた順の点のままだった 2026-12-31）
                if (wins.length) {
                    wins.forEach(w => { (this._qGains = this._qGains || {})[w.p.name || '---'] = repts[w.key]; });
                    window.db.ref(`rooms/${roomId}/status`).update({ revealGains: Object.entries(this._qGains).map(([n, g]) => ({ n, g })) });
                }
            }
            if (RE && RE.lossByRank(conf)) snap.forEach(ps => { const p = ps.val(); if (p && !p.lastResult && p.pendingResult === 'lose' && order[ps.key] !== undefined) repts[ps.key] = -this._wrongLoss(q, p, order[ps.key]); });
            snap.forEach(pSnap => {
                const p = pSnap.val();
                if (p.lastResult) return; // already judged
                if (p.cleared || p.isAlive === false) return; // 勝ち抜け・脱落した人は答えない
                if (p.pendingResult) {
                    const pts = repts[pSnap.key] !== undefined ? repts[pSnap.key] : (p.pendingScore || 0);
                    pSnap.ref.update({
                        periodScore: (p.periodScore || 0) + pts,
                        totalScore: (p.totalScore || 0) + pts,
                        lastResult: p.pendingResult,
                        pendingResult: null,
                        pendingScore: null,
                        autoJudged: null, // 正解を出したので、モニターのカードにも色を付けてよい
                        ...(byAnswer && p.pendingResult === 'win' && orderOf(pSnap.key) !== null ? { lastCorrectRank: orderOf(pSnap.key) + 1 } : {}),
                        ...this._resultFields(p, p.pendingResult === 'win')
                    });
                } else {
                    // 答えを出さなかった人 → 誤答。点は最初は引かない（ルールの誤答「無回答」）
                    const RE = window.App.RuleEngine;
                    const loss = RE ? RE.noAnswerLoss(App.Data.currentConfig || {}, q, this.betOf(p), p.periodScore || 0) : this._wrongLoss(q, p);
                    pSnap.ref.update({
                        periodScore: (p.periodScore || 0) - loss,
                        totalScore: (p.totalScore || 0) - loss,
                        lastResult: 'lose',
                        pendingResult: null,
                        pendingScore: null,
                        ...this._resultFields(p, false)
                    });
                }
            });
            if ((App.Data.currentConfig || {}).mode === 'normal') setTimeout(() => this._fillCorrectRanks(), 400);
        });
    },

    // 一斉: 正解した人に「正解者の中で◯位」（解答時間の早い順）を付け直す
    _fillCorrectRanks: function () {
        const roomId = App.State.currentRoomId;
        if (!roomId) return;
        if (window.App.RuleEngine && window.App.RuleEngine.rankByAnswer(App.Data.currentConfig || {})) return; // 解答順の時は、点と同じ順位を判定の時に入れる
        window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
            const wins = [];
            snap.forEach(ps => { const p = ps.val(); if (p && p.lastResult === 'win' && typeof p.lastElapsedMs === 'number') wins.push({ ref: ps.ref, ms: p.lastElapsedMs, rank: p.lastCorrectRank }); });
            wins.sort((a, b) => a.ms - b.ms);
            wins.forEach((w, i) => { if (w.rank !== i + 1) w.ref.update({ lastCorrectRank: i + 1 }); });
        });
    },

    translateMode: function (mode) {
        const map = { 'normal': '一斉解答', 'buzz': '早押し', 'time_attack': 'タイムアタック', 'solo': 'ソロ' };
        return map[mode] || mode.toUpperCase();
    },

    quickStart: function (setData) {
        console.log("Quick starting set:", setData.title);
        this._handoff = null;
        this._forcedMode = null;
        // 読込画面を通らないので、出題の進め方はセットの設定どおりに戻す
        this._shuffleOverride = undefined;
        this._showBridge = true;
        const unextDesign = { mainBgColor: "#0a0a0a", qTextColor: "#fff", qBgColor: "rgba(255,255,255,0.05)", qBorderColor: "#c9a24a" };
        const rawQ = App.SetImages.unpack(setData.questions || [], setData.images);
        const questions = rawQ.map(q => {
            // Create a clean copy to avoid reference issues
            const newQ = Object.assign({}, App.PanelBoard ? App.PanelBoard.asGrid(q, setData.config || {}) : q); // 一覧の多答はマス目で（2026-12-29）
            if (!newQ.design) newQ.design = Object.assign({}, unextDesign);
            return newQ;
        });

        // Determine smart default mode based on question types
        let smartMode = 'normal';
        if (!setData.config || !setData.config.mode) {
            // 設定が無い時: 一問一答は早押し、多答・ランキングは順番に（多答と早押しは組み合わせない）
            const hasFree = questions.some(q => q.type === 'free_oral' || q.type === 'free_written');
            const hasMulti = questions.some(q => /^(multi|ranking)_/.test(q.type || ''));
            if (hasFree) smartMode = 'buzz';
            else if (hasMulti) smartMode = 'turn';
        }

        // Merge saved config with defaults
        const defaultConfig = { mode: smartMode, gameType: 'score', theme: 'dark' };
        const setConfig = Object.assign({}, defaultConfig, setData.config || {});

        const defaultProg = { showRankingAfter: false, eliminationMode: 'none', eliminationCount: 0 };
        const setProg = Object.assign({}, defaultProg, setData.progSettings || {});

        App.Data.periodPlaylist = [{
            title: setData.title || "クイックプレイ",
            questions: questions,
            config: setConfig,
            progSettings: setProg
        }];
        this.startRoom(true);
    },

    quickStartProg: function (progData) {
        let list = progData.playlist || [];
        if (!Array.isArray(list)) list = Object.values(list);
        App.Data.periodPlaylist = list;
        if (App.Data.periodPlaylist.length === 0) {
            window.App.Dialog.alert("この番組にはセットがありません。");
            return;
        }
        this.startRoom(true);
    },

    // Update player list display
    // 一斉解答: 全員が答えたら、少し待って（選び直しの間）自動で締め切る。正解の表示は司会者が押す
    AUTO_CLOSE_WAIT_MS: 3000,
    checkAllAnswered: function (players) {
        const conf = App.Data.currentConfig || {};
        const roomId = App.State.currentRoomId;
        if (conf.mode !== 'normal' || this.currentStepId !== 2 || !roomId) return;
        if ((conf.answerAttempts || 'single') === 'multiple') return; // 誤答のあと答え直す形は、全員そろう時が無い
        if (this._slideNoReveal()) return; // 正解の発表なしのスライドショーは、全員が答えても時間どおりに進む
        const qIdx = App.State.currentQIndex;
        if (this._autoClosedQ === qIdx) return;
        const q = App.Data.studioQuestions[qIdx];
        if (!q || /_oral$/.test(q.type || '') || q.type === 'numgame' || this._ng || this._pb) return;
        const act = Object.values(players || {}).filter(p => p && p.isAlive !== false && !p.cleared);
        const done = (p) => (p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '') || !!p.lastResult || !!p.pendingResult;
        const all = act.length > 0 && act.every(done);
        if (!all) { if (this._autoCloseTimer) { clearTimeout(this._autoCloseTimer); this._autoCloseTimer = null; } return; }
        if (this._autoCloseTimer) return;
        this._autoCloseTimer = setTimeout(() => {
            this._autoCloseTimer = null;
            if (App.State.currentQIndex !== qIdx || this.currentStepId !== 2 || this._autoClosedQ === qIdx) return;
            const latest = Object.values(App.Data.players || {}).filter(p => p && p.isAlive !== false && !p.cleared);
            if (!(latest.length && latest.every(done))) return;
            this._autoClosedQ = qIdx;
            if (this.timeLimitTimer) { clearTimeout(this.timeLimitTimer); this.timeLimitTimer = null; }
            if (this._timer) { this._timer.remainMs = this._timerRemaining(); this._timer.running = false; this._writeTimer(); }
            window.db.ref(`rooms/${roomId}/status`).update({ step: 'closed' });
            const ph = document.querySelector('#studio-q-number-large .hc-phase');
            if (ph) ph.textContent = '締め切り';
            App.Ui.showToast('全員が答えたので締め切りました');
        }, this.AUTO_CLOSE_WAIT_MS);
    },

    updatePlayerList: function (players) {
        try { this.checkAllAnswered(players); } catch (e) { console.warn('auto close', e); }
        const listEl = document.getElementById('studio-player-list-display');
        if (!listEl) return;

        const playerArray = Object.keys(players).map(key => ({ id: key, ...players[key] }));

        if (playerArray.length === 0) {
            listEl.innerHTML = '<span style="color:#666; font-size:0.8em;">待機中...</span>';
        } else {
            listEl.innerHTML = '';
            playerArray.forEach(p => {
                const chip = document.createElement('span');
                chip.className = 'player-chip';
                chip.textContent = p.name || 'Guest';
                chip.style.cursor = 'pointer';
                if (this.selectedPlayerId === p.id) {
                    chip.style.borderColor = '#c9a24a';
                    chip.style.background = 'rgba(201, 162, 74, 0.2)';
                }
                chip.onclick = () => {
                    this.selectedPlayerId = p.id;
                    this.updatePlayerList(players); // Re-render to show selection
                    this.renderUnifiedConsole(players);
                };
                listEl.appendChild(chip);
            });
        }
    },

    // Simplified Text Display for Next Preview
    updateNextPreview: function () {
        const nextContent = document.getElementById('studio-next-monitor-content');
        if (!nextContent) return;

        // Simplified Text Logic
        nextContent.innerHTML = '';
        nextContent.style.padding = '10px';
        nextContent.style.color = '#888';
        nextContent.style.fontSize = '1.2em';
        nextContent.style.textAlign = 'center';
        nextContent.style.display = 'flex';
        nextContent.style.flexDirection = 'column';
        nextContent.style.justifyContent = 'center';
        nextContent.style.height = '100%';

        const step = this.currentStepId;
        const currentQ = App.Data.studioQuestions[App.State.currentQIndex];
        const nextQ = App.Data.studioQuestions[App.State.currentQIndex + 1];

        let targetQ = (step >= 5 || step < 0) ? nextQ : currentQ;
        let label = (targetQ === nextQ) ? "NEXT Q" : "CURRENT PREVIEW";

        if (!targetQ) {
            nextContent.textContent = "待機中 (End of List)";
            return;
        }

        const qText = targetQ.q || "";
        const ans = this.getAnswerString ? this.getAnswerString(targetQ) : "??";

        nextContent.innerHTML = `
            <div style="font-size:0.7em; margin-bottom:10px; opacity:0.7; border-bottom:1px solid #444; padding-bottom:5px;">${label}</div>
            <div style="font-weight:bold; color:#fff; font-size:1.0em; margin-bottom:10px; overflow:hidden; text-overflow:ellipsis; display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical;">
                Q. ${qText}
            </div>
            <div style="font-size:0.8em; margin-top:5px; color:#aaa;">
                正解: <span style="color:#2ecc71;">${ans}</span>
            </div>
        `;
    },

    // Shuffle choices for questions
    shuffleQuestions: function (questions) {
        return questions.map(q => {
            if (q.shuffle === false) return q;
            if (q.ox) return q; // まるばつは ○ 左・× 右 で固定
            const qCopy = JSON.parse(JSON.stringify(q));
            if (qCopy.type === 'choice' && qCopy.c && qCopy.c.length > 0) {
                const indices = qCopy.c.map((_, i) => i);
                const shuffled = this.shuffleArray([...indices]);
                qCopy.c = shuffled.map(i => q.c[i]);
                if (Array.isArray(q.cImg)) qCopy.cImg = shuffled.map(i => q.cImg[i] || null); // 選択肢の画像も一緒に（前は文字だけ混ざり、画像が別の選択肢に付いた 2026-12-20）
                if (Array.isArray(qCopy.correct)) {
                    qCopy.correct = qCopy.correct.map(oldIdx => shuffled.indexOf(oldIdx));
                } else {
                    qCopy.correct = shuffled.indexOf(qCopy.correct);
                }
                qCopy.correctIndex = Array.isArray(qCopy.correct) ? qCopy.correct[0] : qCopy.correct;
            }
            else if (qCopy.type === 'sort' && qCopy.c && qCopy.c.length > 0 && q.initialOrder !== 'fixed') {
                // 並べ替え: 項目を混ぜて出し、正しい並び（記号の文字列 'ABCD' — 元の項目の番号）を混ぜた後の記号に付け直す
                //   （前は正解を「表示の順」にしていて、上から順に押せば正解になっていた）
                const indices = qCopy.c.map((_, i) => i);
                let shuffled = this.shuffleArray([...indices]);
                // 順位予想（q.rp）は当たりの数だけ（候補より少ない）
                const orig = typeof q.correct === 'string' && (q.correct.length === q.c.length || (q.rp && q.correct.length))
                    ? q.correct.split('').map(L => L.charCodeAt(0) - 65) : indices;
                // 混ぜた結果がたまたま正しい並びと同じなら、もう一度混ぜる
                for (let t = 0; t < 5 && shuffled.every((v, i) => v === orig[i]); t++) shuffled = this.shuffleArray([...indices]);
                qCopy.c = shuffled.map(i => q.c[i]);
                if (Array.isArray(q.cImg)) qCopy.cImg = shuffled.map(i => q.cImg[i] || null); // 項目の画像も一緒に
                // 正解が空（順位予想で当たりを本番で入れる・未完成）は空のまま — 前は入力した順が正解になり、司会者が当たりを入れる画面が出なかった（2026-12-19 持ち主の通し試し P4）
                const hasCorr = typeof q.correct === 'string' ? !!q.correct.length : Array.isArray(q.correct) && q.correct.length > 0;
                qCopy.correct = hasCorr ? orig.map(oldIdx => String.fromCharCode(65 + shuffled.indexOf(oldIdx))).join('') : '';
            }
            return qCopy;
        });
    },

    shuffleArray: function (array) {
        const arr = [...array];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr;
    },

    // ★ Time Limit: Start countdown timer for the current question
    // =========================================================
    // タイマー（ルール「制限時間」）
    //   timerKind: 'per_q' … 1問ごと（問題が変わるたびに満タンから）
    //              'pool'  … セット全体の持ち時間（問題をまたいで減っていく。
    //                         解答中だけ進み、なくなったらセット終了）
    //   timerOnExpire: 'close'（締め切って正解発表へ）/ 'skip'（次の問題へ）
    //   timerPauseOnBuzz: 早押しで誰かが押したら止める（既定オン）
    //   timerBonusCorrect / timerPenaltyWrong: 持ち時間の増減（秒）
    // 表示用に status.timer = { kind, totalMs, remainMs, running, startAt }
    // を書く（startAt はサーバー時刻 — 各端末が自分の時計のズレを補正して描く）
    // =========================================================
    _timer: null,
    _poolRemaining: null,

    _timerConf: function () {
        const c = App.Data.currentConfig || {};
        return {
            on: c.timeLimitEnabled === 'on',
            // 1人ずつの持ち時間は、1人ずつ答える解答権（早押し・順番・指名）の時だけ
            kind: c.timerKind === 'pool' ? 'pool' : (c.timerKind === 'personal' && ['buzz', 'turn', 'nominate'].includes(c.mode)) ? 'personal' : 'per_q',
            totalMs: (parseFloat(c.timeLimitSeconds) || 30) * 1000,
            onExpire: ['skip', 'bomb'].includes(c.timerOnExpire) ? c.timerOnExpire : 'close',
            // 時限爆弾は「次の人へ回っても止まらない」時計なので、押しても止めない
            pauseOnBuzz: c.timerPauseOnBuzz !== false && c.timerOnExpire !== 'bomb',
            bonusMs: (parseFloat(c.timerBonusCorrect) || 0) * 1000,
            penaltyMs: (parseFloat(c.timerPenaltyWrong) || 0) * 1000,
        };
    },

    _timerRemaining: function () {
        const t = this._timer;
        if (!t) return null;
        return t.running ? Math.max(0, t.remainMs - (Date.now() - t.startLocal)) : t.remainMs;
    },

    _writeTimer: function () {
        const roomId = App.State.currentRoomId;
        if (!roomId) return;
        const t = this._timer;
        window.db.ref(`rooms/${roomId}/status`).update({
            timer: t ? {
                kind: t.kind,
                totalMs: t.totalMs,
                remainMs: Math.round(t.running ? this._timerRemaining() : t.remainMs),
                running: !!t.running,
                startAt: t.running ? firebase.database.ServerValue.TIMESTAMP : null,
                // 時限爆弾の時間を隠す（G16）— モニターと解答者には出さない（司会者には出す）
                hidden: !!(t.kind === 'per_q' && (App.Data.currentConfig || {}).timerOnExpire === 'bomb' && (App.Data.currentConfig || {}).bombHide),
                flow: t.flow || null
            } : null,
            // 旧形式の表示用（使わなくなったので消しておく）
            timeLimit: null,
            timeLimitStart: null
        });
    },

    _armTimer: function () {
        if (this.timeLimitTimer) { clearTimeout(this.timeLimitTimer); this.timeLimitTimer = null; }
        const t = this._timer;
        if (!t || !t.running) return;
        const remain = this._timerRemaining();
        this.timeLimitTimer = setTimeout(() => this._onTimerExpire(), Math.max(0, remain));
    },

    startTimeLimit: function (roomId, opt) {
        this.clearTimeLimit(); // Clear any existing timer
        const tc = this._timerConf();
        // 早押し × 文字送り: 問題文を読み終わってから時計を動かす（2026-12-18 持ち主と決めた。テレビのクイズの形）
        //   読む時間＝問題文の文字数÷1秒の文字数。押されて文字送りが止まっている間は、待ちも止める（_pauseRead / _resumeRead）
        const rc = App.Data.currentConfig || {};
        const rq = App.Data.studioQuestions[App.State.currentQIndex] || {};
        if (!(opt && opt.afterRead) && tc.on && tc.kind !== 'personal' && rc.mode === 'buzz' && Number(rc.typeCps) > 0 && /^free/.test(rq.type || '') && !this.readAloudOn(rq)) {
            const readMs = Math.ceil(String(rq.q || '').replace(/\n/g, '').length / Number(rc.typeCps) * 1000); // 改行は1字に数えない（モニターの文字送りと同じ）
            if (readMs > 0) {
                this._readWait = { roomId, remain: readMs, startLocal: Date.now(), running: true, q: App.State.currentQIndex };
                this._armRead();
                return;
            }
        }
        // スライドショーの流れる問題 — 時計は「項目の数×間隔」。流れる位置は時計から出す（止めれば流れも止まる）
        const RE = window.App.RuleEngine;
        const fq = App.Data.studioQuestions[App.State.currentQIndex];
        const fk = RE && RE.flowKind ? RE.flowKind(App.Data.currentConfig || {}, fq) : null;
        let flow = null;
        if (fk) {
            flow = { kind: fk, n: fq.c.length, ms: RE.flowSec(App.Data.currentConfig) * 1000 };
            // 最後の項目は1秒長く見せる（流れ終わってすぐ締め切りで、最後のはほぼ見えなかった — テスター69。位置は最後の項目のまま）
            tc.on = true; tc.kind = 'per_q'; tc.totalMs = flow.n * flow.ms + 1000;
        }
        if (!tc.on || tc.totalMs <= 0) return;
        if (tc.kind === 'personal') return; // 1人ずつの持ち時間は、答える人の時計（startAnswerTimer）で数える
        let remain = tc.totalMs;
        if (tc.kind === 'pool') {
            if (this._poolRemaining === null || this._poolRemaining === undefined) this._poolRemaining = tc.totalMs;
            remain = this._poolRemaining;
        }
        this._timer = { kind: tc.kind, totalMs: tc.totalMs, remainMs: remain, running: true, startLocal: Date.now(), flow };
        this.timeLimitEndTime = Date.now() + remain;
        if (remain <= 0) { this._onTimerExpire(); return; }
        this._writeTimer();
        this._armTimer();
    },

    // 読み終わるまでの待ち（早押し × 文字送り）
    _readWait: null,
    _armRead: function () {
        if (this._readTimerId) { clearTimeout(this._readTimerId); this._readTimerId = null; }
        const w = this._readWait;
        if (!w || !w.running) return;
        this._readTimerId = setTimeout(() => {
            this._readTimerId = null;
            const ww = this._readWait;
            this._readWait = null;
            if (!ww || ww.q !== App.State.currentQIndex || this.currentStepId !== 2) return;
            this.startTimeLimit(ww.roomId, { afterRead: true });
        }, Math.max(0, w.remain));
    },
    _pauseRead: function () {
        const w = this._readWait;
        if (!w || !w.running) return;
        w.remain = Math.max(0, w.remain - (Date.now() - w.startLocal));
        w.running = false;
        if (this._readTimerId) { clearTimeout(this._readTimerId); this._readTimerId = null; }
    },
    _resumeRead: function () {
        const w = this._readWait;
        if (!w || w.running) return;
        w.running = true;
        w.startLocal = Date.now();
        this._armRead();
    },

    pauseTimer: function () {
        this._pauseRead();
        const t = this._timer;
        if (!t || !t.running) return;
        t.remainMs = this._timerRemaining();
        t.running = false;
        // 止めていた間は解答時間に数えない（前は止めた時間も入り、10秒の問題で「49.60秒」と出た 2026-12-20 17時）
        this._logPause(true);
        if (this.timeLimitTimer) { clearTimeout(this.timeLimitTimer); this.timeLimitTimer = null; }
        this._writeTimer();
    },

    // 時計を止めた・再開した時刻（サーバー時刻）を、受付の始まりごとに控える — 解答時間から止めていた分を引く
    _logPause: function (stop) {
        const RE = window.App.RuleEngine;
        const openAt = this._answerOpenAt;
        if (!RE || !openAt) return;
        if (this._srvOff === undefined) {
            this._srvOff = 0;
            try { window.db.ref('.info/serverTimeOffset').once('value', s => { this._srvOff = Number(s && s.val()) || 0; }); } catch (e) { /* noop */ }
        }
        const now = Date.now() + (this._srvOff || 0);
        const log = (RE.pauseLog = RE.pauseLog || {});
        const list = (log[String(openAt)] = log[String(openAt)] || []);
        const last = list[list.length - 1];
        if (stop) { if (!last || last[1]) list.push([now, null]); }
        else if (last && !last[1]) last[1] = now;
    },

    resumeTimer: function () {
        this._resumeRead();
        const t = this._timer;
        if (!t || t.running || t.remainMs <= 0) return;
        this._logPause(false);
        t.running = true;
        t.startLocal = Date.now();
        this._writeTimer();
        this._armTimer();
        this._reopenAfterExpire();
    },

    // 時間切れで締め切った問題を、時計を足して再開した時に受付へ戻す
    //   （前は時計だけ動いて「締め切り」のまま、解答者は答えられなかった）
    _reopenAfterExpire: function () {
        const e = this._expiredOpen;
        this._expiredOpen = null;
        if (!e || e.q !== App.State.currentQIndex || this.currentStepId !== 2) return;
        window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: e.step });
        const ph = document.querySelector('#studio-q-number-large .hc-phase');
        if (ph) ph.textContent = '解答受付中';
    },

    // 司会者が問題の時計を延ばす（司会者画面の「+10秒」）
    extendTimer: function (sec) {
        const t = this._timer;
        if (!t) return false;
        t.remainMs = Math.max(0, this._timerRemaining() + sec * 1000);
        if (t.running) t.startLocal = Date.now();
        if (t.remainMs > t.totalMs) t.totalMs = t.remainMs;
        this._writeTimer();
        this._armTimer();
        return true;
    },

    // 正誤に応じて持ち時間を増減（セット全体の持ち時間の時だけ）
    adjustTimer: function (isCorrect) {
        const tc = this._timerConf();
        if (!tc.on || (tc.kind !== 'pool' && tc.kind !== 'personal')) return;
        const delta = isCorrect ? tc.bonusMs : -tc.penaltyMs;
        if (!delta) return;
        if (tc.kind === 'personal') {
            // 答えた人の持ち時間を増減
            this._pclockStop();
            const pid = this._pclockLast;
            if (!pid) return;
            this._pclock = this._pclock || {};
            this._pclock[pid] = Math.max(0, (this._pclock[pid] === undefined ? tc.totalMs : this._pclock[pid]) + delta);
            window.db.ref(`rooms/${App.State.currentRoomId}/players/${pid}`).update({ clockMs: Math.round(this._pclock[pid]) });
            App.Ui.showToast(delta > 0 ? `持ち時間 +${delta / 1000}秒` : `持ち時間 ${delta / 1000}秒`);
            return;
        }
        const t = this._timer;
        if (t) {
            t.remainMs = Math.max(0, this._timerRemaining() + delta);
            t.startLocal = Date.now();
            this._writeTimer();
            this._armTimer();
        } else if (this._poolRemaining !== null && this._poolRemaining !== undefined) {
            this._poolRemaining = Math.max(0, this._poolRemaining + delta);
        }
        App.Ui.showToast(delta > 0 ? `持ち時間 +${delta / 1000}秒` : `持ち時間 ${delta / 1000}秒`);
    },

    // セットの始まり — 持ち時間を満タンに戻す
    resetTimerPool: function () {
        this._poolRemaining = null;
        this._pclock = {};
        this._pclockRun = null;
    },

    _onTimerExpire: function () {
        const roomId = App.State.currentRoomId;
        const tc = this._timerConf();
        const kind = this._timer ? this._timer.kind : tc.kind;
        if (this.timeLimitTimer) { clearTimeout(this.timeLimitTimer); this.timeLimitTimer = null; }
        if (this._timer) { this._timer.remainMs = 0; this._timer.running = false; }
        if (kind === 'pool') this._poolRemaining = 0;
        this._writeTimer();
        const stepAtExpire = this.currentStepId;
        // 時間切れのあとに「+10秒」→「再開」で、また答えを受け付けられるように覚えておく
        this._expiredOpen = stepAtExpire === 2 && kind !== 'pool'
            ? { q: App.State.currentQIndex, step: (App.Data.currentConfig || {}).mode === 'buzz' ? 'answering' : 'reveal_q' } : null;

        window.db.ref(`rooms/${roomId}/status`).update({ step: 'closed' });
        // 司会者の上の進み具合も「締め切り」に（前は「解答受付中」のままだった）
        const ph = document.querySelector('#studio-q-number-large .hc-phase');
        if (ph) ph.textContent = '締め切り';

        // 一斉は全員がこの問題に答えている途中 — 締め切るだけにして、判定・正解発表のあとでセット終了（goNext）
        //   （前はすぐセット終了にしていて、送った答えが判定されなかった。2026-12-18）
        if (kind === 'pool' && (App.Data.currentConfig || {}).mode === 'normal' && stepAtExpire === 2) {
            App.Ui.showToast('持ち時間がなくなりました（この問題で終わり）');
            return;
        }
        if (kind === 'pool') {
            App.Ui.showToast('持ち時間がなくなりました（残りの問題は出さずにセット終了）');
            setTimeout(() => {
                this._timer = null;
                this.handleSetCompletion();
            }, 2500);
            return;
        }
        // 時限爆弾: 時間が来た時に答える番だった人が脱落
        if (tc.onExpire === 'bomb') {
            const mode = (App.Data.currentConfig || {}).mode;
            const holder = mode === 'buzz' ? this.buzzWinner : mode === 'nominate' ? this._nominatedId
                : (this.turnOrder && this.turnOrder.length ? this.turnOrder[this.turnIndex] : null);
            this.clearAnswerTimer();
            if (holder) {
                const hp = (App.Data.players || {})[holder] || {};
                // サバイバルはミス1回として数える（ライフが残っていれば続けられる）。それ以外は脱落
                const surv = (App.Data.currentConfig || {}).gameType === 'survival';
                // 罰を減点にもできる（G16）— サバイバルはミス1回のまま
                const loss = surv ? 0 : (Number((App.Data.currentConfig || {}).bombDeduct) || 0);
                if (loss > 0) {
                    window.db.ref(`rooms/${roomId}/players/${holder}`).update({ lastResult: 'lose', lastGain: -loss, periodScore: (Number(hp.periodScore) || 0) - loss, totalScore: (Number(hp.totalScore) || 0) - loss });
                    App.Ui.showToast(`時間切れ！ ${hp.name || '---'} さんは−${loss}点`);
                } else {
                window.db.ref(`rooms/${roomId}/players/${holder}`).update(surv ? { lastResult: 'lose' } : { isAlive: false, lastResult: 'lose' });
                App.Ui.showToast(surv ? `時間切れ！ ${hp.name || '---'} さんはミス1回` : `時間切れ！ ${hp.name || '---'} さんが脱落`);
                }
            } else {
                App.Ui.showToast('時間切れ！');
            }
            // 時間切れは締め切るだけ — 正解の表示は司会者が押す（持ち主と決めた: 話す間を取れるように）
            return;
        }
        // スライドショーの「正解の発表: なし」— 時間が来たら、その場で判定して次の問題へ（間を置かない。5秒×12問でちょうど1分）
        //   自動の進行を止めている時は、司会者が押す
        if (this._slideNoReveal() && stepAtExpire === 2 && window.App.SlideFlow && window.App.SlideFlow.on() && !window.App.SlideFlow.paused) {
            this.clearAnswerTimer();
            window.db.ref(`rooms/${roomId}/status`).update({ currentAnswerer: null, currentAnswererName: null }); // 最後の問題のあとも「解答中」が残っていた
            this.setStep(5);
            // 司会者の一覧も描き直す（最後の問題のあと、一覧に「テスト2 解答中」が残っていた 2026-12-26 朝）
            if (this._deskPlayers) this.renderAnswerDesk(this._deskPlayers);
            return;
        }
        // スルーで全員から点を引く（G18）
        const skipLoss = tc.onExpire === 'skip' ? (Number((App.Data.currentConfig || {}).skipDeduct) || 0) : 0;
        if (skipLoss > 0 && !['survival', 'timerace', 'territory'].includes((App.Data.currentConfig || {}).gameType)) {
            const upd = {};
            Object.entries(App.Data.players || {}).forEach(([pid, p]) => {
                if (!p || p.isAlive === false) return;
                upd[`${pid}/periodScore`] = (Number(p.periodScore) || 0) - skipLoss;
                upd[`${pid}/totalScore`] = (Number(p.totalScore) || 0) - skipLoss;
                upd[`${pid}/lastGain`] = -skipLoss;
            });
            if (Object.keys(upd).length) window.db.ref(`rooms/${roomId}/players`).update(upd);
        }
        // お知らせは短く（前は「制限時間（10秒）終了！締め切りました」で、時計の帯に重なって読めなかった 2026-12-25 朝）
        App.Ui.showToast(tc.onExpire === 'skip' ? `時間切れ${skipLoss > 0 ? `・全員−${skipLoss}点` : ''}・次の問題へ` : '時間切れ・締め切り');
        // ルール「時間が来たら次の問題へ」の時だけ自動で進む。ほかは締め切るだけ
        if (tc.onExpire === 'skip') setTimeout(() => {
            if (this.currentStepId !== stepAtExpire || stepAtExpire !== 2) return;
            this.goNext();
        }, 2000);
    },

    // ★ Time Limit: Clear the countdown timer
    clearTimeLimit: function () {
        if (this._readTimerId) { clearTimeout(this._readTimerId); this._readTimerId = null; }
        this._readWait = null;
        if (this.timeLimitTimer) {
            clearTimeout(this.timeLimitTimer);
            this.timeLimitTimer = null;
        }
        // セット全体の持ち時間は、問題が終わる時の残りを次の問題へ持ち越す
        if (this._timer && this._timer.kind === 'pool') {
            this._poolRemaining = this._timerRemaining();
        }
        const had = !!this._timer;
        this._expiredOpen = null;
        this._timer = null;
        this.timeLimitEndTime = null;
        if (had) this._writeTimer();
    },

    showPanelSelection: function (winnerId) {
        const modal = document.getElementById('panel-selection-modal');
        if (!modal) return;

        // Get winner info
        window.db.ref(`rooms/${App.State.currentRoomId}/players/${winnerId}`).once('value', snap => {
            const winner = snap.val();
            if (!winner) return;

            document.getElementById('panel-winner-name').textContent = winner.name || '解答者';

            // Get all players and assign colors
            window.db.ref(`rooms/${App.State.currentRoomId}/players`).once('value', playersSnap => {
                const players = playersSnap.val() || {};
                const playerIds = Object.keys(players);

                // Render color selector
                const colorSelector = document.getElementById('panel-color-selector');
                colorSelector.innerHTML = '';

                playerIds.forEach((pid, index) => {
                    const player = players[pid];
                    const colorIndex = (index % 6) + 1;
                    const btn = document.createElement('button');
                    btn.className = `panel-color-btn player-${colorIndex}`;
                    btn.dataset.playerId = pid;
                    btn.dataset.colorIndex = colorIndex;
                    btn.title = player.name || `解答者${index + 1}`;
                    btn.textContent = (player.name || `P${index + 1}`).substring(0, 2);

                    if (pid === winnerId) {
                        btn.classList.add('selected');
                        this.selectedPanelPlayer = pid;
                        this.selectedPanelColor = colorIndex;
                    }

                    btn.onclick = () => {
                        colorSelector.querySelectorAll('.panel-color-btn').forEach(b => b.classList.remove('selected'));
                        btn.classList.add('selected');
                        this.selectedPanelPlayer = pid;
                        this.selectedPanelColor = colorIndex;
                    };

                    colorSelector.appendChild(btn);
                });

                // Render panel grid
                this.renderPanelSelectionGrid();

                // 選び終える（完了）まで閉じられない — 外側・Esc では進めない
                window.App.Sheet.show(modal, () => { }, { outside: false });
            });
        });
    },

    // Render panel selection grid
    renderPanelSelectionGrid: function () {
        const grid = document.getElementById('panel-selection-grid');
        if (!grid) return;

        grid.innerHTML = '';
        this.panelState.forEach((ownerId, index) => {
            const cell = document.createElement('button');
            cell.className = 'panel-cell';
            cell.textContent = index + 1;
            cell.dataset.index = index;

            if (ownerId > 0) {
                cell.classList.add('occupied', `player-${ownerId}`);
            }

            cell.onclick = () => {
                if (!this.selectedPanelColor) {
                    window.App.Dialog.alert('色を選ぶ');
                    return;
                }

                this.panelState[index] = this.selectedPanelColor;
                this.renderPanelSelectionGrid();

                // Update Firebase
                window.db.ref(`rooms/${App.State.currentRoomId}/status/panels`).set(this.panelState);
                window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'panel' });
            };

            grid.appendChild(cell);
        });
    },

    // Close panel selection
    closePanelSelection: function () {
        const modal = document.getElementById('panel-selection-modal');
        window.App.Sheet.hide(modal, { keep: true });
        this.setStep(4);
    },

    updateMonitorScaling: function () {
        // Disabled: User requested simple text display instead of scaled frame.
        // This function is kept empty to prevent errors if called.
    },

    // ★ Turn/Solo: Show player selection screen BEFORE quiz starts
    showPreQuizSetup: function (nextStep) {
        if (nextStep === undefined) nextStep = 0;
        this.inPreSetup = true;

        // Show execution grid, hide standby panel
        document.getElementById('studio-standby-panel')?.classList.add('hidden');
        document.getElementById('studio-execution-grid')?.classList.remove('hidden');

        const mode = App.Data.currentConfig?.mode;

        // Solo info bar
        if (mode === 'solo') {
            document.getElementById('studio-solo-info')?.classList.remove('hidden');
        }

        // Step display
        const stepDisplay = document.getElementById('studio-step-display');
        if (stepDisplay) stepDisplay.textContent = '参加者を設定中';

        const qLabel = `第${this.qNo()}問 開始`;

        // Set up main button (disabled until order confirmed)
        const btnMain = document.getElementById('btn-phase-main');
        if (btnMain) {
            btnMain.classList.remove('hidden');
            btnMain.textContent = qLabel;
            btnMain.disabled = true;
            btnMain.style.opacity = '0.4';
            btnMain.style.pointerEvents = 'none';
            btnMain.classList.remove('action-next', 'action-ready');
            // After confirmation this onclick will be triggered
            btnMain.onclick = () => {
                this.inPreSetup = false;
                this.setStep(nextStep);
                // ボタンは「第1問 開始」— タイトルの段で止まらず、そのまま第1問へ（前は2回押さないと始まらなかった 2026-12-19 S4）
                if (nextStep === 0 && this.currentStepId === 0) {
                    const b = document.getElementById('btn-phase-main');
                    if (b && b.onclick && !b.onclick.isTurnSetupWrapper) b.onclick(); else this.setStep(1);
                }
            };
        }

        // Firebase: standby state
        const roomId = App.State.currentRoomId;
        if (roomId) {
            const pTitle = App.Data.currentConfig?.periodTitle || '';
            window.db.ref(`rooms/${roomId}/status`).update({
                step: 'standby',
                qIndex: App.State.currentQIndex || 0, // 前は0に戻り、見出しが前の問題のままに見えた
                programTitle: pTitle,
                switching: null,
                turnIndex: null,
                isTurnMode: true
            });
        }

        // Render player selection UI (disables btnMain until user confirms)
        this.renderTurnOrderSetup(btnMain);

        this.renderTimeline();
        this.updateMonitorScaling();
        this.updateNextPreview();
        this.resetPlayerStatus();
    },

    // ★ Turn Mode: Render order setup UI
    renderTurnOrderSetup: function (btnMain) {
        if (this.turnSetupDismissed) return; // Don't show if already dismissed

        const mode = App.Data.currentConfig ? App.Data.currentConfig.mode : 'turn';
        const isSolo = (mode === 'solo');

        const players = App.Data.players || {};
        const playerIds = Object.keys(players);

        // Remove existing turn setup UI if present
        let existingSetup = document.getElementById('turn-order-setup');
        if (existingSetup) existingSetup.remove();

        // Create container
        const container = document.createElement('div');
        container.id = 'turn-order-setup';
        container.className = 'tos';

        // Title
        const title = document.createElement('div');
        title.className = 'tos-title';
        title.textContent = isSolo ? '挑戦する人を決める' : '答える順番を決める';
        container.appendChild(title);

        // State check: Confirmed?
        const isAlreadyConfirmed = !!this.isTurnOrderConfirmed;

        // Force Get Button Element if passed argument is stale/null
        if (!btnMain) btnMain = document.getElementById('btn-phase-main');

        // Button State Logic - IMMEDIATE APPLICATION
        if (btnMain) {
            if (!isAlreadyConfirmed) {
                // Initially DISABLE the main start button until confirmed
                btnMain.disabled = true;
                btnMain.style.opacity = '0.4';
                btnMain.style.pointerEvents = 'none';
                btnMain.classList.remove('action-ready');
                btnMain.classList.remove('action-next');
            } else {
                // Ensure enabled if confirmed - BLUE (action-next)
                btnMain.textContent = `第${this.qNo()}問 開始`;
                btnMain.disabled = false;
                btnMain.style.opacity = '1';
                btnMain.style.pointerEvents = 'auto';
                btnMain.style.cursor = 'pointer';
                btnMain.classList.remove('action-ready');
                btnMain.classList.add('action-next');
                btnMain.style.filter = 'none';
            }
            this.syncMainButton();
        }

        // Restore standard button text (e.g., "第1問 開始")
        btnMain.textContent = `第${this.qNo()}問 開始`;

        // If no players
        if (playerIds.length === 0) {
            const emptyMsg = document.createElement('div');
            emptyMsg.className = 'tos-empty';
            emptyMsg.innerHTML = '参加者 0人';
            container.appendChild(emptyMsg);

            // Insert before participant section
            const participantSection = document.querySelector('.simple-player-section');
            if (participantSection) {
                participantSection.parentNode.insertBefore(container, participantSection);
            } else {
                btnMain.parentNode.insertBefore(container, btnMain.nextSibling);
            }
            return;
        }

        // Initialize turnOrder with current players if empty or stale
        // Only add new players; keep existing order for those still present
        if (!isSolo) {
            const validOrder = this.turnOrder.filter(id => playerIds.includes(id));
            const newPlayers = playerIds.filter(id => !validOrder.includes(id));
            this.turnOrder = [...validOrder, ...newPlayers];
        } else {
            // Solo Mode: Single selection
            if (!isAlreadyConfirmed) {
                this.turnOrder = []; // Wait for user to select 1 player
            }
        }

        // Ensure local variable reflects persistent state
        let isConfirmed = isAlreadyConfirmed;

        // Create the sortable list
        const listEl = document.createElement('div');
        listEl.id = 'turn-order-list';
        listEl.className = 'tos-list';

        const renderList = () => {
            listEl.innerHTML = '';

            // Source list depends on mode
            const listSource = isSolo ? playerIds : this.turnOrder;

            listSource.forEach((pid, idx) => {
                const pName = players[pid] ? players[pid].name : '(退出済み)';
                const row = document.createElement('div');

                // Styling
                if (isSolo) {
                    const isSelected = (this.turnOrder[0] === pid);
                    row.className = 'tos-row tos-pick' + (isSelected ? ' on' : '');

                    // In solo mode, clicking a player makes them the challenger and enables the Start button
                    row.onclick = () => {
                        this.turnOrder = [pid];
                        this.isTurnOrderConfirmed = true; // State persistence
                this._enableMainAfterTurnConfirm(); // 確定したらすぐ「第1問 開始」を押せるように（前は1回目が反応しなかった）
                        isConfirmed = true;

                        // UI Updates: Enable Start Button immediately
                        const exactBtn = document.getElementById('btn-phase-main');
                        if (exactBtn) {
                            exactBtn.disabled = false;
                            exactBtn.style.opacity = '1';
                            exactBtn.style.pointerEvents = 'auto';
                            exactBtn.style.cursor = 'pointer';
                            exactBtn.style.filter = 'none';
                            exactBtn.style.background = '';
                            exactBtn.classList.add('anim-pop-in');
                            exactBtn.classList.remove('action-ready');
                            exactBtn.classList.add('action-next');
                        }
                        if (btnMain && btnMain !== exactBtn) {
                            btnMain.disabled = false;
                            btnMain.classList.remove('action-ready');
                            btnMain.classList.add('action-next');
                        }
                        this.syncMainButton();

                        // Sync to Firebase
                        this.turnIndex = 0;
                        this.turnAdvancedThisQ = false;
                        const roomId = App.State.currentRoomId;
                        const turnOrderNames = [players[pid] ? players[pid].name : '---'];
                        window.db.ref(`rooms/${roomId}/status`).update({
                            turnOrder: this.turnOrder,
                            turnOrderNames: turnOrderNames,
                            turnIndex: 0,
                            isTurnMode: true
                        });

                        renderList();
                    };
                } else {
                    row.className = 'tos-row';
                }

                if (!players[pid]) row.classList.add('gone');

                // Badge
                const numBadge = document.createElement('div');
                if (isSolo) {
                    const isSelected = (this.turnOrder[0] === pid);
                    numBadge.className = 'tos-check' + (isSelected ? ' on' : '');
                } else {
                    numBadge.className = 'tos-num';
                    numBadge.textContent = idx + 1;
                }

                // Name
                const nameEl = document.createElement('div');
                nameEl.className = 'tos-name';
                nameEl.textContent = pName;

                row.appendChild(numBadge);
                row.appendChild(nameEl);

                // Turn Mode Buttons (Not used in Solo)
                if (!isSolo) {
                    const btnContainer = document.createElement('div');
                    btnContainer.className = 'tos-move';

                    // Up button
                    const btnUp = document.createElement('button');
                    btnUp.type = 'button'; btnUp.className = 'tos-mv'; btnUp.setAttribute('aria-label', '上へ');
                    btnUp.textContent = '▲';
                    btnUp.disabled = (idx === 0) || isConfirmed;
                    if (!btnUp.disabled) {
                        btnUp.onclick = (e) => {
                            e.stopPropagation();
                            if (idx > 0 && !isConfirmed) {
                                [this.turnOrder[idx], this.turnOrder[idx - 1]] = [this.turnOrder[idx - 1], this.turnOrder[idx]];
                                renderList();
                            }
                        };
                    }

                    // Down button
                    const btnDown = document.createElement('button');
                    btnDown.type = 'button'; btnDown.className = 'tos-mv'; btnDown.setAttribute('aria-label', '下へ');
                    btnDown.textContent = '▼';
                    btnDown.disabled = (idx === this.turnOrder.length - 1) || isConfirmed;
                    if (!btnDown.disabled) {
                        btnDown.onclick = (e) => {
                            e.stopPropagation();
                            if (idx < this.turnOrder.length - 1 && !isConfirmed) {
                                [this.turnOrder[idx], this.turnOrder[idx + 1]] = [this.turnOrder[idx + 1], this.turnOrder[idx]];
                                renderList();
                            }
                        };
                    }

                    btnContainer.appendChild(btnUp);
                    btnContainer.appendChild(btnDown);
                    row.appendChild(btnContainer);
                }

                listEl.appendChild(row);
            });
        };

        renderList();
        container.appendChild(listEl);

        // Turn Mode Only: Function Buttons Container (Shuffle + Confirm)
        if (!isSolo) {
            const funcBtnContainer = document.createElement('div');
            funcBtnContainer.className = 'tos-foot';

            // Shuffle button
            const shuffleBtn = document.createElement('button');
            shuffleBtn.type = 'button';
            shuffleBtn.className = 'tos-shuffle';
            shuffleBtn.textContent = 'ランダム';
            shuffleBtn.disabled = isConfirmed;
            shuffleBtn.onclick = () => {
                if (isConfirmed) return;
                // Fisher-Yates
                for (let i = this.turnOrder.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [this.turnOrder[i], this.turnOrder[j]] = [this.turnOrder[j], this.turnOrder[i]];
                }
                renderList();
            };
            funcBtnContainer.appendChild(shuffleBtn);

            // Confirm Button
            const confirmBtn = document.createElement('button');
            confirmBtn.type = 'button';
            confirmBtn.className = 'tos-ok';

            if (isConfirmed) {
                confirmBtn.disabled = true;
                confirmBtn.textContent = '確定済み';
            } else {
                confirmBtn.innerHTML = '順番を確定する';
                // 下に固定した進行ボタンの裏に隠れていたら、見える所まで画面を動かす（隠れたままだと押しても反応しない）
                setTimeout(() => {
                    const bar = document.querySelector('#host-control-view .studio-bottom-bar');
                    if (!bar || !confirmBtn.isConnected) return;
                    const over = confirmBtn.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
                    if (over > -8) window.scrollBy({ top: over + 16, behavior: 'smooth' });
                }, 120);
            }

            confirmBtn.onclick = () => {
                isConfirmed = true;
                this.isTurnOrderConfirmed = true; // State persistence
                this._enableMainAfterTurnConfirm(); // 確定したらすぐ「第1問 開始」を押せるように（前は1回目が反応しなかった）

                // UI Updates: Lock inputs
                confirmBtn.disabled = true;
                confirmBtn.textContent = '確定済み';
                shuffleBtn.disabled = true;

                // Re-render list to disable up/down buttons
                renderList();

                // --- FORCE DOM UPDATE FOR MAIN BUTTON ---
                const exactBtn = document.getElementById('btn-phase-main');
                if (exactBtn) {
                    exactBtn.disabled = false;
                    exactBtn.style.opacity = '1';
                    exactBtn.style.pointerEvents = 'auto';
                    exactBtn.style.cursor = 'pointer';
                    exactBtn.style.filter = 'none';
                    exactBtn.style.background = ''; // Clear inline that might override class
                    exactBtn.classList.add('anim-pop-in');

                    // Use .action-next for BLUE color (as requested)
                    exactBtn.classList.remove('action-ready');
                    exactBtn.classList.add('action-next');

                    if (btnMain && btnMain !== exactBtn) {
                        btnMain.disabled = false;
                        btnMain.classList.remove('action-ready');
                        btnMain.classList.add('action-next');
                    }
                }
                this.syncMainButton();

                // Sync to Firebase
                this.turnIndex = 0;
                this.turnAdvancedThisQ = false;
                const roomId = App.State.currentRoomId;
                const turnOrderNames = this.turnOrder.map(id => {
                    const p = players[id];
                    return p ? p.name : '---';
                });
                window.db.ref(`rooms/${roomId}/status`).update({
                    turnOrder: this.turnOrder,
                    turnOrderNames: turnOrderNames,
                    turnIndex: 0,
                    isTurnMode: true
                });
                App.Ui.showToast("答える順番を確定しました");
            };
            funcBtnContainer.appendChild(confirmBtn);
            container.appendChild(funcBtnContainer);
        }

        // Override main button to just clean up
        // Check if already wrapped to avoid double-wrapping on re-renders
        if (!btnMain.onclick || !btnMain.onclick.isTurnSetupWrapper) {
            const originalOnClick = btnMain.onclick;

            const newHandler = (e) => {
                // If NOT confirmed, block everything
                if (!this.isTurnOrderConfirmed) {
                    if (e) {
                        e.preventDefault();
                        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
                        else e.stopPropagation();
                    }
                    return;
                }

                // If CONFIRMED, proceed but clean up first
                console.log("Main Button Clicked: Dismissing Setup");

                // Track dismissal so it doesn't reappear on player update
                this.turnSetupDismissed = true;

                // Remove setup UI
                const setupEl = document.getElementById('turn-order-setup');
                if (setupEl) setupEl.remove();

                // Restore original handler so the NEXT click proceeds as normal
                btnMain.onclick = originalOnClick;

                // IMPORTANT: Do NOT stop propagation here. 
                // Let the event bubble to the standard listener (App.Studio.onMainAction).
                // If originalOnClick exists, call it manually just in case
                if (originalOnClick) originalOnClick(e);
            };
            newHandler.isTurnSetupWrapper = true;
            btnMain.onclick = newHandler;
        }

        // Insert above participant section
        const participantSection = document.querySelector('.simple-player-section');
        if (participantSection) {
            participantSection.parentNode.insertBefore(container, participantSection);
        } else {
            btnMain.parentNode.insertBefore(container, btnMain.nextSibling);
        }
    },
};

window.startRoom = () => App.Studio.startRoom();
window.quickStartSet = (d) => App.Studio.quickStart(d);
window.quickStartProg = (d) => App.Studio.quickStartProg(d);

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btn-judge-correct')?.addEventListener('click', () => App.Studio.judgeBuzz(true));
    document.getElementById('btn-judge-wrong')?.addEventListener('click', () => App.Studio.judgeBuzz(false));
    document.getElementById('btn-toggle-ans')?.addEventListener('click', () => App.Studio.toggleAns());
    document.getElementById('btn-force-next')?.addEventListener('click', () => App.Studio.goNext());
    document.getElementById('host-close-studio-btn-simple')?.addEventListener('click', async () => {
        // 同じ部屋で次のセットを選ぶ画面からは、前の画面（セットの一覧）へ戻る — 部屋も解答者もそのまま（2026-12-26 持ち主「前の画面に戻る動線がない」）
        if (App.Studio._sameRoomPick()) { App.State.reuseRoomId = App.State.currentRoomId; App.State.currentRoomId = null; App.Studio._openSetListSameRoom(); return; }
        // App.Studio.open() reuses the existing room/session whenever
        // App.State.currentRoomId is still set, silently skipping the
        // program/set selection screen. Confirm before leaving an active
        // session, and reset that state on OK so the next "問題を出す"
        // starts fresh and shows the selection screen again.
        if (App.State.currentRoomId) {
            // 第1問の前（待合室）は、まだ始まっていないので「進行中」とは言わない
            const before = !!(App.HostLobby && App.HostLobby.isBefore && App.HostLobby.isBefore());
            const ok = before
                ? await window.App.Dialog.confirm('メニューに戻りますか？\n（今回の部屋は閉じます。入っている参加者は抜けます）', { ok: '戻る', danger: true })
                : await window.App.Dialog.confirm('進行中のクイズを終えてメニューに戻りますか？\n（今回の部屋は閉じます。次は問題セットを選び直します）', { ok: '終えて戻る', danger: true });
            if (!ok) return;
            // Tell whatever's still showing the monitor/viewer screen (a
            // separate tab/device) that the host ended the session — it has
            // no other way to know the host left, and would otherwise just
            // sit frozen on the last thing it rendered.
            window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ step: 'host_ended' });
            App.State.currentRoomId = null;
            App.State.currentQIndex = 0;
            App.State.currentPeriodIndex = 0;
            App.Data.studioQuestions = [];
            App.Studio.isQuick = false;
        }
        App.Dashboard.enter();
    });
    document.getElementById('console-participants-toggle')?.addEventListener('click', () => App.Studio.toggleParticipantsPage());
    document.getElementById('btn-phase-main')?.addEventListener('click', () => {
        if (App.Studio.onMainAction) App.Studio.onMainAction();
    });
});


document.getElementById('panel-selection-close')?.addEventListener('click', () => App.Studio.closePanelSelection());
