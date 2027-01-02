/* =========================================================
 * reveal.js — 正解表示（判定演出・正解の出し方・併せて表示）と、問題ごとの欄
 *
 * 設定の画面は「デザイン › 正解表示」（renderDesign）。値はセットの currentConfig に入る:
 *   judgeCue     sound | big | big_name            判定演出（早押し・順番・指名）
 *   winnerShow   with | scores | off               正解者の発表（正解と同時／得点の画面も／なし）
 *                以前の revealTiming・rvWinners・rvGain・resultEachQ はここにまとめた（2026-12-23 持ち主）
 *   revealStyle  band | full | inline | letters    表示方法（答えが文字の形式。問題ごとに count も）
 *   revealSort   all | one                         並べ替えの並べ方
 *   revealPause  now | tame                        表示タイミング（ため演出）
 *   rvWinners / rvGain / rvCount / rvDist / rvRate   併せて表示（'on' / 'off'）
 *   playerScoreView  score | score_rank | none    解答者画面の得点（デザインの「解答者の画面」）— 読む時は必ず scoreView で
 *   rvNote   解説（'on' 一緒に / 'next' 次の画面 / 'off' なし）— 読む時は必ず noteMode で
 * 問題ごと（問題を書く画面の「解説」— mountQuestionBox。「この問題のデザイン」は前に設定した問題だけ出す。世間の正解率はやめた）:
 *   q.themeId・q.revealStyle・q.publicRate・q.commentary（q.imgReveal はモニター側だけ。画像クイズで使う予定）
 * 以前の版の design.revealStyle / revealWinners も読む。詳しくは docs/FORMATS.md「正解表示」。
 * =======================================================*/
window.App = window.App || {};

App.Reveal = {
    STYLES: [
        { v: 'band', t: '帯' },
        { v: 'full', t: '全画面' },
        { v: 'inline', t: '問題文の下' },
        { v: 'letters', t: '1文字ずつ' },
    ],
    DEF: { revealStyle: 'band', revealPause: 'now', revealSort: 'all', rvWinners: 'on', rvCount: 'off', rvDist: 'on', rvRate: 'on', rvNote: 'on', rvNoteSize: 'l', rvGain: 'off', judgeCue: 'big_name', winnerShow: 'with', playerScoreView: 'score' },
    TAME_MS: 1800,
    SCORE_VIEWS: [{ v: 'score', t: '得点のみ' }, { v: 'score_rank', t: '得点と順位' }, { v: 'none', t: 'なし' }],

    // ---------------------------------------------------------
    // 共通
    // ---------------------------------------------------------
    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
    kindOf: function (type) {
        const t = String(type || '');
        if (/^(free|assoc|letter_select)/.test(t)) return 'text';
        if (/^choice/.test(t) || t === 'dobon') return 'choice';
        if (t === 'sort') return 'sort';
        if (/^(multi|ranking)/.test(t)) return 'multi';
        return 'other';
    },
    // 今作っているセットで、答えが文字の形式か
    applies: function () {
        const C = window.App.Creator;
        return this.kindOf(C && C.currentType) === 'text';
    },
    // 値を決める: 問題 → セット（ルール） → 以前の見た目の設定 → 最初の値
    get: function (key, conf, d, q) {
        if (q && q[key] !== undefined && q[key] !== null && q[key] !== '') return q[key];
        if (conf && conf[key] !== undefined && conf[key] !== null && conf[key] !== '') return conf[key];
        if (key === 'revealStyle' && d && d.revealStyle) return d.revealStyle;
        if (key === 'rvWinners' && d && d.revealWinners === 'off') return 'off';
        return this.DEF[key];
    },
    on: function (key, conf, d, q) { return this.get(key, conf, d, q) !== 'off'; },
    // 正解者の発表 — with（正解と同時に名前と獲得点）・scores（そのあと得点の画面も）・off（出さない）
    //   前の版のセット: 1問ごとの結果を飛ばす・正解者名を出さない、のどちらかなら off
    winnerShow: function (conf, d) {
        const c = conf || {};
        if (['with', 'scores', 'off'].includes(c.winnerShow)) return c.winnerShow;
        if (c.resultEachQ === 'skip' || c.rvWinners === 'off' || (d && d.revealWinners === 'off')) return 'off';
        return 'with';
    },
    // 解答者画面の得点 — 欄（下の renderPlayer）・解答者の画面（player.js）・順位を配る司会者（host_studio.js）が同じ答えを見る
    //   見た目の値ではなくセットのルールと同じ所に持つので、テーマを替えても、残したデザインを使っても変わらない
    scoreView: function (conf) { const v = (conf || {}).playerScoreView; return this.SCORE_VIEWS.some(o => o.v === v) ? v : this.DEF.playerScoreView; },
    hasJudge: function (conf) { return ['buzz', 'turn', 'nominate'].includes((conf || {}).mode); },

    faint: function (c) { return !c || c === 'transparent' || (/rgba\([^)]*,\s*0(\.\d+)?\)$/.test(c) && parseFloat(c.split(',').pop()) < 0.35); },
    // 地の色に乗る文字の色（明るい地なら黒、暗い地なら白）
    textOn: function (bg) {
        const m = String(bg || '').match(/^#([0-9a-f]{6})$/i);
        if (!m) return '#ffffff';
        const n = parseInt(m[1], 16);
        const l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
        return l > 0.6 ? '#111111' : '#ffffff';
    },
    colors: function (d) {
        const accent = d.accentColor || (!this.faint(d.qBorderColor) ? d.qBorderColor : '') || '#f59e0b';
        const bg = !this.faint(d.revealBgColor) ? d.revealBgColor : accent;
        const fg = d.revealTextColor || this.textOn(bg);
        const line = !this.faint(d.revealBorderColor) ? d.revealBorderColor : bg;
        const qfg = d.qTextColor || this.textOn(d.mainBgColor);
        return { accent, bg, fg, line, qfg };
    },
    setVars: function (el, c) {
        el.style.setProperty('--rv-bg', c.bg);
        el.style.setProperty('--rv-fg', c.fg);
        el.style.setProperty('--rv-line', c.line);
        el.style.setProperty('--rv-accent', c.accent);
        el.style.setProperty('--rv-on-accent', this.textOn(c.accent)); // 獲得点の札の字（前は #111 固定で、暗い色の時に見えなかった 2026-12-21 朝）
        el.style.setProperty('--rv-qfg', c.qfg);
    },
    viewerConf: function () { return (window.App.Viewer && window.App.Viewer.config) || {}; },
    players: function () { return (window.App.Viewer && window.App.Viewer._players) || {}; },

    // ---------------------------------------------------------
    // 正解した人・人数・選んだ人数（モニター）
    // ---------------------------------------------------------
    isRight: function (p, q) {
        if (!p) return false;
        if (p.lastResult === 'win' || p.pendingResult === 'win') return true;
        if (q.sides) return !!p.lastAnswer && String(p.lastAnswer) === String(q.correct); // 流れる2択: 全部合った
        if (window.App.RuleEngine.flowKind(this.viewerConf(), q) === 'pick') return window.App.RuleEngine.flowRight(q, p.lastAnswer); // 流れる4択: 正解のどれか
        if (this.kindOf(q.type) === 'choice' && p.lastAnswer !== undefined && p.lastAnswer !== null && p.lastAnswer !== '') {
            const corr = (Array.isArray(q.correct) ? q.correct : [q.correctIndex !== undefined ? q.correctIndex : q.correct]).map(Number);
            if (Array.isArray(p.lastAnswer)) return JSON.stringify(p.lastAnswer.map(Number).sort()) === JSON.stringify(corr.slice().sort());
            return corr.includes(Number(p.lastAnswer));
        }
        return false;
    },
    tally: function (q, st) {
        const list = Object.values(this.players()).filter(p => p && p.name);
        // 複数正解「正解の数で競う」— 判定が届く前も、司会者と同じ決まりで一番多い1人だけ
        const RE = window.App.RuleEngine, most = RE.mostOn(this.viewerConf(), q);
        const mostId = most ? RE.mostWinId(q, Object.entries(this.players()).filter(([, p]) => p && p.name && p.isAlive !== false && !p.cleared && !p.sit).map(([id, p]) => ({ id, lastAnswer: p.lastAnswer }))) : null;
        const right1 = (p) => most ? p === this.players()[mostId] : this.isRight(p, q);
        const judged = this.hasJudge(this.viewerConf());
        const winners = (st.revealWinners && st.revealWinners.length) ? st.revealWinners
            : judged ? [] : list.filter(right1).map(p => p.name);
        const right = judged ? winners.length : list.filter(right1).length;
        const dist = {}, who = {};
        list.forEach(p => {
            const a = p.lastAnswer;
            (Array.isArray(a) ? a : [a]).forEach(v => { const i = parseInt(v); if (!isNaN(i)) { dist[i] = (dist[i] || 0) + 1; (who[i] = who[i] || []).push(p.name); } });
        });
        return { total: list.length, right, winners, dist, who };
    },
    // 選んだ人の名前を、選択肢の上にスタンプで押す（8人まで。多い時は人数の1つ）。選択肢の並びは動かさない
    //   （2026-12-28 持ち主「名前をスタンプ形式でその上から。その度にレイアウトが変わるのは違和感」）。誰も選んでいない時は空
    distLabels: function (t, i) {
        const names = (t.who && t.who[i]) || [];
        if (!names.length) return [];
        return t.total <= 8 ? names : [`${names.length}人`];
    },
    paintDist: function (b, t) {
        const labels = this.distLabels(t, b.dataset.i);
        const key = labels.join('\u0001');
        if (b.dataset.key === key) return; // 変わっていなければ押し直さない
        b.dataset.key = key;
        b.classList.toggle('rv-empty', !labels.length);
        b.textContent = '';
        const tilt = [-6, 4, -3, 7, -8, 3, -5, 6];
        labels.forEach((n, k) => {
            const st = document.createElement('span');
            st.className = 'rv-stamp';
            st.style.setProperty('--tilt', `${tilt[k % tilt.length]}deg`);
            st.style.animationDelay = `${0.35 + k * 0.12}s`;
            st.textContent = n;
            b.appendChild(st);
        });
    },

    // この問題で入った点（司会が送った revealGains → 解答者の lastGain）
    gainsOf: function (st) {
        const g = {};
        Object.values(this.players()).forEach(p => { if (p && p.name && p.lastGain && (p.lastResult === 'win' || p.pendingResult === 'win')) g[p.name] = p.lastGain; });
        (st.revealGains || []).forEach(x => { if (x && x.n && x.g) g[x.n] = x.g; });
        return g;
    },
    // 正解者の並び — 速さで点が決まるルールは速い順、ほかは点の順（参加した順はやめた 2026-12-23 持ち主）
    orderWinners: function (names) {
        const conf = this.viewerConf();
        const byName = {};
        Object.values(this.players()).forEach(p => { if (p && p.name) byName[p.name] = p; });
        const speed = ['ranked', 'first', 'first_come', 'time'].includes(conf.scoreType);
        const ms = (p) => { const v = p && p.lastElapsedMs; return (v === null || v === undefined || isNaN(v)) ? Infinity : Number(v); };
        return names.map((n, i) => ({ n, i, p: byName[n] })).sort((a, b) => {
            if (speed) { const dd = ms(a.p) - ms(b.p); if (dd) return dd; }
            const s = ((b.p && b.p.periodScore) || 0) - ((a.p && a.p.periodScore) || 0);
            return s || a.i - b.i;
        }).map(x => x.n);
    },
    whoHtml: function (q, st, t) {
        const gains = this.gainsOf(st);
        // 司会が順番を送った時（早押し・順番）はその順のまま
        const names = (st.revealWinners && st.revealWinners.length) ? t.winners : this.orderWinners(t.winners);
        return `<div class="rv-who">正解者${names.map(n => `<span class="rv-name">${this.esc(n)}${gains[n] ? `<b class="rv-gain">${this.signed(gains[n])}</b>` : ''}</span>`).join('')}</div>`;
    },
    signed: (n) => (Number(n) < 0 ? `−${-n}` : `+${n}`), // 予想で1倍より小さい倍率に張ると、当たっても減る（rank_pick.js stakePts）

    // 一緒に出すもの（正解者・人数・世間の正解率・解説）。1つの部品が1つの要素 — あとから届いた分は updateLive が部品ごとに差し替える
    extrasHtml: function (q, st, d, conf) { return this.extrasParts(q, st, d, conf).join(''); },
    extrasParts: function (q, st, d, conf) {
        const parts = [];
        const t = this.tally(q, st);
        // 連想: 何個目のヒントで当てたか・何点入ったか（一番の見せ場なので、出し方の設定にかかわらず出す F5）
        const hints = {};
        (st.revealHints || []).forEach(x => { if (x && x.n) hints[x.n] = x.h; });
        if (/^assoc/.test(q.type || '') && t.winners.length && Object.keys(hints).length) {
            const g = {};
            (st.revealGains || []).forEach(x => { if (x && x.n) g[x.n] = x.g; });
            parts.push(`<div class="rv-who rv-hint">${t.winners.map(n => `<span class="rv-name">${this.esc(n)}${hints[n] ? `<i class="rv-hint-n">ヒント${hints[n]}つ目</i>` : ''}${g[n] ? `<b class="rv-gain">+${g[n]}</b>` : ''}</span>`).join('')}</div>`);
        } else if (this.winnerShow(conf, d) !== 'off' && t.winners.length) {
            parts.push(this.whoHtml(q, st, t));
        }
        // 並べ替え・順位予想の部分点の人も、正解者の帯の下に（前は帯に出ず、点が入ったのが分からなかった 2026-12-25 朝）
        const part = this.winnerShow(conf, d) !== 'off' ? this.partHtml(q, t, conf) : '';
        if (part) parts.push(part);
        // 早押し「誤答◯回で相手に点」で点が入った人（正解者ではない）
        if (st.gaveTo && st.gaveTo.n && this.winnerShow(conf, d) !== 'off') parts.push(`<div class="rv-who rv-part">相手に点<span class="rv-name">${this.esc(st.gaveTo.n)}<b class="rv-gain">+${Number(st.gaveTo.g) || 0}</b></span></div>`);
        const stats = [];
        // 順位予想の配当（rank_pick.js judge）— 券種ごとに何倍になったか
        (st.rpPayout || []).forEach(x => { if (x && x.k) stats.push(`<span class="rv-stat">${this.esc(x.k)} <b class="rv-count">${x.x}</b>倍</span>`); });
        // 枠連を売る問題は、当たりの枠番の組（前はどの枠が当たりか出なかった 2026-12-28 持ち主）
        const RPw = q && q.type === 'sort' && q.rp && q.rp !== 'hb' && q.rp !== 'rl' && window.App.RankPick;
        const ww = RPw && RPw.betsOf(q).includes('waku') ? RPw.wakuWin(q) : null;
        if (ww) stats.push(`<span class="rv-stat">枠連 <b class="rv-count">${RPw.wakuText(ww)}</b></span>`);
        if (this.on('rvCount', conf, d, q) && t.total) stats.push(`<span class="rv-stat">正解 <b class="rv-count">${t.right}</b>人 / ${t.total}人</span>`);
        if (stats.length) parts.push(`<div class="rv-stats">${stats.join('')}</div>`);
        const note = this.noteText(q, st);
        if (note && this.noteMode(q, conf, d) === 'with') parts.push(this.noteHtml(note, conf, d, q));
        return parts;
    },
    // 部分点の人。判定は少し遅れて届くので、流れる2択は送った答えからも数える（合った数と点は rule_engine.js partialOf）
    partHtml: function (q, t, conf) {
        const RE = window.App.RuleEngine;
        // 正解の数で競う時は、当てた数を多い順に（同じ数でだれにも点が入らない時も、これで分かる）
        if (RE.mostOn(conf, q)) {
            const l = Object.values(this.players()).filter(p => p && p.name).map(p => ({ n: p.name, h: RE.mostHits(q, p.lastAnswer) })).filter(x => x.h > 0).sort((a, b) => b.h - a.h);
            return l.length ? `<div class="rv-who rv-part">正解の数${l.map(x => `<span class="rv-name">${this.esc(x.n)}<b class="rv-gain">${x.h}</b></span>`).join('')}</div>` : '';
        }
        const gain = (p) => p.lastResult ? (p.lastResult === 'lose' && Number(p.partialHits) > 0 ? Number(p.lastGain) || 0 : null)
            : q.sides ? RE.partialOf(conf, [q], q, p.lastAnswer).pts || null : null;
        const part = Object.values(this.players()).filter(p => p && p.name && !t.winners.includes(p.name)).map(p => ({ n: p.name, g: gain(p) })).filter(x => x.g !== null);
        return part.length ? `<div class="rv-who rv-part">部分点${part.map(x => `<span class="rv-name">${this.esc(x.n)}${x.g > 0 ? `<b class="rv-gain">+${x.g}</b>` : ''}</span>`).join('')}</div>` : '';
    },

    // ---------------------------------------------------------
    // 解説の出し方 — 決めるのはここだけ（2026-12-31 持ち主「一緒に・次の画面・なし」）
    //   モニター・司会者の進行・自動の進行・プレビュー・デザインの欄は、どれも noteMode を見る。
    //   with: 正解の画面に一緒に ／ next: 正解のあと、司会者が「解説を表示」で次の画面に ／ off: 出さない
    //   正解の画面に解説の置き場がない形式（多答・盤・ドボン・競馬・ルーレット・数字予想）は、いつも next
    //   （前は書いた解説がモニターに一度も出なかった）
    // ---------------------------------------------------------
    noteText: function (q, st) { return String((st && st.commentary) || (q && q.commentary) || '').trim(); },
    noteWith: function (q, conf) {
        if (window.App.Place.on(q, conf)) return false; // 自由に置いた画面には、解説の場所が無い
        const kind = this.kindOf(q.type);
        if (!['text', 'choice', 'sort'].includes(kind) || (window.App.PanelBoard && window.App.PanelBoard.is(q))) return false;
        if (kind === 'choice' && (q.type === 'dobon' || q.mode === 'dobon' || q.mode === 'multi' || q.multi)) return false;
        if (kind === 'sort' && (q.rp === 'rl' || (window.App.KeibaBoard && window.App.KeibaBoard.applies(q)))) return false;
        return !((conf || {}).nearPin && /^free/.test(q.type));
    },
    noteMode: function (q, conf, d) {
        if (!q || q.isAnsHidden || this.kindOf(q.type) === 'other') return 'off';
        const v = this.get('rvNote', conf, d || q.design || {}, q);
        return v === 'off' ? 'off' : v === 'next' || !this.noteWith(q, conf) ? 'next' : 'with';
    },
    // 解説の画面を出している所か（司会者が status.noteQ に問題の番号を書く。正解・盤の段はそのままなので、解答者の端末は変わらない）
    noteOn: function (q, st, conf) { return !!st && st.noteQ === st.qIndex && this.noteMode(q, conf) === 'next' && !!this.noteText(q, st); },
    // 読み終わるまでの間（司会者のいない進行で、次へ進むまで）
    noteMs: function (q) { return Math.min(20000, Math.max(5000, 2000 + this.noteText(q).length * 100)); },
    // 解説の画面 — 上に正解の帯、下に解説を大きく。読める一番大きい字は fitAlone が決める
    noteScreen: function (mainText, q, st, still) {
        const d = q.design || {}, V = window.App.Viewer;
        const plain = (v) => this.esc(String(v ?? '').replace(/<[^>]*>/g, '')).trim();
        const board = !!(window.App.PanelBoard && window.App.PanelBoard.is(q));
        // 答えが1つに決まらない形式（多答・盤・ドボン）は、正解の代わりに問題文
        const one = !/^(multi|ranking)/.test(q.type || '') && !board && !(q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi));
        const ans = one ? plain(st.correct || (V && V.getAnswerString(q))) : '';
        const head = ans || plain(q.q);
        mainText.innerHTML = '';
        if (window.App.ChoiceSkin) window.App.ChoiceSkin.frame(document.getElementById('viewer-content'), mainText, board || window.App.Place.on(q, V && V.config) ? { ...d, stageFrame: null } : d, st); // 盤・自由に置いた画面には外枠がないので、解説の画面でも出さない
        const box = document.createElement('div');
        box.className = 'rv-next' + (still ? ' rv-still' : '');
        this.setVars(box, this.colors(d));
        const n = head.length;
        box.innerHTML = `${head ? `<div class="rv-next-head">${ans ? '<span class="rv-mark">正解</span>' : ''}<b class="rv-next-ans" style="font-size:${n > 60 ? 3.4 : n > 24 ? 4.4 : 6.4}cqh;">${head}</b></div>` : ''}<div class="rv-next-body">${this.noteHtml(this.noteText(q, st), {}, d, q, this.NEXT_MAX)}</div>`;
        mainText.appendChild(box);
        this._live = null;
        if (V && V.keepVisible) V.keepVisible();
    },

    // ---------------------------------------------------------
    // 解説の文字の大きさ（2026-12-31 持ち主「解説がかなり圧迫される」）
    //   デザインで選んだ大きさ（中・大・特大）は「一番大きい時」。問題・ヒント・選択肢・正解・名前が読める大きさで
    //   全部見えることを先に守り、解説はその残りに入る大きさまで小さくする（下限は舞台の高さの2.6%）。
    //   下限でも入らない長さは、入る行数で「…」（プレビューの「文字切れ」に出る）
    // ---------------------------------------------------------
    NOTE_MAX: { m: 3, l: 4.4, xl: 6 },
    NOTE_MIN: 2.6,
    NEXT_MAX: 6.4, // 次の画面に出す時
    noteHtml: function (note, conf, d, q, top) {
        const max = top || this.NOTE_MAX[this.get('rvNoteSize', conf, d, q)] || this.NOTE_MAX.l;
        return `<div class="rv-note" data-max="${max}" style="font-size:${max}cqh;">${this.esc(note)}</div>`;
    },
    // note: 解説（なくてもよい）、others: [{ el, base, lo(解説の大きさ) }] 解説と場所を分け合う文字（cqh）、ok: 全部見えているか
    //   1 ほかの文字を「解説より大きく、読める大きさ」に置いて、入る一番大きい解説を探す
    //   2 その解説のまま、ほかの文字を入る一番大きい所まで戻す
    fitNote: function (note, others, ok) {
        const MIN = this.NOTE_MIN;
        const size = (el, v) => el.style.setProperty('font-size', `${v.toFixed(2)}cqh`, 'important');
        // 問題や選択肢より大きな解説にはしない
        const max = note ? Math.max(MIN, Math.min(parseFloat(note.dataset.max) || this.NOTE_MAX.l, ...others.filter(o => !o.sub).map(o => o.base))) : MIN;
        const lines = (n) => { note.classList.toggle('rv-cut', !!n); note.style.setProperty('-webkit-line-clamp', n || ''); };
        const low = (o, n) => Math.min(o.base, o.lo(n));
        const at = (n) => { if (note) size(note, n); others.forEach(o => size(o.el, low(o, n))); return ok(); };
        if (note) lines(0);
        let n = MIN, fits = at(max);
        if (fits) n = max;
        else if (note) {
            let lo = Math.round(MIN * 10), hi = Math.round(max * 10) - 1;
            fits = at(MIN);
            while (fits && lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (at(mid / 10)) lo = mid; else hi = mid - 1; }
            n = lo / 10;
            size(note, n); // 最後に試した大きさが、入らなかった大きさのことがある
        }
        let floor = (o) => low(o, n);
        if (!fits) { // 読める大きさのままでは入らない: ほかの文字も下限まで下げ、それでもだめなら解説を入る行数で切る
            floor = (o) => Math.min(o.base, o.min || MIN);
            const least = () => { others.forEach(o => size(o.el, floor(o))); return ok(); };
            fits = least();
            if (!fits && note) {
                let lo = 1, hi = Math.max(1, Math.round(note.offsetHeight / (parseFloat(getComputedStyle(note).lineHeight) || 1)) - 1);
                while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); lines(mid); if (ok()) lo = mid; else hi = mid - 1; }
                lines(lo);
                fits = ok();
            }
        }
        const set = (k) => { others.forEach(o => size(o.el, Math.max(floor(o), o.base * k))); return ok(); };
        let lo = 0, hi = 20;
        if (fits) while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); if (set(mid * 0.05)) lo = mid; else hi = mid - 1; }
        set(lo * 0.05);
        return { top: n >= max - 0.05, ok: fits };
    },
    // 問題の枠のない正解の画面（全画面・解答のカードの上の帯・得点の一覧の上の帯）と、並べ替えの一覧
    fitAlone: function (box, stage) {
        const note = box.querySelector('.rv-note');
        const cqh = (e) => e.getBoundingClientRect && parseFloat(getComputedStyle(e).fontSize) / stage.clientHeight * 100;
        const base = (e) => { if (!e.dataset.rvFs) e.dataset.rvFs = cqh(e).toFixed(3); return +e.dataset.rvFs; };
        const next = box.querySelector(':scope > .rv-next');
        if (next) {
            const body = next.querySelector('.rv-next-body'), ans = next.querySelector('.rv-next-ans');
            // 帯の字は、帯に入る大きさのまま（解説が長くても、解説と分け合って小さくしない）
            if (ans) for (let v = base(ans); v > 2.55; v -= 0.2) { ans.style.fontSize = `${v.toFixed(2)}cqh`; if (ans.parentElement.offsetHeight <= stage.clientHeight * 0.24 && ans.scrollWidth <= ans.clientWidth + 1) break; }
            this.fitNote(note, [], () => note.offsetHeight <= body.clientHeight + 1);
            return true;
        }
        const full = box.querySelector(':scope > .rv-full');
        if (full) {
            const ans = full.querySelector('.rv-ans, .rv-letters');
            const inside = () => { const a = full.firstElementChild, z = full.lastElementChild; return a.offsetTop >= stage.clientHeight * 0.03 && z.offsetTop + z.offsetHeight <= full.clientHeight - stage.clientHeight * 0.03 && ans.scrollWidth <= ans.clientWidth + 1; };
            this.fitNote(note, [{ el: ans, base: base(ans), lo: (n) => n * 2.4 }], inside);
            return true;
        }
        const wall = box.querySelector(':scope > .th-wall-band');
        if (wall) {
            if (!note) return true;
            const grid = box.querySelector(':scope > .th-wall');
            const rows = grid ? getComputedStyle(grid).gridTemplateRows.split(' ').length : 0;
            const keep = Math.min(60, Math.max(40, rows * 15)); // 解答のカードに残す高さ
            const was = note.style.fontSize + note.style.webkitLineClamp;
            this.fitNote(note, [], () => wall.offsetHeight <= stage.clientHeight * (1 - keep / 100));
            const V = window.App.Viewer;
            if (grid && was !== note.style.fontSize + note.style.webkitLineClamp) V.fitAnswerText(grid);
            return true;
        }
        const rows = box.querySelector('.sa-rows');
        if (rows) {
            if (!note) return false;
            const col = rows.parentElement;
            const parts = [...rows.querySelectorAll('.sa-t, .sa-n')];
            parts.forEach(e => { if (!e.dataset.fs0) e.dataset.fs0 = cqh(e); });
            this.fitNote(note, parts.map(el => { const s = el.classList.contains('sa-n') ? 0.8 : 1; return { el, sub: s < 1, base: +el.dataset.fs0, lo: (n) => s * Math.max(3.4, n * 1.15), min: s * this.NOTE_MIN }; }),
                () => col.scrollHeight <= col.clientHeight + 1 && rows.scrollHeight <= rows.clientHeight + 1 && ![...rows.children].some(r => [...r.children].some(e => e.offsetHeight > r.clientHeight + 1)));
            return true;
        }
        const band = box.querySelector(':scope > .rv-band');
        if (band && note && !box.querySelector('.q-area')) { this.fitNote(note, [], () => band.offsetHeight <= stage.clientHeight * 0.5); return true; }
        return false;
    },

    // ---------------------------------------------------------
    // ため（正解は……）— true の間は呼び出し側は正解を描かない。ルーレットの盤には「ため」が無い
    // ---------------------------------------------------------
    tameOn: function (q, conf, d) { return !(q && q.type === 'sort' && q.rp === 'rl') && this.get('revealPause', conf, d || (q && q.design) || {}, q) === 'tame'; },
    // まだためている間か（正解はまだ出さない）
    waiting: function (q, st, d, conf) { return this.tameOn(q, conf, d) && this._tamed !== `${st.qIndex}`; },
    holding: function (mainText, q, st, d, conf) {
        conf = conf || this.viewerConf();
        if (!this.waiting(q, st, d, conf)) return false;
        const key = `${st.qIndex}`;
        mainText.querySelectorAll('.rv-tame').forEach(e => e.remove());
        const el = document.createElement('div');
        el.className = 'rv-tame';
        this.setVars(el, this.colors(d || {}));
        el.innerHTML = '<span>正解は</span><i></i><i></i><i></i>';
        mainText.appendChild(el);
        if (!this._tameTimer) {
            this._tameTimer = setTimeout(() => {
                this._tameTimer = null;
                this._tamed = key;
                const V = window.App.Viewer;
                const cur = V && V._st;
                if (cur && String(cur.qIndex) === key && ['reveal_correct', 'answer'].includes(cur.step)) V.render(cur);
            }, this.TAME_MS);
        }
        return true;
    },
    // 正解の画面から離れたら、次の発表でまたためる・動きを付ける
    resetFor: function (st) {
        if (!st || ['reveal_correct', 'answer'].includes(st.step)) return;
        this._tamed = undefined;
        this._shown = null;
        this._live = null;
    },
    // 同じ発表を描き直す時（得点の更新など）は動きを付けない
    stillKey: function (st) {
        const key = `${st.qIndex}`;
        const still = this._shown === key;
        this._shown = key;
        return still;
    },

    // ---------------------------------------------------------
    // 答えが文字の形式（一問一答・連想・文字パネル）
    // ---------------------------------------------------------
    numParts: function (s) {
        const m = String(s || '').trim().match(/^([^\d\-]*)(-?[\d,]*\.?\d+)(.*)$/);
        if (!m) return null;
        const n = parseFloat(m[2].replace(/,/g, ''));
        if (isNaN(n)) return null;
        return { pre: m[1], n, post: m[3], comma: /,/.test(m[2]) || Math.abs(n) >= 10000, dec: (m[2].split('.')[1] || '').length };
    },
    fmtNum: function (v, p) {
        const s = v.toFixed(p.dec);
        if (!p.comma) return s;
        const [a, b] = s.split('.');
        return a.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (b ? '.' + b : '');
    },
    countUp: function (el, p) {
        const t0 = performance.now(), dur = 1600;
        const step = (now) => {
            if (!el.isConnected) return;
            const k = Math.min(1, (now - t0) / dur);
            el.textContent = this.fmtNum(p.n * (1 - Math.pow(1 - k, 3)), p);
            if (k < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    },

    render: function (mainText, q, st, d, conf) {
        d = d || {};
        conf = conf || this.viewerConf();
        let style = this.get('revealStyle', conf, d, q);
        const still = this.stillKey(st);
        const raw = String(st.correct || '');
        const ans = this.esc(raw);
        const len = raw.length;
        const size = d.revealFontSize ? window.App.Themes.size(d, d.revealFontSize) : null;
        const extras = this.extrasHtml(q, st, d, conf);
        const num = style === 'count' ? this.numParts(raw) : null;
        if (style === 'count' && !num) style = 'full';
        if (window.App.Place.shown(mainText) && (style === 'inline' || window.App.Place.late(window.App.Place.of(q, conf)))) style = 'band'; // 自由に置いた画面では、問題文の下に割り込ませない
        mainText.querySelectorAll('.rv-box, .rv-tame').forEach(e => e.remove());
        const box = document.createElement('div');
        const big = style === 'full' || style === 'letters' || style === 'count';
        box.className = `rv-box rv-${big ? 'full' : style}${still ? ' rv-still' : ''}`;
        this.setVars(box, this.colors(d));
        if (big) {
            box.style.background = d.mainBgColor || '#0a0a0a';
            let core;
            if (style === 'letters') {
                const chars = [...raw];
                const fs = size || (chars.length > 12 ? '7cqh' : chars.length > 7 ? '10cqh' : '14cqh');
                let n = 0;
                core = `<div class="rv-letters" style="font-size:${fs};">${chars.map(ch => ch.trim() ? `<span class="rv-ch" style="animation-delay:${(0.2 + (n++) * 0.32).toFixed(2)}s">${this.esc(ch)}</span>` : '<span class="rv-sp"></span>').join('')}</div>`;
            } else if (style === 'count') {
                core = `<div class="rv-ans rv-num" style="font-size:${size || '16cqh'};">${this.esc(num.pre)}<span class="rv-digits">${this.fmtNum(still ? num.n : 0, num)}</span>${this.esc(num.post)}</div>`;
            } else {
                const fs = size || (len > 20 ? '8cqh' : len > 10 ? '12cqh' : '18cqh');
                core = `<div class="rv-ans" style="font-size:${fs};">${ans}</div>`;
            }
            box.innerHTML = `<div class="rv-label">正解</div>${core}${extras}`;
            mainText.appendChild(box);
            if (style === 'count' && !still) this.countUp(box.querySelector('.rv-digits'), num);
        } else if (style === 'inline') {
            const fs = size || (len > 20 ? '5cqh' : '7cqh');
            box.innerHTML = `<span class="rv-mark">正解</span><span class="rv-ans" style="font-size:${fs};">${ans}</span>${extras}`;
            const qa = mainText.querySelector('.q-area');
            if (qa && qa.parentNode) qa.parentNode.insertBefore(box, qa.nextSibling); else mainText.appendChild(box);
        } else {
            const fs = size || (len > 20 ? '5.5cqh' : len > 10 ? '7.5cqh' : '9cqh');
            box.innerHTML = `<div class="rv-row"><span class="rv-mark">正解</span><span class="rv-ans" style="font-size:${fs};">${ans}</span></div>${extras ? `<div class="rv-sub">${extras}</div>` : ''}`;
            mainText.appendChild(box);
            this.makeRoom(mainText, box);
        }
        this.live(mainText, q, st, d, conf, box);
    },

    // 帯が下の一覧（連想のヒントなど）に重ならないよう、一覧の下に帯の高さ分をあける（style_viewer.css の --rv-room）
    //   前は25cqhと決め打ちで、正解者の行がある帯は高く、連想のヒント4の行が帯の下に隠れていた（2026-12-26 小さなモニターで確認）
    //   帯は下から出てくる動き（transform）の途中なので、見た目の位置ではなく高さ（offsetHeight）で測る
    makeRoom: function (mainText, band) {
        requestAnimationFrame(() => {
            const stage = document.getElementById('viewer-content');
            if (!band.isConnected || !stage || !stage.clientHeight || !band.offsetHeight) return;
            this.setRoom(mainText, band, stage);
            const V = window.App.Viewer;
            if (V && band.querySelector('.rv-note')) V.keepVisible(); // 解説が大きいまま一瞬見えないように
        });
    },
    setRoom: function (mainText, band, stage) {
        const unit = stage.clientHeight / 100; // 1cqh の px
        mainText.style.setProperty('--rv-room', `${Math.max(25, band.offsetHeight / unit + 6 + 2).toFixed(2)}cqh`);
    },

    // ---------------------------------------------------------
    // 択一・並べ替え: 選んだ人数を選択肢に・下に正解した人数などの帯
    // ---------------------------------------------------------
    choiceExtras: function (mainText, q, st, d, conf) {
        d = d || {};
        conf = conf || this.viewerConf();
        const still = this.stillKey(st);
        mainText.querySelectorAll('.rv-dist, .rv-strip').forEach(e => e.remove());
        if (this.kindOf(q.type) === 'choice' && this.on('rvDist', conf, d, q)) {
            const t = this.tally(q, st);
            mainText.querySelectorAll('.choice-item').forEach((el, i) => {
                if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
                const b = document.createElement('span');
                b.className = 'rv-dist' + (still ? ' rv-still' : '');
                b.dataset.i = i;
                this.paintDist(b, t);
                el.querySelector('.cs-count')?.remove(); // 選択肢の形（choice_skin.js）の人数と二重に出ていた
                el.appendChild(b);
            });
        }
        const extras = this.extrasHtml(q, st, d, conf);
        if (extras) {
            const strip = document.createElement('div');
            strip.className = 'rv-strip' + (still ? ' rv-still' : '');
            this.setVars(strip, this.colors(d));
            strip.innerHTML = extras;
            const col = this.kindOf(q.type) === 'sort' && !window.App.Place.shown(mainText) ? mainText.querySelector(':scope > div') : null;
            if (col) { strip.classList.add('rv-flow'); col.appendChild(strip); } else mainText.appendChild(strip);
            // 縦長の画面などで下の帯が選択肢に重なる時は、選択肢の下に並べる（「正解者」がDの行に重なった 2026-12-22 夜）
            if (mainText.classList.contains('sb-on')) window.App.StageBoxes.answer(mainText);
            // 解説がある時は、いつも選択肢の下に並べる（下に重ねると、長い解説が選択肢を隠した）
            else if (!col && strip.querySelector('.rv-note') && mainText.querySelector('.c-area')) {
                strip.classList.add('rv-flow');
                mainText.querySelector('.c-area').insertAdjacentElement('afterend', strip);
            } else if (!col) requestAnimationFrame(() => {
                const items = [...mainText.querySelectorAll('.choice-item')];
                if (!strip.isConnected || !items.length || mainText.classList.contains('q-side')) return; // 左右に置いた時は、下を空けてある
                const sr = strip.getBoundingClientRect();
                const hit = items.some(el => { const r = el.getBoundingClientRect(); return r.bottom > sr.top && r.top < sr.bottom && r.right > sr.left && r.left < sr.right; });
                const list = items[items.length - 1].parentElement;
                if (hit && list) { strip.classList.add('rv-flow'); list.insertAdjacentElement('afterend', strip); }
            });
        }
        this.live(mainText, q, st, d, conf, mainText.querySelector('.rv-strip'));
    },

    // いま出している「一緒に出すもの」の控え（box … 入れ物。まだ何も出していない時は null）
    live: function (mainText, q, st, d, conf, box) {
        window.App.Place.seat(mainText);
        this._live = { mainText, q, st, d, conf, box, parts: this.extrasParts(q, st, d, conf), nodes: box ? [...box.querySelectorAll('.rv-who, .rv-stats, .rv-note')] : [], at: mainText.firstElementChild };
    },

    // 解答者の答え・判定が届いたら、一緒に出すものを今の中身に合わせる
    //   一斉の判定は発表より少し遅れて届く。何が増えるか・減るかは extrasParts だけが決め、ここでは部品ごとに比べて違う物だけ替える
    //   （前は正解者の名前と人数だけを直していて、部分点の人が出ず、予想の倍率の数が正解の人数に変わっていた 2027-01-01 持ち主）
    updateLive: function () {
        const L = this._live;
        const V = window.App.Viewer;
        if (!L || !V || !V._st || !['reveal_correct', 'answer'].includes(V._st.step) || String(V._st.qIndex) !== String(L.st.qIndex)) return;
        if (!(L.box || L.at || L.mainText).isConnected) return; // もう別の画面を描いた
        const t = this.tally(L.q, L.st);
        L.mainText.querySelectorAll('.rv-dist').forEach(el => this.paintDist(el, t));
        const parts = this.extrasParts(L.q, L.st, L.d, L.conf);
        if (parts.join('') === L.parts.join('')) return;
        const band = L.box && L.box.classList.contains('rv-band');
        if ((!L.box || !L.nodes.length || !parts.length) && !(L.box && L.box.matches('.rv-box, .th-wall-band'))) {
            // 選択肢・並べ替えの帯が、まだ無い／空になった: 帯ごと描き直す（同じ発表なので動きは付かない）
            this.choiceExtras(L.mainText, L.q, L.st, L.d, L.conf);
            if (L.q.sides && window.App.Flow) window.App.Flow.fitReveal(L.mainText);
        } else {
            let home = L.nodes.length ? L.nodes[0].parentElement : L.box;
            if (band && home === L.box) { home = document.createElement('div'); home.className = 'rv-sub'; L.box.appendChild(home); }
            const old = L.nodes.map((el, i) => ({ el, html: L.parts[i] }));
            const nodes = parts.map(html => {
                const k = old.findIndex(o => o.html === html);
                if (k >= 0) return old.splice(k, 1)[0].el;
                const w = document.createElement('div');
                w.innerHTML = html;
                return w.firstElementChild;
            });
            old.forEach(o => o.el.remove());
            nodes.forEach((el, i) => { const after = i ? nodes[i - 1].nextSibling : (L.nodes.find(n => n.isConnected) || null); if (el !== after) home.insertBefore(el, after); });
            if (band && !nodes.length) home.remove();
            L.parts = parts; L.nodes = nodes;
            if (band) this.makeRoom(L.mainText, L.box);
        }
        window.App.Place.seat(L.mainText);
        V.keepVisibleSoon(); // 名前が増えた分、下の一覧や解説を合わせ直す
    },

    // 並べ替え: 1つずつ並べる時の間隔（秒）
    sortDelay: function (q, conf) {
        return this.get('revealSort', conf || this.viewerConf(), (q && q.design) || {}, q) === 'one' ? 0.9 : 0.07;
    },

    // ---------------------------------------------------------
    // 画像の答え合わせ — 出題中はぼかす／拡大、正解でくっきり全体に
    // ---------------------------------------------------------
    afterLayout: function (mainText, q, st) {
        const mode = q && q.imgReveal;
        if (!mode || !st || !mainText) return;
        const asking = ['reveal_q', 'answering', 'question', 'closed', 'judging'].includes(st.step);
        const answer = ['reveal_correct', 'answer'].includes(st.step);
        if (!asking && !answer) return;
        const cls = mode === 'zoom' ? 'rv-img-zoom' : 'rv-img-blur';
        mainText.querySelectorAll('img.q-photo').forEach(img => {
            let wrap = img.parentElement;
            if (!wrap.classList.contains('rv-imgwrap')) {
                wrap = document.createElement('span');
                wrap.className = 'rv-imgwrap';
                img.parentNode.insertBefore(wrap, img);
                wrap.appendChild(img);
            }
            if (asking) { img.classList.add(cls); this._imgShown = null; return; }
            if (this._imgShown === st.qIndex) return; // 発表済み — くっきりのまま
            this._imgShown = st.qIndex;
            img.classList.add(cls);
            void img.offsetWidth;
            setTimeout(() => img.classList.remove(cls), 60);
        });
    },

    // ---------------------------------------------------------
    // 判定の合図 — 〇✕を大きく（司会者が判定した瞬間）
    // ---------------------------------------------------------
    judgeFlash: function (stage, st) {
        const cue = st && st.judgeCue;
        const conf = this.viewerConf();
        const mode = this.get('judgeCue', conf, {}, null);
        // 合図はどの判定でも届く（音のため）。大きな〇✕は、判定演出を選べる解答権だけ。パネルの盤は、盤の上で結果が分かるので重ねない
        if (!cue || !stage || mode === 'sound' || !this.hasJudge(conf) || cue.at === this._cueAt) return;
        this._cueAt = cue.at;
        if (st.step === 'panelboard') return; // 見終わった印は付ける（付けずに返すと、最後のマスの〇が最終結果の上に出た 2027-01-01）
        const off = (window.App.Viewer && window.App.Viewer._serverOffset) || 0;
        if (Date.now() + off - cue.at > 15000) return; // 開き直した時に古い判定を出さない
        stage.querySelectorAll('.rv-judge').forEach(e => e.remove());
        const el = document.createElement('div');
        el.className = `rv-judge ${cue.ok ? 'ok' : 'ng'}`;
        // 不正解の動き（デザインの「演出」）
        const V0 = window.App.Viewer;
        const qd = (V0 && V0.questions && V0.questions[st.qIndex] && V0.questions[st.qIndex].design) || {};
        if (!cue.ok && window.App.ChoiceSkin) el.classList.add('fx-ng-' + window.App.ChoiceSkin.fxOf(qd, 'fxWrong'));
        const nm = mode === 'big_name' ? cue.name || '' : '';
        const V = window.App.Viewer;
        const pc = cue.name && V && V.playerColor ? V.playerColor(null, cue.name) : null;
        if (pc) el.style.setProperty('--pc', pc);
        // 名前は印の下に離して置く（〇✕と重ならないように）
        el.innerHTML = `<div class="rv-judge-mark"></div>${nm ? `<div class="rv-judge-name">${this.esc(nm)}</div>` : ''}`;
        // 0.5秒ためてから出す（判定の間）
        const t = setTimeout(() => { stage.appendChild(el); setTimeout(() => el.remove(), 1600); }, 500);
        this._cueTimer = t;
    },

    // ---------------------------------------------------------
    // ルールの「発表」タブ
    // ---------------------------------------------------------
    flagRow: function (key, label, conf) {
        const on = this.get(key, conf, window.App.Data.currentDesign || {}, null) !== 'off';
        return `<label class="rv-flag"><input type="checkbox" data-rv-flag="${key}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    },
    // 正解発表の設定が1つでもあるか。無い形式（カウントアップ）は、見出しごと出さない
    hasDesign: function () { const b = document.createElement('div'); this.renderDesign(b, window.App.Data.currentConfig || {}); return !!b.querySelector('[data-rp], [data-rv-flag]'); },
    // デザイン › 解答者の画面 — 正解発表の時だけの物ではないので、どの形式でも独立した見出し（2027-01-02 持ち主「ほかも全部はい」）
    renderPlayer: function (box, conf, onSoft) {
        if (!box || !conf) return;
        box.innerHTML = window.App.RulePanel.tiles('rv-playerScoreView', this.SCORE_VIEWS.map(o => ({ value: o.v, label: o.t })), this.scoreView(conf)); // 名前は見出しにあるので、行には書かない
        window.App.RulePanel.toRows(box);
        this.wireTiles(box, conf, onSoft, () => this.renderPlayer(box, conf, onSoft));
    },
    // 札を押したら、値をセットの設定に入れて描き直す
    wireTiles: function (box, conf, onSoft, redraw) {
        const C = window.App.Creator;
        box.querySelectorAll('.rp-tile[data-rp^="rv-"]').forEach(btn => {
            btn.onclick = () => { conf[btn.dataset.rp.slice(3)] = btn.dataset.val; redraw(); if (onSoft) onSoft(); if (C && C.renderPreviewSlideTabs) C.renderPreviewSlideTabs(); };
        });
    },
    // デザイン › 正解表示 — 判定演出と正解表示（値はセットのルールと同じ所 currentConfig に持つ）
    renderDesign: function (box, conf, onSoft) {
        if (!box || !conf) return;
        const R = window.App.RulePanel;
        const C = window.App.Creator;
        const kind = this.kindOf(C && C.currentType);
        const d = window.App.Data.currentDesign || {};
        const K = window.App.DesignKeys, here = K.here(d), on = (k) => K.on(k, here); // 動かしても変わらない設定は出さない
        const g = (k) => this.get(k, conf, d, null);
        // ルールのタブと同じ形（名前を左・操作を右の1行 — RulePanel.toRows）。札の2行目・説明の文・見出しの横の説明は出さない（2026-12-29 持ち主）
        const tiles = (key, items) => R.tiles('rv-' + key, items.map(o => ({ value: o.v, label: o.t })), g(key));
        let b = '';
        if (on('judgeCue')) b += R.head('判定') + tiles('judgeCue', [{ v: 'sound', t: '効果音のみ' }, { v: 'big', t: '〇✕を大きく' }, { v: 'big_name', t: '〇✕＋名前' }]);
        if (on('winnerShow')) b += R.head('正解者の発表') + R.tiles('rv-winnerShow', [
            { value: 'with', label: '正解と同時' },
            { value: 'scores', label: '得点の画面も' },
            { value: 'off', label: 'なし' },
        ], this.winnerShow(conf, d));
        if (on('revealStyle')) b += R.head('表示方法') + tiles('revealStyle', this.STYLES);
        if (on('revealSort')) b += R.head('並べ方') + tiles('revealSort', [{ v: 'all', t: 'まとめて' }, { v: 'one', t: '1つずつ' }]);
        if (on('revealPause')) b += R.head('表示タイミング') + tiles('revealPause', [{ v: 'now', t: 'すぐ出す' }, { v: 'tame', t: 'ためる' }]);
        if (on('rvCount') || on('rvDist')) {
            b += R.head('併せて表示');
            if (on('rvCount')) b += this.flagRow('rvCount', '正解者数', conf);
            if (on('rvDist')) b += this.flagRow('rvDist', '選択人数', conf);
        }
        const nq = this.creatorQ();
        const note = this.noteMode(nq, conf, d);
        if (['text', 'choice', 'sort', 'multi'].includes(kind)) {
            b += R.head('解説') + R.tiles('rv-rvNote', [...(this.noteWith(nq, conf) ? [{ value: 'on', label: '一緒に' }] : []), { value: 'next', label: '次の画面' }, { value: 'off', label: 'なし' }], note === 'with' ? 'on' : note).replace('rp-tiles', 'rp-tiles rp-sum');
            // 「特大」は前に選んだセットだけに残す（開いただけで大きさが変わらないように。新しくは選べない 2026-12-31 持ち主）
            if (this.noteWith(nq, conf)) b += R.head('解説の大きさ') + tiles('rvNoteSize', [{ v: 'm', t: '中' }, { v: 'l', t: '大' }, ...(g('rvNoteSize') === 'xl' ? [{ v: 'xl', t: '特大' }] : [])]);
        }
        box.innerHTML = b;
        if (R.toRows) R.toRows(box);
        // 大きさは一緒に出す時だけ。場所は空けたまま（選び直しても下の並びがずれない）
        const sz = box.querySelector('[data-rp="rv-rvNoteSize"]')?.closest('.rp-row');
        if (sz) sz.style.visibility = note === 'with' ? '' : 'hidden';
        this.wireTiles(box, conf, onSoft, () => this.renderDesign(box, conf, onSoft));
        box.querySelectorAll('input[data-rv-flag]').forEach(chk => {
            chk.onchange = () => { conf[chk.dataset.rvFlag] = chk.checked ? 'on' : 'off'; if (onSoft) onSoft(); };
        });
    },

    // 作る画面で今書いている問題
    creatorQ: function () {
        const C = window.App.Creator, M = window.App.CreatorMobile, type = (C && C.currentType) || '';
        try { if (M.writing()) return window.App.MonitorStage.drawn(); } catch (e) { /* 書く欄がまだない */ }
        const q = (window.App.Data.createdQuestions || []).find(x => x && this.kindOf(x.type) === this.kindOf(type));
        return q ? { ...q, design: window.App.Data.currentDesign || {} } : { type };
    },

    // セットの設定の一覧に出す行（判定の合図・正解の出し方・結果と得点）
    summaryRows: function (conf) {
        const C = window.App.Creator;
        const kind = this.kindOf(C && C.currentType);
        const d = window.App.Data.currentDesign || {};
        const g = (k) => this.get(k, conf, d, null);
        const rows = [], K = window.App.DesignKeys; // デザインの「正解発表」に出ている設定だけ
        if (K.on('judgeCue')) {
            const cue = { sound: '効果音のみ', big: '〇✕を大きく', big_name: '〇✕＋名前' }[g('judgeCue')] || '効果音のみ';
            rows.push({ key: 'judge', label: '判定演出', value: cue });
        }
        let how = kind === 'text' ? (this.STYLES.find(o => o.v === g('revealStyle')) || this.STYLES[0]).t
            : kind === 'choice' ? '正解が光る' : kind === 'sort' ? (g('revealSort') === 'one' ? '1つずつ' : 'まとめて')
            : kind === 'multi' ? '1つずつ開く' : '盤面のまま';
        if (['text', 'choice', 'sort'].includes(kind)) {
            if (g('revealPause') === 'tame') how += '・ためる';
            const w = [];
            if (g('rvCount') !== 'off') w.push('人数');
            if (kind === 'choice' && !window.App.Creator.twoOn() && g('rvDist') !== 'off') w.push('選んだ人数');
            if (w.length) how += '・' + w.join('と');
        }
        if (this.hasDesign()) rows.push({ key: 'reveal', label: '正解発表', value: how });
        if (K.on('winnerShow')) rows.push({ key: 'winners', label: '正解者の発表', value: { with: '正解と同時', scores: '得点の画面も', off: 'なし' }[this.winnerShow(conf, d)] });
        return rows;
    },
    // 以前の版（見た目の設定）の要約
    summary: function (d) {
        const s = this.STYLES.find(o => o.v === ((d && d.revealStyle) || 'band')) || this.STYLES[0];
        return s.t + ((d && d.revealWinners === 'off') ? '' : '・正解者の名前');
    },

    // ---------------------------------------------------------
    // 問題を書く画面: 「この問題の正解表示」
    // ---------------------------------------------------------
    Q_KEYS: ['revealStyle', 'imgReveal', 'publicRate', 'commentary'],
    pickQ: function (q) {
        const o = {};
        if (q && q.themeId) o.themeId = q.themeId; // この問題だけのテーマ
        this.Q_KEYS.forEach(k => { if (q && q[k] !== undefined && q[k] !== null && q[k] !== '') o[k] = q[k]; });
        return o;
    },
    // 保存する値（空は null で消す）
    qFields: function (s) {
        const o = {};
        this.Q_KEYS.forEach(k => { const v = s && s[k]; o[k] = (v === undefined || v === null || v === '') ? null : v; });
        return o;
    },
    mountQuestionBox: function () {
        const C = window.App.Creator;
        const Th = window.App.Themes;
        if (!C) return;
        document.querySelectorAll('.rv-qbox').forEach(e => e.remove());
        const kind = this.kindOf(C.currentType);
        const M = window.App.CreatorMobile;
        // スマホは正解の欄の下（#creator-outside-opts）、PCは「この問題」のタブ
        const host = (M && M.isMobile && M.isMobile()) ? (document.getElementById('creator-outside-opts') || document.getElementById('creator-form-container')) : document.getElementById('creator-options-extra');
        if (!host) return;
        C.qReveal = C.qReveal || {};
        const s = C.qReveal;
        const conf = window.App.Data.currentConfig || {};
        const d = window.App.Data.currentDesign || {};
        const opts = (list, cur) => list.map(o => `<option value="${o.v}" ${String(cur || '') === o.v ? 'selected' : ''}>${o.t}</option>`).join('');
        const boxes = [];
        // この問題のデザイン — テーマ（どの形式でも）・正解の表示方法（答えが文字の形式）
        const setStyle = (this.STYLES.find(o => o.v === this.get('revealStyle', conf, d, null)) || this.STYLES[0]).t;
        const lookSet = () => !!(s.themeId || s.revealStyle);
        const lookSum = () => [s.themeId && Th && Th.get(s.themeId) ? Th.get(s.themeId).name : '', s.revealStyle ? ((this.STYLES.find(o => o.v === s.revealStyle) || {}).t || '数字のカウント') : ''].filter(Boolean).join('・') || 'セットと同じ';
        const look = document.createElement('details');
        look.className = 'rv-qbox rv-lookbox';
        look.open = lookSet() || !!this._lookOpen;
        look.innerHTML = `<summary><span>この問題のデザイン</span><small>${this.esc(lookSum())}</small></summary>
            <div class="rv-qgrid">
                ${Th && Th.list ? `<label><span>テーマ</span><select data-rvq="themeId">${opts([{ v: '', t: 'セットと同じ' }, ...Th.list.map(t => ({ v: t.id, t: t.name }))], s.themeId)}</select></label>` : ''}
                ${kind === 'text' ? `<label><span>正解の表示方法</span><select data-rvq="revealStyle">${opts([{ v: '', t: `セットと同じ（${setStyle}）` }, ...this.STYLES.map(o => ({ v: o.v, t: o.t })), { v: 'count', t: '数字のカウント（答えが数字の時）' }], s.revealStyle)}</select></label>` : ''}
            </div>`;
        look.addEventListener('toggle', () => { this._lookOpen = look.open; });
        if (lookSet()) boxes.push([look, lookSum]); // 前に設定した問題だけ（セットと同じに戻せるように）
        // 解説 — 正解表示の時に添える（答えが文字・択一・並べ替え・多答。多答は全部の答えを開いたあと）
        if (['text', 'choice', 'sort', 'multi'].includes(kind)) {
            // 閉じたままでも中身が分かるように、入れた解説の頭を出す（「解説」の見出しは1回だけ）
            const noteSum = () => (s.commentary ? (String(s.commentary).length > 14 ? String(s.commentary).slice(0, 14) + '…' : String(s.commentary)) : '＋ 解説を追加');
            const note = document.createElement('details');
            note.className = 'rv-qbox rv-notebox';
            note.open = !!s.commentary || !!this._noteOpen;
            note.innerHTML = `<summary>${s.commentary ? '<span>解説</span>' : ''}<small>${this.esc(noteSum())}</small></summary>
                <div class="rv-qgrid">
                    <label><textarea rows="2" data-rvq="commentary" placeholder="">${this.esc(s.commentary || '')}</textarea></label>
                </div>`;
            note.addEventListener('toggle', () => { this._noteOpen = note.open; });
            boxes.push([note, noteSum]);
        }
        boxes.forEach(([el]) => host.appendChild(el));
        // あとから足される設定（シャッフルなど）より下に置く
        setTimeout(() => { boxes.forEach(([el]) => { if (el.isConnected) host.appendChild(el); }); }, 0);
        boxes.forEach(([el, sum]) => {
            el.querySelectorAll('[data-rvq]').forEach(inp => {
                const k = inp.dataset.rvq;
                const read = () => {
                    let v = inp.value;
                    if (k === 'publicRate' && v !== '') v = Math.max(0, Math.min(100, Math.round(Number(v) || 0)));
                    if (v === '' || v === null) delete s[k]; else s[k] = v;
                    const sm = el.querySelector('summary small');
                    if (sm) sm.textContent = sum();
                    if (k === 'themeId') { const Mo = window.App.CreatorMobile; if (Mo && Mo.renderSheetStage) try { Mo.renderSheetStage(); } catch (e) { /* 次の描き直しで */ } }
                };
                inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', read);
            });
        });
    },

    // 問題の画面を描く関数に、あとから付け足す（作成画面・モニター）
    hook: function () {
        const C = window.App.Creator;
        if (C && C.renderForm && !C.renderForm._rv) {
            const orig = C.renderForm;
            C.renderForm = function () { const r = orig.apply(this, arguments); try { App.Reveal.mountQuestionBox(); } catch (e) { console.warn(e); } return r; };
            C.renderForm._rv = true;
        }
        const V = window.App.Viewer;
        if (V && V.renderQuestionLayout && !V.renderQuestionLayout._rv) {
            const orig = V.renderQuestionLayout;
            V.renderQuestionLayout = function (vc, mainText, q, st) { const r = orig.apply(this, arguments); try { App.Reveal.afterLayout(mainText, q, st || this._st); } catch (e) { console.warn(e); } return r; };
            V.renderQuestionLayout._rv = true;
        }
    },
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.Reveal.hook()); else setTimeout(() => App.Reveal.hook(), 0);
