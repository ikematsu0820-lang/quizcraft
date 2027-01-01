// 確認用の環境では、作成画面の「初めての人はルール設定を飛ばす」を済んだことにしておく（試験はルール設定から進めるため）
try { localStorage.setItem('qc_ps_seen', '1'); } catch (e) { /* noop */ }
// 参加者0人で始める時の確認も出さない（試験は参加者を後から入れるため）
window.__qcSkipZeroCheck = true;
// 参加の画面を飛ばして準備画面から（多くの試験は「第1問 開始」から進める。飛ばさない確認は ready_screen・lobby_fit）
window.__qcSkipJoin = true;
// 試験はルール設定の画面から進めるものがあるので、確認用の環境では出す
window.__qcShowRuleScreen = true;
// メモリ上の Firebase（画面確認用）— on/once('value')・update・set・remove・push・transaction
(function () {
  const TS = { '.sv': 'timestamp' };
  const root = { v: {} };
  // 本物と同じく undefined を拒む
  const findUndef = (v, p) => {
    if (v === undefined) return p;
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) { const r = findUndef(v[k], p + '/' + k); if (r) return r; } }
    return null;
  };
  const listeners = []; // {path, cb}
  const split = (p) => String(p || '').split('/').filter(Boolean);
  const getAt = (path) => split(path).reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), root.v);
  const clone = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const resolveTs = (v) => {
    if (v && typeof v === 'object') {
      if (v['.sv'] === 'timestamp') return Date.now();
      const o = Array.isArray(v) ? [] : {};
      Object.keys(v).forEach(k => { o[k] = resolveTs(v[k]); });
      return o;
    }
    return v;
  };
  const prune = (o) => {
    if (!o || typeof o !== 'object') return o;
    Object.keys(o).forEach(k => { if (o[k] === null || o[k] === undefined) delete o[k]; else if (typeof o[k] === 'object') { prune(o[k]); if (Object.keys(o[k]).length === 0) delete o[k]; } });
    return o;
  };
  const setAt = (path, val) => {
    const ks = split(path);
    if (!ks.length) { root.v = prune(resolveTs(val)) || {}; return; }
    let o = root.v;
    for (let i = 0; i < ks.length - 1; i++) { if (!o[ks[i]] || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    const last = ks[ks.length - 1];
    if (val === null || val === undefined) delete o[last];
    else o[last] = (val && typeof val === 'object') ? prune(resolveTs(clone(val))) : val;
  };
  // 公開の場所（public_sets・public_sets_meta）の決まりのまね: window.__fakePub
  //   'none' = 決まりが貼られていない（読むのも書くのも断る）/ 'ro' = 読めるが書けない / 'on' = 決まりどおり（無い物を消す書き込みは断る）/ 無ければ何でも通る
  //   断ったら本物と同じ形の失敗を返し、場所を __fakeDenied に残す。まとめた書き込みは、1つでも断られたら全部やめる（本物と同じ）
  const refuse = (writes, reads) => {
    const mode = window.__fakePub;
    const pub = (p) => /^public_sets(_meta)?(\/|$)/.test(split(p).join('/'));
    // 決まりどおり: もうあるセットか、この書き込みで持ち主（owner）も一緒に書くセットだけ
    const owned = (p) => { const id = split(p).slice(0, 2).join('/'); return getAt(id) !== undefined || (writes || []).some(([x, v]) => { const k = split(x).join('/'); return (k === id && v && v.owner) || (k === `${id}/owner` && v); }); };
    const bad = !mode ? null : (reads || []).find(p => pub(p) && mode === 'none')
      || (writes || []).map(([p]) => (pub(p) && (mode !== 'on' || !owned(p)) ? p : null)).find(Boolean);
    if (!bad) return null;
    (window.__fakeDenied = window.__fakeDenied || []).push(bad);
    return Promise.reject(Object.assign(new Error(`permission_denied at /${bad}: Client doesn't have permission to access the desired data.`), { code: 'PERMISSION_DENIED' }));
  };
  const snap = (path, val) => ({
    key: split(path).pop() || null,
    val: () => clone(val),
    exists: () => val !== undefined && val !== null,
    numChildren: () => (val && typeof val === 'object' ? Object.keys(val).length : 0),
    child: (k) => snap(path + '/' + k, val && typeof val === 'object' ? val[k] : undefined),
    forEach: (cb) => { if (val && typeof val === 'object') Object.keys(val).some(k => cb(snap(path + '/' + k, val[k])) === true); },
    ref: ref(path),
  });
  let pending = null;
  const notify = () => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      listeners.slice().forEach(l => { const v = getAt(l.path); const s = JSON.stringify(v ?? null); if (s !== l.last) { l.last = s; try { l.cb(snap(l.path, v)); } catch (e) { console.error(e); } } });
    }, 0);
  };
  let pushN = 0;
  function ref(path) {
    path = split(path).join('/');
    const r = {
      key: split(path).pop() || null,
      path,
      child: (p) => ref(path + '/' + p),
      on: (ev, cb) => { const l = { path, cb, last: undefined }; listeners.push(l); setTimeout(() => { const v = getAt(path); l.last = JSON.stringify(v ?? null); cb(snap(path, v)); }, 0); return cb; },
      off: (ev, cb) => { for (let i = listeners.length - 1; i >= 0; i--) if (listeners[i].path === path && (!cb || listeners[i].cb === cb)) listeners.splice(i, 1); },
      once: (ev, cb) => { const no = refuse(null, [path]); if (no) return no; const s = snap(path, getAt(path)); return new Promise(res => setTimeout(() => { if (cb) cb(s); res(s); }, 0)); },
      set: (v) => { const bad = findUndef(v, path); if (bad) return Promise.reject(new Error('set failed: value argument contains undefined in property ' + bad)); const no = refuse([[path, v]]); if (no) return no; setAt(path, v); notify(); return Promise.resolve(); },
      update: (obj) => { if (window.__fakeDbLog) window.__fakeDbLog.push({ path, keys: Object.keys(obj || {}), size: JSON.stringify(obj || {}).length }); const bad = Object.keys(obj || {}).map(k => obj[k] === undefined ? null : findUndef(obj[k], path + '/' + k)).find(Boolean); if (bad) return Promise.reject(new Error('update failed: undefined in ' + bad)); const no = refuse(Object.keys(obj || {}).map(k => [`${path}/${k}`, obj[k]])); if (no) return no; Object.keys(obj || {}).forEach(k => setAt(path + '/' + k, obj[k])); notify(); return Promise.resolve(); },
      remove: () => { const no = refuse([[path, null]]); if (no) return no; setAt(path, null); notify(); return Promise.resolve(); },
      push: (v) => { const k = 'k' + Date.now().toString(36) + (pushN++); const cr = ref(path + '/' + k); if (v !== undefined) cr.set(v); const p = Promise.resolve(cr); cr.then = p.then.bind(p); return cr; },
      transaction: (fn) => { const nv = fn(clone(getAt(path))); if (nv !== undefined) { setAt(path, nv); notify(); } return Promise.resolve({ committed: true, snapshot: snap(path, getAt(path)) }); },
      onDisconnect: () => ({ remove: () => Promise.resolve(), update: () => Promise.resolve(), set: () => Promise.resolve(), cancel: () => Promise.resolve() }),
      orderByChild: () => r, limitToLast: () => r, limitToFirst: () => r, equalTo: () => r,
    };
    return r;
  }
  const db = { ref, _root: root, _get: getAt };
  window.firebase = { apps: [1], initializeApp: () => {}, database: Object.assign(() => db, { ServerValue: { TIMESTAMP: TS } }) };
  window.__fakeDb = db;
})();
