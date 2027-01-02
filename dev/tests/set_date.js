// 確認用: 新しいセットの一覧に日付が出て、新しい順に並ぶ。フォルダの中から続けて作った2つ目も同じフォルダへ（2027-01-02 持ち主「なおして」）
//   日付の無い前のセットには、日付を作らない（一番下。中身に作った日があれば、それを一覧に写す）
const { launch, open } = require('./open_lib.js');
(async () => {
  const b = await launch(), p = await open(b, 1280, 800), bad = [], ok = (t, c, x) => { if (!c) bad.push(`${t} ${JSON.stringify(x)}`); };
  const DAY = 86400000;
  await p.evaluate((DAY) => {
    App.State.currentShowId = 'S'; localStorage.setItem('qc_meta_bf1_S', '1');
    const mk = (k, title, createdAt, metaDate) => { const s = { title, folder: '検証', ...(createdAt ? { createdAt } : {}), config: { mode: 'normal' }, questions: [{ type: 'free_written', q: 'Q', correct: ['A'] }] }, m = App.Dashboard.buildSetMeta(s); if (!metaDate) delete m.createdAt; __fakeDb.ref('saved_sets/S/' + k).set(s); __fakeDb.ref('saved_sets_meta/S/' + k).set(m); };
    const now = Date.now(); mk('a1', '三日前', now - 3 * DAY, true); mk('a2', '一覧に日付なし', now - DAY, false); mk('a0', '日付のない前のセット', 0, false);
  }, DAY);
  const list = async () => { await p.evaluate(() => App.Dashboard.openSavedItems()); await p.waitForTimeout(1300); await p.evaluate(() => { App.Dashboard._folder = '検証'; App.Dashboard.runFilter(); }); await p.waitForTimeout(300); return p.evaluate(() => [...document.querySelectorAll('#dash-set-list .dash-list-item')].map(e => [e.querySelector('.item-title').textContent, (e.querySelector('.item-meta').textContent.match(/\d{4}\/\d+\/\d+/) || [''])[0]])); };
  const day = (ms) => p.evaluate((t) => new Date(t).toLocaleDateString('ja-JP'), ms), now = Date.now();
  let l = await list();
  ok('前のセットの並び', l.map(x => x[0]).join() === '一覧に日付なし,三日前,日付のない前のセット', l);
  ok('中身にある日付を写す', l[0] && l[0][1] === await day(now - DAY), l[0]);
  ok('日付を作らない', l[2] && l[2][1] === '' && await p.evaluate(() => !('createdAt' in __fakeDb._get('saved_sets/S/a0')) && !('createdAt' in __fakeDb._get('saved_sets_meta/S/a0'))), l[2]);
  // フォルダの中の「問題を作る」から1つ目 → 形式選びへ戻って2つ目
  await p.evaluate(() => { App.Dashboard._folder = '検証'; App.Dashboard.runFilter(); document.querySelector('#sv-bar .sv-make').click(); }); await p.waitForTimeout(800);
  const make = async (title) => {
    await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
    await p.evaluate((t) => { App.Data.createdQuestions = [{ type: 'free_written', q: t, correct: ['こたえ'], points: 1 }]; App.Creator.editingTitle = t; App.Creator.save(); }, title); await p.waitForTimeout(900);
    await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(900);
    return p.evaluate((t) => { const f = (r) => Object.values(__fakeDb._get(r)).find(x => x.title === t) || {}; const s = f('saved_sets/S'), m = f('saved_sets_meta/S'); return [s.folder || '', m.folder || '', typeof s.createdAt, typeof m.createdAt]; }, title);
  };
  const one = await make('一つ目'); ok('1つ目', one.join() === '検証,検証,number,number', one);
  await p.evaluate(() => App.Ui.showView(App.Ui.views.selectType)); await p.waitForTimeout(400);
  const two = await make('二つ目'); ok('続けて作った2つ目', two.join() === '検証,検証,number,number', two);
  l = await list();
  ok('新しい順', l.map(x => x[0]).join() === '二つ目,一つ目,一覧に日付なし,三日前,日付のない前のセット', l);
  ok('今日の日付', l[0] && l[0][1] === await day(Date.now()), l[0]);
  // メニューから作る時は、フォルダに入れない
  await p.evaluate(() => { App.Dashboard.enter(); document.getElementById('menu-btn-create').click(); }); await p.waitForTimeout(700);
  const top = await make('メニューから'); ok('メニューから', top.join() === ',,number,number', top);
  // 日付の無いセットを直して保存しても、今日の日付にしない
  await p.evaluate(() => { const s = __fakeDb._get('saved_sets/S/a0'); App.Creator.loadSet('a0', JSON.parse(JSON.stringify(s))); }); await p.waitForTimeout(900);
  await p.evaluate(() => App.Creator.save()); await p.waitForTimeout(900);
  ok('直した後も日付を作らない', await p.evaluate(() => { const r = App.Dashboard.setsData.find(x => x.key === 'a0'); return !r.createdAt && !__fakeDb._get('saved_sets/S/a0').createdAt; }));
  await b.close();
  console.log(bad.length ? bad.map(x => 'NG ' + x).join('\n') : 'set date ok'); process.exit(bad.length ? 1 : 0);
})();
