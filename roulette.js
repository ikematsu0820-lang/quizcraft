/* =========================================================
 * roulette.js — 予想の「ルーレット」（2026-12-27 持ち主「都道府県に閉じるとつまらないので、応用が効く形で」）
 *
 *   盤は「項目」と「張れる所」の2つでできている（セットに1つ。conf.rlText に書き方のまま入れる）
 *     # 段の名前 点      … 段（点は「決まった点」の時の点。持ち点を賭ける時は倍率を当たりにくさから出す）
 *     まとまり: 項目 項目 …  … その段の張れる所（同じ項目が別の段の別のまとまりに入ってもよい — 赤黒と奇数偶数）
 *     項目 項目 …         … 名前の無い行は、項目1つずつが張れる所
 *     段の下に何も無い時    … 盤の全部の項目が1つずつ張れる所
 *   項目は書いた順（最初に出てきた順）。
 *   問題: type 'sort'・rp 'rl'・correct に正解の項目の名前（q.c は空）
 *   答え: '段の番号:まとまりの名前'（例 '1:東北'）。players/…/rpStake は賭けた点
 *   作る画面・解答者・判定・モニターの発表はここ。ほかの画面は rank_pick.js の道を通る
 * =======================================================*/
window.App = window.App || {};

App.Roulette = {
    // ひな形（作る画面の上の札）
    PRESETS: [
        ['都道府県', `# 東西 5
東日本: 北海道 青森 岩手 宮城 秋田 山形 福島 茨城 栃木 群馬 埼玉 千葉 東京 神奈川 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知
西日本: 三重 滋賀 京都 大阪 兵庫 奈良 和歌山 鳥取 島根 岡山 広島 山口 徳島 香川 愛媛 高知 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄
# 地方 15
北海道: 北海道
東北: 青森 岩手 宮城 秋田 山形 福島
関東: 茨城 栃木 群馬 埼玉 千葉 東京 神奈川
中部: 新潟 富山 石川 福井 山梨 長野 岐阜 静岡 愛知
関西: 三重 滋賀 京都 大阪 兵庫 奈良 和歌山
中国: 鳥取 島根 岡山 広島 山口
四国: 徳島 香川 愛媛 高知
九州沖縄: 福岡 佐賀 長崎 熊本 大分 宮崎 鹿児島 沖縄
# 都道府県 40`],
        ['月', `# 半期 2
上半期: 1月 2月 3月 4月 5月 6月
下半期: 7月 8月 9月 10月 11月 12月
# 季節 4
春: 3月 4月 5月
夏: 6月 7月 8月
秋: 9月 10月 11月
冬: 12月 1月 2月
# 月 10`],
        ['ルーレット', `# 赤黒 2
赤: 1 3 5 7 9 12 14 16 18 19 21 23 25 27 30 32 34 36
黒: 2 4 6 8 10 11 13 15 17 20 22 24 26 28 29 31 33 35
# 奇数偶数 2
奇数: 1 3 5 7 9 11 13 15 17 19 21 23 25 27 29 31 33 35
偶数: 2 4 6 8 10 12 14 16 18 20 22 24 26 28 30 32 34 36
# ダース 3
1〜12: 1 2 3 4 5 6 7 8 9 10 11 12
13〜24: 13 14 15 16 17 18 19 20 21 22 23 24
25〜36: 25 26 27 28 29 30 31 32 33 34 35 36
# 数字 36
0 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 32 33 34 35 36`],
        ['年代', `# 元号 2
昭和: 1980年 1981年 1982年 1983年 1984年 1985年 1986年 1987年 1988年
平成: 1989年 1990年 1991年 1992年 1993年 1994年 1995年 1996年 1997年 1998年 1999年 2000年 2001年 2002年 2003年 2004年 2005年 2006年 2007年 2008年 2009年 2010年 2011年 2012年 2013年 2014年 2015年 2016年 2017年 2018年
令和: 2019年 2020年 2021年 2022年 2023年 2024年 2025年 2026年
# 10年ごと 5
1980年代: 1980年 1981年 1982年 1983年 1984年 1985年 1986年 1987年 1988年 1989年
1990年代: 1990年 1991年 1992年 1993年 1994年 1995年 1996年 1997年 1998年 1999年
2000年代: 2000年 2001年 2002年 2003年 2004年 2005年 2006年 2007年 2008年 2009年
2010年代: 2010年 2011年 2012年 2013年 2014年 2015年 2016年 2017年 2018年 2019年
2020年代: 2020年 2021年 2022年 2023年 2024年 2025年 2026年
# 年 30`],
        ['白紙', ''],
    ],
    // 1つの段に並べる数の上限。これより多い段は、上の段で押したまとまりの中の物だけ開く
    OPEN_MAX: 12,

    textOf: function (conf) {
        const t = conf && typeof conf.rlText === 'string' ? conf.rlText : null;
        return t === null ? this.PRESETS[0][1] : t;
    },
    _cache: null,
    // 盤を読む → { items: [名前], tiers: [{ name, pts, groups: [{ name, of: [項目の番号] }] }] }
    board: function (conf) {
        const text = this.textOf(conf);
        if (this._cache && this._cache.text === text) return this._cache.b;
        const items = [], idx = {};
        const add = (n) => { if (!(n in idx)) { idx[n] = items.length; items.push(n); } return idx[n]; };
        const split = (s) => String(s || '').normalize('NFKC').split(/[\s、,，]+/).map(x => x.trim()).filter(Boolean);
        const tiers = [];
        let cur = null;
        String(text || '').split(/\r?\n/).forEach(line => {
            const l = line.trim();
            if (!l) return;
            if (/^[#＃]/.test(l)) {
                const m = l.replace(/^[#＃]\s*/, '').normalize('NFKC').match(/^(.*?)\s*(\d+)\s*点?$/);
                cur = { name: (m ? m[1] : l.replace(/^[#＃]\s*/, '')).trim() || `${tiers.length + 1}段目`, pts: m ? Number(m[2]) : 1, groups: [], all: false };
                tiers.push(cur);
                return;
            }
            if (!cur) { cur = { name: '1段目', pts: 1, groups: [], all: false }; tiers.push(cur); }
            const c = l.search(/[:：]/);
            if (c > 0) {
                const name = l.slice(0, c).trim();
                const of = split(l.slice(c + 1)).map(add);
                if (name && of.length) cur.groups.push({ name, of });
            } else split(l).forEach(n => cur.groups.push({ name: n, of: [add(n)] }));
        });
        // 下に何も無い段は、全部の項目が1つずつ
        tiers.forEach(t => { if (!t.groups.length) { t.all = true; t.groups = items.map((n, i) => ({ name: n, of: [i] })); } });
        const b = { items, tiers: tiers.filter(t => t.groups.length) };
        this._cache = { text, b };
        return b;
    },
    // 答え '段:まとまり' を読む
    parse: function (ans) {
        const s = String(ans || ''), i = s.indexOf(':');
        if (i < 0) return null;
        return { t: Number(s.slice(0, i)), g: s.slice(i + 1) };
    },
    groupOf: function (b, ans) {
        const a = this.parse(ans);
        const t = a && b.tiers[a.t];
        return t ? (t.groups.find(g => g.name === a.g) || null) : null;
    },
    itemIndex: function (b, name) {
        const n = String(name || '').normalize('NFKC').trim();
        return b.items.findIndex(x => x === n);
    },
    isCorrect: function (conf, q, ans) {
        const b = this.board(conf), g = this.groupOf(b, ans), k = this.itemIndex(b, q && q.correct);
        return !!(g && k >= 0 && g.of.includes(k));
    },
    // 倍率 — 当たりにくさ（全部の項目の数 ÷ まとまりの項目の数）。最低1.1倍
    odds: function (conf, ans, q) {
        const b = this.board(conf), g = this.groupOf(b, ans);
        if (!g || !b.items.length) return null;
        const cap = App.RankPick ? App.RankPick.capOf(q) : 100; // 競馬と同じ上限。問題ごとに選べる（2026-12-28）
        return Math.min(cap, Math.max(App.RankPick ? App.RankPick.AUTO_MIN : 1.1, Math.floor(b.items.length / g.of.length * 10) / 10));
    },
    // 決まった点
    pts: function (conf, ans) {
        const b = this.board(conf), a = this.parse(ans), t = a && b.tiers[a.t];
        return t ? t.pts : 0;
    },
    // 画面に出す答え（「東北」）
    ansText: function (conf, ans) {
        const a = this.parse(ans);
        return a ? a.g : String(ans || '');
    },
    // 正解の道（大きい段から: 東日本 › 東北 › 秋田）
    chain: function (conf, q) {
        const b = this.board(conf), k = this.itemIndex(b, q && q.correct);
        if (k < 0) return [];
        return b.tiers.map((t, i) => { const g = t.groups.find(x => x.of.includes(k)); return g ? { t: i, tier: t.name, name: g.name } : null; }).filter(Boolean);
    },

    // ---------------------------------------------------------
    // 作る画面（rank_pick.js の券種の箱の代わりに出す）
    // ---------------------------------------------------------
    // 盤を表で直すための形（書き方のまま。名前の無い行は1行のまま — 「0 1 2 …」を37行にしない）
    rawOf: function (text) {
        const tiers = [];
        let cur = null;
        String(text || '').split(/\r?\n/).forEach(line => {
            const l = line.trim();
            if (!l) return;
            if (/^[#＃]/.test(l)) {
                const m = l.replace(/^[#＃]\s*/, '').normalize('NFKC').match(/^(.*?)\s*(\d+)\s*点?$/);
                cur = { name: (m ? m[1] : l.replace(/^[#＃]\s*/, '')).trim(), pts: m ? Number(m[2]) : 1, rows: [] };
                tiers.push(cur);
                return;
            }
            if (!cur) { cur = { name: '', pts: 1, rows: [] }; tiers.push(cur); }
            const c = l.search(/[:：]/);
            cur.rows.push(c > 0 ? { name: l.slice(0, c).trim(), items: l.slice(c + 1).trim() } : { name: '', items: l });
        });
        return tiers;
    },
    textFrom: function (tiers) {
        return tiers.map((t, i) => [`# ${String(t.name || '').trim() || `${i + 1}段目`} ${Math.max(1, Number(t.pts) || 1)}`]
            .concat(t.rows.filter(r => String(r.items || '').trim()).map(r => { const n = String(r.name || '').replace(/[:：#＃\n]/g, '').trim(); const it = String(r.items).replace(/\s+/g, ' ').trim(); return n ? `${n}: ${it}` : it; }))
            .join('\n')).join('\n');
    },

    // ---------------------------------------------------------
    // 作る画面（rank_pick.js の券種の箱の代わりに出す）
    //   盤は表で直す（2026-12-28 持ち主。前は「# 東西 5」の書き方をそのまま打つ欄だった）
    //   段ごとに「段の名前・点」、その下に「まとまり・項目」の行。まとまりの無い段は全部の項目が1つずつ
    // ---------------------------------------------------------
    renderEditor: function (C, box) {
        const D = window.App.Data;
        const conf = (D && D.currentConfig) || {};
        if (typeof conf.rlText !== 'string') conf.rlText = this.PRESETS[0][1];
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
        const I = (n) => window.App.Icons ? window.App.Icons.svg(n, 16) : '';
        const preset = this.PRESETS.find(p => p[1] === conf.rlText);
        let raw = this.rawOf(conf.rlText);
        const ansHtml = () => { const b = this.board(conf), v = C._rlAns || ''; return `<option value="">-</option>${b.items.map(n => `<option value="${esc(n)}"${n === v ? ' selected' : ''}>${esc(n)}</option>`).join('')}`; };
        const tableHtml = () => raw.map((t, ti) => `<div class="rl-t" data-t="${ti}">
                <div class="rl-t-head"><input type="text" class="rl-t-name" value="${esc(t.name)}" placeholder="段の名前" aria-label="段の名前"><input type="number" class="rl-t-pts" min="1" value="${Math.max(1, Number(t.pts) || 1)}" aria-label="点"><span class="rl-t-unit">点</span><button type="button" class="rl-x" data-del-t aria-label="段を消す">${I('trash')}</button></div>
                ${t.rows.length ? t.rows.map((r, ri) => `<div class="rl-r" data-r="${ri}"><input type="text" class="rl-r-name" value="${esc(r.name)}" placeholder="まとまり" aria-label="まとまり"><textarea class="rl-r-items grow-ta" rows="1" placeholder="項目" aria-label="項目">${esc(r.items)}</textarea><button type="button" class="rl-x" data-del-r aria-label="行を消す">${I('wrong')}</button></div>`).join('')
                    : '<div class="rl-r rl-all">全部の項目を1つずつ</div>'}
                <button type="button" class="rl-add" data-add-r>${I('plus')}まとまり</button>
            </div>`).join('') + `<button type="button" class="rl-add rl-add-t" data-add-t>${I('plus')}段</button>`;
        box.innerHTML = `<span class="pb-style-lbl">盤</span>
            <div class="seg-ctl rl-presets">${this.PRESETS.map(([n]) => `<button type="button" data-rl="${esc(n)}" class="${preset && preset[0] === n ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>
            <div class="rl-grid">${tableHtml()}</div>
            <label class="rl-ans-row"><span class="pb-style-lbl">正解</span><select id="rl-ans">${ansHtml()}</select></label>`;
        const sel = box.querySelector('#rl-ans');
        sel.onchange = () => { C._rlAns = sel.value; const CI = window.App.CreatorInput; if (CI && CI.sectionLabels) CI.sectionLabels(); };
        box.querySelectorAll('[data-rl]').forEach(btn => { btn.onclick = () => {
            const p = this.PRESETS.find(x => x[0] === btn.dataset.rl);
            if (!p) return;
            conf.rlText = p[1];
            this.renderEditor(C, box);
        }; });
        const grid = box.querySelector('.rl-grid');
        const fit = () => requestAnimationFrame(() => { if (window.App.GrowText && grid.isConnected) window.App.GrowText.fitAll(grid); });
        fit();
        // 表を読んで書き方に戻し、正解の候補とひな形の印を合わせる（欄はそのまま — 打っている途中の欄を作り直さない）
        let tm = null;
        const sync = () => {
            conf.rlText = this.textFrom(raw);
            clearTimeout(tm);
            tm = setTimeout(() => {
                const s2 = box.querySelector('#rl-ans');
                if (s2) s2.innerHTML = ansHtml();
                box.querySelectorAll('[data-rl]').forEach(x => x.classList.toggle('on', (this.PRESETS.find(p => p[0] === x.dataset.rl) || [])[1] === conf.rlText));
            }, 250);
        };
        const redraw = () => { grid.innerHTML = tableHtml(); sync(); fit(); };
        grid.oninput = (e) => {
            const el = e.target, tEl = el.closest('.rl-t'), rEl = el.closest('.rl-r');
            const t = tEl && raw[Number(tEl.dataset.t)];
            if (!t) return;
            if (el.classList.contains('rl-t-name')) t.name = el.value;
            else if (el.classList.contains('rl-t-pts')) t.pts = Math.max(1, parseInt(el.value) || 1);
            else if (rEl && t.rows[Number(rEl.dataset.r)]) {
                const r = t.rows[Number(rEl.dataset.r)];
                if (el.classList.contains('rl-r-name')) r.name = el.value; else r.items = el.value;
            }
            sync();
        };
        grid.onclick = (e) => {
            const btn = e.target.closest('button');
            if (!btn) return;
            const tEl = btn.closest('.rl-t'), ti = tEl ? Number(tEl.dataset.t) : -1;
            if (btn.hasAttribute('data-add-t')) raw.push({ name: '', pts: 1, rows: [{ name: '', items: '' }] });
            else if (btn.hasAttribute('data-del-t')) raw.splice(ti, 1);
            else if (btn.hasAttribute('data-add-r')) raw[ti].rows.push({ name: '', items: '' });
            else if (btn.hasAttribute('data-del-r')) raw[ti].rows.splice(Number(btn.closest('.rl-r').dataset.r), 1);
            else return;
            redraw();
            const f = btn.hasAttribute('data-add-t') ? grid.querySelector('.rl-t:last-of-type .rl-t-name') : btn.hasAttribute('data-add-r') ? grid.querySelectorAll(`.rl-t[data-t="${ti}"] .rl-r-name`) : null;
            const target = f && (f.length !== undefined ? f[f.length - 1] : f);
            if (target) target.focus();
        };
        if (App.RankPick) App.RankPick.capRow(C, box); // 倍率の上限（盤の下）
    },

    // ---------------------------------------------------------
    // 解答者 — 段ごとに張れる所。多い段は、上の段で押したまとまりの中だけ開く
    // ---------------------------------------------------------
    renderPlayer: function (box, q, roomId, playerId) {
        const RP = App.RankPick;
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const rc = (typeof roomConfig !== 'undefined' && roomConfig) || {};
        const b = this.board(rc);
        const stake = RP.stakeOn(rc, q);
        const key = `${roomId}|${q.q || ''}|rl`;
        if (!this._st || this._st.key !== key) this._st = { key, pick: null, open: null, done: false, v: 1, have: 0 };
        const st = this._st;
        box.innerHTML = '';
        box.classList.remove('rp-done');
        const wrap = document.createElement('div');
        wrap.className = 'rl-table';
        box.appendChild(wrap);
        const stk = document.createElement('div');
        stk.className = 'rp-stake';
        stk.hidden = !stake;
        stk.innerHTML = RP.stakeHtml();
        box.appendChild(stk);
        const row = document.createElement('div');
        row.className = 'player-control-row';
        const send = document.createElement('button');
        send.type = 'button';
        send.className = 'btn-block btn-disabled';
        send.textContent = '送信'; // 並べ替え・順位予想と同じ言葉（2026-12-28 持ち主）
        row.appendChild(send);
        box.appendChild(row);
        const RE = window.App && window.App.RuleEngine;
        const max = () => (RE && RE.betMax ? RE.betMax(rc, st.have) : 3);
        RP.wireStake(stk, () => st.v, (v) => { st.v = v; }, max, () => st.done, () => paint());
        if (stake && window.db && roomId && playerId) window.db.ref(`rooms/${roomId}/players/${playerId}/periodScore`).once('value', sn => { st.have = Number(sn.val()) || 0; st.v = Math.min(st.v, max()); if (box.isConnected) paint(); });
        const ansOf = (t, g) => `${t}:${g}`;
        const paint = () => {
            // 開いたまとまり（多い段は、その中の物だけ）
            const openG = st.open ? this.groupOf(b, st.open) : null;
            wrap.innerHTML = b.tiers.map((t, ti) => {
                let gs = t.groups;
                if (gs.length > this.OPEN_MAX) gs = openG ? gs.filter(g => g.of.every(k => openG.of.includes(k))) : [];
                if (!gs.length) return '';
                const head = stake ? `×${this.odds(rc, ansOf(ti, gs[0].name), q) || ''}` : `${t.pts}点`;
                const same = gs.every(g => g.of.length === gs[0].of.length);
                const cols = gs.length <= 2 ? 2 : gs.length <= 6 ? 3 : 4;
                return `<div class="rl-tier"><div class="rl-head"><b>${esc(t.name)}</b>${same ? `<span>${head}</span>` : ''}</div><div class="rl-row c${cols}">${gs.map(g => {
                    const a = ansOf(ti, g.name);
                    return `<button type="button" class="rl-bet${st.pick === a ? ' sel' : ''}${st.open === a ? ' open' : ''}" data-a="${esc(a)}">${esc(g.name)}${same ? '' : `<small>${stake ? `×${this.odds(rc, a, q)}` : `${t.pts}点`}</small>`}</button>`;
                }).join('')}</div></div>`;
            }).join('');
            wrap.querySelectorAll('.rl-bet').forEach(x => { x.onclick = () => {
                if (st.done) return;
                const a = x.dataset.a;
                st.pick = st.pick === a ? null : a;
                if (this.groupOf(b, a) && b.tiers.some(t => t.groups.length > this.OPEN_MAX)) st.open = a;
                paint();
            }; });
            RP.showStake(stk, st.v);
            const x = st.pick && stake ? this.odds(rc, st.pick, q) : null;
            stk.querySelector('.rp-stake-x').textContent = RP.stakeText(st.v, x, st.have);
            wrap.hidden = st.done; stk.hidden = !stake || st.done; row.hidden = st.done;
            box.classList.toggle('rp-done', st.done);
            const ok = !!st.pick && !st.done;
            send.disabled = !ok; send.classList.toggle('btn-disabled', !ok); send.classList.toggle('btn-primary', ok);
        };
        // 「選び直す」で同じ欄に戻った時
        RP._reopen = () => { if (st.done) { st.done = false; paint(); } };
        send.onclick = () => {
            if (!st.pick || st.done) return;
            st.done = true;
            paint();
            const ref = window.db && roomId && playerId ? window.db.ref(`rooms/${roomId}/players/${playerId}`) : null;
            // 張った所を書いたら、届くのを待たずに答えも送る（同じ端末の書き込みは順に届く — 前は待つ間の1〜2秒まっ暗だった 2026-12-28 持ち主）
            const upd = { rpBet: 'rl' };
            if (stake) upd.rpStake = st.v;
            if (ref) ref.update(upd);
            if (typeof submitAnswer === 'function') submitAnswer(roomId, playerId, st.pick);
        };
        paint();
    },

    // ---------------------------------------------------------
    // モニターの発表 — 大きい段から1つずつ開け、張った所が当たった人に点
    // ---------------------------------------------------------
    renderReveal: function (viewer, container, q) {
        const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const conf = viewer.config || {};
        const chain = this.chain(conf, q);
        const seq = viewer._renderSeq;
        if (viewer._rlW) { try { viewer._rlW.ref.off('value', viewer._rlW.cb); } catch (e) { /* noop */ } viewer._rlW = null; }
        const ref = window.db.ref(`rooms/${viewer.roomId}/players`);
        let first = true;
        const cb = ref.on('value', snap => {
            if (seq !== viewer._renderSeq) { ref.off('value', cb); return; }
            const list = Object.values(snap.val() || {}).filter(p => p && p.name && p.lastAnswer)
                .map(p => ({ name: p.name, a: this.parse(p.lastAnswer), ans: this.ansText(conf, p.lastAnswer), win: p.lastResult === 'win' }));
            const gainOf = (p) => { const x = Object.values(snap.val() || {}).find(y => y && y.name === p.name); return x && x.lastResult === 'win' && x.lastGain != null ? App.RankPick.signed(Number(x.lastGain)) : ''; };
            container.style.flexDirection = 'column'; container.style.justifyContent = 'center'; container.style.alignItems = 'center';
            container.innerHTML = `<div class="vr-rl">
                <div class="vr-chain">${chain.map((c, i) => `<div class="vr-step" style="animation-delay:${first ? i * 1.2 : 0}s"><small>${esc(c.tier)}</small><b>${esc(c.name)}</b></div>`).join('<i class="vr-sep">›</i>')}</div>
                <div class="vr-list">${list.map(p => {
                    const hitAt = chain.findIndex(c => p.a && c.t === p.a.t && c.name === p.a.g);
                    const d = first ? (hitAt >= 0 ? hitAt : chain.length) * 1.2 : 0;
                    return `<div class="vr-row${p.win ? ' hit' : ' miss'}" style="animation-delay:${d}s"><b>${esc(p.name)}</b><span>${esc(p.ans)}</span><em>${gainOf(p)}</em></div>`;
                }).join('')}</div></div>`;
            if (!first) container.querySelectorAll('.vr-step, .vr-row').forEach(e => { e.style.animation = 'none'; });
            first = false;
        });
        viewer._rlW = { ref, cb };
    },
};
