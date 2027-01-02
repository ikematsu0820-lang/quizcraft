/* =========================================================
 * host_console.js — 出題者（司会者）画面の、本番中に使う部品
 *
 *   ・時計     … 問題の時計・答える人の時計・持ち時間を上に大きく。止める／再開／+10秒
 *   ・判定     … 判定が要る時だけ、画面の下（親指の位置）に大きな〇✕
 *   ・1つ戻る  … 進行と判定を1つずつ取り消す（得点・解答・状態をその時点に戻す）
 *   ・得点     … 参加者リストで ±1・数字で直す
 *   ・進み具合 … 「第1問／全10問・解答受付中」と、進行ボタンを押すと何が起きるか
 *   ・順位     … スマホは上に上位3人、PCは参加者リストを常に左に
 * host_studio.js（App.Studio）の関数を包んで足しているので、元の進行はそのまま。
 * =======================================================*/

window.App = window.App || {};

App.HostConsole = {
    S: function () { return window.App.Studio; },
    room: function () { return window.App.State && window.App.State.currentRoomId; },
    esc: function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

    // ---------------------------------------------------------
    // 部品を置く
    // ---------------------------------------------------------
    mount: function () {
        const view = document.getElementById('host-control-view');
        if (!view || document.getElementById('hc-clock')) return;
        // 上の帯（部屋・第○問・1つ戻るの並び・時計）の高さを覚えておき、狭い画面のお知らせはその下に出す
        //   （前は帯の途中に出て「1つ戻る」や参加者の行にかぶった 2026-12-23 朝）
        const top = view.querySelector('.hs-top');
        if (top && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--hc-top-h', top.offsetHeight + 'px')).observe(top);
        // 時計（進み具合の下）
        const controls = view.querySelector('.simple-studio-controls');
        if (controls) {
            const clock = document.createElement('div');
            clock.id = 'hc-clock';
            clock.className = 'hc-clock hidden';
            clock.innerHTML = `
                <div class="hc-clock-main"><span class="hc-clock-k">問題</span><b class="hc-clock-v">--</b><span class="hc-clock-bar"><i></i></span></div>
                <div class="hc-clock-ans hidden"><span class="hc-clock-k"></span><b class="hc-clock-v"></b></div>
                <div class="hc-clock-btns">
                    <button type="button" class="hc-btn" data-hc="pause">止める</button>
                    <button type="button" class="hc-btn" data-hc="plus">+10秒</button>
                </div>`;
            controls.appendChild(clock);
            clock.querySelector('[data-hc="pause"]').onclick = () => this.togglePause();
            clock.querySelector('[data-hc="plus"]').onclick = () => { if (this.S().extendTimer(10)) window.App.Ui.showToast('問題の時計を +10秒'); };
            // 上位3人（スマホ）
            const top = document.createElement('div');
            top.id = 'hc-top3';
            top.className = 'hc-top3 hidden';
            controls.appendChild(top);
        }
        // 判定・次に起きること（進行ボタンの上）と、1つ戻るの並び（上の帯）
        const bar = view.querySelector('.studio-bottom-bar');
        const main = document.getElementById('console-btn-phase-main');
        // テストプレイでは進行ボタンが「見る画面」の切り替えと横並びの枠に入るので、バー直下の枠の前に置く
        let at = main;
        while (at && at.parentNode !== bar) at = at.parentNode;
        if (bar && main && at) {
            const judge = document.createElement('div');
            judge.id = 'hc-judge';
            judge.className = 'hc-judge hidden';
            judge.innerHTML = `
                <div class="hc-judge-who"></div>
                <div class="hc-judge-btns">
                    <button type="button" class="hc-judge-ok" aria-label="正解">〇</button>
                    <button type="button" class="hc-judge-ng" aria-label="不正解">✕</button>
                </div>`;
            bar.insertBefore(judge, at);
            // 連想の「ヒント◯を開く」— 本番中にいちばん押すので、親指の届く下の帯（進行ボタンの上・〇✕と同じ所）に（2026-12-28 持ち主「迷わないボタン」）
            //   最後のヒントを開くと消えるだけで、進行ボタンの場所は動かない（続けて押しても正解を出さない）
            const hint = document.createElement('button');
            hint.type = 'button';
            hint.id = 'hc-hint';
            hint.className = 'hc-hint hidden';
            bar.insertBefore(hint, judge);
            hint.onclick = (e) => {
                if (e && e.isTrusted && Date.now() - (this._hintAt || 0) < 400) return;
                this._hintAt = Date.now();
                const src = document.querySelector('#host-control-view .mans-hint-next');
                if (src) src.click();
            };
            // その場の点（ルールで「その場の点」か配点「司会が決める」を選んだセットだけ出す — syncPts）
            //   上から 名前・前のセットで書いた札・打つ欄と ＋− 。打っている欄を作り直さないよう、枠は1回だけ作って中身だけ替える
            const pts = document.createElement('div');
            pts.id = 'hc-pts';
            pts.className = 'hc-pts hidden';
            pts.innerHTML = `<div class="hc-pts-who"></div><div class="hc-pts-val hc-pts-own"></div>
                <div class="hc-pts-in"><label class="hc-pts-n"><input type="number" id="hc-pts-n" class="qc-num" min="0" max="${window.App.RuleEngine.HOST_PT_MAX}" data-zero="1" data-np-label="その場の点" data-np-unit="点" aria-label="その場の点" autocomplete="off"><span>点</span></label><div class="hc-pts-val hc-pts-pair"></div></div>`;
            const num = pts.querySelector('#hc-pts-n');
            num.oninput = () => this.typePts(num.value);
            num.onchange = () => { this.typePts(num.value); num.value = this.ptsTyped() || ''; };
            num.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); num.blur(); } };
            num.onblur = () => this.syncPts();
            bar.insertBefore(pts, at);
            pts.onclick = (e) => {
                const b = e.target.closest('button');
                if (!b || (e.isTrusted && this.tooEarly())) return;
                if (b.dataset.who) { this._ptsSel = b.dataset.who; this.syncPts(); return; }
                if (b.dataset.d) this.givePts(this._ptsSel, Number(b.dataset.d));
            };
            judge.querySelector('.hc-judge-ok').onclick = () => this.clickDesk('1');
            judge.querySelector('.hc-judge-ng').onclick = () => this.clickDesk('0');

            const row = document.createElement('div');
            row.id = 'hc-row';
            row.className = 'hc-row';
            row.innerHTML = `<button type="button" id="hc-back" class="hc-back" disabled>1つ戻る</button><button type="button" id="hc-mid" class="hc-back hc-mid hidden">途中経過を出す</button><button type="button" id="hc-place" class="hc-back hc-place hidden"></button><button type="button" id="hc-switch" class="hc-back hc-switch hidden">セットを切り替え</button>`;
            // 下の進行ボタンの上ではなく、上の帯の「第○問・参加者リスト」のすぐ下（問題との間）に置く（2026-12-22 持ち主の指示）
            const head = document.getElementById('studio-status-wrapper');
            if (head) head.parentNode.insertAdjacentElement('afterend', row); else bar.insertBefore(row, at);
            // 「先に正解を表示」は進行ボタンの下ではなく、この小さな並びに（2026-12-21 持ち主の報告）
            //   — 進行ボタンの下に出すと、問題を表示した直後に進行ボタンが上へずれ、同じ所をもう1回押すと
            //     「先に正解を表示」を押してしまい、誰も答えていないのに正解が出た。これは絶対にあってはいけない
            const early = document.getElementById('console-btn-open-answers');
            if (early) {
                early.removeAttribute('style');
                early.type = 'button';
                early.classList.add('hc-back', 'hc-early');
                row.insertBefore(early, row.querySelector('#hc-mid'));
            }
            row.querySelector('#hc-back').onclick = () => this.back();
            // 「…」の「モニターを開く」— 会場で映す画面を、いつでも開けるように（2026-12-22 持ち主の報告: 新しいタブが出ず、映し方が分からなかった）
            const monOpen = document.createElement('button');
            monOpen.type = 'button';
            monOpen.id = 'hc-mon-open-btn';
            monOpen.className = 'hc-back hidden';
            monOpen.textContent = 'モニターを開く';
            monOpen.onclick = () => this.monitorMenu();
            row.appendChild(monOpen);
            // 「…」だけに出す物（2026-12-28 持ち主「迷わないボタン」）: メニューに戻る・この端末でモニターを見る（スマホ）・このボードを終える（パネル）
            [['hc-exit', 'メニューに戻る', () => document.getElementById('host-close-studio-btn-simple')?.click()],
             ['hc-mon-here', 'この端末でモニターを見る', () => document.querySelector('#unified-toggle-container [data-role="viewer"]')?.click()],
             ['hc-pb-end', 'このパネルを終える', () => this.S()?.pbEnd?.()],
             ['hc-sd-end', '同順位で終える', async () => { if (await window.App.Dialog.confirm('同順位で終えますか？', { ok: '終える' })) this.S()?.sdStop?.(); }]].forEach(([id, t, fn]) => {
                const b = document.createElement('button');
                b.type = 'button'; b.id = id; b.className = 'hc-back hc-menu-only hidden'; b.textContent = t; b.onclick = fn;
                row.appendChild(b);
            });
            // 下のボタンを減らす（押し間違えが多かった。2026-12-14 持ち主の指示）— 場所の切り替え・セットの切り替え・テストを終えるは、上の「…」から
            const tog = document.getElementById('console-participants-toggle');
            if (tog && !document.getElementById('hc-more')) {
                const more = document.createElement('button');
                more.type = 'button';
                more.id = 'hc-more';
                more.className = 'hc-more hidden';
                more.setAttribute('aria-label', 'メニュー');
                more.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>';
                tog.parentNode.insertBefore(more, tog.nextSibling);
                more.onclick = () => this.openMore();
                // 「？」— 今の問題の配点とルール（rule_card.js。2026-12-31 持ち主「配点何点だっけ？って瞬間多かった」）
                const help = document.createElement('button');
                help.type = 'button';
                help.id = 'hc-help';
                help.className = 'hc-more hidden';
                help.setAttribute('aria-label', window.App.RuleCard.NAME);
                help.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 8.6a4 4 0 1 1 5.6 3.7c-1.1.5-1.6 1.2-1.6 2.5"/><path d="M12 18.6v.1"/></svg>';
                tog.parentNode.insertBefore(help, more);
                help.onclick = () => window.App.RuleCard.open();
            }
            row.querySelector('#hc-mid').onclick = () => this.toggleMid();
            row.querySelector('#hc-place').onclick = () => this.togglePlace();
            row.querySelector('#hc-switch').onclick = () => { const S = this.S(); if (S && S.switchSetMidShow) S.switchSetMidShow(); };
        }
        // PC: モニターの縮小表示（別の端末と同じモニター画面を埋め込む）
        const mainArea = view.querySelector('.simple-studio-main');
        if (mainArea && !document.getElementById('hc-monitor')) {
            const mon = document.createElement('div');
            mon.id = 'hc-monitor';
            mon.className = 'hc-monitor';
            mon.innerHTML = `<div class="hc-monitor-head"><span>モニター</span><span class="hc-monitor-acts"><button type="button" class="hc-btn" data-hc="montab">別のタブで開く</button><button type="button" class="hc-btn" data-hc="mon">表示する</button></span></div><div class="hc-monitor-frame"></div>`;
            mainArea.insertBefore(mon, mainArea.firstChild);
            mon.querySelector('[data-hc="mon"]').onclick = () => this.toggleMonitor();
            mon.querySelector('[data-hc="montab"]').onclick = () => this.openMonitorTab();
        }
        if (!this._tick) this._tick = setInterval(() => this.tick(), 200);
        // PC: キーで進める（Enter・スペース＝進行ボタン、O＝〇、X＝✕ — 2026-12-28 持ち主「PC版の使い方を踏まえて」）
        if (!this._keys) { this._keys = (e) => this.onKey(e); document.addEventListener('keydown', this._keys); }
    },
    onKey: function (e) {
        if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !(window.App.Device && window.App.Device.isPC())) return;
        const view = document.getElementById('host-control-view');
        if (!view || view.classList.contains('hidden') || document.querySelector('.qd-ov:not(.sh-out)')) return;
        // 文字を書く所・押す物にいる時は、その物の動きのまま（スペースでボタンが2回押されないように）
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, select, button, [contenteditable="true"], [role="button"]')) return;
        const shown = (el) => !!el && el.offsetParent !== null && !el.classList.contains('hidden') && !el.disabled;
        const k = e.key;
        let el = null;
        if (k === 'Enter' || k === ' ') {
            const judge = document.getElementById('hc-judge');
            el = shown(document.getElementById('hc-hint')) ? document.getElementById('hc-hint') : (shown(judge) ? null : document.getElementById('console-btn-phase-main'));
        } else if (k === 'o' || k === 'O') el = document.querySelector('#hc-judge:not(.hidden) .hc-judge-ok');
        else if (k === 'x' || k === 'X') el = document.querySelector('#hc-judge:not(.hidden) .hc-judge-ng');
        if (!shown(el)) return;
        e.preventDefault();
        // 2度押し・段が変わった直後（0.4秒）は受けない（指の2度押しと同じ守り）。〇✕は judgeTap が見る
        const S = this.S();
        if (Date.now() - (this._keyAt || 0) < 400 || Date.now() - ((S && S._stepAt) || 0) < 400) return;
        this._keyAt = Date.now();
        if (S) S._byHand = el; // 正解の確かめ（host_studio.js pressCorrect）と〇✕の守り（judgeTap）は、キーでも同じ
        try { el.click(); } finally { if (S) S._byHand = null; }
    },

    // ---------------------------------------------------------
    // 時計
    // ---------------------------------------------------------
    fmt: function (ms) {
        const s = Math.max(0, ms) / 1000;
        if (s >= 60) { const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; }
        return s < 10 ? s.toFixed(1) : String(Math.ceil(s));
    },
    tick: function () {
        const S = this.S();
        const box = document.getElementById('hc-clock');
        if (!S || !box) return;
        const view = document.getElementById('host-control-view');
        if (!view || view.classList.contains('hidden')) return;
        this.updateMore();
        this.syncHint(view);
        this.syncEarly();
        const t = S._timer;
        const a = S._answerLocal;
        const has = !!(t || a);
        // パネルで答える時間を決めたセットは、番と番の間も時計の場所を空けておく（番が来るたびに盤が下がって、マスを押し間違えた 2027-01-01）
        const seat = !has && !!S._pb && !S._pb.finished && Number((window.App.Data.currentConfig || {}).answerSec) > 0;
        box.classList.toggle('hidden', !has && !seat);
        box.classList.toggle('is-seat', seat);
        if (!has) return;
        const mainEl = box.querySelector('.hc-clock-main');
        mainEl.classList.toggle('hidden', !t);
        if (t) {
            const rem = S._timerRemaining();
            mainEl.querySelector('.hc-clock-k').textContent = t.kind === 'pool' ? 'セット全体' : '問題';
            mainEl.querySelector('.hc-clock-v').textContent = this.fmt(rem);
            mainEl.querySelector('.hc-clock-bar i').style.width = `${Math.max(0, Math.min(100, (rem / (t.totalMs || 1)) * 100))}%`;
            mainEl.classList.toggle('warn', rem <= 5000);
            mainEl.classList.toggle('paused', !t.running);
            box.querySelector('[data-hc="pause"]').textContent = t.running ? '止める' : '再開';
        }
        box.querySelector('.hc-clock-btns').classList.toggle('hidden', !t);
        const ansEl = box.querySelector('.hc-clock-ans');
        ansEl.classList.toggle('hidden', !a);
        if (a) {
            const p = (window.App.Data.players || {})[a.pid] || {};
            const left = a.ms === Infinity ? null : a.ms - (Date.now() - a.start);
            ansEl.querySelector('.hc-clock-k').textContent = `${p.name || '---'} さん${a.personal ? 'の持ち時間' : ''}`;
            ansEl.querySelector('.hc-clock-v').textContent = left === null ? '' : this.fmt(left);
            ansEl.classList.toggle('warn', left !== null && left <= 3000);
        }
    },
    // 連想: 盤の「ヒント◯を開く」を下の帯に写す（判定の間は出さない — 〇✕が主役）
    syncHint: function (view) {
        const b = document.getElementById('hc-hint');
        if (!b) return;
        const src = view.querySelector('.mans-hint-next');
        const on = !!src && view.classList.contains('hc-hint-first') && !view.classList.contains('hc-judging');
        b.classList.toggle('hidden', !on);
        if (on && b.textContent !== src.textContent) b.textContent = src.textContent;
    },
    // 正解を出すには早い間は、進行ボタンを控えめな面に（連想はヒントが主役なので hc-hint-first のまま）。早押しの状態の文字も今に合わせる
    syncEarly: function () {
        const S = this.S();
        const view = document.getElementById('host-control-view');
        if (!S || !view || !S.correctEarly) return;
        const q = (window.App.Data.studioQuestions || [])[window.App.State.currentQIndex || 0] || {};
        view.classList.toggle('hc-early-correct', S.correctEarly() && !/^assoc/.test(q.type || '') && !!(document.getElementById('btn-phase-main')?.onclick || {}).opensCorrect);
        S.checkAsk();
        const buzz = S.buzzWaits(q);
        const ph = document.querySelector('#studio-q-number-large .hc-phase');
        if (!ph) return;
        if (buzz && [1, 2].includes(S.currentStepId)) this.paintPhase();
        ph.classList.toggle('hc-live', buzz && S.currentStepId === 2 && ph.textContent === '早押し受付中');
        ph.classList.toggle('hc-wait', buzz && S.currentStepId === 1 && !S._finalOn);
    },
    // 早押しを出す前は、問題文を伏せる（見えていると、早押しが出ていないのに読み上げてしまう 2026-12-31 持ち主）
    //   押すと下読みできる。文字の場所は空けたままなので、画面は動かない
    paintCover: function (stepId, q) {
        const body = document.getElementById('console-card-question');
        const card = body && body.parentElement;
        const S = this.S();
        if (!card || !S || !S.buzzWaits) return;
        const wait = stepId === 1 && S.buzzWaits(q) && !/^assoc/.test((q || {}).type || '') && !(q || {}).oral;
        const key = window.App.State.currentQIndex;
        if (!wait) this._peek = null;
        let btn = card.querySelector('.hc-cover');
        if (wait && !btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'hc-cover';
            btn.innerHTML = '<b>早押し 受付前</b><span>下読み</span>';
            btn.onclick = () => { this._peek = window.App.State.currentQIndex; card.classList.remove('hc-covered'); };
            card.appendChild(btn);
        }
        card.classList.toggle('hc-wait', wait);
        card.classList.toggle('hc-covered', wait && this._peek !== key);
    },
    togglePause: function () {
        const S = this.S();
        const t = S._timer;
        if (!t) return;
        if (t.running) { S.pauseTimer(); this._manualPause = true; }
        else { S.resumeTimer(); this._manualPause = false; }
    },

    // ---------------------------------------------------------
    // 判定（下に大きく）— 解答ボードの〇✕と同じ動き
    // ---------------------------------------------------------
    clickDesk: function (v) {
        const S = this.S();
        const ev = window.event;
        if (((ev && ev.isTrusted) || (S && S._byHand)) && !this.judgeTap()) return;
        if (S && S._pb && S.pbJudge) { S.pbJudge(v === '1'); return; } // パネル: 選んだパネルの判定
        const b = document.querySelector(`#console-judge-panel [data-desk-judge="${v}"]`);
        if (b) b.click();
    },
    // 〇✕の押し間違いの守り。押してよければ true。人が押す道（指・PCのキー・リハーサルの下の帯の写し・1問の再生）は全部ここを通る — 道ごとに秒を書かない
    //   ・〇✕が出た直後・段が変わった直後・判定した直後の0.4秒は受けない（進行ボタンの2度押しが〇に当たった 2026-12-19 S3。続けて押すと次の人まで✕になる）
    //   ・問題を出した直後の1.2秒は受けない。〇✕は「問題を表示する」と同じ場所に出るので、続けて押すと1人目が✕になった（2027-01-01 持ち主）。
    //     その間に押した時は、押すのをやめて0.6秒たつまで受けない（何回続けて押しても当たらない）
    JUDGE_WAIT: 1200,
    judgeEarly: function () {
        const S = this.S();
        return S && S.currentStepId === 2 ? Math.max(0, this.JUDGE_WAIT - (Date.now() - (S._stepAt || 0))) : 0;
    },
    // その場の点（人の名前・＋−）も〇✕と同じ場所に一緒に出るので、同じ間は受けない
    tooEarly: function () {
        const now = Date.now();
        if (!this.judgeEarly() && now - (this._judgeMissAt || 0) >= 600) return false;
        this._judgeMissAt = now;
        return true;
    },
    judgeTap: function () {
        const S = this.S(), now = Date.now(), near = (t, ms) => now - (t || 0) < ms;
        if (this.tooEarly()) return false;
        if (near(this._judgeShownAt, 400) || near(S && S._stepAt, 400) || near(this._judgedAt, 400)) return false;
        this._judgedAt = now;
        return true;
    },
    syncJudge: function () {
        const bar = document.getElementById('hc-judge');
        if (!bar) return;
        this.syncPts(); // 判定の人が変わったら、その場の点の名前も合わせる
        this.syncLadder();
        const ok = document.querySelector('#console-judge-panel [data-desk-judge="1"]');
        const can = !!(ok && ok.style.opacity !== '0.3' && ok.style.cursor === 'pointer');
        const S = this.S();
        const step = S && S.currentStepId;
        // 数字予想は〇✕で判定しない（解答者が項目を選ぶと自動で進む）
        //   択一・並べ替えの一斉も、選べば自動で判定するので〇✕は出さない（早押し用に見えて紛らわしかった）
        const q = (window.App.Data.studioQuestions || [])[window.App.State.currentQIndex] || {};
        //   ダウトも、選んだ記号で自動で判定する（前は〇✕と「正解：横浜」（ダウトの答え）が出ていた）
        const dout = q.type === 'choice' && (q.mode === 'dobon' || q.mode === 'multi' || q.multi);
        //   順番・指名・1人も、端末で選んだ答えを自動で判定する（F13 — 前は「選ぶと自動で判定します」の下に〇✕も出ていた）
        //   早押しの「文字」「4択」も、スマホで選んだ答えを自動で判定する
        const auto = dout || window.App.LetterPick.on() || (['choice', 'sort', 'letter_select'].includes(q.type) && ['normal', 'turn', 'nominate', 'solo'].includes((window.App.Data.currentConfig || {}).mode));
        document.getElementById('console-judge-panel')?.classList.toggle('hc-auto-judge', auto);
        window.App.LetterPick.paintHost(S);
        // パネルを全部開いた（ボードが終わった）あとは〇✕を出さない（押しても何も起きなかった）
        // 陣取りは盤面の画面の〇✕で判定する（下にも出すと、マスを選ぶ前から別の問題の「正解：◯◯」が出ていた）
        const tpOn = !!(window.App.Territory && window.App.Territory.isOn && window.App.Territory.isOn(window.App.Data.currentConfig));
        // パネル: 解答者がいてパネルを選んだら、下の大きな〇✕で判定する（2026-12-19 持ち主の通し試し — 前は盤面の横の小さな〇✕だけで、お試しでは「このボードを終える」しか出なかった）
        const pb = S && S._pb;
        const pbSel = pb && !pb.finished && pb.sel !== null && pb.sel !== undefined ? pb.panels[pb.sel] : null;
        // 答えで開くパネルは、マスを押すと正解なので、下は✕だけ
        const pbSay = !!(pb && pb.say && !pb.finished);
        const pbWho = (pbSel || pbSay) && S.pbAnswerer ? S.pbAnswerer() : null;
        // 正解の発表なしのスライドショー（順番）は、1問に1人だけ判定する — 判定したあとは時間まで〇✕を出さない
        const nrDone = !!(S && S._slideNoReveal && S._slideNoReveal() && S._nrJudged === window.App.State.currentQIndex);
        const show = pb ? !!pbWho
            : can && [2, 3].includes(step) && !(S && S._ng) && !auto && !tpOn && !nrDone;
        if (show && bar.classList.contains('hidden')) this._judgeShownAt = Date.now();
        bar.classList.toggle('hidden', !show);
        // 受けない間は〇✕を薄く（場所は動かさない）
        const wait = show ? this.judgeEarly() : 0;
        const pts = document.getElementById('hc-pts');
        [bar, pts].forEach(x => x && x.classList.toggle('is-early', wait > 0));
        clearTimeout(this._earlyT);
        if (wait) this._earlyT = setTimeout(() => [bar, pts].forEach(x => x && x.classList.remove('is-early')), wait);
        // 〇✕だけ。「一覧外の正解」の文字と「既出」のボタンはやめた（司会者が分かっている 2026-12-22 持ち主の指示）
        const multi = !pb && /^(multi|ranking)/.test(q.type || '');
        // 書いて答える問題は、すぐ上の解答ボードに名前と答えが出ているので、下では繰り返さない（2026-12-22 持ち主の指示）
        const board = !pb && /written/.test(q.type || '');
        bar.classList.toggle('hc-judge-board', board);
        document.getElementById('host-control-view')?.classList.toggle('hc-judging', show);
        // 1人の答えを判定している間は「正解を表示」を出さない（〇✕のすぐ下にあり、押し間違えやすかった）
        const one = show && !!(S && S.buzzWinner) && !(S.wbOn && S.wbOn('queue'));
        document.getElementById('host-control-view')?.classList.toggle('hc-judging-one', one);
        bar.querySelector('.hc-judge-ok')?.classList.toggle('hidden', pbSay);
        bar.classList.toggle('is-say', pbSay); // ✕だけ: 名前の右、いつもの✕と同じ場所に
        if (!show) return;
        if (pbSay) {
            bar.querySelector('.hc-judge-who')._h = null;
            bar.querySelector('.hc-judge-who').innerHTML = `<b>${this.esc(((window.App.Data.players || {})[pbWho] || {}).name || '---')}</b>`;
            return;
        }
        if (pb) {
            const nm = ((window.App.Data.players || {})[pbWho] || {}).name || '---';
            const head = pb.board ? `${pbSel.label || ''} ${pbSel.pts ?? ''}点` : `${pb.sel + 1}番${pbSel.label ? ` ${pbSel.label}` : ''}`;
            bar.querySelector('.hc-judge-who')._h = null;
            bar.querySelector('.hc-judge-who').innerHTML = `<b>${this.esc(nm)}</b><span>${this.esc(head.trim())}</span>`
                + (pbSel.answer ? `<em class="hc-judge-ans">正解：${this.esc(String(pbSel.answer).slice(0, 40))}</em>` : '');
            return;
        }
        const nameEl = document.querySelector('#console-answer-board > div:first-child');
        const who = nameEl && nameEl.children.length === 0 ? nameEl.textContent : '';
        const img = document.querySelector('#console-answer-board img');
        let txt = !img ? (document.querySelector('#console-answer-board > div:last-child')?.innerText || '').trim() : '';
        if (/口頭の解答を聞いて/.test(txt)) txt = '口頭の答えを聞いて判定';
        else if (/書いています/.test(txt)) txt = '書いています'; // 説明は付けない（「書いています（送ると解答ボー…」と切れた 2026-12-20 16時）
        // 多答の正解は上の一覧に並んでいるので、下には出さない
        const ansStr = !multi && S && S.getAnswerString ? String(S.getAnswerString(q) || '') : '';
        const whoEl = bar.querySelector('.hc-judge-who');
        const whoHtml = `<b>${this.esc(who || '解答')}</b>${!img && txt && txt !== who ? `<span>${this.esc(txt.slice(0, 40))}</span>` : ''}`
            + (ansStr ? `<em class="hc-judge-ans">正解：${this.esc(ansStr.slice(0, 40))}</em>` : '');
        if (whoEl._h !== whoHtml) { whoEl._h = whoHtml; whoEl.innerHTML = whoHtml; } // 同じ中身なら描き直さない
        // 解答ボードが下の帯か上の帯に隠れていたら、見える所まで画面を動かす（新しい答えが来た時だけ）
        const seen = board ? `${window.App.State.currentQIndex}|${who}|${img ? img.src.length : txt}` : '';
        if (board && seen !== this._boardSeen) requestAnimationFrame(() => this.showBoard());
        this._boardSeen = seen;
    },

    showBoard: function () {
        const b = document.getElementById('console-answer-board');
        const bar = document.querySelector('#host-control-view .studio-bottom-bar');
        const head = document.querySelector('#host-control-view .simple-studio-controls');
        if (!b || !bar || !head || !b.offsetParent) return;
        const r = b.getBoundingClientRect();
        const under = r.bottom + 8 - bar.getBoundingClientRect().top;
        const over = r.top - 8 - head.getBoundingClientRect().bottom;
        if (under > 0) window.scrollBy({ top: Math.min(under, Math.max(over, 0)), behavior: 'smooth' });
        else if (over < 0) window.scrollBy({ top: over, behavior: 'smooth' });
    },

    // 1人プレイの段 —「降りる・2つ消す・パス」を「1つ戻る」の並びに
    syncLadder: function () {
        const row = document.getElementById('hc-row');
        const S = this.S();
        if (!row || !S || !S.ladderControls) return;
        const html = S.ladderControls(true);
        let box = document.getElementById('hc-ladder');
        if (!box && !html) return;
        if (!box) { box = document.createElement('span'); box.id = 'hc-ladder'; box.style.display = 'contents'; row.appendChild(box); }
        if (box.dataset.h === html) return;
        box.dataset.h = html;
        box.innerHTML = html;
        box.querySelectorAll('[data-ladder]').forEach(b => { b.onclick = () => S.ladderAction(b.dataset.ladder); });
    },

    // ---------------------------------------------------------
    // 1つ戻る — 進行（setStep / goNext）と判定の前に、その時の状態を控える
    // ---------------------------------------------------------
    history: [],
    _depth: 0,
    _status: null,
    watchStatus: function () {
        const room = this.room();
        if (!room || this._watchRoom === room || !window.db) return;
        if (this._watchRoom) window.db.ref(`rooms/${this._watchRoom}/status`).off('value', this._statusCb);
        this._watchRoom = room;
        this.history = [];
        this._statusCb = (snap) => { const was = (this._status || {}).step; this._status = snap.val(); if ((this._status || {}).step !== was) this.paintPhase(); this.updatePlace && this.updatePlace(); this.syncPts(); };
        window.db.ref(`rooms/${room}/status`).on('value', this._statusCb);
    },
    STUDIO_KEYS: ['_sd', '_allCorrectDone', '_survivalCounted', '_survivalOutQ', '_clearedCount', 'buzzWinner', 'turnIndex', 'turnAdvancedThisQ', '_qWinners', '_qTries', '_grabTakes', '_wbWinners', 'revealedMultiIndices', '_nominatedId', '_dkStep', '_dkOver', '_turnTried', '_pclock', '_correctShown', '_answersOpened', '_poolRemaining', 'soloState', '_deskSelected', '_pb', '_hist', '_noteShownQ'],
    snapshot: function (label) {
        const S = this.S();
        if (!S || !this.room()) return;
        this.watchStatus();
        const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
        const studio = {};
        this.STUDIO_KEYS.forEach(k => { studio[k] = clone(S[k]); });
        this.history.push({
            label, at: Date.now(),
            qIndex: window.App.State.currentQIndex,
            step: S.currentStepId,
            players: clone(window.App.Data.players || {}),
            status: clone(this._status || {}),
            studio,
            timerRemain: S._timer ? S._timerRemaining() : null,
        });
        if (this.history.length > 30) this.history.shift();
        this.updateBack();
    },
    wrap: function (name, label) {
        const S = this.S();
        const orig = S && S[name];
        if (typeof orig !== 'function' || orig._hcWrapped) return;
        const self = this;
        const isJudge = !['setStep', 'goNext', 'showNote'].includes(name);
        const w = function () {
            // 判定のすぐ後に自動で進む進行（正解→結果発表など）は、判定と1つにまとめる
            const autoAfterJudge = !isJudge && self._lastJudgeAt && Date.now() - self._lastJudgeAt < 2500;
            // 控えるのに失敗しても、進行・判定は止めない
            if (self._depth === 0 && !self._restoring && !autoAfterJudge) {
                try {
                    self.snapshot(typeof label === 'function' ? label.apply(this, arguments) : label);
                    // 自動の判定は、戻したら答えも消して選び直してもらう — 答えが残ると、すぐまた同じ判定が走った（2026-12-21 試した人）
                    if (name === 'judgeBuzzAuto' && self.history.length) self.history[self.history.length - 1].clearAnswer = arguments[0];
                } catch (e) { console.warn('host_console snapshot', e); }
            }
            if (isJudge && self._depth === 0) self._lastJudgeAt = Date.now();
            self._depth++;
            try { return orig.apply(this, arguments); } finally { self._depth--; }
        };
        w._hcWrapped = true;
        S[name] = w;
    },
    back: function () {
        this._lastJudgeAt = 0;
        const S = this.S();
        const room = this.room();
        const h = this.history.pop();
        this.updateBack();
        if (!h || !S || !room) return;
        this._restoring = true;
        try {
            const sameQ = h.qIndex === window.App.State.currentQIndex, noteWas = S._noteShownQ;
            window.App.State.currentQIndex = h.qIndex;
            this.STUDIO_KEYS.forEach(k => { S[k] = h.studio[k] === undefined ? (k === 'buzzWinner' || k === '_nominatedId' ? null : S[k]) : h.studio[k]; });
            if (S._sdSync) S._sdSync(); // サドンデスに入る前・次の問題の前に戻る（ルールと見学の人）
            if (!sameQ || h.step !== S.currentStepId) {
                S.clearAnswerTimer();
                S.setStep(h.step);
            } else {
                S.clearAnswerTimer();
            }
            // 進行を入り直した後で、得点・解答・状態を控えた時点に戻す
            setTimeout(() => {
                const now = window.App.Data.players || {};
                const updates = {};
                Object.keys(now).forEach(pid => { if (h.players[pid]) updates[pid] = h.players[pid]; });
                // 控えた後に別の端末で戻った人は、今の持ち主のまま（前の持ち主に戻すと、その端末から答えられなくなる）
                Object.keys(updates).forEach(pid => { updates[pid] = Object.assign({}, updates[pid], { uid: now[pid].uid || null }); });
                if (h.clearAnswer && updates[h.clearAnswer]) updates[h.clearAnswer] = Object.assign({}, updates[h.clearAnswer], { lastAnswer: null, answerTime: null, lastResult: null });
                Object.keys(updates).forEach(pid => window.db.ref(`rooms/${room}/players/${pid}`).set(updates[pid]));
                const st = Object.assign({}, h.status);
                delete st.timer; delete st.answerTimer;
                delete st.finalFrom; // 最終結果で点を戻しても、発表した順位はそのまま（伏せ直さない）
                window.db.ref(`rooms/${room}/status`).update(st);
                if (S._timer && h.timerRemain !== null) {
                    S._timer.remainMs = h.timerRemain;
                    S._timer.startLocal = Date.now();
                    if (window.App.Flow.Grab.won(S)) S._timer.running = false; // 早い者勝ちで取られた後 — 流れは止めたまま
                    S._writeTimer(); S._armTimer();
                }
                // 早押しの解答者・順番の人の時計を、控えた時点の人で始め直す
                const who = h.status && h.status.currentAnswerer;
                if (who && [2, 3].includes(S.currentStepId)) {
                    S.startAnswerTimer(who);
                    // 早押しで誰かが答えている間は、問題の時計を止めたまま（ルール「押したら止める」）
                    if ((window.App.Data.currentConfig || {}).mode === 'buzz' && S._timerConf().pauseOnBuzz) S.pauseTimer();
                }
                if (S._deskPlayers && S.renderAnswerDesk) S.renderAnswerDesk(S._deskPlayers);
                if (S.syncNote && S._noteShownQ !== noteWas) S.syncNote(); // 解説を出す前へ
                // パネルの盤も、控えた時点に描き直す（始まる前まで戻したら盤を片づける）
                if (S._pb && S.pbRefresh) S.pbRefresh(); else if (S.renderPanelConsole) S.renderPanelConsole();
                S._dkStep = h.studio._dkStep || 0;
                window.App.DeckHost.restore(S);
                this._restoring = false;
                window.App.Ui.showToast(`「${h.label}」を取り消しました`);
            }, 60);
        } catch (e) {
            this._restoring = false;
            console.warn('host_console back', e);
        }
    },
    // 途中経過（得点・順位）— 自動では出さず、司会者が出したい時にこのボタンで（持ち主と決めた）
    //   出題中（解答受付・締め切り）は出さない。もう一度押すと元の画面に戻す。進行ボタンを押しても戻る
    _midOn: false,
    _midPrev: null,
    toggleMid: function () {
        const room = this.room();
        if (!room || !window.db) return;
        this.watchStatus();
        if (this._midOn) {
            window.db.ref(`rooms/${room}/status`).update({ step: this._midPrev || 'standby' });
            this._midOn = false;
        } else {
            const cur = (this._status || {}).step;
            this._midPrev = cur && cur !== 'intermediate_ranking' ? cur : 'standby';
            window.db.ref(`rooms/${room}/status`).update({ step: 'intermediate_ranking', rankGains: null, rankLabel: null });
            this._midOn = true;
        }
        this.updateMid();
    },
    // 遊ぶ場所（会場／スマホだけ）を出題の途中でも切り替える（モニターが急に映らなくなった時など）— 待合室の選択と同じ印
    togglePlace: function () {
        const room = this.room();
        if (!room || !window.db) return;
        this.watchStatus();
        const phone = this.isPhone();
        window.db.ref(`rooms/${room}/status`).update({ playMode: phone ? null : 'phone', playerMonitor: phone ? null : true });
        if (this._status) { this._status.playMode = phone ? null : 'phone'; this._status.playerMonitor = phone ? null : true; }
        window.App.Ui.showToast(phone ? 'モニターありに切り替えました' : 'スマホのみに切り替えました');
        this.updatePlace();
    },
    // 上の「…」の中身（下の並びから外したボタン。見えている物だけ）
    syncMenuOnly: function () {
        const phone = !!(window.App.Device && window.App.Device.isPhone());
        const view = document.getElementById('host-control-view');
        const set = (id, on) => document.getElementById(id)?.classList.toggle('hidden', !on);
        const S = this.S();
        if (view && !(S && S._pb)) view.classList.remove('pb-play', 'pb-open');
        // スマホは上の帯を1段にしたので、メニューに戻るは「…」の中（リハーサル・お試しは下の帯の「終える」）
        set('hc-exit', phone && !!this.room() && !window.__isTrial && !document.getElementById('test-nav') && !!document.getElementById('host-close-studio-btn-simple'));
        set('hc-mon-here', phone && !!document.querySelector('#unified-toggle-container [data-role="viewer"]'));
        set('hc-pb-end', !!(view && view.classList.contains('pb-play')));
        set('hc-sd-end', !!(S && S._sd)); // サドンデスを決めずにやめる
    },
    moreItems: function () {
        this.syncMenuOnly();
        return ['hc-sd-end', 'hc-pb-end', 'hc-mon-here', 'hc-mon-open-btn', 'hc-place', 'hc-switch', 'hc-exit', 'hc-test-end'].map(id => document.getElementById(id)).filter(b => b && !b.classList.contains('hidden'));
    },
    openMore: async function () {
        const items = this.moreItems();
        if (!items.length) return;
        const v = await window.App.Dialog.choose('', items.map((b, i) => ({ label: b.textContent, value: String(i), kind: /^(hc-test-end|hc-pb-end|hc-sd-end)$/.test(b.id) ? 'danger' : 'plain' })).concat([{ label: '閉じる', value: null, kind: 'cancel' }]), { title: 'メニュー', list: true });
        if (v !== null && items[+v]) items[+v].click();
    },
    updateMore: function () {
        const m = document.getElementById('hc-more');
        if (m) m.classList.toggle('hidden', !this.moreItems().length);
        const h = document.getElementById('hc-help');
        const L = window.App.HostLobby;
        if (h) h.classList.toggle('hidden', !this.room() || !(window.App.Data.studioQuestions || []).length || !!(L && L.isBefore && L.isBefore()));
    },
    isPhone: function () { const st = this._status || {}; return st.playMode === 'phone' || !!st.playerMonitor; },
    updatePlace: function () {
        const b = document.getElementById('hc-place');
        if (!b) return;
        const S = this.S();
        const started = !!(window.App.Data.studioQuestions || []).length && !(window.App.HostLobby && window.App.HostLobby.isBefore && window.App.HostLobby.isBefore());
        b.classList.toggle('hidden', !this.room() || !started || !S);
        this.phoneMonitor(started);
        b.textContent = this.isPhone() ? 'モニターありに切り替え' : 'スマホのみに切り替え';
        // 別のセットに切り替え — 出題が始まってから（待合室では「戻る」で選び直せる）。お試しでは出さない
        const sw = document.getElementById('hc-switch');
        if (sw) sw.classList.toggle('hidden', !this.room() || !started || !!window.__isTrial);
        // テスト（下の帯のモニター）・お試し・司会者なしの自動の時は出さない
        const mo = document.getElementById('hc-mon-open-btn');
        if (mo) mo.classList.toggle('hidden', !this.room() || !!window.__isTrial || !!window.__qcAutoHost || !!document.getElementById('test-nav'));
        this.updateMore();
    },

    updateMid: function (stepId) {
        const b = document.getElementById('hc-mid');
        const S = this.S();
        if (!b || !S) return;
        const st = stepId === undefined ? S.currentStepId : stepId;
        const playing = st === 2 || st === 3 || !!S._ng || !!S._pb;
        // 1問も終わっていない時（待合室など）は出さない — 見せる点がまだ無い
        const afterSome = (window.App.State.currentQIndex || 0) > 0 || st === 4 || st === 5;
        const ok = !!this.room() && (window.App.Data.studioQuestions || []).length > 0 && !playing && afterSome;
        b.classList.toggle('hidden', !ok && !this._midOn);
        b.textContent = this._midOn ? '途中経過を閉じる' : '途中経過を出す';
        b.classList.toggle('on', this._midOn);
    },

    updateBack: function () {
        const b = document.getElementById('hc-back');
        if (!b) return;
        const h = this.history[this.history.length - 1];
        b.disabled = !h;
        b.title = h ? `「${h.label}」の前に戻す` : '';
        // ボタンは「1つ戻る」だけ。何を取り消したかは押した後のお知らせで（「取り消す：問題を表示」が分かりにくかった・持ち主と決めた）
        b.textContent = '1つ戻る';
    },

    // ---------------------------------------------------------
    // 進み具合 —「第1問／全10問・解答受付中」と、進行ボタンで何が起きるか
    // ---------------------------------------------------------
    PHASE: { 0: '始まる前', 1: '番号を表示中', 2: '解答受付中', 3: '締め切り', 4: '解答・正解者を表示中', 5: '正解を表示中', 6: '判定中', 7: '結果' },
    // 上の帯の「今の様子」の言葉は、いつも phaseText の1か所から（前は締め切りや最終結果で、それぞれが直に書いていて、点を足した時などに前の言葉へ戻っていた 2027-01-02 持ち主「なおして」。見張りは dev/tests/phase_words.js）
    //   部屋の段（締め切り・受付の再開）が変わった時は、ここで言葉だけを描き直す
    paintPhase: function () {
        const S = this.S(), ph = document.querySelector('#studio-q-number-large .hc-phase');
        if (!S || !ph || typeof S.currentStepId !== 'number') return;
        const t = this.phaseText(S.currentStepId);
        if (ph.textContent !== t) ph.textContent = t;
    },
    updateProgress: function (stepId) {
        const el = document.getElementById('studio-q-number-large');
        const qs = window.App.Data.studioQuestions || [];
        if (el && (this.S() || {})._finalOn) { el.innerHTML = `<b>最終結果</b><span class="hc-phase">${this.phaseText(stepId)}</span>`; return; }
        if (!el || !qs.length) return;
        const i = (window.App.State.currentQIndex || 0) + 1;
        // 番号はどの形式もモニター・開始ボタンと同じ「第◯問」（host_studio.js qNo の1か所。前はパネルだけ「パネル1／2」で、モニターの「第7問」と違った 2027-01-01 持ち主）
        //   全部の数は2問以上の時だけ（1枚の盤で「第1問／全1問」と出ていた 2026-12-24 確認 40）。最初の番号を前のセットの続きにした時は「第11問／第11〜20問」
        const no = (k) => this.S().qNo(k), first = no(0);
        //   数えるのは本編だけ（同点用の問題は入れない）。サドンデスの間は名前だけで、数は出さない（sudden.js）
        const n = window.App.Sudden.main(qs, window.App.Data.currentConfig), sd = window.App.Sudden.title(qs, window.App.Data.currentConfig, i - 1);
        const of = n < 2 || sd ? '' : `<span class="hc-of">／${first > 1 ? `第${first}〜${no(n - 1)}問` : `全${n}問`}</span>`;
        const D = window.App.DeckHost;
        el.innerHTML = `${D.on() ? D.title(i - 1, qs.length) : `<b>${sd || `第${no(i - 1)}問`}</b>${of}`}<span class="hc-phase">${this.phaseText(stepId)}</span>`;
        this.paintShown(stepId);
    },
    // 問題・正解の見出しに「未公開／公開中」の札 — 番号を表示中なのに、司会者の画面の問題と正解が
    //   モニターに映っている気がした（2026-12-21 持ち主の報告）。司会者だけが見ている間は、札と少し暗い面で分ける
    paintShown: function (stepId) {
        const view = document.getElementById('host-control-view');
        if (!view) return;
        const S = this.S();
        const qOn = stepId >= 2;
        // 番号を表示中（第2問の前など）は、前の問題の「正解を表示した」印が残っていても未公開（前は第2問の番号の時に「公開中」と出ていた）
        //   正解の発表なしのスライドショーは、正解をモニターに出さないので未公開のまま
        const cOn = stepId >= 2 && (!!(S && S._correctShown) || stepId === 5 || stepId === 7) && !(S && S._slideNoReveal && S._slideNoReveal());
        // 一問一答の「読み上げ」— 問題文は画面に出ないので、札は「読み上げ」、文字は大きく（2026-12-22 持ち主と決めた）
        const curQ = (window.App.Data.studioQuestions || [])[window.App.State.currentQIndex || 0];
        const read = !!(S && S.readAloudOn && S.readAloudOn(curQ));
        [['console-card-question', qOn], ['console-card-correct', cOn]].forEach(([id, on]) => {
            const body = document.getElementById(id);
            const head = body && body.previousElementSibling;
            if (!head) return;
            let tag = head.querySelector('.hc-shown');
            if (!tag) { tag = document.createElement('span'); tag.className = 'hc-shown'; head.appendChild(tag); }
            const r = read && id === 'console-card-question';
            const wait = id === 'console-card-question' && stepId === 1 && !!(S && S.buzzWaits && S.buzzWaits(curQ));
            tag.textContent = wait ? '早押し 受付前' : r ? window.App.RuleEngine.ASK.read : on ? '公開中' : '未公開';
            tag.classList.toggle('on', on && !r);
            head.parentElement.classList.toggle('hc-secret', !on && !r);
            head.parentElement.classList.toggle('hc-read', r);
        });
        // フリーの「画面だけ」は、答える物も正解も無いので、正解と解答の欄を出さない
        view.classList.toggle('dk-only', window.App.DeckHost.on() && window.App.Deck.kind(curQ) === 'none');
        this.paintCover(stepId, curQ);
    },
    // 状態の札は、実際の様子に合わせる（正解者がいないのに「正解者を表示中」、数字予想が終わったのに「解答受付中」と出ていた）
    phaseText: function (stepId) {
        const S = this.S();
        const conf = window.App.Data.currentConfig || {};
        const players = Object.values(window.App.Data.players || {});
        if (S && S._finalOn) return '発表中';
        if (window.App.DeckHost.on() && window.App.DeckHost.phase(stepId)) return window.App.DeckHost.phase(stepId);
        if (S && S._ng && S._ng.finished) return '結果';
        if (S && S.noteShowing && S.noteShowing()) return '解説を表示中';
        if (S && S._pb && S._pb.finished) return S._pb.revealAll ? '答え合わせ' : 'パネル終了'; // 前は終えた後も「解答受付中」
        // パネルの途中は、今だれの番かで（前は指名待ちでも「解答受付中」2026-12-25 朝）
        if (S && S._pb && stepId === 2 && S.pbAnswerer) {
            if (S.pbAnswerer()) return S._pb.sel !== null && S._pb.sel !== undefined ? '解答中' : 'パネル選び';
            if (S.pbChooser && S.pbChooser()) return 'パネル選び';
            if (conf.mode === 'nominate') return '指名待ち';
        }
        // 締め切った後は、答えや点が動いても「締め切り」のまま
        if (stepId === 2 && (this._status || {}).step === 'closed') return '締め切り';
        // カードのドボンは、正解ではなく全部のカードを開く場面（前は「正解を表示中」2026-12-25 朝）
        if (stepId === 5 && S && S._isDoutQ && S._isDoutQ((window.App.Data.studioQuestions || [])[window.App.State.currentQIndex || 0])) return '結果';
        if (stepId === 4) {
            if (conf.mode === 'normal') return players.some(p => p && p.lastResult === 'win') ? '解答・正解者を表示中' : '解答オープン中';
            // 順番・指名は前の周の正解が消えているので、この問題の正解者の記録（_qWinners）も見る
            const dob = !!(S && S._winnersLabel && S._winnersLabel() !== '正解者を表示');
            return players.some(p => p && p.lastResult === 'win') || Object.keys((S && S._qWinners) || {}).length ? (dob ? 'セーフの人を表示中' : '正解者を表示中') : (dob ? 'セーフの人なし' : '正解者なし');
        }
        // 早押しは、解答者の早押しボタンが出ているかどうかを言う
        const bq = (window.App.Data.studioQuestions || [])[window.App.State.currentQIndex || 0];
        if (S && S.buzzWaits && S.buzzWaits(bq)) {
            if (stepId === 1) return '早押し 受付前';
            if (stepId === 2) return S.buzzWinner ? '解答中' : '早押し受付中';
        }
        if (stepId === 2 && conf.mode === 'normal') {
            const alive = players.filter(p => p && p.name && p.isAlive !== false && !p.sit);
            if (alive.length && alive.every(p => S._answered(p))) return '全員解答';
        }
        return this.PHASE[stepId] || '';
    },

    // ---------------------------------------------------------
    // 得点を直す（参加者リスト）・上位3人（スマホ）
    // ---------------------------------------------------------
    addScoreControls: function (players) {
        const grid = document.getElementById('console-participants-grid');
        if (!grid || !Array.isArray(players)) return;
        [...grid.children].forEach((card, i) => {
            const p = players[i];
            if (!p || card.querySelector('.hc-score')) return;
            const now = () => Number(((window.App.Data.players || {})[p.id] || {}).periodScore) || 0;
            const box = document.createElement('div');
            box.className = 'hc-score';
            // 真ん中は今の得点の欄。押してそのまま打てる（2026-12-31 持ち主「上下で押して変えるの大変すぎる」。前は「直す」から小窓）
            box.innerHTML = `<button type="button" data-d="-1">−1</button><input type="number" class="qc-num" inputmode="numeric" min="-999999" value="${now()}" aria-label="${this.esc(p.name || '---')} さんの得点" data-np-label="${this.esc(p.name || '---')}" data-np-unit="点"><button type="button" data-d="1">＋1</button>`;
            const inp = box.querySelector('input');
            const save = (next) => {
                const cur = now();
                if (next === cur) return;
                this.snapshot(`${p.name || '---'} さんの得点`);
                const diff = next - cur;
                const tot = Number(((window.App.Data.players || {})[p.id] || {}).totalScore) || 0;
                window.db.ref(`rooms/${this.room()}/players/${p.id}`).update({ periodScore: next, totalScore: tot + diff });
            };
            box.onclick = (e) => {
                e.stopPropagation(); // 行を押すと指名になるので、ここで止める
                const b = e.target.closest('button');
                if (b) save(now() + Number(b.dataset.d));
            };
            // 打っている間は一覧を描き直さない。離れてすぐ描き直すと、次に押した「＋1」が空振りするので少し待つ
            inp.onfocus = () => { grid._typing = inp; inp.select(); };
            inp.onblur = () => setTimeout(() => {
                if (grid._typing !== inp || document.activeElement === inp) return; // 続けて別の人の欄へ移った
                grid._typing = null;
                if (grid._late) this.S().renderParticipantsPage(grid._late);
            }, 250);
            inp.onchange = () => {
                const v = parseFloat(inp.value);
                if (isNaN(v)) inp.value = String(now()); else save(v); // 空のまま離れたら元の得点
            };
            inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); inp.blur(); } };
            card.appendChild(box);
        });
    },
    // ---------------------------------------------------------
    // その場の点 — 〇✕とは別に、選んだ人へ点を足す・引く（2026-12-28 持ち主）。点は司会者が数字で打つ（2027-01-01 持ち主「点の札も入力式にするから」）
    //   〇✕は正解の数を数えるだけ・点はここで（配点「司会が決める」）、または〇✕の点に足す（その場の点）
    //   名前は入った順（点の順だと〇のたびに並びが変わる）。最初は今の解答者を選んである
    //   打つ前は今の配点。打った数は残るので、続けて押せる。「司会が決める」は打ち直すまで、ほかの配点は次の問題で今の配点に戻る
    // ---------------------------------------------------------
    _ptsKey: function () { return (window.App.Data.currentConfig || {}).scoreType === 'host' ? 'set' : window.App.State.currentQIndex; },
    ptsTyped: function () { return this._ptsN && this._ptsN.key === this._ptsKey() ? this._ptsN.n : 0; },
    typePts: function (v) {
        const n = window.App.RuleEngine.hostNum(v);
        this._ptsN = n ? { n, key: this._ptsKey() } : null;
        this.syncPts();
    },
    ptsAuto: function () {
        const S = this.S() || {};
        const st = this._status || {};
        return (S._pb && S.pbAnswerer && S.pbAnswerer()) || S.buzzWinner || S._nominatedId || st.currentAnswerer || S._deskSelected || null;
    },
    syncPts: function () {
        const el = document.getElementById('hc-pts');
        if (!el) return;
        const RE = window.App.RuleEngine;
        const S = this.S();
        const step = S && S.currentStepId;
        const ps = Object.entries(window.App.Data.players || {}).filter(([, p]) => p && p.name);
        // 問題の間と最終結果（点を直すと、3つの画面の順位もすぐ変わる — host_studio.js _paintFinal）。待合室では出さない
        const on = ps.length && this.room() && typeof step === 'number' && step >= 1 && step <= 5;
        const auto = this.ptsAuto();
        if (on) {
            if (auto !== this._ptsAuto) { this._ptsAuto = auto; if (auto) this._ptsSel = auto; }
            if (!ps.some(([id]) => id === this._ptsSel)) this._ptsSel = auto && ps.some(([id]) => id === auto) ? auto : ps[0][0];
        }
        const typed = this.ptsTyped(), give = on ? window.App.RuleCard.chips(this._ptsSel, typed) : null; // 点は「？」と同じ中身から（今の問題・マス・段・その人の賭けた点）
        el.classList.toggle('hidden', !give);
        if (!give) return;
        const put = (c, html) => { const x = el.querySelector(c); if (x._h !== html) { x._h = html; x.innerHTML = html; } };
        const chip = (n) => `<button type="button" data-d="${n}" class="${n > 0 ? 'up' : 'down'}">${RE.chipText(n)}</button>`;
        put('.hc-pts-who', ps.map(([id, p]) => `<button type="button" data-who="${this.esc(id)}" class="${id === this._ptsSel ? 'on' : ''}">${this.esc(p.name)}</button>`).join(''));
        put('.hc-pts-own', give.more.map(chip).join(''));
        put('.hc-pts-pair', give.pair.map(chip).join(''));
        const num = el.querySelector('#hc-pts-n');
        num.placeholder = String(give.base[0]);
        if (num !== document.activeElement && window.App.NumPad._input !== num) num.value = typed || '';
    },
    givePts: function (pid, d) {
        const room = this.room();
        const p = (window.App.Data.players || {})[pid];
        if (!room || !p || !d) return;
        const RE = window.App.RuleEngine;
        const name = p.name || '---';
        this.snapshot(`${name} さんに${RE.chipText(d)}点`);
        window.db.ref(`rooms/${room}/players/${pid}`).once('value', snap => {
            const v = snap.val();
            if (!v) return;
            // ptsGift … 解答者のスマホに金の「+15点」を少しの間だけ（player.js plShowGift。モニターには出さない 2026-12-28 持ち主）
            snap.ref.update({ periodScore: (Number(v.periodScore) || 0) + d, totalScore: (Number(v.totalScore) || 0) + d, ptsGift: { d, at: Date.now() } });
        });
        // パネルの盤の横の点（この盤での点）にも入れる
        const S = this.S();
        const pb = S && S._pb;
        if (pb && !pb.revealAll) {
            if (!pb.pts) pb.pts = {};
            pb.pts[pid] = (pb.pts[pid] || 0) + d;
            if (!pb.colors) pb.colors = {};
            if (pb.colors[pid] === undefined && window.App.PanelBoard) pb.colors[pid] = window.App.PanelBoard.joinIndex(pid, Object.keys(pb.colors).length);
            if (S.pbPush) S.pbPush();
            if (S.renderPanelConsole) S.renderPanelConsole();
        }
        window.App.Ui.showToast(`${name} ${RE.chipText(d)}点`);
    },
    updateTop3: function (players) {
        const el = document.getElementById('hc-top3');
        if (!el) return;
        const conf = window.App.Data.currentConfig || {};
        const RE = window.App.RuleEngine;
        const list = RE.sortPlayers(Object.values(players || {}).filter(p => p && p.name), conf, 'periodScore');
        const S = this.S();
        if (S && typeof S.currentStepId === 'number') this.updateProgress(S.currentStepId); // 解答・判定が入ったら札も合わせる
        const show = list.length > 0 && S && S.currentStepId > 0;
        el.classList.toggle('hidden', !show);
        if (!show) return;
        const rks = RE.ranksOf(list, conf, 'periodScore'); // 同点は同じ順位（1・1・3）
        el.innerHTML = list.slice(0, 3).map((p, i) => `<span><i>${rks[i]}</i>${this.esc(p.name)}<b>${Number(p.periodScore) || 0}</b>${this.statusHtml(p, conf)}</span>`).join('') + (list.length > 3 ? `<em>ほか${list.length - 3}人</em>` : '');
    },
    // 名前の横の小さな札（✕の数・休み・リーチ・勝ち抜け・失格）
    statusHtml: function (p, conf) {
        const s = window.App.RuleEngine.statusOf(p, conf);
        const miss = s.missMax && s.miss ? `<em class="st-miss">✕${s.miss}/${s.missMax}</em>` : '';
        return miss + s.tags.map(t => `<em class="st-tag st-${t.k}">${t.t}</em>`).join('');
    },

    // ---------------------------------------------------------
    // 会場のモニター: このPCの別のタブ（プロジェクター・テレビの画面へ移して全画面）か、別の端末（QR・リンク）
    // ---------------------------------------------------------
    monitorUrl: function () { return `${location.origin}${location.pathname}?vcode=${encodeURIComponent(this.room() || '')}`; },
    openMonitorTab: function () {
        const room = this.room();
        if (!room) return;
        let w = null;
        try { w = window.open(this.monitorUrl(), `qc_monitor_${room}`); } catch (e) { w = null; }
        if (w) { try { w.focus(); } catch (e) { /* noop */ } try { const S = this.S(); if (S) S._monitorTabOpened = true; } catch (e) { /* noop */ } document.getElementById('hc-mon-open')?.remove(); }
        else window.App.Ui.showToast('ブラウザが新しいタブを止めています（アドレスバーの右で許可）');
    },
    monitorMenu: async function () {
        // 番号でつなぐ: 会場のPCで「会場のモニター」を開くと出る4けたを入れる（monitor_pair.js — 2026-12-26 持ち主と決めた）
        const wide = !!(window.App.Device && window.App.Device.isWide());
        const rows = [{ kind: 'row', icon: 'hash', label: '番号でつなぐ', value: 'pair' }];
        if (wide) rows.push({ kind: 'row', icon: 'monitor', label: '別のタブ', value: 'tab' });
        rows.push({ kind: 'row', icon: 'phone', label: '別の端末', value: 'share' });
        rows.push({ kind: 'cancel', label: '閉じる', value: null });
        const v = await window.App.Dialog.choose('', rows, { title: 'モニターを開く' });
        if (v === 'pair') { if (window.App.MonitorPair) window.App.MonitorPair.ask(); }
        else if (v === 'tab') this.openMonitorTab();
        else if (v === 'share') this.monitorShare();
    },
    monitorShare: function () {
        const D = window.App.Dialog;
        if (D && D.style) D.style();
        const L = window.App.HostLobby;
        const url = this.monitorUrl();
        const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
        const qr = L && L.qrSvg ? L.qrSvg(url) : '';
        const ov = document.createElement('div');
        ov.className = 'qd-ov';
        ov.innerHTML = `<div class="qd-box hc-mon-share" role="dialog" aria-modal="true">
            <p class="qd-title">モニター</p>
            ${qr ? `<div class="hc-mon-qr">${qr}</div>` : ''}
            <div class="hc-mon-url">${esc(url)}</div>
            <div class="qd-btns qd-col"><button type="button" class="qd-btn qd-ok">リンクをコピー</button><button type="button" class="qd-btn qd-cancel">閉じる</button></div>
        </div>`;
        const close = () => window.App.Sheet.hide(ov);
        ov.querySelector('.qd-ok').onclick = () => { if (L && L.copy) L.copy(url, 'モニターのリンクをコピーしました'); close(); };
        ov.querySelector('.qd-cancel').onclick = close;
        window.App.Sheet.show(ov, close);
    },

    // ---------------------------------------------------------
    // PC: モニターの縮小表示（別の端末のモニターと同じ画面）
    // ---------------------------------------------------------
    toggleMonitor: function () {
        const box = document.getElementById('hc-monitor');
        const frame = box && box.querySelector('.hc-monitor-frame');
        const btn = box && box.querySelector('[data-hc="mon"]');
        if (!frame) return;
        if (frame.firstChild) { frame.innerHTML = ''; box.classList.remove('on'); btn.textContent = '表示する'; this._monHidden = true; return; }
        const room = this.room();
        if (!room) return;
        const url = `${location.pathname}?vcode=${encodeURIComponent(room)}&mute=1`; // 司会者の PC の縮小表示では音を鳴らさない
        frame.innerHTML = `<iframe src="${url}" title="モニター" loading="lazy"></iframe>`;
        frame.dataset.room = room;
        box.classList.add('on');
        btn.textContent = '隠す';
        this._monHidden = false;
        this._monWanted = true;
    },
    // スマホのみ（モニターなし）の時は、幅の狭い司会者の画面にもモニターと同じ画面を上に出す（解答者と同じ。持ち主の指示）
    //   PC（2列）は今まで通りの縮小表示。音は解答者のスマホで鳴るので、ここでは鳴らさない
    phoneMonitor: function (started) {
        const box = document.getElementById('hc-monitor');
        const frame = box && box.querySelector('.hc-monitor-frame');
        if (!frame) return;
        const room = this.room();
        const on = !!(room && started && this.isPhone() && !(window.App.Device && window.App.Device.isWide()));
        if (!on) {
            if (box.classList.contains('pm')) {
                frame.innerHTML = ''; box.classList.remove('on', 'pm');
                // モニターありに戻した時は、ふつうの縮小表示に戻す（前は見出しだけで空のまま、ボタンも「隠す」のままだった 2026-12-23 朝）
                const btn = box.querySelector('[data-hc="mon"]');
                if (btn) btn.textContent = '表示する';
            }
            // 広い画面で、前に出していた縮小表示が空になっていたら付け直す（狭い幅でスマホのみ→モニターありに戻してから広げた時など）
            if (room && this._monWanted && !this._monHidden && !frame.firstChild && window.App.Device && window.App.Device.isWide()) this.toggleMonitor();
            return;
        }
        if (box.classList.contains('pm') && frame.firstChild && frame.dataset.room === room) return;
        const local = new URLSearchParams(location.search).has('local') ? 'local=1&' : '';
        frame.innerHTML = `<iframe src="${location.pathname}?${local}vcode=${encodeURIComponent(room)}&embed=1&mute=1" title="モニター" tabindex="-1"></iframe>`;
        frame.dataset.room = room;
        box.classList.add('on', 'pm');
    },
    // PC（幅の広い画面）は、最初からモニターの縮小表示を出す。部屋が変わったら新しい部屋に付け直す
    //   （前は毎回「表示する」を押す必要があり、閉じた部屋の「配信は終了しました」が残ることもあった）
    autoMonitor: function () {
        const box = document.getElementById('hc-monitor');
        const frame = box && box.querySelector('.hc-monitor-frame');
        if (!frame || window.App.isUnifiedMode || window.__isTrial || window.__qcAutoHost || !(window.App.Device && window.App.Device.isWide())) return;
        const room = this.room();
        if (!room) return;
        if (frame.firstChild && frame.dataset.room === room) return;
        if (frame.firstChild) { frame.innerHTML = ''; box.classList.remove('on'); }
        if (this._monHidden) return; // 自分で隠した時は出さない
        this.toggleMonitor();
    },
};

// App.Studio の関数を包む（読み込み順: host_studio.js の後）
(function hookHostConsole() {
    const S = window.App.Studio;
    const H = App.HostConsole;
    if (!S) return;
    const after = (name, fn) => {
        const orig = S[name];
        if (typeof orig !== 'function') return;
        S[name] = function () {
            const r = orig.apply(this, arguments);
            try { fn.apply(this, arguments); } catch (e) { console.warn('host_console', name, e); }
            return r;
        };
    };
    // 1つ戻る: 進行と判定の前に控える
    H.wrap('setStep', function (step) {
        if (step === 4) return ((window.App.Data.currentConfig || {}).mode === 'normal') ? '解答オープン' : (this._winnersLabel ? this._winnersLabel() : '正解者を表示');
        return ({ 1: '番号を表示', 2: window.App.DeckHost.on() ? '画面を表示' : '問題を表示', 3: '締め切り', 5: '正解を表示' })[step] || '進行';
    });
    H.wrap('goNext', () => (window.App.DeckHost.on() ? '次の画面へ' : '次の問題へ'));
    H.wrap('showNote', '解説を表示');
    H.wrap('judgeBuzz', function (ok) { return ok ? '〇の判定' : '✕の判定'; });
    H.wrap('judgeWrittenQueue', function (_, ok) { return ok ? '〇の判定' : '✕の判定'; });
    H.wrap('updatePlayerScore', function (_, ok) { return ok ? '〇の判定' : '✕の判定'; });
    // 択一・並べ替えなどの自動の判定 — 判定が答えや順番を書きかえる前に控える（後で控えると、戻しても✕と「順番の人なし」が残り、すぐ全員✕で締め切られた）
    H.wrap('judgeBuzzAuto', '自動の判定');
    H.wrap('toggleMultiAnswer', function () {
        const q = (window.App.Data.studioQuestions || [])[window.App.State.currentQIndex] || {};
        return /^assoc/.test(q.type || '') ? 'ヒントを開く' : '答えを開く';
    });
    // 新しいセットを読み込んだら控えは捨てる
    ['startRoom', 'quickStart', 'quickStartProg'].forEach(n => after(n, function () { H.history = []; H._ptsN = null; H.updateBack(); }));
    after('resetForNewRoom', function () { H._ptsN = null; }); // その場の点に打った数は、次のセットへ持ち越さない
    after('enterHostMode', function () { H.mount(); setTimeout(() => H.autoMonitor(), 300); });
    after('updateStudioStatus', function (stepId) { H.mount(); H.updateProgress(stepId); H.syncJudge(); H._midOn = false; H.updateMid(stepId); H.watchStatus(); H.syncPts(); setTimeout(() => H.updatePlace(), 300); });
    after('syncNote', function () { H.updateProgress(S.currentStepId); H._midOn = false; H.updateMid(S.currentStepId); });
    after('renderAnswerDesk', function () { H.mount(); H.syncJudge(); H.syncPts(); });
    after('renderUnifiedConsole', function () {
        const v = document.getElementById('host-control-view');
        if (v) v.classList.toggle('hc-hint-first', S.currentStepId === 2 && !!v.querySelector('.mans-hint-next'));
    });
    after('renderParticipantsPage', function (players) { H.addScoreControls(players); });
    after('updatePlayerList', function (players) { H.mount(); H.watchStatus(); H.updateTop3(players); H.syncPts(); });
    after('setupUnifiedToggle', function () { H.mount(); });
})();
