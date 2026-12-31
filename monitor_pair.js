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
 *   番号は端末に覚えておく（モニター: qc_mon_pair、司会: qc_mon_links）。画面には前の番号を出さない（今の番号に見えた 2027-01-01 持ち主）。
 *   モニターが開いているかは rooms/MON-1234/status/on（閉じるとデータベースが false にする）。
 *   つないだ時刻は、司会が書く行の answerPressAt（参加者が自分で書ける数の欄を借りる）。
 *
 *   同じアカウントなら番号なし（2027-01-01 持ち主「番号なしも作る」）: 待ち合わせは rooms/MON-<uid の先頭12字>（部屋の名前は16字まで）。
 *     司会   … status/open/<このページの印> = { room, at, d: 端末の印 }。つながっている間だけある（閉じるとデータベースが消す）
 *   待合室の「接続中」は、番号・アカウント・部屋コードのどれでつないでも同じ印を見る: 映しているモニターが書く rooms/MV-<部屋>/players（monitor_sound.js announce）
 *   PCのトップで部屋コードを入れて「モニターに映す」（open — 2026-12-31 持ち主）でも映る。
 *
 *   どの部屋を映すか（番号・アカウントのどちらでも同じ決まり）:
 *     映さない … 終えた部屋・スマホのみ（司会者なしも）・リハーサル
 *     待っている時 … 開いている部屋のうち、いちばん新しい部屋
 *     映している時 … 番号を入れられたらその部屋。同じ端末が次の部屋を開いた時・前の部屋の端末がもういない時は、新しい部屋へ。
 *                     別の端末が部屋を開いただけでは替えない（2つの会場で同時に使う時）
 *     部屋を閉じた … 「クイズは終了しました」のあと、待つ画面へ
 * =======================================================*/
window.App = window.App || {};

App.MonitorPair = {
    PREFIX: 'MON-',
    _code: null,
    _ref: null,
    _cb: null,
    _room: null, // 今映している部屋
    _sel: null,  // つないでいる部屋 { room, src: 'num' | 'own', at, d, mine } — スマホのみ・終わった部屋なら映さずに待つ
    _own: {},    // 同じアカウントで開いている部屋（status/open）
    _seen: {},
    PAGE: 'p' + Math.random().toString(36).slice(2, 10),
    END_MS: 30000, // 終わったあと、待つ画面に戻るまで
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
    // 同じアカウントの待ち合わせ。匿名（解答者・ログインしていないPC）とお試しは null
    ownBase: function () {
        const A = window.App.Auth;
        if (window.__isTrial) return null;
        if (A && A.available && A.available() && !A.isHostUser()) return null;
        const me = this.uid();
        return me ? window.db.ref(`rooms/${this.PREFIX}${me.slice(0, 12)}`) : null;
    },
    // つながるたびに書き、切れたら消える行（待ち合わせの部屋がまだなければ作る）
    keep: function (base, path, val) {
        const row = base.child(path);
        const put = () => base.child('host').set(this.uid())
            .then(() => row.onDisconnect().remove())
            .then(() => row.set(val()))
            .catch(e => console.warn('monitor keep', e));
        window.db.ref('.info/connected').on('value', s => { if (s.val()) put(); });
        return put;
    },
    phoneOnly: function (st) { return st.playMode === 'phone' || !!st.playerMonitor; },
    validRoom: function (v) { return typeof v === 'string' && /^[A-Z0-9-]{4,16}$/.test(v) && v.indexOf(this.PREFIX) !== 0; },

    // ---------------------------------------------------------
    // モニター（PC）: 番号を出して待つ
    // ---------------------------------------------------------
    wait: async function () {
        document.documentElement.classList.add('mon-pair', 'viewer-page'); // viewer-page: 後ろの画面ごとスクロールしない（style_viewer.css）
        window.App.Ui.showView(window.App.Ui.views.viewerMain);
        this.screen('');
        this.tools();
        if (window.App.Auth && window.App.Auth.ensureSignedIn) await window.App.Auth.ensureSignedIn();
        const me = this.uid();
        const first = [this.listenOwn()];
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
        if (code) {
            this._code = code;
            this.store('qc_mon_pair', code);
            this.presence(code);
            first.push(this.listen(code));
        }
        // 映す部屋が決まるまで番号を出さない（同じアカウントの部屋がある時に、番号が一瞬出る）
        await Promise.race([Promise.all(first).then(() => this.begin()), new Promise(r => setTimeout(r, 4000))]);
        this._ready = true;
        this.screen(code || '----');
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

    // 番号でつながれた部屋。返りは最初に読めた時
    listen: function (code) {
        if (this._ref) this._ref.off('value', this._cb);
        this._ref = window.db.ref(`rooms/${this.PREFIX}${code}/players`);
        const seen = {}, me = this.uid();
        let first = true;
        return new Promise(done => {
            this._cb = (snap) => {
                // 新しく書かれた・書き換わった行の部屋へ（司会が2台つないだ時は、あとから書いた方）
                let next = null;
                Object.entries(snap.val() || {}).forEach(([k, p]) => {
                    const room = p && p.name;
                    const at = Number(p && p.answerPressAt) || 0;
                    if (!this.validRoom(room) || seen[k] === `${room}@${at}`) return;
                    seen[k] = `${room}@${at}`;
                    if (!next || at >= next.at) next = { room, at, src: 'num', mine: p.uid === me };
                });
                this._num = next || this._num;
                if (first) { first = false; done(); } else if (next) this.select(next);
            };
            this._ref.on('value', this._cb);
        });
    },

    // 同じアカウントの司会が開いている部屋。返りは最初に読めた時
    listenOwn: function () {
        const base = this.ownBase();
        if (!base) return Promise.resolve();
        return new Promise(done => {
            base.child('status/open').on('value', s => { this._own = s.val() || {}; this.fromOwn(); done(); }, e => { console.warn('monitor own', e); done(); });
        });
    },
    ownList: function () {
        return Object.values(this._own).filter(e => e && this.validRoom(e.room)).map(e => ({ room: e.room, at: Number(e.at) || 0, d: e.d, src: 'own' })).sort((a, b) => b.at - a.at);
    },

    // 開いた時: 読み直しなら同じ部屋、そうでなければ最近番号でつないだ部屋と同じアカウントの部屋の、新しい方
    //   （前は何日も前の部屋が映り、番号が見えなかった 2026-12-31）
    begin: async function () {
        let tab = null;
        try { const m = (sessionStorage.getItem('qc_mon_room') || '').match(/^([A-Z0-9-]+)@(\d+)$/); if (m) tab = { room: m[1], at: Number(m[2]), src: 'num', mine: true }; } catch (e) { /* noop */ }
        const fresh = (c) => c && Date.now() - c.at < this.FRESH;
        const list = [this._num].filter(fresh).concat(this.ownList()).sort((a, b) => b.at - a.at);
        this._on = true;
        await this.choose((fresh(tab) ? [tab] : []).concat(list));
        this.fromOwn();
    },
    // 映せる部屋を前から探す
    choose: async function (list) {
        const tok = this._tok = (this._tok || 0) + 1;
        if (this._ph) { this._ph.off('value', this._phCb); this._ph = null; }
        for (const c of list) {
            const ref = window.db.ref(`rooms/${c.room}/status`);
            const st = (await ref.once('value')).val();
            if (tok !== this._tok) return;
            if (!st || st.step === 'host_ended') continue;
            if (!this.phoneOnly(st)) { this.select(c); return; }
            if (this._ph) continue;
            // スマホのみの部屋: モニターありに替わったら映す
            this._ph = ref;
            this._phCb = (s) => { const v = s.val(); if (v && v.step !== 'host_ended' && !this.phoneOnly(v)) this.select(c); };
            ref.on('value', this._phCb);
        }
    },
    waiting: function () { return !this._room || !!this._endT; },
    fromOwn: function () {
        if (!this._on) return;
        const list = this.ownList();
        const cur = this._sel;
        const same = cur && list.find(e => e.room === cur.room);
        if (same) Object.assign(cur, same); // 番号でつないだ部屋も、自分の端末の部屋なら同じに扱う
        const news = list.filter(e => { const k = `${e.d}/${e.room}`; const was = this._seen[k]; this._seen[k] = true; return !was; });
        if (this.waiting()) { if (news.length || !same) this.choose(list); return; }
        const next = news.find(e => e.room !== cur.room && e.at > cur.at && (cur.src === 'own' || cur.mine) && (e.d === cur.d || !same));
        if (next) this.choose([next]);
    },

    // この部屋につなぐ（映すかどうかは、部屋の今の状態で paint が決める）
    select: function (c) {
        this._tok = (this._tok || 0) + 1;
        if (this._ph) { this._ph.off('value', this._phCb); this._ph = null; }
        if (this._sel && this._sel.room === c.room) { Object.assign(this._sel, c); if (this._st) this.paint(this._st); return; }
        if (this._selRef) this._selRef.off('value', this._selCb);
        this._sel = c;
        this._st = null;
        this._selRef = window.db.ref(`rooms/${c.room}/status`);
        this._selCb = (s) => { this._st = s.val(); if (this._st) this.paint(this._st); }; // 無い … まだ部屋ができていない
        this._selRef.on('value', this._selCb);
    },
    paint: function (st) {
        const room = this._sel.room;
        const ended = st.step === 'host_ended';
        if (ended && this._room === room) {
            if (!this._endT) this._endT = setTimeout(() => this.idle(), this.END_MS);
            return;
        }
        clearTimeout(this._endT);
        this._endT = null;
        if (ended || this.phoneOnly(st)) this.idle();
        else this.show(room);
    },
    // 待つ画面へ戻る
    idle: function () {
        clearTimeout(this._endT);
        this._endT = null;
        if (!this._room) return;
        this._room = null;
        try { sessionStorage.removeItem('qc_mon_room'); } catch (e) { /* noop */ }
        if (window.App.Viewer) window.App.Viewer.leave();
        if (this._ready) this.screen(this._code || '----');
        const cur = this._sel.room;
        this.choose(this.ownList().filter(e => e.room !== cur));
    },
    // つないだ部屋を映す（同じ画面のまま部屋を替える — 全画面が外れないように、ページは読み直さない）
    show: function (room) {
        if (!room || room === this._room) return;
        this._room = room;
        try { sessionStorage.setItem('qc_mon_room', `${room}@${Date.now()}`); } catch (e) { /* noop */ }
        document.getElementById('mon-pair')?.classList.add('hidden');
        const V = window.App.Viewer;
        if (!V) return;
        if (V.roomId) V.switchRoom(room);
        else V.connect(room);
    },

    // モニターの上に重ねる物: 左上の ‹・番号・右上の「全画面」。中身は動かさない
    //   ‹ は、まだ何も映していない間はずっと。映している間は、触れた・マウスを動かした時だけ3秒出す
    tools: function () {
        if (window.__embedMonitor || document.getElementById('mon-back')) return;
        const el = document.documentElement, V = window.App.Viewer;
        const add = (tag, id, text, name) => { const e = document.createElement(tag); if (tag === 'button') e.type = 'button'; e.id = id; e.textContent = text; if (name) e.setAttribute('aria-label', name); document.body.appendChild(e); return e; };
        const back = add('button', 'mon-back', '', '戻る');
        const num = add('div', 'mon-no', '');
        const fs = el.requestFullscreen ? add('button', 'mon-fs', '全画面') : null;
        const pairing = el.classList.contains('mon-pair');
        const live = () => pairing ? !!this._room : !!(V && V._st);
        const pin = () => back.classList.toggle('pin', !live());
        let t = null, at = 0;
        const peek = () => {
            const was = back.classList.contains('on');
            if (!was) at = Date.now();
            if (this._code && this._room) num.textContent = `モニターの番号 ${this._code}`;
            num.classList.toggle('on', !!(this._code && this._room));
            back.classList.add('on');
            if (fs) fs.classList.toggle('on', !document.fullscreenElement);
            clearTimeout(t);
            t = setTimeout(() => [back, num, fs].forEach(e => e && e.classList.remove('on')), 3000);
        };
        // 出すために触れた指が、出たばかりのボタンに当たらないように
        const early = () => !back.classList.contains('pin') && Date.now() - at < 500;
        back.onclick = () => { if (!early()) this.leave(live()); };
        if (fs) fs.onclick = () => { if (early()) return; el.requestFullscreen().catch(() => { }); fs.classList.remove('on'); };
        ['mousemove', 'pointerdown', 'fullscreenchange'].forEach(n => document.addEventListener(n, peek, { passive: true }));
        pin();
        setInterval(pin, 500);
    },
    // 最初の画面へ（ログインしていればメニュー）。本番を映している間は、押し間違いで抜けないように1回聞く
    leave: async function (live) {
        const st = window.App.Viewer && window.App.Viewer._st;
        if (live && !(st && st.step === 'host_ended') && !await window.App.Dialog.confirm('', { title: 'モニターを終える', ok: '終える' })) return;
        try { sessionStorage.removeItem('qc_mon_room'); } catch (e) { /* noop */ }
        const go = () => { location.href = location.pathname; };
        // 司会の画面から別のタブで開いた時は、タブを閉じて司会の画面へ
        if (/^qc_monitor_/.test(window.name)) { window.close(); setTimeout(go, 300); } else go();
    },

    // ---------------------------------------------------------
    // 司会（スマホ）: 番号を入れてつなぐ
    // ---------------------------------------------------------
    links: function () {
        try { const a = JSON.parse(this.store('qc_mon_links') || '[]'); return Array.isArray(a) ? a.filter(v => /^\d{4}$/.test(v)) : []; } catch (e) { return []; }
    },
    saveLinks: function (a) { this.store('qc_mon_links', JSON.stringify(a.slice(0, 3))); },

    // 番号は4けた目で自動でつなぐ。違っても閉じない（待合室・「…」のどちらも同じシート）
    ask: async function () {
        const room = App.State.currentRoomId;
        if (!room) return false;
        const code = await window.App.Dialog.code({
            title: 'モニターの番号',
            check: async (v) => {
                const ok = await this.link(v, room);
                return ok === 'on' ? '' : ok === 'off' ? `${v} は開いていません` : ok === 'err' ? '通信エラー' : `${v} は見つかりません`;
            },
        });
        if (!code) return false;
        this.saveLinks([code].concat(this.links().filter(v => v !== code)));
        window.App.Ui.showToast('モニターをつなぎました');
        try { if (window.App.HostLobby) window.App.HostLobby.renderMon(); } catch (e) { /* noop */ }
        return true;
    },

    // モニターの待ち合わせの部屋に、映す部屋コードを書く
    //   返り: 'on' つながった ／ 'off' モニターが閉じている ／ false 番号がない ／ 'err' 通信できない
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
        } catch (e) { console.warn('monitor link', e); return 'err'; }
    },

    // 司会: この部屋を映しているモニターがあるかを見張る（待合室の「モニター」の行 — 待合室を閉じたら unwatch）
    watch: function (room, cb) {
        if (this._w && this._w.room === room) { this._w.cb = cb; if (this._w.on !== null) cb(this._w.on); return; }
        this.unwatch();
        const w = this._w = { room, cb, on: null, ref: window.db.ref(`rooms/MV-${room}/players`) };
        w.fn = (s) => { w.on = s.exists(); w.cb(w.on); };
        w.ref.on('value', w.fn);
    },
    unwatch: function () {
        if (this._w) this._w.ref.off('value', this._w.fn);
        this._w = null;
    },

    // 同じアカウントのモニターへ、開いた部屋を知らせる
    announce: function (room) {
        const base = this.ownBase();
        if (!base) return;
        if (this._my && this._my.room === room) return;
        let d = this.store('qc_mon_dev');
        if (!d) { d = Math.random().toString(36).slice(2, 10); this.store('qc_mon_dev', d); }
        this._my = { room, d, at: firebase.database.ServerValue.TIMESTAMP };
        if (this._say) { this._say(); return; }
        const row = base.child(`status/open/${this.PAGE}`);
        // 電波が切れて書き直す時も、開いた時刻は変えない
        row.child('at').on('value', s => { if (typeof s.val() === 'number' && this._my) this._my.at = s.val(); });
        this._say = this.keep(base, `status/open/${this.PAGE}`, () => this._my);
    },

    // 部屋を作ったら、つないだモニターをその部屋へ（リハーサルの部屋は映さない）
    follow: function (room) {
        if (!this.validRoom(room) || /^TEST-/.test(room)) return;
        this.announce(room);
        const list = this.links();
        if (!list.length) return;
        Promise.all(list.map(c => this.link(c, room, true).then(ok => ok && c))).then(res => {
            const kept = res.filter(Boolean);
            if (kept.length !== list.length) this.saveLinks(kept);
            try { if (window.App.HostLobby) window.App.HostLobby.renderMon(); } catch (e) { /* noop */ }
        });
    },
};
