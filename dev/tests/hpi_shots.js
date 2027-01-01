// 作業用: 前(8766)と後(8765)の写真
const { chromium } = require(process.env.PLAYWRIGHT); const path = require('path'); const OUT = process.env.OUT;
(async () => {
  const b = await chromium.launch();
  const open = async (port, w, h) => { const t = w < 768; const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...(t ? { isMobile: true, hasTouch: true } : {}) }); await c.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') }); await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort()); const p = await c.newPage(); p.on('pageerror', e => console.log('ERR', e.message)); await p.goto(`http://127.0.0.1:${port}/index.html`); await p.waitForTimeout(800); return p; };
  const job = async (tag, port, w, h) => {
    const dev = w < 768 ? (h < 700 ? '小さいスマホ' : 'スマホ') : 'PC';
    try {
    for (const host of [false, true]) {
      const p = await open(port, w, h);
      await p.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(window.App.Ui.views.selectType); });
      await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="free"]').click()); await p.waitForTimeout(500);
      await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(700);
      if (w < 768) await p.evaluate(() => App.CreatorMobile.openSheet('rules', 'correct')); else await p.evaluate(() => window.App.Creator.toggleInlinePanel('rules'));
      await p.waitForTimeout(700);
      await p.evaluate(() => { if (document.querySelector('[data-rp="scoreType"]')?.offsetParent) return; document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => { if (/点/.test(x.textContent)) x.click(); }); }); await p.waitForTimeout(400);
      if (host) { await p.evaluate(() => document.querySelector('[data-rp="scoreType"][data-val="host"]').click()); await p.waitForTimeout(600); }
      await p.evaluate(() => (document.querySelector('[data-rp="scoreType"]') || document.body).scrollIntoView({ block: 'center' })); await p.waitForTimeout(300);
      await p.screenshot({ path: `${OUT}/ルール_${dev}_${host ? '司会が決める' : '一律'}_${tag}.png` });
      await p.context().close();
    }
    for (const [name, conf] of [['新しいセット', { mode: 'nominate', scoreType: 'host' }], ['一律', { mode: 'nominate', scoreType: 'uniform', uniformPts: 10, wrongDeduct: 5 }], ['前のセット', { mode: 'nominate', scoreType: 'host', hostPts: [20, 30, -20] }]]) {
      const p = await open(port, w, h);
      await p.evaluate((c) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: '年末クイズ', config: c, questions: [{ type: 'free_oral', q: '「吾輩は猫である」を書いた作家は？', correct: ['夏目漱石'] }] }); }, conf); await p.waitForTimeout(1200);
      const room = await p.evaluate(() => window.App.State.currentRoomId);
      await p.evaluate((room) => { const r = window.__fakeDb.ref(`rooms/${room}/players`); ['たろう', 'はなこ', 'けんた', 'さくら'].forEach((n, i) => r.child('p' + i).set({ name: n, periodScore: i * 10, totalScore: i * 10, isAlive: true })); }, room);
      for (let i = 0; i < 4; i++) { if (await p.evaluate(() => window.App.Studio.currentStepId) === 2) break; await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
      await p.evaluate(() => window.App.Studio.nominatePlayer('p1')); await p.waitForTimeout(1600);
      await p.screenshot({ path: `${OUT}/司会_${dev}_${name}_${tag}.png` });
      if (tag === '後') {
        if (w < 768) { await p.locator('.hc-pts-n').tap(); await p.waitForTimeout(500); for (const k of '15') await p.evaluate((k) => document.querySelector(`#np-ov .np-k[data-k="${k}"]`).click(), k); if (name === '新しいセット') await p.screenshot({ path: `${OUT}/司会_${dev}_数字の盤_${tag}.png` }); await p.evaluate(() => document.querySelector('#np-ov .np-ok').click()); await p.waitForTimeout(500); }
        else { await p.fill('#hc-pts-n', '15'); await p.waitForTimeout(200); }
        await p.screenshot({ path: `${OUT}/司会_${dev}_${name}_打った_${tag}.png` });
      }
      await p.context().close();
    }
    } catch (e) { console.log('FAIL', tag, dev, e.message); }
  };
  await Promise.all([['前', 8766], ['後', 8765]].flatMap(([t, port]) => [[390, 844], [375, 667], [1280, 800]].map(([w, h]) => job(t, port, w, h))));
  await b.close(); console.log('done');
})();
