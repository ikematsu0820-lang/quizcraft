// 作業用（dev・main には入れない）: 数字予想の作る画面（配点の4つ・数え方・PCの数字／日付）を撮って測る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'near2'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const rep = [];
const T = async (tag, f) => { try { await f(); } catch (e) { rep.push(`${tag} 失敗 ${e.message.split('\n')[0]}`); } };
const segInfo = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].filter(b => b.offsetParent).map(b => { const c = getComputedStyle(b), r = b.getBoundingClientRect(), bf = getComputedStyle(b, '::before'); return `${b.textContent.trim()}${b.classList.contains('on') ? '*' : ''}[${Math.round(r.width)}x${Math.round(r.height)} bg=${c.backgroundColor} c=${c.color} sh=${c.boxShadow} tdec=${c.textDecorationLine} bd=${c.borderTopWidth}${bf.content !== 'none' ? ' before=' + bf.backgroundColor + ' ' + bf.boxShadow : ''}]`; }).join(' '), sel);
async function sp(b, w, h) {
  const tag = `sp${w}`;
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  const c = await ctx.newPage(); c.on('pageerror', e => rep.push(`${tag} ERR ${e.message}`));
  await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await c.goto(APP); await c.waitForTimeout(800);
  await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await c.click('#select-type-view .type-select-card[data-type="num_group"]'); await c.waitForTimeout(900);
  await c.click('#cs-screen .cs-new'); await c.waitForTimeout(400);
  await T(tag, async () => {
    await c.fill('#cs-screen .cs-q', '富士山の高さは？'); await c.fill('#cs-screen .cs-a', '3776'); await c.fill('#cs-screen .cs-unit', 'm');
    rep.push(`${tag} 書く・数字 切替: ${await segInfo(c, '#cs-screen .cs-nkind button')}`);
    await c.screenshot({ path: `${OUT}/${tag}-1-num.png` });
    await c.evaluate(() => { document.querySelector('#cs-screen .cs-date-in').showPicker = () => {}; });
    await c.click('#cs-screen .cs-nkind button[data-k="date"]'); await c.waitForTimeout(250);
    const toast = await c.evaluate(() => [...document.querySelectorAll('.toast, #toast, [class*="toast"]')].filter(e => e.offsetParent && e.textContent.trim()).map(e => e.textContent.trim()).join(' / '));
    rep.push(`${tag} 日付に切り替えた直後のお知らせ: ${toast || '(見つからない)'} 配点=${await c.evaluate(() => window.App.Data.currentConfig.scoreType)}`);
    await c.screenshot({ path: `${OUT}/${tag}-2-date-toast.png` });
    await c.evaluate(() => { const d = document.querySelector('#cs-screen .cs-date-in'); d.value = '2026-03-15'; d.dispatchEvent(new Event('change', { bubbles: true })); }); await c.waitForTimeout(2500);
    await c.screenshot({ path: `${OUT}/${tag}-3-date.png` });
  });
  await T(tag + ' ルール', async () => {
    await c.evaluate(() => { window.App.CreatorScript.pageOpen = false; });
    if (await c.$('#cs-screen .cs-eback')) { await c.click('#cs-screen .cs-eback').catch(() => {}); await c.waitForTimeout(500); }
    await c.click('#cs-screen .cs-dialbtn'); await c.waitForTimeout(300); await c.click('.cs-fab[data-sheet="rules"]'); await c.waitForTimeout(800);
    const scroll = () => c.evaluate(() => { const t = document.querySelector('[data-rp="scoreType"]'); t && t.scrollIntoView({ block: 'start' }); });
    await scroll(); await c.waitForTimeout(200);
    rep.push(`${tag} 配点（差で点・段ごと）: ${await segInfo(c, '[data-rp="scoreType"]')} | 数え方: ${await segInfo(c, '[data-rp="diffMode"]')}`);
    rep.push(`${tag} 補足: ${await c.evaluate(() => [...document.querySelectorAll('.rp-result')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(' / '))}`);
    await c.screenshot({ path: `${OUT}/${tag}-4-rules-diff-band.png` });
    await c.evaluate(() => [...document.querySelectorAll('[data-rp="diffMode"]')].find(b => b.dataset.val === 'minus').click()); await c.waitForTimeout(400); await scroll(); await c.waitForTimeout(200);
    rep.push(`${tag} 差で引く: 補足 ${await c.evaluate(() => [...document.querySelectorAll('.rp-result')].filter(e => e.offsetParent).map(e => e.textContent.trim()).join(' / '))}`);
    await c.screenshot({ path: `${OUT}/${tag}-5-rules-diff-minus.png` });
    for (const v of ['uniform', 'ranked', 'host']) {
      await c.evaluate((v) => [...document.querySelectorAll('[data-rp="scoreType"]')].find(b => b.dataset.val === v)?.click(), v); await c.waitForTimeout(400); await scroll(); await c.waitForTimeout(200);
      await c.screenshot({ path: `${OUT}/${tag}-6-rules-${v}.png` });
      rep.push(`${tag} 配点=${v}: 高さ ${await c.evaluate(() => { const t = document.querySelector('[data-rp="scoreType"]'); const s = t && t.closest('.rp-sec, section, .rp-group'); return s ? Math.round(s.getBoundingClientRect().height) : '-'; })}`);
    }
  });
  await ctx.close();
}
(async () => {
  const b = await chromium.launch();
  await sp(b, 390, 844);
  await sp(b, 375, 667);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript({ path: FAKEFB });
  const d = await ctx.newPage(); d.on('pageerror', e => rep.push(`pc ERR ${e.message}`));
  await d.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await d.goto(APP); await d.waitForTimeout(800);
  await d.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
  await d.click('#select-type-view .type-select-card[data-type="num_group"]'); await d.waitForTimeout(1200);
  await T('pc', async () => {
    await d.fill('#creator-text-answer', '3776').catch(() => {});
    rep.push(`pc 数字: ${await segInfo(d, '#creator-outside-opts .cr-nkind button')} 欄の名前=${await d.evaluate(() => { const l = document.querySelector('#creator-text-answer')?.closest('label')?.querySelector('span'); return l ? l.textContent : '-'; })}`);
    await d.screenshot({ path: `${OUT}/pc-1-num.png` });
    await d.evaluate(() => { const di = document.querySelector('#creator-outside-opts .cr-ndate'); if (di) di.showPicker = () => {}; });
    await d.evaluate(() => document.querySelector('#creator-outside-opts .cr-nkind button[data-k="date"]')?.click()); await d.waitForTimeout(250);
    await d.screenshot({ path: `${OUT}/pc-2-date-toast.png` });
    await d.evaluate(() => { const di = document.querySelector('#creator-outside-opts .cr-ndate'); di.value = '2026-03-15'; di.dispatchEvent(new Event('change', { bubbles: true })); }); await d.waitForTimeout(2500);
    rep.push(`pc 日付: ${await segInfo(d, '#creator-outside-opts .cr-nkind button')} 欄の名前=${await d.evaluate(() => document.querySelector('#creator-text-answer')?.closest('label')?.querySelector('span')?.textContent)} 日付欄=${await d.evaluate(() => { const e = document.querySelector('.cr-ndate'); const c = getComputedStyle(e), r = e.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)} bg=${c.backgroundColor} bd=${c.border}`; })} 正解の欄=${await d.evaluate(() => { const e = document.querySelector('#creator-text-answer'); const c = getComputedStyle(e); return `bg=${c.backgroundColor} bd=${c.border} h=${Math.round(e.getBoundingClientRect().height)}`; })}`);
    await d.screenshot({ path: `${OUT}/pc-3-date.png` });
    await d.evaluate(() => { const t = document.querySelector('[data-rp="scoreType"]'); t && t.scrollIntoView({ block: 'center' }); }); await d.waitForTimeout(300);
    rep.push(`pc 配点: ${await segInfo(d, '[data-rp="scoreType"]')} | 数え方: ${await segInfo(d, '[data-rp="diffMode"]')}`);
    await d.screenshot({ path: `${OUT}/pc-4-rules.png` });
  });
  await b.close();
  fs.writeFileSync(`${OUT}/report.txt`, rep.join('\n')); console.log(rep.join('\n'));
})();
