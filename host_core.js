/* =========================================================
 * host_core.js (v83: Force Session Persistence)
 * =======================================================*/

window.App = window.App || {};

// ★ 修正: セッションからIDを強力に復元 (空白をトリム)
const savedShowId = (sessionStorage.getItem('qs_show_id') || "").trim();

window.App.State = {
    currentShowId: savedShowId || null,
    currentRoomId: null,
    isHost: false
};

window.App.Data = {
    createdQuestions: [],
    periodPlaylist: [],
    studioQuestions: [],
    currentConfig: {}
};

// 背景画像・サウンドの重複排除 — デザインはセット共通なのに
// Creator.save() が全問題に同じ design をコピーするため、画像や音声
// （data: URI）が問題数分複製されて巨大になっていた。画像（1枚100KB超）
// で「クイズ王は俺だ」75問が約9MBになり開始・配信が止まり、シンキング
// BGM（約7MB）を選ぶと数百MBになって保存自体が失敗していた。
// 保存時/ルーム送信時はこれらを images 配列に1回だけ持ち、各問題には
// '@img:N' の参照だけを残す。読む側は unpack() で元に戻す。
// （フィールド名は画像だけだった頃のまま images — 保存済みデータ互換）
// 問題が完成しているか — 作りかけ（正解が未入力など）でもリストに追加・
// 保存はできるが、未完成の問題があるセットは出題できない。足りない
// ものを配列で返す（空配列なら完成）。問題作成のリストの赤表示と、出題者
// 画面の読み込み時のチェックで共通に使う。
window.App.QuizCheck = {
    // 早押しの「4択」で、外れを1つも書いていない（文字で選ぶ時の長い正解も4択になる）
    _noFour: function (q) { const LP = window.App.LetterPick; return !!LP && LP.key((window.App.Data && window.App.Data.currentConfig) || {}, q) === 'four' && !LP.fours(q).length; },
    missing: function (q) {
        const miss = [];
        if (!q) return ['問題'];
        if (q.dk) return window.App.Deck.missing(q); // フリーの画面は、問題文が無くてもよい
        if (!String(q.q || '').trim() && !q.image) miss.push('問題文'); // 画像だけの問題もよい（2026-12-18）
        const t = q.type || '';
        const arr = (v) => Array.isArray(v) ? v : (v === undefined || v === null || v === '' ? [] : (typeof v === 'object' ? Object.values(v) : [v]));
        const c = arr(q.c);
        const correct = arr(q.correct);
        if (q.panel && (t === 'choice' || t.startsWith('multi'))) {
            // パネル指名モード — パネルの文字と答えがそろっていること
            // 盤面（パネル）の、問題文も答えも空の欄は使わないパネル — 未完成に数えない
            const panels = arr(q.panels).filter(p => !(p && p.blank)).filter(p => !(q.panelStyle === 'board' && p && !String(p.pq || '').trim() && !String(p.answer || '').trim()));
            if (panels.length < 1) miss.push('パネル');
            if (panels.some(p => p && !String(p.answer || '').trim())) miss.push('答え（未入力のパネルあり）');
        } else if (q.sides) {
            // 流れる2択 — 2つのグループの名前と、どちらかに分けた言葉
            if (arr(q.sides).filter(s => String(s || '').trim()).length < 2) miss.push('グループの名前');
            if (c.length < 1) miss.push('言葉');
            else if (!/^[01]+$/.test(q.correct || '') || q.correct.length !== c.length) miss.push('左右の振り分け');
        } else if (t === 'choice') {
            if (c.length < 2) miss.push('選択肢（2つ以上）');
            if (correct.length === 0) miss.push(q.multi ? 'ドボンのカード' : '正解');
        } else if (t === 'sort' && q.rp === 'rl') {
            // 予想のルーレット — 盤の言葉と当たりのマス（roulette.js）
            miss.push(...window.App.Roulette.missing((window.App.Data && window.App.Data.currentConfig) || {}, q));
        } else if (t === 'sort') {
            if (c.length < 2) miss.push('項目（2つ以上）');
            if (q.rp) { // 順位予想: 当たり（上位）を1つ以上、候補より少なく
                // 当たりを本番で司会者が入れる時（ルール › 答え方）は、当たりは空でよい（ヒット＆ブローは除く）
                const byHost = q.rp !== 'hb' && ((window.App.Data && window.App.Data.currentConfig) || {}).rpBy === 'host';
                if (typeof q.correct !== 'string' || !q.correct.length) { if (!byHost) miss.push('当たりの順位'); }
                else if (q.correct.length >= c.length && !(window.App.RankPick && window.App.RankPick.isKeiba(q))) miss.push('当たりより多い候補'); // 競馬は最後の着まで入れてよい
                else if (q.rp !== 'hb' && window.App.RankPick && q.correct.length < window.App.RankPick.betNeed(q)) miss.push(`当たり（上位${window.App.RankPick.betNeed(q)}位まで）`);
            } else if (typeof q.correct !== 'string' || q.correct.length !== c.length) miss.push('並び順');
        } else if (t.startsWith('free')) {
            // 口頭でも手書きでも、正解が入っていなければ未完成
            if (correct.length === 0) miss.push('正解');
            else if (this._noFour(q)) miss.push('外れ');
        } else if (t.startsWith('assoc')) {
            if (c.length < 1) miss.push('ヒント');
            if (correct.length === 0) miss.push('正解');
            else if (this._noFour(q)) miss.push('外れ');
        } else if (t.startsWith('multi') || t.startsWith('ranking')) {
            if (c.length < 1) miss.push('正解');
        } else if (t === 'letter_select') {
            if (arr(q.steps).length === 0) miss.push('文字');
        } else if (t === 'numgame') {
            const items = arr(q.items).filter(it => it && String(it.name || '').trim());
            if (items.length < 2) miss.push('項目（2つ以上）');
            if (items.some(it => it.value === '' || it.value === null || it.value === undefined || isNaN(Number(it.value)))) miss.push('数（未入力の項目あり）');
            if (!(Number(q.target) > 0)) miss.push('目標の数');
        } else if (t === 'blackjack') {
            if (c.length < 2) miss.push('カード（2枚以上）');
        }
        return miss;
    },
    // セット（問題の配列）の未完成の問題 → [{ no: 1始まり, missing: [...] }]
    incompleteIn: function (questions) {
        const list = Array.isArray(questions) ? questions : Object.values(questions || {});
        return list.map((q, i) => ({ no: i + 1, missing: this.missing(q) })).filter(x => x.missing.length > 0);
    },
    describe: function (items) {
        return items.slice(0, 5).map(x => `Q${x.no}: ${x.missing.join('・')}`).join('\n') + (items.length > 5 ? `\n…ほか${items.length - 5}問` : '');
    }
};

// 選択肢の記号（A B C / a b c / 1 2 3）— 問題作成のデザイン
// 「記号」の種類（design.cPrefixType）。作成画面・モニター・解答者・
// 出題者画面のどこでも同じ記号になるよう、ここで作る。
// 問題ごとの記号の種類。カード（ダウト）は枚数が26を超えるので、いつも数字（1 2 3）
window.App.PrefixOf = function (q) {
    if (q && (q.multi || q.mode === 'dobon' || q.mode === 'multi')) return 'number';
    if (q && q.type === 'choice' && (window.App.Data.currentConfig || {}).slideshow) return ''; // 流れる問題は記号の種類を選べない（design_keys.js）。前に選んだ値が残っていても、司会者の一覧は A B C
    return ((q && q.design) || {}).cPrefixType;
};
// 作る画面での記号の種類（いまの形式とデザインから）
window.App.CreatorPrefix = function () {
    const C = window.App.Creator;
    if (C && ((C.choiceSubtype === 'multi' && String(C.currentType || '').startsWith('choice')) || C.twoOn())) return 'number'; // 流れる2択の言葉も数字
    if (C && (window.App.Data.currentConfig || {}).slideshow && String(C.currentType || '').startsWith('choice')) return '';
    return (window.App.Data.currentDesign || {}).cPrefixType;
};
// 選択肢の記号 — 〇✕の問題は記号（A/B）ではなく〇・✕そのもの（2026-12-19 持ち主の通し試し）
// 択一の選択肢の列の数 — モニターと解答者の画面で同じ並びにする（2026-12-19 持ち主: スマホも横に並べる）
//   見た目の配置（縦×横）を決めていればその列、画像があれば4つまでは1行（5〜6は3列、それ以上4列）、
//   画像なしで5つ以上は2列、それ以外は1列。〇✕・ダウトは呼ぶ側で別に扱う（viewer.js・item_image.js と同じ決まり）
window.App.ChoiceCols = function (q, opts) {
    if (!q || !Array.isArray(q.c)) return 1;
    const d = q.design || {};
    const rows = parseInt(d.gridRows) || 0, cols = parseInt(d.gridCols) || 0;
    if (rows > 0 && cols > 0) return cols;
    const n = q.c.length;
    const hasImg = !(opts && opts.noImg) && Array.isArray(q.cImg) && q.cImg.some(Boolean);
    if (hasImg) return n <= 4 ? n : n <= 6 ? 3 : 4;
    const pos = window.App.Design && window.App.Design.normalizeLayout ? window.App.Design.normalizeLayout(d.layout) : 'top';
    if (q.type === 'choice' && !q.ox && n > 4 && pos !== 'left' && pos !== 'right') return 2;
    return 1;
};
// モニターで選択肢・項目が並ぶ列の数（択一・並べ替え・予想）。モニター（viewer.js）と、作る画面の「縦×横」の数字（item_grid.js）が同じこれを見る
//   縦×横を決めていればその列。決めていない時: 選択肢が5つ以上は2列、予想の候補が7つ以上は2列・13以上は3列、
//   写真のある問題は2列（写真に高さを回す 2026-12-30 持ち主）、選択肢に画像があれば ChoiceCols、ほかは1列
//   カードのドボンは、解答者の画面と同じ4列（2027-01-02 持ち主「ほかも全部はい」。前は2列の細い行だった）。21枚からは、5段に収まる列
window.App.StageCols = function (q, opts) {
    if (!q || !Array.isArray(q.c)) return 1;
    const d = q.design || {}, n = q.c.length, t = q.type;
    if (t === 'choice' && q.ox) return 2;
    if ((parseInt(d.gridRows) || 0) > 0 && (parseInt(d.gridCols) || 0) > 0) return parseInt(d.gridCols);
    const pos = window.App.Design && window.App.Design.normalizeLayout ? window.App.Design.normalizeLayout(q.layout) : 'top';
    const side = pos === 'left' || pos === 'right';
    if (window.App.isDobonQ(q)) return Math.max(1, Math.min(n, Math.max(4, Math.ceil(n / 5))));
    if (t === 'choice' && !side && n > 4) return 2;
    // 番組のセットのテーマには、4択を2×2に並べる物がある（theme_presets.js tv.cols）
    const two = window.App.Themes ? window.App.Themes.cols(d, q) : 0;
    if (t === 'choice' && !side && n === 4 && two && (d.cSkin || 'tv') === 'tv') return two;
    if (t === 'sort' && q.rp && q.rp !== 'hb' && !side && n > 6) return n > 12 ? 3 : 2;
    if (q.image && !side && n > 1 && (t === 'choice' || (t === 'sort' && !q.rp))) return 2;
    if (!(opts && opts.noImg) && window.App.HasItemImg(q)) return side ? (n <= 2 ? 1 : 2) : window.App.ChoiceCols(q); // 左右に置いた時は横幅が半分なので2列まで
    return 1;
};
// モニターの問題の枠の大きさ（いつも自動 — つまみは 2027-01-01 にやめた）。モニター（viewer.js）と作る画面（host_creator.js）が同じこれを見る
//   h … 枠の高さの最低（一問一答は画面の真ん中に大きく。選択肢のある形は中身の高さ）、w … 左右に置いた時の横幅（％）、v … 上下の揃えを決めていない時
window.App.StageQ = function (type, side) {
    const free = String(type || '').startsWith('free');
    return { h: free ? '60vh' : '', w: free ? 60 : 40, v: free || side ? 'middle' : '' };
};
// 選択肢に画像があるか（ある時は、画面の残りいっぱいに並べて画像を大きく）
window.App.HasItemImg = function (q) { return !!q && Array.isArray(q.cImg) && q.cImg.some(Boolean); };
// カウントアップの札の列の数（縦×横を決めていない時）— viewer.js と作る画面の「項目の配置」が同じこれを見る
window.App.NgCols = function (n) { return n > 60 ? 8 : n > 30 ? 6 : n > 12 ? 5 : 4; };
// 行の数 — 配置（縦×横）を決めていればその行、自動なら選択肢の数と列の数から
window.App.ChoiceRows = function (q, opts) {
    if (!q || !Array.isArray(q.c)) return 1;
    const d = q.design || {};
    const rows = parseInt(d.gridRows) || 0, cols = parseInt(d.gridCols) || 0;
    if (rows > 0 && cols > 0) return Math.max(rows, Math.ceil(q.c.length / cols));
    return Math.ceil(q.c.length / window.App.ChoiceCols(q, opts));
};
window.App.ChoiceTag = function (q, i) {
    if (q && q.ox) return String(((q.c || [])[i]) ?? '');
    return window.App.ChoiceLabel(i, window.App.PrefixOf(q));
};
// カードのドボンの問題か
window.App.isDobonQ = function (q) { return !!(q && q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi)); };
// 選択肢の名前（正解・一覧・お知らせに出す字）。ドボンの何も書いていないカードは番号が名前（2027-01-01 持ち主「番号だけで出す」）
window.App.ChoiceName = function (q, i) {
    const t = String(((q && q.c) || [])[i] ?? '');
    return t.trim() || !window.App.isDobonQ(q) ? t : window.App.ChoiceLabel(i, 'number');
};
// 番号だけの札か — 字も絵も無いドボンのカード。モニターと解答者は、番号をカードの字の所に大きく出す
window.App.isNoCard = function (q, i, noImg) {
    return window.App.isDobonQ(q) && !String((q.c || [])[i] ?? '').trim() && !(!noImg && Array.isArray(q.cImg) && q.cImg[i]);
};
// 記号（A/B）を見せない択一 — 〇✕と、スライドショーの流れる4択（記号は一度も見せないので、発表も選択肢の文字だけ — テスター69）
window.App.NoChoiceTag = function (q, conf) {
    return !!(q && (q.ox || (conf && conf.slideshow && q.type === 'choice')));
};
window.App.ChoiceLabel = function (i, type) {
    const n = i + 1;
    if (type === 'lower') return String.fromCharCode(97 + i);
    if (type === 'number') return String(n);
    return String.fromCharCode(65 + i); // 大文字（以前のローマ数字の設定もここ）
};

// 言葉の途中で折らない（2027-01-02 持ち主「なおして」。競馬の「ぶ／どう」、フリーの「一番大／きい」）。入れる所に class="ph"（style_common.css）、字は App.Phrase.put で入れる
//   言葉の間にだけ折ってよい印（wbr）を入れる。ブラウザの word-break: auto-phrase は、無いブラウザ（iPhone・iPad）があり、「ぶどう」を「ぶ／どう」と分けることもあるので使わない
window.App.Phrase = {
    // 折ってよい所で分けた言葉。助詞・句読点・単位は前の言葉に、「 や × は後ろの言葉に付ける
    cut: function (t) {
        let l = [];
        try { l = [...new Intl.Segmenter('ja', { granularity: 'word' }).segment(t)].map(x => x.segment); } catch (e) { return [t]; }
        const open = /[「『（【〈《(\[“‘×¥￥$+＋−#＃第約]$/;
        return l.reduce((o, w) => {
            const p = o[o.length - 1];
            const join = p !== undefined && (/^[ぁ-んー]$/.test(w) || open.test(p) || (/[\p{N}]$/u.test(p) && !/^\s/.test(w)) || (!/[\p{L}\p{N}]/u.test(w) && !open.test(w)));
            if (join) o[o.length - 1] += w; else o.push(w);
            return o;
        }, []);
    },
    put: function (el, text) {
        el.textContent = '';
        this.cut(String(text ?? '')).forEach((w, i) => { if (i) el.append(document.createElement('wbr')); el.append(w); });
    },
    html: function (text) { const el = document.createElement('span'); this.put(el, text); return el.innerHTML; },
};

// 並べ替え・予想の項目の記号（画面に出す字）— 競馬は馬番の 1・2・3…、並べ替えとヒット＆ブローは A・B・C…（2027-01-01 持ち主「競馬のコーナーは選択肢をアルファベットではなくて、数字に」）
//   どの画面もここから出す。答え・正解・セットに入る値（'CAJ'）は全部の形式で A・B・C… のままで、出す時にここで替える — 前のセット・途中の部屋・判定は変わらない
//   q … 問題。書いている途中は { rp: App.Creator.rankPick }。残っていたら dev/tests/keiba_marks.js が落ちる
window.App.isRace = function (q) {
    return !!(q && q.rp && window.App.RankPick && window.App.RankPick.modeOf(q) === 'bet');
};
window.App.SortMark = function (q, i) {
    return window.App.isRace(q) ? String(i + 1) : String.fromCharCode(65 + i);
};
// 着順の数字の後ろに付く字。競馬は馬番も数字なので、番号だけの着順と並ぶと見分けられない
window.App.RankUnit = function (q) { return window.App.isRace(q) ? '位' : ''; };

window.App.SetImages = {
    PREFIX: '@img:',
    KEYS: ['bgImage', 'logoImage', 'bgmThinking', 'seQNum', 'seResult', 'seButton', 'seCorrect', 'seWrong', 'seBuzz', 'seFlip', 'seTick', 'seTimeUp', 'seDrumroll', 'seFanfare'],

    pack: function (questions) {
        const images = [];
        const indexOf = {};
        const list = Array.isArray(questions) ? questions : Object.values(questions || {});
        const packed = list.map(q => {
            if (!q || !q.design) return q;
            let design = null;
            this.KEYS.forEach(k => {
                const v = q.design[k];
                if (typeof v !== 'string' || !v.startsWith('data:')) return;
                if (indexOf[v] === undefined) {
                    indexOf[v] = images.length;
                    images.push(v);
                }
                design = design || { ...q.design };
                design[k] = this.PREFIX + indexOf[v];
            });
            return design ? { ...q, design } : q;
        });
        return { questions: packed, images: images };
    },

    // '@img:N' なら N を返す（参照でなければ -1）
    refIndex: function (v) {
        if (typeof v !== 'string' || !v.startsWith(this.PREFIX)) return -1;
        return parseInt(v.slice(this.PREFIX.length), 10);
    },

    unpack: function (questions, images) {
        const list = Array.isArray(questions) ? questions : Object.values(questions || {});
        if (!images) return list;
        const imgs = images; // 番号に抜けがある時は、番号つきの物（オブジェクト）で届く。どちらも番号で引ける
        return list.map(q => {
            if (!q || !q.design) return q;
            let design = null;
            this.KEYS.forEach(k => {
                const idx = this.refIndex(q.design[k]);
                if (idx < 0) return;
                design = design || { ...q.design };
                design[k] = imgs[idx] || '';
            });
            return design ? { ...q, design } : q;
        });
    },

    // 前に保存した画像は、前と同じ番号のままにする（prev … 保存先の今の images）。問題を並べ替えただけで番号がずれ、
    //   写真を全部送り直さないように。新しい画像は、前の番号の後ろに足す（足した画像を先に送っても、前の問題の絵は変わらない）
    keep: function (packed, prev) {
        const old = Object.entries(prev || {}).filter(([, v]) => v);
        if (!old.length || !packed.images.length) return packed;
        const at = new Map(old.map(([i, v]) => [v, Number(i)]));
        let next = Math.max(...old.map(([i]) => Number(i))) + 1;
        const to = packed.images.map(v => (at.has(v) ? at.get(v) : next++));
        if (to.every((n, i) => n === i) || (next > packed.images.length * 3 + 20)) return packed; // 抜けた番号が増えすぎたら、詰め直す
        const walk = (v) => {
            const i = this.refIndex(v);
            if (i >= 0) return this.PREFIX + to[i];
            if (Array.isArray(v)) return v.map(walk);
            if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
            return v;
        };
        return { questions: packed.questions.map(walk), images: Object.fromEntries(packed.images.map((v, i) => [to[i], v])) };
    },

    // 1回で送れる大きさには限りがある（Firebase は16MB）。大きい時は、画像を先に少しずつ送り、最後に残りを送る
    //   途中で切れても、問題は前のまま（画像だけが余る）
    PART: 4 * 1024 * 1024,
    sendParts: async function (ref, updates) {
        const flat = { ...updates }, pics = [];
        if (flat.images && typeof flat.images === 'object') { Object.entries(flat.images).forEach(([i, v]) => { if (v) flat[`images/${i}`] = v; }); delete flat.images; }
        if (Object.entries(flat).reduce((n, [k, v]) => n + (/^images\//.test(k) && v ? v.length : 0), 0) <= this.PART) return ref.update(updates);
        Object.keys(flat).forEach(k => { if (/^images\//.test(k) && flat[k]) { pics.push([k, flat[k]]); delete flat[k]; } });
        for (let part = {}, size = 0; pics.length || size;) {
            if (pics.length && (!size || size + pics[0][1].length <= this.PART)) { const [k, v] = pics.shift(); part[k] = v; size += v.length; continue; }
            await ref.update(part); part = {}; size = 0;
        }
        return ref.update(flat);
    },
};

window.App.Ui = {
    views: {},

    showView: function (targetId) {
        if (Object.keys(this.views).length === 0) this.cacheViews();
        // 後から作った画面（司会者なしの待合室など）も全部しまう — 登録した画面だけだと、メニューの上に残った
        document.querySelectorAll('.view').forEach(el => el.classList.add('hidden'));
        const target = typeof targetId === 'string' ? document.getElementById(targetId) : targetId;
        // 軽いページ（?room= ・?vcode=。index.html の qcHost）は作る・出す側のファイルを持たないので、
        // 解答者・モニター以外の画面へは、全部を読むページに開き直して移る
        if (window.QC_LITE && target && !['respondent-view', 'player-game-view', 'viewer-login-view', 'viewer-main-view'].includes(target.id)) {
            location.href = location.origin + location.pathname;
            return;
        }
        if (target) {
            target.classList.remove('hidden');
            this.toTop(target);
            if (target.id === 'host-login-view') document.documentElement.classList.remove('qc-direct'); // 戻ってきた時は見せる
            this.setTabTitle(target.id);
        }
    },

    // 見出しの下の動く所（.view-body）。見出しを固定した画面（.view-fixed。style_common.css）は、ページではなくここが動く
    //   スマホの作る画面には、形式で違う一覧2つと書く画面の3つがあるので、今出ている物
    bodyOf: function (view) {
        if (!view || !view.matches('.view-fixed, .view-col')) return null;
        const all = [...view.querySelectorAll(':scope > .view-body, :scope > .view-col > .view-body')];
        return all.find(b => b.getClientRects().length) || all[0] || null;
    },
    // 今どこまで動かしてあるか・そこへ動かす。固定でない画面（PCの作る画面など）はページ
    scrollOf: function (view) { const b = this.bodyOf(view); return b ? b.scrollTop : window.scrollY; },
    scrollTo: function (view, y) { const b = this.bodyOf(view); if (b) b.scrollTop = y; else window.scrollTo(0, y); },
    // 画面の一番上へ
    toTop: function (view) {
        window.scrollTo(0, 0);
        const body = this.bodyOf(view);
        if (!body) return;
        body.scrollTop = 0;
        // PCのキー（スペース・矢印・PageDown）でそのまま動かせるように
        if (window.App.Device && window.App.Device.isPC()) { body.tabIndex = -1; body.focus({ preventScroll: true }); }
    },

    // タブの名前を画面ごとに（出題用とモニター用のタブが同じ名前で見分けられなかった）
    TAB_TITLES: {
        'host-control-view': '司会者', 'viewer-main-view': 'モニター', 'player-game-view': '解答者', 'respondent-view': '参加',
        'creator-view': '問題を作る', 'host-main-menu-view': 'メニュー', 'host-dashboard-view': 'メニュー',
    },
    setTabTitle: function (viewId) {
        const base = (window.QC_IS_DEV ? '【テスト版】' : '') + 'QuizCraft';
        const name = this.TAB_TITLES[viewId];
        const room = viewId === 'host-control-view' ? (window.App.State && window.App.State.currentRoomId)
            : viewId === 'viewer-main-view' ? (window.App.Viewer && window.App.Viewer.roomId) : null;
        document.title = name ? `${name}${room ? ` ${room}` : ''} ｜ ${base}` : base;
    },

    cacheViews: function () {
        this.views = {
            main: document.getElementById('main-view'),
            hostLogin: document.getElementById('host-login-view'),
            dashboard: document.getElementById('host-main-menu-view') || document.getElementById('host-dashboard-view'),
            creator: document.getElementById('creator-view'),
            selectType: document.getElementById('select-type-view'),
            progConfig: document.getElementById('prog-config-view'),
            hostControl: document.getElementById('host-control-view'),
            ranking: document.getElementById('ranking-view'),
            respondent: document.getElementById('respondent-view'),
            playerGame: document.getElementById('player-game-view'),
            viewerLogin: document.getElementById('viewer-login-view'),
            viewerMain: document.getElementById('viewer-main-view'),
            savedItems: document.getElementById('saved-items-view'),
            publicSets: document.getElementById('public-sets-view'), // 前は入っておらず、一度開くとほかの画面の上に残っていた
            soundLibrary: document.getElementById('sound-library-view')
        };
    },

    applyTexts: function () {
        if (typeof APP_TEXT === 'undefined') return;
        document.querySelectorAll('[data-text]').forEach(el => {
            const keys = el.getAttribute('data-text').split('.');
            let val = APP_TEXT;
            keys.forEach(k => { if (val) val = val[k]; });
            if (val) el.textContent = val;
        });
    },

    showToast: function (msg) {
        const container = document.getElementById('toast-container');
        if (!container) return;
        // お知らせは1つずつ — 前のものに重ねて縦に並べない（「保存しています…」と「保存しました」が2つ並んで上の操作を隠していた）
        container.querySelectorAll('.toast-msg').forEach(el => el.remove());
        const div = document.createElement('div');
        div.className = 'toast-msg';
        div.textContent = msg;
        container.appendChild(div);
        this.seatToast(container);
        setTimeout(() => div.remove(), 3000);
    },
    // 下に出すお知らせ（スマホの作る画面）は、下に留めた帯と「…」のすぐ上に。帯の高さは形式と画面で違う（1段・2段、帯なし）ので、決めた数でなく今の場所を測る
    //   （前は下から96px と決めていて、「問題作成」「保存」に重なった 2027-01-01 持ち主）。試験 toast_seat
    //   下に留める部品を足したら、ここに足す（お知らせと「元に戻す」の帯が、両方ともよける）
    TOAST_FEET: '.cs-newbar, .cm-bottom-bar, .cs-ebar, .cs-dialbtn, .cs-undo, #sv-bar, #host-control-view .studio-bottom-bar',
    // 今の画面の下に留めた物の高さ（無ければ 0）
    footHeight: function () {
        const tops = [...document.querySelectorAll(this.TOAST_FEET)].filter(e => !e.closest('.cs-ghost-list, .qc-peek')).map(e => e.getBoundingClientRect())
            .filter(r => r.width && r.height && r.bottom > window.innerHeight / 2 && r.top < window.innerHeight).map(r => r.top);
        return tops.length ? Math.round(window.innerHeight - Math.min(...tops)) : 0;
    },
    seatToast: function (container) {
        const h = this.footHeight();
        container.style.setProperty('--toast-foot', h ? `${h + 2}px` : 'env(safe-area-inset-bottom, 0px)');
    },
    // 何秒か出たままの帯（セットを消した後の「元に戻す」）— 出ている間に画面が替わっても、いつも今の画面の下の帯の12px上（2027-01-02 持ち主「ほかも全部はい」。
    //   前は画面ごとに高さを決めた数で書いていて、問題の一覧に移ると下のボタンに重なった）。出ている間だけ測り、隠れたら止まる。試験 undo_seat
    followFoot: function (bar) {
        cancelAnimationFrame(bar._seat);
        let was = -1;
        const seat = () => {
            if (!bar.isConnected || bar.classList.contains('hidden')) return;
            const h = this.footHeight();
            if (h !== was) { was = h; bar.style.setProperty('--undo-foot', h ? `${h}px` : 'env(safe-area-inset-bottom, 0px)'); }
            bar._seat = requestAnimationFrame(seat);
        };
        seat();
    }
};

window.App.init = function () {
    this.Ui.cacheViews();
    this.Ui.applyTexts();
    if (window.QC_IS_DEV) window.App.devEntrance();
    this.bindEvents();

    const urlParams = new URLSearchParams(window.location.search);
    const vcode = urlParams.get('vcode');
    const testHost = urlParams.get('testHost');
    const testProg = urlParams.get('testProg');

    // 会場のPCのモニター: 番号を出して、司会のスマホがつなぐのを待つ（monitor_pair.js）
    if (urlParams.has('monitor') && window.App.MonitorPair) {
        window.App.MonitorPair.wait();
        return;
    }

    if (vcode) {
        // 解答者のスマホの上に入れるモニター（player.js syncPlayerMonitor）— 音は解答者の画面が鳴らすので、こちらは鳴らさない
        if (urlParams.has('embed')) {
            window.__embedMonitor = true;
            try { HTMLMediaElement.prototype.play = function () { return Promise.resolve(); }; } catch (e) { /* noop */ }
            try { window.AudioContext = undefined; window.webkitAudioContext = undefined; } catch (e) { /* noop */ }
            document.documentElement.classList.add('embed-monitor');
        }
        // モニターの画面は、後ろの画面ごとスクロールしないように（スクロールバーの幅だけ16:9の枠が広がり、
        //   司会の小窓で右と下が切れていた — 並べ替えの5つ目の選択肢など 2026-12-26 朝）
        document.documentElement.classList.add('viewer-page');
        this.Ui.showView(this.Ui.views.viewerMain);
        if (window.App.Viewer && window.App.Viewer.connect) {
            window.App.Viewer.connect(vcode);
        }
        // 別のタブ・別の端末で開いたモニターには ‹ と全画面のボタン（司会者の画面の中の縮小表示・解答者のスマホの上は除く）
        if (!urlParams.has('embed') && !urlParams.has('mute') && window.top === window && window.App.MonitorPair) window.App.MonitorPair.tools();
        return;
    }

    // 参加用QR（モニターのタイトル画面）などの ?room=CODE — 司会者用のログイン
    // 画面ではなく、部屋コードが入った参加画面（名前を入れるだけ）を直接出す。
    // テストプレイの解答者（autoName 付き）は player.js が自動で参加させる。
    const roomParam = urlParams.get('room');
    if (roomParam) {
        const code = roomParam.trim().toUpperCase();
        const roomIdInput = document.getElementById('room-id-input');
        if (roomIdInput) roomIdInput.value = code;
        const roomCodeInput = document.getElementById('room-code-input');
        if (roomCodeInput) roomCodeInput.value = code;
        this.Ui.showView(this.Ui.views.respondent);
        if (!urlParams.get('autoName')) {
            setTimeout(() => document.getElementById('player-name-input')?.focus(), 300);
        }
        return;
    }

    // 出題者画面の別タブ（読込画面で「読み込む」を押した時に開く —
    // host_studio.js openHostTab）: 同じルームを引き継いで選んだセットを読み込む
    const hostLoad = urlParams.get('hostLoad');
    if (hostLoad) {
        const sid = urlParams.get('sid');
        if (sid) {
            window.App.State.currentShowId = sid;
            sessionStorage.setItem('qs_show_id', sid);
        }
        this.Ui.showView(this.Ui.views.hostControl);
        if (window.App.Studio && window.App.Studio.startHandoff) {
            window.App.Studio.startHandoff({
                room: hostLoad,
                src: urlParams.get('src') || '',
                bridge: urlParams.get('bridge') !== '0',
                shuffle: urlParams.get('shuffle') === '1',
                solo: urlParams.get('solo') === '1'
            });
        }
        // 再読み込みで同じ引き継ぎがもう一度走らないよう、URL から外しておく
        history.replaceState(null, '', window.location.pathname);
        return;
    }

    if (testHost) {
        const tp = parseInt(urlParams.get('tp') || '2');
        this.Ui.showView(this.Ui.views.hostControl);
        window.App.State.reuseRoomId = testHost;
        window.App.State.reuseQuiet = true; // テストの部屋の始まりは「同じ部屋で始めます」と出さない（初めて立てた部屋なのに出ていた 2026-12-21 朝）
        // Ensure currentShowId is set for cross-browser compatibility (sessionStorage not always inherited in new tabs)
        if (!window.App.State.currentShowId) {
            window.App.State.currentShowId = urlParams.get('sid') || 'TEST';
        }
        // お試し（trial.js）の司会者は見えない所で動くので、テスト用の切り替えバーは出さない
        if (!window.__isTrial) this._showTestNavBar(testHost, tp);
        const ref = window.db.ref(`test_sets/${testHost}`);
        const handler = ref.on('value', snap => {
            if (snap.exists()) {
                ref.off('value', handler);
                if (window.App.Studio && window.App.Studio.quickStart) {
                    window.App.Studio.quickStart(snap.val());
                }
            }
        });
        return;
    }

    if (testProg) {
        const tp = parseInt(urlParams.get('tp') || '2');
        this.Ui.showView(this.Ui.views.hostControl);
        window.App.State.reuseRoomId = testProg;
        window.App.State.reuseQuiet = true; // テストの部屋の始まりは「同じ部屋で始めます」と出さない（初めて立てた部屋なのに出ていた 2026-12-21 朝）
        // Ensure currentShowId is set for cross-browser compatibility
        if (!window.App.State.currentShowId) {
            window.App.State.currentShowId = urlParams.get('sid') || 'TEST';
        }
        this._showTestNavBar(testProg, tp);
        const ref = window.db.ref(`test_programs/${testProg}`);
        const handler = ref.on('value', snap => {
            if (snap.exists()) {
                ref.off('value', handler);
                if (window.App.Studio && window.App.Studio.quickStartProg) {
                    window.App.Studio.quickStartProg(snap.val());
                }
            }
        });
        return;
    }

    // Google でログイン済みならメインメニューへ（ログインした人の番号を番組IDの代わりに使う — auth.js）
    const A = window.App.Auth;
    if (A && A.available()) {
        this.Ui.showView(this.Ui.views.hostLogin);
        // ログイン済みかが分かるまで（ふつう1秒以内）ログイン画面を見せない — 読み込み直すたびに一瞬出ていた
        document.body.classList.add('qc-auth-wait');
        const unwait = () => document.body.classList.remove('qc-auth-wait');
        setTimeout(unwait, 2500);
        A.ready().then(u => {
            unwait();
            if (A.isHostUser(u)) window.App.enterAsUser(u);
            else { sessionStorage.removeItem('qs_show_id'); window.App.State.currentShowId = null; }
        });
        return;
    }
    // ログインの仕組みが無い時（確認用の偽 Firebase など）は、今まで通り
    if (window.App.State.currentShowId) {
        window.App.Dashboard.enter();
    } else {
        this.Ui.showView(this.Ui.views.hostLogin);
    }
};

// テスト版の入口: Google を使わず、共有アカウント1つで出題者に入る（auth.js DEV_HOST）
window.App.devEntrance = function () {
    const sub = document.getElementById('qs-host-label');
    if (sub) sub.textContent = '問題を作る・出題する人';
    const btn = document.getElementById('host-login-submit-btn');
    if (btn) btn.innerHTML = '<span>出題者として入る</span>';
    document.getElementById('qc-import-box')?.remove();
};

// ログインした人の番号（uid）を番組IDとして使い、メインメニューへ
window.App.enterAsUser = function (u) {
    if (!u) return;
    window.App.State.currentShowId = u.uid;
    sessionStorage.setItem('qs_show_id', u.uid);
    window.App.Dashboard.enter();
    // 以前の不具合で、大文字にした番号の場所へ保存されたセットを、本来の場所へ戻す
    if (window.App.Auth && window.App.Auth.rescueUpper) {
        window.App.Auth.rescueUpper().then(n => {
            if (n > 0) { window.App.Ui.showToast(`保存したセット${n}件を元の場所に戻しました`); window.App.Dashboard.enter(); }
        });
    }
};

window.App.bindEvents = function () {
    const U = this.Ui;
    const V = this.Ui.views;

    // ログイン処理 — Google でログイン（auth.js）
    const handleHostLogin = async () => {
        const A = window.App.Auth;
        const msg = document.getElementById('host-login-msg');
        if (msg) msg.textContent = '';
        if (!A || !A.available()) { window.App.Dialog.alert('ログインの準備ができていません。ページを読み込み直してください'); return; }
        try {
            const u = await A.signInHost();
            if (u) window.App.enterAsUser(u);
        } catch (e) {
            const t = A.errorText(e);
            if (t && msg) msg.textContent = t;
        }
    };
    document.getElementById('host-login-submit-btn')?.addEventListener('click', handleHostLogin);

    // 以前の番組IDのセットを引き継ぐ（メインメニュー）
    document.getElementById('qc-import-btn')?.addEventListener('click', async () => {
        const inp = document.getElementById('qc-import-id');
        const id = (inp && inp.value || '').trim().toUpperCase();
        if (!id) { window.App.Ui.showToast('以前の番組IDを入れてください'); return; }
        try {
            const r = await window.App.Auth.importFromShowId(id);
            if (!r.sets && !r.progs) { window.App.Dialog.alert(`番組ID「${id}」に、引き継げるセットが見つかりませんでした`); return; }
            if (inp) inp.value = '';
            window.App.Ui.showToast(`セット${r.sets}件${r.progs ? `・番組${r.progs}件` : ''}を引き継ぎました`);
            window.App.Dashboard.enter();
        } catch (e) {
            window.App.Dialog.alert('引き継げませんでした。通信の状態を確かめて、もう一度お試しください');
        }
    });

    // クイズに参加する処理 (Top Login View)
    const handleJoinQuiz = () => {
        const roomIdInput = document.getElementById('room-id-input');
        const code = roomIdInput ? roomIdInput.value.trim().toUpperCase() : '';
        if (!code) {
            if (typeof playerNotice === "function") playerNotice("部屋コードを入れてください", "error"); else window.App.Ui.showToast("部屋コードを入れてください");
            roomIdInput?.focus();
            return;
        }

        const roomCodeInput = document.getElementById('room-code-input');
        if (roomCodeInput) {
            roomCodeInput.value = code;
        }

        U.showView(V.respondent);

        const nameInput = document.getElementById('player-name-input');
        if (nameInput) {
            if (nameInput.value.trim()) {
                document.getElementById('join-room-btn')?.focus();
            } else {
                nameInput.focus();
            }
        }
    };

    document.getElementById('join-quiz-btn')?.addEventListener('click', handleJoinQuiz);
    document.getElementById('qs-mon-btn')?.addEventListener('click', () => { if (window.App.MonitorPair) window.App.MonitorPair.open(); });
    document.getElementById('room-id-input')?.addEventListener('keyup', (e) => {
        if (e.key === 'Enter') handleJoinQuiz();
    });

    // メインメニューの「問題を作る」 -> 問題形式選択画面へ
    document.getElementById('menu-btn-create')?.addEventListener('click', () => {
        window.App.State.newSetFolder = null; // メニューから作るセットはフォルダに入れない（保存したセットの「問題を作る」は押した後に入れ直す）
        const idEl = document.getElementById('select-type-show-id');
        if (idEl) idEl.textContent = window.App.State.currentShowId || '---';
        U.showView(V.selectType || V.creator);
    });

    // 問題形式選択画面 → 過去に作成した問題（保存済みセット）を編集
    document.getElementById('select-type-edit-past-btn')?.addEventListener('click', () => {
        window.App.Dashboard.openSavedItems();
    });

    // 問題形式選択画面のカード選択
    document.querySelectorAll('#select-type-view .type-select-card').forEach(card => {
        card.addEventListener('click', () => {
            if (card.classList.contains('disabled')) {
                window.App.Ui.showToast("この問題形式は準備中です");
                return;
            }
            const type = card.getAttribute('data-type');
            // パネル・カード・予想・スライドショーは、括りの中の遊び方を直接選んで開く（2026-12-31 持ち主 — 前は最初の1つで開いて、上の切り替えで選んだ）
            const C = window.App.Creator, PB = window.App.PanelBoard, PS = window.App.PlayStyle, RP = window.App.RankPick;
            const direct = C && PB && PS && RP && {
                panel_quiz: () => PB.start(C, 'one'),
                panel_genre: () => PB.start(C, 'board'),
                panel_many: () => PB.start(C, 'many'),
                card_game: () => PS.open('dobon', (preset) => PS.start('dobon', preset)),
                card_sum: () => C.initWithType('num_group'),
                rank_pick: () => RP.start('bet'),
                rank_rl: () => RP.start('rl'),
                rank_hb: () => RP.start('hb'),
                slideshow: () => PS.startSlideshow(),
                slide_flow: () => PS.startSlideshow('pick'),
                slide_two: () => PS.startSlideshow('two'),
            }[type];
            if (direct) { direct(); return; }
            // 数字予想は「一斉に近い数（ニアピン）」だけ（順番に引くはカードへ移した）
            if (type === 'num_group' && window.App.PlayStyle && window.App.Creator) {
                window.App.PlayStyle.startNear();
                return;
            }
            // 問題の形式は、次に遊び方を選んでから入力画面へ（play_style.js）
            if (window.App.PlayStyle && window.App.PlayStyle.PRESETS[type] && window.App.Creator) {
                window.App.PlayStyle.open(type, (preset) => window.App.PlayStyle.start(type, preset));
                return;
            }
            if (window.App.Creator && window.App.Creator.initWithType) {
                window.App.Creator.initWithType(type);
            } else if (window.App.Creator && window.App.Creator.init) {
                window.App.Creator.init();
            } else {
                U.showView(V.creator);
            }
        });
    });

    document.getElementById('menu-btn-host')?.addEventListener('click', (ev) => {
        // 部屋を作るまで1〜2秒かかる — 押したことがすぐ分かるよう、ボタンを「用意しています」にする
        const btn = ev.currentTarget, label = btn.querySelector('span:last-child');
        if (btn.classList.contains('is-busy')) return;
        const was = label ? label.textContent : '';
        btn.classList.add('is-busy'); btn.setAttribute('aria-busy', 'true');
        if (label) label.textContent = '部屋を用意しています';
        const started = Date.now();
        const tick = setInterval(() => {
            const hv = document.getElementById('host-control-view');
            if ((hv && !hv.classList.contains('hidden')) || Date.now() - started > 15000) {
                clearInterval(tick);
                btn.classList.remove('is-busy'); btn.removeAttribute('aria-busy');
                if (label) label.textContent = was;
            }
        }, 150);
        if (window.App.Studio && window.App.Studio.open) {
            window.App.Studio.open();
        } else {
            U.showView(V.hostControl);
        }
    });

    // ログアウト / 戻るボタン
    document.querySelectorAll('.header-back-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            // host-close-studio-btn-simple has its own listener (host_studio.js)
            // that confirms before ending an in-progress quiz — don't also
            // navigate away here unconditionally.
            if (btn.id === 'host-close-studio-btn-simple') return;
            // 「リストに追加」「リストを保存する」の押し忘れで、問題作成
            // 画面から離れると中身が消えてしまう事故が多かった — 保存
            // されていない問題（リストに追加済みだが未保存 / 追加すら
            // していない書きかけ）がある間は、離れる前に必ず確認する。
            const creatorView = document.getElementById('creator-view');
            if (creatorView && !creatorView.classList.contains('hidden')
                && window.App.Creator && window.App.Creator.hasUnsavedWork && window.App.Creator.hasUnsavedWork()) {
                // 選ぶのは「保存する」（保存してから離れる）・「保存せずに戻る」・「やめる」（この画面のまま）
                const pick = await window.App.Dialog.choose('保存していない変更があります', [
                    { label: '保存する', value: 'save', kind: 'ok' },
                    { label: '保存せずに戻る', value: 'discard', kind: 'danger' },
                    { value: null, kind: 'cancel' },
                ]);
                if (!pick) return;
                // 「保存せずに戻る」は下書きも捨てる（次に別の形式を開いた時に「保存していない下書き」と出ていた）
                if (pick === 'discard' && window.App.CreatorDraft) { clearTimeout(window.App.CreatorDraft._soon); window.App.CreatorDraft.clear(); }
                if (pick === 'save') {
                    const C = window.App.Creator;
                    try { if (window.App.CreatorScript && window.App.CreatorScript.commitDraftSilently) window.App.CreatorScript.commitDraftSilently(); } catch (e) { /* noop */ }
                    await C.save();
                    if (C.hasUnsavedWork()) return; // 保存できなかった・名前を決めずにやめた時は、この画面のまま
                }
            }
            if (btn.classList.contains('btn-logout')) {
                if (window.App.Auth) window.App.Auth.signOut();
                sessionStorage.removeItem('qs_show_id');
                window.App.State.currentShowId = null;
                const inputEl = document.getElementById('show-id-input');
                if (inputEl) inputEl.value = '';
                U.showView(V.hostLogin);
            } else if (btn.classList.contains('back-to-select-type')) {
                const from = btn.id === 'creator-back-btn' ? window.App._creatorFrom : null;
                if (from === 'saved-items-view' && window.App.Dashboard && window.App.Dashboard.openSavedItems) window.App.Dashboard.openSavedItems();
                else if (from === 'public-sets-view' && document.getElementById('public-sets-view')) U.showView('public-sets-view');
                else U.showView(V.selectType);
            } else if (btn.classList.contains('back-to-menu')) {
                if (!window.App.State.currentShowId) {
                    U.showView(V.hostLogin);
                } else {
                    window.App.Dashboard.enter();
                }
            } else if (btn.classList.contains('back-to-main')) {
                if (!window.App.State.currentShowId) {
                    U.showView(V.hostLogin);
                } else {
                    window.App.Dashboard.enter();
                }
            } else {
                if (!window.App.State.currentShowId) {
                    U.showView(V.hostLogin);
                } else {
                    window.App.Dashboard.enter();
                }
            }
        });
    });

    // 各機能への遷移
    document.getElementById('dash-create-btn')?.addEventListener('click', () => {
        if (window.App.Creator && window.App.Creator.init) window.App.Creator.init();
    });
    document.getElementById('dash-prog-config-btn')?.addEventListener('click', () => {
        if (window.App.ProgConfig && window.App.ProgConfig.init) window.App.ProgConfig.init();
    });
    document.getElementById('dash-sound-btn')?.addEventListener('click', () => {
        window.App.Ui.showToast("サウンド設定は準備中です");
    });
    // ★ スタジオ起動 (一時的に無効化)
    document.getElementById('dash-studio-btn')?.addEventListener('click', () => {
        // if (window.App.Studio && window.App.Studio.startRoom) window.App.Studio.startRoom();
        window.App.Ui.showToast("スタジオ機能は現在改装中です（実装待ち）");
    });
    document.getElementById('dash-viewer-btn')?.addEventListener('click', () => U.showView(V.viewerLogin));
};

// リハーサルを終えて、始めたセットの作る画面へ戻る。読めなかった時は false（呼んだ側がメニューへ）
//   ‹ は「保存したセット」（そのセットのフォルダ）へ。再読み込みでリハーサルがもう一度始まらないよう URL から外す
window.App._backToSetAfterTest = async function (key) {
    const D = window.App.Dashboard, C = window.App.Creator;
    if (!key || !D || !D.ensureSet || !C || !C.loadSet) return false;
    let full = null;
    try { full = await D.ensureSet(key); } catch (e) { full = null; }
    if (!full) return false;
    try { history.replaceState(null, '', window.location.pathname); } catch (e) { /* noop */ }
    D._folder = full.folder || null;
    window.App._creatorFrom = 'saved-items-view';
    C.loadSet(key, full);
    return true;
};

window.App._showTestNavBar = function (testId, playerCount) {
    playerCount = Math.max(1, Math.min(8, playerCount || 2));
    const baseUrl = window.location.origin + window.location.pathname;

    // 部屋の帯は出さない（終えるは下の帯）。セットを選ぶ画面だけは戻るを出す — style_host.css body.tn-on（2026-12-26 持ち主「前の画面に戻る動線がない」）

    // Hide unified toggle while test mode is active (the switcher replaces it)
    const unifiedToggle = document.getElementById('unified-toggle-container');
    if (unifiedToggle) unifiedToggle.style.display = 'none';

    // テストの見る画面の切り替えは、画面の一番下に固定した帯（司会・モニター・解答者の3つ）。
    // 進行ボタン（第1問 開始 等）とは並べない — 押し間違い・迷いを減らす（持ち主の指示 2026-12-21）。
    // 解答者を選んでいる間だけ、帯のすぐ上にテスト1・テスト2…の並び（多い時は横に送る）。見た目は style_host.css「テストの見る画面」
    document.body.classList.add('tn-on');
    const iframeOverlay = document.createElement('div');
    iframeOverlay.id = 'test-iframe-overlay';
    document.body.appendChild(iframeOverlay);

    const makeIframe = () => {
        const f = document.createElement('iframe');
        iframeOverlay.appendChild(f);
        return f;
    };
    const viewerIframe = makeIframe();
    const playerIframes = Array.from({ length: playerCount }, () => makeIframe());
    let viewerLoaded = false;
    const playerLoaded = Array(playerCount).fill(false);
    const loadPlayer = (idx) => {
        if (playerLoaded[idx]) return;
        playerIframes[idx].src = `${baseUrl}?room=${testId}&autoName=${encodeURIComponent('テスト' + (idx + 1))}`;
        playerLoaded[idx] = true;
    };

    const ic = (n) => (window.App.Icons ? window.App.Icons.svg(n, 18) : '');
    const nav = document.createElement('div');
    nav.id = 'test-nav';
    nav.setAttribute('role', 'tablist');
    nav.innerHTML = `<div class="seg-ctl view-dock-seg">
        <button type="button" role="tab" data-tab="host">${ic('sliders')}<span>司会</span></button>
        <button type="button" role="tab" data-tab="viewer">${ic('monitor')}<span>モニター</span></button>
        <button type="button" role="tab" data-tab="player">${ic('users')}<span>解答者</span></button>
    </div><button type="button" class="tn-end">${ic('exit')}<span>終える</span></button>`;
    const sub = document.createElement('div');
    sub.id = 'test-subnav';
    sub.innerHTML = Array.from({ length: playerCount }, (_, i) => `<button type="button" data-p="${i}">テスト${i + 1}</button>`).join('');
    // モニター・解答者を見ている間も、司会の進行ボタン（と〇✕）を帯のすぐ上に（2026-12-25 持ち主: リハーサル中に司会へ戻らずに進めたい）
    //   司会者の画面のボタンの写し。押すと元のボタンを押す。元が出ている時だけ出す（文字・押せるかも元のまま）
    const mainbar = document.createElement('div');
    mainbar.id = 'test-mainbar';
    mainbar.innerHTML = `<div class="tn-judge"><button type="button" class="tn-ok" aria-label="正解">〇</button><button type="button" class="tn-ng" aria-label="不正解">✕</button></div><button type="button" class="tn-main"></button>`;
    document.body.appendChild(mainbar);
    document.body.appendChild(sub);
    document.body.appendChild(nav);

    // 「テストを終える」は、テストの帯の右端に（2026-12-22 持ち主: 司会者の画面の「…」の中では分かりにくかった）
    //   どの画面（司会・モニター・解答者）からでも見える。司会者の画面の「…」には入れない
    const endBtn = nav.querySelector('.tn-end');

    let cur = 'host';
    let lastPlayer = 0; // 司会・モニターから戻った時は、直前に見ていた解答者
    const paint = () => {
        nav.querySelectorAll('[data-tab]').forEach(b => {
            const on = b.dataset.tab === cur;
            b.classList.toggle('on', on);
            b.setAttribute('aria-selected', on ? 'true' : 'false');
        });
        sub.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', +b.dataset.p === lastPlayer));
        document.body.classList.toggle('tn-sub', cur === 'player');
    };

    const shown = (el) => !!el && !el.classList.contains('hidden') && getComputedStyle(el).display !== 'none';
    const srcMain = () => document.getElementById('console-btn-phase-main');
    const srcJudge = () => document.getElementById('hc-judge');
    const mMain = mainbar.querySelector('.tn-main'), mOk = mainbar.querySelector('.tn-ok'), mNg = mainbar.querySelector('.tn-ng');
    let syncTimer = null;
    const syncBar = () => {
        const away = cur !== 'host';
        const m = srcMain(), j = srcJudge();
        const mOn = away && shown(m);
        const ok = j && j.querySelector('.hc-judge-ok'), ng = j && j.querySelector('.hc-judge-ng');
        const jOn = away && shown(j) && (shown(ok) || shown(ng));
        mMain.classList.toggle('hidden', !mOn);
        if (mOn) {
            if (mMain.textContent !== m.textContent) mMain.textContent = m.textContent;
            mMain.disabled = !!m.disabled || m.classList.contains('is-off');
            // 元が控えめな色（判定中など）の時は写しも控えめに、止める時は赤（host_shell.css と同じ決まり）
            const hv = document.getElementById('host-control-view');
            mMain.classList.toggle('tn-quiet', m.classList.contains('action-quiet') || !!(hv && hv.matches('.hc-judging, .hc-hint-first, .hc-early-correct')));
            mMain.classList.toggle('tn-stop', m.classList.contains('action-stop'));
        }
        mainbar.querySelector('.tn-judge').classList.toggle('hidden', !jOn);
        if (jOn) { mOk.classList.toggle('hidden', !shown(ok)); mNg.classList.toggle('hidden', !shown(ng)); }
        document.body.classList.toggle('tn-main', mOn || jOn);
    };
    const watchBar = (on) => {
        clearInterval(syncTimer); syncTimer = null;
        if (on) syncTimer = setInterval(syncBar, 250);
        syncBar();
    };
    // 写しのボタンの2度押しは1回分だけ（元のボタンへは写しから押すので、元の 0.4秒の受けない間が効かない — 2026-12-25 確かめ直し C12）
    let pressAt = 0;
    const once = (e) => { if (e && e.isTrusted && Date.now() - pressAt < 400) return false; pressAt = Date.now(); return true; };
    // 写しから押しても、元のボタンの守り（正解の確かめ・〇✕の judgeTap）が効くように。_byHand は押したボタン
    const byHand = (e, press) => { const S = window.App.Studio; if (S) S._byHand = e && e.isTrusted ? e.currentTarget : null; try { press(); } finally { if (S) S._byHand = null; } };
    mMain.onclick = (e) => { if (!once(e)) return; const m = srcMain(); if (m && !mMain.disabled) byHand(e, () => m.click()); setTimeout(syncBar, 50); };
    const pressJudge = (sel) => (e) => { if (!once(e)) return; const b = srcJudge() && srcJudge().querySelector(sel); if (b) byHand(e, () => b.click()); setTimeout(syncBar, 50); };
    mOk.onclick = pressJudge('.hc-judge-ok');
    mNg.onclick = pressJudge('.hc-judge-ng');

    // 保存したセットから始めたリハーサルは、終えたらそのセットの作る画面へ（URL の set=… — testItem）。ほかは今まで通りメニューへ
    const fromSet = (() => { try { return new URLSearchParams(window.location.search).get('set') || ''; } catch (e) { return ''; } })();
    const end = async () => {
        if (!await window.App.Dialog.confirm(fromSet ? 'リハーサルを終えてセットへ' : 'リハーサルを終えてメニューへ', { ok: 'リハーサルを終える' })) return;
        try { window.db.ref(`rooms/${testId}/status`).update({ step: 'host_ended' }); } catch (e) { /* noop */ }
        try { window.App.State.currentRoomId = null; } catch (e) { /* noop */ }
        clearInterval(syncTimer); syncTimer = null;
        [nav, sub, mainbar, iframeOverlay].forEach(el => el.remove());
        document.body.classList.remove('tn-on', 'tn-sub', 'tn-main');
        window.App.TestNav = null;
        const tog = document.getElementById('unified-toggle-container');
        if (tog) tog.style.display = 'flex';
        if (fromSet && await window.App._backToSetAfterTest(fromSet)) return;
        if (window.App.Dashboard) window.App.Dashboard.enter();
    };

    const switchTo = (tab, idx) => {
        if (tab === 'player' && typeof idx === 'number' && idx >= 0 && idx < playerCount) lastPlayer = idx;
        cur = tab;
        paint();
        watchBar(tab !== 'host');
        if (tab === 'host') {
            iframeOverlay.style.display = 'none';
            return;
        }
        iframeOverlay.style.display = 'block';
        viewerIframe.style.display = 'none';
        playerIframes.forEach(f => { f.style.display = 'none'; });
        if (tab === 'viewer') {
            if (!viewerLoaded) { viewerIframe.src = `${baseUrl}?vcode=${testId}`; viewerLoaded = true; }
            viewerIframe.style.display = 'block';
        } else {
            loadPlayer(lastPlayer);
            playerIframes[lastPlayer].style.display = 'block';
            const chip = sub.querySelector(`[data-p="${lastPlayer}"]`);
            if (chip && chip.scrollIntoView) chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
    };
    nav.querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => switchTo(b.dataset.tab); });
    sub.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => switchTo('player', +b.dataset.p); });
    endBtn.onclick = end;
    window.App.TestNav = { switchTo, end, current: () => (cur === 'player' ? `player-${lastPlayer + 1}` : cur) };
    switchTo('host');
    // テストの解答者は最初から全員入っておく（切り替えるまで誰もいないと、順番も決められず始められない）
    setTimeout(() => { playerIframes.forEach((f, idx) => loadPlayer(idx)); }, 300);
};
window.App.Dashboard = {
    enter: function () {
        this._folder = null; // メニューに戻ったら、次に開く保存したセットは一番上から
        this._spots = {};
        window.App.Ui.showView(window.App.Ui.views.dashboard);
        const idEl = document.getElementById('dashboard-show-id');
        const A = window.App.Auth;
        const name = A && A.label ? A.label() : '';
        if (idEl) idEl.textContent = name || `番組ID ${window.App.State.currentShowId || ''}`;
        // ログインしていて、まだセットが1つも無い時だけ「以前の番組IDのセットを引き継ぐ」を出す
        const box = document.getElementById('qc-import-box');
        if (box) {
            box.classList.add('hidden');
            const sid = window.App.State.currentShowId;
            if (name && sid) {
                window.db.ref(`saved_sets_meta/${sid}`).once('value').then(s => { box.classList.toggle('hidden', s.exists()); }).catch(() => {});
            }
        }
        this.updateFlowProgress();
        // 保存したセットの数をメニューに
        const sid2 = window.App.State.currentShowId;
        if (sid2 && window.db) {
            window.db.ref(`saved_sets_meta/${sid2}`).once('value').then(s => {
                const c = document.querySelector('#menu-btn-saved .qc-count');
                if (c) { const n = s.exists() ? Object.keys(s.val() || {}).length : 0; c.textContent = n ? String(n) : ''; }
            }).catch(() => {});
        }
    },

    // 保存した直後に一覧へ戻る時、届くのを待たずにその行を出す（前は1〜2秒、黒い画面のままだった）
    rememberSaved: function (showId, key, meta) {
        if (!showId || !key || !meta) return;
        if (this._listShow !== showId) {
            this._listShow = showId;
            try { const c = JSON.parse(localStorage.getItem('qc_list_' + showId) || 'null'); this.setsData = (c && c.sets) || []; this.progsData = (c && c.progs) || []; } catch (e) { this.setsData = []; this.progsData = []; }
        }
        const prev = Array.isArray(this.setsData) ? this.setsData.find(x => x.key === key) : null;
        const list = Array.isArray(this.setsData) ? this.setsData.filter(x => x.key !== key) : [];
        // 入っていたフォルダは引き継ぐ（保存して戻ると、少しの間フォルダから消えて見えていた 2026-12-24）
        //   作った日も前のまま（直して保存すると、少しの間だけ今日の日付で出ていた）
        list.unshift({ ...(prev && prev.folder && meta.folder === undefined ? { folder: prev.folder } : {}), ...meta, ...(prev && typeof prev.createdAt === 'number' ? { createdAt: prev.createdAt } : {}), key });
        this.setsData = list;
        if (!this.progsData) this.progsData = [];
        try {
            const slim = (a) => a.map(({ questions, design, ...rest }) => rest);
            localStorage.setItem('qc_list_' + showId, JSON.stringify({ sets: slim(this.setsData), progs: slim(this.progsData) }));
        } catch (e) { }
    },

    // 一覧で見ていた場所をフォルダごとに覚える（true）・戻す（false）。前は、編集やフォルダから戻るたびに一番上へ飛んだ（2027-01-01 持ち主 はい）
    //   メニューに戻ったら忘れる（enter）
    _spots: {},
    _spot: function (keep) {
        const box = document.querySelector('#saved-items-view > .view-body');
        if (!box) return;
        const k = this._folder || '';
        if (keep) this._spots[k] = box.scrollTop; else box.scrollTop = this._spots[k] || 0;
    },

    // 1つ上の場所の一覧を、今の画面に触らずに描いた写し（右へスワイプで戻る途中、下に見せる。qc_shell.js の BACK）
    //   描くのは本物と同じ runFilter。描き直すと指を置いた行が消えて、動きが途中で止まるので、仮の入れ物に描かせて写しを取り、すぐ元に戻す
    peekUp: function () {
        const view = document.getElementById('saved-items-view'), was = { _folder: this._folder, itemCache: this.itemCache, _sig: this._sig };
        const parts = [view.querySelector('.view-header'), document.getElementById('dash-set-list'), document.getElementById('sv-bar')].filter(Boolean).map(e => {
            const id = e.id, t = e.cloneNode(e.matches('.view-header'));
            e.before(t); e.removeAttribute('id'); e.dataset.peek = '1';
            return { e, id, t };
        });
        let g = null;
        try {
            this._folder = this._parent(was._folder) || null;
            this.runFilter();
            g = view.cloneNode(true);
            g.querySelectorAll('[data-peek]').forEach(x => x.remove());
            g.classList.add('qc-peek'); g.classList.remove('qc-drag'); g.style.cssText = '';
            g.setAttribute('aria-hidden', 'true'); g.inert = true;
        } finally {
            parts.forEach(({ e, id, t }) => { t.remove(); delete e.dataset.peek; if (id) e.id = id; });
            Object.assign(this, was);
        }
        document.body.appendChild(g); // 本物の後ろ: 番号で探す時は本物が先に見つかる
        const body = g.querySelector('.view-body');
        if (body) body.scrollTop = this._spots[this._parent(was._folder) || ''] || 0;
        return g;
    },

    openSavedItems: function () {
        if (window.App.SetPick) window.App.SetPick.reset();
        window.App.Ui.showView(window.App.Ui.views.savedItems);
        document.getElementById('saved-items-view').classList.remove('sv-tail');
        this._spot(false); // 編集などから戻った時は、開いた時に見ていた所へ
        this.loadItems();
    },

    updateFlowProgress: function () {
        const showId = window.App.State.currentShowId;
        if (!showId) return;

        // saved_sets_meta only, not saved_sets — this fires on every visit
        // to the dashboard, and only needs a yes/no "has at least one set"
        // for the step indicator below, not the full embedded question/
        // design/audio payload of every saved set.
        Promise.all([
            window.db.ref(`saved_sets_meta/${showId}`).once('value'),
            window.db.ref(`saved_programs/${showId}`).once('value')
        ]).then(([setSnap, progSnap]) => {
            const hasSets = setSnap.exists();
            const hasProgs = progSnap.exists();

            document.querySelectorAll('.flow-step').forEach(s => s.classList.remove('active'));

            if (!hasSets) {
                document.getElementById('step-create')?.classList.add('active');
            } else if (!hasProgs) {
                document.getElementById('step-design')?.classList.add('active');
            } else {
                document.getElementById('step-launch')?.classList.add('active');
            }
        });
    },

    // 保存済みセットには問題ごとにデザイン（サウンドライブラリから選んだ
    // 音声データ込み）がまるごと入っている — 一覧に出すタイトルだけの
    // ためにこれを全件フルで取ってくると、セット数・問題数が増えるほど
    // 重くなる。saved_sets_meta にタイトル/問題数/モード/形式だけの軽い
    // サマリーを保存しておき（App.Dashboard.buildSetMeta 参照）、一覧は
    // まずそちらから即座に描画する。フルデータは裏で並行して取得し、
    // 揃い次第もう一度描画し直して itemCache（編集/複製/テストで必要）
    // を満たす。saved_sets_meta が無い古いセットは、フルデータが届いた
    // 時点で backfill され、次回以降は同じく速くなる。
    loadItems: function () {
        const listEl = document.getElementById('dash-set-list');
        if (!listEl) return;

        this._fullSetDataLoaded = false;
        let showId = window.App.State.currentShowId;
        if (showId) showId = showId.trim();

        if (!showId) { listEl.innerHTML = ''; this.itemCache = {}; return; }

        // 前に見た一覧をすぐ出す（空の画面で待たせない）。届いた中身が同じなら描き直さない
        this._sig = null;
        if (this._listShow !== showId) {
            this._listShow = showId;
            this.setsData = null; this.progsData = null;
            try {
                const c = JSON.parse(localStorage.getItem('qc_list_' + showId) || 'null');
                if (c) { this.setsData = c.sets || []; this.progsData = c.progs || []; }
            } catch (e) { }
        }
        if (this.setsData) { this._ensureFilterUi(listEl); this._render(); }
        else { listEl.innerHTML = ''; this.itemCache = {}; }

        // 前に見た一覧は、最新が届くまで押せない（薄く出す）— 消したセットや古いフォルダを押せてしまっていた（2026-12-24 確認 14）
        if (this.setsData) listEl.classList.add('is-stale');
        // Fast path — renders almost immediately even for large shows.
        Promise.all([
            window.db.ref(`saved_sets_meta/${showId}`).once('value'),
            window.db.ref(`saved_programs/${showId}`).once('value')
        ]).then(async ([metaSnap, progSnap]) => [await this.fillDates(showId, metaSnap.val() || {}), progSnap]).finally(() => listEl.classList.remove('is-stale')).then(([meta, progSnap]) => {
            // 中身つきの一覧が先に届いていたら、一覧用の軽い情報で上書きしない（上書きすると問題の無い一覧になり、
            //   セットを押しても「読み込み中」のまま開けなかった 2026-12-24）
            if (this._fullSetDataLoaded) return;
            const progs = progSnap.val() || {};
            this.setsData = Object.keys(meta).map(k => ({ ...meta[k], key: k })).sort(this.byNew);
            this.progsData = Object.keys(progs).map(k => ({ ...progs[k], key: k })).sort(this.byNew);
            this._climb(); // 開いていたフォルダが、もう無い時（別の端末で消した・前に開いたフォルダを覚えていた）
            this._ensureFilterUi(listEl);
            this._render();
            // 次に開いた時にすぐ出せるよう、一覧の分だけ（中身の問題は入れない）この端末に覚えておく
            try {
                const slim = (a) => a.map(({ questions, design, ...rest }) => rest);
                localStorage.setItem('qc_list_' + showId, JSON.stringify({ sets: slim(this.setsData), progs: slim(this.progsData) }));
            } catch (e) { }
        });

        // 中身（問題・画像）はここでは読まない。開く・テスト・複製を押したセットの分だけ読む（ensureSet）。
        //   前は一覧を開くたびに全部のセットを画像ごと読んでいて、画像の多いセットが増えると毎回数MBになった（2026-12-24 持ち主）
        this.backfillOnce(showId, () => { if (window.App.State.currentShowId === showId) this.loadItems(); });
    },

    // 一覧用の情報（saved_sets_meta）が無い前のセットの後始末は、この端末で1回だけ（全部を読むので）
    //   出題するセットの一覧（host_studio.js）からも呼ぶ。直した物があった時だけ after
    backfillOnce: function (showId, after) {
        const bfKey = 'qc_meta_bf1_' + showId;
        try { if (localStorage.getItem(bfKey) || this._bfRunning === showId) return; } catch (e) { return; }
        this._bfRunning = showId;
        window.db.ref(`saved_sets/${showId}`).once('value').then(setSnap => {
            const sets = setSnap.val() || {};
            Object.keys(sets).forEach(k => { if (k[0] === '_') delete sets[k]; }); // 名前を付けて残した見た目（my_looks.js）はセットではない
            Object.keys(sets).forEach(k => { sets[k].size = this.dataSize(sets[k]); });
            this._backfillMissingSetMeta(showId, sets, (changed) => {
                this._bfRunning = null;
                try { localStorage.setItem(bfKey, '1'); } catch (e) { }
                if (changed && after) after();
            });
        }).catch(() => { this._bfRunning = null; });
    },

    // セット1つの中身（問題・画像）を読んで、一覧の物に足す
    ensureSet: function (key) {
        const showId = window.App.State.currentShowId;
        const cur = (this.itemCache || {})[key];
        if (cur && Array.isArray(cur.questions)) return Promise.resolve(cur);
        return window.db.ref(`saved_sets/${showId}/${key}`).once('value').then(snap => {
            const full = snap.val();
            if (!full) return null;
            const list = (this.setsData || []).find(d => d.key === key) || {};
            // 一覧の札（形式・問題数・未完成・容量）は一覧用の値のまま（中身で描き直して札が変わらないように）
            const merged = Object.assign({}, full, { key }, ['format', 'qCount', 'countLabel', 'bad', 'typeCat', 'isPublic', 'size'].reduce((o, f) => { if (list[f] !== undefined) o[f] = list[f]; return o; }, {}));
            if (!Array.isArray(merged.questions)) merged.questions = merged.questions ? Object.values(merged.questions) : [];
            this.itemCache = this.itemCache || {};
            this.itemCache[key] = merged;
            if (this.setsData) this.setsData = this.setsData.map(d => d.key === key ? merged : d);
            return merged;
        });
    },

    // 上部のカテゴリ（モード/形式の絞り込み）は廃止 — 常に全件表示
    _ensureFilterUi: function () {
        this.filterState = { mode: 'all', type: 'all' };
        document.getElementById('dash-filter-container')?.remove();
    },

    // Lightweight summary written alongside every full-set save/copy so
    // loadItems()'s fast path has everything runFilter()/the list row
    // needs, without embedding .questions (and its per-question design
    // audio) at all.
    // セットの形式の名前（保存したセットの一覧の札）— 中身から決める
    // 前の名前で残っている一覧の札（saved_sets_meta.format）を今の名前に（2026-12-19 持ち主の指示で短く）
    fmtName: function (f) { return String(f || '').replace(/^(多答|連想|パネル)クイズ$/, '$1'); },
    // 画面に出す名前。「新しいセット」で括りのある形式は、どれも括りの名前（2027-01-02 前は予想の中で数字予想だけ別の名前、多答も前のセットだけ別の名前だった）。
    //   fmtName・formatOf は中の分類なので、形式どうしの受け渡し（set_merge.js）だけで使う。画面に出す所は全部これ（試験 merge_labels）
    FMT_GROUP: { 数字予想: '予想', 多答: 'パネル', ダウト: 'カード' },
    fmtLabel: function (d) {
        const f = d.questions ? this.formatOf(d) : this.fmtName(d.format);
        return this.FMT_GROUP[f] || f;
    },
    formatOf: function (setData) {
        const qs = Array.isArray(setData.questions) ? setData.questions
            : (setData.questions ? Object.values(setData.questions) : []);
        const conf = setData.config || {};
        if (window.App.Deck.on(conf) || window.App.Deck.is(qs[0])) return 'フリー';
        if (qs.some(q => q && (q.panelStyle === 'board' || (q.panel && Array.isArray(q.panels) && /^(multi|choice)/.test(String(q.type || '')))))) return 'パネル';
        if (conf.gameType === 'territory') return '陣取りパネル';
        if (conf.slideshow) return 'スライドショー'; // 前は中の形式（一問一答・択一）の名前が出ていた
        if (qs.some(q => q && (q.mode === 'dobon' || (q.type === 'choice' && q.mode === 'multi')))) return 'カード'; // ダウトと数字を足すは「カード」
        const t = String((qs[0] || {}).type || '');
        if (t === 'numgame') return 'カード';
        if (conf.nearPin && /^free/.test(t)) return '数字予想';
        if (/^free|^letter_select/.test(t)) return '一問一答';
        if (/^choice/.test(t)) return '択一';
        if (t === 'sort') return qs.some(q => q && q.rp) ? '予想' : '並べ替え'; // 順位予想は並べ替えの形（rank_pick.js）
        if (/^(multi|ranking)/.test(t)) return '多答';
        if (/^assoc/.test(t)) return '連想';
        return '';
    },

    buildSetMeta: function (setData) {
        const questions = Array.isArray(setData.questions) ? setData.questions
            : (setData.questions ? Object.values(setData.questions) : []);
        const getQCategory = (qs) => {
            if (!qs || qs.length === 0) return 'unknown';
            if (qs[0].sides) return 'two'; // 流れる2択（択一とは問題を混ぜられない）
            if (qs[0].dk) return 'deck';
            const t = qs[0].type;
            if (['free_oral', 'free_written', 'letter_select'].includes(t)) return 'free';
            if (t === 'choice') return 'choice';
            if (t === 'sort') return 'sort';
            if (['multi', 'multi_written', 'multi_oral', 'ranking_written', 'ranking_oral'].includes(t)) return 'multi';
            if (t.startsWith('assoc')) return 'assoc';
            return 'unknown';
        };
        const meta = {
            title: setData.title || 'Untitled Set',
            qCount: questions.length,
            config: Object.assign({ mode: (setData.config && setData.config.mode) || 'normal' }, setData.config && setData.config.slideshow ? { slideshow: true } : {}),
            typeCat: getQCategory(questions),
            format: this.formatOf(setData),
            size: this.dataSize(setData),
        };
        // 中身の量の書き方をそろえる（パネルは盤面1つで「1問」、陣取りはマスの数で数えていた）
        const board = questions.find(q => q && q.panelStyle === 'board');
        if (board) meta.countLabel = `パネル${(board.panels || []).length}枚`;
        else if (setData.config && setData.config.gameType === 'territory') meta.countLabel = `${questions.length}マス`;
        else if (meta.format === 'フリー') meta.countLabel = `${questions.length}画面`;
        if (setData.createdAt) meta.createdAt = setData.createdAt; // 保存したばかりのセットは、サーバーの時刻を入れる印（{'.sv'}）のまま渡す（前は数の時だけで、新しいセットの一覧に日付が入らなかった 2027-01-02 持ち主「なおして」）
        if (setData.folder) meta.folder = setData.folder; // 入っているフォルダ（保存したセットの一覧）
        if (meta.format === 'パネル' && window.App.QaCells) meta.panel = window.App.QaCells.formOf(questions); // 盤の形 — 一問一答の問題を入れられるか（qa_cells.js）
        meta.bad = window.App.QuizCheck.incompleteIn(questions).length; // 未完成の問題の数（一覧で知らせる）
        return meta;
    },

    // セットのデータ容量（バイト）— 一覧で重いセットに気づけるように表示する。
    dataSize: function (data) {
        try { return new Blob([JSON.stringify(data)]).size; } catch (e) { return 0; }
    },

    formatSize: function (bytes) {
        if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + 'MB';
        return Math.max(1, Math.round(bytes / 1024)) + 'KB';
    },

    // Legacy sets saved before saved_sets_meta existed have no entry there
    // — write one now (once, only for the ones missing it) so the next
    // visit to this list is fast for them too.
    _backfillMissingSetMeta: function (showId, sets, onDone) {
        if (!window.db) return;
        window.db.ref(`saved_sets_meta/${showId}`).once('value').then(snap => {
            const existing = snap.val() || {};
            const updates = {};
            Object.keys(sets).forEach(k => {
                if (!existing[k]) {
                    updates[k] = this.buildSetMeta(sets[k]);
                } else {
                    if (existing[k].size !== sets[k].size) {
                        // 容量表示を追加する前の meta / 容量が変わったセットの size を更新
                        updates[`${k}/size`] = sets[k].size;
                    }
                    // 形式の名前を足す前の meta（一覧の札が「セット」だった）
                    const f = this.formatOf(sets[k]);
                    if (existing[k].format !== f) updates[`${k}/format`] = f;
                    if ((existing[k].folder || null) !== (sets[k].folder || null)) updates[`${k}/folder`] = sets[k].folder || null;
                    // 作った日が meta に無いと、一覧が先頭に置いてから後で並べ替わる
                    if (typeof sets[k].createdAt === 'number' && existing[k].createdAt !== sets[k].createdAt) updates[`${k}/createdAt`] = sets[k].createdAt;
                    // 未完成の数を足す前の meta
                    const bad = window.App.QuizCheck.incompleteIn(sets[k].questions).length;
                    if (existing[k].bad !== bad) updates[`${k}/bad`] = bad;
                }
            });
            if (Object.keys(updates).length > 0) {
                window.db.ref(`saved_sets_meta/${showId}`).update(updates).then(() => { if (onDone) onDone(true); });
            } else if (onDone) onDone(false);
        });
    },

    // 一覧の見え方が前と同じなら描き直さない（並びが入れ替わってカクッとするのを防ぐ）。
    // 中身（編集・複製で使う .questions）だけは新しい物に差し替える
    _sigOf: function () {
        const pick = (d) => [d.key, d.title, this.fmtLabel(d), d.qCount, d.countLabel || '', d.bad || 0, !!d.isPublic, d.size ? this.formatSize(d.size) : '', d.createdAt || 0, d.folder || ''];
        return JSON.stringify([(this.setsData || []).map(pick), (this.progsData || []).map(d => [d.key, d.title, d.createdAt || 0])]);
    },
    _render: function () {
        const sig = this._sigOf();
        if (sig === this._sig && document.getElementById('dash-set-list')?.children.length) {
            this.itemCache = this.itemCache || {};
            [...(this.setsData || []), ...(this.progsData || [])].forEach(d => { if (this.itemCache[d.key]) this.itemCache[d.key] = d; });
            return;
        }
        this._rendering = true;
        try { this.runFilter(); } finally { this._rendering = false; }
        this._sig = sig;
    },

    runFilter: function () {
        // 消す・戻す・フォルダの出入りなどで描いた時は、今の中身の印を覚える — 後から届いた同じ中身で描き直さない
        //   （前は印を消していて、開いた直後に一覧が描き直され、押した所がずれた 2026-12-22 夜）
        if (!this._rendering) this._sig = this._sigOf();
        const mode = this.filterState.mode;
        const type = this.filterState.type;
        const listEl = document.getElementById('dash-set-list');
        listEl.innerHTML = '';
        this.itemCache = {}; // Reset cache

        // Helper to categorize question type — prefers the precomputed
        // meta.typeCat (present on the fast, meta-only path, which has no
        // .questions to derive this from) and falls back to deriving it
        // once the full item (with .questions) is available.
        const getQCategory = (item) => {
            if (item.typeCat) return item.typeCat;
            if (!item.questions || item.questions.length === 0) return 'unknown';
            if (item.questions[0].sides) return 'two';
            if (item.questions[0].dk) return 'deck';
            const t = item.questions[0].type;
            if (['free_oral', 'free_written', 'letter_select'].includes(t)) return 'free';
            if (t === 'choice') return 'choice';
            if (t === 'sort') return 'sort';
            if (['multi', 'multi_written', 'multi_oral', 'ranking_written', 'ranking_oral'].includes(t)) return 'multi';
            if (t.startsWith('assoc')) return 'assoc';
            return 'unknown';
        };

        // フォルダ — 一番上ではフォルダの行と、フォルダに入っていないセット。フォルダの中ではそのセットだけ
        const inFolder = this._folder || '';
        this._listHead(inFolder);
        let hasData = false;
        {
            const counts = {};
            const badIn = {};
            this.setsData.forEach(it => {
                // この場所のすぐ下のフォルダごとに数える（もっと奥のセットも、そのフォルダの数に入れる）
                const sub = this._childOf(it.folder, inFolder);
                if (!sub) return;
                counts[sub] = (counts[sub] || 0) + 1;
                const b = it.questions ? window.App.QuizCheck.incompleteIn(it.questions).length : (it.bad || 0);
                if (b) badIn[sub] = (badIn[sub] || 0) + 1;
            });
            const names = Object.keys(counts).sort((a, b) => a.localeCompare(b, 'ja'));
            if (names.length) {
                hasData = true;
                const sec = (t) => { const h = document.createElement('div'); h.className = 'dash-sec'; h.textContent = t; listEl.appendChild(h); };
                sec('フォルダ');
                names.forEach(n => {
                    const row = document.createElement('div');
                    row.className = 'dash-folder';
                    row.innerHTML = `<button type="button" class="item-slide">${window.App.Icons.svg('folder', 22)}<span class="df-name">${this.esc(this._leaf(n))}</span>${badIn[n] ? `<span class="item-bad">未完成あり</span>` : ''}<small>${counts[n]}セット</small><span class="item-chev">${window.App.Icons.svg('chevron', 18)}</span></button><button type="button" class="item-del" tabindex="-1">削除</button>`;
                    // セットの行と同じく、左へずらすと「削除」（何個か選んでいる間は出さない）
                    if (window.App.SetPick && window.App.SetPick.on) row.querySelector('.item-del').remove();
                    else this.swipeDelete(row, async () => { await this.removeFolder(n); row._closeSwipe(); });
                    row.onclick = () => { this._spot(true); this._folder = n; this.runFilter(); window.App.Ui.toTop(document.getElementById('saved-items-view')); };
                    listEl.appendChild(row);
                });
                // フォルダの下のセットは見れば分かるので、見出しは付けず区切りの余白だけ
                if (this.setsData.some(it => (it.folder || '') === inFolder) || (!inFolder && this.progsData.length)) { const g = document.createElement('div'); g.className = 'dash-gap'; listEl.appendChild(g); }
            }
        }

        const shown = this._here();
        const P = window.App.SetPick; // 何個か選んでいる間（set_pick.js）
        const picking = !!(P && P.on);
        const cmp = this._setCmp();
        // Render Sets
        shown.slice().sort(cmp).forEach(item => {
            const itemMode = (item.config && item.config.mode) ? item.config.mode : 'normal';
            const itemTypeCat = getQCategory(item);

            // Filter Logic
            if (mode !== 'all' && itemMode !== mode) return;
            if (type !== 'all' && itemTypeCat !== type) return;

            hasData = true;
            const k = item.key;
            const d = item;
            this.itemCache[k] = d;

            const dateStr = (typeof d.createdAt === 'number') ? new Date(d.createdAt).toLocaleDateString('ja-JP') : '';
            const qCount = (d.qCount !== undefined) ? d.qCount
                : Array.isArray(d.questions) ? d.questions.length : (d.questions ? Object.keys(d.questions).length : 0);

            // 1MBを超えると開始・配信が目に見えて遅くなるので色で知らせる
            const sizeColor = !d.size ? '#888' : d.size >= 1024 * 1024 ? '#ff6b6b' : d.size >= 300 * 1024 ? '#ffb74d' : '#888';
            const sizeStr = d.size ? `<span style="color:${sizeColor};">${this.formatSize(d.size)}</span>` : '';

            // 札は形式の名前（一問一答・択一…）。前は全部「セット」で見分けがつかなかった
            const kind = this.fmtLabel(d);
            const bad = d.questions ? window.App.QuizCheck.incompleteIn(d.questions).length : (d.bad || 0);
            const div = document.createElement('div');
            div.className = 'dash-list-item item-type-set';
            if (!picking) div.setAttribute('onclick', `window.App.Dashboard.openItemMenu('${k}', 'set')`);
            div.style.cursor = 'pointer';

            div.innerHTML = `<div class="item-slide">
                <div class="item-main">
                    <div class="item-title">${this.esc(d.title || '名前なし')}</div>
                    <div class="item-meta">${kind ? `<span class="item-kind">${this.esc(kind)}</span>` : ''}<span>${d.countLabel || `${qCount}問`}</span>${bad ? `<span class="item-bad">未完成${bad}問</span>` : ''}${d.isPublic ? '<span class="pub-mine">公開中</span>' : ''}${sizeStr}${dateStr ? `<span>${dateStr}</span>` : ''}</div>
                </div>
                <span class="item-chev">${window.App.Icons.svg('chevron', 18)}</span></div>
                <button type="button" class="item-del" tabindex="-1">削除</button>`;
            if (picking) P.row(div, k);
            else this.swipeDelete(div, () => this.delWithUndo('saved_sets', k));
            listEl.appendChild(div);
        });

        // Programs - Show only if filters are effectively "All" to avoid confusion, 
        // OR standard behavior: Programs don't have these properties so hide them if filter is active.
        if (mode === 'all' && type === 'all' && !inFolder) {
            this.progsData.forEach(item => {
                hasData = true;
                const k = item.key;
                this.itemCache[k] = item;
                const div = document.createElement('div');
                div.className = 'dash-list-item item-type-prog';
                if (!picking) { div.setAttribute('onclick', `window.App.Dashboard.openItemMenu('${k}', 'prog')`); div.style.cursor = 'pointer'; }

                div.innerHTML = `<div class="item-slide">
                    <div class="item-main">
                        <div class="item-title">${this.esc(item.title || '名前なし')}</div>
                        <div class="item-meta"><span class="item-kind is-prog">番組</span><span>${item.playlist ? item.playlist.length : 0}セット</span>${item.createdAt ? `<span>${new Date(item.createdAt).toLocaleDateString('ja-JP')}</span>` : ''}</div>
                    </div>
                    <span class="item-chev">${window.App.Icons.svg('chevron', 18)}</span></div>
                    <button type="button" class="item-del" tabindex="-1">削除</button>`;
                if (picking) P.row(div, null); // 番組は選べない（丸の場所だけ空ける）
                else this.swipeDelete(div, () => this.delWithUndo('saved_programs', k));
                listEl.appendChild(div);
            });
        }

        if (!hasData) {
            listEl.innerHTML = '';
        }
        if (P) P.sync();
    },

    // ---- フォルダ（保存したセットの一覧）— 名前だけをセットに持たせる。中身の無いフォルダは作らない ----
    //   フォルダの中のフォルダは「年末›予選」のように、› でつないだ道のりで持つ（2026-12-22 持ち主の指示）
    FSEP: '›',
    _leaf: function (path) { return String(path || '').split(this.FSEP).pop(); },
    _parent: function (path) { return String(path || '').split(this.FSEP).slice(0, -1).join(this.FSEP); },
    _join: function (parent, name) { return parent ? parent + this.FSEP + name : name; },
    _pathText: function (path) { return String(path || '').split(this.FSEP).join(' › '); },
    _under: function (path, folder) { return path === folder || String(path || '').startsWith(folder + this.FSEP); },
    // parent のすぐ下で、path が入っているフォルダ（無ければ空）
    _childOf: function (path, parent) {
        if (!path || path === parent || (parent && !this._under(path, parent))) return '';
        const rest = parent ? path.slice(parent.length + this.FSEP.length) : path;
        return this._join(parent, rest.split(this.FSEP)[0]);
    },
    _askFolderName: async function (message, value) {
        const v = await window.App.Dialog.prompt(message, value || '');
        return String(v || '').split(this.FSEP).join(' ').trim().slice(0, 40);
    },
    // 新しい順。セットを並べる所（保存したセット・他セットから追加・別のセットへ・出題するセット・番組）は、どこもこれを使う
    //   作った日の無い前のセットは一番下（前は保存したセットだけ一番上で、ほかの一覧では一番下だった）。日付を作って書き込みはしない
    //   日付が同じ・無い物どうしは、保存の番号（key。作った順に大きくなる）の新しい方から
    madeAt: (d) => (d && typeof d.createdAt === 'number' ? d.createdAt : 0),
    byNew: function (a, b) { const D = window.App.Dashboard, k = (x) => String((x && x.key) || ''); return (D.madeAt(b) - D.madeAt(a)) || (k(a) < k(b) ? 1 : k(a) > k(b) ? -1 : 0); },
    // 一覧用の情報に作った日が無いセットは、セットの中身にある作った日（保存した時の時刻）を写す。中身にも無い物は、そのまま（この画面を開いている間は読み直さない）
    _noDate: {},
    fillDates: async function (showId, meta) {
        const keys = Object.keys(meta || {}).filter(k => meta[k] && typeof meta[k].createdAt !== 'number' && !this._noDate[`${showId}/${k}`]);
        if (!keys.length) return meta;
        const up = {};
        await Promise.all(keys.map(async (k) => {
            const v = await window.db.ref(`saved_sets/${showId}/${k}/createdAt`).once('value').then(s => s.val()).catch(() => null);
            if (typeof v === 'number') { meta[k].createdAt = v; up[`${k}/createdAt`] = v; } else this._noDate[`${showId}/${k}`] = true;
        }));
        if (Object.keys(up).length) window.db.ref(`saved_sets_meta/${showId}`).update(up).catch(() => { /* 書けない時は、次に開いた時にまた写す */ });
        return meta;
    },
    // 今の並び順の比べ方
    _setCmp: function () {
        const order = this._sortKey(), byNew = this.byNew;
        const byName = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ja', { numeric: true }) || byNew(a, b);
        const FMT = ['一問一答', '択一', '並べ替え', '予想', '連想', 'パネル', '陣取りパネル', 'カード', 'スライドショー'];
        const fmtRank = (d) => { const i = FMT.indexOf(this.fmtLabel(d)); return i < 0 ? FMT.length : i; };
        return order === 'old' ? (a, b) => -byNew(a, b)
            : order === 'name' ? byName
            : order === 'format' ? (a, b) => (fmtRank(a) - fmtRank(b)) || byNew(a, b)
            : byNew;
    },
    SORTS: [['new', '新しい順'], ['old', '古い順'], ['name', '名前順'], ['format', '形式順']],
    _sortKey: function () {
        let k = this._sort;
        if (!k) { try { k = localStorage.getItem('qc_set_sort'); } catch (e) { } }
        return this.SORTS.some(s => s[0] === k) ? k : 'new';
    },
    // 並び順（新しい順・古い順・名前順・形式順）を選ぶ — 選んだ物はこの端末に覚えておく
    _sortName: function () { return this.SORTS.find(s => s[0] === this._sortKey())[1]; },
    askSort: async function () {
        const key = this._sortKey();
        const v = await window.App.Dialog.choose('', [
            ...this.SORTS.map(([value, l]) => ({ label: l, value, kind: value === key ? 'now' : 'plain' })),
            { value: null, kind: 'cancel' }
        ], { list: true, title: '並び順' });
        if (!v) return;
        this._sort = v;
        try { localStorage.setItem('qc_set_sort', v); } catch (e) { }
        this.runFilter();
    },
    // 今いる場所のすぐ下のセット（中のフォルダのセットは入れない）
    _here: function () { return (this.setsData || []).filter(it => (it.folder || '') === (this._folder || '')); },

    // 一覧の見出しと下の帯（2027-01-01 持ち主「案c」「問題を作成以外は…のなか」「セットを選択するときも位置は共通してる方が」）
    //   見出し: ‹・題名・右上に「選択」⇄「やめる」— 場所はスマホの問題一覧（#cs-screen .cs-pickbtn）と同じ。試験 saved_top が測る
    //   下の帯: 「問題を作る」と「…」。選んでいる間は同じ帯が「フォルダに入れる」「削除」（set_pick.js sync）
    //   一番上でもフォルダの中でも同じ場所。ほかの操作を足す時は「…」の openListMenu へ（一覧の上に段を足さない）
    _listHead: function (name) {
        const view = document.getElementById('saved-items-view');
        if (!view) return;
        const S = window.App.State, P = window.App.SetPick;
        const picking = !!(P && P.on), reuse = !!S.reuseRoomId;
        const head = view.querySelector('.view-header');
        const h = head.querySelector('h3'), back = head.querySelector('.header-back-btn');
        if (picking) h.innerHTML = '<span class="sp-n"></span>'; // 選んだ数（set_pick.js sync）
        else h.textContent = this._leaf(name) || '保存したセット';
        const up = this._parent(name);
        back.textContent = name ? (this._leaf(up) || '保存したセット') : 'メニュー';
        // フォルダの中では1つ上（上のフォルダか「保存したセット」）へ戻る（ほかの戻るの動き＝メニューへ、は止める）
        back.onclick = name ? (e) => { e.stopImmediatePropagation(); this._folder = up || null; this.runFilter(); this._spot(false); } : () => this.enter();
        let pick = head.querySelector('.sp-pick');
        if (!pick) {
            pick = document.createElement('button');
            pick.type = 'button';
            pick.className = 'sp-pick';
            pick.onclick = () => window.App.SetPick.toggle();
            head.appendChild(pick);
        }
        pick.textContent = window.App.SetSend.pickWord(picking);
        pick.hidden = !picking && (!P || !this._here().length || reuse); // 同じ部屋で次のセットを選んでいる間は出さない

        let bar = document.getElementById('sv-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'sv-bar';
            view.appendChild(bar);
        }
        // 同じ部屋で次のセットを選んでいる間は、並び順だけ（作る・フォルダを変えることはない 2026-12-20 16時）
        const canSort = this._here().length > 1;
        bar.hidden = reuse && !canSort;
        if (reuse) {
            bar.innerHTML = `<button type="button" class="sv-sort">並び順<small>${this._sortName()}</small></button>`;
            bar.querySelector('.sv-sort').onclick = () => this.askSort();
            return;
        }
        bar.innerHTML = `<button type="button" class="sv-make">問題を作る</button>${(this.setsData || []).length ? `<button type="button" class="sv-more" aria-label="並び順・フォルダ">${window.App.Icons.svg('dots', 22)}</button>` : ''}`;
        // フォルダの中で押したら、作ったセットは保存した時にそのフォルダへ（Creator.save の newSetFolder 2026-12-29 持ち主）
        bar.querySelector('.sv-make').onclick = () => { const f = this._folder || null; document.getElementById('menu-btn-create')?.click(); S.newSetFolder = f; };
        const more = bar.querySelector('.sv-more');
        if (more) more.onclick = () => this.openListMenu();
    },
    // 「…」— 並びはここ1か所: 見る・足す／このフォルダを直す／消す
    openListMenu: function () {
        const f = this._folder || '';
        const n = (this.setsData || []).filter(it => !f || this._under(it.folder || '', f)).length;
        const acts = {
            sort: () => this.askSort(), add: () => this.createFolder(),
            rename: () => this.renameFolder(f), move: () => this.moveFolder(f), remove: () => this.removeFolder(f),
        };
        const row = (id, icon, name, o) => this._menuRow(icon, name, `data-f="${id}"`, o);
        const ov = this._openMenu(this.esc(this._leaf(f) || '保存したセット'), `${n}セット`, [
            [this._here().length > 1 && row('sort', 'list', '並び順', { note: this._sortName() }), row('add', 'plus', 'フォルダを作る')],
            f ? [row('rename', 'type', '名前を変える'), row('move', 'folder', 'フォルダを移す')] : [],
            f ? [row('remove', 'trash', 'フォルダを削除', { danger: true })] : [],
        ]);
        ov.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => { window.App.Sheet.hide(ov); acts[b.dataset.f](); }; });
    },
    folderNames: function () {
        // 途中のフォルダ（中にフォルダだけがある物）も入れる。並びは親のすぐ下に子
        const all = new Set();
        (this.setsData || []).forEach(it => { for (let p = it.folder || ''; p; p = this._parent(p)) all.add(p); });
        const seg = (p) => p.split(this.FSEP);
        return [...all].sort((a, b) => {
            const x = seg(a), y = seg(b);
            for (let i = 0; i < Math.min(x.length, y.length); i++) { const c = x[i].localeCompare(y[i], 'ja'); if (c) return c; }
            return x.length - y.length;
        });
    },
    _setFolders: function (keys, name) {
        return this._moveSets(Object.fromEntries(keys.map(k => [k, name || ''])));
    },
    // { セットのキー: 入れるフォルダ（空なら一番上） }
    _moveSets: async function (map) {
        const showId = window.App.State.currentShowId;
        // 中身と一覧の札を1回の書き込みで一緒に送る（途中で切れても、一部だけ移ることはない）
        const up = {};
        Object.entries(map).forEach(([k, f]) => ['saved_sets', 'saved_sets_meta'].forEach(p => { up[`${p}/${showId}/${k}/folder`] = f || null; }));
        await window.db.ref().update(up);
        (this.setsData || []).forEach(it => { if (it.key in map) { if (map[it.key]) it.folder = map[it.key]; else delete it.folder; } });
        this._climb();
        this.runFilter();
    },
    // 開いているフォルダが空になったら、1つ上へ（中身の無いフォルダは作らない）
    _climb: function () {
        while (this._folder && !(this.setsData || []).some(it => this._under(it.folder, this._folder))) this._folder = this._parent(this._folder) || null;
    },
    // フォルダ old の中身（中のフォルダも）を、道のりごと to に付け替える
    _repath: function (old, to, sets) {
        const map = {};
        (sets || this.setsData || []).forEach(it => {
            if (!this._under(it.folder, old)) return;
            const rest = it.folder.slice(old.length + this.FSEP.length);
            map[it.key] = rest ? this._join(to, rest) : to;
        });
        return this._moveSets(map);
    },
    // key は1つか、選んだセットの配列（set_pick.js）。入れたら true
    pickFolder: async function (key) {
        const keys = [].concat(key);
        const data = (this.itemCache || {})[keys[0]] || {};
        const folders = keys.length > 1 ? keys.map(k => ((this.setsData || []).find(it => it.key === k) || {}).folder || '') : [data.folder || ''];
        const now = folders.every(f => f === folders[0]) ? folders[0] : '';
        // 選ぶ物（今あるフォルダ）は左揃えの行に件数つき、新しいフォルダは控えめな行、やめるは一段下（2026-12-19 持ち主 — 前は全部が同じ白文字で、金の「新しいフォルダ」だけ目立った）
        const count = (n) => (this.setsData || []).filter(it => this._under(it.folder, n)).length;
        const btns = this.folderNames().filter(n => n !== now).map(n => ({ label: this._pathText(n), value: 'f:' + n, kind: 'row', icon: 'folder', sub: `${count(n)}セット` }));
        if (now) btns.push({ label: `「${this._leaf(now)}」の中に新しいフォルダ`, value: 'sub', kind: 'add' });
        btns.push({ label: '新しいフォルダ', value: 'new', kind: 'add' });
        if (folders.some(Boolean)) btns.push({ label: 'フォルダから出す', value: 'out', kind: 'plain' });
        btns.push({ value: null, kind: 'cancel' });
        const pick = await window.App.Dialog.choose(keys.length > 1 ? `${keys.length}セット` : (data.title || '名前なし'), btns, { title: 'フォルダに入れる' });
        if (!pick) return;
        let name = '';
        if (pick === 'new' || pick === 'sub') {
            name = await this._askFolderName('新しいフォルダの名前');
            if (!name) return;
            if (pick === 'sub') name = this._join(now, name);
        } else if (pick.startsWith('f:')) name = pick.slice(2);
        await this._setFolders(keys, name);
        window.App.Ui.showToast(name ? `「${this._leaf(name)}」に入れました` : 'フォルダから出しました');
        return true;
    },
    // 「…」の「フォルダを作る」（フォルダの中で押したら、その中に）: 名前 → 入れるセットを選ぶ（空のフォルダは持てないので、1つ以上選ぶ）
    createFolder: async function () {
        const here = this._folder || '';
        const name = await this._askFolderName('新しいフォルダの名前');
        if (!name) return;
        const path = this._join(here, name);
        const keys = await this.pickSets(path);
        if (!keys || !keys.length) return;
        await this._setFolders(keys, path);
        window.App.Ui.showToast(`フォルダ「${name}」を作り、${keys.length}セットを入れました`);
    },
    // 入れるセットを選ぶ（チェックして決める）→ キーの配列 / null（やめた）
    pickSets: function (name) {
        const D = window.App.Dialog;
        D.style();
        // いま見ている場所のセットを先に
        const here = this._folder || '';
        const away = (it) => ((it.folder || '') === here ? 0 : 1);
        const sets = (this.setsData || []).filter(it => (it.folder || '') !== name).sort((a, b) => away(a) - away(b));
        return new Promise(resolve => {
            const ov = document.createElement('div');
            ov.className = 'qd-ov';
            ov.innerHTML = `
                <div class="qd-box dash-pick" role="dialog" aria-modal="true">
                    <p class="qd-title">「${this.esc(this._leaf(name))}」に入れるセット</p>
                    <div class="dp-list">${sets.map(it => `
                        <label class="dp-row"><input type="checkbox" value="${this.esc(it.key)}"><i class="ss-dot">${window.App.Icons.svg('check')}</i>
                            <span class="dp-name">${this.esc(it.title || '名前なし')}</span>
                            <small>${this.esc(it.folder ? `今「${this._leaf(it.folder)}」` : this.fmtLabel(it))}</small></label>`).join('')}</div>
                    <div class="qd-btns"><button type="button" class="qd-btn qd-cancel" data-v="no">${window.App.Dialog.cancelWord()}</button><button type="button" class="qd-btn qd-ok" data-v="ok" disabled>入れる</button></div>
                </div>`;
            const ok = ov.querySelector('[data-v="ok"]');
            const picked = () => [...ov.querySelectorAll('.dp-row input:checked')].map(c => c.value);
            const sync = () => { const n = picked().length; ok.disabled = !n; ok.textContent = n ? `${n}セットを入れる` : '入れる'; };
            ov.querySelectorAll('.dp-row input').forEach(c => { c.onchange = sync; });
            const done = (v) => { window.App.Sheet.hide(ov); resolve(v); };
            ok.onclick = () => done(picked());
            ov.querySelector('[data-v="no"]').onclick = () => done(null);
            window.App.Sheet.show(ov, () => done(null));
        });
    },
    renameFolder: async function (old) {
        if (!old) return;
        const name = await this._askFolderName('フォルダの新しい名前', this._leaf(old));
        if (!name || name === this._leaf(old)) return;
        const path = this._join(this._parent(old), name);
        this._folder = path;
        await this._repath(old, path);
        window.App.Ui.showToast('フォルダの名前を変えました');
    },
    // フォルダを中身ごと、別のフォルダの中か一番上へ
    moveFolder: async function (old) {
        if (!old) return;
        const up = this._parent(old);
        const names = this.folderNames();
        const count = (n) => (this.setsData || []).filter(it => this._under(it.folder, n)).length;
        const btns = names.filter(n => n !== up && !this._under(n, old)).map(n => ({ label: this._pathText(n), value: 'f:' + n, kind: 'row', icon: 'folder', sub: `${count(n)}セット` }));
        btns.push({ label: '新しいフォルダ', value: 'new', kind: 'add' });
        if (up) btns.push({ label: '一番上へ出す', value: 'out', kind: 'plain' });
        btns.push({ value: null, kind: 'cancel' });
        const pick = await window.App.Dialog.choose(this._leaf(old), btns, { title: 'フォルダを移す' });
        if (!pick) return;
        let to = '';
        if (pick === 'new') {
            to = await this._askFolderName('新しいフォルダの名前');
            if (!to) return;
            if (this._under(to, old)) { window.App.Ui.showToast('同じ名前のフォルダがあります'); return; }
        } else if (pick.startsWith('f:')) to = pick.slice(2);
        const path = this._join(to, this._leaf(old));
        // 移す先に同じ名前があると中身が混ざるので、移さない
        if (names.includes(path)) { window.App.Ui.showToast('移す先に同じ名前のフォルダがあります'); return; }
        this._folder = path;
        await this._repath(old, path);
        window.App.Ui.showToast(to ? `「${this._leaf(to)}」に移しました` : '一番上に移しました');
    },
    // フォルダを削除 — 中のセットごとか、フォルダだけ（中身は1つ上へ）かを、消える数を見せて選ぶ（2026-12-31 持ち主「中の問題セットもきえますよ？的なポップアップ」）
    removeFolder: async function (name) {
        if (!name) return;
        // 数は、開いた時の一覧でなく今の一覧から（別の端末で足した・移した物とずれない）。消すのは、この数に入れた物だけ
        const sets = await this._setsNow(it => this._under(it.folder, name));
        if (!sets) return;
        if (!sets.length) { this.loadItems(); return; }
        const n = sets.length;
        const subs = new Set();
        sets.forEach(it => { for (let p = it.folder; p !== name; p = this._parent(p)) subs.add(p); });
        const pub = sets.filter(it => it.isPublic).length;
        const pick = await window.App.Dialog.choose([
            `中の${subs.size ? `フォルダ${subs.size}つ・` : ''}${n}セットも消えます`,
            ...this._pubGone(pub),
        ].join('\n'), [
            { label: `フォルダと${n}セットを削除`, value: 'all', kind: 'del' },
            { label: 'フォルダだけ削除（セットは残す）', value: 'only', kind: 'plain' },
            { value: null, kind: 'cancel' },
        ], { title: `「${this._leaf(name)}」を削除` });
        if (pick === 'all') await this.removeItems('saved_sets', sets.map(it => it.key), `${n}セットを削除`);
        if (pick !== 'only') return;
        try {
            await this._online();
            await this._repath(name, this._parent(name), sets); // 中にいた時は、空になったフォルダから1つ上へ（_climb）
            window.App.Ui.showToast('フォルダだけ削除しました');
        } catch (e) { this._failed('削除できませんでした', e); }
    },

    renameItem: async function (key, type) {
        const path = (type === 'set') ? 'saved_sets' : 'saved_programs';
        const data = this.itemCache[key];
        const oldTitle = data.title || "";
        const newTitle = await window.App.Dialog.prompt('新しい名前', oldTitle);

        if (newTitle && newTitle !== oldTitle) {
            const showId = window.App.State.currentShowId;
            window.db.ref(`${path}/${showId}/${key}/title`).set(newTitle).then(() => {
                if (type === 'set') window.db.ref(`saved_sets_meta/${showId}/${key}/title`).set(newTitle);
                window.App.Ui.showToast("名前を変更しました");
                this.loadItems();
            });
        }
    },

    startInlineRename: function (el, key, type) {
        const data = this.itemCache[key];
        const oldTitle = data ? (data.title || "") : "";

        // Prevent recursive input
        if (el.querySelector('input')) return;

        // Save original click handler to restore it later
        const originalOnclick = el.onclick;
        el.onclick = null; // Disable click while editing to prevent re-triggering

        el.innerHTML = `<input type="text" id="inline-title-input" value="${oldTitle}" style="width:100%; box-sizing:border-box; padding:6px; border-radius:4px; border:1px solid #c9a24a; background:#222; color:#fff; font-size:1em; outline:none;">`;
        const input = document.getElementById('inline-title-input');

        // Prevent click bubble bubbling up to overlay close
        input.onclick = (e) => e.stopPropagation();

        input.focus();

        const save = () => {
            const newTitle = input.value.trim();
            if (newTitle && newTitle !== oldTitle) {
                const path = (type === 'set') ? 'saved_sets' : 'saved_programs';
                const showId = window.App.State.currentShowId;
                window.db.ref(`${path}/${showId}/${key}/title`).set(newTitle).then(() => {
                    if (type === 'set') window.db.ref(`saved_sets_meta/${showId}/${key}/title`).set(newTitle);
                    window.App.Ui.showToast("名前を変更しました");
                    this.loadItems(); // Refresh background list

                    // Restore header with new title
                    el.innerHTML = `${newTitle} <i class="fas fa-pen" style="font-size:0.7em; margin-left:8px; opacity:0.7;"></i>`;
                    el.onclick = () => this.startInlineRename(el, key, type); // Restore handler with new context/closure if needed, or simply reuse the pattern
                });
            } else {
                // Revert
                el.innerHTML = `${oldTitle} <i class="fas fa-pen" style="font-size:0.7em; margin-left:8px; opacity:0.7;"></i>`;
                el.onclick = () => this.startInlineRename(el, key, type);
            }
        };

        input.onblur = save;
        input.onkeydown = (e) => {
            if (e.key === 'Enter') {
                input.blur();
            }
        };
    },

    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },

    openItemMenu: function (key, type) {
        this._spot(true);
        // 選んだ時のフォルダを覚えておく — 同じ部屋で別のセットに切り替える時に、そのフォルダから開く（前は一番上の一覧に戻った 2026-12-26 朝）
        window.App.State.lastSetFolder = this._folder || null;
        try { sessionStorage.setItem('qcLastSetFolder', this._folder || ''); } catch (e) { /* noop */ } // リハーサルは開き直すので残す
        // Close existing if open
        const existing = document.getElementById('item-menu-modal');
        if (existing) existing.remove();

        const data = this.itemCache[key];
        if (!data) return;

        const isSet = (type === 'set');

        // The list can render from the lightweight saved_sets_meta summary
        // before the full saved_sets fetch (with .questions) resolves —
        // start/edit/copy/test all need the full data, so block just this
        // brief window rather than let them silently act on an incomplete
        // item (delete doesn't need .questions, but keeping this uniform
        // is simpler and the full fetch is normally only a beat behind).
        if (isSet && !Array.isArray(data.questions)) {
            // 中身はここで読む（一覧では読まない）。続けて押しても読みは1回
            if (this._opening === key) return;
            this._opening = key;
            const slow = setTimeout(() => window.App.Ui.showToast('読み込み中'), 400);
            this.ensureSet(key).then(full => {
                clearTimeout(slow); this._opening = null;
                // 開けたら「読み込み中」は消す（セットの小窓の上に残って重なっていた 2026-12-26 朝）
                document.querySelectorAll('#toast-container .toast-msg').forEach(el => { if (el.textContent === '読み込み中') el.remove(); });
                if (!full) { window.App.Ui.showToast('セットが見つかりません'); this.loadItems(); return; }
                this.openItemMenu(key, type);
            }).catch(() => { clearTimeout(slow); this._opening = null; window.App.Ui.showToast('読み込めませんでした'); });
            return;
        }

        const title = this.esc(data.title || '名前なし');

        // Actions
        // Start
        const startAction = isSet
            ? `window.App.Dashboard.quick('${key}')`
            : `window.App.Dashboard.quickProg('${key}')`;

        // Edit 
        const editAction = isSet
            ? `window.App.Dashboard.transitionToCreator('${key}')`
            : `window.App.ProgConfig.loadProgramForDashboard(window.App.Dashboard.itemCache['${key}'])`;

        // Copy
        const copyAction = isSet
            ? `window.App.Dashboard.copySet('${key}')`
            : `window.App.Dashboard.copyProg('${key}')`;

        // Delete
        const delPath = isSet ? 'saved_sets' : 'saved_programs';
        const delAction = `window.App.Dashboard.del('${delPath}', '${key}')`;

        // Test
        const testAction = `window.App.Dashboard.testItem('${key}', '${type}')`;

        // 下から出る操作のシート — 全部同じ形の行（「スタート」だけ金にすると誘導になる 2027-01-01 持ち主）
        const I = (n) => window.App.Icons.svg(n, 20);
        const close = "window.App.Sheet.hide(document.getElementById('item-menu-modal'))"; // 下へしまう動き
        const kind = isSet ? `セット・${(data.questions || []).length}問` : `番組・${(data.playlist || []).length}セット`;
        // 「同じ部屋で次へ」でセットを選んでいる間は、スタートだけ（テストプレイ・編集・削除は今は要らない）
        const reuse = window.App.State.reuseRoomId;
        //   テストプレイの部屋（TEST-…）でも同じ（前はテストの時だけ編集・削除まで並んだ 2026-12-20 16時）
        const sameRoom = reuse ? String(reuse).replace(/[<>&"']/g, '') : '';
        // 未完成の問題があるセットは、スタート・リハーサルを出さず「直す」だけ（前は押せてから止められた 2026-12-24 確認 9）
        const badN = isSet && window.App.QuizCheck ? window.App.QuizCheck.incompleteIn(data.questions || []).length : 0;
        // 行の並びはここ1か所: 遊ぶ／直す／しまう・渡す／消す。間は細い線（2027-01-01 持ち主 はい。試験 set_menu）
        const row = (icon, name, act, o) => this._menuRow(icon, name, `onclick="${act}"`, o);
        const pub = isSet && window.App.PublicSets && !window.__isTrial;
        const groups = [
            badN ? [row('pencil', `未完成${badN}問を直す`, `${editAction}; ${close}`)]
                : [row('play', 'スタート', `${startAction}; ${close}`), row('flask', 'リハーサル', `${testAction}; ${close}`)],
            [row('pencil', '編集する', `${editAction}; ${close}`),
                row('type', '名前を変える', `${close}; window.App.Dashboard.renameItem('${key}', '${type}')`)],
            [row('copy', '複製する', `${copyAction}; ${close}`),
                isSet && row('folder', 'フォルダに入れる', `${close}; window.App.Dashboard.pickFolder('${key}')`, { note: this.esc(this._leaf(data.folder)) }),
                pub && data.isPublic && row('globe', '公開をやめる', `window.App.PublicSets.unpublish('${key}').then(() => window.App.Dashboard.loadItems()); ${close}`, { note: '公開中' }),
                pub && !data.isPublic && window.App.PublicSets.kindOk(data) && row('globe', '公開する', `${close}; window.App.PublicSets.publish('${key}').then(ok => ok && window.App.Dashboard.loadItems())`)],
            [row('trash', '削除する', `${delAction}; ${close}`, { danger: true })],
        ];
        this._openMenu(title, kind, groups, !sameRoom ? '' : badN ? `<button type="button" class="im-start" onclick="${editAction}; ${close}">${I('pencil')}<span>未完成${badN}問を直す</span></button>`
            : `<button type="button" class="im-start" onclick="${startAction}; ${close}">${I('play')}<span>スタート</span></button>`);
    },
    // 下から出る操作のシートの形（セットのメニューと、一覧の「…」で同じ）。title は esc 済み、groups は行のまとまり（間は細い線）
    _menuRow: function (icon, name, attr, o = {}) {
        return `<button type="button" class="im-row${o.danger ? ' im-danger' : ''}" ${attr}>${window.App.Icons.svg(icon, 20)}<span>${name}</span>${o.note ? `<small class="im-note">${o.note}</small>` : ''}</button>`;
    },
    _openMenu: function (title, kind, groups, only) {
        document.getElementById('item-menu-modal')?.remove();
        const ov = document.createElement('div');
        ov.id = 'item-menu-modal';
        ov.className = 'im-ov';
        ov.innerHTML = `
                <div class="im-box" role="dialog" aria-label="${title}">
                    <div class="im-head">
                        <div class="im-title-wrap"><div class="im-title">${title}</div><div class="im-kind">${kind}</div></div>
                        <button type="button" class="im-close" aria-label="閉じる">${window.App.Icons.svg('wrong', 18)}</button>
                    </div>
                    ${only || `<div class="im-list">${groups.map(g => g.filter(Boolean)).filter(g => g.length).map(g => `<div class="im-group">${g.join('')}</div>`).join('')}</div>`}
                </div>`;
        ov.querySelector('.im-close').onclick = () => window.App.Sheet.hide(ov);
        document.body.appendChild(ov);
        window.App.Sheet.show(ov);
        return ov;
    },

    // Quick Start: セットを直接スタジオに送る
    quick: function (key) {
        const showId = window.App.State.currentShowId;
        if (!showId) { window.App.Ui.showToast('エラー: IDが未設定です。ページを再読み込みしてください。'); return; }
        // 「スタート準備中」のお知らせは、すぐ待合室に変わるので出さない（遊び方の上に重なっていた）
        window.db.ref(`saved_sets/${showId}/${key}`).once('value', snap => {
            const data = snap.val();
            if (!data) { window.App.Ui.showToast('エラー: セットデータが見つかりません'); return; }
            if (!window.App.Studio || !window.App.Studio.quickStart) { window.App.Ui.showToast('エラー: Studio未初期化'); return; }
            if (!(data.questions || []).length) { window.App.Dialog.alert('問題が0問のセット'); return; }
            window.App.Studio.quickStart(data);
        }).catch(err => {
            window.App.Ui.showToast('Firebase読み込みエラー: ' + (err.message || err.code));
        });
    },


    // Quick Start: プログラムを直接スタジオに送る
    quickProg: async function (key) {
        try {
            if (this.itemCache && this.itemCache[key]) {
                const data = this.itemCache[key];
                if (await window.App.Dialog.confirm(`番組構成「${data.title}」をすぐに開始しますか？`, { ok: '開始する' })) {
                    if (window.App.Studio && window.App.Studio.quickStartProg) {
                        window.App.Studio.quickStartProg(data);
                    } else {
                        window.App.Dialog.alert("エラー: スタジオ機能が読み込まれていません。");
                    }
                }
                return;
            }
            window.db.ref(`saved_programs/${window.App.State.currentShowId}/${key}`).once('value', async snap => {
                const data = snap.val();
                if (data && await window.App.Dialog.confirm(`番組構成「${data.title}」をすぐに開始しますか？`, { ok: '開始する' })) {
                    window.App.Studio.quickStartProg(data);
                }
            });
        } catch (e) {
            window.App.Dialog.alert("起動エラー: " + e.message);
            console.error(e);
        }
    },

    // コピーの名前 — 印は後ろに付ける（名前順で元のすぐ下に並ぶ。前は頭に【コピー】で一番上へ行き見失った 2026-12-29 持ち主）
    //   同じ名前が既にあれば（コピー2）（コピー3）…。コピーをさらにコピーしても（コピー）（コピー）と重ねない
    copyTitle: function (title, taken) {
        const base = String(title || '').replace(/（コピー\d*）$/, '');
        const used = new Set((taken || []).map(t => String(t || '')));
        for (let n = 1; ; n++) {
            const t = `${base}（コピー${n > 1 ? n : ''}）`;
            if (!used.has(t)) return t;
        }
    },

    copySet: function (key) {
        const showId = window.App.State.currentShowId;
        window.db.ref(`saved_sets/${showId}/${key}`).once('value', snap => {
            const data = snap.val();
            if (!data) return;

            const newData = window.App.PublicSets.plain(data); // 公開の印は写さない（コピーは公開していない）
            newData.title = this.copyTitle(newData.title, (this.setsData || []).map(d => d.title));
            newData.createdAt = Date.now();

            const newKey = window.db.ref(`saved_sets/${showId}`).push().key;
            // 写真の多いセットは送るのに時間がかかる — 終わるまで知らせ、失敗も画面に出す（前は何も出なかった 2026-12-26）
            window.App.Ui.showToast('コピーしています…');
            const t0 = Date.now();
            const slow = setInterval(() => window.App.Ui.showToast(`コピーしています… ${Math.round((Date.now() - t0) / 1000)}秒`), 2500);
            window.db.ref(`saved_sets/${showId}/${newKey}`).set(newData).then(() => {
                clearInterval(slow);
                window.db.ref(`saved_sets_meta/${showId}/${newKey}`).set(this.buildSetMeta(newData));
                window.App.Ui.showToast("セットをコピーしました");
                this.loadItems();
                this.updateFlowProgress();
            }).catch(e => {
                clearInterval(slow);
                window.App.Dialog.alert('コピーできませんでした。\n原因: ' + ((e && (e.code || e.message)) || e));
            });
        });
    },

    copyProg: function (key) {
        const showId = window.App.State.currentShowId;
        window.db.ref(`saved_programs/${showId}/${key}`).once('value', snap => {
            const data = snap.val();
            if (!data) return;

            const newData = JSON.parse(JSON.stringify(data));
            newData.title = this.copyTitle(newData.title, (this.progsData || []).map(d => d.title));
            newData.createdAt = Date.now();

            const newKey = window.db.ref(`saved_programs/${showId}`).push().key;
            window.db.ref(`saved_programs/${showId}/${newKey}`).set(newData).then(() => {
                window.App.Ui.showToast("番組構成をコピーしました");
                this.loadItems();
            });
        });
    },

    testItem: async function (key, type) {
        const data = this.itemCache && this.itemCache[key];
        if (!data) return;
        if (type === 'set' && !(data.questions || []).length) { window.App.Dialog.alert('問題が0問のセット'); return; }
        // 未完成の問題があるセットはテストプレイもできない
        if (type === 'set' && data.questions && window.App.QuizCheck) {
            const bad = window.App.QuizCheck.incompleteIn(data.questions);
            if (bad.length) {
                window.App.Dialog.alert(`未完成の問題があるため、このセットは出題できません。\n問題作成で完成させてください。\n\n${window.App.QuizCheck.describe(bad)}`);
                return;
            }
        }

        const count = await window.App.Dialog.number('解答者の人数（1〜8人）', '2', { title: 'リハーサル', ok: '始める', min: 1, max: 8 });
        if (count === null) return;

        const isSet = (type === 'set');
        const testId = `TEST-${Math.floor(Math.random() * 9000) + 1000}`;
        const baseUrl = window.location.origin + window.location.pathname;
        const sid = encodeURIComponent(window.App.State.currentShowId || '');
        // 保存したセットから始めたら、終えた時にそのセットの作る画面へ戻す（set=… 2026-12-29 持ち主「リハの内容を踏まえて直したい」）
        const from = isSet && key ? `&set=${encodeURIComponent(key)}` : '';
        const hostUrl = `${baseUrl}?${isSet ? 'testHost' : 'testProg'}=${testId}&tp=${count}&sid=${sid}${from}`;
        // 新しいタブは開かず、この画面のままテストに入る（スマホでどのタブか分からなくならないように）
        const dbPath = isSet ? `test_sets/${testId}` : `test_programs/${testId}`;
        window.App.Ui.showToast('リハーサルを準備中');
        window.db.ref(dbPath).set(data).then(() => { window.location.href = hostUrl; }).catch(err => {
            window.App.Dialog.alert('リハーサルを始められませんでした: ' + err.message);
        });
    },

    // 一覧の行を左へずらすと「削除」が出る（問題の一覧と同じ）。押すとすぐ消して「元に戻す」
    swipeDelete: function (row, onDelete) {
        const slide = row.querySelector('.item-slide');
        const btn = row.querySelector('.item-del');
        if (!slide || !btn) return;
        if (window.App.State.reuseRoomId) { btn.remove(); return; } // 同じ部屋で次のセットを選んでいる間は削除を出さない
        const W = 88;
        let x0 = null, y0 = 0, dx = 0, lock = null, base = 0;
        const set = (x, anim) => {
            slide.style.transition = btn.style.transition = anim ? 'transform 0.2s ease-out, width 0.2s ease-out' : 'none';
            slide.style.transform = x ? `translateX(${-x}px)` : '';
            btn.style.width = x + 'px';
        };
        const close = () => { row.classList.remove('item-open'); set(0, true); };
        row._closeSwipe = close;
        slide.addEventListener('touchstart', (e) => {
            const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; dx = 0; lock = null;
            base = row.classList.contains('item-open') ? W : 0;
            // ほかの行で開いている「削除」は閉じる
            document.querySelectorAll('.item-open').forEach(r => { if (r !== row && r._closeSwipe) r._closeSwipe(); });
        }, { passive: true });
        slide.addEventListener('touchmove', (e) => {
            if (x0 === null) return;
            const t = e.touches[0]; dx = t.clientX - x0;
            if (lock === null && (Math.abs(dx) > 8 || Math.abs(t.clientY - y0) > 8)) lock = Math.abs(dx) > Math.abs(t.clientY - y0) ? 'x' : 'y';
            if (lock !== 'x') return;
            e.preventDefault();
            set(Math.max(0, Math.min(W * 1.4, base - dx)), false);
        }, { passive: false });
        slide.addEventListener('touchend', () => {
            if (x0 === null) return;
            x0 = null;
            if (lock !== 'x') return;
            const open = base - dx > W / 2;
            row.classList.toggle('item-open', open);
            set(open ? W : 0, true);
            row._swiped = Date.now(); // ずらした直後のタップで操作シートを開かない
        });
        // 開いている時に行を押したら閉じるだけ
        row.addEventListener('click', (e) => {
            if (e.target.closest('.item-del')) return;
            if (row.classList.contains('item-open') || Date.now() - (row._swiped || 0) < 400) { e.stopImmediatePropagation(); e.preventDefault(); close(); }
        }, true);
        btn.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); onDelete(); });
    },

    // ---- 消す・元に戻す ----
    //   1つずつ・フォルダごと、どれもここを通る（ほかの所で消さない。試験 dev/tests/folder_delete.js）
    PUB_GONE: '「みんなのセット」からも',
    PUT_MAX: 14 * 1024 * 1024, // 1回で送れる大きさ（Firebase は16MBまで）
    // 1つの物が書いてある、自分の場所の全部。セットの置き場所を増やしたら、ここに足す（公開の写しは public_sets.js の copies）
    _homes: function (path, key) {
        const id = window.App.State.currentShowId;
        return (path === 'saved_sets' ? ['saved_sets', 'saved_sets_meta'] : [path]).map(r => `${r}/${id}/${key}`);
    },
    // 消す前に聞く時の、公開中の分の1行（無ければ空）
    _pubGone: function (n) { return n ? [`${this.PUB_GONE}${n}セット消えます`] : []; },
    // 今の一覧（画面に出ている物でなく）から want に合うセット。読めなければ知らせて null
    _setsNow: async function (want) {
        try {
            await this._online();
            const list = await this._get(`saved_sets_meta/${window.App.State.currentShowId}`);
            return Object.entries(list || {}).map(([key, m]) => ({ ...m, key })).filter(want);
        } catch (e) { this._failed('読み込めませんでした', e); return null; }
    },
    // つながっていない時は待たずにやめる（あとでつながった時に、知らないうちに消えるのを防ぐ）
    _online: async function () {
        if (await this._get('.info/connected') === false) throw Object.assign(new Error('offline'), { code: 'offline' });
    },
    _get: (path) => window.db.ref(path).once('value').then(s => s.val()),
    // データベースの決まりで断られたか
    denied: (e) => /permission/i.test(String((e && (e.code || e.message)) || '')),
    _failed: function (text, e) {
        console.error('dashboard', e);
        const why = this.denied(e) ? '許可がありません' : e && e.code === 'public' ? '「みんなのセット」に公開中' : (e && (e.code || e.message)) || e;
        window.App.Ui.showToast(e && e.code === 'offline' ? '通信が切れています' : `${text}（${why}）`);
    },
    // 全部の場所から1回の書き込みで消す（途中で切れても、一部だけ消えることはない）。返すのは [キー, 場所, 中身]
    _drop: async function (path, keys) {
        await this._online();
        const P = window.App.PublicSets;
        const own = await Promise.all(keys.map(k => Promise.all(this._homes(path, k).map(async (p) => [k, p, await this._get(p)]))));
        // 公開の写しは、今読んだ中身に公開の印がある物だけ見に行く（公開していないセットは、公開の場所が読めなくても消せる）
        const pub = own.filter(xs => path === 'saved_sets' && P.isOn(...xs.map(x => x[2]))).map(xs => xs[0][0]);
        // 公開の場所に触れない時は、何も消さない（自分のセットだけ消えて、写しが残るのを防ぐ）
        const shut = (e) => { throw pub.length && this.denied(e) ? Object.assign(new Error('public'), { code: 'public' }) : e; };
        const copies = await Promise.all(pub.map(async (k) => (await P.copies(k)).map(([p, v]) => [k, p, v]))).catch(shut);
        const was = own.concat(copies).flat().filter(x => x[2] !== null); // 無い場所は書かない（決まりで全部が断られる）
        if (was.length) await window.db.ref().update(Object.fromEntries(was.map(x => [x[1], null]))).catch(shut);
        return was;
    },
    // 消した物を戻す。1セットは必ず1回の書き込みで（中身だけ・一覧だけ戻ることはない）。大きい時だけ分ける。戻した分は was から抜く
    _putBack: async function (was) {
        while (was.length) {
            const up = {}, done = new Set();
            let size = 0;
            for (const k of new Set(was.map(x => x[0]))) {
                const mine = was.filter(x => x[0] === k);
                size += this.dataSize(mine);
                if (done.size && size > this.PUT_MAX) break;
                mine.forEach(([, p, v]) => { up[p] = window.App.PublicSets.forPutBack(p, v); });
                done.add(k);
            }
            await this._online();
            await window.db.ref().update(up);
            was.splice(0, was.length, ...was.filter(x => !done.has(x[0])));
        }
    },
    // 消して、6秒「元に戻す」を出す。消えたら true
    removeItems: async function (path, keys, text) {
        if (this._dropping || !keys.length) return false;
        this._dropping = true;
        const slow = setTimeout(() => window.App.Ui.showToast('削除中…'), 400);
        try {
            const was = await this._drop(path, keys);
            const from = this._folder;
            ['setsData', 'progsData'].forEach(f => { if (this[f]) this[f] = this[f].filter(it => !keys.includes(it.key)); });
            this._climb();
            const at = this._folder;
            this.loadItems();
            const undo = async () => {
                try { await this._putBack(was); if (this._folder === at) this._folder = from; } catch (e) {
                    this._failed('元に戻せませんでした', e);
                    this._undoBar(`${new Set(was.map(x => x[0])).size}件がまだ消えたまま`, undo);
                }
                this.loadItems();
            };
            this._undoBar(text, undo);
            return true;
        } catch (e) {
            this._failed('削除できませんでした', e);
            return false;
        } finally {
            clearTimeout(slow);
            this._dropping = false;
        }
    },
    // 行を左へずらした「削除」— すぐ消す（公開中のセットは「みんなのセット」からも消えるので、確かめる）
    delWithUndo: function (path, key) {
        const item = (this.itemCache || {})[key] || {};
        if (path === 'saved_sets' && item.isPublic) return this.del(path, key);
        const t = String(item.title || '名前なし');
        return this.removeItems(path, [key], `「${t.slice(0, 12)}${t.length > 12 ? '…' : ''}」を削除`);
    },
    // メニューの「削除する」— 確かめてから
    del: async function (path, key) {
        const item = (this.itemCache || {})[key] || {};
        const t = String(item.title || '名前なし');
        if (!(await window.App.Dialog.confirm(path === 'saved_sets' && item.isPublic ? `本当に削除しますか？\n${this.PUB_GONE}消えます` : '本当に削除しますか？', { ok: '削除する', danger: true }))) return false;
        return this.removeItems(path, [key], `「${t.slice(0, 12)}${t.length > 12 ? '…' : ''}」を削除`);
    },

    // 「選択」した物をまとめて（set_pick.js。2027-01-01 持ち主「選択したら、削除もあってもいい」）— いくつ消えるかを見せて、確かめてから。消えたら true
    //   数は今の一覧から（フォルダを削除と同じ）。消すのは、この数に入れた物だけ。from は押したボタン（続けて押しただけで決まらないように）
    removePicked: async function (keys, from) {
        const sets = await this._setsNow(it => keys.includes(it.key));
        if (!sets) return false;
        if (!sets.length) { this.loadItems(); return true; } // 別の端末で、もう全部消えていた
        const text = `${sets.length}セットを削除`;
        if (!(await window.App.Dialog.confirm(['本当に削除しますか？', ...this._pubGone(sets.filter(it => it.isPublic).length)].join('\n'), { title: text, ok: '削除する', danger: true, from }))) return false;
        return this.removeItems('saved_sets', sets.map(it => it.key), text);
    },

    // 画面の下に6秒「元に戻す」— 削除（パネルにまとめて入れた時も。panel_board.js）
    _undoBar: function (text, undo) {
        let bar = document.getElementById('sv-undo');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'sv-undo';
            bar.className = 'sv-undo hidden';
            bar.innerHTML = '<span></span><button type="button">元に戻す</button>';
            document.body.appendChild(bar);
        }
        bar.querySelector('span').textContent = text;
        window.App.Sheet.bar(bar, true);
        window.App.Ui.followFoot(bar);
        document.getElementById('saved-items-view').classList.add('sv-tail'); // 帯の分の余白。帯が消えても、開き直すまで残す（一番下で消した時に、行が下へずれない）
        clearTimeout(this._svUndoT);
        this._svUndoT = setTimeout(() => window.App.Sheet.bar(bar, false), 6000);
        bar.querySelector('button').onclick = () => {
            window.App.Sheet.bar(bar, false);
            clearTimeout(this._svUndoT);
            return undo();
        };
    },

    openEditMenuInSheet: function (key) {
        const data = (this.itemCache && this.itemCache[key]) ? this.itemCache[key] : null;
        if (!data) {
            console.error("Dashboard: itemCache data not found for", key);
            return;
        }

        const modal = document.querySelector('#item-menu-modal .design-modal-content');
        if (!modal) return;

        const titleEl = modal.querySelector('.item-menu-title');
        const bodyEl = modal.querySelector('.item-menu-body');

        if (!titleEl || !bodyEl) return;

        // Feedback toast
        if (window.App.Ui && window.App.Ui.showToast) {
            window.App.Ui.showToast("編集メニューに切り替えます");
        }

        // Update Title with Back Button
        titleEl.innerHTML = `
            <button onclick="window.App.Dashboard.openItemMenu('${key}', 'set')" style="background:none; border:none; color:#c9a24a; font-size:0.8em; cursor:pointer; padding:0 10px 0 0; display:flex; align-items:center; opacity:0.8; transition:0.2s; flex-shrink:0;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.8'">戻る</button>
            <span>編集メニュー</span>
        `;
        titleEl.onclick = null;
        titleEl.style.cursor = 'default';

        // Update Body with Edit Options
        bodyEl.innerHTML = `
            <button class="item-menu-btn" onclick="window.App.Dashboard.transitionToCreator('${key}'); document.getElementById('item-menu-modal').remove()">
                <i class="fas fa-edit" style="color:#64b5f6;"></i><span>問題作成</span>
            </button>
        `;
    },

    transitionToCreator: function (key) {
        const data = this.itemCache ? this.itemCache[key] : null;
        if (window.App.Creator && window.App.Creator.loadSet) {
            window.App.Creator.loadSet(key, data);
        }
    },

    openEditMenu: function (key) {
        this.openEditMenuInSheet(key);
    },

    _showEditModal: function () {
    }
};

// 互換性ブリッジ
window.initCreatorMode = () => window.App.Creator.init();
window.loadSetForEditing = (k, i) => window.App.Creator.loadSet(k, i);
window.startRoom = () => window.App.Studio.startRoom();
window.quickStartSet = (d) => window.App.Studio.quickStart(d);
window.enterDashboard = () => window.App.Dashboard.enter();

document.addEventListener('DOMContentLoaded', () => {
    window.App.init();
});


/* =========================================================
 * 文字量に合わせて縦に伸びる入力欄（textarea.grow-ta）
 *   問題文・答え・選択肢などの1行の欄で、長い文が隠れないように。
 *   Enter は改行せず次の欄へ（creator_mobile.js onKeyDown）。
 *   PCのモニター型プレビューの中（スマホ以外）は、今まで通り1行のまま。
 * =======================================================*/
window.App.GrowText = {
    oneLine: function (el) {
        const M = window.App.CreatorMobile;
        const mobile = M && M.isMobile && M.isMobile();
        // PCでも、連想のヒント・多答・並べ替えの行（.row-input）は長い文を折り返して全部見せる（切れて読めなかった）
        // パネルの表・問題文・裏（.pb-row）も同じ — 長い問題文が1行で切れていた（2026-12-26 持ち主「全文見たい」）
        return !mobile && !!el.closest('#creator-monitor-preview') && !el.classList.contains('row-input') && !el.closest('.pb-row');
    },
    fit: function (el) { this.fitMany(el ? [el] : []); },
    fitAll: function (root) { this.fitMany([...(root || document).querySelectorAll('textarea.grow-ta')]); },
    // まとめて縮める → まとめて測る → まとめて高さを入れる
    //   （前は1つずつ書いて測っていて、49マスのパネルをPCで開くと欄の数だけ画面全体を並べ直し、10秒以上固まっていた 2026-12-31 持ち主「3つとも直して」）
    fitMany: function (els) {
        const list = els.filter(el => el && el.isConnected).map(el => ({ el, one: this.oneLine(el), seen: !!el.offsetParent }));
        list.forEach(({ el, one }) => { if (one) { el.setAttribute('wrap', 'off'); el.style.removeProperty('height'); } else el.removeAttribute('wrap'); });
        const fit = list.filter(x => !x.one && x.seen); // 見えていない時は、見えた時に合わせる
        if (!fit.length) return;
        // 測る間に欄が一瞬縮むと、外側の巻き位置がずれて書くたびに画面が動いていた — 位置を覚えて戻す
        const keep = new Map();
        fit.forEach(({ el }) => { for (let p = el.parentElement; p && !keep.has(p); p = p.parentElement) keep.set(p, p.scrollTop); });
        const wy = window.scrollY;
        fit.forEach(({ el }) => el.style.setProperty('height', 'auto', 'important'));
        fit.forEach(x => { x.h = x.el.scrollHeight; });
        const M = window.App.CreatorMobile;
        const pc = !(M && M.isMobile && M.isMobile());
        fit.forEach(({ el, h }) => {
            if (h > 0) el.style.setProperty('height', h + 'px', 'important');
            // PCのプレビューの行は高さを分け合うので、折り返した行だけ文字の分まで広げる
            const row = pc ? el.closest('#creator-monitor-preview .assoc-row, #creator-monitor-preview .multi-row, #creator-monitor-preview .sort-row') : null;
            if (row) row.style.minHeight = h > 30 ? `${h + 10}px` : '';
        });
        keep.forEach((y, p) => { if (y && p.scrollTop !== y) p.scrollTop = y; });
        if (window.scrollY !== wy) window.scrollTo(window.scrollX, wy);
    },
    init: function () {
        if (this._on) return;
        this._on = true;
        document.addEventListener('input', (e) => { if (e.target && e.target.matches && e.target.matches('textarea.grow-ta')) this.fit(e.target); }, true);
        document.addEventListener('focusin', (e) => { if (e.target && e.target.matches && e.target.matches('textarea.grow-ta')) this.fit(e.target); }, true);
        let t = null;
        const later = () => { if (t) return; t = requestAnimationFrame(() => { t = null; this.fitAll(document.getElementById('creator-view') || document); this.fitAll(document.getElementById('cm-sheet')); }); };
        const watch = (id) => { const el = document.getElementById(id); if (el) new MutationObserver(later).observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] }); };
        watch('creator-view'); watch('cm-sheet');
        window.addEventListener('resize', later);
        later();
    },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => window.App.GrowText.init()); else window.App.GrowText.init();
