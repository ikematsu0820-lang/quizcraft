// 試験の部品: 全部の試験（ci.sh の run の行）を、何台かに分ける。  node dev/tests/ci_split.js 2/4 → 4台の2台目で流す番号
//   分け方は、前に測った1本ずつの秒（ci_times.txt）で時間をそろえる。秒が古い・無いだけなら、そろい方が少し悪くなるだけで、流れない試験は出ない
//   秒を測り直す時: GitHub の「test」の記録を  node dev/tests/ci_split.js times < 記録.txt  に渡す（ci_times.txt を書き直す）
//   どの試験も必ずどこか1台に入る。分け方を書いておく所は無い — run の行を足せば、ここで自動で振り分けられる。
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// ci.sh に並んでいる試験を、上から順に [{ id: '0001', name: 'style_guard' }, …]
function list() {
  const out = execFileSync('bash', [path.join(__dirname, 'ci.sh')], { env: { ...process.env, CI_LIST: '1' }, encoding: 'utf8' });
  return out.trim().split('\n').map(l => ({ id: l.slice(0, 4), name: l.slice(5) }));
}
// 前に測った秒（ci_times.txt）。同じ名前の試験（CASE 違いなど）は上から何番目かで分ける
const TIMES = path.join(__dirname, 'ci_times.txt');
function seconds(tests) {
  const known = {}; fs.readFileSync(TIMES, 'utf8').split('\n').forEach(l => { const m = l.match(/^(\d+) (\S+)/); if (m) known[m[2]] = +m[1]; });
  const nth = {}, keys = tests.map(t => { nth[t.name] = (nth[t.name] || 0) + 1; return `${t.name}#${nth[t.name]}`; });
  const all = Object.values(known).sort((a, b) => a - b), mid = all[all.length >> 1] || 20; // まだ測っていない試験は、まん中の長さと見なす
  return { keys, sec: keys.map(k => known[k] ?? mid) };
}
// 長い試験から順に、いちばん空いている台へ入れる（どの台もだいたい同じ時間で終わる）
function split(tests, parts) {
  const { sec } = seconds(tests), out = Array.from({ length: parts }, () => []), sum = Array(parts).fill(0);
  tests.map((t, i) => i).sort((a, b) => sec[b] - sec[a] || a - b).forEach(i => { const k = sum.indexOf(Math.min(...sum)); out[k].push(tests[i]); sum[k] += sec[i]; });
  return out.map(x => x.sort((a, b) => a.id < b.id ? -1 : 1));
}
module.exports = { list, split };

if (require.main === module && process.argv[2] === 'times') {
  const tests = list(), got = {};
  for (const m of fs.readFileSync(0, 'utf8').matchAll(/@@ (\d{4}) (\d+)/g)) got[m[1]] = +m[2];
  const miss = tests.filter(t => !(t.id in got));
  if (miss.length) { console.error(`記録に無い試験: ${miss.map(t => t.name).join('・')}（同じ版の記録を渡す）`); process.exit(1); }
  const { keys } = seconds(tests);
  fs.writeFileSync(TIMES, '# 1本ずつの秒（ci_split.js が書く。手で直さない）\n' + tests.map((t, i) => `${got[t.id]} ${keys[i]}\n`).join(''));
} else if (require.main === module) {
  const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
  if (!(part >= 1 && part <= parts)) { console.error('CI_PART は 2/4 の形で'); process.exit(1); }
  console.log(split(list(), parts)[part - 1].map(t => t.id).join(' '));
}
