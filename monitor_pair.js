/* =========================================================
 * monitor_pair.js — 会場のPCを「番号でつなぐ」モニターにする（2026-12-26 持ち主と決めた 案B）
 *
 *   PC（モニター）… ?monitor=1 で開くと、4けたの番号を大きく出して待つ。
 *                    司会のスマホがその番号を入れると、その部屋のモニターに変わる。
 *                    つないだあとに司会が新しい部屋を作っても、そちらへついていく。
 *   司会（スマホ）… 待合室の「モニター」・「…」の「モニターを開く」から番号を入れる。
 *
 *   待ち合わせの場所は rooms/MON-1234（モニターが自分を司会者として作る部屋）。
 *   司会は、その部屋に「参加者」として1行だけ書く: players/h<uid> = { uid, name: 部屋コード }。
 *   参加者の行は、データベースの決まり（database.rules.json）でだれでも自分の分を作れて、
 *   name は本人が書き換えられる — 決まりを足さずに使える（dev/rules/rules_test.mjs に試験）。
 *   番号は端末に覚えておく（モニター: qc_mon_pair、司会: qc_mon_links）。
 *
 *   いちばん簡単なつなぎ方は番号なし: PCのトップで部屋コードを入れて「モニターに映す」（open — 2026-12-31 持ち主）。
 *   モニターが開いているかは rooms/MON-1234/status/on（閉じるとデータベースが false にする）。
 *   つないだ時刻は、司会が書く行の answerPressAt（参加者が自分で書ける数の欄を借りる）。
 * =======================================================*/
window.App = window.App || {};

App.MonitorPair = {
    PREFIX: 'MON-',
    _code: null,
    _ref: null,
    _cb: null,
    _room: null,
    FRESH: 6 * 3600 * 1000, // 開き直した時に、前につないだ部屋へ戻る時間（これより前の部屋は映さず番号を出す）

    // トップの「モニターに映す」: 部屋コードの部屋を映す。空のままなら番号の画面
    open: async function () {
        const inp = document.getElementById('room-id-input');
        const code = inp ? inp.value.trim().toUpperCase() : '';
        const go = (q) => { location.href = `${location.pathname}?${q}`; };
        if (!code) { go('monitor=1'); return; }
        let found = false;
        try {
            if (window.App.Auth && window.App.Auth.ensureSignedIn) await window.App.Auth.ensureSignedIn();
            found = this.validRoom(code) && (await window.db.ref(`rooms/${code}/status`).once('value')).exists();
        } catch (e) { console.warn('monitor open', e); window.App.Ui.showToast('通信エラー'); return; }
        if (!found) { window.App.Ui.showToast(`部屋 ${code} が見つかりません`); inp.focus(); return; }
        go(`vcode=${encodeURIComponent(code)}`);
    },

    store: function (k, v) {
        try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; }
        return null;
    },
    // ログインの仕組みがない時（確認用の環境 dev/fakefb.js）は 'local'
    uid: function () {
        const A = window.App.Auth;
        if (!A || !A.available || !A.available()) return 'local';
        return A.uid ? A.uid() : null;
    },
    validRoom: function (v) { return typeof v === 'string' && /^[A-Z0-9-]{4,16}$/.test(v) && v.indexOf(this.PREFIX) !== 0; },

    // ---------------------------------------------------------
    // モニター（PC）: 番号を出して待つ
    // ---------------------------------------------------------
    wait: async function () {
        document.documentElement.classList.add('mon-pair', 'viewer-page'); // viewer-page: 後ろの画面ごとスクロールしない（style_viewer.css）
        window.App.Ui.showView(window.App.Ui.views.viewerMain);
        this.screen('');
        this.fsButton();
        if (window.App.Auth && window.App.Auth.ensureSignedIn) await window.App.Auth.ensureSignedIn();
        const me = this.uid();
        let code = this.store('qc_mon_pair');
        for (let i = 0; i < 8; i++) {
            if (!/^\d{4}$/.test(code || '')) code = String(1000 + Math.floor(Math.random() * 9000));
            const ref = window.db.ref(`rooms/${this.PREFIX}${code}`);
            const snap = await ref.child('host').once('value');
            const host = snap.val();
            if (host && host !== me) { code = null; continue; } // ほかのモニターの番号
            try {
                if (!host) await ref.set({ host: me, status: { step: 'pair' } });
                break;
            } catch (e) { code = null; }
        }
        if (!code) { this.screen('----'); return; }
        this._code = code;
        this.store('qc_mon_pair', code);
        this.screen(code);
        this.presence(code);
        this.listen(code);
    },

    // 開いている印（電波が切れて戻った時・同じPCの別のタブが閉じた時も付け直す）
    presence: function (code) {
        const on = window.db.ref(`rooms/${this.PREFIX}${code}/status/on`);
        const mark = () => on.set(true).catch(e => console.warn('monitor on', e));
        window.db.ref('.info/connected').on('value', s => { if (s.val()) on.onDisconnect().set(false).then(mark, mark); });
        on.on('value', s => { if (s.val() !== true) mark(); });
    },

    // 番号の画面（つながったら隠す）
    screen: function (code) {
        let box = document.getElementById('mon-pair');
        if (!box) {
            box = document.createElement('div');
            box.id = 'mon-pair';
            box.innerHTML = '<div class="mp-num"></div><div class="mp-k">司会のスマホで入れる番号</div>';
            document.body.appendChild(box);
        }
        box.querySelector('.mp-num').textContent = code;
        box.classList.toggle('hidden', !!this._room);
    },

    listen: function (code) {
        if (this._ref) this._ref.off('value', this._cb);
        this._ref = window.db.ref(`rooms/${this.PREFIX}${code}/players`);
        const seen = {};
        // 読み直した時は同じ部屋へ、開き直した時は最近つないだ部屋だけへ（前は何日も前の部屋が映り、番号が見えなかった 2026-12-31）
        let first = true;
        let tab = null;
        try { tab = sessionStorage.getItem('qc_mon_room'); } catch (e) { /* noop */ }
        this._cb = (snap) => {
            // 新しく書かれた・書き換わった行の部屋へ（司会が2台つないだ時は、あとから書いた方）
            let next = null, last = -1;
            Object.entries(snap.val() || {}).forEach(([k, p]) => {
                const v = p && p.name;
                const at = Number(p && p.answerPressAt) || 0;
                if (!this.validRoom(v) || seen[k] === `${v}@${at}`) return;
                seen[k] = `${v}@${at}`;
                if (first && v !== tab && Date.now() - at > this.FRESH) return;
                if (at >= last) { last = at; next = v; }
            });
            first = false;
            if (next) this.show(next);
        };
        this._ref.on('value', this._cb);
    },

    // つないだ部屋を映す（同じ画面のまま部屋を替える — 全画面が外れないように、ページは読み直さない）
    show: function (room) {
        if (!room || room === this._room) return;
        window.db.ref(`rooms/${room}/status`).once('value', s => {
            if (!s.exists()) return; // まだ部屋ができていない
            const first = !this._room;
            this._room = room;
            try { sessionStorage.setItem('qc_mon_room', room); } catch (e) { /* noop */ }
            document.getElementById('mon-pair')?.classList.add('hidden');
            const V = window.App.Viewer;
            if (!V) return;
            if (first || !V.switchRoom) V.connect(room);
            else V.switchRoom(room);
        });
    },

    // 全画面（PCのモニター）— マウスを動かした時だけ出す
    fsButton: function () {
        if (window.__embedMonitor || document.getElementById('mon-fs')) return;
        const el = document.documentElement;
        if (!el.requestFullscreen) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'mon-fs';
        btn.textContent = '全画面';
        document.body.appendChild(btn);
        // 部屋を映している間も、マウスを動かすと番号が見える（別のスマホからつなぎ直す時）
        const num = document.createElement('div');
        num.id = 'mon-no';
        document.body.appendChild(num);
        let t = null, tn = null;
        const peek = () => {
            if (this._code && this._room) {
                num.textContent = `モニターの番号 ${this._code}`;
                num.classList.add('on');
                clearTimeout(tn);
                tn = setTimeout(() => num.classList.remove('on'), 3000);
            }
            if (document.fullscreenElement) { btn.classList.remove('on'); return; }
            btn.classList.add('on');
            clearTimeout(t);
            t = setTimeout(() => btn.classList.remove('on'), 3000);
        };
        btn.onclick = () => { el.requestFullscreen().catch(() => { }); btn.classList.remove('on'); };
        document.addEventListener('mousemove', peek);
        document.addEventListener('fullscreenchange', peek);
    },

    // ---------------------------------------------------------
    // 司会（スマホ）: 番号を入れてつなぐ
    // ---------------------------------------------------------
    links: function () {
        try { const a = JSON.parse(this.store('qc_mon_links') || '[]'); return Array.isArray(a) ? a.filter(v => /^\d{4}$/.test(v)) : []; } catch (e) { return []; }
    },
    saveLinks: function (a) { this.store('qc_mon_links', JSON.stringify(a.slice(0, 3))); },

    ask: async function () {
        const D = window.App.Dialog;
        const now = this.links();
        const n = await D.number('', '', { title: 'モニターをつなぐ', placeholder: now[0] || '4けたの番号', ok: 'つなぐ' });
        if (n === null) return false;
        const code = String(Math.round(n));
        if (!/^\d{4}$/.test(code)) { window.App.Ui.showToast('4けたの番号'); return false; }
        const room = App.State.currentRoomId;
        if (!room) return false;
        const ok = await this.link(code, room);
        if (!ok) { window.App.Ui.showToast(`モニター ${code} が見つかりません`); return false; }
        if (ok === 'off') { window.App.Ui.showToast(`モニター ${code} は開いていません`); return false; }
        this.saveLinks([code].concat(now.filter(v => v !== code)));
        window.App.Ui.showToast(`モニター ${code} をつなぎました`);
        try { if (window.App.HostLobby) window.App.HostLobby.renderMon(); } catch (e) { /* noop */ }
        return true;
    },

    // モニターの待ち合わせの部屋に、映す部屋コードを書く
    //   返り: 'on' つながった ／ 'off' モニターが閉じている ／ false 番号がない
    //   later … 閉じていても書いておく（あとからモニターを開くと、その部屋が映る）
    link: async function (code, room, later) {
        const me = this.uid();
        if (!me || !this.validRoom(room)) return false;
        const base = window.db.ref(`rooms/${this.PREFIX}${code}`);
        try {
            const host = (await base.child('host').once('value')).val();
            if (!host) return false;
            const live = (await base.child('status/on').once('value')).val() === true;
            if (!live && !later) return 'off';
            const at = firebase.database.ServerValue.TIMESTAMP;
            const row = base.child(`players/h${me}`);
            const had = (await row.child('uid').once('value')).val();
            if (had) await row.update({ name: room, answerPressAt: at });
            else await row.set({ uid: me, name: room, answerPressAt: at });
            return live ? 'on' : 'off';
        } catch (e) { console.warn('monitor link', e); return false; }
    },

    // 司会: つないだモニターが今開いているかを見張る（待合室の「モニター」の行 — 待合室を閉じたら unwatch）
    watch: function (code, cb) {
        if (this._w && this._w.code === code) { cb(this._w.on); return; }
        this.unwatch();
        const w = this._w = { code, on: null, ref: window.db.ref(`rooms/${this.PREFIX}${code}/status/on`) };
        w.cb = (s) => { w.on = s.val() === true; cb(w.on); };
        w.ref.on('value', w.cb);
    },
    unwatch: function () {
        if (this._w) this._w.ref.off('value', this._w.cb);
        this._w = null;
    },

    // 部屋を作ったら、つないだモニターをその部屋へ（リハーサルの部屋は映さない）
    follow: function (room) {
        if (!this.validRoom(room) || /^TEST-/.test(room)) return;
        const list = this.links();
        if (!list.length) return;
        Promise.all(list.map(c => this.link(c, room, true).then(ok => ok && c))).then(res => {
            const kept = res.filter(Boolean);
            if (kept.length !== list.length) this.saveLinks(kept);
            try { if (window.App.HostLobby) window.App.HostLobby.renderMon(); } catch (e) { /* noop */ }
        });
    },
};
