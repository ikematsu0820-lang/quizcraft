/* =========================================================
 * sudden.js — 1位同点の「サドンデス」（App.Sudden）。2027-01-01 持ち主「どっちかが終わるまでって意味じゃなかったっけ？」→「3つともはい」
 *
 *   ルールは「1位同点: 同順位／サドンデス」だけで、数は決めない。最後の問題のあと1位が同点なら、1人に決まるまで続ける。
 *   ・同点用の問題は、問題に付けた印（q.sd）で決まる。一覧ではいつも一番下の「サドンデス」の下に並ぶ（0問でもよい）
 *   ・用意した問題が尽きたら、司会者が口で出す早押し（question・conf の oral）
 *   ・点は動かさない。残った1人に players/{id}/sdWin を付け、並べ方は rule_engine.js comparator の1か所だけ
 *   どれが同点用か・何問が本編かは、作る画面・進行・プレビュー・まとめ作成・送る取り込む のどこも、ここに聞く（画面ごとに数えない）。
 *   進め方は host_studio.js の _sd…。見学の人は players/{id}/sit。試験は dev/tests/sudden_death.js・sudden_list.js
 * =======================================================*/
window.App = window.App || {};

App.Sudden = {
    NAME: window.App.RuleEngine.SUDDEN,
    on: function (conf) { const c = conf || {}; return c.tieBreak === 'sudden' && (c.gameType || 'score') === 'score'; },

    // ---------- どれが同点用か ----------
    // 本編の数。同点用はいつも後ろに並ぶので、この番号から後ろが同点用（第1問はいつも本編）
    main: function (qs, conf) {
        const l = qs || [];
        return !this.on(conf) || !l.length ? l.length : Math.max(1, l.filter(q => !(q && q.sd)).length);
    },
    is: function (qs, conf, i) { return i >= this.main(qs, conf) && i < (qs || []).length; },
    // 本編 → 同点用 の順にそろえる（それぞれの中の順番は変えない）。keep … 覚えている番号。新しい番号を返す
    arrange: function (qs, conf, keep) {
        if (!qs || !this.on(conf)) return keep;
        const at = typeof keep === 'number' ? qs[keep] : null, main = qs.filter(q => !(q && q.sd)), tie = qs.filter(q => q && q.sd);
        if (!main.length && tie.length) { delete tie[0].sd; main.push(tie.shift()); }
        main.concat(tie).forEach((q, i) => { qs[i] = q; });
        return at ? qs.indexOf(at) : keep;
    },
    // 前のセット（conf.suddenCount … 最後の◯問を取っておく）を、印の形で読む。元の問題は書き換えない
    marked: function (qs, conf) {
        const l = qs || [], c = conf || {}, n = c.tieBreak === 'sudden' ? parseInt(c.suddenCount) || 0 : 0;
        if (!(n > 0)) return l;
        const from = Math.max(1, l.length - n);
        return l.map((q, i) => (q && i >= from && !q.sd ? { ...q, sd: true } : q));
    },
    // 作る画面で開く時: 印に直して、前の数は捨てる
    open: function (qs, conf) { const l = this.marked(qs, conf); if (conf) delete conf.suddenCount; this.arrange(l, conf); return l; },
    // 保存してある前のセットに問題を足す時（set_send.js）: 後ろに足しても同点用がずれないよう、印に直す分の書き込み
    fix: function (item) {
        const up = {}, c = (item && item.config) || {};
        if (c.suddenCount === undefined) return up;
        const raw = item.questions || [], keys = Object.keys(raw).filter(k => raw[k]).sort((a, b) => a - b);
        this.marked(keys.map(k => raw[k]), c).forEach((q, i) => { if (q.sd && !raw[keys[i]].sd) up[`questions/${keys[i]}/sd`] = true; });
        up['config/suddenCount'] = null;
        return up;
    },
    // 本番で出す順（混ぜるのは本編の中だけ）
    play: function (qs, conf, mix) {
        const l = this.marked(qs, conf).slice();
        this.arrange(l, conf);
        const m = this.main(l, conf);
        return mix ? mix(l.slice(0, m)).concat(l.slice(m)) : l;
    },

    // ---------- 呼び名 ----------
    // 本番の番号の代わり（本編なら空）。「サドンデス」「サドンデス 2」
    title: function (qs, conf, i) { const k = i - this.main(qs, conf); return this.on(conf) && k >= 0 ? this.NAME + (k ? ` ${k + 1}` : '') : ''; },
    // 作る画面の番号。short … 見出しの下に並ぶ一覧の中（数だけ）
    no: function (qs, conf, i, short) {
        const k = this.on(conf) ? i - this.main(qs, conf) : -1;
        return k < 0 || !(qs || []).length ? `Q${i + 1}` : short ? String(k + 1) : `${this.NAME} ${k + 1}`;
    },

    // ---------- 作る画面 ----------
    conf: function () { return window.App.Data.currentConfig || {}; },
    qs: function () { return window.App.Data.createdQuestions || []; },
    // 新しい問題の入る所。C.insertAt … 数（その場所）／'sd'（同点用の最後）／null（本編の最後）
    slot: function (C) {
        const qs = this.qs(), c = this.conf(), on = this.on(c), m = this.main(qs, c), n = qs.length, at = C && C.insertAt;
        if (typeof at === 'number' && at >= 0 && at <= n) return { at, sd: on && at > m };
        if (at === 'sd' && on && n) return { at: n, sd: true };
        return { at: on ? m : n, sd: false };
    },
    // 次に書く問題の番号（見出しの字）
    slotNo: function (C) {
        const s = this.slot(C);
        return s.sd ? `${this.NAME} ${s.at - this.main(this.qs(), this.conf()) + 1}` : `Q${s.at + 1}`;
    },
    // 新しい問題を入れて、入れた番号を返す（host_creator.js add）
    put: function (C, q) {
        const s = this.slot(C);
        if (s.sd) q.sd = true;
        this.qs().splice(s.at, 0, q);
        C.insertAt = typeof C.insertAt === 'number' ? s.at + 1 : C.insertAt === 'sd' && s.sd ? 'sd' : null;
        return s.at;
    },
    // 上へ・下へ: 区切りをまたぐ時は、場所はそのままで本編⇄同点用が替わる。動かせなければ null、動いたら新しい番号
    step: function (i, d, go) {
        const qs = this.qs(), c = this.conf(), m = this.main(qs, c), j = i + d, on = this.on(c);
        if (i === null || i === undefined || !qs[i]) return null;
        if (on && d > 0 && i === m - 1) { if (m < 2) return null; if (go) qs[i].sd = true; return i; }
        if (on && d < 0 && i === m) { if (go) delete qs[i].sd; return i; }
        if (j < 0 || j >= qs.length) return null;
        if (go) [qs[i], qs[j]] = [qs[j], qs[i]];
        return j;
    },
    // 一覧の行（html の並び）に「サドンデス」の見出しをはさむ
    rows: function (html) {
        if (!this.on(this.conf()) || !html.length) return html.join('');
        const m = this.main(this.qs(), this.conf());
        return html.slice(0, m).concat(`<div class="sd-head"><b>${this.NAME}</b><button type="button" class="sd-add" aria-label="${this.NAME}の問題を追加">${window.App.Icons.svg('plus')}</button></div>`, html.slice(m)).join('');
    },
    // ドラッグで並べ替えた後: 見出しより下に置いた問題を同点用に。変わったら true
    drop: function (box) {
        const qs = this.qs(), was = qs.slice(), head = box.querySelector('.sd-head');
        let under = false;
        const next = [];
        [...box.children].forEach(el => {
            if (el === head) { under = true; return; }
            const q = was[parseInt(el.dataset.i ?? el.dataset.idx, 10)];
            if (!q) return;
            if (head) { if (under) q.sd = true; else delete q.sd; }
            next.push(q);
        });
        if (next.length !== was.length) return false;
        next.forEach((q, i) => { qs[i] = q; });
        this.arrange(qs, this.conf());
        return true;
    },

    // ---------- 本番 ----------
    // サドンデスの間のルール。点は入れない・引かない（rule_engine.js は c.sudden で0点にする）。oral … 口で出す早押し
    rule: function (base, oral) {
        const b = base || {}, c = { ...b, sudden: oral ? 'oral' : 'set', scoreType: 'host', hostPts: false, bombDeduct: 0, skipDeduct: 0, allCorrectBonus: 0, wrongGive: null, rpStake: null, slideNoReveal: null };
        if (c.winnerShow === 'scores') c.winnerShow = null; // 動く点が無いので、得点の画面ははさまない
        if (c.timerKind === 'pool' || c.timerKind === 'personal') c.timeLimitEnabled = 'off'; // 本編で使い切る時計は持ち込まない
        if (c.timerOnExpire === 'bomb') c.timerOnExpire = null; // 脱落で決めない
        if (!oral) return c;
        const own = b.mode === 'buzz';
        return { ...c, mode: 'buzz', readAloud: true, slideshow: null, nearPin: null, ansPick: null, typeCps: 0, timeLimitEnabled: 'off',
            buzzV: 2, buzzWrongAction: (own && b.buzzWrongAction) || 'next', buzzPenalty: (own && b.buzzPenalty) || 'none' };
    },
    // 口で出す1問（文字は持たない）。見た目は第1問と同じ
    question: function (like) {
        const q = { type: 'free_oral', q: '', correct: [], sd: true, oral: true, isAnsHidden: true, points: 1 };
        ['design', 'layout', 'align', 'cAlign'].forEach(k => { if (like && like[k] !== undefined) q[k] = like[k]; });
        return q;
    },
};
