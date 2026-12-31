// 見張り: 解答者の端末が書く欄が、データベースの決まり（database.rules.json）で本人に書ける欄か（2027-01-01 — 手書きの答え・賭けた点が決まりに無く、届いていなかった）
//   新しく欄を送る時は、決まりにある欄を使う（形が自由なのは pbPick・ngPick・bet・hbLog）。司会だけが書く欄は、司会の画面で書く
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const rule = JSON.parse(fs.readFileSync(`${ROOT}/database.rules.json`, 'utf8')).rules.rooms.$roomId.players.$pid;
const ok = (k) => !!(rule[k] && rule[k]['.write']);
const found = {};
const add = (f, k) => { (found[k] = found[k] || new Set()).add(f); };
const keys = (s) => [...s.matchAll(/(?:^|[{,])\s*(\w+)\s*:/g)].map(m => m[1]);
fs.readdirSync(ROOT).filter(f => /\.js$/.test(f)).forEach(f => {
  const s = fs.readFileSync(`${ROOT}/${f}`, 'utf8');
  // 自分の行の1つの欄・何個かの欄
  for (const m of s.matchAll(/players\/\$\{(?:myPlayerId|me)\}\/(\w+)`\)\.(?:set|update)/g)) add(f, m[1]);
  for (const m of s.matchAll(/players\/\$\{myPlayerId\}`\)\.update\(\{([\s\S]*?)\}\)/g)) keys(`{${m[1]}`).forEach(k => add(f, k));
  // 予想（競馬・ルーレット・ヒット＆ブロー）の解答者の画面は upd にまとめて送る
  if (/^(rank_pick|roulette)\.js$/.test(f)) {
    for (const m of s.matchAll(/const upd = \{([^}]*)\}/g)) keys(`{${m[1]}`).forEach(k => add(f, k));
    for (const m of s.matchAll(/\bupd\.(\w+) =/g)) add(f, m[1]);
  }
});
const bad = Object.keys(found).filter(k => !ok(k));
if (Object.keys(found).length < 8) { console.log('NG 書いている所を見つけられない', Object.keys(found).join(',')); process.exit(1); }
if (bad.length) { console.log('NG 決まりで書けない欄:', bad.map(k => `${k}（${[...found[k]].join('・')}）`).join(' / ')); process.exit(1); }
console.log('player writes ok', Object.keys(found).sort().join(','));
