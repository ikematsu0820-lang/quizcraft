// 確認用: リハーサルの人数の窓で数字の欄を押すと、数字の盤が窓の上に出て、打った人数で始まる
//   （2026-12-25 持ち主: 盤が窓の裏に隠れ、前に出すと開いた指でそのまま閉じて、2人のまま始まっていた）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript({ path: FAKEFB });
  await ctx.route(/^https:\/\/[^/]*(gstatic|googleapis\.com\/(?!css)|jsdelivr)/, r => r.abort());
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => {
    window.App.State.currentShowId = 'S';
    const set = { title: '早押し', createdAt: Date.now(), config: { mode: 'buzz' }, questions: [{ type: 'free_oral', q: 'Q', correct: ['A'] }] };
    window.__fakeDb.ref('saved_sets/S/k0').set(set);
    window.__fakeDb.ref('saved_sets_meta/S/k0').set(window.App.Dashboard.buildSetMeta(set));
    localStorage.setItem('qc_meta_bf1_S', '1');
  });
  await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(1200);
  await p.click('#dash-set-list .dash-list-item'); await p.waitForSelector('#item-menu-modal');
  await p.evaluate(() => [...document.querySelectorAll('#item-menu-modal button')].find(x => /リハーサル/.test(x.textContent)).click());
  await p.waitForTimeout(800);
  const inp = p.locator('.qd-ov input');
  // 人が操作するように: 押して、消して、4を打つ
  
  await inp.tap(); await p.waitForTimeout(500);
  const out = [];
  out.push('盤:' + await p.evaluate(() => { const o = document.getElementById('np-ov'); if (!o) return 'なし'; const r = o.querySelector('.np-k[data-k="4"]').getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top && top.closest('#np-ov') ? '見える' : '隠れている'; }));
  await p.locator('#np-ov .np-k[data-k="4"]').tap(); await p.locator('#np-ov .np-ok').tap(); await p.waitForTimeout(300);
  out.push('打った後:' + await inp.inputValue());
  await p.evaluate(() => [...document.querySelectorAll('.qd-ov button')].find(x => /始める/.test(x.textContent)).click());
  await p.waitForTimeout(4000);
  out.push('解答者:' + await p.evaluate(() => `${new URLSearchParams(location.search).get('tp')}人・${document.querySelectorAll('#test-subnav [data-p]').length}人`));
  console.log(out.join(' | '));
  await b.close();
})();
