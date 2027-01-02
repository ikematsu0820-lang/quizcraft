// デザインの「配置 › 自由」の作る側: 入口（自動／自由）・置き場所を動かす画面・全部の問題／この問題だけ・元に戻す・保存して開き直し。SIZE=phone / pc
//   SHOTS=dir … 写真を残す（手元用）
const path = require('path'), fs = require('fs'), L = require('./scene_real_lib');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html', { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const mob = process.env.SIZE !== 'pc', SIZE = mob ? 'phone' : 'pc', SHOTS = process.env.SHOTS || '', bad = [], ok = (t, c, x) => { if (!c) bad.push(`${t}${x === undefined ? '' : `: ${typeof x === 'string' ? x : JSON.stringify(x)}`}`); };
const ART = process.env.ART && fs.existsSync(process.env.ART) ? require(process.env.ART) : {}, PIC = ART.LAKE || L.IMG;
(async () => {
const b = await chromium.launch(), ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
const p = await ctx.newPage(); p.setDefaultTimeout(12000); p.on('pageerror', e => bad.push(`エラー ${e.stack.slice(0, 300)}`));
await p.goto(APP); await p.waitForTimeout(900);
const wait = (n) => p.waitForTimeout(n), shot = async (n) => { if (SHOTS) { await wait(700); await p.screenshot({ path: `${SHOTS}/${SIZE}-${n}.jpg`, type: 'jpeg', quality: 86 }); } };
const D = () => p.evaluate(() => JSON.parse(JSON.stringify({ put: App.Data.currentDesign.put || null, own: App.Place.own, qs: App.Data.createdQuestions.map(q => q.put || null) })));
const act = (a, v) => p.click(`#deck-ed [data-a="${a}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
// 「デザイン」の「配置」を開く（スマホはシートの横のタブ、PCは右の▾の見出し）
const place = () => p.evaluate(async (mob) => {
  const w = (n) => new Promise(r => setTimeout(r, n));
  if (mob) { App.CreatorMobile.openSheet('design', 'look'); await w(300); document.querySelector('#cm-sheet .design-subtab-btn[data-tab="place"]').click(); }
  else { const t = document.querySelector('.cp-tab[data-cp-panel="design"]'); if (!t.classList.contains('cp-tab-on')) t.click(); await w(200); const h = document.querySelector('#cp-right .design-subtab-btn[data-tab="place"]'); if (h.getAttribute('aria-expanded') !== 'true') h.click(); }
  await w(300);
}, mob);
const root = mob ? '#cm-sheet' : '#cp-right';
try {
const look = await L.pick(p, 'choice');
await p.evaluate(([pic]) => {
  const q = (q, c, k, o) => ({ type: 'choice', mode: 'single', multi: false, q, c, correct: [k], correctIndex: k, shuffle: false, points: 1, ...o });
  App.Data.createdQuestions = [q('日本一大きい湖は？', ['霞ヶ浦', '琵琶湖', '浜名湖', '宍道湖'], 1, { image: pic }), q('日本一高い山は？', ['北岳', '富士山', '槍ヶ岳', '立山'], 1), q('海なし県は？', ['長野', '千葉', '静岡', '青森', '福岡', '愛媛'], 0)];
  App.Creator.editingTitle = '年末クイズ大会'; App.Creator.renderList(); if (App.CreatorMobile.isMobile()) App.CreatorMobile.showList(); else App.Creator.edit(0);
}, [PIC]); await wait(500);
await place();
const seg = () => p.evaluate((r) => [...document.querySelectorAll(`${r} [data-put]`)].map(x => [x.textContent, x.getAttribute('aria-checked')]), root);
ok('最初は自動', JSON.stringify(await seg()) === JSON.stringify([['自動', 'true'], ['自由', 'false']]), await seg()); ok('自動の間は「動かす」が無い', !(await p.locator(`${root} [data-put-move]`).count()));
ok('開いただけではデータが変わらない', !(await D()).put, await D()); await shot('1-auto');
const nAuto = await p.evaluate((r) => document.querySelectorAll(`${r} :is([data-key], [data-ds-key])`).length, root);
await p.click(`${root} [data-put="on"]`); await wait(900);
let d = await D(); ok('自由にすると、今の並びに近い形から', d.put && d.put.on && d.put.items.filter(i => i.k === 'choice').length === 4 && d.put.items.some(i => i.k === 'photo'), d.put && d.put.items.map(i => i.id)); await shot('2-free');
ok('効かない設定は出さない', !(await p.locator(`${root} :is([data-key="qFontSize"], [data-ds-key="qFontSize"], [data-key="layout"], [data-ds-key="layout"])`).count()) && nAuto > 0);

await p.click(`${root} [data-put-move]`); await wait(700);
ok('動かす画面が開く', await p.locator('#deck-ed.pl').isVisible(), await p.evaluate(() => { const e = document.getElementById('deck-ed'), out = []; for (let x = e; x && x !== document; x = x.parentElement) { const c = getComputedStyle(x); out.push([x.id || x.tagName, x.className, c.display, c.visibility, c.opacity, c.position, Math.round(x.getBoundingClientRect().width)]); } return out; })); ok('見出しは配置', (await p.locator('#deck-ed .de-ttl').innerText()) === '配置');
ok('フリーの作る画面の物が残らない', await p.evaluate(() => ['.de-strip', '[data-a="save"]', '[data-a="play"]', '.de-name'].every(s => !document.querySelector(`#deck-ed ${s}`).getClientRects().length)));
await shot('3-move');
let cv = await p.locator('#deck-ed .de-cv').boundingBox(); const X = (x, y) => [cv.x + cv.width * x / 1600, cv.y + cv.height * y / 900];
const drag = async (a, c) => { const [x, y] = X(...a), [u, v] = X(...c); await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 8; i++) await p.mouse.move(x + (u - x) * i / 8, y + (v - y) * i / 8); await p.mouse.up(); await wait(80); };
const mid = (i) => [i.x + i.w / 2, i.y + i.h / 2], it = (l, id) => l.find(i => i.id === id);
// 選択肢を1つ動かす・元に戻す
const c0 = it(d.put.items, 'c0'); await drag(mid(c0), [c0.x + c0.w / 2 + 90, c0.y + c0.h / 2 + 130]); let d2 = await D(), n0 = it(d2.put.items, 'c0');
ok('選択肢が動く', n0.x !== c0.x && n0.y !== c0.y, [c0, n0]); ok('ほかは動かない', JSON.stringify(it(d2.put.items, 'c1')) === JSON.stringify(it(d.put.items, 'c1')));
await shot('4-choice'); await act('undo'); ok('元に戻す', it((await D()).put.items, 'c0').x === c0.x); await act('redo'); ok('やり直す', it((await D()).put.items, 'c0').x === n0.x); await act('undo');
ok('問題文・選択肢は消せない', !(await p.locator('#deck-ed [data-a="del"]').count())); ok('中身を書く欄は無い', !(await p.locator('#deck-ed #de-t').count()));
if (!mob) { await p.keyboard.press('Delete'); ok('Delete でも消えない', !!it((await D()).put.items, 'c0')); await p.keyboard.press('ArrowRight'); ok('矢印キーで動く', it((await D()).put.items, 'c0').x > c0.x); await act('undo'); }
// 何も選んでいない所 → 追加
const none = async () => { if (!(await p.locator('#deck-ed [data-a="addtext"]').count())) await p.evaluate(() => { const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); document.dispatchEvent(e); }); await wait(120); };
await none(); ok('Esc は選んでいる物を外すだけ', await p.locator('#deck-ed.pl').isVisible() && await p.locator('#deck-ed [data-a="addtext"]').first().isVisible());
await shot('5-add');
await act('addtext', 'tag'); await p.fill('#de-t', '日本一クイズ'); await act('tab', 'on'); ok('出る時は2つだけ', (await p.evaluate(() => [...document.querySelectorAll('#deck-ed [data-a="on"]')].map(x => x.textContent).join())) === '最初から,正解の時'); await shot('6-when');
await act('on', 'ans'); d = await D(); const tag = d.put.items.find(i => i.t === '日本一クイズ'); ok('足した文字・正解の時', tag && tag.on === 'ans', tag);
await act('dup'); ok('足した物は複製できる', (await D()).put.items.filter(i => i.t === '日本一クイズ').length === 2); await act('del'); ok('足した物は消せる', (await D()).put.items.filter(i => i.t === '日本一クイズ').length === 1);
await none(); await act('addkeep', 'ans'); ok('正解を置く', (await D()).put.items.some(i => i.k === 'ans')); await act('del'); await none();
// この問題だけ
ok('3問目は選択肢が6つ', (await act('goq', '1'), await act('goq', '2'), await wait(200), await p.evaluate(() => document.querySelectorAll('#deck-ed .de-st [data-k="choice"]').length)) === 6); await shot('7-q3'); ok('見ただけでは変わらない', (await D()).put.items.filter(i => i.k === 'choice').length === 4);
await act('scope', 'one'); d = await D(); ok('この問題だけ', d.qs[2] && d.qs[2].items.filter(i => i.k === 'choice').length === 6 && !d.qs[1], d.qs.map(x => x && x.items.length));
const q3 = it(d.qs[2].items, 'q'); await drag([q3.x + 120, q3.y + q3.h / 2], [q3.x + 120, q3.y + q3.h / 2 - 200]); let e = await D(); ok('この問題だけが動く', it(e.qs[2].items, 'q').y < q3.y - 100 && it(e.put.items, 'q').y === it(d.put.items, 'q').y, [it(e.qs[2].items, 'q'), it(e.put.items, 'q')]);
await act('scope', 'all'); ok('全部の問題に戻す', !(await D()).qs[2]); await act('undo'); ok('戻したのも元に戻せる', !!(await D()).qs[2]);
await act('goq', '1'); await act('goq', '0');
if (!mob) { await act('scope', 'one'); ok('書いている途中の問題だけ', !!(await D()).own); await act('scope', 'all'); ok('書いている途中の問題を戻す', !(await D()).own); }
await act('fin'); await wait(500); ok('完了で閉じる', !(await p.locator('#deck-ed').isVisible())); ok('下のシートに戻る', await p.locator(`${root} [data-put-move]`).isVisible());
await shot('8-done');
// 自動に戻しても、組んだ形は残る
await p.click(`${root} [data-put="off"]`); await wait(200); e = await D(); ok('自動に戻す', e.put && !e.put.on && e.put.items.length > 5); await p.click(`${root} [data-put="on"]`); await wait(200); ok('自由で、組んだ形がまた出る', JSON.stringify((await D()).put.items) === JSON.stringify(e.put.items));
// テーマを替えても、組んだ形はそのまま
ok('テーマを替えても残る', await p.evaluate(() => { const d = App.Data.currentDesign, a = JSON.stringify(d.put); App.Themes.apply(d, 'pop'); return JSON.stringify(d.put) === a; }));
// 保存して開き直す（画像はまとめて1つずつ）
const back = await p.evaluate(async () => {
  const D = App.Data, d = JSON.parse(JSON.stringify(D.currentDesign)); d.put.items.push({ id: 'pic', k: 'img', src: 'data:image/png;base64,AAAA', x: 1, y: 1, w: 9, h: 9 });
  const qs = D.createdQuestions.map(q => ({ ...q, design: d })), r = App.SetImages.pack(qs), u = App.SetImages.unpack(r.questions, r.images);
  return { ref: r.questions.every(q => q.design.put.items.find(i => i.id === 'pic').src.startsWith('@img:')), n: r.images.filter(x => x === 'data:image/png;base64,AAAA').length, same: JSON.stringify(u.map(q => q.design.put)) === JSON.stringify(qs.map(q => q.design.put)), own: !!u[2].put };
});
ok('画像は1つにまとめて保存', back.ref && back.n === 1 && back.same && back.own, back);
} catch (e) { bad.push(`止まった ${e.stack.slice(0, 400)}`); await shot('stop'); }
await b.close();
console.log(bad.length ? 'ERR ' + bad.join('\nERR ') : `place edit ${SIZE} ok`); if (bad.length) process.exitCode = 1;
})().catch(e => { console.log('ERR', e.stack); process.exit(1); });
