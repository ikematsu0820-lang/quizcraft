// 保存で変わったところだけ送る（set_save_diff.js）— 送ったあとの中身が、丸ごと送った時と同じになるか
//   ブラウザなしで動く。保存先の動き（空の物を持たない・パスで書く）をまねて確かめる
const D = require('../../set_save_diff.js');
const clone = (v) => JSON.parse(JSON.stringify(v));
// 保存先の update() をまねる: パスに書き、空の物は消える
function apply(rootV, updates) {
  const r = clone(rootV);
  Object.keys(updates).forEach(p => {
    const ks = p.split('/'); let o = r;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    const last = ks[ks.length - 1];
    if (updates[p] === null) delete o[last]; else o[last] = clone(updates[p]);
  });
  return r;
}
// 番号のオブジェクトは配列として比べる（保存先が配列で返すので）
const norm = (v) => { const c = D.canon(v); const f = (x) => { if (Array.isArray(x)) return x.map(f); if (x && typeof x === 'object') { const ks = Object.keys(x); if (ks.length && ks.every(k => /^\d+$/.test(k))) { const a = []; ks.forEach(k => { a[+k] = f(x[k]); }); return f(a); } const o = {}; ks.sort().forEach(k => { o[k] = f(x[k]); }); return o; } return x; }; return JSON.stringify(f(c)); };
let fail = 0;
const ok = (name, cond, extra) => { console.log((cond ? 'ok  ' : 'NG  ') + name + (extra ? ' ' + extra : '')); if (!cond) fail++; };
const photo = (n) => 'data:image/jpeg;base64,' + 'x'.repeat(n);
const q = (i, img) => ({ type: 'choice', q: '問題' + i, c: ['A' + i, 'B' + i], correct: [0], cImg: img ? [photo(50000), photo(50000)] : undefined, design: { layout: 'standard' } });
const base = { title: 'セット', folder: 'f1', createdAt: 1, questions: [0, 1, 2, 3, 4, 5, 6].map(i => q(i, true)), images: [photo(30000)], config: { mode: 'normal', timeLimit: 5 }, formType: 'choice', design: { theme: 'x' }, updatedAt: 1 };
const server = D.canon(base);
// 1. 文字の問題を9問足す — 写真は送らない
{
  const next = clone(base); delete next.folder; delete next.createdAt;
  for (let i = 7; i < 16; i++) next.questions.push(q(i, false));
  next.updatedAt = { '.sv': 'timestamp' };
  const u = D.build(server, next);
  const after = apply(server, u); next.updatedAt = after.updatedAt; after.folder; 
  const want = Object.assign(clone(base), next, { folder: 'f1', createdAt: 1 });
  ok('9問足す: 中身が同じ', norm(after) === norm(want));
  ok('9問足す: 送る量が小さい', D.size(u) < 20000, 'sent=' + D.size(u) + ' full=' + JSON.stringify(next).length);
}
// 2. 写真の問題の文字だけ直す — 写真は送らない
{
  const next = clone(base); next.questions[3].q = '直した'; next.updatedAt = 2;
  const u = D.build(server, next);
  ok('文字だけ直す: 中身が同じ', norm(apply(server, u)) === norm(Object.assign(clone(base), next)));
  ok('文字だけ直す: 送る量が小さい', D.size(u) < 1000, 'sent=' + D.size(u));
}
// 3. 問題を消す・並べ替える・写真を外す・画像をなくす・設定を変える
{
  const next = clone(base);
  next.questions.splice(1, 2); next.questions.reverse(); delete next.questions[0].cImg; next.images = null; next.config.timeLimit = 10; next.formType = null; next.updatedAt = 3;
  const u = D.build(server, next);
  const after = apply(server, u);
  const want = Object.assign(clone(base), next); delete want.images; delete want.formType;
  ok('消す・並べ替え・外す: 中身が同じ', norm(after) === norm(want));
  ok('消す: 余った番号を消す', !after.questions['5'] && !after.questions['6'] && Object.keys(after.questions).length === 5);
}
// 4. 全部消す（問題0）
{
  const next = clone(base); next.questions = []; next.updatedAt = 4;
  const after = apply(server, D.build(server, next));
  ok('問題0: 問題が残らない', after.questions === undefined);
}
// 5. 変わっていない — updatedAt だけ
{
  const next = clone(base); next.updatedAt = 5; delete next.folder;
  const u = D.build(server, next);
  ok('変わっていない: updatedAt だけ', JSON.stringify(Object.keys(u)) === '["updatedAt"]', JSON.stringify(Object.keys(u)));
}
// 6. 保存先が番号のオブジェクトで返す（途中が抜けた配列）
{
  const srv = clone(server); srv.questions = { '0': srv.questions[0], '2': srv.questions[2] };
  const next = clone(base); next.questions = [q(0, true), q(1, false)]; next.updatedAt = 6;
  const after = apply(srv, D.build(srv, next));
  ok('番号のオブジェクト: 中身が同じ', norm(after.questions) === norm(next.questions));
}
console.log(fail ? 'FAILED ' + fail : 'diff all ok');
process.exit(fail ? 1 : 0);
