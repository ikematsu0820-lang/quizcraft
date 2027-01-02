/* =========================================================
 * viewer.js (v201: Apply design font sizes)
 * =======================================================*/

window.App = window.App || {};
window.App.Viewer = {
    roomId: null,
    config: {},
    questions: [],
    _bgmAudio: null,
    _bgmUrl: null,

    // シンキングタイムBGM — loops on the monitor while a question is up for
    // answering, and stops once it isn't (or the question has no BGM set).
    //
    // BGM は数MBあるので、問題ごとに new Audio(data:URI) を作り直すと毎回
    // デコードと読み込みが走って鳴り始めが遅れる。曲ごとに Audio を1つだけ
    // 作って（data:URI → Blob URL にして）読み込み済みにしておき、ここでは
    // 再生/停止を切り替えるだけにする。
    _bgmCache: {}, // data:URI -> { audio, ready: Promise }

    getBgmAudio: function (data) {
        if (!data) return null;
        if (this._bgmCache[data]) return this._bgmCache[data].audio;
        const audio = new Audio();
        audio.loop = true;
        audio.preload = 'auto';
        const entry = { audio };
        entry.ready = fetch(data).then(r => r.blob()).then(blob => {
            audio.src = URL.createObjectURL(blob);
            audio.load();
        }).catch(() => { audio.src = data; });
        this._bgmCache[data] = entry;
        return audio;
    },

    // 問題データが届いた時点（＝ホストが「番組を開始」した時点）で、
    // 出題より前に BGM を読み込んでおく。
    preloadBgm: function () {
        const seen = new Set();
        const S = window.App.Sound;
        const val = (d, k) => (S ? S.resolve(d, k).v : (d && d[k])) || '';
        (this.questions || []).forEach(q => {
            const d = (q && q.design) || {};
            const b = val(d, 'bgmThinking');
            if (b.startsWith('data:') && !seen.has(b)) { seen.add(b); this.getBgmAudio(b); }
        });
        if (S) S.preload((this.questions || []).map(q => (q && q.design) || {}));
    },

    // 今の問題のデザインで場面の音を鳴らす
    //   モニターの場面の音は、全部これで鳴らす（鳴らしてよいかは App.Sound.gate、止められた時は App.Sfx が1か所で決める）
    sceneSfx: function (key, q0) {
        const st = this._st || {};
        const q = q0 || (this.questions || [])[st.qIndex] || (this.questions || [])[0] || {};
        try { return window.App.Sound.play(q.design || {}, key); } catch (e) { return false; }
    },

    // 結果発表（reveal_player）に切り替わった瞬間に1回だけ結果発表音
    _resultSoundFor: null,
    updateResultSound: function (st, q) {
        if (st.step !== 'reveal_player') {
            this._resultSoundFor = null;
            return;
        }
        if (this._resultSoundFor === st.qIndex) return;
        this._resultSoundFor = st.qIndex;
        this.sceneSfx('seResult', q);
    },

    // 「第○問」の表示に切り替わった瞬間に1回だけ問題番号音を鳴らす
    // （status はタイマー等でも何度も届くので、問題ごとに1回に絞る）。
    _qNumSoundFor: null,
    updateQNumSound: function (st, q) {
        if (st.step !== 'reveal_q_num') {
            this._qNumSoundFor = null;
            return;
        }
        if (this._qNumSoundFor === st.qIndex) return;
        this._qNumSoundFor = st.qIndex;
        this.sceneSfx('seQNum', q);
    },

    updateThinkingBgm: function (st, q) {
        const d = (q && q.design) || {};
        // 音量はBGMと効果音で別々（D12）
        if (window.App.Sfx) window.App.Sfx.setFromDesign(d);
        const bgmVol = window.App.Sfx ? window.App.Sfx.volOf(d, 'bgmVol') : 1;
        if (this._bgmAudio) this._bgmAudio.volume = bgmVol;
        const bgmV = window.App.Sound ? window.App.Sound.resolve(d, 'bgmThinking').v : d.bgmThinking;
        const S = window.App.Sound;
        const may = !(window.App.Sfx && window.App.Sfx.muted()) && !(S && S.gate && !S.gate('bgmThinking'));
        const want = (may && bgmV && bgmV.startsWith('data:')) ? bgmV : null;
        // 早押しで誰かが押した（ピンポン）瞬間は BGM を止める。誤答で
        // 早押し受付に戻ったら、止めた所から続きを流す。
        const buzzedIn = !!(this.config && this.config.mode === 'buzz' && st.currentAnswerer);
        if (buzzedIn && want && this._bgmUrl === want && this._bgmAudio) {
            this._bgmAudio.pause();
            return;
        }
        const shouldPlay = !!(want && !buzzedIn && ['answering', 'question', 'reveal_q'].includes(st.step));
        if (shouldPlay) {
            if (this._bgmUrl !== want && this._bgmAudio) {
                this._bgmAudio.pause();
                this._bgmAudio.currentTime = 0;
            }
            this._bgmUrl = want;
            this._bgmAudio = this.getBgmAudio(want);
            this._bgmAudio.volume = bgmVol;
            if (this._bgmAudio.paused) {
                const entry = this._bgmCache[want];
                const start = () => {
                    if (this._bgmUrl !== want) return; // 読込中に止められた
                    window.App.Sfx.element(this._bgmAudio);
                };
                if (this._bgmAudio.src) start(); else entry.ready.then(start);
            }
        } else if (this._bgmAudio) {
            this._bgmAudio.pause();
            this._bgmAudio.currentTime = 0;
            this._bgmAudio = null;
            this._bgmUrl = null;
        }
    },

    // 参加用QRコード（参加の画面の右下）— 解答者がスマホで読み取ると、
    // ルームIDが入った参加画面（player.js の ?room=）が開く
    joinQrHtml: function (side) {
        if (typeof qrcode === 'undefined' || !this.roomId) return '';
        const url = `${window.location.origin}${window.location.pathname}?room=${this.roomId}`;
        let svg = '';
        try {
            const qr = qrcode(0, 'M');
            qr.addData(url);
            qr.make();
            svg = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        } catch (e) { return ''; }
        return `
            <div style="position:absolute; ${side}:3vh; bottom:3vh; display:flex; flex-direction:column; align-items:center; gap:1vh;
                background:#fff; padding:1.5vh; border-radius:1.5vh; box-shadow:0 0 30px rgba(0,0,0,0.5);">
                <div style="width:22vh; height:22vh;">${svg.replace('<svg ', '<svg style="width:100%;height:100%;display:block;" ')}</div>
                <div style="font-size:2vh; font-weight:900; color:#111; white-space:nowrap;">スマホで参加</div>
            </div>`;
    },

    // 音を出せるようになった・鳴らす画面が替わった時に、出題中の音を続きから（monitor_sound.js）
    syncBgm: function () {
        if (this._st) this.updateThinkingBgm(this._st, this.questions[this._st.qIndex]);
    },

    init: function () {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('id');

        if (code) {
            document.getElementById('viewer-login-view').classList.add('hidden');
            this.connect(code);
        } else {
            const btn = document.getElementById('viewer-connect-btn');
            if (btn) {
                btn.onclick = () => {
                    const input = document.getElementById('viewer-room-code');
                    if (input && input.value.trim()) this.connect(input.value.trim());
                };
            }
        }

        const dashBtn = document.querySelector('#viewer-login-view .back-to-main');
        if (dashBtn) {
            dashBtn.addEventListener('click', () => {
                if (window.enterDashboard) window.enterDashboard();
            });
        }
    },

    connect: function (code) {
        this.roomId = code.toUpperCase();
        if (window.App.MonitorSound) window.App.MonitorSound.attach(this.roomId);
        const btn = document.getElementById('viewer-connect-btn');
        if (btn) { btn.disabled = true; btn.textContent = "Connecting..."; }

        const room = this.roomId;
        window.db.ref(`rooms/${this.roomId}`).once('value', snap => {
            if (this.roomId !== room) return; // 読んでいる間に、別の部屋へ替わった・離れた（monitor_pair.js）
            if (snap.exists()) {
                // 司会者の画面の中のモニター（同じタブ）では、タブの名前を「モニター」にしない（前はセットを替えると司会者のタブが「モニター TEST-…」になった 2026-12-20）
                if (window.App.Ui && window.App.Ui.setTabTitle && !window.App.isUnifiedMode) window.App.Ui.setTabTitle('viewer-main-view');
                document.getElementById('viewer-login-view').classList.add('hidden');
                if (!window.App.isUnifiedMode) {
                    document.getElementById('viewer-main-view').classList.remove('hidden');
                }
                this.startListener();
            } else if (window.__embedMonitor) {
                // 解答者のスマホの上のモニター: 知らせは出さず、少し待ってつなぎ直す
                setTimeout(() => this.connect(code), 2000);
            } else {
                window.App.Dialog.alert('部屋が見つかりません').then(() => { if (new URLSearchParams(location.search).has('vcode') && window.top === window) location.href = location.pathname; }); // 何も映らない画面に残さない
                if (btn) { btn.disabled = false; btn.textContent = "接続する"; }
            }
        });
    },

    // 映している部屋を替える（monitor_pair.js — 番号でつないだPCのモニター。ページを読み直すと全画面が外れるので、同じ画面のまま）
    switchRoom: function (code) {
        this._drop();
        this.connect(code);
    },
    // 部屋から離れる（モニターが待つ画面に戻る時）— 終わりの場面と同じに、音と時計を止める
    leave: function () {
        this.render({ step: 'host_ended' });
        this._drop();
        this.roomId = null;
        if (window.App.MonitorSound) window.App.MonitorSound.detach();
    },
    _drop: function () {
        (this._subs || []).forEach(([ref, cb]) => ref.off('value', cb));
        this._subs = [];
        if (this._lobbyRef) { this._lobbyRef.off('value', this._lobbyCb); this._lobbyRef = null; }
        if (this._nearW) { this._nearW.ref.off('value', this._nearW.cb); this._nearW = null; }
        if (this._rlW) { this._rlW.ref.off('value', this._rlW.cb); this._rlW = null; } // ルーレットの発表（roulette.js renderReveal）
        this._st = null; this._waitSt = null; this._players = {}; this._scoreBoardSt = null;
        this.config = {}; this.questions = [];
    },

    // 背景・ロゴの絵だけを戻す（解答者のスマホの上のモニター用）— まだ届いていない絵は空に
    _unpackPictures: function (questions, imgs) {
        const SI = window.App.SetImages;
        const list = Array.isArray(questions) ? questions : Object.values(questions || {});
        // 問題の画像・選択肢の画像・パネルの画像も（今の問題の分だけ取る — startListener の fetchQuestionMedia）。
        //   前は戻さず '@img:N' のままで、選択肢の画像が壊れた絵（?）になっていた（2026-12-25 持ち主）
        const val = (v) => { const i = SI.refIndex(v); return i < 0 ? v : (imgs[i] || ''); };
        return list.map(q => {
            if (!q) return q;
            let out = q;
            if (q.design) {
                let design = null;
                ['bgImage', 'logoImage'].forEach(k => {
                    const i = SI.refIndex(q.design[k]);
                    if (i < 0) return;
                    design = design || { ...q.design };
                    design[k] = imgs[i] || '';
                });
                if (design) out = { ...out, design };
            }
            if (SI.refIndex(q.image) >= 0) out = { ...out, image: val(q.image) };
            if (Array.isArray(q.cImg) && q.cImg.some(v => SI.refIndex(v) >= 0)) out = { ...out, cImg: q.cImg.map(val) };
            if (Array.isArray(q.panels) && q.panels.some(p => p && SI.refIndex(p.img) >= 0)) out = { ...out, panels: q.panels.map(p => (p && p.img ? { ...p, img: val(p.img) } : p)) };
            if (q.dk) out = { ...out, dk: window.App.Deck.mapSrc(q.dk, val) };
            out = { ...out, ...window.App.Place.mapSrc(out, val) };
            return out;
        });
    },
    // 1問の中の画像の参照（問題の画像・選択肢・パネル）の番号
    _mediaRefs: function (q) {
        const SI = window.App.SetImages;
        const out = [];
        if (!q) return out;
        const add = (v) => { const i = SI.refIndex(v); if (i >= 0) out.push(i); };
        add(q.image);
        (Array.isArray(q.cImg) ? q.cImg : []).forEach(add);
        (Array.isArray(q.panels) ? q.panels : []).forEach(p => p && add(p.img));
        window.App.Deck.items(q).forEach(i => i && add(i.src));
        window.App.Place.srcs(q).forEach(add);
        return out;
    },

    startListener: function () {
        const refs = {
            config: window.db.ref(`rooms/${this.roomId}/config`),
            status: window.db.ref(`rooms/${this.roomId}/status`),
            questions: window.db.ref(`rooms/${this.roomId}/questions`),
            images: window.db.ref(`rooms/${this.roomId}/images`),
            players: window.db.ref(`rooms/${this.roomId}/players`)
        };

        this.watchStageUnits();
        // 受け取り口を控える（番号でつないだモニターが部屋を替える時に外す — switchRoom）
        this._subs = [];
        const on = (ref, cb) => { ref.on('value', cb); this._subs.push([ref, cb]); };

        on(refs.config, snap => {
            const prevTitle = this.config && this.config.periodTitle;
            this.config = snap.val() || {};
            // 待機画面は新しいセットの設定が届いたら描き直す（前のセット名のまま待たない）
            if (prevTitle !== this.config.periodTitle && this._st && this._st.step === 'standby' && !this._st.switching && !this._waitSt) this.render(this._st);
        });

        // 背景画像は rooms/images に1回だけ送られ、各問題の design.bgImage
        // には '@img:N' の参照だけが入っている（App.SetImages）— 受け取った
        // 時点で元の画像に戻しておく。
        let rawQuestions = [];
        let roomImages = null;
        const resolveQuestions = () => {
            // embed は絵（背景・ロゴ）だけ戻す。音は '@img:N' のまま（鳴らさない印 — sound_scenes.js resolve）
            this.questions = window.__embedMonitor ? this._unpackPictures(rawQuestions, roomImages || []) : window.App.SetImages.unpack(rawQuestions, roomImages);
            // この問題だけのテーマ（q.themeId）
            if (window.App.Themes && window.App.Themes.forQuestion) this.questions = this.questions.map(q => window.App.Themes.forQuestion(q));
            this.preloadBgm();
            if (window.App.MonitorSound) window.App.MonitorSound.paint();
            // 待機画面は新しいセットの問題が届いた時に描き直す（前はセットを切り替えた直後、問題より先に状態が届き、
            //   前のセットの題名・色のまま数秒〜10秒待った 2026-12-26 朝）
            if (this._st && this._st.step === 'standby' && !this._st.switching && !this._waitSt) this.render(this._st);
        };
        // 解答者のスマホの上に入れるモニター（embed）は音を鳴らさない — 効果音・BGM の中身は受け取らず、
        //   背景・ロゴの絵だけを1つずつ取る（前は全員のスマホが音のデータまで全部を受け取っていて重かった）
        const embed = !!window.__embedMonitor;
        const PIC_KEYS = ['bgImage', 'logoImage'];
        let picFor = null; // どのセットの絵を取ったか（セットが替わったら取り直す）
        const fetchPictures = () => {
            const key = JSON.stringify((Array.isArray(rawQuestions) ? rawQuestions : Object.values(rawQuestions || {})).map(q => q && q.design ? PIC_KEYS.map(k => q.design[k] || '') : 0));
            if (key === picFor) return;
            picFor = key;
            roomImages = [];
            const need = new Set();
            (Array.isArray(rawQuestions) ? rawQuestions : Object.values(rawQuestions || {})).forEach(q => {
                PIC_KEYS.forEach(k => { const i = window.App.SetImages.refIndex(q && q.design && q.design[k]); if (i >= 0) need.add(i); });
            });
            need.forEach(i => {
                refs.images.child(String(i)).once('value', s => {
                    if (picFor !== key) return;
                    roomImages[i] = s.val() || '';
                    resolveQuestions();
                });
            });
        };
        // embed: 今の問題（と次の問題）の画像だけを取る。届いてから描く
        const fetchQuestionMedia = (idx) => {
            const list = Array.isArray(rawQuestions) ? rawQuestions : Object.values(rawQuestions || {});
            const key = picFor;
            const want = [...new Set([idx, idx + 1].flatMap(n => this._mediaRefs(list[n])))].filter(i => !roomImages || roomImages[i] === undefined);
            if (!want.length) return Promise.resolve();
            return Promise.all(want.map(i => refs.images.child(String(i)).once('value').then(s => {
                if (picFor !== key) return;
                roomImages = roomImages || [];
                roomImages[i] = s.val() || '';
            }).catch(() => { }))).then(() => { if (picFor === key) resolveQuestions(); });
        };
        if (!embed) {
            on(refs.images, snap => {
                roomImages = snap.val();
                resolveQuestions();
            });
        }
        on(refs.questions, snap => {
            rawQuestions = snap.val() || [];
            if (embed) fetchPictures();
            resolveQuestions();
        });

        on(refs.status, snap => {
            const st = snap.val();
            if (!st) return;
            // 解答オープンを1人ずつ: めくった札が増えただけなら、描き直さずにその札だけめくる
            const prev = this._st;
            const same = (a, b) => JSON.stringify(Object.assign({}, a, { openedAns: null })) === JSON.stringify(Object.assign({}, b, { openedAns: null }));
            if (prev && st.step === 'reveal_player' && prev.step === 'reveal_player' && same(st, prev)) {
                this._st = st;
                this.flipOpened(st.openedAns);
                return;
            }
            if (embed && typeof st.qIndex === 'number') {
                const list = Array.isArray(rawQuestions) ? rawQuestions : Object.values(rawQuestions || {});
                const missing = this._mediaRefs(list[st.qIndex]).some(i => !roomImages || roomImages[i] === undefined);
                if (missing) {
                    // 画像が届くまで待ってから描く（新しい状態が来ていたら、そちらを描く）
                    this._waitSt = st;
                    fetchQuestionMedia(st.qIndex).then(() => { if (this._waitSt === st) { this._waitSt = null; this.render(st); } });
                    return;
                }
                fetchQuestionMedia(st.qIndex); // 次の問題の分を先に
            }
            this._waitSt = null;
            this.render(st);
        });

        on(refs.players, snap => {
            if (this.config.gameType === 'race') this.updateViewerRace();
            this.updateAnswerWall(snap.val());
            this._players = snap.val() || {};
            window.App.Deck.updateLive(this);
            this.updateLiveAnswers();
            if (this._scoreBoardSt) this.updateScoreBoard();
            if (window.App.VarietyFrame && this._st) window.App.VarietyFrame.updateLive(this._st, this._players, this.questions[this._st.qIndex]);
            if (window.App.ChoiceSkin && this._st) window.App.ChoiceSkin.updateLive(this._st, this._players, this.questions[this._st.qIndex]);
            if (window.App.Reveal) window.App.Reveal.updateLive();
            try { this.betStrip(); } catch (e) { console.warn('bet strip', e); }
            try { this.hbBoard(); } catch (e) { console.warn('hb board', e); }
            try { if (window.App.KeibaBoard) window.App.KeibaBoard.updateLive(this); } catch (e) { console.warn('keiba board', e); } // 競馬の板の右の列（当たり・ハズレの点）
        });
    },

    // モニターの効果音 — どの場面で鳴らしてよいか（会場だけ・司会者が切った時）は monitor_sound.js の can
    //   早押しで押した人が決まった時・〇✕の判定・一斉の正解表示・最終結果（開く前はドラムロール、1位でファンファーレ）
    playSfx: function (st, prev) {
        const X = window.App.Sfx;
        if (!X || !st || !prev) return;
        const mode = (this.config || {}).mode;
        let name = null;
        if (st.judgeCue && st.judgeCue.at && (!prev.judgeCue || prev.judgeCue.at !== st.judgeCue.at)) name = st.judgeCue.ok ? 'seCorrect' : 'seWrong';
        else if (mode === 'buzz' && st.currentAnswerer && st.currentAnswerer !== prev.currentAnswerer) name = 'seBuzz';
        else if (mode === 'normal' && st.step === 'reveal_correct' && prev.step !== 'reveal_correct' && !(st.takenChoices && window.App.RuleEngine.grabOn(this.config, (this.questions || [])[st.qIndex]))) name = 'seCorrect'; // 早い者勝ちは、取った時に鳴っている
        else if (st.step === 'final_ranking' && st.finalFrom) {
            if (prev.step !== 'final_ranking' || prev.finalFrom !== st.finalFrom) name = st.finalFrom === 1 ? 'seFanfare' : 'seDrumroll';
        }
        if (!name) return;
        const q = (this.questions || [])[st.qIndex] || (this.questions || [])[0] || {};
        X.setFromDesign(q.design || {});
        this.sceneSfx(name, q);
    },
    watchLobby: function (on) {
        if (!this.roomId || !window.db) return;
        const paint = () => {
            this.updateAnsweredChip();
            if (!(this._st && this._st.step === 'standby')) return;
            const box = document.querySelector('#viewer-main-text .vw-lobby');
            if (!box) return;
            const names = Object.values(this._lobbyPlayers || {}).filter(p => p && p.name).map(p => String(p.name).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])));
            box.innerHTML = names.length ? `<span class="vw-lobby-n">参加 ${names.length}人</span>${names.slice(0, 40).map(n => `<span class="vw-lobby-p">${n}</span>`).join('')}` : '';
        };
        if (this._lobbyRef && this._lobbyRoom !== this.roomId) { this._lobbyRef.off('value', this._lobbyCb); this._lobbyRef = null; }
        if (!this._lobbyRef) {
            this._lobbyRoom = this.roomId;
            this._lobbyRef = window.db.ref(`rooms/${this.roomId}/players`);
            this._lobbyCb = (snap) => {
                const prev = this._lobbyPlayers || {};
                this._lobbyPlayers = snap.val() || {};
                this.announceOut(prev, this._lobbyPlayers);
                paint();
                // ✕の数・残り人数も、その場で描き直す（前は次の問題に進むまで古いままだった）
                try { this.updateAnsweredChip(); } catch (e) { /* noop */ }
                try { this.liveRanking(); } catch (e) { console.warn('ranking', e); }
            };
            this._lobbyRef.on('value', this._lobbyCb);
        }
        setTimeout(paint, 0);
    },

    // 脱落・勝ち抜けした人を、その場でモニターに大きく知らせる（前はモニターで発表されなかった）
    announceOut: function (prev, now) {
        const stage = document.getElementById('viewer-content');
        if (!stage || !prev || !Object.keys(prev).length) return;
        const esc = (v) => String(v || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        Object.entries(now || {}).forEach(([id, p]) => {
            const b = prev[id] || {};
            let msg = '';
            if (p && p.isAlive === false && b.isAlive !== false) msg = `<b>${esc(p.name)}</b><span>${(this.config || {}).gameType === 'winthrough' ? '失格' : '脱落'}</span>`;
            else if (p && p.cleared && !b.cleared) msg = `<span>${p.clearedRank ? `勝ち抜け ${p.clearedRank}位` : '勝ち抜け'}</span><b>${esc(p.name)}</b>`;
            if (!msg) return;
            const el = document.createElement('div');
            // 勝ち抜けは画面の真ん中に大きく、長めに（前は脱落と同じ小さな帯で控えめだった）
            el.className = 'vw-out' + (p.cleared ? ' win' : '');
            el.innerHTML = msg;
            stage.appendChild(el);
            setTimeout(() => el.remove(), p.cleared ? 4000 : 2600);
        });
    },
    // 問題の間、下に参加者の状態（✕の数・休み・リーチ・勝ち抜け・失格）を並べる。
    // ✕を数える遊び方（サバイバル・勝ち抜けの失格）か、休みの人がいる時だけ
    updateRoster: function () {
        const stage = document.getElementById('viewer-content');
        const st = this._st || {};
        const conf = this.config || {};
        const RE = window.App.RuleEngine;
        let box = document.getElementById('viewer-roster');
        const ps = Object.values(this._lobbyPlayers || {}).filter(p => p && p.name);
        const counts = conf.gameType === 'survival' || (conf.gameType === 'winthrough' && Number(conf.winDqMisses) > 0);
        const on = stage && RE && ps.length && ['question', 'answering', 'reveal_q', 'closed', 'reveal_player', 'reveal_correct'].includes(st.step)
            && (counts || conf.gameType === 'winthrough' || ps.some(p => p.buzzRest > 0));
        if (!on) { box?.remove(); return; }
        const esc = (v) => String(v || '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        const list = RE.sortPlayers(ps, conf, 'periodScore');
        if (!box) { box = document.createElement('div'); box.id = 'viewer-roster'; stage.appendChild(box); }
        box.classList.toggle('many', list.length > 8);
        const before = this.tops(box, '.vr-p');
        const prevSc = this._vrPrev || {};
        this._vrPrev = {};
        box.innerHTML = list.map(p => {
            const s = RE.statusOf(p, conf);
            const k = s.tags.length ? s.tags[0].k : '';
            const marks = s.missMax && !p.cleared ? `<span class="vr-x">${Array.from({ length: s.missMax }, (_, i) => `<i class="${i < s.miss ? 'on' : ''}"></i>`).join('')}</span>` : '';
            const tag = s.tags.map(t => `<em>${t.t}</em>`).join('');
            this._vrPrev[p.name] = Number(p.periodScore) || 0;
            return `<div class="vr-p${k ? ' vr-' + k : ''}" data-k="${esc(p.name)}"><b>${esc(p.name)}</b><span class="vr-sc">${Number(p.periodScore) || 0}</span>${marks}${tag}</div>`;
        }).join('');
        this.flipRows(box, '.vr-p', before);
        box.querySelectorAll('.vr-p').forEach(el => { const k = el.dataset.k; if (prevSc[k] !== undefined) this.countUp(el.querySelector('.vr-sc'), prevSc[k], this._vrPrev[k], 700); });
    },

    updateAnsweredChip: function () {
        try { this._updateAnsweredChip(); } finally { this.syncChipSpace(); }
    },
    // 下の参加者の帯がある時は、問題文・選択肢をその分だけ内側に（勝ち抜けなどの上の札は 2026-12-28 にやめた — 司会者の画面だけ）
    //   （前は札が問題文の枠に重なり、帯が選択肢の下を隠していた）
    syncChipSpace: function () {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        const roster = document.getElementById('viewer-roster');
        stage.classList.toggle('vc-bottom', !!roster);
        if (roster) stage.style.setProperty('--vr-h', `${roster.offsetHeight}px`);
    },
    _updateAnsweredChip: function () {
        try { this.updateRoster(); } catch (e) { /* noop */ }
    },

    // 問題文の文字送り（H7）— status.typeAt（サーバー時刻）から typeCps 文字/秒で出す。
    //   早押しで解答者がいる間は止め、押した位置（押した人の buzzTime から計算）に「／」を入れる。
    //   残りの文字は見えないまま場所を取る（行の折り返しが途中で変わらないように）
    applyTypewriter: function (st) {
        const q = (this.questions || [])[st.qIndex] || {};
        const on = st.typeAt && st.typeCps && (this.config || {}).mode === 'buzz' && /^free/.test(q.type || '');
        const key = on ? `${this.roomId}|${st.qIndex}|${st.typeAt}` : null;
        if (!on) { if (this._twTimer) { clearInterval(this._twTimer); this._twTimer = null; } return; }
        const now = () => Date.now() + (this._serverOffset || 0);
        if (!this._tw || this._tw.key !== key) this._tw = { key, pauses: 0, pausedAt: null, pid: null, marks: [] };
        const tw = this._tw, cps = Number(st.typeCps);
        const posAt = (t) => Math.max(0, Math.floor((t - Number(st.typeAt) - tw.pauses) / 1000 * cps));
        const live = ['question', 'answering', 'reveal_q'].includes(st.step);
        if (live && st.currentAnswerer && tw.pid !== st.currentAnswerer) {
            const p = (this._lobbyPlayers || {})[st.currentAnswerer] || {};
            const at = Number(p.buzzTime) > Number(st.typeAt) ? Number(p.buzzTime) : now();
            if (tw.pausedAt === null) tw.pausedAt = at;
            tw.pid = st.currentAnswerer;
            const pos = posAt(tw.pausedAt);
            if (!tw.marks.includes(pos)) tw.marks.push(pos);
        } else if (live && !st.currentAnswerer && tw.pausedAt !== null) {
            tw.pauses += now() - tw.pausedAt;
            tw.pausedAt = null; tw.pid = null;
        }
        const area = document.querySelector('#viewer-main-text .q-area, #viewer-put [data-k="q"] .dk-tx');
        if (!area) return;
        if (!area.dataset.twFull) area.dataset.twFull = area.textContent;
        area.classList.add('tw-on');
        const full = area.dataset.twFull;
        const esc = (v) => v.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        const paint = () => {
            if (!area.isConnected) return false;
            // 発表など問題が終わった後は全部出して、押した所の「／」だけ残す
            // 改行は1字に数えない（改行の所で止まって見えないように — 2026-12-30 持ち主）。k 字読んだ所 → full の中の位置
            const chars = full.replace(/\n/g, '').length;
            const at = (k) => { for (let i = 0, c = 0; i < full.length; i++) { if (full[i] === '\n') continue; if (c === k) return i; c++; } return full.length; };
            const n = at(live ? Math.min(chars, posAt(tw.pausedAt !== null ? tw.pausedAt : now())) : chars);
            let html = '', last = 0;
            tw.marks.map(at).filter(m => m <= n).sort((a, b) => a - b).forEach((m, i, arr) => {
                html += esc(full.slice(last, m)) + `<span class="tw-slash${i === arr.length - 1 && tw.pausedAt !== null ? ' now' : ''}">／</span>`;
                last = m;
            });
            html += esc(full.slice(last, n));
            if (n < full.length) html += `<span class="tw-rest">${esc(full.slice(n))}</span>`;
            // 枠が縦並び（flex）の時に文字と「／」が別々の行にならないよう、1つの中に入れる
            area.innerHTML = `<span class="tw-in">${html}</span>`;
            return live && n < full.length && tw.pausedAt === null;
        };
        if (this._twTimer) { clearInterval(this._twTimer); this._twTimer = null; }
        if (paint()) this._twTimer = setInterval(() => { if (!paint()) { clearInterval(this._twTimer); this._twTimer = null; } }, Math.max(40, Math.round(1000 / cps / 2)));
    },

    // 参加者ごとの色（参加した順。パネルの色と同じ並び）— 早押しのカットイン・判定の名前に使う
    // 赤と緑は〇✕の色なので、参加者の色には使わない（取ったマスが不正解に見えた 2026-12-25 朝）
    PLAYER_COLORS: ['#3b82f6', '#eab308', '#a855f7', '#f97316', '#06b6d4', '#ec4899', '#6366f1', '#e5e7eb'],
    playerColor: function (pid, name) {
        const lp = this._lobbyPlayers || {};
        const ids = Object.keys(lp).sort((a, b) => ((lp[a] && lp[a].joinedAt) || 0) - ((lp[b] && lp[b].joinedAt) || 0) || (a < b ? -1 : 1));
        let i = pid ? ids.indexOf(pid) : -1;
        if (i < 0 && name) i = ids.findIndex(id => lp[id] && lp[id].name === name);
        return i < 0 ? null : this.PLAYER_COLORS[i % this.PLAYER_COLORS.length];
    },

    // 早押しで押した人が決まった瞬間、名前を大きく出す（テレビの「〇〇さん！」）。そのあとは右上に小さく「解答中」
    buzzFlash: function (st, prev) {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        const mode = (this.config || {}).mode;
        window.App.LetterPick.monitor(stage, this.config, (this.questions || [])[st && st.qIndex], st); // 早押しの「文字」のマス
        const name = st && st.currentAnswerer ? (st.currentAnswererName || '') : '';
        let chip = document.getElementById('viewer-answerer-chip');
        // 順番・指名（リレーも）でも、今だれの番かを大きく（右下の小さな時計だけだった — テスター70・95）
        //   フリーの画面に「押した人」を置いてある時は、そこに名前が出るので重ねない（deck.js）
        const nowQ = (this.questions || [])[st && st.qIndex], put = window.App.Place.of(nowQ, this.config);
        const spot = (put ? put.items : window.App.Deck.live(nowQ)).some(i => i.k === 'name');
        const live = ['buzz', 'turn', 'nominate'].includes(mode) && name && !spot && ['question', 'answering', 'reveal_q', 'closed'].includes(st.step);
        // 多答・カードは盤が画面いっぱいなので、名前の帯は出さず右下の札だけ（前は帯が盤の最後の行に重なった 2026-12-28 持ち主）
        //   札の分の下の余白は、解答権のあるセットでは札が無い間も空けておく（出るたびに盤が縮んでいた 2027-01-01 持ち主 はい。高さは style_viewer.css の --vchip-h）
        const bq = (this.questions || [])[st && st.qIndex] || {};
        const board = /^(multi|ranking)/.test(bq.type || '') || (bq.type === 'choice' && (bq.mode === 'dobon' || bq.mode === 'multi' || bq.multi || mode === 'dobon'));
        stage.classList.toggle('vc-chip', board && !bq.panel && !(st && st.pb) && ['buzz', 'turn', 'nominate'].includes(mode)); // パネルは札を出さないので、マスいっぱいのまま
        if (!live) { chip?.remove(); return; }
        const esc = (v) => String(v).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        if (board) stage.querySelectorAll('.vw-buzz').forEach(e => e.remove());
        else if (!prev || prev.currentAnswerer !== st.currentAnswerer) {
            stage.querySelectorAll('.vw-buzz').forEach(e => e.remove());
            const el = document.createElement('div');
            el.className = 'vw-buzz';
            // カットイン: その人の色の帯が横切って、名前が飛び込む
            const pc = this.playerColor(st.currentAnswerer, name);
            if (pc) el.style.setProperty('--pc', pc);
            el.innerHTML = `<i></i><b>${esc(name)}</b>`;
            stage.appendChild(el);
            setTimeout(() => el.remove(), 1800);
        }
        if (!chip) { chip = document.createElement('div'); chip.id = 'viewer-answerer-chip'; stage.appendChild(chip); }
        // 一問一答は問題の下が空くので、解答中の人を問題の下に大きく（F13）。選択肢などが下にある形式は右上に小さく
        const q = (this.questions || [])[st.qIndex] || {};
        chip.classList.toggle('vw-chip-big', /^free/.test(q.type || '') && !q.dk && !put); // 自由に置いた画面は、問題の下が空いているとは限らない
        const cc = this.playerColor(st.currentAnswerer, name);
        if (cc) chip.style.setProperty('--pc', cc); else chip.style.removeProperty('--pc');
        chip.innerHTML = `<span>解答中</span><i></i><b>${esc(name)}</b>`;
    },

    // 連想のヒント自動: 次のヒントまでの残り（host_studio.js _hintAuto が status.hintNextAt を書く — テスター79）
    hintNext: function (st) {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        let el = document.getElementById('viewer-hint-next');
        const at = st && ['question', 'answering', 'reveal_q'].includes(st.step) && !st.currentAnswerer ? Number(st.hintNextAt) || 0 : 0;
        if (!at) { if (el) { clearInterval(el._iv); el.remove(); } return; }
        if (!el) { el = document.createElement('div'); el.id = 'viewer-hint-next'; stage.appendChild(el); }
        clearInterval(el._iv);
        const tick = () => {
            const sec = Math.max(0, Math.ceil((at - (Date.now() + (this._serverOffset || 0))) / 1000));
            el.innerHTML = `<span>次のヒントまで</span><b>${sec}</b><i>秒</i>`;
        };
        tick();
        el._iv = setInterval(tick, 250);
    },

    // 配点「賭ける」— 番号の画面で、だれが賭け終えたか（点は伏せる F13）
    betStrip: function (st) {
        st = st || this._st;
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        let el = document.getElementById('viewer-bet-strip');
        if (!(st && st.step === 'reveal_q_num' && st.bet)) { if (el) el.remove(); return; }
        const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        const ps = Object.values(this._players || {}).filter(p => p && p.name && p.isAlive !== false);
        const done = (p) => !!(p.bet && typeof p.bet === 'object' && p.bet.q === st.qIndex);
        const n = ps.filter(done).length;
        if (!el) { el = document.createElement('div'); el.id = 'viewer-bet-strip'; stage.appendChild(el); }
        el.innerHTML = `<div class="vb-n">賭け終えた人 <b>${n}</b> / ${ps.length}</div><div class="vb-list">${ps.map(p => `<span class="${done(p) ? 'on' : ''}">${esc(p.name)}</span>`).join('')}</div>`;
    },

    // 順位予想のヒット＆ブロー — 解いている間、だれが何回目で何ヒットか（F5）
    hbBoard: function (st) {
        st = st || this._st;
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        let el = document.getElementById('viewer-hb-board');
        const q = st ? (this.questions || [])[st.qIndex] : null;
        const RPK = window.App.RankPick;
        stage.classList.remove('has-hb');
        if (!(RPK && q && q.rp === 'hb' && ['question', 'answering', 'reveal_q', 'closed'].includes(st.step))) { if (el) el.remove(); return; }
        const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        // 順番の時は、出た順に予想の中身と何ヒット何ブローか・次の番（2026-12-25 持ち主）
        if (RPK.hbTurnOn(this.config || {}, q)) {
            const ts = RPK.hbState(q, this.config || {}, this._players || {}, st.hbOrder || null); // 司会者が決めた答える順番
            if (!el) { el = document.createElement('div'); el.id = 'viewer-hb-board'; stage.appendChild(el); }
            el.classList.add('hb-turn');
            stage.classList.add('has-hb'); // 候補を左に寄せ、右の列に予想の記録（候補に重ねない 2026-12-27）
            //   予想は記号（B A F C）で、前の予想を多めに残す（前の結果から読めるように 2026-12-27 持ち主）
            const head = ts.win ? `<div class="hb-head win">当たり <b>${esc(ts.winName)}</b></div>` : ts.cur && !ts.pend ? `<div class="hb-head">次は <b>${esc(ts.curName)}</b></div>` : '';
            el.innerHTML = head + ts.rows.slice(-10).map(r => `<div class="${r.pid === ts.win && r.hit === ts.N ? 'win' : ''}${r.pend ? ' pend' : ''}"><span>${esc(r.name)}</span><i${r.skip ? '' : ' class="hb-ab"'}>${r.skip ? 'パス' : esc(RPK.hbText(q, r.ans))}</i><b>${RPK.hbResult(r, ts.N)}</b></div>`).join('');
            return;
        }
        const rows = Object.values(this._players || {}).filter(p => p && p.name && Array.isArray(p.hbLog) && p.hbLog.length).map(p => {
            const [, hit, blow] = String(p.hbLog[p.hbLog.length - 1]).split(':').map(Number);
            const win = p.lastAnswer !== null && p.lastAnswer !== undefined && RPK.isCorrect(q, p.lastAnswer);
            return { name: p.name, n: p.hbLog.length, hit: hit || 0, blow: blow || 0, win };
        }).sort((a, b) => (b.win - a.win) || (a.win ? a.n - b.n : (b.hit - a.hit) || (b.blow - a.blow)) || (a.n - b.n)).slice(0, 8);
        if (!rows.length) { if (el) el.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'viewer-hb-board'; stage.appendChild(el); }
        el.innerHTML = rows.map(r => `<div class="${r.win ? 'win' : ''}"><span>${esc(r.name)}</span><i>${r.n}回目</i><b>${r.win ? '当たり' : `${r.hit}ヒット ${r.blow}ブロー`}</b></div>`).join('');
    },

    // スライドショーの流れる問題（flow_quiz.js）— 流れている項目を大きく。描いたら true
    flowMonitor: function (mainText, q, st) {
        const RE = window.App.RuleEngine;
        const kind = window.App.Flow && RE ? RE.flowKind(this.config || {}, q) : null;
        if (!kind) return false;
        window.App.Flow.mountMonitor(mainText, q, st, kind, () => Date.now() + (this._serverOffset || 0), this.config || {});
        return true;
    },

    // カードの札に、引いた人の名前（status.takenBy — 司会者の判定で書く）
    _dtWho: function (el, st, i) {
        const who = st && st.takenBy && st.takenBy[i];
        if (!who || el.querySelector('.dt-who')) return;
        const tag = el.querySelector('.dt-tag');
        const w = document.createElement('span');
        w.className = 'dt-who';
        w.textContent = String(who);
        // 名前とセーフ／ドボンの札は縦に重ねて右へ（横に並べると「東京タ／ワー」と名前が折れた 2026-12-26 朝）
        const side = document.createElement('span');
        side.className = 'dt-side';
        el.insertBefore(side, tag || null);
        side.appendChild(w);
        if (tag) side.appendChild(tag);
    },
    render: function (st) {
        if (window.App.MonitorSound) window.App.MonitorSound.status(st);
        this._scoreBoardSt = null; // 得点の一覧を出す段階なら renderScoreBoard がまた入れる
        const mainText = document.getElementById('viewer-main-text');
        const statusDiv = document.getElementById('viewer-status');
        // 背景色・背景画像は画面全体ではなく16:9のステージにだけ塗る
        // （外側は黒 — style_viewer.css #viewer-content）
        const viewContainer = document.getElementById('viewer-content');

        this._renderSeq = (this._renderSeq || 0) + 1;
        if (this._nearW) { this._nearW.ref.off('value', this._nearW.cb); this._nearW = null; } // 数字予想の発表の受け取り口（renderNearReveal）
        if (this._rlW) { this._rlW.ref.off('value', this._rlW.cb); this._rlW = null; } // ルーレットの発表（roulette.js renderReveal）
        try { this.playSfx(st, this._st); } catch (e) { console.warn('sfx', e); }
        try { this.buzzFlash(st, this._st); } catch (e) { console.warn('buzz flash', e); }
        try { this.hintNext(st); } catch (e) { console.warn('hint next', e); }
        try { this.betStrip(st); } catch (e) { console.warn('bet strip', e); }
        try { this.hbBoard(st); } catch (e) { console.warn('hb board', e); }
        try { if (window.App.KeibaBoard) window.App.KeibaBoard.oddsStrip(this, st); } catch (e) { console.warn('keiba odds', e); } // 競馬の倍率の帯（keiba_board.js）
        // 脱落・勝ち抜けの知らせは、次の問題に移ったら消す（前の問題の「◯◯ 脱落」が問題文に重なっていた）
        if (this._st && (this._st.qIndex !== st.qIndex || ['standby', 'reveal_q_num', 'question'].includes(st.step) && this._st.step !== st.step)) {
            viewContainer?.querySelectorAll('.vw-out').forEach(e => e.remove());
        }
        setTimeout(() => { try { this.updateAnsweredChip(); } catch (e) { /* noop */ } }, 0);
        this.keepVisibleSoon();
        const prevSt = this._st;
        if (!prevSt || prevSt.qIndex !== st.qIndex || !['reveal_player', 'result', 'reveal_correct', 'answer'].includes(st.step)) this._wallRevealed = null;
        this._st = st;
        // 正解の発表（reveal.js）: 正解の画面を離れたら次の発表に備える・判定の合図（〇✕を大きく）
        if (window.App.Reveal) { window.App.Reveal.resetFor(st); window.App.Reveal.judgeFlash(viewContainer, st); }
        // どの場面も、まっさらな並べ方から描く。前の場面で付けた寄せ方が残ると、次の場面がずれる
        //   （流れる問題が、正解の帯の後だけ画面の上に寄っていた 2027-01-02 持ち主「なおして」。見張りは dev/tests/stage_fresh.js）
        ['flexDirection', 'justifyContent', 'alignItems'].forEach(k => { mainText.style[k] = ''; });
        // 択一の見せ方（choice_skin.js）の印は、問題の画面を描く時だけ付け直す
        if (window.App.ChoiceSkin) window.App.ChoiceSkin.clear(mainText);
        // タイマーは出題中だけ（正解発表などの画面では消す — 途中で return する
        // 描画もあるので、ここで先に片づけておく）
        if (!st.timer || !['question', 'answering', 'reveal_q', 'closed'].includes(st.step)) {
            if (this.viewerTimeLimitTimerId) { clearInterval(this.viewerTimeLimitTimerId); this.viewerTimeLimitTimerId = null; }
            if (window.App.TimerView) window.App.TimerView.clear(viewContainer);
        }
        // 解答者の持ち時間（早押し・順番・指名で、ルール「時間」を設定した時）
        if (window.App.TimerView) {
            const at = st.answerTimer && ['question', 'answering', 'reveal_q'].includes(st.step) ? st.answerTimer : null;
            window.App.TimerView.answerChip(viewContainer, at, at ? `${st.currentAnswererName || ''}` : '', () => Date.now() + this._serverOffset);
        }
        // 早押し×手書きで「正解した人は抜けて続ける」— 抜けた順（1抜け・2抜け…）
        this.renderWbWinners(viewContainer, ['question', 'answering', 'reveal_q', 'closed'].includes(st.step) ? st.wbWinners : null);
        // 解答の見せ方（演出）は描画のあとに重ねる
        setTimeout(() => { this.updateLiveAnswers(); this.updateSpeedReveal(); this.updateSoloResult(); this.updateLadder(); }, 0);
        setTimeout(() => { try { this.applyTypewriter(st); } catch (e) { console.warn('typewriter', e); } }, 0);
        // テーマのフォント・アクセント色（セット共通なので先頭の問題から取る）
        const deck = window.App.Deck.monitor(this, viewContainer, st);
        if (window.App.Themes) {
            const themeQ = this.questions[st.qIndex] || this.questions[0] || {};
            window.App.Themes.applyToElement(viewContainer, window.App.DesignKeys.worn(themeQ.design, this.questions, this.config));
            this.renderDecor(viewContainer, deck ? null : themeQ.design, st); // フリーの画面には、自分で置いた物だけを映す
        }
        // 陣取りパネル: 盤面全体は territory.js が上に重ねて出す（すみの小さな盤面は使わない）
        if (window.App.Territory && window.App.Territory.miniBadge) {
            window.App.Territory.miniBadge(viewContainer, this.config || {}, null, null);
        }
        this.updateThinkingBgm(st, this.questions[st.qIndex]);
        this.updateQNumSound(st, this.questions[st.qIndex]);
        this.updateResultSound(st, this.questions[st.qIndex]);

        ['viewer-panel-grid', 'viewer-bomb-grid', 'viewer-multi-grid', 'viewer-race-area', 'viewer-timer-bar-area'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.add('hidden');
        });
        document.getElementById('viewer-sub-text').innerHTML = '';

        if (this.config.gameType === 'race') {
            document.getElementById('viewer-race-area').classList.remove('hidden');
            this.updateViewerRace();
        }

        // 待機画面: 入ってきた人の名前を並べる（人が集まっていく様子が見えるように）
        this.watchLobby(st.step === 'standby');
        // --- 1. STANDBY ---
        if (deck) {
            // フリーの画面は deck.js が上の1枚に描き終えている
            mainText.innerHTML = '';
        }
        else if (st.step === 'standby') {
            statusDiv.textContent = "WAITING";

            // セットを切り替えている間は、前のセットの題名・色を出さない（前は3〜5秒、前のセット名が残った 2026-12-25 朝）
            const firstQ = st.switching ? {} : (this.questions[0] || {});
            // 参加の画面（QR・部屋コード・参加者）は、部屋を開けた時だけ。司会者が進めた後と2つ目からのセットは準備画面（題名と「まもなく始まります」）
            //   どちらかは status.ready だけで決まる（host_studio.js _ready）。2つは同じ部品で、違うのは下の join だけ（2027-01-01 持ち主）
            const join = !st.ready;
            if (!join && firstQ.isTitleHidden) {
                mainText.innerHTML = '';
            } else if (!join && firstQ.prodDesign && (firstQ.prodDesign.titleText || firstQ.prodDesign.titleBgColor || firstQ.isTitleHidden === false)) {
                this.renderProduction(viewContainer, mainText, 'title', firstQ, st);
            } else {
                // タイトル画面の文言・色・サイズ・背景（問題作成のプレビュー
                // 「タイトル」で設定 — 未設定なら従来どおり）
                const td = firstQ.design || {};
                // テーマの背景（タイトル画面だけの背景色・画像があればそちら）
                const tbg = td.titleBgColor || td.mainBgColor || '#0a0a0a';
                this.applyDefaultDesign(viewContainer, { mainBgColor: tbg, bgImage: td.titleUseBgImage ? td.bgImage : '', ...window.App.Themes.groundPick(td) });
                if (window.App.ChoiceSkin && td.bgFx === 'studio' && !(td.titleUseBgImage && td.bgImage)) viewContainer.style.backgroundImage = window.App.ChoiceSkin.studioBg(tbg);
                // 「／」は行の頭に来ないよう、前の字とつなぐ（題名が長いと「／早い人ほど高得点」と切れていた 2026-12-19）
                const title = this.setName(td, st) || "QuizCraft";
                const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
                // 左右・上下（問題作成のプレビュー「タイトル」で設定。既定は中央）
                const tAlign = td.titleAlign || 'center';
                const tItems = { left: 'flex-start', center: 'center', right: 'flex-end' }[tAlign] || 'center';
                const tJustify = { top: 'flex-start', bottom: 'flex-end' }[td.titleVAlign] || 'center';
                // 題名の札はテーマの問題文の枠と同じ色（文字色・枠・地）、強調はアクセント色
                const faint = (c) => !c || c === 'transparent' || /rgba\([^)]*,\s*0(\.0\d*)?\)/.test(c) || /rgba\([^)]*,\s*0\.0\d\)/.test(c);
                const accent = td.accentColor || td.qBorderColor || '#f59e0b';
                const boardBg = faint(td.qBgColor) ? 'rgba(0,0,0,0.35)' : td.qBgColor;
                const titleColor = td.titleColor || td.qTextColor || '#ffffff';
                const lineColor = td.qBorderColor && !faint(td.qBorderColor) ? td.qBorderColor : accent;
                // 舞台の地に直に書く字（部屋コード・まもなく始まります・名前）は、地と見分けがつく色に（選択肢の字の色のままだと、明るいテーマで白地に白だった）
                const CS = window.App.ChoiceSkin, day = !!CS && CS.isLight(tbg) && !(td.titleUseBgImage && td.bgImage);
                const sub0 = td.cTextColor && !faint(td.cTextColor) ? td.cTextColor : '#e5e5e8';
                const subColor = CS && CS.isLight(sub0) === day ? (day ? '#1c2333' : '#e5e5e8') : sub0;

                // 準備画面は題名が主役なので、短い題名は大きく（1行に収まる所まで。長い題名は参加の画面と同じ 11cqh で折り返す）
                const wide = Math.max(1, ...String(title).split('\n').map(l => [...l].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0)));
                const size = `${join ? 11 : Math.max(11, Math.min(15, Math.floor(1150 / wide) / 10))}cqh`;
                mainText.innerHTML = `
                    <div class="tt-wrap${day ? ' tt-day' : ''}" style="display:flex; flex-direction:column; align-items:${tItems}; justify-content:${tJustify}; height:100%; width:100%; padding:6cqh 5cqw; box-sizing:border-box; gap:4cqh;">
                        <div class="tt-board" style="--tt-line:${lineColor}; background:${boardBg}; color:${titleColor}; text-align:${tAlign};${st.titleOff || firstQ.isTitleHidden ? ' display:none;' : ''}">
                            <div class="tt-title" style="font-size:${td.titleFontSize || size}; color:${titleColor}; background:transparent; border:none; padding:0; width:auto; white-space:pre-wrap;">${esc(title).replace(/[／/]/g, '\u2060$&')}</div>
                        </div>
                        ${join ? `<div class="tt-room" style="color:var(--tv-ink, ${subColor});"><span>部屋コード</span><b style="color:${accent};">${esc(this.roomId)}</b></div>
                        <div class="vw-lobby" style="color:var(--tv-ink, ${subColor});"></div>
                        ${this.joinQrHtml(tAlign === 'right' ? 'left' : 'right')}` : `<div class="tt-ready" style="color:var(--tv-ink, ${subColor});">まもなく始まります</div>`}
                    </div>
                    <style>@keyframes pulse { 0%{opacity:0.6;} 50%{opacity:1;} 100%{opacity:0.6;} }</style>
                `;
            }
        }
        // --- 1.5. REVEAL Q NUM ---
        else if (st.step === 'reveal_q_num') {
            statusDiv.textContent = "NEXT Q";
            const q = this.questions[st.qIndex] || {};

            if (q.isQNumHidden) {
                mainText.innerHTML = '';
            } else if (q.prodDesign) {
                this.renderProduction(viewContainer, mainText, 'qnumber', q, st);
            } else {
                // ブリッジスライドの色・背景（問題作成の その他 タブで設定、全問共通）
                const d = q.design || {};
                const bridgeDesign = {
                    mainBgColor: d.bridgeBgColor || '#0a0a0a',
                    bgImage: d.bridgeUseBgImage ? d.bgImage : '',
                    ...window.App.Themes.groundPick(d)
                };
                this.applyDefaultDesign(viewContainer, bridgeDesign);
                // 配点「賭ける」は見出し（ジャンル）も一緒に出す
                const label = (st.qNumLabel || `第 ${window.App.RuleEngine.qNo(st.qIndex, st.qNumBase)} 問`) + (st.bet ? `　${st.betTitle || '賭け'}` : ''); // 見出しが無い時も賭ける問題と分かるように（前は「第1問」だけ）
                if (window.App.VarietyFrame && window.App.VarietyFrame.applies(q)) {
                    // バラエティ枠 — ブリッジも枠の中に「Q1」と出す
                    window.App.VarietyFrame.render(viewContainer, mainText, q, st, 'bridge', { label: st.qNumLabel || `Q${window.App.RuleEngine.qNo(st.qIndex, st.qNumBase)}` });
                } else if (window.App.BridgeView) {
                    // 演出の型（帯・数字がドン・シャッターなど）は bridge_view.js
                    mainText.innerHTML = '<div id="viewer-bridge-box" style="width:100%; height:100%;"></div>';
                    window.App.BridgeView.render(mainText.firstChild, d, label);
                    if (st.sd) this.sdNames(mainText.firstChild, st.sd.names, d);
                } else {
                    const fontSize = d.bridgeFontSize || (label.length > 8 ? '7vw' : '12vw');
                    mainText.innerHTML = `<div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center;"><div style="font-size:${fontSize}; color:${d.bridgeTextColor || '#fff'}; font-weight:900; text-align:center;">${label}</div></div>`;
                }
            }
        }
        // --- 2. REVEAL Q (Phase 1) ---
        else if (st.step === 'reveal_q') {
            statusDiv.textContent = "QUIZ";
            const q = this.questions[st.qIndex] || {};
            this.applyDefaultDesign(viewContainer, q.design);
            if (q.type === 'blackjack' && st.bjCards) {
                this.renderBlackjackQuestion(mainText, q, st);
            } else if (this.readAloud(q)) {
                this.renderScoreBoard(mainText, st);
            } else if (q.isHidden) {
                mainText.innerHTML = '';
            } else if (!this.flowMonitor(mainText, q, st)) {
                this.renderQuestionLayout(viewContainer, mainText, q, st, st.revealedMulti);
            }
        }
        // --- 3. ANSWERING (Phase 2) ---
        else if (st.step === 'answering') {
            statusDiv.textContent = "THINKING";
            const q = this.questions[st.qIndex] || {};
            this.applyDefaultDesign(viewContainer, q.design);
            if (this.readAloud(q)) {
                this.renderScoreBoard(mainText, st);
            } else if (q.isHidden) {
                mainText.innerHTML = '';
            } else if (!this.flowMonitor(mainText, q, st)) {
                this.renderQuestionLayout(viewContainer, mainText, q, st, st.revealedMulti);
            }

        }
        // --- 4. CLOSED (Phase 3) ---
        else if (st.step === 'closed') {
            statusDiv.textContent = "LOCKED";
            const q = this.questions[st.qIndex] || {};
            if (this.readAloud(q)) this.renderScoreBoard(mainText, st);
            else if (!this.flowMonitor(mainText, q, st)) this.renderQuestionLayout(viewContainer, mainText, q, st, st.revealedMulti);
            // 締め切りは司会者の画面だけで見せる（モニターに札は出さない 2026-12-28 持ち主）
        }
        // --- 5. REVEAL PLAYER ANSWERS (Phase 4: FLIP) ---
        else if (st.step === 'reveal_player' || st.step === 'result') {
            statusDiv.textContent = "RESPONSES";
            const q = this.questions[st.qIndex] || {};
            // 結果表示の背景（問題作成のプレビュー「結果」で設定）— 背景色が
            // 未設定なら全体背景の色、画像は「全体背景の画像を使う」次第
            const rd = q.design || {};
            const resultBg = {
                mainBgColor: rd.resultBgColor || rd.mainBgColor,
                bgImage: rd.resultUseBgImage === false ? '' : rd.bgImage,
                ...window.App.Themes.groundPick(rd)
            };
            this.applyDefaultDesign(viewContainer, resultBg);

            if (q.isResHidden || q.isHidden) {
                mainText.innerHTML = '';
                return;
            }

            // Check if Question Changed
            if (this._lastQIndex !== st.qIndex) {
                this._lastQIndex = st.qIndex;
                this.revealedMultiIndexes = new Set();
            }

            // Handle Multi-Answer Progressive Reveal
            if (q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking'))) {
                // Combine persistent state (st.revealedMulti) with session state (revealedMultiIndexes)
                // st.revealedMulti is the source of truth from Host Control
                const combinedRevealed = { ...(st.revealedMulti || {}) };

                // Fallback for legacy singluar updates if any
                if (st.revealMultiIndex !== undefined && st.revealMultiIndex !== null) {
                    this.revealedMultiIndexes = this.revealedMultiIndexes || new Set();
                    this.revealedMultiIndexes.add(st.revealMultiIndex);
                }
                if (this.revealedMultiIndexes) {
                    this.revealedMultiIndexes.forEach(i => combinedRevealed[i] = true);
                }

                this.renderQuestionLayout(viewContainer, mainText, q, st, combinedRevealed);

            } else if (st.resultShowWinners) {
                // 早押し・順番など: 正解者（または正解者なし）を発表
                // カードのドボンは「セーフ」（前は「セーフの人を表示」でもモニターの見出しが「正解者」だった 2026-12-28 持ち主）
                this.renderResultWinners(mainText, st.resultWinners, q.design, (q.mode === 'dobon' || q.mode === 'multi' || q.multi || (this.config && this.config.mode === 'dobon')) ? 'セーフ' : '');
            } else {
                // Normal Player Reveal
                // 解答オープンは問題の画面に重ねず、解答だけを大きく映す専用の画面
                mainText.innerHTML = '';
                mainText.style.flexDirection = 'column';
                mainText.style.justifyContent = 'center';
                mainText.style.alignItems = 'center';
                this.renderAllPlayerAnswers(mainText, st.displayMode || 'flip', q);
            }
        }
        // --- 6. REVEAL CORRECT (Phase 5) ---
        else if (st.step === 'reveal_correct' || st.step === 'answer') {
            statusDiv.textContent = "ANSWER";
            const q = this.questions[st.qIndex] || {};
            this.applyDefaultDesign(viewContainer, q.design);

            if (q.type === 'blackjack' && st.bjPickedCard) {
                this.renderBlackjackReveal(mainText, st);
                return;
            }

            if (q.isAnsHidden) {
                mainText.innerHTML = '';
                return;
            }

            // 司会者が「解説を表示」を押したあと: 解説の画面（reveal.js noteScreen）
            if (window.App.Reveal && window.App.Reveal.noteOn(q, st, this.config)) {
                window.App.Reveal.noteScreen(mainText, q, st, !!prevSt && prevSt.noteQ === st.noteQ && prevSt.step === st.step);
                return;
            }

            // 流れる2択: グループごとに言葉を並べる（flow_quiz.js）
            if (q.sides && window.App.Flow) {
                window.App.Flow.twoReveal(mainText, q);
                if (window.App.Reveal.holding(mainText, q, st, q.design || {})) return;
                window.App.Reveal.choiceExtras(mainText, q, st, q.design || {});
                window.App.Flow.fitReveal(mainText);
                return;
            }

            // 一斉: 解答を表示したあとの正解は、解答のカードの並びに重ねて発表（カードが消えて正解だけになっていた 2026-12-23 持ち主）
            //   「配置 › 自由」で正解を置いた問題は、置いた場所に出す（place.js）
            const Put = window.App.Place, put = Put.of(q, this.config), putAns = Put.hasAns(q, this.config), late = Put.late(put);
            if (!late && this.revealOnWall(mainText, q, st, prevSt)) return;
            // 解答のカードを先に出したあとの正解は、途中から開いたモニター（リハーサルのモニターのタブなど）でも同じ形に
            //   （前は小窓はカードの並び＋「+10」、モニターのタブは選択肢の一覧で食い違った 2026-12-26 朝 #40）
            if (!late && st.wallQ === st.qIndex && st.displayMode !== 'distribution' && this._wallSkip !== st.qIndex && (this.config || {}).mode === 'normal' && q.type !== 'choice') {
                mainText.innerHTML = '';
                mainText.style.flexDirection = 'column';
                mainText.style.justifyContent = 'center';
                mainText.style.alignItems = 'center';
                this._wallLate = st.qIndex;
                this.renderAllPlayerAnswers(mainText, 'flip', q);
                return;
            }

            // 数字予想（ニアピン）: 正解の数と、近い順に答え・差。ピタリは光らせる（2026-12-19 持ち主の通し試し）
            if ((this.config || {}).nearPin && /^free/.test(q.type || '') && window.App.RuleEngine) {
                this.renderNearReveal(mainText, q);
                return;
            }

            // 予想のルーレット: 大きい段から1つずつ開け、張った所が当たった人に点（roulette.js）
            if (q.type === 'sort' && q.rp === 'rl' && window.App.Roulette && window.db) {
                window.App.Roulette.renderReveal(this, mainText, q);
                return;
            }
            // Sort answer reveal: replace entire content with ordered list (no choice grid behind it)
            if (q.type === 'sort') {
                // ためてから: 問題の画面に「正解は…」を重ねてから並べる
                if (window.App.Reveal) {
                    this.renderQuestionLayout(viewContainer, mainText, q, st);
                    if (window.App.Reveal.holding(mainText, q, st, q.design || {})) return;
                    if (put && Put.shown(mainText)) { window.App.Reveal.choiceExtras(mainText, q, st, q.design || {}); return; } // 置いた場所のまま入れ替わる
                }
                // 競馬は伏せた板を下の順位からめくる（keiba_board.js — 2026-12-29 持ち主）
                if (window.App.KeibaBoard && window.App.KeibaBoard.applies(q)) { window.App.KeibaBoard.render(this, mainText, q, st); return; }
                mainText.style.flexDirection = '';
                mainText.style.justifyContent = '';
                mainText.style.alignItems = '';
                this.renderSortReveal(mainText, q, st);
                if (window.App.Reveal) window.App.Reveal.choiceExtras(mainText, q, st, q.design || {});
                return;
            }

            // 読み上げ: 問題文の代わりに得点の一覧を出したまま、正解を重ねて発表
            if (this.readAloud(q)) this.renderScoreBoard(mainText, st);
            else this.renderQuestionLayout(viewContainer, mainText, q, st, st.revealedMulti);
            if (put && Put.shown(mainText)) { // 択一・正解を置いた問題は、置いた物だけで発表済み。ほかは「正解発表」の形を上に重ねる
                const R = window.App.Reveal;
                if (R.holding(mainText, q, st, q.design || {})) return;
                if (put.kind === 'choice' || putAns) R.choiceExtras(mainText, q, st, q.design || {}); else R.render(mainText, q, st, q.design || {});
                return;
            }
            if (window.App.VarietyFrame && window.App.VarietyFrame.applies(q)) return; // 枠の中で発表済み
            // ためてから（ルール › 発表）: 「正解は…」をはさむ間は正解を描かない
            const rvKind = window.App.Reveal ? window.App.Reveal.kindOf(q.type) : '';
            if ((rvKind === 'text' || rvKind === 'choice') && window.App.Reveal.holding(mainText, q, st, q.design || {})) return;

            // Suppress popup for ANY multi type that has a grid layout (q.c)
            if (q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking')) && Array.isArray(q.c) && q.c.length > 0) return;

            // Dobon answer reveal: color-code choice grid (trap=red, safe=green) like multi-answer
            const isDobon = (q.mode === 'dobon' || q.mode === 'multi' || q.multi);
            if (isDobon && Array.isArray(q.c) && q.c.length > 0) {
                const trapSet = new Set(Array.isArray(q.correct) ? q.correct.map(Number) : (q.correct !== undefined ? [Number(q.correct)] : []));
                // 引いた札は濃いまま、引かなかった札は薄く（前は全部同じ光り方で区別できなかった）
                const takenSet = new Set((st.takenChoices || []).map(Number));
                mainText.querySelectorAll('.choice-item').forEach((el, i) => {
                    const isTrap = trapSet.has(i);
                    el.classList.add(takenSet.has(i) ? 'dt-taken' : 'dt-rest', isTrap ? 'dt-trap' : 'dt-safe');
                    if (takenSet.has(i) && !el.querySelector('.dt-tag')) {
                        const tag = document.createElement('span');
                        tag.className = 'dt-tag'; tag.textContent = isTrap ? 'ドボン' : 'セーフ';
                        el.appendChild(tag);
                        this._dtWho(el, st, i);
                    }
                    el.style.background = isTrap ? 'var(--th-bad, #ff5555)' : 'var(--th-good, #2ecc71)';
                    el.style.color = isTrap ? 'var(--th-bad-text, #fff)' : 'var(--th-good-text, #fff)';
                    el.style.transform = 'none'; // 大きさは変えない（前はセーフだけ大きくして、ダウトの枠が縮んで並びがずれて見えた）
                    el.style.transition = 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                    const prefix = el.querySelector('.choice-prefix');
                    if (prefix) { prefix.style.display = ''; prefix.style.color = '#fff'; }
                });
                return;
            }

            // ボタンの形を選んでいる時は、正解の光らせ方も形に合わせて choice_skin.js が済ませている
            const skinned = window.App.ChoiceSkin && window.App.ChoiceSkin.appliesToChoices(q);
            // Normal choice: TV-show style reveal — light up correct, dim others
            if (q.type === 'choice' && Array.isArray(q.c) && q.c.length > 0) {
                // 複数解答モードでは正解が複数 — q.correct（配列）を全部光らせる
                const correctSet = new Set(q.multiCorrect && Array.isArray(q.correct)
                    ? q.correct.map(Number)
                    : [parseInt(q.correctIndex !== undefined ? q.correctIndex : q.correct)]);
                if (!skinned) mainText.querySelectorAll('.choice-item').forEach((el, i) => {
                    el.style.transition = 'all 0.35s ease';
                    if (correctSet.has(i)) {
                        // 平らな塗りと白い縁だけ（外への光は付けない — POLICY 5）
                        el.style.background = 'var(--th-good, #ffd700)';
                        el.style.color = 'var(--th-good-text, #1a1000)';
                        el.style.border = '3px solid #fff';
                        el.style.boxShadow = 'none';
                        el.style.transform = q.ox ? 'none' : 'scale(1.01)'; // 横幅いっぱいなので控えめに（〇✕は右の✕が画面からはみ出したので大きくしない）
                        el.style.zIndex = '10';
                        el.style.fontWeight = '900';
                        el.style.opacity = '1';
                        el.style.filter = '';
                        const prefix = el.querySelector('.choice-prefix');
                        // 記号の色札は正解の地の色とぶつかる（水色の正解にオレンジのD — テスター61）ので、地の色を抜いた字の色に
                        if (prefix) { prefix.style.color = 'var(--th-good-text, #1a1000)'; prefix.style.setProperty('--cp', 'rgba(0, 0, 0, 0.55)'); if (!App.NoChoiceTag(q, App.Viewer.config)) prefix.style.display = ''; }
                    } else {
                        // 暗くするのは中身だけ — あとで右に付く選んだ人の名前は読めるように（2026-12-28 持ち主「誰が何を選んだか」）
                        el.style.opacity = '1';
                        el.style.filter = '';
                        [...el.children].forEach(c => { c.style.opacity = '0.32'; c.style.filter = 'grayscale(70%) brightness(0.5)'; });
                        el.style.background = 'rgba(20,20,20,0.85)';
                        el.style.border = '1px solid rgba(255,255,255,0.08)';
                        el.style.boxShadow = 'none';
                        el.style.transform = 'scale(1)';
                    }
                });
                const commentary = st.commentary || q.commentary || '';
                // 選んだ人数・正解した人数・世間の正解率・解説（ルール › 発表 › 一緒に出すもの）
                if (window.App.Reveal) window.App.Reveal.choiceExtras(mainText, q, st, q.design || {});
                else if (commentary) {
                    const cd = document.createElement('div');
                    cd.style.cssText = 'position:absolute;bottom:2.5vh;left:50%;transform:translateX(-50%);font-size:2.2vh;color:#aaa;text-align:center;max-width:85%;font-family:sans-serif;pointer-events:none;';
                    cd.textContent = commentary;
                    mainText.appendChild(cd);
                }
                return;
            }

            // 正解の出し方（見た目 › 正解の出し方）— 帯／全画面／問題文に添える。色・書体はテーマから
            window.App.Reveal.render(mainText, q, st, q.design || {});
        }
        // --- 7. JUDGING (Phase 6) ---
        else if (st.step === 'judging') {
            statusDiv.textContent = "RESULTS";
            const q = this.questions[st.qIndex] || {};
            this.renderQuestionLayout(viewContainer, mainText, q, st);
        }
        // --- 8. RANKING (Intermediate / Final) ---
        else if (st.step === 'intermediate_ranking' || st.step === 'final_ranking') {
            const isFinal = st.step === 'final_ranking';
            statusDiv.textContent = isFinal ? "FINALE" : "STANDINGS";
            this.applyDefaultDesign(viewContainer, this.themeDesign(st));
            this.renderRanking(mainText, isFinal, st);
        }
        // --- 9. ELIMINATION ---
        else if (st.step === 'elimination') {
            statusDiv.textContent = "SURVIVAL";
            this.applyDefaultDesign(viewContainer, this.themeDesign(st));
            this.renderElimination(mainText, st.eliminationData);
        }
        // --- 10. OTHERS ---
        else if (st.step === 'panel') {
            statusDiv.textContent = "PANEL";
            this.applyDefaultDesign(viewContainer, null);
            mainText.innerHTML = '';
            this.renderPanelGrid(st.panels);
        }
        else if (st.step === 'bomb') {
            statusDiv.textContent = "BOMB";
            this.applyDefaultDesign(viewContainer, null);
            mainText.innerHTML = '';
            this.renderBombGrid(st.cards);
        }
        // --- BLACKJACK FINAL RESULT ---
        else if (st.step === 'numgame') {
            statusDiv.textContent = "NUMBER GAME";
            this.renderNumGame(viewContainer, mainText, st);
        }
        else if (st.step === 'panelboard' && this.renderPanelBoard) {
            statusDiv.textContent = "PANEL";
            const pq = this.questions[st.qIndex] || {}, RV = window.App.Reveal;
            if (st.pb && st.pb.finished && RV && RV.noteOn(pq, st, this.config)) { // 答えが全部出たあとの解説
                this.applyDefaultDesign(viewContainer, pq.design);
                RV.noteScreen(mainText, pq, st, !!prevSt && prevSt.noteQ === st.noteQ && prevSt.step === st.step);
            } else this.renderPanelBoard(viewContainer, mainText, st);
        }
        else if (st.step === 'bj_result') {
            statusDiv.textContent = "RESULT";
            this.applyDefaultDesign(viewContainer, null);
            const isPerfect = (st.bjWinnerTotal === (st.bjTarget || 21));
            mainText.innerHTML = `
                <div style="text-align:center;padding:4vh 2vw;font-family:sans-serif;">
                    <div style="font-size:2.5vh;color:#888;letter-spacing:0.2em;margin-bottom:1.5vh;">結果</div>
                    <div style="font-size:2.2vh;color:#888;margin-bottom:1vh;">勝者</div>
                    <div style="font-size:9vh;font-weight:900;color:#2ecc71;text-shadow:0 0 50px #2ecc71aa;line-height:1.1;animation:popInCenter 0.6s cubic-bezier(0.175,0.885,0.32,1.275);">${st.bjWinner || '---'}</div>
                    <div style="margin-top:2.5vh;display:inline-flex;align-items:center;gap:2vw;background:rgba(255,255,255,0.04);border:2px solid rgba(255,255,255,0.1);border-radius:16px;padding:1.5vh 3vw;">
                        <div style="text-align:center;">
                            <div style="font-size:1.4vh;color:#666;letter-spacing:0.1em;">SCORE</div>
                            <div style="font-size:5vh;font-weight:900;color:${isPerfect ? '#ffd700' : '#fff'};text-shadow:${isPerfect ? '0 0 30px #ffd700aa' : 'none'};">${st.bjWinnerTotal || 0}</div>
                        </div>
                        <div style="color:#444;font-size:3vh;">/</div>
                        <div style="text-align:center;">
                            <div style="font-size:1.4vh;color:#666;letter-spacing:0.1em;">TARGET</div>
                            <div style="font-size:5vh;font-weight:900;color:#ffd700;">${st.bjTarget || 21}</div>
                        </div>
                    </div>
                    ${isPerfect ? '<div style="font-size:2.5vh;color:#ffd700;font-weight:900;margin-top:2vh;letter-spacing:0.15em;text-shadow:0 0 20px #ffd700aa;">PERFECT</div>' : ''}
                </div>
            `;
        }
        // --- SELECTING SET (Container / Multi) ---
        else if (st.step === 'selecting_set') {
            statusDiv.textContent = "SELECT";
            this.applyDefaultDesign(viewContainer, null);

            const cTitle = st.containerTitle || '選択コンテナ';
            // containerOptions (新) または containerSets (旧) に対応
            const opts = st.containerOptions || st.containerSets || [];

            let optsHtml = '';
            opts.forEach((label, i) => {
                optsHtml += `
                    <div style="
                        background: rgba(255,255,255,0.04);
                        border: 2px solid rgba(255,170,0,0.4);
                        border-radius: 16px;
                        padding: 3vh 5vw;
                        display: flex;
                        align-items: center;
                        gap: 3vw;
                        animation: fadeSlideIn ${0.4 + i * 0.15}s ease-out backwards;
                        min-width: 280px;
                    ">
                        <div style="font-size:5vh; font-weight:900; color:#ffaa00; width:1.5em; text-align:center; flex-shrink:0;">${i + 1}</div>
                        <div style="font-size:3.5vh; font-weight:700; color:#fff;">${label}</div>
                    </div>
                `;
            });

            mainText.innerHTML = `
                <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; height:100%; width:100%; gap:3vh;">
                    <div style="font-size:2.5vw; color:#ffaa00; font-weight:900; text-shadow:0 0 20px rgba(255,170,0,0.4); margin-bottom:1vh;">
                        ${cTitle}
                    </div>
                    <div style="font-size:1.8vw; color:#aaa; margin-bottom:2vh; animation:pulse 2s infinite;">
                        司会者がコースを選択しています...
                    </div>
                    <div style="display:flex; flex-direction:column; gap:2vh; align-items:stretch; width:70%; max-width:900px;">
                        ${optsHtml}
                    </div>
                </div>
                <style>
                    @keyframes fadeSlideIn { from { opacity:0; transform:translateY(30px); } to { opacity:1; transform:translateY(0); } }
                    @keyframes pulse { 0%{opacity:0.6;} 50%{opacity:1;} 100%{opacity:0.6;} }
                </style>
            `;
        }
        // --- HOST ENDED SESSION ---
        // Sent when the host leaves host-control mid-quiz (メニューに戻る,
        // confirmed) — this screen would otherwise just stay frozen on
        // whatever it last rendered, with no indication the show is over.
        else if (st.step === 'host_ended') {
            statusDiv.textContent = "ENDED";
            this.applyDefaultDesign(viewContainer, null);
            // 終わりの一言だけ、テーマの文字の色で静かに（前は赤く光る文字と小さな説明の文 2026-12-28 持ち主）
            mainText.innerHTML = `<div class="vw-ended">クイズは終了しました</div>`;
        }

        this.updateTimeLimitDisplay(st);
    },

    // =========================================================
    // 解答の見せ方（全員同時）— デザインの「演出」で選ぶ
    //   liveAnswerView: 答えている間 … 'count'（人数）/ 'names'（答えた順）
    //   speedReveal:    正解表示後 … 'top'（TOP10）/ 'countup'（下から1人ずつ）
    // 答えている間は正誤を出さない（まだ答えていない人にばれないように）
    // =========================================================
    _liveDesign: function () {
        const st = this._st || {};
        const q = this.questions[st.qIndex] || this.questions[0] || {};
        return q.design || {};
    },

    updateLiveAnswers: function () {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        let box = document.getElementById('viewer-live-answers');
        const st = this._st || {};
        const d = this._liveDesign();
        const mode = d.liveAnswerView || 'none';
        const active = (this.config || {}).mode === 'normal' && ['reveal_q', 'answering', 'question', 'closed'].includes(st.step);
        if (mode === 'none' || !active) { if (box) box.remove(); return; }
        if (!box) {
            box = document.createElement('div');
            box.id = 'viewer-live-answers';
            stage.appendChild(box);
        }
        const players = Object.values(this._players || {}).filter(p => p && p.isAlive !== false && !p.sit);
        const RE = window.App.RuleEngine, lq = (this.questions || [])[st.qIndex];
        const answered = players.filter(p => RE.answered(this.config, lq, p.lastAnswer, st.step === 'closed'));
        box.className = `live-${mode}`;
        if (mode === 'count') {
            box.innerHTML = `<div class="live-count"><span class="live-count-n">${answered.length}</span><span class="live-count-d"> / ${players.length}人 解答</span></div>`;
            return;
        }
        const rows = answered.map(p => ({ name: p.name || '---', ms: RE ? RE.answerElapsedMs(p, st.answerOpenAt) : null }))
            .sort((a, b) => (a.ms === null ? Infinity : a.ms) - (b.ms === null ? Infinity : b.ms))
            .slice(0, 8);
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
        box.innerHTML = `
            <div class="live-head">解答 ${answered.length} / ${players.length}</div>
            ${rows.map((r, i) => `<div class="live-row"><span class="live-rank">${i + 1}</span><span class="live-name">${esc(r.name)}</span><span class="live-ms">${r.ms === null ? '' : (r.ms / 1000).toFixed(2) + '秒'}</span></div>`).join('')}`;
    },

    updateSpeedReveal: function () {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        const st = this._st || {};
        const d = this._liveDesign();
        const mode = d.speedReveal || 'none';
        let box = document.getElementById('viewer-speed-reveal');
        const ranking = Array.isArray(st.speedRanking) ? st.speedRanking : [];
        // 「遅い人も脱落」で脱落者が出た時は、設定が「何も出さない」でも出す
        const hasOut = ranking.some(r => r && r.out);
        const show = (mode !== 'none' || hasOut) && (this.config || {}).mode === 'normal' && ['reveal_correct', 'answer'].includes(st.step) && ranking.length;
        if (!show) { if (box) box.remove(); this._speedRevealKey = null; return; }
        const key = `${st.qIndex}:${mode}:${ranking.length}`;
        if (box && this._speedRevealKey === key) return; // 同じ発表は描き直さない（アニメを保つ）
        this._speedRevealKey = key;
        if (!box) {
            box = document.createElement('div');
            box.id = 'viewer-speed-reveal';
            stage.appendChild(box);
        }
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const n = ranking.length;
        box.innerHTML = `<div class="speed-head">正解者 早い順</div>` + ranking.map((r, i) => {
            // countup は下の順位から順に出す
            const delay = mode === 'countup' ? (n - 1 - i) * 0.7 : i * 0.08;
            return `<div class="speed-row${i === 0 ? ' speed-first' : ''}${r.out ? ' speed-out' : ''}" style="animation-delay:${delay}s"><span class="speed-rank">${r.rank}</span><span class="speed-name">${esc(r.name)}</span><span class="speed-ms">${r.out ? '<b class="speed-out-tag">脱落</b>' : ''}${r.ms === null || r.ms === undefined ? '' : (r.ms / 1000).toFixed(2) + '秒'}</span></div>`;
        }).join('');
    },

    // ソロ（1人で挑戦）のクリア／ゲームオーバー
    updateSoloResult: function () {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        const st = this._st || {};
        let box = document.getElementById('viewer-solo-result');
        if (!st.soloResult) { if (box) box.remove(); return; }
        if (box && box.dataset.result === st.soloResult) return;
        if (!box) { box = document.createElement('div'); box.id = 'viewer-solo-result'; stage.appendChild(box); }
        box.dataset.result = st.soloResult;
        const clear = st.soloResult === 'clear';
        box.className = clear ? 'solo-clear' : 'solo-over';
        const big = clear ? 'CLEAR!' : st.soloResult === 'walk' ? '降りる' : 'GAME OVER';
        if (st.soloResult === 'walk') box.className = 'solo-clear';
        const sub = st.soloBank !== undefined && st.soloBank !== null ? `${Number(st.soloBank).toLocaleString()}` : `${st.soloCorrect || 0}問正解`;
        box.innerHTML = `<div class="solo-big">${big}</div><div class="solo-sub">${sub}</div>`;
    },

    // 1人プレイの段 — 右に段の表（上ほど高い・今の段・保証ライン）。2つ消すで消した選択肢も隠す
    updateLadder: function () {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        const st = this._st || {};
        const L = st.ladder;
        let box = document.getElementById('viewer-ladder');
        const show = L && Array.isArray(L.v) && L.v.length && !['standby', 'final_ranking', 'ranking'].includes(st.step);
        stage.classList.toggle('has-ladder', !!show);
        if (!show) { if (box) box.remove(); }
        else {
            if (!box) { box = document.createElement('div'); box.id = 'viewer-ladder'; stage.appendChild(box); }
            const safe = Array.isArray(L.safe) ? L.safe : [];
            const at = Number(L.at) || 0;
            box.innerHTML = L.v.map((v, i) => ({ v, n: i + 1 })).reverse().map(r =>
                `<div class="vl-step${r.n === at + 1 && !st.soloResult ? ' next' : ''}${r.n === at && st.soloResult ? ' next' : ''}${r.n <= at ? ' done' : ''}${safe.includes(r.n) ? ' safe' : ''}"><span class="vl-n">${r.n}</span><span class="vl-v">${Number(r.v).toLocaleString()}</span></div>`).join('');
        }
        const h = st.hideChoices;
        const hid = h && h.q === st.qIndex && Array.isArray(h.idx) ? h.idx.map(Number) : [];
        const items = stage.querySelectorAll('#viewer-main-text .choice-item');
        items.forEach((el, i) => { el.style.visibility = hid.includes(i) ? 'hidden' : ''; });
    },

    viewerTimeLimitTimerId: null,
    _serverOffset: 0,

    // タイマー — 動きは status.timer（司会者が進める）、見た目はセットの
    // デザイン（timer_view.js）。サーバー時刻に合わせて描くので、どの
    // 画面でも残り時間が揃う。
    updateTimeLimitDisplay: function (st) {
        const stage = document.getElementById('viewer-content');
        const legacy = document.getElementById('viewer-timer-bar-area');
        if (legacy) legacy.classList.add('hidden');
        if (this.viewerTimeLimitTimerId) {
            clearInterval(this.viewerTimeLimitTimerId);
            this.viewerTimeLimitTimerId = null;
        }
        if (!this._offsetWatching && window.db) {
            this._offsetWatching = true;
            window.db.ref('.info/serverTimeOffset').on('value', snap => { this._serverOffset = Number(snap.val()) || 0; });
        }
        const t = st.timer;
        const show = t && ['question', 'answering', 'reveal_q', 'closed'].includes(st.step);
        if (!show || t.hidden || !window.App.TimerView) { // hidden: 時限爆弾の時間を隠す（G16）
            window.App.TimerView && window.App.TimerView.clear(stage);
            return;
        }
        const q = this.questions[st.qIndex] || this.questions[0] || {};
        const design = q.design || {};
        // 前の問題が時間切れで終わり、時計が出たまま次の問題に続いた時 — 時間切れの音は、替わった所で1回
        const on = `${st.qIndex}`, was = stage && stage.querySelector(':scope > .tv-root');
        if (t.up && was && was.dataset.q !== on) window.App.TimerView.timeUp(design);
        const tick = () => {
            const remain = window.App.TimerView.shownMs(t, Date.now() + this._serverOffset);
            window.App.TimerView.render(stage, design, remain, t.totalMs, { sound: true });
            if (remain <= 0 && this.viewerTimeLimitTimerId) {
                clearInterval(this.viewerTimeLimitTimerId);
                this.viewerTimeLimitTimerId = null;
            }
        };
        tick();
        const root = stage && stage.querySelector(':scope > .tv-root');
        if (root) root.dataset.q = on;
        if (t.running) this.viewerTimeLimitTimerId = setInterval(tick, 100);
    },

    renderProduction: function (container, contentBox, type, q, st) {
        const s = q.prodDesign || {};

        let html = '';
        if (type === 'title') {
            const title = st.programTitle || this.config.periodTitle || "QuizCraft";
            const displayTitle = (s.titleText || title).replace(/\\n/g, '<br>');

            container.style.backgroundColor = s.titleBgColor || '#000';
            container.style.backgroundImage = 'none';

            html = `
                <div style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; font-family:${s.titleFont || 'sans-serif'};">
                    <div style="color:${s.titleTextColor || '#fff'}; font-size:${s.titleSize || '8vw'}; font-weight:900; text-align:center; padding: 0 50px; line-height:1.2;">
                        ${displayTitle}
                    </div>
                </div>
            `;
        } else if (type === 'qnumber') {
            const displayQNum = (s.qNumberText || `第${window.App.RuleEngine.qNo(st.qIndex, st.qNumBase)}問`).replace(/\\n/g, '<br>');
            const pos = {
                'center': 'align-items:center; justify-content:center;',
                'top': 'align-items:flex-start; justify-content:center; padding-top:50px;',
                'bottom': 'align-items:flex-end; justify-content:center; padding-bottom:50px;'
            };

            container.style.backgroundColor = s.qNumberBgColor || '#000';
            container.style.backgroundImage = 'none';

            html = `
                <div style="width:100%; height:100%; display:flex; ${pos[s.qNumberPosition || 'center']}; font-family:${s.qNumberFont || 'sans-serif'};">
                    <div style="color:${s.qNumberTextColor || '#fff'}; font-size:${s.qNumberSize || '15vw'}; font-weight:900; text-align:center; line-height:1.2;">
                        ${displayQNum}
                    </div>
                </div>
            `;
        }

        contentBox.innerHTML = html;
    },

    renderBlackjackQuestion: function (container, q, st) {
        const cards = st.bjCards || q.c || [];
        const values = q.values || [];
        const usedCards = st.bjUsedCards || [];
        const target = st.bjTarget || q.target || 21;
        const currentTotal = st.bjCurrentTotal || 0;
        const answererName = st.currentAnswererName || '';
        const pickedHistory = st.bjPickedHistory || [];

        const diff = target - currentTotal;
        let scoreColor = '#2ecc71', scoreGlow = 'none';
        if (currentTotal === target) { scoreColor = '#ffd700'; scoreGlow = '0 0 30px #ffd700aa'; }
        else if (currentTotal > target) { scoreColor = '#e74c3c'; scoreGlow = '0 0 30px #e74c3caa'; }
        else if (diff <= 3) { scoreColor = '#f39c12'; scoreGlow = '0 0 20px #f39c12aa'; }

        const cols = cards.length <= 6 ? 3 : cards.length <= 12 ? 4 : 5;

        let cardsHtml = cards.map((name, idx) => {
            const isUsed = usedCards.includes(idx);
            const val = values[idx] !== undefined ? values[idx] : '';
            return `
                <div style="
                    border-radius:14px;
                    border:2px solid ${isUsed ? '#252525' : '#ffd700'};
                    background:${isUsed ? 'rgba(255,255,255,0.02)' : 'linear-gradient(145deg,#2a2000,#1a1500)'};
                    color:${isUsed ? '#2a2a2a' : '#ffd700'};
                    opacity:${isUsed ? '0.3' : '1'};
                    padding:1.8vh 1vw;
                    text-align:center;
                    box-shadow:${isUsed ? 'none' : '0 4px 16px rgba(255,215,0,0.12),inset 0 1px 0 rgba(255,255,255,0.05)'};
                    transition:all 0.3s;
                    position:relative;
                ">
                    <div style="font-size:2.8vh; font-weight:900;">${name}</div>
                    ${val !== '' ? `<div style="font-size:1.6vh; margin-top:0.4vh; font-weight:700; color:${isUsed ? '#2a2a2a' : '#ffcc00'};">${val}pt</div>` : ''}
                    ${isUsed ? '<div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:2.5vh;color:#333;">✓</div>' : ''}
                </div>`;
        }).join('');

        let historyHtml = pickedHistory.map(h => `
            <div style="display:flex;align-items:center;gap:1vw;background:rgba(255,215,0,0.05);border:1px solid rgba(255,215,0,0.15);border-radius:10px;padding:1vh 1.2vw;font-size:1.7vh;">
                <span style="color:#777;min-width:7vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${h.playerName}</span>
                <span style="color:#ffd700;font-weight:900;font-size:2vh;">${h.name}</span>
                <span style="color:#f39c12;font-weight:700;margin-left:auto;">+${h.value}</span>
            </div>`).join('');

        container.innerHTML = `
            <div style="width:100%;height:100%;display:flex;flex-direction:column;box-sizing:border-box;padding:2vh 2vw;gap:1.5vh;font-family:sans-serif;">

                <!-- Question -->
                <div style="text-align:center;color:#fff;font-size:3vh;font-weight:900;padding:1.2vh 2vw;border:2px solid rgba(0,191,255,0.25);border-radius:12px;background:rgba(0,191,255,0.04);letter-spacing:0.04em;white-space:pre-wrap;">${q.q || ''}</div>

                <!-- Score bar -->
                <div style="display:flex;gap:1.5vw;justify-content:center;">
                    <div style="flex:1;text-align:center;padding:1.2vh 1vw;background:rgba(255,215,0,0.05);border:2px solid rgba(255,215,0,0.25);border-radius:14px;">
                        <div style="font-size:1.3vh;color:#666;letter-spacing:0.12em;font-weight:700;margin-bottom:0.3vh;">TARGET</div>
                        <div style="font-size:5.5vh;font-weight:900;color:#ffd700;text-shadow:0 0 20px #ffd700aa;line-height:1;">${target}</div>
                    </div>
                    <div style="flex:1;text-align:center;padding:1.2vh 1vw;background:rgba(${currentTotal > target ? '231,76,60' : '46,204,113'},0.05);border:2px solid rgba(${currentTotal > target ? '231,76,60' : '46,204,113'},0.25);border-radius:14px;${answererName ? '' : 'opacity:0.35;'}">
                        <div style="font-size:1.3vh;color:#666;letter-spacing:0.12em;font-weight:700;margin-bottom:0.3vh;">${answererName ? answererName : 'CURRENT'}</div>
                        <div style="font-size:5.5vh;font-weight:900;color:${scoreColor};text-shadow:${scoreGlow};line-height:1;">${currentTotal}</div>
                        ${currentTotal > target ? '<div style="font-size:1.2vh;color:#e74c3c;font-weight:700;">BUST</div>' : ''}
                    </div>
                    ${answererName ? `<div style="flex:1;text-align:center;padding:1.2vh 1vw;background:rgba(155,89,182,0.05);border:2px solid rgba(155,89,182,0.25);border-radius:14px;">
                        <div style="font-size:1.3vh;color:#666;letter-spacing:0.12em;font-weight:700;margin-bottom:0.3vh;">REMAINING</div>
                        <div style="font-size:5.5vh;font-weight:900;color:#9b59b6;line-height:1;">${Math.max(0, diff)}</div>
                    </div>` : ''}
                </div>

                <!-- Panels + History -->
                <div style="flex:1;display:flex;gap:2vw;overflow:hidden;min-height:0;">
                    <!-- Available panels -->
                    <div style="flex:2;overflow:auto;">
                        <div style="font-size:1.3vh;color:#555;letter-spacing:0.12em;font-weight:700;margin-bottom:1vh;">AVAILABLE PANELS</div>
                        <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:1.2vh;">${cardsHtml}</div>
                    </div>
                    ${pickedHistory.length > 0 ? `
                    <!-- Picked history -->
                    <div style="flex:1;overflow:auto;min-width:0;">
                        <div style="font-size:1.3vh;color:#555;letter-spacing:0.12em;font-weight:700;margin-bottom:1vh;">PICKED HISTORY</div>
                        <div style="display:flex;flex-direction:column;gap:0.7vh;">${historyHtml}</div>
                    </div>` : ''}
                </div>
            </div>
        `;
    },

    renderBlackjackReveal: function (container, st) {
        const target = st.bjTarget || 21;
        const newTotal = st.bjNewTotal || 0;
        const isBusted = newTotal > target;
        const isPerfect = newTotal === target;
        const isStand = st.bjIsStand;

        let totalColor = '#2ecc71', totalGlow = '0 0 30px #2ecc71aa';
        if (isPerfect) { totalColor = '#ffd700'; totalGlow = '0 0 60px #ffd700aa'; }
        else if (isBusted) { totalColor = '#e74c3c'; totalGlow = '0 0 60px #e74c3caa'; }
        else if (target - newTotal <= 3) { totalColor = '#f39c12'; totalGlow = '0 0 40px #f39c12aa'; }

        if (isStand) {
            container.innerHTML = `
                <div style="text-align:center;padding:5vh 2vw;font-family:sans-serif;">
                    <div style="font-size:2.5vh;color:#888;margin-bottom:2vh;">${st.bjPickedPlayerName || ''}</div>
                    <div style="font-size:9vh;font-weight:900;color:#9b59b6;text-shadow:0 0 40px #9b59b6aa;animation:popInCenter 0.5s cubic-bezier(0.175,0.885,0.32,1.275);letter-spacing:0.05em;">STAND</div>
                    <div style="font-size:2.2vh;color:#777;margin-top:2vh;">カードを引かずに勝負に出ました</div>
                    <div style="font-size:3.5vh;color:${totalColor};font-weight:900;margin-top:2.5vh;text-shadow:${totalGlow};">合計 ${newTotal} / 目標 ${target}</div>
                </div>`;
            return;
        }

        container.innerHTML = `
            <div style="text-align:center;padding:3vh 2vw;font-family:sans-serif;">
                <div style="font-size:2.2vh;color:#888;margin-bottom:1.5vh;">${st.bjPickedPlayerName || ''} が引いたパネル</div>
                <!-- Card -->
                <div style="display:inline-block;background:linear-gradient(145deg,#2a2000,#1a1200);border:3px solid #ffd700;border-radius:24px;padding:2.5vh 5vw;box-shadow:0 0 60px rgba(255,215,0,0.25),inset 0 1px 0 rgba(255,255,255,0.08);animation:popInCenter 0.5s cubic-bezier(0.175,0.885,0.32,1.275);margin-bottom:2.5vh;">
                    <div style="font-size:9vh;font-weight:900;color:#ffd700;text-shadow:0 0 40px #ffd700aa;line-height:1.1;">${st.bjPickedCard || '?'}</div>
                    <div style="font-size:3.2vh;color:#ffcc00;font-weight:700;margin-top:0.8vh;">+${st.bjPickedValue || 0}pt</div>
                </div>
                <!-- New total -->
                <div style="display:flex;justify-content:center;align-items:center;gap:3vw;">
                    <div style="text-align:center;">
                        <div style="font-size:1.5vh;color:#555;letter-spacing:0.12em;margin-bottom:0.5vh;">NEW TOTAL</div>
                        <div style="font-size:8vh;font-weight:900;color:${totalColor};text-shadow:${totalGlow};line-height:1;">${newTotal}</div>
                        ${isBusted ? '<div style="font-size:2vh;color:#e74c3c;font-weight:900;letter-spacing:0.15em;margin-top:0.5vh;">BUST</div>' : isPerfect ? '<div style="font-size:2vh;color:#ffd700;font-weight:900;letter-spacing:0.15em;margin-top:0.5vh;">PERFECT!</div>' : ''}
                    </div>
                    <div style="color:#444;font-size:4vh;">/</div>
                    <div style="text-align:center;">
                        <div style="font-size:1.5vh;color:#555;letter-spacing:0.12em;margin-bottom:0.5vh;">TARGET</div>
                        <div style="font-size:8vh;font-weight:900;color:#ffd700;line-height:1;">${target}</div>
                    </div>
                </div>
            </div>
        `;
    },

    // 数字予想の正解発表 — 上に正解の数、下に近い順（上位5人）。差0は「ピタリ！」
    renderNearReveal: function (container, q) {
        const RE = window.App.RuleEngine;
        const esc = (v) => String(v ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
        const seq = this._renderSeq;
        // 入った点も出すので、判定が届くまで見続ける（前は一度読むだけで、点が出なかった 2026-12-25 朝）。次の場面で外す
        const ref = window.db.ref(`rooms/${this.roomId}/players`);
        let first = true;
        const cb = ref.on('value', snap => {
            if (seq !== this._renderSeq) { ref.off('value', cb); return; }
            const list = Object.values(snap.val() || {}).filter(p => p && p.name && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '')
                .map(p => ({ name: p.name, ans: p.lastAnswer, d: RE.nearDiff(q, p.lastAnswer), out: RE.nearOut(this.config, q, p.lastAnswer), g: p.lastResult === 'win' && Number(p.lastGain) > 0 ? Number(p.lastGain) : 0 })).filter(x => x.d !== null)
                .sort((a, b) => (a.out - b.out) || a.d - b.d);
            const ranks = list.map(x => x.out ? 0 : list.filter(y => !y.out && y.d < x.d).length + 1); // 0 … 超えて失格
            const pin = list.some(x => x.d === 0);
            const rows = list.slice(0, 5).map((x, i) => `<div class="vn-row${x.d === 0 ? ' pin' : ''}${ranks[i] === 1 ? ' top' : ''}">
                <span class="vn-rank">${ranks[i] ? `${ranks[i]}位` : '失格'}</span><b class="vn-name">${esc(x.name)}</b><span class="vn-ans">${esc(x.ans)}</span>
                <span class="vn-diff">${x.d === 0 ? 'ピタリ！' : `差 ${esc(x.d)}${esc(RE.isNearDate(q) ? '日' : '')}`}</span>${x.g ? `<span class="vn-gain">+${x.g}</span>` : ''}</div>`).join('');
            container.style.flexDirection = 'column'; container.style.justifyContent = 'center'; container.style.alignItems = 'center';
            container.innerHTML = `<div class="vn${pin ? ' has-pin' : ''}">
                <div class="vn-head"><span>正解</span><b>${esc(Array.isArray(q.correct) ? q.correct[0] : q.correct)}</b></div>
                ${pin ? '<div class="vn-pin">ピタリ賞</div>' : ''}
                <div class="vn-list">${rows || '<div class="vn-none">答えた人なし</div>'}</div></div>`;
            if (!first) container.querySelectorAll('.vn-pin, .vn-row').forEach(e => { e.style.animation = 'none'; }); // 点が届いて描き直す時は動かさない
            if (pin && first) this.sceneSfx('seCorrect');
            first = false;
        });
        this._nearW = { ref, cb };
    },

    renderResultWinners: function (container, winners, design, word) {
        const d = design || {};
        const names = Array.isArray(winners) ? winners : (winners ? Object.values(winners) : []);
        container.innerHTML = '';
        const wrap = document.createElement('div');
        wrap.className = 'th-winners';
        wrap.style.cssText = 'width:100%;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 4cqw;box-sizing:border-box;';

        const label = document.createElement('div');
        label.className = 'th-winners-label';
        label.style.cssText = `font-size:4cqh;${d.resultLabelColor ? `color:${d.resultLabelColor};` : ''}font-weight:bold;letter-spacing:0.3em;margin-bottom:3cqh;`;
        wrap.appendChild(label);

        if (names.length === 0) {
            label.textContent = 'RESULT';
            const none = document.createElement('div');
            none.className = 'th-winners-none';
            none.style.cssText = 'font-size:11cqh;font-weight:900;animation:resultWinnerPop 0.5s cubic-bezier(0.175,0.885,0.32,1.275);';
            none.textContent = word ? `${word}なし` : '正解者なし';
            wrap.appendChild(none);
        } else {
            label.textContent = word || '正解者';
            // 人数が多いほど文字を小さくする
            // 正解者のサイズ（問題作成で 小/中/大 を選んでいればそれ）
            const autoSize = names.length === 1 ? 12 : names.length <= 3 ? 8 : names.length <= 6 ? 6 : 4.5;
            const size = d.resultNameSize ? parseFloat(d.resultNameSize) : autoSize;
            const list = document.createElement('div');
            list.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;gap:2cqh 4cqw;max-width:90%;';
            names.forEach((name, i) => {
                const el = document.createElement('div');
                el.className = 'th-winners-name';
                el.style.cssText = `font-size:${size}cqh;font-weight:900;${d.resultNameColor ? `color:${d.resultNameColor};` : ''}opacity:0;animation:resultWinnerPop 0.5s cubic-bezier(0.175,0.885,0.32,1.275) ${i * 0.15}s forwards;`;
                el.textContent = name;
                list.appendChild(el);
            });
            wrap.appendChild(list);
        }
        const style = document.createElement('style');
        style.textContent = '@keyframes resultWinnerPop { 0%{transform:scale(0.6);opacity:0;} 100%{transform:scale(1);opacity:1;} }';
        wrap.appendChild(style);
        container.appendChild(wrap);
    },

    renderAllPlayerAnswers: function (container, mode, q) {
        // 読み込み中に次の画面へ進んでいたら描かない（古い解答が上書きしないように）
        const seq = this._renderSeq;
        window.db.ref(`rooms/${this.roomId}/players`).once('value', snap => {
            if (seq !== this._renderSeq) return;
            const players = snap.val() || {};
            // 並びは点の順（司会の画面と同じ。参加した順はやめた 2026-12-23 持ち主）
            let playerList = Object.entries(players).map(([key, p]) => ({ ...p, _key: key }));
            const RE = window.App.RuleEngine;
            playerList = RE && RE.sortPlayers ? RE.sortPlayers(playerList, this.config || {}, 'periodScore') : playerList.sort((a, b) => (b.periodScore || 0) - (a.periodScore || 0));

            if (mode === 'distribution' && q.type === 'choice') {
                this.renderDistribution(container, playerList, q);
            } else {
                this.renderFlipGrid(container, playerList, q);
            }
            // 正解の画面を途中から開いた時: カードを並べてから正解の帯を重ねる。重ねられない形なら、ふつうの正解の画面に描き直す
            const cur = this._st || {};
            if (this._wallLate !== null && this._wallLate !== undefined && this._wallLate === cur.qIndex && ['reveal_correct', 'answer'].includes(cur.step)) {
                this._wallLate = null;
                if (!this.revealOnWall(container, q, cur, { step: 'reveal_player', qIndex: cur.qIndex })) { this._wallSkip = cur.qIndex; this.render(cur); }
            }
        });
    },

    // 解答オープン: 問題の画面には重ねず、全員の解答だけを画面いっぱいに
    // 大きく並べる専用の画面（人数に合わせて行×列を決め、カードを1枚ずつ
    // めくって見せる）。手書きの解答は画像をカードいっぱいに映す。
    renderFlipGrid: function (container, players, q) {
        const n = Math.max(players.length, 1);
        const cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : n <= 8 ? 4 : n === 9 ? 3 : n <= 12 ? 4 : n <= 16 ? 4 : n <= 20 ? 5 : 6;
        const rows = Math.ceil(n / cols);
        const cardH = 90 / rows; // カード1枚の高さ（cqh、隙間込みのおおよそ）

        container.innerHTML = '';
        this._answerWallBacks = {}; // プレイヤー → カード裏面（正解判定で赤くする）
        this._answerCards = {};
        const oneByOne = (this.config || {}).openStyle === 'one';
        const grid = document.createElement('div');
        grid.style.cssText = `display:grid; grid-template-columns:repeat(${cols}, 1fr); grid-template-rows:repeat(${rows}, 1fr);
            gap:1.5cqh; width:96%; height:92%; box-sizing:border-box; perspective:2000px;`;
        grid.className = 'th-wall';
        grid.dataset.q = String((this._st || {}).qIndex);

        players.forEach((p, i) => {
            let ans = p.lastAnswer;
            let isImage = false, sortLines = false, choiceLines = false;
            if (q.type === 'choice' && Array.isArray(ans)) {
                // 複数解答モードは選んだ番号の配列
                ans = ans.map(a => App.NoChoiceTag(q, this.config) ? (q.c || [])[parseInt(a)] : App.ChoiceLabel(parseInt(a), App.PrefixOf(q))).join(' ');
            } else if (q.sides) {
                ans = ans ? window.App.Flow.twoRows(q, ans).map(r => `${r.word}: ${r.name || '—'}`).join('\n') : ans;
                choiceLines = true;
            } else if (q.type === 'choice' && ans !== null && ans !== undefined) {
                const idx = parseInt(ans);
                // 〇✕は記号（A/B）ではなく〇・✕そのもの（前は解答の発表が「A」と出た — 2026-12-19 持ち主の通し試し）
                // 記号だけでなく選択肢の文字も（前は「D」だけで、どれを選んだか会場で分からなかった 2026-12-20）
                const ct = isNaN(idx) ? '' : String((q.c || [])[idx] ?? '').trim();
                const withText = !isNaN(idx) && !App.NoChoiceTag(q, this.config) && ct && !/^data:/.test(ct);
                ans = isNaN(idx) ? ans : App.NoChoiceTag(q, this.config) ? ((q.c || [])[idx] ?? ans) : withText ? `${App.ChoiceLabel(idx, App.PrefixOf(q))}\n${ct}` : App.ChoiceLabel(idx, App.PrefixOf(q));
                if (withText) choiceLines = true; // 記号の下に選択肢の文字（1行ずつ、言葉の途中で折らない）
            } else if (q.type === 'sort' && ans !== null && ans !== undefined) {
                // 記号（BDAC）ではなく項目の名前で、1行に1つ（2026-12-19: 「平安時／代」と言葉の途中で折れていた。
                //   正解を出す前に✕が出ていたので、〇✕は付けない — 合っていたかは正解の発表で）
                const rt = window.App.RankPick && window.App.RankPick.ansText(q, ans); // ルーレットの張った所・枠連の枠番
                const items = rt ? (q.rp === 'rl' ? [rt] : rt.split('・')) : String(ans).split('').map(ch => (q.c || [])[ch.charCodeAt(0) - 65] || ch);
                // 順位予想: 券種を上に、順不同の券種は番号を付けない（馬券の見せ方 F5）
                const RPK = q.rp && q.rp !== 'hb' && window.App.RankPick;
                const key = RPK ? RPK.betKeyOf(q, p.rpBet) : null;
                const b = key ? RPK.bet(key, RPK.topN(q, this.config || {}), (q.c || []).length) : null;
                const showBet = b && (RPK.betsOf(q).length > 1 || !['tri', 'trio'].includes(key));
                // 持ち点を賭ける時は、券種の行に倍率と賭けた点も（「3連単 ×10 3点」— 2026-12-29 持ち主 ダービーの点検 7）
                const stk = b && RPK.stakeOn(this.config || {}, q);
                const x = stk ? RPK.odds(q, key, p.lastAnswer) : null;
                const head = [showBet ? b.name : '', x ? `×${x}` : '', stk && RPK.betBy(p) ? `${RPK.betBy(p)}点` : ''].filter(Boolean).join(' ');
                // ルーレットは張った所の名前だけ（前は「1 香川」と順位のような番号が付いた 2026-12-28 持ち主）
                //   順番のない券種は1行に横並び（前は「・」が大きな黒丸に見えた）
                ans = q.rp === 'rl' ? (rt || String(ans)) : (head ? `${head}\n` : '') + (b && !b.ordered ? items.join('　') : items.map((t, k) => `${k + 1}${App.RankUnit(q)}  ${t}`).join('\n'));
                sortLines = true;
            } else if (typeof ans === 'string' && ans.startsWith('data:image')) {
                isImage = true;
            }
            // 答えていない人は、目立たない灰色の「未解答」（前は大きな「– – –」が目立っていた）
            const noAns = !isImage && (ans === null || ans === undefined || ans === "");

            const card = document.createElement('div');
            card.style.cssText = `position:relative; min-width:0; min-height:0; transform-style:preserve-3d;
                transition:transform 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275);`;

            const face = 'position:absolute; inset:0; backface-visibility:hidden; -webkit-backface-visibility:hidden; border-radius:1.2cqh; display:flex; flex-direction:column; overflow:hidden;';
            const front = document.createElement('div');
            front.className = 'th-card-front';
            front.style.cssText = face + 'align-items:center; justify-content:center;';
            front.innerHTML = `<div style="font-size:${Math.min(5, cardH * 0.18)}cqh; font-weight:900;"></div>`;
            front.firstChild.textContent = p.name || '---';

            const back = document.createElement('div');
            back.style.cssText = face + 'transform:rotateY(180deg); background:#fff; border:0.4cqh solid var(--th-accent, var(--color-primary, #c9a24a));';
            const nameBar = document.createElement('div');
            nameBar.style.cssText = `flex:0 0 auto; background:var(--th-accent, var(--color-primary, #c9a24a)); color:var(--th-on-accent, #000); font-weight:900;
                font-size:${Math.min(5, cardH * 0.16)}cqh; padding:0.6cqh 1.2cqh; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; text-align:center;`; // 誰の解答か会場から見えるよう大きく
            nameBar.textContent = p.name || '---';
            const body = document.createElement('div');
            body.style.cssText = 'flex:1; min-height:0; overflow:hidden; display:flex; align-items:center; justify-content:center; padding:1cqh; box-sizing:border-box;';
            if (isImage) {
                const img = document.createElement('img');
                img.src = ans;
                img.style.cssText = 'max-width:100%; max-height:100%; object-fit:contain; display:block;';
                body.appendChild(img);
            } else if (noAns) {
                body.innerHTML = `<div style="font-size:${Math.min(4, cardH * 0.14)}cqh; font-weight:500; color:#9ca3af;">未解答</div>`;
            } else {
                const txt = String(ans);
                // 長い解答ほど小さく（カードの高さ基準）— 下で実際の大きさに合わせて直す（fitAnswerText）
                const base = cardH * 0.4;
                const size = txt.length > 12 ? base * 0.45 : txt.length > 6 ? base * 0.65 : base;
                // 横幅にも収める（人数が少ないとカードが縦長になり、はみ出していた）
                const sizeW = (88 / cols) / Math.max(1, Math.min(txt.length, 6));
                body.innerHTML = `<div style="font-size:min(${size}cqh, ${sizeW.toFixed(2)}cqw); font-weight:900; color:#111; text-align:center; line-height:1.15;"></div>`;
                body.firstChild.className = 'ph';
                body.firstChild.textContent = txt;
                if (sortLines) { body.firstChild.dataset.lines = body.firstChild.dataset.same = '1'; body.firstChild.style.textAlign = 'left'; } // same … 並んだ札の字を同じ大きさに（fitAnswerText）
                if (choiceLines) body.firstChild.dataset.lines = '1';
            }
            back.append(nameBar, body);
            back._textEl = body.firstChild && !isImage && !noAns ? body.firstChild : null;
            if (p._key) this._answerWallBacks[p._key] = back;
            this.paintAnswerCard(back, p);
            card.append(front, back);
            grid.appendChild(card);

            if (p._key) this._answerCards[p._key] = card;
            // 1枚ずつめくる（「1人ずつ」の時は司会者がめくる）
            if (!oneByOne) setTimeout(() => { card.style.transform = 'rotateY(180deg)'; if (i < 6) this.sceneSfx('seFlip'); }, 800 + (i * 150));
        });
        container.appendChild(grid);
        requestAnimationFrame(() => { try { this.fitAnswerText(grid); } catch (e) { /* noop */ } });
        // 裏で描いた時（司会者とモニターを切り替える端末）は大きさが0で測れないので、見えて大きさが決まった時にも測り直す
        if (window.ResizeObserver) {
            let lastW = 0;
            const ro = new ResizeObserver(() => {
                if (!grid.isConnected) { ro.disconnect(); return; }
                const wNow = grid.clientWidth;
                if (wNow && wNow !== lastW) { lastW = wNow; try { this.fitAnswerText(grid); } catch (e) { /* noop */ } }
            });
            ro.observe(grid);
        }
        if (oneByOne) this.flipOpened((this._st || {}).openedAns);
    },
    // 解答のカードの文字を、カードに収まる大きさに（F14）
    //   まず1行で収める。1行だと小さくなりすぎる長い答えだけ折り返す（前は「ふじさ／ん」と途中で折れ、はみ出していた）
    fitAnswerText: function (grid) {
        const stage = document.getElementById('viewer-content');
        const unit = stage && stage.clientHeight ? stage.clientHeight / 100 : 0; // 1cqh の px
        if (!unit) return;
        // 前は札ごとに文字を少しずつ小さくしては測り直していて（1枚で最大60回）、正解の発表の時にモニターが止まっていた。
        //   いまは全部の札を同じ基準の大きさで1回だけ測り、幅に合わせて大きさを計算する（1行の答えは文字の幅が大きさに比例する）
        const REF = 100;
        const cards = [];
        Object.values(this._answerWallBacks || {}).forEach(back => {
            const el = back._textEl;
            const box = el && el.parentElement;
            if (!el || !box || !grid.contains(box)) return;
            cards.push({ el, box, lines: !!el.dataset.lines });
        });
        // 書く: 基準の大きさ
        cards.forEach(c => {
            const st = c.el.style;
            st.wordBreak = ''; st.overflowWrap = ''; st.width = ''; // 折り方は .ph（言葉の途中で折らない）
            if (!c.lines && c.el.children.length) c.el.textContent = c.el.textContent; // 前に入れた折ってよい印を外して、1行で測る
            st.whiteSpace = c.lines ? 'pre' : 'nowrap';
            st.fontSize = REF + 'px';
        });
        // 読む: 1回の配置でまとめて
        cards.forEach(c => {
            c.W = c.box.clientWidth * 0.92; c.H = c.box.clientHeight * 0.9;
            c.sw = c.el.scrollWidth; c.sh = c.el.scrollHeight;
        });
        const wrapLater = [];
        cards.forEach(c => {
            if (!c.W || !c.H || !c.sw || !c.sh) { c.px = 0; return; }
            if (c.lines) {
                // 1行に1つの答え（並べ替え・順位予想・選択肢の文字）は、行の途中で折らずに全部が収まるまで小さく
                c.px = Math.max(6, Math.min(c.H * 0.4, REF * c.W / c.sw, REF * c.H / c.sh) * 0.98);
                // ただし長い行が1つあると全部が豆粒になる（「イタリア館（ファルネーゼのアトラス）」が6px 2026-12-26 小さなモニター）→ 折り返した方が大きい時だけ折る
                //   縦長のカードでは高さだけで見ると、横いっぱいの字でも「小さい」になり折っていた（競馬の「単勝 ×6.4 3点」2027-01-02）→ 幅とくらべて小さい方で見る
                if (c.px < Math.min(c.H, c.W) * 0.1) { c.one = c.px; c.px = 0; wrapLater.push(c); }
                return;
            }
            const px = Math.min(c.H * 0.75, REF * c.W / c.sw * 0.98);
            // 短い答え・数字は1行のまま（縦長の札で「37／76」「エジ／プト」と割れていた 2026-12-26）
            if (px >= c.H * 0.14 || /^[\d.,\-+−\s]+$/.test(c.el.textContent)) { c.px = px; return; }
            c.one = px;
            wrapLater.push(c); // 1行だと小さくなりすぎる長い答えだけ折り返す
        });
        // 長い答え: 折り返して、高さに収まる大きさを半分ずつ探す（数回で決まる）
        wrapLater.forEach(c => {
            const st = c.el.style;
            st.whiteSpace = c.lines ? 'pre-wrap' : 'normal'; st.width = c.W + 'px';
            // 並べ替えの「1 東京オリンピック…」は、折り返した続きを番号の右にそろえる（ぶら下げ）
            if (c.lines && st.textAlign === 'left' && !c.el.children.length) {
                const ls = c.el.textContent.split('\n');
                c.el.textContent = '';
                ls.forEach(t => { const r = document.createElement('div'); r.style.cssText = 'padding-left:1.25em; text-indent:-1.25em;'; window.App.Phrase.put(r, t); c.el.appendChild(r); });
            } else if (!c.el.children.length) window.App.Phrase.put(c.el, c.el.textContent);
            const fits = (px) => { st.fontSize = px + 'px'; return c.el.scrollHeight <= c.H && c.el.scrollWidth <= c.W + 1; };
            const most = (wrap) => {
                let lo = 6, hi = c.H * (c.lines ? 0.3 : 0.45);
                st.overflowWrap = wrap;
                if (fits(hi)) return hi;
                for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
                return lo;
            };
            // 言葉の途中で折らずに入る大きさ。とても長い言葉で字が半分より小さくなる時だけ、途中で折る
            let lo = most('anywhere');
            const whole = most('normal');
            if (whole >= lo * 0.5) lo = whole; else st.overflowWrap = 'anywhere';
            // 折っても大きくならない時は1行のまま
            if (c.one && lo < c.one * 1.3) { st.whiteSpace = c.lines ? 'pre' : 'nowrap'; st.width = ''; lo = Math.max(6, c.one); }
            c.px = lo;
        });
        // 競馬・並べ替えなど行で見せる答え: 札ごとの字の数で大きさが決まり、3連単だけ小さかった → 並んだ札は、いちばん小さい札の大きさにそろえる（2027-01-02 持ち主「全部はい」）
        const same = cards.filter(c => c.px && c.el.dataset.same), low = Math.min(...same.map(c => c.px));
        same.forEach(c => {
            c.px = low;
            if (c.one && low <= c.one) { c.el.style.whiteSpace = 'pre'; c.el.style.width = ''; } // 小さくして1行に入るようになった札は、折らない
        });
        cards.forEach(c => { if (c.px) c.el.style.fontSize = (c.px / unit).toFixed(2) + 'cqh'; }); // 画面の大きさが変わっても同じ割合
    },
    // 司会者がめくった札だけ表に
    flipOpened: function (opened) {
        const cards = this._answerCards || {};
        let n = 0;
        Object.keys(opened || {}).forEach(k => { if (opened[k] && cards[k] && cards[k].style.transform !== 'rotateY(180deg)') { cards[k].style.transform = 'rotateY(180deg)'; n++; } });
        if (n) this.sceneSfx('seFlip'); // めくる音（D12）
    },

    // 正解と判定されたカードだけ背景を赤に（不正解・未判定は白のまま）
    paintAnswerCard: function (back, p) {
        // 自動で判定した正解は、正解の発表まで色を付けない（解答オープンで答えが先に分かっていた 2026-12-20 17時）
        const revealed = !!this._wallRevealed && back.isConnected !== false;
        const isCorrect = !!p && (revealed || !p.autoJudged) && (p.lastResult === 'win' || p.pendingResult === 'win');
        back.style.background = isCorrect ? 'var(--th-good, #e11d2e)' : '#fff';
        if (back._textEl) back._textEl.style.color = isCorrect ? 'var(--th-good-text, #fff)' : '#111';
        // 正解の発表のあと: 外れたカードは暗く、正解のカードの名前に獲得点
        // 暗くするのは裏面だけ（カードごと薄くすると立体の向きが崩れ、表の名前が裏返しに見えた）
        back.classList.toggle('th-wall-dim', revealed && !isCorrect);
        const bar = back.firstChild;
        if (bar) {
            let g = bar.querySelector('.th-wall-gain');
            const show = revealed && isCorrect && p && p.lastGain && this._wallRevealed.gains;
            if (show && !g) { g = document.createElement('b'); g.className = 'th-wall-gain'; bar.appendChild(g); }
            if (show) g.textContent = window.App.Reveal.signed(p.lastGain);
            else if (g) g.remove();
        }
    },
    // 一斉で解答のカードを出したあとの正解 — カードはそのまま、上に正解の帯（正解のカードは光り、ほかは暗く）
    revealOnWall: function (mainText, q, st, prevSt) {
        const R = window.App.Reveal;
        if (!R || (this.config || {}).mode !== 'normal') return false;
        const kind = R.kindOf(q.type);
        if (!['text', 'choice'].includes(kind) || q.mode === 'dobon' || q.mode === 'multi' || q.multi) return false;
        // 択一は問題の画面（問題文と選択肢）に戻して正解の選択肢を光らせる（「正解 B」の帯だけでは何がBか分からない 2026-12-28 持ち主）
        if (q.type === 'choice') return false;
        if ((this.config || {}).nearPin || this.readAloud(q) || (window.App.VarietyFrame && window.App.VarietyFrame.applies(q))) return false;
        const grid = mainText.querySelector(':scope > .th-wall');
        const fromWall = this._wallRevealed ? this._wallRevealed.q === st.qIndex
            : prevSt && ['reveal_player', 'result'].includes(prevSt.step) && String(prevSt.qIndex) === String(st.qIndex) && !prevSt.resultShowWinners;
        if (!grid || grid.dataset.q !== String(st.qIndex) || !fromWall) return false;
        const conf = this.config || {};
        const d = q.design || {};
        this._wallRevealed = { q: st.qIndex, gains: R.winnerShow(conf, d) !== 'off' };
        mainText.querySelectorAll(':scope > .th-wall-band').forEach(e => e.remove());
        // 正解の文字（択一は記号と選択肢）
        let ans = this.getAnswerString(q);
        if (kind === 'choice' && !App.NoChoiceTag(q, conf)) {
            const idxs = Array.isArray(q.correct) ? q.correct.map(Number) : [parseInt(q.correctIndex !== undefined ? q.correctIndex : q.correct)];
            ans = idxs.map(i => `${App.ChoiceLabel(i, App.PrefixOf(q))} ${String((q.c || [])[i] ?? '')}`.trim()).join(' / ');
        }
        const band = document.createElement('div');
        band.className = 'th-wall-band' + (R.stillKey(st) ? ' rv-still' : '');
        R.setVars(band, R.colors(d));
        band.innerHTML = `<div class="th-wall-head"><b class="th-wall-label">正解</b><span class="th-wall-ans"></span></div>${R.extrasHtml(q, st, d, conf)}`;
        band.querySelector('.th-wall-ans').textContent = ans;
        mainText.insertBefore(band, grid);
        grid.style.height = '';
        grid.style.flex = '1 1 0';
        grid.style.minHeight = '0';
        mainText.style.flexDirection = 'column';
        mainText.style.justifyContent = 'flex-start';
        R.live(mainText, q, st, d, conf, band);
        Object.values(this._answerCards || {}).forEach(c => { if (c.isConnected) c.style.transform = 'rotateY(180deg)'; }); // 1人ずつめくる時も、正解で全部開く
        this.updateAnswerWall(this._players);
        requestAnimationFrame(() => { try { this.fitAnswerText(grid); } catch (e) { /* noop */ } });
        return true;
    },

    // 解答オープン中に出題者が判定したら、その場でカードの色を変える
    updateAnswerWall: function (players) {
        const backs = this._answerWallBacks;
        if (!backs) return;
        Object.keys(backs).forEach(key => {
            if (!backs[key].isConnected) return;
            this.paintAnswerCard(backs[key], (players || {})[key]);
        });
    },

    renderDistribution: function (container, players, q) {
        const counts = Array(q.c ? q.c.length : 4).fill(0);
        players.forEach(p => {
            if (p.lastAnswer !== null && p.lastAnswer !== undefined) {
                const idx = parseInt(p.lastAnswer);
                if (idx >= 0 && idx < counts.length) counts[idx]++;
            }
        });

        const distContainer = document.createElement('div');
        distContainer.className = 'viewer-dist-container';

        const max = Math.max(...counts, 1);

        counts.forEach((count, i) => {
            const wrapper = document.createElement('div');
            wrapper.className = 'dist-bar-wrapper';

            const bar = document.createElement('div');
            bar.className = 'dist-bar';
            bar.setAttribute('data-count', count);

            const label = document.createElement('div');
            label.className = 'dist-label';
            label.textContent = App.ChoiceLabel(i, App.PrefixOf(q));

            wrapper.appendChild(bar);
            wrapper.appendChild(label);
            distContainer.appendChild(wrapper);

            setTimeout(() => {
                bar.style.height = (count / max * 100) + '%';
            }, 100);
        });
        container.appendChild(distContainer);
    },

    // 一問一答の「読み上げ」（ルールの答え方）— 問題文の代わりに出す得点の一覧
    renderWbWinners: function (container, list) {
        if (!container) return;
        let box = container.querySelector(':scope > .vw-wb-winners');
        const arr = Array.isArray(list) ? list : (list ? Object.values(list) : []);
        if (!arr.length) { if (box) box.remove(); return; }
        if (!box) {
            box = document.createElement('div');
            box.className = 'vw-wb-winners';
            container.appendChild(box);
        }
        const esc = (t) => String(t || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
        box.innerHTML = arr.map((w, i) => `<div class="vw-wb-row"><span class="vw-wb-rank">${i + 1}抜け</span><b>${esc(w.name)}</b>${w.gain ? `<span class="vw-wb-gain">+${w.gain}</span>` : ''}</div>`).join('');
    },

    // サドンデスに入る時の画面に、残っている人の名前を（多い時は入る分だけ）
    sdNames: function (box, names, d) {
        const l = names || [], el = document.createElement('div');
        el.className = 'vw-sd-names tv-ink'; // 番組のテーマでは地の上の字の色（theme_tv.css）
        el.style.color = d.bridgeTextColor || '#fff';
        l.slice(0, 8).forEach(n => { const s = document.createElement('span'); s.textContent = n; el.appendChild(s); });
        if (l.length > 8) el.insertAdjacentHTML('beforeend', `<span>ほか${l.length - 8}人</span>`);
        box.appendChild(el);
    },

    readAloud: function (q) {
        const RE = window.App.RuleEngine;
        return !!(RE && RE.readAloud && q && RE.readAloud(this.config || {}, { qType: q.type }));
    },
    // players を渡すと（作成画面のプレビュー）その人たちで描く。写真がある問題は得点の上に写真
    // 得点を前の値から数え上げる（H5）
    countUp: function (el, from, to, ms) {
        if (!el || from === to || typeof from !== 'number' || typeof to !== 'number') return;
        const t0 = performance.now(), dur = ms || 900;
        const step = (now) => {
            if (!el.isConnected) return;
            const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
            el.firstChild.nodeValue = String(Math.round(from + (to - from) * e));
            if (k < 1) requestAnimationFrame(step);
        };
        el.firstChild.nodeValue = String(from);
        requestAnimationFrame(step);
    },
    // 並びが変わった行を、前の場所から今の場所へ動かす（順位の追い抜き — H5）
    //   before: { key: top(px) } を描く前に取って、描いた後に渡す
    flipRows: function (box, sel, before) {
        if (!box || !before) return;
        box.querySelectorAll(sel).forEach(el => {
            const k = el.dataset.k, was = before[k];
            if (was === undefined) return;
            const dy = was - el.offsetTop;
            if (Math.abs(dy) < 2) return;
            el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], { duration: 700, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' });
            if (dy > 0) { el.classList.add('vw-overtake'); setTimeout(() => el.classList.remove('vw-overtake'), 1400); }
        });
    },
    tops: function (box, sel) {
        const o = {};
        if (box) box.querySelectorAll(sel).forEach(el => { if (el.dataset.k) o[el.dataset.k] = el.offsetTop; });
        return o;
    },

    renderScoreBoard: function (mainText, st, players, image) {
        this._scoreBoardSt = players ? null : st;
        mainText.style.flexDirection = 'column';
        mainText.style.justifyContent = 'center';
        mainText.style.alignItems = 'stretch';
        const q = this.questions && this.questions[st.qIndex];
        const img = image !== undefined ? image : (q && q.image);
        mainText.innerHTML = `<div class="sb-wrap">${img ? `<img class="sb-photo" src="${img}" alt="">` : ''}<div class="sb-head">${st && st.sd && !players ? st.sd.t : '得点'}</div><div class="sb-grid"></div></div>`;
        this._sbPrev = this._sbPrev || {};
        this.updateScoreBoard(mainText.querySelector('.sb-grid'), st, players);
    },
    updateScoreBoard: function (gridEl, stArg, playersArg) {
        const st = stArg || this._scoreBoardSt;
        const grid = gridEl || document.querySelector('#viewer-main-text .sb-grid');
        if (!st || !grid) return;
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        // 並びは点の順。並べ直すのは正解を出した時だけ（出題中に場所が動かないように 2026-12-23 持ち主）
        let list = Object.entries(playersArg || this._players || {}).filter(([, p]) => p && p.name && !p.sit); // サドンデスは残っている人だけ
        const RE = window.App.RuleEngine;
        const byScore = () => (RE && RE.comparator ? list.slice().sort((a, b) => RE.comparator(this.config || {}, 'periodScore')(a[1], b[1])) : list.slice().sort((a, b) => (b[1].periodScore || 0) - (a[1].periodScore || 0))).map(([id]) => id);
        if (!this._sbOrder || ['reveal_correct', 'answer'].includes(st.step)) this._sbOrder = byScore();
        const at = {}; this._sbOrder.forEach((id, i) => { at[id] = i; });
        list = list.map((e, i) => ({ e, i })).sort((a, b) => (at[a.e[0]] ?? 1e6 + a.i) - (at[b.e[0]] ?? 1e6 + b.i)).map(x => x.e);
        const n = list.length;
        const cols = n <= 4 ? Math.max(n, 1) : n <= 6 ? 3 : n <= 8 ? 4 : n <= 12 ? 4 : n <= 20 ? 5 : 6;
        grid.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
        grid.style.fontSize = `${Math.max(3, Math.min(10, 40 / Math.ceil(Math.max(n, 1) / cols)))}cqh`;
        const answering = st.currentAnswerer || null;
        const counts = [];
        grid.innerHTML = list.map(([id, p]) => {
            const score = p.periodScore || 0;
            const changed = this._sbPrev[id] !== undefined && this._sbPrev[id] !== score;
            const up = changed && score > this._sbPrev[id];
            if (changed) counts.push([id, this._sbPrev[id], score]);
            this._sbPrev[id] = score;
            const cls = [id === answering ? 'sb-now' : '', p.isAlive === false ? 'sb-out' : '', changed ? (up ? 'sb-up' : 'sb-down') : ''].join(' ');
            return `<div class="sb-card ${cls}" data-k="${esc(id)}"><div class="sb-name" style="--len:${window.App.BridgeView.wide(p.name, 1)}">${esc(p.name)}</div><div class="sb-score">${score}</div></div>`;
        }).join('') || '<div class="sb-empty">参加者を待っています</div>';
        counts.forEach(([id, a, b]) => { const c = grid.querySelector(`.sb-card[data-k="${CSS.escape(id)}"] .sb-score`); this.countUp(c, a, b); });
    },

    renderRanking: function (container, isFinal, st) {
        this._rankOn = null;
        window.db.ref(`rooms/${this.roomId}/players`).once('value', snap => this.paintRanking(container, isFinal, st, snap.val()));
    },
    // 途中経過・最終結果を出している間に点が変わったら、その場で描き直す（2027-01-02 前は司会者が点を直しても、モニターは前の順位のままだった）
    liveRanking: function () {
        const r = this._rankOn;
        if (r && r.st === this._st && r.container.querySelector('.th-rank')) this.paintRanking(r.container, r.isFinal, r.st, this._lobbyPlayers, true);
    },
    // live … 出したまま描き直す時。前と同じなら何もせず、変わっても出る動きは付けない
    paintRanking: function (container, isFinal, st, players, live) {
        // 並び・順位・伏せる人は、司会者・解答者と同じ1か所から（rule_engine.js standings）
        const RE = window.App.RuleEngine;
        const conf = this.config || {};
        const showTime = conf.tieBreak === 'time' || conf.gameType === 'timerace'; // タイムレースは合計時間も出す
        // 「得点の画面」（ルール › 正解者の発表）: この問題で入った点を添える
        const gainOf = {};
        if (!isFinal && st && Array.isArray(st.rankGains)) st.rankGains.forEach(x => { if (x && x.k) gainOf[x.k] = x.g; });
        const alive = RE.standings(players, conf, isFinal && st ? st.finalFrom : 0).rows.filter(r => !r.out).map(({ id, p, rank, hide }) => ({
            name: p.name,
            gain: gainOf[id] || 0,
            score: p.periodScore || 0,
            time: showTime && p.periodCorrectTime !== undefined ? p.periodCorrectTime : null,
            sd: conf.tieBreak === 'sudden' && !!p.sdWin,
            rank, hide
        }));
        const sig = JSON.stringify(alive);
        if (live && sig === this._rankSig) return;
        this._rankSig = sig;
        this._rankOn = { container, isFinal, st };

        // 色・書体はテーマの値（style_viewer.css .th-rank）
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const wide = (t) => window.App.BridgeView.wide(t, 1); // 名前の長さ（全角の字で何文字ぶんか）
        let rows = '';
        // 最終結果で、いま発表した順位（伏せている人のすぐ下。3位 → 2位 → 1位 の順に開く。同じ順位の人はまとめて）
        const first = alive.find(p => !p.hide), openRank = !live && isFinal && st && st.finalFrom && first && first.rank <= RE.FINAL_TOP ? first.rank : 0;
        const prevRank = this._rankPrev || {}, prevScore = this._rankPrevScore || {};
        // 途中経過は下の順位から出して、1位は少し間をおいて（9人以上は下をまとめて、上位3人を1人ずつ 2026-12-23 持ち主）
        const shown = Math.min(alive.length, 10);
        const delayOf = (i) => {
            if (isFinal) return 0.2 + i * 0.12;
            if (shown <= 8) return 0.2 + (shown - 1 - i) * 0.25 + (i === 0 ? 0.6 : 0);
            return i >= 3 ? 0.2 : 0.9 + (2 - i) * 0.6 + (i === 0 ? 0.5 : 0);
        };
        const cnt = Math.min(alive.length, 10);
        alive.slice(0, 10).forEach((p, i) => {
            if (p.hide) {
                rows += `<div class="th-rank-row th-rank-hidden"><div class="th-rank-no">${p.rank}</div><div class="th-rank-name">？？？</div><div class="th-rank-score">—</div></div>`;
                return;
            }
            const justOpened = p.rank === openRank;
            // 前の途中経過より上がった人は「↑」と、前の場所からせり上がる（H5）
            const was = prevRank[p.name];
            const upN = !live && !isFinal && was !== undefined && was > i ? was - i : 0;
            rows += `<div class="th-rank-row${p.rank <= 3 ? ` th-rank-top th-rank-${p.rank}` : ''}${justOpened ? ' th-rank-open' : ''}${upN ? ' th-rank-up' : ''}" data-k="${esc(p.name)}" style="animation-delay:${justOpened ? '0.1' : delayOf(i).toFixed(2)}s">
                    <div class="th-rank-no">${p.rank}${upN ? `<i class="th-rank-arrow">↑${upN}</i>` : ''}</div>
                    <div class="th-rank-name${wide(p.name) > 8 ? ' is-long' : ''}" style="--len:${wide(p.name)};${p.gain ? ' --g:1;' : ''}${p.sd ? ' --s:1;' : ''}"><span class="th-rank-nm">${esc(p.name)}</span>${p.sd ? `<small class="th-rank-sd">${window.App.RuleEngine.SUDDEN}</small>` : ''}${p.gain ? `<b class="th-rank-gain">${p.gain > 0 ? '+' : ''}${p.gain}</b>` : ''}</div>
                    <div class="th-rank-score">${p.score}<span>${conf.gameType === 'timerace' ? '問正解' : '点'}</span>${p.time !== null ? `<small>${(p.time / 1000).toFixed(2)}秒</small>` : ''}</div>
                </div>`;
        });
        // 7人以上は行を詰める（10人で見出しと下の行が画面から切れていた）
        // 途中経過も最終結果も同じ並び: 6人からは2列で、左を上から下へ、次に右（theme_tv.css）。伏せた行も同じ場所に置くので、開いても動かない
        container.innerHTML = `<div class="th-rank${live ? ' is-still' : ''}${cnt > 6 ? ' th-rank-many' : ''}${cnt > 5 ? ' th-rank-2col' : ''}" style="--half:${Math.ceil(cnt / 2)};">
                <div class="th-rank-title">${isFinal ? '最終結果' : esc((st && st.rankLabel) || '途中経過')}</div>
                <div class="th-rank-list">${rows || '<div class="th-rank-empty">参加者がいません</div>'}</div>
            </div>`;
        // 点を前の途中経過の値から数え上げる
        if (!live && !isFinal) {
            container.querySelectorAll('.th-rank-row[data-k]').forEach(el => {
                const k = el.dataset.k, cur = alive.find(a => a.name === k);
                const from = cur && cur.gain ? cur.score - cur.gain : prevScore[k];
                const wait = (parseFloat(el.style.animationDelay) || 0) * 1000 + 400; // 行が出てから数える
                if (cur && cur.gain) { const sc = el.querySelector('.th-rank-score'); if (sc && sc.firstChild) sc.firstChild.nodeValue = String(from); }
                if (cur && from !== undefined && from !== cur.score) setTimeout(() => this.countUp(el.querySelector('.th-rank-score'), from, cur.score, 1000), wait);
            });
        }
        this._rankPrev = {}; this._rankPrevScore = {};
        alive.forEach((p, i) => { this._rankPrev[p.name] = i; this._rankPrevScore[p.name] = p.score; });
    },

    renderElimination: function (container, data) {
        if (!data) return;
        const { droppedOut = [], survivors = [], mode = 'none', count = 0 } = data;

        const title = (mode === 'dropout' || mode === 'below') ? "ELIMINATION" : "SURVIVORS";
        const subTitle = ({
            dropout: `成績下位 ${count} 名が脱落`,
            survive: `成績上位 ${count} 名が通過`,
            survive_pct: `成績上位 ${count}% が通過`,
            below: `${count} 点未満が脱落`,
        })[mode] || '';
        const fmtTime = (ms) => (ms === null || ms === undefined) ? '' : ` / ${(ms / 1000).toFixed(2)}秒`;

        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const all = [...survivors, ...droppedOut];
        const cards = all.map((p, i) => {
            const isOut = droppedOut.some(d => d.name === p.name);
            return `<div class="th-elim-card ${isOut ? 'out' : 'pass'}" style="animation-delay:${(0.2 + i * 0.08).toFixed(2)}s">
                    <div class="th-elim-tag">${isOut ? '脱落' : '通過'}</div>
                    <div class="th-elim-name" style="--len:${window.App.BridgeView.wide(p.name, 1)}">${esc(p.name)}</div>
                    <div class="th-elim-score">${p.score}点${fmtTime(p.time)}</div>
                </div>`;
        }).join('');
        // 色・書体はテーマの値（style_viewer.css .th-elim）
        const ec = all.length <= 3 ? all.length : all.length <= 4 ? 2 : all.length <= 9 ? 3 : all.length <= 16 ? 4 : 5;
        container.innerHTML = `<div class="th-elim" style="--c:${ec || 1}; --r:${Math.ceil(all.length / (ec || 1))};">
                <div class="th-elim-title">${title === 'ELIMINATION' ? '脱落者発表' : '通過者発表'}</div>
                <div class="th-elim-sub">${subTitle}</div>
                <div class="th-elim-grid">${cards}</div>
            </div>`;
    },

    renderQuestionLayout: function (container, contentBox, q, st = {}, revealedMulti = {}) {
        // デザインの「配置 › 自由」で組んだ形（place.js）
        if (window.App.Place.draw(this, contentBox, q, st, revealedMulti)) { this.applyDefaultDesign(container, q.design || {}); return; }
        // バラエティ枠（variety_frame.js）— 択一で、デザインの画面型が「枠」の時
        if (window.App.VarietyFrame && window.App.VarietyFrame.applies(q)) {
            const phase = (st.step === 'reveal_correct' || st.step === 'answer') ? 'answer' : 'question';
            window.App.VarietyFrame.render(container, contentBox, q, st, phase);
            return;
        }
        if (container) container.classList.remove('vf-on');
        this._renderQuestionLayoutInner(container, contentBox, q, st, revealedMulti);
        if (window.App.VarietyFrame) window.App.VarietyFrame.injectImage(contentBox, q);
        if (window.App.ChoiceSkin) window.App.ChoiceSkin.applyToViewer(container, contentBox, q, st); // ボタンの形・テロップ・外枠
        if (window.App.ItemImage) window.App.ItemImage.injectViewer(contentBox, q); // 選択肢などの小枠の画像
        if (window.App.StageBoxes) window.App.StageBoxes.apply(contentBox, q, this.config || {}, st); // 箱の並び（択一の新しい配置）
        if (window.App.Roulette && window.App.Roulette.isGrid(q)) window.App.Roulette.fitWatch(contentBox.querySelector('.rlb-stage')); // ルーレットの盤の字
        // ダウト: 選ばれてセーフだった選択肢に印（前はモニターで区別されなかった）
        if (q && q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi) && Array.isArray(q.c) && st.step !== 'reveal_correct') {
            const takenList = Array.isArray(st.takenChoices) ? st.takenChoices.map(Number) : []; // 空の配列はデータベースに残らない
            const trapSet = new Set(Array.isArray(q.correct) ? q.correct.map(Number) : [Number(q.correct)]);
            // 前の描き直しで見た札（新しく引いた札だけめくる）
            const seenKey = String(st.qIndex);
            if (this._dtSeenKey !== seenKey) { this._dtSeenKey = seenKey; this._dtSeen = null; }
            const first = !this._dtSeen; // 開き直し・途中から見た時は動かさない
            const seen = this._dtSeen || new Set();
            let boom = false;
            contentBox.querySelectorAll('.choice-item').forEach((el, i) => {
                const taken = takenList.includes(i);
                if (!taken) return;
                const trap = trapSet.has(i);
                el.classList.add('dt-taken', trap ? 'dt-trap' : 'dt-safe');
                el.style.background = trap ? 'var(--th-bad, #dc2626)' : 'var(--th-good, #16a34a)';
                el.style.color = trap ? 'var(--th-bad-text, #fff)' : 'var(--th-good-text, #fff)';
                const tag = document.createElement('span');
                tag.className = 'dt-tag'; tag.textContent = trap ? 'ドボン' : 'セーフ';
                el.appendChild(tag);
                this._dtWho(el, st, i);
                if (!first && !seen.has(i)) { el.classList.add('dt-new'); if (trap) boom = true; }
                seen.add(i);
            });
            this._dtSeen = seen;
            if (boom) {
                const s = document.createElement('div');
                s.className = 'dt-boom'; s.innerHTML = '<b>ドボン</b>';
                container.appendChild(s);
                setTimeout(() => s.remove(), 1900);
                setTimeout(() => this.sceneSfx('seWrong'), 450);
            } else if (contentBox.querySelector('.dt-new')) this.sceneSfx('seFlip');
        }
    },

    _renderQuestionLayoutInner: function (container, contentBox, q, st = {}, revealedMulti = {}) {
        const d = q.design || {};
        const layout = q.layout || 'standard';
        const align = q.align || 'center';
        // revealedMulti passed as argument overrides st.revealedMulti if any
        // const revealedMulti = st.revealedMulti || {}; // Remove this line if using argument

        // Background
        this.applyDefaultDesign(container, d);

        let html = '';

        // Common Styles for Text
        const textColor = d.qTextColor || '#fff';
        const borderColor = d.qBorderColor || 'var(--color-primary)';
        // 問題文の「枠」自体の大きさ（文字サイズとは別設定）— 小は空文字
        // で、これまで通り中身に合わせた自動の高さのまま変えない。
        // 問題文の上下位置（枠を「中/大」にした時に効く）— 問題作成のデザインで設定
        const qSide = ['left', 'right'].includes(App.Design ? App.Design.normalizeLayout(layout) : layout);
        contentBox.classList.toggle('q-side', qSide); // 解説・正解の帯の置き方（style_viewer.css）
        const auto = App.StageQ(q.type, qSide); // 枠の大きさはいつも自動（host_core.js）
        const qVAlignMap = { middle: 'center', bottom: 'flex-end' }, qV = d.qVAlign ?? auto.v;
        const qVAlignStyle = qVAlignMap[qV] ? ` display:flex; flex-direction:column; justify-content:${qVAlignMap[qV]};` : '';
        const qBoxSizeStyle = (auto.h ? ` min-height:${auto.h};` : '') + qVAlignStyle;
        // 問題文を左右に置いた時の横幅
        const rowQW = auto.w;
        // 縦書き（問題作成のテキスト「向き」）
        const qWritingStyle = d.qWritingMode === 'vertical' ? ' writing-mode:vertical-rl; text-orientation:mixed;' : '';
        const rowQStyle = ` width:${rowQW}vw; height:80vh; margin:0 2vw; box-sizing:border-box;${qVAlignStyle}`;
        // 問題背景を「透明」にしても、.q-area のフロストガラス効果
        // (backdrop-filter:blur) 自体は色と無関係に効いたままなので、
        // 背景色が無くても後ろの映像がぼやけて box の輪郭が浮かび上がって
        // 見えてしまう。背景が完全に透明を選んだ時だけ、ぼかしも一緒に消す。
        const qBackdropStyle = (d.qBgColor === 'transparent') ? ' backdrop-filter:none; -webkit-backdrop-filter:none; box-shadow:none;' : '';
        // 文字色を透明にしても .q-area の text-shadow（黒い文字影）だけが
        // 残り、文字がうっすら透けて見えていた — 問題文入りの画像を背景に
        // 使うための「透明」なので、影も一緒に消して完全に見えなくする。
        const qTextShadowStyle = (textColor === 'transparent') ? ' text-shadow:none;' : '';

        // Free Input — only one box (q-area; the answer itself is on each
        // player's own device, not the shared monitor), so 問題文の位置
        // just anchors that single box to the chosen screen edge instead of
        // reordering it against a second element like the choice-based
        // branch below does.
        if (q.type === 'free_oral' || q.type === 'free_written') {
            const pos = App.Design ? App.Design.normalizeLayout(layout) : 'top';
            const isRow = (pos === 'left' || pos === 'right');
            contentBox.style.flexDirection = isRow ? 'row' : 'column';
            contentBox.style.justifyContent = { top: 'flex-start', bottom: 'flex-end', left: 'flex-start', right: 'flex-end', center: 'center' }[pos];
            contentBox.style.alignItems = 'center';

            // Reusing q-area for consistent look — ${q.q} sits directly
            // against the tags (no surrounding template indentation) since
            // .q-area now uses white-space:pre-wrap, which would otherwise
            // render that indentation as stray blank lines/leading spaces.
            // 枠の大きさも文字の大きさも決めていない時は、作る画面の最初の見た目と同じ「大きな枠の真ん中に大きく」
            //   （前は短い問題文が上に小さく出て、下が空いていた）
            const autoBig = !isRow && !d.qFontSize;
            // 写真のある問題は、枠を画面の高さいっぱい（題名がある時は題名の下いっぱい）— 写真は枠の残りいっぱい（style_common.css .qimg-slot）
            //   文字だけの問題の枠は今の大きさのまま（2026-12-30 持ち主「画面に対して画像が小さい」）
            const photoBox = !isRow && !!q.image;
            const qSizeStyle = isRow ? (q.title ? ` width:100%; height:70vh;${qVAlignStyle}` : rowQStyle)
                : photoBox ? ` width:${q.title ? '100%' : '96%'}; height:${q.title ? 78 : 86}cqh; box-sizing:border-box;`
                : autoBig ? ` width:${q.title ? '100%' : '96%'}; min-height:${q.title ? '50vh' : '60vh'}; display:flex; flex-direction:column; justify-content:center;`
                : ` width:${q.title ? '100%' : '96%'};${qBoxSizeStyle}`;
            const qFont = window.App.Themes.size(isRow ? {} : d, d.qFontSize || (autoBig ? (String(q.q || '').length > 40 ? '6.5vh' : '9vh') : '6vh'), String(q.q || '').length);
            if (autoBig || photoBox) contentBox.style.justifyContent = 'center';
            const qAreaHtml = `<div class="q-area" style="color:${textColor}; border-color:${borderColor}; background-color:${d.qBgColor || ''}; text-align:${align}; font-size:${qFont};${qSizeStyle}${qWritingStyle}${qBackdropStyle}${qTextShadowStyle}">${q.q}</div>`;
            if (q.title) {
                // タイトル（一問一答で「タイトルを追加」した時）— 問題文の上に出す
                const titleColor = (textColor === 'transparent') ? 'transparent' : (d.qTitleColor || '#ffd700');
                html += `<div style="width:${isRow ? `${rowQW}vw; margin:0 2vw` : '96%'}; display:flex; flex-direction:column; align-items:center;"><div class="q-title" style="width:100%; box-sizing:border-box; text-align:${d.qTitleAlign || 'center'}; font-size:${d.qTitleFontSize || '6vh'};${d.qTitleBorderColor ? ` border:4px solid ${d.qTitleBorderColor}; border-radius:12px; padding:1vh 2vw;` : ''}${d.qTitleBgColor ? ` background:${d.qTitleBgColor}; border-radius:12px; padding:1vh 2vw;` : ''} font-weight:900; color:${titleColor}; margin-bottom:1.5vh; letter-spacing:0.1em;${titleColor === 'transparent' ? ' text-shadow:none;' : ' text-shadow:0 2px 12px rgba(0,0,0,0.6);'}">${q.title}</div>${qAreaHtml}</div>`;
            } else {
                html += qAreaHtml;
            }

        } else {
            // 問題文の位置: top/bottom stack the q-area above/below the
            // choices; left/right place them side by side. The wrapper
            // always holds q-area then c-area in that DOM order — only its
            // flex-direction changes (row-reverse/column-reverse just flip
            // which side the first child lands on).
            let pos = App.Design ? App.Design.normalizeLayout(layout) : (layout === 'split' ? 'right' : 'top');
            if (pos === 'center') pos = 'top'; // 中央は一問一答だけ
            const isRow = (pos === 'left' || pos === 'right');
            const wrapDirection = { top: 'column', bottom: 'column-reverse', left: 'row', right: 'row-reverse' }[pos];

            contentBox.style.flexDirection = wrapDirection;
            // flex-start (not 'center', #viewer-main-text's own CSS default)
            // so 上側/下側/左側/右側 actually anchor the block toward that
            // edge — matching the Creator's preview (#creator-monitor-flexwrap
            // has no justify-content override, so it's flex-start there too).
            // 'center' here only reordered q-area/c-area while keeping the
            // pair vertically centered as a group, which never visibly moved
            // toward the chosen edge.
            contentBox.style.justifyContent = 'flex-start';
            contentBox.style.alignItems = 'center';

            // 写真のある時は、問題の枠が選択肢の残りの高さを全部使う（写真は枠の残りいっぱい — style_common.css .qimg-slot）
            //   選択肢が多い時も枠は画面の半分を残し、足りない分は選択肢の行が縮む
            const photoQ = !isRow && !!q.image;
            const qAreaStyle = isRow ? rowQStyle : ` width:96%;${pos === 'top' ? ' margin-top:3cqh;' : ''}${photoQ ? ' flex:1 1 0; min-height:50cqh; margin-bottom:2cqh; box-sizing:border-box;' : qBoxSizeStyle}`; // 上に置く時は上の端から少し離す（上の札をやめて枠が端にくっついた 2026-12-28 持ち主）
            // 文字の大きさを決めていない時、長い問題文は小さめに（選択肢の4つ目が下で切れていた）
            const qLen = String(q.q || '').replace(/<[^>]*>/g, '').length;
            const nC = Array.isArray(q.c) ? q.c.length : 0;
            const rlRows = window.App.Roulette && window.App.Roulette.isGrid(q) ? window.App.Roulette.grid(q).lines.reduce((n, l) => n + Math.max(...l.map(b => b.rows)), 0) : 0; // 行の多い盤は、問題文を小さくして盤に高さを回す
            const tv = !isRow && window.App.Themes ? (v, n) => window.App.Themes.size(d, v, n) : (v) => v; // 番組のセットのテーマは字を大きく（入らない時は growToFill・keepVisible が縮める）
            const cQFont = isRow ? '6vh' : rlRows > 7 ? '4.4vh' : qLen > 70 || (qLen > 40 && nC > 4) ? '4.4vh' : qLen > 40 ? '5.2vh' : '6vh';
            // ${q.q} sits directly against the tags — see the note above.
            html += `<div class="q-area" style="color:${textColor}; border-color:${borderColor}; background-color:${d.qBgColor || ''}; text-align:${align}; font-size:${rlRows > 7 ? cQFont : tv(d.qFontSize || cQFont, qLen)};${qAreaStyle}${qWritingStyle}${qBackdropStyle}${qTextShadowStyle}">${q.q}</div>`;

            const RL = window.App.Roulette;
            if (RL && RL.isGrid(q)) html += RL.stageHtml(q, isRow ? `width:${94 - rowQW}vw; height:80vh; flex:none;` : ''); // 予想のルーレットの盤（roulette.js）
            else if (q.c) {
                const rows = parseInt(d.gridRows) || 0;
                const cols = parseInt(d.gridCols) || 0;
                // 配置を決めていない時の列は host_core.js StageCols（作る画面の「縦×横」の数字と同じ決まり。選択肢の画像の並びは item_image.js）
                const autoN = rows > 0 && cols > 0 || q.ox ? 0 : App.StageCols(q, { noImg: true });
                const gridStyle = (rows > 0 && cols > 0) ? `display:grid; grid-template-columns: repeat(${cols}, 1fr); gap:2vh;`
                    : autoN > 1 ? `display:grid; grid-template-columns: repeat(${autoN}, minmax(0, 1fr)); gap:2vh;` : '';
                const cAreaStyle = isRow ? `width:${94 - rowQW}vw; height:80vh; margin:0; box-sizing:border-box;` : ''; // 高さは問題の枠とそろえる（決めないと行の高さが0になり、選択肢が消えていた）
                // 〇×形式: ○ を左半分、× を右半分に大きく
                const isOx = !!q.ox && q.type === 'choice';
                // 高さは残りに収める（前は min-height:45vh で、正解発表の✕のカードが下の帯や得点に重なった — テスター56）
                //   写真のある時は〇✕の札を低く（画面の高さの約4分の1）して、写真に高さを回す
                const oxAreaStyle = isOx ? `display:grid; grid-template-columns:1fr 1fr; grid-template-rows:minmax(0, 1fr); gap:3vh; ${isRow ? 'flex:none; height:50vh;' : photoQ ? 'flex:0 0 26cqh;' : 'flex:1 1 auto;'} min-height:0; width:${isRow ? `${94 - rowQW}vw` : '96%'};` : '';
                // 多答・ランキング: 残りの高さいっぱいにパネルを並べ、文字はパネルの
                // 高さの約8割の極太ゴシックで中央揃え（テロップ風）
                const isMultiQ = !!(q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking')));
                // 項目が多い時（配置が自動で11個以上）は、番号付きの詰めた一覧にして1画面に全部並べる
                //   1列15行を目安に列を増やす（60個までは15行、それ以上は20行 — 100個なら5列×20行）
                const denseN = q.c.length;
                const isDense = isMultiQ && !gridStyle && !isRow && denseN > 10;
                const denseRows = isDense ? (denseN <= 60 ? Math.min(15, Math.ceil(denseN / Math.ceil(denseN / 15))) : 20) : 0;
                const denseCols = isDense ? Math.ceil(denseN / denseRows) : 0;
                const multiAreaStyle = isDense
                    ? `display:grid; grid-template-columns:repeat(${denseCols}, minmax(0, 1fr)); grid-template-rows:repeat(${denseRows}, minmax(0, 1fr)); grid-auto-flow:column; gap:0.7vh 1.4vw; flex:1; min-height:0; margin-bottom:2vh; width:96%;`
                    : isMultiQ
                    ? `${gridStyle || 'display:flex; flex-direction:column;'} gap:1.5vh; flex:1; min-height:0; margin-bottom:2vh; ${cAreaStyle}${gridStyle ? ' grid-auto-rows:1fr;' : ''}`
                    : '';

                // 択一など: 問題文（写真付きなど）の下に残った高さに収める — 足りない時だけ行が縮む
                const fill = App.HasItemImg(q) && !isOx && !isMultiQ; // 画像のある選択肢は、残りの高さいっぱいに
                const cards = App.isDobonQ(q); // カードのドボンは、番号の下に字の札（style_viewer.css .c-cards）
                const fitStyle = `${isRow ? 'flex:none; min-height:0;' : photoQ ? 'flex:0 1 auto; min-height:0;' : 'flex:1 1 auto; min-height:0;'}${gridStyle ? (fill || cards || d.stage ? ' grid-auto-rows:minmax(0, 1fr);' : ' grid-auto-rows:minmax(0, max-content);') : ''}`;
                html += `<div class="c-area${isOx ? ' c-ox' : ''}${isOx || isMultiQ ? '' : ' c-fit'}${fill ? ' c-stretch' : ''}${cards ? ` c-cards${Math.ceil(q.c.length / App.StageCols(q)) > (isRow ? 6 : photoQ ? 2 : App.StageCols(q) > 5 ? 6 : 4) ? ' c-low' : ''}` : ''}" style="${isOx ? oxAreaStyle : isMultiQ ? multiAreaStyle : `${cards ? gridStyle.replace(' gap:2vh;', '') : gridStyle} ${cAreaStyle} ${fitStyle}`}">`;
                q.c.forEach((c, i) => {
                    if (isOx) {
                        html += `<div class="choice-item" style="justify-content:center; align-items:center; font-size:${photoQ ? '20cqh' : '30vh'}; font-weight:900; line-height:1; color:${i === 0 ? '#22c55e' : '#ef4444'}; ${d.cBgColor ? `background:${d.cBgColor};` : ''} ${d.cBorderColor ? `border:1px solid ${d.cBorderColor};` : ''} transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
                            <span class="choice-prefix" style="display:none;"></span><span class="ox-mark ${i === 0 ? 'ox-o' : 'ox-x'}">${c}</span>
                        </div>`;
                        return;
                    }
                    const isRevealed = revealedMulti[i];
                    const isAssoc = (q.type && q.type.startsWith('assoc'));
                    const isMultiType = (q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking') || isAssoc));
                    const isAnswerPhase = (st.step === 'reveal_correct' || st.step === 'answer' || (st.step === 'reveal_player' && !!st.ansDone)); // 正解の後の「正解者を表示」でも答えは出したまま（前は空に戻った 2026-12-23 朝）
                    const isMissed = isMultiType && !isAssoc && isAnswerPhase && !isRevealed;

                    // 正解パネルの緑は背景に負けないよう深めの色
                    // 開いたヒント（連想）は正解の緑ではなく青。最後に出す「残りの答え」は不正解の赤ではなく灰色
                    // 連想の開いたヒントは正解の緑にしない（ヒントは正解ではない — テーマの強調色 2026-12-25 朝）
                    let bgStyle = isRevealed ? `background:${isAssoc ? 'color-mix(in srgb, var(--th-accent, #f59e0b) 70%, #000)' : isMultiQ ? '#15803d' : '#2ecc71'};` : (d.cBgColor ? `background:${d.cBgColor};` : '');
                    if (isMissed) bgStyle = 'background:#475569;';
                    // 「残りを開く」で開いた答え（だれも言っていない）は正解の緑にしない
                    const isRest = isRevealed && !isAssoc && !!(st.multiRest && st.multiRest[i]);
                    if (isRest) bgStyle = 'background:#475569;';
                    // まだ開いていない多答の枠も見えるように（前はほとんど見えなかった）
                    if (isMultiQ && !isRevealed && !isMissed && (!d.cBgColor || d.cBgColor === 'transparent')) bgStyle = 'background:rgba(255,255,255,0.07);';

                    let bStyle = isRevealed ? 'border:3px solid #fff;' : (d.cBorderColor ? `border:1px solid ${d.cBorderColor};` : '');
                    if (isMissed) bStyle = 'border:3px solid #fff;';

                    let colorStyle = isRevealed ? 'color:#fff;' : `color:${d.cTextColor || '#ddd'};`;
                    if (isMissed) colorStyle = 'color:#fff;';
                    // 連想で開かなかったヒントは、正解を見せる時に灰色で（選択肢の色のピンクが不正解に見えた — テスター78）
                    if (isAssoc && isAnswerPhase && !isRevealed) { bgStyle = 'background:#3f3f46;'; colorStyle = 'color:#e5e7eb;'; }

                    let transformStyle = isRevealed ? (isAssoc ? 'transform: scale(1.01); z-index:10;' : 'transform: scale(1.05); z-index:10;') : ''; // 連想のヒントは横いっぱいなので、開いても画面の端からはみ出さない
                    if (isMissed) transformStyle = 'transform: scale(1.0); z-index:5; opacity:1;';

                    // 連想は正解を出す時に、まだ開いていないヒントも全部見せる（前は最後まで開かないままだった）
                    const isHidden = isMultiType && !isRevealed && !isMissed && !(isAssoc && isAnswerPhase);

                    const prefixLabel = q.type.startsWith('ranking') ? `${i + 1}位` : isAssoc ? `ヒント${i + 1}` : isMultiType ? `${i + 1}` : (q.type === 'choice' ? App.ChoiceLabel(i, App.PrefixOf(q)) : App.SortMark(q, i));
                    const byName = isRevealed && !isAssoc && st.multiBy && st.multiBy[i] ? String(st.multiBy[i]).replace(/</g, '&lt;') : '';

                    if (isDense) {
                        // 番号付きの詰めた一覧の1行: 「No.01 答え」（ランキングは「1位」）
                        const isRank = q.type.startsWith('ranking');
                        const no = isRank ? `${i + 1}位` : `No.${String(i + 1).padStart(denseN >= 100 ? 3 : 2, '0')}`;
                        const len = Math.max(String(c).length, 1);
                        const rowBg = isRest ? 'background:#475569;' : isRevealed ? 'background:#15803d;' : isMissed ? 'background:#b91c1c;' : 'background:rgba(255,255,255,0.06);';
                        html += `<div class="choice-item mq-dense" style="${rowBg} ${isRevealed || isMissed ? 'color:#fff;' : `color:${d.cTextColor || '#ddd'};`} position:relative; min-height:0; min-width:0; container-type:size; display:flex; align-items:center; justify-content:flex-start; gap:2.5cqw; padding:0 2cqw; border-radius:0.8vh; overflow:hidden; transition:background 0.3s;">
                            <span style="flex:none; padding:0 0.45em; border-radius:0.25em; background:${isRevealed ? '#fff' : '#dc2626'}; color:${isRevealed ? '#15803d' : '#fff'}; font-weight:900; font-size:min(48cqh, 9cqw); line-height:1.5;">${no}</span>
                            <span style="flex:1; min-width:0; text-align:left; font-weight:900; font-size:min(62cqh, ${Math.max(4, Math.floor(70 / len))}cqw); line-height:1.1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; ${isHidden ? 'visibility:hidden;' : ''}">${c}</span>
                        </div>`;
                        return;
                    }
                    if (isMultiQ) {
                        // パネル自身を大きさの基準（container-type:size）にして、文字を
                        // 高さの8割まで — 長い答えは横幅に収まるよう小さくする
                        const len = Math.max(String(c).length, 1);
                        const isRank = q.type.startsWith('ranking');
                        const textSize = `min(78cqh, ${Math.floor((isRank ? 80 : 92) / len)}cqw)`;
                        // 開いた時の拡大は控えめに（横幅いっぱいなので画面端にはみ出さないよう）
                        const multiTransform = isRevealed ? 'transform:scale(1.01); z-index:10;' : transformStyle;
                        html += `<div class="choice-item" style="${colorStyle} ${bgStyle} ${bStyle} ${multiTransform} position:relative; flex:1; min-height:0; container-type:size; padding:0 2%; justify-content:center; overflow:hidden; transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
                            <span class="choice-prefix" style="position:absolute; left:2cqw; top:50%; transform:translateY(-50%); font-size:min(40cqh, 5cqw); font-weight:900; color:${isRevealed || isMissed ? '#fff' : 'var(--th-accent, var(--color-primary, #c9a24a))'};">${prefixLabel}</span>
                            ${byName ? `<span style="position:absolute; right:2cqw; top:50%; transform:translateY(-50%); padding:0.2em 0.6em; border-radius:999px; background:rgba(0,0,0,0.35); color:#fff; font-weight:800; font-size:min(34cqh, 4cqw); white-space:nowrap;">${byName}</span>` : ''}
                            <span style="font-family:'M PLUS 1p','Hiragino Kaku Gothic ProN','Hiragino Sans',sans-serif; font-weight:900; font-size:${textSize}; line-height:1; text-align:center; white-space:nowrap; letter-spacing:0.02em; text-shadow:0 0.04em 0.08em rgba(0,0,0,0.35); ${isHidden ? 'visibility:hidden;' : ''}">${c}</span>
                        </div>`;
                        return;
                    }

                    // 順位予想のヒット＆ブロー「順番」は右の列に予想の記録が出るので、候補の字を狭まった分だけ小さく（2026-12-27）
                    const cFont = window.App.RankPick && window.App.RankPick.hbTurnOn(this.config || {}, q) ? `calc(${d.cFontSize || '6vh'} * 0.78)` : tv(d.cFontSize || '6vh');
                    if (cards) { // どの札も、番号は同じ形・同じ大きさ（前は字のある札だけ、番号に色が付いて目立った 2027-01-02）。色と大きさは .c-cards
                        const noCard = App.isNoCard(q, i);
                        html += `<div class="choice-item${noCard ? ' is-no' : ''}" style="${colorStyle} ${bgStyle} ${bStyle} font-size:${cFont}; transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);"><span class="choice-prefix"${d.cPrefixColor ? ` style="color:${d.cPrefixColor};"` : ''}>${prefixLabel}</span>${noCard ? '' : `<span class="c-card-t${[...String(c).replace(/<[^>]*>/g, '')].length <= 6 ? ' is-short' : ''}">${c}</span>`}</div>`;
                        return;
                    }
                    html += `<div class="choice-item" style="${colorStyle} ${bgStyle} ${bStyle} ${transformStyle} font-size:${cFont}; transition: all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);">
                        <span class="choice-prefix${q.type === 'choice' && !d.cPrefixColor && !q.ox ? ' cp-colored' : ''}" style="${q.type === 'choice' && !d.cPrefixColor && !q.ox ? `--cp:${window.App.ChoiceSkin.FOUR[i % 6]};` : ''} color:${isRevealed || isMissed ? '#fff' : isAssoc && isHidden ? 'rgba(255,255,255,0.32); text-shadow:none' : (q.type === 'choice' && d.cPrefixColor ? d.cPrefixColor : 'var(--th-accent, var(--color-primary, #c9a24a))')}; ${(isMultiType && !q.type.startsWith('ranking') && !isAssoc) || (q.type === 'choice' && App.NoChoiceTag(q, App.Viewer.config)) ? 'display:none;' : ''}${isAssoc ? ' font-size:0.7em; opacity:0.85;' : ''}">${prefixLabel}</span>
                        <span style="flex:1; text-align:${d.cAlign || 'left'}; ${isHidden ? 'visibility:hidden;' : ''}">${c}</span>
                    </div>`;
                });
                html += `</div>`;
            }
        }
        contentBox.innerHTML = html;
        // 問題文の最後の1〜2文字だけが次の行に落ちる時は、文字を少しずつ小さくして収める
        const qa = contentBox.querySelector('.q-area');
        // 文字の大きさを決めていない時は、下が空かないところまで文字を大きく（2026-12-19 通し試し「文字が小さく下が空く」）
        const grow = contentBox.id === 'viewer-main-text' && !d.qFontSize && !d.cFontSize && !App.HasItemImg(q) && q.type !== 'free_oral' && q.type !== 'free_written'
            && !q.ox && !(q.type && (q.type.startsWith('multi') || q.type.startsWith('ranking') || q.type.startsWith('assoc')));
        delete contentBox.dataset.grow;
        if (qa) requestAnimationFrame(() => { if (grow) this.growToFill(contentBox); this.fixOrphan(qa); });
        this.keepVisibleSoon(); // 進行の合図を通らない描き直し（あとから届いた設定など）でも必ず確かめる
        // 解答の人数の札などが少しあとで出て上が詰まるので、少し待ってもう一度合わせ直す
        if (qa && grow) setTimeout(() => { if (qa.isConnected) this.growToFill(contentBox); }, 700);
        // 書体が後から届いた時も測り直す（仮の書体で測った小さい字のまま残っていた）
        if (qa && grow && document.fonts) requestAnimationFrame(() => { if (document.fonts.status === 'loading') document.fonts.ready.then(() => { if (qa.isConnected) this.growToFill(contentBox); }); });
    },

    // 問題文と選択肢の文字を、はみ出さない範囲で最大1.6倍まで大きくする
    growToFill: function (box) {
        if (!box || !box.isConnected || !box.clientHeight || box.classList.contains('sb-on')) return;
        box.classList.add('kv-measure'); // 名前のスタンプは測る間だけ外す
        // 解説の帯も外して、問題を出している時と同じ大きさを元にする（解説と分け合うのは keepVisible）
        const strip = box.querySelector(':scope > .rv-strip:has(.rv-note)');
        if (strip) strip.style.display = 'none';
        box.classList.remove('rv-fit', 'rv-tight');
        // 出てくる動きの途中で測ると、まだずれている分まではみ出しに数えて、初めて出した問題だけ字が小さいまま残る。測る間だけ、動き終わった形にする
        const moving = box.getAnimations ? box.getAnimations({ subtree: true }).filter(a => a.animationName && a.playState === 'running' && a.currentTime !== null && Number.isFinite(a.effect.getComputedTiming().endTime)).map(a => [a, a.currentTime]) : [];
        moving.forEach(([a]) => { a.currentTime = a.effect.getComputedTiming().endTime; });
        try { this._growToFill(box); } finally { moving.forEach(([a, t]) => { a.currentTime = t; }); box.classList.remove('kv-measure'); if (strip) strip.style.display = ''; }
        try { this.keepVisible(); } catch (e) { console.warn('keep visible', e); } // 続けて確かめる（別々に動くと、順番しだいで大きさが変わった）
        // 画像があとから届いたら測り直す
        box.querySelectorAll('.q-area img, .c-area img').forEach(im => {
            if (im.complete || im.dataset.kvLoad) return;
            im.dataset.kvLoad = '1';
            im.addEventListener('load', () => { if (im.isConnected) this.growToFill(box); }, { once: true });
        });
    },
    _growToFill: function (box) {
        box.dataset.grow = '1';
        const qa = box.querySelector('.q-area');
        const area = box.querySelector('.c-area');
        const items = area ? [...area.querySelectorAll(':scope > .choice-item')] : [];
        if (!qa || !items.length) return;
        if (qa.dataset.mh !== undefined) { qa.style.minHeight = qa.dataset.mh; delete qa.dataset.mh; } // keepVisible がゆるめた枠の高さを戻して測り直す
        const title = box.querySelector('.q-title');
        if (title && title.dataset.fsCss !== undefined) title.style.fontSize = title.dataset.fsCss;
        if (area) delete area.dataset.kvTight;
        // 最初の大きさを覚えておき、合わせ直す時はそこから
        // 画面の大きさが変わった時（全画面にした・窓を広げた）は、書いてあった大きさ（6vh など）に戻して測り直す
        //   （前は最初に測った px のままで、ノートPCの大きさにすると長い選択肢の上下が切れた 2026-12-28 持ち主）
        const key = `${box.clientWidth}x${box.clientHeight}`;
        if (box.dataset.growAt && box.dataset.growAt !== key) [qa, ...items].forEach(e => { if (e.dataset.fsCss !== undefined) { e.style.fontSize = e.dataset.fsCss; delete e.dataset.fs0; } });
        box.dataset.growAt = key;
        [qa, ...items].forEach(e => { if (e.dataset.fsCss === undefined) e.dataset.fsCss = e.style.fontSize || ''; });
        if (!this._growResize) {
            let t = null;
            this._growResize = () => { clearTimeout(t); t = setTimeout(() => { const b = document.getElementById('viewer-main-text'); if (b && b.dataset.grow) this.growToFill(b); }, 150); };
            window.addEventListener('resize', this._growResize);
        }
        const base = [qa, ...items].map(e => { if (!e.dataset.fs0) e.dataset.fs0 = parseFloat(getComputedStyle(e).fontSize) || 0; return +e.dataset.fs0; });
        if (base.some(v => !v)) return;
        const set = (k) => [qa, ...items].forEach((e, i) => { e.style.fontSize = `${(base[i] * k).toFixed(1)}px`; });
        // 行の transition（all）で文字の大きさがゆっくり変わり、測った値が古くなるので、測る間だけ止める
        const trans = [qa, ...items].map(e => e.style.transition);
        [qa, ...items].forEach(e => { e.style.transition = 'none'; });
        set(1);
        const done = () => requestAnimationFrame(() => [qa, ...items].forEach((e, i) => { e.style.transition = trans[i]; }));
        const over = () => box.scrollHeight > box.clientHeight + 1 || area.scrollHeight > area.clientHeight + 1
            || items.some(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1 || this.imgSquashed(e) || this.cardTight(e))
            || qa.scrollWidth > qa.clientWidth + 1;
        area.classList.remove('kv-tight');
        if (over()) area.classList.add('kv-tight'); // 行の最低の高さが、枠に入る数を超えた時は外す（12択の最後の行が下に切れていた）
        // 1倍で収まらない時は小さくする（0.5倍まで。前は行が縮んで文字の下が切れたまま 2026-12-28）
        if (over()) {
            set(0.5);
            if (over()) { set(1); done(); return; } // 小さくしても収まらない（文字の大きさのせいではない）時は触らない
            let lo2 = 1, hi2 = 10; // 0.95〜0.5倍（0.05きざみ）で、収まる一番大きい段
            while (lo2 < hi2) { const mid = Math.floor((lo2 + hi2) / 2); set(1 - mid * 0.05); if (over()) lo2 = mid + 1; else hi2 = mid; }
            const k = 1 - lo2 * 0.05;
            set(k); done(); box.dataset.grow = k.toFixed(2);
            return;
        }
        const lastBottom = () => Math.max(...items.map(e => this.topIn(box, e) + e.offsetHeight));
        const room = box.clientHeight - lastBottom();
        const cards = area.classList.contains('c-cards'); // カードの札は、いつも下まで広がっている。空きは札の中にあるので、札に収まる一番大きい字に
        if (!cards && room < box.clientHeight * 0.06) { done(); return; } // ほとんど空いていない時は触らない
        // 1.05〜1.6倍（0.05きざみ）を半分ずつ探す（前は1つずつ試して最大12回測り直していた）
        const fits = (k) => { set(k); const r = box.clientHeight - lastBottom(); return !over() && (cards || r >= box.clientHeight * 0.03); };
        let lo = 0, hi = 12; // lo: 収まる段（0 = 1倍）、hi: まだ試していない上の段
        while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (fits(1 + mid * 0.05)) lo = mid; else hi = mid - 1; }
        const ok = 1 + lo * 0.05;
        set(ok);
        done();
        box.dataset.grow = ok.toFixed(2);
    },

    // カードのドボンの札で、番号か字が上下の余白に入ったか（下の余白には、引いた人の名前が重なる。余白の中は「はみ出し」に数えられない）
    cardTight: function (item) {
        if (!item.parentElement.classList.contains('c-cards') || item.classList.contains('has-c-img')) return false;
        const s = getComputedStyle(item), top = parseFloat(s.paddingTop), low = item.clientHeight - parseFloat(s.paddingBottom);
        return [...item.children].some(c => c.offsetHeight && (c.offsetTop < top - 1 || c.offsetTop + c.offsetHeight > low + 1));
    },

    // 画像付きの選択肢で、長い文字に押されて画像が枠の高さの3分の1より小さくなったか
    imgSquashed: function (item) {
        const img = item.querySelector(':scope > .c-img');
        return !!(img && img.naturalWidth && item.classList.contains('has-c-img') && !item.parentElement.classList.contains('c-img-row') && item.clientHeight && img.clientHeight < item.clientHeight * 0.34);
    },

    // 文字が隠れないようにする最後の確かめ（2026-12-31 持ち主「文字が隠れたりレイアウトがうまく行ってない」）
    //   正解の帯・解説・画像がそろったあとに測り、枠や画面からはみ出している時だけ文字を小さくする。収まっている画面には触らない。
    //   大きさは舞台の高さが基準（cqh）で書くので、窓の大きさが変わってもそのまま
    // 舞台の中での上の位置。登場の動き（transform）の途中でも変わらない並びの位置で測る
    //   （見た目の位置で測ると、動きの途中かどうかで、同じ問題の文字の大きさが変わった）
    topIn: function (box, e) {
        let y = 0;
        for (let n = e; n && n !== box; n = n.offsetParent) { y += n.offsetTop; if (n.offsetParent && !box.contains(n.offsetParent)) { y -= box.offsetTop; break; } }
        return y;
    },
    keepVisibleSoon: function () {
        (this._kvT || []).forEach(clearTimeout);
        if (!this._kvFonts && document.fonts) { // フォントが届いたら測り直す
            this._kvFonts = true;
            document.fonts.addEventListener('loadingdone', () => { const b = document.getElementById('viewer-main-text'), w = b && b.querySelector('.th-wall'); try { if (w) this.fitAnswerText(w); if (b && b.dataset.grow) this.growToFill(b); else this.keepVisible(); } catch (e) { console.warn('keep visible', e); } });
        }
        this._kvT = [60, 300, 900].map(ms => setTimeout(() => { try { this.keepVisible(); } catch (e) { console.warn('keep visible', e); } }, ms));
    },
    keepVisible: function () {
        const box = document.getElementById('viewer-main-text');
        const stage = document.getElementById('viewer-content');
        const qa = box && box.querySelector('.q-area');
        // 解説のある正解の画面は、問題・ヒント・答えを先に置いて、解説を残りに収める（reveal.js fitNote）
        const R = window.App.Reveal;
        const vf = box && (box.classList.contains('vf-on') || box.classList.contains('sb-on'));
        if (R && box && stage && stage.clientHeight && !vf && R.fitAlone(box, stage)) return;
        // 並べ替えの正解の一覧: 帯が出て低くなった分・長い項目が2行になった分だけ、文字と丸を小さく
        const rows = box && stage && box.querySelector('.sa-rows');
        if (rows && stage.clientHeight) {
            const cut = () => [...rows.children].some(r => [...r.children].some(e => e.offsetHeight > r.clientHeight + 1)) || rows.scrollHeight > rows.clientHeight + 1;
            const parts = [...rows.querySelectorAll('.sa-t, .sa-n')];
            parts.forEach(e => { if (!e.dataset.fs0) e.dataset.fs0 = parseFloat(getComputedStyle(e).fontSize) / stage.clientHeight * 100; });
            for (let k = 1; k > 0.44; k -= 0.05) { parts.forEach(e => { e.style.fontSize = `${(e.dataset.fs0 * k).toFixed(3)}cqh`; }); if (!cut()) break; }
        }
        if (!qa || !stage || !stage.clientHeight || !box.clientHeight || box.classList.contains('vf-on')) return;
        if (box.classList.contains('sb-on')) { this.liftStamps([...box.querySelectorAll('.c-area > .choice-item')]); return; } // 箱の並びは stage_boxes.js が決める
        const area = box.querySelector('.c-area');
        const items = area ? [...area.querySelectorAll(':scope > .choice-item')] : [];
        const title = box.querySelector('.q-title');
        const strip = box.querySelector(':scope > .rv-strip');
        const band = !!box.querySelector(':scope > .rv-band');
        const cqh = (px) => `${(px / stage.clientHeight * 100).toFixed(3)}cqh`;
        const fits = (e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1;
        const inline = box.querySelector(':scope > .rv-inline');
        const over = () => {
            const bottom = box.clientHeight - (parseFloat(getComputedStyle(box).paddingBottom) || 0) + 1;
            const top = this.topIn(box, title || qa);
            const kids = [qa, ...items, inline, strip && strip.classList.contains('rv-flow') ? strip : null].filter(Boolean);
            return top < -1 || kids.some(e => this.topIn(box, e) + e.offsetHeight > bottom) || !fits(qa) || items.some(e => !fits(e) || this.imgSquashed(e) || this.cardTight(e))
                || (band && items.some(e => e.clientHeight < stage.clientHeight * 0.036)); // 帯の上のヒントの行は枠に合わせて縮むので、読める高さが残ったかで見る
        };
        box.classList.add('kv-measure'); // 名前のスタンプは測る間だけ外す（はみ出しに数えない）
        // 前に縮めた分は元に戻してから測る（文字のフォントや画像が届く前に測ると大きめに見積もり、開くたびに違う大きさになった）
        const texts = [title, qa, ...items].filter(Boolean);
        const trans = texts.map(e => e.style.transition);
        texts.forEach(e => {
            e.style.transition = 'none';
            if (e.dataset.kv !== undefined && e.style.getPropertyPriority('font-size')) e.style.fontSize = e.dataset.kv;
            delete e.dataset.kv;
        });
        requestAnimationFrame(() => texts.forEach((e, i) => { e.style.transition = trans[i]; }));
        if (qa.dataset.mh !== undefined) { qa.style.minHeight = qa.dataset.mh; delete qa.dataset.mh; }
        if (area && area.dataset.kvTight) { area.classList.remove('kv-tight'); delete area.dataset.kvTight; }
        const note = box.querySelector('.rv-note');
        box.classList.toggle('rv-fit', !!(note || inline));
        box.classList.remove('rv-tight');
        if (R && (note || inline)) {
            try { this._fitWithNote(box, stage, qa, title, items, area, note, over); } finally { box.classList.remove('kv-measure'); }
            this.liftStamps(items);
            return;
        }
        if (area && !area.classList.contains('kv-tight') && over()) { area.classList.add('kv-tight'); area.dataset.kvTight = '1'; }
        try { if (over() || this.photoSquashed(qa)) this._shrinkToFit(box, qa, title, items, over, cqh); } finally { box.classList.remove('kv-measure'); }
        this.liftStamps(items);
    },
    // 解説（か、問題文の下の正解）がある時の合わせ方 — 枠の高さの決まりは、そのままで入らない時だけゆるめる
    _fitWithNote: function (box, stage, qa, title, items, area, note, over) {
        const R = window.App.Reveal, H = stage.clientHeight;
        const texts = [title, qa, ...items].filter(Boolean);
        const font = (el) => (parseFloat(getComputedStyle(el).fontSize) || 0) / H * 100;
        texts.forEach(e => { if (e.dataset.fsCss === undefined) { e.dataset.fsCss = e.style.fontSize || ''; e.dataset.fs0 = font(e) * H / 100; } e.dataset.kv = e.style.fontSize || ''; });
        const ox = !!(area && area.classList.contains('c-ox'));
        const others = texts.map(el => (ox && items.includes(el) ? { el, base: font(el), lo: () => 12, min: 9 } : { el, base: font(el), lo: (n) => Math.max(3.6, n * 1.15) }));
        const band = box.querySelector(':scope > .rv-band');
        const slot = qa.querySelector('.qimg-slot');
        const ok = () => {
            if (band) R.setRoom(box, band, stage);
            const pad = parseFloat(getComputedStyle(box).paddingTop) || 0; // 外枠の見出しの下から
            return !over() && this.topIn(box, title || qa) >= pad - 1 && !(area && area.scrollHeight > area.clientHeight + 1) && !(slot && (slot.clientHeight < H * 0.2 || this.photoSquashed(qa)));
        };
        if (area) { area.classList.add('kv-tight'); area.dataset.kvTight = '1'; }
        // 枠の高さはそのままで、解説が選んだ大きさのまま入るなら、それで終わり
        const first = R.fitNote(note, others, ok);
        if (first.top && first.ok) return;
        if (qa.dataset.mh === undefined) qa.dataset.mh = qa.style.minHeight || '';
        qa.style.minHeight = '0';
        box.classList.add('rv-tight');
        R.fitNote(note, others, ok);
    },
    _shrinkToFit: function (box, qa, title, items, over, cqh) {
        const size = (el, px) => el.style.setProperty('font-size', cqh(px), 'important');
        const font = (el) => parseFloat(getComputedStyle(el).fontSize) || 0;
        const texts = [title, qa, ...items].filter(Boolean);
        // 書いてあった大きさを先に覚える（growToFill より先に動くと、縮めた大きさが「最初の大きさ」になっていた）
        texts.forEach(e => { if (e.dataset.fsCss === undefined) { e.dataset.fsCss = e.style.fontSize || ''; e.dataset.fs0 = font(e); } e.dataset.kv = e.style.fontSize || ''; });
        const base = texts.map(font);
        // 読めない小ささ（高さの2.6%）より下にはしない
        const floor = document.getElementById('viewer-content').clientHeight * 0.026;
        // big: 写真を枠の高さの3分の1より大きく残せる所まで（文字だけが大きく残って写真が点になっていた）
        const shrink = (from, to, big) => {
            for (let k = from; k > to - 0.01; k -= 0.05) { texts.forEach((e, i) => size(e, Math.max(Math.min(base[i], floor), base[i] * k))); if (!over() && !(big && this.photoSquashed(qa))) return true; }
            return false;
        };
        // 写真のある択一は、まず写真の場所を残したまま。それで収まらない時・写真のない時は、枠の高さの決まりをゆるめる
        const slot = qa.querySelector('.qimg-slot');
        const photo = items.length && slot;
        if (slot && shrink(1, 0.65, true)) return;
        if (!photo || !shrink(1, 0.6)) {
            if (qa.dataset.mh === undefined) qa.dataset.mh = qa.style.minHeight || '';
            qa.style.minHeight = photo ? '34cqh' : '0';
            if (!slot || !shrink(1, 0.55, true)) shrink(slot ? 0.65 : 1, 0.4);
        }
    },
    photoSquashed: function (qa) {
        const slot = qa.querySelector('.qimg-slot');
        return !!slot && !qa.classList.contains('qimg-side') && qa.clientHeight > 0 && slot.clientHeight < qa.clientHeight * 0.34;
    },
    // 選んだ人の名前のスタンプが選択肢の文字に重なる時は、その選択肢の下のふちに押す（並びと文字の大きさは動かさない）
    liftStamps: function (items) {
        items.forEach(el => {
            const dist = el.querySelector(':scope > .rv-dist:not(.rv-empty)');
            if (!dist || dist.classList.contains('rv-low') || el.parentElement.matches('.c-ox, .tv-hang')) return; // 短冊は右のふちに重ねる（theme_tv.css）
            const d = dist.getBoundingClientRect();
            const text = [...el.children].filter(c => c !== dist && !c.classList.contains('choice-prefix') && c.textContent.trim()).pop();
            if (!text) return;
            const r = document.createRange();
            r.selectNodeContents(text);
            const b = el.getBoundingClientRect();
            // 名前に押されて文字が折り返し、行の上下からはみ出した時も
            const hit = [...r.getClientRects()].some(t => (t.right > d.left + 2 && t.left < d.right - 2 && t.bottom > d.top + 2 && t.top < d.bottom - 2)
                || t.top + t.height * 0.04 < b.top || t.bottom - t.height * 0.04 > b.bottom);
            if (!hit && !((el.classList.contains('has-c-img') || el.querySelector(':scope > .cs-stamp')) && el.closest('.sb-on'))) return;
            dist.classList.add('rv-low');
            el.classList.add('has-rv-low');
        });
    },

    // 最後の行が1〜2文字だけ（例:「す）」）になっていたら、文字を最大で2割まで小さくして収める
    fixOrphan: function (el) {
        if (el && el.closest('.sb-on')) return;
        if (!el || !el.isConnected) return;
        const chars = [];
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) { for (let i = 0; i < n.data.length; i++) if (n.data[i].trim()) chars.push([n, i]); }
        if (chars.length < 6) return;
        const topOf = ([node, i]) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); const b = r.getBoundingClientRect(); return b.top + b.height / 2; };
        const orphan = () => { const last = chars[chars.length - 1], third = chars[chars.length - 3]; return topOf(last) - topOf(third) > 2; };
        if (!orphan()) return;
        const base = parseFloat(getComputedStyle(el).fontSize) || 0;
        if (!base) return;
        const orig = el.style.getPropertyValue('font-size'), origPri = el.style.getPropertyPriority('font-size');
        for (let k = 1; k <= 8; k++) {
            el.style.setProperty('font-size', `${(base * (1 - k * 0.025)).toFixed(1)}px`, 'important');
            if (!orphan()) return;
        }
        el.style.setProperty('font-size', orig, origPri); // 収まらない時は元の大きさのまま
    },

    // 数字予想（numgame）のモニター: 左に各プレイヤーの合計（超えたら負けは
    // 全体の合計）、右に項目の盤面（選ばれた項目は数を表示）。選ばれた瞬間は
    // 項目名と数を大きく公開し、最後は結果発表。
    _ngSeqShown: 0,
    // q を渡すと（作成画面のプレビュー）、その問題で描く
    renderNumGame: function (container, mainText, st, previewQ) {
        const ng = st.ng || {};
        const q = previewQ || this.questions[st.qIndex] || {};
        const d = q.design || {};
        this.applyDefaultDesign(container, d);
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const unit = esc(ng.unit || '');
        const isBJ = ng.rule !== 'burst';
        const items = ng.items || [];
        const values = ng.values || {};
        const used = new Set((ng.used || []).map(Number));
        const out = ng.out || {};
        const order = ng.order || [];
        const names = ng.names || {};
        const totals = ng.totals || {};
        mainText.style.flexDirection = 'column';
        mainText.style.justifyContent = 'flex-start';
        mainText.style.alignItems = 'stretch';

        // 結果発表
        if (ng.finished && ng.showResult) {
            const r = ng.result || {};
            const big = isBJ
                ? ((r.winners || []).length ? `勝者 ${(r.winners || []).map(esc).join('・')}` : '勝者なし')
                : (r.loser ? `ドボン ${esc(r.loser)}` : '引き分け');
            mainText.innerHTML = `
                <div style="height:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; font-family:'M PLUS 1p',sans-serif; padding:0 4vw;">
                    <div style="font-size:4vh; color:#ccc; font-weight:900; letter-spacing:0.2em; margin-bottom:2vh;">${isBJ ? '勝者' : '負け'}</div>
                    <div style="font-size:11vh; font-weight:900; color:${isBJ ? 'var(--th-accent, #ffd700)' : '#ff5a5a'}; line-height:1.15; text-shadow:0 0 40px rgba(0,0,0,0.6);">${big}</div>
                    <div style="font-size:3.4vh; color:#fff; margin-top:3vh; font-weight:bold;">${esc(r.text || '')}</div>
                    ${isBJ ? `<div style="display:flex; flex-wrap:wrap; justify-content:center; gap:1.5vh 2vw; margin-top:4vh;">${order.map(id => `
                        <div style="padding:1vh 2vw; border-radius:1.2vh; background:rgba(255,255,255,0.08); border:0.3vh solid ${out[id] === 'bust' ? '#ff5a5a' : 'rgba(255,255,255,0.25)'}; color:#fff; font-size:3vh; font-weight:bold;">
                            ${esc(names[id])}：<span style="color:${out[id] === 'bust' ? '#ff5a5a' : 'var(--th-accent, #ffd700)'};">${totals[id] || 0}${unit}</span></div>`).join('')}</div>` : ''}
                </div>`;
            return;
        }

        // 左: 合計の一覧（超えたら負けは全体の合計を大きく）
        const scoreHtml = isBJ
            ? order.map(id => {
                const isTurn = id === ng.turn && !ng.finished;
                const t = totals[id] || 0;
                const st2 = out[id];
                return `<div style="display:flex; align-items:center; gap:1vw; padding:1.2vh 1.2vw; border-radius:1.2vh; margin-bottom:1vh;
                        background:${isTurn ? 'var(--tv-good, rgba(255,215,0,0.18))' : 'var(--tv-face, rgba(255,255,255,0.06))'}; border:0.3vh solid ${isTurn ? 'var(--th-accent, #ffd700)' : 'transparent'}; opacity:${st2 ? 0.6 : 1};">
                    <span style="flex:1; min-width:0; color:${isTurn ? 'var(--tv-good-text, #fff)' : 'var(--tv-face-text, #fff)'}; font-size:${d.stage ? 3.8 : 3}vh; font-weight:900; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(names[id])}</span>
                    <span style="color:${st2 === 'bust' ? '#ff5a5a' : isTurn ? 'var(--tv-good-text, var(--th-accent, #ffd700))' : 'var(--tv-hot, var(--th-accent, #ffd700))'}; font-size:3.6vh; font-weight:900;">${t}<span style="font-size:0.55em;">${unit}</span></span>
                    ${st2 ? `<span style="font-size:1.8vh; color:${st2 === 'bust' ? '#ff5a5a' : '#aaa'}; font-weight:bold;">${st2 === 'bust' ? '超えた' : 'ストップ'}</span>` : ''}
                </div>`;
            }).join('')
            : `<div style="text-align:center; margin-bottom:2vh;">
                    <div style="color:#ccc; font-size:2.4vh; font-weight:bold;">いまの合計</div>
                    <div style="color:${(ng.shared || 0) > ng.target ? '#ff5a5a' : 'var(--th-accent, #ffd700)'}; font-size:10vh; font-weight:900; line-height:1.1;">${ng.shared || 0}<span style="font-size:0.35em;">${unit}</span></div>
                    <div style="height:1.6vh; border-radius:1vh; background:rgba(255,255,255,0.12); overflow:hidden; margin-top:1vh;"><div style="height:100%; width:${Math.min(100, Math.round((ng.shared || 0) / (ng.target || 1) * 100))}%; background:linear-gradient(90deg,#22c55e,#fbbf24,#ef4444);"></div></div>
                </div>` + order.map(id => {
                    const isTurn = id === ng.turn && !ng.finished;
                    return `<div style="padding:0.8vh 1vw; border-radius:1vh; margin-bottom:0.8vh; background:${isTurn ? 'rgba(255,215,0,0.18)' : 'rgba(255,255,255,0.06)'}; border:0.3vh solid ${isTurn ? 'var(--th-accent, #ffd700)' : 'transparent'}; color:#fff; font-size:2.6vh; font-weight:bold;">${esc(names[id])}</div>`;
                }).join('');

        // 右: 項目の盤面
        // 見た目の「項目の配置」（行数×列数）があればそれで、なければ数に合わせて
        const gd = q.design || {};
        const gRows = parseInt(gd.gridRows) || 0, gCols = parseInt(gd.gridCols) || 0;
        const cols = (gRows > 0 && gCols > 0) ? gCols : App.NgCols(items.length);
        const rows = Math.ceil(items.length / cols) || 1; // 書いていない札の段は空けない（作る画面は 4×5 の枠から始まる）
        // 札の字は札の大きさに合わせる（前は札が大きくても 2.2vh のままで、6枚の盤では豆粒だった 2026-12-26 小さなモニター）
        //   舞台の高さ=100 の単位で見積もる（幅は 177.8）。名前は一番長い名前に合わせて全部の札でそろえる
        const textW = (t) => [...String(t)].reduce((n, ch) => n + (/[ -~｡-ﾟ]/.test(ch) ? 0.6 : 1), 0);
        const cardW = ((177.8 - 7.1) * 0.74 - 3.6 - (cols - 1) * 0.6) / cols - 1.6;
        const cardH = (100 - 4 - 6) / rows - 0.6 - 1;
        const longName = Math.max(2, ...items.map(t => textW(t)));
        const longVal = Math.max(textW(`0000${ng.unit || ''}`), ...items.map((t, i) => textW(`${values[i] ?? ''}${ng.unit || ''}`)));
        const nameFs = Math.max(cols >= 8 ? 1.5 : cols >= 6 ? 1.8 : 2.2, Math.min(cardH * 0.2, cardW * 0.9 / longName, 7));
        const valFs = Math.max(cols >= 8 ? 1.7 : 2.2, Math.min(cardH * 0.28, cardW * 0.78 / longVal, 9));
        const cell = items.map((name, i) => {
            const isUsed = used.has(i);
            const isLast = ng.last && ng.last.idx === i;
            return `<div class="ng-cell" style="border-radius:var(--tv-radius, 0.9vh); padding:0.5vh 0.4vw; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; min-height:0; overflow:hidden;
                    background:${isLast ? 'var(--tv-good, var(--th-accent, #ffd700))' : isUsed ? 'var(--tv-used, rgba(255,255,255,0.08))' : 'var(--tv-face, color-mix(in srgb, var(--th-accent, #c9a24a) 24%, #16161a))'}; color:${isLast ? 'var(--tv-good-text, #1a1000)' : isUsed ? 'var(--tv-used-text, #888)' : 'var(--tv-face-text, #fff)'};">
                <div style="font-size:${nameFs.toFixed(2)}vh; font-weight:bold; line-height:1.15; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:100%;">${esc(name)}</div>
                ${isUsed ? `<div style="font-size:${valFs.toFixed(2)}vh; font-weight:900; line-height:1.15; white-space:nowrap; color:${isLast ? 'var(--tv-good-text, #1a1000)' : 'var(--tv-ink, var(--th-accent, #ffd700))'};">${values[i] ?? ''}${unit}</div>` : ''}
            </div>`;
        }).join('');

        mainText.innerHTML = `
            <div style="display:flex; flex-direction:column; height:100%; padding:2vh 2vw; box-sizing:border-box; font-family:'M PLUS 1p',sans-serif;">
                <div class="ng-head" style="display:flex; align-items:baseline; gap:2vw; margin-bottom:1.5vh;">
                    <div style="flex:1; min-width:0; color:var(--tv-q-text, #fff); font-size:${d.stage ? 5 : 3.4}vh; font-weight:900; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(ng.theme || q.q || '')}</div>
                    <div style="color:var(--tv-key, var(--th-accent, #ffd700)); font-size:${d.stage ? 4 : 3}vh; font-weight:900; white-space:nowrap;">${isBJ ? `目標 ${ng.target}${unit}・超えたら${ng.bustReset ? '0に戻る' : 'アウト'}` : `${ng.target}${unit} を超えたら負け`}</div>
                </div>
                <div style="flex:1; min-height:0; display:flex; gap:2vw;">
                    <div style="flex:0 0 26%; overflow:hidden;">${scoreHtml}</div>
                    <div class="ng-grid" style="flex:1; min-width:0; display:grid; grid-template-columns:repeat(${cols}, 1fr); grid-template-rows:repeat(${rows}, 1fr); gap:0.6vh;">${cell}</div>
                </div>
            </div>`;

        // 選ばれた瞬間: 項目名と数を大きく公開（同じ選択は1回だけ）
        const last = ng.last;
        if (last && ng.seq && ng.seq !== this._ngSeqShown) {
            this._ngSeqShown = ng.seq;
            const ov = document.createElement('div');
            ov.style.cssText = 'position:fixed; inset:0; z-index:3000; display:flex; align-items:center; justify-content:center; background:rgba(0,0,0,0.72); pointer-events:none;';
            ov.innerHTML = last.stand
                ? `<div style="text-align:center; color:#fff; font-family:'M PLUS 1p',sans-serif;"><div style="font-size:5vh; font-weight:900;">${esc(last.name)} さんは</div><div style="font-size:13vh; font-weight:900; color:#94a3b8;">ストップ</div><div style="font-size:5vh; font-weight:900; color:var(--th-accent, #ffd700);">合計 ${last.total}${unit}</div></div>`
                : `<div style="text-align:center; color:#fff; font-family:'M PLUS 1p',sans-serif;">
                    <div style="font-size:4vh; font-weight:bold; color:#ccc;">${esc(last.name)} さんが選んだのは</div>
                    <div style="font-size:9vh; font-weight:900; margin:1vh 0;">${esc(last.item)}</div>
                    <div class="ng-count" style="font-size:16vh; font-weight:900; color:var(--th-accent, #ffd700); line-height:1;">0${unit}</div>
                    <div style="font-size:4.5vh; font-weight:900; margin-top:2vh; color:${last.bust ? '#ff5a5a' : '#fff'};">${isBJ ? `合計 ${last.total}${unit}` : `全体 ${last.total}${unit}`}${last.bust ? '　超えた！' : ''}</div>
                </div>`;
            document.getElementById('viewer-content')?.appendChild(ov);
            const counter = ov.querySelector('.ng-count');
            if (counter) {
                const to = Number(last.value) || 0, start = performance.now(), dur = 1200;
                const tick = (now) => {
                    const t = Math.min(1, (now - start) / dur);
                    counter.innerHTML = `${Math.round(to * (1 - Math.pow(1 - t, 3))).toLocaleString()}${unit}`;
                    if (t < 1) requestAnimationFrame(tick);
                };
                requestAnimationFrame(tick);
            }
            setTimeout(() => { ov.style.transition = 'opacity 0.4s'; ov.style.opacity = '0'; setTimeout(() => ov.remove(), 450); }, 3200);
        }
    },

    getAnswerString: function (q) {
        if (q && q.type === 'numgame') return `${(q.items || []).length}項目・目標${q.target || 0}${q.unit || ''}`;
        if (!q) return "";
        if (q.sides && window.App.Flow) return window.App.Flow.twoText(q, q.correct);
        if (q.type === 'choice' && q.c) {
            if (Array.isArray(q.correct)) return q.correct.map(idx => App.ChoiceName(q, idx)).join(' / ');
            const idx = q.correctIndex !== undefined ? q.correctIndex : q.correct;
            return q.c[idx];
        }
        if (q.type === 'letter_select') return q.steps ? q.steps.map(s => s.correct).join('') : q.correct;
        if (q.type === 'sort' && q.rp === 'rl' && window.App.RankPick) return window.App.RankPick.correctText(q, this.config || {});
        if (q.type === 'sort') return window.App.Scenes.answerText(q, this.config || {}); // 司会者の画面と同じ字
        return window.App.Deck.answer(q);
    },

    renderSortReveal: function (contentBox, q, st) {
        const d = q.design || {};
        const textColor = d.qTextColor || '#fff';
        const borderColor = d.qBorderColor || '#c9a24a';
        const qBgColor = d.qBgColor || 'rgba(0,0,0,0.5)';
        // 正解表示専用の色（未設定なら問題文側の色にフォールバック）—
        // App.Design._revealColorApplies() 対象タイプの一つ。
        const revealBorder = d.revealBorderColor || borderColor;
        const revealBg = d.revealBgColor || 'rgba(0,0,0,0.35)';
        const revealText = d.revealTextColor || textColor;

        // Parse correct order (array of original indices, e.g. [3,0,2,1])
        let correctOrder = [];
        if (Array.isArray(q.correct)) {
            correctOrder = q.correct.map(Number);
        } else if (typeof q.correct === 'string') {
            correctOrder = q.correct.split('').map(c => c.charCodeAt(0) - 65);
        }
        // 順位予想: 発表するのは当てる数まで。「下の順位から1つずつ」は司会者が押した数だけ下から開く（status.rpShown）
        const RPK = q.rp && window.App.RankPick;
        // 競馬の4位以下は、1〜3着の下に小さく1行で（2026-12-28 持ち主）
        const restIdx = RPK && RPK.restOrder ? RPK.restOrder(q, this.config || {}).split('').map(ch => ch.charCodeAt(0) - 65) : [];
        if (RPK) correctOrder = correctOrder.slice(0, RPK.revealLen(q, this.config || {}));
        const oneByOne = !!(RPK && (this.config || {}).rpReveal === 'one' && st && st.rpShown !== undefined && st.rpShown !== null);
        // 4位以下まで入っていれば、1回目に4位以下をまとめて開け、そのあと3位→2位→1位（2026-12-29 持ち主 — 前は1位のあとに4位以下）
        const restStep = oneByOne && st.rpRest && restIdx.length ? 1 : 0;
        const topShown = oneByOne ? Math.max(0, Number(st.rpShown || 0) - restStep) : 0;
        const shownFrom = oneByOne ? correctOrder.length - topShown : 0; // この順位から下が開いている
        const restNow = restStep && Number(st.rpShown || 0) === 1; // 4位以下を開けた回
        const restUp = !oneByOne && q.rp && (this.config || {}).rpReveal === 'one'; // 1つずつで、押した数が届いていない時の流し方も下から


        const rows = correctOrder.map((origIdx, rank) => {
            const label = App.SortMark(q, origIdx);
            const text = (q.c && q.c[origIdx] !== undefined) ? q.c[origIdx] : label;
            const itemImg = Array.isArray(q.cImg) && q.cImg[origIdx] ? `<img src="${q.cImg[origIdx]}" alt="" style="height:6vh; max-width:12vw; object-fit:contain; border-radius:6px; flex:0 0 auto;">` : '';
            // 丸の中は順番の数字なので、色は1つにそろえる（記号ごとの4色だと、色に意味があるように見えた）
            const color = revealBorder;
            // 1つずつ並べる（ルール › 発表 › 並べ方）は間をあけて1行ずつ
            const gap = window.App.Reveal ? window.App.Reveal.sortDelay(q) : 0.07;
            let anim = gap > 0.5 ? `slideInLeft 0.5s ease-out ${(0.3 + rank * gap).toFixed(2)}s both` : `slideInLeft ${0.2 + rank * 0.07}s ease-out both`;
            // 順位予想の「下の順位から1つずつ」（ルール › 正解 › 発表 — rank_pick.js）
            if (oneByOne) anim = rank === shownFrom ? 'slideInLeft 0.5s ease-out both' : 'none';
            else if (restUp) anim = `slideInLeft 0.5s ease-out ${((restIdx.length ? 1.6 : 0.4) + (correctOrder.length - 1 - rank) * 1.2).toFixed(2)}s both`;
            const hide = oneByOne && rank < shownFrom;
            // 枠の中に小さい文字が4行だけで空白が目立った — 行を枠いっぱいに広げ、項目の数に合わせて大きく。丸の中は順番の数字
            const n = correctOrder.length;
            const fs = n <= 4 ? 7 : n <= 6 ? 5.5 : n <= 8 ? 4.2 : 3.2;
            return `<div style="flex:1 1 0;min-height:0;display:flex;align-items:center;gap:2vw;padding:0 2vw;animation:${anim};border-bottom:1px solid rgba(255,255,255,0.08);">
                <div class="sa-n" style="box-sizing:border-box;width:1.75em;height:1.75em;min-width:1.75em;border-radius:50%;background:var(--tv-num, ${color});border:var(--tv-line0, 3px) solid rgba(255,255,255,0.85);display:flex;align-items:center;justify-content:center;font-size:${fs * 0.8}vh;font-weight:900;color:${App.ChoiceSkin && App.ChoiceSkin.isLight && App.ChoiceSkin.isLight(color) ? 'var(--tv-num-text, #1a1a1a)' : 'var(--tv-num-text, #fff)'};flex-shrink:0;box-shadow:0 2px 10px rgba(0,0,0,0.35);">${rank + 1}${App.RankUnit(q) && '<small style="font-size:0.55em;">位</small>'}</div>
                ${hide ? '' : itemImg}<div class="sa-t" style="font-size:${fs}vh;font-weight:900;color:var(--tv-face-text, ${revealText});line-height:1.2;">${hide ? '' : text}</div>
            </div>`;
        }).join('');

        // 解説は「一緒に出すもの」（reveal.js）でまとめて出す
        const commentary = window.App.Reveal ? '' : (st.commentary || q.commentary || '');

        contentBox.innerHTML = `
            <style>@keyframes slideInLeft { from { opacity:0; transform:translateX(-40px); } to { opacity:1; transform:translateX(0); } }</style>
            <div style="width:100%;height:100%;display:flex;flex-direction:column;align-items:center;padding:2vh 3vw;box-sizing:border-box;overflow:hidden;">
                ${q.image ? `<img class="q-photo" src="${q.image}" alt="" style="max-height:16vh; margin:0 auto 1vh;">` : ''}
                <div class="sa-q" style="flex-shrink:0;font-size:${d.stage ? 5.6 : 4}vh;font-weight:900;color:var(--tv-q-text, ${textColor});text-align:center;padding:1.6vh 2.5vw;background:var(--tv-q, ${qBgColor});border-radius:var(--tv-radius, 12px);border:var(--tv-line, 3px) solid var(--tv-q-frame, ${borderColor});width:90%;max-width:90vw;margin-bottom:1.5vh;line-height:1.35;white-space:pre-wrap;">${q.q}</div>
                <div class="sa-mark" style="flex-shrink:0;${d.stage ? 'font-size:4.4vh;color:#fff;letter-spacing:0.1em;margin:0.8vh 0 1.6vh;' : 'font-size:3.2vh;color:var(--th-accent, #ffd700);letter-spacing:0.25em;margin-bottom:1.2vh;'}font-weight:900;">${d.stage ? '正解' : '正　解'}</div>
                <div class="sa-rows" style="width:90%;max-width:90vw;flex:1;min-height:0;display:flex;flex-direction:column;gap:0.7vh;${d.stage ? 'padding:0.5vh;' : `background:${revealBg};border:3px solid ${revealBorder};border-radius:14px;padding:1.2vh 1.2vw;`}overflow:hidden;">
                    ${rows}
                </div>
                ${restIdx.length && (oneByOne ? (restStep || shownFrom === 0) : true) ? `<div class="rp-rest" style="flex-shrink:0;width:90%;max-width:90vw;margin-top:1vh;display:flex;flex-wrap:wrap;justify-content:center;gap:0.6vh 2.2vw;font-size:2.6vh;font-weight:700;color:${revealText};opacity:0.85;animation:${oneByOne ? (restNow ? 'slideInLeft 0.5s ease-out both' : 'none') : `slideInLeft 0.5s ease-out ${(restUp ? 0.4 : 0.4 + correctOrder.length * 0.3).toFixed(2)}s both`};">${restIdx.map((ix, k) => `<span style="white-space:nowrap;"><b style="opacity:0.7;margin-right:0.6vw;">${correctOrder.length + k + 1}位</b>${(q.c && q.c[ix] !== undefined) ? q.c[ix] : App.SortMark(q, ix)}</span>`).join('')}</div>` : ''}
                ${commentary ? `<div style="font-size:2vh;color:#aaa;margin-top:1vh;text-align:center;max-width:90vw;">${commentary}</div>` : ''}
            </div>
        `;
    },

    // 描画コードや問題のデザイン設定（文字サイズ '6vh' 等）は vh/vw で
    // 書かれている — そのままだと画面全体が基準になり、16:9でない画面では
    // ステージからはみ出す。ステージ内の要素の style に入った vh/vw を
    // cqh/cqw（#viewer-content 基準）に書き換えて、常に16:9の中に収める。
    watchStageUnits: function () {
        const stage = document.getElementById('viewer-content');
        if (!stage || this._stageUnitObserver) return;
        const UNIT = /(\d*\.?\d+)v([hw])\b/g;
        const convert = (el) => {
            const css = el.getAttribute && el.getAttribute('style');
            if (!css || !/\dv[hw]/.test(css)) return;
            // url(...)（data: の背景画像など）の中身は触らない
            const out = css.split(/(url\([^)]*\))/).map((part, i) =>
                (i % 2 === 1) ? part : part.replace(UNIT, '$1cq$2')).join('');
            if (out !== css) el.setAttribute('style', out);
        };
        const convertTree = (node) => {
            if (node.nodeType !== 1) return;
            convert(node);
            node.querySelectorAll('[style]').forEach(convert);
        };
        convertTree(stage);
        this._stageUnitObserver = new MutationObserver(muts => {
            muts.forEach(m => {
                if (m.type === 'attributes') convert(m.target);
                else m.addedNodes.forEach(convertTree);
            });
        });
        this._stageUnitObserver.observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] });
    },

    // #viewer-content の映画風の黒い影（style_viewer.css）は、背景画像を
    // 使うと画像の上に四角い枠のように浮き出てしまう — 背景画像がある
    // 時は消して、画像がそのままクリアに映るようにする。
    setCinemaShadow: function (hasBgImage) {
        const content = document.getElementById('viewer-content');
        if (content) content.style.boxShadow = hasBgImage ? 'none' : '';
    },

    // 問題に属さない画面（順位・脱落など）で使う、セットの見た目
    themeDesign: function (st) {
        const qs = this.questions || [];
        const q = qs[(st && st.qIndex) || 0] || qs[0] || {};
        return q.design || null;
    },

    // セットの題名 — タイトルの画面と、番組名の札が同じ物を出す
    //   先に届くセットの設定（config）を先に見る（状態の題名は前のセットのまま届くことがあった 2026-12-26 朝）
    setName: function (d, st) {
        st = st || {};
        return ((d && d.titleText) || '').trim() || (st.switching ? st.programTitle : ((this.config || {}).periodTitle || st.programTitle)) || '';
    },

    // ロゴ・飾りの文字（見た目 › ロゴ・飾り）— どの画面にも同じ位置に重ねる
    // ロゴと、すみに出す文字（フリーの画面 deck.js も同じ物を出す）
    decorOf: function (d) {
        const l = [];
        if (d.logoImage) l.push({ cls: 'th-logo', pos: d.logoPos || 'tr', html: `<img src="${d.logoImage}" alt="" style="height:${({ s: 8, m: 12, l: 18 })[d.logoSize] || 12}cqh;">` });
        if (d.cornerText) l.push({ cls: 'th-corner', pos: d.cornerPos || 'tl', html: String(d.cornerText).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') });
        return l;
    },
    // 右上に番組名の札を出すデザインか・札も入れた全部（作る画面の「配置」も同じ物を重ねる）
    nameTag: (d) => !!d.stage && !d.cornerText && !(d.logoImage && (d.logoPos || 'tr') === 'tr'),
    decorAll: function (d, name) {
        return [...(name && this.nameTag(d) ? [{ cls: 'th-corner', pos: 'tr', html: String(name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }] : []), ...this.decorOf(d)];
    },
    renderDecor: function (stage, d, st) {
        if (!stage) return;
        d = d || {};
        const want = [];
        const hide = st && (st.step === 'standby' || st.step === 'host_ended');
        // 番組のテーマ: 番組名（セットの題名）の札を右上にいつも出す（2027-01-01 持ち主 はい）。すみの文字を自分で決めたセットはその文字、ロゴが右上にある時はロゴだけ
        //   札の分の高さは theme_tv.css .th-named が、どの場面でも同じだけ空ける
        const name = this.nameTag(d) ? this.setName(d, st) : '';
        const top = !hide && d.stage && (name || (d.cornerText && !/^b/.test(d.cornerPos || 'tl')));
        stage.classList.toggle('th-named', !!top);
        if (!hide) want.push(...this.decorAll(d, name));
        const key = JSON.stringify(want);
        if (this._decorKey === key && stage.querySelector(':scope > .th-decor')) return;
        this._decorKey = key;
        stage.querySelectorAll(':scope > .th-decor').forEach(e => e.remove());
        want.forEach(w => {
            const el = document.createElement('div');
            el.className = `th-decor ${w.cls} th-at-${w.pos}`;
            el.innerHTML = w.html;
            stage.appendChild(el);
        });
    },

    applyDefaultDesign: function (container, design) {
        const d = design || { mainBgColor: '#0a0a0a' };
        this.setCinemaShadow(!!d.bgImage);
        // どの場面の背景もここで描く。番組のセットのテーマは、背景の色の上に舞台の柄を敷く（theme_presets.js stageBg）
        //   前は問題・盤・カウントアップの画面だけ別に描いていて、舞台の光が消えていた（2027-01-01）
        container.style.background = d.bgImage ? `center / cover url(${d.bgImage})`
            : (window.App.Themes && window.App.Themes.stageBg(d)) || (!d.mainBgColor || d.mainBgColor === '#0a0a0a' ? 'radial-gradient(circle at center, #1a1a1a 0%, #000000 100%)' : 'none');
        container.style.backgroundColor = d.mainBgColor || '#0a0a0a';
    },

    renderPanelGrid: function (panels) {
        const grid = document.getElementById('viewer-panel-grid');
        if (!grid) return;
        grid.classList.remove('hidden');
        grid.innerHTML = '';
        if (!panels) return;
        panels.forEach((p, i) => {
            const div = document.createElement('div');
            div.className = 'panel-cell';
            if (p === 1) div.classList.add('panel-red');
            else if (p === 2) div.classList.add('panel-green');
            else if (p === 3) div.classList.add('panel-white');
            else if (p === 4) div.classList.add('panel-blue');
            div.textContent = i + 1;
            grid.appendChild(div);
        });
    },

    renderBombGrid: function (cards) {
        const grid = document.getElementById('viewer-bomb-grid');
        if (!grid) return;
        grid.classList.remove('hidden');
        grid.innerHTML = '';
        if (!cards) return;
        cards.forEach((c, i) => {
            const div = document.createElement('div');
            div.className = 'card-item';
            if (c.open) {
                div.classList.add('flipped');
                div.innerHTML = c.type === 1 ? '<span class="card-content card-out">★</span>' : '<span class="card-content card-safe">SAFE</span>';
            } else {
                div.innerHTML = `<span class="card-number">${i + 1}</span>`;
            }
            grid.appendChild(div);
        });
    },

    updateViewerRace: function () {
        const container = document.getElementById('viewer-race-area');
        if (!container) return;
        window.db.ref(`rooms/${this.roomId}/players`).once('value', snap => {
            const players = snap.val() || {};
            container.innerHTML = '';
            const activePlayers = [];
            Object.keys(players).forEach(key => {
                if (players[key].isAlive) activePlayers.push({ name: players[key].name, score: players[key].periodScore || 0 });
            });
            activePlayers.sort((a, b) => b.score - a.score);
            const goal = this.config.passCount || 10;
            activePlayers.forEach(p => {
                const row = document.createElement('div');
                row.className = 'race-lane';
                const percent = Math.min(100, (p.score / goal) * 100);
                row.innerHTML = `
                    <div class="race-name" style="width:15vw; font-size:3vh; font-weight:bold;">${p.name}</div>
                    <div style="flex:1; height:2vh; background:rgba(255,255,255,0.1); border-radius:1vh; margin:0 2vw; position:relative;">
                        <div class="race-bar" style="width:${percent}%; position:absolute; top:0; left:0; height:100%;"></div>
                    </div>
                    <div class="race-score" style="font-size:3vh;">${p.score}</div>
                `;
                container.appendChild(row);
            });
        });
    }
};

document.addEventListener('DOMContentLoaded', () => window.App.Viewer.init());
