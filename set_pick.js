/* =========================================================
 * set_pick.js — 保存したセットの一覧で何個か選び、中の問題をまとめて別のセットへコピー・フォルダへ
 *
 *   「並び順」の右の「選ぶ」→ 行の左の丸 → 下の「フォルダに入れる」「別のセットへ」（2026-12-31 持ち主「セットを複数選択して、他のセットに写せるような」→ 6つとも「はい」）
 *   コピーだけ。選んだセットには書き込まない。写す先は今の問題の最後に足すだけ（足し方は set_send.js plan、写す先の選び方は set_merge.js pickList）。
 *   写す先の一番上は「新しいセット」— ルールとデザインは、一覧で一番上の選んだセットと同じ。入れるのは開いているフォルダ。
 *   中身と一覧の札は1回の書き込みで一緒に送る（途中で切れても、半分だけ写ることはない）。終わったら6秒「元に戻す」。
 *   違う形式を混ぜた時・1セットで1つの遊び（パネルなど）は、「別のセットへ」の場所に理由だけ出す。フォルダには入れられる。
 *   フォルダを移っても、選んだ物はそのまま。
 * =======================================================*/

window.App = window.App || {};

App.SetPick = {
    on: false,
    keys: [],
    _dest: null,
    _run: 0,        // 写している最中の番号（閉じたら進めて、読み終わっても書き込まない）
    MAX: 14 * 1024 * 1024, // 1回で送れる大きさ（Firebase は16MBまで）

    D: function () { return window.App.Dashboard; },
    M: function () { return window.App.SetMerge; },
    esc: function (t) { return this.M().esc(t); },
    view: function () { return document.getElementById('saved-items-view'); },

    toggle: function () { this.on = !this.on; this.keys = []; this.D().runFilter(); },
    stop: function () { this.reset(); this.D().runFilter(); },
    reset: function () { this.on = false; this.keys = []; },

    // 選んだセット（一覧の今の並びの順。消えた物は外す）
    sets: function () {
        const all = this.D().setsData || [];
        return this.keys.map(k => all.find(it => it.key === k)).filter(Boolean).sort(this.D()._setCmp());
    },
    count: function (sets) { return sets.reduce((n, it) => n + (it.qCount || 0), 0); },
    label: function (sets) { return sets.length ? `${sets.length}セット・${this.count(sets)}問` : '0セット'; },

    // 一覧の札から、問題を受け渡しできる形式か（空なら受け渡しできない）
    familyOf: function (it) {
        const M = this.M();
        const f = M.fmtOf(it);
        if (M.QA_FORMATS.includes(f)) return 'free';
        const fam = Object.keys(M.FORMAT_OF).find(k => M.FORMAT_OF[k] === f && M.accepts(k, it));
        return fam && f !== 'パネル' ? fam : '';
    },
    // 選んだ物を1つのセットに入れられるか → { fam } か { why }
    judge: function (sets) {
        const full = sets.filter(it => it.qCount);
        if (!full.length) return { why: '0問' };
        const fams = [...new Set(full.map(it => this.familyOf(it)))];
        if (fams.length > 1) return { why: '違う形式あり' };
        return fams[0] ? { fam: fams[0] } : { why: `${this.M().fmtOf(full[0]) || 'この形式'}はフォルダだけ` };
    },

    // 一覧の1行（host_core.js runFilter から）。key が無い行（番組）は選べない
    row: function (div, key) {
        div.querySelector('.item-del')?.remove();
        div.querySelector('.item-slide').insertAdjacentHTML('afterbegin', `<i class="ss-dot${key ? '' : ' sp-no'}">${window.App.Icons.svg('check')}</i>`);
        if (!key) return;
        const paint = () => {
            const sel = this.keys.includes(key);
            div.classList.toggle('sp-sel', sel);
            div.setAttribute('aria-checked', sel);
        };
        div.setAttribute('role', 'checkbox');
        div.onclick = () => {
            const i = this.keys.indexOf(key);
            if (i >= 0) this.keys.splice(i, 1); else this.keys.push(key);
            paint();
            this.sync();
        };
        paint();
    },

    // 選んだ数と下のボタン（一覧を描き直した時と、選ぶたび）
    sync: function () {
        const view = this.view();
        if (!view) return;
        view.classList.toggle('sp-on', this.on);
        let bar = document.getElementById('sp-bar');
        if (!this.on) { if (bar) bar.remove(); return; }
        const sets = this.sets();
        this.keys = sets.map(it => it.key);
        const n = view.querySelector('.sp-n');
        if (n) n.textContent = this.label(sets);
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'sp-bar';
            view.appendChild(bar);
        }
        bar.classList.toggle('sp-0', !sets.length);
        const j = this.judge(sets);
        bar.innerHTML = `<button type="button" class="sp-fold">フォルダに入れる</button>${j.fam || !sets.length ? '<button type="button" class="sp-go">別のセットへ</button>' : `<span class="sp-why">${this.esc(j.why)}</span>`}`;
        bar.querySelector('.sp-fold').onclick = async () => { if (await this.D().pickFolder(this.keys.slice())) this.stop(); };
        const go = bar.querySelector('.sp-go');
        if (go) go.onclick = () => this.openDest();
    },

    // 写す先を選ぶ（問題を1問ずつ送る時と同じ画面）
    openDest: async function () {
        const M = this.M(), D = this.D();
        const sets = this.sets();
        const { fam } = this.judge(sets);
        if (!fam) return;
        // 前のパネルのセットは、盤の形を読んでから（一問一答を入れられるか）
        if (fam === 'free') await M.readForms(window.App.State.currentShowId, Object.fromEntries((D.setsData || []).map(it => [it.key, it])));
        if (!this.on || document.querySelector('#sm-overlay:not(.sh-out)')) return;
        const list = (D.setsData || []).filter(it => !this.keys.includes(it.key) && M.canSend(fam, it))
            .map(it => [it.key, it]).sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
        let src = null;
        const picked = () => (src = src || this.read(sets.map(it => it.key)).then(ss => ss.flatMap(s => this.qsOf(s)))); // 入らない数・写らない物を出す時だけ読む
        const ov = M.overlay(`<span class="ps-format">${this.label(sets)}</span>別のセットへ`, '');
        ov.classList.add('ss-overlay');
        this._dest = null;
        const body = ov.querySelector('.sm-body');
        const pl = M.pickList(body, list, {
            start: D._folder || '',
            recentKey: 'qc_send_recent',
            selected: () => this._dest,
            onPick: (key) => pick(key),
            top: `<button type="button" class="sp-new">${window.App.Icons.svg('plus', 18)}<span>新しいセット</span></button>`,
            foot: '<div class="sm-foot ss-foot sp-wait"><p class="ss-note" hidden></p><button type="button" class="sm-go ss-go">コピー</button></div>',
        });
        const foot = body.querySelector('.ss-foot'), go = body.querySelector('.ss-go'), nw = body.querySelector('.sp-new');
        const pick = (key) => {
            if (this._busy) return;
            this._dest = key;
            pl.paint();
            nw.classList.toggle('on', key === 'new');
            foot.classList.remove('sp-wait');
            const it = list.find(([k]) => k === key);
            go.textContent = it ? `${it[1].title || '名前なし'}にコピー` : '新しいセットにコピー';
            body.querySelector('.sm-set.on')?.scrollIntoView({ block: 'nearest' });
            const old = body.querySelector('.ss-note'), note = old.cloneNode(false); // 前に選んだ先の分があとから届いても出さない
            note.hidden = true;
            old.replaceWith(note);
            window.App.SetSend.cellNote(note, it, picked);
        };
        nw.onclick = () => pick('new');
        go.onclick = async () => {
            if (this._busy || !this._dest) return;
            let title = '';
            if (this._dest === 'new') {
                title = ((await window.App.Dialog.prompt('新しいセットの名前')) || '').trim();
                if (!title) return;
            }
            this.copy(sets.map(it => it.key), fam, this._dest, title, go, ov);
        };
    },

    // 選んだセットの中身（写真の参照 @img:N は元のセットの番号なので、写真そのものに戻してから渡す — 写す先で違う写真になっていた 2026-12-31）
    read: function (keys) {
        const showId = window.App.State.currentShowId;
        return Promise.all(keys.map(k => window.db.ref(`saved_sets/${showId}/${k}`).once('value').then(s => s.val())));
    },
    qsOf: function (s) {
        const qs = (Array.isArray(s.questions) ? s.questions : Object.values(s.questions || {})).filter(Boolean);
        return window.App.SetImages ? window.App.SetImages.unpack(qs, s.images) : qs;
    },
    // 保存先と同じ形（順番・空の値は数えない）で比べる
    canon: function (v) {
        if (!v || typeof v !== 'object') return v;
        const o = {};
        Object.keys(v).sort().forEach(k => { const x = this.canon(v[k]); if (x !== undefined && x !== null && !(typeof x === 'object' && !Object.keys(x).length)) o[k] = x; });
        return o;
    },

    // まとめてコピー。選んだセットは読むだけ
    copy: async function (keys, fam, dest, title, go, ov) {
        const M = this.M(), D = this.D(), S = window.App.SetSend, toast = (t) => window.App.Ui.showToast(t);
        if (this._busy) return;
        const showId = window.App.State.currentShowId;
        const run = ++this._run;
        const label = go ? go.textContent : '';
        const alive = () => run === this._run && (!ov || ov.isConnected);
        const get = (path) => window.db.ref(path).once('value').then(s => s.val());
        this._busy = true;
        if (go) { go.disabled = true; go.textContent = 'コピー中…'; }
        const t0 = Date.now();
        const slow = setInterval(() => toast(`コピー中… ${Math.round((Date.now() - t0) / 1000)}秒`), 4000);
        // 読んでいる間に閉じたら、書き込まずに終わる（次をすぐ始められる）
        const shut = setInterval(() => { if (!alive()) end(); }, 200);
        let ended = false;
        const end = () => {
            if (ended) return;
            ended = true;
            clearInterval(slow); clearInterval(shut);
            this._busy = false;
            if (go) { go.disabled = false; go.textContent = label; }
        };
        try {
            const src = await this.read(keys);
            const isNew = dest === 'new';
            const item0 = isNew ? null : await get(`saved_sets/${showId}/${dest}`);
            if (!alive() || ended) return;
            if (src.some(s => !s) || (!isNew && !item0)) { toast('セットが見つかりません'); D.loadItems(); return; }
            const qsOf = (s) => (Array.isArray(s.questions) ? s.questions : Object.values(s.questions || {})).filter(Boolean);
            const picked = src.flatMap(s => this.qsOf(s || {}));
            const wrong = src.find(s => qsOf(s).some(q => M.family(q) !== fam));
            if (!picked.length || wrong) { toast(wrong ? `「${wrong.title || '名前なし'}」は形式が違うので写せません` : '0問'); return; }

            const key = isNew ? window.db.ref(`saved_sets/${showId}`).push().key : dest;
            const at = `saved_sets/${showId}/${key}`, metaAt = `saved_sets_meta/${showId}/${key}`;
            const oldMeta = isNew ? null : await get(metaAt);
            if (!alive() || ended) return;
            const now = Date.now();
            let plan, up = {};
            if (isNew) {
                // 1問目が決める見た目（写真の参照 @img:N も）とルールは、一番上の選んだセットから
                const base = src.find(s => qsOf(s).length);
                plan = S.plan(Object.assign({}, base, { questions: [qsOf(base)[0]] }), picked, fam);
                const set = { title, questions: plan.added, createdAt: now, updatedAt: now };
                ['config', 'design', 'images', 'formType'].forEach(k => { if (base[k] !== undefined && base[k] !== null) set[k] = base[k]; });
                if (D._folder) set.folder = D._folder;
                up[at] = set;
                up[metaAt] = D.buildSetMeta(set);
            } else {
                plan = S.plan(item0, picked, fam);
                if (plan.wrong) { toast(`形式が違うので写せません（${plan.wrong}）`); return; }
                if (!plan.put) { toast('空きのマスがありません'); return; }
                Object.keys(plan.up).forEach(p => { up[`${at}/${p}`] = plan.up[p]; });
                up[`${at}/updatedAt`] = firebase.database.ServerValue.TIMESTAMP;
                const m = D.buildSetMeta(Object.assign({}, item0, { questions: plan.all }));
                ['qCount', 'bad', 'size', 'countLabel', 'format', 'typeCat', 'panel'].forEach(k => { if (m[k] !== undefined) up[`${metaAt}/${k}`] = m[k]; });
            }
            if (D.dataSize(up) > this.MAX) { toast(`${D.formatSize(D.dataSize(up))}は大きすぎて一度に写せません`); return; }
            // つながっていない時は送らない（あとでつながった時に、知らないうちに写るのを防ぐ）
            if ((await get('.info/connected')) === false) { toast('通信が切れています'); return; }
            if (!alive() || ended) return;
            clearInterval(shut); // ここから先は、閉じても最後まで写す
            await window.db.ref().update(up);
            if (!isNew) M.remember('qc_send_recent', key);
            const n = plan.put;
            if (ov && ov.isConnected) M.close();
            this._dest = null; // しまう動きの間に続けて押しても、もう一度写さない
            this.reset();
            D.loadItems();
            D._undoBar(`${n}問をコピー${plan.left.length ? `・残り${plan.left.length}問` : ''}`, () => this.undo(at, metaAt, isNew, plan, item0, oldMeta).catch(e => { console.error('set_pick undo', e); toast(`元に戻せませんでした（${(e && (e.code || e.message)) || e}）`); }));
        } catch (e) {
            console.error('set_pick', e);
            if (alive()) toast(`コピーできませんでした（${(e && (e.code || e.message)) || e}）`);
        } finally {
            end();
        }
    },

    // 元に戻す — 足した問題だけを外す（新しいセットは消す）。その間にほかの端末で直していたら触らない
    undo: async function (at, metaAt, isNew, plan, item0, oldMeta) {
        const D = this.D();
        const now = (await window.db.ref(`${at}/questions`).once('value')).val() || {};
        const flat = (qs) => JSON.stringify(this.canon(Object.values(qs).filter(Boolean)));
        if (flat(now) !== flat(isNew ? plan.added : plan.all)) {
            window.App.Ui.showToast('あとから直したセットなので、そのままにしました');
            return;
        }
        const up = {};
        if (isNew) { up[at] = null; up[metaAt] = null; }
        else {
            Object.keys(plan.back).forEach(p => { up[`${at}/${p}`] = plan.back[p]; });
            up[`${at}/updatedAt`] = item0.updatedAt === undefined ? null : item0.updatedAt;
            up[metaAt] = oldMeta;
        }
        await window.db.ref().update(up);
        D.loadItems();
    },
};
