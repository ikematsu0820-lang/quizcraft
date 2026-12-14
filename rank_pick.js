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
        const n = Math.max(1, this.correctStr(q).length || 1);
        const mode = q.rp || 'order';
        const key = `${roomId}|${q.q || ''}|${(q.c || []).join('/')}`;
        if (!this._hb || this._hb.key !== key) this._hb = { key, log: [], done: false };
        const hb = this._hb;
        let pick = [];

        box.innerHTML = '';
        const help = document.createElement('div');
        help.className = 'player-sort-help';
        help.textContent = mode === 'set' ? `上位${n}位に入るものを${n}つ（順不同）` : `上位${n}位を順にタップ`;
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
            const full = pick.length === n && !hb.done;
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
            if (pick.length !== n || hb.done) return;
            const ans = pick.join('');
            if (mode !== 'hb') { submitRank(ans); return; }
            const r = this.hitBlow(q, ans);
            hb.log.push({ ans, hit: r.hit, blow: r.blow });
            const solved = r.hit === n;
            const ref = window.db && roomId && playerId ? window.db.ref(`rooms/${roomId}/players/${playerId}`) : null;
            const upd = { hbTries: hb.log.length, hbLog: hb.log.map(g => `${g.ans}:${g.hit}:${g.blow}`) };
            const after = () => { if (solved) { hb.done = true; submitRank(ans); } };
            if (ref) ref.update(upd).then(after, after); else after();
            if (window.App.Ui && window.App.Ui.showToast) window.App.Ui.showToast(solved ? `${hb.log.length}回目で当たり` : `${r.hit}ヒット ${r.blow}ブロー`);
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
