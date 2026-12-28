/* =========================================================
 * card_rules.js — カードのルール（2026-12-19 持ち主と決めた）
 *
 *   カードはクイズとは決まりが違うので、ルール画面の 答え方・正解・誤答 をカードだけの項目にする
 *   （勝ち方・時間のタブはクイズと同じ）。
 *   ドボンモード（ダウト。choice の dobon）
 *     答え方 … 順番（決まり）・最初の人 turnFirst（席順／点の低い人から。問題形式の順番と同じ言葉 2026-12-29）
 *     正解   … セーフ uniformPts（点）
 *     誤答   … ドボンした人 cdHit（減点 wrongDeduct／0点＝持ち点が全部消える／脱落）・終わり方 cdEnd（ドボンが出たら／セーフが無くなるまで）
 *   カウントアップモード（数字予想。numgame）
 *     答え方 … 順番（決まり）・最初の人 turnFirst
 *     正解   … 勝ち方 ngWin（一番近い人が勝ち／超えさせた人の負け）・勝った人 uniformPts
 *              一番近い人が勝ちの時: 超えたら ngBust（アウト／0に戻る）・ストップ ngStop（できる／できない）
 *     誤答   … 負けた人 ngLoss（減点）
 *   勝ち方 ngWin は前は問題ごと（書く画面の「勝利条件」 q.ngRule）— 書く画面からは外し、ここだけで決める
 *   遊ぶ側は host_studio.js（startNumGame・ngFinish・_dobonContinue）と player.js（ストップの札）
 * =======================================================*/
window.App = window.App || {};

App.CardRules = {
    // 書く画面の「勝利条件」を隠し、ルールの勝ち方に合わせておく（保存する q.ngRule もそろう）
    syncForm: function () {
        const sel = document.getElementById('ng-rule');
        if (!sel) return;
        const conf = window.App.Data.currentConfig || (window.App.Data.currentConfig = {});
        if (!conf.ngWin) conf.ngWin = sel.value === 'burst' ? 'burst' : 'near';
        sel.value = conf.ngWin === 'burst' ? 'burst' : 'blackjack';
        const wrap = sel.closest('label') || sel.parentElement;
        if (wrap) wrap.classList.add('hidden');
        // スマホの書く画面は、別の所に「勝利条件」の切り替えを作っている — それも隠す
        document.querySelectorAll('[data-ng-rule-row], .cm-ng-rule').forEach(el => el.classList.add('hidden'));
    },
    describe: function (c, ctx) {
        const pts = c.uniformPts !== undefined && c.uniformPts !== '' ? Number(c.uniformPts) : 1;
        if (ctx.isDobon) {
            const hit = c.cdHit === 'out' ? 'ドボンした人は脱落' : (c.cdHit === 'zero' || (!c.cdHit && !(Number(c.wrongDeduct) > 0))) ? 'ドボンした人は持ち点が0' : Number(c.wrongDeduct) > 0 ? `ドボンした人は−${Number(c.wrongDeduct)}点` : 'ドボンした人は点なし';
            return `順番に1人ずつカードを引く${c.turnFirst === 'low' ? '（点の低い人から）' : ''}。セーフで${pts}点、${hit}。${c.cdEnd === 'all' ? 'セーフのカードが無くなるまで続ける。' : 'ドボンが出たら終わり。'}`;
        }
        const loss = Number(c.ngLoss) > 0 ? `負けた人は−${Number(c.ngLoss)}点。` : '';
        if (c.ngWin === 'burst') return `順番にカードを引き、全員で数を足していく。目標を超えさせた人の負け（ほかの人に${pts}点）。${loss}`;
        return `順番にカードを引き、自分の数を足していく。目標に一番近い人が勝ちで${pts}点。${c.ngBust === 'reset' ? '超えたら0に戻る' : '超えたらアウト'}${c.ngStop === 'off' ? '、ストップはできない' : '、途中でストップできる'}。${loss}`;
    },
};

(function () {
    const RE = window.App && window.App.RuleEngine;
    const RP = window.App && window.App.RulePanel;
    if (!RE || !RP || RP.renderFormat._cardRules) return;
    const CR = App.CardRules;
    const origCtx = RE.context;
    RE.context = function (conf, questions) {
        const ctx = origCtx.apply(this, arguments);
        // カウントアップは数字予想（numgame）だけ（前の「ブラックジャック」の形は今までどおり）
        ctx.isCount = (questions || []).some(q => q && q.type === 'numgame');
        ctx.isCard = !!(ctx.isDobon || ctx.isCount);
        return ctx;
    };
    const origMain = RE.mainRules;
    RE.mainRules = function (ctx) {
        const s = origMain.apply(this, arguments);
        if (ctx && ctx.isCard) s.push('#cd-first', '#cd-safe', '[data-rp="cdHit"]', '#cd-deduct', '#cd-end', '[data-rp="ngWin"]', '#cd-win-pts', '#cd-bust', '#cd-stop', '#cd-loss');
        return s;
    };
    const origDesc = RE.describe;
    RE.describe = function (conf, questions) {
        const ctx = this.context(conf || {}, questions);
        if (!ctx.isCard) return origDesc.apply(this, arguments);
        return CR.describe(conf || {}, ctx);
    };
    const origGuide = RE.playerGuide;
    if (origGuide) RE.playerGuide = function (conf, questions) {
        const ctx = this.context(conf || {}, questions);
        if (!ctx.isCard) return origGuide.apply(this, arguments);
        return CR.describe(conf || {}, ctx);
    };

    const origFormat = RP.renderFormat, origCorrect = RP.renderCorrect, origWrong = RP.renderWrong;
    const pts = (c) => c.uniformPts !== undefined && c.uniformPts !== '' ? c.uniformPts : 1;
    const wire = (panel, box) => {
        const c = panel._conf;
        const num = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.oninput = el.onchange = () => { fn(el); panel.soft(); }; };
        const sel = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => { fn(el.value); panel.changed(); }; };
        box.querySelectorAll('[data-rp="cdHit"], [data-rp="ngWin"]').forEach(b => {
            b.onclick = () => {
                c[b.dataset.rp] = b.dataset.val;
                if (b.dataset.rp === 'cdHit' && b.dataset.val !== 'deduct') { c.wrongDeduct = 0; c.buzzDeduct = 0; }
                CR.syncForm();
                panel.changed();
            };
        });
        sel('cd-first', v => { c.turnFirst = v === 'low' ? 'low' : 'seat'; });
        sel('cd-end', v => { c.cdEnd = v === 'all' ? 'all' : 'dobon'; });
        sel('cd-bust', v => { c.ngBust = v === 'reset' ? 'reset' : 'out'; });
        sel('cd-stop', v => { c.ngStop = v === 'off' ? 'off' : 'on'; });
        num('cd-safe', el => { c.scoreType = 'uniform'; c.uniformPts = panel.readNum(el, 1, 0); });
        num('cd-win-pts', el => { c.scoreType = 'uniform'; c.uniformPts = panel.readNum(el, 1, 0); });
        num('cd-deduct', el => { c.wrongDeduct = panel.readNum(el, 0, 0); c.buzzDeduct = c.wrongDeduct; });
        num('cd-loss', el => { c.ngLoss = panel.readNum(el, 0, 0); });
    };

    RP.renderFormat = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isCard) return origFormat.apply(this, arguments);
        const c = this._conf;
        c.mode = 'turn';
        c.turnRotateMode = 'per_q'; // 前の「回し方」は使っていなかった — 終わり方（誤答）にした
        // 問題を入れた後は書く画面の上のタブ（ドボン／カウントアップ）が消えるので、ここに今の遊び方の名前だけ（2026-12-24 確認 20）
        const fixedKind = (window.App.Data.createdQuestions || []).length ? this.row('遊び方', `<p class="rp-fixed"><b>${ctx.isDobon ? 'ドボン' : 'カウントアップ'}</b></p>`) : '';
        box.innerHTML = `
            ${fixedKind}
            ${this.head('解答権')}
            <p class="rp-fixed"><b>順番</b></p>
            ${this.row('最初の人', this.select('cd-first', [{ v: 'seat', t: '席順' }, { v: 'low', t: '点の低い人から' }], c.turnFirst === 'low' ? 'low' : 'seat'))}`;
        wire(this, box);
    };

    RP.renderCorrect = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isCard) return origCorrect.apply(this, arguments);
        const c = this._conf;
        c.scoreType = 'uniform';
        let html;
        if (ctx.isDobon) {
            html = this.row('セーフ', this.num('cd-safe', pts(c), '点'));
        } else {
            const win = c.ngWin === 'burst' ? 'burst' : 'near';
            html = `${this.head('勝ち方')}
                ${this.tiles('ngWin', [{ value: 'near', label: '一番近い人が勝ち' }, { value: 'burst', label: '超えさせた人の負け' }], win)}
                ${this.row(win === 'burst' ? 'ほかの人' : '勝った人', this.num('cd-win-pts', pts(c), '点'))}
                ${win === 'near' ? this.row('超えたら', this.select('cd-bust', [{ v: 'out', t: 'アウト' }, { v: 'reset', t: '0に戻る' }], c.ngBust === 'reset' ? 'reset' : 'out')) : ''}
                ${win === 'near' ? this.row('ストップ', this.select('cd-stop', [{ v: 'on', t: 'できる' }, { v: 'off', t: 'できない' }], c.ngStop === 'off' ? 'off' : 'on')) : ''}`;
        }
        box.innerHTML = html;
        wire(this, box);
    };

    RP.renderWrong = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isCard) return origWrong.apply(this, arguments);
        const c = this._conf;
        let html;
        if (ctx.isDobon) {
            // 決めていないセットは「0点」（前は減点・なしが標準で、ドボンしても何も起きなかった 2026-12-24 確認 6）
            if (!c.cdHit) c.cdHit = Number(c.wrongDeduct) > 0 ? 'deduct' : 'zero';
            const hit = c.cdHit === 'out' || c.cdHit === 'zero' ? c.cdHit : 'deduct';
            html = `${this.head('ドボンした人')}
                ${this.tiles('cdHit', [{ value: 'deduct', label: '減点' }, { value: 'zero', label: '持ち点0' }, { value: 'out', label: '脱落' }], hit)}
                ${hit === 'deduct' ? this.row('減点', this.num('cd-deduct', Number(c.wrongDeduct) || 0, '点', { zero: 'なし' })) : ''}
                ${this.row('終わり方', this.select('cd-end', [{ v: 'dobon', t: 'ドボンが出たら' }, { v: 'all', t: 'セーフが無くなるまで' }], c.cdEnd === 'all' ? 'all' : 'dobon'))}`;
        } else {
            html = this.row('負けた人', this.num('cd-loss', Number(c.ngLoss) || 0, '点減る', { zero: 'なし' }));
        }
        box.innerHTML = html;
        wire(this, box);
    };
    RP.renderFormat._cardRules = true;

    // 書く画面を描くたびに「勝利条件」を隠す
    const C = window.App.Creator;
    if (C && C.renderForm && !C.renderForm._cardRules) {
        const orig = C.renderForm;
        C.renderForm = function () {
            const r = orig.apply(this, arguments);
            try { if (this.currentType === 'numgame') CR.syncForm(); } catch (e) { /* noop */ }
            return r;
        };
        C.renderForm._cardRules = true;
    }
})();
