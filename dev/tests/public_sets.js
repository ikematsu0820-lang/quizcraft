// 確認用: みんなのセット（D9）— 公開できるのは選択式・並べ替え（画像なし）だけ／公開する時に名前・紹介文・複製を決める
//   → 一覧（新しい順・よく遊ばれている順）→ 選ぶと紹介文とルール → 遊ぶと回数が増える → 複製は許した物だけ → 公開をやめると消える
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.addInitScript({ path: FAKEFB });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.open = () => null; window.App.State.currentShowId = 'U1';
    window.__fakeDb.ref('saved_sets/U1').set({
      a: { title: '都道府県クイズ', createdAt: 1, config: { mode: 'normal' }, questions: [{ type: 'choice', q: '北海道の道庁所在地は？', c: ['札幌', '函館', '旭川', '小樽'], correct: [0] }] },
      b: { title: '口頭の早押し', createdAt: 2, config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: 'B1', correct: ['b'] }] },
      c: { title: '北から並べる', createdAt: 3, config: { mode: 'normal' }, questions: [{ type: 'sort', q: '北から順に', c: ['北海道', '東北', '関東', '九州'], correct: 'ABCD' }] },
      d: { title: '画像入り', createdAt: 4, config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'これは？', c: ['a', 'b'], correct: [0], design: { bgImage: 'data:image/png;base64,AAAA' } }] },
    });
    window.__fakeDb.ref('saved_sets_meta/U1').set({ a: { title: '都道府県クイズ', qCount: 1, typeCat: 'choice' }, b: { title: '口頭の早押し', qCount: 1, typeCat: 'free' }, c: { title: '北から並べる', qCount: 1, typeCat: 'sort' }, d: { title: '画像入り', qCount: 1, typeCat: 'choice' } });
  });
  const alertText = () => p.evaluate(() => { const t = document.querySelector('.qd-msg, .qd-box')?.innerText || ''; document.querySelector('.qd-ok')?.click(); return t.replace(/\s+/g, ' '); });
  // 公開できない物（口頭・画像入り）は理由が出て公開されない
  for (const k of ['b', 'd']) { p.evaluate((k) => window.App.PublicSets.publish(k), k); await p.waitForTimeout(400); console.log(`blocked ${k}:`, await alertText()); await p.waitForTimeout(300); }
  // a は名前・紹介文・複製を許す、c は名前なし・複製を許さない
  const fill = async (author, intro, copy) => {
    await p.waitForTimeout(800);
    if (!(await p.$('#pub-form'))) console.log('no form; dialogs:', await p.evaluate(() => document.querySelector('.qd-ov')?.innerText.replace(/\s+/g, ' ')));
    await p.waitForSelector('#pub-form', { timeout: 5000 });
    await p.screenshot({ path: `${OUT}/public-form.png` });
    await p.fill('#pub-form .pf-author', author); await p.fill('#pub-form .pf-intro', intro);
    if (copy) await p.check('#pub-form .pf-copy');
    await p.click('#pub-form .pf-ok'); await p.waitForTimeout(500);
  };
  p.evaluate(() => window.App.PublicSets.publish('a')); await fill('たろう', '北海道から沖縄まで、県庁所在地を4択で', true);
  p.evaluate(() => window.App.PublicSets.publish('c')); await fill('', '', false);
  console.log('meta:', await p.evaluate(() => JSON.stringify(Object.entries(window.__fakeDb._get('public_sets_meta') || {}).map(([k, v]) => `${k}:${v.title}:${v.author || '-'}:copy=${v.allowCopy}`))));
  // 自分の保存したセットのシート: 口頭のセットには「公開する」が出ず、理由が出る
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(800);
  await p.evaluate(() => window.App.Dashboard.openItemMenu('b', 'set')); await p.waitForTimeout(300);
  console.log('sheet b:', await p.evaluate(() => document.querySelector('#item-menu-modal')?.innerText.replace(/\s+/g, ' ')));
  await p.evaluate(() => document.getElementById('item-menu-modal')?.remove());
  // 別の人として一覧を見る — c を2回遊んだことにして、よく遊ばれている順
  await p.evaluate(() => { window.App.State.currentShowId = 'U2'; window.__fakeDb.ref('public_sets_meta/U1_c/plays').set(2); window.App.PublicSets.open(); }); await p.waitForTimeout(800);
  const list = () => p.evaluate(() => [...document.querySelectorAll('#public-set-list .pub-item')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | '));
  console.log('list new:', await list());
  await p.evaluate(() => window.App.PublicSets.setSort('plays')); await p.waitForTimeout(200);
  console.log('list plays:', await list());
  await p.screenshot({ path: `${OUT}/public-list.png` });
  await p.evaluate(() => document.querySelector('#public-set-list .pub-item[data-id="U1_a"]').click()); await p.waitForTimeout(300);
  console.log('menu a:', await p.evaluate(() => document.querySelector('#item-menu-modal').innerText.replace(/\s+/g, ' ')));
  await p.screenshot({ path: `${OUT}/public-menu.png` });
  await p.evaluate(() => document.querySelector('#item-menu-modal [data-act="close"]').click());
  await p.evaluate(() => document.querySelector('#public-set-list .pub-item[data-id="U1_c"]').click()); await p.waitForTimeout(300);
  console.log('menu c:', await p.evaluate(() => document.querySelector('#item-menu-modal').innerText.replace(/\s+/g, ' ')));
  await p.evaluate(() => document.querySelector('#item-menu-modal [data-act="host"]').click()); await p.waitForTimeout(1500);
  console.log('hosting:', await p.evaluate(() => `${!!window.App.State.currentRoomId} ${(window.App.Data.periodPlaylist[0] || {}).title}`), '| plays c:', await p.evaluate(() => window.__fakeDb._get('public_sets_meta/U1_c/plays')));
  // 作った人が公開し直しても、遊んだ回数は消えない
  await p.evaluate(() => { window.App.State.currentShowId = 'U1'; window.App.PublicSets.afterSave('c'); }); await p.waitForTimeout(600);
  console.log('plays after republish:', await p.evaluate(() => window.__fakeDb._get('public_sets_meta/U1_c/plays')));
  // 作った人が公開をやめる
  await p.evaluate(() => { window.App.PublicSets.unpublish('a'); }); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('.qd-ok')?.click()); await p.waitForTimeout(500);
  console.log('after unpublish:', await p.evaluate(() => Object.keys(window.__fakeDb._get('public_sets_meta') || {}).join(',')));
  await b.close();
})();
