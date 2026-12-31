/* =========================================================
 * rejoin.js — 解答者が抜けても、同じ人（同じ得点・同じ順番）として戻れるように
 *   困っていた事（2026-12-31 持ち主「出たらまた同じアカウントに入る方法がなくて、その度に新しく作り変えた」）:
 *     ・「退出」を押すと、参加者の行ごと消えて得点もなくなった
 *     ・別のブラウザ（LINE の中 → Safari など）や別の端末で開くと、同じ名前でも別の人が増えた
 *
 *   退出した人の行は、司会者の画面が rooms/{部屋}/left/{pid} に取っておく（参加者の数・全員解答の待ちには入らない）。
 *   戻る人は「戻りたい」の行 players/bk_{pid}__{目印} を自分で書き、司会者の画面が players/{pid} に戻して持ち主（uid）を付け替える。
 *   （データベースの決まりで、解答者は自分の新しい行しか作れず、ほかの行の持ち主を変えられるのは司会者だけ。決まりは変えなくてよい）
 * =======================================================*/
window.App = window.App || {};

App.Rejoin = {
    PRE: 'bk_',
    uid: function () { return window.App.Auth && window.App.Auth.uid ? window.App.Auth.uid() : null; },
    isReq: function (key) { return String(key).indexOf(this.PRE) === 0; },
    pidOf: function (key) { return String(key).slice(this.PRE.length).split('__')[0]; },
    // 名前の比べ方: 全角・半角、大文字・小文字、空白の違いは同じ名前とみなす
    norm: function (n) { return String(n || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ''); },

    // 部屋の中から、この名前の人を探す — 今いる人、いなければ抜けた人
    find: function (room, name) {
        const n = this.norm(name);
        const hit = (o) => Object.entries(o || {}).filter(([k, p]) => p && p.name && !p.bot && !this.isReq(k) && this.norm(p.name) === n);
        const me = this.uid();
        const all = hit(room.players).concat(hit(room.left));
        const one = all.find(([, p]) => me && p.uid === me) || all[0];
        return one ? { pid: one[0], p: one[1], mine: !!(me && one[1].uid === me) } : null;
    },
    // その行に、この端末からそのまま書けるか
    owns: function (p) {
        const me = this.uid();
        return !!(p && p.name && (!p.uid || !me || p.uid === me));
    },

    // ---- 解答者の側: 戻りたいと伝え、司会者の画面が戻すのを待つ → true / false ----
    request: function (code, pid, name) {
        const me = this.uid();
        const base = window.db.ref(`rooms/${code}/players`);
        const req = base.child(`${this.PRE}${pid}__${Math.random().toString(36).slice(2, 8)}`);
        const mine = base.child(pid);
        return new Promise(resolve => {
            let cb = null, timer = null, over = false;
            const done = (ok) => {
                if (over) return;
                over = true;
                clearTimeout(timer);
                if (cb) mine.off('value', cb);
                if (!ok) req.remove().catch(() => { });
                resolve(ok);
            };
            timer = setTimeout(() => done(false), 8000);
            req.set({ ...(me ? { uid: me } : {}), name, isAlive: true, periodScore: 0, periodTime: 0 }).then(() => {
                if (over) { req.remove().catch(() => { }); return; }
                cb = mine.on('value', s => { const p = s.val(); if (p && p.name && (!me || p.uid === me)) done(true); });
            }).catch(() => done(false));
        });
    },

    // ---- 司会者の側: 参加者が変わるたびに呼ぶ。「戻りたい」の行を除いた参加者を返す ----
    // 前の問題の答え・判定（別の問題になってから戻った時は消す）
    PER_Q: ['lastAnswer', 'lastResult', 'pendingResult', 'pendingScore', 'buzzTime', 'buzzPressAt', 'answerTime', 'answerPressAt', 'answerHint', 'buzzBannedUntil',
        'winRank', 'lastGain', 'lastLoss', 'partialHits', 'multiHits', 'hbTries', 'hbLog', 'rpBet', 'rpStake', 'bet', 'wbDeadline', 'lastElapsedMs', 'lastCorrectRank',
        'autoJudged', 'pbPick', 'pbAnswer', 'ngPick', 'tpPick', 'ptsGift'],
    // セットごとの値（ミス・連続正解・正解数・勝ち抜け）— 次のセットで数え直す（host_studio.js resetSurvival も同じ一覧）
    PER_SET: ['survivalMisses', 'streak', 'periodCorrect', 'cleared', 'clearedRank'],
    _busy: {},
    _seen: null, // { code, players } — 前に見た参加者（抜けた人を見つける）
    _set: 0,     // 出題を始めるたびに変わる番号（次のセットの同じ番号の問題と取り違えない）
    begin: function (code) { this._set = Date.now(); if (!this._seen || this._seen.code !== code) this._seen = { code, players: {} }; },
    qKey: function () { const S = window.App.State || {}; return `${this._set}:${S.currentPeriodIndex || 0}:${S.currentQIndex || 0}`; },

    host: function (code, raw) {
        const players = {};
        Object.keys(raw || {}).forEach(k => {
            if (this.isReq(k)) this.accept(code, k, raw[k]);
            else players[k] = raw[k];
        });
        const seen = this._seen && this._seen.code === code ? this._seen.players : {};
        const upd = {};
        Object.keys(seen).forEach(pid => {
            const p = seen[pid];
            const now = players[pid];
            // 名前の無い行は、抜けた後に判定などが書かれた残り — 抜けたままとみなす
            if ((!now || !now.name) && p && p.name && !p.bot) upd[pid] = Object.assign({}, p, { leftQ: this.qKey() });
        });
        if (Object.keys(upd).length) window.db.ref(`rooms/${code}/left`).update(upd).catch(e => console.warn('left', e));
        this._seen = { code, players };
        return players;
    },

    accept: function (code, key, req) {
        if (this._busy[key]) return;
        this._busy[key] = true;
        const pid = this.pidOf(key);
        const room = window.db.ref(`rooms/${code}`);
        const free = () => { delete this._busy[key]; };
        Promise.all([room.child(`players/${pid}`).once('value'), room.child(`left/${pid}`).once('value')]).then(([a, b]) => {
            const cur = a.val(), left = b.val();
            const upd = { [`players/${key}`]: null, [`left/${pid}`]: null };
            if (cur && cur.name) {
                upd[`players/${pid}/uid`] = (req && req.uid) || null; // 今いる行の持ち主だけ替える
            } else {
                const p = Object.assign({}, left || { name: req.name, isAlive: true, periodScore: 0, periodTime: 0 });
                const setOf = (k) => String(k || '').split(':').slice(0, 2).join(':');
                if (p.leftQ !== this.qKey()) this.PER_Q.forEach(k => { delete p[k]; });
                // 抜けている間に次のセットへ進んでいたら、前のセットの勝ち抜け・ミスは持ち込まない（前は「勝ち抜け」のまま戻り、次のセットで答えられなかった）
                if (setOf(p.leftQ) !== setOf(this.qKey())) this.PER_SET.forEach(k => { delete p[k]; });
                delete p.leftQ;
                if (req && req.uid) p.uid = req.uid; else delete p.uid;
                upd[`players/${pid}`] = p;
            }
            const name = (cur && cur.name) || (left && left.name) || (req && req.name) || '';
            return room.update(upd).then(() => { if (window.App.Ui) window.App.Ui.showToast(`${name} さんが戻りました`); });
        }).then(free, e => { console.warn('rejoin', e); free(); });
    },
};
