// 確認用: 公開セット（D9）— 公開する → みんなのセットに出る → 司会者として遊ぶ／公開をやめると消える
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
      a: { title: '都道府県クイズ', createdAt: 1, config: { mode: 'normal' }, questions: [{ type: 'choice', q: '北海道の県庁所在地は？', c: ['札幌', '函館'], correct: [0] }] },
      b: { title: '口頭の早押し', createdAt: 2, config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: 'B1', correct: ['b'] }] },
    });
    window.__fakeDb.ref('saved_sets_meta/U1').set({ a: { title: '都道府県クイズ', qCount: 1 }, b: { title: '口頭の早押し', qCount: 1 } });
  });
  const ok = () => p.evaluate(() => document.querySelector('.qd-ok')?.click());
  for (const k of ['a', 'b']) { p.evaluate((k) => window.App.PublicSets.publish(k), k); await p.waitForTimeout(400); await ok(); await p.waitForTimeout(500); }
  console.log('meta:', await p.evaluate(() => JSON.stringify(Object.entries(window.__fakeDb._get('public_sets_meta') || {}).map(([k, v]) => `${k}:${v.title}:${v.auto}`))));
  console.log('isPublic a:', await p.evaluate(() => window.__fakeDb._get('saved_sets/U1/a/isPublic')));
  // 作った人の「保存したセット」— 公開中の印と「公開をやめる」
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(800);
  console.log('saved list:', await p.evaluate(() => [...document.querySelectorAll('#dash-set-list .dash-list-item')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ')));
  await p.evaluate(() => window.App.Dashboard.openItemMenu('a', 'set')); await p.waitForTimeout(300);
  console.log('own menu:', await p.evaluate(() => document.querySelector('#item-menu-modal')?.innerText.replace(/\s+/g, ' ')));
  await p.evaluate(() => document.getElementById('item-menu-modal')?.remove());
  // 別の人として一覧を見る
  await p.evaluate(() => { window.App.State.currentShowId = 'U2'; window.App.PublicSets.open(); }); await p.waitForTimeout(800);
  console.log('list:', await p.evaluate(() => [...document.querySelectorAll('#public-set-list .pub-item')].map(e => e.innerText.replace(/\s+/g, ' ')).join(' | ')));
  await p.screenshot({ path: `${OUT}/public-list.png` });
  await p.evaluate(() => document.querySelector('#public-set-list .pub-item[data-id="U1_a"]').click()); await p.waitForTimeout(300);
  console.log('menu a:', await p.evaluate(() => document.querySelector('#item-menu-modal').innerText.replace(/\s+/g, ' ')));
  await p.screenshot({ path: `${OUT}/public-menu.png` });
  await p.evaluate(() => document.querySelector('#item-menu-modal [data-act="close"]').click());
  await p.evaluate(() => document.querySelector('#public-set-list .pub-item[data-id="U1_b"]').click()); await p.waitForTimeout(300);
  console.log('menu b:', await p.evaluate(() => document.querySelector('#item-menu-modal').innerText.replace(/\s+/g, ' ')));
  await p.evaluate(() => document.querySelector('#item-menu-modal [data-act="host"]').click()); await p.waitForTimeout(1500);
  console.log('hosting:', await p.evaluate(() => `${!!window.App.State.currentRoomId} ${(window.App.Data.periodPlaylist[0] || {}).title}`));
  // 作った人が公開をやめる
  await p.evaluate(() => { window.App.State.currentShowId = 'U1'; window.App.PublicSets.unpublish('a'); }); await p.waitForTimeout(400); await ok(); await p.waitForTimeout(500);
  console.log('after unpublish:', await p.evaluate(() => Object.keys(window.__fakeDb._get('public_sets_meta') || {}).join(',')), '| isPublic a:', await p.evaluate(() => window.__fakeDb._get('saved_sets/U1/a/isPublic')));
  await b.close();
})();
