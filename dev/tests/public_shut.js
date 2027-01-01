// 公開の場所（みんなのセット）が読めない・書けない時（2027-01-01 持ち主の写真「削除できませんでした（PERMISSION_DENIED）」）
//   公開していないセットの操作（消す・元に戻す・名前・フォルダ・複製・保存し直し）は、公開の場所に一度も触らない
//   公開中のセットは、写しだけ・自分のセットだけが残る形にならない（断られたら何も変わらず、分かる言葉で出る）
//   公開の場所に触るのは public_sets.js だけ、公開の印を書くのはその marks だけ（ほかで書いたら落ちる）
const path = require('path'); const fs = require('fs');
const ROOT = path.resolve(__dirname, '../..');
const SHOT = process.env.SHOT;
// 画面の中で動かす（DB は dev/fakefb.js、決まりのまねは __fakePub）。戻り値は食い違った所
const inPage = async () => {
  const bad = [], D = App.Dashboard, P = App.PublicSets, db = window.__fakeDb;
  const F = '年末クイズ', wait = (ms) => new Promise(r => setTimeout(r, ms));
  let toasts = [];
  const keep = [App.Ui.showToast, App.Dialog.choose, App.Dialog.confirm, App.Dialog.prompt, P.askInfo];
  App.Ui.showToast = (t) => { toasts.push(String(t)); };
  App.Dialog.choose = async () => 'all'; App.Dialog.confirm = async () => true; App.Dialog.prompt = async () => '新しい名前';
  P.askInfo = async () => ({ author: 'ますき', intro: '', allowCopy: false });
  const q = [{ type: 'choice', q: '北海道の道庁所在地は？', c: ['札幌', '函館'], correct: [0] }];
  const S = (title, folder, x) => ({ title, ...(folder ? { folder } : {}), createdAt: 1, config: { mode: 'normal' }, questions: q, ...x });
  // a・p は公開中（写しあり）。x は印だけで写しが無い（前に公開中のセットを複製した物）。ほかは公開していない
  const start = async (mode) => {
    window.__fakePub = null;
    db.ref('/').set(null);
    const sets = { a: S('公開中', F, { isPublic: true }), p: S('一番上の公開中', '', { isPublic: true }), x: S('印だけ', '', { isPublic: true }), b: S('早押し', '練習'), c: S('予選', '練習›中'), d: S('フォルダなし', '') };
    const meta = Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, { ...D.buildSetMeta(s), ...(s.folder ? { folder: s.folder } : {}), ...(s.isPublic && k !== 'x' ? { isPublic: true } : {}) }]));
    await db.ref('saved_sets/U1').set(sets); await db.ref('saved_sets_meta/U1').set(meta);
    for (const k of ['a', 'p']) { await db.ref(`public_sets/U1_${k}`).set({ owner: 'U1', set: { title: '前' }, updatedAt: 1 }); await db.ref(`public_sets_meta/U1_${k}`).set({ owner: 'U1', title: '前', updatedAt: 1, plays: 3 }); }
    App.State.currentShowId = 'U1';
    D.setsData = Object.keys(meta).map(k => ({ ...meta[k], key: k })); D.progsData = []; D.itemCache = Object.fromEntries(D.setsData.map(s => [s.key, s])); D._folder = null;
    window.__fakePub = mode; window.__fakeDenied = []; window.__fakeDbLog = []; toasts = [];
  };
  const all = () => JSON.stringify(db._get('/'));
  const at = (p) => { const v = db._get(p); return v === undefined ? null : v; };
  const places = (k) => ['saved_sets/U1/', 'saved_sets_meta/U1/', 'public_sets/U1_', 'public_sets_meta/U1_'].map(r => (at(r + k) ? 1 : 0)).join('');
  const ok = (name, v, more) => { if (!v) bad.push(`${name} → ${more === undefined ? '' : more} ${toasts.join('｜')}`); };
  const undo = async () => { await document.querySelector('#sv-undo button').onclick(); await wait(20); };

  // 1. 決まりが貼られていない: 公開していないセットは何でも普通にでき、公開の場所に触らない
  const free = async (name, run, want) => {
    await start('none'); const before = all();
    try { await run(before); } catch (e) { bad.push(`${name} 止まった: ${e.message}`); }
    await wait(20);
    ok(`公開していない: ${name}`, want(before), all().length);
    ok(`公開していない: ${name} で公開の場所に触らない`, !window.__fakeDenied.length, window.__fakeDenied.join());
    ok(`公開していない: ${name} で失敗が出ない`, !toasts.some(t => /できません|PERMISSION/.test(t)));
  };
  await free('ずらして削除', () => D.delWithUndo('saved_sets', 'd'), () => places('d') === '0000' && places('b') === '1100');
  await free('メニューから削除', () => D.del('saved_sets', 'd'), () => places('d') === '0000');
  await free('フォルダごと削除', () => D.removeFolder('練習'), () => places('b') + places('c') === '00000000' && places('d') === '1100');
  await free('選んでまとめて削除', () => D.removePicked(['b', 'd']), () => places('b') + places('d') === '00000000' && places('c') === '1100');
  await free('削除して元に戻す', async () => { await D.removePicked(['b', 'c', 'd']); ok('消えている', places('c') === '0000'); await undo(); }, (before) => all() === before);
  await free('番組を削除', async () => { await db.ref('saved_programs/U1/g1').set({ title: '番組' }); await D.delWithUndo('saved_programs', 'g1'); }, () => !at('saved_programs/U1/g1'));
  await free('名前を変える', () => D.renameItem('d', 'set'), () => at('saved_sets/U1/d/title') === '新しい名前' && at('saved_sets_meta/U1/d/title') === '新しい名前');
  await free('フォルダに入れる', () => D._setFolders(['d'], F), () => at('saved_sets/U1/d/folder') === F && at('saved_sets_meta/U1/d/folder') === F);
  await free('フォルダの名前・移動', () => D._repath('練習', '特訓'), () => at('saved_sets/U1/c/folder') === '特訓›中' && at('saved_sets_meta/U1/b/folder') === '特訓');
  await free('複製', async () => { D.copySet('d'); await wait(80); }, () => Object.values(at('saved_sets/U1')).some(s => /フォルダなし（コピー）/.test(s.title)));
  await free('保存し直し', () => P.afterSave('d'), (before) => all() === before);
  // 公開中のセットも、フォルダの移動・複製・名前は公開の場所に触らない。複製は公開の印を写さない
  await free('公開中のフォルダ', () => D._setFolders(['a'], '練習'), () => at('saved_sets/U1/a/folder') === '練習');
  await free('公開中の複製', async () => { D.copySet('a'); await wait(80); }, () => Object.values(at('saved_sets/U1')).filter(s => /公開中（コピー）/.test(s.title) && !s.isPublic && !s.publishInfo).length === 1);
  // 公開中かは、画面の一覧でなく今のデータで決める（別の端末で公開をやめていた）
  await free('一覧が古い', async () => {
    window.__fakePub = null; await db.ref().update({ ...P.marks('a', false), 'public_sets/U1_a': null, 'public_sets_meta/U1_a': null }); window.__fakePub = 'none';
    await D.del('saved_sets', 'a');
  }, () => places('a') === '0000');

  // 2. 公開中のセット: 公開の場所に触れない時は、何も変わらない。英語の記号も出さない
  const shut = async (mode, name, run, say) => {
    await start(mode); const before = all();
    try { await run(); } catch (e) { bad.push(`${name} 止まった: ${e.message}`); }
    await wait(20);
    ok(`${mode} ${name}: 何も変わらない`, all() === before);
    ok(`${mode} ${name}: 出る言葉`, toasts.filter(t => t !== '削除中…').join() === say);
  };
  const PUB = '削除できませんでした（「みんなのセット」に公開中）';
  for (const mode of ['none', 'ro']) {
    await shut(mode, '公開中を削除', () => D.del('saved_sets', 'p'), PUB);
    await shut(mode, '公開中の入ったフォルダを削除', () => D.removeFolder(F), PUB);
    await shut(mode, '混ぜてまとめて削除', () => D.removePicked(['a', 'b', 'd']), PUB);
    await shut(mode, '一覧が古くて公開中と知らない', async () => { delete D.itemCache.p.isPublic; await D.delWithUndo('saved_sets', 'p'); }, PUB);
    await shut(mode, '公開をやめる', () => P.unpublish('a'), '公開をやめられませんでした（許可がありません）');
    await shut(mode, '公開する', () => P.publish('d'), '公開できませんでした（許可がありません）');
    await shut(mode, '公開中を保存し直し', () => P.afterSave('a'), '公開中のセットは前の内容のまま（許可がありません）');
  }

  // 3. 決まりどおり: 公開の写しも一緒に消え、一緒に戻る。公開・やめる・新しくするは1回の書き込み
  await start('on'); const before = all();
  await D.removeFolder(F); ok('公開中を削除: 写しも消える', places('a') === '0000', places('a'));
  ok('公開中を削除: 1回の書き込み', window.__fakeDbLog.length === 1, window.__fakeDbLog.length);
  await undo(); ok('公開中を戻す: 写しも戻る', places('a') === '1111' && at('public_sets/U1_a/set/title') === '前' && at('public_sets_meta/U1_a/plays') === null, places('a'));
  await start('on'); await D.del('saved_sets', 'x'); ok('印だけの物も消せる', places('x') === '0000', places('x'));
  await start('on'); await P.unpublish('a'); ok('公開をやめる', places('a') === '1100' && !at('saved_sets/U1/a/isPublic') && !at('saved_sets_meta/U1/a/isPublic') && window.__fakeDbLog.length === 1 && toasts.join() === '公開をやめました', places('a'));
  await start('on'); await P.unpublish('x'); ok('印だけの物も公開をやめられる', !at('saved_sets/U1/x/isPublic') && toasts.join() === '公開をやめました');
  await start('on'); await P.publish('d'); ok('公開する', places('d') === '1111' && at('saved_sets/U1/d/isPublic') === true && at('saved_sets_meta/U1/d/isPublic') === true && at('public_sets_meta/U1_d/author') === 'ますき' && window.__fakeDbLog.length === 1, places('d'));
  await start('on'); await P.afterSave('a'); ok('保存し直し: 写しが新しくなり、回数は残る', at('public_sets/U1_a/set/title') === '公開中' && !at('public_sets/U1_a/set/isPublic') && at('public_sets_meta/U1_a/plays') === 3 && window.__fakeDbLog.length === 1);
  await start('on'); await P.afterSave('x'); ok('印だけの物は、保存し直しで公開されない', places('x') === '1100' && !at('saved_sets/U1/x/isPublic') && !toasts.length, places('x'));
  // 以前の番組IDから引き継ぐ時も、公開の印は写さない
  await start('on'); App.Auth.user = { uid: 'U2' }; await App.Auth.importFromShowId('u1'); App.Auth.user = null;
  ok('引き継ぎ', at('saved_sets/U2/a/title') === '公開中' && !at('saved_sets/U2/a/isPublic') && !at('saved_sets_meta/U2/a/isPublic') && at('saved_sets/U1/a/isPublic') === true);
  window.__fakePub = null;
  [App.Ui.showToast, App.Dialog.choose, App.Dialog.confirm, App.Dialog.prompt, P.askInfo] = keep;
  return bad;
};
const scan = () => { // コメントを除いた行で
  const hit = (re) => fs.readdirSync(ROOT).filter(f => f.endsWith('.js')).flatMap(f => fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n')
    .map((l, i) => [f, i + 1, l.replace(/(^|\s)(\/\/|\*|\/\*).*$/, '')])).filter(([, , l]) => re.test(l));
  return [
    ...hit(/public_sets/).filter(([f]) => f !== 'public_sets.js').map(x => `公開の場所に直に触っている: ${x[0]}:${x[1]}`),
    ...hit(/\/isPublic\b/).filter(([, , l]) => !/on \? true : null/.test(l)).map(x => `公開の印を marks の外で書いている: ${x[0]}:${x[1]}`),
  ];
};
module.exports = { inPage, scan };
if (require.main === module) (async () => {
  const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
  const bad = scan();
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1 });
  await p.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(900);
  await p.evaluate(() => { localStorage.setItem('qc_meta_bf1_U1', '1'); App.State.currentShowId = 'U1'; App.Dashboard.openSavedItems(); }); await p.waitForTimeout(300);
  bad.push(...await p.evaluate(inPage));
  // 長い方の知らせが、スマホの幅で切れない
  await p.evaluate(() => { App.Dashboard.loadItems(); App.Dashboard._failed('削除できませんでした', { code: 'public' }); }); await p.waitForTimeout(500);
  const fit = await p.evaluate(() => [...document.querySelectorAll('#toast-container *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; }));
  if (!fit) bad.push('知らせが画面からはみ出す');
  if (SHOT) await p.screenshot({ path: `${SHOT}/知らせ-390.png` });
  await b.close();
  bad.forEach(x => console.log('NG', x));
  console.log(bad.length ? `public shut NG ${bad.length}` : 'public shut ok');
  if (bad.length) process.exit(1);
})();
