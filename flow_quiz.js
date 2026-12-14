/* =========================================================
 * flow_quiz.js — スライドショーの「流れる」問題（App.Flow）
 *
 *   選択肢（項目）が1つずつ一定の間隔で流れ、流れた物はもう答えられない。
 *     pick … 流れる4択。「これ」を1回だけ押す（押した項目が答え。先に押せば後の項目は見ない）
 *     yn   … してる・してない。項目ごとに2択（正解の印 q.correct が「してる」）
 *   流れる位置は時計（status.timer）から出す。止めれば流れも止まる。
 *     status.timer.flow = { kind, n, ms } … host_studio.js startTimeLimit が書く
 *   点の付け方・判定は rule_engine.js（flowKind・flowYn）と host_studio.js judgeSimultaneous。
 *   解答者のスマホ（player.js）とモニター（viewer.js）が同じ数え方を使う。
 * =======================================================*/

window.App = window.App || {};

App.Flow = {
    YES: 'してる',
    NO: 'してない',

    esc: function (v) {
        return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    },

    // 今どの項目か — { i: 流れている番号（まだなら -1）, n, ended: 全部流れた }
    position: function (st, q, serverNow) {
        const n = (q && Array.isArray(q.c)) ? q.c.length : 0;
        const t = st && st.timer;
        const f = t && t.flow;
        if (!f || !window.App.TimerView) return { i: -1, n, ended: !!(st && st.step === 'closed') };
        const remain = window.App.TimerView.remainingMs(t, serverNow);
        const elapsed = Math.max(0, (Number(t.totalMs) || 0) - remain);
        const ms = Number(f.ms) || 3000;
        const ended = remain <= 0 || st.step === 'closed';
        return { i: ended ? n : Math.min(n - 1, Math.floor(elapsed / ms)), n, ended, frac: ended ? 1 : (elapsed % ms) / ms };
    },

    labels: function (q) {
        return { yes: (q && q.flowYes) || this.YES, no: (q && q.flowNo) || this.NO };
    },

    // 要素が画面から外れたら止まる繰り返し
    _loop: function (el, fn) {
        if (el._flowTimer) clearInterval(el._flowTimer);
        fn();
        el._flowTimer = setInterval(() => {
            if (!document.body.contains(el)) { clearInterval(el._flowTimer); return; }
            fn();
        }, 150);
    },

    // ---------- 解答者のスマホ ----------
    //   opts: { kind, status(), now(), answered(), onPick(i), onYn(str) , mine (yn の答えの文字列) }
    mountPlayer: function (container, q, opts) {
        const box = document.createElement('div');
        box.className = `fl-player fl-${opts.kind}`;
        container.appendChild(box);
        const n = q.c.length;
        const L = this.labels(q);
        const ans = String(opts.mine || '').padEnd(n, '_').slice(0, n).split('');
        let lastKey = '';
        const draw = () => {
            const pos = this.position(opts.status(), q, opts.now());
            const done = opts.answered();
            const key = `${pos.i}|${pos.ended}|${done}|${ans.join('')}`;
            box.style.setProperty('--fl-frac', String(pos.frac || 0));
            if (key === lastKey) return;
            lastKey = key;
            let html = `<div class="fl-count">${pos.i < 0 ? `全${n}個` : `${Math.min(pos.i + 1, n)} / ${n}`}</div>`;
            if (pos.i < 0) {
                html += '<div class="fl-now fl-wait">まもなく</div>';
            } else if (pos.ended) {
                html += '<div class="fl-now fl-wait">終了</div>';
            } else {
                const cur = pos.i;
                html += `<div class="fl-now"><span class="fl-text">${this.esc(q.c[cur])}</span><i class="fl-bar"></i></div>`;
                if (opts.kind === 'pick') {
                    if (!done) html += '<button type="button" class="answer-btn btn-blue fl-go" data-a="pick">これ</button>';
                } else {
                    const a = ans[cur];
                    html += `<div class="fl-yn">
                        <button type="button" class="answer-btn btn-blue fl-go${a === '1' ? ' btn-selected' : ''}" data-a="1">${this.esc(L.yes)}</button>
                        <button type="button" class="answer-btn btn-red fl-go${a === '0' ? ' btn-selected' : ''}" data-a="0">${this.esc(L.no)}</button>
                    </div>`;
                }
            }
            // 流れた項目（もう答えられない）
            const past = [];
            for (let k = Math.min(pos.ended ? n : pos.i, n) - 1; k >= 0; k--) {
                const mark = opts.kind === 'yn' ? (ans[k] === '1' ? L.yes : ans[k] === '0' ? L.no : 'なし') : '';
                past.push(`<li><span>${this.esc(q.c[k])}</span>${mark ? `<b class="fl-mark fl-m${ans[k]}">${this.esc(mark)}</b>` : ''}</li>`);
            }
            if (past.length) html += `<ul class="fl-past">${past.join('')}</ul>`;
            box.innerHTML = html;
            box.querySelectorAll('.fl-go').forEach(b => {
                b.onclick = () => {
                    const now = this.position(opts.status(), q, opts.now());
                    if (now.i < 0 || now.ended) return;
                    if (b.dataset.a === 'pick') { if (!opts.answered()) opts.onPick(now.i); return; }
                    ans[now.i] = b.dataset.a;
                    opts.onYn(ans.join(''));
                    lastKey = '';
                    draw();
                };
            });
        };
        this._loop(box, draw);
        return box;
    },

    // ---------- モニター ----------
    //   問題文の下に、流れている項目を大きく・流れた項目を小さく
    mountMonitor: function (mainText, q, st, kind, now) {
        const box = document.createElement('div');
        box.className = `fl-monitor fl-${kind}`;
        mainText.innerHTML = `<div class="fl-q">${this.esc(q.q || '')}</div>`;
        mainText.appendChild(box);
        const n = q.c.length;
        let lastKey = '';
        const draw = () => {
            const pos = this.position(st, q, now());
            box.style.setProperty('--fl-frac', String(pos.frac || 0));
            const key = `${pos.i}|${pos.ended}`;
            if (key === lastKey) return;
            lastKey = key;
            const cur = pos.i < 0 ? '<span class="fl-wait">まもなく</span>' : pos.ended ? '<span class="fl-wait">終了</span>' : `<span class="fl-text">${this.esc(q.c[pos.i])}</span>`;
            const dots = [];
            for (let k = 0; k < n; k++) dots.push(`<i class="${k < pos.i || pos.ended ? 'fl-d-past' : k === pos.i ? 'fl-d-now' : ''}"></i>`);
            box.innerHTML = `<div class="fl-now">${cur}${pos.i >= 0 && !pos.ended ? '<i class="fl-bar"></i>' : ''}</div><div class="fl-dots">${dots.join('')}</div>`;
        };
        this._loop(box, draw);
        return box;
    },

    // 答えの文字（司会者の一覧・解答者の結果）— してる・してない は「合った数 3/5」
    ynText: function (conf, q, ans) {
        const RE = window.App.RuleEngine;
        if (!RE) return '';
        const r = RE.flowYn(conf, q, ans);
        return `合った数 ${r.hits}/${r.n}`;
    },
};
