/* =========================================================
 * scenes.js — 1問の場面（モニターに映る順番・名前・中身）の元（2026-12-31 持ち主「どうやったら不整合が起きないか？という観点で」）
 *
 * 前は、本番の進行（host_studio.js）とプレビュー（monitor_stage.js）が、場面の順番と中身を別々に書いていた。
 *   片方だけ変わるので、プレビューの「問題・解答・正解」と、本番でその時に映る画面が食い違った。
 * 今は両方がここを使う。
 *   order … 司会の進行の段（host_studio.js setStep の番号）の並び。はさまない場面の決まりもここだけ
 *   st    … 各段で部屋へ書く中身（rooms/{id}/status）。司会者もプレビューもこれで作る
 *   list  … プレビューと作る画面に出す項目。order の段を、名前の付いた場面に開いた物（名前と画面が同じ1行）
 * パネルの盤は panel_board.js（newGame・take・settle・payload）、カウントアップはここの ng、陣取りは territory.js（newBoard・payload）。
 * 形式を足す・進行を変える時はここを直す。dev/tests/scene_match.js が、本物の司会者の画面を最後まで進めて list と比べる（違えば落ちる）。
 * =======================================================*/
window.App = window.App || {};

App.Scenes = {
    // ---------- 進行の決まり（司会者・プレビュー共通） ----------
    // カードのドボン（1人ずつ引いて、その場で判定する）
    isDout: function (q) { return !!(q && q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi)); },
    isPanel: function (q) { return !!(App.PanelBoard && App.PanelBoard.is(q)); },
    isTerritory: function (conf) { return !!(App.Territory && App.Territory.isOn(conf)); },
    readAloud: function (q, conf) { return !!(q && App.RuleEngine.readAloud(conf, { qType: q.type })); },
    // 早押し×手書き
    isWb: function (q, conf) { return !!q && (conf || {}).mode === 'buzz' && q.type === 'free_written'; },
    // 配点「賭ける」が使える今のルールか
    betting: function (conf, qs) {
        const RE = App.RuleEngine;
        return (conf || {}).scoreType === 'bet' && RE.can('scoreBet', RE.context(conf, qs)).ok;
    },
    // スライドショーの「正解の発表: なし」— 1問ずつの一問一答（ノンストップ）だけ
    noReveal: function (q, conf) {
        const c = conf || {};
        return !!(c.slideshow && c.slideNoReveal && App.RuleEngine.slideKind(c, (q || {}).type) === 'nonstop');
    },
    // 出さない場面の印をそろえた問題（正解の発表なしは、第◯問を最初の1回だけ残して、解答・正解をはさまない）
    marked: function (q, conf, i) {
        return this.noReveal(q, conf) ? { ...q, isQNumHidden: q.isQNumHidden || i > 0, isAnsHidden: true, isResHidden: true } : q;
    },
    // 正解者の名前だけの画面をはさまない問題（早押し・順番・指名で、答えが文字か択一・並べ替えの物。正解の帯に正解者と獲得点 2026-12-23 持ち主）
    skipWinners: function (q, conf) {
        if (!q || (conf || {}).mode === 'normal' || q.isAnsHidden || this.isDout(q) || this.isPanel(q) || this.isWb(q, conf)) return false;
        return ['text', 'choice', 'sort'].includes(App.Reveal ? App.Reveal.kindOf(q.type) : '');
    },
    // 競馬の「下から1つずつ」— 押すたびに開く名前（4位以下 → 3位 → 2位 → 1位）。1つずつでなければ null
    rankSteps: function (q, conf) {
        const R = App.RankPick;
        if (!R || !q || !q.rp || q.rp === 'hb' || (conf || {}).rpReveal !== 'one') return null;
        const n = R.revealLen(q, conf), rest = R.restOrder(q, conf).length;
        const l = Array.from({ length: n }, (_, k) => `${n - k}位`);
        if (rest) l.unshift(`${n + 1}位以下`);
        return l;
    },
    winnersName: function (q, conf) { return (conf || {}).mode === 'normal' ? '解答' : this.isDout(q) ? 'セーフ' : '正解者'; },

    // 司会の段の並び（setStep の番号: 0 タイトル／1 第○問／2 出題／4 解答オープン・正解者／5 正解）
    //   bridge … 読込画面で「第○問を出す」を外した時は false
    order: function (q0, conf, i, qs, bridge) {
        const q = this.marked(q0, conf, i), out = [];
        if (!((qs || [])[0] || q).isTitleHidden) out.push(0);
        if (this.isTerritory(conf)) return out.concat(2);
        if (this.betting(conf, qs) || (!q.isQNumHidden && bridge !== false)) out.push(1);
        out.push(2);
        if (this.isPanel(q) || q.type === 'numgame') return out;
        const show = (l) => out.concat(l.filter(n => (n === 4 ? !q.isResHidden : !q.isAnsHidden)));
        if ((conf || {}).mode === 'normal') return show([4, 5]);
        if (this.skipWinners(q, conf)) return show([5]);
        if (this.isDout(q)) return show(App.Reveal && App.Reveal.winnerShow(conf) === 'off' ? [5] : [5, 4]);
        return show([4, 5]);
    },
    // 正解のあとに得点の画面をはさむか（ルール › 正解者の発表「得点の画面も」）
    wantScores: function (conf) { return !!App.Reveal && App.Reveal.winnerShow(conf) === 'scores'; },

    answerText: function (q, conf) {
        if (!q) return '';
        if (this.isPanel(q)) return `${q.panels.filter(p => !(p && p.blank)).length}枚のパネル`;
        if (q.type === 'numgame') return `${(q.items || []).length}項目・目標${q.target || 0}${q.unit || ''}`;
        if (q.type === 'choice' && q.c) {
            if (Array.isArray(q.correct)) return q.correct.map(i => q.c[i]).join(' / ');
            return q.c[q.correctIndex !== undefined ? q.correctIndex : q.correct];
        }
        if (q.type === 'letter_select') return q.steps ? q.steps.map(s => s.correct).join('') : q.correct;
        const R = App.RankPick;
        if (q.type === 'sort' && q.rp === 'rl' && R) return R.correctText(q, conf || {});
        if (q.type === 'sort') {
            const no = (l) => l.map((x, i) => `${i + 1}. ${x}`).join('　');
            if (Array.isArray(q.correct)) return no(q.correct.map(idx => q.c[idx]));
            if (typeof q.correct === 'string') return no((q.rp && R ? q.correct.slice(0, R.revealLen(q)) : q.correct).split('').map(ch => q.c[ch.charCodeAt(0) - 65]));
        }
        return Array.isArray(q.correct) ? q.correct.join(' / ') : q.correct;
    },

    // ---------- 各段で部屋へ書く中身 ----------
    NOW: { '.sv': 'timestamp' }, // サーバーの時刻（firebase.database.ServerValue.TIMESTAMP と同じ）
    turnIndex: function (conf, n) { return ['turn', 'solo'].includes((conf || {}).mode) ? (n || 0) : null; },
    st: {
        title: (o) => ({ step: 'standby', qIndex: o.i, programTitle: o.title, switching: null, turnIndex: App.Scenes.turnIndex(o.conf, o.turn) }),
        bridge: (o) => {
            const bet = App.Scenes.betting(o.conf, o.qs);
            return {
                step: 'reveal_q_num', qIndex: o.i,
                qNumLabel: (o.q && o.q.qNumText) || `第${App.RuleEngine.qNo(o.i, (o.conf || {}).qNumBase)}問`,
                bet: bet || null, betTitle: bet ? (o.q.title || null) : null,
                turnIndex: App.Scenes.turnIndex(o.conf, o.turn),
            };
        },
        // who … 順番・ソロで今の番の人 { id, name }、nominator … 指名する人 { id, name }
        question: (o) => {
            const S = App.Scenes, c = o.conf || {}, read = S.readAloud(o.q, c);
            const base = { qIndex: o.i, qText: read ? null : o.q.q };
            if (c.mode === 'buzz') {
                // 問題文の文字送り（H7）— モニターがこの時刻から1文字ずつ出し、押した所で止めて「／」。読み上げ（問題文を画面に出さない）の時は文字送りしない
                const type = Number(c.typeCps) > 0 && /^free/.test(o.q.type || '') && !read;
                return { step: 'answering', ...base, isBuzzActive: true, typeAt: type ? S.NOW : null, typeCps: type ? Number(c.typeCps) : null }; // answering … 解答者の早押しボタンが出る段
            }
            if (c.mode === 'turn' || c.mode === 'solo') return { step: 'reveal_q', ...base, currentAnswerer: o.who.id, currentAnswererName: o.who.name, turnIndex: o.turn || 0, isTurnMode: true };
            // answerOpenAt … 解答の受付開始（サーバー時刻）— 解答時間＝押した時刻との差
            return { step: 'reveal_q', ...base, answerOpenAt: S.NOW, isNominateMode: c.mode === 'nominate',
                ...(c.mode === 'nominate' ? { isTurnMode: true, currentAnswerer: null, currentAnswererName: null, nominator: o.nominator ? o.nominator.id : null, nominatorName: o.nominator ? o.nominator.name : null } : {}) };
        },
        // 解答オープン（一斉）／正解者・セーフの人（ほか）。ansDone … 正解を出した後 — モニターは答えの一覧を出したままにする（2026-12-23 朝）
        open: (o) => ((o.conf || {}).mode === 'normal'
            // wallQ … 解答のカードを出した印 — 途中から開いたモニターも、正解をカードの並びに重ねる（2026-12-26 朝 #40）
            ? { step: 'reveal_player', qIndex: o.i, resultShowWinners: null, resultWinners: null, openedAns: null, ansDone: o.done ? true : null, wallQ: o.i }
            : { step: 'reveal_player', qIndex: o.i, resultShowWinners: true, resultWinners: o.names && o.names.length ? o.names : null, ansDone: o.done ? true : null }),
        // shown … 「下から1つずつ」で開いた数、winners … 正解した人の名前、gains [{n,g}]・hints [{n,h}] … 名前に添える点とヒントの数
        answer: (o) => {
            const S = App.Scenes, steps = S.rankSteps(o.q, o.conf);
            return {
                rpShown: steps ? Math.min(o.shown || steps.length, steps.length) : null,
                rpLen: steps ? steps.length : null,
                rpRest: steps && /以下$/.test(steps[0] || '') ? 1 : null,
                step: 'reveal_correct', qIndex: o.i,
                correct: S.answerText(o.q, o.conf), commentary: o.q.commentary || '',
                revealWinners: o.winners && o.winners.length ? o.winners : null,
                revealGains: o.gains && o.gains.length ? o.gains : null,
                revealHints: o.hints && o.hints.length ? o.hints : null,
            };
        },
        // gains … この問題で入った点 [{ k: 参加者, g }]
        scores: (o) => ({ step: 'intermediate_ranking', rankGains: o.gains && o.gains.length ? o.gains : null, rankLabel: `第${App.RuleEngine.qNo(o.i, (o.conf || {}).qNumBase)}問の結果` }),
    },

    // ---------- カウントアップ（numgame）の盤 ----------
    ng: {
        newGame: function (q, conf, order, names) {
            const c = conf || {}, ng = {
                rule: (c.ngWin || (q.ngRule === 'burst' ? 'burst' : 'near')) === 'burst' ? 'burst' : 'blackjack',
                bustReset: c.ngBust === 'reset', // 超えたら0に戻って続ける（前は脱落だけ）
                canStop: c.ngStop !== 'off',
                target: Number(q.target) || 100, unit: q.unit || '', theme: q.q || '',
                items: (q.items || []).map(it => ({ name: String(it.name || ''), value: Number(it.value) || 0 })),
                used: [], values: {}, order, names, totals: {}, shared: 0, out: {}, turnIdx: 0,
                resolved: false, last: null, seq: 0, finished: false, result: null, showResult: false, history: [],
            };
            order.forEach(id => { ng.totals[id] = 0; });
            return ng;
        },
        // 1枚引く。超えたら true
        take: function (ng, pid, idx) {
            const item = ng.items[idx];
            ng.used.push(idx);
            ng.values[idx] = item.value;
            let total, bust = false;
            if (ng.rule === 'burst') {
                ng.shared += item.value;
                total = ng.shared;
                bust = ng.shared > ng.target;
            } else {
                ng.totals[pid] = (ng.totals[pid] || 0) + item.value;
                total = ng.totals[pid];
                bust = total > ng.target;
                if (bust && ng.bustReset) ng.totals[pid] = 0;
                else if (bust) ng.out[pid] = 'bust';
            }
            ng.seq += 1;
            ng.last = { pid, name: ng.names[pid], idx, item: item.name, value: item.value, total, bust };
            ng.history.push({ name: ng.names[pid], item: item.name, value: item.value });
            ng.resolved = true;
            return bust;
        },
        result: function (ng, loser) {
            if (ng.rule === 'burst') {
                return loser
                    ? { loser: ng.names[loser], winners: ng.order.filter(id => id !== loser).map(id => ng.names[id]), text: `${ng.names[loser]} さんが ${ng.target}${ng.unit} を超えました` }
                    : { winners: [], text: '最後まで誰も超えませんでした' };
            }
            let best = -1;
            ng.order.forEach(id => { const t = ng.totals[id] || 0; if (t <= ng.target && t > best) best = t; });
            const winners = best < 0 ? [] : ng.order.filter(id => (ng.totals[id] || 0) === best).map(id => ng.names[id]);
            return { winners, best, text: winners.length ? `${ng.target}${ng.unit} に一番近い ${best}${ng.unit}` : '全員が目標を超えました' };
        },
        // cur … 今の番の人（終わったら null）
        payload: function (ng, i, cur) {
            return {
                step: 'numgame', qIndex: i,
                currentAnswerer: cur, currentAnswererName: cur ? ng.names[cur] : null, isTurnMode: true,
                ng: {
                    rule: ng.rule, target: ng.target, unit: ng.unit, theme: ng.theme,
                    items: ng.items.map(it => it.name),
                    values: ng.values, used: ng.used.length ? ng.used : null,
                    order: ng.order, names: ng.names, totals: ng.totals, shared: ng.shared, canStop: ng.canStop, bustReset: ng.bustReset || null,
                    out: Object.keys(ng.out).length ? ng.out : null,
                    turn: cur, resolved: ng.resolved, last: ng.last, seq: ng.seq,
                    finished: ng.finished, result: ng.result, showResult: ng.showResult,
                    history: ng.history.slice(-8),
                },
            };
        },
    },

    // 流れる4択の時計（項目の数×間隔。最後の項目は1秒長く見せる — テスター69）。流れない問題は null
    flowTimer: function (q, conf) {
        const RE = App.RuleEngine, kind = RE.flowKind(conf || {}, q);
        if (!kind) return null;
        const flow = { kind, n: q.c.length, ms: RE.flowSec(conf) * 1000 };
        return { flow, totalMs: flow.n * flow.ms + 1000 };
    },

    // ---------- プレビューに出す項目（遊ぶ順） ----------
    //   o … { q, conf, i, qs, title, players(phase) }。players は見本の人: 'wait' まだ答えていない／'answered' 答えたが判定の前／'judged' 判定の後
    //   返す1行 … { k: 場面の印, t: 名前, ps: 見本の人の段, status: その時に部屋へ書かれている中身 }
    //   印 'question' は、書いている物が映る場面（作る画面の小さなモニターもこれ）。どの形式にも必ず1つある
    list: function (o) {
        const S = this, conf = o.conf || {}, i = o.i || 0, q = S.marked(o.q, conf, i);
        const c = { ...o, q, conf, i, turn: 0 };
        const out = [];
        const add = (k, t, ps, make) => out.push({ k, t, ps, status: () => ({ programTitle: o.title, ...make() }) });
        const ps = o.players('judged'), ids = Object.keys(ps), first = { id: ids[0], name: ps[ids[0]].name };
        const wins = ids.filter(id => ps[id].lastResult === 'win');
        const names = wins.map(id => ps[id].name);
        const ask = () => ({ ...S.st.question({ ...c, who: first }), typeAt: null, typeCps: null });
        const order = S.order(o.q, conf, i, o.qs);
        // 前の段で書いた物は、次の段でも残っている（Firebase の update と同じ）
        const keep = { qNumLabel: S.st.bridge(c).qNumLabel };
        order.forEach((n) => {
            if (n === 0) add('title', 'タイトル', 'wait', () => S.st.title(c));
            if (n === 1) add('bridge', '第○問', 'wait', () => S.st.bridge(c));
            if (n === 2) {
                if (S.isTerritory(conf)) { S.territoryScenes(c, first, add); return; }
                if (S.isPanel(q)) { S.panelScenes(c, first, add); return; }
                if (q.type === 'numgame') { S.ngScenes(c, ps, add); return; }
                if (/^assoc/.test(q.type || '')) {
                    // 連想: 出した時はヒントが閉じている → 司会者が1つずつ開く（いちばん場所を取る、全部開いた時を見せる）
                    add('start', '問題', 'wait', () => ({ ...keep, ...ask() }));
                    keep.revealedMulti = Object.fromEntries((q.c || []).map((_, k) => [k, true]));
                    add('question', 'ヒント', 'wait', () => ({ ...keep, ...ask() }));
                    return;
                }
                const f = S.flowTimer(q, conf);
                add('question', '問題', 'wait', () => ({ ...keep, ...ask(), timer: S.timer(conf, f) }));
                if (S.isDout(q) && conf.mode !== 'normal') {
                    const trap = new Set([].concat(q.correct).map(Number)), safe = (q.c || []).map((_, k) => k).filter(k => !trap.has(k));
                    const by = (l) => ({ takenChoices: l, takenBy: Object.fromEntries(l.map((k, n) => [k, ps[ids[n % ids.length]].name])) });
                    add('card', 'カード', 'wait', () => ({ ...keep, ...S.st.question({ ...c, who: { id: ids[1], name: ps[ids[1]].name } }), ...by(safe.slice(0, 1)) }));
                    Object.assign(keep, by(safe));
                    names.splice(0, names.length, ...ids.slice(0, safe.length).map(id => ps[id].name));
                }
            }
            // 一斉は、判定が「正解」の時（カードはまだ白い）。ほかは、判定してから名前を出す
            if (n === 4) add('result', S.winnersName(q, conf), conf.mode === 'normal' ? 'answered' : 'judged', () => ({ ...keep, ...S.st.open({ ...c, names, done: order.includes(5) && order.indexOf(5) < order.indexOf(4) }) }));
            if (n === 5) {
                const steps = S.rankSteps(q, conf);
                const wall = order.indexOf(4) >= 0 && order.indexOf(4) < order.indexOf(5) && conf.mode === 'normal' ? { wallQ: i } : {};
                const gains = conf.mode !== 'normal' ? names.map(nm => ({ n: nm, g: (Object.values(ps).find(p => p.name === nm) || {}).lastGain || 0 })) : null;
                const hints = keep.revealedMulti && conf.mode !== 'normal' ? names.map(nm => ({ n: nm, h: (q.c || []).length })) : null;
                const make = (shown) => () => ({ ...keep, ...wall, ...S.st.answer({ ...c, shown, winners: names, gains, hints }) });
                if (steps && steps.length > 1) steps.forEach((t, k) => add(k === steps.length - 1 ? 'answer' : `place${k + 1}`, t, k === steps.length - 1 ? 'judged' : 'answered', make(k + 1)));
                else add('answer', '正解', 'judged', make());
            }
        });
        if ((order.includes(4) || order.includes(5)) && S.wantScores(conf)) {
            add('scores', '得点', 'judged', () => S.st.scores({ ...c, gains: wins.map(id => ({ k: id, g: ps[id].lastGain || 0 })) }));
        }
        return out;
    },
    // 出題した時の時計（止めて見せる）。流れる4択は1つ目が流れている所
    timer: function (conf, f) {
        const t = App.Studio && App.Studio._timerConf ? App.Studio._timerConf(conf) : { on: false };
        if (!f && (!t.on || t.kind === 'personal')) return null;
        const total = f ? f.totalMs : t.totalMs;
        return { kind: f ? 'per_q' : t.kind, totalMs: total, remainMs: f ? total - f.flow.ms * 0.4 : total, running: false, startAt: null, hidden: !f && this.timerHidden(t.kind, conf), flow: f ? f.flow : null };
    },
    // 時限爆弾の時間を隠す（G16）— モニターと解答者には出さない（司会者には出す）
    timerHidden: function (kind, conf) { return !!(kind === 'per_q' && (conf || {}).timerOnExpire === 'bomb' && conf.bombHide); },

    // パネル: 盤 → 選んだ問題（表に出していない問題文・画像がある時）→ 開いた1マス → 残りの答え
    panelScenes: function (c, first, add) {
        const PB = App.PanelBoard, open = c.q.panels.findIndex(p => p && !p.blank);
        const game = () => PB.newGame(c.q, c.conf);
        const show = (pb, who) => PB.payload(pb, { i: c.i, mode: c.conf.mode, ans: who || null, players: c.players('judged') });
        const at = (() => { const l = game().panels; const k = l.findIndex(p => !p.blank && p.pq); return k >= 0 ? k : open; })();
        const sel = () => { const pb = game(); pb.sel = at; return show(pb, first.id); };
        const asks = !c.q.panelSay && (() => { const p = sel().pb; return !!(p.selQ || p.selImg); })();
        const turn = ['turn', 'solo'].includes(c.conf.mode) ? first.id : null;
        add(asks ? 'board' : 'question', 'パネル', 'wait', () => show(game(), turn));
        if (asks) add('question', '問題', 'wait', sel);
        if (at < 0) return;
        const won = () => {
            const pb = game();
            const pts = PB.ptsOf(pb, at, c.conf, c.q, { streak: 1 });
            PB.take(pb, at, first.id, first.name);
            PB.settle(pb, { idx: at, ok: true, name: first.name, pid: first.id, timeout: false, pts });
            pb.finished = !PB.remain(pb);
            return pb;
        };
        add('answer', '正解', 'judged', () => show(won()));
        if (!won().finished) add('rest', '残りの答え', 'judged', () => { const pb = won(); pb.finished = true; pb.revealAll = true; return show(pb); });
    },
    // カウントアップ: 盤 → 引いたカード → 結果
    ngScenes: function (c, ps, add) {
        const N = this.ng, ids = Object.keys(ps), names = Object.fromEntries(ids.map(id => [id, ps[id].name]));
        const game = () => N.newGame(c.q, c.conf, ids, names);
        add('question', '問題', 'wait', () => N.payload(game(), c.i, ids[0]));
        if (!(c.q.items || []).length) return;
        add('card', 'カード', 'wait', () => { const ng = game(); N.take(ng, ids[0], 0); return N.payload(ng, c.i, ids[0]); });
        add('end', '結果', 'judged', () => {
            const ng = game();
            let loser = null;
            for (let k = 0; k < ng.items.length && !loser && (ng.rule === 'burst' || k < ids.length); k++) if (N.take(ng, ids[k % ids.length], k) && ng.rule === 'burst') loser = ids[k % ids.length];
            ng.finished = true; ng.result = N.result(ng, loser); ng.showResult = true;
            return N.payload(ng, c.i, null);
        });
    },
    // 陣取り: 盤面全体で1問。盤 → 選んだマス → 取ったマス
    territoryScenes: function (c, first, add) {
        const T = App.Territory;
        const make = (fn) => () => {
            const t = T.newBoard(c.qs, c.conf);
            const at = Math.max(0, t.qcells.indexOf(true));
            Object.assign(t, { show: true, phase: 'open', round: 1 });
            const by = fn ? fn(t, at) : null;
            return { step: 'answering', qIndex: c.i, isBuzzActive: !fn && t.mode === 'buzz', currentAnswerer: by, currentAnswererName: by ? first.name : null, tp: T.payload(t) };
        };
        add('question', 'パネル', 'wait', make());
        add('cell', '問題', 'wait', make((t, at) => { Object.assign(t, { phase: 'judge', picking: first.id, cur: at }); t.colors[first.id] = 0; return first.id; }));
        add('answer', '正解', 'judged', make((t, at) => { t.colors[first.id] = 0; t.cells[at] = first.id; Object.assign(t, { phase: 'result', picking: first.id, last: { idx: at, flips: [], by: first.id }, seq: 1 }); return first.id; }));
    },
};
