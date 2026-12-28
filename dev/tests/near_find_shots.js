// 一時: 数字予想の作る画面で「差で点」までを撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const c = await ctx.newPage();
  c.on('pageerror', e => console.log('ERR', e.message));
  await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await c.click('#select-type-view .type-select-card[data-type="num_group"]'); await c.waitForTimeout(900);
  await c.screenshot({ path: `${OUT}/nf-1-edit.png` });
  const ph = await c.evaluate(() => [...document.querySelectorAll('#creator-view input, #creator-view textarea')].filter(e => e.offsetParent).map(e => `${e.id || e.className}=[${e.placeholder}]`).join(' ; '));
  console.log('INPUTS', ph);
  // 問題文の「…」
  const qm = await c.evaluate(() => { const q = document.getElementById('cm-qmore'); if (!q) return 'なし'; q.click(); return 'ok'; }); await c.waitForTimeout(400);
  const menu = await c.evaluate(() => { const o = document.querySelector('.qd-ov'); return o ? o.innerText.replace(/\s+/g, ' ') : '(メニューなし)'; });
  console.log('QMORE', qm, menu);
  await c.screenshot({ path: `${OUT}/nf-2-qmore.png` });
  await c.evaluate(() => document.querySelector('.qd-ov')?.remove()); await c.waitForTimeout(200);
  await c.click('#cs-screen .cs-dialbtn'); await c.waitForTimeout(400);
  await c.screenshot({ path: `${OUT}/nf-3-dial.png` });
  await c.click('.cs-fab[data-sheet="rules"]'); await c.waitForTimeout(800);
  await c.screenshot({ path: `${OUT}/nf-4-rules-top.png` });
  const outline = await c.evaluate(() => {
    const body = document.querySelector('#cm-sheet-body') || document.body;
    const tabs = [...document.querySelectorAll('#cm-sheet button, #cm-sheet [role=tab]')].filter(e => e.offsetParent).map(e => e.textContent.trim()).filter(Boolean).slice(0, 40).join('|');
    return `TABS ${tabs}\nTEXT ${body.innerText.replace(/\n+/g, ' / ').slice(0, 1500)}`;
  });
  console.log(outline);
  const pos = await c.evaluate(() => { const t = document.querySelector('[data-rp="scoreType"][data-val="diff"]'); if (!t) return 'diff tile none'; const r = t.getBoundingClientRect(); t.scrollIntoView({ block: 'center' }); return `diff tile top=${Math.round(r.top)} vh=${innerHeight}`; });
  console.log('POS', pos); await c.waitForTimeout(300);
  await c.screenshot({ path: `${OUT}/nf-5-rules-score.png` });
  await c.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="diff"]')?.click()); await c.waitForTimeout(500);
  await c.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="diff"]')?.scrollIntoView({ block: 'start' })); await c.waitForTimeout(300);
  await c.screenshot({ path: `${OUT}/nf-6-diff.png` });
  // PC
  const pc = await b.newContext({ viewport: { width: 1366, height: 820 } });
  await pc.addInitScript({ path: FAKEFB });
  const d = await pc.newPage(); d.on('pageerror', e => console.log('ERR', e.message));
  await d.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await d.goto(APP); await d.waitForTimeout(800);
  await d.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await d.click('#select-type-view .type-select-card[data-type="num_group"]'); await d.waitForTimeout(900);
  await d.screenshot({ path: `${OUT}/nf-7-pc.png` });
  const pcPos = await d.evaluate(() => { const t = document.querySelector('[data-rp="scoreType"][data-val="diff"]'); if (!t) return 'pc diff none'; const r = t.getBoundingClientRect(); return `pc diff top=${Math.round(r.top)} vis=${!!t.offsetParent}`; });
  console.log('PCPOS', pcPos);
  await b.close();
})();
