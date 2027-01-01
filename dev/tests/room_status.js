// 部屋の状態の書き込みが1回にまとまるか（room_status.js）— 画面は開かない
//   ①まとめ方（重なった場所・読む順番・失敗） ②時計を始める関数が、全部まとめる一覧に入っているか（足し忘れると、番や問題の替わり目で時計が消える）
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const bad = [];
const eq = (name, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${name}: ${JSON.stringify(a)}（正しくは ${JSON.stringify(b)}）`); };

const log = [];
const ref = (p) => ({
  key: p.split('/').pop(), path: p,
  child: (k) => ref(`${p}/${k}`),
  update: (v) => { if (Object.values(v).includes(undefined)) throw new Error('undefined'); log.push(['update', p, v]); return Promise.resolve(); },
  set: (v) => { log.push(['set', p, v]); return Promise.resolve(); },
  remove: () => { log.push(['remove', p]); return Promise.resolve(); },
  once: (ev, cb) => { log.push(['once', p]); if (cb) cb('snap'); return Promise.resolve('snap'); },
  transaction: () => { log.push(['transaction', p]); return Promise.resolve(); },
});
const real = { ref };
const box = { db: real, Promise, Proxy, Map, JSON, Object };
box.window = box;
vm.createContext(box);
vm.runInContext(read('room_status.js'), box);
const R = box.App.RoomStatus, db = (p) => box.window.db.ref(p), S = 'rooms/A/status';
const run = (name, fn, want) => { log.length = 0; try { R.together(fn); } catch (e) { log.push(['throw', e.message]); } eq(name, log, want); if (box.window.db !== real) bad.push(`${name}: window.db が戻っていない`); };

run('1回にまとまる', () => { db(S).update({ timer: null }); db(`${S}/answerTimer`).remove(); db(S).update({ step: 'question', qIndex: 1 }); db(S).update({ timer: { a: 1 } }); },
  [['update', S, { timer: { a: 1 }, answerTimer: null, step: 'question', qIndex: 1 }]]);
run('中で重ねても1回', () => { db(S).update({ a: 1 }); R.together(() => db(S).update({ b: 2 })); db(S).update({ c: 3 }); }, [['update', S, { a: 1, b: 2, c: 3 }]]);
run('上の場所の中へ', () => { db(S).update({ takenBy: null }); db(`${S}/takenBy/3`).set('赤井'); db(S).child('takenBy/4').set('青木'); }, [['update', S, { takenBy: { 3: '赤井', 4: '青木' } }]]);
run('下の場所は上書き', () => { db(`${S}/takenBy/3`).set('赤井'); db(S).update({ takenBy: null }); }, [['update', S, { takenBy: null }]]);
run('ほかの場所はすぐ', () => { db(S).update({ a: 1 }); db('rooms/A/players/x').update({ s: 1 }); }, [['update', 'rooms/A/players/x', { s: 1 }], ['update', S, { a: 1 }]]);
run('控えた場所は、書いた後に読む', () => { db(S).update({ answerOpenAt: 5 }); db(`${S}/answerOpenAt`).once('value', () => log.push(['読んだ'])); }, [['update', S, { answerOpenAt: 5 }], ['once', `${S}/answerOpenAt`], ['読んだ']]);
run('ほかの場所は、その場で読む（前の問題の時刻など）', () => { db(S).update({ step: 'closed' }); db(`${S}/answerOpenAt`).once('value'); }, [['once', `${S}/answerOpenAt`], ['update', S, { step: 'closed' }]]);
run('受け取りの中もまとまる', () => { db('rooms/A/players').once('value', () => { db(S).update({ a: 1 }); db(S).update({ b: 2 }); }); }, [['once', 'rooms/A/players'], ['update', S, { a: 1, b: 2 }]]);
run('途中で1回届ける', () => { db(S).update({ step: 'closed' }); R.flush(); db(S).update({ timer: null }); }, [['update', S, { step: 'closed' }], ['update', S, { timer: null }]]);
run('途中で止まっても、そこまでは書く', () => { db(S).update({ a: 1 }); throw new Error('x'); }, [['update', S, { a: 1 }], ['throw', 'x']]);
run('値の無い書き込みは、ほかを巻き込まない', () => { db(S).update({ a: 1 }); try { db(S).update({ b: undefined }); } catch (e) { log.push(['断る']); } }, [['断る'], ['update', S, { a: 1 }]]);
run('別の部屋は別に', () => { db(S).update({ a: 1 }); db('rooms/B/status').update({ b: 1 }); }, [['update', S, { a: 1 }], ['update', 'rooms/B/status', { b: 1 }]]);

// ② 時計を始める関数（_armRead は読み終わりの待ちだけ。中の startTimeLimit がまとめる）
['host_studio.js', 'panel_board.js'].forEach(f => {
  const src = read(f), list = (/RoomStatus\.bundle\([^,]+, \[([\s\S]*?)\]/.exec(src) || [])[1] || '';
  const names = [...list.matchAll(/'([^']+)'/g)].map(m => m[1]);
  if (!names.length) bad.push(`${f}: まとめる一覧が無い`);
  let now = '';
  src.split('\n').forEach((l, i) => {
    const m = /^( {4}| {8})([A-Za-z_]\w*): (?:async )?function/.exec(l);
    if (m) { now = m[2]; }
    if (/^\s*\/\//.test(l) || !/this\.start(AnswerTimer|TimeLimit)\(/.test(l)) return;
    if (now !== '_armRead' && !names.includes(now)) bad.push(`${f}:${i + 1} ${now} が時計を始めるのに、RoomStatus.bundle の一覧に無い`);
  });
});
bad.forEach(x => console.log(`NG ${x}`));
if (bad.length) process.exit(1);
console.log('room status ok');
