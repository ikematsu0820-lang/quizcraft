// Wiki検索の書き方（一問一答）— 作る画面と解答者の画面で同じ部品を使う
//   日本語版ウィキペディアの記事を検索して選ぶ。正解は記事の番号（pageId）で決める。
//   ルール: conf.writeBy === 'search'（一斉・早押し × 手書きの問題）
//   問題:   q.wiki = { ids: [記事の番号], titles: [記事の名前], desc: 説明文を出すか, dab: カッコ書きを出すか }
//   判定:   rule_engine.js の wikiJudge（記事の番号 → 名前の一致 → 正解・別解の文字）
(function () {
    const API = 'https://ja.wikipedia.org/w/api.php';
    const LIMIT = 8;

    const WS = {
        endpoint: API,

        // 検索してよい長さか（2文字以上、漢字なら1文字から）
        ready: function (t) {
            const s = String(t || '').trim();
            return s.length >= 2 || /[㐀-鿿]/.test(s);
        },

        // 記事の名前の終わりのカッコ書き（例: 「(映画)」）を外す
        bare: function (title) {
            return String(title || '').replace(/\s*[(（][^()（）]*[)）]\s*$/, '') || String(title || '');
        },

        _url: function (gen, q) {
            const p = new URLSearchParams({
                action: 'query', format: 'json', formatversion: '2', origin: '*',
                redirects: '1', prop: 'description|pageprops', ppprop: 'disambiguation',
            });
            if (gen === 'prefix') { p.set('generator', 'prefixsearch'); p.set('gpssearch', q); p.set('gpslimit', '10'); p.set('gpsnamespace', '0'); }
            else { p.set('generator', 'search'); p.set('gsrsearch', `intitle:${q}`); p.set('gsrlimit', '10'); p.set('gsrnamespace', '0'); }
            return `${this.endpoint}?${p.toString()}`;
        },

        _pages: async function (gen, q, signal) {
            const r = await fetch(this._url(gen, q), { signal });
            if (!r.ok) throw new Error('http ' + r.status);
            const j = await r.json();
            const pages = (j && j.query && j.query.pages) || [];
            const list = Array.isArray(pages) ? pages : Object.values(pages);
            return list.filter(p => p && p.pageid && !p.missing)
                .sort((a, b) => (a.index || 0) - (b.index || 0))
                .map(p => ({
                    id: Number(p.pageid),
                    title: String(p.title || ''),
                    desc: String(p.description || ''),
                    dab: !!(p.pageprops && 'disambiguation' in p.pageprops) || /曖昧さ回避/.test(p.description || ''),
                }));
        },

        // 候補を探す: 前方一致 → 少なければ名前の部分一致で足す。曖昧さ回避と「〜の一覧」は後ろへ
        search: async function (q, signal) {
            const term = String(q || '').trim();
            if (!this.ready(term)) return [];
            let list = await this._pages('prefix', term, signal);
            if (list.length < 5) {
                const more = await this._pages('search', term, signal);
                const seen = new Set(list.map(x => x.id));
                more.forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); list.push(x); } });
            }
            const low = (x) => x.dab || /の一覧$/.test(x.title);
            list = list.filter(x => !low(x)).concat(list.filter(low));
            return list.slice(0, LIMIT);
        },

        // 検索の欄と候補の一覧
        //   opts.pick(item)    … 候補を押した時（作る画面はすぐ足す。解答者は仮に選ぶ）
        //   opts.desc / opts.dab … 説明文・カッコ書きを出すか
        //   opts.hold          … 押した候補を光らせたままにする（解答者の2段階の決定）
        mount: function (host, opts) {
            const o = opts || {};
            const box = document.createElement('div');
            box.className = 'ws-box';
            box.innerHTML = `<input type="search" class="ws-input" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="${o.placeholder || '答えを入力'}"><div class="ws-state" hidden></div><div class="ws-list" role="listbox"></div>`;
            host.appendChild(box);
            const inp = box.querySelector('.ws-input');
            const state = box.querySelector('.ws-state');
            const listEl = box.querySelector('.ws-list');
            let timer = 0, ctrl = null, seq = 0, items = [], sel = null;
            const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
            const say = (t) => { state.hidden = !t; state.textContent = t || ''; };
            const draw = () => {
                listEl.innerHTML = items.map((x, i) => {
                    const name = o.dab === false ? WS.bare(x.title) : x.title;
                    const on = sel && sel.id === x.id;
                    return `<button type="button" class="ws-item${on ? ' on' : ''}" role="option" aria-selected="${on}" data-i="${i}"><span class="ws-title">${esc(name)}</span>${o.desc && x.desc ? `<span class="ws-desc">${esc(x.desc)}</span>` : ''}</button>`;
                }).join('');
                listEl.querySelectorAll('.ws-item').forEach(b => {
                    b.onclick = () => {
                        const x = items[Number(b.dataset.i)];
                        if (!x) return;
                        if (o.hold) { sel = x; draw(); }
                        if (o.pick) o.pick(x);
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
            inp.addEventListener('input', () => {
                // 文字を変えたら仮の選択は外す
                if (sel) { sel = null; if (o.pick && o.hold) o.pick(null); }
                clearTimeout(timer);
                timer = setTimeout(run, 350);
            });
            inp.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); clearTimeout(timer); run(); } });
            return {
                el: box,
                input: inp,
                selected: () => sel,
                clear: () => { inp.value = ''; items = []; sel = null; draw(); say(''); },
                disable: (on) => { inp.disabled = !!on; listEl.querySelectorAll('button').forEach(b => { b.disabled = !!on; }); },
                destroy: () => { clearTimeout(timer); if (ctrl) ctrl.abort(); box.remove(); },
            };
        },
    };

    window.App = window.App || {};
    window.App.WikiSearch = WS;
})();
