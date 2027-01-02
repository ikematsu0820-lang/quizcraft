// 見張り: 画面の文言と部品が、持ち主と決めた形（DESIGN.md「4. 言葉の決まり」「5. 見た目の決まり」「7. 判断の基準」）から戻っていないか
//
//   大きく作り直す時に、つい「説明的な文」「線で囲んだボタン」「前の呼び名」に戻ってしまうので、数で止める。
//   言われなくても守れるように、Claude Code の Stop フック（.claude/settings.json）と GitHub の試験（ci.sh）で毎回動く。
//
//   0 でないと失敗（例外なし）
//     popup     … ブラウザ標準のポップアップ（alert / confirm / prompt）。App.Dialog を使う
//     emoji     … 絵文字（絵の文字）。icons.js の線の図を使う
//     oldWord   … 前の呼び名・やめた言葉（回答・見た目・SE・TOP10 など）。DESIGN.md の呼び名の表に合わせる
//     sheetOnly … 画面に重ねる物（position:fixed で画面いっぱい）が App.Sheet を通っていない。出方・閉じ方がばらばらに戻る（2026-12-31 持ち主）
//     cancelWord … 取り消すボタンの言葉を直に書いている（dialog.js の cancelWord から出す）
//     oneGold   … どちらを選ぶかを聞く窓で、同じ重さの答えの1つだけが金（2027-01-01 持ち主「1個だけ黄色いと誘導になる」）。金と並べてよいのは やめる・消す だけ
//     leftLine  … 左（片側）だけの色の線（border-left / border-right だけ・box-shadow: inset 3px 0 0 …）。塗りの濃淡か小さな丸で（POLICY 3）
//   前より増えると失敗（上限は ui_budget.json。減らしたら --write で下げる）
//     please    … 「〜してください」「お試しください」
//     can       … 「〜できます」「〜られます」で終わる説明
//     polite    … 「〜します。」「〜ます。」で終わる文（画面は名詞か短い1文で）
//     long      … 40文字以上の文（説明文。名前か並べ方で分かるようにする）
//     lineBtn   … 線で囲んだボタン・札・タブ（border: 1px solid …）。区切りは塗りの濃淡で付ける
//     dashed    … 破線・点線の枠
//     grad      … 解答者・モニター・司会のCSSのグラデーションの数（つやつやの「作り物っぽさ」— 2026-12-28 持ち主）
//     dupSel    … 解答者・司会・モニターのCSSで、同じ選び方を2回以上書いた数（上塗りで直さない — POLICY 6）
//   使い方: node dev/tests/ui_guard.js   （--write で今の数を上限にする。増やす方向の --write は禁止）
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = fs.readdirSync(ROOT);
const JS = files.filter(f => f.endsWith('.js') || f === 'index.html');
const CSS = files.filter(f => f.endsWith('.css'));
// 注記を外す（説明の注記は数えない）
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:\\'"`])\/\/.*$/gm, '$1');
const JA = /[぀-ヿ一-鿿]/;
// 画面に出る日本語の切れ端（文字列・テンプレート・HTML の地の文）
const pieces = [];
for (const f of JS) {
    strip(read(f)).split(/[`'"<>{}]|\$\{/).forEach(p => { p = p.trim(); if (JA.test(p)) pieces.push([f, p]); });
}
const hits = (re) => pieces.filter(([, p]) => re.test(p));
const OLD_WORDS = [
    [/回答/, '「解答」に統一'],
    [/見た目/, '「デザイン」'],
    [/(^|[^A-Za-z])SE([^A-Za-z]|$)/, '「ボタン音」「効果音」'],
    [/TOP\s?\d/, '「早い順◯人」'],
    [/解答方法|解答モード|回答方式/, '「解答形式」「解答権」'],
    [/プレイヤー/, '「解答者」'],
    [/タイムアップ/, '「時間切れ」'],
    [/(多答|連想|パネル)クイズ/, '「多答」「連想」「パネル」（2026-12-19 形式の名前は短く）'],
    [/ターン/, '「番」'],
    [/スコア|ポイント/, '「得点」「点」'],
    [/ペナルティ/, '「誤答者」の設定名で'],
    [/[1１一]対[1１一多]/, '「パネル埋め」「多答」（2027-01-02 パネルの形の名前。元は panel_board.js の FORMS）'],
    [/自由に作る/, '「形と色」（2027-01-01 デザインの側の名前。形式の「フリー」と紛れない）'],
    [/(^|[^A-Za-zァ-ヶー])(OK|NG)([^A-Za-z]|$)/, '「〇」「✕」「正解」「不正解」'],
];
const lists = {
    sheetOnly: [], oneGold: [], cancelWord: [], popup: [], emoji: [], oldWord: [],
    please: hits(/(ください|下さい)/),
    can: hits(/(できます|られます)[。）)]?$/),
    polite: hits(/(ます|ません)。/),
    long: hits(/^[^\n]{40,}$/).filter(([, p]) => /[。、]/.test(p)),
    lineBtn: [], dashed: [], leftLine: [], grad: [], dupSel: [],
};
for (const [re, fix] of OLD_WORDS) hits(re).forEach(([f, p]) => lists.oldWord.push([f, `${p}  → ${fix}`]));
for (const f of JS) {
    const s = strip(read(f));
    (s.match(/(^|[^.\w$])(alert|confirm|prompt)\s*\(/g) || []).forEach(m => lists.popup.push([f, m.trim()]));
    (s.match(/<button[^>]*style="[^"]*border:\s*\d+px\s+(solid|dashed|dotted)[^"]*"/g) || []).forEach(m => lists.lineBtn.push([f, m.slice(0, 80)]));
}
for (const f of CSS.concat(JS)) {
    const s = strip(read(f));
    (s.match(/[\u{1F300}-\u{1FAFF}\u{1F000}-\u{1F2FF}]/gu) || []).forEach(m => lists.emoji.push([f, m]));
}
for (const f of CSS) {
    const s = strip(read(f));
    const re = /([^{}]+)\{([^}]*)\}/g; let m;
    while ((m = re.exec(s))) {
        const sel = m[1].trim(), body = m[2];
        if (/button|btn|\bchip|-tab\b|\.tab|\.pill/.test(sel) && /border(-\w+)?\s*:\s*[^;]*\b\d+(\.\d+)?px\s+(solid|dashed|dotted)/.test(body)) lists.lineBtn.push([f, sel.slice(0, 80)]);
        if (/(dashed|dotted)/.test(body)) lists.dashed.push([f, sel.slice(0, 80)]);
    }
}

// 左（片側）だけの線 — 場所を問わず1つでもあれば失敗（2026-12-28 持ち主。12/22 の作り直しで並べる枠に戻ってしまった）
const sideOnly = (body) => {
    const side = body.match(/border-(left|right)\s*:\s*([^;]+)/);
    if (side && !/^\s*(none|0|0px)\b/.test(side[2]) && !/transparent/.test(side[2]) && /\d/.test(side[2]) && !/(^|;)\s*border\s*:\s*[^;]*[1-9]/.test(body) && !/border-(top|bottom)\s*:\s*[^;]*[1-9]/.test(body)) return `border-${side[1]}: ${side[2].trim()}`;
    const sh = body.match(/inset\s+(-?[\d.]+)(px|cqh|cqw|em|rem|vh|vw)\s+0(px)?\s+0(px)?(\s|,|;|$)/);
    if (sh && Number(sh[1]) !== 0) return `inset ${sh[1]}${sh[2]} 0 0`;
    return '';
};
const GRAD_CSS = ['style_player.css', 'style_viewer.css', 'panel_board.css', 'choice_skin.css', 'theme_tv.css', 'host_shell.css'];
const dupCount = {};
for (const f of CSS) {
    const s = strip(read(f));
    const re = /([^{}]+)\{([^}]*)\}/g; let m;
    while ((m = re.exec(s))) {
        const sel = m[1].trim(), body = m[2];
        const hit = sideOnly(body);
        if (hit) lists.leftLine.push([f, `${sel.slice(0, 60)} { ${hit} }`]);
        if (GRAD_CSS.includes(f)) {
            (body.match(/gradient\(/g) || []).forEach(() => lists.grad.push([f, sel.slice(0, 60)]));
        }
    }
    // 同じ選び方の重なり: 一番外の段（@media の中は数えない — スマホ・PCで書き分けるのは正しい）
    if (GRAD_CSS.includes(f)) {
        let depth = 0, buf = '';
        for (const ch of s) {
            if (ch === '{') {
                const sel = buf.trim(); buf = '';
                if (depth === 0 && sel && !sel.startsWith('@')) sel.split(/,(?![^(]*\))/).map(x => x.trim()).filter(Boolean).forEach(x => { const k = f + ' ' + x; dupCount[k] = (dupCount[k] || 0) + 1; });
                depth++;
            } else if (ch === '}') { depth = Math.max(0, depth - 1); buf = ''; } else if (ch === ';' && depth === 0) buf = ''; else buf += ch;
        }
    }
}
Object.entries(dupCount).filter(([, n]) => n >= 2).forEach(([k, n]) => lists.dupSel.push([k.split(' ')[0], `${k.slice(k.indexOf(' ') + 1)} ×${n}`]));
for (const f of JS) {
    const s = strip(read(f));
    (s.match(/border(Left|Right)\s*=\s*['"`]\s*[1-9][^'"`]*['"`]/g) || []).forEach(m => lists.leftLine.push([f, m]));
    (s.match(/border-(left|right)\s*:\s*[1-9][^;"'`]*/g) || []).filter(m => !/transparent/.test(m)).forEach(m => lists.leftLine.push([f, m]));
    (s.match(/inset\s+-?[1-9][\d.]*(px|cqh|cqw|em)\s+0(px)?\s+0(px)?[\s,;'"`]/g) || []).forEach(m => lists.leftLine.push([f, m.trim()]));
}
// 重ねて出す物は App.Sheet.show（dialog.js）を通す。画面いっぱいの position:fixed を新しく書いたら、
//   App.Sheet を通して SHEET に足し、dev/tests/popup_motion.js の一覧にも足す
//   OTHER … 番組の場面・出たままの物・自分の動きが決まっている物（一覧とルールのシート #cm-sheet・浮いた表 #cs-pop・右から入る画面）と、重ねる物ではない画面そのもの（.view-fixed）と、今は使っていない前の画面
const SHEET = ['qd-ov', 'im-ov', 'design-modal-overlay', 'modal-overlay', 'snd-ov', 'cs-sheet', 'np-ov', 'sm-overlay', 'trial-ov', 'tp-host', 'mans-full', 'pv-ov', 'pc-ov',
    'prog-add-menu-modal', 'prog-set-selector-modal', 'prog-settings-modal', 'container-detail-modal'];
const OTHER = ['view-fixed', 'deck-ed', 'cm-sheet', 'cs-pop', 'cs-epage', 'ps-overlay', 'letter-modal-overlay', 'quick-inspector-overlay', 'test-iframe-overlay', 'tp-remote', 'player-ended', 'overlay-ranking', 'overlay-dead', 'mon-pair', 'overlay-result', 'player-rotate-overlay', 'viewer-main-view'];
const covers = (d) => /position:\s*fixed/.test(d) && !/pointer-events:\s*none/.test(d) && (/inset:\s*0(px)?\s*(;|$|!)/.test(d) || (/(^|[;\s])top:\s*0/.test(d) && /left:\s*0/.test(d) && (/height:\s*100(%|vh|dvh)/.test(d) || /bottom:\s*0/.test(d))));
for (const f of CSS) {
    const s = strip(read(f)), re = /([^{}]+)\{([^}]*)\}/g; let m;
    while ((m = re.exec(s))) {
        const sel = m[1].trim();
        if (covers(m[2]) && !/::(before|after)\s*$/.test(sel) && !SHEET.concat(OTHER).some(k => new RegExp('[#.]' + k.replace('.', '\\.') + '(?![\\w-])').test(sel))) lists.sheetOnly.push([f, sel.slice(0, 80)]);
    }
}
for (const f of JS) {
    const s = strip(read(f));
    (s.match(/<[a-z]+[^<>]*style="[^"]*position:\s*fixed[^"]*"/g) || []).forEach(t => { if (covers(t.replace(/"$/, ';')) && !SHEET.some(k => t.includes(`"${k}"`))) lists.sheetOnly.push([f, t.slice(0, 80)]); });
    // 後ろの暗い所を作った数だけ、App.Sheet.show で出しているか
    const made = (s.match(/className\s*=\s*['"`](qd-ov|im-ov|design-modal-overlay|snd-ov)\b/g) || []).length + (s.match(/class="(im-ov|qd-ov|design-modal-overlay|snd-ov)"/g) || []).length;
    const shown = (s.match(/Sheet\.show\(/g) || []).length;
    if (f !== 'index.html' && made > shown) lists.sheetOnly.push([f, `後ろの暗い所 ${made} に App.Sheet.show ${shown}`]);
}
// 呼び出しのかっこの中を取り出す
const calls = (s, name) => { const out = []; for (let i = s.indexOf(name); i >= 0; i = s.indexOf(name, i + 1)) { let d = 0, j = i + name.length - 1; for (; j < s.length; j++) { if (s[j] === '(') d++; else if (s[j] === ')' && !--d) break; } out.push(s.slice(i, j + 1)); } return out; };
// 取り消す側の「やめる」「続ける」は App.Dialog.cancelWord（dialog.js）だけが決める。直に書くと「モニターを終える［やめる］［終える］」のように迷う形が出る
const NO = /^(待つ|閉じる)$/; // confirm の左（外側を押した時と同じ）に直に書いてよいのは、ほかに言い換えられない「しない」だけ。別の答えなら choose で
const DIRECT = /^(やめる|やめない|続ける|編集を続ける|キャンセル)$/;
for (const f of JS) {
    const s = strip(read(f)).replace(/\$\{[^{}]*\}/g, '#');
    calls(s, 'Dialog.choose(').forEach(c => {
        const items = c.match(/\{[^{}]*label:[^{}]*\}/g) || [];
        const same = items.filter(x => /kind:\s*'plain'/.test(x) || !/kind:/.test(x));
        if (same.length && items.some(x => /kind:\s*'ok'/.test(x))) lists.oneGold.push([f, items.map(x => (x.match(/label:\s*(['"`])(.*?)\1/) || [])[2]).join('／')]);
    });
    if (f !== 'dialog.js') (s.match(/\{[^{}]*kind:\s*'cancel'[^{}]*\}/g) || []).concat(s.match(/<button[^>]*qd-cancel[^>]*>[^<]*</g) || []).forEach(x => { const w = (x.match(/label:\s*'([^']*)'/) || x.match(/>([^<]*)<$/) || [])[1]; if (DIRECT.test(w || '')) lists.cancelWord.push([f, x]); });
    ['confirm', 'prompt', 'number'].forEach(n => calls(s, `Dialog.${n}(`).forEach(c => { const m = c.match(/cancel:\s*'([^']*)'/); if (m && DIRECT.test(m[1])) lists.cancelWord.push([f, `${n} の左が「${m[1]}」`]); }));
    calls(s, 'Dialog.confirm(').forEach(c => { const m = c.match(/cancel:\s*'([^']*)'/); if (m && !NO.test(m[1])) lists.oneGold.push([f, `confirm の左が「${m[1]}」`]); });
}
const HARD = ['sheetOnly', 'oneGold', 'cancelWord', 'popup', 'emoji', 'oldWord', 'leftLine'];
const now = Object.fromEntries(Object.entries(lists).map(([k, v]) => [k, v.length]));
const budgetFile = path.join(__dirname, 'ui_budget.json');
let budget = {};
try { budget = JSON.parse(fs.readFileSync(budgetFile, 'utf8')); } catch (e) { /* 初回 */ }
if (process.argv[2] === '--write') {
    const up = Object.keys(now).filter(k => budget[k] !== undefined && now[k] > budget[k]);
    if (up.length) { console.log(`ERR 上限は上げられない（${up.join('・')}）。増えた分を直してから --write`); process.exit(1); }
    const out = Object.fromEntries(Object.keys(now).filter(k => !HARD.includes(k)).map(k => [k, now[k]]));
    fs.writeFileSync(budgetFile, JSON.stringify(out, null, 2) + '\n'); console.log('wrote', out); process.exit(0);
}
let bad = false;
const show = (k) => lists[k].slice(0, 8).forEach(([f, p]) => console.log(`    ${f}: ${p.replace(/\s+/g, ' ').slice(0, 90)}`));
for (const k of Object.keys(now)) {
    const lim = HARD.includes(k) ? 0 : budget[k];
    const over = now[k] > lim;
    console.log(`${over ? 'ERR ' : ''}${k}: ${now[k]}（上限 ${lim}）`);
    if (over) { bad = true; show(k); }
}
if (bad) {
    console.log('ERR 画面の文言・部品が決まりから外れた（DESIGN.md 4・5・7）。');
    console.log('    説明文は足さずに名前か並べ方で分かるようにする／ボタンは塗りの濃淡で区切り線を付けない／呼び名は DESIGN.md の表に合わせる。');
    process.exitCode = 1;
} else if (Object.keys(now).some(k => !HARD.includes(k) && now[k] < budget[k])) console.log('減った。node dev/tests/ui_guard.js --write で上限を下げる');
// 上限の数字そのものを上げて逃げていないか（前のコミットより上がっていたら失敗）
try {
    const { execSync } = require('child_process');
    for (const f of ['ui_budget.json', 'style_budget.json']) {
        let prev;
        try { prev = JSON.parse(execSync(`git show HEAD:dev/tests/${f}`, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (e) { continue; }
        const cur = JSON.parse(fs.readFileSync(path.join(__dirname, f), 'utf8'));
        const up = Object.keys(cur).filter(k => prev[k] !== undefined && cur[k] > prev[k]);
        if (up.length) { console.log(`ERR ${f} の上限が上がった（${up.map(k => `${k} ${prev[k]}→${cur[k]}`).join('・')}）。上限は下げる方向にだけ変える`); process.exitCode = 1; }
    }
} catch (e) { /* git が無い所では見ない */ }
