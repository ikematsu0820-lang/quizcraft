// 見張り: 保存したセットの一覧の上と下（2027-01-01 持ち主「案c」「問題を作成以外は…のなか」「セットを選択するときも位置は共通してる方が混乱しづらい」）
//   ・一番上・フォルダの中・フォルダの中のフォルダ・選ぶ前と後で、「選択」⇄「やめる」と下の帯が同じ場所
//   ・スマホでは「選択」「やめる」が問題一覧（#cs-screen .cs-pickbtn）と同じ場所・同じ大きさの字
//   ・見出しのすぐ下から一覧が始まる（上に操作の段を足さない）。長い名前でも「選択」を押し出さない
//   ・「…」の中の並び。同じ部屋で次のセットを選んでいる間は並び順だけ
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const LONG = '2026年の年末にみんなで集まってやるクイズ大会で使うセット';
const seed = (LONG) => {
  App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1'); localStorage.setItem('qc_set_sort', 'name');
  const sets = {}, meta = {};
  [['一', ''], ['二', ''], ['三', LONG], ['四', LONG], ['五', LONG + '›予選']].forEach(([t, f], i) => {
    sets['k' + i] = { title: t, createdAt: 1798000000000 - i, config: { mode: 'normal' }, questions: [{ type: 'free_oral', q: 'Q1', correct: ['A'] }, { type: 'free_oral', q: 'Q2', correct: ['B'] }], ...(f ? { folder: f } : {}) };
    meta['k' + i] = App.Dashboard.buildSetMeta(sets['k' + i]);
  });
  __fakeDb.ref('saved_sets/S').set(sets); __fakeDb.ref('saved_sets_meta/S').set(meta);
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const bad = [];
  await Promise.all([[390, 844], [375, 667], [1280, 800]].map(async ([W, H]) => {
    const mob = W < 768, eq = (name, a, b) => { if (JSON.stringify(a) !== JSON.stringify(b)) bad.push(`${W} ${name}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`); };
    const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mob, hasTouch: mob });
    await ctx.addInitScript({ path: FAKEFB });
    const p = await ctx.newPage(); p.on('pageerror', e => console.log('ERR', W, e.message));
    await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await p.goto(APP); await p.waitForTimeout(800); await p.evaluate(seed, LONG);
    await p.evaluate(() => App.Dashboard.openSavedItems()); await p.waitForTimeout(900);
    const rect = (s) => p.evaluate((s) => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(x => Math.round(x * 10) / 10).concat(getComputedStyle(e).fontSize, e.textContent.trim()); }, s);
    const box = async (s) => (await rect(s)).slice(0, 4);
    const go = async (f) => { await p.evaluate((f) => { App.Dashboard._folder = f || null; App.Dashboard.runFilter(); }, f); await p.waitForTimeout(150); };
    const flip = async () => { await p.evaluate(() => document.querySelector('#saved-items-view .sp-pick').click()); await p.waitForTimeout(150); };
    const menu = async () => { await p.evaluate(() => document.querySelector('#sv-bar .sv-more').click()); await p.waitForTimeout(400); const t = await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal .im-group')].map(g => [...g.children].map(r => r.querySelector('span').textContent + (r.querySelector('.im-note') ? `(${r.querySelector('.im-note').textContent})` : '')).join()).join(' / ')); await p.keyboard.press('Escape'); await p.waitForTimeout(350); return t; };
    const seen = {};
    for (const [n, f] of [['一番上', ''], ['フォルダ', LONG], ['中のフォルダ', LONG + '›予選']]) {
      await go(f);
      const off = await rect('.sp-pick'), bar = await box('#sv-bar'), make = await rect('.sv-make');
      eq(n + ' 名前', [off[5], make[5]], ['選択', '問題を作る']);
      const g = await p.evaluate(() => [document.querySelector('#dash-set-list').getBoundingClientRect().top - document.querySelector('#saved-items-view .view-header').getBoundingClientRect().bottom, document.querySelector('#saved-items-view .view-body').children.length, document.documentElement.scrollWidth - innerWidth]);
      if (g[0] > 8 || g[1] !== 1) bad.push(`${W} ${n}: 見出しと一覧の間に物がある ${g}`);
      if (g[2] > 0) bad.push(`${W} ${n}: 横に ${g[2]}px はみ出す`);
      await flip();
      const on = await rect('.sp-pick'), barOn = await box('#sv-bar');
      eq(n + ' やめる', on[5], 'やめる'); eq(n + ' 帯の場所（選ぶ前・後）', bar, barOn); eq(n + ' 右の端と高さ（選ぶ前・後）', off.slice(1, 4), on.slice(1, 4));
      await flip();
      if (!seen.off) Object.assign(seen, { off, on, bar });
      eq(n + ' 「選択」の場所', off, seen.off); eq(n + ' 「やめる」の場所', on, seen.on); eq(n + ' 帯の場所', bar, seen.bar);
    }
    await go(''); eq('「…」一番上', await menu(), '並び順(名前順),フォルダを作る');
    await go(LONG); eq('「…」フォルダ', await menu(), '並び順(名前順),フォルダを作る / 名前を変える,フォルダを移す / フォルダを削除');
    await go(LONG + '›予選'); eq('「…」1セットだけ', await menu(), 'フォルダを作る / 名前を変える,フォルダを移す / フォルダを削除');
    await go(LONG); await p.screenshot({ path: `${OUT}/saved-top-${W}.png` });
    // 同じ部屋で次のセットを選んでいる間
    await p.evaluate(() => { App.State.reuseRoomId = 'R'; App.Dashboard.runFilter(); });
    eq('同じ部屋で次へ', await p.evaluate(() => [document.querySelector('.sp-pick').offsetParent === null, document.getElementById('sv-bar').textContent]), [true, '並び順名前順']);
    await p.evaluate(() => { App.State.reuseRoomId = null; App.Dashboard.runFilter(); });
    if (mob) {
      await p.evaluate(() => App.Creator.loadSet('k0', JSON.parse(JSON.stringify(__fakeDb._get('saved_sets/S/k0'))))); await p.waitForTimeout(900);
      eq('問題一覧の「選択」と同じ', await rect('#cs-screen .cs-pickbtn'), seen.off);
      await p.evaluate(() => document.querySelector('#cs-screen .cs-pickbtn').click()); await p.waitForTimeout(200);
      eq('問題一覧の「やめる」と同じ', await rect('#cs-screen .cs-pickbtn'), seen.on);
    }
    await ctx.close();
  }));
  await b.close();
  console.log(bad.length ? 'NG ' + bad.join('\nNG ') : 'saved top ok');
  if (bad.length) process.exit(1);
})();
