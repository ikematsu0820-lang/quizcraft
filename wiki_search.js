// Wiki検索の書き方（一問一答）— 作る画面と解答者の画面で同じ部品を使う
//   日本語版ウィキペディアの記事を検索して選ぶ。正解は記事の番号（pageId）で決める。
//   ルール: conf.writeBy === 'search'（一斉・早押し × 手書きの問題）
//   問題:   q.wiki = { ids: [記事の番号], titles: [記事の名前], desc: 説明文を出すか, dab: カッコ書きを出すか }
//           記事を選ばなかった問題は q.wiki なし → 正解・別解の文字で判定（表記の違いは見ない）
//   候補:   20件取って、一覧・登場人物などを外し、親の記事・よく読まれている記事を上にして5件（rank）
//   判定:   rule_engine.js の wikiJudge（記事の番号 → 名前の一致 → 正解・別解の文字）
(function () {
    const API = 'https://ja.wikipedia.org/w/api.php';
    const LIMIT = 5;   // 出す候補の数
    const FETCH = 20;  // 取ってくる数（ここから外す・並べ替えて上の5件）
    // 一覧・登場人物などの派生の記事（候補を埋めてしまう）。記事の名前にあれば外し、説明文にだけあれば後ろへ
    const NOISE = ['の一覧', '一覧', 'の登場人物', 'のキャラクター', 'のエピソード', 'のディスコグラフィ', 'の楽曲', 'の収録曲', 'の用語', 'の年表', 'の受賞', 'の施設', 'の製品', '曖昧さ回避'];

    const WS = {
        endpoint: API,
        LIMIT: LIMIT,

        // 検索してよい長さか（2文字以上、漢字なら1文字から）
        ready: function (t) {
            const s = String(t || '').trim();
            return s.length >= 2 || /[㐀-鿿]/.test(s);
        },

        // 記事の名前の終わりのカッコ書き（例: 「(映画)」）を外す
        bare: function (title) {
            return String(title || '').replace(/\s*[(（][^()（）]*[)）]\s*$/, '') || String(title || '');
        },

        // 比べる時の形（全角半角・大文字小文字・かなカナ・記号と空白の違いは見ない）
        norm: function (t) {
            return String(t || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
                .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));
        },

        // 記事の書き出し「富士山（ふじさん、…）は」の読み（かなだけの時）
        yomi: function (ex) {
            const m = String(ex || '').match(/^[^（(\n]{1,40}[（(]([^、,，;；:：)）]+)/);
            const y = m ? m[1].replace(/\s/g, '') : '';
            return /^[ぁ-ゖァ-ヺー・]+$/.test(y) ? y : '';
        },

        _url: function (gen, q) {
            const p = new URLSearchParams({
                action: 'query', format: 'json', formatversion: '2', origin: '*',
                redirects: '1', prop: 'description|pageprops|pageviews|extracts', ppprop: 'disambiguation', pvipdays: '7',
                exintro: '1', explaintext: '1', exchars: '80', exlimit: String(FETCH),
            });
            if (gen === 'prefix') { p.set('generator', 'prefixsearch'); p.set('gpssearch', q); p.set('gpslimit', String(FETCH)); p.set('gpsnamespace', '0'); }
            else { p.set('generator', 'search'); p.set('gsrsearch', gen === 'text' ? q : `intitle:${q}`); p.set('gsrlimit', String(FETCH)); p.set('gsrnamespace', '0'); }
            return `${this.endpoint}?${p.toString()}`;
        },

        _pages: async function (gen, q, signal) {
            const r = await fetch(this._url(gen, q), { signal });
            if (!r.ok) throw new Error('http ' + r.status);
            const j = await r.json();
            const pages = (j && j.query && j.query.pages) || [];
            const list = Array.isArray(pages) ? pages : Object.values(pages);
            const seen = new Set();
            // 読みの転送ページが同じ記事に行き着くと、同じ記事が何度も返ることがある → 1つにまとめる
            return list.filter(p => p && p.pageid && !p.missing)
                .sort((a, b) => (a.index || 0) - (b.index || 0))
                .filter(p => !seen.has(p.pageid) && seen.add(p.pageid))
                .map((p, i) => ({
                    id: Number(p.pageid),
                    title: String(p.title || ''),
                    desc: String(p.description || ''),
                    dab: !!(p.pageprops && 'disambiguation' in p.pageprops) || /曖昧さ回避/.test(p.description || ''),
                    yomi: WS.yomi(p.extract),
                    views: Object.values(p.pageviews || {}).reduce((a, v) => a + (Number(v) || 0), 0),
                    rank: i,
                }));
        },

        // 外す・並べ替える（rank: API の順。views: 直近7日の閲覧数）
        //   1. 記事の名前に一覧・登場人物などがある記事と、曖昧さ回避は外す（打った文字に含まれる語は外さない）
        //   2. 候補の中に親の記事 X があれば、「Xの…」「X (…)」は大きく下げる（打った文字に「(」「の」があれば下げない）
        //   3. 打った文字と同じ名前 → カッコなし・短い名前 → よく読まれている記事 の順
        rank: function (term, list) {
            const t = String(term || '').trim();
            const nt = this.norm(t);
            const noise = NOISE.filter(w => !t.includes(w));
            const ids = new Set(), names = new Set();
            const kept = list.filter(x => !x.dab && !noise.some(w => x.title.includes(w))
                && !ids.has(x.id) && !names.has(x.title) && ids.add(x.id) && names.add(x.title));
            const keepDerived = /[(（の]/.test(t);
            const titles = kept.map(x => x.title);
            const score = (x) => {
                let s = 0;
                const nb = this.norm(this.bare(x.title));
                const ny = x.yomi ? this.norm(x.yomi).replace(/・/g, '') : '';
                if (this.norm(x.title) === nt || ny === nt) s += 1000; // 読みが同じ（「ふじさん」→ 富士山）も同じ名前と同じ扱い
                else if (nb === nt) s += 150; // カッコを外すと同じ（「富士 (列車)」など）は完全一致ほど上げない
                else if (nb.startsWith(nt) || (ny && ny.startsWith(nt))) s += 100;
                if (/[(（]/.test(x.title)) s -= 120;
                s -= x.title.length * 3;
                s += 25 * Math.log10(1 + (x.views || 0));
                if ((x.views || 0) < 10) s -= 60; // ほとんど読まれていない記事
                if (!keepDerived && titles.some(p => p !== x.title && p.length < x.title.length
                    && (x.title.startsWith(p + 'の') || x.title.startsWith(p + ' (') || x.title.startsWith(p + '(') || x.title.startsWith(p + '（')))) s -= 500;
                if (noise.some(w => x.desc.includes(w))) s -= 300; // 説明文にだけある時は外さず後ろへ（曲名・人物名の問題で正解が消えないように）
                s -= (x.rank || 0) * 0.5;
                return s;
            };
            return kept.map(x => ({ x, s: score(x) })).sort((a, b) => b.s - a.s).map(o => o.x);
        },

        // ひらがなだけの言葉はカタカナの形でも探す（「じゃいあんと」→「ジャイアント」）
        kata: function (t) {
            return /^[ぁ-ゖー]+$/.test(t) ? t.replace(/[ぁ-ゖ]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60)) : '';
        },

        // 候補を探す: 前方一致で20件 → 残りが少なければ名前の部分一致で足す → 外して並べ替えて上の5件
        //   ひらがなだけの時は、カタカナの形も同時に探して合わせる（同じ記事は1つに）
        search: async function (q, signal) {
            const term = String(q || '').trim();
            if (!this.ready(term)) return [];
            const terms = [term, this.kata(term)].filter(Boolean);
            const list = [], seen = new Set();
            const add = (got, off) => got.forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); list.push({ ...x, rank: x.rank + off }); } });
            // かなだけの時は本文の検索も（漢字の記事は書き出しの読みで見つかる。「ふじさん」→ 富士山）
            const kana = /^[ぁ-ゖァ-ヺー]+$/.test(term);
            const jobs = terms.map(t => this._pages('prefix', t, signal));
            if (kana) jobs.push(this._pages('text', term, signal));
            (await Promise.all(jobs)).forEach((got, i) => add(got, i * FETCH));
            if (this.rank(term, list).length < LIMIT) {
                (await Promise.all(terms.map(t => this._pages('search', t, signal)))).forEach((got, i) => add(got, (jobs.length + i) * FETCH));
            }
            return this.rank(term, list).slice(0, LIMIT);
        },

        // 検索の欄と候補の一覧（新しく欄を作る — 解答者の画面）
        //   opts.pick(item)    … 候補を押した時（解答者は仮に選ぶ）
        //   opts.desc / opts.dab … 説明文・カッコ書きを出すか（解答者は出さないのが基本）
        //   opts.hold          … 押した候補を光らせたままにする（解答者の2段階の決定）
        mount: function (host, opts) {
            const o = opts || {};
            const box = document.createElement('div');
            box.className = 'ws-box';
            box.innerHTML = `<input type="search" class="ws-input" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${o.placeholder || '答えを入力'}">`;
            host.appendChild(box);
            const h = this.attach(box.querySelector('.ws-input'), box, o);
            const destroy = h.destroy;
            h.el = box;
            h.destroy = () => { destroy(); box.remove(); };
            return h;
        },

        // 今ある欄に候補の一覧を付ける（作る画面の「正解」の欄）
        //   listHost … 一覧を入れる所。打つ前・文字が足りない時は一覧を出さない
        attach: function (inp, listHost, opts) {
            const o = opts || {};
            const state = document.createElement('div');
            state.className = 'ws-state'; state.hidden = true;
            const listEl = document.createElement('div');
            listEl.className = 'ws-list'; listEl.setAttribute('role', 'listbox');
            listHost.appendChild(state); listHost.appendChild(listEl);
            let timer = 0, ctrl = null, seq = 0, items = [], sel = null;
            const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            const say = (t) => { state.hidden = !t; state.textContent = t || ''; };
            const draw = () => {
                listEl.innerHTML = items.map((x, i) => {
                    const name = o.dab === false ? WS.bare(x.title) : x.title;
                    const on = sel && sel.id === x.id;
                    const done = o.isPicked && o.isPicked(x);
                    return `<button type="button" class="ws-item${on ? ' on' : ''}${done ? ' done' : ''}" role="option" aria-selected="${on || !!done}" data-i="${i}"><span class="ws-title">${esc(name)}</span>${o.desc && x.desc ? `<span class="ws-desc">${esc(x.desc)}</span>` : ''}</button>`;
                }).join('');
                listEl.querySelectorAll('.ws-item').forEach(b => {
                    // 押した時に欄からフォーカスが外れてキーボードが閉じないように
                    b.onmousedown = (e) => e.preventDefault();
                    b.onclick = () => {
                        const x = items[Number(b.dataset.i)];
                        if (!x) return;
                        if (o.hold) { sel = x; draw(); }
                        if (o.pick) o.pick(x);
                        if (o.closeOnPick) { items = []; draw(); say(''); }
                    };
                });
            };
            const run = async () => {
                const term = inp.value.trim();
                if (ctrl) ctrl.abort();
                if (!WS.ready(term)) { items = []; draw(); say(''); return; }
                const my = ++seq;
                ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
                say('検索中');
                try {
                    const got = await WS.search(term, ctrl && ctrl.signal);
                    if (my !== seq) return; // 新しい検索が始まっている
                    items = got;
                    say(got.length ? '' : '該当なし');
                    draw();
                } catch (e) {
                    if (my !== seq || (e && e.name === 'AbortError')) return;
                    items = []; draw(); say('通信できません');
                }
            };
            const onInput = () => {
                // 文字を変えたら仮の選択は外す
                if (sel) { sel = null; if (o.pick && o.hold) o.pick(null); }
                clearTimeout(timer);
                timer = setTimeout(run, 300);
            };
            const onKey = (e) => { if (e.key === 'Enter' && !e.isComposing && o.enterSearch !== false) { e.preventDefault(); clearTimeout(timer); run(); } };
            inp.addEventListener('input', onInput);
            inp.addEventListener('keydown', onKey);
            return {
                input: inp,
                selected: () => sel,
                redraw: draw,
                clear: () => { inp.value = ''; items = []; sel = null; draw(); say(''); },
                hide: () => { clearTimeout(timer); if (ctrl) ctrl.abort(); seq++; items = []; draw(); say(''); },
                disable: (on) => { inp.disabled = !!on; listEl.querySelectorAll('button').forEach(b => { b.disabled = !!on; }); },
                destroy: () => {
                    clearTimeout(timer); if (ctrl) ctrl.abort();
                    inp.removeEventListener('input', onInput); inp.removeEventListener('keydown', onKey);
                    state.remove(); listEl.remove();
                },
            };
        },
    };

    window.App = window.App || {};
    window.App.WikiSearch = WS;
})();
