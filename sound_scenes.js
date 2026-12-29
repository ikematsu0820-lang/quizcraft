/* =========================================================
 * sound_scenes.js — 音を「場面」で決める（2026-12-22 持ち主と決めた「場面の並び」）
 *
 *   本番で音が鳴る場面を1つの表にまとめ、どの画面もここから鳴らす。
 *   音はセットごと（2026-12-29 持ち主「クイズセットごとに決めたい」）。値はセットのデザイン q.design[key]
 *       ''           … 選んでいない。sndOwn のあるセットは最初からある音（SCENES.def）。
 *                      sndOwn の無い前のセットは、前のアプリ全体の標準 sound_library/standard/<key>
 *                      （12/29 から変えられない。前のサウンド編集の音のまま）→ 最初からある音
 *       '@none'      … なし（鳴らさない）
 *       '@b:<名前>'  … 最初からある音（qc_sfx.js が作る音）
 *       'data:…'     … 上げた音（セットには音の中身が写る。'@img:N' は部屋の images から戻す）
 *   残りわずか・時間切れ: セットの値が空の時は、前の「秒読み音」スイッチ（timerTickSound）が
 *   オンのセットだけ標準を鳴らす（前のセットが急に鳴り出さないように）。
 *   上げた音の一覧と画面（サウンド編集・選ぶシート）は host_sound_library.js。
 * =======================================================*/
window.App = window.App || {};

App.Sound = {
    // 場面（並びがそのまま画面の並び）。where: m=モニター p=解答者のスマホ。def: 最初の音
    //   早押し・正解・不正解・残りわずか・時間切れの最初の音は道具の音（2026-12-25 持ち主「標準にして」）。
    //   早押しの最初の音 chime は12/22に持ち主が選んだピン・ポーン（5d）。名前もピン・ポーン（2026-12-25 持ち主「追加ではなくデフォルトに」）。
    //   第○問の最初の音は弦をかき鳴らす「ジャラーン」（2026-12-28 持ち主が選んだ）。鳴らさないセットはデザインで「なし」。
    //   第○問を出さない問題（スライドショーの正解の発表なしの2問目から等）は reveal_q_num を通らないので鳴らない。
    //   ほかの場面の最初の音はなし（2026-12-25 持ち主「今回作成してない音源はデフォルトから削除」）。
    //   セットやサウンド編集の標準で音を選んでいる時はそちらが優先なので、選んだ人の音は変わらない。
    SCENES: [
        { key: 'seQNum', label: '第○問', group: '1問の流れ', where: 'm', def: 'jaran' },
        { key: 'bgmThinking', label: '出題中', group: '1問の流れ', where: 'm', def: '', bgm: true },
        { key: 'seButton', label: '押した時', group: '1問の流れ', where: 'p', def: '' },
        { key: 'seBuzz', label: '早押し', group: '1問の流れ', where: 'm', def: 'chime' },
        { key: 'seFlip', label: '解答オープン', group: '1問の流れ', where: 'm', def: '' },
        { key: 'seCorrect', label: '正解', group: '判定', where: 'mp', def: 'bell' },
        { key: 'seWrong', label: '不正解', group: '判定', where: 'mp', def: 'buzzer' },
        { key: 'seTick', label: '残りわずか', group: '時間', where: 'm', def: 'kachi', timer: true },
        { key: 'seTimeUp', label: '時間切れ', group: '時間', where: 'm', def: 'longbuzz', timer: true },
        { key: 'seResult', label: '結果発表', group: '発表', where: 'm', def: '' },
        { key: 'seDrumroll', label: '順位の前', group: '発表', where: 'm', def: '' },
        { key: 'seFanfare', label: '優勝', group: '発表', where: 'm', def: '' },
    ],
    // 最初からある音（qc_sfx.js の名前 → 画面の名前）— 12/22 に作った道具の音の5つと、12/28 の第○問のジャラーン
    BUILTINS: [
        ['chime', 'ピン・ポーン'], ['bell', '電気ベル'], ['buzzer', '電気ブザー'], ['kachi', 'メトロノーム'], ['longbuzz', '長いブザー'], ['jaran', 'ジャラーン'],
    ],
    // 前に最初からあった合成の音（2026-12-25 外した）。保存したセットや標準に残っている時は、
    //   同じ役の道具の音に読み替える。役の合う音が無い物はなし
    OLD: { buzz: 'chime', correct: 'bell', wrong: 'buzzer', tick: 'kachi', timeup: 'longbuzz' },
    // 前の値を今の値に（最初からある音で、今の一覧に無い物）
    norm: function (v) {
        if (typeof v !== 'string' || !v.startsWith('@b:')) return v;
        const b = v.slice(3);
        if (this.BUILTINS.some(([n]) => n === b)) return v;
        return this.OLD[b] ? '@b:' + this.OLD[b] : '@none';
    },
    KEYS: null,

    // 前のアプリ全体の標準（sound_library/standard）— { key: { v, name } }。読むだけ（前のセットの引き継ぎ用）
    std: {},
    stdReady: false, // 標準を一度読み終えたか（まだなら前のセットを写さない）
    // 上げた音（サウンド編集を開く画面だけが読む）— [{ id, cat, name, data }]
    pool: [],

    scene: function (key) { return this.SCENES.find(s => s.key === key) || null; },
    builtinName: function (b) { const x = this.BUILTINS.find(([n]) => n === b); return x ? x[1] : b; },

    // 値 → 画面の名前
    nameOf: function (v) {
        v = this.norm(v);
        if (!v || v === '@none') return 'なし';
        if (v.startsWith('@b:')) return this.builtinName(v.slice(3));
        const it = this.pool.find(p => p.data === v);
        if (it) return it.name;
        const s = Object.values(this.std).find(x => x && x.v === v && x.name);
        return s ? s.name : '選んだ音';
    },

    // 最初からある音（場面の最初の音）
    defValue: function (key) {
        const sc = this.scene(key);
        return sc && sc.def ? '@b:' + sc.def : '@none';
    },
    // 前の標準の値（標準が無ければ最初からある音）
    stdValue: function (key) {
        const s = this.std[key];
        if (s && s.v) return this.norm(s.v);
        const sc = this.scene(key);
        return sc && sc.def ? '@b:' + sc.def : '@none';
    },

    // セットのデザインで、その場面に鳴る値。from: 'set'（選んだ）| 'def'（最初の音）| 'std'（前の標準）
    resolve: function (design, key) {
        const d = design || {};
        const sc = this.scene(key);
        let v = typeof d[key] === 'string' ? d[key] : '';
        if (v.startsWith('@img:')) return { v: '@none', from: 'set' }; // 部屋の images から戻るまで鳴らさない
        if (v) return { v: this.norm(v), from: 'set' };
        const from = d.sndOwn ? 'def' : 'std';
        if (sc && sc.timer && !d.timerTickSound) return { v: '@none', from };
        return { v: d.sndOwn ? this.defValue(key) : this.stdValue(key), from };
    },
    // 前のセット（sndOwn なし）に、前の標準の音を写してセットの音にする（鳴る音は変わらない）。
    //   新しいセットは最初から sndOwn（host_creator.js init）。写したら true
    own: function (design) {
        const d = design;
        if (!d || d.sndOwn || !this.stdReady) return false;
        this.SCENES.forEach(sc => {
            if (typeof d[sc.key] === 'string' && d[sc.key]) return;
            if (sc.timer && !d.timerTickSound) return; // 鳴らないまま
            const s = this.std[sc.key];
            if (s && s.v) d[sc.key] = this.norm(s.v);
        });
        d.sndOwn = 1;
        return true;
    },
    // 最初の音から変えた場面か（デザインのサウンドの金の行・数）
    changed: function (design, key) {
        const r = this.resolve(design, key);
        return r.from === 'set' && r.v !== this.defValue(key);
    },
    changedCount: function (design) { return this.KEYS.filter(k => this.changed(design, k)).length; },
    kind: function (v) {
        if (!v || v === '@none') return 'none';
        if (v.startsWith('@b:')) return 'builtin';
        return 'file';
    },
    on: function (design, key) { return this.kind(this.resolve(design, key).v) !== 'none'; },

    // ---- 鳴らす ----
    _buf: new Map(), // data → AudioBuffer（null はデコード中）
    decode: function (data) {
        if (!data || this.kind(data) !== 'file' || this._buf.has(data)) return;
        const X = App.Sfx;
        const ctx = X && X.ctx();
        if (!ctx) return;
        this._buf.set(data, null);
        fetch(data).then(r => r.arrayBuffer())
            .then(b => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
            .then(ab => this._buf.set(data, ab))
            .catch(() => this._buf.delete(data));
    },
    // 上げた音を1回鳴らす（vol 0〜1）。鳴らせたら true
    playFile: function (data, vol) {
        const X = App.Sfx;
        if (!data || (X && X.muted())) return false;
        const v = vol === undefined ? (X ? X.vol : 1) : vol;
        if (!(v > 0)) return true;
        const ctx = X && X.ctx();
        const buf = this._buf.get(data);
        if (ctx && buf) {
            try {
                if (ctx.state === 'suspended') ctx.resume().catch(() => {});
                const src = ctx.createBufferSource();
                src.buffer = buf;
                const g = ctx.createGain();
                g.gain.value = v;
                src.connect(g); g.connect(ctx.destination);
                src.start(0);
                return true;
            } catch (e) { /* 下へ */ }
        }
        try {
            const a = new Audio(data);
            a.volume = Math.max(0, Math.min(1, v));
            a.play().catch(() => {});
        } catch (e) { /* noop */ }
        this.decode(data);
        return true;
    },
    // 値をそのまま鳴らす（opts.last … 残りわずかの最後の1秒）
    playValue: function (v, opts = {}) {
        const k = this.kind(v);
        if (k === 'none') return false;
        if (k === 'builtin') return !!(App.Sfx && App.Sfx.play(v.slice(3), opts));
        return this.playFile(v, opts.vol);
    },
    // その場面の音を鳴らす
    play: function (design, key, opts = {}) {
        return this.playValue(this.resolve(design, key).v, opts);
    },
    // 問題の音を先に読んでおく
    preload: function (designs) {
        (designs || []).forEach(d => this.SCENES.forEach(s => { if (!s.bgm) this.decode(this.resolve(d, s.key).v); }));
    },

    // ---- 確かめに鳴らす（作る画面の ▶）— 1本だけ鳴らし、同じ ▶ をもう一度押すと止める ----
    _pvEl: null,
    _pvBtn: null,
    preview: function (v, btn) {
        if (!this._pvEl) {
            this._pvEl = new Audio();
            this._pvEl.addEventListener('ended', () => this._pvReset());
        }
        const el = this._pvEl;
        if (this._pvBtn === btn && !el.paused) { el.pause(); this._pvReset(); return; }
        this._pvReset();
        el.pause();
        const k = this.kind(v);
        if (k === 'builtin') { if (App.Sfx) App.Sfx.play(v.slice(3), { vol: 1 }); return; }
        if (k !== 'file') return;
        el.currentTime = 0;
        el.src = v;
        el.play().catch(() => {});
        this._pvBtn = btn;
        if (btn) btn.classList.add('is-playing');
    },
    _pvReset: function () {
        if (this._pvBtn) this._pvBtn.classList.remove('is-playing');
        this._pvBtn = null;
    },

    // ---- 前の標準を読む（どの画面も。前のセットを鳴らす・写すため）----
    _stdWatched: false,
    watchStd: function () {
        if (this._stdWatched || !window.db) return;
        this._stdWatched = true;
        window.db.ref('sound_library/standard').on('value', snap => {
            const val = snap.val() || {};
            const next = {};
            this.SCENES.forEach(s => {
                const x = val[s.key];
                if (x && typeof x.v === 'string') next[s.key] = { v: x.v, name: x.name || '' };
            });
            this.std = next;
            this.stdReady = true;
            Object.values(next).forEach(x => this.decode(x.v));
            document.dispatchEvent(new CustomEvent('qc-sound-std'));
        }, () => { this._stdWatched = false; });
    },
};
App.Sound.KEYS = App.Sound.SCENES.map(s => s.key);

// ログインが済んでから読む（データベースの決まりで、ログインしている人だけ読める）
((App.Auth && App.Auth.signedIn) ? App.Auth.signedIn() : Promise.resolve()).then(() => App.Sound.watchStd()).catch(() => {});
