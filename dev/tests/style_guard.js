// 見張り: 見た目の上塗りが前より増えていないか（DESIGN.md「7. 判断の基準」の7・「9. 文字と部品」）
//   数えるもの
//     important   … CSS と JS の中の「!important」の数（強い押さえ方。増やすと後から直せなくなる）
//     sizeOff     … 作る側の CSS で、決まり（--fs-*）以外の値を直に書いた文字の大きさの数
//     heavy       … 作る側の CSS で、太さ 600 以上・bold の数（決まりは 400 と 500 だけ）
//     universal   … 「範囲の中の全部」に !important で当てる書き方（* や :not(...) だけの指定）の数
//   前より増えたら失敗。減らした時は style_budget.json の数字も下げる（下げた数が新しい上限になる）。
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = fs.readdirSync(ROOT);
const css = files.filter(f => f.endsWith('.css'));
const js = files.filter(f => f.endsWith('.js') || f === 'index.html');
const HOST_CSS = ['style_host.css', 'rule_panel.css', 'style_app.css'];
const count = (s, re) => (s.match(re) || []).length;
const now = {
    important: css.concat(js).reduce((n, f) => n + count(read(f), /!important/g), 0),
    sizeOff: HOST_CSS.reduce((n, f) => n + count(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /font-size:\s*\d*\.?\d+(px|rem)\b/g), 0),
    heavy: HOST_CSS.reduce((n, f) => n + count(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /font-weight:\s*(bold|bolder|[6-9]00)\b/g), 0),
    universal: css.reduce((n, f) => n + count(read(f).replace(/\/\*[\s\S]*?\*\//g, ''), /(\s\*|\s:not\([^{]*\))\s*\{[^}]*!important/g), 0),
};
const budgetFile = path.join(__dirname, 'style_budget.json');
if (process.argv[2] === '--write') { fs.writeFileSync(budgetFile, JSON.stringify(now, null, 2) + '\n'); console.log('wrote', now); process.exit(0); }
const budget = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
let bad = false;
for (const k of Object.keys(now)) {
    const over = now[k] > budget[k];
    console.log(`${over ? 'ERR ' : ''}${k}: ${now[k]}（上限 ${budget[k]}）`);
    if (over) bad = true;
}
if (bad) process.exitCode = 1;
if (bad) console.log('ERR 見た目の上塗りが増えた。新しく足した !important・直書きの大きさ・太字を、決まりの変数（--fs-*・400/500）で元の行に書き直す');
else if (Object.keys(now).some(k => now[k] < budget[k])) console.log('減った。node dev/tests/style_guard.js --write で上限を下げる');
