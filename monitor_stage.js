/* =========================================================
 * monitor_stage.js — 作る画面に出すモニター（本番のモニターそのもの）
 *
 * 前は、作る画面の小さなモニター・大きく見る画面・デザインの場面が、それぞれ別の描き方で、
 *   文字の大きさや余白が本番と違っていた（文字を広げる処理も、本番用のCSSも通っていなかった）。
 * ここでは本番のモニターのページ（index.html?vcode=…）を枠の中に開き、端末の中だけのデータベース
 *   （local_db.js）に、司会者が書くのと同じ設定・問題・進行の状態を入れて描かせる。描く所は1つだけ。
 *   MonitorStage.show(枠, { questions, idx, conf, scene, title })
 *     scene … App.Scenes.list の印（場面の順番・名前・中身の元は scenes.js。ここには書かない）。無い印は 'question'
 *   音は鳴らさない（embed=1）。通信・保存はしない。
 * =======================================================*/
window.App = window.App || {};

// 見本の字 — 書いている途中の問題の、まだ空の欄に出す字。決めるのはここだけで、足すのも絵に描く時（MonitorStage.drawn）だけ
//   保存・リハーサル・再生・本番のモニターには入らない（試験 sample_rows）
//   空の欄も1つと数えるので、絵の選択肢の数はいつも書く欄と同じ（2026-12-31 持ち主「はい！」— 前は1つ書くと絵もその1つだけになった）
App.Samples = {
    Q: '（ここに問題文が入ります）',
    word: function (q, i) {
        const abc = i < 26 ? String.fromCharCode(65 + i) : i + 1;
        if (/^assoc/.test(q.type || '')) return `ヒント${i + 1}`;
        if (q.sides) return `言葉${i + 1}`;
        if (q.type === 'sort') return `${q.rp ? '候補' : '項目'}${App.SortMark(q, i)}`;
        return `選択肢${abc}`;
    },
    fill: function (q) {
        const II = App.ItemImage;
        if (!q) return q;
        const out = { ...q, q: q.q || this.Q };
        const rows = II && /^(choice|sort|assoc)/.test(q.type || '') && !q.panel && q.rp !== 'rl' ? II.rows() : []; // ルーレットの候補は盤にある
        if (!rows.length) return out;
        const sel = II.ROWS[II.kind(q.type)][1], imgs = II.collect(true) || [];
        const texts = rows.map(r => (r.querySelector(sel)?.value || '').trim());
        const no = q.type === 'choice' && App.Creator.blankCards(); // ドボンの空のカードは、本番でも番号だけの札なので見本の字を足さない
        const at = texts.map((t, i) => (t || imgs[i] || no ? i : -1)).filter(i => i >= 0); // 書いた欄の、行での番号
        out.c = texts.map((t, i) => t || (imgs[i] || no ? '' : this.word(q, i)));
        if (q.cImg) out.cImg = imgs;
        // 流れる2択: グループの名前も。まだ分けていない言葉は、左右に交互に置いて見せる
        if (q.sides) {
            out.sides = q.sides.map((x, i) => x || ['左のグループ', '右のグループ'][i]);
            out.correct = rows.map((r, i) => r.dataset.side || String(i % 2)).join('');
            return out;
        }
        // 正解は書いた物の中での番号なので、行での番号に直す
        if (q.type === 'choice') { out.correct = (q.correct || []).map(k => at[k]); out.correctIndex = out.correct[0]; }
        if (q.type === 'sort') out.correct = String(q.correct || '').split('').map(ch => String.fromCharCode(65 + at[ch.charCodeAt(0) - 65])).join('');
        return out;
    },
};

App.MonitorStage = {
    W: 1280, H: 720,
    _n: 0,

    // 見本の解答者（解答・正解の場面と、得点の一覧に出す）
    NAMES: ['さくら', 'けんた', 'みさき', 'ゆうた'],
    //   phase … 'wait' まだ答えていない／'answered' 答えたが判定の前／'judged' 判定の後。一斉でない時に答えるのは1人目だけ
    players: function (q, conf, phase) { return this.sample(q, conf, phase).players; },
    // 自動の判定のあと部屋に書く物（早い順・倍率）
    judged: function (q, conf) { const { rows, payout } = this.sample(q, conf); return App.Scenes.st.judged(rows.filter(r => r.win).map(({ p, ms }) => ({ name: p.name, ms })), payout); },
    sample: function (q, conf = {}, phase = 'judged') {
        conf = App.Deck.confFor(conf, q); // フリーは、解答権と点が画面ごと
        // 'first' … 1人目だけ判定した所（ドボンの1枚目）
        const num = !!q && q.type === 'numgame', all = !conf.mode || conf.mode === 'normal', dout = !all && App.Scenes.isDout(q);
        const answers = this.answersFor(q, conf), buy = this.betsFor(q);
        const safe = dout ? (q.c || []).map((_, k) => k).filter(k => ![].concat(q.correct).map(Number).includes(k)) : [];
        const grab = App.RuleEngine.grabOn(conf, q); // 早い者勝ち: 1人が正解を取り、1人が誤答を取った所（ほかの人は取っていない）
        const out = {}, rows = [];
        this.NAMES.forEach((name, i) => {
            const score = [3, 1, 2, 0][i], win = grab || App.RuleEngine.mostOn(conf, q) ? i === 0 : all ? i % 2 === 0 : dout ? i < (phase === 'first' ? 1 : safe.length) : i === 0;
            const p = out[`s${i + 1}`] = { name, joinedAt: i + 1, isAlive: true, periodScore: score, totalScore: score };
            if (num || phase === 'wait' || !(all || win) || (grab && !answers[i].length)) return;
            Object.assign(p, { lastAnswer: dout ? safe[i] : answers[i], ...buy(i, win) });
            if (phase !== 'answered') rows.push({ p, win, ms: 3000 + i * 1000 });
        });
        if (num) { // カウントアップ: 見本の勝負の勝ち負け（結果が付くのは最後だけ）
            const N = App.Scenes.ng, ids = Object.keys(out), ng = N.play(N.newGame(q, conf, ids, Object.fromEntries(ids.map(id => [id, out[id].name]))));
            if (ng.finished && phase === 'judged') ids.forEach(id => { const p = out[id], { win, pts } = N.score(ng, id, q, conf); Object.assign(p, { lastResult: win ? 'win' : 'lose', periodScore: p.periodScore + pts, totalScore: p.totalScore + pts }); });
            return { players: out, rows: [], payout: null };
        }
        // 判定と点の決まりは本番と同じ物（順位予想は rank_pick.js、ほかは rule_engine.js）
        const R = App.RankPick, RE = App.RuleEngine, rp = !!(q && q.rp && R);
        let payout = null;
        // 数字予想は、見本の答えを本番と同じ決まりで並べて、勝ちと順位を決める（前は1・3人目が勝ちと決めていて、「近い順」で3位の点が見本に出なかった 2027-01-01）
        const near = !rp && RE.isNear(conf, q), nl = near ? rows.map((r, i) => ({ id: i, lastAnswer: r.p.lastAnswer })) : [], nr = near ? RE.nearRanks(conf, q, nl) : null;
        if (near) { const w = RE.nearWinIds(conf, q, nl).map(String); rows.forEach((r, i) => { r.win = w.includes(String(i)); }); }
        if (rp) { const l = rows.map(({ p }) => ({ p, r: R.score(conf, q, p.lastAnswer, null, p.rpBet) })); payout = R.settle(conf, q, l); l.forEach((x, i) => { rows[i].pts = x.r.pts; rows[i].win = x.r.win; }); }
        else if (App.Scenes.isPanel(q)) { const PB = App.PanelBoard, pb = PB.newGame(q, conf); rows.filter(x => x.win).forEach(x => { x.pts = PB.ptsOf(pb, App.Scenes.panelAt(pb), conf, q, { streak: 1 }); }); }
        else rows.filter(x => x.win).forEach((x, i) => { x.pts = RE.correctPoints(conf, q, { rank: i, ms: x.ms, streak: 1, bet: App.Scenes.betting(conf, [q]) ? 1 : 0, pos: 0, hint: (q.c || []).length, ...(near ? { nearRank: nr[rows.indexOf(x)], nearDiff: RE.nearDiff(q, x.p.lastAnswer), exact: RE.nearDiff(q, x.p.lastAnswer) === 0 } : {}) }); });
        if (grab) rows.forEach(x => { x.pts = (x.pts || 0) - RE.grabMiss(conf, q, x.p.lastAnswer); });
        // 合った数だけの点（並べ替え・流れる2択）
        if (!rp && !App.Scenes.isPanel(q)) rows.filter(x => !x.win).forEach(x => { const r = RE.partialOf(conf, [q], q, x.p.lastAnswer); if (r.pts > 0) { x.pts = r.pts; x.p.partialHits = r.hits; } else if (RE.mostOn(conf, q)) x.p.partialHits = RE.mostHits(q, x.p.lastAnswer) || null; });
        const solo = conf.mode === 'solo';
        if (solo) rows.forEach(r => { r.pts = 0; });
        rows.forEach(({ p, win, pts = 0 }) => Object.assign(p, {
            // 1人で挑戦は、参加者の行に結果も点も付けない（host_studio.js judgeSolo）。パネルは1問の中で何度も答えるので、結果は付かない（panel_board.js pbJudge）
            ...(App.Scenes.isPanel(q) || solo ? { lastAnswer: null } : { lastResult: win ? 'win' : 'lose', ...(rp ? R.gainOf(conf, q, { win, pts }) : { lastGain: pts > 0 ? pts : null, lastLoss: pts < 0 ? -pts : null }) }),
            periodScore: p.periodScore + pts, totalScore: p.totalScore + pts,
        }));
        return { players: out, rows, payout };
    },
    // 競馬: 見本の人も本番と同じく、券種とその数だけの候補（2026-12-31 持ち主。前は券種なしで候補を全部選んでいた）
    //   前の2人は問題の最初の券種、後の2人は最後の券種。外れは、本当に当たらない組にする
    betsFor: function (q) {
        const R = App.RankPick;
        const bets = R && R.isKeiba && q && R.isKeiba(q) && q.type === 'sort' ? R.betsOf(q) : [];
        const ok = bets.length ? R.correctStr(q) : '';
        if (!ok) return () => ({});
        const H = (q.c || []).length, N = R.topN(q);
        const all = Array.from({ length: H }, (_, i) => String.fromCharCode(65 + i)).join('');
        const rest = ok + [...all].filter(ch => !ok.includes(ch)).join('');
        return (i, win) => {
            const key = bets[i < 2 ? 0 : bets.length - 1], b = R.bet(key, N, H);
            if (!b) return {};
            const pick = (s) => key === 'waku' ? s.slice(0, 2).split('').map(ch => R.wakuOf(H)[ch.charCodeAt(0) - 65]).join('') : s.slice(0, b.n);
            let a = pick(rest);
            if (!win) for (let k = 1; k < H; k++) { const t = pick(rest.slice(k) + rest.slice(0, k)); if (!R.isCorrect(q, t, key)) { a = t; break; } }
            return { rpBet: key, lastAnswer: a };
        };
    },
    // 正解・外れを交互に
    answersFor: function (q, conf) {
        const t = String((q && q.type) || '');
        if (q && q.rp === 'rl' && App.Roulette) return [true, false, true, false].map((win, n) => App.Roulette.sample(conf || {}, q, win, n));
        if (q && q.sides) { // 流れる2択: 全部合った人と、1つだけ・全部外した人
            const ok = String(q.correct || ''), flip = (all) => [...ok].map((x, i) => (all || !i ? { 0: '1', 1: '0' }[x] || '_' : x)).join('');
            return [ok, flip(false), ok, flip(true)];
        }
        if (App.RuleEngine.grabOn(conf, q)) { // 早い者勝ち: 1人目が正解を取り、その前に誤答のカードがあれば2人目が取っている
            const ok = App.RuleEngine.flowCorrects(q), at = ok.length ? Math.min(...ok) : -1;
            return [at >= 0 ? [at] : [], at > 0 ? [at - 1] : [], [], []];
        }
        if (t === 'choice') {
            const n = (q.c || []).length || 1;
            // 正解の数で競う: 全部当てた人・1つだけの人・外れを1つ選んだ人・1つだけの人
            if (App.RuleEngine.mostOn(conf, q)) { const all = q.correct.map(Number), miss = [...Array(n).keys()].find(i => !all.includes(i)); return [all, all.slice(0, 1), miss === undefined ? all.slice(0, 1) : all.concat(miss), all.slice(-1)]; }
            const ok = Number(Array.isArray(q.correct) ? q.correct[0] : (q.correctIndex !== undefined ? q.correctIndex : q.correct)) || 0;
            const right = q.multiCorrect ? App.RuleEngine.flowCorrects(q) : [ok]; // 正解が2枚以上の時も、外す人は本当に外す
            const miss = Array.from({ length: n - 1 }, (_, k) => (ok + k + 1) % n).filter(k => !right.includes(k));
            return [ok, miss[0] ?? ok, ok, miss[1] ?? ok];
        }
        if (t === 'sort') {
            const ok = String(q.correct || '');
            return [ok, ok.split('').reverse().join(''), ok, ok.slice(1) + ok.slice(0, 1)];
        }
        const ok = String((Array.isArray(q && q.correct) ? q.correct[0] : (q && q.correct)) || '');
        const n = Number(ok);
        if (ok && !isNaN(n)) return [ok, String(n + 24), ok, String(Math.max(0, n - 76))];
        return [ok, '不明', ok, '不明'];
    },

    // 司会者が部屋へ送る前にする支度（host_studio.js setupPeriod・syncRoomQuestions と同じ）
    prepare: function (q, conf) {
        if (!q) return q;
        const RE = App.RuleEngine;
        q = this.shuffled(q);
        if (/^assoc/.test(q.type || '') && App.assocQ) return { ...q, q: App.assocQ(q) };
        if (RE && RE.readAloud && RE.readAloud(conf, { qType: q.type })) return { ...q, q: '' };
        return App.PanelBoard && App.PanelBoard.asGrid ? App.PanelBoard.asGrid(q, conf) : q;
    },

    // 並べ替え: 本番と同じく混ぜた順で出す（正解の記号も付け直す）。打つたびに並びが変わらないよう、項目の数で決まった混ぜ方にする
    shuffled: function (q) {
        const n = Array.isArray(q.c) ? q.c.length : 0;
        if (q.type !== 'sort' || q.shuffle === false || q.initialOrder === 'fixed' || n < 2) return q;
        let seed = n * 7919 + 17, order = [];
        const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
        for (let t = 0; t < 30; t++) {
            order = q.c.map((_, i) => i);
            for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
            if (order.filter((v, i) => v === i).length <= Math.floor(n / 4)) break;
        }
        const out = { ...q, c: order.map(i => q.c[i]) };
        if (Array.isArray(q.cImg)) out.cImg = order.map(i => q.cImg[i] || null);
        if (typeof q.correct === 'string') out.correct = q.correct.split('').map(ch => String.fromCharCode(65 + order.indexOf(ch.charCodeAt(0) - 65))).join('');
        return out;
    },

    // 書いている途中の問題を絵に描く形で。まだ空の欄には見本の字（plain … 書いた物だけ。「再生」で遊ぶ時）
    drawn: function (plain) {
        const M = App.CreatorMobile, q = M.previewQuestion();
        return plain || !M.writing() ? q : App.Samples.fill(q);
    },
    // 今の作る画面の中身: 一覧の問題と、書いている途中の問題（at … 見る問題の位置）
    source: function (plain) {
        const M = App.CreatorMobile, C = App.Creator;
        const qs = App.Data.createdQuestions || [];
        const list = qs.map(q => M.dress(q, q.themeId));
        const editing = C.editingIndex !== null && C.editingIndex !== undefined;
        const writing = editing || !M.isMobile() || M.screen === 'edit';
        let at = 0, put = null;
        if (editing) { at = C.editingIndex; list[at] = Object.assign({}, qs[at], this.drawn(plain)); }
        else if (writing) { // 新しい問題は、入る所に置いて見せる（サドンデスの問題の前 — sudden.js）
            const s = App.Sudden.slot(C);
            at = s.at;
            put = () => list.splice(at, 0, { ...this.drawn(plain), ...(s.sd ? { sd: true } : {}) });
            if ((C.hasDraftQ && C.hasDraftQ()) || !qs.length) { put(); put = null; } // まだ何も書いていない次の問題は、sourceNow だけが足す
        }
        // 陣取り: 書いている途中のマスも盤面に
        const T = App.Territory, conf = App.Data.currentConfig || {};
        if (T && T.isOn(conf) && list[at]) { T.assignCells(); const cell = T.editingCell(); if (list[at].tpCell === undefined || list[at].tpCell === null) list[at].tpCell = cell; }
        if (!list.length) list.push(this.drawn(plain));
        return { questions: list, at, conf, put, title: (C.editingTitle || '').trim() };
    },
    // 今書いている問題を、その場面で（右上の小さなモニター・デザインの場面）
    showCurrent: function (host, scene) {
        const src = this.sourceNow();
        if (src) this.show(host, { ...src, idx: src.at, scene });
    },
    // source に、まだ何も書いていない次の問題も足した物（作る画面の用意ができていなければ null）
    sourceNow: function (plain) {
        try {
            const src = this.source(plain);
            if (src.put) src.put();
            if (!src.questions[src.at]) src.questions[src.at] = this.drawn(plain);
            return src;
        } catch (e) { console.warn('monitor stage', e); return null; }
    },

    show: function (host, o) {
        if (!host || !window.LocalDb) return;
        const idx = Math.max(0, Math.min(o.idx || 0, o.questions.length - 1));
        const conf = JSON.parse(JSON.stringify(this.ruleOf(o.questions, o.conf || {}, idx)));
        conf.periodTitle = o.title || '';
        // 送るのは見る問題だけ（画像の多いセットでも軽く）。番号の位置はそのまま
        const terr = !!(App.Territory && App.Territory.isOn(conf));
        const list = o.questions.map((q, i) => (i === idx || terr ? this.prepare(q, conf) : { type: 'free_oral', q: '' }));
        if (o.scene === 'title') list[0] = this.prepare(o.questions[0], conf);
        const packed = App.SetImages.pack(JSON.parse(JSON.stringify(list)));
        const scenes = this.list(packed.questions[idx] || {}, conf, idx, terr ? packed.questions : o.questions, o.title || '');
        const at = scenes.find(x => x.k === o.scene) || scenes.find(x => x.k === 'question');
        const room = JSON.parse(JSON.stringify({ config: conf, images: packed.images, questions: packed.questions, players: this.players(packed.questions[idx] || {}, conf, at.ps), status: at.status }));
        const key = JSON.stringify(room);
        const s = this.ensure(host, o.role);
        if (s.key === key) return;
        s.key = key;
        this.put(s, room);
    },
    // その問題の場面（順番・名前・中身は scenes.js）
    list: function (q, conf, i, qs, title) {
        const c = { ...conf, mode: conf.mode || 'normal' };
        return App.Scenes.list({ q, conf: c, i, qs, title, players: (phase) => this.players(q, c, phase), judged: () => this.judged(q, c) });
    },
    // 項目に出す場面 [{ k, t }]（src … source() の形）
    scenes: function (src, idx) {
        const q = src.questions[idx], conf = this.ruleOf(src.questions, src.conf || {}, idx);
        return this.list(this.prepare(q, conf) || {}, conf, idx, src.questions, src.title);
    },
    // その問題のルール — 同点用の問題は、本番と同じサドンデスのルールで
    ruleOf: function (qs, conf, idx) { return App.Sudden.is(qs, conf, idx) ? App.Sudden.rule(conf) : conf; },

    put: function (s, room) {
        const at = s.db.ref(`rooms/${s.id}`);
        // 進行の状態が変わった時に描くので、問題などを先に入れてから書く
        const up = { config: room.config, images: room.images.length ? room.images : null, questions: room.questions, players: room.players };
        s.room = room;
        let status = room.status;
        if (s.role === 'player') { // 参加している「あなた」は残す。見本の1人目が「あなた」（番が来た時・正解した時の画面）
            delete up.players;
            const now = ((s.store.root.rooms || {})[s.id] || {}).players || {};
            const me = Object.keys(now).find(k => now[k] && now[k].name === 'あなた');
            const like = room.players.s1;
            if (me) {
                at.child(`players/${me}`).update(Object.fromEntries(['lastAnswer', 'rpBet', 'lastResult', 'lastGain', 'lastLoss', 'periodScore', 'totalScore'].map(k => [k, like[k] ?? null])));
                status = JSON.parse(JSON.stringify(status).split('"s1"').join(JSON.stringify(me)).split(JSON.stringify(like.name)).join('"あなた"'));
            }
        }
        at.update(up);
        clearTimeout(s.t);
        s.t = setTimeout(() => at.child('status').set({ ...status, previewSeq: ++s.seq }), 0);
    },

    ensure: function (host, role) {
        if (host._ms && host._ms.frame.isConnected && host._ms.role === role) return host._ms;
        if (host._ms) { host._ms.ro.disconnect(); delete window.__localStores[host._ms.store0]; }
        const W = role === 'player' ? 390 : this.W, H = role === 'player' ? 760 : this.H;
        const key = `pv${++this._n}`;
        const id = role === 'player' ? `TEST-P${this._n}` : 'ABC123'; // 部屋コードは見本（置き場は枠ごとに別なので、同じ番号でよい）
        const store = window.LocalDb.createStore();
        (window.__localStores = window.__localStores || {})[key] = store;
        const frame = document.createElement('iframe');
        frame.title = role === 'player' ? '解答者' : 'モニター';
        frame.tabIndex = -1;
        frame.className = 'ms-frame';
        frame.style.width = `${W}px`;
        frame.style.height = `${H}px`;
        host.textContent = '';
        host.classList.add('ms-host');
        host.appendChild(frame);
        const s = { id, store0: key, role, store, frame, db: window.LocalDb.client(store), seq: 0, key: null };
        host._ms = s;
        const fit = () => {
            if (!host.isConnected) { s.ro.disconnect(); delete window.__localStores[s.store0]; host._ms = null; return; }
            if (host.clientWidth) frame.style.transform = `scale(${host.clientWidth / W})`;
        };
        s.ro = new ResizeObserver(fit);
        s.ro.observe(host);
        fit();
        if (role === 'player') {
            // 参加し終わったら、今の場面をその人の画面に
            s.db.ref(`rooms/${id}/players`).on('child_added', (x) => { if ((x.val() || {}).name === 'あなた' && s.room) this.put(s, s.room); });
            // 解答者の画面は音を鳴らさない・全画面にしない（枠の中）
            frame.addEventListener('load', () => { try { frame.contentWindow.HTMLMediaElement.prototype.play = () => Promise.resolve(); } catch (e) { /* noop */ } });
            setTimeout(() => { if (frame.isConnected) frame.src = `${location.pathname}?local=1&store=${key}&mute=1&room=${id}&autoName=${encodeURIComponent('あなた')}`; }, 50);
        } else frame.src = `${location.pathname}?local=1&store=${key}&embed=1&vcode=${id}`;
        return s;
    },

    // 見本のモニターに出ている時計を、その時間にする（時計の出ない場面では何もしない）。時間を渡さなければ、場面の時間に戻す
    clock: function (host, remainMs, totalMs) {
        const doc = host && host._ms && host._ms.frame.contentDocument, win = doc && doc.defaultView, V = win && win.App && win.App.Viewer, stage = V && V._st && doc.getElementById('viewer-content');
        if (!stage || !stage.querySelector(':scope > .tv-root')) return;
        if (remainMs === undefined) V.updateTimeLimitDisplay(V._st);
        else win.App.TimerView.render(stage, (V.questions[V._st.qIndex] || {}).design, remainMs, totalMs);
    },

    // 出てくる動きを最後まで進める（回り続ける物はそのまま）。測る前に必ず呼ぶ
    //   正解の帯は画面の下の外から上がってくる。重い端末ではその途中を測って、切れていないのに「文字切れ」になった（2027-01-01）
    settle: function (host) {
        const win = host._ms && host._ms.frame.contentWindow, doc = win && win.document;
        if (!doc || !doc.getAnimations) return;
        doc.getAnimations().forEach(a => { const t = a.effect && a.effect.getComputedTiming(); if (t && t.endTime !== Infinity) { try { a.finish(); } catch (e) { /* 止められない動きはそのまま */ } } });
    },
    // 切れている文字を探す（枠・画面からはみ出した行、読めない小ささ）。「…」で縮める決まりの所と、隠してある所は数えない
    scan: function (host) {
        const win = host._ms && host._ms.frame.contentWindow, doc = win && win.document;
        const root = doc && doc.getElementById('viewer-content');
        if (!root || !doc.getElementById('viewer-main-text')) return [];
        if (doc.querySelector('.sb-on[data-sb-long]')) return ['長い'];
        this.settle(host);
        const R = root.getBoundingClientRect(), out = [];
        const w = doc.createTreeWalker(root, 4);
        let n;
        while ((n = w.nextNode())) {
            const t = n.data.trim(), el = n.parentElement;
            if (!t || /^(STYLE|SCRIPT)$/.test(el.tagName)) continue;
            const chain = [];
            let hidden = false, dots = false;
            for (let e = el; e && e !== root; e = e.parentElement) {
                const c = win.getComputedStyle(e);
                if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity < 0.05) { hidden = true; break; }
                if (c.textOverflow === 'ellipsis') dots = true;
                if (c.overflowX !== 'visible' || c.overflowY !== 'visible') chain.push(e.getBoundingClientRect());
            }
            if (hidden || dots) continue;
            const r = doc.createRange();
            r.selectNodeContents(n);
            const lines = [...r.getClientRects()].filter(b => b.width > 1 && b.height > 1);
            const cut = lines.some(b => {
                const top = b.top + b.height * 0.18, bottom = b.bottom - b.height * 0.18;
                return [R, ...chain].some(a => top < a.top - 1 || bottom > a.bottom + 1 || b.left < a.left - 3 || b.right > a.right + 3);
            });
            if (cut || (lines.length && parseFloat(win.getComputedStyle(el).fontSize) < R.height * 0.02)) out.push(t.slice(0, 20));
        }
        return out;
    },
};

/* =========================================================
 * App.Preview — プレビュー（スマホもPCも同じ1つ）
 *   セットの全部の問題を、本番のモニターと解答者のスマホの画面で、場面ごとに見る。
 *   開いている間に全部の問題を見えない所で描いて、文字が切れる問題の番号に印を付ける。
 *   「再生」はその1問を遊ぶ（trial.js）。
 * =======================================================*/
App.Preview = {
    role: 'monitor',
    scene: 'question',
    esc: (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;'),

    open: function () {
        this.close();
        this.src = App.MonitorStage.source();
        if (App.PanelBoard) this.src.questions = this.src.questions.map(q => App.PanelBoard.asSaved(q)); // パネルは、書いていないマスを出さない本番の盤で
        this.at = Math.min(this.src.at, this.src.questions.length - 1);
        this.scene = 'question';
        this.role = 'monitor';
        this.bad = {};
        const ov = document.createElement('div');
        ov.id = 'pv-ov';
        ov.setAttribute('role', 'dialog');
        ov.setAttribute('aria-modal', 'true');
        ov.setAttribute('aria-label', 'プレビュー');
        ov.innerHTML = `
            <div class="pv-head">
                <div class="pv-roles"><button type="button" data-role="monitor">モニター</button><button type="button" data-role="player">解答者</button></div>
                <span class="pv-state" aria-live="polite"></span>
                <button type="button" class="pv-play">再生</button>
                <button type="button" class="pv-close">閉じる</button>
            </div>
            <div class="pv-mid"><div class="pv-stage pv-monitor"></div><div class="pv-stage pv-player"></div></div>
            <div class="pv-lay" hidden><button type="button" data-lay="">今の配置</button><button type="button" data-lay="new">新しい配置</button></div>
            <div class="pv-scenes"></div>
            <div class="pv-qs"></div>
            <div class="pv-check" aria-hidden="true"></div>`;
        window.App.Sheet.show(ov, () => this.close(), { full: true, outside: '.pv-stage, .pv-state, button' }); // 枠の周りを押しても閉じる
        document.body.classList.add('cm-noscroll');
        this.ov = ov;
        ov.querySelector('.pv-close').onclick = () => ov._shClose(); // 枠の周り・Esc と同じ1つ
        ov.querySelector('.pv-play').onclick = () => { const q = this.shown(App.MonitorStage.source(true))[this.at]; this.close(); // 見本の字は遊ぶ問題に入れない
            App.Trial.open(q); };
        ov.querySelectorAll('[data-lay]').forEach(b => { b.onclick = () => { this.lay = b.dataset.lay; this.draw(); }; });
        ov.querySelectorAll('[data-role]').forEach(b => { b.onclick = () => { this.role = b.dataset.role; this.draw(); }; });
        const terr = App.Territory && App.Territory.isOn(this.src.conf); // 陣取りは盤面全体で1問
        const box = ov.querySelector('.pv-qs');
        box.innerHTML = terr ? '' : this.src.questions.map((q, i) => `<button type="button" data-q="${i}" aria-label="Q${i + 1}">${i + 1}</button>`).join('');
        box.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => { this.at = +b.dataset.q; this.draw(); }; });
        this._key = (e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); this.move(e.key === 'ArrowRight' ? 1 : -1); }
        };
        document.addEventListener('keydown', this._key, true);
        ov.querySelector('.pv-close').focus({ preventScroll: true });
        this.draw();
        this.check();
    },
    close: function () {
        this._run = (this._run || 0) + 1; // 確かめの続きを止める
        if (!this.ov) return;
        document.removeEventListener('keydown', this._key, true);
        window.App.Sheet.hide(this.ov);
        this.ov = null;
        const M = App.CreatorMobile;
        if (!(M && M._sheet)) document.body.classList.remove('cm-noscroll');
    },
    // 択一の新しい配置（stage_boxes.js）の見比べ（まだ見本なので、本番のサイトでは出さない）— 見せる時だけ印を付け、保存した問題は変えない
    lay: '',
    shown: function (src = this.src) {
        if (!this.lay) return src.questions;
        return src.questions.map(q => (App.StageBoxes.can(q) ? { ...q, design: { ...(q.design || {}), stage2: true } } : q));
    },
    move: function (d) {
        const n = this.src.questions.length;
        this.at = Math.max(0, Math.min(n - 1, this.at + d));
        this.draw();
    },
    draw: function () {
        const ov = this.ov;
        if (!ov) return;
        const player = this.role === 'player';
        ov.classList.toggle('pv-is-player', player);
        ov.querySelectorAll('[data-role]').forEach(b => b.classList.toggle('on', b.dataset.role === this.role));
        this.drawScenes(ov.querySelector('.pv-scenes'));
        ov.querySelector('.pv-lay').hidden = window.QC_IS_PROD || player || !App.StageBoxes.can(this.src.questions[this.at]);
        ov.querySelectorAll('[data-lay]').forEach(b => b.classList.toggle('on', b.dataset.lay === this.lay));
        ov.querySelectorAll('[data-q]').forEach(b => {
            b.classList.toggle('on', +b.dataset.q === this.at);
            b.classList.toggle('bad', !!this.bad[b.dataset.q]);
        });
        ov.querySelector('.pv-qs .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
        App.MonitorStage.show(ov.querySelector(player ? '.pv-player' : '.pv-monitor'), { ...this.src, questions: this.shown(), idx: this.at, scene: this.scene, role: player ? 'player' : undefined });
    },
    // 下の項目: 今の問題で本番に映る場面だけを、遊ぶ順に（問題ごとに違う）
    drawScenes: function (box) {
        const l = App.MonitorStage.scenes({ ...this.src, questions: this.shown() }, this.at);
        if (!l.some(x => x.k === this.scene)) this.scene = 'question';
        box.innerHTML = l.map(x => `<button type="button" data-scene="${x.k}" class="${x.k === this.scene ? 'on' : ''}">${x.t}</button>`).join('')
            // 解説を次の画面に出す問題がセットにある時は、出さない問題でも場所を空けておく（問題を変えても並びがずれない）
            + (!l.some(x => x.k === 'note') && this.src.questions.some(q => App.Scenes.hasNote(q, this.src.conf)) ? '<button type="button" tabindex="-1" aria-hidden="true" style="visibility:hidden">解説</button>' : '');
        box.querySelectorAll('[data-scene]').forEach(b => { b.onclick = () => { this.scene = b.dataset.scene; this.draw(); }; });
        box.querySelector('.on').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
    // 全部の問題の「問題」と「正解」を見えない所で描いて、文字が切れていないか確かめる
    check: async function () {
        const run = this._run, ov = this.ov, host = ov.querySelector('.pv-check'), state = ov.querySelector('.pv-state');
        const wait = (ms) => new Promise(r => setTimeout(r, ms));
        const live = () => this._run === run && this.ov === ov;
        const qs = this.src.questions;
        const terr = App.Territory && App.Territory.isOn(this.src.conf);
        const n = terr ? 1 : qs.length;
        await wait(900); // 見ている画面を先に
        for (let i = 0; i < n; i++) {
            if (!live()) return;
            state.textContent = `文字の確認 ${i + 1} / ${n}`;
            // 文字がいちばん多い所: 書いた問題と、最後に開く答えと、解説の画面
            const ks = App.MonitorStage.scenes(this.src, i).map(x => x.k), last = [...ks.filter(k => /^(answer|rest)$/.test(k)).slice(-1), ...ks.filter(k => k === 'note')];
            for (const scene of ['question', ...last]) {
                App.MonitorStage.show(host, { ...this.src, idx: i, scene });
                if (!i && scene === 'question') await this.ready(host);
                await wait(1500);
                if (!live()) return;
                if (App.MonitorStage.scan(host).length) (this.bad[i] = this.bad[i] || []).push(scene);
            }
            if (this.bad[i]) ov.querySelector(`[data-q="${i}"]`)?.classList.add('bad');
        }
        const bad = Object.keys(this.bad).map(i => `Q${+i + 1}`);
        state.classList.toggle('bad', bad.length > 0);
        state.textContent = bad.length ? `文字切れ ${bad.join('・')}` : '文字切れ なし';
        host.textContent = '';
    },
    ready: async function (host) {
        for (let k = 0; k < 60; k++) {
            const d = host._ms && host._ms.frame.contentDocument;
            if (d && d.querySelector('#viewer-main-text')?.childElementCount) return;
            await new Promise(r => setTimeout(r, 150));
        }
    },
};
