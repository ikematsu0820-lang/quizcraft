/* =========================================================
 * set_merge.js — 同じ形式の別のセットから、問題を追加する
 *
 *   作成画面の「他セットから追加」→ 同じ形式の保存済みセットを選ぶ
 *   一問一答の形（問題と正解）なら、スライドショー・数字予想・陣取りのセットからも持ってこられる（2026-12-29 持ち主）
 *   → 追加する問題を選ぶ（同じ問題文がある物は知らせて、最初は外しておく）
 *   → 今のセットの最後に足す。
 *   ルールと見た目は追加先のまま（保存する時にセットの見た目を全問にそろえる）。
 *   口頭／手書きは追加先に合わせる。
 *   パネル（1対1・ジャンル×点）には、一問一答の形の問題を空いているマスへ（2026-12-31 持ち主。項目の行き先と入れ方は qa_cells.js）。
 *   カウントアップ（1セットで1つの遊び）とルーレット（前の盤がセットごと）は追加できない（問題ごと受け渡しできる形式は NAMES にある物だけ）。
 * =======================================================*/

window.App = window.App || {};

App.SetMerge = {
    NAMES: { free: '一問一答', choice: '択一', two: '流れる2択', dobon: 'ドボン', sort: '並べ替え', rp_bet: '競馬', rp_hb: 'ヒット＆ブロー', panel: 'パネル', assoc: '連想' },

    // 問題の「形式」— これが同じセットどうしだけ追加できる
    family: function (q) {
        if (!q) return null;
        const t = q.type || '';
        if (q.dk) return null; // フリーの画面は、置いた物とひと組なので受け渡ししない
        if (t === 'blackjack' || t === 'numgame') return 'numgame';
        if (q.panelStyle === 'board') return 'board';
        if (q.sides) return 'two'; // 流れる2択は、択一とは問題の中身が違う
        if (t === 'choice') return (q.mode === 'dobon' || q.mode === 'multi') ? 'dobon' : 'choice';
        if (t === 'sort') return q.rp ? `rp_${window.App.RankPick ? window.App.RankPick.modeOf(q) : q.rp}` : 'sort'; // 予想（競馬・ルーレット・ヒット＆ブロー）は並べ替えの形だが、別の遊び
        if (/^free/.test(t) || t === 'letter_select') return 'free';
        if (/^(multi|ranking)/.test(t)) return 'panel'; // 前の一覧の多答も、開くとパネルの多答（panel_board.js fresh）
        if (/^assoc/.test(t)) return 'assoc';
        return null;
    },

    // 一覧の軽い情報（saved_sets_meta.typeCat）での大まかな分類
    CAT_OF: { free: 'free', choice: 'choice', two: 'two', dobon: 'choice', sort: 'sort', rp_bet: 'sort', rp_hb: 'sort', panel: 'multi', assoc: 'assoc' },
    // 一覧の札（saved_sets_meta.format）— 分類が分からない（unknown）セットも、札で形式が違えば出さない（並べ替えに数字予想が並んでいた）
    //   札は host_core.js の Dashboard.formatOf が付ける名前と同じに（前はここだけ「ダウト」のままで、「カード」の札のドボンのセットが1つも出なかった。
    //   予想・流れる4択も同じ 2026-12-31 — 試験 merge_labels が、作った全部の形式で合うかを見張る）
    //   一問一答の形（問題文と正解）と、流れる4択は、札が違っても問題はそのまま行き来できる（パネルのマスは入れない）
    LABELS: {
        free: ['一問一答', 'スライドショー', '数字予想', '陣取りパネル'], choice: ['択一', 'スライドショー'], two: ['スライドショー'], dobon: ['カード', 'ダウト'],
        sort: ['並べ替え'], rp_bet: ['予想'], rp_hb: ['予想'], panel: ['パネル', '多答'], assoc: ['連想'],
    },

    // 一覧の軽い情報（saved_sets_meta）で、この形式の問題を受け渡しできるセットか
    accepts: function (fam, m) {
        if (!m || !(m.typeCat === this.CAT_OF[fam] || m.typeCat === 'unknown' || !m.typeCat)) return false;
        if (!m.format) return true;
        if (fam === 'dobon' && m.typeCat === 'unknown') return false; // カウントアップも札は「カード」
        if (fam === 'panel' && (m.panel === 'board' || /^パネル/.test(m.countLabel || ''))) return false; // ジャンル×点の盤（札は「パネル16枚」）
        return (this.LABELS[fam] || []).includes(this.fmtOf(m));
    },
    // 一問一答の形の問題を、マスに入れられるパネルのセットか（多答は除く）。札 panel が無い前のセットは readForms で足す
    cellSet: function (m) { return !!m && this.fmtOf(m) === 'パネル' && (m.panel === 'one' || m.panel === 'board'); },
    // 送り先にできるセットか（set_send.js）
    canSend: function (fam, m) { return this.accepts(fam, m) || (fam === 'free' && this.cellSet(m)); },
    // 今のセットに持ってこられるセットか（t = target()）
    canBring: function (fam, t, m) { return (!!this.NAMES[fam] && this.accepts(fam, m)) || (!!t && this.accepts('free', m)); },
    // 札 panel が無い前のパネルのセットは、盤の形だけ読んで札に足す（中身は読まない・変えない）
    readForms: async function (showId, meta) {
        const old = Object.entries(meta).filter(([, m]) => m && this.fmtOf(m) === 'パネル' && m.panel === undefined);
        const get = (path) => window.db.ref(path).once('value').then(s => s.val());
        await Promise.all(old.map(async ([k, m]) => {
            try {
                const at = `saved_sets/${showId}/${k}/questions`;
                const say = await Promise.all(Array.from({ length: Math.min(20, m.qCount || 1) }, (_, i) => get(`${at}/${i}/panelSay`)));
                m.panel = await get(`${at}/0/panelStyle`) === 'board' ? 'board' : say.every(Boolean) ? 'many' : 'one';
                window.db.ref(`saved_sets_meta/${showId}/${k}/panel`).set(m.panel).catch(() => { /* 書けない時は次も読む */ });
            } catch (e) { console.warn('set_merge readForms', k, e); }
        }));
        return meta;
    },

    // 一問一答の問題を入れる盤: 書いている盤 → 最後の盤（1対1で空きが無ければ新しい盤）。入れられない形なら null
    //   { i: 問題の番号（null は新しい盤）, kind: one／board, open: もう書いている }
    target: function () {
        const PB = window.App.PanelBoard, QC = window.App.QaCells, C = window.App.Creator;
        if (!PB || !QC || !C || !PB.active) return null;
        const kind = PB.formKey() === 'many' ? '' : PB.formKey();
        if (C.editingIndex !== null) return kind ? { i: C.editingIndex, kind, open: true } : null;
        if (kind && PB.draftHas()) return { i: null, kind, open: true };
        const qs = (window.App.Data && window.App.Data.createdQuestions) || [];
        const i = QC.boardAt(qs, (q) => PB.boardSize(null, null, q));
        if (i >= 0) return { i, kind: QC.kindOf(qs[i]) };
        return kind ? { i: null, kind } : null;
    },
    // 入れる盤の今の中身（空きの数と、同じ問題があるか）
    targetPanels: function (t) {
        const PB = window.App.PanelBoard;
        return t.i !== null && !t.open ? window.App.Data.createdQuestions[t.i].panels || [] : PB.readPanels(true);
    },
    targetRoom: function (t) {
        const PB = window.App.PanelBoard, QC = window.App.QaCells, ps = this.targetPanels(t);
        if (t.kind !== 'board') return QC.room(ps, PB.boardSize(null, null, t.i !== null && !t.open ? window.App.Data.createdQuestions[t.i] : null));
        // 保存した盤は空欄が抜けているので、開いた時と同じ形で数える
        const n = (t.open || t.i === null ? ps : PB.alignRows(PB.genresFrom(ps)).flatMap(g => g.items)).filter(p => QC.empty(p)).length;
        return { blank: n, max: n };
    },

    // 一覧の札（形式の名前）
    fmtOf: function (m) {
        const f = (m && m.format) || '';
        return (window.App.Dashboard && window.App.Dashboard.fmtName) ? window.App.Dashboard.fmtName(f) : f;
    },
    // 問題ごと受け渡しに使える形式か（ジャンル×点・カウントアップは1セットで1つの遊び、ルーレットは前の盤がセットごとなので使わない）
    usable: function () { return !!this.NAMES[this.currentFamily()]; },
    // 「他セットから追加」を出すか（ジャンル×点にも、一問一答の問題は入れられる）
    canMerge: function () { return this.usable() || this.currentFamily() === 'board'; },

    // 別のセットへ渡す問題の写し — 見た目はセットで1つなので外し、口頭／手書きは渡す先に合わせる。陣取りのマスの場所は付けない
    carryCopy: function (src, suffix) {
        const q = JSON.parse(JSON.stringify(window.App.PanelBoard ? window.App.PanelBoard.fresh(src) : src));
        delete q.design; delete q.layout; delete q.align; delete q.cAlign; delete q.put; delete q.tpCell; delete q.sd; // sd … 同点用の印も渡さない（sudden.js）
        if (suffix && /_(oral|written)$/.test(q.type || '')) q.type = q.type.replace(/_(oral|written)$/, '_' + suffix);
        return q;
    },

    currentFamily: function () {
        const real = (window.App.Data && window.App.Data.createdQuestions) || [];
        const real0 = real.find(q => q && q.type);
        if (real0) return this.family(real0);
        if (window.App.PanelBoard && window.App.PanelBoard.board) return 'board'; // 書き始めたばかりのジャンル×点（前は「パネル」と読んで、入れられないセットが並んだ）
        const C = window.App.Creator;
        const qs = C && C.effectiveQuestionsForRestrictions ? C.effectiveQuestionsForRestrictions() : [];
        return this.family(qs[0]);
    },

    esc: function (t) { return String(t == null ? '' : t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); },

    // 重ねる画面（形式選択の遊び方と同じ見た目）
    //   すでに開いている時（セットを選び直す）は、動かさずに中だけ入れ替える
    overlay: function (title, inner) {
        const old = document.querySelector('#sm-overlay:not(.sh-out)');
        document.querySelectorAll('#sm-overlay').forEach(x => x.remove());
        const ov = document.createElement('div');
        ov.id = 'sm-overlay';
        const ph = window.App.CreatorMobile && window.App.CreatorMobile.isMobile(); // スマホは見出しを固定し、中身だけ動かす（style_common.css の .view-col）
        ov.innerHTML = `
            <div class="ps-panel sm-panel${ph ? ' view-col' : ''}" role="dialog" aria-label="${this.esc(title)}">
                <div class="ps-head">
                    <button type="button" class="ps-back sm-close">閉じる</button>
                    <div class="ps-title">${title}</div>
                </div>
                <div class="sm-body${ph ? ' view-body' : ''}">${inner}</div>
            </div>`;
        window.App.Sheet.show(ov, () => this.close(), { full: true, outside: true, still: !!old });
        ov.querySelector('.sm-close').onclick = () => this.close();
        return ov;
    },
    close: function () { window.App.Sheet.hide(document.getElementById('sm-overlay')); },

    // ---- セットの選び方（他セットから追加・別のセットへ 共通）----
    //   番組のセット選び（dialog.js のシート）と同じ: フォルダごとに開き（‹ の行で上へ）、9つ以上は「名前で探す」、
    //   一番上に「最近」（この端末で覚える。3つまで）。開くのは今のセットのフォルダ（送れるセットが無ければ上へ）。
    //   （2026-12-29 持ち主「選択肢が多すぎて困る」→ 6つとも はい）
    SEP: '›',
    _under: function (path, folder) { return !folder || path === folder || String(path || '').startsWith(folder + this.SEP); },
    recent: function (name) { try { const a = JSON.parse(localStorage.getItem(name) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } },
    remember: function (name, key) {
        try { localStorage.setItem(name, JSON.stringify([key].concat(this.recent(name).filter(k => k !== key)).slice(0, 10))); } catch (e) { /* noop */ }
    },
    // 今のセットのフォルダ（保存してあればその一覧の印、まだなら作り始めたフォルダか、開いていたフォルダ）
    hereFolder: function (meta) {
        const S = window.App.State;
        const k = S.editingSetId;
        return (k && meta && meta[k] && meta[k].folder) || (!k && S.newSetFolder) || S.lastSetFolder || '';
    },
    // body に一覧を描く。o = { start, recentKey, selected: () => key, onPick: key => {}, foot: '' }。戻り値の paint() で描き直す
    pickList: function (body, list, o) {
        window.App.Dialog && window.App.Dialog.style && window.App.Dialog.style();
        const SEP = this.SEP;
        const st = { cur: o.start || '', q: '' };
        while (st.cur && !list.some(([, m]) => this._under(m.folder || '', st.cur))) st.cur = st.cur.split(SEP).slice(0, -1).join(SEP);
        const many = list.length > 8;
        body.innerHTML = `${many ? '<input class="qd-input qd-find sm-find" type="search" placeholder="名前で探す" enterkeyhint="search">' : ''}<div class="sm-list"></div>${o.foot || ''}`;
        const box = body.querySelector('.sm-list');
        const path = (f) => String(f || '').split(SEP).join(' › ');
        const svg = (n, sz) => (window.App.Icons ? window.App.Icons.svg(n, sz || 18) : '');
        const row = ([k, m], where) => {
            const sub = [`${this.fmtOf(m)}${this.fmtOf(m) ? '・' : ''}${m.countLabel || `${m.qCount || 0}問`}`, where || ''].filter(Boolean).join('・');
            return `<button type="button" class="qd-opt sm-set${o.selected && k === o.selected() ? ' on' : ''}" data-key="${this.esc(k)}"><span class="sm-name">${this.esc(m.title || '名前なし')}</span><small>${this.esc(sub)}</small></button>`;
        };
        const paint = () => {
            let html = '';
            const q = st.q.trim().toLowerCase();
            if (q) {
                // 名前で探す: すべてのフォルダから（入っているフォルダを下の行に）
                const hit = list.filter(([, m]) => [m.title || '', m.folder || ''].join(' ').toLowerCase().includes(q));
                html = hit.map(e => row(e, path(e[1].folder))).join('') || '<p class="qd-msg sm-none">該当なし</p>';
            } else {
                const cur = st.cur;
                const recent = many && o.recentKey ? this.recent(o.recentKey).map(k => list.find(e => e[0] === k)).filter(Boolean).slice(0, 3) : [];
                if (recent.length) {
                    html += '<div class="qd-grp">最近</div>' + recent.map(e => row(e, path(e[1].folder))).join('');
                    if (!cur) html += '<div class="qd-grp">保存したセット</div>';
                }
                if (cur) {
                    const up = cur.split(SEP).slice(0, -1).join(SEP);
                    html += `<button type="button" class="qd-opt qd-up" data-up="${this.esc(up)}">${svg('chevron')}<span>${this.esc(path(cur))}</span></button>`;
                }
                const counts = {};
                list.forEach(([, m]) => {
                    const f = m.folder || '';
                    if (!f || f === cur || !this._under(f, cur)) return;
                    const rest = cur ? f.slice(cur.length + SEP.length) : f;
                    const child = (cur ? cur + SEP : '') + rest.split(SEP)[0];
                    counts[child] = (counts[child] || 0) + 1;
                });
                Object.keys(counts).sort((a, b) => a.localeCompare(b, 'ja')).forEach(f => {
                    html += `<button type="button" class="qd-opt qd-fold" data-f="${this.esc(f)}">${svg('folder', 20)}<span>${this.esc(f.split(SEP).pop())}</span><small>${counts[f]}セット</small>${svg('chevron')}</button>`;
                });
                html += list.filter(([, m]) => (m.folder || '') === cur).map(e => row(e)).join('');
            }
            box.innerHTML = html;
            const top = () => { const ov = document.getElementById('sm-overlay'); if (ov) { ov.scrollTop = 0; body.scrollTop = 0; } };
            box.querySelectorAll('[data-key]').forEach(b => { b.onclick = () => o.onPick(b.dataset.key); });
            box.querySelectorAll('.qd-fold').forEach(b => { b.onclick = () => { st.cur = b.dataset.f; paint(); top(); }; });
            box.querySelectorAll('.qd-up').forEach(b => { b.onclick = () => { st.cur = b.dataset.up; paint(); top(); }; });
        };
        const find = body.querySelector('.sm-find');
        if (find) find.oninput = () => { st.q = find.value; paint(); };
        paint();
        return { paint, state: st };
    },

    // 「3問を追加」— 押すボタンと、入れた後の知らせ・元に戻すの帯で同じ言葉（入口の「他セットから追加」とも同じ。2026-12-31 持ち主）
    addText: function (n) { return `${n}問を追加`; },

    // 1. 同じ形式のセットを選ぶ
    open: function (back) {
        const fam = this.currentFamily();
        const t = this._t = fam === 'panel' || fam === 'board' ? this.target() : null;
        const name = this.NAMES[fam] || (t ? this.NAMES.panel : '');
        if (!fam || !name) {
            window.App.Ui.showToast(fam ? 'このセットは1つの遊びなので追加できません' : '先に形式を選んでください');
            return;
        }
        const showId = window.App.State.currentShowId;
        if (!showId || !window.db) { window.App.Ui.showToast('保存済みのセットを読めません（番組IDが未設定です）'); return; }
        const ov = this.overlay(`<span class="ps-format">${name}</span>他セットから追加`, '<p class="ps-note">読み込み中…</p>');
        const editing = window.App.State.editingSetId;
        window.db.ref(`saved_sets_meta/${showId}`).once('value').then(snap => {
            const meta = snap.val() || {};
            const list = Object.entries(meta)
                .filter(([k, m]) => k !== editing && this.canBring(fam, t, m))
                .sort((a, b) => window.App.Dashboard.byNew({ ...a[1], key: a[0] }, { ...b[1], key: b[0] }));
            const body = ov.querySelector('.sm-body');
            if (!list.length) {
                body.innerHTML = `<p class="sm-empty">${t ? '一問一答' : name}の保存したセットなし</p>`;
                return;
            }
            // セットを選び直す時は、さっき開いていたフォルダから
            const pl = this.pickList(body, list, {
                start: back && this._lastCur !== undefined ? this._lastCur : this.hereFolder(meta),
                recentKey: 'qc_merge_recent',
                onPick: (key) => { this._lastCur = pl.state.cur; this.pickSet(key, fam); },
            });
        }).catch(err => {
            ov.querySelector('.sm-body').innerHTML = `<p class="sm-empty">読み込めませんでした（${this.esc(err.message || err.code || '')}）</p>`;
        });
    },

    // 2. そのセットの問題を選ぶ
    pickSet: function (key, fam) {
        const showId = window.App.State.currentShowId;
        const ov = document.getElementById('sm-overlay');
        if (!ov) return;
        const body = ov.querySelector('.sm-body');
        body.innerHTML = '<p class="ps-note">問題を読み込み中…</p>';
        window.db.ref(`saved_sets/${showId}/${key}`).once('value').then(snap => {
            const item = snap.val();
            if (!item) { body.innerHTML = '<p class="sm-empty">セットが見つかりません</p>'; return; }
            const raw = Array.isArray(item.questions) ? item.questions : Object.values(item.questions || {});
            const qs = (window.App.SetImages ? window.App.SetImages.unpack(raw, item.images) : raw).filter(Boolean);
            const t = this._t && this.family(qs[0]) === 'free' ? this._t : null; // マスに入れる
            if (!t && (this.family(qs[0]) !== fam || !this.NAMES[fam])) {
                body.innerHTML = `<p class="sm-empty">このセットは形式が違うので追加できません（${this.esc(this.NAMES[this.family(qs[0])] || 'ほかの形式')}）。</p><button type="button" class="ps-back sm-backlist">セットの一覧へ戻る</button>`;
                body.querySelector('.sm-backlist').onclick = () => this.open(true);
                return;
            }
            const norm = (t) => String(t || '').replace(/\s+/g, '').toLowerCase();
            const now = (window.App.Data && window.App.Data.createdQuestions) || [];
            const have = new Set(t ? now.flatMap(q => q.panels || []).concat(this.targetPanels(t)).map(p => norm(p && p.pq)) : now.map(q => norm(q.q)));
            const room = t ? this.targetRoom(t) : null;
            const rows = qs.map((q, i) => {
                const dup = !!norm(q.q) && have.has(norm(q.q));
                const ans = q.sides ? window.App.Flow.twoText(q, q.correct) : q.rp === 'rl' ? (window.App.RankPick ? window.App.RankPick.correctText(q, item.config) : '') : Array.isArray(q.c) && q.type === 'choice' && q.correct !== undefined ? (Array.isArray(q.correct) ? q.correct : [q.correct]).map(x => window.App.ChoiceName(q, x)).filter(Boolean).join('／')
                    : (q.correct !== undefined && typeof q.correct !== 'object' ? q.correct : (Array.isArray(q.c) ? `${q.c.length}項目` : ''));
                return `<label class="sm-q${dup ? ' sm-dup' : ''}">
                    <input type="checkbox" data-i="${i}" ${dup || t ? '' : 'checked'}><i class="ss-dot">${window.App.Icons ? window.App.Icons.svg('check') : ''}</i>
                    <span class="sm-q-text"><b>Q${i + 1}</b> ${this.esc(q.q || '（問題文なし）')}${ans ? `<small>${this.esc(ans)}</small>` : ''}${dup ? '<em>同じ問題文が、もう今のセットにあります</em>' : ''}${t && window.App.QaCells.lost(q, t.kind).length ? `<em class="sm-lost">写らない：${this.esc(window.App.QaCells.lost(q, t.kind).join('・'))}</em>` : ''}</span>
                </label>`;
            }).join('');
            body.innerHTML = `
                <div class="sm-qhead">
                    <b>${this.esc(item.title || '名前なし')}</b>
                    ${t ? '<span class="sm-room"></span>' : ''}
                    <button type="button" class="sm-all">すべて選ぶ</button>
                    <button type="button" class="sm-none">すべて外す</button>
                </div>
                <div class="sm-qs">${rows}</div>
                <div class="sm-foot">
                    <button type="button" class="ps-back sm-backlist">セットを選び直す</button>
                    <button type="button" class="sm-go"></button>
                </div>`;
            const go = body.querySelector('.sm-go');
            const boxes = [...body.querySelectorAll('input[data-i]')];
            const sync = () => {
                const n = boxes.filter(b => b.checked).length;
                const put = t ? Math.min(n, room.max) : n;
                go.textContent = this.addText(put);
                go.disabled = !put;
                if (!t) return;
                const r = body.querySelector('.sm-room');
                r.textContent = n > room.max ? `残り ${n - room.max}問` : n > room.blank ? `＋${n - room.blank}マス` : `空き ${room.blank - n}マス`;
                r.classList.toggle('over', n > room.max);
            };
            boxes.forEach(b => { b.onchange = sync; });
            body.querySelector('.sm-all').onclick = () => { boxes.forEach(b => { b.checked = true; }); sync(); };
            body.querySelector('.sm-none').onclick = () => { boxes.forEach(b => { b.checked = false; }); sync(); };
            body.querySelector('.sm-backlist').onclick = () => this.open(true);
            go.onclick = () => { this.remember('qc_merge_recent', key); const picked = boxes.filter(b => b.checked).map(b => qs[+b.dataset.i]); if (t) this.importCells(t, picked); else this.importQuestions(picked); };
            sync();
        }).catch(err => {
            body.innerHTML = `<p class="sm-empty">読み込めませんでした（${this.esc(err.message || err.code || '')}）</p>`;
        });
    },

    // 3'. 盤の空いているマスに入れて、その盤を開いたままにする（6秒「元に戻す」）
    importCells: function (t, picked) {
        const C = window.App.Creator, M = window.App.CreatorMobile, phone = !!(M && M.isMobile());
        this.close();
        if (phone && (!t.open || M.screen !== 'edit')) M.showEdit(t.i);
        else if (!t.open && t.i !== null) C.edit(t.i);
        window.App.PanelBoard.putCells(C, picked.map(q => window.App.QaCells.toCell(q, t.kind)), { undo: (n, left) => `${this.addText(n)}${left ? `・残り${left}問` : ''}` });
    },

    // 3. 今のセットの最後に足す
    importQuestions: function (picked) {
        if (!picked || !picked.length) return;
        const C = window.App.Creator;
        const D = window.App.Data;
        D.createdQuestions = D.createdQuestions || [];
        // 口頭／手書きは追加先に合わせる（今のセットの問題か、編集中の形式から）
        const ref = D.createdQuestions.find(q => q && /_(oral|written)$/.test(q.type || '')) || { type: (C && C.currentType) || '' };
        const suffix = (/_(oral|written)$/.exec(ref.type || '') || [])[1];
        picked.forEach(src => {
            // 見た目はセットで1つ — 保存の時に今のセットの見た目を入れ直す
            D.createdQuestions.push(this.carryCopy(src, suffix));
        });
        this.close();
        if (C && C.renderList) C.renderList();
        if (window.App.CreatorMobile && window.App.CreatorMobile.renderList) window.App.CreatorMobile.renderList();
        if (window.App.CreatorDesktop && window.App.CreatorDesktop.renderList) window.App.CreatorDesktop.renderList();
        if (window.App.CreatorDraft && window.App.CreatorDraft.saveSoon) window.App.CreatorDraft.saveSoon();
        window.App.Ui.showToast(this.addText(picked.length));
    },
};

// 入口: スマホは問題一覧の下の帯（creator_script.js・creator_mobile.js の「他セットから追加」）、PCは問題一覧の下
//   前はスマホの「セットの設定」の一番下にあり、見つからなかった（2026-12-29 持ち主）
(function hookSetMergeEntrances() {
    const addPc = () => {
        const nb = document.getElementById('cp-new-btn');
        if (!nb || document.getElementById('sm-pc-btn')) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'sm-pc-btn';
        b.className = 'sm-pc-btn';
        b.textContent = '他セットから追加';
        b.onclick = () => App.SetMerge.open();
        (document.getElementById('cp-bulk-btn') || nb).after(b);
        App.Creator.paintListTools(); // 一覧を先に描いていた時も、使えない形式では出さない
    };
    addPc();
    if (document.getElementById('sm-pc-btn')) return;
    // PCの3列の画面は後から作られるので、作られたら付ける
    if (window.MutationObserver) {
        const mo = new MutationObserver(() => {
            if (document.getElementById('sm-pc-btn')) { mo.disconnect(); return; }
            if (document.getElementById('cp-new-btn')) { addPc(); mo.disconnect(); }
        });
        mo.observe(document.body, { childList: true, subtree: true });
    }
})();
