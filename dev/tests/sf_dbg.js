// 確認用: デザインの欄に出ている設定は、どれも動かせば画面が変わる（2027-01-01 持ち主「この辺の形骸化気になる」）
//   形式ごとに、スマホのデザイン・演出のシートに出る設定を全部書き出し、1つずつ値を変えて、モニター（解答者の画面）のどれかの場面の絵が変わるかを見る。
//   変わらない設定が出たら、design_keys.js の表でその形式に出さないか、描く側を直す。新しい設定を足した時は、下の V に試す値を足す
//   前のセットに付いている時だけ出る物（ロゴ・すみの文字・解答者画面の色）は old_decor.js が見る
//   使い方: SHARD=1/4 node dev/tests/design_keys.js（ONLY=choice,panel_quiz で形式を、THEME=classic でテーマを選べる）
const { launch } = require('./open_lib.js'); const L = require('./scene_real_lib.js');
const path = require('path');
const img = (a, b) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${a}"/><circle cx="200" cy="150" r="90" fill="${b}"/></svg>`);
const P = img('#468', '#fc6'), P2 = img('#a33', '#3a3');
const ICON = ['#468', '#a43', '#465', '#a64'].map(c => img(c, '#fff'));
// 形式の札（L.FIX）と、同じ形式でも出る設定が違う物: 名前 → [札, 問題の違い, ルールの違い]
const CASES = Object.fromEntries(Object.keys(L.FIX).map(k => [k, [k, {}, {}]]));
Object.assign(CASES, {
  'choice 画像の選択肢': ['choice', { cImg: ICON }, {}],
  'choice 写真': ['choice', { image: P }, {}],
  'choice 〇✕': ['choice', { ox: true, c: ['〇', '✕'], correct: [0], correctIndex: 0 }, {}],
  'choice 問題文が左': ['choice', { layout: 'left' }, {}],
  'free 写真': ['free', { image: P }, {}],
  'free 一斉': ['free', { type: 'free_written' }, { mode: 'normal' }],
  'slideshow 写真だけ': ['slideshow', { image: P, q: '' }, {}],
});
const G = '#00ff00', D = '#00aa00';
const V = {
  theme: ['retro'], palette: ['1'], ground: ['stars', 'none'], bgImage: [P2], 'q.bgImage': [P2],
  fontFamily: ['brush'], accentColor: [G], mainBgColor: [D], revealBgColor: [G], textFx: ['telop', 'gold'], tfx_stroke: ['thick'], tfx_strokeColor: [G], tfx_shadow: ['solid'], tfx_shadowColor: [G], tfx_fill: [G],
  ...Object.fromEntries(['round', 'square', 'slant', 'sticker', 'tate', 'chalk', 'pixel', 'telop', 'board', 'caption', 'plain'].map(k => ['形q ' + k, [k]])), ...Object.fromEntries(['round', 'soft', 'square', 'slant', 'pixel', 'panel', 'button', 'capsule', 'card', 'plain'].map(k => ['形c ' + k, [k]])), // 形は1つずつ全部
  numColor: [G], tagColor: [G], revealTextColor: [G], revealBorderColor: [G],
  cSkin: ['', 'panel'], cPalette: ['', 'four'], arrange: ['2x2', '1x4', '4x1'], grid: ['2x3', '3x2'], qSkin: ['', 'telop'], qNumBadge: [false], bgFx: ['studio'], stageFrame: [true],
  pbBg: [D], pbText: [G], pbBorder: [G], pbDone: [G],
  qTextColor: [G], qFontSize: ['4vh', '9vh'], align: ['left', 'right'], qVAlign: ['', 'bottom'], qWritingMode: ['vertical'],
  cTextColor: [G], cFontSize: ['4vh', '9vh'], cAlign: ['center', 'right', 'left'], cPrefixColor: [G], cPrefixType: ['lower', 'number'],
  qBorderColor: [G], qBgColor: [D], layout: ['left', 'bottom', 'top'], qImgLayout: ['side'], cBorderColor: [G], cBgColor: [D], cImgMode: ['only'],
  'rv-winnerShow': ['scores', 'off'], 'rv-revealStyle': ['full', 'inline'], 'rv-revealPause': ['tame'], 'rv-rvNote': ['next', 'off'], 'rv-rvNoteSize': ['m'], 'rv-rvCount': ['on'], 'rv-rvDist': ['off'], 'rv-playerScoreView': ['none'],
  fxIn: ['line', 'cut'], fxReveal: ['tame', 'fade'], bridgeStyle: ['zoom'], playerImages: ['off'],
};
// 前提のある設定（型を選んだ時だけ欄が出る物）は、前提を入れた下地で見る
const PRE = { tfx_strokeColor: { tfx_stroke: 'thick' }, tfx_shadowColor: { tfx_shadow: 'solid' } };
// 見本の場面では止まった絵にならない物（進行の途中だけ・動きだけ）。理由を書いた物だけをここに
const LIVE = {
  'rv-judgeCue': '判定した瞬間の〇✕', pbOk: 'だれの物でもない正解のマス', pbOkText: 'だれの物でもない正解のマス', fxWrong: '判定した瞬間の✕の動き', wrongColor: '判定した瞬間の✕の色', 'rv-revealSort': '並べる順の動き', fxLevel: '全部の動きの速さ',
  liveAnswerView: '答えている間の人数', speedReveal: '早い順の発表', timerStyle: '時計', timerWarnSec: '時計', timerWarnBlink: '時計', timerWarnEdge: '時計', bgmVol: '音', sfxVol: '音',
};
// 中身しだいで変わらないことがある物（形式の名前 → 設定）
const TIGHT = { 'choice 画像の選択肢': ['rv-rvNoteSize'], ...Object.fromEntries(['sort', 'rank_hb', 'slide_two'].map(k => [k, ['revealBgColor', 'revealTextColor']])), panel_many: ['cTextColor'], card_game: ['numColor'], deck: ['tagColor'] }; // 正解の色とその字・選択肢の字の色・記号の色（4色のカード）は、この形式では最終結果の1位の板・板の字・順位の番号だけに、フリーの札の色は途中で出す札だけに出る（design_live.js の LAST が見る）。画像に高さを使うので、短い解説は「中」も「大」も残りに収まる大きさになる
// 出さない理由が「変わらない」ではない物（形式の札・名前 → そうか）
const NOT = { arrange: () => true }; // 並びは、書く画面の縦×横で決める（item_grid.js）
const NO_JUDGE = ['card_sum', 'rank_pick', 'rank_rl', 'rank_hb']; // 司会者が1人ずつ〇✕を付けない形式（judge_sound.js と同じ）。判定の設定は出さない
const PLAYER = ['playerImages', 'rv-playerScoreView'];
const SCENES = ['question', 'answer', 'board', 'result', 'start', 'card', 'rest', 'end', 'place1', 'bridge', 'scores', 'note', 'title'];

// 形式のシートに出ている設定を全部（タブ・対象を1つずつ開いて）
const shown = (p) => p.evaluate(async () => {
  const M = App.CreatorMobile, wait = (n) => new Promise(r => setTimeout(r, n)), out = new Set();
  const body = () => document.querySelector('#cm-sheet-body');
  const grab = () => {
    const a = (s, f) => body().querySelectorAll('.ds-body ' + s).forEach(e => { const k = f(e); if (k && getComputedStyle(e).visibility !== 'hidden') out.add(k); });
    const ds = (k) => (e) => e.dataset[k];
    a('[data-color-swatch-key]', ds('colorSwatchKey')); a('select[data-key]', ds('key')); a('[data-design-flag]', ds('designFlag')); a('[data-cs-key]', ds('csKey')); a('[data-cs-chk]', ds('csChk')); a('[data-fx-key]', ds('fxKey'));
    a('[data-look-q][aria-pressed="false"]', e => '形q ' + e.dataset.lookQ); a('[data-look-c][aria-pressed="false"]', e => '形c ' + e.dataset.lookC);
    a('.rp-tile[data-rp^="rv-"]', ds('rp')); a('[data-rv-flag]', e => 'rv-' + e.dataset.rvFlag);
    [['[data-cs-arrange]', 'arrange'], ['#design-grid-config-btn', 'grid'], ['[data-tfx]', 'textFx'], ['[data-font-key]', 'fontFamily'], ['[data-theme-id]', 'theme'], ['[data-palette]', 'palette'], ['[data-ground]', 'ground'],
      ['[data-look-studio]', 'bgFx'], ['[data-bgimg-pick]', 'bgImage'], ['[data-qbg-pick]', 'q.bgImage'], ['input[type="range"]', 'つまみ']].forEach(([s, k]) => a(s, () => k));
  };
  for (const mode of ['look', 'free', 'fx']) { // 「テーマ」「形と色」「音・演出」
    M.openSheet('design', mode === 'fx' ? 'fx' : 'look'); await wait(200);
    if (mode === 'free') { body().querySelector('[data-free="on"]').click(); await wait(100); }
    for (const t of [...body().querySelectorAll('.design-subtab-btn')].map(x => x.dataset.tab)) {
      body().querySelector(`.design-subtab-btn[data-tab="${t}"]`).click(); await wait(60); grab();
      for (const o of new Set([...body().querySelectorAll('[data-select-object]')].map(x => x.dataset.selectObject))) { body().querySelector(`[data-select-object="${o}"]`)?.click(); await wait(50); grab(); if (!body().querySelector('.ds-body :is(select, input, button:not([data-select-object]))')) out.add(`空の欄（${t} ${o}）`); }
    }
    const P = App.CreatorMobile; P.closeSheet(); App.Design._selectedObject = 'question';
  }
  return [...out];
});
// 1つの場面を描く（mut … 変える設定）。返すのは、計算された見た目と位置の指紋
const draw = (p, a) => p.evaluate(async ([q0, conf0, theme, scene, mut, role, slow, motion, hid]) => {
  const q = JSON.parse(JSON.stringify(q0)), conf = JSON.parse(JSON.stringify(conf0)), d = q.design, keep = Object.fromEntries(['gridRows', 'gridCols', 'layout'].filter(k => d[k] !== undefined).map(k => [k, d[k]]));
  App.Themes.apply(d, mut.theme || theme); Object.assign(d, keep);
  for (const [k, v] of Object.entries(mut)) {
    if (k === 'theme') continue;
    if (k.startsWith('rv-')) conf[k.slice(3)] = v;
    else if (k === 'palette') App.Themes.applyPalette(d, +v);
    else if (k.startsWith('形')) App.FreeBuild.setShape(d, k[1], v);
    else if (k === 'ground') App.Themes.setGround(d, v);
    else if (k === 'arrange' || k === 'grid') [d.gridRows, d.gridCols] = v.split('x');
    else if (k === 'q.bgImage') { q.bgImage = v; d.bgImage = v; } else { d[k] = v; if (['layout', 'align', 'cAlign'].includes(k)) q[k] = v; }
  }
  q.commentary = '解説の文';
  conf.timeLimitEnabled = 'off'; conf.answerSec = 0;
  const id = role ? 'dk-p' : 'dk-m'; if (!role) document.getElementById('dk-p')?.remove();
  const h = document.getElementById(id) || document.body.appendChild(Object.assign(document.createElement('div'), { id }));
  h.style.cssText = `position:fixed;left:0;top:0;width:${role ? '390px;height:760px' : '1280px;height:720px'};z-index:${role ? 9999999 : 999999};background:#000`;
  const A0 = h._ms && h._ms.frame.contentWindow && h._ms.frame.contentWindow.App; if (A0 && A0.ChoiceSkin) { A0.ChoiceSkin._inShown = motion ? null : '0'; A0.Reveal._shown = '0'; }
  const src = { questions: [q], conf, title: '年末クイズ大会' };
  App.MonitorStage.show(h, { ...src, idx: 0, scene, role: role || undefined });
  const s = h._ms, wait = (n) => new Promise(r => setTimeout(r, n)), win = () => s.frame.contentWindow;
  for (let i = 0; i < 150; i++) { await wait(30); const A = win() && win().App; if (role ? i > 25 && A && A.Player : A && A.Viewer && A.Viewer._st && A.Viewer._st.previewSeq === s.seq && win().document.getElementById('viewer-main-text')) break; }
  const doc = win().document, main = doc.getElementById('viewer-main-text');
  const moves = motion && main ? [...main.classList].filter(x => /^fx-/.test(x)).join() + [...doc.querySelectorAll('#viewer-content *')].map(e => win().getComputedStyle(e).animationName).filter(x => x !== 'none').join() : '';
  if (doc.fonts && doc.fonts.status !== 'loaded') await Promise.race([doc.fonts.ready, wait(1500)]);
  await wait(slow ? 1100 : 90);
  if (main) [...main.classList].filter(x => /^fx-in-/.test(x)).forEach(x => main.classList.remove(x));
  doc.getAnimations().forEach(x => { const t = x.effect && x.effect.getComputedTiming(); try { if (t && t.endTime !== Infinity) x.finish(); else { x.pause(); x.currentTime = 0; } } catch (e) { /* 終わった動き */ } });
  await new Promise(r => requestAnimationFrame(() => r()));
  const FP = ['borderTopLeftRadius', 'visibility', 'opacity', 'color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderTopWidth', 'boxShadow', 'textShadow', 'webkitTextStrokeWidth', 'webkitTextStrokeColor', 'fontFamily', 'fontSize', 'textAlign', 'writingMode', 'transform', 'clipPath', 'filter', 'justifyContent', 'alignItems'].slice(0, hid ? -2 : undefined); // hid … 出していない設定を見る時。揃えの値だけが変わって、位置が同じ物は数えない
  const INK = ['color', 'textShadow', 'webkitTextStrokeWidth', 'webkitTextStrokeColor', 'fontFamily', 'fontSize', 'textAlign'];
  const out = []; const add = (e, ps) => {
    const cs = win().getComputedStyle(e, ps); if (ps && cs.content === 'none') return;
    const bare = hid && !ps && ![...e.childNodes].some(x => x.nodeType === 3 && x.data.trim()); // 字の無い部品の、字の値は数えない
    let t = FP.map(k => bare && INK.includes(k) || hid && k === 'borderTopColor' && !parseFloat(cs.borderTopWidth) ? '' : cs[k]).join('|');
    if (!ps) { const r = e.getBoundingClientRect(); t += [r.x, r.y, r.width, r.height].map(v => v.toFixed(1)).join() + [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.data).join('') + (e.currentSrc || ''); } else t += cs.content + cs.width + cs.height;
    out.push(t);
  };
  for (const e of doc.querySelectorAll(role ? 'body *' : 'body, #viewer-container, #viewer-container *, #viewer-content, #viewer-content *')) { if (/^(SCRIPT|STYLE)$/.test(e.tagName) || !e.getClientRects().length) continue; add(e); add(e, '::before'); add(e, '::after'); }
  let n = 5381; for (const c of moves + out.join('\n')) n = (n * 33 ^ c.charCodeAt(0)) >>> 0;
  return { l: out, f: n, ks: App.MonitorStage.scenes(src, 0).map(x => x.k).join() };
}, a);

(async () => {
  const [at, of] = (process.env.SHARD || '1/1').split('/').map(Number), theme = process.env.THEME || 'golden';
  const names = (process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(CASES)).filter((n, i) => i % of === at - 1);
  const b = await launch(); let bad = 0; const jobs = [...names], seen = {}; // seen … その設定がほかの形式で変わった場面（先に見る）
  const one = async (name) => {
    const [card, qf, cf] = CASES[name];
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto(process.env.APP_URL || 'http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
    const { conf, look } = await L.pick(p, card);
    const q = { ...look, ...JSON.parse(JSON.stringify(L.FIX[card])), ...qf, shuffle: false, design: { ...(look.design || {}), ...(qf.layout ? { layout: qf.layout } : {}) } };
    const rule = { ...conf, ...cf };
    await p.evaluate(([q, rule, theme]) => {
      const C = App.Creator, d = App.Data.currentDesign; App.Themes.apply(d, theme); if (q.layout) d.layout = q.layout; Object.assign(App.Data.currentConfig, rule);
      App.Data.createdQuestions = [{ ...q, design: d }]; C.editingTitle = '年末クイズ大会'; if (q.ox) C.oxMode = true; if (/^free/.test(q.type || '')) C.currentType = q.type;
      App.Data.currentConfig._oneOnOneSuggestedFor = q.type; // 「早押しはどうか」の案は1度だけ（host_config.js）。済みにしておかないと、一斉のルールが早押しに戻る
      App.CreatorMobile.showList();
    }, [q, rule, theme]);
    const keys = await shown(p);
    await p.setViewportSize({ width: 1280, height: 720 });
    const none = keys.filter(k => !V[k] && !LIVE[k]);
    const first = {}, dead = NO_JUDGE.includes(card) ? keys.filter(k => ['rv-judgeCue', 'fxWrong'].includes(k)) : [];
    const shot = (role) => p.screenshot(role ? { clip: { x: 0, y: 0, width: 390, height: 760 } } : {});
    const still = async (scene, mut, role, motion, hid) => { // 2回続けて同じ絵になるまで
      let was = null; for (let i = 0; i < 6; i++) { if (scene !== 'question') await draw(p, [q, rule, theme, 'question', mut, role]); const r = await draw(p, [q, rule, theme, scene, mut, role, 1, motion, hid]); if (was === r.f) break; was = r.f; }
      return { f: was, s: (await shot(role)).toString('base64') };
    };
    console.log('KEYS', keys.join());const ks0 = (await draw(p, [q, rule, theme, 'question', {}])).ks, ks = ks0.split(',');
    for (const k of process.env.OFF ? [] : keys.filter(k => V[k])) {
      const motion = /^fx/.test(k), pre = PRE[k] || {}; let hit = false;
      for (const mut of V[k].map(v => ({ [k]: v }))) if (!hit && (await draw(p, [q, rule, theme, 'question', mut])).ks !== ks0) hit = true; // 場面が増える・減る（得点の画面・解説の画面）
      const see = SCENES.filter(s => ks.includes(s)).sort((a, b) => (b === seen[k]) - (a === seen[k])).map(s => [s, PLAYER.includes(k) ? 'player' : '']);
      if (/Color$/.test(k)) see.push(['answer', 'player'], ['question', 'player']); // 解答者の画面だけに出る色
      for (const [sc, role] of see) {
        if (hit) break;
        const id = JSON.stringify([pre, sc, role, motion]); const base = first[id] || (first[id] = await still(sc, pre, role, motion));
        for (const v of V[k]) {
          const mut = { ...pre, [k]: v };
          if (sc !== 'question') await draw(p, [q, rule, theme, 'question', mut, role]);
          if ((await draw(p, [q, rule, theme, sc, mut, role, 1, motion])).f === base.f) continue;
          if (!motion && (await shot(role)).toString('base64') === base.s) continue;
          // もう1度描いて元の絵に戻るなら、たまたまの揺れ（混んで途中を撮った）。効いた印にしない。出る時に1度だけ動く物は、続けて描くと付かないので見ない
          if (!motion && k !== 'rv-revealPause') {
            if (sc !== 'question') await draw(p, [q, rule, theme, 'question', mut, role]);
            if ((await draw(p, [q, rule, theme, sc, mut, role, 1, motion])).f === base.f) continue;
          }
          hit = true; if (!role) seen[k] = sc; break;
        }
      }
      if (!hit && !(TIGHT[name] || []).includes(k)) dead.push(k);
    }
    // 反対も見る: 出していない設定は、どれを変えても絵が変わらない（変わるなら、選べなくなっている）。ほかの場面と解答者の画面は design_live.js
    const off = (await p.evaluate(() => { const K = App.DesignKeys, h = K.here(); return Object.keys(K.KEYS).filter(k => !K.on(k, h)); })).map(k => V['rv-' + k] ? 'rv-' + k : k).filter(k => V[k] && !(NOT[k] || (() => false))(card, name));
    const lost = [];
    const now = {}, once = async (sc, mut, role) => { if (sc !== 'question') await draw(p, [q, rule, theme, 'question', mut, role, 0, false, true]); return (await draw(p, [q, rule, theme, sc, mut, role, 1, false, true])).f; };
    const differ = async (sc, mut, role) => { // まず1回ずつ。違ったら、落ち着いた絵どうしでもう一度（字の大きさの詰め方は、前の絵しだいで少し変わる）
      const id = sc + role; if (await once(sc, mut, role) === (now[id] = now[id] || await once(sc, {}, role))) return false;
      const ne = (a, b) => a.f !== b.f && a.s !== b.s, a = await still(sc, {}, role, false, true), b = await still(sc, mut, role, false, true);
      return ne(a, b) && ne(await still(sc, {}, role, false, true), b);
    };
    for (const [sc, role] of ks.filter(x => ['title', 'question', 'answer', 'note'].includes(x)).map(x => [x, ''])) {
      const rest = off.filter(k => !/^fx/.test(k) && !lost.some(x => x.startsWith(k + '（'))), all = (l) => Object.fromEntries(l.map(k => [k, V[k][0]]));
      const dump = async (k) => { const g = async (mut) => { if (sc !== 'question') await draw(p, [q, rule, theme, 'question', mut, role, 0, false, true]); return (await draw(p, [q, rule, theme, sc, mut, role, 1, false, true])).l; }; const a = await g({}), c = await g(all([k])); console.log('DUMP', sc, k, a.length, c.length); let n = 0; for (let i = 0; i < Math.max(a.length, c.length) && n < 4; i++) if (a[i] !== c[i]) { n++; console.log('  -', i, a[i], '\n  +', c[i]); } };
      if (sc === ks.find(x => ['title', 'question', 'answer', 'note'].includes(x))) for (const s2 of ['x']) 0; for (const k of ['cPalette', 'cPrefixType']) if (rest.includes(k)) await dump(k);
      const hunt = async (l) => { // まとめて変えて、絵が変わった時だけ半分ずつに分けて探す
        if (!l.length || !await differ(sc, all(l), role)) return;
        console.log('DIFF', sc, l.join()); if (l.length === 1) { lost.push(`${l[0]}（${role}${sc}）`); return; }
        const h = l.length >> 1; await hunt(l.slice(0, h)); await hunt(l.slice(h));
      };
      await hunt(rest);
    }
    if (none.length || dead.length || lost.length) bad++;
    console.log(`${name}: 設定 ${keys.length}${dead.length ? ` | 変わらない ${dead.join(' ')}` : ''}${none.length ? ` | 試す値がない ${none.join(' ')}` : ''}${lost.length ? ` | 出していないのに変わる ${lost.join(' ')}` : ''}`);
    if (process.env.LIST) console.log('   ', keys.join(' '));
    await ctx.close();
  };
  await Promise.all([...Array(+process.env.TABS || 3)].map(async () => { while (jobs.length) await one(jobs.shift()); }));
  await b.close();
  console.log(bad ? 'design keys NG' : 'design keys ok'); process.exit(bad ? 1 : 0);
})();
