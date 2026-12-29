/**
 * 競馬（予想の「競馬」— rank_pick.js）のモニターの板（2026-12-29 持ち主「全部はい」ダービーの点検）
 *   出題中: 下の帯に券種ごとの倍率（持ち点を賭けない時は点）— oddsStrip
 *   正解: 1〜9位の行を伏せて並べた板。開いた順位だけめくる（4位以下はまとめて小さく、3・2・1位は大きな行を1つずつ、1位の前に少し間）
 *         下の帯に解答者の名前札。めくるたびに、もう当たらない人の札を暗くする。全部開いたら当たり（+点）とハズレ（−点）
 *   開く順番と数は司会者の進行（status.rpShown / rpLen — host_studio.js）。この画面は読むだけ
 *   見た目は style_viewer.css「競馬の板」。色はテーマの色（--th-*）だけ
 */
window.App = window.App || {};
App.KeibaBoard = {
    esc: function (t) { return String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },
    RPK: function () { return window.App && window.App.RankPick; },
    // 競馬の問題か（券種を作る画面で選んだ物。前の「上位◯位」・ルーレット・ヒット＆ブローは今までの画面）
    applies: function (q) {
        const R = this.RPK();
        return !!(R && R.isKeiba && R.isKeiba(q) && q.type === 'sort');
    },
    // 入っている当たり（候補の番号）。9位まで
    order: function (q) {
        const R = this.RPK();
        return R.correctStr(q).split('').map(ch => ch.charCodeAt(0) - 65).filter(i => i >= 0 && i < (q.c || []).length).slice(0, 9);
    },
    // 開く順のまとまり — 4位以下（発表する数より下）をまとめて1回、そのあと 3位・2位・1位 を1つずつ
    groups: function (q, conf) {
        const R = this.RPK();
        const L = this.order(q).length;
        const top = Math.min(L, R.revealLen(q, conf));
        const rest = [];
        for (let r = top + 1; r <= L; r++) rest.push(r);
        const g = rest.length ? [rest] : [];
        for (let r = top; r >= 1; r--) g.push([r]);
        return g;
    },
    // 開いている順位（1から）。「一度に」は全部。「下から1つずつ」は司会者が開いた数だけ
    //   rpLen がまとまりの数なら 4位以下→3→2→1 の数え方、上位の数なら前の数え方（3→2→1 のあと4位以下）
    opened: function (q, conf, st) {
        const L = this.order(q).length;
        const all = Array.from({ length: L }, (_, i) => i + 1);
        if (!(conf && conf.rpReveal === 'one') || !st || st.rpShown === undefined || st.rpShown === null) return all;
        const shown = Math.max(0, Number(st.rpShown) || 0), len = Number(st.rpLen) || 0;
        const G = this.groups(q, conf);
        if (shown >= len && len) return all;
        if (len === G.length) return [].concat(...G.slice(0, shown));
        const top = Math.min(L, this.RPK().revealLen(q, conf));
        const out = [];
        for (let r = top; r > top - shown && r >= 1; r--) out.push(r);
        return out;
    },
    // その人の馬券が、開いた順位だけでもう当たらないか（open: 順位 → 記号）
    dead: function (q, conf, p, open) {
        const R = this.RPK();
        const a = String(p && p.lastAnswer || '');
        if (!a) return false;
        const H = (q.c || []).length;
        const key = R.betKeyOf(q, p.rpBet);
        const b = key && R.bet(key, R.topN(q, conf), H);
        if (!b) return false;
        const at = (ch) => { for (const r in open) if (open[r] === ch) return Number(r); return 0; };
        if (b.key === 'waku') {
            const W = R.wakuOf(H);
            return [1, 2].some(r => open[r] && !a.includes(String(W[open[r].charCodeAt(0) - 65])));
        }
        const letters = a.split('');
        if (b.ordered) return letters.some((ch, i) => (open[i + 1] && open[i + 1] !== ch) || (at(ch) && at(ch) !== i + 1));
        if (letters.some(ch => at(ch) > b.need)) return true;
        const known = Array.from({ length: b.need }, (_, i) => open[i + 1]);
        if (b.need === b.n && known.some(ch => ch && !letters.includes(ch))) return true;
        if (known.every(Boolean) && letters.some(ch => !known.includes(ch))) return true;
        return false;
    },

    // ---------------------------------------------------------
    // 正解の板
    // ---------------------------------------------------------
    _seen: null, // { q: 問題の番号, open: 前に描いた時に開いていた順位 }
    PAUSE: 1.2, // 1位をめくる前の間（秒）
    LAST_MS: 2100, // 1位を押してからめくり終わるまで（解答者の手元はこの間、結果を出さない — player.js rpRevealWait）
    render: function (V, box, q, st) {
        const R = this.RPK();
        const conf = V.config || {};
        const esc = (t) => this.esc(t);
        const order = this.order(q);
        const L = order.length;
        const openList = this.opened(q, conf, st);
        const open = {};
        openList.forEach(r => { open[r] = String.fromCharCode(65 + order[r - 1]); });
        const done = openList.length >= L;
        const qk = String(st.qIndex);
        const before = this._seen && this._seen.q === qk ? this._seen.open : [];
        this._seen = { q: qk, open: openList.slice() };
        const fresh = openList.filter(r => !before.includes(r));
        // めくる時間 — 一度に開く時も下から順に少しずつ。1位は少し間をおいてから（2026-12-29 持ち主「1位の前に少し間」）
        //   一度に開く時は短く流す（解答者の手元はモニターの動きが終わるまで待つ — player.js rpRevealWait）
        const freshTop = fresh.filter(r => r <= 3).sort((x, y) => y - x);
        const restFresh = fresh.some(x => x > 3);
        const delayOf = (r) => {
            if (!fresh.includes(r)) return null;
            if (r > 3) return 0.1;
            const k = freshTop.indexOf(r);
            if (freshTop.length > 1) return (restFresh ? 0.4 : 0.05) + k * (restFresh ? 0.3 : 0.15);
            return r === 1 ? this.PAUSE : 0;
        };
        const top = Math.min(3, L);
        const cell = (r) => {
            const ix = order[r - 1];
            const on = !!open[r];
            const d = delayOf(r);
            const anim = on && d !== null ? ` style="animation-delay:${d.toFixed(2)}s"` : '';
            const img = on && Array.isArray(q.cImg) && q.cImg[ix] ? `<img class="kb-img" src="${esc(q.cImg[ix])}" alt="">` : '';
            const face = on ? `<span class="kb-face${d !== null ? ' kb-flip' : ''}"${anim}><i>${String.fromCharCode(65 + ix)}</i>${img}<b>${esc((q.c || [])[ix])}</b></span>` : '<span class="kb-face kb-shut"></span>';
            return `<div class="kb-row${r <= 3 ? ' kb-big' : ''}${on ? ' on' : ''}"><em>${r}<small>位</small></em>${face}</div>`;
        };
        const restRanks = [];
        for (let r = 4; r <= L; r++) restRanks.push(r);
        const pl = Object.values(V._players || {}).filter(p => p && p.name && p.isAlive !== false);
        const stake = R.stakeOn(conf, q);
        const chips = pl.map(p => {
            const answered = !(p.lastAnswer === null || p.lastAnswer === undefined || p.lastAnswer === '');
            if (!answered) return `<span class="kb-who off">${esc(p.name)}</span>`;
            if (done && p.lastResult) {
                const win = p.lastResult === 'win';
                const g = win ? Number(p.lastGain) || 0 : -(Number(p.lastLoss) || 0);
                const tag = g > 0 ? `+${g}` : g < 0 ? `−${-g}` : '';
                return `<span class="kb-who ${win ? 'win' : 'lose'}">${esc(p.name)}${tag ? `<b>${tag}</b>` : ''}</span>`;
            }
            return `<span class="kb-who${this.dead(q, conf, p, open) ? ' off' : ''}">${esc(p.name)}</span>`;
        }).join('');
        // 全部開いたら、当たった券種の倍率（持ち点を賭ける時）
        const pay = done && Array.isArray(st.rpPayout) ? st.rpPayout.map(x => x && x.k ? `<span>${esc(x.k)}<b>×${esc(x.x)}</b></span>` : '').join('') : '';
        const ww = done && R.betsOf(q).includes('waku') ? R.wakuWin(q) : null;
        const waku = ww ? `<span>枠連<b>${ww.join('・')}</b></span>` : '';
        box.style.flexDirection = ''; box.style.justifyContent = ''; box.style.alignItems = '';
        box.innerHTML = `<div class="kb">
            <div class="kb-q">${esc(q.q)}</div>
            <div class="kb-board">
                <div class="kb-top" style="--kb-n:${top}">${Array.from({ length: top }, (_, i) => cell(i + 1)).join('')}</div>
                ${restRanks.length ? `<div class="kb-rest" style="--kb-n:${Math.min(restRanks.length, 6)}">${restRanks.map(cell).join('')}</div>` : ''}
            </div>
            ${pay || waku ? `<div class="kb-pay">${pay}${waku}</div>` : ''}
            ${chips ? `<div class="kb-names${stake ? ' kb-stake' : ''}">${chips}</div>` : ''}
        </div>`;
        if (fresh.length && V.sceneSfx) { try { V.sceneSfx('seFlip'); } catch (e) { /* noop */ } }
    },

    // ---------------------------------------------------------
    // 出題中の倍率の帯（モニター）
    // ---------------------------------------------------------
    oddsStrip: function (V, st) {
        const stage = document.getElementById('viewer-content');
        if (!stage) return;
        let el = document.getElementById('viewer-kodds');
        const q = st ? (V.questions || [])[st.qIndex] : null;
        const R = this.RPK();
        const on = !!(q && this.applies(q) && ['question', 'answering', 'reveal_q', 'closed'].includes(st.step));
        stage.classList.toggle('has-kodds', on);
        if (!on) { if (el) el.remove(); return; }
        const conf = V.config || {};
        const H = (q.c || []).length;
        const stake = R.stakeOn(conf, q);
        const cells = R.betsOf(q).filter(k => !(stake && k === 'waku')).map(k => {
            const b = R.bet(k, R.topN(q, conf), H);
            const v = stake ? `×${R.odds(q, k)}` : k === 'trio' && conf.rpSetBy === 'per' ? `1つ${R.val(conf, 'rpPerPts')}点` : `${R.val(conf, R.betPtsKey(k))}点`;
            return b ? `<div><span>${this.esc(b.name)}</span><b>${this.esc(v)}</b></div>` : '';
        }).join('');
        if (!el) { el = document.createElement('div'); el.id = 'viewer-kodds'; stage.appendChild(el); }
        if (el.dataset.k !== cells) { el.dataset.k = cells; el.innerHTML = cells; }
    },
};
