// 確認用: デザインの欄に出していない設定は、実際に部屋を開いて最後まで進めても、モニター・司会者・解答者のどこも変えない（2027-01-01）
//   design_keys.js は止まった見本で見る。こちらは進行の途中だけに出る物（判定の〇✕・取られたマス・参加の画面・最終結果）を見る
//   出していない設定を全部まとめて変えた部屋と、変えない部屋を進めて、見えた部品を比べる。違ったら、もう一度ずつ進めて確かめ、1つずつに分けて名前を出す
//   使い方: SHARD=1/4 node dev/tests/design_live.js（ONLY=panel_quiz で形式を選べる）
const { launch } = require('./open_lib.js'), L = require('./scene_real_lib.js'), path = require('path');
const G = '#00ff00', D = '#00aa00';
const V = { // 変える値。ここに無い設定は見ない（並びは書く画面の縦×横で決める）
  qFontSize: '9vh', align: 'left', qWritingMode: 'vertical', layout: 'left', qVAlign: 'bottom', qSkin: 'telop', qNumBadge: false, qImgLayout: 'side', playerImages: 'off',
  cFontSize: '9vh', cPrefixType: 'number', cAlign: 'right', cPrefixColor: G, cSkin: 'panel', cPalette: 'four', cImgMode: 'only', tfxC: 'off',
  pbBorder: G, pbText: G, cTextColor: G, stageFrame: true, revealBgColor: D, revealTextColor: G, revealBorderColor: G, fxIn: 'line', fxReveal: 'tame', fxWrong: 'shake',
  tagColor: G, numColor: G,
  judgeCue: 'sound', revealStyle: 'full', revealSort: 'one', revealPause: 'tame', rvCount: 'on', winnerShow: 'off', rvDist: 'off',
};
const RULE = ['judgeCue', 'revealStyle', 'revealSort', 'revealPause', 'rvCount', 'winnerShow', 'rvDist']; // ルールに持つ物
// その形式では、もともと欄に出ない物（値だけ残ると変わる）
const NONE = { sort: ['cSkin', 'cPalette'], assoc_group: ['cSkin', 'cPalette'], free: ['cSkin', 'cPalette'] };
// 「記号の色」の欄が無いのに、最終結果の順位の番号に効く形式（前から）。4色の択一だけ直した（2027-01-02 持ち主）。ほかは、まだ聞いていない
const NUM = ['panel_quiz', 'panel_genre', 'panel_many', 'slide_two', 'deck'];
// 反対に、最終結果（フリーは途中）だけに出るので、止まった見本では見えない設定（出しているので、変わらないといけない）
const LAST = { sort: ['revealBgColor', 'revealTextColor'], rank_hb: ['revealTextColor'], slide_two: ['revealTextColor'], panel_many: ['cTextColor'], card_game: ['numColor'], slide_flow: ['numColor'], deck: ['tagColor'] };
const CASES = [...Object.keys(L.FIX).map(k => [k, k, {}, {}]), ['panel 早押し', 'panel_quiz', { mode: 'buzz' }, {}], ['択一 早押し', 'choice', { mode: 'buzz' }, {}], ['一斉の手書き', 'free', { mode: 'normal' }, { type: 'free_written' }], ['写真だけ', 'slideshow', {}, { q: '', image: L.IMG }]].concat(process.env.ALL ? L.MORE.map(([n, k, c, q]) => [n, k, c || {}, q || {}]) : []); // ALL=1 … ルールの違う物も全部
(async () => {
  const [at, of] = (process.env.SHARD || '1/1').split('/').map(Number), only = process.env.ONLY && process.env.ONLY.split(',');
  const jobs = (only ? CASES.filter(x => only.includes(x[0])) : CASES).filter((_, i) => i % of === at - 1), b = await launch(); let bad = 0;
  const one = async ([name, card, cf, qf]) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 760 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await ctx.route(/gstatic|googleapis\.com|jsdelivr/, r => r.abort());
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', name, e.message));
    await p.goto(process.env.APP_URL || 'http://127.0.0.1:8765/index.html'); await p.waitForTimeout(900);
    const { conf, look } = await L.pick(p, card), rule = { ...conf, timeLimitEnabled: 'off', ...cf };
    const { q, off } = await p.evaluate(([q, rule]) => {
      App.Themes.apply(q.design = { ...(q.design || {}) }, 'golden'); Object.assign(App.Data.currentConfig, rule); App.Data.createdQuestions = [q];
      const K = App.DesignKeys, h = K.here(q.design); return { q, off: Object.keys(K.KEYS).filter(k => !K.on(k, h)) };
    }, [{ ...look, ...JSON.parse(JSON.stringify(L.FIX[card])), ...qf }, rule]);
    const keys = off.filter(k => k in V && !(k === 'numColor' && NUM.includes(card)) && !(NONE[q.type.split('_')[0]] || NONE[card] || []).includes(k));
    const play = async (l) => {
      const q1 = JSON.parse(JSON.stringify(q)), r1 = { ...rule };
      l.forEach(k => { if (RULE.includes(k)) r1[k] = V[k]; else { q1.design[k] = V[k]; if (['layout', 'align', 'cAlign'].includes(k)) q1[k] = V[k]; } });
      return new Set((await L.run(p, r1, [q1], '見本のセット', null, 50, true)).seen);
    };
    // 見えた部品の違い。字の無い部品の字の値と、揃えの値だけの違いは数えない（位置は design_keys.js が絵で見る）
    const clean = (s) => new Set([...s].map(x => { const a = x.split('|'); a[2] = a[2].replace(/\.(tfx-\w+|q-side)/g, '').replace(/\.$/, ''); a[12] = ''; if (!a[3]) [4, 7, 10, 11, 13].forEach(i => { a[i] = ''; }); return a.slice(0, -2).join('|'); }).filter(x => !/qd-|sh-|hc-|desk-|console-|player-game-view|buzz-btn|btn-|vw-buzz/.test(x.split('|')[2])));
    const gap = (a, c) => [...c].filter(x => !a.has(x)).concat([...a].filter(x => !c.has(x)));
    const base = [clean(await play([]))], diff = async (l) => { // 変えない部屋のどれとも違う物が、2回続けて出たら「変わる」
      const c = clean(await play(l)); let g = gap(base[0], c); if (!g.length) return g;
      const cs = [c]; // もう2回ずつ進めて、毎回出る違いだけにする（色や字の大きさが移る途中を拾うことがある）
      for (let i = 0; i < 2 && g.length; i++) {
        base.push(clean(await play([]))); cs.push(clean(await play(l)));
        g = gap(base[0], c).filter(x => cs.every(s => s.has(x)) ? !base.some(s => s.has(x)) : !cs.some(s => s.has(x)) && base.every(s => s.has(x)));
      }
      return g;
    };
    const g = await diff(keys), who = [], hunt = async (l) => { if (l.length < 2) who.push(...l); else { const h = l.length >> 1, x = l.slice(0, h), y = l.slice(h); if ((await diff(x)).length) await hunt(x); if ((await diff(y)).length) await hunt(y); } };
    if (g.length && process.env.SHOW) console.log(name, g.length, g.slice(0, 12).map(x => '\n  ' + x.slice(0, 400)).join(''));
    if (g.length) await hunt(keys);
    const dead = []; for (const k of LAST[name] || []) if (!(await diff([k])).length) dead.push(k);
    if (who.length || dead.length) bad++; // 1つずつでは出ない物は、進みの速さの違い
    console.log(`${name}: 出していない設定 ${keys.length}${dead.length ? ` | 出しているのに変わらない ${dead.join(' ')}` : ''}${g.length ? ` | 変わる ${who.join(' ') || '（まとめた時だけ）'}\n   ${g.slice(0, 4).map(x => x.slice(0, 110)).join('\n   ')}` : ''}`);
    await ctx.close();
  };
  await Promise.all([...Array(+process.env.TABS || 2)].map(async () => { while (jobs.length) await one(jobs.shift()); }));
  await b.close(); console.log(bad ? 'design live NG' : 'design live ok'); process.exit(bad ? 1 : 0);
})();
