// 確認用: 保存したセットの一覧で何個か選び、まとめてフォルダへ（set_pick.js。2026-12-31 持ち主）。まとめて削除は folder_delete.js
//   選んでも行が動かない・番組は選べない・フォルダを移っても選んだまま・まとめてフォルダへ。
//   「別のセットへ」はセットの中の問題一覧だけにあって、この一覧には無い（2027-01-01 持ち主「セットの中に入ってからの話かな」）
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

    // 何個か選ぶボタンの名前は、問題一覧でも保存したセットの一覧でも同じ（2026-12-31 持ち主「選ぶを選択にして欲しいな」。set_send.js pickWord）
    await start();
    const names = [await text('#saved-items-view .sp-pick')], qPick = mob ? '#cs-screen .cs-pickbtn' : '#cp-pick';
    await E(() => App.Creator.loadSet('a1', JSON.parse(JSON.stringify(__fakeDb._get('saved_sets/S/a1'))))); await W8(700);
    names.push(await text(qPick)); await click(qPick); await W8(150); names.push(await text(qPick));
    await click(mob ? '#cs-screen .cs-card .cs-card-in' : '#cp-left .cp-qrow'); await W8(150);
    const sends = () => E(() => [...document.querySelectorAll('button')].filter(x => x.offsetParent && getComputedStyle(x).visibility !== 'hidden' && /別のセットへ/.test(x.textContent)).length);
    ok('セットの中の問題一覧には「別のセットへ」', await sends() === 1, await sends());
    // 下の2つのボタン: まだ0個の間は薄いまま見えていて、選ぶと押せる。一覧が違っても並び・場所・色・薄さが同じ（2027-01-01 持ち主「選択したら、削除もあってもいい」）
    const btns = async (a, b) => { await W8(350); return E((ss) => ss.map(s => { const x = document.querySelector(s), c = getComputedStyle(x), r = x.getBoundingClientRect(); return [x.disabled, c.visibility, c.opacity, c.backgroundColor, c.color, c.fontSize, c.fontWeight, ...[r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10)].join(' '); }).join(' | '), [a, b]); }; // 薄さは0.2秒かけて変わる
    const qBtns = mob ? ['#cs-screen .cs-send', '#cs-screen .cs-pickdel'] : ['#cp-send', '#cp-pickdel'];
    const q1 = await btns(...qBtns);
    await click(mob ? '#cs-screen .cs-card .cs-card-in' : '#cp-left .cp-qrow'); await W8(150);
    const q0 = await btns(...qBtns);
    ok('問題一覧: 0問では薄く、選ぶと押せる', /^true visible 0.35 .* \| true visible 0.35 /.test(q0) && /^false visible 1 .* \| false visible 1 /.test(q1), `${q0} / ${q1}`);
    await click(qPick);
    ok('ボタンの名前はどの一覧でも「選択」⇄「やめる」', names.join() === '選択,選択,やめる', names.join());

    // 選ぶ: 行は動かない
    await start();
    const p0 = await pos();
    await click('#saved-items-view .sp-pick'); await W8(150);
    ok('選んでも行は同じ場所', p0 === await pos(), await pos());
    const s0 = await btns('#sv-bar .sp-fold', '#sv-bar .sp-del');
    ok('0個では薄いまま見せる', /^true visible 0.35 .* \| true visible 0.35 /.test(s0), s0);
    await E(() => document.querySelectorAll('#sv-bar button').forEach(x => x.click())); await W8(200);
    ok('0個では押しても何も出ない', !(await text('.qd-box')));
    await tap('早押し②'); await tap('早押し①');
    ok('数', await text('#saved-items-view .sp-n') === '2セット・3問', await text('#saved-items-view .sp-n'));
    ok('選んだ後も行は同じ場所', p0 === await pos());
    ok('ボタンはフォルダと削除', await text('#sv-bar') === 'フォルダに入れる削除' && await sends() === 0, `${await text('#sv-bar')} ${await sends()}`);
    const s1 = await btns('#sv-bar .sp-fold', '#sv-bar .sp-del');
    if (mob) ok('下の帯が問題一覧とぴったり同じ', s0 === q0 && s1 === q1, `\n${s0}\n${q0}\n${s1}\n${q1}`);
    else ok('選ぶと押せる', s1 === s0.replace(/true visible 0.35/g, 'false visible 1'), s1);
    ok('横にはみ出さない', await E(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#saved-items-view .view-header > *, #sv-bar > *')].every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth)));
    await shot('pick');

    // フォルダを移っても残る・形式が違ってもパネルでも同じボタン・番組は選べない
    await tap('早押し②');
    await click('#saved-items-view .header-back-btn'); await W8(200);
    ok('フォルダを移っても選んだまま', await text('#saved-items-view .sp-n') === '1セット・2問', await text('#saved-items-view .sp-n'));
    await tap('たくいつ'); await tap('パネル');
    ok('形式が違ってもボタンは同じ', await text('#sv-bar') === 'フォルダに入れる削除', await text('#sv-bar'));
    await shot('mix');
    await tap('番組1'); ok('番組は選べない', await text('#saved-items-view .sp-n') === '3セット・4問', await text('#saved-items-view .sp-n'));
    // 下まで動かしても、数と「やめる」が見える・最後の行が隠れない
    ok('下へ動かしても上に残る', await E(() => { const y = document.querySelector('#saved-items-view .view-body'); y.scrollTop = 9999; const s = document.querySelector('#saved-items-view .sp-pick').getBoundingClientRect(), l = [...document.querySelectorAll('.dash-list-item')].pop().getBoundingClientRect(); return s.top >= 0 && l.bottom <= document.getElementById('sv-bar').getBoundingClientRect().top + 1; }));
    // まとめてフォルダへ — 入れる所だけが変わり、中身は同じ
    const before = JSON.parse(await db());
    await click('#sv-bar .sp-fold'); await W8(400);
    await E(() => [...document.querySelectorAll('.qd-ov .qd-btn')].find(x => /^早押し/.test(x.textContent)).click()); await W8(400);
    const after = JSON.parse(await db());
    ok('まとめてフォルダへ', ['a1', 'c1', 'p1'].every(k => after[0][k].folder === '早押し' && after[1][k].folder === '早押し') && !(await E(() => App.SetPick.on)));
    ok('中身は変わらない', Object.keys(before[0]).every(k => JSON.stringify(before[0][k].questions) === JSON.stringify(after[0][k].questions)));

    // 同じ部屋で次のセットを選んでいる間は出さない
    await E(() => { App.State.reuseRoomId = 'R'; App.Dashboard.runFilter(); });
    ok('次のセットを選ぶ時は「選択」なし', !(await text('.sp-pick')) && !(await text('#sv-bar .sp-fold')) && !(await text('#sv-bar .sp-del')) && !(await text('#sv-bar .sv-make')));
    await ctx.close();
    return out;
  }));
  console.log(res.flat().join('\n'));
  console.log(res.flat().some(x => x.startsWith('NG')) ? 'NG' : 'set pick all ok');
  await b.close();
})();
