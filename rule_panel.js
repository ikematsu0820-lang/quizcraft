/* =========================================================
 * rule_panel.js — 作成画面の「ルール」パネル
 *
 * クイズのルールを5つの軸に分けて、どの組み合わせでも矛盾しないように
 * 組み立てる（使える・使えないの判定は rule_engine.js の表）。
 *   答え方   … 口頭／手書き（出題者が判定）・ボタン（自動で判定）と、
 *              解答権（全員／条件を満たした人＝早押し／特定の人＝順番・指名）
 *   正解     … 正解時の得点の入れ方（一律・速さで傾斜・ヒント数・先着）
 *   誤答     … 間違えた時の問題の扱いと、間違えた人へのペナルティ
 *   勝ち方   … 得点制／サバイバル／勝ち抜け／タイムレース
 *   時間     … 制限時間と、解答者の持ち時間
 * 各タブは「基本」の設定だけを出し、細かい設定は「詳細設定」に入れる。
 * 一番上に、今のルールを短い札で並べる。
 * 説明文は置かない（DESIGN.md「7. 判断の基準」）。名前で分かる物に説明を付けず、
 * 1つの設定は1つのタブだけに置く（タブをまたいで「◯◯のタブで決めます」と書かない）。
 * =======================================================*/

window.App = window.App || {};

App.RulePanel = {
    SEL: 'width:100%; margin:0; padding:6px 8px; background:#1b1b20; border:1px solid #3a3a42; border-radius:8px; color:#fff; font-size:var(--fs-sm);',

    RE: function () { return window.App.RuleEngine; },
    Cfg: function () { return window.App.Config; },

    // ---------------------------------------------------------
    // 部品
    // ---------------------------------------------------------
    tiles: function (name, items, current) {
        // 選べるのが1つだけなら、押せる札にせず名前だけ
        if (items.length === 1) return `<p class="rp-fixed"><b>${items[0].label}</b></p>`;
        return `<div class="rp-tiles" data-n="${items.length}">${items.map(it => `
            <button type="button" class="rp-tile ${current === it.value ? 'on' : ''}" data-rp="${name}" data-val="${it.value}" ${it.disabled ? 'disabled' : ''} title="${it.disabled ? (it.why || '') : ''}">
                <span class="rp-tile-label">${it.label}</span>
                ${it.sub ? `<span class="rp-tile-sub">${it.sub}</span>` : ''}
            </button>`).join('')}</div>`;
    },
    row: function (label, inner) {
        return `<div class="rp-row"><span class="rp-row-label">${label}</span><div class="rp-row-body">${inner}</div></div>`;
    },
    select: function (id, opts, val) {
        return `<select id="${id}" style="${this.SEL}">${opts.map(o => `<option value="${o.v}" ${String(val) === String(o.v) ? 'selected' : ''}>${o.t}</option>`).join('')}</select>`;
    },
    head: function (t) { return `<div class="rp-head">${t}</div>`; },
    // 数字は選ばせずに自由に入れる — unit は単位、zero は「0 の時の意味」（例: なし）
    num: function (id, val, unit, opt) {
        const o = opt || {};
        let v = (val === undefined || val === null || val === '') ? '' : val;
        // 0 に意味がある欄（なし・しない など）は、0 の時は空にして、その意味を欄の中に薄く出す（「0＝なし」と書かない）
        if (o.zero && Number(v) === 0) v = '';
        const ph = o.zero || o.placeholder || '';
        return `<span class="rp-num"><span class="rp-num-box"><button type="button" class="rp-step" data-step="-1" aria-label="1つ減らす">−</button><input type="number" id="${id}"${o.cls ? ` class="${o.cls}"` : ''} value="${v}" ${o.min !== undefined ? `min="${o.min}"` : 'min="0"'} ${o.max !== undefined ? `max="${o.max}"` : ''} step="${o.step || 1}" inputmode="${o.step && o.step < 1 ? 'decimal' : 'numeric'}" placeholder="${ph}" ${o.zero ? 'data-zero="1"' : ''}><button type="button" class="rp-step" data-step="1" aria-label="1つ増やす">＋</button></span><span class="rp-num-unit">${unit || ''}</span></span>`;
    },
    // 順位ごとの点の表（配点「早い人ほど高得点」・「近い順」と、減点「解答順」で同じ形）
    rankTable: function (id, pts, other) {
        const cell = (cls, v) => `<input type="number" class="${cls}" value="${Number(v) || 0}" min="0" inputmode="numeric"><span class="rp-rank-unit">点</span>`;
        return `<div id="${id}" class="rp-ranks">${pts.map((v, i) => `<div class="rp-rank"><span class="rp-rank-n">${i + 1}位</span>${cell('rank-pt-input', v)}${pts.length > 1 ? `<button type="button" class="rp-rank-del" aria-label="${i + 1}位を消す">✕</button>` : ''}</div>`).join('')}
            <button type="button" class="rp-rank-add">＋ 順位を追加</button>
            <div class="rp-rank"><span class="rp-rank-rest">${pts.length + 1}位から下</span>${cell('rank-other-input', other)}</div></div>`;
    },
    //   save(点の並び, それより下の点) — 打つたび・足した時・消した時。足す・消すは表だけ描き直す
    wireRankTable: function (id, add, save) {
        const el = document.getElementById(id);
        if (!el) return;
        const n = (x) => Math.max(0, parseInt(x.value) || 0);
        const read = () => [[...el.querySelectorAll('.rank-pt-input')].map(n), n(el.querySelector('.rank-other-input'))];
        const put = (pts, other) => { save(pts, other); el.outerHTML = this.rankTable(id, pts, other); this.wireRankTable(id, add, save); };
        el.querySelectorAll('input').forEach(x => { x.oninput = x.onchange = () => save(...read()); });
        el.querySelector('.rp-rank-add').onclick = () => { const [p, o] = read(); put([...p, add], o); };
        el.querySelectorAll('.rp-rank-del').forEach((b, i) => { b.onclick = () => { const [p, o] = read(); p.splice(i, 1); put(p, o); }; });
    },
    // 入れた数字を読む（空や変な値は既定に）
    readNum: function (el, def, min, max) {
        let n = parseFloat(el.value);
        if (isNaN(n)) n = def;
        if (min !== undefined) n = Math.max(min, n);
        if (max !== undefined) n = Math.min(max, n);
        return n;
    },
    // おまけの設定は、各タブの一番下の「詳細設定」1つにまとめる（2026-12-13 持ち主と決めた）
    //   描く時は .rp-adv-src で包んでおき、描き終わったらここで1つの折りたたみへ移す。
    //   ほかの所が作った折りたたみ（解答回数・誤答者・1人プレイなど）も中身を取り出して同じ所へ（入れ子にしない）
    adv: function (html) { return html ? `<div class="rp-adv-src">${html}</div>` : ''; },
    gather: function (box, key) {
        if (!box) return;
        const parts = [...box.querySelectorAll('.rp-adv-src, details.rule-adv')].filter(el => !el.parentElement.closest('.rp-adv-src, details.rule-adv'));
        if (!parts.length) return;
        // 2026-12-14: 折りたたみはやめた。主な項目は1画面、全部は詳細設定の5タブ（applyView）なので、タブの中は全部並べる
        const det = document.createElement('div');
        det.className = 'rp-adv-in';
        const body = det;
        parts.forEach(el => {
            if (el.matches('details')) {
                const sum = el.querySelector(':scope > summary');
                const label = sum ? sum.textContent.trim() : '';
                if (label && label !== '詳細設定') body.insertAdjacentHTML('beforeend', this.head(label));
                const b = el.querySelector(':scope > .rule-adv-body') || el;
                [...b.childNodes].forEach(n => { if (n !== sum) body.appendChild(n); });
            } else {
                [...el.childNodes].forEach(n => body.appendChild(n));
            }
            el.remove();
        });
        if (!body.textContent.trim() && !body.querySelector('input,select,button')) return;
        box.appendChild(det);
    },
    note: function (t) { return t ? `<p class="rule-adv-note">${t}</p>` : ''; },
    // 名前だけでは何が起きるか分からない物を選んだ時だけ、結果を1行で（説明ではなく「こうなる」）
    result: function (t) { return t ? `<p class="rp-result">${t}</p>` : ''; },

    // ---------------------------------------------------------
    // 全体
    // ---------------------------------------------------------
    render: function (conf, questions, onChange) {
        const RE = this.RE();
        if (!RE || !conf) return;
        this._conf = conf;
        this._questions = questions;
        this._onChange = onChange;
        RE.normalize(conf, questions);
        this.renderSummary();
        if (conf.slideshow) { this.renderSlide(); return; }
        this.renderFormat(document.getElementById('creator-inline-mode-body'));
        this.renderCorrect(document.getElementById('creator-inline-correct'));
        this.renderWrong(document.getElementById('creator-inline-wrong-body'));
        this.renderPanel();
        this.appendHostPts(document.getElementById('creator-inline-correct'));
        this.renderWin(document.getElementById('creator-inline-gametype'));
        this.renderTime(document.getElementById('creator-inline-timelimit'));
        [['creator-inline-mode-body', 'fmt'], ['creator-inline-correct', 'correct'], ['creator-inline-wrong-body', 'wrong'], ['creator-inline-gametype', 'win'], ['creator-inline-timelimit', 'time']]
            .forEach(([id, k]) => this.gather(document.getElementById(id), k));
        this.arrange();
        this.applyView();
    },

    // 1画面（主な項目だけ）と詳細設定の5タブは、2026-12-22 にやめた（持ち主「全部を一度に」）。
    //   今は全部の行を1枚に、1問の流れの順の見出しで並べる（arrange）。上の帯は見出しへ飛ぶだけ。
    //   mainRules（rule_engine.js）は前の1画面の印で、今は使っていない
    BODY_IDS: ['creator-inline-mode-body', 'creator-inline-correct', 'creator-inline-wrong-body', 'creator-inline-gametype', 'creator-inline-timelimit'],
    isMainView: function () { return true; },

    // 見出しの並び — 問題形式は1問の流れの順。ゲームは遊びの順（2026-12-22 持ち主: ゲームは問題形式の並びに縛られなくていい）
    //   ただし「時間」はどの形でも最初の見出し（解答・引き方・進み方）のすぐ下（2026-12-29 持ち主）
    //   パネルの一覧（前の多答）は問題形式の見出しのまま、点を「取り方」と呼ぶ（listPanel）
    SECS: {
        quiz: [['q', '出題'], ['format', '解答'], ['time', '時間'], ['wrong', '誤答'], ['correct', '点'], ['win', '勝敗'], ['show', '見せ方']],
        panel: [['board', '盤'], ['format', '解答'], ['time', '時間'], ['wrong', '誤答'], ['correct', '取り方'], ['win', '勝敗'], ['show', '見せ方']],
        card: [['format', '引き方'], ['time', '時間'], ['correct', '1回の勝負'], ['win', '勝敗'], ['show', '見せ方']],
        rank: [['format', '正解'], ['time', '時間'], ['correct', '点'], ['reveal', '発表'], ['win', '勝敗'], ['show', '見せ方']],
        slide: [['format', '進み方'], ['time', '時間'], ['correct', '点']],
    },
    // 見出しと同じことを言う小見出しは出さない
    SAME_HEAD: { correct: ['配点'], time: ['時間'], format: ['解答'], win: ['勝敗'] },
    SEC_BODY: { format: 'creator-inline-mode-body', correct: 'creator-inline-correct', wrong: 'creator-inline-wrong-body', win: 'creator-inline-gametype', time: 'creator-inline-timelimit' },
    // 今の形の見出し — ヒット＆ブローだけの予想は最初の見出しが解答権だけなので「解答」、パネルの一覧（前の多答）は点を「取り方」（2026-12-29 持ち主）
    secList: function () {
        const kind = this.secKind(), ctx = this.ctx();
        const name = {};
        if (kind === 'rank' && (ctx.rpModes || []).length === 1 && ctx.rpModes[0] === 'hb') name.format = '解答';
        if (kind === 'quiz' && ctx.isMulti && !ctx.isPanel) name.correct = '取り方';
        return this.SECS[kind].map(([k, t]) => [k, name[k] || t]);
    },
    secKind: function () {
        const c = this._conf || {}, ctx = this.ctx();
        return c.slideshow ? 'slide' : ctx.isCard ? 'card' : ctx.isRankPick ? 'rank' : ctx.isPanel ? 'panel' : 'quiz';
    },
    // 見出しの箱（解答・点・誤答・勝敗・時間は元からある。出題・見せ方・盤・発表はここで作る）
    secWrap: function (key) {
        const root = document.getElementById('creator-inline-rules');
        let w = document.getElementById('creator-rules-sub-' + key);
        if (!w && root) {
            w = document.createElement('div');
            w.id = 'creator-rules-sub-' + key;
            w.innerHTML = `<div id="rp-sec-${key}"></div>`;
            root.appendChild(w);
        }
        return w;
    },
    secBody: function (key) {
        return document.getElementById(this.SEC_BODY[key] || ('rp-sec-' + key));
    },

    // 描いた行を1枚の並びに組み直す
    //   1. 札の並び → 名前の付いた1行（2〜4つで収まれば横の切り替え、収まらなければ今の値と ›）
    //   2. 決まっていて選べない物（解答権「一斉」・解答形式「ボタン」など）は出さない
    //   3. 行を見出しへ移す（問題文 → 出題、答えの見せ方・結果 → 見せ方 など）
    //   4. 見出しを付けて、流れの順に並べる
    arrange: function () {
        const root = document.getElementById('creator-inline-rules');
        if (!root || !this._conf) return;
        const kind = this.secKind();
        const secs = this.secList();
        ['q', 'show', 'board', 'reveal'].forEach(k => { const w = this.secWrap(k); const b = w && w.querySelector('#rp-sec-' + k); if (b) b.innerHTML = ''; });
        this.toRows(root);
        // 決まっている物 — 行の値（「時間切れ 問題 締め切り」など）は文字で残し、それ以外は見出しごと外す
        root.querySelectorAll('.rp-fixed').forEach(el => {
            if (el.closest('.rp-row-body')) return;
            const h = el.previousElementSibling;
            if (h && h.matches('.rp-head')) h.remove();
            el.remove();
        });
        root.querySelectorAll('.rp-panel-block > .rp-head').forEach(h => h.remove());
        const rowOf = (el) => el && (el.closest('.rp-row, .rp-check') || el);
        const move = (sel, key, noLabel) => {
            const body = this.secBody(key);
            root.querySelectorAll(sel).forEach(el => {
                const r = rowOf(el);
                if (!body || !r || body.contains(r)) return;
                const after = r.nextElementSibling && r.nextElementSibling.matches('.rp-result') ? r.nextElementSibling : null;
                if (noLabel) r.querySelector('.rp-row-label')?.remove();
                body.appendChild(r);
                if (after) body.appendChild(after);
            });
        };
        if (kind !== 'slide') {
            move('#rp-q-show, #rp-type-cps, #rp-hint-sec', 'q');
            move('#rp-open-style, #rp-result-each, #rp-score-view', 'show');
        }
        // 盤のルール（はさみ・1列ボーナス・並べる数）も「盤」へ（2026-12-29 持ち主）
        if (kind === 'panel') move('#rp-pb-front, #rp-pb-open, #rp-pb-pick, #rp-pb-img, #rp-pb-flip, #rp-pb-line, #rp-pb-len', 'board');
        if (kind === 'rank') move('[data-rp="rpReveal"]', 'reveal');
        // パネルの一覧（前の多答）: 指名した人（1つで交代／時間内は何個でも）は答え方なので「解答」へ
        move('#rp-multi-keep', 'format');
        if (kind === 'card') {
            const from = this.secBody('wrong'), to = this.secBody('correct');
            if (from && to) [...from.childNodes].forEach(n => to.appendChild(n));
        }
        // その場の点は点の見出しの一番下（足した物なので、連続正解・ボーナスの後ろ 2026-12-29 持ち主）
        const hostPts = root.querySelector('.rp-host-pts'), ptsBody = this.secBody('correct');
        if (hostPts && ptsBody) ptsBody.appendChild(hostPts);
        // 見出しの付いた箱を流れの順に。使わない見出し・空の見出しは隠す（applyView）
        const bar = document.getElementById('creator-rules-subtabs');
        const order = ['format', 'correct', 'wrong', 'win', 'time', 'q', 'show', 'board', 'reveal'];
        const pc = this.onPc();
        if (pc) this.pcRows(root);
        const use = new Map(secs);
        let last = bar;
        secs.forEach(([k]) => { const w = this.secWrap(k); if (w && last) { last.after(w); last = w; } });
        order.forEach(k => {
            const w = this.secWrap(k);
            if (!w) return;
            const body = this.secBody(k);
            // 見出しと同じことを言う小見出し・中身の無い小見出しは外す
            if (body) body.querySelectorAll('.rp-head').forEach(h => {
                const t = h.textContent.trim();
                const nx = h.nextElementSibling;
                if (t === use.get(k) || (this.SAME_HEAD[k] || []).includes(t) || !nx || nx.matches('.rp-head')) h.remove();
            });
            let head = w.querySelector(':scope > .rp-sec-head');
            if (head && (head.tagName === 'BUTTON') !== pc) { head.remove(); head = null; }
            if (!head) {
                head = document.createElement(pc ? 'button' : 'div');
                head.className = 'rp-sec-head';
                if (pc) { head.type = 'button'; head.onclick = () => this.fold(k, w.classList.contains('rp-shut')); }
                w.prepend(head);
            }
            head.textContent = use.get(k) || '';
            if (body) body.classList.toggle('rp-card', pc);
            // 「2問×1点では届かない」の知らせが入っている見出しは、たたんで隠さない
            if (pc) this.fold(k, this._open.has(k) || !!w.querySelector('#rp-win-short')); else w.classList.remove('rp-shut');
            const filled = !!(use.has(k) && body && body.querySelector('input, select, button, .rp-row, .rp-check'));
            w.dataset.rpSec = filled ? k : '';
        });
    },

    // PC（右の欄）: 見出しは▾で開け閉め。最初は全部たたむ（2026-12-31 持ち主「🔽みたいなので、縮めておいて」）。
    //   開けた見出しは、別のセットを開くまで覚える（host_creator.js resetPanels で空に）。1つ開けても、ほかは閉じない
    _open: new Set(),
    onPc: function () {
        const D = window.App.CreatorDesktop, root = document.getElementById('creator-inline-rules');
        return !!(D && D.isDesktop() && root && root.closest('#cp-right'));
    },
    fold: function (key, open) {
        const w = this.secWrap(key);
        if (!w) return;
        if (open) this._open.add(key); else this._open.delete(key);
        w.classList.toggle('rp-shut', !open);
        w.querySelector(':scope > .rp-sec-head')?.setAttribute('aria-expanded', String(!!open));
    },
    // PC: 行の形をそろえる — 単位は数の箱の中、誤答の行（host_config.js）も名前と操作の1行に
    pcRows: function (root) {
        root.querySelectorAll('.rp-num').forEach(n => {
            const box = n.querySelector('.rp-num-box'), unit = n.querySelector(':scope > .rp-num-unit');
            if (box && unit) box.querySelector('input').after(unit);
        });
        root.querySelectorAll('.cfg-row-head').forEach(h => {
            const r = h.parentElement;
            if (!r || r.closest('.rp-row')) return;
            const b = document.createElement('div');
            b.className = 'rp-row-body';
            [...r.childNodes].forEach(n => { if (n !== h) b.appendChild(n); });
            b.querySelectorAll(':scope > div').forEach(d => { if (d.style.flex) d.style.flex = '0 1 auto'; });
            r.appendChild(b);
            r.classList.add('rp-row');
            r.style.marginBottom = '';
            h.className = 'rp-row-label';
        });
        root.querySelectorAll('.rp-pick').forEach(p => this.dimNone(p));
    },
    // 今の値が「なし」の時は控えめに（入れた値だけが白く見える）
    dimNone: function (pick) { pick.classList.toggle('is-none', /^(なし|しない)$/.test(pick.textContent.trim())); },

    // 札の並び（.rp-tiles）を、すぐ上の小見出しを名前にした1行にする
    toRows: function (root) {
        // たたんである間は幅が0なので、見えている親の幅で測る（開いた時と、選んで描き直した後で、横の並びと「今の値 ›」が入れ替わった 2026-12-31）
        let wide = root;
        while (wide && !wide.clientWidth) wide = wide.parentElement;
        const avail = Math.max(240, ((wide && wide.clientWidth) || 358) - 2);
        // 1文字の幅と左右の余白 — PCは札の余白が広いので、きつめに測る（「サバイバル」「得点と順位」が2行に折れていた 2026-12-29）
        const Mo = window.App.CreatorMobile, onPhone = !!(Mo && Mo.isMobile && Mo.isMobile());
        const fitW = (l) => l.length * (onPhone ? 13 : 15) + (onPhone ? 8 : 18);
        root.querySelectorAll('.rp-tiles').forEach(tiles => {
            if (tiles.closest('.rp-row')) return;
            const head = tiles.previousElementSibling && tiles.previousElementSibling.matches('.rp-head') ? tiles.previousElementSibling : null;
            const name = head ? head.textContent.trim() : '';
            const row = document.createElement('div');
            row.className = 'rp-row' + (name ? '' : ' rp-row-full');
            row.innerHTML = name ? `<span class="rp-row-label">${name}</span><div class="rp-row-body"></div>` : '<div class="rp-row-body"></div>';
            tiles.before(row);
            row.querySelector('.rp-row-body').appendChild(tiles);
            if (head) head.remove();
            const btns = [...tiles.querySelectorAll('.rp-tile')];
            const labels = btns.map(b => (b.querySelector('.rp-tile-label') || b).textContent.trim());
            // 1つあたりの幅に名前が収まるか（14pxの字・左右の余白）
            const per = (name ? avail - 104 : avail) / Math.max(1, btns.length);
            //   rp-sum: 長さのちがう短い言葉は、同じ幅で割らずに合わせた幅で（解説「一緒に・次の画面・なし」）
            const fits = btns.length <= 4 && (tiles.classList.contains('rp-sum') ? labels.reduce((n, l) => n + fitW(l), 0) <= avail - 128 : labels.every(l => fitW(l) <= per));
            if (fits) { tiles.classList.add('rp-seg'); return; }
            // 収まらない時は、今の値と › の1行。押すと一覧（App.Dialog.choose）から選ぶ
            tiles.classList.add('rp-pick-list');
            const on = btns.find(b => b.classList.contains('on')) || btns[0];
            const pick = document.createElement('button');
            pick.type = 'button';
            pick.className = 'rp-pick';
            pick.innerHTML = `<span>${on ? (on.querySelector('.rp-tile-label') || on).textContent.trim() : ''}</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
            pick.onclick = async () => {
                const D = window.App.Dialog;
                const open = btns.filter(b => !b.disabled);
                if (!D || !D.choose) return;
                const i = await D.choose('', open.map((b, j) => ({ label: labels[btns.indexOf(b)], value: j, kind: b.classList.contains('on') ? 'now' : 'plain' })), { title: name, list: true });
                if (i === null || i === undefined) return;
                const b = open[i];
                if (b && !b.classList.contains('on')) b.click();
            };
            tiles.before(pick);
        });
        // プルダウンも同じ形に — 横の切り替えにできる物（3つまで・短い言葉の6つまで）はスマホが切り替えにする（creator_mobile.js segmentSelects）。
        //   それより長い物（誤答者「答え直しなし／◯秒停止…」など）は、今の値と › にして一覧から選ぶ
        //   PC もプルダウンは使わない（2026-12-29 持ち主 — 部品は 横の切り替え・今の値と ›・−数＋・スイッチ の4つ）: 行に収まる物は横の切り替え、収まらない物は今の値と ›
        const M = window.App.CreatorMobile, phone = !!(M && M.isMobile && M.isMobile());
        root.querySelectorAll('select').forEach(sel => {
            if (sel.classList.contains('seg-src') || sel.closest('#creator-rules-sub-format > div[style*="display:none"]')) return;
            const opts = [...sel.options];
            const short = opts.every(o => o.text.trim().length <= 5);
            if (opts.length < 2) return;
            if (phone && (opts.length <= 3 || (opts.length <= 6 && short))) return;
            // 行の中で1つだけの選択（数の欄などと並んでいない物）は、収まれば横の切り替え
            const own = sel.parentElement && sel.parentElement.matches('.rp-row-body') && sel.parentElement.querySelectorAll('input, select, button').length === 1;
            if (!phone && own && opts.length <= 4 && opts.every(o => fitW(o.text.trim()) <= (avail - 104) / opts.length)) { this.selSeg(sel, opts); return; }
            let name = '';
            for (let e = sel.parentElement; e && e !== root; e = e.parentElement) {
                const h = e.querySelector(':scope > .rp-row-label, :scope > .cfg-row-head');
                if (h) { name = h.textContent.trim(); break; }
            }
            const pick = document.createElement('button');
            pick.type = 'button';
            pick.className = 'rp-pick';
            const cur = opts.find(o => o.value === sel.value) || opts[0];
            pick.innerHTML = `<span></span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
            pick.firstChild.textContent = cur ? cur.text : '';
            pick.onclick = async () => {
                const D = window.App.Dialog;
                if (!D || !D.choose) return;
                const v = await D.choose('', opts.map(o => ({ label: o.text, value: o.value, kind: o.value === sel.value ? 'now' : 'plain' })), { title: name, list: true });
                if (v === null || v === undefined || v === sel.value) return;
                sel.value = v;
                pick.firstChild.textContent = (opts.find(o => o.value === v) || {}).text || '';
                this.dimNone(pick);
                sel.dispatchEvent(new Event('input', { bubbles: true }));
                sel.dispatchEvent(new Event('change', { bubbles: true }));
            };
            sel.classList.add('seg-src');
            sel.after(pick);
        });
    },

    // プルダウンを横の切り替えにする（PC。スマホは creator_mobile.js segmentSelects）— 押すと元のプルダウンの値を変えて change を送る
    selSeg: function (sel, opts) {
        const seg = document.createElement('div');
        seg.className = 'rp-tiles rp-seg';
        seg.dataset.n = String(opts.length);
        opts.forEach(o => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'rp-tile' + (o.value === sel.value ? ' on' : '');
            const l = document.createElement('span');
            l.className = 'rp-tile-label';
            l.textContent = o.text.trim();
            b.appendChild(l);
            b.onclick = () => {
                if (sel.value === o.value) return;
                sel.value = o.value;
                seg.querySelectorAll('.rp-tile').forEach(x => x.classList.toggle('on', x === b));
                sel.dispatchEvent(new Event('input', { bubbles: true }));
                sel.dispatchEvent(new Event('change', { bubbles: true }));
            };
            seg.appendChild(b);
        });
        sel.classList.add('seg-src');
        sel.after(seg);
    },

    applyView: function () {
        const root = document.getElementById('creator-inline-rules');
        if (!root || !this._conf) return;
        root.classList.remove('rp-main-view');
        root.querySelectorAll('.rp-off').forEach(el => el.classList.remove('rp-off', 'hidden'));
        const kind = this.secKind();
        const secs = this.secList().filter(([k]) => { const w = this.secWrap(k); return w && w.dataset.rpSec === k; });
        ['format', 'correct', 'wrong', 'win', 'time', 'q', 'show', 'board', 'reveal'].forEach(k => {
            const w = this.secWrap(k);
            if (w) w.classList.toggle('hidden', !secs.some(([x]) => x === k));
        });
        // 上の帯 — 見出しへ飛ぶ（3つ以上ある時だけ）
        const bar = document.getElementById('creator-rules-subtabs');
        if (bar) {
            bar.innerHTML = secs.map(([k, t]) => `<button type="button" class="creator-rules-subtab-btn" data-rules-subtab="${k}">${t}</button>`).join('');
            bar.classList.toggle('hidden', secs.length < 3 || this.onPc()); // PCは見出しが▾で開け閉めなので、飛ぶ帯は出さない
            const go = (k, smooth) => {
                const w = this.secWrap(k);
                bar.querySelectorAll('.creator-rules-subtab-btn').forEach(b => b.classList.toggle('on', b.dataset.rulesSubtab === k));
                if (w && this.onPc()) this.fold(k, true);
                if (w && !w.classList.contains('hidden')) w.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
            };
            bar.querySelectorAll('.creator-rules-subtab-btn').forEach(b => { b.onclick = () => go(b.dataset.rulesSubtab, true); });
            const first = bar.querySelector('.creator-rules-subtab-btn');
            if (first) first.classList.add('on');
            // 設定の一覧などから「勝敗」を押して開いた時は、そこまで動かす（1回だけ）
            const C = window.App.Creator;
            const want = C && C.rulesSubTab && C.rulesSubTab !== 'main' ? C.rulesSubTab : null;
            if (want) {
                C.rulesSubTab = 'main';
                const k = kind === 'card' && want === 'wrong' ? 'correct' : want;
                if (secs.some(([x]) => x === k)) requestAnimationFrame(() => go(k, false));
            }
        }
    },

    // スライドショー — ルールは遊び方（書く画面の上のタブ）で決まる。ここは点と秒数だけ（詳細設定も無い。2026-12-18 持ち主の指示）
    // 流れる4択・流れる2択の時間
    flowRows: function (conf) {
        const RE = this.RE();
        return this.row('読む時間', this.num('rp-flow-lead', RE.flowLead(conf), '秒', { min: 0, step: 0.5, zero: 'なし' }))
            + this.row('流れる間隔', this.num('rp-flow-sec', RE.flowSec(conf), '秒ごと', { min: 1, step: 0.5 }));
    },
    renderSlide: function () {
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        ['creator-inline-mode-body', 'creator-inline-wrong-body', 'creator-inline-gametype'].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ''; });
        document.querySelectorAll('.rp-panel-block').forEach(el => el.remove());
        const k = RE.slideKind(conf, ctx.firstType);
        const pts = (conf.uniformPts !== undefined && conf.uniformPts !== '') ? Number(conf.uniformPts) || 0 : 1;
        // 一問一答のタブ（ノンストップ／リレー）は、まずゲームスタイル（2026-12-20 持ち主の指示: やることは同じなので、タブでなくここで決める）
        //   ノンストップは答える人も（全員＝スマホに打つ／順番＝口頭で1人1問）
        const mb = document.getElementById('creator-inline-mode-body');
        // 問題を入れた後は書く画面の上のタブ（一問一答／流れる4択）が消えるので、ここに今の遊び方の名前だけ（2026-12-24 確認 20）
        const fixedKind = (window.App.Data.createdQuestions || []).length || (window.App.Creator && window.App.Creator.editingIndex !== null)
            ? this.row('遊び方', `<p class="rp-fixed"><b>${window.App.PlayStyle.SLIDE_TABS.find(x => x[0] === window.App.PlayStyle.slideGroup(k))[1]}</b></p>`) : '';
        if (mb) mb.innerHTML = fixedKind;
        if (mb && (k === 'nonstop' || k === 'relay')) {
            const PS = window.App.PlayStyle, C = window.App.Creator;
            const go = (to) => { if (PS && C) PS.switchSlide(C, k, to); };
            mb.innerHTML = `${fixedKind}${this.head('ゲームスタイル')}${this.tiles('slidestyle', [{ value: 'nonstop', label: 'ノンストップ' }, { value: 'relay', label: 'リレー' }], k)}`
                + (k === 'nonstop' ? `${this.head('答える人')}${this.tiles('slidewho', [{ value: 'all', label: '全員' }, { value: 'turn', label: '順番' }], conf.mode === 'turn' ? 'turn' : 'all')}` : '')
                // 正解の発表（2026-12-25 持ち主のタイムショック風: 答えも待たず、問題だけが続く）— なしは第◯問・解答・正解の画面をはさまない（host_studio.js _slideNoReveal）
                + (k === 'nonstop' ? `${this.head('正解の発表')}${this.tiles('slidereveal', [{ value: 'each', label: '1問ごと' }, { value: 'none', label: 'なし' }], conf.slideNoReveal ? 'none' : 'each')}` : '');
            mb.querySelectorAll('[data-rp="slidestyle"]').forEach(b => {
                b.onclick = () => { if (b.dataset.val !== k) go(b.dataset.val); };
            });
            mb.querySelectorAll('[data-rp="slidewho"]').forEach(b => {
                b.onclick = () => go(b.dataset.val === 'turn' ? 'nonstop_turn' : 'nonstop');
            });
            mb.querySelectorAll('[data-rp="slidereveal"]').forEach(b => {
                b.onclick = () => {
                    const none = b.dataset.val === 'none';
                    if (!!conf.slideNoReveal === none) return;
                    if (none) conf.slideNoReveal = true; else delete conf.slideNoReveal;
                    this.changed();
                };
            });
        }
        // 流れる4択の答え方 — 全員（1人1回）か、早い者勝ち（流れているカードを最初に押した人が取る。2027-01-01 持ち主のカード奪取クイズ）
        const grab = k === 'pick' && conf.flowBy === 'grab';
        if (mb && k === 'pick') {
            mb.innerHTML = `${fixedKind}${this.head('答え方')}${this.tiles('flowby', [{ value: 'all', label: '全員' }, { value: 'grab', label: '早い者勝ち' }], grab ? 'grab' : 'all')}`
                + `${this.head('残り枚数')}${this.tiles('flowhide', [{ value: 'show', label: '表示' }, { value: 'hide', label: '？' }], RE.flowHide(conf) ? 'hide' : 'show')}`;
            const pick = (name, on, set) => mb.querySelectorAll(`[data-rp="${name}"]`).forEach(b => { b.onclick = () => { if (b.dataset.val === on) return; set(b.dataset.val); this.changed(); }; });
            pick('flowby', grab ? 'grab' : 'all', (v) => { 
                if (v !== 'grab') { delete conf.flowBy; return; }
                conf.flowBy = 'grab';
                if (conf.flowLoss === undefined || conf.flowLoss === null) conf.flowLoss = RE.onePt(conf); // 誤答の点は、最初は正解と同じ
            });
            pick('flowhide', RE.flowHide(conf) ? 'hide' : 'show', (v) => { if (v === 'hide') conf.flowHide = true; else delete conf.flowHide; });
        }
        const cor = document.getElementById('creator-inline-correct');
        // 流れる2択は、言葉1つごとの点と、全部合った時に足す点
        if (cor) cor.innerHTML = `${this.head('配点')}${this.row(k === 'two' ? '正解1つ' : '正解', this.num('rp-uniform', pts, '点', { min: 0 }))}${k === 'two' ? this.row('全部正解', this.num('rp-flow-all', Number(conf.flowAllBonus) || 0, '点', { min: 0, zero: 'なし' })) : ''}${grab ? this.row('誤答', this.num('rp-flow-loss', RE.grabLoss(conf), '点減点', { min: 0, zero: 'なし' })) : ''}`;
        this.appendHostPts(cor);
        const tm = document.getElementById('creator-inline-timelimit');
        if (tm) {
            tm.innerHTML = `${this.head('時間')}${k === 'relay' ? this.row('答える時間', this.num('rp-answer-sec', Number(conf.answerSec) || 10, '秒', { min: 1 }))
                : RE.FLOW_SEC[k] ? this.flowRows(conf)
                : this.row('1問', this.num('rp-t-secs', parseFloat(conf.timeLimitSeconds) || 10, '秒', { min: 1 }))}`;
        }
        const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onchange = (e) => { fn(e.target); this.soft(); try { window.App.PlayStyle && window.App.PlayStyle.updateChip(); } catch (er) { /* noop */ } }; };
        on('rp-uniform', (el) => { conf.uniformPts = this.readNum(el, 1, 0, 999); });
        on('rp-answer-sec', (el) => { conf.answerSec = this.readNum(el, 10, 1, 600); });
        on('rp-flow-sec', (el) => { conf.flowSec = this.readNum(el, 3, 1, 60); });
        on('rp-flow-lead', (el) => { conf.flowLead = this.readNum(el, 0, 0, 60); });
        on('rp-flow-all', (el) => { conf.flowAllBonus = this.readNum(el, 0, 0, 999); });
        on('rp-flow-loss', (el) => { conf.flowLoss = this.readNum(el, 0, 0, 999); });
        on('rp-t-secs', (el) => { conf.timeLimitSeconds = this.readNum(el, 10, 1, 3600); });
        this.arrange();
        this.applyView();
    },

    // ---------------------------------------------------------
    // 司会者の点の札（どの形式でも点の見出しの最後に）— 最初から「札を出す」。「なし」（hostPts: false）のセットだけ司会者の画面に出ない
    //   配点「司会が決める」の時は札がいつも要るので、なし／あり は出さず札の点だけ
    // ---------------------------------------------------------
    appendHostPts: function (box) {
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        if (!box || !RE.can('hostPts', ctx, conf).ok) return;
        const forced = conf.scoreType === 'host';
        const list = RE.hostChips(conf);
        const on = !!list;
        // 自分で書いていない札は、その問題やマスの配点に付いてくる（rule_card.js chipPts）— 数でなく「配点と同じ」と薄く出す。消すとここに戻る
        const own = Array.isArray(conf.hostPts) && conf.hostPts.length > 0;
        const txt = own || forced ? (list || []).map(n => RE.chipText(n)).join(' ') : '';
        const html = (forced ? '' : this.row('その場の点', this.select('rp-host-on', [{ v: 'off', t: 'なし' }, { v: 'on', t: '札を出す' }], on ? 'on' : 'off')))
            + (on ? this.row('点の札', `<input type="text" id="rp-host-pts" value="${txt}" placeholder="配点と同じ" data-num="list" min="-999" autocomplete="off" style="${this.SEL}">`) : '');
        const wrap = document.createElement('div');
        wrap.className = 'rp-host-pts';
        wrap.innerHTML = html;
        box.appendChild(wrap);
        const sel = wrap.querySelector('#rp-host-on');
        if (sel) sel.onchange = () => {
            if (sel.value === 'on') delete conf.hostPts; // 書いていない札は、配点と同じ
            else conf.hostPts = false;
            this.changed();
        };
        const inp = wrap.querySelector('#rp-host-pts');
        if (inp) inp.onchange = () => {
            const v = RE.parseChips(inp.value);
            if (v.length) conf.hostPts = v; else delete conf.hostPts;
            inp.value = v.length || forced ? RE.hostChips(conf).map(n => RE.chipText(n)).join(' ') : '';
            this.soft();
        };
    },

    changed: function () {
        if (this._onChange) this._onChange();
        else this.render(this._conf, this._questions, null);
        this.pickChanged();
        // 上の遊び方の札も、変えたその場で合わせる（「賭ける」にしても「同じ点」のままだった）
        try { window.App.PlayStyle && window.App.PlayStyle.updateChip(); } catch (e) { /* noop */ }
    },

    // 文字を打っている間は描き直さず、遊び方の文だけ更新する
    soft: function () { this.renderSummary(); this.refreshWinShort(); },

    // 勝ち抜けの目標が「問題の数×点」で届かない時の知らせ — 一律の配点の時だけ数えられる（届く時は空）
    winShort: function (conf) {
        if (!conf || conf.gameType !== 'winthrough') return '';
        const nQ = ((window.App.Data && window.App.Data.createdQuestions) || []).length;
        if (!nQ) return '';
        const tgt = Number(conf.winTarget) || 5;
        if (conf.winBy === 'correct') return nQ < tgt ? `${nQ}問では届かない` : '';
        if ((conf.scoreType || 'uniform') !== 'uniform') return '';
        const per = conf.uniformPts !== undefined && conf.uniformPts !== '' ? Number(conf.uniformPts) || 0 : 1;
        return nQ * per < tgt ? `${nQ}問×${per}点では届かない` : '';
    },
    // 正解の点を打ち変えた時（描き直さない時）も、知らせを出し入れする
    refreshWinShort: function () {
        const box = document.getElementById('creator-inline-gametype');
        const target = box && box.querySelector('#rp-win-target');
        if (!target) return;
        const t = this.winShort(this._conf);
        let p = box.querySelector('#rp-win-short');
        if (!t) { if (p) p.remove(); return; }
        if (!p) {
            const row = target.closest('.rp-row');
            if (!row) return;
            p = document.createElement('p'); p.className = 'rp-result'; p.id = 'rp-win-short';
            row.after(p);
        }
        p.textContent = t;
        if (this.onPc()) this.fold('win', true);
    },

    renderSummary: function () {
        const box = document.getElementById('creator-rules-summary');
        if (!box) return;
        box.innerHTML = ''; // 上の札（早押し・口頭／1点…）は下のタブと同じことなので出さない。箱はタブの位置を測る目印に残す
    },

    // 今のルールを短い札に（解答権・解答形式 ／ 配点 ／ 誤答 ／ 勝敗 ／ 時間）
    chips: function () {
        const c = this._conf, RE = this.RE(), ctx = this.ctx();
        const out = [];
        const who = ctx.isDobon ? 'ドボン' : ctx.isBlackjack ? 'カウントアップ' : ctx.nearPin ? '数字予想・一斉' : (RE.WHO[c.mode] || {}).label;
        const how = ctx.nearPin ? '' : (RE.ANSWER_BY.find(a => a.value === ctx.answerBy) || {}).label;
        out.push([who, ctx.isPanel ? (ctx.panelWrite ? '手書き' : '口頭') : how].filter(Boolean).join('・'));
        if (!['timerace', 'territory', 'survival'].includes(c.gameType)) {
            const st = c.scoreType;
            out.push(this.panelOwnPts(ctx) ? (c.panelScore === 'count' && !ctx.panelBoard ? '枚数' : 'マスの点') : st === 'host' ? '司会が決める' : st === 'bet' ? '賭ける' : st === 'ranked' ? '早い人ほど高得点' : st === 'near' ? '近い順' : st === 'time' ? '残り秒数' : st === 'hint' ? '少ないヒントほど高得点' : st === 'pos' ? '順位ごとの点'
                : st === 'first' ? `先着${parseInt(c.firstN) || 1}人` : `${(c.uniformPts !== undefined && c.uniformPts !== '') ? c.uniformPts : 1}点`);
        }
        const loss = Number(c.wrongDeduct) || (c.mode === 'buzz' ? Number(c.buzzDeduct) || 0 : 0);
        if (RE.hasRankLoss(c) && c.gameType !== 'survival' && c.gameType !== 'timerace') out.push(`誤答 ${RE.rankLossText(c)}`);
        else if (loss > 0 && !RE.lossByRank(c) && c.scoreType !== 'bet' && c.gameType !== 'survival' && c.gameType !== 'timerace') out.push(`誤答 −${loss}点`);
        const give = RE.wrongGiveN(c, (this._questions || [])[0]);
        if (give) out.push(`誤答${give}回で相手に点`);
        if (c.nearOver === 'out') out.push('超えたら失格');
        if (c.multiMost) out.push('正解の数で競う');
        const win = {
            score: '得点制',
            survival: `サバイバル ${c.survivalLives || 1}回で脱落`,
            winthrough: `${Number(c.winTarget) || 5}${c.winBy === 'correct' ? '問正解' : '点'}で勝ち抜け`,
            timerace: 'タイムレース',
            territory: '陣取り',
        }[c.gameType || 'score'];
        if (win) out.push(win);
        if (c.timeLimitEnabled === 'on') {
            const sec = parseFloat(c.timeLimitSeconds) || 10;
            out.push(c.timerKind === 'pool' ? `全体 ${sec}秒` : c.timerKind === 'personal' ? `持ち時間 ${sec}秒` : `1問 ${sec}秒`);
        }
        return out.filter(Boolean);
    },

    ctx: function () { return this.RE().context(this._conf, this._questions); },

    // ---------------------------------------------------------
    // 答え方（答え方の3つと、解答権の3つ）
    // ---------------------------------------------------------
    renderFormat: function (box) {
        if (!box) return;
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        // 答え方 — 口頭と手書きは、同じ系統の形式（一問一答・多答・連想）なら切り替えられる
        const subSel = document.getElementById('creator-opt-subtype');
        const subOpts = subSel ? [...subSel.options].map(o => o.value) : [];
        const hasOral = subOpts.some(v => /_oral$/.test(v));
        const hasWritten = subOpts.some(v => /_written$/.test(v));
        const by = ctx.answerBy;
        const answerTiles = RE.ANSWER_BY.map(a => {
            let disabled = false, why = '';
            if (a.value === 'button') { disabled = by !== 'button'; why = '択一・並べ替えなど、ボタンで選ぶ形式の時です'; }
            else if (by === 'button') { disabled = true; why = '一問一答・多答・連想の時に選べます'; }
            else if (a.value === 'oral') { disabled = (!hasOral && by !== 'oral') || conf.mode === 'normal'; if (conf.mode === 'normal') why = '一斉は全員が同時に答えるので、手書きです'; }
            else if (a.value === 'written') {
                disabled = !hasWritten && by !== 'written';
                // 連想の早押しは口頭だけ（早押し×手書きの進め方は一問一答だけにある）
                if (ctx.isAssoc && conf.mode === 'buzz') { disabled = true; why = '連想の早押しは口頭'; }
            }
            return { value: a.value, label: a.label, disabled, why };
        });

        // 解答権 — 遊び方を選ぶ画面と同じ4つ（早押し／全員で／順番に／指名して）を1段で
        const modes = RE.modes(ctx);
        const allowed = (m) => { const x = modes.find(y => y.value === m); return !!(x && !x.disabled && !x.hidden); };
        const whyOf = (m) => { const x = modes.find(y => y.value === m); return (x && x.reason) || 'この形式では使えません'; };
        // 口頭の形式（一問一答・連想）は、手書きに切り替えれば一斉にできる
        const viaWritten = (m) => m === 'normal' && !allowed('normal') && ctx.isOral && hasWritten && !ctx.isMulti && !ctx.isPanel && !ctx.isDobon && !ctx.isBlackjack;
        // 説明は付けない。一斉を選ぶと手書きに切り替わる時だけ、それを札に添える
        const modeTiles = RE.WHO_ORDER.map(m => ({ value: m, label: RE.WHO[m].label, sub: viaWritten(m) ? '手書きのみ' : '', disabled: !allowed(m) && !viaWritten(m), why: whyOf(m) }));

        // ニアピン（数字予想の一斉に近い数）— 一斉に数を打つだけ。めくり方だけ選べる
        if (ctx.nearPin) {
            box.innerHTML = `
                ${this.head('解答権')}
                <p class="rp-fixed"><b>一斉</b></p>
                ${this.head('解答形式')}
                <p class="rp-fixed"><b>数を打つ</b></p>
                ${this.adv(this.row('答えの見せ方', this.select('rp-open-style', [{ v: 'all', t: '一斉' }, { v: 'one', t: '1人ずつ' }], conf.openStyle === 'one' ? 'one' : 'all')))}`;
            const os1 = box.querySelector('#rp-open-style');
            if (os1) os1.onchange = () => { conf.openStyle = os1.value === 'one' ? 'one' : null; this.soft(); };
            return;
        }
        // スライドショー — 解答権は答え方で決まる物だけ（RuleEngine.slideModes）。答え方は書く画面の上のタブ
        if (conf.slideshow) {
            const sm = RE.slideModes(ctx, conf);
            box.innerHTML = `
                ${this.head('解答権')}
                ${this.tiles('mode', sm.map(m => ({ value: m, label: RE.WHO[m].label })), conf.mode || 'normal')}
                ${this.head('進め方')}
                ${this.row('正解のあと', this.select('rp-auto-next', [{ v: 'wait', t: '正解発表' }, { v: 'next', t: 'すぐ次へ' }], conf.autoNextOnCorrect ? 'next' : 'wait'))}`;
            const an = box.querySelector('#rp-auto-next');
            if (an) an.onchange = () => { conf.autoNextOnCorrect = an.value === 'next'; this.soft(); };
            box.querySelectorAll('[data-rp="mode"]').forEach(b => {
                b.onclick = () => { if (b.dataset.val === conf.mode) return; conf.mode = b.dataset.val; this.changed(); };
            });
            return;
        }
        // ゲーム（ダウト・数字予想）は進め方が決まっている — 選ぶものは出さず、進め方だけ
        if (ctx.isDobon || ctx.isBlackjack) {
            box.innerHTML = `
                ${this.head('解答権')}
                <p class="rp-fixed"><b>順番</b></p>
                <div id="rp-mode-detail"></div>`;
            const detail = box.querySelector('#rp-mode-detail');
            if (ctx.isDobon && conf.mode === 'turn') {
                detail.innerHTML = this.Cfg()._modeDetailFieldsHtml('turn', conf, ctx.qType, true).replace(/<p class="rule-basic-note">[^<]*<\/p>/, '');
                this.Cfg()._wireModeDetailFields(detail, 'turn', conf, () => this.changed());
            }
            return;
        }
        // パネル: 1対1は口頭で「◯番、答え」と言う形式。1対多は口頭／手書き（前は書く画面の上の切り替え 2026-12-31）
        const PBw = window.App.PanelBoard, sayNow = !!(PBw && PBw.active && PBw.formKey() === 'many');
        const answerHtml = ctx.isPanel
            ? (sayNow ? `${this.head('解答形式')}${this.tiles('pbWrite', [{ value: 'oral', label: '口頭' }, { value: 'write', label: '手書き' }], PBw.write ? 'write' : 'oral')}` : `${this.head('解答形式')}<p class="rp-fixed"><b>口頭</b></p>`)
            : this.answerByHtml(answerTiles, by, ctx);
        box.innerHTML = `
            ${this.head('解答権')}
            ${this.tiles('mode', modeTiles.filter(t => !t.disabled || t.value === conf.mode), conf.mode)}
            ${answerHtml}
            ${(conf.mode === 'normal' || ctx.writtenBuzz) && ctx.firstType === 'free_written' && !ctx.nearPin ? this.row('書き方', this.select('rp-write-by', [{ v: 'hand', t: '手書き' }].concat(conf.mode === 'normal' ? [{ v: 'keyboard', t: 'キーボード' }] : [], [{ v: 'search', t: 'Wiki検索' }]), conf.writeBy === 'search' ? 'search' : conf.writeBy === 'keyboard' && conf.mode === 'normal' ? 'keyboard' : 'hand')) : ''}
            <div id="rp-mode-detail"></div>
            ${conf.mode === 'nominate' && !ctx.isPanel ? this.adv(this.row('指名する人', this.select('rp-nom-by', [{ v: 'host', t: '司会者' }, { v: 'winner', t: '前の正解者' }], conf.nominateBy === 'winner' ? 'winner' : 'host'))) : ''}
            ${conf.mode === 'turn' ? this.adv(this.row('最初の人', this.select('rp-turn-first', [{ v: 'seat', t: '席順' }, { v: 'low', t: '点の低い人から' }], conf.turnFirst === 'low' ? 'low' : 'seat'))) : ''}
            ${conf.mode === 'normal' && !ctx.isDobon && !ctx.isBlackjack ? this.adv(this.row('答えの見せ方', this.select('rp-open-style', [{ v: 'all', t: '一斉' }, { v: 'one', t: '1人ずつ' }], conf.openStyle === 'one' ? 'one' : 'all'))) : ''}
            ${ctx.writtenBuzz ? this.writtenBuzzHtml(conf) : ''}
            ${/^free/.test((window.App.Creator && window.App.Creator.currentType) || ctx.firstType || '') ? `
            ${this.head('問題文')}
            <label class="rp-check"><input type="checkbox" id="rp-q-show" ${conf.readAloud ? '' : 'checked'}><span>画面に表示</span></label>` : ''}`;

        // 解答権ごとの詳細（全員：解答回数・1タップ確定／順番：回し方）
        const detail = box.querySelector('#rp-mode-detail');
        if (conf.mode === 'normal' || (conf.mode === 'turn' && ctx.isDobon)) {
            detail.innerHTML = this.Cfg()._modeDetailFieldsHtml(conf.mode, conf, ctx.qType, ctx.isDobon).replace(/<p class="rule-basic-note">[^<]*<\/p>/, '');
            this.Cfg()._wireModeDetailFields(detail, conf.mode, conf, () => this.changed());
        }

        if (ctx.writtenBuzz) this.wireWrittenBuzz(box, conf);
        const wb = box.querySelector('#rp-write-by');
        if (wb) wb.onchange = () => {
            conf.writeBy = ['keyboard', 'search'].includes(wb.value) ? wb.value : null;
            this.soft();
            // 作る画面の「正解の記事」を出す・消す
            if (window.App.Creator && window.App.Creator.renderWikiBlock) window.App.Creator.renderWikiBlock();
        };
        const os = box.querySelector('#rp-open-style');
        if (os) os.onchange = () => { conf.openStyle = os.value === 'one' ? 'one' : null; this.soft(); };
        // 回し方 — 指名する人（司会者／前の正解者）・最初の人（席順／点の低い人から。カードと同じ言葉 2026-12-29）
        const nb = box.querySelector('#rp-nom-by');
        if (nb) nb.onchange = () => { conf.nominateBy = nb.value === 'winner' ? 'winner' : null; this.soft(); };
        const tf = box.querySelector('#rp-turn-first');
        if (tf) tf.onchange = () => { conf.turnFirst = tf.value === 'low' ? 'low' : null; this.soft(); };
        // 問題文を画面に表示（外すと司会者の読み上げだけ = conf.readAloud）
        const qs = box.querySelector('#rp-q-show');
        if (qs) qs.onchange = () => { conf.readAloud = !qs.checked || null; this.changed(); };
        box.querySelectorAll('[data-rp="pbWrite"]').forEach(b => { b.onclick = () => { PBw.setWrite(b.dataset.val === 'write'); this.changed(); }; });
        box.querySelectorAll('[data-rp="answerBy"]').forEach(b => {
            b.onclick = () => {
                let v = b.dataset.val;
                // 文字・4択は口頭の問題のまま、設定だけ変える。時計が無ければ5秒から
                const pick = v === 'letter' || v === 'four' ? v : null;
                if (v === RE.howKey(conf, ctx)) return;
                conf.ansPick = pick;
                if (pick && !(Number(conf.answerSec) > 0)) conf.answerSec = 5;
                if (pick) v = 'oral';
                if (v === by) { this.changed(); return; }
                if (!subSel || v === 'button') return;
                const opt = subOpts.find(o => o.endsWith('_' + v));
                if (!opt) return;
                subSel.value = opt;
                subSel.dispatchEvent(new Event('change', { bubbles: true }));
            };
        });
        const setMode = (m) => {
            conf.mode = m;
            const ms = document.getElementById('creator-mode-select');
            if (ms) ms.value = m;
            this.changed();
        };
        box.querySelectorAll('[data-rp="mode"]').forEach(b => {
            b.onclick = () => {
                const m = b.dataset.val;
                if (m === conf.mode) return;
                // 連想を手書きにしたまま早押しにする時は、先に口頭へ
                if (m === 'buzz' && ctx.isAssoc && by === 'written' && hasOral && subSel) {
                    const opt = subOpts.find(o => o.endsWith('_oral'));
                    if (opt) { subSel.value = opt; subSel.dispatchEvent(new Event('change', { bubbles: true })); }
                    setMode('buzz');
                    return;
                }
                if (viaWritten(m)) {
                    // 先に手書きに切り替える（形式が変わると描き直されるので、そのあと一斉に）
                    const opt = subOpts.find(o => o.endsWith('_written'));
                    if (!opt || !subSel) return;
                    subSel.value = opt;
                    subSel.dispatchEvent(new Event('change', { bubbles: true }));
                    setMode('normal');
                    return;
                }
                if (allowed(m)) setMode(m);
            };
        });
    },

    // 答え方 — 形式で決まる物は出さない。選べるのが1つだけなら、タイルではなく1行で伝える
    // 解答形式を変えたら、作る画面の正解の下の「候補」も出し直す
    pickChanged: function () { const C = window.App.Creator; if (C && C.renderPickBlock) C.renderPickBlock(); },
    answerByHtml: function (tiles, by, ctx) {
        const open = tiles.filter(t => !t.disabled || t.value === by), RE = this.RE();
        // 早押しの口頭は、スマホで選ぶ「文字」「4択」も（letter_pick.js）
        if (RE.can('ansPick', { ...ctx, isOral: ctx.isOral || (by === 'written' && open.some(t => t.value === 'oral')) }, this._conf).ok) {
            open.push(...['letter', 'four'].map(v => ({ value: v, label: RE.HOW[v].label })));
            by = RE.howKey(this._conf, ctx);
        }
        if (open.length > 1) return `${this.head('解答形式')}${this.tiles('answerBy', open, by)}`;
        const cur = tiles.find(t => t.value === by) || open[0];
        return `${this.head('解答形式')}<p class="rp-fixed"><b>${cur ? cur.label : ''}</b></p>`;
    },

    // ---------------------------------------------------------
    // 早押し × 手書き — 書くのと押す順番・判定の仕方・正解した後
    // ---------------------------------------------------------
    writtenBuzzHtml: function (conf) {
        const cont = conf.wbAfterCorrect === 'continue';
        const n = parseInt(conf.wbWinCount) || 0;
        return `
            ${this.head('早押し × 手書き')}
            ${this.row('順序', this.select('rp-wb-timing', [
                { v: 'write_first', t: '書く→押す' },
                { v: 'push_first', t: '押す→書く' },
            ], conf.wbTiming === 'push_first' ? 'push_first' : 'write_first'))}
            ${this.row('判定', this.select('rp-wb-judge', [
                { v: 'one', t: '1人ずつ' },
                { v: 'queue', t: '押した順に一覧' },
            ], conf.wbJudge === 'queue' ? 'queue' : 'one'))}
            ${this.row('正解後', this.select('rp-wb-after', [
                { v: 'end', t: '終了' },
                { v: 'continue', t: '正解者は抜けて続ける' },
            ], cont ? 'continue' : 'end'))}
            ${cont ? this.row('終了条件', this.num('rp-wb-count', n, '人正解', { zero: '全員解答' })) : ''}
`;
    },

    wireWrittenBuzz: function (box, conf) {
        const on = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => fn(el.value); };
        on('rp-wb-timing', v => { conf.wbTiming = v; this.changed(); });
        on('rp-wb-judge', v => { conf.wbJudge = v; this.changed(); });
        on('rp-wb-after', v => { conf.wbAfterCorrect = v; this.changed(); });
        on('rp-wb-count', v => { conf.wbWinCount = Math.max(0, parseInt(v) || 0); this.changed(); });
    },

    // ---------------------------------------------------------
    // 正解（得点の入れ方）
    // ---------------------------------------------------------
    // 1問の点（正解・連続正解）が効かないパネル — ジャンルと点数の盤／得点が枚数
    panelOwnPts: function (ctx) {
        const PB = window.App.PanelBoard;
        return ctx.isPanel && (ctx.panelBoard || !!(PB && PB.board) || this._conf.panelScore === 'count');
    },
    renderCorrect: function (box) {
        if (!box) return;
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        if (conf.gameType === 'timerace') {
            // タイムレースは正解数で競うので、配点は無い（選べない物は出さない）
            box.innerHTML = `${this.head('配点')}<p class="rp-fixed"><b>1問1点</b></p>`;
            return;
        }
        // パネル（ジャンル×点以外）は「得点 マスの点／枚数／司会が決める」の1行（2026-12-29 持ち主 — 前は配点・正解・得点の3行）
        const PBo = window.App.PanelBoard;
        if (ctx.isPanel && !ctx.panelBoard && !(PBo && PBo.board)) return this.renderPanelPts(box);
        // ジャンル×点の盤は点がマスごと。一律の点と連続正解は効かないので出さない
        if (this.panelOwnPts(ctx)) { conf.scoreType = 'uniform'; box.innerHTML = ''; return; }
        const canRanked = RE.can('scoreRanked', ctx), canHint = RE.can('scoreHint', ctx);
        // 配点は全部ここで選ぶ（早い順に高得点もここ。前は「時間」のタブにあった）
        const types = [{ value: 'uniform', label: '一律' }]
            .concat(canRanked.ok ? [{ value: 'ranked', label: '早い人ほど高得点' }] : [])
            .concat(canRanked.ok && RE.can('scoreTime', ctx, conf).ok ? [{ value: 'time', label: '残り秒数' }] : [])
            .concat((conf.mode === 'normal' || ctx.wbContinue) && RE.can('scoreFirst', ctx).ok ? [{ value: 'first', label: '先着' }] : [])
            .concat(canHint.ok ? [{ value: 'hint', label: '少ないヒントほど高得点' }] : [])
            .concat(RE.can('scorePos', ctx).ok ? [{ value: 'pos', label: '順位ごと' }] : [])
            .concat(RE.can('scoreNear', ctx).ok ? [{ value: 'near', label: '近い順' }] : [])
            .concat(RE.can('scoreDiff', ctx).ok ? [{ value: 'diff', label: '差で点' }] : [])
            .concat(RE.can('scoreBet', ctx).ok && !ctx.nearPin ? [{ value: 'bet', label: '賭ける' }] : [])
            // 司会が決める — 〇✕は正解の数だけ数え、点は司会者の画面の点の札で入れる（2026-12-28 持ち主）
            .concat(RE.can('scoreHost', ctx, conf).ok ? [{ value: 'host', label: '司会が決める' }] : []);
        // 数字予想は短い名前で4つ横並びに（2026-12-29 持ち主 — 前は「一律 ›」の先に隠れていた）
        if (ctx.nearPin) types.forEach(t => { if (t.value === 'uniform') t.label = '1位だけ'; if (t.value === 'host') t.label = '司会'; });
        const isRanked = ['ranked', 'time'].includes(conf.scoreType) && types.some(t => t.value === conf.scoreType);
        const st = isRanked ? conf.scoreType : (types.some(t => t.value === conf.scoreType) ? conf.scoreType : 'uniform');
        conf.scoreType = st;
        const numSel = (id, list, val, unit) => this.select(id, list.map(n => ({ v: n, t: `${n}${unit}` })), val);

        // 順位は、正解した人の中か、間違えた人も入れた解答順か（早い人ほど高得点・先着で同じ欄 2026-12-31 持ち主）
        const rankBy = () => RE.can('answerOrder', ctx, conf).ok ? this.row('順位', this.select('rp-rank-by', [{ v: 'correct', t: '正解順' }, { v: 'answer', t: '解答順' }], conf.rankBy === 'answer' ? 'answer' : 'correct')) : '';
        let basic = '';
        if (st === 'host') {
            // 点の札（appendHostPts）だけ。部分点・ボーナスは入らないので出さない
            box.innerHTML = `${this.head('配点')}${this.tiles('scoreType', types, st)}`;
            box.querySelectorAll('[data-rp="scoreType"]').forEach(b => { b.onclick = () => { conf.scoreType = b.dataset.val; this.changed(); }; });
            return;
        } else if (st === 'uniform') {
            const v = conf.uniformPts !== undefined && conf.uniformPts !== '' ? conf.uniformPts : '';
            // 何に点が入るかを名前で — 数字予想は一番近い人、多答は答え1つごと（2026-12-24 確認 4・7）
            const lbl = ctx.nearPin ? '一番近い人' : conf.multiMost ? '最多正解' : ctx.isMulti && !ctx.isPanel ? '1つ当てるごと' : '正解';
            basic = this.row(lbl, this.num('rp-uniform', v === '' ? 1 : v, '点'));
        } else if (st === 'first') {
            const n = parseInt(conf.firstN) || 1;
            const pts = conf.firstPts !== undefined && conf.firstPts !== '' ? conf.firstPts : 1;
            basic = this.row('先着', `<div style="display:flex; gap:10px; flex-wrap:wrap;">${this.num('rp-first-n', n, '人まで', { min: 1 })}${this.num('rp-first-pts', pts, '点')}</div>`) + rankBy();
        } else if (st === 'bet') {
            // 持ち点まで賭ける。持ち点が少ない人（0点の人も）が賭けられる点
            basic = this.row('少ない人の賭け', this.num('rp-bet-zero', RE.betMax(conf, 0), '点まで', { min: 1 }));
        } else if (st === 'pos') {
            basic = this.posRows(conf);
        } else if (st === 'diff') {
            // 差で点 — ピタリ・◯以内の段（日付の問題は日、数は正解の単位）
            const qsAll = this._questions || window.App.Data.createdQuestions || [];
            const u = qsAll.some(q => RE.isNearDate(q)) ? '日' : (qsAll[0] ? RE.nearUnit(qsAll[0]) : '');
            conf.nearBands = RE.nearBands(conf);
            // 数え方: 段ごとの点／ずれた分だけ引く（2026-12-29 持ち主）
            const dm = conf.diffMode === 'minus' ? 'minus' : 'band';
            conf.diffMode = dm;
            const modeRow = this.head('数え方') + this.tiles('diffMode', [{ value: 'band', label: '段ごと' }, { value: 'minus', label: '差で引く' }], dm);
            if (dm === 'minus') basic = modeRow + this.row('ピタリ', this.num('rp-diff-exact', RE.diffExact(conf), '点')) + this.row(u ? `1${u}ずれ` : '差1', this.num('rp-diff-rate', RE.diffRate(conf), '点引く', { min: 1 }));
            else basic = modeRow + conf.nearBands.map((b, i) => i === 0 && b.w === 0
                ? this.row('ピタリ', this.num(`rp-band-p-${i}`, b.p, '点'))
                : this.row('差', `<div style="display:flex; gap:10px; flex-wrap:wrap;">${this.num(`rp-band-w-${i}`, b.w, `${u}以内`, { min: 1 })}${this.num(`rp-band-p-${i}`, b.p, '点')}</div>`)).join('');
        } else if (st === 'time') {
            basic = this.row('1秒あたり', this.num('rp-time-per', Number(conf.timePtsPer) || 1, '点', { min: 1 }));
        } else if (st === 'ranked' || st === 'near') {
            // 近い順は、早い人ほど高得点と同じ「1位・2位…の点」の表
            if (st === 'ranked') basic = rankBy();
            basic += this.rankTable('rp-ranks', Array.isArray(conf.rankPts) && conf.rankPts.length ? conf.rankPts : [10, 5, 3], conf.rankOtherPts !== undefined ? conf.rankOtherPts : 1);
        } else {
            basic = '<div id="score-type-sheet-detail"></div>';
        }

        // 並べ替えの部分点 — 正しい位置の数で（全員で答える時だけ）
        if (RE.can('sortPartial', ctx).ok) {
            const sp = ['per', 'min'].includes(conf.sortPartial) ? conf.sortPartial : 'none';
            // 「合った数×点」の時は、全部合った時も 項目の数×点（同じ点の欄は使わない）
            if (sp === 'per' && st === 'uniform') basic = '';
            basic += this.row('部分点', this.select('rp-sort-part', [{ v: 'none', t: 'なし' }, { v: 'per', t: '合った数だけ得点' }, { v: 'min', t: '◯個合えば得点' }], sp));
            if (sp === 'per') basic += this.row('1つあたり', this.num('rp-sort-pts', Number(conf.sortPartPts) || 1, '点', { min: 1 }));
            if (sp === 'min') basic += this.row('条件', `<div style="display:flex; gap:10px; flex-wrap:wrap;">${this.num('rp-sort-min', Number(conf.sortPartMin) || 2, '個合えば', { min: 1 })}${this.num('rp-sort-minpts', Number(conf.sortPartMinPts) || 1, '点', { min: 1 })}</div>`);
        }

        // ニアピン: ぴったり当てた人に上乗せ
        if (ctx.nearPin && st !== 'diff') basic += this.row('ピタリ賞', this.num('rp-near-exact', Number(conf.nearExactBonus) || 0, '点', { zero: 'なし' }));

        if (RE.can('nearOver', ctx, conf).ok) basic += this.row('超えたら', this.select('rp-near-over', [{ v: 'none', t: 'なし' }, { v: 'out', t: '失格' }], conf.nearOver === 'out' ? 'out' : 'none'));

        // ボーナス — 一番早い正解者・連続正解（毎回同じ／1問ごとに増える）・全問正解（正解のあとすぐ次へは、司会者なしの待合室で選ぶ）
        const streak = Number(conf.streakBonus) || 0;
        let adv = '';
        // 択一の複数正解 — 正解が2つ以上の問題があるか、もう選んである時は主な項目に出す
        if (RE.can('multiMost', ctx, conf).ok) {
            const mostRow = this.row('複数正解', this.select('rp-multi-most', [{ v: 'all', t: '全部で正解' }, { v: 'most', t: '正解の数で競う' }], conf.multiMost ? 'most' : 'all'));
            if (conf.multiMost || (this._questions || []).some(q => q && q.multiCorrect)) basic += mostRow; else adv += mostRow;
        }
        if (RE.can('fastBonus', ctx, conf).ok) adv += this.row('一番乗り', this.num('rp-fast', Number(conf.fastBonus) || 0, '点', { zero: 'なし' }));
        if (RE.can('streakBonus', ctx).ok) adv += this.row('連続正解', `<div style="display:flex; gap:6px; flex-wrap:wrap;">${this.num('rp-streak', streak, '点', { zero: 'なし' })}${streak > 0 ? this.select('rp-streak-grow', [{ v: 'same', t: '一定' }, { v: 'grow', t: '増加' }], conf.streakGrow ? 'grow' : 'same') : ''}</div>`);
        // 連答権（G20）— 連続が切れるのは自分の誤答だけか、ほかの人の正解でも切れるか
        if (streak > 0 && RE.can('streakBonus', ctx).ok) adv += this.row('途切れ', this.select('rp-streak-break', [{ v: 'self', t: '自分の誤答' }, { v: 'others', t: '他人の正解も' }], conf.streakBreak === 'others' ? 'others' : 'self'));
        if (RE.can('allCorrectBonus', ctx).ok) adv += this.row('全問正解', this.num('rp-allcor', Number(conf.allCorrectBonus) || 0, '点', { zero: 'なし' }));

        box.innerHTML = `
            ${this.head('配点')}
            ${this.tiles('scoreType', types, st)}
            ${basic}
            ${this.adv(adv)}`;
        if (st === 'ranked' || st === 'near') {
            this.wireRankTable('rp-ranks', 1, (pts, other) => { conf.rankPts = pts; conf.rankOtherPts = other; this.soft(); });
        } else if (st === 'hint') {
            this.Cfg().renderScoreDetailInSheet(st, conf);
            box.querySelectorAll('#score-type-sheet-detail input').forEach(inp => {
                inp.addEventListener('input', () => { this.Cfg()._collectScoreDetailFromSheet(conf); this.soft(); });
            });
        }
        box.querySelectorAll('[data-rp="scoreType"]').forEach(b => {
            b.onclick = () => {
                conf.scoreType = b.dataset.val;
                // 司会が決める: 札は書いてある点、無ければ一律の点の ＋・−（書き込まない — ほかの配点に戻した時に、札だけ前の点で残っていた）
                // 近い順は、表より下の人は0点から（〇は点が入る人だけ）。早い人ほど高得点とは同じ形式で並ばないので、表を共用する
                if (conf.scoreType === 'near') conf.rankOtherPts = 0;
                this.changed();
            };
        });
        box.querySelectorAll('[data-rp="diffMode"]').forEach(b => { b.onclick = () => { conf.diffMode = b.dataset.val; this.changed(); }; });
        const u = box.querySelector('#rp-uniform');
        if (u) u.oninput = u.onchange = () => { conf.uniformPts = u.value === '' ? '' : Math.max(0, parseInt(u.value) || 0); this.soft(); };
        const fn = box.querySelector('#rp-first-n');
        if (fn) fn.onchange = () => { conf.firstN = Math.max(1, parseInt(fn.value) || 1); this.soft(); };
        const fp = box.querySelector('#rp-first-pts');
        if (fp) fp.oninput = () => { conf.firstPts = Math.max(0, parseInt(fp.value) || 0); this.soft(); };
        const sk = box.querySelector('#rp-streak');
        if (sk) sk.onchange = () => { const was = Number(conf.streakBonus) > 0; conf.streakBonus = parseFloat(sk.value) || 0; if (was !== conf.streakBonus > 0) this.changed(); else this.soft(); };
        const on = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => { fn(el.value); this.soft(); }; };
        on('rp-rank-by', v => { conf.rankBy = v === 'answer' ? 'answer' : null; });
        on('rp-streak-grow', v => { conf.streakGrow = v === 'grow'; });
        on('rp-streak-break', v => { conf.streakBreak = v; });
        const spSel = box.querySelector('#rp-sort-part');
        if (spSel) spSel.onchange = () => { conf.sortPartial = spSel.value; this.changed(); };
        on('rp-sort-pts', v => { conf.sortPartPts = Math.max(1, parseInt(v) || 1); });
        on('rp-sort-min', v => { conf.sortPartMin = Math.max(1, parseInt(v) || 1); });
        on('rp-sort-minpts', v => { conf.sortPartMinPts = Math.max(1, parseInt(v) || 1); });
        on('rp-time-per', v => { conf.timePtsPer = Math.max(1, parseInt(v) || 1); });
        this.wirePos(box, conf);
        on('rp-bet-zero', v => { conf.betZeroMax = Math.max(1, parseInt(v) || 1); });
        on('rp-near-exact', v => { conf.nearExactBonus = Math.max(0, parseInt(v) || 0); });
        on('rp-near-over', v => { conf.nearOver = v === 'out' ? 'out' : null; });
        const mm = box.querySelector('#rp-multi-most');
        if (mm) mm.onchange = () => { conf.multiMost = mm.value === 'most' || null; this.changed(); };
        on('rp-diff-exact', v => { conf.diffExact = Math.max(0, parseInt(v) || 0); });
        on('rp-diff-rate', v => { conf.diffRate = Math.max(1, parseInt(v) || 1); });
        box.querySelectorAll('[id^="rp-band-"]').forEach(el => {
            el.oninput = el.onchange = () => {
                const [, , k, i] = el.id.split('-');
                const b = conf.nearBands[Number(i)];
                if (b) b[k] = Math.max(k === 'w' ? 1 : 0, parseInt(el.value) || 0);
                this.soft();
            };
        });
        on('rp-fast', v => { conf.fastBonus = Math.max(0, parseInt(v) || 0); });
        on('rp-allcor', v => { conf.allCorrectBonus = Math.max(0, parseInt(v) || 0); });
    },

    // パネルの得点 — マスの点（点を書かなかったマスは「点のないマス」）／取った枚数／司会が決める
    // 配点「順位ごと」の欄（ランキング。一覧でもマス目でも同じ物）
    posRows: function (conf) {
        // 答えの数まで（セットで一番多い数）。初めは上の順位ほど高い点、答えが増えた分は今の表の最後の点（判定と同じ — 開いただけで点が変わらないように）
        const RE = this.RE(), qs = window.App.Data.createdQuestions || []; // 書いている途中の空の問題は数えない
        const size = (q) => q.panel ? (q.panels || []).filter(p => p && !p.blank).length : Math.max((q.c || []).length, Array.isArray(q.correct) ? q.correct.length : 0);
        const saved = (Array.isArray(conf.posPts) ? conf.posPts : []).map(Number);
        const n = Math.max(saved.length, ...qs.filter(q => RE.isRanking(q)).map(size)) || 5;
        conf.posPts = Array.from({ length: n }, (_, i) => (i < saved.length ? saved[i] : saved.length ? saved[saved.length - 1] : n - i));
        let html = conf.posPts.map((v, i) => this.row(`${i + 1}位の答え`, this.num(`rp-pos-${i}`, v, '点'))).join('');
        // ランキングでない多答の問題の点（前は順位ごとにすると欄が消え、何点になるか読めなかった 確認 7）
        if (qs.some(q => q && /^multi/.test(q.type || '') && !RE.isRanking(q))) html += this.row('ランキング以外', this.num('rp-uniform', conf.uniformPts !== undefined && conf.uniformPts !== '' ? conf.uniformPts : 1, '点'));
        return html;
    },
    wirePos: function (box, conf) {
        box.querySelectorAll('[id^="rp-pos-"]').forEach(el => { el.oninput = el.onchange = () => { conf.posPts[Number(el.id.slice(7))] = Math.max(0, parseInt(el.value) || 0); this.soft(); }; });
    },
    renderPanelPts: function (box) {
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        const canHost = RE.can('scoreHost', ctx, conf).ok;
        const canPos = RE.can('scorePos', ctx).ok; // ランキングのある盤だけ
        const cur = conf.scoreType === 'host' && canHost ? 'host' : conf.panelScore === 'count' ? 'count' : conf.scoreType === 'pos' && canPos ? 'pos' : 'pts';
        conf.scoreType = ['host', 'pos'].includes(cur) ? cur : 'uniform';
        const items = [{ value: 'pts', label: 'マスの点' }, { value: 'count', label: '枚数' }].concat(canPos ? [{ value: 'pos', label: '順位ごと' }] : []).concat(canHost ? [{ value: 'host', label: '司会が決める' }] : []);
        let html = `${this.head('得点')}${this.tiles('pbScore', items, cur)}`;
        if (cur === 'pts' || cur === 'pos') {
            const v = conf.uniformPts !== undefined && conf.uniformPts !== '' ? conf.uniformPts : 1;
            html += cur === 'pos' ? this.posRows(conf) : this.row('点のないマス', this.num('rp-uniform', v, '点'));
            const streak = Number(conf.streakBonus) || 0;
            let adv = '';
            if (RE.can('streakBonus', ctx).ok) adv += this.row('連続正解', `<div style="display:flex; gap:6px; flex-wrap:wrap;">${this.num('rp-streak', streak, '点', { zero: 'なし' })}${streak > 0 ? this.select('rp-streak-grow', [{ v: 'same', t: '一定' }, { v: 'grow', t: '増加' }], conf.streakGrow ? 'grow' : 'same') : ''}</div>`);
            if (streak > 0 && RE.can('streakBonus', ctx).ok) adv += this.row('途切れ', this.select('rp-streak-break', [{ v: 'self', t: '自分の誤答' }, { v: 'others', t: '他人の正解も' }], conf.streakBreak === 'others' ? 'others' : 'self'));
            html += this.adv(adv);
        }
        box.innerHTML = html;
        this.wirePos(box, conf);
        box.querySelectorAll('[data-rp="pbScore"]').forEach(b => {
            b.onclick = () => {
                const v = b.dataset.val;
                if (v === cur) return;
                conf.panelScore = v === 'count' ? 'count' : null;
                conf.scoreType = ['host', 'pos'].includes(v) ? v : 'uniform';
                this.changed();
            };
        });
        const u = box.querySelector('#rp-uniform');
        if (u) u.oninput = u.onchange = () => { conf.uniformPts = u.value === '' ? '' : Math.max(0, parseInt(u.value) || 0); this.soft(); };
        const sk = box.querySelector('#rp-streak');
        if (sk) sk.onchange = () => { const was = Number(conf.streakBonus) > 0; conf.streakBonus = parseFloat(sk.value) || 0; if (was !== conf.streakBonus > 0) this.changed(); else this.soft(); };
        const on = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => { fn(el.value); this.soft(); }; };
        on('rp-streak-grow', v => { conf.streakGrow = v === 'grow'; });
        on('rp-streak-break', v => { conf.streakBreak = v; });
    },

    // ---------------------------------------------------------
    // 誤答
    // ---------------------------------------------------------
    renderWrong: function (box) {
        if (!box) return;
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        let basic = '';
        if (conf.mode === 'buzz') {
            // 早押し — 問題の扱いと、誤答した人の解答権（詳細）
            basic = this.Cfg()._modeDetailFieldsHtml('buzz', conf, ctx.qType, ctx.isDobon);
            // 誤答◯回で相手に点（「答え直しなし」「休み」は1回で押せなくなるので、入れるか入れないかだけ）
            if (RE.can('wrongGive', ctx, conf).ok) {
                const n = parseInt(conf.wrongGive) || 0;
                basic += this.row('相手に点', RE.oneMissOut(conf) ? this.select('rp-wrong-give', [{ v: '0', t: 'なし' }, { v: '1', t: '誤答1回' }], n > 0 ? '1' : '0') : this.num('rp-wrong-give', n, '回の誤答', { zero: 'なし', max: 9 }));
            }
        } else if (RE.can('turnWrong', ctx).ok) {
            const a = RE.turnWrongNext(conf, ctx.qType) ? 'next' : 'end';
            basic = this.row('誤答後', this.select('rp-turn-wrong', [
                { v: 'end', t: '終了' },
                { v: 'next', t: '次の人へ' },
            ], a));
        } else if (conf.mode === 'turn' && (ctx.isMulti || ctx.isDobon)) {
            basic = `<p class="rp-fixed"><b>${ctx.isDobon ? '終了' : '次の人へ'}</b></p>`;
        }

        // 連想の早押しで外した人（W3 2026-12-20 持ち主: ルールで選べる）— 「誤答者」の選択の中の「次のヒントで復活」で選ぶ（2026-12-24 確認 3）

        // 指名で外したら早押しで横取り（G19）— 指名の1問1答（パネル・多答・ダウトは除く）
        if (conf.mode === 'nominate' && !ctx.isPanel && !ctx.isMulti && !ctx.isDobon) {
            basic += this.row('外したら', this.select('rp-steal', [{ v: 'off', t: '次の指名' }, { v: 'on', t: '早押しで横取り' }], conf.stealOnMiss ? 'on' : 'off'));
            if (conf.stealOnMiss) basic += this.row('横取り', this.num('rp-steal-bonus', Number(conf.stealBonus) || 0, '点', { zero: 'なし' }));
        }

        // 1人で時間内に何個でも（G17）— 指名の多答。時間は「答える時間」（オンにした時に0なら30秒にする）
        //   1対多のマス目でも使える（2026-12-29 持ち主 — 一覧と1対多をまとめた）
        if (conf.mode === 'nominate' && ctx.isMulti && (!ctx.isPanel || ctx.panelSay)) {
            basic += this.row('指名した人', this.select('rp-multi-keep', [{ v: 'off', t: '1つで交代' }, { v: 'on', t: '時間内は何個でも' }], conf.multiKeep ? 'on' : 'off'));
        }

        // 減点（どの解答権でも共通）
        const loss = conf.wrongDeduct !== undefined && conf.wrongDeduct !== '' ? Number(conf.wrongDeduct)
            : (conf.mode === 'buzz' && Number(conf.buzzDeduct) > 0 ? Number(conf.buzzDeduct) : 0);
        // サバイバル（ミスの回数で競う）・タイムレース（正解数で競う）は点を引かないので、減点の欄は出さない（選べない物は出さない）
        const noLoss = conf.gameType === 'survival' || conf.gameType === 'timerace';
        // 賭ける時は、賭けた点がそのまま減る（減点の欄は出さない）
        const canLoss = !(noLoss || conf.scoreType === 'bet' || conf.scoreType === 'host' || !RE.can('wrongDeduct', ctx).ok);
        // 一斉と、誤答しても続く早押しは、減点を解答順（間違えた人も入れた、答えた早さの順）でも変えられる（2026-12-31 持ち主）
        const byRank = canLoss && RE.canLossRank(ctx, conf);
        const lossBy = byRank && conf.lossBy === 'rank' ? 'rank' : loss > 0 ? 'flat' : 'none';
        let deduct = '';
        if (byRank) {
            deduct = this.row('減点', this.select('rp-loss-by', [{ v: 'none', t: 'なし' }, { v: 'flat', t: '一律' }, { v: 'rank', t: '解答順' }], lossBy));
            if (lossBy === 'flat') deduct += this.row('引く点', this.num('rp-deduct', loss, '点', { min: 1 }));
            if (lossBy === 'rank') deduct += this.rankTable('rp-loss-ranks', conf.lossRankPts && conf.lossRankPts.length ? conf.lossRankPts : [loss || 1], conf.lossRankOther || 0);
        } else if (canLoss) deduct = this.row('減点', this.num('rp-deduct', loss, '点', { zero: 'なし' }));
        const survival = conf.gameType === 'survival' ? this.row('サバイバル', `<p class="rp-fixed"><b>ミス1回</b></p>`) : '';
        // 判定の決まり（2026-12-14）— 無解答の点（一斉で減点がある時だけ）・部分点の人をミスに数えるか（数える勝ち方の時だけ）
        let judge = '';
        if (deduct && (loss > 0 || lossBy === 'rank') && conf.mode === 'normal') judge += this.row('無解答', this.select('rp-noans', [{ v: 'none', t: '減点なし' }, { v: 'same', t: '誤答と同じ' }], conf.noAnswerLoss === 'same' ? 'same' : 'none'));
        if (RE.partialMissMatters(conf, ctx)) judge += this.row('部分点の人', this.select('rp-part-miss', [{ v: 'no', t: 'ミスに数えない' }, { v: 'yes', t: 'ミスに数える' }], conf.partialMiss === true ? 'yes' : 'no'));
        const judgeHtml = judge ? this.adv(judge) : '';

        // 何も決める物が無い時（数字予想の「順番に引く」など）は、空のタブにせず「なし」
        box.innerHTML = (basic + deduct + survival + judgeHtml).trim() ? `
            ${basic}
            ${deduct}
            ${survival}
            ${judgeHtml}` : '<p class="rp-fixed"><b>なし</b></p>';
        if (conf.mode === 'buzz') this.Cfg()._wireModeDetailFields(box, 'buzz', conf, () => this.changed());
        // 詳細設定は基本の設定（減点など）の下に
        const adv = box.querySelector('details.rule-adv');
        if (adv) box.appendChild(adv);
        // 早押しの欄の中の古い「減点」は、共通の減点にまとめたので出さない
        box.querySelectorAll('#config-buzz-deduct-row').forEach(r => r.remove());
        const wg = box.querySelector('#rp-wrong-give');
        if (wg) wg.onchange = () => { conf.wrongGive = Math.max(0, parseInt(wg.value) || 0) || null; this.soft(); };
        const mk = box.querySelector('#rp-multi-keep');
        if (mk) mk.onchange = () => { conf.multiKeep = mk.value === 'on'; if (conf.multiKeep && !(Number(conf.answerSec) > 0)) conf.answerSec = 30; this.changed(); };
        const asr = box.querySelector('#rp-assoc-retry');
        if (asr) asr.onchange = () => { conf.assocRetry = asr.value === 'hint' ? 'hint' : 'end'; this.soft(); };
        const stl = box.querySelector('#rp-steal');
        if (stl) stl.onchange = () => { conf.stealOnMiss = stl.value === 'on'; this.changed(); };
        const stb = box.querySelector('#rp-steal-bonus');
        if (stb) stb.onchange = () => { conf.stealBonus = this.readNum(stb, 0, 0, 999); this.soft(); };
        const tw = box.querySelector('#rp-turn-wrong');
        if (tw) tw.onchange = () => { conf.turnWrongAction = tw.value; this.soft(); };
        const dd = box.querySelector('#rp-deduct');
        // 0 と 0 以外をまたいだら描き直す（「無解答」の行を出し入れ）
        if (dd) dd.onchange = () => { const was = loss > 0; conf.wrongDeduct = Math.abs(parseFloat(dd.value) || 0); conf.buzzDeduct = conf.wrongDeduct; if (was !== conf.wrongDeduct > 0) this.changed(); else this.soft(); };
        const lb = box.querySelector('#rp-loss-by');
        if (lb) lb.onchange = () => {
            const v = lb.value;
            conf.lossBy = v === 'rank' ? 'rank' : null;
            conf.wrongDeduct = v === 'none' ? 0 : Number(conf.wrongDeduct) || loss || 1; // 描いた後に打ち直した点も使う
            conf.buzzDeduct = conf.wrongDeduct;
            // 初めは1位だけ（今の減点のまま）、2位から下は0点
            if (v === 'rank' && !(Array.isArray(conf.lossRankPts) && conf.lossRankPts.length)) { conf.lossRankPts = [conf.wrongDeduct]; conf.lossRankOther = 0; }
            this.changed();
        };
        // 1位の点は一律の減点にも写しておく（一律に戻した時・解答順が使えない形に変えた時の点）
        if (lossBy === 'rank') this.wireRankTable('rp-loss-ranks', 1, (pts, other) => { conf.lossRankPts = pts; conf.lossRankOther = other; conf.wrongDeduct = pts[0] || 0; conf.buzzDeduct = conf.wrongDeduct; this.soft(); });
        const na = box.querySelector('#rp-noans');
        if (na) na.onchange = () => { conf.noAnswerLoss = na.value === 'same' ? 'same' : null; this.soft(); };
        const pm = box.querySelector('#rp-part-miss');
        if (pm) pm.onchange = () => { conf.partialMiss = pm.value === 'yes' ? true : null; this.soft(); };
    },

    // ---------------------------------------------------------
    // パネル指名・パネルの遊び方（前は問題を書く画面にあった — 2026-12-11 ルールへ）
    //   次のパネル → 解答、1列そろったら → 配点、誤答したパネル → 誤答 の各タブの下に
    // ---------------------------------------------------------
    renderPanel: function () {
        const conf = this._conf, ctx = this.ctx();
        const PB = window.App.PanelBoard;
        document.querySelectorAll('.rp-panel-block').forEach(el => el.remove());
        // 取った枚数が得点の時は、パネルごとの点の欄を出さない（確認 5）
        const cv = document.getElementById('creator-view');
        if (cv) cv.classList.toggle('pb-count', !!ctx.isPanel && conf.panelScore === 'count');
        if (!ctx.isPanel) return;
        const board = !!(PB && PB.board);
        const add = (boxId, html, wire) => {
            const box = document.getElementById(boxId);
            if (!box || !html) return;
            const d = document.createElement('div');
            d.className = 'rp-panel-block';
            d.innerHTML = html;
            box.appendChild(d);
            wire(d);
        };
        // 次のパネル — 早押し・指名の時だけ（順番などは次に答える人が決まっている）
        // 答えで開くパネルは、パネルを選ばず、開いたら必ず答えが出る — 選べない物は出さない
        const say = !!ctx.panelSay || !!(PB && PB.active && PB.sayQ && document.getElementById('pb-list'));
        if (!say && (conf.mode === 'buzz' || conf.mode === 'nominate')) {
            add('creator-inline-mode-body', this.head('パネル') + this.row('次のパネル', this.select('rp-pb-pick', [
                { v: 'answerer', t: '解答者' },
                { v: 'winner', t: '直前の正解者' },
            ], conf.panelPick === 'winner' ? 'winner' : 'answerer')), (d) => {
                d.querySelector('#rp-pb-pick').onchange = (e) => { conf.panelPick = e.target.value === 'winner' ? 'winner' : null; this.soft(); };
            });
        }
        // マスの表に出すもの（1対1。前は書く画面の上の切り替え）
        if (!board && !say) add('creator-inline-mode-body', this.row('マスの表', this.select('rp-pb-front', PB.FRONTS.map(([v, t]) => ({ v, t })), PB.frontNow())), (d) => {
            d.querySelector('#rp-pb-front').onchange = (e) => { PB.setFront(e.target.value); this.soft(); };
        });
        // 番号のパネル: 正解後の表（答え／済／正解）・画像の位置（画像のあるパネルがある時だけ）
        if (!board) {
            const hasImg = [...document.querySelectorAll('.pb-row')].some(r => r._img);
            if (!say || hasImg) add('creator-inline-mode-body', this.head('パネルの表') + (say ? '' : this.row('取ったマス', this.select('rp-pb-open', [
                { v: 'answer', t: '答え' },
                { v: 'done', t: '済' },
                { v: 'ok', t: '正解' },
            ], ['done', 'ok'].includes(conf.panelOpen) ? conf.panelOpen : 'answer')))
                + (hasImg ? this.row('画像', this.select('rp-pb-img', [
                    { v: 'open', t: '開いた時' },
                    { v: 'front', t: '表' },
                ], conf.panelImgFront ? 'front' : 'open')) : ''), (d) => {
                const op = d.querySelector('#rp-pb-open');
                if (op) op.onchange = (e) => { conf.panelOpen = e.target.value === 'answer' ? null : e.target.value; this.soft(); };
                const im = d.querySelector('#rp-pb-img');
                if (im) im.onchange = (e) => { conf.panelImgFront = e.target.value === 'front' || null; this.soft(); };
            });
            // 得点（マスの点／枚数／司会が決める）は renderCorrect の1行（panelPtsHtml）
        }
        // 盤のルール — オセロ（はさみ）とビンゴ（1列ボーナス・並べる数）を同じ所で付け外し。3つの形どれにも付く（ジャンル×点の盤にはない 2026-12-26）
        if (!board) {
            // 並べる数: 空は1列ぜんぶ。3 にすると三目並べ（縦・横・斜めのどこでも3枚続けば上乗せ 2026-12-22 持ち主）
            const len = Number(conf.panelLineLen) || 0;
            add('creator-inline-correct', this.head('盤のルール') + this.row('はさみ', this.select('rp-pb-flip', [
                { v: 'off', t: 'なし' },
                { v: 'on', t: '裏返す' },
            ], conf.panelFlip ? 'on' : 'off'))
                + this.row('1列ボーナス', this.num('rp-pb-line', Number(conf.panelLine) || 0, '点', { zero: 'なし' }))
                + (Number(conf.panelLine) ? this.row('並べる数', this.num('rp-pb-len', len, '枚', { zero: '1列' })) : ''), (d) => {
                d.querySelector('#rp-pb-flip').onchange = (e) => { conf.panelFlip = e.target.value === 'on' || null; window.App.PanelBoard.flipBoard(!!conf.panelFlip); this.changed(); };
                d.querySelector('#rp-pb-line').onchange = (e) => { conf.panelLine = this.readNum(e.target, 0, 0, 999); this.changed(); };
                const le = d.querySelector('#rp-pb-len');
                if (le) le.onchange = (e) => {
                    let n = this.readNum(e.target, 0, 0, 9);
                    if (n > 0 && n < 3) n = len ? 0 : 3; // 1・2枚は並びにならない — 空から上げたら3、3から下げたら1列
                    conf.panelLineLen = n || null;
                    this.changed();
                };
            });
        }
        if (say) return; // 答えで開くパネルは、誤答しても閉じるパネルが無い
        // 誤答したパネル
        add('creator-inline-wrong-body', this.head('パネル') + this.row('誤答のパネル', this.select('rp-pb-wrong', [
            { v: 'keep', t: '残す' },
            { v: 'close', t: '答えを表示' },
        ], conf.panelWrong === 'close' ? 'close' : 'keep')), (d) => {
            d.querySelector('#rp-pb-wrong').onchange = (e) => { conf.panelWrong = e.target.value === 'close' ? 'close' : 'keep'; this.changed(); };
        });
    },

    // ---------------------------------------------------------
    // 勝ち方
    // ---------------------------------------------------------
    renderWin: function (box) {
        if (!box) return;
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        const canRace = RE.can('timeRace', ctx);
        const types = [
            { value: 'score', label: '得点制' },
            { value: 'survival', label: 'サバイバル' },
            { value: 'winthrough', label: '勝ち抜け' },
        ].filter(t => t.value !== 'survival' || RE.can('winSurvival', ctx).ok).concat(canRace.ok ? [{ value: 'timerace', label: 'タイムレース' }] : []);
        // 陣取りパネルは、パネルの多い人が勝ち（勝ち方は変えない）— 盤面の大きさだけ
        if (conf.gameType === 'territory') {
            const T = window.App.Territory;
            const sz = T ? T.size(conf) : { rows: 5, cols: 5 };
            box.innerHTML = `
                ${this.head('勝利条件')}
                <p class="rp-fixed"><b>パネルの枚数</b></p>
                ${this.row('縦', this.num('rp-tp-rows', sz.rows, '行', { min: 2, max: 8 }))}
                ${this.row('横', this.num('rp-tp-cols', sz.cols, '列', { min: 2, max: 8 }))}`;
            const bindN = (id, key) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => { conf[key] = Math.max(2, Math.min(8, parseInt(el.value) || 5)); this.soft(); }; };
            bindN('rp-tp-rows', 'tpRows'); bindN('rp-tp-cols', 'tpCols');
            return;
        }
        const fixed = RE.fixedWin(ctx, conf);
        const gt = fixed ? 'score' : (conf.gameType === 'timerace' && canRace.ok) ? 'timerace' : (types.some(t => t.value === conf.gameType) ? conf.gameType : 'score');
        conf.gameType = gt;
        const numSel = (id, list, val, fmt) => this.select(id, list.map(n => ({ v: n, t: fmt(n) })), val);
        let basic = '', adv = '', notes = [];

        const check = (id, label, on) => `<label class="rp-check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
        if (gt === 'score') {
            // 同点の扱い — 同じ順位／解答時間の合計／サドンデス（G13: 最後の◯問を取っておき、1位が同点の時だけ同点の人に出す）
            const tieOpts = [{ v: 'none', t: '同順位' }].concat(RE.can('tieBreakTime', ctx).ok ? [{ v: 'time', t: '合計時間' }] : []).concat([{ v: 'sudden', t: 'サドンデス' }]);
            const tb = tieOpts.some(o => o.v === conf.tieBreak) ? conf.tieBreak : 'none';
            adv = this.row('1位同点', this.select('rp-tie', tieOpts, tb));
            if (tb === 'sudden') adv += this.row('サドンデス用', this.num('rp-sudden-n', Math.max(1, parseInt(conf.suddenCount) || 1), '問', { min: 1 }));
        } else if (gt === 'survival') {
            basic = this.row('脱落', this.num('rp-lives', conf.survivalLives || 1, '回ミス', { min: 1 }));
            const endN = Number(conf.survivalEndCount) || 0;
            adv += this.row('終了', this.num('rp-surv-end', endN, '人残り', { zero: '1' })); // 2026-12-13 詳細設定へ（表は勝ち方の大枠だけ）
            // 残りの全員が同じ問題で外した時（W1 2026-12-20 持ち主: ルールで選べる）
            adv += this.row('全員ミス', this.select('rp-surv-all', [{ v: 'keep', t: 'だれも脱落しない' }, { v: 'out', t: '全員脱落' }], conf.survivalAllOut === 'out' ? 'out' : 'keep'));
            if (RE.can('survivalSlowDrop', ctx).ok) adv += this.row('遅い人の脱落', this.num('rp-sp-slow', parseInt(conf.survivalSlowDrop) || 0, '人／問', { zero: 'なし' }));
        } else if (gt === 'winthrough') {
            const by = conf.winBy === 'correct' ? 'correct' : 'score';
            basic = this.row('勝ち抜け', `<div style="display:flex; gap:6px; align-items:center;">
                    ${this.num('rp-win-target', Number(conf.winTarget) || 5, '', { min: 1 })}
                    ${RE.can('winByCorrect', ctx).ok ? this.select('rp-win-by', [{ v: 'score', t: '点' }, { v: 'correct', t: '問正解' }], by) : '<span class="rp-num-unit">点</span>'}
                </div>`);
            // 問題の数×点で届かない目標は知らせる（4問×1点で5点の勝ち抜けにしていた F8）
            // ふだんのルール画面（主な項目だけ）にも出す — 詳細設定の「勝敗」にしか出ていなかった（2026-12-20 夜）
            const short = this.winShort(conf);
            if (short) basic += `<p class="rp-result" id="rp-win-short">${short}</p>`;
            adv = this.row('失格', this.num('rp-win-dq', Number(conf.winDqMisses) || 0, '回ミス', { zero: 'なし' }));
            adv += this.row('終了', this.num('rp-win-quota', Number(conf.winQuota) || 0, '人勝ち抜け', { zero: '最後まで' }));
        } else if (gt === 'timerace') {
            basic = this.row('同点', '<p class="rp-fixed"><b>合計時間</b></p>');
        }

        box.innerHTML = `
            ${this.head('勝利条件')}
            ${fixed ? '<p class="rp-fixed" id="rp-win-fixed"><b>得点の多い人</b></p>' : this.tiles('gameType', types, gt)}
            ${basic}
            ${this.adv(adv + `
            ${this.head('結果')}
            ${this.row('解答者の画面', this.select('rp-score-view', [{ v: 'score', t: '得点のみ' }, { v: 'score_rank', t: '得点と順位' }, { v: 'none', t: 'なし' }], conf.playerScoreView || 'score'))}`)}`;
        // 1人プレイの決まり（ミス上限・クリア・段）は、出題の時にソロ挑戦を選ぶ所へ移した（host_studio.js loadProgramList）
        box.querySelectorAll('[data-rp="gameType"]').forEach(b => {
            b.onclick = () => { if (conf.gameType !== b.dataset.val) { conf.gameType = b.dataset.val; this.changed(); } };
        });
        const bind = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => { fn(el.value); this.soft(); }; };
        bind('rp-lives', v => { conf.survivalLives = Math.max(1, parseInt(v) || 1); });
        bind('rp-score-view', v => { conf.playerScoreView = v; });
        bind('rp-surv-end', v => { conf.survivalEndCount = Math.max(0, parseInt(v) || 0); });
        bind('rp-surv-all', v => { conf.survivalAllOut = v === 'out' ? 'out' : 'keep'; });
        // 目標を変えたら「届かない」の知らせを出し直す
        const rebind = (id, fn) => { const el = box.querySelector('#' + id); if (el) el.onchange = () => { fn(el.value); this.changed(); }; };
        rebind('rp-win-target', v => { conf.winTarget = Math.max(1, parseFloat(v) || 5); });
        rebind('rp-win-by', v => { conf.winBy = v; });
        // 失格の有無で誤答の「部分点の人」が出入りするので、0 をまたいだら描き直す
        const wdq = box.querySelector('#rp-win-dq');
        if (wdq) wdq.onchange = () => { const was = Number(conf.winDqMisses) > 0; conf.winDqMisses = Math.max(0, parseInt(wdq.value) || 0); if (was !== conf.winDqMisses > 0) this.changed(); else this.soft(); };
        bind('rp-win-quota', v => { conf.winQuota = Math.max(0, parseInt(v) || 0); });
        bind('rp-sp-slow', v => { conf.survivalSlowDrop = Math.max(0, parseInt(v) || 0); });
        const tie = box.querySelector('#rp-sp-tie');
        if (tie) tie.onchange = () => { conf.tieBreak = tie.checked ? 'time' : 'none'; this.soft(); };
        const tsel = box.querySelector('#rp-tie');
        if (tsel) tsel.onchange = () => { conf.tieBreak = tsel.value; if (tsel.value === 'sudden' && !(parseInt(conf.suddenCount) > 0)) conf.suddenCount = 1; this.changed(); };
        bind('rp-sudden-n', v => { conf.suddenCount = Math.max(1, parseInt(v) || 1); });
    },

    // ---------------------------------------------------------
    // 時間 — 制限時間・解答時間・時間が来たら（速さで点や順位を決める物は、配点・勝敗のタブに置く）
    // ---------------------------------------------------------
    renderTime: function (box) {
        if (!box) return;
        const conf = this._conf, RE = this.RE(), ctx = this.ctx();
        const oneByOne = ['buzz', 'turn', 'nominate'].includes(conf.mode) && !ctx.isBlackjack;
        const on = conf.timeLimitEnabled === 'on';
        let kind = conf.timerKind === 'pool' ? 'pool' : conf.timerKind === 'personal' ? 'personal' : 'per_q';
        if (kind === 'personal' && !oneByOne) kind = 'per_q';
        const clock = on ? kind : 'off';
        const tiles = [
            { value: 'off', label: 'なし' },
            { value: 'per_q', label: '1問ごと' },
            { value: 'pool', label: '全体' },
        ].concat(oneByOne ? [{ value: 'personal', label: '持ち時間' }] : []);
        const secs = parseFloat(conf.timeLimitSeconds) || (kind === 'per_q' ? 10 : 60);
        const canSec = RE.can('answerSec', ctx).ok;
        const ansSec = Number(conf.answerSec) || 0;

        // ③ 時間が来たら — 今の時計に合う物だけ
        let expire = '';
        if (on && kind === 'per_q') {
            // スルー・爆弾は1人ずつ答える時だけ（rule_engine.js normalize と同じ）。一斉は締め切りだけ
            const opts = [{ v: 'close', t: '締め切り' }]
                .concat(oneByOne ? [{ v: 'skip', t: 'スルー' }] : [])
                .concat(oneByOne && conf.mode !== 'buzz' ? [{ v: 'bomb', t: '爆弾' }] : []);
            const cur = opts.some(o => o.v === conf.timerOnExpire) ? conf.timerOnExpire : 'close';
            expire += this.row('問題', opts.length > 1 ? this.select('rp-t-expire', opts, cur) : '<p class="rp-fixed"><b>締め切り</b></p>');
            if (cur === 'bomb') {
                // 時限爆弾: 時間を隠す・罰を減点に（G16）
                const surv = conf.gameType === 'survival';
                if (surv || conf.gameType === 'timerace') expire += this.row('爆発', `<p class="rp-fixed"><b>${surv ? 'ミス1回' : '脱落'}</b></p>`);
                else expire += this.row('爆発', this.num('rp-bomb-deduct', Number(conf.bombDeduct) || 0, '点減点', { zero: '脱落' }));
                expire += `<label class="rp-check"><input type="checkbox" id="rp-bomb-hide" ${conf.bombHide ? 'checked' : ''}><span>残り時間を隠す</span></label>`;
            }
            // スルーで全員から点を引く（G18）— 点で競う時だけ
            if (cur === 'skip' && !['survival', 'timerace', 'territory'].includes(conf.gameType)) expire += this.row('スルー', this.num('rp-skip-deduct', Number(conf.skipDeduct) || 0, '点減点', { zero: 'なし' }));
        } else if (on && kind === 'pool') {
            expire += this.row('全体', '<p class="rp-fixed"><b>セット終了</b></p>');
        } else if (on && kind === 'personal') {
            expire += this.row('持ち時間', '<p class="rp-fixed"><b>脱落</b></p>');
        }
        // 答える人の時計が0 — 「答える時間」のすぐ下に（G12。離れた所にあって見つけにくかった）
        let ansExpire = '';
        if (canSec && ansSec > 0 && ctx.isPanel) {
            ansExpire += this.row('時間切れ', '<p class="rp-fixed"><b>誤答</b></p>');
        } else if (canSec && ansSec > 0) {
            const ae = conf.answerSecOnExpire === 'pass' ? 'pass' : 'wrong';
            ansExpire += this.row('時間切れ', this.select('rp-t-ans-expire', [
                { v: 'wrong', t: '誤答' },
                { v: 'pass', t: conf.mode === 'buzz' ? '全員もう一度押せる' : conf.mode === 'nominate' ? '指名し直し' : '次の人へ' },
            ], ae));
        }

        // 詳細: 止める・増減
        let adv = '';
        if (on && (kind === 'per_q' || kind === 'pool') && conf.mode === 'buzz' && conf.timerOnExpire !== 'bomb') {
            adv += `<label class="rp-check"><input type="checkbox" id="rp-t-pause" ${conf.timerPauseOnBuzz !== false ? 'checked' : ''}><span>早押しで時計停止</span></label>`;
        }
        if (on && (kind === 'pool' || kind === 'personal')) {
            adv += this.row('正解', this.num('rp-t-bonus', parseFloat(conf.timerBonusCorrect) || 0, '秒追加', { step: 0.5, zero: 'なし' }));
            adv += this.row('誤答', this.num('rp-t-penalty', parseFloat(conf.timerPenaltyWrong) || 0, '秒短縮', { step: 0.5, zero: 'なし' }));
        }

        const hd = (t) => this.head(t);
        // スライドショーの流れる問題（flow_quiz.js）— 時計は「項目の数×流れる間隔」
        const flowOn = !!conf.slideshow && !!window.App.RuleEngine.FLOW_SEC[conf.slideKind];
        // スライドショーの順番 — 1人ずつの答える時間だけ（過ぎたら次の人へ。ファイブツアーズの形）
        if (conf.slideshow && conf.mode === 'turn') {
            const ae = conf.answerSecOnExpire === 'wrong' ? 'wrong' : 'pass';
            box.innerHTML = `
                ${this.row('答える時間', this.num('rp-answer-sec', Number(conf.answerSec) || 10, '秒', { min: 1 }))}
                ${this.row('時間切れ', this.select('rp-t-ans-expire', [{ v: 'pass', t: '次の人へ' }, { v: 'wrong', t: '誤答' }], ae))}`;
            const as = box.querySelector('#rp-answer-sec');
            if (as) as.onchange = (e) => { conf.answerSec = this.readNum(e.target, 10, 1, 600); this.soft(); };
            const ax = box.querySelector('#rp-t-ans-expire');
            if (ax) ax.onchange = (e) => { conf.answerSecOnExpire = e.target.value; this.soft(); };
            return;
        }
        box.innerHTML = `
            ${hd('問題の時間')}
            ${conf.slideshow ? `<p class="rp-fixed" id="rp-slide-clock"><b>${flowOn ? '流れ終わるまで' : '1問ごと'}</b></p>` : this.tiles('tclock', tiles, clock)}
            ${flowOn ? this.flowRows(conf) : ''}
            ${on && !flowOn ? this.row(kind === 'personal' ? '1人' : kind === 'pool' ? '全体' : '1問', this.num('rp-t-secs', secs, '秒', { min: 1 })) : ''}
            ${this.adv(`
            ${canSec ? `${this.row(this.RE().answerSecName(conf, ctx), this.num('rp-answer-sec', ansSec, '秒', { zero: 'なし' }))}${ansExpire}` : ''}
            ${expire ? `${hd('時間切れ')}${expire}` : ''}
            ${adv}
            ${conf.mode === 'buzz' && /^free/.test(ctx.firstType || '') && !conf.readAloud ? `${hd('問題文')}${this.row('文字送り', this.select('rp-type-cps', [{ v: '0', t: 'なし' }, { v: '5', t: 'ゆっくり' }, { v: '8', t: 'ふつう' }, { v: '12', t: '速い' }], String(Number(conf.typeCps) || 0)))}` : ''}
            ${ctx.isAssoc ? `${hd('ヒント')}${this.row('開く間隔', this.num('rp-hint-sec', Number(conf.hintAutoSec) || 0, '秒ごと', { zero: '手動' }))}` : ''}`.trim())}`;
        const tc = box.querySelector('#rp-type-cps');
        if (tc) tc.onchange = () => { conf.typeCps = parseInt(tc.value) || 0; this.changed(); };
        const hs = box.querySelector('#rp-hint-sec');
        if (hs) hs.onchange = () => { conf.hintAutoSec = Math.max(0, parseInt(hs.value) || 0); this.soft(); };
        box.querySelectorAll('[data-rp="tclock"]').forEach(b => {
            b.onclick = () => {
                const v = b.dataset.val;
                if (v === 'off') conf.timeLimitEnabled = 'off';
                else {
                    const was = conf.timeLimitEnabled === 'on' ? (conf.timerKind || 'per_q') : 'off';
                    conf.timeLimitEnabled = 'on';
                    conf.timerKind = v;
                    if (was !== v) conf.timeLimitSeconds = v === 'per_q' ? 10 : 60;
                }
                this.changed();
            };
        });
        const q = (id) => box.querySelector('#' + id);
        if (q('rp-flow-lead')) q('rp-flow-lead').onchange = (e) => { conf.flowLead = this.readNum(e.target, 0, 0, 60); this.soft(); };
        if (q('rp-flow-sec')) q('rp-flow-sec').onchange = (e) => { conf.flowSec = this.readNum(e.target, 3, 1, 60); this.soft(); };
        if (q('rp-t-secs')) q('rp-t-secs').onchange = (e) => { conf.timeLimitSeconds = this.readNum(e.target, 10, 1, 3600); this.soft(); };
        if (q('rp-answer-sec')) q('rp-answer-sec').onchange = (e) => { conf.answerSec = this.readNum(e.target, 0, 0, 600); this.changed(); };
        if (q('rp-t-expire')) q('rp-t-expire').onchange = (e) => { conf.timerOnExpire = e.target.value; this.changed(); };
        if (q('rp-bomb-deduct')) q('rp-bomb-deduct').onchange = (e) => { conf.bombDeduct = this.readNum(e.target, 0, 0, 999); this.changed(); };
        if (q('rp-bomb-hide')) q('rp-bomb-hide').onchange = (e) => { conf.bombHide = e.target.checked; this.soft(); };
        if (q('rp-skip-deduct')) q('rp-skip-deduct').onchange = (e) => { conf.skipDeduct = this.readNum(e.target, 0, 0, 999); this.soft(); };
        if (q('rp-t-ans-expire')) q('rp-t-ans-expire').onchange = (e) => { conf.answerSecOnExpire = e.target.value; this.changed(); };
        if (q('rp-t-pause')) q('rp-t-pause').onchange = (e) => { conf.timerPauseOnBuzz = e.target.checked; this.soft(); };
        if (q('rp-t-bonus')) q('rp-t-bonus').onchange = (e) => { conf.timerBonusCorrect = this.readNum(e.target, 0, 0, 600); this.soft(); };
        if (q('rp-t-penalty')) q('rp-t-penalty').onchange = (e) => { conf.timerPenaltyWrong = this.readNum(e.target, 0, 0, 600); this.soft(); };
    },

};

// 数字の − ＋（rule_panel.js num）— 入力欄の値を1つ（小数の時はその刻みで）動かし、change を送る
document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.rp-step');
    if (!b) return;
    const input = b.parentNode.querySelector('input[type="number"]');
    if (!input) return;
    const step = parseFloat(input.step) || 1;
    const min = input.min !== '' ? parseFloat(input.min) : -Infinity;
    const max = input.max !== '' ? parseFloat(input.max) : Infinity;
    const cur = parseFloat(input.value) || 0;
    const dir = Number(b.dataset.step);
    // PC（#creator-view の中）の秒の欄は5秒ずつ（前は1秒ずつで、5秒にするのに5回押した）。スマホは前のまま
    const unit = b.closest('.rp-num') && b.closest('.rp-num').querySelector('.rp-num-unit');
    // ヒントの「秒ごと」は1秒ずつ（手動の次がいきなり5秒だった — テスター87）
    const bySec = step === 1 && unit && unit.textContent.trim() === '秒' && b.closest('#creator-view');
    const raw = bySec ? (dir > 0 ? Math.floor(cur / 5) * 5 + 5 : Math.ceil(cur / 5) * 5 - 5) : cur + step * dir;
    const next = Math.min(max, Math.max(min, Math.round(raw * 100) / 100));
    if (next === cur) return;
    input.value = (next === 0 && input.dataset.zero) ? '' : next;
    input.dispatchEvent(new Event('change', { bubbles: true }));
});
