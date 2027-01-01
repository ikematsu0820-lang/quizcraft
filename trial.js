/* =========================================================
 * trial.js — お試し（プレビューの「お試し」）
 *
 * 今書いている1問を、その場で遊んで操作感を確かめる。端末1台で完結し、
 * 部屋は作らず、何も保存せず、通信もしない。
 *   上: モニター（本番と同じ描画）
 *   中: 解答者の画面（自分が「あなた」として参加し、押す・選ぶ・書く）
 *   下: 司会者バー（進行ボタン・〇✕・確認）— 見えない所で動く司会者の画面を写す
 * 司会者・モニター・解答者は、本番と同じ画面（index.html）を iframe で開き、
 * 通信の代わりに端末の中だけのデータベース（local_db.js）でつなぐ（?local=1）。
 * 仮の参加者（Aさん・Bさん）が、少し遅れて押したり答えたりする（切り替えで外せる）。
 * セット全体の通しや、複数の端末での確認は「テストプレイ」で。
 * =======================================================*/
window.App = window.App || {};

App.Trial = {
    BOTS: [{ id: 'botA', name: 'A（仮）' }, { id: 'botB', name: 'B（仮）' }],
    bots: true,

    esc: function (v) { return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },

    // only を渡すと、その問題だけ（プレビューで見ている問題 — monitor_stage.js）
    open: function (only) {
        const M = window.App.CreatorMobile;
        if (!M || !window.LocalDb) return;
        if (this.ov) return; // 続けて押しても、お試しは1つだけ（前は2つ目が重なって始まった）
        // 陣取りパネルは盤面ごとで1問 — セットの盤面全体で遊ぶ
        if (window.App.Territory && window.App.Territory.isOn(window.App.Data.currentConfig)) { this.openBoard(); return; }
        this._only = only || null;
        this._again = null;
        let q = window.App.PanelBoard.asSaved(only || M.previewQuestion()); // パネルは、書いていないマスを出さない本番の盤で
        // パネルの上の欄はタイトル（なくても遊べる）— 空欄なら仮の名前で試す（前は「問題文を入れてから」と出て、どこか分からなかった）
        if (q && (q.panel || q.panelStyle === 'board') && !q.q) q = Object.assign({}, q, { q: 'パネル' });
        if (!q || !q.q) { window.App.Dialog.alert('問題文を入れてから試せます。'); return; }
        const QC = window.App.QuizCheck;
        if (QC) {
            const bad = QC.incompleteIn([q]);
            if (bad.length) { window.App.Dialog.alert(`この問題はまだ完成していません。\n${QC.describe(bad)}`, { title: '再生' }); return; }
        }
        q = JSON.parse(JSON.stringify(q)); // undefined を落とす
        const conf = JSON.parse(JSON.stringify(window.App.Data.currentConfig || {}));
        this.begin(conf, [q]);
    },
    // フリー: 見ている画面から最後まで（deck_edit.js の「再生」）
    openDeck: function (from) {
        if (this.ov || !window.LocalDb) return;
        const qs = (window.App.Data.createdQuestions || []).slice(from), QC = window.App.QuizCheck, bad = QC.incompleteIn(qs);
        if (bad.length) { window.App.Dialog.alert(bad.map(x => `画面${x.no + from}: ${x.missing.join('・')}`).join('\n'), { title: '未完成の画面' }); return; }
        this._again = () => this.openDeck(from);
        this.begin(JSON.parse(JSON.stringify(window.App.Data.currentConfig)), JSON.parse(JSON.stringify(qs.map(q => window.App.CreatorMobile.dress(q, null)))));
    },
    // 盤面全体（陣取り）— 書いた問題と、書いている途中のマスも入れる
    openBoard: function () {
        const T = window.App.Territory, C = window.App.Creator, M = window.App.CreatorMobile;
        T.assignCells();
        const qs = JSON.parse(JSON.stringify(window.App.Data.createdQuestions || []));
        const cur = T.editingCell();
        const qt = (document.getElementById('question-text')?.value || '').trim();
        if (qt && cur !== null && cur !== undefined && cur >= 0) {
            const pq = JSON.parse(JSON.stringify(M.previewQuestion()));
            pq.tpCell = cur;
            const at = (C && C.editingIndex !== null && C.editingIndex !== undefined) ? C.editingIndex : qs.findIndex(x => x.tpCell === cur);
            if (at >= 0 && qs[at]) qs[at] = Object.assign({}, qs[at], pq); else qs.push(pq);
        }
        const usable = qs.filter(x => x && String(x.q || '').trim() && x.tpCell !== null && x.tpCell !== undefined);
        if (!usable.length) { window.App.Dialog.alert('盤面のマスに、表の字と答えを入れてから試せます。', { title: '再生' }); return; }
        const conf = JSON.parse(JSON.stringify(window.App.Data.currentConfig || {}));
        this.begin(conf, usable);
    },
    begin: function (conf, questions) {
        if (conf.tieBreak === 'sudden') conf.tieBreak = 'none'; // 1問だけの再生では、サドンデスに入らない
        this.id = `TEST-T${Math.floor(Math.random() * 9000) + 1000}`;
        this.q = questions[0];
        this.conf = conf;
        this.board = !!(window.App.Territory && window.App.Territory.isOn(conf));
        this.store = window.LocalDb.createStore();
        window.__trialStore = this.store;
        this.db = window.LocalDb.client(this.store);
        this.db.ref(`test_sets/${this.id}`).set({ title: '再生', config: conf, questions });
        this.render();
        this.start();
    },

    render: function () {
        const ov = document.createElement('div');
        ov.id = 'trial-ov';
        ov.innerHTML = `
            <div class="tr-head">
                <div class="tr-title"><b>再生</b></div>
                <label class="tr-bots"><input type="checkbox" ${this.bots ? 'checked' : ''}><span>仮の参加者</span></label>
                <button type="button" class="tr-close">閉じる</button>
            </div>
            <div class="tr-body">
                <div class="tr-mon"><div class="tr-mon-box"><iframe title="モニター" class="tr-f-mon"></iframe></div></div>
                <div class="tr-pl"><div class="tr-label">あなた（解答者）</div><iframe title="解答者" class="tr-f-pl"></iframe></div>
            </div>
            <div class="tr-bar"><div class="tr-hint">準備しています</div><div class="tr-btns"></div></div>
            <iframe title="司会者" class="tr-f-host" tabindex="-1" aria-hidden="true"></iframe>`;
        window.App.Sheet.show(ov, () => this.close(), { full: true });
        document.body.classList.add('cm-noscroll');
        ov.querySelector('.tr-close').onclick = () => this.close();
        ov.querySelector('.tr-bots input').onchange = (e) => this.setBots(e.target.checked);
        this.ov = ov;
    },

    url: function (params) {
        return `${location.pathname}?local=1&${params}`;
    },

    start: function () {
        const ov = this.ov;
        // モニターは会場と同じ大きさ（1280×720）で描いてから縮める（前は小さな窓のまま描き、文字の折り返しと大きさがプレビューとずれた）
        const box = ov.querySelector('.tr-mon-box'), mon = ov.querySelector('.tr-f-mon');
        const fit = () => { if (box.clientWidth) mon.style.transform = `scale(${box.clientWidth / 1280})`; };
        new ResizeObserver(fit).observe(box); fit();
        ov.querySelector('.tr-f-host').src = this.url(`testHost=${this.id}&tp=0&sid=${encodeURIComponent((window.App.State && window.App.State.currentShowId) || 'TRIAL')}`);
        // 司会者が部屋を作ったら、モニターと解答者を開く
        const wait = () => {
            if (!this.ov) return;
            const st = this.store.root.rooms && this.store.root.rooms[this.id] && this.store.root.rooms[this.id].status;
            if (!st) { this._wait = setTimeout(wait, 150); return; }
            ov.querySelector('.tr-f-mon').src = this.url(`vcode=${this.id}`);
            ov.querySelector('.tr-f-pl').src = this.url(`room=${this.id}&autoName=${encodeURIComponent('あなた')}`);
            if (this.bots) this.addBots();
            this.watchBots();
        };
        wait();
        this._tick = setInterval(() => this.mirror(), 250);
    },

    close: function () {
        clearInterval(this._tick);
        clearTimeout(this._wait);
        (this._botTimers || []).forEach(t => clearTimeout(t));
        this._botTimers = [];
        if (this._stRef) this._stRef.off();
        if (this._plRef) { this._plRef.off(); this._plRef = null; }
        this._hbTick = null;
        window.App.Sheet.hide(this.ov);
        this.ov = null;
        if (this.store) { this.store.listeners.length = 0; this.store = null; }
        try { delete window.__trialStore; } catch (e) { window.__trialStore = null; }
        const M = window.App.CreatorMobile;
        if (!(M && M._sheet)) document.body.classList.remove('cm-noscroll');
    },

    // ---------------------------------------------------------
    // 司会者バー — 見えない所の司会者の画面から、今押せるものを写す
    // ---------------------------------------------------------
    mirror: function () {
        if (!this.ov) return;
        let hd;
        try { hd = this.ov.querySelector('.tr-f-host').contentDocument; } catch (e) { return; }
        if (!hd || !hd.body) return;
        const vis = (el) => el && !el.classList.contains('hidden') && el.offsetParent !== null;
        let mode = '', hint = '', btns = [];
        const dlg = hd.querySelector('.qd-ov:not(.sh-out)');
        const judge = hd.getElementById('hc-judge');
        const main = hd.getElementById('console-btn-phase-main');
        const tph = hd.getElementById('tp-host');
        if (tph && !dlg) {
            // 陣取りの盤面 — 司会者の盤面の見出しと操作を写す（マスは解答者・仮の参加者が選ぶ）
            mode = 'tp';
            hint = [tph.querySelector('.tp-title')?.textContent, tph.querySelector('.tp-hint')?.textContent].filter(Boolean).join(' — ');
            btns = [...tph.querySelectorAll('.tp-acts [data-act]')].map((b, i) => ({ t: b.textContent.trim(), cls: b.classList.contains('tp-ok') ? 'okj' : b.classList.contains('tp-ng') ? 'ngj' : b.classList.contains('tp-main') ? 'ok' : 'sub', el: b, k: 't' + i }));
            // 途中で終えるボタンは、いつもの進行のボタンと同じ場所に来ないよう、ほかの操作がある時だけ後ろに置く
            const fin = tph.querySelector('.tp-sub [data-act="finish-early"]');
            if (fin && btns.length && !btns.some(x => /結果発表/.test(x.t))) btns.push({ t: '途中で終える', cls: 'sub', el: fin, k: 'fin' });
        } else if (dlg && /すべて終了/.test(dlg.textContent || '')) {
            // 1問で終わり — セットの終わりの案内の代わりに「もう一度」「問題に戻る」
            mode = 'end';
            hint = '再生の終わり';
            btns = [
                { t: 'もう一度', cls: 'sub', run: () => { const only = this._only, again = this._again; this.close(); if (again) again(); else this.open(only); }, k: 'again' },
                { t: this._again ? '作る画面に戻る' : '問題に戻る', cls: 'ok', run: () => this.close(), k: 'back' },
            ];
        } else if (dlg) {
            mode = 'dlg';
            hint = [dlg.querySelector('.qd-title')?.textContent, dlg.querySelector('.qd-msg')?.textContent].filter(Boolean).join(' — ');
            btns = [...dlg.querySelectorAll('.qd-btn')].map((b, i) => ({ t: b.textContent.trim(), cls: b.classList.contains('qd-ok') ? 'ok' : 'sub', el: b, k: 'd' + i }));
        } else if (vis(judge)) {
            mode = 'judge';
            const who = (judge.querySelector('.hc-judge-who b')?.textContent || judge.querySelector('.hc-judge-who')?.textContent || '').trim();
            hint = `${who} さんの解答を判定`;
            btns = [
                { t: '〇 正解', cls: 'okj', el: judge.querySelector('.hc-judge-ok'), k: 'ok' },
                { t: '✕ 不正解', cls: 'ngj', el: judge.querySelector('.hc-judge-ng'), k: 'ng' },
            ];
            // 多答: 本番は司会者の机の答えの一覧を押して開く。お試しは見えないので、まだ開いていない答えを札で並べる
            //   （前は〇だけで、答えが開かず・点だけ入り続け・全部出ても終わらなかった 2026-12-19 持ち主の通し試し）
            try {
                const W = this.ov.querySelector('.tr-f-host').contentWindow;
                const S = W && W.App && W.App.Studio;
                const qq = S && (W.App.Data.studioQuestions || [])[W.App.State.currentQIndex];
                if (S && qq && /^(multi|ranking)/.test(qq.type || '') && !S._pb) {
                    const list = Array.isArray(qq.correct) ? qq.correct : [qq.correct];
                    const opened = S.revealedMultiIndices || {};
                    const rank = /^ranking/.test(qq.type);
                    // 画像だけの答え（文字なし）は番号で
                    const items = list.map((a, i) => ({ a, i })).filter(x => !opened[x.i] && x.a !== undefined && x.a !== null)
                        .map(x => ({ t: `〇 ${rank ? `${x.i + 1}位 ` : ''}${String(x.a).trim() || (rank ? '' : `${x.i + 1}番`)}`.trim(), cls: 'okj', run: () => S.toggleMultiAnswer(x.i), k: 'ma' + x.i }));
                    btns = [...items,
                        { t: '✕ 不正解', cls: 'ngj', el: judge.querySelector('.hc-judge-ng'), k: 'ng' }];
                    // 途中で打ち切る「正解を表示」も（本番は判定の下に出ている。前はお試しで押せず、全部当たるまで終われなかった）
                    if (main && main.offsetParent !== null && /正解を表示/.test(main.textContent || '')) btns.push({ t: '正解を表示', cls: 'sub', el: main, k: 'main' });
                }
                // パネル: 正解者なしで正解だけ開ける（本番は判定の下に出ている）
                if (S && S._pb && !S._pb.say && vis(main) && S.pbCanOpen()) btns.push({ t: main.textContent.trim(), cls: 'sub', el: main, k: 'main' });
                // 答えで開くパネル: まだ開いていないマスの答えを札で
                if (S && S._pb && S._pb.say) {
                    btns = [...S._pb.panels.map((p, i) => ({ p, i })).filter(x => !x.p.blank && x.p.answer && !(S._pb.status[x.i] || {}).r)
                        .map(x => ({ t: `〇 ${x.p.answer}`, cls: 'okj', run: () => S.pbSelect(x.i), k: 'ps' + x.i })),
                        { t: '✕ 不正解', cls: 'ngj', el: judge.querySelector('.hc-judge-ng'), k: 'ng' }];
                    if (main && main.offsetParent !== null) btns.push({ t: main.innerText.replace(/\s+/g, ' ').trim(), cls: 'sub', el: main, k: 'main' });
                }
            } catch (e) { /* noop */ }
        } else if (main && main.offsetParent !== null) {
            mode = 'main';
            // 順番の遊び方: 本番では司会者が順番を決めるが、お試しは参加した順で始める
            const pre = () => {
                const W = this.ov.querySelector('.tr-f-host').contentWindow;
                const S = W && W.App && W.App.Studio;
                const setup = hd.getElementById('turn-order-setup');
                if (S && setup && !S.isTurnOrderConfirmed) {
                    const ok = [...setup.querySelectorAll('button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled);
                    if (ok) ok.click(); else { S.turnOrder = Object.keys(W.App.Data.players || {}); S.isTurnOrderConfirmed = true; }
                    return true; // 確定してから進行ボタンを押す
                }
                return false;
            };
            // 司会者の画面がセットを読み込むまでは押せない（素早く押すと「最初にセットか番組を読み込んで」と出ていた 2026-12-19）
            let loaded = true;
            try { loaded = !!((this.ov.querySelector('.tr-f-host').contentWindow.App.Data.studioQuestions || []).length); } catch (e) { loaded = false; }
            btns = [{ t: main.innerText.replace(/\s+/g, ' ').trim(), cls: 'ok', el: main, k: 'main', off: !loaded || (main.disabled && !hd.getElementById('turn-order-setup')), pre }];
            // 一斉の手書き・口頭: 本番は司会者の机で答えた人ごとに〇✕。お試しは見えないので、判定できる時はここに写す
            //   （前は出ず、解答を表示 → そのまま正解表示で点が0だった 2026-12-19 持ち主の通し試し R4）
            let dj = [...hd.querySelectorAll('button[data-desk-judge]')];
            // 机で名前を選ぶまで〇✕は押せない — まだ判定していない人（光っている名前）を先に選ぶ
            //   机の小さな〇✕は画面に出さない（下の大きな〇✕で押す 2026-12-22）ので、見えるかではなく押せるか（cursor）で見る
            //   自動で判定する形式（択一・並べ替えなど hc-auto-judge）と、キーボードの一覧（机を隠す）の時は出さない
            const jp = hd.getElementById('console-judge-panel');
            const deskOn = () => dj.length === 2 && hd.getElementById('console-answer-desk')?.offsetParent !== null
                && !!jp && !jp.classList.contains('hc-auto-judge') && jp.style.display !== 'none';
            if (deskOn() && dj[0].style.cursor !== 'pointer') {
                const glow = hd.querySelector('#console-player-horizontal-list .desk-row.is-open');
                if (glow) { glow.click(); dj = [...hd.querySelectorAll('button[data-desk-judge]')]; }
            }
            if (deskOn() && dj[0].style.cursor === 'pointer') {
                try {
                    const W = this.ov.querySelector('.tr-f-host').contentWindow;
                    const sid = W.App.Studio._deskSelected;
                    const nm = (((W.App.Data.players || {})[sid]) || {}).name;
                    if (nm) hint = `${nm} さんの解答を判定`;
                } catch (e) { /* noop */ }
                btns.unshift({ t: '〇 正解', cls: 'okj', el: dj[0], k: 'dok' }, { t: '✕ 不正解', cls: 'ngj', el: dj[1], k: 'dng' });
            }
        }
        // 指名の遊び方: 本番は司会者が参加者の一覧で名前を押して指名する。お試しは司会者の画面が見えないので、
        //   誰にも解答権が無い間は「◯◯を指名」をここに並べる（パネルの指名も同じ）
        try {
            const W = this.ov.querySelector('.tr-f-host').contentWindow;
            const S = W && W.App && W.App.Studio;
            const conf = (W && W.App && W.App.Data && W.App.Data.currentConfig) || {};
            if (S && conf.mode === 'nominate' && mode !== 'dlg' && mode !== 'judge' && !S._nominatedId && ([2, 3].includes(S.currentStepId) || S._pb)) {
                const players = Object.entries((W.App.Data && W.App.Data.players) || {}).filter(([, p]) => p && p.isAlive !== false);
                players.forEach(([id, p]) => btns.push({ t: `${p.name || '---'} を指名`, cls: 'sub', run: () => S.nominatePlayer(id), k: 'nom' + id }));
                if (players.length) hint = (hint ? hint + ' — ' : '') + '答える人を指名';
            }
        } catch (e) { /* noop */ }
        // パネル: 解答者が決まってパネルを選ぶまでの間は、だれが選んでいるかを出す（前は案内が空で「このボードを終える」だけだった）
        try {
            const W = this.ov.querySelector('.tr-f-host').contentWindow;
            const S = W && W.App && W.App.Studio;
            const pb = S && S._pb;
            if (pb && !pb.finished && (pb.sel === null || pb.sel === undefined) && mode !== 'dlg' && !hint && S.pbAnswerer) {
                const pid = S.pbAnswerer();
                const nm = pid && ((W.App.Data.players || {})[pid] || {}).name;
                if (nm && !pb.say) hint = `${nm} さんがパネルを選択中`;
            }
        } catch (e) { /* noop */ }
        // 連想: 本番は司会者の画面でヒントを押して開く。お試しは司会者の画面が見えないので「次のヒントを開く」をここに（F15）
        try {
            const W = this.ov.querySelector('.tr-f-host').contentWindow;
            const S = W && W.App && W.App.Studio;
            const qq = S && (W.App.Data.studioQuestions || [])[W.App.State.currentQIndex];
            if (S && qq && /^assoc/.test(qq.type || '') && Array.isArray(qq.c) && [2, 3].includes(S.currentStepId) && mode !== 'dlg') {
                const opened = S.revealedMultiIndices || {};
                const next = qq.c.findIndex((_, i) => !opened[i]);
                if (next >= 0) btns.unshift({ t: `ヒント${next + 1}を開く`, cls: 'sub', run: () => S.toggleMultiAnswer(next), k: 'hint' + next });
            }
        } catch (e) { /* noop */ }
        // 「このボードを終える」は押し間違えると盤面が終わるので、目立たない色で一番うしろに（指名のボタンの隣に置かない）
        const endIdx = btns.findIndex(b => /このパネルを終える|このボードを終える|途中で終える/.test(b.t));
        if (endIdx >= 0 && btns.length > 1) { const [e] = btns.splice(endIdx, 1); e.cls = 'sub tr-end'; btns.push(e); }
        const key = JSON.stringify([mode, hint, btns.map(b => [b.t, b.cls, b.off])]);
        this._btnEls = btns;
        if (key === this._barKey) return;
        this._barKey = key;
        const bar = this.ov.querySelector('.tr-bar');
        bar.querySelector('.tr-hint').textContent = hint || (mode ? '' : '準備しています');
        bar.querySelector('.tr-btns').innerHTML = btns.map((b, i) => `<button type="button" class="tr-b ${b.cls}" data-i="${i}" ${b.off ? 'disabled' : ''}>${this.esc(b.t)}</button>`).join('');
        bar.querySelectorAll('.tr-b').forEach(b => {
            b.onclick = (e) => {
                // 2度押し（ダブルクリック・指の2度押し）は1回分だけ — 前は2段進んだ（2026-12-25 確かめ直し C12）。司会の進行ボタンと同じ 0.4秒
                if (e && e.isTrusted && Date.now() - (this._pressAt || 0) < 400) return;
                this._pressAt = Date.now();
                const t = (this._btnEls || [])[parseInt(b.dataset.i)];
                // 〇✕（と、押すと正解になる答えの札）の守りは司会者の画面と同じ（host_console.js judgeTap）
                if (t && /okj|ngj/.test(t.cls) && e && e.isTrusted) { const H = this.ov.querySelector('.tr-f-host').contentWindow.App?.HostConsole; if (H && H.judgeTap && !H.judgeTap()) return; }
                if (t && t.run) { t.run(); return; } const waited = t && t.pre ? t.pre() : false; if (t && t.el) { if (waited) {
                    // 順番を確定した直後の1回目は「順番を決める画面」を閉じるだけなので、進まなければもう1回押す
                    const W = this.ov.querySelector('.tr-f-host').contentWindow;
                    setTimeout(() => { t.el.disabled = false; t.el.click(); setTimeout(() => { if (W && W.App && W.App.Studio && W.App.Studio.currentStepId === 0) t.el.click(); }, 400); }, 300);
                } else t.el.click(); } this._barKey = null; setTimeout(() => this.mirror(), 60); };
        });
    },

    // ---------------------------------------------------------
    // 仮の参加者 — 少し遅れて押す・答える（当たるのは半分くらい）
    // ---------------------------------------------------------
    setBots: function (on) {
        this.bots = on;
        if (!this.db) return;
        if (on) this.addBots();
        else this.BOTS.forEach(b => this.db.ref(`rooms/${this.id}/players/${b.id}`).remove());
    },
    addBots: function () {
        this.BOTS.forEach(b => this.db.ref(`rooms/${this.id}/players/${b.id}`).set({ name: b.name, isAlive: true, periodScore: 0, periodTime: 0, bot: true }));
    },
    watchBots: function () {
        this._botTimers = [];
        this._done = {};
        this._stRef = this.db.ref(`rooms/${this.id}/status`);
        this._stRef.on('value', s => this.onStatus(s.val() || {}));
        // 順位予想のヒット＆ブロー「順番」: 仮の参加者の番なら、でたらめな並びで1回予想（rank_pick.js）
        const RPK = window.App.RankPick;
        if (RPK && RPK.hbTurnOn(this.conf, this.q)) {
            this._plRef = this.db.ref(`rooms/${this.id}/players`);
            let ps = {};
            this._hbTick = () => {
                if (!this.bots || !this.ov || !this._st || !['reveal_q', 'answering'].includes(this._st.step)) return;
                // 選択肢は司会者の画面で混ぜてあるので、司会者の問題（混ぜた後）で予想する
                let q = this.q;
                try { const HW = this.ov.querySelector('.tr-f-host').contentWindow; q = HW.App.Data.studioQuestions[HW.App.State.currentQIndex] || q; } catch (e) { /* noop */ }
                const ts = RPK.hbState(q, this.conf, ps, (this._st || {}).hbOrder || null); // 司会者が決めた答える順番
                if (ts.pend) return; // 発表待ち — 司会者が結果を出すまで次は出さない
                const b = this.BOTS.find(x => x.id === ts.cur);
                const k = `hb:${ts.rows.length}:${ts.cur}`; // 番の途中で順番が変わったら、新しい番の人が予想する
                if (!b || this._done[k]) return;
                this._done[k] = true;
                this._botTimers.push(setTimeout(() => {
                    // 待つ間に司会者が飛ばした・当たりが出た時は出さない
                    const now = RPK.hbState(q, this.conf, ps, (this._st || {}).hbOrder || null);
                    if (now.cur !== b.id || now.rows.length !== ts.rows.length) return;
                    const L = (q.c || []).map((_, i) => String.fromCharCode(65 + i)).sort(() => Math.random() - 0.5).slice(0, ts.N).join('');
                    // 解答者と同じく発表待ちで送る（結果と当たりの答えは司会者の「結果を出す」で付く）
                    const list = RPK.hbList(ps[b.id]).concat(`${L}:?:?`);
                    this.db.ref(`rooms/${this.id}/players/${b.id}`).update({ hbLog: list, hbTries: list.length });
                }, 1600));
            };
            this._plRef.on('value', s => { ps = s.val() || {}; if (this._hbTick) this._hbTick(); });
        }
    },
    onStatus: function (st) {
        this._st = st;
        if (this._hbTick) this._hbTick();
        if (!this.bots || !this.ov) return;
        const q = this.q, conf = this.conf;
        // 数字予想: 仮の参加者の番なら、まだ選ばれていない項目を1つ選ぶ（近づけるルールで目標に近ければストップ）
        if (st.step === 'numgame' && st.ng && !st.ng.finished && !st.ng.resolved) {
            const ng = st.ng;
            const b = this.BOTS.find(x => x.id === ng.turn);
            const nk = `ng:${ng.turn}:${ng.seq}`;
            if (b && !this._done[nk]) {
                this._done[nk] = true;
                this._botTimers.push(setTimeout(() => {
                    const used = new Set(ng.used || []);
                    const free = (ng.items || []).map((_, i) => i).filter(i => !used.has(i));
                    const total = (ng.totals || {})[b.id] || 0;
                    const stand = ng.rule !== 'burst' && total > 0 && total >= (Number(ng.target) || 0) * 0.75;
                    const pick = stand || !free.length ? { stand: true, t: Date.now() } : { idx: free[Math.floor(Math.random() * free.length)], t: Date.now() };
                    this.db.ref(`rooms/${this.id}/players/${b.id}/ngPick`).set(pick);
                }, 1600));
            }
            return;
        }
        // パネル指名・パネル: 仮の参加者が答える番で、まだパネルを選んでいなければ、開いていないパネルを1つ選ぶ
        //   （前は仮の参加者の番で止まり、お試しが先に進まなかった）
        if (st.step === 'panelboard' && st.pb && !st.pb.finished && (st.pb.sel === null || st.pb.sel === undefined)) {
            const b = this.BOTS.find(x => x.id === st.currentAnswerer);
            const pk = `pb:${st.currentAnswerer}:${st.pb.seq}`;
            if (b && !this._done[pk]) {
                this._done[pk] = true;
                this._botTimers.push(setTimeout(() => {
                    const panels = st.pb.panels || [];
                    const free = panels.map((p, i) => (p && !p.r ? i : -1)).filter(i => i >= 0);
                    if (free.length) this.db.ref(`rooms/${this.id}/players/${b.id}/pbPick`).set({ idx: free[Math.floor(Math.random() * free.length)], t: Date.now() });
                }, 1300));
            }
        }
        const asking = ['reveal_q', 'answering'].includes(st.step);
        if (!asking) return;
        const mode = conf.mode || 'normal';
        const tp = st.tp || null;
        // 陣取り: 自分の番になったら、空いているマスを選ぶ
        if (this.board && tp && tp.phase === 'pick') {
            const b = this.BOTS.find(x => x.id === tp.picking);
            const pk = `pick:${tp.picking}:${tp.round}`;
            if (b && !this._done[pk]) {
                this._done[pk] = true;
                this._botTimers.push(setTimeout(() => {
                    const free = (tp.qcells || []).map((h, i) => (h && !(tp.cells || [])[i] ? i : -1)).filter(i => i >= 0);
                    if (free.length) this.db.ref(`rooms/${this.id}/players/${b.id}/tpPick`).set(free[Math.floor(Math.random() * free.length)]);
                }, 1300));
            }
        }
        this.BOTS.forEach((b, i) => {
            // 多答の早押し: 答えが1つ開くたびに、もう一度押す（前は1問に1回だけで、2つ目から先に進まなかった）
            const opened = /^(multi|ranking)/.test((q && q.type) || '') ? Object.values(st.revealedMulti || {}).filter(Boolean).length : 0;
            const key = `${b.id}:${st.qIndex}:${st.tpRound || 0}:${opened}`;
            if (this._done[key]) return;
            if (mode === 'buzz') {
                if (!st.isBuzzActive || st.currentAnswerer) return;
                // 連想はヒントが開いてから数える（ヒント1が開いた瞬間に押して、モニターにヒントが映る間が無かった — テスター80）
                if (/^assoc/.test((q && q.type) || '') && !Object.values(st.revealedMulti || {}).some(Boolean)) return;
                this._done[key] = true;
                // 「あなた」が先に押して答える側を試せるよう、仮の参加者は少し待ってから押す
                const wait = 5500 + Math.random() * 4000 + i * 900;
                this._botTimers.push(setTimeout(() => this.botBuzz(b), wait));
            } else if (mode === 'normal' && window.App.RuleEngine.grabOn(conf, q)) {
                this._done[key] = true;
                this.botGrab(b, st.qIndex, new Set());
            } else if (mode === 'normal') {
                this._done[key] = true;
                // 流れる2択は、最後の言葉が出てから（先に全部分けると、流れ終わる前に締め切られる）
                const two = q && q.sides && window.App.Scenes.flowTimer(q, conf);
                const wait = two ? two.totalMs - two.flow.ms * 0.7 : 1500 + Math.random() * 4000 + i * 500;
                this._botTimers.push(setTimeout(() => this.botAnswer(b, q), wait));
            }
            // 順番・指名は司会者が判定するだけなので、仮の参加者は何もしない
        });
    },
    botBuzz: function (b) {
        if (!this.db || !this.bots) return;
        const st = (this.store.root.rooms || {})[this.id]?.status || {};
        const me = ((this.store.root.rooms || {})[this.id]?.players || {})[b.id];
        if (!me || !st.isBuzzActive || st.currentAnswerer || me.lastResult) return;
        const now = Date.now();
        this.db.ref(`rooms/${this.id}/players/${b.id}`).update({ buzzTime: now, buzzPressAt: now });
        // 「文字」「4択」は、押した後に1つずつ選ぶ（letter_pick.js）
        const LP = window.App.LetterPick, q = this.liveQ(this.q);
        if (!LP.key(this.conf, q)) return;
        const right = typeof window.__botRight === 'boolean' ? window.__botRight : Math.random() < 0.5;
        LP.sample(this.conf, q, right).forEach((got, i) => this._botTimers.push(setTimeout(() => {
            const s = ((this.store.root.rooms || {})[this.id] || {}).status || {};
            if (this.bots && s.currentAnswerer === b.id && s.qIndex === st.qIndex) this.db.ref(`rooms/${this.id}/players/${b.id}`).update({ lastAnswer: got, answerTime: Date.now() });
        }, 1600 + i * 900)));
    },
    // 流れる4択の早い者勝ち: カードが出るたびに、少し見てから取るかを決める（正解はだいたい取り、誤答もたまに取る）
    botGrab: function (b, qi, seen) {
        if (!this.db || !this.bots) return;
        const room = (this.store.root.rooms || {})[this.id] || {}, st = room.status || {}, me = (room.players || {})[b.id], q = this.liveQ(null);
        if (!me || st.qIndex !== qi || st.step !== 'reveal_q' || !q) return;
        const F = window.App.Flow, pos = F.position(st, q, Date.now());
        if (pos.i >= 0 && !seen.has(pos.i) && !F.tookBy(st, q, pos.i)) {
            seen.add(pos.i);
            const ok = window.App.RuleEngine.flowCorrects(q).includes(pos.i), fix = window.__botRight;
            const ms = (Number(((st.timer || {}).flow || {}).ms) || 3000) * (0.5 + Math.random() * 0.45); // 「あなた」が先に取れるように、後の半分で
            if (typeof fix === 'boolean' ? ok === fix : Math.random() < (ok ? 0.6 : 0.12)) this._botTimers.push(setTimeout(() => {
                const now = ((this.store.root.rooms || {})[this.id] || {}).status || {};
                if (now.step !== 'reveal_q' || now.qIndex !== qi || F.position(now, q, Date.now()).i !== pos.i || F.tookBy(now, q, pos.i)) return;
                this.db.ref(`rooms/${this.id}/players/${b.id}/ngPick`).set({ q: qi, i: pos.i, t: Date.now(), at: Date.now() });
            }, ms));
        }
        this._botTimers.push(setTimeout(() => this.botGrab(b, qi, seen), 200));
    },
    // 司会者が実際に出した問題（項目を混ぜたあと）
    liveQ: function (q) {
        try {
            const W = this.ov && this.ov.querySelector('.tr-f-host')?.contentWindow;
            const st = ((this.store.root.rooms || {})[this.id] || {}).status || {};
            return (W && W.App && W.App.Data && (W.App.Data.studioQuestions || [])[st.qIndex || 0]) || q;
        } catch (e) { return q; }
    },
    botAnswer: function (b, q) {
        if (!this.db || !this.bots) return;
        const st = (this.store.root.rooms || {})[this.id]?.status || {};
        if (!['reveal_q', 'answering'].includes(st.step)) return;
        // 混ぜたあとの問題で答える — 前は混ぜる前の問題で答え、正しい順でも不正解になっていた
        q = this.liveQ(q);
        const right = typeof window.__botRight === 'boolean' ? window.__botRight : Math.random() < 0.5; // 試験では正誤を決められる
        const t = String(q.type || '');
        let ans = null;
        if (q.sides) { // 流れる2択: 外す人は1つだけ反対に
            const at = Math.floor(Math.random() * q.c.length);
            ans = [...String(q.correct || '')].map((x, i) => (right || i !== at ? x : x === '0' ? '1' : '0')).join('');
        } else if (t === 'choice' && Array.isArray(q.c)) {
            const corr = (Array.isArray(q.correct) ? q.correct : [q.correct]).map(Number).filter(n => !isNaN(n));
            const n = q.c.length;
            if (q.multiCorrect && !window.App.RuleEngine.flowKind(this.conf, q)) ans = right ? corr : [Math.floor(Math.random() * n)];
            else { const wrong = [...Array(n).keys()].filter(x => !corr.includes(x)); ans = right || !wrong.length ? corr[0] : wrong[Math.floor(Math.random() * wrong.length)]; }
        } else if (q.rp === 'rl' && window.App.Roulette) {
            ans = window.App.Roulette.sample((window.App.Data && window.App.Data.currentConfig) || {}, q, right, Math.floor(Math.random() * 97));
        } else if (t === 'sort' && Array.isArray(q.c)) {
            // 並べ替え・順位予想 — 正解は記号の並び（'BDAC'）。前は数の並びだけ読んでいて、仮の参加者が答えなかった（2026-12-19 持ち主の通し試し）
            const letters = q.c.map((_, i) => String.fromCharCode(65 + i));
            const corr = Array.isArray(q.correct) ? q.correct.map(n => String.fromCharCode(65 + Number(n))).join('') : String(q.correct || '');
            const shuffled = () => letters.slice().sort(() => Math.random() - 0.5);
            const RP = window.App.RankPick;
            if (q.rp && q.rp !== 'hb' && RP) {
                // 順位予想: 選べる券種から1つ選び、その券種の数だけ候補を選ぶ
                const bets = RP.betsOf(q);
                const k = bets[Math.floor(Math.random() * bets.length)];
                const bt = RP.bet(k, corr.length) || { n: corr.length };
                ans = (right ? corr.split('') : shuffled()).slice(0, bt.n).join('');
                if (bets.length > 1) this.db.ref(`rooms/${this.id}/players/${b.id}/rpBet`).set(k);
            } else if (q.rp === 'hb') {
                ans = right ? corr : shuffled().slice(0, corr.length).join('');
            } else {
                ans = right && corr.length === letters.length ? corr : shuffled().join('');
            }
        } else if (/^(free|assoc)/.test(t)) {
            ans = right ? String(Array.isArray(q.correct) ? q.correct[0] : (q.correct || '')) : 'わからない';
        } else if (t === 'letter_select') {
            ans = right ? String(q.correct || '') : 'ー';
        }
        if (ans === null || ans === undefined) return;
        const now = Date.now();
        this.db.ref(`rooms/${this.id}/players/${b.id}`).update({ lastAnswer: ans, answerTime: now, answerPressAt: now });
    },
};
