/* =========================================================
 * rule_card.js — 司会者の画面の「？」（配点とルール。2026-12-31 持ち主「配点何点だっけ？って瞬間多かった」）
 *
 *   上の帯の「…」の左の「？」で、今の問題の配点を大きく、その下にルールを短い行で出す（App.Sheet）。
 *   文は書かない（名前と値だけ）。点は rule_engine.js・rank_pick.js の計算から出し、ここで決め直さない。
 *   待合室の「配点とルール」も同じ物を開き、解答者の待合室の3枚の札（tiles）も同じ中身から作る
 *   （前は文・札・ルールの画面がそれぞれ別に書いてあり、設定を足すとずれた。2026-12-31 持ち主「どうやったら不整合が起きないか？という観点で」）。
 *   今の段（開いたヒントの数・選んだパネル・ソロ挑戦の次の段）は薄い金。
 *   呼び名はルールの画面（rule_panel.js・card_rules.js・host_config.js）と同じ。試験は dev/tests/rule_card.js
 * =======================================================*/
window.App = window.App || {};

App.RuleCard = {
    NAME: '配点とルール', // 「？」の名前と、待合室で同じ物を開くボタンの名前（2026-12-31 持ち主。前の待合室は「今回の遊び方」）

    // 点の並び・ルールの行 — { gain: [[名前, 値, 今か]], other: [[名前, 値]], rules: [[名前, 値]] }
    //   live … { hint 開いたヒントの数, sel 選んだパネルの番号, level ソロ挑戦の上がった段 }
    build: function (conf, questions, q, live) {
        const c = conf || {}, qs = questions || [], at = live || {};
        q = q || qs[0] || {};
        const RE = window.App.RuleEngine, ctx = RE.context(c, qs);
        const pt = (n) => `${n}点`, up = (n) => `+${n}点`, down = (n) => (Number(n) > 0 ? `−${n}点` : '0点');
        const pts = (info, x) => RE.correctPoints(c, x || q, Object.assign({ rank: 1 }, info)); // 一番乗りは別に出すので、2番目の人の点
        const gain = [], other = [], more = [];
        const isPanel = !!q.panel, isDobon = q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi), isCount = q.type === 'numgame';
        const race = c.gameType === 'timerace', terr = c.gameType === 'territory', host = c.scoreType === 'host' && !race;
        const grab = RE.grabOn(c, q);
        const near = RE.isNear(c, q), solo = c.mode === 'solo';
        const S = window.App.Studio, L = solo && S && S.ladderOf ? S.ladderOf(c) : null;
        const st = c.scoreType || 'uniform';
        let miss = true; // 誤答の点を出すか

        // ---- 正解の点 ----
        if (c.sudden) { // サドンデスの間（sudden.js）: 点は動かない
            gain.push(['正解', '勝ち残り']); miss = false;
        } else if (L) {
            L.v.forEach((v, i) => gain.push([L.safe.includes(i + 1) ? `${i + 1}段・保証` : `${i + 1}段`, String(v), i === (at.level || 0)]));
            miss = false;
        } else if (solo && !RE.AUTO_JUDGE_TYPES.includes(q.type)) {
            miss = false; // 口頭・手書きのソロ挑戦は、正解の数だけ数える
        } else if (terr) {
            gain.push(['1マス', '1枚']); miss = false;
        } else if (q.rp) {
            this.rankPick(c, q, gain, other, more); miss = false;
        } else if (isCount) {
            const burst = (c.ngWin || (q.ngRule === 'burst' ? 'burst' : 'near')) === 'burst';
            const v = c.uniformPts !== undefined && c.uniformPts !== '' ? Number(c.uniformPts) || 0 : (q.points || 1);
            gain.push([burst ? 'ほかの人' : '勝った人', pt(v)]);
            gain.push([burst ? '超えさせた人' : '負けた人', down(Number(c.ngLoss) || 0)]);
            miss = false;
        } else if (isDobon) {
            gain.push(['セーフ', pt(pts())]);
            const hit = c.cdHit || (Number(c.wrongDeduct) > 0 ? 'deduct' : 'zero');
            gain.push(['ドボンした人', hit === 'out' ? '脱落' : hit === 'zero' ? '持ち点0' : down(RE.wrongLoss(c, q))]);
            miss = false;
        } else if (RE.flowKind(c, q) === 'two') {
            gain.push(['正解1つ', pt(RE.onePt(c))]);
            if (Number(c.flowAllBonus) > 0) other.push(['全部正解', up(Number(c.flowAllBonus))]);
            miss = false;
        } else if (host) {
            gain.push(['正解', '司会が決める']); miss = false;
        } else if (isPanel) {
            this.panel(c, q, at, gain);
        } else if (near) {
            if (st === 'near') {
                const t = Array.isArray(c.rankPts) && c.rankPts.length ? c.rankPts : [10, 5, 3];
                t.forEach((_, i) => gain.push([`${i + 1}位`, pt(RE.nearRankPts(c, i))]));
                gain.push([`${t.length + 1}位から`, pt(RE.nearRankPts(c, t.length))]);
            } else if (st === 'diff') {
                const u = RE.nearDiffUnit(q);
                if (RE.diffMinus(c, q)) {
                    gain.push(['ピタリ', pt(RE.diffExact(c))]);
                    gain.push([u ? `1${u}ずれ` : '差1', down(RE.diffRate(c))]);
                } else RE.nearBands(c).forEach(b => gain.push([b.w === 0 ? 'ピタリ' : `差${b.w}${u}以内`, pt(b.p)]));
            } else gain.push(['一番近い人', pt(pts())]);
            if (st !== 'diff' && Number(c.nearExactBonus) > 0) other.push(['ピタリ賞', up(Number(c.nearExactBonus))]);
            if (RE.can('nearOver', ctx, c).ok && c.nearOver === 'out') more.push(['超えたら', '失格']);
            miss = false;
        } else if (race) {
            gain.push(['正解', pt(1)]); miss = false;
        } else if (st === 'bet') {
            gain.push(['正解', '+賭けた点']);
            gain.push(['誤答', '−賭けた点']);
            more.push(['賭ける点', '持ち点まで'], ['少ない人の賭け', `${RE.betMax(c, 0)}点まで`]);
            miss = false;
        } else if (st === 'hint') {
            const n = Math.max(1, (q.c || []).length || (c.hintPts || []).length);
            for (let i = 1; i <= n; i++) gain.push([`ヒント${i}`, pt(pts({ hint: i })), i === at.hint]);
        } else if (st === 'pos' && /^ranking/.test(q.type || '')) {
            const len = Array.isArray(c.posPts) && c.posPts.length ? c.posPts.length : 1, n = Math.max((q.c || []).length, Array.isArray(q.correct) ? q.correct.length : 0) || len;
            for (let i = 0; i < Math.min(n, len); i++) gain.push([i === len - 1 && n > len ? `${i + 1}位から` : `${i + 1}位`, pt(pts({ pos: i }))]);
        } else if (st === 'ranked') {
            const t = Array.isArray(c.rankPts) && c.rankPts.length ? c.rankPts : [10, 5, 3];
            t.forEach((_, i) => gain.push([`${i + 1}位`, pt(RE.pointsForCorrect(c, q, i))]));
            gain.push([`${t.length + 1}位から`, pt(RE.pointsForCorrect(c, q, t.length))]);
        } else if (st === 'first') {
            const n = Math.max(1, parseInt(c.firstN) || 1);
            gain.push([`先着${n}人`, pt(RE.pointsForCorrect(c, q, 0))], [`${n + 1}人目から`, pt(RE.pointsForCorrect(c, q, n))]);
        } else if (st === 'time') {
            gain.push(['1秒あたり', pt(Number(c.timePtsPer) || 1)], ['最大', pt(pts({ ms: 0 }))]);
        } else if (q.type === 'sort' && c.sortPartial === 'per') {
            gain.push(['正解', pt(pts())], ['1つあたり', pt(Number(c.sortPartPts) || 1)]);
        } else gain.push([/^(multi|ranking)/.test(q.type || '') ? '1つ当てるごと' : RE.mostOn(c, q) ? '最多正解' : '正解', pt(pts())]);
        if (RE.mostOn(c, q)) more.push(['複数正解', '正解の数で競う']);

        // 並べ替えの部分点（全部正解の点と別に入る物）
        if (q.type === 'sort' && !q.rp && !host && !race && c.sortPartial === 'per' && st !== 'uniform') other.push(['1つあたり', pt(Number(c.sortPartPts) || 1)]);
        if (q.type === 'sort' && !q.rp && !host && !race && c.sortPartial === 'min') other.push([`${Number(c.sortPartMin) || 2}個合えば`, pt(Number(c.sortPartMinPts) || 1)]);

        // ---- 誤答 ----
        if (miss) {
            if (c.gameType === 'survival') other.push(['誤答', 'ミス1回']);
            else if (RE.hasRankLoss(c)) {
                const t = c.lossRankPts || [];
                t.forEach((_, i) => other.push([`誤答 ${i + 1}位`, down(RE.rankLoss(c, i))]));
                other.push([`誤答 ${t.length + 1}位から`, down(RE.rankLoss(c, t.length))]);
            } else other.push(['誤答', down(RE.wrongLoss(c, q))]);
            if (ctx.mode === 'normal' && !grab && c.gameType !== 'survival' && (RE.hasRankLoss(c) || RE.wrongLoss(c, q) > 0)) other.push(['無解答', c.noAnswerLoss === 'same' ? (RE.hasRankLoss(c) ? down(RE.noAnswerLoss(c, q)) : down(RE.wrongLoss(c, q))) : '0点']);
        }

        // ---- ボーナス ----
        const bonus = !L && !race && !terr && !host && !isCount && !q.rp;
        const ownPts = isPanel && (c.panelScore === 'count' && q.panelStyle !== 'board' || (q.panels || []).filter(p => p && !p.blank).every(p => window.App.PanelBoard.ownPts(p)));
        if (bonus && Number(c.fastBonus) > 0) other.push(['一番乗り', up(Number(c.fastBonus))]);
        if (bonus && !ownPts && Number(c.streakBonus) > 0) other.push(['連続正解', up(Number(c.streakBonus)) + (c.streakGrow ? 'ずつ' : '')]);
        if (bonus && c.mode === 'nominate' && c.stealOnMiss && !isPanel && Number(c.stealBonus) > 0) other.push(['横取り', up(Number(c.stealBonus))]);
        if (Number(c.allCorrectBonus) > 0 && !race && !isCount) other.push(['全問正解', up(Number(c.allCorrectBonus))]);
        if (isPanel && q.panelStyle !== 'board' && !terr) {
            const line = parseInt(c.panelLine !== undefined && c.panelLine !== null ? c.panelLine : q.panelLine) || 0;
            if (line) other.push(['1列ボーナス', up(line)]);
        }
        if (c.timeLimitEnabled === 'on' && c.timerOnExpire === 'skip' && Number(c.skipDeduct) > 0 && !['survival', 'timerace', 'territory'].includes(c.gameType)) other.push(['スルー', down(Number(c.skipDeduct))]);
        const own = host ? RE.hostGive(c).own : []; // 前のセットで自分で書いた札の点だけ。打つ数は決まっていないので出さない
        if (own.length) other.push(['その場の点', own.map(n => RE.chipText(n)).join(' ')]);

        const rules = this.rules(c, ctx, q, { isPanel, isDobon, isCount, L, solo, terr, near });
        rules.splice(1, 0, ...more); // 賭け方などは「解答」のすぐ下
        return { gain, other, rules };
    },

    // パネル — マスの点は判定と同じ所（panel_board.js cellPts）から
    panel: function (c, q, at, gain) {
        const PB = window.App.PanelBoard, all = q.panels || [];
        if (c.panelScore === 'count' && q.panelStyle !== 'board') { gain.push(['1マス', '1枚']); return; }
        const val = (p, i) => PB.cellPts(c, q, p, i);
        if (c.scoreType === 'pos' && window.App.RuleEngine.isRanking(q)) {
            all.map((p, i) => ({ p, i, n: PB.rankAt(p, i) })).filter(x => x.p && !x.p.blank).sort((a, b) => a.n - b.n).forEach(x => gain.push([`${x.n + 1}位`, `${val(x.p, x.i)}点`, x.i === at.sel]));
            return;
        }
        const live = all.map((p, i) => (p && !p.blank ? val(p, i) : null)).filter(v => v !== null);
        const kinds = [...new Set(live)].sort((a, b) => a - b);
        const sel = at.sel !== null && at.sel !== undefined && all[at.sel] ? val(all[at.sel], at.sel) : null;
        if (kinds.length <= 1) { gain.push(['1マス', `${kinds.length ? kinds[0] : val(null, 0)}点`, sel !== null]); return; }
        if (kinds.length <= 8) { kinds.forEach(k => gain.push([`${live.filter(v => v === k).length}マス`, `${k}点`, k === sel])); return; }
        if (sel !== null) gain.push([`${Number(at.sel) + 1}番`, `${sel}点`, true]);
        gain.push(['1マス', `${kinds[0]}〜${kinds[kinds.length - 1]}点`]);
    },
    // 予想（競馬・ルーレット・ヒット＆ブロー）
    rankPick: function (c, q, gain, other, rules) {
        const R = window.App.RankPick, RL = window.App.Roulette, v = (k) => R.val(c, k);
        const stake = R.stakeOn(c, q);
        if (q.rp === 'hb') {
            const max = v('rpHbMax'), one = (n) => R.score(c, q, R.correctStr(q), n).pts;
            const n = max > 0 ? Math.min(max, 8) : 8;
            for (let i = 1; i <= n; i++) {
                const rest = i === n || one(i) === one(i + 1) && (max <= 0 || i < max) && one(i) === one(max > 0 ? max : 99);
                gain.push([rest && (max <= 0 || i < max) ? `${i}回目から` : `${i}回目`, `${one(i)}点`]);
                if (rest) break;
            }
            if (max > 0) rules.push(['回数の上限', `${max}回`]);
            return;
        }
        if (q.rp === 'rl') {
            // 段ごと: マスの数と、倍率（決まった点の時は点）
            if (RL.isGrid(q)) RL.grid(q).blocks.forEach(b => gain.push([`${b.cells.filter(x => x.t).length}マス`, stake ? `×${b.x}` : `${RL.blockPts(c, b)}点`]));
            else RL.board(c).tiers.forEach((t, i) => {
                if (!stake) { gain.push([t.name, `${t.pts}点`]); return; }
                const x = t.groups.map(g => RL.odds(c, `${i}:${g.name}`, q)), lo = Math.min(...x), hi = Math.max(...x);
                gain.push([t.name, lo === hi ? `×${lo}` : `×${lo}〜${hi}`]);
            });
        } else {
            const H = (q.c || []).length, N = R.topN(q, c), keys = R.betsOf(q);
            keys.forEach(k => {
                const name = R.bet(k, N, H).name;
                if (stake) { const x = k === 'waku' ? R.fixedOdds(q, k) : R.odds(q, k); gain.push([name, x ? `×${x}` : '枠ごと']); return; }
                if (k === 'trio' && c.rpSetBy === 'per') { gain.push([`${name} 1つごと`, `${v('rpPerPts')}点`]); return; }
                gain.push([name, `${v(R.betPtsKey(k))}点`]);
                if (k === 'tri' && c.rpPart === 'per') gain.push([`${name} 部分点`, `1つ${v('rpPartPts')}点`]);
            });
            if (!stake && c.rpPay === 'on') rules.push(['配当', '当たりが少ないほど高い']);
        }
        if (stake) {
            other.push(['外れ', '−賭けた点']);
            rules.push(['賭ける点', '持ち点まで'], ['少ない人の賭け', `${window.App.RuleEngine.betMax(c, 0)}点まで`]);
        } else other.push(['外れ', '0点']);
    },

    // ---------------------------------------------------------
    // ルールの行（解答・誤答のあと・勝敗・時間）— 決めていない物は出さない
    // ---------------------------------------------------------
    rules: function (c, ctx, q, k) {
        const RE = window.App.RuleEngine, out = [];
        const add = (n, v) => { if (v) out.push([n, v]); };
        const mode = c.mode || 'normal';
        const who = RE.grabOn(c, q) ? '早い者勝ち' : k.solo ? 'ソロ挑戦' : q.rp ? (c.rpHbTurn === 'turn' && q.rp === 'hb' ? '順番' : '一斉') : (RE.WHO[mode] || {}).label;
        const how = k.isDobon || k.isCount || q.rp || k.near ? '' : k.isPanel ? (ctx.panelWrite ? '手書き' : '口頭') : (RE.HOW[RE.howKey(c, ctx)] || {}).label;
        add('解答', [who, how].filter(Boolean).join('・'));
        if (mode === 'turn' && c.turnFirst === 'low') add('最初の人', '点の低い人から');
        if (mode === 'nominate' && !k.isPanel && c.nominateBy === 'winner') add('指名する人', '前の正解者');
        if (mode === 'normal' && c.answerAttempts === 'multiple' && ctx.answerBy === 'written') add('解答回数', '複数回');
        if (ctx.writtenBuzz) add('順序', c.wbTiming === 'push_first' ? '押す→書く' : '書く→押す');
        if (RE.rankByAnswer(c)) add('順位', '解答順');

        if (k.isDobon) add('終わり方', c.cdEnd === 'all' ? 'セーフが無くなるまで' : 'ドボンが出たら');
        else if (k.isCount) {
            if (c.ngWin !== 'burst') { add('超えたら', c.ngBust === 'reset' ? '0に戻る' : 'アウト'); add('ストップ', c.ngStop === 'off' ? 'できない' : 'できる'); }
        } else if (mode === 'buzz') {
            const end = c.buzzWrongAction === 'end' && !ctx.wbContinue;
            add(RE.AFTER_WRONG_NAME, RE.afterWrong(c, ctx));
            const pen = c.buzzPenalty === 'reset_all' ? 'none' : (c.buzzPenalty || 'otetski');
            if (pen === 'rest') add('誤答者', `${parseInt(c.buzzRestCount) || 1}問休み`);
            else if (!end) add('誤答者', ctx.isAssoc && c.assocRetry === 'hint' ? '次のヒントで復活' : pen === 'none' ? '答え直しあり' : pen === 'time_ban' ? `${parseInt(c.buzzPenaltyTime) || 3}秒停止` : '答え直しなし');
            if (RE.wrongGiveN(c, q)) add('相手に点', `誤答${RE.wrongGiveN(c, q)}回`);
            if (!end && (c.buzzRequeue === 'reset' || c.buzzPenalty === 'reset_all')) add('ほかの人', '全員押し直し');
            if (ctx.wbContinue) add('正解後', parseInt(c.wbWinCount) ? `${parseInt(c.wbWinCount)}人正解まで続ける` : '正解者は抜けて続ける');
        } else if (mode === 'turn') add(RE.AFTER_WRONG_NAME, RE.afterWrong(c, ctx));
        else if (mode === 'nominate' && ctx.isMulti && c.multiKeep) add('指名した人', '時間内は何個でも');
        else if (mode === 'nominate' && !k.isPanel && !ctx.isMulti) add('外したら', c.stealOnMiss ? '早押しで横取り' : '次の指名');
        if (k.isPanel) {
            if (['buzz', 'nominate'].includes(mode) && !q.panelSay && (c.panelPick || q.panelPick) === 'winner') add('次のパネル', '直前の正解者');
            if (!q.panelSay && (c.panelWrong || q.panelWrong) === 'close') add('誤答のパネル', '答えを表示');
            if (q.panelStyle !== 'board') {
                if (c.panelFlip) add('はさみ', '裏返す');
                if ((parseInt(c.panelLine) || 0) > 0 && parseInt(c.panelLineLen)) add('並べる数', `${parseInt(c.panelLineLen)}枚`);
            }
        }
        if (Number(c.streakBonus) > 0 && c.streakBreak === 'others') add('途切れ', '他人の正解も');
        if (ctx.isAssoc && Number(c.hintAutoSec) > 0) add('ヒント', `${Number(c.hintAutoSec)}秒ごと`);

        // 勝敗
        const gt = c.gameType || 'score';
        if (k.solo) {
            const life = c.soloLife === undefined || c.soloLife === null ? 3 : Number(c.soloLife);
            if (!k.L) add('クリア', Number(c.soloClearCount) > 0 ? `${Number(c.soloClearCount)}問正解` : '最後まで');
            if (k.L) add('間違えた時', { safe: '保証ラインまで戻る', zero: '0に戻る' }[k.L.miss] || '保証ラインで終わる');
            if (!k.L || k.L.miss !== 'end') add('ミス上限', life > 0 ? `${life}回` : '何回でも');
        } else if (gt === 'survival') {
            add('脱落', `${c.survivalLives || 1}回ミス`);
            if (Number(c.survivalEndCount) > 0) add('終了', `${Number(c.survivalEndCount)}人残り`);
            if (c.survivalAllOut === 'out') add('全員ミス', '全員脱落');
            if (parseInt(c.survivalSlowDrop) > 0 && RE.can('survivalSlowDrop', ctx).ok) add('遅い人の脱落', `${parseInt(c.survivalSlowDrop)}人／問`);
        } else if (gt === 'winthrough') {
            add('勝ち抜け', `${Number(c.winTarget) || 5}${c.winBy === 'correct' ? '問正解' : '点'}`);
            if (Number(c.winDqMisses) > 0) add('失格', `${Number(c.winDqMisses)}回ミス`);
            if (Number(c.winQuota) > 0) add('終了', `${Number(c.winQuota)}人勝ち抜け`);
        } else {
            add('勝利条件', gt === 'timerace' ? 'タイムレース' : gt === 'territory' ? 'パネルの枚数' : '得点制');
            if (gt === 'score' && c.tieBreak === 'time') add('1位同点', '合計時間');
            if (gt === 'score' && c.tieBreak === 'sudden') add('1位同点', window.App.RuleEngine.SUDDEN);
        }
        if (RE.partialMissMatters(c, ctx) && c.partialMiss === true) add('部分点の人', 'ミスに数える');

        // 時間
        if (c.slideshow && RE.flowKind(c, q)) {
            if (RE.flowLead(c)) add('読む時間', `${RE.flowLead(c)}秒`);
            add('流れる間隔', `${RE.flowSec(c)}秒ごと`);
            if (RE.flowHide(c)) add('残り枚数', '？');
        } else if (c.timeLimitEnabled === 'on') {
            const sec = parseFloat(c.timeLimitSeconds) || 0, one = c.timerKind === 'personal' && ['buzz', 'turn', 'nominate'].includes(mode);
            if (sec > 0) add(c.timerKind === 'pool' ? '全体' : one ? '持ち時間' : '問題の時間', `${sec}秒`);
            if (c.timerOnExpire === 'bomb' && c.timerKind !== 'pool' && !one) add('爆発', Number(c.bombDeduct) > 0 && gt !== 'survival' ? `−${Number(c.bombDeduct)}点` : gt === 'survival' ? 'ミス1回' : '脱落');
            if (c.timerKind === 'pool' || one) {
                if (parseFloat(c.timerBonusCorrect) > 0) add('正解', `${parseFloat(c.timerBonusCorrect)}秒追加`);
                if (parseFloat(c.timerPenaltyWrong) > 0) add('誤答', `${parseFloat(c.timerPenaltyWrong)}秒短縮`);
            }
        }
        if (Number(c.answerSec) > 0 && RE.can('answerSec', ctx).ok) {
            add(RE.answerSecName(c, ctx), `${Number(c.answerSec)}秒`);
            add('時間切れ', c.answerSecOnExpire === 'pass' && !k.isPanel ? (mode === 'buzz' ? '全員もう一度押せる' : mode === 'nominate' ? '指名し直し' : '次の人へ') : '誤答');
        }
        return out;
    },

    // 解答者の待合室の3枚の札（解答権・配点・勝敗）— 出題を始める時に司会者の端末で作り、部屋の設定 ruleTiles に入れて送る（player.js plRuleTiles）
    SCORE: { ranked: ['watch', '早い人ほど高得点'], time: ['watch', '残り秒数'], hint: ['list', '少ないヒントほど高得点'], pos: ['list', '順位ごと'], near: ['hash', '近い順'], diff: ['hash', '差で点'], bet: ['hash', '賭ける'], host: ['user', '司会が決める'] },
    tiles: function (conf, questions) {
        if (window.App.Deck.on(conf)) return window.App.Deck.tiles(questions);
        const c = conf || {}, qs = questions || [], q = qs[0] || {}, RE = window.App.RuleEngine;
        const d = this.build(c, qs, q);
        const row = (n) => (d.rules.find(r => r[0] === n) || [])[1];
        const who = String(row('解答') || '').split('・')[0];
        const icon = { 早押し: 'bolt', 早い者勝ち: 'bolt', 一斉: 'users', 順番: 'refresh' }[who] || 'user';
        const g = d.gain, sc = q.rp ? (window.App.RankPick.stakeOn(c, q) ? ['hash', '持ち点を賭ける'] : null) : c.gameType === 'timerace' || q.panel ? (c.scoreType === 'host' ? this.SCORE.host : null) : this.SCORE[c.scoreType];
        const how = sc || (q.panel && g.length > 1 ? ['correct', 'マスの点'] : g.length ? ['correct', `${g[0][0]}${g[0][1]}`] : null);
        const win = { survival: ['wrong', 'サバイバル'], winthrough: ['flag', '勝ち抜け'], timerace: ['watch', 'タイムレース'], territory: ['grid', '陣取り'] }[c.gameType] || ['trophy', '得点制'];
        return [[icon, who], how, win].filter(Boolean).map(([i, t]) => ({ i, t }));
    },
    stamp: function (conf, questions) {
        if (conf) conf.ruleTiles = this.tiles(conf, questions);
        return conf;
    },

    // ---------------------------------------------------------
    // 画面
    // ---------------------------------------------------------
    // 今の問題と今の段（開いたヒントの数・選んだパネル・段）
    live: function () {
        const S = window.App.Studio || {}, qs = (window.App.Data || {}).studioQuestions || [];
        const q = qs[window.App.State.currentQIndex || 0] || qs[0];
        return !q ? null : { qs, q, at: {
            hint: Object.values(S.revealedMultiIndices || {}).filter(Boolean).length,
            sel: S._pb && !S._pb.finished ? S._pb.sel : null,
            level: (S.soloState || {}).level || 0,
        } };
    },
    now: function () {
        const n = this.live();
        return n && this.build(window.App.Data.currentConfig, n.qs, n.q, n.at);
    },

    // ---------------------------------------------------------
    // 司会者がその場で入れる点（2026-12-31 持ち主「その問題やマスの配点に合わせる」）— [足す点, 引く点] を「？」に出ている数から読む（別に計算しない）
    //   足す点 … 今の段（金の所）の点。無ければ一番上の点（順位なら1位、残り秒数なら1秒あたり、ヒント・マスを開ける前なら一番上）
    //   引く点 … 誤答の点。引かないルールなら足す点と同じ（入れすぎた点を戻せる）
    //   賭ける形は、選んでいる人の賭けた点（bet）。数で出せない時（賭ける前など）は null → 一律の点（rule_engine.js hostGive）
    // ---------------------------------------------------------
    chipPts: function (conf, questions, q, at, bet) {
        const c = conf || {}, S = window.App.Studio, L = S && S.ladderOf ? S.ladderOf(c) : null;
        if (L) { const n = Math.min((at || {}).level || 0, L.v.length - 1), up = L.v[n] - S.ladderBank(L, n); return up > 0 ? [up, -up] : null; } // 段の点は積み上げた額なので、1段分
        const d = this.build(c, questions, q, at);
        const num = (r) => { const m = r && /^([+−]?)(\d+(?:\.\d+)?)/.exec(r[1]); return m ? (m[1] === '−' ? -1 : 1) * Number(m[2]) : null; };
        const ups = d.gain.filter(r => num(r) > 0), betting = d.gain.concat(d.other).some(r => r[1] === '−賭けた点');
        const up = betting ? Number(bet) || 0 : num(ups.find(r => r[2]) || ups[0]) || 0;
        if (!(up > 0)) return null;
        const miss = d.other.find(r => /^誤答/.test(r[0])) || d.gain.find(r => num(r) < 0);
        return [up, betting ? -up : num(miss) < 0 ? num(miss) : -up];
    },
    // 今出す点（無ければ null。中身は rule_engine.js hostGive）。typed は司会者が打った数。パネルは、判定した後も次のマスを選ぶまでそのマスの点のまま（押す直前に数が変わらない）
    chips: function (pid, typed) {
        const S = window.App.Studio || {}, D = window.App.Data || {}, conf = D.currentConfig || {}, n = this.live(), pb = S._pb;
        if (!n) return window.App.RuleEngine.hostGive(conf, null, typed);
        if (pb && (n.at.sel === null || n.at.sel === undefined) && pb.last) n.at.sel = pb.last.idx;
        const p = (D.players || {})[pid];
        return window.App.RuleEngine.hostGive(conf, () => this.chipPts(conf, n.qs, n.q, n.at, p && S.betOf ? S.betOf(p) : 0), typed);
    },
    //   edit … その回だけ変えられる行（待合室の「誤答者」「ほかの人」— host_lobby.js setRows）。同じ名前の行をボタンに替え、無い行は前の行の下に足す
    html: function (d, edit) {
        const esc = window.App.HostConsole.esc;
        // 列の数は、1つだけ次の段に落ちないように（長い名前・値がある時は少なめ）
        const cols = (l) => { const n = l.length, long = l.some(([k, v]) => String(k).length > 7 || String(v).length > 5); return long ? Math.min(n, 2) : n <= 4 ? n : n <= 6 || n === 9 ? 3 : 4; };
        const cells = (l) => (l.length ? `<div class="rc-pts" style="--rc-n:${cols(l)}">${l.map(([n, v, on]) => `<div class="rc-pt${on ? ' on' : ''}${/^[+−×]?[\d.]/.test(v) ? '' : ' rc-word'}"><span>${esc(n)}</span><b>${esc(v)}</b></div>`).join('')}</div>` : '');
        const rows = d.rules.map(([n, v]) => ({ n, v }));
        let at = rows.findIndex(r => r.n === window.App.RuleEngine.AFTER_WRONG_NAME);
        (edit || []).forEach(e => {
            const i = rows.findIndex(r => r.n === e.label), row = { n: e.label, v: e.v, k: e.k };
            if (i >= 0) { rows[i] = row; at = i; } else rows.splice(++at, 0, row);
        });
        const line = (r) => (r.k ? `<div class="rc-edit"><dt>${esc(r.n)}</dt><dd><button type="button" data-k="${esc(r.k)}">${esc(r.v)}${window.App.HostLobby.CHEV}</button></dd></div>` : `<div><dt>${esc(r.n)}</dt><dd>${esc(r.v)}</dd></div>`);
        const one = d.gain.length === 1; // 正解の点が1つなら、誤答などと同じ並びに
        return `<p class="qd-title">配点</p>${one ? cells(d.gain.concat(d.other)) : cells(d.gain) + cells(d.other)}`
            + `<p class="rc-head">ルール</p><dl class="rc-rules">${rows.map(line).join('')}</dl>`;
    },
    //   o.edit() … 上の変えられる行、o.pick(k) … 押した時
    open: function (o = {}) {
        const d = this.now();
        if (!d || document.querySelector('.rc-box')) return;
        const ov = document.createElement('div');
        ov.className = 'qd-ov';
        ov.innerHTML = `<div class="qd-box rc-box" role="dialog" aria-modal="true" aria-label="${this.NAME}"><div class="rc-body"></div><div class="qd-btns qd-col"><button type="button" class="qd-btn qd-cancel">閉じる</button></div></div>`;
        const body = ov.querySelector('.rc-body');
        // 開いたまま問題やセットが進んだら、中身も今の物に
        const paint = () => { const n = this.now(), h = n ? this.html(n, o.edit && o.edit()) : ''; if (h && body._h !== h) { body._h = h; body.innerHTML = h; } };
        paint();
        body.onclick = async (e) => { const b = e.target.closest('[data-k]'); if (b && o.pick) { await o.pick(b.dataset.k); paint(); } };
        const timer = setInterval(paint, 400);
        const close = () => { clearInterval(timer); window.App.Sheet.hide(ov); };
        ov.querySelector('.qd-cancel').onclick = close;
        window.App.Sheet.show(ov, close);
    },
};
