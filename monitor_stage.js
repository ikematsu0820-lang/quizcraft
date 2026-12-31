/* =========================================================
 * monitor_stage.js — 作る画面に出すモニター（本番のモニターそのもの）
 *
 * 前は、作る画面の小さなモニター・大きく見る画面・デザインの場面が、それぞれ別の描き方で、
 *   文字の大きさや余白が本番と違っていた（文字を広げる処理も、本番用のCSSも通っていなかった）。
 * ここでは本番のモニターのページ（index.html?vcode=…）を枠の中に開き、端末の中だけのデータベース
 *   （local_db.js）に、司会者が書くのと同じ設定・問題・進行の状態を入れて描かせる。描く所は1つだけ。
 *   MonitorStage.show(枠, { questions, idx, conf, scene, title })
 *     scene … title / bridge / question / result / answer / note（解説を次の画面に出す時）
 *   音は鳴らさない（embed=1）。通信・保存はしない。
 * =======================================================*/
window.App = window.App || {};

App.MonitorStage = {
    W: 1280, H: 720,
    _n: 0,
    SCENES: [['title', 'タイトル'], ['bridge', '第○問'], ['question', '問題'], ['result', '解答'], ['answer', '正解'], ['note', '解説']],

    // 見本の解答者（解答・正解の場面と、得点の一覧に出す）
    NAMES: ['さくら', 'けんた', 'みさき', 'ゆうた'],
    players: function (q) {
        const answers = this.answersFor(q);
        const out = {};
        const buy = this.betsFor(q);
        this.NAMES.forEach((name, i) => {
            const win = i % 2 === 0;
            out[`s${i + 1}`] = { name, joinedAt: i + 1, isAlive: true, periodScore: [3, 1, 2, 0][i], totalScore: [3, 1, 2, 0][i], lastAnswer: answers[i], lastResult: win ? 'win' : 'lose', ...buy(i, win) };
        });
        return out;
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
    answersFor: function (q) {
        const t = String((q && q.type) || '');
        if (t === 'choice') {
            const n = (q.c || []).length || 1;
            const ok = Number(Array.isArray(q.correct) ? q.correct[0] : (q.correctIndex !== undefined ? q.correctIndex : q.correct)) || 0;
            return [ok, (ok + 1) % n, ok, (ok + 2) % n];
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

    // 司会者が rooms/{id}/status に書く物と同じ形（host_studio.js setStep・pushNumGame、panel_board.js pbPush、territory.js push）
    statusFor: function (scene, q, conf, idx, title, players) {
        const base = { qIndex: idx, programTitle: title };
        if (scene === 'note') return { ...this.statusFor('answer', q, conf, idx, title, players), noteQ: idx, commentary: App.Reveal.noteText(q) || '（ここに解説が入ります）' };
        if (scene === 'title') return { ...base, step: 'standby' };
        if (scene === 'bridge') return { ...base, step: 'reveal_q_num', qNumLabel: q.qNumText || `第${App.RuleEngine.qNo(idx, conf.qNumBase)}問` };
        const open = scene === 'answer';
        const PB = App.PanelBoard;
        if (PB && PB.is(q)) {
            const board = PB.isBoard(q);
            const first = q.panelQ && scene === 'question' ? q.panels.findIndex(p => !p.blank && PB.faceOf(q, p).pq) : -1;
            const line = parseInt(conf.panelLine !== undefined && conf.panelLine !== null ? conf.panelLine : q.panelLine) || 0;
            return { ...base, step: 'panelboard', pb: {
                theme: q.q || '', seq: 0, sel: first >= 0 ? first : null, finished: open, revealAll: open,
                selQ: first >= 0 ? PB.faceOf(q, q.panels[first]).pq : null,
                board: board || null, say: (!board && q.panelSay) || null, panelQ: q.panelQ || null,
                imgFront: (!board && conf.panelImgFront) || null,
                selImg: first >= 0 && q.panels[first].img ? true : null,
                lineCols: !board && (line || conf.panelFlip || PB.gridCols(q.design || {})) ? PB.lineCols(q.design || {}, q.panels.length) : null,
                panels: q.panels.map(p => (p.blank ? { blank: true, r: 'closed' } : { label: PB.faceOf(q, p).label, pts: p.pts ?? null, r: null, answer: open ? p.answer : null })),
            } };
        }
        if (q.type === 'numgame') {
            const items = q.items || [];
            return { ...base, step: 'numgame', ng: {
                rule: q.ngRule, target: q.target, unit: q.unit, theme: q.q || '', items: items.map(it => it.name || ''), order: [], names: {}, totals: {},
                values: open ? Object.fromEntries(items.map((it, i) => [i, it.value])) : {}, used: open ? items.map((_, i) => i) : [],
            } };
        }
        if (scene === 'question') {
            // 連想はヒントを全部開いた形で（本番は1つずつ開く。いちばん場所を取る時を見る）
            const hints = /^assoc/.test(q.type || '') ? Object.fromEntries((q.c || []).map((_, i) => [i, true])) : null;
            return { ...base, step: conf.mode === 'buzz' ? 'answering' : 'reveal_q', revealedMulti: hints };
        }
        const wins = Object.values(players).filter(p => p.lastResult === 'win').map(p => p.name);
        const wall = conf.mode === 'normal' || !conf.mode;
        if (scene === 'result') {
            return wall ? { ...base, step: 'reveal_player', wallQ: idx } : { ...base, step: 'reveal_player', resultShowWinners: true, resultWinners: wins.slice(0, 1) };
        }
        const V = App.Viewer;
        return { ...base, step: 'reveal_correct', correct: (V && V.getAnswerString && V.getAnswerString(q)) || '', commentary: q.commentary || '',
            wallQ: wall ? idx : null, revealWinners: wall ? null : wins.slice(0, 1),
            revealedMulti: /^assoc/.test(q.type || '') ? Object.fromEntries((q.c || []).map((_, i) => [i, true])) : null };
    },

    // 陣取り: 盤面全体で1問（territory.js initBoard・push と同じ形）
    territoryFor: function (questions, conf) {
        const T = App.Territory;
        const { rows, cols } = T.size(conf);
        const n = rows * cols, labels = Array(n).fill(''), qcells = Array(n).fill(false);
        questions.forEach(q => { const c = parseInt(q.tpCell); if (c >= 0 && c < n) { labels[c] = String(q.q || ''); qcells[c] = true; } });
        const mode = conf.mode === 'turn' || conf.mode === 'nominate' ? conf.mode : 'buzz';
        return { rows, cols, cells: Array(n).fill(''), qcells, labels, cur: -1, colors: {}, picking: '', phase: 'open', mode, prompt: String(conf.tpPrompt || ''), show: true, last: null, seq: 0, round: 0 };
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

    // 今の作る画面の中身: 一覧の問題と、書いている途中の問題（at … 見る問題の位置）
    source: function () {
        const M = App.CreatorMobile, C = App.Creator;
        const qs = App.Data.createdQuestions || [];
        const list = qs.map(q => M.dress(q, q.themeId));
        const editing = C.editingIndex !== null && C.editingIndex !== undefined;
        const writing = editing || !M.isMobile() || M.screen === 'edit';
        let at = 0;
        if (editing) { at = C.editingIndex; list[at] = Object.assign({}, qs[at], M.previewQuestion()); }
        else if (writing && ((C.hasDraftQ && C.hasDraftQ()) || !qs.length)) { at = qs.length; list.push(M.previewQuestion()); }
        else if (writing) at = qs.length; // まだ何も書いていない次の問題
        // 陣取り: 書いている途中のマスも盤面に
        const T = App.Territory, conf = App.Data.currentConfig || {};
        if (T && T.isOn(conf) && list[at]) { T.assignCells(); const cell = T.editingCell(); if (list[at].tpCell === undefined || list[at].tpCell === null) list[at].tpCell = cell; }
        if (!list.length) list.push(M.previewQuestion());
        return { questions: list, at, conf, title: (C.editingTitle || '').trim() };
    },
    // 今書いている問題を、その場面で（右上の小さなモニター・デザインの場面）
    showCurrent: function (host, scene) {
        let src;
        try { src = this.source(); } catch (e) { console.warn('monitor stage', e); return; }
        if (!src.questions[src.at]) { src.questions[src.at] = App.CreatorMobile.previewQuestion(); }
        this.show(host, { ...src, idx: src.at, scene });
    },

    show: function (host, o) {
        if (!host || !window.LocalDb) return;
        const conf = JSON.parse(JSON.stringify(o.conf || {}));
        conf.periodTitle = o.title || '';
        const idx = Math.max(0, Math.min(o.idx || 0, o.questions.length - 1));
        // 送るのは見る問題だけ（画像の多いセットでも軽く）。番号の位置はそのまま
        const terr = !!(App.Territory && App.Territory.isOn(conf));
        const list = o.questions.map((q, i) => (i === idx || terr ? this.prepare(q, conf) : { type: 'free_oral', q: '' }));
        if (o.scene === 'title') list[0] = this.prepare(o.questions[0], conf);
        const packed = App.SetImages.pack(JSON.parse(JSON.stringify(list)));
        const q = packed.questions[idx] || {};
        const players = this.players(q);
        const status = this.statusFor(o.scene || 'question', q, conf, idx, o.title || '', players);
        if (terr && ['question', 'result', 'answer', 'note'].includes(o.scene)) { status.step = 'answering'; status.tp = this.territoryFor(packed.questions, conf); }
        const room = JSON.parse(JSON.stringify({ config: conf, images: packed.images, questions: packed.questions, players: /^(title|bridge|question)$/.test(o.scene) && !status.wallQ ? this.waiting(players) : players, status }));
        const key = JSON.stringify(room);
        const s = this.ensure(host, o.role);
        if (s.key === key) return;
        s.key = key;
        this.put(s, room);
    },
    // まだ答えていない時の解答者（得点だけ）
    waiting: function (players) {
        return Object.fromEntries(Object.entries(players).map(([k, p]) => [k, { ...p, lastAnswer: null, lastResult: null }]));
    },

    put: function (s, room) {
        const at = s.db.ref(`rooms/${s.id}`);
        // 進行の状態が変わった時に描くので、問題などを先に入れてから書く
        const up = { config: room.config, images: room.images.length ? room.images : null, questions: room.questions, players: room.players };
        if (s.role === 'player') { // 参加している「あなた」は残す（正解・外れは見本の1人目と同じ — 正解した時の画面）
            delete up.players;
            const now = ((s.store.root.rooms || {})[s.id] || {}).players || {};
            const me = Object.keys(now).find(k => now[k] && now[k].name === 'あなた');
            const like = room.players.s1;
            if (me) at.child(`players/${me}`).update({ lastAnswer: like.lastAnswer ?? null, rpBet: like.rpBet ?? null, lastResult: like.lastResult ?? null, periodScore: 0 });
        }
        at.update(up);
        clearTimeout(s.t);
        s.t = setTimeout(() => at.child('status').set({ ...room.status, previewSeq: ++s.seq }), 0);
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
            // 解答者の画面は音を鳴らさない・全画面にしない（枠の中）
            frame.addEventListener('load', () => { try { frame.contentWindow.HTMLMediaElement.prototype.play = () => Promise.resolve(); } catch (e) { /* noop */ } });
            setTimeout(() => { if (frame.isConnected) frame.src = `${location.pathname}?local=1&store=${key}&mute=1&room=${id}&autoName=${encodeURIComponent('あなた')}`; }, 50);
        } else frame.src = `${location.pathname}?local=1&store=${key}&embed=1&vcode=${id}`;
        return s;
    },

    // 切れている文字を探す（枠・画面からはみ出した行、読めない小ささ）。「…」で縮める決まりの所と、隠してある所は数えない
    scan: function (host) {
        const win = host._ms && host._ms.frame.contentWindow, doc = win && win.document;
        const root = doc && doc.getElementById('viewer-content');
        if (!root || !doc.getElementById('viewer-main-text')) return [];
        if (doc.querySelector('.sb-on[data-sb-long]')) return ['長い'];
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
            <div class="pv-scenes">${App.MonitorStage.SCENES.map(([k, t]) => `<button type="button" data-scene="${k}">${t}</button>`).join('')}</div>
            <div class="pv-qs"></div>
            <div class="pv-check" aria-hidden="true"></div>`;
        window.App.Sheet.show(ov, () => this.close(), { full: true });
        document.body.classList.add('cm-noscroll');
        this.ov = ov;
        ov.querySelector('.pv-close').onclick = () => this.close();
        ov.querySelector('.pv-play').onclick = () => { const q = this.shown()[this.at]; this.close(); App.Trial.open(q); };
        ov.querySelectorAll('[data-lay]').forEach(b => { b.onclick = () => { this.lay = b.dataset.lay; this.draw(); }; });
        ov.querySelectorAll('[data-role]').forEach(b => { b.onclick = () => { this.role = b.dataset.role; this.draw(); }; });
        ov.querySelectorAll('[data-scene]').forEach(b => { b.onclick = () => { this.scene = b.dataset.scene; this.draw(); }; });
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
    // 択一の新しい配置（stage_boxes.js）の見比べ — 見せる時だけ印を付け、保存した問題は変えない
    lay: '',
    shown: function () {
        if (!this.lay) return this.src.questions;
        return this.src.questions.map(q => (App.StageBoxes.can(q) ? { ...q, design: { ...(q.design || {}), stage2: true } } : q));
    },
    move: function (d) {
        const n = this.src.questions.length;
        this.at = Math.max(0, Math.min(n - 1, this.at + d));
        this.draw();
    },
    // 解説を次の画面に出す問題か（reveal.js noteMode）
    hasNote: function (i) {
        const q = this.src.questions[i], R = App.Reveal;
        return !!q && !(App.Territory && App.Territory.isOn(this.src.conf)) && R.noteMode(q, this.src.conf) === 'next' && !!R.noteText(q);
    },
    draw: function () {
        const ov = this.ov;
        if (!ov) return;
        const player = this.role === 'player';
        // 「解説」は、出す問題がセットに1つでもあれば場所を取っておき、出さない問題では見せない（問題を変えても並びがずれない）
        const nb = ov.querySelector('[data-scene="note"]');
        nb.hidden = !this.src.questions.some((q, i) => this.hasNote(i));
        nb.style.visibility = this.hasNote(this.at) ? '' : 'hidden';
        if (this.scene === 'note' && !this.hasNote(this.at)) this.scene = 'answer';
        ov.classList.toggle('pv-is-player', player);
        ov.querySelectorAll('[data-role]').forEach(b => b.classList.toggle('on', b.dataset.role === this.role));
        ov.querySelectorAll('[data-scene]').forEach(b => b.classList.toggle('on', b.dataset.scene === this.scene));
        ov.querySelector('.pv-lay').hidden = player || !App.StageBoxes.can(this.src.questions[this.at]);
        ov.querySelectorAll('[data-lay]').forEach(b => b.classList.toggle('on', b.dataset.lay === this.lay));
        ov.querySelectorAll('[data-q]').forEach(b => {
            b.classList.toggle('on', +b.dataset.q === this.at);
            b.classList.toggle('bad', !!this.bad[b.dataset.q]);
        });
        ov.querySelector('.pv-qs .on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
        App.MonitorStage.show(ov.querySelector(player ? '.pv-player' : '.pv-monitor'), { ...this.src, questions: this.shown(), idx: this.at, scene: this.scene, role: player ? 'player' : undefined });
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
            for (const scene of ['question', 'answer', ...(this.hasNote(i) ? ['note'] : [])]) {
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
