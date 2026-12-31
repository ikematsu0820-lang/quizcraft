/* =========================================================
 * host_lobby.js — 司会者の「待合室」（第1問を始める前の画面）
 *
 * 始まる前に要るのは「人を集める」ことだけなので、その間は
 *   部屋コード（大きく）・QR・招待リンク・入ってきた参加者・今回の遊び方・戻る
 * だけを出し、判定ボタン・解答ボード・問題／正解の枠・上の帯は隠す
 * （#host-control-view.hl-before — style_host.css）。
 * テストプレイ（部屋コードが TEST-…）でも同じ画面。ただし部屋コード・招待リンク・QR は出さない（2026-12-21 持ち主の指示）。
 * =======================================================*/
window.App = window.App || {};

App.HostLobby = {
    _timer: null,

    S: function () { return window.App.Studio || {}; },
    isTest: function () { return /^TEST-/.test(String(App.State.currentRoomId || '')); },

    // 第1問を始める前か（タイトル表示中・順番決め中も「前」）
    isBefore: function () {
        const S = this.S();
        if (!App.State.currentRoomId) return false;
        if ((App.State.currentPeriodIndex || 0) !== 0 || (App.State.currentQIndex || 0) !== 0) return false;
        // 「番組を開始」を押す前（セットを読み込んだだけ）でも、部屋コード・QR・招待リンクを出す（人を集めたいのはこの時）
        const loaded = (App.Data.studioQuestions && App.Data.studioQuestions.length) || (App.Data.periodPlaylist && App.Data.periodPlaylist.length && document.getElementById('studio-loader-ui')?.classList.contains('hidden'));
        if (!loaded) return false;
        return !!S.inPreSetup || S.currentStepId === 0 || S.currentStepId === null || S.currentStepId === undefined;
    },

    joinUrl: function () {
        return `${window.location.origin}${window.location.pathname}?room=${App.State.currentRoomId}`;
    },

    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },

    qrSvg: function (text) {
        if (typeof qrcode === 'undefined') return '';
        try {
            const qr = qrcode(0, 'M');
            qr.addData(text);
            qr.make();
            return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
        } catch (e) { return ''; }
    },

    // 「モニター」の行の右: つないだ番号（まだなら「番号でつなぐ」）
    renderMon: function () {
        const v = document.querySelector('#host-lobby .hl-mon-v');
        if (!v) return;
        const n = window.App.MonitorPair ? window.App.MonitorPair.links()[0] : null;
        // 閉じているモニターは「未接続」（前は番号だけ出て、つながって見えた 2026-12-31）
        const paint = (on) => {
            const el = document.querySelector('#host-lobby .hl-mon-v');
            if (!el) return;
            el.textContent = !n ? '番号でつなぐ' : on === false ? `${n} 未接続` : n;
            el.classList.toggle('on', !!n && on === true);
        };
        if (n) window.App.MonitorPair.watch(n, paint);
        else { if (window.App.MonitorPair) window.App.MonitorPair.unwatch(); paint(false); }
    },

    // 状態に合わせて出し入れ（setStep などのあとに呼ばれる）
    sync: function () {
        const view = document.getElementById('host-control-view');
        if (!view) return;
        const on = this.isBefore();
        view.classList.toggle('hl-before', on);
        if (!on) {
            document.getElementById('host-lobby')?.remove();
            if (window.App.MonitorPair) window.App.MonitorPair.unwatch();
            if (this._timer) { clearInterval(this._timer); this._timer = null; }
            return;
        }
        this.render();
        if (!this._timer) this._timer = setInterval(() => { if (this.isBefore()) this.renderPlayers(); else this.sync(); }, 1000);
    },

    render: function () {
        const main = document.querySelector('#host-control-view .simple-studio-main');
        if (!main) return;
        let box = document.getElementById('host-lobby');
        const code = App.State.currentRoomId;
        const key = code + (this.started() ? ':s' : ':b');
        if (box && box.dataset.code === key) { this.renderPlayers(); this.renderHint(); this.renderSet(); return; }
        if (!box) { box = document.createElement('div'); box.id = 'host-lobby'; main.prepend(box); }
        box.dataset.code = key;
        // 作り直したので参加者の欄も書き直す（前は名前が変わらないと書き直さず、「番組を開始」の後に 0人 のままになっていた）
        box._names = null;
        const conf = this.conf();
        const pl0 = (App.Data.periodPlaylist || [])[0] || {};
        const title = conf.periodTitle || (this.started() ? '' : pl0.title) || '';
        const guide = conf.playerGuide || '';
        // 競馬は遊び方を札で（長い文の窓を開かずに見える — 2026-12-29 持ち主 ダービーの点検 10）
        const RPg = window.App.RankPick;
        const chips = RPg && RPg.guideChips ? RPg.guideChips(conf, App.Data.studioQuestions || []) : null;
        box.innerHTML = `
            <div class="hl-top">
                ${this.isTest() ? '' : '<button type="button" class="hl-back">‹ 戻る</button>'}
                <div class="hl-title">${this.isTest() ? '<span class="hl-tag">リハーサル</span>' : ''}${this.esc(title)}</div>
            </div>
            ${this.isTest() ? '' : `<div class="hl-join">
                <div class="hl-code-wrap">
                    <div class="hl-k">部屋コード</div>
                    <button type="button" class="hl-code" title="押すとコピー">${this.esc(code)}</button>
                    <button type="button" class="hl-share">招待リンクを送る</button>
                </div>
                <div class="hl-qr">${this.qrSvg(this.joinUrl())}</div>
            </div>`}
            <div class="hl-sec">
                <div class="hl-k">参加者 <b class="hl-count">0</b>人</div>
                <div class="hl-players"></div>
            </div>
            ${chips ? `<div class="hl-sec"><div class="hl-k">今回の遊び方</div><div class="hl-rules">${chips.map(t => `<span class="hl-p">${this.esc(t)}</span>`).join('')}</div></div>` : guide ? `<div class="hl-sec"><button type="button" class="hl-guide-link"><span>今回の遊び方</span><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></button></div>` : ''}
            <div class="hl-sec hl-set"></div>
            <div class="hl-sec hl-place">
                <div class="hl-k">プレイ環境</div>
                <div class="hl-seg" role="radiogroup">
                    <button type="button" role="radio" data-place="venue">モニターあり</button>
                    <button type="button" role="radio" data-place="phone">スマホのみ</button>
                </div>
                <button type="button" class="hl-guide-link hl-mon"><span>モニター</span><em class="hl-mon-v"></em><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></button>
                <label class="hl-pmon hl-sfx"><span>モニターの効果音</span><input type="checkbox" class="hl-sfx-chk" checked></label>
                <label class="hl-pmon hl-ttl"><span>タイトル</span><input type="checkbox" class="hl-ttl-chk" checked></label>
            </div>
            <p class="hl-hint"></p>`;
        // リハーサルは下の帯の「終える」1つで終える（上にも出ていて、終え方が2つあった 2026-12-24 確認 40）
        const back = box.querySelector('.hl-back');
        if (back) back.onclick = () => this.back();
        // テストは仮の参加者で試すので、部屋コード・招待リンク・QR は出さない（2026-12-21 持ち主の指示）
        const codeBtn = box.querySelector('.hl-code');
        if (codeBtn) codeBtn.onclick = () => this.copy(code, '部屋コードをコピーしました');
        const shareBtn = box.querySelector('.hl-share');
        if (shareBtn) shareBtn.onclick = () => this.share();
        // 遊び方は長い文なので、押した時だけ出す（2026-12-11 持ち主の希望）
        const gl = box.querySelector('.hl-guide-link:not(.hl-mon)');
        if (gl) gl.onclick = () => window.App.Dialog.alert(this.conf().playerGuide || guide, /* 待合室で変えたルールの文で */ { title: '今回の遊び方', ok: '閉じる' });
        box.querySelector('.hl-players').onclick = (e) => { if (e.target.closest('.hl-how')) this.howToJoin(); };
        // 遊ぶ場所: 会場（モニターあり）／スマホだけ — 出題のたびに待合室で選ぶ（持ち主と決めた）
        //   status.playMode … 'phone' ならスマホだけ（解答者のスマホにモニターと同じ画面・音もスマホ）。無ければ会場
        //   status.playerMonitor … 前からある「スマホにモニターを映す」の印（スマホだけの時に付ける）
        //   status.monitorSfx … false ならモニターから効果音を鳴らさない
        const seg = box.querySelector('.hl-seg');
        const sfx = box.querySelector('.hl-sfx-chk');
        const paint = (place, sfxOn) => {
            seg.querySelectorAll('[data-place]').forEach(b => { const on = b.dataset.place === place; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
            box.querySelector('.hl-sfx').classList.toggle('hidden', place !== 'venue');
            box.querySelector('.hl-mon')?.classList.toggle('hidden', place !== 'venue');
            if (sfx) sfx.checked = sfxOn !== false;
        };
        window.db.ref(`rooms/${code}/status`).once('value', s => {
            const st = s.val() || {};
            paint(st.playMode === 'phone' || st.playerMonitor ? 'phone' : 'venue', st.monitorSfx);
        });
        seg.querySelectorAll('[data-place]').forEach(b => {
            b.onclick = () => {
                const phone = b.dataset.place === 'phone';
                window.db.ref(`rooms/${code}/status`).update({ playMode: phone ? 'phone' : null, playerMonitor: phone ? true : null });
                paint(b.dataset.place, sfx ? sfx.checked : true);
            };
        });
        // 会場のPCのモニターを番号でつなぐ（monitor_pair.js — 2026-12-26 持ち主と決めた）
        const mon = box.querySelector('.hl-mon');
        if (mon) mon.onclick = () => { if (window.App.MonitorPair) window.App.MonitorPair.ask(); };
        this.renderMon();
        if (sfx) sfx.onchange = () => window.db.ref(`rooms/${code}/status`).update({ monitorSfx: sfx.checked ? null : false });
        // タイトル: 外すと、モニターの待合室の画面に題名を出さない（部屋コード・QR・参加者はそのまま 2026-12-25 持ち主）
        //   status.titleOff … true なら出さない。この端末で前に選んだ方を覚えておく
        const ttl = box.querySelector('.hl-ttl-chk');
        if (ttl) {
            let off = false; try { off = localStorage.getItem('qc_title_off') === '1'; } catch (e) { }
            ttl.checked = !off;
            if (off) window.db.ref(`rooms/${code}/status`).update({ titleOff: true });
            ttl.onchange = () => {
                try { localStorage.setItem('qc_title_off', ttl.checked ? '0' : '1'); } catch (e) { }
                window.db.ref(`rooms/${code}/status`).update({ titleOff: ttl.checked ? null : true });
            };
        }
        this.renderPlayers();
        this.renderHint();
        this.renderSet();
    },

    // このセット: 早押しの「誤答者」「ほかの人」と「最初の番号」— その回だけ変える（セットに保存したルールは書き換えない）
    //   同じ部屋で点数を引き継いで次のセットへ進んだ時は、前のセットの値で始まる（host_studio.js setupPeriod の carryNext 2026-12-30 持ち主）
    renderSet: function () {
        const sec = document.querySelector('#host-lobby .hl-set');
        if (!sec) return;
        const rows = this.started() ? this.setRows(App.Data.currentConfig || {}) : [];
        const sig = JSON.stringify(rows.map(r => [r.k, r.v]));
        if (sec.dataset.sig === sig) return;
        sec.dataset.sig = sig;
        sec.classList.toggle('hidden', !rows.length);
        if (!rows.length) { sec.innerHTML = ''; return; }
        const chev = '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
        sec.innerHTML = '<div class="hl-k">このセット</div>' + rows.map(r => `<button type="button" class="hl-guide-link hl-set-row" data-k="${r.k}"><span>${this.esc(r.label)}</span><em>${this.esc(r.v)}</em>${chev}</button>`).join('');
        sec.querySelectorAll('.hl-set-row').forEach(b => { b.onclick = () => this.pickSet(b.dataset.k); });
    },
    // 誤答者の選べる物（ルールの画面と同じ — host_config.js BUZZ_PENALTIES、連想は「次のヒントで復活」も）
    penOpts: function (conf) {
        const C = window.App.Config;
        const act = conf.buzzWrongAction === 'end' ? 'end' : 'next';
        const base = (C && C.BUZZ_PENALTIES && (C.BUZZ_PENALTIES[act] || C.BUZZ_PENALTIES.next)) || [];
        const assoc = act === 'next' && (App.Data.studioQuestions || []).some(q => /^assoc/.test((q && q.type) || ''));
        return assoc ? base.concat([{ v: 'hint', t: '次のヒントで復活' }]) : base;
    },
    penNow: function (conf) {
        const opts = this.penOpts(conf);
        if (conf.assocRetry === 'hint' && opts.some(o => o.v === 'hint')) return 'hint';
        const v = conf.buzzPenalty === 'reset_all' ? 'none' : (conf.buzzPenalty || 'otetski');
        return opts.some(o => o.v === v) ? v : ((opts[0] || {}).v || v);
    },
    requeueNow: function (conf) { return (conf.buzzRequeue === 'reset' || conf.buzzPenalty === 'reset_all') ? 'reset' : 'keep'; },
    REQUEUE: [{ v: 'keep', t: '押した順のまま' }, { v: 'reset', t: '全員押し直し' }],
    setRows: function (conf) {
        const rows = [];
        if (conf.mode === 'buzz') {
            const pen = this.penNow(conf);
            rows.push({ k: 'pen', label: '誤答者', v: (this.penOpts(conf).find(o => o.v === pen) || {}).t || '' });
            if (conf.buzzWrongAction !== 'end') rows.push({ k: 'req', label: 'ほかの人', v: (this.REQUEUE.find(o => o.v === this.requeueNow(conf)) || {}).t });
        }
        rows.push({ k: 'num', label: '最初の番号', v: `第${(Number(conf.qNumBase) || 0) + 1}問` });
        return rows;
    },
    pickSet: async function (k) {
        const D = window.App.Dialog;
        const conf = App.Data.currentConfig || {};
        if (!D || !this.started()) return;
        const choose = (title, opts, now) => D.choose('', opts.map(o => ({ label: o.t, value: o.v, kind: o.v === now ? 'now' : 'plain' })), { title, list: true });
        if (k === 'pen') {
            const v = await choose('誤答者', this.penOpts(conf), this.penNow(conf));
            if (v === null || v === undefined) return;
            const patch = { buzzPenalty: v === 'hint' ? 'otetski' : v };
            if (v === 'hint' || conf.assocRetry === 'hint') patch.assocRetry = v === 'hint' ? 'hint' : 'end';
            if (patch.buzzPenalty === 'time_ban' && !conf.buzzPenaltyTime) patch.buzzPenaltyTime = 3;
            if (patch.buzzPenalty === 'rest' && !conf.buzzRestCount) patch.buzzRestCount = 1;
            this.applySet(patch);
        } else if (k === 'req') {
            const v = await choose('ほかの人', this.REQUEUE, this.requeueNow(conf));
            if (v === null || v === undefined) return;
            this.applySet(conf.buzzPenalty === 'reset_all' ? { buzzPenalty: 'none', buzzRequeue: v } : { buzzRequeue: v });
        } else if (k === 'num') {
            const cont = Number(this.S()._contBase) || 0;
            const now = Number(conf.qNumBase) || 0;
            const opts = (cont ? [{ v: cont, t: `第${cont + 1}問（前のセットの続き）` }] : []).concat([{ v: 0, t: '第1問' }], now && now !== cont ? [{ v: now, t: `第${now + 1}問` }] : [], [{ v: 'other', t: 'ほかの番号' }]); // 「ほかの番号」で決めた番号も1行で
            let v = await choose('最初の番号', opts, now);
            if (v === null || v === undefined) return;
            if (v === 'other') {
                const n = await D.number('第何問から', String(now + 1), { title: '最初の番号', min: 1, max: 999 });
                if (n === null || n === undefined) return;
                v = Math.max(1, Math.round(n)) - 1;
            }
            this.applySet({ qNumBase: v });
        }
    },
    // その回だけ変える: 司会者の設定・部屋の設定・遊び方・始めるボタンの番号をそろえる
    applySet: function (patch) {
        const conf = App.Data.currentConfig;
        const code = App.State.currentRoomId;
        if (!conf || !code) return;
        Object.assign(conf, patch);
        const RE = window.App.RuleEngine;
        if (RE && RE.playerGuide) conf.playerGuide = RE.playerGuide(conf, App.Data.studioQuestions);
        window.db.ref(`rooms/${code}/config`).update(Object.assign({}, patch, { playerGuide: conf.playerGuide || null }));
        if ('qNumBase' in patch) {
            window.db.ref(`rooms/${code}/status`).update({ qNumBase: patch.qNumBase || null });
            const pc = document.getElementById('btn-phase-main');
            if (pc && /^第\d+問 開始$/.test(pc.textContent.trim())) { pc.textContent = `第${this.S().qNo()}問 開始`; if (this.S().syncMainButton) this.S().syncMainButton(); }
            try { const S = this.S(); if (window.App.HostConsole && typeof S.currentStepId === 'number') window.App.HostConsole.updateProgress(S.currentStepId); } catch (e) { /* noop */ }
        }
        this.renderSet();
    },

    renderPlayers: function () {
        const box = document.getElementById('host-lobby');
        if (!box) return;
        const ps = Object.values(App.Data.players || {});
        const names = ps.map(p => p.name || '---');
        const key = names.join('\u0001');
        if (box._names === key) return;
        box._names = key;
        box.querySelector('.hl-count').textContent = ps.length;
        box.querySelector('.hl-players').innerHTML = ps.length
            ? names.map(n => `<span class="hl-p">${this.esc(n)}</span>`).join('')
            // リハーサルは解答者がすぐ入るので、空の時の文は出さない（数秒「まだ参加者がいません」と出ていた 2026-12-24 確認 40）
            : (this.isTest() ? '' : `<span class="hl-empty"><button type="button" class="hl-how">参加方法</button></span>`);
        this.renderHint();
    },

    // 参加者向けの説明（ロビーをすっきりさせるため、押したときだけ出す）
    howToJoin() {
        window.App.Dialog.alert(
            '参加者は、次のどれかで参加できます。\n\n' +
            '・スマホのカメラでQRコードを読み取る\n' +
            '・参加画面を開いて部屋コードを入力する\n' +
            '・「招待リンクを送る」で届いたリンクを開く\n\n' +
            '参加すると、ここに名前が並びます。',
            { title: '参加方法' });
    },

    // 「番組を開始」を押したか（押す前は読み込んだセットの設定を見る — 前のセットの設定が残っていることがある）
    started: function () { return !!(App.Data.studioQuestions && App.Data.studioQuestions.length); },
    conf: function () { return (this.started() ? App.Data.currentConfig : (((App.Data.periodPlaylist || [])[0] || {}).config)) || {}; },

    renderHint: function () {
        const el = document.querySelector('#host-lobby .hl-hint');
        if (!el) return;
        // 始める前の案内はボタンの真上（host_console.js updateNext）だけ — ここに同じ事を重ねない
        el.classList.toggle('hidden', !this.started());
        if (!this.started()) { el.textContent = ''; return; }
        const mode = (App.Data.currentConfig || {}).mode;
        const n = Object.keys(App.Data.players || {}).length;
        // 「全員そろったら…」の案内はやめた（言わなくても分かる 2026-12-19 持ち主）。順番を決める形だけ残す
        const txt = (mode === 'turn' || mode === 'solo')
            ? (n ? '' // 順番の箱の見出しと同じ事になるので出さない（2026-12-20 16時）
                : '参加者が入るのを待っています')
            : '';
        el.textContent = txt;
        if (!txt) el.classList.add('hidden');
    },

    copy: function (text, msg) {
        const done = () => App.Ui.showToast(msg);
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, done);
        else done();
    },

    share: function () {
        const url = this.joinUrl();
        const text = `クイズに参加してください\n部屋コード: ${App.State.currentRoomId}`;
        if (navigator.share) navigator.share({ title: 'クイズに参加', text, url }).catch(() => {});
        else this.copy(url, '招待リンクをコピーしました');
    },

    back: function () {
        if (this.isTest()) {
            const T = window.App.TestNav;
            if (T) { T.end(); return; }
        }
        document.getElementById('host-close-studio-btn-simple')?.click();
    },

    // App.Studio の画面が切り替わる所のあとで sync する
    init: function () {
        const S = window.App.Studio;
        if (!S || S._lobbyHooked) return;
        S._lobbyHooked = true;
        ['setStep', 'showPreQuizSetup', 'setupPeriod', 'enterHostMode', 'goNext'].forEach(n => {
            const orig = S[n];
            if (typeof orig !== 'function') return;
            S[n] = function () {
                const r = orig.apply(this, arguments);
                try { App.HostLobby.sync(); } catch (e) { console.warn(e); }
                return r;
            };
        });
    },
};

document.addEventListener('DOMContentLoaded', () => App.HostLobby.init());
