/* =========================================================
 * rank_pick.js — 順位予想（2026-12-14 持ち主の指示で新しいゲーム）
 *
 *   中身は並べ替え（type: 'sort'）の形をそのまま使う。
 *     q.c       … 候補（混ぜて出す — host_studio.js shuffleQuestions）
 *     q.correct … 当たり（上位◯位）の記号を順位の順に（例 'CAD'）。候補より少ない
 *     q.rp      … 'order' 前の順位モード（上位◯位を順番通りに当てる。3連単・馬単・ランキング当て）
 *                 'set'   前の顔ぶれモード（上位◯位に入るものを順不同で当てる。3連複・馬連・複勝）
 *                 'hb'    ヒット＆ブローモード（位置まで合えばヒット、入っていればブロー。当てるまで何回でも）
 *                 'bet'   予想（2026-12-19 持ち主の指示で 順位・顔ぶれ・馬券 を1つのタブに。違いは選べる券種だけ）
 *     q.bets    … 予想で選べる券種（BETS の key の配列）。1つなら問題で決まり、2つ以上なら解答者が選ぶ（選んだ券種は players/…/rpBet）
 *                 順位＝上位◯位を順番通り（3つなら3連単）、顔ぶれ＝順不同（3つなら3連複）。◯は当たりにチェックした数
 *                 前の形: rp 'order' → 順位だけ、'set' → 顔ぶれだけ、'bet' で q.bet → その1つ、q.bet 無し → 全部（betsOf）
 *                 点は券種ごと（ルール › 正解）。配当（rpPay 'on'）なら、同じ券種で当たった人が少ないほど点が上がる
 *   作る画面: 候補を書き、当たりを上から順に右の四角でチェック（チェックした数が「上位◯位」）
 *   解答者: 候補を押して上位◯位の枠を埋めて「決定」。ヒット＆ブローは当てるまで送り直す（回数が少ない人が上）
 *   判定・正解表示は並べ替えと同じ道（isCorrect だけここ）
 * =======================================================*/
window.App = window.App || {};

App.RankPick = {
    // 遊び方（ルールの見出し・作る画面のタブ）。予想 は前の 順位・顔ぶれ・馬券 をまとめた物
    // 2026-12-27 持ち主の指示で「予想」の中を 競馬・ルーレット・ヒット＆ブロー に（競馬は前の「予想」）
    MODES: [['bet', '競馬'], ['rl', 'ルーレット'], ['hb', 'ヒット＆ブロー']],
    modeOf: function (q) { return !q || !q.rp ? null : q.rp === 'hb' ? 'hb' : q.rp === 'rl' ? 'rl' : 'bet'; },
    // 券種 — JRAの8つ（2026-12-27 持ち主「予想を競馬にするなら、ちゃんと競馬に則って」）
    //   [key, 名前, 選ぶ数, 着順どおりか, 当たりに要る上位の数, 中身, 売る頭数（候補の数）, 払戻率]
    //   3連複・3連単の数（0）は当たりにチェックした数（前の「顔ぶれ」「順位」。3つなら3連複・3連単、それ以外は前のセットの形）
    //   複勝は8頭以上で3着まで・7頭以下で2着まで。枠連は9頭から（枠番は頭数から振る — wakuOf）
    BETS: [
        ['tan', '単勝', 1, true, 1, '1着', 2, 0.8],
        ['fuku', '複勝', 1, false, 3, '3着以内', 5, 0.8],
        ['waku', '枠連', 2, false, 2, '1・2着の枠番（順不同）', 9, 0.775],
        ['umaren', '馬連', 2, false, 2, '1・2着（順不同）', 3, 0.775],
        ['wide', 'ワイド', 2, false, 3, '2頭とも3着以内', 4, 0.775],
        ['umatan', '馬単', 2, true, 2, '1・2着（着順どおり）', 3, 0.75],
        ['trio', '3連複', 0, false, 0, '', 4, 0.75],
        ['tri', '3連単', 0, true, 0, '', 4, 0.725]
    ],
    // N … 3連複・3連単で当てる数（当たりにチェックした数）、H … 頭数（候補の数。複勝の着の数で使う）
    bet: function (k, N, H) {
        const b = this.BETS.find(x => x[0] === k);
        if (!b) return null;
        const m = Math.max(1, Number(N) || 3);
        const n = b[2] || m;
        let need = b[4] || m, desc = b[5], name = b[1];
        if (k === 'fuku' && H && H <= 7) { need = 2; desc = '2着以内'; }
        if (!b[2]) {
            // 前のセットの「上位◯位」（3つでない物）は前の呼び名のまま
            if (m === 3) desc = b[3] ? '1〜3着（着順どおり）' : '1〜3着（順不同）';
            else { name = b[3] ? '順位' : '顔ぶれ'; desc = b[3] ? `上位${m}位（順番通り）` : `上位${m}位（順不同）`; }
        }
        return { key: b[0], name, n, ordered: b[3], need, desc, min: b[6], rate: b[7] };
    },
    // 頭数で売る券種（JRAの決まり。枠連は同じ枠に2頭以上いる時だけ）
    sells: function (k, H) {
        const b = this.BETS.find(x => x[0] === k);
        return !!b && (H || 0) >= b[6];
    },
    // 枠番（JRAの振り方: 8頭までは1頭ずつ、9頭からは外の枠から2頭ずつ）。i は候補の番号（0から）
    wakuOf: function (H) {
        const n = Math.max(0, H || 0);
        if (n <= 8) return Array.from({ length: n }, (_, i) => i + 1);
        const size = Array.from({ length: 8 }, () => Math.floor(n / 8));
        for (let r = n % 8, w = 7; r > 0; r--, w--) size[w]++;
        const out = [];
        size.forEach((s, w) => { for (let j = 0; j < s; j++) out.push(w + 1); });
        return out;
    },
    // この問題で選べる券種（前の形もここで読み替える。頭数で売らない券種は外す）
    betsOf: function (q) {
        if (!q || !q.rp || q.rp === 'hb' || q.rp === 'rl') return [];
        if (q.rp === 'order') return ['tri'];
        if (q.rp === 'set') return ['trio'];
        const H = (q.c || []).length;
        const keys = this.BETS.map(b => b[0]);
        const sold = (l) => { const f = l.filter(k => !H || this.sells(k, H) || k === 'tri' || k === 'trio'); return f.length ? f : l.slice(0, 1); };
        if (Array.isArray(q.bets) && q.bets.length) { const l = keys.filter(k => q.bets.includes(k)); if (l.length) return sold(l); }
        if (q.bet && keys.includes(q.bet)) return [q.bet];
        return sold(keys.filter(k => k !== 'waku'));
    },
    // 解答者が答えた券種（問題で1つに決まっていればそれ）
    betKeyOf: function (q, bet) {
        const l = this.betsOf(q);
        if (l.length === 1) return l[0];
        return l.includes(bet) ? bet : null;
    },
    // 候補のボタンの長い名前を「…」で切らない（2026-12-31 持ち主。モニターの板と同じく横に7割まで詰める。もっと長い名前は小さな字で2行 — style_player.css .is-long）
    fitNames: function (grid) {
        const run = () => {
            if (!grid.isConnected) return;
            const names = [...grid.querySelectorAll('.rp-cand span')];
            names.forEach(s => { s.classList.remove('is-long', 'is-sq'); s.removeAttribute('style'); });
            names.map(s => ({ s, w: s.clientWidth, need: s.scrollWidth })).forEach(({ s, w, need }) => {
                if (!w || need <= w) return;
                if (w / need < 0.7) {
                    s.classList.add('is-long');
                    if (s.scrollHeight > s.clientHeight + 1) { s.style.flex = 'none'; s.style.width = `${w / 0.7}px`; s.style.transform = 'scaleX(0.7)'; }
                    return;
                }
                s.classList.add('is-sq');
                s.style.transform = `scaleX(${(w / need).toFixed(3)})`;
            });
        };
        requestAnimationFrame(run); // 画面に入って幅が決まってから
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(run);
        if (this._fitOff) this._fitOff();
        const on = () => requestAnimationFrame(run); // 横向きにした時
        window.addEventListener('resize', on);
        this._fitOff = () => window.removeEventListener('resize', on);
    },
    // 司会者の画面に出す券種の名前 — 解答者が選ぶ問題だけ（1つに決まっている問題は出さない）
    betNameOf: function (q, bet) {
        if (this.betsOf(q).length < 2) return '';
        const k = this.betKeyOf(q, bet);
        const b = k && this.bet(k, this.topN(q), (q && q.c || []).length);
        return b ? b.name : '';
    },
    // 司会者の画面の札 — 券種（解答者が選ぶ問題だけ）と、持ち点を賭ける時は賭けた点（「3連単 5点」、ルーレットは「×11.7 1点」）
    betTagOf: function (q, p) {
        const name = this.betNameOf(q, p && p.rpBet);
        const conf = this.cfg(), on = this.stakeOn(conf, q);
        const stake = on && p && p.rpStake ? `${Math.max(1, Math.floor(Number(p.rpStake) || 1))}点` : ''; // 送った時の点（判定の後に持ち点が変わっても同じ数）
        // ルーレットは張った所の倍率も（「×11.7 1点」— 2026-12-28 持ち主「出す」）
        const x = on && q && q.rp === 'rl' && App.Roulette && p ? App.Roulette.odds(conf, p.lastAnswer, q) : null;
        return [name, x ? `×${x}` : '', stake].filter(Boolean).join(' ');
    },
    // 当たりに要る上位の数（決まった数の券種のうち一番多い物。順位・顔ぶれは1つから）
    betNeed: function (q) {
        const l = this.betsOf(q);
        const H = (q && q.c || []).length;
        return Math.max(1, ...l.map(k => { const b = this.bet(k, 3, H); return b && this.BETS.find(x => x[0] === k)[4] ? b.need : 0; }));
    },
    // 券種の点の欄（順位・顔ぶれは前の順位モード・顔ぶれモードの欄をそのまま使う）
    betPtsKey: function (k) { return k === 'tri' ? 'rpPts' : k === 'trio' ? 'rpSetPts' : 'rpBet_' + k; },
    _keep: false,

    // ---------------------------------------------------------
    // 判定
    // ---------------------------------------------------------
    correctStr: function (q) {
        return Array.isArray(q.correct) ? q.correct.map(i => String.fromCharCode(65 + Number(i))).join('') : String(q.correct || '');
    },
    // 今のルール（司会者の画面は App.Data、解答者の画面は roomConfig）
    cfg: function () {
        return (App.Data && App.Data.currentConfig) || (typeof roomConfig !== 'undefined' && roomConfig) || {};
    },
    // 順位・顔ぶれで当てる数 — 本番で入れる時は「当てる数」、事前に入れる時はチェックした数
    //   候補を全部選べば必ず当たる形にしないよう、候補の数より1つ少なくまで（並べ替えも上位◯位が決まれば残りは決まる）
    topN: function (q, conf) {
        const c = conf || this.cfg();
        const L = this.correctStr(q).length;
        let N = c.rpBy === 'host' ? this.val(c, 'rpN') : (L || this.val(c, 'rpN'));
        // 競馬（券種を選ぶ形）の3連単・3連複は、4位以下まで入れても1〜3着（2026-12-28 持ち主「4位以下も普通に知りたい」）
        if (this.isKeiba(q) && c.rpBy !== 'host') N = Math.min(N, 3);
        const cands = (q && q.c || []).length;
        return Math.max(1, cands > 1 ? Math.min(N, cands - 1) : N);
    },
    // 競馬の形（券種を作る画面で選んだ問題）— 4位以下も順番を入れて見せられる。前の「上位◯位」の問題は除く
    isKeiba: function (q) { return !!(q && q.rp === 'bet' && Array.isArray(q.bets)); },
    // 4位以下の着順（競馬だけ。モニターの正解の下と司会の正解欄に出す）— 候補の記号の並び
    restOrder: function (q, conf) {
        if (!this.isKeiba(q)) return '';
        return this.correctStr(q).slice(this.revealLen(q, conf));
    },
    // 発表する当たりの数（順位・顔ぶれの数と、決まった数の券種に要る上位の数の多い方。入れた当たりより多くはしない）
    revealLen: function (q, conf) {
        if (q && q.rp === 'rl') return 0;
        const l = this.betsOf(q), L = this.correctStr(q).length;
        if (!l.length) return L;
        const m = l.includes('tri') || l.includes('trio') ? this.topN(q, conf) : 0;
        return Math.min(L, Math.max(m, this.betNeed(q)));
    },
    isCorrect: function (q, ans, bet) {
        if (ans === null || ans === undefined) return false;
        if (q && q.rp === 'rl') return !!(App.Roulette && App.Roulette.isCorrect(this.cfg(), q, ans));
        const c = this.correctStr(q), a = String(ans);
        if (q && q.rp && q.rp !== 'hb') {
            const H = (q.c || []).length;
            const b = this.bet(this.betKeyOf(q, bet), this.topN(q), H);
            if (!b || a.length !== b.n) return false;
            const top = c.slice(0, b.need), sorted = (x) => x.split('').sort().join('');
            // 枠連: 答えは枠番の2けた（「36」「33」）。1・2着の馬の枠番の組と同じなら当たり
            if (b.key === 'waku') { const W = this.wakuOf(H); return sorted(a) === sorted(top.split('').map(ch => String(W[ch.charCodeAt(0) - 65] || '')).join('')); }
            if (b.ordered) return a === c.slice(0, b.n);
            if (b.need === b.n) return sorted(a) === sorted(top);
            return a.split('').every(ch => top.includes(ch)); // 複勝・ワイド
        }
        return a === c;
    },
    // ヒット（位置まで合う）・ブロー（入っているが位置が違う）
    // 部分点の印で、上位に入っていれば合いにするか（順不同の券種）
    unorderedFor: function (q, bet) { const b = this.bet(this.betKeyOf(q, bet), 3, (q && q.c || []).length); return !!(b && !b.ordered); },
    // 倍率（点の決め方「持ち点を賭ける」）— 当たりにくさ（でたらめに買って当たる見込みの逆数）×JRAの払戻率。最低1.1倍（元返しの110円）
    //   枠連は選んだ枠の頭数で変わるので、答え（枠番2けた）も見る
    rawOdds: function (q, key, ans) {
        const H = (q && q.c || []).length;
        const b = this.bet(key, this.topN(q), H);
        if (!b || H < 2) return this.AUTO_MIN;
        const C = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r = r * (n - i) / (i + 1); return r; };
        const P = (n, k) => { let r = 1; for (let i = 0; i < k; i++) r *= (n - i); return r; };
        let p;
        if (key === 'tan') p = 1 / H;
        else if (key === 'fuku') p = b.need / H;
        else if (key === 'umaren') p = 1 / C(H, 2);
        else if (key === 'wide') p = C(3, 2) / C(H, 2);
        else if (key === 'umatan') p = 1 / P(H, 2);
        else if (key === 'trio') p = 1 / C(H, b.n);
        else if (key === 'tri') p = 1 / P(H, b.n);
        else if (key === 'waku') {
            const W = this.wakuOf(H), size = (w) => W.filter(x => x === w).length;
            const d = String(ans || '').split('').map(Number);
            if (d.length !== 2) return null;
            const pairs = d[0] === d[1] ? C(size(d[0]), 2) : size(d[0]) * size(d[1]);
            if (!pairs) return null;
            p = pairs / C(H, 2);
        }
        if (!(p > 0)) return this.AUTO_MIN;
        return Math.max(this.AUTO_MIN, Math.floor(b.rate / p * 10) / 10);
    },
    // 倍率（点の決め方「持ち点を賭ける」）— 出題者が作る画面で券種ごとに決めた倍率（q.odds、2026-12-29 持ち主「倍率は出題者が決めた方がいい」）
    //   決めていない前の問題は、計算した倍率に前の上限（q.oddsMax、無ければ100倍）をかけた値（前と同じ数）
    odds: function (q, key, ans) {
        const set = this.fixedOdds(q, key);
        if (set) return set;
        const raw = this.rawOdds(q, key, ans);
        return raw === null ? null : Math.min(this.capOf(q), raw);
    },
    fixedOdds: function (q, key) {
        return this.oddsNum(q && q.odds && q.odds[key]);
    },
    // 作る画面に最初に入れる倍率 — 計算した倍率（100倍まで。8頭で始めると3連単が黙って243.6倍になるので、もっと上は出題者が打つ 2026-12-31）。枠連は、どの枠の組をでたらめに買っても同じ見込みとして1つに
    //   前の問題（上限を選んでいた物）は、上限をかけた今の倍率をそのまま（2026-12-29 持ち主）
    defaultOdds: function (q, key, legacyCap) {
        let raw;
        if (key === 'waku') {
            const H = (q && q.c || []).length, W = this.wakuOf(H), b = this.bet('waku', 3, H);
            const size = (w) => W.filter(x => x === w).length;
            let n = 0;
            for (let a = 1; a <= 8; a++) for (let z = a; z <= 8; z++) if (a === z ? size(a) >= 2 : size(a) && size(z)) n++;
            raw = n && b ? Math.max(this.AUTO_MIN, Math.floor(b.rate * n * 10) / 10) : null;
        } else raw = this.rawOdds(q, key);
        if (raw === null) return null;
        return Math.min(legacyCap != null ? legacyCap : this.ODDS_MAX, raw);
    },
    // ---------------------------------------------------------
    // 頭数 — 作る画面ではここだけで数える（2026-12-31 持ち主「何頭いるか？の方が大事」「8頭分を入れられるように」）
    //   欄（行）の数が「頭数」の数字。遊ぶ時の頭数は q.c の数（保存で名前のない馬は落ちる）なので、
    //   倍率は名前を書いた馬で数える — 書き始める前は欄の数で
    // ---------------------------------------------------------
    HEADS: { first: 8, min: 2, max: 18 }, // 18 … JRAの一番多い頭数
    firstRows: function (C) { return C.rankPick === 'bet' ? this.HEADS.first : 4; },
    rowEls: function () { return [...document.querySelectorAll('#creator-choices-list .sort-row')]; },
    named: function (C, r) { return !!(((r.querySelector('.sort-text-input') || {}).value || '').trim() || (C.rowImg && C.rowImg(r))); },
    heads: function (C) { const l = this.rowEls(); return { rows: l.length, named: l.filter(r => this.named(C, r)).length }; },
    // 券種 k の倍率を出す頭数 — その券種を売る数まで名前があれば、名前のある馬の数（保存した時と同じ数になる）
    headsFor: function (C, k) { const h = this.heads(C), b = this.BETS.find(x => x[0] === k); return h.named >= (b ? b[6] : 2) ? h.named : h.rows; },
    // 頭数の行（択一・並べ替えの「縦×横」と同じ場所・同じ部品 — item_grid.js mount から）
    mountHeads: function (C, box) {
        const n = this.rowEls().length, wrap = document.createElement('div');
        wrap.id = 'ig-wrap';
        wrap.innerHTML = `<div class="pbg-size ig-size">${window.App.ItemGrid.countHtml('頭数', 'rp-heads', { value: n, min: this.HEADS.min, max: Math.max(this.HEADS.max, n) })}</div>`;
        box.prepend(wrap);
        window.App.ItemGrid.place();
        const inp = wrap.querySelector('input');
        inp.onchange = () => this.setHeads(C, parseInt(inp.value) || 0);
    },
    syncHeads: function () {
        const inp = document.getElementById('rp-heads'), n = this.rowEls().length;
        if (!inp || inp === document.activeElement && Number(inp.value) === n) return;
        inp.value = n;
        inp.max = Math.max(this.HEADS.max, n);
    },
    // 頭数を変える: 増やすと下に空の欄。減らす時は空の欄から外し、書いた馬が消える時だけ確かめる（着順は残りを詰める — 行の × と同じ道）
    setHeads: async function (C, want) {
        const list = document.getElementById('creator-choices-list');
        const rows = this.rowEls();
        const n = Math.max(this.HEADS.min, Math.min(Math.max(this.HEADS.max, rows.length), want || rows.length));
        for (let i = rows.length; i < n; i++) C.addSortInput(list, i);
        if (n < rows.length) {
            const empty = rows.filter(r => !this.named(C, r)), full = rows.filter(r => this.named(C, r));
            const cut = rows.length - n;
            const gone = full.slice(full.length - Math.max(0, cut - empty.length));
            const name = (r) => { const t = (r.querySelector('.sort-text-input').value || '').trim(); return t ? `「${t}」` : `${String.fromCharCode(65 + rows.indexOf(r))}の馬`; };
            if (gone.length && !(await window.App.Dialog.confirm(gone.length > 1 ? `${name(gone[0])}など${gone.length}頭を消しますか？` : `${name(gone[0])}を消しますか？`, { ok: '消す', danger: true }))) { this.syncHeads(); return; }
            [...empty.slice(Math.max(0, empty.length - cut)), ...gone].reverse().forEach(r => { if (r.isConnected) r.querySelector('.btn-remove-sort').click(); });
        }
        this.syncHeads();
        try { if (C.applyDesignToPreview) C.applyDesignToPreview(); } catch (e) { /* noop */ }
    },

    // ---------------------------------------------------------
    // 倍率と点の決まり — 競馬とルーレットで同じ（下限・計算・見せ方はここだけ）
    // ---------------------------------------------------------
    // 出題者が書く倍率の決まり（0.1倍から、小数1桁。2026-12-31 持ち主「倍率は1以下にもできるようにして」）— 1倍より下は、当たっても差し引きで減る
    RATE: { min: 0.1, max: 999 },
    AUTO_MIN: 1.1, // 最初に入る倍率の一番小さい数（元返しの110円）
    // 打った倍率を小数1桁に。読めない・0 は null（最初の値に戻る）
    oddsNum: function (v) {
        const x = parseFloat(String(v ?? '').replace(/[^0-9.]/g, ''));
        return x > 0 ? Math.min(this.RATE.max, Math.max(this.RATE.min, Math.round(x * 10) / 10)) : null;
    },
    // 当たった時に増える点（賭けた点を引いた分）。1倍より小さいと減る
    netGain: function (stake, x) { return Math.round(stake * x) - stake; },
    // 判定で動く点 — 当たれば 賭け点×倍率−賭け点、外れれば −賭け点。どちらも持ち点より多くは減らさない
    stakePts: function (win, stake, x, have) {
        return Math.max(-Math.max(0, have), win ? this.netGain(stake, x) : -stake) || 0;
    },
    // 動いた点の書き方（本番の判定と、プレビューの見本の人）。的中・ハズレは lastResult だけで決める —
    //   1倍以下の倍率だと的中でも lastGain が0・マイナス。lastLoss は外れて失った点（モニターの競馬の板）
    gainOf: function (conf, q, r) {
        return { lastGain: r.pts > 0 || (r.win && this.stakeOn(conf, q)) ? r.pts : null, lastLoss: !r.win && r.pts < 0 ? -r.pts : null };
    },
    signed: function (n) { return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0'; },
    // 券種の値の文字 — 賭ける時は倍率、賭けない時は点。作る画面・解答者・モニターの帯が同じこれを出す
    payText: function (conf, q, k) {
        if (this.stakeOn(conf, q)) { const x = this.odds(q, k); return x ? `×${x}` : ''; }
        return k === 'trio' && conf.rpSetBy === 'per' ? `1つ${this.val(conf, 'rpPerPts')}点` : `${this.val(conf, this.betPtsKey(k))}点`;
    },

    // 作る画面の倍率（C.rpOdds … 出題者が入れた数。C._rpLegacyCap … 前に保存した問題（倍率を決めていない物）の上限）
    oddsDraft: function (C, H) { return { type: 'sort', rp: 'bet', bets: (C.rankBets || ['tri']).slice(), c: Array(H).fill('馬'), correct: '' }; },
    oddsOf: function (C, k, H) { return this.oddsNum(C.rpOdds && C.rpOdds[k]) || this.defaultOdds(this.oddsDraft(C, H || this.headsFor(C, k)), k, C._rpLegacyCap); },
    // 保存する倍率。選んでいない券種も、出題者が入れた数は残す（また選んだ時に戻る）。最初の値のままの物は、名前のある馬の数で
    collectOdds: function (C) {
        if (C.rankPick !== 'bet') return null;
        const stake = this.stakeOn(this.cfg(), { rp: 'bet' }), h = this.heads(C), out = {};
        this.BETS.map(b => b[0]).forEach(k => {
            const x = this.oddsNum(C.rpOdds && C.rpOdds[k]) || (stake && (C.rankBets || ['tri']).includes(k) ? this.oddsOf(C, k, h.named || h.rows) : null);
            if (x) out[k] = x;
        });
        return Object.keys(out).length ? out : null;
    },
    // 保存した倍率のうち、出題者が入れた数だけ（最初の値と同じ物は、頭数を変えたら付いてくる）
    typedOdds: function (q) {
        const out = {};
        Object.keys(q.odds || {}).forEach(k => { if (this.oddsNum(q.odds[k]) !== this.defaultOdds({ ...q, correct: '' }, k)) out[k] = q.odds[k]; });
        return Object.keys(out).length ? out : null;
    },
    // 点・倍率の決め方が変わった時に描き直す行（競馬は券種の札、ルーレットは倍率の上限）
    extraRows: function (C, box) { if (C.rankPick === 'bet') this.paintBets(C, box); this.capRow(C, box); },
    // 倍率の上限（2026-12-28 持ち主「上限をつける」。前は8頭の3連単が243.6倍で、1回当てるだけで勝負が決まった）
    ODDS_MAX: 100,
    // 倍率の上限は問題ごとに選べる（q.oddsMax: 10・30・50・100・'none'。無い時は100 — 2026-12-28 持ち主「問題ごとにこっち側で設定」）
    CAPS: [10, 30, 50, 100],
    capOf: function (q) {
        const v = q && q.oddsMax;
        if (v === 'none') return Infinity;
        const n = Number(v);
        return this.CAPS.includes(n) ? n : this.ODDS_MAX;
    },
    // 作る画面の「倍率の上限」の行（持ち点を賭けるセットの時。前に選んだ問題は賭けなくても出す）
    capRow: function (C, box) {
        if (!box || !C) return;
        let row = box.querySelector('.rp-cap-row');
        const mode = C.rankPick;
        const show = mode === 'rl' && C._rlOld && (this.stakeOn(this.cfg(), { rp: mode }) || C.rpOddsMax != null); // 競馬は券種ごとの倍率（paintBets）
        if (!show) { if (row) row.remove(); return; }
        if (!row) { row = document.createElement('div'); row.className = 'rp-cap-row'; box.appendChild(row); }
        const cur = C.rpOddsMax == null ? this.ODDS_MAX : C.rpOddsMax;
        const opts = [...this.CAPS.map(n => [n, `${n}倍`]), ['none', 'なし']];
        row.innerHTML = `<span class="pb-style-lbl">倍率の上限</span><div class="seg-ctl rp-cap" role="radiogroup" aria-label="倍率の上限">${opts.map(([v, t]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-cap="${v}" class="${v === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`;
        row.querySelectorAll('[data-cap]').forEach(b => { b.onclick = () => {
            const v = b.dataset.cap;
            C.rpOddsMax = v === 'none' ? 'none' : Number(v) === this.ODDS_MAX ? null : Number(v);
            this.capRow(C, box);
        }; });
    },
    // 賭ける点の札（−・数・＋・半分・全部・当たった時に増える点）— 競馬とルーレットで同じ物
    //   半分・全部（2026-12-28 持ち主。前は1点ずつしか変えられず、持ち点が多い人は大きく賭けられなかった）
    stakeHtml: function () {
        return '<span class="rp-stake-k">賭ける点</span><button type="button" class="rp-stake-b" data-d="-1" aria-label="1点減らす">−</button><input type="number" class="rp-stake-v qc-num" inputmode="numeric" min="1" value="1" aria-label="賭ける点" data-np-label="賭ける点" data-np-unit="点"><button type="button" class="rp-stake-b" data-d="1" aria-label="1点増やす">＋</button>'
            + '<button type="button" class="rp-stake-q" data-q="half">半分</button><button type="button" class="rp-stake-q" data-q="all">全部</button><span class="rp-stake-x"></span>';
    },
    // 札のボタンをつなぐ（get/set は今の賭け点、max は上限）
    //   数は直接打てる（2026-12-31 持ち主「上下で変えるしかなく、大変そうだった」）。上限を超えたら、送る前にその場で上限に直して知らせる
    wireStake: function (el, get, set, max, locked, paint) {
        const inp = el.querySelector('.rp-stake-v');
        inp.onfocus = () => inp.select();
        inp.oninput = () => {
            if (locked()) return;
            const v = Math.floor(Number(inp.value)), m = Math.max(1, max());
            if (inp.value === '' || !(v >= 1)) { set(1); paint(); return; } // 打っている途中の空は、欄を離れた時に1点へ
            if (v > m) { inp.value = String(m); if (window.App.Ui && window.App.Ui.showToast) window.App.Ui.showToast(`${m}点まで`); }
            set(Math.min(v, m)); paint();
        };
        inp.onchange = () => { inp.value = String(get()); };
        inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } };
        el.querySelectorAll('.rp-stake-b').forEach(b => { b.onclick = () => { if (locked()) return; set(Math.max(1, Math.min(max(), get() + Number(b.dataset.d)))); paint(); }; });
        el.querySelectorAll('.rp-stake-q').forEach(b => { b.onclick = () => { if (locked()) return; const m = max(); set(Math.max(1, b.dataset.q === 'all' ? m : Math.floor(m / 2))); paint(); }; });
    },
    // 今の賭け点を欄に出す（打っている途中の欄は書きかえない）
    showStake: function (el, v) { const inp = el.querySelector('.rp-stake-v'); if (document.activeElement !== inp) inp.value = String(v); },
    // 当たった時の文字（×243.6 → +728点、×0.5 → −5点）。判定と同じ計算で（持ち点より多くは減らない）
    stakeText: function (stake, x, have) { return x ? `×${x} → ${this.signed(this.stakePts(true, stake, x, have))}点` : ''; },
    // 枠連の当たりの枠番（1・2着の枠。小さい順）— モニターの正解・解答者の結果に出す
    wakuWin: function (q) {
        const H = (q && q.c || []).length, c = this.correctStr(q);
        if (H < 9 || c.length < 2) return null;
        const W = this.wakuOf(H);
        const w = c.slice(0, 2).split('').map(ch => W[ch.charCodeAt(0) - 65]).filter(Boolean).sort((a, b) => a - b);
        return w.length === 2 ? w : null;
    },
    // 賭けた点（1点から、持ち点まで。持ち点が少ない人は「少ない人の賭け」まで — 配点「賭ける」と同じ）
    stakeOf: function (conf, p) {
        const RE = window.App && window.App.RuleEngine;
        const max = RE && RE.betMax ? RE.betMax(conf, Number(p && p.periodScore) || 0) : 3;
        return Math.max(1, Math.min(max, Math.floor(Number(p && p.rpStake) || 1)));
    },
    // 画面に出す答え — ルーレットは張った所の名前、枠連は「枠3・枠6」（それ以外は空 = 今までの記号の並び）
    ansText: function (q, ans) {
        if (!q || !q.rp) return '';
        if (q.rp === 'rl') return App.Roulette ? App.Roulette.ansText(this.cfg(), ans, q) : String(ans || '');
        if (/^\d+$/.test(String(ans || ''))) return String(ans).split('').map(d => `${d}枠`).join('・');
        return '';
    },
    // 正解の文字 — ルーレットだけ（roulette.js correctText）
    correctText: function (q, conf) {
        if (!q || q.rp !== 'rl' || !App.Roulette) return '';
        return App.Roulette.correctText(conf || this.cfg(), q);
    },
    // 待合室（司会者）の「今回の遊び方」— 競馬は長い文の代わりに札（「持ち点を賭ける」「倍率の上限10倍」「券種は解答者が選ぶ」— 2026-12-29 持ち主 ダービーの点検 10）
    //   競馬の問題が無いセットは null（今までの文のまま）
    guideChips: function (conf, qs) {
        const c = conf || {};
        const list = (qs || []).filter(q => this.isKeiba(q));
        if (!list.length) return null;
        const out = [];
        const stake = this.stakeOn(c, list[0]);
        out.push(stake ? '持ち点を賭ける' : '当たりで得点');
        if (stake) { const caps = [...new Set(list.map(q => this.capOf(q)))]; if (caps.length === 1 && isFinite(caps[0])) out.push(`倍率の上限${caps[0]}倍`); }
        if (list.some(q => this.betsOf(q).length > 1)) out.push('券種は解答者が選ぶ');
        if (c.rpReveal === 'one') out.push('下の順位から発表');
        return out;
    },
    // 点の決め方が「持ち点を賭ける」か（予想の問題だけ）
    stakeOn: function (conf, q) { return !!(conf && conf.rpStake === 'stake' && q && q.rp && q.rp !== 'hb'); },
    hitBlow: function (q, ans) {
        const c = this.correctStr(q), a = String(ans || '');
        let hit = 0, blow = 0;
        a.split('').forEach((ch, i) => { if (c[i] === ch) hit++; else if (c.includes(ch)) blow++; });
        return { hit, blow };
    },

    // ---------------------------------------------------------
    // 点（ルール › 正解 — 順位予想だけの決まり）
    //   順位モード   rpPts（全部当たり）／rpPart 'per' なら 位置が合った数×rpPartPts
    //   顔ぶれモード rpSetBy 'all' → rpSetPts（全部当たり）／'per' → 入った数×rpPerPts
    //   ヒット＆ブロー 1回目で rpHbFirst、1回ごとに rpHbStep 減る（1点より下にはしない）。rpHbMax 回まで（0＝上限なし）
    // ---------------------------------------------------------
    // 初めの点はほかの形式と同じくらいの小さい数に（前は全部当たり10点 — 2026-12-24 確認 25）。全部当たり > 部分点 の関係は残す
    D: { rpPts: 3, rpPartPts: 1, rpSetPts: 3, rpPerPts: 1, rpHbFirst: 10, rpHbStep: 2, rpHbMax: 0, rpN: 3, rpRlPts: 1,
        rpBet_tan: 3, rpBet_fuku: 1, rpBet_waku: 4, rpBet_wide: 2, rpBet_umaren: 5, rpBet_umatan: 8 },
    // 前の馬券モードの 3連単・3連複 の点は、順位・顔ぶれの点が無い時に使う
    OLD_KEY: { rpPts: 'rpBet_tri', rpSetPts: 'rpBet_trio' },
    val: function (c, k) {
        const blank = (x) => x === undefined || x === null || x === '' || isNaN(Number(x));
        if (this.OLD_KEY[k] && blank((c || {})[k]) && !blank((c || {})[this.OLD_KEY[k]])) return Number(c[this.OLD_KEY[k]]);
        const v = (c || {})[k];
        return v === undefined || v === null || v === '' || isNaN(Number(v)) ? this.D[k] : Number(v);
    },
    score: function (conf, q, ans, tries, bet) {
        const c = conf || {};
        if (ans === null || ans === undefined || ans === '') return { win: false, pts: 0, hits: 0 };
        const right = this.correctStr(q), a = String(ans);
        const win = q.rp === 'rl' ? false : this.isCorrect(q, a, bet);
        if (q.rp === 'rl') {
            const R = App.Roulette, w = !!(R && R.isCorrect(c, q, a));
            return { win: w, pts: w && R ? R.pts(c, a, q) : 0, hits: 0, bet: 'rl' };
        }
        if (q.rp === 'hb') {
            const n = Math.max(1, Number(tries) || 1);
            return { win, pts: win ? Math.max(1, this.val(c, 'rpHbFirst') - this.val(c, 'rpHbStep') * (n - 1)) : 0, hits: 0 };
        }
        const key = this.betKeyOf(q, bet);
        const N = this.topN(q, c), top = right.slice(0, N);
        if (key === 'trio') {
            const hits = a.split('').filter(ch => top.includes(ch)).length;
            if (c.rpSetBy === 'per') return { win, pts: hits * this.val(c, 'rpPerPts'), hits, bet: key };
            return { win, pts: win ? this.val(c, 'rpSetPts') : 0, hits, bet: key };
        }
        if (key === 'tri') {
            let hits = 0;
            for (let i = 0; i < top.length; i++) if (a[i] && a[i] === top[i]) hits++;
            if (win) return { win, pts: this.val(c, 'rpPts'), hits, bet: key };
            return { win, pts: c.rpPart === 'per' ? hits * this.val(c, 'rpPartPts') : 0, hits, bet: key };
        }
        return { win, pts: win && key ? this.val(c, this.betPtsKey(key)) : 0, hits: 0, bet: key };
    },
    // 点を決める（rows … [{ p, r: score() }]。r.pts を書き換えて、モニターに出す倍率を返す）。プレビューの見本も使う（monitor_stage.js players）
    settle: function (conf, q, rows) {
        // 持ち点を賭ける: 当たれば 賭け点×倍率−賭け点（3点×10倍で+27点、10点×0.5倍で−5点）、外れたら賭けた点を失う（stakePts）
        if (this.stakeOn(conf, q)) {
            const shown = {};
            rows.forEach(({ p, r }) => {
                const answered = !(p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === '');
                if (!answered) { r.pts = 0; return; }
                const have = Number(p.periodScore) || 0;
                const stake = this.stakeOf(conf, p);
                const rl = q.rp === 'rl' && App.Roulette;
                const x = (rl ? rl.odds(conf, p.lastAnswer, q) : this.odds(q, r.bet, p.lastAnswer)) || this.AUTO_MIN;
                r.pts = this.stakePts(r.win, stake, x, have);
                if (r.win) shown[rl ? rl.ansText(conf, p.lastAnswer, q) : r.bet] = x;
                r.hits = 0;
            });
            return Object.keys(shown).map(k => ({ k: (this.BETS.find(x => x[0] === k) || [])[1] || k, x: shown[k] }));
        } else if (q.rp !== 'hb' && conf.rpPay === 'on') {
        // 配当: 同じ券種で予想した人数 ÷ 当たった人数 を点に掛ける（当たった人が少ないほど高い）
            const bets = {}, hits = {};
            rows.forEach(({ r }) => { if (!r.bet) return; bets[r.bet] = (bets[r.bet] || 0) + 1; if (r.win) hits[r.bet] = (hits[r.bet] || 0) + 1; });
            rows.forEach(({ r }) => { if (r.win && r.bet) r.pts = Math.round(r.pts * bets[r.bet] / hits[r.bet]); });
            // モニターに何倍になったかを出す（reveal.js extrasHtml F5）
            return Object.keys(hits).map(k => ({ k: (this.BETS.find(x => x[0] === k) || [])[1] || k, x: Math.round(bets[k] / hits[k] * 10) / 10 }));
        }
        return null;
    },
    // 一斉の判定（host_studio.js judgeSimultaneous から）— 当たった人も外れた人も、点が付けば入れる
    judge: function (studio, q) {
        const roomId = App.State.currentRoomId;
        const conf = App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;
        window.db.ref(`rooms/${roomId}/status/answerOpenAt`).once('value', openSnap => {
            const openAt = openSnap.val() || studio._answerOpenAt || null;
            window.db.ref(`rooms/${roomId}/players`).once('value', snap => {
                const wins = [];
                const rows = [];
                snap.forEach(pSnap => {
                    const p = pSnap.val();
                    if (!p || p.lastResult) return;
                    if (p.cleared || p.isAlive === false) return;
                    rows.push({ pSnap, p, r: this.score(conf, q, p.lastAnswer, p.hbTries, p.rpBet) });
                });
                const payout = this.settle(conf, q, rows);
                rows.forEach(({ pSnap, p, r }) => {
                    const answered = !(p.lastAnswer === null || p.lastAnswer === undefined);
                    const ms = answered && RE ? RE.answerElapsedMs(p, openAt) : null;
                    pSnap.ref.update({
                        periodScore: (p.periodScore || 0) + r.pts,
                        totalScore: (p.totalScore || 0) + r.pts,
                        lastResult: r.win ? 'win' : 'lose',
                        ...this.gainOf(conf, q, r),
                        partialHits: !r.win && r.pts > 0 && r.hits ? r.hits : null,
                        lastElapsedMs: ms,
                        ...studio._resultFields(p, r.win)
                    });
                    if (r.win) wins.push({ key: pSnap.key, p, ms, pts: r.pts });
                });
                // 点の多い順（同じなら早い順）— モニターの演出用
                wins.sort((x, y) => (y.pts - x.pts) || ((x.ms === null ? Infinity : x.ms) - (y.ms === null ? Infinity : y.ms)));
                wins.forEach(w => studio.recordWinner(w.key, w.p.name, w.pts));
                window.db.ref(`rooms/${roomId}/status`).update(App.Scenes.st.judged(wins.map(w => ({ name: w.p.name, ms: w.ms })), payout));
            });
        });
    },

    // 当たりを本番で司会者が入れる（ルール › 答え方 › 当たり）— 当たりが空の問題だけ
    needsResult: function (q) {
        const c = App.Data.currentConfig || {};
        return !!(q && q.rp && q.rp !== 'hb' && q.rp !== 'rl' && c.rpBy === 'host' && !this.correctStr(q));
    },
    // 上の順位から1つずつ選ぶ。やめたら false
    askResult: async function (q, idx) {
        const D = window.App.Dialog;
        if (!D) return false;
        const conf = App.Data.currentConfig || {};
        const items = (q.c || []).map((txt, i) => ({ txt, label: String.fromCharCode(65 + i) }));
        const l = this.betsOf(q);
        const n = Math.min(Math.max(1, l.includes('tri') || l.includes('trio') ? Math.max(this.topN(q, conf), this.betNeed(q)) : this.betNeed(q)), Math.max(1, items.length - 1));
        const pick = [];
        for (let i = 0; i < n; i++) {
            const left = items.filter(it => !pick.includes(it.label));
            const v = await D.choose('', left.map(it => ({ label: `${it.label}  ${it.txt}`, value: it.label })), { title: `当たり ${i + 1}位`, list: true });
            if (!v) return false;
            pick.push(v);
        }
        q.correct = pick.join('');
        const roomId = App.State.currentRoomId;
        if (window.db && roomId) await window.db.ref(`rooms/${roomId}/questions/${idx}/correct`).set(q.correct);
        return true;
    },
    // 当てる数（解答者の枠の数）— 当たりが入っていれば、その数
    countOf: function (q, conf) {
        return this.topN(q, conf);
    },

    // ---------------------------------------------------------
    // 作る画面
    // ---------------------------------------------------------
    // 形式選びの「順位予想」— 一斉・一律の並べ替えとして始める。mode … 競馬 bet／ルーレット rl／ヒット＆ブロー hb
    start: function (mode) {
        const m = mode || 'bet';
        const C = window.App.Creator, PS = window.App.PlayStyle;
        if (!C || !PS) return;
        this._keep = true;
        window.App.RouletteEdit.take(C, null);
        C.rankPick = m; C.rankBets = ['tri'];
        try {
            // 点の決め方は「持ち点を賭ける」から（2026-12-27 持ち主が選んだ）。開け方は「下の順位から1つずつ」から（2026-12-29 持ち主）
            PS.start('sort', { id: 'all_same', conf: { mode: 'normal', scoreType: 'uniform', rpStake: 'stake', rpReveal: 'one' }, label: '一斉・一律' });
        } finally { this._keep = false; }
        C.rankPick = m; C.rankBets = ['tri'];
        if (C.renderForm) C.renderForm('sort');
        if (C.renderRulesSection) C.renderRulesSection(); // ルールの欄も選んだ遊び方で
    },
    rankedCount: function () {
        return [...document.querySelectorAll('#creator-choices-list .sort-order-input')].filter(h => h.value).length;
    },
    // スマホの見出し（creator_mobile.js sectionLabels）
    sectionText: function () {
        const C0 = window.App.Creator;
        if (C0 && C0.rankPick === 'rl') return ''; // 盤は見れば分かる（下に並べる候補も無い）
        const n = this.rankedCount();
        const C = window.App.Creator;
        if (C && C.rankPick === 'bet') {
            // 競馬の言葉で（着順）。3連複・3連単は1〜3着
            const bets = C.rankBets || [];
            const H = this.heads(C).rows;
            const need = Math.max(this.betNeed({ rp: 'bet', bets, c: Array(H).fill('') }), bets.includes('tri') || bets.includes('trio') ? 3 : 0);
            if (n < need) return `候補（1〜${need}着）`;
            return `候補（${n}着まで）`; // 4位以下も入れられる。賭けは1〜3着（2026-12-28）
        }
        return n ? `候補（当たり: 上位${n}位）` : '候補（当たり）';
    },
    // 予想の形の名前（書く画面の上、Q1 の右）。押すと絵のシートで替える（form_pick.js 2026-12-31 持ち主「全部はい」— 前は書く画面の上に3つの切り替え）
    modePic: function (k) {
        const u = (n, c) => Array.from({ length: n }, (_, i) => `<u${c && c[i] ? ` class="${c[i]}"` : ''}></u>`).join('');
        return `<i class="pb-pic pb-pic-${k}" aria-hidden="true">${k === 'rl' ? '<svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="20"/><circle cx="28" cy="28" r="20" pathLength="12"/></svg>' : `<s>${k === 'bet' ? u(3) : u(8, ['h', 'b', '', '', 'h', 'h', 'b', ''])}</s>`}</i>`;
    },
    head: function (C) {
        if (!C.rankPick) return;
        const cur = this.MODES.some(m => m[0] === C.rankPick) ? C.rankPick : 'bet';
        window.App.FormPick.head(this.MODES.find(m => m[0] === cur)[1], async () => {
            const to = await window.App.FormPick.choose('予想の形', this.MODES.map(([k, t]) => [k, t, this.modePic(k)]), cur);
            if (to && to !== cur) this.changeMode(C, to);
        });
    },
    // 書く欄の形は3つとも同じなので、描き直さずに印だけ変える
    //   （前は書く画面を描き直していて、切り替えるたびに欄が縮んでから伸びていた — 2026-12-14 持ち主の指摘）
    changeMode: function (C, to) {
        C.rankPick = to;
        if (to === 'bet' && !(C.rankBets || []).length) C.rankBets = ['tri'];
        this.rlHide(to === 'rl');
        const CI = window.App.CreatorInput;
        if (CI && CI.plainEditor) try { CI.plainEditor(); } catch (e) { /* noop */ }
        this.fitRows(C);
        if (window.App.ItemGrid) window.App.ItemGrid.mount(C); // 競馬は頭数、ほかは縦×横
        this.renderBetPick(C, document.getElementById('rank-bet-pick'));
        this.placeBets(C);
        if (CI && CI.sectionLabels) CI.sectionLabels();
        if (C.renderRulesSection) C.renderRulesSection(); // ヒット＆ブローの設定欄もすぐ出す（F3）
        this.head(C);
    },
    // まだ何も書いていない時は、欄の数をその形の最初の数に（競馬は8頭、ほかは4つ）
    fitRows: function (C) {
        const list = document.getElementById('creator-choices-list'), rows = this.rowEls(), n = this.firstRows(C);
        if (!list || rows.some(r => this.named(C, r))) return;
        rows.slice(n).forEach(r => r.remove());
        for (let i = rows.length; i < n; i++) C.addSortInput(list, i);
    },
    // 置き場所: 競馬の券種は馬の欄の下（2026-12-31 持ち主「上の部分が重すぎるから、下に」）。ルーレットの盤は問題文の下、前の盤（段の表）は問題文の上（PCは見本の枠の上）
    //   スマホの「解説を追加・順番をリセット」の行は後から足されるので、creator_mobile.js sectionLabels からも呼ぶ
    placeBets: function (C) {
        const bp = document.getElementById('rank-bet-pick'), cv = document.getElementById('creator-view');
        const q = document.getElementById('creator-monitor-q-area'), mon = document.getElementById('creator-monitor-preview');
        if (!bp || !q || !cv) return;
        const phone = cv.classList.contains('cm-on'), id = (x) => document.getElementById(x);
        const at = C.rankPick === 'bet'
            ? (phone ? [id('cm-below-list'), id('creator-form-container')] : [id('creator-outside-opts'), mon]).find(e => e && e.parentNode && e.offsetParent)
            : null;
        if (at) { if (at.nextElementSibling !== bp) at.after(bp); return; }
        if (C.rankPick === 'rl' && !C._rlOld) { if (q.nextElementSibling !== bp) q.after(bp); return; }
        const top = !phone && mon && mon.parentNode && mon.parentNode.parentNode ? mon.parentNode : q;
        if (C.rankPick !== 'bet' && top.previousElementSibling !== bp) top.before(bp);
    },
    renderBets: function (C) {
        document.querySelectorAll('#rank-bet-pick').forEach(el => el.remove());
        if (!C || C.currentType !== 'sort' || !C.rankPick) return;
        const area = document.getElementById('creator-monitor-q-area');
        if (!area || !area.parentNode) return;
        const rl = C.rankPick === 'rl';
        this.rlHide(rl);
        // スマホの書く画面は描いた後に一覧の形を付け直すので、少し後にもう一度
        if (rl) [0, 300].forEach(ms => setTimeout(() => { if (C.rankPick === 'rl') this.rlHide(true); }, ms));
        const bp = document.createElement('div');
        bp.id = 'rank-bet-pick';
        bp.className = 'rp-bet-pick pb-style-tabs';
        area.before(bp);
        this.placeBets(C);
        this.renderBetPick(C, bp);
        // 並べ替えの「項目」は、順位予想では「候補」
        document.querySelectorAll('#sort-add-btn, #choice-add-btn').forEach(el => { if (/項目を追加/.test(el.textContent)) el.textContent = '＋ 候補を追加'; });
    },
    // ルーレットの時は候補の一覧（とその追加・リセット・シャッフル・案内）を隠す（盤と正解は券種の箱に出す）
    rlHide: function (on) {
        const cv = document.getElementById('creator-view');
        if (cv) cv.classList.toggle('rp-rl', !!on);
        const els = ['creator-form-container', 'creator-choices-list', 'sort-add-btn', 'btn-reset-sort-ranks'].map(id => document.getElementById(id));
        const chk = document.getElementById('sort-shuffle-chk');
        els.push(chk && chk.closest('label'), ...document.querySelectorAll('#creator-view .cr-outside-hint'));
        // 外す時は、自分で隠した物だけを元の表示に戻す — 前は隠していない物の display まで消していて、
        //   PCで「候補をシャッフル」の文字がスイッチの下に落ち、並べ替えと別の形になっていた（2026-12-29 持ち主）
        els.forEach(el => {
            if (!el) return;
            if (on) { if (!('rlDisp' in el.dataset)) el.dataset.rlDisp = el.style.display || ''; el.style.setProperty('display', 'none', 'important'); }
            else if ('rlDisp' in el.dataset) { el.style.removeProperty('display'); if (el.dataset.rlDisp) el.style.display = el.dataset.rlDisp; delete el.dataset.rlDisp; }
        });
    },
    // 作る画面の候補の横に枠番（枠連を選んだ9頭以上の時。シャッフルする時は出す並びで決まるので出さない — 2026-12-28 持ち主）
    paintWaku: function (C) {
        const rows = [...document.querySelectorAll('#creator-choices-list .sort-row')];
        rows.forEach(r => { const t = r.querySelector('.rp-waku-tag'); if (t) t.remove(); });
        const chk = document.getElementById('sort-shuffle-chk');
        if (chk && !chk._rpWaku) { chk._rpWaku = true; chk.addEventListener('change', () => this.paintWaku(C)); }
        if (C.rankPick !== 'bet' || !(C.rankBets || []).includes('waku') || (chk && chk.checked)) return;
        const filled = rows.filter(r => { const i = r.querySelector('.sort-text-input'); return i && i.value.trim(); });
        if (filled.length < 9) return;
        const W = this.wakuOf(filled.length);
        filled.forEach((r, i) => {
            const t = document.createElement('span');
            t.className = 'rp-waku-tag';
            t.textContent = `${W[i]}枠`;
            const box = r.querySelector('.sort-rank-box');
            if (box) box.before(t); else r.appendChild(t);
        });
    },
    // 予想の券種 — 選べる物を押して入れる・外す（1つなら問題で決まり、2つ以上なら解答者が選ぶ）
    renderBetPick: function (C, box) {
        if (!box) return;
        if (C.rankPick === 'rl' && App.Roulette) { box.hidden = false; box.classList.add('rl-editor'); window.App.RouletteEdit.render(C, box); this.capRow(C, box); return; }
        box.classList.remove('rl-editor');
        box.hidden = C.rankPick !== 'bet';
        if (box.hidden) { box.innerHTML = ''; return; }
        const list = document.getElementById('creator-choices-list');
        // 馬を書いた・足した・消した時に、枠番・倍率・頭数を合わせる
        if (list && !list._rpWatch) {
            list._rpWatch = true;
            const again = (rows) => {
                const bp = document.getElementById('rank-bet-pick');
                if (!bp || !list.isConnected || C.rankPick !== 'bet') return;
                if (rows) this.syncHeads();
                this.paintWaku(C); this.paintBets(C, bp);
            };
            let wt = null;
            list.addEventListener('input', () => { clearTimeout(wt); wt = setTimeout(again, 300); });
            new MutationObserver(() => again(true)).observe(list, { childList: true });
        }
        this.paintWaku(C);
        this.extraRows(C, box);
    },
    // 券種の札（2026-12-31 持ち主「もっとコンパクトにまとめられないかね？」— 前は券種2段と倍率2段で、同じ名前が2回出ていた）
    //   上の名前を押すと使う・使わない、下の「×3.2」を押すと倍率を打つ。使わない券種はどこを押しても使う側に。
    //   持ち点を賭けないセットは、同じ所にルールの点（打つのはルール › 正解）
    paintBets: function (C, box) {
        if (!box || box.contains(document.activeElement) && document.activeElement.matches('[data-odds]')) return;
        const conf = this.cfg(), stake = this.stakeOn(conf, { rp: 'bet' });
        const { rows: H } = this.heads(C);
        // 選んでいる券種は遊ぶ時と同じ決まりで（頭数で売らない券種は外れる。頭数が戻れば戻る）
        const on = this.betsOf(this.oddsDraft(C, H));
        const tile = ([k, t]) => {
            const use = on.includes(k), x = stake ? this.oddsOf(C, k) : null;
            const val = !stake ? this.payText(conf, { rp: 'bet' }, k) : x ? `×${x}` : '';
            const edit = use && stake;
            return `<div class="rp-tk${use ? ' on' : ''}${edit ? ' ed' : ''}"><button type="button" role="checkbox" aria-checked="${use}" data-bet="${k}"><b>${t}</b>${edit ? '' : `<span>${val}</span>`}</button>`
                + (edit ? `<span class="rp-tk-v" style="--n:${String(x ?? '').length}"><i>×</i><input type="number" class="qc-num" inputmode="decimal" step="0.1" min="${this.RATE.min}" max="${this.RATE.max}" data-odds="${k}" value="${x ?? ''}" aria-label="${t}の倍率" data-np-label="${t}" data-np-unit="倍"></span>` : '') + '</div>';
        };
        const focus = box.contains(document.activeElement) && document.activeElement.dataset.bet;
        const tiles = this.BETS.filter(b => on.includes(b[0]) || !H || this.sells(b[0], H));
        box.innerHTML = `<span class="pb-style-lbl">券種${on.length > 1 ? '（解答者が選ぶ）' : ''}</span><div class="rp-tks" style="--c:${tiles.length}">${tiles.map(tile).join('')}</div>`;
        if (focus) { const f = box.querySelector(`[data-bet="${focus}"]`); if (f) f.focus({ preventScroll: true }); }
        box.querySelectorAll('[data-bet]').forEach(b => { b.onclick = () => {
            const k = b.dataset.bet, cur = C.rankBets || ['tri'];
            if (on.includes(k) && on.length === 1) return; // 1つは残す
            C.rankBets = this.BETS.map(x => x[0]).filter(x => x === k ? !on.includes(k) : cur.includes(x));
            this.renderBetPick(C, box);
            const CI = window.App.CreatorInput; if (CI && CI.sectionLabels) CI.sectionLabels();
            if (C.renderRulesSection) C.renderRulesSection(); // ルールの点の欄も今の券種に（前は保存するまで変わらなかった F3）
        }; });
        box.querySelectorAll('[data-odds]').forEach(inp => {
            inp.oninput = () => { inp.parentNode.style.setProperty('--n', String(inp.value).length); };
            inp.onfocus = () => inp.select();
            inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } };
            inp.onchange = () => {
                const v = this.oddsNum(inp.value);
                C.rpOdds = Object.assign({}, C.rpOdds || {});
                if (v) C.rpOdds[inp.dataset.odds] = v; else delete C.rpOdds[inp.dataset.odds]; // 空にすると最初の値に戻る
                inp.value = this.oddsOf(C, inp.dataset.odds) ?? '';
                inp.oninput();
            };
        });
    },
    // 開いた問題・セットから、順位予想かを決める
    syncFrom: function (C, type, data) {
        if (this._keep) return;
        if (type !== 'sort') { if (type) C.rankPick = null; return; }
        const take = (q) => { const om = q.oddsMax; C.rpOddsMax = om === 'none' ? 'none' : this.CAPS.includes(Number(om)) && Number(om) !== this.ODDS_MAX ? Number(om) : null; C.rpOdds = this.typedOdds(q); C._rpLegacyCap = q.rp !== 'hb' && q.rp !== 'rl' && !q.odds ? this.capOf(q) : null; C.rankPick = this.modeOf(q); C.rankBets = q.rp === 'bet' || !['hb', 'rl'].includes(q.rp) ? this.betsOf(q) : ['tri']; window.App.RouletteEdit.take(C, q); };
        if (data && data.rp) { take(data); return; }
        if (data && data.c && data.c.length && !data.rp && data.correct && String(data.correct).length === data.c.length) return; // 並べ替えの問題
        // 新しい問題は、前の問題の遊び方（競馬・ルーレット）だけ引き継ぐ。券種と正解は引き継がない（2026-12-28 持ち主）
        const qs = window.App.Data.createdQuestions || [];
        const rp = qs.find(q => q && q.rp);
        if (rp && !C.rankPick) { C.rankPick = this.modeOf(rp); C.rankBets = null; window.App.RouletteEdit.take(C, null); C.rpOddsMax = null; C.rpOdds = null; C._rpLegacyCap = null; }
    },

    // ---------------------------------------------------------
    // ヒット＆ブロー「順番」（2026-12-25 持ち主）
    //   同じ問題を解答者が順番に予想し、そのたびに何ヒット何ブローかを全員に見せる（モニター・司会者・解答者）
    //   最初に全部ヒットした人の勝ち。後の人ほど前の結果を使える
    //   データは今までの players/{id}/hbLog（'答え:ヒット:ブロー'、司会者の「飛ばす」は '-:0:0'）だけ。
    //   順番は参加した順（players のキーの順）。司会者が変えた時は status/hbOrder（hbState の上）
    //   進めるのは司会者（2026-12-27 持ち主「解答者の方で勝手に進んでいって、出題者に何の権限もなかった」）:
    //     解答者が送ると '答え:?:?'（発表待ち）。司会者の「結果を出す」で全員にヒット・ブローが出て、そのまま次の人の番
    //   前の予想は記号（B A F C）で出す — 名前だと「…」で切れて、前の結果から読めなかった（同じ日）
    // ---------------------------------------------------------
    hbTurnOn: function (conf, q) {
        return !!(q && q.rp === 'hb' && conf && conf.rpHbTurn === 'turn');
    },
    hbParse: function (s) {
        const [a, h, b] = String(s || '').split(':');
        return { ans: a === '-' ? '' : (a || ''), hit: Number(h) || 0, blow: Number(b) || 0, skip: a === '-', pend: h === '?' };
    },
    hbList: function (p) {
        const l = p && p.hbLog;
        return Array.isArray(l) ? l.filter(x => x != null) : (l && typeof l === 'object' ? Object.values(l) : []);
    },
    // 答える順番（2026-12-30 持ち主「並び順を変えれるようにしたい」）— 司会者が決めて rooms/{id}/status/hbOrder に置く
    //   { base: 次の問題から使う順, qk: どの問題の途中の変更か, start: その問題を始めた時の順, segs: [{ ids, at, who }] }
    //   途中で変えた時は「今の番の人はそのまま、次の人から新しい順」（at = それまでに済んだ番の数、who = その時の番の人）
    //   決めていない時は今までどおり参加した順（players のキーの順）
    hbKey: function (q) { return `${(q && q.q) || ''}|${((q && q.c) || []).map(String).slice().sort().join('/')}`; }, // 選択肢を混ぜても同じ
    hbState: function (q, conf, players, ord) {
        const ps = players || {};
        const alive = Object.keys(ps).filter(k => ps[k] && ps[k].name && ps[k].isAlive !== false).sort();
        const norm = (ids) => { const l = (Array.isArray(ids) ? ids : []).filter((k, i, a) => alive.includes(k) && a.indexOf(k) === i); return l.concat(alive.filter(k => !l.includes(k))); };
        const o = ord && typeof ord === 'object' ? ord : {};
        const sameQ = !!q && o.qk === this.hbKey(q);
        let order = norm(sameQ && o.start ? o.start : o.base);
        const segs = sameQ && o.segs ? (Array.isArray(o.segs) ? o.segs : Object.values(o.segs)).filter(x => x && Array.isArray(x.ids)).sort((a, b) => (a.at || 0) - (b.at || 0)) : [];
        const N = q ? Math.max(1, Math.min(this.countOf(q, conf), (q.c || []).length || 1)) : 1;
        const max = this.val(conf, 'rpHbMax');
        const logs = {};
        alive.forEach(k => { logs[k] = this.hbList(ps[k]).map(x => this.hbParse(x)); });
        // 番を頭から順にたどって、だれの何回目かを決める（途中で順番を変えても、前の記録はその時の順のまま）
        const used = {}, rows = [];
        let pos = 0, done = 0, si = 0, cur = null, pend = null, winRow = null;
        for (let guard = 0; guard < 5000 && order.length; guard++) {
            while (si < segs.length && (segs[si].at || 0) <= done) { order = norm(segs[si].ids); const w = order.indexOf(segs[si].who); pos = w >= 0 ? w : 0; si++; }
            let k = null, j = 0;
            for (; j < order.length; j++) { const c = order[(pos + j) % order.length]; if (!(max > 0 && (used[c] || 0) >= max)) { k = c; break; } }
            if (k === null) break; // 全員の回数切れ
            const e = logs[k][used[k] || 0];
            pos = (pos + j) % order.length;
            if (!e) { cur = k; break; }
            used[k] = (used[k] || 0) + 1;
            const row = { pid: k, name: ps[k].name, n: used[k], ...e };
            rows.push(row);
            if (e.pend) { pend = row; cur = k; break; }
            if (!e.skip && e.hit === N) { winRow = row; break; }
            done++;
            pos = (pos + 1) % order.length;
        }
        if (winRow) cur = null;
        // たどれなかった記録（順番の外で届いたもの）も消さずに後ろへ
        alive.forEach(k => logs[k].slice(used[k] || 0).forEach((e, i) => rows.push({ pid: k, name: ps[k].name, n: (used[k] || 0) + i + 1, ...e })));
        return { order, rows, N, logs, done, pend, win: winRow ? winRow.pid : null, winName: winRow ? winRow.name : '', cur, curName: cur ? ps[cur].name : '' };
    },
    // 司会者: 答える順番を書く。予想が始まる前は頭から新しい順、始まった後は今の番の人のまま次から新しい順
    hbOrdSave: function (ids, q) {
        const code = window.App.State.currentRoomId;
        if (!code || !window.db) return;
        const D = window.App.Data || {};
        const o = this._hbOrd || {};
        const conf = D.currentConfig || {};
        let val;
        if (q && this.hbTurnOn(conf, q)) {
            const st = this.hbState(q, conf, D.players || {}, o);
            const qk = this.hbKey(q);
            const sameQ = o.qk === qk;
            if (!st.rows.length) val = { base: ids, qk, start: ids, segs: null };
            else {
                const old = sameQ && o.segs ? (Array.isArray(o.segs) ? o.segs : Object.values(o.segs)) : [];
                val = { base: ids, qk, start: sameQ && o.start ? o.start : (o.base || null), segs: old.concat({ ids, at: st.done, who: st.cur || '' }) };
            }
        } else val = { base: ids, qk: '', start: null, segs: null };
        this._hbOrd = val; // 書いた後の値が戻るまでの間も、新しい順で描く
        window.db.ref(`rooms/${code}/status/hbOrder`).set(val);
    },
    // 司会者の端末で答える順番を見張る（部屋が変わったら付け直す）
    hbOrdWatch: function () {
        const code = window.App.State.currentRoomId;
        if (!code || !window.db) return;
        if (this._hbOrdW && this._hbOrdW.code === code) return;
        if (this._hbOrdW) { try { this._hbOrdW.ref.off('value', this._hbOrdW.cb); } catch (e) { /* noop */ } }
        this._hbOrd = null;
        const ref = window.db.ref(`rooms/${code}/status/hbOrder`);
        const cb = ref.on('value', snap => {
            this._hbOrd = snap.val() || null;
            try { this.hostHb(); this.hostHbOrderSetup(); } catch (e) { console.warn('hb order', e); }
        });
        this._hbOrdW = { code, ref, cb };
    },
    // ヒット＆ブローの「順番」のセットか（作る画面で「順番」を選べるのはヒット＆ブローだけのセット）
    hbTurnSet: function (conf, qs) {
        return (qs || []).some(q => this.hbTurnOn(conf, q));
    },
    // 答える順番の行（▲▼）— 第1問の前の画面（多答の「答える順番を決める」と同じ見た目、確定なし）と、問題の途中の「順番」で使う
    hbOrderRows: function (list, ids, players, onMove) {
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        list.innerHTML = ids.map((pid, i) => `<div class="tos-row"><div class="tos-num">${i + 1}</div><div class="tos-name">${esc((players[pid] || {}).name || '---')}</div><div class="tos-move"><button type="button" class="tos-mv" data-i="${i}" data-d="-1" aria-label="上へ"${i === 0 ? ' disabled' : ''}>▲</button><button type="button" class="tos-mv" data-i="${i}" data-d="1" aria-label="下へ"${i === ids.length - 1 ? ' disabled' : ''}>▼</button></div></div>`).join('');
        list.querySelectorAll('.tos-mv').forEach(b => { b.onclick = (e) => {
            e.stopPropagation();
            const i = Number(b.dataset.i), j = i + Number(b.dataset.d);
            if (j < 0 || j >= ids.length) return;
            const next = ids.slice(); [next[i], next[j]] = [next[j], next[i]];
            onMove(next);
        }; });
    },
    shuffleIds: function (ids) {
        const a = ids.slice();
        for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
        return a;
    },
    // 第1問の前（タイトル表示の段）: 答える順番を決める。確定は無く、並べた順がそのまま使われる（2026-12-30 持ち主「全部はい」）
    hostHbOrderSetup: function () {
        const S = window.App.Studio;
        const D = window.App.Data || {};
        const conf = D.currentConfig || {};
        let box = document.getElementById('hb-order-setup');
        const on = S && this.hbTurnSet(conf, D.studioQuestions) && S.currentStepId === 0 && (window.App.State.currentQIndex || 0) === 0;
        if (!on) { if (box) box.remove(); return; }
        this.hbOrdWatch();
        const players = D.players || {};
        const ids = this.hbState(null, conf, players, this._hbOrd).order;
        const main = document.getElementById('btn-phase-main');
        if (!box) {
            box = document.createElement('div');
            box.id = 'hb-order-setup';
            box.className = 'tos';
            const at = document.querySelector('.simple-player-section');
            if (at) at.parentNode.insertBefore(box, at); else if (main) main.parentNode.insertBefore(box, main.nextSibling); else return;
        }
        if (!ids.length) { box.innerHTML = '<div class="tos-title">答える順番を決める</div><div class="tos-empty">参加者 0人</div>'; return; }
        box.innerHTML = '<div class="tos-title">答える順番を決める</div><div class="tos-list"></div><div class="tos-foot"><button type="button" class="tos-shuffle">ランダム</button></div>';
        this.hbOrderRows(box.querySelector('.tos-list'), ids, players, (next) => this.hbOrdSave(next, null));
        box.querySelector('.tos-shuffle').onclick = () => this.hbOrdSave(this.shuffleIds(ids), null);
    },
    // 予想の並びを記号で（'CAD' → 'C A D'）。候補は記号つきで見えているので、名前は出さない（切れずに読める）
    hbText: function (q, ans) {
        return String(ans || '').split('').join(' ');
    },
    // 1行の結果（発表待ち・パス・当たり・何ヒット何ブロー）
    hbResult: function (r, N) {
        return r.skip ? '' : r.pend ? '発表待ち' : r.hit === N ? '当たり' : `${r.hit}ヒット ${r.blow}ブロー`;
    },
    // 司会者の「結果を出す」: 発表待ちの予想にヒット・ブローを付けて全員に出す。全部ヒットならその人の答えにする
    hbReveal: function () {
        const D = window.App.Data || {};
        const q = (D.studioQuestions || [])[window.App.State.currentQIndex];
        const conf = D.currentConfig || {};
        const players = D.players || {};
        const code = window.App.State.currentRoomId;
        if (!q || !code || !this.hbTurnOn(conf, q)) return;
        const st = this.hbState(q, conf, players, this._hbOrd);
        if (!st.pend) return;
        const list = this.hbList(players[st.pend.pid]);
        let i = list.length - 1;
        while (i >= 0 && !this.hbParse(list[i]).pend) i--;
        if (i < 0) return;
        const r = this.hitBlow(q, st.pend.ans);
        list[i] = `${st.pend.ans}:${r.hit}:${r.blow}`;
        const upd = { hbLog: list, hbTries: list.length };
        if (r.hit === st.N) Object.assign(upd, { lastAnswer: st.pend.ans, answerTime: firebase.database.ServerValue.TIMESTAMP, answerPressAt: Date.now() });
        window.db.ref(`rooms/${code}/players/${st.pend.pid}`).update(upd);
    },
    // 発表待ちの間だけ、下の帯の進行ボタンを「結果を出す」に（数字の順番と同じ — host_studio.js updateNumGameMainButton）
    _hbBtn: function (take) {
        const S = window.App.Studio;
        const bm = document.getElementById('btn-phase-main');
        if (!bm) return;
        if (!this._hbFn) this._hbFn = (e) => { if (e && e.preventDefault) e.preventDefault(); this.hbReveal(); };
        if (take) {
            if (bm.onclick !== this._hbFn) this._hbOrig = { text: bm.textContent, onclick: bm.onclick, cls: ['action-ready', 'action-next', 'action-stop', 'action-quiet'].filter(c => bm.classList.contains(c)) };
            bm.textContent = '結果を出す';
            bm.onclick = this._hbFn;
            bm.classList.remove('action-next', 'action-stop', 'action-quiet');
            bm.classList.add('action-ready');
        } else if (bm.onclick === this._hbFn && this._hbOrig) {
            const o = this._hbOrig;
            bm.textContent = o.text;
            bm.onclick = o.onclick;
            bm.classList.remove('action-ready', 'action-next', 'action-stop', 'action-quiet');
            o.cls.forEach(c => bm.classList.add(c));
            this._hbOrig = null;
        } else return;
        if (S && S.syncMainButton) S.syncMainButton();
    },
    // 司会者の画面: 今の番・これまでの予想・「飛ばす」（答えない人を飛ばす）
    hostHb: function (players) {
        const S = window.App.Studio;
        const D = window.App.Data || {};
        const q = (D.studioQuestions || [])[window.App.State.currentQIndex];
        const conf = D.currentConfig || {};
        let el = document.getElementById('hs-hb-turn');
        const on = this.hbTurnOn(conf, q) && S && [2, 3, 4, 5].includes(S.currentStepId);
        if (!on) { if (el) el.remove(); this._hbBtn(false); return; }
        const wrap = document.querySelector('#host-control-view .console-card-wrapper');
        if (!wrap) return;
        if (!el) { el = document.createElement('div'); el.id = 'hs-hb-turn'; wrap.appendChild(el); }
        this.hbOrdWatch();
        const ps = players || D.players || {};
        const st = this.hbState(q, conf, ps, this._hbOrd);
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        // 「順番」: 答える順番を途中でも変えられる（今の番の人はそのまま、次の人から新しい順 — 2026-12-30 持ち主「全部はい」）
        const canOrd = !st.win && st.order.length > 1;
        const ordOpen = canOrd && this._hbOrdOpen === this.hbKey(q);
        el.innerHTML = `<div class="hs-label">${st.win ? `当たり ${esc(st.winName)}` : st.pend ? `${esc(st.curName)} さんの予想` : st.cur ? `${esc(st.curName)} さんの番` : st.order.length ? '全員の回数切れ' : '参加者なし'}${canOrd ? `<button type="button" class="hb-ord${ordOpen ? ' on' : ''}">${ordOpen ? '閉じる' : '順番'}</button>` : ''}${!st.win && st.cur && !st.pend ? '<button type="button" class="hb-skip">飛ばす</button>' : ''}</div>`
            + (ordOpen ? '<div class="hb-ord-box"><div class="tos-list"></div><div class="tos-foot"><button type="button" class="tos-shuffle">ランダム</button></div></div>' : '')
            + `<div class="hb-rows">${st.rows.slice().reverse().map(r => `<div class="${r.pid === st.win && r.hit === st.N ? 'win' : ''}${r.pend ? ' pend' : ''}"><span>${esc(r.name)}</span><i${r.skip ? '' : ' class="hb-ab"'}>${r.skip ? 'パス' : esc(this.hbText(q, r.ans))}</i><b>${this.hbResult(r, st.N)}</b></div>`).join('')}</div>`;
        this._hbBtn(!!st.pend);
        const ob = el.querySelector('.hb-ord');
        if (ob) ob.onclick = () => { this._hbOrdOpen = ordOpen ? null : this.hbKey(q); this.hostHb(players); };
        if (ordOpen) {
            this.hbOrderRows(el.querySelector('.hb-ord-box .tos-list'), st.order, ps, (next) => { this.hbOrdSave(next, q); this.hostHb(players); });
            el.querySelector('.hb-ord-box .tos-shuffle').onclick = () => { this.hbOrdSave(this.shuffleIds(st.order), q); this.hostHb(players); };
        }
        const sk = el.querySelector('.hb-skip');
        if (sk) sk.onclick = () => {
            const code = window.App.State.currentRoomId;
            if (!code || !st.cur) return;
            const list = this.hbList((players || D.players || {})[st.cur]).concat('-:0:0');
            window.db.ref(`rooms/${code}/players/${st.cur}`).update({ hbLog: list, hbTries: list.length });
        };
    },

    // ---------------------------------------------------------
    // 解答者
    // ---------------------------------------------------------
    _hb: null,
    renderPlayer: function (box, q, roomId, playerId) {
        if (q && q.rp === 'rl' && App.Roulette) return App.Roulette.renderPlayer(box, q, roomId, playerId);
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const items = (q.c || []).map((txt, i) => ({ txt, label: String.fromCharCode(65 + i) }));
        const rc = (typeof roomConfig !== 'undefined' && roomConfig) || {};
        const mode = q.rp === 'hb' ? 'hb' : 'bet';
        const N = Math.max(1, Math.min(this.countOf(q, rc), (q.c || []).length || 1)); // 順位・顔ぶれで当てる数
        let n = N;
        const maxTries = mode === 'hb' ? this.val(rc, 'rpHbMax') : 0;
        const key = `${roomId}|${q.q || ''}|${(q.c || []).join('/')}`;
        if (!this._hb || this._hb.key !== key) this._hb = { key, log: [], done: false };
        const outOfTries = () => maxTries > 0 && this._hb.log.length >= maxTries;
        const hb = this._hb;
        let pick = [];
        // 順番のヒット＆ブロー: 全員の予想を見て、自分の番だけ送れる（部屋の参加者を見張る。描き直し・画面が消えたら外す）
        const turn = mode === 'hb' && this.hbTurnOn(rc, q);
        if (this._hbWatch) { try { this._hbWatch.ref.off('value', this._hbWatch.cb); } catch (e) { /* noop */ } try { if (this._hbWatch.oref) this._hbWatch.oref.off('value', this._hbWatch.ocb); } catch (e) { /* noop */ } this._hbWatch = null; }
        let ts = null; // 今の番・全員の予想（hbState）
        // 予想: 券種（問題で1つに決まっていなければ、解答者が選ぶ）
        const allowed = this.betsOf(q);
        const H = items.length;
        const fixedBet = mode === 'bet' && allowed.length === 1 ? this.bet(allowed[0], N, H) : null;
        const curBet = () => fixedBet || this.bet(allowed.includes(hb.bet) ? hb.bet : null, N, H);
        // 枠連は馬でなく枠番を2つ選ぶ（同じ枠に2頭以上いれば、その枠を2回選べる）
        const W = this.wakuOf(H);
        const isWaku = () => !!(curBet() && curBet().key === 'waku');
        const stake = mode === 'bet' && this.stakeOn(rc, q);
        if (!this._stake || this._stake.key !== key) this._stake = { key, v: 1, have: 0 };
        const setN = () => { const b = curBet(); n = b ? Math.min(b.n, items.length) : 0; };
        if (mode === 'bet') setN();
        const ordered = () => mode === 'bet' ? !!(curBet() && curBet().ordered) : true;
        // 順位・顔ぶれだけの問題は、前の順位モード・顔ぶれモードと同じ案内
        const betHelp = () => { const b = curBet(); if (!b) return '券種を選ぶ'; if (fixedBet && b.key === 'tri' && n !== 3) return `上位${n}位を順にタップ`; if (fixedBet && b.key === 'trio' && n !== 3) return `上位${n}位に入るものを${n}つ（順不同）`; return `${b.name}: ${b.desc}`; };

        box.innerHTML = '';
        box.classList.remove('rp-done');
        const help = document.createElement('div');
        help.className = 'player-sort-help';
        const baseHelp = `上位${n}位を順にタップ`;
        help.textContent = mode === 'bet' ? betHelp() : baseHelp;
        box.appendChild(help);

        // 券種の札（点を添える）
        const bets = document.createElement('div');
        bets.className = 'rp-bets';
        // 競馬は券種の行の場所をいつも取る（1つに決まった問題は隠すだけ）— 置き場所で競馬の並べ方を決める（style_player.css :has(> .rp-bets)）
        if (mode === 'bet') box.appendChild(bets);
        bets.hidden = !(mode === 'bet' && !fixedBet);
        if (mode === 'bet' && !fixedBet) {
            bets.innerHTML = allowed.map(k => { const b = this.bet(k, N, H); const pts = this.payText(rc, q, k); return `<button type="button" class="rp-bet" data-bet="${k}"><b>${b.name}</b><span>${pts}</span></button>`; }).join('');
            bets.querySelectorAll('button').forEach(btn => { btn.onclick = () => {
                if (hb.done || hb.bet === btn.dataset.bet) return;
                hb.bet = btn.dataset.bet; setN(); pick = []; wgrid.innerHTML = ''; paint();
            }; });
        }

        // ヒット＆ブローの記録（送った順）
        const log = document.createElement('div');
        log.className = 'rp-log';
        box.appendChild(log);
        const paintLog = () => {
            if (turn) {
                const rows = ts ? ts.rows : [];
                log.hidden = !rows.length;
                log.classList.add('rp-log-all');
                log.innerHTML = rows.map(r => `<div class="rp-log-row${r.pid === playerId ? ' me' : ''}${ts && r.pid === ts.win && r.hit === n ? ' win' : ''}${r.pend ? ' pend' : ''}"><i>${esc(r.name)}</i><span${r.skip ? '' : ' class="hb-ab"'}>${r.skip ? 'パス' : esc(this.hbText(q, r.ans))}</span><b>${this.hbResult(r, n)}</b></div>`).join('');
                log.scrollTop = log.scrollHeight;
                return;
            }
            log.hidden = mode !== 'hb' || !hb.log.length;
            log.innerHTML = hb.log.map((g, i) => `<div class="rp-log-row"><i>${i + 1}</i><span class="hb-ab">${esc(this.hbText(q, g.ans))}</span><b>${g.hit}ヒット ${g.blow}ブロー</b></div>`).join('');
        };

        const slots = document.createElement('div');
        slots.className = 'sort-seq-container sort-seq-list';
        box.appendChild(slots);
        // 競馬: 着順の枠は選べる券種で一番多い数だけ最初から場所を取る（券種を選んでも候補が下へずれない — 2026-12-29 持ち主）
        const nMax = mode === 'bet' ? Math.max(1, ...allowed.map(k => { const b = this.bet(k, N, H); return b ? Math.min(b.n, H) : 1; })) : 0;
        if (mode === 'bet') slots.style.setProperty('--rp-n', String(nMax));
        const grid = document.createElement('div');
        grid.className = 'rp-cands';
        // 候補が多くて名前が短い時は3列（小さいスマホでも送信まで1画面に）
        if (mode === 'bet' && H >= 7 && items.every(it => String(it.txt).length <= 5)) grid.classList.add('rp-c3');
        box.appendChild(grid);
        // 枠連の枠番（枠ごとに馬の名前を小さく）
        const wgrid = document.createElement('div');
        wgrid.className = 'rp-cands rp-waku';
        wgrid.hidden = true;
        box.appendChild(wgrid);
        // 賭ける点（持ち点を賭ける時だけ）— −・＋で1点ずつ、半分・全部、倍率と当たった時に増える点
        const st = document.createElement('div');
        st.className = 'rp-stake';
        st.hidden = !stake;
        st.innerHTML = this.stakeHtml();
        // 競馬は賭ける点と送信を1つの帯にまとめ、画面の下に留める（小さいスマホで下に隠れていた 2026-12-29）
        const foot = mode === 'bet' ? document.createElement('div') : null;
        if (foot) { foot.className = 'rp-foot'; box.appendChild(foot); foot.appendChild(st); } else box.appendChild(st);
        const stakeMax = () => { const RE = window.App && window.App.RuleEngine; return RE && RE.betMax ? RE.betMax(rc, this._stake.have) : 3; };
        this.wireStake(st, () => this._stake.v, (v) => { this._stake.v = v; }, stakeMax, () => hb.done, () => paint());
        if (stake && window.db && roomId && playerId) window.db.ref(`rooms/${roomId}/players/${playerId}/periodScore`).once('value', sn => { this._stake.have = Number(sn.val()) || 0; this._stake.v = Math.min(this._stake.v, stakeMax()); if (box.isConnected) paint(); });

        const row = document.createElement('div');
        row.className = 'player-control-row';
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'btn-confirm-no btn-block';
        reset.textContent = 'やり直す';
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn-block btn-disabled';
        send.textContent = '送信'; // 言葉は並べ替え・書く形式と同じ「送信」（2026-12-28 持ち主）
        row.append(reset, send);
        (foot || box).appendChild(row);

        const paint = () => {
            const wk = isWaku();
            slots.innerHTML = Array.from({ length: Math.max(n, nMax) }, (_, i) => {
                if (i >= n) return '<div class="sort-seq-slot rp-off" aria-hidden="true"><i></i><span></span></div>';
                // 枠連は「3枠」とその枠の候補（前は「3 枠」だけで、どの候補の枠か分からなかった 2026-12-28）
                if (wk) return `<div class="sort-seq-slot${pick[i] ? ' on' : ''}"><i>・</i>${pick[i] ? `<b class="sr-waku">${pick[i]}枠</b><span>${esc(items.filter((_, k) => String(W[k]) === pick[i]).map(x => x.txt).join('・'))}</span>` : '<span></span>'}</div>`;
                const d = items.find(x => x.label === pick[i]);
                return `<div class="sort-seq-slot${d ? ' on' : ''}"><i>${ordered() ? i + 1 : '・'}</i>${d ? `<b>${d.label}</b><span>${esc(d.txt)}</span>` : '<span></span>'}</div>`;
            }).join('');
            if (mode === 'bet') {
                if (wk && !wgrid.childElementCount) [...new Set(W)].forEach(w => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'rp-cand';
                    b.dataset.w = String(w);
                    b.innerHTML = `<b>${w}</b><span>${esc(items.filter((_, i) => W[i] === w).map(x => x.txt).join('・'))}</span>`;
                    b.onclick = () => {
                        if (hb.done) return;
                        const k = String(w), cnt = pick.filter(x => x === k).length, two = W.filter(x => x === w).length >= 2;
                        if (cnt && !(cnt === 1 && two && pick.length < n)) pick = pick.filter(x => x !== k);
                        else if (pick.length < n) pick.push(k);
                        paint();
                    };
                    wgrid.appendChild(b);
                });
                wgrid.hidden = !wk || hb.done; grid.style.display = wk ? 'none' : '';
                wgrid.querySelectorAll('button').forEach(b => b.classList.toggle('rp-picked', pick.includes(b.dataset.w)));
                if (stake) {
                    this.showStake(st, this._stake.v);
                    const b = curBet();
                    const x = b ? this.odds(q, b.key, pick.join('')) : null;
                    st.querySelector('.rp-stake-x').textContent = b && x && (!wk || pick.length === n) ? this.stakeText(this._stake.v, x, this._stake.have) : '';
                    st.hidden = hb.done;
                }
            }
            // 着順は番号の行（表彰台はやめた — 2026-12-28 持ち主。並べ替えと同じ見せ方）
            grid.querySelectorAll('button').forEach(b => {
                const on = pick.includes(b.dataset.l);
                b.classList.toggle('rp-picked', on);
                // 解答者のボタンの決まり（白い面）が強いので、選んだ印は直に付ける
                if (on) { b.style.setProperty('background', 'rgba(255, 255, 255, 0.12)', 'important'); b.style.setProperty('color', 'rgba(255, 255, 255, 0.5)', 'important'); }
                else { b.style.removeProperty('background'); b.style.removeProperty('color'); }
            });
            if (mode === 'bet') {
                help.textContent = betHelp();
                slots.hidden = false;
                bets.querySelectorAll('button').forEach(b => {
                    const on = b.dataset.bet === hb.bet;
                    b.classList.toggle('on', on);
                    if (on) { b.style.setProperty('background', 'var(--pl-accent, #2979ff)', 'important'); b.style.setProperty('color', 'var(--pl-on-accent, #ffffff)', 'important'); }
                    else { b.style.removeProperty('background'); b.style.removeProperty('color'); }
                });
            }
            // 予想の券種で決定した後は候補・券種・ボタンをたたむ（前は決定後も押せるまま残っていた 2026-12-20 16時）
            //   順位・顔ぶれで送った後は、解答者の画面が入力の欄ごと隠して「解答済み」を出す（選び直すと同じ欄に戻る 2026-12-20 17時）
            //   ヒット＆ブローも当たった後（回数切れも）はたたみ、記録だけ残す（前は欄が押せそうなまま残っていた F4）
            const locked = hb.done;
            grid.hidden = locked; row.hidden = locked; if (mode === 'hb') slots.hidden = locked; bets.hidden = locked || !(mode === 'bet' && !fixedBet);
            // 決定したら「上位◯位を順にタップ」の案内は消し、並びを横いっぱいに（前は案内が残り、左半分が空いた 2026-12-25 朝）
            if (mode !== 'hb') help.hidden = locked;
            // 決定した直後は並びも隠す — すぐ「解答済み」と小さな一覧に替わる（前は1秒ほど横いっぱいの並びが出て、送れたか分からなかった 2026-12-26 朝）
            if (mode !== 'hb') { if (locked) slots.hidden = true; else if (mode !== 'bet') slots.hidden = false; }
            box.classList.toggle('rp-done', locked && mode !== 'hb');
            const myTurn = !turn || (ts && ts.cur === playerId && !ts.pend);
            const full = n > 0 && pick.length === n && !hb.done && !outOfTries() && myTurn;
            if (turn) {
                help.textContent = !ts ? baseHelp : ts.win ? (ts.win === playerId ? '当たり' : `${ts.winName} さんが当てた`)
                    : ts.pend ? (ts.pend.pid === playerId ? '発表待ち' : `${ts.curName} さんの予想・発表待ち`)
                    : ts.cur === playerId ? `あなたの番・${baseHelp}${maxTries > 0 ? `（残り${maxTries - hb.log.length}回）` : ''}` : ts.cur ? `${ts.curName} さんの番` : '回数切れ';
                help.classList.toggle('rp-myturn', !!(ts && !ts.win && !ts.pend && ts.cur === playerId));
            } else if (mode === 'hb' && maxTries > 0) help.textContent = hb.done ? baseHelp : outOfTries() ? '回数切れ' : `${baseHelp}（残り${maxTries - hb.log.length}回）`;
            send.disabled = !full;
            send.classList.toggle('btn-disabled', !full);
            send.classList.toggle('btn-primary', full);
            paintLog();
        };
        // 「選び直す」で同じ欄に戻った時 — 券種で決定した印を外して、また選べるように（前は戻っても押せなかった 2026-12-20 17時）
        this._reopen = () => { if (mode !== 'hb' && hb.done) { hb.done = false; paint(); } };
        items.forEach(it => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'rp-cand';
            b.dataset.l = it.label;
            b.innerHTML = `<b>${it.label}</b><span>${esc(it.txt)}</span>`;
            // もう一度押すと外す（押し間違いを1つだけ直せるように）
            b.onclick = () => {
                if (hb.done) return;
                if (pick.includes(it.label)) pick = pick.filter(x => x !== it.label);
                else if (pick.length < n) pick.push(it.label);
                paint();
            };
            grid.appendChild(b);
        });
        this.fitNames(grid);
        reset.onclick = () => { pick = []; paint(); };
        send.onclick = () => {
            if (!n || pick.length !== n || hb.done || outOfTries()) return;
            if (turn && !(ts && ts.cur === playerId && !ts.pend)) return;
            const ans = pick.join('');
            if (turn) {
                // 自分の記録（司会者の「飛ばす」も入っている）に発表待ちで足して送る。結果と当たりの答えは司会者の「結果を出す」で付く（hbReveal）
                const list = this.hbList(ts.logs && ts.logs[playerId] ? { hbLog: ts.logs[playerId].map(g => g.skip ? '-:0:0' : g.pend ? `${g.ans}:?:?` : `${g.ans}:${g.hit}:${g.blow}`) } : null).concat(`${ans}:?:?`);
                const ref = window.db && roomId && playerId ? window.db.ref(`rooms/${roomId}/players/${playerId}`) : null;
                ts = { ...ts, cur: null }; // 届くまで二度押せない
                if (ref) ref.update({ hbTries: list.length, hbLog: list });
                pick = [];
                paint();
                return;
            }
            if (mode === 'bet') {
                // 選んだ券種を先に書いてから答える（判定で使う）。届くのは待たずに続けて送る — 同じ端末の書き込みは順に届く
                //   （前は券種が届くのを待ってから答えを送り、その1秒ほど解答者の画面がまっ暗だった 2026-12-28 持ち主）
                hb.done = true;
                const ref = window.db && roomId && playerId ? window.db.ref(`rooms/${roomId}/players/${playerId}`) : null;
                paint();
                const upd = { rpBet: curBet().key };
                if (stake) upd.rpStake = this._stake.v;
                if (ref) ref.update(upd);
                submitRank(ans);
                return;
            }
            // 押したらすぐたたむ（前は「解答済み」が出るまで1〜3秒そのままで、押せたか分からなかった 2026-12-21 朝）。選び直すと _reopen で戻る
            if (mode !== 'hb') { hb.done = true; paint(); submitRank(ans); return; }
            const r = this.hitBlow(q, ans);
            hb.log.push({ ans, hit: r.hit, blow: r.blow });
            const solved = r.hit === n;
            const ref = window.db && roomId && playerId ? window.db.ref(`rooms/${roomId}/players/${playerId}`) : null;
            const upd = { hbTries: hb.log.length, hbLog: hb.log.map(g => `${g.ans}:${g.hit}:${g.blow}`) };
            // 回数切れの時は、最後に送った物を答えにする（判定で外れになる）
            const last = !solved && maxTries > 0 && hb.log.length >= maxTries;
            const after = () => { if (solved || last) { hb.done = true; submitRank(ans); } };
            if (ref) ref.update(upd).then(after, after); else after();
            if (window.App.Ui && window.App.Ui.showToast) window.App.Ui.showToast(solved ? `${hb.log.length}回目で当たり` : `${r.hit}ヒット ${r.blow}ブロー${last ? '・回数切れ' : ''}`);
            pick = [];
            paint();
        };
        const submitRank = (ans) => { if (typeof submitAnswer === 'function') submitAnswer(roomId, playerId, ans); };
        if (turn && window.db && roomId) {
            // 参加者の記録と、司会者が決めた答える順番（status/hbOrder）の両方を見張る
            const ref = window.db.ref(`rooms/${roomId}/players`);
            const oref = window.db.ref(`rooms/${roomId}/status/hbOrder`);
            let lastPs = null, ord = null;
            const calc = () => {
                if (!lastPs) return;
                ts = this.hbState(q, rc, lastPs, ord);
                const mine = (ts.logs[playerId] || []);
                hb.log = mine.map(g => ({ ans: g.ans, hit: g.hit, blow: g.blow }));
                hb.done = !!ts.win || outOfTries();
                paint();
            };
            const gone = () => { if (box.isConnected) return false; ref.off('value', cb); oref.off('value', ocb); if (this._hbWatch && this._hbWatch.cb === cb) this._hbWatch = null; return true; };
            const cb = ref.on('value', snap => { if (gone()) return; lastPs = snap.val() || {}; calc(); });
            const ocb = oref.on('value', snap => { if (gone()) return; ord = snap.val() || null; calc(); });
            this._hbWatch = { ref, cb, oref, ocb };
        }
        paint();
    },
};

// 書く画面を描くたびに、順位予想かを合わせて、上の切り替えを描き直す
(function () {
    const C = window.App && window.App.Creator;
    if (!C || !C.renderForm || C.renderForm._rankPick) return;
    const origInit = C.initWithType;
    if (origInit) C.initWithType = function (type) {
        if (!App.RankPick._keep) { this.rankPick = null; this.rankBets = null; this.rpOddsMax = null; this.rpOdds = null; this._rpLegacyCap = null; }
        return origInit.apply(this, arguments);
    };
    // 次の問題を書き始める時は、前の問題の券種・ルーレットの正解を消す（前は次の問題に「香川」や券種が残った 2026-12-28 持ち主）
    const origReset = C.resetForm;
    if (origReset) C.resetForm = function () {
        this.rankBets = null; window.App.RouletteEdit.take(this, null); this.rpOddsMax = null; this.rpOdds = null; this._rpLegacyCap = null;
        return origReset.apply(this, arguments);
    };
    // ルールで「持ち点を賭ける」にしたら、その場で倍率の行（ルーレットは上限の行）も出す
    const origRules = C.renderRulesSection;
    if (origRules) C.renderRulesSection = function () {
        const r = origRules.apply(this, arguments);
        try { const bp = document.getElementById('rank-bet-pick'); if (bp && !bp.hidden) App.RankPick.extraRows(this, bp); } catch (e) { /* noop */ }
        return r;
    };
    const orig = C.renderForm;
    C.renderForm = function (type, data) {
        try { App.RankPick.syncFrom(this, type, data); } catch (e) { /* noop */ }
        const r = orig.apply(this, arguments);
        try { App.RankPick.renderBets(this); } catch (e) { console.warn('rank_pick bets', e); }
        return r;
    };
    C.renderForm._rankPick = true;
})();

// ---------------------------------------------------------
// ルール — 順位予想はクイズとは決まりが違うので、独自の項目だけを出す（2026-12-14 持ち主と決めた）
//   答え方 … 一斉（決まり）・当たりの入れ方（作る時／本番で司会者）・当てる数
//   正解   … 使っているモードの点の入り方と、発表（下の順位から1つずつ／一度に）
//   誤答   … なし
// ---------------------------------------------------------
(function () {
    const RE = window.App && window.App.RuleEngine;
    if (!RE || RE.context._rankPick) return;
    const RPK = App.RankPick;
    const origCtx = RE.context;
    RE.context = function (conf, questions) {
        const ctx = origCtx.apply(this, arguments);
        const qs = (questions || []).filter(q => q && q.rp);
        ctx.isRankPick = qs.length > 0;
        ctx.rpModes = RPK.MODES.map(m => m[0]).filter(m => qs.some(q => RPK.modeOf(q) === m));
        // 予想で使う券種（どれかの問題で選べる物全部）
        ctx.rpBets = RPK.BETS.map(b => b[0]).filter(k => qs.some(q => RPK.betsOf(q).includes(k)));
        ctx.rlGrid = qs.some(q => App.Roulette && App.Roulette.isGrid(q));
        ctx.rpChoose = qs.some(q => RPK.betsOf(q).length > 1);
        return ctx;
    };
    RE.context._rankPick = true;
    const origModes = RE.modes;
    RE.modes = function (ctx) {
        const list = origModes.apply(this, arguments);
        if (!ctx || !ctx.isRankPick) return list;
        const why = '予想は全員が同時に予想する形式です';
        return list.map(m => m.value === 'normal' ? { ...m, disabled: false, reason: '' } : { ...m, disabled: true, hidden: true, reason: why });
    };
    const origMain = RE.mainRules;
    RE.mainRules = function (ctx) {
        const s = origMain.apply(this, arguments);
        if (ctx && ctx.isRankPick) s.push('[data-rp="rpBy"]', '[data-rp="rpHbTurn"]', '#rp-n', '#rp-pts', '#rp-part', '#rp-part-pts', '#rp-set-by', '#rp-set-pts', '#rp-per-pts', '#rp-hb-first', '#rp-hb-step', '#rp-hb-max', '#rp-pay', '[data-rp="rpStake"]', '#rp-stake-zero', '#rp-rl-pts', '[data-rp="rpReveal"]', ...RPK.BETS.map(b => '#rp-bet-' + b[0]));
        return s;
    };
})();

(function () {
    const RP = window.App && window.App.RulePanel;
    if (!RP || RP.renderFormat._rankPick) return;
    const RPK = App.RankPick;
    const origFormat = RP.renderFormat, origCorrect = RP.renderCorrect, origWrong = RP.renderWrong;
    // 数の欄（入れるたびに描き直さない）
    //   「なし」「減らない」の欄（0 に意味がある）は、空にしたら 0
    const wireNum = (panel, box, id, key, min) => {
        const el = box.querySelector('#' + id);
        if (el) el.oninput = el.onchange = () => { panel._conf[key] = panel.readNum(el, el.dataset.zero ? 0 : RPK.D[key], min); panel.soft(); };
    };
    const wireSel = (panel, box, id, key) => {
        const el = box.querySelector('#' + id);
        if (el) el.onchange = () => { panel._conf[key] = el.value; panel.changed(); };
    };
    const wireTiles = (panel, box, name) => {
        box.querySelectorAll(`[data-rp="${name}"]`).forEach(b => { b.onclick = () => { panel._conf[name] = b.dataset.val; panel.changed(); }; });
    };

    RP.renderFormat = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isRankPick) return origFormat.apply(this, arguments);
        const c = this._conf;
        c.mode = 'normal';
        // 本番で入れられるのは競馬だけ（ヒット＆ブロー・ルーレットの当たりは作る時に入れる）
        const canHost = (ctx.rpModes || []).includes('bet');
        if (!canHost && c.rpBy === 'host') c.rpBy = 'create';
        const by = c.rpBy === 'host' ? 'host' : 'create';
        const byItems = [{ value: 'create', label: '事前に入れる' }].concat(canHost ? [{ value: 'host', label: '本番で入れる' }] : []);
        // ヒット＆ブローだけのセットは、順番に予想して結果を全員に見せる形も選べる（rpHbTurn 'turn' 2026-12-25 持ち主）
        const hbOnly = (ctx.rpModes || []).length === 1 && ctx.rpModes[0] === 'hb';
        if (!hbOnly && c.rpHbTurn) c.rpHbTurn = null;
        box.innerHTML = `
            ${this.head('解答権')}
            ${hbOnly ? this.tiles('rpHbTurn', [{ value: 'all', label: '一斉' }, { value: 'turn', label: '順番' }], c.rpHbTurn === 'turn' ? 'turn' : 'all') : '<p class="rp-fixed"><b>一斉</b></p>'}
            ${this.head('入れる時')}
            ${this.tiles('rpBy', byItems, by)}
            ${by === 'host' ? this.row('当てる数', this.num('rp-n', RPK.val(c, 'rpN'), '位まで', { min: 1 })) : ''}`;
        wireTiles(this, box, 'rpBy');
        box.querySelectorAll('[data-rp="rpHbTurn"]').forEach(b => { b.onclick = () => { this._conf.rpHbTurn = b.dataset.val === 'turn' ? 'turn' : null; this.changed(); }; });
        wireNum(this, box, 'rp-n', 'rpN', 1);
    };

    RP.renderCorrect = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isRankPick) return origCorrect.apply(this, arguments);
        const c = this._conf, v = (k) => RPK.val(c, k);
        const modes = ctx.rpModes && ctx.rpModes.length ? ctx.rpModes : ['bet'];
        const many = modes.length > 1;
        const name = Object.fromEntries(RPK.MODES);
        let html = '';
        // 点の決め方（競馬・ルーレット）: 決まった点／持ち点を賭ける（倍率は当たりにくさから。競馬はJRAの払戻率も掛ける）
        if (modes.some(m => m === 'bet' || m === 'rl')) {
            html += this.head('点の決め方');
            html += this.tiles('rpStake', [{ value: 'fixed', label: '決まった点' }, { value: 'stake', label: '持ち点を賭ける' }], c.rpStake === 'stake' ? 'stake' : 'fixed');
            if (c.rpStake === 'stake') {
                html += this.row('少ない人の賭け', this.num('rp-stake-zero', window.App.RuleEngine.betMax(c, 0), '点まで', { min: 1 }));
            }
        }
        modes.forEach(m => {
            // ルーレット: 決まった点は、1倍の点×盤の倍率（前の盤は段ごとの点を盤に書く）
            if (m === 'rl') { if (ctx.rlGrid && c.rpStake !== 'stake') html += this.head('配点') + this.row('1倍の点', this.num('rp-rl-pts', v('rpRlPts'), '点', { min: 1 })); return; }
            if (m === 'bet' && c.rpStake === 'stake') return;
            html += this.head(many ? name[m] : '配点');
            if (m === 'bet') {
                const bets = ctx.rpBets && ctx.rpBets.length ? ctx.rpBets : ['tri'];
                // 順位・顔ぶれ（部分点の決まりつき）
                if (bets.includes('tri')) {
                    html += this.row('順位', this.num('rp-pts', v('rpPts'), '点'));
                    html += this.row('順位の部分点', this.select('rp-part', [{ v: 'none', t: 'なし' }, { v: 'per', t: '合った数だけ得点' }], c.rpPart === 'per' ? 'per' : 'none'));
                    if (c.rpPart === 'per') html += this.row('1つあたり', this.num('rp-part-pts', v('rpPartPts'), '点', { min: 1 }));
                }
                if (bets.includes('trio')) {
                    html += this.row('顔ぶれ', this.select('rp-set-by', [{ v: 'all', t: '完全的中のみ' }, { v: 'per', t: '入った数×点' }], c.rpSetBy === 'per' ? 'per' : 'all'));
                    html += c.rpSetBy === 'per' ? this.row('1つあたり', this.num('rp-per-pts', v('rpPerPts'), '点', { min: 1 }))
                        : this.row('完全的中', this.num('rp-set-pts', v('rpSetPts'), '点'));
                }
                bets.filter(k => k !== 'tri' && k !== 'trio').forEach(k => { html += this.row(RPK.bet(k).name, this.num('rp-bet-' + k, v(RPK.betPtsKey(k)), '点', { min: 1 })); });
                html += this.row('配当', this.select('rp-pay', [{ v: 'off', t: 'なし' }, { v: 'on', t: '当たりが少ないほど高い' }], c.rpPay === 'on' ? 'on' : 'off'));
            } else if (m === 'hb') {
                html += this.row('1回目で当たり', this.num('rp-hb-first', v('rpHbFirst'), '点', { min: 1 }));
                html += this.row('1回ごとに', this.num('rp-hb-step', v('rpHbStep'), '点減る', { zero: '減らない' }));
                html += this.row('回数の上限', this.num('rp-hb-max', v('rpHbMax'), '回', { zero: 'なし' }));
            }
        });
        if (modes.some(m => m !== 'rl')) { // ルーレットの当たりには順位が無い
        html += this.head('開け方'); // 見出しは「発表」。行の名前は「開け方」（2026-12-29 持ち主 — 前は名前の無い行だった）
        html += this.tiles('rpReveal', [{ value: 'one', label: '下の順位から1つずつ' }, { value: 'all', label: '一度に' }], c.rpReveal === 'one' ? 'one' : 'all');
        }
        box.innerHTML = html;
        wireNum(this, box, 'rp-rl-pts', 'rpRlPts', 1);
        wireNum(this, box, 'rp-pts', 'rpPts', 0);
        wireNum(this, box, 'rp-part-pts', 'rpPartPts', 1);
        wireNum(this, box, 'rp-set-pts', 'rpSetPts', 0);
        wireNum(this, box, 'rp-per-pts', 'rpPerPts', 1);
        wireNum(this, box, 'rp-hb-first', 'rpHbFirst', 1);
        wireNum(this, box, 'rp-hb-step', 'rpHbStep', 0);
        wireNum(this, box, 'rp-hb-max', 'rpHbMax', 0);
        RPK.BETS.filter(b => b[0] !== 'tri' && b[0] !== 'trio').forEach(b => wireNum(this, box, 'rp-bet-' + b[0], RPK.betPtsKey(b[0]), 1));
        wireSel(this, box, 'rp-pay', 'rpPay');
        wireSel(this, box, 'rp-part', 'rpPart');
        wireSel(this, box, 'rp-set-by', 'rpSetBy');
        wireTiles(this, box, 'rpReveal');
        wireTiles(this, box, 'rpStake');
        const sz = box.querySelector('#rp-stake-zero');
        if (sz) sz.oninput = sz.onchange = () => { c.betZeroMax = this.readNum(sz, 3, 1); this.soft(); };
    };

    RP.renderWrong = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isRankPick) return origWrong.apply(this, arguments);
        box.innerHTML = '<p class="rp-fixed"><b>なし</b></p>';
    };
    RP.renderFormat._rankPick = true;
})();
