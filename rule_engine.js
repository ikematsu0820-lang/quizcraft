/* =========================================================
 * rule_engine.js — ルールの相性・得点・順位を1か所にまとめる
 *
 * 「どの組み合わせで、どの設定が使えるか」を判定する表と、
 * 得点・解答時間・順位の計算をここに集める。作成画面（host_config.js）、
 * 司会者画面（host_studio.js）、番組の設定（host_prog_config.js）は
 * 全部ここを見て判断する — 同じ条件を何か所にも書かないため。
 *
 * 新しいルール部品を足す時は FEATURES に1行足すだけで、
 * 使えない組み合わせでは画面に出なくなる。
 * =======================================================*/

window.App = window.App || {};

App.RuleEngine = {
    SUDDEN: 'サドンデス', // 1位同点の決着の呼び名（司会者・モニター・解答者のどの画面もここから。中身は sudden.js）
    // 問題の番号（第◯問）— i は今のセットの中の番号（0から）。base は「最初の番号」のずれ
    //   （同じ部屋で次のセットへ進んだ時に前のセットの続きから数える 2026-12-30 持ち主。status/config の qNumBase）
    qNo: function (i, base) { return (Number(i) || 0) + 1 + (Number(base) || 0); },
    // 自動で正誤を判定できる形式（解答時間の順位などは、これが前提）
    AUTO_JUDGE_TYPES: ['choice', 'sort', 'letter_select'],

    // ---------------------------------------------------------
    // 状況（問題形式 × 解答権）
    // ---------------------------------------------------------
    // ランキング（◯位の答え）の問題か。配点「順位ごと」が使えるか・何点かは、どこもここで決める（2027-01-01: 形式の名前だけで見ていて、作る画面がマス目に直した時に「一律」へ戻っていた）
    //   前の一覧（ranking_）、マス目に直した物（rankPos）、rankPos を持つ前に直して保存した物（全部のマスの見出しが 1位・2位…）
    isRanking: function (q) {
        if (!q) return false;
        if (/^ranking/.test(q.type || '') || q.rankPos) return true;
        const ps = q.panelSay && Array.isArray(q.panels) ? q.panels.filter(p => p && !p.blank) : [];
        return ps.length > 0 && ps.every((p, k) => p.label === `${k + 1}位`);
    },
    context: function (conf, questions) {
        const qs = (window.App.Deck && window.App.Deck.on(conf) ? window.App.Deck.peers(conf, questions) : questions) || [];
        const first = qs[0] || {};
        const firstType = first.type || '';
        const info = (window.App.Config && window.App.Config.deriveTypeInfo) ? window.App.Config.deriveTypeInfo(qs) : {};
        const qType = info.qType || firstType;
        const isDobon = !!info.isDobon;
        const isBlackjack = !!info.isBlackjack;
        const isOral = !!info.isOral;
        const isMulti = !!(qType && (qType.startsWith('multi') || qType.startsWith('ranking')));
        const isAssoc = !!(firstType.startsWith('assoc') || qType.startsWith('assoc'));
        // パネル指名モード（panel_board.js）— 口頭で「◯番、答え」と言い、司会者が判定する
        const isPanel = qs.some(q => q && q.panel && (q.type === 'choice' || String(q.type || '').startsWith('multi')));
        const panelSay = isPanel && qs.every(q => q && q.panel && q.panelSay); // 答えを言うと、そのマスが開く
        const panelBoard = isPanel && qs.every(q => q && q.panel && q.panelStyle === 'board'); // ジャンルと点数の盤（点はマスごと）
        const panelWrite = panelSay && qs.every(q => q && /_written$/.test(q.type || '')); // 1対多の手書き（解答者が書いて送り、司会がマスを押して開ける 2026-12-29）
        const autoJudge = this.AUTO_JUDGE_TYPES.includes(firstType) && !isDobon && !isPanel;
        // 答え方 — 口頭（司会者が判定）／手書き（司会者が判定）／ボタン（自動で判定）
        const answerBy = (isOral || isPanel) ? 'oral' : (autoJudge || isDobon || isBlackjack) ? 'button' : 'written';
        // 早押し × 手書き（一問一答）— 押す順番・判定の仕方・正解後に続けるかを選べる
        const writtenBuzz = ((conf && conf.mode) || 'normal') === 'buzz' && firstType === 'free_written';
        const nearPin = !!(conf && conf.nearPin) && firstType === 'free_written';
        // Wiki検索の書き方（一斉・早押し × 手書き）
        const wikiSearch = !nearPin && !!conf && conf.writeBy === 'search' && firstType === 'free_written' && ['normal', 'buzz'].includes(conf.mode || 'normal');
        return {
            nearPin,
            wikiSearch,
            writtenBuzz,
            wbContinue: writtenBuzz && conf.wbAfterCorrect === 'continue',
            // 一斉で何度でも答え直せる（司会者が判定するとすぐ点が入る）
            multiAttempts: ((conf && conf.mode) || 'normal') === 'normal' && !!conf && conf.answerAttempts === 'multiple',
            wbQueue: writtenBuzz && conf.wbJudge === 'queue',
            wbPushFirst: writtenBuzz && conf.wbTiming === 'push_first',
            mode: (conf && conf.mode) || 'normal',
            gameType: (conf && conf.gameType) || 'score',
            firstType, qType, isDobon, isBlackjack, isOral, isMulti, isAssoc, autoJudge, answerBy, isPanel, panelSay, panelBoard, panelWrite,
            isPlainChoice: firstType === 'choice' && !isDobon,
            // 1つだけ選ぶ択一の問題があるか（まだ問題が無い間もある扱い）— 「タップで確定」
            onePick: firstType === 'choice' && !isDobon && !isPanel && (!qs.length || qs.some(q => this.onePick(q))),
            // セットのどこかにランキングがあるか（開いている問題で配点の選び方が変わらないように 2026-12-24 確認 19）
            anyRanking: qs.some(q => this.isRanking(q)),
            // 1人ずつ答える（早押し・順番・指名）
            oneByOne: ['buzz', 'turn', 'nominate', 'solo'].includes((conf && conf.mode) || 'normal'),
        };
    },

    // ---------------------------------------------------------
    // 解答権 — どれが選べるか（作成画面のプルダウンと自動補正の両方で使う）
    //   disabled: 出すがグレー（形式上、選べない理由がある）
    //   hidden  : 出さない（その形式ではそもそも意味がない）
    // ---------------------------------------------------------
    modes: function (ctx) {
        // 順番に回して遊ぶ形式（ダウト・数字予想）
        const turnOnly = ctx.isBlackjack || ctx.isDobon;
        const turnOnlyWhy = ctx.isDobon ? 'ドボンは順番に回して遊ぶ形式です' : 'カウントアップは順番に回して遊ぶ形式です';
        if (ctx.nearPin) {
            const why = 'ニアピンは全員が同時に数を答える形式です';
            return [
                { value: 'normal', label: '全員が同時に手元で解答', disabled: false, reason: '' },
                { value: 'buzz', label: '早く押した人から解答', disabled: true, reason: why },
                { value: 'nominate', label: '指名された人のみ解答', disabled: true, reason: why },
                { value: 'turn', label: '特定の人や順番で解答', disabled: true, reason: why },
            ];
        }
        let normalWhy = '';
        if (turnOnly) normalWhy = turnOnlyWhy;
        else if (ctx.isPanel) normalWhy = 'パネルは1人ずつ選んで答える形式です';
        else if (ctx.isMulti) normalWhy = '多答・ランキングは1人ずつ答えて、答えを開けていく形式です';
        else if (ctx.isOral) normalWhy = '口頭で答える時は、全員が同時には答えられません（手書きにすると選べます）';
        // 択一・並べ替え（パネル・ダウトを除く）は早押しだけ使わない
        //   早押し: 選択肢が見えている／並べる速さで競う形式なので、全員で答えて早い順に高得点にする方が合う
        //   順番・指名: 1問目はAさん、2問目はBさん、のように1問を1人が答える形なら成り立つ（2つは同じ扱い）
        const isSort = ctx.firstType === 'sort';
        const allOnly = (ctx.isPlainChoice || isSort) && !ctx.isPanel;
        //   多答（パネルを除く）は順番か指名 — 早押しだと先に押した人が簡単な答えを取っていき、答えを開けていく遊びにならない
        //   1対多の手書きも順番か指名（書いて送る間に早押しの解答権を持たせない 2026-12-29 持ち主）
        const multiTurnOnly = ctx.isMulti && (!ctx.isPanel || ctx.panelWrite);
        const multiWhy = '多答は順番か指名で1人ずつ答えて、答えを開けていく形式です';
        const buzzWhy = turnOnly ? turnOnlyWhy
            : multiTurnOnly ? multiWhy
            : allOnly ? (isSort ? '並べ替えは並べる速さで競う形式なので、全員で並べて早い順に点を付けます' : '択一は選択肢が見えているので、全員で答えて早い順に点を付けます') : '';
        const turnWhy = '';
        return [
            { value: 'normal', label: '全員が同時に手元で解答', disabled: !!normalWhy, reason: normalWhy },
            { value: 'buzz', label: '早く押した人から解答', disabled: !!buzzWhy, reason: buzzWhy },
            // 指名と順番は「1人ずつ答える」同士なので、相性は同じ（片方だけ外すことはしない）
            { value: 'nominate', label: '指名された人のみ解答', disabled: turnOnly,
              reason: turnOnly ? turnOnlyWhy : '' },
            { value: 'turn', label: '特定の人や順番で解答', disabled: !!turnWhy, reason: turnWhy },
        ];
    },

    // ルール画面の1画面に出す項目（2026-12-14 持ち主と決めた）— ほかは「詳細設定」の5タブだけに出す
    //   ゲームの性格を決める物（解答権・解答形式・配点・減点・勝ち方・時間）だけ。
    //   選べない物（決まった値の文字）は1画面に出さない。画面（rule_panel.js）はこの表だけを見て並べる
    // 勝ち方が決まっている形式（パネル・ダウト・ブラックジャック）。陣取りは自分の勝ち方（パネルの枚数）を持つ
    fixedWin: function (ctx, conf) {
        if (conf && conf.gameType === 'territory') return false;
        return !!(ctx && (ctx.isPanel || ctx.isDobon || ctx.isBlackjack));
    },

    mainRules: function (ctx, conf) {
        const s = [
            '[data-rp="mode"]', '[data-rp="answerBy"]',
            '[data-rp="scoreType"]', '#rp-uniform', '#rp-first-n', '#rp-bet-zero', '#rp-time-per', '#score-type-sheet-detail', '[id^="rp-pos-"]',
            '#rp-sort-part', '#rp-sort-pts', '#rp-sort-min', '#rp-near-exact',
            '#rp-deduct',
            '[data-rp="gameType"]', '#rp-win-fixed', '#rp-lives', '#rp-win-target', '#rp-win-short', '#rp-tp-rows', '#rp-tp-cols',
            '[data-rp="tclock"]', '[data-rp="slidewho"]', '[data-rp="slidestyle"]', '[data-rp="flowby"]', '[data-rp="flowhide"]', '#rp-flow-loss', '#rp-slide-clock', '#rp-flow-sec', '#rp-t-secs',
        ];
        // パネル: 次のパネルの選び方と得点は遊びの中心
        if (ctx.isPanel) s.push('#rp-pb-pick', '#rp-pb-score');
        // スライドショー: 正解のあと（正解発表／すぐ次へ）がテンポを決める
        if (conf && conf.slideshow) s.push('#rp-auto-next', '#rp-t-ans-expire'); // 順番は「時間切れ 次の人へ」も
        // 順番・指名: 1人◯秒が遊びの中心（多答のリレーなど）
        if (['turn', 'nominate'].includes((conf && conf.mode) || '')) s.push('#rp-answer-sec');
        // 連想: ヒントを開く間隔がテンポを決める
        if (ctx.isAssoc) s.push('#rp-hint-sec');
        return s;
    },

    // 呼び名は全部ここから（遊び方を選ぶ画面・ルール画面・セット設定の一覧・入力画面の札で同じ名前）
    //   だれが答えるか（解答権）
    WHO: {
        buzz: { label: '早押し', sub: '押した人から解答' },
        normal: { label: '一斉', sub: '全員が手元で同時に解答' },
        turn: { label: '順番', sub: '決めた順に1人ずつ解答' },
        nominate: { label: '指名', sub: '司会者が解答者を指名' },
    },
    WHO_ORDER: ['buzz', 'normal', 'turn', 'nominate'],
    //   どう答えるか（答え方）
    HOW: {
        oral: { label: '口頭', sub: '司会者が判定' },
        written: { label: '手書き', sub: '端末に書いて送信' },
        button: { label: 'ボタン', sub: '選んで自動判定' },
        // 早押しの口頭だけ（conf.ansPick。howKey）
        letter: { label: '文字', sub: '1文字ずつ選んで自動判定' },
        four: { label: '4択', sub: '4つから選んで自動判定' },
    },
    //   問題をどう出すか（conf.readAloud。ルールの「出題」と、司会者の問題の札で同じ名前）
    ASK: { label: '問題の出し方', show: '画面に出す', read: '読み上げ' },
    // 解答形式の名前（HOW）の鍵 — 文字・4択は口頭の問題のまま、セットの設定で変わる
    howKey: function (conf, ctx) { const c = conf || {}; return c.ansPick && this.can('ansPick', ctx, c).ok ? c.ansPick : ctx.answerBy; },
    // 答える時間の名前 — 文字は1文字ごとに数え直す
    answerSecName: function (conf, ctx) { return this.howKey(conf, ctx) === 'letter' ? '1文字の時間' : '答える時間'; },
    // 答え方の3つ — 問題形式で決まる（口頭と手書きは同じ系統の形式なら切り替えられる）
    get ANSWER_BY() {
        return ['oral', 'written', 'button'].map(v => ({ value: v, label: this.HOW[v].label, judge: this.HOW[v].sub }));
    },

    // 解答権の3つのまとまり（特定の人＝順番か指名）
    MODE_GROUPS: [
        { value: 'all', label: '全員', sub: '手元で同時に', modes: ['normal'] },
        { value: 'cond', label: '条件を満たした人', sub: '早押し', modes: ['buzz'] },
        { value: 'specific', label: '特定の人', sub: '順番・指名', modes: ['turn', 'nominate'] },
    ],
    groupOfMode: function (mode) {
        const g = this.MODE_GROUPS.find(x => x.modes.includes(mode));
        return g ? g.value : 'all';
    },

    modeAllowed: function (ctx, mode) {
        const m = this.modes(ctx).find(x => x.value === mode);
        return !!(m && !m.disabled && !m.hidden);
    },

    firstAllowedMode: function (ctx) {
        const m = this.modes(ctx).find(x => !x.disabled && !x.hidden);
        return m ? m.value : 'buzz';
    },

    // ---------------------------------------------------------
    // ルール部品ごとの「使える条件」
    //   ok(ctx, conf) が false の時は画面に出さず、設定済みなら既定に戻す
    //   why … 出さない理由（詳細設定の下に1行で出す）
    // ---------------------------------------------------------
    FEATURES: {
        // 配点：正解スピードに応じて傾斜（全員同時 × 自動判定だけ）
        scoreRanked: {
            // 一斉の手書き・口頭も、司会者が〇を付けた順ではなく答えを送った早さで点を付ける（flushPendingResults）
            //   口頭（答えを送らない）と、何度でも答え直せる手書き（判定ですぐ点が入る）は除く
            // 数字予想の「一斉に近い数」は近さで決まるので、早さの点は付けない
            ok: (ctx) => !ctx.nearPin && ((ctx.mode === 'normal' && (ctx.autoJudge || (ctx.answerBy === 'written' && !ctx.multiAttempts))) || ctx.wbContinue),
            why: '「早い人ほど高得点」は、全員が同時に答える時と、早押し×手書きで「正解した人は抜けて続ける」時に使えます',
        },
        // 解答順（間違えた人も入れて、答えた早さの順）で配点の順位・減点を決める — 一斉で、全員の答えがそろってから点を付ける時だけ
        //   予想・スライドショーは、それぞれの点の決め方があるので除く（2026-12-31 持ち主。連想の一斉も同じ日に足した）
        answerOrder: {
            ok: (ctx, conf) => !ctx.nearPin && !ctx.isRankPick && !(conf || {}).slideshow && ctx.mode === 'normal' && (ctx.autoJudge || (ctx.answerBy === 'written' && !ctx.multiAttempts)),
            why: '',
        },
        // 早押しの減点を解答順（その問題で何人目の解答か）で — 誤答しても問題が続く時だけ（終わるなら1人目しかいない 2026-12-31 持ち主）
        buzzOrderLoss: {
            ok: (ctx, conf) => ctx.mode === 'buzz' && !(conf || {}).slideshow && !ctx.isMulti && !ctx.isPanel && !ctx.isDobon && !ctx.isBlackjack && ctx.gameType !== 'territory'
                && ((conf || {}).buzzWrongAction !== 'end' || ctx.wbContinue),
            why: '',
        },
        // 並べ替えの部分点 — 全員で答えて自動で判定する時（勝ち方が得点の時）
        sortPartial: {
            ok: (ctx) => ctx.firstType === 'sort' && ctx.mode === 'normal' && ['score', 'winthrough'].includes(ctx.gameType),
            why: '部分点は、並べ替えを全員で答える時に使えます',
        },
        // 配点：賭ける — 問題の前に見出し（無ければ第◯問）だけ見せ、持ち点まで賭ける。全員が同時に答える時だけ
        scoreBet: {
            ok: (ctx) => ctx.mode === 'normal' && ['score', 'winthrough'].includes(ctx.gameType) && !ctx.isDobon && !ctx.isBlackjack && !ctx.isMulti && !ctx.isPanel,
            why: '「賭ける」は、全員が同時に答える時に使えます',
        },
        // 配点：残り秒数×◯点 — 1問ごとの制限時間がある時だけ
        scoreTime: {
            ok: (ctx, conf) => conf.timeLimitEnabled === 'on' && (parseFloat(conf.timeLimitSeconds) || 0) > 0 && (conf.timerKind || 'per_q') === 'per_q',
            why: '「残り秒数」は、1問ごとの制限時間がある時に使えます',
        },
        // 配点：ニアピンの近い順（1位◯点・2位◯点…）
        scoreNear: {
            ok: (ctx) => ctx.nearPin,
            why: '「近い順」は数字予想の一斉（ニアピン）で使えます',
        },
        // 配点：ニアピンの差で点（ピタリ◯点・◯以内◯点…）
        scoreDiff: {
            ok: (ctx) => ctx.nearPin,
            why: '「差で点」は数字予想の一斉（ニアピン）で使えます',
        },
        // 数字予想：正解を超えた人は失格（差で引く時は、超えた分も引く点になるので使わない 2027-01-01 持ち主）
        nearOver: {
            ok: (ctx, conf) => ctx.nearPin && !((conf || {}).scoreType === 'diff' && conf.diffMode === 'minus'),
            why: '',
        },
        // 択一の複数正解：正解の数で競う（2027-01-01 持ち主）— 全員が同時に答え、点で競う時。賭けは1人しか当たらない形と合わないので除く
        multiMost: {
            ok: (ctx, conf) => ctx.mode === 'normal' && ctx.isPlainChoice && !(conf || {}).slideshow && ['score', 'winthrough'].includes(ctx.gameType) && (conf || {}).scoreType !== 'bet',
            why: '',
        },
        // 早押しの口頭で、押した人がスマホで選ぶ（文字・4択。2027-01-01 持ち主）— 一問一答と連想だけ。中身は letter_pick.js
        ansPick: {
            ok: (ctx, conf) => ctx.mode === 'buzz' && (ctx.isOral || /_oral$/.test(ctx.firstType)) && !ctx.isPanel && /^(free|assoc)/.test(ctx.firstType) && !(conf || {}).slideshow && !['territory', 'panel'].includes(ctx.gameType),
            why: '',
        },
        // 早押し：誤答◯回で相手に点（2027-01-01 持ち主）— 誤答しても問題が続き、1人が正解したら終わる早押しだけ
        wrongGive: {
            ok: (ctx, conf) => ctx.mode === 'buzz' && !(conf || {}).slideshow && /^(free|assoc)/.test(ctx.firstType) && (conf || {}).buzzWrongAction !== 'end'
                && !ctx.wbContinue && !ctx.wbQueue && ['score', 'winthrough'].includes(ctx.gameType) && !['host', 'time'].includes((conf || {}).scoreType),
            why: '',
        },
        // 配点：ヒント数に応じて傾斜（連想だけ）
        scoreHint: {
            ok: (ctx) => ctx.isAssoc,
            why: '「少ないヒントほど高得点」は連想で使えます',
        },
        // 配点：ランキングの答えの順位ごと（1位の答えほど高い — W12 2026-12-20 持ち主）
        scorePos: {
            ok: (ctx) => ctx.anyRanking && !ctx.panelBoard,
            why: '「順位ごとの点」はランキングで使えます',
        },
        // 勝利条件：同点のときは解答時間の合計で決める
        tieBreakTime: {
            ok: (ctx) => ctx.mode === 'normal' && ctx.autoJudge && !ctx.isRankPick, // 予想（競馬・ルーレット・ヒット＆ブロー）は解答時間を足していない
            why: '「同点は解答時間で決める」は、全員が同時に答える択一・並べ替え・文字パネルで使えます',
        },
        // 勝利条件「最後まで残った人」：正解者のうち遅い人も脱落
        survivalSlowDrop: {
            ok: (ctx) => ctx.mode === 'normal' && ctx.autoJudge,
            why: '「遅い人も脱落」は、全員が同時に答える択一・並べ替え・文字パネルで使えます',
        },
        // 解答回数（1回／複数回）— 一斉に書いて答える形だけ。択一・並べ替えは正解を出した時に判定するので、途中で✕が付かず答え直せない（2027-01-02 持ち主「全部はい」）
        answerAttempts: {
            ok: (ctx, conf) => ctx.mode === 'normal' && ctx.answerBy === 'written' && !ctx.nearPin && !(conf || {}).slideshow,
            why: '',
        },
        // タップで確定 — 一斉の択一で、1つだけ選ぶ問題がある時だけ（ほかはいつも「送信」）
        oneTap: {
            ok: (ctx, conf) => ctx.mode === 'normal' && ctx.onePick && !(conf || {}).slideshow,
            why: '',
        },
        // 誤答後・誤答者・ほかの人 — 早押しの時だけ。パネルは誤答のたびに全員が押し直し（panel_board.js pbNextAnswerer）なので選ばない
        buzzWrong: {
            ok: (ctx) => ctx.mode === 'buzz' && !ctx.isPanel,
            why: '早押し（早く押した人から解答）の時に設定できます',
        },
        // 順番：誤答したら次の人へ回す（多答・ダウトは形式の決まりで回る）
        turnWrong: {
            ok: (ctx) => ctx.mode === 'turn' && !ctx.isMulti && !ctx.isDobon && !ctx.isBlackjack && !ctx.isPanel,
            why: '',
        },
        // 配点：先着◯人だけ得点
        scoreFirst: {
            ok: (ctx) => !ctx.isBlackjack && !ctx.nearPin,
            why: '',
        },
        // 減点 — 数字予想は外れが無い（「順番に引く」は超えたらその回の負け、「一斉に近い数」は一番近い人が勝つだけ）ので出さない
        wrongDeduct: {
            ok: (ctx) => !ctx.isBlackjack && !ctx.nearPin,
            why: '',
        },
        // 全問正解のボーナス — 数字予想（1問ごとの正解が無い）・パネル（盤を取り合う）では出さない（2026-12-24 持ち主の確認 4・5）
        allCorrectBonus: {
            ok: (ctx) => !ctx.isBlackjack && !ctx.nearPin && !ctx.isPanel,
            why: '',
        },
        // 連続正解のボーナス — 数字予想は正解・誤答で数えないので出さない
        streakBonus: {
            ok: (ctx) => !ctx.isBlackjack && !ctx.nearPin,
            why: '',
        },
        // 一番乗りのボーナス — 早い人ほど高得点・残り秒数とは重ねない（1位に二重に入る — 確認 2）
        fastBonus: {
            ok: (ctx, conf) => !ctx.nearPin && ((ctx.mode === 'normal' && (ctx.autoJudge || (ctx.answerBy === 'written' && !ctx.multiAttempts))) || ctx.wbContinue) && !['ranked', 'time'].includes(conf.scoreType),
            why: '',
        },
        // 勝ち抜けの「◯問正解」— 数字予想の「順番に引く」は点だけ
        winByCorrect: {
            ok: (ctx) => !ctx.isBlackjack,
            why: '',
        },
        // 勝ち方：タイムレース（正解数→解答時間の合計）— 解答時間が測れる時だけ
        timeRace: {
            ok: (ctx) => ctx.mode === 'normal' && ctx.autoJudge && !ctx.isRankPick, // 予想は当て方で点が決まり、正解数と速さでは競わない
            why: '「タイムレース」は、全員が同時にボタンで答える形式（択一・並べ替え・文字パネル）で使えます',
        },
        // 勝ち方：サバイバル（ミスで脱落）— 順位予想は外れの罰が無い（当たった分だけ点）ので出さない
        winSurvival: {
            ok: (ctx) => !ctx.isRankPick,
            why: '予想は外れても減点・脱落が無い形式です',
        },
        // 配点「司会が決める」— 〇✕は正解数だけ数え、点は司会者が自分の画面で入れる（2026-12-28 持ち主）
        //   予想（競馬・ルーレット）・カード・数字予想の「順番に引く」は、それぞれの点の決め方があるので出さない
        scoreHost: {
            ok: (ctx, conf) => !ctx.isRankPick && !ctx.isCard && !ctx.isBlackjack && !(conf || {}).slideshow && (conf || {}).gameType !== 'timerace' && (conf || {}).gameType !== 'territory',
            why: '',
        },
        // その場の点（司会者の画面で点を足す・引く）— どの形式でも。タイムレースは正解数で競うので出さない
        hostPts: {
            ok: (ctx, conf) => (conf || {}).gameType !== 'timerace',
            why: '',
        },
        // 指名の多答「時間内は何個でも」— パネルは、答えを開けていく形（多答）だけ。マスを選んで答える形（パネル埋め・ジャンル×点）は1マスに答えが1つ
        multiKeep: {
            ok: (ctx) => ctx.mode === 'nominate' && ctx.isMulti && (!ctx.isPanel || ctx.panelSay),
            why: '',
        },
        // 解答者の持ち時間（押してから／順番が来てから◯秒）
        answerSec: {
            ok: (ctx) => ['buzz', 'turn', 'nominate'].includes(ctx.mode) && !ctx.isBlackjack && !(ctx.wbQueue && !ctx.wbPushFirst),
            why: '1人ずつ答える解答権（早押し・特定の人）の時に設定できます（早押し×手書きの「書いてから押す・押した順に並べる」は、押した時に答えが届くので使いません）',
        },
    },

    can: function (feature, ctx, conf) {
        const f = this.FEATURES[feature];
        if (!f) return { ok: true, why: '' };
        return { ok: !!f.ok(ctx, conf || {}), why: f.why || '' };
    },

    // 遊ぶ時・「？」が見る設定 — ルールに欄が出ない（効かない）値を外した写し。保存したセットは書き換えない（2027-01-02 持ち主「全部はい」）
    //   前に作ったセットに残った タイムレース・合計時間・複数回・タップで確定・誤答後／誤答者／ほかの人 は、ここで外れる。
    //   部屋の設定はここを通してから書くので、司会者・モニター・解答者・「？」は同じ決まりで動く（host_studio.js の2か所・rule_card.js build・creator_mobile.js settingsRows）
    //   効く形式を決めるのは FEATURES だけ。設定を足して形式で出し分けたら、ここにも足す（試験 rule_fields）
    BUZZ_KEYS: ['buzzWrongAction', 'buzzPenalty', 'buzzPenaltyTime', 'buzzRestCount', 'buzzRequeue', 'assocRetry'],
    live: function (conf, questions) {
        const c = Object.assign({}, conf), no = (k) => !this.can(k, ctx, c).ok;
        if (window.App.Deck && window.App.Deck.on(c)) return c; // フリーの解答権は画面ごと
        const ctx = this.context(c, questions);
        if (c.gameType === 'timerace' && no('timeRace')) c.gameType = 'score';
        if (c.tieBreak === 'time' && no('tieBreakTime')) c.tieBreak = 'none';
        if (c.answerAttempts === 'multiple' && no('answerAttempts')) c.answerAttempts = 'single';
        if (c.oneTapSubmit === false && no('oneTap')) delete c.oneTapSubmit;
        if (ctx.mode === 'buzz' && no('buzzWrong')) this.BUZZ_KEYS.forEach(k => { delete c[k]; });
        return c;
    },
    // 1つだけ選ぶ択一の問題か（カードのドボン・正解が2つ以上の物は違う）
    onePick: function (q) { return !!q && q.type === 'choice' && !q.multiCorrect && !['dobon', 'multi'].includes(q.mode) && !q.multi; },
    // その問題を、押した瞬間に送るか（解答者の画面）。遊ぶ時の設定（live）を渡す
    tapSends: function (conf, q) { return this.onePick(q) && (conf || {}).oneTapSubmit !== false; },
    // 一斉で、✕が付いたら答え直せる問題か（司会者の判定と解答者の画面が同じ物を見る）
    retryOn: function (conf, q) { return !!q && (conf || {}).answerAttempts === 'multiple' && this.can('answerAttempts', this.context(conf, [q]), conf).ok; },

    // その問題で「時間内は何個でも」が効くか（本番。前に値だけ残ったジャンル×点・パネル埋めでは効かない）
    keepOn: function (conf, q) { return !!(conf && conf.multiKeep && q) && this.can('multiKeep', this.context(conf, [q])).ok; },
    // ドボンした人がどうなるか（deduct 減点／zero 持ち点0／out 脱落）。決めていないセットは、減点が入っていれば減点、無ければ持ち点0（2026-12-24 確認 6）
    dobonHit: function (conf) { const c = conf || {}; return c.cdHit || (Number(c.wrongDeduct) > 0 ? 'deduct' : 'zero'); },
    // その言葉 — 「？」（rule_card.js）とスマホの設定の一覧（creator_mobile.js）が同じ物を見る
    dobonHitText: function (conf) {
        const hit = this.dobonHit(conf), n = Number((conf || {}).wrongDeduct) || 0;
        return hit === 'out' ? '脱落' : hit === 'zero' ? '持ち点0' : n > 0 ? `−${n}点` : '0点';
    },
    // 使えなくなった設定を既定に戻す。戻したものの説明を返す（画面で知らせる）。
    // 順番で外した時に次の人へ回すか。決めていないセットは、連想だけ次の人へ（2026-12-19 持ち主の通し試し R3）
    turnWrongNext: function (conf, qType) {
        conf = conf || {};
        if (conf.turnWrongAction) return conf.turnWrongAction === 'next';
        return !conf.slideshow && String(qType || '').startsWith('assoc');
    },
    AFTER_WRONG_NAME: '誤答後', // この設定の名前（ルール・スマホの設定の一覧・「？」で同じ）
    // 誤答後（誤答したら問題をどうするか）の言葉は、全部ここから（2027-01-01 持ち主「問題続行と問題終了にしてほしい」）。
    //   ルールの選択肢（早押し host_config.js・順番 rule_panel.js）・「？」と待合室（rule_card.js）・スマホの設定の一覧（creator_mobile.js）が同じ物を見る。直に書くと試験 after_wrong で落ちる
    AFTER_WRONG: { next: '問題続行', end: '問題終了', pass: '次の人へ' },
    // 今のルールの「誤答後」の言葉。決まりが無い遊び方（一斉・指名・カードなど）は ''
    afterWrong: function (conf, ctx) {
        const c = conf || {}, W = this.AFTER_WRONG;
        if (ctx.mode === 'buzz') return !this.can('buzzWrong', ctx).ok ? '' : c.buzzWrongAction === 'end' && !ctx.wbContinue ? W.end : W.next;
        if (ctx.mode !== 'turn') return '';
        if (this.can('turnWrong', ctx).ok) return this.turnWrongNext(c, ctx.firstType) ? W.pass : W.end;
        return ctx.isMulti ? W.pass : '';
    },
    normalize: function (conf, questions) {
        if (!conf) return [];
        let ctx = this.context(conf, questions);
        const changed = [];
        // スライドショーの解答権は答え方で決まる（slideModes）— 合わなければ最初の物に。時計の決まりは下で
        if (conf.slideshow) {
            const ok = this.slideModes(ctx, conf);
            if (!ok.includes(conf.mode || 'normal')) { conf.mode = ok[0]; ctx = this.context(conf, questions); }
        }
        if (conf.scoreType === 'time' && !(this.can('scoreRanked', ctx).ok && this.can('scoreTime', ctx, conf).ok)) conf.scoreType = 'uniform';
        if (conf.sortPartial && conf.sortPartial !== 'none' && !this.can('sortPartial', ctx).ok) conf.sortPartial = 'none';
        if (conf.scoreType === 'ranked' && !this.can('scoreRanked', ctx).ok) {
            conf.scoreType = 'uniform';
            changed.push('配点「早い人ほど高得点」→「一律」（今の解答権に合わない）');
        }
        // 解答順が使えない形に変えた時は、順位は正解した人の中で・減点は一律（1位の点）に戻す
        if (conf.rankBy && !this.can('answerOrder', ctx, conf).ok) conf.rankBy = null;
        if (conf.lossBy && !this.canLossRank(ctx, conf)) conf.lossBy = null;
        if (conf.scoreType === 'bet' && !this.can('scoreBet', ctx).ok) {
            conf.scoreType = 'uniform';
            changed.push('配点「賭ける」→「一律」（今の解答権に合わない）');
        }
        if (conf.scoreType === 'hint' && !this.can('scoreHint', ctx).ok) {
            conf.scoreType = 'uniform';
        }
        if (conf.scoreType === 'near' && !this.can('scoreNear', ctx).ok) conf.scoreType = 'uniform';
        if (conf.scoreType === 'diff' && !this.can('scoreDiff', ctx).ok) conf.scoreType = 'uniform';
        if (conf.scoreType === 'pos' && !this.can('scorePos', ctx).ok) conf.scoreType = 'uniform';
        // スライドショーの時計（2026-12-18）
        //   順番 … 1人ずつ「答える時間」。過ぎたら次の人へ（ファイブツアーズの形）。問題の時計は無し
        //   一斉・早押し … 1問ごとの時計だけ。時間内に正解しないと不正解（auto_host.js も同じ）
        //   ルールは遊び方（タブ）で決まる — 配点は一律・減点なし・得点制。変えられるのは点と秒数だけ（2026-12-18 持ち主の指示）
        if (conf.slideshow) {
            conf.scoreType = 'uniform';
            conf.wrongDeduct = 0; conf.buzzDeduct = 0;
            conf.gameType = 'score';
            // 流れる2択かは、入っている問題（q.sides）が決める。問題が無い間は選んだ形
            const sq = (questions || [])[0];
            if (sq && sq.type === 'choice' && Array.isArray(sq.c)) conf.slideKind = sq.sides ? 'two' : 'pick';
            const sk = this.slideKind(conf, ctx.firstType);
            conf.slideKind = sk; // 択一は流れる4択と流れる2択だけ（ふつうの択一のタブはやめた）
            if (sk === 'relay') {
                conf.timeLimitEnabled = 'off';
                if (!(Number(conf.answerSec) > 0)) conf.answerSec = 10;
                conf.answerSecOnExpire = 'pass';
                conf.turnWrongAction = 'next';
            } else {
                conf.timeLimitEnabled = 'on';
                conf.timerKind = 'per_q';
                if (!(parseFloat(conf.timeLimitSeconds) > 0)) conf.timeLimitSeconds = 10;
                conf.answerSec = 0; // ノンストップ・流れる4択は1問の時計だけ
                // ノンストップの順番: 間違えてもその問題は終わり、次の問題は次の人へ（人も問題も変わる）
                if (conf.mode === 'turn') conf.turnWrongAction = 'end';
            }
        }
        if (conf.scoreType === 'host' && !this.can('scoreHost', ctx, conf).ok) conf.scoreType = 'uniform';
        ['nearOver', 'multiMost', 'wrongGive', 'ansPick'].forEach(k => { if (conf[k] && !this.can(k, ctx, conf).ok) conf[k] = null; });
        if (conf.hostPts !== undefined && !this.can('hostPts', ctx, conf).ok) delete conf.hostPts;
        if (conf.scoreType === 'first_come') conf.scoreType = 'uniform'; // 廃止済み
        if (conf.scoreType === 'first' && !this.can('scoreFirst', ctx).ok) conf.scoreType = 'uniform';
        if (!this.can('wrongDeduct', ctx).ok) { if (Number(conf.wrongDeduct) > 0) conf.wrongDeduct = 0; if (Number(conf.buzzDeduct) > 0) conf.buzzDeduct = 0; }
        if (Number(conf.allCorrectBonus) > 0 && !this.can('allCorrectBonus', ctx).ok) conf.allCorrectBonus = 0;
        if (conf.winBy === 'correct' && !this.can('winByCorrect', ctx).ok) conf.winBy = 'score';
        if (conf.buzzPenalty === 'reset_all') { conf.buzzPenalty = 'none'; conf.buzzRequeue = 'reset'; } // 2つの設定に分けた
        if (conf.gameType === 'timerace') {
            if (!this.can('timeRace', ctx).ok) {
                conf.gameType = 'score';
                changed.push('勝敗「タイムレース」→「得点制」');
            } else {
                // 正解数で競い、同じなら速い人が上 — 配点は1問1点に固定
                conf.scoreType = 'uniform';
                conf.uniformPts = 1;
                conf.tieBreak = 'time';
            }
        }
        if (['panel', 'variable'].includes(conf.gameType)) conf.gameType = 'score';
        if (conf.gameType === 'survival' && !this.can('winSurvival', ctx).ok) conf.gameType = 'score';
        // パネル（陣取り以外）とカードの形式は、得点の多い人が勝ち（勝ち方は選ばない）— 2026-12-14 持ち主と決めた
        if (this.fixedWin(ctx, conf)) conf.gameType = 'score';
        if (Number(conf.answerSec) > 0 && !this.can('answerSec', ctx).ok) conf.answerSec = 0;
        // 1人ずつ答える解答権でない時は、1人ずつの持ち時間・時限爆弾は成り立たない
        const oneByOne = ['buzz', 'turn', 'nominate'].includes(ctx.mode) && !ctx.isBlackjack;
        if (conf.timerKind === 'personal' && !oneByOne) {
            conf.timerKind = 'per_q';
            if (conf.timeLimitEnabled === 'on') changed.push('今の解答権では「1人ずつの持ち時間」が使えないので、時計を「1問ごと」にしました');
        }
        // 時限爆弾は順番・指名だけ（早押しは押した人が答えるので、時計を回す相手がいない。画面も出していない）
        if (conf.timerOnExpire === 'bomb' && (!oneByOne || ctx.mode === 'buzz' || conf.timerKind === 'pool' || conf.timerKind === 'personal')) conf.timerOnExpire = 'close';
        // スルー（時間切れで正解を出さずに次へ）は1人ずつ答える時だけ — 一斉では送った答えを判定せずに捨てていた（2026-12-18）
        if (conf.timerOnExpire === 'skip' && !oneByOne) conf.timerOnExpire = 'close';
        // パネルは時間切れ＝誤答（パネルの決まり）なので「誤答にせず次へ」は使わない
        if (conf.answerSecOnExpire === 'pass' && ctx.isPanel) conf.answerSecOnExpire = 'wrong';
        // 正解した人は抜けて続けるのに、誤答で問題を終えると食い違う — 誤答は「他の人が押せる」に
        if (ctx.wbContinue && conf.buzzWrongAction === 'end') {
            conf.buzzWrongAction = 'next';
            changed.push('「正解した人は抜けて続ける」なので、誤答後を「' + this.AFTER_WRONG.next + '」にしました');
        }
        if (conf.turnWrongAction && !this.can('turnWrong', ctx).ok) delete conf.turnWrongAction;
        // 連想の順番は、外したら次の人へ（ヒントが増えた所で次の人が挑む）。初めの値だけ（「問題終了」を選んだセットはそのまま 2026-12-19 持ち主の通し試し R3）
        if (ctx.mode === 'turn' && ctx.isAssoc && !conf.turnWrongAction && !conf.slideshow && this.can('turnWrong', ctx).ok) conf.turnWrongAction = 'next';
        if (Number(conf.fastBonus) > 0 && !this.can('fastBonus', ctx, conf).ok) conf.fastBonus = 0;
        if (Number(conf.streakBonus) > 0 && !this.can('streakBonus', ctx).ok) conf.streakBonus = 0;
        if (conf.tieBreak === 'time' && !this.can('tieBreakTime', ctx).ok) {
            conf.tieBreak = 'none';
            changed.push('1位同点「合計時間」→「同順位」');
        }
        return changed;
    },

    // ---------------------------------------------------------
    // 解答時間（全員同時の自動判定）
    // 押した瞬間の時刻（端末の時計をサーバー時刻に補正したもの）と、
    // 解答を受け付け始めた時刻（サーバー時刻）の差。押下時刻は自己申告
    // なので、サーバーへの到着時刻より MAX_CORRECTION_MS 以上は前に
    // できないよう丸める（早押しと同じ考え方 — host_studio.js checkBuzz）。
    // ---------------------------------------------------------
    MAX_CORRECTION_MS: 300,

    answerElapsedMs: function (p, openAt) {
        if (!p || !openAt) return null;
        const arrived = Number(p.answerTime) || 0;
        if (!arrived) return null;
        const pressed = Number(p.answerPressAt);
        let at = arrived;
        if (pressed) at = Math.min(arrived, Math.max(pressed, arrived - this.MAX_CORRECTION_MS));
        // 司会者が時計を止めていた間は数えない（pauseLog は司会者の画面が控える。止めたままなら今まで）
        let stopped = 0;
        ((this.pauseLog || {})[String(openAt)] || []).forEach(([from, to]) => {
            const end = Math.min(to || at, at);
            if (end > from) stopped += end - from;
        });
        return Math.max(0, at - Number(openAt) - stopped);
    },

    // ---------------------------------------------------------
    // 司会者がその場で入れる点（2026-12-28 持ち主「その場で点を与えるを選んでおけば、余計なボタンが出題者画面に出ない」）
    //   点は、遊んでいる時に司会者が数字で打つ（2027-01-01 持ち主「点の札も入力式にするから、ここになくてもいい」）。ルールで決めるのは 出す／なし（conf.hostPts: false）だけ。
    //   配点「司会が決める」（scoreType 'host'）は、「なし」でも出す。サドンデスの間（sudden.js）は点が動かないので出さない。出さない時は null
    //   own  … 前のセットで自分で書いた札の点（conf.hostPts の並び。消さずに、そのままの並びで持つ）
    //   more … own のうち、配点（base）に無い点。司会者の画面に出すのはこれ（2027-01-02 前は「+1 −1」と書いたセットで、同じ札が2段に並んだ）
    //          打った数（typed）では決めない — 打つたびに札の段が出たり消えたりして、〇✕が上下に動く（2027-01-02 持ち主「ほかも全部はい」）
    //   base … 打っていない間の [足す点, 引く点]。auto() は今の配点（rule_card.js chipPts が「？」と同じ中身から出す。出せない時は null → 一律の点）
    //   pair … ボタンに出す [足す点, 引く点]。打った数（typed）があれば、その数の ＋と−
    // ---------------------------------------------------------
    HOST_PT_MAX: 999999, // 数字の盤のけた数と同じ
    hostNum: function (v) { return Math.min(this.HOST_PT_MAX, Math.abs(Math.round(Number(v) || 0))); },
    hostGive: function (conf, auto, typed) {
        const c = conf || {}, host = c.scoreType === 'host';
        if (c.gameType === 'timerace' || c.sudden || (c.hostPts === false && !host)) return null;
        const u = Math.max(1, Math.abs(parseInt(c.uniformPts)) || 1), n = this.hostNum(typed);
        const base = (!host && auto && auto()) || [u, -u];
        const own = this.cleanChips(Array.isArray(c.hostPts) ? c.hostPts : []), pair = n ? [n, -n] : base;
        return { own, more: own.filter(x => !base.includes(x)), base, pair };
    },
    // 札の点をそろえる — 0 と同じ点は除き、多くて6つ（並びは入れた順のまま）
    cleanChips: function (list) {
        const out = [];
        (list || []).forEach(v => {
            const n = Math.max(-999, Math.min(999, Math.round(Number(v))));
            if (n && !isNaN(n) && !out.includes(n)) out.push(n);
        });
        return out.slice(0, 6);
    },
    chipText: function (n) { return n > 0 ? `+${n}` : `−${Math.abs(n)}`; },

    // ---------------------------------------------------------
    // 得点（全員同時の自動判定で、正解者に何点入れるか）
    //   rank … 正解者の中での速さの順位（0始まり）。不明なら null。conf.rankBy 'answer' の時は、間違えた人も入れた解答順
    // ---------------------------------------------------------
    pointsForCorrect: function (conf, q, rank) {
        const c = conf || {};
        if (c.scoreType === 'host') return 0; // 点は司会者が入れる
        const base = (q && q.points) || 1;
        if (c.scoreType === 'first') {
            // 先着◯人だけ得点（それより後の正解者は0点）
            const n = Math.max(1, parseInt(c.firstN) || 1);
            const pts = c.firstPts !== undefined && c.firstPts !== '' ? Number(c.firstPts) : base;
            return (rank === null || rank === undefined || rank < n) ? pts : 0;
        }
        if (c.scoreType === 'ranked') {
            const table = Array.isArray(c.rankPts) && c.rankPts.length ? c.rankPts : [10, 5, 3];
            const other = c.rankOtherPts !== undefined ? Number(c.rankOtherPts) : 1;
            if (rank === null || rank === undefined) return other;
            return rank < table.length ? (Number(table[rank]) || 0) : other;
        }
        if (c.scoreType === 'uniform' && c.uniformPts !== undefined && c.uniformPts !== null && c.uniformPts !== '') {
            return Number(c.uniformPts);
        }
        return base;
    },

    // 正解した時の点（どの解答権でも同じ計算）
    //   info.rank   … この問題で何番目の正解者か（0始まり）
    //   info.streak … この正解を含めた連続正解数
    //   info.hint   … 連想で正解した時のヒントの数（1始まり）
    correctPoints: function (conf, q, info = {}) {
        const c = conf || {};
        // タイムレースは正解した数を数える — 1問1点（配点・ボーナスは使わない）
        if (c.gameType === 'timerace') return 1;
        // 司会が決める: 〇は正解数だけ数え、点は入れない（ボーナスも札で）。サドンデス（sudden.js）は点を動かさない
        if (c.scoreType === 'host' || c.sudden) return 0;
        let pts;
        if (c.scoreType === 'pos' && info.pos !== undefined && info.pos !== null) {
            // ランキングの答えの順位ごとの点（表より下の順位・一覧外の正解は表の最後の点）
            const table = Array.isArray(c.posPts) && c.posPts.length ? c.posPts : [1];
            pts = Number(table[Math.min(info.pos, table.length - 1)]) || 0;
        } else if (c.scoreType === 'pos' && q && q.type && !this.isRanking(q) && c.uniformPts !== undefined && c.uniformPts !== '') {
            // ランキングでない多答の問題は「ランキング以外」の点（2026-12-24 確認 7）
            pts = Number(c.uniformPts) || 0;
        } else if (c.scoreType === 'pos') {
            const table = Array.isArray(c.posPts) && c.posPts.length ? c.posPts : [1];
            pts = Number(table[table.length - 1]) || 0;
        } else if (c.scoreType === 'hint' && info.hint) {
            const table = Array.isArray(c.hintPts) ? c.hintPts : [];
            pts = Number(table[info.hint - 1] !== undefined ? table[info.hint - 1] : table[table.length - 1]) || 0;
        } else if (c.scoreType === 'time') {
            // 残り秒数×◯点（答えた時刻が分からない時は0点）
            const limit = parseFloat(c.timeLimitSeconds) || 0;
            const ms = info.ms === undefined || info.ms === null ? null : Number(info.ms);
            pts = ms === null ? 0 : Math.max(0, Math.ceil(limit - ms / 1000)) * (Number(c.timePtsPer) || 1);
        } else if (c.scoreType === 'bet') {
            // 賭けた点がそのまま入る（賭けなかった人は0点）
            pts = Math.max(0, Number(info.bet) || 0);
        } else if (c.sortPartial === 'per' && q && q.type === 'sort' && (c.scoreType || 'uniform') === 'uniform') {
            // 並べ替えの「合った数×点」— 全部合えば 項目の数×点（部分点より必ず多い）
            const n = Array.isArray(q.correct) ? q.correct.length : String(q.correct || '').length;
            pts = n * (Number(c.sortPartPts) || 1);
        } else if (this.flowKind(c, q) === 'two') {
            // 流れる2択: 全部合えば 言葉の数×点 ＋ 全部正解の点
            pts = q.c.length * this.onePt(c) + (Number(c.flowAllBonus) || 0);
        } else if (c.scoreType === 'near') {
            pts = this.nearRankPts(c, info.nearRank);
        } else if (c.scoreType === 'diff') {
            // 差で引く: ぴったりだけ点。ずれた人は誤答の引く点（wrongLoss）で差の分を引く
            pts = c.diffMode === 'minus' ? (info.nearDiff === 0 ? this.diffExact(c) : 0) : this.nearBandPts(c, info.nearDiff);
        } else {
            pts = this.pointsForCorrect(c, q, info.rank === undefined ? null : info.rank);
        }
        // ニアピンのピタリ賞（差で点の時は段にピタリがあるので足さない）
        const exact = c.scoreType === 'diff' ? 0 : Number(c.nearExactBonus) || 0;
        if (exact > 0 && info.exact) pts += exact;
        // 一番早い正解者に+◯点
        const fast = Number(c.fastBonus) || 0;
        if (fast > 0 && info.rank === 0) pts += fast;
        // 連続正解ボーナス（2問連続から）。「1問ごとに増える」は 2連続で+1倍、3連続で+2倍…
        pts += this.streakBonusOf(c, info.streak);
        return pts;
    },
    // 連続正解のボーナスだけ（解答者に「+6点（連続3問 +2）」と内訳を出す時にも使う）
    streakBonusOf: function (conf, streak) {
        const c = conf || {};
        const bonus = Number(c.streakBonus) || 0;
        if (!(bonus > 0) || (streak || 0) < 2) return 0;
        return c.streakGrow ? bonus * (streak - 1) : bonus;
    },

    // 賭けられる点の上限 — 持ち点まで。持ち点が conf.betZeroMax（既定3）より少ない人も、その点までは賭けられる
    //   前は 0点の人だけが3点まで・1点の人は1点までで、持ち点のある人の方が少なくしか賭けられなかった（2026-12-20 夜）
    //   外しても持ち点より多くは失わない（wrongLoss の have）ので、0点にはなってもマイナスにはならない
    betMax: function (conf, score) {
        const sc = Number(score) || 0;
        const z = conf && conf.betZeroMax !== undefined && conf.betZeroMax !== '' ? Number(conf.betZeroMax) : 3;
        return Math.max(sc, Math.max(0, z || 0));
    },

    // ニアピン（数字予想の「一斉に近い数」）— 一斉 × 手書きの問題に conf.nearPin を付けた物
    isNear: function (conf, q) {
        return !!(conf && conf.nearPin) && ((conf.mode || 'normal') === 'normal') && !!q && q.type === 'free_written';
    },
    // 数の文字をそろえる（全角・変換で出る「−」「ー」も、数の前ならマイナス）
    nearText: function (t) { return String((Array.isArray(t) ? t[0] : t) || '').normalize('NFKC').trim().replace(/[−–](?=[\d.])|^ー(?=[\d.])/g, '-'); },
    // 「3,776m」「約 1.5万」→ 数（読めなければ null）。万・億は掛ける
    nearValue: function (t) {
        if (t === null || t === undefined) return null;
        const s = this.nearText(t === 0 ? '0' : t).replace(/[\s,]/g, '');
        const m = s.match(/-?\d+(?:\.\d+)?/);
        if (!m) return null;
        let v = parseFloat(m[0]);
        const rest = s.slice(m.index + m[0].length);
        if (/^億/.test(rest)) v *= 1e8; else if (/^万/.test(rest)) v *= 1e4;
        return isFinite(v) ? v : null;
    },
    // 日付の答え（「3月15日」「2026年3月15日」「3/15」「2026/3/15」）→ { y, m, d }（日付でなければ null）
    nearDate: function (t) {
        if (t === null || t === undefined) return null;
        const s = String(Array.isArray(t) ? t[0] : t).normalize('NFKC').replace(/\s/g, '');
        const m = s.match(/^(?:(\d{4})[年\/\-])?(\d{1,2})(?:月|\/|-)(\d{1,2})日?$/);
        if (!m) return null;
        const y = m[1] ? Number(m[1]) : null, mo = Number(m[2]), d = Number(m[3]);
        if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
        return { y, m: mo, d };
    },
    // 数字予想の日付の問題か（正解が日付）
    isNearDate: function (q) { return !!this.nearDate(q && q.correct); },
    // 日付を「3月15日」の形に（年は正解に年がある時だけ付く）
    nearDateText: function (o) { return o ? `${o.y ? `${o.y}年` : ''}${o.m}月${o.d}日` : ''; },
    // 差の単位（日付は「日」、数は正解の後ろの文字）
    nearDiffUnit: function (q) { return this.isNearDate(q) ? '日' : this.nearUnit(q); },
    // 正解の後ろの文字を単位に（「3776m」→「m」）。日付は単位なし
    nearUnit: function (q) {
        if (this.isNearDate(q)) return '';
        const s = this.nearText(q && q.correct);
        const m = s.match(/-?[\d,]+(?:\.\d+)?\s*(.*)$/);
        return m ? m[1].trim() : '';
    },
    // 正解との差（読めなければ null）
    nearDiff: function (q, ans) {
        // 日付は日数の差（年が無ければ正解の年、正解にも無ければうるう年で数える）
        const cd = this.nearDate(q && q.correct);
        if (cd) {
            const ad = this.nearDate(ans);
            if (!ad) return null;
            const y = cd.y || 2000;
            const day = (o, yy) => Date.UTC(yy, o.m - 1, o.d) / 864e5;
            return Math.round(Math.abs(day(ad, ad.y || y) - day(cd, y)));
        }
        const a = this.nearValue(ans), c = this.nearValue(q && q.correct);
        return a === null || c === null ? null : Math.abs(a - c);
    },
    // スライドショーの「流れる」問題 — 選択肢（項目）が1つずつ流れ、流れた物はもう答えられない（flow_quiz.js）
    //   pick … 流れる4択（「これ」を1回だけ押す。違うと思えば「スルー」）
    //   two  … 流れる2択（q.sides = [左の名前, 右の名前]。言葉ごとに左か右へ分ける）
    //   答えはどちらも lastAnswer に1つだけ持つ（データベースの決まりに新しい欄を足さない）:
    //     pick … 選んだ番号。スルーを押しただけなら FLOW_THRU（最後まで選ばなければ、最後の選択肢が答えになる — flowFinal）
    //     two  … 言葉の順に '0' 左・'1' 右・'_' まだ、を並べた文字（正解 q.correct も同じ形）
    //   pick の答え方（conf.flowBy）: 無し … 全員（1人1回）／'grab' … 早い者勝ち（カード奪取。2027-01-01 持ち主）
    //     早い者勝ちの答えは、司会が決めた「取ったカード」の番号の並び（[0, 2]）。解答者は押した物（ngPick）を送るだけで、だれが取ったかは決めない（flow_quiz.js Grab）
    //   残り枚数を隠す（conf.flowHide）: 最後の1枚だと分からないように、最後も同じ秒・同じボタンにし、スルーだけの組は未解答
    FLOW_THRU: 'T',
    grabOn: function (conf, q) { return (conf || {}).flowBy === 'grab' && this.flowKind(conf, q) === 'pick'; },
    flowHide: function (conf) { return !!(conf || {}).flowHide && (conf || {}).slideKind !== 'two'; },
    // 流れる4択の正解の番号（何枚でも）
    flowCorrects: function (q) { return (Array.isArray((q || {}).correct) ? q.correct : [(q || {}).correctIndex !== undefined ? q.correctIndex : (q || {}).correct]).filter(x => x !== null && x !== undefined && x !== '').map(Number); },
    // 選んだ番号（早い者勝ちは取った番号の並び）に、正解が入っているか
    flowRight: function (q, ans) {
        if (ans === null || ans === undefined || ans === '' || ans === this.FLOW_THRU) return false;
        const ok = this.flowCorrects(q);
        return this.flowTaken(ans).some(i => ok.includes(i));
    },
    // 答え → 番号の並び（データベースは並びを物で返すことがある）
    flowTaken: function (ans) { return (ans === null || ans === undefined || ans === '' ? [] : typeof ans === 'object' ? Object.values(ans) : [ans]).map(Number).filter(n => !isNaN(n)); },
    // 早い者勝ちの誤答1枚で引く点（決めていなければ正解と同じ点）と、取った誤答ぶん全部
    grabLoss: function (conf) { if ((conf || {}).sudden) return 0; const v = (conf || {}).flowLoss; return v === undefined || v === null || v === '' ? this.onePt(conf) : Math.max(0, Number(v) || 0); },
    // 取ったカードを1枚ずつ [{ i 番号, ok 正解か }]。引く点・だれが取ったか・司会者の「取ったカード」・解答者の結果は、どれもここから（人ごとにまとめると、誤答と正解の両方を取った人の誤答が消えた 2027-01-01 持ち主）
    flowMarks: function (q, ans) { const ok = this.flowCorrects(q); return this.flowTaken(ans).map(i => ({ i, ok: ok.includes(i) })); },
    grabMiss: function (conf, q, ans) { return this.flowMarks(q, ans).filter(x => !x.ok).length * this.grabLoss(conf); },
    flowKind: function (conf, q) {
        const c = conf || {};
        if (!c.slideshow || !q || q.type !== 'choice' || !Array.isArray(q.c) || !q.c.length) return null;
        return q.sides ? 'two' : 'pick';
    },
    // 答えが決まったか（どの形式もこれで数える）。流れる間は、スルーだけ・まだ全部分けていない人は決まっていない。over … 締め切った後
    answered: function (conf, q, ans, over) {
        if (ans === null || ans === undefined || ans === '') return false;
        const k = this.flowKind(conf, q);
        if (k === 'pick') return ans !== this.FLOW_THRU;
        return k !== 'two' || !!over || (String(ans).length === q.c.length && !String(ans).includes('_'));
    },
    // 流れ終わった時の答え（スルーだけの組は最後の選択肢）。ほかはそのまま
    //   残り枚数を隠している時は、どれが最後か分からないので、スルーだけの組は未解答
    flowFinal: function (conf, q, ans) { return this.flowKind(conf, q) === 'pick' && ans === this.FLOW_THRU ? (this.flowHide(conf) ? null : q.c.length - 1) : ans; },
    // 流れる2択: 言葉ごとの合い外れ（まだ・押さなかった言葉は外れ）
    twoMarks: function (q, ans) { const a = String(ans ?? ''); return String((q || {}).correct || '').split('').map((x, i) => x !== '_' && a[i] === x); },
    twoHits: function (q, ans) { return this.twoMarks(q, ans).filter(Boolean).length; },
    onePt: function (conf) { const v = (conf || {}).uniformPts; return v === undefined || v === null || v === '' ? 1 : Number(v) || 0; },
    // 全部は合わなかった人の、合った数だけの点（並べ替え・流れる2択）。無ければ { hits: 0, pts: 0 }
    partialOf: function (conf, qs, q, ans) {
        if ((conf || {}).sudden || ans === null || ans === undefined || ans === '') return { hits: 0, pts: 0 };
        if (this.flowKind(conf, q) === 'two') { const hits = this.twoHits(q, ans); return { hits, pts: hits * this.onePt(conf) }; }
        return this.can('sortPartial', this.context(conf, qs)).ok ? this.sortPartial(conf, q, ans) : { hits: 0, pts: 0 };
    },
    // スライドショーの解答権 — ノンストップ: 全員（書く・一斉）か順番（口頭）／リレー: 口頭・順番／流れる4択: 一斉（早押しのタブは 2026-12-18 持ち主の指示でやめた。早い者勝ちは答え方 flowBy）
    slideModes: function (ctx, conf) {
        const t = (ctx && ctx.firstType) || '';
        if (t === 'free_oral') return ['turn'];
        return ['normal'];
    },
    // スライドショーの遊び方（書く画面の上のタブ）— 問題の形と解答権から
    //   nonstop ノンストップ（正解でも不正解でも問題が次へ流れる。答える人は全員＝書く か 順番＝口頭）
    //   relay リレー（問題は残り、間違い・時間切れで人が変わる）／ pick 流れる4択／ two 流れる2択
    slideKind: function (conf, type) {
        const t = String(type || '');
        if (t === 'free_written') return 'nonstop';
        if (t === 'free_oral') return (conf || {}).slideKind === 'nonstop' ? 'nonstop' : 'relay';
        return (conf || {}).slideKind === 'two' ? 'two' : 'pick';
    },
    // スライドショーの「正解の発表: なし」— 問題だけが時間どおりに続く（1問ずつの一問一答だけ）
    slideNoReveal: function (conf, type) {
        const c = conf || {};
        return !!(c.slideshow && c.slideNoReveal && this.slideKind(c, type) === 'nonstop');
    },
    FLOW_SEC: { pick: 3, two: 5 },
    FLOW_LEAD: 3, // 新しく作るセットの、問題を読む時間
    flowSec: function (conf) { return Math.max(1, parseFloat((conf || {}).flowSec) || this.FLOW_SEC[(conf || {}).slideKind] || 3); },
    // 流れ始めるまでの、問題を読む時間（秒。前に作ったセットは無し）
    flowLead: function (conf) { return Math.max(0, parseFloat((conf || {}).flowLead) || 0); },

    // 近い順の順位（0始まり。同じ差は同じ順位で、次の順位は人数分とばす）。list は { id, lastAnswer }
    nearRanks: function (conf, q, list) {
        const ds = this.nearIn(conf, q, list).map(p => ({ id: p.id, d: this.nearDiff(q, p.lastAnswer) })).filter(x => x.d !== null);
        const out = {};
        ds.forEach(x => { out[x.id] = ds.filter(y => y.d < x.d).length; });
        return out;
    },
    // 近い順の点 — 1位・2位…の表（早い人ほど高得点と同じ rankPts）、それより下は rankOtherPts（無ければ0点）
    nearRankPts: function (conf, rank) {
        const c = conf || {};
        const table = Array.isArray(c.rankPts) && c.rankPts.length ? c.rankPts : [10, 5, 3];
        const other = c.rankOtherPts !== undefined && c.rankOtherPts !== '' ? Number(c.rankOtherPts) || 0 : 0;
        if (rank === null || rank === undefined) return 0;
        return rank < table.length ? (Number(table[rank]) || 0) : other;
    },
    // 超えたら失格（conf.nearOver 'out'）— 正解より大きい数・遅い日付を答えた人か。順位・〇にも、司会者・モニター・解答者の「失格」の字にも、これだけを使う
    nearOut: function (conf, q, ans) {
        if ((conf || {}).nearOver !== 'out' || !this.isNear(conf, q) || this.diffMinus(conf, q)) return false;
        const cd = this.nearDate(q && q.correct);
        if (cd) {
            const ad = this.nearDate(ans), y = cd.y || 2000;
            return !!ad && Date.UTC(ad.y || y, ad.m - 1, ad.d) > Date.UTC(y, cd.m - 1, cd.d);
        }
        const a = this.nearValue(ans), c = this.nearValue(q && q.correct);
        return a !== null && c !== null && a > c;
    },
    // 順位を付ける人（失格の人を除く）
    nearIn: function (conf, q, list) { return (list || []).filter(p => !this.nearOut(conf, q, p.lastAnswer)); },
    // 差で点 — 差が ◯以内 なら ◯点 の段（上から見て最初に入る段）。段の外は0点
    NEAR_BANDS: [{ w: 0, p: 10 }, { w: 3, p: 5 }, { w: 7, p: 3 }, { w: 30, p: 1 }],
    nearBands: function (conf) {
        const b = (conf || {}).nearBands;
        const list = (Array.isArray(b) && b.length ? b : (b && typeof b === 'object' ? Object.values(b) : this.NEAR_BANDS))
            .map(x => ({ w: Math.max(0, Number(x && x.w) || 0), p: Math.max(0, Number(x && x.p) || 0) }));
        return list.sort((a, c) => a.w - c.w);
    },
    // 差で引く（2026-12-29 持ち主「ずれた日数だけ引く」）— ずれ1つにつき引く点・ぴったりの点
    diffRate: function (conf) { const v = Number((conf || {}).diffRate); return v > 0 ? v : 1; },
    diffExact: function (conf) { const v = (conf || {}).diffExact; return v === undefined || v === null || v === '' ? 10 : Math.max(0, Number(v) || 0); },
    diffMinus: function (conf, q) { const c = conf || {}; return c.scoreType === 'diff' && c.diffMode === 'minus' && this.isNear(c, q); },
    nearBandPts: function (conf, d) {
        if (d === null || d === undefined) return 0;
        const hit = this.nearBands(conf).find(x => d <= x.w);
        return hit ? hit.p : 0;
    },
    // 〇を付ける人 — 一番近い人たち（同じ差は全員）。配点が「近い順」なら、点が入る順位の人みんな。「差で点」なら点が入る人みんな
    nearWinIds: function (conf, q, list) {
        if ((conf || {}).scoreType === 'diff' && conf.diffMode === 'minus') return (list || []).filter(p => this.nearDiff(q, p.lastAnswer) === 0).map(p => p.id);
        if ((conf || {}).scoreType === 'diff') return this.nearIn(conf, q, list).filter(p => this.nearBandPts(conf, this.nearDiff(q, p.lastAnswer)) > 0).map(p => p.id);
        if ((conf || {}).scoreType !== 'near') return this.nearWinners(conf, q, list);
        const rk = this.nearRanks(conf, q, list);
        return Object.keys(rk).filter(id => this.nearRankPts(conf, rk[id]) > 0);
    },
    // 一番近い人たち（同じ差は全員）。list は { id, lastAnswer }
    nearWinners: function (conf, q, list) {
        const ds = this.nearIn(conf, q, list).map(p => ({ id: p.id, d: this.nearDiff(q, p.lastAnswer) })).filter(x => x.d !== null);
        if (!ds.length) return [];
        const best = Math.min(...ds.map(x => x.d));
        return ds.filter(x => x.d === best).map(x => x.id);
    },

    // キーボードで打った答えが正解と同じか（空白・全角半角・大文字小文字・カタカナひらがなの違いは見ない）
    textMatches: function (q, ans) {
        if (!q || typeof ans !== 'string' || !ans.trim() || ans.startsWith('data:')) return false;
        const norm = (t) => String(t || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase()
            .replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
        const list = (Array.isArray(q.correct) ? q.correct : [q.correct]).concat(Array.isArray(q.alts) ? q.alts : []);
        const a = norm(ans);
        return list.some(c => c !== null && c !== undefined && String(c).trim() && norm(c) === a);
    },

    // Wiki検索の書き方（wiki_search.js）— 一問一答の手書きの問題を、一斉か早押しで
    wikiOn: function (conf, q) {
        const c = conf || {};
        return c.writeBy === 'search' && ['normal', 'buzz'].includes(c.mode || 'normal') && !c.nearPin && !!q && q.type === 'free_written';
    },
    // 正解の記事が決めてあるか（記事を選ばなかった問題は、正解・別解の文字の一致で〇✕）
    wikiDecides: function (q) {
        return !!(q && q.wiki && Array.isArray(q.wiki.ids) && q.wiki.ids.length);
    },
    // 選んだ記事が正解か — true / false / null（決められない。司会者が判定）
    //   p.lastWikiId は、p.lastWikiTitle が今の答えと同じ時だけ使う（前の問題の番号を使わない）
    wikiJudge: function (q, p) {
        if (!q || !p || typeof p.lastAnswer !== 'string' || !p.lastAnswer.trim()) return null;
        const w = q.wiki || {};
        const ids = (Array.isArray(w.ids) ? w.ids : []).map(Number);
        const id = p.lastWikiTitle === p.lastAnswer ? Number(p.lastWikiId) : NaN;
        if (id && ids.includes(id)) return true;
        // 記事がまとめられて番号が変わった時のために、名前でも見る（記号・空白・全角半角・大文字小文字の違いは見ない）
        const norm = (t) => String(t || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
            .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
        const a = norm(p.lastAnswer);
        const names = (Array.isArray(w.titles) ? w.titles : []).concat(Array.isArray(q.correct) ? q.correct : [q.correct]);
        if (a && names.some(t => t !== null && t !== undefined && norm(t) === a)) return true;
        if (a && window.App.WikiSearch && names.some(t => t && norm(window.App.WikiSearch.bare(t)) === a)) return true;
        // 記事を選んでいない問題も、正解・別解の文字があれば文字の一致で決める（司会者の判定を待たない）
        return (this.wikiDecides(q) || names.some(t => t !== null && t !== undefined && norm(t))) ? false : null;
    },

    // ---------------------------------------------------------
    // 択一の複数正解「正解の数で競う」（conf.multiMost）— 選んだ正解の数が一番多い1人だけが〇。
    //   1つでも外れを選んだ人は0個。一番多い人が2人以上なら、だれにも点は入らない（減点もしない）
    //   一番でない人（1個以上）は lastResult 'lose' ＋ partialHits（ミスに数えない・点なし）
    //   司会者の判定・モニター・解答者・見本は、どれもこの4つだけで決める（別に数えない）
    // ---------------------------------------------------------
    mostOn: function (conf, q) {
        const c = conf || {};
        return !!c.multiMost && !!q && q.type === 'choice' && !!q.multiCorrect && Array.isArray(q.correct) && this.can('multiMost', this.context(c, [q]), c).ok;
    },
    mostHits: function (q, ans) {
        if (ans === null || ans === undefined || ans === '') return 0;
        const picks = [...new Set((typeof ans === 'object' ? Object.values(ans) : [ans]).map(Number))], ok = q.correct.map(Number);
        return picks.every(i => ok.includes(i)) ? picks.length : 0;
    },
    // list は { id, lastAnswer }。勝った人の id（いなければ null）
    mostWinId: function (q, list) {
        const h = (list || []).map(p => ({ id: p.id, n: this.mostHits(q, p.lastAnswer) })), best = Math.max(0, ...h.map(x => x.n));
        const top = h.filter(x => x.n === best);
        return best > 0 && top.length === 1 ? top[0].id : null;
    },
    // 一番でない人の呼び名（並べ替えなどは「部分点」）
    partWord: function (conf, q) { return this.mostOn(conf, q) ? '点なし' : '部分点'; },

    // ---------------------------------------------------------
    // 早押し「誤答◯回で相手に点」（conf.wrongGive）— その問題で◯回誤答した人はもう押せない。
    //   押せる人が1人だけ残ったら、その人に正解の点が入って問題は終わる（2人ならそのまま相手に）
    //   「答え直しなし」「休み」は1回で押せなくなるので、いつも1回
    // ---------------------------------------------------------
    wrongGiveN: function (conf, q) {
        const c = conf || {}, n = parseInt(c.wrongGive) || 0;
        if (n <= 0 || !q || !this.can('wrongGive', this.context(c, [q]), c).ok) return 0;
        return this.oneMissOut(c) ? 1 : n;
    },
    oneMissOut: function (conf) { const c = conf || {}; return ['otetski', 'rest'].includes(c.buzzPenalty || 'otetski') && c.assocRetry !== 'hint'; },
    // 相手に入る点 — 正解の点（一番乗り・連続正解の上乗せはしない）。hint … 開いたヒントの数
    givePts: function (conf, q, hint) { return this.correctPoints({ ...(conf || {}), fastBonus: 0, streakBonus: 0 }, q, { rank: 0, hint }); },

    // 並べ替えの部分点 — 正しい位置にある項目の数で点を付ける（全部合っていれば普通の正解）
    //   conf.sortPartial: 'per'（合った数×◯点）／'min'（◯個以上で◯点）
    //   ans … 'BADC' のような答え。戻り値 { hits, pts }
    sortPartial: function (conf, q, ans) {
        const c = conf || {};
        if (!q || q.type !== 'sort' || !c.sortPartial || c.sortPartial === 'none') return { hits: 0, pts: 0 };
        const right = Array.isArray(q.correct) ? q.correct.map(i => String.fromCharCode(65 + i)).join('') : String(q.correct || '');
        const a = String(ans || '');
        let hits = 0;
        for (let i = 0; i < right.length; i++) if (a[i] && a[i] === right[i]) hits++;
        let pts = 0;
        if (c.scoreType === 'host') return { hits, pts: 0 };
        if (c.sortPartial === 'per') pts = hits * (Number(c.sortPartPts) || 1);
        else if (c.sortPartial === 'min') pts = hits >= (Number(c.sortPartMin) || 2) ? (Number(c.sortPartMinPts) || 1) : 0;
        return { hits, pts };
    },

    // ---------------------------------------------------------
    // 解答順（2026-12-31 持ち主「1人目の不正解も傾斜かけられると」— 2択ビーチフラッグ）
    //   conf.rankBy 'answer' … 配点「早い人ほど高得点」「先着」の順位を、間違えた人も入れた解答順で数える（無ければ正解した人の中の順）
    //   conf.lossBy 'rank'   … 減点を解答順で変える。lossRankPts [1位, 2位…]・それより下は lossRankOther（無ければ0点）。
    //                          wrongDeduct には1位の点を写しておく（一律に戻した時の点）
    //   無解答の人は順位に数えない。同時に答えた人は同じ順位（次の順位は人数分とばす）
    //   早押しは減点だけ。その問題で何人目の解答か（host_studio.js _buzzTryRank）
    // ---------------------------------------------------------
    rankByAnswer: function (conf) { const c = conf || {}; return c.rankBy === 'answer' && ['ranked', 'first'].includes(c.scoreType) && (c.mode || 'normal') === 'normal'; },
    canLossRank: function (ctx, conf) { return this.can('answerOrder', ctx, conf).ok || this.can('buzzOrderLoss', ctx, conf).ok; },
    lossByRank: function (conf) { const c = conf || {}; return c.lossBy === 'rank' && !['bet', 'host'].includes(c.scoreType) && ['normal', 'buzz'].includes(c.mode || 'normal'); },
    // 一斉の判定を、正解を出す時まで控えておくか（そこで答えた早さの順に点を付ける — host_studio.js flushPendingResults）
    //   一問一答の手書きはいつも。連想の手書きは、点が早さの順で決まる時だけ（前は司会者が〇を付けた順で点が決まっていた 2026-12-31）
    holdsResult: function (conf, q) {
        const c = conf || {}, t = (q || {}).type;
        if ((c.mode || 'normal') !== 'normal' || (c.answerAttempts || 'single') !== 'single') return false;
        return t === 'free_written' || (t === 'assoc_written' && (['ranked', 'first'].includes(c.scoreType) || Number(c.fastBonus) > 0 || this.lossByRank(c)));
    },
    // list は { id, ms }（ms は解答時間。分からない人は順位なし）→ { id: 0始まりの順位 }
    answerRanks: function (list) {
        const ok = (list || []).filter(x => typeof x.ms === 'number');
        const out = {};
        ok.forEach(x => { out[x.id] = ok.filter(y => y.ms < x.ms).length; });
        return out;
    },
    rankLoss: function (conf, rank) {
        const c = conf || {};
        const table = Array.isArray(c.lossRankPts) ? c.lossRankPts : [];
        const v = rank === null || rank === undefined || rank >= table.length ? c.lossRankOther : table[rank];
        return Math.max(0, Number(v) || 0);
    },
    hasRankLoss: function (conf) { return this.lossByRank(conf) && [...(conf.lossRankPts || []), conf.lossRankOther].some(v => Number(v) > 0); },
    // 「1位 −10点・2位から下 0点」
    rankLossText: function (conf) {
        const t = Array.isArray(conf.lossRankPts) ? conf.lossRankPts : [];
        const s = (v) => Number(v) > 0 ? `−${Number(v)}点` : '0点';
        return [...t.map((v, i) => `${i + 1}位 ${s(v)}`), `${t.length + 1}位から下 ${s(conf.lossRankOther)}`].join('・');
    },

    // 間違えた時に引く点（どの解答権でも同じ。未設定の保存済みセットは問題ごとの減点）
    // 判定の決まり（2026-12-14 持ち主と決めた）
    //   無回答: 最初は点を引かない（「誤答と同じ」を選んだ時だけ減点）。賭ける時は賭けた点を失う（賭けて答えないのを防ぐ）
    noAnswerLoss: function (conf, q, bet, have) {
        const c = conf || {};
        if (this.grabOn(c, q)) return 0; // 早い者勝ち: 取らなかった人
        if (c.scoreType === 'bet' || c.noAnswerLoss === 'same') return this.wrongLoss(c, q, bet, have);
        return 0;
    },
    //   部分点の人（並べ替え・順位予想で一部合った人）: 最初はミスに数えない（連続正解だけ切れる）
    isMiss: function (conf, p) {
        if (!p || p.lastResult !== 'lose') return false;
        return !(Number(p.partialHits) > 0 && (conf || {}).partialMiss !== true);
    },
    // 部分点の人の扱いを選べる時 — 部分点があり、ミスを数える勝ち方（勝ち抜けの「◯回ミスで失格」）の時だけ
    partialMissMatters: function (conf, ctx) {
        const c = conf || {};
        return this.can('sortPartial', ctx).ok && ['per', 'min'].includes(c.sortPartial) && c.gameType === 'winthrough' && Number(c.winDqMisses) > 0;
    },

    //   have … その人の今の点（賭ける時、持っている点より多くは失わない — 0点の人の賭けでマイナスになった テスター97）
    //   rank … 解答順（0始まり）。減点を解答順で変える時だけ使う
    wrongLoss: function (conf, q, bet, have, ans, rank) {
        const c = conf || {};
        if (c.scoreType === 'host' || c.sudden) return 0; // 司会が決める・サドンデス: ✕でも点は引かない
        if (this.grabOn(c, q)) return this.grabLoss(c); // 流れる4択の早い者勝ち: 1枚ごと
        // 賭けた点を失う（減点の設定は使わない）
        if (c.scoreType === 'bet' && c.gameType !== 'survival' && c.gameType !== 'timerace') {
            const b = Math.max(0, Number(bet) || 0);
            return have === undefined || have === null || isNaN(Number(have)) ? b : Math.min(b, Math.max(0, Number(have)));
        }
        // カードのドボン「0点」— ドボンした人は持っている点がすべて消える（2026-12-23 持ち主「0点機能もあると面白い」）
        //   決めていないセット（減点もなし）も0点（2026-12-24 確認 6）
        if (c.cdHit === 'zero' && q && q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi)) return Math.max(0, Number(have) || 0);
        if (!c.cdHit && !(Number(c.wrongDeduct) > 0) && q && q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi')) return Math.max(0, Number(have) || 0);
        // タイムレース（正解数で競う）・サバイバル（ミスの回数で競う）は点を引かない — 引くと「0点」など勝ち方と違う数が出ていた
        if (c.gameType === 'timerace' || c.gameType === 'survival') return 0;
        if (this.lossByRank(c)) return this.rankLoss(c, rank);
        // 差で引く: ずれた分×点（0点より下にもなる）。答えが読めなければ引かない
        if (this.diffMinus(c, q)) { const nd = this.nearDiff(q, ans); return nd === null ? 0 : Math.round(nd * this.diffRate(c) * 100) / 100; }
        const d = c.mode === 'buzz' && (c.wrongDeduct === undefined || c.wrongDeduct === null || c.wrongDeduct === '') ? c.buzzDeduct : c.wrongDeduct;
        if (d === undefined || d === null || d === '') return (q && q.loss) || 0;
        return Number(d) || 0;
    },

    // 一問一答の「読み上げ」— 問題文をモニター・解答者の端末に出さない（先読みの駆け引き用）
    readAloud: function (conf, ctx) {
        // セットは1つの形式なので、最初の問題の形式で見る（無ければ渡された形式）
        return !!(conf && conf.readAloud) && /^free/.test((ctx && (ctx.firstType || ctx.qType)) || '');
    },

    // ---------------------------------------------------------
    // 順位 — 得点の高い順。同点なら設定に応じて解答時間の合計が短い順
    //   field … 'periodScore'（このセット）か 'totalScore'（番組全体）
    // ---------------------------------------------------------
    comparator: function (conf, field) {
        const f = field || 'periodScore';
        const timeField = f === 'totalScore' ? 'totalCorrectTime' : 'periodCorrectTime';
        const useTime = (conf && conf.tieBreak) === 'time', sudden = (conf && conf.tieBreak) === 'sudden';
        const winThrough = (conf && conf.gameType) === 'winthrough';
        return (a, b) => {
            // 勝ち抜けは、勝ち抜けた人が先（勝ち抜けた順）、その後に得点順
            if (winThrough) {
                const ca = a.cleared ? (Number(a.clearedRank) || 999) : Infinity;
                const cb = b.cleared ? (Number(b.clearedRank) || 999) : Infinity;
                if (ca !== cb) return ca - cb;
                const oa = a.isAlive === false ? 1 : 0, ob = b.isAlive === false ? 1 : 0;
                if (oa !== ob) return oa - ob; // 失格した人は残っている人より下
            }
            const d = (Number(b[f]) || 0) - (Number(a[f]) || 0);
            if (d !== 0) return d;
            // 1位同点「サドンデス」で残った人が上（点は動かさない — sudden.js）
            if (sudden) { const w = (Number(b.sdWin) || 0) - (Number(a.sdWin) || 0); if (w) return w; }
            if (useTime) {
                const ta = a[timeField] !== undefined && a[timeField] !== null ? Number(a[timeField]) : Infinity;
                const tb = b[timeField] !== undefined && b[timeField] !== null ? Number(b[timeField]) : Infinity;
                if (ta !== tb) return ta - tb;
            }
            return 0;
        };
    },

    // 参加者の今の状態（司会者・モニターの名前の横に出す）
    //   tags … [{ t: '勝ち抜け 1位' | '失格' | '脱落' | '休み' | 'リーチ', k: 'win'|'out'|'rest'|'reach' }]
    //   miss / missMax … ✕の数と、何回で抜けるか（数えない遊び方は missMax=0）
    statusOf: function (p, conf) {
        const c = conf || {}, tags = [];
        if (!p) return { tags, miss: 0, missMax: 0 };
        const gt = c.gameType;
        const missMax = gt === 'survival' ? (parseInt(c.survivalLives) || 1) : gt === 'winthrough' ? (parseInt(c.winDqMisses) || 0) : 0;
        if (p.cleared) tags.push({ t: `勝ち抜け${p.clearedRank ? ` ${p.clearedRank}位` : ''}`, k: 'win' });
        else if (p.isAlive === false) tags.push({ t: gt === 'winthrough' ? '失格' : '脱落', k: 'out' });
        else {
            if (p.buzzRest > 0) tags.push({ t: '休み', k: 'rest' });
            if (gt === 'winthrough') {
                const target = Number(c.winTarget) || 5;
                const left = c.winBy === 'correct' ? target - (Number(p.periodCorrect) || 0) : target - (Number(p.periodScore) || 0);
                const step = c.winBy === 'correct' ? 1 : Math.max(1, this.pointsForCorrect(c, null, 0));
                if (left > 0 && left <= step) tags.push({ t: 'リーチ', k: 'reach' });
            }
        }
        return { tags, miss: missMax ? Math.min(missMax, parseInt(p.survivalMisses) || 0) : 0, missMax };
    },

    sortPlayers: function (players, conf, field) {
        return players.slice().sort(this.comparator(conf, field));
    },

    // 並べた順に順位を付ける（同点は同じ順位。「同点は解答時間の合計で順位」の時は時間も同じなら同じ順位）
    //   sorted … sortPlayers の結果。返り値は同じ並びの順位の配列
    ranksOf: function (sorted, conf, field) {
        const cmp = this.comparator(conf, field);
        const out = [];
        sorted.forEach((p, i) => { out.push(i > 0 && cmp(sorted[i - 1], p) === 0 ? out[i - 1] : i + 1); });
        return out;
    },

    // 順位の画面（途中経過・最終結果）に並べる人 — 司会者・モニター・解答者は、みなこれを今の点から作る（2027-01-02 前は3つの画面が別々に数え、伏せる人数を控えていた）
    //   from … 何位まで発表したか（status.finalFrom。3位まで発表したら 3、まだなら FINAL_TOP + 1、全部見せてよい時は 0 か無し）。
    //          人数でなく順位で持つので、発表の途中で点が変わって入れ替わっても同点になっても、まだ発表していない順位は伏せたまま
    //   rows … [{ id, p, rank, out, hide }]。脱落した人は順位なし（rank: null）で一番後ろ
    //   next … 次に発表する順位と人数（{ rank, n }。同じ順位はまとめて）。もう無ければ null
    FINAL_TOP: 3,
    standings: function (players, conf, from) {
        const all = Object.entries(players || {}).filter(([, p]) => p && p.name).map(([id, p]) => ({ id, p }));
        const cmp = this.comparator(conf, 'periodScore');
        const sorted = all.sort((a, b) => cmp(a.p, b.p));
        const alive = sorted.filter(x => x.p.isAlive !== false), rks = this.ranksOf(alive.map(x => x.p), conf, 'periodScore');
        const rows = alive.map((x, i) => ({ ...x, rank: rks[i], out: false, hide: rks[i] < (Number(from) || 0) }))
            .concat(sorted.filter(x => x.p.isAlive === false).map(x => ({ ...x, rank: null, out: true, hide: false })));
        const wait = rows.filter(r => r.hide), rank = Math.max(...wait.map(r => r.rank));
        return { rows, next: wait.length ? { rank, n: wait.filter(r => r.rank === rank).length } : null };
    },
    // 最終結果の始まり — 2人以上なら1位まで全部伏せて、3位から発表する
    finalStart: function (players, conf) {
        const n = this.standings(players, conf).rows.filter(r => !r.out).length;
        return n > 1 ? this.FINAL_TOP + 1 : n;
    },

    // ---------------------------------------------------------
    // 番組の足切り — 並べた順に「残る人」と「落ちる人」に分ける
    //   mode: 'survive'（上位N人が残る）/ 'dropout'（下位N人が脱落）
    //         'survive_pct'（上位N%が残る）/ 'below'（N点未満が脱落）
    // ---------------------------------------------------------
    eliminate: function (sorted, mode, count, field) {
        const n = Math.max(0, Number(count) || 0);
        const f = field || 'periodScore';
        if (mode === 'dropout') {
            const k = Math.min(n, sorted.length);
            return { survivors: sorted.slice(0, sorted.length - k), droppedOut: sorted.slice(sorted.length - k) };
        }
        if (mode === 'survive') {
            return { survivors: sorted.slice(0, n), droppedOut: sorted.slice(n) };
        }
        if (mode === 'survive_pct') {
            const keep = Math.ceil(sorted.length * Math.min(100, n) / 100);
            return { survivors: sorted.slice(0, keep), droppedOut: sorted.slice(keep) };
        }
        if (mode === 'below') {
            return {
                survivors: sorted.filter(p => (Number(p[f]) || 0) >= n),
                droppedOut: sorted.filter(p => (Number(p[f]) || 0) < n),
            };
        }
        return { survivors: sorted, droppedOut: [] };
    },

    ELIMINATION_MODES: [
        { value: 'none', label: '足切りなし', unit: '' },
        { value: 'survive', label: '上位◯人が残る', unit: '人' },
        { value: 'dropout', label: '下位◯人が脱落', unit: '人' },
        { value: 'survive_pct', label: '上位◯%が残る', unit: '%' },
        { value: 'below', label: '◯点未満が脱落', unit: '点' },
    ],
};

if (typeof module !== 'undefined') module.exports = App.RuleEngine;
