/* =========================================================
 * slide_flow.js — スライドショーを「司会者あり」で遊ぶ時の自動の進行（2026-12-19 持ち主の指示）
 *   司会者は「順番を確定する」「第1問 開始」だけ押す。あとは
 *   問題を表示 → 時間切れで締め切り（順番は〇か1周の時間切れ）→ 解答を表示 → 正解を表示 → 次の問題 … と自動で進む。
 *   最終結果は司会者が押す。止める／再開は上の小さな並びの「自動で進行中」から（「1つ戻る」でも止まる）。
 *   司会者なし（auto_host.js）の時は動かない。
 *   押さなくても進むことが分かるように、待っている間は進行ボタン（とリハーサルの写し）が左から塗られていく
 *   （「次の問題へ」で止まって見えた — 2026-12-25 持ち主のタイムショック風の試し）。間も詰めた
 * ========================================================= */
window.App = window.App || {};

App.SlideFlow = {
    // 正解の発表は少し見せる（すぐ次へ飛んだ — テスター69）。ボタンが塗られていくので、前の5秒より短くても飛んだ感じにはならない
    //   解答の表示（4）は、だれも答えていなければすぐ正解へ
    WAIT: { 1: 1200, 2: 800, 4: 2500, 5: 3500 },
    WAIT_NO_ANSWER: 1000,
    WAIT_FIRST: 3000,
    paused: false,
    _t: null,
    _last: { key: null, at: 0 },

    on: function () {
        const conf = (window.App.Data && window.App.Data.currentConfig) || {};
        if (!conf.slideshow || (window.App.AutoHost && window.App.AutoHost.active)) return false;
        const hv = document.getElementById('host-control-view');
        return !!(hv && !hv.classList.contains('hidden') && window.App.State && window.App.State.currentRoomId);
    },
    ensure: function () {
        if (this._t) return;
        this._t = setInterval(() => { try { this.tick(); } catch (e) { /* noop */ } }, 400);
    },
    main: function () { return document.getElementById('console-btn-phase-main'); },

    renderToggle: function (show) {
        let el = document.getElementById('slide-flow-toggle');
        if (!show) { if (el) el.remove(); return; }
        const main = this.main();
        if (!main) return;
        if (!el) {
            el = document.createElement('button');
            el.type = 'button';
            el.id = 'slide-flow-toggle';
            el.className = 'slide-flow-toggle';
            el.onclick = () => { this.paused = !this.paused; this._last = { key: null, at: Date.now() }; this.renderToggle(true); };
        }
        // 上の小さな並び（1つ戻るの並び）の右に。下の帯は進行ボタン1つにする（2026-12-28 持ち主「迷わないボタン」— 前は進行ボタンの下で、PCでは高さ26px）
        const row = document.getElementById('hc-row');
        if (row) { if (el.parentNode !== row) row.appendChild(el); }
        else if (el.previousElementSibling !== main) main.insertAdjacentElement('afterend', el);
        const t = this.paused ? '自動 停止中・再開' : '自動で進行中・止める';
        if (el.textContent !== t) el.textContent = t;
        el.classList.toggle('on', !this.paused);
    },

    tick: function () {
        const S = window.App.Studio;
        if (!this.on() || !S) { this.renderToggle(false); this.mark(null); return; }
        const btn = this.main();
        if (!btn) return;
        const step = S.currentStepId;
        const label = (btn.textContent || '').trim();
        // 始める前（順番の確定・第1問 開始）と最終結果は司会者が押す
        const started = step >= 1 || (window.App.State.currentQIndex || 0) > 0;
        // 最終結果からは司会者が押すので、「自動で進行中・止める」の帯も消す（前は最後まで残った 2026-12-26 朝）
        const toEnd = /最終結果|発表（|終える/.test(label);
        this.renderToggle(started && !toEnd);
        if (!started || this.paused) { this.mark(null); return; }
        if (toEnd) { this.mark(null); return; }
        const key = `${window.App.State.currentQIndex}:${step}:${label}`;
        if (key !== this._last.key) this._last = { key, at: Date.now() };
        if (step === 2) {
            // 受付中は締め切りまで待つ（時間切れ・全員が答える。順番は〇か1周の時間切れで正解発表へ進む）
            const st = this._status || {};
            if (st.step !== 'closed') { this.watch(); this.mark(null); return; }
            // 締め切ってから少し置く（前は受付の長さに食われて、締め切りと同時に解答を開いていた）
            if (this._closedKey !== key) { this._closedKey = key; this._last.at = Date.now(); }
        }
        // 確かめの窓が出ている間は待つ（司会者が答える）
        const dlg = document.querySelector('.qd-ok');
        if (dlg && dlg.offsetParent) { this.mark(null); this._last.at = Date.now(); return; }
        if (btn.disabled || btn.classList.contains('hidden') || !btn.offsetParent) { this.mark(null); return; }
        // 最初の問題の前（第1問）は少し長く — 始める前に解答者の画面へ移る間（リハーサルで入ってすぐ始まった 2026-12-25 持ち主）
        const wait = S.noteShowing && S.noteShowing() ? window.App.Reveal.noteMs((window.App.Data.studioQuestions || [])[window.App.State.currentQIndex]) // 解説を読み終わるまで
            : step === 1 && !(window.App.State.currentQIndex || 0) ? this.WAIT_FIRST
            : step === 2 && window.App.Flow.Grab.won(S) ? window.App.Flow.Grab.HOLD + this.WAIT[2] // 早い者勝ち: 取った人を見せてから
            : step === 4 && !this.anyAnswer() ? this.WAIT_NO_ANSWER : (this.WAIT[step] || 2500);
        this.mark(key, wait);
        if (Date.now() - this._last.at < wait) return;
        this._last.at = Date.now() + 600;
        this.mark(null);
        btn.click();
    },

    // この問題で、だれか答えたか
    anyAnswer: function () {
        return Object.values((window.App.Data && window.App.Data.players) || {})
            .some(p => p && p.lastAnswer !== null && p.lastAnswer !== undefined && p.lastAnswer !== '');
    },

    // 進行ボタンを、次へ進むまでの間に左から塗る（key が変わったら塗り直す。null で消す）
    //   リハーサルの写し（host_core.js の #test-mainbar）は、出ている時に、残りの時間で塗る
    mark: function (key, wait) {
        [this.main(), document.querySelector('#test-mainbar .tn-main')].forEach(el => {
            if (!el) return;
            if (!key) {
                if (el._sfKey) { el._sfKey = null; el.classList.remove('sf-run'); }
                return;
            }
            if (el._sfKey === key || !el.offsetParent) return;
            el._sfKey = key;
            el.classList.remove('sf-run');
            el.style.setProperty('--sf-ms', Math.max(0, wait - (Date.now() - this._last.at)) + 'ms');
            void el.offsetWidth; // 塗りを最初から
            el.classList.add('sf-run');
        });
    },

    watch: function () {
        const code = window.App.State.currentRoomId;
        if (this._ref && this._code === code) return;
        if (this._ref) this._ref.off('value', this._cb);
        this._code = code;
        this._status = {};
        this._ref = window.db.ref(`rooms/${code}/status`);
        this._cb = this._ref.on('value', s => { this._status = s.val() || {}; });
    }
};
App.SlideFlow.ensure();
// 「1つ戻る」を押したら自動の進行は止める（戻した直後にまた進めてしまわない）
document.addEventListener('click', (e) => {
    const t = e.target && e.target.closest && e.target.closest('#hc-back');
    if (t && App.SlideFlow.on()) { App.SlideFlow.paused = true; App.SlideFlow.renderToggle(true); }
}, true);
