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
 *   セットのデザインで音を選んでいる時はそちらが優先（player.js の playSound）。
 *   モニターの埋め込み（解答者のスマホの上・司会者の PC の縮小表示）では鳴らさない。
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
    muted: function () {
        try {
            const q = new URLSearchParams(location.search);
            return q.has('embed') || q.has('mute') || !!window.__embedMonitor;
        } catch (e) { return false; }
    },
    ctx: function () {
        if (this._ctx) return this._ctx;
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        try { this._ctx = new C(); } catch (e) { this._ctx = null; }
        return this._ctx;
    },
    // 最初のタップ・クリックで音を出せるようにする（ブラウザの決まり）
    unlock: function () {
        const c = this.ctx();
        if (c && c.state === 'suspended') c.resume().catch(() => {});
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
    _loading: {},
    _loadFile: function (name) {
        const url = this.FILES[name];
        const c = this.ctx();
        if (!url || !c || this._bufs[name] || this._loading[name]) return;
        this._loading[name] = true;
        fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
            .then(ab => new Promise((ok, ng) => c.decodeAudioData(ab, ok, ng)))
            .then(buf => { this._bufs[name] = buf; })
            .catch(() => { /* 読めない時は Audio で鳴らす */ })
            .finally(() => { this._loading[name] = false; });
    },
    loadFiles: function () { Object.keys(this.FILES).forEach(n => this._loadFile(n)); },
    _playFile: function (name, vol) {
        const c = this.ctx();
        const buf = this._bufs[name];
        if (c && buf) {
            if (c.state === 'suspended') c.resume().catch(() => {});
            const src = c.createBufferSource();
            src.buffer = buf;
            const g = c.createGain();
            g.gain.value = vol;
            src.connect(g); g.connect(c.destination);
            src.start(0);
            return true;
        }
        try {
            const a = new Audio(this.FILES[name]);
            a.volume = Math.max(0, Math.min(1, vol));
            a.play().catch(() => {});
        } catch (e) { /* noop */ }
        this._loadFile(name);
        return true;
    },

    play: function (name, opts = {}) {
        if (this.muted() || !this.FILES[name]) return false;
        const fv = opts.vol === undefined ? this.vol : opts.vol;
        if (!(fv > 0)) return true; // 音量0: 鳴らさない
        return this._playFile(name, fv * this.FILE_GAIN);
    },
};
['touchstart', 'touchend', 'mousedown', 'keydown'].forEach(ev =>
    document.addEventListener(ev, () => App.Sfx.unlock(), { capture: true, passive: true }));
