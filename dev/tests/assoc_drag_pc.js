// 確認用: 連想を作る画面（PC）— ヒントの番号をつかんで順番を入れ替える（2026-12-26 持ち主「ヒントの順番変えたい」）
//   写真は dev/tests/out/assoc-drag-pc.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript({ path: FAKEFB });
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
  await p.goto(APP); await p.waitForTimeout(800);
  await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
  await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="assoc_group"]').click()); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800);
  await p.evaluate(() => { const C = window.App.Creator; const l = document.getElementById('creator-choices-list'); while (l.querySelectorAll('.assoc-row').length < 4) C.addAssocInput(l); });
  await p.evaluate(() => [...document.querySelectorAll('.assoc-text-input')].forEach((t, i) => { t.value = ['形 語', '詞', '擬 態 的', '圧 基 見'][i]; t.dispatchEvent(new Event('input', { bubbles: true })); }));
  const hints = () => p.evaluate(() => [...document.querySelectorAll('#creator-choices-list .assoc-row')].map(r => r.querySelector('.assoc-label').textContent + r.querySelector('textarea').value).join(','));
  const saved = () => p.evaluate(() => (window.App.Creator._readFormDataForPreview().c || []).join(','));
  const drag = async (from, to) => {
    const box = async (i, sel) => p.evaluate(([i, sel]) => { const r = document.querySelectorAll('#creator-choices-list .assoc-row')[i].querySelector(sel).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top, h: r.height }; }, [i, sel]);
    const a = await box(from, '.assoc-label'); const t = await box(to, '.assoc-row, .row-frame');
    await p.mouse.move(a.x, a.y); await p.mouse.down();
    const ty = to < from ? t.top + 4 : t.top + t.h - 4;
    for (let k = 1; k <= 8; k++) await p.mouse.move(a.x, a.y + (ty - a.y) * k / 8);
    await p.mouse.up(); await p.waitForTimeout(300);
  };
  const out = ['最初: ' + await hints()];
  await drag(3, 0);
  out.push('4を上へ: ' + await hints() + ' 保存=' + await saved());
  await drag(0, 2);
  out.push('1を3へ: ' + await hints());
  await p.evaluate(() => document.getElementById('creator-choices-list').scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: `${OUT}/assoc-drag-pc.png` });
  console.log(out.join(' | '));
  await b.close();
})();
