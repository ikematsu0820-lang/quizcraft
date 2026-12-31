/* =========================================================
 * auto_host.js — 司会者なしで自動で進める（公開セットの「司会者なしで遊ぶ」）
 *   始めた人の端末が、見えない所で司会者の画面（host_studio.js）を動かし、
 *   本人は解答者として同じ部屋に入る。ほかの人は部屋コード・QR で入る。
 *   使えるのは、解答者が一斉にボタンで答えて自動で判定できる形式だけ（public_sets.js canAuto）。
 *   進み方: 問題を表示 → 全員が答えるか時間切れで締め切り → 解答を表示 → 正解を表示 → 次の問題 … → 最終結果
 *   遊ぶ場所は「スマホだけ」（各自のスマホに問題が出る）。モニターは要らない。
 * ========================================================= */
window.App = window.App || {};

App.AutoHost = {
    active: false,
    // 場面ごとに、次へ進むまでの間（ミリ秒）
    READY: 2500, // 準備画面を見せる長さ
    WAIT: { 1: 1800, 2: 1500, 4: 3500, 5: 4500, other: 3500 },
    DEFAULT_SEC: 20,

    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
    S: function () { return window.App.Studio; },

    start: function (data) {
        const conf = Object.assign({}, data.config || {});
        conf.mode = 'normal';
        // 締め切りが必ず来るように、1問ごとの制限時間を付ける（セットに無ければ20秒）
        if (conf.timeLimitEnabled !== 'on' || conf.timerKind !== 'per_q') {
            conf.timeLimitEnabled = 'on';
            conf.timerKind = 'per_q';
            conf.timeLimitSeconds = parseInt(conf.timeLimitSeconds) > 0 ? parseInt(conf.timeLimitSeconds) : this.DEFAULT_SEC;
        }
        data.config = conf;
        this.sec = parseInt(conf.timeLimitSeconds) || this.DEFAULT_SEC;
        this.afterNext = !!conf.autoNextOnCorrect; // 前にセットへ保存した値があれば、それを最初に
        this.active = true;
        this.started = false;
        this.finished = false;
        window.__qcAutoHost = true;
        this.patchViews();
        this.S().quickStart(data);
        this.title = data.title || '';
        // 部屋ができるのを待って、待合室を出す
        let n = 0;
        const wait = setInterval(() => {
            const code = App.State.currentRoomId;
            if (code || ++n > 50) {
                clearInterval(wait);
                if (!code) { this.stop(); window.App.Ui.showToast('部屋を作れませんでした'); return; }
                window.db.ref(`rooms/${code}/status`).update({ playMode: 'phone', playerMonitor: true, autoHost: true });
                this.renderLobby();
            }
        }, 200);
    },

    // 司会者の画面に切り替わろうとしても、自動で進めている間は出さない
    patchViews: function () {
        const U = window.App.Ui;
        if (U._autoPatched) return;
        U._autoPatched = true;
        const orig = U.showView.bind(U);
        U.showView = (target) => {
            const el = typeof target === 'string' ? document.getElementById(target) : target;
            if (this.active && el && el.id === 'host-control-view') {
                orig(this.started ? U.views.playerGame : document.getElementById('auto-host-view'));
                return;
            }
            orig(target);
        };
    },

    renderLobby: function () {
        let v = document.getElementById('auto-host-view');
        if (!v) {
            v = document.createElement('div');
            v.id = 'auto-host-view';
            v.className = 'view hidden';
            document.body.appendChild(v);
        }
        const code = App.State.currentRoomId;
        const L = window.App.HostLobby || {};
        const url = L.joinUrl ? L.joinUrl() : '';
        const qr = L.qrSvg ? L.qrSvg(url) : '';
        let name = '';
        try { name = localStorage.getItem('qs_player_last_name') || ''; } catch (e) { }
        // 正解のあと — 正解発表を見せる／すぐ次へ（2026-12-14 ルールの配点から、ここへ移した。この遊びの間だけ）
        const afterNext = !!this.afterNext;
        v.innerHTML = `
            <div class="ah-box">
                <div class="ah-top"><button type="button" class="ah-back">やめる</button><span class="ah-tag">司会者なし</span></div>
                <h2 class="ah-title">${this.esc(this.title)}</h2>
                <div class="ah-join">
                    <div><div class="ah-k">部屋コード</div><div class="ah-code">${this.esc(code)}</div></div>
                    ${qr ? `<div class="ah-qr">${qr}</div>` : ''}
                </div>
                <div class="ah-k">参加者 <b class="ah-count">0</b>人</div>
                <div class="ah-players"></div>
                <div class="ah-k">あなたの名前</div>
                <input type="text" id="ah-name" class="modern-input" placeholder="ニックネーム" maxlength="20" value="${this.esc(name)}">
                <div class="ah-k">正解のあと</div>
                <div class="seg-ctl ah-seg" role="radiogroup" aria-label="正解のあと">${[['wait', '正解発表'], ['next', 'すぐ次へ']].map(([val, t]) =>
                    `<button type="button" role="radio" data-v="${val}" aria-checked="${(val === 'next') === afterNext}" class="${(val === 'next') === afterNext ? 'on' : ''}">${t}</button>`).join('')}</div>
                <button type="button" class="ah-go landing-btn btn-player-modern">参加して始める</button>
                <p class="ah-note">1問${this.sec}秒・進行中は開いたまま</p>
            </div>`;
        window.App.Ui.showView(v);
        v.querySelector('.ah-back').onclick = () => this.quit();
        v.querySelector('.ah-go').onclick = () => this.begin();
        v.querySelectorAll('.ah-seg button').forEach(b => {
            b.onclick = () => {
                this.afterNext = b.dataset.v === 'next';
                v.querySelectorAll('.ah-seg button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
            };
        });
        if (this._pl) this._pl.off('value', this._plCb);
        this._pl = window.db.ref(`rooms/${code}/players`);
        // 外す時は自分の受け取り口だけ（off() だけだと、同じ端末の司会者の受け取り口まで外れる）
        this._plCb = this._pl.on('value', s => {
            const names = [];
            s.forEach(c => { const p = c.val(); if (p && p.name) names.push(p.name); });
            const cnt = v.querySelector('.ah-count'); if (cnt) cnt.textContent = names.length;
            const box = v.querySelector('.ah-players'); if (box) box.innerHTML = names.map(n => `<span>${this.esc(n)}</span>`).join('');
        });
    },

    // 自分も解答者として入り、出題を始める
    begin: function () {
        const name = (document.getElementById('ah-name')?.value || '').trim();
        if (!name) { window.App.Ui.showToast('名前を入れてください'); return; }
        try { localStorage.setItem('qs_player_last_name', name); } catch (e) { }
        const code = App.State.currentRoomId;
        const ri = document.getElementById('room-code-input');
        const ni = document.getElementById('player-name-input');
        if (ri) ri.value = code;
        if (ni) ni.value = name;
        document.getElementById('join-room-btn')?.click();
        this.started = true;
        this.renderBar();
        this._last = { key: null, at: Date.now() };
        // 1人で始めても確かめを出さない（0人の確かめは司会者向け）
        this.S()._zeroStartOk = true;
        setTimeout(() => { if (this.active) this._tick = setInterval(() => this.tick(), 400); }, 1200);
    },

    main: function () { return document.getElementById('console-btn-phase-main') || document.getElementById('btn-phase-main'); },

    tick: function () {
        if (!this.active) return;
        const S = this.S();
        const btn = this.main();
        // 司会者に聞く確かめが出たら、そのまま進める
        const dlg = document.querySelector('.qd-ok');
        if (dlg && dlg.offsetParent) { dlg.click(); return; }
        // 解答者の画面を出したままにする
        const hv = document.getElementById('host-control-view');
        const pv = window.App.Ui.views.playerGame;
        if (pv && pv.classList.contains('hidden') && (!hv || !hv.classList.contains('hidden') || document.getElementById('auto-host-view')?.classList.contains('hidden') === false)) window.App.Ui.showView(pv);
        if (!btn) return;
        const label = (btn.textContent || '').trim();
        if (label === '終える') { this.finish(); return; }
        const step = S.currentStepId;
        const key = `${App.State.currentQIndex}:${step}:${label}`;
        if (key !== this._last.key) { this._last = { key, at: Date.now() }; }
        if (step === 2) {
            // 受付中は、締め切られる（全員が答える・時間切れ）まで待つ
            const st = this._status || {};
            if (st.step !== 'closed') { this.watchStatus(); return; }
        }
        let wait = step === 0 ? (S._ready ? this.READY : 300) : // 参加の画面 → 準備画面（少し見せる）→ 第1問
            (this.WAIT[step] || this.WAIT.other);
        // 解説の画面は、読み終わるまで（reveal.js noteMs）
        if (S.noteShowing && S.noteShowing()) wait = window.App.Reveal.noteMs((App.Data.studioQuestions || [])[App.State.currentQIndex]);
        // 「正解したらすぐ次へ」: 正解を見せる段階は短く
        if (this.afterNext && (step === 4 || step === 5)) wait = 900;
        // 配点「賭ける」: 全員が賭けるまで待つ（最長15秒）
        if (step === 1 && S.isBetting && S.isBetting()) {
            const ps = Object.values(App.Data.players || {}).filter(p => p && p.isAlive !== false && !p.cleared);
            wait = ps.length && ps.every(p => S.betOf(p) !== null) ? 1200 : 15000;
        }
        if (Date.now() - this._last.at < wait) return;
        if (btn.disabled || btn.classList.contains('hidden')) return;
        this._last.at = Date.now() + 600; // 押した直後に重ねて押さない
        btn.click();
    },

    watchStatus: function () {
        const code = App.State.currentRoomId;
        if (this._stRef && this._stCode === code) return;
        if (this._stRef) this._stRef.off('value', this._stCb);
        this._stCode = code;
        this._stRef = window.db.ref(`rooms/${code}/status`);
        this._stCb = this._stRef.on('value', s => { this._status = s.val() || {}; });
    },

    renderBar: function () {
        document.getElementById('ah-bar')?.remove();
        const bar = document.createElement('div');
        bar.id = 'ah-bar';
        bar.innerHTML = `<span class="ah-bar-t">自動で進行中・部屋 <b>${this.esc(App.State.currentRoomId)}</b></span><button type="button" class="ah-bar-quit">やめる</button>`;
        document.body.appendChild(bar);
        bar.querySelector('.ah-bar-quit').onclick = () => this.quit();
    },

    finish: function () {
        if (this.finished) return;
        this.finished = true;
        clearInterval(this._tick);
        const bar = document.getElementById('ah-bar');
        if (bar) {
            bar.innerHTML = '<span class="ah-bar-t">おしまい</span><button type="button" class="ah-bar-quit">メニューに戻る</button>';
            bar.querySelector('.ah-bar-quit').onclick = () => this.stop(true);
        }
    },

    quit: async function () {
        if (!this.finished) {
            const ok = await window.App.Dialog.confirm('自動の進行をやめて、部屋を閉じますか？参加している人も遊べなくなります。', { title: 'やめる', ok: 'やめる', cancel: '続ける', danger: true });
            if (!ok) return;
        }
        this.stop(true);
    },

    stop: function (toMenu) {
        const code = App.State.currentRoomId;
        this.active = false;
        this.started = false;
        window.__qcAutoHost = false;
        clearInterval(this._tick);
        if (this._pl) { this._pl.off('value', this._plCb); this._pl = null; }
        if (this._stRef) { this._stRef.off('value', this._stCb); this._stRef = null; }
        document.getElementById('ah-bar')?.remove();
        try { this.S().clearTimeLimit(); } catch (e) { }
        if (code) window.db.ref(`rooms/${code}/status`).update({ step: 'host_ended', autoHost: null }).catch(() => { });
        App.State.currentRoomId = null;
        if (toMenu && window.App.Dashboard) window.App.Dashboard.enter();
    },
};
