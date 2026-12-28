// 確認用: スマホの作る画面で、長い解説が1行で横に切れず、折り返して全文見える（2026-12-28 持ち主「解説のところが折り返し表示されるように」）
//   連想（入力画面の解説の欄）と一問一答（台本の画面の解説の欄）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const SHOT = process.env.SHOT || '';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const NOTE = '他人の動機に対する一般的な不信感を特徴とする態度や、他人の情熱・善意・真剣な主張を冷ややかに見下し、皮肉や嘲りの対象として扱う人物を指す語。';
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  const open = async (key, set) => {
    await p.evaluate(([key, set]) => {
      window.App.State.currentShowId = 'S';
      set.createdAt = Date.now();
      window.__fakeDb.ref('saved_sets/S/' + key).set(set);
      window.__fakeDb.ref('saved_sets_meta/S/' + key).set(window.App.Dashboard.buildSetMeta(set));
      localStorage.setItem('qc_meta_bf1_S', '1');
    }, [key, set]);
    await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
    await p.evaluate((t) => [...document.querySelectorAll('#dash-set-list .dash-list-item')].find(x => x.textContent.includes(t)).click(), set.title);
    await p.waitForSelector('#item-menu-modal');
    await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /編集する/.test(x.textContent)).click());
    await p.waitForSelector('#cs-screen .cs-card .cs-card-in', { state: 'visible' }); await p.waitForTimeout(600);
    await p.evaluate(() => document.querySelectorAll('#cs-screen .cs-card .cs-card-in')[0].click());
    await p.waitForTimeout(1200);
  };
  const look = (sel) => p.evaluate((sel) => {
    const t = [...document.querySelectorAll(sel)].find(x => x.offsetParent);
    if (!t) return 'なし';
    const r = t.getBoundingClientRect();
    return `${t.tagName.toLowerCase()} 全文=${t.value.length > 60 && t.scrollHeight <= t.clientHeight + 2 && t.scrollWidth <= t.clientWidth + 2} 複数行=${r.height > 60} 画面内=${r.right <= innerWidth}`;
  }, sel);
  const out = [];
  await open('k0', { title: '連想の解説', config: { mode: 'buzz' }, questions: [{ type: 'assoc_oral', q: '漢字から推測される単語は？', c: ['意一屋下', '指他対', '人'], correct: ['冷笑系'], commentary: NOTE }] });
  out.push('連想: ' + await look('#cm-note-row textarea'));
  if (SHOT) await p.screenshot({ path: SHOT });
  // 書き足すと高さが伸び、元の欄に写る
  await p.evaluate(() => { const t = document.querySelector('#cm-note-row textarea'); t.value += t.value; t.dispatchEvent(new Event('input', { bubbles: true })); });
  out.push('書き足し: ' + await p.evaluate((n) => { const t = document.querySelector('#cm-note-row textarea'); const s = document.querySelector('#creator-outside-opts [data-rvq="commentary"]'); return `伸びた=${t.scrollHeight <= t.clientHeight + 2} 写る=${s.value === n + n}`; }, NOTE));
  // 短い解説は今まで通り1行の高さ
  await p.evaluate(() => { const t = document.querySelector('#cm-note-row textarea'); t.value = '短い'; t.dispatchEvent(new Event('input', { bubbles: true })); });
  out.push('短い: 高さ' + await p.evaluate(() => Math.round(document.querySelector('#cm-note-row textarea').getBoundingClientRect().height)));
  await p.evaluate(() => { window.App.Ui.showView(window.App.Ui.views.dashboard); });
  await open('k1', { title: '一問一答の解説', config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: '日本一高い山は？', correct: ['富士山'], commentary: NOTE }] });
  out.push('一問一答: ' + await look('#cs-screen .cs-n'));
  if (process.env.SHOT2) await p.screenshot({ path: process.env.SHOT2 });
  console.log(out.join(' | '));
  await b.close();
})();
