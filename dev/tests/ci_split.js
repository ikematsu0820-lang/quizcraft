// 試験の部品: 全部の試験（ci.sh の run の行）を、何台かに分ける。  node dev/tests/ci_split.js 2/4 → 4台の2台目で流す番号
//   どの試験も必ずどこか1台に入る。分け方を書いておく所は無い — run の行を足せば、ここで自動で振り分けられる。
const { execFileSync } = require('child_process');
const path = require('path');

// ci.sh に並んでいる試験を、上から順に [{ id: '0001', name: 'style_guard' }, …]
function list() {
  const out = execFileSync('bash', [path.join(__dirname, 'ci.sh')], { env: { ...process.env, CI_LIST: '1' }, encoding: 'utf8' });
  return out.trim().split('\n').map(l => ({ id: l.slice(0, 4), name: l.slice(5) }));
}
function split(tests, parts) {
  const out = Array.from({ length: parts }, () => []);
  tests.forEach((t, i) => out[i % parts].push(t));
  return out;
}
module.exports = { list, split };

if (require.main === module) {
  const [part, parts] = (process.argv[2] || '1/1').split('/').map(Number);
  if (!(part >= 1 && part <= parts)) { console.error('CI_PART は 2/4 の形で'); process.exit(1); }
  console.log(split(list(), parts)[part - 1].map(t => t.id).join(' '));
}
