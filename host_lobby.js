/* =========================================================
 * host_lobby.js — 司会者の「待合室」（第1問を始める前の画面）
 *
 * 並びは、どの形式でも同じ（2027-01-01 持ち主が案Aを選んだ）:
 *   戻る・題名 → 部屋コードとQR → 参加者（残りの高さ全部。人が入っても下は動かない。空いている所は小さな点）
 *   → 1つの面に3行（モニターあり／スマホのみ・モニター・配点とルール）→ 下の帯の進行ボタン
 *   効果音とタイトルは「モニター」のシート、その回だけ変える「誤答者」「ほかの人」は「配点とルール」のシートの中。
 *   答える順番は進行ボタン「順番を決める」から（host_studio.js renderTurnOrderSetup）。設定を足す時も、この3行は増やさずシートの中へ。
 *   金は、これからやる所（部屋コード・未接続・進行ボタン）だけ。済んだら灰色。
 * 判定ボタン・解答ボード・問題／正解の枠・上の帯は隠す（#host-control-view.hl-before — host_shell.css・style_host.css）。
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

    CHEV: '<svg class="hl-chev" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>',
    // 行（待合室の面と「モニター」のシートで同じ部品）: 名前が左、値と › ・スイッチが右
    row: function (cls, label) { return `<button type="button" class="hl-row ${cls}"><span>${label}</span><em></em>${this.CHEV}</button>`; },
    sw: function (cls, label) { return `<label class="hl-row ${cls}"><span>${label}</span><input type="checkbox" class="${cls}-chk"></label>`; },

    // この部屋を映しているモニターがあるか。番号は出さない（前につないだ番号が、今の番号に見えた 2027-01-01 持ち主）
    //   待合室の行は「未接続」、シートの行は「番号でつなぐ」。つながったらどちらも灰色の「接続中」
    renderMon: function () {
        const room = App.State.currentRoomId;
        if (!document.querySelector('#host-lobby .hl-mon') || !window.App.MonitorPair || !room) return;
        window.App.MonitorPair.watch(room, (on) => {
            this._monOn = on;
            this.paintMon();
        });
    },
    paintMon: function () {
        [['#host-lobby .hl-mon em', '未接続'], ['.hl-sheet .hl-link em', '番号でつなぐ']].forEach(([sel, off]) => {
            const el = document.querySelector(sel);
            if (!el) return;
            el.textContent = this._monOn ? '接続中' : off;
            el.classList.toggle('need', !this._monOn);
        });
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
        if (box && box.dataset.code === key) { this.renderPlayers(); return; }
        if (!box) { box = document.createElement('div'); box.id = 'host-lobby'; main.prepend(box); }
        box.dataset.code = key;
        // 作り直したので参加者の欄も書き直す（前は名前が変わらないと書き直さず、「番組を開始」の後に 0人 のままになっていた）
        box._names = null;
        const conf = this.conf();
        const pl0 = (App.Data.periodPlaylist || [])[0] || {};
        const title = conf.periodTitle || (this.started() ? '' : pl0.title) || '';
        box.innerHTML = `
            <div class="hl-top">
                ${this.isTest() ? '' : '<button type="button" class="hl-back" aria-label="戻る"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 6-6 6 6 6"/></svg></button>'}
                <div class="hl-title">${this.isTest() ? '<span class="hl-tag">リハーサル</span>' : ''}${this.esc(title)}</div>
            </div>
            ${this.joinHtml()}
            <div class="hl-who">
                <div class="hl-who-h"><span>参加者</span><b class="hl-count">0</b><button type="button" class="hl-order hidden"></button></div>
                <div class="hl-players"></div>
            </div>
            <div class="hl-card">
                <div class="hl-seg" role="radiogroup" aria-label="遊ぶ場所">
                    <button type="button" role="radio" data-place="venue">モニターあり</button>
                    <button type="button" role="radio" data-place="phone">スマホのみ</button>
                </div>
                ${this.row('hl-mon', 'モニター')}
                ${this.sw('hl-ttl', 'タイトル')}
                ${this.started() ? this.row('hl-rule', window.App.RuleCard.NAME) : ''}
            </div>`;
        // リハーサルは下の帯の「終える」1つで終える（上にも出ていて、終え方が2つあった 2026-12-24 確認 40）
        const back = box.querySelector('.hl-back');
        if (back) back.onclick = () => this.back();
        this.wireJoin(box);
        // 本番中の「？」と同じ配点とルール（rule_card.js）。その回だけ変える行もその中に
        const rule = box.querySelector('.hl-rule');
        if (rule) rule.onclick = () => window.App.RuleCard.open({ edit: () => this.setRows(App.Data.currentConfig || {}), pick: (k) => this.pickSet(k) });
        // 遊ぶ場所: 会場（モニターあり）／スマホだけ — 出題のたびに待合室で選ぶ（持ち主と決めた）
        //   status.playMode … 'phone' ならスマホだけ（解答者のスマホにモニターと同じ画面・音もスマホ）。無ければ会場
        //   status.playerMonitor … 前からある「スマホにモニターを映す」の印（スマホだけの時に付ける）
        const seg = box.querySelector('.hl-seg');
        const paint = (place) => {
            seg.querySelectorAll('[data-place]').forEach(b => { const on = b.dataset.place === place; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
            // スマホのみの時は、モニターの行の場所に「タイトル」（行の数を変えない）
            box.querySelector('.hl-mon').classList.toggle('hidden', place !== 'venue');
            box.querySelector('.hl-ttl').classList.toggle('hidden', place === 'venue');
        };
        paint('venue');
        window.db.ref(`rooms/${code}/status`).once('value', s => {
            const st = s.val() || {};
            this._sfxOff = st.monitorSfx === false;
            paint(st.playMode === 'phone' || st.playerMonitor ? 'phone' : 'venue');
        });
        seg.querySelectorAll('[data-place]').forEach(b => {
            b.onclick = () => {
                const phone = b.dataset.place === 'phone';
                window.db.ref(`rooms/${code}/status`).update({ playMode: phone ? 'phone' : null, playerMonitor: phone ? true : null });
                paint(b.dataset.place);
            };
        });
        box.querySelector('.hl-mon').onclick = () => this.openMon();
        this.renderMon();
        if (this.titleOff()) window.db.ref(`rooms/${code}/status`).update({ titleOff: true });
        this.wireTitle(box);
        this.renderPlayers();
    },

    // 「モニター」のシート: 接続・効果音・タイトル
    openMon: function () {
        const code = App.State.currentRoomId;
        if (!code || document.querySelector('.hl-sheet')) return;
        const ov = document.createElement('div');
        ov.className = 'qd-ov';
        ov.innerHTML = `<div class="qd-box hl-sheet" role="dialog" aria-modal="true" aria-label="モニター"><p class="qd-title">モニター</p>${this.row('hl-link', '接続')}${this.sw('hl-sfx', '効果音')}${this.sw('hl-ttl', 'タイトル')}<div class="qd-btns qd-col"><button type="button" class="qd-btn qd-cancel">閉じる</button></div></div>`;
        const close = () => window.App.Sheet.hide(ov);
        ov.querySelector('.qd-cancel').onclick = close;
        // 会場のPCのモニターを番号でつなぐ（monitor_pair.js — 2026-12-26 持ち主と決めた）
        ov.querySelector('.hl-link').onclick = () => { if (window.App.MonitorPair) window.App.MonitorPair.ask(); };
        // status.monitorSfx … false ならモニターから効果音を鳴らさない
        const sfx = ov.querySelector('.hl-sfx-chk');
        sfx.checked = !this._sfxOff;
        sfx.onchange = () => { this._sfxOff = !sfx.checked; window.db.ref(`rooms/${code}/status`).update({ monitorSfx: sfx.checked ? null : false }); };
        this.wireTitle(ov);
        window.App.Sheet.show(ov, close);
        this.paintMon();
    },
    // タイトル: 外すと、モニターの待合室の画面に題名を出さない（部屋コード・QR・参加者はそのまま 2026-12-25 持ち主）
    //   status.titleOff … true なら出さない。この端末で前に選んだ方を覚えておく
    titleOff: function () { try { return localStorage.getItem('qc_title_off') === '1'; } catch (e) { return !!this._ttlOff; } },
    wireTitle: function (root) {
        const el = root.querySelector('.hl-ttl-chk');
        el.checked = !this.titleOff();
        el.onchange = () => {
            this._ttlOff = !el.checked;
            try { localStorage.setItem('qc_title_off', el.checked ? '0' : '1'); } catch (e) { }
            window.db.ref(`rooms/${App.State.currentRoomId}/status`).update({ titleOff: el.checked ? null : true });
            document.querySelectorAll('.hl-ttl-chk').forEach(x => { x.checked = el.checked; }); // 待合室とシートの両方にある
        };
    },

    // このセット: 早押しの「誤答者」「ほかの人」— その回だけ変える（セットに保存したルールは書き換えない）。早押しでない時は出さない
    //   問題の番号は選ばせない（点数を引き継いだ時だけ、前のセットの続きになる。2027-01-01 持ち主「その機能いらないかも」）
    //   同じ部屋で点数を引き継いで次のセットへ進んだ時は、前のセットの値で始まる（host_studio.js setupPeriod の carryNext 2026-12-30 持ち主）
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
        const rows = [], D = window.App.Deck;
        const RE = window.App.RuleEngine, qs = App.Data.studioQuestions || [];
        if (RE.can('buzzWrong', RE.context(conf, qs)).ok || (D.on(conf) && (App.Data.studioQuestions || []).some(q => D.kind(q) === 'buzz'))) { // フリーは、早押しの画面が1枚でもあれば
            const pen = this.penNow(conf);
            rows.push({ k: 'pen', label: '誤答者', v: (this.penOpts(conf).find(o => o.v === pen) || {}).t || '' });
            if (conf.buzzWrongAction !== 'end') rows.push({ k: 'req', label: 'ほかの人', v: (this.REQUEUE.find(o => o.v === this.requeueNow(conf)) || {}).t });
        }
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
        }
    },
    // その回だけ変える: 司会者の設定・部屋の設定・遊び方をそろえる
    applySet: function (patch) {
        const conf = App.Data.currentConfig;
        const code = App.State.currentRoomId;
        if (!conf || !code) return;
        Object.assign(conf, patch);
        window.App.RuleCard.stamp(conf, App.Data.studioQuestions);
        window.db.ref(`rooms/${code}/config`).update(Object.assign({}, patch, { ruleTiles: conf.ruleTiles }));
    },

    // 答える順番（決まっている時だけ）— { ids, solo, open } 。番号と右の「順番」に使う。順番の決め方は host_studio.js と rank_pick.js の物を読むだけ
    order: function () {
        const S = this.S(), R = window.App.RankPick, mode = (App.Data.currentConfig || {}).mode;
        if (this.started() && (mode === 'turn' || mode === 'solo')) return S.isTurnOrderConfirmed ? { ids: S.turnOrder, solo: mode === 'solo', open: () => S.openTurnSetup() } : null;
        const ids = R && R.hbLobbyIds ? R.hbLobbyIds() : null;
        return ids && ids.length ? { ids, open: () => R.hbOpenOrder() } : null;
    },
    renderPlayers: function () {
        const box = document.getElementById('host-lobby');
        if (!box) return;
        const ps = App.Data.players || {}, O = this.order(), rank = O ? O.ids.filter(id => ps[id]) : [];
        const ids = O && !O.solo ? rank.concat(Object.keys(ps).filter(id => !rank.includes(id))) : Object.keys(ps);
        const list = ids.map(id => ({ name: ps[id].name || '---', no: O && !O.solo ? rank.indexOf(id) + 1 : 0, on: !!(O && O.solo && rank[0] === id) }));
        const key = JSON.stringify([list, O && !!O.solo]);
        if (box._names === key) return;
        const el = box.querySelector('.hl-players'), more = list.length > (box._n || 0);
        box._names = key;
        box._n = list.length;
        box.querySelector('.hl-count').textContent = list.length;
        // 長い名前は切らずに小さく2行で（全角7字から）。もっと長ければ2人分の幅（全角13字から）
        const wide = (s) => { const n = [...s].reduce((a, c) => a + (c.charCodeAt(0) < 256 ? 0.6 : 1), 0); return n > 12 ? ' long xl' : n > 6 ? ' long' : ''; };
        el.innerHTML = list.map(p => `<span class="hl-p${wide(p.name)}${p.on ? ' on' : ''}">${p.no ? `<i>${p.no}</i>` : ''}<b>${this.esc(p.name)}</b></span>`).join('');
        if (more) el.scrollTop = el.scrollHeight; // あふれる人数の時は、今入った人が見えるように
        const btn = box.querySelector('.hl-order');
        btn.classList.toggle('hidden', !O);
        btn.innerHTML = (O && O.solo ? '挑戦する人' : '順番') + this.CHEV;
        btn.onclick = O ? O.open : null;
    },

    // 「番組を開始」を押したか（押す前は読み込んだセットの設定を見る — 前のセットの設定が残っていることがある）
    started: function () { return !!(App.Data.studioQuestions && App.Data.studioQuestions.length); },
    conf: function () { return (this.started() ? App.Data.currentConfig : (((App.Data.periodPlaylist || [])[0] || {}).config)) || {}; },

    // 部屋コードと QR の札。出題の途中に来た人にも、この同じ札を見せる: 1列の画面は「参加者」のページの下、PCの2列は上の帯の部屋コードを押す（openJoin）
    //   テストは仮の参加者で試すので、部屋コード・招待リンク・QR は出さない（2026-12-21 持ち主の指示）
    joinHtml: function () {
        return this.isTest() ? '' : `<div class="hl-join">
                <div class="hl-code-wrap">
                    <div class="hl-k">部屋コード</div>
                    <button type="button" class="hl-code" title="押すとコピー">${this.esc(App.State.currentRoomId)}</button>
                    <button type="button" class="hl-share">招待リンクを送る</button>
                </div>
                <div class="hl-qr">${this.qrSvg(this.joinUrl())}</div>
            </div>`;
    },
    wireJoin: function (box) {
        const codeBtn = box.querySelector('.hl-code'), shareBtn = box.querySelector('.hl-share');
        if (codeBtn) codeBtn.onclick = () => this.copy(App.State.currentRoomId, '部屋コードをコピーしました');
        if (shareBtn) shareBtn.onclick = () => this.share();
    },
    openJoin: function () {
        const html = App.State.currentRoomId && this.joinHtml();
        if (!html || document.querySelector('.hl-sheet')) return;
        const ov = document.createElement('div');
        ov.className = 'qd-ov';
        ov.innerHTML = `<div class="qd-box hl-sheet" role="dialog" aria-modal="true" aria-label="参加"><p class="qd-title">参加</p>${html}<div class="qd-btns qd-col"><button type="button" class="qd-btn qd-cancel">閉じる</button></div></div>`;
        const close = () => window.App.Sheet.hide(ov);
        ov.querySelector('.qd-cancel').onclick = close;
        this.wireJoin(ov);
        window.App.Sheet.show(ov, close);
    },
    // 札を page の一番下に置く（上に置くと、点を直す行が下へずれて下の帯に隠れた）。部屋が替わった時だけ作り直す
    mountJoin: function (page) {
        const code = App.State.currentRoomId || '';
        if (!page || page._joinOf === code) return;
        page._joinOf = code;
        page.querySelector('.hl-join')?.remove();
        if (!code) return;
        page.insertAdjacentHTML('beforeend', this.joinHtml());
        this.wireJoin(page);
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
