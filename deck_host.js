/* =========================================================
 * deck_host.js — 形式「フリー」の司会の進行（deck.js の続き。司会者・作る側だけが読む）
 *
 * 進行そのものは host_studio.js の段（タイトル → 出題 → 正解）のまま。ここで足すのは2つだけ。
 *   tune  … 画面が替わる時に、答え方（解答権）と点をその画面の物にする。部屋の設定にも書くので、解答者・モニターも同じ
 *   paint … 出題の段の進行ボタン: 順に出す物が残っている間は「次を出す」、無くなったら「正解を表示」か「次の画面へ」
 * 出した数（dkStep）は部屋の status に書く。モニターを開き直しても、「1つ戻る」でも、そこまで出た所に戻る。
 * =======================================================*/
window.App = window.App || {};

App.DeckHost = {
    on: function () { return App.Deck.on(App.Data.currentConfig); },
    q: function () { return (App.Data.studioQuestions || [])[App.State.currentQIndex || 0]; },
    room: (path) => window.db.ref(`rooms/${App.State.currentRoomId}/${path}`),

    // 段に入る時（host_studio.js setStep の最初）
    enter: function (S, stepId) {
        S._dkOver = false;
        if (!this.on()) return;
        if (stepId <= 2) S._dkStep = 0;
        const conf = App.Data.currentConfig, now = App.Deck.confFor(conf, this.q());
        if (now.mode === conf.mode && now.uniformPts === conf.uniformPts) return;
        const x = { mode: now.mode, uniformPts: now.uniformPts };
        Object.assign(conf, x);
        if (App.State.currentRoomId) this.room('config').update(x);
    },

    // 順に出す物を1つ出す
    next: function (S) {
        const n = (S._dkStep || 0) + 1;
        if (S.currentStepId !== 2 || n > App.Deck.steps(this.q())) return;
        if (App.HostConsole && App.HostConsole.snapshot) App.HostConsole.snapshot('次を出す');
        S._stepAt = Date.now(); // 続けて2度押して、飛ばさないように
        S._dkStep = n;
        this.room('status/dkStep').set(n);
        S.syncMainButton();
        if (App.HostConsole && App.HostConsole.updateProgress) App.HostConsole.updateProgress(2);
    },
    left: function (S) { return App.Deck.steps(this.q()) - (S._dkStep || 0); },

    // 出題の段の進行ボタン（host_studio.js syncMainButton の最初。どこから描き直されても、いつも同じ答えになる）
    paint: function (S, btn) {
        if (!btn || !this.on() || S.currentStepId !== 2 || S._dkOver) return; // 最後の画面のあとは、結果の発表のボタン
        const ask = App.Deck.kind(this.q()) !== 'none', more = this.left(S) > 0;
        const go = (t, fn) => { btn.textContent = t; btn.onclick = fn; btn.disabled = false; btn.classList.remove('action-ready', 'action-quiet'); btn.classList.add('action-next'); };
        const answer = S.asCorrect(() => S.setStep(5));
        if (more) go('次を出す', () => this.next(S));
        else if (ask) go('正解を表示', answer);
        else go(S._nextLabel(), () => S.goNext());
        const sub = document.getElementById('console-btn-open-answers'), name = '先に正解を表示', shown = !!sub && !sub.classList.contains('hidden') && sub.textContent === name;
        if (more && ask) { if (!shown) S.setOpenAnswersButton(answer, name); } else if (shown) S.setOpenAnswersButton(null);
    },

    // 「1つ戻る」のあと（host_console.js back）: 出した数を戻し、ボタンを描き直す
    restore: function (S) { if (this.on()) { this.room('status/dkStep').set(S._dkStep || 0); S.syncMainButton(); } },

    // 進み具合の言葉（司会者の上の帯）
    title: function (i, n) { return `<b>画面 ${i + 1}</b><span class="hc-of">／${n}</span>`; },
    phase: function (stepId) {
        const q = this.q(), n = App.Deck.steps(q), S = App.Studio;
        if (stepId !== 2) return null;
        const at = n ? `${S._dkStep || 0}／${n}` : '';
        return App.Deck.kind(q) === 'none' ? (at ? `表示中 ${at}` : '表示中') : null;
    },
};
