/* =========================================================
 * search_pad.js — Wiki検索の欄に打つ、自作の文字の盤（スマホ・タブレット）
 *
 *   端末のキーボードの代わりに、ひらがな・ABC・数字だけの盤を欄の下に置く。
 *   画面が下からせり出さず、候補の一覧も隠れない。
 *   押すたびに欄の文字を書きかえ、input を送る（wiki_search.js の検索がそのまま動く）。
 *   ひらがなで打った言葉は、検索の時にカタカナの形でも探す（wiki_search.js の search）。
 * =======================================================*/
window.App = window.App || {};

App.SearchPad = (function () {
    // 五十音の表（列ごと。空白はすき間）
    const KANA = ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'や ゆ よ', 'らりるれろ', 'わをんー '];
    const ABC = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
    const NUM = ['12345', '67890'];
    // ゛゜ を押すたびに回る形
    const DAKU = {};
    ['かが', 'きぎ', 'くぐ', 'けげ', 'こご', 'さざ', 'しじ', 'すず', 'せぜ', 'そぞ', 'ただ', 'ちぢ', 'つづ', 'てで', 'とど',
        'はばぱ', 'ひびぴ', 'ふぶぷ', 'へべぺ', 'ほぼぽ', 'うゔ'].forEach(s => {
        const a = [...s];
        a.forEach((ch, i) => { DAKU[ch] = a[(i + 1) % a.length]; });
    });
    // 小 を押すと小さい字と行き来する
    const SMALL = {};
    ['あぁ', 'いぃ', 'うぅ', 'えぇ', 'おぉ', 'つっ', 'やゃ', 'ゆゅ', 'よょ', 'わゎ'].forEach(s => { SMALL[s[0]] = s[1]; SMALL[s[1]] = s[0]; });

    const touch = () => { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } };

    const keysHtml = (mode) => {
        const k = (ch) => ch === ' ' ? '<span class="sp-k sp-gap"></span>' : `<button type="button" class="sp-k" data-k="${ch}">${ch}</button>`;
        if (mode === 'kana') {
            let h = '';
            for (let r = 0; r < 5; r++) h += `<div class="sp-row">${KANA.map(col => k(col[r] || ' ')).join('')}</div>`;
            return h;
        }
        const rows = mode === 'abc' ? ABC : NUM;
        return rows.map(row => `<div class="sp-row">${[...row].map(k).join('')}</div>`).join('');
    };
    const subHtml = (mode) => mode === 'kana'
        ? '<button type="button" class="sp-k sp-sub" data-op="daku">濁点</button><button type="button" class="sp-k sp-sub" data-op="small">小</button>'
        : mode === 'abc' ? '<button type="button" class="sp-k sp-sub" data-k=" ">空白</button>' : '';

    return {
        touch: touch,

        // inp … 打つ欄（読むだけにして、端末のキーボードは出さない）, host … 盤を入れる所
        attach: function (inp, host) {
            let mode = 'kana';
            inp.readOnly = true;
            inp.setAttribute('inputmode', 'none');
            const pad = document.createElement('div');
            pad.className = 'sp-pad';
            pad.setAttribute('data-noswipe', '');
            const draw = () => {
                pad.innerHTML = `
                    <div class="sp-bar">
                        <div class="sp-tabs">${[['kana', 'かな'], ['abc', 'ABC'], ['num', '123']].map(([m, t]) => `<button type="button" class="sp-tab${m === mode ? ' on' : ''}" data-mode="${m}">${t}</button>`).join('')}</div>
                        <div class="sp-subs">${subHtml(mode)}</div>
                        <button type="button" class="sp-k sp-sub sp-del" data-op="del">消す</button>
                    </div>
                    <div class="sp-keys sp-${mode}">${keysHtml(mode)}</div>`;
            };
            const set = (v) => {
                if (v === inp.value) return;
                inp.value = v;
                inp.dispatchEvent(new Event('input', { bubbles: true }));
            };
            const lastSwap = (map) => {
                const a = [...inp.value];
                const ch = a[a.length - 1];
                if (!ch || !map[ch]) return;
                a[a.length - 1] = map[ch];
                set(a.join(''));
            };
            // 押した時に欄のフォーカスや画面の動きを起こさない
            pad.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
            pad.addEventListener('click', (e) => {
                const b = e.target.closest('button');
                if (!b || inp.disabled) return;
                if (b.dataset.mode) { mode = b.dataset.mode; draw(); return; }
                const op = b.dataset.op;
                if (op === 'del') set([...inp.value].slice(0, -1).join(''));
                else if (op === 'daku') lastSwap(DAKU);
                else if (op === 'small') lastSwap(SMALL);
                else if (b.dataset.k !== undefined && [...inp.value].length < 30) set(inp.value + b.dataset.k);
            });
            draw();
            host.appendChild(pad);
            return {
                el: pad,
                disable: (on) => { pad.classList.toggle('off', !!on); },
                destroy: () => pad.remove(),
            };
        },
    };
})();
