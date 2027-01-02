/* =========================================================
 * qc_shell.js — 作る・出す側の画面の「動き」をそろえる
 *   1. 画面の切り替えに動きを付ける（スマホ）
 *      奥へ進む: 新しい画面が右から入る／戻る: 今の画面が右へ抜けて、前の画面が見える
 *      → 戻るボタンは「‹」だけでも、どこへ行くかが動きで分かる
 *   2. 一覧の画面は、見出しを押すと一番上へ戻る（指の端末）
 *   3. キーボードが出ている間は、下に固定した帯を隠す（一問一答以外の作成画面）
 *      帯がキーボードの上で跳ねたり、入力欄に重なったりしていた
 * =======================================================*/
(function () {
    const App = window.App;
    if (!App || !App.Ui || !App.Ui.showView) return;

    // 画面の深さ（数が大きいほど奥）。ここに無い画面（モニター・解答者など）には動きを付けない
    const DEPTH = {
        'host-login-view': 0,
        'host-main-menu-view': 1,
        'select-type-view': 2, 'saved-items-view': 2, 'public-sets-view': 2, 'sound-library-view': 2, 'host-control-view': 2,
        'creator-view': 3,
    };
    const DUR = 320;
    const U = App.Ui;
    const orig = U.showView;
    let timer = null;

    const visibleView = () => [...document.querySelectorAll('.view')].find(v => !v.classList.contains('hidden') && DEPTH[v.id] !== undefined);
    const isPhone = () => !(App.Device ? App.Device.isPC() : window.innerWidth >= 768);

    // ---------- 動いている間の画面の箱（ここ1か所） ----------
    //   画面が横に動く間（transform が付いている間）は、中の position: fixed が、端末の画面ではなく動く画面を基準にする。
    //   動く画面は端末の画面より高い（下の余白110px・iPhone の 100vh）ので、下の帯・「…」・空の一覧の字が、その分だけ沈んで、止まってから上がっていた（2027-01-01 持ち主）
    //   → 部品ごとに置き直さず、動いている間だけ、動く画面の箱を端末の画面とぴったり同じ場所・同じ高さにする。中に固定の部品を足しても、何もしなくてよい
    //   横に動かす時は必ずここを通す（showView・creator_mobile.js runSlide・SwipeBack）。見張りは dev/tests/slide_hold.js
    const Move = App.ViewMove = {
        held: new Map(), // 画面 → 今動かしている所の名前
        from: null,      // 指で動かした所から続けて抜ける時 { el, x }

        // 固定の部品が基準にする場所（端末で違うので、数で決めずに、固定した透明な1枚で測る）
        screen: function () {
            const e = document.createElement('div');
            e.style.cssText = 'position:fixed; inset:0; visibility:hidden; pointer-events:none;';
            document.body.appendChild(e);
            const r = e.getBoundingClientRect(); e.remove();
            return r;
        },
        hold: function (el, by) {
            if (!el || getComputedStyle(el).position === 'fixed') return; // 固定の画面（一覧の5つ・一問一答の書く画面）は、もともと同じ箱
            const by0 = this.held.get(el);
            if (by0) { by0.add(by); return; }
            const s = this.screen(), r = el.getBoundingClientRect(), was = this.snap(el);
            this.box(el, by, was, { position: 'relative', top: was.y + 'px', marginBottom: (r.height - s.height) + 'px' }); // 下に残っていた長さは余白にして、ページの長さとスクロールの場所を変えない
        },
        // was: 動く前の様子（snap）。y は画面の上の端より上に隠れている量で、中身はその分だけ上へずらして、見えている場所を変えない
        box: function (el, by, was, at) {
            if (!this.held.has(el)) this.held.set(el, new Set());
            this.held.get(el).add(by);
            const flow = getComputedStyle(el).display === 'block';
            this.unbox(el);
            Object.assign(el.style, { minHeight: '0', height: was.h + 'px', ...(flow ? { display: 'flow-root' } : {}), ...at });
            el.style.setProperty('--mv-y', was.y + 'px');
            el.classList.add('mv-hold');
            document.documentElement.classList.add('qc-anim');
            el._mvStick = was.stick.map(([x, top]) => { x.style.translate = ''; const d = top - x.getBoundingClientRect().top; if (Math.abs(d) > 0.5) x.style.translate = `0 ${d}px`; return x; });
        },
        unbox: function (el) { ['minHeight', 'height', 'position', 'top', 'marginBottom', 'display'].forEach(k => { el.style[k] = ''; }); },
        release: function (el, by) {
            const set = this.held.get(el);
            if (!set) return;
            set.delete(by);
            if (set.size) return;
            this.held.delete(el);
            this.unbox(el);
            el.style.removeProperty('--mv-y');
            el.classList.remove('mv-hold');
            if (!this.held.size && !timer) document.documentElement.classList.remove('qc-anim');
            (el._mvStick || []).forEach(x => { x.style.translate = ''; }); el._mvStick = null;
        },
        // 動く前の様子: どこまで動かしてあったかと、上や下に張り付いている部品（sticky の見出しなど）の場所。箱を替えた後や、ページから外れて固定になる離れる画面でも、同じ場所に見せる
        snap: function (el) {
            const s = this.screen(), stick = [];
            const walk = (n) => { for (const c of n.children) { const cs = getComputedStyle(c); if (cs.display === 'none') continue; if (cs.position === 'sticky') stick.push([c, c.getBoundingClientRect().top]); walk(c); } };
            if (getComputedStyle(el).position !== 'fixed') walk(el);
            return { y: s.top - el.getBoundingClientRect().top + (parseFloat(el.style.getPropertyValue('--mv-y')) || 0), h: s.height, stick };
        },
        leave: function (el, was, by) {
            if (el.classList.contains('view-fixed')) return;
            this.box(el, by, was, {});
        },
        // 指で x まで動かした画面を、go()（‹ と同じこと）でそのまま抜けさせる。画面が替わらない時（確かめが出た・足りない所がある）は元の位置へ
        go: function (el, x, go, end) {
            this.from = { el, x };
            go();
            if (!this.from) { end && end(); return; }
            this.from = null;
            this.settle(el, end);
        },
        // 続きから抜ける動きの始まりの位置（showView・creator_mobile.js slideBack が使う）。指で動かしていない時は 0
        take: function (el) {
            const f = this.from;
            if (!f || f.el !== el) return 0;
            this.from = null;
            el.style.transition = ''; el.style.transform = '';
            el.style.setProperty('--mv-from', f.x + 'px');
            return f.x;
        },
        // 動きが終わる頃に1回。数え始めは最初の1コマから（押した直後の処理が長い端末では、数え終わりが先に来て、動きが途中で切れていた）。戻り値は止める物
        later: function (ms, done) {
            let id = 0, off = false;
            const start = () => { if (off || id) return; id = setTimeout(done, ms); };
            requestAnimationFrame(start); const spare = setTimeout(start, 400); // 裏に回っている時はコマが来ない
            return () => { off = true; clearTimeout(id); clearTimeout(spare); };
        },
        // ---------- 指で動かしている間、下に見せる前の画面 ----------
        //   前は何も敷かず、動かした分だけ真っ黒だった（2027-01-01 持ち主「前の画面を見せる」）。戻る先は BACK の表の to だけが決める（‹ と同じ所）
        //   ‹ の動き（qc-in-left: 左へ28%ずれて半分暗い所から入ってくる）を、指の進みに合わせて見せ、離した所からその続きで入る
        under: null,
        lay: function (el, tg) {
            this.lift();
            if (!el) return;
            tg.classList.add('qc-drag');
            this.under = el;
            el.classList.add('qc-under');
            this.slideUnder(0);
        },
        slideUnder: function (p, ms) {
            const el = this.under;
            if (!el) return;
            el.style.transition = ms ? `transform ${ms}ms ease-out, opacity ${ms}ms ease-out` : '';
            el.style.setProperty('--mv-u', String(Math.max(0, Math.min(1, p))));
        },
        // 敷いた画面を片付ける。to … これから出てくる画面（敷いていた物なら、今の位置から続けて入る）
        lift: function (to) {
            document.querySelectorAll('.qc-drag').forEach(x => x.classList.remove('qc-drag'));
            const el = this.under;
            if (!el) return;
            this.under = null;
            el.style.transition = '';
            el.classList.remove('qc-under');
            if (el.classList.contains('qc-peek')) el.remove();
            else if (el !== to) el.style.removeProperty('--mv-u');
        },
        // 元の位置へ戻す。箱を元に戻すのは、動きを必ず止めてから（端末が重い時は動きが遅れて残り、その間だけ帯が沈んでいた）
        settle: function (el, after) {
            el.style.transition = 'transform 0.2s ease-out'; el.style.transform = '';
            this.slideUnder(0, 200);
            const end = () => { off(); this.lift(); el._mvEnd = null; el.style.transition = 'none'; void el.offsetWidth; this.release(el, 'swipe'); el.style.transition = ''; after && after(); };
            const off = this.later(220, end);
            el._mvEnd = end; // 戻る途中でまた指を置いた時は、先に終わらせる
        },
    };

    const cleanup = () => {
        document.querySelectorAll('.qc-leave, .qc-enter').forEach(v => {
            v.classList.remove('qc-leave', 'qc-enter', 'qc-fwd', 'qc-back');
            ['--mv-from', '--mv-u'].forEach(k => v.style.removeProperty(k));
            Move.release(v, 'view'); Move.release(v, 'swipe');
        });
        document.documentElement.classList.remove('qc-anim');
    };

    U.showView = function (targetId) {
        const target = typeof targetId === 'string' ? document.getElementById(targetId) : targetId;
        const cur = visibleView();
        // 作る画面の ‹ は、来た画面へ戻す（保存したセット・みんなのセットから開いた時に、形式選択へ戻っていた）
        if (target && target.id === 'creator-view' && cur && ['select-type-view', 'saved-items-view', 'public-sets-view'].includes(cur.id)) App._creatorFrom = cur.id;
        // 左上のボタンの名前は、押すと戻る先と同じに（保存したセットから開いても「形式選択」と書いてあった）
        if (target && target.id === 'creator-view' && cur && cur.id !== 'creator-view') {
            const back = document.getElementById('creator-back-btn');
            if (back) back.textContent = { 'saved-items-view': '保存したセット', 'public-sets-view': 'みんなのセット' }[App._creatorFrom] || '形式選択';
        }
        const a = cur && DEPTH[cur.id], b = target && DEPTH[target.id];
        const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const moves = !!target && !!cur && cur !== target && !still && isPhone() && a !== undefined && b !== undefined && a !== b;
        let was = null;
        try {
            if (moves) { if (timer) { timer(); timer = null; cleanup(); } was = Move.snap(cur); }
        } catch (e) { was = null; }
        const r = orig.apply(this, arguments);
        // 作る画面は、入ってくる1コマ目から、その形式の一覧の形で（前は0.06秒ほど、前に開いた形式の帯が見えて入れ替わっていた）
        if (target && target.id === 'creator-view') Promise.resolve().then(() => { try { App.CreatorScript && App.CreatorScript.apply(); } catch (e) { /* noop */ } });
        try {
            if (cur && cur !== target) Move.take(cur);
            Move.lift(was ? target : null);
            if (!was) { if (cur && cur !== target) { cur.style.removeProperty('--mv-from'); Move.release(cur, 'swipe'); } return r; }
            const dir = b > a ? 'qc-fwd' : 'qc-back';
            document.documentElement.classList.add('qc-anim');
            // 離れる画面: 隠れた後も、動きが終わるまで同じ位置に見せておく
            cur.classList.add('qc-leave', dir);
            Move.leave(cur, was, 'view');
            Move.hold(target, 'view');
            target.classList.add('qc-enter', dir);
            timer = Move.later(DUR + 40, () => { timer = null; cleanup(); });
        } catch (e) { cleanup(); }
        return r;
    };

    // ---------- 右へスワイプで戻る（‹ と同じ。スマホだけ） ----------
    //   指に合わせて画面が右へ動き、3割ほど動かすか、さっと払うと戻る。足りなければ元に戻る。
    //   どの画面で戻れるかは、下の BACK の表1つ。作る画面は形式ごとに書かない（前は一覧の作りごとに付けていて、ジャンル×点だけ付いていなかった 2027-01-01 持ち主）
    //   ‹ のある画面が表に無いと dev/tests/swipe_back.js が落ちる
    const S = () => App.CreatorScript, M = () => App.CreatorMobile;
    const busy = () => document.body.classList.contains('cm-noscroll') || !!document.querySelector('.qd-ov:not(.sh-out), #cm-sheet:not(.hidden), #cs-screen .cs-sheet:not(.hidden), .pbg-drag-ghost');
    const onScript = () => document.body.classList.contains('cs-on');
    const view = (id) => document.getElementById(id);
    const home = () => view(App.State.currentShowId ? 'host-main-menu-view' : 'host-login-view');
    // 保存したセットの一覧を、開いた時（Dashboard.openSavedItems）と同じ中身・同じ場所に
    const savedList = () => { const D = App.Dashboard; if (D && D.setsData) D._render(); return { el: view('saved-items-view'), after: () => D && D._spot(false) }; };
    const cameFrom = () => (App._creatorFrom === 'saved-items-view' ? savedList() : view(App._creatorFrom || 'select-type-view')); // 作る画面の ‹ の先（host_core.js の back-to-select-type と同じ）
    const press = (id) => { const b = document.querySelector(`#${id} .view-header .header-back-btn`); b && b.click(); };
    //   to: 戻る先の画面（動かしている間、下に見せる）。書く画面 → 一覧 は、自分で下に一覧を敷く
    const BACK = [
        // 作る画面: 一問一答の書く画面 → 一覧
        { id: 'creator-view', on: () => onScript() && S().pageOpen, target: () => document.querySelector('#cs-screen .cs-epage'),
            back: (pg) => {
                pg.style.transition = ''; pg.style.transform = ''; // ここから右へ抜ける（今の位置から続けて動く）
                S().closePage();
            } },
        // 作る画面: ほかの形式の書く画面 → 一覧（右のモードの時の右スワイプは、左のモードへ mode_tabs.js）
        { id: 'creator-view', on: () => !onScript() && M().screen === 'edit' && !(App.ModeTabs && App.ModeTabs.takesRightSwipe()),
            start: () => M().swipeStart(), go: () => M().backToList(), end: () => M().swipeEnd() },
        // 作る画面: 一覧 → 来た画面
        { id: 'creator-view', on: () => onScript() || M().screen === 'list', to: cameFrom, go: () => (onScript() ? S().back() : press('creator-view')) },
        // 行を左にずらして削除を出している時は、戻らずに行を閉じる方を優先。フォルダの中は、画面が替わらないので抜けてから中身を替える
        { id: 'saved-items-view', on: () => !document.querySelector('#saved-items-view .item-open'), stay: () => !!(App.Dashboard && App.Dashboard._folder),
            to: () => (App.Dashboard && App.Dashboard._folder ? App.Dashboard.peekUp() : home()) },
        { id: 'select-type-view', to: home }, { id: 'public-sets-view', to: home }, { id: 'sound-library-view', to: home },
    ];
    const now = (v) => (v.matches('.hidden, .qc-enter, .cm-slide-in, .cm-slide-out') || !isPhone() || busy()) ? null : BACK.find(r => r.id === v.id && (!r.on || r.on()));
    // 横に送れる並び（盤など）の途中・つまみの上では戻らない
    const skip = (t, v) => {
        if (!t.closest || t.closest('input[type="range"], #cm-preview, [data-noswipe]')) return true;
        for (let e = t; e && e !== v; e = e.parentElement) if (e.scrollLeft > 0 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true;
        return false;
    };
    App.SwipeBack = { BACK, screenOf: now };
    [...new Set(BACK.map(r => r.id))].forEach(id => {
        const v = document.getElementById(id);
        if (!v) return;
        let sx = 0, sy = 0, st = 0, lx = 0, mode = null, tg = null, row = null;
        v.addEventListener('touchstart', (e) => {
            if (mode === 'drag') return; // 2本目の指は見ない
            row = e.touches.length === 1 && !skip(e.target, v) ? now(v) : null;
            mode = row ? null : 'no';
            if (!row) return;
            sx = lx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
        }, { passive: true });
        v.addEventListener('touchmove', (e) => {
            if (mode === 'no' || !row) return;
            const x = e.touches[0].clientX, dx = x - sx, dy = e.touches[0].clientY - sy;
            if (!mode) {
                if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
                // 右向きで、縦より横が大きい時だけ（縦のスクロールはそのまま）。長押しで何かを持っている時も動かさない
                if (dx <= 0 || Math.abs(dx) < Math.abs(dy) * 1.5 || busy()) { mode = 'no'; return; }
                tg = row.target ? row.target() : v;
                if (!tg) { mode = 'no'; return; }
                mode = 'drag';
                tg._mvEnd && tg._mvEnd();
                Move.hold(tg, 'swipe');
                row.start && row.start();
                if (row.to) {
                    const u = row.to(), el = u && u.el || u;
                    Move.lay(el, tg);
                    const list = el && !el.matches('.qc-peek') && U.bodyOf(el);
                    if (list) list.scrollTop = 0; // 開いた時（showView の toTop）と同じ場所に
                    u && u.after && u.after();
                }
                tg.style.transition = 'none';
            }
            e.preventDefault();
            lx = x;
            tg.style.transform = `translateX(${Math.max(0, x - sx)}px)`;
            Move.slideUnder((x - sx) / (window.innerWidth || 390));
        }, { passive: false });
        const end = (e) => {
            if (mode !== 'drag') { mode = null; return; }
            if (e.touches && e.touches.length) return;
            mode = null;
            const dx = Math.max(0, lx - sx), w = window.innerWidth || 390, speed = dx / Math.max(1, Date.now() - st);
            if (e.type === 'touchcancel' || !(dx > w * 0.3 || (speed > 0.5 && dx > 40))) { Move.settle(tg, row.end); return; }
            if (row.back) { row.back(tg); return; }
            if (row.stay && row.stay()) {
                const t = tg;
                t.style.transition = 'transform 0.22s ease-out'; t.style.transform = 'translateX(100%)';
                Move.slideUnder(1, 220);
                setTimeout(() => { press(id); t.style.transition = ''; t.style.transform = ''; Move.lift(); }, 220);
                return;
            }
            Move.go(tg, dx, row.go || (() => press(id)), row.end);
        };
        v.addEventListener('touchend', end);
        v.addEventListener('touchcancel', end);
    });

    // ---------- 見出しを押すと一番上へ ----------
    //   見出しを固定した画面（.view-fixed）はページが動かないので、iPhone の「時計を押すと一番上へ」が効かない。代わりに見出しを押す（2026-12-31 持ち主「足す」）
    //   指の端末だけ。見出しの中のボタン（‹・ログアウト・選択）はそのまま
    //   （iPhone は押せる物でない所の click を document まで届けないので、見出しに直に付ける）
    //   後から作る見出し（作る画面）は、作った所で App.Ui.tapTop(見出し) を呼ぶ
    U.tapTop = (head) => {
        head.addEventListener('click', (e) => {
            if (e.target.closest('button, a, input') || window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
            const body = U.bodyOf(head.parentElement);
            if (!body || !body.scrollTop) return;
            const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            body.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
        });
    };
    document.querySelectorAll('.view-fixed > .view-header, #creator-view > .view-header').forEach(U.tapTop);

    // ---------- キーボード ----------
    const vv = window.visualViewport;
    if (vv) {
        const typing = () => {
            const a = document.activeElement;
            return !!(a && a.matches && a.matches('textarea, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=button])'));
        };
        // キーボードを閉じた後、iPhone は画面の位置を戻さないことがある（上の行が外に出たまま・下の帯の下にすき間）。
        //   閉じた時に、はみ出したスクロールを内容の下の端までに戻し、少し動かして固定の帯の位置を測り直させる
        let kbWas = false;
        const settle = () => {
            if (document.body.classList.contains('qc-kb') || document.body.classList.contains('cs-on')) return;
            const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
            const y = Math.min(window.scrollY, max);
            window.scrollTo(window.scrollX, y + 1);
            window.scrollTo(window.scrollX, y);
        };
        // 見えている所（キーボードの上まで）の場所と高さ。書く画面はこれに合わせて縮み、見出しはキーボードが出ても上に残る（style_app.css）
        const fit = U.fitKb = () => { // creator_script.js（一問一答の書く画面）も使う
            document.documentElement.style.setProperty('--kb-top', vv.offsetTop + 'px');
            document.documentElement.style.setProperty('--kb-h', vv.height + 'px');
        };
        // 縮んだ後、書いている欄が見出しや下に隠れない所へ
        const seen = () => {
            const a = document.activeElement, v = visibleView(), b = v && U.bodyOf(v);
            if (b && a !== b && b.contains(a)) a.scrollIntoView({ block: 'nearest' });
        };
        // キーボードが出ているか。iPhone の innerHeight は、出ている間に引くと縮んで当てにならないので、ページの高さとも比べる
        const open = U.kbOpen = () => Math.max(window.innerHeight, document.documentElement.clientHeight) - vv.height > 120; // creator_script.js も使う
        // キーボードが出ている間、iPhone は動く所の無い所（見出し・下の帯・収まっている中身）を引くとページごと動かし、見出しが外へ出る。
        //   見えている所に合わせて縮む画面（FIT）は全部見えているので、そこでは引いても動かさない。中身が長い時は中身だけが動く
        const FIT = '#creator-view.view-fixed, #sm-overlay:has(> .view-col), #cs-pop, #pc-ov';
        const hold = (e) => {
            const root = e.target.closest && e.target.closest(FIT);
            if (!root || e.touches.length > 1 || e.target.matches('input[type=range]')) return;
            for (let n = e.target; n !== root.parentElement; n = n.parentElement) {
                const c = getComputedStyle(n), moves = (o) => /auto|scroll/.test(o);
                if (n.scrollHeight > n.clientHeight + 1 && moves(c.overflowY) || n.scrollWidth > n.clientWidth + 1 && moves(c.overflowX)) return;
            }
            if (e.cancelable) e.preventDefault();
        };
        const upd = () => {
            const kb = typing() && open();
            fit();
            document.body.classList.toggle('qc-kb', kb);
            if (kb) seen();
            document[kb ? 'addEventListener' : 'removeEventListener']('touchmove', hold, { passive: false });
            if (kbWas && !kb) { setTimeout(settle, 60); setTimeout(settle, 350); }
            kbWas = kb;
        };
        vv.addEventListener('resize', upd); vv.addEventListener('scroll', fit);
        document.addEventListener('focusin', () => { upd(); setTimeout(upd, 150); setTimeout(upd, 400); });
        document.addEventListener('focusout', () => setTimeout(upd, 80));
    }
})();
