// 作業用（dev・main には入れない）: 数字予想の「数字／日付」を 390×844・375×667 で撮って測る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'near'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const report = [];
async function run(b, w, h, tag) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => report.push(`${tag} ERR ${e.message}`));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await p.click('#select-type-view .type-select-card[data-type="num_group"]'); await p.waitForTimeout(900);
  await p.click('#cs-screen .cs-new'); await p.waitForTimeout(500);
  const meas = (label) => p.evaluate((label) => {
    const el = document.getElementById('cs-screen');
    const r = (s) => { const n = el.querySelector(s); if (!n || !n.offsetParent) return null; const b = n.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    const on = el.querySelector('.cs-nkind button.on'), off = el.querySelector('.cs-nkind button:not(.on)');
    const cs = (n) => { if (!n) return null; const c = getComputedStyle(n), bf = getComputedStyle(n, '::before'); return { bg: c.backgroundColor, color: c.color, sh: c.boxShadow, fw: c.fontWeight, fs: c.fontSize, before: bf.content !== 'none' ? `${bf.backgroundColor} ${bf.boxShadow}` : 'なし' }; };
    const seg = el.querySelector('.cs-nkind .seg-ctl'); const sc = seg ? getComputedStyle(seg) : null;
    const comp = el.querySelector('.cs-composer') || el.querySelector('.cs-arow').parentElement;
    const lefts = [...el.querySelectorAll('.cs-nkind, .cs-nkind *, .cs-arow, .cs-arow *')].filter(n => { const c = getComputedStyle(n); return parseFloat(c.borderLeftWidth) > 0 && parseFloat(c.borderRightWidth) === 0; }).map(n => n.className);
    return { label, nkind: r('.cs-nkind'), seg: r('.cs-nkind .seg-ctl'), btn: r('.cs-nkind button'), arow: r('.cs-arow'), a: r('.cs-a'), unit: r('.cs-unit'), date: r('.cs-date'), composer: r('.cs-composer'), segStyle: sc && { bg: sc.backgroundColor, border: sc.border, sh: sc.boxShadow }, on: cs(on), off: cs(off), unitStyle: cs(el.querySelector('.cs-unit')), dateStyle: cs(el.querySelector('.cs-date')), leftOnly: lefts, cls: document.getElementById('creator-view').className };
  }, label);
  report.push(JSON.stringify(await meas(`${tag} 空・数字`)));
  await p.screenshot({ path: `${OUT}/${tag}-1-empty-num.png` });
  await p.fill('#cs-screen .cs-q', '富士山の高さは？'); await p.fill('#cs-screen .cs-a', '3776'); await p.fill('#cs-screen .cs-unit', 'm');
  report.push(JSON.stringify(await meas(`${tag} 数字`)));
  await p.screenshot({ path: `${OUT}/${tag}-2-num.png` });
  await p.evaluate(() => { document.querySelector('#cs-screen .cs-date-in').showPicker = () => {}; });
  await p.click('#cs-screen .cs-nkind button[data-k="date"]'); await p.waitForTimeout(300);
  report.push(JSON.stringify(await meas(`${tag} 日付・空`)));
  await p.screenshot({ path: `${OUT}/${tag}-3-date-empty.png` });
  await p.evaluate(() => { const d = document.querySelector('#cs-screen .cs-date-in'); d.value = '2026-03-15'; d.dispatchEvent(new Event('change', { bubbles: true })); }); await p.waitForTimeout(200);
  report.push(JSON.stringify(await meas(`${tag} 日付`)));
  await p.screenshot({ path: `${OUT}/${tag}-4-date.png` });
  // キーボードが出た形（cs-kb）に近づける: 高さを縮める
  await p.setViewportSize({ width: w, height: h - 336 }); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#cs-screen .cs-q').focus()); await p.waitForTimeout(400);
  report.push(JSON.stringify(await meas(`${tag} 低い・日付`)));
  await p.screenshot({ path: `${OUT}/${tag}-5-short-date.png` });
  await p.click('#cs-screen .cs-nkind button[data-k="num"]'); await p.waitForTimeout(400);
  report.push(JSON.stringify(await meas(`${tag} 低い・数字`)));
  await p.screenshot({ path: `${OUT}/${tag}-6-short-num.png` });
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  await run(b, 390, 844, 'sp390');
  await run(b, 375, 667, 'sp375');
  // PC の作る画面: 変わっていないか（切り替えが出ないこと）
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await p.click('#select-type-view .type-select-card[data-type="num_group"]'); await p.waitForTimeout(1200);
  report.push('pc nkind visible=' + await p.evaluate(() => { const n = document.querySelector('#cs-screen .cs-nkind'); return !!(n && n.offsetParent); }));
  await p.screenshot({ path: `${OUT}/pc1280.png` });
  await b.close();
  fs.writeFileSync(`${OUT}/report.txt`, report.join('\n'));
  console.log(report.join('\n'));
})();
