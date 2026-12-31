// 確認用: 保存したセットのフォルダの中のフォルダ — 中に作る・数・名前を変える・中身ごと移す・1つ上へ戻る・なくす（1つ上に出る）・同じ名前の所へは移さない
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const W = +(process.env.W || 390);
  const ctx = await b.newContext({ viewport: { width: W, height: 844 }, isMobile: W < 768, hasTouch: W < 768 });
  await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const now = Date.now(); const sets = {};
    [['決勝の問題', '年末'], ['予選の問題', '年末'], ['別の問題', '']].forEach(([t, f], i) => { sets['k' + i] = { title: t, createdAt: now - i, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] }; if (f) sets['k' + i].folder = f; });
    window.__fakeDb.ref('saved_sets/S').set(sets);
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  const tap = async (l) => { await p.evaluate((l) => { const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && (x.textContent.trim() === l || x.querySelector('.qd-lb')?.textContent.trim() === l)).pop(); if (!b) throw new Error('ボタンが無い: ' + l); b.click(); }, l); await p.waitForTimeout(400); };
  const menu = async (l) => { await p.evaluate(() => document.querySelector('#sv-bar .sv-more').click()); await p.waitForTimeout(400); await tap(l); }; // 下の帯の「…」の中
  const typeIn = async (v) => { await p.evaluate((v) => { [...document.querySelectorAll('input')].filter(x => x.offsetParent).pop().value = v; }, v); await tap('決定'); };
  const f = (k) => p.evaluate((k) => { const g = (r) => window.__fakeDb._get(`${r}/S/${k}/folder`) || '-'; return g('saved_sets') === g('saved_sets_meta') ? g('saved_sets') : 'ずれ'; }, k);
  const open = async (n) => { await p.evaluate((n) => [...document.querySelectorAll('.dash-folder')].find(e => e.querySelector('.df-name').textContent === n).click(), n); await p.waitForTimeout(300); };
  const shot = (n) => p.screenshot({ path: `${OUT}/nested-${W}-${n}.png` });
  const back = async () => { await p.click('#saved-items-view .header-back-btn'); await p.waitForTimeout(300); return p.evaluate(() => document.querySelector('#saved-items-view .view-header h3').textContent); };
  const res = [];
  await open('年末'); await menu('フォルダを作る'); await typeIn('予選');
  await p.evaluate(() => document.querySelector('.dp-row input[value="k1"]').click()); await tap('1セットを入れる'); await shot('in');
  res.push('作る ' + await f('k1'));
  await menu('名前を変える'); await typeIn('年末2026'); res.push('名前 ' + await f('k1'));
  await menu('フォルダを移す'); await tap('新しいフォルダ'); await typeIn('催し'); res.push('移す ' + await f('k1'));
  await open('予選'); await shot('deep');
  p.evaluate(() => { window.App.Dashboard.pickFolder('k1'); }); await p.waitForTimeout(400); await shot('pick'); await tap('やめる');
  res.push('戻る ' + [await back(), await back(), await back()].join(','));
  await shot('top');
  await open('催し'); await open('年末2026'); await menu('フォルダを削除'); await tap('フォルダだけ削除（セットは残す）'); res.push(`なくす ${await f('k1')},${await f('k0')}`);
  // 一番上に同じ名前「予選」がある時は、移さない
  await p.evaluate(() => window.App.Dashboard._setFolders(['k2'], '予選')); await p.waitForTimeout(300);
  await open('予選'); await menu('フォルダを移す'); await tap('一番上へ出す'); res.push('同名 ' + await f('k1'));
  console.log(res.join(' | '));
  await b.close();
})();
