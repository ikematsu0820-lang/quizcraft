/* =========================================================
 * set_save_diff.js — セットの保存で「変わったところだけ」を送る
 *
 * 前は保存のたびにセットを丸ごと（写真も全部）送り直していた。写真の多いセット（600KB ほど）は
 * 送るのが遅い回線だと数分かかり、「保存しています…」のまま終わらないように見えた（2026-12-26）。
 * 保存先の今の中身と比べて、変わった問題・変わった項目だけを update() のパスにして送る。
 * 送ったあとの中身は、丸ごと送った時と同じになる（比べる相手は保存先の今の中身なので）。
 * =======================================================*/
(function (root) {
    // 保存先は null・undefined・空の配列・空のオブジェクトを持たない — 比べる前にそろえる
    function canon(v) {
        if (v === undefined || v === null) return undefined;
        if (Array.isArray(v)) {
            const a = v.map(canon);
            // 末尾の空は保存先に残らない
            while (a.length && a[a.length - 1] === undefined) a.pop();
            return a.length ? a : undefined;
        }
        if (typeof v === 'object') {
            const o = {};
            Object.keys(v).sort().forEach(k => { const c = canon(v[k]); if (c !== undefined) o[k] = c; });
            return Object.keys(o).length ? o : undefined;
        }
        return v;
    }
    function same(a, b) { return JSON.stringify(canon(a)) === JSON.stringify(canon(b)); }
    // 配列でも番号のオブジェクトでも、番号 → 中身 の形で扱う
    function entries(v) {
        if (v === undefined || v === null) return {};
        if (Array.isArray(v)) { const o = {}; v.forEach((x, i) => { o[String(i)] = x; }); return o; }
        if (typeof v === 'object') return v;
        return {};
    }
    function out(v) { const c = canon(v); return c === undefined ? null : v; }

    // 1つの項目（問題1つなど）の中の差 — 中の項目ごとに分けて、写真の項目は変わっていなければ送らない
    function diffObject(prefix, oldV, newV, updates) {
        const oldIsObj = oldV && typeof oldV === 'object' && !Array.isArray(oldV);
        const newIsObj = newV && typeof newV === 'object' && !Array.isArray(newV);
        if (!oldIsObj || !newIsObj) {
            if (!same(oldV, newV)) updates[prefix] = out(newV);
            return;
        }
        const keys = new Set([...Object.keys(oldV), ...Object.keys(newV)]);
        keys.forEach(k => { if (!same(oldV[k], newV[k])) updates[prefix + '/' + k] = out(newV[k]); });
    }

    // 番号つきの一覧（問題・画像）の差
    function diffList(prefix, oldV, newV, updates, deep) {
        const o = entries(oldV), n = entries(newV);
        const keys = new Set([...Object.keys(o), ...Object.keys(n)]);
        keys.forEach(k => {
            const p = prefix + '/' + k;
            if (!(k in n) || canon(n[k]) === undefined) { if (canon(o[k]) !== undefined) updates[p] = null; return; }
            if (canon(o[k]) === undefined) { updates[p] = n[k]; return; }
            if (deep) diffObject(p, o[k], n[k], updates);
            else if (!same(o[k], n[k])) updates[p] = n[k];
        });
    }

    // current … 保存先の今の中身（無ければ null） / next … これから保存する中身（save() の data）
    // 戻り値 … update() に渡すパスの集まり。中身が同じでも、always の項目（updatedAt など）は入る
    function build(current, next, opts) {
        const always = (opts && opts.always) || ['updatedAt'];
        const lists = (opts && opts.lists) || { questions: true, images: false };
        const updates = {};
        Object.keys(next).forEach(k => {
            if (always.includes(k)) { updates[k] = next[k]; return; }
            const cur = current ? current[k] : undefined;
            if (k in lists) {
                // 一覧が空になる、または前が無い時はまとめて置く（パスに分けると空の親が残らないので同じだが、短くする）
                if (canon(next[k]) === undefined) { if (canon(cur) !== undefined) updates[k] = null; return; }
                if (canon(cur) === undefined) { updates[k] = next[k]; return; }
                diffList(k, cur, next[k], updates, lists[k]);
                return;
            }
            if (!same(cur, next[k])) updates[k] = out(next[k]);
        });
        return updates;
    }

    // 送る量のめやす（文字数）
    function size(updates) { try { return JSON.stringify(updates).length; } catch (e) { return 0; } }

    const api = { build, canon, same, size };
    if (root) { root.App = root.App || {}; root.App.SetSaveDiff = api; }
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : null);
