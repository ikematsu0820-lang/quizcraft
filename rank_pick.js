/* =========================================================
 * rank_pick.js — 順位予想（2026-12-14 持ち主の指示で新しいゲーム）
 *
 *   中身は並べ替え（type: 'sort'）の形をそのまま使う。
 *     q.c       … 候補（混ぜて出す — host_studio.js shuffleQuestions）
 *     q.correct … 当たり（上位◯位）の記号を順位の順に（例 'CAD'）。候補より少ない
 *     q.rp      … 'order' 順位モード（上位◯位を順番通りに当てる。3連単・馬単・ランキング当て）
 *                 'set'   顔ぶれモード（上位◯位に入るものを順不同で当てる。3連複・馬連・複勝）
 *                 'hb'    ヒット＆ブローモード（位置まで合えばヒット、入っていればブロー。当てるまで何回でも）
 *   作る画面: 候補を書き、当たりを上から順に右の四角でチェック（チェックした数が「上位◯位」）
 *   解答者: 候補を押して上位◯位の枠を埋めて「決定」。ヒット＆ブローは当てるまで送り直す（回数が少ない人が上）
 *   判定・正解表示は並べ替えと同じ道（isCorrect だけここ）
 * =======================================================*/
window.App = window.App || {};

App.RankPick = {
    MODES: [['order', '順位モード'], ['set', '顔ぶれモード'], ['hb', 'ヒット＆ブロー']], // 3つ並ぶので、3つ目は「モード」を付けると切れる
    _keep: false,

    // ---------------------------------------------------------
    // 判定
    // ---------------------------------------------------------
    correctStr: function (q) {
        return Array.isArray(q.correct) ? q.correct.map(i => String.fromCharCode(65 + Number(i))).join('') : String(q.correct || '');
    },
    isCorrect: function (q, ans) {
        if (ans === null || ans === undefined) return false;
        const c = this.correctStr(q), a = String(ans);
        if (q && q.rp === 'set') return a.length === c.length && a.split('').sort().join('') === c.split('').sort().join('');
        return a === c;
    },
    // ヒット（位置まで合う）・ブロー（入っているが位置が違う）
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
    D: { rpPts: 10, rpPartPts: 2, rpSetPts: 10, rpPerPts: 3, rpHbFirst: 10, rpHbStep: 2, rpHbMax: 0, rpN: 3 },
    val: function (c, k) {
        const v = (c || {})[k];
        return v === undefined || v === null || v === '' || isNaN(Number(v)) ? this.D[k] : Number(v);
    },
    score: function (conf, q, ans, tries) {
        const c = conf || {};
        if (ans === null || ans === undefined || ans === '') return { win: false, pts: 0, hits: 0 };
        const right = this.correctStr(q), a = String(ans);
        const win = this.isCorrect(q, a);
        const mode = q.rp || 'order';
        if (mode === 'hb') {
            const n = Math.max(1, Number(tries) || 1);
            return { win, pts: win ? Math.max(1, this.val(c, 'rpHbFirst') - this.val(c, 'rpHbStep') * (n - 1)) : 0, hits: 0 };
        }
        if (mode === 'set') {
            const hits = a.split('').filter(ch => right.includes(ch)).length;
            if (c.rpSetBy === 'per') return { win, pts: hits * this.val(c, 'rpPerPts'), hits };
            return { win, pts: win ? this.val(c, 'rpSetPts') : 0, hits };
        }
        let hits = 0;
        for (let i = 0; i < right.length; i++) if (a[i] && a[i] === right[i]) hits++;
        if (win) return { win, pts: this.val(c, 'rpPts'), hits };
        return { win, pts: c.rpPart === 'per' ? hits * this.val(c, 'rpPartPts') : 0, hits };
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
                snap.forEach(pSnap => {
                    const p = pSnap.val();
                    if (!p || p.lastResult) return;
                    if (p.cleared || p.isAlive === false) return;
                    const answered = !(p.lastAnswer === null || p.lastAnswer === undefined);
                    const r = this.score(conf, q, p.lastAnswer, p.hbTries);
                    const ms = answered && RE ? RE.answerElapsedMs(p, openAt) : null;
                    pSnap.ref.update({
                        periodScore: (p.periodScore || 0) + r.pts,
                        totalScore: (p.totalScore || 0) + r.pts,
                        lastResult: r.win ? 'win' : 'lose',
                        lastGain: r.pts > 0 ? r.pts : null,
                        partialHits: !r.win && r.pts > 0 ? r.hits : null,
                        lastElapsedMs: ms,
                        ...studio._resultFields(p, r.win)
                    });
                    if (r.win) wins.push({ key: pSnap.key, p, ms, pts: r.pts });
                });
                // 点の多い順（同じなら早い順）— モニターの演出用
                wins.sort((x, y) => (y.pts - x.pts) || ((x.ms === null ? Infinity : x.ms) - (y.ms === null ? Infinity : y.ms)));
                wins.forEach(w => studio.recordWinner(w.key, w.p.name, w.pts));
                window.db.ref(`rooms/${roomId}/status`).update({
                    speedRanking: wins.slice(0, 10).map((w, i) => ({ name: w.p.name || '---', ms: w.ms, rank: i + 1 }))
                });
            });
        });
    },

    // 当たりを本番で司会者が入れる（ルール › 答え方 › 当たり）— 当たりが空の問題だけ
    needsResult: function (q) {
        const c = App.Data.currentConfig || {};
        return !!(q && q.rp && q.rp !== 'hb' && c.rpBy === 'host' && !this.correctStr(q));
    },
    // 上の順位から1つずつ選ぶ。やめたら false
    askResult: async function (q, idx) {
        const D = window.App.Dialog;
        if (!D) return false;
        const conf = App.Data.currentConfig || {};
        const items = (q.c || []).map((txt, i) => ({ txt, label: String.fromCharCode(65 + i) }));
        const n = Math.min(Math.max(1, this.val(conf, 'rpN')), Math.max(1, items.length - 1));
        const pick = [];
        for (let i = 0; i < n; i++) {
            const left = items.filter(it => !pick.includes(it.label));
            const v = await D.choose('', left.map(it => ({ label: `${it.label}  ${it.txt}`, value: it.label })), { title: `当たり ${i + 1}位` });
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
        return this.correctStr(q).length || this.val(conf, 'rpN');
    },

    // ---------------------------------------------------------
    // 作る画面
    // ---------------------------------------------------------
    // 形式選びの「順位予想」— 一斉・一律の並べ替えとして始め、上の切り替えでモードを選ぶ
    start: function () {
        const C = window.App.Creator, PS = window.App.PlayStyle;
        if (!C || !PS) return;
        this._keep = true;
        C.rankPick = 'order';
        try {
            PS.start('sort', { id: 'all_same', conf: { mode: 'normal', scoreType: 'uniform' }, label: '一斉・一律' });
        } finally { this._keep = false; }
        C.rankPick = 'order';
        if (C.renderForm) C.renderForm('sort');
    },
    rankedCount: function () {
        return [...document.querySelectorAll('#creator-choices-list .sort-order-input')].filter(h => h.value).length;
    },
    // スマホの見出し（creator_mobile.js sectionLabels）
    sectionText: function () {
        const n = this.rankedCount();
        return n ? `候補（当たり: 上位${n}位）` : '候補（当たりを上から順にチェック）';
    },
    renderTabs: function (C) {
        document.querySelectorAll('#rank-style-tabs').forEach(el => el.remove());
        if (!C || C.currentType !== 'sort' || !C.rankPick) return;
        const area = document.getElementById('creator-monitor-q-area');
        if (!area || !area.parentNode) return;
        const cur = C.rankPick;
        const tabs = document.createElement('div');
        tabs.id = 'rank-style-tabs';
        tabs.className = 'pb-style-tabs';
        tabs.innerHTML = `<div class="seg-ctl rp-seg" role="radiogroup" aria-label="遊び方">${this.MODES.map(([v, t]) =>
            `<button type="button" role="radio" aria-checked="${v === cur}" data-style="${v}" class="${v === cur ? 'on' : ''}">${t}</button>`).join('')}</div>`;
        area.parentNode.insertBefore(tabs, area);
        // 並べ替えの「項目」は、順位予想では「候補」
        document.querySelectorAll('#sort-add-btn, #choice-add-btn').forEach(el => { if (/項目を追加/.test(el.textContent)) el.textContent = '＋ 候補を追加'; });
        tabs.querySelectorAll('button').forEach(b => {
            b.onclick = () => {
                if (b.dataset.style === C.rankPick) return;
                // 書く欄の形は3つとも同じなので、描き直さずに印だけ変える
                //   （前は書く画面を描き直していて、切り替えるたびに欄が縮んでから伸びていた — 2026-12-14 持ち主の指摘）
                C.rankPick = b.dataset.style;
                tabs.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
                const CI = window.App.CreatorInput;
                if (CI && CI.sectionLabels) CI.sectionLabels();
            };
        });
    },
    // 開いた問題・セットから、順位予想かを決める
    syncFrom: function (C, type, data) {
        if (this._keep) return;
        if (type !== 'sort') { if (type) C.rankPick = null; return; }
        if (data && data.rp) { C.rankPick = data.rp; return; }
        if (data && data.c && data.c.length && !data.rp && data.correct && String(data.correct).length === data.c.length) return; // 並べ替えの問題
        const qs = window.App.Data.createdQuestions || [];
        const rp = qs.find(q => q && q.rp);
        if (rp && !C.rankPick) C.rankPick = rp.rp;
    },

    // ---------------------------------------------------------
    // 解答者
    // ---------------------------------------------------------
    _hb: null,
    renderPlayer: function (box, q, roomId, playerId) {
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const items = (q.c || []).map((txt, i) => ({ txt, label: String.fromCharCode(65 + i) }));
        const rc = (typeof roomConfig !== 'undefined' && roomConfig) || {};
        const n = Math.max(1, Math.min(this.countOf(q, rc), (q.c || []).length || 1));
        const mode = q.rp || 'order';
        const maxTries = mode === 'hb' ? this.val(rc, 'rpHbMax') : 0;
        const key = `${roomId}|${q.q || ''}|${(q.c || []).join('/')}`;
        if (!this._hb || this._hb.key !== key) this._hb = { key, log: [], done: false };
        const outOfTries = () => maxTries > 0 && this._hb.log.length >= maxTries;
        const hb = this._hb;
        let pick = [];

        box.innerHTML = '';
        const help = document.createElement('div');
        help.className = 'player-sort-help';
        const baseHelp = mode === 'set' ? `上位${n}位に入るものを${n}つ（順不同）` : `上位${n}位を順にタップ`;
        help.textContent = baseHelp;
        box.appendChild(help);

        // ヒット＆ブローの記録（送った順）
        const log = document.createElement('div');
        log.className = 'rp-log';
        box.appendChild(log);
        const paintLog = () => {
            log.hidden = mode !== 'hb' || !hb.log.length;
            log.innerHTML = hb.log.map((g, i) => `<div class="rp-log-row"><i>${i + 1}</i><span>${g.ans.split('').map(L => esc((items.find(x => x.label === L) || {}).txt || L)).join(' / ')}</span><b>${g.hit}ヒット ${g.blow}ブロー</b></div>`).join('');
        };

        const slots = document.createElement('div');
        slots.className = 'sort-seq-container sort-seq-list';
        box.appendChild(slots);
        const grid = document.createElement('div');
        grid.className = 'rp-cands';
        box.appendChild(grid);

        const row = document.createElement('div');
        row.className = 'player-control-row';
        const reset = document.createElement('button');
        reset.type = 'button';
        reset.className = 'btn-confirm-no btn-block';
        reset.textContent = 'やり直す';
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn-block btn-disabled';
        send.textContent = '決定';
        row.append(reset, send);
        box.appendChild(row);

        const paint = () => {
            slots.innerHTML = Array.from({ length: n }, (_, i) => {
                const d = items.find(x => x.label === pick[i]);
                return `<div class="sort-seq-slot${d ? ' on' : ''}"><i>${mode === 'set' ? '・' : i + 1}</i>${d ? `<b>${d.label}</b><span>${esc(d.txt)}</span>` : '<span></span>'}</div>`;
            }).join('');
            grid.querySelectorAll('button').forEach(b => {
                const on = pick.includes(b.dataset.l);
                b.classList.toggle('rp-picked', on);
                // 解答者のボタンの決まり（白い面）が強いので、選んだ印は直に付ける
                if (on) { b.style.setProperty('background', 'rgba(255, 255, 255, 0.12)', 'important'); b.style.setProperty('color', 'rgba(255, 255, 255, 0.5)', 'important'); }
                else { b.style.removeProperty('background'); b.style.removeProperty('color'); }
            });
            const full = pick.length === n && !hb.done && !outOfTries();
            if (mode === 'hb' && maxTries > 0) help.textContent = hb.done ? baseHelp : outOfTries() ? '回数切れ' : `${baseHelp}（残り${maxTries - hb.log.length}回）`;
            send.disabled = !full;
            send.classList.toggle('btn-disabled', !full);
            send.classList.toggle('btn-primary', full);
            paintLog();
        };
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
        reset.onclick = () => { pick = []; paint(); };
        send.onclick = () => {
            if (pick.length !== n || hb.done || outOfTries()) return;
            const ans = pick.join('');
            if (mode !== 'hb') { submitRank(ans); return; }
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
        paint();
    },
};

// 書く画面を描くたびに、順位予想かを合わせて、上の切り替えを描き直す
(function () {
    const C = window.App && window.App.Creator;
    if (!C || !C.renderForm || C.renderForm._rankPick) return;
    const origInit = C.initWithType;
    if (origInit) C.initWithType = function (type) {
        if (!App.RankPick._keep) this.rankPick = null;
        return origInit.apply(this, arguments);
    };
    const orig = C.renderForm;
    C.renderForm = function (type, data) {
        try { App.RankPick.syncFrom(this, type, data); } catch (e) { /* noop */ }
        const r = orig.apply(this, arguments);
        try { App.RankPick.renderTabs(this); } catch (e) { console.warn('rank_pick tabs', e); }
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
        ctx.rpModes = RPK.MODES.map(m => m[0]).filter(m => qs.some(q => q.rp === m));
        return ctx;
    };
    RE.context._rankPick = true;
    const origModes = RE.modes;
    RE.modes = function (ctx) {
        const list = origModes.apply(this, arguments);
        if (!ctx || !ctx.isRankPick) return list;
        const why = '順位予想は全員が同時に予想する形式です';
        return list.map(m => m.value === 'normal' ? { ...m, disabled: false, reason: '' } : { ...m, disabled: true, hidden: true, reason: why });
    };
    const origMain = RE.mainRules;
    RE.mainRules = function (ctx) {
        const s = origMain.apply(this, arguments);
        if (ctx && ctx.isRankPick) s.push('[data-rp="rpBy"]', '#rp-n', '#rp-pts', '#rp-part', '#rp-part-pts', '#rp-set-by', '#rp-set-pts', '#rp-per-pts', '#rp-hb-first', '#rp-hb-step', '#rp-hb-max', '[data-rp="rpReveal"]');
        return s;
    };
    const origDesc = RE.describe;
    RE.describe = function (conf, questions) {
        const ctx = this.context(conf || {}, questions);
        if (!ctx.isRankPick) return origDesc.apply(this, arguments);
        return RPK.describe(conf || {}, ctx);
    };
})();

App.RankPick.describe = function (c, ctx) {
    const v = (k) => this.val(c, k);
    const parts = ['全員が手元で同時に予想。'];
    if (c.rpBy === 'host') parts.push(`当たりは本番で司会者が入れる（上位${v('rpN')}位）。`);
    const m = ctx.rpModes || [];
    if (m.includes('order')) parts.push(`順位モードは全部当たりで${v('rpPts')}点${c.rpPart === 'per' ? `、位置が合った数×${v('rpPartPts')}点の部分点` : ''}。`);
    if (m.includes('set')) parts.push(c.rpSetBy === 'per' ? `顔ぶれモードは入った数×${v('rpPerPts')}点。` : `顔ぶれモードは全部当たりで${v('rpSetPts')}点。`);
    if (m.includes('hb')) parts.push(`ヒット＆ブローは1回目で当てて${v('rpHbFirst')}点、1回ごとに${v('rpHbStep')}点減る${v('rpHbMax') > 0 ? `（${v('rpHbMax')}回まで）` : ''}。`);
    parts.push(c.rpReveal === 'one' ? '当たりは下の順位から1つずつ発表。' : '');
    return parts.join('');
};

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
        // ヒット＆ブローだけの時は、当たりは作る時に入れる（本番で入れる道は出さない）
        const canHost = (ctx.rpModes || []).some(m => m !== 'hb');
        if (!canHost && c.rpBy === 'host') c.rpBy = 'create';
        const by = c.rpBy === 'host' ? 'host' : 'create';
        const byItems = [{ value: 'create', label: '作る時に入れる' }].concat(canHost ? [{ value: 'host', label: '本番で司会者が入れる' }] : []);
        box.innerHTML = `
            ${this.head('解答権')}
            <p class="rp-fixed"><b>一斉</b></p>
            ${this.head('当たり')}
            ${this.tiles('rpBy', byItems, by)}
            ${by === 'host' ? this.row('当てる数', this.num('rp-n', RPK.val(c, 'rpN'), '位まで', { min: 1 })) : ''}`;
        wireTiles(this, box, 'rpBy');
        wireNum(this, box, 'rp-n', 'rpN', 1);
    };

    RP.renderCorrect = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isRankPick) return origCorrect.apply(this, arguments);
        const c = this._conf, v = (k) => RPK.val(c, k);
        const modes = ctx.rpModes && ctx.rpModes.length ? ctx.rpModes : ['order'];
        const many = modes.length > 1;
        const name = Object.fromEntries(RPK.MODES);
        let html = '';
        modes.forEach(m => {
            html += this.head(many ? name[m] : '配点');
            if (m === 'order') {
                html += this.row('全部当たり', this.num('rp-pts', v('rpPts'), '点'));
                html += this.row('部分点', this.select('rp-part', [{ v: 'none', t: 'なし' }, { v: 'per', t: '合った数×点' }], c.rpPart === 'per' ? 'per' : 'none'));
                if (c.rpPart === 'per') html += this.row('1つあたり', this.num('rp-part-pts', v('rpPartPts'), '点', { min: 1 }));
            } else if (m === 'set') {
                html += this.row('点の入り方', this.select('rp-set-by', [{ v: 'all', t: '全部当たりで' }, { v: 'per', t: '入った数×点' }], c.rpSetBy === 'per' ? 'per' : 'all'));
                html += c.rpSetBy === 'per' ? this.row('1つあたり', this.num('rp-per-pts', v('rpPerPts'), '点', { min: 1 }))
                    : this.row('全部当たり', this.num('rp-set-pts', v('rpSetPts'), '点'));
            } else if (m === 'hb') {
                html += this.row('1回目で当たり', this.num('rp-hb-first', v('rpHbFirst'), '点', { min: 1 }));
                html += this.row('1回ごとに', this.num('rp-hb-step', v('rpHbStep'), '点減る', { zero: '減らない' }));
                html += this.row('回数の上限', this.num('rp-hb-max', v('rpHbMax'), '回', { zero: 'なし' }));
            }
        });
        html += this.head('発表');
        html += this.tiles('rpReveal', [{ value: 'one', label: '下の順位から1つずつ' }, { value: 'all', label: '一度に' }], c.rpReveal === 'one' ? 'one' : 'all');
        box.innerHTML = html;
        wireNum(this, box, 'rp-pts', 'rpPts', 0);
        wireNum(this, box, 'rp-part-pts', 'rpPartPts', 1);
        wireNum(this, box, 'rp-set-pts', 'rpSetPts', 0);
        wireNum(this, box, 'rp-per-pts', 'rpPerPts', 1);
        wireNum(this, box, 'rp-hb-first', 'rpHbFirst', 1);
        wireNum(this, box, 'rp-hb-step', 'rpHbStep', 0);
        wireNum(this, box, 'rp-hb-max', 'rpHbMax', 0);
        wireSel(this, box, 'rp-part', 'rpPart');
        wireSel(this, box, 'rp-set-by', 'rpSetBy');
        wireTiles(this, box, 'rpReveal');
    };

    RP.renderWrong = function (box) {
        const ctx = box && this.ctx();
        if (!ctx || !ctx.isRankPick) return origWrong.apply(this, arguments);
        box.innerHTML = '<p class="rp-fixed"><b>なし</b></p>';
    };
    RP.renderFormat._rankPick = true;
})();
