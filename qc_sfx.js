/* =========================================================
 * qc_sfx.js — 最初からある効果音（音のファイルを用意しなくても鳴る）
 *
 *   ブラウザの中で音を作って鳴らす（Web Audio）。持ち主と決めた最初の4つ＋正解音:
 *     buzz     … 早押しのピンポン（押した人が決まった時）
 *     correct  … 正解（ピンポンピンポン）
 *     wrong    … 不正解のブブー
 *     drumroll … 発表前のドラムロール（最終結果の順位を開く前）
 *     fanfare  … 最後のファンファーレ（1位の発表）
 *     flip     … 解答オープンのめくる音（D12）
 *     tick     … 残りわずかの秒読み（opts.last で最後の1秒の高い音）
 *     timeup   … 時間切れのブー
 *     click    … 押した時のクリック（解答者のスマホ）
 *   音のファイルで持つ道具の音（sfx/ の mp3。2026-12-22 持ち主と決めた。録音素材 CC0 と合成で作った）:
 *     chime    … 呼び鈴のチャイム（ピン・ポーン）
 *     bell     … 電気ベル（ジリリリン）
 *     buzzer   … 電気ブザー（ブッ・ブー）
 *     kachi    … メトロノームのカチ
 *     longbuzz … 長い電気ブザー（ブーーッ）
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

    // 音の部品: 決まった高さの音を t 秒後から d 秒
    _tone: function (c, out, freq, t, d, type, vol) {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(out);
        o.start(t); o.stop(t + d + 0.02);
    },
    _noise: function (c, out, t, d, vol) {
        const len = Math.max(1, Math.floor(c.sampleRate * d));
        const buf = c.createBuffer(1, len, c.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = c.createBufferSource();
        src.buffer = buf;
        const f = c.createBiquadFilter();
        f.type = 'bandpass'; f.frequency.value = 220; f.Q.value = 0.8;
        const g = c.createGain();
        g.gain.value = vol || 0.5;
        src.connect(f); f.connect(g); g.connect(out);
        src.start(t);
    },

    // 音のファイルで持つ道具の音 — 最初のタップで読み込み、次からはすぐ鳴らす
    FILES: { chime: 'sfx/chime.mp3?v=1', bell: 'sfx/bell.mp3?v=1', buzzer: 'sfx/buzzer.mp3?v=1', kachi: 'sfx/kachi.mp3?v=1', longbuzz: 'sfx/longbuzz.mp3?v=1' },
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
        if (this.muted()) return false;
        if (this.FILES[name]) {
            const fv = opts.vol === undefined ? this.vol : opts.vol;
            if (!(fv > 0)) return true; // 音量0: 鳴らさない
            return this._playFile(name, fv * this.FILE_GAIN);
        }
        const c = this.ctx();
        if (!c) return false;
        if (c.state === 'suspended') c.resume().catch(() => {});
        const vol = opts.vol === undefined ? this.vol : opts.vol;
        if (!(vol > 0)) return true; // 音量0: 鳴らさない
        const out = c.createGain();
        out.gain.value = 0.8 * vol;
        out.connect(c.destination);
        const t = c.currentTime + 0.02;
        if (name === 'buzz') {
            this._tone(c, out, 1318.5, t, 0.16, 'square', 0.18);
            this._tone(c, out, 1046.5, t + 0.15, 0.32, 'square', 0.18);
        } else if (name === 'correct') {
            [[1318.5, 0], [1046.5, 0.14], [1318.5, 0.36], [1046.5, 0.5]].forEach(([f, dt]) => this._tone(c, out, f, t + dt, 0.2, 'sine', 0.35));
        } else if (name === 'wrong') {
            this._tone(c, out, 130, t, 0.32, 'sawtooth', 0.22);
            this._tone(c, out, 123, t + 0.36, 0.5, 'sawtooth', 0.22);
        } else if (name === 'drumroll') {
            for (let i = 0; i < 36; i++) this._noise(c, out, t + i * 0.05, 0.06, 0.25 + i * 0.012);
            this._noise(c, out, t + 1.85, 0.35, 0.9);
            this._tone(c, out, 98, t + 1.85, 0.4, 'sine', 0.4);
        } else if (name === 'fanfare') {
            const n = [[523.3, 0, 0.14], [523.3, 0.16, 0.14], [523.3, 0.32, 0.14], [659.3, 0.48, 0.3], [784, 0.82, 0.18], [659.3, 1.02, 0.14], [784, 1.18, 0.9]];
            n.forEach(([f, dt, d]) => { this._tone(c, out, f, t + dt, d, 'triangle', 0.32); this._tone(c, out, f * 2, t + dt, d, 'sine', 0.08); });
        } else if (name === 'flip') {
            // 解答オープンのめくる音（紙をめくる「パサッ」）— D12
            const len = Math.floor(c.sampleRate * 0.12);
            const buf = c.createBuffer(1, len, c.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
            const src = c.createBufferSource();
            src.buffer = buf;
            const f = c.createBiquadFilter();
            f.type = 'highpass'; f.frequency.value = 1800;
            const g = c.createGain();
            g.gain.value = 0.5;
            src.connect(f); f.connect(g); g.connect(out);
            src.start(t);
            this._tone(c, out, 660, t + 0.02, 0.06, 'triangle', 0.06);
        } else if (name === 'tick') {
            this._tone(c, out, opts.last ? 1320 : 880, t, 0.12, 'square', 0.1);
        } else if (name === 'timeup') {
            this._tone(c, out, 220, t, 0.6, 'square', 0.1);
        } else if (name === 'click') {
            const o = c.createOscillator();
            const g = c.createGain();
            o.type = 'square';
            o.frequency.setValueAtTime(880, t);
            o.frequency.exponentialRampToValueAtTime(330, t + 0.09);
            g.gain.setValueAtTime(0.22, t);
            g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
            o.connect(g); g.connect(out);
            o.start(t); o.stop(t + 0.13);
        } else return false;
        return true;
    },
};
['touchstart', 'touchend', 'mousedown', 'keydown'].forEach(ev =>
    document.addEventListener(ev, () => App.Sfx.unlock(), { capture: true, passive: true }));
