/* =========================================================
 * monitor_sound.js — モニターの音: どの画面が・どの場面を鳴らすかを1か所で決める（2026-12-31 持ち主「音ならない」）
 *
 *   場面の音は全部 App.Sound.play を通り、ここの can が「今の部屋で鳴らしてよいか」を答える。
 *   音の出口は qc_sfx.js（App.Sfx）。ブラウザに止められたら blocked になり、モニターに「音を出す」を出す
 *     （モニターのタブは自動で開くので、一度も押されていない。開いた時に確かめ、最初の音より前に出す）。
 *
 *   司会者の PC の中の小さなモニター（?vcode=…&mute=1）は、ほかに音の出るモニターが無い時だけ代わりに鳴らす。
 *     モニターは開いている間、rooms/MV-<部屋>/players/<印> に { uid, name: 'on'|'off' } を書く（on … 音が出る）。
 *     参加者の行は、だれでも自分の分を作れて消せる（monitor_pair.js と同じやり方で、データベースの決まりを足さない）。
 *     1つでも on があれば小さなモニターは黙るので、二重には鳴らない。
 * =======================================================*/
window.App = window.App || {};

App.MonitorSound = {
    PREFIX: 'MV-',
    // 「スマホのみ」の時に、解答者のスマホが鳴らす場面（player.js）
    PHONE: ['seBuzz', 'seCorrect', 'seWrong', 'seDrumroll', 'seFanfare'],
    st: null,    // 今の status（viewer.js render の最初に届く）
    _off: null,  // 前の部屋の片づけ

    X: function () { return window.App.Sfx; },
    // 司会者の画面の中の小さなモニターか
    small: function () { return !window.__embedMonitor && new URLSearchParams(location.search).has('mute'); },
    // 自分の画面でモニターを開いているか（司会者のスマホの中のモニター・解答者のスマホの上は違う）
    own: function () { return !window.__embedMonitor && !window.App.isUnifiedMode && !this.small(); },

    can: function (key) {
        const X = this.X(), st = this.st || {};
        if (!X || X.muted()) return false;
        if (st.playMode === 'phone' || st.playerMonitor) {
            if (this.small() || this.PHONE.includes(key)) return false;
        }
        // 待合室の「モニターの効果音」。出題中の音（BGM）は別
        const sc = window.App.Sound.scene(key);
        return !(st.monitorSfx === false && !(sc && sc.bgm));
    },
    status: function (st) { this.st = st; this.paint(); },

    // ---- 部屋につないだ時（viewer.js connect）----
    attach: function (room) {
        if (this._off) this._off();
        this._off = null;
        this.st = null;
        if (window.App.Sound) window.App.Sound.gate = (key) => this.can(key);
        const X = this.X();
        if (!X || window.__embedMonitor) return;
        this.wire();
        if (!this.small()) this.start();
        if (window.App.isUnifiedMode || window.__isTrial || !window.db || !/^[A-Z0-9-]{4,13}$/.test(room)) return;
        const rows = window.db.ref(`rooms/${this.PREFIX}${room}/players`);
        this._off = this.small() ? this.standBy(rows) : this.announce(rows);
    },
    detach: function () {
        if (this._off) this._off();
        this._off = null;
        this.st = null;
        this.paint();
    },
    start: function () { this.X().loadFiles(); this.X().probe(); },

    // モニター: 開いている印と、音が出るか
    announce: function (rows) {
        const uid = window.App.MonitorPair ? window.App.MonitorPair.uid() : null;
        if (!uid) return null;
        const row = rows.child('m' + Math.random().toString(36).slice(2, 10));
        const val = () => (this.X().ready() && !this.X().blocked ? 'on' : 'off');
        const write = () => row.set({ uid, name: val() }).catch(() => row.child('name').set(val())).catch(e => console.warn('monitor sound', e));
        const con = window.db.ref('.info/connected');
        // 行を書いてから「切れたら消す」を頼む。決まりでは無い行は消せず、先に頼むと断られて、閉じても印が残った（2027-01-01）
        const cb = (s) => { if (s.val()) write().then(() => row.onDisconnect().remove()).catch(e => console.warn('monitor sound', e)); };
        con.on('value', cb);
        const gate = () => row.child('name').set(val()).catch(() => { /* まだ書けていない時は、つながった時に書く */ });
        document.addEventListener('qc-sound-gate', gate);
        return () => {
            con.off('value', cb);
            document.removeEventListener('qc-sound-gate', gate);
            row.onDisconnect().cancel();
            row.remove().catch(() => { /* 閉じる時に消える */ });
        };
    },
    // 小さなモニター: ほかに音の出るモニターが無い間だけ鳴らす
    standBy: function (rows) {
        const X = this.X();
        const cb = (s) => {
            const on = !Object.values(s.val() || {}).some(r => r && r.name === 'on');
            if (X.standIn === on) return;
            X.standIn = on;
            if (on) this.start();
            this.sync();
        };
        rows.on('value', cb);
        return () => { rows.off('value', cb); X.standIn = false; };
    },
    sync: function () { const V = window.App.Viewer; if (V && V.syncBgm) V.syncBgm(); },

    // 止められた・鳴らせるようになった時。枠の中のモニター（司会者の PC・リハーサル）は、外の画面を押した時も
    wire: function () {
        if (this._wired) return;
        this._wired = true;
        document.addEventListener('qc-sound-gate', () => { this.paint(); if (!this.X().blocked) this.sync(); });
        const ev = ['touchend', 'mousedown', 'keydown'];
        const tap = () => { this.X().unlock(); if (this.X().blocked) this.sync(); };
        const docs = [document];
        try { for (let w = window; w.parent !== w; w = w.parent) docs.push(w.parent.document); } catch (e) { /* 別のサイトの中 */ }
        docs.forEach(d => ev.forEach(n => d.addEventListener(n, tap, { capture: true, passive: true })));
        window.addEventListener('pagehide', () => docs.forEach(d => ev.forEach(n => d.removeEventListener(n, tap, { capture: true }))));
    },

    // このセットに、モニターで鳴る場面があるか
    needed: function () {
        const S = window.App.Sound, V = window.App.Viewer;
        const ds = ((V && V.questions) || []).map(q => (q && q.design) || {});
        return S.SCENES.some(s => s.where.includes('m') && this.can(s.key) && ds.some(d => S.on(d, s.key)));
    },
    // 「音を出す」— モニターのどこを押しても鳴るようになる。出題の表示には重ねるだけで、並びは動かさない
    paint: function () {
        const X = this.X(), old = document.getElementById('viewer-sound');
        const show = this.own() && X.blocked && this.needed();
        if (!show) { if (old) window.App.Sheet.bar(old, false, { remove: true }); return; }
        if (old && !old.classList.contains('sh-bar-out')) return;
        if (old) old.remove();
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'viewer-sound';
        b.textContent = '音を出す';
        b.onclick = () => X.unlock();
        document.body.appendChild(b);
        window.App.Sheet.bar(b, true);
    },
};
