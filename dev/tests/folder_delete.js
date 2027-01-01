// 確認用: フォルダを中のセットごと削除（2026-12-31 持ち主「フォルダごと削除とかしたいな。中の問題セットもきえますよ？的なポップアップ」）
//   確かめのシート（数・公開中）・やめる・全部消える・ほかは残る・元に戻す・フォルダだけ・左へずらす・別の端末で足した物・書き込みの失敗・通信切れ
//   「選択」した物をまとめて削除（2027-01-01 持ち主「選択したら、削除もあってもいいと思う」）: フォルダをまたいで選ぶ・やめる・2度押し・別の端末・失敗・通信切れ・元に戻す
//   1つずつ・フォルダごと・まとめて・まとめてコピーの取り消しで、消える場所が同じか（どこかに残ったら落ちる）
//   結果の文字を出す。SHOT=フォルダ で写真
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const APP = 'file://' + path.join(ROOT, 'index.html');
const SHOT = process.env.SHOT;
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const seed = () => {
  App.State.currentShowId = 'U1';
  localStorage.setItem('qc_meta_bf1_U1', '1');
  const now = 1798000000000, q = [{ type: 'choice', q: '北海道の道庁所在地は？', c: ['札幌', '函館'], correct: [0] }];
  const S = (title, folder, i, x) => ({ title, ...(folder ? { folder } : {}), createdAt: now - i * 60000, config: { mode: 'normal' }, questions: q, ...x });
  const sets = {
    a: S('都道府県クイズ', '2026年年末クイズ用', 0, { isPublic: true, publishInfo: { author: 'ますき' } }), b: S('早押しの部', '2026年年末クイズ用', 1),
    c: S('予選の10問', '2026年年末クイズ用›予選', 2), d: S('フォルダなし', '', 3), e: S('練習1', '練習', 4),
    f: S('名前が似たフォルダ', '2026年年末クイズ用2', 5), g: S('一番上の公開中', '', 6, { isPublic: true }),
  };
  const meta = {}; Object.entries(sets).forEach(([k, s]) => { meta[k] = App.Dashboard.buildSetMeta(s); if (s.isPublic) meta[k].isPublic = true; });
  const db = window.__fakeDb;
  db.ref('/').set(null);
  db.ref('saved_sets/U1').set(sets); db.ref('saved_sets_meta/U1').set(meta);
  db.ref('saved_programs/U1').set({ p1: { title: '年末の番組', createdAt: now, playlist: [{ type: 'single', sourceKey: 'b', title: '早押しの部', questions: q }] } });
  ['a', 'g'].forEach(k => { db.ref(`public_sets/U1_${k}`).set({ owner: 'U1', set: { title: k }, updatedAt: 1 }); db.ref(`public_sets_meta/U1_${k}`).set({ owner: 'U1', title: k, updatedAt: 1, plays: 3 }); });
};
(async () => {
  // 消す所は host_core.js の _drop だけ（ほかの所で中身だけ・一覧だけ消すと、食い違う）
  const src = fs.readdirSync(ROOT).filter(f => f.endsWith('.js') && f !== 'auth.js'); // auth.js は、前の大文字の場所から移す時だけ
  const direct = src.flatMap(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n').map((l, i) => [f, i + 1, l]))
    .filter(([, , l]) => /`(saved_sets|saved_sets_meta|public_sets|public_sets_meta|saved_programs)\/\$\{[^}]*\}(\/\$\{[^}]*\})?`\)\.(remove\(|set\(null)/.test(l)).map(x => x.slice(0, 2).join(':'));
  const bad = direct.length ? [`ほかの所で消している: ${direct.join(' ')}`] : [];
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  await Promise.all([[390, 844], [375, 667], [1280, 800]].map(async ([W, H]) => {
    const mob = W < 768;
    const ok = (name, v, more) => { if (!v) bad.push(`${W} ${name} → ${more === undefined ? v : more}`); };
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mob, hasTouch: mob, deviceScaleFactor: SHOT ? 2 : 1 });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const p = await ctx.newPage();
    p.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(900);
    const E = (f, a) => p.evaluate(f, a), W8 = (ms) => p.waitForTimeout(ms);
    const shot = async (n) => { if (SHOT) { await W8(400); await p.screenshot({ path: `${SHOT}/${n}-${W}.png` }); } };
    const start = async (folder) => {
      await E(() => { document.querySelectorAll('.qd-ov, #item-menu-modal').forEach(x => x.remove()); }); await E(seed);
      await E((f) => { const D = App.Dashboard; D.setsData = null; D._folder = f || null; D.openSavedItems(); }, folder); await W8(350);
    };
    const all = () => E(() => { // 置き場所の全部（中身つき）を平らに
      const o = {}; ['saved_sets', 'saved_sets_meta', 'saved_programs'].forEach(r => Object.entries(__fakeDb._get(`${r}/U1`) || {}).forEach(([k, v]) => { if (v) o[`${r}/${k}`] = JSON.stringify(v, Object.keys(JSON.parse(JSON.stringify(v))).sort()) + JSON.stringify(v).length; }));
      ['public_sets', 'public_sets_meta'].forEach(r => Object.entries(__fakeDb._get(r) || {}).forEach(([k, v]) => { if (v) o[`${r}/${k}`] = JSON.stringify(v).length; }));
      return o;
    });
    const keysOf = (o, ks) => Object.keys(o).filter(x => ks.some(k => x.endsWith('/' + k) || x.endsWith('_' + k)) && !x.startsWith('saved_programs'));
    const same = (x, y, but = []) => { const ks = new Set([...Object.keys(x), ...Object.keys(y)]); return [...ks].filter(k => x[k] !== y[k] && !but.some(s => k.startsWith(s))).join(','); };
    const text = (s) => E((s) => { const x = [...document.querySelectorAll(s)].filter(e => e.getClientRects().length && !e.closest('.sh-out')).pop(); return x ? x.innerText.replace(/\s*\n\s*/g, ' / ') : ''; }, s);
    const tap = async (l) => { ok(`「${l}」がある`, await E((l) => { const x = [...document.querySelectorAll('button')].filter(x => x.offsetParent && !x.closest('.sh-out') && x.textContent.trim() === l).pop(); if (x) x.click(); return !!x; }, l)); await W8(450); };
    const rows = () => E(() => [...document.querySelectorAll('#dash-set-list :is(.df-name, .item-title)')].map(e => e.textContent).join(','));
    const menu = async (l) => { await E(() => document.querySelector('#sv-bar .sv-more').click()); await W8(450); await tap(l); }; // 下の帯の「…」の中
    const title = () => text('#saved-items-view .view-header h3');
    const F = '2026年年末クイズ用', IN = ['a', 'b', 'c'];
    const undo = async () => { await E(() => document.querySelector('#sv-undo button').click()); await W8(450); };

    // 確かめのシート → やめる
    await start(F);
    const before = await all();
    await shot('1-フォルダの中');
    await menu('フォルダを削除');
    ok('確かめの文', await text('.qd-box') === `「${F}」を削除 / 中のフォルダ1つ・3セットも消えます / 「みんなのセット」からも1セット消えます / フォルダと3セットを削除 / フォルダだけ削除（セットは残す） / やめる`, await text('.qd-box'));
    ok('ボタンの字が切れない', await E(() => [...document.querySelectorAll('.qd-box *')].every(e => e.scrollWidth <= e.clientWidth + 1 || getComputedStyle(e).display === 'inline')));
    ok('確かめの文が途中で折れない', await E(() => { const m = document.querySelector('.qd-msg'); return Math.round(m.getBoundingClientRect().height / parseFloat(getComputedStyle(m).lineHeight)) === 2; }));
    await shot('2-確かめ');
    await tap('やめる');
    ok('やめる: 何も変わらない', !same(before, await all()), same(before, await all()));

    // 全部消す: 中の3セットが、どこにも残らない。ほかは番組も含めて前のまま。書き込みは1回
    await menu('フォルダを削除'); await E(() => { window.__fakeDbLog = []; });
    await tap('フォルダと3セットを削除');
    let now = await all();
    ok('中のセットが残っていない', !keysOf(now, IN).length, keysOf(now, IN).join());
    ok('ほかは前のまま', !same(before, now, keysOf(before, IN)), same(before, now, keysOf(before, IN)));
    ok('1回の書き込み', await E(() => __fakeDbLog.length === 1 && __fakeDbLog[0].keys.length === 8), await E(() => JSON.stringify(__fakeDbLog)));
    ok('1つ上へ', await title() === '保存したセット' && await rows() === '2026年年末クイズ用2,練習,フォルダなし,一番上の公開中,年末の番組', `${await title()} ${await rows()}`);
    ok('帯', /^3セットを削除.*元に戻す$/.test(await text('#sv-undo')), await text('#sv-undo'));
    await shot('3-消した後');
    await undo(); now = await all();
    ok('元に戻す: 遊ばれた回数のほかは前のまま', !same(before, now, ['public_sets_meta/U1_a']) && !!now['public_sets_meta/U1_a'], same(before, now));
    ok('元に戻す: 見ていたフォルダへ', await title() === F && await rows() === '予選,都道府県クイズ,早押しの部', `${await title()} ${await rows()}`);

    // フォルダだけ: セットは1つ上へ（中のフォルダは残る）
    await menu('フォルダを削除'); await tap('フォルダだけ削除（セットは残す）');
    ok('フォルダだけ', await E(() => ['a', 'b', 'c', 'f'].map(k => ['saved_sets', 'saved_sets_meta'].map(r => __fakeDb._get(`${r}/U1/${k}/folder`) || '-').join('=')).join()) === '-=-,-=-,予選=予選,2026年年末クイズ用2=2026年年末クイズ用2' && await title() === '保存したセット', await title());

    // 一覧から左へずらして「削除」→ 同じシート。やめると行が閉じる
    if (mob) {
      await start();
      const swipe = async () => {
        const y = await E((F) => { const r = [...document.querySelectorAll('.dash-folder')].find(e => e.querySelector('.df-name').textContent === F).getBoundingClientRect(); return r.top + r.height / 2; }, F);
        const cdp = await ctx.newCDPSession(p), t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x ? [{ x, y }] : [] });
        await t('touchStart', 330); for (const x of [300, 260, 220, 190]) { await t('touchMove', x); await W8(16); } await t('touchEnd'); await W8(350);
      };
      await swipe();
      ok('ずらしても中に入らない', await title() === '保存したセット' && await E(() => document.querySelectorAll('.dash-folder.item-open').length) === 1);
      await shot('4-左へずらす');
      await E(() => document.querySelector('.dash-folder.item-open .item-del').click()); await W8(450);
      ok('ずらした後も同じシート', /中のフォルダ1つ・3セットも消えます/.test(await text('.qd-box')), await text('.qd-box'));
      await shot('5-一覧から');
      await tap('やめる');
      ok('やめると行が閉じる', await E(() => !document.querySelector('.item-open')) && !same(before, await all()));
    }
    // 公開中が無く、中のフォルダも無い時は1行だけ。何個か選んでいる間は「削除」を出さず、行も動かない
    await start('練習'); await menu('フォルダを削除');
    ok('短い文', await text('.qd-msg') === '中の1セットも消えます', await text('.qd-msg')); await tap('やめる');
    await start(); const pos = () => E(() => [...document.querySelectorAll('.dash-folder > .item-slide > *')].map(e => { const r = e.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)}`; }).join(' '));
    const p0 = await pos(); await E(() => App.SetPick.toggle()); await W8(150);
    ok('選んでいる間', p0 === await pos() && await E(() => !document.querySelector('.dash-folder .item-del')), await pos()); await E(() => App.SetPick.toggle());

    // 別の端末: 開いた後に足した物は数に入る。確かめの後に足した物は消えない（フォルダも残る）
    const add = (k) => E(([k, f]) => { const s = { title: k, folder: f, createdAt: 1, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }; __fakeDb.ref(`saved_sets/U1/${k}`).set(s); __fakeDb.ref(`saved_sets_meta/U1/${k}`).set({ title: k, folder: f, qCount: 1 }); }, [k, F]);
    await start(F); await add('x1'); await menu('フォルダを削除');
    ok('足した物も数に', /4セットも消えます/.test(await text('.qd-msg')), await text('.qd-msg'));
    await add('x2'); await tap('フォルダと4セットを削除'); now = await all();
    ok('数に入れた物だけ消える', !keysOf(now, IN.concat('x1')).length && keysOf(now, ['x2']).length === 2 && await title() === '保存したセット' && /2026年年末クイズ用,/.test(await rows()), await rows());

    // 書き込みの失敗: 何も消えない。戻す時の失敗: もう一度押すと戻る
    const breakDb = () => E(() => { const db = window.db, ref = db.ref; db.ref = function (x) { const r = ref.apply(this, arguments); if (!x) r.update = () => Promise.reject(new Error('PERMISSION_DENIED')); return r; }; window.__fix = () => { db.ref = ref; }; });
    await start(F); await breakDb(); await menu('フォルダを削除'); await tap('フォルダと3セットを削除');
    ok('失敗: 何も消えない', !same(before, await all()) && await rows() === '予選,都道府県クイズ,早押しの部' && /削除できませんでした/.test(await E(() => document.getElementById('toast-container').textContent)), await rows());
    await E(() => __fix()); await menu('フォルダを削除'); await tap('フォルダと3セットを削除');
    await breakDb(); await undo(); ok('戻す失敗: 帯が残る', /3件がまだ消えたまま/.test(await text('#sv-undo')), await text('#sv-undo'));
    await E(() => __fix()); await undo(); ok('もう一度で戻る', !same(before, await all(), ['public_sets_meta/U1_a']), same(before, await all()));
    // 大きい時は分けて戻す（1セットは分けない）
    await menu('フォルダを削除'); await tap('フォルダと3セットを削除'); await E(() => { App.Dashboard.PUT_MAX = 10; __fakeDbLog = []; }); await undo();
    ok('分けて戻す', !same(before, await all(), ['public_sets_meta/U1_a']) && await E(() => __fakeDbLog.map(x => x.keys.length).join()) === '4,2,2', await E(() => JSON.stringify(__fakeDbLog)));
    // 通信切れ
    await start(F); await E(() => __fakeDb.ref('.info/connected').set(false)); await menu('フォルダを削除');
    ok('通信切れ', !(await text('.qd-box')) && /通信が切れています/.test(await E(() => document.getElementById('toast-container').textContent)));
    await E(() => __fakeDb.ref('.info/connected').set(null));

    // 「選択」した物をまとめて: フォルダをまたいで選んだ分も。やめると選んだまま、消すと全部の場所から1回で、元に戻すで全部
    const names = { a: '都道府県クイズ', b: '早押しの部', d: 'フォルダなし', e: '練習1', g: '一番上の公開中' };
    const pickUp = async (ks) => { for (const k of ks) await E((t) => [...document.querySelectorAll('#dash-set-list .dash-list-item')].find(x => x.querySelector('.item-title').textContent === t).click(), names[k]); };
    const pickBtn = () => E(() => document.querySelector('#saved-items-view .sp-pick').click());
    const del = () => E(() => document.querySelector('#sv-bar .sp-del').click());
    const toast = () => E(() => document.getElementById('toast-container').textContent);
    const clean = () => E(() => { document.getElementById('toast-container').textContent = ''; });
    await start(F); await pickBtn(); await pickUp(['a', 'b']);
    await E(() => document.querySelector('#saved-items-view .header-back-btn').click()); await W8(250); await pickUp(['g']);
    await del(); await del(); await W8(450);
    ok('まとめて: 確かめ', await text('.qd-box') === '3セットを削除 / 本当に削除しますか？ / 「みんなのセット」からも2セット消えます / やめる / 削除する', await text('.qd-box'));
    ok('まとめて: 2度押しても窓は1つ', await E(() => document.querySelectorAll('.qd-ov:not(.sh-out)').length) === 1);
    ok('まとめて: 続けて押しただけで決まらない', await E(() => { const o = [...document.querySelectorAll('.qd-ok')].pop().getBoundingClientRect(), d = document.querySelector('#sv-bar .sp-del').getBoundingClientRect(); return o.bottom <= d.top || o.top >= d.bottom || o.right <= d.left || o.left >= d.right; }));
    await shot('6-まとめて-確かめ');
    await tap('やめる');
    ok('まとめて: やめると選んだまま', !same(before, await all()) && await text('.sp-n') === '3セット・3問', await text('.sp-n'));
    await del(); await W8(450); await E(() => { window.__fakeDbLog = []; }); await tap('削除する'); now = await all();
    ok('まとめて: どこにも残らない', !keysOf(now, ['a', 'b', 'g']).length && !same(before, now, keysOf(before, ['a', 'b', 'g'])), keysOf(now, ['a', 'b', 'g']).join());
    ok('まとめて: 1回の書き込み', await E(() => __fakeDbLog.length === 1 && __fakeDbLog[0].keys.length === 10), await E(() => JSON.stringify(__fakeDbLog)));
    ok('まとめて: 消したら選ぶのを終える', await E(() => !App.SetPick.on) && await title() === '保存したセット' && /^3セットを削除.*元に戻す$/.test(await text('#sv-undo')), await text('#sv-undo'));
    await shot('7-まとめて-消した後');
    await undo(); ok('まとめて: 元に戻す', !same(before, await all(), ['public_sets_meta/']), same(before, await all(), ['public_sets_meta/']));
    // フォルダの中の全部を選んで消すと1つ上へ、戻すと元のフォルダへ
    await start('練習'); await pickBtn(); await pickUp(['e']); await del(); await W8(450);
    ok('まとめて: 1つだけ', await text('.qd-box') === '1セットを削除 / 本当に削除しますか？ / やめる / 削除する', await text('.qd-box')); await tap('削除する');
    ok('まとめて: 空になったら1つ上へ', await title() === '保存したセット' && !/練習/.test(await rows()), `${await title()} ${await rows()}`);
    await undo(); ok('まとめて: 戻すと元のフォルダへ', await title() === '練習' && !same(before, await all()), await title());
    // 書き込みの失敗・通信切れ: 何も消えず、選んだまま
    await start(); await pickBtn(); await pickUp(['d', 'g']); await clean(); await breakDb(); await del(); await W8(450); await tap('削除する');
    ok('まとめて: 失敗', !same(before, await all()) && await text('.sp-n') === '2セット・2問' && /削除できませんでした/.test(await toast()), `${await text('.sp-n')} ${await toast()}`);
    await E(() => __fix()); await clean(); await E(() => __fakeDb.ref('.info/connected').set(false)); await del(); await W8(450);
    ok('まとめて: 通信切れ', !(await text('.qd-box')) && await text('.sp-n') === '2セット・2問' && /通信が切れています/.test(await toast()), await toast());
    // 聞いている間に切れた時も、あとで消えたりしない
    await E(() => __fakeDb.ref('.info/connected').set(null)); await clean(); await del(); await W8(450); await E(() => __fakeDb.ref('.info/connected').set(false)); await tap('削除する');
    ok('まとめて: 聞いている間に切れた', !same(before, await all()) && /通信が切れています/.test(await toast()), await toast());
    await E(() => __fakeDb.ref('.info/connected').set(null));
    // 別の端末で先に消えていた分は、数に入れない
    await E(() => ['saved_sets', 'saved_sets_meta'].forEach(r => __fakeDb.ref(`${r}/U1/d`).set(null))); await del(); await W8(450);
    ok('まとめて: 数は今の一覧から', /^1セットを削除/.test(await text('.qd-box')), await text('.qd-box')); await tap('やめる');

    // 1つずつ: 公開中はメニューからでもずらしてでも確かめ、消える場所はフォルダごとと同じ。フォルダの最後の1つを消すと1つ上へ、戻すと元の所へ
    await start(); E(() => { App.Dashboard.delWithUndo('saved_sets', 'g'); }); await W8(450);
    ok('公開中の1つ', await text('.qd-msg') === '本当に削除しますか？ / 「みんなのセット」からも消えます', await text('.qd-msg'));
    await tap('削除する'); now = await all();
    ok('公開中の1つ: どこにも残らない', !keysOf(now, ['g']).length && !same(before, now, keysOf(before, ['g'])), keysOf(now, ['g']).join());
    await undo(); ok('公開中の1つ: 戻る', !same(before, await all(), ['public_sets_meta/U1_g']));
    await start('練習'); await E(() => App.Dashboard.delWithUndo('saved_sets', 'e')); await W8(350);
    ok('最後の1つ: 1つ上へ', await title() === '保存したセット' && !keysOf(await all(), ['e']).length, await title());
    await undo(); ok('最後の1つ: 戻す', await title() === '練習' && !same(before, await all()), await title());
    await start(); await E(() => App.Dashboard.delWithUndo('saved_programs', 'p1')); await W8(350);
    ok('番組', same(before, await all()) === 'saved_programs/p1', same(before, await all())); await undo(); ok('番組: 戻す', !same(before, await all()));
    // 無くなったフォルダを覚えていても、空のフォルダは開かない
    await start('もう無い›フォルダ'); ok('無いフォルダ', await title() === '保存したセット', await title());
    await ctx.close();
  }));
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `folder delete NG ${bad.length}` : 'folder delete ok');
  if (bad.length) process.exit(1);
})();
