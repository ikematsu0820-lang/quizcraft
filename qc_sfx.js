/* =========================================================
 * qc_sfx.js — 最初からある効果音（音のファイルを用意しなくても鳴る）
 *
 *   最初からある音は、音のファイルで持つ道具の音の5つ（sfx/ の mp3。2026-12-22 持ち主と決めた。録音素材 CC0 と合成で作った）:
 *     chime    … 呼び鈴のチャイム（ピン・ポーン）
 *     bell     … 電気ベル（ジリリリン）
 *     buzzer   … 電気ブザー（ブッ・ブー）
 *     kachi    … メトロノームのカチ
 *     longbuzz … 長い電気ブザー（ブーーッ）
 *     jaran    … 弦をかき鳴らす音（ジャラーン）。第○問の最初の音（2026-12-28 持ち主「じゃらん、みたいな音」→ 5を選んだ）
 *   前にブラウザの中で作っていた合成の音（ピンポン・ブブー・ドラムロールなど）は 2026-12-25 に外した
 *   （持ち主「今回作成してない音源はデフォルトから削除」）。前の値は sound_scenes.js の OLD で読み替える。
 *   2026-12-25 から、早押し・正解・不正解・残りわずか・時間切れの最初の音はこの5つ（sound_scenes.js の def）。
 *   どの場面でどれを鳴らすかは sound_scenes.js（App.Sound）が決める。
 *   音の出口もここだけ（2026-12-31）: buffer（効果音）と element（BGM など長い音）。どの画面のどの音も、必ずここを通す。
 *     ブラウザに止められたら blocked になり、qc-sound-gate を送る（モニターの「音を出す」は monitor_sound.js が出す）。
 *     止められた効果音はためない（前は、押した瞬間にたまった分が一度に鳴る作りだった）。
 *   モニターの埋め込み（解答者のスマホの上）では鳴らさない。司会者の PC の縮小表示は、ほかに鳴るモニターが無い時だけ（standIn）。
 * =======================================================*/
window.App = window.App || {};

App.Sfx = {
    _ctx: null,
    // 効果音の音量（0〜1）— セットのデザインの「効果音の音量」（D12。BGMの音量とは別）
    vol: 1,
    // デザイン（q.design）から音量を読む: sfxVol・bgmVol は 0〜100、空は100
    volOf: function (design, key) {
        const v = design && design[key];
        if (v === undefined || v === null || v === '') return 1;
        const n = Number(v);
        return isNaN(n) ? 1 : Math.max(0, Math.min(1, n / 100));
    },
    setFromDesign: function (design) { this.vol = this.volOf(design, 'sfxVol'); },
    standIn: false, // mute=1 の画面が、モニターの代わりに鳴らしている間（monitor_sound.js）
    muted: function () {
        try {
            const q = new URLSearchParams(location.search);
            return q.has('embed') || !!window.__embedMonitor || (q.has('mute') && !this.standIn);
        } catch (e) { return false; }
    },
    ctx: function () {
        if (this._ctx) return this._ctx;
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        try { this._ctx = new C(); } catch (e) { this._ctx = null; }
        if (this._ctx) this._ctx.onstatechange = () => { if (this.ready()) this.blocked = false; document.dispatchEvent(new CustomEvent('qc-sound-gate')); };
        return this._ctx;
    },
    // ブラウザに止められているか（止められた・鳴らせるようになった時に知らせる）
    blocked: false,
    _gate: function (on) {
        if (this.blocked === on) return;
        this.blocked = on;
        document.dispatchEvent(new CustomEvent('qc-sound-gate'));
    },
    WAIT: 400, // これだけ待っても鳴らせなければ、止められている
    // 音を出せる状態にしてから fn。止められていたら何も鳴らさず blocked に
    _open: function (fn) {
        const c = this.ctx();
        if (!c) return;
        if (c.state === 'running') { fn(c); return; }
        let done = false;
        const go = () => { if (done || c.state !== 'running') return; done = true; this._gate(false); fn(c); };
        try { const r = c.resume(); if (r && r.then) r.then(go, () => {}); } catch (e) { /* noop */ }
        setTimeout(() => { go(); if (!done) { done = true; this._gate(true); } }, this.WAIT);
    },
    // 今鳴らせるかを確かめるだけ（モニターを開いた時）
    probe: function () { if (!this.muted()) this._open(() => {}); },
    // 効果音: 読み終わった音を1回
    buffer: function (buf, vol) {
        this._open(c => {
            const src = c.createBufferSource();
            src.buffer = buf;
            const g = c.createGain();
            g.gain.value = vol;
            src.connect(g); g.connect(c.destination);
            src.start(0);
        });
    },
    // 長い音（BGM）・読み込めなかった音: <audio> で
    element: function (el) {
        let p = null;
        try { p = el.play(); } catch (e) { return; }
        if (p && p.catch) p.catch(err => { if (err && err.name === 'NotAllowedError') this._gate(true); });
    },
    // 読み込み中（Promise）なら、読み終わってから。1秒を過ぎたら場面がずれるので鳴らさない
    late: function (loading, url, vol) {
        const at = Date.now();
        loading.then(buf => { if (Date.now() - at < 1000) this.buffer(buf, vol); }, () => {
            const a = new Audio(url);
            a.volume = Math.max(0, Math.min(1, vol));
            this.element(a);
        });
    },
    // url の音を読む（音のファイルも上げた音も）
    fetchBuf: function (url) {
        const c = this.ctx();
        if (!c) return Promise.reject(new Error('no audio'));
        return fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error('sound ' + r.status)))
            .then(ab => new Promise((ok, ng) => c.decodeAudioData(ab, ok, ng)));
    },
    // 最初のタップ・クリックで音を出せるようにする（ブラウザの決まり）
    unlock: function () {
        const c = this.ctx();
        if (!c) return;
        if (c.state !== 'running') c.resume().catch(() => {}); // iPhone は電話などのあと 'interrupted' になる
        if (!this._woke) {
            // 無音を1回（iPhone は、押した時に1回鳴らすと次から押さなくても鳴る）
            try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); this._woke = true; } catch (e) { /* noop */ }
        }
        if (this.blocked && c.state === 'running') this._gate(false);
        this.loadFiles();
    },
    ready: function () {
        const c = this.ctx();
        return !!(c && c.state === 'running');
    },

    // 音のファイルで持つ道具の音 — 最初のタップで読み込み、次からはすぐ鳴らす
    FILES: { chime: 'sfx/chime.mp3?v=1', bell: 'sfx/bell.mp3?v=1', buzzer: 'sfx/buzzer.mp3?v=1', kachi: 'sfx/kachi.mp3?v=1', longbuzz: 'sfx/longbuzz.mp3?v=1', jaran: 'sfx/jaran.mp3?v=1' },
    // ファイルの音は大きく作ってあるので、合成の音とそろえて下げる
    FILE_GAIN: 0.45,
    _bufs: {},
    _loading: {}, // 名前 → 読み込み中の Promise
    _loadFile: function (name) {
        if (!this._loading[name]) {
            const p = this._loading[name] = this.fetchBuf(this.FILES[name]).then(buf => (this._bufs[name] = buf));
            p.catch(() => { delete this._loading[name]; });
        }
        return this._loading[name];
    },
    loadFiles: function () { Object.keys(this.FILES).forEach(n => this._loadFile(n)); },

    // 最初からある音を1回。鳴らす音があれば true（止められたかは blocked）
    play: function (name, opts = {}) {
        if (this.muted() || !this.FILES[name]) return false;
        const fv = opts.vol === undefined ? this.vol : opts.vol;
        if (!(fv > 0)) return true; // 音量0: 鳴らさない
        const v = fv * this.FILE_GAIN;
        if (this._bufs[name]) this.buffer(this._bufs[name], v);
        else this.late(this._loadFile(name), this.FILES[name], v);
        return true;
    },
};
['touchstart', 'touchend', 'mousedown', 'keydown'].forEach(ev =>
    document.addEventListener(ev, () => App.Sfx.unlock(), { capture: true, passive: true }));
