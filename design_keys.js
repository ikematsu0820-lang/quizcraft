/* =========================================================
 * design_keys.js — デザインの設定と形式の表（1つだけ）
 *
 * ・KEYS … その設定が効く条件。デザインの欄（host_design.js・choice_skin.js・reveal.js）は、どれもここを見て出す／出さないを決める。
 *   動かしても画面が変わらない設定は出さない（2027-01-01 持ち主「この辺の形骸化気になる」）。ここに無い設定はいつも出す
 * ・scene … デザインのシートの上の見本に出す場面（「正解発表」は正解の画面）
 * ・新しい設定・形式を足したら、試験 design_keys が1つずつ動かして、絵が変わらない物を見つける
 * 大きさ（問題枠・解答枠・選択肢の高さ・画像）は選べない。いつも自動（host_core.js StageQ・HasItemImg）
 * =======================================================*/
window.App = window.App || {};

App.DesignKeys = {
    // 今作っているセットの形（c … 下の条件が見る物）
    here: function (design) {
        const A = window.App, C = A.Creator || {}, type = String(C.currentType || ''), conf = A.Data.currentConfig || {};
        const d = design || A.Data.currentDesign || {}, qs = (A.Data.createdQuestions || []).filter(Boolean);
        try { if (A.CreatorMobile.writing()) qs.push(A.CreatorMobile.previewQuestion()); } catch (e) { /* 書く欄がまだない */ }
        const all = qs.filter(Boolean), side = ['left', 'right'].includes(A.Design.normalizeLayout(d.layout));
        const ox = !!C.oxMode, card = type === 'choice_multi', two = !!(C.twoOn && C.twoOn());
        const board = !!(A.PanelBoard && A.PanelBoard.active) || all.some(q => q.panel);
        const kind = A.Reveal.kindOf(type);
        // 「配置 › 自由」（place.js）: fit … 使える形式か、put … 今その形で映しているか、late … 正解の時に出る物を置いてあるか
        let q0 = qs[qs.length - 1];
        if (!q0) try { q0 = A.CreatorMobile.previewQuestion(); } catch (e) { /* 書く欄がまだない */ }
        const fit = type === 'deck' ? '' : A.Place.fits(q0, conf), put = fit ? A.Place.of({ ...q0, design: d }, conf) : null, late = !!put && A.Place.late(put);
        return {
            fit, put, late,
            deck: type === 'deck', type, conf, d, side, ox, card, two, board, kind,
            free: type.startsWith('free'), sum: type === 'numgame' || type === 'blackjack',
            rl: type === 'sort' && C.rankPick === 'rl', bet: type === 'sort' && !!C.rankPick && C.rankPick !== 'hb', list: type === 'sort' && (!C.rankPick || C.rankPick === 'hb'), // list … 正解を順の一覧で出す
            labels: !all.some(q => q.panels) || all.some(q => (q.panels || []).some(p => p && (p.label || p.fimg))), // 表に文字のあるパネル
            pick: type.startsWith('choice') && !ox && !card && !two, // 択一（流れる4択も）
            few: all.some(q => Array.isArray(q.c) && q.c.length <= 4), // カードが4枚まで（4色は4枚の札の色）
            photo: all.some(q => q.image), allPhoto: all.length > 0 && all.every(q => q.image),
            text: !all.length || all.some(q => String(q.q || '').trim()) || !all.some(q => q.image), // 写真だけのセットではない
            itemImg: all.some(q => A.HasItemImg(q)), allItemImg: all.length > 0 && all.every(q => A.HasItemImg(q)),
            tv: !!d.stage && d.stage !== 'plain',
            wall: conf.mode === 'normal' && kind === 'text' && !conf.readAloud && !late, // 一斉の文字の答えは、解答のカードの並びに正解を重ねる（出し方は1つ）
            judge: A.Reveal.hasJudge(conf) && type !== 'numgame' && type !== 'blackjack', // カウントアップは、引いた数で決まる（〇✕を付けない）
        };
    },
    KEYS: (() => {
        const wasOff = new WeakSet(); // 色の切り替えは、オンにしても開いている間は残す（押し間違えても戻せる）
        const ask = (c) => !c.board && !c.sum && !c.two; // 問題文を1つの枠に出す形
        const askText = (c) => ask(c) && c.text;
        const items = (c) => !c.ox && !c.two;
        return {
            // 問題文
            qFontSize: askText, align: askText, qWritingMode: askText, layout: ask,
            qVAlign: (c) => askText(c) && (c.side || (c.free && !c.allPhoto)), // 枠が文字より高い時だけ
            qSkin: ask, qNumBadge: (c) => ask(c) && App.ChoiceSkin.numOn({}, c.type, c.conf),
            qImgLayout: (c) => c.photo && askText(c),
            playerImages: (c) => c.photo || c.itemImg,
            // 選択肢
            cFontSize: items, cPrefixType: (c) => items(c) && !(c.pick && c.conf.slideshow), // 流れる問題は記号を見せない（host_core.js NoChoiceTag）
            cAlign: (c) => items(c) && !c.allItemImg && !c.card, // 画像の下の字・カードの番号の下の字は、いつも真ん中
            cPrefixColor: (c) => items(c) && !c.d.stage,
            numColor: (c) => App.DesignKeys.numUse(c, c.d, c.conf), // 記号の札の色
            tagColor: (c) => !!c.d.stage, // 「第1問」と番組名の札
            cSkin: (c) => c.pick || c.card, cPalette: (c) => (c.pick && App.DesignKeys.paints(c.d, c.conf)) || (c.card && c.few), arrange: (c) => c.pick,
            cImgMode: (c) => c.itemImg,
            tfxC: (c) => c.kind !== 'text' && !c.sum && !c.two && !c.rl,
            pbBorder: (c) => !c.tv, pbText: (c) => c.labels,
            // 枠・背景・色
            stageFrame: ask,
            // 正解発表
            revealBorderColor: (c) => !c.tv,
            judgeCue: (c) => c.judge && !c.board, // 盤は、盤の上で結果が分かる
            revealStyle: (c) => c.kind === 'text' && !c.wall,
            revealSort: (c) => c.kind === 'sort' && !c.rl,
            revealPause: (c) => ['text', 'choice', 'sort'].includes(c.kind) && !c.wall && !c.rl,
            rvCount: (c) => ['text', 'choice', 'sort'].includes(c.kind) && !c.bet && !c.card && !c.conf.nearPin,
            winnerShow: (c) => !c.board && !c.sum, // カウントアップは、正解・得点の画面が無い（scenes.js order）
            rvDist: (c) => c.pick || c.ox,
            // 前のセットに付いている時だけ出す物（2027-01-01 持ち主「ここの部分いらないな」）。新しいセットでは付けられない
            logoImage: (c) => !!c.d.logoImage, cornerText: (c) => !!c.d.cornerText,
            playerTheme: (c) => { if (c.d.playerTheme === 'off') wasOff.add(c.d); return wasOff.has(c.d); },
            // 演出
            fxIn: (c) => !c.board && !c.sum && c.conf.mode !== 'buzz' && !(c.conf.slideshow && c.type.startsWith('choice')), // 早押し・流れる問題は、すぐその場に出す
            fxReveal: (c) => c.pick,
            fxWrong: (c) => c.judge && !c.board && App.Reveal.get('judgeCue', c.conf, c.d, null) !== 'sound',
        };
    })(),
    // その設定を出すか（c は here() の答え）
    on: function (key, c) { const f = this.KEYS[key]; c = c || this.here(); if (c.put && !this.PUT(c).includes(key)) return !f && !this.AUTO.includes(key); return !f || (c.deck ? this.DECK.includes(key) && (key !== 'numColor' || f(c)) : !!f(c)); },
    // 「配置 › 自由」で組んだ画面が使う物。ここに無い物（字の大きさ・揃え・並べ方など）は、置いた物ごとに決めるので出さない
    PUT: function (c) {
        return ['qSkin', 'cSkin', 'cPalette', 'numColor', 'tagColor', 'cPrefixType', 'cImgMode', 'playerImages', 'revealBorderColor', 'judgeCue', 'fxWrong', 'rvCount', 'rvDist', 'winnerShow', 'logoImage', 'cornerText', 'playerTheme', 'revealPause',
            'revealSort', ...(c.late || c.kind !== 'text' ? [] : ['revealStyle', 'revealFontSize'])];
    },
    AUTO: ['qTitleFontSize', 'qTitleAlign', 'qTitleBgColor', 'qTitleColor', 'qTitleBorderColor', 'tfxQ', 'revealFontSize'], // KEYS に条件の無い物のうち、自由では効かない物
    DECK: ['qSkin', 'cSkin', 'cPalette', 'numColor', 'tagColor', 'cPrefixType'], // フリー（deck.js）が使う物

    // 4色の択一か（記号は決まった4色）
    four: function (pick, d, conf) { return !!pick && d.cPalette === 'four' && this.paints(d, conf); },
    // 選択肢の4色が画面に出るか — 流れる問題は記号を見せないので、色の付いたボタンの形にした時だけ（前は欄だけが出ていて、動かしても変わらなかった 2027-01-02）
    paints: (d, conf) => !(conf && conf.slideshow) || !!(d.cSkin && d.cSkin !== 'tv'),
    // 「記号の色」を使うか: 記号を出さない形（パネルの盤・流れる2択・〇✕）と、記号がいつも4色の形（4色の択一・4色のフリー）では、欄に出さず、描く時も使わない
    //   欄（KEYS.numColor・on）も、描く側（worn）も、ここだけを見る。c … 形（here() か、問題から作った shapeOf）
    numUse: function (c, d, conf) { return c.deck ? d.cPalette !== 'four' : !c.ox && !c.two && !c.board && !!d.stage && !this.four(c.pick, d, conf); },
    shapeOf: (q) => ({ deck: !!q.dk, ox: !!q.ox, two: !!q.sides, board: !!q.panel, pick: q.type === 'choice' && !q.ox && !q.sides && !App.isDobonQ(q) }),
    // モニターに着せるデザイン。前に選んだ色は消さずに残るので、使わない形ではここで外す（1色に戻すと、また効く 2027-01-02 持ち主）。qs … セットの問題
    worn: function (d, qs, conf) {
        if (!d || !d.numColor || !(qs || []).some(Boolean) || qs.some(q => q && this.numUse(this.shapeOf(q), d, conf))) return d;
        return { ...App.Themes.fresh(d), numColor: '' };
    },

    // シートの上の見本の場面: 「正解発表」は正解の画面（無い形式は盤・問題のまま）
    scene: function () {
        const M = window.App.MonitorStage, src = window.App.Design._activeDesignTab === 'reveal' && M.sourceNow();
        return src && M.scenes(src, src.at).some(x => x.k === 'answer') ? 'answer' : 'board';
    },
};
