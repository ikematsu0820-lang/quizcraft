/**
 * 競馬（予想の「競馬」— rank_pick.js）のモニターの板（2026-12-29 持ち主「全部はい」ダービーの点検）
 *   出題中: 下の帯に券種ごとの倍率（持ち点を賭けない時は点）— oddsStrip
 *   正解: 1〜9位の行を伏せて並べた板。開いた順位だけめくる（4位以下はまとめて小さく、3・2・1位は大きな行を1つずつ、1位の前に少し間）
 *         右の列に解答者ごとの馬券。めくるたびに、もう当たらない人を暗くする。全部開いたら当たり（+点）とハズレ（−点）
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
        // 全部開いたら、当たった券種の倍率（持ち点を賭ける時）・枠連の当たりの枠番
        const pay = done && Array.isArray(st.rpPayout) ? st.rpPayout.map(x => x && x.k ? `<span>${esc(x.k)}<b>×${esc(x.x)}</b></span>` : '').join('') : '';
        const ww = done && R.betsOf(q).includes('waku') ? R.wakuWin(q) : null;
        const waku = ww ? `<span>枠連<b>${ww.join('・')}</b></span>` : '';
        box.style.flexDirection = ''; box.style.justifyContent = ''; box.style.alignItems = '';
        this._side = this.sideHtml(V, q, st, open, done);
        box.innerHTML = `<div class="kb">
            <div class="kb-q">${esc(q.q)}</div>
            <div class="kb-main">
                <div class="kb-board">
                    <div class="kb-top" style="--kb-n:${top}">${Array.from({ length: top }, (_, i) => cell(i + 1)).join('')}</div>
                    ${restRanks.length ? `<div class="kb-rest" style="--kb-n:${Math.min(restRanks.length, 3)}">${restRanks.map(cell).join('')}</div>` : ''}
                    ${pay || waku ? `<div class="kb-pay">${pay}${waku}</div>` : ''}
                </div>
                <div class="kb-side">${this._side}</div>
            </div>
        </div>`;
        this.fit(box);
        this.fitSide(box.querySelector('.kb-side'));
        // 書体が後から届いた時は、測り直す（字の幅と行の高さが変わる）
        if (document.fonts && document.fonts.status === 'loading') document.fonts.ready.then(() => { const s2 = box.querySelector('.kb-side'); if (s2) { this.fit(box); this.refitSide(s2); } });
        box.querySelectorAll('.kb-img').forEach(im => { if (!im.complete) im.onload = () => this.fit(box); }); // 写真の幅が決まると名前の場所が狭くなる
        if (fresh.length && V.sceneSfx) { try { V.sceneSfx('seFlip'); } catch (e) { /* noop */ } }
    },

    // 長い名前を「…」で切らない（2026-12-31 持ち主「3つとも直して」— 前は「サンドウィッ…」「明石家…」）
    //   パネルの字と同じ: 横に7割まで詰め、もっと長い名前は言葉の切れ目で2行（panel_board.js halve）。まとめて測ってから、まとめて直す
    SQ: 0.7,
    fit: function (root) {
        const PB = window.App.PanelBoard;
        const names = [...root.querySelectorAll('.kb-face b')];
        names.forEach(b => { if (b.classList.contains('is-two')) { b.textContent = b.textContent; b.classList.remove('is-two'); } b.style.fontSize = ''; b.style.transform = ''; });
        const m = names.map(b => ({ b, w: b.clientWidth, need: b.scrollWidth, h: b.parentElement.clientHeight, f: parseFloat(getComputedStyle(b).fontSize) }));
        const fix = [];
        m.forEach(({ b, w, need, h, f }) => {
            if (!w || need <= w) return;
            let em = 1;
            if (w / need < this.SQ) {
                const two = PB && PB.halve ? PB.halve(b.textContent) : null;
                em = w / need / this.SQ * 0.97; // 1行のまま字を小さくする時
                // 2行の時は、枠の上下に少し余白を残す（2026-12-31 持ち主。前は枠すれすれ）
                const long = two ? need * Math.max(...two.map(t => [...t].length)) / [...b.textContent].length : 0;
                const em2 = two ? Math.min(1, h * 0.86 / (f * 2.3), w / long / this.SQ * 0.97) : 0;
                if (em2 > em) { em = em2; PB.twoLines(b, two); }
                b.style.fontSize = `${em.toFixed(3)}em`;
            }
            fix.push({ b, w });
        });
        const wide = fix.map(({ b }) => Math.max(b.scrollWidth, ...[...b.children].map(s => s.scrollWidth)));
        fix.forEach(({ b, w }, i) => { if (wide[i] > w) b.style.transform = `scaleX(${(w / wide[i]).toFixed(3)})`; });
    },

    // 右の列: 解答者ごとの馬券（名前・券種・倍率・賭けた点・選んだ候補）。もう当たらない人は暗く、全部開いたら +点／−点
    //   （前は正解の行の右半分が空き、外れて点を失った人が出なかった — ダービーの点検 8）
    sideHtml: function (V, q, st, open, done) {
        const R = this.RPK();
        const conf = V.config || {};
        const esc = (t) => this.esc(t);
        const H = (q.c || []).length;
        const stake = R.stakeOn(conf, q);
        const pl = Object.values(V._players || {}).filter(p => p && p.name && p.isAlive !== false);
        const rows = pl.map(p => {
            const a = p.lastAnswer;
            const answered = !(a === null || a === undefined || a === '');
            const key = answered ? R.betKeyOf(q, p.rpBet) : null;
            const b = key ? R.bet(key, R.topN(q, conf), H) : null;
            const x = b && stake ? R.odds(q, key, a) : null;
            const tag = [b ? b.name : '', x ? `×${x}` : '', b && stake && p.rpStake ? `${Math.max(1, Math.floor(Number(p.rpStake) || 1))}点` : ''].filter(Boolean).join(' ');
            const wk = R.ansText(q, a);
            const picks = !answered ? '' : wk || String(a).split('').map(ch => (q.c || [])[ch.charCodeAt(0) - 65] || ch).join('　');
            let cls = '', res = '';
            if (!answered) cls = ' off';
            else if (done && p.lastResult) {
                const win = p.lastResult === 'win';
                const g = win ? Number(p.lastGain) || 0 : -(Number(p.lastLoss) || 0);
                cls = win ? ' win' : ' lose';
                res = g > 0 ? `+${g}` : g < 0 ? `−${-g}` : '';
            } else if (this.dead(q, conf, p, open)) cls = ' off';
            return `<div class="kb-p${cls}"><div class="kb-p1"><b>${esc(p.name)}</b>${res ? `<em>${res}</em>` : ''}</div><div class="kb-p2">${answered ? `<span>${esc(tag)}</span><i>${esc(picks)}</i>` : '<span>未解答</span>'}</div></div>`;
        }).join('');
        return `<div class="kb-plist">${rows}</div>`;
    },
    // 全員が入る詰め方にする: 馬券を折り返して全部 → 馬券は1行 → 行の余白を詰める → 名前と点だけ → それを小さく → 同じ字のまま2列 → 小さく2列
    //   （前は人数だけで決めていて、9人・10人だと下の人が画面の外に出ていた 2026-12-31 持ち主「はい、直して」。8人は本番の書体だと行が高く、
    //    馬券が消えていた・15人で字が急に小さくなった 2026-12-31 持ち主「1〜9は全部はい」）
    STEPS: ['kb-few', '', 'kb-tight', 'kb-name', 'kb-name kb-many', 'kb-name kb-many kb-two kb-lg', 'kb-name kb-many kb-two'],
    fitSide: function (side) {
        const list = side && side.querySelector('.kb-plist');
        if (!list) return;
        const n = list.childElementCount;
        let c;
        for (c of this.STEPS.slice(n <= 6 ? 0 : n <= 8 ? 1 : 3)) {
            list.className = `kb-plist ${c}`.trim();
            if (!side.clientHeight || list.offsetHeight <= side.clientHeight + 1) break;
        }
        // 1行に入らない字は横に7割まで詰め、馬券はそれでも長ければ字も少し小さく（画面の高さの2%まで）。それより長い時だけ「…」
        const rows = c === 'kb-few' ? [] : [...list.querySelectorAll(/kb-name/.test(c) ? '.kb-p1 b' : '.kb-p2 i')];
        const long = rows.map(el => ({ el, w: el.clientWidth, need: el.scrollWidth, r: el.clientWidth / Math.max(1, el.scrollWidth) })).filter(x => x.r < 1);
        long.forEach(({ el, w, need, r }) => {
            const min = el.tagName === 'I' ? this.SMALL : 1;
            if (r < this.SQ * min) return;
            const f = r < this.SQ ? r / this.SQ * 0.99 : 1;
            if (f < 1) el.style.fontSize = `${f.toFixed(3)}em`;
            el.style.flex = 'none';
            el.style.marginRight = `${Math.floor(w - need * f)}px`; // 場所は詰めた後の幅だけ取る（右の点を押し出さない）
            el.style.transformOrigin = '0 50%';
            el.style.transform = `scaleX(${Math.max(this.SQ, r).toFixed(3)})`;
        });
    },
    SMALL: 0.84,
    refitSide: function (side) { side.querySelectorAll('.kb-p1 b, .kb-p2 i').forEach(el => el.removeAttribute('style')); this.fitSide(side); },
    // 解答者の点・結果が届いた時は、右の列だけ描き直す（板はめくり直さない）
    updateLive: function (V) {
        const st = V._st;
        const box = document.querySelector('#viewer-main-text .kb-side');
        const q = st ? (V.questions || [])[st.qIndex] : null;
        if (!box || !q || !this.applies(q) || st.step !== 'reveal_correct') return;
        const order = this.order(q);
        const openList = this.opened(q, V.config || {}, st);
        const open = {};
        openList.forEach(r => { open[r] = String.fromCharCode(65 + order[r - 1]); });
        const html = this.sideHtml(V, q, st, open, openList.length >= order.length);
        if (this._side === html && box.childElementCount) return;
        this._side = html;
        box.innerHTML = html;
        this.fitSide(box);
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
