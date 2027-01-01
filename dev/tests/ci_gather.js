// 試験の部品: 分けて流した台の結果（ci.sh の CI_REPORT）を1つに集めて、合格か不合格かを決める。  node dev/tests/ci_gather.js 台1の結果 台2の結果 …
//   不合格にするもの: 落ちた試験／どの台でも流れなかった試験（台が途中で止まった時も）／2回流れた試験／ci.sh に入れ忘れた試験のファイル
const fs = require('fs');
const path = require('path');
const { list } = require('./ci_split.js');

const got = {}; let bad = 0;
const ng = m => { bad++; console.log('NG  ' + m); };
const tests = list();
const files = process.argv.slice(2);
files.forEach((f, k) => {
  const parts = (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '').split(/^@@ /m).slice(1);
  let sec = 0;
  parts.forEach(p => {
    const [, id, s, body] = p.match(/^(\d{4}) (\d*)\n([\s\S]*)$/);
    (got[id] = got[id] || []).push({ sec: +s, body: body.trimEnd().replace(/^\| ?/gm, '') });
    sec += +s;
  });
  console.log(`${k + 1}台目: ${parts.length}本（1本ずつ足すと${Math.round(sec / 60)}分）`);
});
let ok = 0; const fell = [];
tests.forEach(t => {
  const r = got[t.id] || [];
  if (!r.length) { fell.push(t.name); return ng(`${t.name}（${t.id}: どの台でも流れていない）`); }
  if (r.length > 1) { fell.push(t.name); return ng(`${t.name}（${t.id}: ${r.length}回流れた）`); }
  console.log(r[0].body);
  if (/^OK  /.test(r[0].body) && !/^NG/m.test(r[0].body)) ok++; else { bad++; fell.push(t.name); }
});
// 試験のファイルを足して ci.sh に書き忘れると、ずっと流れない。流さない物は1行目に「確認用」「手元用」「試験の部品」と書く
const names = new Set(tests.map(t => t.name));
fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && !names.has(f.slice(0, -3))).forEach(f => {
  const head = fs.readFileSync(path.join(__dirname, f), 'utf8').split('\n')[0];
  if (!/^\/\/ (確認用|手元用|試験の部品|試験の共通)/.test(head)) { fell.push(f); ng(`${f}（ci.sh に入っていない）`); }
});
const slow = tests.filter(t => got[t.id]).map(t => ({ ...t, sec: got[t.id][0].sec })).sort((a, b) => b.sec - a.sec);
console.log('\n長い順: ' + slow.slice(0, 10).map(t => `${t.name} ${t.sec}秒`).join('・'));
if (process.env.CI_TIMES) fs.writeFileSync(process.env.CI_TIMES, slow.map(t => `${t.sec} ${t.id} ${t.name}`).join('\n') + '\n');
const sum = `全部で${tests.length}本: 合格${ok}・不合格${bad}` + (fell.length ? `（${fell.join('・')}）` : '');
console.log('\n' + sum);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, sum + '\n');
process.exit(bad ? 1 : 0);
