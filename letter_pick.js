// =========================================================
// letter_pick.js — 早押しで押した人が、スマホで答えを選ぶ形（2027-01-01 持ち主「二つともはい」）
//
//   セットの設定 conf.ansPick: 無し … 口頭／'letter' … 1文字ずつ4つから選ぶ／'four' … 4択から選ぶ
//   問題の形式は口頭のまま（free_oral・assoc_oral）なので、口頭に戻しても問題は変わらない。使えるかは rule_engine.js の ansPick だけが決める
//   問題に持つ物:
//     q.lt = { a: 正解の文字, d: ['福宮高', …] } … 1文字ごとの外れ3つ（a が今の正解と違えば作り直す）
//     q.pk = ['北岳', …]                        … 4択の外れ
//   進み方: 解答者は選んだ文字を lastAnswer に1文字ずつ足す → 司会者の端末が judge で見て、違えばそこで誤答・全部合えば正解・
//     途中なら時計を数え直す → モニターには status.pickNow（司会者だけが書く）で出す
//   何文字か・合っているか・次に選ぶのはどれかは、3つの画面とも、ここの関数だけで決める
// =========================================================
window.App = window.App || {};
window.App.LetterPick = {
    MAX: 10, // これより長い正解は、文字の設定でも4択で選ぶ
    SHOW_MS: 900, // 最後の1文字（外れ・正解）をモニターに見せてから判定するまで
    RE: function () { return window.App.RuleEngine; },
    esc: (v) => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])),

    text: function (q) { const c = q && q.correct; return String((Array.isArray(c) ? c[0] : c) ?? '').trim(); },
    // この問題をどちらで選ぶか。'letter'・'four'・null（口頭など）
    key: function (conf, q) {
        const c = conf || {}, RE = this.RE();
        if (!c.ansPick || !q || !/^(free|assoc)_oral$/.test(q.type || '') || !RE.can('ansPick', RE.context(c, [q]), c).ok) return null;
        return c.ansPick === 'letter' && this.need(this.text(q)).length <= this.MAX ? 'letter' : 'four';
    },
    // 空白と「・」は選ばせず、最初から入れておく
    fixed: (ch) => /[\s・]/.test(ch),
    need: function (t) { return [...String(t || '')].filter(ch => !this.fixed(ch)); },

    // ---- 判定 ---- got は選んだ文字（空白と「・」は入れない）。'more' … 途中まで合っている
    judge: function (conf, q, got) {
        const t = this.text(q), g = String(got ?? '');
        if (this.key(conf, q) === 'four') return g === t ? 'ok' : 'ng';
        const a = this.need(t).join('');
        return g === a ? 'ok' : a.startsWith(g) ? 'more' : 'ng';
    },
    // 文字のマス（モニター・司会者・解答者で同じ並び）。done … 全部選び終わった／ng … 最後の1つが外れ
    cells: function (q, got, ng) {
        const g = [...String(got || '')]; let i = 0;
        return [...this.text(q)].map(ch => {
            if (this.fixed(ch)) return `<i class="lp-dot">${ch === '・' ? '・' : ''}</i>`;
            const k = i++, has = g[k] !== undefined;
            return `<i class="${ng && k === g.length - 1 ? 'is-ng' : !ng && k === g.length ? 'is-now' : ''}">${has ? this.esc(g[k]) : ''}</i>`;
        }).join('');
    },

    // ---- 候補を作る ----
    POOL: {
        hira: 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん',
        kata: 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン',
        upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', lower: 'abcdefghijklmnopqrstuvwxyz', digit: '0123456789',
        kanji: '一二三四五六七八九十百千万円年月日火水木金土山川田空海星雲雨雪風花草森林竹石谷原野村町市京都府県国島北南東西上下左右中央前後内外大小高低長短新古明暗早多少男女父母兄弟姉妹子友人王士氏名字文書本紙絵歌音楽声色形点線角度数理科社会学校教室先生徒体手足目耳口鼻頭首心力気元病医薬食飲米麦肉魚鳥馬牛犬猫虫貝茶酒味家門戸庭園道路橋駅車船電話時分秒朝昼夜春夏秋冬光天地神仏寺宮城館店屋工場会員者主君民兵軍戦争平和安全福富高良美正真行走歩来帰出入開閉立座見聞読言語考思知感愛好楽悲笑泣勝負投打守球台所番号回週曜今古代世界自由特急通信送受取持待使作用意味問題答案計画記録組合列車両党政治法律経済産業商売買値段税金銀銅鉄鋼油炭',
    },
    // 形が似ていて迷う字（先に使う）
    LIKE: ['士土王', '末未本', '大犬太', '人入八', '千干于', '日目白', '問間聞', '鳥島烏', '牛午生', '矢失夫', '石右古', '木林森', '水氷永', '力刀九', '田由申', '令今合', '右左石', '老考孝', '持待特', '県具貝', '宮官営', '微徴徹', '輪輸論', '網綱縄', '富福副', '陸隆降',
        'はほけ', 'ぬめあ', 'ねれわ', 'るろそ', 'さきち', 'いりこ', 'シツン', 'ソンリ', 'ワウク', 'アマヤ', 'コユヨ', 'チテラ', 'ナメオ', 'ルレハ'],
    SMALL: 'ぁあぃいぅうぇえぉおっつゃやゅゆょよァアィイゥウェエォオッツャヤュユョヨヮワ',
    VOICE: ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'ちぢ', 'つづ', 'てで', 'とど', 'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ',
        'カガ', 'キギ', 'クグ', 'ケゲ', 'コゴ', 'サザ', 'シジ', 'スズ', 'セゼ', 'ソゾ', 'タダ', 'チヂ', 'ツヅ', 'テデ', 'トド', 'ハバパ', 'ヒビピ', 'フブプ', 'ヘベペ', 'ホボポ', 'ウヴ'],
    kind: function (ch) {
        return /[ぁ-ゖ]/.test(ch) ? 'hira' : /[ァ-ヺー]/.test(ch) ? 'kata' : /[A-ZＡ-Ｚ]/.test(ch) ? 'upper' : /[a-zａ-ｚ]/.test(ch) ? 'lower' : /[0-9０-９]/.test(ch) ? 'digit' : /\p{Script=Han}|々/u.test(ch) ? 'kanji' : 'other';
    },
    // 1文字の外れ3つ。others … 同じセットのほかの正解（その字を先に使う）
    wrongsOf: function (ch, others) {
        const kd = this.kind(ch), pool = [...(this.POOL[kd] || this.POOL.hira)], out = [];
        const wide = /[Ａ-Ｚａ-ｚ０-９]/.test(ch), put = (x) => { const y = wide && /[A-Za-z0-9]/.test(x) ? String.fromCharCode(x.charCodeAt(0) + 0xFEE0) : x; if (y && y !== ch && !out.includes(y)) out.push(y); };
        const mix = (l) => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
        const pair = [...this.SMALL].indexOf(ch);
        if (pair >= 0) put([...this.SMALL][pair ^ 1]);           // ゃ と や
        this.VOICE.filter(g => g.includes(ch)).forEach(g => put(mix(g).find(x => x !== ch))); // か と が
        this.LIKE.filter(g => g.includes(ch)).slice(0, 1).forEach(g => mix(g).forEach(put));
        mix([...new Set(this.need((others || []).join('')))].filter(x => this.kind(x) === kd)).slice(0, 2).forEach(put);
        mix(pool).forEach(x => { if (out.length < 3) put(x); });
        return out.slice(0, 3);
    },
    valid: function (q) {
        const t = this.text(q), n = this.need(t), lt = q && q.lt;
        return !!lt && lt.a === t && Array.isArray(lt.d) && lt.d.length === n.length && n.every((ch, i) => { const d = [...String(lt.d[i] || '')]; return d.length === 3 && new Set([ch, ...d]).size === 4; });
    },
    make: function (t, others) { return { a: t, d: this.need(t).map(ch => this.wrongsOf(ch, others).join('')) }; },
    // 正解を書き直した時 — 変わっていない字の候補は残す
    remake: function (lt, t, others) {
        const fresh = this.make(t, others);
        if (!lt || !Array.isArray(lt.d)) return fresh;
        const was = this.need(lt.a);
        this.need(t).forEach((ch, i) => { if (was[i] === ch && [...String(lt.d[i] || '')].length === 3) fresh.d[i] = lt.d[i]; });
        return fresh;
    },
    fours: function (q) { return [...new Set((Array.isArray(q && q.pk) ? q.pk : []).map(s => String(s || '').trim()))].filter(s => s && s !== this.text(q)).slice(0, 3); },
    // 出題を始める時に、足りない候補を作って問題に入れる（司会者の端末だけ。作る画面で保存した物はそのまま）
    fill: function (conf, questions) {
        const qs = questions || [], texts = qs.map(q => this.text(q)).filter(Boolean);
        qs.forEach(q => {
            const k = this.key(conf, q); if (!k) return;
            const others = texts.filter(t => t !== this.text(q));
            if (k === 'letter') { if (!this.valid(q)) q.lt = this.make(this.text(q), others); return; }
            const pk = this.fours(q);
            [...new Set(others)].sort(() => Math.random() - 0.5).forEach(t => { if (pk.length < 3 && !pk.includes(t)) pk.push(t); });
            q.pk = pk;
        });
    },
    // 次に出す候補（混ぜる）
    options: function (conf, q, got) {
        const mix = (l) => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
        if (this.key(conf, q) === 'four') return mix([this.text(q), ...this.fours(q)]);
        const i = [...String(got || '')].length, ch = this.need(this.text(q))[i];
        if (ch === undefined) return [];
        const d = this.valid(q) ? [...q.lt.d[i]] : this.wrongsOf(ch);
        return mix([ch, ...d]);
    },

    // お試しの仮の参加者（trial.js）が選ぶ順 — right でなければ、どこか1つで外す
    sample: function (conf, q, right) {
        if (this.key(conf, q) === 'four') { const w = this.fours(q); return [right || !w.length ? this.text(q) : w[Math.floor(Math.random() * w.length)]]; }
        const a = this.need(this.text(q)), miss = right ? -1 : Math.floor(Math.random() * a.length), out = [];
        for (let i = 0, got = ''; i < a.length; i++) { got += i === miss ? this.options(conf, q, got).find(x => x !== a[i]) : a[i]; out.push(got); if (i === miss) break; }
        return out;
    },

    // ---------------------------------------------------------
    // 司会者の端末 — 解答者が選ぶたびに呼ばれる（host_studio.js の参加者の見張り）
    // ---------------------------------------------------------
    now: function () { const D = window.App.Data || {}; return { conf: D.currentConfig || {}, q: (D.studioQuestions || [])[window.App.State.currentQIndex] }; },
    on: function () { const n = this.now(); return !!this.key(n.conf, n.q); },
    host: function (S, pid, p) {
        const { conf, q } = this.now(), got = String(p.lastAnswer || ''), qi = window.App.State.currentQIndex;
        const sig = `${qi}|${pid}|${p.buzzTime}|${got}`;
        // 答えが消えた（「1つ戻る」など）— 同じ字をもう一度選んでも数えられるように
        if (!got) { if (S._pickSig) { S._pickSig = null; window.db.ref(`rooms/${window.App.State.currentRoomId}/status/pickNow`).set(null); this.paintHost(S); } return; }
        if (S._pickSig === sig) return;
        S._pickSig = sig;
        const j = this.judge(conf, q, got);
        window.db.ref(`rooms/${window.App.State.currentRoomId}/status/pickNow`).set({ pid, s: got, ng: j === 'ng' || null });
        if (j === 'more') { S.startAnswerTimer(pid); this.paintHost(S); return; }
        S.clearAnswerTimer();
        this.paintHost(S);
        setTimeout(() => {
            if (window.App.State.currentQIndex !== qi || S.buzzWinner !== pid || S._pickSig !== sig || S.currentStepId !== 2) return;
            S.judgeBuzzAuto(pid, Object.assign({}, (window.App.Data.players || {})[pid], { lastAnswer: got }), q);
        }, this.SHOW_MS);
    },
    // 司会者の画面: 正解の下に、今選んでいる文字
    paintHost: function (S) {
        const at = document.getElementById('console-card-correct');
        if (!at) return;
        const { conf, q } = this.now(), k = this.key(conf, q), who = S && S.buzzWinner, step = S && S.currentStepId;
        const show = !!(k && who && step === 2), got = show ? String(((window.App.Data.players || {})[who] || {}).lastAnswer || '') : '';
        let el = document.getElementById('hc-pick');
        if (!show) { el?.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'hc-pick'; el.className = 'lp-cells'; at.after(el); }
        const html = k === 'letter' ? this.cells(q, got, got && this.judge(conf, q, got) === 'ng') : '';
        if (el._h !== html) { el._h = html; el.innerHTML = html; }
    },

    // ---------------------------------------------------------
    // モニター — 問題の下に文字のマス（viewer.js buzzFlash から）
    //   押した時だけ枠が動かないよう、問題を出している間はずっと下を空けておく
    // ---------------------------------------------------------
    monitor: function (stage, conf, q, st) {
        const k = !!st && ['question', 'answering', 'reveal_q', 'closed'].includes(st.step) ? this.key(conf, q) : null, on = k === 'letter';
        stage.classList.toggle('lp-on', on);
        // 連想は下までヒントが並ぶので、マスを低くし、解答中の名前を左下・時間を右下の1段にまとめて、その分だけヒントの下を空ける（2027-01-01 ヒント5つ以上で字が小さく、4択では名前と時間に重なった）
        stage.classList.toggle('lp-assoc', !!k && /^assoc/.test(q.type));
        if (k && Array.isArray(q.c)) stage.style.setProperty('--lp-rows', Math.ceil(q.c.length / 2)); // ヒントが6つ以上なら2列
        const now = on && st.currentAnswerer ? (st.pickNow && st.pickNow.pid === st.currentAnswerer ? st.pickNow : { s: '' }) : null;
        let el = document.getElementById('viewer-pick');
        if (!now) { el?.remove(); return; }
        if (!el) { el = document.createElement('div'); el.id = 'viewer-pick'; el.className = 'lp-cells'; stage.appendChild(el); }
        el.style.setProperty('--lp-n', String([...this.text(q)].length));
        const html = this.cells(q, now.s, now.ng);
        if (el._h !== html) { el._h = html; el.innerHTML = html; }
    },

    // ---------------------------------------------------------
    // 解答者 — 解答権を取った人だけ（player.js）
    // ---------------------------------------------------------
    _p: null,
    hidePlayer: function () { document.getElementById('player-pick')?.classList.add('hidden'); },
    player: function (o) { // { after, conf, q, qi, p, send }
        const k = this.key(o.conf, o.q);
        if (!k) return false;
        const sig = `${o.qi}|${o.p.buzzTime}`;
        if (!this._p || this._p.sig !== sig) this._p = { sig, got: String(o.p.lastAnswer || ''), lock: false, opts: null };
        // 司会者が「1つ戻る」で答えを消した — 1文字目から選び直す
        if (this._p.seen && !o.p.lastAnswer) this._p = { sig, got: '', lock: false, opts: null };
        if (o.p.lastAnswer) this._p.seen = true;
        const s = this._p;
        let el = document.getElementById('player-pick');
        if (!el) { el = document.createElement('div'); el.id = 'player-pick'; o.after.after(el); el._h = null; }
        el.classList.remove('hidden');
        const draw = () => {
            const ng = s.got && this.judge(o.conf, o.q, s.got) === 'ng';
            if (!s.opts) s.opts = this.options(o.conf, o.q, s.got);
            const html = (k === 'letter' ? `<div class="lp-cells" style="--lp-n:${[...this.text(o.q)].length}">${this.cells(o.q, s.got, ng)}</div>` : '')
                + `<div class="lp-keys${k === 'four' ? ' is-word' : ''}${s.lock ? ' is-lock' : ''}">${s.opts.map(x => `<button type="button"${s.lock ? ' disabled' : ''} class="${s.lock && s.last === x ? 'is-pick' : ''}">${this.esc(x)}</button>`).join('')}</div>`;
            if (el._h === html) return;
            el._h = html; el.innerHTML = html;
            el.querySelectorAll('.lp-keys button').forEach((b, i) => { b.onclick = () => tap(s.opts[i]); });
        };
        const tap = (x) => {
            if (s.lock) return;
            s.got += x; s.last = x;
            const j = this.judge(o.conf, o.q, s.got);
            if (j === 'more') s.opts = null; else s.lock = true; // 合っている間は次の4つへ。外れ・最後の1つは、司会者の判定を待つ
            o.send(s.got);
            draw();
        };
        draw();
        return true;
    },

    // ---------------------------------------------------------
    // 作る画面 — 正解の下の「候補」。st は { lt, pk }（host_creator.js・creator_script.js が持ち、保存する時に data で取り出す）
    // ---------------------------------------------------------
    others: function (t) { return (window.App.Data.createdQuestions || []).map(q => this.text(q)).filter(x => x && x !== t); },
    editKey: function (type, t) { return this.key(window.App.Data.currentConfig || {}, { type, correct: [t || ''] }); },
    box: function (st, type, t) {
        const k = this.editKey(type, t);
        if (!k || !t) return null;
        const box = document.createElement('div');
        box.className = 'lp-box';
        if (k === 'four') {
            const pk = Array.isArray(st.pk) ? st.pk : (st.pk = []);
            box.innerHTML = `<div class="lp-hd"><span>外れ</span></div>${[0, 1, 2].map(i => `<input type="text" class="lp-in lp-w" data-i="${i}" value="${this.esc(pk[i] || '')}" placeholder="外れ${i + 1}" autocomplete="off" enterkeyhint="next">`).join('')}`;
            box.querySelectorAll('.lp-w').forEach(e => { e.oninput = () => { pk[+e.dataset.i] = e.value.trim(); }; });
            return box;
        }
        if (!st.lt || st.lt.a !== t || !this.valid({ correct: [t], lt: st.lt })) st.lt = this.remake(st.lt, t, this.others(t));
        const draw = () => {
            box.innerHTML = `<div class="lp-hd"><span>候補</span><button type="button" class="lp-re">作り直す</button></div>`
                + this.need(t).map((ch, i) => `<div class="lp-row"><span>${i + 1}字目</span><b>${this.esc(ch)}</b>${[...st.lt.d[i]].map((x, n) => `<input type="text" class="lp-in" data-i="${i}" data-n="${n}" value="${this.esc(x)}" aria-label="${i + 1}字目の外れ${n + 1}" autocomplete="off">`).join('')}</div>`).join('');
            box.querySelector('.lp-re').onclick = () => { st.lt = this.make(t, this.others(t)); draw(); };
            box.querySelectorAll('.lp-row input').forEach(e => {
                e.onfocus = () => e.select();
                e.onchange = () => {
                    const i = +e.dataset.i, d = [...st.lt.d[i]], x = [...e.value.trim()].pop(), ch = this.need(t)[i];
                    if (x && x !== ch && !d.some((y, n) => y === x && n !== +e.dataset.n)) { d[+e.dataset.n] = x; st.lt.d[i] = d.join(''); } // 空・同じ字は元に戻す
                    e.value = [...st.lt.d[i]][+e.dataset.n];
                };
            });
        };
        draw();
        return box;
    },
    // 正解の欄の後ろに置く。正解を書き直したら描き直す
    mount: function (after, ansEl, st, type, id) {
        document.getElementById(id)?.remove();
        if (!after || !ansEl) return;
        const draw = () => {
            document.getElementById(id)?.remove();
            const b = this.box(st, type(), ansEl.value.trim());
            if (b) { b.id = id; after.after(b); }
        };
        ansEl._lpDraw = draw;
        if (!ansEl._lpOn) { ansEl._lpOn = true; ansEl.addEventListener('input', () => { clearTimeout(ansEl._lpT); ansEl._lpT = setTimeout(() => ansEl._lpDraw && ansEl._lpDraw(), 250); }); }
        draw();
    },
    // 保存する中身（今の正解に合う物だけ）
    data: function (st, type, t) {
        const o = {}, s = st || {}, k = this.editKey(type, t);
        if (k === 'letter') s.lt = s.lt && s.lt.a === t && this.valid({ correct: [t], lt: s.lt }) ? s.lt : this.remake(s.lt, t, this.others(t));
        if (s.lt && s.lt.a === t && this.valid({ correct: [t], lt: s.lt })) o.lt = JSON.parse(JSON.stringify(s.lt));
        const pk = this.fours({ correct: [t], pk: s.pk });
        if (pk.length) o.pk = pk;
        return o;
    },
    load: function (q) { return { lt: q && q.lt ? JSON.parse(JSON.stringify(q.lt)) : null, pk: q && Array.isArray(q.pk) ? q.pk.slice() : [] }; },
};
