// 作業用（dev には入れない）: プレビューの下の項目の並びと、作る画面の場面の切り替えを撮る
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out', 'scenes'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const L = require('./scene_real_lib');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
(async () => {
  const b = await chromium.launch();
  for (const [tag, o] of [['390', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['1280', { viewport: { width: 1280, height: 800 } }]]) {
    for (const card of ['panel_genre', 'rank_pick', 'free', 'choice']) {
      const ctx = await b.newContext(o);
      await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
      await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      const p = await ctx.newPage(); p.setDefaultTimeout(8000);
      p.on('pageerror', e => console.log('ERR', tag, card, e.message.slice(0, 200)));
      try {
        await p.goto(APP); await p.waitForTimeout(900);
        await L.pick(p, card); await p.waitForTimeout(500);
        await p.evaluate(q => { App.Data.createdQuestions = [{ ...q, design: undefined }]; App.Creator.editingTitle = '見本のセット'; App.Creator.edit(0); }, L.FIX[card]);
        await p.waitForTimeout(900);
        if (tag === '1280') {
          await p.evaluate(() => { if (App.Creator.activeInlinePanel !== 'design') App.Creator.toggleInlinePanel('design'); }); await p.waitForTimeout(700);
          const tabs = await p.evaluate(() => [...document.querySelectorAll('#creator-preview-slide-tabs button')].map(x => x.textContent + (x.offsetParent ? '' : '(隠)')));
          console.log('作る画面', card, tabs.join('・'));
          await p.evaluate(() => { const l = document.querySelectorAll('#creator-preview-slide-tabs button'); l[l.length - 1].click(); }); await p.waitForTimeout(3000);
          await p.screenshot({ path: `${OUT}/ui-${tag}-${card}-create.png` });
          console.log('最後の場面', card, await p.evaluate(() => [App.Creator.previewSlide, !!document.getElementById('creator-real-stage'), App.Creator._previewRevealOn].join()));
        }
        await p.evaluate(() => App.Preview.open()); await p.waitForTimeout(3000);
        const m = await p.evaluate(() => { const x = document.querySelector('.pv-scenes'); return [x.scrollWidth, x.clientWidth, [...x.children].map(b => b.textContent + b.offsetWidth).join(' ')].join(' '); });
        console.log('プレビュー', tag, card, m);
        await p.screenshot({ path: `${OUT}/ui-${tag}-${card}.png` });
      } catch (e) { console.log('STOP', tag, card, e.message.slice(0, 200)); await p.screenshot({ path: `${OUT}/ui-${tag}-${card}-stop.png` }); }
      await ctx.close();
    }
  }
  await b.close();
})();
