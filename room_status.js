/* =========================================================
 * room_status.js — 部屋の状態（rooms/{id}/status）への書き込みを、1つの場面につき1回にまとめる（App.RoomStatus）
 *
 *   「前の時計を消す」「次の問題を出す」「時計を動かす」を別々に書くと、知らせも1つずつ届き、
 *   モニターと解答者の画面に途中の姿（時計だけ消えた画面）が一瞬出る
 *   （2027-01-01 持ち主「切り替わりタイミングのタイマーなんとかなるといいな」）。
 *   together(fn) … fn の中の status への書き込みを全部控え、終わった所で1回で書く。中で呼んだ once の受け取りも同じ。
 *   flush() … 途中までを、そこで1回書く（時間切れの姿を一度見せてから片づける時）。
 *   bundle(obj, 名前) … その関数を、いつも together の中で動かす（進行の関数は host_studio.js・panel_board.js の最後）。
 *   進行の側は今までどおり window.db に書けばよい — 新しく足した書き込みも、そのまま一緒になる。
 *   status のほか（players など）は、今までどおりすぐ書く。
 *   試験: dev/tests/timer_keep.js（書き込みを1つずつ届けて、途中で時計が消えたら落ちる）
 * =======================================================*/
window.App = window.App || {};

App.RoomStatus = {
    _now: null, // 控えている間だけ { db 本物, rooms: Map(部屋の status の場所 → { 場所: 値 }), after: [書いた後にする事], sent: [書いた Promise], done: 全部書けたら }

    together: function (fn) {
        if (this._now || !window.db) return fn();
        const real = window.db, b = this._now = { db: real, rooms: new Map(), after: [], sent: [] };
        let end;
        b.done = new Promise((res) => { end = res; });
        b.done.catch(() => { }); // 待っていない書き込みの失敗は、今までどおり画面を止めない
        window.db = Object.create(real, { ref: { value: (p) => this._ref(b, real.ref(p), String(p || '')) } });
        try { return fn(); } finally {
            window.db = real;
            this._now = null;
            this._send(b);
            end(Promise.all(b.sent));
        }
    },
    flush: function () { if (this._now) this._send(this._now); },
    _send: function (b) {
        const rooms = [...b.rooms], after = b.after.splice(0);
        b.rooms.clear();
        rooms.forEach(([path, v]) => b.sent.push(b.db.ref(path).update(v)));
        after.forEach(f => f());
    },

    bundle: function (obj, names) {
        const self = this;
        names.forEach(k => {
            const fn = obj[k];
            if (typeof fn !== 'function') throw new Error(`RoomStatus.bundle: ${k} が無い`);
            obj[k] = function () { return self.together(() => fn.apply(this, arguments)); };
        });
    },

    // 場所 → [部屋の status の場所, その中の場所]（status でなければ null）
    _cut: function (p) {
        const m = /^\/?(rooms\/[^/]+\/status)(?:\/(.+))?$/.exec(p.replace(/\/+$/, ''));
        return m ? [m[1], m[2] || ''] : null;
    },
    _undef: function (v) { return v === undefined || !!v && typeof v === 'object' && Object.values(v).some(x => this._undef(x)); },
    _over: function (a, b) { return a === b || a.startsWith(b + '/') || b.startsWith(a + '/'); },

    // 控えに足す。上の場所をもう控えていたらその中へ入れ、下の場所の控えは上書きする（Firebase は重なった場所を1回で書けない）
    _put: function (b, room, key, val) {
        if (!b.rooms.has(room)) b.rooms.set(room, {});
        const all = b.rooms.get(room);
        const up = Object.keys(all).find(k => key.startsWith(k + '/'));
        if (up) {
            const ks = key.slice(up.length + 1).split('/'), last = ks.pop();
            let o = all[up] = all[up] && typeof all[up] === 'object' ? JSON.parse(JSON.stringify(all[up])) : {};
            ks.forEach(k => { o = o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}; });
            o[last] = val;
            return;
        }
        Object.keys(all).forEach(k => { if (k.startsWith(key + '/')) delete all[k]; });
        all[key] = val;
    },

    _ref: function (b, ref, path) {
        const at = this._cut(path), self = this;
        const live = () => this._now === b; // 控え終わった後に使われた時は、本物へそのまま
        const fns = {
            child: (p) => this._ref(b, ref.child(p), `${path.replace(/\/+$/, '')}/${p}`),
            // 受け取ってから続く処理（判定の後に次の人へ、など）も、同じようにまとめる
            once: (ev, cb, ...rest) => {
                const run = () => ref.once(ev, cb && function (s) { return self.together(() => cb.call(this, s)); }, ...rest);
                const waits = live() && at && Object.keys(b.rooms.get(at[0]) || {}).some(k => !at[1] || this._over(k, at[1]));
                return waits ? new Promise((res, rej) => b.after.push(() => run().then(res, rej))) : run(); // 控えた場所を読む時は、書いた後に
            },
        };
        if (at) {
            const put = (pairs, plain) => {
                // 値の無い物が混ざった書き込みは、ほかを巻き込まないよう、今までどおりその場で（Firebase が断る）
                if (!live() || pairs.some(([, v]) => this._undef(v))) return plain();
                pairs.forEach(([k, v]) => this._put(b, at[0], k, v));
                return b.done;
            };
            fns.update = (v) => put(Object.entries(v || {}).map(([k, x]) => [at[1] ? `${at[1]}/${k}` : k, x]), () => ref.update(v));
            if (at[1]) {
                fns.set = (v) => put([[at[1], v]], () => ref.set(v));
                fns.remove = () => put([[at[1], null]], () => ref.remove());
            }
        }
        return new Proxy(ref, {
            get: (t, k) => {
                if (Object.prototype.hasOwnProperty.call(fns, k)) return fns[k];
                const v = t[k];
                return typeof v === 'function' ? v.bind(t) : v;
            },
        });
    },
};
