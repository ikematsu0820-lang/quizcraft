// デザインの「配置 › 自由」（place.js）のモニター。本物のモニター（App.MonitorStage）に1問ずつ映して見る
//   1 「自動」のセットは、自由を足す前と1文字も変わらない（組んだ形を持っていても、切ってあれば同じ）
//   2 使えるのは決めた6つの形式だけ。デザインの欄（design_keys.js）とモニターで答えが食い違わない
//   3 初めの形: 問題文・選択肢・写真が全部出て、重ならず、字が切れない。正解の画面で物の場所が動かない（並べ替えだけは、置いた場所の中で入れ替わる）
//   4 組んだ後に選択肢が増えた問題・写真のある問題でも、足りない分が空いた所に出る
//   PART=look（1・2と、正解を置いた時・4・早押し）／start（3）／theme（どのテーマでも字が切れない）。無ければ全部。SHOTS=dir … 写真を残す（手元用）
const { launch, open } = require('./open_lib.js'), L = require('./scene_real_lib.js');
const fs = require('fs'), SHOTS = process.env.SHOTS || '';
const ART = process.env.ART && fs.existsSync(process.env.ART) ? require(process.env.ART) : {}, PIC = ART.LAKE || L.IMG, PIC2 = ART.FUJI || L.IMG;
const CAN = { free: 'free', assoc_group: 'assoc', choice: 'choice', sort: 'sort', num_group: 'free', slideshow: 'free' }; // 2027-01-02 持ち主「4つともはい」
const part = (n) => !process.env.PART || process.env.PART === n;
const bad = [], ok = (t, c, x) => { if (!c) bad.push(`${t}${x === undefined ? '' : `: ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
(async () => {
  const b = await launch(), p = await open(b, 1280, 720, { desktop: true }), base = {}, log = []; p.on('console', m => { if (/error|warn/.test(m.type())) log.push(m.text().slice(0, 300)); }); p.on('pageerror', e => bad.push(`エラー ${e.stack.slice(0, 400)}`));
  await p.evaluate(() => { const h = document.createElement('div'); h.id = 'plh'; h.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;z-index:999999;background:#000'; document.body.append(h); });
  const shot = async (n) => { if (SHOTS) await p.screenshot({ path: `${SHOTS}/${n}.jpg`, type: 'jpeg', quality: 86 }); };
  // 1つの場面を映す。put … design.put（'start' なら初めの形）、st … 場面に足す進行の中身
  const draw = (q, conf, scene, o = {}) => p.evaluate(async ([q0, conf, scene, o]) => {
    const wait = (n) => new Promise(r => setTimeout(r, n)), q = JSON.parse(JSON.stringify(q0)), d = q.design = { ...App.Design.defaults, ...(q.design || {}) }; App.Themes.apply(d, o.theme || 'golden');
    if (o.put === 'start') d.put = { on: true, items: App.Place.start(q, conf) }; else if (o.put) d.put = o.put;
    if (o.add) d.put.items.push(...o.add);
    const h = document.getElementById('plh'), W0 = h._ms && h._ms.frame.contentWindow; if (W0 && W0.App && W0.App.Reveal) { W0.App.Reveal._shown = null; W0.App.Reveal._tamed = undefined; }
    App.MonitorStage.show(h, { questions: [q], idx: 0, conf: { timeLimitEnabled: 'off', ...conf }, scene, title: o.title === undefined ? '年末クイズ大会' : o.title });
    const s = h._ms, win = () => s.frame.contentWindow;
    for (let i = 0; i < 200; i++) { await wait(30); const A = win() && win().App; if (A && A.Viewer && A.Viewer._st && A.Viewer._st.previewSeq === s.seq) break; }
    const doc = win().document, V = win().App.Viewer;
    if (o.st) V.render({ ...V._st, ...o.st });
    if (doc.fonts && doc.fonts.status !== 'loaded') await Promise.race([doc.fonts.ready, wait(2500)]);
    await wait(o.slow || 350);
    App.MonitorStage.settle(h); await wait(60);
    const main = doc.getElementById('viewer-main-text'), put = doc.getElementById('viewer-put'), R = doc.getElementById('viewer-content').getBoundingClientRect();
    const box = (e) => { const r = e.getBoundingClientRect(); return [r.left - R.left, r.top - R.top, r.width, r.height].map(v => Math.round(v * 1600 / R.width)); };
    const hid = [...doc.querySelectorAll('#viewer-put .dk-who')].filter(e => { const r = e.getBoundingClientRect(), x = e.closest('.dk-it'); return [r.top + 2, r.bottom - 2].some(y => !x.contains(doc.elementsFromPoint(r.left + r.width / 2, y).find(n => n.closest('#viewer-put .dk-it')))); }).map(e => e.textContent);
    const band = doc.querySelector('#viewer-main-text > :is(.rv-band, .rv-strip)');
    return { hid, put: !!put, html: main.innerHTML.replace(/\s*(transition|animation)[^;"]*;/g, '') + main.className.replace(/fx-in-\S+ ?/g, ''), // 出てくる時の動きの途中だけの印は比べない
      items: put ? [...put.querySelectorAll('.dk-it')].map(e => ({ id: e.dataset.id, k: e.dataset.k, b: box(e), t: (e.querySelector('.dk-tx') || {}).textContent || '', lab: (e.querySelector('.dk-choice > b') || {}).textContent || '',
      on: !!e.querySelector('.on'), dim: !!e.querySelector('.dim'), over: [...e.querySelectorAll('.dk-tx')].some(x => { const bd = x.parentElement; return x.scrollWidth > bd.clientWidth + 2 || x.offsetHeight > bd.clientHeight + 2; }) })) : [],
      cut: App.MonitorStage.scan(h), band: band && box(band), wall: !!doc.querySelector('.th-wall'), full: !!doc.querySelector('.rv-full'), text: main.textContent.replace(/\s+/g, ''), name: (doc.querySelector('.th-corner') || {}).textContent || '', note: !!doc.querySelector('.rv-note'), scenes: App.MonitorStage.scenes({ questions: [q], conf, title: '' }, 0).map(x => x.k) };
  }, [q, conf, scene, o]);
  const hit = (a, c) => Math.max(0, Math.min(a[0] + a[2], c[0] + c[2]) - Math.max(a[0], c[0])) * Math.max(0, Math.min(a[1] + a[3], c[1] + c[3]) - Math.max(a[1], c[1]));
  const apart = (l) => { const out = []; l.forEach((x, i) => l.slice(i + 1).forEach(y => { if (hit(x.b, y.b) > 200) out.push(`${x.id}と${y.id}`); })); return out; };

  // 2 使える形式
  for (const k of Object.keys(L.FIX)) {
    const { conf, look } = await L.pick(p, k), q = { ...look, ...JSON.parse(JSON.stringify(L.FIX[k])) }; base[k] = { conf, q };
    const r = await p.evaluate(([q, conf]) => { App.Data.createdQuestions = [q]; App.CreatorMobile.screen = 'list'; return { edit: App.DesignKeys.here().fit, mon: App.Place.fits(q, conf) }; }, [q, conf]);
    ok(`${k} の使える・使えない`, r.mon === (CAN[k] || ''), r); ok(`${k} 欄とモニターの食い違い`, r.edit === r.mon, r);
  }
  await p.evaluate(() => { App.Data.createdQuestions = []; });
  for (const [k, conf, qf] of [['free', { readAloud: true }, {}], ['free', { gameType: 'territory' }, {}], ['choice', { slideshow: 5 }, {}], ['choice', {}, { mode: 'dobon' }]]) ok(`${k} ${JSON.stringify(conf)} ${JSON.stringify(qf)} は使えない`, !(await p.evaluate(([q, c]) => App.Place.fits(q, c), [{ ...base[k].q, ...qf }, { ...base[k].conf, ...conf }])));

  // 1 自動は今までのまま
  if (part('look')) for (const k of Object.keys(CAN)) for (const scene of ['question', 'answer']) {
    const { q, conf } = base[k], a = await draw(q, conf, scene), c = await draw(q, conf, scene, { put: { on: false, items: [{ id: 'q', k: 'q', x: 0, y: 0, w: 900, h: 300, look: 'plate' }] } });
    ok(`${k} ${scene} 自動に組んだ形が混ざる`, !a.put && !c.put); const at = [...a.html].findIndex((ch, i) => ch !== c.html[i]); ok(`${k} ${scene} 自動の絵が変わる`, a.html === c.html, [a.html.slice(at - 60, at + 120), c.html.slice(at - 60, at + 120)]);
  }

  // 3 初めの形
  const C6 = ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖', 'サロマ湖', '猪苗代湖'], long = '日本の都道府県のうち、海に面していない県は全部で8つありますが、その中でいちばん面積の広い県はどこでしょう？';
  const CASE = [
    ['choice', {}, {}], ['choice 写真', { image: PIC }, {}], ['choice 6つ', { c: C6 }, {}], ['choice 長い問題文', { q: long }, {}], ['choice 〇✕', { ox: true, c: ['○', '×'], correct: [0], correctIndex: 0 }, {}], ['choice 画像の選択肢', { cImg: [PIC, PIC2, PIC, PIC2] }, {}], ['choice 正解2つ', { correct: [0, 1], multiCorrect: true }, {}],
    ['free', {}, {}], ['free 写真', { image: PIC2, q: 'この山の名前は？' }, {}], ['free 一斉', { type: 'free_written' }, { mode: 'normal' }], ['free タイトル', { title: '地理' }, {}],
    ['assoc_group', {}, {}], ['assoc_group 6つ', { c: ['黄色い', '細長い', '猿が好き', '皮をむく', '南の国', '朝に食べる'] }, {}], ['assoc_group 写真', { image: PIC }, {}], ['sort', {}, {}], ['sort 写真', { image: PIC }, {}], ['num_group', {}, {}], ['slideshow', {}, {}], ['slideshow 写真', { image: PIC }, {}],
  ];
  for (const [name, qf, cf] of part('start') ? CASE : []) {
    const k = name.split(' ')[0], q = { ...base[k].q, ...qf }, conf = { ...base[k].conf, ...cf }, n = (q.c || []).length, key = name.replace(/ /g, '-');
    const a = await draw(q, conf, 'question', { put: 'start' }); await shot(`q-${key}`);
    const kinds = a.items.map(i => i.k), cho = a.items.filter(i => i.k === 'choice');
    ok(`${name} 自由で映らない`, a.put); ok(`${name} 問題文が無い`, kinds.includes('q')); ok(`${name} 選択肢の数`, cho.length === n, cho.length); if (q.image) ok(`${name} 写真が無い`, kinds.includes('photo')); if (q.title) ok(`${name} タイトルが無い`, kinds.includes('title'));
    ok(`${name} 重なる`, !apart(a.items).length, apart(a.items)); ok(`${name} 字がはみ出す`, !a.items.some(i => i.over), a.items.filter(i => i.over).map(i => i.t)); ok(`${name} 字が切れる`, !a.cut.length, a.cut);
    ok(`${name} 画面の外`, a.items.every(({ b: [x, y, w, h] }) => x >= 0 && y >= 0 && x + w <= 1602 && y + h <= 902)); ok(`${name} 番組名の札`, a.name === '年末クイズ大会', a.name);
    if (k === 'assoc_group') {
      ok(`${name} 開いていないヒントの字が出ている`, cho.every(i => !i.t) || a.items.some(i => i.t), cho.map(i => i.t));
      const o = await draw(q, conf, 'question', { put: 'start', st: { revealedMulti: { 0: true } } }); await shot(`q1-${key}`);
      const c2 = o.items.filter(i => i.k === 'choice'); ok(`${name} 1つ目だけ開く`, c2[0].t === q.c[0] && c2.slice(1).every(i => !i.t), c2.map(i => i.t)); ok(`${name} 開くと場所が動く`, JSON.stringify(c2.map(i => i.b)) === JSON.stringify(cho.map(i => i.b)));
    }
    if (k === 'slideshow') { if (!a.scenes.includes('answer')) continue; }
    const z = await draw(q, conf, 'answer', { put: 'start', slow: 1400 }); await shot(`a-${key}`);
    if (k === 'choice') {
      const right = [].concat(q.correct).map(Number), c2 = z.items.filter(i => i.k === 'choice');
      ok(`${name} 選んだ人の札が下の選択肢に隠れる`, !z.hid.length, z.hid);
      ok(`${name} 正解だけ光る`, c2.every(i => i.on === right.includes(+i.id.slice(1)) && i.dim === !i.on), c2.map(i => [i.id, i.on, i.dim])); ok(`${name} 正解で場所が動く`, JSON.stringify(c2.map(i => i.b)) === JSON.stringify(cho.map(i => i.b)));
    } else if (k === 'sort') {
      const c2 = z.items.filter(i => i.k === 'choice').sort((x, y) => x.b[1] - y.b[1] || x.b[0] - y.b[0]), want = q.correct.split('').map(ch => q.c[ch.charCodeAt(0) - 65]);
      ok(`${name} 正しい順に入れ替わる`, JSON.stringify(c2.map(i => i.t)) === JSON.stringify(want), c2.map(i => i.t)); ok(`${name} 1から順の番号`, c2.map(i => i.lab).join('') === '1234', c2.map(i => i.lab)); ok(`${name} 置いた場所のまま`, JSON.stringify(c2.map(i => i.b)) === JSON.stringify(cho.map(i => i.b).sort((x, y) => x[1] - y[1] || x[0] - y[0])));
    } else ok(`${name} 正解が出ない`, z.text.includes(String(q.correct[0]).replace(/\s/g, '')), z.text.slice(0, 80));
    if (z.put && z.band) { const over = z.items.filter(i => hit(i.b, z.band) > i.b[2] * i.b[3] * .04); ok(`${name} 正解の帯が置いた物に重なる`, !over.length, [z.band, over.map(i => [i.id, i.b])]); }
  }

  if (part('look')) {
  // 正解を置いた時・正解で出る物を足した時
  const ans = { id: 'ans', k: 'ans', x: 400, y: 680, w: 800, h: 150, look: 'row' }, late = { id: 'x1', k: 'text', t: '標高3776m', look: 'tag', x: 560, y: 690, w: 480, h: 90, on: 'ans' };
  for (const [n, cf, qf] of [['早押し', {}, {}], ['一斉', { mode: 'normal' }, { type: 'free_written' }], ['全画面の正解', { revealStyle: 'full' }, {}]]) {
    const q = { ...base.free.q, ...qf }, conf = { ...base.free.conf, ...cf };
    const a = await draw(q, conf, 'question', { put: 'start', add: [ans] }); ok(`正解を置いた ${n}: 問題の時に出ている`, !a.items.some(i => i.k === 'ans') && !a.text.includes('富士山'), a.text);
    const z = await draw(q, conf, 'answer', { put: 'start', add: [ans] }); await shot(`ans-${n}`); ok(`正解を置いた ${n}: 置いた場所に出ない`, z.items.some(i => i.k === 'ans' && i.t === '富士山') && !z.wall && !z.full, [z.items.map(i => i.k), z.wall, z.full]);
    const y = await draw(q, conf, 'answer', { put: 'start', add: [late] }); ok(`正解の時に出る物 ${n}`, y.items.some(i => i.t === '標高3776m') && y.text.includes('富士山') && !y.full, [y.items.map(i => i.t), y.full]);
  }
  // 解説は、次の画面に
  { const r = await draw({ ...base.choice.q, commentary: '滋賀県にある。' }, base.choice.conf, 'answer', { put: 'start' }); ok('自由では、解説は次の画面に', !r.note && r.scenes.includes('note'), [r.note, r.scenes]); }

  // 4 足りない分
  { const q = { ...base.choice.q, c: C6, image: PIC }, four = await p.evaluate(([q, c]) => App.Place.start(q, c), [base.choice.q, base.choice.conf]);
    const r = await draw(q, base.choice.conf, 'question', { put: { on: true, items: four } }); await shot('more');
    ok('増えた選択肢と写真が出る', r.items.filter(i => i.k === 'choice').length === 6 && r.items.some(i => i.k === 'photo'), r.items.map(i => i.id)); ok('増えた分が重なる', !apart(r.items).length, apart(r.items)); ok('増えた分の字', !r.items.some(i => i.over) && !r.cut.length, r.cut);
    const no = await draw({ ...base.choice.q, image: PIC }, base.choice.conf, 'question', { put: { on: true, items: four, no: ['photo'] } }); ok('消した写真は出ない', !no.items.some(i => i.k === 'photo'));
    const one = await draw({ ...base.choice.q, put: { items: four.map(i => (i.k === 'q' ? { ...i, y: 600 } : i)) } }, base.choice.conf, 'question', { put: 'start' }); ok('この問題だけの形が使われる', Math.abs(one.items.find(i => i.k === 'q').b[1] - 600) < 3, one.items.find(i => i.k === 'q').b);
  }
  // 早押しで押した人の札は、問題文の上に大きく重ならない（自由では小さい札）。文字送りも動く
  { const conf = { ...base.free.conf, mode: 'buzz' }; await draw(base.free.q, conf, 'question', { put: 'start', st: { step: 'answering', currentAnswerer: 's1', currentAnswererName: 'さくら' }, slow: 2200 }); await shot('buzz');
    const r = await p.evaluate(() => { const d = document.getElementById('plh')._ms.frame.contentDocument, c = d.getElementById('viewer-answerer-chip'), q = d.querySelector('#viewer-put [data-k="q"]').getBoundingClientRect(), r = c && c.getBoundingClientRect(); return { big: c && c.classList.contains('vw-chip-big'), over: r ? Math.max(0, Math.min(r.right, q.right) - Math.max(r.left, q.left)) * Math.max(0, Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)) : -1 }; });
    ok('押した人の札', r.big === false && r.over === 0, r);
    const t = await draw(base.free.q, conf, 'question', { put: 'start', st: { step: 'answering', typeAt: Date.now() - 300, typeCps: 5 }, slow: 200 }); ok('文字送り', await p.evaluate(() => { const r = document.getElementById('plh')._ms.frame.contentDocument.querySelector('#viewer-put .tw-rest'); return !!r && r.textContent.length > 1; }), t.text); }
  }
  // どのテーマでも、初めの形の字が切れない
  if (part('theme')) for (const th of await p.evaluate(() => App.Themes.list.filter(t => !t.hidden).map(t => t.id))) for (const k of ['choice', 'assoc_group']) {
    const r = await draw(base[k].q, base[k].conf, 'answer', { put: 'start', theme: th }); if (k === 'choice') await shot(`th-${th}`); ok(`${th} ${k}`, r.put && !r.items.some(i => i.over) && !r.cut.length, [r.cut, r.items.filter(i => i.over).map(i => i.t)]);
  }
  await b.close();
  console.log(bad.length ? `ERR ${bad.join('\nERR ')}\n${[...new Set(log)].slice(0, 20).join('\n')}` : 'place stage ok'); if (bad.length) process.exitCode = 1;
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
