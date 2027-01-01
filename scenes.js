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
    isDout: function (q) { return App.isDobonQ(q); }, // 決まりは host_core.js（解答者の軽いページにも要る）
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
    // 流れる2択 — 言葉ごとの答えは正解の画面で点と一緒に見せるので、解答だけの画面をはさまない
    isTwo: function (q, conf) { return App.RuleEngine.flowKind(conf, q) === 'two'; },
    // 流れる4択の早い者勝ち — だれが何を取ったかは流れている間に見せているので、解答だけの画面をはさまない
    isGrab: function (q, conf) { return App.RuleEngine.grabOn(conf, q); },
    // スライドショーの「正解の発表: なし」— 1問ずつの一問一答（ノンストップ）だけ
    noReveal: function (q, conf) { return App.RuleEngine.slideNoReveal(conf, (q || {}).type); },
    // 出さない場面の印をそろえた問題（正解の発表なしは、第◯問を最初の1回だけ残して、解答・正解をはさまない）
    marked: function (q, conf, i) {
        if (this.isTwo(q, conf) || this.isGrab(q, conf)) return { ...q, isResHidden: true };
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
    // 「正解」の時に、全員の答えを自動で判定する問題（手書き・口頭は司会者が判定、早押し・ドボンは1人ずつ判定済み）
    autoJudge: function (q, conf) { return (conf || {}).mode !== 'buzz' && ['choice', 'sort', 'letter_select'].includes((q || {}).type) && !this.isDout(q); },
    // 1人で挑戦の最初のライフ（soloLife: 0=無制限）
    soloLife: function (conf) { const c = conf || {}, n = c.soloLife === undefined || c.soloLife === null ? 3 : Number(c.soloLife); return n > 0 ? n : Infinity; },
    winnersName: function (q, conf) { return (conf || {}).mode === 'normal' ? '解答' : this.isDout(q) ? 'セーフ' : '正解者'; },

    // 司会の段の並び（setStep の番号: 0 タイトル／1 第○問／2 出題／4 解答オープン・正解者／5 正解）
    //   bridge … 読込画面で「第○問を出す」を外した時は false
    order: function (q0, conf0, i, qs, bridge) {
        const conf = App.Deck.confFor(conf0, q0); // フリーは画面ごとに解答権が違う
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
    // 正解（盤は、答えが全部出たあと）の次に、解説だけの画面をはさむか。出し方を決めるのは reveal.js noteMode
    hasNote: function (q, conf) { return !!q && !!App.Reveal && App.Reveal.noteMode(q, conf || {}) === 'next' && !!App.Reveal.noteText(q); },
    // 正解のあとに得点の画面をはさむか（ルール › 正解者の発表「得点の画面も」）
    wantScores: function (conf) { return !!App.Reveal && App.Reveal.winnerShow(conf) === 'scores'; },

    answerText: function (q, conf) {
        if (!q) return '';
        if (this.isPanel(q)) return `${q.panels.filter(p => !(p && p.blank)).length}枚のパネル`;
        if (q.type === 'numgame') return `${(q.items || []).length}項目・目標${q.target || 0}${q.unit || ''}`;
        if (this.isTwo(q, conf)) return App.Flow.twoText(q, q.correct);
        if (q.type === 'choice' && q.c) {
            if (Array.isArray(q.correct)) return q.correct.map(i => App.ChoiceName(q, i)).join(' / ');
            return q.c[q.correctIndex !== undefined ? q.correctIndex : q.correct];
        }
        if (q.type === 'letter_select') return q.steps ? q.steps.map(s => s.correct).join('') : q.correct;
        const R = App.RankPick;
        if (q.type === 'sort' && q.rp === 'rl' && R) return R.correctText(q, conf || {});
        if (q.type === 'sort') {
            const u = App.RankUnit(q), no = (l) => l.map((x, i) => `${i + 1}${u || '.'} ${x}`).join('　');
            if (Array.isArray(q.correct)) return no(q.correct.map(idx => q.c[idx]));
            if (typeof q.correct === 'string') return no((q.rp && R ? q.correct.slice(0, R.revealLen(q, conf)) : q.correct).split('').map(ch => q.c[ch.charCodeAt(0) - 65]));
        }
        return Array.isArray(q.correct) ? q.correct.join(' / ') : q.correct;
    },

    // ---------- 各段で部屋へ書く中身 ----------
    NOW: { '.sv': 'timestamp' }, // サーバーの時刻（firebase.database.ServerValue.TIMESTAMP と同じ）
    // 問題の番号の字 — 問題ごとの文言・サドンデスの名前（sudden.js）・「第◯問」
    qLabel: function (o) { return App.Sudden.title(o.qs, o.conf, o.i) || (o.q && o.q.qNumText) || `第${App.RuleEngine.qNo(o.i, (o.conf || {}).qNumBase)}問`; },
    turnIndex: function (conf, n) { return ['turn', 'solo'].includes((conf || {}).mode) ? (n || 0) : null; },
    st: {
        // 答える順番が決まった時（順番・ソロ）
        turnOrder: (ids, names) => ({ turnOrder: ids, turnOrderNames: names, turnIndex: 0, isTurnMode: true }),
        // 1人で挑戦の残りライフ（無制限は出さない）
        soloLives: (n) => ({ soloLives: Number.isFinite(n) ? Math.max(0, n) : null }),
        // 今答える人（null … いなくなった）
        answerer: (p) => ({ currentAnswerer: p ? p.id : null, currentAnswererName: p ? p.name : null }),
        // 早押しで押した人。ids … 押した順
        buzzed: (p, ids) => ({ currentAnswerer: p.id, currentAnswererName: p.name, isBuzzActive: false, buzzOrder: ids }),
        // 流れる4択の早い者勝ちで取られたカード（取られた順）[{ k 番号, name }]
        taken: (l) => ({ takenChoices: l.map(x => x.k), takenBy: Object.fromEntries(l.map(x => [x.k, x.name])) }),
        // 自動の判定（autoJudge）の後。wins … 早い順（または点の多い順）[{ name, ms, out }]、payout … 予想の倍率 [{k,x}]
        judged: (wins, payout) => ({ speedRanking: wins.slice(0, 10).map((w, i) => ({ name: w.name || '---', ms: w.ms ?? null, rank: w.rank || i + 1, out: w.out || null })), rpPayout: payout && payout.length ? payout : null }),
        // ready … 準備画面（参加の QR なし）。無ければ参加の画面 — 決めるのは司会者の端末だけ（host_studio.js _ready）
        title: (o) => ({ step: 'standby', qIndex: o.i, programTitle: o.title, ready: o.ready ? true : null, switching: null, turnIndex: App.Scenes.turnIndex(o.conf, o.turn) }),
        bridge: (o) => {
            const bet = App.Scenes.betting(o.conf, o.qs);
            return {
                step: 'reveal_q_num', qIndex: o.i, qNumOf: o.i, // qNumOf … 見出しがどの問題の物か（次の問題で第◯問の画面を飛ばしても、前の番号が残らないように — choice_skin.js labelOf）
                qNumLabel: App.Scenes.qLabel(o),
                bet: bet || null, betTitle: bet ? (o.q.title || null) : null,
                turnIndex: App.Scenes.turnIndex(o.conf, o.turn),
            };
        },
        // who … 順番・ソロで今の番の人 { id, name }、nominator … 指名する人 { id, name }
        question: (o) => {
            const S = App.Scenes, c = o.conf || {}, read = S.readAloud(o.q, c);
            const base = { qIndex: o.i, qText: read ? null : o.q.q, ...(c.sudden ? { qNumLabel: S.qLabel(o), qNumOf: o.i } : {}), ...(App.Deck.is(o.q) ? { dkStep: 0 } : {}) }; // サドンデスは、番号の場面を飛ばす設定でも名前を出す。dkStep … フリーの画面で「次を出す」を押した数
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
        // 解説の画面。段は正解のまま（解答者の端末は変わらない）、noteQ … 解説を出している問題の番号
        note: (o) => ({ step: 'reveal_correct', noteQ: o.i }),
        // gains … この問題で入った点 [{ k: 参加者, g }]
        scores: (o) => ({ step: 'intermediate_ranking', rankGains: o.gains && o.gains.length ? o.gains : null, rankLabel: `${App.Scenes.qLabel({ ...o, q: null })}の結果` }),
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
        current: (ng) => (ng.finished || !ng.order.length ? null : ng.order[ng.turnIdx % ng.order.length] || null),
        active: (ng) => ng.order.filter(id => !ng.out[id]),
        // 引いたあと、終わりなら { loser }・{}、続くなら null
        //   1周が終わった時、残りの項目が引く人数より少なければそこで終える（前は項目数が人数で割り切れないと、1人だけ多く引けた）
        over: function (ng, pid, bust) {
            if (ng.rule === 'burst' && bust) return { loser: pid };
            if (ng.used.length >= ng.items.length) return {};
            const active = ng.rule === 'burst' ? ng.order : this.active(ng);
            if (ng.rule === 'blackjack' && !active.length) return {};
            ng.picks = ng.picks || {};
            ng.picks[pid] = (ng.picks[pid] || 0) + 1;
            const counts = active.map(id => ng.picks[id] || 0);
            return active.length && counts.every(c => c === counts[0]) && ng.items.length - ng.used.length < active.length ? {} : null;
        },
        // 次の人へ（脱落・ストップした人は飛ばす）
        next: function (ng) {
            const n = ng.order.length;
            for (let k = 1; k <= n; k++) {
                const i = (ng.turnIdx + k) % n;
                if (ng.rule === 'burst' || !ng.out[ng.order[i]]) { ng.turnIdx = i; break; }
            }
            ng.resolved = false;
        },
        // 勝った人に得点（ルール › 正解 › 勝った人。前は問題の配点）・負けた人は減点（ルール › 誤答）
        //   超えさせた人の負け: 負けは超えさせた人だけ。近い人が勝ち: 勝った人のほかは全員負け
        score: function (ng, id, q, conf) {
            const win = (ng.result.winners || []).includes(ng.names[id]);
            if (conf.sudden) return { win, pts: 0 }; // サドンデスは点を動かさない
            if (win) return { win, pts: conf.uniformPts !== undefined && conf.uniformPts !== '' ? Number(conf.uniformPts) || 0 : (q.points || 1) };
            const lost = ng.rule === 'burst' ? ng.result.loser === ng.names[id] : true;
            return { win, pts: lost ? -Math.max(0, Number(conf.ngLoss) || 0) : 0 };
        },
        // 見本: 最後まで1枚ずつ引く。each(ng, 今の人) … 引くたびに呼ぶ
        play: function (ng, each) {
            for (let k = 0; k < ng.items.length && !ng.finished; k++) {
                const id = this.current(ng), over = this.over(ng, id, this.take(ng, id, k));
                if (over) { ng.finished = true; ng.result = this.result(ng, over.loser); }
                if (each) each(ng, this.current(ng));
                if (!over) this.next(ng);
            }
            return ng;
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

    // 流れる問題の時計（問題を読む時間＋項目の数×間隔。4択の最後の項目は1秒長く見せる — テスター69。残り枚数を隠す時と2択は、どれも同じ秒）。流れない問題は null
    flowTimer: function (q, conf) {
        const RE = App.RuleEngine, kind = RE.flowKind(conf || {}, q);
        if (!kind) return null;
        const flow = { kind, n: q.c.length, ms: RE.flowSec(conf) * 1000, lead: RE.flowLead(conf) * 1000 };
        return { flow, totalMs: flow.lead + flow.n * flow.ms + (kind === 'pick' && !RE.flowHide(conf) ? 1000 : 0) };
    },

    // ---------- プレビューに出す項目（遊ぶ順） ----------
    //   o … { q, conf, i, qs, title, players(phase) }。players は見本の人: 'wait' まだ答えていない／'answered' 答えたが判定の前／'judged' 判定の後
    //   返す1行 … { k: 場面の印, t: 名前, ps: 見本の人の段, status: その時に部屋へ書かれている中身 }
    //   印 'question' は、書いている物が映る場面（作る画面の小さなモニターもこれ）。どの形式にも必ず1つある
    list: function (o) {
        const S = this, conf = App.Deck.confFor(o.conf || {}, o.q), i = o.i || 0, q = S.marked(o.q, conf, i), out = [];
        const all = conf.mode === 'normal', turn = ['turn', 'solo'].includes(conf.mode), dout = S.isDout(q) && !all;
        const ps = o.players('judged'), ids = Object.keys(ps), one = (n) => ({ id: ids[n], name: ps[ids[n]].name }), first = one(0);
        const wins = ids.filter((id, k) => conf.mode === 'solo' ? !k : ps[id].lastResult === 'win').map(id => ({ id, ...ps[id] }));
        const names = wins.map(w => w.name), order = S.order(o.q, conf, i, o.qs), c = { ...o, q, conf, i, turn: 0, first };
        // 部屋の中身は、前の段で書いた物に次の段の物を重ねていく（Firebase の update と同じ）
        let room = { programTitle: o.title };
        const put = (x) => { room = { ...room, ...x }; };
        const add = (k, t, ps, x) => { put(x); out.push({ k, t, ps, status: room }); };
        const line = conf.mode === 'solo' ? ids.slice(0, 1) : ids; // 1人で挑戦は、選んだ1人だけ
        if (turn) put(S.st.turnOrder(line, line.map(id => ps[id].name)));
        if (conf.mode === 'solo') put(S.st.soloLives(S.soloLife(conf)));
        if (S.isTerritory(conf)) put({ tp: App.Territory.payload(App.Territory.newBoard(o.qs, conf)) });
        order.forEach((n) => {
            if (n === 0) add('title', 'タイトル', 'wait', S.st.title({ ...c, ready: true }));
            if (n === 1) add('bridge', '第○問', 'wait', S.st.bridge(c));
            if (n === 2) {
                if (S.isTerritory(conf)) { S.territoryScenes(c, add); return; }
                if (S.isPanel(q)) { S.panelScenes(c, add); return; }
                if (q.type === 'numgame') { S.ngScenes(c, ps, add); return; }
                const f = S.flowTimer(q, conf), ask = { ...S.st.question({ ...c, who: first }), typeAt: null, typeCps: null, timer: S.timer(conf, f) };
                if (/^assoc/.test(q.type || '')) {
                    // 連想: 出した時はヒントが閉じている → 司会者が1つずつ開く（いちばん場所を取る、全部開いた時を見せる）
                    add('start', '問題', 'wait', ask);
                    add('question', 'ヒント', 'wait', { revealedMulti: Object.fromEntries((q.c || []).map((_, k) => [k, true])) });
                } else add('question', App.Deck.kind(q) === 'none' && App.Deck.is(q) ? '画面' : '問題', 'wait', ask);
                if (App.Deck.is(q)) for (let n = 1; n <= App.Deck.steps(q); n++) add(`step${n}`, `${n}つ目`, 'wait', { dkStep: n });
                if (dout) {
                    const trap = new Set([].concat(q.correct).map(Number)), safe = (q.c || []).map((_, k) => k).filter(k => !trap.has(k));
                    const by = (l) => ({ takenChoices: l, takenBy: Object.fromEntries(l.map((k, n) => [k, one(n % ids.length).name])) });
                    add('card', 'カード', 'first', { ...by(safe.slice(0, 1)), ...S.st.answerer(one(1)) });
                    put({ ...by(safe), ...S.st.answerer(null) });
                } else if (S.isGrab(q, conf)) {
                    // 早い者勝ち: 正解のカードが取られた所（流れはそのカードで止まり、締め切る — flow_quiz.js Grab）
                    const took = ids.flatMap(id => App.RuleEngine.flowTaken(ps[id].lastAnswer).map(k => ({ k, name: ps[id].name }))).sort((a, b) => a.k - b.k);
                    if (took.length) add('card', 'カード', 'answered', { step: 'closed', ...S.st.taken(took) });
                } else if (conf.mode === 'buzz') put(S.st.buzzed(first, [first.id]));
                else if (conf.mode === 'nominate') put(S.st.answerer(null)); // 指名は、判定したら外れる
                else if (turn && conf.slideshow) put(S.st.answerer(null)); // 〇のあと、自動で正解へ進む
            }
            // 一斉は、判定が「正解」の時（カードはまだ白い）。ほかは、判定してから名前を出す
            if (n === 4) add('result', S.winnersName(q, conf), all ? 'answered' : 'judged', { timer: null, ...S.st.open({ ...c, names, done: order.includes(5) && order.indexOf(5) < order.indexOf(4) }) });
            if (n === 5) {
                const steps = S.rankSteps(q, conf), auto = all && S.autoJudge(q, conf); // 順番・指名は、答えた時に判定済み
                const gains = auto || conf.mode === 'solo' ? null : wins.map(w => ({ n: w.name, g: w.lastGain || 0 }));
                const hints = !auto && room.revealedMulti ? names.map(nm => ({ n: nm, h: (q.c || []).length })) : null;
                const make = (shown) => ({ timer: null, ...S.st.answer({ ...c, shown, winners: auto ? null : names, gains, hints }) });
                const judged = auto ? o.judged() : {};
                if (steps && steps.length > 1) steps.forEach((t, k) => { const last = k === steps.length - 1; add(last ? 'answer' : `place${k + 1}`, t, last ? 'judged' : 'answered', { ...make(k + 1), ...(last ? judged : {}) }); });
                else add('answer', '正解', 'judged', { ...make(), ...judged });
                if (S.hasNote(q, conf)) add('note', '解説', 'judged', S.st.note(c));
            }
        });
        if ((order.includes(4) || order.includes(5)) && S.wantScores(conf)) add('scores', '得点', 'judged', S.st.scores({ ...c, gains: wins.map(w => ({ k: w.id, g: w.lastGain || 0 })) }));
        return out;
    },
    // 出題した時の時計（止めて見せる）。流れる4択は1つ目が流れている所
    timer: function (conf, f) {
        const t = App.Studio && App.Studio._timerConf ? App.Studio._timerConf(conf) : { on: false };
        if (!f && (!t.on || t.kind === 'personal')) return null;
        const total = f ? f.totalMs : t.totalMs;
        return { kind: f ? 'per_q' : t.kind, totalMs: total, remainMs: f ? total - f.flow.lead - f.flow.ms * 0.4 : total, running: false, startAt: null, hidden: this.timerHidden(f ? 'per_q' : t.kind, conf), flow: f ? f.flow : null };
    },
    // 時間をモニターと解答者に出さない（司会者には出す）— 時限爆弾の時間を隠す（G16）／流れる4択の残り枚数「？」（残り時間から枚数が分かる）
    timerHidden: function (kind, conf) {
        const c = conf || {};
        return kind === 'per_q' && !!(c.slideshow ? c.slideKind === 'pick' && App.RuleEngine.flowHide(c) : c.timerOnExpire === 'bomb' && c.bombHide);
    },

    // 見本で選ぶマス（問題文のある最初のマス）
    panelAt: function (pb) {
        const cell = (f) => pb.panels.findIndex(p => !p.blank && f(p)), withQ = cell(p => p.pq);
        return withQ >= 0 ? withQ : cell(() => true);
    },
    // パネル: 盤 → 選んだ問題（表に出していない問題文・画像がある時）→ 開いた1マス → 残りの答え
    panelScenes: function (c, add) {
        const PB = App.PanelBoard, pb = PB.newGame(c.q, c.conf), mode = c.conf.mode, players = c.players('judged'), first = c.first;
        const show = (who) => JSON.parse(JSON.stringify(PB.payload(pb, { i: c.i, mode, ans: who ? first.id : null, players })));
        const at = this.panelAt(pb);
        const board = show(['turn', 'solo'].includes(mode)), buzz = mode === 'buzz' ? App.Scenes.st.buzzed(first, [first.id]) : {};
        pb.sel = at;
        const picked = { ...buzz, ...show(true) }, asks = !pb.say && !!(picked.pb.selQ || picked.pb.selImg);
        add(asks ? 'board' : 'question', 'パネル', 'wait', board);
        if (asks) add('question', '問題', 'wait', picked);
        if (at < 0) return;
        const pts = PB.ptsOf(pb, at, c.conf, c.q, { streak: 1 });
        PB.take(pb, at, first.id, first.name);
        PB.settle(pb, { idx: at, ok: true, name: first.name, pid: first.id, timeout: false, pts });
        pb.finished = !PB.remain(pb);
        add('answer', '正解', 'judged', { ...(asks ? {} : buzz), ...show(false) });
        if (!pb.finished) {
            Object.assign(pb, { finished: true, revealAll: true });
            add('rest', '残りの答え', 'judged', show(false));
        }
        if (this.hasNote(c.q, c.conf)) add('note', '解説', 'judged', { noteQ: c.i });
    },
    // カウントアップ: 盤 → 引いたカード → 結果
    ngScenes: function (c, ps, add) {
        const N = this.ng, ids = Object.keys(ps), ng = N.newGame(c.q, c.conf, ids, Object.fromEntries(ids.map(id => [id, ps[id].name])));
        const show = (cur) => JSON.parse(JSON.stringify(N.payload(ng, c.i, cur)));
        add('question', '問題', 'wait', show(ids[0]));
        N.play(ng, (_, cur) => { if (ng.used.length === 1) add('card', 'カード', 'wait', show(cur)); });
        if (!ng.finished) return;
        ng.showResult = true;
        add('end', '結果', 'judged', show(null));
    },
    // 陣取り: 盤面全体で1問。盤 → 選んだマス → 取ったマス
    territoryScenes: function (c, add) {
        const T = App.Territory, t = T.newBoard(c.qs, c.conf), at = Math.max(0, t.qcells.indexOf(true)), first = c.first;
        const show = () => JSON.parse(JSON.stringify(T.payload(t)));
        Object.assign(t, { show: true, phase: 'open', round: 1 });
        if (t.mode === 'turn') { Object.assign(t, { phase: 'pick', picking: first.id }); t.colors[first.id] = 0; }
        add('question', 'パネル', 'wait', { qIndex: c.i, tp: show(), ...T.openStatus(t), ...(t.mode === 'turn' ? T.pickStatus(t, first.id, first.name) : {}) });
        t.colors[first.id] = 0;
        Object.assign(t, { phase: 'judge', picking: first.id, cur: at });
        add('cell', '問題', 'wait', { tp: show(), ...T.pickStatus(t, first.id, first.name) });
        t.cells[at] = first.id;
        Object.assign(t, { phase: 'result', cur: -1, last: { idx: at, flips: [], by: first.id }, seq: 1 });
        add('answer', '正解', 'judged', { tp: show() });
    },
};
