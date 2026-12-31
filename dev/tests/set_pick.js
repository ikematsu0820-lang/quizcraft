// 確認用: 保存したセットの一覧で何個か選び、まとめて別のセットへコピー・フォルダへ（set_pick.js。2026-12-31 持ち主 6つとも「はい」）
//   選んでも行が動かない・選んだセットは変わらない・写す先の元の問題が残る・写真・新しいセット・元に戻す・違う形式・通信が切れた時
//   結果の文字を出す。写真は out/sp-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || ('file://' + path.resolve(__dirname, '../../index.html'));
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  App.State.currentShowId = 'S';
  localStorage.setItem('qc_meta_bf1_S', '1'); localStorage.setItem('qc_set_sort', 'name');
  const PIC = 'data:image/png;base64,PHOTO';
  const F = (q, a, x) => Object.assign({ type: 'free_oral', q, correct: [a], layout: 'standard', align: 'center', cAlign: 'left', design: { themeKey: 'studio' } }, x || {});
  const now = 1798000000000;
  const sets = {
    a1: { title: '早押し①', folder: '早押し', createdAt: now, updatedAt: 5, config: { mode: 'buzz' }, design: { themeKey: 'night', bgImage: '@img:0' }, images: ['data:image/png;base64,BG1'], questions: [F('一1', 'A', { img: PIC, design: { themeKey: 'night', bgImage: '@img:0' } }), F('一2', 'B', { design: { themeKey: 'night', bgImage: '@img:0' } })] },
    a2: { title: '早押し②', folder: '早押し', createdAt: now - 1, config: { mode: 'buzz' }, questions: [F('二1', 'C', { type: 'free_written' })] },
    a3: { title: '早押し③', folder: '早押し', createdAt: now - 2, config: { mode: 'buzz' }, questions: [F('三1', 'D'), F('三2', 'E')] },
    d1: { title: '総集編', createdAt: now - 3, updatedAt: 7, config: { mode: 'buzz' }, images: ['data:image/png;base64,BGD'], questions: [F('元1', 'X', { design: { themeKey: 'quiz', bgImage: '@img:0' } }), F('元2', 'Y', { design: { themeKey: 'quiz', bgImage: '@img:0' } })] },
    c1: { title: 'たくいつ', createdAt: now - 4, config: { mode: 'normal' }, questions: [{ type: 'choice', q: '択', c: ['A', 'B'], correct: [0] }] },
    p1: { title: 'パネル', createdAt: now - 5, config: { mode: 'nominate' }, questions: [{ type: 'free_oral', q: '', panelStyle: 'board', panels: [{ label: 'あ', pts: 10, pq: 'P', answer: 'X' }] }] },
  };
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = App.Dashboard.buildSetMeta(s); });
  __fakeDb.ref('saved_sets/S').set(sets); __fakeDb.ref('saved_sets_meta/S').set(meta);
  __fakeDb.ref('saved_programs/S').set({ g1: { title: '番組1', playlist: [], createdAt: now } });
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = await Promise.all([[390, 844], [375, 667], [1280, 800]].map(async ([W, H]) => {
    const out = [], ok = (name, v, more) => out.push(`${v ? 'ok ' : 'NG '} ${W} ${name}${v || more === undefined ? '' : ' → ' + more}`);
    const mob = W < 768;
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr|qc\.test/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const E = (f, a) => p.evaluate(f, a), W8 = (ms) => p.waitForTimeout(ms);
    const shot = (n) => p.screenshot({ path: `${OUT}/sp-${W}-${n}.png` });
    const start = async () => { await E(seed); await E(() => { App.Dashboard.setsData = null; App.Dashboard._folder = '早押し'; App.Dashboard.openSavedItems(); }); await W8(500); };
    const pos = () => E(() => [...document.querySelectorAll('#dash-set-list > *')].map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.top)}+${Math.round(r.height)}`; }).join(' '));
    const tap = (t) => E((t) => [...document.querySelectorAll('#dash-set-list .dash-list-item')].find(x => x.querySelector('.item-title').textContent === t).click(), t);
    const db = async () => (await E(() => JSON.stringify([__fakeDb._get('saved_sets/S'), __fakeDb._get('saved_sets_meta/S')]))).replace(/(,null)+\]/g, ']'); // 見本のデータベースは、消した所が null で残る（本物は残らない）
    const get = (k) => E((k) => __fakeDb._get(k), k);
    const text = (s) => E((s) => { const x = document.querySelector(s); return x && x.offsetParent && getComputedStyle(x).visibility !== 'hidden' ? x.textContent : ''; }, s);
    const click = (s) => E((s) => document.querySelector(s).click(), s);
    const toast = () => E(() => [...document.querySelectorAll('#toast-container .toast-msg')].map(x => x.textContent).join('|'));
    const go = async (t) => { await click('#sp-bar .sp-go'); await W8(450); if (t === 'new') await click('.sp-new'); else { while (await E(() => !!document.querySelector('#sm-overlay .qd-up'))) await click('#sm-overlay .qd-up'); await E((t) => [...document.querySelectorAll('#sm-overlay .sm-set')].find(x => x.querySelector('.sm-name').textContent === t).click(), t); } await W8(150); };

    // 何個か選ぶボタンの名前は、問題一覧でも保存したセットの一覧でも同じ（2026-12-31 持ち主「選ぶを選択にして欲しいな」。set_send.js pickWord）
    await start();
    const names = [await text('#dash-sort .sp-pick')], qPick = mob ? '#cs-screen .cs-pickbtn' : '#cp-pick';
    await E(() => App.Creator.loadSet('a1', JSON.parse(JSON.stringify(__fakeDb._get('saved_sets/S/a1'))))); await W8(700);
    names.push(await text(qPick)); await click(qPick); await W8(150); names.push(await text(qPick)); await click(qPick);
    ok('ボタンの名前はどの一覧でも「選択」⇄「やめる」', names.join() === '選択,選択,やめる', names.join());

    // 選ぶ: 行は動かない
    await start();
    const p0 = await pos();
    await click('#dash-sort .sp-pick'); await W8(150);
    ok('選んでも行は同じ場所', p0 === await pos(), await pos());
    ok('0個ではボタンを出さず場所は空ける', !(await text('#sp-bar .sp-go')) && await E(() => document.getElementById('sp-bar').offsetHeight > 50));
    await tap('早押し②'); await tap('早押し①');
    ok('数', await text('#dash-sort .sp-n') === '2セット・3問', await text('#dash-sort .sp-n'));
    ok('選んだ後も行は同じ場所', p0 === await pos());
    ok('ボタン', await text('#sp-bar') === 'フォルダに入れる別のセットへ', await text('#sp-bar'));
    ok('横にはみ出さない', await E(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#dash-sort > *, #sp-bar > *')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth)));
    await shot('pick');

    // 今あるセットへ: 元は変わらない・写す先の元の問題が残る・並びは一覧の順・写真・見た目は写す先
    let before = JSON.parse(await db());
    await click('#sp-bar .sp-go'); await W8(450);
    const h0 = await E(() => document.querySelector('#sm-overlay .sm-list').getBoundingClientRect().top);
    ok('写す先を選ぶ前はボタンなし・場所は空き', !(await text('.ss-go')) && await E(() => document.querySelector('.ss-go').offsetHeight > 30));
    ok('選んだセットは写す先に出ない', await E(() => !/①|②/.test(document.querySelector('#sm-overlay .sm-list').textContent)));
    await click('#sm-overlay .sm-close'); await W8(300);
    await go('総集編');
    ok('ボタンの名前', await text('.ss-go') === '総集編にコピー', await text('.ss-go'));
    ok('写す先を選んでも一覧は動かない', h0 === await E(() => document.querySelector('#sm-overlay .sm-list').getBoundingClientRect().top));
    await shot('dest');
    await click('.ss-go'); await W8(700);
    let after = JSON.parse(await db());
    ok('元のセットは変わらない', ['a1', 'a2', 'a3', 'c1', 'p1'].every(k => JSON.stringify(before[0][k]) === JSON.stringify(after[0][k]) && JSON.stringify(before[1][k]) === JSON.stringify(after[1][k])));
    const q = Object.values(after[0].d1.questions);
    ok('写した並び', q.map(x => x.q).join() === '元1,元2,一1,一2,二1', q.map(x => x.q).join());
    ok('写す先の元の問題はそのまま', JSON.stringify(q.slice(0, 2)) === JSON.stringify(before[0].d1.questions));
    ok('写真が付いて、背景は写す先の物', q[2].img === 'data:image/png;base64,PHOTO' && q[2].design.themeKey === 'quiz' && JSON.stringify(after[0].d1.images) === JSON.stringify(before[0].d1.images));
    ok('口頭／手書きは写す先に合う', q[4].type === 'free_oral', q[4].type);
    ok('一覧の札', after[1].d1.qCount === 5 && after[1].d1.title === '総集編', JSON.stringify(after[1].d1));
    ok('終わったら一覧に戻る', !(await E(() => App.SetPick.on)) && !(await E(() => !!document.getElementById('sp-bar'))) && await text('#sv-undo span') === '3問をコピー', await text('#sv-undo span'));
    await shot('done');
    await click('#sv-undo button'); await W8(400);
    ok('元に戻す', JSON.stringify(before) === await db(), await db());

    // 直した後は、元に戻すで消さない
    await click('#dash-sort .sp-pick'); await tap('早押し③'); await go('総集編'); await click('.ss-go'); await W8(600);
    await E(() => __fakeDb.ref('saved_sets/S/d1/questions/4').set({ type: 'free_oral', q: 'ほかの端末', correct: ['Z'] }));
    await click('#sv-undo button'); await W8(300);
    ok('あとから直したセットは触らない', Object.values(await get('saved_sets/S/d1/questions')).map(x => x.q).join() === '元1,元2,三1,三2,ほかの端末');

    // 新しいセット（フォルダの中に。ルールとデザインは一番上の選んだセット）→ 元に戻すで消える
    await start(); before = await db();
    await click('#dash-sort .sp-pick'); await tap('早押し③'); await tap('早押し①'); await tap('早押し②'); await go('new');
    await shot('new');
    await click('.ss-go'); await W8(400);
    await p.fill('.qd-ov input', 'まとめ'); await E(() => document.querySelector('.qd-ov .qd-ok').click()); await W8(700);
    after = JSON.parse(await db());
    const nk = Object.keys(after[0]).find(k => after[0][k].title === 'まとめ'), ns = nk && after[0][nk];
    ok('新しいセット', ns && Object.values(ns.questions).map(x => x.q).join() === '一1,一2,二1,三1,三2' && ns.folder === '早押し' && ns.config.mode === 'buzz' && ns.images[0] === 'data:image/png;base64,BG1' && Object.values(ns.questions).every(x => x.design.bgImage === '@img:0') && after[1][nk].qCount === 5 && after[1][nk].folder === '早押し', JSON.stringify(ns));
    ok('一覧に出る', await E(() => /まとめ/.test(document.getElementById('dash-set-list').textContent)));
    await click('#sv-undo button'); await W8(400);
    ok('新しいセットも元に戻す', before === await db());

    // フォルダを移っても残る・違う形式・パネル・番組
    await click('#dash-sort .sp-pick'); await tap('早押し①');
    await click('#saved-items-view .header-back-btn'); await W8(200);
    ok('フォルダを移っても選んだまま', await text('#dash-sort .sp-n') === '1セット・2問', await text('#dash-sort .sp-n'));
    await tap('たくいつ');
    ok('違う形式', await text('#sp-bar') === 'フォルダに入れる違う形式あり', await text('#sp-bar'));
    await shot('mix');
    await tap('番組1'); ok('番組は選べない', await text('#dash-sort .sp-n') === '2セット・3問');
    await tap('たくいつ'); await click('#dash-sort .sp-pick'); await click('#dash-sort .sp-pick'); await tap('パネル');
    ok('パネル', await text('#sp-bar .sp-why') === 'パネルはフォルダだけ', await text('#sp-bar .sp-why'));
    // 下まで動かしても、数と「やめる」が見える・最後の行が隠れない
    ok('下へ動かしても上に残る', await E(() => { const y = document.querySelector('#saved-items-view .view-body'); y.scrollTop = 9999; const s = document.getElementById('dash-sort').getBoundingClientRect(), h = document.querySelector('#saved-items-view .view-header').getBoundingClientRect(), l = [...document.querySelectorAll('.dash-list-item')].pop().getBoundingClientRect(); return s.top >= h.bottom - 1 && l.bottom <= document.getElementById('sp-bar').getBoundingClientRect().top + 1; }));
    // まとめてフォルダへ
    await tap('たくいつ'); await click('#sp-bar .sp-fold'); await W8(400);
    await E(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(x => /^早押し/.test(x.textContent)).click()); await W8(400);
    ok('まとめてフォルダへ', (await get('saved_sets/S/c1/folder')) === '早押し' && (await get('saved_sets_meta/S/p1/folder')) === '早押し' && !(await E(() => App.SetPick.on)));

    // 通信: 書き込みが断られた／読めない間に閉じた／切れている → どれも何も変わらない
    await start(); before = await db();
    const arm = async () => { await click('#dash-sort .sp-pick'); await tap('早押し①'); await tap('早押し②'); await go('総集編'); };
    await E(() => { window.__ref = window.db.ref; window.db.ref = (x) => { const r = window.__ref(x); if (!x) r.update = () => Promise.reject(new Error('NETWORK')); return r; }; });
    await arm(); await click('.ss-go'); await W8(500);
    ok('送れなかった時は何も変わらず、選んだまま', before === await db() && /NETWORK/.test(await toast()) && await E(() => App.SetPick.on && !document.querySelector('.ss-go').disabled), await toast());
    await E(() => { window.db.ref = (x) => { const r = window.__ref(x); if (/a2$/.test(x || '')) { const o = r.once; r.once = (...a) => new Promise(res => { window.__go = () => o(...a).then(res); }); } return r; }; });
    await click('.ss-go'); await W8(300);
    ok('読んでいる間', await text('.ss-go') === 'コピー中…' && await E(() => document.querySelector('.ss-go').disabled));
    await click('#sm-overlay .sm-close'); await W8(500); await E(() => window.__go()); await W8(400);
    ok('読んでいる間に閉じたら写らない', before === await db() && !(await E(() => App.SetPick._busy)));
    await E(() => { window.db.ref = window.__ref; __fakeDb.ref('.info/connected').set(false); });
    await go('総集編'); await click('.ss-go'); await W8(400);
    ok('切れている時は送らない', before === await db() && /通信が切れています/.test(await toast()), await toast());
    await E(() => __fakeDb.ref('.info/connected').set(true));
    await click('.ss-go'); await E(() => document.querySelector('.ss-go').click()); await W8(500);
    ok('つながったら写る・2回押しても1回', Object.keys(await get('saved_sets/S/d1/questions')).length === 5, (await toast()) + JSON.stringify(Object.values(await get('saved_sets/S/d1/questions')).map(x => x && x.q)));
    // 同じ部屋で次のセットを選んでいる間は出さない
    await E(() => { App.State.reuseRoomId = 'R'; App.Dashboard.runFilter(); });
    ok('次のセットを選ぶ時は「選択」なし', !(await text('.sp-pick')) && !!(await text('.ds-order')));
    await ctx.close();
    return out;
  }));
  console.log(res.flat().join('\n'));
  console.log(res.flat().some(x => x.startsWith('NG')) ? 'NG' : 'set pick all ok');
  await b.close();
})();
