/* =========================================================
 * flow_quiz.js — スライドショーの「流れる」問題（App.Flow）
 *
 *   選択肢（項目）が1つずつ一定の間隔で流れ、流れた物はもう答えられない。
 *     pick … 流れる4択。「これ」を1回だけ押す（押した項目が答え。先に押せば後の項目は見ない）。
 *            違うと思えば「スルー」（その項目はもう選べない）。最後まで選ばなければ最後の選択肢が答え。何も押さない組は未解答
 *            答え方が「早い者勝ち」の時（conf.flowBy 'grab'）は「取る」。だれが取ったかを決めるのは司会者の端末だけ（下の Grab）
 *     two  … 流れる2択。言葉を1つずつ、左か右のグループに分ける（その言葉が出ている間は変えられる）
 *   流れる位置は時計（status.timer）から出す。止めれば流れも止まる。
 *     status.timer.flow = { kind, n, ms, lead } … scenes.js flowTimer（lead: 流れ始めるまでの、問題を読む時間）
 *   答えの持ち方・点・答えたかどうかは rule_engine.js（FLOW_THRU・flowFinal・answered・twoMarks・partialOf・flowRight・grabMiss）だけで決める。
 *   流れる2択の答えの文字（どの画面も）は、下の twoText・twoRows から作る。
 *   解答者のスマホ（player.js）とモニター（viewer.js）が同じ数え方を使う。
 * =======================================================*/

window.App = window.App || {};

App.Flow = {
    esc: function (v) {
        return String(v === undefined || v === null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    },

    // 今どの項目か — { i: 流れている番号（まだなら -1）, n, ended: 全部流れた }
    position: function (st, q, serverNow) {
        const n = (q && Array.isArray(q.c)) ? q.c.length : 0;
        const t = st && st.timer;
        const f = t && t.flow;
        // 早い者勝ちで正解が取られたら、そのカードのまま（先のカードは出さない）
        const won = this.won(st, q);
        if (won >= 0) return { i: won, n, ended: false, frac: 0 };
        // 時計が無いのは、流れる前か締め切った後（解答の発表の間に「まもなく」と出ていた）
        if (!f || !window.App.TimerView) return { i: -1, n, ended: !!(st && st.step && !['standby', 'question', 'answering', 'reveal_q'].includes(st.step)) };
        const remain = window.App.TimerView.remainingMs(t, serverNow);
        const elapsed = Math.max(0, (Number(t.totalMs) || 0) - remain);
        const ms = Number(f.ms) || 3000, lead = Number(f.lead) || 0;
        const ended = remain <= 0 || st.step === 'closed';
        if (!ended && elapsed < lead) return { i: -1, n, ended: false, frac: 0 };
        const run = elapsed - lead;
        return { i: ended ? n : Math.min(n - 1, Math.floor(run / ms)), n, ended, frac: ended || run >= n * ms ? 1 : (run % ms) / ms };
    },

    // ---------- 早い者勝ち（カード奪取） ----------
    // 正解を取られたカードの番号（まだなら -1）。取ったカードは status.takenChoices・takenBy（番号 → 名前）
    won: function (st, q) {
        const RE = window.App.RuleEngine, ok = st && st.takenChoices ? RE.flowCorrects(q) : [];
        const i = ok.length ? RE.flowTaken(st.takenChoices).find(x => ok.includes(x)) : undefined;
        return i === undefined ? -1 : i;
    },
    // そのカードを取った人 { name, ok }（まだなら null）
    tookBy: function (st, q, i) {
        const RE = window.App.RuleEngine;
        if (!st || i < 0 || !RE.flowTaken(st.takenChoices).includes(i)) return null;
        return { name: String((st.takenBy || {})[i] || ''), ok: RE.flowCorrects(q).includes(i) };
    },
    tookHtml: function (t) { return `<i class="fl-mk"></i><span>${this.esc(t.name)}</span>`; },
    // 流れた数（残り枚数を隠す時は「2 / ?」）
    countText: function (pos, n, hide) { return pos.i < 0 ? `全${hide ? '?' : n}個` : `${Math.min(pos.i + 1, n)} / ${hide ? '?' : n}`; },

    // 司会者の端末: 届いた「取る」から、だれがどのカードを取ったかを決める（S … App.Studio）
    //   押した物は本人の行の ngPick { q 問題の番号, i カード, t 届いた時刻, at 押した時刻 }。決めたら消す。
    //   同じカードは、早押しと同じ決まり（最初の1人が届いてから少し待ち、押した時刻が早い人。host_studio.js buzzEffectiveTime）。
    //   どのカードかは、押した時に見えていた物（次に変わってから届いた押しも、1枚あとまでは受ける）。
    //   決めた物は 本人の lastAnswer（取った番号の並び）と status.takenChoices・takenBy に書く。点は「正解」の段で judgeSimultaneous が1回だけ付ける
    Grab: {
        HOLD: 1200, // 誤答の時、取った人と✕を見せて止めておく間
        q: function () { return (window.App.Data.studioQuestions || [])[window.App.State.currentQIndex]; },
        on: function (S) { return S.currentStepId === 2 && window.App.RuleEngine.grabOn(window.App.Data.currentConfig, this.q()); },
        row: (id) => window.db.ref(`rooms/${window.App.State.currentRoomId}/players/${id}`),
        status: (v) => window.db.ref(`rooms/${window.App.State.currentRoomId}/status`).update(v),
        stop: function (S) { [S._grabWait, S._grabHold].forEach(clearTimeout); S._grabWait = S._grabHold = null; },
        // 問題を出した時（「1つ戻る」で戻った時は、控えた時点の物が残る）
        start: function (S) {
            this.stop(S);
            if (!this.on(S) || (window.App.HostConsole && window.App.HostConsole._restoring)) return;
            S._grabTakes = [];
            this.status({ takenChoices: null, takenBy: null });
            Object.entries(window.App.Data.players || {}).forEach(([id, p]) => { if (p && (p.ngPick || p.lastAnswer !== undefined)) this.row(id).update({ ngPick: null, lastAnswer: null }); });
        },
        won: function (S) { const q = this.q(); return !!q && window.App.RuleEngine.flowRight(q, (S._grabTakes || []).map(x => x.i)); },
        presses: function (players) {
            const qi = window.App.State.currentQIndex;
            return Object.entries(players || {}).filter(([, p]) => p && p.ngPick && p.ngPick.q === qi && Number.isInteger(p.ngPick.i))
                .map(([id, p]) => ({ id, p, i: p.ngPick.i, t: Number(p.ngPick.t) || 0, at: Number(p.ngPick.at) || 0 }));
        },
        check: function (S, players) {
            if (!this.on(S)) { this.stop(S); return; }
            if (S._grabBusy || S._grabWait || !this.presses(players).length) return;
            // 決まるまで流れを止める（止めている間・見せている間に届いた時は、始めの動き方のまま）
            if (!S._grabHold) { S._grabRan = !!(S._timer && S._timer.running); S.pauseTimer(); }
            S._grabWait = setTimeout(() => {
                S._grabWait = null;
                S._grabBusy = true; // 決めている間の書き込みで、もう一度ここに入らないように
                try { this.decide(S); } finally { S._grabBusy = false; }
                this.check(S, window.App.Data.players);
            }, S.BUZZ_WINDOW_MS);
        },
        decide: function (S) {
            if (!this.on(S)) return;
            const F = window.App.Flow, q = this.q(), n = q.c.length, takes = S._grabTakes = S._grabTakes || [];
            const pos = F.position({ step: 'reveal_q', timer: S._timer }, q, 0), cur = pos.ended ? n : pos.i;
            const list = this.presses(window.App.Data.players)
                .map(x => ({ ...x, at: S.buzzEffectiveTime({ buzzTime: x.t, buzzPressAt: x.at }) })).sort((a, b) => a.at - b.at);
            let last = null;
            list.forEach(x => {
                this.row(x.id).update({ ngPick: null });
                const live = x.p.isAlive !== false && !x.p.cleared && !(S._sudden && !S._sudden[x.id]);
                if (!live || this.won(S) || x.i < 0 || x.i >= n || Math.abs(x.i - cur) > 1 || takes.some(k => k.i === x.i)) return;
                takes.push({ i: x.i, id: x.id, name: x.p.name || '---' });
                this.row(x.id).update({ lastAnswer: takes.filter(k => k.id === x.id).map(k => k.i), answerTime: x.t || x.at, answerPressAt: x.at });
                last = x;
            });
            if (!last) { if (!S._grabHold) this.go(S, null); return; }
            const ok = this.won(S), t = S._timer, f = t && t.flow, over = !f || t.remainMs <= 0; // over … 流れ終わったあとに届いた
            const from = f ? f.lead + last.i * f.ms : 0;
            if (!ok && !over) this.clock(S, Math.min(Math.max(t.totalMs - t.remainMs, from), from + f.ms - 1)); // ✕は、取ったカードの所で止めて見せる
            this.status({ ...window.App.Scenes.st.taken(takes.map(x => ({ k: x.i, name: x.name }))), ...(ok ? { step: 'closed' } : {}) });
            S.sendJudgeCue(ok, last.p.name);
            clearTimeout(S._grabHold); S._grabHold = null;
            if (ok) {
                const ph = document.querySelector('#studio-q-number-large .hc-phase');
                if (ph) ph.textContent = '締め切り';
                return;
            }
            if (over) return;
            // 少し見せてから、次のカードの頭から流す
            const qi = window.App.State.currentQIndex;
            S._grabHold = setTimeout(() => {
                S._grabHold = null;
                if (!this.on(S) || window.App.State.currentQIndex !== qi) return;
                let k = last.i + 1;
                while (takes.some(x => x.i === k)) k++;
                this.go(S, k);
            }, this.HOLD);
        },
        // 流れを、始まりから ms の所に（止めたまま）
        clock: function (S, ms) { S._timer.remainMs = Math.max(0, S._timer.totalMs - ms); S._timer.running = false; S._writeTimer(); },
        // k枚目の頭から続ける（null … 今の所から）。もう無ければ締め切り
        go: function (S, k) {
            const t = S._timer;
            if (!t || !t.flow) return;
            if (k !== null) this.clock(S, k < this.q().c.length ? t.flow.lead + k * t.flow.ms : t.totalMs);
            if (t.remainMs <= 0) { if (k !== null) S._onTimerExpire(); return; }
            if (S._grabRan) S.resumeTimer();
        },
    },

    // ---------- 流れる2択の答え ----------
    KEYS: ['blue', 'red'], // 左・右の色（解答者のボタンとモニターで同じ）
    // 言葉ごとの [{ word, side: 選んだ側（'0'/'1'、まだは ''）, name: グループの名前, ok }]
    twoRows: function (q, ans) {
        const a = String(ans ?? ''), ok = window.App.RuleEngine.twoMarks(q, a);
        return (q.c || []).map((word, i) => {
            const side = a[i] === '0' || a[i] === '1' ? a[i] : '';
            return { word, side, name: side ? String((q.sides || [])[side] || '') : '', ok: ok[i] };
        });
    },
    // 問題の形（書く画面とまとめ作成で同じ）— correct は言葉の順に '0' 左・'1' 右・'_' まだ
    twoData: function (sides, c, correct) {
        return { sides, c, correct, correctIndex: null, mode: 'single', multi: false, multiCorrect: null, ox: null, shuffle: false };
    },
    // まとめ作成の書き方（書き出す twoLines と、読む twoRead は対）
    //   問題文 → 「動物／植物」（左／右）→ 流す順に「ライオン：動物」。名前が空・同じ時は「左」「右」。まだの言葉は「ライオン：」
    SIDE: ['左', '右'],
    _twoNamed: function (sides) { return !!sides[0] && !!sides[1] && sides[0] !== sides[1]; },
    twoLines: function (q) {
        const one = (v) => String(v ?? '').replace(/\s*\n\s*/g, ' ').trim();
        const sides = [0, 1].map(i => one((q.sides || [])[i]).replace(/／/g, '/'));
        const names = this._twoNamed(sides) ? sides : this.SIDE;
        return [one(q.q), sides.join('／'), ...this.twoRows(q, q.correct).map(r => `${one(r.word)}：${r.side ? names[r.side] : ''}`)];
    },
    twoRead: function (lines) {
        const [q, ...rest] = lines.map(l => String(l || '').trim()).filter(Boolean);
        if (!q || !rest.length) return null;
        // 「言葉：名前」の言葉（違えば null）
        const cut = (l, name) => {
            if (!l.endsWith(name)) return null;
            const head = l.slice(0, l.length - name.length).trimEnd();
            return /.[:：]$/.test(head) ? head.slice(0, -1).trim() : null;
        };
        const pair = rest[0].split(rest[0].includes('／') ? '／' : '/').map(x => x.trim());
        // 「AC／DC：バンド」は言葉（コロンのある行は、下の言葉がその名前を使っている時だけグループの行）
        const head = pair.length === 2 && (!/[:：]/.test(rest[0]) || rest.slice(1).some(l => pair.some(n => n && cut(l, n))));
        const words = head ? rest.slice(1) : rest;
        // グループの行が無ければ、先に出た名前から左・右
        const seen = [...new Set(words.map(l => ((/.[:：]\s*([^:：]+)$/.exec(l) || [])[1] || '').trim()).filter(Boolean))];
        const sides = head ? pair : seen.every(n => this.SIDE.includes(n)) ? ['', ''] : [seen[0], seen[1] || ''];
        if (!words.length) return null;
        const names = this._twoNamed(sides) ? [sides, this.SIDE] : [this.SIDE, sides];
        const c = [];
        let correct = '';
        words.forEach(l => {
            let word = null, side = '_';
            for (const set of names) for (const i of [0, 1]) if (word === null && set[i] && (word = cut(l, set[i])) !== null) side = String(i);
            c.push(word !== null ? word : cut(l, '') ?? l);
            correct += side;
        });
        return { q, ...this.twoData(sides, c, correct) };
    },
    // 「動物: ライオン・クマ ／ 植物: バラ」
    twoText: function (q, ans) {
        const rows = this.twoRows(q, ans);
        return ['0', '1'].map(s => ({ n: (q.sides || [])[s] || '', w: rows.filter(r => r.side === s).map(r => r.word) })).filter(x => x.w.length).map(x => `${x.n}: ${x.w.join('・')}`).join(' ／ ');
    },
    // 解答者の結果の一覧 — 言葉と正しいグループ。marks … 自分の答えの合い外れを付ける
    twoList: function (q, ans, marks) {
        const mine = this.twoRows(q, ans), ic = (n) => (typeof PL === 'undefined' ? '' : PL.ic(n, 16)); // PL … player.js の絵
        return `<span class="sort-res-list">${this.twoRows(q, q.correct).map((r, i) => {
            const m = marks ? (mine[i].ok ? 'hit' : 'miss') : '';
            return `<span class="sort-res-item${m ? ` is-${m}` : ''}"><span>${this.esc(r.word)}</span><u class="fl-side fl-${this.KEYS[r.side]}">${this.esc(r.name)}</u>${m ? `<em class="sr-mk">${ic(m === 'hit' ? 'check' : 'wrong')}</em>` : ''}</span>`;
        }).join('')}</span>`;
    },
    // モニターの問題文（色はデザインの「文字 › 問題文」）
    qHtml: function (q) { return `<div class="fl-q" style="color:var(--tv-ink, ${this.esc((q.design || {}).qTextColor || 'inherit')})">${this.esc(q.q || '')}</div>`; },
    // モニターの正解 — グループごとの2つの列
    twoReveal: function (mainText, q) {
        const rows = this.twoRows(q, q.correct);
        ['flexDirection', 'justifyContent', 'alignItems'].forEach(k => { mainText.style[k] = ''; });
        mainText.innerHTML = `<div class="fl-res">${this.qHtml(q)}<div class="fl-cols">${['0', '1'].map(s =>
            `<div class="fl-col"><b class="fl-side fl-${this.KEYS[s]}">${this.esc((q.sides || [])[s])}</b>${rows.filter(r => r.side === s).map(r => `<span>${this.esc(r.word)}</span>`).join('')}</div>`).join('')}</div></div>`;
    },
    // 正解者の帯・解説まで画面に入る大きさに（言葉が多い時も、帯が言葉に重ならない）
    fitReveal: function (mainText) {
        const box = mainText.querySelector('.fl-res'), strip = mainText.querySelector(':scope > .rv-strip');
        if (!box) return;
        if (strip) { strip.classList.add('rv-flow'); box.appendChild(strip); }
        const stage = document.getElementById('viewer-content');
        for (let k = 1; k >= 0.4; k -= 0.05) { box.style.setProperty('--fl-k', k.toFixed(2)); if (box.scrollHeight <= stage.clientHeight * 0.96) break; }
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
    //   opts: { kind, status(), now(), answer(): 今の答え, send(答え), hide 残り枚数を隠す, grab 早い者勝ち, pressed(): 押して決まるのを待っているか, take(番号) }
    mountPlayer: function (container, q, opts) {
        const box = document.createElement('div');
        box.className = `fl-player fl-${opts.kind}${opts.grab ? ' fl-grab' : ''}`;
        container.appendChild(box);
        const n = q.c.length, two = opts.kind === 'two', RE = window.App.RuleEngine;
        const picked = () => { const a = opts.answer(); return a !== null && a !== undefined && a !== '' && a !== RE.FLOW_THRU; };
        const sideAt = (i) => String(opts.answer() ?? '')[i] || '';
        let lastKey = '', thru = -1; // thru … スルーした項目（その項目はもう選べない）
        const draw = () => {
            const pos = this.position(opts.status(), q, opts.now());
            const took = opts.grab && !pos.ended ? this.tookBy(opts.status(), q, pos.i) : null, wait = !!opts.grab && opts.pressed();
            const key = `${pos.i}|${pos.ended}|${two ? sideAt(pos.i) : opts.grab ? `${took ? took.name : ''}|${wait}` : `${picked()}|${thru}`}`;
            box.style.setProperty('--fl-frac', String(pos.frac || 0));
            if (key === lastKey) return;
            lastKey = key;
            let html = `<div class="fl-count">${this.countText(pos, n, opts.hide)}</div>`;
            // ボタンの場所はいつも空けておく（まもなく・終了・答えた後で、言葉の札が動かない）。答えた後は選んだ物をそこに
            const seat = '<div class="fl-keys is-seat"><button type="button" class="answer-btn fl-key" disabled>・</button></div>';
            const mine = two || opts.grab ? null : picked() ? opts.answer() : pos.ended && !opts.hide && opts.answer() === RE.FLOW_THRU ? n - 1 : null; // スルーだけの組は、最後の選択肢が答え（前は「T」と出ていた）
            const after = () => mine === null ? seat : `<div class="fl-keys"><div class="fl-mine">${this.esc(q.c[mine] || '')}</div></div>`;
            if (pos.i < 0) {
                html += '<div class="fl-now fl-wait">まもなく</div>' + seat;
            } else if (pos.ended) {
                html += '<div class="fl-now fl-wait">終了</div>' + after();
            } else {
                const cur = pos.i;
                html += `<div class="fl-now"><span class="fl-text">${this.esc(q.c[cur])}</span>${took ? '' : '<i class="fl-bar"></i>'}</div>`;
                // 早い者勝ち: 取られたら、ボタンの場所に取った人と〇✕
                if (opts.grab) html += `<div class="fl-keys">${took ? `<div class="fl-took ${took.ok ? 'is-ok' : 'is-ng'}">${this.tookHtml(took)}</div>` : `<button type="button" class="answer-btn btn-blue fl-key fl-go" data-a="take"${wait ? ' disabled' : ''}>取る</button>`}</div>`;
                else if (two) html += `<div class="fl-keys">${['0', '1'].map(s => `<button type="button" class="answer-btn btn-${this.KEYS[s]} fl-key${sideAt(cur) === s ? ' btn-selected' : ''}" data-a="${s}">${this.esc((q.sides || [])[s])}</button>`).join('')}</div>`;
                else if (!picked()) {
                    const off = thru === cur ? ' disabled' : '';
                    // 最後の項目に「スルー」は無い（ここまで選ばなければ、これが答え）。残り枚数を隠す時は出す
                    html += `<div class="fl-keys">${cur < n - 1 || opts.hide ? `<button type="button" class="answer-btn fl-key fl-thru${thru === cur ? ' btn-selected' : ''}" data-a="thru"${off}>スルー</button>` : ''}<button type="button" class="answer-btn btn-blue fl-key fl-go" data-a="pick"${off}>これ</button></div>`;
                } else html += after();
            }
            // 流れた項目は出さない（下に一覧で残ると、後からも選べるように見えた — テスター69）
            box.innerHTML = html;
            box.querySelectorAll('.fl-key').forEach(b => {
                b.onclick = () => {
                    const now = this.position(opts.status(), q, opts.now());
                    if (now.i !== pos.i || now.ended) return; // 押した時に次の項目へ変わっていたら数えない
                    if (opts.grab) {
                        if (!opts.pressed() && !this.tookBy(opts.status(), q, now.i)) { b.disabled = true; opts.take(now.i); }
                    } else if (two) {
                        const a = Array.from({ length: n }, (_, k) => sideAt(k) || '_');
                        a[now.i] = b.dataset.a;
                        opts.send(a.join(''));
                    } else if (!picked() && thru !== now.i) {
                        if (b.dataset.a === 'thru') { thru = now.i; opts.send(RE.FLOW_THRU); } else opts.send(now.i);
                    }
                    draw();
                };
            });
        };
        this._loop(box, draw);
        return box;
    },

    // ---------- モニター ----------
    //   問題文の下に、流れている項目を大きく・流れた項目を小さく
    mountMonitor: function (mainText, q, st, kind, now, conf) {
        const RE = window.App.RuleEngine, grab = RE.grabOn(conf, q), hide = RE.flowHide(conf);
        const box = document.createElement('div');
        box.className = `fl-monitor fl-${kind}${grab ? ' fl-grab' : ''}`;
        box.style.color = (q.design || {}).qTextColor || '';
        mainText.innerHTML = `${this.qHtml(q)}`;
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
            // 早い者勝ち: 取った人の名前と〇✕を、カードの下のふちに（カードの大きさは変えない）
            const took = grab && !pos.ended ? this.tookBy(st, q, pos.i) : null;
            const dots = [];
            for (let k = 0; k < n; k++) dots.push(`<i class="${k < pos.i || pos.ended ? 'fl-d-past' : k === pos.i ? 'fl-d-now' : ''}"></i>`);
            // 流れる2択: 2つのグループは、読む時間から出しておく
            const sides = kind === 'two' ? `<div class="fl-sides">${['0', '1'].map(s => `<b class="fl-side fl-${this.KEYS[s]}">${this.esc((q.sides || [])[s])}</b>`).join('')}</div>` : '';
            box.innerHTML = `<div class="fl-now">${cur}${took ? `<div class="fl-took ${took.ok ? 'is-ok' : 'is-ng'}">${this.tookHtml(took)}</div>` : pos.i >= 0 && !pos.ended ? '<i class="fl-bar"></i>' : ''}</div>${sides}<div class="fl-dots">${hide ? `<b>${this.countText(pos, n, true)}</b>` : dots.join('')}</div>`;
        };
        this._loop(box, draw);
        return box;
    },
};
